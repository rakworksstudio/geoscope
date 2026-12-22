import React from 'react';
import { loadMeta } from './lib/data.js';
import { useAsync, useHashRoute } from './lib/hooks.js';
import { useLiveSnapshot, clearRateLimitNotice } from './lib/live.js';
import { weekRangeShort } from './lib/format.js';
import Home from './components/Home.jsx';
import CategoryPage from './components/CategoryPage.jsx';
import LiveConnect from './components/LiveConnect.jsx';
import { BrandLogo, GENRANK_SITE } from './components/common.jsx';

export default function App() {
  const route = useHashRoute();
  const live = useLiveSnapshot();
  const metaState = useAsync(() => loadMeta(), [live.epoch]);
  const meta = metaState.status === 'success' ? metaState.data : null;
  const week = meta?.latest_week_start || '—';

  const go = (hash) => {
    if (window.location.hash === hash) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } else {
      window.location.hash = hash;
    }
  };

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        본문으로 건너뛰기
      </a>
      <header className="site-header">
        <div className="container">
          <a className="brand-link" href="#/">
            <BrandLogo />
            <span className="brand-name">GeoScope</span>
            <span className="brand-sub">AI 6곳이 인용하는 출처</span>
          </a>
          <div className="header-right">
            <LiveConnect />
            <span className="header-chip" title={meta ? weekRangeShort(week) : undefined}>
              측정 주 <b>{week}</b>
            </span>
            <a className="header-link" href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
              출처: GenRank.com ↗
            </a>
          </div>
        </div>
      </header>

      {live.rateLimitNotice && (
        <div className="v9-live-notice" role="status" data-live-notice="rate-limit">
          <span>
            <b>실시간 API 호출 한도(429)</b> — 잠시 요청을 쉬고 있습니다. 스냅샷이 있는 화면은 내장 스냅샷으로 표시하며, 약 {live.rateLimitNotice.retryAfter}초 뒤에 다시
            시도할 수 있습니다.
          </span>
          <button type="button" onClick={clearRateLimitNotice} aria-label="실시간 API 한도 안내 닫기">
            닫기
          </button>
        </div>
      )}

      {route.name === 'home' ? (
        <Home key={`home-${live.epoch}`} meta={meta} go={go} />
      ) : (
        <CategoryPage key={`cat-${live.epoch}`} route={route} go={go} meta={meta} />
      )}

      <footer className="site-footer">
        <div className="container">
          <div className="footer-line">
            <b>측정 주 {week}</b>
            <span>·</span>
            <span>데이터 출처: <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">GenRank.com</a> API v2</span>
            <span>·</span>
            <a href="https://www.genrank.com/api/v2/docs.md" target="_blank" rel="noopener noreferrer">API 문서</a>
          </div>
          <p className="footer-note">
            GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작(참가번호 0049) · GenRank.com과 별도로 운영되는 독립 서비스. 순위·점수·언급·출처
            수치는 GenRank.com API v2 원문이고, 의견 일치·출처 쏠림·격차 계산과 행동 문구는 그 원시 카운트로 GeoScope가 직접 계산한 값입니다.
            {live.mode === 'live' ? ' 지금은 실시간 API 연결 모드로 표시하고 있습니다.' : ''}
          </p>
        </div>
      </footer>
    </div>
  );
}
