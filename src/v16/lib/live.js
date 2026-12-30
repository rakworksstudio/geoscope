// GeoScope v16 — live calls to the GeoScope Worker (which holds the GenRank.com API v2 key).
//   GET /api/genrank/overview            → latest weekly run (1 h edge cache)
//   GET /api/genrank/question?slug=<slug> → one question's citations (6 h edge cache)
//   GET /api/check-url?url=<url>&llms=1  → real HTTP check + freshness + JSON-LD + llms.txt (24 h)
// The API key never reaches the browser: only the Worker secret GENRANK_API_KEY reads it.

export const WORKER_BASE = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev';
export const LIVE_SOURCE = 'GenRank.com API v2';
export const SNAPSHOT_WEEK = '2026-12-20';
export const SNAPSHOT_CHECKED_AT = '2026-12-23T02:38:02.104Z';
export const SLOW_MS = 2000;

export class LiveError extends Error {
  constructor(message, { code = 'ERROR', status = 0, retryAfter = 0 } = {}) {
    super(message);
    this.name = 'LiveError';
    this.code = code;
    this.status = status;
    this.retryAfter = retryAfter;
  }
}

function combineSignal(signal, timeoutMs) {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(new LiveError('timeout', { code: 'TIMEOUT' })), timeoutMs);
  const onAbort = () => ctrl.abort(signal.reason || new Error('aborted'));
  if (signal) {
    if (signal.aborted) onAbort();
    else signal.addEventListener('abort', onAbort, { once: true });
  }
  return { signal: ctrl.signal, done: () => { clearTimeout(timer); if (signal) signal.removeEventListener('abort', onAbort); } };
}

async function getJson(path, { signal, timeoutMs = 12000 } = {}) {
  const { signal: sig, done } = combineSignal(signal, timeoutMs);
  try {
    let res;
    try {
      res = await fetch(`${WORKER_BASE}${path}`, { signal: sig, headers: { Accept: 'application/json' } });
    } catch (err) {
      if (err && err.code === 'TIMEOUT') throw new LiveError('응답 시간 초과', { code: 'TIMEOUT' });
      if (signal && signal.aborted) throw err;
      throw new LiveError('네트워크에 연결하지 못했습니다', { code: 'NETWORK' });
    }
    let body = null;
    try {
      body = await res.json();
    } catch {
      body = null;
    }
    if (!res.ok || !body || body.ok === false) {
      const retryAfter = Number(res.headers.get('retry-after') || 0) || 0;
      const code = body?.code || (res.status === 429 ? 'RATE_LIMITED' : res.status === 502 || res.status === 503 ? 'UPSTREAM' : `HTTP_${res.status}`);
      throw new LiveError(body?.error || `HTTP ${res.status}`, { code, status: res.status, retryAfter });
    }
    return body;
  } finally {
    done();
  }
}

export function fetchOverview(opts = {}) {
  return getJson('/api/genrank/overview', { timeoutMs: 10000, ...opts });
}

export function fetchLiveQuestion(slug, opts = {}) {
  return getJson(`/api/genrank/question?slug=${encodeURIComponent(slug)}`, { timeoutMs: 12000, ...opts });
}

export function checkUrlLive(url, { llms = true, signal, timeoutMs = 15000 } = {}) {
  return getJson(`/api/check-url?url=${encodeURIComponent(url)}${llms ? '&llms=1' : ''}`, { signal, timeoutMs });
}

/** Turn any live error into one Korean sentence shown in the UI. */
export function liveErrorText(err) {
  if (!err) return '알 수 없는 오류';
  if (err.code === 'RATE_LIMITED') {
    const sec = err.retryAfter > 0 ? ` ${err.retryAfter}초 뒤에` : ' 잠시 뒤에';
    return `요청이 많아 잠시 제한됐습니다.${sec} 다시 시도하세요.`;
  }
  if (err.code === 'TIMEOUT') return '시간 안에 응답이 오지 않았습니다.';
  if (err.code === 'NETWORK') return '네트워크에 연결하지 못했습니다.';
  if (err.code === 'UPSTREAM') return 'GenRank.com API v2가 지금 응답하지 않습니다.';
  if (err.code === 'INVALID_SLUG') return '질문 주소가 올바르지 않습니다.';
  return String(err.message || err.code || '오류');
}
