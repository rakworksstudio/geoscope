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

/* ---------- 실전 공략 성격 분류 (SEO/GEO 마케터 실무 관점) ----------
 * 같은 인용 출처라도 도메인 성격에 따라 마케터가 실제로 할 수 있는 행동이 다릅니다.
 *  - 직접 발행 가능: 블로그·카페·커뮤니티 (내가 글을 바로 올릴 수 있음)
 *  - 입점·리뷰 제휴: 비교·리뷰·전문 플랫폼·쇼핑·디렉토리
 *  - PR·기사 기고: 언론·뉴스·매거진
 *  - 공식 스펙·FAQ: 브랜드 자사·공식 기관/문서
 */
export const DOMAIN_ACTION_TAGS = {
  publish: '직접 발행 가능',
  partner: '입점·리뷰 제휴',
  pr: 'PR·기사 기고',
  outreach: '기고·제휴 문의',
  official: '공식 스펙·FAQ',
};

const PUBLISH_HOSTS = [
  'blog.naver.com',
  'cafe.naver.com',
  'tistory.com',
  'brunch.co.kr',
  'velog.io',
  'dcinside.com',
  'reddit.com',
  'clien.net',
  'kin.naver.com',
  'a-ha.io',
  'note.com',
  'medium.com',
  'wordpress.com',
  'blogspot.com',
  'github.io',
  'youtube.com',
  'instagram.com',
  'threads.net',
  'facebook.com',
  'tiktok.com',
];

const PARTNER_HOSTS = [
  'card-gorilla.com',
  'banksalad.com',
  'danawa.com',
  'nosearch.com',
  'rentre.kr',
  'enuri.com',
  'oliveyoung.co.kr',
  'glowpick.com',
  'hwahae.co.kr',
  'unpa.me',
  'ajd.co.kr',
  'soomgo.com',
  'miso.kr',
  'skyscanner.co.kr',
  'skyscanner.net',
  'trip.com',
  'agoda.com',
  'booking.com',
  'coupang.com',
  'smartstore.naver.com',
  'shopping.naver.com',
  'apps.apple.com',
  'play.google.com',
];

// 순위·비교 데이터를 직접 발표하는 공식 플랫폼 — 공식 문서로 취급합니다.
const OFFICIAL_HOSTS = ['genrank.com'];

const PR_HOSTS = [
  'news.jkn.co.kr',
  'mk.co.kr',
  'v.daum.net',
  'news.nate.com',
  'yonhapnews.co.kr',
  'hankyung.com',
  'chosun.com',
  'joongang.co.kr',
  'donga.com',
  'khan.co.kr',
  'hani.co.kr',
  'sedaily.com',
  'etnews.com',
  'ohmynews.com',
  'pressian.com',
  'inews24.com',
  'mt.co.kr',
  'seoul.co.kr',
  'fnnews.com',
  'businesspost.co.kr',
  'thebell.co.kr',
  'zdnet.co.kr',
  'itworld.co.kr',
  'bloter.net',
  'sisain.co.kr',
  'monthly.chosun.com',
  'gqkorea.co.kr',
  'elle.co.kr',
  'vogue.co.kr',
];

function hostMatches(host, list) {
  return list.some((d) => host === d || host.endsWith(`.${d}`));
}

/** 도메인과 GenRank 유형(type)으로 마케터가 실제로 취할 실전 공략 성격 1개를 돌려줍니다. */
export function classifyDomainAction(domain, type) {
  const host = String(domain ?? '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^www\./, '');
  const t = String(type ?? '').toLowerCase();
  if (!host) return DOMAIN_ACTION_TAGS.official;

  // 1) 명시적 도메인·패턴 (유형이 portal/other로 온라인 매체라도 정확히 잡습니다)
  if (hostMatches(host, PUBLISH_HOSTS) || /^blog\./.test(host) || /^cafe\./.test(host) || /\.blog\./.test(host)) {
    return DOMAIN_ACTION_TAGS.publish;
  }
  if (hostMatches(host, PR_HOSTS) || /^news\./.test(host) || /\.news\./.test(host)) {
    return DOMAIN_ACTION_TAGS.pr;
  }
  if (hostMatches(host, PARTNER_HOSTS) || /^(map|place|product|shopping|store|apps)\./.test(host)) {
    return DOMAIN_ACTION_TAGS.partner;
  }

  if (hostMatches(host, OFFICIAL_HOSTS)) return DOMAIN_ACTION_TAGS.official;

  // 2) GenRank.com 유형 폴백
  if (t === 'community' || t === 'social') return DOMAIN_ACTION_TAGS.publish;
  if (t === 'shopping' || t === 'directory') return DOMAIN_ACTION_TAGS.partner;
  if (t === 'media') return DOMAIN_ACTION_TAGS.pr;
  // 전문 사이트·블로그(other)는 직접 발행할 수 없으니 기고·제휴를 문의할 대상입니다.
  if (t === 'other') return DOMAIN_ACTION_TAGS.outreach;

  // 3) 브랜드 자사·공식 기관·공식 문서
  return DOMAIN_ACTION_TAGS.official;
}
