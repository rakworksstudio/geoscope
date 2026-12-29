#!/usr/bin/env node
// Generate per-question Open Graph cards (1200×630 PNG) into public/og/q-<slug>.png.
// v15: every question URL now has its own share image (question text + category + gap tally),
// so <title>, meta description, og:image and canonical all change per URL.
// Run once before committing; the PNGs are static assets. Needs Playwright + Noto Sans KR only.
//
// Usage: node scripts/make_og_questions.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/workspace/.cache/ms-playwright')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/workspace/.cache/ms-playwright';
if (!process.env.LD_LIBRARY_PATH && fs.existsSync('/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu')) process.env.LD_LIBRARY_PATH = '/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu';
const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const OUT = path.join(ROOT, 'public/og');
fs.mkdirSync(OUT, { recursive: true });

const pwPath = process.env.PW_MODULE || '/workspace/.cache/tools/pw/node_modules/playwright';
const { chromium } = require(pwPath);
const opp = JSON.parse(fs.readFileSync(path.join(DATA, 'audit/opportunities.json'), 'utf8'));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');

function shorten(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t;
}

function template(q) {
  const title = shorten(q.text, 72);
  const size = title.length <= 18 ? 68 : title.length <= 30 ? 58 : title.length <= 46 ? 50 : 44;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; width: 1200px; height: 630px; background: #F6F5F0; color: #171714; }
    body { font-family: 'Noto Sans CJK KR', 'Noto Sans KR', sans-serif; padding: 44px 60px 40px; display: flex; flex-direction: column; justify-content: space-between; }
    .top { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #171714; padding-bottom: 14px; font-size: 23px; font-weight: 700; }
    .top .right { font-weight: 500; color: #55544E; font-family: ui-monospace, Menlo, monospace; font-size: 20px; }
    .mid { padding: 18px 0 8px; }
    .kicker { margin: 0 0 14px; font-size: 22px; font-weight: 700; letter-spacing: 0.5px; color: #A62C22; }
    h1 { margin: 0; font-size: ${size}px; line-height: 1.22; letter-spacing: -2px; font-weight: 800; word-break: keep-all; max-width: 1080px; }
    .sub { margin: 18px 0 0; font-size: 25px; line-height: 1.45; color: #55544E; word-break: keep-all; }
    .bottom { border-top: 1px solid #D8D6CE; padding-top: 14px; display: flex; justify-content: space-between; align-items: baseline; font-size: 21px; color: #55544E; }
    .stats b { color: #171714; font-weight: 800; }
    .brand { font-weight: 700; color: #171714; }
  </style></head><body>
    <div class="top"><span>인용 유통기한 · 질문 검진</span><span class="right">측정 주 ${esc(q.week)}</span></div>
    <div class="mid">
      <p class="kicker">${esc(q.categoryName)} · ${esc(q.group)} · 탈환 난이도 ${esc(q.difficulty?.label || '—')}</p>
      <h1>“${esc(title)}”</h1>
      <p class="sub">AI ${fmt(q.aiCount)}곳이 이 질문 답변에서 인용한 URL ${fmt(q.measured)}개 실제 HTTP 검진 · 인용 빈자리 ${fmt(q.gap)}자리</p>
    </div>
    <div class="bottom"><span class="stats">정상 <b>${fmt(q.alive)}</b> · 최신 <b>${fmt(q.fresh)}</b> · 18개월+ <b>${fmt(q.old)}</b> · 죽은 링크 <b>${fmt(q.dead)}</b> · HTTP 5xx <b>${fmt(q.err5xx)}</b></span><span class="brand">인용 유통기한 · GeoScope</span></div>
  </body></html>`;
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
let n = 0;
for (const q of opp.questions) {
  await page.setContent(template(q), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, `q-${q.slug}.png`), type: 'png' });
  n += 1;
}
await browser.close();
console.log(`Generated ${n} question OG cards in public/og/q-*.png`);
