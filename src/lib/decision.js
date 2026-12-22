// GeoScope v9 — 결정 레이어(decision layer).
//
// 모든 화면 맨 위에 오는 "이번 주 결론 한 줄(누가·무엇을·얼마로·언제까지)"과
// 그 근거 3개를 GenRank.com API v2 원시 수치(=스냅샷)에서만 계산합니다.
// 새 수치를 지어내지 않습니다: 브랜드·출처·AI 인용 수·비중·행동 유형·마감은 모두
// matrix / citations / momentum / questions의 원문 값과 GeoScope 규칙의 조합입니다.
//
// 이 파일은 브라우저(카테고리·대질·브랜드 화면)와 scripts/build_briefing.mjs(홈 요약)가
// 같은 함수를 쓰도록 순수 ESM으로 둡니다.

import { fmtPct, fmtPp, fmtInt, classifyDomainAction } from './format.js';
import { consensusLabel, typeLabel, josa } from './metrics.js';

/** 조사 헬퍼: '을'/'를', '이'/'가' 등을 받치받침에 맞춰 고릅니다. */
function eul(word) {
  return josa(word, '을를');
}
function iGa(word) {
  return josa(word, '이가');
}

const DOW = ['일', '월', '화', '수', '목', '금', '토'];

/* ---------- 판정 기준(단일 출처) ----------
 * 화면의 "판정 기준 보기"는 이 상수에서 바로 읽어 표시합니다.
 * 임계치를 바꿀 때는 이 DECISION_RULES만 고치면 판정 로직과 안내 문구가 함께 바뀝니다.
 * (질문 판결의 static 스냅샷은 scripts/sync_questions.py가 같은 값을 계산하며,
 *  scripts/validate_site.mjs가 questionVerdictCode()와 대조해 어긋남을 잡습니다.)
 */
export const DECISION_RULES = {
  status: {
    // 빈틈: 1순위 브랜드 4종 이상 OR 의견 일치 70 미만 OR 1위 커버리지 3/6 이하
    gap: { distinctLeadersMin: 4, consensusBelow: 70, leaderCoverageMax: 3 },
    // 틈: 1순위 브랜드 2종 이상 OR 1위 커버리지 5/6 이하 OR 출처 쏠림 800 미만
    edge: { distinctLeadersMin: 2, leaderCoverageMax: 5, hhiBelow: 800 },
  },
  // 빈틈 문장 분기: 의견 일치 65 미만이면 '추천이 제각각', 가장 갈리는 브랜드 격차 40%p 이상이면 그 브랜드를 앞세움
  narrative: { consensusVeryLowBelow: 65, divergentRangeMinPp: 0.4 },
  // 질문 판결: AI 6곳 기준 max(4, ceil(6×2/3)) = 4곳
  verdict: {
    concentrated: { citeModelsMin: 4, shareMin: 0.4, shareCiteModelsMin: 3, modelsRatio: 2 / 3 },
    agreed: { agreementModelsMin: 4, distinctTopBrandsMax: 2, modelsRatio: 2 / 3 },
  },
  // '얼마로' 비용 축 — 무료(직접 발행·공식 문서) / 협의(제휴·기고·PR, 외부 비용 별도)
  cost: {
    freeKeys: ['publish', 'official'],
    negotiatedKeys: ['partner', 'pr', 'outreach'],
  },
};

/** 질문 판결 임계치를 AI 수(n)에 맞춰 계산합니다(6곳 기준 4곳). */
export function questionVerdictThresholds(nModels = 6) {
  const r = DECISION_RULES.verdict;
  const n = nModels || 6;
  return {
    n,
    concentratedModelsMin: Math.max(r.concentrated.citeModelsMin, Math.ceil(n * r.concentrated.modelsRatio)),
    concentratedShareMin: r.concentrated.shareMin,
    concentratedShareModelsMin: r.concentrated.shareCiteModelsMin,
    agreedModelsMin: Math.max(r.agreed.agreementModelsMin, Math.ceil(n * r.agreed.modelsRatio)),
    agreedDistinctMax: r.agreed.distinctTopBrandsMax,
  };
}

/** 원문 통계(stats)로 질문 판결 코드를 계산합니다 — 브라우저(live)와 검증 스크립트가 같은 규칙을 씁니다. */
export function questionVerdictCode(stats) {
  const n = stats?.models_total || 6;
  const t = questionVerdictThresholds(n);
  const td = stats?.top_domain;
  if (td && ((td.models ?? 0) >= t.concentratedModelsMin || ((td.share ?? 0) >= t.concentratedShareMin && (td.models ?? 0) >= t.concentratedShareModelsMin))) {
    return 'concentrated';
  }
  if ((stats?.agreement_models ?? 0) >= t.agreedModelsMin && (stats?.distinct_top_brands ?? 99) <= t.agreedDistinctMax) {
    return 'agreed';
  }
  return 'split';
}

/** 결론 카드·판정 기준 패널에 한 줄로 표시하는 출처/성격 고지. */
export const RULE_NOTE = '빈틈·틈·굳어진 판과 질문 판결은 GeoScope 규칙 판정이며 GenRank.com 공식 의견이 아닙니다.';

/** '얼마로' 칸 보조 문구 — 실제 견적 금액이 없는 행동 유형 표기임을 드러냅니다. */
export const COST_SUB = '실제 견적 아님';

/** 비용 축의 뜻(판정 기준 패널·공략 출처 안내에서 사용). */
export const COST_NOTE =
  '무료 = 직접 발행·공식 문서 직접 정비 / 협의 = 입점·리뷰 제휴·PR·기사 기고·기고·제휴 문의(외부 비용 별도). 실제 견적 금액은 제공하지 않습니다 — GenRank.com 데이터에 비용 정보가 없습니다.';

/** 측정 주(일요일 시작)의 마지막 날 — 다음 주간 순위가 측정되기 전 마감일(토요일). */
export function deadlineOf(weekStart) {
  if (!weekStart) return { date: '—', dow: '', label: '이번 주', iso: null };
  const [y, m, d] = weekStart.split('-').map(Number);
  const end = new Date(Date.UTC(y, m - 1, d) + 6 * 86400000);
  const mm = String(end.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(end.getUTCDate()).padStart(2, '0');
  const dow = DOW[end.getUTCDay()];
  return {
    date: `${mm}-${dd}`,
    dow,
    label: `${mm}-${dd}(${dow})`,
    iso: `${end.getUTCFullYear()}-${mm}-${dd}`,
  };
}

/* ---------- 행동 유형(비용) — classifyDomainAction의 한국어 태그를 키로 ---------- */

export const ACTION_COST = {
  publish: '무료 — 직접 발행',
  partner: '협의 — 입점·리뷰 제휴',
  pr: '협의 — PR·기사 기고',
  outreach: '협의 — 기고·제휴 문의',
  official: '무료 — 공식 문서 직접 정비',
};

export const ACTION_SHORT = {
  publish: '직접 발행',
  partner: '제휴 협의',
  pr: 'PR 협의',
  outreach: '기고·제휴',
  official: '직접 정비',
};

export function actionKeyOf(tag) {
  const t = String(tag || '');
  if (t === '직접 발행 가능') return 'publish';
  if (t === '입점·리뷰 제휴') return 'partner';
  if (t === 'PR·기사 기고') return 'pr';
  if (t === '기고·제휴 문의') return 'outreach';
  return 'official';
}

function hostOf(domain) {
  return String(domain || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/.*$/, '')
    .replace(/^www\./, '');
}

const VIDEO_HOSTS = ['youtube.com', 'instagram.com', 'tiktok.com', 'threads.net', 'facebook.com'];
const COMMUNITY_HOSTS = ['cafe.naver.com', 'dcinside.com', 'clien.net', 'reddit.com', 'kin.naver.com', 'a-ha.io'];
const BLOG_HOSTS = ['blog.naver.com', 'tistory.com', 'brunch.co.kr', 'velog.io', 'note.com', 'medium.com', 'wordpress.com', 'blogspot.com', 'github.io'];
const matchHost = (host, list) => list.some((d) => host === d || host.endsWith(`.${d}`));

/** 그 출처에 오늘 올릴 수 있는 가장 작은 단위의 콘텐츠 1건. */
export function contentFor(domain, actionKey) {
  const host = hostOf(domain);
  if (actionKey === 'publish') {
    if (matchHost(host, VIDEO_HOSTS)) return '비교·순위 영상 1건';
    if (matchHost(host, COMMUNITY_HOSTS)) return '비교·후기 글 1건';
    if (matchHost(host, BLOG_HOSTS) || /^blog\./.test(host) || /\.blog\./.test(host)) return '비교·순위 글 1건';
    return '비교 글 1건';
  }
  if (actionKey === 'partner') return '입점·리뷰 등록 1건';
  if (actionKey === 'pr') return '기고·보도자료 1건';
  if (actionKey === 'outreach') return '기고·제휴 문의 1건';
  return '공식 스펙·FAQ 정비 1건';
}

/* ---------- 상태 판정: 빈틈 / 틈 / 굳어진 판 ---------- */

/**
 * distinctLeaders = AI 6곳이 각각 1순위로 꼽은 서로 다른 브랜드 수.
 *  - 4종 이상이거나 의견 일치가 70 미만이면 "빈틈"(아직 누구 편도 아님)
 *  - 2~3종이거나 1위가 6곳 모두에게서 1순위가 아니거나 출처가 분산(쏠림 800 미만)이면 "틈"
 *  - 그 외에는 "굳어진 판"
 */
export function classifyStatus(matrix, citations) {
  const R = DECISION_RULES.status;
  const distinctLeaders = new Set(
    (matrix.perSurface || [])
      .map((p) => p.leader?.id || p.leader?.slug || p.leader?.name)
      .filter(Boolean),
  ).size;
  const leaderRow = matrix.rows.find((r) => r.rank === 1) || matrix.rows[0] || null;
  const leaderMent = leaderRow?.mentionedModels ?? 0;
  const hhi = citations?.hhi ?? 0;
  let status = 'hold';
  if (
    distinctLeaders >= R.gap.distinctLeadersMin ||
    matrix.consensus < R.gap.consensusBelow ||
    (leaderMent > 0 && leaderMent <= R.gap.leaderCoverageMax)
  ) {
    status = 'gap';
  } else if (
    distinctLeaders >= R.edge.distinctLeadersMin ||
    (leaderMent > 0 && leaderMent <= R.edge.leaderCoverageMax) ||
    hhi < R.edge.hhiBelow
  ) {
    status = 'edge';
  }
  return {
    status,
    label: status === 'gap' ? '빈틈' : status === 'edge' ? '틈' : '굳어진 판',
    distinctLeaders,
    leaderMent,
    hhi,
  };
}

/* ---------- 카테고리 결론 ---------- */

export function buildCategoryDecision({ snap, matrix, citations, momentum }) {
  const week = snap?.week_start || null;
  const dl = deadlineOf(week);
  const gap = classifyStatus(matrix, citations);
  const cons = consensusLabel(matrix.consensus);
  const leaderRow = matrix.rows.find((r) => r.rank === 1) || matrix.rows[0] || null;
  const leaderName = leaderRow?.name || momentum?.leader?.name || '1위 브랜드';
  const leaderMent = gap.leaderMent;
  const nModels = matrix.n || matrix.surfaces?.length || 6;

  // 오늘의 출처 = 이번 주 인용 비중 1위 도메인(domains[0], 응답 수 내림차순) —
  // '지금 먼저 공략할 출처 TOP 3'의 1번 카드와 같은 출처다.
  const source = citations.domains?.[0] || citations.crossModel?.[0] || null;
  const crossSource = citations.crossModel?.[0] || null;
  const actionTag = source ? classifyDomainAction(source.domain, source.type) : ACTION_SHORT.publish;
  const actionKey = actionKeyOf(actionTag);
  const content = source ? contentFor(source.domain, actionKey) : '비교 글 1건';
  const cost = ACTION_COST[actionKey];
  const costShort = ACTION_SHORT[actionKey];
  const domain = source?.domain || '핵심 출처';
  const shareTop = citations.domains?.[0] || null;
  const div = matrix.mostDivergent?.[0] || null;
  const riser = momentum?.risers?.[0] || null;

  // 1) 결론 문장 — 누가·무엇을·얼마로·언제까지.
  const R = DECISION_RULES.status;
  const N = DECISION_RULES.narrative;
  let lead = '';
  if (gap.status === 'gap') {
    if (gap.distinctLeaders >= R.gap.distinctLeadersMin) {
      lead = `AI 6곳이 1순위로 꼽은 브랜드가 ${gap.distinctLeaders}종 — 아직 빈틈입니다.`;
    } else if (matrix.consensus < N.consensusVeryLowBelow) {
      lead = `AI 6곳의 추천이 제각각입니다(${Math.round(matrix.consensus)}/100) — 아직 빈틈입니다.`;
    } else if (div && div.range >= N.divergentRangeMinPp) {
      lead = `가장 갈리는 브랜드는 ${div.name} — ${div.best.short} ${fmtPct(div.max)} ↔ ${div.worst.short} ${fmtPct(div.min)}(${fmtPp(div.range, 0)}), 아직 빈틈입니다.`;
    } else if (gap.distinctLeaders >= R.edge.distinctLeadersMin) {
      lead = `AI 6곳의 1순위가 ${gap.distinctLeaders}종으로 갈립니다 — 아직 빈틈입니다.`;
    } else if (div) {
      lead = `가장 갈리는 브랜드 ${div.name}${iGa(div.name)} AI 6곳에서 ${fmtPp(div.range, 0)} 갈립니다 — 아직 빈틈입니다.`;
    } else {
      lead = `AI 6곳의 추천이 ${cons.text}(${Math.round(matrix.consensus)}/100) — 아직 빈틈입니다.`;
    }
  } else if (gap.status === 'edge') {
    if (leaderMent > 0 && leaderMent <= R.edge.leaderCoverageMax - 1) {
      lead = `1위는 ${leaderName}. AI 6곳 중 ${leaderMent}곳에서만 1순위입니다 — 틈이 있습니다.`;
    } else if (gap.distinctLeaders >= R.edge.distinctLeadersMin) {
      lead = `1위는 ${leaderName}. AI 6곳의 1순위가 ${gap.distinctLeaders}종으로 갈립니다 — 틈이 있습니다.`;
    } else {
      lead = `1위는 ${leaderName}. 상위 3곳 출처가 ${fmtPct(citations.top3Share, 0)}에 그칩니다 — 틈이 있습니다.`;
    }
  } else {
    lead = `1위는 ${leaderName}. AI 6곳 모두에서 1위인데도, ${domain}${eul(domain)} 인용한 AI는 ${source?.citeModels ?? 0}곳뿐입니다.`;
  }
  const act = source
    ? `오늘 ${domain}에 ${content}(${costShort}) — 이번 주 ${dl.label}까지.`
    : `인용 출처 데이터가 아직 없어 오늘의 출처를 정하지 못했습니다 — 다음 동기화를 기울여 주세요.`;
  const sentence = `${lead} ${act}`;

  // 2) 네 가지 사실 — 누가 / 무엇을 / 얼마로 / 언제까지.
  const whoValue =
    gap.status === 'gap' && gap.distinctLeaders >= R.gap.distinctLeadersMin
      ? `아직 없음 · 1순위 ${gap.distinctLeaders}종`
      : leaderName;
  const whoSub =
    gap.status === 'gap' && gap.distinctLeaders >= R.gap.distinctLeadersMin
      ? `1위 브랜드 ${leaderName} · AI ${leaderMent}/${nModels}곳 1순위`
      : `이번 주 1위 · AI ${leaderMent}/${nModels}곳 1순위`;
  const facts = {
    who: { key: 'who', label: '누가', value: whoValue, sub: whoSub },
    what: {
      key: 'what',
      label: '무엇을',
      value: source ? `${domain}에 ${content}` : '출처 데이터 없음',
      sub: source ? `${typeLabel(source.type)} · AI ${source.citeModels}/${nModels}곳 인용 · ${fmtPct(source.share, 1)}` : '',
    },
    cost: { key: 'cost', label: '얼마로', value: source ? cost : '—', sub: source ? COST_SUB : '' },
    deadline: { key: 'deadline', label: '언제까지', value: dl.label, sub: '다음 주간 순위 발표 전' },
  };

  // 3) 핵심 근거 3개.
  const evidence = [];

  evidence.push({
    kind: 'gap',
    tag: '근거 1 · 빈틈',
    title: gap.status === 'gap' ? 'AI 6곳의 1순위가 아직 갈립니다' : gap.status === 'edge' ? '1위는 있지만 판이 열려 있습니다' : '1위는 굳었지만 인용은 열려 있습니다',
    value: `${Math.round(matrix.consensus)}`,
    unit: '/100',
    valueNote: `의견 일치 · ${cons.text}`,
    body: div
      ? `가장 갈리는 브랜드는 ${div.name} — ${div.best.short} ${fmtPct(div.max)} ↔ ${div.worst.short} ${fmtPct(div.min)} (${fmtPp(div.range, 0)}). 1위 ${leaderName} — AI ${nModels}곳 중 ${leaderMent}곳에서 1순위입니다.`
      : `1위 ${leaderName} — AI ${nModels}곳 중 ${leaderMent}곳에서 1순위입니다.`,
    // 두 AI의 언급률 미니 바
    bars: div
      ? [
          { label: div.best.short, rate: div.best.rate, kind: 'high' },
          { label: div.worst.short, rate: div.worst.rate, kind: 'low' },
        ]
      : [],
  });

  evidence.push({
    kind: 'source',
    tag: '근거 2 · 핵심 출처',
    title: 'AI 6곳의 답을 떠받치는 출처',
    value: domain,
    valueNote: source ? `AI ${source.citeModels}/${nModels}곳 인용 · 인용 비중 ${fmtPct(source.share, 1)}` : '',
    body: source
      ? `${typeLabel(source.type)} · 응답 ${fmtInt(source.responses)}건.${
          crossSource && crossSource.domain !== domain
            ? ` AI 6곳 중 ${crossSource.citeModels}곳이 동시에 인용하는 핵심 출처는 ${crossSource.domain}(${fmtPct(crossSource.share, 1)})입니다.`
            : ''
        }`
      : '인용 출처 데이터가 없습니다.',
    actionTag,
    actionKey,
    topUrl: source?.urls?.[0] || null,
    sourceDomain: source?.domain || null,
    share: source?.share ?? 0,
  });

  evidence.push({
    kind: 'field',
    tag: '근거 3 · 출처 지형',
    title: citations.hhiLevel?.tone === 'good' ? '아직 한 곳이 답을 독점하지 못했습니다' : citations.hhiLevel?.text === '한쪽 집중' ? '한쪽으로 쏠리고 있습니다' : '소수 출처가 답을 쥐고 있습니다',
    value: fmtInt(citations.hhi),
    unit: '/10,000',
    valueNote: `출처 쏠림 · ${citations.hhiLevel?.text || '—'}`,
    body: `상위 3곳이 전체 인용의 ${fmtPct(citations.top3Share, 1)}${riser ? ` · 이번 주 가장 많이 오른 브랜드는 ${riser.name} (${riser.previous_rank}위 → ${riser.rank}위, ▲${riser.delta})` : ''}.`,
    // 상위 3곳 점유율 스택
    segments: (citations.domains || []).slice(0, 3).map((d) => ({ domain: d.domain, share: d.share })),
    top3Share: citations.top3Share,
  });

  return {
    week,
    deadline: dl,
    status: gap.status,
    statusLabel: gap.label,
    distinctLeaders: gap.distinctLeaders,
    leader: {
      name: leaderName,
      mentionedModels: leaderMent,
      rank: leaderRow?.rank ?? null,
    },
    consensus: { score: Math.round(matrix.consensus), text: cons.text, tone: cons.tone },
    divergent: div
      ? {
          name: div.name,
          range: div.range,
          best: { short: div.best.short, rate: div.max },
          worst: { short: div.worst.short, rate: div.min },
        }
      : null,
    source: source
      ? {
          domain: source.domain,
          type: source.type,
          typeLabel: typeLabel(source.type),
          share: source.share,
          citeModels: source.citeModels,
          responses: source.responses,
          actionTag,
          actionKey,
          content,
          cost,
          costShort,
          topUrl: source.urls?.[0] || null,
        }
      : null,
    hhi: { value: citations.hhi, text: citations.hhiLevel?.text, tone: citations.hhiLevel?.tone },
    top3Share: citations.top3Share,
    sentence,
    facts,
    evidence,
    // 카드용 짧은 결론
    short: `${domain}에 ${content} — AI ${source?.citeModels ?? 0}/${nModels}곳 인용`,
    actionLine: `오늘 ${domain}에 ${content}(${costShort}) — 이번 주 ${dl.label}까지.`,
    nModels,
  };
}

/* ---------- 질문(대질) 결론 ---------- */

function topDomainFromStats(stats) {
  const td = stats?.top_domain;
  if (td?.domain) return td;
  const d = (stats?.domains || [])[0];
  if (!d) return null;
  return { domain: d.domain, models: d.models, citations: d.citations, share: d.share, urls: d.urls || [] };
}

export function domainTypeInQuestion(question, domain) {
  for (const r of question?.responses || []) {
    for (const c of r.citations || []) {
      if (c.domain === domain && c.type) return c.type;
    }
  }
  return '';
}

export function buildQuestionDecision({ question, weekStart }) {
  const stats = question?.stats || {};
  const verdict = question?.verdict || {};
  const dl = deadlineOf(weekStart || question?.week_start);
  const nModels = stats.models_total || 6;
  const td = topDomainFromStats(stats);
  const domain = td?.domain || null;
  const domainType = domain ? td.type || domainTypeInQuestion(question, domain) : '';
  const actionTag = domain ? classifyDomainAction(domain, domainType) : '직접 발행 가능';
  const actionKey = actionKeyOf(actionTag);
  const content = domain ? contentFor(domain, actionKey) : '비교 글 1건';
  const cost = ACTION_COST[actionKey];
  const costShort = ACTION_SHORT[actionKey];
  const code = verdict.code || 'split';
  const distinct = stats.distinct_top_brands ?? null;
  const agreement = stats.agreement_models ?? null;
  const plurality = stats.plurality_brand || null;

  let lead;
  if (code === 'split') {
    lead = `AI ${nModels}곳이 1순위로 꼽은 브랜드가 ${distinct ?? '여러'}종 — 이 질문은 아직 빈틈입니다.`;
  } else if (code === 'concentrated') {
    lead = `AI ${nModels}곳 중 ${td?.models ?? 0}곳이 ${domain}${eul(domain)} 인용했습니다 — 이 질문의 답은 이 출처가 쥐고 있습니다.`;
  } else {
    lead = `AI ${nModels}곳 중 ${agreement ?? 0}곳이 1순위로 꼽은 브랜드는 ${plurality || '같은 브랜드'}입니다.`;
  }
  const act = domain ? `오늘 ${domain}에 ${content}(${costShort}) — 이번 주 ${dl.label}까지.` : '';
  const sentence = act ? `${lead} ${act}` : lead;

  const facts = {
    who: {
      label: '누가',
      value: code === 'split' ? `아직 없음 · 1순위 ${distinct ?? '—'}종` : plurality || '—',
      sub:
        code === 'split'
          ? (agreement ?? 0) <= 1
            ? `AI ${nModels}곳이 서로 다른 ${distinct ?? '—'}개 브랜드를 1순위로`
            : `AI ${nModels}곳 중 최다 지지 ${agreement}곳`
          : `AI ${agreement ?? 0}/${nModels}곳 1순위`,
    },
    what: {
      label: '무엇을',
      value: domain ? `${domain}에 ${content}` : '—',
      sub: td ? `이 질문 인용 ${fmtInt(td.citations ?? 0)}건 · AI ${td.models ?? 0}/${nModels}곳` : '',
    },
    cost: { label: '얼마로', value: cost, sub: COST_SUB },
    deadline: { label: '언제까지', value: dl.label, sub: '다음 주간 순위 발표 전' },
  };

  return {
    code,
    label: verdict.label || '',
    tone: verdict.tone || 'warn',
    line1: verdict.line1 || '',
    line2: verdict.line2 || '',
    deadline: dl,
    domain,
    content,
    cost,
    costShort,
    actionTag,
    actionKey,
    sentence,
    facts,
    topUrl: td?.urls?.[0] || null,
    metrics: {
      nModels,
      distinct,
      agreement,
      plurality,
      citations: stats.total_citations ?? null,
      domains: stats.unique_domains ?? null,
    },
  };
}

/* ---------- 브랜드 결론 ---------- */

export function buildBrandDecision({ snap, brand, insights, citations }) {
  if (!brand || !insights?.row) return null;
  const row = insights.row;
  const week = snap?.week_start || null;
  const dl = deadlineOf(week);
  const weakest = insights.weakest;
  const strongest = insights.strongest;
  const benchName = insights.benchmarkName;
  const benchKind = insights.benchmarkKind;
  const domains = (insights.benchmarkDomains || []).map((d) => d.domain);
  const domain = domains[0] || null;
  const actionTag = domain ? classifyDomainAction(domain, (insights.benchmarkDomains || [])[0]?.type || '') : ACTION_SHORT.publish;
  const actionKey = actionKeyOf(actionTag);
  const content = domain ? contentFor(domain, actionKey) : '비교 글 1건';
  const cost = ACTION_COST[actionKey];
  const costShort = ACTION_SHORT[actionKey];
  const rank = brand.rank ?? row.rank;
  const nModels = insights.aiRows?.length || 6;
  const benchLabel = benchKind === 'leader' ? `1위 ${benchName}` : benchKind === 'rival' ? `경쟁사 ${benchName}` : benchKind === 'runnerup' ? `2위 ${benchName}` : benchName || '';
  const domList = domains.length > 1 ? `${domains.slice(0, 3).join(' · ')}` : domain;

  let lead;
  if (weakest && benchName) {
    const gap = weakest.gap != null ? `${weakest.gap >= 0 ? '+' : '−'}${Math.abs(weakest.gap * 100).toFixed(1)}%p` : '';
    lead = `${brand.name}, AI ${nModels}곳 중 ${row.mentionedModels}곳에서 언급되지만 ${weakest.short}에서는 ${fmtPct(weakest.rate, 1)}(${benchLabel} 대비 ${gap})로 가장 약합니다.`;
  } else {
    lead = `${brand.name}, AI ${nModels}곳 중 ${row.mentionedModels}곳에서 언급 — 종합 언급률 ${fmtPct(row.totalRate, 1)}입니다.`;
  }
  const act = domain
    ? `오늘 ${domain}에 비교·대안 페이지(${costShort}) — 이번 주 ${dl.label}까지.`
    : '';
  const sentence = act ? `${lead} ${act}` : lead;

  const facts = {
    who: { label: '누가', value: `${rank}위 ${brand.name}`, sub: `AI ${row.mentionedModels}/${nModels}곳 언급 · ${fmtPct(row.totalRate, 1)}` },
    what: {
      label: '무엇을',
      value: domain ? `${domain}에 비교·대안 페이지` : '—',
      sub: domain
        ? `${insights.domainSource === 'competitor' && benchName ? `${benchName} 언급 답변에 인용된 사이트` : '이 카테고리 상위 인용 사이트'}${domains.length > 1 ? ` ${domains.slice(0, 3).join(' · ')}` : ''}`
        : '',
    },
    cost: { label: '얼마로', value: cost, sub: COST_SUB },
    deadline: { label: '언제까지', value: dl.label, sub: '다음 주간 순위 발표 전' },
  };

  return {
    deadline: dl,
    sentence,
    facts,
    weakest: weakest ? { short: weakest.short, rate: weakest.rate, gap: weakest.gap } : null,
    strongest: strongest ? { short: strongest.short, rate: strongest.rate } : null,
    domains,
    domain,
    content,
    actionTag,
    actionKey,
    benchName,
    benchLabel,
    actionLine: domain
      ? `경쟁사 ${benchName || ''} 언급 답변의 ${domains.join(', ')}에 비교·대안형 페이지를 먼저 올리세요.`.replace('경쟁사  언급', '상위 인용')
      : '',
  };
}

/* ---------- 홈 하이라이트 결론(질문 하나 + 카테고리명) ---------- */

export function buildHighlightDecision({ highlight, question, weekStart }) {
  if (!highlight) return null;
  const week = question?.week_start || weekStart || null;
  const dl = deadlineOf(week);
  const q = buildQuestionDecision({ question, weekStart: week });
  const nModels = q.metrics.nModels;
  const code = highlight.type;
  const cat = highlight.category_name || '';
  const qt = highlight.question_text || '';
  const domain = q.domain;

  let lead;
  if (code === 'split') {
    lead = `‘${qt}’ — AI ${nModels}곳이 1순위로 꼽은 브랜드가 ${q.metrics.distinct ?? 6}종으로 갈렸습니다.`;
  } else if (code === 'concentration') {
    lead = `‘${qt}’ — AI ${nModels}곳 중 ${question?.stats?.top_domain?.models ?? 0}곳이 ${domain}${eul(domain)} 인용하는 핵심 출처가 있습니다.`;
  } else {
    lead = `‘${qt}’ — 주간 1위 ${q.metrics.plurality ? '와 다른 브랜드' : ''}가 이 답변에서는 ${nModels}곳 중 ${nModels - (q.metrics.agreement ?? 0)}곳에게 언급되지 않았습니다.`;
  }
  const act = domain ? `오늘 ${domain}에 ${q.content}(${q.costShort}) — 이번 주 ${dl.label}까지.` : '';
  // upset은 원문 headline(예: 주간 1위 컬리, 0/6곳 언급)을 그대로 결론의 앞줄로 쓰는 편이 정확합니다.
  const leadLine = code === 'upset' ? `${highlight.headline}.` : lead;
  const sentence = act ? `${leadLine} ${act}` : leadLine;

  return {
    ...q,
    type: code,
    typeLabel: highlight.type_label,
    categoryName: cat,
    categoryKey: highlight.key,
    questionSlug: highlight.question_slug,
    questionText: qt,
    headline: highlight.headline,
    detail: highlight.detail,
    metric: highlight.metric,
    metricUnit: highlight.metric_unit,
    metricLabel: highlight.metric_label,
    kicker: highlight.kicker,
    deadline: dl,
    sentence,
    actionLine: act,
    // 홈 카드용 짧은 행동 문장
    cardAction: domain ? `${domain}에 ${q.content} · ${q.actionTag}` : '',
  };
}

/* ---------- 주간 요약(42개 카테고리 집계) ---------- */

export function summarizeBriefing(categoryDecisions) {
  const list = (categoryDecisions || []).filter(Boolean);
  const gap = list.filter((d) => d.status === 'gap').length;
  const edge = list.filter((d) => d.status === 'edge').length;
  const hold = list.filter((d) => d.status === 'hold').length;
  const counts = new Map();
  for (const d of list) {
    const dom = d.source?.domain;
    if (!dom) continue;
    if (!counts.has(dom)) counts.set(dom, { domain: dom, count: 0, actionKey: d.source.actionKey, actionTag: d.source.actionTag });
    counts.get(dom).count += 1;
  }
  const topSources = [...counts.values()].sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
  const top = topSources[0] || null;
  const total = list.length || 1;
  const costText = top ? (top.actionKey === 'publish' ? '직접 발행(무료)' : top.actionTag) : '';
  const line =
    top && top.count >= Math.ceil(total / 2)
      ? `42개 카테고리 중 ${gap}곳이 빈틈 — ${top.count}/${total}곳의 1순위 공략처는 ${top.domain}, ${costText}입니다.`
      : `42개 카테고리 중 ${gap}곳이 빈틈, ${edge}곳이 틈입니다.`;
  return { total: list.length, gap, edge, hold, topSources: topSources.slice(0, 6), line };
}
