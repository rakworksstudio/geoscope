import React from 'react';

export const GENRANK_SITE = 'https://www.genrank.com/ko-kr';

export function SourceBadge({ week, href = GENRANK_SITE }) {
  return (
    <span className="source-badge">
      측정 주 <b>{week || '—'}</b> · 출처:{' '}
      <a href={href} target="_blank" rel="noopener noreferrer">
        GenRank.com
      </a>
    </span>
  );
}

export function RankBadge({ rank }) {
  const cls = rank === 1 ? 'r1' : rank === 2 ? 'r2' : rank === 3 ? 'r3' : '';
  return <span className={`rank-badge ${cls}`}>{rank ?? '—'}</span>;
}

export function DeltaChip({ previousRank, rank, delta, compact = false }) {
  if (previousRank === null || previousRank === undefined) {
    return <span className="delta new">신규</span>;
  }
  const d = delta !== undefined && delta !== null ? delta : previousRank - rank;
  if (d > 0) return <span className="delta up">▲ {d}{compact ? '' : '계단'}</span>;
  if (d < 0) return <span className="delta down">▼ {Math.abs(d)}{compact ? '' : '계단'}</span>;
  return <span className="delta same">유지</span>;
}

export function HeatCell({ rate, maxRate, mentions }) {
  const safeMax = maxRate > 0 ? maxRate : 1;
  const ratio = Math.min(1, rate / safeMax);
  const alpha = rate === 0 ? 0 : 0.1 + ratio * 0.82;
  // 흰 배경 위 rgba(67,56,202,alpha)와 흰 글자/#1e1b4b 글자 중 대비가 큰 쪽을 고릅니다(AA 4.5:1).
  const textColor = (() => {
    const lin = (c) => {
      const s = c / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    };
    const r = 67 * alpha + 255 * (1 - alpha);
    const g = 56 * alpha + 255 * (1 - alpha);
    const b = 202 * alpha + 255 * (1 - alpha);
    const L = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
    const Ldark = 0.2126 * lin(30) + 0.7152 * lin(27) + 0.0722 * lin(75);
    const cw = 1.05 / (L + 0.05);
    const cd = (L + 0.05) / (Ldark + 0.05);
    return cw >= cd ? '#fff' : '#1e1b4b';
  })();
  const style = { background: `rgba(67, 56, 202, ${alpha.toFixed(3)})`, color: textColor };
  return (
    <td>
      <div
        className={`heat-cell ${mentions === 0 ? 'heat-zero' : ''}`}
        style={style}
        title={`언급률 ${(rate * 100).toFixed(1)}% · ${mentions}건`}
      >
        {(rate * 100).toFixed(0)}%
      </div>
    </td>
  );
}

export function LoadingPanel({ lines = 3 }) {
  return (
    <div className="panel loading-panel" aria-busy="true" aria-label="불러오는 중">
      <div className="skeleton skeleton-line" style={{ width: '34%', height: 20 }} />
      {Array.from({ length: lines }).map((_, i) => (
        <div key={i} className="skeleton skeleton-line" style={{ width: `${88 - i * 10}%` }} />
      ))}
    </div>
  );
}

export function ErrorBox({ error, onRetry, title = '데이터를 불러오지 못했습니다' }) {
  return (
    <div className="error-box" role="alert">
      <strong>{title}</strong>
      <p>{String(error?.message || error || '알 수 없는 오류')}</p>
      {onRetry && (
        <button type="button" className="btn" onClick={onRetry}>
          다시 시도
        </button>
      )}
    </div>
  );
}

export function IconSearch(props) {
  return (
    <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true" {...props}>
      <circle cx="11" cy="11" r="7" />
      <path d="M20 20l-3.5-3.5" strokeLinecap="round" />
    </svg>
  );
}

export function IconArrow(props) {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true" {...props}>
      <path d="M5 12h14M13 6l6 6-6 6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function IconOut(props) {
  return (
    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3" aria-hidden="true" {...props}>
      <path d="M14 4h6v6M20 4l-9 9M10 5H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const DOMAIN_RE = /\b(?:[a-z0-9-]+\.)+[a-z]{2,}\b/gi;

/** Render text with domain tokens wrapped in a nowrap span so a domain never breaks mid-word. */
export function WithDomains({ text }) {
  const s = String(text ?? '');
  const out = [];
  let last = 0;
  let m;
  DOMAIN_RE.lastIndex = 0;
  while ((m = DOMAIN_RE.exec(s))) {
    if (m.index > last) out.push(s.slice(last, m.index));
    out.push(
      <span key={`${m.index}-${m[0]}`} className="dom">
        {m[0]}
      </span>,
    );
    last = m.index + m[0].length;
  }
  if (last < s.length) out.push(s.slice(last));
  return <>{out}</>;
}

export function BrandLogo() {
  return (
    <span className="brand-mark" aria-hidden="true">
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2">
        <circle cx="12" cy="12" r="8" opacity="0.45" />
        <circle cx="12" cy="12" r="4.5" opacity="0.75" />
        <circle cx="12" cy="12" r="1.3" fill="#fff" stroke="none" />
        <path d="M12 2v3M12 19v3M2 12h3M19 12h3" strokeLinecap="round" />
      </svg>
    </span>
  );
}
