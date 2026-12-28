import React, { useEffect, useState } from 'react';
import { Link } from './router.jsx';
import {
  CHECK_API_URL,
  GENRANK_LIVE_API_BASE,
  GENRANK_QUESTION_URL,
  GENRANK_SITE,
  fmtDate,
  fmtDateTime,
  fmtNum,
  freshnessLabel,
  hostOf,
  statusLabel,
} from './format.js';

// ---------------------------------------------------------------------------
// GenRank.com API v2 live bridge — status strip (server: shared/genrank-live.js)
// The Worker calls only two fixed GenRank.com API v2 paths and returns a slim
// summary. On any failure the page keeps showing the v12 measured snapshot.
// ---------------------------------------------------------------------------

function liveUrlFor(kind, slug) {
  if (kind === 'question') return `${GENRANK_LIVE_API_BASE}/question?slug=${encodeURIComponent(slug)}`;
  return `${GENRANK_LIVE_API_BASE}/overview`;
}

export function GenrankLiveBar({ kind = 'overview', slug = '', snapshotWeek = '' }) {
  const [state, setState] = useState({ phase: 'loading' });

  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    (async () => {
      try {
        const res = await fetch(liveUrlFor(kind, slug), { headers: { Accept: 'application/json' }, signal: controller.signal });
        const data = await res.json().catch(() => null);
        if (!alive) return;
        if (res.ok && data && data.ok) setState({ phase: 'ok', data });
        else setState({ phase: 'fallback', code: (data && data.code) || `HTTP ${res.status}` });
      } catch {
        if (alive) setState({ phase: 'fallback', code: 'NETWORK' });
      } finally {
        clearTimeout(timer);
      }
    })();
    return () => {
      alive = false;
      clearTimeout(timer);
      controller.abort();
    };
  }, [kind, slug]);

  const d = state.data || null;
  const weekDiffers = state.phase === 'ok' && d && snapshotWeek && d.week_start && d.week_start !== snapshotWeek;

  return (
    <div className="live-bar" data-livebar={kind} data-live-state={state.phase} role="status" aria-live="polite">
      <span className="live-dot" aria-hidden="true" />
      <div className="live-text">
        {state.phase === 'loading' && <p className="live-line">GenRank.com API v2 실시간 연결을 확인하는 중입니다…</p>}
        {state.phase === 'ok' && kind === 'overview' && (
          <>
            <p className="live-line">
              <b>GenRank.com API v2 연결됨</b> · 최신 측정 주 <span className="mono">{d.week_start || '—'}</span> ·{' '}
              {d.status === 'completed'
                ? `측정 완료 (질문 ${fmtNum(d.questions_completed)}/${fmtNum(d.questions_total)})`
                : `측정 상태 ${d.status || '—'}`}
              {d.methodology_version ? ` · 방법론 v${d.methodology_version}` : ''} · 확인 <span className="mono">{fmtDateTime(d.fetchedAt)}</span> KST
            </p>
            {weekDiffers && (
              <p className="live-note">
                새 측정 주 <span className="mono">{d.week_start}</span> 공개 — 이 페이지의 실측표는 측정 주 <span className="mono">{snapshotWeek}</span> 스냅샷 기준입니다.
              </p>
            )}
          </>
        )}
        {state.phase === 'ok' && kind === 'question' && (
          <>
            <p className="live-line">
              <b>GenRank.com API v2 연결됨</b> · 이 질문의 이번 주 응답 <b>{fmtNum(d.response_count)}</b>개 · 인용 <b>{fmtNum(d.citation_total)}</b>건(고유 URL{' '}
              {fmtNum(d.unique_citations)}) · 측정 주 <span className="mono">{d.week_start || '—'}</span>
              {d.methodology_version ? ` · 방법론 v${d.methodology_version}` : ''} · 확인 <span className="mono">{fmtDateTime(d.fetchedAt)}</span> KST
            </p>
            {weekDiffers && (
              <p className="live-note">
                새 측정 주 <span className="mono">{d.week_start}</span> 공개 — 이 페이지의 실측표는 측정 주 <span className="mono">{snapshotWeek}</span> 스냅샷 기준입니다.
              </p>
            )}
          </>
        )}
        {state.phase === 'fallback' && (
          <p className="live-line">
            <b>GenRank.com API v2 연결 실패</b> — v12 실측 스냅샷{snapshotWeek ? `(측정 주 ${snapshotWeek})` : ''}으로 표시 중입니다. <span className="live-code">{state.code}</span>
          </p>
        )}
      </div>
      <p className="live-src">
        출처: GenRank.com ·{' '}
        {kind === 'question' && slug ? (
          <a href={GENRANK_QUESTION_URL(slug)} target="_blank" rel="noopener noreferrer">
            이 질문 원문 ↗
          </a>
        ) : (
          <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
            GenRank.com ↗
          </a>
        )}
      </p>
    </div>
  );
}

// ---------------------------------------------------------------------------
// My checks — a small browser-only list (localStorage) of checked URLs and saved
// questions. Nothing leaves the device; the user can re-check or remove items.
// ---------------------------------------------------------------------------

export const MY_LIST_KEY = 'geoscope.mylist.v1';
const MY_LIST_EVENT = 'geoscope:mylist';

export function readMyList() {
  if (typeof window === 'undefined' || !window.localStorage) return [];
  try {
    const raw = window.localStorage.getItem(MY_LIST_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((x) => x && typeof x.id === 'string') : [];
  } catch {
    return [];
  }
}

function writeMyList(items) {
  if (typeof window === 'undefined' || !window.localStorage) return;
  try {
    window.localStorage.setItem(MY_LIST_KEY, JSON.stringify(items.slice(0, 100)));
  } catch {
    // storage full or blocked — ignore
  }
  window.dispatchEvent(new CustomEvent(MY_LIST_EVENT));
}

export function saveMyItem(item) {
  const items = readMyList().filter((x) => x.id !== item.id);
  items.unshift(item);
  writeMyList(items);
}

export function removeMyItem(id) {
  writeMyList(readMyList().filter((x) => x.id !== id));
}

export function urlItemId(url) {
  return `url:${url}`;
}

export function resultToItem(result) {
  const url = result.finalUrl || result.url || '';
  return {
    id: urlItemId(url),
    type: 'url',
    url,
    title: result.pageTitle || '',
    addedAt: new Date().toISOString(),
    last: {
      status: result.status || '',
      freshness: result.freshness || '',
      httpCode: result.httpCode ?? null,
      effectiveDate: result.effectiveDate || null,
      checkedAt: result.checkedAt || new Date().toISOString(),
    },
  };
}

function useMyList() {
  const [items, setItems] = useState(null);
  useEffect(() => {
    const sync = () => setItems(readMyList());
    sync();
    window.addEventListener(MY_LIST_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(MY_LIST_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);
  return [items, setItems];
}

/** “＋ 내 검진 목록에 저장” — shown under the live URL checker result. */
export function SaveCheckButton({ result }) {
  const [saved, setSaved] = useState(false);
  const url = result ? result.finalUrl || result.url || '' : '';
  const id = url ? urlItemId(url) : '';

  useEffect(() => {
    if (!id) return;
    setSaved(readMyList().some((x) => x.id === id));
  }, [id, result]);

  if (!result || !url) return null;
  return (
    <p className="save-row" data-save-check="1">
      {saved ? (
        <span className="save-done" data-saved="1">
          내 검진 목록에 저장됨 ·{' '}
          <a href="#my-checks" className="save-link">
            목록 보기
          </a>
        </span>
      ) : (
        <button
          type="button"
          className="btn btn-line btn-small"
          onClick={() => {
            saveMyItem(resultToItem(result));
            setSaved(true);
          }}
        >
          ＋ 내 검진 목록에 저장
        </button>
      )}
    </p>
  );
}

/** “＋ 이 질문 저장” — shown on a question page. */
export function SaveQuestionButton({ slug, title }) {
  const [saved, setSaved] = useState(false);
  useEffect(() => {
    if (!slug) return;
    setSaved(readMyList().some((x) => x.id === `q:${slug}`));
  }, [slug]);

  if (!slug) return null;
  return (
    <p className="save-row" data-save-question="1">
      {saved ? (
        <span className="save-done" data-saved="1">
          내 검진 목록에 저장됨 ·{' '}
          <Link href="/#my-checks" className="save-link">
            목록 보기
          </Link>
        </span>
      ) : (
        <button
          type="button"
          className="btn btn-line btn-small"
          onClick={() => {
            saveMyItem({ id: `q:${slug}`, type: 'question', slug, title: title || '', href: `/q/${slug}/`, addedAt: new Date().toISOString() });
            setSaved(true);
          }}
        >
          ＋ 이 질문 저장
        </button>
      )}
    </p>
  );
}

function statusTone(last) {
  if (!last) return 'muted';
  if (last.status === 'dead') return 'bad';
  if (last.status && last.status !== 'alive') return 'warn';
  if (last.freshness === 'old') return 'bad';
  if (last.freshness === 'caution') return 'warn';
  if (last.freshness === 'fresh') return 'ok';
  return 'muted';
}

export function MyChecksPanel() {
  const [items, setItems] = useMyList();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function recheck(item) {
    setBusy(item.id);
    setError('');
    try {
      const res = await fetch(`${CHECK_API_URL}?url=${encodeURIComponent(item.url)}`, { headers: { Accept: 'application/json' } });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data || data.ok === false) {
        setError(`다시 검진하지 못했습니다: ${data?.code || `HTTP ${res.status}`}`);
        return;
      }
      const fresh = resultToItem(data);
      const next = readMyList().map((x) => (x.id === item.id ? { ...x, ...fresh, addedAt: x.addedAt } : x));
      writeMyList(next);
      setItems(next);
    } catch {
      setError('다시 검진하지 못했습니다: 검진 서버에 연결할 수 없습니다.');
    } finally {
      setBusy('');
    }
  }

  const list = items || [];

  return (
    <section className="my-checks" id="my-checks" data-mychecks="1" aria-labelledby="my-checks-title">
      <div className="wrap-wide">
        <div className="section-head">
          <div>
            <p className="eyebrow">MY CHECKS · 이 브라우저에만 저장</p>
            <h2 id="my-checks-title">내 검진 목록</h2>
          </div>
          <p className="section-note">
            검진한 URL과 저장한 질문을 이 브라우저의 localStorage에만 남깁니다. 다시 검진하거나 삭제할 수 있고, 서버로 보내지 않습니다.
          </p>
        </div>
        {error && (
          <p className="check-error" role="alert">
            {error}
          </p>
        )}
        {list.length === 0 ? (
          <p className="empty-note" data-mychecks-empty="1">
            아직 저장한 검진이 없습니다. 위 검진기에서 URL을 검진한 뒤 “내 검진 목록에 저장”을 누르거나, 질문 페이지에서 “이 질문 저장”을 누르면 여기에 쌓입니다.
          </p>
        ) : (
          <ul className="mycheck-list" data-mycheck-count={list.length}>
            {list.map((item) => (
              <li key={item.id} className={`mycheck-item tone-${item.type === 'url' ? statusTone(item.last) : 'muted'}`} data-mycheck-type={item.type}>
                <div className="mycheck-main">
                  <p className="mycheck-kicker">
                    {item.type === 'question' ? '질문' : 'URL'}
                    {item.type === 'url' && item.last ? (
                      <>
                        {' · '}
                        {item.last.status === 'alive' ? freshnessLabel(item.last.freshness) : statusLabel(item.last.status)}
                        {item.last.httpCode ? ` · HTTP ${item.last.httpCode}` : ''}
                        {item.last.effectiveDate ? ` · ${fmtDate(item.last.effectiveDate)}` : ''}
                      </>
                    ) : null}
                  </p>
                  {item.type === 'question' ? (
                    <Link href={item.href || `/q/${item.slug}/`} className="mycheck-title">
                      “{item.title || item.slug}”
                    </Link>
                  ) : (
                    <>
                      <p className="mycheck-title">{item.title || hostOf(item.url)}</p>
                      <p className="mycheck-url mono">{item.url}</p>
                    </>
                  )}
                  {item.last?.checkedAt && <p className="mycheck-meta">마지막 검진 {fmtDateTime(item.last.checkedAt)} KST</p>}
                </div>
                <div className="mycheck-actions">
                  {item.type === 'url' && (
                    <button type="button" className="btn btn-line btn-small" onClick={() => recheck(item)} disabled={busy === item.id}>
                      {busy === item.id ? '검진 중…' : '다시 검진'}
                    </button>
                  )}
                  <button type="button" className="btn btn-line btn-small" onClick={() => removeMyItem(item.id)}>
                    삭제
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
