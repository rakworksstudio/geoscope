// GeoScope — Durable Object rate limiter for /api/check-url.
//
// One Durable Object per client IP (`idFromName('ip:' + ip)`) keeps an exact fixed-window
// counter (20 requests / 60 s). Because a Durable Object is a single-threaded, strongly
// consistent instance, an IP's requests are counted in one place even when Cloudflare runs
// many Worker isolates — unlike the in-isolate Map, which each isolate counted on its own.
// SQLite-backed Durable Objects are included in the Workers Free plan.

export const RATE_LIMIT_DEFAULT = 20;
export const RATE_LIMIT_PERIOD_MS = 60 * 1000;

export class RateLimiter {
  constructor(state, env) {
    this.state = state;
    this.env = env;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const limit = Math.max(1, Math.min(Number(url.searchParams.get('limit')) || RATE_LIMIT_DEFAULT, 1000));
    const period = Math.max(1000, Math.min(Number(url.searchParams.get('period')) || RATE_LIMIT_PERIOD_MS, 3600 * 1000));
    const now = Date.now();

    let bucket = await this.state.storage.get('bucket');
    if (!bucket || typeof bucket.windowStart !== 'number' || now - bucket.windowStart >= period) {
      bucket = { windowStart: now, count: 0 };
    }
    if (bucket.count >= limit) {
      const retryAfter = Math.max(1, Math.ceil((bucket.windowStart + period - now) / 1000));
      return json({ success: false, remaining: 0, retryAfter, limit, period_ms: period });
    }
    bucket.count += 1;
    await this.state.storage.put('bucket', bucket);
    const remaining = Math.max(0, limit - bucket.count);
    const retryAfter = remaining === 0 ? Math.max(1, Math.ceil((bucket.windowStart + period - now) / 1000)) : 0;
    return json({ success: true, remaining, retryAfter, limit, period_ms: period });
  }
}

function json(payload) {
  return new Response(JSON.stringify(payload), {
    status: 200,
    headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' },
  });
}

export default RateLimiter;
