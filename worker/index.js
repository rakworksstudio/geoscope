// Cloudflare Worker entry point — GeoScope URL citation checker.
//
// Deploy (free Workers plan):
//   npx wrangler deploy -c worker/wrangler.toml
//
// Routes:
//   GET /api/check-url?url=...        real HTTP citation check (SSRF-safe, shared/check-endpoint.js)
//   GET /api/check-url/health         service metadata (same as /api/check-url?health=1)
//   GET /api/health                   liveness only (no upstream call, no GenRank data)
//
// Everything else returns HTTP 404. The old GenRank API proxy (?path=/categories …) was
// retired on 2026-12-23: v11/v12 screens never call it, and keeping it open exposed the
// GenRank API key quota to anyone who knew the Worker address.
import { handleCheckUrlRequest } from '../shared/check-endpoint.js';

// Durable Object class for the per-IP rate limiter (see worker/wrangler.toml).
export { RateLimiter } from './rate-limiter.js';

function normalizePathname(pathname) {
  const p = String(pathname || '').replace(/\/+$/, '') || '/';
  return p;
}

function isCheckUrlPath(pathname) {
  const p = normalizePathname(pathname);
  return p === '/api/check-url' || p === '/api/check-url/health';
}

function isHealthPath(pathname) {
  return normalizePathname(pathname) === '/api/health';
}

function notFoundResponse() {
  return new Response(
    JSON.stringify({
      ok: false,
      code: 'NOT_FOUND',
      error: '이 경로는 제공하지 않습니다. 사용 가능한 경로는 /api/check-url (URL 검진)과 /api/health (헬스체크)뿐입니다.',
    }),
    {
      status: 404,
      headers: {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    },
  );
}

export default {
  async fetch(request, env, ctx) {
    let pathname = '';
    try {
      pathname = new URL(request.url).pathname;
    } catch {
      pathname = '';
    }
    if (isCheckUrlPath(pathname)) {
      return handleCheckUrlRequest(request, {
        env,
        fetchImpl: (...args) => fetch(...args),
        cache: typeof caches !== 'undefined' && caches && caches.default ? caches.default : null,
        waitUntil: ctx && typeof ctx.waitUntil === 'function' ? (promise) => ctx.waitUntil(promise) : null,
      });
    }
    if (isHealthPath(pathname)) {
      const method = String(request.method || 'GET').toUpperCase();
      if (method !== 'GET' && method !== 'HEAD') {
        return new Response(JSON.stringify({ ok: false, code: 'METHOD_NOT_ALLOWED', error: 'Only GET is allowed.' }), {
          status: 405,
          headers: { 'Content-Type': 'application/json; charset=utf-8', Allow: 'GET, HEAD', 'Cache-Control': 'no-store' },
        });
      }
      return new Response(
        JSON.stringify({ ok: true, service: 'geoscope-citation-check', time: new Date().toISOString() }),
        {
          status: 200,
          headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
        },
      );
    }
    return notFoundResponse();
  },
};
