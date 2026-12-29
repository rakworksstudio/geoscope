import React, { useEffect, useMemo, useState } from 'react';
import { Link } from './router.jsx';
import {
  CitationTable,
  CopyActions,
  DecodedUrl,
  DirectoryTable,
  EmptyState,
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
import { CategoryRadarTable, QuestionRadarBand, RadarHomeSection, RadarRow } from './radar.jsx';
import { questionRadar } from './radar.js';
import {
  GENRANK_CATEGORY_URL,
  GENRANK_CONTEST_URL,
  GENRANK_DOCS_URL,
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

export function HomePage({ meta, summary, categories, distribution, initialUrl = '', questions = [], radar = null }) {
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

      <UrlChecker initialUrl={initialUrl} samples={distribution?.samples} questions={questions} radar={radar} />

      <RadarHomeSection radar={radar} />

      <MyChecksPanel />

      <GenrankQuestionCards examples={examples} week={week} />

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
            <WorstCases examples={examples} week={week} />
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
          <ExampleList items={examples.old} kind="old" week={week} />
        </section>

        <section className="editorial-section" data-section="dead-examples">
          <div className="section-head">
            <div>
              <p className="eyebrow">DEAD LINKS</p>
              <h2>이미 죽은 링크</h2>
            </div>
            <p className="section-note">실제 요청에서 HTTP 404 또는 410을 돌려준 인용 URL입니다.</p>
          </div>
          <ExampleList items={examples.dead} kind="dead" week={week} />
        </section>

        <section className="editorial-section" data-section="blocked-examples">
          <div className="section-head">
            <div>
              <p className="eyebrow">BLOCKED</p>
              <h2>접근이 막힌 인용</h2>
            </div>
            <p className="section-note">봇 차단·로그인 벽으로 응답을 읽지 못한 대표 URL입니다. ‘사라졌다’가 아니라 ‘확인하지 못했다’로 표시합니다.</p>
          </div>
          <ExampleList items={examples.blocked} kind="blocked" week={week} />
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
          <CitationTable
            rows={rows}
            showQuestions
            showModels
            panelId="category-citations-panel"
            labelledBy={`filter-tab-${filter}`}
            onReset={() => setFilter('all')}
            sourceWeek={week}
            emptyTitle={`${detail.name_ko}에는 ‘${FILTER_NAMES[filter] || filter}’ 인용이 0건입니다`}
            emptyReason={`이 카테고리의 인용 URL ${fmtNum(allRows.length)}개 중 이 필터에 해당하는 주소가 없습니다. 필터를 ‘전체’로 넓히거나 빈자리 레이더에서 교체할 자리를 보세요.`}
          />
        </section>

        <section className="editorial-section" data-section="category-questions">
          <div className="section-head">
            <div>
              <p className="eyebrow">QUESTIONS</p>
              <h2>이 카테고리의 질문</h2>
            </div>
            <p className="section-note">질문을 누르면 AI 6곳별 인용 출처와 원문 응답 발췌를 함께 볼 수 있습니다.</p>
          </div>
          <QuestionTable questions={detail.questions} records={detail.records} week={week} />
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
  // v15: aiming band computed from the same measured snapshot (deterministic for SSR + hydration).
  const radar = useMemo(() => questionRadar(detailQuestion, detail), [detailQuestion, detail]);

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

      <QuestionRadarBand radar={radar} />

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
          <CitationTable
            rows={rows}
            showQuestions={false}
            showModels
            panelId="question-citations-panel"
            labelledBy={`filter-tab-${filter}`}
            onReset={() => setFilter('all')}
            sourceWeek={week}
            genrankHref={GENRANK_QUESTION_URL(question.slug)}
            emptyTitle={`이 질문에는 ‘${FILTER_NAMES[filter] || filter}’ 인용이 0건입니다`}
            emptyReason={`이 질문의 인용 URL ${fmtNum(allRows.length)}개 중 이 필터에 해당하는 주소가 없습니다. 필터를 ‘전체’로 넓히거나 빈자리 레이더에서 교체할 자리를 보세요.`}
          />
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
                    <p className="model-src" data-row-src="1">
                      측정 주 {week} ·{' '}
                      <a href={GENRANK_QUESTION_URL(question.slug)} target="_blank" rel="noopener noreferrer">
                        GenRank.com 질문 원문 ↗
                      </a>
                    </p>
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
            <QuestionTable questions={otherQuestions} records={detail.records} week={week} />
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
        요청한 경로 <span className="mono">{path || '/'}</span>는 이번 실측 스냅샷(42개 카테고리·166개 질문·빈자리 레이더)에 없습니다.
      </p>
      <p>
        <Link href="/" className="btn btn-solid">
          인용 유통기한 홈으로
        </Link>
      </p>
    </main>
  );
}

// ---------------------------------------------------------------------------
// v15 — /opportunities/ 「빈자리 레이더」: full rescue ranking, filter/search,
// category ranking, formula + source. Clear empty state when a filter has 0 rows.
// ---------------------------------------------------------------------------

const FILTER_NAMES = {
  all: '전체',
  risk: '낡거나 위험',
  fresh: '최신',
  caution: '주의',
  old: '오래됨',
  dead: '죽은 링크',
  down: '차단·확인 못함',
  unknown: '날짜 미상',
};

const RADAR_DIFFS = [
  ['all', '전체'],
  ['easy', '쉬움'],
  ['medium', '보통'],
  ['hard', '어려움'],
  ['none', '빈자리 없음'],
];

export function OpportunitiesPage({ opportunities, meta, initialQuery = '' }) {
  const opp = opportunities;
  const week = opp?.week_start || meta?.latest_week_start || '—';
  const [q, setQ] = useState('');
  const [group, setGroup] = useState('all');
  const [diff, setDiff] = useState('all');

  // ?q= is read after hydration (App) so the first client render matches the prerendered HTML.
  useEffect(() => {
    if (initialQuery) setQ(initialQuery);
  }, [initialQuery]);

  const groups = useMemo(() => [...new Set((opp?.questions || []).map((x) => x.group).filter(Boolean))], [opp]);
  const needle = q.trim().toLowerCase();
  const filtered = useMemo(() => {
    const list = opp?.questions || [];
    return list.filter((r) => {
      if (group !== 'all' && r.group !== group) return false;
      if (diff !== 'all' && (r.difficulty?.key || 'none') !== diff) return false;
      if (!needle) return true;
      const hay = `${r.text} ${r.categoryName} ${r.group} ${r.slug} ${(r.topDomains || []).map((d) => d.domain).join(' ')} ${(r.gapItems || []).map((g) => g.domain).join(' ')} ${(r.freshExamples || []).map((f) => f.domain).join(' ')}`.toLowerCase();
      return hay.includes(needle);
    });
  }, [opp, group, diff, needle]);
  if (!opp) return null;

  const hasFilter = !!needle || group !== 'all' || diff !== 'all';
  const resetFilters = () => {
    setQ('');
    setGroup('all');
    setDiff('all');
  };
  const t = opp.totals || {};
  const top = (opp.questions || []).slice(0, 3);
  const filteredGap = filtered.reduce((a, r) => a + r.gap, 0);

  const ledger = [
    { key: 'withGap', label: '빈자리 있는 질문', value: `${fmtNum(t.withGap)} / ${fmtNum(t.questions)}` , note: `빈자리 없음 ${fmtNum(t.noGap)}개 질문` },
    { key: 'gapSlots', label: '빈자리 합계 (질문별 인용)', value: fmtNum(t.gapSlots), note: `실측 인용 ${fmtNum(t.measuredSlots)}건 기준 · ${t.gapPctText}` },
    { key: 'dead', label: '죽은 링크 (HTTP 404·410)', value: fmtNum(t.uniqueDead), note: `질문별 ${fmtNum(t.deadSlots)}자리 · 고유 URL` },
    { key: 'err5xx', label: 'HTTP 5xx 오류', value: fmtNum(t.uniqueErr5xx), note: `질문별 ${fmtNum(t.err5xxSlots)}자리 · 고유 URL` },
    { key: 'old', label: '18개월+ 옛 글', value: fmtNum(t.uniqueOld), note: `질문별 ${fmtNum(t.oldSlots)}자리 · 고유 URL` },
    { key: 'diff', label: '탈환 난이도', value: `쉬움 ${fmtNum(t.easy)} · 보통 ${fmtNum(t.medium)}`, note: `어려움 ${fmtNum(t.hard)} · 빈자리 없음 ${fmtNum(t.noGap)}개 질문` },
  ];

  return (
    <main id="main" className="opportunities-page">
      <div className="wrap-wide page-head opp-head" data-page="opportunities" data-radar-total={t.gapSlots}>
        <nav className="breadcrumb" aria-label="위치">
          <Link href="/">인용 유통기한</Link>
          <span className="crumb-sep">/</span>
          <span className="crumb-here">빈자리 레이더</span>
        </nav>
        <div className="page-head-grid">
          <div>
            <p className="eyebrow eyebrow-accent">DEAD CITATION RESCUE · 빈자리 레이더 · 측정 주 {week}</p>
            <h1 className="page-title">빈자리 레이더 — AI가 아직 인용 중인 빈자리, 내 글이 들어갈 자리</h1>
            <p className="page-dek">
              GenRank.com API v2 질문 {fmtNum(t.questions)}개·실측 {fmtNum(t.uniqueMeasured)}개 인용 URL을 실제 HTTP로 검진한 결과, 질문 {fmtNum(t.questions)}개 중 <b>{fmtNum(t.withGap)}개</b>에 AI가 아직
              죽은 링크·HTTP 5xx·18개월 넘은 옛 글을 근거로 대는 <b>빈자리 {fmtNum(t.gapSlots)}자리</b>(질문별 인용 합계)가 있습니다. 빈자리가 많은 질문부터 순위를 보고, <b>탈환 브리프 복사</b>로 어떤
              제목·핵심 근거·발행일 신호를 써야 AI가 인용을 갈아탈지 받으세요.
            </p>
          </div>
          <aside className="page-facts">
            <p className="fact-line">
              <span>측정 주</span>
              <b className="mono">{week}</b>
            </p>
            <p className="fact-line">
              <span>실측</span>
              <b className="mono">{fmtDateTime(opp.checkedAt)} KST</b>
            </p>
            <p className="fact-line">
              <span>빈자리 (질문별)</span>
              <b>
                {fmtNum(t.gapSlots)}자리 · 질문 {fmtNum(t.withGap)}개
              </b>
            </p>
            <p className="fact-line">
              <span>죽은 링크 · HTTP 5xx</span>
              <b>
                {fmtNum(t.uniqueDead)} · {fmtNum(t.uniqueErr5xx)} (고유 URL)
              </b>
            </p>
            <p className="fact-line">
              <span>18개월+ 옛 글</span>
              <b>{fmtNum(t.uniqueOld)} (고유 URL)</b>
            </p>
            <p className="head-links">
              <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
                GenRank.com 질문 원문 목록 ↗
              </a>
            </p>
          </aside>
        </div>
      </div>

      <div className="wrap-wide page-live">
        <GenrankLiveBar kind="overview" snapshotWeek={week} />
      </div>

      <div className="wrap-wide">
        <section className="radar-totals" data-radar-totals="1" aria-label="빈자리 합계">
          <div className="section-head">
            <div>
              <p className="eyebrow">THE GAP LEDGER</p>
              <h2>이번 실측의 빈자리 숫자</h2>
            </div>
            <p className="section-note">
              측정 주 <span className="mono">{week}</span> · 실측 <span className="mono">{fmtDateTime(opp.checkedAt)}</span> KST · 지어낸 값 없이 확인된 HTTP 응답만 셉니다.
            </p>
          </div>
          <dl className="radar-total-list">
            {ledger.map((it) => (
              <div key={it.key} className="radar-total-item" data-gap-cell={it.key}>
                <dt>{it.label}</dt>
                <dd className="radar-total-value">{it.value}</dd>
                <dd className="radar-total-note">{it.note}</dd>
              </div>
            ))}
          </dl>
          <p className="radar-total-foot">
            빈자리 = 확인된 <b>죽은 링크(HTTP 404·410)</b> + <b>HTTP 5xx 오류</b> + <b>18개월 넘은 옛 글</b>(정상 응답이지만 만료). 차단(403·429)·봇 확인 대기(202)·무응답·검사 불가는 확인하지 못한 것이라
            빈자리로 세지 않습니다. ‘질문별 인용 합계’는 같은 URL이 여러 질문에 인용되면 질문마다 센 값이고, ‘고유 URL’은 실측 요약(실측 {fmtNum(t.uniqueMeasured)}개)과 같은 기준입니다.
          </p>
          <p className="radar-total-src" data-row-src="1">
            출처: GenRank.com API v2 · 측정 주 <span className="mono">{week}</span> ·{' '}
            <a href={GENRANK_DOCS_URL} target="_blank" rel="noopener noreferrer">
              API v2 문서 ↗
            </a>{' '}
            ·{' '}
            <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
              GenRank.com ↗
            </a>
          </p>
        </section>

        <section className="editorial-section radar-board" data-section="radar-board" aria-labelledby="radar-board-title">
          <div className="section-head">
            <div>
              <p className="eyebrow">RESCUE RANKING · {fmtNum(opp.questions.length)} QUESTIONS</p>
              <h2 id="radar-board-title">인용 교체 빈자리 순위</h2>
            </div>
            <p className="section-note">죽은 링크·HTTP 5xx·18개월+ 옛 글이 몰린 질문부터 정렬했습니다. 각 행 옆의 ‘탈환 브리프 복사’는 제목·핵심 근거·발행일 신호를 클립보드로 복사합니다.</p>
          </div>
          <form className="radar-controls" data-radar-controls="1" onSubmit={(e) => e.preventDefault()} aria-label="빈자리 순위 필터">
            <div className="radar-search-field">
              <label htmlFor="radar-search-input" className="sr-only">
                질문·도메인 검색
              </label>
              <input
                id="radar-search-input"
                type="search"
                data-radar-search="1"
                placeholder="질문·카테고리·도메인 검색 (예: 유산균, 호텔, blog.naver.com)"
                autoComplete="off"
                spellCheck="false"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
              {q ? (
                <button type="button" className="btn btn-line btn-small" data-radar-search-clear="1" onClick={() => setQ('')}>
                  지우기
                </button>
              ) : null}
            </div>
            <div className="filter-tabs radar-diff-tabs" role="group" aria-label="탈환 난이도">
              {RADAR_DIFFS.map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={`filter-tab ${diff === k ? 'is-active' : ''}`}
                  aria-pressed={diff === k}
                  data-radar-diff={k}
                  onClick={() => setDiff(k)}
                >
                  {label}{' '}
                  <span className="tab-count">
                    {k === 'all' ? fmtNum(opp.questions.length) : fmtNum((opp.questions || []).filter((r) => (r.difficulty?.key || 'none') === k).length)}
                  </span>
                </button>
              ))}
            </div>
            <label className="sort-select">
              <span className="sort-label">분야</span>
              <select data-radar-group="1" value={group} onChange={(e) => setGroup(e.target.value)} aria-label="분야 필터">
                <option value="all">전체 분야</option>
                {groups.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
          </form>
          <p className="result-count" data-radar-count="1">
            표시 <b>{fmtNum(filtered.length)}</b> / {fmtNum(opp.questions.length)}개 질문 · 빈자리 합계 <b>{fmtNum(filteredGap)}</b>자리{hasFilter ? ' · 필터 적용 중' : ''}
          </p>
          {filtered.length > 0 ? (
            <ol className="radar-list radar-list-full" data-radar-list="1" aria-label="빈자리 순위">
              {filtered.map((r) => (
                <RadarRow key={r.slug} radar={r} />
              ))}
            </ol>
          ) : (
            <EmptyState
              kind="radar-filter"
              data-radar-empty="1"
              title="조건에 맞는 빈자리 질문이 없습니다"
              reason={`질문 ${fmtNum(opp.questions.length)}개 중 검색어${needle ? ` “${q.trim()}”` : ''}${diff !== 'all' ? ` · 난이도 ${RADAR_DIFFS.find(([k]) => k === diff)?.[1] || diff}` : ''}${group !== 'all' ? ` · 분야 ${group}` : ''}에 맞는 질문이 0개입니다. 필터를 넓히거나 아래 빈자리 상위 질문으로 이동하세요.`}
            >
              <button type="button" className="btn btn-solid btn-small" data-radar-reset="1" onClick={resetFilters}>
                필터 초기화 — 전체 {fmtNum(opp.questions.length)}개 보기
              </button>
              {top.map((r) => (
                <Link key={r.slug} href={`/q/${r.slug}/`} className="empty-chip" data-empty-recommend={r.slug}>
                  {displayText(r.text)}
                </Link>
              ))}
            </EmptyState>
          )}
        </section>

        <section className="editorial-section" data-section="radar-categories">
          <div className="section-head">
            <div>
              <p className="eyebrow">CATEGORY RESCUE RANKING · 42 CATEGORIES</p>
              <h2>카테고리별 빈자리 순위</h2>
            </div>
            <p className="section-note">42개 카테고리를 빈자리 수(죽은 링크·HTTP 5xx·18개월+ 옛 글) 순으로 정렬했습니다. 카테고리 이름을 누르면 전체 인용 검진표가 열립니다.</p>
          </div>
          <CategoryRadarTable categoryRank={opp.categoryRank} />
        </section>

        <div className="home-method radar-method">
          <aside className="method-aside" data-radar-method="1">
            <div className="method-block">
              <p className="eyebrow">FORMULA</p>
              <h2>빈자리와 탈환 난이도 산식</h2>
              <ol className="method-list">
                <li>
                  <b>빈자리 = 확인된 것만.</b> 죽은 링크(실제 HTTP 404·410) + HTTP 5xx 오류 + 18개월 넘은 옛 글(정상 응답이지만 발행·수정일이 18개월 초과). 차단(403·429)·봇 확인 대기(202)·무응답·검사
                  불가는 ‘확인하지 못함’이라 빈자리로 세지 않습니다.
                </li>
                <li>
                  <b>탈환 난이도.</b> 쉬움 = 빈자리 3자리 이상 또는 인용의 25% 이상 · 보통 = 빈자리 2자리 이상 또는 10% 이상, 또는 죽은 링크·HTTP 5xx 있음 · 어려움 = 빈자리 1자리(18개월+ 옛
                  글)뿐이고 10% 미만 · 빈자리 없음 = 0.
                </li>
                <li>
                  <b>인용 수명 곡선.</b> 정상 응답 인용을 나이로 0–6개월(최신) · 6–12개월 · 12–18개월 · 18개월+(만료) · 날짜 미상으로 나눕니다. 12–18개월 인용은 6개월 안에 만료 구간에 들어갑니다.
                </li>
                <li>
                  <b>탈환 브리프.</b> 질문 문장·빈자리 근거 URL(인용 AI·HTTP·날짜 포함)·경쟁 도메인·이미 채택된 최신 인용을 그대로 넣고, 제목·핵심 근거·발행일 신호(JSON-LD datePublished·dateModified,
                  meta article:published_time·article:modified_time, URL 경로 날짜)를 붙입니다.
                </li>
              </ol>
            </div>
          </aside>
          <aside className="method-aside">
            <div className="method-block">
              <p className="eyebrow">SOURCE · WEEK</p>
              <h2>출처와 측정 주</h2>
              <p>
                질문·AI 6곳 응답·인용 URL은 GenRank.com API v2 주간 스냅샷(측정 주 <span className="mono">{week}</span>) 원문이고, 생존 상태·발행일·빈자리 판정은 GeoScope가 실제 HTTP GET으로 측정한
                값입니다. GenRank.com의 공식 의견이 아닙니다.
              </p>
              <p className="method-links">
                <a href={GENRANK_DOCS_URL} target="_blank" rel="noopener noreferrer">
                  GenRank.com API v2 문서 ↗
                </a>
                <br />
                <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
                  GenRank.com 한국어 사이트 ↗
                </a>
                <br />
                <a href={GENRANK_CONTEST_URL} target="_blank" rel="noopener noreferrer">
                  GenRank.com 개발·영상 공모전 2027 ↗
                </a>
              </p>
              <p>측정 주가 새로 나오면 질문 페이지의 라이브 검진(GenRank.com API v2 → 실제 HTTP → 유통기한)에서 최신 주 인용을 바로 확인할 수 있습니다.</p>
            </div>
          </aside>
        </div>
        <GenrankSourceLinks className="gr-links-bottom" />
      </div>
    </main>
  );
}
