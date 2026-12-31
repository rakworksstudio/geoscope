#!/usr/bin/env node
// GeoScope v16 — post-build validation (no external dependencies).
// 1) bundle & CSS markers / banned AI-design tokens   2) 285 prerendered routes + per-page meta
// 3) sitemap / robots / 404 / no catch-all             4) JSON-LD + '출처: GenRank.com' on every page
// 5) snapshot / discoveries / brand-index integrity    6) secret scan
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSearchIndex } from './build_v17_search_index.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'public/data');
const errors = [];
const ok = [];
const read = (p) => fs.readFileSync(p, 'utf8');
const readJson = (p) => JSON.parse(read(p));
const listFiles = (dir, out = []) => {
  for (const name of fs.readdirSync(dir)) {
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) listFiles(p, out);
    else out.push(p);
  }
  return out;
};
const group = (name, fn) => {
  const before = errors.length;
  fn();
  if (errors.length === before) ok.push(name);
};

if (!fs.existsSync(DIST)) {
  console.error('dist/ not found — run `npm run build` first.');
  process.exit(1);
}

const summary = readJson(path.join(DATA, 'audit/summary.json'));
const qIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
const cIndex = readJson(path.join(DATA, 'audit/categories-index.json'));
const opp = readJson(path.join(DATA, 'audit/opportunities.json'));
const discoveries = readJson(path.join(DATA, 'audit/discoveries.json'));
const brandIndex = readJson(path.join(DATA, 'audit/brand-index.json'));
const expected = 5 + brandIndex.brands.length + cIndex.categories.length + qIndex.questions.length; // home + 4 directories + brands + categories + questions

group('bundle markers', () => {
  const indexHtml = read(path.join(DIST, 'index.html'));
  if (!/src="\/assets\//.test(indexHtml)) errors.push('dist/index.html does not reference root /assets/ bundle');
  if (!/lang="ko"/.test(indexHtml)) errors.push('index.html lang is not ko');
  const jsFile = fs.readdirSync(path.join(DIST, 'assets')).find((f) => /^index-.*\.js$/.test(f));
  const cssFile = fs.readdirSync(path.join(DIST, 'assets')).find((f) => /^index-.*\.css$/.test(f));
  if (!jsFile || !cssFile) {
    errors.push('dist/assets missing js or css bundle');
    return;
  }
  const js = read(path.join(DIST, 'assets', jsFile));
  const css = read(path.join(DIST, 'assets', cssFile));
  ok.push(`bundle: ${jsFile} (${(js.length / 1024).toFixed(1)} kB), ${cssFile} (${(css.length / 1024).toFixed(1)} kB)`);
  for (const needle of [
    '인용 유통기한',
    '교체 랩',
    'CITATION SWAP LAB',
    'llms.txt',
    'JSON-LD',
    '워치리스트',
    '주간 Diff',
    '데이터 발견',
    '빈자리 레이더',
    'GenRank.com API v2',
    '출처: GenRank.com',
    '/api/check-url',
    '/api/genrank/question',
    '/api/genrank/overview',
    'geoscope-genrank-proxy.henemi-remote.workers.dev',
    'genrank.com/ko-kr/q/',
    'data-swap',
    'data-swap-run',
    'data-patchkit',
    'data-watch',
    'data-watch-snapshot',
    'data-discoveries',
    'data-live-overview',
    'data-question-live',
    '월요일 보고용 요약',
    '탈환 브리프 복사',
    '인용 수명 곡선',
    '측정 주',
    '실제 HTTP',
    '조건에 맞는 빈자리 질문 0개',
    '다시 시도',
    // v17
    'data-receipt',
    'data-head-inspector',
    'data-palette',
    'data-error-boundary',
    'data-error-reset',
    '인용 유통기한 영수증',
    '날짜 미상 · 판정 보류',
    'JSON-LD 유일 근거',
    'HTTP 응답 헤더',
    '명령 팔레트',
    'sigchip',
    'headraw',
    // v18
    'data-static-comparison',
    'data-demo-table',
    'data-demo-patch',
    'data-hero-cta',
    '내 URL 비교하기',
    '미리 계산된 GenRank.com 비교 결과',
    'data-evidence-genrank',
    'data-radar-genrank',
  ]) {
    if (!js.includes(needle)) errors.push(`bundle missing expected string: ${needle}`);
  }
  for (const banned of ['35.6%', '3건 중 1건은 지금 열리지 않거나 낡았습니다', 'GENRANK_API_KEY']) {
    if (js.includes(banned)) errors.push(`bundle contains banned string: ${banned}`);
  }
  if (/grk_(?!fake)[A-Za-z0-9_-]{8,}|cfut_[A-Za-z0-9_-]{8,}/.test(js)) errors.push('bundle contains a key-shaped secret');
  for (const banned of ['linear-gradient', 'radial-gradient', 'conic-gradient']) {
    if (css.includes(banned)) errors.push(`CSS contains banned gradient: ${banned}`);
  }
  if (css.includes('backdrop-filter')) errors.push('CSS contains glassmorphism backdrop-filter');
  for (const needle of ['.swap', '.disc-grid', '.watch-list', '.radar-row', '.cmp', '.ledger', '.patch-tabs', '.verdict', '@media (max-width: 760px)', '--red: #d9411e', 'tabular-nums', '.palette', '.receipt-card', '.headraw', '.sigchip', '.cell-chips', '@media (max-width: 480px)', '.proof', '.hero-v18', '.proof-diff', '.proof-verdict', '.proof-urls']) {
    if (!css.includes(needle)) errors.push(`CSS missing expected token: ${needle}`);
  }
});

// ---------- prerendered HTML routes + per-page meta ----------
const htmlFiles = listFiles(DIST).filter((f) => f.endsWith('.html'));
const routeHtml = htmlFiles.filter((f) => path.basename(f) !== '404.html');
const metaOf = (html) => ({
  title: (/<title>([\s\S]*?)<\/title>/.exec(html) || [])[1] || '',
  desc: (/<meta name="description" content="([^"]*)"/.exec(html) || [])[1] || '',
  canonical: (/<link rel="canonical" href="([^"]*)"/.exec(html) || [])[1] || '',
  ogImage: (/<meta property="og:image" content="([^"]*)"/.exec(html) || [])[1] || '',
  ogTitle: (/<meta property="og:title" content="([^"]*)"/.exec(html) || [])[1] || '',
  ld: /<script type="application\/ld\+json">/.test(html),
  initial: /id="__INITIAL_DATA__"/.test(html),
});

group(`prerendered routes = ${expected}`, () => {
  if (routeHtml.length !== expected) errors.push(`route html count ${routeHtml.length} != ${expected}`);
  if (!fs.existsSync(path.join(DIST, '404.html'))) errors.push('404.html missing');
  for (const p of ['index.html', 'opportunities/index.html', 'brands/index.html', 'categories/index.html', 'questions/index.html']) {
    if (!fs.existsSync(path.join(DIST, p))) errors.push(`missing route file: ${p}`);
  }
});

group('per-page <title> / description / canonical / og:image are unique and non-empty', () => {
  const seen = { title: new Map(), desc: new Map(), canonical: new Map(), ogImage: new Map() };
  for (const f of routeHtml) {
    const html = read(f);
    const m = metaOf(html);
    const rel = path.relative(DIST, f);
    if (!m.title || m.title.length < 8) errors.push(`${rel}: empty/short title`);
    if (!m.desc || m.desc.length < 30) errors.push(`${rel}: empty/short meta description`);
    if (!m.canonical.startsWith('https://geoscope-21z.pages.dev/')) errors.push(`${rel}: canonical missing`);
    if (!m.ogImage.startsWith('https://geoscope-21z.pages.dev/og/')) errors.push(`${rel}: og:image missing`);
    if (!m.ogTitle) errors.push(`${rel}: og:title missing`);
    if (!m.ld) errors.push(`${rel}: JSON-LD missing`);
    if (!m.initial) errors.push(`${rel}: __INITIAL_DATA__ missing`);
    if (!html.includes('출처: GenRank.com')) errors.push(`${rel}: missing '출처: GenRank.com'`);
    if (!/<h1[\s>]/.test(html)) errors.push(`${rel}: missing <h1>`);
    for (const k of ['title', 'desc', 'canonical', 'ogImage']) {
      if (seen[k].has(m[k])) errors.push(`${rel}: duplicate ${k} also used by ${seen[k].get(m[k])}`);
      else seen[k].set(m[k], rel);
    }
    const ogName = m.ogImage.split('/og/')[1];
    if (ogName && !fs.existsSync(path.join(DIST, 'og', ogName))) errors.push(`${rel}: og:image file missing in dist/og: ${ogName}`);
    const ldMatch = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(html);
    if (ldMatch) {
      try {
        const parsed = JSON.parse(ldMatch[1]);
        if (!parsed['@graph'] || !parsed['@graph'].some((n) => n['@type'] === 'WebSite')) errors.push(`${rel}: JSON-LD graph incomplete`);
      } catch {
        errors.push(`${rel}: JSON-LD is not valid JSON`);
      }
    }
  }
});

group('sitemap.xml / robots.txt / _redirects', () => {
  const sm = read(path.join(DIST, 'sitemap.xml'));
  const locs = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  if (locs.length !== expected) errors.push(`sitemap URL count ${locs.length} != ${expected}`);
  const canon = new Set(routeHtml.map((f) => metaOf(read(f)).canonical.replace('https://geoscope-21z.pages.dev', '')));
  for (const loc of locs) {
    if (!canon.has(loc.replace('https://geoscope-21z.pages.dev', ''))) errors.push(`sitemap URL without page: ${loc}`);
  }
  if (!/Allow: \//.test(read(path.join(DIST, 'robots.txt')))) errors.push('robots.txt does not allow /');
  if (/\/\*\s+\/index\.html/.test(read(path.join(DIST, '_redirects')))) errors.push('_redirects contains an SPA catch-all');
});

group('route families exist (brand / category / question)', () => {
  for (const b of brandIndex.brands) if (!fs.existsSync(path.join(DIST, 'b', b.domain, 'index.html'))) errors.push(`brand page missing: ${b.domain}`);
  for (const c of cIndex.categories) if (!fs.existsSync(path.join(DIST, 'c', c.key, 'index.html'))) errors.push(`category page missing: ${c.key}`);
  for (const q of qIndex.questions) if (!fs.existsSync(path.join(DIST, 'q', q.slug, 'index.html'))) errors.push(`question page missing: ${q.slug}`);
});

group('home page carries the v16/v17 warp room + discoveries + watchlist HTML', () => {
  const html = read(path.join(DIST, 'index.html'));
  for (const s of ['교체 랩', 'CITATION SWAP LAB', '데이터 발견', '워치리스트', '빈자리 레이더', '이 서비스를 여는 사람과 순간', '주간 AI 인용 보고 30분 전', 'data-palette-open="1"']) {
    if (!html.includes(s)) errors.push(`home HTML missing: ${s}`);
  }
});

group('v18 static home HTML renders ONE real pre-computed GenRank.com comparison without JS or click', () => {
  const html = read(path.join(DIST, 'index.html'));
  const ns = html.indexOf('<noscript');
  const head = ns > 0 ? html.slice(0, ns) : html;
  const demo = readJson(path.join(DATA, 'audit/demo-comparison.json'));
  const need = [
    'data-static-comparison="1"',
    'data-demo-verdict=',
    'data-demo-table="1"',
    'data-demo-patch="1"',
    `href="${demo.competitor.url}"`,
    `href="${demo.mine.url}"`,
    'HTTP 200 정상 응답',
    '출처: GenRank.com',
    demo.question.genrankUrl,
    demo.checkedAtKst,
    'data-hero-cta="1"',
    '내 URL 비교하기',
  ];
  for (const s of need) if (!head.includes(s)) errors.push(`home HTML (before <noscript>) missing: ${s}`);
  const sig = [...head.matchAll(/data-demo-signal="([a-z]+)"/g)].map((m) => m[1]);
  if (JSON.stringify(sig) !== JSON.stringify(['freshness', 'http', 'llms', 'jsonld', 'length'])) errors.push(`home static comparison signals: ${sig.join(',')}`);
  if ((head.match(/data-demo-table="1"[\s\S]*?<\/table>/) || [''])[0].split('data-winner=').length !== 6) errors.push('home static comparison must render 5 winner cells');
  const ev = (head.match(/data-evidence-genrank=/g) || []).length;
  const rad = (head.match(/data-radar-genrank=/g) || []).length;
  if (ev < 6) errors.push(`discovery evidence GenRank.com links in static HTML: ${ev} (<6)`);
  if (rad !== 6) errors.push(`radar row GenRank.com links in static HTML: ${rad} (!=6)`);
  if (html.includes('hero-points')) errors.push('hero text wall (hero-points) should be removed in v18');
  if (head.indexOf('출처: GenRank.com') > 9000) errors.push('출처: GenRank.com is not on the first screen');
  if (demo.kit.rows.length !== 5 || demo.checks.comp.httpCode !== 200 || demo.checks.mine.httpCode !== 200) errors.push('demo-comparison.json drifted');
});

group('v17 search index (palette + receipt gap) integrity', () => {
  const idxPath = path.join(DATA, 'audit/search-index.json');
  if (!fs.existsSync(idxPath)) { errors.push('search-index.json missing'); return; }
  const idx = readJson(idxPath);
  const rebuilt = buildSearchIndex({ questionsIndex: qIndex, categoriesIndex: cIndex, opportunities: opp, brandIndex });
  if (JSON.stringify(idx) !== JSON.stringify(rebuilt)) errors.push('search-index.json diverges from the audit files');
  if (idx.questions?.length !== 166 || idx.brands?.length !== 72 || idx.categories?.length !== 42) errors.push('search-index counts drifted');
  if (!fs.existsSync(path.join(DIST, 'data/audit/search-index.json'))) errors.push('dist/data/audit/search-index.json missing');
  const homeHtml = read(path.join(DIST, 'index.html'));
  if (!homeHtml.includes('data-palette-open=\"1\"')) errors.push('home HTML missing the palette trigger button');
  if (!homeHtml.includes('data-tabs-overflow=')) errors.push('home HTML missing tabs overflow cue wrapper');
});

group('snapshot + discoveries + brand index integrity', () => {
  const t = summary.totals;
  if (t.uniqueUrls !== 4513 || t.measured !== 4428 || t.status.dead !== 32 || summary.freshnessOfAlive.old !== 414) errors.push('summary totals drifted from the measured snapshot');
  if (discoveries.discoveries.length !== 3) errors.push('discoveries.json must have 3 items');
  if (discoveries.totals.measured !== t.measured) errors.push('discoveries totals diverge from summary');
  if (brandIndex.brands.length !== 72) errors.push(`brand-index listed ${brandIndex.brands.length} != 72`);
  if (opp.questions.length !== 166 || opp.totals.gapSlots !== 462) errors.push('opportunities totals drifted');
  if (!opp.questions.every((q) => q.difficulty && Array.isArray(q.gapItems))) errors.push('opportunities row missing difficulty/gapItems');
});

group('secret scan (repo sources + dist)', () => {
  const roots = ['src', 'shared', 'worker', 'scripts', 'dist', 'functions'].map((d) => path.join(ROOT, d));
  const files = [...roots.flatMap((d) => (fs.existsSync(d) ? listFiles(d) : [])), path.join(ROOT, 'index.html'), path.join(ROOT, 'README.md')].filter((f) => /\.(js|mjs|jsx|json|html|css|md|toml|txt|xml)$/.test(f) && !f.includes(`${path.sep}dist${path.sep}og${path.sep}`));
  for (const f of files) {
    if (/node_modules|\.ssr-build|\.tools/.test(f)) continue;
    const txt = read(f);
    if (/grk_(?!fake)[A-Za-z0-9_-]{12,}/.test(txt) || /Bearer\s+(?!\$\{)[A-Za-z0-9._-]{24,}/.test(txt)) errors.push(`key-shaped secret in ${path.relative(ROOT, f)}`);
    if (/GENRANK_API_KEY\s*=\s*[A-Za-z0-9_-]{16,}/.test(txt)) errors.push(`GENRANK_API_KEY value in ${path.relative(ROOT, f)}`);
  }
  for (const old of ['dist/data/brands.json', 'dist/data/index.json', 'dist/data/sources.json', 'dist/data/categories']) {
    if (fs.existsSync(path.join(ROOT, old))) errors.push(`legacy data path present: ${old}`);
  }
});

for (const o of ok) console.log(`✓ ${o}`);
if (errors.length) {
  console.log(`\n✗ ${errors.length} problem(s):`);
  for (const e of errors.slice(0, 60)) console.log(`  - ${e}`);
  process.exit(1);
}
console.log(`\nvalidate_site: ${ok.length} groups passed, 0 problems.`);
