import React, { useMemo, useState } from 'react';
import { Link } from './router.jsx';
import {
  CHECK_API_URL,
  GENRANK_SITE,
  actionFor,
  ageLabel,
  basisLabel,
  buildCitationOccurrences,
  buildRowsForRecords,
  csvChecklist,
  displayText,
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
  safeHttpUrl,
  statusLabel,
} from './format.js';

export function SiteHeader({ meta }) {
  const week = meta?.latest_week_start || '—';
  return (
    <header className="site-header">
      <div className="wrap header-inner">
        <Link href="/" className="brand" aria-label="인용 유통기한 홈">
          <span className="brand-name">인용 유통기한</span>
          <span className="brand-sub">GeoScope</span>
        </Link>
        <nav className="site-nav" aria-label="주요 메뉴">
          <Link href="/#check">URL 검진</Link>
          <Link href="/#categories">카테고리</Link>
          <Link href="/#method">실측 방법</Link>
          <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
            GenRank.com ↗
          </a>
        </nav>
        <span className="issue-line">
          측정 주 <b className="mono">{week}</b>
        </span>
      </div>
    </header>
  );
}

export function SiteFooter({ meta, summary }) {
  const checkedAt = summary?.checkedAt || meta?.generated_at;
  return (
    <footer className="site-footer">
      <div className="wrap footer-grid">
        <div>
          <p className="footer-brand">인용 유통기한 · GeoScope</p>
          <p className="footer-note">
            AI 추천의 근거로 인용된 URL을 실제 HTTP로 호출해 생존 상태와 발행·수정일을 실측하는 독립 검진 도구입니다. GenRank.com
            개발·영상 공모전 2027 개발 트랙 출품작(참가번호 0049)이며 GenRank.com과 별도로 운영됩니다.
          </p>
        </div>
        <div className="footer-meta">
          <p>데이터 출처: <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">GenRank.com</a> API v2</p>
          <p>
            <a href="https://www.genrank.com/api/v2/docs.md" target="_blank" rel="noopener noreferrer">API 문서 ↗</a>
          </p>
          <p>
            측정 주 <span className="mono">{meta?.latest_week_start || '—'}</span> · 실측 <span className="mono">{fmtDateTime(checkedAt)}</span>
          </p>
          <p>순위·질문·인용 URL은 GenRank.com 원문이고, 생존 상태·발행일·유통기한 판정은 GeoScope가 실제 요청으로 측정한 값입니다.</p>
        </div>
      </div>
    </footer>
  );
}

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

export function SummaryLedger({ summary, week, checkedAt, compact = false }) {
  const t = summary?.totals || summary || {};
  const status = t.status || {};
  const fresh = summary?.freshnessOfAlive || t.freshness || {};
  const items = [
    { label: '실측 인용 URL', value: fmtNum(t.checked ?? t.uniqueUrls), unit: '개', note: t.categories > 1 ? `질문 ${fmtNum(t.questions)}개 · 카테고리 ${fmtNum(t.categories)}개` : `질문 ${fmtNum(t.questions)}개` },
    { label: '정상 응답', value: fmtNum(status.alive), unit: '개', note: 'HTTP 2xx' },
    { label: '죽은 링크', value: fmtNum(status.dead), unit: '개', note: 'HTTP 404 · 410' },
    { label: '접근 차단·무응답·오류', value: fmtNum((status.blocked || 0) + (status.timeout || 0) + (status.error || 0) + (status.invalid || 0)), unit: '개', note: `차단 ${fmtNum(status.blocked)} · 무응답 ${fmtNum(status.timeout)} · 오류 ${fmtNum(status.error)}` },
    { label: '오래됨 (18개월+)', value: fmtNum(fresh.old ?? status.old), unit: '개', note: '날짜를 확인한 정상 페이지 중' },
    { label: '최신 (6개월 이내)', value: fmtNum(fresh.fresh), unit: '개', note: `주의 ${fmtNum(fresh.caution)} · 날짜 미상 ${fmtNum(fresh.unknown)}` },
  ];
  return (
    <section className={`ledger-section ${compact ? 'ledger-compact' : ''}`} aria-label="실측 요약" data-summary="1">
      <div className="section-head">
        <h2>이번 실측 숫자</h2>
        <p className="section-note">
          측정 주 <span className="mono">{week || '—'}</span> · 실측 <span className="mono">{fmtDateTime(checkedAt)}</span> KST · 지어낸 값 없이 실제 HTTP 응답만 셉니다.
        </p>
      </div>
      <dl className="ledger">
        {items.map((it) => (
          <div className="ledger-item" key={it.label}>
            <dt>{it.label}</dt>
            <dd>
              <span className="ledger-num">{it.value}</span>
              <span className="ledger-unit">{it.unit}</span>
            </dd>
            <p className="ledger-note">{it.note}</p>
          </div>
        ))}
      </dl>
    </section>
  );
}

function resultRows(result) {
  const rows = [
    ['최종 URL', result.finalUrl || result.url],
    ['HTTP 상태', result.httpCode ? `${result.httpCode} · ${statusLabel(result.status)}` : statusLabel(result.status)],
    ['페이지 제목', displayText(result.pageTitle) || '제목을 읽지 못했습니다'],
    ['유통기한', freshnessLabel(result.freshness)],
    ['발행·수정일', result.effectiveDate ? `${fmtDate(result.effectiveDate)}${result.ageMonths !== null && result.ageMonths !== undefined ? ` (${ageLabel(result.ageMonths)} 전)` : ''}` : '날짜 미상'],
    ['날짜 근거', result.effectiveDate ? basisLabel(result.dateBasis) : '페이지에 날짜 표기가 없습니다'],
    ['리다이렉트', result.redirects ? `${result.redirects}회` : '없음'],
    ['실측 시각', fmtDateTime(result.checkedAt)],
  ];
  if (result.error) rows.push(['오류', errorLabel(result.error)]);
  return rows;
}

export function UrlChecker({ initialUrl = '' }) {
  const [value, setValue] = useState(initialUrl);
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');

  async function runCheck(e) {
    if (e) e.preventDefault();
    const raw = value.trim();
    if (!raw) {
      setError('검사할 URL을 입력해 주세요.');
      setResult(null);
      return;
    }
    let target = raw;
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(target)) target = `https://${target}`;
    setLoading(true);
    setError('');
    setResult(null);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 13000);
    try {
      const res = await fetch(`${CHECK_API_URL}?url=${encodeURIComponent(target)}`, {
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
        return;
      }
      setResult(data);
    } catch (err) {
      if (err?.name === 'AbortError') setError('검진 서버 응답이 13초 안에 오지 않았습니다. 잠시 뒤 다시 시도해 주세요.');
      else setError('검진 서버에 연결할 수 없습니다. 잠시 뒤 다시 시도해 주세요.');
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  }

  return (
    <section className="checker" id="check" aria-labelledby="checker-title">
      <div className="checker-head">
        <h2 id="checker-title">내가 가진 URL 한 개도 지금 검진</h2>
        <p>블로그 글, 상품 페이지, 보도자료 주소를 넣으면 지금 살아 있는지, 마지막 표기가 언제인지 실제 HTTP로 확인합니다.</p>
      </div>
      <form className="checker-form" onSubmit={runCheck} noValidate>
        <label htmlFor="check-url" className="sr-only">
          검사할 URL
        </label>
        <input
          id="check-url"
          name="url"
          type="url"
          inputMode="url"
          autoComplete="url"
          spellCheck="false"
          placeholder="https://example.com/article"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-describedby="checker-help"
        />
        <button type="submit" className="btn btn-solid" disabled={loading}>
          {loading ? '실시간 확인 중…' : '유통기한 검진'}
        </button>
      </form>
      <p id="checker-help" className="checker-help">
        http·https 공개 URL만 검사합니다. 내부·사설 IP와 표준 포트 외 주소는 차단하며, 5초 안에 응답이 없으면 ‘응답 없음’으로 기록합니다.
      </p>
      <div aria-live="polite">
        {loading && (
          <p className="check-loading" data-check-loading="1">
            서버가 해당 페이지에 실제 요청을 보내 생존 상태와 날짜 표기를 읽는 중입니다.
          </p>
        )}
        {error && (
          <p className="check-error" role="alert" data-check-error="1">
            {error}
          </p>
        )}
        {result && (
          <div className="check-result" data-check-result="1" data-status={result.status} data-freshness={result.freshness}>
            <div className="result-headline">
              <StatusMark record={result} />
              <FreshMark record={result} />
              <span className="result-age">{result.effectiveDate ? `${ageLabel(result.ageMonths)} 전` : '날짜 근거 없음'}</span>
            </div>
            <table className="data-table result-table">
              <tbody>
                {resultRows(result).map(([k, v]) => (
                  <tr key={k}>
                    <th scope="row">{k}</th>
                    <td className={k === '최종 URL' ? 'mono url-cell' : ''}>
                      {k === '최종 URL' && safeHttpUrl(result.finalUrl || result.url) ? (
                        <a href={safeHttpUrl(result.finalUrl || result.url)} target="_blank" rel="noopener noreferrer">
                          {v}
                        </a>
                      ) : (
                        v
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="result-action">
              할 일: <b>{actionFor(result)}</b>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}

export function FilterTabs({ records, value, onChange }) {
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
    ['down', '차단·오류'],
    ['unknown', '날짜 미상'],
  ];
  return (
    <div className="filter-tabs" role="tablist" aria-label="인용 상태 필터" data-filter-root="1">
      {tabs.map(([key, label]) => (
        <button
          key={key}
          type="button"
          role="tab"
          aria-selected={value === key}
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

export function CitationTable({ rows, showQuestions = true, showModels = true, emptyText = '조건에 맞는 인용 URL이 없습니다.' }) {
  if (!rows || rows.length === 0) return <p className="empty-note">{emptyText}</p>;
  return (
    <div className="table-scroll">
      <table className="data-table citations-table" data-citations-table="1">
        <thead>
          <tr>
            <th scope="col">생존</th>
            <th scope="col">유통기한 · 날짜</th>
            <th scope="col">인용된 출처 URL · 실제 페이지 제목</th>
            {showModels && <th scope="col">인용 AI</th>}
            {showQuestions && <th scope="col">질문</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map(({ record, questions, models }) => {
            const href = safeHttpUrl(record.finalUrl || record.url);
            return (
              <tr
                key={record.url}
                data-citation-url={record.url}
                data-status={record.status}
                data-freshness={record.freshness}
                className={isRiskRecord(record) ? 'is-risk' : ''}
              >
                <td data-label="생존">
                  <StatusMark record={record} />
                </td>
                <td data-label="유통기한">
                  <FreshMark record={record} />
                  <div className="cell-sub">
                    {record.effectiveDate ? (
                      <>
                        <span className="mono">{fmtDate(record.effectiveDate)}</span>
                        {record.ageMonths !== null && record.ageMonths !== undefined ? <span> · {ageLabel(record.ageMonths)} 전</span> : null}
                      </>
                    ) : (
                      <span>날짜 근거 없음</span>
                    )}
                  </div>
                  {record.effectiveDate && <div className="cell-basis">{basisLabel(record.dateBasis)}</div>}
                </td>
                <td data-label="출처" className="source-cell">
                  {href ? (
                    <a href={href} target="_blank" rel="noopener noreferrer" className="source-url mono">
                      {record.finalUrl || record.url}
                    </a>
                  ) : (
                    <span className="source-url mono">{record.url}</span>
                  )}
                  {record.finalUrl && record.finalUrl !== record.url && (
                    <div className="cell-sub">요청 URL: <span className="mono">{record.url}</span></div>
                  )}
                  {record.pageTitle ? <div className="source-title">{displayText(record.pageTitle)}</div> : null}
                  {record.error ? <div className="error-note">{errorLabel(record.error)}</div> : null}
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
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function ExampleList({ items, kind = 'old' }) {
  if (!items || items.length === 0) return <p className="empty-note">해당하는 실제 사례가 없습니다.</p>;
  return (
    <ol className="example-list" data-examples={kind}>
      {items.map((it) => (
        <li key={it.url} className="example-item">
          <div className="example-top">
            {kind === 'old' && (
              <Mark tone="bad">
                오래됨 · {it.effectiveDate ? fmtDate(it.effectiveDate) : '날짜 미상'}
                {it.ageMonths !== null && it.ageMonths !== undefined ? ` · ${ageLabel(it.ageMonths)} 전` : ''}
              </Mark>
            )}
            {kind === 'dead' && (
              <Mark tone="bad">
                죽은 링크 · HTTP {it.httpCode}
              </Mark>
            )}
            {kind === 'blocked' && (
              <Mark tone="warn">
                접근 차단 · HTTP {it.httpCode}
              </Mark>
            )}
            <span className="example-meta">
              AI {it.aiCount}곳 인용 · {basisLabel(it.dateBasis)}
            </span>
          </div>
          <a className="example-url mono" href={safeHttpUrl(it.url)} target="_blank" rel="noopener noreferrer">
            {it.url}
          </a>
          <p className="example-title">{displayText(it.pageTitle || it.genrankTitle) || hostOf(it.url)}</p>
          <p className="example-question">
            <Link href={`/q/${it.questionSlug}/`}>{displayText(it.questionText)}</Link>
            <span> · {it.categoryName}</span>
          </p>
        </li>
      ))}
    </ol>
  );
}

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
          <h3 className="group-title">{group}</h3>
          <div className="table-scroll">
            <table className="data-table directory-table">
              <thead>
                <tr>
                  <th scope="col">카테고리</th>
                  <th scope="col">질문</th>
                  <th scope="col">인용 URL</th>
                  <th scope="col">정상</th>
                  <th scope="col">오래됨</th>
                  <th scope="col">죽음·차단·오류</th>
                </tr>
              </thead>
              <tbody>
                {list.map((c) => {
                  const down = (c.status.blocked || 0) + (c.status.timeout || 0) + (c.status.error || 0) + (c.status.invalid || 0);
                  return (
                    <tr key={c.key} data-category={c.key}>
                      <td>
                        <Link href={`/c/${c.key}/`} className="category-link">
                          {c.name_ko}
                        </Link>
                        <span className="cell-sub"> {c.key}</span>
                      </td>
                      <td className="num">{fmtNum(c.questionCount)}</td>
                      <td className="num">{fmtNum(c.uniqueUrls)}</td>
                      <td className="num">{fmtNum(c.status.alive)}</td>
                      <td className="num">{fmtNum(c.freshness.old)}</td>
                      <td className="num">{fmtNum(c.status.dead + down)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ))}
    </div>
  );
}

export function QuestionTable({ questions, records }) {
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
                <td>
                  <Link href={`/q/${q.slug}/`} className="question-link">
                    {displayText(q.text)}
                  </Link>
                  <span className="cell-sub"> {q.slug}</span>
                </td>
                <td className="num">{fmtNum(recs.length)}</td>
                <td className="num">{fmtNum(alive)}</td>
                <td className="num">{fmtNum(old)}</td>
                <td className="num">{fmtNum(down)}</td>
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
