import React, { useState } from 'react';
import { HeatCell, RankBadge } from './common.jsx';
import { fmtPct, fmtPp, fmtInt } from '../lib/format.js';

export default function MatrixTab({ matrix, onOpenBrand }) {
  const [showAll, setShowAll] = useState(false);
  const maxRate = Math.max(0.0001, ...matrix.rows.flatMap((r) => r.rates));
  const rows = showAll ? matrix.rows : matrix.top10;
  const div = matrix.mostDivergent[0];
  const con = matrix.mostConsensus[0];

  return (
    <div className="tab-panel" data-tab-panel="matrix">
      <div className="block-head">
        <div>
          <h2 className="block-title">누가 얼마나 언급됐나요 — AI 6곳</h2>
          <p className="block-sub">셀이 진할수록 많이 언급 · AI 격차 = 가장 많이 언급한 AI − 가장 적게 언급한 AI(%p)</p>
        </div>
      </div>

      <section className="highlight-grid" aria-label="편차 하이라이트">
        {div && (
          <button type="button" className="highlight-card tone-bad" data-highlight="divergent" onClick={() => onOpenBrand(div.slug)}>
            <span className="highlight-tag">AI가 가장 다르게 보는 브랜드</span>
            <span className="highlight-name">
              <RankBadge rank={div.rank} /> {div.name}
            </span>
            <span className="highlight-value">{fmtPp(div.range, 0)}</span>
            <span className="highlight-sub">
              {div.best.short} {fmtPct(div.max)} ↔ {div.worst.short} {fmtPct(div.min)}
            </span>
          </button>
        )}
        {con && (
          <button type="button" className="highlight-card tone-good" data-highlight="consensus" onClick={() => onOpenBrand(con.slug)}>
            <span className="highlight-tag">AI들이 가장 비슷하게 보는 브랜드</span>
            <span className="highlight-name">
              <RankBadge rank={con.rank} /> {con.name}
            </span>
            <span className="highlight-value">{fmtPp(con.range, 0)}</span>
            <span className="highlight-sub">
              평균 {fmtPct(con.mean)} · {con.mentionedModels}/{matrix.n}개 AI가 언급
            </span>
          </button>
        )}
      </section>

      <div className="table-scroll heatmap-wrap">
        <table className="data heatmap" data-rows={rows.length}>
          <thead>
            <tr>
              <th className="brand-col">브랜드 (이번 주 순위)</th>
              {matrix.surfaces.map((s) => (
                <th key={s.model_id} className="num" title={`${s.label} · 가중치 ${s.weightPct != null ? `${s.weightPct}%` : '—'}`}>
                  {s.short}
                </th>
              ))}
              <th className="num">AI 격차</th>
              <th className="num">전체 언급률</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr
                key={row.id || row.slug}
                className="clickable"
                data-brand={row.name}
                data-rank={row.rank}
                onClick={() => onOpenBrand(row.slug)}
                title={`${row.name} — 클릭하면 내 브랜드 찾기에서 비교합니다`}
              >
                <td className="brand-col">
                  <div className="brand-cell">
                    <RankBadge rank={row.rank} />
                    <span className="brand-cell-name">{row.name}</span>
                  </div>
                </td>
                {row.cells.map((c, i) => (
                  <HeatCell key={`${row.id}-${i}`} rate={c.rate} maxRate={maxRate} mentions={c.mentions} />
                ))}
                <td className="num">
                  <span className={`range-cell ${row.range >= 0.3 ? 'high' : row.range >= 0.15 ? 'mid' : 'low'}`}>{fmtPp(row.range, 0)}</span>
                </td>
                <td className="num nowrap">
                  <b>{fmtPct(row.totalRate)}</b>
                  <div className="muted tiny">
                    {fmtInt(row.total.mentions)}/{fmtInt(row.total.trials)}건
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {matrix.rows.length > 10 && (
        <div className="center-row">
          <button type="button" className="btn toggle-btn" data-action="toggle-rows" onClick={() => setShowAll((v) => !v)}>
            {showAll ? '10위까지만 보기' : `20위까지 더 보기 (${matrix.rows.length}개)`}
          </button>
        </div>
      )}
    </div>
  );
}
