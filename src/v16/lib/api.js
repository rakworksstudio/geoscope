// GeoScope v16 — static snapshot loaders (public/data/*). Live GenRank.com API calls live in live.js.

const cache = new Map();

async function fetchJson(path) {
  const res = await fetch(path, { cache: 'no-cache' });
  if (res.status === 404) {
    const err = new Error(`not found: ${path}`);
    err.status = 404;
    throw err;
  }
  if (!res.ok) {
    const err = new Error(`HTTP ${res.status}: ${path}`);
    err.status = res.status >= 500 ? 'server' : res.status;
    throw err;
  }
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('text/html')) {
    const err = new Error(`not found (html fallback): ${path}`);
    err.status = 404;
    throw err;
  }
  try {
    return await res.json();
  } catch {
    const err = new Error(`invalid json: ${path}`);
    err.status = 404;
    throw err;
  }
}

export function loadCached(key, loader) {
  if (!cache.has(key)) {
    const p = loader().catch((err) => {
      cache.delete(key);
      throw err;
    });
    cache.set(key, p);
  }
  return cache.get(key);
}

const get = (url) => () => fetchJson(url);

export const loadSummary = () => loadCached('summary', get('/data/audit/summary.json'));
export const loadCategoriesIndex = () => loadCached('categories-index', get('/data/audit/categories-index.json'));
export const loadQuestionsIndex = () => loadCached('questions-index', get('/data/audit/questions-index.json'));
export const loadOpportunities = () => loadCached('opportunities', get('/data/audit/opportunities.json'));
export const loadDiscoveries = () => loadCached('discoveries', get('/data/audit/discoveries.json'));
// v21 — 「AI 답변 유통기한 스티커」 per-question stamps + half-life/zombie facts (build_v21_stamp.mjs).
export const loadStamps = () => loadCached('stamps', get('/data/audit/stamps.json'));
// v18 — the pre-computed real comparison rendered into the static home page HTML.
export const loadDemoComparison = () => loadCached('demo-comparison', get('/data/audit/demo-comparison.json'));
// v19 — real weekly citation diff (2026-12-20 snapshot vs live 2026-12-27 week), built by scripts/build_v19_weekly.mjs.
export const loadWeeklyDiff = () => loadCached('weekly-diff', get('/data/audit/weekly-diff.json'));
// v17 — compact palette / receipt-gap index (questions · brands · categories · gap), built from the audit.
export const loadSearchIndex = () => loadCached('search-index', get('/data/audit/search-index.json'));
export const loadBrandIndex = () => loadCached('brand-index', get('/data/audit/brand-index.json'));
export const loadBrandsList = () => loadCached('brands-list', get('/data/audit/brands-list.json'));
export const loadDistribution = () => loadCached('distribution', get('/data/audit/distribution.json'));

export function loadCategoryDetail(key) {
  return loadCached(`category:${key}`, () => fetchJson(`/data/audit/${encodeURIComponent(key)}.json`));
}

export async function loadQuestionPage(slug) {
  const index = await loadQuestionsIndex();
  const hit = (index.questions || []).find((q) => q.slug === slug);
  if (!hit) {
    const err = new Error(`not found: question ${slug}`);
    err.status = 404;
    throw err;
  }
  const [detail, qdoc] = await Promise.all([
    loadCategoryDetail(hit.categoryKey),
    loadCached(`questions-doc:${hit.categoryKey}`, () => fetchJson(`/data/questions/${encodeURIComponent(hit.categoryKey)}.json`)),
  ]);
  const question = (qdoc.questions || []).find((q) => q.slug === slug);
  if (!question) {
    const err = new Error(`not found: question ${slug}`);
    err.status = 404;
    throw err;
  }
  return { detail, question };
}

export async function loadBrandPage(domain) {
  const idx = await loadBrandIndex();
  const brand = (idx.brands || []).find((b) => b.domain === domain);
  if (!brand) {
    const err = new Error(`not found: brand ${domain}`);
    err.status = 404;
    throw err;
  }
  return { brand, totalDomains: idx.totalDomains, weekStart: idx.week_start };
}
