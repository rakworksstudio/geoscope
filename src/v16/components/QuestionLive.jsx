import React, { useCallback, useEffect, useRef, useState } from 'react';
import { SLOW_MS, SNAPSHOT_WEEK, fetchLiveQuestion, checkUrlLive, liveErrorText } from '../lib/live.js';
import { fmtDateTime, freshnessLabel, statusLabel } from '../lib/format.js';
import { GenRankLink, GENRANK, Skeleton, WeekTag } from './Chrome.jsx';

const FIRST_BATCH = 7;
const NEXT_BATCH = 6;

/**
 * LIVE QUESTION CHECK — GenRank.com API v2 answer for this question → real HTTP check of
 * each cited URL → freshness. On any API error the caller's snapshot table stays visible and
 * this panel says so (fallback notice + retry button).
 */
export default function QuestionLive({ slug }) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null, slow: false });
  const [checks, setChecks] = useState({});
  const [checking, setChecking] = useState({ active: false, done: 0, total: 0, slow: false, error: null });
  const seq = useRef(0);

  const runChecks = useCallback(async (citations, start, count) => {
    const slice = citations.slice(start, start + count);
    if (!slice.length) return;
    const s = seq.current;
    setChecking({ active: true, done: 0, total: slice.length, slow: false, error: null });
    const slowTimer = setTimeout(() => setChecking((c) => (c.active ? { ...c, slow: true } : c)), SLOW_MS);
    for (let i = 0; i < slice.length; i += 1) {
      if (seq.current !== s) break;
      const c = slice[i];
      try {
        const res = await checkUrlLive(c.url, { llms: false });
        if (seq.current !== s) break;
        setChecks((prev) => ({ ...prev, [c.url]: res }));
      } catch (err) {
        if (seq.current !== s) break;
        setChecks((prev) => ({ ...prev, [c.url]: { ok: false, error: err?.code || 'ERROR', message: liveErrorText(err) } }));
        if (err?.code === 'RATE_LIMITED') {
          clearTimeout(slowTimer);
          setChecking({ active: false, done: i, total: slice.length, slow: false, error: liveErrorText(err) });
          return;
        }
      }
      setChecking((c) => ({ ...c, done: i + 1 }));
    }
    clearTimeout(slowTimer);
    if (seq.current === s) setChecking({ active: false, done: slice.length, total: slice.length, slow: false, error: null });
  }, []);

  const load = useCallback(() => {
    const s = ++seq.current;
    setState({ status: 'loading', data: null, error: null, slow: false });
    setChecks({});
    setChecking({ active: false, done: 0, total: 0, slow: false, error: null });
    const slowTimer = setTimeout(() => {
      if (seq.current === s) setState((x) => (x.status === 'loading' ? { ...x, slow: true } : x));
    }, SLOW_MS);
    fetchLiveQuestion(slug)
      .then((d) => {
        if (seq.current !== s) return;
        const citations = [...(d.citations || [])].sort((a, b) => b.count - a.count || a.url.localeCompare(b.url));
        setState({ status: 'ready', data: { ...d, citations }, error: null, slow: false });
        runChecks(citations, 0, FIRST_BATCH);
      })
      .catch((err) => {
        if (seq.current !== s) return;
        setState({ status: 'error', data: null, error: err, slow: false });
      })
      .finally(() => clearTimeout(slowTimer));
  }, [slug, runChecks]);

  useEffect(() => {
    load();
    return () => {
      seq.current += 1;
    };
  }, [load]);

  const d = state.data;
  const citations = d?.citations || [];
  const checkedN = Object.keys(checks).length;
  const remaining = citations.length - Math.min(citations.length, checkedN);
  const tally = { fresh: 0, caution: 0, old: 0, unknown: 0, dead: 0, down: 0 };
  for (const c of citations) {
    const r = checks[c.url];
    if (!r) continue;
    if (r.ok === false) tally.down += 1;
    else if (r.status === 'alive') tally[r.freshness in tally ? r.freshness : 'unknown'] += 1;
    else if (r.status === 'dead') tally.dead += 1;
    else tally.down += 1;
  }

  return (
    <section className="qlive" data-question-live={state.status} aria-labelledby="qlive-title">
      <div className="qlive-head">
        <h2 id="qlive-title" className="minihead">
          실시간 질문 검진 — GenRank.com API v2 → 실제 HTTP
        </h2>
        <button type="button" className="btn btn-ghost btn-sm" onClick={load} disabled={state.status === 'loading' || checking.active} data-qlive-reload="1">
          다시 불러오기
        </button>
      </div>

      {state.status === 'loading' ? <Skeleton lines={3} label={state.slow ? 'GenRank.com API v2 응답이 평소보다 느립니다 — 계속 기다리는 중' : 'GenRank.com API v2에서 이번 주 인용 목록을 불러오는 중'} /> : null}

      {state.status === 'error' ? (
        <div className="state-box state-error" role="alert" data-qlive-error="1">
          <p className="mono state-code">GenRank.com API v2 연결 실패 · {state.error?.code || 'ERROR'}</p>
          <p className="state-line">{liveErrorText(state.error)} — 실시간 검진 없이 아래 실측 스냅샷(측정 주 {SNAPSHOT_WEEK}) 표로 표시 중입니다.</p>
          <button type="button" className="btn btn-solid" onClick={load} data-qlive-retry="1">
            다시 시도
          </button>
        </div>
      ) : null}

      {state.status === 'ready' && d ? (
        <>
          <p className="qlive-meta mono" data-qlive-meta="1">
            API v2 응답 {d.response_count ?? '—'} · 인용 {d.citation_total} · 고유 URL {d.unique_citations} · AI {d.model_count}곳 · 방법론 v{d.methodology_version || '—'} · <WeekTag week={d.week_start || SNAPSHOT_WEEK} /> · 확인 {fmtDateTime(d.fetchedAt)} KST · <GenRankLink href={GENRANK.question(slug)} />
          </p>
          {d.citations_truncated ? <p className="field-hint mono">API 응답 인용이 많아 상위 {citations.length}개만 표시합니다.</p> : null}
          <p className="qlive-tally mono" data-qlive-tally="1">
            실시간 HTTP 검진 {checkedN}/{Math.min(citations.length, checkedN + (checking.active ? 0 : remaining)) || citations.length} · 최신 {tally.fresh} · 주의 {tally.caution} · 오래됨 {tally.old} · 날짜 미상 {tally.unknown} · 죽은 링크 {tally.dead} · 차단·확인 못함 {tally.down}
            {checking.active ? ` · 검진 중 ${checking.done}/${checking.total}${checking.slow ? ' (평소보다 느립니다)' : ''}` : ''}
          </p>
          <div className="table-scroll">
            <table className="ledger" data-qlive-table="1">
              <thead>
                <tr>
                  <th scope="col">인용 URL · 제목</th>
                  <th scope="col">AI</th>
                  <th scope="col">HTTP</th>
                  <th scope="col">유통기한</th>
                  <th scope="col">발행·수정일</th>
                  <th scope="col">나이</th>
                  <th scope="col">출처</th>
                </tr>
              </thead>
              <tbody>
                {citations.map((c) => {
                  const r = checks[c.url];
                  return (
                    <tr key={c.url} data-qlive-row={c.url}>
                      <td>
                        <span className="cell-title">{c.title ? c.title.slice(0, 58) : c.domain}</span>
                        <span className="mono cell-sub">{c.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 70)}</span>
                      </td>
                      <td className="cell-models">{(c.models || []).join(', ')}</td>
                      <td className="mono">{!r ? (checking.active ? '…' : '—') : r.ok === false ? '—' : r.httpCode ?? '—'}</td>
                      <td>
                        {!r ? (
                          <span className="fresh">{checking.active ? '검진 중' : '대기'}</span>
                        ) : r.ok === false ? (
                          <span className="fresh fresh-down">{r.error === 'RATE_LIMITED' ? '요청 제한' : '오류'}</span>
                        ) : (
                          <span className={`fresh fresh-${r.status === 'alive' ? r.freshness : 'down'}`}>{r.status === 'alive' ? freshnessLabel(r.freshness) : statusLabel(r.status)}</span>
                        )}
                      </td>
                      <td className="mono">{r && r.ok !== false ? (r.effectiveDate ? String(r.effectiveDate).slice(0, 10) : '—') : ''}</td>
                      <td className="mono">{r && r.ok !== false ? (typeof r.ageDays === 'number' ? `${r.ageDays.toLocaleString('ko-KR')}일` : '—') : ''}</td>
                      <td className="mono cell-src">{r && r.ok !== false ? '실시간 HTTP' : r && r.ok === false ? '실패' : '대기'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {checking.error ? (
            <div className="state-box state-error" role="status" data-qlive-check-error="1">
              <p className="state-line">{checking.error} 남은 인용은 잠시 뒤 ‘계속 검진’으로 이어서 확인하세요.</p>
            </div>
          ) : null}
          {!checking.active && remaining > 0 ? (
            <button type="button" className="btn btn-solid" onClick={() => runChecks(citations, checkedN, NEXT_BATCH)} data-qlive-more="1">
              남은 {remaining}건 계속 검진
            </button>
          ) : null}
          {!checking.active && citations.length > 0 && remaining === 0 && !checking.error ? (
            <p className="field-hint mono" data-qlive-done="1">
              모든 인용 {citations.length}건을 실제 HTTP로 검진했습니다. (결과는 GeoScope Worker 24시간 캐시)
            </p>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
