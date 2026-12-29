// GeoScope v11 — static snapshot loaders for the client app.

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

export const loadMeta = () => loadCached('meta', () => fetchJson('/data/meta.json'));
export const loadAuditSummary = () => loadCached('audit-summary', () => fetchJson('/data/audit/summary.json'));
export const loadAuditCategories = () => loadCached('audit-categories', () => fetchJson('/data/audit/categories-index.json'));
export const loadDistribution = () => loadCached('audit-distribution', () => fetchJson('/data/audit/distribution.json'));
export const loadQuestionIndex = () => loadCached('audit-question-index', () => fetchJson('/data/audit/questions-index.json'));
export const loadOpportunities = () => loadCached('audit-opportunities', () => fetchJson('/data/audit/opportunities.json'));
export const loadRadarDomains = () => loadCached('audit-radar-domains', () => fetchJson('/data/audit/radar-domains.json'));

export function loadCategoryDetail(key) {
  return loadCached(`audit-category:${key}`, () => fetchJson(`/data/audit/${encodeURIComponent(key)}.json`));
}

export async function loadQuestionPage(slug) {
  const index = await loadQuestionIndex();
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
