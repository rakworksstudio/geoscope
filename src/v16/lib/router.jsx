import React, { useEffect, useState } from 'react';

// GeoScope v16 router. Every route is also a real prerendered HTML file:
//   /                      워룸 (홈)
//   /opportunities/        빈자리 레이더
//   /brands/               브랜드(인용 도메인) 디렉터리
//   /b/<domain>/           브랜드 페이지
//   /categories/           카테고리 디렉터리
//   /c/<key>/              카테고리 페이지
//   /questions/            질문 디렉터리
//   /q/<slug>/             질문 페이지
const DOMAIN_RE = /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+$/;

export function parseRoute(pathname) {
  let p = String(pathname || '/');
  try {
    p = decodeURIComponent(p);
  } catch {
    /* keep raw */
  }
  p = p.replace(/\/+$/, '') || '/';
  if (p === '/' || p === '/index.html') return { name: 'home', key: 'home' };
  if (p === '/opportunities' || p === '/opportunities/index.html') return { name: 'opportunities', key: 'opportunities' };
  if (p === '/brands') return { name: 'brands', key: 'brands' };
  if (p === '/categories') return { name: 'categories', key: 'categories' };
  if (p === '/questions') return { name: 'questions', key: 'questions' };
  let m = /^\/b\/([^/]+)$/.exec(p);
  if (m && DOMAIN_RE.test(m[1].toLowerCase())) return { name: 'brand', domain: m[1].toLowerCase() };
  m = /^\/c\/([a-z0-9][a-z0-9-]{0,79})$/.exec(p);
  if (m) return { name: 'category', key: m[1] };
  m = /^\/q\/([A-Za-z0-9가-힣._%-]{1,120})$/.exec(p);
  if (m) return { name: 'question', slug: m[1] };
  return { name: 'notfound', path: p };
}

export function routeKeyOf(r) {
  if (!r) return '';
  if (r.name === 'category') return `c:${r.key}`;
  if (r.name === 'question') return `q:${r.slug}`;
  if (r.name === 'brand') return `b:${r.domain}`;
  return r.name || '';
}

export function navigate(to, options = {}) {
  if (typeof window === 'undefined') return;
  const target = String(to || '/');
  if (options.replace) window.history.replaceState({}, '', target);
  else window.history.pushState({}, '', target);
  window.dispatchEvent(new PopStateEvent('popstate'));
  if (options.scroll !== false) {
    if (target.includes('#')) {
      const id = target.slice(target.indexOf('#') + 1);
      const el = document.getElementById(id);
      if (el) {
        el.scrollIntoView({ block: 'start' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
  }
}

export function usePathRoute() {
  const [route, setRoute] = useState(() => parseRoute(typeof window !== 'undefined' ? window.location.pathname : '/'));
  useEffect(() => {
    const onChange = () => setRoute(parseRoute(window.location.pathname));
    window.addEventListener('popstate', onChange);
    return () => window.removeEventListener('popstate', onChange);
  }, []);
  return route;
}

export function Link({ href, children, className, onClick, ...rest }) {
  const isInternal = typeof href === 'string' && href.startsWith('/');
  const handle = (e) => {
    if (onClick) onClick(e);
    if (!isInternal) return;
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    navigate(href);
  };
  return (
    <a href={href} className={className} onClick={handle} {...rest}>
      {children}
    </a>
  );
}
