import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { loadQuestionPage, loadSearchIndex } from '../lib/api.js';
import { SLOW_MS, SNAPSHOT_WEEK, fetchLiveQuestion, checkUrlLive, liveErrorText } from '../lib/live.js';
import { buildPatchKit, brandFromUrl, normalizeMyUrl, humanBytes } from '../lib/swap.js';
import { buildReceipt } from '../lib/receipt.js';
import { downloadReceiptPng } from '../lib/receiptCanvas.js';
import { CopyButton, downloadText, GenRankLink, Skeleton, WeekTag, GENRANK } from './Chrome.jsx';
import ReceiptCard from './ReceiptCard.jsx';
import HeadInspector from './HeadInspector.jsx';

export const PRESETS = [
  { slug: 'ecommerce-best-general-2', label: '중고거래 앱' },
  { slug: 'food-beer-best-wheat-beer', label: '밀맥주' },
  { slug: 'fitness-gyms-best-female-only', label: '여성 전용 헬스장' },
];

function normalizeLive(d) {
  return {
    question: d.question || '',
    weekStart: d.week_start || null,
    fetchedAt: d.fetchedAt || null,
    responseCount: d.response_count ?? null,
    modelCount: d.model_count ?? null,
    citationTotal: d.citation_total ?? 0,
    unique: d.unique_citations ?? (d.citations || []).length,
    citations: (d.citations || []).map((c) => ({ url: c.url, domain: c.domain || '', title: c.title || '', models: c.models || [], count: c.count || 1 })),
  };
}

/** Fallback: rebuild the same citation shape from the committed snapshot (측정 주 2026-12-20). */
async function snapshotFallback(slug) {
  const { detail, question } = await loadQuestionPage(slug);
  const names = new Map((question.models || []).map((m) => [m.model_id, m.name || m.model_id]));
  const map = new Map();
  for (const r of question.responses || []) {
    const name = names.get(r.model_id) || r.model_id;
    for (const c of r.citations || []) {
      if (!c || typeof c.url !== 'string') continue;
      let e = map.get(c.url);
      if (!e) {
        e = { url: c.url, domain: c.domain || '', title: c.title || '', models: [], count: 0 };
        map.set(c.url, e);
      }
      e.count += 1;
      if (name && !e.models.includes(name)) e.models.push(name);
    }
  }
  return {
    question: question.text || '',
    weekStart: detail.week_start || SNAPSHOT_WEEK,
    fetchedAt: detail.checkedAt || null,
    responseCount: (question.responses || []).length,
    modelCount: (question.models || []).length,
    citationTotal: Object.values(question.responses || {}).reduce((n, r) => n + (r.citations || []).length, 0),
    unique: map.size,
    citations: [...map.values()].sort((a, b) => b.count - a.count || a.url.localeCompare(b.url)),
  };
}

function domainsOf(citations) {
  const m = new Map();
  for (const c of citations || []) {
    let d = m.get(c.domain);
    if (!d) {
      d = { domain: c.domain, count: 0, models: new Set(), topUrl: c.url, topCount: 0, urls: [] };
      m.set(c.domain, d);
    }
    d.count += c.count;
    for (const x of c.models || []) d.models.add(x);
    d.urls.push(c.url);
    if (c.count > d.topCount) {
      d.topCount = c.count;
      d.topUrl = c.url;
    }
  }
  return [...m.values()]
    .map((d) => ({ domain: d.domain, count: d.count, models: [...d.models], topUrl: d.topUrl, urls: d.urls }))
    .sort((a, b) => b.count - a.count || a.domain.localeCompare(b.domain));
}

const PATCH_TABS = [
  { id: 'llms', label: '1 · llms.txt 항목', lang: 'text' },
  { id: 'jsonld', label: '2 · JSON-LD', lang: 'html' },
  { id: 'meta', label: '3 · <meta> 태그', lang: 'html' },
  { id: 'lead', label: '4 · 수정 리드 문단', lang: 'text' },
];

const EMPTY_RUN = {
  status: 'idle',
  slow: false,
  error: null,
  kit: null,
  compUrl: '',
  myUrl: '',
  checkedAt: null,
  question: null,
  weekStart: null,
  mine: null,
  comp: null,
};

function SignalCell({ cell, label }) {
  return (
    <td data-label={label}>
      <strong>{cell.main}</strong>
      {cell.sub ? <span className="mono cell-sub">{cell.sub}</span> : null}
      {cell.chips && cell.chips.length ? (
        <span className="cell-chips" data-chips={label}>
          {cell.chips.map((c, i) => (
            <span key={i} className={`sigchip mono${/판정 보류|날짜 미상/.test(c) ? ' sigchip-pending' : ''}`}>
              {c}
            </span>
          ))}
        </span>
      ) : null}
    </td>
  );
}

export default function SwapLab({ questions = [], defaultSlug = 'ecommerce-best-general-2', defaultMyUrl = '' }) {
  const slugs = useMemo(() => new Set(questions.map((q) => q.slug)), [questions]);
  const initialSlug = slugs.has(defaultSlug) ? defaultSlug : questions[0]?.slug || defaultSlug;
  const [slug, setSlug] = useState(initialSlug);
  const [qState, setQState] = useState({ status: 'loading', data: null, source: null, error: null, slow: false });
  const [compDomain, setCompDomain] = useState('');
  const [myUrl, setMyUrl] = useState('');
  const [run, setRun] = useState(EMPTY_RUN);
  const [patchTab, setPatchTab] = useState('llms');
  const [gap, setGap] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);
  const [receiptDl, setReceiptDl] = useState({ status: 'idle', error: null });
  const reqSeq = useRef(0);
  const runSeq = useRef(0);
  const previewMountRef = useRef(null);

  // v17 F-1 — `?q=<slug>#swap` is read only after hydration (so SSR matches), which means
  // defaultSlug changes AFTER this component mounted. Synchronize it instead of ignoring it.
  // The effect does not depend on `slug`, so a manual select/preset choice is never reverted.
  useEffect(() => {
    if (!defaultSlug || !slugs.has(defaultSlug)) return;
    setSlug((cur) => (cur === defaultSlug ? cur : defaultSlug));
  }, [defaultSlug, slugs]);

  // v17 F-3b — `?url=<my page>` prefill: fills the input only. It is NEVER auto-executed;
  // normalizeMyUrl + the Worker's SSRF validator run only when the user presses run.
  useEffect(() => {
    if (defaultMyUrl) setMyUrl(defaultMyUrl);
  }, [defaultMyUrl]);

  // v17 — receipt gap row for the current question (from the audit search-index; null if unavailable).
  useEffect(() => {
    let alive = true;
    setGap(null);
    loadSearchIndex()
      .then((idx) => {
        if (!alive) return;
        const hit = (idx.questions || []).find((x) => x.slug === slug);
        setGap(hit && typeof hit.gap === 'number' ? hit : null);
      })
      .catch(() => {
        if (alive) setGap(null);
      });
    return () => {
      alive = false;
    };
  }, [slug]);

  const loadQuestion = useCallback((nextSlug) => {
    const seq = ++reqSeq.current;
    setQState({ status: 'loading', data: null, source: null, error: null, slow: false });
    setCompDomain('');
    setRun(EMPTY_RUN);
    setReceiptPreview(null);
    setReceiptDl({ status: 'idle', error: null });
    const slowTimer = setTimeout(() => {
      if (reqSeq.current === seq) setQState((s) => (s.status === 'loading' ? { ...s, slow: true } : s));
    }, SLOW_MS);
    fetchLiveQuestion(nextSlug)
      .then((d) => {
        if (reqSeq.current !== seq) return;
        const data = normalizeLive(d);
        setQState({ status: 'ready', data, source: 'live', error: null, slow: false });
        const domains = domainsOf(data.citations);
        setCompDomain(domains[0]?.domain || '');
      })
      .catch(async (err) => {
        if (reqSeq.current !== seq) return;
        try {
          const data = await snapshotFallback(nextSlug);
          if (reqSeq.current !== seq) return;
          setQState({ status: 'ready', data, source: 'snapshot', error: err, slow: false });
          const domains = domainsOf(data.citations);
          setCompDomain(domains[0]?.domain || '');
        } catch (err2) {
          if (reqSeq.current !== seq) return;
          setQState({ status: 'error', data: null, source: null, error: err, slow: false });
        }
      })
      .finally(() => clearTimeout(slowTimer));
  }, []);

  // Every question selection (select, preset chip, ?q= preselect) fetches its own live answer.
  useEffect(() => {
    loadQuestion(slug);
    return () => {
      reqSeq.current += 1;
      runSeq.current += 1;
    };
  }, [slug, loadQuestion]);

  const domains = useMemo(() => domainsOf(qState.data?.citations || []), [qState.data]);
  const compInfo = domains.find((d) => d.domain === compDomain) || domains[0] || null;

  const executeRun = useCallback(
    async (override) => {
      const data = qState.data;
      if (!data) return;
      const comp = override?.compDomain
        ? domains.find((d) => d.domain === override.compDomain) || domainsOf(data.citations)[0]
        : compInfo;
      if (!comp) return;
      const rawMy = override?.myUrl !== undefined ? override.myUrl : myUrl;
      const my = normalizeMyUrl(rawMy);
      if (!my) {
        setRun({ ...EMPTY_RUN, status: 'error', error: { code: 'MY_URL', message: '내 페이지 URL을 입력하세요. 예: https://mybrand.com/guide' }, compUrl: comp.topUrl, question: data.question, weekStart: data.weekStart });
        return;
      }
      const seq = ++runSeq.current;
      setRun({ ...EMPTY_RUN, status: 'running', compUrl: comp.topUrl, myUrl: my, question: data.question, weekStart: data.weekStart });
      setReceiptPreview(null);
      setReceiptDl({ status: 'idle', error: null });
      const slowTimer = setTimeout(() => {
        if (runSeq.current === seq) setRun((s) => (s.status === 'running' ? { ...s, slow: true } : s));
      }, SLOW_MS);
      try {
        const [compRes, myRes] = await Promise.all([checkUrlLive(comp.topUrl, { llms: true }), checkUrlLive(my, { llms: true })]);
        if (runSeq.current !== seq) return;
        const nowMs = Date.now();
        const kit = buildPatchKit({
          question: data.question,
          questionSlug: slug,
          myUrl: my,
          brandName: brandFromUrl(my),
          mine: myRes,
          comp: compRes,
          competitorUrl: comp.topUrl,
          nowMs,
          weekStart: data.weekStart,
        });
        setRun({ ...EMPTY_RUN, status: 'done', kit, compUrl: comp.topUrl, myUrl: my, checkedAt: checkStamp(myRes, compRes), question: data.question, weekStart: data.weekStart, mine: myRes, comp: compRes });
      } catch (err) {
        if (runSeq.current !== seq) return;
        setRun({ ...EMPTY_RUN, status: 'error', error: { code: err?.code || 'ERROR', message: liveErrorText(err) }, compUrl: comp.topUrl, myUrl: my, question: data.question, weekStart: data.weekStart });
      } finally {
        clearTimeout(slowTimer);
      }
    },
    [qState.data, domains, compInfo, myUrl, slug],
  );

  const fillExample = () => {
    if (!domains.length) return;
    const comp = domains[0];
    const mine = domains[1] || domains[0];
    setCompDomain(comp.domain);
    setMyUrl(mine.topUrl);
  };

  const runExample = async () => {
    if (!domains.length) return;
    const comp = domains[0];
    const mine = domains[1] || domains[0];
    setCompDomain(comp.domain);
    setMyUrl(mine.topUrl);
    await executeRun({ compDomain: comp.domain, myUrl: mine.topUrl });
  };

  const kit = run.kit;

  // v17 — Citation Expiry Receipt, built ONLY from this run's real Worker results (+ audit gap row).
  const receipt = useMemo(() => {
    if (run.status !== 'done' || !kit || !run.mine || !run.comp) return null;
    try {
      return buildReceipt({
        question: kit.json.question,
        questionSlug: slug,
        weekStart: run.weekStart,
        kit,
        mine: run.mine,
        comp: run.comp,
        competitorUrl: run.compUrl,
        myUrl: run.myUrl,
        checkedAt: run.checkedAt,
        gap,
      });
    } catch {
      return null;
    }
  }, [run, kit, slug, gap]);

  // Mount the rendered PNG preview canvas (created client-side) into the DOM.
  useEffect(() => {
    const mount = previewMountRef.current;
    if (!mount) return undefined;
    const cv = receiptPreview?.canvas;
    if (cv && cv.parentNode !== mount) mount.appendChild(cv);
    return () => {
      if (cv && cv.parentNode === mount) mount.removeChild(cv);
    };
  }, [receiptPreview]);

  const onDownloadReceipt = useCallback(async () => {
    if (!receipt) return;
    setReceiptDl({ status: 'working', error: null });
    try {
      const { canvas, blob, filename } = await downloadReceiptPng(receipt, `geoscope-receipt-${slug}.png`);
      if (!blob) {
        setReceiptDl({ status: 'error', error: '이 브라우저에서는 PNG를 굽지 못했습니다 — 영수증 텍스트 복사를 이용하세요.' });
        return;
      }
      setReceiptPreview({ canvas, width: canvas.width, height: canvas.height, filename, bytes: blob.size });
      setReceiptDl({ status: 'done', error: null });
    } catch (err) {
      setReceiptDl({ status: 'error', error: `PNG 생성 실패: ${String(err?.message || err).slice(0, 120)}` });
    }
  }, [receipt, slug]);

  const artifact = kit ? (patchTab === 'llms' ? kit.llmsTxt : patchTab === 'jsonld' ? kit.jsonLd : patchTab === 'meta' ? kit.metaTags : kit.leadParagraph) : '';

  return (
    <section id="swap" className="swap" data-swap="1" aria-labelledby="swap-title">
      <div className="swap-bar">
        <div className="swap-bar-title">
          <h2 id="swap-title">교체 랩</h2>
          <span className="mono">CITATION SWAP LAB</span>
        </div>
        <p className="swap-bar-note">질문 하나 · 경쟁사 인용 하나 · 내 페이지 하나 → 5개 신호 실측 비교 → 붙여넣기 패치 · 영수증 · 헤더 인스펙터</p>
      </div>

      <div className="swap-controls">
        <div className="field field-q">
          <label htmlFor="swap-q" className="field-label mono">
            01 · 질문 — GenRank.com API v2 실시간
          </label>
          <select id="swap-q" className="input" value={slug} onChange={(e) => setSlug(e.target.value)} data-swap-question="1">
            {questions.map((q) => (
              <option key={q.slug} value={q.slug}>
                {q.questionText} — {q.categoryName}
              </option>
            ))}
          </select>
          <div className="chips" aria-label="예시 질문">
            {PRESETS.filter((p) => slugs.has(p.slug)).map((p) => (
              <button key={p.slug} type="button" className={`chip${slug === p.slug ? ' is-on' : ''}`} onClick={() => setSlug(p.slug)}>
                {p.label}
              </button>
            ))}
            <button type="button" className="chip chip-red" onClick={runExample} disabled={qState.status !== 'ready'} data-swap-example="1">
              예시로 바로 실행
            </button>
          </div>
        </div>

        <div className="field">
          <label htmlFor="swap-comp" className="field-label mono">
            02 · 경쟁사 — AI가 실제로 인용한 도메인
          </label>
          <select id="swap-comp" className="input" value={compDomain} onChange={(e) => setCompDomain(e.target.value)} disabled={qState.status !== 'ready'} data-swap-comp="1">
            {qState.status !== 'ready' ? <option value="">질문을 불러오는 중…</option> : null}
            {domains.map((d) => (
              <option key={d.domain} value={d.domain}>
                {d.domain} · 인용 {d.count}회 · AI {d.models.length}곳
              </option>
            ))}
          </select>
          {compInfo ? (
            <p className="field-hint mono" data-swap-comp-url="1">
              대표 인용 URL · {compInfo.topUrl.length > 64 ? compInfo.topUrl.slice(0, 64) + '…' : compInfo.topUrl}
            </p>
          ) : null}
        </div>

        <div className="field">
          <label htmlFor="swap-my" className="field-label mono">
            03 · 내 페이지 URL
          </label>
          <input
            id="swap-my"
            className="input"
            type="url"
            inputMode="url"
            placeholder="https://mybrand.com/guide"
            value={myUrl}
            onChange={(e) => setMyUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') executeRun();
            }}
            data-swap-myurl="1"
          />
          <p className="field-hint">
            <button type="button" className="textbtn" onClick={fillExample} disabled={domains.length < 2} data-swap-fill="1">
              예시 URL 채우기
            </button>
            <span className="mono"> — 경쟁사 1위와 다른 인용 URL로 비교</span>
          </p>
        </div>

        <div className="swap-run">
          <button type="button" className="btn btn-red btn-lg" onClick={() => executeRun()} disabled={qState.status !== 'ready' || run.status === 'running'} data-swap-run="1">
            {run.status === 'running' ? '실측 비교 중…' : '교체 시뮬레이션 실행'}
          </button>
          <span className="mono swap-run-hint">실제 HTTP GET · AI 키 없음 · 결과는 클라이언트에만</span>
        </div>
      </div>

      {/* ── question live state ── */}
      <div className="swap-qstate" aria-live="polite" data-swap-state={qState.status}>
        {qState.status === 'loading' ? (
          <div className="state-box">
            <Skeleton lines={2} label={qState.slow ? 'GenRank.com API v2 응답이 평소보다 느립니다 — 계속 기다리는 중입니다' : 'GenRank.com API v2에서 이번 주 인용을 불러오는 중'} />
          </div>
        ) : null}
        {qState.status === 'error' ? (
          <div className="state-box state-error" role="alert" data-swap-error="1">
            <p className="mono state-code">API 오류 · {qState.error?.code || 'ERROR'}</p>
            <p className="state-line">
              GenRank.com API v2 연결 실패 — {liveErrorText(qState.error)} 실측 스냅샷으로도 불러오지 못했습니다.
            </p>
            <button type="button" className="btn btn-solid" onClick={() => loadQuestion(slug)} data-swap-retry="1">
              다시 시도
            </button>
          </div>
        ) : null}
        {qState.status === 'ready' ? (
          <div className="swap-qmeta" data-swap-question-meta="1" data-source={qState.source}>
            <div className="swap-qtext">
              <span className="mono swap-qlabel">{qState.source === 'live' ? 'LIVE · GenRank.com API v2' : 'SNAPSHOT 폴백 · 측정 주 2026-12-20'}</span>
              <p className="swap-qline">“{qState.data.question}”</p>
            </div>
            <div className="swap-qstats mono">
              <span>응답 {qState.data.responseCount ?? '—'}</span>
              <span>인용 {qState.data.citationTotal}</span>
              <span>고유 URL {qState.data.unique}</span>
              <span>도메인 {domains.length}</span>
              <WeekTag week={qState.data.weekStart || SNAPSHOT_WEEK} />
              <GenRankLink href={GENRANK.question(slug)} />
            </div>
            {qState.source === 'snapshot' ? (
              <p className="fallback-note" role="status" data-swap-fallback="1">
                GenRank.com API v2 연결 실패({qState.error?.code || 'ERROR'}) — 실측 스냅샷(측정 주 {qState.data.weekStart || SNAPSHOT_WEEK})으로 계속합니다.
              </p>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* ── run state ── */}
      <div className="swap-runstate" aria-live="polite" data-run-state={run.status}>
        {run.status === 'running' ? (
          <div className="state-box">
            <Skeleton lines={4} label={run.slow ? '실제 HTTP로 두 페이지와 /llms.txt를 확인하는 중 — 평소보다 느립니다' : '실제 HTTP로 경쟁사 페이지와 내 페이지를 확인하는 중…'} />
          </div>
        ) : null}
        {run.status === 'error' ? (
          <div className="state-box state-error" role="alert" data-run-error="1">
            <p className="mono state-code">검사 오류 · {run.error?.code}</p>
            <p className="state-line">{run.error?.message}</p>
            <button type="button" className="btn btn-solid" onClick={() => executeRun()} data-run-retry="1">
              다시 시도
            </button>
          </div>
        ) : null}
        {run.status === 'done' && kit ? (
          <div className="swap-result" data-swap-result="1" data-verdict={kit.verdict.tone}>
            <div className={`verdict verdict-${kit.verdict.tone}`}>
              <span className="mono verdict-k">교체 판정 · {kit.verdict.meWins.length} : {kit.verdict.compWins.length}</span>
              <p className="verdict-line">{kit.verdict.line}</p>
            </div>

            <div className="cmp-wrap">
              <table className="cmp" data-cmp-table="1">
                <caption className="sr-only">내 페이지와 경쟁사 인용 페이지의 5개 신호 실측 비교</caption>
                <thead>
                  <tr>
                    <th scope="col">신호</th>
                    <th scope="col">내 페이지</th>
                    <th scope="col">경쟁사 ({brandFromUrl(kit.json.competitorUrl)})</th>
                    <th scope="col">우세</th>
                  </tr>
                </thead>
                <tbody>
                  {kit.rows.map((r) => (
                    <tr key={r.id} data-signal={r.id} data-winner={r.winner}>
                      <th scope="row">{r.label}</th>
                      <SignalCell cell={r.mine} label="내 페이지" />
                      <SignalCell cell={r.comp} label="경쟁사" />
                      <td data-label="우세">
                        <span className={`win win-${r.winner}`}>
                          {r.winner === 'me' ? '내 페이지' : r.winner === 'comp' ? '경쟁사' : r.winner === 'tie' ? '동률' : r.id === 'freshness' ? '판정 보류' : '확인 불가'}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <p className="cmp-legend mono">
                칩 = 그 판정이 기댄 근거 · 날짜 근거(JSON-LD · meta · Last-Modified) · 측정 시각(KST) · 캐시 여부 · “날짜 미상”은 “오래됨”보다 낮게 랭크하지 않습니다(판정 보류).
              </p>
            </div>

            <div className="reasons">
              <h3 className="minihead">경쟁사가 AI 답변을 가져간 이유</h3>
              {kit.rows.filter((r) => r.winner === 'comp').length ? (
                <ol className="reason-list">
                  {kit.rows
                    .filter((r) => r.winner === 'comp')
                    .map((r, i) => (
                      <li key={r.id} data-reason={r.id}>
                        <span className="reason-no mono">{String(i + 1).padStart(2, '0')}</span>
                        <div>
                          <p className="reason-t">{r.label}</p>
                          <p className="reason-d">{r.why}</p>
                        </div>
                      </li>
                    ))}
                </ol>
              ) : (
                <p className="empty-inline" data-reasons-empty="1">
                  {kit.rows.filter((r) => r.winner === 'me').length
                    ? '경쟁사가 앞선 신호가 없습니다 — 내 페이지가 이미 모든 결정 신호에서 앞서거나 같습니다. 패치 키트로 확실히 굳히세요.'
                    : '아직 결정된 신호가 없습니다(둘 다 날짜 미상·확인 불가 가능). 아래 패치로 날짜·구조화 데이터를 먼저 넣으세요.'}
                </p>
              )}
            </div>

            <div className="patchkit" data-patchkit="1">
              <div className="patchkit-head">
                <div>
                  <h3 className="minihead">원클릭 교체 패치 키트</h3>
                  <p className="patchkit-sub">붙여넣을 파일 4개 — 내 페이지 실측값(제목·설명·날짜)으로 채웠습니다. 대괄호 [ ] 부분만 실제 수치로 바꾸세요.</p>
                </div>
                <div className="patchkit-actions">
                  <CopyButton text={kit.markdown} label="전체 패치 복사" copiedLabel="패치 복사됨" className="btn btn-solid" testid="patch-copy-all" />
                  <button type="button" className="btn btn-ghost" onClick={() => downloadText(`geoscope-patch-${slug}.md`, kit.markdown, 'text/markdown;charset=utf-8')} data-download="md">
                    .md 다운로드
                  </button>
                  <button type="button" className="btn btn-ghost" onClick={() => downloadText(`geoscope-patch-${slug}.json`, JSON.stringify(kit.json, null, 2), 'application/json')} data-download="json">
                    .json 다운로드
                  </button>
                </div>
              </div>
              <div className="patch-tabs" role="tablist" aria-label="패치 파일">
                {PATCH_TABS.map((t) => (
                  <button key={t.id} type="button" role="tab" aria-selected={patchTab === t.id} className={`patch-tab${patchTab === t.id ? ' is-on' : ''}`} onClick={() => setPatchTab(t.id)} data-patch-tab={t.id}>
                    {t.label}
                  </button>
                ))}
              </div>
              <div className="patch-body" role="tabpanel" data-patch-panel={patchTab}>
                <CopyButton text={artifact} label={`${PATCH_TABS.find((t) => t.id === patchTab)?.label} 복사`} copiedLabel="복사됨" className="btn btn-ghost patch-copy" testid={`patch-copy-${patchTab}`} />
                <pre className="code" data-patch-code={patchTab}>
                  {artifact}
                </pre>
              </div>
            </div>

            {/* v17 — HTTP 응답 헤더 · <head> 날것 인스펙터 / head diff */}
            <HeadInspector mine={run.mine} comp={run.comp} myUrl={run.myUrl} competitorUrl={kit.json.competitorUrl} />

            {/* v17 — 인용 유통기한 영수증 (Citation Expiry Receipt) 공유 카드 */}
            {receipt ? (
              <section className="receipt-sec" data-receipt="1" aria-labelledby="receipt-title">
                <div className="receipt-sec-head">
                  <div>
                    <h3 className="minihead" id="receipt-title">
                      인용 유통기한 영수증 — 공유 카드
                    </h3>
                    <p className="receipt-sec-sub">
                      이번 실측 응답(검사 시각 · HTTP 상태 · 나이/유통기한 · 날짜 근거 · JSON-LD · llms.txt · GenRank 경쟁 빈자리)으로만 뽑은 열영수증입니다. 텍스트로
                      복사하거나 PNG로 구워 슬랙·노션·주간 보고에 한 장으로 붙이세요.
                    </p>
                  </div>
                  <div className="receipt-sec-actions">
                    <CopyButton text={receipt.text} label="영수증 텍스트 복사" copiedLabel="영수증 복사됨" className="btn btn-ghost" testid="receipt-copy" />
                    <button type="button" className="btn btn-red" onClick={onDownloadReceipt} disabled={receiptDl.status === 'working'} data-receipt-download="1" data-receipt-dl-state={receiptDl.status}>
                      {receiptDl.status === 'working' ? 'PNG 굽는 중…' : 'PNG 다운로드'}
                    </button>
                  </div>
                </div>
                {receiptDl.error ? (
                  <p className="mono receipt-dl-error" role="alert" data-receipt-error="1">
                    {receiptDl.error}
                  </p>
                ) : null}
                <div className="receipt-layout">
                  <ReceiptCard receipt={receipt} />
                  <div className="receipt-aside">
                    <p className="mono receipt-aside-k">이 영수증이 말하는 것</p>
                    <dl className="receipt-facts" data-receipt-facts="1">
                      <div>
                        <dt className="mono">검사 시각</dt>
                        <dd>{receipt.issuedAtKst || '—'} <span className="mono receipt-fact-src">Worker checkedAt</span></dd>
                      </div>
                      <div>
                        <dt className="mono">내 페이지</dt>
                        <dd>
                          {receipt.mine.http} · {receipt.mine.freshnessKo} · {receipt.mine.age}
                          {receipt.mine.basisChip ? <span className="mono receipt-fact-src">{receipt.mine.basisChip}</span> : null}
                        </dd>
                      </div>
                      <div>
                        <dt className="mono">경쟁 인용</dt>
                        <dd>
                          {receipt.comp.http} · {receipt.comp.freshnessKo} · {receipt.comp.age}
                          {receipt.comp.basisChip ? <span className="mono receipt-fact-src">{receipt.comp.basisChip}</span> : null}
                        </dd>
                      </div>
                      <div>
                        <dt className="mono">구조화 · llms.txt</dt>
                        <dd>
                          내 페이지 JSON-LD {receipt.mine.jsonLdFlag ? '있음' : '없음'} · llms.txt {receipt.mine.llmsFlag ? '있음' : '없음'} / 경쟁사 JSON-LD{' '}
                          {receipt.comp.jsonLdFlag ? '있음' : '없음'} · llms.txt {receipt.comp.llmsFlag ? '있음' : '없음'}
                        </dd>
                      </div>
                      <div>
                        <dt className="mono">GenRank 경쟁 빈자리</dt>
                        <dd data-receipt-gap-fact="1">
                          {receipt.gap
                            ? `이 질문 빈자리 ${receipt.gap.gap}자리${receipt.gap.gapPctText ? ` (${receipt.gap.gapPctText})` : ''}${receipt.gap.difficultyLabel ? ` · ${receipt.gap.difficultyLabel}` : ''} — 실측 감사 스냅샷 측정 주 ${receipt.weekStart || '—'}`
                            : '이 질문의 빈자리 감사 행을 불러오지 못해 생략했습니다(지어내지 않음).'}
                        </dd>
                      </div>
                      <div>
                        <dt className="mono">판정</dt>
                        <dd data-receipt-verdict-fact="1">
                          {receipt.verdict.score}
                          {receipt.verdict.pending ? ` · 판정 보류 ${receipt.verdict.pending}` : ''}
                        </dd>
                      </div>
                    </dl>
                    <div className="receipt-preview" ref={previewMountRef} data-receipt-preview={receiptPreview ? '1' : '0'} />
                    {receiptPreview ? (
                      <p className="mono receipt-preview-note" data-receipt-preview-meta="1">
                        방금 구운 PNG {receiptPreview.width}×{receiptPreview.height}px · {(receiptPreview.bytes / 1024).toFixed(0)}KB · <code className="inline-code">{receiptPreview.filename}</code>
                      </p>
                    ) : (
                      <p className="mono receipt-preview-hint">“PNG 다운로드”를 누르면 여기에 굽은 이미지 미리보기가 뜹니다.</p>
                    )}
                  </div>
                </div>
              </section>
            ) : null}

            <p className="swap-src mono">
              실측 시각 {kit.todayIso} · 질문 <GenRankLink href={GENRANK.question(slug)} /> · 경쟁 인용 URL {kit.json.competitorUrl} · 측정 주 {run.weekStart || SNAPSHOT_WEEK} · Worker /api/check-url?llms=1
            </p>
          </div>
        ) : null}
      </div>
    </section>
  );
}

function checkStamp(mine, comp) {
  return mine?.checkedAt || comp?.checkedAt || null;
}
