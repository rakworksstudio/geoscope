import React from 'react';
import { loadQuestionsIndex } from '../lib/data.js';
import { useAsync, categoryHash } from '../lib/hooks.js';
import { SourceBadge } from './common.jsx';

// Opportunity-focused labels for the three raw-answer highlights picked from the collected
// questions by scripts/sync_questions.py. Kept light: one small JSON (questions_index.json).
const HIGHLIGHT_LABELS = {
  split: '의견 갈림 (기회)',
  concentration: '핵심 출처',
  upset: '답변 이변',
};

export default function WeeklyHighlights() {
  const idxState = useAsync(() => loadQuestionsIndex(), []);
  const idx = idxState.status === 'success' ? idxState.data : null;
  const highlights = idx?.highlights || [];

  if (idxState.status === 'error') return null;

  return (
    <section className="section hl-section" aria-label="이번 주 AI 답변 하이라이트" data-section="weekly-highlights">
      <div className="section-head">
        <div>
          <h2 className="section-title">이번 주 AI 답변에서 드러난 기회 3건</h2>
          <p className="section-desc">
            실제 질문 {idx?.totals?.questions ?? 60}개에 대한 AI 6곳의 원문 답변을 대질해 자동으로 고른 사례입니다. 아직 누구도 굳히지 못한
            질문, 답을 떠받치는 핵심 출처, 주간 1위와 원문 답변이 어긋난 지점을 보여드립니다. 카드를 누르면 그 질문의 원문 백데이터로 바로 이동합니다.
          </p>
        </div>
        <SourceBadge week={idx?.week_start} />
      </div>

      <div className="hl-grid">
        {highlights.length === 0 &&
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="hl-card hl-skeleton" aria-hidden="true">
              <div className="skeleton skeleton-line" style={{ width: '40%', height: 14 }} />
              <div className="skeleton skeleton-line" style={{ width: '70%', height: 30 }} />
              <div className="skeleton skeleton-line" style={{ width: '92%' }} />
              <div className="skeleton skeleton-line" style={{ width: '80%' }} />
            </div>
          ))}
        {highlights.map((h) => (
          <a
            key={`${h.type}-${h.question_slug}`}
            className={`hl-card hl-${h.type}`}
            href={categoryHash({ key: h.key, tab: 'backdata', question: h.question_slug })}
            data-highlight-type={h.type}
            data-highlight-key={h.key}
            data-highlight-question={h.question_slug}
          >
            <div className="hl-top">
              <span className="hl-badge">{HIGHLIGHT_LABELS[h.type] || h.type_label}</span>
              <span className="hl-kicker">{h.kicker}</span>
            </div>
            <div className="hl-metric">
              {h.metric}
              <small>{h.metric_unit}</small>
            </div>
            <div className="hl-metric-label">{h.metric_label}</div>
            <h3 className="hl-headline">{h.headline}</h3>
            <p className="hl-q">“{h.question_text}”</p>
            <p className="hl-detail">{h.detail}</p>
            <div className="hl-foot">
              <span className="badge">
                {h.group} · {h.category_name}
              </span>
              <span className="hl-go">원문 답변 보기 →</span>
            </div>
          </a>
        ))}
      </div>
    </section>
  );
}
