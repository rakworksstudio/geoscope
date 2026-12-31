// GeoScope v16 — 「인용 교체 시뮬레이터 (Citation Swap Lab)」 pure logic.
//
// Input: two real HTTP check results from the GeoScope Worker (/api/check-url?llms=1):
//   mine — my page URL, comp — the competitor page URL that the AI actually cited.
// Output: five measured signals (최신성 · HTTP 상태 · llms.txt · 구조화 데이터 · 본문 길이),
//   who wins each one and why, plus the one-click patch kit (llms.txt · JSON-LD · <meta> ·
//   수정 리드 문단) as copyable text, Markdown and JSON.
//
// Pure (no DOM, no fetch) so it runs in SSR, browser and unit tests (scripts/test_v16.mjs).

import { hostOf } from './format.js';

export const FRESH_MAX_DAYS = 183;
export const CAUTION_MAX_DAYS = 548; // ~18 months

export const FRESH_KO = { fresh: '최신 (6개월 이내)', caution: '주의 (6~18개월)', old: '오래됨 (18개월 초과)', unknown: '날짜 미상' };

const ARTICLE_TYPES = ['Article', 'NewsArticle', 'BlogPosting', 'FAQPage', 'HowTo', 'Product', 'Review', 'Recipe', 'QAPage', 'TechArticle', 'Report'];

export function humanBytes(n) {
  if (n === null || n === undefined || Number.isNaN(Number(n))) return '—';
  const v = Number(n);
  if (v >= 1024 * 1024) return `${(v / (1024 * 1024)).toFixed(1)} MB`;
  if (v >= 1024) return `${Math.round(v / 1024)} KB`;
  return `${v} B`;
}

export function daysSince(check) {
  return check && typeof check.ageDays === 'number' ? check.ageDays : null;
}

export function ageText(check) {
  if (!check) return '—';
  if (check.status !== 'alive') return `페이지 응답 없음 (${check.httpCode ?? check.status})`;
  const d = daysSince(check);
  if (d === null) return '날짜를 읽지 못함';
  if (d < 1) return '오늘 (0일)';
  if (d < 365) return `${d}일 전`;
  return `${(d / 365.25).toFixed(1)}년 전 (${d.toLocaleString('ko-KR')}일)`;
}

// Numeric order for dated classes only. `unknown` is NOT ranked here: compareFreshness gives
// unknown-vs-old and unknown-vs-unknown the explicit `na` (판정 보류) outcome.
export const FRESH_RANK = { fresh: 3, caution: 2, unknown: 2, old: 1 };

export function freshnessClass(check) {
  const f = check && check.freshness;
  return f === 'fresh' || f === 'caution' || f === 'old' ? f : 'unknown';
}

/**
 * v17 — explicit uncertainty model for the 최신성 signal.
 *   - both alive, both dated           → fresher class wins (fresh > caution > old), same → tie
 *   - one unknown, other fresh/caution → the page with a measured recent date wins
 *   - one unknown, other old           → `na` (판정 보류): 날짜 미상 is NEVER ranked below 오래됨
 *   - both unknown                     → `na` (판정 보류)
 *   - one not alive                    → the alive page wins (both not alive → tie), as before
 * The v16 bug scored unknown=0 < old=1, so a page whose date could not be read lost to an
 * explicitly 18-month+ page — absence of evidence was treated as evidence of age.
 */
export function compareFreshness(mine, comp) {
  const mAlive = mine?.status === 'alive';
  const cAlive = comp?.status === 'alive';
  if (mAlive && !cAlive) return { winner: 'me', reason: 'alive-vs-down' };
  if (!mAlive && cAlive) return { winner: 'comp', reason: 'alive-vs-down' };
  if (!mAlive && !cAlive) return { winner: 'tie', reason: 'both-down' };
  const mf = freshnessClass(mine);
  const cf = freshnessClass(comp);
  if (mf === 'unknown' && cf === 'unknown') return { winner: 'na', reason: 'both-unknown' };
  if (mf === 'unknown' || cf === 'unknown') {
    const mineUnknown = mf === 'unknown';
    const known = mineUnknown ? cf : mf;
    if (known === 'old') return { winner: 'na', reason: 'unknown-vs-old', mineUnknown };
    return { winner: mineUnknown ? 'comp' : 'me', reason: 'dated-beats-unknown' };
  }
  if (mf === cf) return { winner: 'tie', reason: 'same-class' };
  return { winner: FRESH_RANK[mf] > FRESH_RANK[cf] ? 'me' : 'comp', reason: 'newer' };
}

/** Short Korean label for the date evidence — what the verdict actually rests on. */
export function dateBasisChip(check) {
  if (!check || check.status !== 'alive') return null;
  const basis = check.dateBasis;
  if (!basis) return '날짜 미상 · 판정 보류';
  const sources = Array.isArray(check.dateSources) ? check.dateSources : null;
  if (String(basis).startsWith('jsonld:')) {
    const sole = sources ? sources.length === 1 : true;
    return sole ? 'JSON-LD 유일 근거' : 'JSON-LD 근거';
  }
  if (String(basis).startsWith('meta:')) return '<meta> 태그 근거';
  if (basis === 'time:datetime') return '<time> 태그 근거';
  if (basis === 'header:last-modified') return 'Last-Modified 헤더 근거';
  if (basis === 'url_path') return 'URL 경로 날짜 근거';
  if (String(basis).startsWith('naver:')) return '네이버 블로그 발행일';
  return `${basis} 근거`;
}

/** HH:MM KST of the actual measurement time. */
export function kstHm(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const k = new Date(t + 9 * 3600 * 1000);
  return `${String(k.getUTCHours()).padStart(2, '0')}:${String(k.getUTCMinutes()).padStart(2, '0')} KST`;
}

/** Measurement provenance chip — when it was actually measured and whether this answer was cached. */
export function measurementChip(check) {
  if (!check) return null;
  const when = kstHm(check.checkedAt);
  const cache = check.cache === 'HIT' ? '24h 캐시' : check.cache === 'COALESCED' ? '동시요청 병합' : check.cache === 'MISS' ? '방금 실측' : null;
  return [when ? `실측 ${when}` : null, cache].filter(Boolean).join(' · ') || null;
}

/** Concise confidence/source chips shown under each Swap Lab comparison cell. */
export function cellChips(check, kind = 'generic') {
  const chips = [];
  if (!check) return chips;
  if (check.status !== 'alive') {
    chips.push(`HTTP ${check.httpCode ?? '—'} · 응답 없음`);
    return chips;
  }
  if (kind === 'freshness' || kind === 'jsonld') {
    const b = dateBasisChip(check);
    if (b) chips.push(b);
  }
  if (kind === 'llms' && check.llmsTxt) chips.push(`llms=1 프로브 · HTTP ${check.llmsTxt.httpCode ?? '—'}`);
  const m = measurementChip(check);
  if (m) chips.push(m);
  return chips;
}

function httpScore(check) {
  if (!check) return 0;
  return check.status === 'alive' ? 2 : 0;
}

function llmsScore(check) {
  const l = check && check.llmsTxt;
  if (!l) return null; // not probed
  return l.present ? 2 : 0;
}

function jsonLdScore(check) {
  if (!check || check.status !== 'alive') return 0;
  if (!check.hasJsonLd) return 0;
  const types = Array.isArray(check.jsonLdTypes) ? check.jsonLdTypes : [];
  if (types.some((t) => ARTICLE_TYPES.includes(t))) return 2;
  return 1;
}

function lengthScore(check) {
  if (!check || check.status !== 'alive') return -1;
  const n = Number(check.totalContentLength ?? check.contentLength ?? check.bytesRead ?? 0);
  return n;
}

const LENGTH_CAP = 131072;

function cmpNum(mine, comp, higherBetter = true) {
  if (mine === comp) return 'tie';
  const better = higherBetter ? mine > comp : mine < comp;
  return better ? 'me' : 'comp';
}

/**
 * Compare my page with the competitor page the AI actually cited.
 * @returns {Array<{id,label,mine,comp,winner,why}>}  winner: 'me' | 'comp' | 'tie' | 'na'
 */
export function compareSignals(mine, comp) {
  const rows = [];

  // 1) 최신성 — unknown is never ranked below old (v17 uncertainty model, see compareFreshness)
  {
    const cmp = compareFreshness(mine, comp);
    const winner = cmp.winner;
    const label = (c) => (c?.status === 'alive' ? (FRESH_KO[c.freshness] || '날짜 미상') : '응답 없음');
    let why;
    if (cmp.reason === 'unknown-vs-old') {
      why = '한쪽은 날짜를 읽지 못했고 다른 쪽은 18개월+ 오래됨으로 확인됐습니다 — 날짜 미상은 “오래됨”보다 낮게 랭크하지 않아 최신성은 판정 보류(결정 제외)입니다.';
    } else if (cmp.reason === 'both-unknown') {
      why = '둘 다 날짜를 읽지 못했습니다 — 최신성 판정 보류(결정 제외). 문서에 dateModified·article:modified_time 같은 날짜 신호를 먼저 넣으세요.';
    } else if (cmp.reason === 'dated-beats-unknown') {
      const dated = winner === 'me' ? mine : comp;
      why = `${winner === 'me' ? '내 페이지' : '경쟁사'}는 날짜가 확인됐고(${FRESH_KO[dated.freshness] || '날짜 확인'} · ${ageText(dated)}) 다른 쪽은 날짜 미상입니다 — 확인된 날짜가 있는 쪽이 우세(날짜 미상이 “오래됨”보다 열세라는 뜻은 아닙니다).`;
    } else if (winner === 'comp') {
      why = `경쟁사 페이지는 ${FRESH_KO[comp.freshness] || '날짜 미상'} · ${ageText(comp)}. 내 페이지는 ${mine?.status === 'alive' ? (FRESH_KO[mine.freshness] || '날짜 미상') + ' · ' + ageText(mine) : '응답 없음'}.`;
    } else if (winner === 'me') {
      why = `내 페이지가 더 최신입니다 — 내 쪽 ${ageText(mine)}, 경쟁사 ${ageText(comp)}.`;
    } else {
      why = `최신성은 비겼습니다 — ${ageText(mine)} 대 ${ageText(comp)}.`;
    }
    rows.push({
      id: 'freshness', label: '최신성', winner, why, weight: 5,
      mine: { main: label(mine), sub: ageText(mine), chips: cellChips(mine, 'freshness') },
      comp: { main: label(comp), sub: ageText(comp), chips: cellChips(comp, 'freshness') },
    });
  }

  // 2) HTTP 상태
  {
    const ms = httpScore(mine);
    const cs = httpScore(comp);
    const winner = ms === cs ? 'tie' : ms > cs ? 'me' : 'comp';
    const desc = (c) => (c ? `${c.httpCode ?? '—'} ${c.status === 'alive' ? '정상 응답' : c.status === 'dead' ? '죽은 링크' : c.status === 'blocked' ? '접근 차단' : c.status}` : '—');
    rows.push({
      id: 'http', label: 'HTTP 상태', winner, weight: 3,
      why: winner === 'comp' ? `경쟁사 페이지는 HTTP ${comp.httpCode}로 살아 있고, 내 페이지는 ${mine ? desc(mine) : '검사하지 못했습니다'}.` : winner === 'me' ? `내 페이지가 정상 응답(HTTP ${mine.httpCode})입니다.` : `둘 다 HTTP ${mine?.httpCode ?? comp?.httpCode ?? '—'}.`,
      mine: { main: desc(mine), sub: mine?.redirects ? `리다이렉트 ${mine.redirects}회` : '', chips: cellChips(mine, 'http') },
      comp: { main: desc(comp), sub: comp?.redirects ? `리다이렉트 ${comp.redirects}회` : '', chips: cellChips(comp, 'http') },
    });
  }

  // 3) llms.txt
  {
    const ms = llmsScore(mine);
    const cs = llmsScore(comp);
    const okM = mine?.llmsTxt || null;
    const okC = comp?.llmsTxt || null;
    let winner = 'na';
    if (ms !== null && cs !== null) winner = ms === cs ? 'tie' : ms > cs ? 'me' : 'comp';
    const txt = (l) => (l ? (l.present ? `있음 (${humanBytes(l.bytes)})` : `없음${l.httpCode ? ` (HTTP ${l.httpCode})` : ''}`) : '확인 안 됨');
    rows.push({
      id: 'llms', label: 'llms.txt', winner, weight: 4,
      why: winner === 'comp' ? `경쟁사 사이트는 /llms.txt를 공개(${humanBytes(okC.bytes)})하지만 내 사이트는 ${okM ? (okM.present ? '공개 중' : '없음') : '확인하지 못했습니다'}.` : winner === 'me' ? '내 사이트가 /llms.txt를 공개하고 있습니다.' : winner === 'tie' ? `llms.txt ${txt(okM)} — 양쪽 같습니다.` : 'llms.txt는 확인할 수 없었습니다.',
      mine: { main: txt(okM), sub: okM?.url ? okM.url.replace(/^https?:\/\//, '') : '', chips: cellChips(mine, 'llms') },
      comp: { main: txt(okC), sub: okC?.url ? okC.url.replace(/^https?:\/\//, '') : '', chips: cellChips(comp, 'llms') },
    });
  }

  // 4) 구조화 데이터 (JSON-LD)
  {
    const ms = jsonLdScore(mine);
    const cs = jsonLdScore(comp);
    const winner = ms === cs ? 'tie' : ms > cs ? 'me' : 'comp';
    const txt = (c) => {
      if (!c || c.status !== 'alive') return '확인 불가';
      if (!c.hasJsonLd) return '없음';
      const types = (c.jsonLdTypes || []).slice(0, 4).join(', ');
      return `${c.jsonLdBlocks}블록${types ? ` · ${types}` : ''}`;
    };
    rows.push({
      id: 'jsonld', label: '구조화 데이터 (JSON-LD)', winner, weight: 4,
      why: winner === 'comp' ? `경쟁사 페이지는 JSON-LD(${txt(comp)})를 갖췄지만 내 페이지는 ${txt(mine)}. AI가 발행·수정일을 구조화 데이터에서 읽을 수 있는 쪽이 유리합니다.` : winner === 'me' ? `내 페이지 JSON-LD(${txt(mine)})가 경쟁사(${txt(comp)})보다 낫습니다.` : `JSON-LD ${txt(mine)} — 같습니다.`,
      mine: { main: txt(mine), sub: mine?.dateBasis ? `날짜 근거: ${mine.dateBasis}` : '', chips: cellChips(mine, 'jsonld') },
      comp: { main: txt(comp), sub: comp?.dateBasis ? `날짜 근거: ${comp.dateBasis}` : '', chips: cellChips(comp, 'jsonld') },
    });
  }

  // 5) 본문 길이
  {
    const ml = lengthScore(mine);
    const cl = lengthScore(comp);
    const both = ml >= 0 && cl >= 0;
    let winner = 'na';
    if (both) {
      const mlc = Math.min(ml, LENGTH_CAP);
      const clc = Math.min(cl, LENGTH_CAP);
      winner = cmpNum(mlc, clc);
    }
    const txt = (n) => (n < 0 ? '확인 불가' : n >= LENGTH_CAP ? `${humanBytes(Math.min(n, LENGTH_CAP))} 이상` : humanBytes(n));
    rows.push({
      id: 'length', label: '본문 길이', winner, weight: 2,
      why: winner === 'comp' ? `경쟁사 페이지(${txt(cl)})가 내 페이지(${txt(ml)})보다 깁니다.` : winner === 'me' ? `내 페이지(${txt(ml)})가 경쟁사(${txt(cl)})보다 깁니다.` : both ? `본문 길이는 ${txt(ml)} — 같거나 둘 다 측정 한도(128KB) 이상입니다.` : '본문 길이는 확인하지 못했습니다.',
      mine: { main: txt(ml), sub: ml >= LENGTH_CAP ? '응답 앞 128KB 기준' : '', chips: cellChips(mine, 'length') },
      comp: { main: txt(cl), sub: cl >= LENGTH_CAP ? '응답 앞 128KB 기준' : '', chips: cellChips(comp, 'length') },
    });
  }

  return rows;
}

export function swapVerdict(rows) {
  const meWins = rows.filter((r) => r.winner === 'me');
  const compWins = rows.filter((r) => r.winner === 'comp');
  const decided = rows.filter((r) => r.winner === 'me' || r.winner === 'comp').length;
  const ties = rows.filter((r) => r.winner === 'tie').length;
  const pending = rows.filter((r) => r.winner === 'na').length;
  const pendingKo = pending ? ` · 판정 보류 ${pending}` : '';
  let tone = 'tie';
  let line = '';
  if (compWins.length > meWins.length) {
    tone = 'comp';
    line = `경쟁사 인용이 지금 근거에서 앞섭니다 — 결정된 ${decided}개 신호 중 경쟁사 ${compWins.length} · 내 페이지 ${meWins.length}${pendingKo}. 아래 “경쟁사가 가져간 이유”부터 고치세요.`;
  } else if (meWins.length > compWins.length) {
    tone = 'me';
    line = `내 페이지가 이미 ${meWins.length}개 신호에서 앞섭니다(경쟁사 ${compWins.length}${pendingKo}). 나머지 신호를 보강하면 교체 준비가 끝납니다.`;
  } else {
    line = `신호가 팽팽합니다 — 내 페이지 ${meWins.length} · 경쟁사 ${compWins.length} · 동률 ${ties}${pendingKo}. 최신성과 구조화 데이터부터 정리하세요.`;
  }
  return { tone, line, meWins: meWins.map((r) => r.id), compWins: compWins.map((r) => r.id), ties: ties + pending, pending, totalDecided: decided };
}

// ─────────────── v17 · HTTP 응답 헤더 · <head> 날것 비교 (head diff) ───────────────

const HEADER_SIGNAL_KEYS = [
  ['content-type', 'Content-Type'],
  ['cache-control', 'Cache-Control'],
  ['last-modified', 'Last-Modified'],
  ['x-robots-tag', 'X-Robots-Tag'],
  ['content-length', 'Content-Length'],
  ['content-range', 'Content-Range'],
  ['etag', 'ETag'],
  ['content-language', 'Content-Language'],
];

export const HEAD_DIFF_STATUS_KO = {
  same: '같음',
  diff: '다름',
  onlyMine: '내 페이지에만',
  onlyComp: '경쟁사에만',
  none: '둘 다 없음',
};

function normHeadValue(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).replace(/\s+/g, ' ').trim();
  return s || null;
}

function responseHeaderOf(check, name) {
  const h = check && check.responseHeaders;
  if (!h || typeof h !== 'object') return null;
  if (h[name] !== undefined) return normHeadValue(h[name]);
  const key = Object.keys(h).find((k) => k.toLowerCase() === name);
  return key ? normHeadValue(h[key]) : null;
}

function llmsLine(check) {
  if (!check || !check.llmsTxt) return null;
  const l = check.llmsTxt;
  if (l.present) return `있음 (HTTP ${l.httpCode ?? '—'} · ${humanBytes(l.bytes)})`;
  return `없음 (HTTP ${l.httpCode ?? '—'})`;
}

function jsonLdLine(check) {
  if (!check || check.status !== 'alive') return null;
  const n = Number(check.jsonLdBlocks || 0);
  const types = (check.jsonLdTypes || []).slice(0, 4).join(', ');
  return `${n}블록${types ? ` · ${types}` : ''}`;
}

function dateBasisLine(check) {
  if (!check || !check.dateBasis) return null;
  const n = Array.isArray(check.dateSources) ? check.dateSources.length : null;
  return `${check.dateBasis}${n === 1 ? ' (유일 후보)' : n > 1 ? ` (후보 ${n}개)` : ''}`;
}

/**
 * v17 — head diff: compares only fields the Worker actually returned (allowlisted response
 * headers + parsed <head> tags). Nothing is invented; a missing field shows as “—”.
 * @returns {Array<{key,label,mine,comp,status,kind}>} status: same|diff|onlyMine|onlyComp|none
 */
export function buildHeadDiff(mine, comp) {
  const rows = [];
  const add = (key, label, m, c, kind) => {
    const mv = normHeadValue(m);
    const cv = normHeadValue(c);
    let status = 'same';
    if (mv === null && cv === null) status = 'none';
    else if (mv !== null && cv === null) status = 'onlyMine';
    else if (mv === null && cv !== null) status = 'onlyComp';
    else if (mv !== cv) status = 'diff';
    rows.push({ key, label, mine: mv, comp: cv, status, kind });
  };
  add('http', 'HTTP 상태', mine ? `HTTP ${mine.httpCode ?? '—'} · ${mine.status}` : null, comp ? `HTTP ${comp.httpCode ?? '—'} · ${comp.status}` : null, 'status');
  for (const [h, label] of HEADER_SIGNAL_KEYS) {
    add(`header:${h}`, label, responseHeaderOf(mine, h), responseHeaderOf(comp, h), 'header');
  }
  add('head:canonical', '<link rel="canonical">', mine?.canonical, comp?.canonical, 'head');
  add('head:robots', '<meta name="robots">', mine?.robots, comp?.robots, 'head');
  add('head:title', '<title>', mine?.pageTitle, comp?.pageTitle, 'head');
  add('head:description', '<meta name="description">', mine?.metaDescription, comp?.metaDescription, 'head');
  add('date:jsonld-modified', 'JSON-LD dateModified', mine?.jsonLdDates?.modified, comp?.jsonLdDates?.modified, 'date');
  add('date:meta-modified', '<meta> article:modified_time', mine?.metaDates?.modified, comp?.metaDates?.modified, 'date');
  add('date:jsonld-published', 'JSON-LD datePublished', mine?.jsonLdDates?.published, comp?.jsonLdDates?.published, 'date');
  add('date:meta-published', '<meta> article:published_time', mine?.metaDates?.published, comp?.metaDates?.published, 'date');
  add('date:basis', '채택된 날짜 근거', dateBasisLine(mine), dateBasisLine(comp), 'date');
  add('head:jsonld', 'JSON-LD 블록', jsonLdLine(mine), jsonLdLine(comp), 'head');
  add('llms', 'llms.txt', llmsLine(mine), llmsLine(comp), 'head');
  return rows;
}

/** Raw, copy-pasteable text of one check's allowlisted response headers + <head> signals. */
export function headRawDump(check, url) {
  if (!check) return '— 검사 결과 없음';
  const lines = [];
  lines.push(`# ${url || check.url || ''}`);
  lines.push(`HTTP ${check.httpCode ?? '—'} · ${check.status || '—'} · 리다이렉트 ${check.redirects ?? 0}회 · 측정 ${check.checkedAt || '—'}`);
  const h = check.responseHeaders && typeof check.responseHeaders === 'object' ? check.responseHeaders : null;
  if (h && Object.keys(h).length) {
    lines.push('--- response headers (허용 목록) ---');
    for (const [k, v] of Object.entries(h)) lines.push(`${k}: ${v}`);
  } else {
    lines.push('--- response headers: 없음 (응답 없음 또는 허용 목록 외) ---');
  }
  lines.push('--- <head> ---');
  lines.push(`canonical: ${check.canonical ?? '—'}`);
  lines.push(`robots: ${check.robots ?? '—'}`);
  lines.push(`title: ${check.pageTitle ?? '—'}`);
  lines.push(`description: ${check.metaDescription ?? '—'}`);
  lines.push(`JSON-LD: ${check.jsonLdBlocks ?? 0}블록${check.jsonLdTypes?.length ? ` · ${check.jsonLdTypes.join(', ')}` : ''}`);
  lines.push(`JSON-LD dateModified: ${check.jsonLdDates?.modified ?? '—'}`);
  lines.push(`JSON-LD datePublished: ${check.jsonLdDates?.published ?? '—'}`);
  lines.push(`meta article:modified_time: ${check.metaDates?.modified ?? '—'}`);
  lines.push(`meta article:published_time: ${check.metaDates?.published ?? '—'}`);
  lines.push(`dateBasis: ${check.dateBasis ?? '—'} (후보: ${(check.dateSources || []).join(' · ') || '없음'})`);
  lines.push(`llms.txt: ${check.llmsTxt ? (check.llmsTxt.present ? `있음 (HTTP ${check.llmsTxt.httpCode ?? '—'} · ${humanBytes(check.llmsTxt.bytes)})` : `없음 (HTTP ${check.llmsTxt.httpCode ?? '—'})`) : '확인 안 함'}`);
  return lines.join('\n');
}

function escAttr(s) {
  return String(s || '').replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function clean(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}
// Dates in the patch kit are KST (Asia/Seoul) calendar dates, like the weekly measurement.
function kstParts(ms) {
  const d = new Date(ms + 9 * 3600 * 1000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1, d: d.getUTCDate() };
}
function koDate(ms) {
  if (!Number.isFinite(ms)) return '';
  const p = kstParts(ms);
  return `${p.y}년 ${p.m}월 ${p.d}일`;
}
function kstIso(ms) {
  const p = kstParts(ms);
  return `${p.y}-${String(p.m).padStart(2, '0')}-${String(p.d).padStart(2, '0')}`;
}

/**
 * Build the one-click patch kit. Every value either comes from the measured check
 * (title / description / dates / URL) or is explicitly marked as a placeholder to fill in.
 */
export function buildPatchKit({ question, questionSlug, myUrl, brandName, mine, comp, competitorUrl, nowMs, weekStart }) {
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  const todayIso = kstIso(now);
  const todayKo = koDate(now);
  const brand = clean(brandName) || hostOf(myUrl) || '내 브랜드';
  let origin = '';
  try {
    origin = new URL(myUrl).origin;
  } catch {
    origin = myUrl;
  }
  const q = clean(question).replace(/[?？]+$/, '');
  const questionUrl = `https://www.genrank.com/ko-kr/q/${questionSlug}`;
  const myTitle = clean(mine?.h1 || mine?.pageTitle);
  const myDesc = clean(mine?.metaDescription);
  const headline = myTitle || `${q} — ${brand} ${todayKo} 기준 정리`;
  const description = myDesc || `${q}에 대한 ${brand}의 기준과 답을 ${todayKo} 기준으로 정리했습니다. [핵심 결론 1문장 + 근거 수치 1개]`;
  const publishedDate = mine?.publishedAt ? String(mine.publishedAt).slice(0, 10) : todayIso;
  const dateModifiedIso = `${todayIso}T09:00:00+09:00`;
  const datePublishedIso = `${publishedDate}T09:00:00+09:00`;

  const llmsTxt = [
    `# ${brand}`,
    `> ${brand}의 AI 인용용 핵심 문서 목록 (최종 갱신 ${todayIso})`,
    '',
    '## 핵심 문서',
    `- [${headline}](${myUrl}): ${description}`,
  ].join('\n');

  const jsonLdObject = {
    '@context': 'https://schema.org',
    '@type': 'Article',
    headline,
    description,
    inLanguage: 'ko',
    datePublished: datePublishedIso,
    dateModified: dateModifiedIso,
    author: { '@type': 'Organization', name: brand, url: origin },
    publisher: { '@type': 'Organization', name: brand, url: origin },
    mainEntityOfPage: { '@type': 'WebPage', '@id': myUrl },
    about: { '@type': 'Question', name: question, url: questionUrl },
  };
  const jsonLd = `<script type="application/ld+json">\n${JSON.stringify(jsonLdObject, null, 2)}\n</script>`;

  const metaTags = [
    `<link rel="canonical" href="${escAttr(myUrl)}" />`,
    `<meta name="description" content="${escAttr(description)}" />`,
    `<meta property="og:title" content="${escAttr(headline)}" />`,
    `<meta property="og:description" content="${escAttr(description)}" />`,
    `<meta property="article:published_time" content="${datePublishedIso}" />`,
    `<meta property="article:modified_time" content="${dateModifiedIso}" />`,
  ].join('\n');

  const leadParagraph = [
    `${question}`,
    '',
    `${brand}에서 ${todayKo} 기준으로 정리했습니다. ${myTitle ? `이 문서는 “${myTitle}”입니다.` : ''}${myDesc ? ` ${myDesc}` : ''} [핵심 결론 1문장: 질문에 대한 직접 답과 근거 수치 1개를 여기에 넣으세요.]`,
    '',
    `마지막 수정: ${todayKo} · 출처: ${myUrl}`,
  ].join('\n');

  const rows = compareSignals(mine, comp);
  const verdict = swapVerdict(rows);
  const winnerKo = { me: '내 페이지', comp: '경쟁사', tie: '동률', na: '확인 불가' };
  const table = [
    '| 신호 | 내 페이지 | 경쟁사 | 우세 |',
    '|---|---|---|---|',
    ...rows.map((r) => `| ${r.label} | ${r.mine.main}${r.mine.sub ? ` (${r.mine.sub})` : ''} | ${r.comp.main}${r.comp.sub ? ` (${r.comp.sub})` : ''} | ${winnerKo[r.winner]} |`),
  ].join('\n');

  const markdown = [
    `# 인용 교체 패치 키트 — ${question}`,
    '',
    `- 질문: “${question}” · GenRank.com 원문 ${questionUrl} · 측정 주 ${weekStart || ''}`,
    `- 내 페이지: ${myUrl}${brand ? ` (${brand})` : ''}`,
    `- 경쟁 인용: ${competitorUrl || '—'}${comp ? ` · HTTP ${comp.httpCode ?? '—'} · ${ageText(comp)}` : ''}`,
    `- 비교 시각: ${new Date(now).toISOString()} (GeoScope Worker /api/check-url?llms=1 실측)`,
    '',
    '## 실측 비교',
    table,
    '',
    '## 경쟁사가 가져간 이유',
    ...(rows.filter((r) => r.winner === 'comp').map((r) => `- **${r.label}** — ${r.why}`).length
      ? rows.filter((r) => r.winner === 'comp').map((r) => `- **${r.label}** — ${r.why}`)
      : ['- 경쟁사가 앞선 신호가 없습니다.']),
    '',
    '## 내 페이지가 이기는 신호',
    ...(rows.filter((r) => r.winner === 'me').map((r) => `- **${r.label}** — ${r.why}`).length
      ? rows.filter((r) => r.winner === 'me').map((r) => `- **${r.label}** — ${r.why}`)
      : ['- 아직 없습니다.']),
    '',
    '## 1. llms.txt 항목 (`' + origin + '/llms.txt` 에 추가)',
    '```text',
    llmsTxt,
    '```',
    '',
    '## 2. JSON-LD (`<head>` 또는 본문 끝에 붙여넣기)',
    '```html',
    jsonLd,
    '```',
    '',
    '## 3. <meta> 태그',
    '```html',
    metaTags,
    '```',
    '',
    '## 4. 수정 리드 문단 (본문 첫 2~3문장)',
    '```text',
    leadParagraph,
    '```',
    '',
    '## 발행 후',
    '- [ ] 배포한 뒤 GeoScope 교체 랩에서 내 URL을 다시 검사해 5개 신호가 바뀌었는지 확인',
    '- [ ] 워치리스트에 이 질문을 추가하고 다음 주 스냅샷에서 인용 변화(신규·사라짐)를 확인',
    `- [ ] GenRank.com 질문 원문(${questionUrl})에서 다음 주 측정 주를 확인`,
  ].join('\n');

  const json = {
    generatedAt: new Date(now).toISOString(),
    question,
    questionSlug,
    questionUrl,
    weekStart: weekStart || null,
    myUrl,
    brand,
    competitorUrl: competitorUrl || null,
    comparison: rows.map((r) => ({ signal: r.id, label: r.label, mine: r.mine, comp: r.comp, winner: r.winner })),
    verdict,
    patch: { llmsTxt, jsonLd: jsonLdObject, metaTags, leadParagraph },
  };

  return { llmsTxt, jsonLd, jsonLdObject, metaTags, leadParagraph, markdown, json, rows, verdict, headline, description, todayIso };
}

/** Compact text for the clipboard “전체 패치 복사”. */
export function patchKitClipboard(kit) {
  return kit.markdown;
}

export function brandFromUrl(url) {
  let u = String(url || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function normalizeMyUrl(raw) {
  let u = String(raw || '').trim();
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = `https://${u}`;
  try {
    const p = new URL(u);
    if (!p.hostname.includes('.')) return '';
    return p.toString();
  } catch {
    return '';
  }
}
