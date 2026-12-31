#!/usr/bin/env node
// GeoScope v17 — unit tests for the v17 layer:
//   1) freshnessScore correction: `unknown` is never ranked below `old` (explicit uncertainty)
//   2) confidence/source chips (JSON-LD 유일 근거 · 날짜 미상 · 판정 보류 · 실측 시각 · live vs cache)
//   3) HTTP response header / <head> head diff + raw dump
//   4) watchlist localStorage sanitizer (F-2: {items:[null]}, snapshots:null, …)
//   5) Citation Expiry Receipt builder + text (real fields only, no invented numbers)
//   6) v17 search index integrity (166 · 72 · 42 recomputed from the audit files)
//   7) Worker v17 fields: safe header allowlist (no set-cookie/server leak), canonical, dateSources, dates
//   8) ⌘K palette search (questions · brands · categories · actions)
//
// Run: node scripts/test_v17.mjs   (= npm run test:v17)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  compareFreshness,
  compareSignals,
  swapVerdict,
  dateBasisChip,
  measurementChip,
  cellChips,
  buildHeadDiff,
  headRawDump,
  HEAD_DIFF_STATUS_KO,
  FRESH_RANK,
} from '../src/v16/lib/swap.js';
import { buildReceipt, receiptText, kstDateTime, barcodeBits, WINNER_KO } from '../src/v16/lib/receipt.js';
import { parseWatchStorage, sanitizeWatchState, emptyWatchState } from '../src/v16/lib/watch.js';
import { buildPaletteGroups } from '../src/v16/lib/palette.js';
import { buildSearchIndex } from './build_v17_search_index.mjs';
import { checkUrl, extractMetadata, pickSafeResponseHeaders, SAFE_RESPONSE_HEADERS } from '../shared/url-check.js';
import { handleCheckUrlRequest, resetCheckEndpointState } from '../shared/check-endpoint.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const AUDIT = path.join(DATA, 'audit');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const NOW = Date.parse('2026-12-31T00:30:00Z');
const results = [];
let failures = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  if (!ok) {
    failures += 1;
    console.log(`✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// ---------- 1) freshness uncertainty model ----------
{
  const alive = (freshness, extra = {}) => ({ status: 'alive', httpCode: 200, freshness, ageDays: freshness === 'fresh' ? 10 : freshness === 'caution' ? 300 : freshness === 'old' ? 900 : null, ...extra });
  check('FRESH_RANK: unknown is not ranked below old', FRESH_RANK.unknown >= FRESH_RANK.old);
  check('compareFreshness: unknown vs old → na (판정 보류, never a loss)', compareFreshness(alive('unknown'), alive('old')).winner === 'na' && compareFreshness(alive('old'), alive('unknown')).winner === 'na');
  check('compareFreshness: unknown vs old reason is explicit', compareFreshness(alive('unknown'), alive('old')).reason === 'unknown-vs-old');
  check('compareFreshness: unknown vs fresh → fresh wins', compareFreshness(alive('unknown'), alive('fresh')).winner === 'comp' && compareFreshness(alive('fresh'), alive('unknown')).winner === 'me');
  check('compareFreshness: unknown vs caution → caution wins', compareFreshness(alive('caution'), alive('unknown')).winner === 'me' && compareFreshness(alive('unknown'), alive('caution')).winner === 'comp');
  check('compareFreshness: unknown vs unknown → na (both unknown)', compareFreshness(alive('unknown'), alive('unknown')).winner === 'na' && compareFreshness(alive('unknown'), alive('unknown')).reason === 'both-unknown');
  check('compareFreshness: fresh > caution > old', compareFreshness(alive('fresh'), alive('caution')).winner === 'me' && compareFreshness(alive('caution'), alive('old')).winner === 'me' && compareFreshness(alive('old'), alive('fresh')).winner === 'comp');
  check('compareFreshness: same class → tie', compareFreshness(alive('fresh'), alive('fresh')).winner === 'tie');
  const dead = { status: 'dead', httpCode: 404 };
  check('compareFreshness: alive beats dead, both dead → tie', compareFreshness(alive('unknown'), dead).winner === 'me' && compareFreshness(dead, alive('unknown')).winner === 'comp' && compareFreshness(dead, dead).winner === 'tie');

  // the exact v16 regression: an unreadable competitor date must NOT lose to an 18-month+ page
  const mineUnknown = alive('unknown', { dateBasis: null, ageDays: null, hasJsonLd: true, jsonLdBlocks: 1, jsonLdTypes: ['Article'], totalContentLength: 30000, llmsTxt: { present: true, httpCode: 200, bytes: 300 } });
  const compOld = alive('old', { dateBasis: 'jsonld:dateModified', dateSources: ['jsonld:dateModified'], ageDays: 1737, hasJsonLd: true, jsonLdBlocks: 3, jsonLdTypes: ['Article'], totalContentLength: 40000, llmsTxt: { present: false, httpCode: 404, bytes: 0 } });
  const rows = compareSignals(mineUnknown, compOld);
  check('compareSignals: freshness unknown vs old → winner "na" (not comp)', rows[0].winner === 'na' && /판정 보류/.test(rows[0].why), rows[0].why);
  check('compareSignals: unknown freshness cell says 날짜 미상 · 판정 보류', rows[0].mine.main === '날짜 미상' && rows[0].mine.chips.includes('날짜 미상 · 판정 보류'));
  const v = swapVerdict(rows);
  check('swapVerdict: 판정 보류 signal is excluded from decided wins', !v.compWins.includes('freshness') && !v.meWins.includes('freshness') && v.pending === 1 && v.totalDecided === 2, JSON.stringify(v));
  check('swapVerdict: verdict line mentions 판정 보류', /판정 보류 1/.test(v.line), v.line);
}

// ---------- 2) confidence / source chips ----------
{
  const base = { status: 'alive', httpCode: 200, checkedAt: '2026-12-31T00:30:00Z', cache: 'MISS' };
  check('dateBasisChip: JSON-LD sole source → JSON-LD 유일 근거', dateBasisChip({ ...base, dateBasis: 'jsonld:dateModified', dateSources: ['jsonld:dateModified'] }) === 'JSON-LD 유일 근거');
  check('dateBasisChip: JSON-LD + other sources → JSON-LD 근거', dateBasisChip({ ...base, dateBasis: 'jsonld:dateModified', dateSources: ['jsonld:dateModified', 'meta:article:modified_time'] }) === 'JSON-LD 근거');
  check('dateBasisChip: meta → <meta> 태그 근거', dateBasisChip({ ...base, dateBasis: 'meta:article:modified_time', dateSources: ['meta:article:modified_time'] }) === '<meta> 태그 근거');
  check('dateBasisChip: Last-Modified header → 약한 근거 표시', dateBasisChip({ ...base, dateBasis: 'header:last-modified', dateSources: ['header:last-modified'] }) === 'Last-Modified 헤더 근거');
  check('dateBasisChip: URL path / Naver', dateBasisChip({ ...base, dateBasis: 'url_path' }) === 'URL 경로 날짜 근거' && dateBasisChip({ ...base, dateBasis: 'naver:se_publishDate' }) === '네이버 블로그 발행일');
  check('dateBasisChip: no basis → 날짜 미상 · 판정 보류; dead → null', dateBasisChip({ ...base, dateBasis: null }) === '날짜 미상 · 판정 보류' && dateBasisChip({ status: 'dead', httpCode: 404 }) === null);
  check('measurementChip: MISS → 실측 HH:MM KST · 방금 실측', measurementChip(base) === '실측 09:30 KST · 방금 실측', measurementChip(base));
  check('measurementChip: HIT → 실측 HH:MM KST · 24h 캐시', measurementChip({ ...base, cache: 'HIT' }) === '실측 09:30 KST · 24h 캐시');
  check('measurementChip: no timestamp → cache only', measurementChip({ cache: 'HIT' }) === '24h 캐시');
  check('cellChips: dead page → HTTP code chip only', cellChips({ status: 'dead', httpCode: 404 }, 'freshness')[0] === 'HTTP 404 · 응답 없음');
  const rows = compareSignals(
    { ...base, freshness: 'fresh', ageDays: 5, dateBasis: 'meta:article:modified_time', dateSources: ['meta:article:modified_time'], hasJsonLd: true, jsonLdBlocks: 1, jsonLdTypes: ['Article'], totalContentLength: 50000, llmsTxt: { present: true, httpCode: 200, bytes: 500 } },
    { ...base, freshness: 'old', ageDays: 1737, dateBasis: 'jsonld:dateModified', dateSources: ['jsonld:dateModified'], hasJsonLd: true, jsonLdBlocks: 3, jsonLdTypes: ['Article'], totalContentLength: 40000, llmsTxt: { present: false, httpCode: 404, bytes: 0 }, cache: 'HIT' },
  );
  check('compareSignals: every row carries chips for both sides', rows.every((r) => Array.isArray(r.mine.chips) && Array.isArray(r.comp.chips)));
  check('compareSignals: freshness chips carry basis + measured time/cache', rows[0].mine.chips.includes('<meta> 태그 근거') && rows[0].comp.chips.includes('JSON-LD 유일 근거') && rows[0].comp.chips.some((c) => c.includes('실측 09:30 KST · 24h 캐시')));
  check('compareSignals: llms row carries llms=1 probe chip', rows[2].mine.chips.some((c) => c.includes('llms=1 프로브 · HTTP 200')) && rows[2].comp.chips.some((c) => c.includes('llms=1 프로브 · HTTP 404')));
}

// ---------- 3) head diff + raw dump ----------
{
  const tick = Date.parse('2026-12-31T00:30:00Z');
  const html = `<!doctype html><html><head><title>내 글</title>
    <link rel="canonical" href="https://my.example/guide">
    <meta name="robots" content="index,follow">
    <meta name="description" content="내 설명">
    <meta property="article:modified_time" content="2026-12-20T00:00:00Z">
    <script type="application/ld+json">{"@type":"Article","dateModified":"2026-12-21T00:00:00Z","datePublished":"2026-01-01T00:00:00Z"}</script>
    </head><body><h1>제목</h1></body></html>`;
  const meta = extractMetadata(html, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600', 'last-modified': 'Mon, 15 Dec 2026 00:00:00 GMT', 'x-robots-tag': 'index', 'content-length': '2000' }, 'https://my.example/guide', tick);
  check('extractMetadata: canonical parsed', meta.canonical === 'https://my.example/guide');
  check('extractMetadata: robots parsed', meta.robots === 'index,follow');
  check('extractMetadata: dateSources lists every candidate in precedence order', meta.dateSources.join(' > ') === 'jsonld:dateModified > meta:article:modified_time > jsonld:datepublished > header:last-modified', meta.dateSources.join(' > '));
  check('extractMetadata: raw JSON-LD / meta dates kept for the head diff', meta.jsonLdDates.modified === '2026-12-21T00:00:00Z' && meta.metaDates.modified === '2026-12-20T00:00:00Z' && meta.jsonLdDates.published === '2026-01-01T00:00:00Z');

  const mine = {
    status: 'alive', httpCode: 200, checkedAt: '2026-12-31T00:30:00Z', responseHeaders: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=600', 'x-robots-tag': 'index', 'content-length': '2000' },
    canonical: 'https://my.example/guide', robots: 'index,follow', pageTitle: '내 글', metaDescription: '내 설명',
    jsonLdBlocks: 1, jsonLdTypes: ['Article'], jsonLdDates: { modified: '2026-12-21T00:00:00Z', published: '2026-01-01T00:00:00Z' }, metaDates: { modified: '2026-12-20T00:00:00Z', published: null },
    dateBasis: 'jsonld:dateModified', dateSources: ['jsonld:dateModified', 'meta:article:modified_time'], llmsTxt: { present: true, httpCode: 200, bytes: 620 },
  };
  const comp = {
    status: 'alive', httpCode: 200, checkedAt: '2026-12-31T00:30:00Z', responseHeaders: { 'content-type': 'text/html', 'cache-control': 'no-cache', 'last-modified': 'Wed, 12 Mar 2014 00:00:00 GMT' },
    canonical: null, robots: null, pageTitle: '경쟁 글', metaDescription: '내 설명',
    jsonLdBlocks: 0, jsonLdTypes: [], jsonLdDates: { modified: null, published: null }, metaDates: { modified: null, published: null },
    dateBasis: null, dateSources: [], llmsTxt: { present: false, httpCode: 404, bytes: 0 },
  };
  const diff = buildHeadDiff(mine, comp);
  const byKey = Object.fromEntries(diff.map((r) => [r.key, r]));
  check('buildHeadDiff: HTTP status row', byKey.http.status === 'same' && byKey.http.mine === 'HTTP 200 · alive');
  check('buildHeadDiff: Content-Type differs', byKey['header:content-type'].status === 'diff' && byKey['header:content-type'].mine === 'text/html; charset=utf-8');
  check('buildHeadDiff: Cache-Control differs', byKey['header:cache-control'].status === 'diff');
  check('buildHeadDiff: Last-Modified only on competitor', byKey['header:last-modified'].status === 'onlyComp');
  check('buildHeadDiff: X-Robots-Tag only on my page', byKey['header:x-robots-tag'].status === 'onlyMine');
  check('buildHeadDiff: canonical only on my page', byKey['head:canonical'].status === 'onlyMine' && byKey['head:canonical'].comp === null);
  check('buildHeadDiff: JSON-LD dateModified only on my page', byKey['date:jsonld-modified'].status === 'onlyMine' && byKey['date:jsonld-modified'].mine === '2026-12-21T00:00:00Z');
  check('buildHeadDiff: meta article:modified_time only on my page', byKey['date:meta-modified'].status === 'onlyMine');
  check('buildHeadDiff: identical description → same', byKey['head:description'].status === 'same');
  check('buildHeadDiff: llms.txt differs (present vs 404)', byKey.llms.status === 'diff' && byKey.llms.mine.startsWith('있음') && byKey.llms.comp.startsWith('없음'));
  check('buildHeadDiff: status labels cover every status', ['same', 'diff', 'onlyMine', 'onlyComp', 'none'].every((s) => typeof HEAD_DIFF_STATUS_KO[s] === 'string'));
  check('buildHeadDiff: missing responseHeaders everywhere → header rows none (no crash)', buildHeadDiff({ status: 'alive', httpCode: 200 }, { status: 'alive', httpCode: 200 }).filter((r) => r.kind === 'header').every((r) => r.status === 'none'));
  const dump = headRawDump(mine, 'https://my.example/guide');
  check('headRawDump: carries real header lines + canonical + dateSources', dump.includes('content-type: text/html; charset=utf-8') && dump.includes('canonical: https://my.example/guide') && dump.includes('dateSources') === false && dump.includes('후보: jsonld:dateModified · meta:article:modified_time'));
  check('headRawDump: null check → explicit message', headRawDump(null, 'https://x.example') === '— 검사 결과 없음');
}

// ---------- 4) watchlist localStorage sanitizer (F-2) ----------
{
  const s1 = parseWatchStorage('{"v":1,"items":[null]}');
  check('sanitize: {items:[null]} → empty items (no crash)', s1.items.length === 0 && s1.v === 1 && typeof s1.snapshots === 'object');
  const s2 = parseWatchStorage(JSON.stringify({ v: 1, items: [{ id: 'q:x', kind: 'question', ref: 'x', label: 'L' }], snapshots: null }));
  check('sanitize: snapshots:null with an item → item kept, snapshots {}', s2.items.length === 1 && s2.snapshots !== null && Object.keys(s2.snapshots).length === 0);
  const s3 = parseWatchStorage(JSON.stringify({ v: 1, items: [{ id: 'q:x', kind: 'question', ref: 'x', label: 'L' }], snapshots: 'bad' }));
  check('sanitize: snapshots:"bad" → {}', s3.items.length === 1 && typeof s3.snapshots === 'object' && !Array.isArray(s3.snapshots));
  const s4 = parseWatchStorage(JSON.stringify({ v: 1, items: [{ id: 'q:x', kind: 'question', ref: 'x', label: 'L' }], snapshots: { 'q:x': 'notarray' } }));
  check('sanitize: snapshot bucket that is not an array dropped', s4.items.length === 1 && !('q:x' in s4.snapshots));
  const s5 = parseWatchStorage(JSON.stringify({ v: 1, items: [123, {}, { id: 'q:y', kind: 'nope', ref: 'y' }, { id: 'q:ok', kind: 'question', ref: 'ok', label: 'OK' }, { id: 'q:ok', kind: 'question', ref: 'ok', label: 'dup' }], snapshots: { 'q:ok': [{ takenAt: 'x', kind: 'question', citations: {} }, null, 'bad'] } }));
  check('sanitize: invalid items dropped, duplicates deduped, good item + good snapshot kept', s5.items.length === 1 && s5.items[0].id === 'q:ok' && s5.snapshots['q:ok'].length === 1);
  check('sanitize: label fallback to ref when label missing', sanitizeWatchState({ v: 1, items: [{ id: 'b:a.example', kind: 'brand', ref: 'a.example' }] }).items[0].label === 'a.example');
  check('sanitize: broken JSON / null / array / string / wrong version → empty state', ['{', 'null', '[]', '"hello"', JSON.stringify({ v: 2, items: [] }), JSON.stringify({ v: 1, items: 'nope' })].every((raw) => parseWatchStorage(raw).items.length === 0 && Object.keys(parseWatchStorage(raw).snapshots).length === 0));
  check('sanitize: empty string → emptyWatchState', JSON.stringify(parseWatchStorage('')) === JSON.stringify(emptyWatchState()));
}

// ---------- 5) Citation Expiry Receipt ----------
{
  const mine = {
    ok: true, url: 'https://my.example/guide', finalUrl: 'https://my.example/guide', checkedAt: '2026-12-31T00:30:00Z', cache: 'MISS', status: 'alive', httpCode: 200, redirects: 0,
    freshness: 'fresh', ageDays: 11, effectiveDate: '2026-12-20T00:00:00Z', dateBasis: 'meta:article:modified_time', dateSources: ['meta:article:modified_time'], datePrecision: 'day',
    hasJsonLd: true, jsonLdBlocks: 1, jsonLdTypes: ['Article'], totalContentLength: 48000, bytesRead: 48000,
    llmsTxt: { present: false, httpCode: 404, bytes: 0, url: 'https://my.example/llms.txt' }, pageTitle: '내 글', metaDescription: '설명',
  };
  const comp = {
    ok: true, url: 'https://blog.naver.com/x/1', finalUrl: 'https://blog.naver.com/x/1', checkedAt: '2026-12-31T00:30:00Z', cache: 'HIT', status: 'alive', httpCode: 200, redirects: 0,
    freshness: 'old', ageDays: 1737, effectiveDate: '2022-03-23T00:00:00Z', dateBasis: 'jsonld:dateModified', dateSources: ['jsonld:dateModified'], datePrecision: 'day',
    hasJsonLd: true, jsonLdBlocks: 3, jsonLdTypes: ['Article'], totalContentLength: 40000, bytesRead: 40000,
    llmsTxt: { present: true, httpCode: 200, bytes: 900, url: 'https://blog.naver.com/llms.txt' }, pageTitle: '경쟁 글', metaDescription: '설명2',
  };
  const gap = { gap: 11, gapPctText: '39.3%', difficultyLabel: '쉬움', difficultyKey: 'easy', dead: 0, err5xx: 0, old: 11, domains: 19, aiCount: 6 };
  const r = buildReceipt({
    question: '중고거래 앱 뭐가 좋아?', questionSlug: 'ecommerce-best-general-2', weekStart: '2026-12-27',
    mine, comp, competitorUrl: 'https://blog.naver.com/x/1', myUrl: 'https://my.example/guide', checkedAt: mine.checkedAt, gap, nowMs: NOW,
  });
  check('receipt: number format GS-YYYYMMDD-HASH (KST date)', /^GS-20261231-[A-Z0-9]{1,6}$/.test(r.receiptNo), r.receiptNo);
  check('receipt: issued timestamp is the real checkedAt in KST', r.issuedAtKst === '2026.12.31 09:30 KST', r.issuedAtKst);
  check('receipt: mine section holds URL · HTTP · freshness · age · basis chip', r.mine.url === 'https://my.example/guide' && r.mine.http === 'HTTP 200 · 정상' && r.mine.freshnessKo.includes('최신') && r.mine.age === '11일 전' && r.mine.dateBasis === 'meta:article:modified_time' && r.mine.basisChip === '<meta> 태그 근거');
  check('receipt: competitor section holds HTTP · old · 1,737일 · JSON-LD 유일 근거 + cache HIT', r.comp.freshness === 'old' && /1,737일/.test(r.comp.age) && r.comp.basisChip === 'JSON-LD 유일 근거' && r.comp.cache === 'HIT' && r.comp.cacheKo === '24h 캐시');
  check('receipt: JSON-LD / llms.txt flags from real check fields', r.mine.jsonLdFlag === true && r.mine.llmsFlag === false && /없음 \(HTTP 404\)/.test(r.mine.llms) && r.comp.jsonLdFlag === true);
  check('receipt: 5 signals with winner ko', r.signals.length === 5 && r.signals[0].winner === 'me' && r.signals[0].winnerKo === WINNER_KO.me);
  check('receipt: verdict score is wins only ("내 페이지 2 : 1 경쟁사" pattern)', /^내 페이지 \d+ : \d+ 경쟁사$/.test(r.verdict.score) && r.verdict.meWins === 2 && r.verdict.compWins === 1, r.verdict.score);
  check('receipt: GenRank competitive gap carried from the audit row', r.gap && r.gap.gap === 11 && r.gap.gapPctText === '39.3%' && r.gap.difficultyLabel === '쉬움' && r.gap.domains === 19);
  check('receipt: barcode is a deterministic 64-bit hash of the receipt number', r.barcode.length === 64 && r.barcode[0] === 1 && r.barcode[63] === 1 && JSON.stringify(barcodeBits(r.receiptNo)) === JSON.stringify(r.barcode));
  const txt = r.text || receiptText(r);
  check('receipt text: has URLs, check time, HTTP status, age verdict, basis, JSON-LD, llms.txt, GenRank gap', txt.includes('https://my.example/guide') && txt.includes('https://blog.naver.com/x/1') && txt.includes('2026.12.31 09:30 KST') && txt.includes('HTTP 200 · 정상') && txt.includes('오래됨 (18개월 초과)') && txt.includes('jsonld:dateModified') && txt.includes('JSON-LD 있음 · 3블록') && txt.includes('llms.txt   없음 (HTTP 404)') && txt.includes('이 질문 빈자리 11자리 (39.3%) · 쉬움') && txt.includes('GenRank.com'));
  check('receipt text: no emoji, carries the receipt number twice (header + barcode caption)', !/[\u{1F300}-\u{1FAFF}]/u.test(txt) && txt.split(r.receiptNo).length - 1 === 2);
  // no gap row → gap omitted, never invented
  const r2 = buildReceipt({ question: 'Q', questionSlug: 'q-slug', weekStart: '2026-12-27', mine, comp, competitorUrl: 'https://c.example/', myUrl: 'https://m.example/', checkedAt: mine.checkedAt, gap: null });
  check('receipt: without a gap row, no gap block and no invented numbers', r2.gap === null && !r2.text.includes('경쟁 빈자리'));
  // null checks must not throw
  const r3 = buildReceipt({ question: 'Q', questionSlug: 'q-slug', mine: null, comp: null, competitorUrl: '', myUrl: '', checkedAt: null, nowMs: NOW });
  check('receipt: null check results degrade safely', r3.signals.length === 5 && typeof r3.text === 'string' && r3.receiptNo.startsWith('GS-'));
  check('kstDateTime: converts UTC to KST', kstDateTime('2026-12-31T15:30:00Z') === '2027.01.01 00:30 KST');
}

// ---------- 6) search index integrity ----------
{
  const qIndex = readJson(path.join(AUDIT, 'questions-index.json'));
  const cIndex = readJson(path.join(AUDIT, 'categories-index.json'));
  const opp = readJson(path.join(AUDIT, 'opportunities.json'));
  const brandIndex = readJson(path.join(AUDIT, 'brand-index.json'));
  const saved = readJson(path.join(AUDIT, 'search-index.json'));
  const computed = buildSearchIndex({ questionsIndex: qIndex, categoriesIndex: cIndex, opportunities: opp, brandIndex });
  check('search-index: 166 questions · 72 brands · 42 categories', saved.counts.questions === 166 && saved.counts.brands === 72 && saved.counts.categories === 42 && saved.questions.length === 166 && saved.brands.length === 72 && saved.categories.length === 42);
  check('search-index: identical to recomputation from audit files', JSON.stringify(computed) === JSON.stringify(saved));
  const oppBySlug = new Map(opp.questions.map((q) => [q.slug, q]));
  check('search-index: every question gap/difficulty matches opportunities.json', saved.questions.every((q) => { const o = oppBySlug.get(q.slug); return o && q.gap === o.gap && q.difficultyKey === o.difficulty?.key && q.gapPctText === o.gapPctText; }));
  check('search-index: every question has a real text + category', saved.questions.every((q) => q.text && q.categoryName && q.slug));
  check('search-index: brands sorted by mentions desc with real counts', saved.brands.every((b, i) => b.domain && typeof b.mentions === 'number' && (i === 0 || saved.brands[i - 1].mentions >= b.mentions)));
}

// ---------- 7) Worker v17 fields (safe headers · canonical · dates) ----------
{
  check('SAFE_RESPONSE_HEADERS: fixed allowlist excludes cookies/auth/server', !SAFE_RESPONSE_HEADERS.includes('set-cookie') && !SAFE_RESPONSE_HEADERS.includes('server') && SAFE_RESPONSE_HEADERS.includes('x-robots-tag') && SAFE_RESPONSE_HEADERS.includes('cache-control'));
  const picked = pickSafeResponseHeaders(new Headers({ 'content-type': 'text/html', 'set-cookie': 'sid=SECRET', server: 'nginx', 'x-powered-by': 'php', 'x-robots-tag': 'noindex', 'cache-control': 'max-age=60', 'last-modified': 'Wed, 01 Jan 2026 00:00:00 GMT', 'content-length': '123' }));
  check('pickSafeResponseHeaders: only allowlisted headers survive (no set-cookie / server / x-powered-by)', JSON.stringify(Object.keys(picked).sort()) === JSON.stringify(['cache-control', 'content-length', 'content-type', 'last-modified', 'x-robots-tag']), JSON.stringify(picked));
  check('pickSafeResponseHeaders: strips control chars and caps length at 220', pickSafeResponseHeaders({ 'content-type': 'text/html\u0000\n' + 'x'.repeat(400) })['content-type'].length === 220 && !/[\u0000-\u001f]/.test(pickSafeResponseHeaders({ 'content-type': 'a\r\nb' })['content-type']));

  const body = `<!doctype html><html><head><title>T</title><link rel="canonical" href="https://example.com/post"><meta name="robots" content="index"><script type="application/ld+json">{"@type":"Article","dateModified":"2026-12-01T00:00:00Z"}</script></head><body><h1>H</h1></body></html>`;
  const resolver = async () => ['93.184.216.34'];
  const calls = [];
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (String(url).endsWith('/llms.txt')) return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } });
    return new Response(body, { status: 200, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'last-modified': 'Mon, 01 Dec 2026 00:00:00 GMT', 'x-robots-tag': 'index, follow', 'set-cookie': 'secret=1', server: 'fake-server' } });
  };
  const r = await checkUrl('https://example.com/post', { fetchImpl, resolveHost: resolver, nowMs: NOW, probeLlms: true });
  check('checkUrl v17: responseHeaders allowlisted (set-cookie / server absent)', r.responseHeaders && r.responseHeaders['content-type'] === 'text/html; charset=utf-8' && r.responseHeaders['x-robots-tag'] === 'index, follow' && !('set-cookie' in r.responseHeaders) && !('server' in r.responseHeaders));
  check('checkUrl v17: canonical · dateSources · jsonLdDates returned', r.canonical === 'https://example.com/post' && r.dateSources.includes('jsonld:dateModified') && r.jsonLdDates.modified === '2026-12-01T00:00:00Z' && r.dateBasis === 'jsonld:dateModified');
  check('checkUrl v17: dateSources lists JSON-LD first + Last-Modified header as a second candidate', r.dateSources[0] === 'jsonld:dateModified' && r.dateSources.includes('header:last-modified') && r.dateSources.length === 2);

  // endpoint passes the new fields through JSON and never leaks disallowed headers, through cache too
  resetCheckEndpointState();
  const req = () => new Request('https://worker.test/api/check-url?url=https%3A%2F%2Fexample.com%2Fpost&llms=1', { headers: { 'cf-connecting-ip': '203.0.113.77' } });
  const ep1 = await handleCheckUrlRequest(req(), { fetchImpl, resolveHost: resolver, now: () => NOW });
  const j1 = await ep1.json();
  const ep2 = await handleCheckUrlRequest(req(), { fetchImpl, resolveHost: resolver, now: () => NOW });
  const j2 = await ep2.json();
  check('endpoint v17: response includes responseHeaders + canonical + dateSources', j1.ok && j1.responseHeaders['cache-control'] === 'public, max-age=300' && j1.canonical === 'https://example.com/post' && Array.isArray(j1.dateSources));
  check('endpoint v17: response body has no set-cookie / secret leak', !/set-cookie|secret=1|fake-server/i.test(JSON.stringify(j1)));
  check('endpoint v17: cache HIT keeps the v17 fields', j2.cache === 'HIT' && j2.responseHeaders && j2.canonical === 'https://example.com/post' && j2.cache === 'HIT');
  // v17 cache version: edge-cache entries are stored under a v17 key, so old v16 payloads (no responseHeaders) are never served
  {
    resetCheckEndpointState();
    const keys = [];
    const mockCache = {
      async match(req) { keys.push(`match:${req.url}`); return undefined; },
      async put(req) { keys.push(`put:${req.url}`); },
    };
    const res = await handleCheckUrlRequest(req(), { fetchImpl, resolveHost: resolver, now: () => NOW, cache: mockCache });
    const j = await res.json();
    check('endpoint v17: edge cache key is versioned (v=17) so pre-v17 cached payloads are not served', j.ok && keys.some((k) => k.startsWith('match:') && k.includes('__check?v=17&url=')) && keys.some((k) => k.startsWith('put:') && k.includes('__check?v=17&url=')), JSON.stringify(keys));
  }
  // 404 responses carry status + safe headers too (head diff shows HTTP status even when not alive)
  const deadFetch = async (url) => { if (String(url).endsWith('/llms.txt')) return new Response('no', { status: 404 }); return new Response('nope', { status: 404, headers: { 'content-type': 'text/html', 'cache-control': 'no-store', 'set-cookie': 'x=1' } }); };
  const dead = await checkUrl('https://example.com/gone', { fetchImpl: deadFetch, resolveHost: resolver, nowMs: NOW });
  check('checkUrl v17: dead page keeps status + allowlisted headers (no cookie)', dead.status === 'dead' && dead.httpCode === 404 && dead.responseHeaders['cache-control'] === 'no-store' && !('set-cookie' in dead.responseHeaders));
}

// ---------- 8) ⌘K palette search ----------
{
  const index = readJson(path.join(AUDIT, 'search-index.json'));
  const g0 = buildPaletteGroups('', index);
  check('palette: empty query → quick actions only (7)', g0.length === 1 && g0[0].id === 'actions' && g0[0].items.length === 7 && g0[0].items.some((a) => a.href === '/#swap') && g0[0].items.some((a) => a.href === '/opportunities/') && g0[0].items.some((a) => a.href === '/#watch'));
  const g1 = buildPaletteGroups('밀맥주', index);
  const q1 = g1.find((g) => g.id === 'questions');
  check('palette: “밀맥주” finds the wheat-beer question with swap-lab alt link', q1 && q1.items.some((i) => i.key === 'q:food-beer-best-wheat-beer' && i.href === '/q/food-beer-best-wheat-beer/' && i.altHref === '/?q=food-beer-best-wheat-beer#swap'));
  const g2 = buildPaletteGroups('naver', index);
  check('palette: “naver” finds blog.naver.com brand', g2.find((g) => g.id === 'brands')?.items.some((i) => i.key === 'b:blog.naver.com' && i.href === '/b/blog.naver.com/'));
  const g3 = buildPaletteGroups('맥주', index);
  check('palette: “맥주” finds the 맥주 category page', g3.find((g) => g.id === 'categories')?.items.some((i) => i.href === '/c/products-food-beer/'));
  const g4 = buildPaletteGroups('교체 랩', index);
  check('palette: “교체 랩” matches the Swap Lab action', g4.find((g) => g.id === 'actions')?.items.some((i) => i.key === 'a:swap'));
  const g5 = buildPaletteGroups('zzz-no-such-thing-xyz', index);
  check('palette: unknown query → no item groups (empty state)', g5.length === 0);
  const g6 = buildPaletteGroups('중고거래', index);
  check('palette: question result comes with gap data from the audit (실측)', /빈자리 \d+자리/.test(g6.find((g) => g.id === 'questions')?.items[0]?.sub || ''));
  check('palette: results per group are capped (questions ≤ 8)', buildPaletteGroups('추천', index).find((g) => g.id === 'questions')?.items.length <= 8);
}

console.log(`\nv17 tests: ${results.filter((r) => r.ok).length}/${results.length} passed, ${failures} failed.`);
process.exitCode = failures ? 1 : 0;
