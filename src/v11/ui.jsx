import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from './router.jsx';
import { MiniBar } from './charts.jsx';
import { SaveCheckButton } from './live.jsx';
import { loadRadarDomains } from './api.js';
import { competitionForHost, retakeVerdict } from './radar.js';
import {
  CHECK_API_URL,
  GENRANK_CATEGORY_URL,
  GENRANK_CONTEST_URL,
  GENRANK_DOCS_URL,
  GENRANK_QUESTION_URL,
  GENRANK_SITE,
  SORTERS,
  actionChecklist,
  actionFor,
  actionLine,
  actionSummaryText,
  ageLabel,
  ageLong,
  basisLabel,
  csvChecklist,
  dateEvidence,
  deriveBuckets,
  displayText,
  downBreakdown,
  errorLabel,
  fmtDate,
  fmtDateTime,
  fmtNum,
  freshnessLabel,
  freshnessShort,
  hostOf,
  isRiskRecord,
  markdownChecklist,
  matchesFilter,
  needsAttention,
  pct,
  riskLine,
  safeDecodeUrl,
  safeHttpUrl,
  splitDecodedUrl,
  stampFor,
  statusLabel,
} from './format.js';

// ---------------------------------------------------------------------------
// Chrome: sticky 1-line header (+ mobile drawer) and footer
// ---------------------------------------------------------------------------

export function SiteHeader({ meta, current = '' }) {
  const [open, setOpen] = useState(false);
  const week = meta?.latest_week_start || '—';
  const close = () => setOpen(false);
  return (
    <header className="site-header" data-site-header="1">
      <div className="wrap-wide header-inner">
        <Link href="/" className="brand" aria-label="인용 유통기한 홈" onClick={close}>
          <span className="brand-name">인용 유통기한</span>
          <span className="brand-divider" aria-hidden="true" />
          <span className="brand-sub">GeoScope</span>
        </Link>
        <nav className="site-nav" aria-label="주요 메뉴">
          <Link href="/opportunities/" onClick={close}>
            빈자리 레이더
          </Link>
          <Link href="/#check" onClick={close}>
            URL 검진
          </Link>
          <Link href="/#categories" onClick={close}>
            카테고리
          </Link>
          <Link href="/#method" onClick={close}>
            실측 방법
          </Link>
          <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
            GenRank.com ↗
          </a>
        </nav>
        <span className="issue-line">
          측정 주 <b className="mono">{week}</b>
        </span>
        <button
          type="button"
          className="nav-toggle"
          aria-expanded={open}
          aria-controls="mobile-nav"
          onClick={() => setOpen((v) => !v)}
          data-nav-toggle="1"
        >
          <span className="nav-toggle-icon" aria-hidden="true">
            <i />
            <i />
          </span>
          <span>{open ? '닫기' : '메뉴'}</span>
        </button>
      </div>
      {open && (
        <nav id="mobile-nav" className="mobile-nav" aria-label="모바일 메뉴" data-mobile-nav="1">
          <Link href="/opportunities/" onClick={close}>
            빈자리 레이더
          </Link>
          <Link href="/#check" onClick={close}>
            URL 검진
          </Link>
          <Link href="/#categories" onClick={close}>
            카테고리
          </Link>
          <Link href="/#method" onClick={close}>
            실측 방법
          </Link>
          <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer" onClick={close}>
            GenRank.com ↗
          </a>
        </nav>
      )}
    </header>
  );
}

export function SiteFooter({ meta, summary }) {
  const checkedAt = summary?.checkedAt || meta?.generated_at;
  const week = meta?.latest_week_start || '—';
  return (
    <footer className="site-footer">
      <div className="wrap-wide footer-grid">
        <div className="footer-lead">
          <p className="footer-brand">인용 유통기한</p>
          <p className="footer-note">
            AI 추천의 근거로 인용된 URL을 실제 HTTP로 호출해 생존 상태와 발행·수정일을 실측하는 독립 검진 도구입니다. GenRank.com 개발·영상
            공모전 2027 개발 트랙 출품작(참가번호 0049)이며 GenRank.com과 별도로 운영됩니다.
          </p>
        </div>
        <div className="footer-meta">
          <p className="footer-source">
            출처: GenRank.com · <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">GenRank.com</a> API v2 원문 ·{' '}
            <a href={GENRANK_DOCS_URL} target="_blank" rel="noopener noreferrer">API 문서 ↗</a> ·{' '}
            <a href={GENRANK_CONTEST_URL} target="_blank" rel="noopener noreferrer">공모전 ↗</a> ·{' '}
            <Link href="/opportunities/">빈자리 레이더</Link>
          </p>
          <p>
            측정 주 <span className="mono">{week}</span> · 실측 <span className="mono">{fmtDateTime(checkedAt)}</span> KST
          </p>
          <p>순위·질문·인용 URL은 GenRank.com 원문이고, 생존 상태·발행일·유통기한 판정은 GeoScope가 실제 요청으로 측정한 값입니다.</p>
        </div>
      </div>
    </footer>
  );
}

// ---------------------------------------------------------------------------
// Small markers, URL display, figure header
// ---------------------------------------------------------------------------

export function Mark({ tone = 'muted', children, title }) {
  return (
    <span className={`mark mark-${tone}`} title={title}>
      <span className="dot" aria-hidden="true" />
      {children}
    </span>
  );
}

export function StatusMark({ record }) {
  const tone = { alive: 'ok', dead: 'bad', blocked: 'warn', timeout: 'warn', error: 'bad', invalid: 'muted' }[record?.status] || 'muted';
  return (
    <Mark tone={tone}>
      {statusLabel(record?.status)}
      {record?.httpCode ? <span className="http-code"> {record.httpCode}</span> : null}
    </Mark>
  );
}

export function FreshMark({ record }) {
  const f = record?.freshness || 'unknown';
  const tone = { fresh: 'ok', caution: 'warn', old: 'bad', unknown: 'muted' }[f] || 'muted';
  return <Mark tone={tone}>{freshnessShort(f)}</Mark>;
}

/** v15 — clear empty state: what is empty, why, and how to recover (button / recommended links). */
export function EmptyState({ kind = 'empty', title, reason, children, ...rest }) {
  return (
    <div className="empty-state" data-empty-state={kind} role="status" {...rest}>
      <p className="empty-title">{title}</p>
      {reason ? <p className="empty-reason">{reason}</p> : null}
      {children ? <div className="empty-actions">{children}</div> : null}
    </div>
  );
}

export function figureText(value) {
  return String(value ?? '');
}

/**
 * URL display: percent-encoded Korean decoded for reading (safeDecodeUrl),
 * host emphasized, path dimmed and clipped with an ellipsis. href stays raw.
 */
export function DecodedUrl({ url, href, className = '', showScheme = true }) {
  const raw = url || '';
  const decoded = safeDecodeUrl(raw);
  const { scheme, host, rest } = splitDecodedUrl(decoded);
  const link = href === undefined ? safeHttpUrl(raw) : href;
  const inner = (
    <>
      {/* splitDecodedUrl already includes the '://' in `scheme` — never append another '//' here. */}
      {showScheme && scheme && <span className="url-scheme">{scheme}</span>}
      <span className="url-host">{host}</span>
      {rest && <span className="url-rest">{rest}</span>}
    </>
  );
  const cls = `url-display ${className}`.trim();
  if (link) {
    return (
      <a className={cls} href={link} target="_blank" rel="noopener noreferrer" title={decoded} data-decoded-url={decoded}>
        {inner}
      </a>
    );
  }
  return (
    <span className={cls} title={decoded} data-decoded-url={decoded}>
      {inner}
    </span>
  );
}

export function FigureHead({ no, title, meta, id }) {
  return (
    <figcaption className="fig-head" id={id}>
      {no && <span className="fig-no">{no}</span>}
      <h2 className="fig-title">{title}</h2>
      {meta && <span className="fig-meta">{meta}</span>}
    </figcaption>
  );
}

// ---------------------------------------------------------------------------
// "이번 실측 숫자" — 8 cells, every share printed with its denominator.
// ---------------------------------------------------------------------------

export function SummaryLedger({ stats: givenStats, source, week, checkedAt, compact = false, questions, categories }) {
  const stats = givenStats || deriveBuckets(source);
  const s = stats.status || {};
  const cells = [
    {
      key: 'total',
      label: '실측 인용 URL',
      value: stats.total,
      pctText: '100%',
      base: '전체 실측 기준',
      note: categories > 1 ? `질문 ${fmtNum(questions)}개 · 카테고리 ${fmtNum(categories)}개` : `질문 ${fmtNum(questions)}개`,
    },
    { key: 'alive', label: '정상 응답', value: stats.alive, pctText: pct(stats.alive, stats.total), base: `실측 ${fmtNum(stats.total)}건 중`, note: 'HTTP 2xx' },
    { key: 'fresh', label: '정상 · 최신', value: stats.freshnessAlive.fresh, pctText: pct(stats.freshnessAlive.fresh, stats.alive), base: `정상 ${fmtNum(stats.alive)}개 중`, note: '6개월 이내 (183일)' },
    { key: 'caution', label: '정상 · 주의', value: stats.freshnessAlive.caution, pctText: pct(stats.freshnessAlive.caution, stats.alive), base: `정상 ${fmtNum(stats.alive)}개 중`, note: '6~18개월 (548일)' },
    { key: 'old', label: '정상 · 오래됨', value: stats.freshnessAlive.old, pctText: pct(stats.freshnessAlive.old, stats.datedAlive), base: `날짜 확인 ${fmtNum(stats.datedAlive)}개 중`, note: '18개월 초과' },
    { key: 'unknown', label: '정상 · 날짜 미상', value: stats.freshnessAlive.unknown, pctText: pct(stats.freshnessAlive.unknown, stats.alive), base: `정상 ${fmtNum(stats.alive)}개 중`, note: '페이지·헤더·URL에 날짜 없음' },
    { key: 'down', label: '차단·확인 못 함', value: stats.down, pctText: pct(stats.down, stats.total), base: `실측 ${fmtNum(stats.total)}건 중`, note: downBreakdown(s) },
    { key: 'dead', label: '죽은 링크', value: s.dead || 0, pctText: pct(s.dead || 0, stats.total), base: `실측 ${fmtNum(stats.total)}건 중`, note: 'HTTP 404 · 410' },
  ];
  return (
    <section className={`ledger-section ${compact ? 'ledger-compact' : ''}`} aria-label="실측 요약" data-summary="1">
      <div className="section-head">
        <div>
          <p className="eyebrow">THE NUMBERS</p>
          <h2>이번 실측 숫자</h2>
        </div>
        <p className="section-note">
          측정 주 <span className="mono">{week || '—'}</span> · 실측 <span className="mono">{fmtDateTime(checkedAt)}</span> KST · 지어낸 값 없이 실제 HTTP 응답만 셉니다 ·{' '}
          <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
            GenRank.com 원문 ↗
          </a>
        </p>
      </div>
      <dl className="ledger">
        {cells.map((it) => (
          <div className="ledger-item" key={it.key} data-cell={it.key}>
            <dt className="ledger-label">{it.label}</dt>
            <dd className="ledger-value">
              <span className="ledger-num">{fmtNum(it.value)}</span>
              <span className="ledger-unit">개</span>
            </dd>
            <dd className="ledger-pct">
              <b>{it.pctText}</b>
              <span> {it.base}</span>
            </dd>
            <dd className="ledger-note">{it.note}</dd>
          </div>
        ))}
      </dl>
      {stats.excluded > 0 && (
        <p className="ledger-foot" data-excluded-note="1">
          수집한 고유 인용 URL <b>{fmtNum(stats.totalCollected)}건</b> 중 출처 사이트 GenRank.com 주소 <b>{fmtNum(stats.excluded)}건</b>({stats.pctExcludedOfCollected})은
          자동 요청을 보내지 않고 검진에서 제외했습니다. 위 숫자와 비율의 분모는 실제 HTTP로 검진한 <b>{fmtNum(stats.total)}건</b>입니다.
        </p>
      )}
    </section>
  );
}

// ---------------------------------------------------------------------------
// URL 검진기 — keyboard Enter, 1-click real samples, skeleton, editorial stamp result
// ---------------------------------------------------------------------------

const FALLBACK_SAMPLES = [];

// One-click samples always come from the measured distribution.json (built by
// scripts/build_v11_aggregates.mjs). No domain is hard-coded here: when the data has no
// sample for a slot, that chip is simply not shown.
function sampleList(samples) {
  if (!samples) return FALLBACK_SAMPLES;
  const out = [];
  for (const key of ['old', 'dead', 'fresh']) {
    const hit = samples[key];
    if (!hit?.url) continue;
    const host = hostOf(hit.url);
    let label = `${host}`;
    let hint = '';
    if (key === 'old') {
      label = `${host} · ${hit.year || ''}년 글`;
      hint = '가장 오래된 인용';
    } else if (key === 'dead') {
      label = `${host} · HTTP ${hit.httpCode || 404}`;
      hint = '죽은 링크';
    } else if (key === 'fresh') {
      label = `${host} · 최신 글`;
      hint = '6개월 이내';
    }
    out.push({ key, url: hit.url, label, hint });
  }
  return out;
}

export function UrlChecker({ initialUrl = '', samples = null, questions = [], radar = null }) {
  const [value, setValue] = useState(initialUrl);
  const touchedRef = useRef(false);
  const [phase, setPhase] = useState('idle'); // idle | loading | error | done
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [emptyInput, setEmptyInput] = useState(false);
  const [target, setTarget] = useState('');
  const [domainMap, setDomainMap] = useState(null);
  const chips = useMemo(() => sampleList(samples), [samples]);

  // v15: lazily load the host → gap-question index so a check result can link to the
  // competing gap questions this domain is cited in (never blocks the first render).
  useEffect(() => {
    let alive = true;
    loadRadarDomains()
      .then((d) => {
        if (alive) setDomainMap(d?.domains || null);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  // ?url= is read after hydration (App) so the first client render matches the static HTML.
  useEffect(() => {
    if (initialUrl && !touchedRef.current) setValue(initialUrl);
  }, [initialUrl]);

  async function runCheck(rawInput) {
    const raw = String(rawInput ?? '').trim();
    if (!raw) {
      setPhase('error');
      setEmptyInput(true);
      setError('검사할 URL이 비어 있습니다. 주소를 붙여넣거나 아래 실전 샘플로 바로 검진하세요.');
      setResult(null);
      return;
    }
    setEmptyInput(false);
    let targetUrl = raw;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(targetUrl)) targetUrl = `https://${targetUrl}`;
    setPhase('loading');
    setError('');
    setResult(null);
    setTarget(targetUrl);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 13000);
    try {
      const res = await fetch(`${CHECK_API_URL}?url=${encodeURIComponent(targetUrl)}`, {
        headers: { Accept: 'application/json' },
        signal: controller.signal,
      });
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      if (!res.ok || !data || data.ok === false) {
        const code = data?.code || '';
        const msg = data?.error || errorLabel(code) || `검진 서버가 HTTP ${res.status}로 응답했습니다.`;
        if (res.status === 429) setError('검진 요청이 잠시 많습니다. 1분 뒤 다시 시도해 주세요.');
        else if (code) setError(`${errorLabel(code)}${code === 'RATE_LIMITED' ? '' : ` (${code})`}`);
        else setError(msg);
        setPhase('error');
        return;
      }
      setResult(data);
      setPhase('done');
    } catch (err) {
      if (err?.name === 'AbortError') setError('검진 서버 응답이 13초 안에 오지 않았습니다. 잠시 뒤 다시 시도해 주세요.');
      else setError('검진 서버에 연결할 수 없습니다. 잠시 뒤 다시 시도해 주세요.');
      setPhase('error');
    } finally {
      clearTimeout(timer);
    }
  }

  function onSubmit(e) {
    if (e) e.preventDefault();
    runCheck(value);
  }

  function onPick(sample) {
    setValue(sample.url);
    runCheck(sample.url);
  }

  const stamp = result ? stampFor(result) : null;
  const evidence = result ? dateEvidence(result) : [];
  const retake = result ? retakeVerdict(result) : null;
  const resultHost = result ? hostOf(result.finalUrl || result.url) : '';
  const compSlugs = resultHost && domainMap ? competitionForHost(domainMap, resultHost) : null;

  return (
    <section className="checker checker-top" id="check" aria-labelledby="checker-title" data-checker="1">
      <div className="wrap-wide checker-grid">
        <div className="checker-intro">
          <p className="eyebrow eyebrow-light">3초 검진 · LIVE URL CHECKER</p>
          <h2 id="checker-title">
            <span className="h2-line">AI 답변에 인용된 내 URL,</span>{' '}
            <span className="h2-line">지금 살아 있고 최신인가</span>
          </h2>
          <p className="checker-lede">
            <b>이런 순간:</b> AI 챗봇이 우리 블로그 글을 추천 근거로 댔는데 그 글이 3년 전 글일 때. 마케터·에디터·PR 담당자가 내 사이트·문서가 AI 답변·보도자료에 오래된 채 인용됐거나 죽은 링크가 됐는지 URL 하나로 3초 안에 확인합니다. 결과는
            <b> 조치 요약</b>으로 복사하고, <b>내 검진 목록</b>에 저장해 두면 다시 검진할 때 달라진 점만 표시합니다.
          </p>
          <p className="checker-radar-line" data-checker-radar-link="1">
            <span className="radar-line-text">
              반대로 AI가 인용 중인 그 글이 죽은 링크·18개월+ 옛 글이면, 그 자리는 내 새 글이 뺏을 수 있는 <b>빈자리</b>입니다.{' '}
            </span>
            <Link href="/opportunities/">
              빈자리 레이더{radar?.totals ? ` — 빈자리 ${fmtNum(radar.totals.gapSlots)}자리` : ''} →
            </Link>
          </p>
          <p className="checker-note">
            http·https 공개 URL만 검사합니다. 내부·사설 IP와 표준 포트 외 주소는 차단하며, 5초 안에 응답이 없으면 ‘응답 없음’으로 기록합니다.
          </p>
        </div>
        <div className="checker-panel">
          <form className="checker-form" onSubmit={onSubmit} noValidate>
            <label htmlFor="check-url" className="sr-only">
              검사할 URL
            </label>
            <div className="checker-field">
              <input
                id="check-url"
                name="url"
                type="url"
                inputMode="url"
                autoComplete="url"
                spellCheck="false"
                placeholder="https://example.com/article"
                value={value}
                onChange={(e) => {
                  touchedRef.current = true;
                  setValue(e.target.value);
                }}
                aria-describedby="checker-help"
              />
              <button type="submit" className="btn btn-paper" disabled={phase === 'loading'}>
                {phase === 'loading' ? '확인 중…' : '유통기한 검진'}
              </button>
            </div>
            <div className="checker-samples" role="group" aria-label="1클릭 실전 샘플 URL">
              {chips.length > 0 && <span className="samples-label">실전 샘플</span>}
              {chips.map((c) => (
                <button
                  type="button"
                  key={c.key}
                  className="sample-chip"
                  data-sample={c.key}
                  onClick={() => onPick(c)}
                  disabled={phase === 'loading'}
                  title={`${c.hint} · ${c.url}`}
                >
                  {c.label}
                </button>
              ))}
            </div>
            <p id="checker-help" className="checker-help">
              Enter로 바로 검진됩니다. 샘플은 이번 실측에서 실제로 인용됐던 URL입니다.
            </p>
          </form>
          <div aria-live="polite" className="check-live">
            {phase === 'loading' && (
              <div className="check-skeleton" data-check-loading="1">
                <div className="sk-stamp" aria-hidden="true" />
                <div className="sk-body">
                  <p className="sk-line">
                    <span className="sk-pulse" aria-hidden="true" />
                    <span className="mono">{hostOf(target)}</span>에 실제 GET 요청을 보내는 중입니다…
                  </p>
                  <span className="sk-bar sk-w80" />
                  <span className="sk-bar sk-w60" />
                  <span className="sk-bar sk-w40" />
                  <p className="sk-steps">DNS 조회 → HTTP GET → 헤더·HTML 읽기 → 날짜 추출 → 유통기한 판정</p>
                </div>
              </div>
            )}
            {phase === 'error' &&
              (emptyInput ? (
                <div className="check-error empty-input" role="alert" data-check-error="1" data-empty-state="url-check">
                  <p className="empty-title">검진할 URL이 비어 있습니다</p>
                  <p className="empty-reason">{error}</p>
                  <div className="empty-actions">
                    {chips.map((c) => (
                      <button type="button" key={c.key} className="sample-chip" data-empty-sample={c.key} onClick={() => onPick(c)}>
                        {c.label}
                      </button>
                    ))}
                    <button
                      type="button"
                      className="btn btn-line btn-small"
                      onClick={() => {
                        const el = document.getElementById('check-url');
                        if (el) el.focus();
                      }}
                    >
                      URL 입력창으로
                    </button>
                  </div>
                </div>
              ) : (
                <p className="check-error" role="alert" data-check-error="1">
                  <b>검진할 수 없습니다.</b> {error}
                </p>
              ))}
            {phase === 'done' && result && stamp && (
              <article className="check-result" data-check-result="1" data-status={result.status} data-freshness={result.freshness}>
                <div className="stamp-col">
                  <div className={`stamp tone-${stamp.tone}`} aria-hidden="true">
                    <span className="stamp-kicker">유통기한</span>
                    <span className="stamp-word">{stamp.word}</span>
                    <span className="stamp-sub">{stamp.sub}</span>
                    {result.effectiveDate && <span className="stamp-date">{fmtDate(result.effectiveDate)}</span>}
                  </div>
                  <p className="stamp-age">
                    {result.effectiveDate ? (
                      <>
                        <b>{ageLong(result.ageMonths)}</b> 전
                      </>
                    ) : (
                      '발행일 근거 없음'
                    )}
                  </p>
                </div>
                <div className="result-main">
                  <p className="result-kicker">
                    <span className="result-host">{hostOf(result.finalUrl || result.url)}</span>
                    <span>HTTP {result.httpCode ?? '—'}</span>
                    <span>{statusLabel(result.status)}</span>
                    {result.redirects ? <span>리다이렉트 {result.redirects}회</span> : null}
                    {result.elapsedMs ? <span>{fmtNum(result.elapsedMs)}ms</span> : null}
                  </p>
                  <h3 className="result-title">
                    {displayText(result.pageTitle) ||
                      (result.status === 'dead' ? `페이지가 없습니다 (HTTP ${result.httpCode ?? '404'})` : '제목을 읽지 못했습니다')}
                  </h3>
                  <DecodedUrl url={result.finalUrl || result.url} className="result-url" />
                  <p className="result-risk">
                    <span className="tag tag-risk">AI 인용 리스크</span>
                    {riskLine(result)}
                  </p>
                  {retake && (
                    <div className={`retake tone-${retake.tone}`} data-retake-verdict={retake.key}>
                      <span className="retake-kicker">탈환 판정</span>{' '}
                      <b className="retake-word">{retake.label}</b>{' '}
                      <span className="retake-line">{retake.line}</span>
                      {compSlugs && compSlugs.length > 0 ? (
                        <p className="retake-comp" data-competition-count={compSlugs.length}>
                          이 도메인이 인용된 경쟁 빈자리 {compSlugs.length}곳:{' '}
                          {compSlugs.map((s, i) => (
                            <span key={s}>
                              {i > 0 ? ' · ' : ''}
                              <Link href={`/q/${s}/`}>{s}</Link>
                            </span>
                          ))}
                          {' · '}
                          <Link href="/opportunities/">빈자리 레이더 전체 →</Link>
                        </p>
                      ) : compSlugs ? (
                        <p className="retake-comp" data-competition-count="0">
                          실측 4,428건에 이 도메인이 인용된 질문은 없습니다. <Link href="/opportunities/">빈자리 레이더에서 빈자리 많은 질문 보기 →</Link>
                        </p>
                      ) : null}
                    </div>
                  )}
                  <div className="result-facts">
                    <div className="fact">
                      <span className="fact-k">판정</span>
                      <span className="fact-v">
                        {result.status === 'alive' ? freshnessLabel(result.freshness) : `${statusLabel(result.status)} · HTTP ${result.httpCode ?? '—'}`}
                      </span>
                    </div>
                    <div className="fact">
                      <span className="fact-k">발행·수정일</span>
                      <span className="fact-v">
                        {result.effectiveDate ? fmtDate(result.effectiveDate) : '날짜 미상'}
                        {result.datePrecision === 'month' ? ' (월 단위)' : ''}
                      </span>
                    </div>
                    <div className="fact">
                      <span className="fact-k">채택 근거</span>
                      <span className="fact-v">{result.effectiveDate ? basisLabel(result.dateBasis) : '페이지에 날짜 표기 없음'}</span>
                    </div>
                    <div className="fact">
                      <span className="fact-k">실측 시각</span>
                      <span className="fact-v">{fmtDateTime(result.checkedAt)} KST</span>
                    </div>
                  </div>
                  <div className="evidence">
                    <p className="evidence-title">발견된 날짜 근거 필드</p>
                    <ul className="evidence-list">
                      {evidence.map((e) => (
                        <li key={e.label} className={e.adopted ? 'is-adopted' : ''}>
                          <span className="ev-name">{e.label}</span>
                          <span className="ev-val">{e.value ? fmtDate(e.value) : '없음'}</span>
                          {e.adopted && <span className="ev-tag">채택</span>}
                        </li>
                      ))}
                    </ul>
                    <p className="evidence-adopt">
                      {result.dateBasis ? (
                        <>
                          채택 근거 <b>{basisLabel(result.dateBasis)}</b> <span className="mono">{result.dateBasis}</span>
                          {result.datePrecision ? ` · ${result.datePrecision === 'month' ? '월 단위' : '일 단위'} 확인` : ''}
                        </>
                      ) : (
                        '어떤 필드에서도 발행·수정일을 찾지 못했습니다. 날짜를 지어내지 않고 ‘날짜 미상’으로 둡니다.'
                      )}
                    </p>
                  </div>
                  {result.error && (
                    <p className="result-error">
                      오류 <span className="mono">{String(result.error).split(':')[0]}</span> — {errorLabel(result.error)}
                    </p>
                  )}
                  <p className="result-action">
                    <span className="tag tag-action">고칠 액션</span>
                    <b>{actionLine(result)}</b>
                  </p>
                  <div className="result-next" data-next-actions="1">
                    <p className="next-title">다음 할 일</p>
                    <ol className="next-list">
                      {actionChecklist(result).map((s, i) => (
                        <li key={i}>{s}</li>
                      ))}
                    </ol>
                    <div className="next-actions">
                      <ActionSummaryCopyButton result={result} />
                      <SaveCheckButton result={result} />
                    </div>
                  </div>
                </div>
              </article>
            )}
          </div>
          {questions && questions.length > 0 && (
            <QuestionFinder questions={questions} recommended={(radar?.questions || []).map((r) => ({ slug: r.slug, text: r.text }))} />
          )}
        </div>
      </div>
    </section>
  );
}

// ---------------------------------------------------------------------------
// v14 — rendered GenRank.com links (top strip + question cards) and the
// question finder inside the first-screen checker.
// ---------------------------------------------------------------------------

export function GenrankSourceLinks({ className = '' }) {
  return (
    <nav className={`gr-links ${className}`.trim()} aria-label="GenRank.com 원문 링크" data-genrank-links="1">
      <span className="gr-links-label">GenRank.com 원문</span>
      <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
        GenRank.com 홈 ↗
      </a>
      <a href={GENRANK_DOCS_URL} target="_blank" rel="noopener noreferrer">
        API v2 문서 ↗
      </a>
      <a href={GENRANK_CONTEST_URL} target="_blank" rel="noopener noreferrer">
        개발·영상 공모전 2027 ↗
      </a>
      <a href="https://www.genrank.com/ko-kr/c/software-ai" target="_blank" rel="noopener noreferrer">
        AI 및 자동화 카테고리 ↗
      </a>
      <a href="https://www.genrank.com/ko-kr/q/ai-assistants-best-general" target="_blank" rel="noopener noreferrer">
        한국어 AI 챗봇 질문 ↗
      </a>
    </nav>
  );
}

export function GenrankQuestionCards({ examples, week = '' }) {
  const picks = [];
  for (const key of ['old', 'dead', 'blocked']) {
    for (const it of examples?.[key] || []) {
      if (!it.questionSlug || !it.categoryKey) continue;
      if (!picks.some((p) => p.questionSlug === it.questionSlug)) picks.push(it);
    }
  }
  const cards = picks.slice(0, 4);
  if (cards.length === 0) return null;
  return (
    <section className="gr-cards" data-genrank-cards="1" aria-labelledby="gr-cards-title">
      <div className="wrap-wide">
        <div className="section-head">
          <div>
            <p className="eyebrow">GENRANK.COM QUESTIONS</p>
            <h2 id="gr-cards-title">GenRank.com에서 AI가 답한 질문, 원문으로 바로 가기</h2>
          </div>
          <p className="section-note">이번 실측에서 인용 문제가 나온 질문입니다. 질문 원문과 카테고리 원문은 GenRank.com으로, 인용 URL 검진표와 실시간 질문 검진은 이 사이트에서 엽니다.</p>
        </div>
        <ul className="gr-card-list">
          {cards.map((it) => (
            <li className="gr-card" key={it.questionSlug} data-question-slug={it.questionSlug}>
              <p className="gr-card-cat">{it.categoryName}</p>
              <p className="gr-card-q">“{displayText(it.questionText)}”</p>
              <p className="gr-card-links">
                <Link href={`/q/${it.questionSlug}/`} className="question-link">
                  이 질문의 인용 검진표 · 실시간 검진 →
                </Link>
              </p>
              <p className="gr-card-ext">
                <a href={GENRANK_QUESTION_URL(it.questionSlug)} target="_blank" rel="noopener noreferrer">
                  GenRank.com 질문 원문 ↗
                </a>
                <a href={GENRANK_CATEGORY_URL(it.categoryKey)} target="_blank" rel="noopener noreferrer">
                  {it.categoryName} 카테고리 원문 ↗
                </a>
                <span className="gr-card-week">측정 주 {week}</span>
              </p>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** “내 질문 찾기” — type part of a question or category name → jump to its live question check. */
export function QuestionFinder({ questions, recommended = [] }) {
  const [q, setQ] = useState('');
  const list = questions || [];
  const needle = q.trim().toLowerCase();
  const hits = useMemo(() => {
    if (!needle) return [];
    return list
      .filter((x) => `${x.questionText || ''} ${x.categoryName || ''} ${x.slug || ''}`.toLowerCase().includes(needle))
      .slice(0, 6);
  }, [needle, list]);
  const recs = (recommended || []).slice(0, 3);
  return (
    <form className="qfinder" data-question-finder="1" onSubmit={(e) => e.preventDefault()} aria-label="내 질문 찾기">
      <label htmlFor="qfinder-input" className="qfinder-label">
        또는 내 질문 찾기 <span>질문 {fmtNum(list.length)}개 · 제목이나 카테고리로 검색</span>
      </label>
      <div className="qfinder-field">
        <input
          id="qfinder-input"
          type="search"
          placeholder="예: 유산균, 호텔, 신용카드"
          autoComplete="off"
          spellCheck="false"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          data-qfinder-input="1"
        />
      </div>
      {needle ? (
        hits.length > 0 ? (
          <ul className="qfinder-hits" data-qfinder-hits="1">
            {hits.map((h) => (
              <li key={h.slug} data-qfinder-slug={h.slug}>
                <Link href={`/q/${h.slug}/`}>{displayText(h.questionText)}</Link>
                <span className="qfinder-cat">{h.categoryName}</span>
              </li>
            ))}
          </ul>
        ) : (
          <EmptyState
            kind="question-finder"
            data-qfinder-none="1"
            title={`“${q.trim()}”에 맞는 질문이 없습니다`}
            reason={`질문 ${fmtNum(list.length)}개의 제목·카테고리·slug에서 찾지 못했습니다. 검색어를 줄이거나 아래 추천 질문으로 이동하세요.`}
          >
            <button type="button" className="btn btn-paper btn-small" data-qfinder-clear="1" onClick={() => setQ('')}>
              검색어 지우기
            </button>
            {recs.map((r) => (
              <Link key={r.slug} href={`/q/${r.slug}/`} className="empty-chip" data-empty-recommend={r.slug}>
                {displayText(r.text)}
              </Link>
            ))}
          </EmptyState>
        )
      ) : (
        <p className="qfinder-hint">질문을 고르면 그 질문의 인용 URL을 GenRank.com API v2에서 다시 받아 실시간으로 검진합니다.</p>
      )}
    </form>
  );
}

export function ActionSummaryCopyButton({ result }) {
  const [msg, setMsg] = useState('');
  if (!result) return null;
  return (
    <span className="copy-inline" data-action-summary="1">
      <button
        type="button"
        className="btn btn-solid btn-small"
        data-copy-action-summary="1"
        onClick={async () => {
          try {
            await copyText(actionSummaryText(result));
            setMsg('조치 요약 복사됨');
          } catch {
            setMsg('복사하지 못했습니다');
          }
        }}
      >
        조치 요약 복사
      </button>
      <span className="copy-message" role="status" data-action-copy-message="1">
        {msg}
      </span>
    </span>
  );
}

// ---------------------------------------------------------------------------
// Toolbar: filter tabs, sort select, copy actions
// ---------------------------------------------------------------------------

export function FilterTabs({ records, value, onChange, panelId = 'citations-panel' }) {
  const refs = React.useRef({});
  const count = (f) => {
    let n = 0;
    for (const r of records || []) if (matchesFilter(r, f)) n += 1;
    return n;
  };
  const tabs = [
    ['all', '전체'],
    ['risk', '낡거나 위험'],
    ['fresh', '최신'],
    ['caution', '주의'],
    ['old', '오래됨'],
    ['dead', '죽은 링크'],
    ['down', '차단·확인 못함'],
    ['unknown', '날짜 미상'],
  ];
  const onKeyDown = (e) => {
    const keys = tabs.map(([k]) => k);
    const idx = keys.indexOf(value);
    let next = null;
    if (e.key === 'ArrowRight') next = keys[(idx + 1) % keys.length];
    else if (e.key === 'ArrowLeft') next = keys[(idx - 1 + keys.length) % keys.length];
    else if (e.key === 'Home') next = keys[0];
    else if (e.key === 'End') next = keys[keys.length - 1];
    if (next === null) return;
    e.preventDefault();
    if (onChange) onChange(next);
    const el = refs.current[next];
    if (el && typeof el.focus === 'function') el.focus();
  };
  return (
    <div className="filter-tabs" role="tablist" aria-label="인용 상태 필터" data-filter-root="1" onKeyDown={onKeyDown}>
      {tabs.map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          id={`filter-tab-${key}`}
          aria-selected={value === key}
          aria-controls={panelId}
          tabIndex={value === key ? 0 : -1}
          ref={(el) => {
            refs.current[key] = el;
          }}
          className={`filter-tab ${value === key ? 'is-active' : ''}`}
          onClick={() => onChange && onChange(key)}
          data-filter={key}
        >
          {label} <span className="tab-count">{fmtNum(count(key))}</span>
        </button>
      ))}
    </div>
  );
}

export function SortSelect({ value, onChange }) {
  return (
    <label className="sort-select">
      <span className="sort-label">정렬</span>
      <select value={value} onChange={(e) => onChange && onChange(e.target.value)} data-sort="1" aria-label="정렬 기준">
        {Object.entries(SORTERS).map(([k, v]) => (
          <option key={k} value={k}>
            {v.label}
          </option>
        ))}
      </select>
    </label>
  );
}

async function copyText(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  if (typeof document === 'undefined') return false;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  if (!ok) throw new Error('copy failed');
  return true;
}

export function CopyActions({ rows, scopeLabel }) {
  const [message, setMessage] = useState('');
  const workRows = useMemo(() => (rows || []).filter((r) => needsAttention(r.record)), [rows]);

  async function doCopy(kind) {
    try {
      if (kind === 'markdown') {
        await copyText(markdownChecklist(workRows, scopeLabel));
        setMessage(`Markdown 복사됨 · 검토 필요 ${workRows.length}건`);
      } else if (kind === 'csv') {
        await copyText(csvChecklist(workRows, scopeLabel));
        setMessage(`CSV 복사됨 · 검토 필요 ${workRows.length}건`);
      } else if (kind === 'share') {
        const href = typeof window !== 'undefined' ? window.location.href : '';
        await copyText(href);
        setMessage('이 페이지 주소를 복사했습니다.');
      }
    } catch {
      setMessage('복사하지 못했습니다. 브라우저 권한을 확인해 주세요.');
    }
  }

  return (
    <div className="copy-actions" data-copy-actions="1">
      <button type="button" className="btn btn-line" onClick={() => doCopy('markdown')} data-copy="markdown">
        Markdown 체크리스트 복사
      </button>
      <button type="button" className="btn btn-line" onClick={() => doCopy('csv')} data-copy="csv">
        CSV 복사
      </button>
      <button type="button" className="btn btn-line" onClick={() => doCopy('share')} data-copy="share">
        공유 링크 복사
      </button>
      <span className="copy-message" role="status" data-copy-message="1">
        {message}
      </span>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Citation table — sticky header on desktop, stacked cards on narrow screens.
// ---------------------------------------------------------------------------

export function CitationTable({
  rows,
  showQuestions = true,
  showModels = true,
  emptyText = '조건에 맞는 인용 URL이 없습니다.',
  panelId = 'citations-panel',
  labelledBy = null,
  onReset = null,
  sourceWeek = '',
  genrankHref = '',
  emptyTitle = '',
  emptyReason = '',
}) {
  if (!rows || rows.length === 0)
    return (
      <div id={panelId} role="tabpanel" aria-labelledby={labelledBy || undefined} tabIndex={-1}>
        <EmptyState
          kind="citations"
          data-citations-empty="1"
          title={emptyTitle || emptyText}
          reason={emptyReason || '이 필터에 맞는 인용 URL이 0건입니다. 다른 필터로 넓히거나 빈자리 레이더에서 교체할 자리를 보세요.'}
        >
          {onReset && (
            <button type="button" className="btn btn-line btn-small" data-empty-reset="1" onClick={onReset}>
              전체 인용 보기
            </button>
          )}
          <Link href="/opportunities/" className="btn btn-line btn-small">
            빈자리 레이더 보기
          </Link>
        </EmptyState>
      </div>
    );
  return (
    <div className="table-scroll" id={panelId} role="tabpanel" aria-labelledby={labelledBy || undefined} tabIndex={-1}>
      <table className="data-table citations-table" data-citations-table="1">
        <thead>
          <tr>
            <th scope="col">상태</th>
            <th scope="col">유통기한 · 날짜</th>
            <th scope="col">인용된 출처</th>
            {showModels && <th scope="col">인용 AI</th>}
            {showQuestions && <th scope="col">질문</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ record, questions, models }) => (
            <tr
              key={record.url}
              data-citation-url={record.url}
              data-status={record.status}
              data-freshness={record.freshness}
              className={isRiskRecord(record) ? 'is-risk' : ''}
            >
              <td data-label="상태" className="cell-status">
                <StatusMark record={record} />
              </td>
              <td data-label="유통기한">
                <FreshMark record={record} />
                <div className="cell-sub">
                  {record.effectiveDate ? (
                    <>
                      <span className="mono">{fmtDate(record.effectiveDate)}</span>
                      {record.ageMonths !== null && record.ageMonths !== undefined ? <span> · {ageLong(record.ageMonths)} 전</span> : null}
                    </>
                  ) : (
                    <span>날짜 근거 없음</span>
                  )}
                </div>
                {record.effectiveDate && <div className="cell-basis">{basisLabel(record.dateBasis)}</div>}
              </td>
              <td data-label="출처" className="source-cell">
                <DecodedUrl url={record.finalUrl || record.url} className="source-url" />
                {record.finalUrl && record.finalUrl !== record.url && (
                  <div className="cell-sub url-redirect">
                    요청 URL <DecodedUrl url={record.url} className="url-inline" showScheme={false} />
                  </div>
                )}
                {record.pageTitle ? <div className="source-title">{displayText(record.pageTitle)}</div> : null}
                {record.error ? <div className="error-note">{errorLabel(record.error)}</div> : null}
                {(genrankHref || (showQuestions && questions && questions[0])) && (
                  <div className="row-src" data-row-src="1">
                    <a
                      href={showQuestions && questions && questions[0] ? GENRANK_QUESTION_URL(questions[0].questionSlug) : genrankHref}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      GenRank.com 원문 ↗
                    </a>
                    {sourceWeek ? <span> · 측정 주 {sourceWeek}</span> : null}
                  </div>
                )}
              </td>
              {showModels && (
                <td data-label="인용 AI">
                  <span className="model-list">{(models || []).join(', ') || '—'}</span>
                </td>
              )}
              {showQuestions && (
                <td data-label="질문">
                  <div className="question-links">
                    {(questions || []).slice(0, 3).map((q) => (
                      <Link key={q.questionSlug} href={`/q/${q.questionSlug}/`} className="question-link">
                        {displayText(q.questionText)}
                      </Link>
                    ))}
                    {(questions || []).length > 3 && <span className="cell-sub">외 {(questions || []).length - 3}개</span>}
                  </div>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

// ---------------------------------------------------------------------------
// Hero case files: the three worst real citations.
// ---------------------------------------------------------------------------

export function WorstCases({ examples, week = '' }) {
  const old = examples?.old || [];
  const dead = examples?.dead || [];
  const deadPick = dead[0];
  const cases = [
    old[0] ? { kind: 'old', it: old[0] } : null,
    old[1] ? { kind: 'old', it: old[1] } : null,
    deadPick ? { kind: 'dead', it: deadPick } : null,
  ].filter(Boolean);
  if (!cases.length) return null;
  return (
    <section className="worst" data-worst="1" aria-labelledby="worst-title">
      <div className="worst-head">
        <p className="eyebrow">CASE FILES</p>
        <h2 id="worst-title">AI가 실제로 댄, 가장 심한 인용 3건</h2>
      </div>
      <ol className="worst-list">
        {cases.map(({ kind, it }, i) => (
          <li className="worst-item" key={it.url} data-kind={kind} data-url={it.url}>
            <span className="worst-rank" aria-hidden="true">
              0{i + 1}
            </span>
            <span className="worst-figure" aria-hidden="true">
              {kind === 'old' ? (it.effectiveDate ? it.effectiveDate.slice(0, 4) : '—') : String(it.httpCode)}
            </span>
            <div className="worst-body">
              <p className="worst-line">
                {kind === 'old' ? (
                  <>
                    <b>{hostOf(it.url)}</b> · {fmtDate(it.effectiveDate)} · <em>{ageLong(it.ageMonths)} 전</em>
                  </>
                ) : (
                  <>
                    <b>{hostOf(it.url)}</b> · <em>HTTP {it.httpCode} 죽은 링크</em>
                  </>
                )}
              </p>
              <p className="worst-title">{displayText(it.pageTitle || it.genrankTitle) || hostOf(it.url)}</p>
              <p className="worst-q">
                “{displayText(it.questionText)}” <span>· {it.categoryName}</span>
              </p>
              <p className="worst-src" data-row-src="1">
                측정 주 {week} ·{' '}
                <a href={GENRANK_QUESTION_URL(it.questionSlug)} target="_blank" rel="noopener noreferrer">
                  GenRank.com 질문 원문 ↗
                </a>
              </p>
              <Link href={`/q/${it.questionSlug}/`} className="worst-link">
                이 질문의 검진표 보기 →
              </Link>
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}

// ---------------------------------------------------------------------------
// Full example lists (oldest 8 / dead 8 / blocked 6)
// ---------------------------------------------------------------------------

export function ExampleList({ items, kind = 'old', week = '' }) {
  if (!items || items.length === 0) return <p className="empty-note">해당하는 실제 사례가 없습니다.</p>;
  return (
    <ol className="example-list" data-examples={kind}>
      {items.map((it) => (
        <li key={it.url} className="example-item" data-url={it.url}>
          <div className="example-lead" aria-hidden="true">
            {kind === 'old' && (it.effectiveDate ? it.effectiveDate.slice(0, 4) : '—')}
            {kind === 'dead' && String(it.httpCode)}
            {kind === 'blocked' && String(it.httpCode)}
          </div>
          <div className="example-main">
            <p className="example-meta">
              {kind === 'old' && (
                <>
                  <Mark tone="bad">오래됨</Mark>
                  <span>
                    {fmtDate(it.effectiveDate)} · {ageLong(it.ageMonths)} 전 · {basisLabel(it.dateBasis)}
                  </span>
                </>
              )}
              {kind === 'dead' && (
                <>
                  <Mark tone="bad">죽은 링크 · HTTP {it.httpCode}</Mark>
                  <span>{it.domain}</span>
                </>
              )}
              {kind === 'blocked' && (
                <>
                  <Mark tone="warn">{it.status === 'challenge' ? '확인 대기(봇 확인)' : '접근 차단'} · HTTP {it.httpCode}</Mark>
                  <span>{it.status === 'challenge' ? 'HTTP 202 봇 확인 화면이라 내용을 읽지 못했습니다' : '봇 차단으로 이 검진 환경에서 읽지 못했습니다'}</span>
                </>
              )}
              <span>AI {it.aiCount}곳 인용</span>
            </p>
            <DecodedUrl url={it.url} className="example-url" />
            <p className="example-title">{displayText(it.pageTitle || it.genrankTitle) || hostOf(it.url)}</p>
            <p className="example-question">
              <Link href={`/q/${it.questionSlug}/`}>“{displayText(it.questionText)}”</Link>
              <span> · {it.categoryName}</span>
            </p>
            <p className="example-src" data-row-src="1">
              측정 주 {week} ·{' '}
              <a href={GENRANK_QUESTION_URL(it.questionSlug)} target="_blank" rel="noopener noreferrer">
                GenRank.com 질문 원문 ↗
              </a>
            </p>
          </div>
          {kind === 'blocked' ? (
            <div className="example-side">HTTP {it.httpCode}</div>
          ) : null}
        </li>
      ))}
    </ol>
  );
}

// ---------------------------------------------------------------------------
// Category directory with per-row composition mini bars
// ---------------------------------------------------------------------------

export function DirectoryTable({ categories }) {
  const groups = useMemo(() => {
    const map = new Map();
    for (const c of categories || []) {
      const g = c.group || '기타';
      if (!map.has(g)) map.set(g, []);
      map.get(g).push(c);
    }
    return [...map.entries()];
  }, [categories]);
  return (
    <div id="categories" className="directory" data-directory="1">
      {groups.map(([group, list]) => (
        <div className="directory-group" key={group}>
          <h3 className="group-title">
            {group} <span className="group-count">{list.length}</span>
          </h3>
          <table className="data-table directory-table">
            <thead>
              <tr>
                <th scope="col">카테고리</th>
                <th scope="col">질문</th>
                <th scope="col">인용 URL</th>
                <th scope="col" className="col-bar">
                  구성
                </th>
                <th scope="col">정상</th>
                <th scope="col">오래됨</th>
                <th scope="col">죽음·확인 못함</th>
              </tr>
            </thead>
            <tbody>
              {list.map((c) => {
                const down = (c.status.blocked || 0) + (c.status.challenge || 0) + (c.status.timeout || 0) + (c.status.error || 0) + (c.status.invalid || 0);
                const stats = deriveBuckets(c);
                return (
                  <tr key={c.key} data-category={c.key}>
                    <td data-label="카테고리">
                      <Link href={`/c/${c.key}/`} className="category-link">
                        {c.name_ko}
                      </Link>
                      <span className="cell-sub"> {c.key}</span>
                      <span className="cell-sub row-src" data-row-src="1">
                        {' '}
                        ·{' '}
                        <a href={GENRANK_CATEGORY_URL(c.key)} target="_blank" rel="noopener noreferrer">
                          GenRank.com 원문 ↗
                        </a>{' '}
                        · 측정 주 {c.week_start || ''}
                      </span>
                    </td>
                    <td data-label="질문" className="num">
                      {fmtNum(c.questionCount)}
                    </td>
                    <td data-label="인용 URL" className="num">
                      {fmtNum(c.measured ?? c.uniqueUrls)}
                    </td>
                    <td data-label="구성" className="col-bar">
                      <MiniBar stats={stats} />
                    </td>
                    <td data-label="정상" className="num">
                      {fmtNum(c.status.alive)}
                    </td>
                    <td data-label="오래됨" className="num">
                      {fmtNum(c.freshness.old)}
                    </td>
                    <td data-label="죽음·확인 못함" className="num">
                      {fmtNum(c.status.dead + down)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

export function QuestionTable({ questions, records, week = '' }) {
  if (!questions || questions.length === 0) return <p className="empty-note">질문 데이터가 없습니다.</p>;
  return (
    <div className="table-scroll">
      <table className="data-table question-table" data-question-table="1">
        <thead>
          <tr>
            <th scope="col">질문</th>
            <th scope="col">인용 URL</th>
            <th scope="col">정상</th>
            <th scope="col">오래됨</th>
            <th scope="col">죽음·차단·오류</th>
          </tr>
        </thead>
        <tbody>
          {questions.map((q) => {
            const recs = (q.urls || []).map((u) => records?.[u]).filter(Boolean);
            const alive = recs.filter((r) => r.status === 'alive').length;
            const old = recs.filter((r) => r.status === 'alive' && r.freshness === 'old').length;
            const down = recs.filter((r) => r.status !== 'alive').length;
            return (
              <tr key={q.slug} data-question-slug={q.slug}>
                <td data-label="질문">
                  <Link href={`/q/${q.slug}/`} className="question-link">
                    {displayText(q.text)}
                  </Link>
                  <span className="cell-sub"> {q.slug}</span>
                  <span className="cell-sub row-src" data-row-src="1">
                    {' '}
                    ·{' '}
                    <a href={GENRANK_QUESTION_URL(q.slug)} target="_blank" rel="noopener noreferrer">
                      GenRank.com 원문 ↗
                    </a>{' '}
                    · 측정 주 {week}
                  </span>
                </td>
                <td data-label="인용 URL" className="num">
                  {fmtNum(recs.length)}
                </td>
                <td data-label="정상" className="num">
                  {fmtNum(alive)}
                </td>
                <td data-label="오래됨" className="num">
                  {fmtNum(old)}
                </td>
                <td data-label="죽음·차단·오류" className="num">
                  {fmtNum(down)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function HelpNote({ title = '읽는 법', children }) {
  return (
    <div className="help-note">
      <h3>{title}</h3>
      {children}
    </div>
  );
}
