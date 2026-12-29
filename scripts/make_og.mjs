#!/usr/bin/env node
// Generate editorial Open Graph cards (1200×630 PNG) into public/og/.
// Run once before committing; the generated PNGs are static assets (no build-time Playwright needed).
//
// Usage: PW_MODULE=/path/to/playwright node scripts/make_og.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const OUT = path.join(ROOT, 'public/og');
fs.mkdirSync(OUT, { recursive: true });

const pwPath = process.env.PW_MODULE || '/workspace/.cache/tools/pw/node_modules/playwright';
let chromium;
try {
  ({ chromium } = require(pwPath));
} catch {
  ({ chromium } = require('playwright'));
}

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');

function template({ kicker, title, sub, left, right, stats }) {
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; width: 1200px; height: 630px; background: #F6F5F0; color: #171714; }
    body { font-family: 'Noto Sans CJK KR', 'Noto Sans KR', sans-serif; padding: 44px 60px 40px; display: flex; flex-direction: column; justify-content: space-between; }
    .top { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 2px solid #171714; padding-bottom: 14px; font-size: 23px; font-weight: 700; }
    .top .right { font-weight: 500; color: #55544E; font-family: ui-monospace, Menlo, monospace; font-size: 20px; }
    .mid { padding: 18px 0 8px; }
    .kicker { margin: 0 0 14px; font-size: 22px; font-weight: 700; letter-spacing: 0.5px; color: #A62C22; }
    h1 { margin: 0; font-size: 60px; line-height: 1.2; letter-spacing: -2px; font-weight: 800; word-break: keep-all; max-width: 1080px; }
    h1.short { font-size: 68px; }
    .sub { margin: 18px 0 0; font-size: 25px; line-height: 1.45; color: #55544E; word-break: keep-all; }
    .bottom { border-top: 1px solid #D8D6CE; padding-top: 14px; display: flex; justify-content: space-between; align-items: baseline; font-size: 21px; color: #55544E; }
    .stats b { color: #171714; font-weight: 800; }
    .brand { font-weight: 700; color: #171714; }
  </style></head><body>
    <div class="top"><span>${esc(left)}</span><span class="right">${esc(right)}</span></div>
    <div class="mid">
      <p class="kicker">${esc(kicker)}</p>
      <h1 class="${String(title).length <= 16 ? 'short' : ''}">${esc(title)}</h1>
      <p class="sub">${esc(sub)}</p>
    </div>
    <div class="bottom"><span class="stats">${stats}</span><span class="brand">인용 유통기한 · GeoScope</span></div>
  </body></html>`;
}

const meta = readJson(path.join(DATA, 'meta.json'));
const summary = readJson(path.join(DATA, 'audit/summary.json'));
const cats = readJson(path.join(DATA, 'audit/categories-index.json')).categories || [];
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();

async function shot(file, html) {
  await page.setContent(html, { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, file), type: 'png' });
}

// default — v12 numbers from the re-measurement (same source as the home page)
const ogSt = summary.totals.status;
const ogFa = summary.freshnessOfAlive;
const ogDated = ogFa.fresh + ogFa.caution + ogFa.old;
const ogOldPct = ogDated > 0 ? ((ogFa.old / ogDated) * 100).toFixed(1) : '0.0';
const ogDown = ogSt.blocked + ogSt.challenge + ogSt.timeout + ogSt.error + ogSt.invalid;
await shot(
  'og-default.png',
  template({
    left: '인용 유통기한 · GeoScope',
    right: `측정 주 ${meta.latest_week_start}`,
    kicker: 'AI 인용 출처 생존·유통기한 실측 검진',
    title: `AI가 추천 근거로 댄 인용,\n날짜 확인 ${fmt(ogDated)}건 중 ${fmt(ogFa.old)}건(${ogOldPct}%)은 18개월 넘은 글`,
    sub: `GenRank.com 질문 ${fmt(summary.totals.questions)}개 · AI 6곳 답변의 인용 URL ${fmt(summary.totals.uniqueUrls)}개 중 출처 사이트 ${fmt(summary.totals.excluded)}개를 빼고 ${fmt(summary.totals.measured)}개 실제 HTTP 실측`,
    stats: `정상 <b>${fmt(ogSt.alive)}</b> · 오래됨 <b>${fmt(ogFa.old)}</b> · 죽은 링크 <b>${fmt(ogSt.dead)}</b> · 차단·확인 못함 <b>${fmt(ogDown)}</b>`,
  }),
);

for (const c of cats) {
  const down = (c.status.blocked || 0) + (c.status.challenge || 0) + (c.status.timeout || 0) + (c.status.error || 0) + (c.status.invalid || 0);
  await shot(
    `c-${c.key}.png`,
    template({
      left: '인용 유통기한 · 카테고리 검진',
      right: `측정 주 ${c.week_start}`,
      kicker: `${c.group || '카테고리'} · 질문 ${c.questionCount}개`,
      title: c.name_ko,
      sub: 'AI 6곳 추천 답변에서 인용된 URL을 실제 HTTP로 호출한 생존·유통기한 실측표',
      stats: `인용 URL <b>${fmt(c.measured ?? c.uniqueUrls)}</b> · 정상 <b>${fmt(c.status.alive)}</b> · 오래됨 <b>${fmt(c.freshness.old)}</b> · 죽은 링크 <b>${fmt(c.status.dead)}</b> · 차단·확인 못함 <b>${fmt(down)}</b>`,
    }),
  );
}

// v15 — 빈자리 레이더 (/opportunities/) card. Reads the measured opportunities.json only.
const oppPath = path.join(DATA, 'audit/opportunities.json');
if (fs.existsSync(oppPath)) {
  const opp = readJson(oppPath);
  const ot = opp.totals || {};
  await shot(
    'og-opportunities.png',
    template({
      left: '인용 유통기한 · 빈자리 레이더',
      right: `측정 주 ${opp.week_start}`,
      kicker: 'DEAD CITATION RESCUE · 인용 교체 빈자리',
      title: `AI가 아직 인용 중인 빈자리 ${fmt(ot.gapSlots)}자리,\n내 글이 들어갈 인용 자리`,
      sub: `질문 ${fmt(ot.questions)}개 중 ${fmt(ot.withGap)}개에 죽은 링크 · HTTP 5xx · 18개월+ 옛 글이 아직 AI 답변의 근거 — 탈환 브리프로 제목·근거·발행일 신호를 복사`,
      stats: `죽은 링크 <b>${fmt(ot.uniqueDead)}</b> · HTTP 5xx <b>${fmt(ot.uniqueErr5xx)}</b> · 18개월+ 옛 글 <b>${fmt(ot.uniqueOld)}</b> · 실측 <b>${fmt(ot.uniqueMeasured)}</b> URL`,
    }),
  );
}

await browser.close();
console.log(`Generated ${cats.length + 1 + (fs.existsSync(oppPath) ? 1 : 0)} OG images in ${path.relative(ROOT, OUT)}/`);
