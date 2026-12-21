import React from 'react';
import { SCORECARD_WIDTH, SCORECARD_HEIGHT } from '../lib/scorecard.js';

/**
 * 내 브랜드 AI 성적표 — 1200×630 PNG 미리보기와 복사용 요약 텍스트.
 * 저장/복사 버튼은 브랜드 리포트 상단 툴바에서 실행됩니다(BrandTab).
 */
export default function ScorecardPanel({ card, canvasRef, summaryText }) {
  if (!card) return null;
  return (
    <section className="panel scorecard-panel" data-scorecard="1" data-scorecard-brand={card.brandName} data-scorecard-rank={card.rank ?? ''}>
      <div className="panel-head">
        <div>
          <h3 className="panel-title">내 브랜드 AI 성적표 이미지</h3>
          <p className="panel-sub">
            {SCORECARD_WIDTH}×{SCORECARD_HEIGHT} PNG 카드 · 브랜드명, 종합 순위, AI 노출, 가장 강한·약한 AI, 경쟁 대비 격차, 측정 주와 출처(GenRank.com)를 한 장에 담습니다.
            상단 툴바의 <b>성적표 이미지 저장 (PNG)</b>로 바로 내려받습니다.
          </p>
        </div>
      </div>

      <div className="sc-grid">
        <div className="sc-preview">
          <canvas
            ref={canvasRef}
            width={SCORECARD_WIDTH}
            height={SCORECARD_HEIGHT}
            className="sc-canvas"
            data-scorecard-canvas="1"
            aria-label={`${card.brandName} ${card.categoryName} AI 성적표 카드 미리보기`}
          />
        </div>
        <div className="sc-side">
          <span className="sc-side-label">복사되는 요약 텍스트 (요약 링크·텍스트 복사)</span>
          <pre className="sc-summary" data-scorecard-text="1" tabIndex={0}>
            {summaryText}
          </pre>
        </div>
      </div>
    </section>
  );
}
