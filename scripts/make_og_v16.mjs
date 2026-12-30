#!/usr/bin/env node
// GeoScope v16 — Open Graph cards (1200×630 PNG) into public/og/.
// One share image per URL family: home, opportunities, brands, categories, questions,
// brand 72 (b-<domain>.png), category 42 (c-<key>.png), question 166 (q-<slug>.png).
// Run once; the PNGs are committed static assets (the deploy build never needs Playwright).
//
// Usage: node scripts/make_og_v16.mjs   (= npm run og)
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

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');
const shorten = (s, n) => {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t;
};

function template({ kicker, title, sub, right, stats, foot = '인용 유통기한 · GeoScope' }) {
  const size = title.length <= 18 ? 72 : title.length <= 32 ? 60 : title.length <= 52 ? 50 : 42;
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><style>
    * { box-sizing: border-box; }
    html, body { margin: 0; padding: 0; width: 1200px; height: 630px; background: #F2EFE8; color: #141311; }
    body { font-family: 'Noto Sans CJK KR', 'Noto Sans KR', sans-serif; padding: 40px 56px 36px; display: flex; flex-direction: column; justify-content: space-between; }
    .top { display: flex; justify-content: space-between; align-items: baseline; border-bottom: 3px solid #141311; padding-bottom: 12px; }
    .top .l { font-size: 22px; font-weight: 900; letter-spacing: -0.5px; display: flex; align-items: center; gap: 10px; }
    .sq { width: 16px; height: 16px; background: #D9411E; display: inline-block; }
    .top .right { font-family: ui-monospace, Menlo, monospace; font-size: 19px; color: #3d3a33; }
    .mid { padding: 10px 0 6px; }
    .kicker { margin: 0 0 12px; font-size: 21px; font-weight: 700; letter-spacing: 0.5px; color: #a52d0d; font-family: ui-monospace, Menlo, monospace; }
    h1 { margin: 0; font-size: ${size}px; line-height: 1.16; letter-spacing: -2px; font-weight: 900; word-break: keep-all; max-width: 1080px; }
    .sub { margin: 16px 0 0; font-size: 24px; line-height: 1.45; color: #3d3a33; word-break: keep-all; }
    .bottom { border-top: 1px solid #c8c2b2; padding-top: 12px; display: flex; justify-content: space-between; align-items: baseline; font-size: 20px; color: #3d3a33; gap: 24px; }
    .stats b { color: #141311; font-weight: 800; }
    .stats em { color: #a52d0d; font-style: normal; font-weight: 800; }
    .brand { font-weight: 800; color: #141311; white-space: nowrap; }
  </style></head><body>
    <div class="top"><span class="l"><i class="sq"></i>인용 유통기한 · CITATION WAR ROOM</span><span class="right">${esc(right)}</span></div>
    <div class="mid"><p class="kicker">${esc(kicker)}</p><h1>${esc(title)}</h1><p class="sub">${esc(sub)}</p></div>
    <div class="bottom"><span class="stats">${stats}</span><span class="brand">${esc(foot)}</span></div>
  </body></html>`;
}

const summary = readJson(path.join(DATA, 'audit/summary.json'));
const opp = readJson(path.join(DATA, 'audit/opportunities.json'));
const cIndex = readJson(path.join(DATA, 'audit/categories-index.json'));
const brandIndex = readJson(path.join(DATA, 'audit/brand-index.json'));
const di = readJson(path.join(DATA, 'audit/discoveries.json'));
const fa = summary.freshnessOfAlive;
const jobs = [];

jobs.push({
  file: 'og-default.png',
  ...{
    kicker: '월요일 09:00 · 인용 워룸',
    title: '경쟁사가 가져간 인용 1칸을 이번 주에 되찾는다',
    sub: '질문 · 경쟁사 인용 · 내 페이지를 5개 신호로 실측 비교 → llms.txt · JSON-LD · meta · 리드 문단 패치 생성',
    right: `측정 주 ${summary.week_start}`,
    stats: `실측 <b>${fmt(summary.totals.measured)}</b> URL · 18개월+ 옛 글 <em>${fmt(fa.old)}</em> (${((fa.old / (fa.fresh + fa.caution + fa.old)) * 100).toFixed(1)}%) · 죽은 링크 <b>${fmt(summary.totals.status.dead)}</b>`,
  },
});
jobs.push({
  file: 'og-opportunities.png',
  kicker: '빈자리 레이더 · DEAD CITATION RESCUE',
  title: 'AI가 아직 인용 중인 빈자리, 이번 주에 뺏는다',
  sub: `질문 ${fmt(opp.totals.questions)}개 중 ${fmt(opp.totals.withGap)}개에 빈자리 ${fmt(opp.totals.gapSlots)}자리 — 순위 · 경쟁 도메인 · 탈환 브리프`,
  right: `측정 주 ${opp.week_start}`,
  stats: `죽은 링크 <b>${fmt(opp.totals.uniqueDead)}</b> · 5xx <b>${fmt(opp.totals.uniqueErr5xx)}</b> · 18개월+ 옛 글 <em>${fmt(opp.totals.uniqueOld)}</em> · 쉬움 <b>${fmt(opp.totals.easy)}</b>`,
});
jobs.push({
  file: 'og-brands.png',
  kicker: '브랜드 = AI가 인용한 도메인',
  title: `AI 답변이 근거로 댄 도메인 ${fmt(brandIndex.totalDomains)}곳`,
  sub: `상위 ${brandIndex.listed}곳 — 도메인마다 인용 언급 · 질문 · 18개월+ 옛 글 · 평균 인용 연식`,
  right: `측정 주 ${brandIndex.week_start}`,
  stats: `상위 1위 <b>${esc(brandIndex.brands[0]?.domain || '—')}</b> · 브랜드 페이지 <b>${brandIndex.listed}</b>`,
});
jobs.push({
  file: 'og-categories.png',
  kicker: '카테고리 · CATEGORIES',
  title: `GenRank.com 카테고리 ${cIndex.categories.length}개의 AI 인용 유통기한`,
  sub: '카테고리마다 정상 · 최신 · 주의 · 18개월+ · 죽은 링크 · 차단·확인 못함',
  right: `측정 주 ${cIndex.week_start}`,
  stats: `질문 <b>${fmt(summary.totals.questions)}</b> · 실측 <b>${fmt(summary.totals.measured)}</b> URL · 18개월+ <em>${fmt(fa.old)}</em>`,
});
jobs.push({
  file: 'og-questions.png',
  kicker: '질문 · QUESTIONS',
  title: `GenRank.com 주간 질문 ${summary.totals.questions}개 인용 출처 검진표`,
  sub: '질문마다 빈자리 레이더 · 실시간 API v2 검진 · 교체 랩 연결',
  right: `측정 주 ${summary.week_start}`,
  stats: `인용 URL <b>${fmt(summary.totals.uniqueUrls)}</b> · 죽은 링크 <b>${fmt(summary.totals.status.dead)}</b> · 18개월+ <em>${fmt(fa.old)}</em> · 발견 3건`,
});
for (const c of cIndex.categories) {
  const old = c.freshnessOfAlive?.old ?? 0;
  const dead = c.status?.dead ?? 0;
  jobs.push({
    file: `c-${c.key}.png`,
    kicker: `카테고리 · ${c.group}`,
    title: c.name_ko,
    sub: `질문 ${c.questionCount}개 · 실측 URL ${fmt(c.measured)} · 정상 ${fmt(c.status?.alive)} · 오래됨 ${fmt(old)} · 죽은 링크 ${fmt(dead)}`,
    right: `측정 주 ${c.week_start}`,
    stats: `최신 <b>${fmt(c.freshnessOfAlive?.fresh)}</b> · 주의 <b>${fmt(c.freshnessOfAlive?.caution)}</b> · 18개월+ <em>${fmt(old)}</em> · 죽은 링크 <b>${fmt(dead)}</b>`,
  });
}
for (const q of opp.questions) {
  jobs.push({
    file: `q-${q.slug}.png`,
    kicker: `${q.categoryName} · 탈환 난이도 ${q.difficulty?.label || '—'}`,
    title: `“${shorten(q.text, 64)}”`,
    sub: `AI ${q.aiCount}곳이 인용한 URL ${fmt(q.measured)}개 실제 HTTP 검진 · 빈자리 ${q.gap}자리(${q.gapPctText})`,
    right: `측정 주 ${q.week}`,
    stats: `정상 <b>${fmt(q.alive)}</b> · 최신 <b>${fmt(q.fresh)}</b> · 18개월+ <em>${fmt(q.old)}</em> · 죽은 링크 <b>${fmt(q.dead)}</b>`,
  });
}
for (const b of brandIndex.brands) {
  jobs.push({
    file: `b-${b.domain}.png`,
    kicker: '브랜드(인용 도메인)',
    title: b.domain,
    sub: `AI ${b.modelCount}곳에 ${fmt(b.mentions)}회 인용 · 질문 ${fmt(b.questionCount)}개 · URL ${fmt(b.urlCount)}개`,
    right: `측정 주 ${brandIndex.week_start}`,
    stats: `정상 <b>${fmt(b.alive)}</b> · 18개월+ <em>${fmt(b.old)}</em> · 죽은 링크 <b>${fmt(b.dead)}</b>${b.avgAgeDays !== null ? ` · 평균 <b>${fmt(b.avgAgeDays)}일</b>` : ''}`,
  });
}

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
const page = await ctx.newPage();
let n = 0;
for (const job of jobs) {
  const { file, ...tpl } = job;
  await page.setContent(template(tpl), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: path.join(OUT, file), type: 'png' });
  n += 1;
  if (n % 40 === 0) console.log(`  ${n}/${jobs.length}`);
}
await browser.close();
console.log(`Generated ${n} v16 OG cards in public/og/ (discoveries: ${di.discoveries.length})`);
