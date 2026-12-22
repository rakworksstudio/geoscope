#!/usr/bin/env node
// GeoScope v11 — 「인용 유통기한」 E2E + SSG + design/AA verification + screenshots.
//
// Local:  node scripts/e2e_v11.mjs
// Live:   V11_URL=https://geoscope-21z.pages.dev/ node scripts/e2e_v11.mjs
//
// Writes screenshots to raw/v11-shots/ and a JSON report to raw/e2e-v11-report.json.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const OUT = path.join(ROOT, 'raw/v11-shots');
const REPORT = process.env.V11_REPORT || path.join(ROOT, 'raw/e2e-v11-report.json');
fs.mkdirSync(OUT, { recursive: true });

if (!process.env.PLAYWRIGHT_BROWSERS_PATH && fs.existsSync('/workspace/.cache/ms-playwright')) {
  process.env.PLAYWRIGHT_BROWSERS_PATH = '/workspace/.cache/ms-playwright';
}
if (!process.env.LD_LIBRARY_PATH && fs.existsSync('/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu')) {
  process.env.LD_LIBRARY_PATH = '/workspace/.cache/tools/syslibs/usr/lib/x86_64-linux-gnu';
}
const require = createRequire(import.meta.url);
let chromium;
const pwCandidates = [process.env.PW_MODULE, '/workspace/.cache/tools/pw/node_modules/playwright', 'playwright'].filter(Boolean);
let pwError = null;
for (const c of pwCandidates) {
  try {
    ({ chromium } = require(c));
    break;
  } catch (e) {
    pwError = e;
  }
}
if (!chromium) {
  console.error('Playwright not found:', pwError?.message);
  process.exit(1);
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.xml': 'application/xml; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.woff2': 'font/woff2',
};

function serveDist() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://127.0.0.1');
      let p = decodeURIComponent(url.pathname);
      let file = path.join(DIST, p);
      if (!file.startsWith(DIST)) {
        res.writeHead(403);
        return res.end('forbidden');
      }
      if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
      if (!fs.existsSync(file) && !path.extname(p)) {
        const withIndex = path.join(DIST, p, 'index.html');
        if (fs.existsSync(withIndex)) file = withIndex;
      }
      if (!fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        const ext = path.extname(p);
        if (!ext || ext === '.html') file = path.join(DIST, 'index.html');
        else {
          res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
          return res.end('not found');
        }
      }
      const ext = path.extname(file);
      res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
      fs.createReadStream(file).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => resolve({ server, base: `http://127.0.0.1:${server.address().port}` }));
  });
}

const results = [];
let failures = 0;
function note(name, ok, detail = '') {
  if (!ok) failures += 1;
  results.push({ ok: !!ok, name, detail: ok ? '' : String(detail).slice(0, 400) });
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${!ok && detail ? ` :: ${String(detail).slice(0, 300)}` : ''}`);
}

const LIVE = process.env.V11_URL || '';
const local = LIVE ? null : await serveDist();
const BASE = (LIVE || local.base).replace(/\/+$/, '');
const TARGET = LIVE ? 'live' : 'local';
console.log(`TARGET=${TARGET} BASE=${BASE} OUT=${path.relative(ROOT, OUT)}`);

// ---------- 1) Static HTML (SSG) checks without JS ----------
async function rawHtml(pathname) {
  const res = await fetch(BASE + pathname, { headers: { 'User-Agent': 'GeoScope-E2E/1.0' } });
  return { status: res.status, ct: res.headers.get('content-type') || '', text: await res.text() };
}
function rootInner(html) {
  const startTag = '<div id="root">';
  const start = html.indexOf(startTag);
  const bodyEnd = html.lastIndexOf('</body>');
  const end = html.lastIndexOf('</div>', bodyEnd);
  if (start < 0 || end < 0) return '';
  return html.slice(start + startTag.length, end);
}
function metaContent(html, attr, key) {
  const re = new RegExp(`<meta[^>]*${attr}="${key}"[^>]*content="([^"]*)"`, 'i');
  const m = re.exec(html);
  return m ? m[1] : '';
}

{
  const home = await rawHtml('/');
  note('SSG home: HTTP 200 html', home.status === 200 && home.ct.includes('text/html'), `${home.status} ${home.ct}`);
  const homeRoot = rootInner(home.text);
  note('SSG home: first HTML has real content (>8000 chars)', homeRoot.length > 8000, homeRoot.length);
  note(
    'SSG home: title/meta/canonical/og:image present',
    /<title>인용 유통기한/.test(home.text) &&
      metaContent(home.text, 'name', 'description').length > 50 &&
      metaContent(home.text, 'name', 'description').includes('실제 HTTP') &&
      /rel="canonical" href="https:\/\/geoscope-21z\.pages\.dev\/"/.test(home.text) &&
      /property="og:image" content="https:\/\/geoscope-21z\.pages\.dev\/og\/og-default\.png"/.test(home.text),
  );
  note(
    'SSG home: headline + stacked bar + year chart + worst cases + examples in first HTML',
    homeRoot.includes('AI가 추천 근거로 댄 인용') &&
      homeRoot.includes('3건 중 1건은 지금 열리지 않거나 낡았습니다') &&
      homeRoot.includes('4,513') &&
      homeRoot.includes('data-stacked-bar="1"') &&
      homeRoot.includes('data-year-chart="1"') &&
      homeRoot.includes('data-worst="1"') &&
      homeRoot.includes('data-examples="old"') &&
      homeRoot.includes('newswire.co.kr'),
  );
  note('SSG home: 6 stacked buckets (실측 건수)', (homeRoot.match(/data-bucket=/g) || []).length === 6, (homeRoot.match(/data-bucket=/g) || []).length);
  note(
    'SSG home: year chart has 20 columns 2007–2026',
    (homeRoot.match(/class="year-col/g) || []).length === 20 && homeRoot.includes('data-year="2007"') && homeRoot.includes('data-year="2026"'),
    (homeRoot.match(/class="year-col/g) || []).length,
  );
  note('SSG home: 3 worst-case files', (homeRoot.match(/class="worst-item"/g) || []).length === 3, (homeRoot.match(/class="worst-item"/g) || []).length);
  note('SSG home: 3 one-click sample chips', (homeRoot.match(/data-sample="/g) || []).length === 3);
  note(
    'SSG home: newswire.co.kr URL rendered as https:// + host + path (single ://, no https:////)',
    homeRoot.includes('<span class="url-scheme">https://</span><span class="url-host">www.newswire.co.kr</span><span class="url-rest">/newsRead.php?no=246361</span>') && !/class="url-scheme">https?:\/{3,}/.test(home.text),
    (homeRoot.match(/class="url-scheme">[^<]*<\/span><span class="url-host">www\.newswire[^<]*/) || [''])[0],
  );

  const cat = await rawHtml('/c/products-health-vitamins/');
  const catRoot = rootInner(cat.text);
  note(
    'SSG category: HTTP 200 + unique title/desc/canonical/og',
    cat.status === 200 &&
      /<title>비타민 및 영양제/.test(cat.text) &&
      metaContent(cat.text, 'name', 'description').includes('비타민 및 영양제') &&
      cat.text.includes('rel="canonical" href="https://geoscope-21z.pages.dev/c/products-health-vitamins/"') &&
      cat.text.includes('/og/c-products-health-vitamins.png'),
  );
  note(
    'SSG category: first HTML has citation table + actual URLs + decoded URL text',
    catRoot.length > 8000 && catRoot.includes('data-citations-table="1"') && catRoot.includes('data-citation-url="https://ods.od.nih.gov/factsheets/Probiotics-HealthProfessional/"') && catRoot.includes('비타민 및 영양제'),
    catRoot.length,
  );
  const loansRaw = await rawHtml('/c/services-financial-loans/');
  const loansRoot = rootInner(loansRaw.text);
  note(
    'SSG category 대출 서비스: percent-encoded Korean URL rendered decoded in HTML text',
    loansRoot.includes('gflix.kr</span><span class="url-rest">/대출-비교-앱-어플-추천-top-8/') || /gflix\.kr<\/span><span class="url-rest">\/대출-비교/.test(loansRoot),
    (loansRoot.match(/gflix\.kr[^<]{0,80}/) || [''])[0],
  );
  note('SSG category 대출 서비스: data-citation-url keeps raw encoded URL', loansRoot.includes('data-citation-url="https://gflix.kr/%EB%8C%80%EC%B6%9C') || loansRoot.includes('data-citation-url="https://www.gflix.kr/%EB%8C%80%EC%B6%9C') || /data-citation-url="https:\/\/[^"]*gflix\.kr\/%EB%8C%80/.test(loansRoot));

  const httpRaw = await rawHtml('/c/software-ai-assistants/');
  const httpRoot = rootInner(httpRaw.text);
  note(
    'SSG category 소프트웨어 AI 어시스턴트: http:// URL rendered as http:// + host + path (single ://)',
    httpRoot.includes('<span class="url-scheme">http://</span><span class="url-host">aipick.ai.kr</span><span class="url-rest">/</span>') && !/class="url-scheme">https?:\/{3,}/.test(httpRaw.text),
    (httpRoot.match(/class="url-scheme">[^<]*<\/span><span class="url-host">aipick[^<]*/) || [''])[0],
  );

  const qSlug = 'health-vitamins-best-probiotics';
  const q = await rawHtml(`/q/${qSlug}/`);
  const qRoot = rootInner(q.text);
  note(
    'SSG question: HTTP 200 + unique title/canonical/og:image',
    q.status === 200 && q.text.includes('<title>“장 건강에 좋은 유산균 추천해 줘”') && q.text.includes(`rel="canonical" href="https://geoscope-21z.pages.dev/q/${qSlug}/"`) && q.text.includes('property="og:image"'),
    q.text.slice(0, 200),
  );
  note(
    'SSG question: first HTML has 6 AI model sections + citations',
    (qRoot.match(/data-model-id=/g) || []).length === 6 && qRoot.includes('data-citations-table="1"') && qRoot.includes('AI 6곳별 인용 출처'),
    (qRoot.match(/data-model-id=/g) || []).length,
  );

  const cat2 = await rawHtml('/c/products-electronics-computers/');
  const q2 = await rawHtml(`/q/${qSlug}/`);
  const titleOf = (h) => (/<title>([^<]*)<\/title>/.exec(h) || [])[1] || '';
  note('SSG unique titles across routes', new Set([titleOf(home.text), titleOf(cat.text), titleOf(cat2.text)]).size === 3, [titleOf(home.text), titleOf(cat.text), titleOf(cat2.text)].join(' | '));
  note('SSG same question canonical consistent', titleOf(q.text) === titleOf(q2.text));

  const robots = await rawHtml('/robots.txt');
  note('robots.txt: Allow / + sitemap, no noindex', robots.status === 200 && /User-agent: \*/.test(robots.text) && /Allow: \//.test(robots.text) && /Sitemap: https:\/\/geoscope-21z\.pages\.dev\/sitemap\.xml/.test(robots.text) && !/noindex/i.test(robots.text));
  const sitemap = await rawHtml('/sitemap.xml');
  const locCount = (sitemap.text.match(/<loc>/g) || []).length;
  note('sitemap.xml: 209 static URLs (1 + 42 + 166 unique questions)', sitemap.status === 200 && locCount === 209 && sitemap.text.includes('/c/products-health-vitamins/') && sitemap.text.includes(`/q/${qSlug}/`), locCount);
  const og = await fetch(`${BASE}/og/og-default.png`);
  const ogBuf = new Uint8Array(await og.arrayBuffer());
  note('og-default.png: real PNG 1200×630', og.status === 200 && ogBuf.length > 5000 && ogBuf[0] === 0x89 && ogBuf[1] === 0x50 && ((ogBuf[16] << 24) | (ogBuf[17] << 16) | (ogBuf[18] << 8) | ogBuf[19]) === 1200 && ((ogBuf[20] << 24) | (ogBuf[21] << 16) | (ogBuf[22] << 8) | ogBuf[23]) === 630);
}

// ---------- 2) Browser checks ----------
const browser = await chromium.launch();
const errors = { console: [], page: [], http: [], cors: [] };

async function newPage(viewport, extra = {}) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, ...extra });
  const page = await ctx.newPage();
  const tag = `${viewport.width}x${viewport.height}`;
  page.on('console', (m) => {
    if (m.type() === 'error') {
      if (page.__expectBadRequest) return;
      errors.console.push(`[${tag}] ${m.text()}`);
      if (/CORS|Access-Control|preflight/i.test(m.text())) errors.cors.push(`[${tag}] ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => errors.page.push(`[${tag}] ${e.message}`));
  page.on('response', (r) => {
    const u = r.url();
    if (r.status() >= 400 && !u.includes('favicon')) {
      if (page.__expectBadRequest && /127\.0\.0\.1|169\.254\.169\.254/.test(u)) return;
      if (page.__expectNotFound && r.status() === 404 && /this-route-does-not-exist/.test(u)) return;
      errors.http.push(`[${tag}] ${r.status()} ${u}`);
    }
  });
  return { ctx, page };
}

async function goto(page, pathname, wait = 900) {
  await page.goto(BASE + pathname, { waitUntil: 'domcontentloaded', timeout: 45000 });
  try {
    await page.waitForLoadState('networkidle', { timeout: 15000 });
  } catch {
    // fonts or external links can stay open; continue
  }
  await page.evaluate(() => document.fonts.ready).catch(() => {});
  try {
    await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 20000 });
  } catch {
    // keep going; hydration failures surface through the interaction checks
  }
  await page.waitForTimeout(wait);
}

async function shot(page, name, fullPage = true) {
  await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage });
  if (fullPage) await page.screenshot({ path: path.join(OUT, `${name}-viewport.png`), fullPage: false });
}

async function designAudit(page) {
  return page.evaluate(() => {
    const out = { overflow: document.documentElement.scrollWidth - window.innerWidth, gradients: [], thickStrips: [], emoji: [], contrast: [], encodedVisible: [], badUrls: [] };
    for (const el of document.querySelectorAll('.url-display')) {
      const schemeEl = el.querySelector('.url-scheme');
      const scheme = schemeEl ? schemeEl.textContent : '';
      const text = el.textContent || '';
      const decoded = el.dataset.decodedUrl || '';
      if (/:\/{3,}/.test(text)) out.badUrls.push(`triple:${text.slice(0, 50)}`);
      if (scheme && scheme !== 'http://' && scheme !== 'https://') out.badUrls.push(`scheme:${scheme}`);
      if (scheme && decoded && text !== decoded) out.badUrls.push(`join:${text.slice(0, 50)}`);
      if (!scheme && decoded && text !== decoded.replace(/^https?:\/\//i, '')) out.badUrls.push(`noscheme:${text.slice(0, 50)}`);
    }
    const visible = (el) => {
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01 && r.width > 0 && r.height > 0;
    };
    const all = [...document.querySelectorAll('body *')];
    for (const el of all) {
      if (!visible(el)) continue;
      const cs = getComputedStyle(el);
      if (cs.backgroundImage && cs.backgroundImage.includes('gradient')) out.gradients.push(`${el.tagName}.${el.className}`);
      const bl = parseFloat(cs.borderLeftWidth) || 0;
      const bt = parseFloat(cs.borderTopWidth) || 0;
      if (bl >= 3 || bt >= 3) out.thickStrips.push(`${el.tagName}.${el.className} bl=${bl} bt=${bt}`);
      let text = '';
      for (const n of el.childNodes) if (n.nodeType === 3) text += n.textContent;
      text = text.replace(/\s+/g, ' ').trim();
      if (!text) continue;
      if (/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/u.test(text)) out.emoji.push(text.slice(0, 30));
      // Percent-encoded Korean visible in rendered text (e.g. %EB%8C%80) must be 0.
      if (/%[0-9A-Fa-f]{2}%[0-9A-Fa-f]{2}%[0-9A-Fa-f]{2}/.test(text)) out.encodedVisible.push(text.slice(0, 60));
      if (el.closest('[disabled], [aria-hidden="true"]')) continue;
      const parse = (s) => {
        const m = /rgba?\(([^)]+)\)/.exec(s);
        if (!m) return null;
        const p = m[1].split(',').map((x) => parseFloat(x));
        return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
      };
      const fg = parse(cs.color);
      let bg = null;
      let cur = el;
      while (cur) {
        const bcs = getComputedStyle(cur);
        const b = parse(bcs.backgroundColor);
        if (b && b.a > 0.99) {
          bg = b;
          break;
        }
        cur = cur.parentElement;
      }
      if (!bg) bg = parse(getComputedStyle(document.body).backgroundColor) || { r: 246, g: 245, b: 240, a: 1 };
      if (fg) {
        const lum = (c) => {
          const f = (v) => {
            v /= 255;
            return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
          };
          return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b);
        };
        const L1 = Math.max(lum(fg), lum(bg));
        const L2 = Math.min(lum(fg), lum(bg));
        const ratio = (L1 + 0.05) / (L2 + 0.05);
        const fs = parseFloat(cs.fontSize) || 16;
        const fw = parseInt(cs.fontWeight, 10) || 400;
        const large = fs >= 24 || (fw >= 700 && fs >= 18.66);
        const need = large ? 3 : 4.5;
        if (ratio + 0.02 < need) {
          out.contrast.push({ text: text.slice(0, 26), tag: el.tagName, cls: String(el.className).slice(0, 40), ratio: Math.round(ratio * 100) / 100, need, fs, fw });
        }
      }
    }
    return out;
  });
}

function logDesign(label, audit) {
  note(`${label}: 가로 넘침 0px`, audit.overflow <= 0, `overflow=${audit.overflow}`);
  note(`${label}: 그라데이션 0`, audit.gradients.length === 0, audit.gradients.slice(0, 3).join(', '));
  note(`${label}: 색 띠/굵은 포인트 테두리 0`, audit.thickStrips.length === 0, audit.thickStrips.slice(0, 3).join(', '));
  note(`${label}: 이모지 아이콘 0`, audit.emoji.length === 0, audit.emoji.slice(0, 3).join(', '));
  note(`${label}: WCAG AA 미달 0`, audit.contrast.length === 0, JSON.stringify(audit.contrast.slice(0, 4)));
  note(`${label}: 화면에 깨진 %XX URL 0`, audit.encodedVisible.length === 0, audit.encodedVisible.slice(0, 2).join(' | '));
  note(`${label}: URL 표시 스킴 https:// · http:// 정확 (슬래시 중복 0)`, audit.badUrls.length === 0, audit.badUrls.slice(0, 3).join(' | '));
}

// Mock Worker for deterministic local UI checks
const MOCK_OK = {
  ok: true,
  url: 'https://example.com/fresh-post',
  finalUrl: 'https://example.com/fresh-post',
  checkedAt: '2026-12-22T03:30:00.000Z',
  status: 'alive',
  httpCode: 200,
  redirects: 0,
  pageTitle: '실제 페이지 제목 — 테스트 글',
  metaDescription: null,
  publishedAt: '2026-11-01T00:00:00.000Z',
  modifiedAt: null,
  pathDate: null,
  effectiveDate: '2026-11-01T00:00:00.000Z',
  dateBasis: 'meta:article:published_time',
  datePrecision: 'day',
  ageDays: 51,
  ageMonths: 1.7,
  freshness: 'fresh',
  elapsedMs: 120,
  error: null,
  cache: 'MISS',
};

async function installMockCheck(page, opts = {}) {
  const delay = opts.delay || 0;
  await page.route('**/api/check-url*', async (route) => {
    const u = new URL(route.request().url());
    const target = u.searchParams.get('url') || '';
    const headers = { 'access-control-allow-origin': '*' };
    if (delay) await new Promise((r) => setTimeout(r, delay));
    if (target.includes('127.0.0.1')) {
      return route.fulfill({ status: 400, headers, contentType: 'application/json', body: JSON.stringify({ ok: false, code: 'PRIVATE_ADDRESS', error: '사설·로컬 IP는 검사할 수 없습니다.' }) });
    }
    if (target.includes('old-post') || target.includes('newswire.co.kr')) {
      return route.fulfill({
        status: 200,
        headers,
        contentType: 'application/json',
        body: JSON.stringify({ ...MOCK_OK, url: target, finalUrl: target, status: 'alive', httpCode: 200, freshness: 'old', effectiveDate: '2020-05-01T00:00:00.000Z', publishedAt: '2020-05-01T00:00:00.000Z', dateBasis: 'meta:article:published_time', ageDays: 1696, ageMonths: 55.7, pageTitle: '아주 오래된 글' }),
      });
    }
    if (target.includes('dead-post') || target.includes('hansungshowcase')) {
      return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ ...MOCK_OK, url: target, finalUrl: target, status: 'dead', httpCode: 404, freshness: 'unknown', effectiveDate: null, publishedAt: null, dateBasis: null, ageMonths: null, ageDays: null, pageTitle: null }) });
    }
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(MOCK_OK) });
  });
}

// ===== Desktop home =====
{
  const { ctx, page } = await newPage({ width: 1440, height: 900 });
  await installMockCheck(page);
  await goto(page, '/', 700);
  const h1 = page.locator('h1').first();
  note('home desktop: H1 visible with v11 headline', (await h1.innerText()).replace(/\s+/g, ' ').includes('AI가 추천 근거로 댄 인용, 3건 중 1건은 지금 열리지 않거나 낡았습니다'), await h1.innerText());
  const typo = await h1.evaluate((el) => {
    const cs = getComputedStyle(el);
    return { fs: parseFloat(cs.fontSize), lh: parseFloat(cs.lineHeight) / parseFloat(cs.fontSize), ls: parseFloat(cs.letterSpacing) / parseFloat(cs.fontSize), ff: cs.fontFamily };
  });
  note('home desktop: headline typography (clamp→3.6rem · lh 1.08 · ls −0.035em · Hahmlet serif)', typo.fs >= 56 && typo.fs <= 58.5 && Math.abs(typo.lh - 1.08) < 0.02 && Math.abs(typo.ls + 0.035) < 0.004 && /Hahmlet/i.test(typo.ff), JSON.stringify(typo));
  const body = await page.evaluate(() => {
    const p = document.querySelector('.hero-standfirst');
    const cs = getComputedStyle(p);
    return { fs: parseFloat(cs.fontSize), lh: parseFloat(cs.lineHeight) / parseFloat(cs.fontSize), w: p.getBoundingClientRect().width, ch: (() => { const s = document.createElement('span'); s.style.font = cs.font; s.textContent = '0'.repeat(62); s.style.position = 'absolute'; s.style.visibility = 'hidden'; document.body.appendChild(s); const w = s.getBoundingClientRect().width; s.remove(); return w; })() };
  });
  note('home desktop: standfirst 15.5–16.5px · lh 1.6 · ≤62ch', body.fs >= 15.5 && body.fs <= 16.5 && Math.abs(body.lh - 1.62) < 0.05 && body.w <= body.ch + 2, JSON.stringify(body));
  note('home desktop: summary 4,513 / 3,171 / 263', (await page.locator('[data-summary="1"]').innerText()).includes('4,513') && (await page.locator('[data-summary="1"]').innerText()).includes('3,171') && (await page.locator('[data-summary="1"]').innerText()).includes('263'));
  note('home desktop: summary 8 cells with denominators', (await page.locator('[data-summary="1"] .ledger-item').count()) === 8 && (await page.locator('[data-summary="1"]').innerText()).includes('29.2%') && (await page.locator('[data-summary="1"]').innerText()).includes('정상 3,171개 중'));

  // Stacked bar
  const segs = await page.evaluate(() =>
    [...document.querySelectorAll('[data-stacked-bar] .stack-seg')].map((el) => ({ key: el.dataset.bucket, count: Number(el.dataset.count), pct: Number(el.dataset.pct), w: el.getBoundingClientRect().width })),
  );
  note('home desktop: stacked bar has 6 buckets', segs.length === 6, JSON.stringify(segs.map((s) => s.key)));
  note('home desktop: stacked bar counts match 4,513 (875/342/263/1691/1319/23)', segs.map((s) => s.count).join(',') === '875,342,263,1691,1319,23', segs.map((s) => s.count).join(','));
  note('home desktop: stacked bar pct sums to 100 (±0.1)', Math.abs(segs.reduce((a, s) => a + s.pct, 0) - 100) < 0.1, segs.reduce((a, s) => a + s.pct, 0));
  const barBox = await page.locator('.stack-bar').boundingBox();
  note('home desktop: stacked bar visible in first viewport (above fold)', barBox && barBox.y + barBox.height < 900, JSON.stringify(barBox));
  await page.hover('.stack-seg[data-bucket="unknown"]');
  await page.waitForTimeout(120);
  const readout = await page.locator('[data-stack-readout]').innerText();
  note('stacked bar: hover readout shows exact count · share · denominator', readout.includes('1,691') && readout.includes('37.5%') && readout.includes('분모 4,513건'), readout);
  await page.hover('.legend-item[data-legend="dead"]');
  await page.waitForTimeout(100);
  note('stacked bar: legend hover readout (죽은 링크 23 · 0.5%)', (await page.locator('[data-stack-readout]').innerText()).includes('23건') && (await page.locator('[data-stack-readout]').innerText()).includes('0.5%'));

  // Year chart
  const yearCols = await page.locator('[data-year-chart] .year-col').count();
  note('year chart: 20 year columns (2007–2026)', yearCols === 20, yearCols);
  const svgInfo = await page.evaluate(() => {
    const svg = document.querySelector('[data-year-chart] svg.years-svg');
    const rects = svg ? [...svg.querySelectorAll('rect.svg-seg')] : [];
    const fills = new Set(rects.map((r) => getComputedStyle(r).fill));
    return { svg: !!svg, rects: rects.length, groups: svg ? svg.querySelectorAll('g[data-svg-year]').length : 0, fills: fills.size, h: rects.reduce((a, r) => Math.max(a, r.getBoundingClientRect().height), 0) };
  });
  note('year chart: hand-written SVG bars (16 dated years · 3 freshness fills · no library)', svgInfo.svg && svgInfo.groups === 16 && svgInfo.rects >= 18 && svgInfo.fills >= 3 && svgInfo.h > 100, JSON.stringify(svgInfo));
  await page.hover('[data-year="2024"] .year-bar');
  await page.waitForTimeout(100);
  const yrRead = await page.locator('[data-year-readout]').innerText();
  note('year chart: hover readout shows 2024년 48건 breakdown', yrRead.includes('2024년') && yrRead.includes('48건') && yrRead.includes('오래됨 48'), yrRead);
  await page.hover('[data-year="2026"] .year-bar');
  await page.waitForTimeout(100);
  note('year chart: 2026년 1,130건', (await page.locator('[data-year-readout]').innerText()).includes('1,130건'));

  // Worst cases
  note('home desktop: 3 worst-case files with real domain/year/question', (await page.locator('[data-worst] .worst-item').count()) === 3 && (await page.locator('[data-worst]').innerText()).includes('newswire.co.kr') && (await page.locator('[data-worst]').innerText()).includes('2007') && (await page.locator('[data-worst]').innerText()).includes('404') && (await page.locator('[data-worst]').innerText()).includes('여성 전용으로 다니기 좋은 헬스장 브랜드 추천해 줘'));
  note('home desktop: old examples 8 + dead examples 8 + blocked examples 6', (await page.locator('[data-examples="old"] .example-item').count()) === 8 && (await page.locator('[data-examples="dead"] .example-item').count()) === 8 && (await page.locator('[data-examples="blocked"] .example-item').count()) === 6);
  note('home desktop: category directory 42 links with mini bars', (await page.locator('[data-directory] [data-category]').count()) === 42 && (await page.locator('[data-directory] .mini-bar').count()) === 42);

  // URL checker — sample chip (1 click) + skeleton
  await page.evaluate(() => document.querySelector('#check').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(200);
  note('URL 검진: 3 one-click sample chips', (await page.locator('.sample-chip').count()) === 3, await page.locator('.sample-chip').count());
  await installMockCheck(page, { delay: 900 });
  await page.click('[data-sample="old"]');
  await page.waitForSelector('[data-check-loading="1"]', { timeout: 3000 });
  note('URL 검진: skeleton shown while the live request is in flight', (await page.locator('[data-check-loading="1"]').innerText()).includes('실제 GET 요청'));
  await page.waitForSelector('[data-check-result="1"]', { timeout: 10000 });
  const chipRes = await page.evaluate(() => {
    const el = document.querySelector('[data-check-result="1"]');
    const urlEl = el.querySelector('.result-url');
    return { status: el.dataset.status, fresh: el.dataset.freshness, text: el.innerText.replace(/\s+/g, ' '), stamp: el.querySelector('.stamp-word')?.textContent, input: document.querySelector('#check-url').value, resultUrl: urlEl?.textContent || '', resultUrlHref: urlEl?.getAttribute('href') || '' };
  });
  note('URL 검진 sample(2007): 한 번 클릭 → 만료 스탬프 + 2020.05.01 + 액션', chipRes.fresh === 'old' && chipRes.stamp === '만료' && chipRes.text.includes('2020.05.01') && chipRes.text.includes('고칠 액션') && chipRes.input.includes('newswire.co.kr'), JSON.stringify(chipRes).slice(0, 300));
  note(
    'URL 검진 결과 카드: 표시 URL = https://www.newswire.co.kr/newsRead.php?no=246361 (슬래시 중복 없음)',
    chipRes.resultUrl === 'https://www.newswire.co.kr/newsRead.php?no=246361' && !/:\/{3,}/.test(chipRes.resultUrl) && chipRes.resultUrlHref === 'https://www.newswire.co.kr/newsRead.php?no=246361',
    JSON.stringify({ text: chipRes.resultUrl, href: chipRes.resultUrlHref }),
  );

  // URL checker — Enter key submit, fresh result
  await installMockCheck(page);
  await page.fill('#check-url', 'https://example.com/fresh-post');
  await page.press('#check-url', 'Enter');
  await page.waitForSelector('[data-check-result="1"]', { timeout: 10000 });
  const cr = await page.evaluate(() => {
    const el = document.querySelector('[data-check-result="1"]');
    return { status: el.dataset.status, fresh: el.dataset.freshness, text: el.innerText.replace(/\s+/g, ' '), stamp: el.querySelector('.stamp-word')?.textContent, evidence: el.querySelectorAll('.evidence-list li').length, adopted: el.querySelectorAll('.evidence-list li.is-adopted').length };
  });
  note('URL 검진 Enter: alive/fresh + 실제 제목 + HTTP 200', cr.status === 'alive' && cr.fresh === 'fresh' && cr.text.includes('실제 페이지 제목') && cr.text.includes('200'), JSON.stringify(cr).slice(0, 200));
  note('URL 검진: 신선 스탬프 + 날짜 근거 필드 4개 + 채택 1개', cr.stamp === '신선' && cr.evidence === 4 && cr.adopted === 1, JSON.stringify({ stamp: cr.stamp, ev: cr.evidence, ad: cr.adopted }));
  note('URL 검진: AI 인용 리스크 요약 + 고칠 액션 1줄', cr.text.includes('AI 인용 리스크') && cr.text.includes('고칠 액션') && cr.text.includes('6개월 뒤에 다시 검진'));

  // URL checker — dead sample
  await page.click('[data-sample="dead"]');
  await page.waitForFunction(() => document.querySelector('[data-check-result="1"]')?.dataset.status === 'dead', null, { timeout: 10000 });
  note('URL 검진 sample(404): 죽음 스탬프 + 죽은 링크 안내', (await page.locator('[data-check-result="1"] .stamp-word').innerText()) === '죽음' && (await page.locator('[data-check-result="1"]').innerText()).includes('404'));

  // URL checker — SSRF (expected 400 from Worker)
  page.__expectBadRequest = true;
  await page.fill('#check-url', 'http://127.0.0.1/secret');
  await page.click('.checker-form button[type="submit"]');
  await page.waitForSelector('[data-check-error="1"]', { timeout: 10000 });
  const errTxt = await page.locator('[data-check-error="1"]').innerText();
  page.__expectBadRequest = false;
  note('URL 검진 내부 IP: 차단 안내 표시', errTxt.includes('사설') || errTxt.includes('검사하지'), errTxt);

  await goto(page, '/', 400);
  const audit = await designAudit(page);
  logDesign('home desktop', audit);
  await shot(page, 'home-desktop');
  await ctx.close();
}

// ===== Desktop category + filter + sort + copy + SPA nav =====
{
  const { ctx, page } = await newPage({ width: 1440, height: 900 }, { permissions: ['clipboard-read', 'clipboard-write'] });
  await goto(page, '/c/services-financial-loans/', 700);
  note('category: H1 = 대출 서비스', (await page.locator('h1').innerText()).includes('대출 서비스'));
  note('category: stacked bar + 8-cell ledger', (await page.locator('[data-stacked-bar] .stack-seg').count()) === 6 && (await page.locator('[data-summary="1"] .ledger-item').count()) === 8);
  const total = await page.locator('[data-citations-table] tbody tr').count();
  note('category: citations table has rows (>100)', total > 100, total);
  const visibleEnc = await page.evaluate(() => {
    const t = document.querySelector('[data-citations-table]').innerText;
    return (t.match(/%[0-9A-Fa-f]{2}%[0-9A-Fa-f]{2}%[0-9A-Fa-f]{2}/g) || []).length;
  });
  note('category: visible table text has 0 percent-encoded Korean URLs', visibleEnc === 0, visibleEnc);
  const decodedOk = await page.evaluate(() => {
    const el = [...document.querySelectorAll('[data-citations-table] .source-url')].find((a) => /gflix\.kr/.test(a.textContent));
    return el ? { text: el.textContent, decoded: el.dataset.decodedUrl, href: el.getAttribute('href') } : null;
  });
  note('category: gflix.kr URL shows https:// + decoded Korean path, raw href preserved', decodedOk && decodedOk.text === decodedOk.decoded && decodedOk.text.startsWith('https://') && decodedOk.text.includes('gflix.kr/대출-비교-앱-어플-추천') && !/:\/{3,}/.test(decodedOk.text) && decodedOk.href.includes('%EB%8C%80'), JSON.stringify(decodedOk));
  const hostBold = await page.evaluate(() => {
    const el = document.querySelector('[data-citations-table] .source-url .url-host');
    return el ? getComputedStyle(el).fontWeight : '';
  });
  note('category: URL host emphasized (bold)', Number(hostBold) >= 700, hostBold);

  const sticky = await page.evaluate(() => {
    const th = document.querySelector('[data-citations-table] thead th');
    return { position: getComputedStyle(th).position, top: getComputedStyle(th).top };
  });
  note('category: citation table header is sticky', sticky.position === 'sticky' && sticky.top !== 'auto', JSON.stringify(sticky));

  await page.click('[data-filter="risk"]');
  await page.waitForTimeout(200);
  const riskInfo = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-citations-table] tbody tr')];
    return { count: rows.length, bad: rows.filter((r) => !(r.dataset.status !== 'alive' || r.dataset.freshness === 'old')).length };
  });
  note('category: "낡거나 위험" filter only risk rows', riskInfo.count > 0 && riskInfo.count < total && riskInfo.bad === 0, JSON.stringify({ total, ...riskInfo }));
  await page.click('[data-filter="dead"]');
  await page.waitForTimeout(150);
  const deadCount = await page.locator('[data-citations-table] tbody tr').count();
  const deadBad = await page.evaluate(() => [...document.querySelectorAll('[data-citations-table] tbody tr')].filter((r) => r.dataset.status !== 'dead').length);
  note('category: "죽은 링크" filter only dead rows', deadCount > 0 && deadBad === 0, `dead=${deadCount} bad=${deadBad}`);
  await page.click('[data-filter="all"]');
  await page.selectOption('[data-sort]', 'oldest');
  await page.waitForTimeout(200);
  const sortedFirst = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-citations-table] tbody tr')];
    return { first: rows[0]?.dataset.citationUrl, freshness: rows[0]?.dataset.freshness, dates: rows.slice(0, 5).map((r) => r.querySelector('.cell-sub .mono')?.textContent || '') };
  });
  note('category: sort "오래된 날짜순" puts dated old rows first', sortedFirst.freshness === 'old' && sortedFirst.dates.every((d) => /^\d{4}\.\d{2}\.\d{2}$/.test(d)), JSON.stringify(sortedFirst));
  await page.selectOption('[data-sort]', 'risk');
  await page.waitForTimeout(150);

  // Copy actions
  await page.click('[data-copy="markdown"]');
  await page.waitForTimeout(250);
  const md = await page.evaluate(() => navigator.clipboard.readText());
  note('category: Markdown 체크리스트 복사', md.includes('# 인용 출처 검진 체크리스트') && md.includes('https://') && md.includes('할 일:'));
  await page.click('[data-copy="csv"]');
  await page.waitForTimeout(250);
  const csv = await page.evaluate(() => navigator.clipboard.readText());
  note('category: CSV 복사 (헤더 + 행)', csv.startsWith('scope,url,status,http_code,freshness') && csv.split('\n').length > 20, csv.slice(0, 80));
  await page.click('[data-copy="share"]');
  await page.waitForTimeout(200);
  const share = await page.evaluate(() => navigator.clipboard.readText());
  note('category: 공유 링크 복사', share.endsWith('/c/services-financial-loans/'), share);

  await goto(page, '/c/services-financial-loans/', 400);
  const audit = await designAudit(page);
  logDesign('category desktop', audit);
  await shot(page, 'category-desktop', true);
  await shot(page, 'category-desktop-top', false);

  // SPA navigation: click first question link in question table
  const qLink = page.locator('[data-question-table] a.question-link').first();
  const expectedHref = await qLink.getAttribute('href');
  await qLink.click();
  await page.waitForSelector('[data-page="question"]', { timeout: 10000 });
  await page.waitForTimeout(300);
  const afterUrl = page.url();
  note('SPA navigation: category → question without reload', new URL(afterUrl).pathname === expectedHref && (await page.locator('[data-page="question"]').count()) === 1, afterUrl);
  await ctx.close();
}

// ===== Desktop question page =====
{
  const qSlug = 'health-vitamins-best-probiotics';
  const { ctx, page } = await newPage({ width: 1440, height: 900 }, { permissions: ['clipboard-read', 'clipboard-write'] });
  await goto(page, `/q/${qSlug}/`, 700);
  note('question: H1 contains question text', (await page.locator('h1').innerText()).includes('장 건강에 좋은 유산균 추천해 줘'));
  note('question: 6 AI model sections', (await page.locator('[data-model-id]').count()) === 6);
  const genrankHref = await page.locator('.head-links a').first().getAttribute('href');
  note('question: GenRank.com original question link', genrankHref === `https://www.genrank.com/ko-kr/q/${qSlug}`, genrankHref);
  const details = page.locator('.response-details').first();
  await details.locator('summary').click();
  await page.waitForTimeout(100);
  note('question: AI 원문 응답 발췌 펼침', (await details.getAttribute('open')) !== null && (await details.locator('.response-excerpt').innerText()).length > 30);
  await page.click('[data-filter="old"]');
  await page.waitForTimeout(150);
  const oldBad = await page.evaluate(() => [...document.querySelectorAll('[data-citations-table] tbody tr')].filter((r) => !(r.dataset.status === 'alive' && r.dataset.freshness === 'old')).length);
  note('question: "오래됨" filter only old alive rows', oldBad === 0);
  await page.click('[data-filter="all"]');
  await page.click('[data-copy="csv"]');
  await page.waitForTimeout(200);
  const qcsv = await page.evaluate(() => navigator.clipboard.readText());
  note('question: CSV 복사', qcsv.startsWith('scope,url,status') && qcsv.includes(qSlug) && qcsv.includes('장 건강에 좋은 유산균'), qcsv.slice(0, 150));
  await goto(page, `/q/${qSlug}/`, 400);
  const audit = await designAudit(page);
  logDesign('question desktop', audit);
  await shot(page, 'question-desktop', true);
  await shot(page, 'question-desktop-top', false);
  await ctx.close();
}

// ===== 404 =====
{
  const { ctx, page } = await newPage({ width: 1024, height: 768 });
  await page.route('**/api/check-url*', (route) => route.abort());
  page.__expectNotFound = true;
  const res = await page.goto(`${BASE}/this-route-does-not-exist/`, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(700);
  const h1 = await page.locator('h1').innerText();
  note('unknown route: 404 page rendered', h1.includes('검진표가 없습니다'), `${res?.status()} ${h1}`);
  await ctx.close();
}

// ===== Mobile 375×812 home, category, question =====
for (const [name, pathname, waitSel] of [
  ['home-mobile', '/', '[data-home-hero]'],
  ['category-mobile', '/c/services-financial-loans/', '[data-page="category"]'],
  ['question-mobile', '/q/health-vitamins-best-probiotics/', '[data-page="question"]'],
]) {
  const { ctx, page } = await newPage({ width: 375, height: 812 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await installMockCheck(page);
  await goto(page, pathname, 600);
  await page.waitForSelector(waitSel, { timeout: 15000 });
  if (name === 'home-mobile') {
    const head = await page.evaluate(() => {
      const h = document.querySelector('[data-site-header]');
      const r = h.getBoundingClientRect();
      return { h: r.height, toggle: getComputedStyle(document.querySelector('[data-nav-toggle]')).display, brandBottom: document.querySelector('.brand').getBoundingClientRect().bottom };
    });
    note('mobile header: single line (≤56px) with menu toggle', head.h <= 56 && head.toggle !== 'none' && head.brandBottom <= head.h, JSON.stringify(head));
    await page.click('[data-nav-toggle]');
    await page.waitForTimeout(150);
    note('mobile drawer: opens with 4 links', (await page.locator('[data-mobile-nav] a').count()) === 4 && (await page.locator('[data-nav-toggle]').getAttribute('aria-expanded')) === 'true');
    await page.click('[data-nav-toggle]');
    await page.waitForTimeout(100);
    // tap the stacked bar
    await page.evaluate(() => document.querySelector('[data-stacked-bar]').scrollIntoView({ behavior: 'instant', block: 'center' }));
    await page.waitForTimeout(200);
    await page.click('.stack-seg[data-bucket="dead"]');
    await page.waitForTimeout(120);
    note('mobile: tap stacked segment → readout with exact count', (await page.locator('[data-stack-readout]').innerText()).includes('23건'));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(150);
  }
  if (name === 'category-mobile') {
    const mode = await page.evaluate(() => {
      const tr = document.querySelector('[data-citations-table] tbody tr');
      const head = document.querySelector('[data-citations-table] thead');
      return { tr: getComputedStyle(tr).display, thead: getComputedStyle(head).display };
    });
    note('mobile category: citation table switches to stacked cards', mode.tr === 'block' && mode.thead === 'none', JSON.stringify(mode));
  }
  const audit = await designAudit(page);
  logDesign(name, audit);
  await shot(page, name, true);
  await shot(page, `${name}-viewport`, false);
  await ctx.close();
}

// ===== Live-only: real Worker checks + live screenshots =====
if (LIVE) {
  {
    const { ctx, page } = await newPage({ width: 1440, height: 900 });
    await goto(page, '/', 700);
    await page.evaluate(() => document.querySelector('#check').scrollIntoView({ behavior: 'instant' }));
    await page.waitForTimeout(300);
    await page.screenshot({ path: path.join(OUT, 'live-home-desktop-viewport.png'), fullPage: false });
    const { ctx: c2, page: p2 } = await newPage({ width: 375, height: 812 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
    await goto(p2, '/', 700);
    await p2.screenshot({ path: path.join(OUT, 'live-home-mobile-viewport.png'), fullPage: false });
    await p2.screenshot({ path: path.join(OUT, 'live-home-mobile.png'), fullPage: true });
    await c2.close();
    const { ctx: c3, page: p3 } = await newPage({ width: 1440, height: 900 });
    await goto(p3, '/c/services-financial-loans/', 700);
    await p3.screenshot({ path: path.join(OUT, 'live-category-desktop-viewport.png'), fullPage: false });
    await p3.screenshot({ path: path.join(OUT, 'live-category-desktop.png'), fullPage: true });
    await c3.close();

    // real check: 2007 old sample via one-click chip
    await page.click('[data-sample="old"]');
    await page.waitForSelector('[data-check-result="1"], [data-check-error="1"]', { timeout: 25000 });
    await page.waitForTimeout(400);
    const rOld = await page.evaluate(() => {
      const el = document.querySelector('[data-check-result="1"]');
      return el ? { status: el.dataset.status, fresh: el.dataset.freshness, text: el.innerText.replace(/\s+/g, ' ').slice(0, 400) } : { error: document.querySelector('[data-check-error="1"]')?.innerText };
    });
    note('LIVE sample 2007 (newswire): 만료 스탬프 + 2007.05.01', rOld.fresh === 'old' && rOld.text.includes('2007.05.01') && rOld.text.includes('만료'), JSON.stringify(rOld).slice(0, 260));
    await page.evaluate(() => document.querySelector('#check').scrollIntoView({ behavior: 'instant' }));
    await page.waitForTimeout(200);
    await page.screenshot({ path: path.join(OUT, 'live-check-old-viewport.png'), fullPage: false });
    await page.locator('#check').screenshot({ path: path.join(OUT, 'live-check-old.png') });

    // real check: example.com (alive, header last-modified)
    await page.fill('#check-url', 'https://example.com/');
    await page.press('#check-url', 'Enter');
    await page.waitForSelector('[data-check-result="1"], [data-check-error="1"]', { timeout: 20000 });
    const hasResult = await page.locator('[data-check-result="1"]').count();
    if (hasResult) {
      const r = await page.evaluate(() => {
        const el = document.querySelector('[data-check-result="1"]');
        return { status: el.dataset.status, fresh: el.dataset.freshness, text: el.innerText.replace(/\s+/g, ' ') };
      });
      note('LIVE Worker /api/check-url: example.com → alive/2xx', r.status === 'alive' && (r.text.includes('200') || r.text.includes('206')) && r.text.includes('Example Domain'), JSON.stringify(r).slice(0, 200));
    } else {
      note('LIVE Worker /api/check-url: example.com → alive/2xx', false, await page.locator('[data-check-error="1"]').innerText());
    }
    // real 404
    await page.fill('#check-url', 'https://example.com/geoscope-no-such-page-404');
    await page.press('#check-url', 'Enter');
    await page.waitForFunction(() => document.querySelector('[data-check-result="1"]')?.dataset.status === 'dead' || document.querySelector('[data-check-error="1"]'), null, { timeout: 20000 });
    const deadOk = await page.evaluate(() => document.querySelector('[data-check-result="1"]')?.dataset.status === 'dead');
    note('LIVE Worker /api/check-url: 404 → dead/404 + 죽음 스탬프', deadOk && (await page.locator('[data-check-result="1"] .stamp-word').innerText()) === '죽음', await page.locator('[data-check-result="1"], [data-check-error="1"]').first().innerText().catch(() => ''));
    // SSRF (expected 400 from Worker)
    page.__expectBadRequest = true;
    await page.fill('#check-url', 'http://169.254.169.254/latest/meta-data/');
    await page.press('#check-url', 'Enter');
    await page.waitForSelector('[data-check-error="1"]', { timeout: 15000 });
    const ssrfText = await page.locator('[data-check-error="1"]').innerText();
    page.__expectBadRequest = false;
    note('LIVE Worker /api/check-url: 169.254.169.254 → 차단 안내', ssrfText.includes('사설'), ssrfText);
    await ctx.close();
  }
}

note('console errors 0', errors.console.length === 0, errors.console.slice(0, 3).join(' | '));
note('page errors 0', errors.page.length === 0, errors.page.slice(0, 3).join(' | '));
note('CORS errors 0', errors.cors.length === 0, errors.cors.slice(0, 2).join(' | '));
note('HTTP 4xx/5xx 0', errors.http.length === 0, errors.http.slice(0, 3).join(' | '));

await browser.close();
if (local) local.server.close();

const report = {
  target: TARGET,
  base: BASE,
  time: new Date().toISOString(),
  passed: results.filter((r) => r.ok).length,
  failed: failures,
  total: results.length,
  results,
  errors,
};
fs.writeFileSync(REPORT, JSON.stringify(report, null, 2));
console.log(`\nE2E v11 (${TARGET}): ${report.passed}/${report.total} passed, ${failures} failed. Report: ${path.relative(ROOT, REPORT)}`);
if (failures > 0) process.exit(1);
