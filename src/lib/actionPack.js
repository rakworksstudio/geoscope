// 실전 액션팩 — 분석 결과를 "공략 매체용 비교 콘텐츠 초안(Markdown)"과
// "임원·팀장 보고용 원페이지 리포트" 2가지 실행물로 바로 만듭니다.
//
// 모든 수치(순위·점수·언급률·인용 도메인·대표 인용 URL 제목)는 GenRank.com API v2
// 원문 스냅샷에서만 가져오고, 제목 후보·체크리스트·비교 문구는 그 수치로 GeoScope가
// 자동 구성한 참고 초안입니다. (가짜 데이터 없음)

import { fmtPct, fmtInt, fmtScore } from './format.js';
import { typeLabel } from './metrics.js';

export const ACTIONPACK_DISCLAIMER =
  '이 초안은 GenRank.com의 실제 인용 데이터를 바탕으로 GeoScope가 자동 구성한 참고 초안입니다. 순위·점수·언급·인용 수치는 GenRank.com API v2 원문이고, 제목 후보·체크리스트·비교 문구는 그 수치로 GeoScope가 계산한 값입니다. GenRank.com의 공식 의견이 아니며, 발행 전 문장과 수치를 직접 검토해 주세요.';

function signedPp(gap) {
  if (gap === null || gap === undefined || Number.isNaN(gap)) return '—';
  const v = gap * 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%p`;
}

function totalRateOf(row) {
  if (!row) return null;
  const t = row.total || {};
  if (!t.trials) return null;
  return { rate: (t.mentions || 0) / t.trials, mentions: t.mentions || 0, trials: t.trials };
}

function titleStats(urls) {
  const top = (urls || []).filter((u) => u.title).slice(0, 10);
  if (!top.length) return null;
  const lens = top.map((u) => u.title.length);
  const avgLen = Math.round(lens.reduce((a, b) => a + b, 0) / lens.length);
  const withNumber = top.filter((u) => /\d/.test(u.title)).length;
  const withBracket = top.filter((u) => /[()\[\]（）【】]/.test(u.title)).length;
  const withCompare = top.filter((u) => /(vs|비교|순위|추천|best|top|\|)/i.test(u.title)).length;
  return { scanned: top.length, avgLen, withNumber, withBracket, withCompare, top };
}

/**
 * @param {object} args
 * @param {object} args.snap  category snapshot (ko)
 * @param {object} args.matrix result of matrixAnalytics(snap)
 * @param {object} args.citations result of citationsAnalytics(snap, sources)
 * @param {object|null} [args.brand] findBrand() result (brand tab only)
 * @param {object|null} [args.insights] brandInsights() result (brand tab only)
 */
export function buildActionPack({ snap, matrix, citations, brand = null, insights = null }) {
  if (!snap || !matrix || !citations) return null;
  const brandMode = Boolean(brand && insights && insights.row);
  const myRow = brandMode ? insights.row : matrix.rows[0];
  if (!myRow) return null;
  const rivalRow = brandMode ? insights.benchmarkRow : matrix.rows[1] || null;
  const rivalKind = brandMode ? insights.benchmarkKind : 'runnerup';
  const myName = brandMode ? brand.name : myRow.name;
  const rivalName = brandMode ? insights.benchmarkName : rivalRow?.name || null;
  const myRank = brandMode ? brand.rank ?? myRow.rank : myRow.rank ?? 1;
  const n = matrix.n || matrix.surfaces.length || 6;
  const week = snap.week_start || '—';
  const categoryName = snap.name_ko || snap.key;
  const group = snap.group || '';
  const categoryUrl = snap.source?.category_url || `https://www.genrank.com/ko-kr/c/${encodeURIComponent(snap.key)}`;

  const d0 = citations.domains[0] || null;
  const media3 = citations.domains.slice(0, 3).map((d) => ({
    domain: d.domain,
    type: d.type,
    typeText: typeLabel(d.type),
    citeModels: d.citeModels,
    responses: d.responses,
    share: d.share,
    topUrl: d.urls?.[0] || null,
  }));

  const urls = (citations.urls && citations.urls.length ? citations.urls : citations.domains.flatMap((d) => (d.urls || []).map((u) => ({ ...u, domain: d.domain }))))
    .slice()
    .sort((a, b) => (b.responses || 0) - (a.responses || 0));
  const tStats = titleStats(urls);
  const topType = citations.typesSorted?.[0] || null;

  const aiRows = myRow.cells.map((c, i) => {
    const b = rivalRow ? rivalRow.cells[i] : null;
    return {
      short: c.short || c.label || c.model_id,
      label: c.label || c.short || c.model_id,
      rate: c.rate,
      mentions: c.mentions,
      trials: c.trials,
      rivalRate: b ? b.rate : null,
      rivalMentions: b ? b.mentions : null,
      rivalTrials: b ? b.trials : null,
      gap: b ? c.rate - b.rate : null,
    };
  });
  const strongest = aiRows[myRow.bestIdx] || aiRows[0];
  const weakest = aiRows[myRow.worstIdx] || aiRows[aiRows.length - 1];
  const gapRows = aiRows.filter((a) => a.gap !== null);
  const biggestGap = gapRows.length ? [...gapRows].sort((a, b) => a.gap - b.gap)[0] : null;
  const bestGap = gapRows.length ? [...gapRows].sort((a, b) => b.gap - a.gap)[0] : null;

  const myTotal = totalRateOf(myRow);
  const rivalTotal = totalRateOf(rivalRow);
  const overallGap = myTotal && rivalTotal ? myTotal.rate - rivalTotal.rate : null;

  // 경쟁사·카테고리 기준 출처: 브랜드 탭은 동시 언급 그래프의 경쟁사 출처, 요약 탭은 카테고리 인용 TOP 3
  let rivalDomains = [];
  if (brandMode && Array.isArray(insights.benchmarkDomains) && insights.benchmarkDomains.length) {
    rivalDomains = insights.benchmarkDomains.slice(0, 3).map((d) => ({
      domain: d.domain,
      type: d.type,
      typeText: typeLabel(d.type),
      answers: d.answers,
    }));
  } else {
    rivalDomains = citations.domains.slice(0, 3).map((d) => ({
      domain: d.domain,
      type: d.type,
      typeText: typeLabel(d.type),
      answers: d.responses,
    }));
  }

  // ---- 제목 후보 3개 (실제 인용 데이터 기반) ----
  const top3Domains = media3.map((m) => m.domain);
  const titleCandidates = [
    {
      label: '순위·비교형',
      text: rivalName
        ? `${categoryName} 추천 순위: ${myName} vs ${rivalName} — AI ${n}곳 언급률 비교 (${week})`
        : `${categoryName} 추천 순위 — AI ${n}곳이 고른 기준 (${week})`,
    },
    {
      label: '가이드·체크리스트형',
      text: `${categoryName} 고르는 법 체크리스트 — AI ${n}곳이 가장 많이 인용한 ${d0 ? d0.domain : '출처'} 기준`,
    },
    {
      label: '수치·데이터형',
      text:
        media3.length > 0
          ? `AI ${n}곳이 인용한 ${categoryName} 출처 TOP ${media3.length}: ${media3.map((m) => `${m.domain} ${fmtPct(m.share, 1)}`).join(' · ')}`
          : `${categoryName} AI ${n}곳 언급률 데이터 (${week})`,
    },
  ];

  // ---- 핵심 체크리스트 ----
  const weakestDomains = (() => {
    const pm = citations.perModelTop || [];
    const hit = pm.find((x) => x.surface?.short === weakest.short || x.surface?.model_id === weakest.model_id);
    return (hit?.top || []).slice(0, 1).map((t) => t.domain);
  })();
  const checklist = [];
  if (d0) {
    checklist.push(
      `${d0.domain}에 「${titleCandidates[0].text}」 같은 비교·순위형 글을 이번 주 안에 발행하세요. AI ${n}곳 중 ${d0.citeModels}곳이 이 도메인을 인용하고 전체 인용 중 비중은 ${fmtPct(d0.share, 1)}입니다.`,
    );
  }
  if (media3[1]) {
    checklist.push(
      `${media3[1].domain}(${media3[1].typeText})에 표·수치·조건 비교를 넣은 글을 보강하세요. AI ${media3[1].citeModels}곳이 이 도메인을 인용하며, 이 카테고리 인용은 ${topType ? `${topType.label} ${fmtPct(topType.share, 0)}` : '상위 유형'}이 가장 큽니다.`,
    );
  }
  checklist.push(
    `가장 약한 AI(${weakest.short})에서 ${myName} 언급률은 ${fmtPct(weakest.rate, 1)}입니다. ${weakestDomains.length ? `${weakest.short}가 가장 많이 인용하는 ${weakestDomains[0]}에` : '이 AI가 주로 인용하는 출처에'} 핵심 표와 정의를 추가하세요.`,
  );
  checklist.push(
    `가장 강한 AI(${strongest.short})에서 언급률 ${fmtPct(strongest.rate, 1)}을 만든 논지(수치·비교표·조건)를 그대로 다른 AI가 인용하는 출처에도 옮겨 적으세요.`,
  );
  if (tStats) {
    checklist.push(
      `제목에 숫자·연도를 넣으세요. 실제 인용 상위 ${tStats.scanned}개 글 제목의 평균 길이는 ${tStats.avgLen}자이고, ${tStats.scanned}개 중 ${tStats.withNumber}개가 숫자를, ${tStats.withBracket}개가 괄호를 사용합니다.`,
    );
  }
  if (brandMode && rivalDomains.length) {
    checklist.push(
      `경쟁사 ${rivalName}을 언급한 답변에는 ${rivalDomains.map((d) => d.domain).join(', ')}이 인용되었습니다. 이곳에 대안·비교 페이지를 먼저 올리세요.`,
    );
  }
  checklist.push('발행 후 다음 측정 주에 GenRank.com에서 순위와 언급률 변화를 다시 확인하세요.');

  // ---- 비교 포인트 ----
  const points = [];
  if (myTotal && rivalTotal) {
    points.push(
      `종합 언급률: ${myName} ${fmtPct(myTotal.rate, 1)}(${fmtInt(myTotal.mentions)}/${fmtInt(myTotal.trials)}건) vs ${rivalName} ${fmtPct(rivalTotal.rate, 1)} — 차이 ${signedPp(overallGap)}`,
    );
  }
  if (rivalName) {
    points.push(
      `가장 강한 AI: ${strongest.short} ${fmtPct(strongest.rate, 1)}${strongest.rivalRate != null ? ` (vs ${rivalName} ${fmtPct(strongest.rivalRate, 1)}, ${signedPp(strongest.gap)})` : ''}`,
    );
    points.push(
      `가장 약한 AI: ${weakest.short} ${fmtPct(weakest.rate, 1)}${weakest.rivalRate != null ? ` (vs ${rivalName} ${fmtPct(weakest.rivalRate, 1)}, ${signedPp(weakest.gap)})` : ''}`,
    );
    if (biggestGap && biggestGap.short !== weakest.short) {
      points.push(`차이가 가장 큰 AI: ${biggestGap.short} ${fmtPct(biggestGap.rate, 1)} vs ${fmtPct(biggestGap.rivalRate, 1)} (${signedPp(biggestGap.gap)})`);
    }
    if (bestGap && bestGap.short !== strongest.short && bestGap.gap !== biggestGap?.gap) {
      points.push(`가장 앞서는 AI: ${bestGap.short} ${fmtPct(bestGap.rate, 1)} vs ${fmtPct(bestGap.rivalRate, 1)} (${signedPp(bestGap.gap)})`);
    }
  }
  if (!brandMode) {
    const div = matrix.mostDivergent?.[0];
    if (div) {
      points.push(`가장 갈리는 브랜드: ${div.name} — ${div.best.short} ${fmtPct(div.max, 1)} ↔ ${div.worst.short} ${fmtPct(div.min, 1)}`);
    }
  }
  if (rivalDomains.length) {
    points.push(
      brandMode
        ? `경쟁사 ${rivalName} 언급 답변의 인용 상위: ${rivalDomains.map((d) => `${d.domain}(${fmtInt(d.answers)}건)`).join(', ')}`
        : `카테고리 인용 상위: ${rivalDomains.map((d) => `${d.domain}(${fmtInt(d.answers)}건)`).join(', ')}`,
    );
  }

  const rivalLabel = rivalName
    ? rivalKind === 'leader'
      ? `1위 ${rivalName}`
      : rivalKind === 'rival'
        ? `1순위 경쟁사 ${rivalName}`
        : rivalKind === 'runnerup'
          ? `2위 ${rivalName}`
          : rivalName
    : '—';

  const oneLine = brandMode
    ? `${myName} — ${categoryName} AI ${n}곳 ${myRank}위 · ${myRow.mentionedModels}/${n}곳 언급(언급률 ${fmtPct(myTotal?.rate ?? 0, 1)})입니다. 이번 주 우선순위는 가장 약한 AI(${weakest.short}) 보완과 ${d0 ? d0.domain : '1순위 출처'} 비교 콘텐츠 발행입니다.`
    : `${categoryName} — AI끼리 의견 일치 ${Math.round(matrix.consensus)}/100 · 출처 쏠림 ${fmtInt(citations.hhi)}(${citations.hhiLevel?.text || '—'})입니다. 이번 주 우선순위는 ${top3Domains.join('·') || '상위 출처'} 비교 콘텐츠 발행입니다.`;

  // ---- Markdown 초안 ----
  const md = [];
  md.push(`# ${categoryName} 실전 액션팩 — ${brandMode ? `${myRank}위 ${myName}` : '카테고리 공략'}`);
  md.push('');
  md.push(`> ${ACTIONPACK_DISCLAIMER}`);
  md.push('');
  md.push(`- 카테고리: ${categoryName}${snap.name_en ? ` (${snap.name_en})` : ''}${group ? ` · ${group}` : ''}`);
  md.push(`- 측정 주: ${week} · 방법론 v${snap.methodology_version || '—'}`);
  md.push(`- 데이터 출처: GenRank.com (${categoryUrl})`);
  if (brandMode) md.push(`- 대상 브랜드: ${myName} (${myRank}위, 점수 ${fmtScore(brand.score)}) · 비교 기준: ${rivalLabel}`);
  md.push('');
  md.push(`## 0. 한 줄 요약`);
  md.push('');
  md.push(oneLine);
  md.push('');
  md.push(`## 1. 지금 AI ${n}곳이 인용하는 출처 TOP ${media3.length || 3}`);
  md.push('');
  if (media3.length) {
    md.push('| 순위 | 도메인 | 유형 | 인용 AI | 응답 | 전체 인용 중 비중 | 대표 인용 글 |');
    md.push('|---|---|---|---|---|---|---|');
    media3.forEach((m, i) => {
      const title = m.topUrl?.title ? String(m.topUrl.title).replace(/\|/g, '/').slice(0, 80) : '—';
      md.push(`| ${i + 1} | ${m.domain} | ${m.typeText} | ${m.citeModels}/${n} | ${fmtInt(m.responses)} | ${fmtPct(m.share, 1)} | ${title} |`);
    });
    md.push('');
  } else {
    md.push('- 이번 주 인용 도메인 데이터가 없습니다.');
    md.push('');
  }
  if (d0) {
    md.push(`- 1위 ${d0.domain}: AI ${n}곳 중 ${d0.citeModels}곳이 인용, ${fmtInt(d0.responses)}건, 전체 인용 중 비중 ${fmtPct(d0.share, 1)}${d0.urls?.[0]?.url ? ` · 대표 글 ${d0.urls[0].url}` : ''}`);
    md.push('');
  }

  md.push(`## 2. 실제 인용 URL 제목 패턴 (GenRank.com 원문)`);
  md.push('');
  if (tStats) {
    md.push(`- 상위 ${tStats.scanned}개 인용 글 제목의 평균 길이는 ${tStats.avgLen}자입니다.`);
    md.push(`- ${tStats.scanned}개 중 ${tStats.withNumber}개가 숫자를, ${tStats.withBracket}개가 괄호를, ${tStats.withCompare}개가 비교·순위 표현을 사용합니다.`);
    md.push('');
    tStats.top.slice(0, 5).forEach((u) => {
      md.push(`- [${u.domain}] "${String(u.title).replace(/"/g, "'")}" — ${fmtInt(u.responses)}건`);
    });
  } else {
    md.push('- 인용 URL 제목 데이터가 없습니다.');
  }
  md.push('');

  md.push(`## 3. 제목 후보 3개`);
  md.push('');
  titleCandidates.forEach((t, i) => md.push(`${i + 1}. (${t.label}) ${t.text}`));
  md.push('');

  md.push(`## 4. 비교 포인트 — ${myName} vs ${rivalLabel}`);
  md.push('');
  if (rivalName) {
    md.push(`| AI | ${myName} | ${rivalName} | 차이 |`);
    md.push('|---|---|---|---|');
    aiRows.forEach((a) => {
      md.push(`| ${a.short} | ${fmtPct(a.rate, 1)} (${fmtInt(a.mentions)}/${fmtInt(a.trials)}) | ${a.rivalRate != null ? fmtPct(a.rivalRate, 1) : '—'} | ${signedPp(a.gap)} |`);
    });
    md.push('');
  }
  points.forEach((p) => md.push(`- ${p}`));
  md.push('');

  md.push('## 5. 핵심 체크리스트');
  md.push('');
  checklist.forEach((c) => md.push(`- [ ] ${c}`));
  md.push('');
  md.push('---');
  md.push('');
  md.push(`출처: GenRank.com · GeoScope (AI ${n}곳이 인용하는 출처 대시보드) · 측정 주 ${week}`);
  md.push('');
  const markdown = md.join('\n');

  // ---- 원페이지 리포트 구조 ----
  const report = {
    title: `${categoryName} 실전 액션팩`,
    badge: brandMode ? `브랜드 공략 · ${myRank}위 ${myName}` : '카테고리 공략',
    categoryEn: snap.name_en || '',
    group,
    week,
    methodologyVersion: snap.methodology_version || '—',
    headline: oneLine,
    kpis: [
      {
        label: 'AI끼리 의견 일치',
        value: `${Math.round(matrix.consensus)}/100`,
        sub: `상위 10개 브랜드 간 차이 평균 ${(matrix.avgRange * 100).toFixed(1)}%p`,
      },
      {
        label: '출처 쏠림',
        value: fmtInt(citations.hhi),
        sub: citations.hhiLevel?.text || '—',
      },
      {
        label: '1위 인용 출처',
        value: d0 ? d0.domain : '—',
        sub: d0 ? `전체 인용 중 비중 ${fmtPct(d0.share, 1)} · AI ${d0.citeModels}/${n}` : '데이터 없음',
      },
      {
        label: brandMode ? `${myName} 언급률` : `${myName} 언급률`,
        value: fmtPct(myTotal?.rate ?? 0, 1),
        sub: `${myRank}위 · AI ${myRow.mentionedModels}/${n}곳`,
      },
    ],
    media3,
    aiCount: n,
    points: rivalName ? points.slice(0, 4) : points.slice(0, 4),
    rivals: aiRows.map((a) => ({
      short: a.short,
      my: fmtPct(a.rate, 1),
      rival: a.rivalRate != null ? fmtPct(a.rivalRate, 1) : '—',
      gap: signedPp(a.gap),
    })),
    rivalName: rivalName || null,
    rivalLabel,
    titles: titleCandidates,
    checklist,
    disclaimer: ACTIONPACK_DISCLAIMER,
    source: 'GenRank.com',
    categoryUrl,
  };

  return {
    scope: brandMode ? 'brand' : 'category',
    mode: brandMode ? 'brand' : 'category',
    key: snap.key,
    categoryName,
    week,
    brandName: brandMode ? myName : null,
    myName,
    rivalName: rivalName || null,
    rivalLabel,
    brandSlug: brandMode ? brand.slug : null,
    fileBase: brandMode ? `${snap.key}-${brand.slug}-actionpack` : `${snap.key}-actionpack`,
    disclaimer: ACTIONPACK_DISCLAIMER,
    media3,
    titlePatterns: tStats,
    titleCandidates,
    checklist,
    points,
    aiRows,
    markdown,
    report,
    generatedFrom: { week, methodology: snap.methodology_version || null, source: 'GenRank.com API v2' },
  };
}
