import { useState } from 'react';
import { Link } from '../lib/router.jsx';
import { GENRANK, GenRankLink } from './Chrome.jsx';
import { AGE_PRESETS, ageClass, expirySummary, parseAge } from '../lib/expiry.js';

// GeoScope v20 — the ONE first-screen hero visualization (own inline SVG, no chart library):
//   "같은 질문, 같은 주간 — AI 6곳은 31배 다른 연식의 글을 인용한다"
// Every number comes from discovery #1 (`model-age-gap`) computed from the committed real
// measurements (GenRank.com API v2 주간 응답 1,008건 × GeoScope 실제 HTTP 4,428건).
// The engine chips + age chips are the one-click **engine swap simulator / citation expiry
// calculator** (logic in lib/expiry.js); the weekly diff strip below it is the revisit hook
// (2026-12-20 snapshot vs the live 2026-12-27 week — scripts/build_v19_weekly.mjs).
//
// v20 refinements: the right panel breathes (bigger type, more line-height, grouped score row),
// the expiry result is compressed to a status badge + one headline number + one supporting line
// (the full sentence and the engine-vs-engine note sit in a folded "계산 문장" details), and the
// weekly diff rows are laid out as scannable chip rows.

const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');

function GapBarsDesktop({ chart, selected, axisMax }) {
  const W = 424;
  const X0 = 176;
  const ROW = 45;
  const TOP = 22;
  const H = TOP + chart.length * ROW + 2;
  const xAt = (pct) => X0 + (Math.min(pct, axisMax) / axisMax) * W;
  return (
    <svg
      className="gap-svg gap-svg-d"
      viewBox={`0 0 720 ${H}`}
      role="img"
      aria-label={`AI 엔진별 18개월+ 옛 글 인용 비율 — ${chart.map((c) => `${c.name} ${c.oldPct}%`).join(', ')}`}
      data-gap-svg="desktop"
    >
      {[0, 20, 40].map((t) => (
        <g key={t}>
          <line x1={xAt(t)} y1={14} x2={xAt(t)} y2={TOP + chart.length * ROW - 10} stroke="#c8c2b2" strokeWidth="1" />
          <text x={xAt(t)} y={10} textAnchor="middle" className="gap-tick">
            {t === 0 ? '0' : `${t}%`}
          </text>
        </g>
      ))}
      {chart.map((c, i) => {
        const y = TOP + i * ROW;
        const on = c.name === selected;
        return (
          <g key={c.name} data-gap-row={c.name} data-gap-on={on ? '1' : '0'}>
            <text x="0" y={y + 17} className={`gap-lab${on ? ' is-on' : ''}`}>
              {c.name}
            </text>
            <rect x={X0} y={y + 5} width={W} height="13" fill="#e7e2d6" />
            <rect x={X0} y={y + 5} width={Math.max(2, (c.oldPct / axisMax) * W)} height="13" fill={on ? '#d9411e' : '#141311'} />
            <text x="612" y={y + 17} className="gap-val">
              {c.oldPct}%
            </text>
            <text x="612" y={y + 31} className="gap-sub">
              {fmt(c.old)}/{fmt(c.dated)} · 평균 {fmt(c.avgAgeDays)}일
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function GapBarsMobile({ chart, selected, axisMax }) {
  const W = 360;
  const ROW = 45;
  const TOP = 4;
  const H = TOP + chart.length * ROW - 6;
  return (
    <svg
      className="gap-svg gap-svg-m"
      viewBox={`0 0 360 ${H}`}
      role="img"
      aria-label={`AI 엔진별 18개월+ 옛 글 인용 비율 — ${chart.map((c) => `${c.name} ${c.oldPct}%`).join(', ')}`}
      data-gap-svg="mobile"
    >
      {chart.map((c, i) => {
        const y = TOP + i * ROW;
        const on = c.name === selected;
        return (
          <g key={c.name} data-gap-row-m={c.name} data-gap-on={on ? '1' : '0'}>
            <text x="0" y={y + 12} className={`gap-lab${on ? ' is-on' : ''}`}>
              {c.name}
            </text>
            <text x="360" y={y + 12} textAnchor="end" className="gap-val">
              {c.oldPct}%
            </text>
            <rect x="0" y={y + 18} width={W} height="11" fill="#e7e2d6" />
            <rect x="0" y={y + 18} width={Math.max(2, (c.oldPct / axisMax) * W)} height="11" fill={on ? '#d9411e' : '#141311'} />
          </g>
        );
      })}
    </svg>
  );
}

export default function HeroGap({ discoveries, weekly }) {
  const d = (discoveries?.discoveries || []).find((x) => x.id === 'model-age-gap');
  const chart = Array.isArray(d?.chart) ? d.chart : [];
  const [engine, setEngine] = useState(chart[0]?.name || '');
  const [ageDays, setAgeDays] = useState(30);
  if (!chart.length) return null;

  const cur = chart.find((c) => c.name === engine) || chart[0];
  const most = chart[0];
  const least = chart[chart.length - 1];
  const avgRatio = Math.round((most.avgAgeDays / least.avgAgeDays) * 10) / 10;
  const axisMax = Math.ceil(Math.max(...chart.map((c) => c.oldPct)) / 10) * 10 || 50;
  const noDateModel = chart.find((c) => c.unknownPct >= 50);
  const ageNum = parseAge(ageDays);
  const sum = expirySummary(cur, ageNum);
  const week = discoveries.week_start || '2026-12-20';
  const wq = weekly?.questions || [];

  return (
    <section id="gap" className="hero hero-v19 hero-detail" data-hero-gap="1" data-hero-v20="1" data-gap-section="1" aria-labelledby="detail-gap-title">
      <div className="wrap">
        <div className="hero-v19-top">
          <div className="hero-v19-copy hero-copy">
            <p className="kicker mono">
              <span>
                월요일 09:00 <span className="kicker-sep">/</span>{' '}
              </span>
              <span>
                주간 AI 인용 보고 30분 전 <span className="kicker-sep">/</span>{' '}
              </span>
              <span>발견 01</span>
            </p>
            <h2 id="detail-gap-title" className="hero-title">
              같은 질문, 같은 주간 — AI 6곳은 <em>{Math.round(most.oldPct / least.oldPct)}배</em> 다른 연식의 글을 인용한다
            </h2>
            <p className="hero-line">
              {most.name}가 인용한 글은 <b>{most.oldPct}%</b>가 18개월+ 옛 글, {least.name}은 <b>{least.oldPct}%</b>. 엔진별 인용 유통기한을 실측하고, 경쟁사가 가져간 인용 1칸을 되찾을 패치 4종을 만듭니다.
            </p>
          </div>
          <div className="hero-cta">
            <a href="#swap" className="btn btn-red btn-lg" data-hero-cta="1">
              내 URL 비교하기 ↓
            </a>
            <p className="hero-cta-note mono">
              실제 HTTP GET · AI 키 없음 · 결과는 브라우저에만 · <GenRankLink href={GENRANK.site} />
            </p>
          </div>
        </div>

        <div className="gap-stage hero-side">
          <figure className="gap-figure" data-gap-chart="1">
            <figcaption className="gap-fig-cap">
              <span className="mono gap-fig-k">AI 엔진별 18개월+ 옛 글 인용 비율 — 날짜를 확인한 정상 인용 기준</span>
              <span className="mono gap-fig-meta">
                측정 주 {week} · <GenRankLink href={GENRANK.site}>출처: GenRank.com ↗</GenRankLink>
              </span>
            </figcaption>
            <GapBarsDesktop chart={chart} selected={cur.name} axisMax={axisMax} />
            <GapBarsMobile chart={chart} selected={cur.name} axisMax={axisMax} />
            <p className="gap-foot mono">
              18개월+ = 나이 548일 초과 · 응답 1,008건(질문 168항목 × AI 6곳)의 인용 URL을 실제 HTTP로 열어 날짜를 읽음
              {noDateModel ? ` · ${noDateModel.name}는 정상 인용의 ${noDateModel.unknownPct}%에서 날짜를 읽지 못해 날짜 확인 ${fmt(noDateModel.dated)}건 기준` : ''}
            </p>
          </figure>

          <div className="gap-sim" data-gap-simulator="1" data-selected-engine={cur.name}>
            <p className="gap-k mono">엔진 고르기 — 클릭 한 번으로 교체 시뮬레이션</p>
            <div className="gap-chips" role="group" aria-label="AI 엔진 선택">
              {chart.map((c) => (
                <button
                  key={c.name}
                  type="button"
                  className={`gap-chip${c.name === cur.name ? ' is-on' : ''}`}
                  aria-pressed={c.name === cur.name}
                  data-engine-btn={c.name}
                  onClick={() => setEngine(c.name)}
                >
                  {c.name}
                </button>
              ))}
            </div>
            <div className="gap-panel" aria-live="polite" data-engine-panel={cur.name}>
              <div className="gap-score">
                <strong className="gap-score-num" data-engine-oldpct="1">
                  {cur.oldPct}%
                </strong>
                <div className="gap-score-copy">
                  <p className="gap-score-title">18개월+ 옛 글</p>
                  <p className="gap-score-sub">
                    날짜 확인 {fmt(cur.dated)}건 중 {fmt(cur.old)}건
                  </p>
                </div>
              </div>
              <p className="gap-facts mono" data-engine-facts="1">
                평균 인용 나이 <b>{fmt(cur.avgAgeDays)}일</b>
                {cur.oldestUrl ? (
                  <>
                    {' · '}가장 오래된 인용{' '}
                    <a href={cur.oldestUrl} target="_blank" rel="noopener noreferrer nofollow" className="src-link">
                      {fmt(cur.oldestAgeDays)}일 ↗
                    </a>
                  </>
                ) : null}
              </p>
              <p className="gap-facts gap-facts-src mono">
                측정 주 {week} · 출처: GenRank.com
                {cur.oldestQuestionSlug ? (
                  <>
                    {' · '}
                    <GenRankLink href={GENRANK.question(cur.oldestQuestionSlug)} data-hero-genrank={cur.oldestQuestionSlug}>
                      질문 원문 ↗
                    </GenRankLink>
                  </>
                ) : null}
              </p>

              <div className="gap-calc" data-expiry-calc="1">
                <p className="gap-k mono" id="gap-calc-label">
                  인용 유통기한 계산 — 내 글 나이
                </p>
                <div className="gap-age-row">
                  {AGE_PRESETS.map((p) => (
                    <button
                      key={p.days}
                      type="button"
                      className={`gap-age-chip${ageNum === p.days ? ' is-on' : ''}`}
                      aria-pressed={ageNum === p.days}
                      data-age-preset={p.days}
                      onClick={() => setAgeDays(p.days)}
                    >
                      {p.label}
                    </button>
                  ))}
                  <span className="gap-age-input-wrap mono">
                    <input
                      id="gap-age"
                      type="number"
                      min="0"
                      max="3650"
                      step="1"
                      inputMode="numeric"
                      className="gap-age-input"
                      value={ageDays}
                      onChange={(e) => setAgeDays(parseAge(e.target.value))}
                      data-age-input="1"
                      aria-label="내 글 나이(일)"
                    />{' '}
                    일
                  </span>
                </div>
                <div className={`gap-result gap-result-${sum.cls}`} aria-live="polite" data-expiry-result={sum.cls}>
                  <span className={`gap-badge gap-badge-${sum.cls}`} data-expiry-badge="1">
                    {sum.label}
                  </span>
                  <p className="gap-result-main" data-expiry-main="1">
                    {sum.head}
                  </p>
                  <p className="gap-result-sub" data-expiry-sub="1">
                    {sum.sub}
                  </p>
                </div>
                <details className="gap-more" data-expiry-more="1">
                  <summary>계산 문장 · 엔진별 기대 나이</summary>
                  <p className="gap-calc-out" data-expiry-out="1" data-age-class={ageClass(ageNum)}>
                    {sum.full}
                  </p>
                  <p className="gap-calc-swap mono">
                    날짜 미상 {cur.unknownPct}% · 인용 고유 URL {fmt(cur.citedUrls)}개 · 엔진별 기대 나이 {fmt(most.avgAgeDays)}일 ↔ {fmt(least.avgAgeDays)}일 ({avgRatio}배)
                  </p>
                </details>
              </div>
            </div>
          </div>
        </div>

        {wq.length ? (
          <div className="weekly" data-weekly-diff="1">
            <p className="weekly-k mono">
              <span>이번 주 인용 교체 · </span>
              <span>지난주 스냅샷 {weekly.snapshotWeek} → 이번 주 {weekly.liveWeek} · </span>
              <span>GenRank.com API v2 실측</span>
            </p>
            <ol className="weekly-list">
              {wq.map((q) => (
                <li key={q.slug} className="weekly-row" data-weekly-slug={q.slug}>
                  <Link href={`/q/${q.slug}/`} className="weekly-q">
                    “{q.text}”
                  </Link>
                  <span className="weekly-nums mono">
                    <span className="wk-count">인용 {q.snapshotUrls.length}→{q.liveUrls.length}</span>
                    <b className="wk-add">신규 +{q.added}</b>
                    <b className="wk-gone">사라짐 −{q.removed}</b>
                    <span className="wk-kept">유지 {q.kept}</span>
                    <span className="wk-pct">{q.removedPctOfSnapshot}% 교체</span>
                  </span>
                  <span className="weekly-src mono">
                    측정 주 {weekly.liveWeek} ·{' '}
                    <GenRankLink href={GENRANK.question(q.slug)} data-weekly-genrank={q.slug}>
                      GenRank.com 질문 원문 ↗
                    </GenRankLink>
                  </span>
                </li>
              ))}
            </ol>
            <p className="weekly-why">
              다음 측정 주 <strong>{weekly.nextWeekStart}</strong>가 나오면 워치리스트에 담은 질문·브랜드에서 바뀐 인용만 배지로 보여줍니다 —{' '}
              <Link href="#watch" className="src-link">
                워치리스트에 담기
              </Link>
            </p>
          </div>
        ) : null}

        <div className="hero-v19-foot">
          <p className="persona persona-v18">
            <strong>이 서비스를 여는 사람과 순간 —</strong> 주간 AI 인용 보고 30분 전, 경쟁사에 뺏긴 답변 한 칸을 되찾아야 하는 인하우스 SEO·콘텐츠 리드.
          </p>
          <nav className="static-routes mono" data-static-routes="1" aria-label="대표 정적 주소">
            정적 주소 285개 · 질문 <Link href="/q/food-beer-best-wheat-beer/">/q/food-beer-best-wheat-beer/</Link> · 브랜드 <Link href="/b/blog.naver.com/">/b/blog.naver.com/</Link> · 카테고리{' '}
            <Link href="/c/products-food-beer/">/c/products-food-beer/</Link> · <Link href="/questions/">질문 166</Link> · <Link href="/brands/">브랜드 72</Link>
          </nav>
        </div>
      </div>
    </section>
  );
}
