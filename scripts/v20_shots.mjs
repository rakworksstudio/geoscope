#!/usr/bin/env node
// GeoScope v20 — capture the committed evidence from the LIVE site into docs/screenshots/.
//   desktop 1440×900 : v20-desktop-home.png (first screen) · v20-desktop-simulator.png (after
//                      one-click engine swap + 2년 preset, compact result) · v20-desktop-calc-open.png
//                      (계산 문장 <details> opened) · v20-desktop-weekly.png · v20-desktop-proof.png
//                      v20-desktop-discoveries.png · v20-desktop-radar.png
//   mobile  390×844  : v20-mobile-home.png · v20-mobile-simulator.png · v20-mobile-weekly.png
//                      v20-mobile-proof.png · v20-mobile-swap.png
//   small   320×568  : v20-mobile320-home.png
//
// Usage: V20_URL=https://geoscope-21z.pages.dev node scripts/v20_shots.mjs   (= npm run shots:v20)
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
const SITE = (process.env.V20_URL || 'https://geoscope-21z.pages.dev').replace(/\/+$/, '');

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
  await page.waitForTimeout(300);
}
const lineCount = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return 0;
    const rects = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = w.nextNode())) {
      for (let i = 0; i < (n.nodeValue || '').length; i += 1) {
        const rg = document.createRange();
        rg.setStart(n, i);
        rg.setEnd(n, i + 1);
        const rs = [...rg.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
        if (!rs.length) continue;
        const hit = rects.find((b) => Math.min(rs[0].bottom, b.bottom) - Math.max(rs[0].top, b.top) > Math.min(rs[0].bottom - rs[0].top, b.bottom - b.top) * 0.35);
        if (hit) { hit.top = Math.min(hit.top, rs[0].top); hit.bottom = Math.max(hit.bottom, rs[0].bottom); }
        else rects.push({ top: rs[0].top, bottom: rs[0].bottom });
      }
    }
    return rects.length;
  }, sel);
const heroMetrics = (page) =>
  page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const r = (el) => (el ? { top: Math.round(el.top), bottom: Math.round(el.bottom), h: Math.round(el.height) } : null);
    const chips = [...document.querySelectorAll('[data-hero-gap] [data-engine-btn]')].map((el) => el.getBoundingClientRect());
    const svgD = document.querySelector('[data-gap-svg="desktop"]');
    const svgM = document.querySelector('[data-gap-svg="mobile"]');
    const wk = [...document.querySelectorAll('[data-weekly-slug]')].map((el) => Math.round(el.getBoundingClientRect().height));
    const txt = (s) => document.querySelector(s)?.textContent || '';
    return {
      vh: window.innerHeight,
      h1: r(g('#hero-title')),
      cta: r(g('[data-hero-cta]')),
      ctaNote: r(g('.hero-cta-note')),
      chart: r(g('[data-gap-chart]')),
      simulator: r(g('[data-gap-simulator]')),
      expiryCalc: r(g('[data-expiry-calc]')),
      expiryResult: r(g('[data-expiry-result]')),
      weekly: r(g('[data-weekly-diff]')),
      weeklyRows: wk,
      foot: r(g('.hero-v19-foot')),
      proof: r(g('[data-static-comparison]')),
      engineChips: chips.length,
      chipMinH: chips.length ? Math.min(...chips.map((c) => Math.round(c.height))) : null,
      chipFirstTop: chips.length ? Math.round(chips[0].top) : null,
      svgDesktop: svgD ? getComputedStyle(svgD).display : null,
      svgMobile: svgM ? getComputedStyle(svgM).display : null,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      genrankLinks: document.querySelectorAll('a[href^="https://www.genrank.com/"]').length,
      heroGenrank: document.querySelectorAll('[data-hero-genrank]').length,
      weeklyGenrank: document.querySelectorAll('[data-weekly-genrank]').length,
      badge: txt('[data-expiry-badge]'),
      resultMain: txt('[data-expiry-main]'),
      resultSub: txt('[data-expiry-sub]'),
      detailsOpenByDefault: document.querySelector('[data-expiry-more]')?.open ?? null,
    };
  });

async function interact(page) {
  // one-click engine swap → Naver AI Tab, then expiry preset 730일 (2년)
  await page.click('[data-engine-btn="Naver AI Tab"]');
  await page.waitForTimeout(150);
  await page.click('[data-age-preset="730"]');
  await page.waitForTimeout(150);
  return page.evaluate(() => ({
    selected: document.querySelector('[data-gap-simulator]')?.getAttribute('data-selected-engine'),
    pct: document.querySelector('[data-engine-oldpct]')?.textContent,
    facts: document.querySelector('[data-engine-facts]')?.textContent,
    badge: document.querySelector('[data-expiry-badge]')?.textContent,
    main: document.querySelector('[data-expiry-main]')?.textContent,
    sub: document.querySelector('[data-expiry-sub]')?.textContent,
    out: document.querySelector('[data-expiry-out]')?.textContent,
    outClass: document.querySelector('[data-expiry-out]')?.getAttribute('data-age-class'),
    genrank: document.querySelector('[data-hero-genrank]')?.getAttribute('href'),
  }));
}

// ───────────── desktop 1440×900 ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForFunction(() => document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview') === 'ready', null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(900);
  meta.desktop = await heroMetrics(page);
  meta.desktop.h1Lines = await lineCount(page, '#hero-title');
  meta.desktop.ctaNoteLines = await lineCount(page, '.hero-cta-note');
  meta.desktop.personaLines = await lineCount(page, '.hero-v19-foot .persona');
  meta.desktop.liveWeek = (await page.locator('[data-live-week]').textContent().catch(() => '')) || '';
  await save(page, 'v20-desktop-home.png', { overflow: await overflow(page), firstScreen: meta.desktop });

  await saveEl(page, '[data-weekly-diff]', 'v20-desktop-weekly.png', {});
  await saveEl(page, '[data-static-comparison]', 'v20-desktop-proof.png', {});

  meta.desktop.interaction = await interact(page);
  await scrollToSel(page, '[data-gap-simulator]', 90);
  await save(page, 'v20-desktop-simulator.png', { interaction: meta.desktop.interaction, overflow: await overflow(page) });

  await page.click('[data-expiry-more] summary');
  await page.waitForTimeout(150);
  await scrollToSel(page, '[data-gap-simulator]', 40);
  await save(page, 'v20-desktop-calc-open.png', { detailsOpen: true, overflow: await overflow(page) });

  await scrollToSel(page, '[data-discoveries]', 16);
  await save(page, 'v20-desktop-discoveries.png', { overflow: await overflow(page) });
  await scrollToSel(page, '[data-radar-section]', 16);
  await save(page, 'v20-desktop-radar.png', { overflow: await overflow(page) });
  await ctx.close();
}

// ───────────── mobile 390×844 (DPR 2) ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForTimeout(1200);
  meta.mobile = await heroMetrics(page);
  meta.mobile.h1Lines = await lineCount(page, '#hero-title');
  meta.mobile.figCapLines = await lineCount(page, '.gap-fig-k');
  await save(page, 'v20-mobile-home.png', { overflow: await overflow(page), firstScreen: meta.mobile });

  await saveEl(page, '[data-weekly-diff]', 'v20-mobile-weekly.png', {});
  await saveEl(page, '[data-static-comparison]', 'v20-mobile-proof.png', {});

  meta.mobile.interaction = await interact(page);
  await scrollToSel(page, '[data-gap-simulator]', 80);
  await save(page, 'v20-mobile-simulator.png', { interaction: meta.mobile.interaction, overflow: await overflow(page) });

  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.click('[data-hero-cta]');
  await page.waitForTimeout(900);
  await save(page, 'v20-mobile-swap.png', { overflow: await overflow(page) });
  await ctx.close();
}

// ───────────── small mobile 320×568 (DPR 2) ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForTimeout(1000);
  meta.mobile320 = await heroMetrics(page);
  meta.mobile320.h1Lines = await lineCount(page, '#hero-title');
  await save(page, 'v20-mobile320-home.png', { overflow: await overflow(page), firstScreen: meta.mobile320 });
  await ctx.close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'v20-shots.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('done', OUT);
