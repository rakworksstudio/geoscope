import React from 'react';
import { loadBriefing } from '../lib/data.js';
import { useAsync, categoryHash } from '../lib/hooks.js';
import { useLiveSnapshot } from '../lib/live.js';
import ConclusionCard from './ConclusionCard.jsx';
import { GENRANK_SITE } from './common.jsx';

/**
 * 홈 최상단의 "이번 주 결론" — 대표·브랜드 담당자가 월요일 아침 3초 안에 보는 한 줄.
 * 데이터: public/data/briefing.json (scripts/build_briefing.mjs가 스냅샷에서 미리 계산).
 */
export default function WeeklyBriefing({ meta }) {
  const live = useLiveSnapshot();
  const state = useAsync(() => loadBriefing(), []);
  const b = state.status === 'success' ? state.data : null;

  if (state.status === 'loading' && !b) {
    return (
      <section className="v9-conclusion v9c-skeleton" aria-busy="true" aria-label="이번 주 결론 불러오는 중">
        <div className="skeleton skeleton-line" style={{ width: '22%', height: 12 }} />
        <div className="skeleton skeleton-line" style={{ width: '88%', height: 26, marginTop: 14 }} />
        <div className="skeleton skeleton-line" style={{ width: '58%', height: 26, marginTop: 8 }} />
        <div className="v9c-sk-facts">
          {[0, 1, 2, 3].map((i) => (
            <div key={i}>
              <div className="skeleton skeleton-line" style={{ width: '40%', height: 10 }} />
              <div className="skeleton skeleton-line" style={{ width: '85%', height: 14, marginTop: 8 }} />
            </div>
          ))}
        </div>
      </section>
    );
  }
  if (!b?.lead?.decision) return null;

  const hl = b.lead;
  const d = hl.decision;
  const week = b.week_start || meta?.latest_week_start;
  const liveMode = live.mode === 'live';
  const tone = hl.type === 'split' ? 'gap' : hl.type === 'concentration' ? 'edge' : 'hold';
  const statusLabel = hl.type === 'split' ? '빈틈' : hl.type === 'concentration' ? '핵심 출처' : '답변 이변';
  const duelLink = categoryHash({ key: hl.key, tab: 'duel', question: hl.question_slug });
  const diagLink = categoryHash({ key: hl.key });

  return (
    <ConclusionCard
      className="v9-home-conclusion"
      kicker="이번 주 결론"
      status={{ label: statusLabel, tone }}
      context={`${hl.group} · ${hl.category_name}`}
      sentence={d.sentence}
      facts={d.facts}
      meta={
        <>
          측정 주 <b>{week}</b> · {liveMode ? '실시간 API' : '주간 스냅샷'} · 출처:{' '}
          <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
            GenRank.com
          </a>
        </>
      }
      actions={[
        { label: '이 빈틈 열기 →', href: duelLink, primary: true, id: 'open-gap' },
        { label: `${hl.category_name} 진단 보기`, href: diagLink, id: 'open-category' },
      ]}
      foot={
        <div className="v9w-summary" data-weekly-summary="1">
          <p className="v9w-line">{b.summary?.line}</p>
          <ul className="v9w-counts" aria-label="이번 주 42개 카테고리 상태">
            <li data-status="gap">
              <b>{b.summary?.gap}</b> 빈틈
            </li>
            <li data-status="edge">
              <b>{b.summary?.edge}</b> 틈
            </li>
            <li data-status="hold">
              <b>{b.summary?.hold}</b> 굳어진 판
            </li>
            <li className="v9w-total">
              정밀 진단 {b.summary?.total ?? 42}개 카테고리 · 방법론 v{b.methodology_version}
            </li>
          </ul>
        </div>
      }
    />
  );
}
