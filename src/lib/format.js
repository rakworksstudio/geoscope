export function fmtInt(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString('ko-KR');
}

export function fmtPct(frac, digits = 0) {
  if (frac === null || frac === undefined || Number.isNaN(frac)) return '—';
  return `${(frac * 100).toFixed(digits)}%`;
}

export function fmtPp(frac, digits = 1) {
  if (frac === null || frac === undefined || Number.isNaN(frac)) return '—';
  return `${(frac * 100).toFixed(digits)}%p`;
}

export function fmtScore(n) {
  if (n === null || n === undefined || Number.isNaN(n)) return '—';
  return Number(n).toLocaleString('ko-KR', { maximumFractionDigits: 1 });
}

const DAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** week_start is a Sunday (KST) string YYYY-MM-DD. */
export function weekRangeLabel(weekStart) {
  if (!weekStart) return '—';
  const [y, m, d] = weekStart.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(start.getTime() + 6 * 86400000);
  const mm = String(end.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(end.getUTCDate()).padStart(2, '0');
  return `${weekStart} (${DAYS[start.getUTCDay()]}) ~ ${mm}-${dd} (${DAYS[end.getUTCDay()]})`;
}

export function weekRangeShort(weekStart) {
  if (!weekStart) return '—';
  const [y, m, d] = weekStart.split('-').map(Number);
  const start = new Date(Date.UTC(y, m - 1, d));
  const end = new Date(start.getTime() + 6 * 86400000);
  const mm = String(end.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(end.getUTCDate()).padStart(2, '0');
  return `${weekStart} (${DAYS[start.getUTCDay()]}) ~ ${mm}-${dd} (${DAYS[end.getUTCDay()]})`;
}

export function weekShort(weekStart) {
  if (!weekStart) return '';
  return weekStart.slice(5);
}

export function fmtDateTime(iso) {
  if (!iso) return '—';
  try {
    return new Date(iso).toLocaleString('ko-KR', {
      timeZone: 'Asia/Seoul',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

/**
 * 외부 URL 스킴 검증 — 데이터의 인용 URL은 http(s)만 허용하고 javascript:/data: 등은 차단합니다.
 * (GenRank.com 응답이 신뢰 소스라도 렌더 경계에서 한 번 더 걸러 방어합니다.)
 */
export function safeHttpUrl(url) {
  const s = String(url ?? '').trim();
  if (!s) return '';
  return /^https?:\/\//i.test(s) ? s : '';
}

export function externalUrl(domain) {
  const d = String(domain ?? '')
    .trim()
    .replace(/^https?:\/\//i, '')
    .replace(/[/?#].*$/, '');
  return /^(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,}$/i.test(d) ? `https://${d}` : '#';
}

export function encodePathSegment(value) {
  return encodeURIComponent(String(value ?? ''));
}
