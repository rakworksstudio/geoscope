import React, { useEffect, useMemo, useRef, useState } from 'react';
import { fmtInt } from '../lib/format.js';
import { RankBadge } from './common.jsx';

const W = 760;
const H = 460;

function textWidth(text, fs) {
  let w = 0;
  for (const ch of text) {
    if (/[\u1100-\u11ff\u2e80-\u9fff\uac00-\ud7a3]/.test(ch)) w += fs * 1.0;
    else if (ch === ' ') w += fs * 0.3;
    else w += fs * 0.58;
  }
  return w;
}

function nodeRadius(nd, maxAnswers) {
  return 5 + 13 * Math.sqrt((nd.answers || 1) / maxAnswers);
}

function computeLayout(nodes, edges) {
  const n = nodes.length;
  if (!n) return new Map();
  const idx = new Map(nodes.map((x, i) => [x.id, i]));
  const cx = W / 2;
  const cy = H / 2;
  const pos = nodes.map((_, i) => {
    const angle = (i / n) * Math.PI * 2 - Math.PI / 2;
    const ring = Math.min(W, H) * 0.34 * (0.55 + 0.45 * ((i % 3) / 2));
    return { x: cx + Math.cos(angle) * ring, y: cy + Math.sin(angle) * ring };
  });
  const k = Math.sqrt((W * H) / n) * 0.8;
  let temp = W / 10;
  const maxA = Math.max(1, ...edges.map((e) => e.answers || 1));
  for (let it = 0; it < 260; it += 1) {
    const disp = pos.map(() => ({ x: 0, y: 0 }));
    for (let i = 0; i < n; i += 1) {
      for (let j = i + 1; j < n; j += 1) {
        const dx = pos[i].x - pos[j].x;
        const dy = pos[i].y - pos[j].y;
        const dist = Math.hypot(dx, dy) || 0.01;
        const f = (k * k) / dist;
        const fx = (dx / dist) * f;
        const fy = (dy / dist) * f;
        disp[i].x += fx;
        disp[i].y += fy;
        disp[j].x -= fx;
        disp[j].y -= fy;
      }
    }
    for (const e of edges) {
      const a = idx.get(e.a);
      const b = idx.get(e.b);
      if (a === undefined || b === undefined) continue;
      const dx = pos[b].x - pos[a].x;
      const dy = pos[b].y - pos[a].y;
      const dist = Math.hypot(dx, dy) || 0.01;
      const w = (e.answers || 1) / maxA;
      const f = ((dist * dist) / k) * (0.3 + 0.7 * w) * 0.55;
      const fx = (dx / dist) * f;
      const fy = (dy / dist) * f;
      disp[a].x += fx;
      disp[a].y += fy;
      disp[b].x -= fx;
      disp[b].y -= fy;
    }
    for (let i = 0; i < n; i += 1) {
      disp[i].x += (cx - pos[i].x) * 0.05;
      disp[i].y += (cy - pos[i].y) * 0.05;
    }
    for (let i = 0; i < n; i += 1) {
      const d = Math.hypot(disp[i].x, disp[i].y) || 0.01;
      const step = Math.min(d, temp);
      pos[i].x = Math.max(52, Math.min(W - 52, pos[i].x + (disp[i].x / d) * step));
      pos[i].y = Math.max(28, Math.min(H - 28, pos[i].y + (disp[i].y / d) * step));
    }
    temp *= 0.975;
  }
  return new Map(nodes.map((nd, i) => [nd.id, pos[i]]));
}

export default function CoMentionGraph({ graph, selectedBrand, onSelectBrand, onOpenBrand }) {
  const [hoverId, setHoverId] = useState(null);
  const selectedId = selectedBrand?.id || null;

  const layout = useMemo(() => computeLayout(graph.nodes, graph.edges), [graph]);
  const sortedEdges = useMemo(() => [...graph.edges].sort((a, b) => a.answers - b.answers), [graph]);
  const maxAnswers = Math.max(1, ...graph.nodes.map((n) => n.answers || 1), ...graph.edges.map((e) => e.answers || 1));

  const neighborIds = useMemo(() => {
    const s = new Set();
    if (!selectedId) return s;
    for (const e of graph.edges) {
      if (e.a === selectedId) s.add(e.b);
      if (e.b === selectedId) s.add(e.a);
    }
    return s;
  }, [graph, selectedId]);

  const topByRank = useMemo(
    () => new Set([...graph.nodes].sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999)).slice(0, 5).map((n) => n.id)),
    [graph],
  );

  const labels = useMemo(() => {
    const placed = [];
    const out = [];
    const priority = (id) => (id === selectedId ? 0 : neighborIds.has(id) ? 1 : topByRank.has(id) ? 2 : 3);
    const order = [...graph.nodes].sort((a, b) => priority(a.id) - priority(b.id) || (a.rank ?? 999) - (b.rank ?? 999));
    const maxA = Math.max(1, ...graph.nodes.map((n) => n.answers || 1));
    for (const nd of order) {
      const isSel = nd.id === selectedId;
      const isNeighbor = neighborIds.has(nd.id);
      if (!(isSel || isNeighbor || topByRank.has(nd.id))) continue;
      const p = layout.get(nd.id);
      if (!p) continue;
      const r = nodeRadius(nd, maxA);
      const text = `${nd.rank != null ? `${nd.rank}. ` : ''}${nd.name.length > 13 ? `${nd.name.slice(0, 12)}…` : nd.name}`;
      const fs = isSel ? 13 : 11.5;
      const w = textWidth(text, fs) + 4;
      const h = fs + 5;
      const cands = [
        { x: p.x + r + 5, y: p.y - h / 2 },
        { x: p.x - r - 5 - w, y: p.y - h / 2 },
        { x: p.x - w / 2, y: p.y - r - h - 2 },
        { x: p.x - w / 2, y: p.y + r + 3 },
        { x: p.x + r + 3, y: p.y - r - h },
        { x: p.x + r + 3, y: p.y + r - 1 },
        { x: p.x - r - 3 - w, y: p.y - r - h },
        { x: p.x - r - 3 - w, y: p.y + r - 1 },
      ];
      const fits = (c) =>
        c.x >= 2 &&
        c.y >= 2 &&
        c.x + w <= W - 2 &&
        c.y + h <= H - 2 &&
        !placed.some((q) => !(c.x + w < q.x || c.x > q.x + q.w || c.y + h < q.y || c.y > q.y + q.h));
      let chosen = cands.find(fits);
      if (!chosen && isSel) chosen = cands[0];
      if (!chosen) continue;
      placed.push({ x: chosen.x, y: chosen.y, w, h });
      out.push({ id: nd.id, x: chosen.x, y: chosen.y + fs, text, fs, isSel, isNeighbor });
    }
    return out;
  }, [graph, layout, selectedId, neighborIds, topByRank]);

  const scrollRef = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (!el || !selectedId) return;
    const p = layout.get(selectedId);
    if (!p) return;
    if (el.scrollWidth > el.clientWidth + 2) {
      const svg = el.querySelector('svg');
      const scale = svg ? svg.getBoundingClientRect().width / W : 1;
      el.scrollLeft = Math.max(0, p.x * scale - el.clientWidth / 2);
    }
  }, [layout, selectedId]);

  const hoverNode = hoverId ? graph.nodeById.get(hoverId) : null;
  const coList = selectedId
    ? graph.edges
        .filter((e) => e.a === selectedId || e.b === selectedId)
        .map((e) => {
          const otherId = e.a === selectedId ? e.b : e.a;
          const other = graph.nodeById.get(otherId);
          return { id: otherId, slug: other?.slug, name: other?.name, rank: other?.rank, answers: e.answers, questions: e.questions, surfaces: e.surfaces };
        })
        .sort((a, b) => b.answers - a.answers)
        .slice(0, 3)
    : [];

  return (
    <div className="graph-wrap">
      <div className="graph-scroll" ref={scrollRef}>
        <svg className="graph-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="브랜드 동시 언급 그래프">
          <g>
            {sortedEdges.map((e, i) => {
              const pa = layout.get(e.a);
              const pb = layout.get(e.b);
              if (!pa || !pb) return null;
              const touches = selectedId && (e.a === selectedId || e.b === selectedId);
              const dimmed = selectedId && !touches;
              const sw = 0.8 + 5 * Math.sqrt((e.answers || 1) / maxAnswers);
              return (
                <line
                  key={`${e.a}-${e.b}-${i}`}
                  x1={pa.x}
                  y1={pa.y}
                  x2={pb.x}
                  y2={pb.y}
                  stroke={touches ? '#4338ca' : '#94a3b8'}
                  strokeWidth={touches ? sw + 1.2 : sw}
                  strokeOpacity={touches ? 0.8 : dimmed ? 0.08 : 0.22}
                  strokeLinecap="round"
                />
              );
            })}
          </g>
          <g>
            {graph.nodes.map((nd) => {
              const p = layout.get(nd.id);
              if (!p) return null;
              const r = nodeRadius(nd, maxAnswers);
              const isSel = nd.id === selectedId;
              const isNeighbor = neighborIds.has(nd.id);
              const isHover = nd.id === hoverId;
              const fill = isSel ? '#0f766e' : isNeighbor ? '#6366f1' : topByRank.has(nd.id) ? '#4338ca' : '#94a3b8';
              return (
                <g
                  key={nd.id}
                  className={`graph-node ${isSel ? 'selected' : ''}`}
                  data-slug={nd.slug}
                  data-name={nd.name}
                  onMouseEnter={() => setHoverId(nd.id)}
                  onMouseLeave={() => setHoverId((h) => (h === nd.id ? null : h))}
                  onFocus={() => setHoverId(nd.id)}
                  onBlur={() => setHoverId((h) => (h === nd.id ? null : h))}
                  onClick={() => onSelectBrand(nd.slug)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(ev) => {
                    if (ev.key === 'Enter' || ev.key === ' ') {
                      ev.preventDefault();
                      onSelectBrand(nd.slug);
                    }
                  }}
                  aria-label={`${nd.name} ${nd.rank}위, 동시 언급 답변 ${nd.answers}건`}
                >
                  {isSel && <circle cx={p.x} cy={p.y} r={r + 4.5} fill="none" stroke="#0f766e" strokeWidth="2" strokeDasharray="3 3" />}
                  <circle cx={p.x} cy={p.y} r={r} fill={fill} fillOpacity={isSel || isNeighbor || isHover ? 1 : 0.78} stroke="#fff" strokeWidth="1.6" />
                </g>
              );
            })}
          </g>
          <g pointerEvents="none">
            {labels.map((lb) => (
              <text
                key={`lb-${lb.id}`}
                x={lb.x}
                y={lb.y}
                fontSize={lb.fs}
                fontWeight={lb.isSel || lb.isNeighbor ? 800 : 600}
                fill={lb.isSel ? '#0f766e' : '#1e293b'}
                style={{ paintOrder: 'stroke', stroke: 'rgba(255,255,255,.88)', strokeWidth: 3 }}
              >
                {lb.text}
              </text>
            ))}
          </g>
        </svg>
      </div>

      {hoverNode && (
        <div className="graph-tooltip">
          <b>
            {hoverNode.rank != null ? `${hoverNode.rank}위 · ` : ''}
            {hoverNode.name}
          </b>{' '}
          · 동시 언급 답변 {fmtInt(hoverNode.answers)}건 · 클릭하면 선택됩니다
        </div>
      )}

      <div className="graph-legend">
        <span>
          <i className="legend-dot" style={{ background: '#4338ca' }} /> 상위 5위
        </span>
        <span>
          <i className="legend-dot" style={{ background: '#94a3b8' }} /> 그 외 상위 20위
        </span>
        <span>
          <i className="legend-dot" style={{ background: '#0f766e' }} /> 선택한 브랜드
        </span>
        <span>
          <i className="legend-dot" style={{ background: '#6366f1' }} /> 같이 나온 이웃
        </span>
        <span className="graph-legend-note">원 크기 = 언급 답변 수 · 선 두께 = 같이 나온 답변 수</span>
      </div>

      {selectedBrand && (
        <div className="graph-selected" data-selected-brand={selectedBrand.name}>
          <div className="gs-name">
            <RankBadge rank={selectedBrand.rank} />
            <b>{selectedBrand.name}</b>
            <span className="muted">같이 나온 TOP {coList.length}</span>
          </div>
          <div className="gs-chips">
            {coList.length === 0 && <span className="muted small">함께 언급된 브랜드가 없습니다.</span>}
            {coList.map((c) => (
              <button key={c.id} type="button" className="co-chip" onClick={() => onSelectBrand(c.slug)}>
                {c.name} <small>{fmtInt(c.answers)}건 · {c.surfaces}개 AI</small>
              </button>
            ))}
          </div>
          <button type="button" className="btn primary small-btn" onClick={() => onOpenBrand(selectedBrand.slug)}>
            내 브랜드로 비교하기 →
          </button>
        </div>
      )}
    </div>
  );
}
