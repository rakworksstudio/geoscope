import React from 'react';
import { SourceBadge, GENRANK_SITE } from './common.jsx';
import { fmtInt, fmtScore } from '../lib/format.js';

export default function CategoryPreview({ cat, rootName, meta }) {
  const week = meta?.latest_week_start;
  const genrankUrl = `https://www.genrank.com/ko-kr/c/${encodeURIComponent(cat.key)}`;
  return (
    <>
      <section className="cat-head preview-hero">
        <div className="crumb">
          <a href="#/">← 카테고리 목록</a>
          <span>/</span>
          {rootName && (
            <>
              <span>{rootName}</span>
              <span>/</span>
            </>
          )}
          <span>{cat.name_ko}</span>
        </div>
        <div className="cat-title-row">
          <div className="cat-title-main">
            <span className="group-tag">순위 미리보기 · 레벨 {cat.level}</span>
            <h1>{cat.name_ko}</h1>
            <span className="cat-en">{cat.name_en}</span>
          </div>
          <div className="cat-head-right">
            <SourceBadge week={week} href={genrankUrl} />
            <a className="btn" href={genrankUrl} target="_blank" rel="noopener noreferrer">
              GenRank.com에서 보기 ↗
            </a>
          </div>
        </div>
        <div className="meta-chips">
          <span className="meta-chip">
            카테고리 key <b>{cat.key}</b>
          </span>
          <span className="meta-chip">
            브랜드 <b>{fmtInt(cat.brands)}</b>
          </span>
          <span className="meta-chip">
            질문 <b>{fmtInt(cat.questions)}</b>
          </span>
          {(cat.regional_questions || 0) > 0 && (
            <span className="meta-chip">
              지역 질문 <b>{fmtInt(cat.regional_questions)}</b>
            </span>
          )}
        </div>
      </section>

      <div className="panel preview-card">
        <div className="panel-head">
          <div>
            <h2 className="panel-title">이 카테고리 상위 3개 브랜드</h2>
            <p className="panel-sub">이번 주 정밀 진단 42곳 밖이라 상위 3개만 보여줍니다. 실시간 API를 연결하면 이 카테고리도 전체 대시보드로 바로 열립니다.</p>
          </div>
          <SourceBadge week={week} href={genrankUrl} />
        </div>
        {(cat.leaders || []).length === 0 && <div className="muted">GenRank.com이 이 카테고리의 리더 데이터를 제공하지 않았습니다.</div>}
        {(cat.leaders || []).map((l, i) => (
          <div key={l.id || l.slug} className="preview-leader">
            <span className="pl-rank">{i + 1}</span>
            <div className="pl-main">
              <div className="pl-name">{l.name}</div>
              <div className="tiny muted">slug: {l.slug}</div>
            </div>
            <span className="pl-score">점수 {fmtScore(l.score)}</span>
          </div>
        ))}
        <div className="preview-note">
          <p>
            데이터 출처:{' '}
            <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
              GenRank.com
            </a>{' '}
            · 측정 주 {week || '—'} · 방법론 v{meta?.methodology_version || '—'} · GenRank.com 전체 카테고리 인덱스(622개)에서 받은 최신 순위입니다.
          </p>
          <a className="btn primary" href="#/">
            ← 정밀 진단 카테고리 목록으로
          </a>
        </div>
      </div>
    </>
  );
}
