// GeoScope — Worker /api/check-url endpoint with cache, request coalescing and rate limiting.
//
// GET /api/check-url?url=https%3A%2F%2Fexample.com%2Fpost
//   → { ok:true, url, status, httpCode, freshness, pageTitle, ... , cache:"HIT|MISS|COALESCED" }
//
// Security:
//   - Delegates SSRF validation + manual redirect handling to shared/url-check.js.
//   - Resolves hostnames through DNS-over-HTTPS (cloudflare-dns.com) before fetching and
//     rejects any hostname that resolves to a private/loopback/link-local/metadata IP.
//   - Only GET/OPTIONS, fixed 5s timeout, 128KB body cap, 5 redirects max.
//   - 24h edge cache (Cache API where available) + in-isolate memory cache + request coalescing.
//   - GenRank.com hosts (the source site) are answered `excluded` with zero network requests.
//   - Shared per-IP rate limit via the Cloudflare Workers Rate Limiting binding
//     (env.CHECK_RATE_LIMITER, 20 requests / 60 s) with the in-isolate bucket as fallback.

import { checkUrl, validateUrl, isExcludedSourceHost, DEFAULT_TIMEOUT_MS, MAX_URL_LENGTH } from './url-check.js';

export const CHECK_SERVICE = 'geoscope-citation-check';
export const CHECK_CACHE_SECONDS = 24 * 3600;
export const CHECK_RATE_LIMIT = 20; // requests per window per IP
export const CHECK_RATE_WINDOW_MS = 60 * 1000;
const MEMORY_CACHE_MAX = 500;
const DNS_CACHE_MAX = 500;
const DNS_TTL_MS = 60 * 60 * 1000;

const memoryCache = new Map(); // url -> { expiresAt, result }
const inflight = new Map(); // url -> Promise<result>
const dnsCache = new Map(); // hostname -> { expiresAt, addresses }
const rateBuckets = new Map(); // ip -> { windowStart, count }

export function resetCheckEndpointState() {
  memoryCache.clear();
  inflight.clear();
  dnsCache.clear();
  rateBuckets.clear();
}

function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin || '*',
    'Access-Control-Allow-Methods': 'GET, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
    'Access-Control-Expose-Headers': 'X-Check-Cache, X-RateLimit-Remaining, Retry-After',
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

/** DNS-over-HTTPS resolver used inside Cloudflare Workers (A + AAAA). */
export function createDohResolver(fetchImpl, options = {}) {
  const timeoutMs = options.timeoutMs || 1800;
  const endpoint = options.endpoint || 'https://cloudflare-dns.com/dns-query';
  const cache = options.cache || dnsCache;
  return async function resolveHost(hostname) {
    const now = Date.now();
    const hit = cache.get(hostname);
    if (hit && hit.expiresAt > now) return hit.addresses;

    const query = async (type) => {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const url = `${endpoint}?name=${encodeURIComponent(hostname)}&type=${type}`;
        const res = await fetchImpl(url, {
          headers: { Accept: 'application/dns-json' },
          signal: controller.signal,
        });
        if (!res.ok) return [];
        const data = await res.json();
        const answers = Array.isArray(data?.Answer) ? data.Answer : [];
        return answers.filter((a) => (type === 'A' ? a.type === 1 : a.type === 28) && typeof a.data === 'string').map((a) => a.data);
      } catch {
        return [];
      } finally {
        clearTimeout(timer);
      }
    };

    const [a, aaaa] = await Promise.all([query('A'), query('AAAA')]);
    const addresses = [...a, ...aaaa].filter(Boolean);
    if (addresses.length > 0) {
      if (cache.has(hostname)) cache.delete(hostname);
      cache.set(hostname, { expiresAt: now + DNS_TTL_MS, addresses });
      while (cache.size > DNS_CACHE_MAX) cache.delete(cache.keys().next().value);
    }
    return addresses;
  };
}

function clientIp(request) {
  const h = request.headers;
  return (
    h.get('cf-connecting-ip') ||
    (h.get('x-forwarded-for') || '').split(',')[0].trim() ||
    'unknown'
  );
}

function consumeMemoryRateLimit(ip, nowMs) {
  const existing = rateBuckets.get(ip);
  if (!existing || nowMs - existing.windowStart >= CHECK_RATE_WINDOW_MS) {
    rateBuckets.set(ip, { windowStart: nowMs, count: 1 });
    if (rateBuckets.size > 5000) rateBuckets.delete(rateBuckets.keys().next().value);
    return { allowed: true, remaining: CHECK_RATE_LIMIT - 1, retryAfter: 0 };
  }
  if (existing.count >= CHECK_RATE_LIMIT) {
    const retryAfter = Math.max(1, Math.ceil((existing.windowStart + CHECK_RATE_WINDOW_MS - nowMs) / 1000));
    return { allowed: false, remaining: 0, retryAfter };
  }
  existing.count += 1;
  return { allowed: true, remaining: CHECK_RATE_LIMIT - existing.count, retryAfter: 0 };
}

/**
 * Per-IP rate limit. Priority:
 *   1. env.RATE_LIMIT_DO      — Durable Object per IP (exact, shared across isolates)
 *   2. env.CHECK_RATE_LIMITER — Cloudflare Workers Rate Limiting binding (coarse, shared)
 *   3. in-isolate memory bucket (unit tests / local dev fallback)
 */
async function consumeRateLimit(env, ip, nowMs) {
  const local = consumeMemoryRateLimit(ip, nowMs);
  const ns = env && env.RATE_LIMIT_DO;
  if (ns && typeof ns.idFromName === 'function' && typeof ns.get === 'function') {
    try {
      const stub = ns.get(ns.idFromName(`ip:${ip}`));
      const res = await stub.fetch(`https://rate-limit.internal/limit?limit=${CHECK_RATE_LIMIT}&period=${CHECK_RATE_WINDOW_MS}`);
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
      const verdict = await limiter.limit({ key: `check:${ip}` });
      if (verdict && verdict.success === true) {
        return { allowed: true, remaining: Math.max(0, local.remaining), retryAfter: 0, shared: true, exact: false };
      }
      const retryAfter = local.retryAfter || 60;
      return { allowed: false, remaining: 0, retryAfter, shared: true, exact: false };
    } catch {
      // Binding error — fall back to the in-isolate bucket.
    }
  }
  return { ...local, shared: false, exact: false };
}

function rememberCache(url, result, nowMs) {
  if (memoryCache.has(url)) memoryCache.delete(url);
  memoryCache.set(url, { expiresAt: nowMs + CHECK_CACHE_SECONDS * 1000, result });
  while (memoryCache.size > MEMORY_CACHE_MAX) memoryCache.delete(memoryCache.keys().next().value);
}

// v17: the cache key carries a version so pre-v17 edge-cache entries (which lack
// responseHeaders / canonical / dateSources / JSON-LD+meta raw dates) are never served
// as if they were v17 results.
export const CHECK_CACHE_VERSION = '17';

function cacheKeyFor(url, probeLlms = false) {
  return `https://geoscope-check-url.internal/__check?v=${CHECK_CACHE_VERSION}&url=${encodeURIComponent(url)}${probeLlms ? '&llms=1' : ''}`;
}

function publicPayload(result, cacheState) {
  const { message, ...rest } = result || {};
  return { ok: true, ...rest, message: message || undefined, cache: cacheState };
}

/**
 * @param {Request} request
 * @param {object} options
 * @param {object} [options.env] { ALLOWED_ORIGIN }
 * @param {Function} [options.fetchImpl]
 * @param {Function} [options.resolveHost]
 * @param {object} [options.cache] Cloudflare caches.default or compatible
 * @param {Function} [options.waitUntil]
 * @param {Function} [options.now]
 * @param {number} [options.timeoutMs]
 */
export async function handleCheckUrlRequest(request, options = {}) {
  const env = options.env || {};
  const origin = env.ALLOWED_ORIGIN || '*';
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const cache = options.cache || null;
  const waitUntil = options.waitUntil || null;
  const nowMs = options.now ? options.now() : Date.now();
  const url = new URL(request.url);

  const method = String(request.method || 'GET').toUpperCase();
  if (method === 'OPTIONS') return new Response(null, { status: 204, headers: corsHeaders(origin) });
  if (method !== 'GET') {
    return errorResponse(405, 'METHOD_NOT_ALLOWED', 'Only GET is allowed.', origin, { Allow: 'GET, OPTIONS' });
  }

  if (url.searchParams.get('health') === '1' || url.pathname === '/api/check-url/health') {
    const hasDo = !!(env && env.RATE_LIMIT_DO && typeof env.RATE_LIMIT_DO.get === 'function');
    const hasSharedLimiter = !!(env && env.CHECK_RATE_LIMITER && typeof env.CHECK_RATE_LIMITER.limit === 'function');
    return jsonResponse(
      200,
      {
        ok: true,
        service: CHECK_SERVICE,
        timeout_ms: DEFAULT_TIMEOUT_MS,
        max_url_length: MAX_URL_LENGTH,
        cache_seconds: CHECK_CACHE_SECONDS,
        rate_limit_per_minute: CHECK_RATE_LIMIT,
        rate_limit_shared: hasDo || hasSharedLimiter,
        rate_limit_exact: hasDo,
        time: new Date(nowMs).toISOString(),
      },
      { 'Cache-Control': 'no-store', ...corsHeaders(origin) },
    );
  }

  const rawUrl = url.searchParams.get('url');
  if (rawUrl === null || rawUrl.trim() === '') {
    return errorResponse(400, 'URL_REQUIRED', 'url 쿼리 파라미터에 검사할 http/https URL을 넣어 주세요.', origin);
  }
  if (rawUrl.length > MAX_URL_LENGTH) {
    return errorResponse(400, 'URL_TOO_LONG', 'URL이 너무 깁니다(최대 2048자).', origin);
  }

  const ip = clientIp(request);
  const limit = await consumeRateLimit(env, ip, nowMs);
  if (!limit.allowed) {
    return errorResponse(429, 'RATE_LIMITED', '검진 요청이 잠시 많습니다. 잠시 뒤 다시 시도해 주세요.', origin, {
      'Retry-After': String(limit.retryAfter),
      'X-RateLimit-Remaining': '0',
    });
  }

  // GenRank.com is the source site: answer `excluded` without DNS or HTTP requests.
  let hostCandidate = '';
  try {
    hostCandidate = new URL(rawUrl.trim()).hostname.toLowerCase();
  } catch {
    hostCandidate = '';
  }
  if (hostCandidate && isExcludedSourceHost(hostCandidate)) {
    const checkedAt = new Date(nowMs).toISOString();
    return jsonResponse(
      200,
      {
        ok: true,
        url: rawUrl.trim(),
        finalUrl: rawUrl.trim(),
        checkedAt,
        status: 'excluded',
        excluded: true,
        httpCode: null,
        redirects: 0,
        freshness: 'unknown',
        error: 'EXCLUDED_SOURCE_SITE',
        message: 'GenRank.com(출처 사이트) 주소는 검진에서 제외합니다.',
        cache: 'EXCLUDED',
      },
      {
        'Cache-Control': 'public, max-age=600',
        'X-Check-Cache': 'EXCLUDED',
        'X-RateLimit-Remaining': String(limit.remaining),
        ...corsHeaders(origin),
      },
    );
  }

  const resolveHost = options.resolveHost || createDohResolver(fetchImpl);

  // Validate before touching any cache/upstream fetch so SSRF targets are always rejected.
  const valid = await validateUrl(rawUrl, { resolveHost });
  if (!valid.ok) {
    const status = valid.code === 'URL_REQUIRED' || valid.code === 'URL_TOO_LONG' ? 400 : 400;
    return errorResponse(status, valid.code, valid.message, origin, { 'X-RateLimit-Remaining': String(limit.remaining) });
  }
  const canonicalUrl = valid.url;
  // v16: `llms=1` adds one SSRF-validated GET of https://<origin>/llms.txt to the answer
  // (the Citation Swap Lab compares llms.txt presence). It is cached separately.
  const probeLlms = url.searchParams.get('llms') === '1';

  // 1) In-isolate memory cache
  const memKey = probeLlms ? `${canonicalUrl}|llms` : canonicalUrl;
  const mem = memoryCache.get(memKey);
  if (mem && mem.expiresAt > nowMs) {
    return jsonResponse(200, publicPayload(mem.result, 'HIT'), {
      'Cache-Control': 'public, max-age=600',
      'X-Check-Cache': 'HIT',
      'X-RateLimit-Remaining': String(limit.remaining),
      ...corsHeaders(origin),
    });
  }

  const cacheKey = cacheKeyFor(canonicalUrl, probeLlms);

  // 2) Workers Cache API (shared across isolates)
  if (cache) {
    try {
      const hit = await cache.match(new Request(cacheKey, { method: 'GET' }));
      if (hit) {
        const cached = await hit.json();
        rememberCache(memKey, cached, nowMs);
        return jsonResponse(200, publicPayload(cached, 'HIT'), {
          'Cache-Control': 'public, max-age=600',
          'X-Check-Cache': 'HIT',
          'X-RateLimit-Remaining': String(limit.remaining),
          ...corsHeaders(origin),
        });
      }
    } catch {
      // cache is best-effort
    }
  }

  // 3) Coalesce concurrent identical checks
  let result;
  let cacheState = 'MISS';
  const pending = inflight.get(memKey);
  if (pending) {
    result = await pending;
    cacheState = 'COALESCED';
  } else {
    const task = checkUrl(canonicalUrl, {
      fetchImpl,
      resolveHost,
      nowMs,
      timeoutMs: options.timeoutMs || DEFAULT_TIMEOUT_MS,
      probeLlms,
    });
    inflight.set(memKey, task);
    try {
      result = await task;
    } finally {
      inflight.delete(memKey);
    }
    rememberCache(memKey, result, nowMs);
    if (cache) {
      try {
        const stored = new Response(JSON.stringify(result), {
          status: 200,
          headers: {
            'Content-Type': 'application/json; charset=utf-8',
            'Cache-Control': `public, max-age=${CHECK_CACHE_SECONDS}`,
          },
        });
        const put = cache.put(new Request(cacheKey, { method: 'GET' }), stored);
        if (waitUntil && put && typeof put.then === 'function') waitUntil(put);
        else if (put && typeof put.catch === 'function') put.catch(() => {});
      } catch {
        // ignore
      }
    }
  }

  return jsonResponse(200, publicPayload(result, cacheState), {
    'Cache-Control': 'public, max-age=600',
    'X-Check-Cache': cacheState,
    'X-RateLimit-Remaining': String(limit.remaining),
    ...corsHeaders(origin),
  });
}

export default handleCheckUrlRequest;
