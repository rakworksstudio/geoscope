import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fmtPct, fmtInt, externalUrl, safeHttpUrl, classifyDomainAction } from '../lib/format.js';
import { typeLabel, consensusLabel, summaryInsights } from '../lib/metrics.js';
import { categoryHash } from '../lib/hooks.js';
import { WithDomains } from './common.jsx';

const AI_COLORS = ['#1d4ed8', '#1d4ed8', '#1d4ed8', '#1d4ed8', '#1d4ed8', '#1d4ed8'];
const AI_SOFT = ['#eff6ff', '#eff6ff', '#eff6ff', '#eff6ff', '#eff6ff', '#eff6ff'];
const SOURCE_COLORS = ['#111827', '#4b5563', '#9ca3af'];

function consensusStatus(tone) {
  return tone === 'good' ? 'good' : tone === 'warn' ? 'warn' : 'purple';
}

/** 인라인 마이크로 바 폭(0~100). 실제 비율을 그대로 시각 무게로 옮긴다. */
function microPct(value) {
  const v = Number(value);
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, v));
}

function IconCategory() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true">
      <rect x="4" y="4" width="16" height="16" rx="4" />
      <path d="M8 9h8M8 13h8M8 17h5" strokeLinecap="round" />
    </svg>
  );
}

function IconSource() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <path d="M4 12h16M12 4c2.4 2.2 3.6 5 3.6 8s-1.2 5.8-3.6 8c-2.4-2.2-3.6-5-3.6-8S9.6 6.2 12 4Z" />
    </svg>
  );
}

function IconTarget() {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="4" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

/** Desktop (horizontal) bezier: right output port → left input port. */
function flowPath(a, b) {
  if (!a || !b) return '';
  const c = Math.max(16, Math.abs(b.x - a.x) * 0.5 + 12);
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${(a.x + c).toFixed(1)} ${a.y.toFixed(1)}, ${(b.x - c).toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

/** Mobile (vertical) compact connector: short S-curve living in the gutter between two stages. */
function flowPathStacked(a, b) {
  if (!a || !b) return '';
  const dy = Math.abs(b.y - a.y);
  const c = Math.max(6, Math.min(18, dy * 0.5));
  return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${a.x.toFixed(1)} ${(a.y + c).toFixed(1)}, ${b.x.toFixed(1)} ${(b.y - c).toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
}

/**
 * n8n 스타일 인터랙티브 노드-플로우 (v6.2 컴팩트 + 2계층 Progressive Disclosure).
 * 1계층 = 1~3줄 미니 노드(이름 + 핵심 수치 + 상태등).
 * 2계층 = 노드 클릭 시 파이프라인 아래 인라인 인스펙터가 즉시 열려 세부 정보·링크를 제공.
 * 데스크톱은 4열 가로 배치, 모바일(≤900px)은 Stage 2만 2열×3행으로 접힌 세로 배치.
 */
export default function FlowPipeline({ snap, matrix, citations, qdoc = null, questionCount = null, onOpenBrand = null }) {
  const insights = useMemo(() => summaryInsights({ matrix, citations }), [matrix, citations]);
  const nModels = matrix.n || matrix.surfaces?.length || 6;
  // 전략가 관점: 가장 많은 AI가 '동시에' 인용하는 도메인 1곳이 최우선 급소.
  // (AI 6곳 중 몇 곳이 그 도메인을 cited했는지 = citeModels 최대, 동률이면 응답 수 최대)
  const choke = useMemo(() => {
    const cross = citations.crossModel || [];
    if (cross.length) return cross[0];
    return (citations.domains || [])[0] || null;
  }, [citations]);
  const canvasRef = useRef(null);
  const [paths, setPaths] = useState({});
  const [pinned, setPinned] = useState(null);
  const [hovered, setHovered] = useState(null);
  const active = hovered || pinned;

  useEffect(() => {
    setPinned(null);
    setHovered(null);
  }, [snap.key]);

  const aiNodes = useMemo(() => {
    return (matrix.perSurface || []).map((ps, i) => {
      const surface = ps.surface || matrix.surfaces[i] || {};
      const leader = ps.leader;
      const cell = leader?.cells?.[ps.index] ?? null;
      const rate = cell?.rate ?? 0;
      const perModel = citations.perModelTop?.[ps.index] || null;
      const ans = (citations.answers || []).find((a) => a.model_id === surface.model_id);
      const topList = (perModel?.top || []).slice(0, 3);
      const topDomains = topList.map((t) => t.domain);
      const domDoc = topDomains[0] ? (citations.domains || []).find((d) => d.domain === topDomains[0]) : null;
      const repUrl = domDoc?.urls?.[0] || null;
      const qResp = qdoc?.questions?.[0]?.responses?.find((r) => r.model_id === surface.model_id) || null;
      return {
        index: i,
        modelId: surface.model_id,
        name: surface.short || ps.surface?.name || `AI ${i + 1}`,
        fullLabel: surface.label || surface.name || '',
        leaderName: leader?.name || '—',
        leaderSlug: leader?.slug || null,
        rate,
        mentions: cell?.mentions ?? 0,
        trials: cell?.trials ?? 0,
        citationsCount: perModel?.totalResponses ?? 0,
        topDomains,
        topList,
        repUrl,
        answered: ans?.answers ?? null,
        citedAnswers: ans?.cited_answers ?? null,
        responseText: qResp?.response_text || '',
        weightPct: surface.weightPct ?? null,
        status: rate >= 0.3 ? 'good' : rate >= 0.15 ? 'warn' : 'purple',
      };
    });
  }, [matrix, citations, qdoc]);

  const sourceNodes = useMemo(() => {
    return (citations.domains || []).slice(0, 3).map((d, j) => {
      const aiLinks = (matrix.surfaces || [])
        .map((s, i) => {
          const bm = d.byModelMap?.get ? d.byModelMap.get(s.model_id) : null;
          return { index: i, responses: bm?.responses || 0 };
        })
        .filter((x) => x.responses > 0);
      const typeText = typeLabel(d.type || '');
      const citeModels = d.citeModels ?? aiLinks.length;
      const urls = (d.urls || []).slice(0, 3);
      const actionTag = classifyDomainAction(d.domain, d.type || '');
      return {
        index: j,
        domain: d.domain,
        share: d.share ?? 0,
        responses: d.responses ?? 0,
        citeModels,
        type: d.type || '',
        typeText,
        actionTag,
        urls,
        topUrl: urls[0] || null,
        aiLinks,
        status: citeModels >= 4 ? 'good' : citeModels >= 3 ? 'warn' : 'purple',
        tip:
          j === 0
            ? `${d.domain}은(는) AI ${citeModels}/${nModels}곳이 인용하는 ${typeText} 1순위 출처입니다. 이 도메인 안에서 비교·순위형 글을 먼저 올려 인용 비중을 굳히세요.`
            : `${d.domain}에 비교·순위형 글을 올려 AI ${citeModels}/${nModels}곳 답변에 함께 인용되는 자리를 먼저 잡으세요.`,
      };
    });
  }, [citations, matrix, nModels]);

  const aiLinkedSources = useMemo(
    () =>
      aiNodes.map((a) =>
        sourceNodes
          .filter((s) => s.aiLinks.some((l) => l.index === a.index))
          .map((s) => s.index),
      ),
    [aiNodes, sourceNodes],
  );

  const edgeDefs = useMemo(() => {
    const list = [];
    const maxWeight = Math.max(1, ...aiNodes.map((a) => a.weightPct || 10));
    aiNodes.forEach((a) => {
      const w = (a.weightPct || 10) / maxWeight;
      list.push({
        id: `root-ai-${a.index}`,
        from: 'root-out',
        to: `ai-${a.index}-in`,
        kind: 'root',
        ai: a.index,
        src: null,
        stroke: '#94a3b8',
        width: 1.5 + 1.7 * w,
        opacity: 0.42 + 0.26 * w,
        title: `질문 → ${a.name}`,
      });
    });
    const maxResp = Math.max(1, ...sourceNodes.flatMap((s) => s.aiLinks.map((l) => l.responses)));
    sourceNodes.forEach((s) => {
      s.aiLinks.forEach((l) => {
        const w = l.responses / maxResp;
        list.push({
          id: `ai-${l.index}-src-${s.index}`,
          from: `ai-${l.index}-out`,
          to: `src-${s.index}-in`,
          kind: 'cite',
          ai: l.index,
          src: s.index,
          stroke: SOURCE_COLORS[s.index % SOURCE_COLORS.length],
          width: 1.4 + 3.4 * w,
          opacity: 0.34 + 0.5 * w,
          title: `${aiNodes[l.index]?.name || 'AI'} → ${s.domain} · 인용 ${fmtInt(l.responses)}건`,
        });
      });
    });
    const topShare = sourceNodes[0]?.share || 1;
    sourceNodes.forEach((s) => {
      const w = s.share / topShare;
      list.push({
        id: `src-${s.index}-act`,
        from: `src-${s.index}-out`,
        to: 'action-in',
        kind: 'act',
        ai: null,
        src: s.index,
        stroke: SOURCE_COLORS[s.index % SOURCE_COLORS.length],
        width: 1.5 + 2.6 * w,
        opacity: 0.4 + 0.4 * w,
        title: `${s.domain} → 공략 액션 · 전체 인용 중 비중 ${fmtPct(s.share, 1)}`,
      });
    });
    return list.map((e, order) => ({ ...e, order }));
  }, [aiNodes, sourceNodes]);

  const measure = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const cr = canvas.getBoundingClientRect();
    const pts = {};
    canvas.querySelectorAll('[data-port]').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width && !r.height) return;
      pts[el.dataset.port] = { x: r.left + r.width / 2 - cr.left, y: r.top + r.height / 2 - cr.top };
    });
    const cols = canvas.querySelectorAll('.flow-col');
    const stacked = cols.length > 1 && cols[1].getBoundingClientRect().top > cols[0].getBoundingClientRect().top + 10;
    canvas.dataset.flowLayout = stacked ? 'vertical' : 'horizontal';

    let anchors = pts;
    if (stacked) {
      // 모바일: 노드 타일 사이를 가로지르지 않도록 단계 경계의 버스 앵커에서 팬 인/아웃.
      anchors = {};
      const blockRect = (sel) => {
        const rs = [...canvas.querySelectorAll(sel)].map((el) => el.getBoundingClientRect());
        if (!rs.length) return null;
        const left = Math.min(...rs.map((r) => r.left)) - cr.left;
        const right = Math.max(...rs.map((r) => r.right)) - cr.left;
        const top = Math.min(...rs.map((r) => r.top)) - cr.top;
        const bottom = Math.max(...rs.map((r) => r.bottom)) - cr.top;
        return { left, right, top, bottom, cx: (left + right) / 2, w: right - left };
      };
      const rootR = blockRect('[data-flow-node="root"]');
      const aiR = blockRect('[data-flow-node^="ai-"]');
      const srcR = blockRect('[data-flow-node^="source-"]');
      const actR = blockRect('[data-flow-node="action"]');
      if (rootR) anchors['root-out'] = { x: rootR.cx, y: rootR.bottom };
      if (aiR) {
        aiNodes.forEach((_, i) => {
          const x = aiR.left + (aiR.w * (i + 0.5)) / Math.max(1, aiNodes.length);
          anchors[`ai-${i}-in`] = { x, y: aiR.top };
          anchors[`ai-${i}-out`] = { x, y: aiR.bottom };
        });
      }
      if (srcR) {
        sourceNodes.forEach((_, j) => {
          const x = srcR.left + (srcR.w * (j + 0.5)) / Math.max(1, sourceNodes.length);
          anchors[`src-${j}-in`] = { x, y: srcR.top };
          anchors[`src-${j}-out`] = { x, y: srcR.bottom };
        });
      }
      if (actR) anchors['action-in'] = { x: actR.cx, y: actR.top };
    }

    const next = {};
    let any = false;
    edgeDefs.forEach((e) => {
      const a = anchors[e.from];
      const b = anchors[e.to];
      if (a && b) {
        next[e.id] = stacked ? flowPathStacked(a, b) : flowPath(a, b);
        any = true;
      }
    });
    setPaths(next);
    canvas.dataset.flowMeasured = any ? '1' : '0';
  }, [edgeDefs, aiNodes, sourceNodes]);

  useEffect(() => {
    let raf = 0;
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    schedule();
    const t1 = setTimeout(schedule, 120);
    const t2 = setTimeout(schedule, 420);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(schedule) : null;
    if (ro && canvasRef.current) ro.observe(canvasRef.current);
    window.addEventListener('resize', schedule);
    if (document.fonts?.ready) document.fonts.ready.then(schedule).catch(() => {});
    return () => {
      cancelAnimationFrame(raf);
      clearTimeout(t1);
      clearTimeout(t2);
      if (ro) ro.disconnect();
      window.removeEventListener('resize', schedule);
    };
  }, [measure]);

  const related = useMemo(() => {
    if (!active) return null;
    const ai = new Set();
    const src = new Set();
    let root = false;
    let action = false;
    if (active.kind === 'root') {
      aiNodes.forEach((a) => ai.add(a.index));
      sourceNodes.forEach((s) => src.add(s.index));
      root = true;
      action = true;
    } else if (active.kind === 'ai') {
      ai.add(active.index);
      (aiLinkedSources[active.index] || []).forEach((j) => src.add(j));
      root = true;
      if (src.has(0)) action = true;
    } else if (active.kind === 'source') {
      src.add(active.index);
      (sourceNodes[active.index]?.aiLinks || []).forEach((l) => ai.add(l.index));
      if (ai.size) root = true;
      action = true;
    } else if (active.kind === 'action') {
      sourceNodes.forEach((s) => src.add(s.index));
      action = true;
      (sourceNodes[0]?.aiLinks || []).forEach((l) => ai.add(l.index));
      if (ai.size) root = true;
    }
    return { ai, src, root, action };
  }, [active, aiNodes, sourceNodes, aiLinkedSources]);

  const edgeActive = (e) => {
    if (!active) return false;
    if (active.kind === 'root') return e.kind === 'root';
    if (active.kind === 'ai') return (e.kind === 'root' && e.ai === active.index) || (e.kind === 'cite' && e.ai === active.index);
    if (active.kind === 'source') return (e.kind === 'cite' && e.src === active.index) || (e.kind === 'act' && e.src === active.index) || (e.kind === 'root' && related.ai.has(e.ai));
    if (active.kind === 'action') return e.kind === 'act';
    return false;
  };

  const nodeState = (kind, index = null) => {
    if (!active) return 'normal';
    if (active.kind === kind && (active.index ?? null) === (index ?? null)) return 'active';
    let rel = false;
    if (kind === 'root') rel = !!related?.root;
    else if (kind === 'ai') rel = !!related?.ai?.has(index);
    else if (kind === 'source') rel = !!related?.src?.has(index);
    else if (kind === 'action') rel = !!related?.action;
    return rel ? 'related' : 'dim';
  };

  const nodeClass = (kind, index = null) => {
    const st = nodeState(kind, index);
    return `flow-node${st === 'active' ? ' is-active' : st === 'related' ? ' is-related' : st === 'dim' ? ' is-dim' : ''}`;
  };

  const isPinned = (kind, index = null) => !!pinned && pinned.kind === kind && (pinned.index ?? null) === (index ?? null);
  const togglePin = (node) => {
    setPinned((cur) => (cur && cur.kind === node.kind && (cur.index ?? null) === (node.index ?? null) ? null : node));
    setHovered(null);
  };
  const hoverProps = (node) => ({
    onMouseEnter: () => setHovered(node),
    onMouseLeave: () => setHovered((cur) => (cur && cur.kind === node.kind && (cur.index ?? null) === (node.index ?? null) ? null : cur)),
  });

  const consensus = consensusLabel(matrix.consensus);
  const rootStatus = consensusStatus(consensus.tone);
  const qCount = questionCount != null ? questionCount : qdoc?.questions?.length ?? null;
  const qSlug = qdoc?.questions?.[0]?.slug || null;
  const duelHref = categoryHash({ key: snap.key, tab: 'duel', question: qSlug });
  const topSource = sourceNodes[0] || null;
  const actionLine = useMemo(() => {
    const p = String(insights?.prescription || '');
    const first = p.split('. ')[0] || '';
    if (first) return first.endsWith('.') ? first : `${first}.`;
    return topSource ? `${topSource.domain}에 비교·순위형 글을 먼저 올리세요.` : '공략할 출처 데이터가 없습니다.';
  }, [insights, topSource]);
  const actionDomain = useMemo(() => {
    if (choke?.domain) return choke.domain;
    const m = String(insights?.prescription || '').match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i);
    return m?.[0] || topSource?.domain || '—';
  }, [choke, insights, topSource]);

  const panelKey = pinned ? (pinned.kind === 'ai' || pinned.kind === 'source' ? `${pinned.kind}-${pinned.index}` : pinned.kind) : 'none';
  const pinnedAi = pinned?.kind === 'ai' ? aiNodes[pinned.index] : null;
  const pinnedSource = pinned?.kind === 'source' ? sourceNodes[pinned.index] : null;
  const closeInspector = () => setPinned(null);

  return (
    <section className="panel v6-flow" data-section="flow-pipeline" data-flow-ready={Object.keys(paths).length ? '1' : '0'}>
      <div className="panel-head flow-head">
        <div>
          <h2 className="panel-title">질문 → AI 6곳 → 인용 출처 → 오늘의 공략</h2>
          <p className="panel-sub">
            노드를 클릭하면 근거와 원문이 아래에 열립니다. 선 굵기 = 실제 인용 비중.
          </p>
        </div>
        <div className="flow-status-legend" aria-label="상태 표시등">
          <span>
            <i className="flow-status is-good" /> 강한 노출·다수 인용
          </span>
          <span>
            <i className="flow-status is-warn" /> 보통
          </span>
          <span>
            <i className="flow-status is-purple" /> 약함·틈새
          </span>
        </div>
      </div>

      <div className="flow-canvas" data-flow-canvas="1" ref={canvasRef}>
        <svg className="flow-edges" width="100%" height="100%" aria-hidden="true">
          {edgeDefs.map((e) => {
            const d = paths[e.id];
            if (!d) return null;
            const isActiveEdge = edgeActive(e);
            const isDimEdge = !!active && !isActiveEdge;
            return (
              <g key={e.id}>
                <path
                  id={`flow-edge-path-${e.id}`}
                  data-flow-edge={e.id}
                  data-flow-kind={e.kind}
                  data-from={e.from}
                  data-to={e.to}
                  data-edge-active={isActiveEdge ? '1' : '0'}
                  className={`flow-edge flow-edge-${e.kind}${isActiveEdge ? ' is-active' : ''}${isDimEdge ? ' is-dim' : ''}`}
                  d={d}
                  fill="none"
                  stroke={e.stroke}
                  strokeWidth={e.width}
                  strokeOpacity={e.opacity}
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                >
                  <title>{e.title}</title>
                </path>
                {isActiveEdge && (
                  <circle className="flow-packet" r="2.4" fill={e.stroke} aria-hidden="true">
                    <animateMotion dur="1.4s" repeatCount="indefinite" path={d} keyPoints="0;1" keyTimes="0;1" calcMode="linear" />
                  </circle>
                )}
              </g>
            );
          })}
        </svg>

        <div className="flow-grid">
          {/* Stage 1 — category / questions */}
          <div className="flow-col flow-col-root">
            <div className="flow-col-label">
              <span>1</span>질문
            </div>
            <button
              type="button"
              className={nodeClass('root')}
              data-flow-node="root"
              data-flow-state={nodeState('root')}
              aria-pressed={isPinned('root')}
              onClick={() => togglePin({ kind: 'root', index: null })}
              {...hoverProps({ kind: 'root', index: null })}
            >
              <span className="flow-node-bar" style={{ background: '#111827' }} />
              <span className="flow-node-head">
                <span className="flow-node-icon" style={{ background: '#f4f4f5', color: '#111111' }}>
                  <IconCategory />
                </span>
                <span className="flow-node-kicker">질문</span>
                <i className={`flow-status is-${rootStatus}`} aria-hidden="true" />
                <span className="flow-chevron" aria-hidden="true">›</span>
              </span>
              <span className="flow-node-title">{snap.name_ko}</span>
              <span className="flow-node-meta">
                <span className="root-week">측정 주 {snap.week_start}</span>
                <span className="root-meta-rest">
                  질문 {qCount != null ? `${fmtInt(qCount)}개` : '—'} · 합의도 <b>{Math.round(matrix.consensus)}/100</b>
                </span>
                <span className="flow-micro" aria-hidden="true" data-flow-micro="consensus">
                  <i style={{ width: `${microPct(matrix.consensus)}%` }} />
                </span>
              </span>
              <span className="flow-port in" data-port="root-in" aria-hidden="true" />
              <span className="flow-port out" data-port="root-out" aria-hidden="true" />
            </button>
          </div>

          {/* Stage 2 — six AI nodes */}
          <div className="flow-col flow-col-ai">
            <div className="flow-col-label">
              <span>2</span>AI {nModels}곳
            </div>
            {aiNodes.map((a) => (
              <button
                key={a.modelId || a.index}
                type="button"
                className={`${nodeClass('ai', a.index)} flow-node-ai`}
                data-flow-node={`ai-${a.index}`}
                data-flow-state={nodeState('ai', a.index)}
                data-flow-ai={a.modelId}
                aria-pressed={isPinned('ai', a.index)}
                onClick={() => togglePin({ kind: 'ai', index: a.index })}
                {...hoverProps({ kind: 'ai', index: a.index })}
                title={`${a.name} · 1위 ${a.leaderName} ${fmtPct(a.rate, 1)} · 인용 ${fmtInt(a.citationsCount)}건`}
              >
                <span className="flow-node-bar" style={{ background: AI_COLORS[a.index % AI_COLORS.length] }} />
                <span className="flow-node-hero flow-node-ai-hero">
                  <span className="flow-rate" data-flow-kpi="rate">{fmtPct(a.rate, 1)}</span>
                  <span className="flow-node-icon" aria-hidden="true" />
                  <span className="flow-node-title">{a.name}</span>
                  <i className={`flow-status is-${a.status}`} aria-hidden="true" />
                  <span className="flow-chevron" aria-hidden="true">›</span>
                  <span className="flow-micro" aria-hidden="true" data-flow-micro="rate">
                    <i style={{ width: `${microPct(a.rate * 100)}%` }} />
                  </span>
                </span>
                <span className="flow-node-line">
                  1위 <b>{a.leaderName}</b>
                </span>
                <span className="flow-node-foot">
                  <span className="flow-node-kicker">AI {a.index + 1}</span>
                  <span className="flow-metric">
                    인용 <b>{fmtInt(a.citationsCount)}건</b>
                  </span>
                </span>
                <span className="flow-port in" data-port={`ai-${a.index}-in`} aria-hidden="true" />
                <span className="flow-port out" data-port={`ai-${a.index}-out`} aria-hidden="true" />
              </button>
            ))}
          </div>

          {/* Stage 3 — top 3 cited sources */}
          <div className="flow-col flow-col-source">
            <div className="flow-col-label">
              <span>3</span>인용 출처 TOP {sourceNodes.length}
            </div>
            {sourceNodes.map((s) => (
              <button
                key={s.domain}
                type="button"
                className={`${nodeClass('source', s.index)} flow-node-source`}
                data-flow-node={`source-${s.index}`}
                data-flow-state={nodeState('source', s.index)}
                data-flow-source={s.domain}
                aria-pressed={isPinned('source', s.index)}
                onClick={() => togglePin({ kind: 'source', index: s.index })}
                {...hoverProps({ kind: 'source', index: s.index })}
                title={`${s.domain} · 전체 인용 중 비중 ${fmtPct(s.share, 1)} · AI ${s.citeModels}/${nModels}곳 인용`}
              >
                <span className="flow-node-bar" style={{ background: SOURCE_COLORS[s.index % SOURCE_COLORS.length] }} />
                <span className="flow-node-hero flow-node-src-hero">
                  <span className="flow-rate" data-flow-kpi="rate">{fmtPct(s.share, 1)}</span>
                  <span className="flow-node-icon" style={{ background: '#f4f4f5', color: '#111111' }}>
                    <IconSource />
                  </span>
                  <span className="flow-node-title flow-domain dom">{s.domain}</span>
                  <i className={`flow-status is-${s.status}`} aria-hidden="true" />
                  <span className="flow-chevron" aria-hidden="true">›</span>
                  <span className="flow-micro" aria-hidden="true" data-flow-micro="share">
                    <i style={{ width: `${microPct(s.share * 100)}%` }} />
                  </span>
                </span>
                <span className="flow-node-sub">
                  <span className="flow-node-type">{s.typeText}</span>
                  <span className="flow-node-sep" aria-hidden="true">·</span>
                  <span className="flow-models">AI {s.citeModels}/{nModels}곳 인용</span>
                </span>
                <span className="flow-port in" data-port={`src-${s.index}-in`} aria-hidden="true" />
                <span className="flow-port out" data-port={`src-${s.index}-out`} aria-hidden="true" />
              </button>
            ))}
          </div>

          {/* Stage 4 — today's action */}
          <div className="flow-col flow-col-action">
            <div className="flow-col-label">
              <span>4</span>오늘의 공략
            </div>
            <div
              className={`${nodeClass('action')} flow-node-action`}
              data-flow-node="action"
              data-flow-state={nodeState('action')}
              role="button"
              tabIndex={0}
              aria-pressed={isPinned('action')}
              onClick={() => togglePin({ kind: 'action', index: null })}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  togglePin({ kind: 'action', index: null });
                }
              }}
              {...hoverProps({ kind: 'action', index: null })}
            >
              <span className="flow-node-bar" style={{ background: '#1d4ed8' }} />
              <span className="flow-node-head">
                <span className="flow-node-icon" style={{ background: '#f4f4f5', color: '#111111' }}>
                  <IconTarget />
                </span>
                <span className="flow-node-kicker">실행 액션</span>
                <i className="flow-status is-good" aria-hidden="true" />
                <span className="flow-chevron" aria-hidden="true">›</span>
              </span>
              <span className="flow-node-hero flow-node-action-hero">
                {choke && (
                  <span className="flow-rate" data-flow-kpi="rate">
                    AI {choke.citeModels}/{nModels}
                  </span>
                )}
                <span className="flow-node-title flow-action-domain dom">{actionDomain}</span>
                {choke && (
                  <span className="flow-micro" aria-hidden="true" data-flow-micro="cite">
                    <i style={{ width: `${microPct((choke.citeModels / Math.max(1, nModels)) * 100)}%` }} />
                  </span>
                )}
              </span>
              <span className="flow-action-text">
                {choke && (
                  <span className="flow-choke-line" data-choke-domain={choke.domain} data-choke-models={choke.citeModels}>
                    <b>AI {choke.citeModels}/{nModels}곳 동시 인용</b> — 여기 1곳만 뚫어도 AI 대부분이 따라옵니다.{' '}
                  </span>
                )}
                <WithDomains text={actionLine} />
              </span>
              <button
                type="button"
                className="btn primary flow-action-btn"
                data-flow-action-btn="1"
                onClick={(e) => {
                  e.stopPropagation();
                  if (onOpenBrand && matrix.rows?.[0]?.slug) onOpenBrand(matrix.rows[0].slug);
                }}
              >
                내 브랜드 리포트 보기 →
              </button>
              <span className="flow-port in" data-port="action-in" aria-hidden="true" />
              <span className="flow-port out" data-port="action-out" aria-hidden="true" />
            </div>
          </div>
        </div>
      </div>

      {/* 2계층 — 인라인 인스펙터: 기본은 핵심 처방 1줄, 노드 클릭 시 즉시 세부 정보 */}
      <div className="flow-detail" data-flow-detail="1" data-flow-active={panelKey}>
        {!pinned && (
          <div className="fi-default">
            <span className="fi-default-text">
              <span className="fi-arrow" aria-hidden="true">
                →
              </span>{' '}
              {choke && (
                <span className="fi-choke" data-choke-domain={choke.domain} data-choke-models={choke.citeModels}>
                  <b className="fi-choke-domain dom">{choke.domain}</b>{' '}
                  <span className="fi-choke-meta">(AI {choke.citeModels}/{nModels}곳 인용)</span>{' '}
                </span>
              )}
              <WithDomains text={actionLine} />
            </span>
            <span className="fi-default-hint">노드를 클릭하면 자세히 열립니다</span>
          </div>
        )}

        {pinned?.kind === 'root' && (
          <div className="fi-card fi-card-root">
            <div className="fi-head">
              <span className="fi-badge" style={{ background: '#eef2ff', color: '#4338ca' }}>
                질문
              </span>
              <b className="fi-title">{snap.name_ko}</b>
              <span className="fi-kpi">
                측정 주 <b>{snap.week_start}</b>
              </span>
              <span className="fi-kpi">
                질문 <b>{qCount != null ? `${fmtInt(qCount)}개` : '—'}</b>
              </span>
              <span className="fi-kpi">
                합의도 <b>{Math.round(matrix.consensus)}/100</b> <em>{consensus.text}</em>
              </span>
              <a className="fi-cta" href={duelHref}>
                질문 원문 보기 →
              </a>
            </div>
            <div className="fi-body">
              <span className="fi-line">
                AI {nModels}곳이 함께 보는 카테고리입니다. 질문 {qCount != null ? fmtInt(qCount) : '—'}개의 원문 답변에서 브랜드 언급과 인용 출처를 뽑았습니다.
              </span>
            </div>
            <button type="button" className="fi-close" aria-label="인스펙터 닫기" onClick={closeInspector}>
              ✕
            </button>
          </div>
        )}

        {pinnedAi && (
          <div className="fi-card fi-card-ai">
            <div className="fi-head">
              <span className="fi-badge" style={{ background: AI_SOFT[pinnedAi.index % AI_SOFT.length], color: AI_COLORS[pinnedAi.index % AI_COLORS.length] }}>
                AI {pinnedAi.index + 1}
              </span>
              <b className="fi-title">{pinnedAi.name}</b>
              <span className="fi-kpi">
                1위 <b>{pinnedAi.leaderName}</b> <em>{fmtPct(pinnedAi.rate, 1)}</em>
              </span>
              <span className="fi-kpi">
                인용 <b>{fmtInt(pinnedAi.citationsCount)}건</b>
                {pinnedAi.answered != null ? ` · 답변 ${pinnedAi.citedAnswers}/${pinnedAi.answered}곳 인용` : ''}
              </span>
              <a className="fi-cta" href={duelHref}>
                원문 답변 보기 →
              </a>
            </div>
            <div className="fi-body">
              {pinnedAi.topDomains.length > 0 ? (
                <>
                  <span className="fi-label">가장 많이 인용한 도메인</span>
                  <a className="fi-strong fi-url dom" href={externalUrl(pinnedAi.topDomains[0])} target="_blank" rel="noopener noreferrer">
                    {pinnedAi.topDomains[0]}
                  </a>
                  {pinnedAi.topList[0] ? <span className="fi-muted">응답 {fmtInt(pinnedAi.topList[0].responses)}건</span> : null}
                  {pinnedAi.topDomains[1] ? (
                    <span className="fi-muted">
                      · 다음 <span className="dom">{pinnedAi.topDomains[1]}</span>
                    </span>
                  ) : null}
                  {pinnedAi.repUrl && safeHttpUrl(pinnedAi.repUrl.url) ? (
                    <>
                      <span className="fi-sep" />
                      <span className="fi-label">대표 글</span>
                      <a className="fi-url" href={safeHttpUrl(pinnedAi.repUrl.url)} target="_blank" rel="noopener noreferrer" title={pinnedAi.repUrl.title || pinnedAi.repUrl.url}>
                        {pinnedAi.repUrl.title || pinnedAi.repUrl.url} ↗
                      </a>
                    </>
                  ) : null}
                </>
              ) : (
                <span className="fi-muted">이번 주 인용 출처 데이터가 없습니다.</span>
              )}
            </div>
            <button type="button" className="fi-close" aria-label="인스펙터 닫기" onClick={closeInspector}>
              ✕
            </button>
          </div>
        )}

        {pinnedSource && (
          <div className="fi-card fi-card-source">
            <div className="fi-head">
              <span className="fi-badge" style={{ background: '#f1f5f9', color: SOURCE_COLORS[pinnedSource.index % SOURCE_COLORS.length] }}>
                출처 TOP {pinnedSource.index + 1}
              </span>
              <b className="fi-title dom">{pinnedSource.domain}</b>
              <span className="fi-kpi">
                전체 인용 중 비중 <b>{fmtPct(pinnedSource.share, 1)}</b>
              </span>
              <span className="fi-kpi">
                AI <b>{pinnedSource.citeModels}/{nModels}곳</b> 인용
              </span>
              <span className="fi-kpi fi-kpi-extra">
                응답 <b>{fmtInt(pinnedSource.responses)}건</b>
              </span>
              <span className="fi-action-tag" data-domain-action={pinnedSource.actionTag}>{pinnedSource.actionTag}</span>
              <span className="fi-kpi fi-type">{pinnedSource.typeText}</span>
              <a className="fi-cta" href={externalUrl(pinnedSource.domain)} target="_blank" rel="noopener noreferrer">
                사이트 열기 ↗
              </a>
            </div>
            <div className="fi-body fi-body-source">
              <div className="fi-block">
                <span className="fi-label">인용한 AI</span>
                <span className="fi-chips">
                  {pinnedSource.aiLinks.length ? (
                    pinnedSource.aiLinks.map((l) => (
                      <span key={l.index} className="fi-chip">
                        <i className="ai-dot" style={{ background: AI_COLORS[l.index % AI_COLORS.length] }} />
                        {aiNodes[l.index]?.name} <em>{fmtInt(l.responses)}건</em>
                      </span>
                    ))
                  ) : (
                    <span className="fi-muted">인용한 AI 없음</span>
                  )}
                </span>
              </div>
              <div className="fi-block">
                <span className="fi-label">대표 인용 글</span>
                <span className="fi-urls">
                  {pinnedSource.urls.length ? (
                    pinnedSource.urls.filter((u) => safeHttpUrl(u.url)).map((u) => (
                      <a key={u.url} className="fi-url" href={safeHttpUrl(u.url)} target="_blank" rel="noopener noreferrer" title={u.title || u.url}>
                        {u.title || u.url} <em>{fmtInt(u.responses)}건 ↗</em>
                      </a>
                    ))
                  ) : (
                    <span className="fi-muted">대표 인용 URL 없음</span>
                  )}
                </span>
              </div>
              <div className="fi-block fi-tip">
                <span className="fi-label">공략 팁</span>
                <span>{pinnedSource.tip}</span>
              </div>
            </div>
            <button type="button" className="fi-close" aria-label="인스펙터 닫기" onClick={closeInspector}>
              ✕
            </button>
          </div>
        )}

        {pinned?.kind === 'action' && (
          <div className="fi-card fi-card-action">
            <div className="fi-head">
              <span className="fi-badge" style={{ background: '#ecfdf5', color: '#047857' }}>
                오늘의 공략
              </span>
              <b className="fi-title dom">{actionDomain}</b>
              <span className="fi-kpi">
                TOP 3 인용 비중 <b>{fmtPct(citations.top3Share, 1)}</b>
              </span>
              <button
                type="button"
                className="fi-cta"
                onClick={() => {
                  if (onOpenBrand && matrix.rows?.[0]?.slug) onOpenBrand(matrix.rows[0].slug);
                }}
              >
                내 브랜드 리포트 보기 →
              </button>
            </div>
            <div className="fi-body fi-body-action">
              {choke && (
                <span className="fi-choke-line" data-choke-domain={choke.domain} data-choke-models={choke.citeModels}>
                  <b>{choke.domain}</b> · AI {choke.citeModels}/{nModels}곳 동시 인용 — 여기 1곳만 뚫어도 AI 대부분이 따라옵니다.
                </span>
              )}
              <span className="fi-line">
                <WithDomains text={insights.prescription} />
              </span>
            </div>
            <button type="button" className="fi-close" aria-label="인스펙터 닫기" onClick={closeInspector}>
              ✕
            </button>
          </div>
        )}
      </div>
    </section>
  );
}

export { AI_COLORS, SOURCE_COLORS, consensusStatus, IconCategory, IconSource, IconTarget };
