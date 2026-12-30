#!/usr/bin/env node
// GeoScope v16 — capture the committed responsive evidence from the LIVE site into docs/screenshots/.
//   desktop 1440×900 : v16-desktop-home.png · v16-desktop-swap.png · v16-desktop-watch.png
//   mobile  390×844  : v16-mobile-home.png · v16-mobile-swap.png · v16-mobile-watch.png · v16-mobile-state.png
//
// Usage: V16_URL=https://geoscope-21z.pages.dev node scripts/v16_shots.mjs   (= npm run shots:v16)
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
const OUT = path.join(ROOT, 'docs/screenshots');
fs.mkdirSync(OUT, { recursive: true });
const SITE = (process.env.V16_URL || 'https://geoscope-21z.pages.dev').replace(/\/+$/, '');
const Q1 = 'ecommerce-best-general-2';
const Q2 = process.env.V16_Q2 || 'food-beer-best-wheat-beer';

const meta = { site: SITE, capturedAt: new Date().toISOString(), shots: [] };
const browser = await chromium.launch();

async function ready(page) {
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.evaluate(() => document.fonts.ready).catch(() => {});
}
async function save(page, name, info = {}) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: false });
  meta.shots.push({ file: path.relative(ROOT, file), bytes: fs.statSync(file).size, ...info });
  console.log('shot', path.relative(ROOT, file), fs.statSync(file).size, JSON.stringify(info));
}
async function overflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
}
async function scrollToSel(page, sel, offset = 0) {
  await page.evaluate(
    ({ s, o }) => {
      const el = document.querySelector(s);
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - o, behavior: 'instant' });
    },
    { s: sel, o: offset },
  );
  await page.waitForTimeout(350);
}
async function runSwap(page, { question, compIncludes, myUrl }) {
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 30000 });
  const cur = await page.locator('#swap-q').inputValue();
  if (cur !== question) {
    const prevQ = await page.locator('.swap-qline').textContent().catch(() => '');
    await page.selectOption('#swap-q', question);
    // wait until the fetch for the NEW question finished (the question line actually changed)
    await page.waitForFunction((p) => {
      const s = document.querySelector('[data-swap-state]');
      const ql = document.querySelector('.swap-qline');
      return s?.getAttribute('data-swap-state') === 'ready' && ql && ql.textContent !== p;
    }, prevQ, { timeout: 30000 });
    await page.waitForTimeout(500);
  }
  const opts = await page.locator('#swap-comp option').allTextContents();
  const pick = opts.find((t) => (compIncludes || []).some((s) => t.includes(s))) || opts[0];
  const value = await page.locator('#swap-comp option').evaluateAll((els, needle) => (els.find((e) => e.textContent === needle) || els[0]).value, pick);
  await page.selectOption('#swap-comp', value);
  await page.fill('[data-swap-myurl]', myUrl);
  await page.click('[data-swap-run]');
  await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('[data-run-state]')?.getAttribute('data-run-state')), null, { timeout: 40000 });
  return page.getAttribute('[data-run-state]', 'data-run-state');
}

// ───────────── desktop 1440×900 ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready' && document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview') === 'ready', null, { timeout: 30000 });
  await page.waitForTimeout(700);
  meta.shots.push({ name: 'desktop-home', overflow: await overflow(page), liveWeek: (await page.locator('[data-live-week]').textContent().catch(() => '')) || '' });
  await save(page, 'v16-desktop-home.png', { overflow: await overflow(page) });

  // swap result with competitor-win reasons (real measurement: my old cited page vs the fresh top citation)
  const state = await runSwap(page, { question: Q1, compIncludes: ['blog.naver.com'], myUrl: process.env.V16_MYURL || 'https://www.clien.net/service/board/cm_iphonien/15429962' });
  await page.waitForTimeout(400);
  const verdict = await page.getAttribute('[data-swap-result]', 'data-verdict').catch(() => null);
  await scrollToSel(page, '[data-swap-result]', 70);
  await save(page, 'v16-desktop-swap.png', { state, verdict, overflow: await overflow(page) });
  await scrollToSel(page, '[data-patchkit]', 70);
  await save(page, 'v16-desktop-patch.png', { overflow: await overflow(page) });

  // watchlist: preset → snapshot → Monday report (live API + real HTTP)
  await page.evaluate(() => localStorage.removeItem('geoscope.watch.v16'));
  await page.reload({ waitUntil: 'domcontentloaded' });
  await ready(page);
  await scrollToSel(page, '#watch', 0);
  await page.click('[data-watch-preset]');
  await page.waitForSelector('[data-watch-item]');
  await page.click('[data-watch-snapshot]');
  await page.waitForFunction(() => !!document.querySelector('[data-watch-report]') || !!document.querySelector('[data-watch-error]'), null, { timeout: 120000 });
  await page.waitForTimeout(500);
  await scrollToSel(page, '[data-watch-report]', 70);
  await save(page, 'v16-desktop-watch.png', { report: (await page.locator('[data-report-text]').textContent().catch(() => '')).slice(0, 120), overflow: await overflow(page) });
  await ctx.close();
}

// Worker per-IP limit is 20 requests / 60 s: let the desktop phase's window expire first.
console.log('waiting 62s for the Worker rate-limit window before the mobile phase…');
await new Promise((r) => setTimeout(r, 62000));

// ───────────── mobile 390×844 (DPR 2) ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  const smallCount = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('button, input, select, a.btn, .chip, .tab, .patch-tab, .textbtn, .textlink, .footer-links a, summary')].filter((el) => {
        const bb = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01 && bb.width > 0 && bb.height > 0 && bb.height < 43.5;
      }).length,
    );
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 30000 });
  await page.waitForTimeout(700);
  const runBox = await page.evaluate(() => {
    const b = document.querySelector('[data-swap-run]').getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom) };
  });
  await save(page, 'v16-mobile-home.png', { overflow: await overflow(page), runBottom: runBox.bottom, touchUnder44: await smallCount() });

  // simulator: example run (competitor win can't be guaranteed, so drive a real comparison)
  const state = await runSwap(page, { question: Q1, compIncludes: ['blog.naver.com'], myUrl: process.env.V16_MYURL || 'https://www.clien.net/service/board/cm_iphonien/15429962' });
  await page.waitForTimeout(400);
  await scrollToSel(page, '[data-swap-result]', 56);
  await save(page, 'v16-mobile-swap.png', { state, verdict: await page.getAttribute('[data-swap-result]', 'data-verdict').catch(() => null), overflow: await overflow(page), touchUnder44: await smallCount() });
  await scrollToSel(page, '[data-patchkit]', 56);
  await save(page, 'v16-mobile-patch.png', { overflow: await overflow(page) });

  // watchlist diff on mobile — reuse the snapshot the desktop context stored? localStorage is per context,
  // so take a small snapshot here: preset + snapshot.
  await page.evaluate(() => localStorage.removeItem('geoscope.watch.v16'));
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await scrollToSel(page, '#watch', 0);
  await page.click('[data-watch-empty-preset]');
  await page.waitForSelector('[data-watch-item]');
  await page.click('[data-watch-snapshot]');
  await page.waitForFunction(() => !!document.querySelector('[data-watch-report]') || !!document.querySelector('[data-watch-error]'), null, { timeout: 120000 });
  await page.waitForTimeout(400);
  await scrollToSel(page, '[data-watch-list]', 56);
  await save(page, 'v16-mobile-watch.png', { overflow: await overflow(page), touchUnder44: await smallCount() });
  await ctx.close();
}

// ───────────── mobile error state (API down + snapshot down → error box with retry) ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.route('**/api/genrank/question*', (route) => route.fulfill({ status: 502, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: false, code: 'GENRANK_UPSTREAM', error: 'GenRank.com API v2에 연결하지 못했습니다.' }) }));
  await page.route('**/data/audit/questions-index.json', (route) => route.fulfill({ status: 503, body: 'unavailable' }));
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'error', null, { timeout: 30000 });
  await page.waitForTimeout(300);
  await scrollToSel(page, '[data-swap-error]', 80);
  await save(page, 'v16-mobile-state.png', { errorCode: await page.locator('[data-swap-error] .state-code').textContent().catch(() => ''), overflow: await overflow(page) });
  await ctx.close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'v16-shots.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('done', OUT);
