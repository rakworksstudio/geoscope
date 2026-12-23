#!/usr/bin/env node
// GeoScope — real citation audit builder (v12).
//
// Reads every citation URL from the static GenRank.com question snapshots, performs a real
// HTTP check on each unique URL (SSRF-safe core in shared/url-check.js), and writes:
//   public/data/citation-audit.json           full per-URL results (keyed by URL)
//   public/data/audit/summary.json            global summary + notable real examples
//   public/data/audit/categories-index.json   42 categories with audit counts
//   public/data/audit/questions-index.json    168 questions with audit counts
//   public/data/audit/{categoryKey}.json      per-category records for page loads
//
// v12 rules:
//   - GenRank.com / *.genrank.com (the source site) are NEVER requested: status `excluded`.
//   - HTTP 202 with an AWS WAF challenge and an empty body is `challenge` (not alive).
//   - Per-host pacing: one request at a time per host + a pause between requests to the same host.
//   - HTTP 429 is retried after the server's Retry-After (capped); ECONNREFUSED-class network
//     errors are retried separately with a pause, and the first failure is kept in `retriedFrom`
//     so a one-time connection failure is distinguishable from a persistent one.
//   - Nothing is fabricated: unreachable/blocked pages stay blocked/challenge/timeout/error and
//     pages with no detectable date stay freshness=unknown.
//
// Usage:
//   node scripts/audit-citations.mjs [--fresh] [--concurrency=24] [--host-concurrency=1]
//        [--host-delay=250] [--timeout=4500] [--limit=0] [--retry-failed]
//        [--max-429-retries=2] [--max-conn-retries=2]
//        [--out=public/data/citation-audit.json]

import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import { fileURLToPath } from 'node:url';
import { checkUrl, CHECK_USER_AGENT, isExcludedSourceHost, EXCLUDED_SOURCE_HOST } from '../shared/url-check.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const OUT = path.resolve(ROOT, argValue('--out', 'public/data/citation-audit.json'));
const CONCURRENCY = Math.max(1, Math.min(Number(argValue('--concurrency', '24')) || 24, 48));
const TIMEOUT_MS = Math.max(1500, Math.min(Number(argValue('--timeout', '4500')) || 4500, 12000));
const LIMIT = Math.max(0, Number(argValue('--limit', '0')) || 0);
const FRESH = process.argv.includes('--fresh');
const RETRY_FAILED = process.argv.includes('--retry-failed');
const HOST_CONCURRENCY = Math.max(1, Math.min(Number(argValue('--host-concurrency', '1')) || 1, 6));
const HOST_DELAY_MS = Math.max(0, Math.min(Number(argValue('--host-delay', '250')) || 0, 10000));
const MAX_429_RETRIES = Math.max(0, Math.min(Number(argValue('--max-429-retries', '2')) || 0, 5));
const MAX_CONN_RETRIES = Math.max(0, Math.min(Number(argValue('--max-conn-retries', '2')) || 0, 5));
const RETRY_AFTER_CAP_MS = 20 * 1000;
// Optional wall-clock budget for one invocation (the runner is non-interactive and kills at
// its own timeout). Progress is saved every ~20 s and the next run resumes from the output file.
const MAX_SECONDS = Math.max(0, Math.min(Number(argValue('--max-seconds', '0')) || 0, 600));
// Optional global request rate ceiling (requests/second) to stay under the runner's network limits.
const MAX_RPS = Math.max(0, Math.min(Number(argValue('--max-rps', '0')) || 0, 100));
// Re-check filter for a separate pass over earlier failures: 'refused' | '429' | 'failed'.
const RECHECK = argValue('--recheck', '');

function argValue(name, fallback) {
  const hit = process.argv.find((a) => a.startsWith(`${name}=`));
  return hit ? hit.slice(name.length + 1) : fallback;
}

function readJson(p) {
  return JSON.parse(fs.readFileSync(p, 'utf8'));
}

function writeJson(p, data) {
  fs.mkdirSync(path.dirname(p), { recursive: true });
  const tmp = `${p}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data));
  fs.renameSync(tmp, p);
}

function cleanText(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function hostOf(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return '__invalid__';
  }
}

const RISK_STATUSES = new Set(['dead', 'blocked', 'challenge', 'timeout', 'error', 'invalid']);

function isRiskRecord(r) {
  if (!r) return false;
  if (r.status === 'excluded') return false;
  return RISK_STATUSES.has(r.status) || (r.status === 'alive' && r.freshness === 'old');
}

function summarizeRecords(records) {
  const status = { alive: 0, dead: 0, blocked: 0, challenge: 0, timeout: 0, error: 0, invalid: 0, excluded: 0 };
  const freshness = { fresh: 0, caution: 0, old: 0, unknown: 0 };
  const freshnessOfAlive = { fresh: 0, caution: 0, old: 0, unknown: 0 };
  let checked = 0;
  let measured = 0;
  let redirects = 0;
  let risk = 0;
  for (const r of records) {
    if (!r) continue;
    checked += 1;
    if (r.status !== 'excluded') measured += 1;
    status[r.status] = (status[r.status] || 0) + 1;
    const f = r.freshness in freshness ? r.freshness : 'unknown';
    freshness[f] += 1;
    if (r.status === 'alive') freshnessOfAlive[f] += 1;
    if (r.redirects > 0) redirects += 1;
    if (isRiskRecord(r)) risk += 1;
  }
  const unverified = (status.blocked || 0) + (status.challenge || 0) + (status.timeout || 0) + (status.error || 0) + (status.invalid || 0);
  const confirmedProblems = (status.dead || 0) + freshnessOfAlive.old;
  return { checked, measured, excluded: status.excluded || 0, status, freshness, freshnessOfAlive, redirects, risk, unverified, confirmedProblems };
}

// ---------- gather questions + citation occurrences ----------
const meta = readJson(path.join(DATA, 'meta.json'));
const questionFiles = fs.readdirSync(path.join(DATA, 'questions')).filter((f) => f.endsWith('.json')).sort();
const categories = [];
const questions = [];
const urlInfo = new Map(); // url -> { url, domain, genrankTitle, aiModels:Set, occurrences: [] }

for (const file of questionFiles) {
  const doc = readJson(path.join(DATA, 'questions', file));
  const catMeta = (meta.curated || []).find((c) => c.key === doc.key) || {};
  const cat = {
    key: doc.key,
    group: doc.group || catMeta.group || '',
    name_ko: doc.name_ko || catMeta.name_ko || doc.key,
    name_en: doc.name_en || catMeta.name_en || '',
    level: catMeta.level || null,
    brands: catMeta.brands || null,
    week_start: doc.week_start || meta.latest_week_start,
    questions: [],
  };
  categories.push(cat);
  for (const q of doc.questions || []) {
    const qInfo = {
      slug: q.slug,
      text: cleanText(q.text),
      categoryKey: doc.key,
      categoryName: cat.name_ko,
      group: cat.group,
      urls: new Set(),
      byModel: {},
    };
    for (const resp of q.responses || []) {
      const modelName = resp.name || (q.models || []).find((m) => m.model_id === resp.model_id)?.name || resp.model_id;
      for (const cit of resp.citations || []) {
        const url = cit.url;
        if (!url) continue;
        qInfo.urls.add(url);
        if (!qInfo.byModel[resp.model_id]) qInfo.byModel[resp.model_id] = { modelId: resp.model_id, modelName, urls: new Set() };
        qInfo.byModel[resp.model_id].urls.add(url);

        let info = urlInfo.get(url);
        if (!info) {
          info = { url, domain: cit.domain || hostOf(url), genrankTitle: cit.title || '', models: new Set(), occurrences: [] };
          urlInfo.set(url, info);
        }
        info.models.add(resp.model_id);
        info.occurrences.push({ questionSlug: q.slug, questionText: qInfo.text, categoryKey: doc.key, categoryName: cat.name_ko, modelId: resp.model_id, modelName });
      }
    }
    cat.questions.push(qInfo);
    questions.push(qInfo);
  }
}

const allUrls = [...urlInfo.keys()];
console.log(`Collected ${allUrls.length} unique citation URLs from ${categories.length} categories / ${questions.length} questions.`);

// ---------- load previous partial results for resume ----------
let existing = {};
if (!FRESH && fs.existsSync(OUT)) {
  try {
    const prev = readJson(OUT);
    existing = prev.results || {};
    console.log(`Resume: ${Object.keys(existing).length} prior results loaded from ${path.relative(ROOT, OUT)}`);
  } catch (e) {
    console.warn('Could not read prior audit output, starting fresh:', e.message);
  }
}

const results = {};
const pending = [];
const nowIso = () => new Date().toISOString();

// GenRank.com source-site URLs: excluded, zero network requests.
let excludedCount = 0;
for (const url of allUrls) {
  const host = hostOf(url);
  if (isExcludedSourceHost(host)) {
    excludedCount += 1;
    results[url] = {
      url,
      finalUrl: url,
      checkedAt: nowIso(),
      status: 'excluded',
      excluded: true,
      httpCode: null,
      redirects: 0,
      pageTitle: null,
      metaDescription: null,
      publishedAt: null,
      modifiedAt: null,
      pathDate: null,
      serverModifiedAt: null,
      naverPublishedAt: null,
      effectiveDate: null,
      dateBasis: null,
      datePrecision: null,
      ageDays: null,
      ageMonths: null,
      freshness: 'unknown',
      elapsedMs: 0,
      error: 'EXCLUDED_SOURCE_SITE',
      message: `${EXCLUDED_SOURCE_HOST} (출처 사이트) 주소는 검진에서 제외`,
      attempts: 0,
    };
    continue;
  }
  const prev = existing[url];
  if (prev && typeof prev === 'object' && !FRESH) {
    const failed = ['timeout', 'error'].includes(prev.status) || prev.status === 'challenge' || (prev.status === 'blocked' && prev.httpCode === 429);
    let recheck = RETRY_FAILED && failed;
    if (RECHECK === 'refused') recheck = /ECONNREFUSED|ECONNRESET|ETIMEDOUT|ECONNABORTED/.test(String(prev.error || '')) || prev.status === 'timeout';
    else if (RECHECK === '429') recheck = prev.status === 'blocked' && prev.httpCode === 429;
    else if (RECHECK === 'failed') recheck = failed;
    else if (RECHECK === 'alive') recheck = prev.status === 'excluded' ? false : prev.status !== 'alive' && prev.status !== 'excluded';
    if (!recheck) {
      results[url] = prev;
      continue;
    }
    pending.push({
      url,
      host,
      notBefore: 0,
      attempts: 0,
      firstAttempt: prev.checkedAt ? { status: prev.status, httpCode: prev.httpCode ?? null, error: prev.error ?? null } : null,
      recheckOf: prev.checkedAt || null,
    });
    continue;
  }
  pending.push({ url, host, notBefore: 0, attempts: 0, firstAttempt: null });
}
// With --limit, URLs left out of this run must keep their previous record (if any) so the
// output file stays complete; URLs with no previous record simply wait for the next run.
if (LIMIT > 0 && pending.length > LIMIT) {
  for (const item of pending.slice(LIMIT)) {
    if (existing[item.url] && results[item.url] === undefined) results[item.url] = existing[item.url];
  }
}
console.log(`Excluded source-site URLs (${EXCLUDED_SOURCE_HOST}): ${excludedCount} — no HTTP request sent.`);

  const limited = LIMIT > 0 ? pending.slice(0, LIMIT) : pending;
console.log(
  `Already done: ${Object.keys(results).length}. To check this run: ${limited.length}${LIMIT > 0 ? ` (limit ${LIMIT})` : ''}${RECHECK ? ` (recheck=${RECHECK})` : ''}. ` +
    `Concurrency ${CONCURRENCY} (per-host ${HOST_CONCURRENCY}, host delay ${HOST_DELAY_MS}ms${MAX_RPS ? `, max ${MAX_RPS} req/s` : ''}), timeout ${TIMEOUT_MS}ms, ` +
    `429 retries ${MAX_429_RETRIES}, network-error retries ${MAX_CONN_RETRIES}.`,
);

// ---------- scheduler (global concurrency · per-host pacing · delayed re-queue retries) ----------
const hostQueues = new Map(); // host -> item[]
const hostState = new Map(); // host -> { active, nextAt }
for (const item of limited) {
  if (!hostQueues.has(item.host)) {
    hostQueues.set(item.host, []);
    hostState.set(item.host, { active: 0, nextAt: 0 });
  }
  hostQueues.get(item.host).push(item);
}
const hostOrder = [...hostQueues.keys()];
let cursor = 0;
const globalIntervalMs = MAX_RPS > 0 ? Math.ceil(1000 / MAX_RPS) : 0;
let nextGlobalDispatchAt = 0;

function pickNext(now) {
  if (globalIntervalMs > 0 && now < nextGlobalDispatchAt) return null;
  const total = hostOrder.length;
  for (let i = 0; i < total; i += 1) {
    const idx = (cursor + i) % total;
    const host = hostOrder[idx];
    const q = hostQueues.get(host);
    if (!q || q.length === 0) continue;
    const st = hostState.get(host);
    if (st.active >= HOST_CONCURRENCY) continue;
    if (st.nextAt > now) continue;
    if (q[0].notBefore > now) continue; // FIFO: head not ready yet
    cursor = (idx + 1) % total;
    if (globalIntervalMs > 0) nextGlobalDispatchAt = now + globalIntervalMs;
    return { host, item: q.shift(), st };
  }
  return null;
}

function queueEmpty() {
  for (const q of hostQueues.values()) if (q.length > 0) return false;
  return true;
}

function nextReadyDelay(now) {
  let soonest = Infinity;
  for (const [host, q] of hostQueues.entries()) {
    if (q.length === 0) continue;
    const st = hostState.get(host);
    const readyAt = Math.max(st.nextAt, q[0].notBefore);
    if (readyAt < soonest) soonest = readyAt;
  }
  if (!Number.isFinite(soonest)) return 200;
  return Math.max(20, Math.min(500, soonest - now));
}

async function resolveHost(hostname) {
  const rows = await dns.lookup(hostname, { all: true, verbatim: true });
  return rows.map((r) => r.address);
}

let completed = 0;
let runChecked = 0;
const startedAt = Date.now();
const stopAt = MAX_SECONDS > 0 ? startedAt + MAX_SECONDS * 1000 : Infinity;
let stoppedEarly = false;
let lastSave = Date.now();
const totalRun = limited.length;

function savePartial(final = false) {
  const generatedAt = new Date().toISOString();
  const records = Object.values(results);
  const summary = summarizeRecords(records);
  const checkedAt = records.reduce((m, r) => (r.checkedAt && r.checkedAt > m ? r.checkedAt : m), '') || generatedAt;
  writeJson(OUT, {
    generatedAt,
    checkedAt,
    source: {
      name: 'GenRank.com',
      api: 'https://www.genrank.com/api/v2/docs.md',
      week_start: meta.latest_week_start,
    },
    method: {
      user_agent: CHECK_USER_AGENT,
      timeout_ms: TIMEOUT_MS,
      concurrency: CONCURRENCY,
      per_host_concurrency: HOST_CONCURRENCY,
      host_delay_ms: HOST_DELAY_MS,
      max_429_retries: MAX_429_RETRIES,
      max_network_retries: MAX_CONN_RETRIES,
      request: 'HTTP GET with Range bytes=0-131071, manual redirects (max 5), SSRF validation each hop',
      date_precedence: ['jsonld:dateModified', 'meta modified', 'jsonld:datePublished', 'meta published', 'url_path', 'header:last-modified'],
      naver_blog: 'PostView.naver se_publishDate / mobile blog_date (KST), allowlisted Naver Blog hosts only',
      excluded_hosts: [EXCLUDED_SOURCE_HOST, `*.${EXCLUDED_SOURCE_HOST}`],
      bot_challenge: 'HTTP 202 + x-amzn-waf-action: challenge (empty body) → status challenge, not alive',
      freshness_rules: { fresh_days: 183, caution_days: 548, old_after_days: 548 },
    },
    totals: {
      uniqueUrls: allUrls.length,
      checked: summary.checked,
      measured: summary.measured,
      excluded: summary.excluded,
      ...summary,
    },
    results,
  });
  lastSave = Date.now();
  if (final) return;
}

function retryDecision(record, item) {
  // 429: wait the server's Retry-After (capped) and retry.
  if (record.status === 'blocked' && record.httpCode === 429 && item.attempts < MAX_429_RETRIES) {
    const ra = Number(record.retryAfterSeconds);
    const wait = Number.isFinite(ra) && ra > 0 ? Math.min(ra * 1000, RETRY_AFTER_CAP_MS) : Math.min(3000 * (item.attempts + 1), RETRY_AFTER_CAP_MS);
    return { waitMs: wait, kind: '429' };
  }
  // Connection refused / reset / DNS hiccup / timeout: separately re-measure after a pause.
  const err = String(record.error || '');
  const retryable = /ECONNREFUSED|ECONNRESET|ETIMEDOUT|EAI_AGAIN|EPIPE|NETWORK_ERROR|TIMEOUT/.test(err) || record.status === 'timeout';
  if (retryable && record.status !== 'alive' && item.attempts < MAX_CONN_RETRIES) {
    const wait = item.attempts === 0 ? 2000 : 8000;
    return { waitMs: wait, kind: 'network' };
  }
  return null;
}

function firstFailureOf(record) {
  return { status: record.status, httpCode: record.httpCode ?? null, error: record.error ?? null };
}

async function worker(workerIndex) {
  void workerIndex;
  for (;;) {
    if (queueEmpty()) return;
    if (Date.now() >= stopAt) {
      stoppedEarly = true;
      return;
    }
    const now = Date.now();
    const pick = pickNext(now);
    if (!pick) {
      const wait = Math.min(nextReadyDelay(now), globalIntervalMs > 0 ? Math.max(10, nextGlobalDispatchAt - now) : 500);
      await sleep(Math.min(Math.max(10, wait), Math.max(10, stopAt - Date.now())));
      continue;
    }
    const { host, item, st } = pick;
    st.active += 1;
    st.nextAt = Date.now() + HOST_DELAY_MS;

    let record;
    try {
      record = await checkUrl(item.url, {
        resolveHost,
        timeoutMs: TIMEOUT_MS,
        nowMs: Date.now(),
        userAgent: CHECK_USER_AGENT,
      });
    } catch (err) {
      record = {
        url: item.url,
        finalUrl: item.url,
        checkedAt: new Date().toISOString(),
        status: 'error',
        httpCode: null,
        redirects: 0,
        pageTitle: null,
        freshness: 'unknown',
        elapsedMs: 0,
        error: `UNEXPECTED: ${String(err?.message || err).slice(0, 120)}`,
      };
    }
    st.active -= 1;
    item.attempts += 1;

    const retry = retryDecision(record, item);
    if (retry) {
      if (!item.firstAttempt) item.firstAttempt = firstFailureOf(record);
      item.notBefore = Date.now() + retry.waitMs;
      hostQueues.get(host).push(item); // back of this host's queue
      continue;
    }

    record.attempts = item.attempts;
    if (item.recheckOf) record.recheckOf = item.recheckOf;
    if (item.firstAttempt) {
      const changed =
        item.firstAttempt.status !== record.status ||
        (item.firstAttempt.httpCode ?? null) !== (record.httpCode ?? null) ||
        (item.firstAttempt.error ?? null) !== (record.error ?? null);
      if (changed) record.retriedFrom = item.firstAttempt;
    }
    results[item.url] = record;
    runChecked += 1;
    completed += 1;
    if (runChecked % 50 === 0 || runChecked === totalRun) {
      const elapsed = ((Date.now() - startedAt) / 1000).toFixed(0);
      const rate = (runChecked / Math.max(1, Number(elapsed))).toFixed(1);
      console.log(`  [elapsed ${elapsed}s] ${runChecked} this run · ${Object.keys(results).length}/${allUrls.length} total · ${rate}/s · ${host} → ${record.status}/${record.freshness}/${record.httpCode ?? '-'}${item.attempts > 1 ? ` (attempt ${item.attempts})` : ''}`);
    }
    if (Date.now() - lastSave > 20000) savePartial();
  }
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Run workers until all queues are empty.
if (limited.length > 0) {
  const workers = Array.from({ length: Math.min(CONCURRENCY, limited.length) }, (_, i) => worker(i));
  await Promise.all(workers);
}

// ---------- derive summary, category files, question index ----------
const records = Object.values(results);
const summary = summarizeRecords(records);
const generatedAt = new Date().toISOString();
const checkedAt = records.reduce((m, r) => (r.checkedAt && r.checkedAt > m ? r.checkedAt : m), '') || generatedAt;

savePartial(true);

// Enrich occurrences for risk examples
const categoryIndex = [];
const questionIndex = [];
const questionIndexMap = new Map();
const categoryDetails = new Map();

function primaryQuestionScore(categoryKey, slug) {
  let score = categoryKey.length;
  const prefix = String(slug || '').replace(/-(best|offer|general|transactional|comparison|guide|ko)\b.*$/, '');
  if (prefix && (categoryKey === prefix || categoryKey.endsWith(`-${prefix}`) || categoryKey.startsWith(prefix))) score += 100;
  if (String(slug || '').startsWith(categoryKey)) score += 50;
  return score;
}

for (const cat of categories) {
  const catUrls = new Set();
  for (const q of cat.questions) for (const u of q.urls) catUrls.add(u);
  const catRecords = {};
  for (const u of catUrls) if (results[u]) catRecords[u] = results[u];
  const catSummary = summarizeRecords(Object.values(catRecords));

  const qSummaries = cat.questions.map((q) => {
    const recs = [...q.urls].map((u) => results[u]).filter(Boolean);
    return { slug: q.slug, text: q.text, summary: summarizeRecords(recs) };
  });
  for (const qs of qSummaries) {
    const entry = {
      slug: qs.slug,
      questionText: qs.text,
      categoryKey: cat.key,
      categoryName: cat.name_ko,
      group: cat.group,
      ...qs.summary,
    };
    // Two question slugs appear in both a parent and child category with identical responses
    // (e.g. gaming-mobile-* in 게임 + 모바일 게임). Keep one canonical page per slug, preferring
    // the category whose key matches the slug prefix (the more specific one).
    const prev = questionIndexMap.get(qs.slug);
    if (!prev || primaryQuestionScore(cat.key, qs.slug) >= primaryQuestionScore(prev.categoryKey, qs.slug)) {
      questionIndexMap.set(qs.slug, entry);
    }
  }

  const entry = {
    key: cat.key,
    group: cat.group,
    name_ko: cat.name_ko,
    name_en: cat.name_en,
    level: cat.level,
    brands: cat.brands,
    week_start: cat.week_start,
    questionCount: cat.questions.length,
    uniqueUrls: catUrls.size,
    citationRows: cat.questions.reduce((n, q) => n + [...q.urls].length, 0),
    ...catSummary,
    checkedAt,
  };
  categoryIndex.push(entry);

  categoryDetails.set(cat.key, {
    key: cat.key,
    group: cat.group,
    name_ko: cat.name_ko,
    name_en: cat.name_en,
    week_start: cat.week_start,
    checkedAt,
    summary: { uniqueUrls: catUrls.size, ...catSummary },
    questions: cat.questions.map((q) => ({
      slug: q.slug,
      text: q.text,
      urls: [...q.urls],
      models: Object.values(q.byModel).map((m) => ({ modelId: m.modelId, modelName: m.modelName, urls: [...m.urls] })),
    })),
    records: catRecords,
  });
}

// Top risk examples: dead first, then oldest, then blocked/challenge/timeout. Only real measured records.
const riskCandidates = [];
for (const [url, info] of urlInfo.entries()) {
  const r = results[url];
  if (!r) continue;
  if (!isRiskRecord(r)) continue;
  const first = info.occurrences[0];
  let score = 0;
  if (r.status === 'dead') score = 5000;
  else if (r.status === 'blocked') score = 2500;
  else if (r.status === 'challenge') score = 2400;
  else if (r.status === 'timeout') score = 2000;
  else if (r.status === 'error') score = 1800;
  else if (r.freshness === 'old') score = 3000 + Math.min(3000, r.ageDays || 0);
  riskCandidates.push({
    url,
    domain: info.domain,
    status: r.status,
    httpCode: r.httpCode,
    freshness: r.freshness,
    effectiveDate: r.effectiveDate,
    dateBasis: r.dateBasis,
    ageMonths: r.ageMonths,
    pageTitle: r.pageTitle,
    genrankTitle: info.genrankTitle,
    aiCount: info.models.size,
    categoryKey: first?.categoryKey,
    categoryName: first?.categoryName,
    questionSlug: first?.questionSlug,
    questionText: first?.questionText,
    occurrences: info.occurrences.length,
    score,
  });
}
riskCandidates.sort((a, b) => b.score - a.score || b.aiCount - a.aiCount || a.url.localeCompare(b.url));

const topOld = riskCandidates
  .filter((r) => r.status === 'alive' && r.freshness === 'old')
  .sort((a, b) => (b.ageMonths || 0) - (a.ageMonths || 0) || b.aiCount - a.aiCount)
  .slice(0, 8);
const topDead = riskCandidates.filter((r) => r.status === 'dead').slice(0, 8);
const topBlocked = riskCandidates.filter((r) => ['blocked', 'challenge', 'timeout'].includes(r.status)).slice(0, 6);

for (const q of questionIndexMap.values()) questionIndex.push(q);
questionIndex.sort((a, b) => a.slug.localeCompare(b.slug));

const uniqueQuestionCount = questionIndex.length;

const globalSummary = {
  generatedAt,
  checkedAt,
  week_start: meta.latest_week_start,
  methodology_version: meta.methodology_version,
  source: {
    name: 'GenRank.com',
    api: 'https://www.genrank.com/api/v2/docs.md',
    site: 'https://www.genrank.com/ko-kr',
  },
  totals: {
    categories: categories.length,
    questions: uniqueQuestionCount,
    questionEntries: questions.length,
    uniqueUrls: allUrls.length,
    ...summary,
  },
  freshnessOfAlive: summary.freshnessOfAlive,
  examples: { old: topOld, dead: topDead, blocked: topBlocked, topRisk: riskCandidates.slice(0, 12) },
};

writeJson(path.join(DATA, 'audit/summary.json'), globalSummary);
writeJson(path.join(DATA, 'audit/categories-index.json'), { generatedAt: checkedAt, checkedAt, week_start: meta.latest_week_start, categories: categoryIndex });
writeJson(path.join(DATA, 'audit/questions-index.json'), { generatedAt: checkedAt, checkedAt, week_start: meta.latest_week_start, questions: questionIndex });
for (const [key, detail] of categoryDetails.entries()) {
  writeJson(path.join(DATA, 'audit', `${key}.json`), detail);
}

const pendingLeft = allUrls.length - Object.keys(results).length;
console.log('\nAudit complete.');
console.log(`Checked ${Object.keys(results).length}/${allUrls.length} unique URLs (${pendingLeft} remaining) · measured ${summary.measured} · excluded ${summary.excluded}.`);
console.log('Status:', summary.status);
console.log('Freshness (all):', summary.freshness);
console.log('Freshness (alive only):', summary.freshnessOfAlive);
console.log('Confirmed problems (dead + old):', summary.confirmedProblems, '· unverified:', summary.unverified, '· risk:', summary.risk);
console.log('Wrote:', path.relative(ROOT, OUT), '+ audit summary / categories / questions / 42 category files');
if (stoppedEarly) console.log(`Time budget ${MAX_SECONDS}s reached — re-run the same command to resume from the saved partial file.`);
if (pendingLeft > 0) process.exitCode = 2;
