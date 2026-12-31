#!/usr/bin/env node
// GeoScope v18 — capture the committed evidence from the LIVE site into docs/screenshots/.
//   desktop 1440×900 : v18-desktop-home.png (first screen) · v18-desktop-proof.png (static comparison card)
//                      v18-desktop-discoveries.png (evidence rows + GenRank.com question links)
//                      v18-desktop-radar.png (radar rows + GenRank.com links) · v18-desktop-swap.png (live Swap Lab after CTA)
//   mobile  390×844  : v18-mobile-home.png (first screen) · v18-mobile-proof.png (stacked 5 signals)
//                      v18-mobile-radar.png · v18-mobile-swap.png
//
// Usage: V18_URL=https://geoscope-21z.pages.dev node scripts/v18_shots.mjs   (= npm run shots:v18)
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
const SITE = (process.env.V18_URL || 'https://geoscope-21z.pages.dev').replace(/\/+$/, '');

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
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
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
const firstScreenMetrics = (page) =>
  page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const rows = [...document.querySelectorAll('[data-demo-table] tbody tr')].map((r) => Math.round(r.getBoundingClientRect().bottom));
    const cta = g('[data-hero-cta]');
    const proof = g('[data-static-comparison]');
    const verdict = g('[data-demo-verdict-line]');
    const compUrl = g('[data-demo-comp-url]');
    return {
      vh: window.innerHeight,
      ctaBottom: cta ? Math.round(cta.bottom) : null,
      proofTop: proof ? Math.round(proof.top) : null,
      verdictBottom: verdict ? Math.round(verdict.bottom) : null,
      lastRowBottom: rows.length ? Math.max(...rows) : null,
      compUrlBottom: compUrl ? Math.round(compUrl.bottom) : null,
      demoVerdict: document.querySelector('[data-static-comparison]')?.getAttribute('data-demo-verdict') || null,
      genrankLinks: document.querySelectorAll('a[href^="https://www.genrank.com/"]').length,
      evidenceGenrank: document.querySelectorAll('[data-evidence-genrank]').length,
      radarGenrank: document.querySelectorAll('[data-radar-genrank]').length,
    };
  });

// ───────────── desktop 1440×900 ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForFunction(() => document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview') === 'ready', null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(900);
  meta.desktop = await firstScreenMetrics(page);
  meta.desktop.overflow = await overflow(page);
  meta.desktop.liveWeek = (await page.locator('[data-live-week]').textContent().catch(() => '')) || '';
  await save(page, 'v18-desktop-home.png', { overflow: await overflow(page), firstScreen: meta.desktop });

  await saveEl(page, '[data-static-comparison]', 'v18-desktop-proof.png', { overflow: await overflow(page) });
  await scrollToSel(page, '[data-discoveries]', 16);
  await save(page, 'v18-desktop-discoveries.png', { overflow: await overflow(page) });
  await scrollToSel(page, '[data-radar-section]', 16);
  await save(page, 'v18-desktop-radar.png', { overflow: await overflow(page) });

  // CTA → Swap Lab (real live run with the example pair)
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.click('[data-hero-cta]');
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 30000 }).catch(() => {});
  await page.waitForTimeout(600);
  meta.desktop.afterCta = await page.evaluate(() => {
    const b = document.querySelector('[data-swap-run]')?.getBoundingClientRect();
    return { runTop: b ? Math.round(b.top) : null, runBottom: b ? Math.round(b.bottom) : null, hash: location.hash, scrollY: Math.round(scrollY) };
  });
  const runBtn = page.locator('[data-swap-example]');
  if (await runBtn.count()) {
    await runBtn.click();
    await page.waitForFunction(() => ['done', 'error'].includes(document.querySelector('[data-run-state]')?.getAttribute('data-run-state')), null, { timeout: 40000 }).catch(() => {});
    await page.waitForTimeout(500);
    meta.desktop.swapState = await page.getAttribute('[data-run-state]', 'data-run-state').catch(() => null);
    await scrollToSel(page, '#swap', 16);
    await save(page, 'v18-desktop-swap.png', { overflow: await overflow(page) });
  }
  await ctx.close();
}

// ───────────── mobile 390×844 (DPR 2) ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForTimeout(1200);
  meta.mobile = await firstScreenMetrics(page);
  meta.mobile.overflow = await overflow(page);
  await save(page, 'v18-mobile-home.png', { overflow: await overflow(page), firstScreen: meta.mobile });

  await saveEl(page, '[data-static-comparison]', 'v18-mobile-proof.png', { overflow: await overflow(page) });
  await scrollToSel(page, '[data-radar-section]', 12);
  await save(page, 'v18-mobile-radar.png', { overflow: await overflow(page) });

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.click('[data-hero-cta]');
  await page.waitForTimeout(900);
  meta.mobile.afterCta = await page.evaluate(() => {
    const b = document.querySelector('[data-swap-run]')?.getBoundingClientRect();
    return { runTop: b ? Math.round(b.top) : null, runBottom: b ? Math.round(b.bottom) : null, scrollY: Math.round(scrollY) };
  });
  await save(page, 'v18-mobile-swap.png', { overflow: await overflow(page), afterCta: meta.mobile.afterCta });
  await ctx.close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'v18-shots.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('done', OUT);
