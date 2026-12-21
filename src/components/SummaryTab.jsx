import React from 'react';
import { fmtPct, fmtPp, fmtInt, externalUrl } from '../lib/format.js';
import { typeLabel, consensusLabel, summaryInsights } from '../lib/metrics.js';
import { categoryHash } from '../lib/hooks.js';
import { verdictMeta } from '../lib/questions.js';
import GlobalGap from './GlobalGap.jsx';
import ActionPack from './ActionPack.jsx';

export default function SummaryTab({ snap, matrix, citations, categoryUrl, qdoc, globalGap = null, globalIndex = null, liveMode = false }) {
  const insights = summaryInsights({ matrix, citations });
  const cons = consensusLabel(matrix.consensus);
  const d0 = citations.domains[0];
  const media3 = citations.domains.slice(0, 3);
  const surfaceCount = citations.surfaces.length || 6;
  const top5 = matrix.rows.slice(0, 5);

  const topType = citations.typesSorted[0];
  const activeTypes = citations.typesSorted.filter((t) => t.responses > 0);
  const modelTypes = citations.perModelTypes || [];

  const maxTop5 = Math.max(0.0001, ...top5.flatMap((r) => r.rates));
  const axisMax = Math.min(1, Math.max(0.1, Math.ceil(maxTop5 * 10) / 10));
  const axisTicks = [0, axisMax / 2, axisMax];

  return (
    <div className="tab-panel" data-tab-panel="summary">
      {/* 1) 핵심 결론 박스 — 신호등 2개 + 한 줄 진단/처방 */}
      <section className="signal-grid" aria-label="핵심 결론">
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
            상위 10개 브랜드 · AI 6곳 격차 평균 <b>{fmtPp(matrix.avgRange, 1)}</b>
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

      <section className="insight-box" aria-label="결론과 오늘 할 일">
        <div className="insight-row" data-insight="diagnosis">
          <span className="insight-tag">결론</span>
          <p>{insights.diagnosis}</p>
        </div>
        <div className="insight-row rx-card" data-insight="prescription">
          <span className="insight-tag">오늘 할 일</span>
          <p>{insights.prescription}</p>
        </div>
      </section>

      {/* 1b) 질문별 원문 백데이터 바로가기 */}
      {qdoc?.questions?.length > 0 && (
        <section className="block q-drill" aria-label="원문 백데이터 바로가기">
          <div className="block-head">
            <h2 className="block-title">AI 6곳 원문 답변으로 직접 확인하기</h2>
            <span className="block-sub">질문을 누르면 원문 백데이터 탭이 바로 열립니다</span>
          </div>
          <ul className="q-drill-list">
            {qdoc.questions.map((q) => {
              const v = verdictMeta(q.verdict);
              const s = q.stats || {};
              return (
                <li key={q.slug}>
                  <a
                    className="q-drill-item"
                    href={categoryHash({ key: qdoc.key, tab: 'backdata', question: q.slug })}
                    data-qdrill={q.slug}
                  >
                    <span className={`q-drill-verdict tone-${v.tone}`}>{v.label}</span>
                    <span className="q-drill-text">{q.text}</span>
                    <span className="q-drill-meta">
                      응답 {s.models_answered}/{s.models_total}곳 · 인용 {fmtInt(s.total_citations)}건 · 1순위 {s.plurality_brand || '—'}
                    </span>
                    <span className="q-drill-go">원문 보기 →</span>
                  </a>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* 2) 당장 공략할 매체 TOP 3 */}
      <section className="block">
        <div className="block-head">
          <h2 className="block-title">지금 먼저 공략할 출처 TOP 3</h2>
          <span className="block-sub">AI 6곳이 가장 많이 인용한 출처</span>
        </div>
        {media3.length === 0 ? (
          <div className="state-box">
            <h2>이번 주 출처 인용 데이터가 없습니다</h2>
            <p>GenRank.com이 이 카테고리의 인용 집계를 아직 발표하지 않았습니다.</p>
          </div>
        ) : (
          <div className="media-grid">
            {media3.map((d, i) => {
              const topUrl = d.urls?.[0];
              return (
                <article key={d.domain} className="media-card" data-media-rank={i + 1} data-domain={d.domain}>
                  <div className="media-top">
                    <span className="media-rank">{i + 1}</span>
                    <a className="media-domain" href={externalUrl(d.domain)} target="_blank" rel="noopener noreferrer">
                      {d.domain}
                    </a>
                    <span className="type-pill">{typeLabel(d.type)}</span>
                  </div>
                  <p className="media-action">
                    지금 당장 비교 콘텐츠를 올리세요 — AI {surfaceCount}곳 중 <b>{d.citeModels}곳</b>이 이 출처를 인용합니다.
                  </p>
                  <div className="media-stats">
                    <b>{d.citeModels}/{surfaceCount}개 AI</b> 인용 · 응답 <b>{fmtInt(d.responses)}건</b> · 점유 <b>{fmtPct(d.share, 1)}</b>
                  </div>
                  {topUrl ? (
                    <a className="media-url" href={topUrl.url} target="_blank" rel="noopener noreferrer" title={topUrl.title || topUrl.url}>
                      <span className="media-url-title">{topUrl.title || topUrl.url}</span>
                      <span className="media-url-count">{fmtInt(topUrl.responses)}건 ↗</span>
                    </a>
                  ) : (
                    <span className="media-url muted">대표 인용 페이지 없음</span>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 2b) v5: 한국 vs 글로벌 AI 갭 */}
      <GlobalGap gap={globalGap} globalIndex={globalIndex} categoryKey={snap.key} liveMode={liveMode} />

      {/* 3) 핵심 시각화 2개 */}
      <section className="viz-grid">
        <article className="viz-card" data-viz="source-types">
          <div className="viz-head">
            <h3 className="viz-title">AI 6곳은 각각 어디를 인용하나요</h3>
            <span className="viz-sub">AI별로 인용한 사이트 유형 비중</span>
          </div>
          <div className="stack-list" role="img" aria-label="AI 6곳별 출처 유형 비중 막대 차트">
            {modelTypes.map((m) => (
              <div key={m.surface.model_id} className="stack-row">
                <span className="stack-label" title={m.surface.label}>
                  {m.surface.short}
                </span>
                <div className="stack-bar" title={`${m.surface.label} · 유형 응답 ${fmtInt(m.total)}건`}>
                  {m.total > 0 ? (
                    m.items
                      .filter((it) => it.responses > 0)
                      .sort((a, b) => b.share - a.share)
                      .map((it) => (
                        <span
                          key={it.type}
                          className={`stack-seg seg-${it.type}`}
                          style={{ width: `${it.share * 100}%` }}
                          title={`${m.surface.label} · ${it.label}: ${fmtInt(it.responses)}건 (${fmtPct(it.share, 1)})`}
                        />
                      ))
                  ) : (
                    <span className="stack-empty">—</span>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="stack-legend">
            {activeTypes.length > 0 ? (
              activeTypes.map((t) => (
                <span key={t.type}>
                  <i className={`legend-swatch seg-${t.type}`} />
                  {t.label} <b>{fmtPct(t.share, 0)}</b>
                </span>
              ))
            ) : (
              <span className="muted">유형 데이터 없음</span>
            )}
          </div>
          {topType && (
            <p className="viz-note">
              {topType.label} 유형이 전체 인용의 <b>{fmtPct(topType.share, 0)}</b>로 가장 큽니다.
            </p>
          )}
        </article>

        <article className="viz-card" data-viz="top5-brands">
          <div className="viz-head">
            <h3 className="viz-title">1~5위 브랜드, AI별 언급률</h3>
            <span className="viz-sub">점 1개 = AI 1곳의 언급률</span>
          </div>
          <div className="dot-legend">
            {matrix.surfaces.map((s, i) => (
              <span key={s.model_id}>
                <i className={`ai-dot ai-${i}`} />
                {s.short}
              </span>
            ))}
          </div>
          <div className="dot-axis" aria-hidden="true">
            <span className="dot-axis-spacer" />
            <div className="dot-axis-ticks">
              {axisTicks.map((t, i) => (
                <span key={i} style={{ left: `${(t / axisMax) * 100}%` }}>
                  {Math.round(t * 100)}%
                </span>
              ))}
            </div>
          </div>
          <div className="dotplot">
            {top5.map((r) => (
              <div key={r.id || r.slug} className="dot-row">
                <span className="dot-brand" title={r.name}>
                  <b>{r.rank}</b> {r.name}
                </span>
                <div className="dot-track">
                  <span className="dot-gridline" style={{ left: '25%' }} />
                  <span className="dot-gridline" style={{ left: '50%' }} />
                  <span className="dot-gridline" style={{ left: '75%' }} />
                  <span
                    className="dot-range"
                    style={{ left: `${(r.min / axisMax) * 100}%`, width: `${((r.max - r.min) / axisMax) * 100}%` }}
                  />
                  {r.cells.map((c, i) => (
                    <span
                      key={`${r.id}-${i}`}
                      className={`plot-dot ai-${i}`}
                      style={{ left: `${(c.rate / axisMax) * 100}%` }}
                      title={`${r.name} · ${matrix.surfaces[i].label}: ${fmtPct(c.rate, 1)} (${fmtInt(c.mentions)}/${fmtInt(c.trials)})`}
                      aria-label={`${r.name} ${matrix.surfaces[i].short} ${fmtPct(c.rate, 1)}`}
                      data-brand={r.name}
                      data-ai={matrix.surfaces[i].short}
                      data-rate={c.rate.toFixed(4)}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="viz-note">회색 선 = 그 브랜드의 AI별 최저~최고 언급률.</p>
        </article>
      </section>

      {/* 3b) v5: 실전 액션팩 (요약 탭 = 카테고리 공략) */}
      <ActionPack scope="category" snap={snap} matrix={matrix} citations={citations} />

      {/* 4) 전체 출처 데이터 — 접이식 */}
      <details className="fold" id="all-sources">
        <summary>
          <span className="fold-title">전체 출처 데이터 펼치기 ({citations.domains.length}개)</span>
          <span className="fold-hint">도메인 20곳 · AI가 인용한 글 {fmtInt(citations.urls.length)}개</span>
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
                      <th className="num">점유</th>
                      <th className="num">인용 AI</th>
                    </tr>
                  </thead>
                  <tbody>
                    {citations.domains.map((d, i) => (
                      <tr key={d.domain} data-domain={d.domain}>
                        <td className="num muted">{i + 1}</td>
                        <td>
                          <a href={externalUrl(d.domain)} target="_blank" rel="noopener noreferrer" className="domain-link">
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
                  {citations.urls.map((u) => (
                    <li key={u.url} className="url-item">
                      <a className="url-title" href={u.url} target="_blank" rel="noopener noreferrer" title={u.title || u.url}>
                        {u.title || u.url}
                      </a>
                      <span className="url-meta">
                        {u.domain} · {typeLabel(u.type)} · <b>{fmtInt(u.responses)}건</b>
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
    </div>
  );
}
