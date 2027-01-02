#!/usr/bin/env node
// GeoScope v20 — Korean orphan line-break / mid-word split audit (Playwright Range.getClientRects()).
//
//   node scripts/audit_orphans.mjs                          # local dist (starts a static server)
//   V21_URL=https://geoscope-21z.pages.dev node scripts/audit_orphans.mjs   # live site
//   V21_REPORT=path.json node scripts/audit_orphans.mjs     # custom report path (default docs/screenshots/v21-orphans.json)
//
// For every heading / button / paragraph-like text block on the home page and the main screens,
// at desktop 1440×900, mobile 390×844 and small mobile 320×568, it measures the rendered line
// of every character with a Range, then flags:
//   - word-split   : a line break between two word characters (Hangul / letter / digit) that have
//                    no space/punctuation between them — i.e. a Korean 어절 broken mid-word
//                    (e.g. "콘텐츠 리 / 드.", "정상 인용 기 / 준").
//   - orphan-short : the last line of a wrapped block holds only 1–2 letters (e.g. "준", "드.", "에만").
//   - orphan-word  : the last line is a single short word (≤4 letters) squeezed under 30% of the
//                    block width (e.g. a 2-line H1 whose whole second line is "인용한다").
// Exit code 1 when any issue is found; writes a JSON report (default docs/screenshots/v20-orphans.json).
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
const LIVE = (process.env.V21_URL || process.env.V20_URL || '').replace(/\/+$/, '');
const REPORT = process.env.V21_REPORT || process.env.V20_REPORT || path.join(ROOT, 'docs/screenshots/v21-orphans.json');
const WORKER_ORIGIN = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev';

// Home + the main screens the judges open (radar, directories, one question, one brand, one category).
const PAGES = ['/', '/opportunities/', '/questions/', '/brands/', '/q/food-beer-best-wheat-beer/', '/b/blog.naver.com/', '/c/products-food-beer/'];
const VIEWPORTS = [
  { name: 'desktop', width: 1440, height: 900, deviceScaleFactor: 1 },
  { name: 'mobile390', width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
  { name: 'mobile320', width: 320, height: 568, deviceScaleFactor: 2, isMobile: true, hasTouch: true },
];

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

// Stub the Worker API so the hydrated interactive blocks (Swap Lab, live strip) render in the audit.
function overviewStub() {
  return { ok: true, week_start: '2026-12-27', status: 'completed', questions_total: 2939, questions_completed: 2939, methodology_version: '7.3', fetchedAt: '2027-01-01T00:00:00Z', cache: 'MISS' };
}
function checkStub(url) {
  const comp = url.startsWith('https://example.com/');
  return {
    ok: true, url, finalUrl: url, checkedAt: '2027-01-01T00:30:00.000Z', status: 'alive', httpCode: 200, redirects: 0, contentLength: 42000, totalContentLength: 42000, elapsedMs: 55, error: null, cache: 'MISS',
    pageTitle: comp ? '경쟁사 인용 글' : '내 브랜드 가이드', metaDescription: comp ? '경쟁 설명' : '내 페이지 설명', h1: comp ? '경쟁 제목' : '내 페이지 제목', canonical: comp ? 'https://example.com/a' : 'https://mybrand.example/guide', robots: comp ? null : 'index,follow', ogTitle: comp ? '경쟁 OG' : '내 OG', jsonLdBlocks: comp ? 3 : 1, jsonLdTypes: ['Article'], hasJsonLd: true,
    publishedAt: '2020-01-01T00:00:00.000Z', modifiedAt: comp ? '2022-03-23T00:00:00.000Z' : '2026-12-20T00:00:00.000Z', effectiveDate: comp ? '2022-03-23T00:00:00.000Z' : '2026-12-20T00:00:00.000Z', dateBasis: comp ? 'jsonld:dateModified' : 'meta:article:modified_time', datePrecision: 'day', ageDays: comp ? 1737 : 12, ageMonths: comp ? 57.1 : 0.4, freshness: comp ? 'old' : 'fresh', dateSources: ['jsonld:dateModified'], jsonLdDates: { modified: comp ? '2022-03-23T00:00:00.000Z' : null, published: null }, metaDates: { modified: comp ? null : '2026-12-20T00:00:00.000Z', published: null }, responseHeaders: { 'content-type': 'text/html' }, llmsTxt: { present: false, httpCode: 404, bytes: 0, url: `${new URL(url).origin}/llms.txt` },
  };
}
async function stubWorker(context) {
  const cors = { 'access-control-allow-origin': '*' };
  await context.route(`${WORKER_ORIGIN}/**`, async (route) => {
    const u = new URL(route.request().url());
    const json = (body, status = 200) => route.fulfill({ status, contentType: 'application/json; charset=utf-8', headers: cors, body: JSON.stringify(body) });
    if (u.pathname === '/api/genrank/overview') return json(overviewStub());
    if (u.pathname === '/api/genrank/question') {
      const slug = u.searchParams.get('slug') || '';
      return json({ ok: true, source: 'GenRank.com API v2', fetchedAt: '2027-01-01T00:00:00.000Z', slug, question: slug === 'food-beer-best-wheat-beer' ? '밀맥주 맛있는 거 추천해 줘' : '중고거래 앱 뭐가 좋아?', question_status: 'active', week_start: '2026-12-27', methodology_version: '7.3', measured_at: '2026-12-27T00:00:00Z', model_count: 6, response_count: 6, citation_total: 2, unique_citations: 2, citations: [{ url: 'https://example.com/a', domain: 'example.com', title: '경쟁 인용 글 제목', models: ['GPT-6'], count: 2 }, { url: 'https://example.org/b', domain: 'example.org', title: 't2', models: ['Naver'], count: 1 }], citations_truncated: false, responses: [], cache: 'MISS' });
    }
    if (u.pathname === '/api/check-url') return json(checkStub(u.searchParams.get('url') || ''));
    return json({ ok: false, code: 'NOT_FOUND' }, 404);
  });
}

// ── in-page audit: runs inside the browser ──
function inPageAudit() {
  const WORD = /[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9]/;
  const LETTER = /[가-힣ㄱ-ㅎㅏ-ㅣA-Za-z0-9]/g;
  const out = [];
  const isVisible = (el) => {
    const cs = getComputedStyle(el);
    if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const BLOCKISH = (el) => {
    const cs = getComputedStyle(el);
    return !/^(inline|contents|ruby|none)/.test(cs.display) && el.tagName !== 'BR';
  };
  const SKIP_SEL = 'svg, script, style, noscript, [aria-hidden="true"], [hidden], .sr-only, .skip, [data-orphan-skip]';
  const SELECTOR = 'h1,h2,h3,h4,h5,h6,p,button,figcaption,summary,label,blockquote,dt,dd,li,th,td,a.btn,a.weekly-q,a.radar-q,.gap-title,.gap-kind,option,legend,caption';
  const seen = new Set();
  const candidates = new Set();
  for (const el of document.querySelectorAll(SELECTOR)) candidates.add(el);
  // standalone block-level links and spans rendered as block labels
  for (const el of document.querySelectorAll('a, span, strong, div')) {
    const cs = getComputedStyle(el);
    const d = cs.display;
    if ((d === 'block' || d === 'inline-block' || d === 'flex' || d === 'grid' || d === 'list-item') && el.childElementCount === 0 && (el.textContent || '').trim().length > 0) {
      const p = el.parentElement;
      // only leaf label blocks that are NOT already inside an audited text block
      if (p && !p.closest(SELECTOR)) candidates.add(el);
    }
  }
  for (const el of candidates) {
    if (seen.has(el)) continue;
    seen.add(el);
    if (el.closest(SKIP_SEL)) continue;
    if (!isVisible(el)) continue;
    const cs = getComputedStyle(el);
    if (cs.whiteSpace === 'nowrap' || cs.whiteSpace === 'pre') continue;
    // skip containers that hold other block-level children (their children are audited individually)
    let hasBlockChild = false;
    for (const ch of el.querySelectorAll('*')) {
      if (ch.closest('svg')) continue;
      if (BLOCKISH(ch)) { hasBlockChild = true; break; }
    }
    if (hasBlockChild) continue;
    const rawText = (el.textContent || '').replace(/\s+/g, ' ').trim();
    if (rawText.length < 2) continue;

    // fast path: count rendered line bands of the whole block with one Range per text node.
    // Single-line blocks cannot have orphans or mid-word splits — skip them.
    const textNodes = [];
    {
      const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, null);
      let node;
      let nid = 0;
      while ((node = walker.nextNode())) {
        textNodes.push({ node, nid, empty: !(node.nodeValue || '').trim() });
        nid += 1;
      }
    }
    const visibleNodes = textNodes.filter((t) => !t.empty).map((t) => t.node);
    const nodeFrags = visibleNodes.map((node) => {
      const range = document.createRange();
      range.selectNodeContents(node);
      const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
      return { node, rects };
    });
    const bands = [];
    for (const f of nodeFrags) {
      for (const r of f.rects) {
        const hit = bands.find((b) => Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > Math.min(r.bottom - r.top, b.bottom - b.top) * 0.35);
        if (hit) { hit.top = Math.min(hit.top, r.top); hit.bottom = Math.max(hit.bottom, r.bottom); }
        else bands.push({ top: r.top, bottom: r.bottom });
      }
    }
    if (bands.length < 2) continue;

    // per-character rects via Range (only for wrapped blocks)
    const recs = [];
    for (const { node, nid } of textNodes) {
      const t = node.nodeValue || '';
      for (let i = 0; i < t.length; i += 1) {
        const ch = t[i];
        if (ch === '\n' || ch === '\r' || ch === '\t') continue;
        if (/\s/.test(ch)) {
          // keep whitespace as a boundary marker: a wrap at a space is NOT a word split
          recs.push({ ch, space: true, nid });
          continue;
        }
        const range = document.createRange();
        range.setStart(node, i);
        range.setEnd(node, i + 1);
        const rects = [...range.getClientRects()].filter((r) => r.width > 0 && r.height > 0);
        if (!rects.length) { recs.push({ ch, space: true, nid }); continue; }
        const r = rects[0];
        recs.push({ ch, top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, nid });
      }
    }
    const visible = recs.filter((r) => !r.space);
    if (visible.length < 2) continue;

    // cluster visible chars into rendered lines by vertical overlap; remember the raw index
    const lines = [];
    let cur = null;
    for (let ri = 0; ri < recs.length; ri += 1) {
      const r = recs[ri];
      if (r.space) continue;
      if (!cur) { cur = { top: r.top, bottom: r.bottom, chars: [] }; lines.push(cur); }
      else {
        const overlap = Math.min(r.bottom, cur.bottom) - Math.max(r.top, cur.top);
        const minH = Math.min(r.bottom - r.top, cur.bottom - cur.top);
        if (overlap > minH * 0.35) { cur.top = Math.min(cur.top, r.top); cur.bottom = Math.max(cur.bottom, r.bottom); }
        else { cur = { top: r.top, bottom: r.bottom, chars: [] }; lines.push(cur); }
      }
      cur.chars.push({ ...r, ri });
    }
    const realLines = lines.filter((l) => l.chars.length > 0);
    if (realLines.length === 0) continue;

    const lineText = (l) => {
      const a = l.chars[0].ri;
      const b = l.chars[l.chars.length - 1].ri;
      let s = '';
      for (let k = a; k <= b; k += 1) s += recs[k].ch;
      return s;
    };
    const lineTrim = (l) => lineText(l).replace(/\s+/g, ' ').trim();
    const lettersOf = (s) => (s.match(LETTER) || []).length;

    // 1) mid-word split: line i ends with a word char and line i+1 begins with a word char,
    //    with NO whitespace between them in the source text (a wrap at a space is allowed).
    const splits = [];
    for (let i = 0; i < realLines.length - 1; i += 1) {
      const a = realLines[i].chars;
      const b = realLines[i + 1].chars;
      if (!a.length || !b.length) continue;
      const last = a[a.length - 1];
      const first = b[0];
      // source chars between the two (wrapping whitespace may have been dropped by the browser)
      let hasSpace = false;
      for (let k = last.ri + 1; k < first.ri; k += 1) if (recs[k] && recs[k].space) { hasSpace = true; break; }
      if (hasSpace) continue;
      // a boundary between two different inline elements is a structural break, not mid-word
      if (last.nid !== first.nid) continue;
      const c1 = last.ch;
      const c2 = first.ch;
      if (WORD.test(c1) && WORD.test(c2)) splits.push(`${c1}|${c2}`);
    }

    // 2) orphan last line
    const last = realLines[realLines.length - 1];
    const lastTrim = lineTrim(last);
    const lastLetters = lettersOf(lastTrim);
    const wrapWidth = Math.max(el.clientWidth - parseFloat(cs.paddingLeft || 0) - parseFloat(cs.paddingRight || 0), 1);
    const lastW = Math.max(...last.chars.map((c) => c.right)) - Math.min(...last.chars.map((c) => c.left));
    const words = lastTrim.split(' ').filter((w) => WORD.test(w));
    const issues = [];
    if (realLines.length >= 2) {
      if (lastLetters > 0 && lastLetters <= 2) issues.push('orphan-short');
      else if (words.length === 1 && lastLetters <= 4 && lastW / wrapWidth < 0.3) issues.push('orphan-word');
    }
    if (splits.length) issues.push('word-split');

    if (issues.length) {
      const tag = el.tagName.toLowerCase();
      const cls = (el.getAttribute('class') || '').split(/\s+/).filter(Boolean).slice(0, 3).join('.');
      out.push({
        tag: cls ? `${tag}.${cls}` : tag,
        id: el.id || '',
        text: rawText.replace(/\s+/g, ' ').slice(0, 140),
        issues,
        splits: splits.slice(0, 4),
        lines: realLines.map(lineTrim).slice(0, 8),
        width: Math.round(el.getBoundingClientRect().width),
        lastW: Math.round(lastW),
      });
    }
  }
  return out;
}

const local = LIVE ? null : await startServer();
const BASE = LIVE || local.base;
const browser = await chromium.launch();
const report = { base: BASE, live: !!LIVE, ranAt: new Date().toISOString(), pages: PAGES, viewports: VIEWPORTS.map((v) => v.name), issues: [], checked: 0 };
let totalIssues = 0;

for (const vp of VIEWPORTS) {
  for (const p of PAGES) {
    const ctx = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, deviceScaleFactor: vp.deviceScaleFactor, isMobile: !!vp.isMobile, hasTouch: !!vp.hasTouch });
    await stubWorker(ctx);
    const page = await ctx.newPage();
    await page.goto(`${BASE}${p}`, { waitUntil: 'domcontentloaded', timeout: 45000 });
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 30000 }).catch(() => {});
    if (p === '/') await page.waitForFunction(() => document.querySelector('[data-swap-state]')?.getAttribute('data-swap-state') === 'ready', null, { timeout: 15000 }).catch(() => {});
    // audit folded content too: open every <details> so nothing escapes the check
    await page.evaluate(() => document.querySelectorAll('details').forEach((d) => { d.open = true; })).catch(() => {});
    await page.evaluate(() => document.fonts.ready).catch(() => {});
    await page.waitForTimeout(150);
    const found = await page.evaluate(inPageAudit);
    const stats = await page.evaluate(() => ({ audited: document.querySelectorAll('h1,h2,h3,h4,h5,h6,p,button,figcaption,summary,label,dt,dd,li,th,td,a.btn').length }));
    report.checked += stats.audited;
    for (const f of found) {
      totalIssues += 1;
      report.issues.push({ viewport: vp.name, page: p, ...f });
      console.log(`✗ [${vp.name}] ${p} ${f.tag} ${f.issues.join(',')} — “${f.text.slice(0, 70)}” ${f.splits.length ? `splits=${f.splits.join(',')}` : ''} lines=${JSON.stringify(f.lines)}`);
    }
    await ctx.close();
  }
  console.log(`… ${vp.name} done (issues so far: ${totalIssues})`);
}
await browser.close();
if (local) local.srv.close();
report.issueCount = totalIssues;
fs.mkdirSync(path.dirname(REPORT), { recursive: true });
fs.writeFileSync(REPORT, JSON.stringify(report, null, 2) + '\n');
console.log(`\norphan audit: ${totalIssues} issues across ${PAGES.length} pages × ${VIEWPORTS.length} viewports (audited blocks ≈ ${report.checked}) → ${path.relative(ROOT, REPORT)}`);
process.exitCode = totalIssues ? 1 : 0;
