import React, { useEffect, useMemo, useRef } from 'react';
import { historySegments } from '../lib/metrics.js';

const PALETTE = ['#4338ca', '#0d9488', '#d97706', '#e11d48', '#7c3aed', '#0ea5e9'];

export default function HistoryChart({ history, highlightSlug, onPick, topN = 5, showLegend = true }) {
  const { entities, weekStarts, maxRank } = history;
  const W = 720;
  const H = 300;
  const M = { top: 22, right: 18, bottom: 30, left: 36 };
  const innerW = W - M.left - M.right;
  const innerH = H - M.top - M.bottom;
  const nWeeks = weekStarts.length;
  const scrollRef = useRef(null);
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth; // show the latest weeks first on narrow screens
  }, [highlightSlug, weekStarts.length, entities.length]);

  const x = (i) => (nWeeks <= 1 ? M.left + innerW / 2 : M.left + (i / (nWeeks - 1)) * innerW);
  const y = (rank) => M.top + ((Math.max(1, rank) - 1) / Math.max(1, maxRank - 1)) * innerH;

  const top = useMemo(() => {
    const sorted = [...entities].sort((a, b) => (a.current_rank ?? 999) - (b.current_rank ?? 999));
    return sorted.slice(0, topN);
  }, [entities, topN]);

  const series = useMemo(() => {
    const list = [...top];
    if (highlightSlug) {
      const hit = entities.find((e) => e.slug === highlightSlug || e.id === highlightSlug);
      if (hit && !list.some((e) => e.id === hit.id)) list.push(hit);
    }
    return list.map((e) => ({ entity: e, highlighted: highlightSlug && (e.slug === highlightSlug || e.id === highlightSlug) }));
  }, [top, entities, highlightSlug]);

  const colorFor = (s, i) => (s.highlighted ? '#4338ca' : PALETTE[(i + 1) % PALETTE.length]);
  const ticks = [1, Math.ceil(maxRank / 2), maxRank].filter((v, i, arr) => arr.indexOf(v) === i);

  return (
    <div>
      <div className="chart-box" ref={scrollRef}>
        <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="주간 순위 추이 꺾은선 그래프">
          {/* methodology major breaks */}
          {history.breaks.map((b) => {
            const xb = x(b.index - 0.5);
            return (
              <g key={`${b.week}-${b.from}-${b.to}`}>
                <line x1={xb} y1={M.top - 8} x2={xb} y2={H - M.bottom + 4} stroke="#94a3b8" strokeWidth="1" strokeDasharray="4 4" />
                <text x={xb + 4} y={M.top - 10} fontSize="10" fill="#64748b" fontWeight="700">
                  방법론 {b.to}.x
                </text>
              </g>
            );
          })}
          {/* horizontal grid */}
          {ticks.map((t) => (
            <g key={t}>
              <line x1={M.left} y1={y(t)} x2={W - M.right} y2={y(t)} stroke="#e2e8f0" strokeWidth="1" />
              <text x={M.left - 8} y={y(t) + 4} textAnchor="end" fontSize="11" fill="#64748b" fontWeight="600">
                {t}위
              </text>
            </g>
          ))}
          {/* x labels */}
          {weekStarts.map((w, i) => (
            <text
              key={w}
              x={x(i)}
              y={H - 10}
              textAnchor={i === 0 ? 'start' : i === nWeeks - 1 ? 'end' : 'middle'}
              fontSize="10.5"
              fill="#64748b"
            >
              {w.slice(5)}
            </text>
          ))}
          {/* lines */}
          {series.map((s, si) => {
            const color = colorFor(s, si);
            const segs = historySegments(s.entity, history);
            return (
              <g key={s.entity.id} opacity={highlightSlug && !s.highlighted ? 0.42 : 1}>
                {segs.map((seg, gi) => {
                  if (seg.length === 1) {
                    const p = seg[0];
                    return (
                      <circle key={gi} cx={x(p.index)} cy={y(p.rank)} r={s.highlighted ? 4.5 : 3.2} fill={color}>
                        <title>{`${s.entity.name} · ${p.week}: ${p.rank}위${p.version ? ` (방법론 ${p.version})` : ''}`}</title>
                      </circle>
                    );
                  }
                  const pts = seg.map((p) => `${x(p.index)},${y(p.rank)}`).join(' ');
                  return (
                    <g key={gi}>
                      <polyline
                        points={pts}
                        fill="none"
                        stroke={color}
                        strokeWidth={s.highlighted ? 3.2 : 2}
                        strokeLinejoin="round"
                        strokeLinecap="round"
                      />
                      {seg.map((p) => (
                        <circle key={`${gi}-${p.week}`} cx={x(p.index)} cy={y(p.rank)} r={s.highlighted ? 4.2 : 3} fill="#fff" stroke={color} strokeWidth={s.highlighted ? 2.6 : 2}>
                          <title>{`${s.entity.name} · ${p.week}: ${p.rank}위${p.version ? ` (방법론 ${p.version})` : ''}`}</title>
                        </circle>
                      ))}
                    </g>
                  );
                })}
              </g>
            );
          })}
        </svg>
      </div>
      {showLegend && (
        <div className="chart-legend">
          {series.map((s, si) => (
            <button
              key={s.entity.id}
              type="button"
              onClick={() => onPick && onPick(s.entity.slug)}
              title="클릭하면 이 브랜드를 선택합니다"
              style={{ fontWeight: s.highlighted ? 800 : 600 }}
            >
              <i className="legend-line" style={{ background: colorFor(s, si) }} />
              {s.entity.current_rank}위 {s.entity.name}
              {s.highlighted ? ' (선택)' : ''}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
