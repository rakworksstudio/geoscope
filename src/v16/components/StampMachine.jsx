import { useCallback, useEffect, useRef, useState } from 'react';
import { checkUrlLive, liveErrorText } from '../lib/live.js';
import { downloadText, Skeleton, copyText } from './Chrome.jsx';
import { EmptyState, ErrorState, SlowNotice } from './States.jsx';
import { StampCard, StampFlow } from './FreshnessStamp.jsx';
import {
  STAMP_STATE_TEXT,
  isUrlQuery,
  normalizeUrlInput,
  questionStamp,
  searchStamps,
  stampDownloadName,
  stampShareText,
  urlStampFromCheck,
} from '../lib/stamp.js';
import { stampSvg } from '../lib/stampSvg.js';
import { downloadStampPng } from '../lib/stampCanvas.js';

// v21 — 4-second slow-response threshold for the URL freshness check (brief: slowNotice 4초 이상).
export const SLOW_MS = 4000;

const ORIGIN_FALLBACK = 'https://geoscope-21z.pages.dev';

export default function StampMachine({ stamps }) {
  const overall = stamps.overall;
  const weekStart = stamps.week_start || '2026-12-20';
  const meta = { weekStart, checkedAt: stamps.checkedAt };
  const chips = stamps.sampleChips || [];
  const defaultStamp = questionStamp(stamps.questions[stamps.defaultSlug], meta);

  const [query, setQuery] = useState('');
  const [state, setState] = useState({ status: 'ready', stamp: defaultStamp, query: '', source: 'default' });
  const [action, setAction] = useState({ status: 'idle', message: '' });
  const [origin, setOrigin] = useState(ORIGIN_FALLBACK);
  const seqRef = useRef(0);
  const abortRef = useRef(null);
  const slowTimerRef = useRef(null);
  const inputRef = useRef(null);

  useEffect(() => {
    try {
      if (window.location && window.location.origin && window.location.origin !== 'null') setOrigin(window.location.origin);
    } catch {
      /* keep fallback */
    }
    // deep link: /?q=<slug> opens that question's stamp (same link the share text carries)
    try {
      const qs = new URLSearchParams(window.location.search).get('q');
      if (qs && stamps.questions[qs]) {
        const st = stamps.questions[qs];
        setState({ status: 'ready', stamp: questionStamp(st, meta), query: st.text, source: 'query' });
        setQuery(st.text);
      }
    } catch {
      /* ignore */
    }
    return () => {
      if (abortRef.current) abortRef.current.abort();
      clearTimeout(slowTimerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const runQuery = useCallback(
    (raw) => {
      const q = String(raw ?? '').trim();
      const seq = seqRef.current + 1;
      seqRef.current = seq;
      clearTimeout(slowTimerRef.current);
      if (abortRef.current) {
        try {
          abortRef.current.abort();
        } catch {
          /* noop */
        }
        abortRef.current = null;
      }
      setAction({ status: 'idle', message: '' });
      if (!q) {
        setState({ status: 'empty', reason: 'EMPTY_QUERY', query: '' });
        return;
      }
      if (isUrlQuery(q)) {
        const url = normalizeUrlInput(q);
        const ctrl = new AbortController();
        abortRef.current = ctrl;
        setState({ status: 'loading', query: q, url });
        slowTimerRef.current = setTimeout(() => {
          if (seqRef.current !== seq) return;
          setState((s) => (s.status === 'loading' ? { ...s, status: 'slow' } : s));
        }, SLOW_MS);
        checkUrlLive(url, { llms: false, signal: ctrl.signal, timeoutMs: 15000 })
          .then((check) => {
            if (seqRef.current !== seq) return;
            clearTimeout(slowTimerRef.current);
            setState({ status: 'ready', stamp: urlStampFromCheck(url, check), query: q, source: 'url' });
          })
          .catch((err) => {
            if (seqRef.current !== seq) return;
            clearTimeout(slowTimerRef.current);
            if (ctrl.signal.aborted) {
              setState({ status: 'error', code: 'CANCELLED', httpStatus: 0, message: STAMP_STATE_TEXT.error.cancelled, query: q, url });
            } else {
              setState({ status: 'error', code: err?.code || 'ERROR', httpStatus: err?.status || 0, message: liveErrorText(err), query: q, url });
            }
          });
        return;
      }
      const hit = searchStamps(stamps, q);
      if (hit.status === 'ok') {
        setState({ status: 'ready', stamp: questionStamp(hit.stamp, meta), query: q, source: 'topic' });
      } else {
        setState({ status: 'empty', reason: 'NO_MATCH', query: q });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [stamps],
  );

  const onSubmit = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    runQuery(query);
  };

  const onChip = (label) => {
    setQuery(label);
    runQuery(label);
  };

  const onCancel = () => {
    seqRef.current += 1;
    clearTimeout(slowTimerRef.current);
    if (abortRef.current) {
      try {
        abortRef.current.abort();
      } catch {
        /* noop */
      }
      abortRef.current = null;
    }
    setState((s) => ({ status: 'error', code: 'CANCELLED', httpStatus: 0, message: STAMP_STATE_TEXT.error.cancelled, query: s.query || '', url: s.url }));
  };

  const stamp = state.status === 'ready' ? state.stamp : null;

  const onPng = async () => {
    if (!stamp) return;
    setAction({ status: 'working', message: 'PNG를 굽는 중…' });
    try {
      const res = await downloadStampPng(stamp, { overall, origin, filename: stampDownloadName(stamp, 'png') });
      setAction({ status: 'done', message: `PNG 저장 완료 — ${res.filename}` });
    } catch (err) {
      setAction({ status: 'error', message: `PNG 생성 실패: ${String(err?.message || err).slice(0, 100)}` });
    }
  };

  const onSvg = () => {
    if (!stamp) return;
    const svg = stampSvg(stamp, { overall, origin });
    const name = stampDownloadName(stamp, 'svg');
    const ok = downloadText(name, svg, 'image/svg+xml;charset=utf-8');
    setAction(ok ? { status: 'done', message: `SVG 저장 완료 — ${name}` } : { status: 'error', message: 'SVG 저장에 실패했습니다.' });
  };

  const onShare = async () => {
    if (!stamp) return;
    const text = stampShareText(stamp, origin);
    const url = `${origin}${stamp.kind === 'question' ? stamp.shareUrl : '/'}`;
    try {
      if (typeof navigator !== 'undefined' && navigator.share) {
        await navigator.share({ title: 'AI 답변 유통기한 스티커', text, url });
        setAction({ status: 'done', message: '공유 창을 열었습니다.' });
        return;
      }
    } catch (err) {
      if (err && err.name === 'AbortError') {
        setAction({ status: 'idle', message: '' });
        return;
      }
    }
    const ok = await copyText(text);
    setAction(ok ? { status: 'done', message: '공유 문구를 복사했습니다 — 붙여넣어 보내세요.' } : { status: 'error', message: '복사에 실패했습니다 — 길게 눌러 선택하세요.' });
  };

  const stageStatus = state.status;
  return (
    <div className="v21-machine" data-stamp-machine="1">
      <form className="v21-form" role="search" onSubmit={onSubmit} data-stamp-form="1" aria-label="AI 답변 유통기한 스티커 찍기">
        <label className="sr-only" htmlFor="stamp-q">
          주제 또는 URL
        </label>
        <input
          id="stamp-q"
          ref={inputRef}
          type="text"
          className="v21-input"
          inputMode="search"
          autoComplete="off"
          spellCheck="false"
          placeholder="주제 또는 URL — 예: 편의점 와인, 중고거래 앱, https://…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          data-stamp-input="1"
        />
        <button type="submit" className="btn btn-red btn-lg v21-submit" data-stamp-submit="1">
          유통기한 찍어보기
        </button>
      </form>
      <div className="v21-chips" data-stamp-samples="1" role="group" aria-label="예시 주제">
        <span className="mono v21-chips-k">예시</span>
        {chips.map((c) => (
          <button key={c.slug} type="button" className="v21-chip" data-stamp-sample={c.slug} onClick={() => onChip(c.label)}>
            {c.label}
          </button>
        ))}
      </div>

      <div className="v21-stage" data-stamp-stage="1" data-stamp-status={stageStatus} aria-live="polite">
        {stageStatus === 'ready' && stamp ? (
          <>
            <StampCard stamp={stamp} overall={overall} origin={origin} onPng={onPng} onSvg={onSvg} onShare={onShare} action={action} />
            <StampFlow stamp={stamp} weekStart={weekStart} />
          </>
        ) : null}

        {stageStatus === 'loading' ? (
          <div className="state-box state-loading" role="status" data-state="loading" data-stamp-loading="1">
            <p className="mono state-code">HTTP 검진 중 · LOADING</p>
            <Skeleton lines={2} label={STAMP_STATE_TEXT.loading} />
          </div>
        ) : null}

        {stageStatus === 'slow' ? (
          <>
            <SlowNotice code={STAMP_STATE_TEXT.slow.code} line={STAMP_STATE_TEXT.slow.line} onCancel={onCancel} onRetry={() => runQuery(state.query)} />
            <div className="state-box state-loading" role="status" data-stamp-loading="1">
              <Skeleton lines={1} label={STAMP_STATE_TEXT.loading} />
            </div>
          </>
        ) : null}

        {stageStatus === 'empty' ? (
          <EmptyState
            code={state.reason === 'EMPTY_QUERY' ? STAMP_STATE_TEXT.emptyQuery.code : STAMP_STATE_TEXT.noMatch.code}
            line={state.reason === 'EMPTY_QUERY' ? STAMP_STATE_TEXT.emptyQuery.line : STAMP_STATE_TEXT.noMatch.line(state.query)}
          >
            <span className="mono state-actions-k">예시로 다시 찍기</span>
            {chips.map((c) => (
              <button key={c.slug} type="button" className="v21-chip" data-empty-sample={c.slug} onClick={() => onChip(c.label)}>
                {c.label}
              </button>
            ))}
            <button type="button" className="v21-chip" data-empty-focus="1" onClick={() => inputRef.current && inputRef.current.focus()}>
              직접 입력
            </button>
          </EmptyState>
        ) : null}

        {stageStatus === 'error' ? (
          <ErrorState code={state.code} httpStatus={state.httpStatus} line={state.message} onRetry={() => runQuery(state.query)} />
        ) : null}
      </div>
    </div>
  );
}
