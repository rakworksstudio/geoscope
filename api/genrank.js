// Vercel Edge Function entry point — GeoScope GenRank.com API v2 proxy.
//
// Deploy: import this repository into Vercel, then set the project environment variable
//   GENRANK_API_KEY = <your GenRank.com API key>   (Production + Preview)
// Vercel auto-detects Vite (`npm run build` -> dist/) and this function at /api/genrank.
//
// Usage: https://<project>.vercel.app/api/genrank?path=/categories/services-food/rankings&language=ko&limit=20
// Health: https://<project>.vercel.app/api/genrank?health=1
//
// Responses carry `Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800`
// because GenRank.com measurements are weekly, so the edge cache answers repeat requests
// without spending API quota. 429s reuse the last good response when available.
import { handleProxyRequest } from '../shared/genrank-proxy.js';

export const config = { runtime: 'edge' };

export default function handler(request) {
  const env = typeof process !== 'undefined' && process.env ? process.env : {};
  return handleProxyRequest(request, {
    env,
    fetchImpl: (...args) => fetch(...args),
  });
}
