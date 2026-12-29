import React, { useMemo, useState } from 'react';
import { Link } from './router.jsx';
import {
  CitationTable,
  CopyActions,
  DecodedUrl,
  DirectoryTable,
  ExampleList,
  FigureHead,
  FilterTabs,
  FreshMark,
  GenrankQuestionCards,
  GenrankSourceLinks,
  Mark,
  QuestionTable,
  SortSelect,
  StatusMark,
  SummaryLedger,
  UrlChecker,
  WorstCases,
} from './ui.jsx';
import { StackedBar, YearChart } from './charts.jsx';
import { GenrankLiveBar, LiveQuestionCheck, MyChecksPanel, SaveQuestionButton } from './live.jsx';
import {
  GENRANK_CATEGORY_URL,
  GENRANK_QUESTION_URL,
  GENRANK_SITE,
  ageLabel,
  ageLong,
  basisLabel,
  buildCitationOccurrences,
  buildRowsForRecords,
  deriveBuckets,
  displayText,
  downBreakdown,
  fmtDate,
  fmtDateTime,
  fmtNum,
  freshnessLabel,
  matchesFilter,
  needsAttention,
  pct,
  safeHttpUrl,
  summarizeRecords,
} from './format.js';

function MethodAside({ compact = false }) {
  return (
    <aside className="method-aside" id="method">
      <div className="method-block">
        <p className="eyebrow">METHOD</p>
        <h2>어떻게 실측하나</h2>
        <ol className="method-list">
          <li>
            <b>질문과 인용 URL.</b> GenRank.com API v2 주간 스냅샷(측정 주·질문·AI 6곳 응답·인용 URL)을 그대로 읽습니다.
          </li>
          <li>
            <b>실제 HTTP 요청.</b> 각 인용 URL에 실제 <span className="mono">GET</span> 요청을 보내 HTTP 코드·최종 주소·리다이렉트·페이지 제목을
            기록합니다. 404·410은 죽은 링크, 401·403·429·451은 접근 차단, HTTP 202 봇 확인 화면은 ‘확인 대기(봇 확인)’, 5초 무응답은 응답 없음으로 둡니다.
            GenRank.com 주소는 출처 사이트 자체라 요청을 보내지 않고 ‘검진 제외’로 분리합니다.
          </li>
          <li>
            <b>날짜는 페이지가 실제로 말한 것만.</b> JSON-LD <span className="mono">dateModified</span> → 메타 수정일(<span className="mono">article:modified_time</span> · <span className="mono">og:updated_time</span>) →
            JSON-LD·메타 발행일(<span className="mono">datePublished</span> · <span className="mono">article:published_time</span>) → URL 경로의 연/월/일 →
            HTTP <span className="mono">Last-Modified</span>(서버 출력 시각이라 최후 순위) 순서로 읽습니다. 네이버 블로그 글은
            <span className="mono"> PostView.naver</span>의 <span className="mono">se_publishDate</span>(모바일은 <span className="mono">blog_date</span>)에서 작성일을 읽습니다.
            어디에도 없으면 지어내지 않고 ‘날짜 미상’으로 남깁니다.
          </li>
          <li>
            <b>유통기한.</b> 확인된 가장 최근 날짜가 6개월(183일) 이내면 최신, 6~18개월(548일)이면 주의, 18개월을 넘으면 오래됨입니다.
          </li>
        </ol>
      </div>
      <div className="method-block">
        <p className="eyebrow">LIMITS</p>
        <h2>한계와 정직 고지</h2>
        <p>
          봇 차단(403·429)이나 응답 없음은 페이지가 실제로 사라졌다는 뜻이 아니라 ‘이 검진 환경에서 확인하지 못했다’는 뜻입니다. 로그인 벽·동적
          렌더링 페이지는 날짜가 HTML에 없어 ‘날짜 미상’이 될 수 있습니다.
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

function CriteriaBlock() {
  return (
    <div className="method-block criteria-block">
      <p className="eyebrow">KEY</p>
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
          <tr>
            <th scope="row">
              <span className="legend-inline">
                <span className="swatch b-dead" aria-hidden="true" /> 죽은 링크
              </span>
            </th>
            <td>실제 요청이 HTTP 404 · 410을 돌려줌</td>
          </tr>
          <tr>
            <th scope="row">
              <span className="legend-inline">
                <span className="swatch b-down" aria-hidden="true" /> 차단·확인 못 함
              </span>
            </th>
            <td>봇 차단(403·429 등) · 봇 확인 대기(HTTP 202) · 5초 무응답 · 네트워크 오류 — ‘확인하지 못함’</td>
          </tr>
          <tr>
            <th scope="row">
              <Mark tone="muted">검진 제외 (출처 사이트)</Mark>
            </th>
            <td>GenRank.com 주소는 출처 사이트 자체라 요청을 0회 보내고 집계에서 분리</td>
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function BriefList({ stats, examples, week }) {
  const oldest = examples?.old?.[0];
  const items = [
    {
      num: stats.pctOldOfDated,
      body: (
        <>
          날짜를 확인한 <b>{fmtNum(stats.datedAlive)}건</b> 중 <b>{fmtNum(stats.freshnessAlive.old)}건</b>은 18개월 넘은 옛 글
          {oldest ? ` — 가장 오래된 인용은 ${oldest.effectiveDate ? oldest.effectiveDate.slice(0, 4) : ''}년 ${hostOfSafe(oldest.url)}` : ''}.
        </>
      ),
    },
    {
      num: stats.pctDead,
      body: (
        <>
          실제 요청이 HTTP 404·410을 돌려준 <b>죽은 링크 {fmtNum(stats.status.dead || 0)}건</b> — 실측 {fmtNum(stats.total)}건 중.
        </>
      ),
    },
    {
      num: stats.pctDown,
      body: (
        <>
          <b>차단·확인 못 함 {fmtNum(stats.down)}건</b>은 페이지가 사라졌다는 뜻이 아니라 이 검진 환경에서 확인하지 못한 것
          ({downBreakdown(stats.status)}).
        </>
      ),
    },
  ];
  return (
    <aside className="hero-brief" aria-label={`측정 주 ${week || ''} 결론 세 가지`}>
      <p className="brief-label">측정 주 {week || '—'} 결론 세 가지</p>
      <ol className="brief-list">
        {items.map((it, i) => (
          <li key={i}>
            <span className="brief-num">{it.num}</span>
            <p className="brief-body">{it.body}</p>
          </li>
        ))}
      </ol>
    </aside>
  );
}

/** v12 headline: only what the re-measurement confirmed — unverified URLs are never counted as broken. */
export function headlineFor(stats) {
  return `AI가 추천 근거로 댄 인용, 날짜를 확인한 ${fmtNum(stats.datedAlive)}건 중 ${fmtNum(stats.freshnessAlive.old)}건(${stats.pctOldOfDated})은 18개월 넘은 옛 글`;
}

function hostOfSafe(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function HomePage({ meta, summary, categories, distribution, initialUrl = '', questions = [] }) {
  const week = meta?.latest_week_start || summary?.week_start || '—';
  const models = meta?.models || [];
  const totals = summary?.totals || {};
  const examples = summary?.examples || {};
  const stats = useMemo(() => deriveBuckets(summary), [summary]);
  const checkedAt = summary?.checkedAt;

  return (
    <main id="main" className="home">
      <section className="hero hero-top" data-home-hero="1">
        <div className="wrap-wide">
          <div className="dateline">
            <span className="dateline-issue">인용 유통기한 실측 · 제12호</span>
            <span className="dateline-meta">
              측정 주 <b className="mono">{week}</b> · 실측 <b className="mono">{fmtDateTime(checkedAt)}</b> KST · GenRank.com API v2 · 실제 HTTP GET{' '}
              {fmtNum(stats.total)}건
            </span>
          </div>
          <GenrankLiveBar kind="overview" snapshotWeek={week} />
          <GenrankSourceLinks className="gr-links-top" />
        </div>
      </section>

      <UrlChecker initialUrl={initialUrl} samples={distribution?.samples} questions={questions} />

      <MyChecksPanel />

      <GenrankQuestionCards examples={examples} />

      <section className="hero hero-report" data-home-report="1">
        <div className="wrap-wide">
          <div className="hero-lead">
            <p className="eyebrow eyebrow-accent">AI 인용 출처 생존·유통기한 실측 검진</p>
            <h1 className="hero-title">
              AI가 추천 근거로 댄 인용,
              <br className="br-d" />{' '}
              날짜를 확인한 {fmtNum(stats.datedAlive)}건 중 {fmtNum(stats.freshnessAlive.old)}건({stats.pctOldOfDated})은 18개월 넘은 옛 글
            </h1>
          </div>
          <div className="hero-grid">
            <div className="hero-lead-text">
              <p className="hero-standfirst">
                GenRank.com이 측정 주 {week} 한국어 질문 {fmtNum(totals.questions)}개로 받은 AI 6곳의 추천 답변에서 인용된 URL {fmtNum(stats.totalCollected)}개 중
                출처 사이트 GenRank.com {fmtNum(stats.excluded)}개를 빼고 <b>{fmtNum(stats.total)}개</b>를 실제 HTTP로 호출했습니다. 정상 응답 {fmtNum(stats.alive)}개 ·
                죽은 링크 {fmtNum(stats.status.dead || 0)}개 · 차단·확인 못 함 {fmtNum(stats.down)}개. 정상 응답 중 발행·수정일을 확인한 {fmtNum(stats.datedAlive)}개 가운데{' '}
                <b>{fmtNum(stats.freshnessAlive.old)}개({stats.pctOldOfDated})</b>가 18개월 넘은 옛 글이고, 살아 있는 {fmtNum(stats.alive)}개 중 {fmtNum(stats.freshnessAlive.unknown)}개({stats.pctUnknownOfAlive})는
                날짜를 확인할 수 없습니다.
              </p>
            </div>
            <BriefList stats={stats} examples={examples} week={week} />
          </div>

          <figure className="figure figure-dist">
            <FigureHead
              no="그림 1"
              title={`인용 ${fmtNum(stats.total)}건은 지금 어떤 상태인가`}
              meta={`실제 HTTP GET · 실측 ${fmtDateTime(checkedAt)} KST`}
            />
            <StackedBar stats={stats} periodLabel={`측정 주 ${week} · 실측 ${fmtDateTime(checkedAt)} KST`} />
            <p className="fig-source">
              출처: GenRank.com API v2 주간 스냅샷 · GeoScope 실제 HTTP GET {fmtNum(stats.total)}건. 분모는 출처 사이트(GenRank.com) {fmtNum(stats.excluded)}건을 빼고 실제로 검진한 인용 URL{' '}
              {fmtNum(stats.total)}건. ‘차단·확인 못 함’은 페이지가 사라졌다는 뜻이 아니라 이 검진 환경에서 확인하지 못했다는 뜻입니다.
            </p>
          </figure>

          <div className="hero-lower">
            <YearChart distribution={distribution} checkedAt={checkedAt} />
            <WorstCases examples={examples} />
          </div>
        </div>
      </section>

      <div className="wrap-wide">
        <SummaryLedger source={summary} week={week} checkedAt={checkedAt} questions={totals.questions} categories={totals.categories} />

        <section className="editorial-section" data-section="old-examples">
          <div className="section-head">
            <div>
              <p className="eyebrow">OLDEST CITATIONS</p>
              <h2>AI가 추천 근거로 댄 가장 오래된 페이지</h2>
            </div>
            <p className="section-note">실제 HTTP 응답에서 확인된 발행·수정일 기준. 오래된 날짜일수록 위로 정렬했습니다.</p>
          </div>
          <ExampleList items={examples.old} kind="old" />
        </section>

        <section className="editorial-section" data-section="dead-examples">
          <div className="section-head">
            <div>
              <p className="eyebrow">DEAD LINKS</p>
              <h2>이미 죽은 링크</h2>
            </div>
            <p className="section-note">실제 요청에서 HTTP 404 또는 410을 돌려준 인용 URL입니다.</p>
          </div>
          <ExampleList items={examples.dead} kind="dead" />
        </section>

        <section className="editorial-section" data-section="blocked-examples">
          <div className="section-head">
            <div>
              <p className="eyebrow">BLOCKED</p>
              <h2>접근이 막힌 인용</h2>
            </div>
            <p className="section-note">봇 차단·로그인 벽으로 응답을 읽지 못한 대표 URL입니다. ‘사라졌다’가 아니라 ‘확인하지 못했다’로 표시합니다.</p>
          </div>
          <ExampleList items={examples.blocked} kind="blocked" />
        </section>

        <section className="editorial-section" data-section="categories">
          <div className="section-head">
            <div>
              <p className="eyebrow">DIRECTORY · 42 CATEGORIES</p>
              <h2>카테고리별 인용 검진</h2>
            </div>
            <p className="section-note">42개 카테고리 · 166개 질문. 카테고리 이름을 누르면 그 안의 질문과 인용 URL 전체 검진표가 열립니다.</p>
          </div>
          <DirectoryTable categories={categories} />
        </section>

        <div className="home-method">
          <MethodAside />
          <CriteriaBlock />
        </div>
      </div>
    </main>
  );
}

export function CategoryPage({ detail, meta, categoryMeta }) {
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('risk');
  const occurrences = useMemo(() => buildCitationOccurrences(detail.questions), [detail.questions]);
  const records = useMemo(() => Object.values(detail.records || {}), [detail.records]);
  const stats = useMemo(() => deriveBuckets(records), [records]);
  const allRows = useMemo(() => buildRowsForRecords(detail.records, occurrences, 'all', null, 'risk'), [detail.records, occurrences]);
  const rows = useMemo(() => buildRowsForRecords(detail.records, occurrences, filter, null, sort), [detail.records, occurrences, filter, sort]);
  const week = detail.week_start || meta?.latest_week_start;
  const questionCount = (detail.questions || []).length;
  const catUrl = GENRANK_CATEGORY_URL(detail.key);
  const attention = allRows.filter((r) => needsAttention(r.record)).length;

  return (
    <main id="main" className="category-page">
      <div className="wrap-wide page-head" data-page="category" data-category-key={detail.key}>
        <nav className="breadcrumb" aria-label="위치">
          <Link href="/">인용 유통기한</Link>
          <span className="crumb-sep">/</span>
          <span>{detail.group || '카테고리'}</span>
          <span className="crumb-sep">/</span>
          <span className="crumb-here">{detail.name_ko}</span>
        </nav>
        <div className="page-head-grid">
          <div>
            <p className="eyebrow eyebrow-accent">카테고리 검진 · {detail.group} · 측정 주 {week}</p>
            <h1 className="page-title">{detail.name_ko}</h1>
            {detail.name_en && <p className="page-subtitle">{detail.name_en}</p>}
            <p className="page-dek">
              GenRank.com이 측정 주 {week} 이 카테고리에서 AI 6곳에 던진 질문 {fmtNum(questionCount)}개의 답변에서 인용된 URL{' '}
              <b>{fmtNum(detail.summary.uniqueUrls)}개</b> 중 출처 사이트 {fmtNum(stats.excluded)}개를 빼고 실제 HTTP로 호출했습니다. 정상 응답 {fmtNum(stats.status.alive)}개, 죽은 링크{' '}
              {fmtNum(stats.status.dead || 0)}개, 차단·확인 못 함 {fmtNum(stats.down)}개, 18개월 넘은 오래된 페이지 {fmtNum(stats.freshnessAlive.old)}개, 날짜 미상{' '}
              {fmtNum(stats.freshnessAlive.unknown)}개입니다.
            </p>
          </div>
          <aside className="page-facts">
            <p className="fact-line">
              <span>실측</span>
              <b className="mono">{fmtDateTime(detail.checkedAt)} KST</b>
            </p>
            {categoryMeta?.brands ? (
              <p className="fact-line">
                <span>GenRank 등재 브랜드</span>
                <b>{fmtNum(categoryMeta.brands)}개</b>
              </p>
            ) : null}
            <p className="fact-line">
              <span>위험 신호</span>
              <b>{pct(stats.risk, stats.total)} · {fmtNum(stats.risk)}건</b>
            </p>
            <p className="head-links">
              <a href={catUrl} target="_blank" rel="noopener noreferrer">
                GenRank.com에서 이 카테고리 원본 보기 ↗
              </a>
            </p>
          </aside>
        </div>
      </div>

      <div className="wrap-wide">
        <figure className="figure figure-dist figure-cat">
          <FigureHead
            no="그림 1"
            title={`${detail.name_ko} 인용 ${fmtNum(stats.total)}건의 구성`}
            meta={`실제 HTTP GET · 실측 ${fmtDateTime(detail.checkedAt)} KST`}
          />
          <StackedBar stats={stats} size="md" periodLabel={`측정 주 ${week} · 실측 ${fmtDateTime(detail.checkedAt)} KST`} />
        </figure>

        <SummaryLedger stats={stats} week={week} checkedAt={detail.checkedAt} compact questions={questionCount} categories={1} />

        <section className="editorial-section" data-section="category-citations">
          <div className="section-head">
            <div>
              <p className="eyebrow">CHECKLIST</p>
              <h2>인용 URL 검진표</h2>
            </div>
            <p className="section-note">위험한 인용(죽음·차단·오래됨)부터 먼저 보입니다. 필터로 좁히고, 검토 필요 목록을 Markdown·CSV로 복사하세요.</p>
          </div>
          <div className="toolbar">
            <FilterTabs records={records} value={filter} onChange={setFilter} panelId="category-citations-panel" />
            <div className="toolbar-right">
              <SortSelect value={sort} onChange={setSort} />
              <CopyActions rows={allRows} scopeLabel={`${displayText(detail.name_ko)} (${detail.key})`} />
            </div>
          </div>
          <p className="result-count" data-result-count="1">
            현재 표시: <b>{fmtNum(rows.length)}</b> / {fmtNum(allRows.length)}개 URL · 검토 필요 {fmtNum(attention)}개 · 정렬{' '}
            {sort === 'risk' ? '위험순' : sort === 'oldest' ? '오래된 날짜순' : '도메인 가나다순'}
          </p>
          <CitationTable rows={rows} showQuestions showModels panelId="category-citations-panel" labelledBy={`filter-tab-${filter}`} />
        </section>

        <section className="editorial-section" data-section="category-questions">
          <div className="section-head">
            <div>
              <p className="eyebrow">QUESTIONS</p>
              <h2>이 카테고리의 질문</h2>
            </div>
            <p className="section-note">질문을 누르면 AI 6곳별 인용 출처와 원문 응답 발췌를 함께 볼 수 있습니다.</p>
          </div>
          <QuestionTable questions={detail.questions} records={detail.records} />
        </section>

        <div className="page-method">
          <MethodAside compact />
          <CriteriaBlock />
        </div>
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

export function QuestionPage({ question, detail, categoryMeta, meta }) {
  const [filter, setFilter] = useState('all');
  const [sort, setSort] = useState('risk');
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
  const records = useMemo(() => Object.values(recordMap), [recordMap]);
  const stats = useMemo(() => deriveBuckets(records), [records]);
  const allRows = useMemo(() => buildRowsForRecords(recordMap, occurrences, 'all', null, 'risk'), [recordMap, occurrences]);
  const rows = useMemo(() => buildRowsForRecords(recordMap, occurrences, filter, null, sort), [recordMap, occurrences, filter, sort]);
  const week = question.week_start || detail.week_start || meta?.latest_week_start;
  const otherQuestions = (detail.questions || []).filter((q) => q.slug !== question.slug);
  const attention = allRows.filter((r) => needsAttention(r.record)).length;

  return (
    <main id="main" className="question-page">
      <div className="wrap-wide page-head" data-page="question" data-question-slug={question.slug}>
        <nav className="breadcrumb" aria-label="위치">
          <Link href="/">인용 유통기한</Link>
          <span className="crumb-sep">/</span>
          <Link href={`/c/${detail.key}/`}>{detail.name_ko}</Link>
          <span className="crumb-sep">/</span>
          <span className="crumb-here">질문</span>
        </nav>
        <div className="page-head-grid">
          <div>
            <p className="eyebrow eyebrow-accent">질문 검진 · {detail.name_ko} · 측정 주 {week}</p>
            <h1 className="page-title page-title-q">“{displayText(question.text)}”</h1>
            <p className="page-dek">
              AI 6곳의 답변에서 인용된 URL <b>{fmtNum(detailQuestion.urls.length)}개</b> 중 출처 사이트 {fmtNum(stats.excluded)}개를 빼고 실제 HTTP로 호출했습니다. 정상 응답{' '}
              {fmtNum(stats.status.alive)}개 · 죽은 링크 {fmtNum(stats.status.dead || 0)}개 · 차단·확인 못 함 {fmtNum(stats.down)}개 · 오래됨(18개월+) {fmtNum(stats.freshnessAlive.old)}개 · 최신(6개월
              이내) {fmtNum(stats.freshnessAlive.fresh)}개 · 날짜 미상 {fmtNum(stats.freshnessAlive.unknown)}개.
            </p>
          </div>
          <aside className="page-facts">
            <p className="fact-line">
              <span>실측</span>
              <b className="mono">{fmtDateTime(detail.checkedAt)} KST</b>
            </p>
            <p className="fact-line">
              <span>위험 신호</span>
              <b>{pct(stats.risk, stats.total)} · {fmtNum(stats.risk)}건</b>
            </p>
            <p className="head-links">
              <a href={GENRANK_QUESTION_URL(question.slug)} target="_blank" rel="noopener noreferrer">
                GenRank.com에서 이 질문의 AI 6곳 응답 원문 보기 ↗
              </a>
            </p>
            <SaveQuestionButton slug={question.slug} title={displayText(question.text)} />
          </aside>
        </div>
      </div>

      <div className="wrap-wide page-live">
        <GenrankLiveBar kind="question" slug={question.slug} snapshotWeek={week} />
      </div>

      <LiveQuestionCheck
        slug={question.slug}
        snapshotRecords={detail.records || {}}
        snapshotUrls={detailQuestion.urls || []}
        snapshotWeek={detail.week_start || meta?.latest_week_start || ''}
        snapshotCheckedAt={detail.checkedAt || ''}
      />

      <div className="wrap-wide">
        <figure className="figure figure-dist figure-cat">
          <FigureHead
            no="그림 1"
            title={`이 질문의 인용 ${fmtNum(stats.total)}건 구성`}
            meta={`실제 HTTP GET · 실측 ${fmtDateTime(detail.checkedAt)} KST`}
          />
          <StackedBar stats={stats} size="md" periodLabel={`측정 주 ${week} · 실측 ${fmtDateTime(detail.checkedAt)} KST`} />
        </figure>

        <SummaryLedger stats={stats} week={week} checkedAt={detail.checkedAt} compact questions={1} categories={1} />

        <section className="editorial-section" data-section="question-citations">
          <div className="section-head">
            <div>
              <p className="eyebrow">CHECKLIST</p>
              <h2>인용 URL 검진표</h2>
            </div>
            <p className="section-note">위험한 인용(죽음·차단·오래됨)부터 먼저 보입니다. 이 질문에서 교체·갱신할 URL만 복사해 작업 목록으로 쓸 수 있습니다.</p>
          </div>
          <div className="toolbar">
            <FilterTabs records={records} value={filter} onChange={setFilter} panelId="question-citations-panel" />
            <div className="toolbar-right">
              <SortSelect value={sort} onChange={setSort} />
              <CopyActions rows={allRows} scopeLabel={`${displayText(question.text)} (${question.slug})`} />
            </div>
          </div>
          <p className="result-count" data-result-count="1">
            현재 표시: <b>{fmtNum(rows.length)}</b> / {fmtNum(allRows.length)}개 URL · 검토 필요 {fmtNum(attention)}개
          </p>
          <CitationTable rows={rows} showQuestions={false} showModels panelId="question-citations-panel" labelledBy={`filter-tab-${filter}`} />
        </section>

        <section className="editorial-section" data-section="question-models">
          <div className="section-head">
            <div>
              <p className="eyebrow">AI SCORECARDS</p>
              <h2>AI 6곳별 인용 출처</h2>
            </div>
            <p className="section-note">각 AI가 실제로 어떤 URL을 근거로 댔는지, 그 URL이 지금 어떤 상태인지 나란히 봅니다.</p>
          </div>
          <div className="model-sections">
            {(question.responses || []).map((resp) => {
              const mName = resp.name || modelNameFor(question, resp.model_id);
              const allCites = resp.citations || [];
              const cites = allCites.filter((c) => matchesFilter(detail.records?.[c.url], filter) || filter === 'all');
              const statusCounts = summarizeRecords(allCites.map((c) => detail.records?.[c.url]).filter(Boolean));
              return (
                <article className="model-section" key={resp.model_id} data-model-id={resp.model_id}>
                  <header className="model-head">
                    <h3>{mName}</h3>
                    <dl className="model-stats">
                      <div>
                        <dt>인용</dt>
                        <dd>{fmtNum(allCites.length)}</dd>
                      </div>
                      <div>
                        <dt>정상</dt>
                        <dd>{fmtNum(statusCounts.status.alive)}</dd>
                      </div>
                      <div>
                        <dt>오래됨</dt>
                        <dd>{fmtNum(statusCounts.freshnessOfAlive.old)}</dd>
                      </div>
                      <div>
                        <dt>죽음·확인 못함</dt>
                        <dd>
                          {fmtNum(
                            statusCounts.status.dead +
                              statusCounts.status.blocked +
                              (statusCounts.status.challenge || 0) +
                              statusCounts.status.timeout +
                              statusCounts.status.error +
                              statusCounts.status.invalid,
                          )}
                        </dd>
                      </div>
                    </dl>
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
                                  {fmtDate(r.effectiveDate)} · {ageLong(r.ageMonths)} 전 · {basisLabel(r.dateBasis)}
                                </span>
                              ) : (
                                <span className="cell-sub">발행일 근거 없음</span>
                              )}
                            </div>
                            <DecodedUrl url={r.finalUrl || r.url} className="source-url" />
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
              <div>
                <p className="eyebrow">MORE QUESTIONS</p>
                <h2>같은 카테고리의 다른 질문</h2>
              </div>
            </div>
            <QuestionTable questions={otherQuestions} records={detail.records} />
          </section>
        )}

        <div className="page-method">
          <MethodAside compact />
        </div>
      </div>
    </main>
  );
}

export function NotFoundPage({ path }) {
  return (
    <main id="main" className="wrap-wide notfound">
      <p className="eyebrow eyebrow-accent">404 · 찾을 수 없습니다</p>
      <h1 className="page-title">이 주소의 검진표가 없습니다</h1>
      <p className="page-dek">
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
