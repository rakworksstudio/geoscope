#!/usr/bin/env node
// GeoScope v17 — end-to-end QA (local dist or a live URL) with Playwright + a stubbed Worker
// (deterministic, no rate-limit quota spent). Real-Worker behaviour is covered by e2e_v16.mjs and
// raw/submission/v17-chaos-qa/*.
//
//   node scripts/e2e_v17.mjs                                         # local dist
//   V17_URL=https://geoscope-21z.pages.dev node scripts/e2e_v17.mjs  # live site, stubbed Worker
//
// Covers: F-1 ?q= preselect · F-2 corrupted localStorage recovery + Error Boundary ·
// F-3 /opportunities/?q= · F-3b /?url= prefill (no auto-exec) · freshness uncertainty (unknown vs
// old → 판정 보류) + chips · ⌘K / Ctrl+K / / palette (focus, ↑↓, Enter, Shift+Enter, Esc, XSS) ·
// HTTP header/<head> head diff · Citation Expiry Receipt card + text copy + PNG download ·
// 320×568 / 390×844 / 1440×900 overflow 0 · console errors 0.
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
const OUT = path.join(ROOT, 'raw/v17-shots');
fs.mkdirSync(OUT, { recursive: true });
const LIVE = (process.env.V17_URL || '').replace(/\/+$/, '');
const REPORT = process.env.V17_REPORT || path.join(ROOT, LIVE ? 'raw/e2e-v17-live-report.json' : 'raw/e2e-v17-local-report.json');
const WORKER_ORIGIN = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev';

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
      let p = decodeURIComponent(u.pathname);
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

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const local = LIVE ? null : await startServer();
const BASE = LIVE || local.base;
console.log(`E2E v17 target: ${BASE}${LIVE ? ' (live, stubbed Worker)' : ' (local dist, stubbed Worker)'}`);

// ---------- stubbed Worker ----------
const Q_TEXT = {
  'ecommerce-best-general-2': '중고거래 앱 뭐가 좋아?',
  'food-beer-best-wheat-beer': '밀맥주 맛있는 거 추천해 줘',
  'fitness-gyms-best-female-only': '여성 전용으로 다니기 좋은 헬스장 브랜드 추천해 줘',
};

function questionStub(slug) {
  return {
    ok: true, source: 'GenRank.com API v2', fetchedAt: '2026-12-31T00:00:00.000Z', slug,
    question: Q_TEXT[slug] || `질문 ${slug}`, question_status: 'active', week_start: '2026-12-27', methodology_version: '7.3',
    measured_at: '2026-12-27T00:00:00Z', model_count: 6, response_count: 6, citation_total: 4, unique_citations: 3,
    citations: [
      { url: 'https://example.com/a', domain: 'example.com', title: '경쟁 인용', models: ['GPT-6', 'Gemini'], count: 2 },
      { url: 'https://example.org/b', domain: 'example.org', title: 't2', models: ['GPT-6'], count: 1 },
      { url: 'https://example.net/c', domain: 'example.net', title: 't3', models: ['Naver'], count: 1 },
    ],
    citations_truncated: false, responses: [], cache: 'MISS',
  };
}

function checkStub(url, mode) {
  let origin = url;
  try { origin = new URL(url).origin; } catch { /* noop */ }
  const comp = url.startsWith('https://example.com/');
  // competitor citation = old JSON-LD-only page; my page = fresh meta-tagged page with canonical etc.
  const base = {
    ok: true, url, finalUrl: url, checkedAt: '2026-12-31T00:30:00.000Z', status: 'alive', httpCode: 200, redirects: 0,
    contentLength: 42000, totalContentLength: 42000, elapsedMs: 55, error: null, cache: 'MISS',
  };
  if (mode === 'unknown-vs-old' && !comp) {
    return {
      ...base,
      pageTitle: '내 페이지 — 날짜 없는 글', metaDescription: '설명', h1: '제목', canonical: 'https://mybrand.example/guide?utm=1', robots: 'index,follow', ogTitle: '내 페이지',
      jsonLdBlocks: 1, jsonLdTypes: ['Article'], hasJsonLd: true,
      publishedAt: null, modifiedAt: null, pathDate: null, serverModifiedAt: null, effectiveDate: null, dateBasis: null, datePrecision: null, ageDays: null, ageMonths: null, freshness: 'unknown',
      dateSources: [], jsonLdDates: { modified: null, published: null }, metaDates: { modified: null, published: null },
      responseHeaders: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', 'content-length': '42000', 'x-robots-tag': 'noindex' },
      llmsTxt: { present: false, httpCode: 404, bytes: 0, url: `${origin}/llms.txt` },
    };
  }
  if (comp) {
    return {
      ...base,
      pageTitle: '경쟁사 인용 글', metaDescription: '경쟁 설명', h1: '경쟁 제목', canonical: 'https://example.com/a', robots: null, ogTitle: '경쟁 OG',
      jsonLdBlocks: 3, jsonLdTypes: ['Article', 'BreadcrumbList'], hasJsonLd: true,
      publishedAt: '2020-01-01T00:00:00.000Z', modifiedAt: '2022-03-23T00:00:00.000Z', pathDate: null, serverModifiedAt: null, effectiveDate: '2022-03-23T00:00:00.000Z',
      dateBasis: 'jsonld:dateModified', datePrecision: 'day', ageDays: 1737, ageMonths: 57.1, freshness: 'old',
      dateSources: ['jsonld:dateModified', 'header:last-modified'], jsonLdDates: { modified: '2022-03-23T00:00:00.000Z', published: '2020-01-01T00:00:00.000Z' }, metaDates: { modified: null, published: null },
      responseHeaders: { 'content-type': 'text/html; charset=euc-kr', 'content-length': '42000', 'cache-control': 'public, max-age=3600', 'last-modified': 'Wed, 23 Mar 2022 00:00:00 GMT' },
      llmsTxt: { present: false, httpCode: 404, bytes: 0, url: `${origin}/llms.txt` },
    };
  }
  return {
    ...base, cache: 'HIT',
    pageTitle: '내 브랜드 가이드', metaDescription: '내 페이지 설명', h1: '내 페이지 제목', canonical: 'https://mybrand.example/guide', robots: 'index,follow', ogTitle: '내 OG',
    jsonLdBlocks: 1, jsonLdTypes: ['Article'], hasJsonLd: true,
    publishedAt: '2026-12-01T00:00:00.000Z', modifiedAt: '2026-12-20T00:00:00.000Z', pathDate: null, serverModifiedAt: null, effectiveDate: '2026-12-20T00:00:00.000Z',
    dateBasis: 'meta:article:modified_time', datePrecision: 'day', ageDays: 11, ageMonths: 0.4, freshness: 'fresh',
    dateSources: ['meta:article:modified_time'], jsonLdDates: { modified: null, published: null }, metaDates: { modified: '2026-12-20T00:00:00.000Z', published: '2026-12-01T00:00:00.000Z' },
    responseHeaders: { 'content-type': 'text/html; charset=utf-8', 'content-length': '42000', 'cache-control': 'public, max-age=600', 'x-robots-tag': 'index, follow' },
    llmsTxt: { present: true, httpCode: 200, bytes: 620, url: `${origin}/llms.txt` },
  };
}

async function stubWorker(context, state) {
  await context.route(`${WORKER_ORIGIN}/**`, async (route) => {
    const u = new URL(route.request().url());
    const cors = { 'access-control-allow-origin': '*' };
    if (u.pathname === '/api/genrank/overview') {
      return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify({ ok: true, week_start: '2026-12-27', status: 'completed', questions_total: 2939, questions_completed: 2939, methodology_version: '7.3', fetchedAt: '2026-12-31T00:00:00Z', cache: 'HIT' }) });
    }
    if (u.pathname === '/api/genrank/question') {
      return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify(questionStub(u.searchParams.get('slug') || '')) });
    }
    if (u.pathname === '/api/check-url') {
      const target = u.searchParams.get('url') || '';
      let host = '';
      try { host = new URL(target).hostname; } catch { /* noop */ }
      if (/^(127\.0\.0\.1|localhost|\[::1\]|169\.254\.169\.254)$/.test(host)) {
        return route.fulfill({ status: 400, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify({ ok: false, error: '사설·로컬·링크로컬 IP 주소는 검사할 수 없습니다.', code: 'PRIVATE_ADDRESS' }) });
      }
      return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', headers: { ...cors, 'x-check-cache': 'MISS' }, body: JSON.stringify(checkStub(target, state.checkMode)) });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: false, code: 'NOT_FOUND' }) });
  });
}

const browser = await chromium.launch();
const consoleErrors = [];
let currentTag = 'page';
function watch(page) {
  const EXPECTED = [/\/favicon/, /this-route-does-not-exist/, /\/q\/%3Cimg/, /127\.0\.0\.1/];
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = (m.location && m.location().url) || '';
    if (EXPECTED.some((re) => re.test(loc)) || EXPECTED.some((re) => re.test(m.text()))) return;
    consoleErrors.push(`${currentTag}: console: ${m.text().slice(0, 220)} @${loc.slice(0, 110)}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`${currentTag}: pageerror: ${String(e).slice(0, 260)}`));
}
async function newPage(opts = {}) {
  currentTag = opts.tag || 'page';
  const context = await browser.newContext({ viewport: opts.viewport || { width: 1440, height: 900 }, deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
  const state = opts.state || { checkMode: 'normal' };
  if (opts.stub !== false) await stubWorker(context, state);
  const page = await context.newPage();
  watch(page);
  return { context, page, state };
}
async function waitHydrated(page, timeout = 30000) {
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout });
}
// v21 — the swap lab / watchlist / radar live inside the folded 「상세 실측 보기」 <details>.
const openDetails = (page) => page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
const txt = async (page, sel) => ((await page.locator(sel).first().textContent().catch(() => '')) || '').trim();
const overflowOf = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
async function waitSwapReady(page) {
  await page.waitForFunction(() => ['ready', 'error'].includes(document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state')), null, { timeout: 20000 });
}

// ───────────────────────── 1) F-1 ?q= preselect ─────────────────────────
console.log('\n[1] F-1 ?q=<slug>#swap preselect');
{
  const { context, page } = await newPage({ tag: 'f1' });
  await page.goto(`${BASE}/?q=food-beer-best-wheat-beer#swap`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(page);
await openDetails(page);
  await waitSwapReady(page);
  await sleep(300);
  check('F-1 /?q=food-beer-best-wheat-beer#swap selects the question in SwapLab', (await page.inputValue('#swap-q')) === 'food-beer-best-wheat-beer' && (await txt(page, '.swap-qline')).includes('밀맥주'), `${await page.inputValue('#swap-q')} | ${await txt(page, '.swap-qline')}`);
  await page.goto(`${BASE}/?q=no-such-slug-xyz#swap`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(page);
await openDetails(page);
  await waitSwapReady(page);
  check('F-1 unknown ?q= falls back to a valid question (no crash)', !!(await page.inputValue('#swap-q')) && (await page.inputValue('#swap-q')) !== 'no-such-slug-xyz');

  // link from a question page: click “교체 랩에서 이 질문으로 시작 →”
  await page.goto(`${BASE}/q/food-beer-best-wheat-beer/`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(page);
await openDetails(page);
  await page.click('a[href="/?q=food-beer-best-wheat-beer#swap"]');
  await waitSwapReady(page);
  await sleep(400);
  await page
    .waitForFunction(() => { const el = document.getElementById('swap'); if (!el) return false; const r = el.getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0; }, null, { timeout: 3000 })
    .catch(() => {});
  check('F-1 clicking “교체 랩에서 이 질문으로 시작 →” on the question page lands on that question', (await page.inputValue('#swap-q')) === 'food-beer-best-wheat-beer' && (await page.evaluate(() => location.pathname + location.search)).endsWith('/?q=food-beer-best-wheat-beer'), `${await page.inputValue('#swap-q')} @ ${await page.evaluate(() => location.pathname + location.search)}`);
  check('F-1 hash #swap scrolled into view after client navigation', await page.evaluate(() => { const el = document.getElementById('swap'); if (!el) return false; const r = el.getBoundingClientRect(); return r.top < window.innerHeight && r.bottom > 0; }));
  await context.close();
}

// ───────────────────────── 2) F-3 / F-3b ─────────────────────────
console.log('\n[2] F-3 /opportunities/?q= · F-3b /?url= prefill');
{
  const { context, page } = await newPage({ tag: 'f3' });
  await page.goto(`${BASE}/opportunities/?q=${encodeURIComponent('밀맥주')}`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(page);
await openDetails(page);
  await sleep(500);
  const rows = await page.locator('[data-radar-slug]').count();
  check('F-3 /opportunities/?q=밀맥주 filters the radar list + fills #opp-q', rows > 0 && rows < 166 && (await page.inputValue('#opp-q')) === '밀맥주', `rows=${rows} input=${await page.inputValue('#opp-q')}`);

  await page.goto(`${BASE}/?url=${encodeURIComponent('https://mybrand.example/guide')}#swap`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(page);
await openDetails(page);
  await waitSwapReady(page);
  await sleep(300);
  check('F-3b /?url= prefills #swap-my', (await page.inputValue('#swap-my')) === 'https://mybrand.example/guide', await page.inputValue('#swap-my'));
  check('F-3b /?url= prefill does NOT auto-run any check', (await page.getAttribute('[data-run-state]', 'data-run-state')) === 'idle');
  await page.fill('#swap-my', 'javascript:alert(1)');
  await page.click('[data-swap-run="1"]');
  await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('[data-run-state]')?.getAttribute('data-run-state')), null, { timeout: 8000 });
  check('F-3b unsafe URL is validated normally on run (MY_URL error, never executed)', (await page.getAttribute('[data-run-state]', 'data-run-state')) === 'error' && (await txt(page, '[data-run-error]')).includes('MY_URL'), await txt(page, '[data-run-error]'));
  await page.goto(`${BASE}/?url=${encodeURIComponent('http://127.0.0.1/')}#swap`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(page);
await openDetails(page);
  await waitSwapReady(page);
  await page.click('[data-swap-run="1"]');
  await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('[data-run-state]')?.getAttribute('data-run-state')), null, { timeout: 8000 });
  check('F-3b SSRF URL prefilled → run rejected by Worker (PRIVATE_ADDRESS error box)', (await page.getAttribute('[data-run-state]', 'data-run-state')) === 'error' && (await txt(page, '[data-run-error]')).includes('PRIVATE_ADDRESS'), await txt(page, '[data-run-error]'));
  await context.close();
}

// ───────────────────────── 3) F-2 localStorage + Error Boundary ─────────────────────────
console.log('\n[3] F-2 corrupted localStorage recovery + Error Boundary');
{
  const cases = [
    ['items-null', JSON.stringify({ v: 1, items: [null] })],
    ['snapshots-null-item', JSON.stringify({ v: 1, items: [{ id: 'q:x', kind: 'question', ref: 'x', label: 'L' }], snapshots: null })],
    ['snapshots-string-item', JSON.stringify({ v: 1, items: [{ id: 'q:x', kind: 'question', ref: 'x', label: 'L' }], snapshots: 'bad' })],
    ['mixed-null-number', JSON.stringify({ v: 1, items: [null, 7, 'x', { id: 'q:food-beer-best-wheat-beer', kind: 'question', ref: 'food-beer-best-wheat-beer', label: '밀맥주' }], snapshots: { 'q:food-beer-best-wheat-beer': 'oops' } })],
    ['broken-json', '{'],
    ['snapshot-not-array', JSON.stringify({ v: 1, items: [{ id: 'q:x', kind: 'question', ref: 'x', label: 'L' }], snapshots: { 'q:x': 'notarray' } })],
  ];
  for (const [name, value] of cases) {
    const { context, page } = await newPage({ tag: `ls-${name}` });
    await page.addInitScript(([k, v]) => { try { localStorage.setItem(k, v); } catch { /* noop */ } }, ['geoscope.watch.v16', value]);
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await sleep(2200);
    const st = await page.evaluate(() => ({
      swap: !!document.querySelector('[data-swap="1"]'),
      watch: !!document.querySelector('[data-watch="1"]'),
      items: document.querySelectorAll('[data-watch-item]').length,
      rootChildren: document.getElementById('root')?.children.length ?? -1,
      bodyLen: document.body.innerText.trim().length,
      stored: (() => { try { return JSON.parse(localStorage.getItem('geoscope.watch.v16') || 'null'); } catch { return null; } })(),
      boundary: !!document.querySelector('[data-error-boundary]'),
    }));
    const ok = errs.length === 0 && st.swap && st.watch && !st.boundary && st.rootChildren > 0 && st.bodyLen > 200 && st.stored && st.stored.v === 1 && Array.isArray(st.stored.items) && st.stored.items.every((it) => it && typeof it.id === 'string') && st.stored.snapshots && typeof st.stored.snapshots === 'object' && !Array.isArray(st.stored.snapshots);
    check(`F-2 corrupt localStorage "${name}" → recovers, renders, storage repaired`, ok, JSON.stringify({ st, errs }).slice(0, 400));
    if (name === 'mixed-null-number') {
      check('F-2 valid item survives while null/number/string are dropped + bad snapshot bucket dropped', st.items === 1 && st.stored.items.length === 1 && Object.keys(st.stored.snapshots || {}).length === 0, JSON.stringify(st.stored));
    }
    await context.close();
  }

  // Error Boundary: force a render-time throw once, then recover via the reset button.
  {
    const { context, page } = await newPage({ tag: 'boundary' });
    await page.addInitScript(() => {
      try {
        if (sessionStorage.getItem('qa-boundary-once')) return;
        sessionStorage.setItem('qa-boundary-once', '1');
        const Native = window.URLSearchParams;
        window.URLSearchParams = function Patched(init) {
          if (init === window.location.search) throw new Error('QA boundary probe');
          return new Native(init);
        };
        window.URLSearchParams.prototype = Native.prototype;
        localStorage.setItem('geoscope.watch.v16', JSON.stringify({ v: 1, items: [{ id: 'q:x', kind: 'question', ref: 'x', label: 'L' }], snapshots: {} }));
      } catch { /* noop */ }
    });
    await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('[data-error-boundary="1"]', { timeout: 8000 }).catch(() => {});
    const visible = await page.locator('[data-error-boundary="1"]').isVisible().catch(() => false);
    check('Error Boundary catches a render crash → recovery screen instead of a blank page', visible && (await txt(page, '[data-error-boundary]')).includes('저장된 워치리스트 초기화 후 새로고침'), await page.evaluate(() => document.body.innerText.slice(0, 120)));
    check('Error Boundary shows reset + reload buttons', (await page.locator('[data-error-reset="1"]').count()) === 1 && (await page.locator('[data-error-reload="1"]').count()) === 1);
    await page.click('[data-error-reset="1"]');
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 15000 }).catch(() => {});
    await sleep(800);
    const after = await page.evaluate(() => ({ boundary: !!document.querySelector('[data-error-boundary]'), swap: !!document.querySelector('[data-swap="1"]'), watchRaw: localStorage.getItem('geoscope.watch.v16') }));
    check('Error Boundary reset clears the saved watchlist and reloads to a working home', !after.boundary && after.swap && after.watchRaw === null, JSON.stringify(after));
    await context.close();
  }
}

// ───────────────────────── 4) ⌘K / Ctrl+K / / palette ─────────────────────────
console.log('\n[4] ⌘K / Ctrl+K / / command palette');
{
  const { context, page } = await newPage({ tag: 'palette' });
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(page);
await openDetails(page);
  await waitSwapReady(page);
  // wait for the prefetched index
  await page.waitForFunction(() => !document.querySelector('[data-palette]'), null, { timeout: 1000 }).catch(() => {});
  await sleep(1400);

  check('header palette trigger button exists', (await page.locator('[data-palette-open="1"]').count()) === 1);
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[data-palette="1"]', { timeout: 4000 });
  check('Ctrl+K opens the palette dialog (role=dialog, aria-modal)', (await page.getAttribute('[data-palette]', 'role')) === 'dialog' && (await page.getAttribute('[data-palette]', 'aria-modal')) === 'true');
  check('palette input receives focus automatically', await page.evaluate(() => document.activeElement?.hasAttribute('data-palette-input')));
  // arrow navigation across the 7 quick actions (empty query)
  const activeBefore = await page.locator('[data-palette-item][aria-selected="true"]').getAttribute('data-palette-key');
  await page.keyboard.press('ArrowDown');
  const activeAfter = await page.locator('[data-palette-item][aria-selected="true"]').getAttribute('data-palette-key');
  check('ArrowDown moves aria-selected to the next option', activeBefore === 'a:swap' && activeAfter === 'a:radar', `${activeBefore} → ${activeAfter}`);
  await page.keyboard.press('ArrowUp');
  check('ArrowUp returns aria-selected', (await page.locator('[data-palette-item][aria-selected="true"]').getAttribute('data-palette-key')) === activeBefore);
  await page.keyboard.press('Escape');
  check('Escape closes the palette', (await page.locator('[data-palette="1"]').count()) === 0);
  await page.keyboard.press('/');
  await page.waitForSelector('[data-palette="1"]', { timeout: 3000 });
  check('“/” opens the palette when not typing in a field', (await page.locator('[data-palette="1"]').count()) === 1);
  await page.waitForFunction(() => document.activeElement?.hasAttribute('data-palette-input'), null, { timeout: 3000 }).catch(() => {});
  await page.keyboard.type('밀맥주');
  await page.waitForFunction(() => document.querySelectorAll('[data-palette-item]').length > 0, null, { timeout: 8000 });
  const opt = await page.locator('[data-palette-key="q:food-beer-best-wheat-beer"]').count();
  check('typing “밀맥주” finds the question in the palette index', opt === 1);
  check('question option carries the swap-lab alt action hint', (await txt(page, '.palette-foot')).includes('교체 랩'), await txt(page, '.palette-foot'));
  // Shift+Enter → swap lab with that question (F-1 + palette)
  await page.locator('[data-palette-key="q:food-beer-best-wheat-beer"]').hover();
  check('hovering an option makes it aria-selected', (await page.locator('[data-palette-key="q:food-beer-best-wheat-beer"]').getAttribute('aria-selected')) === 'true');
  await page.keyboard.press('Shift+Enter');
  await waitHydrated(page);
await openDetails(page);
  await waitSwapReady(page);
  await sleep(500);
  check('Shift+Enter on a question jumps to Swap Lab with ?q=<slug>#swap and selects it (F-1)', (await page.evaluate(() => location.search)).includes('q=food-beer-best-wheat-beer') && (await page.inputValue('#swap-q')) === 'food-beer-best-wheat-beer', `${await page.evaluate(() => location.href)} | ${await page.inputValue('#swap-q')}`);
  check('palette is closed after navigation', (await page.locator('[data-palette="1"]').count()) === 0);

  // Enter → question page
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[data-palette-input]');
  await page.waitForFunction(() => document.activeElement?.hasAttribute('data-palette-input'), null, { timeout: 3000 }).catch(() => {});
  await page.keyboard.type('밀맥주');
  await page.waitForSelector('[data-palette-key="q:food-beer-best-wheat-beer"]');
  await page.locator('[data-palette-key="q:food-beer-best-wheat-beer"]').hover();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname.startsWith('/q/'), null, { timeout: 8000 }).catch(() => {});
  check('Enter on a question opens its question page', (await page.evaluate(() => location.pathname)) === '/q/food-beer-best-wheat-beer/', await page.evaluate(() => location.href));

  // brand search + click navigation
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[data-palette-input]');
  await page.waitForFunction(() => document.activeElement?.hasAttribute('data-palette-input'), null, { timeout: 3000 }).catch(() => {});
  await page.keyboard.type('naver');
  await page.waitForSelector('[data-palette-key="b:blog.naver.com"]', { timeout: 8000 });
  check('“naver” finds blog.naver.com brand', (await page.locator('[data-palette-key="b:blog.naver.com"]').count()) === 1);
  await page.locator('[data-palette-key="b:blog.naver.com"]').click();
  await page.waitForFunction(() => location.pathname === '/b/blog.naver.com/', null, { timeout: 8000 }).catch(() => {});
  check('clicking a brand option navigates to its brand page', (await page.evaluate(() => location.pathname)) === '/b/blog.naver.com/', await page.evaluate(() => location.href));

  // category search
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[data-palette-input]');
  await page.waitForFunction(() => document.activeElement?.hasAttribute('data-palette-input'), null, { timeout: 3000 }).catch(() => {});
  await page.keyboard.type('맥주');
  await page.waitForSelector('[data-palette-key="c:products-food-beer"]', { timeout: 8000 });
  check('“맥주” finds the 맥주 category', (await page.locator('[data-palette-key="c:products-food-beer"]').count()) === 1);
  // empty state
  await page.fill('[data-palette-input]', 'zzz-없는-검색어-xyz');
  await sleep(300);
  check('unknown query shows the palette empty state', (await page.locator('[data-palette-empty="1"]').count()) === 1);
  // XSS in palette query is rendered as text
  await page.fill('[data-palette-input]', '<img src=x onerror="window.__xss=1">');
  await sleep(300);
  const xss = await page.evaluate(() => ({ xss: window.__xss, imgs: document.querySelectorAll('[data-palette] img').length, onerror: document.querySelectorAll('[data-palette] [onerror]').length, text: document.querySelector('[data-palette-empty]')?.textContent || '' }));
  check('palette query XSS payload is escaped as text (0 elements injected)', xss.xss === undefined && xss.imgs === 0 && xss.onerror === 0, JSON.stringify(xss));
  await page.keyboard.press('Escape');

  // header trigger button click
  await page.click('[data-palette-open="1"]');
  await page.waitForSelector('[data-palette="1"]', { timeout: 3000 });
  check('header trigger button opens the palette', (await page.locator('[data-palette="1"]').count()) === 1);
  await page.click('[data-palette-close="1"]');
  check('ESC button closes the palette', (await page.locator('[data-palette="1"]').count()) === 0);
  await context.close();
}

// ───────────────────────── 5) Swap run: chips, head diff, receipt ─────────────────────────
console.log('\n[5] Swap run · uncertainty chips · head diff · receipt');
let receiptPngPath = null;
{
  const { context, page } = await newPage({ tag: 'swap' });
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(page);
await openDetails(page);
  await waitSwapReady(page);
  await page.fill('#swap-my', 'https://mybrand.example/guide');
  await page.click('[data-swap-run="1"]');
  await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('[data-run-state]')?.getAttribute('data-run-state')), null, { timeout: 20000 });
  check('swap run finishes (done)', (await page.getAttribute('[data-run-state]', 'data-run-state')) === 'done', await txt(page, '[data-run-error]'));

  // chips
  const freshChips = await page.locator('[data-signal="freshness"] [data-chips] .sigchip').allTextContents();
  check('freshness row carries basis + measured/cache chips', freshChips.some((c) => c.includes('JSON-LD 근거')) && freshChips.some((c) => c.includes('<meta> 태그 근거')) && freshChips.some((c) => c.includes('실측 09:30 KST · 24h 캐시')) && freshChips.some((c) => c.includes('실측 09:30 KST · 방금 실측')), JSON.stringify(freshChips));
  check('freshness row verdict = 내 페이지 (fresh vs old)', (await page.getAttribute('[data-signal="freshness"]', 'data-winner')) === 'me');
  check('llms row carries llms=1 probe chip', (await page.locator('[data-signal="llms"] [data-chips] .sigchip').allTextContents()).some((c) => c.includes('llms=1 프로브')));
  check('cmp legend explains uncertainty ranking', (await txt(page, '.cmp-legend')).includes('날짜 미상') && (await txt(page, '.cmp-legend')).includes('판정 보류'));

  // head diff
  check('head inspector panel is rendered open', (await page.locator('[data-head-inspector="1"]').count()) === 1 && (await page.locator('[data-head-inspector="1"]').getAttribute('open')) !== null);
  const rowCount = await page.locator('[data-head-diff] tbody tr').count();
  check('head diff table lists ≥ 18 real signals', rowCount >= 18, String(rowCount));
  const statuses = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-head-row]')].map((tr) => [tr.getAttribute('data-head-row'), tr.getAttribute('data-head-status')])));
  check('head diff: Content-Type differs (utf-8 vs euc-kr)', statuses['header:content-type'] === 'diff', JSON.stringify(statuses));
  check('head diff: Cache-Control differs · Last-Modified only competitor · X-Robots-Tag only mine', statuses['header:cache-control'] === 'diff' && statuses['header:last-modified'] === 'onlyComp' && statuses['header:x-robots-tag'] === 'onlyMine', JSON.stringify(statuses));
  check('head diff: canonical differs · JSON-LD dateModified only competitor · meta article:modified_time only mine', statuses['head:canonical'] === 'diff' && statuses['date:jsonld-modified'] === 'onlyComp' && statuses['date:meta-modified'] === 'onlyMine', JSON.stringify(statuses));
  check('head diff: llms.txt differs (present vs 404)', statuses.llms === 'diff');
  const rawMine = await txt(page, '[data-head-raw="mine"] .headraw-pre');
  const rawComp = await txt(page, '[data-head-raw="comp"] .headraw-pre');
  check('head raw dump shows actual allowlisted response headers + head tags', rawMine.includes('content-type: text/html; charset=utf-8') && rawMine.includes('x-robots-tag: index, follow') && rawMine.includes('canonical: https://mybrand.example/guide') && rawComp.includes('last-modified: Wed, 23 Mar 2022 00:00:00 GMT') && rawComp.includes('cache-control: public, max-age=3600'));
  await page.click('[data-testid="head-raw-copy"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="head-raw-copy"]')?.getAttribute('data-copy-state') === 'copied', null, { timeout: 5000 }).catch(() => {});
  const headClip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check('“헤더·head 원문 복사” puts the raw dumps on the clipboard', headClip.includes('## 내 페이지') && headClip.includes('content-type:') && (headClip.includes('[내 페이지에만]') || headClip.includes('[경쟁사에만]')), headClip.slice(0, 80));

  // receipt
  check('receipt section rendered', (await page.locator('[data-receipt="1"]').count()) === 1);
  const cardText = await txt(page, '[data-receipt-card="1"]');
  check('receipt card: real URLs · check time · HTTP status · age verdict · date basis', cardText.includes('https://mybrand.example/guide') && cardText.includes('https://example.com/a') && cardText.includes('2026.12.31 09:30 KST') && cardText.includes('HTTP 200 · 정상') && cardText.includes('오래됨 (18개월 초과)') && cardText.includes('jsonld:dateModified'));
  check('receipt card: JSON-LD / llms.txt flags + 5 signals + verdict score', cardText.includes('JSON-LD 있음 · 3블록') && cardText.includes('llms.txt') && (await page.locator('[data-receipt-signal]').count()) === 5 && /내 페이지 \d+ : \d+ 경쟁사/.test(await txt(page, '[data-receipt-score]')));
  check('receipt card: GenRank competitive gap from the audit (11자리 · 39.3% · 쉬움)', (await txt(page, '[data-receipt-gap="1"]')).includes('이 질문 빈자리 11자리 (39.3%) · 쉬움') && (await txt(page, '[data-receipt-gap="1"]')).includes('18개월+ 옛 글 11') && (await txt(page, '[data-receipt-gap="1"]')).includes('경쟁 도메인 19개'));
  check('receipt card: barcode bars rendered (64 slots)', (await page.locator('[data-receipt-barcode] span').count()) === 64);
  await page.click('[data-testid="receipt-copy"]');
  await page.waitForFunction(() => document.querySelector('[data-testid="receipt-copy"]')?.getAttribute('data-copy-state') === 'copied', null, { timeout: 5000 }).catch(() => {});
  const rcptClip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
  check('“영수증 텍스트 복사” copies the receipt text (header · URLs · gap · receipt no)', rcptClip.includes('CITATION EXPIRY RECEIPT') && rcptClip.includes('https://mybrand.example/guide') && rcptClip.includes('https://example.com/a') && rcptClip.includes('이 질문 빈자리 11자리 (39.3%)') && /GS-20261231-[A-Z0-9]{1,6}/.test(rcptClip), rcptClip.slice(0, 80));
  const dlPromise = page.waitForEvent('download', { timeout: 15000 }).catch(() => null);
  await page.click('[data-receipt-download="1"]');
  const dl = await dlPromise;
  check('“PNG 다운로드” triggers a geoscope-receipt-<slug>.png download', !!dl && /^geoscope-receipt-ecommerce-best-general-2\.png$/.test(dl.suggestedFilename()), dl && dl.suggestedFilename());
  if (dl) {
    receiptPngPath = path.join(OUT, 'receipt-png-ecommerce-stub.png');
    await dl.saveAs(receiptPngPath);
    const kb = fs.statSync(receiptPngPath).size / 1024;
    check(`downloaded receipt PNG is a real image (${kb.toFixed(0)} KB)`, fs.statSync(receiptPngPath).size > 20000, String(kb));
  }
  await page.waitForFunction(() => document.querySelector('[data-receipt-preview="1"] canvas'), null, { timeout: 5000 }).catch(() => {});
  const preview = await page.evaluate(() => { const c = document.querySelector('[data-receipt-preview="1"] canvas'); return c ? { w: c.width, h: c.height } : null; });
  check('receipt PNG preview canvas mounted (1100px wide)', preview && preview.w === 1100 && preview.h > 1200, JSON.stringify(preview));
  check('receipt PNG preview meta line shows dimensions', /방금 구운 PNG 1100×\d+px/.test(await txt(page, '[data-receipt-preview-meta="1"]')), await txt(page, '[data-receipt-preview-meta="1"]'));

  // screenshot the receipt area for visual inspection
  await page.locator('[data-receipt="1"]').screenshot({ path: path.join(OUT, 'e2e-receipt-section.png') }).catch(() => {});
  await page.locator('[data-head-inspector="1"]').screenshot({ path: path.join(OUT, 'e2e-head-inspector.png') }).catch(() => {});
  await context.close();
}

// ───────────────────────── 6) unknown vs old → 판정 보류 ─────────────────────────
console.log('\n[6] freshness uncertainty: unknown vs old');
{
  const { context, page } = await newPage({ tag: 'unknown-vs-old', state: { checkMode: 'unknown-vs-old' } });
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(page);
await openDetails(page);
  await waitSwapReady(page);
  await page.fill('#swap-my', 'https://mybrand.example/guide');
  await page.click('[data-swap-run="1"]');
  await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('[data-run-state]')?.getAttribute('data-run-state')), null, { timeout: 20000 });
  const win = await txt(page, '[data-signal="freshness"] .win');
  const chips = await page.locator('[data-signal="freshness"] [data-chips] .sigchip').allTextContents();
  check('unknown (mine) vs old (comp) → freshness winner is “판정 보류” (never a loss)', (await page.getAttribute('[data-signal="freshness"]', 'data-winner')) === 'na' && win === '판정 보류', `${win} / ${await page.getAttribute('[data-signal="freshness"]', 'data-winner')}`);
  check('unknown side shows “날짜 미상 · 판정 보류” chip', chips.includes('날짜 미상 · 판정 보류'), JSON.stringify(chips));
  check('reason list does NOT claim the competitor took the answer for freshness', (await page.locator('[data-reason="freshness"]').count()) === 0);
  check('verdict line mentions 판정 보류', (await txt(page, '.verdict-line')).includes('판정 보류'), await txt(page, '.verdict-line'));
  await context.close();
}

// ───────────────────────── 7) viewports 320 / 390 / 1440 ─────────────────────────
console.log('\n[7] viewports 320×568 · 390×844 · 1440×900');
{
  const narrow = await newPage({ tag: 'vp320', viewport: { width: 320, height: 568 } });
  await narrow.page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(narrow.page);
await openDetails(narrow.page);
  await waitSwapReady(narrow.page);
  await sleep(600);
  const m = await narrow.page.evaluate(() => {
    const de = document.documentElement;
    const tabs = [...document.querySelectorAll('.tabs .tab')];
    const trigger = document.querySelector('[data-palette-open="1"]').getBoundingClientRect();
    const last = tabs[tabs.length - 1].getBoundingClientRect();
    const offenders = [];
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.right > window.innerWidth + 1 && r.left < window.innerWidth) {
        let sc = el.parentElement; let inScroller = false;
        while (sc) { const s = getComputedStyle(sc); if ((s.overflowX === 'auto' || s.overflowX === 'scroll') && sc.scrollWidth > sc.clientWidth + 1) { inScroller = true; break; } sc = sc.parentElement; }
        if (!inScroller) offenders.push(`${el.tagName}.${String(el.className).slice(0, 40)}@${Math.round(r.right)}`);
      }
    }
    return { overflow: de.scrollWidth - window.innerWidth, tabCount: tabs.length, lastTabRight: Math.round(last.right), tabsOverflow: document.querySelector('.tabs-wrap')?.getAttribute('data-tabs-overflow'), trigger: { w: Math.round(trigger.width), h: Math.round(trigger.height), right: Math.round(trigger.right) }, offenders: offenders.slice(0, 5) };
  });
  check('320×568 home: horizontal overflow 0px, no clipped offenders', m.overflow <= 0 && m.offenders.length === 0, JSON.stringify(m));
  check('320×568 header: all 5 tabs visible without clipping (last tab right ≤ 320)', m.tabCount === 5 && m.lastTabRight <= 320 && m.tabsOverflow === '0', JSON.stringify(m));
  check('320×568 palette trigger is a 44×44+ touch target inside the viewport', m.trigger.w >= 44 && m.trigger.h >= 44 && m.trigger.right <= 320, JSON.stringify(m.trigger));
  await narrow.page.screenshot({ path: path.join(OUT, 'e2e-320-home.png') });
  // palette open at 320: no overflow, input visible
  await narrow.page.click('[data-palette-open="1"]');
  await narrow.page.waitForSelector('[data-palette="1"]');
  const pm = await narrow.page.evaluate(() => {
    const p = document.querySelector('[data-palette]').getBoundingClientRect();
    const i = document.querySelector('[data-palette-input]').getBoundingClientRect();
    return { overflow: document.documentElement.scrollWidth - window.innerWidth, right: Math.round(p.right), left: Math.round(p.left), inputH: Math.round(i.height), inputW: Math.round(i.width), vh: window.innerHeight, bottom: Math.round(p.bottom) };
  });
  check('320×568 palette: fits the viewport (no overflow, input ≥44px)', pm.overflow <= 0 && pm.left >= 0 && pm.right <= 320 && pm.inputH >= 44 && pm.inputW >= 150, JSON.stringify(pm));
  await narrow.page.screenshot({ path: path.join(OUT, 'e2e-320-palette.png') });
  await narrow.context.close();

  const mid = await newPage({ tag: 'vp390', viewport: { width: 390, height: 844 } });
  await mid.page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(mid.page);
await openDetails(mid.page);
  await waitSwapReady(mid.page);
  await sleep(500);
  check('390×844 home: overflow 0px', (await overflowOf(mid.page)) <= 0, await overflowOf(mid.page));
  await mid.page.screenshot({ path: path.join(OUT, 'e2e-390-home.png'), fullPage: false });
  await mid.context.close();

  const wide = await newPage({ tag: 'vp1440', viewport: { width: 1440, height: 900 } });
  await wide.page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  await waitHydrated(wide.page);
await openDetails(wide.page);
  await waitSwapReady(wide.page);
  await sleep(400);
  check('1440×900 home: overflow 0px', (await overflowOf(wide.page)) <= 0, await overflowOf(wide.page));
  await wide.context.close();
}

await browser.close();
const unexpected = consoleErrors.filter((e) => !/^boundary:/.test(e) && !/QA boundary probe/.test(e));
check(`console / page errors 0 outside the deliberate Error Boundary probe (${unexpected.length} found)`, unexpected.length === 0, JSON.stringify(unexpected.slice(0, 8)));

const report = { base: BASE, live: !!LIVE, ranAt: new Date().toISOString(), total: checks.length, passed: checks.filter((c) => c.ok).length, failed: checks.filter((c) => !c.ok).length, receiptPngPath, consoleErrors, checks };
fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');
console.log(`\nE2E v17: ${report.passed}/${report.total} passed, ${report.failed} failed → ${path.relative(ROOT, REPORT)}`);
if (local) local.srv.close();
process.exitCode = report.failed ? 1 : 0;
