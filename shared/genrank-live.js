// GeoScope — Worker bridge to the GenRank.com API v2 (live, read-only, allowlisted).
//
// Routes (GET only):
//   /api/genrank/overview            → GenRank.com API v2  GET /runs?language=ko&weeks=2
//   /api/genrank/question?slug=<slug> → GenRank.com API v2  GET /questions/{slug}/results?language=ko
//
// Security:
//   - No open proxy: only these two fixed upstream paths are ever called. The slug is
//     validated against ^[a-z0-9][a-z0-9-]{0,120}$ and percent-encoded.
//   - GENRANK_API_KEY is read from the Worker secret env only; it is never placed in a
//     response body, header, cache entry or log. Only a slim summary of the upstream
//     answer is returned (no raw AI response text, no key).
//   - 1 h edge cache for the weekly runs meta and 6 h for a question's results
//     (Workers Cache API + in-isolate memory cache + request coalescing).
//   - Per-IP rate limit shared through the same Durable Object class the URL checker
//     uses (separate bucket `gr:{ip}`), with the rate-limit binding then memory fallback.
//   - On any upstream problem the route answers 502/503 JSON so the page falls back to
//     the v12 measured snapshot without breaking.

export const GENRANK_API_BASE = 'https://www.genrank.com/api/v2';
export const GENRANK_LIVE_SOURCE = 'GenRank.com API v2';
export const GENRANK_OVERVIEW_TTL_SECONDS = 3600;
export const GENRANK_QUESTION_TTL_SECONDS = 6 * 3600;
export const GENRANK_LIVE_RATE_LIMIT = 20; // requests per window per IP
export const GENRANK_LIVE_RATE_WINDOW_MS = 60 * 1000;
export const GENRANK_SLUG_RE = /^[a-z0-9][a-z0-9-]{0,120}$/;
const UPSTREAM_TIMEOUT_MS = 5000;
const MEMORY_CACHE_MAX = 200;

const memoryCache = new Map(); // key -> { expiresAt, payload }
const inflight = new Map(); // key -> Promise
const rateBuckets = new Map(); // ip -> { windowStart, count }

export function resetGenRankLiveState() {
  memoryCache.clear();
  inflight.clear();
  rateBuckets.clear();
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Access-Control-Expose-Headers': 'X-Live-Cache, X-RateLimit-Remaining, Retry-After',
    Vary: 'Origin',
  };
}

function jsonResponse(status, payload, extraHeaders = {}) {
  return new Response(JSON.stringify(payload), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'X-Content-Type-Options': 'nosniff',
      ...extraHeaders,
    },
  });
}

function errorResponse(status, code, message, origin, extra = {}) {
  return jsonResponse(status, { ok: false, error: message, code }, { 'Cache-Control': 'no-store', ...corsHeaders(origin), ...extra });
}

function normalizePath(pathname) {
  return String(pathname || '').replace(/\/+$/, '') || '/';
}

function clientIp(request) {
  const h = request.headers;
  return h.get('cf-connecting-ip') || (h.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown';
}

function consumeMemoryRateLimit(ip, nowMs) {
  const existing = rateBuckets.get(ip);
  if (!existing || nowMs - existing.windowStart >= GENRANK_LIVE_RATE_WINDOW_MS) {
    rateBuckets.set(ip, { windowStart: nowMs, count: 1 });
    if (rateBuckets.size > 5000) rateBuckets.delete(rateBuckets.keys().next().value);
    return { allowed: true, remaining: GENRANK_LIVE_RATE_LIMIT - 1, retryAfter: 0 };
  }
  if (existing.count >= GENRANK_LIVE_RATE_LIMIT) {
    const retryAfter = Math.max(1, Math.ceil((existing.windowStart + GENRANK_LIVE_RATE_WINDOW_MS - nowMs) / 1000));
    return { allowed: false, remaining: 0, retryAfter };
  }
  existing.count += 1;
  return { allowed: true, remaining: GENRANK_LIVE_RATE_LIMIT - existing.count, retryAfter: 0 };
}

/**
 * Per-IP rate limit for the GenRank live routes.
 *   1. env.RATE_LIMIT_DO      — Durable Object bucket `gr:{ip}` (exact, shared across isolates)
 *   2. env.CHECK_RATE_LIMITER — Cloudflare Workers Rate Limiting binding (coarse, shared)
 *   3. in-isolate memory bucket (unit tests / local dev fallback)
 */
async function consumeRateLimit(env, ip, nowMs) {
  const local = consumeMemoryRateLimit(ip, nowMs);
  const ns = env && env.RATE_LIMIT_DO;
  if (ns && typeof ns.idFromName === 'function' && typeof ns.get === 'function') {
    try {
      const stub = ns.get(ns.idFromName(`gr:${ip}`));
      const res = await stub.fetch(`https://rate-limit.internal/limit?limit=${GENRANK_LIVE_RATE_LIMIT}&period=${GENRANK_LIVE_RATE_WINDOW_MS}`);
      if (res && res.ok) {
        const verdict = await res.json();
        if (verdict && verdict.success === true) {
          const remaining = Number.isFinite(Number(verdict.remaining)) ? Math.max(0, Number(verdict.remaining)) : Math.max(0, local.remaining);
          return { allowed: true, remaining, retryAfter: 0, shared: true, exact: true };
        }
        return { allowed: false, remaining: 0, retryAfter: Math.max(1, Number(verdict?.retryAfter) || 60), shared: true, exact: true };
      }
    } catch {
      // Durable Object unavailable — fall back to the next layer.
    }
  }
  const limiter = env && env.CHECK_RATE_LIMITER;
  if (limiter && typeof limiter.limit === 'function') {
    try {
      const verdict = await limiter.limit({ key: `genrank:${ip}` });
      if (verdict && verdict.success === true) {
        return { allowed: true, remaining: Math.max(0, local.remaining), retryAfter: 0, shared: true, exact: false };
      }
      return { allowed: false, remaining: 0, retryAfter: local.retryAfter || 60, shared: true, exact: false };
    } catch {
      // Binding error — fall back to the in-isolate bucket.
    }
  }
  return { ...local, shared: false, exact: false };
}

function remember(key, payload, expiresAt) {
  if (memoryCache.has(key)) memoryCache.delete(key);
  memoryCache.set(key, { expiresAt, payload });
  while (memoryCache.size > MEMORY_CACHE_MAX) memoryCache.delete(memoryCache.keys().next().value);
}

async function readCache(cache, key, nowMs) {
  if (!cache) return null;
  try {
    const hit = await cache.match(new Request(key, { method: 'GET' }));
    if (!hit) return null;
    const payload = await hit.json();
    return payload && typeof payload === 'object' ? payload : null;
  } catch {
    return null;
  }
}

async function writeCache(cache, key, payload, ttl, waitUntil) {
  if (!cache) return;
  try {
    const stored = new Response(JSON.stringify(payload), {
      status: 200,
      headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': `public, max-age=${ttl}` },
    });
    const put = cache.put(new Request(key, { method: 'GET' }), stored);
    if (put && typeof put.catch === 'function') {
      const safe = put.catch(() => {});
      if (waitUntil) waitUntil(safe);
    }
  } catch {
    // cache is best-effort
  }
}

/** GET a fixed upstream GenRank.com API path with the Worker secret key. Never returns the key. */
async function callGenrank(fetchImpl, apiKey, apiPath, nowMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  try {
    const res = await fetchImpl(`${GENRANK_API_BASE}${apiPath}`, {
      method: 'GET',
      headers: { Authorization: `Bearer ${apiKey}`, Accept: 'application/json' },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, httpStatus: res.status, retryAfter: res.headers?.get ? res.headers.get('retry-after') : null };
    }
    const data = await res.json();
    return { ok: true, data };
  } catch (err) {
    return { ok: false, httpStatus: 0, error: err && err.name === 'AbortError' ? 'timeout' : 'network' };
  } finally {
    clearTimeout(timer);
  }
}

function summarizeRuns(data, nowMs) {
  const runs = (Array.isArray(data?.runs) ? data.runs : [])
    .filter((r) => r && typeof r === 'object')
    .map((r) => ({
    week_start: r.week_start || null,
    status: r.status || null,
    trigger_type: r.trigger_type || null,
    questions_total: Number.isFinite(Number(r.questions_total)) ? Number(r.questions_total) : null,
    questions_completed: Number.isFinite(Number(r.questions_completed)) ? Number(r.questions_completed) : null,
    completed_at: r.completed_at || null,
  }));
  const weeks = [...new Set(runs.map((r) => r.week_start).filter(Boolean))].sort().reverse();
  const latestWeek = weeks[0] || null;
  const completedOfLatest = runs
    .filter((r) => r.week_start === latestWeek && r.status === 'completed')
    .sort((a, b) => (b.questions_completed || 0) - (a.questions_completed || 0))[0];
  const edition = completedOfLatest || runs.find((r) => r.status === 'completed') || runs[0] || null;
  return {
    ok: true,
    source: GENRANK_LIVE_SOURCE,
    endpoint: '/runs?language=ko&weeks=2',
    fetchedAt: new Date(nowMs).toISOString(),
    language: 'ko',
    week_start: edition?.week_start || latestWeek,
    status: edition?.status || 'unknown',
    questions_total: edition?.questions_total ?? null,
    questions_completed: edition?.questions_completed ?? null,
    completed_at: edition?.completed_at || null,
    methodology_version: data?.meta?.methodology_version || null,
    generated_at: data?.meta?.generated_at || null,
    runs: runs.slice(0, 6),
  };
}

export const GENRANK_QUESTION_MAX_CITATIONS = 60;

function hostOfUrl(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Slim summary of GET /questions/{slug}/results?language=ko.
 * v14: also returns the citation URL list itself (url + citing models + citation title), so the
 * browser can run a live question check: API v2 citations → real HTTP check of each URL → freshness.
 * The raw AI response text is still never included.
 */
function summarizeQuestion(data, slug, nowMs) {
  const rawResponses = Array.isArray(data?.responses) ? data.responses : [];
  const responses = rawResponses.filter((r) => r && typeof r === 'object');
  const rawModels = Array.isArray(data?.models) ? data.models : [];
  const models = rawModels.filter((m) => m && typeof m === 'object');
  const names = new Map(models.map((m) => [m.model_id, m.name || m.model_id]));
  const allCitations = new Set();
  const citationMap = new Map(); // url -> { url, domain, title, models: [], count }
  const perResponse = responses.map((r) => {
    const cites = Array.isArray(r?.citations) ? r.citations.filter((c) => c && typeof c === 'object') : [];
    const modelName = names.get(r?.model_id) || r?.model_id || '';
    for (const c of cites) {
      if (!c || typeof c.url !== 'string') continue;
      allCitations.add(c.url);
      if (!/^https?:\/\//i.test(c.url)) continue;
      let entry = citationMap.get(c.url);
      if (!entry) {
        entry = {
          url: c.url.slice(0, 2048),
          domain: typeof c.domain === 'string' && c.domain ? c.domain.slice(0, 80) : hostOfUrl(c.url),
          title: typeof c.title === 'string' ? c.title.replace(/\s+/g, ' ').trim().slice(0, 140) : '',
          models: [],
          count: 0,
        };
        citationMap.set(c.url, entry);
      }
      entry.count += 1;
      if (modelName && !entry.models.includes(modelName)) entry.models.push(modelName);
    }
    return {
      model_id: r?.model_id || '',
      name: modelName,
      status: r?.status || '',
      citations: cites.length,
      measured_at: r?.measured_at || null,
    };
  });
  const citationList = [...citationMap.values()];
  return {
    ok: true,
    source: GENRANK_LIVE_SOURCE,
    endpoint: `/questions/${slug}/results?language=ko`,
    fetchedAt: new Date(nowMs).toISOString(),
    slug,
    question: data?.question?.text || '',
    question_status: data?.question?.status || '',
    week_start: data?.week_start || data?.meta?.week_start || null,
    methodology_version: data?.methodology_version || data?.meta?.methodology_version || null,
    measured_at: data?.meta?.measured_at || null,
    model_count: rawModels.length,
    response_count: rawResponses.length,
    citation_total: perResponse.reduce((n, r) => n + r.citations, 0),
    unique_citations: allCitations.size,
    citations: citationList.slice(0, GENRANK_QUESTION_MAX_CITATIONS),
    citations_truncated: citationList.length > GENRANK_QUESTION_MAX_CITATIONS,
    responses: perResponse,
  };
}

async function cachedJson({ key, ttl, cache, waitUntil, nowMs, origin, limit, build, requestUrl }) {
  // 1) in-isolate memory cache
  const mem = memoryCache.get(key);
  if (mem && mem.expiresAt > nowMs) {
    return jsonResponse(200, { ...mem.payload, cache: 'HIT' }, {
      'Cache-Control': 'public, max-age=600',
      'X-Live-Cache': 'HIT',
      'X-RateLimit-Remaining': String(limit.remaining),
      ...corsHeaders(origin),
    });
  }
  // 2) Workers Cache API
  const edge = await readCache(cache, key, nowMs);
  if (edge) {
    remember(key, edge, nowMs + ttl * 1000);
    return jsonResponse(200, { ...edge, cache: 'HIT' }, {
      'Cache-Control': 'public, max-age=600',
      'X-Live-Cache': 'HIT',
      'X-RateLimit-Remaining': String(limit.remaining),
      ...corsHeaders(origin),
    });
  }
  // 3) coalesce + build
  let payload;
  let state = 'MISS';
  const pending = inflight.get(key);
  if (pending) {
    payload = await pending;
    state = 'COALESCED';
  } else {
    const task = build();
    inflight.set(key, task);
    try {
      payload = await task;
    } finally {
      inflight.delete(key);
    }
    if (payload && payload.ok) {
      remember(key, payload, nowMs + ttl * 1000);
      await writeCache(cache, key, payload, ttl, waitUntil);
    }
  }
  if (!payload || payload.ok !== true) {
    return null;
  }
  return jsonResponse(200, { ...payload, cache: state }, {
    'Cache-Control': 'public, max-age=600',
    'X-Live-Cache': state,
    'X-RateLimit-Remaining': String(limit.remaining),
    ...corsHeaders(origin),
  });
}

/**
 * @param {Request} request
 * @param {object} options { env, fetchImpl, cache, waitUntil, now }
 */
export async function handleGenRankLiveRequest(request, options = {}) {
  let origin = '*';
  try {
    origin = (options.env && options.env.ALLOWED_ORIGIN) || '*';
  } catch {
    origin = '*';
  }
  try {
    return await handleGenRankLiveRequestInner(request, options);
  } catch (err) {
    // Never let an unexpected exception turn into a CORS-less Cloudflare 1101 page:
    // answer JSON with CORS so the page can show its snapshot fallback cleanly.
    return errorResponse(500, 'WORKER_ERROR', 'GenRank API 처리 중 오류가 났습니다. v12 실측 스냅샷을 계속 표시합니다.', origin);
  }
}

async function handleGenRankLiveRequestInner(request, options = {}) {
  const env = options.env || {};
  const origin = env.ALLOWED_ORIGIN || '*';
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const cache = options.cache || null;
  const waitUntil = options.waitUntil || null;
  const nowMs = options.now ? options.now() : Date.now();
  const url = new URL(request.url);
  const path = normalizePath(url.pathname);

  const method = String(request.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (method !== 'GET') {
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Only GET is allowed.', origin, { Allow: 'GET, OPTIONS' });
  }

  const ip = clientIp(request);
  const limit = await consumeRateLimit(env, ip, nowMs);
  if (!limit.allowed) {
    return errorResponse(429, 'RATE_LIMITED', 'GenRank API 연결 요청이 잠시 많습니다. 잠시 뒤 다시 시도해 주세요.', origin, {
      'Retry-After': String(limit.retryAfter),
      'X-RateLimit-Remaining': '0',
    });
  }

  const apiKey = env.GENRANK_API_KEY || '';
  if (!apiKey) {
    return errorResponse(503, 'GENRANK_NOT_CONFIGURED', 'GenRank API 키가 Worker에 설정되어 있지 않습니다.', origin);
  }

  if (path === '/api/genrank/overview') {
    const key = 'https://geoscope-genrank-live.internal/v2/overview';
    const res = await cachedJson({
      key,
      ttl: GENRANK_OVERVIEW_TTL_SECONDS,
      cache,
      waitUntil,
      nowMs,
      origin,
      limit,
      requestUrl: url,
      build: async () => {
        const up = await callGenrank(fetchImpl, apiKey, '/runs?language=ko&weeks=2', nowMs);
        if (!up.ok) return { ok: false, httpStatus: up.httpStatus, retryAfter: up.retryAfter, error: up.error };
        try {
          return summarizeRuns(up.data, nowMs);
        } catch (err) {
          return { ok: false, error: 'summarize', message: String(err?.message || err) };
        }
      },
    });
    if (res) return res;
    return errorResponse(502, 'GENRANK_UPSTREAM', 'GenRank.com API v2에 연결하지 못했습니다. v12 실측 스냅샷을 계속 표시합니다.', origin, {
      'X-RateLimit-Remaining': String(limit.remaining),
    });
  }

  if (path === '/api/genrank/question') {
    const slug = String(url.searchParams.get('slug') || '');
    if (!GENRANK_SLUG_RE.test(slug)) {
      return errorResponse(400, 'INVALID_SLUG', 'slug 파라미터가 올바르지 않습니다.', origin, { 'X-RateLimit-Remaining': String(limit.remaining) });
    }
    const key = `https://geoscope-genrank-live.internal/v2/question/${slug}`;
    const res = await cachedJson({
      key,
      ttl: GENRANK_QUESTION_TTL_SECONDS,
      cache,
      waitUntil,
      nowMs,
      origin,
      limit,
      requestUrl: url,
      build: async () => {
        const up = await callGenrank(fetchImpl, apiKey, `/questions/${encodeURIComponent(slug)}/results?language=ko`, nowMs);
        if (!up.ok) return { ok: false, httpStatus: up.httpStatus, retryAfter: up.retryAfter, error: up.error };
        try {
          return summarizeQuestion(up.data, slug, nowMs);
        } catch (err) {
          return { ok: false, error: 'summarize', message: String(err?.message || err) };
        }
      },
    });
    if (res) return res;
    return errorResponse(502, 'GENRANK_UPSTREAM', 'GenRank.com API v2에 연결하지 못했습니다. v12 실측 스냅샷을 계속 표시합니다.', origin, {
      'X-RateLimit-Remaining': String(limit.remaining),
    });
  }

  return errorResponse(404, 'NOT_FOUND', 'GenRank 라이브 경로는 /api/genrank/overview 와 /api/genrank/question?slug=… 두 개뿐입니다.', origin, {
    'X-RateLimit-Remaining': String(limit.remaining),
  });
}

export default handleGenRankLiveRequest;
