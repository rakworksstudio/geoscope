import React, { useMemo } from 'react';
import { modelLabel, modelShort } from '../lib/metrics.js';
import { fmtInt, fmtPct, safeHttpUrl } from '../lib/format.js';
import { cleanAnswer, excerptOf, verdictMeta, categoryEvidence, questionUrl } from '../lib/questions.js';
import { buildQuestionDecision } from '../lib/decision.js';
import ConclusionCard from './ConclusionCard.jsx';
import CriteriaDisclosure from './CriteriaDisclosure.jsx';
import { IconOut } from './common.jsx';

// GenRank.com answers often name two or more brands at the same rank, so '1순위' is the
// whole set of brands at the best (lowest) rank, not one arbitrary pick.
function topEntities(r) {
  const ents = (r.entities || []).filter((e) => e.name);
  if (!ents.length) return { names: [], best: null };
  const best = Math.min(...ents.map((e) => e.rank ?? 999));
  const names = [...new Set(ents.filter((e) => (e.rank ?? 999) === best).map((e) => e.name))];
  return { names, best };
}

function topLabel(te) {
  if (!te.names.length) return '특정 브랜드 없음';
  if (te.names.length === 1) return te.names[0];
  return `${te.names[0]} 외 ${te.names.length - 1}`;
}

function CitationLink({ c }) {
  return (
    <a href={safeHttpUrl(c.url) || '#invalid-url'} target="_blank" rel="noopener noreferrer" title={c.title || c.url} data-citation-url={c.url}>
      <span className="bd-cite-domain dom">{c.domain}</span>
      <span className="bd-cite-title">{c.title || c.url}</span>
    </a>
  );
}

/**
 * AI 원문 대질 — pick one of the category's real questions and compare what the six
 * AIs actually answered, side by side, with their citations.
 */
export default function DuelTab({ qdoc, activeSlug, onSelectQuestion, categoryUrl, coverage = null }) {
  const questions = qdoc?.questions || [];
  const active = questions.find((q) => q.slug === activeSlug) || questions[0];
  const ev = useMemo(() => categoryEvidence(qdoc), [qdoc]);
  const cleaned = useMemo(
    () =>
      (active?.responses || []).map((r) => ({
        ...r,
        clean: cleanAnswer(r.response_text),
      })),
    [active?.slug],
  );
  const qd = useMemo(
    () => (active ? buildQuestionDecision({ question: active, weekStart: active.week_start || qdoc?.week_start }) : null),
    [active, qdoc],
  );

  if (!active) return null;

  const stats = active.stats || {};
  const verdict = verdictMeta(active.verdict);
  const nModels = stats.models_total || cleaned.length || 6;
  const mentions = stats.mentions || [];
  const domains = stats.domains || [];

  return (
    <div className="tab-panel v6-duel v9-duel" data-tab-panel="duel">
      {/* 0) Question selector — 질문을 고르면 그 질문의 결론이 바로 아래에 먼저 온다 */}
      <div className="bd-q-tabs" role="tablist" aria-label="질문 선택">
        {questions.map((q, i) => {
          const v = verdictMeta(q.verdict);
          const sel = q.slug === active.slug;
          return (
            <button
              key={q.slug}
              type="button"
              role="tab"
              aria-selected={sel}
              className={`bd-q-tab tone-${v.tone} ${sel ? 'active' : ''}`}
              data-question-tab={q.slug}
              data-question-verdict={v.code}
              onClick={() => onSelectQuestion(q.slug)}
            >
              <span className="bd-q-num">Q{i + 1}</span>
              <span className="bd-q-body">
                <span className="bd-q-text">{q.text}</span>
                <span className="bd-q-verdict">{v.label}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* 1) 이 질문의 결론 — 누가·무엇을·얼마로·언제까지 */}
      {qd && (
        <ConclusionCard
          className="v9-duel-conclusion"
          kicker="이 질문의 결론"
          status={{ label: verdict.label, tone: verdict.tone }}
          context={`Q. ${active.text}`}
          sentence={qd.sentence}
          sentenceLive
          facts={qd.facts}
          meta={
            <>
              측정 주 <b>{active.week_start || qdoc.week_start}</b> · 출처:{' '}
              <a href={categoryUrl || qdoc.source?.category_url || 'https://www.genrank.com/ko-kr'} target="_blank" rel="noopener noreferrer">
                GenRank.com
              </a>
            </>
          }
          actions={[
            { label: 'GenRank.com 질문 원문 ↗', href: questionUrl(active.slug), id: 'open-question' },
            { label: 'AI 6곳 원문 답변으로 →', href: '#duel-answers', id: 'jump-answers' },
          ]}
        />
      )}

      {/* 2) Verdict + six-AI answer cards */}
      <article className="bd-question" data-question-panel={active.slug}>
        <header className={`panel bd-verdict tone-${verdict.tone}`} data-verdict={verdict.code}>
          <div className="bd-verdict-stamp">
            <span className="bd-stamp-label">판결 근거</span>
            <strong>{verdict.label}</strong>
          </div>
          <div className="bd-verdict-body">
            <p className="bd-verdict-line">{verdict.line1}</p>
            <p className="bd-verdict-line">{verdict.line2}</p>
            <div className="bd-verdict-meta">
              <span>
                측정 주 <b>{active.week_start || qdoc.week_start}</b>
              </span>
              <span>
                원문 응답 <b>{stats.models_answered}/{nModels}</b>곳
              </span>
              <span>
                인용 <b>{fmtInt(stats.total_citations)}</b>건 · 도메인 <b>{fmtInt(stats.unique_domains)}</b>곳
              </span>
              <a href={questionUrl(active.slug)} target="_blank" rel="noopener noreferrer" className="bd-ext">
                GenRank.com 질문 원문 <IconOut />
              </a>
            </div>
            <CriteriaDisclosure className="v9-verdict-criteria" id={`duel-criteria-${active.slug}`} />
          </div>
        </header>

        <section className="bd-block" aria-label="AI 6곳 1순위 대질">
          <div className="block-head">
            <h3 className="block-title">AI 6곳은 각각 무엇을 1순위로 꼽았는지</h3>
            <span className="block-sub">원문 응답에서 가장 앞선 추천 브랜드</span>
          </div>
          <ul className="bd-duel-list">
            {cleaned.map((r, idx) => {
              const te = topEntities(r);
              return (
                <li key={r.model_id} className="bd-duel-row" data-duel-model={r.model_id} data-duel-top={te.names.join('|')} data-duel-best={te.best ?? ''}>
                  <span className="bd-duel-ai">
                    <i className={`ai-dot ai-${idx}`} />
                    {modelShort(r.model_id, modelLabel(r.model_id))}
                  </span>
                  <span className="bd-duel-arrow" aria-hidden="true">
                    →
                  </span>
                  <span className={`bd-duel-top ${te.names.length ? '' : 'muted'}`} title={te.names.join(', ')}>
                    {topLabel(te)}
                  </span>
                  <span className="bd-duel-count">
                    언급 {(r.entities || []).length}곳 · 인용 {(r.citations || []).length}건
                  </span>
                </li>
              );
            })}
          </ul>
        </section>

        {/* 3) Six AI answer cards */}
        <section className="bd-block" id="duel-answers" aria-label="AI 6곳 원문 답변">
          <div className="block-head">
            <h3 className="block-title">AI 6곳 원문 답변 대질 카드</h3>
            <span className="block-sub">기본 3줄 발췌 · 전문 보기로 전체 원문 · 인용한 실제 출처 링크</span>
          </div>
          <div className="bd-cards">
            {cleaned.map((r, idx) => {
              const label = modelLabel(r.model_id);
              const short = modelShort(r.model_id, label);
              const te = topEntities(r);
              const ents = [...(r.entities || [])].filter((e) => e.name).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
              const cites = r.citations || [];
              const excerpt = excerptOf(r.clean, 260);
              const hasMore = r.clean.length > excerpt.length;
              return (
                <article key={r.model_id} className="bd-card" data-model-card={r.model_id} data-model-short={short}>
                  <header className="bd-card-head">
                    <i className={`ai-dot ai-${idx}`} />
                    <h4 className="bd-card-ai">{label}</h4>
                    {te.names.length ? (
                      <span className="bd-card-top" title={te.names.join(', ')}>
                        1순위 · {topLabel(te)}
                      </span>
                    ) : (
                      <span className="bd-card-top muted">1순위 브랜드 없음</span>
                    )}
                  </header>

                  {r.clean ? (
                    <>
                      <p className="bd-excerpt clamp3" data-excerpt>
                        {excerpt}
                      </p>
                      {hasMore && (
                        <details className="bd-full">
                          <summary>
                            전문 보기 <span className="muted">({fmtInt(r.clean.length)}자)</span>
                          </summary>
                          <div className="bd-fulltext" data-fulltext>
                            {r.clean}
                          </div>
                        </details>
                      )}
                    </>
                  ) : (
                    <p className="bd-empty">이 AI는 이 질문에 응답 텍스트를 남기지 않았습니다.</p>
                  )}

                  <div className="bd-card-block">
                    <div className="bd-mini-title">
                      언급한 브랜드 <b>{fmtInt(ents.length)}</b>
                    </div>
                    {ents.length ? (
                      <div className="bd-chips" data-mentions>
                        {ents.slice(0, 6).map((m, i) => (
                          <span key={`${m.id || m.name}-${i}`} className="bd-chip">
                            <i>{m.rank ?? '-'}</i>
                            {m.name}
                          </span>
                        ))}
                        {ents.length > 6 && <span className="bd-chip more">+{ents.length - 6}</span>}
                      </div>
                    ) : (
                      <span className="muted small">언급한 브랜드가 없습니다.</span>
                    )}
                  </div>

                  <div className="bd-card-block">
                    <div className="bd-mini-title">
                      인용한 출처 <b>{fmtInt(cites.length)}</b>
                    </div>
                    {cites.length ? (
                      <>
                        <ul className="bd-cites" data-citations>
                          {cites.slice(0, 3).map((c, i) => (
                            <li key={`${c.url}-${i}`}>
                              <CitationLink c={c} />
                            </li>
                          ))}
                        </ul>
                        {cites.length > 3 && (
                          <details className="bd-more-cites">
                            <summary>인용 {cites.length - 3}건 더 보기</summary>
                            <ul className="bd-cites">
                              {cites.slice(3).map((c, i) => (
                                <li key={`${c.url}-more-${i}`}>
                                  <CitationLink c={c} />
                                </li>
                              ))}
                            </ul>
                          </details>
                        )}
                      </>
                    ) : (
                      <span className="muted small">인용한 출처가 없습니다.</span>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* 4) Source concentration + brands mentioned */}
        <div className="duel-bottom">
          <section className="panel bd-block" aria-label="출처 쏠림">
            <div className="block-head">
              <h3 className="block-title">이 질문의 답을 떠받친 출처</h3>
              <span className="block-sub">AI 6곳의 인용을 도메인별로 합산</span>
            </div>
            {domains.length ? (
              <div className="bd-source-list">
                {domains.map((d, i) => (
                  <article key={d.domain} className="bd-source-item" data-source-domain={d.domain} data-source-models={d.models}>
                    <div className="bd-source-top">
                      <span className="bd-source-rank">{i + 1}</span>
                      <a className="bd-source-domain dom" href={`https://${d.domain}`} target="_blank" rel="noopener noreferrer">
                        {d.domain}
                      </a>
                      <span className="bd-source-share">{fmtPct(d.share, 1)}</span>
                    </div>
                    <div className="bd-source-meter" role="img" aria-label={`${d.domain} AI ${d.models}/${nModels}곳 인용`}>
                      <span style={{ width: `${Math.min(100, (d.models / nModels) * 100)}%` }} />
                    </div>
                    <div className="bd-source-meta">
                      AI <b>{d.models}/{nModels}곳</b> 인용 · 인용 <b>{fmtInt(d.citations)}건</b> · 전체 인용 중 비중 <b>{fmtPct(d.share, 1)}</b>
                    </div>
                    {(d.urls || []).slice(0, 2).map((u, k) => (
                      <a key={`${u.url}-${k}`} className="bd-source-url" href={safeHttpUrl(u.url) || '#invalid-url'} target="_blank" rel="noopener noreferrer" title={u.title || u.url}>
                        {u.title || u.url}
                      </a>
                    ))}
                  </article>
                ))}
              </div>
            ) : (
              <p className="muted small">이 질문의 응답에는 인용 출처가 없습니다.</p>
            )}
            <p className="bd-note">
              판결이 ‘핵심 출처 집중’이면 AI 6곳 중 4곳 이상이 같은 도메인을 인용했거나, 3곳 이상이 같은 도메인을 인용하면서 그 도메인의 전체 인용 중 비중이 40% 이상인 경우입니다.
            </p>
          </section>

          <section className="panel bd-block" aria-label="함께 언급된 브랜드">
            <div className="block-head">
              <h3 className="block-title">AI 6곳이 함께 언급한 브랜드</h3>
              <span className="block-sub">언급한 AI 수 순 · 괄호는 최고 순위</span>
            </div>
            {mentions.length ? (
              <div className="bd-mention-list">
                {mentions.map((m) => (
                  <span key={m.name} className="bd-mention" data-brand-mention={m.name} data-brand-models={m.models}>
                    <b>{m.name}</b>
                    <small>
                      {m.models}/{nModels}곳 · 최고 {m.best_rank}순위
                    </small>
                  </span>
                ))}
              </div>
            ) : (
              <p className="muted small">함께 언급된 브랜드가 없습니다.</p>
            )}
          </section>
        </div>

        <section className="panel bd-summary v9-bd-summary" data-backdata-summary="1">
          <div className="bd-summary-left">
            <span className="bd-kicker">이 카테고리 원문 백데이터 요약</span>
            <p className="bd-lead">GenRank.com이 수집한 질문 {fmtInt(ev.questionCount)}개의 AI 6곳 원문 답변입니다.</p>
          </div>
          <div className="bd-summary-right">
            <div className="bd-summary-stats">
              <div>
                <b>{fmtInt(ev.questionCount)}</b>
                <span>질문</span>
              </div>
              <div>
                <b>{fmtInt(ev.responses)}</b>
                <span>원문 응답</span>
              </div>
              <div>
                <b>{fmtInt(ev.citations)}</b>
                <span>인용</span>
              </div>
              <div>
                <b>{fmtInt(ev.uniqueDomains)}</b>
                <span>인용 도메인</span>
              </div>
            </div>
            <div className="bd-verdict-counts" aria-label="질문별 판결 분포">
              {ev.counts.agreed > 0 && (
                <span className="bd-vchip tone-good">
                  합의됨 <b>{ev.counts.agreed}</b>
                </span>
              )}
              {ev.counts.split > 0 && (
                <span className="bd-vchip tone-warn">
                  모델별 분열 <b>{ev.counts.split}</b>
                </span>
              )}
              {ev.counts.concentrated > 0 && (
                <span className="bd-vchip tone-bad">
                  핵심 출처 집중 <b>{ev.counts.concentrated}</b>
                </span>
              )}
            </div>
          </div>
        </section>

        <details className="fold page-notes" id="backdata-notes">
          <summary>
            <span className="fold-title">원문 백데이터 산출 기준</span>
            <span className="fold-hint">
              측정 주 {active.week_start || qdoc.week_start} · 방법론 v{active.methodology_version || qdoc.methodology_version} · 출처: GenRank.com
            </span>
          </summary>
          <div className="fold-body notes-body">
            <ul className="notes-list">
              <li>
                원문 응답은 GenRank.com API v2 <code>/questions/{'{slug}'}/results</code>의 <code>responses[].response_text</code>·<code>entities</code>·
                <code>citations</code> 값입니다. 화면에는 마크다운 기호만 정리했고 문장과 인용 URL은 바꾸지 않았습니다.
              </li>
              <li>
                <b>1순위 브랜드</b>는 각 AI 응답의 <code>entities</code> 가운데 <code>rank</code>가 가장 앞선 브랜드입니다. 특정 브랜드를 꼽지 않은 응답은 ‘특정 브랜드 없음’으로 표시합니다.
              </li>
              <li>
                <b>판결 규칙</b> — 합의됨: AI 6곳 중 4곳 이상이 같은 1순위 브랜드를 꼽고 1순위 브랜드가 2종 이하. 핵심 출처 집중: 한 도메인을 4곳 이상이 인용했거나, 3곳 이상이 인용하면서 전체 인용 중 비중이 40% 이상. 나머지: 모델별 분열.
              </li>
              <li>
                백데이터 스냅샷은 이번 주 정밀 진단 {coverage?.categories ?? 42}개 카테고리 · 질문 {coverage?.questions ?? '—'}개를 대상으로 하며, 측정 주 {active.week_start || qdoc.week_start} · 방법론 v
                {active.methodology_version || qdoc.methodology_version} 기준입니다. 판결과 집계 수치는 GeoScope가 원문 응답으로 계산한 값이며 GenRank.com의 공식 의견이 아닙니다.
              </li>
              <li>
                데이터 출처:{' '}
                <a href={categoryUrl || qdoc.source?.category_url} target="_blank" rel="noopener noreferrer">
                  출처: GenRank.com
                </a>{' '}
                · 질문 원문:{' '}
                <a href={questionUrl(active.slug)} target="_blank" rel="noopener noreferrer">
                  {active.text}
                </a>
              </li>
            </ul>
          </div>
        </details>
      </article>
    </div>
  );
}
