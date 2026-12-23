#!/usr/bin/env node
// GeoScope v11 — destructive + regression tests for URL display helpers (safeDecodeUrl & friends).
// Run: node scripts/test_safe_decode.mjs
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const mod = await import(pathToFileURL(path.join(ROOT, 'src/v11/format.js')).href);
const {
  safeDecodeUrl,
  splitDecodedUrl,
  safeHttpUrl,
  shortUrl,
  deriveBuckets,
  dateEvidence,
  stampFor,
  basisLabel,
  pct,
} = mod;

const require = createRequire(import.meta.url);
let React = null;
let renderToStaticMarkup = null;
try {
  React = require('react');
  renderToStaticMarkup = require('react-dom/server').renderToStaticMarkup;
} catch {
  React = null;
}

let pass = 0;
let fail = 0;
function ok(name, cond, detail = '') {
  if (cond) {
    pass += 1;
  } else {
    fail += 1;
    console.log(`FAIL ${name}${detail ? ` :: ${String(detail).slice(0, 200)}` : ''}`);
  }
}
function noThrow(name, fn) {
  try {
    const v = fn();
    pass += 1;
    return v;
  } catch (e) {
    fail += 1;
    console.log(`FAIL ${name} threw: ${e?.message}`);
    return undefined;
  }
}

// ---------- 1) null / undefined / non-strings / empty ----------
ok('null → ""', safeDecodeUrl(null) === '');
ok('undefined → ""', safeDecodeUrl(undefined) === '');
ok('empty → ""', safeDecodeUrl('') === '');
ok('number → string', safeDecodeUrl(123) === '123');
ok('boolean → string', safeDecodeUrl(false) === 'false');
ok('object with throwing toString is safe', noThrow('toString throws', () => typeof safeDecodeUrl({ toString() { throw new Error('x'); } })) === 'string');

// ---------- 2) real Korean percent-encoded URLs ----------
const enc = 'https://www.gflx.kr/%EB%8C%80%EC%B6%9C-%EB%B9%84%EA%B5%90-%EC%95%B1-%EC%96%B4%ED%94%8C-%EC%B6%94%EC%B2%9C-top-8/';
const dec = safeDecodeUrl(enc);
ok('korean %EB%8C%80%EC%B6%9C decoded', dec === 'https://www.gflx.kr/대출-비교-앱-어플-추천-top-8/', dec);
ok('decoded keeps scheme/host intact', dec.startsWith('https://www.gflx.kr/'));
ok('original string not mutated (pure)', enc.includes('%EB%8C%80'));
ok('splitDecodedUrl host/path', (() => { const s = splitDecodedUrl(dec); return s.scheme === 'https://' && s.host === 'www.gflx.kr' && s.rest === '/대출-비교-앱-어플-추천-top-8/'; })());
ok('shortUrl drops scheme', shortUrl(enc) === 'www.gflx.kr/대출-비교-앱-어플-추천-top-8/');

// ---------- 3) malformed sequences never throw and stay untouched ----------
const bad = [
  '%E0%A4%A',
  'https://example.com/%E0%A4%A',
  'https://example.com/%',
  'https://example.com/%2',
  'https://example.com/%ZZ',
  'https://example.com/%C0%AF',
  'https://example.com/%ED%95%9C%20%EC%9C%84%ED%82%A4%20%E0%A4%A',
  '%80%81%82',
  '%F0%9F%92%A9', // valid 4-byte emoji (should survive)
  '%00%01%02', // NUL + control chars (must be stripped, not thrown)
  '\uD800', // lone surrogate
];
for (const b of bad) {
  noThrow(`malformed no-throw ${JSON.stringify(b).slice(0, 40)}`, () => safeDecodeUrl(b));
}
ok('invalid %E0%A4%A left as-is', safeDecodeUrl('%E0%A4%A') === '%E0%A4%A', safeDecodeUrl('%E0%A4%A'));
ok('invalid inside URL left as-is', safeDecodeUrl('https://example.com/%E0%A4%A') === 'https://example.com/%E0%A4%A');
ok('lone % left as-is', safeDecodeUrl('https://example.com/%') === 'https://example.com/%');
ok('truncated %2 left as-is', safeDecodeUrl('https://example.com/%2') === 'https://example.com/%2');
ok('%ZZ left as-is', safeDecodeUrl('https://example.com/%ZZ') === 'https://example.com/%ZZ');
ok('overlong UTF-8 %C0%AF left as-is', safeDecodeUrl('https://example.com/%C0%AF') === 'https://example.com/%C0%AF');
ok('mixed valid + invalid: only valid run decoded', safeDecodeUrl('https://x.com/%EB%8C%80%E0%A4%A') === 'https://x.com/대%E0%A4%A', safeDecodeUrl('https://x.com/%EB%8C%80%E0%A4%A'));
ok('valid emoji %F0%9F%92%A9 decoded', safeDecodeUrl('%F0%9F%92%A9') === '💩');
ok('control chars stripped', !/[\u0000-\u0008]/.test(safeDecodeUrl('%00%01%02')));
ok('lone surrogate safe', noThrow('lone surrogate', () => safeDecodeUrl('\uD800')) !== undefined);

// ---------- 4) size guards ----------
const huge = 'https://example.com/' + '%EB%8C%80'.repeat(300000); // ~3.6MB
const t0 = Date.now();
const hugeOut = noThrow('3.6MB URL no-throw', () => safeDecodeUrl(huge));
const ms = Date.now() - t0;
ok('3.6MB URL returns quickly without decoding storm (<50ms)', ms < 50, `${ms}ms`);
ok('3.6MB URL unchanged (above decode cap)', hugeOut === huge);
const long15k = 'https://example.com/' + 'a'.repeat(15000) + '%EB%8C%80';
ok('15k URL decodes fine', safeDecodeUrl(long15k).endsWith('대'));
const manyPercent = '%'.repeat(16384);
ok('16384 lone % no-throw', noThrow('many %', () => safeDecodeUrl(manyPercent)) === manyPercent);
const huge2 = 'a'.repeat(5_000_000);
ok('5MB plain string returned', noThrow('5MB', () => safeDecodeUrl(huge2).length) === 5_000_000);

// ---------- 5) XSS / escaping ----------
ok('javascript: URL rejected by safeHttpUrl', safeHttpUrl('javascript:alert(1)') === null);
ok('data: URL rejected by safeHttpUrl', safeHttpUrl('data:text/html,<script>alert(1)</script>') === null);
ok('vbscript: URL rejected', safeHttpUrl('vbscript:msgbox(1)') === null);
ok('https URL accepted', safeHttpUrl('https://example.com/a') === 'https://example.com/a');
const xss = 'https://example.com/<script>alert(1)</script>?q="><img src=x onerror=alert(1)>';
ok('raw <script> text passes through decode unchanged', safeDecodeUrl(xss) === xss);
const xssEnc = 'https://example.com/%3Cscript%3Ealert(1)%3C/script%3E';
ok('percent-encoded <script> decodes to text only (no throw)', safeDecodeUrl(xssEnc) === 'https://example.com/<script>alert(1)</script>');
if (React && renderToStaticMarkup) {
  const html = renderToStaticMarkup(
    React.createElement('a', { href: safeHttpUrl(xssEnc), title: safeDecodeUrl(xssEnc) }, safeDecodeUrl(xssEnc)),
  );
  ok('React output has no live <script> element', !/<script/i.test(html), html.slice(0, 160));
  ok('React output escapes < as &lt;', html.includes('&lt;script&gt;'));
  ok('React title attribute escaped', /title="[^"]*&lt;script/.test(html), html.slice(0, 240));
  const html2 = renderToStaticMarkup(React.createElement('span', null, safeDecodeUrl(xss)));
  ok('raw XSS string escaped in React text', !/<img/i.test(html2) && html2.includes('&lt;img'), html2.slice(0, 160));
  const html3 = renderToStaticMarkup(React.createElement('a', { href: safeHttpUrl('javascript:alert(1)') }, 'x'));
  ok('javascript: href never emitted', !/javascript:/i.test(html3));
} else {
  console.log('WARN react not available — skipped render escaping checks');
}

// ---------- 6) percent math & buckets are exact on the real snapshot (v12) ----------
ok('pct(446, 4428) = 10.1%', pct(446, 4428) === '10.1%', pct(446, 4428));
ok('pct(x, 0) = —', pct(1, 0) === '—');
const summary = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/audit/summary.json'), 'utf8'));
const stats = deriveBuckets(summary);
const t12 = summary.totals;
const S = t12.status;
ok('measured total = 4428 (4,513 collected − 85 excluded GenRank source-site URLs)', stats.total === 4428 && stats.totalCollected === 4513 && stats.excluded === 85, `${stats.total}/${stats.totalCollected}/${stats.excluded}`);
ok('excluded URLs never enter the bucket sum', stats.parts.reduce((a, p) => a + p.count, 0) === stats.total);
ok('buckets sum to measured total', stats.parts.reduce((a, p) => a + p.count, 0) === t12.measured);
ok('bucket pct sums to 100 ±0.1', Math.abs(stats.parts.reduce((a, p) => a + p.pct, 0) - 100) < 0.1, stats.parts.reduce((a, p) => a + p.pct, 0));
ok('alive = summary alive', stats.alive === S.alive, `${stats.alive} vs ${S.alive}`);
ok('down = blocked+challenge+timeout+error+invalid (includes HTTP 202 challenge)', stats.down === S.blocked + S.challenge + S.timeout + S.error + S.invalid, stats.down);
ok('challenge (HTTP 202) counted as unverified, never as dead', stats.status.challenge === 48 && S.dead === 32, `${S.challenge}/${S.dead}`);
ok('dead links = summary dead', (stats.status.dead || 0) === S.dead);
ok('dated alive = fresh+caution+old', stats.datedAlive === t12.freshnessOfAlive.fresh + t12.freshnessOfAlive.caution + t12.freshnessOfAlive.old, stats.datedAlive);
ok('old of dated pct matches real numbers', stats.pctOldOfDated === pct(t12.freshnessOfAlive.old, stats.datedAlive), stats.pctOldOfDated);
ok('unknown of alive pct matches real numbers', stats.pctUnknownOfAlive === pct(t12.freshnessOfAlive.unknown, S.alive), stats.pctUnknownOfAlive);
ok('confirmed = old + dead (separate from unverified)', stats.confirmed === t12.freshnessOfAlive.old + S.dead && stats.pctConfirmed === pct(stats.confirmed, stats.total), `${stats.confirmed} ${stats.pctConfirmed}`);
ok('down note carries exact breakdown incl. 봇 확인 대기', stats.parts.find((p) => p.key === 'down').note === `차단 ${S.blocked.toLocaleString('ko-KR')} · 봇 확인 대기 ${S.challenge.toLocaleString('ko-KR')} · 무응답 ${S.timeout.toLocaleString('ko-KR')} · 오류 ${S.error.toLocaleString('ko-KR')} · 검사 불가 ${S.invalid.toLocaleString('ko-KR')}`, stats.parts.find((p) => p.key === 'down').note);
ok('excluded records are not risk', deriveBuckets(summary).risk === t12.freshnessOfAlive.old + stats.down + S.dead);

// ---------- 7) stamp / evidence / basis labels ----------
ok('stamp old → 만료', stampFor({ status: 'alive', freshness: 'old', ageMonths: 235.7 }).word === '만료');
ok('stamp dead → 죽음', stampFor({ status: 'dead', httpCode: 404, freshness: 'unknown' }).word === '죽음');
ok('stamp fresh → 신선', stampFor({ status: 'alive', freshness: 'fresh' }).word === '신선');
ok('stamp blocked → 차단', stampFor({ status: 'blocked', httpCode: 403, freshness: 'unknown' }).word === '차단');
ok('stamp challenge → 확인 대기', stampFor({ status: 'challenge', httpCode: 202, freshness: 'unknown' }).word === '확인 대기');
ok('stamp excluded → 제외', stampFor({ status: 'excluded', freshness: 'unknown' }).word === '제외');
ok('stamp alive+unknown → 날짜 미상', stampFor({ status: 'alive', freshness: 'unknown' }).word === '날짜 미상');
const ev = dateEvidence({ dateBasis: 'meta:article:published_time', publishedAt: '2020-05-01T00:00:00.000Z', modifiedAt: null, pathDate: null, effectiveDate: '2020-05-01T00:00:00.000Z' });
ok('dateEvidence adopts meta published row only (5 rows)', ev.length === 5 && ev[1].adopted === true && ev[0].adopted === false && ev[2].adopted === false && ev[3].adopted === false && ev[4].adopted === false, JSON.stringify(ev));
const ev2 = dateEvidence({ dateBasis: 'jsonld:dateModified', publishedAt: '2007-05-01T15:00:00.000Z', modifiedAt: '2007-05-01T15:00:00.000Z', pathDate: null, effectiveDate: '2007-05-01T15:00:00.000Z' });
ok('dateEvidence adopts JSON-LD·meta modified row', ev2[0].adopted === true && ev2[1].adopted === false, JSON.stringify(ev2));
const ev3 = dateEvidence({ dateBasis: 'header:last-modified', publishedAt: null, modifiedAt: null, pathDate: null, serverModifiedAt: '2026-12-21T18:01:55.000Z', effectiveDate: '2026-12-21T18:01:55.000Z' });
ok('dateEvidence HTTP Last-Modified row adopted (last row)', ev3[4].adopted === true && ev3[4].value === '2026-12-21T18:01:55.000Z' && ev3[0].adopted === false);
const ev5 = dateEvidence({ dateBasis: 'naver:se_publishDate', publishedAt: null, modifiedAt: null, naverPublishedAt: '2021-01-01T14:06:00.000Z', pathDate: null, effectiveDate: '2021-01-01T14:06:00.000Z' });
ok('dateEvidence Naver blog row adopted', ev5[2].adopted === true && ev5[2].value === '2021-01-01T14:06:00.000Z' && ev5.every((r, i) => i === 2 || !r.adopted), JSON.stringify(ev5));
const ev4 = dateEvidence({ dateBasis: null });
ok('dateEvidence with no basis → nothing adopted', ev4.every((r) => !r.adopted && !r.value));
ok('basisLabel lowercase jsonld:datepublished', basisLabel('jsonld:datepublished') === 'JSON-LD 발행일', basisLabel('jsonld:datepublished'));
ok('basisLabel meta:datemodified', basisLabel('meta:datemodified') === '메타 수정일', basisLabel('meta:datemodified'));
ok('basisLabel url_path', basisLabel('url_path') === 'URL 경로 날짜');
ok('basisLabel header:last-modified', basisLabel('header:last-modified') === 'HTTP Last-Modified 헤더');
ok('basisLabel naver:se_publishDate', basisLabel('naver:se_publishDate') === '네이버 블로그 작성일 (se_publishDate)', basisLabel('naver:se_publishDate'));
ok('basisLabel naver:blog_date', basisLabel('naver:blog_date') === '네이버 블로그 작성일 (blog_date)', basisLabel('naver:blog_date'));

// ---------- 8) URL display split: scheme keeps exactly one '://' (regression: https://// bug) ----------
const splitCases = [
  ['https newswire', 'https://www.newswire.co.kr/newsRead.php?no=246361', { scheme: 'https://', host: 'www.newswire.co.kr', rest: '/newsRead.php?no=246361' }],
  ['http plain host', 'http://aipick.ai.kr/', { scheme: 'http://', host: 'aipick.ai.kr', rest: '/' }],
  ['http port + path + query + hash', 'http://example.com:8080/a/b?c=1#top', { scheme: 'http://', host: 'example.com:8080', rest: '/a/b?c=1#top' }],
  ['subdomain + path', 'https://blog.news.example.co.kr/2026/01/post', { scheme: 'https://', host: 'blog.news.example.co.kr', rest: '/2026/01/post' }],
  ['no path (host only)', 'https://example.com', { scheme: 'https://', host: 'example.com', rest: '' }],
  ['uppercase scheme kept as-is', 'HTTPS://Example.com/Path', { scheme: 'HTTPS://', host: 'Example.com', rest: '/Path' }],
  ['no scheme', 'www.foo.com/x', { scheme: '', host: 'www.foo.com', rest: '/x' }],
  ['decoded Korean path', 'https://www.gflx.kr/대출-비교-앱-어플-추천-top-8/', { scheme: 'https://', host: 'www.gflx.kr', rest: '/대출-비교-앱-어플-추천-top-8/' }],
];
for (const [name, input, exp] of splitCases) {
  const s = splitDecodedUrl(input);
  ok(`splitDecodedUrl ${name}`, s.scheme === exp.scheme && s.host === exp.host && s.rest === exp.rest, JSON.stringify(s));
  ok(`splitDecodedUrl ${name}: scheme+host+rest reassembles input`, `${s.scheme}${s.host}${s.rest}` === input, `${s.scheme}${s.host}${s.rest}`);
  if (exp.scheme) {
    ok(`splitDecodedUrl ${name}: scheme carries exactly one ://`, /^https?:\/\/$/i.test(s.scheme) && !/https?:\/{3,}/i.test(`${s.scheme}${s.host}${s.rest}`), s.scheme);
  }
}
// Malformed triple-slash URLs must never gain another slash or lose characters.
for (const malformed of ['https:///broken.example/x', 'https:////double.example/y']) {
  const s = splitDecodedUrl(malformed);
  ok(`malformed ${malformed}: reassembled text unchanged`, `${s.scheme}${s.host}${s.rest}` === malformed, `${s.scheme}${s.host}${s.rest}`);
}
// Every real audit URL: display parts reassemble the decoded URL exactly, with no duplicated slashes.
const auditDoc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/citation-audit.json'), 'utf8'));
const realUrls = Object.keys(auditDoc.results || {});
let realHttp = 0;
let realHttps = 0;
let realSchemeBad = 0;
let realJoinBad = 0;
let realHostEmpty = 0;
let realTripleSlash = 0;
for (const u of realUrls) {
  const d = safeDecodeUrl(u);
  const s = splitDecodedUrl(d);
  const joined = `${s.scheme}${s.host}${s.rest}`;
  if (s.scheme === 'http://') realHttp += 1;
  else if (s.scheme === 'https://') realHttps += 1;
  else realSchemeBad += 1;
  if (joined !== d) realJoinBad += 1;
  if (!s.host) realHostEmpty += 1;
  if (/https?:\/{3,}/i.test(joined)) realTripleSlash += 1;
}
ok(`real audit URLs (${realUrls.length}): scheme is exactly http:// (${realHttp}) or https:// (${realHttps})`, realSchemeBad === 0 && realHttp > 0 && realHttps > 0, `${realHttp}/${realHttps}/${realSchemeBad}`);
ok('real audit URLs: scheme+host+rest reproduces decoded URL exactly', realJoinBad === 0, realJoinBad);
ok('real audit URLs: host non-empty for every URL', realHostEmpty === 0, realHostEmpty);
ok('real audit URLs: no https?:/// triple slash after split', realTripleSlash === 0, realTripleSlash);

// ---------- 9) DecodedUrl component render (regression: prefix + extra '//' produced https:////) ----------
let esbuild = null;
try {
  esbuild = await import('esbuild');
} catch {
  esbuild = null;
}
if (!React || !renderToStaticMarkup) {
  console.log('WARN react not available — skipped DecodedUrl render checks');
} else if (!esbuild) {
  console.log('WARN esbuild not available — skipped DecodedUrl render checks');
} else {
  const tmpOut = path.join(ROOT, '.ssr-build', `ui-decode-test-${process.pid}.mjs`);
  fs.mkdirSync(path.dirname(tmpOut), { recursive: true });
  await esbuild.build({
    entryPoints: [path.join(ROOT, 'src/v11/ui.jsx')],
    bundle: true,
    format: 'esm',
    platform: 'node',
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react/jsx-runtime'],
    outfile: tmpOut,
    logLevel: 'silent',
  });
  try {
    const ui = await import(pathToFileURL(tmpOut).href + `?t=${Date.now()}`);
    const render = (props) => {
      const html = renderToStaticMarkup(React.createElement(ui.DecodedUrl, props));
      return { html, text: html.replace(/<[^>]+>/g, '') };
    };
    const rendered = [
      ['https newswire', 'https://www.newswire.co.kr/newsRead.php?no=246361'],
      ['http host', 'http://aipick.ai.kr/'],
      ['http path + query', 'http://example.com:8080/a/b?c=1#d'],
      ['subdomain + path', 'https://blog.news.example.co.kr/2026/01/post'],
      ['host only', 'https://example.com'],
      ['uppercase scheme', 'HTTPS://Example.com/Path'],
      ['no scheme', 'www.foo.com/x'],
    ];
    for (const [name, url] of rendered) {
      const { html, text } = render({ url });
      ok(`DecodedUrl ${name}: visible text = URL with a single ://`, text === url, text);
      ok(`DecodedUrl ${name}: no duplicated slashes`, !/https?:\/{3,}/i.test(text), text);
      if (/^https?:/i.test(url)) {
        ok(`DecodedUrl ${name}: scheme span is exactly the scheme`, /<span class="url-scheme">(?:https?|HTTPS):\/\/<\/span>/.test(html), html.slice(0, 200));
      }
    }
    const kr = 'https://www.gflx.kr/%EB%8C%80%EC%B6%9C-%EB%B9%84%EA%B5%90-%EC%95%B1-%EC%96%B4%ED%94%8C-%EC%B6%94%EC%B2%9C-top-8/';
    const krDecoded = 'https://www.gflx.kr/대출-비교-앱-어플-추천-top-8/';
    const krOut = render({ url: kr });
    ok('DecodedUrl Korean: visible text shows decoded Korean path', krOut.text === krDecoded, krOut.text);
    ok('DecodedUrl Korean: href keeps the raw percent-encoded URL', krOut.html.includes(`href="${kr}"`), krOut.html.slice(0, 260));
    ok('DecodedUrl Korean: no duplicated slashes', !/https?:\/{3,}/i.test(krOut.text), krOut.text);
    const noScheme = render({ url: kr, showScheme: false });
    ok('DecodedUrl showScheme=false: omits scheme and scheme span', noScheme.text === 'www.gflx.kr/대출-비교-앱-어플-추천-top-8/' && !noScheme.html.includes('url-scheme'), noScheme.text);
    const card = render({ url: 'https://www.newswire.co.kr/newsRead.php?no=246361' });
    ok(
      'DecodedUrl newswire result card: exact expected markup (https:// + host + path)',
      card.text === 'https://www.newswire.co.kr/newsRead.php?no=246361' &&
        card.html.includes('<span class="url-scheme">https://</span><span class="url-host">www.newswire.co.kr</span><span class="url-rest">/newsRead.php?no=246361</span>'),
      card.html.slice(0, 300),
    );
  } finally {
    fs.rmSync(tmpOut, { force: true });
  }
}

console.log(`\nsafeDecodeUrl / display helpers: ${pass}/${pass + fail} passed, ${fail} failed.`);
if (fail > 0) process.exit(1);
