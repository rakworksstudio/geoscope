import React from 'react';
import { renderToString } from 'react-dom/server';
import { HomePage, CategoryPage, QuestionPage, NotFoundPage, OpportunitiesPage } from './v11/pages.jsx';
import { SiteFooter, SiteHeader } from './v11/ui.jsx';

/**
 * Render one route to static HTML for scripts/prerender.mjs.
 * renderToString (not renderToStaticMarkup) emits the comment markers React needs to
 * hydrate the same DOM in the browser without mismatches.
 */
export function renderStaticPage({ route, data }) {
  const meta = data.meta || null;
  const footerSummary = data.summary || data.detail || null;
  let content;
  if (route.name === 'home') {
    content = <HomePage meta={meta} summary={data.summary} categories={data.categories || []} distribution={data.distribution} questions={data.questions || []} radar={data.radar || null} />;
  } else if (route.name === 'opportunities' && data.opportunities) {
    content = <OpportunitiesPage opportunities={data.opportunities} meta={meta} />;
  } else if (route.name === 'category') {
    const categoryMeta = (meta?.curated || []).find((c) => c.key === data.detail.key) || null;
    content = <CategoryPage detail={data.detail} meta={meta} categoryMeta={categoryMeta} />;
  } else if (route.name === 'question') {
    const categoryMeta = (meta?.curated || []).find((c) => c.key === data.detail.key) || null;
    content = <QuestionPage question={data.question} detail={data.detail} categoryMeta={categoryMeta} meta={meta} />;
  } else {
    content = <NotFoundPage path={route.path || '/'} />;
  }
  const app = (
    <div className="app-shell">
      <a className="skip-link" href="#main">
        본문으로 건너뛰기
      </a>
      <SiteHeader meta={meta} />
      {content}
      <SiteFooter meta={meta} summary={footerSummary} />
    </div>
  );
  return renderToString(app);
}

export default renderStaticPage;
