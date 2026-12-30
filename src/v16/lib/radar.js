// GeoScope v15 — 「빈자리 레이더 (Dead Citation Rescue)」 pure logic.
//
// The idea: a dead link (404/410 or HTTP 5xx) or an 18-month-old page that an AI still cites
// is not merely a "broken link" — it is an EMPTY CITATION SLOT that a new, dated, well-evidenced
// article can take. This module turns the measured citation records into:
//   1) a per-question  빈자리 (gap) tally + competing domains + lifespan curve,
//   2) a rescue difficulty label and ranking,
//   3) a one-click 「탈환 브리프」 text (title / key evidence / date signals),
//   4) a per-URL retake verdict for the URL checker (유지됨 / 위험 / 탈환 당할 위험 / 빈자리).
//
// Everything here is pure (no DOM, no fetch) so the same code runs in the build script,
// the prerenderer and the browser, and is unit-tested in scripts/test_v15_radar.mjs.

import { fmtDate, fmtDateTime, fmtNum, hostOf, pct, displayText, statusLabel, freshnessLabel, ageLong } from './format.js';

export const GENRANK_QUESTION_BASE = 'https://www.genrank.com/ko-kr/q/';

/** A "gap" is a confirmed empty / expiring citation slot. Unverified URLs (blocked, timeout, challenge, invalid) are NOT gaps. */
export function gapKindOf(record) {
  if (!record) return null;
  if (record.status === 'dead') return 'dead';
  if (record.status === 'error' && Number(record.httpCode) >= 500) return 'error5xx';
  if (record.status === 'alive' && record.freshness === 'old') return 'old';
  return null;
}

export const GAP_KIND_LABEL = {
  dead: '죽은 링크',
  error5xx: 'HTTP 5xx 오류',
  old: '18개월+ 옛 글',
};

function modelsForUrl(question, url) {
  const out = [];
  for (const m of question?.models || []) {
    if ((m.urls || []).includes(url) && m.modelName && !out.includes(m.modelName)) out.push(m.modelName);
  }
  return out;
}

function modelNames(question) {
  const out = [];
  for (const m of question?.models || []) {
    if (m.modelName && !out.includes(m.modelName)) out.push(m.modelName);
  }
  return out;
}

export function medianOf(nums) {
  const arr = nums.filter((n) => typeof n === 'number' && Number.isFinite(n)).sort((a, b) => a - b);
  if (arr.length === 0) return null;
  const mid = Math.floor(arr.length / 2);
  return arr.length % 2 ? arr[mid] : Math.round(((arr[mid - 1] + arr[mid]) / 2) * 10) / 10;
}

/** Age curve of the alive citations: 0–6m, 6–12m, 12–18m, 18m+, 날짜 미상. */
export function buildAgeBuckets(records) {
  const b = { m0_6: 0, m6_12: 0, m12_18: 0, m18plus: 0, unknown: 0 };
  for (const r of records || []) {
    if (!r || r.status !== 'alive') continue;
    if (r.freshness === 'fresh') b.m0_6 += 1;
    else if (r.freshness === 'caution') (Number(r.ageMonths) < 12 ? (b.m6_12 += 1) : (b.m12_18 += 1));
    else if (r.freshness === 'old') b.m18plus += 1;
    else b.unknown += 1;
  }
  return b;
}

/** Rescue difficulty — transparent rule, printed in the UI and README. */
export function rescueDifficulty({ gap, gapPct, dead = 0, err5xx = 0 }) {
  if (!gap) return { key: 'none', label: '빈자리 없음', note: '확인된 빈자리가 없습니다.' };
  if (gap >= 3 || gapPct >= 0.25) return { key: 'easy', label: '쉬움', note: '빈자리 3자리 이상 또는 인용의 25% 이상.' };
  if (gap >= 2 || gapPct >= 0.1 || dead + err5xx >= 1) return { key: 'medium', label: '보통', note: '빈자리 2자리 이상 또는 10% 이상, 또는 죽은 링크·HTTP 5xx 있음.' };
  return { key: 'hard', label: '어려움', note: '빈자리 1자리(18개월+ 옛 글)뿐이고 10% 미만.' };
}

/**
 * Build the radar entry for ONE question from its measured snapshot.
 * @param question  { slug, text, urls: string[], models: [{ modelId, modelName, urls }] }
 * @param detail    category detail { key, name_ko, group, week_start, checkedAt, records: { [url]: record } }
 */
export function questionRadar(question, detail) {
  const records = detail?.records || {};
  const urls = Array.isArray(question?.urls) ? question.urls : [];
  const recs = urls.map((u) => records[u]).filter(Boolean);
  const measured = recs.filter((r) => r.status !== 'excluded');
  const alive = measured.filter((r) => r.status === 'alive');
  const dead = measured.filter((r) => r.status === 'dead').length;
  const err5xx = measured.filter((r) => r.status === 'error' && Number(r.httpCode) >= 500).length;
  const errorOther = measured.filter((r) => r.status === 'error' && !(Number(r.httpCode) >= 500)).length;
  const old = alive.filter((r) => r.freshness === 'old').length;
  const caution = alive.filter((r) => r.freshness === 'caution').length;
  const fresh = alive.filter((r) => r.freshness === 'fresh').length;
  const unknown = alive.filter((r) => r.freshness === 'unknown').length;
  const down = measured.filter((r) => ['blocked', 'challenge', 'timeout', 'invalid'].includes(r.status)).length;
  const gap = dead + err5xx + old;
  const gapPct = measured.length ? gap / measured.length : 0;

  const domCount = new Map();
  for (const r of measured) {
    const d = hostOf(r.finalUrl || r.url);
    if (!d) continue;
    domCount.set(d, (domCount.get(d) || 0) + 1);
  }
  const topDomains = [...domCount.entries()]
    .map(([domain, count]) => ({ domain, count }))
    .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain))
    .slice(0, 5);

  const kindWeight = { dead: 3, error5xx: 2, old: 1 };
  const gapItems = measured
    .filter((r) => gapKindOf(r))
    .map((r) => {
      const kind = gapKindOf(r);
      return {
        url: r.url,
        domain: hostOf(r.finalUrl || r.url),
        kind,
        kindLabel: GAP_KIND_LABEL[kind],
        status: r.status,
        httpCode: r.httpCode ?? null,
        freshness: r.freshness || 'unknown',
        effectiveDate: r.effectiveDate || null,
        ageMonths: r.ageMonths ?? null,
        pageTitle: r.pageTitle || null,
        models: modelsForUrl(question, r.url),
      };
    })
    .sort((a, b) => kindWeight[b.kind] - kindWeight[a.kind] || (b.ageMonths || 0) - (a.ageMonths || 0) || String(a.url).localeCompare(String(b.url)))
    .slice(0, 12);

  const freshExamples = alive
    .filter((r) => r.freshness === 'fresh')
    .sort((a, b) => (a.ageMonths ?? 999) - (b.ageMonths ?? 999) || String(a.url).localeCompare(String(b.url)))
    .slice(0, 2)
    .map((r) => ({
      url: r.url,
      domain: hostOf(r.finalUrl || r.url),
      pageTitle: r.pageTitle || null,
      effectiveDate: r.effectiveDate || null,
      ageMonths: r.ageMonths ?? null,
      models: modelsForUrl(question, r.url),
    }));

  const models = modelNames(question);
  const gapModels = [];
  for (const g of gapItems) for (const m of g.models || []) if (!gapModels.includes(m)) gapModels.push(m);

  const datedAlive = alive.filter((r) => r.ageMonths !== null && r.ageMonths !== undefined);
  const medianAgeMonths = medianOf(datedAlive.map((r) => Number(r.ageMonths)));
  const expiringSoon = alive.filter((r) => r.ageMonths !== null && r.ageMonths !== undefined && r.ageMonths >= 12 && r.ageMonths < 18).length;
  const ageBuckets = buildAgeBuckets(measured);

  const base = {
    slug: question?.slug || '',
    text: displayText(question?.text || ''),
    categoryKey: detail?.key || '',
    categoryName: detail?.name_ko || '',
    group: detail?.group || '',
    week: detail?.week_start || '',
    checkedAt: detail?.checkedAt || '',
    measured: measured.length,
    alive: alive.length,
    dead,
    err5xx,
    errorOther,
    old,
    caution,
    fresh,
    unknown,
    down,
    gap,
    gapPct: Math.round(gapPct * 1000) / 1000,
    gapPctText: pct(gap, measured.length),
    domains: domCount.size,
    topDomains,
    models,
    gapModels,
    aiCount: models.length,
    dated: datedAlive.length,
    medianAgeMonths,
    expiringSoon,
    ageBuckets,
    gapItems,
    freshExamples,
  };
  base.difficulty = rescueDifficulty(base);
  return base;
}

/** Rank questions by gap count (then dead links, then gap share, then fewer competing domains). */
export function rankQuestions(entries) {
  return [...(entries || [])].sort(
    (a, b) => b.gap - a.gap || b.dead - a.dead || b.gapPct - a.gapPct || a.domains - b.domains || String(a.slug).localeCompare(String(b.slug)),
  );
}

/**
 * Per-URL retake verdict for the URL checker result:
 *   keep   유지됨        — alive, fresh (≤6 months)
 *   risk   위험          — caution / unknown date / blocked / timeout / non-5xx error
 *   target 탈환 당할 위험 — alive but 18 months+ old (AI still cites it, a fresher page can replace it)
 *   vacant 빈자리        — dead (404/410) or HTTP 5xx: the slot is already empty
 */
export function retakeVerdict(record) {
  if (!record || record.status === 'excluded') return null;
  if (record.status === 'dead') {
    return {
      key: 'vacant',
      label: '빈자리',
      tone: 'bad',
      line: `이미 죽은 링크(HTTP ${record.httpCode ?? 404})입니다. AI가 이 자리를 다른 글로 바꿀 여지가 가장 큰 빈자리입니다.`,
    };
  }
  if (record.status === 'error' && Number(record.httpCode) >= 500) {
    return {
      key: 'vacant',
      label: '빈자리',
      tone: 'bad',
      line: `HTTP ${record.httpCode} 오류로 열리지 않는 인용입니다. 같은 질문을 다루는 새 글이 이 자리를 채울 수 있습니다.`,
    };
  }
  if (record.status === 'alive' && record.freshness === 'old') {
    return {
      key: 'target',
      label: '탈환 당할 위험',
      tone: 'bad',
      line: `${ageLong(record.ageMonths) || '18개월'} 넘은 옛 글을 AI가 아직 인용 중입니다. 더 최신 글이 같은 질문의 인용 자리를 뺏기 쉽습니다.`,
    };
  }
  if (record.status === 'alive' && record.freshness === 'caution') {
    return {
      key: 'risk',
      label: '위험',
      tone: 'warn',
      line: '6~18개월 된 글입니다. 수치가 낡아 가는 중이라 새 글이 앞지를 수 있습니다.',
    };
  }
  if (record.status === 'alive' && record.freshness === 'fresh') {
    return {
      key: 'keep',
      label: '유지됨',
      tone: 'ok',
      line: '6개월 이내 최신 글입니다. 지금은 인용 자리가 안전합니다.',
    };
  }
  if (record.status === 'alive') {
    return {
      key: 'risk',
      label: '위험',
      tone: 'warn',
      line: '살아 있지만 발행일 근거가 없어 AI가 최신성을 확인하지 못합니다. 날짜를 표기하면 자리를 지킬 수 있습니다.',
    };
  }
  return {
    key: 'risk',
    label: '위험',
    tone: 'warn',
    line: '이 검진 환경에서 확인하지 못한 인용입니다. 독자가 열지 못하면 다른 출처로 바뀔 수 있습니다.',
  };
}

function questionExampleTitle(question) {
  const t = displayText(question || '');
  return t.length > 36 ? `${t.slice(0, 36).trim()}…` : t;
}

/**
 * One-click 「탈환 브리프」 — what title, what evidence, which publish-date signals to use
 * so the AI switches its citation to the reader's new page. Built only from measured fields.
 */
export function rescueBrief(r) {
  if (!r) return '';
  const lines = [];
  lines.push('[인용 유통기한 · 탈환 브리프]');
  lines.push(`질문: “${r.text}”`);
  lines.push(`카테고리: ${r.categoryName} · GenRank.com 질문 원문: ${GENRANK_QUESTION_BASE}${r.slug}`);
  lines.push(`측정 주 ${r.week} · GeoScope 실측 ${fmtDateTime(r.checkedAt)} KST · GenRank.com API v2`);
  lines.push('');

  lines.push(`■ 지금 비어 있는 인용 자리: ${fmtNum(r.gap)}곳 / 실제 검진 ${fmtNum(r.measured)}개 URL (${r.gapPctText})`);
  lines.push(`죽은 링크(HTTP 404·410) ${fmtNum(r.dead)} · HTTP 5xx 오류 ${fmtNum(r.err5xx)} · 18개월 넘은 옛 글 ${fmtNum(r.old)}`);
  lines.push(`경쟁 도메인 ${fmtNum(r.domains)}개 · 탈환 난이도 ${r.difficulty?.label || '—'} · 이 질문에 인용 중인 AI ${fmtNum(r.models.length)}곳`);
  if (r.medianAgeMonths !== null && r.medianAgeMonths !== undefined) {
    lines.push(`인용 나이 중앙값 ${r.medianAgeMonths}개월 · 6개월 안에 만료 구간(18개월+)에 들어가는 인용 ${fmtNum(r.expiringSoon)}건`);
  }
  lines.push('');

  if (r.gapItems && r.gapItems.length > 0) {
    lines.push('■ AI가 아직 근거로 대는, 뺏을 자리');
    for (const g of r.gapItems.slice(0, 6)) {
      const when = g.effectiveDate ? ` · ${fmtDate(g.effectiveDate)} · ${ageLong(g.ageMonths)} 전` : '';
      const code = g.httpCode ? ` · HTTP ${g.httpCode}` : '';
      lines.push(`- [${g.kindLabel}${code}${when}] ${g.url}`);
      const title = displayText(g.pageTitle) || g.domain;
      lines.push(`  ${title} · 인용 AI: ${g.models && g.models.length ? g.models.join(', ') : '기록 없음'}`);
    }
    if (r.gapItems.length > 6) lines.push(`- 외 ${r.gapItems.length - 6}건 (빈자리 레이더에서 전체 확인)`);
    lines.push('');
  }

  if (r.freshExamples && r.freshExamples.length > 0) {
    lines.push('■ 이미 AI가 채택한 최신 인용 (이런 글을 이겨야 합니다)');
    for (const f of r.freshExamples) {
      const date = f.effectiveDate ? fmtDate(f.effectiveDate) : '날짜 미상';
      lines.push(`- ${displayText(f.pageTitle) || f.domain} — ${f.domain} · ${date}${f.models && f.models.length ? ` · 인용 AI: ${f.models.join(', ')}` : ''}`);
    }
    lines.push('');
  }

  const ym = r.checkedAt ? new Date(Date.parse(r.checkedAt) + 9 * 3600 * 1000) : null;
  const ymText = ym && !Number.isNaN(ym.getTime()) ? `${ym.getUTCFullYear()}년 ${ym.getUTCMonth() + 1}월` : '';
  const slugPath = (r.slug || '').slice(0, 24);
  const top3 = (r.topDomains || []).slice(0, 3).map((d) => d.domain).join(', ');

  lines.push('■ 탈환 브리프');
  lines.push(`1) 제목: 질문 문장 “${r.text}”을 제목 앞쪽에 그대로 두고 기준 시점을 붙이세요. 예: ${questionExampleTitle(r.text)} — ${ymText || '올해'} 기준`);
  lines.push(`2) 핵심 근거: 질문이 직접 묻는 항목에 첫 문단에서 표·수치로 바로 답하세요. 지금 AI가 인용 중인 상위 도메인(${top3 || '—'})의 내용을 최신 수치로 갱신해 비교표로 정리하면 교체 근거가 분명해집니다.`);
  lines.push(`3) 발행일 신호: HTML에 JSON-LD datePublished·dateModified(YYYY-MM-DD)와 meta article:published_time·article:modified_time을 실제 날짜로 넣으세요. GeoScope는 이 필드를 먼저 읽어 6개월 이내를 '최신'으로 판정합니다. 주소에 /${ym ? `${ym.getUTCFullYear()}/${String(ym.getUTCMonth() + 1).padStart(2, '0')}/` : 'YYYY/MM/'}${slugPath || 'slug'}/ 같은 날짜 경로를 넣으면 날짜 근거가 하나 더 잡힙니다.`);
  lines.push('4) 뺏은 뒤: 이 주소를 https://geoscope-21z.pages.dev/#swap 교체 랩에서 검사해 ‘최신’ 판정을 확인하고, 워치리스트에 담아 매주 스냅샷으로 인용 변화를 비교하세요.');
  lines.push('');
  lines.push(`출처: GenRank.com API v2 측정 주 ${r.week} · GeoScope 실제 HTTP GET ${fmtNum(r.measured)}건`);
  return lines.join('\n');
}

/** Compact home payload from the full opportunities file. */
export function slimRadar(opp, topQuestions = 6, topCategories = 8) {
  if (!opp) return null;
  return {
    generatedAt: opp.generatedAt,
    week_start: opp.week_start,
    checkedAt: opp.checkedAt,
    totals: opp.totals,
    categoryRank: (opp.categoryRank || []).slice(0, topCategories),
    questions: (opp.questions || []).slice(0, topQuestions),
  };
}

/** For the URL checker: which gap questions cite this host (from opportunities.domainIndex)? */
export function competitionForHost(domainIndex, host) {
  if (!domainIndex || !host) return [];
  const clean = String(host).replace(/^www\./, '');
  const hit = domainIndex[clean] || domainIndex[String(host)];
  return Array.isArray(hit) ? hit : [];
}

/** Human label for gap kind used in lists. */
export function gapLine(g) {
  if (!g) return '';
  const bits = [g.kindLabel];
  if (g.httpCode) bits.push(`HTTP ${g.httpCode}`);
  if (g.effectiveDate) bits.push(fmtDate(g.effectiveDate));
  if (g.ageMonths !== null && g.ageMonths !== undefined && g.kind === 'old') bits.push(`${ageLong(g.ageMonths)} 전`);
  return bits.join(' · ');
}

export { statusLabel, freshnessLabel };
