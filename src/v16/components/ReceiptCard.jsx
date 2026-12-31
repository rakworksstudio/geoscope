import React from 'react';
import { WINNER_KO } from '../lib/receipt.js';

/** Sawtooth edge of a thermal receipt (inline SVG path — no CSS gradients). */
function Zigzag({ bottom = false }) {
  const pts = ['0,0'];
  const step = 8;
  for (let x = 0; x < 440; x += step) {
    pts.push(`${x + step / 2},${bottom ? 0 : 10}`);
    pts.push(`${x + step},${bottom ? 10 : 0}`);
  }
  pts.push('440,0');
  if (bottom) pts.push('440,0', '0,0');
  return (
    <svg className="receipt-zig" viewBox="0 0 440 10" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <polygon points={pts.join(' ')} className="receipt-zig-paper" />
    </svg>
  );
}

function SideBlock({ title, s, tone }) {
  return (
    <div className={`receipt-side receipt-side-${tone}`} data-receipt-side={tone}>
      <p className="mono receipt-side-k">{title}</p>
      <p className="receipt-host">{s.host || '—'}</p>
      <p className="mono receipt-url">{s.url || '—'}</p>
      <p className={`receipt-status${s.status === 'alive' ? '' : ' is-down'}`}>
        {s.http} · {s.freshnessKo} · {s.age}
      </p>
      <dl className="receipt-kv">
        <div>
          <dt className="mono">날짜 근거</dt>
          <dd className="mono">
            {s.dateBasis || '없음'}
            {s.basisChip ? ` · ${s.basisChip}` : ''}
          </dd>
        </div>
        <div>
          <dt className="mono">구조화</dt>
          <dd className="mono">JSON-LD {s.jsonLd}</dd>
        </div>
        <div>
          <dt className="mono">llms.txt</dt>
          <dd className="mono">{s.llms}</dd>
        </div>
        <div>
          <dt className="mono">측정</dt>
          <dd className="mono">
            {s.measuredKst || '—'}
            {s.cacheKo ? ` · ${s.cacheKo}` : ''}
          </dd>
        </div>
      </dl>
    </div>
  );
}

/**
 * Thermal-receipt styled share card rendered from buildReceipt() — the DOM twin of the PNG.
 * Every line comes from the live check results of this run.
 */
export default function ReceiptCard({ receipt: r }) {
  if (!r) return null;
  return (
    <article className="receipt-card" data-receipt-card="1" aria-label={`인용 유통기한 영수증 ${r.receiptNo}`}>
      <Zigzag />
      <div className="receipt-paper">
        <header className="receipt-head">
          <p className="receipt-logo">인용 유통기한</p>
          <p className="mono receipt-logo-sub">CITATION EXPIRY RECEIPT</p>
          <div className="receipt-rule is-heavy" aria-hidden="true" />
          <p className="mono receipt-site">geoscope-21z.pages.dev</p>
        </header>

        <dl className="receipt-meta">
          <div>
            <dt className="mono">영수증 번호</dt>
            <dd className="mono">{r.receiptNo}</dd>
          </div>
          <div>
            <dt className="mono">발행 시각</dt>
            <dd className="mono">{r.issuedAtKst || '—'}</dd>
          </div>
          <div>
            <dt className="mono">측정 주</dt>
            <dd className="mono">{r.weekStart || '—'} · GenRank.com API v2</dd>
          </div>
          <div className="receipt-q">
            <dt className="mono">질문</dt>
            <dd>“{r.question}”</dd>
          </div>
          {r.questionUrl ? (
            <div className="receipt-qurl">
              <dt className="mono">원문</dt>
              <dd className="mono">{r.questionUrl}</dd>
            </div>
          ) : null}
        </dl>

        <div className="receipt-rule is-dash" aria-hidden="true" />
        <SideBlock title="내 페이지" s={r.mine} tone="mine" />
        <div className="receipt-rule is-dash" aria-hidden="true" />
        <SideBlock title="경쟁 인용" s={r.comp} tone="comp" />
        <div className="receipt-rule is-dash" aria-hidden="true" />

        <table className="receipt-signals" data-receipt-signals="1">
          <caption className="sr-only">내 페이지와 경쟁사 인용의 5개 신호 실측 비교 요약</caption>
          <thead>
            <tr>
              <th scope="col" className="mono">신호</th>
              <th scope="col" className="mono">내 페이지</th>
              <th scope="col" className="mono">경쟁사</th>
              <th scope="col" className="mono">우세</th>
            </tr>
          </thead>
          <tbody>
            {r.signals.map((s) => (
              <tr key={s.id} data-receipt-signal={s.id} data-winner={s.winner}>
                <th scope="row">{s.label}</th>
                <td className="mono">{s.mine}</td>
                <td className="mono">{s.comp}</td>
                <td className={`receipt-win win-${s.winner}`}>{WINNER_KO[s.winner] || s.winner}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="receipt-rule is-dash" aria-hidden="true" />

        <div className="receipt-verdict">
          <p className="mono receipt-k">판정</p>
          <p className="receipt-score" data-receipt-score="1">{r.verdict.score}</p>
          {r.verdict.pending ? <p className="mono receipt-pending">판정 보류 {r.verdict.pending}</p> : null}
          <p className="receipt-verdict-line">{r.verdict.line}</p>
        </div>

        {r.gap ? (
          <div className="receipt-gap" data-receipt-gap="1">
            <p className="mono receipt-gap-k">경쟁 빈자리 · GENRANK GAP</p>
            <p className="receipt-gap-head">
              이 질문 빈자리 {r.gap.gap}자리{r.gap.gapPctText ? ` (${r.gap.gapPctText})` : ''}
              {r.gap.difficultyLabel ? ` · ${r.gap.difficultyLabel}` : ''}
            </p>
            <p className="mono receipt-gap-parts">
              {[
                r.gap.dead != null ? `죽은 링크 ${r.gap.dead}` : null,
                r.gap.err5xx != null ? `HTTP 5xx ${r.gap.err5xx}` : null,
                r.gap.old != null ? `18개월+ 옛 글 ${r.gap.old}` : null,
                r.gap.domains != null ? `경쟁 도메인 ${r.gap.domains}개` : null,
                r.gap.aiCount != null ? `AI ${r.gap.aiCount}곳` : null,
              ]
                .filter(Boolean)
                .join(' · ')}
            </p>
          </div>
        ) : null}
        <div className="receipt-rule is-dash" aria-hidden="true" />

        <footer className="receipt-foot">
          <p className="mono receipt-source">{r.source} 실측 응답으로만 뽑았습니다. 다시 뽑으면 그 시점의 HTTP 응답으로 갱신됩니다.</p>
          <div className="receipt-barcode" aria-hidden="true" data-receipt-barcode="1">
            {r.barcode.map((b, i) => (
              <span key={i} style={{ background: b ? 'currentColor' : 'transparent' }} />
            ))}
          </div>
          <p className="mono receipt-code">{r.receiptNo} · GenRank 질문 주소 해시</p>
        </footer>
      </div>
      <Zigzag bottom />
    </article>
  );
}
