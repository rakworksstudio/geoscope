// Live GenRank.com API connection state (proxy URL + optional visitor API key).
//
// The API key is NEVER part of the code or bundle:
//   - the proxy (worker/index.js or api/genrank.js) keeps it server-side in GENRANK_API_KEY
//   - a visitor who brings their own key types it into the settings drawer; it lives in
//     memory only, or in this browser's localStorage when they tick "이 브라우저에 저장".
// Switching modes bumps `epoch`, which remounts the data views and invalidates the loader cache.

import { useSyncExternalStore } from 'react';

const STORAGE_PROXY = 'geoscope.live.proxyUrl';
const STORAGE_KEY = 'geoscope.live.apiKey';
const STORAGE_ENABLED = 'geoscope.live.enabled';
const DEFAULT_PROXY = '/api/genrank';
const ENV_PROXY = String(import.meta.env.VITE_API_PROXY_URL || '').trim();
const KEY_RE = /^grk_[A-Za-z0-9_-]{8,}$/;

let state = {
  mode: 'static', // 'static' (weekly snapshot) | 'live' (GenRank.com API v2)
  proxyUrl: ENV_PROXY || '',
  apiKey: '',
  status: 'idle', // 'idle' | 'checking' | 'connected' | 'error'
  error: null,
  lastError: null,
  epoch: 0,
  autoDetected: false,
  usingOwnKey: false,
  keyPersisted: false,
  checked: false,
  rateLimitUntil: 0, // 429 cooldown (epoch ms) — no network calls until then
  rateLimitNotice: null, // { at, retryAfter, message } for the UI banner
};
const listeners = new Set();
// In-flight request coalescing: concurrent identical liveFetchJson calls share one request.
const inflightJson = new Map();
const RATE_LIMIT_DEFAULT_RETRY = 20;

function emit(patch) {
  state = { ...state, ...patch };
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      // listener errors must not break the store
    }
  }
}

export function subscribeLive(cb) {
  listeners.add(cb);
  return () => listeners.delete(cb);
}

export function getLiveSnapshot() {
  return state;
}

export function useLiveSnapshot() {
  return useSyncExternalStore(subscribeLive, getLiveSnapshot, getLiveSnapshot);
}

/** Hide the 429 fallback banner (the cooldown still expires on its own). */
export function clearRateLimitNotice() {
  if (state.rateLimitNotice) emit({ rateLimitNotice: null });
}

function lsGet(key) {
  try {
    return window.localStorage.getItem(key) || '';
  } catch {
    return '';
  }
}

function lsSet(key, value) {
  try {
    if (value === null || value === undefined) window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // private browsing / storage disabled: keep working with in-memory state
  }
}

export class LiveFetchError extends Error {
  constructor(message, status = 0, code = '') {
    super(message);
    this.name = 'LiveFetchError';
    this.status = status;
    this.code = code;
  }
}

function resolveProxyUrl(proxyUrl) {
  const raw = String(proxyUrl || '').trim() || DEFAULT_PROXY;
  try {
    return new URL(raw, window.location.href);
  } catch {
    throw new LiveFetchError('프록시 URL 형식이 올바르지 않습니다.', 400, 'INVALID_PROXY_URL');
  }
}

async function fetchJsonWithTimeout(url, headers, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, { method: 'GET', headers, signal: controller.signal, cache: 'no-store' });
  } finally {
    clearTimeout(timer);
  }
}

async function readJson(res) {
  let text = '';
  try {
    text = await res.text();
  } catch {
    text = '';
  }
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export async function checkProxyHealth(proxyUrl, apiKey) {
  let url;
  try {
    url = resolveProxyUrl(proxyUrl);
  } catch (err) {
    throw err;
  }
  url.searchParams.set('health', '1');
  const headers = { Accept: 'application/json' };
  if (apiKey) headers['X-GenRank-Api-Key'] = apiKey;
  let res;
  try {
    res = await fetchJsonWithTimeout(url.toString(), headers, 8000);
  } catch (err) {
    throw new LiveFetchError('프록시에 연결하지 못했습니다. 주소와 네트워크를 확인해 주세요.', 0, 'NETWORK_ERROR');
  }
  const data = await readJson(res);
  if (!res.ok) {
    throw new LiveFetchError(data?.error || `프록시가 오류를 반환했습니다 (HTTP ${res.status}).`, res.status, data?.code || 'HEALTH_FAILED');
  }
  if (!data || data.ok !== true || data.service !== 'geoscope-genrank-proxy') {
    throw new LiveFetchError('이 주소에서 GeoScope GenRank 프록시를 찾지 못했습니다. 프록시 URL을 확인해 주세요.', 404, 'NOT_A_PROXY');
  }
  return data;
}

/**
 * Verify the proxy/health endpoint, then switch the app into live mode immediately.
 * Calling this while already live keeps the previous connection if the new one fails.
 */
export async function connectLive({ proxyUrl, apiKey = '', rememberKey = false, silent = false, auto = false } = {}) {
  const trimmedKey = String(apiKey || '').trim();
  if (trimmedKey && !KEY_RE.test(trimmedKey)) {
    const message = 'GenRank API 키 형식이 올바르지 않습니다. grk_로 시작하는 키를 입력해 주세요.';
    if (!silent) emit({ status: 'error', error: message });
    return { ok: false, error: message };
  }
  let effectiveProxy = String(proxyUrl || '').trim();
  if (!effectiveProxy) effectiveProxy = DEFAULT_PROXY;

  if (!silent) emit({ status: 'checking', error: null });

  let health;
  try {
    health = await checkProxyHealth(effectiveProxy, trimmedKey);
  } catch (err) {
    const message = err?.message || '실시간 API 연결에 실패했습니다.';
    if (silent) emit({ lastError: message, checked: true });
    else emit({ status: 'error', error: message, lastError: message });
    return { ok: false, error: message };
  }
  if (!health.configured) {
    const message =
      '프록시에 GENRANK_API_KEY가 설정되지 않았고, 내 API 키도 입력되지 않았습니다. 프록시 환경변수를 설정하거나 내 GenRank API 키를 함께 입력해 주세요.';
    if (silent) emit({ lastError: message, checked: true });
    else emit({ status: 'error', error: message, lastError: message });
    return { ok: false, error: message };
  }

  lsSet(STORAGE_PROXY, effectiveProxy);
  const persistKey = Boolean(trimmedKey && rememberKey);
  lsSet(STORAGE_KEY, persistKey ? trimmedKey : null);
  lsSet(STORAGE_ENABLED, '1');
  emit({
    mode: 'live',
    proxyUrl: effectiveProxy,
    apiKey: trimmedKey,
    status: 'connected',
    error: null,
    lastError: null,
    epoch: state.epoch + 1,
    autoDetected: !!auto,
    usingOwnKey: !!trimmedKey,
    keyPersisted: persistKey,
    checked: true,
    rateLimitUntil: 0,
    rateLimitNotice: null,
  });
  return { ok: true, health };
}

/** Go back to the built-in weekly snapshot (no network calls). */
export function disconnectLive() {
  lsSet(STORAGE_ENABLED, '0');
  lsSet(STORAGE_KEY, null);
  emit({
    mode: 'static',
    apiKey: '',
    status: 'idle',
    error: null,
    lastError: null,
    epoch: state.epoch + 1,
    usingOwnKey: false,
    keyPersisted: false,
    checked: true,
    rateLimitUntil: 0,
    rateLimitNotice: null,
  });
}

function autoProbeAllowed() {
  if (typeof window === 'undefined' || window.location.protocol !== 'https:') return false;
  const host = window.location.hostname;
  if (!host || host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return false;
  // GitHub Pages and other static hosts have no /api/genrank; skip the probe so the
  // static fallback truly stays 0ms with zero failed requests.
  if (/\.github\.io$/i.test(host) || /\.githubusercontent\.com$/i.test(host)) return false;
  return true;
}

let initialized = false;

/** Run once at app start: restore saved connection, VITE_API_PROXY_URL, or probe /api/genrank. */
export function initLive() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const storedProxy = lsGet(STORAGE_PROXY);
  const storedKey = lsGet(STORAGE_KEY);
  const enabled = lsGet(STORAGE_ENABLED);

  if (enabled === '0') {
    emit({ proxyUrl: ENV_PROXY || storedProxy || state.proxyUrl, checked: true });
    return;
  }
  if (ENV_PROXY) {
    void connectLive({ proxyUrl: ENV_PROXY, apiKey: storedKey, rememberKey: !!storedKey, silent: true, auto: true });
    return;
  }
  if (storedProxy || storedKey) {
    // Optimistically restore the previously verified connection so a reload (or a shared
    // link to a non-curated category) never fires a futile static-snapshot 404 first.
    // The health check below confirms it; if it fails we drop back to the snapshot.
    const proxy = storedProxy || DEFAULT_PROXY;
    emit({
      mode: 'live',
      proxyUrl: proxy,
      apiKey: storedKey,
      status: 'checking',
      error: null,
      lastError: null,
      epoch: state.epoch + 1,
      usingOwnKey: !!storedKey,
      keyPersisted: !!storedKey,
      checked: true,
    });
    void (async () => {
      try {
        const health = await checkProxyHealth(proxy, storedKey);
        if (!health.configured) {
          throw new LiveFetchError('프록시에 GENRANK_API_KEY가 설정되지 않았습니다.', 500, 'SERVER_NOT_CONFIGURED');
        }
        emit({ mode: 'live', status: 'connected', error: null, lastError: null, usingOwnKey: !!storedKey, checked: true });
      } catch (err) {
        emit({
          mode: 'static',
          apiKey: '',
          source: null,
          status: 'idle',
          error: null,
          lastError: err?.message || '저장된 실시간 API 연결을 확인하지 못했습니다.',
          epoch: state.epoch + 1,
          usingOwnKey: false,
          keyPersisted: false,
          checked: true,
        });
      }
    })();
    return;
  }
  if (autoProbeAllowed()) {
    void connectLive({ proxyUrl: DEFAULT_PROXY, apiKey: '', silent: true, auto: true }).then((result) => {
      if (!result.ok) emit({ checked: true });
    });
    return;
  }
  emit({ checked: true });
}

/** Fetch one GenRank.com API v2 path through the connected proxy (or directly with a key).
 *  - Concurrent identical requests are coalesced into one network call.
 *  - On HTTP 429 we set a short cooldown + a user-facing notice (the caller falls back to
 *    the bundled snapshot when one exists) so the proxy and GenRank.com quota are protected.
 */
export async function liveFetchJson(path, params = {}) {
  const live = state;
  if (live.mode !== 'live') {
    throw new LiveFetchError('실시간 API가 연결되어 있지 않습니다.', 0, 'LIVE_DISABLED');
  }
  const cooldownLeft = Math.ceil(((state.rateLimitUntil || 0) - Date.now()) / 1000);
  if (cooldownLeft > 0) {
    const err = new LiveFetchError(
      `실시간 API 호출 한도(429)로 약 ${cooldownLeft}초 동안 요청을 쉬고 있습니다. 내장 스냅샷이 있으면 스냅샷으로 보여 드립니다.`,
      429,
      'RATE_LIMITED',
    );
    err.retryAfter = cooldownLeft;
    err.fromCooldown = true;
    throw err;
  }
  // Cooldown finished: the rate-limit notice is no longer relevant.
  if (state.rateLimitNotice) emit({ rateLimitNotice: null, rateLimitUntil: 0 });
  const headers = { Accept: 'application/json' };
  let url;
  if (live.proxyUrl) {
    const u = resolveProxyUrl(live.proxyUrl);
    u.searchParams.set('path', path);
    for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, String(v));
    url = u.toString();
    if (live.apiKey) headers['X-GenRank-Api-Key'] = live.apiKey;
  } else if (live.apiKey) {
    const u = new URL(`https://www.genrank.com/api/v2${path}`);
    for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, String(v));
    url = u.toString();
    headers.Authorization = `Bearer ${live.apiKey}`;
  } else {
    throw new LiveFetchError('실시간 API가 연결되어 있지 않습니다.', 0, 'LIVE_DISABLED');
  }

  // Never put the API key in the coalescing key.
  const coalesceKey = `${live.proxyUrl ? 'proxy' : 'direct'}|${url}`;
  const pending = inflightJson.get(coalesceKey);
  if (pending) return pending;

  const task = (async () => {
    let res;
    try {
      res = await fetchJsonWithTimeout(url, headers, 20000);
    } catch (err) {
      const message =
        err?.name === 'AbortError'
          ? '실시간 API 응답 시간이 초과되었습니다.'
          : '실시간 API에 연결하지 못했습니다. 네트워크와 프록시 URL을 확인해 주세요.';
      throw new LiveFetchError(message, 0, 'NETWORK_ERROR');
    }
    const data = await readJson(res);
    if (res.status === 429) {
      const wait = retryAfterSeconds(res);
      const message = `실시간 API 호출 한도(429)에 걸렸습니다. 잠시 후(약 ${wait}초 뒤) 다시 시도하거나, 내장 스냅샷이 있는 화면은 스냅샷으로 계속 볼 수 있습니다.`;
      emit({
        rateLimitUntil: Math.max(state.rateLimitUntil || 0, Date.now() + wait * 1000),
        rateLimitNotice: { at: Date.now(), retryAfter: wait, message },
      });
      const err = new LiveFetchError(message, 429, data?.code || 'RATE_LIMITED');
      err.retryAfter = wait;
      throw err;
    }
    if (!res.ok) {
      const message = data?.error || data?.message || `실시간 API 오류 (HTTP ${res.status})`;
      throw new LiveFetchError(message, res.status, data?.code || 'HTTP_ERROR');
    }
    if (data === null) {
      throw new LiveFetchError('실시간 API 응답이 JSON 형식이 아닙니다.', 502, 'BAD_RESPONSE');
    }
    return data;
  })();
  inflightJson.set(coalesceKey, task);
  try {
    return await task;
  } finally {
    inflightJson.delete(coalesceKey);
  }
}

/** Seconds to wait from a 429 response's Retry-After header (delta-seconds or HTTP date). */
export function retryAfterSeconds(res, fallback = RATE_LIMIT_DEFAULT_RETRY) {
  try {
    const raw = res?.headers?.get?.('retry-after');
    if (raw) {
      const n = Number(raw);
      if (Number.isFinite(n) && n > 0) return Math.min(120, Math.ceil(n));
      const t = Date.parse(raw);
      if (!Number.isNaN(t)) return Math.min(120, Math.max(1, Math.ceil((t - Date.now()) / 1000)));
    }
  } catch {
    // ignore malformed header
  }
  return fallback;
}
