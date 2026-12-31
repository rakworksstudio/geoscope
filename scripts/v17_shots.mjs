#!/usr/bin/env node
// GeoScope v17 — capture the committed evidence from the LIVE site (real Worker) into docs/screenshots/.
//   desktop 1440×900 : v17-desktop-home.png · v17-desktop-palette.png · v17-desktop-swap.png
//                      v17-desktop-head-inspector.png · v17-desktop-receipt.png · v17-receipt.png (downloaded PNG)
//   mobile  390×844  : v17-mobile-home.png · v17-mobile-palette.png · v17-mobile-receipt.png
//
// Usage: V17_URL=https://geoscope-21z.pages.dev node scripts/v17_shots.mjs   (= npm run shots:v17)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/workspace/.cache/ms-playwright')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/workspace/.cache/ms-playwright';
if (!process.env.LD_LIBRARY_PATH && fs.existsSync('/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu')) process.env.LD_LIBRARY_PATH = '/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_MODULE || '/workspace/.cache/tools/pw/node_modules/playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'docs/screenshots');
fs.mkdirSync(OUT, { recursive: true });
const SITE = (process.env.V17_URL || 'https://geoscope-21z.pages.dev').replace(/\/+$/, '');
const Q2 = process.env.V17_Q2 || 'food-beer-best-wheat-beer';
const MY_URL = process.env.V17_MYURL || 'https://example.com/';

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
async function saveEl(page, selector, name, info = {}) {
  const file = path.join(OUT, name);
  await page.locator(selector).first().screenshot({ path: file });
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
async function openPalette(page) {
  await page.keyboard.press('Control+k');
  await page.waitForSelector('[data-palette="1"]', { timeout: 5000 });
  await page.waitForFunction(() => document.activeElement?.hasAttribute('data-palette-input'), null, { timeout: 3000 }).catch(() => {});
  await page.waitForFunction(() => document.querySelectorAll('[data-palette-item]').length > 0, null, { timeout: 8000 });
}

// ───────────── desktop 1440×900 ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready' && document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview') === 'ready', null, { timeout: 30000 });
  await page.waitForTimeout(900);
  meta.desktop = { overflow: await overflow(page), liveWeek: (await page.locator('[data-live-week]').textContent().catch(() => '')) || '' };
  await save(page, 'v17-desktop-home.png', { overflow: await overflow(page) });

  // ⌘K palette open + query
  await openPalette(page);
  await page.keyboard.type('중고거래');
  await page.waitForTimeout(400);
  await save(page, 'v17-desktop-palette.png', { items: await page.locator('[data-palette-item]').count(), query: await page.inputValue('[data-palette-input]') });
  await page.keyboard.press('Escape');

  // real Worker comparison
  const state = await runSwap(page, { question: Q2, compIncludes: ['joongang.co.kr'], myUrl: MY_URL });
  await page.waitForTimeout(500);
  const verdict = await page.getAttribute('[data-swap-result]', 'data-verdict').catch(() => null);
  await scrollToSel(page, '[data-swap-result]', 70);
  await save(page, 'v17-desktop-swap.png', { state, verdict, overflow: await overflow(page) });
  await scrollToSel(page, '[data-head-inspector]', 70);
  await saveEl(page, '[data-head-inspector]', 'v17-desktop-head-inspector.png', { overflow: await overflow(page) });
  await scrollToSel(page, '[data-receipt]', 70);
  await saveEl(page, '[data-receipt]', 'v17-desktop-receipt.png', { overflow: await overflow(page) });
  // download the receipt PNG itself
  const dlP = page.waitForEvent('download', { timeout: 20000 }).catch(() => null);
  await page.click('[data-receipt-download]');
  const dl = await dlP;
  if (dl) {
    const pngFile = path.join(OUT, 'v17-receipt.png');
    await dl.saveAs(pngFile);
    meta.shots.push({ file: path.relative(ROOT, pngFile), bytes: fs.statSync(pngFile).size, source: dl.suggestedFilename() });
    console.log('shot', path.relative(ROOT, pngFile), fs.statSync(pngFile).size, dl.suggestedFilename());
  }
  meta.desktop.receipt = await page.locator('[data-receipt-card]').innerText().catch(() => '');
  await ctx.close();
}

// ───────────── mobile 390×844 (DPR 2) ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, acceptDownloads: true });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 30000 });
  await page.waitForTimeout(900);
  await save(page, 'v17-mobile-home.png', { overflow: await overflow(page) });
  await page.click('[data-palette-open="1"]');
  await page.waitForSelector('[data-palette="1"]', { timeout: 5000 });
  await page.waitForTimeout(500);
  await save(page, 'v17-mobile-palette.png', { overflow: await overflow(page), focused: await page.evaluate(() => document.activeElement?.hasAttribute('data-palette-input')) });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  // same URLs as desktop → Worker 24h cache HIT (no fresh upstream fetch), still a real result
  const state = await runSwap(page, { question: Q2, compIncludes: ['joongang.co.kr'], myUrl: MY_URL });
  await page.waitForTimeout(500);
  await scrollToSel(page, '[data-receipt]', 56);
  await saveEl(page, '[data-receipt]', 'v17-mobile-receipt.png', { state, overflow: await overflow(page) });
  await ctx.close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'v17-shots.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('done', OUT);
