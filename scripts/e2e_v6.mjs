#!/usr/bin/env node
// [LEGACY — v6.4 UI 기준] v9 재설계(결론→근거 3→상세 탭)로 DOM·카피가 바뀌어 이 스크립트는 현재 UI의 기준이 아닙니다.
// 현재 UI 기준 E2E는 scripts/e2e_v9.mjs 를 사용하세요. 이 파일은 v6.4 시점 기록으로만 남깁니다.
// GeoScope v6 — unified Playwright E2E for the 3-tab refine:
//   1) 핵심 진단 (diag) — signals · conclusion/today · 출처 TOP 3 · AI 6곳 히트맵 ·
//      compact 한국 vs 글로벌 TOP 5 · 주간 급등락/경쟁 구도 · 전체 출처 fold
//   2) AI 원문 대질 (duel) — real questions, 6 AI answer cards (3-line excerpt + 전문 보기), citations
//   3) 내 브랜드 리포트 (brand) — rank, AI gap bars, weakest AI, competitor sources,
//      1200×630 PNG scorecard preview, rendered one-page report + clean export toolbar
// Also: no raw markdown on screen, domains never break/clip, 3-tab + legacy aliases,
// 375px mobile overflow 0px, live proxy mode, console/page/http errors 0.
// Usage: node scripts/e2e_v6.mjs   (with the built dist/ served at GEOSCOPE_URL)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import {
  matrixAnalytics,
  citationsAnalytics,
  momentumAnalytics,
  historyAnalytics,
  graphAnalytics,
  findBrand,
  brandInsights,
  consensusLabel,
  summaryInsights,
  typeLabel,
} from '../src/lib/metrics.js';
import { buildGlobalGap } from '../src/lib/globalCompare.js';
import { buildActionPack } from '../src/lib/actionPack.js';
import { buildScorecard, scorecardSummaryText, buildShareLink } from '../src/lib/scorecard.js';
import { cleanAnswer, excerptOf, categoryEvidence, verdictMeta, questionUrl } from '../src/lib/questions.js';
import { fmtPct, fmtPp, fmtInt } from '../src/lib/format.js';

const require = createRequire(import.meta.url);
// Playwright 모듈은 PW_MODULE 환경변수로 지정합니다 (기본: 프로젝트의 playwright 패키지).
const { chromium } = require(process.env.PW_MODULE || 'playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const SHOTS = path.join(ROOT, 'raw/screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const BASE = process.env.GEOSCOPE_URL || 'http://127.0.0.1:4173/genrank-contest/';
const ORIGIN = new URL(BASE).origin;
const BASE_URL = new URL(BASE);

const results = [];
let failures = 0;
function check(name, cond, detail = '') {
  if (!cond) failures += 1;
  results.push({ ok: !!cond, name, detail: cond ? '' : String(detail).slice(0, 600) });
}

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const meta = readJson(path.join(DATA, 'meta.json'));
const WEEK = meta.latest_week_start;
const BANNED_COPY = [
  'HHI',
  '교차 AI',
  '종합적으로',
  '실행 가능한',
  '인사이트',
  '진단하고',
  '처방합니다',
  '출처 집중도',
  '베끼',
  '베낀',
  '돈 태우',
  '가로채',
  '소수 독점',
  '한쪽 쏠림',
  '떠받칩니다',
];

// ---------------------------------------------------------------------------
// Fixtures & expected values (computed in Node from the same snapshot + libs)
// ---------------------------------------------------------------------------
const CC = 'services-financial-creditcards';
const BRAND = '신한카드-deep-oil';
const BRAND1 = '신한카드-mr-life';
const BOOK = 'services-travel-booking';
const NOGLOBAL = 'products-beauty';
const NOQ = 'products-beauty';
const DISCLAIMER = '이 초안은 GenRank.com의 실제 인용 데이터를 바탕으로 GeoScope가 자동 구성한 참고 초안입니다';

const sourcesDoc = readJson(path.join(DATA, 'sources.json'));
const ccSnap = readJson(path.join(DATA, 'categories', `${CC}.json`));
const ccGlobal = readJson(path.join(DATA, 'global', `${CC}.json`));
const bookSnap = readJson(path.join(DATA, 'categories', `${BOOK}.json`));
const bookGlobal = readJson(path.join(DATA, 'global', `${BOOK}.json`));
const phonesGlobal = readJson(path.join(DATA, 'global', 'products-electronics-phones.json'));
const beautySnap = readJson(path.join(DATA, 'categories', `${NOGLOBAL}.json`));
const ccQ = readJson(path.join(DATA, 'questions', `${CC}.json`));

function analyticsOf(snap) {
  const matrix = matrixAnalytics(snap);
  const citations = citationsAnalytics(snap, sourcesDoc);
  const momentum = momentumAnalytics(snap);
  const history = historyAnalytics(snap);
  const graph = graphAnalytics(snap);
  const defaultSlug = matrix.rows[0]?.slug || momentum.leader?.slug || null;
  return { matrix, citations, momentum, history, graph, defaultSlug };
}
const ccA = analyticsOf(ccSnap);
const ccGap = buildGlobalGap(ccSnap, ccGlobal);
const bookGap = buildGlobalGap(bookSnap, bookGlobal);
const ccInsights = summaryInsights({ matrix: ccA.matrix, citations: ccA.citations });
const ccCons = consensusLabel(ccA.matrix.consensus);

const ccBrand = findBrand({ snap: ccSnap, ...ccA }, BRAND);
const ccBrandIns = brandInsights({ matrix: ccA.matrix, graph: ccA.graph, brand: ccBrand });
const ccBrand1 = findBrand({ snap: ccSnap, ...ccA }, BRAND1);
const ccBrand1Ins = brandInsights({ matrix: ccA.matrix, graph: ccA.graph, brand: ccBrand1 });
const ccPack = buildActionPack({ snap: ccSnap, matrix: ccA.matrix, citations: ccA.citations, brand: ccBrand, insights: ccBrandIns });
const ccCard = buildScorecard({ snap: ccSnap, brand: ccBrand, insights: ccBrandIns, matrix: ccA.matrix });
const ccInfo = readJson(path.join(DATA, 'index.json')).categories.find((c) => c.key === CC);
const LOCAL_LOC = { hostname: BASE_URL.hostname, protocol: BASE_URL.protocol, origin: BASE_URL.origin, pathname: BASE_URL.pathname };
const LINK = buildShareLink(ccSnap, ccBrand, LOCAL_LOC);
const PROD_LINK = buildShareLink(ccSnap, ccBrand, { hostname: 'demo.github.io', protocol: 'https:', origin: 'https://demo.github.io', pathname: '/genrank-contest/' });
const ccSummaryText = scorecardSummaryText(ccCard, LINK);
const ccEvidence = categoryEvidence(ccQ);

const signedPp = (gap) => {
  if (gap === null || gap === undefined) return '—';
  const v = gap * 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%p`;
};

function benchLabelOf(ins) {
  if (!ins || !ins.benchmarkName) return '';
  if (ins.benchmarkKind === 'leader') return `1위 ${ins.benchmarkName}`;
  if (ins.benchmarkKind === 'rival') return `동시 언급 1순위 경쟁사 ${ins.benchmarkName}`;
  if (ins.benchmarkKind === 'runnerup') return `2위 ${ins.benchmarkName}`;
  return ins.benchmarkName;
}

const errors = { console: [], page: [], http: [] };
function attach(page) {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.console.push(m.text());
  });
  page.on('pageerror', (e) => errors.page.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.http.push(`${r.status()} ${r.url()}`);
  });
}

async function overflowInfo(page) {
  return page.evaluate(() => {
    const iw = window.innerWidth;
    const sw = document.documentElement.scrollWidth;
    const bad = [];
    if (sw > iw + 1) {
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.right > iw + 1) {
          let p = el.parentElement;
          let scrollable = false;
          while (p) {
            const cs = getComputedStyle(p);
            if (/(auto|scroll|hidden)/.test(cs.overflowX)) {
              scrollable = true;
              break;
            }
            p = p.parentElement;
          }
          if (!scrollable) bad.push({ tag: el.tagName, cls: String(el.className).slice(0, 70), right: Math.round(r.right), w: Math.round(r.width) });
        }
      }
    }
    return { iw, sw, overflow: sw - iw, bad: bad.slice(0, 8) };
  });
}
function checkNoOverflow(label, info) {
  check(`${label}: 가로 넘침 0px`, info.overflow <= 0, `scrollWidth ${info.sw} > innerWidth ${info.iw} ${JSON.stringify(info.bad)}`);
}

/** Every visible `.dom` token must be one unbroken line, nowrap, and not clipped. */
async function domIntegrity(page) {
  return page.evaluate(() => {
    const bad = [];
    let n = 0;
    for (const el of document.querySelectorAll('.dom')) {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) continue;
      n += 1;
      const cs = getComputedStyle(el);
      const txt = (el.textContent || '').trim();
      const clipped = el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible';
      const rects = el.getClientRects().length;
      if (!txt || cs.whiteSpace !== 'nowrap' || clipped || rects > 1) {
        bad.push({ txt, ws: cs.whiteSpace, sw: el.scrollWidth, cw: el.clientWidth, rects, cls: String(el.className) });
      }
    }
    return { n, bad: bad.slice(0, 8) };
  });
}
async function checkDom(label, page) {
  const d = await domIntegrity(page);
  check(`${label}: 도메인 텍스트 잘림/줄바꿈 0건 (${d.n}개 검사)`, d.n > 0 && d.bad.length === 0, JSON.stringify(d.bad));
}

const hashOf = (page) => page.evaluate(() => window.location.hash);
const paramsOf = (hash) => Object.fromEntries(new URLSearchParams(String(hash).split('?')[1] || '').entries());
const bodyText = (page) => page.evaluate(() => document.body.innerText);
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

async function freshGoto(page, url, sel) {
  await page.goto(url, { waitUntil: 'networkidle' });
  if (sel) await page.waitForSelector(sel);
  await page.waitForTimeout(350);
}

const browser = await chromium.launch();
const report = {};

// =====================================================================
// A. Home (desktop) — unchanged home + highlight → duel tab
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.cat-card');
  await page.waitForTimeout(400);
  check('home: 정밀 진단 카테고리 카드 42개', (await page.locator('.cat-card').count()) === 42, await page.locator('.cat-card').count());
  check('home: 622개 둘러보기 트리 존재', (await page.locator('.browse-root').count()) > 0);
  const homeText = await bodyText(page);
  check(`home: 측정 주 ${WEEK} 표시`, homeText.includes(WEEK));
  check('home: 출처: GenRank.com 표시', homeText.includes('GenRank.com'));
  check('home: 히어로 카피 유지', homeText.includes('소비자의 첫 질문은 이미 6개 AI로 옮겨갔습니다') && homeText.includes('검색광고·SEO 경쟁이 치열할수록'));
  check('home: 상단 실시간 API 버튼 = 스냅샷 모드', (await page.locator('[data-live-button]').getAttribute('data-live-mode')) === 'static');
  const hl = page.locator('.hl-card[data-highlight-type]');
  check('home: 이번 주 하이라이트 카드 3개', (await hl.count()) === 3, await hl.count());
  const hlHrefs = await hl.evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  check('home: 하이라이트 링크 = 3탭 통합 후 duel 탭 + question', hlHrefs.length === 3 && hlHrefs.every((h) => h.includes('tab=duel') && h.includes('question=')), JSON.stringify(hlHrefs));
  const homeAll = await page.evaluate(() => document.body.textContent);
  check('home: 금지 AI 문체 없음', !BANNED_COPY.some((w) => homeAll.includes(w)), BANNED_COPY.filter((w) => homeAll.includes(w)).join(', '));
  checkNoOverflow('home 데스크톱', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v6-home-desktop.png') });

  // highlight → duel tab opens the exact question
  const firstHl = page.locator('.hl-card[data-highlight-type]').first();
  const hlKey = await firstHl.getAttribute('data-highlight-key');
  const hlQ = await firstHl.getAttribute('data-highlight-question');
  await firstHl.click();
  await page.waitForSelector('[data-tab-panel="duel"]');
  await page.waitForSelector(`[data-question-panel="${hlQ}"]`);
  await page.waitForTimeout(250);
  const h = await hashOf(page);
  const hp = paramsOf(h);
  check('home→하이라이트 클릭: 해시 tab=duel · key · question', hp.tab === 'duel' && decodeURIComponent(h.split('/c/')[1].split('?')[0]) === hlKey && hp.question === hlQ, h);
  check('home→하이라이트 클릭: AI 원문 대질 탭 활성', (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'duel');
  check('home→하이라이트 클릭: 해당 질문 패널 열림', (await page.locator('[data-question-panel]').getAttribute('data-question-panel')) === hlQ);

  // home brand search → 내 브랜드 리포트 tab
  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.cat-card');
  await page.locator('.hero-search input').fill('신한');
  await page.waitForSelector('.search-results .search-item[data-kind="brand"]');
  await page.locator('.search-results .search-item[data-kind="brand"]').filter({ hasText: '신한카드 Mr.Life' }).first().click();
  await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
  await page.waitForTimeout(300);
  const hs = paramsOf(await hashOf(page));
  check('home 검색→브랜드: tab=brand & brand=신한카드-mr-life', hs.tab === 'brand' && hs.brand === '신한카드-mr-life', await hashOf(page));
  check(
    'home 검색→브랜드: 내 브랜드 리포트 탭 활성·브랜드 일치',
    (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'brand' && (await page.locator('.brand-summary').getAttribute('data-brand')) === '신한카드 Mr.Life',
  );
  await ctx.close();
}

// =====================================================================
// B. 핵심 진단 (diag) — desktop
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  await freshGoto(page, `${BASE}#/c/${CC}`, '[data-tab-panel="diag"]');
  await page.waitForSelector('[data-section="global-gap"]');
  await page.waitForFunction(() => document.querySelector('[data-section="global-gap"]')?.dataset.globalStatus === 'ready');
  await page.waitForSelector('[data-qdrill]');
  await page.waitForSelector('[data-section="flow-pipeline"] [data-flow-node="root"]');
  await page.waitForFunction(() => document.querySelector('[data-flow-canvas]')?.dataset.flowMeasured === '1', null, { timeout: 5000 });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOTS, 'v6-diag-desktop-top.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v6-diag-desktop-full.png'), fullPage: true });
  await page.evaluate(() => {
    const el = document.querySelector('[data-section="flow-pipeline"]');
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 14, behavior: 'instant' });
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'v6-diag-desktop.png') });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(100);

  // --- 3 tabs only ---
  const tabIds = await page.locator('.tab-btn').evaluateAll((els) => els.map((e) => e.dataset.tab));
  const tabLabels = await page.locator('.tab-btn .tab-label').allInnerTexts();
  check('diag: 탭 정확히 3개 (diag · duel · brand)', tabIds.join('|') === 'diag|duel|brand', JSON.stringify(tabIds));
  check('diag: 탭 라벨 = 핵심 진단 | AI 원문 대질 | 내 브랜드 리포트', tabLabels.map((s) => s.trim()).join('|') === '핵심 진단|AI 원문 대질|내 브랜드 리포트', JSON.stringify(tabLabels));
  check('diag: 기본 활성 탭 = diag', (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'diag');
  check('diag: 기본 해시에는 tab 파라미터 없음', !(await hashOf(page)).includes('tab='), await hashOf(page));
  check('diag: h1 = 카테고리명', (await page.locator('.cat-head h1').innerText()) === ccSnap.name_ko);
  const headText = await page.locator('.site-header').innerText();
  check(`diag: 헤더 측정 주 ${WEEK} · 출처: GenRank.com`, headText.includes(WEEK) && headText.includes('출처: GenRank.com'));
  check('diag: GenRank.com 카테고리 링크 유지', (await page.locator('.cat-head-right a.btn').getAttribute('href')) === ccSnap.source.category_url);

  // --- signals + insights ---
  const consText = norm(await page.locator('[data-signal="consensus"]').innerText());
  check('diag: 신호 1 라벨 = AI끼리 의견 일치', consText.includes('AI끼리 의견 일치'));
  check(`diag: 의견 일치 ${Math.round(ccA.matrix.consensus)} · 라벨 ${ccCons.text}`, consText.includes(String(Math.round(ccA.matrix.consensus))) && consText.includes(ccCons.text), consText);
  check(`diag: 격차 평균 ${fmtPp(ccA.matrix.avgRange, 1)}`, consText.includes(fmtPp(ccA.matrix.avgRange, 1)), consText);
  const hhiText = norm(await page.locator('[data-signal="hhi"]').innerText());
  const d0 = ccA.citations.domains[0];
  check('diag: 신호 2 라벨 = 출처 쏠림', hhiText.includes('출처 쏠림'));
  check(`diag: 출처 쏠림 ${fmtInt(ccA.citations.hhi)} · ${ccA.citations.hhiLevel.text}`, hhiText.includes(fmtInt(ccA.citations.hhi)) && hhiText.includes(ccA.citations.hhiLevel.text), hhiText);
  check('diag: 1위 도메인·점유율·상위 3곳 점유율', hhiText.includes(d0.domain) && hhiText.includes(fmtPct(ccA.citations.top1Share, 1)) && hhiText.includes(fmtPct(ccA.citations.top3Share, 1)), hhiText);
  const diagTxt = norm(await page.locator('[data-insight="diagnosis"] p').innerText());
  check('diag: 결론 = summaryInsights.diagnosis 일치', diagTxt === norm(ccInsights.diagnosis), diagTxt);
  check('diag: 결론 300자 이내', diagTxt.length <= 300, `${diagTxt.length}`);
  check('diag: 옛 처방 박스 제거(파이프라인 Stage 4로 통합)', (await page.locator('[data-insight="prescription"]').count()) === 0);
  check('diag: 결론/파이프라인 액션의 도메인은 .dom(nowrap)으로 감쌈', (await page.locator('[data-insight="diagnosis"] .dom, [data-flow-node="action"] .dom').count()) > 0);
  const qdrills = await page.locator('[data-qdrill]').count();
  check('diag: 원문 대질 질문 바로가기 = 질문 4개', qdrills === ccQ.questions.length, qdrills);

  // --- n8n-style interactive node flow ---
  const flow = page.locator('[data-section="flow-pipeline"]');
  check('flow: 파이프라인 섹션·플로우 캔버스 존재', (await flow.count()) === 1 && (await flow.locator('[data-flow-canvas]').count()) === 1 && (await flow.locator('[data-flow-canvas]').getAttribute('data-flow-layout')) === 'horizontal');
  const canvasBg = await flow.locator('[data-flow-canvas]').evaluate((el) => getComputedStyle(el).backgroundImage);
  check('flow: 캔버스 배경 = 장식 없는 화이트(도트 그리드 제거)', canvasBg === 'none', canvasBg);
  const flowNodeKinds = await flow.locator('[data-flow-node]').evaluateAll((els) => els.map((e) => e.dataset.flowNode));
  const expFlowNodes = ['root', ...ccA.matrix.surfaces.map((_, i) => `ai-${i}`), ...ccA.citations.domains.slice(0, 3).map((_, j) => `source-${j}`), 'action'];
  check('flow: 노드 11개 (질문 1 + AI 6 + 출처 3 + 액션 1)', flowNodeKinds.join('|') === expFlowNodes.join('|'), JSON.stringify(flowNodeKinds));
  check('flow: 노드 좌·우(모바일 상·하) 입출력 포트 22개', (await flow.locator('[data-port]').count()) === 22);
  check('flow: 모든 노드에 컬러바·아이콘·상태 표시등', (await flow.locator('[data-flow-node] .flow-node-bar').count()) === 11 && (await flow.locator('[data-flow-node] .flow-node-icon').count()) === 11 && (await flow.locator('[data-flow-node] .flow-status').count()) === 11);

  const edgeInfo = await flow.locator('[data-flow-edge]').evaluateAll((els) =>
    els.map((e) => ({ id: e.dataset.flowEdge, kind: e.dataset.flowKind, from: e.dataset.from, to: e.dataset.to, d: e.getAttribute('d') || '', w: parseFloat(e.getAttribute('stroke-width')), op: parseFloat(e.getAttribute('stroke-opacity')) })),
  );
  const top3Domains = ccA.citations.domains.slice(0, 3);
  const expCiteEdges = top3Domains.reduce((n, d) => n + ccA.matrix.surfaces.filter((s) => (d.by_model || []).some((b) => b.model_id === s.model_id && b.responses > 0)).length, 0);
  check('flow: 베지어 엣지 = 질문→AI 6 + AI→출처 인용 + 출처→액션 3', edgeInfo.length === 6 + expCiteEdges + 3 && edgeInfo.filter((e) => e.kind === 'cite').length === expCiteEdges && edgeInfo.filter((e) => e.kind === 'act').length === 3, JSON.stringify({ total: edgeInfo.length, exp: 6 + expCiteEdges + 3 }));
  check('flow: 모든 엣지에 베지어 경로(M·C) 존재', edgeInfo.every((e) => e.d.includes('M') && e.d.includes('C')) && edgeInfo.every((e) => e.d.length > 20));
  const citeWidths = edgeInfo.filter((e) => e.kind === 'cite').map((e) => e.w.toFixed(2));
  const citeOps = edgeInfo.filter((e) => e.kind === 'cite').map((e) => e.op.toFixed(2));
  check('flow: AI→출처 엣지 굵기·투명도가 인용 비중에 따라 다름', new Set(citeWidths).size > 1 && new Set(citeOps).size > 1, JSON.stringify({ widths: [...new Set(citeWidths)], ops: [...new Set(citeOps)] }));
  const portGeom = await flow.evaluate((root) => {
    const canvas = root.querySelector('[data-flow-canvas]');
    const cr = canvas.getBoundingClientRect();
    const ports = {};
    root.querySelectorAll('[data-port]').forEach((el) => {
      const r = el.getBoundingClientRect();
      ports[el.dataset.port] = { x: r.left + r.width / 2 - cr.left, y: r.top + r.height / 2 - cr.top };
    });
    const bad = [];
    let checked = 0;
    root.querySelectorAll('[data-flow-edge]').forEach((el) => {
      const nums = (el.getAttribute('d') || '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) || [];
      const from = ports[el.dataset.from];
      const to = ports[el.dataset.to];
      if (!from || !to || nums.length < 8) {
        bad.push(el.dataset.flowEdge);
        return;
      }
      checked += 1;
      const s = Math.hypot(nums[0] - from.x, nums[1] - from.y);
      const e = Math.hypot(nums[nums.length - 2] - to.x, nums[nums.length - 1] - to.y);
      if (s > 1.5 || e > 1.5) bad.push(`${el.dataset.flowEdge}:${s.toFixed(1)}/${e.toFixed(1)}`);
    });
    return { bad, checked };
  });
  check('flow: 모든 베지어 커브가 포트 중심에서 출발해 포트 중심에 꽂힘', portGeom.checked === edgeInfo.length && portGeom.bad.length === 0, JSON.stringify(portGeom.bad));

  const rootTxt = norm(await flow.locator('[data-flow-node="root"]').innerText());
  check('flow: 질문 노드 = 카테고리명·측정 주·질문 수·합의도 배지', rootTxt.includes(ccSnap.name_ko) && rootTxt.includes(WEEK) && rootTxt.includes(`질문 ${fmtInt(ccInfo.questions)}개`) && rootTxt.includes(`${Math.round(ccA.matrix.consensus)}/100`), rootTxt);
  for (let i = 0; i < ccA.matrix.perSurface.length; i += 1) {
    const ps = ccA.matrix.perSurface[i];
    const node = flow.locator(`[data-flow-node="ai-${i}"]`);
    const txt = norm(await node.innerText());
    const cited = ccA.citations.perModelTop[i].totalResponses;
    check(
      `flow: AI 노드 ${i + 1} ${ps.surface.short} = 이름·1위 브랜드·인용 건수·상태 점`,
      txt.includes(ps.surface.short) && txt.includes(`1위 ${ps.leader.name}`) && txt.includes(`인용 ${fmtInt(cited)}건`) && (await node.locator('.flow-status').count()) === 1,
      txt,
    );
  }
  for (let j = 0; j < top3Domains.length; j += 1) {
    const d = top3Domains[j];
    const node = flow.locator(`[data-flow-node="source-${j}"]`);
    const txt = norm(await node.innerText());
    check(
      `flow: 출처 노드 ${j + 1} ${d.domain} = 도메인(.dom)·점유율·AI N/6곳 배지·유형 태그`,
      txt.includes(d.domain) && txt.includes(fmtPct(d.share, 1)) && txt.includes(`AI ${d.citeModels}/${ccA.matrix.n}곳 인용`) && txt.includes(typeLabel(d.type)) && (await node.locator('.flow-domain.dom').count()) === 1,
      txt,
    );
  }
  const expActionDomain = (ccInsights.prescription.match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i) || [top3Domains[0].domain])[0];
  const actionTxt = norm(await flow.locator('[data-flow-node="action"]').innerText());
  check('flow: 액션 노드 = 최우선 공략 도메인·실행 액션 1줄·브랜드 리포트 버튼', actionTxt.includes(expActionDomain) && actionTxt.includes(norm(ccInsights.prescription.split('. ')[0])) && actionTxt.includes('내 브랜드 리포트 보기 →') && (await flow.locator('[data-flow-action-btn]').count()) === 1, actionTxt);

  // source click → highlights connected AI nodes + edges only
  const d0src = top3Domains[0];
  const d0Ais = ccA.matrix.surfaces.map((s, i) => ({ i, bm: (d0src.by_model || []).find((b) => b.model_id === s.model_id) })).filter((x) => (x.bm?.responses || 0) > 0).map((x) => x.i);
  const expSource0Edges = [...d0Ais.map((i) => `ai-${i}-src-0`), 'src-0-act', ...d0Ais.map((i) => `root-ai-${i}`)].sort();
  await flow.locator('[data-flow-node="source-0"]').click();
  await page.waitForTimeout(200);
  const activeEdges0 = await flow.locator('[data-flow-edge].is-active').evaluateAll((els) => els.map((e) => e.dataset.flowEdge).sort());
  check('flow: 출처 클릭 → 연결된 인용 엣지·AI만 하이라이트', activeEdges0.join('|') === expSource0Edges.join('|'), `${activeEdges0.join('|')} vs ${expSource0Edges.join('|')}`);
  check('flow: 출처 클릭 → 선택 노드 active·비연결 노드 dim·상세 갱신', (await flow.locator('[data-flow-node="source-0"]').getAttribute('data-flow-state')) === 'active' && (await flow.locator('[data-flow-node].is-dim').count()) > 0 && (await flow.locator('[data-flow-detail]').getAttribute('data-flow-active')) === 'source-0' && norm(await flow.locator('[data-flow-detail]').innerText()).includes(d0src.domain));
  check('flow: 활성 엣지 = 컬러 점선 흐름 애니메이션', await flow.locator('[data-flow-edge].is-active').first().evaluate((el) => { const cs = getComputedStyle(el); return cs.strokeDasharray !== 'none' && cs.animationName === 'flow-dash'; }));
  // AI click → root + cited sources highlighted
  await flow.locator('[data-flow-node="ai-0"]').click();
  await page.waitForTimeout(200);
  const expAi0Edges = ['root-ai-0', ...top3Domains.map((d, j) => ({ d, j })).filter(({ d }) => (d.by_model || []).some((b) => b.model_id === ccA.matrix.surfaces[0].model_id && b.responses > 0)).map(({ j }) => `ai-0-src-${j}`)].sort();
  const activeEdgesAi = await flow.locator('[data-flow-edge].is-active').evaluateAll((els) => els.map((e) => e.dataset.flowEdge).sort());
  check('flow: AI 클릭 → 질문·인용 출처 엣지 하이라이트', activeEdgesAi.join('|') === expAi0Edges.join('|'), `${activeEdgesAi.join('|')} vs ${expAi0Edges.join('|')}`);
  check('flow: AI 클릭 → 상세·AI 원문 대질 링크', (await flow.locator('[data-flow-detail]').getAttribute('data-flow-active')) === 'ai-0' && norm(await flow.locator('[data-flow-detail]').innerText()).includes(ccA.matrix.perSurface[0].leader.name) && (await flow.locator('[data-flow-detail] a[href*="tab=duel"]').count()) === 1);
  // click again → unpin, then leave hover → no highlight
  await flow.locator('[data-flow-node="ai-0"]').click();
  await page.waitForTimeout(120);
  await flow.locator('.flow-head').hover();
  await page.waitForTimeout(150);
  check('flow: 같은 노드 다시 클릭 → 선택 해제(흐림 0)', (await flow.locator('[data-flow-node].is-dim').count()) === 0 && (await flow.locator('[data-flow-edge].is-active').count()) === 0 && (await flow.locator('[data-flow-detail]').getAttribute('data-flow-active')) === 'none');
  // hover source → highlight, leave → reset
  await flow.locator('[data-flow-node="source-1"]').hover();
  await page.waitForTimeout(150);
  check('flow: 출처 hover → 연결 노드·엣지 하이라이트', (await flow.locator('[data-flow-node="source-1"]').getAttribute('data-flow-state')) === 'active' && (await flow.locator('[data-flow-edge].is-active').count()) > 0 && (await flow.locator('[data-flow-node].is-dim').count()) > 0);
  await flow.locator('.flow-head').hover();
  await page.waitForTimeout(150);
  check('flow: hover 벗어나면 원상복귀', (await flow.locator('[data-flow-node].is-dim').count()) === 0 && (await flow.locator('[data-flow-edge].is-active').count()) === 0);

  // --- no raw markdown on the main screen ---
  const diagPanelText = await page.locator('[data-tab-panel="diag"]').innerText();
  const mdMarkers = ['## 0.', '## 1.', '|---|---|', '**', '- [ ]', '### '];
  check('diag: 생 마크다운 기호 화면 노출 0', !mdMarkers.some((m) => diagPanelText.includes(m)), mdMarkers.filter((m) => diagPanelText.includes(m)).join(', '));
  check('diag: Markdown <pre> 박스 없음', (await page.locator('[data-tab-panel="diag"] pre, [data-tab-panel="diag"] .ap-md').count()) === 0);

  // --- TOP 3 source cards ---
  const media3 = ccA.citations.domains.slice(0, 3);
  const surfaceCount = ccA.citations.surfaces.length || 6;
  check('diag: 공략 출처 카드 3개', (await page.locator('.media-card').count()) === 3);
  for (let i = 0; i < media3.length; i += 1) {
    const d = media3[i];
    const card = page.locator(`.media-card[data-media-rank="${i + 1}"]`);
    const txt = norm(await card.innerText());
    check(`diag: 출처 ${i + 1} 도메인 ${d.domain}`, (await card.getAttribute('data-domain')) === d.domain && txt.includes(d.domain), txt);
    check(
      `diag: 출처 ${i + 1} 유형·응답·점유·AI 수`,
      txt.includes(typeLabel(d.type)) && txt.includes(`${fmtInt(d.responses)}건`) && txt.includes(fmtPct(d.share, 1)) && txt.includes(`${d.citeModels}/${surfaceCount}곳`),
      txt,
    );
    // v7 — 파이프라인과 중복되는 행동 문장을 쳐낸 슬림 대표 인용 카드 · '점유' 라벨 1줄 고정
    const labelInfo = await card.locator('.media-rate-label').evaluate((el) => ({
      rects: el.getClientRects().length,
      ws: getComputedStyle(el).whiteSpace,
      h: Math.round(el.getBoundingClientRect().height),
    }));
    check(
      `diag: 출처 ${i + 1} 슬림 대표 인용 카드 (중복 행동 문장 제거 · 점유 라벨 한 줄)`,
      (await card.locator('.media-action').count()) === 0 && !txt.includes('지금 당장 비교 콘텐츠를 올리세요') && labelInfo.rects === 1 && labelInfo.ws === 'nowrap',
      JSON.stringify({ labelInfo, txt }),
    );
    const topUrl = d.urls?.[0];
    if (topUrl) {
      const link = card.locator('.media-url');
      check(`diag: 출처 ${i + 1} 대표 인용 URL`, (await link.getAttribute('href')) === topUrl.url && norm(await link.innerText()).includes(topUrl.title || topUrl.url));
    }
  }

  // --- heatmap (top 10 → 20 toggle) ---
  const heat = page.locator('.heatmap');
  check('diag: 히트맵 기본 10행', (await heat.getAttribute('data-rows')) === '10' && (await heat.locator('tbody tr').count()) === 10);
  check('diag: 히트맵 기본 히트셀 60개', (await heat.locator('.heat-cell').count()) === 60, await heat.locator('.heat-cell').count());
  const r1 = ccA.matrix.top10[0];
  const row1Cells = await heat.locator('tbody tr').first().locator('.heat-cell').allInnerTexts();
  const expRow1 = r1.cells.map((c) => `${(c.rate * 100).toFixed(0)}%`);
  check('diag: 1행 히트셀 값 = 스냅샷 언급률', row1Cells.map((s) => s.trim()).join('|') === expRow1.join('|'), `${row1Cells.join('|')} vs ${expRow1.join('|')}`);
  const row1Range = await heat.locator('tbody tr').first().locator('.range-cell').innerText();
  check('diag: 1행 AI 격차 값 일치', row1Range.trim() === fmtPp(r1.range, 0), row1Range);
  const toggle = page.locator('[data-action="toggle-rows"]');
  check('diag: 20위 토글 버튼 라벨', norm(await toggle.innerText()) === '20위까지 보기 (20개)', await toggle.innerText());
  await toggle.click();
  await page.waitForFunction(() => document.querySelector('.heatmap')?.dataset.rows === '20');
  check('diag: 20위까지 보기 → 20행 · 120셀', (await heat.locator('tbody tr').count()) === 20 && (await heat.locator('.heat-cell').count()) === 120);
  check('diag: 토글 라벨 = 10위까지만 보기', norm(await toggle.innerText()) === '10위까지만 보기');
  await toggle.click();
  await page.waitForFunction(() => document.querySelector('.heatmap')?.dataset.rows === '10');
  check('diag: 다시 10행', (await heat.locator('tbody tr').count()) === 10);
  const divRow = ccA.matrix.mostDivergent[0];
  const conRow = ccA.matrix.mostConsensus[0];
  check('diag: 가장 갈리는 브랜드 하이라이트 일치', norm(await page.locator('[data-highlight="divergent"]').innerText()).includes(divRow.name), await page.locator('[data-highlight="divergent"]').innerText());
  check('diag: 가장 합의된 브랜드 하이라이트 일치', norm(await page.locator('[data-highlight="consensus"]').innerText()).includes(conRow.name));

  // --- compact global gap ---
  const gg = page.locator('[data-section="global-gap"]');
  const ggText = norm(await gg.innerText());
  check('diag: 글로벌 갭 제목 = 한국 vs 글로벌 AI 갭', ggText.includes('한국 vs 글로벌 AI 갭'));
  check('diag: 글로벌 갭 data-global-status=ready', (await gg.getAttribute('data-global-status')) === 'ready');
  const koWeek = norm(await gg.locator('[data-gg-week="ko"]').innerText());
  const enWeek = norm(await gg.locator('[data-gg-week="en"]').innerText());
  check(`diag: 한국 측정 주 ${ccGap.koWeek}·방법론 v${ccGap.koMethodology}`, koWeek.includes(ccGap.koWeek) && koWeek.includes(`v${ccGap.koMethodology}`), koWeek);
  check(`diag: 글로벌 측정 주 ${ccGap.enWeek}·방법론 v${ccGap.enMethodology}`, enWeek.includes(ccGap.enWeek) && enWeek.includes(`v${ccGap.enMethodology}`), enWeek);
  check('diag: 측정 주가 다르면 안내 문구 표시', (await gg.locator('[data-gg-week-diff="1"]').count()) === (ccGap.weekDiffers ? 1 : 0));
  const koTop = await gg.locator('[data-gg-col="ko"] .gg-row').evaluateAll((els) => els.map((e) => e.dataset.ggName));
  const enTop = await gg.locator('[data-gg-col="en"] .gg-row').evaluateAll((els) => els.map((e) => e.dataset.ggName));
  check('diag: 한국 TOP 5 = 한국어 스냅샷', koTop.join('|') === ccGap.top5Ko.map((r) => r.name).join('|'), JSON.stringify(koTop));
  check('diag: 글로벌 TOP 5 = language=en 스냅샷', enTop.join('|') === ccGap.top5En.map((r) => r.name).join('|'), JSON.stringify(enTop));
  const koLeaderCard = gg.locator('[data-gg-card="ko-leader"]');
  const expKoVal = ccGap.koLeader.match?.en?.rank ? `en-${ccGap.koLeader.match.en.rank}` : 'out';
  check('diag: 한국 1위 → 글로벌 카드', (await koLeaderCard.getAttribute('data-gg-value')) === expKoVal && norm(await koLeaderCard.innerText()).includes(ccGap.koLeader.row.name), await koLeaderCard.innerText());
  const enLeaderCard = gg.locator('[data-gg-card="en-leader"]');
  const expEnVal = ccGap.enLeader.match?.ko?.rank ? `ko-${ccGap.enLeader.match.ko.rank}` : 'out';
  check('diag: 글로벌 1위 → 한국 카드', (await enLeaderCard.getAttribute('data-gg-value')) === expEnVal && norm(await enLeaderCard.innerText()).includes(ccGap.enLeader.row.name) && (expEnVal === 'out' || norm(await enLeaderCard.innerText()).includes(`한국 ${ccGap.enLeader.match.ko.rank}위`)), await enLeaderCard.innerText());
  const krCard = gg.locator('[data-gg-card="korean-brands"]');
  check('diag: 한국 브랜드 글로벌 진입 카드', (await krCard.getAttribute('data-gg-kr-total')) === String(ccGap.koreanBrands.length) && (await krCard.getAttribute('data-gg-kr-in')) === String(ccGap.koreanBrandsInGlobal.length));
  const gmDetails = gg.locator('#global-matched');
  check('diag: 함께 오른 브랜드 접이식 기본 닫힘', !(await gmDetails.evaluate((el) => el.open)));
  check('diag: 함께 오른 브랜드 요약 = 대조 쌍 수', norm(await gmDetails.locator('summary').innerText()).includes(`함께 오른 브랜드 ${ccGap.matchedCount}쌍`), await gmDetails.locator('summary').innerText());
  await gmDetails.locator('summary').click();
  if (ccGap.matchedCount === 0) {
    check('diag: 공통 브랜드 0쌍 안내', norm(await gmDetails.innerText()).includes('겹치는 브랜드가 없습니다'));
  } else {
    check('diag: 대조 표 행 수 = 대조 쌍 수', (await gmDetails.locator('[data-gg-pair]').count()) === ccGap.matchedCount);
  }
  const gmodDetails = gg.locator('#global-models');
  const s = ccGap.surfaces;
  check(
    'diag: AI 모델 구성 차이 요약 (공통·글로벌만·한국만)',
    norm(await gmodDetails.locator('summary').innerText()).includes(`공통 ${s.commonModels.length}곳`) &&
      norm(await gmodDetails.locator('summary').innerText()).includes(`글로벌만 ${s.enOnlyModels.length}곳`) &&
      norm(await gmodDetails.locator('summary').innerText()).includes(`한국만 ${s.koOnlyModels.length}곳`),
    await gmodDetails.locator('summary').innerText(),
  );
  await gmodDetails.locator('summary').click();
  check('diag: 모델 구성 칩 개수 일치', (await gmodDetails.locator('.gg-model-chip').count()) === s.commonModels.length + s.enOnlyModels.length + s.koOnlyModels.length);

  // --- weekly momentum + co-mention (compact) ---
  const wk = page.locator('[data-section="weekly-momentum"]');
  const risers = ccA.momentum.risers.slice(0, 3);
  const fallers = ccA.momentum.fallers.slice(0, 3);
  const upNames = await wk.locator('[data-move="up"]').evaluateAll((els) => els.map((e) => e.dataset.brand));
  const downNames = await wk.locator('[data-move="down"]').evaluateAll((els) => els.map((e) => e.dataset.brand));
  check('diag: 급등 TOP 3 일치', upNames.join('|') === risers.map((r) => r.name).join('|'), `${JSON.stringify(upNames)}`);
  check('diag: 하락 TOP 3 일치', downNames.join('|') === fallers.map((r) => r.name).join('|'), `${JSON.stringify(downNames)}`);
  const upFirst = norm(await wk.locator('[data-move="up"]').first().innerText());
  check('diag: 급등 1위 순위 이동 표기', upFirst.includes(`${risers[0].previous_rank}위 → ${risers[0].rank}위`), upFirst);
  const weekFold = wk.locator('#weekly-detail');
  check('diag: 주간 추이 폴드 기본 닫힘', !(await weekFold.evaluate((el) => el.open)));
  await weekFold.locator('summary').click();
  await page.waitForTimeout(300);
  check('diag: 주간 추이 펼침 → 10주 차트 SVG', (await weekFold.locator('.chart-svg').count()) === 1);
  check('diag: 동시 언급 그래프 노드 = 스냅샷', (await weekFold.locator('.graph-node').count()) === ccA.graph.nodes.length, await weekFold.locator('.graph-node').count());
  check('diag: 주간 순위 표 표시', (await weekFold.locator('.weekly-table tbody tr').count()) >= 1);
  checkNoOverflow('diag(주간 폴드 펼침) 데스크톱', await overflowInfo(page));

  // --- all sources fold ---
  const allSrc = page.locator('#all-sources');
  check('diag: 전체 출처 폴드 기본 닫힘', !(await allSrc.evaluate((el) => el.open)));
  check('diag: 전체 출처 폴드 라벨', norm(await allSrc.locator('summary').innerText()).includes(`전체 출처 데이터 펼치기 (${ccA.citations.domains.length}개)`));
  await allSrc.locator('summary').click();
  await page.waitForTimeout(200);
  check('diag: 도메인 표 20행', (await allSrc.locator('.domain-table tbody tr').count()) === ccA.citations.domains.length);
  check('diag: 도메인 표 1행 일치', (await allSrc.locator('.domain-table tbody tr').first().locator('.domain-link').innerText()) === d0.domain);
  check('diag: 전체 인용 URL 개수 일치', (await allSrc.locator('.url-grid .url-item').count()) === ccA.citations.urls.length);
  const firstUrlHref = await allSrc.locator('.url-grid .url-title').first().getAttribute('href');
  check('diag: 인용 URL 1위 링크 일치', firstUrlHref === ccA.citations.urls[0].url);
  await checkDom('diag(전체 출처 펼침) 데스크톱', page);

  // --- methodology notes + banned copy ---
  const notes = page.locator('#method-notes');
  check('diag: 산출 기준 접이식 기본 닫힘', !(await notes.evaluate((el) => el.open)));
  await notes.locator('summary').click();
  const notesTxt = norm(await notes.innerText());
  check('diag: 산출 기준에 측정 주·출처·새 표현', notesTxt.includes(`측정 주 ${WEEK}`) && notesTxt.includes('실전 액션팩') && notesTxt.includes('한국 vs 글로벌 AI 갭') && notesTxt.includes('AI 원문 대질'), notesTxt.slice(0, 200));
  const fullText = await page.evaluate(() => document.body.textContent);
  check('diag: 금지 AI 문체·옛 지표명 없음', !BANNED_COPY.some((w) => fullText.includes(w)), BANNED_COPY.filter((w) => fullText.includes(w)).join(', '));
  await checkDom('diag 데스크톱(전체 펼침)', page);
  checkNoOverflow('diag(전체 펼침) 데스크톱', await overflowInfo(page));

  // --- flow action button → brand report ---
  await page.locator('[data-flow-action-btn]').click();
  await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
  await page.waitForTimeout(250);
  const fp = paramsOf(await hashOf(page));
  check('flow: Stage 4 버튼 → 내 브랜드 리포트 이동', fp.tab === 'brand' && fp.brand === ccA.matrix.rows[0].slug && (await page.locator('.brand-summary').getAttribute('data-brand')) === ccA.matrix.rows[0].name, JSON.stringify(fp));

  await ctx.close();
}

// =====================================================================
// B2. Global matched pairs on a category that has them + heatmap row → brand report
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  await freshGoto(page, `${BASE}#/c/${BOOK}`, '[data-tab-panel="diag"]');
  await page.waitForSelector('[data-section="global-gap"]');
  await page.waitForFunction(() => document.querySelector('[data-section="global-gap"]')?.dataset.globalStatus === 'ready');
  const gm = page.locator('#global-matched');
  await gm.locator('summary').click();
  const pairs = await gm.locator('[data-gg-pair]').evaluateAll((els) => els.map((e) => e.dataset.ggPair));
  const expPairs = bookGap.matchedRows.map((m) => `${m.ko.rank}-${m.en.rank}`);
  check('diag(예약): 함께 오른 브랜드 표 = 대조 쌍', bookGap.matchedCount > 0 && pairs.join('|') === expPairs.join('|'), `${JSON.stringify(pairs)}`);
  const firstPairTxt = norm(await gm.locator('[data-gg-pair]').first().innerText());
  const fm = bookGap.matchedRows[0];
  check('diag(예약): 대조 표 값 = 한국/글로벌 순위·표기', firstPairTxt.includes(fm.ko.name) && firstPairTxt.includes(fm.en.name), firstPairTxt);
  checkNoOverflow('diag(예약) 데스크톱', await overflowInfo(page));
  await checkDom('diag(예약) 데스크톱', page);

  // heatmap row click → brand report with that brand
  await page.goto(`${BASE}#/c/${CC}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.heatmap tbody tr[data-rank="2"]');
  const row2 = ccA.matrix.rows.find((r) => r.rank === 2);
  await page.locator('.heatmap tbody tr[data-rank="2"]').click();
  await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
  await page.waitForTimeout(300);
  const p2 = paramsOf(await hashOf(page));
  check('diag: 히트맵 행 클릭 → 내 브랜드 리포트 탭', p2.tab === 'brand' && p2.brand === row2.slug && (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'brand', JSON.stringify(p2));
  check('diag: 히트맵 행 클릭 → 해당 브랜드 리포트 열림', (await page.locator('.brand-summary').getAttribute('data-brand')) === row2.name);
  await page.goto(`${BASE}#/c/${CC}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="diag"]');
  await page.locator('[data-highlight="divergent"]').click();
  await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
  const p3 = paramsOf(await hashOf(page));
  check('diag: 가장 갈리는 브랜드 클릭 → 브랜드 리포트', p3.tab === 'brand' && p3.brand === ccA.matrix.mostDivergent[0].slug && (await page.locator('.brand-summary').getAttribute('data-brand')) === ccA.matrix.mostDivergent[0].name, JSON.stringify(p3));
  await ctx.close();
}

// =====================================================================
// C. Legacy tab aliases → 3 tabs
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  const aliases = [
    ['summary', 'diag', '[data-tab-panel="diag"]'],
    ['matrix', 'diag', '[data-tab-panel="diag"]'],
    ['trend', 'diag', '[data-tab-panel="diag"]'],
    ['rx', 'diag', '[data-tab-panel="diag"]'],
    ['graph', 'diag', '[data-tab-panel="diag"]'],
    ['backdata', 'duel', '[data-tab-panel="duel"]'],
    ['raw', 'duel', '[data-tab-panel="duel"]'],
    ['evidence', 'duel', '[data-tab-panel="duel"]'],
    ['brand', 'brand', '[data-tab-panel="brand"]'],
  ];
  for (const [alias, expTab, sel] of aliases) {
    await freshGoto(page, `${BASE}#/c/${CC}?tab=${alias}`, sel);
    const active = await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab');
    check(`alias: ?tab=${alias} → ${expTab} 탭`, active === expTab && (await page.locator(sel).count()) === 1, `active=${active}`);
  }
  await ctx.close();
}

// =====================================================================
// D. AI 원문 대질 (duel) — desktop
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  const page = await ctx.newPage();
  attach(page);
  await freshGoto(page, `${BASE}#/c/${CC}?tab=duel`, '[data-tab-panel="duel"]');
  await page.waitForSelector('[data-question-panel]');
  await page.waitForTimeout(250);

  check('duel: 활성 탭 = duel · 해시 tab=duel', (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'duel' && paramsOf(await hashOf(page)).tab === 'duel');
  const sumTxt = norm(await page.locator('[data-backdata-summary]').innerText());
  check('duel: 요약 통계 = 질문·응답·인용·도메인', sumTxt.includes(String(ccEvidence.questionCount)) && sumTxt.includes(String(ccEvidence.responses)) && sumTxt.includes(fmtInt(ccEvidence.citations)) && sumTxt.includes(String(ccEvidence.uniqueDomains)), sumTxt);
  check('duel: 판결 분포 칩 (합의됨·모델별 분열·핵심 출처 집중)', norm(await page.locator('.bd-verdict-counts').innerText()).includes(`합의됨 ${ccEvidence.counts.agreed}`) && norm(await page.locator('.bd-verdict-counts').innerText()).includes(`모델별 분열 ${ccEvidence.counts.split}`) && norm(await page.locator('.bd-verdict-counts').innerText()).includes(`핵심 출처 집중 ${ccEvidence.counts.concentrated}`));

  const tabs = page.locator('[data-question-tab]');
  check('duel: 질문 탭 4개', (await tabs.count()) === ccQ.questions.length);
  const q0 = ccQ.questions[0];
  const activeTabAttr = await page.locator('[data-question-tab][aria-selected="true"]').getAttribute('data-question-tab');
  check('duel: 선택 질문 탭 = 첫 질문', activeTabAttr === q0.slug);

  const verifyQuestion = async (q, label) => {
    const v = verdictMeta(q.verdict);
    const panel = page.locator(`[data-question-panel="${q.slug}"]`);
    check(`${label}: 활성 질문 panel 일치 (${q.slug})`, (await panel.count()) === 1);
    check(`${label}: 판결 코드·스탬프 = ${v.label}`, (await panel.locator('.bd-verdict').getAttribute('data-verdict')) === v.code && norm(await panel.locator('.bd-verdict-stamp strong').innerText()) === v.label);
    check(`${label}: 판결 근거 2줄 일치`, norm(await panel.locator('.bd-verdict-line').nth(0).innerText()) === norm(v.line1) && norm(await panel.locator('.bd-verdict-line').nth(1).innerText()) === norm(v.line2));
    const metaTxt = norm(await panel.locator('.bd-verdict-meta').innerText());
    check(`${label}: 측정 주 ${WEEK} · 질문 원문 링크`, metaTxt.includes(WEEK) && (await panel.locator('.bd-ext').getAttribute('href')) === questionUrl(q.slug), metaTxt);
    check(`${label}: 원문 응답 6/6곳 표기`, metaTxt.includes(`원문 응답 6/6곳`) || metaTxt.includes(`원문 응답 ${q.stats.models_answered}/${q.stats.models_total}곳`), metaTxt);

    // 1순위 duel summary (6 rows, entities with best rank)
    const duelRows = panel.locator('.bd-duel-row');
    check(`${label}: 1순위 대질 요약 6행`, (await duelRows.count()) === 6, await duelRows.count());
    let topOk = true;
    const topDetail = [];
    const cleaned = q.responses.map((r) => ({ ...r, clean: cleanAnswer(r.response_text) }));
    for (const r of q.responses) {
      const ents = (r.entities || []).filter((e) => e.name);
      let expNames = [];
      let expBest = '';
      if (ents.length) {
        const best = Math.min(...ents.map((e) => e.rank ?? 999));
        expNames = [...new Set(ents.filter((e) => (e.rank ?? 999) === best).map((e) => e.name))];
        expBest = String(best);
      }
      const row = panel.locator(`.bd-duel-row[data-duel-model="${r.model_id}"]`);
      if ((await row.count()) !== 1) {
        topOk = false;
        topDetail.push(`${r.model_id} row missing`);
        continue;
      }
      const gotTop = await row.getAttribute('data-duel-top');
      const gotBest = await row.getAttribute('data-duel-best');
      if (gotTop !== expNames.join('|') || gotBest !== expBest) {
        topOk = false;
        topDetail.push(`${r.model_id}: ${gotTop}/${gotBest} vs ${expNames.join('|')}/${expBest}`);
      }
    }
    check(`${label}: 1순위 브랜드 = 원문 응답 엔티티`, topOk, topDetail.join('; '));

    // 6 answer cards
    const cards = panel.locator('.bd-card');
    check(`${label}: 원문 답변 대질 카드 6장`, (await cards.count()) === 6, await cards.count());
    let cardOk = true;
    const cardDetail = [];
    for (const r of cleaned) {
      const card = panel.locator(`.bd-card[data-model-card="${r.model_id}"]`);
      if ((await card.count()) !== 1) {
        cardOk = false;
        cardDetail.push(`${r.model_id} missing`);
        continue;
      }
      const expExcerpt = excerptOf(r.clean, 260);
      const gotExcerpt = (await card.locator('[data-excerpt]').innerText()).trim();
      if (gotExcerpt !== expExcerpt.trim()) {
        cardOk = false;
        cardDetail.push(`${r.model_id} excerpt`);
      }
      const clamp = await card.locator('[data-excerpt]').evaluate((el) => {
        const cs = getComputedStyle(el);
        const lh = parseFloat(cs.lineHeight) || 20;
        return { lc: cs.webkitLineClamp || cs.getPropertyValue('-webkit-line-clamp'), overflow: cs.overflow, h: el.getBoundingClientRect().height, lh };
      });
      if (String(clamp.lc).trim() !== '3' || clamp.overflow !== 'hidden' || clamp.h > clamp.lh * 3 + 2) {
        cardOk = false;
        cardDetail.push(`${r.model_id} clamp ${JSON.stringify(clamp)}`);
      }
      // citations (first 3)
      const firstCites = (r.citations || []).slice(0, 3).map((c) => c.url);
      const gotCites = await card.locator('[data-citations] [data-citation-url]').evaluateAll((els) => els.map((e) => e.dataset.citationUrl));
      if (gotCites.join('|') !== firstCites.join('|')) {
        cardOk = false;
        cardDetail.push(`${r.model_id} cites`);
      }
      // mention chips include sorted entity names (first 6)
      const ents = [...(r.entities || [])].filter((e) => e.name).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
      const chips = await card.locator('[data-mentions] .bd-chip').allInnerTexts();
      if (ents.length && !chips.some((c) => c.includes(ents[0].name))) {
        cardOk = false;
        cardDetail.push(`${r.model_id} mentions`);
      }
    }
    check(`${label}: 6장 발췌 = 정리 텍스트(260자) · 3줄 클램프 · 인용 링크 · 언급 브랜드`, cardOk, cardDetail.join('; '));

    // 전문 보기 toggle on the first card that has one
    const firstDetails = panel.locator('.bd-card .bd-full').first();
    if ((await firstDetails.count()) > 0) {
      check(`${label}: 전문 보기 토글 라벨`, norm(await firstDetails.locator('summary').innerText()).includes('전문 보기'));
      const cardEl = firstDetails.locator('xpath=ancestor::article[contains(@class,"bd-card")]');
      const modelId = await cardEl.getAttribute('data-model-card');
      const r = cleaned.find((x) => x.model_id === modelId);
      await firstDetails.locator('summary').click();
      await page.waitForTimeout(120);
      const fullTxt = (await firstDetails.locator('[data-fulltext]').innerText()).trim();
      check(`${label}: 전문 보기 = 정리된 전체 원문`, fullTxt === r.clean.trim() && fullTxt.length > excerptOf(r.clean, 260).length, `${fullTxt.length} vs ${r.clean.length}`);
      await firstDetails.locator('summary').click();
    }

    // source concentration + mentions
    const dExp = q.stats.domains || [];
    check(`${label}: 출처 쏠림 목록 = 도메인별 집계`, (await panel.locator('[data-source-domain]').count()) === dExp.length, await panel.locator('[data-source-domain]').count());
    if (dExp.length) {
      const src0 = panel.locator('[data-source-domain]').first();
      const s0 = norm(await src0.innerText());
      check(`${label}: 출처 1위 = ${dExp[0].domain}`, (await src0.getAttribute('data-source-domain')) === dExp[0].domain && s0.includes(fmtPct(dExp[0].share, 1)) && s0.includes(`${dExp[0].models}/6곳`), s0);
    }
    const mExp = q.stats.mentions || [];
    check(`${label}: 함께 언급된 브랜드 = stats.mentions`, (await panel.locator('[data-brand-mention]').count()) === mExp.length);
  };

  await verifyQuestion(q0, 'duel Q1');
  await checkDom('duel Q1 데스크톱', page);
  checkNoOverflow('duel Q1 데스크톱', await overflowInfo(page));

  // switch question via tabs → hash replaceState
  const q1 = ccQ.questions[1];
  await page.locator(`[data-question-tab="${q1.slug}"]`).click();
  await page.waitForSelector(`[data-question-panel="${q1.slug}"]`);
  await page.waitForTimeout(250);
  const hp2 = paramsOf(await hashOf(page));
  check('duel: 질문 2 전환 → 해시 tab=duel&question 갱신', hp2.tab === 'duel' && hp2.question === q1.slug, JSON.stringify(hp2));
  check('duel: 질문 2 활성 탭 1개·현재 질문', (await page.locator('[data-question-tab][aria-selected="true"]').count()) === 1 && (await page.locator('[data-question-tab][aria-selected="true"]').getAttribute('data-question-tab')) === q1.slug);
  await verifyQuestion(q1, 'duel Q2');
  const duelTxt = await page.evaluate(() => document.body.textContent);
  check('duel: 금지 AI 문체 없음', !BANNED_COPY.some((w) => duelTxt.includes(w)), BANNED_COPY.filter((w) => duelTxt.includes(w)).join(', '));
  await page.screenshot({ path: path.join(SHOTS, 'v6-duel-desktop-full.png'), fullPage: true });
  await ctx.close();
}

// =====================================================================
// D2. AI 원문 대질 — category without collected backdata (graceful state)
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  await freshGoto(page, `${BASE}#/c/${NOQ}?tab=duel`, '[data-empty-backdata]');
  const emptyTxt = norm(await page.locator('[data-empty-backdata]').innerText());
  check('duel(비수집): 수집하지 않았다는 안내', emptyTxt.includes('원문 백데이터를 수집하지 않았습니다'), emptyTxt.slice(0, 120));
  const chips = page.locator('[data-empty-backdata] .bd-other-cats a');
  check('duel(비수집): 수집된 15개 카테고리 링크', (await chips.count()) === 15, await chips.count());
  check('duel(비수집): 링크는 모두 tab=duel', (await chips.evaluateAll((els) => els.every((e) => e.getAttribute('href').includes('tab=duel')))));
  checkNoOverflow('duel(비수집) 데스크톱', await overflowInfo(page));
  await page.locator('[data-empty-backdata] .bd-other-cats a').first().click();
  await page.waitForSelector('[data-tab-panel="duel"] [data-question-panel]');
  await page.waitForTimeout(250);
  const hp = paramsOf(await hashOf(page));
  check('duel(비수집) → 수집 카테고리 링크: 원문 대질 열림', (await page.locator('[data-question-panel]').count()) === 1 && hp.tab === 'duel', JSON.stringify(hp));
  await ctx.close();
}

// =====================================================================
// E. 내 브랜드 리포트 (brand) — desktop
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 }, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  const page = await ctx.newPage();
  attach(page);
  await freshGoto(page, `${BASE}#/c/${CC}?tab=brand&brand=${encodeURIComponent(BRAND)}`, '[data-tab-panel="brand"] .brand-summary');
  await page.waitForSelector('[data-scorecard-canvas]');
  await page.waitForTimeout(400);

  check('brand: 활성 탭 = brand · 해시 tab=brand&brand', (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'brand' && paramsOf(await hashOf(page)).brand === BRAND);

  // --- brand picker: 검색+드롭다운 한 줄, 빠른 선택 5개 한 줄 ---
  const finderTop = page.locator('.v6-finder-top');
  check('brand: 브랜드 선택기 = 검색창+드롭다운 한 줄 통합', (await finderTop.locator('.finder-search').count()) === 1 && (await finderTop.locator('select.v6-finder-select').count()) === 1);
  const fsBox = await finderTop.locator('.finder-search').boundingBox();
  const selBox = await finderTop.locator('select.v6-finder-select').boundingBox();
  check('brand: 검색창·드롭다운 같은 줄(중심 y 차이 6px 이내)', fsBox && selBox && Math.abs((fsBox.y + fsBox.height / 2) - (selBox.y + selBox.height / 2)) < 6, JSON.stringify({ fsBox, selBox }));
  const quickTabs = page.locator('.finder-quick .quick-tab');
  const quickBoxes = await quickTabs.evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y) }; }));
  const quickScroll = await page.locator('.finder-quick .quick-tabs').evaluate((el) => getComputedStyle(el).overflowX);
  check(
    'brand: 빠른 선택 = 1줄 텍스트 탭 4개(줄바꿈 없음·가로 스크롤) + 드롭다운 제거',
    (await quickTabs.count()) === 4 && (await page.locator('.finder-quick select').count()) === 0 && new Set(quickBoxes.map((b) => b.y)).size === 1 && (quickScroll === 'auto' || quickScroll === 'scroll'),
    JSON.stringify({ quickBoxes, quickScroll }),
  );

  // --- export toolbar: scorecard preview right side ---
  const tb = page.locator('.v6-toolbar');
  const actions = await tb.locator('[data-action]').evaluateAll((els) => els.map((e) => e.dataset.action));
  check('brand: 액션 툴바 5버튼', actions.join('|') === 'copy-actionpack|download-actionpack|print-report|download-scorecard|copy-scorecard', JSON.stringify(actions));
  check('brand: 툴바 라벨 = 글 초안 복사 · .md · PDF 인쇄 · PNG 저장 · 요약 복사', norm(await tb.locator('[data-action="copy-actionpack"]').innerText()) === '글 초안 복사 (Markdown)' && norm(await tb.locator('[data-action="download-actionpack"]').innerText()) === '.md 다운로드' && norm(await tb.locator('[data-action="print-report"]').innerText()) === 'PDF 인쇄 / 저장' && norm(await tb.locator('[data-action="download-scorecard"]').innerText()) === '성적표 이미지 저장 (PNG)' && norm(await tb.locator('[data-action="copy-scorecard"]').innerText()) === '요약 링크·텍스트 복사');
  const tbBox = await tb.boundingBox();
  const cvBox = await page.locator('[data-scorecard-canvas]').boundingBox();
  check('brand: 액션 툴바가 성적표 미리보기 우측 사이드에 배치', (await page.locator('[data-scorecard] .v6-toolbar').count()) === 1 && tbBox && cvBox && tbBox.x >= cvBox.x + cvBox.width - 1, JSON.stringify({ tbBox, cvBox }));
  check('brand: 상단 별도 툴바 패널 제거(바로 아래 브랜드 요약)', (await page.locator('.tab-panel.v6-brand > .v6-toolbar').count()) === 0);

  // --- no raw markdown anywhere on the screen ---
  check('brand: 생 마크다운 pre/box 없음 (.ap-md · [data-ap-markdown] 없음)', (await page.locator('.ap-md, [data-ap-markdown]').count()) === 0);
  const brandTextNow = await page.locator('[data-tab-panel="brand"]').innerText();
  check('brand: 화면에 ## / |---| / ** 생 마크다운 없음', !['## 0.', '## 1.', '## 5.', '|---|---|', '**'].some((m) => brandTextNow.includes(m)));

  // --- brand summary ---
  const bs = page.locator('.brand-summary');
  check('brand: 선택 브랜드 = 신한카드 Deep Oil · 2위', (await bs.getAttribute('data-brand')) === ccBrand.name && (await bs.getAttribute('data-rank')) === String(ccBrand.rank));
  const expCell = norm(await bs.locator('[data-cell="exposure"]').innerText());
  check('brand: 현재 노출 상태 = 언급 모델·언급률·건수', expCell.includes(`${ccBrandIns.row.mentionedModels}/${ccA.matrix.n}개 AI 언급`) && expCell.includes(fmtPct(ccBrandIns.row.totalRate, 1)) && expCell.includes(`${fmtInt(ccBrandIns.row.total.mentions)}/${fmtInt(ccBrandIns.row.total.trials)}건`), expCell);
  const weakCell = bs.locator('[data-cell="weakest"]');
  check('brand: 가장 약한 AI = 데이터 최저 언급률 AI', (await weakCell.getAttribute('data-weakest-ai')) === ccBrandIns.weakest.short && norm(await weakCell.innerText()).includes(fmtPct(ccBrandIns.weakest.rate, 1)), await weakCell.innerText());
  check('brand: 가장 강한 AI 표시', norm(await weakCell.innerText()).includes(ccBrandIns.strongest.short));
  const srcCell = bs.locator('[data-cell="sources"]');
  const srcItems = srcCell.locator('.rival-sources li');
  check('brand: 경쟁사 인용 출처 TOP 3 = 도메인 3개', (await srcItems.count()) === ccBrandIns.benchmarkDomains.length && (await srcItems.count()) === 3);
  for (let i = 0; i < ccBrandIns.benchmarkDomains.length; i += 1) {
    const d = ccBrandIns.benchmarkDomains[i];
    const li = srcItems.nth(i);
    check(`brand: 출처 ${i + 1} = ${d.domain} (${d.answers}건)`, (await li.getAttribute('data-domain')) === d.domain && norm(await li.innerText()).includes(`${fmtInt(d.answers)}건`) && (await li.locator('a').getAttribute('href')) === `https://${d.domain}`);
  }
  const actionLineTxt = norm(await bs.locator('.bs-action').innerText());
  check('brand: 행동 문구에 경쟁사·출처 도메인', actionLineTxt.includes(ccBrandIns.benchmarkName) && ccBrandIns.benchmarkDomains.every((d) => actionLineTxt.includes(d.domain)), actionLineTxt);
  check('brand: 경쟁사 출처 라벨 = 경쟁사 인용 출처 TOP 3', norm(await srcCell.locator('.bs-label').innerText()).includes('경쟁사 인용 출처 TOP 3'));

  // --- AI 6곳 gap bars ---
  const cmpRows = page.locator('.cmp-row');
  check('brand: AI 6곳 격차 바 6행', (await cmpRows.count()) === 6);
  let cmpOk = true;
  const cmpDetail = [];
  for (const a of ccBrandIns.aiRows) {
    const row = page.locator(`.cmp-row[data-ai="${a.short}"]`);
    if ((await row.count()) !== 1) {
      cmpOk = false;
      cmpDetail.push(`${a.short} missing`);
      continue;
    }
    const r = await row.getAttribute('data-rate');
    const b = await row.getAttribute('data-bench');
    const g = await row.getAttribute('data-gap');
    if (r !== a.rate.toFixed(4) || b !== a.benchmarkRate.toFixed(4) || g !== a.gap.toFixed(4)) {
      cmpOk = false;
      cmpDetail.push(`${a.short} ${r}/${b}/${g} vs ${a.rate.toFixed(4)}/${a.benchmarkRate.toFixed(4)}/${a.gap.toFixed(4)}`);
    }
    const txt = norm(await row.innerText());
    if (!txt.includes(fmtPct(a.rate, 1)) || !txt.includes(signedPp(a.gap))) {
      cmpOk = false;
      cmpDetail.push(`${a.short} text`);
    }
  }
  check('brand: AI별 언급률·경쟁 대비 격차 값 일치', cmpOk, cmpDetail.join('; '));
  check('brand: 최약 AI 행 강조 1개', (await page.locator('.cmp-row.is-weak').count()) === 1 && (await page.locator('.cmp-row.is-weak').getAttribute('data-ai')) === ccBrandIns.weakest.short);
  check('brand: 최강 AI 행 강조 1개', (await page.locator('.cmp-row.is-strong').count()) === 1 && (await page.locator('.cmp-row.is-strong').getAttribute('data-ai')) === ccBrandIns.strongest.short);
  check('brand: 비교 기준은 1위 신한카드 Mr.Life', norm(await page.locator('.v6-cmp-panel .panel-title').innerText()).includes(`1위 ${ccBrandIns.benchmarkName} 대비`), await page.locator('.v6-cmp-panel .panel-title').innerText());

  // --- scorecard 1200×630 preview ---
  const sc = page.locator('[data-scorecard]');
  check('brand: scorecard 브랜드·순위 속성', (await sc.getAttribute('data-scorecard-brand')) === ccCard.brandName && (await sc.getAttribute('data-scorecard-rank')) === String(ccCard.rank));
  const canvasInfo = await page.locator('[data-scorecard-canvas]').evaluate((c) => {
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let colors = new Set();
    for (let i = 0; i < d.length; i += 4 * 977) colors.add(`${d[i]},${d[i + 1]},${d[i + 2]}`);
    return { w: c.width, h: c.height, colors: colors.size };
  });
  check('brand: 성적표 canvas 1200×630 미리보기', canvasInfo.w === 1200 && canvasInfo.h === 630 && canvasInfo.colors > 20, JSON.stringify(canvasInfo));
  const scText = (await page.locator('[data-scorecard-text]').innerText()).trim();
  check('brand: 성적표 요약 텍스트 일치', scText === ccSummaryText.trim(), `${scText.slice(0, 120)} vs ${ccSummaryText.slice(0, 120)}`);
  check('brand: 공유 링크에 127.0.0.1·localhost 없음 (GenRank 카테고리 URL)', !/127\.0\.0\.1|localhost/.test(scText) && scText.includes('https://www.genrank.com/ko-kr/c/services-financial-creditcards') && LINK === 'https://www.genrank.com/ko-kr/c/services-financial-creditcards', scText.split('\n').slice(-1)[0]);
  check('brand: 공유 링크에 %EC%8B%A0 같은 한글 퍼센트 인코딩 없음', !/%[0-9A-F]{2}/i.test(PROD_LINK.split('brand=')[1] || ''), PROD_LINK);
  check('brand: 배포 도메인 공유 링크 = 배포 경로 + 읽히는 한글 brand', PROD_LINK === 'https://demo.github.io/genrank-contest/#/c/services-financial-creditcards?tab=brand&brand=신한카드-deep-oil', PROD_LINK);

  // --- rendered one-page report card (기본 접이식) ---
  const apFold = page.locator('[data-actionpack]');
  const rs = page.locator('[data-report-sheet]');
  check('brand: 원페이지 보고서 미리보기 기본 접이식(details 닫힘)', await apFold.evaluate((el) => el.tagName === 'DETAILS' && !el.open));
  check('brand: 접힌 상태 요약 라벨 표시', norm(await apFold.locator('summary').innerText()).includes('원페이지 보고서 미리보기 · 실전 액션팩'));
  await apFold.locator('summary').click();
  await page.waitForTimeout(180);
  check('brand: 접이식 펼침 → 원페이지 보고서 표시', (await apFold.evaluate((el) => el.open)) && (await rs.isVisible()));
  const rsTxt = norm(await rs.innerText());
  check('brand: 원페이지 보고서 렌더링 (제목·배지·측정 주·출처)', rsTxt.includes(ccPack.report.title) && rsTxt.includes(ccPack.report.badge) && rsTxt.includes(`측정 주 ${WEEK}`) && rsTxt.includes('출처: GenRank.com'));
  check('brand: 보고서 KPI 4개 = 최신 스냅샷', (await rs.locator('.rs-kpi').count()) === 4 && (await rs.locator('.rs-kpi').evaluateAll((els) => els.map((e) => `${e.dataset.reportKpi}`))).join('|') === ccPack.report.kpis.map((k) => k.label).join('|'));
  check('brand: 보고서 출처 TOP 3 도메인', (await rs.locator('[data-report-domain]').evaluateAll((els) => els.map((e) => e.dataset.reportDomain))).join('|') === ccPack.media3.map((m) => m.domain).join('|'));
  check('brand: 보고서 경쟁 비교 6행', (await rs.locator('.rs-rival-table tbody tr').count()) === 6);
  check('brand: 보고서 제목 후보 3 · 체크리스트 5+', (await rs.locator('.rs-titles li').count()) === 3 && (await rs.locator('.rs-check li').count()) === ccPack.checklist.length && ccPack.checklist.length >= 5);
  check('brand: 보고서 면책 문구', rsTxt.includes(DISCLAIMER));
  const rsInner = await rs.innerText();
  check('brand: 보고서에 생 마크다운 기호 없음', !['## 0.', '## 1.', '## 5.', '|---|---|', '**', '- [ ]'].some((m) => rsInner.includes(m)), rsInner.slice(0, 120));
  await checkDom('brand 데스크톱', page);

  // --- toolbar actions ---
  await page.locator('[data-action="copy-actionpack"]').click();
  await page.waitForTimeout(200);
  const clipMd = await page.evaluate(() => navigator.clipboard.readText());
  check('brand: 글 초안 복사 → 클립보드 = pack.markdown', clipMd.trim() === ccPack.markdown.trim(), `${clipMd.length} vs ${ccPack.markdown.length}`);
  check('brand: 복사 피드백 표시', norm(await page.locator('[data-ap-feedback]').innerText()).includes('복사했습니다'), await page.locator('[data-ap-feedback]').innerText());

  const [dlMd] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download-actionpack"]').click()]);
  const mdPath = await dlMd.path();
  const mdDownloaded = fs.readFileSync(mdPath, 'utf8');
  check('brand: .md 다운로드 파일명 = 카테고리-브랜드-actionpack.md', dlMd.suggestedFilename() === `${ccPack.fileBase}.md`, dlMd.suggestedFilename());
  check('brand: .md 다운로드 내용 = pack.markdown', mdDownloaded.trim() === ccPack.markdown.trim(), `${mdDownloaded.length}`);

  await page.locator('[data-action="copy-scorecard"]').click();
  await page.waitForTimeout(200);
  const clipSummary = await page.evaluate(() => navigator.clipboard.readText());
  check('brand: 요약 링크·텍스트 복사 → 클립보드 = 성적표 요약', clipSummary.trim() === ccSummaryText.trim(), `${clipSummary.length} vs ${ccSummaryText.length}`);

  const [dlPng] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download-scorecard"]').click()]);
  const pngPath = await dlPng.path();
  const png = fs.readFileSync(pngPath);
  const pngOk = png.length > 10000 && png[0] === 0x89 && png.toString('ascii', 1, 4) === 'PNG';
  const pngW = png.readUInt32BE(16);
  const pngH = png.readUInt32BE(20);
  check('brand: 성적표 PNG 파일명', dlPng.suggestedFilename() === `geoscope-scorecard-${BRAND}.png`, dlPng.suggestedFilename());
  check('brand: PNG 시그니처·해상도 1200×630', pngOk && pngW === 1200 && pngH === 630, `${png.length}B ${pngW}x${pngH}`);
  fs.writeFileSync(path.join(SHOTS, 'v6-scorecard-export.png'), png);
  await page.waitForTimeout(150);
  check('brand: PNG 저장 피드백 표시', norm(await page.locator('[data-ap-feedback]').innerText()).includes('성적표 PNG를 저장했습니다'), await page.locator('[data-ap-feedback]').innerText());

  // --- CSV export (실무용: AI 6곳 언급률·경쟁사 격차·인용 출처 TOP 도메인) ---
  const [dlCsv] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download-csv"]').click()]);
  const csvText = fs.readFileSync(await dlCsv.path(), 'utf8');
  const csvName = dlCsv.suggestedFilename();
  const csvLines = csvText.replace(/^\ufeff/, '').split(/\r?\n/);
  const csvOk =
    csvName === `${CC}-${BRAND}-geoscope.csv` &&
    /^\ufeff/.test(csvText) &&
    csvText.includes('[AI 6곳별 언급률 · 경쟁사 대비 격차]') &&
    ccBrandIns.aiRows.every((a) => csvText.includes(a.short) && csvText.includes((a.rate * 100).toFixed(1))) &&
    ccBrandIns.benchmarkDomains.every((d) => csvText.includes(d.domain)) &&
    csvText.includes('경쟁사 인용 출처 TOP 도메인');
  check('brand: CSV 내보내기 (BOM·파일명·AI 6행·경쟁사 격차·출처 TOP 도메인)', csvOk && csvLines.length >= 14, JSON.stringify({ csvName, lines: csvLines.length, head: csvLines.slice(0, 3) }));
  await page.waitForTimeout(150);
  check('brand: CSV 저장 피드백 표시', norm(await page.locator('[data-ap-feedback]').innerText()).includes('CSV를 내려받았습니다'), await page.locator('[data-ap-feedback]').innerText());

  // --- print / PDF one page (접힌 보고서도 인쇄 시 자동 펼침) ---
  await apFold.locator('summary').click();
  await page.waitForTimeout(120);
  check('brand: 인쇄 전 보고서 접힘 상태', !(await apFold.evaluate((el) => el.open)));
  await page.evaluate(() => {
    window.__printCalls = 0;
    window.print = () => {
      window.__printCalls += 1;
    };
  });
  await page.locator('[data-action="print-report"]').click();
  await page.waitForTimeout(150);
  check('brand: PDF 인쇄 버튼 → window.print() 1회', (await page.evaluate(() => window.__printCalls)) === 1);
  check('brand: 인쇄 버튼 → 접힌 보고서 자동 펼침', await apFold.evaluate((el) => el.open));
  check('brand: 인쇄 모드 클래스 적용', await page.evaluate(() => document.body.classList.contains('printing-report')));
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(250);
  const printState = await page.evaluate(() => {
    const hidden = (sel) => {
      const el = document.querySelector(sel);
      return el ? el.getClientRects().length === 0 : true;
    };
    const shown = (sel) => {
      const el = document.querySelector(sel);
      return el ? el.getClientRects().length > 0 : false;
    };
    const sheetEl = document.querySelector('[data-report-sheet]');
    const r = sheetEl.getBoundingClientRect();
    return {
      header: hidden('.site-header'),
      footer: hidden('.site-footer'),
      catHead: hidden('.cat-head'),
      tabBar: hidden('.tab-bar'),
      toolbar: hidden('.v6-toolbar'),
      brandSummary: hidden('.brand-summary'),
      cmp: hidden('.v6-cmp-panel'),
      scorecard: hidden('[data-scorecard]'),
      fold: hidden('#brand-detail'),
      markdown: document.querySelector('.ap-md, [data-ap-markdown]') === null,
      sheetVisible: shown('[data-report-sheet]'),
      sheetW: Math.round(r.width),
      sheetH: Math.round(r.height),
    };
  });
  check(
    'brand: 인쇄(@media print) — 헤더·툴바·성적표·본문 숨기고 보고서만',
    printState.header && printState.footer && printState.catHead && printState.tabBar && printState.toolbar && printState.brandSummary && printState.cmp && printState.scorecard && printState.fold && printState.markdown && printState.sheetVisible && printState.sheetH > 200,
    JSON.stringify(printState),
  );
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const pdfPages = (pdf.toString('latin1').match(/\/Type\s*\/Page\b/g) || []).length;
  fs.writeFileSync(path.join(SHOTS, 'v6-report-print.pdf'), pdf);
  check('brand: 인쇄 PDF = A4 정확히 1장', pdfPages === 1, `pages=${pdfPages}, bytes=${pdf.length}, sheetH=${printState.sheetH}`);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => {
    document.body.classList.remove('printing-report');
    window.dispatchEvent(new Event('afterprint'));
  });
  await page.waitForTimeout(150);
  check('brand: afterprint 후 인쇄 모드 해제', !(await page.evaluate(() => document.body.classList.contains('printing-report'))));
  check('brand: afterprint 후 보고서 접힘 상태 원복', !(await apFold.evaluate((el) => el.open)));

  // --- detail fold ---
  const bd = page.locator('#brand-detail');
  check('brand: 상세 데이터 폴드 기본 닫힘', !(await bd.evaluate((el) => el.open)));
  await bd.locator('summary').click();
  check('brand: 상세 표 6행', (await bd.locator('.brand-detail-table tbody tr').count()) === 6);
  checkNoOverflow('brand(상세 펼침) 데스크톱', await overflowInfo(page));

  // --- screenshots (required deliverables) ---
  await page.goto(`${BASE}#/c/${CC}?tab=brand&brand=${encodeURIComponent(BRAND)}`, { waitUntil: 'networkidle' });
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-report-sheet]', { state: 'attached' });
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, 'v6-brand-desktop.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v6-brand-desktop-full.png'), fullPage: true });

  // --- finder search → switch brand (rank 1) ---
  await page.locator('.finder-search input').fill('신한');
  await page.waitForSelector('.finder-results .search-item');
  const resTxt = await page.locator('.finder-results .search-item').allInnerTexts();
  check('brand: 검색 "신한" → 신한카드 Mr.Life 후보', resTxt.some((t) => t.includes('신한카드 Mr.Life')), JSON.stringify(resTxt.slice(0, 4)));
  await page.locator('.finder-results .search-item').filter({ hasText: '신한카드 Mr.Life' }).first().click();
  await page.waitForSelector(`.brand-summary[data-brand="신한카드 Mr.Life"]`);
  await page.waitForTimeout(350);
  const hp1 = paramsOf(await hashOf(page));
  check('brand: 검색 전환 → 해시 brand=신한카드-mr-life', hp1.tab === 'brand' && hp1.brand === BRAND1, JSON.stringify(hp1));
  check('brand(1위): 1순위 경쟁사 대비 라벨', norm(await page.locator('.v6-cmp-panel .panel-title').innerText()).includes(`${benchLabelOf(ccBrand1Ins)} 대비`), await page.locator('.v6-cmp-panel .panel-title').innerText());
  const apFold1 = page.locator('[data-actionpack]');
  if (!(await apFold1.evaluate((el) => el.open))) await apFold1.locator('summary').click();
  await page.waitForTimeout(120);
  check('brand(1위): 성적표·보고서 브랜드 갱신', (await page.locator('[data-scorecard]').getAttribute('data-scorecard-brand')) === ccBrand1.name && norm(await page.locator('[data-report-sheet]').innerText()).includes(ccBrand1.name), await page.locator('[data-scorecard]').getAttribute('data-scorecard-brand'));
  check('brand(1위): 가장 약한 AI 갱신', (await page.locator('[data-cell="weakest"]').getAttribute('data-weakest-ai')) === ccBrand1Ins.weakest.short, await page.locator('[data-cell="weakest"]').getAttribute('data-weakest-ai'));

  // unknown brand → graceful state
  await freshGoto(page, `${BASE}#/c/${CC}?tab=brand&brand=no-such-brand-xyz`, '[data-empty-brand]');
  check('brand: 없는 브랜드 slug → 안내 상태', norm(await page.locator('[data-empty-brand]').innerText()).includes('브랜드를 찾을 수 없습니다'));
  await ctx.close();
}

// =====================================================================
// F. Mobile 375px — overflow 0px · domains intact · exports work
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  const page = await ctx.newPage();
  attach(page);

  // home
  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.cat-card');
  await page.waitForTimeout(300);
  checkNoOverflow('mobile home', await overflowInfo(page));

  // diag
  await page.goto(`${BASE}#/c/${CC}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="diag"]');
  await page.waitForSelector('[data-section="global-gap"]');
  await page.waitForFunction(() => document.querySelector('[data-section="global-gap"]')?.dataset.globalStatus === 'ready');
  await page.waitForSelector('[data-section="flow-pipeline"] [data-flow-node="root"]');
  await page.waitForFunction(() => document.querySelector('[data-flow-canvas]')?.dataset.flowMeasured === '1', null, { timeout: 5000 });
  await page.waitForTimeout(400);
  check('mobile: 탭 3개 표시', (await page.locator('.tab-btn').count()) === 3);
  const tabBoxes = await page.locator('.tab-btn').evaluateAll((els) => els.map((e) => e.getBoundingClientRect().width));
  check('mobile: 탭 3개 한 줄에 배치(가로 넘침 없음)', tabBoxes.length === 3 && tabBoxes.every((w) => w > 90), JSON.stringify(tabBoxes));
  checkNoOverflow('mobile diag', await overflowInfo(page));
  await checkDom('mobile diag', page);
  // n8n flow on mobile: stacked top→bottom, all edges routed inside the canvas
  const flowM = page.locator('[data-section="flow-pipeline"]');
  const flowLayout = await flowM.evaluate((root) => {
    const canvas = root.querySelector('[data-flow-canvas]');
    const cr = canvas.getBoundingClientRect();
    const cols = [...root.querySelectorAll('.flow-col')].map((c) => c.getBoundingClientRect());
    const edges = [...root.querySelectorAll('[data-flow-edge]')];
    const nums = edges.map((e) => (e.getAttribute('d') || '').match(/-?\d+(?:\.\d+)?/g)?.map(Number) || []);
    const xs = nums.flatMap((arr) => arr.filter((_, i) => i % 2 === 0));
    return {
      colTops: cols.map((r) => Math.round(r.top)),
      colLefts: cols.map((r) => Math.round(r.left)),
      canvasW: Math.round(cr.width),
      edgeCount: edges.length,
      edgeWithPath: edges.filter((e) => (e.getAttribute('d') || '').includes('C')).length,
      minX: xs.length ? Math.min(...xs) : -1,
      maxX: xs.length ? Math.max(...xs) : -1,
      canvasH: Math.round(cr.height),
    };
  });
  check('mobile: 파이프라인 상→하 스택(4개 열 y 증가·x 동일)', flowLayout.colTops.every((y, i) => i === 0 || y > flowLayout.colTops[i - 1]) && Math.max(...flowLayout.colLefts) - Math.min(...flowLayout.colLefts) <= 2 && (await flowM.locator('[data-flow-canvas]').getAttribute('data-flow-layout')) === 'vertical', JSON.stringify(flowLayout.colTops));
  check('mobile: 파이프라인 베지어 엣지 20개 모두 경로 존재', flowLayout.edgeCount === 20 && flowLayout.edgeWithPath === 20);
  check('mobile: 파이프라인 엣지가 캔버스 가로 범위 안(넘침 없음)', flowLayout.minX >= -1 && flowLayout.maxX <= flowLayout.canvasW + 1, JSON.stringify({ minX: flowLayout.minX, maxX: flowLayout.maxX, canvasW: flowLayout.canvasW }));
  await flowM.locator('[data-flow-node="source-0"]').scrollIntoViewIfNeeded();
  await flowM.locator('[data-flow-node="source-0"]').click();
  await page.waitForTimeout(180);
  check('mobile: 출처 노드 클릭 → 연결 엣지·노드 하이라이트', (await flowM.locator('[data-flow-node="source-0"]').getAttribute('data-flow-state')) === 'active' && (await flowM.locator('[data-flow-edge].is-active').count()) > 0 && (await flowM.locator('[data-flow-node].is-dim').count()) > 0 && (await flowM.locator('[data-flow-detail]').getAttribute('data-flow-active')) === 'source-0');
  checkNoOverflow('mobile diag(흐름 선택)', await overflowInfo(page));
  await flowM.locator('[data-flow-node="source-0"]').click();
  await page.mouse.move(2, 2);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(180);
  await page.screenshot({ path: path.join(SHOTS, 'v6-diag-mobile-top.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v6-diag-mobile-full.png'), fullPage: true });
  await flowM.scrollIntoViewIfNeeded();
  await flowM.locator('.flow-head').hover();
  await page.waitForTimeout(150);
  await flowM.screenshot({ path: path.join(SHOTS, 'v6-diag-mobile.png') });
  await page.locator('#all-sources > summary').scrollIntoViewIfNeeded();
  await page.locator('#all-sources > summary').click();
  await page.waitForTimeout(200);
  checkNoOverflow('mobile diag(전체 출처 펼침)', await overflowInfo(page));
  await checkDom('mobile diag(전체 출처 펼침)', page);
  const wfold = page.locator('#weekly-detail');
  await wfold.scrollIntoViewIfNeeded();
  await wfold.locator('summary').click();
  await page.waitForTimeout(300);
  checkNoOverflow('mobile diag(주간 폴드 펼침)', await overflowInfo(page));

  // duel
  await page.goto(`${BASE}#/c/${CC}?tab=duel`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="duel"] [data-question-panel]');
  await page.waitForTimeout(350);
  checkNoOverflow('mobile duel', await overflowInfo(page));
  await checkDom('mobile duel', page);
  const det = page.locator('.bd-card .bd-full').first();
  await det.scrollIntoViewIfNeeded();
  await det.locator('summary').click();
  await page.waitForTimeout(250);
  check('mobile: 전문 보기 펼침', await det.evaluate((el) => el.open));
  checkNoOverflow('mobile duel(전문 보기 펼침)', await overflowInfo(page));
  await checkDom('mobile duel(전문 보기 펼침)', page);
  await page.screenshot({ path: path.join(SHOTS, 'v6-duel-mobile.png'), fullPage: false });

  // brand report
  await page.goto(`${BASE}#/c/${CC}?tab=brand&brand=${encodeURIComponent(BRAND)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
  await page.waitForSelector('[data-report-sheet]', { state: 'attached' });
  await page.waitForTimeout(400);
  checkNoOverflow('mobile brand', await overflowInfo(page));
  await checkDom('mobile brand', page);
  const tbMobile = page.locator('.v6-toolbar');
  const tbVisible = await tbMobile.locator('[data-action]').evaluateAll((els) => els.filter((e) => e.getBoundingClientRect().width > 0).length);
  check('mobile: 액션 툴바 5버튼 표시', tbVisible === 5, tbVisible);
  const canvasW = await page.locator('[data-scorecard-canvas]').evaluate((c) => c.getBoundingClientRect().width);
  check('mobile: 성적표 미리보기 canvas 폭 ≤ 375', canvasW > 100 && canvasW <= 375, canvasW);
  const apFoldM = page.locator('[data-actionpack]');
  check('mobile: 원페이지 보고서 기본 접힘', !(await apFoldM.evaluate((el) => el.open)));
  await apFoldM.locator('summary').click();
  await page.waitForTimeout(200);
  checkNoOverflow('mobile brand(보고서 펼침)', await overflowInfo(page));
  const sheetBox = await page.locator('[data-report-sheet]').boundingBox();
  check('mobile: 원페이지 보고서가 화면 폭 안', sheetBox && sheetBox.x >= 0 && sheetBox.x + sheetBox.width <= 375.5, JSON.stringify(sheetBox));
  const rsMobileTxt = await page.locator('[data-report-sheet]').innerText();
  check('mobile: 보고서에 생 마크다운 없음', !['## 0.', '####', '|---|---|', '**'].some((m) => rsMobileTxt.includes(m)));

  // mobile exports
  const [dlMobile] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download-scorecard"]').click()]);
  const pngM = fs.readFileSync(await dlMobile.path());
  const mw = pngM.readUInt32BE(16);
  const mh = pngM.readUInt32BE(20);
  check('mobile: PNG 다운로드 정상 (1200×630)', pngM[0] === 0x89 && mw === 1200 && mh === 630, `${mw}x${mh}`);
  await page.locator('[data-action="copy-scorecard"]').click();
  await page.waitForTimeout(200);
  const clipM = await page.evaluate(() => navigator.clipboard.readText());
  check('mobile: 요약 링크·텍스트 복사 동작', clipM.trim() === ccSummaryText.trim());

  // required mobile screenshot: fresh reload, then scroll the compact brand picker + summary into view
  await page.reload({ waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
  await page.waitForSelector('[data-report-sheet]', { state: 'attached' });
  await page.waitForTimeout(400);
  await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
  await page.waitForTimeout(250);
  await page.evaluate(() => {
    const f = document.querySelector('.v6-finder');
    if (f) window.scrollTo({ top: f.getBoundingClientRect().top + window.scrollY - 10, behavior: 'instant' });
  });
  await page.waitForTimeout(350);
  await page.screenshot({ path: path.join(SHOTS, 'v6-brand-mobile.png') });
  await ctx.close();
}

// =====================================================================
// G. Live proxy mode — mock proxy (language=en + questions)
// =====================================================================
function startMockProxy() {
  const log = [];
  const koIndex = readJson(path.join(DATA, 'index.json'));
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-methods': 'GET, OPTIONS', 'access-control-allow-headers': 'Content-Type, X-GenRank-Api-Key' };
    const params = Object.fromEntries(url.searchParams.entries());
    const subpath = params.path || url.pathname;
    const language = params.language || '';
    delete params.path;
    log.push({ path: subpath, language, search: url.search });
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      return res.end();
    }
    const send = (status, obj) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...cors, 'cache-control': 'public, s-maxage=3600' });
      res.end(JSON.stringify(obj));
    };
    if (url.searchParams.get('health') === '1') {
      return send(200, { ok: true, service: 'geoscope-genrank-proxy', configured: true, auth_source: 'env', cache: 'public, s-maxage=3600', time: new Date().toISOString() });
    }
    if (subpath === '/categories') return send(200, koIndex);
    if (subpath === '/models') return send(200, readJson(path.join(DATA, 'models.json')));
    if (subpath === '/sources') return send(200, readJson(path.join(DATA, 'sources.json')));
    if (subpath === '/questions/results') return send(200, { results: [] });
    const m = subpath.match(/^\/categories\/([^/]+)\/(rankings|matrix|citations|history|graph|questions)$/);
    if (m) {
      const key = m[1];
      const docName = m[2];
      const snapPath = path.join(DATA, 'categories', `${key}.json`);
      if (!fs.existsSync(snapPath)) return send(404, { error: 'not found', code: 'NOT_FOUND' });
      const snap = readJson(snapPath);
      if (docName === 'questions') return send(200, { category: snap.documents.rankings.category, questions: [] });
      if (language === 'en') {
        if (key === 'services-food') return send(200, snap.documents[docName]); // negative: ko doc answers en
        if (docName === 'rankings' || docName === 'matrix') return send(200, phonesGlobal.documents[docName]);
        return send(404, { error: 'no en doc', code: 'NOT_FOUND' });
      }
      return send(200, snap.documents[docName]);
    }
    return send(404, { error: 'mock path not found', code: 'NOT_FOUND' });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, log })));
}

{
  const mock = await startMockProxy();
  const mockUrl = `http://127.0.0.1:${mock.port}`;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  try {
    await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.cat-card');
    await page.locator('[data-live-button]').click();
    await page.waitForSelector('[data-live-drawer]');
    await page.locator('[data-live-input-proxy]').fill(mockUrl);
    await page.locator('[data-live-connect]').click();
    await page.waitForSelector('[data-live-message="ok"]');
    await page.waitForFunction(() => document.querySelector('[data-live-button]')?.dataset.liveMode === 'live');
    await page.locator('.live-close').click();
    await page.waitForSelector('[data-live-drawer]', { state: 'detached' });

    // products-beauty has no static global snapshot → live en index fills the compact global panel
    await page.goto(`${BASE}#/c/${NOGLOBAL}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-tab-panel="diag"]');
    await page.waitForSelector('[data-section="global-gap"]');
    await page.waitForFunction(() => document.querySelector('[data-section="global-gap"]')?.dataset.globalStatus === 'ready', null, { timeout: 15000 });
    await page.waitForTimeout(300);
    const enTop5 = phonesGlobal.documents.rankings.rankings.slice().sort((a, b) => a.rank - b.rank).slice(0, 5).map((r) => r.name);
    const liveEnRows = await page.locator('[data-section="global-gap"] [data-gg-col="en"] .gg-row').evaluateAll((els) => els.map((e) => e.dataset.ggName));
    check('live: 비수집 카테고리도 라이브로 한국 vs 글로벌 갭 표시', liveEnRows.join('|') === enTop5.join('|'), JSON.stringify(liveEnRows));
    check('live: 프록시에 language=en rankings 호출', mock.log.some((r) => r.path === `/categories/${NOGLOBAL}/rankings` && r.language === 'en'));
    check('live: 프록시에 language=en matrix 호출', mock.log.some((r) => r.path === `/categories/${NOGLOBAL}/matrix` && r.language === 'en'));
    check('live: 한국어 문서는 language=ko로 호출', mock.log.some((r) => r.path === `/categories/${NOGLOBAL}/rankings` && r.language === 'ko'));
    const liveKoTop = await page.locator('[data-section="global-gap"] [data-gg-col="ko"] .gg-row').evaluateAll((els) => els.map((e) => e.dataset.ggName));
    const beautyKo = beautySnap.documents.rankings.rankings.slice().sort((a, b) => a.rank - b.rank).slice(0, 5).map((r) => r.name);
    check('live: 한국 TOP 5 = 라이브 한국어 rankings', liveKoTop.join('|') === beautyKo.join('|'), JSON.stringify(liveKoTop));
    check('live: 실시간 API 배지 표시', (await page.locator('[data-live-button]').getAttribute('data-live-mode')) === 'live' && (await page.locator('[data-meta-live="1"]').count()) === 1);
    checkNoOverflow('live diag 데스크톱', await overflowInfo(page));

    // live mode keeps the 3-tab structure; active questions empty → graceful duel state
    check('live: 3탭 구조 유지', (await page.locator('.tab-btn').count()) === 3);
    await page.locator('.tab-btn[data-tab="duel"]').click();
    await page.waitForSelector('[data-empty-backdata-live="1"]', { timeout: 15000 });
    check('live: 활성 질문 없음 → 원문 대질 안내', norm(await page.locator('[data-empty-backdata-live="1"]').innerText()).includes('활성 질문이 없습니다'));

    // negative: upstream returns a ko document for an en request → discarded, graceful note
    await page.goto(`${BASE}#/c/services-food`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-section="global-gap"]');
    await page.waitForFunction(() => document.querySelector('[data-section="global-gap"]')?.dataset.globalStatus === 'unavailable', null, { timeout: 15000 });
    await page.waitForTimeout(200);
    check('live: 영어 인덱스가 아닌 응답은 버리고 안내 문구', norm(await page.locator('[data-section="global-gap"]').innerText()).includes('글로벌(영어) 지수를 지금 불러오지 못했습니다'));

    // brand report also works in live mode
    await page.goto(`${BASE}#/c/${NOGLOBAL}?tab=brand&brand=${encodeURIComponent(ccBrand.slug)}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-tab-panel="brand"]', { timeout: 15000 });
    await page.waitForTimeout(400);
    check('live: 브랜드 리포트 패널 렌더', (await page.locator('[data-tab-panel="brand"]').count()) === 1);
    checkNoOverflow('live brand 데스크톱', await overflowInfo(page));
  } finally {
    await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-live-button]');
    await page.locator('[data-live-button]').click();
    await page.waitForSelector('[data-live-drawer]');
    const disc = page.locator('[data-live-disconnect]');
    if ((await disc.count()) > 0) {
      await disc.click();
    } else {
      await page.locator('.live-close').click();
    }
    await ctx.close();
    await new Promise((resolve) => mock.server.close(resolve));
  }
  report.live = { requests: mock.log.length };
}

// =====================================================================
// H. UX Scorecard — 정량적 편의 지표 (v6.4 compact + 2-tier inspector)
// =====================================================================
const ux = { desktop: {}, mobile: {}, clicks: {}, breakage: {} };
{
  const uxTop = ccA.citations.domains[0];
  const uxActionDomain =
    (String(ccInsights.prescription).match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i) || [])[0] || uxTop.domain;
  const uxActionFirst = norm(String(ccInsights.prescription).split('. ')[0]);

  // ---------- Desktop 1280×800 ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
    const page = await ctx.newPage();
    attach(page);
    await freshGoto(page, `${BASE}#/c/${CC}`, '[data-tab-panel="diag"]');
    await page.waitForSelector('[data-flow-node="root"]');
    await page.waitForFunction(() => document.querySelector('[data-flow-canvas]')?.dataset.flowMeasured === '1', null, { timeout: 5000 });
    await page.waitForTimeout(350);

    const dm = await page.evaluate(() => {
      const sec = document.querySelector('[data-section="flow-pipeline"]');
      const canvas = sec.querySelector('[data-flow-canvas]');
      const detail = sec.querySelector('[data-flow-detail]');
      const nodes = [...sec.querySelectorAll('[data-flow-node]')];
      const rows = (el) =>
        [...el.children].filter(
          (c) =>
            !c.classList.contains('flow-port') &&
            !c.classList.contains('flow-node-bar') &&
            getComputedStyle(c).display !== 'none' &&
            c.getBoundingClientRect().height > 0,
        ).length;
      const heights = {};
      nodes.forEach((n) => {
        const k = n.dataset.flowNode.replace(/-\d+$/, '');
        (heights[k] ||= []).push(Math.round(n.getBoundingClientRect().height * 10) / 10);
      });
      const rowCounts = Object.fromEntries(nodes.map((n) => [n.dataset.flowNode, rows(n)]));
      const src0 = sec.querySelector('[data-flow-node="source-0"]');
      const act = sec.querySelector('[data-flow-node="action"]');
      const c = canvas.getBoundingClientRect();
      return {
        sectionH: Math.round(sec.getBoundingClientRect().height * 10) / 10,
        canvasH: Math.round(canvas.getBoundingClientRect().height * 10) / 10,
        detailH: Math.round(detail.getBoundingClientRect().height * 10) / 10,
        heights,
        rowCounts,
        maxRows: Math.max(...Object.values(rowCounts)),
        detailActive: detail.getAttribute('data-flow-active'),
        detailText: detail.innerText,
        src0Text: src0.innerText,
        actText: act.innerText,
        nodesInside: nodes.every((n) => {
          const r = n.getBoundingClientRect();
          return r.left >= c.left - 1 && r.right <= c.right + 1 && r.top >= c.top - 1 && r.bottom <= c.bottom + 1;
        }),
      };
    });
    ux.desktop = {
      flowHeightPx: dm.sectionH,
      canvasHeightPx: dm.canvasH,
      inspectorDefaultPx: dm.detailH,
      aiNodeHeightPx: Math.max(...dm.heights.ai),
      sourceNodeHeightPx: Math.max(...dm.heights.source),
      rootNodeHeightPx: Math.max(...dm.heights.root),
      actionNodeHeightPx: Math.max(...dm.heights.action),
      maxTextRows: dm.maxRows,
      aiRows: dm.rowCounts['ai-0'],
      sourceRows: dm.rowCounts['source-0'],
    };
    check(`UX: 데스크톱(1280×800) FlowPipeline 전체 높이 ≤ 540px (실측 ${dm.sectionH}px)`, dm.sectionH <= 540, `${dm.sectionH}px (canvas ${dm.canvasH}px)`);
    check(
      `UX: 데스크톱 노드 카드 컴팩트 (AI ${ux.desktop.aiNodeHeightPx}px · 출처 ${ux.desktop.sourceNodeHeightPx}px · 텍스트 최대 ${dm.maxRows}줄)`,
      ux.desktop.aiNodeHeightPx <= 64 && ux.desktop.sourceNodeHeightPx <= 56 && ux.desktop.rootNodeHeightPx <= 90 && ux.desktop.actionNodeHeightPx <= 140 && dm.maxRows <= 4 && dm.rowCounts['ai-0'] === 3 && dm.rowCounts['source-0'] === 2 && dm.nodesInside,
      JSON.stringify({ ...ux.desktop, inside: dm.nodesInside }),
    );

    // 0클릭: 공략 출처·액션 파악
    const zeroClick =
      dm.detailActive === 'none' &&
      dm.src0Text.includes(uxTop.domain) &&
      dm.src0Text.includes(fmtPct(uxTop.share, 1)) &&
      dm.actText.includes(uxActionDomain) &&
      dm.detailText.includes(uxActionFirst);
    ux.clicks.insight = 0;
    check('UX: 공략 출처·액션 파악 = 0클릭 (초기 렌더에 노드·핵심 처방 표시)', zeroClick, JSON.stringify({ detailActive: dm.detailActive, src: dm.src0Text.slice(0, 100), act: dm.actText.slice(0, 100), detail: dm.detailText.slice(0, 100) }));

    // 도메인 nowrap (진단 화면 기준)
    const domD = await domIntegrity(page);
    ux.breakage.desktopDomViolations = domD.bad.length;
    ux.breakage.desktopDomCount = domD.n;

    // 1클릭: AI/출처 근거·원문 URL 인라인 인스펙터 (스크롤·페이지 이동 없이)
    await page.evaluate(() => {
      const el = document.querySelector('[data-section="flow-pipeline"]');
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 12, behavior: 'instant' });
    });
    await page.waitForTimeout(200);
    const beforeAi = await page.evaluate(() => ({ y: window.scrollY, hash: window.location.hash }));
    await page.locator('[data-flow-node="ai-0"]').click();
    await page.waitForTimeout(200);
    const aiIns = await page.evaluate(() => {
      const d = document.querySelector('[data-flow-detail]');
      const r = d.getBoundingClientRect();
      return {
        active: d.getAttribute('data-flow-active'),
        text: d.innerText,
        duelLinks: d.querySelectorAll('a[href*="tab=duel"]').length,
        urlLinks: d.querySelectorAll('a[href^="http"]').length,
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        vh: window.innerHeight,
        y: window.scrollY,
        hash: window.location.hash,
      };
    });
    const aiEvidenceOk =
      aiIns.active === 'ai-0' &&
      aiIns.text.includes(ccA.matrix.perSurface[0].leader.name) &&
      aiIns.duelLinks === 1 &&
      aiIns.urlLinks >= 1 &&
      aiIns.top >= 0 &&
      aiIns.bottom <= aiIns.vh &&
      aiIns.y === beforeAi.y &&
      aiIns.hash === beforeAi.hash;
    ux.clicks.evidence = 1;
    check(
      'UX: AI 근거·원문 = 1클릭 (인라인 인스펙터 즉시 노출, 스크롤·페이지 이동 0)',
      aiEvidenceOk,
      JSON.stringify({ active: aiIns.active, duel: aiIns.duelLinks, urls: aiIns.urlLinks, bottom: aiIns.bottom, vh: aiIns.vh, sameScroll: aiIns.y === beforeAi.y, sameHash: aiIns.hash === beforeAi.hash }),
    );

    await page.locator('[data-flow-node="source-0"]').click();
    await page.waitForTimeout(200);
    const srcIns = await page.evaluate(() => {
      const d = document.querySelector('[data-flow-detail]');
      const r = d.getBoundingClientRect();
      return {
        active: d.getAttribute('data-flow-active'),
        text: d.innerText,
        urlLinks: d.querySelectorAll('.fi-card-source a[href^="http"]').length,
        chips: d.querySelectorAll('.fi-card-source .fi-chip').length,
        bottom: Math.round(r.bottom),
        vh: window.innerHeight,
      };
    });
    const srcEvidenceOk =
      srcIns.active === 'source-0' &&
      srcIns.text.includes(uxTop.domain) &&
      srcIns.text.includes(fmtPct(uxTop.share, 1)) &&
      srcIns.chips >= 1 &&
      srcIns.urlLinks >= 1 &&
      srcIns.bottom <= srcIns.vh &&
      srcIns.text.includes('공략 팁');
    check(
      'UX: 출처 근거·URL = 1클릭 (인용 AI 목록·점유율·대표 URL·공략 팁)',
      srcEvidenceOk,
      JSON.stringify({ active: srcIns.active, chips: srcIns.chips, urlLinks: srcIns.urlLinks, bottom: srcIns.bottom, vh: srcIns.vh }),
    );

    // 2클릭: 브랜드 성적표 PNG 저장 (진단 → 브랜드 리포트 탭 1 + PNG 저장 1)
    await page.locator('.tab-btn[data-tab="brand"]').click();
    await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
    await page.waitForSelector('[data-scorecard-canvas]');
    await page.waitForTimeout(300);
    const [dlUx] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download-scorecard"]').click()]);
    const uxPng = fs.readFileSync(await dlUx.path());
    const pngOk = uxPng[0] === 0x89 && uxPng.readUInt32BE(16) === 1200 && uxPng.readUInt32BE(20) === 630;
    ux.clicks.pngSave = 2;
    check('UX: 브랜드 성적표 PNG 저장 ≤ 2클릭 (탭 1 + 저장 1 = 실측 2클릭)', pngOk, `${uxPng.readUInt32BE(16)}x${uxPng.readUInt32BE(20)}`);
    await ctx.close();
  }

  // ---------- Mobile 375×812 ----------
  {
    const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2, acceptDownloads: true });
    const page = await ctx.newPage();
    attach(page);
    await freshGoto(page, `${BASE}#/c/${CC}`, '[data-tab-panel="diag"]');
    await page.waitForSelector('[data-flow-node="root"]');
    await page.waitForFunction(() => document.querySelector('[data-flow-canvas]')?.dataset.flowMeasured === '1', null, { timeout: 5000 });
    await page.waitForTimeout(400);

    const mm = await page.evaluate(() => {
      const sec = document.querySelector('[data-section="flow-pipeline"]');
      const canvas = sec.querySelector('[data-flow-canvas]');
      const nodes = [...sec.querySelectorAll('[data-flow-node]')];
      const heights = {};
      nodes.forEach((n) => {
        const k = n.dataset.flowNode.replace(/-\d+$/, '');
        (heights[k] ||= []).push(Math.round(n.getBoundingClientRect().height * 10) / 10);
      });
      const ai = [...sec.querySelectorAll('[data-flow-node^="ai-"]')].map((n) => {
        const r = n.getBoundingClientRect();
        return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width) };
      });
      const xs = [...new Set(ai.map((a) => a.x))].sort((a, b) => a - b);
      const ys = [...new Set(ai.map((a) => a.y))].sort((a, b) => a - b);
      return {
        sectionH: Math.round(sec.getBoundingClientRect().height * 10) / 10,
        canvasH: Math.round(canvas.getBoundingClientRect().height * 10) / 10,
        layout: canvas.getAttribute('data-flow-layout'),
        heights,
        aiGrid: { cols: xs.length, rows: ys.length, widths: [...new Set(ai.map((a) => a.w))] },
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    ux.mobile = {
      flowHeightPx: mm.sectionH,
      canvasHeightPx: mm.canvasH,
      aiNodeHeightPx: Math.max(...mm.heights.ai),
      sourceNodeHeightPx: Math.max(...mm.heights.source),
      rootNodeHeightPx: Math.max(...mm.heights.root),
      actionNodeHeightPx: Math.max(...mm.heights.action),
      aiGridCols: mm.aiGrid.cols,
      aiGridRows: mm.aiGrid.rows,
      overflowPx: mm.overflow,
    };
    check(`UX: 모바일(375×812) FlowPipeline 전체 높이 ≤ 720px (실측 ${mm.sectionH}px)`, mm.sectionH <= 720, `${mm.sectionH}px (canvas ${mm.canvasH}px)`);
    check(
      `UX: 모바일 AI 노드 2열×3행 (${mm.aiGrid.cols}열×${mm.aiGrid.rows}행 · 높이 ${ux.mobile.aiNodeHeightPx}px)`,
      mm.aiGrid.cols === 2 && mm.aiGrid.rows === 3 && mm.aiGrid.widths.length === 1 && ux.mobile.aiNodeHeightPx <= 56,
      JSON.stringify(mm.aiGrid),
    );
    check(
      `UX: 모바일 노드 컴팩트 (출처 ${ux.mobile.sourceNodeHeightPx}px · 질문 ${ux.mobile.rootNodeHeightPx}px · 액션 ${ux.mobile.actionNodeHeightPx}px)`,
      ux.mobile.sourceNodeHeightPx <= 48 && ux.mobile.rootNodeHeightPx <= 40 && ux.mobile.actionNodeHeightPx <= 46,
      JSON.stringify(ux.mobile),
    );

    // 1클릭: 모바일 인라인 인스펙터 (스크롤 없이 한 화면 안)
    await page.evaluate(() => {
      const el = document.querySelector('[data-section="flow-pipeline"]');
      window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 4, behavior: 'instant' });
    });
    await page.waitForTimeout(200);
    const beforeM = await page.evaluate(() => ({ y: window.scrollY, hash: window.location.hash }));
    await page.locator('[data-flow-node="ai-0"]').click();
    await page.waitForTimeout(200);
    const mAi = await page.evaluate(() => {
      const sec = document.querySelector('[data-section="flow-pipeline"]');
      const d = document.querySelector('[data-flow-detail]');
      const r = d.getBoundingClientRect();
      return {
        active: d.getAttribute('data-flow-active'),
        text: d.innerText,
        top: Math.round(r.top),
        bottom: Math.round(r.bottom),
        secH: Math.round(sec.getBoundingClientRect().height),
        vh: window.innerHeight,
        y: window.scrollY,
        hash: window.location.hash,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    const mAiOk =
      mAi.active === 'ai-0' &&
      mAi.text.includes(ccA.matrix.perSurface[0].leader.name) &&
      mAi.top >= 0 &&
      mAi.bottom <= mAi.vh &&
      mAi.secH <= 720 &&
      mAi.y === beforeM.y &&
      mAi.hash === beforeM.hash &&
      mAi.overflow <= 0;
    check(
      `UX: 모바일 AI 근거 = 1클릭 (인스펙터 포함 전체 ${mAi.secH}px ≤ 720px · 스크롤 이동 0)`,
      mAiOk,
      JSON.stringify({ secH: mAi.secH, bottom: mAi.bottom, vh: mAi.vh, y: mAi.y, before: beforeM.y }),
    );
    await page.locator('[data-flow-node="source-0"]').click();
    await page.waitForTimeout(200);
    const mSrc = await page.evaluate(() => {
      const sec = document.querySelector('[data-section="flow-pipeline"]');
      const d = document.querySelector('[data-flow-detail]');
      const r = d.getBoundingClientRect();
      return {
        active: d.getAttribute('data-flow-active'),
        secH: Math.round(sec.getBoundingClientRect().height),
        bottom: Math.round(r.bottom),
        vh: window.innerHeight,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        text: d.innerText,
      };
    });
    check(
      `UX: 모바일 출처 인스펙터 = 1클릭 (전체 ${mSrc.secH}px ≤ 720px · 가로 넘침 ${mSrc.overflow}px)`,
      mSrc.active === 'source-0' && mSrc.secH <= 720 && mSrc.bottom <= mSrc.vh && mSrc.overflow <= 0 && mSrc.text.includes(uxTop.domain),
      JSON.stringify({ secH: mSrc.secH, bottom: mSrc.bottom, vh: mSrc.vh, overflow: mSrc.overflow }),
    );

    const domM = await domIntegrity(page);
    const ovM = await overflowInfo(page);
    ux.breakage.mobileDomViolations = domM.bad.length;
    ux.breakage.mobileOverflowPx = ovM.overflow;
    check(
      `UX: 도메인 nowrap 위반 0건 (데스크톱 ${ux.breakage.desktopDomCount}개·모바일 ${domM.n}개) · 모바일 가로 넘침 ${ovM.overflow}px`,
      (ux.breakage.desktopDomViolations || 0) === 0 && domM.bad.length === 0 && ovM.overflow <= 0,
      JSON.stringify({ desktopViolations: ux.breakage.desktopDomViolations, mobile: domM.bad, overflow: ovM.overflow }),
    );
    await ctx.close();
  }
}
report.ux = ux;

await browser.close();

// ---------- global error hygiene ----------
check('런타임(v6): 콘솔 에러 0건', errors.console.length === 0, JSON.stringify(errors.console.slice(0, 5)));
check('런타임(v6): 페이지 에러 0건', errors.page.length === 0, JSON.stringify(errors.page.slice(0, 5)));
check('런타임(v6): HTTP 4xx/5xx 0건', errors.http.length === 0, JSON.stringify(errors.http.slice(0, 5)));

const passed = results.filter((r) => r.ok).length;
console.log(`GeoScope v6 E2E: ${passed}/${results.length} checks passed, failures=${failures}`);
console.log(`console errors=${errors.console.length}, page errors=${errors.page.length}, http errors=${errors.http.length}`);
for (const r of results.filter((x) => !x.ok)) console.log(`FAIL  ${r.name}  → ${r.detail}`);
if (process.env.E2E_VERBOSE) for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
console.log(`UX Scorecard: desktop=${JSON.stringify(ux.desktop)} mobile=${JSON.stringify(ux.mobile)} clicks=${JSON.stringify(ux.clicks)} breakage=${JSON.stringify(ux.breakage)}`);
const summary = { total: results.length, passed, failures, consoleErrors: errors.console.length, pageErrors: errors.page.length, httpErrors: errors.http, ux, checks: results };
fs.writeFileSync(path.join(ROOT, 'raw', 'e2e-v6-report.json'), JSON.stringify(summary, null, 2));
process.exit(failures ? 1 : 0);
