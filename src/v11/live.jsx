import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from './router.jsx';
import {
  CHECK_API_URL,
  GENRANK_LIVE_API_BASE,
  GENRANK_QUESTION_URL,
  GENRANK_SITE,
  actionFor,
  actionLine,
  ageLong,
  basisLabel,
  diffChecks,
  displayText,
  elapsedSince,
  fmtDate,
  fmtDateTime,
  fmtNum,
  freshnessLabel,
  freshnessShort,
  hostOf,
  myChecksCsv,
  myChecksMarkdown,
  needsRecheck,
  riskLine,
  riskWeight,
  safeDecodeUrl,
  safeHttpUrl,
  slimCheck,
  splitDecodedUrl,
  statusLabel,
  summarizeRecords,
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

function useGenrankLive(kind, slug) {
  const [state, setState] = useState({ phase: 'loading' });
  useEffect(() => {
    let alive = true;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 9000);
    setState({ phase: 'loading' });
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
  return state;
}

export function GenrankLiveBar({ kind = 'overview', slug = '', snapshotWeek = '' }) {
  const state = useGenrankLive(kind, slug);
  const d = state.data || null;
  const weekDiffers = state.phase === 'ok' && d && snapshotWeek && d.week_start && d.week_start !== snapshotWeek;
  const deltaDays = weekDiffers && !Number.isNaN(Date.parse(d.week_start) - Date.parse(snapshotWeek)) ? Math.round((Date.parse(d.week_start) - Date.parse(snapshotWeek)) / 86400000) : null;

  return (
    <div
      className="live-bar"
      data-livebar={kind}
      data-live-state={state.phase}
      data-live-week={state.phase === 'ok' ? d?.week_start || '' : ''}
      data-live-delta-days={deltaDays === null ? '' : String(deltaDays)}
      role="status"
      aria-live="polite"
    >
      <span className="live-dot" aria-hidden="true" />
      <div className="live-text">
        {state.phase === 'loading' && <p className="live-line">GenRank.com API v2 실시간 연결을 확인하는 중입니다…</p>}
        {state.phase === 'ok' && kind === 'overview' && (
          <>
            <p className="live-line">
              <b>GenRank.com API v2 연결됨</b> · 최신 측정 주{' '}
              <span className="mono live-metric" data-live-metric="week">
                {d.week_start || '—'}
              </span>
              {weekDiffers && deltaDays !== null ? (
                <span className="live-delta" data-live-metric="delta" data-live-delta={String(deltaDays)}>
                  {' '}
                  (스냅샷 <span className="mono">{snapshotWeek}</span> 대비 {deltaDays >= 0 ? '+' : ''}
                  {deltaDays}일)
                </span>
              ) : null}{' '}
              ·{' '}
              {d.status === 'completed' ? (
                <span data-live-metric="completed">
                  측정 완료 (질문 <b>{fmtNum(d.questions_completed)}</b>/{fmtNum(d.questions_total)})
                </span>
              ) : (
                <span data-live-metric="completed">측정 상태 {d.status || '—'}</span>
              )}
              {d.methodology_version ? (
                <span data-live-metric="methodology"> · 방법론 v{d.methodology_version}</span>
              ) : null} · 확인{' '}
              <span className="mono">{fmtDateTime(d.fetchedAt)}</span> KST
            </p>
            {weekDiffers && (
              <p className="live-note">
                새 측정 주 <span className="mono">{d.week_start}</span> 공개 — 이 페이지의 실측표·빈자리 순위는 측정 주 <span className="mono">{snapshotWeek}</span> 스냅샷 기준이고, 질문 페이지에서 새 주의 인용을 실시간으로 검진합니다.
              </p>
            )}
          </>
        )}
        {state.phase === 'ok' && kind === 'question' && (
          <>
            <p className="live-line">
              <b>GenRank.com API v2 연결됨</b> · 이 질문의 이번 측정 응답 <b>{fmtNum(d.response_count)}</b>개 · 인용 <b>{fmtNum(d.citation_total)}</b>건(고유 URL{' '}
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
          <p className="live-line" data-live-fallback="1">
            <b>GenRank.com API v2 연결 실패</b> — 실측 스냅샷{snapshotWeek ? `(측정 주 ${snapshotWeek})` : ''}으로 표시 중입니다. 실시간 연결은 잠시 뒤 다시 시도됩니다. <span className="live-code">{state.code}</span>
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
// Shared: Worker URL check call (with Retry-After on 429)
// ---------------------------------------------------------------------------

async function checkUrlOnce(url, timeoutMs = 13000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(`${CHECK_API_URL}?url=${encodeURIComponent(url)}`, {
      headers: { Accept: 'application/json' },
      signal: controller.signal,
    });
    const data = await res.json().catch(() => null);
    if (res.ok && data && data.ok !== false) return { ok: true, data };
    const retryAfter = Number(res.headers.get('Retry-After') || data?.retryAfter || 0) || 0;
    return { ok: false, code: data?.code || `HTTP_${res.status}`, retryAfter, message: data?.error || '' };
  } catch (err) {
    return { ok: false, code: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK', retryAfter: 0, message: '' };
  } finally {
    clearTimeout(timer);
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function displayUrl(url) {
  const decoded = safeDecodeUrl(url || '');
  const { scheme, host, rest } = splitDecodedUrl(decoded);
  const link = safeHttpUrl(url);
  const inner = (
    <>
      {scheme && <span className="url-scheme">{scheme}</span>}
      <span className="url-host">{host}</span>
      {rest && <span className="url-rest">{rest}</span>}
    </>
  );
  if (link) {
    return (
      <a className="url-display source-url" href={link} target="_blank" rel="noopener noreferrer" title={decoded}>
        {inner}
      </a>
    );
  }
  return (
    <span className="url-display source-url" title={decoded}>
      {inner}
    </span>
  );
}

// ---------------------------------------------------------------------------
// My checks — a small browser-only list (localStorage) of checked URLs and saved
// questions. Nothing leaves the device; re-checks show what changed since the
// last check, and the list can be exported as CSV / Markdown.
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
    finalUrl: url,
    title: result.pageTitle || '',
    addedAt: new Date().toISOString(),
    last: slimCheck(result),
    prev: null,
    changes: [],
    checkCount: 1,
  };
}

/** One re-check of a saved URL: keep the previous snapshot so the UI can show what changed. */
export function applyRecheckToItem(item, result) {
  const next = slimCheck(result);
  const prev = item.last || null;
  const d = prev ? diffChecks(prev, next) : { changed: false, summary: '' };
  const changes = Array.isArray(item.changes) ? item.changes.slice(-4) : [];
  if (d.changed) changes.push({ at: next.checkedAt, summary: d.summary });
  return {
    ...item,
    title: next.pageTitle || item.title || '',
    finalUrl: next.finalUrl || item.finalUrl || item.url,
    addedAt: item.addedAt || next.checkedAt,
    last: next,
    prev: prev || null,
    changes,
    checkCount: (item.checkCount || 1) + 1,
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

function downloadText(filename, text, mime) {
  if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
  return true;
}

function dateStampKst(iso) {
  const d = iso ? new Date(iso) : new Date();
  const k = new Date(d.getTime() + 9 * 3600 * 1000);
  return `${k.getUTCFullYear()}-${String(k.getUTCMonth() + 1).padStart(2, '0')}-${String(k.getUTCDate()).padStart(2, '0')}`;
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
    <span className="save-row" data-save-check="1">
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
    </span>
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
  const [message, setMessage] = useState('');
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Refresh the “다시 검진 필요” badges when the panel is (re)visited.
  useEffect(() => {
    setNowMs(Date.now());
  }, [items]);

  async function recheck(item) {
    setBusy(item.id);
    setError('');
    setMessage('');
    try {
      const out = await checkUrlOnce(item.url);
      if (!out.ok) {
        setError(`다시 검진하지 못했습니다: ${out.code || '요청 실패'}`);
        return;
      }
      const next = readMyList().map((x) => (x.id === item.id ? applyRecheckToItem(x, out.data) : x));
      writeMyList(next);
      setItems(next);
    } catch {
      setError('다시 검진하지 못했습니다: 검진 서버에 연결할 수 없습니다.');
    } finally {
      setBusy('');
    }
  }

  async function recheckAll() {
    const urls = readMyList().filter((x) => x.type === 'url');
    if (!urls.length) return;
    setBusy('ALL');
    setError('');
    setMessage('');
    let done = 0;
    for (const item of urls) {
      let out = await checkUrlOnce(item.url);
      if (!out.ok && out.code === 'RATE_LIMITED') {
        const wait = Math.min(65, Math.max(1, out.retryAfter || 30));
        setMessage(`검진 요청 제한(분당 20회) — ${wait}초 뒤 나머지를 이어서 검진합니다…`);
        await sleep(wait * 1000);
        out = await checkUrlOnce(item.url);
      }
      if (!out.ok) {
        setError(`전체 다시 검진이 ${done + 1}번째에서 멈췄습니다: ${out.code || '요청 실패'}`);
        break;
      }
      const next = readMyList().map((x) => (x.id === item.id ? applyRecheckToItem(x, out.data) : x));
      writeMyList(next);
      setItems(next);
      done += 1;
      setMessage(`전체 다시 검진 중… ${done}/${urls.length}`);
    }
    setBusy('');
    if (done > 0) setMessage(`${done}건 다시 검진 완료 · ${fmtDateTime(new Date().toISOString())} KST`);
  }

  function exportList(kind) {
    const list = readMyList();
    if (!list.length) {
      setMessage('내보낼 검진 기록이 없습니다.');
      return;
    }
    const stamp = dateStampKst();
    if (kind === 'csv') {
      downloadText(`geoscope-my-checks-${stamp}.csv`, myChecksCsv(list), 'text/csv;charset=utf-8');
      setMessage(`CSV 내보내기 완료 · ${list.length}건 (geoscope-my-checks-${stamp}.csv)`);
    } else {
      downloadText(`geoscope-my-checks-${stamp}.md`, myChecksMarkdown(list), 'text/markdown;charset=utf-8');
      setMessage(`Markdown 내보내기 완료 · ${list.length}건 (geoscope-my-checks-${stamp}.md)`);
    }
  }

  const list = items || [];
  const urlCount = list.filter((x) => x.type === 'url').length;
  const dueCount = list.filter((x) => x.type === 'url' && needsRecheck(x.last, nowMs)).length;

  return (
    <section className="my-checks" id="my-checks" data-mychecks="1" aria-labelledby="my-checks-title">
      <div className="wrap-wide">
        <div className="section-head">
          <div>
            <p className="eyebrow">MY CHECKS · 이 브라우저에만 저장</p>
            <h2 id="my-checks-title">내 검진 목록</h2>
          </div>
          <p className="section-note">
            검진한 URL과 저장한 질문을 이 브라우저의 localStorage에만 남깁니다. 다시 검진하면 지난 검진과 달라진 점(HTTP 상태·날짜·유통기한)을 표시하고, 24시간이 지난
            항목에는 <b>다시 검진 필요</b> 배지를 답니다. 서버로 보내지 않습니다.
          </p>
        </div>
        {error && (
          <p className="check-error" role="alert">
            {error}
          </p>
        )}
        {list.length > 0 && (
          <div className="mychecks-toolbar" data-mychecks-toolbar="1">
            <button type="button" className="btn btn-line btn-small" onClick={recheckAll} disabled={busy === 'ALL' || urlCount === 0} data-mychecks-recheck-all="1">
              {busy === 'ALL' ? '전체 다시 검진 중…' : `전체 다시 검진 (${urlCount})`}
            </button>
            <button type="button" className="btn btn-line btn-small" onClick={() => exportList('csv')} data-mychecks-export="csv">
              CSV 내보내기
            </button>
            <button type="button" className="btn btn-line btn-small" onClick={() => exportList('markdown')} data-mychecks-export="markdown">
              Markdown 내보내기
            </button>
            <span className="mychecks-summary" data-mychecks-summary="1">
              저장 {list.length}건 · 다시 검진 필요 {dueCount}건
            </span>
            <span className="copy-message" role="status" data-mychecks-message="1">
              {message}
            </span>
          </div>
        )}
        {list.length === 0 ? (
          <div className="empty-state" data-mychecks-empty="1" role="status">
            <p className="empty-title">아직 저장한 검진이 없습니다</p>
            <p className="empty-reason">위 검진기에서 URL을 검진한 뒤 “내 검진 목록에 저장”을 누르거나, 질문 페이지에서 “이 질문 저장”을 누르면 여기에 쌓입니다. 다시 검진하면 달라진 점만 표시합니다.</p>
            <div className="empty-actions">
              <a href="#check" className="btn btn-line btn-small">
                URL 검진하러 가기
              </a>
              <Link href="/opportunities/" className="btn btn-line btn-small">
                빈자리 레이더 보기
              </Link>
            </div>
          </div>
        ) : (
          <ul className="mycheck-list" data-mycheck-count={list.length}>
            {list.map((item) => {
              const l = item.last || {};
              const prev = item.prev || null;
              const d = item.type === 'url' && prev ? diffChecks(prev, l) : null;
              const due = item.type === 'url' && needsRecheck(l, nowMs);
              return (
                <li
                  key={item.id}
                  className={`mycheck-item tone-${item.type === 'url' ? statusTone(l) : 'muted'}`}
                  data-mycheck-type={item.type}
                  data-mycheck-id={item.id}
                  data-needs-recheck={due ? '1' : '0'}
                  data-changed={d && d.changed ? '1' : '0'}
                >
                  <div className="mycheck-main">
                    <p className="mycheck-kicker">
                      {item.type === 'question' ? '질문' : 'URL'}
                      {item.type === 'url' && item.last ? (
                        <>
                          {' · '}
                          {l.status === 'alive' ? freshnessLabel(l.freshness) : statusLabel(l.status)}
                          {l.httpCode ? ` · HTTP ${l.httpCode}` : ''}
                          {l.effectiveDate ? ` · ${fmtDate(l.effectiveDate)}` : ''}
                        </>
                      ) : null}
                      {due && (
                        <span className="badge badge-recheck" data-recheck-badge="1">
                          다시 검진 필요
                        </span>
                      )}
                      {d && d.changed && (
                        <span className="badge badge-changed" data-changed-badge="1">
                          변화 있음
                        </span>
                      )}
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
                    {item.type === 'url' && d && (
                      <p className={`mycheck-change ${d.changed ? 'is-changed' : ''}`} data-mycheck-change="1">
                        {d.changed ? `지난 검진 대비: ${d.summary}` : '지난 검진과 같음'}
                      </p>
                    )}
                    {item.last?.checkedAt && (
                      <p className="mycheck-meta">
                        마지막 검진 {fmtDateTime(item.last.checkedAt)} KST · {elapsedSince(item.last.checkedAt, nowMs)}
                        {item.checkCount > 1 ? ` · ${item.checkCount}회 검진` : ''}
                      </p>
                    )}
                  </div>
                  <div className="mycheck-actions">
                    {item.type === 'url' && (
                      <button type="button" className="btn btn-line btn-small" onClick={() => recheck(item)} disabled={busy === item.id || busy === 'ALL'}>
                        {busy === item.id ? '검진 중…' : '다시 검진'}
                      </button>
                    )}
                    <button type="button" className="btn btn-line btn-small" onClick={() => removeMyItem(item.id)} disabled={busy === 'ALL'}>
                      삭제
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// v14 — Live question check: GenRank.com API v2 citations → real HTTP check of
// each citation URL → freshness verdict. The v12 measured snapshot is shown
// only where the live API call or live HTTP check failed / was rate-limited,
// always with its source badge.
// ---------------------------------------------------------------------------

export const LIVE_QUESTION_AUTO_LIMIT = 20;

/** Normalize the citation list from the Worker's question summary. */
export function citationListFromApi(data) {
  if (!data || !Array.isArray(data.citations)) return [];
  const seen = new Set();
  const out = [];
  for (const c of data.citations) {
    if (!c || typeof c.url !== 'string' || !/^https?:\/\//i.test(c.url)) continue;
    if (seen.has(c.url)) continue;
    seen.add(c.url);
    out.push({
      url: c.url,
      domain: c.domain || hostOf(c.url),
      title: c.title || '',
      models: Array.isArray(c.models) ? c.models : [],
      count: Number(c.count) || 1,
    });
  }
  return out;
}

function sourceBadgeText(source) {
  switch (source) {
    case 'live':
      return '실시간 HTTP';
    case 'snapshot':
      return 'v12 스냅샷';
    case 'limited':
      return '요청 제한 · 스냅샷 없음';
    case 'error':
      return '검진 실패 · 스냅샷 없음';
    default:
      return '검진 중';
  }
}

function LiveMark({ tone, children, title }) {
  return (
    <span className={`mark mark-${tone}`} title={title}>
      <span className="dot" aria-hidden="true" />
      {children}
    </span>
  );
}

export function LiveQuestionCheck({ slug, snapshotRecords = {}, snapshotUrls = [], snapshotWeek = '', snapshotCheckedAt = '' }) {
  const api = useGenrankLive('question', slug);
  const [live, setLive] = useState({}); // url -> { source: 'live'|'limited'|'error', result?, code? }
  const [progress, setProgress] = useState({ done: 0, total: 0, running: false });
  const [message, setMessage] = useState('');
  const [waitUntil, setWaitUntil] = useState(0);
  const [nowMs, setNowMs] = useState(0);
  const runToken = useRef(0);
  const startedForRef = useRef('');

  const citations = useMemo(() => (api.phase === 'ok' ? citationListFromApi(api.data) : []), [api]);
  const citationKey = citations.map((c) => c.url).join('|');

  const startChecks = useCallback(async (urls) => {
    if (!urls || urls.length === 0) return;
    const token = ++runToken.current;
    setProgress({ done: 0, total: urls.length, running: true });
    setMessage('');
    let i = 0;
    let stopped = false;
    const worker = async () => {
      while (!stopped && i < urls.length) {
        if (runToken.current !== token) return;
        const u = urls[i];
        i += 1;
        const out = await checkUrlOnce(u);
        if (runToken.current !== token) return;
        if (out.ok) {
          setLive((prev) => ({ ...prev, [u]: { source: 'live', result: out.data } }));
          setProgress((p) => ({ ...p, done: p.done + 1 }));
        } else if (out.code === 'RATE_LIMITED') {
          stopped = true;
          const wait = Math.min(65, Math.max(1, out.retryAfter || 30));
          setLive((prev) => ({ ...prev, [u]: { source: 'limited', code: out.code } }));
          setWaitUntil(Date.now() + wait * 1000);
          setMessage(`검진 요청 제한(분당 20회)에 걸렸습니다. 남은 인용은 v12 스냅샷으로 표시하고 ${wait}초 뒤에 계속 검진할 수 있습니다.`);
          return;
        } else {
          setLive((prev) => ({ ...prev, [u]: { source: 'error', code: out.code || 'FAILED' } }));
          setProgress((p) => ({ ...p, done: p.done + 1 }));
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    if (runToken.current === token) setProgress((p) => ({ ...p, running: false }));
  }, []);

  // Reset + auto-run the live check when a question's API v2 answer arrives.
  useEffect(() => {
    setLive({});
    setProgress({ done: 0, total: 0, running: false });
    setMessage('');
    setWaitUntil(0);
    startedForRef.current = '';
    return () => {
      runToken.current += 1;
    };
  }, [slug]);

  useEffect(() => {
    if (api.phase !== 'ok') return;
    if (api.data?.slug && api.data.slug !== slug) return;
    if (!citations.length) return;
    const key = `${slug}|${citationKey}`;
    if (startedForRef.current === key) return;
    startedForRef.current = key;
    const auto = citations.slice(0, LIVE_QUESTION_AUTO_LIMIT).map((c) => c.url);
    startChecks(auto);
  }, [api.phase, api.data, citations, citationKey, slug, startChecks]);

  // Countdown after a 429.
  useEffect(() => {
    if (!waitUntil) return undefined;
    setNowMs(Date.now());
    const id = setInterval(() => {
      const t = Date.now();
      setNowMs(t);
      if (t >= waitUntil) {
        setWaitUntil(0);
        setMessage('요청 제한이 풀렸습니다. “계속 검진”을 누르면 남은 인용을 이어서 검진합니다.');
      }
    }, 1000);
    return () => clearInterval(id);
  }, [waitUntil]);

  const snapFor = useCallback((url) => snapshotRecords?.[url] || null, [snapshotRecords]);

  const rows = useMemo(() => {
    if (api.phase === 'ok') {
      return citations.map((c) => {
        const lv = live[c.url];
        const snap = snapFor(c.url);
        let record = null;
        let source = 'pending';
        if (lv && lv.source === 'live') {
          record = lv.result;
          source = 'live';
        } else if (snap) {
          record = snap;
          source = 'snapshot';
        } else if (lv && lv.source === 'limited') {
          source = 'limited';
        } else if (lv && lv.source === 'error') {
          source = 'error';
        }
        return { ...c, record, source, liveSource: lv?.source || '', code: lv?.code || '' };
      });
    }
    if (api.phase === 'fallback') {
      return (snapshotUrls || []).map((url) => {
        const snap = snapFor(url);
        return { url, domain: hostOf(url), title: '', models: [], count: 1, record: snap, source: snap ? 'snapshot' : 'pending' };
      });
    }
    return [];
  }, [api.phase, citations, live, snapFor, snapshotUrls]);

  const sortedRows = useMemo(() => {
    const list = [...rows];
    list.sort((a, b) => {
      const ra = a.record ? riskWeight(a.record) : -3;
      const rb = b.record ? riskWeight(b.record) : -3;
      return rb - ra || String(a.url).localeCompare(String(b.url));
    });
    return list;
  }, [rows]);

  const judgedRecords = useMemo(() => rows.map((r) => r.record).filter(Boolean), [rows]);
  const counts = useMemo(() => summarizeRecords(judgedRecords), [judgedRecords]);
  const liveCount = rows.filter((r) => r.source === 'live').length;
  const snapshotCount = rows.filter((r) => r.source === 'snapshot').length;
  const pendingCount = rows.filter((r) => r.source === 'pending').length;
  const remainingUrls = rows.filter((r) => r.source !== 'live' && r.source !== 'pending_skipped').map((r) => r.url);
  const totalToCheck = api.phase === 'ok' ? citations.length : 0;
  const waitSecs = waitUntil ? Math.max(1, Math.ceil((waitUntil - nowMs) / 1000)) : 0;

  const d = api.data || null;

  return (
    <section
      className="live-q"
      id="live-question"
      data-live-question-check="1"
      data-live-phase={api.phase}
      data-live-source={api.phase === 'ok' ? 'api-v2' : api.phase === 'fallback' ? 'snapshot' : 'loading'}
      aria-labelledby="live-q-title"
    >
      <div className="wrap-wide">
        <div className="section-head">
          <div>
            <p className="eyebrow eyebrow-accent">LIVE QUESTION CHECK · GenRank.com API v2 → 실제 HTTP → 유통기한</p>
            <h2 id="live-q-title">이 질문의 인용, API v2에서 바로 받아 지금 검진</h2>
          </div>
          <p className="section-note">
            GenRank.com API v2에서 방금 받은 인용 URL 목록에 각각 실제 HTTP 요청을 보내 생존·발행일을 판정합니다. 실시간 조회나 검진이 실패·제한된 인용만 v12 실측 스냅샷(측정 주{' '}
            {snapshotWeek || '—'})으로 대체하고, 어느 출처인지 행마다 표시합니다.
          </p>
        </div>

        <ol className="live-steps" data-live-steps="1">
          <li data-live-step="api" data-step-state={api.phase}>
            <span className="step-no">①</span>
            <div>
              <p className="step-title">GenRank.com API v2 실시간 조회</p>
              {api.phase === 'loading' && <p className="step-body">API v2에서 이 질문의 최신 응답·인용 URL을 불러오는 중입니다…</p>}
              {api.phase === 'ok' && (
                <p className="step-body">
                  응답 <b>{fmtNum(d.response_count)}</b>개 · 인용 <b>{fmtNum(d.citation_total)}</b>건(고유 URL <b>{fmtNum(d.unique_citations)}</b>) · 측정 주{' '}
                  <span className="mono">{d.week_start || '—'}</span> · 확인 <span className="mono">{fmtDateTime(d.fetchedAt)}</span> KST
                </p>
              )}
              {api.phase === 'fallback' && (
                <p className="step-body">
                  실패 <span className="live-code">{api.code}</span> — v12 실측 스냅샷(실측 <span className="mono">{fmtDateTime(snapshotCheckedAt)}</span> KST, 측정 주{' '}
                  <span className="mono">{snapshotWeek || '—'}</span>)으로 표시합니다.
                </p>
              )}
            </div>
          </li>
          <li data-live-step="http" data-step-state={progress.running ? 'running' : liveCount > 0 ? 'done' : api.phase}>
            <span className="step-no">②</span>
            <div>
              <p className="step-title">각 인용 URL 실제 HTTP 검진</p>
              <p className="step-body" data-live-progress="1">
                {api.phase === 'ok' ? (
                  <>
                    실시간 검진 <b>{fmtNum(liveCount)}</b>/{fmtNum(totalToCheck)}건
                    {progress.running ? ' 진행 중…' : ''}
                    {snapshotCount > 0 ? ` · v12 스냅샷 ${fmtNum(snapshotCount)}건` : ''}
                    {pendingCount > 0 ? ` · 대기 ${fmtNum(pendingCount)}건` : ''}
                  </>
                ) : api.phase === 'fallback' ? (
                  'API v2 조회가 안 돼 실시간 검진은 실행하지 않았습니다. 아래는 v12 스냅샷 검진표입니다.'
                ) : (
                  'API v2 응답을 기다리는 중입니다.'
                )}
              </p>
            </div>
          </li>
          <li data-live-step="judge" data-step-state={judgedRecords.length > 0 ? 'done' : api.phase}>
            <span className="step-no">③</span>
            <div>
              <p className="step-title">유통기한 판정</p>
              <p className="step-body" data-live-judged="1">
                {judgedRecords.length > 0 ? (
                  <>
                    정상 <b>{fmtNum(counts.status.alive)}</b> · 최신 <b>{fmtNum(counts.freshnessOfAlive.fresh)}</b> · 주의 <b>{fmtNum(counts.freshnessOfAlive.caution)}</b> · 오래됨{' '}
                    <b>{fmtNum(counts.freshnessOfAlive.old)}</b> · 날짜 미상 <b>{fmtNum(counts.freshnessOfAlive.unknown)}</b> · 죽은 링크 <b>{fmtNum(counts.status.dead)}</b> · 차단·확인
                    못함{' '}
                    <b>
                      {fmtNum(counts.status.blocked + counts.status.challenge + counts.status.timeout + counts.status.error + counts.status.invalid)}
                    </b>
                  </>
                ) : (
                  '아직 판정한 인용이 없습니다.'
                )}
              </p>
            </div>
          </li>
        </ol>

        {(message || (waitUntil > 0) || (api.phase === 'ok' && !progress.running && remainingUrls.length > 0)) && (
          <div className="liveq-controls" data-live-controls="1">
            {api.phase === 'ok' && !progress.running && remainingUrls.length > 0 && (
              <button
                type="button"
                className="btn btn-solid btn-small"
                data-live-continue="1"
                disabled={progress.running || waitSecs > 0}
                onClick={() => startChecks(remainingUrls)}
              >
                {waitSecs > 0 ? `요청 제한 — ${waitSecs}초 후 계속 검진 (${remainingUrls.length}건)` : `남은 ${remainingUrls.length}건 계속 검진`}
              </button>
            )}
            {message && (
              <span className="liveq-message" role="status" data-live-message="1">
                {message}
              </span>
            )}
          </div>
        )}

        {api.phase === 'loading' ? (
          <p className="liveq-loading" data-live-loading="1">
            GenRank.com API v2에서 이 질문의 인용 URL 목록을 불러오고 있습니다…
          </p>
        ) : sortedRows.length === 0 ? (
          <p className="empty-note">{api.phase === 'ok' ? 'API v2 응답에 인용 URL이 없습니다.' : '이 질문의 v12 스냅샷 인용이 없습니다.'}</p>
        ) : (
          <ul className="liveq-list" data-live-list="1">
            {sortedRows.map((row) => {
              const r = row.record;
              const tone = r ? (r.status === 'alive' ? (r.freshness === 'fresh' ? 'ok' : r.freshness === 'caution' ? 'warn' : r.freshness === 'old' ? 'bad' : 'muted') : r.status === 'dead' || r.status === 'error' ? 'bad' : 'warn') : 'muted';
              const statusTone = r ? { alive: 'ok', dead: 'bad', blocked: 'warn', challenge: 'warn', timeout: 'warn', error: 'bad', invalid: 'muted' }[r.status] || 'muted' : 'muted';
              const freshTone = r ? { fresh: 'ok', caution: 'warn', old: 'bad', unknown: 'muted' }[r.freshness || 'unknown'] || 'muted' : 'muted';
              return (
                <li
                  key={row.url}
                  className={`liveq-item tone-${tone}`}
                  data-live-cite-url={row.url}
                  data-live-cite-source={row.source}
                  data-live-status={r?.status || ''}
                  data-live-freshness={r?.freshness || ''}
                >
                  <div className="liveq-head">
                    <span className={`src-badge src-${row.source}`} data-src-badge={row.source}>
                      {sourceBadgeText(row.source)}
                    </span>
                    {r ? (
                      <>
                        <LiveMark tone={statusTone}>
                          {statusLabel(r.status)}
                          {r.httpCode ? <span className="http-code"> {r.httpCode}</span> : null}
                        </LiveMark>
                        {r.status === 'alive' && <LiveMark tone={freshTone}>{freshnessShort(r.freshness)}</LiveMark>}
                        <span className="cell-sub">
                          {r.effectiveDate ? `${fmtDate(r.effectiveDate)} · ${ageLong(r.ageMonths)} 전 · ${basisLabel(r.dateBasis)}` : '발행일 근거 없음'}
                        </span>
                      </>
                    ) : (
                      <span className="liveq-wait">
                        {row.source === 'limited'
                          ? '검진 요청 제한(분당 20회)으로 실시간 검진 못 함 · 스냅샷에도 없는 새 인용'
                          : row.source === 'error'
                            ? `실시간 검진 실패(${row.code || '오류'})`
                            : '실시간 HTTP 검진 대기'}
                      </span>
                    )}
                  </div>
                  {displayUrl(row.url)}
                  {row.title && <p className="source-title">{displayText(row.title)}</p>}
                  <p className="liveq-meta">
                    {row.models && row.models.length > 0 ? `인용 AI: ${row.models.join(', ')}` : ''}
                    {r ? `${row.models && row.models.length ? ' · ' : ''}${actionFor(r)}` : ''}
                  </p>
                  <p className="liveq-src" data-row-src="1">
                    측정 주 <span className="mono">{d?.week_start || snapshotWeek || '—'}</span> ·{' '}
                    <a href={GENRANK_QUESTION_URL(slug)} target="_blank" rel="noopener noreferrer">
                      GenRank.com 질문 원문 ↗
                    </a>
                  </p>
                </li>
              );
            })}
          </ul>
        )}
        <p className="liveq-foot">
          실시간 HTTP = 방금 GeoScope Worker가 이 URL에 실제 GET 요청을 보내 판정한 값 · v12 스냅샷 = {fmtDateTime(snapshotCheckedAt)} KST 실측값(측정 주 {snapshotWeek || '—'}). 측정값은 GenRank.com
          공식 의견이 아닙니다.
        </p>
      </div>
    </section>
  );
}
