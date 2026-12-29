import React, { useEffect, useMemo, useState } from 'react';
import { parseRoute, usePathRoute } from './v11/router.jsx';
import { loadAuditCategories, loadAuditSummary, loadCategoryDetail, loadDistribution, loadMeta, loadOpportunities, loadQuestionIndex, loadQuestionPage } from './v11/api.js';
import { CategoryPage, HomePage, NotFoundPage, OpportunitiesPage, QuestionPage } from './v11/pages.jsx';
import { slimRadar } from './v11/radar.js';
import { SiteFooter, SiteHeader } from './v11/ui.jsx';

function LoadingState({ label }) {
  return (
    <main id="main" className="wrap-wide state-page" data-loading="1">
      <p className="eyebrow eyebrow-accent">불러오는 중</p>
      <h1 className="page-title">실측 검진표를 불러오고 있습니다</h1>
      <p className="page-dek">{label || '정적 스냅샷에서 질문·인용 URL·실측 결과를 읽는 중입니다.'}</p>
    </main>
  );
}

function ErrorState({ error }) {
  return (
    <main id="main" className="wrap-wide state-page" data-error="1">
      <p className="eyebrow eyebrow-accent">불러오기 실패</p>
      <h1 className="page-title">검진표를 불러오지 못했습니다</h1>
      <p className="page-dek">{String(error?.message || error || '알 수 없는 오류')}</p>
      <p>
        <button type="button" className="btn btn-solid" onClick={() => window.location.reload()}>
          다시 시도
        </button>
      </p>
    </main>
  );
}

function routeKeyOf(r) {
  if (!r) return '';
  if (r.name === 'category') return `c:${r.key}`;
  if (r.name === 'question') return `q:${r.slug}`;
  return r.name || '';
}

/**
 * Data the prerendered HTML was rendered from (scripts/prerender.mjs → #__INITIAL_DATA__).
 * Only accepted when it belongs to the current path, so a mismatched or stale block is ignored.
 */
function readInitialData() {
  if (typeof document === 'undefined' || typeof window === 'undefined') return null;
  const el = document.getElementById('__INITIAL_DATA__');
  if (!el) return null;
  try {
    const parsed = JSON.parse(el.textContent || '');
    if (!parsed || !parsed.route || !parsed.data) return null;
    const cur = parseRoute(window.location.pathname);
    if (routeKeyOf(cur) !== routeKeyOf(parsed.route)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export default function App() {
  const route = usePathRoute();
  const initial = useMemo(() => readInitialData(), []);
  const initialKey = initial ? routeKeyOf(initial.route) : null;
  const [meta, setMeta] = useState(initial?.meta || null);
  const [state, setState] = useState(() =>
    initial
      ? { status: 'ready', route: initial.route, data: initial.data, fromInitial: true }
      : { status: 'loading', route },
  );
  const [hydrated, setHydrated] = useState(false);

  // Hydration marker for E2E (the interactive app has taken over the pre-rendered HTML).
  useEffect(() => {
    document.documentElement.dataset.hydrated = '1';
    setHydrated(true);
  }, []);

  useEffect(() => {
    // The prerendered page already carries its exact data: keep it, no "불러오는 중" flash.
    if (initial && state.fromInitial && routeKeyOf(route) === initialKey) return undefined;
    let alive = true;
    setState({ status: 'loading', route, fromInitial: false });
    async function run() {
      try {
        if (route.name === 'home') {
          const [summary, cats, m, distribution, qIndex, opp] = await Promise.all([loadAuditSummary(), loadAuditCategories(), loadMeta(), loadDistribution(), loadQuestionIndex(), loadOpportunities()]);
          if (!alive) return;
          setMeta(m);
          setState({ status: 'ready', route, data: { summary, categories: cats.categories || [], distribution, questions: qIndex.questions || [], radar: slimRadar(opp, 6, 8) }, fromInitial: false });
        } else if (route.name === 'opportunities') {
          const [opp, m] = await Promise.all([loadOpportunities(), loadMeta()]);
          if (!alive) return;
          setMeta(m);
          setState({ status: 'ready', route, data: { opportunities: opp }, fromInitial: false });
        } else if (route.name === 'category') {
          const [detail, m] = await Promise.all([loadCategoryDetail(route.key), loadMeta()]);
          if (!alive) return;
          setMeta(m);
          setState({ status: 'ready', route, data: { detail }, fromInitial: false });
        } else if (route.name === 'question') {
          const [page, m] = await Promise.all([loadQuestionPage(route.slug), loadMeta()]);
          if (!alive) return;
          setMeta(m);
          setState({ status: 'ready', route, data: page, fromInitial: false });
        } else {
          if (!alive) return;
          setState({ status: 'ready', route, data: { notfound: true }, fromInitial: false });
        }
      } catch (err) {
        if (!alive) return;
        if (err?.status === 404) setState({ status: 'ready', route, data: { notfound: true }, fromInitial: false });
        else setState({ status: 'error', route, error: err, fromInitial: false });
      }
    }
    run();
    return () => {
      alive = false;
    };
  }, [route.name, route.key, route.slug, route.path]);

  const data = state.data || {};
  const metaForCat = data.detail ? (meta?.curated || []).find((c) => c.key === data.detail.key) : null;
  // Read ?url= only after hydration so the first client render matches the prerendered HTML.
  const initialUrl = hydrated && route.name === 'home' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('url') || '' : '';
  const initialQuery = hydrated && route.name === 'opportunities' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('q') || '' : '';
  const footerSummary = data.summary || data.detail || null;

  let content;
  if (state.status === 'loading') {
    content = <LoadingState />;
  } else if (state.status === 'error') {
    content = <ErrorState error={state.error} />;
  } else if (route.name === 'home') {
    content = <HomePage meta={meta} summary={data.summary} categories={data.categories} distribution={data.distribution} initialUrl={initialUrl} questions={data.questions || []} radar={data.radar || null} />;
  } else if (route.name === 'opportunities' && data.opportunities) {
    content = <OpportunitiesPage opportunities={data.opportunities} meta={meta} initialQuery={initialQuery} />;
  } else if (route.name === 'category' && data.detail) {
    content = <CategoryPage detail={data.detail} meta={meta} categoryMeta={metaForCat} />;
  } else if (route.name === 'question' && data.question && data.detail) {
    content = <QuestionPage question={data.question} detail={data.detail} categoryMeta={metaForCat} meta={meta} />;
  } else {
    content = <NotFoundPage path={route.path || (typeof window !== 'undefined' ? window.location.pathname : '/')} />;
  }

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        본문으로 건너뛰기
      </a>
      <SiteHeader meta={meta} />
      {content}
      <SiteFooter meta={meta} summary={footerSummary} />
    </div>
  );
}
