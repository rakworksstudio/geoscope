#!/usr/bin/env node
// GeoScope v16 — static site generation after `vite build`.
//
// Writes real HTML files with per-page <title>, <meta description>, canonical, og:image,
// JSON-LD and the exact data the page was rendered from (#__INITIAL_DATA__, XSS-escaped):
//   dist/index.html                 인용 워룸 (홈)
//   dist/opportunities/index.html   빈자리 레이더
//   dist/brands/index.html          브랜드 디렉터리
//   dist/b/<domain>/index.html      브랜드 72
//   dist/categories/index.html      카테고리 디렉터리
//   dist/c/<key>/index.html         카테고리 42
//   dist/questions/index.html       질문 디렉터리
//   dist/q/<slug>/index.html        질문 166
//   dist/404.html                   알 수 없는 경로 (HTTP 404)
//   dist/sitemap.xml · dist/robots.txt · dist/_redirects
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as viteBuild } from 'vite';
import { slimRadar } from '../src/v16/lib/radar.js';
import { homeQuestions, slimBrandList, slimCategories, slimStamps } from '../src/v16/lib/prepare.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'public/data');
const SITE = 'https://geoscope-21z.pages.dev';
const SSR_OUT = path.join(ROOT, '.ssr-build');
const SITE_NAME = '인용 유통기한 · GeoScope';

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const escHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');

function serializeForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function summarize(records) {
  const status = { alive: 0, dead: 0, blocked: 0, challenge: 0, timeout: 0, error: 0, invalid: 0, excluded: 0 };
  const freshness = { fresh: 0, caution: 0, old: 0, unknown: 0 };
  for (const r of records) {
    if (!r) continue;
    status[r.status] = (status[r.status] || 0) + 1;
    freshness[r.freshness in freshness ? r.freshness : 'unknown'] += 1;
  }
  const down = status.blocked + status.challenge + status.timeout + status.error + status.invalid;
  return { checked: records.length, measured: records.length - status.excluded, excluded: status.excluded, status, freshness, down };
}

function websiteNode() {
  return {
    '@type': 'WebSite',
    '@id': `${SITE}/#website`,
    name: SITE_NAME,
    url: `${SITE}/`,
    inLanguage: 'ko',
    publisher: { '@type': 'Organization', name: 'GeoScope', url: `${SITE}/` },
  };
}
function webpageNode({ canonical, title, description, extra = {} }) {
  return { '@type': 'WebPage', '@id': `${canonical}#webpage`, url: canonical, name: title, description, inLanguage: 'ko', isPartOf: { '@id': `${SITE}/#website` }, ...extra };
}
function breadcrumbNode(items) {
  return { '@type': 'BreadcrumbList', itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })) };
}
function headBlock({ title, description, canonical, ogImage, ogType = 'website', jsonLd = null }) {
  const t = escHtml(title);
  const d = escHtml(description);
  const img = escHtml(ogImage);
  const url = escHtml(canonical);
  return [
    `<title>${t}</title>`,
    `    <meta name="description" content="${d}" />`,
    `    <link rel="canonical" href="${url}" />`,
    `    <meta property="og:type" content="${ogType}" />`,
    `    <meta property="og:site_name" content="${SITE_NAME}" />`,
    `    <meta property="og:title" content="${t}" />`,
    `    <meta property="og:description" content="${d}" />`,
    `    <meta property="og:url" content="${url}" />`,
    `    <meta property="og:image" content="${img}" />`,
    `    <meta property="og:image:width" content="1200" />`,
    `    <meta property="og:image:height" content="630" />`,
    `    <meta name="twitter:card" content="summary_large_image" />`,
    `    <meta name="twitter:title" content="${t}" />`,
    `    <meta name="twitter:description" content="${d}" />`,
    `    <meta name="twitter:image" content="${img}" />`,
    ...(jsonLd
      ? [`    <script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': [websiteNode(), ...(Array.isArray(jsonLd) ? jsonLd : [jsonLd])] }).replace(/</g, '\\u003c')}</script>`]
      : []),
  ].join('\n    ');
}
function shorten(s, n) {
  const t = String(s || '').replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1).trim()}…` : t;
}
function ogFor(name) {
  const p = path.join(DIST, 'og', name);
  return fs.existsSync(p) ? `${SITE}/og/${name}` : `${SITE}/og/og-default.png`;
}

async function main() {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) throw new Error('dist/index.html not found — run vite build first.');

  await viteBuild({
    root: ROOT,
    configFile: path.join(ROOT, 'vite.config.js'),
    logLevel: 'error',
    build: { ssr: 'src/ssr-entry.jsx', outDir: '.ssr-build', emptyOutDir: true, sourcemap: false, rollupOptions: { output: { entryFileNames: 'ssr-entry.mjs' } } },
  });
  const ssr = await import(`${pathToFileURL(path.join(SSR_OUT, 'ssr-entry.mjs')).href}?t=${Date.now()}`);
  const renderStaticPage = ssr.renderStaticPage || ssr.default;

  const summary = readJson(path.join(DATA, 'audit/summary.json'));
  const categoriesIndex = readJson(path.join(DATA, 'audit/categories-index.json'));
  const questionsIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
  const opportunities = readJson(path.join(DATA, 'audit/opportunities.json'));
  const discoveries = readJson(path.join(DATA, 'audit/discoveries.json'));
  const demoComparison = readJson(path.join(DATA, 'audit/demo-comparison.json'));
  const weeklyDiff = readJson(path.join(DATA, 'audit/weekly-diff.json'));
  const stamps = readJson(path.join(DATA, 'audit/stamps.json'));
  const brandIndex = readJson(path.join(DATA, 'audit/brand-index.json'));
  const categories = categoriesIndex.categories || [];
  const primaryQuestionCategory = new Map((questionsIndex.questions || []).map((q) => [q.slug, q.categoryKey]));

  const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  const seoMatch = /<!--seo:start-->[\s\S]*?<!--seo:end-->/.exec(template);

  function assemble(route, data, seo, initial = null) {
    const body = renderStaticPage({ route, data });
    let html = template;
    if (seoMatch) html = html.replace(seoMatch[0], `<!--seo:start-->\n    ${headBlock(seo)}\n    <!--seo:end-->`);
    const rootBlock = `<div id="root">${body}</div>`;
    const dataBlock = initial ? `${rootBlock}\n    <script id="__INITIAL_DATA__" type="application/json" data-route="${escHtml(initial.route.name)}">${serializeForScript(initial)}</script>` : rootBlock;
    const placeholder = '<div id="root"><!--app-html--></div>';
    if (html.includes(placeholder)) html = html.replace(placeholder, dataBlock);
    else html = html.replace(/<div id="root">[\s\S]*?<\/div>(?=\s*<script)/, dataBlock);
    return html;
  }
  function writeRoute(routePath, html) {
    const clean = routePath.replace(/^\/+|\/+$/g, '');
    const out = clean ? path.join(DIST, clean, 'index.html') : path.join(DIST, 'index.html');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, html);
  }

  const urls = [];
  const lastmod = String(summary.checkedAt || '').slice(0, 10);
  const addUrl = (loc, priority, mod = lastmod) => urls.push({ loc, priority, lastmod: mod });

  // ── Home ──
  const st = summary.totals.status;
  const fa = summary.freshnessOfAlive;
  const down = st.blocked + st.challenge + st.timeout + st.error + st.invalid;
  const dated = fa.fresh + fa.caution + fa.old;
  const oldPct = dated > 0 ? ((fa.old / dated) * 100).toFixed(1) : '0.0';
  const homeTitle = `AI가 지금 당신에게 주는 답, 몇 년 전 정보일까요? — AI 답변 유통기한 스티커 | 인용 유통기한`;
  const homeDesc = `AI가 지금 당신에게 주는 답이 몇 년 전 정보로 만들어졌는지 스티커 한 장으로 판정합니다. 주제나 URL을 넣으면 GenRank.com API v2 주간 응답과 실제 HTTP 검진 4,428건으로 인용 나이를 재서 상함 경보·주의·신선 스티커를 찍어 드립니다. 실측: AI 인용 2,586건 중 414건(16.0%)이 18개월+ 옛 글, Google AI Overviews는 40.6%·인용 반감기 D-302일, Naver AI Tab은 1.3%·D-15일. 가장 오래된 좀비 인용 7,175일 전 글이 아직 AI 답변 근거로 인용됩니다. 스티커 PNG·SVG 저장·공유, 질문 166개 유통기한 판정, 정적 주소 285개.`;
  const homeData = { discoveries, radar: slimRadar(opportunities, 6, 8), questions: homeQuestions(questionsIndex), demo: demoComparison, weekly: weeklyDiff, stamps: slimStamps(stamps) };
  writeRoute(
    '/',
    assemble(
      { name: 'home' },
      homeData,
      {
        title: homeTitle,
        description: homeDesc,
        canonical: `${SITE}/`,
        ogImage: ogFor('og-default.png'),
        ogType: 'website',
        jsonLd: [webpageNode({ canonical: `${SITE}/`, title: homeTitle, description: homeDesc, extra: { about: { '@type': 'Thing', name: 'AI 추천 답변의 인용 교체와 유통기한' } } })],
      },
      { route: { name: 'home', key: 'home' }, meta: {}, data: homeData },
    ),
  );
  addUrl(`${SITE}/`, '1.0');

  // ── Opportunities ──
  const rt = opportunities.totals;
  const oppTitle = `빈자리 레이더 — AI가 아직 인용 중인 죽은 링크 ${fmt(rt.uniqueDead)} · 18개월+ 옛 글 ${fmt(rt.uniqueOld)}, 내가 뺏을 인용 자리 | 인용 유통기한`;
  const oppDesc = `GenRank.com API v2 질문 ${fmt(rt.questions)}개·실측 ${fmt(rt.uniqueMeasured)}개 인용 URL에서 AI가 아직 죽은 링크(HTTP 404·410) ${fmt(rt.uniqueDead)}건·HTTP 5xx ${fmt(rt.uniqueErr5xx)}건·18개월 넘은 옛 글 ${fmt(rt.uniqueOld)}건을 근거로 대는 빈자리 ${fmt(rt.gapSlots)}자리(질문별)가 확인됐습니다. 질문 ${fmt(rt.withGap)}개에 빈자리 — 빈자리 순위, 경쟁 도메인, 인용 수명 곡선, 원클릭 탈환 브리프.`;
  writeRoute(
    '/opportunities/',
    assemble(
      { name: 'opportunities', key: 'opportunities' },
      { opportunities },
      {
        title: oppTitle,
        description: oppDesc,
        canonical: `${SITE}/opportunities/`,
        ogImage: ogFor('og-opportunities.png'),
        jsonLd: [webpageNode({ canonical: `${SITE}/opportunities/`, title: oppTitle, description: oppDesc }), breadcrumbNode([{ name: '인용 유통기한', url: `${SITE}/` }, { name: '빈자리 레이더', url: `${SITE}/opportunities/` }])],
      },
      { route: { name: 'opportunities', key: 'opportunities' }, meta: {}, data: { opportunities } },
    ),
  );
  addUrl(`${SITE}/opportunities/`, '0.9');

  // ── Brands directory ──
  const brandsTitle = `브랜드(인용 도메인) 상위 ${brandIndex.listed}곳 — AI가 인용한 도메인별 유통기한 | 인용 유통기한`;
  const brandsDesc = `GenRank.com API v2 주간 응답(질문 166개 × AI 6곳)에서 인용된 도메인 ${fmt(brandIndex.totalDomains)}곳 중 상위 ${brandIndex.listed}곳. 도메인별 인용 언급·질문 수·정상·18개월+ 옛 글·죽은 링크·평균 인용 연식을 실측 HTTP 검진으로 정리했습니다. 도메인마다 개별 주소 /b/<도메인>/.`;
  const brandsData = { brandsList: slimBrandList(brandIndex), totalDomains: brandIndex.totalDomains, weekStart: brandIndex.week_start };
  writeRoute(
    '/brands/',
    assemble(
      { name: 'brands', key: 'brands' },
      brandsData,
      {
        title: brandsTitle,
        description: brandsDesc,
        canonical: `${SITE}/brands/`,
        ogImage: ogFor('og-brands.png'),
        jsonLd: [webpageNode({ canonical: `${SITE}/brands/`, title: brandsTitle, description: brandsDesc }), breadcrumbNode([{ name: '인용 유통기한', url: `${SITE}/` }, { name: '브랜드', url: `${SITE}/brands/` }])],
      },
      { route: { name: 'brands', key: 'brands' }, meta: {}, data: brandsData },
    ),
  );
  addUrl(`${SITE}/brands/`, '0.9');

  // ── Brand pages ──
  for (const b of brandIndex.brands || []) {
    const title = `${b.domain} AI 인용 유통기한 — 인용 ${fmt(b.mentions)}회 · 18개월+ 옛 글 ${fmt(b.old)}건 | 인용 유통기한`;
    const desc = `${b.domain}는 GenRank.com API v2 질문 ${fmt(b.questionCount)}개에서 AI ${b.modelCount}곳에 ${fmt(b.mentions)}회 인용됐습니다. 정상 ${fmt(b.alive)} · 18개월+ 옛 글 ${fmt(b.old)} · 죽은 링크 ${fmt(b.dead)}${b.avgAgeDays !== null ? ` · 평균 인용 연식 ${fmt(b.avgAgeDays)}일` : ''}. 측정 주 ${brandIndex.week_start}.`;
    const data = { brand: b, totalDomains: brandIndex.totalDomains, weekStart: brandIndex.week_start };
    writeRoute(
      `/b/${b.domain}/`,
      assemble(
        { name: 'brand', domain: b.domain },
        data,
        {
          title,
          description: desc,
          canonical: `${SITE}/b/${b.domain}/`,
          ogImage: ogFor(`b-${b.domain}.png`),
          ogType: 'profile',
          jsonLd: [
            webpageNode({ canonical: `${SITE}/b/${b.domain}/`, title, description: desc, extra: { about: { '@type': 'Organization', name: b.domain, url: `https://${b.domain}/` } } }),
            breadcrumbNode([{ name: '인용 유통기한', url: `${SITE}/` }, { name: '브랜드', url: `${SITE}/brands/` }, { name: b.domain, url: `${SITE}/b/${b.domain}/` }]),
          ],
        },
        { route: { name: 'brand', domain: b.domain }, meta: {}, data },
      ),
    );
    addUrl(`${SITE}/b/${b.domain}/`, '0.7');
  }

  // ── Categories directory ──
  const catsData = { categories: slimCategories(categoriesIndex), weekStart: categoriesIndex.week_start };
  const catsTitle = `카테고리 ${categories.length}개 — GenRank.com AI 인용 출처 유통기한 | 인용 유통기한`;
  const catsDesc = `GenRank.com 카테고리 ${categories.length}개의 AI 6곳 답변 인용 URL을 실제 HTTP로 검진한 정상·최신·주의·18개월+ 오래됨·죽은 링크·차단·확인 못함. 카테고리마다 개별 주소 /c/<key>/. 측정 주 ${categoriesIndex.week_start}.`;
  writeRoute(
    '/categories/',
    assemble(
      { name: 'categories', key: 'categories' },
      catsData,
      {
        title: catsTitle,
        description: catsDesc,
        canonical: `${SITE}/categories/`,
        ogImage: ogFor('og-categories.png'),
        jsonLd: [webpageNode({ canonical: `${SITE}/categories/`, title: catsTitle, description: catsDesc }), breadcrumbNode([{ name: '인용 유통기한', url: `${SITE}/` }, { name: '카테고리', url: `${SITE}/categories/` }])],
      },
      { route: { name: 'categories', key: 'categories' }, meta: {}, data: catsData },
    ),
  );
  addUrl(`${SITE}/categories/`, '0.8');

  // ── Questions directory ──
  const qsData = { questions: questionsIndex.questions || [], weekStart: questionsIndex.week_start };
  const qsTitle = `질문 ${qsData.questions.length}개 — GenRank.com 주간 질문 인용 출처 검진표 | 인용 유통기한`;
  const qsDesc = `GenRank.com 주간 질문 ${qsData.questions.length}개의 AI 6곳 답변에서 인용된 URL을 실제 HTTP로 검진한 생존·유통기한 표와 빈자리 레이더, GenRank.com API v2 실시간 검진. 질문마다 개별 주소 /q/<slug>/. 측정 주 ${questionsIndex.week_start}.`;
  writeRoute(
    '/questions/',
    assemble(
      { name: 'questions', key: 'questions' },
      qsData,
      {
        title: qsTitle,
        description: qsDesc,
        canonical: `${SITE}/questions/`,
        ogImage: ogFor('og-questions.png'),
        jsonLd: [webpageNode({ canonical: `${SITE}/questions/`, title: qsTitle, description: qsDesc }), breadcrumbNode([{ name: '인용 유통기한', url: `${SITE}/` }, { name: '질문', url: `${SITE}/questions/` }])],
      },
      { route: { name: 'questions', key: 'questions' }, meta: {}, data: qsData },
    ),
  );
  addUrl(`${SITE}/questions/`, '0.8');

  // ── Category + question pages ──
  for (const c of categories) {
    const detail = readJson(path.join(DATA, 'audit', `${c.key}.json`));
    const recs = Object.values(detail.records || {});
    const s = summarize(recs);
    const aliveOld = recs.filter((r) => r.status === 'alive' && r.freshness === 'old').length;
    const title = `${c.name_ko} AI 인용 출처 유통기한 — 오래됨 ${aliveOld} · 죽음·확인 못함 ${s.status.dead + s.down} | 인용 유통기한`;
    const desc = `${c.name_ko} 질문 ${detail.questions.length}개의 AI 6곳 답변에서 인용된 URL ${detail.summary.uniqueUrls}개 중 출처 사이트 ${s.excluded}개를 빼고 실제 HTTP로 검진했습니다. 정상 ${s.status.alive} · 오래됨(18개월+) ${aliveOld} · 죽은 링크 ${s.status.dead} · 차단·확인 못함 ${s.down}. 측정 주 ${detail.week_start}.`;
    writeRoute(
      `/c/${c.key}/`,
      assemble(
        { name: 'category', key: c.key },
        { detail },
        {
          title,
          description: desc,
          canonical: `${SITE}/c/${c.key}/`,
          ogImage: ogFor(`c-${c.key}.png`),
          jsonLd: [webpageNode({ canonical: `${SITE}/c/${c.key}/`, title, description: desc }), breadcrumbNode([{ name: '인용 유통기한', url: `${SITE}/` }, { name: c.name_ko, url: `${SITE}/c/${c.key}/` }])],
        },
        { route: { name: 'category', key: c.key }, meta: {}, data: { detail } },
      ),
    );
    addUrl(`${SITE}/c/${c.key}/`, '0.8');

    const qdoc = readJson(path.join(DATA, 'questions', `${c.key}.json`));
    for (const q of qdoc.questions || []) {
      if (primaryQuestionCategory.get(q.slug) !== c.key) continue;
      const dq = (detail.questions || []).find((x) => x.slug === q.slug);
      const qRecs = (dq?.urls || []).map((u) => detail.records?.[u]).filter(Boolean);
      const qs = summarize(qRecs);
      const aliveFresh = { fresh: 0, caution: 0, old: 0, unknown: 0 };
      for (const r of qRecs) if (r.status === 'alive' && aliveFresh[r.freshness] !== undefined) aliveFresh[r.freshness] += 1;
      const qTitle = `“${shorten(q.text, 36)}” AI 인용 출처 유통기한 | ${c.name_ko} | 인용 유통기한`;
      const qDesc = `AI 6곳이 “${shorten(q.text, 46)}” 답변에서 인용한 URL ${qs.checked}개 중 출처 사이트 ${qs.excluded}개를 빼고 실제 HTTP로 검진했습니다. 정상 ${qs.status.alive} · 오래됨 ${aliveFresh.old} · 주의 ${aliveFresh.caution} · 최신 ${aliveFresh.fresh} · 죽은 링크 ${qs.status.dead} · 차단·확인 못함 ${qs.down} · 날짜 미상 ${aliveFresh.unknown}.`;
      writeRoute(
        `/q/${q.slug}/`,
        assemble(
          { name: 'question', slug: q.slug },
          { detail, question: q },
          {
            title: qTitle,
            description: qDesc,
            canonical: `${SITE}/q/${q.slug}/`,
            ogImage: ogFor(`q-${q.slug}.png`),
            ogType: 'article',
            jsonLd: [
              webpageNode({ canonical: `${SITE}/q/${q.slug}/`, title: qTitle, description: qDesc, extra: { mainEntity: { '@type': 'Question', name: q.text, text: q.text } } }),
              breadcrumbNode([{ name: '인용 유통기한', url: `${SITE}/` }, { name: c.name_ko, url: `${SITE}/c/${c.key}/` }, { name: shorten(q.text, 36), url: `${SITE}/q/${q.slug}/` }]),
            ],
          },
          { route: { name: 'question', slug: q.slug }, meta: {}, data: { detail, question: q } },
        ),
      );
      addUrl(`${SITE}/q/${q.slug}/`, '0.7');
    }
  }

  // ── 404 ──
  const notFoundHtml = assemble(
    { name: 'notfound', path: '' },
    {},
    { title: '404 · 찾을 수 없는 주소 | 인용 유통기한', description: '요청한 주소의 검진표가 없습니다. 인용 유통기한 홈에서 AI 인용 교체 시뮬레이터를 시작하세요.', canonical: `${SITE}/404.html`, ogImage: ogFor('og-default.png') },
    null,
  );
  fs.writeFileSync(path.join(DIST, '404.html'), notFoundHtml);

  const sitemap = ['<?xml version="1.0" encoding="UTF-8"?>', '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">', ...urls.map((u) => `  <url>\n    <loc>${escHtml(u.loc)}</loc>\n    <lastmod>${escHtml(u.lastmod)}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`), '</urlset>', ''].join('\n');
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);
  fs.writeFileSync(path.join(DIST, 'robots.txt'), ['User-agent: *', 'Allow: /', '', `Sitemap: ${SITE}/sitemap.xml`, ''].join('\n'));
  fs.writeFileSync(path.join(DIST, '_redirects'), ['# v16: no SPA catch-all. Every route is a real prerendered HTML file; unknown paths get dist/404.html (HTTP 404).', ''].join('\n'));

  console.log(`Prerendered ${urls.length} routes (1 home + 1 opportunities + 1 brands + ${brandIndex.brands.length} brands + 1 categories + ${categories.length} categories + 1 questions + ${urls.length - 5 - brandIndex.brands.length - categories.length} questions) + 404.html.`);
  console.log(`Wrote dist/sitemap.xml (${urls.length} URLs), dist/robots.txt, dist/_redirects (no catch-all), dist/404.html.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
