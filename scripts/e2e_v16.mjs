#!/usr/bin/env node
// GeoScope v16 — end-to-end QA (local dist or the live site) with Playwright.
//
//   node scripts/e2e_v16.mjs                                   # local dist (spins a tiny static server)
//   V16_URL=https://geoscope-21z.pages.dev/ node scripts/e2e_v16.mjs   # live + real Worker calls
//
// Covers: SSR HTML/meta (285 routes sampled + sitemap), hydration, live GenRank.com API v2 overview and
// question load, Citation Swap Lab run (5 signals · patch kit 4 tabs · copy · .md/.json download),
// API error → snapshot fallback → error box + retry, 2s+ slow notice, empty states, watchlist snapshot →
// diff → Monday report → localStorage → share link, question live check, opportunities filter/copy brief,
// brand/category/questions pages, 404, mobile 390×844 overflow 0 · touch targets ≥44px · console errors 0.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/workspace/.cache/ms-playwright')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/workspace/.cache/ms-playwright';
if (!process.env.LD_LIBRARY_PATH && fs.existsSync('/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu')) process.env.LD_LIBRARY_PATH = '/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu';
const require = createRequire(import.meta.url);
const pwPath = process.env.PW_MODULE || '/workspace/.cache/tools/pw/node_modules/playwright';
const { chromium } = require(pwPath);

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'raw/v16-shots');
fs.mkdirSync(OUT, { recursive: true });
const LIVE = (process.env.V16_URL || '').replace(/\/+$/, '');
const REPORT = process.env.V16_REPORT || path.join(ROOT, LIVE ? 'raw/e2e-v16-live-report.json' : 'raw/e2e-v16-local-report.json');

const openDetails = (p) => p.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; }));
const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 400) });
  if (!ok) console.log(`  ✗ ${name}${detail ? ` — ${String(detail).slice(0, 240)}` : ''}`);
}

// ---------- static server for local dist ----------
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };
function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      let p = decodeURIComponent(u.pathname);
      let file = null;
      if (p.endsWith('/')) file = path.join(DIST, p, 'index.html');
      else file = path.join(DIST, p);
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
console.log(`E2E target: ${BASE}`);

const browser = await chromium.launch();
const consoleErrors = [];
// Failed-resource console lines that this suite provokes on purpose (intercepted 502/500, 404 route, 404 doc).
const EXPECTED_CONSOLE = [/\/api\/genrank\/question/, /\/data\/audit\/questions-index\.json/, /definitely-not-a-page/, /this-route-does-not-exist/];
function watchPage(page, tag) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = (m.location && m.location().url) || '';
    if (EXPECTED_CONSOLE.some((re) => re.test(loc)) || EXPECTED_CONSOLE.some((re) => re.test(m.text()))) return;
    consoleErrors.push(`${tag}: console: ${m.text().slice(0, 200)} @${loc.slice(0, 120)}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`${tag}: pageerror: ${String(e).slice(0, 240)}`));
}
async function waitHydrated(page) {
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
}
async function overflowOf(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}
async function smallTargets(page) {
  return page.evaluate(() =>
    [...document.querySelectorAll('button, input, select, a.btn, .chip, .tab, .patch-tab, .textbtn, .textlink, .footer-links a, summary')].filter((el) => {
      const bb = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01 && bb.width > 0 && bb.height > 0 && bb.height < 43.5;
    }).length,
  );
}
async function txt(page, sel) {
  return (await page.locator(sel).first().textContent().catch(() => '')) || '';
}

// ───────────────────────── 1) SSR HTML via plain HTTP ─────────────────────────
console.log('\n1) SSR HTML / meta / sitemap');
{
  const get = async (p) => {
    const res = await fetch(`${BASE}${p}`);
    return { status: res.status, html: await res.text() };
  };
  const home = await get('/');
  const homeTitle = (/<title>([^<]+)<\/title>/.exec(home.html) || [])[1] || '';
  check('SSR / : 200', home.status === 200);
  check('SSR / : title has the v21 freshness-stamp message', /<title>[^<]*몇 년 전 정보일까요\?[^<]*스티커[^<]*<\/title>/.test(home.html));
  check('SSR / : meta description + og:image + canonical', /<meta name="description" content="[^"]{60,}"/.test(home.html) && /property="og:image" content="https:\/\/geoscope-21z\.pages\.dev\/og\/og-default\.png"/.test(home.html) && /rel="canonical" href="https:\/\/geoscope-21z\.pages\.dev\/"/.test(home.html));
  check('SSR / : swap lab controls + 166 question options rendered without JS', home.html.includes('data-swap-question="1"') && (home.html.match(/<option value="[a-z0-9-]+">/g) || []).length >= 166);
  check('SSR / : 3 discoveries + watchlist + radar in first HTML', (home.html.match(/data-discovery="/g) || []).length === 3 && home.html.includes('data-watch="1"') && home.html.includes('data-radar-section="1"'));
  check('SSR / : 출처: GenRank.com + GenRank question link', home.html.includes('출처: GenRank.com') && home.html.includes('https://www.genrank.com/ko-kr/q/ecommerce-best-general-2'));

  const routes = [
    ['/opportunities/', '빈자리 레이더', 'data-radar-list'],
    ['/brands/', '브랜드', 'data-brand-table'],
    ['/b/blog.naver.com/', 'blog.naver.com', 'data-brand-urls'],
    ['/categories/', '카테고리', 'data-cat-table'],
    ['/c/products-food-beer/', '맥주', 'data-cat-questions'],
    ['/questions/', '질문', 'data-qs-list'],
    ['/q/food-beer-best-wheat-beer/', '밀맥주', 'data-question-records'],
  ];
  const titles = new Set([homeTitle]);
  for (const [p, needle, marker] of routes) {
    const r = await get(p);
    const t = (/<title>([^<]+)<\/title>/.exec(r.html) || [])[1] || '';
    titles.add(t);
    check(`SSR ${p}: 200 · own title · marker · og:image · canonical`, r.status === 200 && t.includes(needle) && r.html.includes(marker) && /property="og:image"/.test(r.html) && r.html.includes(`rel="canonical" href="https://geoscope-21z.pages.dev${p}"`), `${r.status} / ${t}`);
  }
  check('SSR route titles are all distinct', titles.size === routes.length + 1, [...titles].join(' | '));
  const nf = await get('/this-route-does-not-exist/');
  check('SSR unknown path → HTTP 404 with 404 page', nf.status === 404 && nf.html.includes('data-notfound="1"'), String(nf.status));
  const sm = await get('/sitemap.xml');
  check('SSR sitemap.xml has 285 URLs', (sm.html.match(/<loc>/g) || []).length === 285, (sm.html.match(/<loc>/g) || []).length);
}

// ───────────────────────── 2) Desktop 1440×900 ─────────────────────────
console.log('\n2) Desktop home · live overview · swap lab');
const desk = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'], acceptDownloads: true });
const page = await desk.newPage();
watchPage(page, 'desktop');
await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitHydrated(page);
await openDetails(page);
// live overview
await page.waitForFunction(() => ['ready', 'error'].includes(document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview')), null, { timeout: 20000 });
check('live overview ready (GenRank.com API v2 /runs)', (await page.getAttribute('[data-live-overview]', 'data-live-overview')) === 'ready');
const liveWeek = (await txt(page, '[data-live-week]')).trim();
check('live overview shows a measurement week', /^\d{4}-\d{2}-\d{2}$/.test(liveWeek), liveWeek);
check('live overview shows questions completed + methodology', /질문 [\d,]+\/[\d,]+ 측정 완료/.test(await txt(page, '[data-live-overview]')) && /방법론 v/.test(await txt(page, '[data-live-overview]')));
// swap question live load
await page.waitForFunction(() => ['ready', 'error'].includes(document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state')), null, { timeout: 25000 });
check('swap lab loads the preset question live (GenRank.com API v2 /questions/{slug}/results)', (await page.getAttribute('[data-swap-state]', 'data-swap-state')) === 'ready' && (await page.getAttribute('[data-swap-question-meta]', 'data-source')) === 'live');
check('swap lab shows the live question text', (await txt(page, '.swap-qline')).includes('중고거래 앱'), await txt(page, '.swap-qline'));
check('swap lab competitor select lists cited domains', (await page.locator('#swap-comp option').count()) >= 5);
check('swap lab meta shows week + GenRank.com question link', (await txt(page, '[data-swap-question-meta]')).includes('측정 주') && (await page.locator('[data-swap-question-meta] a[href="https://www.genrank.com/ko-kr/q/ecommerce-best-general-2"]').count()) === 1);
check('desktop home overflow 0px', (await overflowOf(page)) === 0, await overflowOf(page));
// v19: the first viewport shows the hero SVG chart + one-click engine simulator + weekly diff,
// with the CTA “내 URL 비교하기” → #swap; the v18 pre-computed comparison starts right below it
// in the same static HTML (no click). The interactive run button is reached by that CTA.
const heroBox = await page.evaluate(() => {
  const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
  const rows = [...document.querySelectorAll('[data-demo-table] tbody tr')].map((r) => r.getBoundingClientRect().bottom);
  const card = g('[data-stamp-card]');
  const flow = g('[data-stamp-flow]');
  const proof = g('[data-static-comparison]');
  const chart = g('[data-gap-chart]');
  const sim = g('[data-gap-simulator]');
  return { cardBottom: card ? Math.round(card.bottom) : -1, flowBottom: flow ? Math.round(flow.bottom) : -1, proofTop: proof ? Math.round(proof.top) : -1, chartBottom: chart ? Math.round(chart.bottom) : -1, simBottom: sim ? Math.round(sim.bottom) : -1, lastRowBottom: rows.length ? Math.round(Math.max(...rows)) : -1, rows: rows.length };
});
check('v21 desktop 1440×900: first viewport shows the freshness stamp + 3-step flow; opened details holds the v19 chart + simulator + v18 comparison (5 rows)', heroBox.cardBottom > 0 && heroBox.cardBottom <= 900 && heroBox.flowBottom > 0 && heroBox.flowBottom <= 900 && heroBox.chartBottom > 0 && heroBox.simBottom > 0 && heroBox.proofTop > 0 && heroBox.rows === 5, JSON.stringify(heroBox));
await page.click('[data-hero-cta]');
await page.waitForTimeout(500);
const swapAfterCta = await page.evaluate(() => {
  const b = document.querySelector('[data-swap-run]').getBoundingClientRect();
  return { top: Math.round(b.top), bottom: Math.round(b.bottom), hash: location.hash };
});
check('v18 desktop: clicking “내 URL 비교하기” lands on the Swap Lab run button', swapAfterCta.top >= 0 && swapAfterCta.bottom <= 900 && swapAfterCta.hash === '#swap', JSON.stringify(swapAfterCta));
await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));

console.log('\n3) Citation Swap Lab run · 5 signals · patch kit · copy · download');
await page.click('[data-swap-example]');
await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('[data-run-state]')?.getAttribute('data-run-state')), null, { timeout: 40000 });
check('example run finishes (done)', (await page.getAttribute('[data-run-state]', 'data-run-state')) === 'done', await txt(page, '[data-run-error]'));
check('comparison table has 5 measured signals', (await page.locator('[data-cmp-table] tbody tr').count()) === 5);
check('every signal row names a winner', (await page.locator('[data-cmp-table] tbody tr .win').count()) === 5);
check('verdict line is rendered', (await txt(page, '.verdict-line')).length > 20, await txt(page, '.verdict-line'));
const tabs = ['llms', 'jsonld', 'meta', 'lead'];
let patchOk = true;
const patchTexts = {};
for (const t of tabs) {
  await page.click(`[data-patch-tab="${t}"]`);
  patchTexts[t] = (await txt(page, `[data-patch-code="${t}"]`)).trim();
  if (patchTexts[t].length < 40) patchOk = false;
}
check('patch kit: 4 paste-ready artifacts (llms.txt · JSON-LD · meta · lead paragraph)', patchOk && patchTexts.llms.startsWith('# ') && patchTexts.jsonld.includes('"@context": "https://schema.org"') && patchTexts.jsonld.includes('"dateModified"') && patchTexts.meta.includes('article:modified_time') && patchTexts.lead.includes('마지막 수정:'));
await page.click('[data-testid="patch-copy-all"]');
await page.waitForFunction(() => document.querySelector('[data-testid="patch-copy-all"]')?.getAttribute('data-copy-state') === 'copied', null, { timeout: 8000 }).catch(() => {});
const clip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('“전체 패치 복사” puts the full Markdown patch kit on the clipboard', clip.includes('# 인용 교체 패치 키트') && clip.includes('## 1. llms.txt') && clip.includes('## 4. 수정 리드 문단') && clip.includes('측정 주'), clip.slice(0, 80));
const dlMd = page.waitForEvent('download', { timeout: 10000 }).catch(() => null);
await page.click('[data-download="md"]');
const d1 = await dlMd;
check('“ .md 다운로드” downloads geoscope-patch-*.md', !!d1 && /^geoscope-patch-.*\.md$/.test(d1.suggestedFilename()), d1 && d1.suggestedFilename());
const dlJson = page.waitForEvent('download', { timeout: 10000 }).catch(() => null);
await page.click('[data-download="json"]');
const d2 = await dlJson;
check('“ .json 다운로드” downloads geoscope-patch-*.json', !!d2 && /^geoscope-patch-.*\.json$/.test(d2.suggestedFilename()), d2 && d2.suggestedFilename());
if (d2) {
  const p = await d2.path();
  const j = JSON.parse(fs.readFileSync(p, 'utf8'));
  check('downloaded .json holds patch + comparison (5) + verdict', !!j.patch && j.patch.jsonLd['@type'] === 'Article' && j.comparison.length === 5 && typeof j.verdict.tone === 'string');
}
await page.locator('[data-swap-result]').screenshot({ path: path.join(OUT, 'desktop-swap-result.png') }).catch(() => {});
// switching the question reloads that question's live citations + competitor domains
{
  const prevQ = await page.locator('.swap-qline').textContent();
  await page.selectOption('#swap-q', 'food-beer-best-wheat-beer');
  await page.waitForFunction((p) => {
    const s = document.querySelector('[data-swap-state]');
    const ql = document.querySelector('.swap-qline');
    return s?.getAttribute('data-swap-state') === 'ready' && ql && ql.textContent !== p && ql.textContent.includes('밀맥주');
  }, prevQ, { timeout: 30000 });
  check('choosing another question reloads its live answer + domains', (await page.locator('[data-swap-question-meta] a[href="https://www.genrank.com/ko-kr/q/food-beer-best-wheat-beer"]').count()) === 1 && (await page.locator('#swap-comp option').count()) >= 5);
  await page.selectOption('#swap-q', 'ecommerce-best-general-2');
  await page.waitForFunction(() => document.querySelector('.swap-qline')?.textContent.includes('중고거래'), null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 30000 });
  await page.waitForTimeout(200);
}
// invalid my-url → inline run error state (no network)
await page.fill('[data-swap-myurl]', 'not a url');
await page.click('[data-swap-run]');
await page.waitForFunction(() => document.querySelector('[data-run-state]')?.getAttribute('data-run-state') === 'error', null, { timeout: 8000 });
check('empty/invalid my URL → run error box with retry button', (await txt(page, '[data-run-error]')).includes('내 페이지 URL을 입력하세요') && (await page.locator('[data-run-retry]').count()) === 1);

console.log('\n4) Question page: live API v2 citation check + snapshot table + rescue band');
await page.goto(`${BASE}/q/food-beer-best-wheat-beer/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitHydrated(page);
await openDetails(page);
await page.waitForFunction(() => ['ready', 'error'].includes(document.querySelector('[data-question-live]')?.getAttribute('data-question-live')), null, { timeout: 25000 });
check('question live panel loads from GenRank.com API v2', (await page.getAttribute('[data-question-live]', 'data-question-live')) === 'ready', await txt(page, '[data-qlive-error]'));
await page.waitForFunction(() => document.querySelectorAll('[data-qlive-row] .cell-src').length > 0 && [...document.querySelectorAll('[data-qlive-row] .cell-src')].filter((el) => ['실시간 HTTP', '실패'].includes(el.textContent.trim())).length >= 7, null, { timeout: 60000 }).catch(() => {});
const liveChecked = await page.evaluate(() => [...document.querySelectorAll('[data-qlive-row] .cell-src')].filter((el) => ['실시간 HTTP', '실패'].includes(el.textContent.trim())).length);
check('live check ran real HTTP on the first batch (7 citations)', liveChecked >= 7, String(liveChecked));
check('live rows show HTTP code + freshness badge + 주간 측정 주', (await page.locator('[data-qlive-table] tbody tr').count()) >= 10 && /최신 \d+ · 주의 \d+ · 오래됨 \d+/.test(await txt(page, '[data-qlive-tally]')));
check('live panel has GenRank.com question link + week', (await page.locator('[data-qlive-meta] a[href="https://www.genrank.com/ko-kr/q/food-beer-best-wheat-beer"]').count()) === 1 && (await txt(page, '[data-qlive-meta]')).includes('측정 주'));
check('rescue band renders gap + difficulty + lifespan curve + evidence', (await page.locator('[data-question-radar]').count()) === 1 && (await page.locator('[data-lifespan-bucket]').count()) === 5 && parseInt(await page.getAttribute('[data-question-radar]', 'data-radar-gap'), 10) > 0);
check('snapshot table lists every measured citation URL', (await page.locator('[data-question-records] tbody tr').count()) >= 10);
check('AI 6곳 table has 6 rows', (await page.locator('[data-models-table] tbody tr').count()) === 6);
check('“남은 N건 계속 검진” button appears for the rest', (await page.locator('[data-qlive-more]').count()) === 1);
check('question page overflow 0px', (await overflowOf(page)) === 0);

console.log('\n5) Watchlist snapshot → diff → Monday report → localStorage → share link');
await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitHydrated(page);
await openDetails(page);
await page.evaluate(() => localStorage.removeItem('geoscope.watch.v16'));
await page.reload({ waitUntil: 'domcontentloaded' });
await waitHydrated(page);
await openDetails(page);
await page.waitForSelector('[data-watch-empty="1"]');
check('empty watchlist shows the empty state with preset + swap link', (await page.locator('[data-watch-empty-preset]').count()) === 1 && (await txt(page, '[data-watch-empty]')).includes('워치리스트 0개'));
await page.click('[data-watch-empty-preset]');
await page.waitForSelector('[data-watch-list] [data-watch-item]');
check('preset adds 3 watch items (2 questions + 1 brand)', (await page.locator('[data-watch-item]').count()) === 3);
await page.click('[data-watch-snapshot]');
await page.waitForFunction(() => !!document.querySelector('[data-watch-report]') || !!document.querySelector('[data-watch-error]'), null, { timeout: 120000 });
check('snapshot finishes without rate-limit error', (await page.locator('[data-watch-error]').count()) === 0, await txt(page, '[data-watch-error]'));
const reportText = await txt(page, '[data-report-text]');
check('Monday report: header + week + items + checklist + source', reportText.includes('GeoScope 주간 인용 보고') && reportText.includes('측정 주') && reportText.includes('중고거래 앱 뭐가 좋아?') && reportText.includes('이번 주 할 일:') && reportText.includes('GenRank.com API v2'));
check('revisit checklist rendered', (await page.locator('[data-checklist] li').count()) >= 3);
await page.click('[data-testid="watch-report-copy"]');
await page.waitForFunction(() => document.querySelector('[data-testid="watch-report-copy"]')?.getAttribute('data-copy-state') === 'copied', null, { timeout: 8000 }).catch(() => {});
const reportClip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('“요약 복사 (Slack/Notion)” puts the report on the clipboard', reportClip.includes('GeoScope 주간 인용 보고') && reportClip === reportText, reportClip.slice(0, 60));
const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('geoscope.watch.v16') || '{}'));
check('snapshots persisted to localStorage (3 items, citations stored)', stored.items?.length === 3 && Object.values(stored.snapshots || {}).every((h) => h.length === 1) && Object.keys(stored.snapshots['q:ecommerce-best-general-2'][0].citations).length >= 3);
check('each item shows its last snapshot timestamp + citation count', /마지막 스냅샷 \d{4}\.\d{2}\.\d{2}/.test(await txt(page, '[data-watch-list]')) && (await txt(page, '[data-watch-list]')).includes('인용 4건 검진'), await txt(page, '[data-watch-list]'));
await page.click('[data-testid="watch-share"]');
await page.waitForFunction(() => document.querySelector('[data-testid="watch-share"]')?.getAttribute('data-copy-state') === 'copied', null, { timeout: 8000 }).catch(() => {});
const shareClip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('share link is a permalink with ?watch=q:…,b:…', /\/\?watch=q:ecommerce-best-general-2%2Cq:.+%2Cb:blog\.naver\.com#watch$|\/\?watch=q:ecommerce-best-general-2,q:/.test(shareClip) && shareClip.includes('b:blog.naver.com'), shareClip);
await page.reload({ waitUntil: 'domcontentloaded' });
await waitHydrated(page);
await openDetails(page);
await page.waitForSelector('[data-watch-item]');
check('items survive reload (localStorage)', (await page.locator('[data-watch-item]').count()) === 3 && (await txt(page, '[data-watch-list]')).includes('마지막 스냅샷'));
// second snapshot → diff engine compares against the stored snapshot (“변화 없음”)
// Keep the second run to the brand item only (1 HTTP check) so the Worker's 20 req/60s per-IP limit is respected.
await page.click('[data-watch-remove="q:ecommerce-best-general-2"]');
await page.click('[data-watch-remove="q:food-beer-best-wheat-beer"]');
await page.waitForFunction(() => document.querySelectorAll('[data-watch-item]').length === 1);
await page.click('[data-watch-snapshot]');
await page.waitForFunction(() => !!document.querySelector('[data-watch-report]') || !!document.querySelector('[data-watch-error]'), null, { timeout: 60000 });
const badges2 = await page.evaluate(() => [...document.querySelectorAll('[data-watch-item] .watch-diff-badge')].map((el) => el.textContent.trim()));
check('second snapshot diffs against the stored one (변화 없음)', badges2.length === 1 && /변화 없음|변화 \d+건/.test(badges2[0]), badges2.join(' | '));
check('removing items drops them from localStorage', await page.evaluate(() => JSON.parse(localStorage.getItem('geoscope.watch.v16')).items.length === 1));

console.log('\n6) Opportunities · brand · category · questions pages · 404');
await page.goto(`${BASE}/opportunities/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitHydrated(page);
await openDetails(page);
check('opportunities: 166 ranked rows', (await page.locator('[data-radar-list] .radar-row').count()) === 166);
await page.click('[data-opp-diff="easy"]');
check('opportunities: easy filter → 80 questions', (await txt(page, '[data-opp-count]')).includes('80개 질문'), await txt(page, '[data-opp-count]'));
await page.click('[data-opp-diff="all"]');
await page.fill('[data-opp-search]', 'zzzz-no-such-question');
await page.waitForSelector('[data-opp-empty="1"]');
check('opportunities: search with 0 results → empty state + reset button', (await page.locator('[data-opp-reset]').count()) === 1 && (await txt(page, '[data-opp-empty]')).includes('0개'));
await page.click('[data-opp-reset]');
await page.fill('[data-opp-search]', '중고거래');
await page.waitForFunction(() => document.querySelectorAll('[data-radar-list] .radar-row').length >= 1 && document.querySelectorAll('[data-radar-list] .radar-row').length < 50);
check('opportunities: search “중고거래” narrows the list', (await page.locator('[data-radar-list] .radar-row').count()) >= 1);
await page.click('[data-testid^="radar-brief-"]');
await page.waitForFunction(() => document.querySelector('[data-testid^="radar-brief-"]')?.getAttribute('data-copy-state') === 'copied', null, { timeout: 8000 }).catch(() => {});
const briefClip = await page.evaluate(() => navigator.clipboard.readText().catch(() => ''));
check('rescue brief copy → clipboard has 탈환 브리프 + GenRank question URL', briefClip.includes('[인용 유통기한 · 탈환 브리프]') && briefClip.includes('https://www.genrank.com/ko-kr/q/'));
check('opportunities overflow 0px', (await overflowOf(page)) === 0);

await page.goto(`${BASE}/b/blog.naver.com/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitHydrated(page);
await openDetails(page);
check('brand page: h1 + stats + urls + questions', (await txt(page, 'h1')).trim() === 'blog.naver.com' && (await page.locator('[data-brand-urls] tbody tr').count()) >= 5 && (await page.locator('[data-brand-questions] li').count()) >= 5);
check('brand page: GenRank.com question links on rows', (await page.locator('[data-brand-questions] a[href^="https://www.genrank.com/ko-kr/q/"]').count()) >= 5);
check('brand page overflow 0px', (await overflowOf(page)) === 0);
await page.goto(`${BASE}/brands/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitHydrated(page);
await openDetails(page);
check('brands index: 72 rows with links', (await page.locator('[data-brand-table] tbody tr').count()) === 72 && (await page.locator('[data-brand-table] a[href^="/b/"]').count()) === 72);

await page.goto(`${BASE}/categories/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitHydrated(page);
await openDetails(page);
check('categories index: 42 rows', (await page.locator('[data-cat-table] tbody tr').count()) === 42);
await page.goto(`${BASE}/q/food-beer-best-wheat-beer/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitHydrated(page);
await openDetails(page);
await page.goto(`${BASE}/questions/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitHydrated(page);
await openDetails(page);
await page.fill('[data-qs-search]', '밀맥주');
check('questions index: search filters to the beer question', (await page.locator('[data-qs-list] li').count()) >= 1 && (await page.locator('[data-qs-list]').innerText()).includes('밀맥주'));
await page.fill('[data-qs-search]', 'zzzz-no-such');
await page.waitForSelector('[data-qs-empty="1"]');
check('questions index: 0 results → empty state + suggestions', (await page.locator('[data-qs-empty] .state-actions a').count()) === 3);
await page.goto(`${BASE}/definitely-not-a-page/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
await waitHydrated(page);
await openDetails(page);
check('client 404 route renders NotFound page', (await page.locator('[data-notfound="1"]').count()) === 1);

// ───────────────────────── 7) error / slow / fallback states (network intercepted) ─────────────────────────
console.log('\n7) API error → snapshot fallback, hard error + retry, 2s+ slow notice');
{
  // (a) question API 502 → snapshot fallback keeps the tool working
  const ctxA = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pa = await ctxA.newPage();
  watchPage(pa, 'fallback');
  await pa.route('**/api/genrank/question*', (route) => route.fulfill({ status: 502, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: false, code: 'GENRANK_UPSTREAM', error: 'GenRank.com API v2에 연결하지 못했습니다.' }) }));
  await pa.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await waitHydrated(pa);
await openDetails(pa);
  await pa.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 25000 });
  check('API 502 → swap lab falls back to the measured snapshot', (await pa.getAttribute('[data-swap-question-meta]', 'data-source')) === 'snapshot' && (await txt(pa, '[data-swap-fallback]')).includes('실측 스냅샷'));
  check('fallback still lists competitor domains from the snapshot', (await pa.locator('#swap-comp option').count()) >= 5);
  await ctxA.close();
}
{
  // (b) question API down AND snapshot files down → hard error box + retry button
  const ctxB = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pb = await ctxB.newPage();
  watchPage(pb, 'hard-error');
  await pb.route('**/api/genrank/question*', (route) => route.fulfill({ status: 502, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: false, code: 'GENRANK_UPSTREAM', error: 'x' }) }));
  await pb.route('**/data/audit/questions-index.json', (route) => route.fulfill({ status: 500, body: 'err' }));
  await pb.goto(`${BASE}/?q=food-beer-best-wheat-beer`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await waitHydrated(pb);
await openDetails(pb);
  await pb.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'error', null, { timeout: 25000 });
  check('API + snapshot both failing → error box with code, message and retry button', (await txt(pb, '[data-swap-error]')).includes('GenRank.com API v2 연결 실패') && (await pb.locator('[data-swap-retry]').count()) === 1);
  await ctxB.close();
}
{
  // (c) slow response (2.8s) → slow notice while loading, then ready
  const ctxC = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const pc = await ctxC.newPage();
  watchPage(pc, 'slow');
  await pc.route('**/api/genrank/question*', async (route) => {
    await sleep(2800);
    await route.continue();
  });
  await pc.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await waitHydrated(pc);
await openDetails(pc);
  let sawSlow = false;
  for (let i = 0; i < 24 && !sawSlow; i += 1) {
    const label = await txt(pc, '[data-swap-state]');
    if (label.includes('평소보다 느립니다')) sawSlow = true;
    else await sleep(120);
  }
  check('2s+ slow response shows the “평소보다 느립니다” notice with skeleton', sawSlow);
  await pc.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 25000 });
  check('slow response still resolves to ready', (await pc.getAttribute('[data-swap-question-meta]', 'data-source')) === 'live');
  await ctxC.close();
}

// ───────────────────────── 8) Mobile 390×844 ─────────────────────────
console.log('\n8) Mobile 390×844: overflow 0 · touch ≥44px · first-screen swap');
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const mp = await ctx.newPage();
  watchPage(mp, 'mobile');
  await mp.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await waitHydrated(mp);
  await openDetails(mp);
  await mp.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 25000 });
  await mp.waitForTimeout(400);
  const m1 = await mp.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const b = g('[data-hero-cta]');
    const proof = g('[data-static-comparison]');
    const cu = g('[data-demo-comp-url]');
    const seal = g('[data-stamp-seal]');
    const flow = g('[data-stamp-flow]');
    return { overflow: document.documentElement.scrollWidth - window.innerWidth, ctaBottom: b ? Math.round(b.bottom) : -1, sealBottom: seal ? Math.round(seal.bottom) : -1, flowTop: flow ? Math.round(flow.top) : -1, proofTop: proof ? Math.round(proof.top) : -1, compUrlBottom: cu ? Math.round(cu.bottom) : -1 };
  });
  check('mobile 390×844 home overflow 0px', m1.overflow === 0, JSON.stringify(m1));
  check('v21 mobile 390×844: first viewport holds the stamp verdict seal; the 3-step flow and v18 comparison + citation URL follow in static HTML', m1.sealBottom > 0 && m1.sealBottom <= 844 && m1.flowTop > 844 && m1.proofTop > m1.flowTop && m1.compUrlBottom > m1.proofTop, JSON.stringify(m1));
  await mp.click('[data-hero-cta]');
  await mp.waitForTimeout(900);
  const mAfter = await mp.evaluate(() => {
    const b = document.querySelector('[data-swap-run]').getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom) };
  });
  check('v18 mobile: tapping “내 URL 비교하기” brings the Swap Lab run button into the viewport', mAfter.top >= 0 && mAfter.bottom <= 844, JSON.stringify(mAfter));
  await mp.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await mp.waitForTimeout(300);
  check('mobile home touch targets ≥44px (0 violations)', (await smallTargets(mp)) === 0, await smallTargets(mp));
  await mp.screenshot({ path: path.join(OUT, 'mobile-home-viewport.png') });

  // scroll states: discoveries → watch → radar
  for (const sel of ['[data-discovery="model-age-gap"]', '[data-watch-title]', '[data-radar-list]']) {
    await mp.locator(sel).first().scrollIntoViewIfNeeded().catch(() => {});
  }
  check('mobile home overflow 0px after scrolling all sections', (await overflowOf(mp)) === 0);
  await mp.screenshot({ path: path.join(OUT, 'mobile-home-full.png'), fullPage: true });

  await mp.goto(`${BASE}/opportunities/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await waitHydrated(mp);
await openDetails(mp);
  check('mobile /opportunities/ overflow 0px + rows', (await overflowOf(mp)) === 0 && (await mp.locator('[data-radar-list] .radar-row').count()) === 166);
  check('mobile /opportunities/ touch targets ≥44px', (await smallTargets(mp)) === 0, await smallTargets(mp));
  await mp.goto(`${BASE}/q/food-beer-best-wheat-beer/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await waitHydrated(mp);
await openDetails(mp);
  await mp.waitForTimeout(1200);
  check('mobile question page overflow 0px (incl. wide tables as scroll containers)', (await overflowOf(mp)) === 0, await overflowOf(mp));
  check('mobile question page touch targets ≥44px', (await smallTargets(mp)) === 0, await smallTargets(mp));
  await mp.screenshot({ path: path.join(OUT, 'mobile-question-viewport.png') });
  await mp.goto(`${BASE}/b/blog.naver.com/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await waitHydrated(mp);
await openDetails(mp);
  check('mobile brand page overflow 0px', (await overflowOf(mp)) === 0, await overflowOf(mp));
  await ctx.close();
}

check('console / page errors across all pages = 0', consoleErrors.length === 0, consoleErrors.slice(0, 5).join(' || '));

await browser.close();
if (local) local.srv.close();

const passed = checks.filter((c) => c.ok).length;
const failed = checks.length - passed;
const report = { base: BASE, live: !!LIVE, ranAt: new Date().toISOString(), total: checks.length, passed, failed, consoleErrors, checks };
fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');
console.log(`\nE2E v16 (${LIVE ? 'live' : 'local'}): ${passed}/${checks.length} passed, ${failed} failed. Report: ${path.relative(ROOT, REPORT)}`);
if (failed > 0) process.exit(1);
