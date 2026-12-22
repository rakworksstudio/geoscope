// GeoScope — GenRank.com API v2 safe proxy core.
//
// Shared by the two zero-config free serverless entry points in this repository:
//   - worker/index.js  (Cloudflare Worker)
//   - api/genrank.js   (Vercel Edge Function)
//
// What it does
//   1. GET only. Accepts either `?path=/categories/...` (canonical, works on every host)
//      or a sub-path such as `/api/genrank/categories/...` (Cloudflare Worker route).
//   2. Whitelists the GenRank.com API v2 paths GeoScope actually reads (categories,
//      per-category rankings/matrix/citations/history/graph/questions, question results,
//      models, sources) and whitelists every forwarded query parameter.
//   3. Adds the GenRank.com API key server-side from the GENRANK_API_KEY environment
//      variable (or an optional per-request `X-GenRank-Api-Key` header for a visitor who
//      wants to use their own key). The key is never echoed, logged, or cached.
//   4. Marks successful responses `Cache-Control: public, s-maxage=86400,
//      stale-while-revalidate=604800` because GenRank.com measurements are weekly: the edge
//      keeps them fresh for 24 hours and serves them stale for up to 7 days while revalidating.
//      The Cloudflare Worker additionally keeps a copy in the Workers Cache API when available.
//   5. 429 protection (weekly-quota friendly):
//        - concurrent identical requests are coalesced into one upstream fetch (in-flight map),
//        - after an upstream 429 a short global cooldown stops further upstream calls,
//        - while rate-limited (or when upstream answers 429) the last successful response for
//          that exact URL is served with `X-Proxy-Cache: STALE` + `X-Proxy-Upstream-Status: 429`
//          instead of failing the visitor's page.
//   6. Returns JSON errors with a stable `code` (400/405/429/500/502) and neon-CORS headers.
//
// This file has no runtime-specific imports, so it runs unchanged in Workers, Vercel Edge
// and Node.js (used by scripts/test_proxy.mjs).

export const UPSTREAM_BASE = 'https://www.genrank.com/api/v2';
// Weekly data: fresh for 24h at the edge, then revalidated in the background for up to 7 days.
export const CACHE_CONTROL = 'public, s-maxage=86400, stale-while-revalidate=604800';
export const STALE_RETENTION_SECONDS = 7 * 24 * 3600;
export const HEALTH_SERVICE = 'geoscope-genrank-proxy';
export const RATE_LIMIT_DEFAULT_RETRY_SECONDS = 15;
export const RATE_LIMIT_MAX_COOLDOWN_SECONDS = 60;
const STALE_MEMORY_LIMIT = 200;

const KEY_PARAM_RE = /^[a-z0-9][a-z0-9-]{0,79}$/;
const QUESTION_SLUG_RE = /^[A-Za-z0-9가-힣._%-]{1,120}$/;

// Whitelisted GET paths (after the optional /api/genrank or /v2 prefix is stripped).
export const ALLOWED_ROUTES = [
  /^\/categories$/,
  /^\/categories\/[a-z0-9][a-z0-9-]{0,79}$/,
  /^\/categories\/[a-z0-9][a-z0-9-]{0,79}\/(rankings|matrix|citations|history|graph|questions)$/,
  /^\/questions\/results$/,
  /^\/questions\/[A-Za-z0-9가-힣._%-]{1,120}\/results$/,
  /^\/models$/,
  /^\/sources$/,
];

// Whitelisted query parameters and their accepted value shapes.
export const ALLOWED_QUERY = {
  language: (v) => v === 'ko' || v === 'en',
  scope: (v) => v === 'national' || v === 'regional',
  limit: (v) => /^\d{1,4}$/.test(v),
  offset: (v) => /^\d{1,5}$/.test(v),
  q: (v) => v.length >= 1 && v.length <= 100,
  week: (v) => /^\d{4}-\d{2}-\d{2}$/.test(v),
  weeks: (v) => /^\d{1,3}$/.test(v),
  top: (v) => /^\d{1,2}$/.test(v),
  nodes: (v) => /^\d{1,3}$/.test(v),
  min_answers: (v) => /^\d{1,2}$/.test(v),
  domains: (v) => /^\d{1,2}$/.test(v),
  urls: (v) => /^\d{1,2}$/.test(v),
  slugs: (v) =>
    v.length > 0 &&
    v.length <= 2000 &&
    v.split(',').length <= 50 &&
    v.split(',').every((s) => /^[A-Za-z0-9가-힣._-]{1,120}$/.test(s)),
  updated_since: (v) => !Number.isNaN(Date.parse(v)),
};

// ---------- isolate-level resilience state (coalescing · stale-if-429 · cooldown) ----------
const inflightUpstream = new Map(); // cacheKeyUrl -> Promise<UpstreamResult>
const staleMemory = new Map(); // cacheKeyUrl -> { bodyText, contentType, status, storedAt }
let upstreamCooldownUntil = 0;

/** Test helper: reset in-memory coalescing, stale and 429 cooldown state. */
export function resetProxyStateForTests() {
  inflightUpstream.clear();
  staleMemory.clear();
  upstreamCooldownUntil = 0;
}

export function isAllowedPath(subpath) {
  if (typeof subpath !== 'string') return false;
  if (!subpath.startsWith('/') || subpath.length > 200) return false;
  if (subpath.includes('..') || subpath.includes('//') || subpath.includes('\\')) return false;
  if (/[?#\u0000-\u001f]/.test(subpath)) return false;
  if (!ALLOWED_ROUTES.some((re) => re.test(subpath))) return false;
  const m = subpath.match(/^\/questions\/([^/]+)\/results$/);
  if (m && !QUESTION_SLUG_RE.test(m[1])) return false;
  return true;
}

function corsHeaders(origin) {
  const allowed = (origin || '*').trim() || '*';
  return {
    'Access-Control-Allow-Origin': allowed,
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-GenRank-Api-Key',
    'Access-Control-Max-Age': '86400',
    'Access-Control-Expose-Headers':
      'X-Proxy-Cache, X-Proxy-Stale, X-Proxy-Upstream-Status, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-Quota-Day-Remaining, X-Quota-Month-Remaining, X-Quota-Remaining',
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

function errorResponse(status, code, message, origin, extraHeaders = {}) {
  return jsonResponse(
    status,
    { error: message, code },
    { 'Cache-Control': 'no-store', ...corsHeaders(origin), ...extraHeaders },
  );
}

function safeDecode(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/**
 * Read the proxy target and forwarded query parameters from the incoming request.
 * Returns { health: true } or { subpath, query: URLSearchParams } or { error }.
 */
function parseTarget(request) {
  let url;
  try {
    url = new URL(request.url);
  } catch {
    return { error: { status: 400, code: 'BAD_REQUEST', message: 'Invalid request URL.' } };
  }

  const healthParam = url.searchParams.get('health');
  if (healthParam === '1' || healthParam === 'true') return { health: true };

  let subpath = url.searchParams.get('path');
  if (subpath === null) {
    const decoded = safeDecode(url.pathname) ?? url.pathname;
    let path = decoded;
    path = path.replace(/^\/api\/genrank(?=\/|$)/, '');
    path = path.replace(/^\/v2(?=\/|$)/, '');
    if (path === '' || path === '/') {
      return { error: { status: 400, code: 'PATH_REQUIRED', message: 'Use ?path=/categories/... or /api/genrank/categories/...' } };
    }
    if (path === '/health' || path === '/healthz') return { health: true };
    subpath = path;
  }
  if (!subpath.startsWith('/')) {
    return {
      error: {
        status: 400,
        code: 'PATH_NOT_ALLOWED',
        message: 'The path parameter must start with / and be on the GenRank.com API v2 whitelist.',
      },
    };
  }

  if (!isAllowedPath(subpath)) {
    return {
      error: {
        status: 400,
        code: 'PATH_NOT_ALLOWED',
        message: 'This path is not in the GenRank.com API v2 proxy whitelist.',
      },
    };
  }

  const query = new URLSearchParams();
  const seen = new Set();
  for (const [key, value] of url.searchParams.entries()) {
    if (key === 'path' || key === 'health') continue;
    if (!(key in ALLOWED_QUERY)) {
      return {
        error: { status: 400, code: 'QUERY_NOT_ALLOWED', message: `Query parameter "${key}" is not allowed by the proxy whitelist.` },
      };
    }
    if (seen.has(key)) {
      return { error: { status: 400, code: 'DUPLICATE_QUERY', message: `Query parameter "${key}" is repeated.` } };
    }
    seen.add(key);
    if (!ALLOWED_QUERY[key](value)) {
      return { error: { status: 400, code: 'INVALID_QUERY', message: `Query parameter "${key}" has an invalid value.` } };
    }
    query.set(key, value);
  }
  if (!query.has('language')) query.set('language', 'ko');
  return { subpath, query };
}

function readAuthKey(request, env) {
  const headerKey = request.headers.get('x-genrank-api-key');
  if (headerKey !== null && headerKey.trim() !== '') {
    const trimmed = headerKey.trim();
    if (!/^grk_[A-Za-z0-9_-]{8,}$/.test(trimmed)) {
      return { error: { status: 400, code: 'INVALID_API_KEY', message: 'X-GenRank-Api-Key must be a GenRank.com API key.' } };
    }
    return { key: trimmed, source: 'request' };
  }
  const envKey = String(env?.GENRANK_API_KEY || '').trim();
  if (envKey) return { key: envKey, source: 'env' };
  return { key: '', source: 'none' };
}

const UPSTREAM_PASSTHROUGH_HEADERS = [
  'retry-after',
  'x-ratelimit-limit',
  'x-ratelimit-remaining',
  'x-ratelimit-reset',
  'x-quota-day-remaining',
  'x-quota-month-remaining',
  'x-quota-remaining',
  'x-quota-limit',
  'x-quota-month-limit',
];

function pickUpstreamHeaders(headers) {
  const out = {};
  if (!headers) return out;
  for (const h of UPSTREAM_PASSTHROUGH_HEADERS) {
    const v = headers.get(h);
    if (v) out[h] = v;
  }
  return out;
}

/** Parse Retry-After (delta-seconds or HTTP date) into seconds, clamped. */
export function parseRetryAfterSeconds(value, fallback = RATE_LIMIT_DEFAULT_RETRY_SECONDS) {
  if (value === null || value === undefined) return fallback;
  const raw = String(value).trim();
  if (!raw) return fallback;
  const n = Number(raw);
  if (Number.isFinite(n) && n > 0) return Math.min(120, Math.ceil(n));
  const t = Date.parse(raw);
  if (!Number.isNaN(t)) return Math.min(120, Math.max(1, Math.ceil((t - Date.now()) / 1000)));
  return fallback;
}

function staleKeyUrl(cacheKeyUrl) {
  return `${cacheKeyUrl}&__geoscope_stale=1`;
}

function rememberStale(cacheKeyUrl, rec) {
  if (staleMemory.has(cacheKeyUrl)) staleMemory.delete(cacheKeyUrl);
  staleMemory.set(cacheKeyUrl, rec);
  while (staleMemory.size > STALE_MEMORY_LIMIT) {
    const oldest = staleMemory.keys().next().value;
    staleMemory.delete(oldest);
  }
}

async function readStale(cache, cacheKeyUrl, nowMs) {
  const mem = staleMemory.get(cacheKeyUrl);
  if (mem) {
    if (nowMs - mem.storedAt <= STALE_RETENTION_SECONDS * 1000) return mem;
    staleMemory.delete(cacheKeyUrl);
  }
  if (cache) {
    try {
      const hit = await cache.match(new Request(staleKeyUrl(cacheKeyUrl), { method: 'GET' }));
      if (hit) {
        const bodyText = await hit.text();
        const contentType = hit.headers.get('content-type') || 'application/json; charset=utf-8';
        const rec = { bodyText, contentType, status: 200, storedAt: nowMs };
        rememberStale(cacheKeyUrl, rec);
        return rec;
      }
    } catch {
      // Cache API is best-effort; fall through.
    }
  }
  return null;
}

function staleResponse(stale, origin, upstreamStatus, retryAfter) {
  const headers = {
    'Content-Type': stale.contentType || 'application/json; charset=utf-8',
    // Short freshness so the edge asks upstream again soon after a 429.
    'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=600',
    'X-Proxy-Cache': 'STALE',
    'X-Proxy-Stale': '1',
    'X-Content-Type-Options': 'nosniff',
    ...corsHeaders(origin),
  };
  if (upstreamStatus) headers['X-Proxy-Upstream-Status'] = String(upstreamStatus);
  if (retryAfter) headers['Retry-After'] = String(retryAfter);
  return new Response(stale.bodyText, { status: 200, headers });
}

/**
 * One upstream fetch, normalised into a plain result object so it can be shared by
 * coalesced waiters and replayed into independent Response bodies.
 * @returns {Promise<{ok:boolean,status:number,bodyText:string,contentType:string,headers:object}>}
 */
async function fetchUpstream(upstreamUrl, key, fetchImpl) {
  let upstreamRes;
  try {
    upstreamRes = await fetchImpl(upstreamUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${key}`,
        Accept: 'application/json',
        'User-Agent': 'geoscope-genrank-proxy/1.0',
      },
    });
  } catch {
    return {
      ok: false,
      status: 502,
      bodyText: JSON.stringify({ error: 'Could not reach the GenRank.com API.', code: 'UPSTREAM_UNREACHABLE' }),
      contentType: 'application/json; charset=utf-8',
      headers: {},
    };
  }
  let bodyText = '';
  try {
    bodyText = await upstreamRes.text();
  } catch {
    bodyText = '';
  }
  const contentType = upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8';
  const headers = pickUpstreamHeaders(upstreamRes.headers);
  if (!upstreamRes.ok && !bodyText) {
    bodyText = JSON.stringify({ error: 'GenRank.com API error', code: 'UPSTREAM_ERROR' });
  }
  return { ok: upstreamRes.ok, status: upstreamRes.status, bodyText, contentType, headers };
}

/**
 * Handle one proxy request.
 *
 * @param {Request} request Web-standard Request (Workers / Vercel Edge / Node 18+).
 * @param {object} [options]
 * @param {object} [options.env]              { GENRANK_API_KEY, ALLOWED_ORIGIN }
 * @param {string} [options.upstreamBase]     override for tests (default UPSTREAM_BASE)
 * @param {Function} [options.fetchImpl]      fetch implementation (default global fetch)
 * @param {object} [options.cache]            Cloudflare Cache API instance (caches.default) or compatible
 * @param {Function} [options.waitUntil]      ctx.waitUntil wrapper for background cache.put
 * @param {Function} [options.now]            clock override for tests
 * @returns {Promise<Response>}
 */
export async function handleProxyRequest(request, options = {}) {
  const env = options.env || {};
  const origin = env.ALLOWED_ORIGIN || '*';
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const upstreamBase = options.upstreamBase || UPSTREAM_BASE;
  const cache = options.cache || null;
  const waitUntil = options.waitUntil || null;
  const nowMs = options.now ? options.now() : Date.now();

  const method = String(request.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: corsHeaders(origin) });
  }
  if (method !== 'GET') {
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Only GET is allowed by this proxy.', origin, { Allow: 'GET, OPTIONS' });
  }

  const target = parseTarget(request);
  if (target.error) return errorResponse(target.error.status, target.error.code, target.error.message, origin);

  const auth = readAuthKey(request, env);
  if (auth.error) return errorResponse(auth.error.status, auth.error.code, auth.error.message, origin);

  if (target.health) {
    const configured = Boolean(auth.key);
    const body = {
      ok: true,
      service: HEALTH_SERVICE,
      configured,
      auth_source: auth.source,
      cache: CACHE_CONTROL,
      time: new Date(nowMs).toISOString(),
    };
    return jsonResponse(200, body, { 'Cache-Control': 'no-store', ...corsHeaders(origin) });
  }

  if (!auth.key) {
    return errorResponse(
      500,
      'SERVER_NOT_CONFIGURED',
      'GENRANK_API_KEY is not set on the proxy. Add the environment variable (and redeploy) or send a GenRank API key in X-GenRank-Api-Key.',
      origin,
    );
  }

  const qs = target.query.toString();
  let upstreamUrl;
  try {
    const base = upstreamBase.endsWith('/') ? upstreamBase.slice(0, -1) : upstreamBase;
    const u = new URL(base);
    u.pathname = `${u.pathname.replace(/\/$/, '')}${target.subpath}`;
    u.search = qs;
    upstreamUrl = u.toString();
  } catch {
    return errorResponse(500, 'BAD_UPSTREAM', 'Proxy upstream configuration is invalid.', origin);
  }

  // Workers Cache API path (only for the server-side key, so per-user keys are not shared).
  const cacheKeyUrl = `${new URL(upstreamUrl).origin}/__geoscope_proxy_cache${target.subpath}?${qs}`;
  const cacheKey = new Request(cacheKeyUrl, { method: 'GET' });
  const canShare = auth.source === 'env';

  if (cache && canShare) {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const headers = new Headers(hit.headers);
        for (const [k, v] of Object.entries(corsHeaders(origin))) headers.set(k, v);
        headers.set('X-Proxy-Cache', 'HIT');
        const hitText = await hit.text();
        rememberStale(cacheKeyUrl, {
          bodyText: hitText,
          contentType: hit.headers.get('content-type') || 'application/json; charset=utf-8',
          status: 200,
          storedAt: nowMs,
        });
        return new Response(hitText, { status: hit.status, headers });
      }
    } catch {
      // Cache API is best-effort; fall through to a live fetch.
    }
  }

  // 429 cooldown — don't hammer upstream while the key is rate-limited.
  if (canShare && upstreamCooldownUntil > nowMs) {
    const stale = await readStale(cache, cacheKeyUrl, nowMs);
    if (stale) {
      const retry = Math.max(1, Math.ceil((upstreamCooldownUntil - nowMs) / 1000));
      return staleResponse(stale, origin, 429, retry);
    }
    const retry = Math.max(1, Math.ceil((upstreamCooldownUntil - nowMs) / 1000));
    return errorResponse(
      429,
      'RATE_LIMITED',
      'GenRank.com API 호출 한도(429)로 잠시 요청을 보류했습니다. 잠시 후 다시 시도해 주세요.',
      origin,
      { 'Retry-After': String(retry) },
    );
  }

  // In-flight request coalescing: concurrent identical requests share one upstream call.
  let result;
  let coalesced = false;
  const pending = canShare ? inflightUpstream.get(cacheKeyUrl) : null;
  if (pending) {
    result = await pending;
    coalesced = true;
  } else {
    const task = fetchUpstream(upstreamUrl, auth.key, fetchImpl);
    if (canShare) inflightUpstream.set(cacheKeyUrl, task);
    try {
      result = await task;
    } finally {
      if (canShare) inflightUpstream.delete(cacheKeyUrl);
    }
  }

  // Upstream success → cache fresh + remember a stale copy for 429 fallbacks.
  if (result.ok) {
    rememberStale(cacheKeyUrl, {
      bodyText: result.bodyText,
      contentType: result.contentType,
      status: result.status,
      storedAt: nowMs,
    });
    const headers = {
      'Content-Type': result.contentType,
      'Cache-Control': CACHE_CONTROL,
      'X-Proxy-Cache': coalesced ? 'COALESCED' : 'MISS',
      'X-Content-Type-Options': 'nosniff',
      ...corsHeaders(origin),
    };
    const response = new Response(result.bodyText, { status: result.status, headers });

    if (cache && canShare) {
      try {
        const toStore = response.clone();
        const put = cache.put(cacheKey, toStore);
        if (waitUntil && put && typeof put.then === 'function') waitUntil(put);
        else if (put && typeof put.catch === 'function') put.catch(() => {});
        // Long-lived stale copy (separate key) for 429 / cooldown fallbacks in other isolates.
        const staleRes = new Response(result.bodyText, {
          status: 200,
          headers: {
            'Content-Type': result.contentType,
            'Cache-Control': `public, s-maxage=${STALE_RETENTION_SECONDS}`,
          },
        });
        const putStale = cache.put(new Request(staleKeyUrl(cacheKeyUrl), { method: 'GET' }), staleRes);
        if (waitUntil && putStale && typeof putStale.then === 'function') waitUntil(putStale);
        else if (putStale && typeof putStale.catch === 'function') putStale.catch(() => {});
      } catch {
        // ignore cache write failures
      }
    }
    return response;
  }

  // Upstream error — special handling for 429.
  const retryAfterHeader = result.headers['retry-after'];
  if (result.status === 429) {
    const wait = parseRetryAfterSeconds(retryAfterHeader, RATE_LIMIT_DEFAULT_RETRY_SECONDS);
    if (canShare) {
      upstreamCooldownUntil = Math.max(upstreamCooldownUntil, nowMs + Math.min(wait, RATE_LIMIT_MAX_COOLDOWN_SECONDS) * 1000);
    }
    const stale = await readStale(cache, cacheKeyUrl, nowMs);
    if (stale) {
      return staleResponse(stale, origin, 429, retryAfterHeader || wait);
    }
  }

  const extra = { 'Cache-Control': 'no-store', ...corsHeaders(origin), ...result.headers };
  if (result.status !== 429) {
    // Non-429 upstream errors keep Retry-After / rate-limit headers too (already in result.headers).
  }
  return new Response(result.bodyText, {
    status: result.status,
    headers: { 'Content-Type': result.contentType, ...extra },
  });
}

export default handleProxyRequest;
