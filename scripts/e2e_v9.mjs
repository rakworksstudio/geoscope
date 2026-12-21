#!/usr/bin/env node
// GeoScope v9 E2E — "월요일 아침 3초 브리핑" 재설계 검증.
//   1) 로컬 dist/ (기본) 또는 라이브(GEOSCOPE_URL=https://geoscope-21z.pages.dev/)를 Playwright로 열어
//      홈·진단·대질·브랜드·미리보기·404 화면의 3초 결론, 근거 3개, 공략 출처 TOP3, 상세 탭,
//      모바일 375px 스크롤 3화면 규칙, 가로 넘침 0, 콘솔/CORS/HTTP 오류 0, 대비 AA 0을 검증합니다.
//   2) 스크린샷: raw/screenshots/v9/  ·  리포트: raw/e2e-v9-report.json
// 사용:
//   PW_MODULE=/path/to/playwright node scripts/e2e_v9.mjs
//   GEOSCOPE_URL=https://geoscope-21z.pages.dev/ PW_MODULE=... node scripts/e2e_v9.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_MODULE || 'playwright');
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.resolve(ROOT, process.env.E2E_OUT || 'raw/screenshots/v9');
const URL_ENV = process.env.GEOSCOPE_URL || '';
fs.mkdirSync(OUT, { recursive: true });

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};

function serveDist() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      let p = decodeURIComponent(url.pathname);
      if (p === '/') p = '/index.html';
      const file = path.join(DIST, p);
      if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('not found');
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}/` }));
  });
}

const results = [];
function note(ok, name, detail = '') {
  results.push({ ok: !!ok, name, detail });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${detail ? ` :: ${detail}` : ''}`);
}

const local = URL_ENV ? null : await serveDist();
const BASE = URL_ENV || local.base;
const TARGET = URL_ENV ? 'live' : 'local';
console.log(`TARGET=${TARGET} BASE=${BASE} OUT=${path.relative(ROOT, OUT)}`);

const browser = await chromium.launch();
const errors = { console: [], page: [], http: [], cors: [] };

async function open(name, hash, viewport, { full = true, wait = 1600, expect404 = false } = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1 });
  const page = await ctx.newPage();
  const requests = [];
  page.on('request', (r) => requests.push(r.url()));
  page.on('console', (m) => {
    if (m.type() === 'error') {
      if (expect404 && /Failed to load resource/.test(m.text())) return;
      errors.console.push(`[${name}] ${m.text()}`);
      if (/CORS|Access-Control|preflight/i.test(m.text())) errors.cors.push(`[${name}] ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => errors.page.push(`[${name}] ${e.message}`));
  page.on('response', (r) => {
    const u = r.url();
    if (expect404 && r.status() >= 400) return;
    if (r.status() >= 400 && !u.includes('favicon')) errors.http.push(`[${name}] ${r.status()} ${u}`);
  });
  await page.goto(BASE + hash, { waitUntil: 'domcontentloaded', timeout: 45000 });
  try {
    await page.waitForLoadState('networkidle', { timeout: 25000 });
  } catch {
    /* live api can be chatty */
  }
  await page.waitForTimeout(wait);
  const shot = path.join(OUT, `${name}.png`);
  await page.screenshot({ path: shot, fullPage: full });
  if (full) await page.screenshot({ path: path.join(OUT, `${name}-viewport.png`), fullPage: false });
  return { ctx, page, shot, requests };
}

async function metrics(page) {
  return page.evaluate(() => {
    const q = (s) => document.querySelector(s);
    const top = (el) => (el ? Math.round(el.getBoundingClientRect().top + window.scrollY) : null);
    const bottom = (el) => (el ? Math.round(el.getBoundingClientRect().bottom + window.scrollY) : null);
    const height = (el) => (el ? Math.round(el.getBoundingClientRect().height) : null);
    const out = {
      iw: window.innerWidth,
      sw: document.documentElement.scrollWidth,
      sh: document.documentElement.scrollHeight,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      viewportH: window.innerHeight,
    };
    const c = q('[data-conclusion="1"]');
    out.conclusion = c
      ? {
          top: top(c),
          bottom: bottom(c),
          height: height(c),
          status: c.getAttribute('data-status'),
          sentence: (q('[data-conclusion-sentence]')?.innerText || '').replace(/\s+/g, ' ').trim(),
          inFirstViewport: top(c) < window.innerHeight && bottom(q('[data-conclusion-sentence]')) <= window.innerHeight + 1,
          sentenceVisible: top(q('[data-conclusion-sentence]')) < window.innerHeight,
        }
      : null;
    const ev = q('[data-evidence-grid]');
    out.evidence = ev ? { top: top(ev), bottom: bottom(ev), count: ev.querySelectorAll('[data-evidence]').length } : null;
    const top3 = q('[data-section="top-sources"]');
    out.topSources = top3 ? { top: top(top3), bottom: bottom(top3) } : null;
    const det = q('[data-section="diag-details"]');
    out.details = det ? { top: top(det), bottom: bottom(det) } : null;
    const hero = q('.v9-hero');
    out.hero = hero ? { height: height(hero), h1: (q('.v9-hero h1')?.innerText || '').replace(/\s+/g, ' ').trim() } : null;
    const hl = q('.v9-highlights');
    out.highlights = hl ? { top: top(hl), height: height(hl) } : null;
    const grid = q('.v9-cat-grid');
    out.catGrid = grid ? { top: top(grid), height: height(grid) } : null;
    out.h1Count = document.querySelectorAll('h1').length;
    return out;
  });
}

/** Contrast audit: visible text vs effective background, WCAG AA (4.5 / 3 for large text). */
async function contrastAudit(page) {
  return page.evaluate(() => {
    const parse = (c) => {
      const m = c.match(/rgba?\(([^)]+)\)/);
      if (!m) return null;
      const p = m[1].split(',').map((x) => parseFloat(x));
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    };
    const lin = (v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const lum = ({ r, g, b }) => 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const ratio = (a, b) => {
      const l1 = lum(a);
      const l2 = lum(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    };
    const blend = (fg, bg) => ({ r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a), a: 1 });
    const bgOf = (el) => {
      let cur = el;
      let acc = null;
      while (cur && cur !== document.documentElement) {
        const cs = getComputedStyle(cur);
        if (cs.backgroundImage && cs.backgroundImage.includes('gradient')) {
          if (cur.closest('.v9-hero') || cur.closest('.site-header')) return { r: 10, g: 15, b: 28, a: 1 };
        }
        const c = parse(cs.backgroundColor);
        if (c && c.a > 0) {
          acc = acc ? blend(acc, c) : c;
          if (acc.a >= 0.999) return acc;
        }
        cur = cur.parentElement;
      }
      const body = parse(getComputedStyle(document.body).backgroundColor);
      const base = body && body.a > 0 ? body : { r: 255, g: 255, b: 255, a: 1 };
      return acc ? blend(acc, base) : base;
    };
    const bad = [];
    let checked = 0;
    for (const el of document.querySelectorAll('body *')) {
      if (['SCRIPT', 'STYLE', 'SVG', 'PATH', 'CIRCLE', 'RECT'].includes(el.tagName)) continue;
      if (el.closest('[aria-hidden="true"]')) continue;
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 0);
      if (!hasText) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden' || parseFloat(cs.opacity) === 0) continue;
      const r = el.getBoundingClientRect();
      if (r.width < 2 || r.height < 2) continue;
      const fg0 = parse(cs.color);
      if (!fg0) continue;
      const bg = bgOf(el);
      const fg = fg0.a < 1 ? blend(fg0, bg) : fg0;
      const rr = ratio(fg, bg);
      const size = parseFloat(cs.fontSize);
      const bold = parseInt(cs.fontWeight, 10) >= 700;
      const need = size >= 24 || (bold && size >= 18.66) ? 3 : 4.5;
      checked += 1;
      if (rr + 0.05 < need) bad.push({ text: el.textContent.trim().replace(/\s+/g, ' ').slice(0, 42), cls: String(el.className).slice(0, 50), ratio: +rr.toFixed(2), need });
    }
    return { checked, badCount: bad.length, bad: bad.slice(0, 8) };
  });
}

async function checkContrast(label, page) {
  const c = await contrastAudit(page);
  note(c.badCount === 0, `${label}: 텍스트 대비 AA 미달 0`, `${c.checked}개 텍스트 · bad=${c.badCount} ${c.bad.map((b) => `${b.ratio} ${b.text}`).join(' | ')}`);
}

const ALL_PAGES = [];

// 1) Home desktop
{
  const { ctx, page, requests } = await open('home-desktop', '#/', { width: 1280, height: 900 });
  const m = await metrics(page);
  console.log('HOME desktop', JSON.stringify(m));
  note(m.overflow <= 0, 'desktop home 가로 넘침 0', `sw=${m.sw} iw=${m.iw}`);
  note(m.conclusion && m.conclusion.sentence.length > 20, 'desktop home 결론 카드 존재', m.conclusion?.sentence?.slice(0, 80));
  note(m.conclusion && m.conclusion.inFirstViewport, 'desktop home 첫 화면에 결론 문장 전체', `bottom=${m.conclusion?.bottom} vh=${m.viewportH}`);
  note(m.h1Count === 1, 'desktop home h1 1개', `h1=${m.h1Count}`);
  note(!requests.some((u) => u.includes('questions_index.json')), 'desktop home: questions_index.json(340KB) 미요청', `${requests.length} requests`);
  note(requests.some((u) => u.includes('briefing.json')), 'desktop home: briefing.json 로드', '');
  const gapBtn = page.locator('.v9-sf-btn[data-status="gap"]');
  await gapBtn.click();
  await page.waitForTimeout(300);
  const f = await page.evaluate(() => ({
    cards: document.querySelectorAll('.v9-cat').length,
    allGap: [...document.querySelectorAll('.v9-cat')].every((c) => c.getAttribute('data-status') === 'gap'),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
  note(f.cards > 0 && f.allGap && f.overflow <= 0, 'desktop home: 빈틈만 필터 → 빈틈 카드만', JSON.stringify(f));
  await page.screenshot({ path: path.join(OUT, 'home-desktop-filter-gap.png'), fullPage: false });
  await ctx.close();
}

// 2) Home mobile
{
  const { ctx, page } = await open('home-mobile', '#/', { width: 375, height: 812 });
  const m = await metrics(page);
  console.log('HOME mobile', JSON.stringify(m));
  note(m.overflow <= 0, 'mobile home 가로 넘침 0', `sw=${m.sw} iw=${m.iw}`);
  note(m.conclusion && m.conclusion.sentenceVisible, 'mobile home 첫 화면에 결론 문장 시작', `sentenceVisible`);
  note(m.conclusion && m.conclusion.inFirstViewport, 'mobile home 첫 화면에 결론 문장 전체', `bottom=${m.conclusion?.bottom}`);
  note((m.highlights?.top ?? 99999) < 812 * 2, 'mobile home 기회 카드가 2화면 안', `${m.highlights?.top}px`);
  note((m.highlights?.height ?? 99999) < 900, 'mobile home 기회 3건 높이 900px 미만', `${m.highlights?.height}px`);
  await checkContrast('mobile home', page);
  await ctx.close();
}

// 3) Diag desktop
{
  const { ctx, page } = await open('diag-desktop', '#/c/services-food', { width: 1280, height: 900 });
  const m = await metrics(page);
  console.log('DIAG desktop', JSON.stringify(m));
  note(m.overflow <= 0, 'desktop diag 가로 넘침 0', `sw=${m.sw} iw=${m.iw}`);
  note(m.conclusion && m.conclusion.inFirstViewport, 'desktop diag 첫 화면에 결론 문장 전체', `bottom=${m.conclusion?.bottom} vh=${m.viewportH}`);
  note(m.evidence && m.evidence.count === 3, 'desktop diag 근거 3개', JSON.stringify(m.evidence));
  note(m.evidence && m.evidence.bottom <= m.viewportH + 1, 'desktop diag 첫 화면에 근거 3개까지', `bottom=${m.evidence?.bottom}`);
  note(m.topSources && m.topSources.top <= m.viewportH + 1, 'desktop diag 첫 화면에 공략 출처 TOP3 시작', `top=${m.topSources?.top}`);
  note(m.details && m.details.top > (m.topSources?.bottom ?? 0), 'desktop diag 상세는 TOP3 뒤', `detailsTop=${m.details?.top}`);
  await checkContrast('desktop diag', page);
  await ctx.close();
}

// 4) Diag mobile
{
  const { ctx, page } = await open('diag-mobile', '#/c/services-food', { width: 375, height: 812 });
  const m = await metrics(page);
  console.log('DIAG mobile', JSON.stringify(m));
  note(m.overflow <= 0, 'mobile diag 가로 넘침 0', `sw=${m.sw} iw=${m.iw}`);
  note(m.conclusion && m.conclusion.inFirstViewport, 'mobile diag 첫 화면에 결론 문장 전체', `bottom=${m.conclusion?.bottom} vh=${m.viewportH}`);
  note(m.topSources && m.topSources.bottom <= m.viewportH * 3, 'mobile diag 결정 정보(결론+근거3+TOP3)가 스크롤 3화면 안', `bottom=${m.topSources?.bottom} <= ${m.viewportH * 3}`);
  note((m.details?.top ?? 0) >= (m.topSources?.bottom ?? 0), 'mobile diag 상세는 결정 정보 뒤', `detailsTop=${m.details?.top}`);
  await checkContrast('mobile diag', page);
  await ctx.close();
}

// 5) Diag gap category
{
  const { ctx, page } = await open('diag-gap-desktop', '#/c/products-health-vitamins', { width: 1280, height: 900 });
  const m = await metrics(page);
  console.log('DIAG gap desktop', JSON.stringify(m.conclusion));
  note(m.conclusion && m.conclusion.status === 'gap', 'diag gap status=gap', m.conclusion?.status);
  note(m.conclusion && /빈틈|갈립|종/.test(m.conclusion.sentence), 'diag gap 문장에 빈틈 근거', m.conclusion?.sentence?.slice(0, 120));
  await ctx.close();
}

// 6) Details sub-tabs
{
  const { ctx, page } = await open('diag-details-flow-desktop', '#/c/services-food', { width: 1280, height: 900 }, { full: false, wait: 1200 });
  await page.locator('[data-detail-tab="flow"]').click();
  await page.waitForTimeout(900);
  const flow = await page.evaluate(() => ({
    nodes: document.querySelectorAll('[data-flow-node]').length,
    edges: document.querySelectorAll('[data-flow-edge]').length,
    ready: document.querySelector('[data-section="flow-pipeline"]')?.getAttribute('data-flow-ready'),
    overflow: document.documentElement.scrollWidth - window.innerWidth,
  }));
  console.log('DETAIL flow', JSON.stringify(flow));
  note(flow.nodes >= 10 && flow.edges >= 15, '노드 플로우 탭: 노드·엣지 렌더', JSON.stringify(flow));
  note(flow.overflow <= 0, '노드 플로우 탭: 가로 넘침 0', `overflow=${flow.overflow}`);
  await page.screenshot({ path: path.join(OUT, 'diag-details-flow-desktop.png'), fullPage: false });
  for (const id of ['global', 'weekly', 'sources', 'heat']) {
    await page.locator(`[data-detail-tab="${id}"]`).click();
    await page.waitForTimeout(350);
    const panel = await page.evaluate((pid) => {
      const el = document.querySelector(`[data-detail-panel="${pid}"]`);
      return { exists: !!el, text: (el?.innerText || '').replace(/\s+/g, ' ').slice(0, 70), overflow: document.documentElement.scrollWidth - window.innerWidth };
    }, id);
    note(panel.exists && panel.overflow <= 0, `상세 탭 ${id}: 패널 존재 · 넘침 0`, panel.text);
  }
  await ctx.close();
}

// 7) Duel tab
{
  const { ctx, page } = await open('duel-desktop', '#/c/services-food?tab=duel&question=food-delivery-services-ko', { width: 1280, height: 900 });
  const m = await metrics(page);
  console.log('DUEL desktop', JSON.stringify(m.conclusion));
  note(m.overflow <= 0, 'desktop duel 가로 넘침 0', `sw=${m.sw} iw=${m.iw}`);
  note(m.conclusion && m.conclusion.inFirstViewport, 'desktop duel 첫 화면에 질문 결론', `bottom=${m.conclusion?.bottom}`);
  await checkContrast('desktop duel', page);
  await ctx.close();
}
{
  const { ctx, page } = await open('duel-mobile', '#/c/services-food?tab=duel&question=food-delivery-services-ko', { width: 375, height: 812 });
  const m = await metrics(page);
  console.log('DUEL mobile', JSON.stringify(m.conclusion));
  note(m.overflow <= 0, 'mobile duel 가로 넘침 0', `sw=${m.sw} iw=${m.iw}`);
  note(m.conclusion && m.conclusion.inFirstViewport, 'mobile duel 첫 화면에 질문 결론', `bottom=${m.conclusion?.bottom} vh=${m.viewportH}`);
  const tabs = await page.evaluate(() => {
    const els = [...document.querySelectorAll('.bd-q-tab')];
    const tops = els.map((e) => Math.round(e.getBoundingClientRect().top));
    return { count: els.length, oneRow: new Set(tops).size <= 1, height: Math.round(document.querySelector('.bd-q-tabs')?.getBoundingClientRect().height || 0) };
  });
  note(tabs.count === 4 && tabs.oneRow && tabs.height < 90, 'mobile duel: 질문 탭 4개 한 줄 가로 스크롤', JSON.stringify(tabs));
  note(m.conclusion && m.conclusion.bottom <= 812, 'mobile duel: 결론 카드 전체가 첫 화면 안', `bottom=${m.conclusion?.bottom}`);
  await ctx.close();
}

// 8) Brand tab
{
  const { ctx, page } = await open('brand-desktop', '#/c/services-financial-creditcards?tab=brand&brand=신한카드-deep-oil', { width: 1280, height: 900 });
  const m = await metrics(page);
  console.log('BRAND desktop', JSON.stringify(m.conclusion));
  note(m.overflow <= 0, 'desktop brand 가로 넘침 0', `sw=${m.sw} iw=${m.iw}`);
  note(m.conclusion && m.conclusion.inFirstViewport, 'desktop brand 첫 화면에 브랜드 결론', `bottom=${m.conclusion?.bottom}`);
  await checkContrast('desktop brand', page);
  await ctx.close();
}
{
  const { ctx, page } = await open('brand-mobile', '#/c/services-financial-creditcards?tab=brand&brand=신한카드-deep-oil', { width: 375, height: 812 });
  const m = await metrics(page);
  console.log('BRAND mobile', JSON.stringify(m.conclusion));
  note(m.overflow <= 0, 'mobile brand 가로 넘침 0', `sw=${m.sw} iw=${m.iw}`);
  note(m.conclusion && m.conclusion.inFirstViewport, 'mobile brand 첫 화면에 브랜드 결론', `bottom=${m.conclusion?.bottom} vh=${m.viewportH}`);
  await ctx.close();
}

// 9) Preview (non-curated) — live mode has the full dashboard instead
{
  const { ctx, page } = await open('preview-desktop', '#/c/people', { width: 1280, height: 900 }, { full: false, expect404: true });
  const m = await metrics(page);
  console.log('PREVIEW desktop', JSON.stringify(m.conclusion));
  note(m.overflow <= 0, 'preview 가로 넘침 0', `sw=${m.sw} iw=${m.iw}`);
  note(!!m.conclusion, 'preview 상단 결론 카드(또는 실시간 진단 결론)', m.conclusion?.sentence?.slice(0, 60));
  const openLiveBtn = page.locator('[data-conclusion-action="open-live"]');
  if ((await openLiveBtn.count()) > 0) {
    await openLiveBtn.click();
    await page.waitForTimeout(400);
    const drawer = await page.locator('[data-live-drawer="1"]').count();
    note(drawer === 1, 'preview: 실시간 API 연결 버튼 → 드로어 열림', `drawer=${drawer}`);
  } else {
    note(true, 'live 모드: 미리보기 대신 실시간 전체 진단이 열림', m.conclusion?.sentence?.slice(0, 60));
  }
  await ctx.close();
}

// 10) 404
{
  const { ctx, page } = await open('notfound-desktop', '#/c/__no_such_category__', { width: 1280, height: 900 }, { full: false, expect404: true });
  const st = await page.evaluate(() => ({ text: document.querySelector('[data-notfound]')?.innerText?.replace(/\s+/g, ' ').slice(0, 80), overflow: document.documentElement.scrollWidth - window.innerWidth }));
  note(!!st.text && st.overflow <= 0, '없는 카테고리 안내 + 넘침 0', JSON.stringify(st));
  await ctx.close();
}

// 11) Live mode (only when GEOSCOPE_URL is given)
if (TARGET === 'live') {
  const { ctx, page } = await open('live-diag-desktop', '#/c/services-food', { width: 1280, height: 900 }, { full: false, wait: 2600 });
  const st = await page.evaluate(() => {
    const chip = document.querySelector('[data-live-button]');
    const c = document.querySelector('[data-conclusion-sentence]');
    return {
      chip: chip?.innerText?.trim(),
      mode: chip?.getAttribute('data-live-mode'),
      sentence: c?.innerText?.replace(/\s+/g, ' ').slice(0, 120),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      hasKurly: document.body.innerText.includes('컬리'),
    };
  });
  console.log('LIVE mode', JSON.stringify(st));
  note(st.mode === 'live', 'live: 실시간 API 모드', `${st.chip}`);
  note(st.hasKurly, 'live: 실시간 데이터(컬리) 표시', '');
  note(st.overflow <= 0, 'live: 가로 넘침 0', `overflow=${st.overflow}`);
  await ctx.close();
}

note(errors.console.length === 0, '콘솔 에러 0', errors.console.slice(0, 3).join(' | '));
note(errors.page.length === 0, '페이지 에러 0', errors.page.slice(0, 3).join(' | '));
note(errors.cors.length === 0, 'CORS 에러 0', errors.cors.slice(0, 3).join(' | '));
note(errors.http.length === 0, 'HTTP 4xx/5xx 0', errors.http.slice(0, 3).join(' | '));

await browser.close();
if (local) local.server.close();

const pass = results.filter((r) => r.ok).length;
const fail = results.length - pass;
const reportPath = path.join(ROOT, 'raw/e2e-v9-report.json');
fs.mkdirSync(path.dirname(reportPath), { recursive: true });
fs.writeFileSync(reportPath, JSON.stringify({ target: TARGET, base: BASE, at: new Date().toISOString(), pass, fail, results, errors }, null, 2));
console.log(`GeoScope v9 E2E: ${pass}/${results.length} passed, failures=${fail}`);
process.exit(fail ? 1 : 0);
