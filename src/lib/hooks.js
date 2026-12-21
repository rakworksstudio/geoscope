import { useCallback, useEffect, useRef, useState } from 'react';

/** Run an async loader whenever deps change; exposes loading/success/error + reload(). */
export function useAsync(loader, deps) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });
  const [nonce, setNonce] = useState(0);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  useEffect(() => {
    let alive = true;
    setState((prev) => ({ status: 'loading', data: prev.data, error: null }));
    Promise.resolve()
      .then(() => loaderRef.current())
      .then((data) => {
        if (alive) setState({ status: 'success', data, error: null });
      })
      .catch((error) => {
        if (alive) setState({ status: 'error', data: null, error });
      });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, nonce]);

  const reload = useCallback(() => setNonce((n) => n + 1), []);
  return { ...state, reload };
}

// 4 core dashboard tabs + the 5th raw-answer backdata tab.
// Legacy tab ids from the previous 6-tab layout map onto them so old links keep working.
const TAB_ALIASES = {
  summary: 'summary',
  matrix: 'matrix',
  trend: 'trend',
  brand: 'brand',
  backdata: 'backdata',
  evidence: 'backdata',
  raw: 'backdata',
  sources: 'summary',
  rx: 'summary',
  graph: 'trend',
};

export function normalizeTab(tab) {
  return TAB_ALIASES[tab] || 'summary';
}

/** Track window hash route: #/  •  #/c/{key}?tab=brand&brand=slug (also accepts #/cat/{key}) */
export function parseHash(hash) {
  const raw = String(hash || '').replace(/^#\/?/, '');
  const [pathPart, queryPart = ''] = raw.split('?');
  const params = new URLSearchParams(queryPart);
  const segs = pathPart
    .split('/')
    .filter(Boolean)
    .map((s) => {
      try {
        return decodeURIComponent(s);
      } catch {
        return s;
      }
    });
  if ((segs[0] === 'c' || segs[0] === 'cat') && segs[1]) {
    return {
      name: 'category',
      key: segs[1],
      tab: normalizeTab(params.get('tab')),
      brand: params.get('brand') || null,
      question: params.get('question') || null,
    };
  }
  return { name: 'home' };
}

export function useHashRoute() {
  const [hash, setHash] = useState(() => window.location.hash || '#/');
  useEffect(() => {
    const onChange = () => {
      setHash(window.location.hash || '#/');
      window.scrollTo({ top: 0, behavior: 'auto' });
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);
  return parseHash(hash);
}

export function categoryHash({ key, tab = 'summary', brand = null, question = null }) {
  const q = new URLSearchParams();
  const t = normalizeTab(tab);
  if (t !== 'summary') q.set('tab', t);
  if (brand) q.set('brand', brand);
  if (question) q.set('question', question);
  const qs = q.toString();
  return `#/c/${encodeURIComponent(key)}${qs ? `?${qs}` : ''}`;
}
