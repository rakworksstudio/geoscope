#!/usr/bin/env node
// GeoScope v11 — real static site generation after `vite build`.
//
// Builds the React SSR bundle once, then writes:
//   dist/index.html                         home (real content inside #root)
//   dist/c/{category}/index.html            42 category pages
//   dist/q/{question}/index.html            166 unique question pages
//   dist/sitemap.xml, dist/robots.txt
// Every page gets a unique <title>, meta description, canonical, og:title/description/image/url,
// and meaningful first-HTML content (no empty SPA shell).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build as viteBuild } from 'vite';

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

function summarize(records) {
  const status = { alive: 0, dead: 0, blocked: 0, timeout: 0, error: 0, invalid: 0 };
  const freshness = { fresh: 0, caution: 0, old: 0, unknown: 0 };
  for (const r of records) {
    if (!r) continue;
    status[r.status] = (status[r.status] || 0) + 1;
    freshness[r.freshness in freshness ? r.freshness : 'unknown'] += 1;
  }
  const down = status.blocked + status.timeout + status.error + status.invalid;
  return { checked: records.length, status, freshness, down };
}

function headBlock({ title, description, canonical, ogImage, ogType = 'website' }) {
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

  function assemble(route, data, seo) {
    const body = renderStaticPage({ route, data });
    let html = template;
    if (seoMatch) {
      html = html.replace(seoMatch[0], `<!--seo:start-->\n    ${headBlock(seo)}\n    <!--seo:end-->`);
    }
    const placeholder = '<div id="root"><!--app-html--></div>';
    if (html.includes(placeholder)) {
      html = html.replace(placeholder, `<div id="root">${body}</div>`);
    } else {
      html = html.replace(/<div id="root">[\s\S]*?<\/div>(?=\s*<script)/, `<div id="root">${body}</div>`);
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

  // Home
  const st = summary.totals.status;
  const down = st.blocked + st.timeout + st.error + st.invalid;
  const risk = summary.freshnessOfAlive.old + down + st.dead;
  const p1 = ((risk / summary.totals.checked) * 100).toFixed(1);
  const p2 = ((summary.freshnessOfAlive.old / (summary.freshnessOfAlive.fresh + summary.freshnessOfAlive.caution + summary.freshnessOfAlive.old)) * 100).toFixed(1);
  const homeTitle = '인용 유통기한 — AI가 추천 근거로 댄 인용 3건 중 1건은 지금 열리지 않거나 낡았습니다';
  const homeDesc = `AI 6곳이 추천 근거로 댄 인용 URL ${summary.totals.uniqueUrls.toLocaleString('ko-KR')}개를 실제 HTTP로 실측했습니다. ${risk.toLocaleString('ko-KR')}개(${p1}%)가 접근 차단·응답 없음·오류·죽은 링크이거나 18개월 넘은 오래된 글. 날짜를 확인한 정상 페이지 중 오래됨 ${p2}%. 내 URL도 1초 만에 검진.`;
  const homeHtml = assemble(
    { name: 'home' },
    { meta, summary, categories, distribution },
    {
      title: homeTitle,
      description: homeDesc,
      canonical: `${SITE}/`,
      ogImage: `${SITE}/og/og-default.png`,
      ogType: 'website',
    },
  );
  writeRoute('/', homeHtml);

  // Category pages
  const urls = [{ loc: `${SITE}/`, lastmod: String(summary.checkedAt || '').slice(0, 10), priority: '1.0' }];
  for (const c of categories) {
    const detail = readJson(path.join(DATA, 'audit', `${c.key}.json`));
    const recs = Object.values(detail.records || {});
    const s = summarize(recs);
    const aliveOld = recs.filter((r) => r.status === 'alive' && r.freshness === 'old').length;
    const title = `${c.name_ko} AI 인용 출처 유통기한 — 오래됨 ${aliveOld} · 죽음·차단 ${s.down} | 인용 유통기한`;
    const desc = `${c.name_ko} 질문 ${detail.questions.length}개의 AI 6곳 답변에서 인용된 URL ${detail.summary.uniqueUrls}개를 실제 HTTP로 검진했습니다. 정상 ${s.status.alive} · 오래됨(18개월+) ${aliveOld} · 죽은 링크 ${s.status.dead} · 차단·무응답 ${s.down}. 측정 주 ${detail.week_start}.`;
    const html = assemble(
      { name: 'category', key: c.key },
      { meta, detail },
      {
        title,
        description: desc,
        canonical: `${SITE}/c/${c.key}/`,
        ogImage: ogPathFor(c.key),
        ogType: 'website',
      },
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
      const qDesc = `AI 6곳이 “${shorten(q.text, 46)}” 답변에서 인용한 URL ${qs.checked}개를 실제 HTTP로 검진했습니다. 정상 ${qs.status.alive} · 오래됨 ${aliveFresh.old} · 주의 ${aliveFresh.caution} · 최신 ${aliveFresh.fresh} · 죽은 링크 ${qs.status.dead} · 날짜 미상 ${aliveFresh.unknown}.`;
      const qHtml = assemble(
        { name: 'question', slug: q.slug },
        { meta, detail, question: q },
        {
          title: qTitle,
          description: qDesc,
          canonical: `${SITE}/q/${q.slug}/`,
          ogImage: ogPathFor(c.key),
          ogType: 'article',
        },
      );
      writeRoute(`/q/${q.slug}/`, qHtml);
      urls.push({ loc: `${SITE}/q/${q.slug}/`, lastmod: String(detail.checkedAt || '').slice(0, 10), priority: '0.7' });
    }
  }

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

  // Cloudflare Pages SPA fallback for non-prerendered paths (static files take precedence).
  fs.writeFileSync(path.join(DIST, '_redirects'), '/* /index.html 200\n');

  console.log(`Prerendered ${urls.length} routes (1 home + ${categories.length} categories + ${urls.length - 1 - categories.length} unique questions).`);
  console.log(`Wrote dist/sitemap.xml (${urls.length} URLs), dist/robots.txt, dist/_redirects.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
