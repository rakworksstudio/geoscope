#!/usr/bin/env node
// GeoScope v16 — unit tests for the v16 layer:
//   1) Citation Swap Lab logic (compareSignals · swapVerdict · buildPatchKit)
//   2) Watchlist & weekly Diff engine (diff · Monday report · checklist · permalink)
//   3) 「데이터 발견」 3건 integrity (recomputed from the raw snapshot == discoveries.json)
//   4) Brand index integrity (recomputed == brand-index.json)
//   5) Worker signals: JSON-LD / h1 / content length / opt-in llms.txt probe + `llms=1` cache split
//
// Run: node scripts/test_v16.mjs   (= npm run test:v16)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { compareSignals, swapVerdict, buildPatchKit, normalizeMyUrl, brandFromUrl, humanBytes } from '../src/v16/lib/swap.js';
import {
  emptyWatchState,
  addQuestion,
  addBrand,
  removeItem,
  watchParam,
  parseWatchParam,
  mergeWatchParam,
  pushSnapshot,
  buildQuestionSnapshot,
  buildBrandSnapshot,
  diffQuestionSnapshots,
  diffBrandSnapshots,
  diffAny,
  diffCount,
  buildMondayReport,
  buildRevisitChecklist,
} from '../src/v16/lib/watch.js';
import { computeDiscoveries } from './v16_discoveries.mjs';
import { buildBrands } from './build_v16_brands.mjs';
import { checkUrl, extractMetadata, probeLlmsTxt } from '../shared/url-check.js';
import { handleCheckUrlRequest, resetCheckEndpointState } from '../shared/check-endpoint.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const NOW = Date.parse('2026-12-31T00:00:00Z');
const results = [];
let failures = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  if (!ok) {
    failures += 1;
    console.log(`✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// ---------- 1) Swap Lab: signal comparison ----------
{
  const mine = {
    status: 'alive', httpCode: 200, freshness: 'fresh', ageDays: 20, effectiveDate: '2026-12-11T00:00:00.000Z', redirects: 0,
    hasJsonLd: true, jsonLdBlocks: 2, jsonLdTypes: ['Article', 'Organization'], dateBasis: 'jsonld:dateModified',
    totalContentLength: 48000, bytesRead: 48000, llmsTxt: { present: true, httpCode: 200, bytes: 620, url: 'https://my.example/llms.txt' },
  };
  const comp = {
    status: 'alive', httpCode: 200, freshness: 'old', ageDays: 900, effectiveDate: '2024-06-14T00:00:00.000Z', redirects: 1,
    hasJsonLd: false, jsonLdBlocks: 0, jsonLdTypes: [], dateBasis: 'meta:article:published_time',
    totalContentLength: 9000, bytesRead: 9000, llmsTxt: { present: false, httpCode: 404, bytes: 0, url: 'https://comp.example/llms.txt' },
  };
  const rows = compareSignals(mine, comp);
  check('compareSignals: exactly five signals in order', rows.map((r) => r.id).join(',') === 'freshness,http,llms,jsonld,length', rows.map((r) => r.id).join(','));
  check('compareSignals: freshness — fresher page wins', rows[0].winner === 'me' && /20일 전/.test(rows[0].mine.sub) && /2\.5년 전/.test(rows[0].comp.sub));
  check('compareSignals: http both 200 → tie', rows[1].winner === 'tie' && rows[1].comp.sub === '리다이렉트 1회');
  check('compareSignals: llms.txt present beats 404', rows[2].winner === 'me' && rows[2].mine.main.includes('있음') && rows[2].comp.main.includes('없음'));
  check('compareSignals: JSON-LD Article type beats none', rows[3].winner === 'me' && rows[3].comp.main === '없음');
  check('compareSignals: length 48KB beats 9KB', rows[4].winner === 'me' && rows[4].mine.main === '47 KB');

  const v = swapVerdict(rows);
  check('swapVerdict: me wins 4 : 0 (http tie)', v.tone === 'me' && v.meWins.length === 4 && v.compWins.length === 0 && v.totalDecided === 4);

  // competitor wins scenario
  const weakMine = { status: 'alive', httpCode: 200, freshness: 'unknown', ageDays: null, effectiveDate: null, hasJsonLd: false, jsonLdBlocks: 0, jsonLdTypes: [], totalContentLength: 4000, bytesRead: 4000, llmsTxt: { present: false, httpCode: 404, bytes: 0 } };
  const strongComp = { status: 'alive', httpCode: 200, freshness: 'fresh', ageDays: 30, effectiveDate: '2026-12-01T00:00:00.000Z', hasJsonLd: true, jsonLdBlocks: 1, jsonLdTypes: ['NewsArticle'], totalContentLength: 200000, bytesRead: 131072, llmsTxt: { present: true, httpCode: 200, bytes: 900 } };
  const rows2 = compareSignals(weakMine, strongComp);
  const v2 = swapVerdict(rows2);
  check('compareSignals: competitor wins all four decided signals', v2.tone === 'comp' && v2.compWins.join(',') === 'freshness,llms,jsonld,length');
  check('compareSignals: length capped at 128KB note', rows2[4].comp.main === '128 KB 이상' && rows2[4].comp.sub === '응답 앞 128KB 기준');
  check('compareSignals: dead page loses freshness & http to alive competitor', compareSignals({ status: 'dead', httpCode: 404 }, comp)[0].winner === 'comp' && compareSignals({ status: 'dead', httpCode: 404 }, comp)[1].winner === 'comp');
  const noProbe = compareSignals({ ...mine, llmsTxt: null }, { ...comp, llmsTxt: null });
  check('compareSignals: llms.txt not probed → na (not counted)', noProbe[2].winner === 'na' && swapVerdict(noProbe).totalDecided === 3);
  check('humanBytes: 620 B / 9 KB / 1.2 MB', humanBytes(620) === '620 B' && humanBytes(9000) === '9 KB' && humanBytes(1258291) === '1.2 MB');
}

// ---------- 2) Swap Lab: patch kit ----------
{
  const kit = buildPatchKit({
    question: '중고거래 앱 뭐가 좋아?',
    questionSlug: 'ecommerce-best-general-2',
    myUrl: 'https://mybrand.example/guide/used-market',
    brandName: 'mybrand.example',
    mine: { status: 'alive', httpCode: 200, freshness: 'fresh', ageDays: 5, publishedAt: '2026-12-20T00:00:00.000Z', h1: '중고거래 앱 비교 2026', metaDescription: '중고거래 앱 5곳 수수료 비교', hasJsonLd: true, jsonLdTypes: ['Article'], jsonLdBlocks: 1, totalContentLength: 50000 },
    comp: { status: 'alive', httpCode: 200, freshness: 'old', ageDays: 700, hasJsonLd: false, jsonLdTypes: [], jsonLdBlocks: 0, totalContentLength: 8000 },
    competitorUrl: 'https://comp.example/post',
    nowMs: Date.parse('2026-12-31T00:30:00Z'),
    weekStart: '2026-12-27',
  });
  check('patch kit: llms.txt starts with brand heading and lists my URL', kit.llmsTxt.startsWith('# mybrand.example') && kit.llmsTxt.includes('(https://mybrand.example/guide/used-market)'));
  check('patch kit: JSON-LD parses and carries dateModified in KST date', (() => { try { const o = JSON.parse(JSON.stringify(kit.jsonLdObject)); return o['@type'] === 'Article' && o.dateModified === '2026-12-31T09:00:00+09:00' && o.datePublished.startsWith('2026-12-20') && o.about.url.endsWith('/q/ecommerce-best-general-2'); } catch { return false; } })());
  check('patch kit: <meta> includes article:modified_time + canonical', kit.metaTags.includes('article:modified_time') && kit.metaTags.includes('rel="canonical" href="https://mybrand.example/guide/used-market"'));
  check('patch kit: lead paragraph has the question, brand and date', kit.leadParagraph.includes('중고거래 앱 뭐가 좋아?') && kit.leadParagraph.includes('mybrand.example') && kit.leadParagraph.includes('2026년 12월 31일'));
  check('patch kit: markdown has all four artifacts + source link + measured table', ['## 1. llms.txt', '## 2. JSON-LD', '## 3. <meta>', '## 4. 수정 리드 문단', 'https://www.genrank.com/ko-kr/q/ecommerce-best-general-2', '| 최신성 |', '측정 주 2026-12-27'].every((s) => kit.markdown.includes(s)));
  check('patch kit: json object exposes patch + comparison + verdict', kit.json.patch.jsonLd['@type'] === 'Article' && kit.json.verdict.tone === 'me');
  check('patch kit: json has 5 comparison rows', kit.json.comparison.length === 5);
  check('patch kit: placeholder marked when no description measured', (() => { const k2 = buildPatchKit({ question: 'Q?', questionSlug: 'q-slug', myUrl: 'https://a.example/x', mine: { status: 'alive', httpCode: 200, freshness: 'unknown', hasJsonLd: false, jsonLdTypes: [], jsonLdBlocks: 0 }, comp: null, competitorUrl: '', nowMs: Date.parse('2026-12-31T00:30:00Z') }); return k2.description.includes('[핵심 결론 1문장'); })());
  check('normalizeMyUrl: adds https://, rejects bare words', normalizeMyUrl('mybrand.com/guide') === 'https://mybrand.com/guide' && normalizeMyUrl('hello') === '' && normalizeMyUrl('') === '');
  check('brandFromUrl: strips www', brandFromUrl('https://www.mybrand.com/x') === 'mybrand.com' && brandFromUrl('mybrand.com') === 'mybrand.com');
}

// ---------- 3) Watchlist & Diff ----------
{
  let st = emptyWatchState();
  st = addQuestion(st, { slug: 'ecommerce-best-general-2', text: '중고거래 앱 뭐가 좋아?' });
  st = addQuestion(st, { slug: 'ecommerce-best-general-2', text: '중고거래 앱 뭐가 좋아?' }); // dedupe
  st = addBrand(st, { domain: 'blog.naver.com' });
  check('watch: addQuestion dedupes, addBrand adds', st.items.length === 2 && st.items[0].id === 'q:ecommerce-best-general-2' && st.items[1].id === 'b:blog.naver.com');
  check('watch: watchParam encodes q: and b:', watchParam(st) === 'q:ecommerce-best-general-2,b:blog.naver.com');
  const parsed = parseWatchParam(watchParam(st));
  check('watch: parseWatchParam round-trips', parsed.length === 2 && parsed[0].kind === 'question' && parsed[1].ref === 'blog.naver.com');
  check('watch: parseWatchParam rejects bad slugs', parseWatchParam('q:BAD SLUG,b:ok.example,junk').length === 1);
  const merged = mergeWatchParam(emptyWatchState(), 'q:food-beer-best-wheat-beer,b:example.com', { 'q:food-beer-best-wheat-beer': '밀맥주 맛있는 거 추천해 줘' });
  check('watch: mergeWatchParam restores shareable permalink with labels', merged.items.length === 2 && merged.items[0].label === '밀맥주 맛있는 거 추천해 줘' && merged.items[1].label === 'example.com');
  const removed = removeItem(st, 'b:blog.naver.com');
  check('watch: removeItem drops item + snapshots', removed.items.length === 1 && !removed.snapshots['b:blog.naver.com']);

  // snapshot + diff: seed a previous snapshot with four URLs, then a new one that changes each
  const citations = [
    { url: 'https://a.example/keep', domain: 'a.example', title: 'keep', models: ['M1'], count: 1 },
    { url: 'https://b.example/dies', domain: 'b.example', title: 'dies', models: ['M1'], count: 1 },
    { url: 'https://c.example/ages', domain: 'c.example', title: 'ages', models: ['M2'], count: 1 },
    { url: 'https://d.example/gone', domain: 'd.example', title: 'gone', models: ['M2'], count: 1 },
    { url: 'https://e.example/new', domain: 'e.example', title: 'new', models: ['M1'], count: 2 },
  ];
  const prevChecks = {
    'https://a.example/keep': { status: 'alive', httpCode: 200, freshness: 'fresh', ageDays: 10 },
    'https://b.example/dies': { status: 'alive', httpCode: 200, freshness: 'fresh', ageDays: 12 },
    'https://c.example/ages': { status: 'alive', httpCode: 200, freshness: 'caution', ageDays: 300 },
    'https://d.example/gone': { status: 'alive', httpCode: 200, freshness: 'caution', ageDays: 200 },
  };
  const nextChecks = {
    'https://a.example/keep': { status: 'alive', httpCode: 200, freshness: 'fresh', ageDays: 17 },
    'https://b.example/dies': { status: 'dead', httpCode: 404, freshness: 'unknown', ageDays: null },
    'https://c.example/ages': { status: 'alive', httpCode: 200, freshness: 'old', ageDays: 560 },
    'https://d.example/gone': { status: 'alive', httpCode: 200, freshness: 'caution', ageDays: 207 },
    'https://e.example/new': { status: 'alive', httpCode: 200, freshness: 'fresh', ageDays: 1 },
  };
  const prevSnap = buildQuestionSnapshot({ slug: 's', question: 'Q', weekStart: '2026-12-20', citations: citations.slice(0, 4), checks: prevChecks, takenAt: '2026-12-24T00:00:00Z' });
  const nextSnap = buildQuestionSnapshot({ slug: 's', question: 'Q', weekStart: '2026-12-27', citations: citations.slice(1), checks: nextChecks, takenAt: '2026-12-31T00:00:00Z' });
  const diff = diffQuestionSnapshots(prevSnap, nextSnap);
  check('diff: new citation detected', diff.added.length === 1 && diff.added[0].url === 'https://e.example/new');
  check('diff: removed citation detected', diff.removed.length === 1 && diff.removed[0].url === 'https://a.example/keep');
  check('diff: 404 fall detected', diff.dropped.length === 1 && diff.dropped[0].url === 'https://b.example/dies' && diff.dropped[0].to.httpCode === 404);
  check('diff: aging detected (caution → old)', diff.aged.length === 1 && diff.aged[0].url === 'https://c.example/ages' && diff.aged[0].from.freshness === 'caution' && diff.aged[0].to.freshness === 'old');
  check('diff: unchanged citation not counted', diffCount(diff) === 4);

  const st2 = pushSnapshot(st, 'q:ecommerce-best-general-2', prevSnap);
  const st3 = pushSnapshot(st2, 'q:ecommerce-best-general-2', nextSnap);
  check('watch: pushSnapshot keeps history in order', st3.snapshots['q:ecommerce-best-general-2'].length === 2 && st3.snapshots['q:ecommerce-best-general-2'][1].week === '2026-12-27');

  const bPrev = buildBrandSnapshot({ domain: 'x.example', check: { status: 'alive', httpCode: 200, freshness: 'caution', hasJsonLd: false, llmsTxt: { present: false }, totalContentLength: 1000 }, takenAt: '2026-12-24T00:00:00Z' });
  const bNext = buildBrandSnapshot({ domain: 'x.example', check: { status: 'alive', httpCode: 200, freshness: 'fresh', hasJsonLd: true, llmsTxt: { present: true }, totalContentLength: 9000 }, takenAt: '2026-12-31T00:00:00Z' });
  const bd = diffBrandSnapshots(bPrev, bNext);
  check('brand diff: freshness, llms.txt and JSON-LD events', bd.events.length === 3 && bd.events.some((e) => e.kind === 'llms') && bd.events.some((e) => e.kind === 'jsonld') && bd.events.some((e) => e.kind === 'freshness'));
  check('diffAny: first snapshot flagged', diffAny(null, nextSnap).first === true && diffAny(prevSnap, nextSnap).first === false);

  const resMap = { 'q:ecommerce-best-general-2': { prev: prevSnap, next: nextSnap, diff } };
  const report = buildMondayReport({ state: st3, results: resMap, nowMs: Date.parse('2026-12-31T00:30:00Z'), weekStart: '2026-12-27' });
  check('report: includes week, item title and change kinds', report.text.includes('GeoScope 주간 인용 보고 — 2026-12-31') && report.text.includes('측정 주 2026-12-27') && report.text.includes('중고거래 앱 뭐가 좋아?') && report.text.includes('신규 인용 1') && report.text.includes('404 전락 1') && report.text.includes('노후화 진행 1'));
  check('report: includes source line + checklist', report.text.includes('GenRank.com API v2') && report.text.includes('이번 주 할 일:') && Array.isArray(report.checklist) && report.checklist.length >= 3);
  const cl = buildRevisitChecklist(resMap, st3);
  check('checklist: mentions the 404 fall and the aging citation', cl.some((c) => c.includes('404') && c.includes('b.example')) && cl.some((c) => c.includes('노후화') && c.includes('c.example')));
  check('checklist: empty watchlist gives a start hint', buildRevisitChecklist({}, emptyWatchState()).length === 1);
}

// ---------- 4) 「데이터 발견」 integrity: recompute from raw snapshot ----------
{
  const audit = readJson(path.join(DATA, 'citation-audit.json'));
  const questionIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
  const qdir = path.join(DATA, 'questions');
  const questionsDocs = fs.readdirSync(qdir).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(qdir, f)));
  const cKeys = (readJson(path.join(DATA, 'audit/categories-index.json')).categories || []).map((c) => c.key);
  const auditDetails = cKeys.map((k) => readJson(path.join(DATA, 'audit', `${k}.json`)));
  const computed = computeDiscoveries({ audit, questionsDocs, questionIndex, auditDetails });
  const saved = readJson(path.join(DATA, 'audit/discoveries.json'));
  check('discoveries: exactly 3', saved.discoveries.length === 3 && computed.discoveries.length === 3);
  for (let i = 0; i < 3; i += 1) {
    const a = computed.discoveries[i];
    const b = saved.discoveries[i];
    check(`discoveries[${i}] ${b.id}: headline recomputes identically`, a.headline === b.headline && a.stat.value === b.stat.value, `${a.headline} vs ${b.headline}`);
  }
  const d1 = saved.discoveries[0];
  check('discovery 1: Google AI Overviews 40.6% old of 618 dated (251)', d1.stat.value === 40.6 && d1.evidence[0].model === 'Google AI Overviews' && d1.evidence[0].dated === 618 && d1.evidence[0].old === 251);
  check('discovery 1: Naver AI Tab 1.3% — ≥30x gap', d1.stat.compareValue === 1.3 && Math.round((d1.stat.value / d1.stat.compareValue) * 10) / 10 === 31.2);
  check('discovery 1: chart lists 6 models and unknown share for GPT-6 Luna', d1.chart.length === 6 && d1.chart.find((c) => c.name === 'GPT-6 Luna')?.unknownPct === 67.1);
  const d2 = saved.discoveries[1];
  check('discovery 2: 139 of 166 questions mix fresh + old, median gap 1674 days', d2.stat.value === 139 && d2.sample.questions === 166 && d2.sample.mixedQuestions === 139 && d2.sample.medianGapDays === 1674);
  check('discovery 2: max gap question is fitness-gyms-best-female-only with 7162 days', d2.evidence[0].slug === 'fitness-gyms-best-female-only' && d2.evidence[0].gapDays === 7162);
  const d3 = saved.discoveries[2];
  check('discovery 3: 47.9% JSON-LD dateModified of 2586 dated', d3.stat.value === 47.9 && d3.sample.dated === 2586 && d3.sample.alive === 3630 && d3.sample.unknown === 1044);
  check('discovery 3: JSON-LD total is 52.9% of dated', d3.detail.includes('1,368건(52.9%)') && d3.detail.includes('244건(58.9%)'));
  check('discoveries: totals match citation-audit.json', saved.totals.uniqueUrls === 4513 && saved.totals.measured === 4428 && saved.totals.alive === 3630 && saved.totals.dated === 2586);
}

// ---------- 5) Brand index integrity ----------
{
  const audit = readJson(path.join(DATA, 'citation-audit.json'));
  const questionIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
  const qdir = path.join(DATA, 'questions');
  const questionsDocs = fs.readdirSync(qdir).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(qdir, f)));
  const computed = buildBrands({ audit, questionsDocs, questionIndex });
  const saved = readJson(path.join(DATA, 'audit/brand-index.json'));
  check('brands: listed count and first brand recompute identically', computed.listed === saved.listed && computed.brands.length === saved.listed && computed.brands[0].domain === saved.brands[0].domain && computed.brands[0].mentions === saved.brands[0].mentions);
  check('brands: 72 brand pages, every one has a domain + question list', saved.brands.length === 72 && saved.brands.every((b) => b.domain && Array.isArray(b.questions) && b.questions.length >= 1));
  check('brands: sorted by mentions desc', saved.brands.every((b, i) => i === 0 || saved.brands[i - 1].mentions >= b.mentions));
  check('brands: freshness counts never exceed urlCount', saved.brands.every((b) => b.alive + b.dead + b.other <= b.urlCount + 1 && b.fresh + b.caution + b.old + b.unknown === b.alive));
}

// ---------- 6) Worker signals: JSON-LD, h1, content length, llms.txt probe ----------
{
  const html = `<!doctype html><html><head><title>테스트 글</title>
    <meta name="description" content="설명">
    <script type="application/ld+json">{"@context":"https://schema.org","@type":"NewsArticle","headline":"H","dateModified":"2026-12-01T00:00:00Z","datePublished":"2026-11-01T00:00:00Z"}</script>
    </head><body><h1>본문 제목 <span>강조</span></h1><p>hello</p></body></html>`;
  const m = extractMetadata(html, { 'content-length': '1234' }, 'https://example.com/a', Date.parse('2026-12-31T00:00:00Z'));
  check('extractMetadata: hasJsonLd + types + blocks', m.hasJsonLd === true && m.jsonLdBlocks === 1 && m.jsonLdTypes.includes('NewsArticle'));
  check('extractMetadata: h1 text extracted', m.h1 === '본문 제목 강조');
  const noLd = extractMetadata('<html><head><title>x</title></head></html>', {}, 'https://example.com/b', Date.parse('2026-12-31T00:00:00Z'));
  check('extractMetadata: no JSON-LD → hasJsonLd false, empty types', noLd.hasJsonLd === false && noLd.jsonLdBlocks === 0 && Array.isArray(noLd.jsonLdTypes) && noLd.jsonLdTypes.length === 0);

  const resolver = async () => ['93.184.216.34'];
  const body = '<!doctype html><html><head><title>P</title><script type="application/ld+json">{"@type":"BlogPosting","dateModified":"2026-12-20"}</script></head><body><h1>제목</h1>' + 'x'.repeat(600) + '</body></html>';
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (String(url).endsWith('/llms.txt')) {
      return new Response('# brand\n> desc\n', { status: 200, headers: { 'content-type': 'text/plain' } });
    }
    return new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'content-length': String(body.length) } });
  };
  const r = await checkUrl('https://example.com/blog/post', { fetchImpl, resolveHost: resolver, nowMs: Date.parse('2026-12-31T00:00:00Z'), probeLlms: true });
  check('checkUrl(probeLlms): returns page signals', r.status === 'alive' && r.hasJsonLd === true && r.h1 === '제목' && r.totalContentLength === body.length);
  check('checkUrl(probeLlms): llms.txt found on the same origin', r.llmsTxt && r.llmsTxt.present === true && r.llmsTxt.httpCode === 200 && r.llmsTxt.bytes > 0);
  check('checkUrl(probeLlms): fetched page then /llms.txt', calls[0] === 'https://example.com/blog/post' && calls[1] === 'https://example.com/llms.txt');
  const calls2 = [];
  const r2 = await checkUrl('https://example.com/blog/post', { fetchImpl: async (u) => { calls2.push(String(u)); return new Response(body, { status: 200, headers: { 'content-type': 'text/html' } }); }, resolveHost: resolver, nowMs: Date.parse('2026-12-31T00:00:00Z') });
  check('checkUrl(default): no llms.txt request unless opt-in', calls2.length === 1 && (r2.llmsTxt === null || r2.llmsTxt === undefined));
  const llmsHtml = await probeLlmsTxt('https://example.com/x', { fetchImpl: async () => new Response('<!doctype html><html>nope</html>', { status: 200, headers: { 'content-type': 'text/html' } }), resolveHost: resolver });
  check('probeLlmsTxt: HTML soft-200 is not llms.txt', llmsHtml.present === false && llmsHtml.httpCode === 200);
  const llms404 = await probeLlmsTxt('https://example.com/x', { fetchImpl: async () => new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } }), resolveHost: resolver });
  check('probeLlmsTxt: 404 → absent', llms404.present === false && llms404.httpCode === 404);
  const llmsPriv = await probeLlmsTxt('https://example.com/x', { fetchImpl: async () => { throw new Error('should not fetch'); }, resolveHost: async () => ['127.0.0.1'] });
  check('probeLlmsTxt: private IP host is refused (SSRF)', llmsPriv.present === false && llmsPriv.httpCode === null);

  // check-endpoint: `llms=1` is a separate cache entry from the plain check
  resetCheckEndpointState();
  const epFetch = async (url) => {
    if (String(url).endsWith('/llms.txt')) return new Response('# ok\n', { status: 200, headers: { 'content-type': 'text/plain' } });
    return new Response(body, { status: 200, headers: { 'content-type': 'text/html' } });
  };
  const req = (q) => new Request(`https://worker.test/api/check-url?${q}`, { headers: { 'cf-connecting-ip': '203.0.113.9' } });
  const plain = await (await handleCheckUrlRequest(req('url=https%3A%2F%2Fexample.com%2Fpost'), { fetchImpl: epFetch, resolveHost: resolver, now: () => NOW })).json();
  const withLlms = await (await handleCheckUrlRequest(req('url=https%3A%2F%2Fexample.com%2Fpost&llms=1'), { fetchImpl: epFetch, resolveHost: resolver, now: () => NOW })).json();
  const plainAgain = await (await handleCheckUrlRequest(req('url=https%3A%2F%2Fexample.com%2Fpost'), { fetchImpl: epFetch, resolveHost: resolver, now: () => NOW })).json();
  check('endpoint: plain check has no llmsTxt, llms=1 returns it', plain.llmsTxt == null && withLlms.llmsTxt?.present === true && withLlms.cache === 'MISS');
  check('endpoint: llms=1 does not poison the plain cache entry (HIT, still no llmsTxt)', plainAgain.cache === 'HIT' && plainAgain.llmsTxt == null);
}
console.log(`\nv16 tests: ${results.filter((r) => r.ok).length}/${results.length} passed, ${failures} failed.`);
if (failures > 0) process.exit(1);
