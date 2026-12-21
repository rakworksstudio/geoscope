import React from 'react';
import { SourceBadge, RankBadge, DeltaChip } from './common.jsx';
import HistoryChart from './HistoryChart.jsx';
import CoMentionGraph from './CoMentionGraph.jsx';
import { fmtInt, fmtScore } from '../lib/format.js';

export default function TrendTab({ snap, history, momentum, graph, selectedBrand, onSelectBrand, onOpenBrand, categoryUrl }) {
  const win = graph.window || {};
  const risers = momentum.risers.slice(0, 3);
  const fallers = momentum.fallers.slice(0, 3);
  const selEntity =
    history.entities.find((e) => e.slug === selectedBrand?.slug || e.id === selectedBrand?.id) || null;

  return (
    <div className="tab-panel" data-tab-panel="trend">
      <section className="momentum-grid" aria-label="주간 급등락 TOP 3">
        <div className="momentum-card up">
          <div className="momentum-head">
            <span className="momentum-title">▲ 이번 주 급등 TOP 3</span>
            <span className="momentum-sub">{snap.previous_week} → {snap.week_start}</span>
          </div>
          {risers.length === 0 ? (
            <p className="muted small">이번 주 상승한 브랜드가 없습니다.</p>
          ) : (
            <ul className="momentum-list">
              {risers.map((r) => (
                <li key={r.id || r.slug}>
                  <button type="button" className="momentum-item" data-move="up" data-brand={r.name} onClick={() => onSelectBrand(r.slug)}>
                    <RankBadge rank={r.rank} />
                    <span className="mi-name">{r.name}</span>
                    <span className="mi-flow">
                      {r.previous_rank}위 → {r.rank}위 <DeltaChip previousRank={r.previous_rank} rank={r.rank} delta={r.delta} compact />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="momentum-card down">
          <div className="momentum-head">
            <span className="momentum-title">▼ 이번 주 하락 TOP 3</span>
            <span className="momentum-sub">{snap.previous_week} → {snap.week_start}</span>
          </div>
          {fallers.length === 0 ? (
            <p className="muted small">이번 주 하락한 브랜드가 없습니다.</p>
          ) : (
            <ul className="momentum-list">
              {fallers.map((r) => (
                <li key={r.id || r.slug}>
                  <button type="button" className="momentum-item" data-move="down" data-brand={r.name} onClick={() => onSelectBrand(r.slug)}>
                    <RankBadge rank={r.rank} />
                    <span className="mi-name">{r.name}</span>
                    <span className="mi-flow">
                      {r.previous_rank}위 → {r.rank}위 <DeltaChip previousRank={r.previous_rank} rank={r.rank} delta={r.delta} compact />
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </section>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">같이 호명되는 브랜드</h2>
            <p className="panel-sub">
              최근 4주({win.from_week} ~ {win.to_week}) 같은 답에 함께 나온 상위 {graph.nodes.length}개 브랜드 · 원을 누르면 선택됩니다.
            </p>
          </div>
          <SourceBadge week={snap.week_start} href={categoryUrl} />
        </div>
        {graph.nodes.length === 0 ? (
          <div className="state-box">
            <h2>동시 언급 데이터가 없습니다</h2>
            <p>이번 4주 구간에 함께 언급된 브랜드가 최소 기준을 넘지 않았습니다.</p>
          </div>
        ) : (
          <CoMentionGraph graph={graph} selectedBrand={selectedBrand} onSelectBrand={onSelectBrand} onOpenBrand={onOpenBrand} />
        )}
      </div>

      <div className="panel">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">최근 {history.weeks.length}주 순위 추이 — 상위 10</h2>
            <p className="panel-sub">
              {history.weeks[0]?.week_start} ~ {history.weeks[history.weeks.length - 1]?.week_start} · 방법론 대버전이 바뀐 지점은 선을 끊었습니다.
            </p>
          </div>
          <SourceBadge week={snap.week_start} href={categoryUrl} />
        </div>
        <HistoryChart history={history} highlightSlug={selectedBrand?.slug} onPick={(slug) => onSelectBrand(slug)} />
        <p className="viz-note">굵은 선이 선택한 브랜드 · 범례를 누르면 브랜드가 바뀝니다.</p>
      </div>

      <details className="fold" id="trend-detail">
        <summary>
          <span className="fold-title">주간 순위 표 · 자주 묶이는 브랜드 쌍</span>
          <span className="fold-hint">
            {selEntity ? `${selEntity.name} ${history.weeks.length}주 순위` : '선택 브랜드 주간 기록'} · 쌍 {graph.topPairs.length}개
          </span>
        </summary>
        <div className="fold-body">
          <h3 className="fold-subtitle">선택한 브랜드의 주간 순위</h3>
          <div className="table-scroll">
            <table className="data weekly-table">
              <thead>
                <tr>
                  <th>브랜드</th>
                  {history.weeks.map((w) => (
                    <th key={w.week_start} className="num">
                      {w.week_start.slice(5)}
                      <div className="tiny muted">v{w.methodology_version ?? '—'}</div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {selEntity ? (
                  <tr>
                    <td>
                      <b>{selEntity.name}</b>
                    </td>
                    {selEntity.ranks.map((r, i) => (
                      <td key={i} className="num">
                        {r != null ? (r > (history.cutoff || 10) ? <span className="muted">{r}위*</span> : `${r}위`) : <span className="muted">—</span>}
                      </td>
                    ))}
                  </tr>
                ) : (
                  <tr>
                    <td colSpan={history.weeks.length + 1} className="muted">
                      선택한 브랜드는 최근 {history.weeks.length}주 상위 10위 기록이 없습니다.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {graph.topPairs.length > 0 && (
            <>
              <h3 className="fold-subtitle">자주 묶이는 브랜드 쌍</h3>
              <div className="table-scroll">
                <table className="data pair-table">
                  <thead>
                    <tr>
                      <th className="num">#</th>
                      <th>브랜드 쌍</th>
                      <th className="num">공유 답변</th>
                      <th className="num">질문</th>
                      <th className="num">AI 수</th>
                    </tr>
                  </thead>
                  <tbody>
                    {graph.topPairs.map((p, i) => (
                      <tr key={`${p.a}-${p.b}-${i}`}>
                        <td className="num muted">{i + 1}</td>
                        <td>
                          <button type="button" className="link-btn" onClick={() => onSelectBrand(p.aSlug)}>
                            {p.aName}
                          </button>{' '}
                          <span className="muted">+</span>{' '}
                          <button type="button" className="link-btn" onClick={() => onSelectBrand(p.bSlug)}>
                            {p.bName}
                          </button>
                        </td>
                        <td className="num">
                          <b>{fmtInt(p.answers)}</b>
                        </td>
                        <td className="num">{fmtInt(p.questions)}</td>
                        <td className="num">{fmtInt(p.surfaces)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p className="fold-note">
            표의 순위는 GenRank.com history 응답의 실제 값입니다. 차트의 선은 상위 {history.cutoff || 10}위 이내인 주만 이어 그렸고(10위 밖은 *), 기록이 없는 주는 —로 표시합니다.
          </p>
        </div>
      </details>
    </div>
  );
}
