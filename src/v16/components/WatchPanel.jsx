import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { SLOW_MS, SNAPSHOT_WEEK, fetchLiveQuestion, checkUrlLive, liveErrorText } from '../lib/live.js';
import {
  WATCH_KEY,
  emptyWatchState,
  parseWatchStorage,
  addQuestion,
  addBrand,
  removeItem,
  mergeWatchParam,
  watchParam,
  pushSnapshot,
  buildQuestionSnapshot,
  buildBrandSnapshot,
  diffAny,
  diffCount,
  buildMondayReport,
  buildRevisitChecklist,
  totalChangesOf,
} from '../lib/watch.js';
import { fmtDateTime } from '../lib/format.js';
import { CopyButton, Skeleton, GenRankLink, GENRANK } from './Chrome.jsx';

const CHECKS_PER_QUESTION = 4;
const FRESH_KO = { fresh: '최신', caution: '주의', old: '오래됨', unknown: '날짜 미상' };

function loadState() {
  try {
    // v17 F-2: every item and snapshot bucket is validated (sanitizeWatchState) — corrupt
    // values ({items:[null]}, snapshots:null, …) recover to a safe empty/normalized state.
    return parseWatchStorage(localStorage.getItem(WATCH_KEY));
  } catch {
    return emptyWatchState();
  }
}
function saveState(state) {
  try {
    localStorage.setItem(WATCH_KEY, JSON.stringify(state));
  } catch {
    /* storage may be full or blocked — the UI keeps working in memory */
  }
}

function describeChanges(item, diff) {
  if (!diff || diff.first) return [];
  const out = [];
  if (item.kind === 'brand') {
    for (const ev of diff.events || []) out.push({ kind: ev.kind, text: ev.text });
    return out;
  }
  for (const x of diff.dropped) out.push({ kind: 'dropped', text: `404 전락 · ${x.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 64)} (HTTP ${x.from.httpCode} → ${x.to.httpCode})` });
  for (const x of diff.aged) out.push({ kind: 'aged', text: `노후화 · ${x.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 64)} (${FRESH_KO[x.from.freshness]} → ${FRESH_KO[x.to.freshness]})` });
  for (const x of diff.added) out.push({ kind: 'added', text: `신규 인용 · ${x.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 64)}${x.models?.length ? ` (${x.models.slice(0, 2).join(', ')})` : ''}` });
  for (const x of diff.removed) out.push({ kind: 'removed', text: `사라진 인용 · ${x.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 64)}` });
  for (const x of diff.restored || []) out.push({ kind: 'restored', text: `복구 · ${x.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 64)}` });
  for (const x of diff.improved || []) out.push({ kind: 'improved', text: `개선 · ${x.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 64)} (${FRESH_KO[x.from.freshness]} → ${FRESH_KO[x.to.freshness]})` });
  return out;
}

export default function WatchPanel({ questions = [] }) {
  const [state, setState] = useState(() => emptyWatchState());
  const [hydrated, setHydrated] = useState(false);
  const [results, setResults] = useState({});
  const [running, setRunning] = useState({ active: false, slow: false, done: 0, total: 0, label: '', error: null });
  const [report, setReport] = useState(null);
  const [addQ, setAddQ] = useState('');
  const [addDomain, setAddDomain] = useState('');
  const [addMsg, setAddMsg] = useState('');
  const stateRef = useRef(state);
  const runSeq = useRef(0);

  const labelOf = useCallback(
    (kind, ref) => {
      if (kind === 'question') {
        const q = questions.find((x) => x.slug === ref);
        return q ? q.questionText : ref;
      }
      return ref;
    },
    [questions],
  );

  useEffect(() => {
    let next = loadState();
    let dirty = false;
    try {
      const raw = window.localStorage.getItem(WATCH_KEY);
      if (raw) dirty = true; // write the sanitized shape back (repairs corrupted storage)
      const w = new URLSearchParams(window.location.search).get('watch');
      if (w) {
        next = mergeWatchParam(next, w, {});
        dirty = true; // v17: a received ?watch= permalink is persisted, not just shown once
      }
      // refresh labels from the current question index
      next = { ...next, items: next.items.map((it) => (it.kind === 'question' ? { ...it, label: labelOf('question', it.ref) || it.label } : it)) };
    } catch {
      /* ignore */
    }
    stateRef.current = next;
    setState(next);
    setHydrated(true);
    if (dirty) saveState(next);
  }, [labelOf]);

  const commit = useCallback((next, persist = true) => {
    stateRef.current = next;
    setState(next);
    if (persist) saveState(next);
  }, []);

  const onAddQuestion = () => {
    if (!addQ) return;
    const q = questions.find((x) => x.slug === addQ);
    const next = addQuestion(stateRef.current, { slug: addQ, text: q?.questionText || addQ });
    commit(next);
    setAddQ('');
    setAddMsg(`“${q?.questionText || addQ}” 추가됨`);
  };

  const onAddBrand = () => {
    const d = addDomain.trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^www\./, '');
    if (!/^[a-z0-9.-]{3,80}\.[a-z]{2,}$/.test(d)) {
      setAddMsg('도메인 형식으로 입력하세요. 예: mybrand.com');
      return;
    }
    commit(addBrand(stateRef.current, { domain: d }));
    setAddDomain('');
    setAddMsg(`${d} 추가됨`);
  };

  const onRemove = (id) => {
    const next = removeItem(stateRef.current, id);
    commit(next);
    setResults((r) => {
      const c = { ...r };
      delete c[id];
      return c;
    });
  };

  const addPreset = () => {
    let next = stateRef.current;
    for (const slug of ['ecommerce-best-general-2', 'food-beer-best-wheat-beer']) {
      const q = questions.find((x) => x.slug === slug);
      next = addQuestion(next, { slug, text: q?.questionText || slug });
    }
    next = addBrand(next, { domain: 'blog.naver.com' });
    commit(next);
    setAddMsg('예시 워치리스트 3개(질문 2 · 브랜드 1)를 넣었습니다. ‘이번 주 스냅샷 찍기’를 누르세요.');
  };

  const snapshotAll = async () => {
    const snapshotState = stateRef.current;
    const items = snapshotState.items;
    if (!items.length || running.active) return;
    const seq = ++runSeq.current;
    setReport(null);
    setRunning({ active: true, slow: false, done: 0, total: items.length, label: items[0].label, error: null });
    const slowTimer = setTimeout(() => {
      if (runSeq.current === seq) setRunning((r) => (r.active ? { ...r, slow: true } : r));
    }, SLOW_MS * 1.5);
    let working = snapshotState;
    const resMap = {};
    let weekStart = null;
    let fatal = null;
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (seq !== runSeq.current) break;
      setRunning((r) => ({ ...r, done: i, label: item.label }));
      const hist = working.snapshots[item.id] || [];
      const prev = hist.length ? hist[hist.length - 1] : null;
      try {
        let next;
        if (item.kind === 'question') {
          const live = await fetchLiveQuestion(item.ref);
          weekStart = live.week_start || weekStart;
          const citations = [...(live.citations || [])].sort((a, b) => b.count - a.count || a.url.localeCompare(b.url)).slice(0, CHECKS_PER_QUESTION);
          const checks = {};
          for (const c of citations) {
            if (seq !== runSeq.current) break;
            try {
              checks[c.url] = await checkUrlLive(c.url, { llms: false });
            } catch (e) {
              if (e?.code === 'RATE_LIMITED') throw e;
              checks[c.url] = null;
            }
          }
          next = buildQuestionSnapshot({ slug: item.ref, question: live.question, weekStart: live.week_start, citations, checks, takenAt: new Date().toISOString() });
        } else {
          const check = await checkUrlLive(`https://${item.ref}/`, { llms: true });
          next = buildBrandSnapshot({ domain: item.ref, check, takenAt: new Date().toISOString() });
        }
        const diff = diffAny(prev, next);
        resMap[item.id] = { prev, next, diff, error: null };
        working = pushSnapshot(working, item.id, next);
        commit(working, false);
        setResults({ ...resMap });
      } catch (err) {
        resMap[item.id] = { prev, next: null, diff: null, error: { code: err?.code || 'ERROR', message: liveErrorText(err) } };
        setResults({ ...resMap });
        if (err?.code === 'RATE_LIMITED') {
          fatal = err;
          break;
        }
      }
    }
    clearTimeout(slowTimer);
    commit(working, true);
    if (seq !== runSeq.current) return;
    setRunning({ active: false, slow: false, done: items.length, total: items.length, label: '', error: fatal ? liveErrorText(fatal) : null });
    const rep = buildMondayReport({ state: working, results: resMap, nowMs: Date.now(), weekStart: weekStart || SNAPSHOT_WEEK });
    const checklist = buildRevisitChecklist(resMap, working);
    setReport({ ...rep, checklist });
  };

  const shareUrl = useMemo(() => {
    const p = watchParam(state);
    const base = typeof window !== 'undefined' ? window.location.origin : 'https://geoscope-21z.pages.dev';
    return `${base}/${p ? `?watch=${p}` : ''}#watch`;
  }, [state]);

  const changes = totalChangesOf(results, state);
  const anyFirst = state.items.some((it) => results[it.id]?.diff?.first);

  return (
    <section id="watch" className="watch" data-watch="1" aria-labelledby="watch-title">
      <div className="wrap">
        <div className="sec-head">
          <p className="sec-kicker mono">
            <span className="sec-no">03</span> 워치리스트 &amp; 주간 Diff · REVISIT LOOP
          </p>
          <h2 id="watch-title" className="sec-title">
            이번 주 스냅샷을 찍으면, 지난주와 달라진 인용만 남습니다
          </h2>
          <p className="sec-dek">
            관심 질문과 브랜드를 저장해 두고 매주 한 번 스냅샷을 찍습니다. GenRank.com API v2의 이번 주 인용과 실제 HTTP 검진을 지난 스냅샷과 비교해 <strong>신규 인용 · 사라진 인용 · 404 전락 · 노후화 진행</strong>을 뽑고, 월요일 보고에 그대로 붙일 요약과 재방문 체크리스트를 만듭니다. 저장은 이 브라우저(localStorage)에만 됩니다.
          </p>
        </div>

        <div className="watch-controls">
          <div className="field">
            <label htmlFor="watch-add-q" className="field-label mono">
              질문 추가
            </label>
            <div className="inline-form">
              <select id="watch-add-q" className="input" value={addQ} onChange={(e) => setAddQ(e.target.value)} data-watch-addq="1">
                <option value="">질문 고르기…</option>
                {questions.map((q) => (
                  <option key={q.slug} value={q.slug}>
                    {q.questionText} — {q.categoryName}
                  </option>
                ))}
              </select>
              <button type="button" className="btn btn-solid" onClick={onAddQuestion} data-watch-addq-btn="1">
                추가
              </button>
            </div>
          </div>
          <div className="field">
            <label htmlFor="watch-add-b" className="field-label mono">
              브랜드(도메인) 추가
            </label>
            <div className="inline-form">
              <input id="watch-add-b" className="input" type="text" placeholder="mybrand.com" value={addDomain} onChange={(e) => setAddDomain(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && onAddBrand()} data-watch-addb="1" />
              <button type="button" className="btn btn-solid" onClick={onAddBrand} data-watch-addb-btn="1">
                추가
              </button>
            </div>
          </div>
          <div className="watch-actions">
            <button type="button" className="btn btn-red btn-lg" onClick={snapshotAll} disabled={!state.items.length || running.active} data-watch-snapshot="1">
              {running.active ? `스냅샷 ${running.done + 1}/${running.total}…` : '이번 주 스냅샷 찍기'}
            </button>
            <CopyButton text={shareUrl} label="워치리스트 링크 복사" copiedLabel="링크 복사됨" className="btn btn-ghost" testid="watch-share" />
            <button type="button" className="btn btn-ghost" onClick={addPreset} data-watch-preset="1">
              예시 워치리스트 넣기
            </button>
          </div>
          {addMsg ? (
            <p className="form-msg mono" role="status" data-watch-msg="1">
              {addMsg}
            </p>
          ) : null}
        </div>

        {running.active ? (
          <div className="state-box watch-progress" role="status" aria-live="polite" data-watch-progress="1">
            <Skeleton lines={2} label={running.slow ? `스냅샷 ${running.done + 1}/${running.total} — 실제 HTTP 검진이 평소보다 느립니다 (${running.label})` : `스냅샷 ${running.done + 1}/${running.total} — ${running.label}`} />
          </div>
        ) : null}
        {running.error ? (
          <div className="state-box state-error" role="alert" data-watch-error="1">
            <p className="mono state-code">스냅샷 중단 · 요청 제한</p>
            <p className="state-line">{running.error} 처리된 항목까지는 저장했습니다.</p>
            <button type="button" className="btn btn-solid" onClick={snapshotAll} data-watch-retry="1">
              남은 항목 다시 시도
            </button>
          </div>
        ) : null}

        {hydrated && state.items.length === 0 ? (
          <div className="state-box state-empty" data-watch-empty="1">
            <p className="mono state-code">워치리스트 0개</p>
            <p className="state-line">위에서 질문·브랜드를 추가하거나, 예시 워치리스트로 바로 시작하세요. 교체 랩의 질문을 저장해도 됩니다.</p>
            <div className="state-actions">
              <button type="button" className="btn btn-solid" onClick={addPreset} data-watch-empty-preset="1">
                예시 워치리스트 넣기
              </button>
              <a href="#swap" className="btn btn-ghost">
                교체 랩으로
              </a>
            </div>
          </div>
        ) : null}

        {state.items.length > 0 ? (
          <ol className="watch-list" data-watch-list="1">
            {state.items.map((it) => {
              const hist = state.snapshots[it.id] || [];
              const last = hist[hist.length - 1] || null;
              const r = results[it.id];
              const diff = r?.diff;
              const ch = describeChanges(it, diff);
              const c = diffCount(diff);
              return (
                <li key={it.id} className="watch-item" data-watch-item={it.id}>
                  <div className="watch-item-head">
                    <span className="watch-kind mono">{it.kind === 'question' ? '질문' : '브랜드'}</span>
                    {it.kind === 'question' ? (
                      <Link href={`/q/${it.ref}/`} className="watch-label">
                        {it.label}
                      </Link>
                    ) : (
                      <span className="watch-label">{it.label}</span>
                    )}
                    <span className="watch-remove">
                      <button type="button" className="textbtn" onClick={() => onRemove(it.id)} data-watch-remove={it.id}>
                        삭제
                      </button>
                    </span>
                  </div>
                  <div className="watch-item-meta mono">
                    {last ? (
                      <>
                        <span>마지막 스냅샷 {fmtDateTime(last.takenAt)}</span>
                        {last.kind === 'question' ? (
                          <span>
                            인용 {Object.keys(last.citations || {}).length}건 검진 · 측정 주 {last.week || SNAPSHOT_WEEK}
                          </span>
                        ) : (
                          <span>
                            HTTP {last.brand?.httpCode ?? '—'} · {FRESH_KO[last.brand?.freshness] || '날짜 미상'} · llms.txt {last.brand?.llmsTxt ? '있음' : '없음'}
                          </span>
                        )}
                      </>
                    ) : (
                      <span>아직 스냅샷 없음 — 첫 스냅샷을 찍어 기준점을 만드세요</span>
                    )}
                    {it.kind === 'question' ? (
                      <GenRankLink href={GENRANK.question(it.ref)} className="src-link" data-watch-genrank={it.ref}>
                        GenRank.com 질문 원문 ↗
                      </GenRankLink>
                    ) : null}
                    {r && !r.error && diff && !diff.first ? (
                      <span className={`watch-diff-badge${c ? ' has-change' : ''}`} data-diff-count={c}>
                        {c ? `변화 ${c}건` : '변화 없음'}
                      </span>
                    ) : null}
                    {r?.error ? <span className="watch-diff-badge has-error">오류 · {r.error.code}</span> : null}
                  </div>
                  {ch.length ? (
                    <ul className="watch-diff-list" data-watch-diff={it.id}>
                      {ch.map((x, i) => (
                        <li key={i} className={`wd wd-${x.kind}`}>
                          {x.text}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </li>
              );
            })}
          </ol>
        ) : null}

        {report ? (
          <div className="report" data-watch-report="1">
            <div className="report-head">
              <div>
                <h3 className="minihead">월요일 보고용 요약 — Slack / Notion에 그대로 붙여넣기</h3>
                <p className="report-sub mono">변화 {changes}건 · 항목 {state.items.length}개 · 체크리스트 {report.checklist.length}개</p>
              </div>
              <CopyButton text={report.text} label="요약 복사 (Slack/Notion)" copiedLabel="요약 복사됨" className="btn btn-red" testid="watch-report-copy" />
            </div>
            <pre className="code report-code" data-report-text="1">
              {report.text}
            </pre>
            <div className="report-check">
              <h4 className="minihead">이번 주 재방문 체크리스트</h4>
              <ul data-checklist="1">
                {report.checklist.map((c, i) => (
                  <li key={i}>{c}</li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}

        {state.items.length > 0 && !report ? (
          <p className="watch-hint mono">
            {results && Object.keys(results).length ? `오늘 비교 결과: 변화 ${changes}건${anyFirst ? ' (첫 스냅샷 포함)' : ''} — ‘이번 주 스냅샷 찍기’로 스냅샷과 보고 요약을 갱신하세요.` : '‘이번 주 스냅샷 찍기’를 누르면 질문별 상위 인용 6건을 실제 HTTP로 검진하고, 지난 스냅샷과 비교해 보고 요약을 만듭니다.'}
          </p>
        ) : null}

        <p className="watch-src mono">
          질문별 상위 인용 최대 {CHECKS_PER_QUESTION}건 실제 HTTP 검진 · GenRank.com API v2 실시간 응답 · 측정 주 <GenRankLink href={GENRANK.site} />
        </p>
      </div>
    </section>
  );
}
