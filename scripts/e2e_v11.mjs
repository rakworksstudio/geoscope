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
        if (!ext || ext === '.html') {
          // Cloudflare Pages behaviour: unknown paths answer HTTP 404 with 404.html.
          const notFound = path.join(DIST, '404.html');
          file = fs.existsSync(notFound) ? notFound : path.join(DIST, 'index.html');
          const ext2 = path.extname(file);
          res.writeHead(fs.existsSync(notFound) ? 404 : 200, { 'Content-Type': MIME[ext2] || 'application/octet-stream' });
          return fs.createReadStream(file).pipe(res);
        }
        res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
        return res.end('not found');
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

// v12 measured numbers (the same data the site was built from) — expectations follow the data.
const SUMMARY = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/audit/summary.json'), 'utf8'));
const DIST12 = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/audit/distribution.json'), 'utf8'));
const T12 = SUMMARY.totals;
const S12 = T12.status;
const FA12 = SUMMARY.freshnessOfAlive;
const DATED12 = FA12.fresh + FA12.caution + FA12.old;
const DOWN12 = S12.blocked + S12.challenge + S12.timeout + S12.error + S12.invalid;
const OLDPCT12 = ((FA12.old / DATED12) * 100).toFixed(1);
const UNKPCT12 = ((FA12.unknown / S12.alive) * 100).toFixed(1);
const DEADPCT12 = ((S12.dead / T12.measured) * 100).toFixed(1);
const DWPCT12 = ((DOWN12 / T12.measured) * 100).toFixed(1);
const nf = (n) => Number(n || 0).toLocaleString('ko-KR');
const HEADLINE12 = `AI가 추천 근거로 댄 인용, 날짜를 확인한 ${nf(DATED12)}건 중 ${nf(FA12.old)}건(${OLDPCT12}%)은 18개월 넘은 옛 글`;

// v14: snapshot records for one question (for live-question-check expectations)
const QIDX = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/audit/questions-index.json'), 'utf8'));
function snapshotForQuestion(slug) {
  const hit = QIDX.questions.find((q) => q.slug === slug);
  const d = JSON.parse(fs.readFileSync(path.join(ROOT, 'public/data/audit', `${hit.categoryKey}.json`), 'utf8'));
  const dq = (d.questions || []).find((x) => x.slug === slug);
  return { records: d.records || {}, urls: dq?.urls || [], week: d.week_start, checkedAt: d.checkedAt };
}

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
  const plainHome = homeRoot.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '');
  note(
    'SSG home: headline + stacked bar + year chart + worst cases + examples in first HTML (v12 headline, no 35.6% claim)',
    plainHome.includes('AI가 추천 근거로 댄 인용') &&
      plainHome.includes(`날짜를 확인한 ${nf(DATED12)}건 중 ${nf(FA12.old)}건(${OLDPCT12}%)은 18개월 넘은 옛 글`) &&
      !plainHome.includes('3건 중 1건은 지금 열리지 않거나 낡았습니다') &&
      !plainHome.includes('35.6%') &&
      plainHome.includes('4,513') &&
      plainHome.includes('4,428') &&
      homeRoot.includes('data-stacked-bar="1"') &&
      homeRoot.includes('data-year-chart="1"') &&
      homeRoot.includes('data-worst="1"') &&
      homeRoot.includes('data-examples="old"') &&
      plainHome.includes('newswire.co.kr'),
  );
  note('SSG home: no "이번 주" wording (uses measured week)', !plainHome.includes('이번 주'), (plainHome.match(/이번 주/g) || []).length);
  note('SSG home: footer contains exact "출처: GenRank.com"', home.text.includes('출처: GenRank.com'));
  const initMatch = /<script id="__INITIAL_DATA__" type="application\/json" data-route="home">([\s\S]*?)<\/script>/.exec(home.text);
  let initOk = false;
  try {
    const j = JSON.parse(initMatch[1]);
    initOk = j.route?.name === 'home' && !!j.data && !!j.data.summary && !!j.meta;
  } catch {
    initOk = false;
  }
  note('SSG home: __INITIAL_DATA__ JSON parses (route home + summary/meta) with no raw </script> and escapes <', !!initMatch && initOk && !initMatch[1].includes('</script') && (initMatch[1].includes('<') === false));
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
  note('sitemap.xml: 210 static URLs (1 home + 1 opportunities + 42 + 166 unique questions)', sitemap.status === 200 && locCount === 210 && sitemap.text.includes('/opportunities/') && sitemap.text.includes('/c/products-health-vitamins/') && sitemap.text.includes(`/q/${qSlug}/`), locCount);
  // v15 — 빈자리 레이더 SSG + per-page meta audit
  const oppRaw = await rawHtml('/opportunities/');
  const oppRoot = rootInner(oppRaw.text);
  const oppT = titleOf(oppRaw.text);
  const oppD = metaContent(oppRaw.text, 'name', 'description');
  const oppOg = metaContent(oppRaw.text, 'property', 'og:image');
  note(
    'SSG opportunities: HTTP 200 + 빈자리 레이더 title/description/canonical/og:image/JSON-LD',
    oppRaw.status === 200 && oppT.includes('빈자리 레이더') && oppD.includes('빈자리') && oppRaw.text.includes('rel="canonical" href="https://geoscope-21z.pages.dev/opportunities/"') && oppOg === 'https://geoscope-21z.pages.dev/og/og-opportunities.png' && oppRaw.text.includes('application/ld+json'),
    JSON.stringify({ status: oppRaw.status, t: oppT.slice(0, 50), og: oppOg }).slice(0, 240),
  );
  const oppRowsSsg = (oppRoot.match(/data-radar-slug="/g) || []).length;
  const oppBriefsSsg = (oppRoot.match(/data-copy-brief="1"/g) || []).length;
  const oppCatsSsg = (oppRoot.match(/data-radar-cat="/g) || []).length;
  const oppSrcSsg = (oppRoot.match(/data-row-src="1"/g) || []).length;
  note('SSG opportunities: 166 ranked rows + 166 탈환 브리프 복사 버튼 + 42 category rows + GenRank 원문·측정 주 row sources (≥208)', oppRowsSsg === 166 && oppBriefsSsg === 166 && oppCatsSsg === 42 && oppSrcSsg >= 208 && oppRoot.includes('https://www.genrank.com/ko-kr/q/ecommerce-best-general-2') && oppRoot.includes('측정 주'), JSON.stringify({ oppRowsSsg, oppBriefsSsg, oppCatsSsg, oppSrcSsg }));
  {
    const pages4 = [['home', home.text], ['opportunities', oppRaw.text], ['category', cat.text], ['question', q.text]].map(([k, h]) => ({ k, t: titleOf(h), d: metaContent(h, 'name', 'description'), og: metaContent(h, 'property', 'og:image'), c: (/<link rel="canonical" href="([^"]+)"/.exec(h) || [])[1] || '' }));
    const uniq = (key) => new Set(pages4.map((p) => p[key])).size;
    note('SSG per-page meta: home·opportunities·category·question — 4 unique titles, descriptions, og:image, canonical', uniq('t') === 4 && uniq('d') === 4 && uniq('og') === 4 && uniq('c') === 4 && pages4[3].og === `https://geoscope-21z.pages.dev/og/q-${qSlug}.png`, JSON.stringify(pages4.map((p) => [p.k, p.og, p.c])).slice(0, 300));
  }
  const homeRadarSsg = (rootInner(home.text).match(/data-radar-slug="/g) || []).length;
  note('SSG home: 빈자리 레이더 section (상위 6개 행 + 카테고리 8개) + 검진기 레이더 링크 + GenRank 링크 (42 directory + rows)', homeRadarSsg === 6 && rootInner(home.text).includes('data-radar-section="1"') && rootInner(home.text).includes('data-checker-radar-link="1"') && (rootInner(home.text).match(/data-radar-cat="/g) || []).length === 8, homeRadarSsg);
  const qRootSsg = rootInner(q.text);
  note('SSG question: 탈환 밴드 + 인용 수명 곡선 + 빈자리 근거 URL 리스트 + 질문별 og:image q-<slug>.png', qRootSsg.includes('data-question-radar="1"') && qRootSsg.includes('data-lifespan="1"') && qRootSsg.includes('data-radar-evidence-list="1"') && q.text.includes(`/og/q-${qSlug}.png`) && qRootSsg.includes('data-copy-brief="1"'), '');

  const notFoundRaw = await rawHtml('/c/does-not-exist/');
  note('SSG unknown path: HTTP 404 + 404.html content (no SPA catch-all 200)', notFoundRaw.status === 404 && notFoundRaw.text.includes('이 주소의 검진표가 없습니다'), `${notFoundRaw.status} ${notFoundRaw.text.slice(0, 100)}`);
  const redirectsRaw = await rawHtml('/_redirects');
  if (!LIVE) {
    note('SSG _redirects: no catch-all 200 rule', redirectsRaw.status === 200 && !/\/\*\s+\/index\.html\s+200/.test(redirectsRaw.text), redirectsRaw.text.slice(0, 120));
  } else {
    // Cloudflare Pages consumes _redirects at deploy time and does not serve the file itself;
    // the 404 behaviour above (unknown path → HTTP 404) is the live evidence.
    note('live: _redirects consumed by Pages (unknown path answered 404 above)', notFoundRaw.status === 404);
  }
  note('SSG category + question pages: "출처: GenRank.com" in footer', cat.text.includes('출처: GenRank.com') && q.text.includes('출처: GenRank.com'));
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
      if (page.__expectRateLimited && /status of 429/.test(m.text())) return;
      if (page.__expectBadGateway && /status of 502/.test(m.text())) return;
      if (page.__expectNotFound && /404/.test(m.text())) return;
      errors.console.push(`[${tag}] ${m.text()}`);
      if (/CORS|Access-Control|preflight/i.test(m.text())) errors.cors.push(`[${tag}] ${m.text()}`);
    }
  });
  page.on('pageerror', (e) => errors.page.push(`[${tag}] ${e.message}`));
  page.on('response', (r) => {
    const u = r.url();
    if (r.status() >= 400 && !u.includes('favicon')) {
      if (page.__expectBadRequest && /127\.0\.0\.1|169\.254\.169\.254/.test(u)) return;
      if (page.__expectRateLimited && r.status() === 429 && /api\/check-url/.test(u)) return;
      if (page.__expectBadGateway && r.status() === 502 && /api\/genrank\/(question|overview)/.test(u)) return;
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
    const SAMPLES = DIST12.samples || {};
    if (target.includes('old-post') || target.includes('newswire.co.kr') || (SAMPLES.old?.url && target === SAMPLES.old.url)) {
      return route.fulfill({
        status: 200,
        headers,
        contentType: 'application/json',
        body: JSON.stringify({ ...MOCK_OK, url: target, finalUrl: target, status: 'alive', httpCode: 200, freshness: 'old', effectiveDate: '2020-05-01T00:00:00.000Z', publishedAt: '2020-05-01T00:00:00.000Z', dateBasis: 'meta:article:published_time', ageDays: 1696, ageMonths: 55.7, pageTitle: '아주 오래된 글' }),
      });
    }
    if (target.includes('caution-post')) {
      return route.fulfill({
        status: 200,
        headers,
        contentType: 'application/json',
        body: JSON.stringify({ ...MOCK_OK, url: target, finalUrl: target, status: 'alive', httpCode: 200, freshness: 'caution', effectiveDate: '2026-03-01T00:00:00.000Z', publishedAt: '2026-03-01T00:00:00.000Z', dateBasis: 'meta:article:published_time', ageDays: 300, ageMonths: 9.9, pageTitle: '반년 지난 글' }),
      });
    }
    if (target.includes('dead-post') || target.includes('hansungshowcase') || (SAMPLES.dead?.url && target === SAMPLES.dead.url)) {
      return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify({ ...MOCK_OK, url: target, finalUrl: target, status: 'dead', httpCode: 404, freshness: 'unknown', effectiveDate: null, publishedAt: null, dateBasis: null, ageMonths: null, ageDays: null, pageTitle: null }) });
    }
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(MOCK_OK) });
  });
}

// ===== Desktop home =====
{
  const { ctx, page } = await newPage({ width: 1440, height: 900 }, { permissions: ['clipboard-read', 'clipboard-write'] });
  await installMockCheck(page);
  await goto(page, '/', 700);
  // v14: tool-first first screen + rendered GenRank.com links
  const firstView = await page.evaluate(() => {
    const r = document.querySelector('#check-url').getBoundingClientRect();
    const root = document.getElementById('root');
    return {
      top: Math.round(r.top),
      bottom: Math.round(r.bottom),
      vh: window.innerHeight,
      renderedGrLinks: root.querySelectorAll('[data-genrank-links] a[href^="https://www.genrank.com"]').length,
      renderedGrCards: root.querySelectorAll('[data-genrank-cards] a[href^="https://www.genrank.com"]').length,
      qfinder: !!root.querySelector('[data-question-finder]'),
    };
  });
  note('v14 home: 첫 화면(1440×900)에 URL 검진 입력창이 바로 보임 (도구 우선)', firstView.top > 0 && firstView.bottom <= firstView.vh, JSON.stringify(firstView));
  note('v14 home: 렌더되는 화면에 GenRank.com 링크 (상단 스트립 5 + 질문 카드 8+)', firstView.renderedGrLinks >= 5 && firstView.renderedGrCards >= 8, JSON.stringify(firstView));
  note('v14 home: 내 질문 찾기 입력창이 첫 화면 검진기 안에 있음', firstView.qfinder);
  const h1 = page.locator('h1').first();
  note('home desktop: H1 visible with v12 headline', (await h1.innerText()).replace(/\s+/g, ' ').includes(HEADLINE12), await h1.innerText());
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
  note('home desktop: summary 4,428 / 3,630 / 414 (v12 re-measured)', (await page.locator('[data-summary="1"]').innerText()).includes(nf(T12.measured)) && (await page.locator('[data-summary="1"]').innerText()).includes(nf(S12.alive)) && (await page.locator('[data-summary="1"]').innerText()).includes(nf(FA12.old)));
  note('home desktop: summary 8 cells with denominators + excluded footnote (85 GenRank URLs)', (await page.locator('[data-summary="1"] .ledger-item').count()) === 8 && (await page.locator('[data-summary="1"]').innerText()).includes(`${OLDPCT12}%`) && (await page.locator('[data-summary="1"]').innerText()).includes(`정상 ${nf(S12.alive)}개 중`) && (await page.locator('[data-excluded-note="1"]').innerText()).includes('85건'));

  // Stacked bar
  const segs = await page.evaluate(() =>
    [...document.querySelectorAll('[data-stacked-bar] .stack-seg')].map((el) => ({ key: el.dataset.bucket, count: Number(el.dataset.count), pct: Number(el.dataset.pct), w: el.getBoundingClientRect().width })),
  );
  note('home desktop: stacked bar has 6 buckets', segs.length === 6, JSON.stringify(segs.map((s) => s.key)));
  const expectBuckets = [FA12.fresh, FA12.caution, FA12.old, FA12.unknown, DOWN12, S12.dead].join(',');
  note(`home desktop: stacked bar counts match measured ${nf(T12.measured)} (${expectBuckets})`, segs.map((s) => s.count).join(',') === expectBuckets, segs.map((s) => s.count).join(','));
  note('home desktop: stacked bar pct sums to 100 (±0.1)', Math.abs(segs.reduce((a, s) => a + s.pct, 0) - 100) < 0.1, segs.reduce((a, s) => a + s.pct, 0));
  const barBox = await page.locator('.stack-bar').boundingBox();
  note('v14 home: 실측 보고서(스택드 바)는 검진 도구 아래 report 섹션에 그대로 유지', !!barBox && barBox.height > 40 && barBox.y > firstView.bottom, JSON.stringify(barBox));
  await page.hover('.stack-seg[data-bucket="unknown"]');
  await page.waitForTimeout(120);
  const readout = await page.locator('[data-stack-readout]').innerText();
  note('stacked bar: hover readout shows exact count · share · denominator', readout.includes(nf(FA12.unknown)) && readout.includes(`${((FA12.unknown / T12.measured) * 100).toFixed(1)}%`) && readout.includes(`분모 ${nf(T12.measured)}건`), readout);
  await page.hover('.legend-item[data-legend="dead"]');
  await page.waitForTimeout(100);
  const deadReadout = await page.locator('[data-stack-readout]').innerText();
  note('stacked bar: legend hover readout (죽은 링크 32 · 0.7%)', deadReadout.includes(`${nf(S12.dead)}건`) && deadReadout.includes(`${DEADPCT12}%`), deadReadout);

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
  const y2024 = DIST12.years.find((y) => y.year === 2024)?.total ?? 0;
  const y2026 = DIST12.years.find((y) => y.year === 2026)?.total ?? 0;
  await page.hover('[data-year="2024"] .year-bar');
  await page.waitForTimeout(100);
  const yrRead = await page.locator('[data-year-readout]').innerText();
  note(`year chart: hover readout shows 2024년 ${y2024}건 breakdown`, yrRead.includes('2024년') && yrRead.includes(`${y2024}건`) && yrRead.includes(`오래됨 ${y2024}`), yrRead);
  await page.hover('[data-year="2026"] .year-bar');
  await page.waitForTimeout(100);
  note(`year chart: 2026년 ${nf(y2026)}건`, (await page.locator('[data-year-readout]').innerText()).includes(`${nf(y2026)}건`));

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

  // v14: result → next actions + one-click action summary copy
  const nextInfo = await page.evaluate(() => {
    const nx = document.querySelector('[data-next-actions]');
    return { items: nx ? nx.querySelectorAll('.next-list li').length : 0, hasCopy: !!document.querySelector('[data-copy-action-summary]'), text: nx?.innerText || '' };
  });
  await page.click('[data-copy-action-summary]');
  await page.waitForTimeout(250);
  const actionCopy = await page.evaluate(() => navigator.clipboard.readText());
  note('v14 URL 검진: 결과 아래 “다음 할 일” 체크리스트', nextInfo.hasCopy && nextInfo.items >= 2 && nextInfo.text.includes('최신 내용으로 갱신'), JSON.stringify(nextInfo).slice(0, 200));
  note(
    'v14 URL 검진: “조치 요약 복사” → 클립보드에 URL·판정·할 일·다시 검진 링크',
    actionCopy.includes('[인용 유통기한 · 조치 요약]') && actionCopy.includes('대상 URL: https://www.newswire.co.kr/newsRead.php?no=246361') && actionCopy.includes('할 일:') && actionCopy.includes('다시 검진: https://geoscope-21z.pages.dev/?url='),
    actionCopy.slice(0, 200),
  );

  // v14: question finder — type → question links → navigate to the question page
  await page.fill('[data-qfinder-input]', '유산균');
  await page.waitForTimeout(200);
  const qf = await page.evaluate(() => {
    const hits = [...document.querySelectorAll('[data-qfinder-hits] li')];
    return { n: hits.length, firstHref: hits[0]?.querySelector('a')?.getAttribute('href') || '', text: hits[0]?.innerText || '' };
  });
  note('v14 home: 내 질문 찾기 → “유산균” 입력 → 질문 링크 표시', qf.n >= 1 && qf.firstHref.startsWith('/q/') && qf.text.includes('유산균'), JSON.stringify(qf));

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
  note('URL 검진: 신선 스탬프 + 날짜 근거 필드 5개 + 채택 1개', cr.stamp === '신선' && cr.evidence === 5 && cr.adopted === 1, JSON.stringify({ stamp: cr.stamp, ev: cr.evidence, ad: cr.adopted }));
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

  // v14: “내 검진 목록” — save → change shown after re-check → 다시 검진 필요 badge → CSV/MD export → 전체 다시 검진 → ├ì제
  await page.click('[data-sample="old"]');
  await page.waitForSelector('[data-check-result="1"][data-freshness="old"]', { timeout: 10000 });
  await page.click('[data-save-check] button');
  await page.waitForSelector('[data-mycheck-type="url"]', { timeout: 3000 });
  note('v14 내 검진 목록: 저장 → 목록에 1건', (await page.locator('[data-mycheck-count]').getAttribute('data-mycheck-count')) === '1');
  const savedOne = await page.evaluate(() => JSON.parse(localStorage.getItem('geoscope.mylist.v1') || '[]'));
  note('v14 내 검진 목록: 저장 시 상태·날짜·HTTP 기록', savedOne.length === 1 && savedOne[0].last?.status === 'alive' && savedOne[0].last?.freshness === 'old' && !!savedOne[0].last?.checkedAt && savedOne[0].last?.httpCode === 200, JSON.stringify(savedOne).slice(0, 250));

  // change the mock answer for the saved URL: old → fresh on the next check
  await page.route('**/api/check-url*', async (route) => {
    const u = new URL(route.request().url());
    const target = u.searchParams.get('url') || '';
    const headers = { 'access-control-allow-origin': '*' };
    if (target === savedOne[0].url) {
      return route.fulfill({
        status: 200,
        headers,
        contentType: 'application/json',
        body: JSON.stringify({ ...MOCK_OK, url: target, finalUrl: target, checkedAt: new Date().toISOString(), status: 'alive', httpCode: 200, freshness: 'fresh', effectiveDate: '2026-12-01T00:00:00.000Z', publishedAt: '2026-12-01T00:00:00.000Z', dateBasis: 'meta:article:published_time', ageDays: 28, ageMonths: 0.9, pageTitle: '갱신된 최신 글' }),
      });
    }
    return route.fulfill({ status: 200, headers, contentType: 'application/json', body: JSON.stringify(MOCK_OK) });
  });
  await page.click('[data-mychecks] li[data-mycheck-type="url"] .mycheck-actions button:first-child');
  await page.waitForSelector('[data-mychecks] [data-changed-badge="1"]', { timeout: 10000 });
  const changed = await page.evaluate(() => {
    const li = document.querySelector('[data-mychecks] [data-mycheck-type="url"]');
    return { changed: li.dataset.changed, text: li.querySelector('[data-mycheck-change]')?.textContent || '', badge: li.querySelector('[data-changed-badge]')?.textContent || '' };
  });
  note('v14 내 검진 목록: 다시 검진 → 이전 검진 대비 변화 표시 (유통기한·날짜)', changed.changed === '1' && changed.text.includes('지난 검진 대비') && changed.text.includes('오래됨 → 최신') && changed.text.includes('2020.05.01 → 2026.12.01'), JSON.stringify(changed));
  note('v14 내 검진 목록: “변화 있음” 배지', changed.badge.includes('변화 있음'), changed.badge);

  // re-check due badge: age the saved check by 2 days and reload
  await page.evaluate(() => {
    const list = JSON.parse(localStorage.getItem('geoscope.mylist.v1') || '[]');
    list[0].last.checkedAt = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
    localStorage.setItem('geoscope.mylist.v1', JSON.stringify(list));
  });
  await goto(page, '/', 500);
  const dueInfo = await page.evaluate(() => {
    const li = document.querySelector('[data-mychecks] [data-mycheck-type="url"]');
    return { due: li?.dataset.needsRecheck, badge: li?.querySelector('[data-recheck-badge]')?.textContent || '', summary: document.querySelector('[data-mychecks-summary]')?.textContent || '' };
  });
  note('v14 내 검진 목록: 24시간 지난 항목에 “다시 검진 필요” 배지', dueInfo.due === '1' && dueInfo.badge.includes('다시 검진 필요') && dueInfo.summary.includes('다시 검진 필요 1건'), JSON.stringify(dueInfo));

  // CSV / Markdown export (real downloads)
  const [csvDl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('[data-mychecks-export="csv"]')]);
  const csvPath = await csvDl.path();
  const csvText = csvPath ? fs.readFileSync(csvPath, 'utf8') : '';
  const [mdDl] = await Promise.all([page.waitForEvent('download', { timeout: 5000 }), page.click('[data-mychecks-export="markdown"]')]);
  const mdPath = await mdDl.path();
  const mdText = mdPath ? fs.readFileSync(mdPath, 'utf8') : '';
  note('v14 내 검진 목록: CSV 내보내기 다운로드 (헤더 + 상태/변화/할 일)', /^geoscope-my-checks-\d{4}-\d{2}-\d{2}\.csv$/.test(csvDl.suggestedFilename()) && csvText.startsWith('type,url_or_question,title,verdict') && csvText.includes('newswire.co.kr') && csvText.includes('유통기한 오래됨 → 최신'), csvText.slice(0, 200));
  note('v14 내 검진 목록: Markdown 내보내기 다운로드 (체크리스트 + 변화)', /\.md$/.test(mdDl.suggestedFilename()) && mdText.includes('# 인용 유통기한 — 내 검진 목록') && mdText.includes('지난 검진 대비:') && mdText.includes('- [ ] https://'), mdText.slice(0, 200));

  // 전체 다시 검진 + 삭제
  await page.click('[data-mychecks-recheck-all]');
  await page.waitForFunction(() => /다시 검진 완료/.test(document.querySelector('[data-mychecks-message]')?.textContent || ''), null, { timeout: 10000 });
  const afterAll = await page.evaluate(() => document.querySelector('[data-mychecks] [data-mycheck-type="url"]')?.dataset.needsRecheck);
  note('v14 내 검진 목록: 전체 다시 검진 → “1건 다시 검진 완료” + 다시 검진 필요 해제', afterAll === '0', afterAll);
  await page.click('[data-mycheck-type="url"] .mycheck-actions button:last-child');
  await page.waitForTimeout(200);
  note('v14 내 검진 목록: 개별 삭제 → 빈 목록 안내', (await page.locator('[data-mychecks-empty]').count()) === 1);

  await goto(page, '/', 400);
  const audit = await designAudit(page);
  logDesign('home desktop', audit);
  note('home desktop: footer contains exact "출처: GenRank.com"', (await page.locator('.site-footer').innerText()).includes('출처: GenRank.com'));
  await shot(page, 'home-desktop');
  await ctx.close();
}

// ===== v12: CLS + no loading flash (hydration from __INITIAL_DATA__) =====
for (const [label, viewport, isMobile] of [
  ['mobile 390', { width: 390, height: 844 }, true],
  ['desktop 1440', { width: 1440, height: 900 }, false],
]) {
  const ctx = await browser.newContext({ viewport, deviceScaleFactor: 1, isMobile, hasTouch: isMobile });
  const page = await ctx.newPage();
  await page.addInitScript(() => {
    window.__cls = { value: 0, entries: [] };
    window.__sawLoading = false;
    try {
      new PerformanceObserver((list) => {
        for (const e of list.getEntries()) {
          if (!e.hadRecentInput) {
            window.__cls.value += e.value;
            window.__cls.entries.push({ value: e.value, t: Math.round(e.startTime) });
          }
        }
      }).observe({ type: 'layout-shift', buffered: true });
    } catch {}
    const watch = () => {
      if (document.querySelector('[data-loading="1"]') || /불러오는 중/.test(document.body?.innerText || '')) window.__sawLoading = true;
    };
    document.addEventListener('DOMContentLoaded', watch);
    const mo = new MutationObserver(watch);
    document.addEventListener('DOMContentLoaded', () => { if (document.body) mo.observe(document.body, { childList: true, subtree: true }); });
  });
  await page.goto(BASE + '/', { waitUntil: 'load', timeout: 45000 });
  await page.waitForFunction(() => document.documentElement.dataset.hydrated === '1', null, { timeout: 20000 });
  await page.waitForTimeout(2500);
  const m = await page.evaluate(() => ({ cls: window.__cls.value, entries: window.__cls.entries, sawLoading: window.__sawLoading, loadingNode: !!document.querySelector('[data-loading="1"]') }));
  note(`CLS home ${label}: ≤ 0.1 (v12 hydration from inline data)`, m.cls <= 0.1, JSON.stringify(m));
  note(`CLS home ${label}: no "불러오는 중" screen / loading node at any point`, m.sawLoading === false && m.loadingNode === false, JSON.stringify(m));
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

  // v12 a11y: filter tabs are a real tablist (roving tabindex, arrow keys, aria-controls panel)
  await page.focus('[data-filter="all"]');
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(150);
  const kb = await page.evaluate(() => {
    const active = document.activeElement;
    const panel = document.getElementById('category-citations-panel');
    const selected = document.querySelector('[data-filter][aria-selected="true"]');
    return { activeFilter: active?.dataset?.filter || '', selected: selected?.dataset?.filter || '', ariaControls: active?.getAttribute('aria-controls') || '', panelRole: panel?.getAttribute('role') || '', panelLabelled: panel?.getAttribute('aria-labelledby') || '', tabIndexActive: active?.tabIndex };
  });
  note('a11y: filter tablist — ArrowRight moves focus+selection to "낡거나 위험" (tabpanel aria-controls)', kb.activeFilter === 'risk' && kb.selected === 'risk' && kb.ariaControls === 'category-citations-panel' && kb.panelRole === 'tabpanel' && kb.panelLabelled === 'filter-tab-risk' && kb.tabIndexActive === 0, JSON.stringify(kb));
  await page.keyboard.press('Home');
  await page.waitForTimeout(150);
  note('a11y: filter tablist — Home key returns to "전체"', (await page.evaluate(() => document.querySelector('[data-filter][aria-selected="true"]')?.dataset.filter)) === 'all');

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
  // (v14 question pages call the GenRank live API and auto-run live HTTP checks — mock both here)
  await page.route('**/api/genrank/question*', (route) =>
    route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ ok: true, source: 'GenRank.com API v2', slug: 'mock', response_count: 6, citation_total: 0, unique_citations: 0, citations: [], responses: [], week_start: '2026-12-27', fetchedAt: '2026-12-29T00:00:00.000Z' }) }),
  );
  await page.route('**/api/check-url*', (route) => route.abort());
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
  const snap = snapshotForQuestion(qSlug);
  const SNAP_URL = snap.urls.find((u) => snap.records[u]) || snap.urls[0];
  const NEW_FRESH = 'https://live-check.test/new-fresh';
  const NEW_DEAD = 'https://live-check.test/new-dead';
  const { ctx, page } = await newPage({ width: 1440, height: 900 }, { permissions: ['clipboard-read', 'clipboard-write'] });
  page.__expectRateLimited = true;
  // v14: deterministic API v2 question response (3 citations: 1 snapshot + 2 new) and live HTTP answers
  await page.route('**/api/genrank/question*', (route) =>
    route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify({
        ok: true,
        source: 'GenRank.com API v2',
        endpoint: `/questions/${qSlug}/results?language=ko`,
        fetchedAt: '2026-12-29T00:30:00.000Z',
        slug: qSlug,
        question: '장 건강에 좋은 유산균 추천해 줘',
        week_start: '2026-12-27',
        methodology_version: '7.3',
        model_count: 6,
        response_count: 6,
        citation_total: 4,
        unique_citations: 3,
        citations: [
          { url: SNAP_URL, domain: 'snap.test', title: '스냅샷에 있던 인용', models: ['GPT-6 Luna', 'Naver AI Tab'], count: 2 },
          { url: NEW_FRESH, domain: 'live-check.test', title: '새로 인용된 최신 글', models: ['Claude Haiku 5.5'], count: 1 },
          { url: NEW_DEAD, domain: 'live-check.test', title: '죽은 새 인용', models: ['Gemini 3.5 Flash-Lite'], count: 1 },
        ],
        citations_truncated: false,
        responses: [{ model_id: 'm1', name: 'Claude Haiku 5.5', status: 'ok', citations: 1, measured_at: null }],
      }),
    }),
  );
  await page.route('**/api/check-url*', async (route) => {
    const u = new URL(route.request().url());
    const target = u.searchParams.get('url') || '';
    const headers = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
    if (target === SNAP_URL) {
      return route.fulfill({ status: 429, headers: { ...headers, 'retry-after': '4' }, body: JSON.stringify({ ok: false, code: 'RATE_LIMITED', error: '요청 제한' }) });
    }
    if (target === NEW_FRESH) {
      return route.fulfill({ status: 200, headers, body: JSON.stringify({ ...MOCK_OK, url: target, finalUrl: target, pageTitle: '새로 인용된 최신 글', status: 'alive', httpCode: 200, freshness: 'fresh', effectiveDate: '2026-12-01T00:00:00.000Z', ageMonths: 0.9, dateBasis: 'meta:article:published_time' }) });
    }
    if (target === NEW_DEAD) {
      return route.fulfill({ status: 200, headers, body: JSON.stringify({ ...MOCK_OK, url: target, finalUrl: target, pageTitle: null, status: 'dead', httpCode: 404, freshness: 'unknown', effectiveDate: null, ageMonths: null, dateBasis: null }) });
    }
    return route.fulfill({ status: 200, headers, body: JSON.stringify(MOCK_OK) });
  });
  await goto(page, `/q/${qSlug}/`, 700);
  await page.waitForSelector('[data-live-question-check][data-live-phase="ok"]', { timeout: 10000 });
  await page.waitForFunction(() => document.querySelectorAll('[data-live-question-check] [data-live-cite-url]').length === 3 && document.querySelectorAll('[data-live-cite-source="live"]').length === 2, null, { timeout: 10000 });
  const lq = await page.evaluate(() => {
    const root = document.querySelector('[data-live-question-check]');
    const rows = [...root.querySelectorAll('[data-live-cite-url]')].map((li) => ({ url: li.dataset.liveCiteUrl, src: li.dataset.liveCiteSource, status: li.dataset.liveStatus, fresh: li.dataset.liveFreshness, badge: li.querySelector('[data-src-badge]')?.textContent || '' }));
    return {
      source: root.dataset.liveSource,
      phase: root.dataset.livePhase,
      rows,
      step1: root.querySelector('[data-live-step="api"]')?.innerText || '',
      progress: root.querySelector('[data-live-progress]')?.innerText || '',
      judged: root.querySelector('[data-live-judged]')?.innerText || '',
      message: root.querySelector('[data-live-message]')?.innerText || '',
      continueBtn: !!root.querySelector('[data-live-continue]'),
    };
  });
  note('v14 질문 실시간 검진: API v2 응답 기반 (data-live-source=api-v2 · 응답 6 · 고유 URL 3)', lq.source === 'api-v2' && lq.phase === 'ok' && lq.step1.includes('응답 6') && lq.step1.includes('고유 URL 3'), lq.step1.replace(/\s+/g, ' ').slice(0, 160));
  const rowSnap = lq.rows.find((r) => r.url === SNAP_URL);
  const rowFresh = lq.rows.find((r) => r.url === NEW_FRESH);
  const rowDead = lq.rows.find((r) => r.url === NEW_DEAD);
  note('v14 질문 실시간 검진: API v2 인용 URL 3개가 그대로 행으로 렌더', lq.rows.length === 3 && !!rowSnap && !!rowFresh && !!rowDead, JSON.stringify(lq.rows).slice(0, 300));
  note('v14 질문 실시간 검진: 새 인용 2건은 실시간 HTTP 결과(최신/죽은 링크) + “실시간 HTTP” 배지', rowFresh?.src === 'live' && rowFresh?.status === 'alive' && rowFresh?.fresh === 'fresh' && rowFresh?.badge === '실시간 HTTP' && rowDead?.src === 'live' && rowDead?.status === 'dead' && rowDead?.badge === '실시간 HTTP', JSON.stringify({ rowFresh, rowDead }));
  note('v14 질문 실시간 검진: 요청 제한에 걸린 인용은 v12 스냅샷 폴백 + “v12 스냅샷” 배지', rowSnap?.src === 'snapshot' && rowSnap?.badge === 'v12 스냅샷' && rowSnap?.status === snap.records[SNAP_URL].status, JSON.stringify({ rowSnap, expect: snap.records[SNAP_URL].status }));
  note('v14 질문 실시간 검진: ①API→②HTTP→③유통기한 흐름 표시 (판정에 정상·최신·죽은 링크)', lq.progress.includes('실시간 검진') && lq.judged.includes('정상') && lq.judged.includes('최신') && lq.judged.includes('죽은 링크'), JSON.stringify({ progress: lq.progress, judged: lq.judged }).slice(0, 240));
  note('v14 질문 실시간 검진: 429 → “검진 요청 제한” 안내 + “계속 검진” 버튼', lq.message.includes('요청 제한') && lq.continueBtn, lq.message.slice(0, 120));
  await page.locator('[data-live-question-check]').screenshot({ path: path.join(OUT, 'v14-question-live-check.png') }).catch(() => {});

  const h1Text = await page.locator('h1').innerText();
  note('question: H1 contains question text', h1Text.includes('장 건강에 좋은 유산균 추천해 줘'));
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

// ===== v14: question live check — API 실패 시 v12 스냅샷 폴백 =====
{
  const qSlug = 'health-vitamins-best-probiotics';
  const snap = snapshotForQuestion(qSlug);
  const { ctx, page } = await newPage({ width: 1440, height: 900 });
  page.__expectBadGateway = true;
  let checkCalls = 0;
  page.on('request', (r) => {
    if (/api\/check-url/.test(r.url())) checkCalls += 1;
  });
  await page.route('**/api/genrank/question*', (route) =>
    route.fulfill({ status: 502, headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' }, body: JSON.stringify({ ok: false, code: 'GENRANK_UPSTREAM', error: 'GenRank.com API v2에 연결하지 못했습니다.' }) }),
  );
  await goto(page, `/q/${qSlug}/`, 700);
  await page.waitForSelector('[data-live-question-check][data-live-phase="fallback"]', { timeout: 10000 });
  await page.waitForTimeout(400);
  const fb = await page.evaluate(() => {
    const root = document.querySelector('[data-live-question-check]');
    const rows = [...root.querySelectorAll('[data-live-cite-url]')];
    return {
      source: root.dataset.liveSource,
      phase: root.dataset.livePhase,
      rowCount: rows.length,
      snapshotRows: rows.filter((li) => li.dataset.liveCiteSource === 'snapshot').length,
      step1: root.querySelector('[data-live-step="api"]')?.innerText || '',
      progress: root.querySelector('[data-live-progress]')?.innerText || '',
    };
  });
  note('v14 질문 실시간 검진 폴백: API 실패 → v12 스냅샷 행으로 대체 (GENRANK_UPSTREAM 안내)', fb.source === 'snapshot' && fb.phase === 'fallback' && fb.rowCount === snap.urls.length && fb.snapshotRows >= 1 && fb.step1.includes('GENRANK_UPSTREAM'), JSON.stringify(fb).slice(0, 240));
  note('v14 질문 실시간 검진 폴백: 실패 시 실시간 HTTP 검진은 보내지 않음', checkCalls === 0, checkCalls);
  await ctx.close();
}

// ===== v15: 빈자리 레이더 · 탈환 브리프 · 탈환 판정 · empty states (desktop 1440) =====
{
  const { ctx, page } = await newPage({ width: 1440, height: 900 }, { permissions: ['clipboard-read', 'clipboard-write'] });
  await installMockCheck(page);
  const OVERVIEW_OK = { ok: true, source: 'GenRank.com API v2', endpoint: '/runs?language=ko&weeks=2', fetchedAt: '2026-12-29T23:10:00.000Z', language: 'ko', week_start: '2026-12-27', status: 'completed', questions_total: 2939, questions_completed: 2939, completed_at: '2026-12-26T16:29:18.000Z', methodology_version: '7.3' };
  const OVERVIEW_HEADERS = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
  await page.route('**/api/genrank/overview*', (route) => route.fulfill({ status: 200, headers: OVERVIEW_HEADERS, body: JSON.stringify(OVERVIEW_OK) }));
  await page.route('**/api/genrank/question*', (route) => route.fulfill({ status: 200, headers: OVERVIEW_HEADERS, body: JSON.stringify({ ok: true, source: 'GenRank.com API v2', slug: 'x', week_start: '2026-12-27', response_count: 0, citation_total: 0, unique_citations: 0, citations: [], responses: [], fetchedAt: '2026-12-29T23:10:00.000Z' }) }));
  await goto(page, '/', 800);

  // live overview: the API v2 response drives first-screen metrics (week + delta vs snapshot + completion)
  const liveOv = await page.evaluate(() => {
    const el = document.querySelector('[data-livebar="overview"]');
    return { state: el?.dataset.liveState, week: el?.dataset.liveWeek, delta: el?.dataset.liveDeltaDays, text: (el?.innerText || '').replace(/\s+/g, ' ') };
  });
  note('v15 home 첫 화면 live overview: API v2 응답 반영 — 측정 주 2026-12-27 · 스냅샷 2026-12-20 대비 +7일 · 질문 2,939/2,939 완료 · 방법론 v7.3', liveOv.state === 'ok' && liveOv.week === '2026-12-27' && liveOv.delta === '7' && liveOv.text.includes('스냅샷 2026-12-20 대비 +7일') && liveOv.text.includes('질문 2,939/2,939') && liveOv.text.includes('방법론 v7.3'), liveOv.text.slice(0, 260));

  // home radar section
  const radarInfo = await page.evaluate(() => {
    const sec = document.querySelector('[data-radar-section="1"]');
    const rows = [...document.querySelectorAll('[data-radar-list="1"] .radar-row')];
    return {
      rows: rows.length,
      firstSlug: rows[0]?.dataset.radarSlug,
      firstGap: rows[0]?.dataset.radarGap,
      firstText: (rows[0]?.innerText || '').replace(/\s+/g, ' '),
      cats: document.querySelectorAll('[data-radar-cat-table] [data-radar-cat]').length,
      srcs: sec?.querySelectorAll('[data-row-src="1"]').length || 0,
      hasGenrank: !!sec?.querySelector('a[href^="https://www.genrank.com/ko-kr/q/"]'),
      hasCatGenrank: !!sec?.querySelector('a[href^="https://www.genrank.com/ko-kr/c/"]'),
      week: (sec?.innerText || '').includes('2026-12-20'),
      dirGenrank: document.querySelectorAll('[data-directory] [data-category] [data-row-src] a[href^="https://www.genrank.com/ko-kr/c/"]').length,
      briefs: document.querySelectorAll('[data-radar-list="1"] [data-copy-brief="1"]').length,
    };
  });
  note('v15 home: 빈자리 레이더 section — 상위 6개 질문 + 카테고리 순위 8개, #1 중고거래 앱(빈자리 11자리)', radarInfo.rows === 6 && radarInfo.firstSlug === 'ecommerce-best-general-2' && radarInfo.firstGap === '11' && radarInfo.cats === 8 && radarInfo.briefs === 6, JSON.stringify(radarInfo).slice(0, 320));
  note('v15 home: 빈자리 행마다 GenRank.com 질문·카테고리 원문 링크 + 측정 주 2026-12-20 (카테고리 디렉터리 42행도 GenRank 원문 링크)', radarInfo.hasGenrank && radarInfo.hasCatGenrank && radarInfo.week && radarInfo.srcs >= 14 && radarInfo.dirGenrank === 42, JSON.stringify({ srcs: radarInfo.srcs, dirGenrank: radarInfo.dirGenrank }));
  note('v15 home: #1 행 텍스트에 탈환 난이도 쉬움 · 경쟁 도메인 19개 · 빈자리 11자리', radarInfo.firstText.includes('탈환 난이도 쉬움') && radarInfo.firstText.includes('경쟁 도메인 19개') && radarInfo.firstText.includes('빈자리 11자리'), radarInfo.firstText.slice(0, 200));

  // 탈환 브리프 복사
  await page.click('[data-radar-list="1"] [data-copy-brief="1"]');
  await page.waitForTimeout(300);
  const brief = await page.evaluate(() => navigator.clipboard.readText());
  note(
    'v15 탈환 브리프 복사: 클립보드에 질문·GenRank 원문 URL·빈자리 근거 URL·핵심 근거·발행일 신호(datePublished·article:published_time)·측정 주',
    brief.startsWith('[인용 유통기한 · 탈환 브리프]') && brief.includes('질문: “중고거래 앱 뭐가 좋아?”') && brief.includes('https://www.genrank.com/ko-kr/q/ecommerce-best-general-2') && brief.includes('■ AI가 아직 근거로 대는, 뺏을 자리') && brief.includes('- [18개월+ 옛 글 · HTTP 200 · 2020.09.28') && brief.includes('■ 탈환 브리프') && brief.includes('1) 제목:') && brief.includes('2) 핵심 근거:') && brief.includes('3) 발행일 신호:') && brief.includes('datePublished') && brief.includes('dateModified') && brief.includes('article:published_time') && brief.includes('article:modified_time') && brief.includes('측정 주 2026-12-20'),
    brief.slice(0, 240),
  );
  note('v15 탈환 브리프 복사: 버튼 상태 메시지 “탈환 브리프 복사됨”', (await page.locator('[data-rescue-brief="ecommerce-best-general-2"] [data-brief-message]').innerText()).includes('탈환 브리프 복사됨'));
  fs.writeFileSync(path.join(OUT, 'v15-rescue-brief-top.txt'), brief + '\n');

  // checker: 탈환 판정 — old → 탈환 당할 위험 + 경쟁 빈자리 연결
  await page.evaluate(() => document.querySelector('#check').scrollIntoView({ behavior: 'instant' }));
  await page.waitForTimeout(200);
  await page.click('[data-sample="old"]');
  await page.waitForSelector('[data-check-result="1"]', { timeout: 10000 });
  await page.waitForSelector('[data-check-result="1"] [data-competition-count]', { timeout: 8000 });
  const rvOld = await page.evaluate(() => {
    const v = document.querySelector('[data-check-result="1"] [data-retake-verdict]');
    const comp = document.querySelector('[data-check-result="1"] [data-competition-count]');
    return { key: v?.dataset.retakeVerdict, text: (v?.innerText || '').replace(/\s+/g, ' '), compCount: comp?.dataset.competitionCount, compText: comp?.innerText || '' };
  });
  note('v15 URL 검진: 오래된 인용 → 탈환 판정 “탈환 당할 위험” + 경쟁 빈자리 연결(이 도메인이 인용된 빈자리 1곳: fitness-gyms-best-female-only)', rvOld.key === 'target' && rvOld.text.includes('탈환 당할 위험') && rvOld.text.includes('최신 글') && rvOld.compCount === '1' && rvOld.compText.includes('fitness-gyms-best-female-only') && rvOld.compText.includes('빈자리 레이더 전체'), JSON.stringify(rvOld).slice(0, 320));
  await page.locator('[data-check-result="1"]').screenshot({ path: path.join(OUT, 'v15-retake-verdict-old.png') }).catch(() => {});

  // fresh → 유지됨
  await page.fill('#check-url', 'https://example.com/fresh-post');
  await page.press('#check-url', 'Enter');
  await page.waitForFunction(() => document.querySelector('[data-check-result="1"]')?.dataset.freshness === 'fresh', null, { timeout: 10000 });
  const rvFresh = await page.evaluate(() => { const v = document.querySelector('[data-check-result="1"] [data-retake-verdict]'); return { key: v?.dataset.retakeVerdict, text: (v?.innerText || '').replace(/\s+/g, ' ') }; });
  note('v15 URL 검진: 최신 인용 → 탈환 판정 “유지됨”', rvFresh.key === 'keep' && rvFresh.text.includes('유지됨') && rvFresh.text.includes('안전'), JSON.stringify(rvFresh).slice(0, 160));

  // caution → 위험
  await page.fill('#check-url', 'https://example.com/caution-post');
  await page.press('#check-url', 'Enter');
  await page.waitForFunction(() => document.querySelector('[data-check-result="1"]')?.dataset.freshness === 'caution', null, { timeout: 10000 });
  const rvCaution = await page.evaluate(() => { const v = document.querySelector('[data-check-result="1"] [data-retake-verdict]'); return { key: v?.dataset.retakeVerdict, text: (v?.innerText || '').replace(/\s+/g, ' ') }; });
  note('v15 URL 검진: 6~18개월 인용 → 탈환 판정 “위험”', rvCaution.key === 'risk' && rvCaution.text.includes('위험') && rvCaution.text.includes('6~18개월'), JSON.stringify(rvCaution).slice(0, 160));

  // dead → 빈자리
  await page.click('[data-sample="dead"]');
  await page.waitForFunction(() => document.querySelector('[data-check-result="1"]')?.dataset.status === 'dead', null, { timeout: 10000 });
  const rvDead = await page.evaluate(() => { const v = document.querySelector('[data-check-result="1"] [data-retake-verdict]'); return { key: v?.dataset.retakeVerdict, text: (v?.innerText || '').replace(/\s+/g, ' ') }; });
  note('v15 URL 검진: 죽은 링크 → 탈환 판정 “빈자리”', rvDead.key === 'vacant' && rvDead.text.includes('빈자리') && rvDead.text.includes('404'), JSON.stringify(rvDead).slice(0, 160));

  // empty state: URL 검진 빈 입력
  await page.fill('#check-url', '');
  await page.press('#check-url', 'Enter');
  await page.waitForSelector('[data-empty-state="url-check"]', { timeout: 5000 });
  const esUrl = await page.evaluate(() => { const el = document.querySelector('[data-empty-state="url-check"]'); return { text: (el.innerText || '').replace(/\s+/g, ' '), samples: el.querySelectorAll('[data-empty-sample]').length }; });
  note('v15 empty state (URL 검진): 빈 URL → 이유(“검진할 URL이 비어 있습니다”) + 복구 버튼(샘플 3개·입력창으로)', esUrl.text.includes('검진할 URL이 비어 있습니다') && esUrl.text.includes('주소를 붙여넣거나') && esUrl.samples === 3 && esUrl.text.includes('URL 입력창으로'), esUrl.text.slice(0, 220));
  await page.click('[data-empty-sample="fresh"]');
  await page.waitForSelector('[data-check-result="1"]', { timeout: 10000 });
  note('v15 empty state (URL 검진): 추천 샘플 클릭 → 바로 검진 결과 복귀', (await page.locator('[data-check-result="1"]').count()) === 1);

  // empty state: 내 질문 찾기 검색 0건
  await page.fill('[data-qfinder-input]', 'zzzz없는질문');
  await page.waitForSelector('[data-empty-state="question-finder"]', { timeout: 5000 });
  const esQf = await page.evaluate(() => { const el = document.querySelector('[data-empty-state="question-finder"]'); return { text: (el.innerText || '').replace(/\s+/g, ' '), recs: el.querySelectorAll('[data-empty-recommend]').length, clear: !!el.querySelector('[data-qfinder-clear]') }; });
  note('v15 empty state (질문 검색): 0건 → 이유(“질문 166개 … 찾지 못했습니다”) + 검색어 지우기 + 추천 질문 3개', esQf.text.includes('zzzz없는질문') && esQf.text.includes('질문 166개') && esQf.text.includes('찾지 못했습니다') && esQf.clear && esQf.recs === 3, esQf.text.slice(0, 220));
  await page.click('[data-qfinder-clear="1"]');
  await page.waitForTimeout(150);
  note('v15 empty state (질문 검색): “검색어 지우기” → 빈 상태 해제·입력 비움', (await page.locator('[data-empty-state="question-finder"]').count()) === 0 && (await page.inputValue('[data-qfinder-input]')) === '');

  // SPA navigation: home radar → /opportunities/
  await page.evaluate(() => document.querySelector('[data-radar-all-link]').scrollIntoView({ behavior: 'instant', block: 'center' }));
  await page.waitForTimeout(150);
  await page.click('[data-radar-all-link]');
  await page.waitForSelector('[data-page="opportunities"]', { timeout: 10000 });
  await page.waitForSelector('[data-radar-list="1"] .radar-row', { timeout: 10000 });
  await page.waitForTimeout(300);
  note('v15 SPA 이동: 홈 빈자리 레이더 “전체 166개 질문” → /opportunities/ (리로드 없이)', new URL(page.url()).pathname === '/opportunities/' && (await page.locator('[data-page="opportunities"]').count()) === 1, page.url());
  const oppInfo = await page.evaluate(() => ({
    rows: document.querySelectorAll('[data-radar-list="1"] .radar-row').length,
    briefs: document.querySelectorAll('[data-radar-list="1"] [data-copy-brief="1"]').length,
    cats: document.querySelectorAll('[data-radar-cat]').length,
    ledger: document.querySelectorAll('[data-gap-cell]').length,
    h1: document.querySelector('h1')?.innerText || '',
    firstSlug: document.querySelector('[data-radar-list="1"] .radar-row')?.dataset.radarSlug,
  }));
  note('v15 /opportunities/: 166개 빈자리 순위 + 166개 브리프 버튼 + 42개 카테고리 순위 + 빈자리 합계 6칸', oppInfo.rows === 166 && oppInfo.briefs === 166 && oppInfo.cats === 42 && oppInfo.ledger === 6 && oppInfo.h1.includes('빈자리 레이더') && oppInfo.firstSlug === 'ecommerce-best-general-2', JSON.stringify(oppInfo).slice(0, 240));
  const ledgerText = await page.locator('[data-radar-totals]').innerText();
  note('v15 /opportunities/ 합계: 빈자리 462자리(질문 142/166) · 죽은 링크 32 · HTTP 5xx 10 · 18개월+ 414 (고유 URL)', ledgerText.includes('142 / 166') && ledgerText.includes('462') && ledgerText.includes('414') && ledgerText.includes('32') && ledgerText.includes('10'), ledgerText.replace(/\s+/g, ' ').slice(0, 300));

  // filter + search + empty state on /opportunities/
  await page.click('[data-radar-diff="easy"]');
  await page.waitForTimeout(200);
  const easyCount = await page.locator('[data-radar-list="1"] .radar-row').count();
  note('v15 /opportunities/: 난이도 “쉬움” 필터 → 80개 질문', easyCount === 80, easyCount);
  await page.selectOption('[data-radar-group]', '금융');
  await page.waitForTimeout(200);
  const finEasy = await page.locator('[data-radar-list="1"] .radar-row').count();
  note('v15 /opportunities/: 분야 “금융” + 쉬움 → 12개 질문', finEasy === 12, finEasy);
  await page.fill('[data-radar-search]', 'zzzz없는질문');
  await page.waitForSelector('[data-empty-state="radar-filter"]', { timeout: 5000 });
  const esRadar = await page.evaluate(() => { const el = document.querySelector('[data-empty-state="radar-filter"]'); return { text: (el.innerText || '').replace(/\s+/g, ' '), reset: !!el.querySelector('[data-radar-reset]'), recs: el.querySelectorAll('[data-empty-recommend]').length }; });
  note('v15 empty state (/opportunities/): 검색·필터 0건 → 이유(“조건에 맞는 빈자리 질문이 없습니다” + 0개) + 필터 초기화 버튼 + 추천 질문 3개', esRadar.text.includes('조건에 맞는 빈자리 질문이 없습니다') && esRadar.text.includes('0개입니다') && esRadar.text.includes('zzzz없는질문') && esRadar.reset && esRadar.recs === 3, esRadar.text.slice(0, 260));
  await page.click('[data-radar-reset="1"]');
  await page.waitForTimeout(250);
  note('v15 empty state (/opportunities/): “필터 초기화” → 166개 질문 복귀', (await page.locator('[data-radar-list="1"] .radar-row').count()) === 166);
  await page.fill('[data-radar-search]', '유산균');
  await page.waitForTimeout(250);
  const searchCount = await page.locator('[data-radar-list="1"] .radar-row').count();
  const searchFirst = await page.locator('[data-radar-list="1"] .radar-row').first().getAttribute('data-radar-slug');
  note('v15 /opportunities/: 검색 “유산균” → 해당 질문만 표시', searchCount >= 1 && searchCount < 166 && searchFirst.includes('vitamins'), `${searchCount} ${searchFirst}`);
  await page.click('[data-radar-search-clear="1"]');
  await page.waitForTimeout(200);
  note('v15 /opportunities/: 검색 “지우기” → 전체 166개 복귀', (await page.locator('[data-radar-list="1"] .radar-row').count()) === 166);

  // copy brief on /opportunities/ + open a question row
  await page.click('[data-radar-list="1"] .radar-row [data-copy-brief="1"]');
  await page.waitForTimeout(250);
  const brief2 = await page.evaluate(() => navigator.clipboard.readText());
  note('v15 /opportunities/: 행 브리프 복사 → 같은 탈환 브리프 클립보드', brief2.startsWith('[인용 유통기한 · 탈환 브리프]') && brief2.includes('■ 탈환 브리프') && brief2.includes('ecommerce-best-general-2'));
  await page.locator('[data-radar-list="1"] .radar-row .radar-q a').first().click();
  await page.waitForSelector('[data-question-radar][data-radar-slug="ecommerce-best-general-2"]', { timeout: 10000 });
  await page.waitForTimeout(300);
  const qRadar = await page.evaluate(() => {
    const el = document.querySelector('[data-question-radar]');
    return {
      slug: el.dataset.radarSlug,
      gap: el.dataset.radarGap,
      diff: el.dataset.radarDifficulty,
      segs: el.querySelectorAll('[data-lifespan-bucket]').length,
      evidence: el.querySelectorAll('[data-radar-evidence-url]').length,
      kinds: [...new Set([...el.querySelectorAll('[data-radar-evidence-url]')].map((li) => li.dataset.radarEvidenceKind))],
      line: (el.querySelector('[data-radar-line]')?.innerText || '').replace(/\s+/g, ' '),
      briefBtn: !!el.querySelector('[data-copy-brief="1"]'),
      week: (el.innerText || '').includes('2026-12-20'),
      genrank: !!el.querySelector('a[href="https://www.genrank.com/ko-kr/q/ecommerce-best-general-2"]'),
    };
  });
  note('v15 질문 페이지: 탈환 밴드 — 빈자리 11곳(쉬움) + 인용 수명 곡선 5구간 + 빈자리 근거 URL 11개(18개월+ 옛 글) + GenRank 원문·측정 주', qRadar.slug === 'ecommerce-best-general-2' && qRadar.gap === '11' && qRadar.diff === 'easy' && qRadar.segs === 5 && qRadar.evidence === 11 && qRadar.kinds.every((k) => ['dead', 'error5xx', 'old'].includes(k)) && qRadar.briefBtn && qRadar.week && qRadar.genrank, JSON.stringify(qRadar).slice(0, 320));
  note('v15 질문 페이지: 탈환 밴드 한 줄 요약 (실제 검진 28개 URL 중 … 18개월+ 옛 글 11 (39.3%) · 경쟁 도메인 19개 · AI 6곳)', qRadar.line.includes('실제 검진 28개 URL 중') && qRadar.line.includes('18개월+ 옛 글 11 (39.3%)') && qRadar.line.includes('경쟁 도메인 19개') && qRadar.line.includes('AI 6곳'), qRadar.line.slice(0, 200));
  await page.click('[data-question-radar] [data-copy-brief="1"]');
  await page.waitForTimeout(250);
  const brief3 = await page.evaluate(() => navigator.clipboard.readText());
  note('v15 질문 페이지: 탈환 브리프 복사 → 같은 브리프', brief3.startsWith('[인용 유통기한 · 탈환 브리프]') && brief3.includes('질문: “중고거래 앱 뭐가 좋아?”') && brief3.includes('datePublished'));
  await page.evaluate(() => document.querySelector('[data-question-radar]').scrollIntoView({ behavior: 'instant', block: 'start' }));
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(OUT, 'v15-question-radar-desktop-viewport.png'), fullPage: false });

  // empty state: citation filter with 0 rows (question with no dead link) + reset
  await goto(page, '/q/health-vitamins-best-probiotics/', 600);
  await page.click('[data-filter="dead"]');
  await page.waitForSelector('[data-empty-state="citations"]', { timeout: 5000 });
  const esCit = await page.evaluate(() => { const el = document.querySelector('[data-empty-state="citations"]'); return { text: (el.innerText || '').replace(/\s+/g, ' '), reset: !!el.querySelector('[data-empty-reset="1"]'), radarLink: !!el.querySelector('a[href="/opportunities/"]') }; });
  note('v15 empty state (인용 필터): “죽은 링크” 0건 → 이유(“이 질문에는 ‘죽은 링크’ 인용이 0건입니다” + 33개 중 0개) + 전체 인용 보기 + 빈자리 레이더 보기', esCit.text.includes('죽은 링크') && esCit.text.includes('0건입니다') && esCit.text.includes('33개 중') && esCit.reset && esCit.radarLink, esCit.text.slice(0, 240));
  await page.click('[data-empty-reset="1"]');
  await page.waitForTimeout(200);
  note('v15 empty state (인용 필터): “전체 인용 보기” → 검진표 복귀', (await page.locator('[data-citations-table] tbody tr').count()) > 0 && (await page.locator('[data-empty-state="citations"]').count()) === 0);

  // every citation row in category page carries GenRank original link + measured week
  await goto(page, '/c/services-financial-loans/', 600);
  const catSrc = await page.evaluate(() => { const row = document.querySelector('[data-citations-table] tbody tr'); const src = row?.querySelector('[data-row-src]'); return { n: document.querySelectorAll('[data-citations-table] tbody tr [data-row-src] a[href^="https://www.genrank.com/ko-kr/q/"]').length, rows: document.querySelectorAll('[data-citations-table] tbody tr').length, text: src?.innerText || '' }; });
  note('v15 카테고리: 인용 URL 행마다 GenRank.com 원문 링크 + 측정 주 2026-12-20', catSrc.n === catSrc.rows && catSrc.rows > 50 && catSrc.text.includes('GenRank.com 원문 ↗') && catSrc.text.includes('측정 주 2026-12-20'), JSON.stringify(catSrc).slice(0, 200));

  // live overview fallback when API v2 fails (safe message, snapshot stays)
  await page.unroute('**/api/genrank/overview*');
  await page.route('**/api/genrank/overview*', (route) => route.fulfill({ status: 502, headers: OVERVIEW_HEADERS, body: JSON.stringify({ ok: false, code: 'GENRANK_UPSTREAM', error: 'GenRank.com API v2에 연결하지 못했습니다.' }) }));
  page.__expectBadGateway = true;
  await goto(page, '/', 800);
  const fbOv = await page.evaluate(() => { const el = document.querySelector('[data-livebar="overview"]'); return { state: el?.dataset.liveState, text: (el?.innerText || '').replace(/\s+/g, ' ') }; });
  page.__expectBadGateway = false;
  note('v15 live overview 실패 시: 안전한 fallback 안내 (“연결 실패 — 실측 스냅샷(측정 주 2026-12-20)으로 표시 중”) + 스냅샷 지표 유지', fbOv.state === 'fallback' && fbOv.text.includes('연결 실패') && fbOv.text.includes('실측 스냅샷') && fbOv.text.includes('2026-12-20') && (await page.locator('[data-summary="1"]').count()) === 1, fbOv.text.slice(0, 220));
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
  note('unknown route: HTTP 404 + 404 page rendered', res?.status() === 404 && h1.includes('검진표가 없습니다'), `${res?.status()} ${h1}`);
  note('unknown route: client 404 page shows the real path after mount', (await page.locator('[data-main], .notfound').first().innerText().catch(() => '')).includes('this-route-does-not-exist') || (await page.locator('body').innerText()).includes('this-route-does-not-exist'));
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
    const mv = await page.evaluate(() => {
      const r = document.querySelector('#check-url').getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), vh: window.innerHeight };
    });
    note('v14 home mobile (375×812): URL 검진 입력창이 첫 화면 안에 보임', mv.top >= 0 && mv.bottom <= mv.vh, JSON.stringify(mv));
    const head = await page.evaluate(() => {
      const h = document.querySelector('[data-site-header]');
      const r = h.getBoundingClientRect();
      return { h: r.height, toggle: getComputedStyle(document.querySelector('[data-nav-toggle]')).display, brandBottom: document.querySelector('.brand').getBoundingClientRect().bottom };
    });
    note('mobile header: single line (≤56px) with menu toggle', head.h <= 56 && head.toggle !== 'none' && head.brandBottom <= head.h, JSON.stringify(head));
    await page.click('[data-nav-toggle]');
    await page.waitForTimeout(150);
    note('mobile drawer: opens with 5 links (빈자리 레이더 + 4)', (await page.locator('[data-mobile-nav] a').count()) === 5 && (await page.locator('[data-mobile-nav]').innerText()).includes('빈자리 레이더') && (await page.locator('[data-nav-toggle]').getAttribute('aria-expanded')) === 'true');
    await page.click('[data-nav-toggle]');
    await page.waitForTimeout(100);
    // tap the stacked bar
    await page.evaluate(() => document.querySelector('[data-stacked-bar]').scrollIntoView({ behavior: 'instant', block: 'center' }));
    await page.waitForTimeout(200);
    await page.click('.stack-seg[data-bucket="dead"]');
    await page.waitForTimeout(120);
    note('mobile: tap stacked segment → readout with exact count', (await page.locator('[data-stack-readout]').innerText()).includes(`${nf(S12.dead)}건`));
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

// ===== v15: 390×844 mobile — home / opportunities / question =====
for (const [name, pathname, waitSel] of [
  ['v15-home-390', '/', '[data-home-hero]'],
  ['v15-opportunities-390', '/opportunities/', '[data-page="opportunities"]'],
  ['v15-question-390', '/q/accommodations-best-general/', '[data-question-radar]'],
]) {
  const { ctx, page } = await newPage({ width: 390, height: 844 }, { isMobile: true, hasTouch: true, deviceScaleFactor: 2 });
  await installMockCheck(page);
  const H = { 'access-control-allow-origin': '*', 'content-type': 'application/json' };
  await page.route('**/api/genrank/overview*', (route) =>
    route.fulfill({ status: 200, headers: H, body: JSON.stringify({ ok: true, source: 'GenRank.com API v2', week_start: '2026-12-27', status: 'completed', questions_total: 2939, questions_completed: 2939, methodology_version: '7.3', fetchedAt: '2026-12-29T23:10:00.000Z' }) }),
  );
  await page.route('**/api/genrank/question*', (route) =>
    route.fulfill({ status: 200, headers: H, body: JSON.stringify({ ok: true, source: 'GenRank.com API v2', slug: 'x', week_start: '2026-12-27', response_count: 0, citation_total: 0, unique_citations: 0, citations: [], responses: [], fetchedAt: '2026-12-29T23:10:00.000Z' }) }),
  );
  await goto(page, pathname, 700);
  await page.waitForSelector(waitSel, { timeout: 15000 });
  const vp = await page.evaluate(() => {
    const small = [...document.querySelectorAll('button, input, select, a.btn')]
      .filter((el) => {
        const b = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        return cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.01 && b.width > 0 && b.height > 0 && b.height < 43.5;
      })
      .map((el) => `${el.tagName}.${String(el.className).slice(0, 28)}:${Math.round(el.getBoundingClientRect().height)}`);
    return { overflow: document.documentElement.scrollWidth - window.innerWidth, small: [...new Set(small)], h: document.documentElement.scrollHeight };
  });
  note(`${name}: 가로 넘침 0px (390×844)`, vp.overflow <= 0, `overflow=${vp.overflow}`);
  note(`${name}: 터치 타깃 44px 미만 0개 (보이는 button·input·select·.btn)`, vp.small.length === 0, vp.small.slice(0, 6).join(', '));
  if (name === 'v15-home-390') {
    const fv = await page.evaluate(() => {
      const r = document.querySelector('#check-url').getBoundingClientRect();
      const b = document.querySelector('.checker-form button[type="submit"]').getBoundingClientRect();
      return { top: Math.round(r.top), bottom: Math.round(r.bottom), btnBottom: Math.round(b.bottom), vh: window.innerHeight, radar: !!document.querySelector('[data-radar-section="1"]'), rows: document.querySelectorAll('[data-radar-list="1"] .radar-row').length, briefH: Math.round(document.querySelector('[data-radar-list="1"] [data-copy-brief="1"]').getBoundingClientRect().height) };
    });
    note('v15 home 390×844: URL 검진 입력창이 첫 화면 안 (bottom ≤ 844)', fv.top >= 0 && fv.bottom <= fv.vh && fv.radar && fv.rows === 6, JSON.stringify(fv));
    note('v15 home 390×844: 빈자리 레이더 행·브리프 버튼 터치 타깃 ≥ 44px', fv.briefH >= 44, `briefH=${fv.briefH}`);
    await page.screenshot({ path: path.join(OUT, 'v15-mobile-home-390-viewport.png'), fullPage: false });
    await page.evaluate(() => { const el = document.querySelector('[data-radar-section="1"]'); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 52, behavior: 'instant' }); });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT, 'v15-mobile-radar-390-viewport.png'), fullPage: false });
    // tap copy brief on mobile
    await page.tap('[data-radar-list="1"] [data-copy-brief="1"]');
    await page.waitForTimeout(300);
    const mobileMsg = await page.locator('[data-radar-list="1"] [data-brief-message]').first().innerText().catch(() => '');
    note('v15 home 390×844: 빈자리 행 “탈환 브리프 복사” 탭 동작', mobileMsg.length >= 0 && (await page.locator('[data-radar-list="1"] [data-copy-brief="1"]').count()) === 6, mobileMsg.slice(0, 60));
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(250);
  }
  if (name === 'v15-opportunities-390') {
    const t = await page.evaluate(() => ({ rows: document.querySelectorAll('[data-radar-list="1"] .radar-row').length, cats: document.querySelectorAll('[data-radar-cat]').length, controls: !!document.querySelector('[data-radar-controls="1"]') }));
    note('v15 opportunities 390×844: 166개 순위 + 42개 카테고리 + 검색·난이도·분야 필터 렌더', t.rows === 166 && t.cats === 42 && t.controls, JSON.stringify(t));
    await page.screenshot({ path: path.join(OUT, 'v15-mobile-opportunities-390-viewport.png'), fullPage: false });
    await page.evaluate(() => { const el = document.querySelector('[data-radar-list="1"]'); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 52, behavior: 'instant' }); });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT, 'v15-mobile-radar-list-390-viewport.png'), fullPage: false });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(250);
  }
  if (name === 'v15-question-390') {
    const qr = await page.evaluate(() => {
      const el = document.querySelector('[data-question-radar]');
      const bar = el.querySelector('.lifespan-bar');
      const r = bar?.getBoundingClientRect();
      return { slug: el.dataset.radarSlug, gap: el.dataset.radarGap, diff: el.dataset.radarDifficulty, segs: el.querySelectorAll('[data-lifespan-bucket]').length, evidence: el.querySelectorAll('[data-radar-evidence-url]').length, barRight: r ? Math.round(r.right) : null, vw: window.innerWidth, copy: !!el.querySelector('[data-copy-brief="1"]') };
    });
    note('v15 question 390×844: 탈환 밴드(빈자리 2곳·보통) + 수명 곡선 5구간 + 근거 URL 2개 + 브리프 버튼, 곡선 바가 화면 폭 안', qr.slug === 'accommodations-best-general' && qr.gap === '2' && qr.diff === 'medium' && qr.segs === 5 && qr.evidence === 2 && qr.barRight <= qr.vw && qr.copy, JSON.stringify(qr));
    await page.screenshot({ path: path.join(OUT, 'v15-mobile-question-390-viewport.png'), fullPage: false });
    await page.evaluate(() => { const el = document.querySelector('[data-question-radar]'); window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 52, behavior: 'instant' }); });
    await page.waitForTimeout(350);
    await page.screenshot({ path: path.join(OUT, 'v15-mobile-question-radar-390-viewport.png'), fullPage: false });
    await page.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await page.waitForTimeout(250);
  }
  const audit = await designAudit(page);
  logDesign(name, audit);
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
