// GeoScope v10 — shared labels, formatting and checklist builders.

export const SITE_URL = 'https://geoscope-21z.pages.dev';
export const GENRANK_SITE = 'https://www.genrank.com/ko-kr';
export const GENRANK_CATEGORY_URL = (key) => `https://www.genrank.com/ko-kr/c/${key}`;
export const GENRANK_QUESTION_URL = (slug) => `https://www.genrank.com/ko-kr/q/${slug}`;
export const CHECK_API_URL = 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/api/check-url';

export const STATUS_LABELS = {
  alive: '정상',
  dead: '죽은 링크',
  blocked: '접근 차단',
  timeout: '응답 없음',
  error: '응답 오류',
  invalid: '검사 불가',
};

export const STATUS_TONE = {
  alive: 'ok',
  dead: 'bad',
  blocked: 'warn',
  timeout: 'warn',
  error: 'bad',
  invalid: 'muted',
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

export function basisLabel(basis) {
  if (!basis) return '날짜 근거 없음';
  if (basis.startsWith('meta:')) return DATE_BASIS_LABELS[basis] || `메타 ${basis.slice(5)}`;
  if (basis.startsWith('jsonld:')) return DATE_BASIS_LABELS[basis] || `JSON-LD ${basis.slice(7)}`;
  return DATE_BASIS_LABELS[basis] || basis;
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

/** Risk = dead/blocked/timeout/error/invalid OR alive-but-old (18 months+). */
export function isRiskRecord(r) {
  if (!r) return false;
  return r.status !== 'alive' || r.freshness === 'old';
}

/** Needs attention for the worklist: anything not a live, fresh page. */
export function needsAttention(r) {
  if (!r) return false;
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
      return ['blocked', 'timeout', 'error', 'invalid'].includes(r.status);
    case 'unknown':
      return r.status === 'alive' && r.freshness === 'unknown';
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
    status: { alive: 0, dead: 0, blocked: 0, timeout: 0, error: 0, invalid: 0 },
    freshness: { fresh: 0, caution: 0, old: 0, unknown: 0 },
    risk: 0,
    needsAttention: 0,
  };
  for (const r of records || []) {
    if (!r) continue;
    out.checked += 1;
    out.status[r.status] = (out.status[r.status] || 0) + 1;
    out.freshness[r.freshness in out.freshness ? r.freshness : 'unknown'] += 1;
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
  if (r.status === 'dead') return '삭제·404 링크 교체';
  if (r.status === 'blocked' || r.status === 'timeout' || r.status === 'invalid') return '접근 확인·대체 출처 확보';
  if (r.status === 'error') return 'URL 재확인·대체 출처 확보';
  if (r.freshness === 'old') return '최신 자료로 교체·재작성';
  if (r.freshness === 'caution') return '수치·날짜 갱신 검토';
  if (r.freshness === 'unknown') return '발행일 표기·원문 확인';
  return '유지';
}

export function buildRowsForRecords(recordMap, occurrences, filter = 'all', minFilter = null) {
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
  rows.sort((a, b) => riskWeight(b.record) - riskWeight(a.record) || a.record.url.localeCompare(b.record.url));
  return rows;
}

export function riskWeight(r) {
  let w = 0;
  if (r.status === 'dead') w += 5000;
  else if (r.status === 'blocked') w += 2500;
  else if (r.status === 'timeout') w += 2200;
  else if (r.status === 'error') w += 1900;
  else if (r.status === 'invalid') w += 1500;
  else if (r.freshness === 'old') w += 3000 + Math.min(3000, r.ageDays || 0);
  else if (r.freshness === 'caution') w += 800 + Math.min(800, r.ageDays || 0);
  else if (r.freshness === 'unknown') w += 300;
  return w;
}
