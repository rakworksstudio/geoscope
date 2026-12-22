#!/usr/bin/env node
// GeoScope — real citation audit builder.
//
// Reads every citation URL from the static GenRank.com question snapshots, performs a real
// HTTP check on each unique URL (SSRF-safe core in shared/url-check.js), and writes:
//   public/data/citation-audit.json           full per-URL results (keyed by URL)
//   public/data/audit/summary.json            global summary + notable real examples
//   public/data/audit/categories-index.json   42 categories with audit counts
//   public/data/audit/questions-index.json    168 questions with audit counts
//   public/data/audit/{categoryKey}.json      per-category records for page loads
//
// Nothing is fabricated: unreachable/blocked pages stay blocked/timeout/error and pages with
// no detectable date stay freshness=unknown.
//
// Usage:
//   node scripts/audit-citations.mjs [--concurrency=24] [--timeout=4500] [--limit=0]
//                                    [--fresh] [--retry-failed] [--out=public/data/citation-audit.json]

import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import { fileURLToPath } from 'node:url';
import { checkUrl, CHECK_USER_AGENT } from '../shared/url-check.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const OUT = path.resolve(ROOT, argValue('--out', 'public/data/citation-audit.json'));
const CONCURRENCY = Math.max(1, Math.min(Number(argValue('--concurrency', '24')) || 24, 48));
const TIMEOUT_MS = Math.max(1500, Math.min(Number(argValue('--timeout', '4500')) || 4500, 12000));
const LIMIT = Math.max(0, Number(argValue('--limit', '0')) || 0);
const FRESH = process.argv.includes('--fresh');
const RETRY_FAILED = process.argv.includes('--retry-failed');
const HOST_CONCURRENCY = Math.max(1, Math.min(Number(argValue('--host-concurrency', '3')) || 3, 6));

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

function isRiskRecord(r) {
  if (!r) return false;
  return r.status !== 'alive' || r.freshness === 'old';
}

function summarizeRecords(records) {
  const status = { alive: 0, dead: 0, blocked: 0, timeout: 0, error: 0, invalid: 0 };
  const freshness = { fresh: 0, caution: 0, old: 0, unknown: 0 };
  let checked = 0;
  let redirects = 0;
  let risk = 0;
  for (const r of records) {
    if (!r) continue;
    checked += 1;
    status[r.status] = (status[r.status] || 0) + 1;
    const f = r.freshness in freshness ? r.freshness : 'unknown';
    freshness[f] += 1;
    if (r.redirects > 0) redirects += 1;
    if (isRiskRecord(r)) risk += 1;
  }
  return { checked, status, freshness, redirects, risk };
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
for (const url of allUrls) {
  const prev = existing[url];
  if (prev && typeof prev === 'object') {
    const failed = ['timeout', 'error'].includes(prev.status);
    if (!RETRY_FAILED || !failed) {
      results[url] = prev;
      continue;
    }
  }
  pending.push(url);
}

const limited = LIMIT > 0 ? pending.slice(0, LIMIT) : pending;
console.log(`Checked already: ${Object.keys(results).length}. To check this run: ${limited.length}${LIMIT > 0 ? ` (limit ${LIMIT})` : ''}. Concurrency ${CONCURRENCY} (per-host ${HOST_CONCURRENCY}), timeout ${TIMEOUT_MS}ms.`);

// ---------- scheduler (global concurrency + gentle per-host cap) ----------
const hostQueues = new Map();
for (const url of limited) {
  const host = hostOf(url);
  if (!hostQueues.has(host)) hostQueues.set(host, []);
  hostQueues.get(host).push(url);
}
const hostOrder = [...hostQueues.keys()];
const hostCursorByWorker = new Array(CONCURRENCY).fill(0);
const activeByHost = new Map();

function takeNext(workerIndex) {
  if (!hostOrder.length) return null;
  const totalHosts = hostOrder.length;
  const start = hostCursorByWorker[workerIndex] % totalHosts;
  for (let i = 0; i < totalHosts; i += 1) {
    const idx = (start + i) % totalHosts;
    const host = hostOrder[idx];
    const q = hostQueues.get(host);
    if (!q || q.length === 0) continue;
    if ((activeByHost.get(host) || 0) >= HOST_CONCURRENCY) continue;
    hostCursorByWorker[workerIndex] = idx + 1;
    activeByHost.set(host, (activeByHost.get(host) || 0) + 1);
    return { host, url: q.shift() };
  }
  return null;
}

async function resolveHost(hostname) {
  const rows = await dns.lookup(hostname, { all: true, verbatim: true });
  return rows.map((r) => r.address);
}

let completed = 0;
let runChecked = 0;
const startedAt = Date.now();
let lastSave = Date.now();
const totalRun = limited.length;

function savePartial() {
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
      request: 'HTTP GET with Range bytes=0-131071, manual redirects (max 5), SSRF validation each hop',
      freshness_rules: { fresh_days: 183, caution_days: 548, old_after_days: 548 },
    },
    totals: {
      uniqueUrls: allUrls.length,
      checked: summary.checked,
      ...summary,
    },
    results,
  });
  lastSave = Date.now();
}

async function worker(workerIndex) {
  for (;;) {
    const next = takeNext(workerIndex);
    if (!next) {
      // Could be momentarily saturated by host caps; wait a tick if other workers are active.
      if (completed + 1 <= totalRun && Object.values(activeByHost).some((n) => n > 0)) {
        await new Promise((r) => setTimeout(r, 60));
        if (Object.values(hostQueues).some((q) => q.length > 0)) continue;
      }
      return;
    }
    let record;
    try {
      record = await checkUrl(next.url, {
        resolveHost,
        timeoutMs: TIMEOUT_MS,
        nowMs: Date.now(),
        userAgent: CHECK_USER_AGENT,
      });
    } catch (err) {
      record = {
        url: next.url,
        finalUrl: next.url,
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
    results[next.url] = record;
    activeByHost.set(next.host, Math.max(0, (activeByHost.get(next.host) || 1) - 1));
    runChecked += 1;
    completed += 1;
    if (runChecked % 50 === 0 || runChecked === totalRun) {
      const elapsed = ((Date.now() - startedAt) / 1000).toFixed(0);
      const rate = (runChecked / Math.max(1, Number(elapsed))).toFixed(1);
      console.log(`  ${runChecked}/${totalRun} this run · ${Object.keys(results).length}/${allUrls.length} total · ${elapsed}s · ${rate}/s · ${next.host} → ${record.status}/${record.freshness}/${record.httpCode ?? '-'}`);
    }
    if (Date.now() - lastSave > 20000) savePartial();
  }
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

savePartial();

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

// Top risk examples: dead first, then oldest, then blocked/timeout. Only real measured records.
const riskCandidates = [];
for (const [url, info] of urlInfo.entries()) {
  const r = results[url];
  if (!r) continue;
  if (!isRiskRecord(r)) continue;
  const first = info.occurrences[0];
  let score = 0;
  if (r.status === 'dead') score = 5000;
  else if (r.status === 'blocked') score = 2500;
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
const topBlocked = riskCandidates.filter((r) => ['blocked', 'timeout'].includes(r.status)).slice(0, 6);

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
    checked: summary.checked,
    ...summary,
  },
  freshnessOfAlive: (() => {
    const out = { fresh: 0, caution: 0, old: 0, unknown: 0 };
    for (const r of records) if (r.status === 'alive' && out[r.freshness] !== undefined) out[r.freshness] += 1;
    return out;
  })(),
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
console.log(`Checked ${Object.keys(results).length}/${allUrls.length} unique URLs (${pendingLeft} remaining).`);
console.log('Status:', summary.status);
console.log('Freshness (all):', summary.freshness);
console.log('Freshness (alive only):', globalSummary.freshnessOfAlive);
console.log('Risk records:', summary.risk);
console.log('Wrote:', path.relative(ROOT, OUT), '+ audit summary / categories / questions / 42 category files');
if (pendingLeft > 0) process.exitCode = 2;
