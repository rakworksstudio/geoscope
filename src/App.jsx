import React, { useEffect, useState } from 'react';
import { usePathRoute } from './v11/router.jsx';
import { loadAuditCategories, loadAuditSummary, loadCategoryDetail, loadDistribution, loadMeta, loadQuestionPage } from './v11/api.js';
import { CategoryPage, HomePage, NotFoundPage, QuestionPage } from './v11/pages.jsx';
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

export default function App() {
  const route = usePathRoute();
  const [meta, setMeta] = useState(null);
  const [state, setState] = useState({ status: 'loading', route });

  // Hydration marker for E2E (the interactive app has taken over the pre-rendered HTML).
  useEffect(() => {
    document.documentElement.dataset.hydrated = '1';
  }, []);

  useEffect(() => {
    let alive = true;
    loadMeta()
      .then((m) => {
        if (alive) setMeta(m);
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    let alive = true;
    setState({ status: 'loading', route });
    async function run() {
      try {
        if (route.name === 'home') {
          const [summary, cats, m, distribution] = await Promise.all([loadAuditSummary(), loadAuditCategories(), loadMeta(), loadDistribution()]);
          if (!alive) return;
          setMeta(m);
          setState({ status: 'ready', route, data: { summary, categories: cats.categories || [], distribution } });
        } else if (route.name === 'category') {
          const [detail, m] = await Promise.all([loadCategoryDetail(route.key), loadMeta()]);
          if (!alive) return;
          setMeta(m);
          setState({ status: 'ready', route, data: { detail } });
        } else if (route.name === 'question') {
          const [page, m] = await Promise.all([loadQuestionPage(route.slug), loadMeta()]);
          if (!alive) return;
          setMeta(m);
          setState({ status: 'ready', route, data: page });
        } else {
          if (!alive) return;
          setState({ status: 'ready', route, data: {} });
        }
      } catch (err) {
        if (!alive) return;
        if (err?.status === 404) setState({ status: 'ready', route, data: { notfound: true } });
        else setState({ status: 'error', route, error: err });
      }
    }
    run();
    return () => {
      alive = false;
    };
  }, [route.name, route.key, route.slug, route.path]);

  const data = state.data || {};
  const metaForCat = data.detail ? (meta?.curated || []).find((c) => c.key === data.detail.key) : null;
  const initialUrl = route.name === 'home' && typeof window !== 'undefined' ? new URLSearchParams(window.location.search).get('url') || '' : '';
  const footerSummary = data.summary || data.detail || null;

  let content;
  if (state.status === 'loading') {
    content = <LoadingState />;
  } else if (state.status === 'error') {
    content = <ErrorState error={state.error} />;
  } else if (route.name === 'home') {
    content = <HomePage meta={meta} summary={data.summary} categories={data.categories} distribution={data.distribution} initialUrl={initialUrl} />;
  } else if (route.name === 'category' && data.detail) {
    content = <CategoryPage detail={data.detail} meta={meta} categoryMeta={metaForCat} />;
  } else if (route.name === 'question' && data.question && data.detail) {
    content = <QuestionPage question={data.question} detail={data.detail} categoryMeta={metaForCat} meta={meta} />;
  } else {
    content = <NotFoundPage path={route.path || window.location.pathname} />;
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
