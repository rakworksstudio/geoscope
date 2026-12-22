// Build dashboards and raw-answer backdata directly from live GenRank.com API v2 responses.
//
// The static snapshot (public/data/*.json, refreshed weekly by scripts/sync_*.py) is the
// offline fallback. When the live proxy (worker/index.js or api/genrank.js) or a visitor's
// own API key is connected, these builders turn the six documented endpoints —
//   /categories/{key}/rankings, /matrix, /citations, /history, /graph,
//   /categories/{key}/questions, /questions/results, /questions/{slug}/results
// — into the exact same snapshot shape the dashboard components already read. The derived
// stats/verdict rules mirror scripts/sync_questions.py line for line.

import { VERDICT_META } from './questions.js';
import { questionVerdictCode, questionVerdictThresholds } from './decision.js';

export const MODEL_ORDER = [
  'openai/gpt-6-luna',
  'serpapi/naver-ai-overview',
  'anthropic/claude-haiku-5.5',
  'google/gemini-3.5-flash-lite',
  'serpapi/google-ai-overview',
  'serpapi/naver-ai-mode',
];

export const LIVE_ENDPOINT_PARAMS = {
  rankings: { language: 'ko', limit: '20' },
  matrix: { language: 'ko', limit: '20' },
  citations: { language: 'ko', limit: '20', urls: '5' },
  history: { language: 'ko', weeks: '12', top: '10' },
  graph: { language: 'ko', nodes: '20', domains: '10' },
};

// v5 글로벌 비교: 같은 카테고리 key를 영어(북미·글로벌) 인덱스에서 동시에 조회합니다.
// (GenRank.com API v2는 language=ko / language=en을 같은 경로에서 제공합니다.)
export const LIVE_GLOBAL_PARAMS = {
  rankings: { language: 'en', limit: '20' },
  matrix: { language: 'en', limit: '20' },
};

const cpCompare = (a, b) => {
  const x = String(a ?? '');
  const y = String(b ?? '');
  if (x < y) return -1;
  if (x > y) return 1;
  return 0;
};
const roundTo = (value, digits) => {
  const f = 10 ** digits;
  return Math.round((value + Number.EPSILON) * f) / f;
};
const nowIsoSeconds = () => new Date().toISOString().replace(/\.\d{3}Z$/, 'Z');

export function categoryUrl(key) {
  return `https://www.genrank.com/ko-kr/c/${key}`;
}

// ---------------------------------------------------------------------------
// Category dashboard snapshot (rankings + matrix + citations + history + graph)
// ---------------------------------------------------------------------------

export function buildLiveCategorySnapshot({ key, group, rankings, matrix, citations, history, graph }) {
  const cat = rankings.category || matrix.category || {};
  const nameKo = cat.name_ko || key;
  const nameEn = cat.name_en || '';
  const weekStart = rankings.week_start || null;
  const safeCitations =
    citations && typeof citations === 'object'
      ? citations
      : { week_start: null, weeks: [], answers: [], types: [], domains: [] };
  const safeHistory = history && typeof history === 'object' ? history : {};
  const safeGraph = graph && typeof graph === 'object' ? graph : {};
  const apiBase = 'https://www.genrank.com/api/v2';

  return {
    key,
    group: group || cat.name_ko || '전체',
    name_ko: nameKo,
    name_en: nameEn,
    level: cat.level ?? null,
    geo_mode: cat.geo_mode ?? null,
    week_start: weekStart,
    previous_week: rankings.previous_week ?? null,
    methodology_version: rankings.methodology_version ?? null,
    citations_week_start: safeCitations.week_start ?? null,
    matrix_window: matrix.window ?? null,
    graph_window: safeGraph.window ?? null,
    fetched_at: nowIsoSeconds(),
    source: {
      name: 'GenRank.com',
      category_url: categoryUrl(key),
      endpoints: {
        rankings: `${apiBase}/categories/${key}/rankings?language=ko&limit=20`,
        matrix: `${apiBase}/categories/${key}/matrix?language=ko&limit=20`,
        citations: `${apiBase}/categories/${key}/citations?language=ko&limit=20&urls=5`,
        history: `${apiBase}/categories/${key}/history?language=ko&weeks=12&top=10`,
        graph: `${apiBase}/categories/${key}/graph?language=ko&nodes=20&domains=10`,
      },
    },
    live: true,
    documents: { rankings, matrix, citations: safeCitations, history: safeHistory, graph: safeGraph },
  };
}

/**
 * Fetch one category's five weekly documents live (any of the 622 Korean categories).
 * @param {(path:string, params?:object)=>Promise<any>} fetchJson
 * @param {string} key
 * @param {(key:string, categoryInfo?:object)=>Promise<string>} resolveGroup
 */
export async function fetchLiveCategory(fetchJson, key, resolveGroup) {
  const enc = encodeURIComponent(key);
  const rankings = await fetchJson(`/categories/${enc}/rankings`, LIVE_ENDPOINT_PARAMS.rankings);
  if (!rankings || !Array.isArray(rankings.rankings)) {
    const err = new Error('GenRank.com 순위 응답 형식이 예상과 다릅니다.');
    err.status = 502;
    err.code = 'BAD_LIVE_RESPONSE';
    throw err;
  }
  const [matrix, citations, history, graph] = await Promise.all([
    fetchJson(`/categories/${enc}/matrix`, LIVE_ENDPOINT_PARAMS.matrix),
    fetchJson(`/categories/${enc}/citations`, LIVE_ENDPOINT_PARAMS.citations).catch(() => null),
    fetchJson(`/categories/${enc}/history`, LIVE_ENDPOINT_PARAMS.history).catch(() => null),
    fetchJson(`/categories/${enc}/graph`, LIVE_ENDPOINT_PARAMS.graph).catch(() => null),
  ]);
  if (!matrix || !Array.isArray(matrix.rows) || !Array.isArray(matrix.surfaces)) {
    const err = new Error('GenRank.com 매트릭스 응답 형식이 예상과 다릅니다.');
    err.status = 502;
    err.code = 'BAD_LIVE_RESPONSE';
    throw err;
  }
  const group = resolveGroup ? await resolveGroup(key, rankings.category) : rankings.category?.name_ko;
  return buildLiveCategorySnapshot({ key, group, rankings, matrix, citations, history, graph });
}

// ---------------------------------------------------------------------------
// v5: global (language=en) comparison document for the same category key
// ---------------------------------------------------------------------------

export function buildLiveGlobalDoc({ key, rankings, matrix }) {
  const cat = rankings.category || matrix.category || {};
  const apiBase = 'https://www.genrank.com/api/v2';
  const enc = encodeURIComponent(key);
  return {
    key,
    language: 'en',
    name_ko: cat.name_ko || key,
    name_en: cat.name_en || cat.name || key,
    level: cat.level ?? null,
    geo_mode: cat.geo_mode ?? null,
    week_start: rankings.week_start || null,
    previous_week: rankings.previous_week ?? null,
    methodology_version: rankings.methodology_version ?? null,
    matrix_window: matrix.window ?? null,
    fetched_at: nowIsoSeconds(),
    live: true,
    source: {
      name: 'GenRank.com',
      language: 'en',
      category_url: `https://www.genrank.com/en-us/c/${key}`,
      endpoints: {
        rankings: `${apiBase}/categories/${enc}/rankings?language=en&limit=20`,
        matrix: `${apiBase}/categories/${enc}/matrix?language=en&limit=20`,
      },
    },
    documents: { rankings, matrix },
  };
}

/**
 * Fetch the English (global) rankings + matrix for one category live, so the
 * "한국 vs 글로벌 AI 갭" panel works in live proxy mode for any category.
 * Throws BAD_LIVE_RESPONSE if the upstream answer is not for the English index.
 */
export async function fetchLiveGlobal(fetchJson, key) {
  const enc = encodeURIComponent(key);
  const [rankings, matrix] = await Promise.all([
    fetchJson(`/categories/${enc}/rankings`, LIVE_GLOBAL_PARAMS.rankings),
    fetchJson(`/categories/${enc}/matrix`, LIVE_GLOBAL_PARAMS.matrix),
  ]);
  const lang = rankings?.meta?.language;
  if (!rankings || !Array.isArray(rankings.rankings) || lang !== 'en') {
    const err = new Error('GenRank.com 글로벌(영어) 순위 응답 형식이 예상과 다릅니다.');
    err.status = 502;
    err.code = 'BAD_LIVE_RESPONSE';
    throw err;
  }
  if (!matrix || !Array.isArray(matrix.rows) || !Array.isArray(matrix.surfaces)) {
    const err = new Error('GenRank.com 글로벌(영어) 매트릭스 응답 형식이 예상과 다릅니다.');
    err.status = 502;
    err.code = 'BAD_LIVE_RESPONSE';
    throw err;
  }
  return buildLiveGlobalDoc({ key, rankings, matrix });
}

// ---------------------------------------------------------------------------
// Raw-answer backdata (question list -> results -> stats/verdict)
// ---------------------------------------------------------------------------

export function topEntities(resp) {
  const ents = (resp?.entities || []).filter((e) => e.name);
  if (!ents.length) return { names: [], best: null };
  const best = Math.min(...ents.map((e) => (e.rank ?? 999)));
  const names = [...new Set(ents.filter((e) => (e.rank ?? 999) === best).map((e) => e.name))].sort(cpCompare);
  return { names, best };
}

export function trimResponse(r) {
  return {
    model_id: r?.model_id ?? null,
    measured_at: r?.measured_at ?? null,
    week_start: r?.week_start ?? null,
    route: r?.route ?? null,
    status: r?.status ?? null,
    response_text: r?.response_text || '',
    entities: (r?.entities || []).map((e) => ({
      id: e.id ?? null,
      slug: e.slug ?? null,
      name: e.name ?? null,
      rank: e.rank ?? null,
      role: e.role ?? null,
    })),
    citations: (r?.citations || []).map((c) => ({
      url: c.url ?? null,
      domain: c.domain ?? null,
      title: c.title || '',
      type: c.type ?? null,
    })),
  };
}

export function trimResult(res) {
  const models = (res?.models || []).map((m) => ({
    model_id: m.model_id ?? null,
    name: m.name ?? null,
    provider: m.provider ?? null,
    weight: m.weight ?? null,
    web_search: m.web_search ?? null,
    collection: m.collection ?? null,
  }));
  const order = new Map(MODEL_ORDER.map((mid, i) => [mid, i]));
  const responses = (res?.responses || [])
    .map(trimResponse)
    .sort((a, b) => (order.get(a.model_id) ?? 99) - (order.get(b.model_id) ?? 99));
  const wantedIds = new Set();
  for (const r of responses) for (const e of r.entities) if (e.id) wantedIds.add(e.id);
  const seen = new Set();
  const entities = [];
  for (const e of res?.entities || []) {
    if (!(wantedIds.has(e.id) || e.name)) continue;
    if (seen.has(e.name)) continue;
    seen.add(e.name);
    entities.push({ id: e.id ?? null, slug: e.slug ?? null, name: e.name ?? null });
  }
  return {
    slug: res?.question?.slug ?? null,
    id: res?.question?.id ?? null,
    text: res?.question?.text ?? null,
    intent: res?.question?.intent ?? null,
    topic: res?.question?.topic ?? null,
    week_start: res?.week_start ?? null,
    methodology_version: res?.methodology_version ?? null,
    models,
    responses,
    entities,
  };
}

export function pickQuestions(qdoc, limit = 4) {
  const items = (qdoc?.questions || []).filter((q) => q.status === 'active' && q.text);
  items.sort((a, b) => {
    const sa = Number(a.rank?.score || 0);
    const sb = Number(b.rank?.score || 0);
    if (sb !== sa) return sb - sa;
    const wa = Number(a.weeks_measured || 0);
    const wb = Number(b.weeks_measured || 0);
    if (wb !== wa) return wb - wa;
    const fa = a.first_measured_week || '9999-99-99';
    const fb = b.first_measured_week || '9999-99-99';
    if (fa !== fb) return cpCompare(fa, fb);
    return cpCompare(a.slug || '', b.slug || '');
  });
  return items.slice(0, limit).map((q) => ({
    id: q.id ?? null,
    slug: q.slug,
    text: q.text,
    intent: q.intent ?? null,
    topic: q.topic ?? null,
    status: q.status,
    first_measured_week: q.first_measured_week ?? null,
    weeks_measured: q.weeks_measured ?? null,
    score: q.rank?.score ?? null,
  }));
}

export function questionStats(q) {
  const responses = (q.responses || []).filter((r) => r.model_id);
  const modelsAnswered = responses.filter((r) => String(r.response_text || '').trim()).length;
  const top1 = [];
  const perModel = [];
  const mentionModels = new Map();
  const mentionBestRank = new Map();
  let totalCitations = 0;
  const domains = new Map();
  const counts = new Map();

  for (const r of responses) {
    const mid = r.model_id;
    const te = topEntities(r);
    top1.push({ model_id: mid, names: te.names, best_rank: te.best });
    for (const nm of te.names) counts.set(nm, (counts.get(nm) || 0) + 1);

    let entityCount = 0;
    for (const e of r.entities || []) {
      const nm = e.name;
      if (!nm) continue;
      entityCount += 1;
      if (!mentionModels.has(nm)) mentionModels.set(nm, new Set());
      mentionModels.get(nm).add(mid);
      const rk = e.rank ?? 999;
      mentionBestRank.set(nm, Math.min(mentionBestRank.get(nm) ?? 999, rk));
    }
    for (const c of r.citations || []) {
      const dom = c.domain;
      if (!dom) continue;
      totalCitations += 1;
      if (!domains.has(dom)) domains.set(dom, { domain: dom, citations: 0, models: new Set(), urls: [] });
      const d = domains.get(dom);
      d.citations += 1;
      d.models.add(mid);
      const url = c.url;
      const title = c.title || '';
      if (url && !d.urls.some((u) => u.url === url)) d.urls.push({ url, title });
    }
    perModel.push({
      model_id: mid,
      status: r.status ?? null,
      top_brands: te.names,
      entity_count: entityCount,
      citation_count: (r.citations || []).length,
      text_chars: String(r.response_text || '').length,
    });
  }

  const nModels = responses.length;
  const distinctTop = counts.size;
  let pluralityName = null;
  let agreement = 0;
  if (counts.size) {
    const sorted = [...counts.entries()].sort((a, b) => b[1] - a[1] || cpCompare(a[0], b[0]));
    pluralityName = sorted[0][0];
    agreement = sorted[0][1];
  }

  const domainList = [...domains.values()].map((d) => ({
    domain: d.domain,
    citations: d.citations,
    models: d.models.size,
    urls: d.urls.slice(0, 2),
  }));
  domainList.sort((a, b) => b.models - a.models || b.citations - a.citations || cpCompare(a.domain, b.domain));
  for (const d of domainList) d.share = totalCitations ? roundTo(d.citations / totalCitations, 4) : 0;
  const topDomain = domainList[0] || null;
  const citeHhi = totalCitations
    ? Math.round(domainList.reduce((acc, d) => acc + (d.citations / totalCitations) ** 2, 0) * 10000)
    : 0;

  const mentions = [...mentionModels.entries()].map(([name, ms]) => ({
    name,
    models: ms.size,
    best_rank: mentionBestRank.get(name) ?? 999,
  }));
  mentions.sort((a, b) => b.models - a.models || a.best_rank - b.best_rank || cpCompare(a.name, b.name));

  const top1Counts = {};
  for (const [k, v] of counts) top1Counts[k] = v;

  return {
    models_answered: modelsAnswered,
    models_total: nModels,
    top1,
    top1_counts: top1Counts,
    distinct_top_brands: distinctTop,
    plurality_brand: pluralityName,
    agreement_models: agreement,
    agreement_rate: nModels ? roundTo(agreement / nModels, 3) : 0,
    total_citations: totalCitations,
    unique_domains: domainList.length,
    top_domain: topDomain,
    domains: domainList.slice(0, 8),
    cite_hhi: citeHhi,
    mentions: mentions.slice(0, 12),
    per_model: perModel,
  };
}

export function verdictFor(stats) {
  const n = stats.models_total || 6;
  const td = stats.top_domain;
  const t = questionVerdictThresholds(n);
  const code = questionVerdictCode(stats);
  if (code === 'concentrated' && td) {
    return {
      code: 'concentrated',
      label: VERDICT_META.concentrated.label,
      tone: 'bad',
      line1: `AI ${n}곳 중 ${td.models}곳이 같은 출처를 인용했습니다 — ${td.domain}.`,
      line2: `이 질문의 인용 ${stats.total_citations}건 중 ${td.citations}건(${Math.round(td.share * 100)}%)이 ${td.domain}에서 나왔습니다.`,
    };
  }
  if (code === 'agreed') {
    return {
      code: 'agreed',
      label: VERDICT_META.agreed.label,
      tone: 'good',
      line1: `AI ${n}곳 중 ${stats.agreement_models}곳이 같은 브랜드를 1순위로 꼽았습니다.`,
      line2: `1순위 브랜드: ${stats.plurality_brand} (AI ${stats.agreement_models}곳). 1순위로 지목된 브랜드는 모두 ${stats.distinct_top_brands}종입니다.`,
    };
  }
  return {
    code: 'split',
    label: VERDICT_META.split.label,
    tone: 'warn',
    line1: `AI ${n}곳이 1순위로 꼽은 브랜드는 모두 ${stats.distinct_top_brands}종입니다.`,
    line2: `가장 많이 1순위로 지목된 브랜드는 ${stats.plurality_brand} — ${stats.agreement_models}곳에 그쳤습니다.`,
  };
}

export function buildLiveQuestionsDoc({ key, group, listResponse, resultsBySlug, fetchedAt }) {
  const picks = pickQuestions(listResponse);
  const qmeta = new Map(picks.map((p) => [p.slug, p]));
  const catInfo = listResponse?.category || {};
  const trimmed = [];
  for (const pick of picks) {
    const res = resultsBySlug.get(pick.slug);
    if (!res) continue;
    const tq = trimResult(res);
    const merge = qmeta.get(pick.slug) || {};
    tq.intent = tq.intent || merge.intent || null;
    tq.first_measured_week = merge.first_measured_week ?? null;
    tq.weeks_measured = merge.weeks_measured ?? null;
    tq.question_score = merge.score ?? null;
    const stats = questionStats(tq);
    tq.stats = stats;
    tq.verdict = verdictFor(stats);
    trimmed.push(tq);
  }
  if (!trimmed.length) return null;
  const week = trimmed[0].week_start || null;
  return {
    key,
    group: group || catInfo.name_ko || '전체',
    name_ko: catInfo.name_ko || key,
    name_en: catInfo.name_en || null,
    week_start: week,
    methodology_version: trimmed[0].methodology_version || null,
    fetched_at: fetchedAt || nowIsoSeconds(),
    live: true,
    source: {
      name: 'GenRank.com',
      category_url: categoryUrl(key),
      question_url: 'https://www.genrank.com/ko-kr/q/{slug}',
      endpoints: {
        questions: `https://www.genrank.com/api/v2/categories/${key}/questions?language=ko&limit=50`,
        results: 'https://www.genrank.com/api/v2/questions/{slug}/results?language=ko',
      },
    },
    questions: trimmed,
  };
}

/**
 * Fetch the raw-answer backdata for one category live (any category, not just the 15
 * collected in the static snapshot): /categories/{key}/questions -> /questions/results
 * (bulk) -> /questions/{slug}/results for anything the bulk call missed.
 */
export async function fetchLiveQuestionsDoc(fetchJson, key, resolveGroup) {
  const enc = encodeURIComponent(key);
  const listResponse = await fetchJson(`/categories/${enc}/questions`, { language: 'ko', limit: '50' });
  const picks = pickQuestions(listResponse);
  if (!picks.length) return null;
  const slugs = picks.map((p) => p.slug);
  const resultsBySlug = new Map();

  try {
    const bulk = await fetchJson('/questions/results', { slugs: slugs.join(','), language: 'ko' });
    for (const res of bulk?.results || []) {
      const slug = res?.question?.slug;
      if (slug) resultsBySlug.set(slug, res);
    }
  } catch {
    // fall through to per-question results
  }
  const missing = slugs.filter((slug) => !resultsBySlug.has(slug));
  for (const slug of missing) {
    try {
      const res = await fetchJson(`/questions/${encodeURIComponent(slug)}/results`, { language: 'ko' });
      resultsBySlug.set(slug, res);
    } catch {
      // skip a single failed question; the rest still render
    }
  }
  if (!resultsBySlug.size) {
    const err = new Error('GenRank.com 원문 답변을 불러오지 못했습니다.');
    err.status = 502;
    err.code = 'BAD_LIVE_RESPONSE';
    throw err;
  }
  const group = resolveGroup ? await resolveGroup(key, listResponse.category) : listResponse.category?.name_ko;
  return buildLiveQuestionsDoc({ key, group, listResponse, resultsBySlug });
}
