import React, { useEffect, useState } from 'react';

export function parseRoute(pathname) {
  let p = String(pathname || '/');
  try {
    p = decodeURIComponent(p);
  } catch {
    // keep raw
  }
  p = p.replace(/\/+$/, '') || '/';
  if (p === '/' || p === '/index.html') return { name: 'home', key: 'home' };
  if (p === '/opportunities' || p === '/opportunities/index.html') return { name: 'opportunities', key: 'opportunities' };
  let m = /^\/c\/([a-z0-9][a-z0-9-]{0,79})$/.exec(p);
  if (m) return { name: 'category', key: m[1] };
  m = /^\/q\/([A-Za-z0-9가-힣._%-]{1,120})$/.exec(p);
  if (m) return { name: 'question', slug: m[1] };
  return { name: 'notfound', path: p };
}

export function navigate(to, options = {}) {
  if (typeof window === 'undefined') return;
  const target = String(to || '/');
  if (options.replace) window.history.replaceState({}, '', target);
  else window.history.pushState({}, '', target);
  window.dispatchEvent(new PopStateEvent('popstate'));
  if (options.scroll !== false) window.scrollTo({ top: 0, behavior: 'instant' in window ? 'instant' : 'auto' });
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
