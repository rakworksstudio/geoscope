import React, { useEffect, useMemo, useState } from 'react';
import { parseRoute, routeKeyOf, usePathRoute } from './v16/lib/router.jsx';
import {
  loadBrandPage,
  loadBrandIndex,
  loadCategoriesIndex,
  loadCategoryDetail,
  loadDiscoveries,
  loadOpportunities,
  loadQuestionPage,
  loadQuestionsIndex,
  loadSummary,
} from './v16/lib/api.js';
import { slimRadar } from './v16/lib/radar.js';
import { homeQuestions, slimBrandList, slimCategories } from './v16/lib/prepare.js';
import HomePage from './v16/pages/HomePage.jsx';
import OpportunitiesPage from './v16/pages/OpportunitiesPage.jsx';
import BrandsPage from './v16/pages/BrandsPage.jsx';
import BrandPage from './v16/pages/BrandPage.jsx';
import CategoriesPage from './v16/pages/CategoriesPage.jsx';
import CategoryPage from './v16/pages/CategoryPage.jsx';
import QuestionsPage from './v16/pages/QuestionsPage.jsx';
import QuestionPage from './v16/pages/QuestionPage.jsx';
import NotFoundPage from './v16/pages/NotFoundPage.jsx';
import { SiteFooter, SiteHeader } from './v16/components/Chrome.jsx';

const DEFAULT_WEEK = '2026-12-20';

function LoadingState() {
  return (
    <main id="main" className="wrap state-page" data-loading="1">
      <p className="sec-kicker mono">
        <span className="sec-no">···</span> 불러오는 중
      </p>
      <h1 className="page-title">실측 스냅샷을 불러오고 있습니다</h1>
      <p className="page-dek">질문·인용 URL·실측 결과를 읽는 중입니다.</p>
    </main>
  );
}

function ErrorState({ error }) {
  return (
    <main id="main" className="wrap state-page" data-error="1">
      <p className="sec-kicker mono">
        <span className="sec-no">!</span> 불러오기 실패
      </p>
      <h1 className="page-title">실측 스냅샷을 불러오지 못했습니다</h1>
      <p className="page-dek">{String(error?.message || error || '알 수 없는 오류')}</p>
      <button type="button" className="btn btn-solid" onClick={() => window.location.reload()}>
        다시 시도
      </button>
    </main>
  );
}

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

async function loadRouteData(route) {
  if (route.name === 'home') {
    const [summary, discoveries, opp, qIndex] = await Promise.all([loadSummary(), loadDiscoveries(), loadOpportunities(), loadQuestionsIndex()]);
    return {
      discoveries,
      radar: slimRadar(opp, 6, 8),
      questions: homeQuestions(qIndex),
    };
  }
  if (route.name === 'opportunities') {
    return { opportunities: await loadOpportunities() };
  }
  if (route.name === 'brands') {
    const idx = await loadBrandIndex();
    return { brandsList: slimBrandList(idx), totalDomains: idx.totalDomains, weekStart: idx.week_start };
  }
  if (route.name === 'brand') {
    return await loadBrandPage(route.domain);
  }
  if (route.name === 'categories') {
    const idx = await loadCategoriesIndex();
    return { categories: slimCategories(idx), weekStart: idx.week_start };
  }
  if (route.name === 'category') {
    return { detail: await loadCategoryDetail(route.key) };
  }
  if (route.name === 'questions') {
    const idx = await loadQuestionsIndex();
    return { questions: idx.questions || [], weekStart: idx.week_start };
  }
  if (route.name === 'question') {
    return await loadQuestionPage(route.slug);
  }
  return { notfound: true };
}

export default function App() {
  const route = usePathRoute();
  const initial = useMemo(() => readInitialData(), []);
  const initialKey = initial ? routeKeyOf(initial.route) : null;
  const [state, setState] = useState(() =>
    initial ? { status: 'ready', route: initial.route, data: initial.data, fromInitial: true } : { status: 'loading', route },
  );
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    document.documentElement.dataset.hydrated = '1';
    setHydrated(true);
  }, []);

  useEffect(() => {
    if (initial && state.fromInitial && routeKeyOf(route) === initialKey) return undefined;
    let alive = true;
    setState({ status: 'loading', route, fromInitial: false });
    loadRouteData(route)
      .then((data) => {
        if (alive) setState({ status: 'ready', route, data, fromInitial: false });
      })
      .catch((err) => {
        if (!alive) return;
        if (err?.status === 404) setState({ status: 'ready', route, data: { notfound: true }, fromInitial: false });
        else setState({ status: 'error', route, error: err, fromInitial: false });
      });
    return () => {
      alive = false;
    };
  }, [route.name, route.key, route.slug, route.domain, route.path]);

  const data = state.data || {};
  const detail = data.detail || null;
  const week =
    detail?.week_start ||
    data.weekStart ||
    data.brand?.weekStart ||
    data.opportunities?.week_start ||
    (route.name === 'question' ? data.question?.week_start : null) ||
    DEFAULT_WEEK;

  // Preselect only after hydration so the first client render matches the prerendered HTML.
  const preselectSlug = hydrated && route.name === 'home' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('q') || '' : '';

  let content;
  if (state.status === 'loading') content = <LoadingState />;
  else if (state.status === 'error') content = <ErrorState error={state.error} />;
  else if (route.name === 'home') content = <HomePage discoveries={data.discoveries} radar={data.radar} questions={data.questions || []} preselectSlug={preselectSlug} />;
  else if (route.name === 'opportunities' && data.opportunities) content = <OpportunitiesPage opportunities={data.opportunities} />;
  else if (route.name === 'brands' && data.brandsList) content = <BrandsPage brands={data.brandsList} totalDomains={data.totalDomains} weekStart={data.weekStart || DEFAULT_WEEK} />;
  else if (route.name === 'brand' && data.brand) content = <BrandPage brand={data.brand} totalDomains={data.totalDomains} weekStart={data.weekStart || DEFAULT_WEEK} />;
  else if (route.name === 'categories' && data.categories) content = <CategoriesPage categories={data.categories} weekStart={data.weekStart || DEFAULT_WEEK} />;
  else if (route.name === 'category' && data.detail) content = <CategoryPage detail={data.detail} />;
  else if (route.name === 'questions' && data.questions) content = <QuestionsPage questions={data.questions} weekStart={data.weekStart || DEFAULT_WEEK} />;
  else if (route.name === 'question' && data.question && data.detail) content = <QuestionPage question={data.question} detail={data.detail} />;
  else content = <NotFoundPage path={route.path || (typeof window !== 'undefined' ? window.location.pathname : '/')} />;

  return (
    <div className="shell">
      <a className="skip" href="#main">
        본문으로 건너뛰기
      </a>
      <SiteHeader route={route.name === 'notfound' ? null : state.route || route} week={week} />
      {content}
      <SiteFooter week={DEFAULT_WEEK} />
    </div>
  );
}
