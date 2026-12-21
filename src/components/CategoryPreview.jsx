import React from 'react';
import { SourceBadge, GENRANK_SITE } from './common.jsx';
import ConclusionCard from './ConclusionCard.jsx';
import { fmtInt, fmtScore } from '../lib/format.js';

export default function CategoryPreview({ cat, rootName, meta }) {
  const week = meta?.latest_week_start;
  const genrankUrl = `https://www.genrank.com/ko-kr/c/${encodeURIComponent(cat.key)}`;
  const leaders = cat.leaders || [];
  const leaderName = leaders[0]?.name || null;
  const openLive = () => window.dispatchEvent(new CustomEvent('geoscope:open-live'));
  const sentence = leaderName
    ? `이 카테고리는 이번 주 정밀 진단 42곳 밖입니다 — 상위 1위는 ${leaderName}이고, AI 6곳 언급률·인용 출처는 실시간 API를 연결하면 바로 보입니다.`
    : `이 카테고리는 이번 주 정밀 진단 42곳 밖입니다 — AI 6곳 언급률·인용 출처는 실시간 API를 연결하면 622개 전 카테고리에서 바로 보입니다.`;
  return (
    <>
      <section className="cat-head preview-hero v9-cat-head">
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

      <ConclusionCard
        className="v9-preview-conclusion"
        kicker="이번 주 결론"
        status={{ label: '미리보기', tone: 'hold' }}
        context={`${cat.name_ko} · 정밀 진단 42곳 밖`}
        sentence={sentence}
        facts={{
          who: { label: '누가', value: leaderName || '—', sub: leaderName ? '이번 주 1위 (상위 3개 미리보기)' : '리더 데이터 없음' },
          what: { label: '무엇을', value: '실시간 API 연결 → AI 6곳 언급률·인용 출처', sub: '622개 전 카테고리 열기' },
          cost: { label: '얼마로', value: '무료 — 이미 연결된 프록시', sub: '상단 상태 칩 = 실시간 API' },
          deadline: { label: '언제까지', value: '지금 바로', sub: '연결 즉시 이 카테고리 대시보드가 열립니다' },
        }}
        meta={
          <>
            측정 주 <b>{week || '—'}</b> · 출처:{' '}
            <a href={genrankUrl} target="_blank" rel="noopener noreferrer">
              GenRank.com
            </a>
          </>
        }
        actions={[
          { label: '실시간 API 연결하기 →', onClick: openLive, primary: true, id: 'open-live' },
          { label: 'GenRank.com에서 이 카테고리 보기 ↗', href: genrankUrl, id: 'open-genrank' },
        ]}
      />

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
