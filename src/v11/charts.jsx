import React, { useMemo, useState } from 'react';
import { fmtDateTime, fmtNum, pct } from './format.js';

// ---------------------------------------------------------------------------
// Figure 1 — 100% stacked horizontal bar of the real 4,513-citation composition.
// Hover / focus / tap on a segment (or its legend row) shows exact count, share
// and denominator in a fixed readout line — no floating tooltip to clip.
// ---------------------------------------------------------------------------

export function StackedBar({ stats, size = 'lg', readoutDefault, periodLabel = '' }) {
  const [active, setActive] = useState(null);
  const parts = stats?.parts || [];
  const total = stats?.total || 0;
  const activePart = parts.find((p) => p.key === active) || null;
  const defaultText =
    readoutDefault ||
    `전체 ${fmtNum(total)}건 = 100% · 분모는 ${periodLabel ? `${periodLabel} ` : ''}실제 HTTP로 호출한 인용 URL ${fmtNum(total)}건`;
  const select = (key) => setActive(key);

  return (
    <div className={`stack stack-${size}`} data-stacked-bar="1" data-total={total}>
      <p className="stack-readout" role="status" aria-live="polite" data-stack-readout="1">
        {activePart ? (
          <>
            <span className={`swatch b-${activePart.key}`} aria-hidden="true" />
            <b>{activePart.label}</b>
            <span className="readout-num">{fmtNum(activePart.count)}건</span>
            <span className="readout-pct">{pct(activePart.count, total)}</span>
            <span className="readout-denom">
              분모 {fmtNum(total)}건 · {activePart.note}
            </span>
          </>
        ) : (
          <span className="readout-hint">{defaultText}</span>
        )}
      </p>
      <div className="stack-labels" aria-hidden="true">
        {parts.map((p) => (
          <span key={p.key} className="stack-label" style={{ width: `${p.pct}%` }}>
            {p.pct >= 5 ? `${p.pct.toFixed(1)}%` : ''}
          </span>
        ))}
      </div>
      <div className="stack-bar" role="group" aria-label={`실측 인용 URL ${fmtNum(total)}건의 상태 구성`}>
        {parts.map((p) => (
          <button
            type="button"
            key={p.key}
            className={`stack-seg b-${p.key} ${active === p.key ? 'is-active' : ''}`}
            style={{ width: `${p.pct}%` }}
            aria-label={`${p.label} ${fmtNum(p.count)}건, ${pct(p.count, total)}`}
            aria-pressed={active === p.key}
            data-bucket={p.key}
            data-count={p.count}
            data-pct={p.pct.toFixed(1)}
            onMouseEnter={() => setActive(p.key)}
            onMouseLeave={() => setActive((cur) => (cur === p.key ? null : cur))}
            onFocus={() => setActive(p.key)}
            onBlur={() => setActive((cur) => (cur === p.key ? null : cur))}
            onClick={() => select(p.key)}
          />
        ))}
      </div>
      <ul className="stack-legend" aria-label="구성 범례">
        {parts.map((p) => (
          <li
            key={p.key}
            className={`legend-item ${active === p.key ? 'is-active' : ''}`}
            data-legend={p.key}
            onMouseEnter={() => setActive(p.key)}
            onMouseLeave={() => setActive((cur) => (cur === p.key ? null : cur))}
            onClick={() => select(p.key)}
          >
            <span className="legend-label">
              <span className={`swatch b-${p.key}`} aria-hidden="true" />
              {p.label}
            </span>
            <span className="legend-num">
              {fmtNum(p.count)}
              <span className="legend-unit">건</span>
            </span>
            <span className="legend-pct">
              {pct(p.count, total)} <span className="legend-denom">/ {fmtNum(total)}</span>
            </span>
            <span className="legend-note">{p.note}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Mini 100% bar for category directory rows.
// ---------------------------------------------------------------------------
export function MiniBar({ stats }) {
  const parts = stats?.parts || [];
  return (
    <span className="mini-bar" aria-hidden="true">
      {parts.map((p) => (
        <span key={p.key} className={`mini-seg b-${p.key}`} style={{ width: `${p.pct}%` }} />
      ))}
    </span>
  );
}

// ---------------------------------------------------------------------------
// Figure 2 — real publication-year distribution (2007–2026), stacked by freshness.
// HTML/CSS bars keep labels legible at 375px; zero-count years stay on the axis.
// ---------------------------------------------------------------------------
export function YearChart({ distribution, checkedAt }) {
  const [activeYear, setActiveYear] = useState(null);
  const yearsData = distribution?.years || [];
  const range = distribution?.yearRange || [];
  const columns = useMemo(() => {
    const map = new Map(yearsData.map((y) => [y.year, y]));
    const first = range[0] ?? yearsData[0]?.year ?? 2007;
    const last = range[1] ?? yearsData[yearsData.length - 1]?.year ?? 2026;
    const out = [];
    for (let y = first; y <= last; y += 1) {
      out.push(map.get(y) || { year: y, total: 0, fresh: 0, caution: 0, old: 0 });
    }
    return out;
  }, [yearsData, range]);
  const max = Math.max(1, ...columns.map((c) => c.total));
  const maxTotal = Math.max(...columns.map((c) => c.total));
  const dated = distribution?.dated || 0;
  const totalAll = distribution?.total || 0;
  const active = columns.find((c) => c.year === activeYear) || null;
  const ticks = [0, 500, 1000].filter((t) => t <= max);
  const lastYear = columns[columns.length - 1];
  const prevYear = columns[columns.length - 2];
  const earlyYears = columns.slice(0, Math.max(0, columns.length - 2));
  const earlySum = earlyYears.reduce((a, c) => a + c.total, 0);
  const majorYears = new Set([columns[0]?.year, columns[Math.floor((columns.length - 1) / 2)]?.year, lastYear?.year].filter(Boolean));

  return (
    <figure className="figure figure-years" data-year-chart="1" id="years">
      <figcaption className="fig-head">
        <span className="fig-no">그림 2</span>
        <h2 className="fig-title">발행·수정 연도별 인용 분포</h2>
        <span className="fig-meta">
          날짜를 확인한 정상 페이지 {fmtNum(dated)}건 · {columns[0]?.year}~{lastYear?.year}
        </span>
      </figcaption>
      <p className="chart-readout" role="status" aria-live="polite" data-year-readout="1">
        {active ? (
          active.total > 0 ? (
            <>
              <b>{active.year}년</b>
              <span className="readout-num">{fmtNum(active.total)}건</span>
              <span>
                최신 {fmtNum(active.fresh)} · 주의 {fmtNum(active.caution)} · 오래됨 {fmtNum(active.old)}
              </span>
            </>
          ) : (
            <>
              <b>{active.year}년</b> — 이 해 날짜가 확인된 인용은 없습니다.
            </>
          )
        ) : (
          <>
            {lastYear?.year}년 <b>{fmtNum(lastYear?.total)}건</b> ({pct(lastYear?.total, dated)}) · {prevYear?.year}년 {fmtNum(prevYear?.total)}건 ·{' '}
            {earlyYears[0]?.year}~{earlyYears[earlyYears.length - 1]?.year}년 {fmtNum(earlySum)}건
          </>
        )}
      </p>
      <div className="years-plot" role="group" aria-label="발행·수정 연도별 인용 건수 막대 차트">
        <div className="years-grid" aria-hidden="true">
          {ticks.map((t) => (
            <div key={t} className="grid-line" style={{ bottom: `${(t / max) * 100}%` }}>
              <span>{t === 0 ? '0' : fmtNum(t)}</span>
            </div>
          ))}
        </div>
        {/* Hand-written SVG bars (no chart library): one <rect> per freshness segment, scaled 0–1000 × 0–100. */}
        <svg className="years-svg" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
          {columns.map((c, i) => {
            if (!c.total) return null;
            const colW = 1000 / columns.length;
            const barW = colW * 0.74;
            const x = i * colW + (colW - barW) / 2;
            let cum = 0;
            const rects = [];
            for (const key of ['fresh', 'caution', 'old']) {
              const v = c[key] || 0;
              if (v <= 0) continue;
              const h = (v / max) * 100;
              rects.push(<rect key={key} className={`svg-seg seg-${key}`} x={x} y={100 - cum - h} width={barW} height={h} />);
              cum += h;
            }
            return <g key={c.year} data-svg-year={c.year}>{rects}</g>;
          })}
        </svg>
        <div className="years-cols">
          {columns.map((c) => {
            const isActive = activeYear === c.year;
            return (
              <div className={`year-col ${isActive ? 'is-active' : ''} ${majorYears.has(c.year) ? 'is-major' : ''}`} key={c.year} data-year={c.year} data-total={c.total}>
                {c.total >= 500 && <span className="year-value">{fmtNum(c.total)}</span>}
                {c.total > 0 ? (
                  <button
                    type="button"
                    className="year-bar"
                    aria-label={`${c.year}년 ${fmtNum(c.total)}건 — 최신 ${c.fresh}, 주의 ${c.caution}, 오래됨 ${c.old}`}
                    aria-pressed={isActive}
                    onMouseEnter={() => setActiveYear(c.year)}
                    onMouseLeave={() => setActiveYear((cur) => (cur === c.year ? null : cur))}
                    onFocus={() => setActiveYear(c.year)}
                    onBlur={() => setActiveYear((cur) => (cur === c.year ? null : cur))}
                    onClick={() => setActiveYear(c.year)}
                  />
                ) : (
                  <span className="year-empty" aria-hidden="true" />
                )}
                <span className="year-tick">{c.year}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="years-foot">
        <span className="years-key">
          <span className="swatch b-fresh" aria-hidden="true" /> 최신
          <span className="swatch b-caution" aria-hidden="true" /> 주의
          <span className="swatch b-old" aria-hidden="true" /> 오래됨
        </span>
        <span className="fig-source">
          출처 GenRank.com API v2 · 실제 HTTP GET · 실측 {fmtDateTime(checkedAt)} KST · 날짜를 확인하지 못한 인용 {fmtNum(totalAll - dated)}건은 분모에서 제외
        </span>
      </div>
    </figure>
  );
}
