import React from 'react';
import { WithDomains } from './common.jsx';

const FACT_ORDER = ['who', 'what', 'cost', 'deadline'];

/**
 * 화면 맨 위에 오는 "이번 주 결론 한 줄" 카드.
 *  - 문장(sentence)이 먼저다. 숫자·근거는 이 카드 뒤에 온다.
 *  - facts = 누가 · 무엇을 · 얼마로 · 언제까지 (decision.js가 만든 4가지 사실).
 *  - status = { label, tone } (빈틈 / 틈 / 굳어진 판 / 의견 갈림 / 핵심 출처 / 답변 이변 / 브랜드).
 */
export default function ConclusionCard({
  kicker = '이번 주 결론',
  status = null,
  context = null,
  sentence = '',
  facts = null,
  meta = null,
  actions = [],
  foot = null,
  className = '',
  sentenceLive = false,
}) {
  const tone = status?.tone || '';
  return (
    <section className={`v9-conclusion ${className}`.trim()} data-conclusion="1" data-status={tone} aria-label={kicker}>
      <header className="v9c-head">
        <span className="v9c-kicker">{kicker}</span>
        {status?.label && (
          <span className={`v9c-status is-${tone}`} data-conclusion-status={tone}>
            {status.label}
          </span>
        )}
        {context && <span className="v9c-context">{context}</span>}
        {meta && <span className="v9c-meta">{meta}</span>}
      </header>

      <p className="v9c-sentence" data-conclusion-sentence="1" aria-live={sentenceLive ? 'polite' : undefined}>
        <WithDomains text={sentence} />
      </p>

      {facts && (
        <dl className="v9c-facts" data-conclusion-facts="1">
          {FACT_ORDER.map((k) =>
            facts[k] ? (
              <div key={k} className="v9c-fact" data-fact={k}>
                <dt>{facts[k].label}</dt>
                <dd>
                  <b>
                    <WithDomains text={facts[k].value} />
                  </b>
                  {facts[k].sub ? <span>{facts[k].sub}</span> : null}
                </dd>
              </div>
            ) : null,
          )}
        </dl>
      )}

      {actions.length > 0 && (
        <div className="v9c-actions" data-conclusion-actions="1">
          {actions.map((a, i) => {
            const cls = `v9c-btn${a.primary ? ' is-primary' : ''}`;
            const key = a.id || `${a.label}-${i}`;
            return a.href ? (
              <a
                key={key}
                className={cls}
                href={a.href}
                data-conclusion-action={a.id || 'action'}
                aria-expanded={a.expanded != null ? (a.expanded ? 'true' : 'false') : undefined}
                aria-controls={a.controls || undefined}
                onClick={a.onClick}
              >
                {a.label}
              </a>
            ) : (
              <button
                key={key}
                type="button"
                className={cls}
                data-conclusion-action={a.id || 'action'}
                aria-expanded={a.expanded != null ? (a.expanded ? 'true' : 'false') : undefined}
                aria-controls={a.controls || undefined}
                onClick={a.onClick}
              >
                {a.label}
              </button>
            );
          })}
        </div>
      )}

      {foot ? <div className="v9c-foot">{foot}</div> : null}
    </section>
  );
}
