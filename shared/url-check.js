// GeoScope — citation URL inspector core.
//
// Shared by:
//   - the Cloudflare Worker endpoint  /api/check-url  (shared/check-endpoint.js → worker/index.js)
//   - the static audit builder        scripts/audit-citations.mjs (Node.js)
//   - unit tests                      scripts/test_url_check.mjs
//
// What it does
//   1. Validates a user-supplied URL against SSRF: only http/https, no credentials,
//      no non-standard port, no localhost / private / link-local / metadata hosts or IPs,
//      no single-label internal host names, and every DNS answer is checked. Redirects are
//      followed manually (bounded hop count) and re-validated at every hop.
//   2. Performs a real HTTP GET (Range request, bounded body read) and classifies the
//      survival status: alive / dead (404·410) / blocked (401·403·429·451…) / challenge
//      (HTTP 202 bot check with no body) / timeout / error / invalid. GenRank.com hosts are
//      `excluded` without any network request (they are the source site itself).
//   3. Extracts the real publication/modification signals that the page actually exposes:
//      <meta article:published_time|article:modified_time|og:updated_time>, JSON-LD
//      datePublished/dateModified/uploadDate, URL path date, and Last-Modified header.
//      For Naver Blog posts the publication date is read from PostView.naver (se_publishDate)
//      or the mobile page (blog_date) through a separately SSRF-validated hop.
//      Date precedence: JSON-LD dateModified → meta modification date → JSON-LD/meta
//      publication date → URL path date → HTTP Last-Modified (server time, last resort).
//      Nothing is guessed: when no date can be established the freshness is `unknown`.
//   4. Classifies freshness relative to the check time: fresh (≤ 6 months) / caution
//      (6–18 months) / old (> 18 months) / unknown.
//
// No runtime-specific imports, so the exact same module runs in Workers, Node 20+ and tests.

export const CHECK_USER_AGENT = 'GeoScope-CitationAudit/1.0 (citation freshness inspector; +https://geoscope-21z.pages.dev/)';
export const MAX_URL_LENGTH = 2048;
export const DEFAULT_TIMEOUT_MS = 5000;
export const DEFAULT_MAX_REDIRECTS = 5;
export const MAX_BODY_BYTES = 128 * 1024;

export const FRESH_MAX_DAYS = 183; // ~6 months
export const CAUTION_MAX_DAYS = 548; // ~18 months

export const EXCLUDED_SOURCE_HOST = 'genrank.com';
const NAVER_BLOG_HOSTS = new Set(['blog.naver.com', 'm.blog.naver.com']);

/** GenRank.com and its subdomains are the source site: never send them an automated request. */
export function isExcludedSourceHost(hostname) {
  const h = String(hostname || '').toLowerCase().replace(/\.$/, '');
  return h === EXCLUDED_SOURCE_HOST || h.endsWith(`.${EXCLUDED_SOURCE_HOST}`);
}

export function isNaverBlogHost(hostname) {
  return NAVER_BLOG_HOSTS.has(String(hostname || '').toLowerCase());
}

const BLOCKED_EXACT_HOSTS = new Set([
  'localhost',
  'localhost.localdomain',
  'ip6-localhost',
  'ip6-loopback',
  'metadata',
  'metadata.google.internal',
  'metadata.goog',
  'instance-data',
  'host.docker.internal',
  'gateway.docker.internal',
  'kubernetes.default',
  'kubernetes.default.svc',
]);

const BLOCKED_HOST_SUFFIXES = [
  '.localhost',
  '.local',
  '.localdomain',
  '.internal',
  '.intranet',
  '.corp',
  '.home',
  '.home.arpa',
  '.lan',
  '.private',
  '.test',
  '.invalid',
  '.example',
  '.onion',
];

const IPV4_RE = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/;

function parseIPv4(host) {
  const m = IPV4_RE.exec(host);
  if (!m) return null;
  const octets = m.slice(1).map(Number);
  if (octets.some((n) => n < 0 || n > 255)) return null;
  return octets;
}

function isPrivateIPv4(octets) {
  const [a, b, c] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 127) return true; // loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64.0.0/10
  if (a === 169 && b === 254) return true; // link-local incl. 169.254.169.254
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 0 && c === 0) return true; // 192.0.0.0/24
  if (a === 192 && b === 0 && c === 2) return true; // TEST-NET-1
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 88 && c === 99) return true; // 6to4 relay
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmark
  if (a === 198 && b === 51 && c === 100) return true; // TEST-NET-2
  if (a === 203 && b === 0 && c === 113) return true; // TEST-NET-3
  if (a >= 224) return true; // multicast + reserved + broadcast
  return false;
}

function isPrivateIPv6(host) {
  const h = host.toLowerCase().replace(/^\[|\]$/g, '').replace(/%.*$/, '');
  if (!h.includes(':')) return false;
  if (h === '::' || h === '0:0:0:0:0:0:0:0') return true;
  if (h === '::1' || h === '0:0:0:0:0:0:0:1') return true;

  // IPv4-mapped / IPv4-compatible forms (::ffff:127.0.0.1, ::ffff:7f00:1, ::127.0.0.1)
  const mappedDotted = /^::(?:ffff:)?(\d{1,3}(?:\.\d{1,3}){3})$/.exec(h);
  if (mappedDotted) {
    const v4 = parseIPv4(mappedDotted[1]);
    return !v4 || isPrivateIPv4(v4);
  }
  const mappedHex = /^::ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(h);
  if (mappedHex) {
    const hi = parseInt(mappedHex[1], 16);
    const lo = parseInt(mappedHex[2], 16);
    return isPrivateIPv4([(hi >> 8) & 255, hi & 255, (lo >> 8) & 255, lo & 255]);
  }

  const first = h.split(':')[0];
  const firstVal = parseInt(first || '0', 16);
  if (Number.isNaN(firstVal)) return true;
  if ((firstVal & 0xfe00) === 0xfc00) return true; // fc00::/7 unique local
  if ((firstVal & 0xffc0) === 0xfe80) return true; // fe80::/10 link-local
  if ((firstVal & 0xff00) === 0xff00) return true; // multicast
  if (h.startsWith('2001:db8:')) return true; // documentation
  if (h.startsWith('100::')) return true; // discard
  return false;
}

/** True when an IP literal or resolved IP address is private, loopback, link-local, metadata, etc. */
export function isPrivateAddress(address) {
  let value = String(address || '').trim().toLowerCase();
  if (!value) return true;
  if (value.startsWith('[') && value.endsWith(']')) value = value.slice(1, -1);
  value = value.replace(/%.*$/, '');
  const v4 = parseIPv4(value);
  if (v4) return isPrivateIPv4(v4);
  if (value.includes(':')) return isPrivateIPv6(value);
  return false;
}

function isIpLiteral(host) {
  if (parseIPv4(host)) return true;
  return host.includes(':');
}

function fail(code, message) {
  return { ok: false, code, message };
}

/**
 * Validate a candidate URL for SSRF safety.
 * @param {string} raw
 * @param {{resolveHost?: (hostname:string)=>Promise<string[]>}} [opts]
 * @returns {Promise<{ok:true,url:string,hostname:string}|{ok:false,code:string,message:string}>}
 */
export async function validateUrl(raw, opts = {}) {
  if (typeof raw !== 'string') return fail('INVALID_URL', 'URL이 올바르지 않습니다.');
  const trimmed = raw.trim();
  if (!trimmed) return fail('URL_REQUIRED', 'URL이 필요합니다.');
  if (trimmed.length > MAX_URL_LENGTH) return fail('URL_TOO_LONG', 'URL이 너무 깁니다(최대 2048자).');
  if (/[\u0000-\u001f\u007f\s]/.test(trimmed)) return fail('INVALID_URL', 'URL에 허용되지 않는 문자나 공백이 있습니다.');

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return fail('INVALID_URL', 'URL 형식을 해석할 수 없습니다.');
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return fail('URL_SCHEME_NOT_ALLOWED', 'http:// 또는 https:// URL만 검사할 수 있습니다.');
  }
  if (parsed.username || parsed.password) {
    return fail('URL_CREDENTIALS_NOT_ALLOWED', '사용자 이름·비밀번호가 포함된 URL은 검사할 수 없습니다.');
  }
  // URL normalizes default ports away. Any remaining port is non-standard for this check.
  if (parsed.port) {
    return fail('URL_PORT_NOT_ALLOWED', '표준 포트(80/443) 외의 URL은 검사할 수 없습니다.');
  }

  let host = parsed.hostname.toLowerCase();
  if (!host) return fail('INVALID_URL', '호스트 이름이 없습니다.');
  if (host.endsWith('.')) host = host.slice(0, -1);
  if (!host) return fail('INVALID_URL', '호스트 이름이 없습니다.');

  if (host.startsWith('[') && host.endsWith(']')) host = host.slice(1, -1);

  if (BLOCKED_EXACT_HOSTS.has(host)) return fail('HOST_NOT_ALLOWED', '내부/로컬 호스트는 검사할 수 없습니다.');
  if (BLOCKED_HOST_SUFFIXES.some((suffix) => host.endsWith(suffix))) {
    return fail('HOST_NOT_ALLOWED', '내부/로컬 도메인은 검사할 수 없습니다.');
  }

  const ipLiteral = isIpLiteral(host);
  if (ipLiteral) {
    if (isPrivateAddress(host)) return fail('PRIVATE_ADDRESS', '사설·로컬·링크로컬 IP 주소는 검사할 수 없습니다.');
  } else {
    if (!host.includes('.')) return fail('HOST_NOT_ALLOWED', '단일 라벨(내부) 호스트 이름은 검사할 수 없습니다.');
    if (!/^[a-z0-9.-]+$/.test(host) && !host.includes(':')) {
      // Internationalized domains are already punycoded by URL; reject anything malformed.
      return fail('HOST_NOT_ALLOWED', '호스트 이름 형식이 올바르지 않습니다.');
    }
    if (typeof opts.resolveHost === 'function') {
      let addresses;
      try {
        addresses = await opts.resolveHost(host);
      } catch (err) {
        return fail('DNS_UNRESOLVED', `호스트 이름을 확인할 수 없습니다: ${String(err?.code || err?.message || err).slice(0, 80)}`);
      }
      if (!Array.isArray(addresses) || addresses.length === 0) {
        return fail('DNS_UNRESOLVED', '호스트 이름에 연결된 IP 주소가 없습니다.');
      }
      for (const addr of addresses) {
        if (isPrivateAddress(addr)) {
          return fail('PRIVATE_ADDRESS', '이 호스트 이름은 사설·로컬 IP로 연결되어 차단했습니다.');
        }
      }
    }
  }

  return { ok: true, url: parsed.href, hostname: host };
}

// ---------- HTML / metadata parsing ----------

const NAMED_ENTITIES = {
  amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ',
  middot: '·', hellip: '…', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘',
  ldquo: '“', rdquo: '”', copy: '©', reg: '®', trade: '™',
};

export function decodeHtmlEntities(input) {
  return String(input || '')
    .replace(/&#x([0-9a-f]+);/gi, (_, hex) => {
      try {
        return String.fromCodePoint(parseInt(hex, 16));
      } catch {
        return _;
      }
    })
    .replace(/&#(\d+);/g, (_, dec) => {
      try {
        return String.fromCodePoint(parseInt(dec, 10));
      } catch {
        return _;
      }
    })
    .replace(/&([a-z][a-z0-9]+);/gi, (m, name) => NAMED_ENTITIES[name.toLowerCase()] ?? m);
}

function cleanText(value, max = 240) {
  return decodeHtmlEntities(String(value || ''))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function parseAttributes(tag) {
  const attrs = {};
  const body = tag.replace(/^<\s*[a-zA-Z][a-zA-Z0-9-]*\b/i, '').replace(/\/?>$/, '');
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(body))) {
    attrs[m[1].toLowerCase()] = decodeHtmlEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function collectJsonLd(html) {
  const dates = [];
  const types = [];
  let blocks = 0;
  const re = /<script\b[^>]*type\s*=\s*["']?application\/ld\+json["']?[^>]*>([\s\S]*?)<\/script>/gi;
  let m;
  let count = 0;
  while ((m = re.exec(html)) && count < 8) {
    count += 1;
    let text = m[1].trim();
    if (!text) continue;
    // Some sites wrap JSON-LD in HTML comments or CDATA.
    text = text.replace(/^<!\[CDATA\[/, '').replace(/\]\]>$/, '').trim();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      continue;
    }
    blocks += 1;
    const stack = [data];
    let guard = 0;
    while (stack.length && guard < 200) {
      guard += 1;
      const item = stack.pop();
      if (!item || typeof item !== 'object') continue;
      if (Array.isArray(item)) {
        for (const v of item) stack.push(v);
        continue;
      }
      const t = item['@type'];
      if (typeof t === 'string' && t.length <= 60 && types.length < 12 && !types.includes(t)) types.push(t);
      else if (Array.isArray(t)) for (const x of t) if (typeof x === 'string' && x.length <= 60 && types.length < 12 && !types.includes(x)) types.push(x);
      for (const [key, value] of Object.entries(item)) {
        const k = key.toLowerCase();
        if (typeof value === 'string' && ['datepublished', 'datemodified', 'datecreated', 'uploaddate'].includes(k)) {
          dates.push({ key: k, value });
        } else if (value && typeof value === 'object') {
          stack.push(value);
        }
      }
    }
  }
  return { dates, blocks, types };
}

function parseJsonLdDateValues(html) {
  return collectJsonLd(html).dates;
}

/** First <h1> text — a cheap "is this a real content page" signal for the swap comparison. */
function extractH1(html) {
  const m = /<h1\b[^>]*>([\s\S]*?)<\/h1>/i.exec(String(html || ''));
  if (!m) return null;
  const text = cleanText(m[1].replace(/<[^>]+>/g, ' '), 120);
  return text || null;
}

function parseHtmlMeta(html) {
  const meta = {
    title: null,
    ogTitle: null,
    description: null,
    canonical: null,
    robots: null,
    published: null, // { value, basis }
    modified: null,
    jsonLdPublished: null,
    jsonLdModified: null,
  };

  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (titleMatch) meta.title = cleanText(titleMatch[1], 200) || null;

  // v17 head inspector: <link rel="canonical" href="..."> (first one wins, like crawlers).
  const linkRe = /<link\b[^>]*>/gi;
  let lm;
  let linkGuard = 0;
  while ((lm = linkRe.exec(html)) && linkGuard < 400) {
    linkGuard += 1;
    const a = parseAttributes(lm[0]);
    const rel = String(a.rel || '').toLowerCase().split(/\s+/);
    if (rel.includes('canonical') && a.href && !meta.canonical) meta.canonical = cleanText(a.href, 300) || null;
  }

  const metaRe = /<meta\b[^>]*>/gi;
  let m;
  let guard = 0;
  while ((m = metaRe.exec(html)) && guard < 120) {
    guard += 1;
    const a = parseAttributes(m[0]);
    const key = String(a.property || a.name || a.itemprop || '').toLowerCase();
    const content = a.content || '';
    if (!key || !content) continue;
    if (key === 'og:title' || key === 'twitter:title') {
      if (!meta.ogTitle) meta.ogTitle = cleanText(content, 200) || null;
    } else if (key === 'description' || key === 'og:description') {
      if (!meta.description) meta.description = cleanText(content, 300) || null;
    } else if (key === 'robots') {
      if (!meta.robots) meta.robots = cleanText(content, 120) || null;
    } else if (['article:published_time', 'datepublished', 'article:published', 'pubdate', 'publishdate'].includes(key)) {
      if (!meta.published) meta.published = { value: content.trim(), basis: `meta:${key}` };
    } else if (['article:modified_time', 'datemodified', 'og:updated_time', 'last-modified'].includes(key)) {
      if (!meta.modified) meta.modified = { value: content.trim(), basis: `meta:${key}` };
    }
  }

  // <time datetime="..."> fallback when itemprop/pubdate marks it as publication/modification.
  const timeRe = /<time\b[^>]*>[\s\S]*?<\/time>/gi;
  let timeGuard = 0;
  let tm;
  while ((tm = timeRe.exec(html)) && timeGuard < 30) {
    timeGuard += 1;
    const tag = tm[0];
    const dt = /\bdatetime\s*=\s*["']([^"']+)["']/i.exec(tag)?.[1];
    if (!dt) continue;
    if (/datePublished|pubdate|published/i.test(tag) && !meta.published) meta.published = { value: dt.trim(), basis: 'time:datetime' };
    if (/dateModified|modified/i.test(tag) && !meta.modified) meta.modified = { value: dt.trim(), basis: 'time:datetime' };
  }

  const ld = collectJsonLd(html);
  for (const item of ld.dates) {
    if (item.key === 'datepublished' || item.key === 'datecreated' || item.key === 'uploaddate') {
      if (!meta.jsonLdPublished) meta.jsonLdPublished = { value: item.value, basis: `jsonld:${item.key}` };
    }
    if (item.key === 'datemodified') {
      if (!meta.jsonLdModified) meta.jsonLdModified = { value: item.value, basis: 'jsonld:dateModified' };
    }
  }
  // v16 swap signals (additive; date precedence above is unchanged):
  meta.jsonLdBlocks = ld.blocks;
  meta.jsonLdTypes = ld.types;
  meta.h1 = extractH1(html);

  return meta;
}

function parseDateValue(value) {
  if (!value) return null;
  const raw = String(value).trim();
  if (!raw) return null;
  // Year only or year-month shorthand from URL paths.
  let m = /^(\d{4})$/.exec(raw);
  if (m) return { ms: Date.UTC(Number(m[1]), 0, 1), precision: 'year' };
  m = /^(\d{4})[-/.](\d{1,2})$/.exec(raw);
  if (m) {
    const month = Number(m[2]);
    if (month >= 1 && month <= 12) return { ms: Date.UTC(Number(m[1]), month - 1, 1), precision: 'month' };
  }
  const ms = Date.parse(raw);
  if (Number.isNaN(ms)) return null;
  const year = new Date(ms).getUTCFullYear();
  if (year < 1980 || year > 2100) return null;
  return { ms, precision: 'day' };
}

/**
 * Pull a date from the URL path, e.g. /2021/05/12/..., /2024/06/..., /2023/...
 * Only an explicit 4-digit year (1900-2099) in a path/query is considered.
 */
export function parseUrlPathDate(urlString) {
  let u;
  try {
    u = new URL(urlString);
  } catch {
    return null;
  }
  let path;
  try {
    path = decodeURIComponent(u.pathname);
  } catch {
    path = u.pathname;
  }
  // Only an explicit date structure counts. A bare 4-digit number at the end of a path
  // (e.g. /notice/1943, /entry/6418) is an ID, not a year, and must not be treated as a date.
  const segments = path.split('/').filter(Boolean);
  const validYear = (y) => y >= 1990 && y <= 2029;

  for (let i = 0; i < segments.length; i += 1) {
    const seg = segments[i];
    // Combined YYYY-MM-DD or YYYY-MM segment
    let m = /^(\d{4})[-_](\d{1,2})(?:[-_](\d{1,2}))?$/.exec(seg);
    if (m) {
      const year = Number(m[1]);
      const month = Number(m[2]);
      const day = m[3] ? Number(m[3]) : 1;
      if (validYear(year) && month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        return { ms: Date.UTC(year, month - 1, day), precision: m[3] ? 'day' : 'month', basis: 'url_path' };
      }
      continue;
    }
    // WordPress-style /YYYY/MM/DD/slug or /YYYY/MM/slug — the year must be followed by
    // another path segment and the next segment must look like a month.
    m = /^(\d{4})$/.exec(seg);
    if (m && i < segments.length - 1) {
      const year = Number(m[1]);
      const next = segments[i + 1];
      const monthMatch = /^(0?[1-9]|1[0-2])$/.exec(next);
      if (validYear(year) && monthMatch) {
        const month = Number(monthMatch[1]);
        let day = 1;
        let precision = 'month';
        const dayMatch = i + 2 < segments.length ? /^(0?[1-9]|[12]\d|3[01])$/.exec(segments[i + 2]) : null;
        if (dayMatch) {
          day = Number(dayMatch[1]);
          precision = 'day';
        }
        return { ms: Date.UTC(year, month - 1, day), precision, basis: 'url_path' };
      }
      // /YYYY/some-slug style is ambiguous (could be an ID followed by text), so skip it.
    }
  }
  return null;
}

/** Freshness label from an age in days. */
export function classifyFreshness(ageDays) {
  if (ageDays === null || ageDays === undefined || !Number.isFinite(ageDays)) return 'unknown';
  if (ageDays <= FRESH_MAX_DAYS) return 'fresh';
  if (ageDays <= CAUTION_MAX_DAYS) return 'caution';
  return 'old';
}

/**
 * Parse real metadata out of an HTML/header response.
 * @param {string} html
 * @param {object} headers plain lower-case header map or Headers-like
 * @param {string} finalUrl
 * @param {number} nowMs
 */
export function extractMetadata(html, headers, finalUrl, nowMs) {
  const text = String(html || '');
  const parsed = parseHtmlMeta(text);
  const getHeader = (name) => {
    if (!headers) return null;
    if (typeof headers.get === 'function') return headers.get(name);
    return headers[name] ?? headers[name.toLowerCase()] ?? null;
  };

  // v12 date precedence (kept identical in the method text, README and tests):
  //   1. JSON-LD dateModified
  //   2. meta modification date (article:modified_time, og:updated_time, dateModified, …)
  //   3. JSON-LD publication date (datePublished, dateCreated, uploadDate)
  //   4. meta publication date (article:published_time, pubdate, …)
  //   5. URL path date (/YYYY/MM/DD/)
  //   6. HTTP Last-Modified — the server render time, so it is a separate lowest-priority
  //      candidate and never displaces an explicit or URL date.
  const toCandidate = (label, entry) => {
    if (!entry || !entry.value) return null;
    const d = parseDateValue(entry.value);
    if (!d) return null;
    if (d.ms > nowMs + 2 * 24 * 3600 * 1000) return null; // ignore clearly future timestamps
    return { label, ms: d.ms, precision: d.precision, basis: entry.basis || label };
  };

  const jsonLdModified = toCandidate('jsonld-modified', parsed.jsonLdModified);
  const metaModified = toCandidate('meta-modified', parsed.modified);
  const jsonLdPublished = toCandidate('jsonld-published', parsed.jsonLdPublished);
  const metaPublished = toCandidate('meta-published', parsed.published);

  const pathDate = parseUrlPathDate(finalUrl);
  const path = pathDate ? { label: 'path', ms: pathDate.ms, precision: pathDate.precision, basis: 'url_path' } : null;

  let serverModified = null;
  const lastMod = getHeader('last-modified');
  if (lastMod) {
    const d = parseDateValue(lastMod);
    if (d && d.ms <= nowMs + 2 * 24 * 3600 * 1000) {
      serverModified = { label: 'server-modified', ms: d.ms, precision: 'day', basis: 'header:last-modified' };
    }
  }

  const precedence = [jsonLdModified, metaModified, jsonLdPublished, metaPublished, path, serverModified].filter(Boolean);

  const published = jsonLdPublished || metaPublished;
  const modified = jsonLdModified || metaModified;
  const effective = precedence[0] || null;

  const iso = (ms) => new Date(ms).toISOString();
  let ageDays = null;
  let ageMonths = null;
  if (effective) {
    ageDays = Math.max(0, Math.floor((nowMs - effective.ms) / 86400000));
    ageMonths = Math.round((ageDays / 30.4375) * 10) / 10;
  }
  const freshness = classifyFreshness(ageDays);

  const title = parsed.title || parsed.ogTitle || null;

  return {
    pageTitle: title,
    metaDescription: parsed.description,
    h1: parsed.h1 || null,
    canonical: parsed.canonical || null,
    robots: parsed.robots || null,
    ogTitle: parsed.ogTitle || null,
    jsonLdBlocks: parsed.jsonLdBlocks || 0,
    jsonLdTypes: parsed.jsonLdTypes || [],
    hasJsonLd: (parsed.jsonLdBlocks || 0) > 0,
    // v17 head inspector: every date source actually found, in precedence order (never invented).
    dateSources: precedence.map((c) => c.basis),
    jsonLdDates: {
      modified: parsed.jsonLdModified?.value || null,
      published: parsed.jsonLdPublished?.value || null,
    },
    metaDates: {
      modified: parsed.modified?.value || null,
      published: parsed.published?.value || null,
    },
    publishedAt: published ? iso(published.ms) : null,
    modifiedAt: modified ? iso(modified.ms) : null,
    pathDate: path ? iso(path.ms) : null,
    serverModifiedAt: serverModified ? iso(serverModified.ms) : null,
    effectiveDate: effective ? iso(effective.ms) : null,
    dateBasis: effective ? effective.basis : null,
    datePrecision: effective ? effective.precision : null,
    ageDays,
    ageMonths,
    freshness,
  };
}

// ---------- HTTP classification + body decoding ----------

export function classifyHttpStatus(code) {
  if (code >= 200 && code < 300) return 'alive';
  if (code === 404 || code === 410) return 'dead';
  if ([401, 403, 405, 406, 409, 418, 429, 451].includes(code)) return 'blocked';
  return 'error';
}

// ---------- Naver Blog date reading (v12) ----------

/** Extract the publish date text from Naver Blog PostView (se_publishDate) or mobile (blog_date) HTML. */
export function extractNaverBlogDate(html) {
  const text = String(html || '');
  const dateRe = '(\\d{4})\\.\\s*(\\d{1,2})\\.\\s*(\\d{1,2})\\.\\s*(\\d{1,2}):(\\d{2})';
  const patterns = [
    ['se_publishDate', new RegExp(`class\\s*=\\s*["'][^"']*se_publishDate[^"']*["'][^>]*>\\s*${dateRe}`, 'i')],
    ['se_publishDate', new RegExp(`se_publishDate[^>\\n]{0,80}>\\s*${dateRe}`, 'i')],
    ['blog_date', new RegExp(`class\\s*=\\s*["']blog_date["'][\\s\\S]{0,200}?${dateRe}`, 'i')],
    ['blog_date', new RegExp(`blog_date[\\s\\S]{0,200}?${dateRe}`, 'i')],
  ];
  for (const [field, re] of patterns) {
    const m = re.exec(text);
    if (!m) continue;
    const [year, month, day, hour, minute] = m.slice(1, 6).map(Number);
    if (year < 1990 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59) continue;
    // Naver Blog shows KST wall-clock time (UTC+9).
    const ms = Date.UTC(year, month - 1, day, hour, minute) - 9 * 3600 * 1000;
    return { field, ms, text: `${m[1]}. ${m[2]}. ${m[3]}. ${m[4]}:${m[5]}`, iso: new Date(ms).toISOString() };
  }
  return null;
}

/** Derive the PostView.naver address (blogId + logNo) from a Naver Blog URL or its frame HTML. */
export function naverPostViewTarget(urlString, frameHtml) {
  let u;
  try {
    u = new URL(urlString);
  } catch {
    return null;
  }
  const host = u.hostname.toLowerCase();
  if (!isNaverBlogHost(host)) return null;
  let blogId = u.searchParams.get('blogId');
  let logNo = u.searchParams.get('logNo');
  if ((!blogId || !logNo) && frameHtml) {
    const m = /PostView\.naver\?([^"'<>\s]+)/i.exec(String(frameHtml));
    if (m) {
      const q = new URLSearchParams(m[1].replace(/&amp;/g, '&'));
      blogId = blogId || q.get('blogId');
      logNo = logNo || q.get('logNo');
    }
  }
  if (!blogId || !logNo) {
    const m = /^\/([A-Za-z0-9_-]+)\/(\d+)\/?$/.exec(u.pathname);
    if (m) {
      blogId = blogId || m[1];
      logNo = logNo || m[2];
    }
  }
  if (!blogId || !logNo || !/^[A-Za-z0-9_-]{1,80}$/.test(blogId) || !/^\d{1,20}$/.test(logNo)) return null;
  const base = host.startsWith('m.') ? 'https://m.blog.naver.com/PostView.naver' : 'https://blog.naver.com/PostView.naver';
  return `${base}?blogId=${encodeURIComponent(blogId)}&logNo=${encodeURIComponent(logNo)}`;
}

/** Fetch the PostView page with per-hop SSRF validation, restricted to Naver Blog hosts only. */
async function fetchNaverPostView(target, { fetchImpl, resolveHost, timeoutMs, userAgent, maxBytes }) {
  let current = target;
  for (let hop = 0; hop <= 3; hop += 1) {
    const valid = await validateUrl(current, { resolveHost });
    if (!valid.ok || !isNaverBlogHost(valid.hostname)) return null;
    const timeout = withTimeout(timeoutMs);
    let res;
    try {
      res = await fetchImpl(current, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.7',
          Range: `bytes=0-${maxBytes - 1}`,
        },
        signal: timeout.controller.signal,
      });
    } catch {
      timeout.clear();
      return null;
    }
    const code = res.status;
    if (code >= 300 && code < 400) {
      timeout.clear();
      const loc = res.headers.get('location');
      try {
        if (res.body && typeof res.body.cancel === 'function') await res.body.cancel();
      } catch {
        // ignore
      }
      if (!loc) return null;
      try {
        current = new URL(loc, current).href;
      } catch {
        return null;
      }
      continue;
    }
    if (code !== 200 && code !== 206) {
      timeout.clear();
      try {
        if (res.body && typeof res.body.cancel === 'function') await res.body.cancel();
      } catch {
        // ignore
      }
      return null;
    }
    let bytes;
    try {
      bytes = await readLimitedBytes(res, maxBytes);
    } catch {
      bytes = new Uint8Array(0);
    }
    timeout.clear();
    const html = decodeBody(bytes, res.headers.get('content-type') || '');
    return { html, url: current };
  }
  return null;
}
const NAVER_POSTVIEW_MAX_BYTES = 512 * 1024;

function normalizeCharset(label) {
  if (!label) return null;
  const v = String(label).trim().toLowerCase().replace(/^["']|["']$/g, '');
  if (['euc-kr', 'euckr', 'ks_c_5601-1987', 'windows-949', 'cp949', 'ms949'].includes(v)) return 'euc-kr';
  if (['utf8', 'utf-8'].includes(v)) return 'utf-8';
  return v;
}

export function detectCharset(bytes, contentType) {
  const ct = /charset\s*=\s*["']?([a-zA-Z0-9._-]+)/i.exec(contentType || '')?.[1];
  if (ct) return normalizeCharset(ct);
  const head = new TextDecoder('utf-8').decode(bytes.slice(0, Math.min(bytes.length, 8192)));
  const metaCharset = /<meta\b[^>]*charset\s*=\s*["']?\s*([a-zA-Z0-9._-]+)/i.exec(head)?.[1];
  if (metaCharset) return normalizeCharset(metaCharset);
  const httpEquiv = /<meta\b[^>]*http-equiv\s*=\s*["']?content-type["']?[^>]*content\s*=\s*["'][^"']*charset\s*=\s*([a-zA-Z0-9._-]+)/i.exec(head)?.[1];
  if (httpEquiv) return normalizeCharset(httpEquiv);
  return 'utf-8';
}

export function decodeBody(bytes, contentType) {
  const charset = detectCharset(bytes, contentType);
  if (charset && charset !== 'utf-8') {
    try {
      return new TextDecoder(charset).decode(bytes);
    } catch {
      // Workers/TextDecoder may support UTF-8 only; fall through to UTF-8.
    }
  }
  try {
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

async function readLimitedBytes(res, maxBytes) {
  if (!res.body || typeof res.body.getReader !== 'function') {
    try {
      const buf = new Uint8Array(await res.arrayBuffer());
      return buf.slice(0, Math.min(buf.length, maxBytes));
    } catch {
      return new Uint8Array(0);
    }
  }
  const reader = res.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (total < maxBytes) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!value || !value.length) continue;
      const take = value.length > maxBytes - total ? value.slice(0, maxBytes - total) : value;
      chunks.push(take);
      total += take.length;
      if (total >= maxBytes) {
        try {
          await reader.cancel();
        } catch {
          // ignore
        }
        break;
      }
    }
  } catch {
    // Return whatever arrived before a stream error/timeout.
  }
  const out = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    out.set(chunk, offset);
    offset += chunk.length;
  }
  return out;
}

// v17 head inspector: only these response headers are ever returned to the browser.
// Never cookies, auth, CF-internal or server banners — a fixed allowlist with short values.
export const SAFE_RESPONSE_HEADERS = [
  'content-type',
  'content-length',
  'content-range',
  'cache-control',
  'last-modified',
  'etag',
  'x-robots-tag',
  'x-content-type-options',
  'content-language',
  'location',
];
const SAFE_HEADER_VALUE_MAX = 220;

export function pickSafeResponseHeaders(headers) {
  const out = {};
  if (!headers) return out;
  for (const name of SAFE_RESPONSE_HEADERS) {
    let v = null;
    try {
      v = typeof headers.get === 'function' ? headers.get(name) : headers[name];
    } catch {
      v = null;
    }
    if (v === null || v === undefined) continue;
    const s = String(v).replace(/[\u0000-\u001f\u007f]/g, ' ').trim();
    if (!s) continue;
    out[name] = s.slice(0, SAFE_HEADER_VALUE_MAX);
  }
  return out;
}

function baseResult(url, checkedAt) {
  return {
    url,
    finalUrl: url,
    checkedAt,
    status: 'error',
    httpCode: null,
    redirects: 0,
    pageTitle: null,
    metaDescription: null,
    h1: null,
    canonical: null,
    robots: null,
    ogTitle: null,
    jsonLdBlocks: 0,
    jsonLdTypes: [],
    hasJsonLd: false,
    dateSources: [],
    jsonLdDates: null,
    metaDates: null,
    responseHeaders: null,
    contentLength: null,
    totalContentLength: null,
    llmsTxt: null,
    publishedAt: null,
    modifiedAt: null,
    pathDate: null,
    serverModifiedAt: null,
    naverPublishedAt: null,
    effectiveDate: null,
    dateBasis: null,
    datePrecision: null,
    ageDays: null,
    ageMonths: null,
    freshness: 'unknown',
    elapsedMs: 0,
    error: null,
  };
}

/**
 * Probe `https://<origin>/llms.txt` — the llms.txt convention AI crawlers can read.
 * Same SSRF validation as every other URL we touch. Returns { present, httpCode, bytes, url }.
 */
export async function probeLlmsTxt(pageUrl, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const resolveHost = options.resolveHost;
  const timeoutMs = Math.max(1000, Math.min(options.timeoutMs ?? 4000, 10000));
  const userAgent = options.userAgent || CHECK_USER_AGENT;
  const maxBytes = options.maxBytes || 64 * 1024;
  let origin;
  try {
    origin = new URL(pageUrl).origin;
  } catch {
    return { present: false, httpCode: null, bytes: 0, url: null };
  }
  const target = `${origin}/llms.txt`;
  if (typeof fetchImpl !== 'function') return { present: false, httpCode: null, bytes: 0, url: target };
  const valid = await validateUrl(target, { resolveHost });
  if (!valid.ok) return { present: false, httpCode: null, bytes: 0, url: target };
  const timeout = withTimeout(timeoutMs);
  try {
    const res = await fetchImpl(valid.url, {
      method: 'GET',
      redirect: 'manual',
      headers: { 'User-Agent': userAgent, Accept: 'text/plain, text/markdown, */*;q=0.5' },
      signal: timeout.controller.signal,
    });
    const code = res.status;
    if (code < 200 || code >= 300) {
      try { if (res.body && typeof res.body.cancel === 'function') await res.body.cancel(); } catch { /* ignore */ }
      return { present: false, httpCode: code, bytes: 0, url: valid.url };
    }
    let bytes = new Uint8Array(0);
    try { bytes = await readLimitedBytes(res, maxBytes); } catch { bytes = new Uint8Array(0); }
    const text = decodeBody(bytes, res.headers.get('content-type') || 'text/plain');
    const head = text.trim().slice(0, 4000);
    const looksHtml = /^<!doctype html|<html[\s>]/i.test(head);
    const present = bytes.length > 0 && !looksHtml;
    return {
      present,
      httpCode: code,
      bytes: bytes.length,
      url: valid.url,
      contentType: String(res.headers.get('content-type') || '').split(';')[0] || null,
      lines: present ? head.split(/\r?\n/).filter((l) => l.trim()).length : 0,
    };
  } catch {
    return { present: false, httpCode: null, bytes: 0, url: valid.url };
  } finally {
    timeout.clear();
  }
}

function withTimeout(ms) {
  const controller = new AbortController();
  const timer = setTimeout(() => {
    try {
      controller.abort();
    } catch {
      // ignore
    }
  }, ms);
  return { controller, clear: () => clearTimeout(timer) };
}

/**
 * Perform a real, SSRF-safe HTTP check on one URL.
 *
 * @param {string} rawUrl
 * @param {object} [options]
 * @param {Function} [options.fetchImpl]
 * @param {Function} [options.resolveHost] (hostname)=>Promise<string[]>
 * @param {number} [options.nowMs]
 * @param {number} [options.timeoutMs]
 * @param {number} [options.maxRedirects]
 * @param {number} [options.maxBytes]
 * @param {string} [options.userAgent]
 * @returns {Promise<object>}
 */
export async function checkUrl(rawUrl, options = {}) {
  const fetchImpl = options.fetchImpl || globalThis.fetch;
  const resolveHost = options.resolveHost;
  const nowMs = options.nowMs ?? Date.now();
  const checkedAt = new Date(nowMs).toISOString();
  const timeoutMs = Math.max(500, Math.min(options.timeoutMs ?? DEFAULT_TIMEOUT_MS, 15000));
  const maxRedirects = Math.max(0, Math.min(options.maxRedirects ?? DEFAULT_MAX_REDIRECTS, 10));
  const maxBytes = Math.max(4096, Math.min(options.maxBytes ?? MAX_BODY_BYTES, 512 * 1024));
  const userAgent = options.userAgent || CHECK_USER_AGENT;
  const started = Date.now();

  const result = baseResult(typeof rawUrl === 'string' ? rawUrl.trim() : '', checkedAt);

  // GenRank.com is the source site itself: exclude without any DNS or HTTP request.
  let rawHost = '';
  try {
    rawHost = new URL(result.url).hostname.toLowerCase();
  } catch {
    rawHost = '';
  }
  if (rawHost && isExcludedSourceHost(rawHost)) {
    result.status = 'excluded';
    result.error = 'EXCLUDED_SOURCE_SITE';
    result.message = 'GenRank.com(출처 사이트) 주소는 검진에서 제외합니다.';
    result.excluded = true;
    result.elapsedMs = Date.now() - started;
    return result;
  }

  const initial = await validateUrl(rawUrl, { resolveHost });
  if (!initial.ok) {
    result.status = 'invalid';
    result.error = initial.code;
    result.message = initial.message;
    result.elapsedMs = Date.now() - started;
    return result;
  }
  if (typeof fetchImpl !== 'function') {
    result.status = 'error';
    result.error = 'FETCH_UNAVAILABLE';
    result.elapsedMs = Date.now() - started;
    return result;
  }

  let currentUrl = initial.url;
  result.finalUrl = currentUrl;
  let redirects = 0;
  let lastHttpCode = null;

  for (;;) {
    const timeout = withTimeout(timeoutMs);
    let res;
    try {
      res = await fetchImpl(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        headers: {
          'User-Agent': userAgent,
          Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'ko-KR,ko;q=0.9,en;q=0.7',
          Range: `bytes=0-${maxBytes - 1}`,
        },
        signal: timeout.controller.signal,
      });
    } catch (err) {
      timeout.clear();
      const name = String(err?.name || '');
      const isTimeout = name === 'AbortError' || name === 'TimeoutError' || /timeout|timed out|aborted/i.test(String(err?.message || ''));
      result.status = isTimeout ? 'timeout' : 'error';
      result.httpCode = lastHttpCode;
      result.redirects = redirects;
      const cause = err?.cause && typeof err.cause === 'object' ? err.cause.code || err.cause.message : '';
      result.error = isTimeout
        ? 'TIMEOUT'
        : `NETWORK_ERROR: ${String(cause || err?.code || err?.message || name).slice(0, 100)}`;
      result.elapsedMs = Date.now() - started;
      return result;
    }

    const code = res.status;
    lastHttpCode = code;
    result.httpCode = code;
    // v17: safe, allowlisted response headers only (see SAFE_RESPONSE_HEADERS).
    result.responseHeaders = pickSafeResponseHeaders(res.headers);

    // Manual redirect handling with per-hop SSRF re-validation.
    if (code >= 300 && code < 400) {
      timeout.clear();
      const location = res.headers.get('location');
      if (!location) {
        result.status = 'error';
        result.error = 'REDIRECT_WITHOUT_LOCATION';
        result.redirects = redirects;
        result.elapsedMs = Date.now() - started;
        return result;
      }
      if (redirects >= maxRedirects) {
        result.status = 'error';
        result.error = 'TOO_MANY_REDIRECTS';
        result.redirects = redirects;
        result.elapsedMs = Date.now() - started;
        return result;
      }
      let nextRaw;
      try {
        nextRaw = new URL(location, currentUrl).href;
      } catch {
        result.status = 'error';
        result.error = 'INVALID_REDIRECT_LOCATION';
        result.redirects = redirects;
        result.elapsedMs = Date.now() - started;
        return result;
      }
      const nextCheck = await validateUrl(nextRaw, { resolveHost });
      if (!nextCheck.ok) {
        result.status = 'blocked';
        result.error = `REDIRECT_BLOCKED:${nextCheck.code}`;
        result.redirects = redirects;
        result.finalUrl = nextRaw;
        result.elapsedMs = Date.now() - started;
        return result;
      }
      redirects += 1;
      result.redirects = redirects;
      currentUrl = nextCheck.url;
      result.finalUrl = currentUrl;
      continue;
    }

    result.finalUrl = currentUrl;
    result.redirects = redirects;
    result.status = classifyHttpStatus(code);
    // HTTP 202 with an AWS WAF (or similar) bot challenge and an empty body is not a page:
    // keep it out of `alive` and record it as an unverified challenge.
    if (code === 202) {
      const wafAction = String(res.headers.get('x-amzn-waf-action') || '').toLowerCase();
      const contentLength = res.headers.get('content-length');
      if (wafAction === 'challenge' || contentLength === '0') {
        result.status = 'challenge';
        result.error = 'BOT_CHALLENGE';
      }
    }

    if (result.status === 'alive') {
      let bytes = new Uint8Array(0);
      try {
        bytes = await readLimitedBytes(res, maxBytes);
      } catch {
        bytes = new Uint8Array(0);
      }
      timeout.clear();
      const contentType = res.headers.get('content-type') || '';
      const html = decodeBody(bytes, contentType);
      const meta = extractMetadata(html, res.headers, currentUrl, nowMs);
      Object.assign(result, meta);
      result.bytesRead = bytes.length;
      result.contentType = contentType.split(';')[0] || null;
      const clHeader = res.headers.get('content-length');
      const clNum = clHeader != null && /^\d+$/.test(String(clHeader).trim()) ? Number(clHeader) : null;
      result.contentLength = clNum != null ? clNum : bytes.length;
      // Range response (`bytes 0-131071/1234567`) reveals the full document size; the brief
      // "본문 길이" comparison uses this total when the server exposes it.
      const crHeader = res.headers.get('content-range');
      const crTotal = crHeader != null && /\/(\d+)\s*$/.test(String(crHeader)) ? Number(RegExp.$1) : null;
      result.totalContentLength = crTotal != null && crTotal >= 0 ? crTotal : result.contentLength;

      // v16 (opt-in, `probeLlms: true`): does the site publish /llms.txt? One extra
      // SSRF-validated GET on the same origin; a failure never breaks the check.
      if (options.probeLlms) {
        try {
          result.llmsTxt = await probeLlmsTxt(result.finalUrl || currentUrl, { fetchImpl, resolveHost, timeoutMs: 4000, userAgent, maxBytes: 64 * 1024 });
        } catch {
          result.llmsTxt = { present: false, httpCode: null, bytes: 0, url: null };
        }
      }

      // Naver Blog (v12): the PC page is an empty frame and the mobile page carries blog_date.
      // When no date was found yet, read se_publishDate / blog_date safely (validated hop,
      // Naver Blog hosts only). Never raises: any failure leaves freshness unknown.
      if (!result.effectiveDate) {
        let naverHost = '';
        try {
          naverHost = new URL(currentUrl).hostname.toLowerCase();
        } catch {
          naverHost = '';
        }
        if (isNaverBlogHost(naverHost)) {
          let hit = extractNaverBlogDate(html);
          let sourceUrl = currentUrl;
          if (!hit) {
            const target = naverPostViewTarget(currentUrl, html);
            if (target) {
              const pv = await fetchNaverPostView(target, {
                fetchImpl,
                resolveHost,
                timeoutMs: Math.max(timeoutMs, 8000),
                userAgent,
                maxBytes: NAVER_POSTVIEW_MAX_BYTES,
              });
              if (pv) {
                hit = extractNaverBlogDate(pv.html);
                sourceUrl = pv.url;
              }
            }
          }
          if (hit && hit.ms <= nowMs + 24 * 3600 * 1000) {
            const ageDays = Math.max(0, Math.floor((nowMs - hit.ms) / 86400000));
            result.naverPublishedAt = hit.iso;
            result.effectiveDate = hit.iso;
            result.dateBasis = `naver:${hit.field}`;
            result.dateSources = [`naver:${hit.field}`];
            result.datePrecision = 'day';
            result.ageDays = ageDays;
            result.ageMonths = Math.round((ageDays / 30.4375) * 10) / 10;
            result.freshness = classifyFreshness(ageDays);
            result.dateSourceUrl = sourceUrl;
          }
        }
      }
    } else {
      timeout.clear();
      if (code === 429) {
        const ra = res.headers.get('retry-after');
        if (ra) {
          const n = Number(ra);
          if (Number.isFinite(n) && n >= 0) result.retryAfterSeconds = Math.round(n);
          else {
            const t = Date.parse(ra);
            if (!Number.isNaN(t)) result.retryAfterSeconds = Math.max(0, Math.ceil((t - Date.now()) / 1000));
          }
        }
      }
      try {
        if (res.body && typeof res.body.cancel === 'function') await res.body.cancel();
      } catch {
        // ignore
      }
    }
    result.elapsedMs = Date.now() - started;
    return result;
  }
}

export default checkUrl;
