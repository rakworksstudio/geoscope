import React from 'react';

// v17 — top-level React Error Boundary. A single bad render (e.g. a corrupted localStorage
// watchlist, a future schema drift, an extension-mangled value) used to unmount #root and leave
// a blank page that repeated on every visit. Now #root always shows a recovery screen with a
// one-click "clear saved watchlist + reload" action.

export const WATCH_STORAGE_KEY_V16 = 'geoscope.watch.v16';
const LEGACY_KEYS = ['geoscope.mylist.v1', 'geoscope.live.apiKey'];

export function clearSavedWatchState() {
  try {
    localStorage.removeItem(WATCH_STORAGE_KEY_V16);
    for (const k of LEGACY_KEYS) localStorage.removeItem(k);
  } catch {
    /* storage blocked — reload still runs */
  }
}

export default class ErrorBoundary extends React.Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
    this.reset = this.reset.bind(this);
    this.reload = this.reload.bind(this);
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    try {
      // eslint-disable-next-line no-console
      console.error('GeoScope ErrorBoundary:', error, info?.componentStack || '');
    } catch {
      /* ignore */
    }
  }

  reset() {
    clearSavedWatchState();
    try {
      window.location.reload();
    } catch {
      /* ignore */
    }
  }

  reload() {
    try {
      window.location.reload();
    } catch {
      /* ignore */
    }
  }

  render() {
    if (!this.state.error) return this.props.children;
    const msg = String(this.state.error?.message || this.state.error || '알 수 없는 오류').slice(0, 220);
    return (
      <div className="shell boundary" data-error-boundary="1" role="alert">
        <main id="main" className="wrap state-page">
          <p className="sec-kicker mono">
            <span className="sec-no">!</span> ERROR BOUNDARY · 복구 화면
          </p>
          <h1 className="page-title">화면을 그리다가 오류가 났습니다 — 저장된 데이터는 그대로입니다</h1>
          <p className="page-dek">
            이 브라우저에 저장된 워치리스트 값이 손상됐을 가능성이 가장 큽니다. 아래 버튼으로 <strong>저장된 워치리스트만</strong> 지우고
            새로고침하면 홈이 정상으로 열립니다. 서버 데이터·검진 결과는 지워지지 않습니다.
          </p>
          <p className="mono boundary-msg" data-error-message="1">
            오류: {msg}
          </p>
          <div className="state-actions">
            <button type="button" className="btn btn-red btn-lg" onClick={this.reset} data-error-reset="1">
              저장된 워치리스트 초기화 후 새로고침
            </button>
            <button type="button" className="btn btn-ghost" onClick={this.reload} data-error-reload="1">
              새로고침
            </button>
            <a className="btn btn-ghost" href="/opportunities/" data-error-radar="1">
              빈자리 레이더로
            </a>
          </div>
        </main>
      </div>
    );
  }
}
