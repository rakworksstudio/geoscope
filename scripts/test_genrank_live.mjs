#!/usr/bin/env node
// GeoScope v13 — unit tests for the GenRank.com API v2 live bridge (shared/genrank-live.js + worker/index.js).
//
// Run: node scripts/test_genrank_live.mjs

import worker from '../worker/index.js';
import {
  handleGenRankLiveRequest,
  resetGenRankLiveState,
  GENRANK_API_BASE,
  GENRANK_LIVE_RATE_LIMIT,
} from '../shared/genrank-live.js';

const results = [];
let failures = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  if (!ok) {
    failures += 1;
    console.log(`✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const FAKE_KEY = 'grk_fake_key_for_tests'; // short on purpose: never matches the key-shaped secret scanner

function mockFetch(routes) {
  const calls = [];
  const fn = async (url, init = {}) => {
    const u = String(url);
    calls.push({ url: u, headers: init.headers || {} });
    for (const [match, handler] of Object.entries(routes)) {
      if (u === match) {
        const out = typeof handler === 'function' ? handler(u, init) : handler;
        if (out && out.__status) {
          return new Response(out.body ? JSON.stringify(out.body) : '', {
            status: out.__status,
            headers: { 'Content-Type': 'application/json', ...(out.headers || {}) },
          });
        }
        return new Response(JSON.stringify(out), { status: 200, headers: { 'Content-Type': 'application/json' } });
      }
    }
    return new Response(JSON.stringify({ error: 'unexpected', code: 'TEST_UNEXPECTED' }), { status: 500 });
  };
  fn.calls = calls;
  return fn;
}

const RUNS_URL = `${GENRANK_API_BASE}/runs?language=ko&weeks=2`;
const runsBody = {
  meta: { api_version: 'v2', language: 'ko', methodology_version: '7.3', generated_at: '2026-12-28T23:21:29.804Z' },
  runs: [
    { id: 'a', week_start: '2026-12-27', status: 'failed', questions_total: 3, questions_completed: 0, completed_at: null },
    { id: 'b', week_start: '2026-12-27', status: 'completed', questions_total: 500, questions_completed: 500, completed_at: '2026-12-27T13:15:17.011899+00:00' },
    { id: 'c', week_start: '2026-12-20', status: 'completed', questions_total: 2938, questions_completed: 2938, completed_at: '2026-12-19T16:32:51.590323+00:00' },
  ],
};

// ---------- 1) overview: allowlisted upstream, slim summary, key never echoed ----------
{
  resetGenRankLiveState();
  const fetchImpl = mockFetch({ [RUNS_URL]: runsBody });
  const res = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/overview', { headers: { 'CF-Connecting-IP': '198.51.100.1' } }), {
    env: { GENRANK_API_KEY: FAKE_KEY },
    fetchImpl,
    now: () => Date.parse('2026-12-29T00:00:00Z'),
  });
  const body = await res.json();
  const raw = JSON.stringify(body);
  check('overview → 200 ok + source GenRank.com API v2', res.status === 200 && body.ok === true && body.source === 'GenRank.com API v2', raw.slice(0, 200));
  check('overview → latest completed week 2026-12-27 (500/500) methodology 7.3', body.week_start === '2026-12-27' && body.status === 'completed' && body.questions_total === 500 && body.questions_completed === 500 && body.methodology_version === '7.3', raw.slice(0, 200));
  check('overview → exactly one upstream call to the fixed runs path', fetchImpl.calls.length === 1 && fetchImpl.calls[0].url === RUNS_URL, JSON.stringify(fetchImpl.calls.map((c) => c.url)));
  check('overview → Bearer key was sent to GenRank.com upstream', fetchImpl.calls[0].headers.Authorization === `Bearer ${FAKE_KEY}`);
  check('overview → response body/headers never contain the API key', !raw.includes(FAKE_KEY) && ![...res.headers.values()].join(' ').includes(FAKE_KEY));
  check('overview → cache MISS on first call', body.cache === 'MISS' && res.headers.get('x-live-cache') === 'MISS');
  check('overview → fetchedAt from now()', body.fetchedAt === '2026-12-29T00:00:00.000Z');
}

// ---------- 2) overview: second call served from in-isolate cache (no upstream call) ----------
{
  const fetchImpl = mockFetch({ [RUNS_URL]: runsBody });
  const res = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/overview', { headers: { 'CF-Connecting-IP': '198.51.100.1' } }), {
    env: { GENRANK_API_KEY: FAKE_KEY },
    fetchImpl,
    now: () => Date.parse('2026-12-29T00:10:00Z'),
  });
  const body = await res.json();
  check('overview → in-isolate cache HIT, zero upstream calls', res.status === 200 && body.cache === 'HIT' && fetchImpl.calls.length === 0, `${res.status} ${body.cache} ${fetchImpl.calls.length}`);
}

// ---------- 3) overview: edge Cache API hit after isolate reset ----------
{
  resetGenRankLiveState();
  const store = new Map();
  const fakeCache = {
    match: async (req) => (store.has(req.url) ? new Response(store.get(req.url), { status: 200, headers: { 'Content-Type': 'application/json' } }) : undefined),
    put: async (req, res) => {
      store.set(req.url, await res.text());
    },
  };
  const fetchImpl1 = mockFetch({ [RUNS_URL]: runsBody });
  const r1 = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/overview', { headers: { 'CF-Connecting-IP': '198.51.100.2' } }), {
    env: { GENRANK_API_KEY: FAKE_KEY },
    fetchImpl: fetchImpl1,
    cache: fakeCache,
    now: () => Date.parse('2026-12-29T00:00:00Z'),
  });
  await r1.json();
  await new Promise((r) => setTimeout(r, 5));
  resetGenRankLiveState();
  const fetchImpl2 = mockFetch({ [RUNS_URL]: runsBody });
  const r2 = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/overview', { headers: { 'CF-Connecting-IP': '198.51.100.3' } }), {
    env: { GENRANK_API_KEY: FAKE_KEY },
    fetchImpl: fetchImpl2,
    cache: fakeCache,
    now: () => Date.parse('2026-12-29T00:05:00Z'),
  });
  const b2 = await r2.json();
  check('overview → edge cache HIT after isolate reset (0 upstream calls, key not stored in cache)', r2.status === 200 && b2.cache === 'HIT' && fetchImpl2.calls.length === 0 && ![...store.values()].join('').includes(FAKE_KEY), `${r2.status} ${b2.cache} ${fetchImpl2.calls.length}`);
}

// ---------- 4) question: allowlisted path, slim summary, no raw response text ----------
{
  resetGenRankLiveState();
  const slug = 'accommodations-best-general';
  const qUrl = `${GENRANK_API_BASE}/questions/${slug}/results?language=ko`;
  const qBody = {
    meta: { api_version: 'v2', methodology_version: '7.3', measured_at: '2026-12-26T15:53:33.443+00:00' },
    question: { slug, text: '가성비 좋은 비즈니스호텔 추천해 줘', status: 'active' },
    week_start: '2026-12-27',
    methodology_version: '7.3',
    models: [
      { model_id: 'm1', name: 'Claude Haiku 5.5', provider: 'Anthropic' },
      { model_id: 'm2', name: 'GPT-6 Luna', provider: 'OpenAI' },
    ],
    responses: [
      { model_id: 'm1', status: 'ok', response_text: 'RAW_AI_TEXT_MUST_NOT_LEAK', citations: [{ url: 'https://a.example/1' }, { url: 'https://b.example/2' }], measured_at: '2026-12-26T15:53:33Z' },
      { model_id: 'm2', status: 'ok', response_text: 'RAW_AI_TEXT_MUST_NOT_LEAK', citations: [{ url: 'https://b.example/2' }, { url: 'https://c.example/3' }, { url: 'https://d.example/4' }] },
    ],
  };
  const fetchImpl = mockFetch({ [qUrl]: qBody });
  const res = await handleGenRankLiveRequest(new Request(`https://worker.test/api/genrank/question?slug=${slug}`, { headers: { 'CF-Connecting-IP': '198.51.100.4' } }), {
    env: { GENRANK_API_KEY: FAKE_KEY },
    fetchImpl,
    now: () => Date.parse('2026-12-29T00:00:00Z'),
  });
  const body = await res.json();
  const raw = JSON.stringify(body);
  check('question → 200, allowlisted upstream path called once', res.status === 200 && fetchImpl.calls.length === 1 && fetchImpl.calls[0].url === qUrl, `${res.status} ${fetchImpl.calls.map((c) => c.url)}`);
  check('question → summary fields (week, model/response count, citations)', body.ok === true && body.week_start === '2026-12-27' && body.response_count === 2 && body.model_count === 2 && body.citation_total === 5 && body.unique_citations === 4, raw.slice(0, 300));
  check('question → per-response names and counts only, raw AI response text excluded', body.responses[0].name === 'Claude Haiku 5.5' && body.responses[0].citations === 2 && !raw.includes('RAW_AI_TEXT_MUST_NOT_LEAK') && !raw.includes(FAKE_KEY));
  // v14: the citation URL list itself (so the page can run a live question check)
  const citeB = body.citations?.find((c) => c.url === 'https://b.example/2');
  const citeA = body.citations?.find((c) => c.url === 'https://a.example/1');
  check('question → v14 citation URL list with citing models + count (unique URLs, API order)', Array.isArray(body.citations) && body.citations.length === 4 && citeB && citeB.models.join(',') === 'Claude Haiku 5.5,GPT-6 Luna' && citeB.count === 2 && citeA && citeA.models.join(',') === 'Claude Haiku 5.5' && body.citations_truncated === false, JSON.stringify(body.citations));
  check('question → citation list still excludes the API key and raw AI response text', !JSON.stringify(body.citations).includes(FAKE_KEY) && !raw.includes('RAW_AI_TEXT_MUST_NOT_LEAK'));
}

// ---------- 4b) v14: citation list cap + malformed upstream rows are tolerated ----------
{
  resetGenRankLiveState();
  const slug = 'v14-citation-cap';
  const qUrl = `${GENRANK_API_BASE}/questions/${slug}/results?language=ko`;
  const many = Array.from({ length: 70 }, (_, i) => ({ url: `https://c${i}.example/p`, title: `  제목   ${i}  `, domain: `c${i}.example` }));
  const qBody = {
    meta: { methodology_version: '7.3' },
    question: { slug, text: '질문', status: 'active' },
    week_start: '2026-12-27',
    models: [{ model_id: 'm1', name: 'GPT-6 Luna' }, null, 'not-an-object'],
    responses: [
      { model_id: 'm1', status: 'ok', response_text: 'RAW_AI_TEXT_MUST_NOT_LEAK', citations: many },
      null,
      { model_id: 'm1', status: 'ok', citations: [null, { url: 'not-a-url' }, { url: 'https://c0.example/p' }] },
    ],
  };
  const fetchImpl = mockFetch({ [qUrl]: qBody });
  const res = await handleGenRankLiveRequest(new Request(`https://worker.test/api/genrank/question?slug=${slug}`, { headers: { 'CF-Connecting-IP': '198.51.100.14' } }), {
    env: { GENRANK_API_KEY: FAKE_KEY },
    fetchImpl,
    now: () => Date.parse('2026-12-29T00:00:00Z'),
  });
  const body = await res.json();
  const raw = JSON.stringify(body);
  check('question → malformed upstream rows (null model/response/citation, non-http url) do not throw', res.status === 200 && body.ok === true, raw.slice(0, 200));
  check('question → citation list capped at 60 + citations_truncated=true', body.citations.length === 60 && body.citations_truncated === true && body.citations[0].title === '제목 0' && !body.citations.some((c) => !/^https?:\/\//.test(c.url)), `${body.citations.length} ${body.citations_truncated}`);
  check('question → unique_citations counts every citation url string (70 http + 1 non-http); raw text/key not leaked', body.unique_citations === 71 && !raw.includes('RAW_AI_TEXT_MUST_NOT_LEAK') && !raw.includes(FAKE_KEY), `${body.unique_citations}`);
}

// ---------- 5) validation: bad slug, unknown path, method, missing key, upstream error ----------
{
  resetGenRankLiveState();
  const fetchImpl = mockFetch({});
  const bad = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/question?slug=../../secret', { headers: { 'CF-Connecting-IP': '198.51.100.5' } }), {
    env: { GENRANK_API_KEY: FAKE_KEY },
    fetchImpl,
  });
  const badBody = await bad.json();
  check('question → invalid slug 400 INVALID_SLUG with no upstream call', bad.status === 400 && badBody.code === 'INVALID_SLUG' && fetchImpl.calls.length === 0, `${bad.status} ${JSON.stringify(badBody)}`);

  const noSlug = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/question', { headers: { 'CF-Connecting-IP': '198.51.100.6' } }), {
    env: { GENRANK_API_KEY: FAKE_KEY },
    fetchImpl,
  });
  check('question → missing slug 400', noSlug.status === 400 && fetchImpl.calls.length === 0);

  const unknown = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/categories', { headers: { 'CF-Connecting-IP': '198.51.100.7' } }), {
    env: { GENRANK_API_KEY: FAKE_KEY },
    fetchImpl,
  });
  const unknownBody = await unknown.json();
  check('unknown /api/genrank/* path → 404 NOT_FOUND, no upstream call', unknown.status === 404 && unknownBody.code === 'NOT_FOUND' && fetchImpl.calls.length === 0);

  const post = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/overview', { method: 'POST', headers: { 'CF-Connecting-IP': '198.51.100.8' } }), { env: { GENRANK_API_KEY: FAKE_KEY }, fetchImpl });
  check('POST → 405 METHOD_NOT_ALLOWED', post.status === 405);

  const pre = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/overview', { method: 'OPTIONS' }), { env: { GENRANK_API_KEY: FAKE_KEY }, fetchImpl });
  check('OPTIONS → 204 CORS preflight', pre.status === 204 && pre.headers.get('access-control-allow-origin') !== null);

  const noKey = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/overview', { headers: { 'CF-Connecting-IP': '198.51.100.9' } }), { env: {}, fetchImpl });
  const noKeyBody = await noKey.json();
  check('missing GENRANK_API_KEY → 503 GENRANK_NOT_CONFIGURED, no upstream call', noKey.status === 503 && noKeyBody.code === 'GENRANK_NOT_CONFIGURED' && fetchImpl.calls.length === 0);

  const failFetch = mockFetch({ [RUNS_URL]: { __status: 429, body: { error: 'rate', code: 'RATE_LIMITED' }, headers: { 'Retry-After': '12' } } });
  const up = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/overview', { headers: { 'CF-Connecting-IP': '198.51.100.10' } }), { env: { GENRANK_API_KEY: FAKE_KEY }, fetchImpl: failFetch });
  const upBody = await up.json();
  check('upstream 429 → 502 GENRANK_UPSTREAM (no key leak)', up.status === 502 && upBody.ok === false && upBody.code === 'GENRANK_UPSTREAM' && !JSON.stringify(upBody).includes(FAKE_KEY), `${up.status} ${JSON.stringify(upBody)}`);

  const throwFetch = async () => {
    throw new Error('network down');
  };
  const net = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/overview', { headers: { 'CF-Connecting-IP': '198.51.100.11' } }), { env: { GENRANK_API_KEY: FAKE_KEY }, fetchImpl: throwFetch });
  check('upstream network error → 502 (snapshot fallback stays alive)', net.status === 502);
}

// ---------- 6) per-IP rate limit via the shared Durable Object class (bucket gr:{ip}) ----------
{
  resetGenRankLiveState();
  const buckets = new Map();
  const seenIds = [];
  const fakeDo = (limit) => ({
    idFromName: (name) => {
      seenIds.push(name);
      return name;
    },
    get: (id) => ({
      fetch: async () => {
        const now = Date.now();
        let b = buckets.get(id);
        if (!b || now - b.t >= 60000) b = { t: now, n: 0 };
        buckets.set(id, b);
        if (b.n >= limit) return new Response(JSON.stringify({ success: false, remaining: 0, retryAfter: 30 }), { status: 200 });
        b.n += 1;
        return new Response(JSON.stringify({ success: true, remaining: limit - b.n, retryAfter: 0 }), { status: 200 });
      },
    }),
  });
  const fetchImpl = mockFetch({ [RUNS_URL]: runsBody });
  const env = { GENRANK_API_KEY: FAKE_KEY, RATE_LIMIT_DO: fakeDo(GENRANK_LIVE_RATE_LIMIT) };
  let firstLimitedAt = 0;
  const statuses = [];
  for (let i = 1; i <= GENRANK_LIVE_RATE_LIMIT + 5; i += 1) {
    const res = await handleGenRankLiveRequest(new Request('https://worker.test/api/genrank/overview', { headers: { 'CF-Connecting-IP': '198.51.100.20' } }), { env, fetchImpl });
    statuses.push(res.status);
    if (res.status === 429 && !firstLimitedAt) firstLimitedAt = i;
  }
  check(`DO rate limit: ${GENRANK_LIVE_RATE_LIMIT} allowed, ${GENRANK_LIVE_RATE_LIMIT + 1}st onward 429`, firstLimitedAt === GENRANK_LIVE_RATE_LIMIT + 1 && statuses.slice(0, GENRANK_LIVE_RATE_LIMIT).every((s) => s === 200) && statuses.slice(GENRANK_LIVE_RATE_LIMIT).every((s) => s === 429), statuses.join(','));
  check('DO bucket is separate from the URL checker (gr:{ip})', seenIds[0] === 'gr:198.51.100.20', seenIds[0]);
}

// ---------- 7) worker/index.js routing ----------
{
  resetGenRankLiveState();
  const noKeyOverview = await worker.fetch(new Request('https://worker.test/api/genrank/overview', { headers: { 'CF-Connecting-IP': '198.51.100.30' } }), {});
  const nb = await noKeyOverview.json();
  check('worker routes /api/genrank/overview → live handler (503 without secret)', noKeyOverview.status === 503 && nb.code === 'GENRANK_NOT_CONFIGURED', `${noKeyOverview.status} ${JSON.stringify(nb)}`);

  const other = await worker.fetch(new Request('https://worker.test/api/genrank/models', { headers: { 'CF-Connecting-IP': '198.51.100.31' } }), {});
  const ob = await other.json();
  check('worker: /api/genrank/models → 404 NOT_FOUND', other.status === 404 && ob.code === 'NOT_FOUND', `${other.status}`);

  const oldProxy = await worker.fetch(new Request('https://worker.test/?path=/categories'), {});
  check('worker: old open proxy still 404', oldProxy.status === 404);
  const health = await worker.fetch(new Request('https://worker.test/api/health'), {});
  check('worker: /api/health still 200', health.status === 200);
}

console.log(`\nGenRank live bridge tests: ${results.filter((r) => r.ok).length}/${results.length} passed, ${failures} failed.`);
if (failures > 0) process.exit(1);
