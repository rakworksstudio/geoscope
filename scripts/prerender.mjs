#!/usr/bin/env node
// GeoScope v12 — real static site generation after `vite build`.
//
// Builds the React SSR bundle once, then writes:
//   dist/index.html                         home (real content inside #root + __INITIAL_DATA__)
//   dist/c/{category}/index.html            42 category pages
//   dist/q/{question}/index.html            166 unique question pages
//   dist/404.html                           404 page for unknown paths (HTTP 404, no initial data)
//   dist/sitemap.xml, dist/robots.txt, dist/_redirects
//
// Every page gets a unique <title>, meta description, canonical, og:title/description/image/url,
// meaningful first-HTML content, and the exact data it was rendered from (window.__INITIAL_DATA__
// JSON block, XSS-escaped) so the client hydrates without re-fetching or flashing "불러오는 중".

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as viteBuild } from 'vite';
import { slimRadar } from '../src/v11/radar.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'public/data');
const SITE = 'https://geoscope-21z.pages.dev';
const SSR_OUT = path.join(ROOT, '.ssr-build');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const escHtml = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');

/** JSON that is safe inside a <script type="application/json"> block (no </script> breakout). */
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

const SITE_NAME = '인용 유통기한 · GeoScope';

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
  return {
    '@type': 'WebPage',
    '@id': `${canonical}#webpage`,
    url: canonical,
    name: title,
    description,
    inLanguage: 'ko',
    isPartOf: { '@id': `${SITE}/#website` },
    ...extra,
  };
}

function breadcrumbNode(items) {
  return {
    '@type': 'BreadcrumbList',
    itemListElement: items.map((it, i) => ({ '@type': 'ListItem', position: i + 1, name: it.name, item: it.url })),
  };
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
    `    <meta property="og:site_name" content="인용 유통기한 · GeoScope" />`,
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

function ogPathFor(key) {
  const p = path.join(DIST, 'og', `c-${key}.png`);
  return fs.existsSync(p) ? `${SITE}/og/c-${key}.png` : `${SITE}/og/og-default.png`;
}

// v15: every question has its own share card (public/og/q-<slug>.png) so og:image changes per URL.
function ogQuestionPathFor(slug) {
  const p = path.join(DIST, 'og', `q-${slug}.png`);
  return fs.existsSync(p) ? `${SITE}/og/q-${slug}.png` : ogPathFor('default');
}

async function main() {
  if (!fs.existsSync(path.join(DIST, 'index.html'))) {
    throw new Error('dist/index.html not found — run vite build first.');
  }

  // 1) Build the SSR entry with Vite (same JSX transform + React aliases).
  await viteBuild({
    root: ROOT,
    configFile: path.join(ROOT, 'vite.config.js'),
    logLevel: 'error',
    build: {
      ssr: 'src/ssr-entry.jsx',
      outDir: '.ssr-build',
      emptyOutDir: true,
      sourcemap: false,
      rollupOptions: {
        output: { entryFileNames: 'ssr-entry.mjs' },
      },
    },
  });
  const ssr = await import(`${pathToFileURL(path.join(SSR_OUT, 'ssr-entry.mjs')).href}?t=${Date.now()}`);
  const renderStaticPage = ssr.renderStaticPage || ssr.default;

  // 2) Load every snapshot needed for static pages.
  const meta = readJson(path.join(DATA, 'meta.json'));
  const summary = readJson(path.join(DATA, 'audit/summary.json'));
  const distribution = readJson(path.join(DATA, 'audit/distribution.json'));
  const categoriesIndex = readJson(path.join(DATA, 'audit/categories-index.json'));
  const questionsIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
  const opportunities = readJson(path.join(DATA, 'audit/opportunities.json'));
  const categories = categoriesIndex.categories || [];
  // Two question slugs appear in a parent and a child category with identical responses.
  // Build one canonical page per slug, using the primary category chosen by the audit index.
  const primaryQuestionCategory = new Map((questionsIndex.questions || []).map((q) => [q.slug, q.categoryKey]));

  const template = fs.readFileSync(path.join(DIST, 'index.html'), 'utf8');
  let seoMatch = /<!--seo:start-->[\s\S]*?<!--seo:end-->/.exec(template);
  if (!seoMatch) {
    // Vite should preserve comments, but tolerate a stripped head in future versions.
    seoMatch = null;
  }

  function assemble(route, data, seo, initial = null) {
    const body = renderStaticPage({ route, data });
    let html = template;
    if (seoMatch) {
      html = html.replace(seoMatch[0], `<!--seo:start-->\n    ${headBlock(seo)}\n    <!--seo:end-->`);
    }
    const rootBlock = `<div id="root">${body}</div>`;
    const dataBlock = initial
      ? `${rootBlock}\n    <script id="__INITIAL_DATA__" type="application/json" data-route="${escHtml(initial.route.name)}">${serializeForScript(initial)}</script>`
      : rootBlock;
    const placeholder = '<div id="root"><!--app-html--></div>';
    if (html.includes(placeholder)) {
      html = html.replace(placeholder, dataBlock);
    } else {
      html = html.replace(/<div id="root">[\s\S]*?<\/div>(?=\s*<script)/, dataBlock);
    }
    return html;
  }

  function writeRoute(routePath, html) {
    const clean = routePath.replace(/^\/+|\/+$/g, '');
    const out = clean ? path.join(DIST, clean, 'index.html') : path.join(DIST, 'index.html');
    fs.mkdirSync(path.dirname(out), { recursive: true });
    fs.writeFileSync(out, html);
    return out;
  }

  // Home — numbers are the v12 re-measurement; unverified URLs are never counted as broken.
  const st = summary.totals.status;
  const fa = summary.freshnessOfAlive;
  const down = st.blocked + st.challenge + st.timeout + st.error + st.invalid;
  const dated = fa.fresh + fa.caution + fa.old;
  const oldPct = dated > 0 ? ((fa.old / dated) * 100).toFixed(1) : '0.0';
  const homeTitle = `인용 유통기한 — AI가 추천 근거로 댄 인용, 날짜를 확인한 ${fmt(dated)}건 중 ${fmt(fa.old)}건(${oldPct}%)은 18개월 넘은 옛 글`;
  const homeDesc = `AI 6곳이 추천 근거로 댄 인용 URL ${fmt(summary.totals.uniqueUrls)}개 중 출처 사이트 GenRank.com ${fmt(summary.totals.excluded)}개를 빼고 ${fmt(summary.totals.measured)}개를 실제 HTTP로 실측. 날짜를 확인한 정상 ${fmt(dated)}건 중 18개월 넘은 글 ${fmt(fa.old)}건(${oldPct}%), 죽은 링크 ${fmt(st.dead)}건, 차단·확인 못함 ${fmt(down)}건, 날짜 미상 ${fmt(fa.unknown)}건. 차단·확인 못함은 열리지 않는다고 세지 않습니다. 내 URL·내 질문의 인용 유통기한을 3초 안에 검진하고 조치 요약·변화 비교·CSV 내보내기로 이어집니다. 빈자리 레이더로 AI가 아직 인용 중인 죽은 링크·옛 글의 인용 자리를 탈환 브리프로 받습니다.`;
  const homeQuestions = (questionsIndex.questions || []).map((q) => ({ slug: q.slug, questionText: q.questionText, categoryName: q.categoryName, categoryKey: q.categoryKey, measured: q.measured }));
  const homeRadar = slimRadar(opportunities, 6, 8);
  const homeHtml = assemble(
    { name: 'home' },
    { meta, summary, categories, distribution, questions: homeQuestions, radar: homeRadar },
    {
      title: homeTitle,
      description: homeDesc,
      canonical: `${SITE}/`,
      ogImage: `${SITE}/og/og-default.png`,
      ogType: 'website',
      jsonLd: [webpageNode({ canonical: `${SITE}/`, title: homeTitle, description: homeDesc, extra: { about: { '@type': 'Thing', name: 'AI 추천 답변 인용 출처의 생존·유통기한과 빈자리' } } })],
    },
    { route: { name: 'home', key: 'home' }, meta, data: { summary, categories, distribution, questions: homeQuestions, radar: homeRadar } },
  );
  writeRoute('/', homeHtml);

  // v15 — 「빈자리 레이더」 (/opportunities/): unique title / description / og:image / canonical + JSON-LD.
  const rt = opportunities.totals;
  const oppTitle = `빈자리 레이더 — AI가 아직 인용 중인 죽은 링크 ${fmt(rt.uniqueDead)} · 18개월+ 옛 글 ${fmt(rt.uniqueOld)}, 내가 뺏을 인용 자리 | 인용 유통기한`;
  const oppDesc = `GenRank.com API v2 질문 ${fmt(rt.questions)}개·실측 ${fmt(rt.uniqueMeasured)}개 인용 URL에서 AI가 아직 죽은 링크(HTTP 404·410) ${fmt(rt.uniqueDead)}건·HTTP 5xx ${fmt(rt.uniqueErr5xx)}건·18개월 넘은 옛 글 ${fmt(rt.uniqueOld)}건을 근거로 대는 빈자리 ${fmt(rt.gapSlots)}자리(질문별)가 확인됐습니다. 질문 ${fmt(rt.withGap)}개에 빈자리 — 빈자리 순위, 경쟁 도메인, 인용 수명 곡선, 원클릭 탈환 브리프(제목·핵심 근거·발행일 신호).`;
  const oppHtml = assemble(
    { name: 'opportunities', key: 'opportunities' },
    { meta, opportunities },
    {
      title: oppTitle,
      description: oppDesc,
      canonical: `${SITE}/opportunities/`,
      ogImage: `${SITE}/og/og-opportunities.png`,
      ogType: 'website',
      jsonLd: [
        webpageNode({ canonical: `${SITE}/opportunities/`, title: oppTitle, description: oppDesc }),
        breadcrumbNode([
          { name: '인용 유통기한', url: `${SITE}/` },
          { name: '빈자리 레이더', url: `${SITE}/opportunities/` },
        ]),
      ],
    },
    { route: { name: 'opportunities', key: 'opportunities' }, meta, data: { opportunities } },
  );
  writeRoute('/opportunities/', oppHtml);

  // Category pages
  const urls = [
    { loc: `${SITE}/`, lastmod: String(summary.checkedAt || '').slice(0, 10), priority: '1.0' },
    { loc: `${SITE}/opportunities/`, lastmod: String(summary.checkedAt || '').slice(0, 10), priority: '0.9' },
  ];
  for (const c of categories) {
    const detail = readJson(path.join(DATA, 'audit', `${c.key}.json`));
    const recs = Object.values(detail.records || {});
    const s = summarize(recs);
    const aliveOld = recs.filter((r) => r.status === 'alive' && r.freshness === 'old').length;
    const title = `${c.name_ko} AI 인용 출처 유통기한 — 오래됨 ${aliveOld} · 죽음·확인 못함 ${s.status.dead + s.down} | 인용 유통기한`;
    const desc = `${c.name_ko} 질문 ${detail.questions.length}개의 AI 6곳 답변에서 인용된 URL ${detail.summary.uniqueUrls}개 중 출처 사이트 ${s.excluded}개를 빼고 실제 HTTP로 검진했습니다. 정상 ${s.status.alive} · 오래됨(18개월+) ${aliveOld} · 죽은 링크 ${s.status.dead} · 차단·확인 못함 ${s.down}. 측정 주 ${detail.week_start}.`;
    const html = assemble(
      { name: 'category', key: c.key },
      { meta, detail },
      {
        title,
        description: desc,
        canonical: `${SITE}/c/${c.key}/`,
        ogImage: ogPathFor(c.key),
        ogType: 'website',
        jsonLd: [
          webpageNode({ canonical: `${SITE}/c/${c.key}/`, title, description: desc }),
          breadcrumbNode([
            { name: '인용 유통기한', url: `${SITE}/` },
            { name: c.name_ko, url: `${SITE}/c/${c.key}/` },
          ]),
        ],
      },
      { route: { name: 'category', key: c.key }, meta, data: { detail } },
    );
    writeRoute(`/c/${c.key}/`, html);
    urls.push({ loc: `${SITE}/c/${c.key}/`, lastmod: String(detail.checkedAt || '').slice(0, 10), priority: '0.8' });

    // Question pages for this category (unique slug only; duplicates use the primary category)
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
      const qHtml = assemble(
        { name: 'question', slug: q.slug },
        { meta, detail, question: q },
        {
          title: qTitle,
          description: qDesc,
          canonical: `${SITE}/q/${q.slug}/`,
          ogImage: ogQuestionPathFor(q.slug),
          ogType: 'article',
          jsonLd: [
            webpageNode({
              canonical: `${SITE}/q/${q.slug}/`,
              title: qTitle,
              description: qDesc,
              extra: { mainEntity: { '@type': 'Question', name: q.text, text: q.text } },
            }),
            breadcrumbNode([
              { name: '인용 유통기한', url: `${SITE}/` },
              { name: c.name_ko, url: `${SITE}/c/${c.key}/` },
              { name: shorten(q.text, 36), url: `${SITE}/q/${q.slug}/` },
            ]),
          ],
        },
        { route: { name: 'question', slug: q.slug }, meta, data: { detail, question: q } },
      );
      writeRoute(`/q/${q.slug}/`, qHtml);
      urls.push({ loc: `${SITE}/q/${q.slug}/`, lastmod: String(detail.checkedAt || '').slice(0, 10), priority: '0.7' });
    }
  }

  // 404 page (served by Cloudflare Pages with HTTP 404 for any unknown path).
  // No __INITIAL_DATA__: the client renders it fresh so it can show the real requested path.
  const notFoundHtml = assemble(
    { name: 'notfound', path: '' },
    { meta },
    {
      title: '404 · 찾을 수 없는 주소 | 인용 유통기한',
      description: '요청한 주소의 검진표가 없습니다. 인용 유통기한 홈에서 AI 인용 출처의 생존·유통기한을 확인하세요.',
      canonical: `${SITE}/404.html`,
      ogImage: `${SITE}/og/og-default.png`,
      ogType: 'website',
    },
    null,
  );
  fs.writeFileSync(path.join(DIST, '404.html'), notFoundHtml);

  // sitemap.xml
  const sitemap = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls.map((u) => `  <url>\n    <loc>${escHtml(u.loc)}</loc>\n    <lastmod>${escHtml(u.lastmod)}</lastmod>\n    <priority>${u.priority}</priority>\n  </url>`),
    '</urlset>',
    '',
  ].join('\n');
  fs.writeFileSync(path.join(DIST, 'sitemap.xml'), sitemap);

  // robots.txt
  fs.writeFileSync(
    path.join(DIST, 'robots.txt'),
    ['User-agent: *', 'Allow: /', '', `Sitemap: ${SITE}/sitemap.xml`, ''].join('\n'),
  );

  // Cloudflare Pages: every valid route is a real prerendered file; unknown paths get
  // dist/404.html with HTTP 404 (the old `/* /index.html 200` SPA catch-all made unknown
  // URLs answer 200, so it was removed).
  fs.writeFileSync(
    path.join(DIST, '_redirects'),
    [
      '# v12: no SPA catch-all. Prerendered routes are real HTML files; unknown paths answer 404',
      '# with dist/404.html automatically (Cloudflare Pages behaviour).',
      '',
    ].join('\n'),
  );

  console.log(`Prerendered ${urls.length} routes (1 home + 1 opportunities + ${categories.length} categories + ${urls.length - 2 - categories.length} unique questions) + 404.html.`);
  console.log(`Wrote dist/sitemap.xml (${urls.length} URLs), dist/robots.txt, dist/_redirects (no catch-all), dist/404.html.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
