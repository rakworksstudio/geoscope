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

function freshnessScore(check) {
  if (!check || check.status !== 'alive') return -1;
  if (check.freshness === 'fresh') return 4;
  if (check.freshness === 'caution') return 3;
  if (check.freshness === 'old') return 1;
  return 0; // unknown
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

  // 1) 최신성
  {
    const ms = freshnessScore(mine);
    const cs = freshnessScore(comp);
    const both = mine?.status === 'alive' && comp?.status === 'alive';
    let winner = 'na';
    if (both) winner = ms === cs ? 'tie' : ms > cs ? 'me' : 'comp';
    else if (mine?.status === 'alive' && comp?.status !== 'alive') winner = 'me';
    else if (mine?.status !== 'alive' && comp?.status === 'alive') winner = 'comp';
    else winner = 'tie';
    const why = winner === 'comp'
      ? `경쟁사 페이지는 ${FRESH_KO[comp.freshness] || '날짜 미상'} · ${ageText(comp)}. 내 페이지는 ${mine?.status === 'alive' ? (FRESH_KO[mine.freshness] || '날짜 미상') + ' · ' + ageText(mine) : '응답 없음'}.`
      : winner === 'me'
        ? `내 페이지가 더 최신입니다 — 내 쪽 ${ageText(mine)}, 경쟁사 ${ageText(comp)}.`
        : `최신성은 비겼습니다 — ${ageText(mine)} 대 ${ageText(comp)}.`;
    rows.push({
      id: 'freshness', label: '최신성', winner, why, weight: 5,
      mine: { main: mine?.status === 'alive' ? (FRESH_KO[mine.freshness] || '날짜 미상') : '응답 없음', sub: ageText(mine) },
      comp: { main: comp?.status === 'alive' ? (FRESH_KO[comp.freshness] || '날짜 미상') : '응답 없음', sub: ageText(comp) },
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
      mine: { main: desc(mine), sub: mine?.redirects ? `리다이렉트 ${mine.redirects}회` : '' },
      comp: { main: desc(comp), sub: comp?.redirects ? `리다이렉트 ${comp.redirects}회` : '' },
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
      mine: { main: txt(okM), sub: okM?.url ? okM.url.replace(/^https?:\/\//, '') : '' },
      comp: { main: txt(okC), sub: okC?.url ? okC.url.replace(/^https?:\/\//, '') : '' },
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
      mine: { main: txt(mine), sub: mine?.dateBasis ? `날짜 근거: ${mine.dateBasis}` : '' },
      comp: { main: txt(comp), sub: comp?.dateBasis ? `날짜 근거: ${comp.dateBasis}` : '' },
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
      mine: { main: txt(ml), sub: ml >= LENGTH_CAP ? '응답 앞 128KB 기준' : '' },
      comp: { main: txt(cl), sub: cl >= LENGTH_CAP ? '응답 앞 128KB 기준' : '' },
    });
  }

  return rows;
}

export function swapVerdict(rows) {
  const meWins = rows.filter((r) => r.winner === 'me');
  const compWins = rows.filter((r) => r.winner === 'comp');
  const decided = rows.filter((r) => r.winner === 'me' || r.winner === 'comp').length;
  const ties = rows.filter((r) => r.winner === 'tie').length;
  let tone = 'tie';
  let line = '';
  if (compWins.length > meWins.length) {
    tone = 'comp';
    line = `경쟁사 인용이 지금 근거에서 앞섭니다 — 결정된 ${decided}개 신호 중 경쟁사 ${compWins.length} · 내 페이지 ${meWins.length}. 아래 “경쟁사가 가져간 이유”부터 고치세요.`;
  } else if (meWins.length > compWins.length) {
    tone = 'me';
    line = `내 페이지가 이미 ${meWins.length}개 신호에서 앞섭니다(경쟁사 ${compWins.length}). 나머지 신호를 보강하면 교체 준비가 끝납니다.`;
  } else {
    line = `신호가 팽팽합니다 — 내 페이지 ${meWins.length} · 경쟁사 ${compWins.length} · 동률 ${ties}. 최신성과 구조화 데이터부터 정리하세요.`;
  }
  return { tone, line, meWins: meWins.map((r) => r.id), compWins: compWins.map((r) => r.id), ties: ties + rows.filter((r) => r.winner === 'na').length, totalDecided: decided };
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
