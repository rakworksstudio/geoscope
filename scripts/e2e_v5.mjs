#!/usr/bin/env node
// GeoScope v5 — Playwright E2E for the three 10x upgrades:
//   1) 실전 액션팩 (Markdown 초안 + 원페이지 리포트 · 복사/다운로드/인쇄·PDF 1장)
//   2) 한국 vs 글로벌 AI 갭 (language=en 스냅샷 + 라이브 프록시 language=en 동시 조회)
//   3) 내 브랜드 AI 성적표 (canvas 1200×630 미리보기 · PNG 저장 · 요약 링크/텍스트 복사)
// Usage: node scripts/e2e_v5.mjs   (with the built dist/ served at GEOSCOPE_URL)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
import { buildGlobalGap } from '../src/lib/globalCompare.js';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_MODULE || '/workspace/.cache/tools/pw/node_modules/playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const SHOTS = path.join(ROOT, 'raw/screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const BASE = process.env.GEOSCOPE_URL || 'http://127.0.0.1:4173/genrank-contest/';
const ORIGIN = new URL(BASE).origin;

const results = [];
let failures = 0;
function check(name, cond, detail = '') {
  if (!cond) failures += 1;
  results.push({ ok: !!cond, name, detail: cond ? '' : String(detail).slice(0, 500) });
}

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const meta = readJson(path.join(DATA, 'meta.json'));
const WEEK = meta.latest_week_start;
const globalIndex = readJson(path.join(DATA, 'global_index.json'));
const SHORT = {
  'openai/gpt-6-luna': 'GPT-6',
  'serpapi/naver-ai-overview': '네이버 브리핑',
  'anthropic/claude-haiku-5.5': 'Claude',
  'google/gemini-3.5-flash-lite': 'Gemini',
  'serpapi/google-ai-overview': '구글 AI 개요',
  'serpapi/naver-ai-mode': '네이버 AI탭',
};
const BANNED_COPY = ['HHI', '교차 AI', '종합적으로', '실행 가능한', '인사이트', '진단하고', '처방합니다', '출처 집중도', '베끼', '베낀', '돈 태우', '가로채', '소수 독점', '한쪽 쏠림', '떠받칩니다'];
const fmtPct = (v, d = 1) => `${(v * 100).toFixed(d)}%`;
const signedPp = (gap) => {
  const v = gap * 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%p`;
};

const CC = 'services-financial-creditcards';
const DISCLAIMER = '이 초안은 GenRank.com의 실제 인용 데이터를 바탕으로 GeoScope가 자동 구성한 참고 초안입니다';
const BOOK = 'services-travel-booking';
const NOGLOBAL = 'products-beauty';
const ccSnap = readJson(path.join(DATA, 'categories', `${CC}.json`));
const bookSnap = readJson(path.join(DATA, 'categories', `${BOOK}.json`));
const bookGlobal = readJson(path.join(DATA, 'global', `${BOOK}.json`));
const ccGlobal = readJson(path.join(DATA, 'global', `${CC}.json`));
const bookGap = buildGlobalGap(bookSnap, bookGlobal);
const ccGap = buildGlobalGap(ccSnap, ccGlobal);
const phonesGlobal = readJson(path.join(DATA, 'global', 'products-electronics-phones.json'));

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

const browser = await chromium.launch();
const report = {};

// =====================================================================
// A. Summary tab — 한국 vs 글로벌 AI 갭 + 실전 액션팩 (desktop)
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  const page = await ctx.newPage();
  attach(page);

  // --- A1) 카테고리 without global snapshot → graceful empty state with links
  await page.goto(`${BASE}#/c/${NOGLOBAL}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-section="global-gap"]');
  await page.waitForTimeout(250);
  const emptyGap = page.locator('[data-section="global-gap"]');
  check('global-gap(비수집): data-global-status=unavailable', (await emptyGap.getAttribute('data-global-status')) === 'unavailable');
  const emptyText = (await emptyGap.innerText()).replace(/\s+/g, ' ');
  check('global-gap(비수집): 수집 안내 문구 + 수집 카테고리 수', emptyText.includes('글로벌(영어) 지수 스냅샷을 수집하지 않았습니다') && emptyText.includes(`${globalIndex.count}개 카테고리`), emptyText.slice(0, 200));
  const chips = await emptyGap.locator('.gg-empty-chips a').evaluateAll((els) => els.map((a) => ({ href: a.getAttribute('href'), text: a.textContent.trim() })));
  check(`global-gap(비수집): 수집된 ${globalIndex.count}개 카테고리 링크`, chips.length === globalIndex.count && globalIndex.categories.every((c, i) => chips[i].href === `#/c/${c.key}` && chips[i].text === c.name_ko), JSON.stringify(chips.slice(0, 3)));

  // --- A2) 서비스 카테고리 (travel-booking) with global snapshot
  await page.goto(`${BASE}#/c/${BOOK}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-section="global-gap"][data-global-status="ready"]');
  await page.waitForTimeout(250);
  const gapEl = page.locator('[data-section="global-gap"]');
  const gapText = (await gapEl.innerText()).replace(/\s+/g, ' ');
  check('global-gap: 섹션 제목 = 한국 vs 글로벌 AI 갭', gapText.includes('한국 vs 글로벌 AI 갭'));
  check(`global-gap: 한국 측정 주 ${WEEK}·방법론 v${bookSnap.methodology_version} 표기`, gapText.includes(`한국 측정 주 ${WEEK}`) && gapText.includes(`방법론 v${bookSnap.methodology_version}`), gapText.slice(0, 200));
  check(`global-gap: 글로벌 측정 주 ${bookGlobal.week_start}·방법론 v${bookGlobal.methodology_version} 표기`, gapText.includes(`글로벌 측정 주 ${bookGlobal.week_start}`) && gapText.includes(`방법론 v${bookGlobal.methodology_version}`));
  check('global-gap: 측정 주가 다르면 안내 문구 표시', (await gapEl.locator('[data-gg-week-diff="1"]').count()) === 1 && bookGap.weekDiffers);

  // top5 lists parity with raw JSON
  const koRows = await gapEl.locator('[data-gg-col="ko"] .gg-row').evaluateAll((els) => els.map((e) => ({ rank: e.dataset.ggRank, name: e.dataset.ggName, text: e.textContent })));
  const enRows = await gapEl.locator('[data-gg-col="en"] .gg-row').evaluateAll((els) => els.map((e) => ({ rank: e.dataset.ggRank, name: e.dataset.ggName, text: e.textContent })));
  const expKo = bookSnap.documents.rankings.rankings.slice().sort((a, b) => a.rank - b.rank).slice(0, 5);
  const expEn = bookGlobal.documents.rankings.rankings.slice().sort((a, b) => a.rank - b.rank).slice(0, 5);
  check('global-gap: 한국 TOP 5 = 한국어 스냅샷 rankings 상위 5', koRows.length === 5 && expKo.every((r, i) => koRows[i].rank === String(r.rank) && koRows[i].name === r.name && koRows[i].text.includes(r.name)), JSON.stringify(koRows.map((r) => r.name)));
  check('global-gap: 글로벌 TOP 5 = language=en 스냅샷 rankings 상위 5', enRows.length === 5 && expEn.every((r, i) => enRows[i].rank === String(r.rank) && enRows[i].name === r.name && enRows[i].text.includes(r.name)), JSON.stringify(enRows.map((r) => r.name)));
  const koHead = await gapEl.locator('[data-gg-col="ko"] .gg-col-head').innerText();
  const enHead = await gapEl.locator('[data-gg-col="en"] .gg-col-head').innerText();
  check('global-gap: 두 열 제목 = 한국 AI 6곳 / 글로벌(영어) AI 6곳', koHead.includes('한국 AI 6곳이 뽑은 TOP 5') && enHead.includes('글로벌(영어) AI 6곳이 뽑은 TOP 5'), `${koHead} | ${enHead}`);

  // match badges parity
  const koBadges = await gapEl.locator('[data-gg-col="ko"] .gg-match').evaluateAll((els) => els.map((e) => ({ on: e.dataset.ggMatch, text: e.textContent.trim() })));
  const enBadges = await gapEl.locator('[data-gg-col="en"] .gg-match').evaluateAll((els) => els.map((e) => ({ on: e.dataset.ggMatch, text: e.textContent.trim() })));
  let badgeOk = true;
  let badgeDetail = '';
  bookGap.top5Ko.forEach((r, i) => {
    const exp = r.match ? { on: '1', text: `글로벌 ${r.match.en.rank}위` } : { on: '0', text: '글로벌 TOP 20 밖' };
    if (!koBadges[i] || koBadges[i].on !== exp.on || koBadges[i].text !== exp.text) {
      badgeOk = false;
      badgeDetail = `ko idx ${i}: ${JSON.stringify(koBadges[i])} vs ${JSON.stringify(exp)}`;
    }
  });
  bookGap.top5En.forEach((r, i) => {
    const exp = r.match ? { on: '1', text: `한국 ${r.match.ko.rank}위` } : { on: '0', text: '한국 TOP 20 밖' };
    if (!enBadges[i] || enBadges[i].on !== exp.on || enBadges[i].text !== exp.text) {
      badgeOk = false;
      badgeDetail = `en idx ${i}: ${JSON.stringify(enBadges[i])} vs ${JSON.stringify(exp)}`;
    }
  });
  check('global-gap: TOP 5 행의 글로벌/한국 순위 배지 = 대조 결과', badgeOk, badgeDetail);

  // gap cards
  const koLeaderCard = gapEl.locator('[data-gg-card="ko-leader"]');
  const enLeaderCard = gapEl.locator('[data-gg-card="en-leader"]');
  const krCard = gapEl.locator('[data-gg-card="korean-brands"]');
  check('global-gap: 한국 1위 카드 = 한국어 1위 브랜드명', (await koLeaderCard.innerText()).includes(expKo[0].name));
  const enLMatch = bookGap.enLeader.match ? `ko-${bookGap.enLeader.match.ko.rank}` : 'out';
  check('global-gap: 글로벌 1위 카드 = 영어 1위 브랜드 + 한국 순위 값', (await enLeaderCard.innerText()).includes(expEn[0].name) && (await enLeaderCard.getAttribute('data-gg-value')) === enLMatch, `${await enLeaderCard.getAttribute('data-gg-value')} vs ${enLMatch}`);
  if (bookGap.enLeader.match && bookGap.enLeader.match.ko.rank > 1) {
    check('global-gap: "글로벌에선 1위인데 한국어 AI에선 N위" 문구', (await enLeaderCard.innerText()).includes(`글로벌에선 1위인데 한국어 AI에선 ${bookGap.enLeader.match.ko.rank}위`), await enLeaderCard.innerText());
  }
  check('global-gap: 한국 브랜드 진입 카드 = 한국 브랜드 수 / 진입 수', (await krCard.getAttribute('data-gg-kr-total')) === String(bookGap.koreanBrands.length) && (await krCard.getAttribute('data-gg-kr-in')) === String(bookGap.koreanBrandsInGlobal.length) && (await krCard.innerText()).replace(/\s+/g, ' ').includes(`${bookGap.koreanBrands.length}곳 중 ${bookGap.koreanBrandsInGlobal.length}곳 진입`), await krCard.innerText());

  // matched fold
  const mSummary = page.locator('#global-matched > summary');
  await mSummary.scrollIntoViewIfNeeded();
  check('global-gap: 함께 오른 브랜드 접이식 요약', (await mSummary.innerText()).includes(`양쪽 TOP 20에 함께 오른 브랜드 ${bookGap.matchedCount}쌍`), await mSummary.innerText());
  await page.locator('#global-matched > summary').click();
  await page.waitForFunction(() => document.querySelector('#global-matched')?.open === true);
  const pairRows = await page.locator('#global-matched tbody tr').evaluateAll((els) => els.map((e) => ({ pair: e.dataset.ggPair, ko: e.querySelector('.gg-cell-ko')?.textContent, en: e.querySelector('.gg-cell-en')?.textContent, cells: [...e.querySelectorAll('td')].map((td) => td.textContent.trim()) })));
  check('global-gap: 함께 오른 브랜드 표 행 수 = 대조 쌍 수', pairRows.length === bookGap.matchedCount, `${pairRows.length} vs ${bookGap.matchedCount}`);
  let pairOk = pairRows.length === bookGap.matchedCount;
  let pairDetail = '';
  if (pairOk) {
    bookGap.matchedRows.forEach((m, i) => {
      const got = pairRows[i];
      if (got.ko !== m.ko.name || got.en !== m.en.name || got.cells[0] !== String(m.ko.rank) || got.cells[2] !== String(m.en.rank) || got.cells[4] !== (m.koMention ? fmtPct(m.koMention.rate, 1) : '—') || got.cells[5] !== (m.enMention ? fmtPct(m.enMention.rate, 1) : '—')) {
        pairOk = false;
        pairDetail = `idx ${i}: ${JSON.stringify(got)} vs ${m.ko.name} ↔ ${m.en.name}`;
      }
    });
  }
  check('global-gap: 대조 표 값 = 한국/글로벌 순위·표기·언급률', pairOk, pairDetail);

  const mmSummary = page.locator('#global-models > summary');
  check('global-gap: AI 모델 구성 차이 요약 = 공통 4 · 글로벌만 2 · 한국만 2', (await mmSummary.innerText()).replace(/\s+/g, ' ').includes(`공통 ${bookGap.surfaces.commonModels.length}곳 · 글로벌만 ${bookGap.surfaces.enOnlyModels.length}곳 · 한국만 ${bookGap.surfaces.koOnlyModels.length}곳`), await mmSummary.innerText());
  await page.locator('#global-models > summary').click();
  await page.waitForFunction(() => document.querySelector('#global-models')?.open === true);
  const modelText = (await page.locator('#global-models').innerText()).replace(/\s+/g, ' ');
  check('global-gap: 모델 구성 — 글로벌만 Microsoft Copilot / 한국만 네이버 AI 브리핑·네이버 AI탭', bookGap.surfaces.enOnlyModels.every((m) => modelText.includes(m.name)) && bookGap.surfaces.koOnlyModels.every((m) => modelText.includes(m.name)), modelText.slice(0, 200));
  checkNoOverflow('global-gap 데스크톱', await overflowInfo(page));

  await gapEl.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'v5-global-desktop.png') });

  // --- A3) creditcards: no common brands (zero-match note) + action pack (category)
  await page.goto(`${BASE}#/c/${CC}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-section="global-gap"][data-global-status="ready"]');
  await page.waitForTimeout(250);
  check('global-gap(신용카드): 공통 브랜드 0쌍', ccGap.matchedCount === 0 && (await page.locator('#global-matched > summary').innerText()).includes('0쌍'));
  await page.locator('#global-matched > summary').click();
  await page.waitForFunction(() => document.querySelector('#global-matched')?.open === true);
  check('global-gap(신용카드): 공통 브랜드 없음 안내 문구', (await page.locator('#global-matched').innerText()).includes('이름이 겹치는 브랜드가 없습니다'));

  const apPanel = page.locator('[data-actionpack][data-actionpack-scope="category"]');
  check('action-pack(summary): 생성 전 준비 상태 + 버튼 라벨', (await apPanel.getAttribute('data-actionpack-ready')) === '0' && (await apPanel.locator('[data-action="generate-actionpack"]').innerText()).trim() === '실전 액션팩 생성');
  await apPanel.locator('[data-action="generate-actionpack"]').scrollIntoViewIfNeeded();
  await apPanel.locator('[data-action="generate-actionpack"]').click();
  await page.waitForSelector('[data-ap-markdown]');
  await page.waitForTimeout(200);

  const md = await page.locator('[data-ap-markdown]').innerText();
  const doms = ccSnap.documents.citations.domains;
  const top3 = doms.slice(0, 3);
  const topUrlTitle = doms[0].urls?.[0]?.title || '';
  const disclaimer = DISCLAIMER;
  check('action-pack(summary): 면책 문구 표시(화면 + Markdown)', (await page.locator('[data-ap-disclaimer]').innerText()).includes(disclaimer) && md.includes(disclaimer) && (await page.locator('[data-report-sheet]').innerText()).includes(disclaimer));
  check('action-pack(summary): 카테고리명·측정 주·출처 표기', md.includes('# 신용카드 실전 액션팩') && md.includes(`측정 주: ${WEEK}`) && md.includes('GenRank.com') && md.includes(ccSnap.source.category_url));
  check('action-pack(summary): 인용 도메인 TOP 3 (실제 스냅샷 값)', top3.every((d) => md.includes(d.domain)) && md.includes(`| 1 | ${top3[0].domain} |`) && md.includes(fmtPct(top3[0].responses / doms.reduce((a, x) => a + x.responses, 0), 1)), top3.map((d) => d.domain).join(','));
  check('action-pack(summary): 대표 인용 URL 제목 패턴이 실제 제목과 일치', md.includes(topUrlTitle.slice(0, 20)) && md.includes('## 2. 실제 인용 URL 제목 패턴'));
  const titleCands = md.match(/^\d+\. \((순위·비교형|가이드·체크리스트형|수치·데이터형)\)/gm) || [];
  check('action-pack(summary): 제목 후보 3개(3가지 유형)', titleCands.length === 3 && md.includes('## 3. 제목 후보 3개'));
  check('action-pack(summary): 비교 포인트 = 1위 vs 2위', md.includes(`## 4. 비교 포인트 — ${ccSnap.documents.rankings.rankings[0].name} vs 2위 ${ccSnap.documents.rankings.rankings[1].name}`));
  const checks = md.match(/^- \[ \] /gm) || [];
  check('action-pack(summary): 핵심 체크리스트 5개 이상', checks.length >= 5 && md.includes('## 5. 핵심 체크리스트'), checks.length);
  const apPanelText = await page.locator('[data-actionpack][data-actionpack-scope="category"]').innerText();
  check('action-pack(summary): 금지 AI 문체·옛 지표명 없음', !BANNED_COPY.some((w) => md.includes(w)) && !BANNED_COPY.some((w) => apPanelText.includes(w)), BANNED_COPY.filter((w) => md.includes(w) || apPanelText.includes(w)).join(', '));

  // Markdown 복사
  await page.locator('[data-action="copy-actionpack"]').click();
  await page.waitForFunction(() => document.querySelector('[data-ap-feedback]')?.textContent.includes('복사'));
  const clip = await page.evaluate(() => navigator.clipboard.readText());
  check('action-pack(summary): Markdown 복사 → 클립보드 = 화면 Markdown', clip === md, `${clip.length} vs ${md.length}`);

  // .md 다운로드
  const [dlMd] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download-actionpack"]').click()]);
  const mdFile = path.join(SHOTS, 'v5-actionpack-summary.md');
  await dlMd.saveAs(mdFile);
  const mdDownloaded = fs.readFileSync(mdFile, 'utf8');
  check('action-pack(summary): .md 다운로드 파일명·내용', dlMd.suggestedFilename() === `${CC}-actionpack.md` && mdDownloaded === md, `${dlMd.suggestedFilename()} / ${mdDownloaded.length}B`);

  // 원페이지 리포트 DOM
  const sheet = page.locator('[data-report-sheet]');
  const sheetText = (await sheet.innerText()).replace(/\s+/g, ' ');
  check('원페이지 리포트: 제목·배지·측정 주·출처', sheetText.includes('신용카드 실전 액션팩') && sheetText.includes('카테고리 공략') && sheetText.includes(`측정 주 ${WEEK}`) && sheetText.includes('출처: GenRank.com'), sheetText.slice(0, 200));
  check('원페이지 리포트: KPI 4개', (await sheet.locator('.rs-kpi').count()) === 4);
  check('원페이지 리포트: 공략 출처 TOP 3 행', (await sheet.locator('[data-report-domain]').count()) === 3 && (await sheet.locator('[data-report-domain]').evaluateAll((els) => els.map((e) => e.dataset.reportDomain))).join(',') === top3.map((d) => d.domain).join(','));
  check('원페이지 리포트: 제목 후보 3 · 체크리스트 5+', (await sheet.locator('.rs-titles li').count()) === 3 && (await sheet.locator('.rs-check li').count()) >= 5);

  // 인쇄 / PDF 저장 — window.print 호출 + body.printing-report + @media print 1장
  await page.evaluate(() => {
    window.__printCalls = 0;
    window.print = () => {
      window.__printCalls += 1;
    };
  });
  await page.locator('[data-action="print-report"]').click();
  await page.waitForTimeout(150);
  check('원페이지 리포트: 인쇄 버튼 → window.print() 1회 호출', (await page.evaluate(() => window.__printCalls)) === 1);
  check('원페이지 리포트: 인쇄 모드 클래스 적용', await page.evaluate(() => document.body.classList.contains('printing-report')));
  await page.emulateMedia({ media: 'print' });
  await page.waitForTimeout(200);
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
      mediaCards: hidden('.media-card'),
      gap: hidden('[data-section="global-gap"]'),
      markdown: hidden('[data-ap-markdown]'),
      docPane: hidden('.ap-doc'),
      toolbar: hidden('.ap-toolbar'),
      sheetVisible: shown('[data-report-sheet]'),
      sheetW: Math.round(r.width),
      sheetH: Math.round(r.height),
      sheetTop: Math.round(r.top),
    };
  });
  check('인쇄(@media print): 헤더·푸터·탭·본문·Markdown·전역 패널 숨김', printState.header && printState.footer && printState.catHead && printState.tabBar && printState.mediaCards && printState.gap && printState.markdown && printState.docPane && printState.toolbar, JSON.stringify(printState));
  check('인쇄(@media print): 원페이지 리포트만 표시', printState.sheetVisible && printState.sheetH > 200 && printState.sheetH <= 1060, JSON.stringify(printState));
  const pdf = await page.pdf({ preferCSSPageSize: true, printBackground: true });
  const pdfLatin = pdf.toString('latin1');
  const pdfPages = (pdfLatin.match(/\/Type\s*\/Page\b/g) || []).length;
  fs.writeFileSync(path.join(SHOTS, 'v5-report-print.pdf'), pdf);
  check('인쇄(@media print): PDF 저장 = A4 정확히 1장', pdfPages === 1, `pages=${pdfPages}, bytes=${pdf.length}, sheetH=${printState.sheetH}`);
  await page.emulateMedia({ media: 'screen' });
  await page.evaluate(() => document.body.classList.remove('printing-report'));
  await page.waitForTimeout(150);

  // screenshot: action pack open
  await page.locator('.ap-panel[data-actionpack-scope="category"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'v5-actionpack-desktop.png') });
  await ctx.close();
}

// =====================================================================
// B. Brand tab — 실전 액션팩(브랜드) + 내 브랜드 AI 성적표 PNG/복사 (desktop)
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  const page = await ctx.newPage();
  attach(page);

  const brandSlug = '신한카드-deep-oil';
  await page.goto(`${BASE}#/c/${CC}?tab=brand&brand=${encodeURIComponent(brandSlug)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-scorecard]');
  await page.waitForTimeout(400);

  // expected numbers from raw snapshot (independent math)
  const docs = ccSnap.documents;
  const rankById = new Map(docs.rankings.rankings.map((r) => [r.id, r.rank]));
  const mxRows = docs.matrix.rows.map((r) => ({ ...r, rank: rankById.has(r.id) ? rankById.get(r.id) : r.rank })).sort((a, b) => a.rank - b.rank);
  const surfaces = docs.matrix.surfaces;
  const row2 = mxRows[1];
  const row1 = mxRows[0];
  const rates = row2.cells.map((c) => c.mentions / c.trials);
  const worstIdx = rates.indexOf(Math.min(...rates));
  const bestIdx = rates.indexOf(Math.max(...rates));
  const myRate = row2.total.mentions / row2.total.trials;
  const benchRate = row1.total.mentions / row1.total.trials;
  const gap = myRate - benchRate;
  const mentioned = row2.cells.filter((c) => c.mentions > 0).length;

  // --- 성적표 패널
  const sc = page.locator('[data-scorecard]');
  check('scorecard: 브랜드·순위 속성', (await sc.getAttribute('data-scorecard-brand')) === row2.name && (await sc.getAttribute('data-scorecard-rank')) === '2', `${await sc.getAttribute('data-scorecard-brand')} / ${await sc.getAttribute('data-scorecard-rank')}`);
  const canvasAttrs = await page.locator('[data-scorecard-canvas]').evaluate((c) => ({ w: c.width, h: c.height, cssW: Math.round(c.getBoundingClientRect().width), raf: typeof c.getContext === 'function' }));
  check('scorecard: canvas 1200×630 미리보기', canvasAttrs.w === 1200 && canvasAttrs.h === 630 && canvasAttrs.cssW > 300, JSON.stringify(canvasAttrs));
  const px = await page.locator('[data-scorecard-canvas]').evaluate((c) => {
    const ctx = c.getContext('2d');
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let bright = 0;
    let dark = 0;
    let colored = 0;
    for (let i = 0; i < d.length; i += 4 * 97) {
      const r = d[i];
      const g = d[i + 1];
      const b = d[i + 2];
      if (r > 220 && g > 220 && b > 220) bright += 1;
      if (r < 40 && g < 40 && b < 80) dark += 1;
      if (Math.abs(r - b) > 40 || Math.abs(g - b) > 40) colored += 1;
    }
    return { bright, dark, colored, total: d.length / (4 * 97) };
  });
  check('scorecard: canvas에 배경·카드·텍스트가 실제로 그려짐', px.bright > 30 && px.dark > 200 && px.colored > 50, JSON.stringify(px));

  const scText = await page.locator('[data-scorecard-text]').innerText();
  const expLink = `${BASE}#/c/${CC}?tab=brand&brand=${encodeURIComponent(brandSlug)}`;
  check('scorecard 요약: 브랜드·카테고리·순위·노출', scText.includes(`[GeoScope] ${row2.name} — 신용카드 AI 성적표`) && scText.includes(`종합 2위 · AI ${mentioned}/6곳 언급 · 언급률 ${fmtPct(myRate, 1)}`), scText.slice(0, 200));
  check('scorecard 요약: 가장 강한/약한 AI = 언급률 최고/최저 AI', scText.includes(`가장 강한 AI: ${SHORT[surfaces[bestIdx].model_id]} ${fmtPct(rates[bestIdx], 1)}`) && scText.includes(`가장 약한 AI: ${SHORT[surfaces[worstIdx].model_id]} ${fmtPct(rates[worstIdx], 1)}`), scText);
  check('scorecard 요약: 1위 대비 격차', scText.includes(`1위 ${row1.name} 대비: ${signedPp(gap)}`), scText);
  check(`scorecard 요약: 측정 주 ${WEEK} · 출처: GenRank.com · 링크`, scText.includes(`측정 주 ${WEEK} · 출처: GenRank.com`) && scText.includes(expLink), scText);

  // 요약 복사
  await page.locator('[data-action="copy-scorecard"]').click();
  await page.waitForFunction(() => document.querySelector('[data-scorecard-feedback]')?.textContent.includes('복사'));
  const scClip = await page.evaluate(() => navigator.clipboard.readText());
  check('scorecard: 요약 링크·텍스트 복사 → 클립보드 일치', scClip === scText, `${scClip.length} vs ${scText.length}`);

  // PNG 저장
  const [dlPng] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download-scorecard"]').click()]);
  const pngName = dlPng.suggestedFilename();
  const pngPath = path.join(SHOTS, 'v5-scorecard-export.png');
  await dlPng.saveAs(pngPath);
  const buf = fs.readFileSync(pngPath);
  const sigOk = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const w = buf.readUInt32BE(16);
  const h = buf.readUInt32BE(20);
  check('scorecard: PNG 저장 파일명·시그니처·크기', /^geoscope-scorecard-.+\.png$/.test(pngName) && sigOk && buf.length > 20000, `${pngName} ${buf.length}B sig=${sigOk}`);
  check('scorecard: PNG 해상도 1200×630', w === 1200 && h === 630, `${w}×${h}`);
  await page.waitForFunction(() => document.querySelector('[data-scorecard-feedback]')?.textContent.includes('저장'));
  check('scorecard: 저장 완료 피드백', (await page.locator('[data-scorecard-feedback]').innerText()).includes(pngName));

  await sc.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'v5-scorecard-desktop.png') });

  // --- 브랜드 탭 실전 액션팩
  const apB = page.locator('[data-actionpack][data-actionpack-scope="brand"]');
  check('action-pack(brand): 패널 존재 · 생성 전', (await apB.count()) === 1 && (await apB.getAttribute('data-actionpack-ready')) === '0');
  await apB.locator('[data-action="generate-actionpack"]').scrollIntoViewIfNeeded();
  await apB.locator('[data-action="generate-actionpack"]').click();
  await page.waitForSelector('[data-actionpack-scope="brand"] [data-ap-markdown]');
  await page.waitForTimeout(200);
  const mdB = await page.locator('[data-actionpack-scope="brand"] [data-ap-markdown]').innerText();
  const topD = docs.citations.domains.slice(0, 3);
  const row2Score = docs.rankings.rankings.find((r) => r.name === row2.name).score;
  check('action-pack(brand): 제목·대상 브랜드·비교 기준(1위)', mdB.includes('# 신용카드 실전 액션팩 — 2위 신한카드 Deep Oil') && mdB.includes(`대상 브랜드: ${row2.name} (2위, 점수 ${Number(row2Score).toLocaleString('ko-KR', { maximumFractionDigits: 1 })})`) && mdB.includes(`비교 기준: 1위 ${row1.name}`), mdB.slice(0, 600));
  check('action-pack(brand): 면책 문구', mdB.includes(DISCLAIMER));
  check('action-pack(brand): 지금 먼저 공략할 출처 TOP 3 = 인용 상위 3개 도메인', topD.every((d) => mdB.includes(d.domain)));
  check('action-pack(brand): AI별 비교표 = 6개 AI 언급률·차이', surfaces.every((s) => mdB.includes(`| ${SHORT[s.model_id]} |`)) && mdB.includes(fmtPct(myRate, 1)) && mdB.includes(fmtPct(benchRate, 1)) && mdB.includes(signedPp(gap)), `my=${fmtPct(myRate, 1)} bench=${fmtPct(benchRate, 1)} gap=${signedPp(gap)}`);
  check('action-pack(brand): 가장 약한 AI·가장 강한 AI 문구', mdB.includes(`가장 약한 AI: ${SHORT[surfaces[worstIdx].model_id]} ${fmtPct(rates[worstIdx], 1)}`) && mdB.includes(`가장 강한 AI: ${SHORT[surfaces[bestIdx].model_id]} ${fmtPct(rates[bestIdx], 1)}`));
  check('action-pack(brand): 제목 후보 3개(브랜드명·경쟁사 포함)', ((mdB.match(/^\d+\. \((순위·비교형|가이드·체크리스트형|수치·데이터형)\)/gm) || []).length === 3) && mdB.includes(`${row2.name} vs ${row1.name}`));
  check('action-pack(brand): 체크리스트 5개 이상 + 경쟁사 출처 안내', (mdB.match(/^- \[ \] /gm) || []).length >= 5 && mdB.includes(`경쟁사 ${row1.name}`));
  check('action-pack(brand): 금지 AI 문체 없음', !BANNED_COPY.some((w) => mdB.includes(w)));
  const sheetB = (await page.locator('[data-actionpack-scope="brand"] [data-report-sheet]').innerText()).replace(/\s+/g, ' ');
  check('원페이지 리포트(brand): 비교 기준·KPI·브랜드명', sheetB.includes(`브랜드 공략 · 2위 ${row2.name}`) && sheetB.includes(`${row2.name} 언급률`) && sheetB.includes(`vs ${row1.name}`), sheetB.slice(0, 240));
  const [dlB] = await Promise.all([page.waitForEvent('download'), page.locator('[data-actionpack-scope="brand"] [data-action="download-actionpack"]').click()]);
  check('action-pack(brand): .md 다운로드 파일명 = 카테고리-브랜드-actionpack.md', dlB.suggestedFilename() === `${CC}-${brandSlug}-actionpack.md`, dlB.suggestedFilename());
  await apB.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'v5-actionpack-brand-desktop.png') });

  // rank #1 brand → benchmark is co-mentioned rival (not "1위 대비")
  await page.goto(`${BASE}#/c/${CC}?tab=brand&brand=${encodeURIComponent('신한카드-mr-life')}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-scorecard]');
  await page.waitForTimeout(350);
  const sc1 = await page.locator('[data-scorecard-text]').innerText();
  check('scorecard(1위 브랜드): 1순위 경쟁사 대비 라벨', sc1.includes('1순위 경쟁사 신한카드 Deep Oil 대비:'), sc1);
  await ctx.close();
}

// =====================================================================
// C. Mobile 375×812 — global gap · action pack · scorecard overflow 0 + PNG download
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: ORIGIN });
  const page = await ctx.newPage();
  attach(page);

  await page.goto(`${BASE}#/c/${BOOK}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-section="global-gap"][data-global-status="ready"]');
  await page.waitForTimeout(300);
  checkNoOverflow('mobile(v5) global-gap', await overflowInfo(page));
  await page.locator('[data-section="global-gap"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SHOTS, 'v5-global-mobile.png') });

  await page.locator('[data-actionpack][data-actionpack-scope="category"] [data-action="generate-actionpack"]').scrollIntoViewIfNeeded();
  await page.locator('[data-actionpack][data-actionpack-scope="category"] [data-action="generate-actionpack"]').click();
  await page.waitForSelector('[data-ap-markdown]');
  await page.waitForTimeout(250);
  checkNoOverflow('mobile(v5) action-pack(summary)', await overflowInfo(page));
  const mdBox = await page.locator('[data-ap-markdown]').boundingBox();
  check('mobile(v5): Markdown 초안이 화면 폭 안에 표시', mdBox && mdBox.width <= 375 && mdBox.height > 150, JSON.stringify(mdBox));
  const sheetBox = await page.locator('[data-report-sheet]').boundingBox();
  check('mobile(v5): 원페이지 리포트가 화면 폭 안에 표시', sheetBox && sheetBox.width <= 375 && sheetBox.height > 400, JSON.stringify(sheetBox));
  await page.locator('.ap-panel[data-actionpack-scope="category"]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SHOTS, 'v5-actionpack-mobile.png') });

  await page.goto(`${BASE}#/c/${CC}?tab=brand&brand=${encodeURIComponent('신한카드-deep-oil')}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-scorecard]');
  await page.waitForTimeout(400);
  checkNoOverflow('mobile(v5) scorecard(brand tab)', await overflowInfo(page));
  const scBox = await page.locator('[data-scorecard-canvas]').boundingBox();
  check('mobile(v5): 성적표 미리보기 canvas 폭 ≤ 375', scBox && scBox.width <= 375 && scBox.width >= 250 && Math.abs(scBox.height / scBox.width - 630 / 1200) < 0.03, JSON.stringify(scBox));
  const visible = await page.locator('[data-scorecard-canvas]').isVisible();
  check('mobile(v5): 성적표 미리보기 화면에 표시', visible);
  await page.locator('[data-scorecard]').scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'v5-scorecard-mobile.png') });

  const [dlM] = await Promise.all([page.waitForEvent('download'), page.locator('[data-action="download-scorecard"]').click()]);
  const mPath = path.join(SHOTS, 'v5-scorecard-mobile-export.png');
  await dlM.saveAs(mPath);
  const bufM = fs.readFileSync(mPath);
  check('mobile(v5): PNG 다운로드 정상 (파일·1200×630)', /\.png$/.test(dlM.suggestedFilename()) && bufM.readUInt32BE(16) === 1200 && bufM.readUInt32BE(20) === 630 && bufM.length > 20000, `${dlM.suggestedFilename()} ${bufM.length}B`);
  await page.locator('[data-action="copy-scorecard"]').click();
  await page.waitForFunction(() => document.querySelector('[data-scorecard-feedback]')?.textContent.includes('복사'));
  check('mobile(v5): 요약 링크·텍스트 복사 동작', (await page.evaluate(() => navigator.clipboard.readText())).includes('[GeoScope] 신한카드 Deep Oil'));
  await ctx.close();
}

// =====================================================================
// D. Live proxy mode — language=en simultaneous fetch (mock upstream)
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
    const m = subpath.match(/^\/categories\/([^/]+)\/(rankings|matrix|citations|history|graph|questions)$/);
    if (m) {
      const key = m[1];
      const docName = m[2];
      const snapPath = path.join(DATA, 'categories', `${key}.json`);
      if (!fs.existsSync(snapPath)) return send(404, { error: 'not found', code: 'NOT_FOUND' });
      const snap = readJson(snapPath);
      if (docName === 'questions') return send(200, { category: snap.documents.rankings.category, questions: [] });
      if (language === 'en') {
        if (key === 'services-food') {
          // negative scenario: upstream answers the en request with the ko document → app must discard it
          return send(200, snap.documents[docName]);
        }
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

    // products-beauty is NOT in the static global set → in live mode the en index is fetched live
    await page.goto(`${BASE}#/c/${NOGLOBAL}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-section="global-gap"]');
    await page.waitForFunction(() => document.querySelector('[data-section="global-gap"]')?.dataset.globalStatus === 'ready', null, { timeout: 15000 });
    await page.waitForTimeout(250);
    const enTop5 = phonesGlobal.documents.rankings.rankings.slice().sort((a, b) => a.rank - b.rank).slice(0, 5).map((r) => r.name);
    const liveEnRows = await page.locator('[data-section="global-gap"] [data-gg-col="en"] .gg-row').evaluateAll((els) => els.map((e) => e.dataset.ggName));
    check('live(v5): 비수집 카테고리도 라이브로 한국 vs 글로벌 갭 표시', (await page.locator('[data-section="global-gap"]').getAttribute('data-global-status')) === 'ready' && liveEnRows.join('|') === enTop5.join('|'), JSON.stringify(liveEnRows));
    check('live(v5): 프록시에 language=en rankings 호출 기록', mock.log.some((r) => r.path === `/categories/${NOGLOBAL}/rankings` && r.language === 'en'));
    check('live(v5): 프록시에 language=en matrix 호출 기록', mock.log.some((r) => r.path === `/categories/${NOGLOBAL}/matrix` && r.language === 'en'));
    check('live(v5): 한국어 문서는 language=ko로 호출', mock.log.some((r) => r.path === `/categories/${NOGLOBAL}/rankings` && r.language === 'ko'));
    const liveKoTop = await page.locator('[data-section="global-gap"] [data-gg-col="ko"] .gg-row').evaluateAll((els) => els.map((e) => e.dataset.ggName));
    const beautyKo = readJson(path.join(DATA, 'categories', `${NOGLOBAL}.json`)).documents.rankings.rankings.slice().sort((a, b) => a.rank - b.rank).slice(0, 5).map((r) => r.name);
    check('live(v5): 한국 TOP 5 = 라이브 한국어 rankings', liveKoTop.join('|') === beautyKo.join('|'), JSON.stringify(liveKoTop));
    checkNoOverflow('live(v5) 요약 데스크톱', await overflowInfo(page));
    await page.screenshot({ path: path.join(SHOTS, 'v5-global-live-desktop.png') });

    // negative: upstream answers en request with a ko document → discarded, graceful note, no error
    await page.goto(`${BASE}#/c/services-food`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-section="global-gap"]');
    await page.waitForFunction(() => document.querySelector('[data-section="global-gap"]')?.dataset.globalStatus === 'unavailable', null, { timeout: 15000 });
    await page.waitForTimeout(200);
    check('live(v5): 영어 인덱스가 아닌 응답은 버리고 안내 문구', (await page.locator('[data-section="global-gap"]').innerText()).includes('글로벌(영어) 지수를 지금 불러오지 못했습니다'));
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

await browser.close();

// ---------- global error hygiene ----------
check('런타임(v5): 콘솔 에러 0건', errors.console.length === 0, JSON.stringify(errors.console.slice(0, 5)));
check('런타임(v5): 페이지 에러 0건', errors.page.length === 0, JSON.stringify(errors.page.slice(0, 5)));
check('런타임(v5): HTTP 4xx/5xx 0건', errors.http.length === 0, JSON.stringify(errors.http.slice(0, 5)));

const passed = results.filter((r) => r.ok).length;
console.log(`GeoScope v5 E2E: ${passed}/${results.length} checks passed, failures=${failures}`);
console.log(`console errors=${errors.console.length}, page errors=${errors.page.length}, http errors=${errors.http.length}`);
for (const r of results.filter((x) => !x.ok)) console.log(`FAIL  ${r.name}  → ${r.detail}`);
if (process.env.E2E_VERBOSE) for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
const summary = { total: results.length, passed, failures, consoleErrors: errors.console.length, pageErrors: errors.page.length, httpErrors: errors.http, checks: results };
fs.writeFileSync(path.join(ROOT, 'raw', 'e2e-v5-report.json'), JSON.stringify(summary, null, 2));
process.exit(failures ? 1 : 0);
