// Cloudflare Worker entry point — GeoScope GenRank.com API v2 proxy.
//
// Deploy (free Workers plan):
//   npx wrangler deploy -c worker/wrangler.toml
//   npx wrangler secret put GENRANK_API_KEY -c worker/wrangler.toml
//
// Optional environment variables:
//   ALLOWED_ORIGIN  restrict CORS to your deployed GeoScope origin (default '*')
//
// Usage: https://<worker>.workers.dev/?path=/categories/services-food/rankings&language=ko&limit=20
// Health: https://<worker>.workers.dev/?health=1
// Citation check: https://<worker>.workers.dev/api/check-url?url=https%3A%2F%2Fexample.com%2F
import { handleProxyRequest } from '../shared/genrank-proxy.js';
import { handleCheckUrlRequest } from '../shared/check-endpoint.js';

function isCheckUrlPath(pathname) {
  const p = String(pathname || '').replace(/\/+$/, '') || '/';
  return p === '/api/check-url' || p === '/api/check-url/health';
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
    return handleProxyRequest(request, {
      env,
      fetchImpl: (...args) => fetch(...args),
      cache: typeof caches !== 'undefined' && caches && caches.default ? caches.default : null,
      waitUntil: ctx && typeof ctx.waitUntil === 'function' ? (promise) => ctx.waitUntil(promise) : null,
    });
  },
};
