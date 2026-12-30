// GeoScope v16 — shared labels, number/date formatting and URL display helpers.
// Every number rendered with these helpers comes from the measured audit snapshot.

export const SITE_URL = 'https://geoscope-21z.pages.dev';
export const GENRANK_SITE = 'https://www.genrank.com/ko-kr';
export const GENRANK_DOCS_URL = 'https://www.genrank.com/api/v2/docs.md';
export const GENRANK_CONTEST_URL = 'https://www.genrank.com/ko-kr/contest/submit/dev';
export const GENRANK_CATEGORY_URL = (key) => `https://www.genrank.com/ko-kr/c/${key}`;
export const GENRANK_QUESTION_URL = (slug) => `https://www.genrank.com/ko-kr/q/${slug}`;
export const WORKER_BASE = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev';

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

export const FRESH_LABELS = {
  fresh: '최신 · 6개월 이내',
  caution: '주의 · 6~18개월',
  old: '오래됨 · 18개월+',
  unknown: '날짜 미상',
};

export const FRESH_SHORT = { fresh: '최신', caution: '주의', old: '오래됨', unknown: '날짜 미상' };

export function statusLabel(status) {
  return STATUS_LABELS[status] || status || '—';
}

export function freshnessLabel(freshness) {
  return FRESH_LABELS[freshness] || FRESH_LABELS.unknown;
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

/** KST (UTC+9) date-time for the weekly measurement context. */
export function fmtDateTime(iso, fallback = '—') {
  if (!iso) return fallback;
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return fallback;
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  const y = k.getUTCFullYear();
  const m = String(k.getUTCMonth() + 1).padStart(2, '0');
  const day = String(k.getUTCDate()).padStart(2, '0');
  const hh = String(k.getUTCHours()).padStart(2, '0');
  const mm = String(k.getUTCMinutes()).padStart(2, '0');
  return `${y}.${m}.${day} ${hh}:${mm}`;
}

/** "19년 8개월" style age from months (for worst-case headlines). */
export function ageLong(months) {
  if (months === null || months === undefined || Number.isNaN(Number(months))) return '';
  const v = Number(months);
  if (v >= 12) {
    let y = Math.floor(v / 12);
    let m = Math.round(v - y * 12);
    if (m >= 12) {
      y += 1;
      m = 0;
    }
    return m > 0 ? `${y}년 ${m}개월` : `${y}년`;
  }
  return `${Math.max(1, Math.round(v))}개월`;
}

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

// URL display: percent-decoding that never throws and never fabricates.
const ENCODED_RUN = /(?:%[0-9A-Fa-f]{2})+/g;
const CONTROL_CHARS = /[\u0000-\u001F\u007F-\u009F]/g;
const MAX_DECODE_INPUT = 16384;

function decodeRun(seq) {
  try {
    const out = decodeURIComponent(seq);
    return out.includes('\uFFFD') ? seq : out;
  } catch {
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

export function safeDecodeUrl(input) {
  if (input === null || input === undefined) return '';
  let raw;
  try {
    raw = typeof input === 'string' ? input : String(input);
  } catch {
    return '';
  }
  if (!raw || raw.length > MAX_DECODE_INPUT) return raw.replace(CONTROL_CHARS, '');
  return raw.replace(ENCODED_RUN, decodeRun).replace(CONTROL_CHARS, '');
}

export function splitDecodedUrl(url) {
  const text = String(url || '');
  const m = /^(https?:\/\/)?([^/?#]+)(.*)$/i.exec(text);
  if (!m) return { scheme: '', host: '', rest: text };
  return { scheme: m[1] || '', host: m[2] || '', rest: m[3] || '' };
}

export function shortUrl(url) {
  return safeDecodeUrl(url).replace(/^https?:\/\//i, '');
}
