#!/usr/bin/env node
// GeoScope v20 — end-to-end QA for the v20 first screen (local dist or live URL).
//   node scripts/e2e_v20.mjs                                        # local dist
//   V20_URL=https://geoscope-21z.pages.dev node scripts/e2e_v20.mjs # live
//
// Covers:
//   A) static HTML (no JS, no click): hero SVG engine citation-age gap (real 40.6% … 1.3%),
//      one-click engine swap simulator + citation-expiry calculator defaults, weekly diff strip
//      (2026-12-20 → 2026-12-27) with GenRank.com links + measurement weeks, representative
//      static route links (/q/, /b/, /c/), v18 pre-computed comparison card still present
//   B) JavaScript DISABLED browser: the same hero numbers / defaults / weekly diff render
//   C) desktop 1440×900 hydrated: hero chart + all 6 engine buttons + simulator + weekly diff
//      inside the first viewport; ONE-CLICK engine swap changes the panel values + SVG row +
//      GenRank.com question link; expiry calculator responds to presets + typed age; CTA → #swap
//   D) mobile 390×844 + 320×568: mobile SVG shown (desktop hidden), overflow 0, 44px touch
//      targets, one-click engine swap still works, first viewport holds headline + chart + chips
//   E) simulated failures: overview API 500 → error box + retry → ready · 2.8s slow response →
//      “평소보다 느립니다” skeleton · watchlist 0 state · opportunities search 0 state ·
//      question API + snapshot both failing → error box + retry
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
const LIVE = (process.env.V20_URL || '').replace(/\/+$/, '');
const REPORT = process.env.V20_REPORT || path.join(ROOT, LIVE ? 'raw/e2e-v20-live-report.json' : 'raw/e2e-v20-local-report.json');
const WORKER_ORIGIN = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev';
const disc = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/audit/discoveries.json'), 'utf8'));
const weekly = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/audit/weekly-diff.json'), 'utf8'));
const chart = disc.discoveries.find((d) => d.id === 'model-age-gap').chart;
const most = chart[0];
const least = chart[chart.length - 1];

const checks = [];
function check(name, ok, detail = '') {
  checks.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 500) });
  if (!ok) console.log(`  ✗ ${name}${detail ? ` — ${String(detail).slice(0, 300)}` : ''}`);
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// v21 — v19/v20 hero tools now live inside the folded 「상세 실측 보기」 <details>.
const openDetails = (p) => p.evaluate(() => { const d = document.querySelector('[data-deep-details="1"]'); if (d) d.open = true; });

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
console.log(`E2E v20 target: ${BASE}${LIVE ? ' (live)' : ' (local dist)'}`);

function checkStub(url, comp) {
  let origin = url;
  try {
    origin = new URL(url).origin;
  } catch {
    /* noop */
  }
  const base = { ok: true, url, finalUrl: url, checkedAt: '2027-01-01T00:30:00.000Z', status: 'alive', httpCode: 200, redirects: 0, contentLength: 42000, totalContentLength: 42000, elapsedMs: 55, error: null, cache: 'MISS' };
  if (comp) {
    return { ...base, pageTitle: '경쟁사 인용 글', metaDescription: '경쟁 설명', h1: '경쟁 제목', canonical: 'https://example.com/a', robots: null, ogTitle: '경쟁 OG', jsonLdBlocks: 3, jsonLdTypes: ['Article'], hasJsonLd: true, publishedAt: '2020-01-01T00:00:00.000Z', modifiedAt: '2022-03-23T00:00:00.000Z', effectiveDate: '2022-03-23T00:00:00.000Z', dateBasis: 'jsonld:dateModified', datePrecision: 'day', ageDays: 1737, ageMonths: 57.1, freshness: 'old', dateSources: ['jsonld:dateModified'], jsonLdDates: { modified: '2022-03-23T00:00:00.000Z', published: '2020-01-01T00:00:00.000Z' }, metaDates: { modified: null, published: null }, responseHeaders: { 'content-type': 'text/html' }, llmsTxt: { present: false, httpCode: 404, bytes: 0, url: `${origin}/llms.txt` } };
  }
  return { ...base, pageTitle: '내 브랜드 가이드', metaDescription: '내 페이지 설명', h1: '내 페이지 제목', canonical: 'https://mybrand.example/guide', robots: 'index,follow', ogTitle: '내 OG', jsonLdBlocks: 1, jsonLdTypes: ['Article'], hasJsonLd: true, publishedAt: '2026-12-01T00:00:00.000Z', modifiedAt: '2026-12-20T00:00:00.000Z', effectiveDate: '2026-12-20T00:00:00.000Z', dateBasis: 'meta:article:modified_time', datePrecision: 'day', ageDays: 12, ageMonths: 0.4, freshness: 'fresh', dateSources: ['meta:article:modified_time'], jsonLdDates: { modified: null, published: null }, metaDates: { modified: '2026-12-20T00:00:00.000Z', published: '2026-12-01T00:00:00.000Z' }, responseHeaders: { 'content-type': 'text/html; charset=utf-8' }, llmsTxt: { present: true, httpCode: 200, bytes: 620, url: `${origin}/llms.txt` } };
}
function questionStub(slug) {
  return { ok: true, source: 'GenRank.com API v2', fetchedAt: '2027-01-01T00:00:00.000Z', slug, question: slug === 'food-beer-best-wheat-beer' ? '밀맥주 맛있는 거 추천해 줘' : '중고거래 앱 뭐가 좋아?', question_status: 'active', week_start: '2026-12-27', methodology_version: '7.3', measured_at: '2026-12-27T00:00:00Z', model_count: 6, response_count: 6, citation_total: 3, unique_citations: 3, citations: [{ url: 'https://example.com/a', domain: 'example.com', title: '경쟁 인용', models: ['GPT-6'], count: 2 }, { url: 'https://example.org/b', domain: 'example.org', title: 't2', models: ['Naver'], count: 1 }], citations_truncated: false, responses: [], cache: 'MISS' };
}
async function stubWorker(context, opts = {}) {
  const cors = { 'access-control-allow-origin': '*' };
  let overviewMode = opts.overviewMode || 'ok';
  await context.route(`${WORKER_ORIGIN}/**`, async (route) => {
    const u = new URL(route.request().url());
    if (u.pathname === '/api/genrank/overview') {
      if (overviewMode === 'error') return route.fulfill({ status: 500, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify({ ok: false, code: 'GENRANK_UPSTREAM', error: 'GenRank.com API v2에 연결하지 못했습니다.' }) });
      if (overviewMode === 'slow') await sleep(2800);
      return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify({ ok: true, week_start: '2026-12-27', status: 'completed', questions_total: 2939, questions_completed: 2939, methodology_version: '7.3', fetchedAt: '2027-01-01T00:00:00Z', cache: 'HIT' }) });
    }
    if (u.pathname === '/api/genrank/question') return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify(questionStub(u.searchParams.get('slug') || '')) });
    if (u.pathname === '/api/check-url') {
      const t = u.searchParams.get('url') || '';
      return route.fulfill({ status: 200, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify(checkStub(t, t.startsWith('https://example.com/'))) });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', headers: cors, body: JSON.stringify({ ok: false, code: 'NOT_FOUND' }) });
  });
  return { setOverviewMode: (m) => { overviewMode = m; } };
}

async function get(url) {
  const res = await fetch(url, { headers: { Accept: 'text/html' } });
  return { status: res.status, html: await res.text() };
}
const txt = async (page, sel) => (await page.locator(sel).first().textContent().catch(() => '')) || '';
const attr = async (page, sel, name) => (await page.locator(sel).first().getAttribute(name).catch(() => null)) || '';

// v20 — line measurement (per-char Range.getClientRects) for a single element
const measureLines = (page, sel) =>
  page.evaluate((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const LETTER = /[가-힣A-Za-z0-9]/g;
    const recs = [];
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
    let n;
    while ((n = w.nextNode())) {
      const t = n.nodeValue || '';
      for (let i = 0; i < t.length; i += 1) {
        const ch = t[i];
        if (/\s/.test(ch)) { recs.push({ ch, sp: true }); continue; }
        const rg = document.createRange();
        rg.setStart(n, i);
        rg.setEnd(n, i + 1);
        const rs = [...rg.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
        if (!rs.length) { recs.push({ ch, sp: true, nid: 0 }); continue; }
        recs.push({ ch, top: rs[0].top, bottom: rs[0].bottom, left: rs[0].left, right: rs[0].right });
      }
    }
    const lines = [];
    let cur = null;
    for (const r of recs) {
      if (r.sp) continue;
      if (!cur) { cur = { top: r.top, bottom: r.bottom, chars: [] }; lines.push(cur); }
      else {
        const ov = Math.min(r.bottom, cur.bottom) - Math.max(r.top, cur.top);
        const mh = Math.min(r.bottom - r.top, cur.bottom - cur.top);
        if (ov > mh * 0.35) { cur.top = Math.min(cur.top, r.top); cur.bottom = Math.max(cur.bottom, r.bottom); }
        else { cur = { top: r.top, bottom: r.bottom, chars: [] }; lines.push(cur); }
      }
      cur.chars.push(r);
    }
    const txt = (l) => l.chars.map((c) => c.ch).join('');
    const widths = lines.map((l) => Math.round(Math.max(...l.chars.map((c) => c.right)) - Math.min(...l.chars.map((c) => c.left))));
    const last = lines[lines.length - 1];
    return {
      lines: lines.length,
      widths,
      texts: lines.map(txt),
      lastLetters: (txt(last).match(LETTER) || []).length,
      ratio: widths.length ? Math.round((Math.max(...widths) / Math.max(1, Math.min(...widths))) * 100) / 100 : 1,
    };
  }, sel);

// v20 — orphan / mid-word audit for every heading · button · paragraph inside one root
const orphansIn = (page, rootSel) =>
  page.evaluate((root) => {
    const WORD = /[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9]/;
    const LETTER = /[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9]/g;
    const scope = document.querySelector(root);
    if (!scope) return [{ tag: 'root', text: 'missing', issues: ['missing-root'] }];
    const SKIP = 'svg, script, style, noscript, [aria-hidden="true"], [hidden], .sr-only, .skip, [data-orphan-skip]';
    const SEL = 'h1,h2,h3,h4,h5,h6,p,button,figcaption,summary,label,li,th,td,a.weekly-q,a.btn,.gap-title,.gap-kind';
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
      const letters = (lastTrim.match(LETTER) || []).length;
      const lw = Math.max(...lastLine.chars.map((c) => c.right)) - Math.min(...lastLine.chars.map((c) => c.left));
      const ww = Math.max(el.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0), 1);
      const words = lastTrim.split(' ').filter((x) => WORD.test(x));
      const issues = [];
      if (lines.length >= 2) {
        if (letters > 0 && letters <= 2) issues.push('orphan-short');
        else if (words.length === 1 && letters <= 4 && lw / ww < 0.3) issues.push('orphan-word');
      }
      if (splits.length) issues.push('word-split');
      if (issues.length) out.push({ tag: el.tagName.toLowerCase() + (el.className ? '.' + String(el.className).split(/\s+/).slice(0, 2).join('.') : ''), text: raw.slice(0, 80), issues, splits, lines: lines.map((l) => lineText(l).trim()).slice(0, 5) });
    }
    return out;
  }, rootSel);

// ───────────── A) static HTML (no JS, no click) ─────────────
console.log('\n[A] static HTML (no JS, no click)');
{
  const r = await get(`${BASE}/`);
  const ns = r.html.indexOf('<noscript');
  // React SSR separates adjacent text nodes with <!-- --> comments — strip them before text checks.
  const head = (ns > 0 ? r.html.slice(0, ns) : r.html).replace(/<!--\s*-->/g, '');
  const heroStart = head.indexOf('data-hero-gap="1"');
  const proofStart = head.indexOf('data-static-comparison="1"');
  const hero = heroStart >= 0 && proofStart > heroStart ? head.slice(heroStart, proofStart) : '';
  check('GET / → 200 HTML', r.status === 200 && /<div id="root">/.test(r.html), String(r.status));
  check('home <title> carries the v21 message (몇 년 전 정보일까요? · AI 답변 유통기한 스티커)', /<title>[^<]*몇 년 전 정보일까요\?[^<]*스티커[^<]*<\/title>/.test(head), (/<title>([^<]*)/.exec(head) || [])[1]);
  check('home meta description carries v21 real numbers (16.0% · D-302 · D-15 · 7,175일)', /<meta name="description" content="[^"]*16\.0%[^"]*D-302[^"]*D-15[^"]*7,175일/.test(head));
  check('folded hero v19 section keeps the 31배 finding as <h2> (single <h1> belongs to the v21 sticker message)', hero.length > 0 && /<h2[^>]*>[\s\S]*AI 6곳은[\s\S]*31배[\s\S]*다른 연식의 글을 인용한다/.test(hero) && (head.match(/<h1[\s>]/g) || []).length === 1);
  check('hero: own inline SVG chart with 6 engine rows (desktop variant)', hero.includes('data-gap-chart="1"') && hero.includes('data-gap-svg="desktop"') && (hero.match(/data-gap-row="/g) || []).length === 6 && hero.includes('data-gap-svg="mobile"'));
  const svgD = (hero.match(/<svg[^>]*data-gap-svg="desktop"[\s\S]*?<\/svg>/) || [''])[0];
  check(
    'hero SVG prints the real measured numbers for every engine (old% · counts · avg age)',
    chart.every((c) => svgD.includes(`${c.oldPct}%`) && svgD.includes(`${c.old}/${c.dated}`) && svgD.includes(`평균 ${c.avgAgeDays}일`)),
    chart.map((c) => `${c.name} ${c.oldPct}%`).join(' / '),
  );
  check('hero: default selected engine = Google AI Overviews (40.6% · 618건 중 251건 · 평균 739일)', hero.includes('data-selected-engine="Google AI Overviews"') && hero.includes('data-engine-oldpct="1">40.6%<') && hero.includes(`날짜 확인 ${most.dated}건 중 ${most.old}건`) && hero.includes(`평균 인용 나이 <b>${most.avgAgeDays}일</b>`));
  check('hero: 6 one-click engine buttons + 5 age presets + age input', (hero.match(/data-engine-btn="/g) || []).length === 6 && (hero.match(/data-age-preset="/g) || []).length === 5 && hero.includes('data-age-input="1"'));
  check('hero: citation-expiry calculator has a computed default (내 글 30일 · 최신 · fresh)', hero.includes('data-expiry-out="1"') && hero.includes('data-age-class="fresh"') && /내 글 30일 — 최신 \(6개월 이내\)/.test(hero));
  check('hero v20: compact expiry result — 최신 badge · “평균 739일보다 709일 젊음” · “548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 40.6%”', hero.includes('data-expiry-result="fresh"') && hero.includes('data-expiry-badge="1">최신<') && hero.includes('data-expiry-main="1">평균 739일보다 709일 젊음<') && hero.includes('data-expiry-sub="1">548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 40.6%<'));
  check('hero v20: full sentence folded in a closed <details> (계산 문장 · 엔진별 기대 나이)', /<details[^>]*data-expiry-more="1">/.test(hero) && !/<details[^>]*data-expiry-more="1"[^>]*\bopen\b/.test(hero) && hero.includes('<summary>계산 문장 · 엔진별 기대 나이</summary>') && hero.includes('내 글 30일 — 최신 (6개월 이내)') && hero.includes('날짜 미상 34.1% · 인용 고유 URL 1,019개'));
  check('hero v20: weekly numbers are nowrap chunks (5 pieces × 3 rows) + 여성 전용 question row', (hero.match(/class="wk-count"/g) || []).length === 3 && (hero.match(/class="wk-add"/g) || []).length === 3 && (hero.match(/class="wk-gone"/g) || []).length === 3 && (hero.match(/class="wk-kept"/g) || []).length === 3 && (hero.match(/class="wk-pct"/g) || []).length === 3);
  check('hero: measurement week + “출처: GenRank.com” + GenRank.com question link next to the data', hero.includes('측정 주 2026-12-20') && hero.includes('출처: GenRank.com') && hero.includes('href="https://www.genrank.com/ko-kr/q/video-streaming-apps-ko"'));
  check('weekly diff strip: 3 questions · 2026-12-20 → 2026-12-27 · next week 2027-01-03', hero.includes('data-weekly-diff="1"') && (hero.match(/data-weekly-slug="/g) || []).length === 3 && hero.includes('지난주 스냅샷 2026-12-20 → 이번 주 2026-12-27') && hero.includes('2027-01-03'));
  const w0 = weekly.questions[0];
  check(
    'weekly diff row: real numbers (인용 28→29 · 신규 +17 · 사라짐 −16 · 유지 12 · 57.1% 교체) + GenRank.com link',
    hero.includes(`“${w0.text}”`) && hero.includes(`인용 ${w0.snapshotUrls.length}→${w0.liveUrls.length}`) && hero.includes(`신규 +${w0.added}`) && hero.includes(`사라짐 −${w0.removed}`) && hero.includes(`유지 ${w0.kept}`) && hero.includes(`${w0.removedPctOfSnapshot}% 교체`) && (hero.match(/data-weekly-genrank="/g) || []).length === 3,
  );
  for (const q of weekly.questions) check(`weekly diff row links GenRank.com question ${q.slug}`, hero.includes(`href="https://www.genrank.com/ko-kr/q/${q.slug}"`));
  check('static route links (/q/ · /b/ · /c/) inside the first-screen hero HTML', hero.includes('href="/q/food-beer-best-wheat-beer/"') && hero.includes('href="/b/blog.naver.com/"') && hero.includes('href="/c/products-food-beer/"'));
  check('hero CTA “내 URL 비교하기” → #swap', /<a[^>]+href="#swap"[^>]*data-hero-cta="1"[^>]*>[^<]*내 URL 비교하기/.test(hero));
  check('v18 static comparison kept right after the hero (no JS): 5 signals · patch · tfoot + URL source links', proofStart > heroStart && head.includes('data-demo-table="1"') && head.includes('data-demo-patch="1"') && head.includes('data-demo-tfoot-genrank="1"') && head.includes('data-demo-url-genrank="comp"') && head.includes('data-demo-url-genrank="mine"') && (head.match(/data-demo-signal="/g) || []).length === 5);
  check('hero first, static comparison second, live strip third (document order)', heroStart >= 0 && proofStart > heroStart && head.indexOf('data-live-strip') > proofStart);
}

// ───────────── B) JavaScript disabled ─────────────
console.log('\n[B] JavaScript disabled browser');
{
  const browser = await chromium.launch();
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, javaScriptEnabled: false });
  const page = await ctx.newPage();
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.click('[data-deep-summary]');
  await page.waitForTimeout(150);
  const text = (await page.locator('body').innerText()).replace(/\s+/g, ' ');
  const svgText = (await page.locator('[data-gap-svg="desktop"]').textContent().catch(() => '')) || '';
  check('no-JS: headline + real engine numbers render as text', text.includes('AI 6곳은') && text.includes('31배') && text.includes('Google AI Overviews가 인용한 글은 40.6%') && text.includes('Naver AI Tab은 1.3%'));
  check('no-JS: SVG chart text carries all 6 engines with measured values', chart.every((c) => svgText.includes(c.name) && svgText.includes(`${c.oldPct}%`)) && svgText.includes('평균 739일'));
  check('no-JS: simulator defaults visible (6 buttons · 40.6% panel · compact expiry result)', (await page.locator('[data-engine-btn]').count()) === 6 && text.includes('40.6%') && text.includes('18개월+ 옛 글') && text.includes('날짜 확인 618건 중 251건') && text.includes('평균 739일보다 709일 젊음') && text.includes('548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 40.6%'));
  check('no-JS: folded calculation sentence is in the DOM (closed details) + summary visible', ((await page.locator('[data-expiry-out]').textContent().catch(() => '')) || '').includes('내 글 30일 — 최신 (6개월 이내)') && text.includes('계산 문장 · 엔진별 기대 나이') && (await page.evaluate(() => document.querySelector('[data-expiry-more]')?.open)) === false);
  check('no-JS: weekly diff numbers visible (신규 +17 · 사라짐 −16 · 2027-01-03)', text.includes('신규 +17') && text.includes('사라짐 −16') && text.includes('신규 +12') && text.includes('2027-01-03'));
  check('no-JS: hero SVG is actually laid out (height > 100px)', (await page.locator('[data-gap-svg="desktop"]').boundingBox())?.height > 100);
  check('no-JS: GenRank.com links + 출처 visible', text.includes('출처: GenRank.com') && (await page.locator('a[href^="https://www.genrank.com/ko-kr/q/"]').count()) >= 4);
  check('no-JS: v18 static comparison still renders below the hero', /미리 계산된/i.test(text) && text.includes('중고거래 앱 뭐가 좋아?') && text.includes('경쟁사 인용이 지금 근거에서 앞섭니다') && (await page.locator('[data-demo-signal]').count()) === 5);
  check('no-JS: #root holds the real app HTML (not a noscript-only fallback)', (await page.locator('#root [data-hero-gap]').count()) === 1 && (await page.locator('#root [data-static-comparison]').count()) === 1);
  await ctx.close();
  await browser.close();
}

// ───────────── C/D) hydrated browser ─────────────
const browser = await chromium.launch();
const consoleErrors = [];
let tag = 'page';
function watch(page) {
  page.on('console', (m) => {
    if (m.type() !== 'error') return;
    const loc = (m.location && m.location().url) || '';
    if (/favicon/.test(loc) || /favicon/.test(m.text())) return;
    // Resource-load errors provoked on purpose in section [E] (intercepted 500/502).
    if (/Failed to load resource/.test(m.text()) && /\/api\/genrank\/(overview|question)|\/data\/audit\/questions-index\.json/.test(loc)) return;
    consoleErrors.push(`${tag}: console: ${m.text().slice(0, 220)} @${loc.slice(0, 110)}`);
  });
  page.on('pageerror', (e) => consoleErrors.push(`${tag}: pageerror: ${String(e).slice(0, 260)}`));
}
const overflowOf = (page) => page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);

console.log('\n[C] desktop 1440×900 hydrated');
{
  tag = 'desktop';
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  await stubWorker(ctx);
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 25000 });
  const first = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const r = (el) => (el ? { top: Math.round(el.top), bottom: Math.round(el.bottom) } : null);
    return { h1: r(g('#hero-title')), form: r(g('[data-stamp-form]')), chips: r(g('[data-stamp-samples]')), card: r(g('[data-stamp-card]')), seal: r(g('[data-stamp-seal]')), flow: r(g('[data-stamp-flow]')), deep: r(g('[data-deep-summary]')), detailsOpen: document.querySelector('[data-deep-details]')?.open, overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  await openDetails(page);
  await page.waitForTimeout(400);
  const m = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const r = (el) => (el ? { top: Math.round(el.top), bottom: Math.round(el.bottom), left: Math.round(el.left), right: Math.round(el.right) } : null);
    const chips = [...document.querySelectorAll('[data-hero-gap] [data-engine-btn]')].map((el) => el.getBoundingClientRect());
    return {
      h1: r(g('#hero-title')),
      chart: r(g('[data-gap-chart]')),
      sim: r(g('[data-gap-simulator]')),
      calc: r(g('[data-expiry-calc]')),
      weekly: r(g('[data-weekly-diff]')),
      proof: r(g('[data-static-comparison]')),
      chipsMaxBottom: chips.length ? Math.round(Math.max(...chips.map((c) => c.bottom))) : null,
      chipCount: chips.length,
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  check('v21 desktop first viewport: H1 + input + chips + stamp card + flow inside 900px · details closed by default', first.h1 && first.h1.bottom <= 900 && first.form && first.form.bottom <= 900 && first.chips && first.chips.bottom <= 900 && first.card && first.card.bottom <= 900 && first.flow && first.flow.bottom <= 900 && first.detailsOpen === false && first.deep.top >= first.card.bottom - 2, JSON.stringify(first));
  check('v21 desktop after opening 상세 실측 보기: chart + all 6 engine buttons + simulator + expiry calc laid out', m.chart && m.chart.top > 0 && m.chipCount === 6 && m.sim && m.calc && m.calc.top > 0 && m.weekly && m.weekly.top > 0, JSON.stringify({ chart: m.chart, sim: m.sim, calc: m.calc }));
  check('v21 desktop: weekly diff strip laid out inside the opened details', m.weekly && m.weekly.top > 0, JSON.stringify(m.weekly));
  check('desktop: static comparison follows right below the hero (no overlap)', m.proof && m.proof.top >= m.weekly.bottom - 2, JSON.stringify({ proof: m.proof, weekly: m.weekly }));
  check('desktop 1440×900 overflow 0px', m.overflow === 0, String(m.overflow));

  const h1D = await measureLines(page, '#hero-title');
  check('desktop v21: single-line H1 question (몇 년 전 정보일까요?)', h1D.lines === 1 && h1D.widths[0] > 600, JSON.stringify(h1D));
  const noteD = await measureLines(page, '.hero-cta-note');
  check('desktop v20: CTA note wraps cleanly (≤2 lines · last line >2 letters · “브라우저에만” stays whole)', noteD.lines <= 2 && noteD.lastLetters > 2 && noteD.texts.join(' ').includes('브라우저에만'), JSON.stringify(noteD));
  const personD = await measureLines(page, '.hero-v19-foot .persona');
  check('desktop v20: persona line fits on ONE line (no orphan “드.”)', personD.lines === 1 && personD.lastLetters > 2, JSON.stringify(personD));
  const heroOrphD = await orphansIn(page, '[data-hero-gap]');
  check('desktop v20: hero first-screen orphan audit 0 (no mid-word split · no 1–2 char widow · no short-word widow)', heroOrphD.length === 0, JSON.stringify(heroOrphD.slice(0, 5)));

  // default state
  check('default: Google AI Overviews selected · 40.6% · GenRank.com question video-streaming-apps-ko', (await attr(page, '[data-gap-simulator]', 'data-selected-engine')) === 'Google AI Overviews' && (await txt(page, '[data-engine-oldpct]')) === '40.6%' && (await attr(page, '[data-hero-genrank]', 'href')) === 'https://www.genrank.com/ko-kr/q/video-streaming-apps-ko');
  check('default: desktop SVG row Google AI Overviews is highlighted (data-gap-on=1) and Naver AI Tab is not', (await attr(page, '[data-gap-svg="desktop"] [data-gap-row="Google AI Overviews"]', 'data-gap-on')) === '1' && (await attr(page, '[data-gap-svg="desktop"] [data-gap-row="Naver AI Tab"]', 'data-gap-on')) === '0');

  // ONE CLICK: engine swap → panel values, SVG highlight, GenRank link, expiry line all change
  await page.click('[data-engine-btn="Naver AI Tab"]');
  await page.waitForTimeout(150);
  const swapped = await page.evaluate(() => ({
    selected: document.querySelector('[data-gap-simulator]')?.getAttribute('data-selected-engine'),
    pct: document.querySelector('[data-engine-oldpct]')?.textContent,
    facts: document.querySelector('[data-engine-facts]')?.textContent || '',
    panel: document.querySelector('[data-engine-panel]')?.textContent || '',
    out: document.querySelector('[data-expiry-out]')?.textContent || '',
    outClass: document.querySelector('[data-expiry-out]')?.getAttribute('data-age-class'),
    badge: document.querySelector('[data-expiry-badge]')?.textContent || '',
    main: document.querySelector('[data-expiry-main]')?.textContent || '',
    sub: document.querySelector('[data-expiry-sub]')?.textContent || '',
    result: document.querySelector('[data-expiry-result]')?.getAttribute('data-expiry-result'),
    genrank: document.querySelector('[data-hero-genrank]')?.getAttribute('href'),
    onRow: document.querySelector('[data-gap-svg="desktop"] [data-gap-row="Naver AI Tab"]')?.getAttribute('data-gap-on'),
    offRow: document.querySelector('[data-gap-svg="desktop"] [data-gap-row="Google AI Overviews"]')?.getAttribute('data-gap-on'),
  }));
  check('one click “Naver AI Tab” → selected engine + panel 1.3% · 날짜 확인 375건 중 5건 · 평균 인용 나이 73일', swapped.selected === 'Naver AI Tab' && swapped.pct === '1.3%' && swapped.panel.includes('날짜 확인 375건 중 5건') && swapped.facts.includes('평균 인용 나이 73일'), JSON.stringify(swapped));
  check('engine swap moves the SVG highlight (Naver AI Tab on · Google AI Overviews off)', swapped.onRow === '1' && swapped.offRow === '0', JSON.stringify(swapped));
  check('engine swap moves the GenRank.com question link to that engine’s oldest citation (/q/tv-comedy-best-general)', swapped.genrank === 'https://www.genrank.com/ko-kr/q/tv-comedy-best-general', swapped.genrank);
  check('engine swap rewrites the expiry sentence with the selected engine’s average (73일)', swapped.out.includes('Naver AI Tab 인용 평균 73일보다') && swapped.outClass === 'fresh', swapped.out);
  check('engine swap → compact result: 최신 badge · “평균 73일보다 43일 젊음” · “548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 1.3%”', swapped.result === 'fresh' && swapped.badge === '최신' && swapped.main === '평균 73일보다 43일 젊음' && swapped.sub === '548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 1.3%', JSON.stringify(swapped));

  // ONE CLICK: citation expiry presets + typed age
  await page.click('[data-age-preset="548"]');
  await page.waitForTimeout(80);
  const c548 = await page.evaluate(() => ({ c: document.querySelector('[data-expiry-out]')?.getAttribute('data-age-class'), t: document.querySelector('[data-expiry-out]')?.textContent || '', badge: document.querySelector('[data-expiry-badge]')?.textContent || '', main: document.querySelector('[data-expiry-main]')?.textContent || '', sub: document.querySelector('[data-expiry-sub]')?.textContent || '', result: document.querySelector('[data-expiry-result]')?.getAttribute('data-expiry-result') }));
  check('preset 18개월 (548일) → 주의 badge · “평균 73일보다 475일 늙음” · “오늘 548일 문턱에 닿음 …” + full sentence “주의 (6~18개월)”', c548.c === 'caution' && c548.result === 'caution' && c548.badge === '주의' && c548.main === '평균 73일보다 475일 늙음' && c548.sub === '오늘 548일 문턱에 닿음 · 이 엔진 18개월+ 옛 글 1.3%' && c548.t.includes('주의 (6~18개월)') && c548.t.includes('오늘 18개월+ 문턱(548일)에 닿음'), JSON.stringify(c548));
  await page.click('[data-age-preset="730"]');
  await page.waitForTimeout(80);
  const c730 = await page.evaluate(() => ({ c: document.querySelector('[data-expiry-out]')?.getAttribute('data-age-class'), t: document.querySelector('[data-expiry-out]')?.textContent || '', badge: document.querySelector('[data-expiry-badge]')?.textContent || '', main: document.querySelector('[data-expiry-main]')?.textContent || '', sub: document.querySelector('[data-expiry-sub]')?.textContent || '', result: document.querySelector('[data-expiry-result]')?.getAttribute('data-expiry-result') }));
  check('preset 2년 (730일) → 오래됨 badge · “평균 73일보다 657일 늙음” · “548일 문턱을 182일 넘김 · 이 엔진 18개월+ 옛 글 1.3%” + full sentence 1.3%(5/375)', c730.c === 'old' && c730.result === 'old' && c730.badge === '오래됨' && c730.main === '평균 73일보다 657일 늙음' && c730.sub === '548일 문턱을 182일 넘김 · 이 엔진 18개월+ 옛 글 1.3%' && c730.t.includes('오래됨 (18개월 초과)') && c730.t.includes('18개월+ 문턱(548일)을 182일 넘김') && c730.t.includes('1.3%(5/375)'), JSON.stringify(c730));
  await page.click('[data-engine-btn="Google AI Overviews"]');
  await page.fill('[data-age-input]', '100');
  await page.waitForTimeout(120);
  const c100 = await page.evaluate(() => ({ c: document.querySelector('[data-expiry-out]')?.getAttribute('data-age-class'), t: document.querySelector('[data-expiry-out]')?.textContent || '', v: document.querySelector('[data-age-input]')?.value, sel: document.querySelector('[data-gap-simulator]')?.getAttribute('data-selected-engine'), badge: document.querySelector('[data-expiry-badge]')?.textContent || '', main: document.querySelector('[data-expiry-main]')?.textContent || '', sub: document.querySelector('[data-expiry-sub]')?.textContent || '' }));
  check('back to Google AI Overviews + typed age 100 → 최신 badge · “평균 739일보다 639일 젊음” · “548일 문턱까지 448일 남음 · 이 엔진 18개월+ 옛 글 40.6%”', c100.sel === 'Google AI Overviews' && c100.v === '100' && c100.c === 'fresh' && c100.badge === '최신' && c100.main === '평균 739일보다 639일 젊음' && c100.sub === '548일 문턱까지 448일 남음 · 이 엔진 18개월+ 옛 글 40.6%' && c100.t.includes('내 글 100일') && c100.t.includes('739일보다 639일 젊음') && c100.t.includes('448일 남음'), JSON.stringify(c100));

  // v20: the full sentence starts folded; opening the details reveals it
  const det0 = await page.evaluate(() => {
    const el = document.querySelector('[data-expiry-out]');
    return { open: document.querySelector('[data-expiry-more]')?.open, visibleText: (el?.innerText || '').trim().length > 0, compactVisible: (document.querySelector('[data-expiry-main]')?.innerText || '').includes('평균 739일보다 639일 젊음') };
  });
  check('v20: full calculation sentence starts folded (details closed · innerText empty) — the compact badge + number is the visible result', det0.open === false && det0.visibleText === false && det0.compactVisible === true, JSON.stringify(det0));
  await page.click('[data-expiry-more] summary');
  await page.waitForTimeout(120);
  const det1 = await page.evaluate(() => ({ open: document.querySelector('[data-expiry-more]')?.open, text: document.querySelector('[data-expiry-out]')?.innerText || '' }));
  check('v20: opening “계산 문장 · 엔진별 기대 나이” reveals the full sentence (내 글 100일 — 최신 (6개월 이내) …)', det1.open === true && det1.text.includes('내 글 100일 — 최신 (6개월 이내)') && det1.text.includes('739일보다 639일 젊음'), JSON.stringify(det1));
  await page.click('[data-expiry-more] summary');

  // weekly diff strip links
  const wkLinks = await page.locator('[data-weekly-genrank]').evaluateAll((els) => els.map((e) => e.getAttribute('href')));
  check('weekly diff: 3 GenRank.com question links (2026-12-27) + internal question pages', wkLinks.length === 3 && wkLinks.every((u, i) => u === `https://www.genrank.com/ko-kr/q/${weekly.questions[i].slug}`) && (await page.locator('[data-weekly-slug] a[href^="/q/"]').count()) === 3, JSON.stringify(wkLinks));
  const wkD = await page.evaluate(() =>
    [...document.querySelectorAll('[data-weekly-slug]')].map((r) => ({
      h: Math.round(r.getBoundingClientRect().height),
      chunks: r.querySelectorAll('.weekly-nums > *').length,
      nowrap: [...r.querySelectorAll('.weekly-nums > *')].every((el) => getComputedStyle(el).whiteSpace === 'nowrap'),
      pct: r.querySelector('.wk-pct')?.textContent || '',
      src: r.querySelector('.weekly-src')?.textContent || '',
    })),
  );
  check('v20 weekly: 3 rows · 5 nowrap number chunks each (인용·신규·사라짐·유지·% 교체) · source line has 측정 주 + GenRank link · compact row height ≤ 32px', wkD.length === 3 && wkD.every((r) => r.chunks === 5 && r.nowrap && /% 교체$/.test(r.pct) && r.src.includes('측정 주 2026-12-27') && r.src.includes('GenRank.com 질문 원문') && r.h <= 32), JSON.stringify(wkD));

  // v18 static comparison + CTA regression
  check('v18 static comparison intact below the hero (5 signal rows · patch diff · tfoot source link)', (await page.locator('[data-demo-signal]').count()) === 5 && (await txt(page, '[data-demo-patch]')).includes('+ # seirock.com') && (await page.locator('[data-demo-tfoot-genrank]').count()) === 1);
  await page.click('[data-hero-cta]');
  await page.waitForTimeout(500);
  const after = await page.evaluate(() => {
    const b = document.querySelector('[data-swap-run]')?.getBoundingClientRect();
    return { hash: location.hash, top: b ? Math.round(b.top) : null, bottom: b ? Math.round(b.bottom) : null };
  });
  check('“내 URL 비교하기” jumps to #swap and the Swap Lab run button is in view', after.hash === '#swap' && after.top >= 0 && after.bottom <= 900, JSON.stringify(after));
  await ctx.close();
}

console.log('\n[D] mobile 390×844 + 320×568');
{
  tag = 'mobile390';
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await stubWorker(ctx);
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const mobFirst = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const r = (el) => (el ? { top: Math.round(el.top), bottom: Math.round(el.bottom) } : null);
    return { h1: r(g('#hero-title')), form: r(g('[data-stamp-form]')), seal: r(g('[data-stamp-seal]')), overflow: document.documentElement.scrollWidth - window.innerWidth };
  });
  await openDetails(page);
  await page.waitForTimeout(300);
  const m = await page.evaluate(() => {
    const g = (s) => document.querySelector(s)?.getBoundingClientRect() || null;
    const r = (el) => (el ? { top: Math.round(el.top), bottom: Math.round(el.bottom) } : null);
    const chips = [...document.querySelectorAll('[data-hero-gap] [data-engine-btn]')].map((el) => el.getBoundingClientRect());
    const cs = (s) => { const el = document.querySelector(s); return el ? getComputedStyle(el).display : null; };
    return {
      h1: r(g('#hero-title')),
      cta: r(g('[data-hero-cta]')),
      chart: r(g('[data-gap-chart]')),
      chipsMinH: chips.length ? Math.min(...chips.map((c) => Math.round(c.height))) : 0,
      firstChipTop: chips.length ? Math.round(chips[0].top) : null,
      svgD: cs('[data-gap-svg="desktop"]'),
      svgM: cs('[data-gap-svg="mobile"]'),
      overflow: document.documentElement.scrollWidth - window.innerWidth,
    };
  });
  const svgMText = (await page.locator('[data-gap-svg="mobile"]').textContent().catch(() => '')) || '';
  check('v21 mobile 390×844: headline + input + stamp seal inside the first viewport', mobFirst.h1 && mobFirst.h1.bottom <= 844 && mobFirst.form && mobFirst.form.bottom <= 844 && mobFirst.seal && mobFirst.seal.bottom <= 844 && mobFirst.overflow === 0, JSON.stringify(mobFirst));
  check('mobile: mobile SVG shown · desktop SVG hidden', m.svgM === 'block' && m.svgD === 'none', JSON.stringify({ svgM: m.svgM, svgD: m.svgD }));
  check('mobile SVG carries all 6 engines with measured numbers', chart.every((c) => svgMText.includes(c.name) && svgMText.includes(`${c.oldPct}%`)));
  check('v21 mobile: 6 engine chips inside opened details are ≥44px touch height', m.firstChipTop !== null && m.chipsMinH >= 44, JSON.stringify({ first: m.firstChipTop, h: m.chipsMinH }));
  check('mobile 390×844 overflow 0px', m.overflow === 0, String(m.overflow));
  const h1M = await measureLines(page, '#hero-title');
  check('mobile 390 v21: H1 wraps into 2 lines with no 1–2 char widow', h1M.lines === 2 && h1M.lastLetters > 2, JSON.stringify(h1M));
  const figM = await measureLines(page, '.gap-fig-k');
  check('mobile 390 v20: chart caption wraps into 2 clean lines (no orphan “준”)', figM.lines === 2 && figM.lastLetters > 2 && figM.texts.join('').includes('정상인용기준') && figM.ratio <= 2, JSON.stringify(figM));
  const noteM = await measureLines(page, '.hero-cta-note');
  check('mobile 390 v20: CTA note wraps cleanly (≤2 lines · last line >2 letters)', noteM.lines <= 2 && noteM.lastLetters > 2, JSON.stringify(noteM));
  const heroOrphM = await orphansIn(page, '[data-hero-gap]');
  check('mobile 390 v20: hero first-screen orphan audit 0', heroOrphM.length === 0, JSON.stringify(heroOrphM.slice(0, 5)));
  const wkM = await page.evaluate(() =>
    [...document.querySelectorAll('[data-weekly-slug]')].map((r) => ({
      h: Math.round(r.getBoundingClientRect().height),
      numsH: Math.round(r.querySelector('.weekly-nums').getBoundingClientRect().height),
      srcH: Math.round(r.querySelector('.weekly-src').getBoundingClientRect().height),
      nowrap: [...r.querySelectorAll('.weekly-nums > *')].every((el) => getComputedStyle(el).whiteSpace === 'nowrap'),
    })),
  );
  check('mobile 390 v20: weekly rows scan in one pass (each ≤ 92px · numbers on ONE line · source line ONE line · nowrap chunks)', wkM.length === 3 && wkM.every((r) => r.h <= 92 && r.numsH <= 22 && r.srcH <= 22 && r.nowrap), JSON.stringify(wkM));
  await page.click('[data-engine-btn="Naver AI Tab"]');
  await page.waitForTimeout(150);
  check('mobile one-click engine swap works (Naver AI Tab → 1.3% · 평균 인용 나이 73일)', (await attr(page, '[data-gap-simulator]', 'data-selected-engine')) === 'Naver AI Tab' && (await txt(page, '[data-engine-oldpct]')) === '1.3%' && (await txt(page, '[data-engine-facts]')).includes('평균 인용 나이 73일'));
  check('mobile engine swap → compact result: 최신 badge · “평균 73일보다 43일 젊음” · “… 이 엔진 18개월+ 옛 글 1.3%”', (await txt(page, '[data-expiry-badge]')) === '최신' && (await txt(page, '[data-expiry-main]')) === '평균 73일보다 43일 젊음' && (await txt(page, '[data-expiry-sub]')) === '548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 1.3%');
  await page.click('[data-age-preset="730"]');
  await page.waitForTimeout(100);
  check('mobile expiry preset works (2년 → 오래됨 badge · “평균 73일보다 657일 늙음” · “548일 문턱을 182일 넘김 …”)', (await attr(page, '[data-expiry-out]', 'data-age-class')) === 'old' && (await txt(page, '[data-expiry-badge]')) === '오래됨' && (await txt(page, '[data-expiry-main]')) === '평균 73일보다 657일 늙음' && (await txt(page, '[data-expiry-sub]')) === '548일 문턱을 182일 넘김 · 이 엔진 18개월+ 옛 글 1.3%' && (await txt(page, '[data-expiry-out]')).includes('오래됨 (18개월 초과)'));
  await ctx.close();

  tag = 'mobile320';
  const ctx2 = await browser.newContext({ viewport: { width: 320, height: 568 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await stubWorker(ctx2);
  const p2 = await ctx2.newPage();
  watch(p2);
  await p2.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await p2.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await openDetails(p2);
  await p2.waitForTimeout(500);
  const ov = await overflowOf(p2);
  const small = await p2.evaluate(() =>
    [...document.querySelectorAll('[data-hero-gap] button, [data-hero-gap] input')].filter((el) => {
      const bb = el.getBoundingClientRect();
      const cs = getComputedStyle(el);
      return cs.display !== 'none' && cs.visibility !== 'hidden' && bb.width > 0 && bb.height > 0 && bb.height < 43.5;
    }).length,
  );
  check('320×568 overflow 0px with the v19 first screen', ov <= 0, String(ov));
  check('320×568: every hero simulator button/input is ≥44px tall', small === 0, String(small));
  const h1S = await measureLines(p2, '#hero-title');
  const heroOrphS = await orphansIn(p2, '[data-hero-gap]');
  check('320×568 v20: hero first-screen orphan audit 0 + H1 ≤3 balanced lines, last line >2 letters', heroOrphS.length === 0 && h1S.lines <= 3 && h1S.lastLetters > 2, JSON.stringify({ h1S, orph: heroOrphS.slice(0, 4) }));
  const wkS = await p2.evaluate(() =>
    [...document.querySelectorAll('[data-weekly-slug]')].map((r) => ({
      h: Math.round(r.getBoundingClientRect().height),
      numsH: Math.round(r.querySelector('.weekly-nums').getBoundingClientRect().height),
      srcH: Math.round(r.querySelector('.weekly-src').getBoundingClientRect().height),
      over: r.scrollWidth - r.clientWidth,
    })),
  );
  check('320×568 v20: weekly rows ≤ 96px · numbers ≤2 lines · source ONE line · no horizontal overflow inside a row', wkS.length === 3 && wkS.every((r) => r.h <= 96 && r.numsH <= 40 && r.srcH <= 22 && r.over <= 1), JSON.stringify(wkS));
  await ctx2.close();
}

// ───────────── E) simulated empty / slow / API-error states ─────────────
console.log('\n[E] simulated API error · slow response · empty result');
{
  tag = 'err-overview';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const stub = await stubWorker(ctx, { overviewMode: 'error' });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview') === 'error', null, { timeout: 20000 });
  await openDetails(page);
  await page.waitForTimeout(200);
  const errBox = await txt(page, '[data-live-overview-error]');
  check('overview API 500 → error box with code + snapshot fallback sentence + “다시 시도” button', errBox.includes('GenRank.com API v2 연결 실패') && errBox.includes('GENRANK_UPSTREAM') && errBox.includes('실측 스냅샷') && (await page.locator('[data-live-retry]').count()) === 1, errBox);
  stub.setOverviewMode('ok');
  await page.click('[data-live-retry]');
  await page.waitForFunction(() => document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview') === 'ready', null, { timeout: 20000 });
  check('clicking “다시 시도” recovers to ready with week 2026-12-27', (await txt(page, '[data-live-week]')) === '2026-12-27');
  await ctx.close();
}
{
  tag = 'slow-overview';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await stubWorker(ctx, { overviewMode: 'slow' });
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  let sawSlow = false;
  let sawSkeleton = false;
  for (let i = 0; i < 30 && !sawSlow; i += 1) {
    const box = await txt(page, '[data-live-overview]');
    if (box.includes('평소보다 느립니다')) sawSlow = true;
    if ((await page.locator('[data-live-overview] [data-skeleton]').count()) > 0) sawSkeleton = true;
    if (!sawSlow) await sleep(120);
  }
  check('2.8s slow overview → skeleton + “평소보다 느립니다” notice while loading', sawSlow && sawSkeleton);
  await page.waitForFunction(() => document.querySelector('[data-live-overview]')?.getAttribute('data-live-overview') === 'ready', null, { timeout: 20000 });
  check('slow overview still resolves to ready (2026-12-27)', (await txt(page, '[data-live-week]')) === '2026-12-27');
  await ctx.close();
}
{
  tag = 'empty';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await stubWorker(ctx);
  const page = await ctx.newPage();
  watch(page);
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await openDetails(page);
  await page.waitForTimeout(500);
  const empty = await txt(page, '[data-watch-empty]');
  check('watchlist empty state: “워치리스트 0개” + 예시 넣기 + 교체 랩 링크', empty.includes('워치리스트 0개') && (await page.locator('[data-watch-empty-preset]').count()) === 1 && (await page.locator('[data-watch-empty] a[href="#swap"]').count()) === 1, empty.slice(0, 160));
  await page.goto(`${BASE}/opportunities/`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.fill('[data-opp-search]', 'zzzz-없는-질문-검색어');
  await page.waitForTimeout(300);
  const oppEmpty = await txt(page, '[data-opp-empty]');
  check('opportunities search 0 results → “조건에 맞는 빈자리 질문 0개” + 필터 초기화', oppEmpty.includes('조건에 맞는 빈자리 질문 0개') && (await page.locator('[data-opp-reset]').count()) === 1, oppEmpty.slice(0, 160));
  await page.click('[data-opp-reset]');
  await page.waitForTimeout(200);
  check('필터 초기화 restores the 166-question radar list', (await page.locator('[data-opp-empty]').count()) === 0 && (await page.locator('.radar-full .radar-row').count()) === 166);
  await ctx.close();
}
{
  tag = 'hard-error';
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await stubWorker(ctx);
  const page = await ctx.newPage();
  watch(page);
  await page.route('**/api/genrank/question*', (route) => route.fulfill({ status: 502, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify({ ok: false, code: 'GENRANK_UPSTREAM', error: 'x' }) }));
  await page.route('**/data/audit/questions-index.json', (route) => route.fulfill({ status: 500, body: 'err' }));
  await page.goto(`${BASE}/?q=food-beer-best-wheat-beer`, { waitUntil: 'domcontentloaded', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 });
  await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'error', null, { timeout: 25000 });
  check('question API + snapshot both failing → error box with code + retry button', (await txt(page, '[data-swap-error]')).includes('GenRank.com API v2 연결 실패') && (await page.locator('[data-swap-retry]').count()) === 1);
  await ctx.close();
}

await browser.close();
check(`console / page errors 0 (${consoleErrors.length} found)`, consoleErrors.length === 0, JSON.stringify(consoleErrors.slice(0, 6)));

const report = { base: BASE, live: !!LIVE, ranAt: new Date().toISOString(), total: checks.length, passed: checks.filter((c) => c.ok).length, failed: checks.filter((c) => !c.ok).length, checks };
fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');
console.log(`\nE2E v20: ${report.passed}/${report.total} passed, ${report.failed} failed → ${path.relative(ROOT, REPORT)}`);
if (local) local.srv.close();
process.exitCode = report.failed ? 1 : 0;
