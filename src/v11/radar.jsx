import React, { useState } from 'react';
import { Link } from './router.jsx';
import {
  GENRANK_CATEGORY_URL,
  GENRANK_QUESTION_URL,
  GENRANK_SITE,
  displayText,
  fmtDate,
  fmtDateTime,
  fmtNum,
  safeDecodeUrl,
} from './format.js';
import { gapLine, rescueBrief } from './radar.js';

// ---------------------------------------------------------------------------
// v15 — 「빈자리 레이더 (Dead Citation Rescue)」 UI
// Editorial ranked lists + lifespan curve + one-click rescue brief.
// No card boxes, no gradients, no emoji: hairline rules, serif ranks, mono data.
// ---------------------------------------------------------------------------

async function copyText(text) {
  if (typeof navigator !== 'undefined' && navigator.clipboard && window.isSecureContext) {
    await navigator.clipboard.writeText(text);
    return true;
  }
  if (typeof document === 'undefined') return false;
  const ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.left = '-9999px';
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand('copy');
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  if (!ok) throw new Error('copy failed');
  return true;
}

/** “탈환 브리프 복사” — copies the question's rescue brief (title / evidence / date signals). */
export function RescueBriefButton({ radar, label = '탈환 브리프 복사', small = true, className = '' }) {
  const [msg, setMsg] = useState('');
  if (!radar) return null;
  return (
    <span className={`brief-copy ${className}`.trim()} data-rescue-brief={radar.slug}>
      <button
        type="button"
        className={`btn btn-solid radar-copy ${small ? 'btn-small' : ''}`.trim()}
        data-copy-brief="1"
        data-brief-slug={radar.slug}
        disabled={!radar.gap}
        title={radar.gap ? '어떤 제목·핵심 근거·발행일 신호로 써야 AI가 인용을 갈아탈지 브리프로 복사' : '이 질문에는 확인된 빈자리가 없습니다'}
        onClick={async () => {
          try {
            await copyText(rescueBrief(radar));
            setMsg('탈환 브리프 복사됨');
          } catch {
            setMsg('복사하지 못했습니다');
          }
        }}
      >
        {label}
      </button>
      <span className="copy-message" role="status" data-brief-message="1">
        {msg}
      </span>
    </span>
  );
}

const LIFESPAN_SEGMENTS = [
  { key: 'm0_6', cls: 'ls-fresh', label: '0–6개월' },
  { key: 'm6_12', cls: 'ls-caution-1', label: '6–12개월' },
  { key: 'm12_18', cls: 'ls-caution-2', label: '12–18개월' },
  { key: 'm18plus', cls: 'ls-old', label: '18개월+' },
  { key: 'unknown', cls: 'ls-unknown', label: '날짜 미상' },
];

/** 인용 수명 곡선 — age distribution of the question's alive citations. */
export function LifespanCurve({ radar }) {
  const b = radar?.ageBuckets || { m0_6: 0, m6_12: 0, m12_18: 0, m18plus: 0, unknown: 0 };
  const alive = radar?.alive || 0;
  const pctOf = (n) => (alive > 0 ? (n / alive) * 100 : 0).toFixed(1);
  return (
    <div className="lifespan" data-lifespan="1" data-lifespan-alive={alive}>
      <p className="lifespan-title">인용 수명 곡선</p>
      {alive > 0 ? (
        <div className="lifespan-bar" role="img" aria-label={`정상 응답 인용 ${alive}건의 나이 분포: 0–6개월 ${b.m0_6}, 6–12개월 ${b.m6_12}, 12–18개월 ${b.m12_18}, 18개월+ ${b.m18plus}, 날짜 미상 ${b.unknown}`}>
          {LIFESPAN_SEGMENTS.map((s) => (
            <span key={s.key} className={`lifespan-seg ${s.cls}`} data-lifespan-bucket={s.key} data-count={b[s.key]} style={{ width: `${pctOf(b[s.key])}%` }} title={`${s.label} ${fmtNum(b[s.key])}건`} />
          ))}
        </div>
      ) : (
        <p className="lifespan-none">정상 응답한 인용이 없어 수명 곡선을 그리지 않습니다.</p>
      )}
      <ul className="lifespan-legend">
        {LIFESPAN_SEGMENTS.map((s) => (
          <li key={s.key} data-legend-bucket={s.key}>
            <span className={`lifespan-swatch ${s.cls}`} aria-hidden="true" />
            {s.label} <b>{fmtNum(b[s.key])}</b>
          </li>
        ))}
      </ul>
      <p className="lifespan-note">
        정상 응답 {fmtNum(alive)}건 기준
        {radar?.medianAgeMonths !== null && radar?.medianAgeMonths !== undefined ? ` · 인용 나이 중앙값 ${radar.medianAgeMonths}개월` : ''}
        {radar?.expiringSoon ? ` · 6개월 안에 18개월+ 만료 구간에 들어가는 인용 ${fmtNum(radar.expiringSoon)}건` : ''}
      </p>
    </div>
  );
}

/** One ranked gap question row — shared by the home section and /opportunities/. */
export function RadarRow({ radar: r, compact = false }) {
  const topGap = r.gapItems && r.gapItems[0];
  const more = Math.max(0, r.gap - 1);
  return (
    <li
      className={`radar-row${compact ? ' radar-row-compact' : ''}`}
      data-radar-slug={r.slug}
      data-radar-rank={r.rank}
      data-radar-gap={r.gap}
      data-radar-difficulty={r.difficulty?.key || ''}
      data-radar-group={r.group || ''}
    >
      <span className="radar-rank" aria-hidden="true">
        {String(r.rank || '').padStart(2, '0')}
      </span>
      <div className="radar-main">
        <p className="radar-kicker">
          <span>{r.categoryName}</span>
          <span className="radar-sep" aria-hidden="true">
            ·
          </span>
          <span className={`radar-diff diff-${r.difficulty?.key || 'none'}`}>탈환 난이도 {r.difficulty?.label || '—'}</span>
          <span className="radar-sep" aria-hidden="true">
            ·
          </span>
          <span>경쟁 도메인 {fmtNum(r.domains)}개</span>
          <span className="radar-sep" aria-hidden="true">
            ·
          </span>
          <span>AI {fmtNum(r.aiCount)}곳 인용</span>
        </p>
        <h3 className="radar-q">
          <Link href={`/q/${r.slug}/`}>“{displayText(r.text)}”</Link>
        </h3>
        <p className="radar-gap">
          <b>빈자리 {fmtNum(r.gap)}자리</b> — 죽은 링크 {fmtNum(r.dead)} · HTTP 5xx {fmtNum(r.err5xx)} · 18개월+ {fmtNum(r.old)}
          <span className="radar-sub">
            {' '}
            / 실측 {fmtNum(r.measured)}개 URL 중 {r.gapPctText}
          </span>
        </p>
        {topGap && (
          <p className="radar-evidence" data-radar-top-gap={topGap.kind}>
            <span className="radar-ev-tag">{gapLine(topGap)}</span> {displayText(safeDecodeUrl(topGap.url))}
            {more > 0 ? <span className="radar-more"> 외 {fmtNum(more)}자리</span> : null}
          </p>
        )}
        <p className="radar-src" data-radar-src="1" data-row-src="1">
          <span>
            측정 주 <span className="mono">{r.week}</span>
          </span>
          <span aria-hidden="true"> · </span>
          <a href={GENRANK_QUESTION_URL(r.slug)} target="_blank" rel="noopener noreferrer">
            GenRank.com 질문 원문 ↗
          </a>
          <span aria-hidden="true"> · </span>
          <Link href={`/q/${r.slug}/`} className="radar-q-link">
            질문 검진표·수명 곡선 →
          </Link>
        </p>
      </div>
      <div className="radar-act">
        <RescueBriefButton radar={r} />
      </div>
    </li>
  );
}

/** Category ranking — 42 categories as hairline rows (editorial, responsive without a wide table). */
export function CategoryRadarTable({ categoryRank }) {
  if (!categoryRank || categoryRank.length === 0) return null;
  return (
    <div className="radar-cat-list-wrap">
      <p className="radar-cat-caption" data-row-src="1">
        카테고리별 인용 교체 빈자리 순위 · 측정 주 <span className="mono">{categoryRank[0]?.week || '—'}</span> · 출처 GenRank.com API v2
      </p>
      <div className="radar-cat-head" aria-hidden="true">
        <span>순위</span>
        <span>카테고리</span>
        <span>빈자리</span>
        <span>죽은 링크·5xx</span>
        <span>18개월+</span>
        <span>실측 URL</span>
        <span>비율</span>
        <span>원문</span>
      </div>
      <ol className="radar-cat-list" data-radar-cat-table="1" aria-label="카테고리별 인용 교체 빈자리 순위">
        {categoryRank.map((c) => (
          <li key={c.key} className="radar-cat-row" data-radar-cat={c.key} data-radar-cat-gap={c.gap}>
            <span className="radar-cat-rank" aria-hidden="true">
              {c.rank}
            </span>
            <span className="radar-cat-name">
              <Link href={`/c/${c.key}/`} className="category-link">
                {c.name_ko}
              </Link>{' '}
              <span className="cell-sub">{c.group}</span>
            </span>
            <span className="radar-cat-gap" data-cat-metric="gap">
              <b>{fmtNum(c.gap)}</b>자리
            </span>
            <span className="radar-cat-m" data-cat-metric="dead" data-cat-label="죽은 링크·5xx">
              {fmtNum(c.dead + c.err5xx)}
            </span>
            <span className="radar-cat-m" data-cat-metric="old" data-cat-label="18개월+">
              {fmtNum(c.old)}
            </span>
            <span className="radar-cat-m" data-cat-metric="measured" data-cat-label="실측">
              {fmtNum(c.measured)}
            </span>
            <span className="radar-cat-m" data-cat-metric="pct" data-cat-label="비율">
              {c.gapPctText}
            </span>
            <span className="radar-cat-mobile">
              죽은 링크·5xx {fmtNum(c.dead + c.err5xx)} · 18개월+ {fmtNum(c.old)} · 실측 {fmtNum(c.measured)}개 URL · {c.gapPctText}
            </span>
            <span className="radar-cat-src" data-row-src="1">
              <a href={GENRANK_CATEGORY_URL(c.key)} target="_blank" rel="noopener noreferrer">
                GenRank.com 원문 ↗
              </a>{' '}
              <span className="cell-sub">측정 주 {c.week}</span>
            </span>
          </li>
        ))}
      </ol>
    </div>
  );
}

/** Home section: top gap questions + category ranking + link to the full radar. */
export function RadarHomeSection({ radar }) {
  if (!radar || !radar.questions || radar.questions.length === 0) return null;
  const t = radar.totals || {};
  const top = radar.questions.slice(0, 6);
  return (
    <section className="radar-home" id="radar" data-radar-section="1" aria-labelledby="radar-title">
      <div className="wrap-wide">
        <div className="radar-masthead">
          <div className="radar-masthead-main">
            <p className="eyebrow eyebrow-accent">DEAD CITATION RESCUE · 빈자리 레이더</p>
            <h2 id="radar-title" className="radar-title">
              AI가 아직 죽은 링크·18개월+ 옛 글을 인용 중인 자리,
              <br className="br-d" /> 그 빈자리는 새 글이 뺏을 수 있는 인용 자리입니다
            </h2>
          </div>
          <p className="radar-dek">
            실측 4,428건에서 확인된 <b>빈자리 {fmtNum(t.gapSlots)}자리</b> — 질문 {fmtNum(t.questions)}개 중 <b>{fmtNum(t.withGap)}개</b> 질문에 죽은 링크(HTTP 404·410) {fmtNum(t.deadSlots)} · HTTP 5xx 오류{' '}
            {fmtNum(t.err5xxSlots)} · 18개월 넘은 옛 글 {fmtNum(t.oldSlots)} 인용이 아직 근거로 쓰이고 있습니다(질문별 인용 합계, 고유 URL 기준 32 · 10 · 414). 빈자리 순위에서 질문을 고르고{' '}
            <b>탈환 브리프 복사</b>를 누르면, 어떤 제목·핵심 근거·발행일 신호로 써야 AI가 인용을 갈아탈지 한 번에 받습니다.
          </p>
        </div>

        <ol className="radar-list radar-list-home" data-radar-list="1" aria-label="인용 교체 빈자리 순위 상위 6개 질문">
          {top.map((r) => (
            <RadarRow key={r.slug} radar={r} compact />
          ))}
        </ol>

        <p className="radar-all-link">
          <Link href="/opportunities/" className="btn btn-solid radar-all-btn" data-radar-all-link="1">
            빈자리 레이더 전체 {fmtNum(t.questions)}개 질문 · 탈환 브리프 →
          </Link>
          <span className="radar-all-note">
            측정 주 <span className="mono">{radar.week_start}</span> · 실측 <span className="mono">{fmtDateTime(radar.checkedAt)}</span> KST · 출처 GenRank.com API v2 ·{' '}
            <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
              GenRank.com ↗
            </a>
          </span>
        </p>

        <div className="radar-cat-block">
          <div className="section-head">
            <div>
              <p className="eyebrow">CATEGORY RESCUE RANKING</p>
              <h3 className="radar-cat-title">카테고리별 인용 교체 빈자리 순위</h3>
            </div>
            <p className="section-note">42개 카테고리를 빈자리 수(죽은 링크·HTTP 5xx·18개월+ 옛 글) 순으로 줄 세웠습니다. 카테고리 이름을 누르면 그 안의 전체 인용 검진표가 열립니다.</p>
          </div>
          <CategoryRadarTable categoryRank={radar.categoryRank} />
        </div>
      </div>
    </section>
  );
}

/** Question page band: aim difficulty, lifespan curve, gap evidence URLs, rescue brief copy. */
export function QuestionRadarBand({ radar }) {
  if (!radar) return null;
  const gapItems = radar.gapItems || [];
  return (
    <section className="q-radar" data-question-radar="1" data-radar-slug={radar.slug} data-radar-gap={radar.gap} data-radar-difficulty={radar.difficulty?.key || ''} aria-labelledby="q-radar-title">
      <div className="wrap-wide q-radar-grid">
        <div className="q-radar-main">
          <p className="eyebrow eyebrow-accent">RESCUE RADAR · 탈환 난이도 · 측정 주 {radar.week}</p>
          <h2 id="q-radar-title" className="q-radar-title">
            이 질문의 인용 빈자리 <b>{fmtNum(radar.gap)}</b>곳 — 탈환 난이도 <span className={`radar-diff diff-${radar.difficulty?.key || 'none'}`}>{radar.difficulty?.label || '—'}</span>
          </h2>
          <p className="q-radar-line" data-radar-line="1">
            실제 검진 {fmtNum(radar.measured)}개 URL 중 죽은 링크 {fmtNum(radar.dead)} · HTTP 5xx {fmtNum(radar.err5xx)} · 18개월+ 옛 글 {fmtNum(radar.old)} ({radar.gapPctText}) · 경쟁 도메인 {fmtNum(radar.domains)}개 · AI {fmtNum(radar.aiCount)}곳이 이 답변을 인용합니다.
          </p>
          <LifespanCurve radar={radar} />
          {gapItems.length > 0 ? (
            <>
              <p className="q-radar-ev-title">빈자리 근거 URL — AI가 아직 근거로 대는 주소</p>
              <ol className="radar-evidence-list" data-radar-evidence-list="1">
                {gapItems.map((g) => (
                  <li key={g.url} data-radar-evidence-url={g.url} data-radar-evidence-kind={g.kind}>
                    <span className={`radar-ev-tag ev-${g.kind}`}>{gapLine(g)}</span>
                    <span className="radar-ev-url">{displayText(safeDecodeUrl(g.url))}</span>
                    {g.pageTitle ? <span className="radar-ev-title-text">{displayText(g.pageTitle)}</span> : null}
                    {g.models && g.models.length > 0 ? <span className="radar-ev-models">인용 AI: {g.models.join(', ')}</span> : null}
                  </li>
                ))}
              </ol>
            </>
          ) : (
            <p className="empty-note">이 질문에는 확인된 빈자리(죽은 링크·HTTP 5xx·18개월+ 옛 글)가 없습니다.</p>
          )}
          <p className="q-radar-src" data-radar-src="1" data-row-src="1">
            측정 주 <span className="mono">{radar.week}</span> · 실측 <span className="mono">{fmtDateTime(radar.checkedAt)}</span> KST ·{' '}
            <a href={GENRANK_QUESTION_URL(radar.slug)} target="_blank" rel="noopener noreferrer">
              GenRank.com 질문 원문 ↗
            </a>{' '}
            ·{' '}
            <Link href="/opportunities/" className="radar-q-link">
              빈자리 레이더 전체 순위 →
            </Link>
          </p>
        </div>
        <aside className="q-radar-side">
          <p className="q-radar-side-title">이 빈자리, 내 글로 뺏기</p>
          <p className="q-radar-side-note">질문·빈자리 근거 URL·경쟁 도메인·이미 채택된 최신 인용을 묶어 제목·핵심 근거·발행일 신호 브리프를 복사합니다.</p>
          <RescueBriefButton radar={radar} label="탈환 브리프 복사 — 제목·근거·발행일 신호" small={false} className="radar-copy-block" />
          <Link href="/opportunities/" className="btn btn-line radar-side-link">
            빈자리 레이더 전체 보기
          </Link>
        </aside>
      </div>
    </section>
  );
}

export { fmtDate };
