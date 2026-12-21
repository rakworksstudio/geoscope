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
//   4. Marks successful responses `Cache-Control: public, s-maxage=3600` because GenRank.com
//      measurements are weekly; the Cloudflare Worker additionally keeps a copy in the
//      Workers Cache API when available.
//   5. Returns JSON errors with a stable `code` (400/405/429/500/502) and neon-CORS headers.
//
// This file has no runtime-specific imports, so it runs unchanged in Workers, Vercel Edge
// and Node.js (used by scripts/test_proxy.mjs).

export const UPSTREAM_BASE = 'https://www.genrank.com/api/v2';
export const CACHE_CONTROL = 'public, s-maxage=3600';
export const HEALTH_SERVICE = 'geoscope-genrank-proxy';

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
    'Access-Control-Expose-Headers': 'X-Proxy-Cache, Retry-After, X-RateLimit-Limit, X-RateLimit-Remaining, X-RateLimit-Reset, X-Quota-Day-Remaining, X-Quota-Month-Remaining',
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
      time: new Date(options.now ? options.now() : Date.now()).toISOString(),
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
  if (cache && auth.source === 'env') {
    try {
      const hit = await cache.match(cacheKey);
      if (hit) {
        const headers = new Headers(hit.headers);
        for (const [k, v] of Object.entries(corsHeaders(origin))) headers.set(k, v);
        headers.set('X-Proxy-Cache', 'HIT');
        return new Response(await hit.text(), { status: hit.status, headers });
      }
    } catch {
      // Cache API is best-effort; fall through to a live fetch.
    }
  }

  let upstreamRes;
  try {
    upstreamRes = await fetchImpl(upstreamUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${auth.key}`,
        Accept: 'application/json',
        'User-Agent': 'geoscope-genrank-proxy/1.0',
      },
    });
  } catch {
    return errorResponse(502, 'UPSTREAM_UNREACHABLE', 'Could not reach the GenRank.com API.', origin);
  }

  let bodyText = '';
  try {
    bodyText = await upstreamRes.text();
  } catch {
    bodyText = '';
  }

  if (!upstreamRes.ok) {
    const extra = { 'Cache-Control': 'no-store', ...corsHeaders(origin) };
    const retryAfter = upstreamRes.headers.get('retry-after');
    if (retryAfter) extra['Retry-After'] = retryAfter;
    for (const h of ['x-ratelimit-limit', 'x-ratelimit-remaining', 'x-ratelimit-reset', 'x-quota-day-remaining', 'x-quota-month-remaining']) {
      const v = upstreamRes.headers.get(h);
      if (v) extra[h] = v;
    }
    if (!bodyText) bodyText = JSON.stringify({ error: 'GenRank.com API error', code: 'UPSTREAM_ERROR' });
    return new Response(bodyText, {
      status: upstreamRes.status,
      headers: { 'Content-Type': upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8', ...extra },
    });
  }

  const headers = {
    'Content-Type': upstreamRes.headers.get('content-type') || 'application/json; charset=utf-8',
    'Cache-Control': CACHE_CONTROL,
    'X-Proxy-Cache': 'MISS',
    'X-Content-Type-Options': 'nosniff',
    ...corsHeaders(origin),
  };
  const response = new Response(bodyText, { status: upstreamRes.status, headers });

  if (cache && auth.source === 'env') {
    try {
      const toStore = response.clone();
      const put = cache.put(cacheKey, toStore);
      if (waitUntil && put && typeof put.then === 'function') waitUntil(put);
      else if (put && typeof put.catch === 'function') put.catch(() => {});
    } catch {
      // ignore cache write failures
    }
  }
  return response;
}

export default handleProxyRequest;
