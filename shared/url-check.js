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
//      survival status: alive / dead (404·410) / blocked (401·403·429·451…) / timeout /
//      error / invalid.
//   3. Extracts the real publication/modification signals that the page actually exposes:
//      <meta article:published_time|article:modified_time|og:updated_time>, JSON-LD
//      datePublished/dateModified/uploadDate, URL path date, and Last-Modified header.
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
  const body = tag.replace(/^<\s*meta\b/i, '').replace(/\/?>$/, '');
  const re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
  let m;
  while ((m = re.exec(body))) {
    attrs[m[1].toLowerCase()] = decodeHtmlEntities(m[2] ?? m[3] ?? m[4] ?? '');
  }
  return attrs;
}

function parseJsonLdDateValues(html) {
  const out = [];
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
      for (const [key, value] of Object.entries(item)) {
        const k = key.toLowerCase();
        if (typeof value === 'string' && ['datepublished', 'datemodified', 'datecreated', 'uploaddate'].includes(k)) {
          out.push({ key: k, value });
        } else if (value && typeof value === 'object') {
          stack.push(value);
        }
      }
    }
  }
  return out;
}

function parseHtmlMeta(html) {
  const meta = {
    title: null,
    ogTitle: null,
    description: null,
    published: null, // { value, basis }
    modified: null,
    jsonLdPublished: null,
    jsonLdModified: null,
  };

  const titleMatch = /<title\b[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  if (titleMatch) meta.title = cleanText(titleMatch[1], 200) || null;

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

  for (const item of parseJsonLdDateValues(html)) {
    if (item.key === 'datepublished' || item.key === 'datecreated' || item.key === 'uploaddate') {
      if (!meta.jsonLdPublished) meta.jsonLdPublished = { value: item.value, basis: `jsonld:${item.key}` };
    }
    if (item.key === 'datemodified') {
      if (!meta.jsonLdModified) meta.jsonLdModified = { value: item.value, basis: 'jsonld:dateModified' };
    }
  }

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

  const candidates = [];
  const push = (label, entry) => {
    if (!entry || !entry.value) return;
    const d = parseDateValue(entry.value);
    if (!d) return;
    if (d.ms > nowMs + 2 * 24 * 3600 * 1000) return; // ignore clearly future timestamps
    candidates.push({ label, ms: d.ms, precision: d.precision, basis: entry.basis || label });
  };

  // Explicit in-page dates first.
  push('modified', parsed.modified);
  push('published', parsed.published);
  push('modified', parsed.jsonLdModified);
  push('published', parsed.jsonLdPublished);

  // Then URL path evidence (clearly labeled), then HTTP Last-Modified header.
  const pathDate = parseUrlPathDate(finalUrl);
  if (pathDate) candidates.push({ label: 'path', ms: pathDate.ms, precision: pathDate.precision, basis: 'url_path' });

  const lastMod = getHeader('last-modified');
  if (lastMod) {
    const d = parseDateValue(lastMod);
    if (d && d.ms <= nowMs + 2 * 24 * 3600 * 1000) {
      candidates.push({ label: 'modified', ms: d.ms, precision: 'day', basis: 'header:last-modified' });
    }
  }

  const pick = (label) => candidates.find((c) => c.label === label) || null;
  const published = pick('published');
  const modified = pick('modified');
  const path = pick('path');

  // Effective date precedence: explicit modification > explicit publication > URL path date >
  // Last-Modified header (Last-Modified is often the server render time, so it is the last resort).
  let effective = modified || published || path || candidates.find((c) => c.basis === 'header:last-modified') || null;
  if (!effective && candidates.length) effective = candidates[0];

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
    publishedAt: published ? iso(published.ms) : null,
    modifiedAt: modified ? iso(modified.ms) : null,
    pathDate: path ? iso(path.ms) : null,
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
    publishedAt: null,
    modifiedAt: null,
    pathDate: null,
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
    } else {
      timeout.clear();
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
