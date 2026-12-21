#!/usr/bin/env node
// GeoScope v2 — Playwright E2E (screenshots + functional scenarios + DOM↔snapshot parity).
// Usage: node scripts/e2e_v2.mjs   (with the built dist/ served at GEOSCOPE_URL)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_MODULE || '/workspace/.cache/tools/pw/node_modules/playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const SHOTS = path.join(ROOT, 'raw/screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const BASE = process.env.GEOSCOPE_URL || 'http://127.0.0.1:4173/genrank-contest/';
const KEY = 'services-financial-creditcards';
const PREVIEW_KEY = 'services-health-dental';
const NOTFOUND_KEY = 'no-such-category-xyz';

const results = [];
let failures = 0;
function check(name, cond, detail = '') {
  if (!cond) failures += 1;
  results.push({ ok: !!cond, name, detail: cond ? '' : String(detail).slice(0, 300) });
}

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const meta = readJson(path.join(DATA, 'meta.json'));
const index = readJson(path.join(DATA, 'index.json'));
const brandsDoc = readJson(path.join(DATA, 'brands.json'));
const WEEK = meta.latest_week_start;
const snap = readJson(path.join(DATA, 'categories', `${KEY}.json`));
const docs = snap.documents;

// ---------- independent expected values from the raw snapshot ----------
const rankById = new Map(docs.rankings.rankings.map((r) => [r.id, r.rank]));
const mxRows = docs.matrix.rows
  .map((r) => ({ ...r, rank: rankById.has(r.id) ? rankById.get(r.id) : r.rank }))
  .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
const surfaces = docs.matrix.surfaces;
const SHORT = {
  'openai/gpt-6-luna': 'GPT-6',
  'serpapi/naver-ai-overview': '네이버 브리핑',
  'anthropic/claude-haiku-5.5': 'Claude',
  'google/gemini-3.5-flash-lite': 'Gemini',
  'serpapi/google-ai-overview': '구글 AI 개요',
  'serpapi/naver-ai-mode': '네이버 AI탭',
};
const TYPE_KO = {
  portal: '포털·플랫폼',
  social: '소셜',
  community: '커뮤니티',
  directory: '디렉토리·지도·앱',
  shopping: '쇼핑',
  media: '언론·미디어',
  reference: '레퍼런스',
  public: '공공',
  other: '기타(전문 사이트·블로그)',
};
const ratesOf = (row) => row.cells.map((c) => c.mentions / c.trials);
const rangeOf = (row) => {
  const rs = ratesOf(row);
  return Math.max(...rs) - Math.min(...rs);
};
const top10 = mxRows.slice(0, 10);
const avgRange = top10.reduce((a, r) => a + rangeOf(r), 0) / top10.length;
const consensus = Math.round(Math.max(0, Math.min(100, 100 - avgRange * 100)));
const consensusWord = consensus >= 80 ? '거의 같습니다' : consensus >= 65 ? '대체로 같습니다' : consensus >= 50 ? '제각각입니다' : '크게 갈립니다';
const mostDivergent = [...mxRows].sort((a, b) => rangeOf(b) - rangeOf(a) || a.rank - b.rank)[0];
const mostConsensus = [...mxRows].sort((a, b) => rangeOf(a) - rangeOf(b))[0];

const doms = docs.citations.domains;
const totalResp = doms.reduce((a, d) => a + d.responses, 0);
const hhi = Math.round(doms.reduce((a, d) => a + (d.responses / totalResp) ** 2, 0) * 10000);
const hhiWord = hhi >= 2500 ? '핵심 소수 출처 집중' : hhi >= 1500 ? '한쪽 집중' : '여러 곳 분산';
const top1Share = doms[0].responses / totalResp;
const top3Share = doms.slice(0, 3).reduce((a, d) => a + d.responses, 0) / totalResp;
const fmtPct = (v, d = 0) => `${(v * 100).toFixed(d)}%`;
const typeTotals = docs.citations.types
  .map((t) => ({ type: t.type, responses: (t.by_model || []).reduce((a, b) => a + b.responses, 0) }))
  .sort((a, b) => b.responses - a.responses);
const topType = typeTotals[0];
const allUrls = doms.flatMap((d) => (d.urls || []).map((u) => ({ ...u, domain: d.domain }))).sort((a, b) => b.responses - a.responses || a.domain.localeCompare(b.domain));

const moves = docs.rankings.rankings.map((r) => ({ ...r, delta: r.previous_rank != null ? r.previous_rank - r.rank : null }));
const risers3 = moves.filter((r) => r.delta > 0).sort((a, b) => b.delta - a.delta || a.rank - b.rank).slice(0, 3);
const fallers3 = moves.filter((r) => r.delta < 0).sort((a, b) => a.delta - b.delta || a.rank - b.rank).slice(0, 3);
const graph = docs.graph;
const nodeBySlug = new Map(graph.nodes.map((n) => [n.slug, n]));

// ---------- helpers ----------
const errors = { console: [], page: [], http: [] };
const EXPECTED_HTTP_404 = [`data/categories/${PREVIEW_KEY}.json`, `data/categories/${NOTFOUND_KEY}.json`, 'data/categories/products.json'];
const BANNED_COPY = ['HHI', '교차 AI', '종합적으로', '실행 가능한', '인사이트', '진단하고', '처방합니다', '출처 집중도', '베끼', '베낀', '돈 태우', '가로채', '소수 독점', '한쪽 쏠림', '떠받칩니다'];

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
          if (!scrollable) bad.push({ tag: el.tagName, cls: String(el.className).slice(0, 60), right: Math.round(r.right), w: Math.round(r.width) });
        }
      }
    }
    return { iw, sw, overflow: sw - iw, bad: bad.slice(0, 8) };
  });
}
function checkNoOverflow(label, info) {
  check(`${label}: 가로 넘침 0px`, info.overflow <= 0, `scrollWidth ${info.sw} > innerWidth ${info.iw} ${JSON.stringify(info.bad)}`);
}
async function openDetails(page, sel) {
  const isOpen = await page.evaluate((s) => document.querySelector(s)?.open, sel);
  if (!isOpen) await page.locator(`${sel} > summary`).click();
  await page.waitForFunction((s) => document.querySelector(s)?.open === true, sel);
}
async function hashOf(page) {
  return decodeURIComponent(await page.evaluate(() => location.hash));
}
function expectedBenchmarkFor(row) {
  // rank #1 -> top co-mentioned rival; otherwise the leader row
  const leader = mxRows.find((r) => r.rank === 1);
  if (row.rank !== 1) return { bench: leader, kind: 'leader' };
  const edges = graph.edges
    .filter((e) => e.a === row.id || e.b === row.id)
    .map((e) => ({ id: e.a === row.id ? e.b : e.a, answers: e.answers }))
    .sort((a, b) => b.answers - a.answers);
  const rival = edges.length ? mxRows.find((r) => r.id === edges[0].id) : null;
  return rival ? { bench: rival, kind: 'rival' } : { bench: mxRows.find((r) => r.id !== row.id), kind: 'runnerup' };
}
function expectedRivalDomains(benchId) {
  const links = (graph.sources?.links || [])
    .filter((l) => l.entity_id === benchId)
    .reduce((m, l) => {
      m.set(l.domain, (m.get(l.domain) || 0) + (l.answers || 0));
      return m;
    }, new Map());
  let list = [...links.entries()].map(([domain, answers]) => ({ domain, answers })).sort((a, b) => b.answers - a.answers).slice(0, 3);
  if (!list.length) {
    list = (graph.sources?.domains || []).slice(0, 3).map((d) => ({ domain: d.domain, answers: d.answers }));
  }
  return list;
}

const browser = await chromium.launch();
const report = {};

// =====================================================================
// A. Desktop home + search → brand tab (steering #1)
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
  const homeText = await page.locator('body').innerText();
  check(`home: 측정 주 ${WEEK} 표시`, homeText.includes(WEEK));
  check('home: 출처: GenRank.com 표시', homeText.includes('GenRank.com'));
  const heroText = (await page.locator('.home-hero').innerText()).replace(/\s+/g, ' ');
  check('home: 히어로 카피 — 첫 질문은 이미 6개 AI로 옮겨갔습니다', heroText.includes('소비자의 첫 질문은 이미 6개 AI로 옮겨갔습니다'), heroText.slice(0, 200));
  check('home: 히어로 리드 — 빈틈과 실제 출처가 보입니다', heroText.includes('AI가 아직 누구 편도 들지 않은 빈틈') && heroText.includes('실제 출처가 보입니다'), heroText.slice(0, 300));
  check('home: 차별화 프레임 — 검색광고·SEO 경쟁이 치열할수록', heroText.includes('검색광고·SEO 경쟁이 치열할수록'), heroText.slice(0, 160));
  check('home: 우측 상단 실시간 API 연결 버튼(정적 모드)', (await page.locator('[data-live-button]').count()) === 1 && (await page.locator('[data-live-button]').getAttribute('data-live-mode')) === 'static' && (await page.locator('[data-live-button]').innerText()).includes('스냅샷 모드'), await page.locator('[data-live-button]').innerText());
  // v4 live connection drawer (static mode: verify UI, close without connecting)
  await page.locator('[data-live-button]').click();
  await page.waitForSelector('[data-live-drawer]');
  const drawerText = (await page.locator('[data-live-drawer]').innerText()).replace(/\s+/g, ' ');
  check('live drawer: 제목·프록시 URL·내 API 키·스냅샷 되돌리기 설명', drawerText.includes('실시간 API 연결') && drawerText.includes('프록시 URL') && drawerText.includes('내 GenRank API 키') && drawerText.includes('정적 주간 스냅샷'), drawerText.slice(0, 240));
  check('live drawer: 상태=정적 주간 스냅샷 · 입력 필드 3개', (await page.locator('[data-live-status]').getAttribute('data-live-status')) === 'static' && (await page.locator('[data-live-input-proxy]').count()) === 1 && (await page.locator('[data-live-input-key]').count()) === 1 && (await page.locator('[data-live-remember]').count()) === 1);
  await page.locator('.live-close').click();
  await page.waitForSelector('[data-live-drawer]', { state: 'detached' });
  check('live drawer: 닫기 후 홈 유지', (await page.locator('.cat-card').count()) === 42);
  const homeAll = await page.evaluate(() => document.body.textContent);
  check('home: 금지 AI 문체 없음', !BANNED_COPY.some((w) => homeAll.includes(w)), BANNED_COPY.filter((w) => homeAll.includes(w)).join(', '));
  checkNoOverflow('home 데스크톱', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v2-home-desktop.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v2-home-desktop-full.png'), fullPage: true });
  await page.screenshot({ path: path.join(SHOTS, 'v4-home-desktop.png') });

  // search "신한" → brand item → brand tab
  await page.locator('.hero-search input').fill('신한');
  await page.waitForSelector('.search-results .search-item[data-kind="brand"]');
  const brandItems = await page.locator('.search-results .search-item[data-kind="brand"] .si-main').allInnerTexts();
  report.searchBrands = brandItems.slice(0, 4);
  await page.screenshot({ path: path.join(SHOTS, 'v2-home-search-desktop.png') });
  const target = page.locator('.search-results .search-item[data-kind="brand"]').filter({ hasText: '신한카드 Mr.Life' }).first();
  await target.click();
  await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
  await page.waitForTimeout(300);
  const h = await hashOf(page);
  check('검색→브랜드 클릭: 해시에 카테고리·tab=brand·brand 포함', h.startsWith(`#/c/${KEY}?`) && h.includes('tab=brand') && h.includes('brand=신한카드-mr-life'), h);
  check('검색→브랜드 클릭: 내 브랜드 찾기 탭 활성', (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'brand');
  check('검색→브랜드 클릭: 선택 브랜드가 신한카드 Mr.Life', (await page.locator('.brand-summary').getAttribute('data-brand')) === '신한카드 Mr.Life');
  check('검색→브랜드 클릭: 6개 AI 비교 행 6개', (await page.locator('.cmp-row').count()) === 6);
  report.searchBrandFlow = { hash: h, activeTab: await page.locator('.tab-btn[aria-selected="true"]').innerText() };

  // 4 tabs from this brand state
  const tabExpect = [
    ['summary', '[data-tab-panel="summary"]'],
    ['matrix', '[data-tab-panel="matrix"]'],
    ['trend', '[data-tab-panel="trend"]'],
    ['brand', '[data-tab-panel="brand"]'],
  ];
  for (const [t, sel] of tabExpect) {
    await page.locator(`.tab-btn[data-tab="${t}"]`).click();
    await page.waitForSelector(sel);
    await page.waitForTimeout(250);
    const mainText = await page.locator('main').innerText();
    check(`4탭 전환(${t}): 패널 렌더 · 측정 주·출처 표시`, mainText.includes(WEEK) && mainText.includes('GenRank.com'));
  }
  await page.screenshot({ path: path.join(SHOTS, 'v2-brand-search-desktop.png') });
  await ctx.close();
}

// =====================================================================
// B. Desktop category — summary tab (v2-rx-desktop.png) + parity
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  await page.goto(`${BASE}#/c/${KEY}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="summary"]');
  await page.waitForTimeout(400);

  check('summary: 기본 탭 = 요약·처방', (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'summary');
  check('summary: 탭 5개', (await page.locator('.tab-btn').count()) === 5, await page.locator('.tab-btn').count());
  const tabLabels = (await page.locator('.tab-btn .tab-label').allInnerTexts()).join('|');
  check('summary: 탭 라벨 5종 일치', tabLabels === '요약 · 처방|AI별 편차|경쟁 · 주간 추이|내 브랜드 찾기|원문 백데이터', tabLabels);
  check('summary: h1 = 카테고리명', (await page.locator('.cat-head h1').innerText()) === snap.name_ko);
  const headText = (await page.locator('.cat-head').innerText()).replace(/\s+/g, ' ');
  check(`summary: 헤더에 측정 주 ${WEEK}`, headText.includes(WEEK));
  check('summary: 헤더·푸터에 출처: GenRank.com', headText.includes('출처: GenRank.com') && (await page.locator('.site-footer').innerText()).includes('GenRank.com'), headText);
  check('summary: 헤더 배지에 측정 주', (await page.locator('.header-chip').innerText()).includes(WEEK));

  // signal 1: consensus
  const consText = (await page.locator('.signal-card[data-signal="consensus"]').innerText()).replace(/\s+/g, ' ');
  check('summary: 신호등 1 라벨 = AI끼리 의견 일치', consText.includes('AI끼리 의견 일치'), consText);
  check(`summary: AI 의견 일치 ${consensus} 일치`, consText.includes(String(consensus)), consText);
  check(`summary: 의견 일치 라벨 "${consensusWord}"`, consText.includes(consensusWord), consText);
  check('summary: 격차 평균 표시', consText.includes(`${(avgRange * 100).toFixed(1)}%p`), consText);

  // signal 2: source concentration
  const hhiText = (await page.locator('.signal-card[data-signal="hhi"]').innerText()).replace(/\s+/g, ' ');
  check('summary: 신호등 2 라벨 = 출처 쏠림 (소수 출처 집중 여부)', hhiText.includes('출처 쏠림 (소수 출처 집중 여부)'), hhiText);
  check(`summary: 쏠림 수치 ${hhi.toLocaleString('ko-KR')} 일치`, hhiText.includes(hhi.toLocaleString('ko-KR')), hhiText);
  check(`summary: 쏠림 라벨 "${hhiWord}"`, hhiText.includes(hhiWord), hhiText);
  check('summary: 1위 도메인·점유율 일치', hhiText.includes(doms[0].domain) && hhiText.includes(fmtPct(top1Share, 1)), hhiText);
  check('summary: 상위 3곳 점유율 일치', hhiText.includes(fmtPct(top3Share, 1)), hhiText);
  const summaryAll = await page.evaluate(() => document.body.textContent);
  check('summary: 금지 AI 문체·옛 지표명 없음', !BANNED_COPY.some((w) => summaryAll.includes(w)), BANNED_COPY.filter((w) => summaryAll.includes(w)).join(', '));

  // insight box
  const diag = await page.locator('[data-insight="diagnosis"] p').innerText();
  const rx = await page.locator('[data-insight="prescription"] p').innerText();
  check('summary: 진단 문구에 합의도·최대 편차 브랜드', diag.includes(String(consensus)) && diag.includes(mostDivergent.name), diag);
  check('summary: 진단 문구에 1위 도메인', diag.includes(doms[0].domain), diag);
  check('summary: 처방 문구에 1순위 유형', rx.includes(TYPE_KO[topType.type]), rx);
  check('summary: 진단/처방 각각 260자 이내(짧은 문장)', diag.length <= 260 && rx.length <= 260, `${diag.length}/${rx.length}`);

  // media top 3
  const mediaCount = await page.locator('.media-card').count();
  check('summary: 공략 매체 카드 3개', mediaCount === 3, mediaCount);
  for (let i = 0; i < 3; i += 1) {
    const card = page.locator(`.media-card[data-media-rank="${i + 1}"]`);
    const d = doms[i];
    const txt = (await card.innerText()).replace(/\s+/g, ' ');
    check(`summary: 매체 ${i + 1} 도메인 ${d.domain}`, (await card.getAttribute('data-domain')) === d.domain && txt.includes(d.domain));
    check(`summary: 매체 ${i + 1} 유형·응답·점유·AI수`, txt.includes(TYPE_KO[d.type]) && txt.includes(`${d.responses}건`) && txt.includes(fmtPct(d.responses / totalResp, 1)) && txt.includes(`${d.models}/6개 AI`), txt);
    check(`summary: 매체 ${i + 1} 행동 1줄(지금 당장 올리세요 — AI ${d.models}곳 인용)`, txt.includes('지금 당장 비교 콘텐츠를 올리세요') && txt.includes(`AI 6곳 중 ${d.models}곳이 이 출처를 인용합니다`), txt);
    if (d.urls && d.urls[0]) {
      const href = await card.locator('a.media-url').getAttribute('href');
      check(`summary: 매체 ${i + 1} 대표 인용 URL`, href === d.urls[0].url, href);
    }
  }

  // viz 1: per-AI source type composition
  const stackRows = await page.locator('.stack-row').count();
  check('summary: 출처 유형 차트 6행(AI 6곳)', stackRows === surfaces.length, stackRows);
  let stackOk = true;
  let stackDetail = '';
  for (let i = 0; i < surfaces.length; i += 1) {
    const m = surfaces[i];
    const items = docs.citations.types
      .map((t) => ({ type: t.type, responses: (t.by_model || []).find((b) => b.model_id === m.model_id)?.responses || 0 }))
      .filter((x) => x.responses > 0)
      .map((x) => ({ ...x, share: x.responses / docs.citations.types.reduce((a, t) => a + ((t.by_model || []).find((b) => b.model_id === m.model_id)?.responses || 0), 0) }));
    const segs = await page.locator('.stack-row').nth(i).locator('.stack-seg').evaluateAll((els) => els.map((el) => ({ cls: el.className, w: parseFloat(el.style.width) })));
    if (segs.length !== items.length) {
      stackOk = false;
      stackDetail = `row ${i}: segs ${segs.length} != expected ${items.length}`;
    }
    const sumW = segs.reduce((a, s) => a + s.w, 0);
    if (segs.length && Math.abs(sumW - 100) > 0.5) {
      stackOk = false;
      stackDetail = `row ${i}: width sum ${sumW}`;
    }
    if (segs.length && segs[0].cls.includes('seg-') && !segs[0].cls.includes(items.slice().sort((a, b) => b.share - a.share)[0].type)) {
      stackOk = false;
      stackDetail = `row ${i}: first seg ${segs[0].cls} vs expected ${items.slice().sort((a, b) => b.share - a.share)[0].type}`;
    }
  }
  check('summary: AI별 출처 유형 누적 막대 값·순서 일치', stackOk, stackDetail);

  // viz 2: top5 dot plot
  const dotRows = await page.locator('.dotplot .dot-row').count();
  check('summary: 상위 5개 브랜드 닷플롯 5행', dotRows === 5, dotRows);
  const dotChecks = await page.evaluate(() => {
    return [...document.querySelectorAll('.dotplot .dot-row')].map((row) => ({
      brand: row.querySelector('.dot-brand')?.textContent?.trim(),
      dots: [...row.querySelectorAll('.plot-dot')].map((d) => ({ ai: d.dataset.ai, rate: d.dataset.rate, brand: d.dataset.brand })),
    }));
  });
  let dotOk = true;
  let dotDetail = '';
  for (let i = 0; i < 5; i += 1) {
    const row = mxRows[i];
    const exp = row.cells.map((c, j) => ({ ai: SHORT[surfaces[j].model_id], rate: (c.mentions / c.trials).toFixed(4), brand: row.name }));
    const got = dotChecks[i];
    if (!got || got.dots.length !== 6 || !got.brand.includes(row.name)) {
      dotOk = false;
      dotDetail = `row ${i}: ${JSON.stringify(got)}`;
      break;
    }
    for (let j = 0; j < 6; j += 1) {
      if (got.dots[j].ai !== exp[j].ai || got.dots[j].rate !== exp[j].rate) {
        dotOk = false;
        dotDetail = `row ${i} dot ${j}: ${JSON.stringify(got.dots[j])} != ${JSON.stringify(exp[j])}`;
        break;
      }
    }
  }
  check('summary: 닷플롯 30개 값 = 스냅샷 언급률', dotOk, dotDetail);

  await page.screenshot({ path: path.join(SHOTS, 'v2-rx-desktop.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v2-rx-desktop-full.png'), fullPage: true });
  await page.screenshot({ path: path.join(SHOTS, 'v4-rx-desktop.png') });

  // accordion (all sources)
  const openBefore = await page.evaluate(() => document.querySelector('#all-sources')?.open);
  const visibleBefore = await page.locator('#all-sources .fold-body').isVisible();
  check('summary: 전체 출처 아코디언 기본 접힘', openBefore === false && visibleBefore === false, `open=${openBefore}, visible=${visibleBefore}`);
  const summaryText = await page.locator('#all-sources > summary').innerText();
  check('summary: 아코디언 라벨 "전체 출처 데이터 펼치기 (20개)"', summaryText.includes(`전체 출처 데이터 펼치기 (${doms.length}개)`), summaryText);
  await page.locator('#all-sources > summary').click();
  await page.waitForFunction(() => document.querySelector('#all-sources')?.open === true);
  await page.waitForTimeout(200);
  check('summary: 아코디언 펼침 후 본문 표시', await page.locator('#all-sources .fold-body').isVisible());
  const domRows = await page.locator('#all-sources table.domain-table tbody tr').count();
  check('summary: 도메인 표 20행', domRows === doms.length, domRows);
  const domRow1 = await page.locator('#all-sources table.domain-table tbody tr').first().innerText();
  check('summary: 도메인 표 1행 값 일치', domRow1.includes(doms[0].domain) && domRow1.includes(TYPE_KO[doms[0].type]) && domRow1.includes(`${doms[0].responses}`) && domRow1.includes(`${doms[0].models}/6`), domRow1);
  const urlItems = await page.locator('#all-sources .url-grid .url-item').count();
  check('summary: 전체 인용 URL 목록 개수 일치', urlItems === allUrls.length, `${urlItems} vs ${allUrls.length}`);
  if (allUrls[0]) {
    const firstHref = await page.locator('#all-sources .url-grid .url-title').first().getAttribute('href');
    check('summary: 인용 URL 1위 링크 일치', firstHref === allUrls[0].url, firstHref);
  }
  await page.screenshot({ path: path.join(SHOTS, 'v2-rx-accordion-desktop.png') });

  // page notes fold (closed by default → open it, then check plain-language methodology)
  check('summary: 산출 기준 접이식 기본 닫힘', (await page.evaluate(() => document.querySelector('#method-notes')?.open)) === false);
  await page.locator('#method-notes > summary').click();
  await page.waitForFunction(() => document.querySelector('#method-notes')?.open === true);
  const noteText = (await page.locator('#method-notes').innerText()).replace(/\s+/g, ' ');
  check('summary: 산출 기준 안내에 새 지표명·측정 주', noteText.includes('산출 기준') && noteText.includes('AI끼리 의견 일치') && noteText.includes('출처 쏠림') && noteText.includes(WEEK), noteText.slice(0, 220));
  check('summary: 산출 기준 안내에 구식 용어(HHI·교차 AI) 없음', !noteText.includes('HHI') && !noteText.includes('교차 AI'), noteText.slice(0, 220));
  checkNoOverflow('category 데스크톱', await overflowInfo(page));

  // ---------- Matrix tab ----------
  await page.locator('.tab-btn[data-tab="matrix"]').click();
  await page.waitForSelector('[data-tab-panel="matrix"] .heatmap');
  await page.waitForTimeout(300);
  check('matrix: 해시 tab=matrix', (await hashOf(page)).includes('tab=matrix'), await hashOf(page));
  check('matrix: 기본 10행', (await page.locator('.heatmap tbody tr').count()) === 10, await page.locator('.heatmap tbody tr').count());
  check('matrix: 기본 히트셀 60개', (await page.locator('.heat-cell').count()) === 60, await page.locator('.heat-cell').count());
  const firstCells = await page.locator('.heatmap tbody tr').first().locator('.heat-cell').allInnerTexts();
  const expFirst = mxRows[0].cells.map((c) => `${((c.mentions / c.trials) * 100).toFixed(0)}%`);
  check('matrix: 1행 히트셀 값 = 스냅샷', JSON.stringify(firstCells) === JSON.stringify(expFirst), JSON.stringify(firstCells));
  const row1Range = await page.locator('.heatmap tbody tr').first().locator('.range-cell').innerText();
  check('matrix: 1행 편차 값 일치', row1Range.trim() === `${(rangeOf(mxRows[0]) * 100).toFixed(0)}%p`, row1Range);
  const divTxt = await page.locator('[data-highlight="divergent"]').innerText();
  const conTxt = await page.locator('[data-highlight="consensus"]').innerText();
  check('matrix: 가장 갈리는 브랜드 하이라이트 일치', divTxt.includes(mostDivergent.name) && divTxt.includes(`${(rangeOf(mostDivergent) * 100).toFixed(0)}%p`), divTxt);
  check('matrix: 가장 합의된 브랜드 하이라이트 일치', conTxt.includes(mostConsensus.name) && conTxt.includes(`${(rangeOf(mostConsensus) * 100).toFixed(0)}%p`), conTxt);
  await page.screenshot({ path: path.join(SHOTS, 'v2-matrix-desktop.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v2-matrix-desktop-full.png'), fullPage: true });
  check('matrix: 토글 버튼 라벨', (await page.locator('[data-action="toggle-rows"]').innerText()).includes('20위까지 더 보기'));
  await page.locator('[data-action="toggle-rows"]').click();
  await page.waitForTimeout(200);
  check('matrix: 20위까지 더 보기 → 20행·120셀', (await page.locator('.heatmap tbody tr').count()) === 20 && (await page.locator('.heat-cell').count()) === 120, `${await page.locator('.heatmap tbody tr').count()}행`);
  check('matrix: 토글 라벨 10위로 전환', (await page.locator('[data-action="toggle-rows"]').innerText()).includes('10위까지만'));
  await page.locator('[data-action="toggle-rows"]').click();
  await page.waitForTimeout(150);
  check('matrix: 다시 10행', (await page.locator('.heatmap tbody tr').count()) === 10);

  // matrix row click → brand tab
  const row2 = mxRows[1];
  await page.locator('.heatmap tbody tr').nth(1).click();
  await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
  await page.waitForTimeout(350);
  check('matrix 행 클릭 → 내 브랜드 찾기 탭', (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'brand');
  check('matrix 행 클릭 → 선택 브랜드 2위 일치', (await page.locator('.brand-summary').getAttribute('data-brand')) === row2.name, await page.locator('.brand-summary').getAttribute('data-brand'));

  // ---------- Brand tab parity (row2, benchmark = rank #1) ----------
  {
    const bench = expectedBenchmarkFor(row2).bench;
    const cmp = await page.locator('.cmp-row').evaluateAll((els) => els.map((el) => ({ ai: el.dataset.ai, rate: el.dataset.rate, bench: el.dataset.bench, gap: el.dataset.gap })));
    let ok = cmp.length === 6;
    let detail = JSON.stringify(cmp);
    for (let j = 0; j < 6; j += 1) {
      const c = row2.cells[j];
      const b = bench.cells[j];
      const rate = (c.mentions / c.trials).toFixed(4);
      const benchRate = (b.mentions / b.trials).toFixed(4);
      const gap = (c.mentions / c.trials - b.mentions / b.trials).toFixed(4);
      if (cmp[j]?.ai !== SHORT[surfaces[j].model_id] || cmp[j]?.rate !== rate || cmp[j]?.bench !== benchRate || cmp[j]?.gap !== gap) {
        ok = false;
        detail = `idx ${j}: ${JSON.stringify(cmp[j])} vs ${SHORT[surfaces[j].model_id]} rate ${rate} bench ${benchRate} gap ${gap}`;
        break;
      }
    }
    check('brand(2위): 6개 AI 언급률·1위 대비 격차 일치', ok, detail);
    const rates = ratesOf(row2);
    const worstIdx = rates.indexOf(Math.min(...rates));
    const weakText = await page.locator('.bs-cell[data-cell="weakest"]').innerText();
    check('brand(2위): 가장 약한 AI = 최저 언급률 AI', (await page.locator('.bs-cell[data-cell="weakest"]').getAttribute('data-weakest-ai')) === SHORT[surfaces[worstIdx].model_id] && weakText.includes(fmtPct(rates[worstIdx], 1)), weakText);
    const weakRowClass = await page.locator('.cmp-row.is-weak').count();
    check('brand(2위): 최약 AI 행 강조 1개', weakRowClass === 1);
    const rival = expectedRivalDomains(bench.id);
    const gotRival = await page.locator('.rival-sources li').evaluateAll((els) => els.map((el) => ({ domain: el.dataset.domain, text: el.textContent, href: el.querySelector('a')?.getAttribute('href') })));
    check('brand(2위): 경쟁사(1위) 출처 TOP 3 도메인·건수 일치', gotRival.length === 3 && rival.every((r, i) => gotRival[i].domain === r.domain && gotRival[i].text.includes(`${r.answers}건`) && gotRival[i].href === `https://${r.domain}`), JSON.stringify(gotRival) + ' vs ' + JSON.stringify(rival));
    const actionTxt = await page.locator('.bs-action').innerText();
    check('brand(2위): 행동 문구에 경쟁사·1순위 도메인', actionTxt.includes(bench.name) && actionTxt.includes(rival[0].domain), actionTxt);
    const mentioned2 = row2.cells.filter((c) => c.mentions > 0).length;
    const bsTxt = (await page.locator('.brand-summary').innerText()).replace(/\s+/g, ' ');
    check(`brand(2위): 현재 노출 ${mentioned2}/${surfaces.length}개 AI`, bsTxt.includes(`${mentioned2}/${surfaces.length}개 AI 언급`), bsTxt.slice(0, 220));
    const brandAll = await page.evaluate(() => document.body.textContent);
    check('brand(2위): 금지 AI 문체 없음', !BANNED_COPY.some((w) => brandAll.includes(w)), BANNED_COPY.filter((w) => brandAll.includes(w)).join(', '));
    check('brand(2위): vs 1위 라벨', (await page.locator('[data-tab-panel="brand"] .panel-title').first().innerText()).includes(`1위 ${bench.name}`), await page.locator('[data-tab-panel="brand"] .panel-title').first().innerText());
  }
  await page.screenshot({ path: path.join(SHOTS, 'v2-brand-desktop.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v2-brand-desktop-full.png'), fullPage: true });
  checkNoOverflow('brand 데스크톱', await overflowInfo(page));

  // ---------- Trend tab ----------
  await page.locator('.tab-btn[data-tab="trend"]').click();
  await page.waitForSelector('[data-tab-panel="trend"] .graph-svg');
  await page.waitForTimeout(450);
  check('trend: 해시 tab=trend', (await hashOf(page)).includes('tab=trend'), await hashOf(page));
  check('trend: 그래프 노드 20개', (await page.locator('.graph-node').count()) === graph.nodes.length, await page.locator('.graph-node').count());
  const upNames = await page.locator('.momentum-item[data-move="up"]').evaluateAll((els) => els.map((el) => el.dataset.brand));
  const downNames = await page.locator('.momentum-item[data-move="down"]').evaluateAll((els) => els.map((el) => el.dataset.brand));
  check('trend: 급등 TOP 3 일치', upNames.length === 3 && risers3.every((r, i) => upNames[i] === r.name), JSON.stringify(upNames) + ' vs ' + JSON.stringify(risers3.map((r) => r.name)));
  check('trend: 하락 TOP 3 일치', downNames.length === 3 && fallers3.every((r, i) => downNames[i] === r.name), JSON.stringify(downNames));
  const trendOpen = await page.evaluate(() => document.querySelector('#trend-detail')?.open);
  check('trend: 상세 주간 표 기본 접힘', trendOpen === false);
  check('trend: 10주 꺾은선 차트 존재', (await page.locator('.chart-svg polyline').count()) > 0 && (await page.locator('.chart-legend button').count()) > 0);
  await page.screenshot({ path: path.join(SHOTS, 'v2-trend-desktop.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v2-trend-desktop-full.png'), fullPage: true });

  // SVG graph node click → select brand (steering #3)
  const clickNode = graph.nodes.find((n) => n.slug !== row2.slug && n.rank <= 20);
  await page.locator(`.graph-node[data-slug="${clickNode.slug}"] circle`).last().click();
  await page.waitForTimeout(450);
  const hAfterNode = await hashOf(page);
  check('trend: SVG 노드 클릭 → 해시 brand=노드 slug', hAfterNode.includes(`brand=${clickNode.slug}`), hAfterNode);
  check('trend: SVG 노드 클릭 → 선택 패널 브랜드 변경', (await page.locator('.graph-selected').getAttribute('data-selected-brand')) === clickNode.name, await page.locator('.graph-selected').getAttribute('data-selected-brand'));
  check('trend: SVG 노드 클릭 → 선택 노드 1개', (await page.locator('.graph-node.selected').count()) === 1 && (await page.locator('.graph-node.selected').getAttribute('data-slug')) === clickNode.slug);

  // expand weekly detail
  await page.locator('#trend-detail > summary').click();
  await page.waitForFunction(() => document.querySelector('#trend-detail')?.open === true);
  await page.waitForTimeout(200);
  const weeklyText = await page.locator('#trend-detail .weekly-table').innerText();
  check('trend: 상세 표 펼침 → 선택 브랜드 주간 기록', weeklyText.includes(clickNode.name), weeklyText.slice(0, 120));
  const pairRows = await page.locator('#trend-detail .pair-table tbody tr').count();
  check('trend: 동시 언급 TOP 쌍 표(최대 8)', pairRows > 0 && pairRows <= 8, pairRows);
  checkNoOverflow('trend 데스크톱', await overflowInfo(page));

  // ---------- Direct brand tab: rank 5 (현대카드 ZERO Edition3) ----------
  await page.goto(`${BASE}#/c/${KEY}?tab=brand&brand=${encodeURIComponent('현대카드-zero-edition3-할인형')}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
  await page.waitForTimeout(300);
  const row5 = mxRows.find((r) => r.slug === '현대카드-zero-edition3-할인형');
  const bench5 = expectedBenchmarkFor(row5).bench;
  check('brand(5위): 선택 브랜드 일치', (await page.locator('.brand-summary').getAttribute('data-brand')) === row5.name);
  const weak5 = await page.locator('.bs-cell[data-cell="weakest"]').getAttribute('data-weakest-ai');
  const rates5 = ratesOf(row5);
  check('brand(5위): 가장 약한 AI = 구글 AI 개요(0%)', weak5 === SHORT[surfaces[rates5.indexOf(Math.min(...rates5))].model_id] && weak5 === '구글 AI 개요', weak5);
  const rival5 = expectedRivalDomains(bench5.id);
  const got5 = await page.locator('.rival-sources li').evaluateAll((els) => els.map((el) => el.dataset.domain));
  check('brand(5위): 1위 신한카드 Mr.Life 출처 TOP3', JSON.stringify(got5) === JSON.stringify(rival5.map((r) => r.domain)), JSON.stringify(got5));

  // ---------- Legacy tab aliases + #/cat alias + unknown brand ----------
  await page.goto(`${BASE}#/c/${KEY}?tab=rx`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="summary"]');
  check('legacy: ?tab=rx → 요약·처방', true);
  await page.goto(`${BASE}#/c/${KEY}?tab=graph`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="trend"] .graph-svg');
  check('legacy: ?tab=graph → 경쟁·주간 추이', true);
  await page.goto(`${BASE}#/cat/${KEY}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="summary"]');
  check('alias: #/cat/{key} 라우트 지원', true);
  await page.goto(`${BASE}#/c/${KEY}?tab=brand&brand=no-such-brand`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-empty-brand="1"]');
  check('brand: 없는 브랜드 slug → 안내 상태', (await page.locator('[data-empty-brand="1"]').innerText()).includes('브랜드를 찾을 수 없습니다'));
  await ctx.close();
}

// =====================================================================
// C. Mobile 375×812 — overflow 0 + screenshots
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page);
  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.cat-card');
  await page.waitForTimeout(450);
  checkNoOverflow('mobile home', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v2-home-mobile.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v2-home-mobile-full.png'), fullPage: true });

  await page.goto(`${BASE}#/c/${KEY}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="summary"]');
  await page.waitForTimeout(400);
  checkNoOverflow('mobile summary', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v2-rx-mobile.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v2-rx-mobile-full.png'), fullPage: true });

  // accordion on mobile
  await page.locator('#all-sources > summary').click();
  await page.waitForFunction(() => document.querySelector('#all-sources')?.open === true);
  await page.waitForTimeout(250);
  checkNoOverflow('mobile summary+accordion', await overflowInfo(page));

  for (const t of ['matrix', 'trend', 'brand']) {
    await page.locator(`.tab-btn[data-tab="${t}"]`).click();
    await page.waitForSelector(`[data-tab-panel="${t}"]`);
    await page.waitForTimeout(500);
    const info = await overflowInfo(page);
    checkNoOverflow(`mobile ${t}`, info);
    await page.screenshot({ path: path.join(SHOTS, `v2-${t === 'trend' ? 'trend' : t}-mobile.png`) });
    await page.screenshot({ path: path.join(SHOTS, `v2-${t === 'trend' ? 'trend' : t}-mobile-full.png`), fullPage: true });
  }
  // mobile tabs still reachable
  check('mobile: 탭 5개 표시', (await page.locator('.tab-btn').count()) === 5);
  await ctx.close();
}

// =====================================================================
// D. Preview (622 중 42 외) + 404 + home search preview brand
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  const previewCat = index.categories.find((c) => c.key === PREVIEW_KEY);
  await page.goto(`${BASE}#/c/${PREVIEW_KEY}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.preview-card');
  await page.waitForTimeout(300);
  check('preview: 카테고리명 일치', (await page.locator('.cat-head h1').innerText()) === previewCat.name_ko);
  check('preview: 리더 3개 카드', (await page.locator('.preview-leader').count()) === 3, await page.locator('.preview-leader').count());
  check('preview: 측정 주·출처 표시', (await page.locator('.preview-hero').innerText()).includes(WEEK) && (await page.locator('.preview-hero').innerText()).includes('GenRank.com'));
  checkNoOverflow('preview 데스크톱', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v2-preview-desktop.png'), fullPage: true });

  // search brand 다이소 → preview-only category route
  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.cat-card');
  await page.locator('.hero-search input').fill('다이소');
  await page.waitForSelector('.search-results .search-item[data-kind="brand"]');
  await page.locator('.search-results .search-item[data-kind="brand"]').filter({ hasText: '다이소' }).first().click();
  await page.waitForSelector('.preview-card');
  await page.waitForTimeout(300);
  const hDaiso = await hashOf(page);
  check('search→미리보기 브랜드: 카테고리 미리보기로 이동', hDaiso.startsWith('#/c/products'), hDaiso);
  check('search→미리보기 브랜드: 제품 리더 미리보기 표시', (await page.locator('.cat-head h1').innerText()) === '제품', await page.locator('.cat-head h1').innerText());

  // 404
  await page.goto(`${BASE}#/c/${NOTFOUND_KEY}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-notfound="1"]');
  const nf = await page.locator('[data-notfound="1"]').innerText();
  check('404: 없는 카테고리 key 안내', nf.includes('카테고리를 찾을 수 없습니다') && nf.includes(NOTFOUND_KEY), nf.slice(0, 120));
  await page.screenshot({ path: path.join(SHOTS, 'v2-notfound-desktop.png') });
  await ctx.close();
}

await browser.close();

// ---------- global error hygiene ----------
const unexpectedHttp = errors.http.filter((line) => !EXPECTED_HTTP_404.some((p) => line.includes(p)));
const expected404Console = errors.console.filter((t) => /status of 404/.test(t));
const unexpectedConsole = errors.console.filter((t) => !/status of 404/.test(t));
check('런타임: 콘솔 에러 0건(예상 404 조회 제외)', unexpectedConsole.length === 0, JSON.stringify(unexpectedConsole.slice(0, 5)));
check('런타임: 예상 404 응답 수 = 미리보기·없는 경로 fetch 수', errors.http.length === EXPECTED_HTTP_404.length && expected404Console.length === EXPECTED_HTTP_404.length, `http=${errors.http.length}, console404=${expected404Console.length}`);
check('런타임: 페이지 에러 0건', errors.page.length === 0, JSON.stringify(errors.page.slice(0, 5)));
check('런타임: 예상 외 HTTP 4xx/5xx 0건', unexpectedHttp.length === 0, JSON.stringify(unexpectedHttp.slice(0, 5)));

const passed = results.filter((r) => r.ok).length;
console.log(`GeoScope v2 E2E: ${passed}/${results.length} checks passed, failures=${failures}`);
console.log(`console errors(real)=${unexpectedConsole.length}, console 404(expected)=${expected404Console.length}, page errors=${errors.page.length}, expected 404 responses=${expected404Console.length}`);
if (report.searchBrands) console.log('search brands sample:', JSON.stringify(report.searchBrands));
for (const r of results.filter((x) => !x.ok)) console.log(`FAIL  ${r.name}  → ${r.detail}`);
if (process.env.E2E_VERBOSE) for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
const summary = { total: results.length, passed, failures, consoleErrors: unexpectedConsole.length, console404Expected: expected404Console.length, pageErrors: errors.page.length, unexpectedHttp, checks: results };
fs.writeFileSync(path.join(ROOT, 'raw', 'e2e-v2-report.json'), JSON.stringify(summary, null, 2));
process.exit(failures ? 1 : 0);
