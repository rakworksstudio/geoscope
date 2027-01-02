import { renderToString } from 'react-dom/server';
import { parseRoute } from './v16/lib/router.jsx';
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

/** Render one route to static HTML for scripts/prerender_v16.mjs. */
export function renderStaticPage({ route, data }) {
  const detail = data.detail || null;
  const week =
    detail?.week_start ||
    data.weekStart ||
    data.brand?.weekStart ||
    data.opportunities?.week_start ||
    (route.name === 'question' ? data.question?.week_start : null) ||
    DEFAULT_WEEK;
  let content;
  if (route.name === 'home') {
    content = <HomePage discoveries={data.discoveries} radar={data.radar} questions={data.questions || []} preselectSlug="" demo={data.demo || null} weekly={data.weekly || null} stamps={data.stamps || null} />;
  } else if (route.name === 'opportunities' && data.opportunities) {
    content = <OpportunitiesPage opportunities={data.opportunities} />;
  } else if (route.name === 'brands') {
    content = <BrandsPage brands={data.brandsList || []} totalDomains={data.totalDomains} weekStart={data.weekStart || DEFAULT_WEEK} />;
  } else if (route.name === 'brand' && data.brand) {
    content = <BrandPage brand={data.brand} totalDomains={data.totalDomains} weekStart={data.weekStart || DEFAULT_WEEK} />;
  } else if (route.name === 'categories') {
    content = <CategoriesPage categories={data.categories || []} weekStart={data.weekStart || DEFAULT_WEEK} />;
  } else if (route.name === 'category') {
    content = <CategoryPage detail={data.detail} />;
  } else if (route.name === 'questions') {
    content = <QuestionsPage questions={data.questions || []} weekStart={data.weekStart || DEFAULT_WEEK} />;
  } else if (route.name === 'question' && data.question && data.detail) {
    content = <QuestionPage question={data.question} detail={data.detail} />;
  } else {
    content = <NotFoundPage path={route.path || '/'} />;
  }
  const app = (
    <div className="shell">
      <a className="skip" href="#main">
        본문으로 건너뛰기
      </a>
      <SiteHeader route={route.name === 'notfound' ? null : route} week={week} />
      {content}
      <SiteFooter week={DEFAULT_WEEK} />
    </div>
  );
  return renderToString(app);
}

export { parseRoute };
export default renderStaticPage;
