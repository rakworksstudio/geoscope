// GeoScope v11 — shared labels, URL decoding, statistics and checklist builders.
// Every number rendered with these helpers comes from the measured audit snapshot.

export const SITE_URL = 'https://geoscope-21z.pages.dev';
export const GENRANK_SITE = 'https://www.genrank.com/ko-kr';
export const GENRANK_CATEGORY_URL = (key) => `https://www.genrank.com/ko-kr/c/${key}`;
export const GENRANK_QUESTION_URL = (slug) => `https://www.genrank.com/ko-kr/q/${slug}`;
export const CHECK_API_URL = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/api/check-url';
export const GENRANK_LIVE_API_BASE = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/api/genrank';

export const STATUS_LABELS = {
  alive: '정상',
  dead: '죽은 링크',
  blocked: '접근 차단',
  challenge: '확인 대기(봇 확인)',
  timeout: '응답 없음',
  error: '응답 오류',
  invalid: '검사 불가',
  excluded: '검진 제외 (출처 사이트)',
};

export const STATUS_TONE = {
  alive: 'ok',
  dead: 'bad',
  blocked: 'warn',
  challenge: 'warn',
  timeout: 'warn',
  error: 'bad',
  invalid: 'muted',
  excluded: 'muted',
};

export const FRESH_LABELS = {
  fresh: '최신 · 6개월 이내',
  caution: '주의 · 6~18개월',
  old: '오래됨 · 18개월+',
  unknown: '날짜 미상',
};

export const FRESH_SHORT = {
  fresh: '최신',
  caution: '주의',
  old: '오래됨',
  unknown: '날짜 미상',
};

export const FRESH_TONE = {
  fresh: 'ok',
  caution: 'warn',
  old: 'bad',
  unknown: 'muted',
};

export const DATE_BASIS_LABELS = {
  'meta:article:published_time': '페이지 메타 발행일',
  'meta:article:modified_time': '페이지 메타 수정일',
  'meta:og:updated_time': 'OG 갱신일',
  'meta:datePublished': '메타 발행일',
  'meta:dateModified': '메타 수정일',
  'meta:pubdate': '메타 발행일',
  'meta:publishdate': '메타 발행일',
  'meta:last-modified': '메타 수정일',
  'jsonld:datePublished': 'JSON-LD 발행일',
  'jsonld:dateModified': 'JSON-LD 수정일',
  'jsonld:dateCreated': 'JSON-LD 생성일',
  'jsonld:uploadDate': 'JSON-LD 업로드일',
  'time:datetime': '페이지 time 태그',
  url_path: 'URL 경로 날짜',
  'header:last-modified': 'HTTP Last-Modified 헤더',
  'naver:se_publishDate': '네이버 블로그 작성일 (se_publishDate)',
  'naver:blog_date': '네이버 블로그 작성일 (blog_date)',
};

export const ERROR_LABELS = {
  TIMEOUT: '5초 안에 응답이 없었습니다',
  TOO_MANY_REDIRECTS: '리다이렉트가 5회를 넘었습니다',
  REDIRECT_WITHOUT_LOCATION: '리다이렉트 응답에 이동 주소가 없습니다',
  REDIRECT_BLOCKED: '리다이렉트 대상이 내부·사설 주소라 차단했습니다',
  DNS_UNRESOLVED: '도메인의 IP 주소를 찾을 수 없습니다',
  PRIVATE_ADDRESS: '사설·로컬·링크로컬 IP라 검사하지 않았습니다',
  HOST_NOT_ALLOWED: '내부·로컬 호스트라 검사하지 않았습니다',
  URL_SCHEME_NOT_ALLOWED: 'http:// 또는 https:// URL만 검사할 수 있습니다',
  URL_PORT_NOT_ALLOWED: '표준 포트(80/443) 외의 주소라 검사하지 않았습니다',
  URL_CREDENTIALS_NOT_ALLOWED: '사용자 이름·비밀번호가 포함된 URL은 검사하지 않았습니다',
  INVALID_URL: 'URL 형식을 해석할 수 없습니다',
  URL_REQUIRED: '검사할 URL을 입력해 주세요',
  URL_TOO_LONG: 'URL이 너무 깁니다(최대 2048자)',
  FETCH_UNAVAILABLE: '검사 요청을 보낼 수 없습니다',
  RATE_LIMITED: '검진 요청이 잠시 많습니다',
  BOT_CHALLENGE: 'HTTP 202 봇 확인 화면만 돌아와 내용을 받지 못했습니다',
  EXCLUDED_SOURCE_SITE: 'GenRank.com(출처 사이트) 주소는 검진에서 제외합니다',
};

export function statusLabel(status) {
  return STATUS_LABELS[status] || status || '알 수 없음';
}

export function freshnessLabel(freshness) {
  return FRESH_LABELS[freshness] || FRESH_LABELS.unknown;
}

export function freshnessShort(freshness) {
  return FRESH_SHORT[freshness] || FRESH_SHORT.unknown;
}

const BASIS_LOOKUP = Object.fromEntries(Object.entries(DATE_BASIS_LABELS).map(([k, v]) => [k.toLowerCase(), v]));

export function basisLabel(basis) {
  if (!basis) return '날짜 근거 없음';
  const hit = BASIS_LOOKUP[String(basis).toLowerCase()];
  if (hit) return hit;
  if (String(basis).startsWith('meta:')) return `메타 ${basis.slice(5)}`;
  if (String(basis).startsWith('jsonld:')) return `JSON-LD ${basis.slice(7)}`;
  return basis;
}

export function errorLabel(error) {
  if (!error) return '';
  const key = String(error).split(':')[0];
  if (key === 'NETWORK_ERROR') return '네트워크·인증서 오류로 응답을 받지 못했습니다';
  if (key === 'REDIRECT_BLOCKED') {
    const sub = String(error).split(':')[1];
    return ERROR_LABELS[sub] ? `리다이렉트 차단 — ${ERROR_LABELS[sub]}` : ERROR_LABELS.REDIRECT_BLOCKED;
  }
  return ERROR_LABELS[key] || error;
}

export function fmtNum(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '—';
  return Number(n).toLocaleString('ko-KR');
}

export function fmtDate(iso, fallback = '—') {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}.${m}.${day}`;
}

export function fmtDateTime(iso, fallback = '—') {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  // Display in KST (UTC+9) for the weekly measurement context.
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  const y = k.getUTCFullYear();
  const m = String(k.getUTCMonth() + 1).padStart(2, '0');
  const day = String(k.getUTCDate()).padStart(2, '0');
  const hh = String(k.getUTCHours()).padStart(2, '0');
  const mm = String(k.getUTCMinutes()).padStart(2, '0');
  return `${y}.${m}.${day} ${hh}:${mm}`;
}

export function ageLabel(months) {
  if (months === null || months === undefined) return '';
  if (months >= 12) {
    const y = Math.floor((months / 12) * 10) / 10;
    return `${y}년`;
  }
  return `${Math.max(1, Math.round(months))}개월`;
}

/** "19년 8개월" style age from months (for worst-case headlines). */
export function ageLong(months) {
  if (months === null || months === undefined) return '';
  if (months >= 12) {
    let y = Math.floor(months / 12);
    let m = Math.round(months - y * 12);
    // 71.6개월처럼 반올림이 12개월이 되면 "5년 12개월"이 아니라 "6년"으로 쓴다.
    if (m >= 12) {
      y += 1;
      m = 0;
    }
    return m > 0 ? `${y}년 ${m}개월` : `${y}년`;
  }
  return `${Math.max(1, Math.round(months))}개월`;
}

/** One-decimal share string, e.g. "35.6%". Returns "—" when the denominator is 0. */
export function pct(part, whole) {
  if (!whole) return '—';
  const v = (Number(part) / Number(whole)) * 100;
  return `${v.toFixed(1)}%`;
}

// Source page titles sometimes carry decorative emoji. Keep the editorial UI text-only.
export function displayText(value) {
  return String(value || '')
    .replace(/[\p{Extended_Pictographic}\uFE0F\u200D\u20E3]/gu, '')
    .replace(/[\u2600-\u27BF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function safeHttpUrl(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'http:' || u.protocol === 'https:' ? u.href : null;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// URL display: percent-decoding that never throws, never fabricates.
// ---------------------------------------------------------------------------

const ENCODED_RUN = /(?:%[0-9A-Fa-f]{2})+/g;
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;
const MAX_DECODE_INPUT = 16384;

/** Decode one run of %XX escapes; on invalid UTF-8 decode the longest valid prefix and keep the rest. */
function decodeRun(seq) {
  try {
    const out = decodeURIComponent(seq);
    // Reject replacement characters from invalid byte sequences (keep the raw escape instead).
    return out.includes('\uFFFD') ? seq : out;
  } catch {
    // Guard against pathological runs (O(n^2) prefix probing).
    if (seq.length > 900) return seq;
    const total = seq.length / 3;
    for (let bytes = total - 1; bytes > 0; bytes -= 1) {
      try {
        const out = decodeURIComponent(seq.slice(0, bytes * 3));
        if (!out.includes('\uFFFD')) return out + decodeRun(seq.slice(bytes * 3));
      } catch {
        // try a shorter prefix
      }
    }
    return seq;
  }
}

/**
 * Decode percent-encoded UTF-8 (e.g. %EB%8C%80%EC%B6%9C → 대출) for display only.
 * - Malformed sequences (%E0%A4%A, lone %, bad UTF-8) are left untouched, never thrown.
 * - null / undefined / non-strings → ''.
 * - Huge inputs are returned as-is (no allocation storm).
 * - Control characters are stripped so decoded text cannot break the layout.
 * The original URL is always kept for href / data attributes.
 */
export function safeDecodeUrl(input) {
  if (input === null || input === undefined) return '';
  let raw;
  try {
    raw = typeof input === 'string' ? input : String(input);
  } catch {
    return '';
  }
  if (!raw || raw.length > MAX_DECODE_INPUT) return raw.replace(CONTROL_CHARS, '');
  const decoded = raw.replace(ENCODED_RUN, decodeRun);
  return decoded.replace(CONTROL_CHARS, '');
}

/**
 * Split a (decoded) URL into scheme (keeps its '://', e.g. 'https://'), host and the rest — host is
 * emphasized, path dimmed. scheme + host + rest reproduces the input; display must not add slashes.
 */
export function splitDecodedUrl(url) {
  const text = String(url || '');
  const m = /^(https?:\/\/)?([^/?#]+)(.*)$/i.exec(text);
  if (!m) return { scheme: '', host: '', rest: text };
  return { scheme: m[1] || '', host: m[2] || '', rest: m[3] || '' };
}

/** Short URL for tight rows: decoded, without the scheme. */
export function shortUrl(url) {
  const decoded = safeDecodeUrl(url);
  return decoded.replace(/^https?:\/\//i, '');
}

// ---------------------------------------------------------------------------
// Distribution buckets (the single 100% stacked bar) — all real counts.
// ---------------------------------------------------------------------------

export const BUCKETS = [
  { key: 'fresh', label: '정상 · 최신', short: '최신', note: '6개월 이내 (183일)' },
  { key: 'caution', label: '정상 · 주의', short: '주의', note: '6~18개월 (548일)' },
  { key: 'old', label: '정상 · 오래됨', short: '오래됨', note: '18개월 초과' },
  { key: 'unknown', label: '정상 · 날짜 미상', short: '날짜 미상', note: '발행일 표기 없음' },
  { key: 'down', label: '차단·확인 못 함', short: '차단·확인 못함', note: '차단·봇 확인 대기·무응답·오류·검사 불가' },
  { key: 'dead', label: '죽은 링크', short: '죽은 링크', note: 'HTTP 404 · 410' },
];

/**
 * Accepts either the summary totals shape or a list of records.
 * `total` is the number of URLs actually measured by HTTP (excluded source-site URLs are
 * reported separately as `excluded` and never enter a denominator).
 * Returns { total, excluded, parts: [{key,label,short,count,pct,note}], alive, datedAlive, risk, confirmed... }
 */
export function deriveBuckets(source) {
  let status;
  let freshnessAlive;
  let total;
  let totalCollected;
  let excludedGiven;
  if (Array.isArray(source)) {
    const s = summarizeRecords(source);
    status = s.status;
    freshnessAlive = s.freshnessOfAlive;
    total = s.measured;
    totalCollected = s.checked;
    excludedGiven = s.excluded;
  } else {
    const t = source?.totals || source || {};
    status = t.status || {};
    // fresh/caution/old only ever occur on alive records; the rest of alive is 'unknown'.
    const given = source?.freshnessOfAlive || t.freshnessOfAlive;
    const fr = t.freshness || {};
    freshnessAlive = given || {
      fresh: fr.fresh || 0,
      caution: fr.caution || 0,
      old: fr.old || 0,
      unknown: Math.max(0, (status.alive || 0) - (fr.fresh || 0) - (fr.caution || 0) - (fr.old || 0)),
    };
    totalCollected = t.checked ?? t.uniqueUrls ?? 0;
    excludedGiven = status.excluded || t.excluded || 0;
    total = t.measured ?? Math.max(0, totalCollected - excludedGiven);
  }
  const down = (status.blocked || 0) + (status.challenge || 0) + (status.timeout || 0) + (status.error || 0) + (status.invalid || 0);
  const counts = {
    fresh: freshnessAlive.fresh || 0,
    caution: freshnessAlive.caution || 0,
    old: freshnessAlive.old || 0,
    unknown: freshnessAlive.unknown || 0,
    down,
    dead: status.dead || 0,
  };
  const parts = BUCKETS.map((b) => ({
    ...b,
    count: counts[b.key],
    pct: total ? (counts[b.key] / total) * 100 : 0,
    note:
      b.key === 'down'
        ? `차단 ${fmtNum(status.blocked || 0)} · 봇 확인 대기 ${fmtNum(status.challenge || 0)} · 무응답 ${fmtNum(status.timeout || 0)} · 오류 ${fmtNum(status.error || 0)} · 검사 불가 ${fmtNum(status.invalid || 0)}`
        : b.note,
  }));
  const alive = status.alive || 0;
  const datedAlive = counts.fresh + counts.caution + counts.old;
  const risk = counts.old + down + counts.dead;
  const confirmed = counts.old + counts.dead;
  return {
    total,
    totalCollected,
    excluded: excludedGiven || 0,
    parts,
    status,
    freshnessAlive,
    alive,
    down,
    datedAlive,
    risk,
    confirmed,
    pctRisk: pct(risk, total),
    pctConfirmed: pct(confirmed, total),
    pctDown: pct(down, total),
    pctDead: pct(counts.dead, total),
    pctOldOfDated: pct(counts.old, datedAlive),
    pctUnknownOfAlive: pct(counts.unknown, alive),
    pctExcludedOfCollected: pct(excludedGiven || 0, totalCollected),
  };
}

/** Detail-blocked breakdown string: "차단 864 · 봇 확인 대기 48 · 무응답 42 · 오류 406 · 검사 불가 7". */
export function downBreakdown(status) {
  const s = status || {};
  return `차단 ${fmtNum(s.blocked || 0)} · 봇 확인 대기 ${fmtNum(s.challenge || 0)} · 무응답 ${fmtNum(s.timeout || 0)} · 오류 ${fmtNum(s.error || 0)} · 검사 불가 ${fmtNum(s.invalid || 0)}`;
}

// ---------------------------------------------------------------------------
// Editorial stamp + risk line + one-line action for a single record.
// ---------------------------------------------------------------------------

export function stampFor(record) {
  if (!record) return { word: '대기', tone: 'muted', sub: '' };
  if (record.status === 'excluded') return { word: '제외', tone: 'muted', sub: '출처 사이트' };
  if (record.status === 'dead') return { word: '죽음', tone: 'dead', sub: record.httpCode ? `HTTP ${record.httpCode}` : '404·410' };
  if (record.status === 'blocked') return { word: '차단', tone: 'down', sub: record.httpCode ? `HTTP ${record.httpCode}` : '접근 차단' };
  if (record.status === 'challenge') return { word: '확인 대기', tone: 'down', sub: record.httpCode ? `HTTP ${record.httpCode} 봇 확인` : 'HTTP 202 봇 확인' };
  if (record.status === 'timeout') return { word: '무응답', tone: 'down', sub: '5초 초과' };
  if (record.status === 'error') return { word: '오류', tone: 'down', sub: record.httpCode ? `HTTP ${record.httpCode}` : '응답 오류' };
  if (record.status === 'invalid') return { word: '검사 불가', tone: 'muted', sub: 'URL 형식' };
  if (record.freshness === 'fresh') return { word: '신선', tone: 'ok', sub: '6개월 이내' };
  if (record.freshness === 'caution') return { word: '주의', tone: 'warn', sub: '6~18개월' };
  if (record.freshness === 'old') return { word: '만료', tone: 'bad', sub: '18개월 초과' };
  return { word: '날짜 미상', tone: 'muted', sub: '발행일 없음' };
}

/** One sentence: what an AI citing this URL right now would pass on to a reader. */
export function riskLine(record) {
  if (!record) return '';
  if (record.status === 'excluded') {
    return 'GenRank.com(출처 사이트) 주소라 자동 검진에서 제외했습니다. 요청은 보내지 않았습니다.';
  }
  if (record.status === 'dead') {
    return 'AI가 이 주소를 근거로 대면, 독자는 죽은 링크를 만나게 됩니다.';
  }
  if (record.status === 'blocked') {
    return '봇 차단으로 확인하지 못했습니다. 페이지가 사라졌다는 뜻은 아닙니다.';
  }
  if (record.status === 'challenge') {
    return 'HTTP 202 봇 확인 화면만 돌아와 내용을 확인하지 못했습니다. 페이지가 사라졌다는 뜻은 아닙니다.';
  }
  if (record.status === 'timeout') {
    return '5초 안에 응답이 없었습니다. 일시적인 지연이거나 접근이 막힌 상태일 수 있습니다.';
  }
  if (record.status === 'error') {
    return '응답에 오류가 나왔습니다. 지금 이 주소를 인용하면 독자가 열지 못할 수 있습니다.';
  }
  if (record.status === 'invalid') {
    return 'URL을 해석할 수 없어 검사하지 못했습니다.';
  }
  if (record.freshness === 'old') {
    return `AI가 이 글을 지금 인용하면, ${ageLong(record.ageMonths)} 전 자료를 현재 정보처럼 전하게 됩니다.`;
  }
  if (record.freshness === 'caution') {
    return '6~18개월 된 자료입니다. 수치가 아직 유효한지 확인이 필요합니다.';
  }
  if (record.freshness === 'unknown') {
    return '살아 있지만 발행일이 없어, AI가 인용해도 최신성을 확인할 수 없습니다.';
  }
  return '6개월 안에 발행·수정된 살아 있는 자료입니다. 지금 인용해도 좋습니다.';
}

/** The one line the reader should do next. */
export function actionLine(record) {
  if (!record) return '';
  if (record.status === 'excluded') return 'GenRank.com 공식 페이지입니다. 자동 검진하지 않고 직접 확인합니다.';
  if (record.status === 'dead') return '이 인용을 빼고, 살아 있는 대체 출처로 바꾸세요.';
  if (record.status === 'blocked' || record.status === 'challenge' || record.status === 'timeout' || record.status === 'invalid') {
    return '브라우저에서 직접 열어 확인하고, 확인 전에는 인용하지 마세요.';
  }
  if (record.status === 'error') return '일시 오류일 수 있으니 잠시 뒤 다시 검진하세요.';
  if (record.freshness === 'old') return '18개월 넘은 글입니다. 최신 수치·공식 자료로 교체하세요.';
  if (record.freshness === 'caution') return '최신 수치가 있는지 원문을 확인하고, 바뀐 값을 갱신하세요.';
  if (record.freshness === 'unknown') return '발행일이 표기된 공식 출처로 바꾸는 것이 안전합니다.';
  return '그대로 인용해도 좋습니다. 6개월 뒤에 다시 검진하세요.';
}

/** Named date fields found (or absent) on a live check result (v12 precedence order). */
export function dateEvidence(result) {
  const r = result || {};
  const adopted = String(r.dateBasis || '').toLowerCase();
  const eq = (iso) => !!iso && !!r.effectiveDate && iso === r.effectiveDate;
  const row = (label, iso, basisMatch) => {
    const hit = !!adopted && basisMatch.some((m) => adopted === m || adopted.startsWith(m));
    return {
      label,
      value: iso || null,
      adopted: hit && eq(iso),
    };
  };
  return [
    row('JSON-LD·메타 수정일', r.modifiedAt, ['jsonld:datemodified', 'meta:article:modified', 'meta:datemodified', 'meta:og:updated', 'meta:last-modified', 'time:datetime']),
    row('JSON-LD·메타 발행일', r.publishedAt, ['jsonld:datepublished', 'jsonld:datecreated', 'jsonld:uploaddate', 'meta:article:published', 'meta:datepublished', 'meta:pubdate', 'meta:publishdate', 'time:datetime']),
    row('네이버 블로그 작성일', r.naverPublishedAt, ['naver:']),
    row('URL 경로 날짜', r.pathDate, ['url_path']),
    row('HTTP Last-Modified', r.serverModifiedAt, ['header:last-modified']),
  ];
}

// ---------------------------------------------------------------------------
// Filters / risk weights (same contract as v10).
// ---------------------------------------------------------------------------

/** Risk = dead/blocked/challenge/timeout/error/invalid OR alive-but-old (18 months+). Excluded source-site URLs are not risk. */
export function isRiskRecord(r) {
  if (!r) return false;
  if (r.status === 'excluded') return false;
  return r.status !== 'alive' || r.freshness === 'old';
}

/** Needs attention for the worklist: anything not a live, fresh page (excluded source-site URLs excluded). */
export function needsAttention(r) {
  if (!r) return false;
  if (r.status === 'excluded') return false;
  return r.status !== 'alive' || r.freshness !== 'fresh';
}

export function matchesFilter(r, filter) {
  if (!r) return false;
  switch (filter) {
    case 'risk':
      return isRiskRecord(r);
    case 'fresh':
      return r.status === 'alive' && r.freshness === 'fresh';
    case 'caution':
      return r.status === 'alive' && r.freshness === 'caution';
    case 'old':
      return r.status === 'alive' && r.freshness === 'old';
    case 'dead':
      return r.status === 'dead';
    case 'down':
      return ['blocked', 'challenge', 'timeout', 'error', 'invalid'].includes(r.status);
    case 'unknown':
      return r.status === 'alive' && r.freshness === 'unknown';
    case 'excluded':
      return r.status === 'excluded';
    default:
      return true;
  }
}

export function buildCitationOccurrences(questionList) {
  const map = new Map();
  for (const q of questionList || []) {
    for (const u of q.urls || []) {
      if (!map.has(u)) map.set(u, []);
      map.get(u).push({ questionSlug: q.slug, questionText: q.text, models: [] });
    }
    for (const m of q.models || []) {
      for (const u of m.urls || []) {
        const entries = map.get(u) || [];
        const entry = entries.find((e) => e.questionSlug === q.slug);
        if (entry && !entry.models.includes(m.modelName)) entry.models.push(m.modelName);
      }
    }
  }
  return map;
}

export function summarizeRecords(records) {
  const out = {
    checked: 0,
    measured: 0,
    excluded: 0,
    status: { alive: 0, dead: 0, blocked: 0, challenge: 0, timeout: 0, error: 0, invalid: 0, excluded: 0 },
    freshness: { fresh: 0, caution: 0, old: 0, unknown: 0 },
    freshnessOfAlive: { fresh: 0, caution: 0, old: 0, unknown: 0 },
    risk: 0,
    needsAttention: 0,
  };
  for (const r of records || []) {
    if (!r) continue;
    out.checked += 1;
    if (r.status === 'excluded') out.excluded += 1;
    else out.measured += 1;
    out.status[r.status] = (out.status[r.status] || 0) + 1;
    out.freshness[r.freshness in out.freshness ? r.freshness : 'unknown'] += 1;
    if (r.status === 'alive') out.freshnessOfAlive[r.freshness in out.freshnessOfAlive ? r.freshness : 'unknown'] += 1;
    if (isRiskRecord(r)) out.risk += 1;
    if (needsAttention(r)) out.needsAttention += 1;
  }
  return out;
}

function csvCell(v) {
  const s = String(v ?? '').replace(/\s+/g, ' ').trim();
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function markdownChecklist(rows, scopeLabel) {
  const lines = [];
  lines.push(`# 인용 출처 검진 체크리스트 — ${scopeLabel}`);
  lines.push('');
  lines.push('- 실측 기준: GeoScope 인용 유통기한 (GenRank.com API v2 질문 스냅샷 + 실제 HTTP 응답)');
  lines.push(`- 대상: 갱신·교체·확인 필요 URL ${rows.length}건`);
  lines.push('');
  for (const { record: r, questions, models } of rows) {
    const status = statusLabel(r.status) + (r.httpCode ? ` (HTTP ${r.httpCode})` : '');
    const fresh = freshnessLabel(r.freshness);
    const date = r.effectiveDate ? `${fmtDate(r.effectiveDate)} · ${basisLabel(r.dateBasis)}` : '날짜 미상';
    lines.push(`- [ ] ${safeHttpUrl(r.url) || r.url}`);
    lines.push(`  - 상태: ${status} / 유통기한: ${fresh} / 날짜: ${date}`);
    if (r.pageTitle) lines.push(`  - 페이지 제목: ${r.pageTitle}`);
    if (questions && questions.length) lines.push(`  - 인용 질문: ${questions.map((q) => `${q.questionText} (${q.questionSlug})`).join(' / ')}`);
    if (models && models.length) lines.push(`  - 인용 AI: ${models.join(', ')}`);
    lines.push(`  - 할 일: ${actionFor(r)}`);
  }
  lines.push('');
  return lines.join('\n');
}

export function csvChecklist(rows, scopeLabel) {
  const header = ['scope', 'url', 'status', 'http_code', 'freshness', 'date', 'date_basis', 'page_title', 'questions', 'ai_models', 'action'];
  const lines = [header.join(',')];
  for (const { record: r, questions, models } of rows) {
    lines.push(
      [
        scopeLabel,
        r.url,
        r.status,
        r.httpCode ?? '',
        r.freshness,
        r.effectiveDate || '',
        r.dateBasis || '',
        r.pageTitle || '',
        (questions || []).map((q) => `${q.questionText} (${q.questionSlug})`).join(' | '),
        (models || []).join(' | '),
        actionFor(r),
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return lines.join('\n') + '\n';
}

export function actionFor(r) {
  if (!r) return '';
  if (r.status === 'excluded') return '출처 사이트(GenRank.com) — 자동 검진 제외';
  if (r.status === 'dead') return '삭제·404 링크 교체';
  if (r.status === 'blocked' || r.status === 'challenge' || r.status === 'timeout' || r.status === 'invalid') return '접근 확인·대체 출처 확보';
  if (r.status === 'error') return 'URL 재확인·대체 출처 확보';
  if (r.freshness === 'old') return '최신 자료로 교체·재작성';
  if (r.freshness === 'caution') return '수치·날짜 갱신 검토';
  if (r.freshness === 'unknown') return '발행일 표기·원문 확인';
  return '유지';
}

export function riskWeight(r) {
  let w = 0;
  if (r.status === 'excluded') return -1;
  if (r.status === 'dead') w += 5000;
  else if (r.status === 'blocked') w += 2500;
  else if (r.status === 'challenge') w += 2400;
  else if (r.status === 'timeout') w += 2200;
  else if (r.status === 'error') w += 1900;
  else if (r.status === 'invalid') w += 1500;
  else if (r.freshness === 'old') w += 3000 + Math.min(3000, r.ageDays || 0);
  else if (r.freshness === 'caution') w += 800 + Math.min(800, r.ageDays || 0);
  else if (r.freshness === 'unknown') w += 300;
  return w;
}

export const SORTERS = {
  risk: { label: '위험순', fn: (a, b) => riskWeight(b.record) - riskWeight(a.record) || a.record.url.localeCompare(b.record.url) },
  oldest: {
    label: '오래된 날짜순',
    fn: (a, b) => {
      const da = a.record.effectiveDate ? Date.parse(a.record.effectiveDate) : Number.MAX_SAFE_INTEGER;
      const db = b.record.effectiveDate ? Date.parse(b.record.effectiveDate) : Number.MAX_SAFE_INTEGER;
      return da - db || riskWeight(b.record) - riskWeight(a.record);
    },
  },
  domain: { label: '도메인 가나다순', fn: (a, b) => hostOf(a.record.finalUrl || a.record.url).localeCompare(hostOf(b.record.finalUrl || b.record.url)) || a.record.url.localeCompare(b.record.url) },
};

export function buildRowsForRecords(recordMap, occurrences, filter = 'all', minFilter = null, sort = 'risk') {
  const rows = [];
  for (const [url, r] of Object.entries(recordMap || {})) {
    if (!r) continue;
    if (filter !== 'all' && !matchesFilter(r, filter)) continue;
    if (minFilter && !minFilter(r)) continue;
    const occ = occurrences?.get(url) || [];
    const questions = [];
    const models = [];
    for (const o of occ) {
      if (!questions.some((q) => q.questionSlug === o.questionSlug)) questions.push({ questionSlug: o.questionSlug, questionText: o.questionText });
      for (const m of o.models || []) if (!models.includes(m)) models.push(m);
    }
    rows.push({ record: r, questions, models, occurrences: occ });
  }
  rows.sort((SORTERS[sort] || SORTERS.risk).fn);
  return rows;
}

// ---------------------------------------------------------------------------
// v14 — next actions after a check: checklist, action summary copy, and the
// "내 검진 목록" change tracking / export helpers (pure, unit-tested in
// scripts/test_v14_features.mjs).
// ---------------------------------------------------------------------------

export const GENRANK_DOCS_URL = 'https://www.genrank.com/api/v2/docs.md';
export const GENRANK_CONTEST_URL = 'https://www.genrank.com/ko-kr/contest/submit/dev';
/** The URL checker caches each result for 24 h on the Worker — older saves are worth re-checking. */
export const RECHECK_AFTER_MS = 24 * 3600 * 1000;

/** The part of a check result that the "내 검진 목록" remembers. */
export function slimCheck(result) {
  if (!result) return null;
  return {
    status: result.status || '',
    freshness: result.freshness || 'unknown',
    httpCode: result.httpCode ?? null,
    effectiveDate: result.effectiveDate || null,
    dateBasis: result.dateBasis || null,
    ageMonths: result.ageMonths ?? null,
    checkedAt: result.checkedAt || new Date().toISOString(),
    pageTitle: result.pageTitle || '',
    finalUrl: result.finalUrl || result.url || '',
  };
}

/** What should the owner do next for this URL — plain, ordered steps. */
export function actionChecklist(record) {
  if (!record) return [];
  const s = record.status;
  if (s === 'excluded') return ['GenRank.com(출처 사이트) 공식 페이지입니다. 자동 검진하지 않으니 직접 열어 확인하세요.'];
  if (s === 'dead') {
    return [
      '이 URL을 인용한 글·자료에서 링크를 빼거나 살아 있는 다른 출처로 바꾸세요.',
      '같은 내용의 새 주소가 있으면 그 주소로 리다이렉트하거나 링크를 교체하세요.',
      '바뀐 주소를 다시 검진해 정상·최신인지 확인하세요.',
    ];
  }
  if (s === 'blocked' || s === 'challenge' || s === 'timeout' || s === 'invalid') {
    return [
      '브라우저에서 이 주소를 직접 열어 페이지가 살아 있는지 확인하세요.',
      '확인되기 전까지는 AI 답변·인용의 근거로 쓰지 마세요.',
      '계속 열리지 않으면 공식 문서·보도자료처럼 접근되는 출처로 바꾸세요.',
    ];
  }
  if (s === 'error') {
    return ['잠시 뒤 다시 검진해 일시 오류인지 확인하세요.', '계속 오류면 다른 공식 출처로 바꾸세요.'];
  }
  if (record.freshness === 'old') {
    return [
      '이 페이지를 최신 내용으로 갱신하거나 새 주소로 새 글을 올리세요.',
      '이 URL을 인용한 글·자료의 링크를 최신 공식 자료로 바꾸세요.',
      '바꾼 뒤 다시 검진해 유통기한이 최신인지 확인하세요.',
    ];
  }
  if (record.freshness === 'caution') {
    return [
      '수치와 기준일이 아직 맞는지 원문을 확인하세요.',
      '바뀐 값이 있으면 페이지를 갱신하고 인용 문구의 날짜도 고치세요.',
      '6개월 안에 다시 검진하세요.',
    ];
  }
  if (record.freshness === 'unknown') {
    return [
      '페이지에 발행·수정일을 표기하세요(JSON-LD datePublished/dateModified, article:published_time).',
      '인용할 때는 발행일이 표시된 공식 출처를 함께 거세요.',
      '발행일이 있는 공식 페이지로 바꾸는 것이 가장 안전합니다.',
    ];
  }
  return ['지금은 그대로 인용해도 좋습니다.', '6개월 뒤 이 URL을 다시 검진하세요.'];
}

/** One-click "조치 요약 복사" text for a single URL check result. */
export function actionSummaryText(result) {
  if (!result) return '';
  const url = result.finalUrl || result.url || '';
  const verdict = result.status === 'alive' ? freshnessLabel(result.freshness) : `${statusLabel(result.status)}${result.httpCode ? ` (HTTP ${result.httpCode})` : ''}`;
  const when = result.effectiveDate ? `${fmtDate(result.effectiveDate)} · ${basisLabel(result.dateBasis)}${result.ageMonths !== null && result.ageMonths !== undefined ? ` · ${ageLong(result.ageMonths)} 전` : ''}` : '날짜 미상';
  const lines = [];
  lines.push('[인용 유통기한 · 조치 요약]');
  lines.push(`대상 URL: ${url}`);
  if (result.pageTitle) lines.push(`페이지 제목: ${displayText(result.pageTitle)}`);
  lines.push(`판정: ${verdict} · HTTP ${result.httpCode ?? '—'} · ${when}`);
  lines.push(`AI 인용 리스크: ${riskLine(result)}`);
  const steps = actionChecklist(result);
  lines.push(steps.length > 1 ? '할 일:' : '할 일:');
  steps.forEach((s, i) => lines.push(steps.length > 1 ? `${i + 1}. ${s}` : `- ${s}`));
  lines.push(`검진 시각: ${fmtDateTime(result.checkedAt)} KST`);
  lines.push(`다시 검진: ${SITE_URL}/?url=${encodeURIComponent(url)}`);
  lines.push('출처: GenRank.com API v2 · GeoScope 실제 HTTP GET');
  return lines.join('\n');
}

/** Human summary of what changed between two checks of the same URL. */
export function diffChecks(prev, next) {
  if (!next) return { changed: false, items: [], summary: '' };
  if (!prev) return { changed: false, items: [], summary: '', first: true };
  const items = [];
  const pStatus = prev.status || '';
  const nStatus = next.status || '';
  if (pStatus !== nStatus) {
    items.push({ key: 'status', label: '상태', from: statusLabel(pStatus), to: statusLabel(nStatus), fromRaw: pStatus, toRaw: nStatus });
  }
  const pHttp = prev.httpCode ?? null;
  const nHttp = next.httpCode ?? null;
  if (pHttp !== nHttp) {
    items.push({ key: 'http', label: 'HTTP', from: pHttp === null ? '—' : String(pHttp), to: nHttp === null ? '—' : String(nHttp), fromRaw: pHttp, toRaw: nHttp });
  }
  if (nStatus === 'alive' && pStatus === 'alive' && (prev.freshness || 'unknown') !== (next.freshness || 'unknown')) {
    items.push({ key: 'freshness', label: '유통기한', from: freshnessShort(prev.freshness), to: freshnessShort(next.freshness), fromRaw: prev.freshness, toRaw: next.freshness });
  }
  const pDate = prev.effectiveDate || null;
  const nDate = next.effectiveDate || null;
  if (pDate !== nDate && (pDate || nDate)) {
    items.push({ key: 'date', label: '발행·수정일', from: pDate ? fmtDate(pDate) : '날짜 미상', to: nDate ? fmtDate(nDate) : '날짜 미상', fromRaw: pDate, toRaw: nDate });
  }
  // Lead with the HTTP line, then status/freshness — the order a person reads the change.
  const order = { http: 0, status: 1, freshness: 2, date: 3 };
  items.sort((a, b) => order[a.key] - order[b.key]);
  const summary = items.map((it) => (it.key === 'http' ? `HTTP ${it.from} → ${it.to}` : `${it.label} ${it.from} → ${it.to}`)).join(' · ');
  return { changed: items.length > 0, items, summary };
}

/** Saved check older than the Worker's 24 h cache → show the "다시 검진 필요" badge. */
export function needsRecheck(last, nowMs = Date.now()) {
  if (!last || !last.checkedAt) return false;
  const t = Date.parse(last.checkedAt);
  if (Number.isNaN(t)) return false;
  return nowMs - t >= RECHECK_AFTER_MS;
}

/** "3일 전" style elapsed text for a KST-friendly date label. */
export function elapsedSince(iso, nowMs = Date.now()) {
  const t = Date.parse(iso || '');
  if (Number.isNaN(t)) return '';
  const diff = Math.max(0, nowMs - t);
  const min = Math.floor(diff / 60000);
  if (min < 1) return '방금';
  if (min < 60) return `${min}분 전`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}시간 전`;
  const d = Math.floor(hr / 24);
  return `${d}일 전`;
}

function itemVerdict(item) {
  const l = item.last || {};
  if (item.type !== 'url') return '질문';
  return l.status === 'alive' ? freshnessLabel(l.freshness) : statusLabel(l.status);
}

function itemUrlOrPath(item) {
  if (item.type === 'question') return `${SITE_URL}/q/${item.slug}/`;
  return item.finalUrl || item.url || '';
}

/** CSV export of "내 검진 목록" — one row per saved item, opened in a spreadsheet. */
export function myChecksCsv(items, nowMs = Date.now()) {
  const header = ['type', 'url_or_question', 'title', 'verdict', 'http_code', 'freshness', 'date', 'date_basis', 'last_checked', 'recheck_due', 'previous_http_code', 'previous_status', 'change', 'action'];
  const lines = [header.join(',')];
  for (const item of items || []) {
    const l = item.last || {};
    const p = item.prev || null;
    const d = p ? diffChecks(p, l) : { changed: false, summary: '' };
    const action = item.type === 'url' ? actionFor({ ...l, url: item.url }) : '질문 페이지에서 인용 URL 검진표 확인';
    lines.push(
      [
        item.type || 'url',
        itemUrlOrPath(item),
        item.title || '',
        itemVerdict(item),
        l.httpCode ?? '',
        l.freshness || '',
        l.effectiveDate || '',
        l.dateBasis || '',
        l.checkedAt || '',
        needsRecheck(l, nowMs) ? 'yes' : 'no',
        p ? (p.httpCode ?? '') : '',
        p ? p.status || '' : '',
        d.summary,
        action,
      ]
        .map(csvCell)
        .join(','),
    );
  }
  return lines.join('\n') + '\n';
}

/** Markdown export of "내 검진 목록" — ready to paste into a team doc or client report. */
export function myChecksMarkdown(items, nowMs = Date.now()) {
  const list = items || [];
  const lines = [];
  lines.push(`# 인용 유통기한 — 내 검진 목록 (${list.length}건)`);
  lines.push('');
  lines.push(`- 내보낸 시각: ${fmtDateTime(new Date(nowMs).toISOString())} KST`);
  lines.push('- 이 브라우저(localStorage)에만 저장된 검진 기록입니다. 출처: GenRank.com API v2 · GeoScope 실제 HTTP GET');
  lines.push('');
  if (list.length === 0) lines.push('저장된 검진이 없습니다.');
  for (const item of list) {
    const l = item.last || {};
    if (item.type === 'question') {
      lines.push(`- [ ] 질문 “${displayText(item.title || item.slug)}” — ${itemUrlOrPath(item)}`);
      lines.push(`  - 저장: ${fmtDateTime(item.addedAt)} KST`);
      continue;
    }
    const p = item.prev || null;
    const d = p ? diffChecks(p, l) : null;
    lines.push(`- [ ] ${item.finalUrl || item.url}`);
    if (item.title) lines.push(`  - 페이지 제목: ${displayText(item.title)}`);
    lines.push(`  - 판정: ${itemVerdict(item)} · HTTP ${l.httpCode ?? '—'}${l.effectiveDate ? ` · ${fmtDate(l.effectiveDate)}` : ' · 날짜 미상'}`);
    lines.push(`  - 마지막 검진: ${fmtDateTime(l.checkedAt)} KST${needsRecheck(l, nowMs) ? ' (다시 검진 필요)' : ''}`);
    if (d && d.changed) lines.push(`  - 지난 검진 대비: ${d.summary}`);
    lines.push(`  - 할 일: ${actionFor({ ...l, url: item.url })}`);
  }
  lines.push('');
  return lines.join('\n');
}
