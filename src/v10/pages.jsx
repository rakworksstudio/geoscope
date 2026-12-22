import React, { useMemo, useState } from 'react';
import { Link } from './router.jsx';
import {
  CitationTable,
  CopyActions,
  DirectoryTable,
  ExampleList,
  FilterTabs,
  FreshMark,
  Mark,
  QuestionTable,
  StatusMark,
  SummaryLedger,
  UrlChecker,
} from './ui.jsx';
import {
  GENRANK_CATEGORY_URL,
  GENRANK_QUESTION_URL,
  GENRANK_SITE,
  ageLabel,
  basisLabel,
  buildCitationOccurrences,
  buildRowsForRecords,
  displayText,
  fmtDate,
  fmtDateTime,
  fmtNum,
  freshnessLabel,
  matchesFilter,
  needsAttention,
  safeHttpUrl,
  statusLabel,
  summarizeRecords,
} from './format.js';

function detailSummary(detail) {
  const records = Object.values(detail.records || {});
  const s = summarizeRecords(records);
  return {
    checked: s.checked,
    status: s.status,
    freshness: s.freshness,
    freshnessOfAlive: (() => {
      const out = { fresh: 0, caution: 0, old: 0, unknown: 0 };
      for (const r of records) if (r.status === 'alive' && out[r.freshness] !== undefined) out[r.freshness] += 1;
      return out;
    })(),
    risk: s.risk,
    needsAttention: s.needsAttention,
  };
}

function ledgerShape({ questions, categories, summary, freshnessOfAlive }) {
  return {
    checked: summary.checked,
    questions,
    categories,
    status: summary.status,
    freshness: summary.freshness,
    freshnessOfAlive,
    risk: summary.risk,
  };
}

function MethodAside({ compact = false }) {
  return (
    <aside className="method-aside" id="method">
      <div className="method-block">
        <h2>어떻게 실측하나</h2>
        <ol className="method-list">
          <li>
            <b>질문과 인용 URL.</b> GenRank.com API v2 주간 스냅샷(측정 주·질문·AI 6곳 응답·인용 URL)을 그대로 읽습니다.
          </li>
          <li>
            <b>실제 HTTP 요청.</b> 각 인용 URL에 실제 <span className="mono">GET</span> 요청을 보내 HTTP 코드·최종 주소·리다이렉트·페이지 제목을
            기록합니다. 404·410은 죽은 링크, 401·403·429·451은 접근 차단, 5초 무응답은 응답 없음으로 둡니다.
          </li>
          <li>
            <b>날짜는 페이지가 실제로 말한 것만.</b> <span className="mono">article:published_time</span>·<span className="mono">article:modified_time</span>,
            JSON-LD <span className="mono">datePublished</span>·<span className="mono">dateModified</span>, URL 경로의 연/월/일,
            HTTP <span className="mono">Last-Modified</span> 순서로 읽습니다. 어디에도 없으면 지어내지 않고 ‘날짜 미상’으로 남깁니다.
          </li>
          <li>
            <b>유통기한.</b> 확인된 가장 최근 날짜가 6개월 이내면 최신, 6~18개월이면 주의, 18개월을 넘으면 오래됨입니다.
          </li>
        </ol>
      </div>
      <div className="method-block">
        <h2>한계와 정직 고지</h2>
        <p>
          봇 차단(403·429)이나 응답 없음은 페이지가 실제로 사라졌다는 뜻이 아니라 ‘이 검진 환경에서 확인하지 못했다’는 뜻입니다.
          로그인 벽·동적 렌더링 페이지는 날짜가 HTML에 없어 ‘날짜 미상’이 될 수 있습니다.
        </p>
        <p>
          이 페이지의 생존·유통기한 판정은 GeoScope가 실제 요청으로 계산한 값이며 GenRank.com의 공식 의견이 아닙니다. 질문·AI 응답·인용 URL은
          GenRank.com API v2 원문입니다.
        </p>
        {!compact && (
          <p className="method-links">
            <a href="https://www.genrank.com/api/v2/docs.md" target="_blank" rel="noopener noreferrer">
              GenRank.com API v2 문서 ↗
            </a>
            <br />
            <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
              GenRank.com 한국어 사이트 ↗
            </a>
          </p>
        )}
      </div>
    </aside>
  );
}

export function HomePage({ meta, summary, categories, initialUrl = '' }) {
  const week = meta?.latest_week_start || summary?.week_start || '—';
  const models = meta?.models || [];
  const totals = summary?.totals || {};
  const examples = summary?.examples || {};
  return (
    <main id="main">
      <section className="hero wrap" data-home-hero="1">
        <p className="kicker">AI 인용 출처 생존·유통기한 실측 검진 · 측정 주 {week}</p>
        <h1>
          AI 6곳이 추천 근거로 댄 출처,
          <br className="hero-br" />
          지금 살아 있고 최신 글인가요?
        </h1>
        <p className="dek">
          AI 추천을 믿고 사기 전에, 또는 AI가 인용할 글을 쓰기 전에 확인하는 실측 검진입니다. GenRank.com이 이번 주 한국어 질문{' '}
          {fmtNum(totals.questions)}개로 받은 AI 6곳{models.length ? `(${models.map((m) => m.name).join(', ')})` : ''}의 추천 답변에서 인용된 URL{' '}
          <b>{fmtNum(totals.uniqueUrls)}개</b>를 실제 HTTP로 호출해 생존 상태와 발행·수정일을 확인했습니다.
        </p>
        <UrlChecker initialUrl={initialUrl} />
      </section>

      <div className="wrap">
        <SummaryLedger summary={summary} week={week} checkedAt={summary?.checkedAt} />
      </div>

      <div className="wrap home-columns">
        <div className="home-main">
          <section className="editorial-section" data-section="old-examples">
            <div className="section-head">
              <h2>AI가 추천 근거로 댄 가장 오래된 페이지</h2>
              <p className="section-note">실제 HTTP 응답에서 확인된 발행·수정일 기준. 오래된 날짜일수록 위로 정렬했습니다.</p>
            </div>
            <ExampleList items={examples.old} kind="old" />
          </section>

          <section className="editorial-section" data-section="dead-examples">
            <div className="section-head">
              <h2>이미 죽은 링크</h2>
              <p className="section-note">실제 요청에서 HTTP 404 또는 410을 돌려준 인용 URL입니다.</p>
            </div>
            <ExampleList items={examples.dead} kind="dead" />
          </section>

          <section className="editorial-section" data-section="blocked-examples">
            <div className="section-head">
              <h2>접근이 막힌 인용</h2>
              <p className="section-note">봇 차단·로그인 벽으로 응답을 읽지 못한 대표 URL입니다. ‘사라졌다’가 아니라 ‘확인하지 못했다’로 표시합니다.</p>
            </div>
            <ExampleList items={examples.blocked} kind="blocked" />
          </section>

          <section className="editorial-section" data-section="categories">
            <div className="section-head">
              <h2>카테고리별 인용 검진</h2>
              <p className="section-note">42개 카테고리 · 166개 질문. 카테고리 이름을 누르면 그 안의 질문과 인용 URL 전체 검진표가 열립니다.</p>
            </div>
            <DirectoryTable categories={categories} />
          </section>
        </div>
        <div className="home-side">
          <MethodAside />
          <div className="method-block criteria-block">
            <h2>유통기한 판독 기준</h2>
            <table className="data-table criteria-table">
              <tbody>
                <tr>
                  <th scope="row">
                    <Mark tone="ok">최신</Mark>
                  </th>
                  <td>확인된 최근 날짜가 6개월 이내 (183일)</td>
                </tr>
                <tr>
                  <th scope="row">
                    <Mark tone="warn">주의</Mark>
                  </th>
                  <td>6~18개월 (548일 이내)</td>
                </tr>
                <tr>
                  <th scope="row">
                    <Mark tone="bad">오래됨</Mark>
                  </th>
                  <td>18개월 초과</td>
                </tr>
                <tr>
                  <th scope="row">
                    <Mark tone="muted">날짜 미상</Mark>
                  </th>
                  <td>페이지·헤더·URL 어디에도 날짜 표기 없음</td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </main>
  );
}

export function CategoryPage({ detail, meta, categoryMeta }) {
  const [filter, setFilter] = useState('all');
  const occurrences = useMemo(() => buildCitationOccurrences(detail.questions), [detail.questions]);
  const allRows = useMemo(() => buildRowsForRecords(detail.records, occurrences, 'all'), [detail.records, occurrences]);
  const rows = useMemo(() => buildRowsForRecords(detail.records, occurrences, filter), [detail.records, occurrences, filter]);
  const summary = useMemo(() => detailSummary(detail), [detail]);
  const week = detail.week_start || meta?.latest_week_start;
  const questionCount = (detail.questions || []).length;
  const catUrl = GENRANK_CATEGORY_URL(detail.key);
  const ledger = ledgerShape({
    questions: questionCount,
    categories: 1,
    summary: { ...summary, checked: summary.checked },
    freshnessOfAlive: summary.freshnessOfAlive,
  });

  return (
    <main id="main">
      <div className="wrap page-head" data-page="category" data-category-key={detail.key}>
        <nav className="breadcrumb" aria-label="위치">
          <Link href="/">인용 유통기한</Link>
          <span> / </span>
          <span>{detail.group || '카테고리'}</span>
          <span> / </span>
          <span>{detail.name_ko}</span>
        </nav>
        <p className="kicker">카테고리 검진 · 측정 주 {week}</p>
        <h1>{detail.name_ko}</h1>
        {detail.name_en && <p className="subtitle-en">{detail.name_en}</p>}
        <p className="dek">
          GenRank.com이 이번 주 이 카테고리에서 AI 6곳에 던진 질문 {fmtNum(questionCount)}개의 답변에서 인용된 URL{' '}
          <b>{fmtNum(detail.summary.uniqueUrls)}개</b>를 실제 HTTP로 호출했습니다. 정상 응답 {fmtNum(summary.status.alive)}개, 죽은 링크{' '}
          {fmtNum(summary.status.dead)}개, 18개월 넘은 오래된 페이지 {fmtNum(summary.freshnessOfAlive.old)}개입니다.
        </p>
        <p className="head-links">
          {categoryMeta?.brands ? <span>GenRank 등재 브랜드 {fmtNum(categoryMeta.brands)}개 · </span> : null}
          <a href={catUrl} target="_blank" rel="noopener noreferrer">
            GenRank.com에서 이 카테고리 원본 보기 ↗
          </a>
          <span> · 실측 {fmtDateTime(detail.checkedAt)} KST</span>
        </p>
      </div>

      <div className="wrap">
        <SummaryLedger summary={ledger} week={week} checkedAt={detail.checkedAt} compact />
      </div>

      <div className="wrap page-body">
        <section className="editorial-section" data-section="category-citations">
          <div className="section-head">
            <h2>인용 URL 검진표</h2>
            <p className="section-note">위험한 인용(죽음·차단·오래됨)부터 먼저 보입니다. 필터로 좁히고, 검토 필요 목록을 Markdown·CSV로 복사하세요.</p>
          </div>
          <div className="toolbar">
            <FilterTabs records={Object.values(detail.records)} value={filter} onChange={setFilter} />
            <CopyActions rows={allRows} scopeLabel={`${displayText(detail.name_ko)} (${detail.key})`} />
          </div>
          <p className="result-count" data-result-count="1">
            현재 표시: <b>{fmtNum(rows.length)}</b> / {fmtNum(allRows.length)}개 URL · 검토 필요 {fmtNum(allRows.filter((r) => needsAttention(r.record)).length)}개
          </p>
          <CitationTable rows={rows} showQuestions showModels />
        </section>

        <section className="editorial-section" data-section="category-questions">
          <div className="section-head">
            <h2>이 카테고리의 질문</h2>
            <p className="section-note">질문을 누르면 AI 6곳별 인용 출처와 원문 응답 발췌를 함께 볼 수 있습니다.</p>
          </div>
          <QuestionTable questions={detail.questions} records={detail.records} />
        </section>

        <MethodAside compact />
      </div>
    </main>
  );
}

function excerptText(text, max = 240) {
  const cleaned = displayText(text)
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[*_`>#]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return cleaned.length > max ? `${cleaned.slice(0, max).trim()}…` : cleaned;
}

function modelNameFor(question, modelId) {
  return (question.models || []).find((m) => m.model_id === modelId)?.name || modelId;
}

function questionSummary(records) {
  return summarizeRecords(Object.values(records));
}

export function QuestionPage({ question, detail, categoryMeta, meta }) {
  const [filter, setFilter] = useState('all');
  const detailQuestion = useMemo(
    () => (detail.questions || []).find((q) => q.slug === question.slug) || { slug: question.slug, text: question.text, urls: [], models: [] },
    [detail.questions, question.slug, question.text],
  );
  const occurrences = useMemo(() => buildCitationOccurrences([detailQuestion]), [detailQuestion]);
  const recordMap = useMemo(() => {
    const out = {};
    for (const u of detailQuestion.urls || []) if (detail.records?.[u]) out[u] = detail.records[u];
    return out;
  }, [detailQuestion.urls, detail.records]);
  const allRows = useMemo(() => buildRowsForRecords(recordMap, occurrences, 'all'), [recordMap, occurrences]);
  const rows = useMemo(() => buildRowsForRecords(recordMap, occurrences, filter), [recordMap, occurrences, filter]);
  const summary = useMemo(() => questionSummary(recordMap), [recordMap]);
  const week = question.week_start || detail.week_start || meta?.latest_week_start;
  const aliveFresh = useMemo(() => {
    const out = { fresh: 0, caution: 0, old: 0, unknown: 0 };
    for (const r of Object.values(recordMap)) if (r.status === 'alive' && out[r.freshness] !== undefined) out[r.freshness] += 1;
    return out;
  }, [recordMap]);
  const ledger = ledgerShape({
    questions: 1,
    categories: 1,
    summary,
    freshnessOfAlive: aliveFresh,
  });

  const otherQuestions = (detail.questions || []).filter((q) => q.slug !== question.slug);

  return (
    <main id="main">
      <div className="wrap page-head" data-page="question" data-question-slug={question.slug}>
        <nav className="breadcrumb" aria-label="위치">
          <Link href="/">인용 유통기한</Link>
          <span> / </span>
          <Link href={`/c/${detail.key}/`}>{detail.name_ko}</Link>
          <span> / </span>
          <span>질문</span>
        </nav>
        <p className="kicker">질문 검진 · {detail.name_ko} · 측정 주 {week}</p>
        <h1>“{displayText(question.text)}”</h1>
        <p className="dek">
          AI 6곳의 답변에서 인용된 URL <b>{fmtNum(detailQuestion.urls.length)}개</b>를 실제 HTTP로 호출했습니다. 정상 응답{' '}
          {fmtNum(summary.status.alive)}개 · 죽은 링크 {fmtNum(summary.status.dead)}개 · 오래됨(18개월+) {fmtNum(aliveFresh.old)}개 · 최신(6개월 이내){' '}
          {fmtNum(aliveFresh.fresh)}개 · 날짜 미상 {fmtNum(aliveFresh.unknown)}개.
        </p>
        <p className="head-links">
          <a href={GENRANK_QUESTION_URL(question.slug)} target="_blank" rel="noopener noreferrer">
            GenRank.com에서 이 질문의 AI 6곳 응답 원문 보기 ↗
          </a>
          <span> · 실측 {fmtDateTime(detail.checkedAt)} KST</span>
        </p>
      </div>

      <div className="wrap">
        <SummaryLedger summary={ledger} week={week} checkedAt={detail.checkedAt} compact />
      </div>

      <div className="wrap page-body">
        <section className="editorial-section" data-section="question-citations">
          <div className="section-head">
            <h2>인용 URL 검진표</h2>
            <p className="section-note">위험한 인용(죽음·차단·오래됨)부터 먼저 보입니다. 이 질문에서 교체·갱신할 URL만 복사해 작업 목록으로 쓸 수 있습니다.</p>
          </div>
          <div className="toolbar">
            <FilterTabs records={Object.values(recordMap)} value={filter} onChange={setFilter} />
            <CopyActions rows={allRows} scopeLabel={`${displayText(question.text)} (${question.slug})`} />
          </div>
          <p className="result-count" data-result-count="1">
            현재 표시: <b>{fmtNum(rows.length)}</b> / {fmtNum(allRows.length)}개 URL · 검토 필요 {fmtNum(allRows.filter((r) => needsAttention(r.record)).length)}개
          </p>
          <CitationTable rows={rows} showQuestions={false} showModels />
        </section>

        <section className="editorial-section" data-section="question-models">
          <div className="section-head">
            <h2>AI 6곳별 인용 출처</h2>
            <p className="section-note">각 AI가 실제로 어떤 URL을 근거로 댔는지, 그 URL이 지금 어떤 상태인지 나란히 봅니다.</p>
          </div>
          <div className="model-sections">
            {(question.responses || []).map((resp) => {
              const mName = resp.name || modelNameFor(question, resp.model_id);
              const cites = (resp.citations || []).filter((c) => matchesFilter(detail.records?.[c.url], filter) || filter === 'all');
              const allCites = resp.citations || [];
              const statusCounts = summarizeRecords(allCites.map((c) => detail.records?.[c.url]).filter(Boolean));
              return (
                <article className="model-section" key={resp.model_id} data-model-id={resp.model_id}>
                  <header className="model-head">
                    <h3>{mName}</h3>
                    <span className="model-meta">
                      인용 {fmtNum(allCites.length)}개 · 정상 {fmtNum(statusCounts.status.alive)} · 오래됨 {fmtNum(statusCounts.freshness.old)} · 죽음·차단{' '}
                      {fmtNum(statusCounts.status.dead + statusCounts.status.blocked + statusCounts.status.timeout + statusCounts.status.error)}
                    </span>
                  </header>
                  {resp.response_text && (
                    <details className="response-details">
                      <summary>원문 응답 발췌 보기</summary>
                      <p className="response-excerpt">{excerptText(resp.response_text)}</p>
                    </details>
                  )}
                  {cites.length === 0 ? (
                    <p className="empty-note">{filter === 'all' ? '이 응답에는 인용 URL이 없습니다.' : '이 필터에 맞는 인용 URL이 없습니다.'}</p>
                  ) : (
                    <ul className="model-citations">
                      {cites.map((c) => {
                        const r = detail.records?.[c.url];
                        if (!r) return null;
                        return (
                          <li key={`${resp.model_id}-${c.url}`} data-citation-url={c.url} data-status={r.status} data-freshness={r.freshness}>
                            <div className="model-cite-line">
                              <StatusMark record={r} />
                              <FreshMark record={r} />
                              {r.effectiveDate ? (
                                <span className="cell-sub">
                                  {fmtDate(r.effectiveDate)} · {ageLabel(r.ageMonths)} 전 · {basisLabel(r.dateBasis)}
                                </span>
                              ) : (
                                <span className="cell-sub">날짜 미상</span>
                              )}
                            </div>
                            <a href={safeHttpUrl(r.finalUrl || r.url)} target="_blank" rel="noopener noreferrer" className="source-url mono">
                              {r.finalUrl || r.url}
                            </a>
                            {r.pageTitle && <p className="source-title">{displayText(r.pageTitle)}</p>}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </article>
              );
            })}
          </div>
        </section>

        {otherQuestions.length > 0 && (
          <section className="editorial-section" data-section="other-questions">
            <div className="section-head">
              <h2>같은 카테고리의 다른 질문</h2>
            </div>
            <QuestionTable questions={otherQuestions} records={detail.records} />
          </section>
        )}

        <MethodAside compact />
      </div>
    </main>
  );
}

export function NotFoundPage({ path }) {
  return (
    <main id="main" className="wrap notfound">
      <p className="kicker">404 · 찾을 수 없습니다</p>
      <h1>이 주소의 검진표가 없습니다</h1>
      <p className="dek">
        요청한 경로 <span className="mono">{path || '/'}</span>는 이번 실측 스냅샷(42개 카테고리·166개 질문)에 없습니다.
      </p>
      <p>
        <Link href="/" className="btn btn-solid">
          인용 유통기한 홈으로
        </Link>
      </p>
    </main>
  );
}
