#!/usr/bin/env node
// GeoScope v6.4 — 파괴 검사 (Destructive / Edge-case Stress Test)
//   1) 존재하지 않는 카테고리/브랜드 해시 직접 진입 → 안전한 안내/폴백 UI, 콘솔·페이지 에러 0
//   2) 검색창 XSS / 특수문자 / 150자 초과 문자열 → 주입·크래시·DOM 깨짐 0
//   3) 라이브 프록시 장애(HTTP 500 · 깨진 JSON · 연결 실패 · 타임아웃) → 우아한 오류/스냅샷 폴백
//   4) 노드·탭 20회 연속 연타 + 320px 초소형 모바일 뷰포트 → 레이아웃·SVG·메모리 붕괴 0
//
// Usage: node scripts/stress_test.mjs
//   (dist/를 /genrank-contest/ 하위 경로로 서빙한 상태. GEOSCOPE_URL, PW_MODULE 환경변수 지원)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_MODULE || 'playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const SHOTS = path.join(ROOT, 'raw/screenshots');
const BASE = process.env.GEOSCOPE_URL || 'http://127.0.0.1:4173/genrank-contest/';

const results = [];
let failures = 0;
function check(name, cond, detail = '') {
  if (!cond) failures += 1;
  results.push({ ok: !!cond, name, detail: cond ? '' : String(detail).slice(0, 700) });
}
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

function bucketOf(page) {
  const bucket = { console: [], page: [], net: [] };
  page.on('console', (m) => {
    if (m.type() === 'error') bucket.console.push(m.text());
  });
  page.on('pageerror', (e) => bucket.page.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) bucket.net.push(`${r.status()} ${r.url()}`);
  });
  return bucket;
}
const unexpectedConsole = (bucket) =>
  bucket.console.filter((m) => !/Failed to load resource|net::ERR|ERR_CONNECTION|ERR_ABORTED/i.test(m));

// ---------------------------------------------------------------------------
// Mock proxy that can fail in controllable ways
// ---------------------------------------------------------------------------
function startFaultProxy() {
  let mode = 'ok-health-ok'; // ok-health-ok | health-500 | health-broken | data-fail | hang
  const log = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const p = url.searchParams.get('path') || url.pathname;
    const health = url.searchParams.get('health') === '1';
    log.push({ p, health, mode });
    const cors = { 'access-control-allow-origin': '*', 'content-type': 'application/json; charset=utf-8' };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      return res.end();
    }
    if (mode === 'hang') {
      // accept the connection and never answer → client AbortController timeout
      return undefined;
    }
    if (health) {
      if (mode === 'health-500') {
        res.writeHead(500, cors);
        return res.end(JSON.stringify({ error: '프록시 내부 오류 (stress-test)', code: 'STRESS_500' }));
      }
      if (mode === 'health-broken') {
        res.writeHead(200, cors);
        return res.end('{"ok":true,');
      }
      res.writeHead(200, cors);
      return res.end(JSON.stringify({ ok: true, service: 'geoscope-genrank-proxy', configured: true, auth_source: 'env', cache: 'public, s-maxage=86400, stale-while-revalidate=604800', time: new Date().toISOString() }));
    }
    // data endpoints — every live call fails while health says OK
    if (mode === 'data-fail') {
      if (p.includes('/citations') || p.startsWith('/categories?')) {
        res.writeHead(200, cors);
        return res.end('{"broken":'); // invalid JSON
      }
      res.writeHead(500, cors);
      return res.end(JSON.stringify({ error: '업스트림 500 (stress-test)', code: 'UPSTREAM_500' }));
    }
    res.writeHead(500, cors);
    return res.end(JSON.stringify({ error: 'unexpected stress-test call', code: 'STRESS_UNEXPECTED' }));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      resolve({
        server,
        port: server.address().port,
        log,
        setMode: (m) => {
          mode = m;
        },
      });
    });
  });
}

const browser = await chromium.launch();
const report = {};
fs.mkdirSync(SHOTS, { recursive: true });

// =====================================================================
// 1) 존재하지 않는 카테고리 / 브랜드 해시 직접 진입
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const bucket = bucketOf(page);
  const dialogs = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    d.dismiss().catch(() => {});
  });

  await page.goto(`${BASE}#/c/nonexistent-slug-999`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-notfound="1"]', { timeout: 8000 }).catch(() => {});
  const notFound = await page.evaluate(() => ({
    hasBox: !!document.querySelector('[data-notfound="1"]'),
    text: document.querySelector('[data-notfound="1"]')?.innerText || '',
    bodyLen: document.body.innerText.trim().length,
    h1: document.querySelector('h1')?.innerText || '',
    rootKids: document.getElementById('root')?.children.length || 0,
  }));
  check('파괴1: 없는 카테고리 해시 → 크래시 없이 "카테고리를 찾을 수 없습니다" 안내', notFound.hasBox && notFound.text.includes('카테고리를 찾을 수 없습니다') && notFound.bodyLen > 60 && notFound.rootKids > 0, JSON.stringify(notFound).slice(0, 400));

  await page.goto(`${BASE}#/c/services-financial-creditcards?tab=brand&brand=${encodeURIComponent('없는브랜드')}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="brand"]', { timeout: 8000 });
  await page.waitForSelector('[data-empty-brand="1"], [data-outside-brand="1"]', { timeout: 5000 }).catch(() => {});
  const emptyBrand = await page.evaluate(() => {
    const box = document.querySelector('[data-empty-brand="1"], [data-outside-brand="1"]');
    return {
      hasBox: !!box,
      text: box?.innerText || '',
      bodyLen: document.body.innerText.trim().length,
      brandSummary: document.querySelectorAll('.brand-summary').length,
    };
  });
  check('파괴1: 없는 브랜드 해시 → "브랜드를 찾을 수 없습니다" 안내(빈 리포트 없음)', emptyBrand.hasBox && emptyBrand.text.includes('브랜드를 찾을 수 없습니다') && emptyBrand.brandSummary === 0 && emptyBrand.bodyLen > 60, JSON.stringify(emptyBrand).slice(0, 400));
  check('파괴1: 없는 해시 2종 직접 진입 — 페이지 에러 0건', bucket.page.length === 0, JSON.stringify(bucket.page.slice(0, 3)));
  check('파괴1: 없는 해시 2종 직접 진입 — 콘솔 에러 0건', unexpectedConsole(bucket).length === 0, JSON.stringify(unexpectedConsole(bucket).slice(0, 3)));
  check('파괴1: alert/confirm 다이얼로그 0건', dialogs.length === 0, JSON.stringify(dialogs));
  report.notFound = { notFound, emptyBrand, dialogs: dialogs.length };
  await ctx.close();
}

// =====================================================================
// 2) 검색창 특수문자 · XSS · 긴 문자열
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const bucket = bucketOf(page);
  const dialogs = [];
  page.on('dialog', (d) => {
    dialogs.push(d.message());
    d.dismiss().catch(() => {});
  });
  await page.goto(`${BASE}#/c/services-financial-creditcards?tab=brand&brand=${encodeURIComponent('신한카드-deep-oil')}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="brand"] .brand-summary');
  await page.waitForSelector('.finder-search input');
  const payloads = [
    '<img src=x onerror=alert(1)>',
    '%%%/???',
    '\'"><svg onload=alert(2)>',
    '가'.repeat(160),
  ];
  const searchStates = [];
  for (const payload of payloads) {
    const input = page.locator('.finder-search input');
    await input.fill(payload);
    await page.waitForTimeout(180);
    const st = await page.evaluate(() => {
      const res = document.querySelector('.finder-results');
      const empty = res?.querySelector('.search-empty')?.innerText || '';
      return {
        items: res ? res.querySelectorAll('.search-item').length : 0,
        empty,
        injectedImgs: document.querySelectorAll('.finder-results img, .finder-results svg[onload]').length,
        resultsHtml: res?.innerHTML || '',
        overflow: document.documentElement.scrollWidth - window.innerWidth,
        brandSummaryVisible: !!document.querySelector('.brand-summary'),
        inputLen: document.querySelector('.finder-search input')?.value.length || 0,
      };
    });
    searchStates.push({ payloadLen: payload.length, items: st.items, empty: st.empty, injected: st.injectedImgs, overflow: st.overflow, inputLen: st.inputLen, brandOk: st.brandSummaryVisible, hasScript: /<img|<svg|onerror/i.test(st.resultsHtml) && st.injectedImgs > 0 });
    check(`파괴2: 브랜드 검색 "${payload.slice(0, 18)}${payload.length > 18 ? '…' : ''}" (${payload.length}자) → 결과 없음·주입 0·넘침 0`, st.items === 0 && st.injectedImgs === 0 && st.overflow <= 0 && st.brandSummaryVisible && (st.empty.includes('일치하는 브랜드가 없습니다') || st.empty.includes('불러오는 중')), JSON.stringify(st).slice(0, 400));
  }
  // clear & recovery
  await page.locator('.finder-search input').fill('신한');
  await page.waitForSelector('.finder-results .search-item', { timeout: 4000 });
  check('파괴2: 특수문자 입력 후 정상 검색어("신한")로 복구 동작', (await page.locator('.finder-results .search-item').count()) > 0);

  // Home search — same payloads
  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.hero-search .search-box input');
  let homeOk = true;
  const homeStates = [];
  for (const payload of payloads.slice(0, 3)) {
    await page.locator('.hero-search .search-box input').fill(payload);
    await page.waitForTimeout(180);
    const st = await page.evaluate(() => {
      const res = document.querySelector('.search-results');
      return {
        items: res ? res.querySelectorAll('.search-item').length : 0,
        empty: res?.querySelector('.search-empty')?.innerText || '',
        injected: document.querySelectorAll('.search-results img, .search-results svg[onload]').length,
        overflow: document.documentElement.scrollWidth - window.innerWidth,
      };
    });
    homeStates.push(st);
    if (st.items !== 0 || st.injected !== 0 || st.overflow > 0 || !/일치하는/.test(st.empty)) homeOk = false;
  }
  check('파괴2: 홈 검색 XSS·특수문자 → 주입 0·결과 없음·넘침 0', homeOk, JSON.stringify(homeStates.map((s) => ({ ...s, html: undefined }))));
  check('파괴2: 검색 XSS 다이얼로그 0건 · 페이지 에러 0건 · 콘솔 에러 0건', dialogs.length === 0 && bucket.page.length === 0 && unexpectedConsole(bucket).length === 0, JSON.stringify({ dialogs, page: bucket.page.slice(0, 3), console: unexpectedConsole(bucket).slice(0, 3) }));
  report.search = { brand: searchStates, home: homeStates, dialogs: dialogs.length };
  await ctx.close();
}

// =====================================================================
// 3) 라이브 프록시 장애 · 500 · 깨진 JSON · 타임아웃 → 스냅샷 폴백/친절한 오류
// =====================================================================
{
  const mock = await startFaultProxy();
  const mockUrl = `http://127.0.0.1:${mock.port}`;
  const meta = readJson(path.join(DATA, 'meta.json'));
  const indexDoc = readJson(path.join(DATA, 'index.json'));
  const curatedKeys = new Set((meta.curated || []).map((c) => c.key));
  const nonCurated = (indexDoc.categories || []).find((c) => c.level > 1 && !curatedKeys.has(c.key)) || (indexDoc.categories || []).find((c) => !curatedKeys.has(c.key));
  const nonCuratedKey = nonCurated?.key || 'products-unused-test';

  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const bucket = bucketOf(page);
  const liveScenario = {};

  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.cat-card');
  const openDrawer = async () => {
    await page.locator('[data-live-button]').click();
    await page.waitForSelector('[data-live-drawer]');
    await page.locator('[data-live-input-proxy]').fill(mockUrl);
    await page.locator('[data-live-connect]').click();
  };
  const closeDrawer = async () => {
    const close = page.locator('.live-close');
    if (await close.isVisible().catch(() => false)) await close.click();
    await page.waitForSelector('[data-live-drawer]', { state: 'detached' }).catch(() => {});
  };

  // 3a) health → 500
  mock.setMode('health-500');
  await openDrawer();
  await page.waitForSelector('[data-live-message="error"]', { timeout: 6000 });
  liveScenario.health500 = await page.evaluate(() => ({
    msg: document.querySelector('[data-live-message="error"]')?.innerText || '',
    mode: document.querySelector('[data-live-button]')?.dataset.liveMode,
    homeOk: document.querySelectorAll('.cat-card').length === 42,
  }));
  check('파괴3: 프록시 health HTTP 500 → 친절한 오류 메시지 + 스냅샷 모드 유지', liveScenario.health500.msg.length > 0 && liveScenario.health500.mode === 'static' && liveScenario.health500.homeOk, JSON.stringify(liveScenario.health500));

  // 3b) health → broken JSON
  mock.setMode('health-broken');
  await page.locator('[data-live-connect]').click();
  await page.waitForFunction(() => (document.querySelector('[data-live-message="error"]')?.innerText || '').includes('프록시를 찾지 못했습니다'), null, { timeout: 6000 }).catch(() => {});
  liveScenario.healthBroken = await page.evaluate(() => ({
    msg: document.querySelector('[data-live-message="error"]')?.innerText || '',
    mode: document.querySelector('[data-live-button]')?.dataset.liveMode,
  }));
  check('파괴3: 프록시 health 깨진 JSON → "프록시를 찾지 못했습니다" 안내 · 스냅샷 유지', liveScenario.healthBroken.msg.includes('프록시를 찾지 못했습니다') && liveScenario.healthBroken.mode === 'static', JSON.stringify(liveScenario.healthBroken));

  // 3c) unreachable (closed port)
  mock.setMode('health-broken');
  await page.locator('[data-live-input-proxy]').fill('http://127.0.0.1:1');
  await page.locator('[data-live-connect]').click();
  await page.waitForFunction(() => (document.querySelector('[data-live-message="error"]')?.innerText || '').includes('연결하지 못했습니다'), null, { timeout: 9000 }).catch(() => {});
  liveScenario.unreachable = await page.evaluate(() => ({
    msg: document.querySelector('[data-live-message="error"]')?.innerText || '',
    mode: document.querySelector('[data-live-button]')?.dataset.liveMode,
  }));
  check('파괴3: 프록시 연결 불가(닫힌 포트) → 네트워크 오류 안내 · 앱 유지', liveScenario.unreachable.msg.includes('연결하지 못했습니다') && liveScenario.unreachable.mode === 'static', JSON.stringify(liveScenario.unreachable));

  // 3d) timeout (hang 8s) — closeDrawer & reopen to test cleanly; takes ~8s
  mock.setMode('hang');
  await page.locator('[data-live-input-proxy]').fill(mockUrl);
  const t0 = Date.now();
  await page.locator('[data-live-connect]').click();
  await page.waitForFunction(() => (document.querySelector('[data-live-message="error"]')?.innerText || '').includes('연결하지 못했습니다'), null, { timeout: 12000 }).catch(() => {});
  liveScenario.timeout = await page.evaluate(() => ({
    msg: document.querySelector('[data-live-message="error"]')?.innerText || '',
    mode: document.querySelector('[data-live-button]')?.dataset.liveMode,
  }));
  liveScenario.timeout.elapsedMs = Date.now() - t0;
  check(`파괴3: 프록시 타임아웃 ${Math.round(liveScenario.timeout.elapsedMs / 1000)}초 후 오류 안내 · 앱 유지`, liveScenario.timeout.msg.includes('연결하지 못했습니다') && liveScenario.timeout.mode === 'static', JSON.stringify(liveScenario.timeout));

  // 3e) health OK but data endpoints 500 / broken JSON → curated category falls back to snapshot
  mock.setMode('data-fail');
  await page.locator('[data-live-input-proxy]').fill(mockUrl);
  await page.locator('[data-live-connect]').click();
  await page.waitForSelector('[data-live-message="ok"]', { timeout: 6000 });
  await closeDrawer();
  await page.waitForFunction(() => document.querySelector('[data-live-button]')?.dataset.liveMode === 'live');
  const errCountBefore = bucket.page.length;
  await page.goto(`${BASE}#/c/services-financial-creditcards`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="diag"] [data-signal="consensus"]', { timeout: 12000 }).catch(() => {});
  liveScenario.dataFailCurated = await page.evaluate(() => ({
    diag: !!document.querySelector('[data-tab-panel="diag"] [data-signal="consensus"]'),
    catName: document.querySelector('.cat-head h1')?.innerText || '',
    liveMode: document.querySelector('[data-live-button]')?.dataset.liveMode,
    bodyLen: document.body.innerText.trim().length,
  }));
  check('파괴3: 실시간 데이터 500/깨진 JSON → 수집 카테고리는 내장 스냅샷으로 폴백 렌더', liveScenario.dataFailCurated.diag && liveScenario.dataFailCurated.catName.length > 0 && liveScenario.dataFailCurated.bodyLen > 200, JSON.stringify(liveScenario.dataFailCurated));

  // non-curated key → friendly error state (no snapshot to fall back to)
  await page.goto(`${BASE}#/c/${encodeURIComponent(nonCuratedKey)}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.error-box, [data-notfound="1"], .cat-card, [data-tab-panel="diag"]', { timeout: 12000 }).catch(() => {});
  await page.waitForTimeout(400);
  liveScenario.dataFailOther = await page.evaluate(() => ({
    errorBox: !!document.querySelector('.error-box'),
    errorText: document.querySelector('.error-box')?.innerText || '',
    hasRetry: !!document.querySelector('.error-box button'),
    bodyLen: document.body.innerText.trim().length,
    rootKids: document.getElementById('root')?.children.length || 0,
  }));
  const fallbackSafe = (liveScenario.dataFailOther.errorBox && liveScenario.dataFailOther.hasRetry && liveScenario.dataFailOther.errorText.length > 0) || liveScenario.dataFailOther.bodyLen > 100;
  check(`파괴3: 비수집 카테고리 "${nonCuratedKey}" + 프록시 장애 → 친절한 오류 상태(다시 시도) 또는 안전 폴백`, fallbackSafe && liveScenario.dataFailOther.rootKids > 0, JSON.stringify(liveScenario.dataFailOther).slice(0, 400));

  // restore: disconnect live
  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-live-button]');
  await page.locator('[data-live-button]').click();
  await page.waitForSelector('[data-live-drawer]');
  await page.locator('[data-live-disconnect]').click();
  await page.waitForFunction(() => document.querySelector('[data-live-button]')?.dataset.liveMode === 'static');
  liveScenario.restoredStatic = await page.evaluate(() => document.querySelector('[data-live-button]')?.dataset.liveMode);
  check('파괴3: 장애 후 "스냅샷으로 되돌리기" 정상 동작', liveScenario.restoredStatic === 'static');
  liveScenario.pageErrors = bucket.page.length - errCountBefore;
  check('파괴3: 프록시 장애 5종 — 페이지 에러 0건(치명적 크래시 없음)', bucket.page.length === 0, JSON.stringify(bucket.page.slice(0, 3)));
  const unexp = unexpectedConsole(bucket);
  check('파괴3: 프록시 장애 5종 — 앱 콘솔 에러 0건(실패 네트워크 로그 제외)', unexp.length === 0, JSON.stringify(unexp.slice(0, 3)));
  report.liveFailures = liveScenario;
  report.liveFaultRequests = mock.log.length;
  await ctx.close();
  await new Promise((resolve) => mock.server.close(resolve));
}

// =====================================================================
// 4) 노드·탭 20회 연속 연타 + 320px 초소형 모바일
// =====================================================================
{
  // 4a) Desktop rapid clicks
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  const bucket = bucketOf(page);
  await page.goto(`${BASE}#/c/services-financial-creditcards`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-flow-node="root"]');
  await page.waitForFunction(() => document.querySelector('[data-flow-canvas]')?.dataset.flowMeasured === '1');
  await page.waitForTimeout(250);
  const node = page.locator('[data-flow-node="ai-1"]');
  for (let i = 0; i < 20; i += 1) {
    await node.click({ delay: 0, timeout: 3000 }).catch(() => {});
  }
  await page.waitForTimeout(250);
  const rapidNodes = await page.evaluate(() => {
    const sec = document.querySelector('[data-section="flow-pipeline"]');
    const edges = [...sec.querySelectorAll('[data-flow-edge]')];
    return {
      nodes: sec.querySelectorAll('[data-flow-node]').length,
      ports: sec.querySelectorAll('[data-port]').length,
      edges: edges.length,
      edgesWithPath: edges.filter((e) => (e.getAttribute('d') || '').includes('C')).length,
      packets: sec.querySelectorAll('.flow-packet').length,
      measured: sec.querySelector('[data-flow-canvas]')?.dataset.flowMeasured,
      layout: sec.querySelector('[data-flow-canvas]')?.dataset.flowLayout,
      active: sec.querySelector('[data-flow-detail]')?.dataset.flowActive,
      dim: sec.querySelectorAll('[data-flow-node].is-dim').length,
    };
  });
  check('파괴4: AI 노드 20회 연타 후 노드 11·포트 22·엣지 20(경로 20) 유지', rapidNodes.nodes === 11 && rapidNodes.ports === 22 && rapidNodes.edges === 20 && rapidNodes.edgesWithPath === 20 && rapidNodes.measured === '1' && rapidNodes.layout === 'horizontal', JSON.stringify(rapidNodes));
  check('파괴4: 노드 20회(짝수) 연타 후 선택 해제 상태·잔여 패킷 0', rapidNodes.active === 'none' && rapidNodes.packets === 0 && rapidNodes.dim === 0, JSON.stringify(rapidNodes));

  // rapid tab switching diag ↔ duel 20 clicks
  for (let i = 0; i < 10; i += 1) {
    await page.locator('.tab-btn[data-tab="duel"]').click({ delay: 0 }).catch(() => {});
    await page.waitForTimeout(25);
    await page.locator('.tab-btn[data-tab="diag"]').click({ delay: 0 }).catch(() => {});
    await page.waitForTimeout(25);
  }
  await page.waitForSelector('[data-flow-node="root"]', { timeout: 6000 });
  await page.waitForFunction(() => document.querySelector('[data-flow-canvas]')?.dataset.flowMeasured === '1', null, { timeout: 6000 }).catch(() => {});
  await page.waitForTimeout(250);
  const rapidTabs = await page.evaluate(() => {
    const sec = document.querySelector('[data-section="flow-pipeline"]');
    const edges = sec ? [...sec.querySelectorAll('[data-flow-edge]')] : [];
    return {
      tab: document.querySelector('.tab-btn[aria-selected="true"]')?.dataset.tab,
      flowSections: document.querySelectorAll('[data-section="flow-pipeline"]').length,
      nodes: sec ? sec.querySelectorAll('[data-flow-node]').length : 0,
      edges: edges.length,
      edgesWithPath: edges.filter((e) => (e.getAttribute('d') || '').includes('C')).length,
      measured: document.querySelector('[data-flow-canvas]')?.dataset.flowMeasured,
      layout: document.querySelector('[data-flow-canvas]')?.dataset.flowLayout,
    };
  });
  check('파괴4: 탭 20회 연타(diag↔duel) 후 파이프라인 1개·노드 11·엣지 20 정상 복원', rapidTabs.tab === 'diag' && rapidTabs.flowSections === 1 && rapidTabs.nodes === 11 && rapidTabs.edges === 20 && rapidTabs.edgesWithPath === 20 && rapidTabs.measured === '1' && rapidTabs.layout === 'horizontal', JSON.stringify(rapidTabs));
  check('파괴4: 연타 후 페이지 에러 0건 · 콘솔 에러 0건', bucket.page.length === 0 && unexpectedConsole(bucket).length === 0, JSON.stringify({ page: bucket.page.slice(0, 3), console: unexpectedConsole(bucket).slice(0, 3) }));
  report.rapid = { nodes: rapidNodes, tabs: rapidTabs };
  await ctx.close();

  // 4b) 320px ultra-small viewport
  const ctx2 = await browser.newContext({ viewport: { width: 320, height: 720 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  const page2 = await ctx2.newPage();
  const bucket2 = bucketOf(page2);
  await page2.goto(`${BASE}#/c/services-financial-creditcards`, { waitUntil: 'networkidle' });
  await page2.waitForSelector('[data-flow-node="root"]');
  await page2.waitForFunction(() => document.querySelector('[data-flow-canvas]')?.dataset.flowMeasured === '1');
  await page2.waitForTimeout(400);
  const m320 = await page2.evaluate(() => {
    const sec = document.querySelector('[data-section="flow-pipeline"]');
    const canvas = sec.querySelector('[data-flow-canvas]');
    const cr = canvas.getBoundingClientRect();
    const nodes = [...sec.querySelectorAll('[data-flow-node]')];
    const bad = [];
    nodes.forEach((n) => {
      const r = n.getBoundingClientRect();
      if (r.left < cr.left - 1 || r.right > cr.right + 1 || r.top < cr.top - 1 || r.bottom > cr.bottom + 1) bad.push(n.dataset.flowNode);
    });
    const domBad = [...document.querySelectorAll('.dom')].filter((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width || !r.height) return false;
      const cs = getComputedStyle(el);
      return cs.whiteSpace !== 'nowrap' || el.getClientRects().length > 1 || (el.scrollWidth > el.clientWidth + 1 && cs.overflow !== 'visible');
    }).length;
    const edges = [...sec.querySelectorAll('[data-flow-edge]')];
    return {
      innerW: window.innerWidth,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      secH: Math.round(sec.getBoundingClientRect().height),
      canvasW: Math.round(cr.width),
      layout: canvas.dataset.flowLayout,
      measured: canvas.dataset.flowMeasured,
      nodesInside: bad,
      edgeWithPath: edges.filter((e) => (e.getAttribute('d') || '').includes('C')).length,
      edges: edges.length,
      domViolations: domBad,
      cols: [...sec.querySelectorAll('.flow-col')].length,
      aiCols: [...new Set([...sec.querySelectorAll('[data-flow-node^="ai-"]')].map((n) => Math.round(n.getBoundingClientRect().left)))].length,
      aiRows: [...new Set([...sec.querySelectorAll('[data-flow-node^="ai-"]')].map((n) => Math.round(n.getBoundingClientRect().top)))].length,
    };
  });
  check(`파괴4: 320px 모바일 가로 넘침 0px (실측 ${m320.overflow}px)`, m320.overflow <= 0, JSON.stringify(m320));
  check('파괴4: 320px 파이프라인 4단계·AI 2열×3행·모든 노드 캔버스 안', m320.cols === 4 && m320.aiCols === 2 && m320.aiRows === 3 && m320.nodesInside.length === 0 && m320.layout === 'vertical' && m320.measured === '1', JSON.stringify(m320));
  check('파괴4: 320px 엣지 20개 경로 유지 · 도메인 nowrap 위반 0건', m320.edges === 20 && m320.edgeWithPath === 20 && m320.domViolations === 0, JSON.stringify({ edges: m320.edges, withPath: m320.edgeWithPath, dom: m320.domViolations }));
  // open inspector at 320px + rapid node taps 20x
  await page2.evaluate(() => {
    const el = document.querySelector('[data-section="flow-pipeline"]');
    window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 4, behavior: 'instant' });
  });
  await page2.waitForTimeout(150);
  await page2.screenshot({ path: path.join(SHOTS, 'v6-diag-320.png') });
  for (let i = 0; i < 20; i += 1) {
    await page2.locator('[data-flow-node="source-0"]').click({ delay: 0, timeout: 3000 }).catch(() => {});
  }
  await page2.waitForTimeout(200);
  const m320b = await page2.evaluate(() => {
    const sec = document.querySelector('[data-section="flow-pipeline"]');
    const edges = [...sec.querySelectorAll('[data-flow-edge]')];
    return {
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      active: document.querySelector('[data-flow-detail]')?.dataset.flowActive,
      nodes: sec.querySelectorAll('[data-flow-node]').length,
      edges: edges.length,
      withPath: edges.filter((e) => (e.getAttribute('d') || '').includes('C')).length,
      measured: sec.querySelector('[data-flow-canvas]')?.dataset.flowMeasured,
    };
  });
  check('파괴4: 320px 출처 노드 20회 연타 후 넘침 0px·노드 11·엣지 20 유지', m320b.overflow <= 0 && m320b.active === 'none' && m320b.nodes === 11 && m320b.edges === 20 && m320b.withPath === 20 && m320b.measured === '1', JSON.stringify(m320b));
  check('파괴4: 320px 페이지 에러 0건 · 콘솔 에러 0건', bucket2.page.length === 0 && unexpectedConsole(bucket2).length === 0, JSON.stringify({ page: bucket2.page.slice(0, 3), console: unexpectedConsole(bucket2).slice(0, 3) }));
  report.mobile320 = { ...m320, afterRapid: m320b };
  await ctx2.close();
}

await browser.close();

const passed = results.filter((r) => r.ok).length;
console.log(`GeoScope v6.4 Stress Test: ${passed}/${results.length} checks passed, failures=${failures}`);
for (const r of results.filter((x) => !x.ok)) console.log(`FAIL  ${r.name}  → ${r.detail}`);
if (process.env.STRESS_VERBOSE) for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
fs.writeFileSync(path.join(ROOT, 'raw', 'stress-report.json'), JSON.stringify({ total: results.length, passed, failures, report, checks: results }, null, 2));
process.exit(failures ? 1 : 0);
