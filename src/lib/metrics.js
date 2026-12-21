// Every function here derives its numbers ONLY from the verbatim GenRank.com API
// documents stored in the snapshot. Derived indices (deviation, concentration,
// prescription rules) are GeoScope's own calculations over GenRank.com counts.

import { fmtPct, fmtPp } from './format.js';

export const TYPE_LABELS = {
  portal: '포털·플랫폼',
  social: '소셜',
  community: '커뮤니티',
  directory: '디렉토리·지도·앱',
  shopping: '쇼핑',
  media: '언론·미디어',
  reference: '레퍼런스',
  public: '공공',
  other: '기타(전문 사이트·블로그)',
};

export const TYPE_ORDER = [
  'portal',
  'social',
  'community',
  'directory',
  'shopping',
  'media',
  'reference',
  'public',
  'other',
];

export const MODEL_KO = {
  'openai/gpt-6-luna': 'ChatGPT (GPT-6 Luna)',
  'serpapi/naver-ai-overview': '네이버 AI 브리핑',
  'anthropic/claude-haiku-5.5': 'Claude (Haiku 5.5)',
  'google/gemini-3.5-flash-lite': 'Gemini 3.5 Flash-Lite',
  'serpapi/google-ai-overview': '구글 AI 개요',
  'serpapi/naver-ai-mode': '네이버 AI탭',
  // 영어(글로벌) 인덱스에만 있는 AI 모델 (v5 글로벌 비교용)
  'serpapi/google-ai-mode': 'Google AI Mode',
  'serpapi/bing-copilot': 'Microsoft Copilot',
};

export const MODEL_SHORT = {
  'openai/gpt-6-luna': 'GPT-6',
  'serpapi/naver-ai-overview': '네이버 브리핑',
  'anthropic/claude-haiku-5.5': 'Claude',
  'google/gemini-3.5-flash-lite': 'Gemini',
  'serpapi/google-ai-overview': '구글 AI 개요',
  'serpapi/naver-ai-mode': '네이버 AI탭',
  'serpapi/google-ai-mode': 'Google AI 모드',
  'serpapi/bing-copilot': 'Copilot',
};

export const MODEL_PROVIDER_KO = {
  'openai/gpt-6-luna': 'OpenAI',
  'serpapi/naver-ai-overview': 'Naver',
  'anthropic/claude-haiku-5.5': 'Anthropic',
  'google/gemini-3.5-flash-lite': 'Google',
  'serpapi/google-ai-overview': 'Google',
  'serpapi/naver-ai-mode': 'Naver',
};

export function modelLabel(modelId, fallback) {
  return MODEL_KO[modelId] || fallback || modelId;
}

export function modelShort(modelId, fallback) {
  return MODEL_SHORT[modelId] || modelLabel(modelId, fallback);
}

export function typeLabel(type) {
  return TYPE_LABELS[type] || type;
}

/** Korean particle helper: josa('신한카드 Mr.Life', '은는') -> '는' */
export function josa(word, kind) {
  const s = String(word || '').trim();
  if (!s) return '';
  const last = s[s.length - 1];
  const map = {
    은는: ['은', '는'],
    이가: ['이', '가'],
    을를: ['을', '를'],
    과와: ['과', '와'],
  };
  const pair = map[kind];
  if (!pair) return '';
  const code = last.charCodeAt(0);
  let hasBatchim;
  if (code >= 0xac00 && code <= 0xd7a3) {
    hasBatchim = (code - 0xac00) % 28 !== 0;
  } else if (/[a-z]/i.test(last)) {
    hasBatchim = !/[aeiouy]/i.test(last) || /[lnm]$/i.test(last);
  } else if (/[0-9]/.test(last)) {
    hasBatchim = /[013678]/.test(last);
  } else {
    hasBatchim = code >= 0x3131 && code <= 0x318e ? (code - 0x3131) % 28 !== 0 : false;
  }
  return hasBatchim ? pair[0] : pair[1];
}

function normalizeWeightPct(w) {
  if (w === null || w === undefined) return null;
  return w <= 1 ? Math.round(w * 1000) / 10 : w;
}

function safeDiv(a, b) {
  return b > 0 ? a / b : 0;
}

// ---------------------------------------------------------------------------
// 1) AI surface matrix: mention rates per model, spread (편차) per brand
// ---------------------------------------------------------------------------

export function matrixAnalytics(snap) {
  const matrix = snap.documents.matrix;
  const surfacesRaw = matrix.surfaces || [];
  const surfaces = surfacesRaw.map((s) => ({
    ...s,
    label: modelLabel(s.model_id, s.name),
    short: modelShort(s.model_id, s.name),
    weightPct: normalizeWeightPct(s.weight),
  }));
  const n = surfaces.length || 1;

  // Weekly ranking is the source of truth for "rank": GenRank.com's /matrix rows can carry
  // a rank that differs by a place or two from that week's /rankings (observed for ties).
  const weeklyRankById = new Map(
    (snap.documents.rankings?.rankings || []).map((r) => [r.id, r.rank]),
  );

  const rows = [...(matrix.rows || [])]
    .map((row) => ({
      ...row,
      matrixRank: row.rank,
      rank: weeklyRankById.has(row.id) ? weeklyRankById.get(row.id) : row.rank,
    }))
    .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999))
    .map((row) => {
      const cells = surfaces.map((s, i) => {
        const cell = row.cells?.[i] || { model_id: s.model_id, trials: 0, mentions: 0 };
        const rate = safeDiv(cell.mentions, cell.trials);
        return {
          ...cell,
          model_id: cell.model_id || s.model_id,
          rate,
          label: s.label,
          short: s.short,
        };
      });
      const rates = cells.map((c) => c.rate);
      const max = Math.max(...rates);
      const min = Math.min(...rates);
      const mean = rates.reduce((a, b) => a + b, 0) / n;
      const variance = rates.reduce((a, b) => a + (b - mean) ** 2, 0) / n;
      const std = Math.sqrt(variance);
      const range = max - min;
      const mentionedModels = cells.filter((c) => c.mentions > 0).length;
      let bestIdx = 0;
      let worstIdx = 0;
      cells.forEach((c, i) => {
        if (c.rate > cells[bestIdx].rate) bestIdx = i;
        if (c.rate < cells[worstIdx].rate) worstIdx = i;
      });
      const totalRate = safeDiv(row.total?.mentions ?? 0, row.total?.trials ?? 0);
      return {
        ...row,
        cells,
        rates,
        mean,
        std,
        range,
        max,
        min,
        best: cells[bestIdx],
        worst: cells[worstIdx],
        bestIdx,
        worstIdx,
        mentionedModels,
        totalRate,
      };
    });

  const ranked = rows.filter((r) => r.rank !== null && r.rank !== undefined);
  const top10 = ranked.slice(0, 10);
  const avgRange = top10.length ? top10.reduce((a, r) => a + r.range, 0) / top10.length : 0;
  const avgStd = top10.length ? top10.reduce((a, r) => a + r.std, 0) / top10.length : 0;
  // 100 - average max-min spread (percentage points) of the top 10 brands.
  const consensus = Math.max(0, Math.min(100, 100 - avgRange * 100));

  const byRangeDesc = [...ranked].sort((a, b) => b.range - a.range || a.rank - b.rank);
  const mostDivergent = byRangeDesc.slice(0, 3);
  const mostConsensus = [...ranked]
    .sort((a, b) => a.range - b.range || b.mean - a.mean)
    .slice(0, 3);

  // Per-surface character: which brand each AI mentions most, how many of the top10 it ignores.
  const perSurface = surfaces.map((s, i) => {
    const sorted = [...rows].sort((a, b) => b.cells[i].rate - a.cells[i].rate || (a.rank ?? 999) - (b.rank ?? 999));
    const leader = sorted[0];
    const silentOnTop10 = top10.filter((r) => r.cells[i].mentions === 0).length;
    const trials = sorted.find((r) => r.cells[i].trials > 0)?.cells[i].trials ?? 0;
    return {
      surface: s,
      index: i,
      leader,
      silentOnTop10,
      trials,
    };
  });

  const trialCounts = cellsTrialCounts(rows, surfaces);

  return {
    surfaces,
    n: surfaces.length,
    rows,
    ranked,
    top10,
    avgRange,
    avgStd,
    consensus,
    mostDivergent,
    mostConsensus,
    perSurface,
    trialCounts,
    window: matrix.window || {},
  };
}

function cellsTrialCounts(rows, surfaces) {
  return surfaces.map((s, i) => rows.find((r) => r.cells[i].trials > 0)?.cells[i].trials || 0);
}

export function consensusLabel(consensus) {
  if (consensus >= 80) return { text: '거의 같습니다', tone: 'good' };
  if (consensus >= 65) return { text: '대체로 같습니다', tone: 'ok' };
  if (consensus >= 50) return { text: '제각각입니다', tone: 'warn' };
  return { text: '크게 갈립니다', tone: 'bad' };
}

// ---------------------------------------------------------------------------
// 2) Source citations: concentration, types, per-model top domains
// ---------------------------------------------------------------------------

export function citationsAnalytics(snap, indexSources) {
  const c = snap.documents.citations || {};
  const surfaces = (snap.documents.matrix.surfaces || []).map((s) => ({
    ...s,
    label: modelLabel(s.model_id, s.name),
    short: modelShort(s.model_id, s.name),
    weightPct: normalizeWeightPct(s.weight),
  }));
  const domains = (c.domains || []).map((d) => ({
    ...d,
    byModelMap: new Map((d.by_model || []).map((b) => [b.model_id, b])),
    citeModels: (d.by_model || []).filter((b) => b.responses > 0).length,
  }));
  const totalDomainResponses = domains.reduce((a, d) => a + (d.responses || 0), 0);
  const withShare = domains.map((d, i) => ({
    ...d,
    share: safeDiv(d.responses || 0, totalDomainResponses),
    cumulativeBefore: domains.slice(0, i).reduce((a, x) => a + (x.responses || 0), 0) / (totalDomainResponses || 1),
  }));
  const hhi = Math.round(withShare.reduce((a, d) => a + d.share ** 2, 0) * 10000);
  const topShare = (k) => withShare.slice(0, k).reduce((a, d) => a + d.share, 0);
  const top1Share = topShare(1);
  const top3Share = topShare(3);
  const top5Share = topShare(5);

  let hhiLevel = { text: '여러 곳 분산', tone: 'good' };
  if (hhi >= 2500) hhiLevel = { text: '핵심 소수 출처 집중', tone: 'bad' };
  else if (hhi >= 1500) hhiLevel = { text: '한쪽 집중', tone: 'warn' };

  // Types: all nine, responses summed over surfaces (same field as API).
  const typesRaw = c.types || [];
  const types = TYPE_ORDER.map((t) => {
    const found = typesRaw.find((x) => x.type === t);
    if (!found) return { type: t, label: typeLabel(t), responses: 0, by_model: [] };
    const responses = (found.by_model || []).reduce((a, b) => a + (b.responses || 0), 0);
    return { type: t, label: typeLabel(t), responses, by_model: found.by_model || [] };
  });
  const typesTotal = types.reduce((a, t) => a + t.responses, 0);
  types.forEach((t) => {
    t.share = safeDiv(t.responses, typesTotal);
  });
  const typesSorted = [...types].sort((a, b) => b.responses - a.responses);

  // Index-wide baseline shares (same calculation over /sources types).
  let indexTypeShares = null;
  if (indexSources?.types) {
    const totals = {};
    let sum = 0;
    for (const t of indexSources.types) {
      const r = (t.by_model || []).reduce((a, b) => a + (b.responses || 0), 0);
      totals[t.type] = r;
      sum += r;
    }
    indexTypeShares = Object.fromEntries(
      Object.entries(totals).map(([k, v]) => [k, safeDiv(v, sum)]),
    );
  }

  // Citations by surface (answers/asked/cited answers).
  const answers = (c.answers || []).map((a) => ({
    ...a,
    label: modelLabel(a.model_id),
    short: modelShort(a.model_id),
    citeRate: safeDiv(a.cited_answers, a.answers),
  }));
  const answersSum = answers.reduce(
    (acc, a) => ({
      asked: acc.asked + (a.asked || 0),
      answers: acc.answers + (a.answers || 0),
      cited: acc.cited + (a.cited_answers || 0),
    }),
    { asked: 0, answers: 0, cited: 0 },
  );

  // Per-model top domains.
  const perModelTop = surfaces.map((s) => {
    const list = domains
      .map((d) => {
        const bm = d.byModelMap.get(s.model_id) || { responses: 0, questions: 0, answers: 0 };
        return {
          domain: d.domain,
          type: d.type,
          responses: bm.responses || 0,
          questions: bm.questions || 0,
          answers: bm.answers || 0,
        };
      })
      .filter((x) => x.responses > 0)
      .sort((a, b) => b.responses - a.responses || b.questions - a.questions || a.domain.localeCompare(b.domain));
    const totalResponses = list.reduce((a, x) => a + x.responses, 0);
    return { surface: s, top: list.slice(0, 3), all: list, totalResponses, distinctDomains: list.length };
  });
  const modelGap = computeModelGap(perModelTop, surfaces);

  const crossModel = [...withShare].sort(
    (a, b) => b.citeModels - a.citeModels || b.responses - a.responses,
  );

  // Per-surface source type composition (share of each AI's type-tagged responses).
  const perModelTypes = surfaces.map((s) => {
    const items = types.map((t) => {
      const bm = (t.by_model || []).find((b) => b.model_id === s.model_id);
      return { type: t.type, label: t.label, responses: bm?.responses || 0 };
    });
    const total = items.reduce((a, x) => a + x.responses, 0);
    return {
      surface: s,
      total,
      items: items.map((x) => ({ ...x, share: safeDiv(x.responses, total) })),
    };
  });

  // All cited URLs aggregated across the top domains returned by /citations.
  const urls = domains
    .flatMap((d) => (d.urls || []).map((u) => ({ ...u, domain: d.domain, type: d.type })))
    .sort((a, b) => b.responses - a.responses || a.domain.localeCompare(b.domain));

  return {
    weekStart: c.week_start || null,
    weeks: c.weeks || [],
    surfaces,
    domains: withShare,
    domainsLimited: domains.length > 0 && (c.domains || []).length >= 20,
    totalDomainResponses,
    hhi,
    hhiLevel,
    top1Share,
    top3Share,
    top5Share,
    types,
    typesSorted,
    typesTotal,
    indexTypeShares,
    answers,
    answersSum,
    perModelTop,
    perModelTypes,
    modelGap,
    crossModel,
    urls,
    isLimited: (domains.length >= 20),
  };
}

function computeModelGap(perModelTop, surfaces) {
  const leaders = perModelTop
    .map((m) => ({ model_id: m.surface.model_id, label: m.surface.label, short: m.surface.short, domain: m.top[0]?.domain || null, responses: m.top[0]?.responses || 0 }))
    .filter((x) => x.domain);
  if (!leaders.length) return null;
  // Group models by the #1 domain they cite.
  const groups = new Map();
  for (const l of leaders) {
    if (!groups.has(l.domain)) groups.set(l.domain, []);
    groups.get(l.domain).push(l);
  }
  const sorted = [...groups.entries()].sort((a, b) => b[1].length - a[1].length || b[1][0].responses - a[1][0].responses);
  const [domA, modelsA] = sorted[0];
  const second = sorted[1] || null;
  const maxModels = Math.max(...perModelTop.map((m) => m.all.filter((x) => x.responses > 0).length));
  return {
    leaders,
    groups: sorted.map(([domain, models]) => ({ domain, models })),
    topGroup: { domain: domA, models: modelsA },
    secondGroup: second ? { domain: second[0], models: second[1] } : null,
    overlap: modelsA.length,
    distinctTopDomains: sorted.length,
    maxDistinctDomainsInOneModel: maxModels,
  };
}

// ---------------------------------------------------------------------------
// 3) Weekly momentum: rankings previous_rank, leader gap, history series
// ---------------------------------------------------------------------------

export function momentumAnalytics(snap) {
  const rows = snap.documents.rankings?.rankings || [];
  const changes = rows.map((r) => ({
    ...r,
    delta: r.previous_rank !== null && r.previous_rank !== undefined ? r.previous_rank - r.rank : null,
  }));
  const risers = changes
    .filter((r) => r.delta !== null && r.delta > 0)
    .sort((a, b) => b.delta - a.delta || a.rank - b.rank)
    .slice(0, 5);
  const fallers = changes
    .filter((r) => r.delta !== null && r.delta < 0)
    .sort((a, b) => a.delta - b.delta || a.rank - b.rank)
    .slice(0, 5);
  const newcomers = changes.filter((r) => r.previous_rank === null || r.previous_rank === undefined);
  const leader = rows.find((r) => r.rank === 1) || null;
  const second = rows.find((r) => r.rank === 2) || null;
  const leaderGap = leader && second && second.score > 0 ? (leader.score - second.score) / second.score : null;
  const leaderChange = leader
    ? leader.previous_rank === null || leader.previous_rank === undefined
      ? 'new'
      : leader.previous_rank === 1
        ? 'same'
        : 'up'
    : null;
  return { rows, changes, risers, fallers, newcomers, leader, second, leaderGap, leaderChange };
}

export function historyAnalytics(snap) {
  const h = snap.documents.history || {};
  const weeks = h.weeks || [];
  const weekStarts = weeks.map((w) => w.week_start);
  const majors = weeks.map((w) => (w.methodology_version ? String(w.methodology_version).split('.')[0] : null));
  const pointMap = new Map();
  for (const p of h.points || []) {
    if (!pointMap.has(p.entity_id)) pointMap.set(p.entity_id, new Map());
    pointMap.get(p.entity_id).set(p.week_start, p.rank);
  }
  const entities = (h.entities || []).map((e) => {
    const m = pointMap.get(e.id) || new Map();
    return { ...e, ranks: weekStarts.map((w) => (m.has(w) ? m.get(w) : null)) };
  });

  // Break points: week i starts a new segment if the major methodology differs from i-1
  // or there is a missing week (handled per series).
  const breaks = [];
  for (let i = 1; i < weeks.length; i += 1) {
    const a = majors[i - 1];
    const b = majors[i];
    if (a && b && a !== b) breaks.push({ index: i, from: a, to: b, week: weekStarts[i] });
  }
  const versions = weeks.map((w, i) => ({ week: w.week_start, version: w.methodology_version, major: majors[i] }));
  // Graphs show the weekly top-10 band only (the API also returns ranks >10 for entities
  // that were in the top 10 in other weeks).
  const cutoff = 10;
  const maxRank = cutoff;

  return { weeks, weekStarts, versions, breaks, entities, maxRank, windowWeeks: weeks.length, cutoff };
}

/** Split one entity's weekly ranks into segments that can be connected by a line. */
export function historySegments(entity, history) {
  const cutoff = history.cutoff || 10;
  const segs = [];
  let cur = [];
  for (let i = 0; i < history.weeks.length; i += 1) {
    const rank = entity.ranks[i];
    if (rank === null || rank === undefined || rank > cutoff) {
      if (cur.length) segs.push(cur);
      cur = [];
      continue;
    }
    const prevIdx = i - 1;
    const majorNow = history.versions[i].major;
    const majorPrev = prevIdx >= 0 ? history.versions[prevIdx].major : null;
    const prevRank = prevIdx >= 0 ? entity.ranks[prevIdx] : null;
    const connectedBefore =
      cur.length > 0 && prevRank !== null && prevRank !== undefined && majorNow && majorPrev && majorNow === majorPrev;
    if (cur.length && !connectedBefore) {
      segs.push(cur);
      cur = [];
    }
    cur.push({ index: i, week: history.weekStarts[i], rank, version: history.versions[i].version });
  }
  if (cur.length) segs.push(cur);
  return segs;
}

// ---------------------------------------------------------------------------
// 4) Co-mention graph
// ---------------------------------------------------------------------------

export function graphAnalytics(snap) {
  const g = snap.documents.graph || {};
  const nodes = g.nodes || [];
  const nodeById = new Map(nodes.map((n) => [n.id, n]));
  const edges = (g.edges || []).filter((e) => nodeById.has(e.a) && nodeById.has(e.b));
  const topPairs = [...edges]
    .sort((a, b) => b.answers - a.answers || b.questions - a.questions)
    .slice(0, 8)
    .map((e) => ({
      ...e,
      aName: nodeById.get(e.a)?.name,
      bName: nodeById.get(e.b)?.name,
      aSlug: nodeById.get(e.a)?.slug,
      bSlug: nodeById.get(e.b)?.slug,
    }));
  const domainMeta = new Map((g.sources?.domains || []).map((d) => [d.domain, d]));
  const links = g.sources?.links || [];
  const entityDomainLinks = new Map();
  const globalDomainLinks = new Map();
  for (const l of links) {
    const type = domainMeta.get(l.domain)?.type || 'other';
    if (!entityDomainLinks.has(l.entity_id)) entityDomainLinks.set(l.entity_id, []);
    entityDomainLinks.get(l.entity_id).push({ domain: l.domain, answers: l.answers || 0, type });
    if (!globalDomainLinks.has(l.domain)) globalDomainLinks.set(l.domain, { domain: l.domain, answers: 0, entities: new Set(), type });
    const gd = globalDomainLinks.get(l.domain);
    gd.answers += l.answers || 0;
    gd.entities.add(l.entity_id);
  }
  for (const list of entityDomainLinks.values()) list.sort((a, b) => b.answers - a.answers);
  const sourceDomains = [...globalDomainLinks.values()]
    .map((d) => ({ domain: d.domain, answers: d.answers, entities: d.entities.size, type: d.type }))
    .sort((a, b) => b.answers - a.answers);

  return {
    window: g.window || {},
    nodes,
    nodeById,
    edges,
    topPairs,
    entityDomainLinks,
    sourceDomains,
    sourceDomainsTop: g.sources?.domains || [],
    minAnswers: g.meta?.min_answers ?? null,
  };
}

export function coMentionsFor(entityId, graph) {
  return graph.edges
    .filter((e) => e.a === entityId || e.b === entityId)
    .map((e) => {
      const otherId = e.a === entityId ? e.b : e.a;
      const other = graph.nodeById.get(otherId);
      return {
        id: otherId,
        slug: other?.slug,
        name: other?.name,
        rank: other?.rank,
        answers: e.answers,
        questions: e.questions,
        surfaces: e.surfaces,
      };
    })
    .sort((a, b) => b.answers - a.answers);
}

// ---------------------------------------------------------------------------
// 4b) Short, one-glance insights (diagnosis + prescription + brand finder)
// ---------------------------------------------------------------------------

export function summaryInsights({ matrix, citations }) {
  const cons = consensusLabel(matrix.consensus);
  const div = matrix.mostDivergent[0];
  const topType = citations.typesSorted[0];
  const d0 = citations.domains[0];
  const gap = citations.modelGap;
  const parts = [];
  if (div) {
    parts.push(
      `AI 6곳 추천은 ${cons.text}(${Math.round(matrix.consensus)}/100). 가장 갈리는 브랜드는 ${div.name} — ${div.best.short} ${fmtPct(div.max)} ↔ ${div.worst.short} ${fmtPct(div.min)}입니다.`,
    );
  } else {
    parts.push(`AI 6곳 추천은 ${cons.text}(${Math.round(matrix.consensus)}/100).`);
  }
  if (topType && d0) {
    parts.push(`인용은 ${topType.label} ${fmtPct(topType.share)} — 그중 ${d0.domain} ${fmtPct(citations.top1Share)}가 1위입니다.`);
  }
  const diagnosis = parts.join(' ');

  let prescription = '';
  if (topType && d0) {
    const typeDomains = citations.domains.filter((d) => d.type === topType.type).slice(0, 2);
    const focus = typeDomains.length ? typeDomains : citations.domains.slice(0, 2);
    prescription = `${topType.label} 중 ${focus.map((d) => d.domain).join(', ')}에 비교·순위형 글을 먼저 올리세요.`;
  }
  if (gap && gap.distinctTopDomains > 1 && gap.secondGroup) {
    const a = gap.topGroup;
    const b = gap.secondGroup;
    const aModels = a.models.slice(0, 2);
    const bModels = b.models.slice(0, 2);
    const aTail = josa(aModels[aModels.length - 1].short, '은는');
    const bTail = josa(bModels[bModels.length - 1].short, '은는');
    prescription += ` ${aModels.map((m) => m.short).join('/')}${aTail} ${a.domain}, ${bModels.map((m) => m.short).join('/')}${bTail} ${b.domain}을 따로 공략하세요.`;
  } else {
    const bestCross = citations.crossModel[0];
    if (bestCross && bestCross.citeModels >= 2) {
      prescription += ` ${bestCross.domain}${josa(bestCross.domain, '은는')} AI ${bestCross.citeModels}곳이 함께 인용하는 곳 — 여기부터 잡으세요.`;
    } else if (citations.domains.length) {
      prescription += ` 상위 ${citations.domains.slice(0, 3).map((d) => d.domain).join(', ')}을 먼저 공략하세요.`;
    }
  }

  return { diagnosis, prescription, consensusText: cons.text, consensusTone: cons.tone };
}

/**
 * One-card brand finder: 6-AI rates vs the benchmark (rank #1, or the top
 * co-mentioned rival when the brand is already #1), weakest AI, and the top 3
 * source domains of answers that mention the benchmark competitor.
 */
export function brandInsights({ matrix, graph, brand }) {
  if (!brand) return null;
  const row = brand.matrixRow || null;
  const leaderRow = matrix.rows.find((r) => r.rank === 1) || matrix.rows[0] || null;
  const coList = brand.id ? coMentionsFor(brand.id, graph) : [];
  const topCo = coList[0] || null;

  let benchmarkRow = null;
  let benchmarkKind = null;
  if (row && leaderRow && leaderRow.id !== row.id) {
    benchmarkRow = leaderRow;
    benchmarkKind = 'leader';
  } else if (row) {
    // Brand is #1: compare against the top co-mentioned rival (or the runner-up).
    if (topCo) {
      const rival = matrix.rows.find((r) => r.id === topCo.id || r.slug === topCo.slug);
      if (rival && rival.id !== row.id) {
        benchmarkRow = rival;
        benchmarkKind = 'rival';
      }
    }
    if (!benchmarkRow) {
      const second = matrix.rows.find((r) => r.id !== row.id);
      if (second) {
        benchmarkRow = second;
        benchmarkKind = 'runnerup';
      }
    }
  }

  if (!row) {
    return {
      row: null,
      benchmarkRow: null,
      benchmarkKind: null,
      benchmarkName: brand.name,
      aiRows: [],
      weakest: null,
      strongest: null,
      benchmarkDomains: [],
      domainSource: 'category',
      topCo,
    };
  }

  const aiRows = matrix.surfaces.map((s, i) => {
    const c = row.cells[i];
    const b = benchmarkRow ? benchmarkRow.cells[i] : null;
    return {
      index: i,
      surface: s,
      short: s.short,
      label: s.label,
      rate: c.rate,
      mentions: c.mentions,
      trials: c.trials,
      benchmarkRate: b ? b.rate : null,
      benchmarkMentions: b ? b.mentions : null,
      benchmarkTrials: b ? b.trials : null,
      gap: b ? c.rate - b.rate : null,
    };
  });
  const weakest = aiRows[row.worstIdx] || null;
  const strongest = aiRows[row.bestIdx] || null;

  let benchmarkDomains = [];
  let domainSource = 'competitor';
  if (benchmarkRow?.id) {
    const links = (graph.entityDomainLinks.get(benchmarkRow.id) || []).slice(0, 3).map((d) => ({
      domain: d.domain,
      type: d.type,
      answers: d.answers,
    }));
    benchmarkDomains = links;
  }
  if (benchmarkDomains.length === 0) {
    domainSource = 'category';
    benchmarkDomains = (graph.sourceDomains || []).slice(0, 3).map((d) => ({
      domain: d.domain,
      type: d.type,
      answers: d.answers,
    }));
  }

  return {
    row,
    benchmarkRow,
    benchmarkKind,
    benchmarkName: benchmarkRow?.name || null,
    aiRows,
    weakest,
    strongest,
    benchmarkDomains,
    domainSource,
    topCo,
  };
}

// ---------------------------------------------------------------------------
// 6) Brand-level lookup helpers
// ---------------------------------------------------------------------------

export function findBrand({ snap, matrix, momentum, history, graph }, slug) {
  if (!slug) return null;
  const inMatrix = matrix.rows.find((r) => r.slug === slug || r.id === slug);
  const inRanking = momentum.rows.find((r) => r.slug === slug || r.id === slug);
  const entity =
    (inMatrix && history.entities.find((e) => e.id === inMatrix.id)) ||
    (inRanking && history.entities.find((e) => e.id === inRanking.id)) ||
    null;
  const node = graph.nodes.find((n) => n.slug === slug || n.id === slug) || null;
  const id = inMatrix?.id || inRanking?.id || entity?.id || node?.id || null;
  const name = inMatrix?.name || inRanking?.name || entity?.name || node?.name || null;
  if (!name && !id) return null;
  return {
    slug: inMatrix?.slug || inRanking?.slug || entity?.slug || node?.slug || slug,
    id,
    name,
    rank: inRanking?.rank ?? inMatrix?.rank ?? node?.rank ?? entity?.current_rank ?? null,
    previousRank: inRanking?.previous_rank ?? null,
    score: inRanking?.score ?? null,
    delta: inRanking && inRanking.previous_rank != null ? inRanking.previous_rank - inRanking.rank : null,
    matrixRow: inMatrix || null,
    rankingRow: inRanking || null,
    historyEntity: entity || null,
    node,
  };
}
