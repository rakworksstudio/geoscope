#!/usr/bin/env node
// GeoScope v4 — proxy verification (no external network, no API key needed).
//
// Starts a local mock GenRank.com API v2 upstream and exercises:
//   - shared/genrank-proxy.js  (whitelist, auth header, caching header, errors, CORS)
//   - worker/index.js          (Cloudflare Worker adapter + Workers Cache API hit/miss)
//   - api/genrank.js           (Vercel Edge Function adapter)
//
// Usage: node scripts/test_proxy.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { handleProxyRequest, CACHE_CONTROL, parseRetryAfterSeconds, resetProxyStateForTests } from '../shared/genrank-proxy.js';
import worker from '../worker/index.js';
import vercelHandler from '../api/genrank.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const TEST_KEY = 'grk_' + 'proxytest0123456789';
const USER_KEY = 'grk_' + 'userkey0987654321';

const results = [];
let failures = 0;
function check(name, cond, detail = '') {
  if (!cond) failures += 1;
  results.push({ ok: !!cond, name, detail: cond ? '' : String(detail).slice(0, 300) });
}

// ---------- mock GenRank.com API v2 upstream ----------
const upstreamLog = [];
let upstreamHits = 0;
let slowHits = 0;
let flakyHits = 0;
let limitedHits = 0;
const mock = http.createServer((req, res) => {
  upstreamHits += 1;
  const url = new URL(req.url, 'http://127.0.0.1');
  upstreamLog.push({ method: req.method, path: url.pathname, search: url.search, auth: req.headers.authorization || '', ua: req.headers['user-agent'] || '' });
  const send = (status, obj, headers = {}) => {
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...headers });
    res.end(JSON.stringify(obj));
  };
  if (url.pathname === '/categories/slow-cat/rankings') {
    slowHits += 1;
    setTimeout(() => send(200, { week_start: '2026-12-20', rankings: [{ rank: 1, name: '느린 응답' }], slow: true }), 180);
    return undefined;
  }
  if (url.pathname === '/categories/flaky/rankings') {
    flakyHits += 1;
    if (flakyHits === 1) return send(200, { week_start: '2026-12-20', rankings: [{ rank: 1, name: '직전 성공' }], flaky: true });
    return send(429, { error: 'Too many requests', code: 'RATE_LIMITED' }, { 'retry-after': '5' });
  }
  if (url.pathname === '/categories/limited/rankings') {
    limitedHits += 1;
    return send(429, { error: 'Too many requests', code: 'RATE_LIMITED' }, { 'retry-after': '7' });
  }
  if (url.pathname === '/categories/services-food/rankings') {
    return send(200, { week_start: '2026-12-20', rankings: [{ rank: 1, name: '컬리 (Kurly)' }], received: Object.fromEntries(url.searchParams) }, { 'x-ratelimit-remaining': '29' });
  }
  if (url.pathname === '/categories/services-food/matrix') {
    return send(200, { surfaces: [], rows: [] });
  }
  if (url.pathname === '/categories/services-food/citations') {
    return send(200, { week_start: '2026-12-20', domains: [] });
  }
  if (url.pathname === '/categories/services-food/history' || url.pathname === '/categories/services-food/graph') {
    return send(200, { ok: true });
  }
  if (url.pathname === '/categories/unknown-cat/rankings') {
    return send(404, { error: 'Category not found', code: 'NOT_FOUND' });
  }
  if (url.pathname === '/models') return send(200, { models: [{ model_id: 'openai/gpt-6-luna' }] });
  if (url.pathname === '/sources') return send(200, { types: [] });
  if (url.pathname === '/categories') return send(200, { total: 1, categories: [] });
  if (url.pathname === '/questions/results') return send(200, { results: [{ question: { slug: 'q1' } }], missing: [] });
  if (/^\/questions\/[^/]+\/results$/.test(url.pathname)) return send(200, { question: { slug: url.pathname.split('/')[2] }, responses: [] });
  return send(500, { error: `unexpected path ${url.pathname}`, code: 'MOCK_UNEXPECTED' });
});

await new Promise((resolve) => mock.listen(0, '127.0.0.1', resolve));
const port = mock.address().port;
const MOCK_BASE = `http://127.0.0.1:${port}`;

const baseOpts = { env: { GENRANK_API_KEY: TEST_KEY }, upstreamBase: MOCK_BASE, fetchImpl: (...a) => fetch(...a) };
const call = (url, init, opts = baseOpts) => handleProxyRequest(new Request(url, init), opts);
const json = async (res) => {
  try {
    return JSON.parse(await res.text());
  } catch {
    return null;
  }
};

// 1) CORS preflight
{
  const res = await call('https://proxy.test/?path=/categories', { method: 'OPTIONS' });
  check('OPTIONS: 204 + CORS 허용 메서드/헤더', res.status === 204 && res.headers.get('access-control-allow-origin') === '*' && (res.headers.get('access-control-allow-methods') || '').includes('GET') && (res.headers.get('access-control-allow-headers') || '').includes('X-GenRank-Api-Key'), `${res.status} ${res.headers.get('access-control-allow-methods')}`);
}

// 2) Non-GET rejected
{
  const res = await call('https://proxy.test/?path=/categories', { method: 'POST' });
  const body = await json(res);
  check('POST: 405 METHOD_NOT_ALLOWED', res.status === 405 && body?.code === 'METHOD_NOT_ALLOWED', `${res.status} ${JSON.stringify(body)}`);
}

// 3) Health
{
  const res = await call('https://proxy.test/?health=1');
  const body = await json(res);
  const txt = JSON.stringify(body);
  check('health(env): configured=true · 키 미노출', res.status === 200 && body?.ok === true && body?.configured === true && !txt.includes(TEST_KEY) && res.headers.get('cache-control') === 'no-store', txt);
  const res2 = await call('https://proxy.test/?health=1', {}, { env: {}, upstreamBase: MOCK_BASE, fetchImpl: fetch });
  const body2 = await json(res2);
  check('health(키 없음): configured=false', res2.status === 200 && body2?.configured === false && body2?.auth_source === 'none', JSON.stringify(body2));
  const res3 = await call('https://proxy.test/?health=1', { headers: { 'X-GenRank-Api-Key': USER_KEY } }, { env: {}, upstreamBase: MOCK_BASE, fetchImpl: fetch });
  const body3 = await json(res3);
  check('health(내 키 헤더): configured=true · auth_source=request', res3.status === 200 && body3?.configured === true && body3?.auth_source === 'request', JSON.stringify(body3));
}

// 4) Path whitelist
for (const [label, p] of [
  ['비허용 경로 /entities/search', '/entities/search'],
  ['경로 순회 /categories/../entities', '/categories/../entities/search'],
  ['이중 슬래시 //evil.com', '//evil.com/categories'],
  ['POST 전용 /categories/{key}/rankings 외 하위 경로', '/categories/services-food/unknown'],
  ['경로 아닌 값', 'categories/models'],
]) {
  const before = upstreamLog.length;
  const res = await call(`https://proxy.test/?path=${encodeURIComponent(p)}`);
  const body = await json(res);
  check(`화이트리스트 차단: ${label} → 400 PATH_NOT_ALLOWED`, (res.status === 400 || res.status === 401) && body?.code === 'PATH_NOT_ALLOWED', `${res.status} ${JSON.stringify(body)}`);
}
{
  const res = await call('https://proxy.test/?path=/categories/services-food/rankings&language=ko&foo=bar');
  const body = await json(res);
  check('쿼리 화이트리스트: 미허용 파라미터 foo → 400 QUERY_NOT_ALLOWED', res.status === 400 && body?.code === 'QUERY_NOT_ALLOWED', `${res.status} ${JSON.stringify(body)}`);
}
{
  const res = await call('https://proxy.test/?path=/categories/services-food/rankings&language=jp');
  const body = await json(res);
  check('쿼리 검증: language=jp → 400 INVALID_QUERY', res.status === 400 && body?.code === 'INVALID_QUERY', `${res.status} ${JSON.stringify(body)}`);
}
{
  const res = await call('https://proxy.test/?path=/questions/results&slugs=a/b');
  const body = await json(res);
  check('쿼리 검증: slugs=a/b → 400 INVALID_QUERY', res.status === 400 && body?.code === 'INVALID_QUERY', `${res.status} ${JSON.stringify(body)}`);
}

// 5) Allowed request → upstream auth + cache header + forwarded params
{
  const before = upstreamLog.length;
  const res = await call('https://proxy.test/?path=/categories/services-food/rankings&language=ko&limit=20&urls=3');
  const body = await json(res);
  const up = upstreamLog[before];
  const text = JSON.stringify(body);
  check('허용 경로: 200 · Cache-Control 장기 캐시(24h·SWR 7일)', res.status === 200 && res.headers.get('cache-control') === CACHE_CONTROL && CACHE_CONTROL.includes('s-maxage=86400') && CACHE_CONTROL.includes('stale-while-revalidate=604800'), `${res.status} ${res.headers.get('cache-control')}`);
  check('업스트림 호출: Authorization Bearer(환경변수 키) · User-Agent', up?.auth === `Bearer ${TEST_KEY}` && up?.ua === 'geoscope-genrank-proxy/1.0', JSON.stringify(up));
  check('허용 쿼리만 전달(path 제외 · language/limit/urls 순서 유지)', up?.path === '/categories/services-food/rankings' && up?.search === '?language=ko&limit=20&urls=3', `${up?.path}${up?.search}`);
  check('업스트림 응답 본문 그대로 통과 · 키 미노출', body?.week_start === '2026-12-20' && !text.includes(TEST_KEY), text.slice(0, 160));
  check('CORS 응답 헤더 + X-Proxy-Cache MISS', res.headers.get('access-control-allow-origin') === '*' && res.headers.get('x-proxy-cache') === 'MISS', `${res.headers.get('access-control-allow-origin')} / ${res.headers.get('x-proxy-cache')}`);
}
{
  const before = upstreamLog.length;
  const res = await call('https://proxy.test/?path=/categories/services-food/matrix');
  const up = upstreamLog[before];
  check('language 없으면 기본 language=ko 로 전달', res.status === 200 && up?.search === '?language=ko', `${res.status} ${up?.search}`);
}

// 6) Upstream error passthrough
{
  const res = await call('https://proxy.test/?path=/categories/unknown-cat/rankings&language=ko');
  const body = await json(res);
  check('업스트림 404: 상태·본문 그대로 · Cache-Control no-store', res.status === 404 && body?.code === 'NOT_FOUND' && res.headers.get('cache-control') === 'no-store', `${res.status} ${JSON.stringify(body)}`);
}
{
  const res = await call('https://proxy.test/?path=/categories/limited/rankings&language=ko');
  const body = await json(res);
  check('업스트림 429: Retry-After 전달', res.status === 429 && res.headers.get('retry-after') === '7' && body?.code === 'RATE_LIMITED', `${res.status} retry=${res.headers.get('retry-after')}`);
}

// 6b) 429 protection: in-flight coalescing · stale-if-429 · cooldown
{
  resetProxyStateForTests();
  const before = slowHits;
  const [r1, r2, r3] = await Promise.all([
    call('https://proxy.test/?path=/categories/slow-cat/rankings&language=ko'),
    call('https://proxy.test/?path=/categories/slow-cat/rankings&language=ko'),
    call('https://proxy.test/?path=/categories/slow-cat/rankings&language=ko'),
  ]);
  const bodies = await Promise.all([r1, r2, r3].map((r) => json(r)));
  const caches = [r1, r2, r3].map((r) => r.headers.get('x-proxy-cache'));
  check(
    'in-flight 요청 병합: 동시 3회 → 업스트림 1회 · 모두 200',
    slowHits - before === 1 && [r1, r2, r3].every((r) => r.status === 200) && bodies.every((b) => b?.slow === true),
    `upstream=${slowHits - before} caches=${caches.join(',')}`,
  );
  check('병합된 응답 표시(X-Proxy-Cache COALESCED/MISS)', caches.includes('COALESCED') && caches.includes('MISS'), caches.join(','));
}
{
  resetProxyStateForTests();
  const a = await call('https://proxy.test/?path=/categories/flaky/rankings&language=ko');
  const aBody = await json(a);
  check('flaky 1차: 200 성공 본문 저장', a.status === 200 && aBody?.flaky === true && flakyHits === 1, `${a.status} hits=${flakyHits}`);
  const b = await call('https://proxy.test/?path=/categories/flaky/rankings&language=ko');
  const bBody = await json(b);
  check(
    '업스트림 429 → 직전 성공 응답으로 폴백(X-Proxy-Cache STALE · 200)',
    b.status === 200 && b.headers.get('x-proxy-cache') === 'STALE' && b.headers.get('x-proxy-upstream-status') === '429' && bBody?.flaky === true && flakyHits === 2,
    `${b.status} cache=${b.headers.get('x-proxy-cache')} up=${b.headers.get('x-proxy-upstream-status')} hits=${flakyHits}`,
  );
  const c = await call('https://proxy.test/?path=/categories/flaky/rankings&language=ko');
  const cBody = await json(c);
  check(
    '429 쿨다운 중: 업스트림 재호출 없이 STALE 응답 · Retry-After 안내',
    c.status === 200 && c.headers.get('x-proxy-cache') === 'STALE' && cBody?.flaky === true && flakyHits === 2 && Number(c.headers.get('retry-after')) >= 1,
    `${c.status} hits=${flakyHits} retry=${c.headers.get('retry-after')}`,
  );
}
{
  resetProxyStateForTests();
  const before = limitedHits;
  const a = await call('https://proxy.test/?path=/categories/limited/rankings&language=ko');
  const aBody = await json(a);
  const b = await call('https://proxy.test/?path=/categories/limited/rankings&language=ko');
  const bBody = await json(b);
  check(
    '스테일 없는 429: 깔끔한 JSON RATE_LIMITED + 쿨다운 동안 업스트림 재호출 0',
    a.status === 429 && aBody?.code === 'RATE_LIMITED' && b.status === 429 && bBody?.code === 'RATE_LIMITED' && limitedHits - before === 1 && Number(b.headers.get('retry-after')) >= 1,
    `a=${a.status} b=${b.status} hits=${limitedHits - before} retry=${b.headers.get('retry-after')}`,
  );
  check('parseRetryAfterSeconds: 숫자·HTTP 날짜·기본값 처리', parseRetryAfterSeconds('7') === 7 && parseRetryAfterSeconds(new Date(Date.now() + 5000).toUTCString()) >= 1 && parseRetryAfterSeconds(null) === 15, 'parse ok');
  resetProxyStateForTests();
}

// 7) Allowed question endpoints
{
  const res = await call('https://proxy.test/?path=/questions/results&slugs=health-vitamins-best-omega3,food-delivery-services-ko&language=ko');
  const body = await json(res);
  check('허용: /questions/results (벌크 slugs)', res.status === 200 && body?.results?.[0]?.question?.slug === 'q1', `${res.status} ${JSON.stringify(body)}`);
}
{
  const res = await call('https://proxy.test/?path=/questions/food-delivery-services-ko/results&language=ko');
  const body = await json(res);
  check('허용: /questions/{slug}/results', res.status === 200 && body?.question?.slug === 'food-delivery-services-ko', `${res.status} ${JSON.stringify(body)}`);
}
{
  const res = await call('https://proxy.test/?path=/models&language=ko&scope=national');
  check('허용: /models?scope=national', res.status === 200, `${res.status}`);
}
{
  const res = await call('https://proxy.test/?path=/models&scope=regional');
  const body = await json(res);
  check('허용: /models?scope=regional', res.status === 200 && body?.models?.length === 1, `${res.status}`);
}
{
  const res = await call('https://proxy.test/?path=/models&scope=global');
  const body = await json(res);
  check('쿼리 검증: scope=global → 400 INVALID_QUERY', res.status === 400 && body?.code === 'INVALID_QUERY', `${res.status} ${JSON.stringify(body)}`);
}
{
  const res = await call('https://proxy.test/?path=/models');
  const body = await json(res);
  check('허용: /models', res.status === 200 && body?.models?.length === 1, `${res.status}`);
}

// 8) Auth guards
{
  const res = await call('https://proxy.test/?path=/models', {}, { env: {}, upstreamBase: MOCK_BASE, fetchImpl: fetch });
  const body = await json(res);
  check('서버 키 없음 → 500 SERVER_NOT_CONFIGURED', res.status === 500 && body?.code === 'SERVER_NOT_CONFIGURED', `${res.status} ${JSON.stringify(body)}`);
}
{
  const res = await call('https://proxy.test/?path=/models', { headers: { 'X-GenRank-Api-Key': 'not-a-genrank-key' } });
  const body = await json(res);
  check('형식이 틀린 내 API 키 → 400 INVALID_API_KEY', res.status === 400 && body?.code === 'INVALID_API_KEY', `${res.status} ${JSON.stringify(body)}`);
}
{
  const before = upstreamLog.length;
  const res = await call('https://proxy.test/?path=/models', { headers: { 'X-GenRank-Api-Key': USER_KEY } });
  const up = upstreamLog[before];
  const body = await json(res);
  check('내 API 키 헤더가 서버 키보다 우선 · 응답에 내 키 미노출', res.status === 200 && up?.auth === `Bearer ${USER_KEY}` && !JSON.stringify(body).includes(USER_KEY), JSON.stringify(up));
}

// 9) Cloudflare Worker adapter + Workers Cache API
{
  const realFetch = globalThis.fetch;
  const inserted = [];
  globalThis.fetch = async (input, init) => {
    const u = String(input);
    if (u.startsWith('https://www.genrank.com/api/v2')) {
      const r = await realFetch(u.replace('https://www.genrank.com/api/v2', MOCK_BASE), init);
      inserted.push({ url: u, auth: init?.headers?.Authorization });
      return r;
    }
    return realFetch(input, init);
  };
  const store = new Map();
  const fakeCache = {
    async match(req) {
      const hit = store.get(req.url);
      return hit ? hit.clone() : undefined;
    },
    async put(req, res) {
      store.set(req.url, res.clone());
    },
  };
  const hadCaches = 'caches' in globalThis;
  const prevCaches = globalThis.caches;
  globalThis.caches = { default: fakeCache };
  try {
    const wEnv = { GENRANK_API_KEY: TEST_KEY };
    const ctx = { waitUntil() {} };
    const req1 = new Request('https://geoscope-proxy.workers.dev/?path=/categories/services-food/rankings&language=ko&limit=20');
    const res1 = await worker.fetch(req1, wEnv, ctx);
    const body1 = await json(res1);
    check('Worker 어댑터: ?path= 호출 200 · 캐시 헤더 · MISS', res1.status === 200 && res1.headers.get('cache-control') === CACHE_CONTROL && res1.headers.get('x-proxy-cache') === 'MISS' && body1?.week_start === '2026-12-20', `${res1.status} ${res1.headers.get('x-proxy-cache')}`);
    const hitsBefore = inserted.length;
    const res2 = await worker.fetch(req1, wEnv, ctx);
    const body2 = await json(res2);
    check('Worker Cache API: 두 번째 호출 HIT · 업스트림 재호출 없음', res2.status === 200 && res2.headers.get('x-proxy-cache') === 'HIT' && body2?.week_start === '2026-12-20' && inserted.length === hitsBefore, `${res2.headers.get('x-proxy-cache')} hits=${inserted.length - hitsBefore}`);
    // 429 stale fallback through the Workers Cache API stale copy (flaky route).
    // 1) fresh response stored + stale copy stored; 2) simulate the fresh entry expiring
    //    and the in-memory state being on another isolate; 3) upstream now answers 429.
    resetProxyStateForTests();
    const reqFlaky = new Request('https://geoscope-proxy.workers.dev/?path=/categories/flaky/rankings&language=ko');
    flakyHits = 0; // restart the flaky route sequence for the Workers Cache API test
    const flakyHitsBefore = flakyHits;
    const rf1 = await worker.fetch(reqFlaky, wEnv, ctx);
    resetProxyStateForTests();
    for (const keyUrl of [...store.keys()]) {
      if (!keyUrl.includes('__geoscope_stale=1')) store.delete(keyUrl);
    }
    const rf2 = await worker.fetch(new Request(reqFlaky.url), wEnv, ctx);
    const rfBody = await json(rf2);
    check(
      'Worker Cache API: 업스트림 429 시 저장된 직전 성공 응답을 STALE로 반환',
      rf1.status === 200 && rf2.status === 200 && rf2.headers.get('x-proxy-cache') === 'STALE' && rfBody?.flaky === true && flakyHits - flakyHitsBefore === 2,
      `rf1=${rf1.status} rf2=${rf2.status} cache=${rf2.headers.get('x-proxy-cache')} hits=${flakyHits - flakyHitsBefore}`,
    );
    resetProxyStateForTests();
    const req3 = new Request('https://geoscope-proxy.workers.dev/api/genrank/categories/services-food/matrix?language=ko');
    const res3 = await worker.fetch(req3, wEnv, ctx);
    check('Worker 어댑터: /api/genrank/{path} 경로 형태도 허용', res3.status === 200, `${res3.status}`);
    const req4 = new Request('https://geoscope-proxy.workers.dev/?health=1');
    const res4 = await worker.fetch(req4, wEnv, ctx);
    const body4 = await json(res4);
    check('Worker 어댑터: health configured=true', res4.status === 200 && body4?.service === 'geoscope-genrank-proxy' && body4?.configured === true, JSON.stringify(body4));
  } finally {
    globalThis.fetch = realFetch;
    if (hadCaches) globalThis.caches = prevCaches;
    else delete globalThis.caches;
  }
}

// 10) Vercel Edge Function adapter
{
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (input, init) => {
    const u = String(input);
    if (u.startsWith('https://www.genrank.com/api/v2')) return realFetch(u.replace('https://www.genrank.com/api/v2', MOCK_BASE), init);
    return realFetch(input, init);
  };
  const prev = process.env.GENRANK_API_KEY;
  process.env.GENRANK_API_KEY = TEST_KEY;
  try {
    const res = await vercelHandler(new Request('https://geoscope.vercel.app/api/genrank?path=/models&language=ko'));
    const body = await json(res);
    check('Vercel 어댑터: /api/genrank?path= 200 · Cache-Control · 모델 응답', res.status === 200 && res.headers.get('cache-control') === CACHE_CONTROL && body?.models?.length === 1 && res.headers.get('access-control-allow-origin') === '*', `${res.status} ${res.headers.get('cache-control')}`);
    const bad = await vercelHandler(new Request('https://geoscope.vercel.app/api/genrank?path=/entities/search&language=ko'));
    const badBody = await json(bad);
    check('Vercel 어댑터: 비허용 경로 차단', bad.status === 400 && badBody?.code === 'PATH_NOT_ALLOWED', `${bad.status} ${JSON.stringify(badBody)}`);
    const health = await vercelHandler(new Request('https://geoscope.vercel.app/api/genrank?health=1'));
    const hb = await json(health);
    check('Vercel 어댑터: health configured=true · cache 장기 캐시', health.status === 200 && hb?.configured === true && hb?.cache === CACHE_CONTROL, JSON.stringify(hb));
  } finally {
    globalThis.fetch = realFetch;
    if (prev === undefined) delete process.env.GENRANK_API_KEY;
    else process.env.GENRANK_API_KEY = prev;
  }
}

mock.close();

const passed = results.filter((r) => r.ok).length;
console.log(`GeoScope proxy test: ${passed}/${results.length} checks passed, failures=${failures}`);
for (const r of results.filter((x) => !x.ok)) console.log(`FAIL  ${r.name}  → ${r.detail}`);
const report = { total: results.length, passed, failures, checks: results };
fs.mkdirSync(path.join(ROOT, 'raw'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'raw', 'proxy-test-report.json'), JSON.stringify(report, null, 2));
process.exit(failures ? 1 : 0);
