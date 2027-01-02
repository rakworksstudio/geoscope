#!/usr/bin/env node
// GeoScope v21 — end-to-end QA for the 「AI 답변 유통기한 스티커」 first screen.
//   node scripts/e2e_v21.mjs                                         # local dist
//   V21_URL=https://geoscope-21z.pages.dev node scripts/e2e_v21.mjs  # live URL
//
// Covers:
//   A) static HTML (no JS): ONE headline · ONE input + 찍어보기 button · 3 sample chips ·
//      default measured stamp (중고거래 앱 상함 경보 제조 D-723) · 3-step structure SVG ·
//      folded 「상세 실측 보기」 closed with every v19/v20 tool inside · source + GenRank link
//   B) JavaScript DISABLED browser: the same first screen renders from the prerendered HTML
//   C) desktop 1440×900 hydrated: everything above fits 900px · orphan audit 0 · sample chips
//      switch verdicts (상함→주의→신선) · typed topic “편의점 와인” stamps · empty states
//      (EMPTY_QUERY / NO_MATCH) recover via chips · URL stamp via Worker /api/check-url ·
//      PNG + SVG download events · share text · details opens to the old tools
//   D) mobile 390×844 + 320×568: message + input + stamp seal inside the first viewport ·
//      vertical flow SVG · overflow 0 · 44px chips · orphan audit 0
//   E) forced states: API 500 → ErrorState + retry recovery · 4.6s slow → SlowNotice at 4s →
//      cancel → CANCELLED ErrorState → retry → ready · network error → ErrorState NETWORK
//   F) live extras (V21_URL only): real home HTML markers + real Worker API reachable
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/workspace/.cache/ms-playwright')) process.env.PLAYWRIGHT_BROWSERS_PATH = '/workspace/.cache/ms-playwright';
if (!process.env.LD_LIBRARY_PATH && fs.existsSync('/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu')) process.env.LD_LIBRARY_PATH = '/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu';
const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_MODULE || '/workspace/.cache/tools/pw/node_modules/playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const LIVE = (process.env.V21_URL || '').replace(/\/+$/, '');
const REPORT = process.env.V21_REPORT || path.join(ROOT, LIVE ? 'raw/e2e-v21-live-report.json' : 'raw/e2e-v21-local-report.json');
const WORKER_ORIGIN = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev';
const stamps = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/audit/stamps.json'), 'utf8'));

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 600) });
  if (!ok) console.log(`  ✗ ${name}${detail ? ` — ${String(detail).slice(0, 300)}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8' };
function startServer() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const u = new URL(req.url, 'http://127.0.0.1');
      const p = decodeURIComponent(u.pathname);
      let file = p.endsWith('/') ? path.join(DIST, p, 'index.html') : path.join(DIST, p);
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        if (!path.extname(p) && fs.existsSync(path.join(DIST, p, 'index.html'))) file = path.join(DIST, p, 'index.html');
        else {
          res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
          res.end(fs.readFileSync(path.join(DIST, '404.html')));
          return;
        }
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, base: `http://127.0.0.1:${srv.address().port}` }));
  });
}
const local = LIVE ? null : await startServer();
const BASE = LIVE || local.base;
console.log(`E2E v21 target: ${BASE}${LIVE ? ' (live)' : ' (local dist)'}`);

function checkStub(url) {
  let origin = '';
  try {
    origin = new URL(url).origin;
  } catch {
    /* noop */
  }
  const base = { ok: true, url, finalUrl: url, checkedAt: '2027-01-03T00:30:00.000Z', status: 'alive', httpCode: 200, redirects: 0, contentLength: 42000, totalContentLength: 42000, elapsedMs: 55, error: null, cache: 'MISS', responseHeaders: { 'content-type': 'text/html' }, llmsTxt: { present: false, httpCode: 404, bytes: 0, url: `${origin}/llms.txt` } };
  if (url.includes('old-post')) {
    return { ...base, pageTitle: '2020년에 쓴 옛 가이드', status: 'alive', httpCode: 200, publishedAt: '2020-01-01T00:00:00.000Z', modifiedAt: '2022-03-23T00:00:00.000Z', effectiveDate: '2022-03-23T00:00:00.000Z', dateBasis: 'jsonld:dateModified', datePrecision: 'day', ageDays: 1737, ageMonths: 57.1, freshness: 'old', dateSources: ['jsonld:dateModified'], jsonLdDates: { modified: '2022-03-23T00:00:00.000Z', published: '2020-01-01T00:00:00.000Z' }, metaDates: { modified: null, published: null }, h1: '옛 가이드', canonical: url, robots: 'index,follow', ogTitle: '옛 가이드', jsonLdBlocks: 1, jsonLdTypes: ['Article'], hasJsonLd: true };
  }
  return { ...base, pageTitle: '방금 고친 내 가이드', status: 'alive', httpCode: 200, publishedAt: '2026-12-01T00:00:00.000Z', modifiedAt: '2026-12-20T00:00:00.000Z', effectiveDate: '2026-12-20T00:00:00.000Z', dateBasis: 'meta:article:modified_time', datePrecision: 'day', ageDays: 14, ageMonths: 0.5, freshness: 'fresh', dateSources: ['meta:article:modified_time'], jsonLdDates: { modified: null, published: null }, metaDates: { modified: '2026-12-20T00:00:00.000Z', published: '2026-12-01T00:00:00.000Z' }, h1: '내 가이드', canonical: url, robots: 'index,follow', ogTitle: '내 가이드', jsonLdBlocks: 1, jsonLdTypes: ['Article'], hasJsonLd: true };
}
function questionStub(slug) {
  return { ok: true, source: 'GenRank.com API v2', fetchedAt: '2027-01-03T00:00:00.000Z', slug, question: slug === 'food-beer-best-wheat-beer' ? '밀맥주 맛있는 거 추천해 줘' : '중고거래 앱 뭐가 좋아?', question_status: 'active', week_start: '2026-12-27', methodology_version: '7.3', measured_at: '2026-12-27T00:00:00Z', model_count: 6, response_count: 6, citation_total: 3, unique_citations: 3, citations: [{ url: 'https://example.com/a', domain: 'example.com', title: '경쟁 인용', models: ['GPT-6'], count: 2 }, { url: 'https://example.org/b', domain: 'example.org', title: 't2', models: ['Naver'], count: 1 }], citations_truncated: false, responses: [], cache: 'MISS' };
}
async function stubWorker(context, opts = {}) {
  const cors = { 'access-control-allow-origin': '*' };
  const mode = { check: opts.checkMode || 'ok', delayMs: opts.delayMs || 0 };
  await context.route(`${WORKER_ORIGIN}/**`, async (route) => {
    const u = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify(body) });
    if (u.pathname === '/api/genrank/overview') return json({ ok: true, week_start: '2026-12-27', status: 'completed', questions_total: 2939, questions_completed: 2939, methodology_version: '7.3', fetchedAt: '2027-01-03T00:00:00Z', cache: 'HIT' });
    if (u.pathname === '/api/genrank/question') return json(questionStub(u.searchParams.get('slug') || ''));
    if (u.pathname === '/api/check-url') {
      if (mode.check === 'abort') return route.abort('failed');
      if (mode.check === 'error') return json({ ok: false, code: 'GENRANK_UPSTREAM', error: 'GenRank.com API v2에 연결하지 못했습니다.' }, 500);
      if (mode.delayMs) await sleep(mode.delayMs);
      return json(checkStub(u.searchParams.get('url') || ''));
    }
    return json({ ok: false, code: 'NOT_FOUND' }, 404);
  });
  return { setCheckMode: (m) => { mode.check = m; }, setDelay: (ms) => { mode.delayMs = ms; } };
}

async function get(url) {
  const res = await fetch(url, { headers: { Accept: 'text/html' } });
  return { status: res.status, html: await res.text() };
}
const txt = async (page, sel) => (await page.locator(sel).first().textContent().catch(() => '')) || '';
const attr = async (page, sel, name) => (await page.locator(sel).first().getAttribute(name).catch(() => null)) || '';
const overflowOf = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

// orphan / mid-word audit for every heading · button · paragraph inside one root (same rules as audit_orphans.mjs)
const orphansIn = (page, rootSel) =>
  page.evaluate((root) => {
    const WORD = /[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9]/;
    const LETTER = /[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9]/g;
    const scope = document.querySelector(root);
    if (!scope) return [{ tag: 'root', text: 'missing', issues: ['missing-root'] }];
    const SKIP = 'svg, script, style, noscript, [aria-hidden="true"], [hidden], .sr-only, .skip, [data-orphan-skip]';
    const SEL = 'h1,h2,h3,h4,h5,h6,p,button,figcaption,summary,label,li,th,td,a.btn,.stamp-question,.stamp-zombie-title';
    const out = [];
    const seen = new Set();
    for (const el of scope.querySelectorAll(SEL)) {
      if (seen.has(el)) continue;
      seen.add(el);
      if (el.closest(SKIP)) continue;
      const cs = getComputedStyle(el);
      if (cs.display === 'none' || cs.visibility === 'hidden') continue;
      const box = el.getBoundingClientRect();
      if (box.width <= 0 || box.height <= 0) continue;
      if (cs.whiteSpace === 'nowrap' || cs.whiteSpace === 'pre') continue;
      let hasBlock = false;
      for (const ch of el.querySelectorAll('*')) {
        if (ch.closest('svg')) continue;
        const d = getComputedStyle(ch).display;
        if (!/^(inline|contents|ruby|none)/.test(d) && ch.tagName !== 'BR') { hasBlock = true; break; }
      }
      if (hasBlock) continue;
      const textNodes = [];
      const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      let node;
      let nid = 0;
      while ((node = w.nextNode())) { textNodes.push({ node, nid, empty: !(node.nodeValue || '').trim() }); nid += 1; }
      const raw = textNodes.map((t) => t.node.nodeValue || '').join('').replace(/\s+/g, ' ').trim();
      if (raw.length < 2) continue;
      if (cs.textOverflow === 'ellipsis' && cs.overflow === 'hidden') continue;
      const recs = [];
      for (const { node: tn, nid: id } of textNodes) {
        const t = tn.nodeValue || '';
        for (let i = 0; i < t.length; i += 1) {
          const ch = t[i];
          if (/\s/.test(ch)) { recs.push({ ch, sp: true, nid: id }); continue; }
          const rg = document.createRange();
          rg.setStart(tn, i);
          rg.setEnd(tn, i + 1);
          const rs = [...rg.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
          if (!rs.length) { recs.push({ ch, sp: true, nid: id }); continue; }
          recs.push({ ch, top: rs[0].top, bottom: rs[0].bottom, left: rs[0].left, right: rs[0].right, nid: id });
        }
      }
      const lines = [];
      let cur = null;
      recs.forEach((r, ri) => {
        if (r.sp) return;
        if (!cur) { cur = { top: r.top, bottom: r.bottom, chars: [] }; lines.push(cur); }
        else {
          const ov = Math.min(r.bottom, cur.bottom) - Math.max(r.top, cur.top);
          const mh = Math.min(r.bottom - r.top, cur.bottom - cur.top);
          if (ov > mh * 0.35) { cur.top = Math.min(cur.top, r.top); cur.bottom = Math.max(cur.bottom, r.bottom); }
          else { cur = { top: r.top, bottom: r.bottom, chars: [] }; lines.push(cur); }
        }
        cur.chars.push({ ...r, ri });
      });
      if (!lines.length) continue;
      const lineText = (l) => { let s = ''; for (let k = l.chars[0].ri; k <= l.chars[l.chars.length - 1].ri; k += 1) s += recs[k].ch; return s; };
      const splits = [];
      for (let i = 0; i < lines.length - 1; i += 1) {
        const a = lines[i].chars;
        const b = lines[i + 1].chars;
        const lastC = a[a.length - 1];
        const firstC = b[0];
        if (lastC.nid !== firstC.nid) continue;
        let hasSpace = false;
        for (let k = lastC.ri + 1; k < firstC.ri; k += 1) if (recs[k] && recs[k].sp) { hasSpace = true; break; }
        if (!hasSpace && WORD.test(lastC.ch) && WORD.test(firstC.ch)) splits.push(`${lastC.ch}|${firstC.ch}`);
      }
      const lastLine = lines[lines.length - 1];
      const lastTrim = lineText(lastLine).replace(/\s+/g, ' ').trim();
      const lastLetters = (lastTrim.match(LETTER) || []).length;
      const wrapWidth = Math.max(el.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0), 1);
      const lastW = Math.max(...lastLine.chars.map((c) => c.right)) - Math.min(...lastLine.chars.map((c) => c.left));
      const words = lastTrim.split(' ').filter((w2) => WORD.test(w2));
      const issues = [];
      if (lines.length >= 2) {
        if (lastLetters > 0 && lastLetters <= 2) issues.push('orphan-short');
        else if (words.length === 1 && lastLetters <= 4 && lastW / wrapWidth < 0.3) issues.push('orphan-word');
      }
      if (splits.length) issues.push('word-split');
      if (issues.length) out.push({ tag: el.tagName.toLowerCase(), cls: el.getAttribute('class') || '', text: raw.slice(0, 120), issues, splits: splits.slice(0, 4), lines: lines.map((l) => lineText(l).trim()).slice(0, 8) });
    }
    return out;
  }, rootSel);

const measureLines = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const LETTER = /[가-힣A-Za-z0-9]/g;
    const cs = getComputedStyle(el);
    const lines = Math.round(el.getBoundingClientRect().height / parseFloat(cs.lineHeight));
    return { lines, text: (el.textContent || '').trim(), letters: ((el.textContent || '').match(LETTER) || []).length };
  }, sel);

// ─────────────── A) static HTML ───────────────
console.log('\n[A] static HTML (no JS, raw fetch)');
{
  const { status, html } = await get(`${BASE}/`);
  const ns = html.indexOf('<noscript');
  const head = ns > 0 ? html.slice(0, ns) : html;
  check('GET / → 200 HTML', status === 200);
  check('static: <title> carries the v21 question + 스티커', /<title>[^<]*몇 년 전 정보일까요\?[^<]*스티커[^<]*<\/title>/.test(head), (/<title>([^<]*)/.exec(head) || [])[1]);
  const deepAt = head.indexOf('data-deep-details="1"');
  const first = deepAt > 0 ? head.slice(0, deepAt) : '';
  check('static: one H1 + input + 찍어보기 + 3 chips in the first screen HTML', (head.match(/<h1[\s>]/g) || []).length === 1 && first.includes('data-stamp-input="1"') && first.includes('유통기한 찍어보기') && (first.match(/data-stamp-sample="/g) || []).length === 3);
  check('static: default measured stamp (상함 경보 · 제조 D-723 · 55% · 2,276일 · D-7,175) + flow SVG', first.includes('data-stamp-card="1"') && first.includes('상함 경보') && first.includes('제조 D-723') && first.includes('55%') && first.includes('2,276일 전') && first.includes('D-7,175') && first.includes('data-flow-svg="desktop"') && first.includes('답변 신선도 판정'));
  check('static: 상세 실측 보기 <details> is closed and holds the old tools', /<details[^>]*data-deep-details="1"[^>]*>/.test(head) && !/<details[^>]*data-deep-details="1"[^>]*open/.test(head) && ['data-hero-gap="1"', 'data-zombie-panel="1"', 'data-static-comparison="1"', 'data-swap="1"', 'data-discoveries="1"', 'data-watch="1"', 'data-radar-section="1"'].every((s) => head.slice(deepAt).includes(s)));
  check('static: old chart / weekly / comparison not in the first-screen slice', !first.includes('data-gap-chart="1"') && !first.includes('data-weekly-diff="1"') && !first.includes('data-static-comparison="1"'));
  check('static: 출처: GenRank.com within first 9,000 chars + GenRank question link on the stamp', head.indexOf('출처: GenRank.com') > 0 && head.indexOf('출처: GenRank.com') < 9000 && first.includes('href="https://www.genrank.com/ko-kr/q/ecommerce-best-general-2"'));
}

// ─────────────── B) JS disabled ───────────────
console.log('\n[B] JavaScript disabled browser');
{
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  check('no-JS: headline + sub + button visible', text.includes('AI가 지금 당신에게 주는 답') && text.includes('몇 년 전 정보일까요?') && text.includes('유통기한 찍어보기') && text.includes('주제나 URL을 넣으면'));
  check('no-JS: default stamp card is readable as text (상함 경보 · 제조 D-723 · 인용 20건 중 11건 · 2,276일)', text.includes('상함 경보') && text.includes('제조 D-723') && text.includes('55%') && text.includes('2,276일 전') && text.includes('D-7,175') && text.includes('출처: GenRank.com'));
  check('no-JS: 3-step flow SVG text is laid out (desktop height > 150px)', (await page.locator('[data-flow-svg="desktop"]').boundingBox())?.height > 150 && text.includes('AI가 꺼내 온 옛 글') && text.includes('답변 신선도 판정'));
  check('no-JS: folded section summary visible, old chart hidden until opened', text.includes('상세 실측 보기') && (await page.locator('[data-gap-chart="1"]').isVisible()) === false);
  await page.click('[data-deep-summary]');
  await page.waitForTimeout(150);
  check('no-JS: opening 상세 실측 보기 reveals the v19 chart + half-life panel', (await page.locator('[data-gap-chart="1"]').isVisible()) && (await page.locator('[data-zombie-panel]').isVisible()) && (await page.locator('[data-halflife-svg="desktop"]').boundingBox())?.height > 100);
  await ctx.close();
  await browser.close();
}

// ─────────────── C) desktop hydrated ───────────────
const browser = await chromium.launch();
const consoleErrors = [];
let tag = 'page';
function watch(page, allowResource = false) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = (m.location && m.location().url) || '';
    if (/favicon/.test(loc) || /favicon/.test(m.text())) return;
    if (allowResource && /Failed to load resource/.test(m.text()) && /\/api\/check-url/.test(loc)) return;
    consoleErrors.push(`${tag}: console: ${m.text().slice(0, 220)} @${loc.slice(0, 110)}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`${tag}: pageerror: ${String(e).slice(0, 260)}`));
}
const heroText = (page) => page.evaluate(() => {
  const t = (s) => document.querySelector(s)?.textContent?.trim() || '';
  return {
    status: document.querySelector('[data-stamp-stage]')?.getAttribute('data-stamp-status'),
    kind: document.querySelector('[data-stamp-card]')?.getAttribute('data-stamp-kind'),
    verdict: document.querySelector('[data-stamp-card]')?.getAttribute('data-stamp-verdict'),
    slug: document.querySelector('[data-stamp-card]')?.getAttribute('data-stamp-slug'),
    question: t('[data-stamp-question]'),
    seal: t('[data-stamp-verdict-label]'),
    made: t('[data-stamp-made]'),
    oldpct: t('[data-stamp-oldpct]'),
    halflife: t('[data-stamp-halflife]'),
    oldestDays: t('[data-stamp-oldest-days]'),
    overall: t('[data-stamp-overall]'),
    flowDesk: t('[data-flow-svg="desktop"]'),
    flowMob: t('[data-flow-svg="mobile"]'),
    genrank: document.querySelector('[data-stamp-genrank]')?.getAttribute('href') || '',
    buckets: document.querySelectorAll('[data-bucket]').length,
  };
});

console.log('\n[C] desktop 1440×900 hydrated');
{
  tag = 'desktop';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, acceptDownloads: true });
  await ctx.addInitScript(() => {
    window.__shared = null;
    try {
      navigator.share = async (d) => { window.__shared = d; };
    } catch { /* noop */ }
  });
  await stubWorker(ctx);
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview') === 'ready', null, { timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(300);
  const m = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const r = (el) => (el ? { top: Math.round(el.top), bottom: Math.round(el.bottom), left: Math.round(el.left), right: Math.round(el.right) } : null);
    return {
      vh: innerHeight,
      kicker: r(g('[data-stamp-hero] .v21-kicker')),
      h1: r(g('#hero-title')),
      sub: r(g('.v21-sub')),
      form: r(g('[data-stamp-form]')),
      chips: r(g('[data-stamp-samples]')),
      stage: r(g('[data-stamp-stage]')),
      card: r(g('[data-stamp-card]')),
      seal: r(g('[data-stamp-seal]')),
      flow: r(g('[data-stamp-flow]')),
      flowSvg: r(g('[data-flow-svg="desktop"]')),
      deepSummary: r(g('[data-deep-summary]')),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      flowDeskDisplay: getComputedStyle(document.querySelector('[data-flow-svg="desktop"]')).display,
      flowMobDisplay: getComputedStyle(document.querySelector('[data-flow-svg="mobile"]')).display,
      detailsOpen: document.querySelector('[data-deep-details]')?.open,
      inputs: document.querySelectorAll('[data-stamp-hero] input').length,
      imgCount: document.querySelectorAll('[data-stamp-hero] img').length,
    };
  });
  check('desktop first viewport: kicker + H1 + sub + input + chips + card + flow all inside 900px', m.kicker && m.h1 && m.h1.top > 0 && m.h1.bottom <= 900 && m.sub.bottom <= 900 && m.form.bottom <= 900 && m.chips.bottom <= 900 && m.card.bottom <= 900 && m.flow.bottom <= 900 && m.stage.bottom <= 900, JSON.stringify(m));
  check('desktop: H1 is ONE line', (await measureLines(page, '#hero-title')).lines === 1);
  check('desktop: exactly 1 input in the hero · no <img> (own SVG only) · overflow 0px', m.inputs === 1 && m.imgCount === 0 && m.overflow === 0, JSON.stringify({ inputs: m.inputs, img: m.imgCount, ov: m.overflow }));
  check('desktop: desktop flow SVG shown (vertical 3-step) · mobile variant hidden', m.flowDeskDisplay !== 'none' && m.flowMobDisplay === 'none', JSON.stringify([m.flowDeskDisplay, m.flowMobDisplay]));
  check('desktop: 상세 실측 보기 details closed by default, summary sits below the fold', m.detailsOpen === false && m.deepSummary.top >= m.stage.bottom - 2, JSON.stringify({ open: m.detailsOpen, sum: m.deepSummary }));
  const orphD = await orphansIn(page, '[data-stamp-hero]');
  check('desktop: hero orphan / mid-word audit 0', orphD.length === 0, JSON.stringify(orphD.slice(0, 4)));

  // default stamp = real measured 중고거래 앱
  let h = await heroText(page);
  check('default stamp: 상함 경보 · 제조 D-723 · 55% · 2,276일 전 · D-83 · D-7,175 · 4 buckets · GenRank.com 질문 링크', h.status === 'ready' && h.kind === 'question' && h.verdict === 'expired' && h.seal === '상함 경보' && h.made === '제조 D-723' && h.question === '중고거래 앱 뭐가 좋아?' && h.oldpct === '55%' && h.halflife === 'D-723' && h.oldestDays === '2,276일 전' && h.overall.includes('D-83') && h.overall.includes('D-7,175') && h.buckets === 4 && h.genrank === 'https://www.genrank.com/ko-kr/q/ecommerce-best-general-2', JSON.stringify(h).slice(0, 500));
  check('default flow diagram: 3 steps with real numbers (중고거래 앱 뭐가 좋아? → 인용 URL 28개 · 18개월+ 11개 · 2,276일 → 상함 경보 · 제조 D-723)', h.flowDesk.includes('중고거래 앱 뭐가 좋아?') && h.flowDesk.includes('인용 URL 28개') && h.flowDesk.includes('18개월+ 옛 글 11개 (55%)') && h.flowDesk.includes('가장 오래된 인용 2,276일 전') && h.flowDesk.includes('상함 경보') && h.flowDesk.includes('제조 D-723') && h.flowDesk.includes('측정 주 2026-12-20') && h.flowMob.includes('답변 신선도 판정'), h.flowDesk.slice(0, 200));

  // sample chips switch verdicts
  await page.click('[data-stamp-sample="financial-investing-best-general-2"]');
  await page.waitForTimeout(250);
  h = await heroText(page);
  check('chip 주식 초보 증권사 → 주의 · 제조 D-197 · 12.5% · 24건 중 3건 · flow 주의', h.verdict === 'caution' && h.seal === '주의' && h.made === '제조 D-197' && h.question.includes('증권사') && h.oldpct === '12.5%' && h.flowDesk.includes('주의') && h.flowDesk.includes('제조 D-197') && (await page.inputValue('[data-stamp-input]')) === '주식 초보 증권사', JSON.stringify(h).slice(0, 400));
  await page.click('[data-stamp-sample="ai-image-generation-tools-ko"]');
  await page.waitForTimeout(250);
  h = await heroText(page);
  check('chip AI 이미지 도구 → 신선 · 제조 D-35 · 3.6% · flow 신선', h.verdict === 'fresh' && h.seal === '신선' && h.made === '제조 D-35' && h.oldpct === '3.6%' && h.flowDesk.includes('신선') && h.flowDesk.includes('제조 D-35'), JSON.stringify(h).slice(0, 400));

  // typed topic
  await page.fill('[data-stamp-input]', '편의점 와인');
  await page.click('[data-stamp-submit]');
  await page.waitForTimeout(250);
  h = await heroText(page);
  check('typed “편의점 와인” → food-wine-best-general · 상함 경보 · 제조 D-105 · 33.3%', h.kind === 'question' && h.slug === 'food-wine-best-general' && h.verdict === 'expired' && h.made === '제조 D-105' && h.oldpct === '33.3%' && h.question.includes('편의점에서 사기 좋은 와인'), JSON.stringify(h).slice(0, 400));

  // empty query
  await page.fill('[data-stamp-input]', '');
  await page.click('[data-stamp-submit]');
  await page.waitForTimeout(200);
  check('empty input → EmptyState (data-empty-state · EMPTY_QUERY · 빈 입력) + chips to recover', (await attr(page, '[data-stamp-stage]', 'data-stamp-status')) === 'empty' && (await page.locator('[data-empty-state]').count()) === 1 && (await txt(page, '[data-empty-state]')).includes('EMPTY_QUERY') && (await page.locator('[data-empty-sample]').count()) === 3);
  // no match
  await page.fill('[data-stamp-input]', 'zzzz 없는 주제');
  await page.click('[data-stamp-submit]');
  await page.waitForTimeout(200);
  const noMatch = await txt(page, '[data-empty-state]');
  check('unknown topic → EmptyState NO_MATCH: “zzzz 없는 주제”에 맞는 실측 질문이 166개 중 없습니다 + 직접 입력 focus', noMatch.includes('EMPTY · 빈 결과') && noMatch.includes('“zzzz 없는 주제”에 맞는 실측 질문이 166개 중 없습니다') && (await page.locator('[data-empty-focus]').count()) === 1, noMatch);
  await page.click('[data-empty-sample="ecommerce-best-general-2"]');
  await page.waitForTimeout(200);
  check('empty state recovery chip restores the 중고거래 앱 stamp', (await attr(page, '[data-stamp-stage]', 'data-stamp-status')) === 'ready' && (await heroText(page)).slug === 'ecommerce-best-general-2');

  // URL stamp (Worker /api/check-url) — old page
  await page.fill('[data-stamp-input]', 'https://example.com/old-post');
  await page.click('[data-stamp-submit]');
  await page.waitForFunction(() => document.querySelector('[data-stamp-card]')?.getAttribute('data-stamp-kind') === 'url', null, { timeout: 10000 });
  h = await heroText(page);
  check('URL stamp: example.com/old-post → kind=url · 상함 경보 · 제조 D-1,737 · HTTP 200 · 날짜 근거 jsonld:dateModified · flow 3단계', h.kind === 'url' && h.verdict === 'expired' && h.seal === '상함 경보' && h.made === '제조 D-1,737' && h.flowDesk.includes('HTTP 200 정상') && h.flowDesk.includes('jsonld:dateModified') && (await txt(page, '[data-stamp-http]')).includes('200') && (await txt(page, '[data-stamp-datebasis]')) === 'jsonld:dateModified', JSON.stringify(h).slice(0, 400));
  check('URL stamp: no question-only blocks (oldest / overall hidden)', (await page.locator('[data-stamp-oldest]').count()) === 0 && (await page.locator('[data-stamp-overall]').count()) === 0);
  // PNG download
  const [dlPng] = await Promise.all([page.waitForEvent('download', { timeout: 15000 }), page.click('[data-stamp-download-png]')]);
  const pngName = dlPng.suggestedFilename();
  const pngPath = path.join(ROOT, 'raw', 'e2e-v21-download.png');
  await dlPng.saveAs(pngPath);
  const pngSize = fs.statSync(pngPath).size;
  check('PNG download: geoscope-freshness-stamp-url-example.com.png · real PNG bytes > 8KB', pngName === 'geoscope-freshness-stamp-url-example.com.png' && pngSize > 8000 && fs.readFileSync(pngPath).slice(1, 4).toString() === 'PNG', `${pngName} ${pngSize}`);
  await page.waitForFunction(() => document.querySelector('[data-stamp-action-state]')?.getAttribute('data-stamp-action-state') === 'done', null, { timeout: 5000 }).catch(() => {});
  check('PNG download: action state reports 저장 완료', (await txt(page, '[data-stamp-action-message]')).includes('PNG 저장 완료'), await txt(page, '[data-stamp-action-message]'));
  // SVG download
  const [dlSvg] = await Promise.all([page.waitForEvent('download', { timeout: 10000 }), page.click('[data-stamp-download-svg]')]);
  const svgPath = path.join(ROOT, 'raw', 'e2e-v21-download.svg');
  await dlSvg.saveAs(svgPath);
  const svgTxt = fs.readFileSync(svgPath, 'utf8');
  check('SVG download: geoscope-freshness-stamp-url-example.com.svg · starts <svg · carries 제조 D-1,737 · HTTP 200', dlSvg.suggestedFilename().endsWith('.svg') && svgTxt.startsWith('<svg xmlns') && svgTxt.includes('제조 D-1,737') && svgTxt.includes('HTTP 200'));
  // share
  await page.click('[data-stamp-share]');
  await page.waitForFunction(() => document.querySelector('[data-stamp-action-state]')?.getAttribute('data-stamp-action-state') === 'done', null, { timeout: 5000 }).catch(() => {});
  const shared = await page.evaluate(() => window.__shared);
  check('share: navigator.share called with URL stamp text (상함 경보 · 제조 D-1,737)', shared && shared.text.includes('[상함 경보] 제조 D-1,737') && shared.title.includes('유통기한'), JSON.stringify(shared).slice(0, 200));

  // question stamp PNG + share link contain the question deep link
  await page.fill('[data-stamp-input]', '중고거래 앱');
  await page.click('[data-stamp-submit]');
  await page.waitForTimeout(200);
  await page.click('[data-stamp-share]');
  await page.waitForFunction(() => document.querySelector('[data-stamp-action-state]')?.getAttribute('data-stamp-action-state') === 'done', null, { timeout: 5000 }).catch(() => {});
  const sharedQ = await page.evaluate(() => window.__shared);
  check('share (question stamp): text carries 제조 D-723 · oldest 2,276일 + URL · share link /?q=ecommerce-best-general-2', sharedQ && sharedQ.text.includes('제조 D-723') && sharedQ.text.includes('2,276일 전 (2020-09-28)') && sharedQ.text.includes('https://www.clien.net/service/board/cm_iphonien/15429962') && sharedQ.text.includes('/?q=ecommerce-best-general-2'), JSON.stringify(sharedQ).slice(0, 300));
  check('stamp permalink shows the page origin + /?q=ecommerce-best-general-2', (await txt(page, '.stamp-permalink')).includes(`${new URL(BASE).origin}/?q=ecommerce-best-general-2`), await txt(page, '.stamp-permalink'));

  // details open → old tools alive
  await page.click('[data-deep-summary]');
  await page.waitForTimeout(250);
  await page.waitForFunction(() => document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview') === 'ready', null, { timeout: 20000 }).catch(() => {});
  const deep = await page.evaluate(() => ({
    open: document.querySelector('[data-deep-details]')?.open,
    chart: !!document.querySelector('[data-gap-chart="1"]'),
    chartSvg: document.querySelector('[data-gap-svg="desktop"]')?.getBoundingClientRect().height || 0,
    hl: document.querySelector('[data-halflife-svg="desktop"]')?.getBoundingClientRect().height || 0,
    zombies: document.querySelectorAll('[data-zombie-url]').length,
    zombieTop: document.querySelector('[data-zombie-age="7175"]')?.textContent || '',
    swap: document.querySelector('[data-swap="1"]') ? true : false,
    liveWeek: document.querySelector('[data-live-week]')?.textContent || '',
    liveState: document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview'),
    proof: document.querySelectorAll('[data-demo-signal]').length,
    disc: document.querySelectorAll('[data-discovery]').length,
    radar: document.querySelectorAll('[data-radar-list] .radar-row').length,
    genrankLinks: document.querySelectorAll('#main a[href^="https://www.genrank.com/"]').length,
  }));
  check('details open: chart + half-life SVG + 좀비 5 + swap lab + discoveries 3 + radar 6 + proof 5 signals visible in DOM', deep.open && deep.chart && deep.chartSvg > 100 && deep.hl > 100 && deep.zombies === 5 && deep.zombieTop.includes('7,175일 전') && deep.swap && deep.proof === 5 && deep.disc === 3 && deep.radar === 6 && deep.genrankLinks >= 10, JSON.stringify(deep).slice(0, 400));
  check('details open: live GenRank.com API v2 overview strip ready (week 2026-12-27)', deep.liveState === 'ready' && deep.liveWeek === '2026-12-27', JSON.stringify({ s: deep.liveState, w: deep.liveWeek }));
  check('details open: no horizontal overflow', (await overflowOf(page)) === 0);
  // deep link /?q= opens that stamp
  await page.goto(`${BASE}/?q=food-beer-best-wheat-beer`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.waitForTimeout(250);
  h = await heroText(page);
  check('deep link /?q=food-beer-best-wheat-beer opens that question stamp (상함 경보 · D-999)', h.slug === 'food-beer-best-wheat-beer' && h.verdict === 'expired' && h.made === '제조 D-999' && (await page.inputValue('[data-stamp-input]')).includes('밀맥주'), JSON.stringify(h).slice(0, 300));
  // deep link to a target inside the folded details (#swap from the question page) auto-opens it
  await page.goto(`${BASE}/?q=food-beer-best-wheat-beer#swap`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 20000 }).catch(() => {});
  await page.waitForTimeout(400);
  const deepHash = await page.evaluate(() => {
    const det = document.querySelector('[data-deep-details]');
    const run = document.querySelector('[data-swap-run]')?.getBoundingClientRect();
    return { open: det?.open, top: run ? Math.round(run.top) : null, bottom: run ? Math.round(run.bottom) : null, hash: location.hash };
  });
  check('deep link #swap auto-opens 「상세 실측 보기」 and the swap run button is in view', deepHash.open === true && deepHash.top !== null && deepHash.top >= 0 && deepHash.bottom <= 900 && deepHash.hash === '#swap', JSON.stringify(deepHash));
  await ctx.close();
}

// ─────────────── D) mobile ───────────────
console.log('\n[D] mobile 390×844 + 320×568');
for (const [vw, vh, label] of [[390, 844, '390'], [320, 568, '320']]) {
  tag = `mobile${label}`;
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await stubWorker(ctx);
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const r = (el) => (el ? { top: Math.round(el.top), bottom: Math.round(el.bottom), left: Math.round(el.left), right: Math.round(el.right), h: Math.round(el.height) } : null);
    const chips = [...document.querySelectorAll('[data-stamp-samples] [data-stamp-sample]')].map((el) => el.getBoundingClientRect());
    return {
      vh: innerHeight,
      h1: r(g('#hero-title')),
      sub: r(g('.v21-sub')),
      input: r(g('[data-stamp-input]')),
      submit: r(g('[data-stamp-submit]')),
      chips: r(g('[data-stamp-samples]')),
      chipMinH: chips.length ? Math.min(...chips.map((c) => Math.round(c.height))) : 0,
      card: r(g('[data-stamp-card]')),
      seal: r(g('[data-stamp-seal]')),
      sealTop: r(g('[data-stamp-seal]')),
      flow: r(g('[data-stamp-flow]')),
      flowDeskDisplay: getComputedStyle(document.querySelector('[data-flow-svg="desktop"]')).display,
      flowMobDisplay: getComputedStyle(document.querySelector('[data-flow-svg="mobile"]')).display,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
      sealInCard: (() => { const a = document.querySelector('[data-stamp-seal]').getBoundingClientRect(); const b = document.querySelector('[data-stamp-card]').getBoundingClientRect(); return a.right <= b.right + 1 && a.left >= b.left - 1; })(),
    };
  });
  if (label === '390') {
    check('mobile 390: H1 + sub + input + submit + chips + stamp card start + seal inside 844px first viewport', m.h1.bottom <= 844 && m.sub.bottom <= 844 && m.input.bottom <= 844 && m.submit.bottom <= 844 && m.chips.bottom <= 844 && m.card.top <= 844 && m.seal.bottom <= 844, JSON.stringify(m));
  } else {
    check('mobile 320: H1 + input + submit + first stamp part inside 568px · seal intact inside card', m.h1.bottom <= 568 && m.input.bottom <= 568 && m.submit.bottom <= 568 && m.card.top <= 568 && m.sealInCard, JSON.stringify(m));
  }
  check(`mobile ${label}: overflow 0px · chips ≥44px · vertical flow SVG shown · desktop hidden`, m.overflow === 0 && m.chipMinH >= 44 && m.flowMobDisplay !== 'none' && m.flowDeskDisplay === 'none', JSON.stringify({ ov: m.overflow, chip: m.chipMinH, fd: m.flowDeskDisplay, fm: m.flowMobDisplay }));
  const orph = await orphansIn(page, '[data-stamp-hero]');
  check(`mobile ${label}: hero orphan / mid-word audit 0`, orph.length === 0, JSON.stringify(orph.slice(0, 4)));
  if (label === '390') {
    await page.click('[data-stamp-sample="ai-image-generation-tools-ko"]');
    await page.waitForTimeout(200);
    const h = await heroText(page);
    check('mobile: one tap on a sample chip stamps 신선 · 제조 D-35', h.verdict === 'fresh' && h.made === '제조 D-35' && h.flowMob.includes('신선'), JSON.stringify(h).slice(0, 300));
  }
  await ctx.close();
}

// ─────────────── E) forced states ───────────────
console.log('\n[E] forced API error · 4-second slow notice + cancel/retry · network error');
{
  tag = 'err-url';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const stub = await stubWorker(ctx, { checkMode: 'error' });
  const page = await ctx.newPage();
  watch(page, true);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.fill('[data-stamp-input]', 'https://example.com/a');
  await page.click('[data-stamp-submit]');
  await page.waitForFunction(() => document.querySelector('[data-stamp-stage]')?.getAttribute('data-stamp-status') === 'error', null, { timeout: 10000 });
  const err = await page.evaluate(() => ({ code: document.querySelector('[data-error-state] [data-state-code]')?.textContent || '', line: document.querySelector('[data-error-state] [data-state-line]')?.textContent || '', retry: !!document.querySelector('[data-error-retry]'), state: document.querySelector('[data-error-state]')?.getAttribute('data-state') }));
  check('URL API 500 → ErrorState: “API 오류 · GENRANK_UPSTREAM · HTTP 500” + message + 다시 시도 버튼', err.state === 'error' && err.code.includes('API 오류 · GENRANK_UPSTREAM · HTTP 500') && err.line.length > 4 && err.retry, JSON.stringify(err));
  stub.setCheckMode('ok');
  await page.click('[data-error-retry]');
  await page.waitForFunction(() => document.querySelector('[data-stamp-card]')?.getAttribute('data-stamp-kind') === 'url', null, { timeout: 10000 });
  check('clicking 다시 시도 after API recover → URL stamp ready (신선 · 제조 D-14)', (await heroText(page)).verdict === 'fresh' && (await heroText(page)).made === '제조 D-14');
  await ctx.close();
}
{
  tag = 'slow-url';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const stub = await stubWorker(ctx, { checkMode: 'ok', delayMs: 5200 });
  const page = await ctx.newPage();
  watch(page, true);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.fill('[data-stamp-input]', 'https://example.com/old-post');
  const t0 = Date.now();
  await page.click('[data-stamp-submit]');
  await page.waitForTimeout(300);
  check('while <4s: loading state shown, slow notice NOT yet shown', (await attr(page, '[data-stamp-stage]', 'data-stamp-status')) === 'loading' && (await page.locator('[data-slow-notice]').count()) === 0);
  await page.waitForFunction(() => document.querySelector('[data-stamp-stage]')?.getAttribute('data-stamp-status') === 'slow', null, { timeout: 7000 });
  const elapsed = Date.now() - t0;
  const slow = await page.evaluate(() => ({ code: document.querySelector('[data-slow-notice] [data-state-code]')?.textContent || '', line: document.querySelector('[data-slow-notice] [data-state-line]')?.textContent || '', cancel: !!document.querySelector('[data-slow-cancel]'), retry: !!document.querySelector('[data-slow-retry]'), state: document.querySelector('[data-slow-notice]')?.getAttribute('data-state') }));
  check('slow response → SlowNotice appears around 4s: “SLOW · 4초 이상 지연” + 요청 취소 + 다시 시도', elapsed >= 3800 && elapsed <= 5200 && slow.state === 'slow' && slow.code.includes('SLOW · 4초 이상 지연') && slow.line.includes('4초 넘게') && slow.cancel && slow.retry, JSON.stringify({ elapsed, slow }));
  await page.click('[data-slow-cancel]');
  await page.waitForTimeout(200);
  const cancelled = await page.evaluate(() => ({ state: document.querySelector('[data-stamp-stage]')?.getAttribute('data-stamp-status'), code: document.querySelector('[data-error-state] [data-state-code]')?.textContent || '', line: document.querySelector('[data-error-state] [data-state-line]')?.textContent || '' }));
  check('요청 취소 → ErrorState CANCELLED “API 오류 · CANCELLED” + 취소 안내', cancelled.state === 'error' && cancelled.code.includes('CANCELLED') && cancelled.line.includes('취소'), JSON.stringify(cancelled));
  stub.setDelay(0);
  await page.click('[data-error-retry]');
  await page.waitForFunction(() => document.querySelector('[data-stamp-card]')?.getAttribute('data-stamp-kind') === 'url', null, { timeout: 10000 });
  check('다시 시도 with fast response → URL stamp ready (상함 경보 · 제조 D-1,737)', (await heroText(page)).verdict === 'expired' && (await heroText(page)).made === '제조 D-1,737');
  await ctx.close();
}
{
  tag = 'net-url';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const stub = await stubWorker(ctx, { checkMode: 'abort' });
  const page = await ctx.newPage();
  watch(page, true);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.fill('[data-stamp-input]', 'https://example.com/a');
  await page.click('[data-stamp-submit]');
  await page.waitForFunction(() => document.querySelector('[data-stamp-stage]')?.getAttribute('data-stamp-status') === 'error', null, { timeout: 10000 });
  const net = await page.evaluate(() => ({ code: document.querySelector('[data-error-state] [data-state-code]')?.textContent || '', line: document.querySelector('[data-error-state] [data-state-line]')?.textContent || '' }));
  check('network failure → ErrorState NETWORK + “네트워크에 연결하지 못했습니다” + retry', net.code.includes('NETWORK') && net.line.includes('네트워크') && (await page.locator('[data-error-retry]').count()) === 1, JSON.stringify(net));
  await ctx.close();
}

await browser.close();

// ─────────────── F) live extras ───────────────
if (LIVE) {
  console.log('\n[F] live extras');
  try {
    const ov = await fetch(`${WORKER_ORIGIN}/api/genrank/overview`, { headers: { Accept: 'application/json' } });
    const ovj = await ov.json();
    check('live: Worker /api/genrank/overview ok=true (GenRank.com API v2 live, key never in response)', ov.status === 200 && ovj.ok === true && !JSON.stringify(ovj).toLowerCase().includes('apikey') && !JSON.stringify(ovj).includes('grk_'), JSON.stringify(ovj).slice(0, 200));
    const chk = await fetch(`${WORKER_ORIGIN}/api/check-url?url=${encodeURIComponent('https://example.com/')}`);
    const chkj = await chk.json();
    check('live: Worker /api/check-url ok=true with real HTTP GET (status · ageDays · freshness)', chk.status === 200 && chkj.ok === true && chkj.httpCode > 0 && typeof chkj.ageDays === 'number' && !!chkj.freshness, JSON.stringify(chkj).slice(0, 200));
  } catch (err) {
    check('live: Worker API reachable', false, String(err));
  }
}

check(`console / page errors 0 (${consoleErrors.length} found)`, consoleErrors.length === 0, JSON.stringify(consoleErrors.slice(0, 6)));

const report = { base: BASE, live: !!LIVE, ranAt: new Date().toISOString(), total: checks.length, passed: checks.filter((c) => c.ok).length, failed: checks.filter((c) => !c.ok).length, checks };
fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');
console.log(`\nE2E v21: ${report.passed}/${report.total} passed, ${report.failed} failed → ${path.relative(ROOT, REPORT)}`);
if (local) local.srv.close();
process.exitCode = report.failed ? 1 : 0;
