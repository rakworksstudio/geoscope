#!/usr/bin/env node
// GeoScope v10 — SSRF + URL inspector + /api/check-url unit tests (no external network).

import {
  validateUrl,
  isPrivateAddress,
  checkUrl,
  extractMetadata,
  parseUrlPathDate,
  classifyFreshness,
  decodeHtmlEntities,
  isExcludedSourceHost,
  extractNaverBlogDate,
  naverPostViewTarget,
} from '../shared/url-check.js';
import { handleCheckUrlRequest, resetCheckEndpointState, CHECK_RATE_LIMIT } from '../shared/check-endpoint.js';
import worker from '../worker/index.js';
import { RateLimiter } from '../worker/rate-limiter.js';

let failures = 0;
const results = [];
function check(name, cond, detail = '') {
  if (!cond) {
    failures += 1;
    console.log(`FAIL ${name}${detail ? ` :: ${String(detail).slice(0, 240)}` : ''}`);
  }
  results.push({ ok: !!cond, name, detail: cond ? '' : String(detail).slice(0, 300) });
}

const PUBLIC_RESOLVER = async () => ['93.184.216.34'];
const NOW = Date.parse('2026-12-22T03:00:00Z');

// ---------- 1) SSRF validation ----------
const blocked = [
  ['ftp scheme', 'ftp://example.com/file'],
  ['file scheme', 'file:///etc/passwd'],
  ['javascript scheme', 'javascript:alert(1)'],
  ['data scheme', 'data:text/html,hi'],
  ['localhost', 'http://localhost/'],
  ['localhost subdomain', 'http://foo.localhost/'],
  ['loopback v4', 'http://127.0.0.1/'],
  ['loopback v4 127.1.2.3', 'http://127.1.2.3/'],
  ['decimal loopback', 'http://2130706433/'],
  ['hex loopback', 'http://0x7f000001/'],
  ['0.0.0.0', 'http://0.0.0.0/'],
  ['10/8', 'http://10.1.2.3/'],
  ['172.16/12', 'http://172.20.1.1/'],
  ['192.168/16', 'http://192.168.0.1/'],
  ['CGNAT 100.64/10', 'http://100.64.1.1/'],
  ['link-local metadata', 'http://169.254.169.254/latest/meta-data/'],
  ['multicast', 'http://224.0.0.1/'],
  ['IPv6 loopback', 'http://[::1]/'],
  ['IPv6 unique local', 'http://[fc00::1]/'],
  ['IPv6 link-local', 'http://[fe80::1]/'],
  ['IPv6 mapped loopback', 'http://[::ffff:127.0.0.1]/'],
  ['metadata host', 'http://metadata.google.internal/computeMetadata/v1/'],
  ['dot local', 'http://printer.local/'],
  ['dot internal', 'http://service.internal/'],
  ['single label host', 'http://intranet/'],
  ['non-standard port', 'https://example.com:8443/'],
  ['HTTP on 443? port remains', 'http://example.com:443/'],
  ['credentials in URL', 'https://user:pass@example.com/'],
  ['credentials host trick', 'https://example.com@evil.com/'],
  ['URL too long', `https://example.com/${'a'.repeat(2100)}`],
  ['whitespace/newline', 'https://example.com/a b'],
  ['empty', ''],
];
for (const [label, url] of blocked) {
  const r = await validateUrl(url, { resolveHost: PUBLIC_RESOLVER });
  check(`SSRF block: ${label}`, r.ok === false, JSON.stringify(r));
}

const allowed = [
  ['normal https', 'https://example.com/post'],
  ['normal http', 'http://example.com/post'],
  ['default https port', 'https://example.com:443/post'],
  ['default http port', 'http://example.com:80/post'],
  ['query URL', 'https://example.com/search?q=1&b=2'],
];
for (const [label, url] of allowed) {
  const r = await validateUrl(url, { resolveHost: PUBLIC_RESOLVER });
  check(`allow: ${label}`, r.ok === true, JSON.stringify(r));
}

{
  const r = await validateUrl('https://public-domain.com/', { resolveHost: async () => ['127.0.0.1'] });
  check('DNS resolves to private IP → blocked', !r.ok && r.code === 'PRIVATE_ADDRESS', JSON.stringify(r));
  const r2 = await validateUrl('https://public-domain.com/', { resolveHost: async () => ['10.0.0.7'] });
  check('DNS resolves to 10/8 → blocked', !r2.ok && r2.code === 'PRIVATE_ADDRESS', JSON.stringify(r2));
  const r3 = await validateUrl('https://public-domain.com/', { resolveHost: async () => [] });
  check('DNS no addresses → DNS_UNRESOLVED', !r3.ok && r3.code === 'DNS_UNRESOLVED', JSON.stringify(r3));
  const r4 = await validateUrl('https://public-domain.com/', { resolveHost: async () => { throw Object.assign(new Error('nx'), { code: 'ENOTFOUND' }); } });
  check('DNS lookup error → DNS_UNRESOLVED', !r4.ok && r4.code === 'DNS_UNRESOLVED', JSON.stringify(r4));
}
check('isPrivateAddress: public IP false', isPrivateAddress('93.184.216.34') === false);
check('isPrivateAddress: 169.254.169.254 true', isPrivateAddress('169.254.169.254') === true);
check('isPrivateAddress: 2001:4860:4860::8888 false', isPrivateAddress('2001:4860:4860::8888') === false);

// ---------- 2) metadata parsing ----------
{
  const html = `<!doctype html><html><head>
    <title>  오래된 &amp; 좋은 글  </title>
    <meta property="article:published_time" content="2019-03-04T05:06:07Z">
    <meta property="article:modified_time" content="2021-06-01T00:00:00Z">
  </head><body>ok</body></html>`;
  const m = extractMetadata(html, {}, 'https://example.com/post', NOW);
  check('meta title decoded/trimmed', m.pageTitle === '오래된 & 좋은 글', m.pageTitle);
  check('meta published/modified parsed', m.publishedAt === '2019-03-04T05:06:07.000Z' && m.modifiedAt === '2021-06-01T00:00:00.000Z', JSON.stringify(m));
  check('freshness old from modified date', m.freshness === 'old' && m.dateBasis === 'meta:article:modified_time', JSON.stringify(m));

  const html2 = `<html><head><script type="application/ld+json">{"@context":"https://schema.org","@type":"Article","datePublished":"2026-10-01T00:00:00Z","dateModified":"2026-11-01T00:00:00Z"}</script><title>News</title></head></html>`;
  const m2 = extractMetadata(html2, {}, 'https://example.com/news', NOW);
  check('JSON-LD dates parsed', m2.publishedAt === '2026-10-01T00:00:00.000Z' && m2.modifiedAt === '2026-11-01T00:00:00.000Z', JSON.stringify(m2));
  check('JSON-LD freshness fresh (≤6m)', m2.freshness === 'fresh', JSON.stringify(m2));

  const html3 = `<html><head><title>No Date</title></head><body>none</body></html>`;
  const m3 = extractMetadata(html3, {}, 'https://example.com/no-date', NOW);
  check('no date anywhere → unknown (never invented)', m3.freshness === 'unknown' && m3.effectiveDate === null, JSON.stringify(m3));

  const m4 = extractMetadata('<html><head><title>H</title></head></html>', { 'last-modified': 'Mon, 01 Jan 2024 00:00:00 GMT' }, 'https://example.com/x', NOW);
  check('Last-Modified header fallback parsed', m4.effectiveDate === '2024-01-01T00:00:00.000Z' && m4.dateBasis === 'header:last-modified' && m4.freshness === 'old', JSON.stringify(m4));

  const m5 = extractMetadata('<html><head><title>P</title></head></html>', {}, 'https://example.com/2020/05/12/hello-world', NOW);
  check('URL path /YYYY/MM/DD/ parsed', m5.effectiveDate === '2020-05-12T00:00:00.000Z' && m5.dateBasis === 'url_path', JSON.stringify(m5));

  check('URL path /notice/1943 is NOT a year', parseUrlPathDate('https://example.com/notice/1943') === null, JSON.stringify(parseUrlPathDate('https://example.com/notice/1943')));
  check('URL path jenny-2018 is NOT a date', parseUrlPathDate('https://blog.naver.com/jenny-2018/224516227945') === null);
  check('URL path /2026/25/ (month invalid) not a date', parseUrlPathDate('https://example.com/2026/25/foo') === null);
  check('URL path /2026/03/ matched', parseUrlPathDate('https://example.com/2026/03/slug')?.precision === 'month');
  check('URL path /2024-06-02-slug not falsely matched', parseUrlPathDate('https://example.com/2024-06-02-slug') === null);

  check('freshness thresholds 183/548 days', classifyFreshness(183) === 'fresh' && classifyFreshness(184) === 'caution' && classifyFreshness(548) === 'caution' && classifyFreshness(549) === 'old');
  check('HTML entity decode', decodeHtmlEntities('a &amp; b &#x41; &#66;') === 'a & b A B');
}

// ---------- 2b) v12 date precedence (JSON-LD dateModified → meta modified → published → path → Last-Modified) ----------
{
  const yesterday = new Date(NOW - 24 * 3600 * 1000).toUTCString();
  // Regression asked for by the review: publication 2015-03-01 + Last-Modified yesterday must be OLD, not fresh.
  const html = `<html><head><title>Old post</title><meta property="article:published_time" content="2015-03-01T00:00:00Z"></head></html>`;
  const m = extractMetadata(html, { 'last-modified': yesterday }, 'https://example.com/blog/old-post', NOW);
  check('date precedence: published 2015 + Last-Modified yesterday → old (published wins)', m.freshness === 'old' && m.effectiveDate === '2015-03-01T00:00:00.000Z' && m.dateBasis === 'meta:article:published_time', JSON.stringify(m));
  check('date precedence: server Last-Modified kept separately (serverModifiedAt)', typeof m.serverModifiedAt === 'string' && m.serverModifiedAt.startsWith(new Date(NOW - 24 * 3600 * 1000).toISOString().slice(0, 10)), m.serverModifiedAt);

  // JSON-LD dateModified beats meta article:modified_time
  const html2 = `<html><head><script type="application/ld+json">{"@type":"Article","dateModified":"2026-11-20T00:00:00Z"}</script><meta property="article:modified_time" content="2025-01-01T00:00:00Z"></head></html>`;
  const m2 = extractMetadata(html2, {}, 'https://example.com/a', NOW);
  check('date precedence: JSON-LD dateModified → meta 수정일 → …', m2.dateBasis === 'jsonld:dateModified' && m2.freshness === 'fresh', JSON.stringify(m2));

  // Publication date beats URL path date, which beats Last-Modified
  const html3 = `<html><head><meta property="article:published_time" content="2020-02-02T00:00:00Z"></head></html>`;
  const m3 = extractMetadata(html3, { 'last-modified': yesterday }, 'https://example.com/2026/01/01/hello', NOW);
  check('date precedence: published (2020) beats URL path (2026) and Last-Modified', m3.effectiveDate === '2020-02-02T00:00:00.000Z' && m3.dateBasis === 'meta:article:published_time' && m3.freshness === 'old', JSON.stringify(m3));
  const m4 = extractMetadata('<html><head><title>t</title></head></html>', { 'last-modified': yesterday }, 'https://example.com/2019/05/06/hello', NOW);
  check('date precedence: URL path date beats Last-Modified', m4.dateBasis === 'url_path' && m4.effectiveDate === '2019-05-06T00:00:00.000Z' && m4.freshness === 'old', JSON.stringify(m4));
  const m5 = extractMetadata('<html><head><title>t</title></head></html>', { 'last-modified': yesterday }, 'https://example.com/plain', NOW);
  check('date precedence: Last-Modified only as last resort', m5.dateBasis === 'header:last-modified' && m5.freshness === 'fresh', JSON.stringify(m5));
}

// ---------- 2c) v12 GenRank exclusion + Naver Blog date reading ----------
{
  check('excluded host: genrank.com', isExcludedSourceHost('genrank.com') === true);
  check('excluded host: www.genrank.com', isExcludedSourceHost('www.genrank.com') === true);
  check('excluded host: sub.genrank.com', isExcludedSourceHost('sub.genrank.com') === true);
  check('excluded host: notgenrank.com is NOT excluded', isExcludedSourceHost('notgenrank.com') === false);
  check('excluded host: genrank.com.evil.com is NOT excluded', isExcludedSourceHost('genrank.com.evil.com') === false);

  let fetchCalls = 0;
  const noFetch = async () => {
    fetchCalls += 1;
    throw new Error('must not fetch');
  };
  const ex = await checkUrl('https://www.genrank.com/ko-kr/q/gaming-mobile-best-general-3', {
    fetchImpl: noFetch,
    resolveHost: async () => {
      throw new Error('must not resolve DNS');
    },
    nowMs: NOW,
  });
  check('checkUrl GenRank host → excluded with 0 fetch / 0 DNS', ex.status === 'excluded' && ex.excluded === true && ex.error === 'EXCLUDED_SOURCE_SITE' && fetchCalls === 0, JSON.stringify(ex));

  // Naver Blog: PC frame → PostView.naver (se_publishDate, KST)
  const frame = `<html><head><title>블로그</title></head><body><iframe src="https://blog.naver.com/PostView.naver?blogId=someone&amp;logNo=224522124420&amp;redirect=Dlog"></iframe></body></html>`;
  const postView = `<html><body><span class="se_publishDate pcol2">2019. 8. 12. 9:05</span></body></html>`;
  const naverFetch = mockFetch({
    'https://blog.naver.com/someone/224522124420': { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: frame },
    'https://blog.naver.com/PostView.naver?blogId=someone&logNo=224522124420': { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: postView },
  });
  const nb = await checkUrl('https://blog.naver.com/someone/224522124420', { fetchImpl: naverFetch, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('Naver Blog PC frame → PostView.naver se_publishDate → old (KST converted)', nb.status === 'alive' && nb.effectiveDate === '2019-08-12T00:05:00.000Z' && nb.dateBasis === 'naver:se_publishDate' && nb.freshness === 'old' && nb.naverPublishedAt === '2019-08-12T00:05:00.000Z', JSON.stringify(nb));
  check('Naver Blog PostView fetch validated: 2 fetch calls (frame + PostView)', naverFetch.calls.length === 2, naverFetch.calls.length);

  // Naver Blog mobile page carries blog_date directly (no second fetch)
  const mobileHtml = `<html><body><p class="blog_date"><span class="txt">2026. 12. 18. 21:57</span></p></body></html>`;
  const mobileFetch = mockFetch({
    'https://m.blog.naver.com/someone/224522124420': { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: mobileHtml },
  });
  const nbm = await checkUrl('https://m.blog.naver.com/someone/224522124420', { fetchImpl: mobileFetch, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('Naver Blog mobile blog_date read from the mobile page itself', nbm.dateBasis === 'naver:blog_date' && nbm.effectiveDate === '2026-12-18T12:57:00.000Z' && nbm.freshness === 'fresh' && mobileFetch.calls.length === 1, JSON.stringify(nbm));

  // PostView redirect to a non-Naver host is refused (no follow)
  const redirectFetch = mockFetch({
    'https://blog.naver.com/x/123': { status: 200, headers: { 'content-type': 'text/html' }, body: '<iframe src="https://blog.naver.com/PostView.naver?blogId=x&logNo=123"></iframe>' },
    'https://blog.naver.com/PostView.naver?blogId=x&logNo=123': { status: 302, headers: { location: 'https://evil.example/steal' } },
    'https://evil.example/steal': { status: 200, body: '<span class="se_publishDate">2020. 1. 1. 1:00</span>' },
  });
  const nbr = await checkUrl('https://blog.naver.com/x/123', { fetchImpl: redirectFetch, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('Naver PostView redirect to non-Naver host refused → date stays unknown', nbr.status === 'alive' && nbr.effectiveDate === null && nbr.freshness === 'unknown' && !redirectFetch.calls.some((c) => /evil\.example/.test(c.url)), JSON.stringify(nbr));

  check('extractNaverBlogDate(se_publishDate)', extractNaverBlogDate('<span class="se_publishDate pcol2">2021. 1. 1. 23:06</span>')?.iso === '2021-01-01T14:06:00.000Z');
  check('extractNaverBlogDate(blog_date)', extractNaverBlogDate('<p class="blog_date">\n<span class="txt">2023. 2. 9. 10:00</span></p>')?.iso === '2023-02-09T01:00:00.000Z');
  check('naverPostViewTarget from m.PostView URL', naverPostViewTarget('https://m.blog.naver.com/PostView.naver?blogId=travel_kcm&categoryNo=11&logNo=222220552238&proxyReferer=') === 'https://m.blog.naver.com/PostView.naver?blogId=travel_kcm&logNo=222220552238');
  check('naverPostViewTarget rejects non-Naver host', naverPostViewTarget('https://example.com/PostView.naver?blogId=a&logNo=1') === null);

  // HTTP 202 + AWS WAF challenge → challenge (not alive)
  const challengeFetch = mockFetch({
    'https://news.jkn.co.kr/post/1': { status: 202, headers: { 'x-amzn-waf-action': 'challenge', 'content-length': '0' }, body: '' },
  });
  const ch = await checkUrl('https://news.jkn.co.kr/post/1', { fetchImpl: challengeFetch, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('HTTP 202 WAF challenge → status challenge (not alive)', ch.status === 'challenge' && ch.httpCode === 202 && ch.error === 'BOT_CHALLENGE', JSON.stringify(ch));

  // 429 records Retry-After seconds for the audit retry loop
  const raFetch = mockFetch({ 'https://example.com/rate': { status: 429, headers: { 'retry-after': '7' } } });
  const rar = await checkUrl('https://example.com/rate', { fetchImpl: raFetch, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('HTTP 429 → blocked + retryAfterSeconds parsed', rar.status === 'blocked' && rar.httpCode === 429 && rar.retryAfterSeconds === 7, JSON.stringify(rar));
}

// ---------- 3) checkUrl status + redirect + timeout ----------
function mockFetch(routes) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const route = routes[url] || routes['*'];
    if (!route) throw new Error(`unexpected fetch ${url}`);
    if (typeof route === 'function') return route(url, init);
    if (route.throw) throw route.throw;
    const res = new Response(route.body || '', { status: route.status || 200, headers: route.headers || {} });
    return res;
  };
  fn.calls = calls;
  return fn;
}

{
  const fetchImpl = mockFetch({
    'https://example.com/good': { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' }, body: '<html><head><title>Fresh Page</title><meta property="article:published_time" content="2026-12-01T00:00:00Z"></head></html>' },
    'https://example.com/dead': { status: 404 },
    'https://example.com/gone': { status: 410 },
    'https://example.com/blocked': { status: 403 },
    'https://example.com/error': { status: 500 },
  });
  const good = await checkUrl('https://example.com/good', { fetchImpl, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('checkUrl 200 → alive/fresh/title/http', good.status === 'alive' && good.httpCode === 200 && good.freshness === 'fresh' && good.pageTitle === 'Fresh Page', JSON.stringify(good));
  const dead = await checkUrl('https://example.com/dead', { fetchImpl, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('checkUrl 404 → dead', dead.status === 'dead' && dead.httpCode === 404, JSON.stringify(dead));
  const gone = await checkUrl('https://example.com/gone', { fetchImpl, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('checkUrl 410 → dead', gone.status === 'dead' && gone.httpCode === 410, JSON.stringify(gone));
  const blk = await checkUrl('https://example.com/blocked', { fetchImpl, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('checkUrl 403 → blocked', blk.status === 'blocked' && blk.httpCode === 403, JSON.stringify(blk));
  const err = await checkUrl('https://example.com/error', { fetchImpl, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('checkUrl 500 → error', err.status === 'error' && err.httpCode === 500, JSON.stringify(err));
}

{
  // Redirect public → public: followed and re-validated
  const fetchImpl = mockFetch({
    'https://example.com/old': { status: 301, headers: { location: '/new' } },
    'https://example.com/new': { status: 200, headers: { 'content-type': 'text/html' }, body: '<title>New URL</title>' },
  });
  const r = await checkUrl('https://example.com/old', { fetchImpl, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('redirect followed: 1 redirect, finalUrl, alive', r.status === 'alive' && r.redirects === 1 && r.finalUrl === 'https://example.com/new' && r.pageTitle === 'New URL', JSON.stringify(r));
  check('redirect fetch called twice', fetchImpl.calls.length === 2, fetchImpl.calls.length);
}

{
  // Redirect to private IP is blocked at the hop, second fetch never happens
  const fetchImpl = mockFetch({
    'https://example.com/go': { status: 302, headers: { location: 'http://127.0.0.1/admin' } },
    'http://127.0.0.1/admin': { status: 200, body: 'secret' },
  });
  const r = await checkUrl('https://example.com/go', { fetchImpl, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('redirect to 127.0.0.1 → blocked, not fetched', r.status === 'blocked' && String(r.error).startsWith('REDIRECT_BLOCKED') && fetchImpl.calls.length === 1, JSON.stringify(r));
}

{
  const fetchImpl = mockFetch({ '*': { status: 302, headers: { location: 'https://example.com/loop' } } });
  const r = await checkUrl('https://example.com/loop', { fetchImpl, resolveHost: PUBLIC_RESOLVER, nowMs: NOW, maxRedirects: 3 });
  check('redirect loop > max → TOO_MANY_REDIRECTS error', r.status === 'error' && r.error === 'TOO_MANY_REDIRECTS' && fetchImpl.calls.length === 4, JSON.stringify(r));
}

{
  const fetchImpl = async () => {
    throw Object.assign(new Error('aborted'), { name: 'AbortError' });
  };
  const r = await checkUrl('https://example.com/slow', { fetchImpl, resolveHost: PUBLIC_RESOLVER, nowMs: NOW });
  check('timeout/abort → timeout', r.status === 'timeout' && r.error === 'TIMEOUT', JSON.stringify(r));
}

{
  const r = await checkUrl('http://127.0.0.1/', { fetchImpl: async () => { throw new Error('should not fetch'); }, nowMs: NOW });
  check('checkUrl SSRF target → invalid, no fetch', r.status === 'invalid' && r.error === 'PRIVATE_ADDRESS', JSON.stringify(r));
}

// ---------- 4) /api/check-url endpoint (cache / coalescing / rate limit) ----------
const okHtml = '<html><head><title>Endpoint Page</title><meta property="article:published_time" content="2026-11-20T00:00:00Z"></head></html>';
const endpointFetch = mockFetch({
  'https://example.com/a': { status: 200, headers: { 'content-type': 'text/html' }, body: okHtml },
  'https://example.com/slow': () => new Promise((resolve) => setTimeout(() => resolve(new Response(okHtml, { status: 200, headers: { 'content-type': 'text/html' } })), 80)),
});
const endpointOpts = {
  fetchImpl: endpointFetch,
  resolveHost: PUBLIC_RESOLVER,
  now: () => NOW,
  env: { ALLOWED_ORIGIN: '*' },
};
const callEndpoint = (url, init = {}, opts = endpointOpts) => handleCheckUrlRequest(new Request(url, init), opts);

{
  resetCheckEndpointState();
  const opt = await callEndpoint('https://worker.test/api/check-url?url=https%3A%2F%2Fexample.com%2Fa', { method: 'OPTIONS' });
  check('endpoint OPTIONS → 204 + CORS', opt.status === 204 && opt.headers.get('access-control-allow-origin') === '*');

  const post = await callEndpoint('https://worker.test/api/check-url', { method: 'POST' });
  check('endpoint POST → 405', post.status === 405);

  const missing = await callEndpoint('https://worker.test/api/check-url');
  const mj = await missing.json();
  check('endpoint missing url → 400 URL_REQUIRED', missing.status === 400 && mj.code === 'URL_REQUIRED', JSON.stringify(mj));

  const ssrf = await callEndpoint('https://worker.test/api/check-url?url=http%3A%2F%2F169.254.169.254%2Flatest%2Fmeta-data%2F');
  const sj = await ssrf.json();
  check('endpoint SSRF 169.254.169.254 → 400 PRIVATE_ADDRESS', ssrf.status === 400 && sj.code === 'PRIVATE_ADDRESS', JSON.stringify(sj));

  const health = await callEndpoint('https://worker.test/api/check-url?health=1');
  const hj = await health.json();
  check('endpoint health → service metadata', health.status === 200 && hj.ok && hj.service === 'geoscope-citation-check', JSON.stringify(hj));
}

{
  resetCheckEndpointState();
  const ip = { 'CF-Connecting-IP': '203.0.113.10' };
  const r1 = await callEndpoint('https://worker.test/api/check-url?url=https%3A%2F%2Fexample.com%2Fa', { headers: ip });
  const j1 = await r1.json();
  check('endpoint first check → 200 MISS, alive/fresh', r1.status === 200 && j1.ok && j1.status === 'alive' && j1.freshness === 'fresh' && r1.headers.get('X-Check-Cache') === 'MISS', JSON.stringify(j1).slice(0, 200));
  const r2 = await callEndpoint('https://worker.test/api/check-url?url=https%3A%2F%2Fexample.com%2Fa', { headers: ip });
  const j2 = await r2.json();
  check('endpoint second identical check → cache HIT (no second fetch)', r2.headers.get('X-Check-Cache') === 'HIT' && j2.ok && endpointFetch.calls.filter((c) => c.url === 'https://example.com/a').length === 1, JSON.stringify(j2).slice(0, 200));
}

{
  resetCheckEndpointState();
  const ip = { 'CF-Connecting-IP': '203.0.113.11' };
  const before = endpointFetch.calls.filter((c) => c.url === 'https://example.com/slow').length;
  const [a, b] = await Promise.all([
    callEndpoint('https://worker.test/api/check-url?url=https%3A%2F%2Fexample.com%2Fslow', { headers: ip }),
    callEndpoint('https://worker.test/api/check-url?url=https%3A%2F%2Fexample.com%2Fslow', { headers: ip }),
  ]);
  const after = endpointFetch.calls.filter((c) => c.url === 'https://example.com/slow').length;
  const states = [a.headers.get('X-Check-Cache'), b.headers.get('X-Check-Cache')];
  check('concurrent identical checks coalesced → one fetch', after - before === 1 && states.includes('COALESCED'), `${states} fetches=${after - before}`);
}

{
  resetCheckEndpointState();
  const ip = { 'CF-Connecting-IP': '203.0.113.12' };
  let lastStatus = 0;
  let limited = null;
  for (let i = 0; i <= CHECK_RATE_LIMIT; i += 1) {
    const res = await callEndpoint('https://worker.test/api/check-url?url=https%3A%2F%2Fexample.com%2Fa', { headers: ip });
    lastStatus = res.status;
    if (res.status === 429) limited = { res, body: await res.json() };
  }
  check(`rate limit after ${CHECK_RATE_LIMIT}/min → 429 RATE_LIMITED + Retry-After`, lastStatus === 429 && limited?.body?.code === 'RATE_LIMITED' && Number(limited.res.headers.get('retry-after')) >= 1, JSON.stringify(limited?.body));
}

{
  // Worker adapter routes /api/check-url (SSRF rejected without any upstream fetch).
  const res = await worker.fetch(new Request('https://worker.test/api/check-url?url=http%3A%2F%2F127.0.0.1%2F'), {});
  const body = await res.json();
  check('worker/index.js routes /api/check-url → PRIVATE_ADDRESS', res.status === 400 && body.code === 'PRIVATE_ADDRESS', `${res.status} ${JSON.stringify(body)}`);
}

// ---------- 5) v12: GenRank proxy retired (404) + health routes ----------
{
  for (const probe of [
    'https://worker.test/?path=/categories&limit=3',
    'https://worker.test/?path=/models',
    'https://worker.test/?health=1',
    'https://worker.test/api/categories',
    'https://worker.test/api/check-url/extra',
  ]) {
    const res = await worker.fetch(new Request(probe), {});
    const body = await res.json().catch(() => ({}));
    check(`worker: non-check path → 404 (${new URL(probe).search || new URL(probe).pathname})`, res.status === 404 && body.code === 'NOT_FOUND', `${res.status} ${JSON.stringify(body)}`);
  }
  const health = await worker.fetch(new Request('https://worker.test/api/health'), {});
  const hj = await health.json();
  check('worker: /api/health → 200 liveness (no GenRank data)', health.status === 200 && hj.ok === true && hj.service === 'geoscope-citation-check' && !('total' in hj), JSON.stringify(hj));
}

// ---------- 6) v12: excluded endpoint answer + Durable Object rate limiter ----------
{
  resetCheckEndpointState();
  const ip = { 'CF-Connecting-IP': '203.0.113.30' };
  const exRes = await callEndpoint('https://worker.test/api/check-url?url=https%3A%2F%2Fwww.genrank.com%2Fko-kr%2Fq%2Fx', { headers: ip });
  const exJson = await exRes.json();
  check('endpoint GenRank URL → 200 status excluded, 0 upstream fetch', exRes.status === 200 && exJson.status === 'excluded' && exJson.excluded === true && exJson.error === 'EXCLUDED_SOURCE_SITE' && endpointFetch.calls.every((c) => !/genrank/.test(c.url)), JSON.stringify(exJson).slice(0, 200));
}

{
  // Fake Durable Object namespace with an exact per-key counter (same contract as worker/rate-limiter.js).
  const buckets = new Map();
  const fakeDo = (limit) => ({
    idFromName: (name) => name,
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
  resetCheckEndpointState();
  const opts = { ...endpointOpts, env: { ...endpointOpts.env, RATE_LIMIT_DO: fakeDo(CHECK_RATE_LIMIT) } };
  const ip = { 'CF-Connecting-IP': '203.0.113.40' };
  let firstLimitedAt = 0;
  let statuses = [];
  for (let i = 1; i <= 30; i += 1) {
    const res = await handleCheckUrlRequest(new Request('https://worker.test/api/check-url?url=https%3A%2F%2Fexample.com%2Fa', { headers: ip }), opts);
    statuses.push(res.status);
    if (res.status === 429 && !firstLimitedAt) firstLimitedAt = i;
  }
  check('Durable Object rate limit: 30 consecutive calls → 20 allowed, 21st onward 429', firstLimitedAt === 21 && statuses.slice(0, 20).every((s) => s === 200) && statuses.slice(20).every((s) => s === 429), statuses.join(','));

  // Direct DO handler sanity check (against the real class with a tiny in-memory storage stub)
  const store = new Map();
  const stubState = { storage: { get: async (k) => store.get(k), put: async (k, v) => store.set(k, v) } };
  const doObj = new RateLimiter(stubState, {});
  let okCount = 0;
  let denied = 0;
  for (let i = 0; i < 25; i += 1) {
    const r = await doObj.fetch(new Request('https://rate-limit.internal/limit?limit=20&period=60000'));
    const v = await r.json();
    if (v.success) okCount += 1;
    else denied += 1;
  }
  check('RateLimiter DO: 25 calls in one window → 20 success, 5 denied with retryAfter', okCount === 20 && denied === 5, `${okCount}/${denied}`);
}

console.log(`\nURL check / SSRF tests: ${results.filter((r) => r.ok).length}/${results.length} passed, ${failures} failed.`);
if (failures > 0) process.exit(1);
