import React from 'react';
import { loadBriefing, loadQuestionsIndex } from '../lib/data.js';
import { useAsync, categoryHash } from '../lib/hooks.js';
import { SourceBadge, WithDomains } from './common.jsx';

// Opportunity-focused labels for the three raw-answer highlights picked from the collected
// questions by scripts/sync_questions.py. Kept light: one small JSON (questions_index.json / briefing.json).
const HIGHLIGHT_LABELS = {
  split: '의견 갈림 (기회)',
  concentration: '핵심 출처',
  upset: '답변 이변',
};

const HIGHLIGHT_TONES = {
  split: 'gap',
  concentration: 'edge',
  upset: 'hold',
};

export default function WeeklyHighlights() {
  // briefing.json 하나로 충분합니다(질문 수 포함). briefing에 하이라이트가 없거나 실패했을 때만 questions_index로 폴백합니다.
  const state = useAsync(async () => {
    const b = await loadBriefing();
    if (b?.highlights?.length) return { brief: b, idx: null };
    const idx = await loadQuestionsIndex().catch(() => null);
    return { brief: b || null, idx };
  }, []);
  const data = state.status === 'success' ? state.data : null;
  const brief = data?.brief || null;
  const idx = data?.idx || null;
  const highlights = brief?.highlights?.length ? brief.highlights : idx?.highlights || [];
  const week = brief?.week_start || idx?.week_start;
  const totalQuestions = brief?.summary?.questions ?? idx?.totals?.questions ?? 60;

  if (state.status === 'error') return null;

  return (
    <section className="section hl-section v9-highlights" aria-label="이번 주 AI 답변 하이라이트" data-section="weekly-highlights">
      <div className="section-head">
        <div>
          <h2 className="section-title">이번 주 AI 답변에서 드러난 기회 3건</h2>
          <p className="section-desc">
            실제 질문 {totalQuestions}개에 대한 AI 6곳의 원문 답변에서 자동으로 고른 빈틈·핵심 출처·답변 이변입니다. 카드를 누르면 그 질문의 원문 답변으로 바로 갑니다.
          </p>
        </div>
        <SourceBadge week={week} />
      </div>

      <div className="hl-grid">
        {highlights.length === 0 &&
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="hl-card v9-hl hl-skeleton" aria-hidden="true">
              <div className="skeleton skeleton-line" style={{ width: '38%', height: 14 }} />
              <div className="skeleton skeleton-line" style={{ width: '26%', height: 26, marginTop: 8 }} />
              <div className="skeleton skeleton-line" style={{ width: '88%', height: 15, marginTop: 6 }} />
              <div className="skeleton skeleton-line" style={{ width: '64%' }} />
              <div className="skeleton skeleton-line" style={{ width: '92%', height: 34, marginTop: 8 }} />
            </div>
          ))}
        {highlights.map((h) => {
          const d = h.decision || null;
          const tone = HIGHLIGHT_TONES[h.type] || 'edge';
          const actionLine = d?.actionLine || h.actionLine || '';
          return (
            <a
              key={`${h.type}-${h.question_slug}`}
              className={`hl-card v9-hl tone-${tone} hl-${h.type}`}
              href={categoryHash({ key: h.key, tab: 'duel', question: h.question_slug })}
              data-highlight-type={h.type}
              data-highlight-key={h.key}
              data-highlight-question={h.question_slug}
            >
              <div className="hl-top">
                <span className="hl-badge">{HIGHLIGHT_LABELS[h.type] || h.type_label}</span>
                <span className="hl-cat">
                  {h.group} · {h.category_name}
                </span>
              </div>

              <div className="v9-hl-metric">
                <b>
                  {h.metric}
                  <small>{h.metric_unit}</small>
                </b>
                <span>{h.metric_label}</span>
              </div>

              <h3 className="hl-headline">{h.headline}</h3>
              <p className="hl-q">“{h.question_text}”</p>

              {actionLine && (
                <p className="v9-hl-action" data-hl-action="1">
                  <WithDomains text={actionLine} />
                </p>
              )}

              <p className="hl-detail">{h.detail}</p>

              <div className="hl-foot">
                <span className="hl-go">원문 답변 보기 →</span>
              </div>
            </a>
          );
        })}
      </div>
    </section>
  );
}
