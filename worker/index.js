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
import { handleProxyRequest } from '../shared/genrank-proxy.js';

export default {
  async fetch(request, env, ctx) {
    return handleProxyRequest(request, {
      env,
      fetchImpl: (...args) => fetch(...args),
      cache: typeof caches !== 'undefined' && caches && caches.default ? caches.default : null,
      waitUntil: ctx && typeof ctx.waitUntil === 'function' ? (promise) => ctx.waitUntil(promise) : null,
    });
  },
};
