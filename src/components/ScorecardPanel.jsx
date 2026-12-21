import React, { useEffect, useMemo, useRef, useState } from 'react';
import { buildScorecard, drawScorecard, scorecardSummaryText, SCORECARD_WIDTH, SCORECARD_HEIGHT } from '../lib/scorecard.js';
import { copyText, downloadCanvasPng } from '../lib/browser.js';
import { categoryHash } from '../lib/hooks.js';

function safeFilePart(s) {
  return String(s || 'brand').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60);
}

/**
 * 내 브랜드 AI 성적표 — canvas 미리보기 + PNG 저장 + 요약 링크/텍스트 복사.
 * 브랜드 탭에서 브랜드를 고르면 항상 최신 GenRank.com 수치로 다시 그립니다.
 */
export default function ScorecardPanel({ snap, brand, insights, matrix }) {
  const canvasRef = useRef(null);
  const [feedback, setFeedback] = useState('');

  const card = useMemo(
    () => buildScorecard({ snap, brand, insights, matrix }),
    [snap, brand, insights, matrix],
  );

  const link = useMemo(() => {
    if (!snap || !brand?.slug) return '';
    const base = typeof window !== 'undefined' ? `${window.location.origin}${window.location.pathname}` : '';
    return `${base}${categoryHash({ key: snap.key, tab: 'brand', brand: brand.slug })}`;
  }, [snap, brand]);

  const summaryText = useMemo(() => (card ? scorecardSummaryText(card, link) : ''), [card, link]);

  useEffect(() => {
    if (canvasRef.current && card) drawScorecard(canvasRef.current, card);
  }, [card, link]);

  if (!card) return null;

  const flash = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((cur) => (cur === msg ? '' : cur)), 2600);
  };

  const handleDownload = async () => {
    const filename = `geoscope-scorecard-${safeFilePart(brand.slug || brand.name)}.png`;
    const res = await downloadCanvasPng(canvasRef.current, filename);
    flash(res ? `성적표 PNG를 저장했습니다 (${filename}).` : '이미지를 저장하지 못했습니다.');
  };

  const handleCopy = async () => {
    const ok = await copyText(summaryText);
    flash(ok ? '성적표 요약 텍스트와 링크를 복사했습니다.' : '복사하지 못했습니다. 아래 요약 텍스트를 직접 선택해 복사해 주세요.');
  };

  return (
    <section
      className="panel scorecard-panel"
      data-scorecard="1"
      data-scorecard-brand={card.brandName}
      data-scorecard-rank={card.rank ?? ''}
    >
      <div className="panel-head">
        <div>
          <h3 className="panel-title">내 브랜드 AI 성적표 이미지</h3>
          <p className="panel-sub">
            {SCORECARD_WIDTH}×{SCORECARD_HEIGHT} PNG 카드 · 브랜드명, 종합 순위, AI 노출, 가장 강한·약한 AI, 경쟁 대비 격차, 측정 주와 출처(GenRank.com)를 한 장에 담습니다.
          </p>
        </div>
        <div className="sc-actions">
          <button type="button" className="btn primary" data-action="download-scorecard" onClick={handleDownload}>
            성적표 이미지 저장 (PNG)
          </button>
          <button type="button" className="btn" data-action="copy-scorecard" onClick={handleCopy}>
            요약 링크·텍스트 복사
          </button>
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
          <span className="sc-side-label">복사되는 요약 텍스트</span>
          <pre className="sc-summary" data-scorecard-text="1" tabIndex={0}>
            {summaryText}
          </pre>
          <span className="sc-feedback" role="status" data-scorecard-feedback="1">
            {feedback}
          </span>
        </div>
      </div>
    </section>
  );
}
