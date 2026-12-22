import React, { useEffect, useRef, useState } from 'react';
import { useLiveSnapshot, connectLive, disconnectLive } from '../lib/live.js';

// Small "실시간 API 연결" control in the header + settings drawer.
// Nothing secret is ever baked into the bundle: the proxy keeps GENRANK_API_KEY server-side,
// and a visitor's own key stays in memory (or localStorage only if they opt in here).
export default function LiveConnect() {
  const live = useLiveSnapshot();
  const [open, setOpen] = useState(false);
  const [proxyUrl, setProxyUrl] = useState(live.proxyUrl || '/api/genrank');
  const [apiKey, setApiKey] = useState('');
  const [rememberKey, setRememberKey] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState(null);
  const firstFieldRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    setProxyUrl(live.proxyUrl || '/api/genrank');
    setApiKey('');
    setRememberKey(Boolean(live.keyPersisted));
    setMessage(null);
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // 다른 화면의 "실시간 API 연결" 버튼이 드로어를 열 수 있게 하는 이벤트.
  useEffect(() => {
    const onOpen = () => setOpen(true);
    window.addEventListener('geoscope:open-live', onOpen);
    return () => window.removeEventListener('geoscope:open-live', onOpen);
  }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage(null);
    const keyToUse = apiKey.trim() || (live.usingOwnKey ? live.apiKey : '');
    const result = await connectLive({
      proxyUrl,
      apiKey: keyToUse,
      rememberKey: rememberKey && Boolean(keyToUse),
    });
    setBusy(false);
    if (result.ok) {
      setApiKey('');
      setMessage({
        tone: 'ok',
        text: '실시간 API에 연결했습니다. 이제 622개 전 카테고리의 대시보드와 원문 답변을 바로 엽니다.',
      });
    } else {
      setMessage({ tone: 'error', text: result.error || '연결하지 못했습니다.' });
    }
  };

  const useSnapshot = () => {
    disconnectLive();
    setApiKey('');
    setMessage({ tone: 'ok', text: '정적 주간 스냅샷 모드로 되돌렸습니다. 다시 연결하기 전까지 외부 API를 호출하지 않습니다.' });
  };

  const isLive = live.mode === 'live';
  return (
    <>
      <button
        type="button"
        className={`live-chip ${isLive ? 'on' : ''}`}
        data-live-button="1"
        data-live-mode={live.mode}
        aria-haspopup="dialog"
        aria-expanded={open}
        onClick={() => setOpen(true)}
        title="실시간 API 연결 설정"
      >
        <span className="live-dot" aria-hidden="true" />
        {isLive ? '실시간 API' : '스냅샷 모드'}
      </button>

      {open && (
        <div
          className="live-overlay"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <aside className="live-drawer" role="dialog" aria-modal="true" aria-label="실시간 API 연결" data-live-drawer="1">
            <div className="live-drawer-head">
              <div>
                <span className="live-kicker">데이터 연결</span>
                <h2>실시간 API 연결</h2>
              </div>
              <button type="button" className="live-close" aria-label="닫기" onClick={() => setOpen(false)}>
                ✕
              </button>
            </div>

            <p className="live-desc">
              GenRank.com API v2를 프록시로 연결하면 622개 한국어 카테고리 어느 것이든 순위·매트릭스·인용·추이·그래프와
              AI 6곳 원문 답변을 실시간으로 구성합니다. 연결하지 않으면 내장된 주간 스냅샷으로 즉시 동작합니다.
            </p>

            <div className={`live-status ${isLive ? 'on' : ''}`} data-live-status={live.mode}>
              <span>
                현재 모드: <b>{isLive ? `실시간 API (${live.usingOwnKey ? '내 API 키' : '프록시 서버 키'})` : '정적 주간 스냅샷'}</b>
              </span>
              {isLive && live.proxyUrl ? <span className="live-status-url">{live.proxyUrl}</span> : null}
              {isLive && live.usingOwnKey ? (
                <span className="live-status-url">내 API 키가 이 화면의 메모리에만 적용되어 있습니다. 새로고침 후 유지하려면 “이 브라우저에 저장”을 체크하세요.</span>
              ) : null}
            </div>

            {!isLive && live.lastError ? (
              <div className="live-note warn" data-live-last-error="1">
                자동 연결 확인: {live.lastError}
              </div>
            ) : null}

            <form className="live-form" onSubmit={submit}>
              <label className="live-field">
                <span>프록시 URL</span>
                <input
                  ref={firstFieldRef}
                  type="text"
                  name="proxyUrl"
                  data-live-input-proxy="1"
                  value={proxyUrl}
                  onChange={(e) => setProxyUrl(e.target.value)}
                  placeholder="https://geoscope-genrank-proxy.workers.dev 또는 /api/genrank"
                  autoComplete="off"
                  spellCheck="false"
                />
                <small>
                  저장소의 <code>worker/index.js</code>(Cloudflare Worker) 또는 <code>api/genrank.js</code>(Vercel)를 배포한 주소입니다.
                  같은 도메인 Vercel 배포라면 <code>/api/genrank</code> 그대로 두세요.
                </small>
              </label>

              <label className="live-field">
                <span>내 GenRank API 키 (선택)</span>
                <input
                  type="password"
                  name="apiKey"
                  data-live-input-key="1"
                  value={apiKey}
                  onChange={(e) => setApiKey(e.target.value)}
                  placeholder={live.usingOwnKey ? '저장된 키 사용 중 — 바꾸려면 새 키 입력' : 'grk_...'}
                  autoComplete="off"
                  spellCheck="false"
                />
                <small>
                  비워 두면 프록시 서버의 <code>GENRANK_API_KEY</code>를 사용합니다. 입력한 키는 이 화면과 브라우저 메모리에만 있고
                  코드·저장소에는 들어가지 않습니다.
                </small>
              </label>

              <label className="live-check">
                <input type="checkbox" checked={rememberKey} onChange={(e) => setRememberKey(e.target.checked)} data-live-remember="1" />
                <span>입력한 API 키를 이 브라우저에 저장 (체크하지 않으면 새로고침 시 사라집니다)</span>
              </label>

              <div className="live-actions">
                <button type="submit" className="btn primary" disabled={busy} data-live-connect="1">
                  {busy ? '연결 확인 중…' : '연결하고 실시간으로 보기'}
                </button>
                {isLive && (
                  <button type="button" className="btn" onClick={useSnapshot} data-live-disconnect="1">
                    스냅샷으로 되돌리기
                  </button>
                )}
              </div>
            </form>

            {message && (
              <div className={`live-msg ${message.tone}`} role="status" data-live-message={message.tone}>
                {message.text}
              </div>
            )}

            <p className="live-foot">
              주간 측정 데이터 특성상 프록시 응답은 <code>Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800</code>(24시간 신선 + 7일
              재검증)으로 캐시됩니다. 같은 요청이 동시에 오면 프록시와 브라우저가 한 번의 호출로 합치고, 업스트림이 429를 돌려주면 직전 성공 응답(있으면)을 대신
              돌려줍니다. 허용된 GET 경로만 프록시가 중계하며, 서버 키는 응답에 포함되지 않습니다.
            </p>
          </aside>
        </div>
      )}
    </>
  );
}
