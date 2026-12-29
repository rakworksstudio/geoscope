#!/usr/bin/env node
// GeoScope v11 — post-build validation (no external dependencies).
// Checks SSG pages/meta, snapshot & audit integrity, bundle/copy markers, design tokens, and secret leaks.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'public/data');
const errors = [];
const warnings = [];
const ok = [];

const read = (p) => fs.readFileSync(p, 'utf8');
const exists = (p) => fs.existsSync(p);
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

if (!exists(DIST)) {
  console.error('dist/ not found — run `npm run build` first.');
  process.exit(1);
}

// ---------- 1) build output ----------
const indexHtml = read(path.join(DIST, 'index.html'));
if (!/src="\/assets\//.test(indexHtml)) errors.push('dist/index.html does not reference root /assets/ bundle');
else ok.push('dist/index.html loads root-absolute /assets/ bundle');
if (!/lang="ko"/.test(indexHtml)) errors.push('index.html lang is not ko');
if (/<script[^>]+src="https?:/.test(indexHtml)) warnings.push('index.html loads a remote script');
const assetFiles = fs.readdirSync(path.join(DIST, 'assets'));
const jsFile = assetFiles.find((f) => /^index-.*\.js$/.test(f));
const cssFile = assetFiles.find((f) => /^index-.*\.css$/.test(f));
if (!jsFile || !cssFile) errors.push('dist/assets missing js or css bundle');
else {
  const js = read(path.join(DIST, 'assets', jsFile));
  const css = read(path.join(DIST, 'assets', cssFile));
  ok.push(`bundle: ${jsFile} (${(js.length / 1024).toFixed(1)} kB), ${cssFile} (${(css.length / 1024).toFixed(1)} kB)`);
  if (/sourceMappingURL/.test(js) || /sourceMappingURL/.test(css)) warnings.push('unexpected source map reference');
  for (const needle of [
    '인용 유통기한',
    'AI가 추천 근거로 댄 인용',
    '18개월 넘은 옛 글',
    '유통기한 검진',
    'Markdown 체크리스트 복사',
    'CSV 복사',
    '공유 링크 복사',
    '출처: GenRank.com',
    '검진 제외 (출처 사이트)',
    '확인 대기(봇 확인)',
    '__INITIAL_DATA__',
    'GenRank.com',
    '측정 주',
    '실제 HTTP',
    '내부·사설 IP',
    '/api/check-url',
    'geoscope-genrank-proxy.henemi-remote.workers.dev',
    'genrank.com/ko-kr/c/',
    'genrank.com/ko-kr/q/',
    'data-stacked-bar',
    'data-year-chart',
    'years-svg',
    'svg-seg',
    'stack-readout',
    'url-host',
    'evidence-list',
    'stamp-word',
    'AI 인용 리스크',
    '발견된 날짜 근거 필드',
    '고칠 액션',
    '조치 요약 복사',
    '내 질문 찾기',
    '실시간 HTTP',
    'data-live-question-check',
    'CSV 내보내기',
    'Markdown 내보내기',
    '다시 검진 필요',
    'data-genrank-links',
    'data-genrank-cards',
    'GenRank.com 홈',
    'API v2 문서',
    // v15 — 빈자리 레이더 · 탈환 브리프 · 빈 결과 화면 · 탈환 판정
    '빈자리 레이더',
    '탈환 브리프 복사',
    '인용 수명 곡선',
    '탈환 당할 위험',
    '유지됨',
    'data-retake-verdict',
    'data-empty-state',
    'data-radar-list',
    'data-lifespan',
    'data-live-delta',
    'data-radar-cat-table',
  ]) {
    if (!js.includes(needle)) errors.push(`bundle missing expected string: ${needle}`);
  }
  for (const banned of ['3건 중 1건은 지금 열리지 않거나 낡았습니다', '35.6%', '이번 주 결론', '데이터 출처']) {
    if (js.includes(banned)) errors.push(`bundle still contains removed v11 wording: ${banned}`);
  }
  for (const banned of ['linear-gradient', 'radial-gradient', 'conic-gradient']) {
    if (css.includes(banned)) errors.push(`CSS contains banned gradient: ${banned}`);
  }
  if (css.includes('backdrop-filter')) errors.push('CSS contains glassmorphism backdrop-filter');
  for (const needle of ['.ledger', '.mark-ok', '.filter-tabs', '.citations-table', '.checker-form', '.model-section', '.stack-bar', '.stack-legend', '.year-bar', '.years-svg', '.svg-seg', '.url-host', '.url-rest', '.stamp', '.evidence-list', '.worst-item', '.mini-bar', '.filter-tabs', '.hero-title', '.radar-home', '.radar-row', '.lifespan-bar', '.retake', '.empty-state', '@media (max-width: 760px)']) {
    if (!css.includes(needle)) errors.push(`CSS missing expected class: ${needle}`);
  }
  if (/grk_[A-Za-z0-9_-]{8,}|cfut_[A-Za-z0-9_-]{8,}/.test(js)) errors.push('bundle contains a key-shaped secret');
  if (!/\/api\/check-url/.test(js)) errors.push('bundle does not reference /api/check-url');
}

// ---------- 2) prerendered HTML routes ----------
function rootInner(html) {
  const tag = '<div id="root">';
  const start = html.indexOf(tag);
  const bodyEnd = html.lastIndexOf('</body>');
  const end = html.lastIndexOf('</div>', bodyEnd);
  return start >= 0 && end > start ? html.slice(start + tag.length, end) : '';
}
const metaContent = (html, attr, key) => {
  const re = new RegExp(`<meta[^>]*${attr}="${key}"[^>]*content="([^"]*)"`, 'i');
  return re.exec(html)?.[1] || '';
};
const titleOf = (html) => /<title>([^<]*)<\/title>/.exec(html)?.[1] || '';

const meta = readJson(path.join(DATA, 'meta.json'));
const curated = meta.curated || [];
const homeTitle = titleOf(indexHtml);
const homeRoot = rootInner(indexHtml);
const summary0 = readJson(path.join(DATA, 'audit/summary.json'));
const fa0 = summary0.freshnessOfAlive;
const dated0 = fa0.fresh + fa0.caution + fa0.old;
const oldPct0 = dated0 > 0 ? ((fa0.old / dated0) * 100).toFixed(1) : '0.0';
const nf0 = (n) => Number(n || 0).toLocaleString('ko-KR');
const headlineNeedle = `날짜를 확인한 ${nf0(dated0)}건 중 ${nf0(fa0.old)}건(${oldPct0}%)은 18개월 넘은 옛 글`;
// renderToString inserts <!-- --> between adjacent text nodes — strip comments/tags when checking copy.
const plainHome = homeRoot.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, '');
if (homeRoot.length < 4000) errors.push(`home #root content too small (${homeRoot.length})`);
if (
  !plainHome.includes('AI가 추천 근거로 댄 인용') ||
  !plainHome.includes(headlineNeedle) ||
  !plainHome.includes('4,513') ||
  !plainHome.includes('4,428') ||
  !homeRoot.includes('data-examples="old"') ||
  !homeRoot.includes('data-stacked-bar="1"') ||
  !homeRoot.includes('data-year-chart="1"') ||
  !homeRoot.includes('data-worst="1"') ||
  (homeRoot.match(/data-bucket=/g) || []).length !== 6
) {
  errors.push('home first HTML missing v12 headline / stacked bar / year chart / worst cases / examples');
}
for (const banned of ['3건 중 1건은 지금 열리지 않거나 낡았습니다', '35.6%', '이번 주']) {
  if (plainHome.includes(banned)) errors.push(`home HTML still contains removed wording: ${banned}`);
}
if (!homeRoot.includes('data-excluded-note="1"')) errors.push('home HTML missing excluded-source-site note');
if (!/__INITIAL_DATA__/.test(indexHtml)) errors.push('home HTML missing __INITIAL_DATA__ block');
if (homeRoot.includes('%EB%8C%80%EC%B6%9C')) warnings.push('home HTML shows a percent-encoded Korean URL in markup');
if (!metaContent(indexHtml, 'name', 'description').includes('실제 HTTP')) errors.push('home meta description missing');
if (!indexHtml.includes('rel="canonical" href="https://geoscope-21z.pages.dev/"')) errors.push('home canonical missing');
if (!indexHtml.includes('property="og:image" content="https://geoscope-21z.pages.dev/og/og-default.png"')) errors.push('home og:image missing');
// v14: JSON-LD on home + rendered GenRank.com links inside #root (not only in <noscript>)
if (!indexHtml.includes('application/ld+json')) errors.push('home HTML missing JSON-LD structured data');
else {
  const ld = /<script type="application\/ld\+json">([\s\S]*?)<\/script>/.exec(indexHtml);
  let ldOk = false;
  try {
    const parsed = JSON.parse(ld[1]);
    ldOk = parsed['@context'] === 'https://schema.org' && Array.isArray(parsed['@graph']) && parsed['@graph'].some((n) => n['@type'] === 'WebSite') && parsed['@graph'].some((n) => n['@type'] === 'WebPage');
  } catch {
    ldOk = false;
  }
  if (!ldOk) errors.push('home JSON-LD invalid (WebSite + WebPage graph expected)');
  else ok.push('home JSON-LD: WebSite + WebPage graph (schema.org)');
}
const renderedGrLinks = (homeRoot.match(/<a[^>]+href="https:\/\/www\.genrank\.com/g) || []).length;
const renderedGrLinksInNoscript = (() => {
  const m = /<noscript>([\s\S]*?)<\/noscript>/.exec(indexHtml);
  return m ? (m[1].match(/<a[^>]+href="https:\/\/www\.genrank\.com/g) || []).length : 0;
})();
if (renderedGrLinks < 12) errors.push(`home rendered #root has only ${renderedGrLinks} GenRank.com <a> links (need ≥12; noscript has ${renderedGrLinksInNoscript})`);
else ok.push(`home rendered GenRank.com links: ${renderedGrLinks} <a> inside #root (top strip 5 + question cards 4×2 + footer) — not only noscript`);
ok.push('home: prerendered content + unique head tags');

// ---------- 2b) URL display regression: scheme must carry one '://' only (was https:////) ----------
let urlSchemeSpans = 0;
const badUrlSchemes = [];
for (const file of listFiles(DIST).filter((p) => p.endsWith('.html'))) {
  const html = read(file);
  const rel = path.relative(DIST, file);
  for (const m of html.matchAll(/<span class="url-scheme">([^<]*)<\/span>/g)) {
    urlSchemeSpans += 1;
    if (m[1] !== 'http://' && m[1] !== 'https://') badUrlSchemes.push(`${rel}: ${JSON.stringify(m[1])}`);
  }
  if (/class="url-scheme">https?:\/{3,}/.test(html)) badUrlSchemes.push(`${rel}: triple slash after scheme`);
  if (/class="url-scheme">https?:\/\/[^<]*\/\//.test(html)) badUrlSchemes.push(`${rel}: extra slashes inside scheme span`);
}
if (urlSchemeSpans < 1000) errors.push(`SSG HTML has too few url-scheme spans (${urlSchemeSpans})`);
if (badUrlSchemes.length) errors.push(`URL display scheme has duplicated slashes: ${badUrlSchemes.slice(0, 5).join('; ')}`);
else ok.push(`URL display: ${urlSchemeSpans} url-scheme spans across SSG pages are exactly http:// or https://`);
const newswireUrlMarkup = '<span class="url-scheme">https://</span><span class="url-host">www.newswire.co.kr</span><span class="url-rest">/newsRead.php?no=246361</span>';
if (!homeRoot.includes(newswireUrlMarkup)) errors.push('home HTML: newswire.co.kr URL not rendered as https:// + host + path');
const httpUrlMarkup = '<span class="url-scheme">http://</span><span class="url-host">aipick.ai.kr</span><span class="url-rest">/</span>';
if (!read(path.join(DIST, 'c/software-ai-assistants/index.html')).includes(httpUrlMarkup)) errors.push('category HTML: http:// URL not rendered as http:// + host + path');

const titles = new Map();
function checkPage(file, kind, expectedSlug) {
  const html = read(file);
  const root = rootInner(html);
  const title = titleOf(html);
  const desc = metaContent(html, 'name', 'description');
  const canonical = (/<link rel="canonical" href="([^"]+)"/.exec(html) || [])[1] || '';
  const ogImage = metaContent(html, 'property', 'og:image');
  if (!title || title === homeTitle) errors.push(`${kind}/${expectedSlug}: missing or duplicate home title`);
  if (!desc || desc.length < 40) errors.push(`${kind}/${expectedSlug}: meta description missing/short`);
  if (!canonical.endsWith(kind === 'c' ? `/c/${expectedSlug}/` : `/q/${expectedSlug}/`)) errors.push(`${kind}/${expectedSlug}: canonical wrong (${canonical})`);
  if (!ogImage.startsWith('https://geoscope-21z.pages.dev/og/')) errors.push(`${kind}/${expectedSlug}: og:image missing`);
  if (!html.includes('application/ld+json')) errors.push(`${kind}/${expectedSlug}: JSON-LD structured data missing`);
  if (root.length < (kind === 'c' ? 8000 : 3000)) errors.push(`${kind}/${expectedSlug}: prerender content too small (${root.length})`);
  const ogRel = ogImage.replace('https://geoscope-21z.pages.dev/', '');
  if (!exists(path.join(DIST, ogRel))) errors.push(`${kind}/${expectedSlug}: og image file missing ${ogRel}`);
  if (titles.has(title)) errors.push(`${kind}/${expectedSlug}: duplicate title with ${titles.get(title)}: ${title}`);
  titles.set(title, `${kind}/${expectedSlug}`);
  return { html, root };
}

let catPages = 0;
let qPages = 0;
const seenQuestionSlugs = new Set();
for (const c of curated) {
  const catFile = path.join(DIST, 'c', c.key, 'index.html');
  if (!exists(catFile)) {
    errors.push(`category page missing: /c/${c.key}/`);
    continue;
  }
  catPages += 1;
  const { root } = checkPage(catFile, 'c', c.key);
  if (!root.includes('data-citations-table="1"') || !root.includes('data-citation-url=')) errors.push(`c/${c.key}: citation table missing`);
  if (!root.includes(c.name_ko)) errors.push(`c/${c.key}: category name missing`);
  const qFile = path.join(DATA, 'questions', `${c.key}.json`);
  const qdoc = readJson(qFile);
  for (const q of qdoc.questions || []) {
    if (seenQuestionSlugs.has(q.slug)) continue;
    seenQuestionSlugs.add(q.slug);
    const qHtmlFile = path.join(DIST, 'q', q.slug, 'index.html');
    if (!exists(qHtmlFile)) {
      errors.push(`question page missing: /q/${q.slug}/`);
      continue;
    }
    qPages += 1;
    const { root: qRoot } = checkPage(qHtmlFile, 'q', q.slug);
    if ((qRoot.match(/data-model-id=/g) || []).length !== 6) errors.push(`q/${q.slug}: 6 AI model sections missing`);
    if (!qRoot.includes('data-citations-table="1"')) errors.push(`q/${q.slug}: citation table missing`);
  }
}
if (catPages !== curated.length) errors.push(`category pages ${catPages}/${curated.length}`);
ok.push(`SSG pages: 1 home + 1 opportunities + ${catPages} categories + ${qPages} questions, unique titles & meta & canonical & og:image`);

// ---------- 2c) v15 — /opportunities/ 「빈자리 레이더」 page + per-page meta audit ----------
const oppFile = path.join(DIST, 'opportunities/index.html');
if (!exists(oppFile)) {
  errors.push('opportunities page missing: /opportunities/');
} else {
  const oppHtml = read(oppFile);
  const oppRoot = rootInner(oppHtml);
  const oppTitle = titleOf(oppHtml);
  const oppDesc = metaContent(oppHtml, 'name', 'description');
  const oppCanonical = (/<link rel="canonical" href="([^"]+)"/.exec(oppHtml) || [])[1] || '';
  const oppOg = metaContent(oppHtml, 'property', 'og:image');
  if (!oppTitle.includes('빈자리 레이더') || oppTitle === homeTitle) errors.push('opportunities title missing or equals home title');
  if (!oppDesc.includes('빈자리') || oppDesc.length < 80) errors.push('opportunities meta description missing/short');
  if (oppCanonical !== 'https://geoscope-21z.pages.dev/opportunities/') errors.push(`opportunities canonical wrong (${oppCanonical})`);
  if (oppOg !== 'https://geoscope-21z.pages.dev/og/og-opportunities.png') errors.push(`opportunities og:image wrong (${oppOg})`);
  if (!exists(path.join(DIST, 'og/og-opportunities.png'))) errors.push('og-opportunities.png missing');
  if (!oppHtml.includes('application/ld+json')) errors.push('opportunities JSON-LD missing');
  if (oppRoot.length < 25000) errors.push(`opportunities #root content too small (${oppRoot.length})`);
  const oppRows = (oppRoot.match(/data-radar-slug="[^"]+"/g) || []).length;
  if (oppRows !== 166) errors.push(`opportunities ranked rows ${oppRows} != 166`);
  if ((oppRoot.match(/data-copy-brief="1"/g) || []).length !== 166) errors.push('opportunities rows missing 탈환 브리프 복사 buttons');
  if ((oppRoot.match(/data-radar-cat="[^"]+"/g) || []).length !== 42) errors.push('opportunities category ranking != 42');
  const oppRowSrcs = (oppRoot.match(/data-row-src="1"/g) || []).length;
  if (oppRowSrcs < 166 + 42) errors.push(`opportunities row GenRank source lines too few (${oppRowSrcs})`);
  if (!oppRoot.includes('https://www.genrank.com/ko-kr/q/ecommerce-best-general-2') || !oppRoot.includes('측정 주') || !oppRoot.includes('2026-12-20')) errors.push('opportunities missing GenRank original link + measured week');
  ok.push(`v15 opportunities page: ${oppRows} ranked gap questions + 42 category rows + ${oppRowSrcs} GenRank source lines-with-week, unique head + JSON-LD + og-opportunities.png`);
}

// v15 per-page meta audit: home / opportunities / category / question must each carry unique title, description, og:image, canonical.
{
  const sample = [
    ['home', path.join(DIST, 'index.html')],
    ['opportunities', path.join(DIST, 'opportunities/index.html')],
    ['category', path.join(DIST, 'c/products-health-vitamins/index.html')],
    ['question', path.join(DIST, 'q/health-vitamins-best-probiotics/index.html')],
  ];
  const seen = { title: new Set(), desc: new Set(), og: new Set(), canonical: new Set() };
  let metaBad = 0;
  for (const [kind, file] of sample) {
    if (!exists(file)) {
      errors.push(`v15 meta: missing ${kind} page`);
      metaBad += 1;
      continue;
    }
    const html = read(file);
    const t = titleOf(html);
    const d = metaContent(html, 'name', 'description');
    const og = metaContent(html, 'property', 'og:image');
    const c = (/<link rel="canonical" href="([^"]+)"/.exec(html) || [])[1] || '';
    if (!t || !d || !og || !c) metaBad += 1;
    for (const [key, v] of [['title', t], ['desc', d], ['og', og], ['canonical', c]]) {
      if (seen[key].has(v)) {
        errors.push(`v15 meta: ${kind} ${key} not unique across page types (${v})`);
        metaBad += 1;
      }
      seen[key].add(v);
    }
  }
  if (!metaBad) ok.push('v15 per-page meta: home / opportunities / category / question — 4 unique titles, descriptions, og:image, canonical');
}

// v15: question pages each get their own share card, and rows carry GenRank original links + measured week.
{
  const qHtmlFile = path.join(DIST, 'q/health-vitamins-best-probiotics/index.html');
  const qHtml = read(qHtmlFile);
  const qOg = metaContent(qHtml, 'property', 'og:image');
  if (qOg !== 'https://geoscope-21z.pages.dev/og/q-health-vitamins-best-probiotics.png') errors.push(`question og:image not per-question (${qOg})`);
  if (!exists(path.join(DIST, 'og/q-health-vitamins-best-probiotics.png'))) errors.push('question OG card q-health-vitamins-best-probiotics.png missing');
  const qRoot = rootInner(qHtml);
  if (!qRoot.includes('data-question-radar="1"') || !qRoot.includes('data-lifespan="1"') || !qRoot.includes('data-radar-evidence-list="1"')) errors.push('question page missing rescue radar band / lifespan curve / evidence list');
  const qRowSrc = (qRoot.match(/data-row-src="1"/g) || []).length;
  if (qRowSrc < 10) errors.push(`question page row GenRank source lines too few (${qRowSrc})`);
  if (!qRoot.includes('data-copy-brief="1"')) errors.push('question page missing 탈환 브리프 복사 button');
  ok.push(`v15 question page: rescue radar band + lifespan curve + ${qRowSrc} GenRank link·week row sources + per-question og:image`);
  // home: radar section + checker radar link + empty-state markup in bundle
  if (!homeRoot.includes('data-radar-section="1"') || !homeRoot.includes('data-radar-list="1"')) errors.push('home missing 빈자리 레이더 section');
  if (!homeRoot.includes('data-checker-radar-link="1"')) errors.push('home checker missing radar link line');
  if ((homeRoot.match(/data-row-src="1"/g) || []).length < 20) errors.push('home rows missing GenRank link + measured week');
  ok.push(`v15 home: 빈자리 레이더 section (top 6 + 8 categories) + ${(homeRoot.match(/data-row-src="1"/g) || []).length} GenRank link·week row sources`);
}

const questionsIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
const expectedQuestions = (questionsIndex.questions || []).length;
if (qPages !== expectedQuestions) errors.push(`expected ${expectedQuestions} unique question pages, got ${qPages}`);
const sitemap = read(path.join(DIST, 'sitemap.xml'));
const locCount = (sitemap.match(/<loc>/g) || []).length;
if (locCount !== 2 + catPages + qPages) errors.push(`sitemap has ${locCount} locs, expected ${2 + catPages + qPages}`);
else if (!sitemap.includes('https://geoscope-21z.pages.dev/opportunities/')) errors.push('sitemap missing /opportunities/');
else ok.push(`sitemap.xml: ${locCount} static URLs (home + opportunities + 42 categories + 166 questions)`);
const robots = read(path.join(DIST, 'robots.txt'));
if (!/User-agent: \*/.test(robots) || !/Allow: \//.test(robots) || !/Sitemap: https:\/\/geoscope-21z\.pages\.dev\/sitemap\.xml/.test(robots) || /noindex/i.test(robots)) {
  errors.push('robots.txt invalid or noindex present');
}
if (!exists(path.join(DIST, '_redirects'))) errors.push('dist/_redirects missing');
else if (/\/\*\s+\/index\.html\s+200/.test(read(path.join(DIST, '_redirects')))) errors.push('dist/_redirects still has the SPA catch-all 200 rule');
if (!exists(path.join(DIST, '404.html'))) errors.push('dist/404.html missing');
else if (!read(path.join(DIST, '404.html')).includes('이 주소의 검진표가 없습니다')) errors.push('dist/404.html content missing');
// v12 #9: every built HTML page must carry the exact string `출처: GenRank.com` in its footer.
const allHtmlFiles = listFiles(DIST).filter((p) => p.endsWith('.html'));
const missingSourceFooter = [];
for (const f of allHtmlFiles) {
  if (!read(f).includes('출처: GenRank.com')) missingSourceFooter.push(path.relative(DIST, f));
}
if (missingSourceFooter.length) errors.push(`pages missing "출처: GenRank.com" (${missingSourceFooter.length}): ${missingSourceFooter.slice(0, 5).join(', ')}`);
else ok.push(`source footer: "출처: GenRank.com" present on all ${allHtmlFiles.length} HTML pages (210 routes + 404)`);
// v12 #11: retired data URLs must not exist in dist.
for (const oldData of ['data/brands.json', 'data/index.json', 'data/questions_index.json', 'data/briefing.json', 'data/models.json', 'data/sources.json', 'data/global_index.json', 'data/questions_manifest.json', 'data/categories', 'data/global']) {
  if (exists(path.join(DIST, oldData))) errors.push(`retired data path still in dist: ${oldData}`);
}
const ogDefault = path.join(DIST, 'og/og-default.png');
if (!exists(ogDefault) || fs.statSync(ogDefault).size < 5000) errors.push('dist/og/og-default.png missing/small');
else ok.push('OG images: og-default.png + 42 category cards + og-opportunities.png + 166 per-question cards present');
for (const c of curated) {
  if (!exists(path.join(DIST, 'og', `c-${c.key}.png`))) errors.push(`missing OG card for ${c.key}`);
}
if (!exists(path.join(DIST, 'og/og-opportunities.png'))) errors.push('missing OG card og-opportunities.png');
{
  const qidx = readJson(path.join(DATA, 'audit/questions-index.json'));
  let missingQOg = 0;
  for (const q of qidx.questions || []) if (!exists(path.join(DIST, 'og', `q-${q.slug}.png`))) missingQOg += 1;
  if (missingQOg) errors.push(`${missingQOg} question OG cards missing in dist/og/q-*.png`);
}

// ---------- 3) snapshot + real audit integrity ----------
const summary = readJson(path.join(DATA, 'audit/summary.json'));
const audit = readJson(path.join(DATA, 'citation-audit.json'));
const results = audit.results || {};
const urls = Object.keys(results);
const t = summary.totals || {};
if (t.checked !== urls.length) errors.push(`audit checked ${t.checked} != results ${urls.length}`);
if (t.uniqueUrls !== urls.length) errors.push(`audit uniqueUrls ${t.uniqueUrls} != results ${urls.length}`);
if (urls.length !== 4513) warnings.push(`audit unique URLs = ${urls.length} (expected 4513 at v12 build)`);
const stSum = Object.values(t.status || {}).reduce((a, b) => a + b, 0);
const frSum = Object.values(t.freshness || {}).reduce((a, b) => a + b, 0);
if (stSum !== urls.length) errors.push(`audit status sum ${stSum} != ${urls.length}`);
if (frSum !== urls.length) errors.push(`audit freshness sum ${frSum} != ${urls.length}`);
if (t.measured !== urls.length - (t.status.excluded || 0)) errors.push(`audit measured ${t.measured} != ${urls.length} − excluded ${t.status.excluded}`);
if (!(t.status.excluded > 0)) errors.push('audit status.excluded is missing/0 — GenRank.com URLs must be excluded');
if (!(t.status.challenge > 0)) warnings.push('audit status.challenge is 0 (HTTP 202 bot challenge records expected for news.jkn.co.kr)');
const VALID_STATUS = ['alive', 'dead', 'blocked', 'challenge', 'timeout', 'error', 'invalid', 'excluded'];
let badExcluded = 0;
let excludedNotGenrank = 0;
let genrankNotExcluded = 0;
let refusedLeft = 0;
let badFresh = 0;
let missingChecked = 0;
let fabricatedDate = 0;
for (const [url, r] of Object.entries(results)) {
  if (r.url !== url) errors.push(`audit key/url mismatch: ${url}`);
  if (!r.checkedAt || Number.isNaN(Date.parse(r.checkedAt))) missingChecked += 1;
  if (!VALID_STATUS.includes(r.status)) errors.push(`invalid audit status ${r.status} for ${url}`);
  if (!['fresh', 'caution', 'old', 'unknown'].includes(r.freshness)) errors.push(`invalid freshness ${r.freshness} for ${url}`);
  let host = '';
  try {
    host = new URL(url).hostname.toLowerCase();
  } catch {
    host = '';
  }
  const isGenrank = host === 'genrank.com' || host.endsWith('.genrank.com');
  if (isGenrank && r.status !== 'excluded') genrankNotExcluded += 1;
  if (r.status === 'excluded' && !isGenrank) excludedNotGenrank += 1;
  if (r.status === 'excluded' && (r.httpCode !== null || r.pageTitle !== null)) badExcluded += 1;
  if (r.status === 'error' && /ECONNREFUSED/.test(String(r.error || ''))) refusedLeft += 1;
  if (r.effectiveDate) {
    const ms = Date.parse(r.effectiveDate);
    if (Number.isNaN(ms)) fabricatedDate += 1;
    const age = Math.floor((Date.parse(r.checkedAt || audit.checkedAt) - ms) / 86400000);
    if (r.ageDays === null || r.ageDays === undefined) fabricatedDate += 1;
    else {
      const expected = age <= 183 ? 'fresh' : age <= 548 ? 'caution' : 'old';
      if (!['alive'].includes(r.status) && r.freshness !== 'unknown') badFresh += 1;
      else if (r.status === 'alive' && r.freshness !== expected) badFresh += 1;
    }
  } else if (r.freshness !== 'unknown') fabricatedDate += 1;
}
if (missingChecked) errors.push(`${missingChecked} audit records missing/invalid checkedAt`);
if (fabricatedDate) errors.push(`${fabricatedDate} audit records inconsistent date/freshness`);
if (badFresh) errors.push(`${badFresh} audit records freshness threshold mismatch`);
if (genrankNotExcluded) errors.push(`${genrankNotExcluded} GenRank.com URLs were not excluded`);
if (excludedNotGenrank) errors.push(`${excludedNotGenrank} excluded records are not GenRank.com hosts`);
if (badExcluded) errors.push(`${badExcluded} excluded records carry HTTP/title data (must be 0 requests)`);
if (refusedLeft) errors.push(`${refusedLeft} records still failed with ECONNREFUSED (transitional runner failure, re-measure them)`);
if (errors.every((e) => !/audit/.test(e))) ok.push(`audit: ${urls.length} URLs · measured ${t.measured} · excluded ${t.status.excluded} (0 requests) · alive ${t.status.alive}/dead ${t.status.dead}/blocked ${t.status.blocked}/challenge ${t.status.challenge}/timeout ${t.status.timeout}/error ${t.status.error}/invalid ${t.status.invalid} · fresh ${t.freshness.fresh}/caution ${t.freshness.caution}/old ${t.freshness.old}/unknown ${t.freshness.unknown}`);

// examples must be actual audit records
for (const kind of ['old', 'dead', 'blocked']) {
  for (const ex of summary.examples?.[kind] || []) {
    const r = results[ex.url];
    if (!r) errors.push(`summary example (${kind}) URL not in audit results: ${ex.url}`);
    else if (kind === 'old' && !(r.status === 'alive' && r.freshness === 'old')) errors.push(`summary old example mismatch: ${ex.url}`);
    else if (kind === 'dead' && r.status !== 'dead') errors.push(`summary dead example mismatch: ${ex.url}`);
    else if (kind === 'blocked' && !['blocked', 'timeout'].includes(r.status)) errors.push(`summary blocked example mismatch: ${ex.url}`);
  }
}
const catIndex = readJson(path.join(DATA, 'audit/categories-index.json'));
if ((catIndex.categories || []).length !== curated.length) errors.push('audit categories-index count mismatch');
for (const c of curated) {
  if (!exists(path.join(DATA, 'audit', `${c.key}.json`))) errors.push(`audit category file missing ${c.key}`);
}
if (!exists(path.join(DATA, 'audit/questions-index.json'))) errors.push('audit questions-index missing');
ok.push('audit summary examples & category files match real records');

// v11 aggregates (distribution.json) must be real: years sum to dated, samples exist in the audit
const distPath = path.join(DATA, 'audit/distribution.json');
if (!exists(distPath)) errors.push('audit/distribution.json missing — run node scripts/build_v11_aggregates.mjs');
else {
  const dist = readJson(distPath);
  const ySum = (dist.years || []).reduce((a, y) => a + y.total, 0);
  const yParts = (dist.years || []).reduce((a, y) => a + y.fresh + y.caution + y.old, 0);
  const datedReal = Object.values(results).filter((r) => r.effectiveDate).length;
  if (dist.dated !== datedReal) errors.push(`distribution.dated ${dist.dated} != real dated ${datedReal}`);
  if (ySum !== datedReal || yParts > datedReal) errors.push(`distribution years sum ${ySum} / parts ${yParts} != dated ${datedReal}`);
  for (const y of dist.years || []) {
    if (y.total !== y.fresh + y.caution + y.old) errors.push(`distribution year ${y.year} total != fresh+caution+old`);
  }
  for (const k of ['old', 'dead', 'fresh']) {
    const smp = dist.samples?.[k];
    if (!smp?.url || !results[smp.url]) errors.push(`distribution sample ${k} is not a real audit record`);
    else if (k === 'old' && !(results[smp.url].status === 'alive' && results[smp.url].freshness === 'old')) errors.push('distribution old sample is not an old record');
    else if (k === 'dead' && results[smp.url].status !== 'dead') errors.push('distribution dead sample is not dead');
    else if (k === 'fresh' && !(results[smp.url].status === 'alive' && results[smp.url].freshness === 'fresh')) errors.push('distribution fresh sample is not fresh');
  }
  ok.push(`v11 distribution: ${dist.years.length} years · dated ${dist.dated} · 3 real live-check samples`);
}

// v15 — 빈자리 레이더 data (opportunities.json + radar-domains.json) must be derived from the real audit, never invented.
{
  const oppPath = path.join(DATA, 'audit/opportunities.json');
  const domPath = path.join(DATA, 'audit/radar-domains.json');
  if (!exists(oppPath)) errors.push('audit/opportunities.json missing — run node scripts/build_v15_radar.mjs');
  else if (!exists(domPath)) errors.push('audit/radar-domains.json missing — run node scripts/build_v15_radar.mjs');
  else {
    const opp = readJson(oppPath);
    const dom = readJson(domPath);
    const ot = opp.totals || {};
    if ((opp.questions || []).length !== 166) errors.push(`opportunities questions ${opp.questions.length} != 166`);
    if ((opp.categoryRank || []).length !== 42) errors.push(`opportunities categoryRank ${opp.categoryRank.length} != 42`);
    if (ot.uniqueMeasured !== t.measured) errors.push(`opportunities uniqueMeasured ${ot.uniqueMeasured} != summary measured ${t.measured}`);
    if (ot.uniqueDead !== t.status.dead) errors.push(`opportunities uniqueDead ${ot.uniqueDead} != summary dead ${t.status.dead}`);
    if (ot.uniqueOld !== summary.freshnessOfAlive.old) errors.push(`opportunities uniqueOld ${ot.uniqueOld} != summary old ${summary.freshnessOfAlive.old}`);
    if (ot.gapSlots !== ot.deadSlots + ot.err5xxSlots + ot.oldSlots) errors.push('opportunities gapSlots != dead+5xx+old');
    if (ot.withGap + ot.noGap !== 166) errors.push('opportunities withGap + noGap != 166');
    if (ot.easy + ot.medium + ot.hard + ot.noGap !== 166) errors.push('opportunities difficulty tallies != 166');
    if (!opp.questions.every((q, i) => q.rank === i + 1 && (i === 0 || opp.questions[i - 1].gap >= q.gap))) errors.push('opportunities questions not sorted by gap with sequential ranks');
    let badGap = 0;
    for (const q of opp.questions) {
      if (q.gap !== q.dead + q.err5xx + q.old) badGap += 1;
      for (const g of q.gapItems || []) {
        const rec = results[g.url];
        if (!rec) badGap += 1;
        else if (g.kind === 'dead' && rec.status !== 'dead') badGap += 1;
        else if (g.kind === 'error5xx' && !(rec.status === 'error' && Number(rec.httpCode) >= 500)) badGap += 1;
        else if (g.kind === 'old' && !(rec.status === 'alive' && rec.freshness === 'old')) badGap += 1;
      }
      if (!Array.isArray(dom.domains[Object.keys(dom.domains)[0]])) badGap += 1;
    }
    if (badGap) errors.push(`opportunities gap items inconsistent with audit records (${badGap})`);
    if (!dom.domains || Object.keys(dom.domains).length < 1000) errors.push('radar-domains.json domain index missing/small');
    if (!errors.some((e) => /opportunities|radar-domains/.test(e))) {
      ok.push(`v15 빈자리 레이더 data: 166 questions (${ot.withGap} with gap, ${ot.gapSlots} gap slots = dead ${ot.deadSlots} + 5xx ${ot.err5xxSlots} + old ${ot.oldSlots}) · unique dead ${ot.uniqueDead} / old ${ot.uniqueOld} / 5xx ${ot.uniqueErr5xx} match audit · ${Object.keys(dom.domains).length} domains indexed`);
    }
  }
}

// snapshot basics (meta.json only after v12 cleanup)
if (meta.category_count !== 622) errors.push('meta category_count 622 mismatch');
if ((meta.models || []).length !== 6) errors.push('meta models 6 AI surfaces mismatch');
if (curated.length !== 42) errors.push('meta curated 42 mismatch');
if (!exists(path.join(DATA, 'questions'))) errors.push('public/data/questions missing');
ok.push(`snapshot: ${meta.category_count} categories · ${(meta.models || []).length} AI surfaces · ${curated.length} curated · week ${meta.latest_week_start}`);

// ---------- 4) Worker + shared modules ----------
for (const f of ['shared/url-check.js', 'shared/check-endpoint.js', 'worker/index.js', 'worker/rate-limiter.js', 'worker/wrangler.toml']) {
  if (!exists(path.join(ROOT, f))) errors.push(`module missing: ${f}`);
}
for (const retired of ['shared/genrank-proxy.js', 'api/genrank.js', 'src/components', 'src/lib', 'src/styles-v6.css', 'src/styles-v8.css', 'src/styles-v9.css']) {
  if (exists(path.join(ROOT, retired))) errors.push(`retired file still present: ${retired}`);
}
const urlCheck = read(path.join(ROOT, 'shared/url-check.js'));
for (const needle of ['PRIVATE_ADDRESS', 'HOST_NOT_ALLOWED', 'URL_PORT_NOT_ALLOWED', 'REDIRECT_BLOCKED', 'TOO_MANY_REDIRECTS', 'article:published_time', 'dateModified', 'classifyFreshness', 'unknown', 'isExcludedSourceHost', 'EXCLUDED_SOURCE_SITE', 'extractNaverBlogDate', 'se_publishDate', 'blog_date', "'challenge'", 'header:last-modified']) {
  if (!urlCheck.includes(needle)) errors.push(`shared/url-check.js missing ${needle}`);
}
const endpoint = read(path.join(ROOT, 'shared/check-endpoint.js'));
for (const needle of ['CHECK_CACHE_SECONDS', 'CHECK_RATE_LIMIT', 'createDohResolver', 'RATE_LIMITED', 'X-Check-Cache', 'inflight', 'RATE_LIMIT_DO', 'isExcludedSourceHost']) {
  if (!endpoint.includes(needle)) errors.push(`shared/check-endpoint.js missing ${needle}`);
}
const workerSrc = read(path.join(ROOT, 'worker/index.js'));
if (!workerSrc.includes('handleCheckUrlRequest')) errors.push('worker/index.js not wired to check endpoint');
if (workerSrc.includes('handleProxyRequest') || workerSrc.includes('genrank-proxy')) errors.push('worker/index.js still imports the retired GenRank proxy');
if (!workerSrc.includes('404')) errors.push('worker/index.js has no 404 response for retired proxy paths');
const wranglerToml = read(path.join(ROOT, 'worker/wrangler.toml'));
if (!wranglerToml.includes('[[ratelimits]]') || !wranglerToml.includes('RATE_LIMIT_DO') || !wranglerToml.includes('new_sqlite_classes')) errors.push('worker/wrangler.toml missing rate limit / Durable Object config');
ok.push('worker: /api/check-url only (+/api/health); retired GenRank proxy → 404; DO + rate-limit bindings configured');

// v12: Pages Function guards retired /data/* paths before Cloudflare's 7-day asset retention cache.
const fnPath = path.join(ROOT, 'functions/data/[[path]].js');
if (!exists(fnPath)) errors.push('functions/data/[[path]].js missing (retired data paths must answer 404 on Pages)');
else {
  const fn = await import(pathToFileURL(fnPath).href);
  const ctxFor = (pathname) => ({
    request: new Request(`https://geoscope-21z.pages.dev${pathname}`),
    next: async () => new Response('static-asset', { status: 200 }),
  });
  const retired = ['/data/brands.json', '/data/index.json', '/data/questions_index.json', '/data/categories/content-gaming.json', '/data/global/software-ai.json', '/data/models.json', '/data/sources.json', '/data/briefing.json'];
  let fnBad = 0;
  for (const p of retired) {
    const res = await fn.onRequest(ctxFor(p));
    if (res.status !== 404 || res.headers.get('cache-control') !== 'no-store') fnBad += 1;
  }
  for (const p of ['/data/meta.json', '/data/audit/summary.json', '/data/questions/content-gaming.json', '/data/citation-audit.json']) {
    const res = await fn.onRequest(ctxFor(p));
    if (res.status !== 200 || (await res.text()) !== 'static-asset') fnBad += 1;
  }
  if (fnBad) errors.push(`functions/data/[[path]].js guard failed ${fnBad} case(s)`);
  else ok.push('pages function: retired /data/* paths → 404 (before Pages asset retention), current data → next()');
}

// ---------- 5) secret scan (source, public data, config; skip ignored/binaries) ----------
const skipDirs = new Set(['node_modules', '.git', 'dist', 'raw', '.tools', '.wrangler', '.ssr-build', 'tool-results']);
const secretPatterns = [
  ['genrank key', /grk_[A-Za-z0-9_-]{20,}/],
  ['cloudflare token', /cfut_[A-Za-z0-9_-]{20,}/],
  ['openai key', /sk-[A-Za-z0-9]{20,}/],
  ['github token', /ghp_[A-Za-z0-9]{20,}/],
  ['google api key', /AIza[0-9A-Za-z_-]{20,}/],
];
let scanned = 0;
const leaks = [];
function scanDir(dir) {
  for (const name of fs.readdirSync(dir)) {
    if (skipDirs.has(name)) continue;
    const p = path.join(dir, name);
    const st = fs.statSync(p);
    if (st.isDirectory()) {
      scanDir(p);
      continue;
    }
    if (st.size > 8 * 1024 * 1024) continue;
    if (/\.(png|jpg|jpeg|gif|pdf|woff2?|ico|zip)$/i.test(name)) continue;
    let text;
    try {
      text = fs.readFileSync(p, 'utf8');
    } catch {
      continue;
    }
    scanned += 1;
    for (const [label, re] of secretPatterns) {
      if (re.test(text)) leaks.push(`${label}: ${path.relative(ROOT, p)}`);
    }
    if (/CLOUDFLARE_API_TOKEN\s*=\s*["']?[A-Za-z0-9_-]{20,}/.test(text)) leaks.push(`cloudflare token assignment: ${path.relative(ROOT, p)}`);
  }
}
scanDir(ROOT);
if (leaks.length) errors.push(`secret leaks: ${leaks.slice(0, 5).join('; ')}`);
else ok.push(`secret scan: ${scanned} text files, 0 key-shaped leaks`);

// ---------- summary ----------
for (const w of warnings) console.log(`WARN ${w}`);
for (const line of ok) console.log(`OK   ${line}`);
if (errors.length) {
  console.error(`\nFAIL validate_site: ${errors.length} error(s)`);
  for (const e of errors.slice(0, 40)) console.error(` - ${e}`);
  process.exit(1);
}
console.log(`\nvalidate_site: all checks passed (${ok.length} groups, ${warnings.length} warnings).`);
