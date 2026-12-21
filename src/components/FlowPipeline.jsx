import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { fmtPct, fmtInt, externalUrl } from '../lib/format.js';
import { typeLabel, consensusLabel, summaryInsights } from '../lib/metrics.js';
import { categoryHash } from '../lib/hooks.js';
import { WithDomains } from './common.jsx';

const AI_COLORS = ['#4338ca', '#0d9488', '#d97706', '#0284c7', '#7c3aed', '#e11d48'];
const AI_SOFT = ['#eef2ff', '#ccfbf1', '#fef3c7', '#e0f2fe', '#ede9fe', '#ffe4e6'];
const SOURCE_COLORS = ['#4f46e5', '#0d9488', '#d97706'];

function consensusStatus(tone) {
  return tone === 'good' ? 'good' : tone === 'warn' ? 'warn' : 'purple';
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

function flowPath(a, b, order, canvasWidth = 0, stacked = false) {
  if (!a || !b) return '';
  // 가로 배치(데스크톱): 오른쪽 출력 포트 → 왼쪽 입력 포트 베지어.
  // 열 간격이 좁아 포트 x 차이가 작아도(≈16px) 세로 거터로 빠지지 않게 레이아웃 방향으로 판단합니다.
  if (!stacked) {
    const c = Math.max(18, Math.abs(b.x - a.x) * 0.5 + 16);
    return `M ${a.x.toFixed(1)} ${a.y.toFixed(1)} C ${(a.x + c).toFixed(1)} ${a.y.toFixed(1)}, ${(b.x - c).toFixed(1)} ${b.y.toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`;
  }
  // 세로 배치(모바일): 좌·우 여백 거터 6개 레인으로 나눠 내려가 카드 위 갭에서 입력 포트로 꽂힘.
  const g = 3.5 + (order % 3) * 3.5;
  const right = order % 2 === 1;
  const lane = canvasWidth ? (right ? Math.max(1, canvasWidth - g) : Math.min(canvasWidth - 1, g)) : Math.max(1, g);
  const r = 8;
  return [
    `M ${a.x.toFixed(1)} ${a.y.toFixed(1)}`,
    `C ${a.x.toFixed(1)} ${(a.y + r * 1.5).toFixed(1)}, ${lane.toFixed(1)} ${(a.y + r * 0.6).toFixed(1)}, ${lane.toFixed(1)} ${(a.y + r * 1.8).toFixed(1)}`,
    `L ${lane.toFixed(1)} ${(b.y - r * 1.8).toFixed(1)}`,
    `C ${lane.toFixed(1)} ${(b.y - r * 0.6).toFixed(1)}, ${b.x.toFixed(1)} ${(b.y - r * 1.5).toFixed(1)}, ${b.x.toFixed(1)} ${b.y.toFixed(1)}`,
  ].join(' ');
}

/**
 * n8n 스타일 인터랙티브 노드-플로우.
 * 질문/카테고리 → AI 6곳 → 인용 출처 TOP 3 → 오늘의 공략 액션을
 * 도트 그리드 캔버스 위에 포트·베지어 엣지로 연결합니다. 노드 hover/click 시
 * 연결된 선과 노드만 밝아지고 나머지는 흐려집니다.
 */
export default function FlowPipeline({ snap, matrix, citations, qdoc = null, questionCount = null, onOpenBrand = null }) {
  const insights = useMemo(() => summaryInsights({ matrix, citations }), [matrix, citations]);
  const nModels = matrix.n || matrix.surfaces?.length || 6;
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
        topDomains: (perModel?.top || []).map((t) => t.domain).slice(0, 2),
        answered: ans?.answers ?? null,
        citedAnswers: ans?.cited_answers ?? null,
        weightPct: surface.weightPct ?? null,
        status: rate >= 0.3 ? 'good' : rate >= 0.15 ? 'warn' : 'purple',
      };
    });
  }, [matrix, citations]);

  const sourceNodes = useMemo(() => {
    return (citations.domains || []).slice(0, 3).map((d, j) => {
      const aiLinks = (matrix.surfaces || [])
        .map((s, i) => {
          const bm = d.byModelMap?.get ? d.byModelMap.get(s.model_id) : null;
          return { index: i, responses: bm?.responses || 0 };
        })
        .filter((x) => x.responses > 0);
      return {
        index: j,
        domain: d.domain,
        share: d.share ?? 0,
        responses: d.responses ?? 0,
        citeModels: d.citeModels ?? aiLinks.length,
        type: d.type || '',
        typeText: typeLabel(d.type || ''),
        topUrl: d.urls?.[0] || null,
        aiLinks,
        status: (d.citeModels ?? aiLinks.length) >= 4 ? 'good' : (d.citeModels ?? aiLinks.length) >= 3 ? 'warn' : 'purple',
      };
    });
  }, [citations, matrix]);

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
        title: `${s.domain} → 공략 액션 · 점유 ${fmtPct(s.share, 1)}`,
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
      pts[el.dataset.port] = { x: r.left + r.width / 2 - cr.left, y: r.top + r.height / 2 - cr.top };
    });
    const cols = canvas.querySelectorAll('.flow-col');
    const stacked = cols.length > 1 && cols[1].getBoundingClientRect().top > cols[0].getBoundingClientRect().top + 10;
    canvas.dataset.flowLayout = stacked ? 'vertical' : 'horizontal';
    const next = {};
    let any = false;
    edgeDefs.forEach((e) => {
      const a = pts[e.from];
      const b = pts[e.to];
      if (a && b) {
        next[e.id] = flowPath(a, b, e.order, cr.width, stacked);
        any = true;
      }
    });
    setPaths(next);
    canvas.dataset.flowMeasured = any ? '1' : '0';
  }, [edgeDefs]);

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
  const topSource = sourceNodes[0] || null;
  const actionLine = useMemo(() => {
    const p = String(insights?.prescription || '');
    const first = p.split('. ')[0] || '';
    if (first) return first.endsWith('.') ? first : `${first}.`;
    return topSource ? `${topSource.domain}에 비교·순위형 글을 먼저 올리세요.` : '공략할 출처 데이터가 없습니다.';
  }, [insights, topSource]);
  const actionDomain = useMemo(() => {
    const m = String(insights?.prescription || '').match(/\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/i);
    return m?.[0] || topSource?.domain || '—';
  }, [insights, topSource]);

  const activeKey = active ? (active.kind === 'ai' || active.kind === 'source' ? `${active.kind}-${active.index}` : active.kind) : 'none';
  const activeAi = active?.kind === 'ai' ? aiNodes[active.index] : null;
  const activeSource = active?.kind === 'source' ? sourceNodes[active.index] : null;

  return (
    <section className="panel v6-flow" data-section="flow-pipeline" data-flow-ready={Object.keys(paths).length ? '1' : '0'}>
      <div className="panel-head flow-head">
        <div>
          <h2 className="panel-title">질문 → AI 6곳 → 인용 출처 → 오늘의 공략</h2>
          <p className="panel-sub">
            노드에 마우스를 올리거나 클릭하면 연결된 선과 AI·출처만 밝아집니다. 선 굵기 = 실제 인용 비중. 출처를 누르면 그 출처를 인용한 AI가 바로 보입니다.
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
              <path
                key={e.id}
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
              <span className="flow-node-bar" style={{ background: 'linear-gradient(90deg,#4f46e5,#818cf8)' }} />
              <span className="flow-node-head">
                <span className="flow-node-icon" style={{ background: '#eef2ff', color: '#4338ca' }}>
                  <IconCategory />
                </span>
                <span className="flow-node-kicker">Stage 1 · 카테고리 / 질문</span>
                <i className={`flow-status is-${rootStatus}`} aria-hidden="true" />
              </span>
              <span className="flow-node-title">{snap.name_ko}</span>
              <span className="flow-node-meta">
                측정 주 {snap.week_start} · 질문 {qCount != null ? `${fmtInt(qCount)}개` : '—'}
              </span>
              <span className="flow-node-badges">
                <span className={`flow-badge flow-badge-consensus tone-${rootStatus}`}>합의도 {Math.round(matrix.consensus)}/100</span>
                <span className="flow-badge">AI {nModels}곳 비교</span>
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
                className={nodeClass('ai', a.index)}
                data-flow-node={`ai-${a.index}`}
                data-flow-state={nodeState('ai', a.index)}
                data-flow-ai={a.modelId}
                aria-pressed={isPinned('ai', a.index)}
                onClick={() => togglePin({ kind: 'ai', index: a.index })}
                {...hoverProps({ kind: 'ai', index: a.index })}
              >
                <span className="flow-node-bar" style={{ background: AI_COLORS[a.index % AI_COLORS.length] }} />
                <span className="flow-node-head">
                  <span className="flow-node-icon" style={{ background: AI_SOFT[a.index % AI_SOFT.length], color: AI_COLORS[a.index % AI_COLORS.length] }}>
                    <span className="ai-dot" style={{ background: AI_COLORS[a.index % AI_COLORS.length] }} />
                  </span>
                  <span className="flow-node-kicker">AI {a.index + 1}</span>
                  <i className={`flow-status is-${a.status}`} aria-hidden="true" />
                </span>
                <span className="flow-node-title">{a.name}</span>
                <span className="flow-node-line">
                  1위 <b>{a.leaderName}</b>
                </span>
                <span className="flow-node-foot">
                  <span className="flow-metric">
                    인용 <b>{fmtInt(a.citationsCount)}건</b>
                  </span>
                  <span className="flow-metric-muted">{fmtPct(a.rate, 1)}</span>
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
                className={nodeClass('source', s.index)}
                data-flow-node={`source-${s.index}`}
                data-flow-state={nodeState('source', s.index)}
                data-flow-source={s.domain}
                aria-pressed={isPinned('source', s.index)}
                onClick={() => togglePin({ kind: 'source', index: s.index })}
                {...hoverProps({ kind: 'source', index: s.index })}
              >
                <span className="flow-node-bar" style={{ background: SOURCE_COLORS[s.index % SOURCE_COLORS.length] }} />
                <span className="flow-node-head">
                  <span className="flow-node-icon" style={{ background: '#f1f5f9', color: SOURCE_COLORS[s.index % SOURCE_COLORS.length] }}>
                    <IconSource />
                  </span>
                  <span className="flow-node-kicker">출처 TOP {s.index + 1}</span>
                  <i className={`flow-status is-${s.status}`} aria-hidden="true" />
                </span>
                <span className="flow-node-title flow-domain dom">{s.domain}</span>
                <span className="flow-node-badges">
                  <span className="flow-badge is-type">{s.typeText}</span>
                  <span className="flow-badge">{fmtPct(s.share, 1)} 점유</span>
                  <span className="flow-badge is-models">
                    AI {s.citeModels}/{nModels}곳 인용
                  </span>
                </span>
                <span className="flow-node-foot">
                  <span className="flow-metric">
                    응답 <b>{fmtInt(s.responses)}건</b>
                  </span>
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
              <span className="flow-node-bar" style={{ background: 'linear-gradient(90deg,#0d9488,#4f46e5)' }} />
              <span className="flow-node-head">
                <span className="flow-node-icon" style={{ background: '#ecfdf5', color: '#047857' }}>
                  <IconTarget />
                </span>
                <span className="flow-node-kicker">Stage 4 · 실행 액션</span>
                <i className="flow-status is-good" aria-hidden="true" />
              </span>
              <span className="flow-node-title flow-action-domain dom">{actionDomain}</span>
              <span className="flow-action-text">
                <WithDomains text={actionLine} />
              </span>
              <span className="flow-node-badges">
                <span className="flow-badge">TOP 3 합산 점유 {fmtPct(citations.top3Share, 1)}</span>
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

      <div className="flow-detail" data-flow-detail="1" data-flow-active={activeKey}>
        {!active && (
          <p className="flow-detail-hint">
            노드를 클릭하거나 마우스를 올려 보세요 — 연결된 선이 흐르고, 어떤 AI가 어떤 출처를 인용하는지 한눈에 보입니다.
          </p>
        )}
        {active?.kind === 'root' && (
          <>
            <span className="flow-detail-main">
              <b>{snap.name_ko}</b> · 측정 주 {snap.week_start} · 질문 {qCount != null ? `${fmtInt(qCount)}개` : '—'}
            </span>
            <span>
              AI끼리 의견 일치 <b>{Math.round(matrix.consensus)}/100</b> ({consensus.text}) · AI {nModels}곳이 함께 보는 카테고리입니다.
            </span>
          </>
        )}
        {activeAi && (
          <>
            <span className="flow-detail-main">
              <b>{activeAi.name}</b> — 1위 {activeAi.leaderName} ({fmtPct(activeAi.rate, 1)})
            </span>
            <span>
              인용 <b>{fmtInt(activeAi.citationsCount)}건</b>
              {activeAi.answered != null ? ` · 답변 ${activeAi.citedAnswers}/${activeAi.answered}곳 인용` : ''}
              {activeAi.topDomains.length ? ` · 주요 출처 ${activeAi.topDomains.join(', ')}` : ''}
            </span>
            <a className="flow-detail-link" href={categoryHash({ key: snap.key, tab: 'duel' })}>
              이 카테고리 AI 원문 대질 보기 →
            </a>
          </>
        )}
        {activeSource && (
          <>
            <span className="flow-detail-main">
              <b className="dom">{activeSource.domain}</b> · 점유 {fmtPct(activeSource.share, 1)} · AI {activeSource.citeModels}/{nModels}곳 인용
            </span>
            <span>
              유형 <b>{activeSource.typeText}</b>
              {activeSource.aiLinks.length
                ? ` · 인용한 AI: ${activeSource.aiLinks.map((l) => aiNodes[l.index]?.name).filter(Boolean).join(', ')}`
                : ' · 인용한 AI 없음'}
            </span>
            {activeSource.topUrl && (
              <a className="flow-detail-link" href={activeSource.topUrl.url || externalUrl(activeSource.domain)} target="_blank" rel="noopener noreferrer">
                대표 인용 글 보기 ↗
              </a>
            )}
          </>
        )}
        {active?.kind === 'action' && (
          <>
            <span className="flow-detail-main">
              <b>오늘의 공략</b> — 최우선 공략 도메인 <b className="dom">{actionDomain}</b>
            </span>
            <p>
              <WithDomains text={insights.prescription} />
            </p>
          </>
        )}
      </div>
    </section>
  );
}

export { AI_COLORS, SOURCE_COLORS, consensusStatus, IconCategory, IconSource, IconTarget };
