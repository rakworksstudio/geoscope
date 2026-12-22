import React, { useEffect, useMemo, useRef, useState } from 'react';
import { loadCategory, loadIndex, loadSources, loadQuestionsManifest, loadQuestions, loadGlobal, loadGlobalIndex } from '../lib/data.js';
import { useAsync, categoryHash } from '../lib/hooks.js';
import { useLiveSnapshot } from '../lib/live.js';
import { matrixAnalytics, citationsAnalytics, momentumAnalytics, historyAnalytics, graphAnalytics, findBrand } from '../lib/metrics.js';
import { buildGlobalGap } from '../lib/globalCompare.js';
import { fmtInt, safeHttpUrl } from '../lib/format.js';
import { LoadingPanel, ErrorBox, SourceBadge } from './common.jsx';
import CategoryPreview from './CategoryPreview.jsx';
import DiagTab from './DiagTab.jsx';
import DuelTab from './DuelTab.jsx';
import BrandTab from './BrandTab.jsx';

// GeoScope v6 — three clear flows instead of five crowded tabs.
const TABS = [
  { id: 'diag', num: '1', label: '핵심 진단', sub: '결론 · 출처 · AI 비교' },
  { id: 'duel', num: '2', label: 'AI 원문 대질', sub: 'AI 6곳 실제 답변' },
  { id: 'brand', num: '3', label: '내 브랜드 리포트', sub: '우리 브랜드 성적표' },
];

export default function CategoryPage({ route, go, meta }) {
  const { key } = route;
  const live = useLiveSnapshot();
  const liveMode = live.mode === 'live';
  const tab = TABS.some((t) => t.id === route.tab) ? route.tab : 'diag';
  const snapState = useAsync(() => loadCategory(key), [key]);
  const indexState = useAsync(() => loadIndex(), []);
  const sourcesState = useAsync(() => loadSources(), []);
  // Raw-answer backdata: a tiny manifest (key/name/question_count) decides whether this
  // category has an offline duel snapshot. The full questions_index.json (stats for every
  // question) is no longer fetched on every category page — only the per-category file.
  const qManifestState = useAsync(() => loadQuestionsManifest(), []);
  const qManifest = qManifestState.status === 'success' ? qManifestState.data : null;
  // Live mode builds raw answers for ANY category from /categories/{key}/questions +
  // /questions/results, so every category has duel material there. Static mode uses the
  // categories collected in public/data/questions/*.json.
  const hasBackdata = liveMode || !!qManifest?.categories?.some((c) => c.key === key);
  const qState = useAsync(() => (hasBackdata ? loadQuestions(key) : Promise.resolve(null)), [key, hasBackdata]);
  const qdoc = hasBackdata && qState.status === 'success' ? qState.data : null;
  // Global (language=en) index for the compact "한국 vs 글로벌 AI 갭" panel.
  const globalIndexState = useAsync(() => loadGlobalIndex(), []);
  const globalDocState = useAsync(() => loadGlobal(key), [key, liveMode]);

  const [questionSlug, setQuestionSlug] = useState(route.question || null);
  useEffect(() => {
    setQuestionSlug(route.question || null);
  }, [route.question, key]);

  const snap = snapState.status === 'success' ? snapState.data : null;
  const indexDoc = indexState.status === 'success' ? indexState.data : null;
  const sourcesDoc = sourcesState.status === 'success' ? sourcesState.data : null;
  const globalIndex = globalIndexState.status === 'success' ? globalIndexState.data : null;
  const globalDoc = globalDocState.status === 'success' ? globalDocState.data : null;

  const analytics = useMemo(() => {
    if (!snap) return null;
    const matrix = matrixAnalytics(snap);
    const citations = citationsAnalytics(snap, sourcesDoc);
    const momentum = momentumAnalytics(snap);
    const history = historyAnalytics(snap);
    const graph = graphAnalytics(snap);
    const defaultSlug = matrix.rows[0]?.slug || momentum.leader?.slug || null;
    return { matrix, citations, momentum, history, graph, defaultSlug };
  }, [snap, sourcesDoc]);

  const brandSlug = route.brand || analytics?.defaultSlug || null;
  const brand = useMemo(() => {
    if (!snap || !analytics) return null;
    return findBrand({ snap, ...analytics }, brandSlug);
  }, [snap, analytics, brandSlug]);

  const globalGap = useMemo(() => (snap && globalDoc ? buildGlobalGap(snap, globalDoc) : null), [snap, globalDoc]);

  const categoryUrl =
    safeHttpUrl(snap?.source?.category_url) || `https://www.genrank.com/ko-kr/c/${encodeURIComponent(key)}`;

  const goTab = (nextTab) => {
    go(categoryHash({ key, tab: nextTab, brand: route.brand || undefined }));
  };
  const tabRefs = useRef({});
  const onTabKeyDown = (e, idx) => {
    let next = null;
    if (e.key === 'ArrowRight') next = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    if (next != null) {
      e.preventDefault();
      const id = TABS[next].id;
      goTab(id);
      // 탭 전환 후 포커스를 이동해 키보드로 계속 탐색할 수 있게 한다.
      setTimeout(() => tabRefs.current[id]?.focus(), 0);
    }
  };
  const selectStay = (slug) => {
    go(categoryHash({ key, tab, brand: slug }));
  };
  const selectAndOpen = (slug) => {
    go(categoryHash({ key, tab: 'brand', brand: slug }));
  };
  // Switch questions inside the duel tab without a scroll-jump: keep the hash shareable
  // (history.replaceState) and let local state drive the panel.
  const selectQuestion = (slug) => {
    setQuestionSlug(slug);
    const nextHash = categoryHash({ key, tab: 'duel', brand: route.brand || undefined, question: slug });
    if (window.location.hash !== nextHash) window.history.replaceState(null, '', nextHash);
  };

  // ---- loading ----
  if (snapState.status === 'loading' && !snap) {
    return (
      <main id="main">
        <div className="container">
          <div className="crumb">
            <a href="#/">← 카테고리 목록</a>
          </div>
          <div className="v9-conclusion v9c-skeleton" aria-busy="true" aria-label="이번 주 결론 불러오는 중">
            <div className="skeleton skeleton-line" style={{ width: '20%', height: 12 }} />
            <div className="skeleton skeleton-line" style={{ width: '86%', height: 26, marginTop: 14 }} />
            <div className="skeleton skeleton-line" style={{ width: '60%', height: 26, marginTop: 8 }} />
            <div className="v9c-sk-facts">
              {[0, 1, 2, 3].map((i) => (
                <div key={i}>
                  <div className="skeleton skeleton-line" style={{ width: '40%', height: 10 }} />
                  <div className="skeleton skeleton-line" style={{ width: '85%', height: 14, marginTop: 8 }} />
                </div>
              ))}
            </div>
          </div>
          <div className="v9-evidence" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <div key={i} className="v9-ev v9-ev-skeleton">
                <div className="skeleton skeleton-line" style={{ width: '30%', height: 11 }} />
                <div className="skeleton skeleton-line" style={{ width: '75%', height: 18, marginTop: 12 }} />
                <div className="skeleton skeleton-line" style={{ width: '92%' }} />
                <div className="skeleton skeleton-line" style={{ width: '60%' }} />
              </div>
            ))}
          </div>
        </div>
      </main>
    );
  }

  // ---- 404 snapshot: known category (preview) or unknown ----
  if (snapState.status === 'error' && snapState.error?.status === 404) {
    if (indexState.status === 'loading') {
      return (
        <main id="main">
          <div className="container">
            <LoadingPanel lines={3} />
          </div>
        </main>
      );
    }
    if (indexState.status === 'error') {
      return (
        <main id="main">
          <div className="container">
            <ErrorBox error={indexState.error} onRetry={indexState.reload} />
          </div>
        </main>
      );
    }
    const cat = indexDoc?.categories?.find((c) => c.key === key);
    if (cat) {
      const byKey = new Map((indexDoc.categories || []).map((c) => [c.key, c]));
      let root = cat;
      let guard = 0;
      while (root && root.level > 1 && root.parent_key && guard < 5) {
        root = byKey.get(root.parent_key) || root;
        guard += 1;
      }
      return (
        <main id="main">
          <div className="container">
            <CategoryPreview cat={cat} rootName={root && root.key !== cat.key ? root.name_ko : null} meta={meta} />
          </div>
        </main>
      );
    }
    return (
      <main id="main">
        <div className="container">
          <div className="state-box" data-notfound="1">
            <h2>카테고리를 찾을 수 없습니다</h2>
            <p>
              key가 <code>{key}</code>인 카테고리가 GenRank.com 한국어 인덱스(622개)와 GeoScope 스냅샷 어디에도 없습니다. 주소를 확인하거나 카테고리 목록에서 다시 선택해 주세요.
            </p>
            <a className="btn primary" href="#/">
              카테고리 목록으로
            </a>
          </div>
        </div>
      </main>
    );
  }

  if (snapState.status === 'error') {
    return (
      <main id="main">
        <div className="container">
          <div className="crumb">
            <a href="#/">← 카테고리 목록</a>
          </div>
          <ErrorBox error={snapState.error} onRetry={snapState.reload} title="카테고리 스냅샷을 불러오지 못했습니다" />
        </div>
      </main>
    );
  }

  if (!snap || !analytics) {
    return (
      <main id="main">
        <div className="container">
          <LoadingPanel lines={4} />
        </div>
      </main>
    );
  }

  const catInfo = indexDoc?.categories?.find((c) => c.key === key) || meta?.curated?.find((c) => c.key === key) || null;
  const { matrix, citations, momentum, history, graph } = analytics;
  const week = snap.week_start;
  // v7 — 헤더의 둥근 메타 칩 7~8개를 단정한 1줄 메타 텍스트로 압축.
  const metaLine = [snap.group, catInfo ? `${fmtInt(catInfo.brands)}개 브랜드` : null, catInfo ? `질문 ${fmtInt(catInfo.questions)}개` : null, `방법론 v${snap.methodology_version}`]
    .filter(Boolean)
    .join(' · ');

  return (
    <main id="main">
      <div className="container">
        <section className="cat-head v9-cat-head">
          <div className="crumb">
            <a href="#/">← 카테고리 목록</a>
            <span>/</span>
            <span>{snap.group}</span>
            <span>/</span>
            <span>{snap.name_ko}</span>
          </div>
          <div className="cat-title-row">
            <div className="cat-title-main">
              <h1>{snap.name_ko}</h1>
              <span className="cat-en">{snap.name_en}</span>
            </div>
            <div className="cat-head-right">
              <SourceBadge week={week} href={categoryUrl} />
              <a className="btn" href={categoryUrl} target="_blank" rel="noopener noreferrer">
                GenRank.com에서 보기 ↗
              </a>
            </div>
          </div>
          <p className="cat-meta-line" data-cat-meta="1">
            {metaLine}
            {liveMode && (
              <span className="cat-meta-live" data-meta-live="1">
                {' '}
                · <span className="live-dot" aria-hidden="true" /> 실시간 API
              </span>
            )}
          </p>
        </section>

        <nav className="tab-bar v6-tab-bar v9-tab-bar" role="tablist" aria-label="분석 탭">
          {TABS.map((t, i) => (
            <button
              key={t.id}
              ref={(el) => {
                tabRefs.current[t.id] = el;
              }}
              type="button"
              role="tab"
              id={`tab-${t.id}`}
              aria-selected={tab === t.id}
              aria-controls="tab-panel-active"
              tabIndex={tab === t.id ? 0 : -1}
              data-tab={t.id}
              className={`tab-btn ${tab === t.id ? 'active' : ''}`}
              onClick={() => goTab(t.id)}
              onKeyDown={(e) => onTabKeyDown(e, i)}
            >
              <span className="tab-num">{t.num}</span>
              <span className="tab-text">
                <span className="tab-label">{t.label}</span>
                <span className="tab-sub">{t.sub}</span>
              </span>
            </button>
          ))}
        </nav>

        {tab === 'diag' && (
          <DiagTab
            snap={snap}
            matrix={matrix}
            citations={citations}
            momentum={momentum}
            history={history}
            graph={graph}
            qdoc={qdoc}
            globalGap={globalGap}
            globalIndex={globalIndex}
            liveMode={liveMode}
            selectedBrand={brand}
            questionCount={catInfo?.questions ?? qdoc?.questions?.length ?? null}
            onSelectBrand={selectStay}
            onOpenBrand={selectAndOpen}
          />
        )}

        {tab === 'duel' && (
          <>
            {hasBackdata && qdoc && qdoc.questions?.length > 0 && (
              <DuelTab
                qdoc={qdoc}
                activeSlug={questionSlug}
                onSelectQuestion={selectQuestion}
                categoryUrl={categoryUrl}
                coverage={{ categories: qManifest?.totals?.categories ?? null, questions: qManifest?.totals?.questions ?? null }}
              />
            )}
            {hasBackdata && qdoc && qdoc.questions?.length === 0 && (
              <div className="state-box" data-empty-backdata="1" data-empty-backdata-live="1">
                <h2>이 카테고리에는 활성 질문이 없습니다</h2>
                <p>GenRank.com 질문 목록에 표시된 활성 질문이 없어 AI 6곳 원문 답변을 구성하지 못했습니다. 다른 카테고리를 선택하시거나 핵심 진단 탭에서 나머지 진단을 확인해 주세요.</p>
                <div className="bd-other-cats">
                  {qManifest?.categories?.map((c) => (
                    <a key={c.key} className="chip" href={categoryHash({ key: c.key, tab: 'duel' })}>
                      {c.name_ko}
                    </a>
                  ))}
                </div>
              </div>
            )}
            {hasBackdata && !qdoc && qState.status === 'error' && <ErrorBox error={qState.error} onRetry={qState.reload} title="원문 백데이터를 불러오지 못했습니다" />}
            {hasBackdata && !qdoc && qState.status !== 'error' && <LoadingPanel lines={4} />}
            {!hasBackdata && qManifest && (
              <div className="state-box" data-empty-backdata="1">
                <h2>이 카테고리는 원문 백데이터를 수집하지 않았습니다</h2>
                <p>
                  원문 답변 대질은 이번 주 정밀 진단 {meta?.synced_category_count ?? 42}개 카테고리 가운데 {qManifest.totals?.categories ?? '—'}개 카테고리 · 질문{' '}
                  {qManifest.totals?.questions ?? '—'}개의 AI 6곳 원문 답변을 수집했습니다. 아래 카테고리에서 실제 답변을 확인하실 수 있습니다.
                </p>
                <div className="bd-other-cats">
                  {qManifest.categories.map((c) => (
                    <a key={c.key} className="chip" href={categoryHash({ key: c.key, tab: 'duel' })}>
                      {c.name_ko}
                    </a>
                  ))}
                </div>
              </div>
            )}
            {!hasBackdata && !qManifest && qManifestState.status === 'error' && (
              <ErrorBox error={qManifestState.error} onRetry={qManifestState.reload} title="원문 백데이터 목록을 불러오지 못했습니다" />
            )}
            {!hasBackdata && !qManifest && qManifestState.status !== 'error' && <LoadingPanel lines={3} />}
          </>
        )}

        {tab === 'brand' && (
          <BrandTab
            snap={snap}
            matrix={matrix}
            momentum={momentum}
            history={history}
            graph={graph}
            brand={brand}
            brandSlug={brandSlug}
            onSelectBrand={selectStay}
            citations={citations}
          />
        )}

        <details className="fold page-notes" id="method-notes">
          <summary>
            <span className="fold-title">산출 기준 · 데이터 안내</span>
            <span className="fold-hint">
              측정 주 {week} · 방법론 v{snap.methodology_version} · 출처: GenRank.com
            </span>
          </summary>
          <div className="fold-body notes-body">
            <ul className="notes-list">
              <li>
                순위·점수·언급·답변·출처 응답 수 등 모든 원시 수치는{' '}
                <a href={categoryUrl} target="_blank" rel="noopener noreferrer">
                  GenRank.com 카테고리 페이지
                </a>
                의 API v2 응답을 변형 없이 표시한 값입니다. 측정 주 {week} · 방법론 v{snap.methodology_version} · {snap.live ? '실시간 API 조회' : '스냅샷 동기화'}{' '}
                {snap.fetched_at?.replace('T', ' ').replace('Z', ' UTC')}.
              </li>
              <li>
                <b>AI끼리 의견 일치</b> = 100 − 상위 10개 브랜드의 AI 6곳 언급률 최대−최소 격차(%p) 평균(0~100). <b>편차</b> = 브랜드별 AI 6곳 언급률 최대−최소(%p). 히트맵 셀 배경이 진할수록 언급률이 높습니다.
              </li>
              <li>
                <b>출처 쏠림</b> = Σ(상위 20개 도메인 응답 점유율)² × 10,000. 수치가 클수록 소수 출처에 인용이 집중됩니다(2,500 이상 핵심 소수 출처 집중 · 1,500~2,500 한쪽 집중 · 1,500 미만 여러 곳 분산). 점유율은 상위 20개 도메인 응답 합({fmtInt(citations.totalDomainResponses)}건) 기준입니다.
              </li>
              <li>
                AI 6곳별 출처 유형 비중은 각 AI의 유형별 응답 수(GenRank.com <code>types[].by_model[].responses</code>)를 그 AI의 유형 합계로 나눈 값입니다. 응답 1건이 여러 유형의 도메인을 함께 인용하면 유형별 합계가 인용 답변 수보다 클 수 있습니다. ‘AI 6곳 중 몇 곳이 인용’은 해당 도메인을 인용한 AI 수(<code>models</code>, <code>by_model</code>)입니다.
              </li>
              <li>
                ‘같이 호명되는 브랜드’ 그래프는 최근 4주{graph.window?.from_week ? `(${graph.window.from_week} ~ ${graph.window.to_week})` : ''} 같은 답변에서 함께 언급된 상위 {graph.nodes.length}개 브랜드이며, 최소 {graph.minAnswers ?? 2}건 이상만 연결합니다. 주간 순위 추이는 주간 에디션 {history.weeks.length}개 기준, 상위 {history.cutoff || 10}위 이내인 주만 선으로 연결하고(10위 밖은 *), 방법론 대버전이 바뀐 지점은 선을 끊었습니다.
              </li>
              <li>
                <b>실전 액션팩</b>과 <b>내 브랜드 AI 성적표</b> 이미지의 모든 수치는 위 GenRank.com 원문 수치에서 계산했으며, 글 초안·제목 후보·체크리스트·카드 문구는 GeoScope가 규칙으로 구성한 참고 초안입니다. 글 초안은 화면에 원문 Markdown으로 뿌리지 않고, 상단 툴바의 복사·다운로드로만 내보냅니다. <b>한국 vs 글로벌 AI 갭</b>의 글로벌(영어) 수치는 GenRank.com API v2 <code>language=en</code> 응답(측정 주 {globalGap?.enWeek || '별도'} · 방법론 v{globalGap?.enMethodology || '—'})을 그대로 사용하며, 한국어 인덱스와 측정 주·방법론 버전이 다를 수 있습니다. 브랜드 대조는 언어별 표기 차이를 한영 별칭표와 이름 토큰 규칙으로 맞춘 GeoScope 자체 계산입니다.
              </li>
              <li>
                결론·오늘 할 일 문구와 브랜드 비교(경쟁사 대비 격차, 경쟁사 인용 출처 TOP 3)는 GenRank.com 원시 카운트와 위 계산에 GeoScope 규칙을 적용해 자동으로 만든 참고용 분석이며, GenRank.com의 공식 의견이 아닙니다.
              </li>
              {qdoc && qdoc.questions?.length > 0 && (
                <li>
                  <b>AI 원문 대질</b>(원문 백데이터) 탭은 GenRank.com API v2 <code>/questions/&#123;slug&#125;/results</code>에서 받은 질문 {qdoc.questions.length}개의 AI 6곳 원문 응답(응답 텍스트·언급 브랜드·인용 URL)을 그대로 보여줍니다. 카드에는 기본 3줄만 발췌하고 ‘전문 보기’로 전체 원문을 펼칩니다. 판결(합의됨 · 모델별 분열 · 핵심 출처 집중)은 GeoScope가 1순위 브랜드와 인용 도메인 집계로 계산한 값입니다.
                </li>
              )}
              <li>
                {snap.live
                  ? '지금은 실시간 API 모드입니다. 각 카테고리를 열 때 GenRank.com API v2에서 순위·매트릭스·인용·추이·그래프·질문 응답을 직접 호출하며, 응답은 주간 데이터 특성상 최대 24시간(s-maxage=86400, stale-while-revalidate=7일) 캐시됩니다. '
                  : '실시간 API를 연결하면 스냅샷 없이 GenRank.com API v2에서 바로 호출합니다. '}
                GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작(참가번호 0049) · GenRank.com과 별도로 운영되는 독립 서비스 · 한국어 카테고리 {meta?.category_count ?? 622}개 중 {snap.live ? '전체 실시간 조회 가능' : `${meta?.synced_category_count ?? 42}개 정밀 진단`} · 데이터 출처:{' '}
                <a href={categoryUrl} target="_blank" rel="noopener noreferrer">
                  출처: GenRank.com
                </a>
              </li>
            </ul>
          </div>
        </details>
      </div>
    </main>
  );
}
