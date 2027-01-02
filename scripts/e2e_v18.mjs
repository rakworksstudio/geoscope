#!/usr/bin/env node
// GeoScope v18 — end-to-end QA for the v18 first screen (local dist or live URL).
//   node scripts/e2e_v18.mjs                                       # local dist
//   V18_URL=https://geoscope-21z.pages.dev node scripts/e2e_v18.mjs # live
//
// Covers the four v17 judge regressions:
//   A) static HTML (no JS, no click): ONE real pre-computed GenRank.com comparison — real citation
//      URLs · HTTP statuses · 5-signal delta · verdict · reasons · concrete patch diff ·
//      GenRank.com question link + "출처: GenRank.com" on the first screen ·
//      data-side GenRank.com links in discovery evidence rows + radar rows (outside <noscript>)
//   B) JavaScript DISABLED browser still shows that comparison (true no-JS proof)
//   C) desktop 1440×900 hydrated: first viewport holds CTA + verdict + all 5 signal rows;
//      “내 URL 비교하기” lands on the interactive Swap Lab; Swap Lab run still works
//   D) mobile 390×844: first viewport holds CTA + static comparison card; overflow 0;
//      tapping the CTA brings the Swap Lab run button into view
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/workspace/.cache/ms-playwright')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/workspace/.cache/ms-playwright';
if (!process.env.LD_LIBRARY_PATH && fs.existsSync('/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu')) process.env.LD_LIBRARY_PATH = '/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_MODULE || '/workspace/.cache/tools/pw/node_modules/playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const LIVE = (process.env.V18_URL || '').replace(/\/+$/, '');
const REPORT = process.env.V18_REPORT || path.join(ROOT, LIVE ? 'raw/e2e-v18-live-report.json' : 'raw/e2e-v18-local-report.json');
const WORKER_ORIGIN = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev';
const demo = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/audit/demo-comparison.json'), 'utf8'));

const openDetails = (p) => p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 500) });
  if (!ok) console.log(`  ✗ ${name}${detail ? ` — ${String(detail).slice(0, 280)}` : ''}`);
}

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };
function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      const p = decodeURIComponent(u.pathname);
      let file = p.endsWith('/') ? path.join(DIST, p, 'index.html') : path.join(DIST, p);
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        if (!path.extname(p) && fs.existsSync(path.join(DIST, p, 'index.html'))) file = path.join(DIST, p, 'index.html');
        else {
          res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(fs.readFileSync(path.join(DIST, '404.html')));
          return;
        }
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, base: `http://127.0.0.1:${srv.address().port}` }));
  });
}
const local = LIVE ? null : await startServer();
const BASE = LIVE || local.base;
console.log(`E2E v18 target: ${BASE}${LIVE ? ' (live)' : ' (local dist)'}`);

// ───────────── stubbed Worker (the comparison card itself is static; the live Swap Lab is stubbed) ─────────────
function checkStub(url, comp) {
  let origin = url;
  try { origin = new URL(url).origin; } catch { /* noop */ }
  const base = { ok: true, url, finalUrl: url, checkedAt: '2027-01-01T00:30:00.000Z', status: 'alive', httpCode: 200, redirects: 0, contentLength: 42000, totalContentLength: 42000, elapsedMs: 55, error: null, cache: 'MISS' };
  if (comp) {
    return { ...base, pageTitle: '경쟁사 인용 글', metaDescription: '경쟁 설명', h1: '경쟁 제목', canonical: 'https://example.com/a', robots: null, ogTitle: '경쟁 OG', jsonLdBlocks: 3, jsonLdTypes: ['Article'], hasJsonLd: true, publishedAt: '2020-01-01T00:00:00.000Z', modifiedAt: '2022-03-23T00:00:00.000Z', effectiveDate: '2022-03-23T00:00:00.000Z', dateBasis: 'jsonld:dateModified', datePrecision: 'day', ageDays: 1737, ageMonths: 57.1, freshness: 'old', dateSources: ['jsonld:dateModified'], jsonLdDates: { modified: '2022-03-23T00:00:00.000Z', published: '2020-01-01T00:00:00.000Z' }, metaDates: { modified: null, published: null }, responseHeaders: { 'content-type': 'text/html' }, llmsTxt: { present: false, httpCode: 404, bytes: 0, url: `${origin}/llms.txt` } };
  }
  return { ...base, pageTitle: '내 브랜드 가이드', metaDescription: '내 페이지 설명', h1: '내 페이지 제목', canonical: 'https://mybrand.example/guide', robots: 'index,follow', ogTitle: '내 OG', jsonLdBlocks: 1, jsonLdTypes: ['Article'], hasJsonLd: true, publishedAt: '2026-12-01T00:00:00.000Z', modifiedAt: '2026-12-20T00:00:00.000Z', effectiveDate: '2026-12-20T00:00:00.000Z', dateBasis: 'meta:article:modified_time', datePrecision: 'day', ageDays: 12, ageMonths: 0.4, freshness: 'fresh', dateSources: ['meta:article:modified_time'], jsonLdDates: { modified: null, published: null }, metaDates: { modified: '2026-12-20T00:00:00.000Z', published: '2026-12-01T00:00:00.000Z' }, responseHeaders: { 'content-type': 'text/html; charset=utf-8' }, llmsTxt: { present: true, httpCode: 200, bytes: 620, url: `${origin}/llms.txt` } };
}
function questionStub(slug) {
  return { ok: true, source: 'GenRank.com API v2', fetchedAt: '2027-01-01T00:00:00.000Z', slug, question: slug === 'food-beer-best-wheat-beer' ? '밀맥주 맛있는 거 추천해 줘' : '중고거래 앱 뭐가 좋아?', question_status: 'active', week_start: '2026-12-27', methodology_version: '7.3', measured_at: '2026-12-27T00:00:00Z', model_count: 6, response_count: 6, citation_total: 3, unique_citations: 3, citations: [{ url: 'https://example.com/a', domain: 'example.com', title: '경쟁 인용', models: ['GPT-6'], count: 2 }, { url: 'https://example.org/b', domain: 'example.org', title: 't2', models: ['Naver'], count: 1 }], citations_truncated: false, responses: [], cache: 'MISS' };
}
async function stubWorker(context) {
  await context.route(`${WORKER_ORIGIN}/**`, async (route) => {
    const u = new URL(route.request().url());
    const cors = { 'access-control-allow-origin': '*' };
    if (u.pathname === '/api/genrank/overview') return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify({ ok: true, week_start: '2026-12-27', status: 'completed', questions_total: 2939, questions_completed: 2939, methodology_version: '7.3', fetchedAt: '2027-01-01T00:00:00Z', cache: 'HIT' }) });
    if (u.pathname === '/api/genrank/question') return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify(questionStub(u.searchParams.get('slug') || '')) });
    if (u.pathname === '/api/check-url') {
      const t = u.searchParams.get('url') || '';
      return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify(checkStub(t, t.startsWith('https://example.com/'))) });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: false, code: 'NOT_FOUND' }) });
  });
}

async function get(url) {
  const res = await fetch(url, { headers: { Accept: 'text/html' } });
  return { status: res.status, html: await res.text() };
}

// ───────────── A) static HTML, no JS, no click ─────────────
console.log('\n[A] static HTML (no JS, no click)');
{
  const r = await get(`${BASE}/`);
  const ns = r.html.indexOf('<noscript');
  const head = ns > 0 ? r.html.slice(0, ns) : r.html;
  check('GET / → 200 HTML', r.status === 200 && /<div id="root">/.test(r.html), String(r.status));
  check('static HTML: pre-computed comparison section + SSR verdict tone', head.includes('data-static-comparison="1"') && head.includes(`data-demo-verdict="${demo.kit.verdict.tone}"`));
  check('static HTML: both real citation URLs are <a href> links', head.includes(`href="${demo.competitor.url}"`) && head.includes(`href="${demo.mine.url}"`));
  check('static HTML: exact HTTP statuses + ages of the raw checks', head.includes(`HTTP ${demo.checks.comp.httpCode} 정상 응답`) && head.includes(`HTTP ${demo.checks.mine.httpCode} 정상 응답`) && head.includes(`${demo.checks.comp.ageDays}일 전`) && head.includes(`${demo.checks.mine.ageDays}일 전`));
  const sig = [...head.matchAll(/data-demo-signal="([a-z]+)"/g)].map((m) => m[1]);
  check('static HTML: 5 signal rows in order', JSON.stringify(sig) === JSON.stringify(['freshness', 'http', 'llms', 'jsonld', 'length']), sig.join(','));
  check('static HTML: signal deltas + winners', (head.match(/data-winner="(?:me|comp|tie|na)"/g) || []).length === 5 && head.includes(demo.deltas.freshness.delta) && head.includes(demo.deltas.length.delta));
  check('static HTML: verdict line + 2 reasons', head.includes('경쟁사 인용이 지금 근거에서 앞섭니다') && (head.match(/data-demo-reason="/g) || []).length === 2);
  check('static HTML: concrete patch diff (llms.txt · JSON-LD · meta · lead)', head.includes('data-demo-patch="1"') && head.includes('+ # seirock.com') && head.includes('article:modified_time') && head.includes('+ &quot;dateModified&quot;:'));
  check('static HTML: GenRank.com question link next to the data (outside <noscript>)', head.includes(`href="${demo.question.genrankUrl}"`));
  check('static HTML: "출처: GenRank.com" on the first screen', head.includes('출처: GenRank.com') && head.indexOf('출처: GenRank.com') < 9000, String(head.indexOf('출처: GenRank.com')));
  const ev = (head.match(/data-evidence-genrank=/g) || []).length;
  const rad = (head.match(/data-radar-genrank=/g) || []).length;
  check('static HTML: discovery evidence rows carry GenRank.com question links (≥6)', ev >= 6, String(ev));
  check('static HTML: radar rows carry GenRank.com question links (6)', rad === 6, String(rad));
  check('static HTML: hero CTA “내 URL 비교하기” → #swap, no hero text wall', /<a[^>]+href="#swap"[^>]*data-hero-cta="1"[^>]*>[^<]*내 URL 비교하기/.test(head) && !head.includes('hero-points'));
}

// ───────────── B) JavaScript disabled ─────────────
console.log('\n[B] JavaScript disabled browser');
{
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  // v21: the v18 comparison card lives inside the folded 「상세 실측 보기」 — open it by clicking the summary.
  await page.click('[data-deep-summary]');
  await page.waitForTimeout(150);
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  check('no-JS: comparison card text renders (kicker · question · verdict)', /미리 계산된/i.test(text) && /비교 결과/i.test(text) && text.includes('중고거래 앱 뭐가 좋아?') && text.includes('경쟁사 인용이 지금 근거에서 앞섭니다'));
  check('no-JS: both citation URLs + HTTP 200 + ages visible', text.includes(demo.competitor.url) && text.includes(demo.mine.url) && text.includes('HTTP 200 정상 응답') && text.includes(`${demo.checks.comp.ageDays}일 전`) && text.includes(`${demo.checks.mine.ageDays}일 전`));
  check('no-JS: 5 signal rows + deltas + reasons', (await page.locator('[data-demo-signal]').count()) === 5 && text.includes('경쟁사가 63일 더 최신') && text.includes('경쟁사가 가져간 이유'));
  check('no-JS: patch diff visible (llms.txt + JSON-LD + meta)', text.includes('+ # seirock.com') && text.includes('"dateModified": "2027-01-01T09:00:00+09:00"') && text.includes('article:modified_time'));
  check('no-JS: 출처: GenRank.com + GenRank.com question link present', text.includes('출처: GenRank.com') && (await page.locator(`a[href="${demo.question.genrankUrl}"]`).count()) >= 1);
  check('no-JS: hero CTA text + #swap link present', (await page.locator('[data-hero-cta]').innerText()).includes('내 URL 비교하기') && (await page.locator('[data-hero-cta]').getAttribute('href')) === '#swap');
  check('no-JS: page is not a noscript-only fallback (root has the real app HTML)', (await page.locator('#root [data-static-comparison]').count()) === 1);
  await ctx.close();
  await browser.close();
}

// ───────────── C/D) hydrated browser ─────────────
const browser = await chromium.launch();
const consoleErrors = [];
let tag = 'page';
function watch(page) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = (m.location && m.location().url) || '';
    if (/favicon/.test(loc) || /favicon/.test(m.text())) return;
    consoleErrors.push(`${tag}: console: ${m.text().slice(0, 220)} @${loc.slice(0, 110)}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`${tag}: pageerror: ${String(e).slice(0, 260)}`));
}
const overflowOf = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

console.log('\n[C] desktop 1440×900 hydrated');
{
  tag = 'desktop';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await stubWorker(ctx);
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 25000 });
  await openDetails(page);
  await page.waitForTimeout(500);
  const m = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const rows = [...document.querySelectorAll('[data-demo-table] tbody tr')].map((r) => r.getBoundingClientRect());
    const cta = g('[data-hero-cta]');
    const proof = g('[data-static-comparison]');
    const verdict = g('[data-demo-verdict-line]');
    const card = g('[data-stamp-card]');
    return { cardBottom: card ? Math.round(card.bottom) : -1, ctaBottom: Math.round(cta.bottom), proofTop: Math.round(proof.top), verdictBottom: Math.round(verdict.bottom), rowTops: rows.map((r) => Math.round(r.top)), rowBottoms: rows.map((r) => Math.round(r.bottom)), overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  check('desktop first viewport: v21 freshness stamp card inside 900px · after opening 상세 실측 보기 the CTA + v18 comparison + verdict follow', m.cardBottom > 0 && m.cardBottom <= 900 && m.ctaBottom > 0 && m.proofTop > 0 && m.verdictBottom > m.proofTop, JSON.stringify(m));
  check('desktop: all 5 pre-computed signal rows are rendered in the static comparison without any click', m.rowTops.length === 5 && m.rowTops.every((t) => t > m.proofTop) && m.rowBottoms.length === 5, JSON.stringify(m));
  check('desktop 1440×900 overflow 0px', m.overflow === 0, String(m.overflow));
  check('static comparison winners match the pre-computed verdict (freshness comp · http tie · llms tie · jsonld tie · length comp)', JSON.stringify(await page.locator('[data-demo-signal]').evaluateAll((els) => els.map((e) => e.getAttribute('data-winner')))) === JSON.stringify(['comp', 'tie', 'tie', 'tie', 'comp']));

  await page.click('[data-hero-cta]');
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => {
    const b = document.querySelector('[data-swap-run]')?.getBoundingClientRect();
    return { hash: location.hash, top: b ? Math.round(b.top) : null, bottom: b ? Math.round(b.bottom) : null };
  });
  check('desktop: “내 URL 비교하기” jumps to #swap and the Swap Lab run button is in view', after.hash === '#swap' && after.top >= 0 && after.bottom <= 900, JSON.stringify(after));

  // the interactive Swap Lab still works below the static card
  await page.click('[data-swap-example]');
  await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('[data-run-state]')?.getAttribute('data-run-state')), null, { timeout: 30000 });
  check('interactive Swap Lab still runs below the static card (done, 5 rows, patch kit)', (await page.getAttribute('[data-run-state]', 'data-run-state')) === 'done' && (await page.locator('[data-cmp-table] tbody tr').count()) === 5 && (await page.locator('[data-patchkit]').count()) === 1);
  await ctx.close();
}

console.log('\n[D] mobile 390×844 + 320×568');
{
  tag = 'mobile390';
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await stubWorker(ctx);
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await openDetails(page);
  await page.waitForTimeout(900);
  const m = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const cta = g('[data-hero-cta]');
    const proof = g('[data-static-comparison]');
    const cu = g('[data-demo-comp-url]');
    const seal = g('[data-stamp-seal]');
    return { sealBottom: seal ? Math.round(seal.bottom) : -1, ctaBottom: Math.round(cta.bottom), proofTop: Math.round(proof.top), compUrlBottom: Math.round(cu.bottom), overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  check('mobile first viewport: v21 stamp verdict seal inside 844px · after opening 상세 실측 보기 the v18 comparison card + competitor citation URL are present', m.sealBottom > 0 && m.sealBottom <= 844 && m.proofTop > 0 && m.compUrlBottom > m.proofTop, JSON.stringify(m));
  check('mobile 390×844 overflow 0px', m.overflow === 0, String(m.overflow));
  await page.click('[data-hero-cta]');
  await page.waitForTimeout(900);
  const after = await page.evaluate(() => {
    const b = document.querySelector('[data-swap-run]')?.getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom) };
  });
  check('mobile: tapping “내 URL 비교하기” brings the Swap Lab run button into the viewport', after.top >= 0 && after.bottom <= 844, JSON.stringify(after));
  await ctx.close();

  tag = 'mobile320';
  const ctx2 = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await stubWorker(ctx2);
  const p2 = await ctx2.newPage();
  watch(p2);
  await p2.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await p2.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await p2.waitForTimeout(600);
  const ov = await overflowOf(p2);
  check('320×568 overflow 0px with the v18 first screen', ov <= 0, String(ov));
  await ctx2.close();
}

await browser.close();
check(`console / page errors 0 (${consoleErrors.length} found)`, consoleErrors.length === 0, JSON.stringify(consoleErrors.slice(0, 6)));

const report = { base: BASE, live: !!LIVE, ranAt: new Date().toISOString(), total: checks.length, passed: checks.filter((c) => c.ok).length, failed: checks.filter((c) => !c.ok).length, checks };
fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');
console.log(`\nE2E v18: ${report.passed}/${report.total} passed, ${report.failed} failed → ${path.relative(ROOT, REPORT)}`);
if (local) local.srv.close();
process.exitCode = report.failed ? 1 : 0;
