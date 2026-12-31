import React, { useEffect, useRef, useState } from 'react';
import { Link } from '../lib/router.jsx';

export const GENRANK = {
  site: 'https://www.genrank.com/ko-kr',
  docs: 'https://www.genrank.com/api/v2/docs.md',
  contest: 'https://www.genrank.com/ko-kr/contest/submit/dev',
  category: (key) => `https://www.genrank.com/ko-kr/c/${key}`,
  question: (slug) => `https://www.genrank.com/ko-kr/q/${slug}`,
  repo: 'https://github.com/rakworksstudio/geoscope',
};

export const TABS = [
  { id: 'home', href: '/', label: '워룸' },
  { id: 'opportunities', href: '/opportunities/', label: '빈자리 레이더' },
  { id: 'brands', href: '/brands/', label: '브랜드' },
  { id: 'categories', href: '/categories/', label: '카테고리' },
  { id: 'questions', href: '/questions/', label: '질문' },
];

function activeTab(route) {
  if (!route) return 'home';
  if (route.name === 'brand') return 'brands';
  if (route.name === 'category') return 'categories';
  if (route.name === 'question') return 'questions';
  return route.name;
}

export function SiteHeader({ route, week, onOpenPalette }) {
  const active = activeTab(route);
  const navRef = useRef(null);
  const [tabsOverflow, setTabsOverflow] = useState(false);

  // v17: on very narrow widths (≤320px with large text) the 5 tabs can still overflow — show a
  // scroll cue instead of silently clipping the last tab. At 320px the mobile CSS fits all 5.
  useEffect(() => {
    const el = navRef.current;
    if (!el) return undefined;
    const measure = () => {
      const over = el.scrollWidth > el.clientWidth + 1;
      setTabsOverflow(over);
    };
    measure();
    window.addEventListener('resize', measure);
    return () => window.removeEventListener('resize', measure);
  }, []);

  return (
    <header className="masthead" data-site-header="1">
      <div className="wrap masthead-top">
        <Link href="/" className="brandmark" aria-label="인용 유통기한 · GeoScope 홈">
          <span className="brandmark-mark" aria-hidden="true" />
          <span className="brandmark-name">인용 유통기한</span>
          <span className="brandmark-sub">GEOSCOPE · CITATION WAR ROOM</span>
        </Link>
        <div className="masthead-tools">
          <button
            type="button"
            className="palette-trigger"
            data-palette-open="1"
            onClick={onOpenPalette}
            aria-haspopup="dialog"
            aria-label="명령 팔레트 열기 — 질문·브랜드·화면 검색 (Ctrl+K)"
            title="검색 팔레트 (⌘K / Ctrl+K / /)"
          >
            <span className="palette-trigger-glyph" aria-hidden="true">
              <svg width="16" height="16" viewBox="0 0 16 16" fill="none" focusable="false">
                <circle cx="6.8" cy="6.8" r="4.6" stroke="currentColor" strokeWidth="1.8" />
                <line x1="10.4" y1="10.4" x2="14.6" y2="14.6" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
              </svg>
            </span>
            <span className="palette-trigger-label">검색</span>
            <kbd className="palette-trigger-kbd mono" aria-hidden="true">⌘K</kbd>
          </button>
          <span className="masthead-week mono" data-header-week="1">
            측정 주 {week || '2026-12-20'}
          </span>
        </div>
      </div>
      <div className={`tabs-wrap${tabsOverflow ? ' has-overflow' : ''}`} data-tabs-overflow={tabsOverflow ? '1' : '0'}>
        <nav ref={navRef} className="wrap tabs" aria-label="주요 화면" data-site-tabs="1">
          {TABS.map((t) => (
            <Link key={t.id} href={t.href} className={`tab${active === t.id ? ' is-active' : ''}`} aria-current={active === t.id ? 'page' : undefined}>
              {t.label}
            </Link>
          ))}
        </nav>
        <span className="tabs-cue mono" aria-hidden="true">
          ›
        </span>
      </div>
    </header>
  );
}

export function SiteFooter({ week }) {
  return (
    <footer className="site-footer" data-site-footer="1">
      <div className="wrap footer-grid">
        <div>
          <p className="footer-mark">인용 유통기한 · GeoScope</p>
          <p className="footer-line">AI 추천 답변의 인용 출처를 실제 HTTP로 검진하고, 경쟁 인용을 교체할 패치를 만드는 인용 워룸.</p>
          <p className="footer-line mono">측정 주 {week || '2026-12-20'} · 실측 2026-12-23 · 출처: GenRank.com</p>
        </div>
        <div className="footer-links">
          <a href={GENRANK.site} target="_blank" rel="noopener noreferrer">GenRank.com ↗</a>
          <a href={GENRANK.docs} target="_blank" rel="noopener noreferrer">GenRank.com API v2 문서 ↗</a>
          <a href={GENRANK.contest} target="_blank" rel="noopener noreferrer">GenRank.com 개발·영상 공모전 2027 ↗</a>
          <a href={GENRANK.repo} target="_blank" rel="noopener noreferrer">GitHub 저장소 ↗</a>
        </div>
      </div>
      <div className="wrap footer-note">
        <p>
          GenRank.com API v2의 주간 응답·인용 목록과 GeoScope의 실제 HTTP 검진을 결합합니다. 생존·날짜·유통기한 판정은 GeoScope가 계산한 값이며 GenRank.com의 공식 의견이 아닙니다. 차단·확인 못함(HTTP 403·429·202·타임아웃)은 “페이지가 사라졌다”는 뜻이 아닙니다.
        </p>
      </div>
    </footer>
  );
}

export function GenRankLink({ href, children = 'GenRank.com 원문 ↗', className = 'src-link', ...rest }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={className} {...rest}>
      {children}
    </a>
  );
}

export function WeekTag({ week = '2026-12-20', prefix = '측정 주' }) {
  return (
    <span className="week-tag mono">
      {prefix} {week}
    </span>
  );
}

export async function copyText(text) {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard && (typeof window === 'undefined' || window.isSecureContext)) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    /* fall through to execCommand */
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function downloadText(filename, text, mime = 'text/plain;charset=utf-8') {
  try {
    const blob = new Blob([text], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

export function CopyButton({ text, label = '복사', copiedLabel = '복사됨', className = 'btn btn-ghost', testid, onCopied }) {
  const [state, setState] = useState('idle');
  const timer = useRef(null);
  useEffect(() => () => clearTimeout(timer.current), []);
  const onClick = async () => {
    const ok = await copyText(typeof text === 'function' ? text() : text);
    setState(ok ? 'copied' : 'failed');
    if (ok && onCopied) onCopied();
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setState('idle'), 1800);
  };
  return (
    <button type="button" className={className} onClick={onClick} data-copy-state={state} data-testid={testid}>
      {state === 'copied' ? copiedLabel : state === 'failed' ? '복사 실패 — 길게 눌러 선택' : label}
    </button>
  );
}

/** Freshness thin bar (stacked segments) — ink/red/rule only, no gradients. */
export function FreshBar({ fresh = 0, caution = 0, old = 0, unknown = 0, dead = 0, down = 0, label = '유통기한 분포' }) {
  const total = fresh + caution + old + unknown + dead + down;
  if (!total) return null;
  const seg = [
    ['fresh', fresh, '최신'],
    ['caution', caution, '주의'],
    ['old', old, '오래됨'],
    ['unknown', unknown, '날짜 미상'],
    ['dead', dead, '죽은 링크'],
    ['down', down, '차단·확인 못함'],
  ];
  return (
    <div className="freshbar" role="img" aria-label={`${label}: ${seg.map(([, n, l]) => `${l} ${n}`).join(', ')}`}>
      <div className="freshbar-track">
        {seg.map(([k, n]) =>
          n > 0 ? <span key={k} className={`fb-${k}`} style={{ flexGrow: n, flexBasis: 0 }} title={`${k}: ${n}`} /> : null,
        )}
      </div>
      <div className="freshbar-legend mono">
        {seg.map(([k, n, l]) => (
          <span key={k} className={n ? '' : 'is-zero'}>
            <i className={`dot fb-${k}`} />
            {l} {n.toLocaleString('ko-KR')}
          </span>
        ))}
      </div>
    </div>
  );
}

export function SectionHead({ no, kicker, title, dek, id }) {
  return (
    <div className="sec-head" id={id}>
      <p className="sec-kicker mono">
        <span className="sec-no">{no}</span> {kicker}
      </p>
      <h2 className="sec-title">{title}</h2>
      {dek ? <p className="sec-dek">{dek}</p> : null}
    </div>
  );
}

export function Skeleton({ lines = 3, label = '불러오는 중' }) {
  return (
    <div className="skeleton" role="status" aria-live="polite" data-skeleton="1">
      <p className="mono skeleton-label">{label}</p>
      {Array.from({ length: lines }).map((_, i) => (
        <span key={i} className="skeleton-line" style={{ width: `${92 - ((i * 17) % 40)}%` }} />
      ))}
    </div>
  );
}
