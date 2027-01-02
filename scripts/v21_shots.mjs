#!/usr/bin/env node
// GeoScope v21 — capture committed evidence from the LIVE site into docs/screenshots/.
//   desktop 1440×900 : v21-desktop-home.png (first screen: one-line message + stamp + 3-step SVG)
//                      v21-desktop-result.png (sample chip → 주의 D-197 stamp + evidence)
//                      v21-desktop-url-live.png (real Worker /api/check-url URL stamp)
//                      v21-desktop-empty.png (empty result screen: EMPTY · 빈 결과)
//                      v21-desktop-deep.png (「상세 실측 보기」 opened: chart · 반감기 · 좀비 TOP 5)
//   mobile  390×844  : v21-mobile-home.png · v21-mobile-result.png
//   small   320×568  : v21-mobile320-home.png
// Usage: V21_URL=https://geoscope-21z.pages.dev node scripts/v21_shots.mjs   (= npm run shots:v21)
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
const SITE = (process.env.V21_URL || 'https://geoscope-21z.pages.dev').replace(/\/+$/, '');
const COPY_DIRS = process.env.V21_COPY_DIRS ? process.env.V21_COPY_DIRS.split(',').filter(Boolean) : [];
for (const d of COPY_DIRS) fs.mkdirSync(d, { recursive: true });

const meta = { site: SITE, capturedAt: new Date().toISOString(), shots: [] };
const browser = await chromium.launch();

async function ready(page) {
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 }).catch(() => {});
  await page.evaluate(() => document.fonts.ready).catch(() => {});
}
async function save(page, name, info = {}) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: false });
  meta.shots.push({ file: path.relative(ROOT, file), bytes: fs.statSync(file).size, ...info });
  for (const d of COPY_DIRS) fs.copyFileSync(file, path.join(d, name));
  console.log('shot', path.relative(ROOT, file), fs.statSync(file).size, JSON.stringify(info));
}
const overflow = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const heroMetrics = (page) =>
  page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const r = (el) => (el ? { top: Math.round(el.top), bottom: Math.round(el.bottom), left: Math.round(el.left), right: Math.round(el.right), h: Math.round(el.height) } : null);
    const t = (s) => document.querySelector(s)?.textContent?.trim() || '';
    const h1 = document.querySelector('#hero-title');
    return {
      vh: innerHeight,
      h1: r(g('#hero-title')),
      h1Lines: h1 ? Math.round(h1.getBoundingClientRect().height / parseFloat(getComputedStyle(h1).lineHeight)) : 0,
      h1Text: t('#hero-title'),
      kicker: r(g('.v21-kicker')),
      sub: r(g('.v21-sub')),
      form: r(g('[data-stamp-form]')),
      chips: r(g('[data-stamp-samples]')),
      card: r(g('[data-stamp-card]')),
      seal: r(g('[data-stamp-seal]')),
      flow: r(g('[data-stamp-flow]')),
      flowSvg: r(g('[data-flow-svg="desktop"]')),
      deep: r(g('[data-deep-summary]')),
      status: document.querySelector('[data-stamp-stage]')?.getAttribute('data-stamp-status'),
      kind: document.querySelector('[data-stamp-card]')?.getAttribute('data-stamp-kind') || '',
      verdict: document.querySelector('[data-stamp-card]')?.getAttribute('data-stamp-verdict') || '',
      sealLabel: t('[data-stamp-verdict-label]'),
      made: t('[data-stamp-made]'),
      question: t('[data-stamp-question]'),
      flowText: t('[data-flow-svg="desktop"]').replace(/\s+/g, ' ').trim(),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      genrankLinks: document.querySelectorAll('#main a[href^="https://www.genrank.com/"]').length,
      detailsOpen: document.querySelector('[data-deep-details]')?.open ?? null,
    };
  });

// ───────────── desktop 1440×900 ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForFunction(() => document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview') === 'ready', null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(800);
  meta.desktop = await heroMetrics(page);
  await save(page, 'v21-desktop-home.png', { overflow: await overflow(page), firstScreen: meta.desktop });

  // result: sample chip (real measured question) → 주의 · 제조 D-197
  await page.click('[data-stamp-sample="financial-investing-best-general-2"]');
  await page.waitForTimeout(300);
  meta.desktop.result = await heroMetrics(page);
  await save(page, 'v21-desktop-result.png', { overflow: await overflow(page), state: meta.desktop.result });

  // real Worker /api/check-url URL stamp (live API call)
  await page.fill('[data-stamp-input]', 'https://example.com/');
  await page.click('[data-stamp-submit]');
  await page.waitForFunction(() => document.querySelector('[data-stamp-card]')?.getAttribute('data-stamp-kind') === 'url', null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(300);
  meta.desktop.url = await heroMetrics(page);
  await save(page, 'v21-desktop-url-live.png', { overflow: await overflow(page), state: meta.desktop.url });

  // empty state
  await page.fill('[data-stamp-input]', 'zzzz 없는 주제');
  await page.click('[data-stamp-submit]');
  await page.waitForTimeout(250);
  meta.desktop.empty = { status: await page.locator('[data-stamp-stage]').getAttribute('data-stamp-status'), text: (await page.locator('[data-empty-state]').textContent().catch(() => '')) || '' };
  await save(page, 'v21-desktop-empty.png', { overflow: await overflow(page), state: meta.desktop.empty });

  // back to default + open the folded detail section
  await page.fill('[data-stamp-input]', '중고거래 앱');
  await page.click('[data-stamp-submit]');
  await page.waitForTimeout(250);
  await page.click('[data-deep-summary]');
  await page.waitForTimeout(400);
  await page.evaluate(() => {
    const el = document.getElementById('halflife');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 8, behavior: 'instant' });
  });
  await page.waitForTimeout(300);
  meta.desktop.deepSection = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const r = (el) => (el ? { top: Math.round(el.top), bottom: Math.round(el.bottom) } : null);
    return {
      open: document.querySelector('[data-deep-details]')?.open,
      halflife: r(g('[data-halflife-svg="desktop"]')),
      chart: r(g('[data-gap-svg="desktop"]')),
      zombies: document.querySelectorAll('[data-zombie-url]').length,
      zombieTop: document.querySelector('[data-zombie-age="7175"]')?.textContent || '',
    };
  });
  await save(page, 'v21-desktop-halflife.png', { overflow: await overflow(page), deep: meta.desktop.deepSection });
  await ctx.close();
}

// ───────────── mobile 390×844 (DPR 2) ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForTimeout(900);
  meta.mobile = await heroMetrics(page);
  await save(page, 'v21-mobile-home.png', { overflow: await overflow(page), firstScreen: meta.mobile });

  await page.click('[data-stamp-sample="ai-image-generation-tools-ko"]');
  await page.waitForTimeout(300);
  meta.mobile.result = await heroMetrics(page);
  await save(page, 'v21-mobile-result.png', { overflow: await overflow(page), state: meta.mobile.result });
  await ctx.close();
}

// ───────────── small mobile 320×568 (DPR 2) ─────────────
{
  const ctx = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page);
  await page.waitForTimeout(900);
  meta.mobile320 = await heroMetrics(page);
  await save(page, 'v21-mobile320-home.png', { overflow: await overflow(page), firstScreen: meta.mobile320 });
  await ctx.close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'v21-shots.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('done', OUT);
