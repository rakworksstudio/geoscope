import React, { useMemo, useRef, useState } from 'react';
import { fmtPct, fmtPp, fmtInt, externalUrl, safeHttpUrl, classifyDomainAction } from '../lib/format.js';
import { typeLabel, consensusLabel } from '../lib/metrics.js';
import { buildCategoryDecision } from '../lib/decision.js';
import { categoryHash } from '../lib/hooks.js';
import { HeatCell, RankBadge, DeltaChip, WithDomains } from './common.jsx';
import ConclusionCard from './ConclusionCard.jsx';
import CriteriaDisclosure from './CriteriaDisclosure.jsx';
import GlobalGap from './GlobalGap.jsx';
import HistoryChart from './HistoryChart.jsx';
import CoMentionGraph from './CoMentionGraph.jsx';
import FlowPipeline from './FlowPipeline.jsx';

function SignalCards({ matrix, citations }) {
  const cons = consensusLabel(matrix.consensus);
  const d0 = citations.domains[0];
  return (
    <section className="signal-grid" aria-label="핵심 지표">
      <article className={`signal-card tone-${cons.tone}`} data-signal="consensus">
        <div className="signal-head">
          <span className="signal-label">AI끼리 의견 일치</span>
          <span className="tone-badge">{cons.text}</span>
        </div>
        <div className="signal-value">
          {Math.round(matrix.consensus)}
          <small>/ 100</small>
        </div>
        <div className="gauge" role="img" aria-label={`AI끼리 의견 일치 ${Math.round(matrix.consensus)} / 100`}>
          <div className="gauge-track">
            <div className="gauge-fill" style={{ width: `${Math.max(0, Math.min(100, matrix.consensus))}%` }} />
          </div>
        </div>
        <p className="signal-sub">
          상위 10개 브랜드 · AI 6곳 간 차이 평균 <b>{fmtPp(matrix.avgRange, 1)}</b>
        </p>
      </article>

      <article className={`signal-card tone-${citations.hhiLevel.tone}`} data-signal="hhi">
        <div className="signal-head">
          <span className="signal-label">출처 쏠림 (소수 출처 집중 여부)</span>
          <span className="tone-badge">{citations.hhiLevel.text}</span>
        </div>
        <div className="signal-value">
          {fmtInt(citations.hhi)}
          <small>/ 10,000</small>
        </div>
        <div className="gauge hhi-gauge" role="img" aria-label={`출처 쏠림 ${fmtInt(citations.hhi)} / 10,000`}>
          <div className="gauge-track">
            <span className="gauge-zone zone-warn" />
            <span className="gauge-zone zone-bad" />
            <i className="gauge-marker" style={{ left: `${Math.min(100, (citations.hhi / 10000) * 100)}%` }} />
          </div>
          <div className="gauge-scale" aria-hidden="true">
            <span style={{ left: '0%' }}>0</span>
            <span style={{ left: '15%' }}>1,500</span>
            <span style={{ left: '25%' }}>2,500</span>
            <span style={{ right: 0 }}>10,000</span>
          </div>
        </div>
        <p className="signal-sub">
          1위 <b>{d0?.domain || '—'}</b> {fmtPct(citations.top1Share, 1)} · 상위 3곳 <b>{fmtPct(citations.top3Share, 1)}</b>
        </p>
      </article>
    </section>
  );
}

function Evidence3({ decision }) {
  const ev = decision.evidence || [];
  return (
    <section className="v9-evidence" aria-label="핵심 근거 3개" data-evidence-grid="1">
      {ev.map((e) => {
        const maxBar = e.bars?.length ? Math.max(0.0001, ...e.bars.map((b) => b.rate || 0)) : 0.0001;
        return (
          <article key={e.kind} className={`v9-ev is-${e.kind}`} data-evidence={e.kind}>
            <span className="v9-ev-tag">{e.tag}</span>
            <h2 className="v9-ev-title">{e.title}</h2>

            <div className="v9-ev-value">
              <b className={e.kind === 'source' ? 'dom' : ''} data-evidence-value={e.kind}>
                {e.value}
              </b>
              {e.unit ? <small>{e.unit}</small> : null}
              {e.valueNote ? <span>{e.valueNote}</span> : null}
            </div>

            {e.kind === 'gap' && e.bars?.length > 0 && (
              <div className="v9-ev-bars" aria-hidden="true">
                {e.bars.map((b) => (
                  <div key={b.label} className={`v9-ev-bar is-${b.kind}`}>
                    <span className="v9-ev-bar-label">{b.label}</span>
                    <span className="v9-ev-bar-track">
                      <i style={{ width: `${Math.max(2, Math.min(100, (b.rate / maxBar) * 100))}%` }} />
                    </span>
                    <span className="v9-ev-bar-val">{fmtPct(b.rate)}</span>
                  </div>
                ))}
              </div>
            )}

            {e.kind === 'field' && e.segments?.length > 0 && (
              <div className="v9-ev-stack" role="img" aria-label={`상위 3개 출처 점유율 ${fmtPct(e.top3Share, 1)}`}>
                {e.segments.map((s, k) => (
                  <i key={s.domain} style={{ width: `${Math.max(2, Math.min(100, s.share * 100))}%` }} data-seg={k} title={`${s.domain} ${fmtPct(s.share, 1)}`} />
                ))}
              </div>
            )}

            {e.kind === 'source' && e.actionTag && (
              <span className="v9-ev-action" data-domain-action={e.actionTag}>
                {e.actionTag}
              </span>
            )}

            {e.kind === 'source' && e.topUrl && safeHttpUrl(e.topUrl.url) && (
              <a className="v9-ev-link" href={safeHttpUrl(e.topUrl.url)} target="_blank" rel="noopener noreferrer" title={e.topUrl.title || e.topUrl.url}>
                대표 인용 글 — <b>{e.topUrl.title || e.topUrl.url}</b> ↗
              </a>
            )}

            <p className="v9-ev-body">
              <WithDomains text={e.body} />
            </p>
          </article>
        );
      })}
    </section>
  );
}

function MediaTop3({ citations }) {
  const media3 = citations.domains.slice(0, 3);
  const surfaceCount = citations.surfaces.length || 6;
  // TOP 3 안에서 1위 점유율을 100%로 두고 각 행의 막대 폭을 비례 배분 — 20.6/19.6/18.6처럼 근소해도 차이가 읽히게.
  const topShare = Math.max(0.0001, ...media3.map((d) => d.share || 0));
  return (
    <section className="panel block mediablk" data-section="top-sources" aria-label="지금 먼저 공략할 출처 TOP 3">
      <div className="block-head">
        <h2 className="block-title">지금 먼저 공략할 출처 TOP 3</h2>
        <p className="block-sub">
          이번 주 AI 답변이 가장 많이 인용한 곳 — 1번이 위 결론의 출처입니다. ‘무료/협의’는 실제 견적이 아닌 행동 유형 표기(협의는 외부 비용
          별도)입니다.
        </p>
      </div>
      {media3.length === 0 ? (
        <div className="state-box">
          <h2>이번 주 출처 인용 데이터가 없습니다</h2>
          <p>GenRank.com이 이 카테고리의 인용 집계를 아직 발표하지 않았습니다.</p>
        </div>
      ) : (
        <div className="media-list">
          {media3.map((d, i) => {
            const topUrl = d.urls?.[0];
            const actionTag = classifyDomainAction(d.domain, d.type);
            const relShare = Math.max(0, Math.min(100, ((d.share || 0) / topShare) * 100));
            return (
              <article key={d.domain} className="media-card" data-media-rank={i + 1} data-domain={d.domain}>
                <span className="media-rank">{i + 1}</span>
                <div className="media-body">
                  <div className="media-line">
                    <a className="media-domain dom" href={externalUrl(d.domain)} target="_blank" rel="noopener noreferrer">
                      {d.domain}
                    </a>
                    <span className="media-stats">
                      <span className="media-type">{typeLabel(d.type)}</span>
                      <span className="media-dot" aria-hidden="true">·</span>
                      <span className="media-action-tag" data-domain-action={actionTag} title={`이 출처의 실전 공략: ${actionTag}`}>
                        {actionTag}
                      </span>
                      <span className="media-dot" aria-hidden="true">·</span>
                      <span>
                        AI <b>{d.citeModels}/{surfaceCount}곳</b> 인용
                      </span>
                      <span className="media-dot" aria-hidden="true">·</span>
                      <span>
                        응답 <b>{fmtInt(d.responses)}건</b>
                      </span>
                    </span>
                  </div>
                  {topUrl && safeHttpUrl(topUrl.url) ? (
                    <a className="media-url" href={safeHttpUrl(topUrl.url)} target="_blank" rel="noopener noreferrer" title={topUrl.title || topUrl.url}>
                      <span className="media-url-title">{topUrl.title || topUrl.url}</span>
                      <span className="media-url-count">{fmtInt(topUrl.responses)}건 ↗</span>
                    </a>
                  ) : (
                    <span className="media-url muted">대표 인용 페이지 없음</span>
                  )}
                </div>
                <div className="media-share">
                  <span className="media-rate" data-media-kpi="share">{fmtPct(d.share, 1)}</span>
                  <span className="media-rate-label">전체 인용 중 비중</span>
                  <span
                    className="media-bar"
                    data-media-bar="1"
                    data-rel-share={relShare.toFixed(1)}
                    role="img"
                    aria-label={`TOP 3 1위 대비 ${relShare.toFixed(0)}% · 전체 인용 중 ${fmtPct(d.share, 1)}`}
                    title="막대 길이 = TOP 3 1위 대비 비율"
                  >
                    <i style={{ width: `${relShare}%` }} />
                  </span>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}

function HeatPanel({ matrix, onOpenBrand }) {
  const [showAll, setShowAll] = useState(false);
  const maxRate = Math.max(0.0001, ...matrix.rows.flatMap((r) => r.rates));
  const rows = showAll ? matrix.rows : matrix.top10;
  const div = matrix.mostDivergent[0];
  const con = matrix.mostConsensus[0];
  return (
    <section className="panel v6-heat" aria-label="AI 6곳 언급률 비교">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">AI 6곳 언급률 비교</h2>
          <p className="panel-sub">셀 = 언급률 · 차이 = 가장 높은 AI − 가장 낮은 AI(%p) · 브랜드 이름을 누르면 브랜드 리포트</p>
        </div>
        {matrix.rows.length > 10 && (
          <button type="button" className="btn small-btn" data-action="toggle-rows" onClick={() => setShowAll((v) => !v)}>
            {showAll ? '10위까지만 보기' : `20위까지 보기 (${matrix.rows.length}개)`}
          </button>
        )}
      </div>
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
              <th className="num">AI 간 차이</th>
              <th className="num">전체 언급률</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id || row.slug} className="clickable" data-brand={row.name} data-rank={row.rank} onClick={() => onOpenBrand(row.slug)}>
                <td className="brand-col">
                  <button
                    type="button"
                    className="brand-cell brand-cell-btn"
                    onClick={(e) => {
                      e.stopPropagation();
                      onOpenBrand(row.slug);
                    }}
                    title={`${row.name} — 브랜드 리포트 열기`}
                  >
                    <RankBadge rank={row.rank} />
                    <span className="brand-cell-name">{row.name}</span>
                  </button>
                </td>
                {row.cells.map((c, i) => (
                  <HeatCell key={`${row.id}-${i}`} rate={c.rate} mentions={c.mentions} maxRate={maxRate} />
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
      {(div || con) && (
        <div className="hm-highlights">
          {div && (
            <button type="button" className="hm-chip tone-bad" data-highlight="divergent" onClick={() => onOpenBrand(div.slug)}>
              <span className="hm-tag">가장 갈리는 브랜드</span>
              <b>
                {div.rank}위 {div.name}
              </b>
              <span className="hm-val">{fmtPp(div.range, 0)}</span>
              <span className="hm-sub">
                {div.best.short} {fmtPct(div.max)} ↔ {div.worst.short} {fmtPct(div.min)}
              </span>
            </button>
          )}
          {con && (
            <button type="button" className="hm-chip tone-good" data-highlight="consensus" onClick={() => onOpenBrand(con.slug)}>
              <span className="hm-tag">가장 합의된 브랜드</span>
              <b>
                {con.rank}위 {con.name}
              </b>
              <span className="hm-val">{fmtPp(con.range, 0)}</span>
              <span className="hm-sub">
                평균 {fmtPct(con.mean)} · {con.mentionedModels}/{matrix.n}개 AI가 언급
              </span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}

function WeeklyCard({ snap, history, momentum, graph, selectedBrand, onSelectBrand, onOpenBrand }) {
  const risers = momentum.risers.slice(0, 3);
  const fallers = momentum.fallers.slice(0, 3);
  const pairs = graph.topPairs.slice(0, 3);
  const selEntity = history.entities.find((e) => e.slug === selectedBrand?.slug || e.id === selectedBrand?.id) || null;

  const moveList = (list, dir) => (
    <div className={`week-move ${dir}`}>
      <div className="wm-head">{dir === 'up' ? '▲ 이번 주 급등 TOP 3' : '▼ 이번 주 하락 TOP 3'}</div>
      {list.length === 0 ? (
        <p className="muted small">{dir === 'up' ? '이번 주 상승한 브랜드가 없습니다.' : '이번 주 하락한 브랜드가 없습니다.'}</p>
      ) : (
        <ul className="wm-list">
          {list.map((r) => (
            <li key={r.id || r.slug}>
              <button type="button" className="wm-item" data-move={dir} data-brand={r.name} onClick={() => onOpenBrand(r.slug)}>
                <RankBadge rank={r.rank} />
                <span className="wm-name">{r.name}</span>
                <span className="wm-flow">
                  {r.previous_rank}위 → {r.rank}위 <DeltaChip previousRank={r.previous_rank} rank={r.rank} delta={r.delta} compact />
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  return (
    <section className="panel v6-week" data-section="weekly-momentum">
      <div className="panel-head">
        <div>
          <h2 className="panel-title">주간 급등락 · 경쟁 구도</h2>
          <p className="panel-sub">
            {snap.previous_week} → {snap.week_start} 순위 변화 · 최근 4주 함께 언급된 상위 브랜드
          </p>
        </div>
      </div>

      <div className="week-moves">
        {moveList(risers, 'up')}
        {moveList(fallers, 'down')}
      </div>

      {pairs.length > 0 && (
        <div className="week-pairs">
          <span className="wp-label">자주 함께 언급된 쌍</span>
          <ul className="wp-list">
            {pairs.map((p, i) => (
              <li key={`${p.a}-${p.b}-${i}`}>
                <button type="button" className="link-btn" onClick={() => onOpenBrand(p.aSlug)}>
                  {p.aName}
                </button>{' '}
                <span className="muted">+</span>{' '}
                <button type="button" className="link-btn" onClick={() => onOpenBrand(p.bSlug)}>
                  {p.bName}
                </button>{' '}
                <small className="muted">{fmtInt(p.answers)}건</small>
              </li>
            ))}
          </ul>
        </div>
      )}

      <details className="fold v6-week-fold" id="weekly-detail">
        <summary>
          <span className="fold-title">주간 순위 추이 · 동시 언급 지도 펼치기</span>
          <span className="fold-hint">
            최근 {history.weeks.length}주 · 브랜드 {graph.nodes.length}개{selEntity ? ` · 선택 ${selEntity.name}` : ''}
          </span>
        </summary>
        <div className="fold-body">
          <h3 className="fold-subtitle">최근 {history.weeks.length}주 순위 추이 — 상위 10</h3>
          <HistoryChart history={history} highlightSlug={selectedBrand?.slug} onPick={(slug) => onSelectBrand(slug)} />
          <p className="viz-note">굵은 선이 선택한 브랜드 · 범례를 누르면 브랜드가 바뀝니다.</p>

          <h3 className="fold-subtitle">같이 호명되는 브랜드</h3>
          {graph.nodes.length === 0 ? (
            <p className="muted small">동시 언급 데이터가 없습니다.</p>
          ) : (
            <CoMentionGraph graph={graph} selectedBrand={selectedBrand} onSelectBrand={onSelectBrand} onOpenBrand={onOpenBrand} />
          )}

          {selEntity && (
            <>
              <h3 className="fold-subtitle">{selEntity.name} 주간 순위</h3>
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
                    <tr>
                      <td>
                        <b>{selEntity.name}</b>
                      </td>
                      {selEntity.ranks.map((r, i) => (
                        <td key={i} className="num">
                          {r != null ? r > (history.cutoff || 10) ? <span className="muted">{r}위*</span> : `${r}위` : <span className="muted">—</span>}
                        </td>
                      ))}
                    </tr>
                  </tbody>
                </table>
              </div>
            </>
          )}
          <p className="fold-note">
            표의 순위는 GenRank.com history 응답의 실제 값입니다. 차트의 선은 상위 {history.cutoff || 10}위 이내인 주만 이어 그렸고(10위 밖은 *), 방법론 대버전이 바뀐 지점은 선을 끊었습니다.
          </p>
        </div>
      </details>
    </section>
  );
}

function AllSourcesFold({ citations, open = false }) {
  const surfaceCount = citations.surfaces.length || 6;
  return (
    <details className="fold v6-all-sources" id="all-sources" open={open}>
      <summary>
        <span className="fold-title">전체 출처 데이터 펼치기 ({citations.domains.length}개)</span>
        <span className="fold-hint">
          도메인 20곳 · AI가 인용한 글 {fmtInt(citations.urls.length)}개
        </span>
      </summary>
      <div className="fold-body">
        {citations.domains.length === 0 ? (
          <p className="muted">인용 도메인 데이터가 없습니다.</p>
        ) : (
          <>
            <div className="table-scroll">
              <table className="data domain-table">
                <thead>
                  <tr>
                    <th className="num">#</th>
                    <th>도메인</th>
                    <th>유형</th>
                    <th className="num">응답</th>
                    <th className="num">전체 인용 중 비중</th>
                    <th className="num">인용 AI</th>
                  </tr>
                </thead>
                <tbody>
                  {citations.domains.map((d, i) => (
                    <tr key={d.domain} data-domain={d.domain}>
                      <td className="num muted">{i + 1}</td>
                      <td>
                        <a href={externalUrl(d.domain)} target="_blank" rel="noopener noreferrer" className="domain-link dom">
                          {d.domain}
                        </a>
                      </td>
                      <td>
                        <span className="type-pill">{typeLabel(d.type)}</span>
                      </td>
                      <td className="num">
                        <b>{fmtInt(d.responses)}</b>
                      </td>
                      <td className="num">{fmtPct(d.share, 1)}</td>
                      <td className="num nowrap">
                        <span className="ai-dots" title={`${d.citeModels}/${surfaceCount}개 AI가 인용`}>
                          {Array.from({ length: surfaceCount }).map((_, k) => (
                            <span key={k} className={`dot-model ${k < d.citeModels ? 'on' : ''}`} />
                          ))}
                          <span className="dot-count">
                            {d.citeModels}/{surfaceCount}
                          </span>
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3 className="fold-subtitle">AI가 실제로 인용한 글 {fmtInt(citations.urls.length)}개</h3>
            {citations.urls.length === 0 ? (
              <p className="muted">인용 URL 데이터가 없습니다.</p>
            ) : (
              <ul className="url-grid">
                {citations.urls.filter((u) => safeHttpUrl(u.url)).map((u) => (
                  <li key={u.url} className="url-item">
                    <a className="url-title" href={safeHttpUrl(u.url)} target="_blank" rel="noopener noreferrer" title={u.title || u.url}>
                      {u.title || u.url}
                    </a>
                    <span className="url-meta">
                      <span className="dom">{u.domain}</span> · {typeLabel(u.type)} · <b>{fmtInt(u.responses)}건</b>
                    </span>
                  </li>
                ))}
              </ul>
            )}
            <p className="fold-note">
              응답 = 그 사이트·글을 인용한 서로 다른 답변 수(GenRank.com <code>responses</code>). 표 순서는 GenRank.com 응답 수 내림차순 그대로입니다.
            </p>
          </>
        )}
      </div>
    </details>
  );
}

const DETAIL_TABS = [
  { id: 'heat', label: 'AI 6곳 언급률', sub: '브랜드 20곳 × AI 6곳' },
  { id: 'flow', label: '노드 플로우', sub: '질문 → AI 6곳 → 출처 → 공략' },
  { id: 'global', label: '글로벌 AI 갭', sub: '한국어 vs 영어 인덱스' },
  { id: 'weekly', label: '주간 추이 · 경쟁', sub: '급등락 · 4주 흐름' },
  { id: 'sources', label: '전체 출처', sub: '도메인 20곳 · 인용 글' },
];

function DiagDetails({ snap, matrix, citations, momentum, history, graph, qdoc, globalGap, globalIndex, liveMode, selectedBrand, questionCount, onSelectBrand, onOpenBrand }) {
  const [sub, setSub] = useState('heat');
  const tabRefs = useRef({});

  const onKeyDown = (e, idx) => {
    let next = null;
    if (e.key === 'ArrowRight') next = (idx + 1) % DETAIL_TABS.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + DETAIL_TABS.length) % DETAIL_TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = DETAIL_TABS.length - 1;
    if (next != null) {
      e.preventDefault();
      const id = DETAIL_TABS[next].id;
      setSub(id);
      tabRefs.current[id]?.focus();
    }
  };

  return (
    <section className="v9-details" aria-label="상세 진단" data-section="diag-details">
      <div className="v9-details-head">
        <div>
          <span className="v9-details-kicker">상세 진단</span>
          <h2 className="v9-details-title">결론을 뒷받침하는 숫자와 원문</h2>
        </div>
        <p className="v9-details-sub">필요한 것만 펼쳐 보세요. 위 결론과 근거 3개는 이 안의 수치를 요약한 것입니다.</p>
      </div>

      <div className="v9-subtabs" role="tablist" aria-label="상세 진단 보기">
        {DETAIL_TABS.map((t, i) => (
          <button
            key={t.id}
            ref={(el) => {
              tabRefs.current[t.id] = el;
            }}
            type="button"
            role="tab"
            id={`detail-tab-${t.id}`}
            aria-selected={sub === t.id}
            aria-controls={`detail-panel-${t.id}`}
            tabIndex={sub === t.id ? 0 : -1}
            className={`v9-subtab ${sub === t.id ? 'active' : ''}`}
            data-detail-tab={t.id}
            onClick={() => setSub(t.id)}
            onKeyDown={(e) => onKeyDown(e, i)}
          >
            <span className="v9-subtab-label">{t.label}</span>
            <span className="v9-subtab-sub">{t.sub}</span>
          </button>
        ))}
      </div>

      <div className="v9-detail-panel" role="tabpanel" id={`detail-panel-${sub}`} aria-labelledby={`detail-tab-${sub}`} data-detail-panel={sub}>
        {sub === 'heat' && (
          <>
            <SignalCards matrix={matrix} citations={citations} />
            <HeatPanel matrix={matrix} onOpenBrand={onOpenBrand} />
          </>
        )}
        {sub === 'flow' && (
          <FlowPipeline snap={snap} matrix={matrix} citations={citations} qdoc={qdoc} questionCount={questionCount} onOpenBrand={onOpenBrand} />
        )}
        {sub === 'global' && <GlobalGap gap={globalGap} globalIndex={globalIndex} categoryKey={snap.key} liveMode={liveMode} />}
        {sub === 'weekly' && (
          <WeeklyCard
            snap={snap}
            history={history}
            momentum={momentum}
            graph={graph}
            selectedBrand={selectedBrand}
            onSelectBrand={onSelectBrand}
            onOpenBrand={onOpenBrand}
          />
        )}
        {sub === 'sources' && <AllSourcesFold citations={citations} open />}
      </div>
    </section>
  );
}

export default function DiagTab({
  snap,
  matrix,
  citations,
  momentum,
  history,
  graph,
  qdoc,
  globalGap = null,
  globalIndex = null,
  liveMode = false,
  selectedBrand = null,
  questionCount = null,
  onSelectBrand,
  onOpenBrand,
}) {
  const decision = useMemo(() => buildCategoryDecision({ snap, matrix, citations, momentum }), [snap, matrix, citations, momentum]);
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const categoryUrl = safeHttpUrl(snap.source?.category_url) || `https://www.genrank.com/ko-kr/c/${encodeURIComponent(snap.key)}`;
  const firstQ = qdoc?.questions?.[0]?.slug || null;
  const duelHref = categoryHash({ key: snap.key, tab: 'duel', question: firstQ });
  const brandHref = categoryHash({ key: snap.key, tab: 'brand', brand: selectedBrand?.slug || null });
  const statusWhy =
    decision.status === 'gap' ? 'AI 6곳의 1순위가 아직 갈림' : decision.status === 'edge' ? '1위는 있지만 판이 열려 있음' : '1위·출처 모두 강함';

  return (
    <div className="tab-panel v6-diag v9-diag" data-tab-panel="diag">
      <ConclusionCard
        kicker="이번 주 결론"
        status={{ label: decision.statusLabel, tone: decision.status }}
        context={statusWhy}
        sentence={decision.sentence}
        facts={decision.facts}
        meta={
          <>
            측정 주 <b>{snap.week_start}</b> · 방법론 v{snap.methodology_version} · 출처:{' '}
            <a href={categoryUrl} target="_blank" rel="noopener noreferrer">
              GenRank.com
            </a>
          </>
        }
        actions={[
          { label: 'AI 원문으로 확인 →', href: duelHref, primary: true, id: 'open-duel' },
          { label: '내 브랜드 리포트 →', href: brandHref, id: 'open-brand' },
          {
            label: criteriaOpen ? '판정 기준 닫기' : '판정 기준 보기',
            id: 'toggle-criteria',
            onClick: () => setCriteriaOpen((v) => !v),
            expanded: criteriaOpen,
            controls: 'diag-criteria-panel',
          },
        ]}
      />

      <CriteriaDisclosure hideToggle open={criteriaOpen} id="diag-criteria-panel" className="v9-conclusion-criteria" />

      <Evidence3 decision={decision} />

      <MediaTop3 citations={citations} />

      <DiagDetails
        snap={snap}
        matrix={matrix}
        citations={citations}
        momentum={momentum}
        history={history}
        graph={graph}
        qdoc={qdoc}
        globalGap={globalGap}
        globalIndex={globalIndex}
        liveMode={liveMode}
        selectedBrand={selectedBrand}
        questionCount={questionCount}
        onSelectBrand={onSelectBrand}
        onOpenBrand={onOpenBrand}
      />
    </div>
  );
}
