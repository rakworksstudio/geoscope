#!/usr/bin/env node
// GeoScope v18 — build the ONE pre-computed, real GenRank.com comparison that the static
// home page (SSR/prerendered HTML) shows without any click.
//
//   node scripts/build_v18_demo.mjs --fetch   # call the live Worker (GenRank.com API v2 +
//                                             # /api/check-url?llms=1 for both URLs) and rewrite
//                                             # public/data/audit/demo-comparison.json
//   node scripts/build_v18_demo.mjs           # offline rebuild: recompute rows/verdict/patch
//                                             # from the committed raw Worker checks (deterministic)
//
// Every number in the output comes from a real response stored under `checks`:
//   question  ← Worker /api/genrank/question?slug=ecommerce-best-general-2 (GenRank.com API v2)
//   comp/mine ← Worker /api/check-url?url=<citation>&llms=1 (real HTTP GET)
// Nothing is invented. Re-run `npm run demo:refresh` to refresh the measurement (the Worker
// caches each URL for 24 h, so checkedAt moves at most once a day).
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { buildPatchKit, buildHeadDiff, freshnessClass, humanBytes } from '../src/v16/lib/swap.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public/data/audit/demo-comparison.json');
const WORKER = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev';

// The example pair — both URLs are REAL citations for this question in GenRank.com API v2
// (measured week 2026-12-27, both cited by Naver AI Briefing; verified again on --fetch).
export const DEMO = {
  slug: 'ecommerce-best-general-2',
  competitorUrl: 'https://steadimo.com/joonggonara-vs-beongaejangteo/',
  myUrl: 'https://seirock.com/post-used-market-compare',
};

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

// curl is used (not fetch) so the same command works in this environment's proxy and locally.
function getJson(url) {
  const text = execFileSync('curl', ['-sS', '--max-time', '40', url], { encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
  let body = null;
  try {
    body = JSON.parse(text);
  } catch {
    body = null;
  }
  if (!body || body.ok === false) throw new Error(`${url} → ${body?.code || 'invalid JSON'}`);
  return body;
}

function kstDateTime(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const k = new Date(t + 9 * 3600 * 1000);
  const p = (n) => String(n).padStart(2, '0');
  return `${k.getUTCFullYear()}-${p(k.getUTCMonth() + 1)}-${p(k.getUTCDate())} ${p(k.getUTCHours())}:${p(k.getUTCMinutes())} KST`;
}

function freshText(check) {
  if (!check) return '—';
  if (check.status !== 'alive') return `응답 없음 (HTTP ${check.httpCode ?? '—'})`;
  const map = { fresh: '최신 (6개월 이내)', caution: '주의 (6~18개월)', old: '오래됨 (18개월 초과)', unknown: '날짜 미상' };
  return map[freshnessClass(check)] || '날짜 미상';
}

function ageText(check) {
  if (!check || typeof check.ageDays !== 'number') return '날짜 미상';
  return `${Number(check.ageDays).toLocaleString('ko-KR')}일 전`;
}

function freshShort(check) {
  if (!check || check.status !== 'alive') return '응답 없음';
  return { fresh: '최신', caution: '주의', old: '오래됨', unknown: '날짜 미상' }[freshnessClass(check)] || '날짜 미상';
}

/** One-line delta for each of the five signals, computed from the two real checks only. */
function buildDeltas(rows, mine, comp) {
  const out = {};
  for (const r of rows) {
    const label = r.winner === 'me' ? '내 페이지' : r.winner === 'comp' ? '경쟁사' : r.winner === 'tie' ? '동률' : '판정 보류';
    let delta = '';
    if (r.id === 'freshness') {
      const d = mine.ageDays != null && comp.ageDays != null ? Math.abs(Number(comp.ageDays) - Number(mine.ageDays)) : null;
      delta = r.winner === 'comp' ? `경쟁사가 ${d != null ? `${d}일 ` : ''}더 최신 (${freshShort(comp)} vs ${freshShort(mine)})` : r.winner === 'me' ? `내 페이지가 ${d != null ? `${d}일 ` : ''}더 최신 (${freshShort(mine)} vs ${freshShort(comp)})` : '같은 구간 또는 판정 보류';
    } else if (r.id === 'http') {
      delta = comp.httpCode === mine.httpCode ? `둘 다 HTTP ${mine.httpCode}` : `경쟁사 HTTP ${comp.httpCode} vs 내 페이지 HTTP ${mine.httpCode}`;
    } else if (r.id === 'llms') {
      const c = comp.llmsTxt || {};
      const m = mine.llmsTxt || {};
      delta = c.present === m.present ? `둘 다 ${c.present ? '있음' : '없음'} (HTTP ${c.present ? c.httpCode : m.httpCode ?? '—'})` : `경쟁사 ${c.present ? '있음' : '없음'} vs 내 페이지 ${m.present ? '있음' : '없음'}`;
    } else if (r.id === 'jsonld') {
      const cb = comp.jsonLdBlocks ?? 0;
      const mb = mine.jsonLdBlocks ?? 0;
      delta = cb === mb && cb > 0 ? `둘 다 ${cb}블록 — 유형만 다름` : `경쟁사 ${cb}블록 vs 내 페이지 ${mb}블록`;
    } else if (r.id === 'length') {
      const ml = Number(mine.totalContentLength ?? 0);
      const cl = Number(comp.totalContentLength ?? 0);
      const ratio = ml > 0 && cl > 0 ? Math.max(ml, cl) / Math.min(ml, cl) : null;
      const big = cl > ml ? '경쟁사' : '내 페이지';
      delta = `${big}가 ${ratio && ratio >= 1.2 ? `약 ${ratio.toFixed(1)}배 ` : ''}큼 (${humanBytes(cl)} vs ${humanBytes(ml)})`;
    }
    out[r.id] = { winner: r.winner, winnerKo: label, delta };
  }
  return out;
}

export function buildDerived({ question, checks, capturedAtMs }) {
  const { comp, mine } = checks;
  const kit = buildPatchKit({
    question: question.text,
    questionSlug: question.slug,
    myUrl: mine.url,
    brandName: mine.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0],
    mine,
    comp,
    competitorUrl: comp.url,
    nowMs: capturedAtMs,
    weekStart: question.weekStart,
  });
  const headDiff = buildHeadDiff(mine, comp);
  const deltas = buildDeltas(kit.rows, mine, comp);
  return {
    kit: {
      rows: kit.rows.map((r) => ({ id: r.id, label: r.label, winner: r.winner, why: r.why, mine: r.mine, comp: r.comp })),
      verdict: kit.verdict,
      patch: { llmsTxt: kit.llmsTxt, jsonLd: kit.jsonLd, metaTags: kit.metaTags, leadParagraph: kit.leadParagraph, jsonLdObject: kit.jsonLdObject },
      headline: kit.headline,
      todayIso: kit.todayIso,
    },
    headDiff,
    deltas,
  };
}

function trimEvidence(check) {
  // Keep only the fields the page/tests read — this JSON ships to the browser inside the page.
  const keep = [
    'url', 'finalUrl', 'checkedAt', 'status', 'httpCode', 'redirects', 'pageTitle', 'metaDescription', 'h1', 'canonical', 'robots',
    'ogTitle', 'jsonLdBlocks', 'jsonLdTypes', 'hasJsonLd', 'dateSources', 'jsonLdDates', 'metaDates', 'responseHeaders',
    'contentLength', 'totalContentLength', 'llmsTxt', 'publishedAt', 'modifiedAt', 'effectiveDate', 'dateBasis', 'datePrecision',
    'ageDays', 'ageMonths', 'freshness', 'cache', 'error',
  ];
  const out = {};
  for (const k of keep) if (check[k] !== undefined) out[k] = check[k];
  return out;
}

async function fetchFresh() {
  const q = await getJson(`${WORKER}/api/genrank/question?slug=${encodeURIComponent(DEMO.slug)}`);
  const citations = Array.isArray(q.citations) ? q.citations : [];
  const compCit = citations.find((c) => c.url === DEMO.competitorUrl);
  const mineCit = citations.find((c) => c.url === DEMO.myUrl);
  if (!compCit || !mineCit) throw new Error('demo URLs are not both citations in the live GenRank.com answer for this question');

  const [compRaw, mineRaw] = await Promise.all([
    getJson(`${WORKER}/api/check-url?url=${encodeURIComponent(DEMO.competitorUrl)}&llms=1`),
    getJson(`${WORKER}/api/check-url?url=${encodeURIComponent(DEMO.myUrl)}&llms=1`),
  ]);
  const comp = trimEvidence({ ...compRaw });
  const mine = trimEvidence({ ...mineRaw });
  delete comp.cache;
  delete mine.cache;

  let categoryName = '';
  try {
    const opp = readJson(path.join(ROOT, 'public/data/audit/opportunities.json'));
    categoryName = (opp.questions || []).find((x) => x.slug === DEMO.slug)?.categoryName || '';
  } catch {
    categoryName = '';
  }

  const capturedAtMs = Date.now();
  const question = {
    slug: DEMO.slug,
    text: q.question || '중고거래 앱 뭐가 좋아?',
    categoryName,
    genrankUrl: `https://www.genrank.com/ko-kr/q/${DEMO.slug}`,
    weekStart: q.week_start || null,
    measuredAt: q.measured_at || null,
    fetchedAt: q.fetchedAt || null,
    responseCount: q.response_count ?? null,
    modelCount: q.model_count ?? null,
    citationTotal: q.citation_total ?? citations.reduce((n, c) => n + (c.count || 1), 0),
    uniqueCitations: q.unique_citations ?? citations.length,
  };
  const competitor = {
    url: comp.url,
    host: comp.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0],
    citedBy: compCit.models || [],
    citedCount: compCit.count ?? 1,
    httpCode: comp.httpCode,
    status: comp.status,
    checkedAt: comp.checkedAt,
  };
  const mineMeta = {
    url: mine.url,
    host: mine.url.replace(/^https?:\/\/(www\.)?/, '').split('/')[0],
    citedBy: mineCit.models || [],
    citedCount: mineCit.count ?? 1,
    httpCode: mine.httpCode,
    status: mine.status,
    checkedAt: mine.checkedAt,
  };

  const doc = {
    version: 18,
    generatedAt: new Date(capturedAtMs).toISOString(),
    capturedAtMs,
    source:
      'GenRank.com API v2 주간 응답(질문 인용 목록) + GeoScope Worker /api/check-url?llms=1 실제 HTTP 실측 — 아래 checks가 원본 응답입니다.',
    checkedAtKst: kstDateTime(mine.checkedAt || comp.checkedAt),
    question,
    competitor,
    mine: mineMeta,
    checks: { comp, mine },
  };
  const derived = buildDerived({ question: doc.question, checks: doc.checks, capturedAtMs });
  return { ...doc, ...derived };
}

function rebuild() {
  if (!fs.existsSync(OUT)) throw new Error('demo-comparison.json missing — run `node scripts/build_v18_demo.mjs --fetch` once.');
  const prev = readJson(OUT);
  const derived = buildDerived({ question: prev.question, checks: prev.checks, capturedAtMs: prev.capturedAtMs });
  return { ...prev, ...derived };
}

function validate(doc) {
  const errs = [];
  if (!doc?.question?.slug || !doc.question.genrankUrl?.startsWith('https://www.genrank.com/ko-kr/q/')) errs.push('question.genrankUrl');
  if (!doc?.competitor?.url || !doc?.mine?.url) errs.push('missing URLs');
  if (!doc?.checks?.comp || !doc?.checks?.mine) errs.push('missing raw checks');
  if (!Array.isArray(doc?.kit?.rows) || doc.kit.rows.length !== 5) errs.push('kit.rows must have 5 signals');
  for (const c of [doc.checks?.comp, doc.checks?.mine]) {
    if (!c) continue;
    if (c.status !== 'alive' && c.status !== 'dead') errs.push(`check ${c.url} status ${c.status}`);
    if (typeof c.httpCode !== 'number') errs.push(`check ${c.url} httpCode missing`);
    if (!c.checkedAt) errs.push(`check ${c.url} checkedAt missing`);
  }
  if (!doc?.kit?.patch?.llmsTxt?.startsWith('# ') || !doc?.kit?.patch?.jsonLd?.includes('"@context": "https://schema.org"')) errs.push('patch incomplete');
  if (errs.length) throw new Error(`demo-comparison invalid: ${errs.join(', ')}`);
  return doc;
}

async function main() {
  const fetchMode = process.argv.includes('--fetch');
  const doc = validate(fetchMode ? await fetchFresh() : rebuild());
  fs.writeFileSync(OUT, JSON.stringify(doc, null, 2) + '\n');
  const v = doc.kit.verdict;
  console.log(
    `demo comparison → ${path.relative(ROOT, OUT)} · q="${doc.question.text}" (${doc.question.slug}, week ${doc.question.weekStart}) · verdict ${v.compWins.length}:${v.meWins.length} (${v.tone}) · comp HTTP ${doc.checks.comp.httpCode} ${doc.checks.comp.freshness} vs mine HTTP ${doc.checks.mine.httpCode} ${doc.checks.mine.freshness} · checked ${doc.checkedAtKst}`,
  );
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
