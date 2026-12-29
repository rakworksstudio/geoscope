#!/usr/bin/env node
// GeoScope v15 — capture the committed responsive evidence screenshots from the LIVE site.
//   docs/screenshots/v15-desktop-home.png      1440×900 viewport
//   docs/screenshots/v15-desktop-radar.png     1440×900 — home 빈자리 레이더 section
//   docs/screenshots/v15-desktop-opportunities.png  1440×900 — /opportunities/
//   docs/screenshots/v15-mobile-home.png       390×844 (DPR 2) first view
//   docs/screenshots/v15-mobile-radar.png      390×844 — home 빈자리 레이더 section
//   docs/screenshots/v15-mobile-opportunities.png  390×844 — /opportunities/ list
//   docs/screenshots/v15-mobile-question.png   390×844 — 질문 RESCUE RADAR band + 인용 수명 곡선
//
// Usage: V15_URL=https://geoscope-21z.pages.dev node scripts/v15_shots.mjs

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
const SITE = (process.env.V15_URL || 'https://geoscope-21z.pages.dev').replace(/\/+$/, '');
const QSLUG = process.env.V15_QSLUG || 'food-beer-best-wheat-beer';

const browser = await chromium.launch();
const meta = { site: SITE, capturedAt: new Date().toISOString(), shots: [] };

async function ready(page, selector) {
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 25000 }).catch(() => {});
  if (selector) await page.waitForSelector(selector, { timeout: 20000 });
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  await page.waitForTimeout(1600);
}

async function scrollTo(page, selector, offset = 52) {
  await page.evaluate(
    ({ sel, off }) => {
      const el = document.querySelector(sel);
      if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - off, behavior: 'instant' });
    },
    { sel: selector, off: offset },
  );
  await page.waitForTimeout(500);
}

async function save(page, name) {
  const file = path.join(OUT, name);
  await page.screenshot({ path: file, fullPage: false });
  meta.shots.push({ file: path.relative(ROOT, file), bytes: fs.statSync(file).size });
  console.log('shot', path.relative(ROOT, file), fs.statSync(file).size);
}

// ---------- desktop 1440×900 ----------
{
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  await page.goto(SITE + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page, '[data-radar-section="1"]');
  meta.shots.push({ name: 'desktop-home', ...(await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - window.innerWidth, liveState: document.querySelector('[data-livebar="overview"]')?.dataset.liveState, liveWeek: document.querySelector('[data-livebar="overview"]')?.dataset.liveWeek }))) });
  await save(page, 'v15-desktop-home.png');
  await scrollTo(page, '[data-radar-section="1"]');
  await save(page, 'v15-desktop-radar.png');
  await page.goto(SITE + '/opportunities/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page, '[data-radar-list="1"] .radar-row');
  meta.shots.push({ name: 'desktop-opportunities', ...(await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - window.innerWidth, rows: document.querySelectorAll('[data-radar-list="1"] .radar-row').length }))) });
  await save(page, 'v15-desktop-opportunities.png');
  await ctx.close();
}

// ---------- mobile 390×844 (DPR 2) ----------
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  await page.goto(SITE + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page, '[data-radar-section="1"]');
  meta.shots.push({
    name: 'mobile-home',
    ...(await page.evaluate(() => {
      const r = document.querySelector('#check-url').getBoundingClientRect();
      const b = document.querySelector('.checker-form button[type="submit"]').getBoundingClientRect();
      const small = [...document.querySelectorAll('button, input, select, a.btn')].filter((el) => {
        const bb = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01 && bb.width > 0 && bb.height > 0 && bb.height < 43.5;
      }).length;
      return { overflow: document.documentElement.scrollWidth - window.innerWidth, inputTop: Math.round(r.top), inputBottom: Math.round(r.bottom), buttonBottom: Math.round(b.bottom), viewportH: window.innerHeight, touchTargetsUnder44: small };
    })),
  });
  await save(page, 'v15-mobile-home.png');
  await scrollTo(page, '[data-radar-section="1"]');
  await save(page, 'v15-mobile-radar.png');
  await page.goto(SITE + '/opportunities/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page, '[data-radar-list="1"] .radar-row');
  await scrollTo(page, '[data-radar-list="1"]');
  meta.shots.push({ name: 'mobile-opportunities', ...(await page.evaluate(() => ({ overflow: document.documentElement.scrollWidth - window.innerWidth, rows: document.querySelectorAll('[data-radar-list="1"] .radar-row').length }))) });
  await save(page, 'v15-mobile-opportunities.png');
  await page.goto(SITE + '/q/' + QSLUG + '/', { waitUntil: 'domcontentloaded', timeout: 45000 });
  await ready(page, '[data-question-radar]');
  await scrollTo(page, '[data-question-radar]');
  meta.shots.push({
    name: 'mobile-question',
    ...(await page.evaluate(() => {
      const el = document.querySelector('[data-question-radar]');
      return { slug: el.dataset.radarSlug, gap: el.dataset.radarGap, difficulty: el.dataset.radarDifficulty, overflow: document.documentElement.scrollWidth - window.innerWidth, segments: el.querySelectorAll('[data-lifespan-bucket]').length, evidence: el.querySelectorAll('[data-radar-evidence-url]').length };
    })),
  });
  await save(page, 'v15-mobile-question.png');
  await ctx.close();
}

await browser.close();
fs.writeFileSync(path.join(OUT, 'v15-shots.json'), JSON.stringify(meta, null, 2) + '\n');
console.log('done', OUT);
