import React, { useId, useState } from 'react';
import { DECISION_RULES, questionVerdictThresholds, RULE_NOTE, COST_NOTE, ACTION_COST } from '../lib/decision.js';

/**
 * "판정 기준 보기" — 빈틈/틈/굳어진 판, 질문 판결, 문장 분기, '얼마로' 비용 축의
 * 실제 임계치를 src/lib/decision.js의 DECISION_RULES 상수에서 직접 읽어 표시합니다.
 * 문서·화면·로직이 같은 값을 쓰도록 숫자를 이 컴포넌트에 하드코딩하지 않습니다.
 */
export function CriteriaToggle({ open, onToggle, panelId, className = '', labelOpen = '판정 기준 닫기', labelClosed = '판정 기준 보기' }) {
  return (
    <button
      type="button"
      className={`v9-criteria-toggle ${className}`.trim()}
      data-criteria-toggle="1"
      aria-expanded={open ? 'true' : 'false'}
      aria-controls={panelId}
      onClick={onToggle}
    >
      {open ? labelOpen : labelClosed}
      <span className="v9-criteria-chev" aria-hidden="true">
        {open ? '▴' : '▾'}
      </span>
    </button>
  );
}

export function CriteriaPanel({ id, className = '' }) {
  const n = 6;
  const S = DECISION_RULES.status;
  const N = DECISION_RULES.narrative;
  const qt = questionVerdictThresholds(n);
  const pct = (v) => `${Math.round(v * 100)}%`;
  return (
    <div className={`v9-criteria ${className}`.trim()} id={id} data-criteria-panel="1">
      <p className="v9-criteria-note" data-criteria-rule-note="1">
        {RULE_NOTE}
      </p>
      <div className="v9-criteria-grid">
        <section className="v9-criteria-sec" data-criteria-sec="status">
          <h4 className="v9-criteria-h">상태 판정 — 빈틈 · 틈 · 굳어진 판</h4>
          <ul className="v9-criteria-list">
            <li data-criteria-row="gap">
              <b>빈틈</b> AI {n}곳이 각각 1순위로 꼽은 서로 다른 브랜드가 {S.gap.distinctLeadersMin}종 이상 · 또는 의견 일치 점수 {S.gap.consensusBelow} 미만 · 또는 1위
              브랜드가 AI {S.gap.leaderCoverageMax}곳 이하에서만 1순위
            </li>
            <li data-criteria-row="edge">
              <b>틈</b> 위에 해당하지 않으면서 1순위 브랜드가 {S.edge.distinctLeadersMin}종 이상 · 또는 1위 브랜드가 AI {S.edge.leaderCoverageMax}곳
              이하에서 1순위 · 또는 출처 쏠림 지수 {S.edge.hhiBelow} 미만
            </li>
            <li data-criteria-row="hold">
              <b>굳어진 판</b> 그 외 — 1위와 인용 출처가 모두 강한 상태
            </li>
          </ul>
        </section>

        <section className="v9-criteria-sec" data-criteria-sec="verdict">
          <h4 className="v9-criteria-h">질문 판결 — 합의됨 · 핵심 출처 집중 · 모델별 분열</h4>
          <ul className="v9-criteria-list">
            <li data-criteria-row="concentrated">
              <b>핵심 출처 집중</b> 한 도메인을 AI {qt.concentratedModelsMin}곳 이상이 인용 · 또는 {qt.concentratedShareModelsMin}곳 이상이 인용하면서 그
              도메인 인용 비중이 {pct(qt.concentratedShareMin)} 이상
            </li>
            <li data-criteria-row="agreed">
              <b>합의됨</b> AI {qt.agreedModelsMin}곳 이상이 같은 브랜드를 1순위로 꼽았고, 1순위로 지목된 브랜드가 {qt.agreedDistinctMax}종 이하
            </li>
            <li data-criteria-row="split">
              <b>모델별 분열</b> 그 외
            </li>
          </ul>
        </section>

        <section className="v9-criteria-sec" data-criteria-sec="narrative">
          <h4 className="v9-criteria-h">빈틈 결론 문장 분기</h4>
          <ul className="v9-criteria-list">
            <li>의견 일치 {N.consensusVeryLowBelow} 미만이면 ‘추천이 제각각’ 문장</li>
            <li>가장 갈리는 브랜드의 AI 간 격차가 {pct(N.divergentRangeMinPp)}p 이상이면 그 브랜드를 앞세운 문장</li>
            <li>그 밖에는 1순위 브랜드·의견 일치·출처 쏠림 근거로 문장을 고릅니다</li>
          </ul>
        </section>

        <section className="v9-criteria-sec" data-criteria-sec="cost">
          <h4 className="v9-criteria-h">‘얼마로’ 표기 — 실제 견적 아님</h4>
          <ul className="v9-criteria-list">
            {Object.entries(ACTION_COST).map(([key, label]) => {
              const negotiated = DECISION_RULES.cost.negotiatedKeys.includes(key);
              return (
                <li key={key} data-criteria-cost={key}>
                  {label}
                  {negotiated ? ' (외부 비용 별도)' : ''}
                </li>
              );
            })}
          </ul>
          <p className="v9-criteria-cost-note">{COST_NOTE}</p>
        </section>
      </div>
    </div>
  );
}

/**
 * 토글 + 패널을 함께 쓰는 기본형. controlled(open/onToggle) 또는 uncontrolled(defaultOpen)로 씁니다.
 */
export default function CriteriaDisclosure({ defaultOpen = false, open: openProp, onToggle, hideToggle = false, id, className = '', toggleClassName = '' }) {
  const autoId = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const panelId = id || `v9-criteria-${autoId}`;
  const [innerOpen, setInnerOpen] = useState(defaultOpen);
  const open = openProp === undefined ? innerOpen : openProp;
  const toggle = () => {
    if (openProp === undefined) setInnerOpen((v) => !v);
    if (onToggle) onToggle();
  };
  return (
    <div className={`v9-criteria-wrap ${className}`.trim()}>
      {!hideToggle && <CriteriaToggle open={open} onToggle={toggle} panelId={panelId} className={toggleClassName} />}
      {open && <CriteriaPanel id={panelId} />}
    </div>
  );
}
