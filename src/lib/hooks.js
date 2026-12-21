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

// GeoScope v6 — three clear flows: 핵심 진단 (diag) · AI 원문 대질 (duel) · 내 브랜드 리포트 (brand).
// Every legacy tab id from the v2~v5 layouts maps onto one of the three so old links keep working.
const TAB_ALIASES = {
  diag: 'diag',
  summary: 'diag',
  matrix: 'diag',
  trend: 'diag',
  sources: 'diag',
  rx: 'diag',
  graph: 'diag',
  duel: 'duel',
  backdata: 'duel',
  evidence: 'duel',
  raw: 'duel',
  brand: 'brand',
};

export function normalizeTab(tab) {
  return TAB_ALIASES[tab] || 'diag';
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

export function categoryHash({ key, tab = 'diag', brand = null, question = null }) {
  const q = new URLSearchParams();
  const t = normalizeTab(tab);
  if (t !== 'diag') q.set('tab', t);
  if (brand) q.set('brand', brand);
  if (question) q.set('question', question);
  const qs = q.toString();
  return `#/c/${encodeURIComponent(key)}${qs ? `?${qs}` : ''}`;
}
