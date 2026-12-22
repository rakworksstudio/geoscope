#!/usr/bin/env node
// GeoScope v11 — post-build validation (no external dependencies).
// Checks SSG pages/meta, snapshot & audit integrity, bundle/copy markers, design tokens, and secret leaks.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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
    '3건 중 1건은 지금 열리지 않거나 낡았습니다',
    '유통기한 검진',
    'Markdown 체크리스트 복사',
    'CSV 복사',
    '공유 링크 복사',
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
  ]) {
    if (!js.includes(needle)) errors.push(`bundle missing expected string: ${needle}`);
  }
  for (const banned of ['linear-gradient', 'radial-gradient', 'conic-gradient']) {
    if (css.includes(banned)) errors.push(`CSS contains banned gradient: ${banned}`);
  }
  if (css.includes('backdrop-filter')) errors.push('CSS contains glassmorphism backdrop-filter');
  for (const needle of ['.ledger', '.mark-ok', '.filter-tabs', '.citations-table', '.checker-form', '.model-section', '.stack-bar', '.stack-legend', '.year-bar', '.years-svg', '.svg-seg', '.url-host', '.url-rest', '.stamp', '.evidence-list', '.worst-item', '.mini-bar', '.filter-tabs', '.hero-title']) {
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
if (homeRoot.length < 4000) errors.push(`home #root content too small (${homeRoot.length})`);
if (
  !homeRoot.includes('AI가 추천 근거로 댄 인용') ||
  !homeRoot.includes('3건 중 1건은 지금 열리지 않거나 낡았습니다') ||
  !homeRoot.includes('4,513') ||
  !homeRoot.includes('data-examples="old"') ||
  !homeRoot.includes('data-stacked-bar="1"') ||
  !homeRoot.includes('data-year-chart="1"') ||
  !homeRoot.includes('data-worst="1"') ||
  (homeRoot.match(/data-bucket=/g) || []).length !== 6
) {
  errors.push('home first HTML missing v11 headline / stacked bar / year chart / worst cases / examples');
}
if (homeRoot.includes('%EB%8C%80%EC%B6%9C')) warnings.push('home HTML shows a percent-encoded Korean URL in markup');
if (!metaContent(indexHtml, 'name', 'description').includes('실제 HTTP')) errors.push('home meta description missing');
if (!indexHtml.includes('rel="canonical" href="https://geoscope-21z.pages.dev/"')) errors.push('home canonical missing');
if (!indexHtml.includes('property="og:image" content="https://geoscope-21z.pages.dev/og/og-default.png"')) errors.push('home og:image missing');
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
ok.push(`SSG pages: 1 home + ${catPages} categories + ${qPages} questions, unique titles & meta & canonical & og:image`);

const questionsIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
const expectedQuestions = (questionsIndex.questions || []).length;
if (qPages !== expectedQuestions) errors.push(`expected ${expectedQuestions} unique question pages, got ${qPages}`);
const sitemap = read(path.join(DIST, 'sitemap.xml'));
const locCount = (sitemap.match(/<loc>/g) || []).length;
if (locCount !== 1 + catPages + qPages) errors.push(`sitemap has ${locCount} locs, expected ${1 + catPages + qPages}`);
else ok.push(`sitemap.xml: ${locCount} static URLs`);
const robots = read(path.join(DIST, 'robots.txt'));
if (!/User-agent: \*/.test(robots) || !/Allow: \//.test(robots) || !/Sitemap: https:\/\/geoscope-21z\.pages\.dev\/sitemap\.xml/.test(robots) || /noindex/i.test(robots)) {
  errors.push('robots.txt invalid or noindex present');
}
if (!exists(path.join(DIST, '_redirects'))) errors.push('dist/_redirects missing');
const ogDefault = path.join(DIST, 'og/og-default.png');
if (!exists(ogDefault) || fs.statSync(ogDefault).size < 5000) errors.push('dist/og/og-default.png missing/small');
else ok.push('OG images: og-default.png + 42 category cards present');
for (const c of curated) {
  if (!exists(path.join(DIST, 'og', `c-${c.key}.png`))) errors.push(`missing OG card for ${c.key}`);
}

// ---------- 3) snapshot + real audit integrity ----------
const summary = readJson(path.join(DATA, 'audit/summary.json'));
const audit = readJson(path.join(DATA, 'citation-audit.json'));
const results = audit.results || {};
const urls = Object.keys(results);
const t = summary.totals || {};
if (t.checked !== urls.length) errors.push(`audit checked ${t.checked} != results ${urls.length}`);
if (t.uniqueUrls !== urls.length) errors.push(`audit uniqueUrls ${t.uniqueUrls} != results ${urls.length}`);
if (urls.length !== 4513) warnings.push(`audit unique URLs = ${urls.length} (expected 4513 at v11 build)`);
const stSum = Object.values(t.status || {}).reduce((a, b) => a + b, 0);
const frSum = Object.values(t.freshness || {}).reduce((a, b) => a + b, 0);
if (stSum !== urls.length) errors.push(`audit status sum ${stSum} != ${urls.length}`);
if (frSum !== urls.length) errors.push(`audit freshness sum ${frSum} != ${urls.length}`);
let badFresh = 0;
let missingChecked = 0;
let fabricatedDate = 0;
for (const [url, r] of Object.entries(results)) {
  if (r.url !== url) errors.push(`audit key/url mismatch: ${url}`);
  if (!r.checkedAt || Number.isNaN(Date.parse(r.checkedAt))) missingChecked += 1;
  if (!['alive', 'dead', 'blocked', 'timeout', 'error', 'invalid'].includes(r.status)) errors.push(`invalid audit status ${r.status} for ${url}`);
  if (!['fresh', 'caution', 'old', 'unknown'].includes(r.freshness)) errors.push(`invalid freshness ${r.freshness} for ${url}`);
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
if (errors.every((e) => !/audit/.test(e))) ok.push(`audit: ${urls.length} real URLs · alive ${t.status.alive}/dead ${t.status.dead}/blocked ${t.status.blocked}/timeout ${t.status.timeout}/error ${t.status.error}/invalid ${t.status.invalid} · fresh ${t.freshness.fresh}/caution ${t.freshness.caution}/old ${t.freshness.old}/unknown ${t.freshness.unknown}`);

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

// snapshot basics
const index = readJson(path.join(DATA, 'index.json'));
const models = readJson(path.join(DATA, 'models.json'));
if (index.total !== 622 || index.categories.length !== 622) errors.push('index.json 622 categories mismatch');
if (models.models.length !== 6) errors.push('models.json 6 AI surfaces mismatch');
if (curated.length !== 42) errors.push('meta curated 42 mismatch');
ok.push(`snapshot: ${index.categories.length} categories · ${models.models.length} AI surfaces · ${curated.length} curated · week ${meta.latest_week_start}`);

// ---------- 4) Worker + shared modules ----------
for (const f of ['shared/url-check.js', 'shared/check-endpoint.js', 'worker/index.js', 'worker/wrangler.toml', 'shared/genrank-proxy.js', 'api/genrank.js']) {
  if (!exists(path.join(ROOT, f))) errors.push(`module missing: ${f}`);
}
const urlCheck = read(path.join(ROOT, 'shared/url-check.js'));
for (const needle of ['PRIVATE_ADDRESS', 'HOST_NOT_ALLOWED', 'URL_PORT_NOT_ALLOWED', 'REDIRECT_BLOCKED', 'TOO_MANY_REDIRECTS', 'article:published_time', 'dateModified', 'classifyFreshness', 'unknown']) {
  if (!urlCheck.includes(needle)) errors.push(`shared/url-check.js missing ${needle}`);
}
const endpoint = read(path.join(ROOT, 'shared/check-endpoint.js'));
for (const needle of ['CHECK_CACHE_SECONDS', 'CHECK_RATE_LIMIT', 'createDohResolver', 'RATE_LIMITED', 'X-Check-Cache', 'inflight']) {
  if (!endpoint.includes(needle)) errors.push(`shared/check-endpoint.js missing ${needle}`);
}
if (!read(path.join(ROOT, 'worker/index.js')).includes('handleCheckUrlRequest')) errors.push('worker/index.js not wired to check endpoint');
if (!read(path.join(ROOT, 'worker/index.js')).includes('handleProxyRequest')) errors.push('worker/index.js not wired to GenRank proxy');
ok.push('worker: GenRank proxy + /api/check-url (SSRF-safe core · DoH · cache · coalescing · rate limit)');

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
