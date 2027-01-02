import { Link } from '../lib/router.jsx';
import { GENRANK, GenRankLink } from './Chrome.jsx';

const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');

// v21 — two facts only this service can find (recomputed from the real audit by build_v21_stamp.mjs):
//   1) 인용 반감기 (citation half-life): median age of the citations AI still returns today,
//      overall D-83 — and 20× apart by engine: Google AI Overviews D-302 vs Naver AI Tab D-15.
//   2) 좀비 인용 TOP 5: the oldest 18개월+ pages AI still cites, with URL · date · engine.

function HalfLifeDesktop({ models, axisMax }) {
  const W = 470;
  const X0 = 190;
  const ROW = 38;
  const TOP = 22;
  const H = TOP + models.length * ROW + 4;
  return (
    <svg className="hl-svg hl-svg-d" viewBox={`0 0 700 ${H}`} role="img" aria-label={`엔진별 인용 반감기 — ${models.map((m) => `${m.name} D-${m.halfLifeDays}`).join(', ')}`} data-halflife-svg="desktop">
      {[0, 100, 200, 300].map((t) => (
        <g key={t}>
          <line x1={X0 + (t / axisMax) * W} y1={16} x2={X0 + (t / axisMax) * W} y2={TOP + models.length * ROW - 12} stroke="#c8c2b2" strokeWidth="1" />
          <text x={X0 + (t / axisMax) * W} y={10} textAnchor="middle" className="hl-tick">
            {t === 0 ? '0' : `D-${t}`}
          </text>
        </g>
      ))}
      {models.map((m, i) => {
        const y = TOP + i * ROW;
        return (
          <g key={m.name} data-hl-row={m.name}>
            <text x="0" y={y + 17} className="hl-lab">
              {m.name}
            </text>
            <rect x={X0} y={y + 5} width={W} height="12" fill="#e7e2d6" />
            <rect x={X0} y={y + 5} width={Math.max(2, (m.halfLifeDays / axisMax) * W)} height="12" fill={i === 0 ? '#d9411e' : '#141311'} />
            <text x={682} y={y + 17} textAnchor="end" className="hl-val">
              D-{fmt(m.halfLifeDays)}
            </text>
            <text x={682} y={y + 30} textAnchor="end" className="hl-sub">
              18개월+ {m.oldPct}% · {fmt(m.dated)}건
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function HalfLifeMobile({ models, axisMax }) {
  const W = 360;
  const ROW = 40;
  const H = models.length * ROW;
  return (
    <svg className="hl-svg hl-svg-m" viewBox={`0 0 360 ${H}`} role="img" aria-label={`엔진별 인용 반감기 — ${models.map((m) => `${m.name} D-${m.halfLifeDays}`).join(', ')}`} data-halflife-svg="mobile">
      {models.map((m, i) => {
        const y = i * ROW;
        return (
          <g key={m.name} data-hl-row-m={m.name}>
            <text x="0" y={y + 12} className="hl-lab-m">
              {m.name}
            </text>
            <text x="360" y={y + 12} textAnchor="end" className="hl-val-m">
              D-{fmt(m.halfLifeDays)}
            </text>
            <rect x="0" y={y + 18} width={W} height="10" fill="#e7e2d6" />
            <rect x="0" y={y + 18} width={Math.max(2, (m.halfLifeDays / axisMax) * W)} height="10" fill={i === 0 ? '#d9411e' : '#141311'} />
          </g>
        );
      })}
    </svg>
  );
}

export default function ZombiePanel({ stamps }) {
  const overall = stamps?.overall;
  if (!overall || !overall.models?.length) return null;
  const models = overall.models;
  const axisMax = Math.ceil(Math.max(...models.map((m) => m.halfLifeDays)) / 100) * 100 || 100;
  const zombies = overall.zombies || [];
  const ratio = Math.round((models[0].halfLifeDays / models[models.length - 1].halfLifeDays) * 10) / 10;
  return (
    <section id="halflife" className="zombie" data-zombie-panel="1" aria-labelledby="zombie-title">
      <div className="wrap">
        <div className="sec-head">
          <p className="sec-kicker mono">
            <span className="sec-no">04</span> 인용 반감기 · 좀비 인용 — 이 서비스가 아니면 알 수 없는 사실
          </p>
          <h2 id="zombie-title" className="sec-title">
            AI가 지금 인용하는 글의 절반은 <em>D-{fmt(overall.halfLifeDays)}일</em>이 지나면 밀려난다 — 엔진별로 <em>{ratio}배</em> 차이
          </h2>
          <p className="sec-dek">
            인용 반감기 = 실제 HTTP로 날짜를 읽은 정상 인용 {fmt(overall.dated)}건의 나이 중앙값입니다. Google AI Overviews가 인용하는 글의 절반은 D-{fmt(models[0].halfLifeDays)}일보다 오래됐고, Naver AI Tab은 D-{fmt(models[models.length - 1].halfLifeDays)}일입니다. 가장 오래된 좀비 인용은{' '}
            <strong>{fmt(zombies[0]?.ageDays)}일 전({zombies[0]?.effectiveDate})</strong> 글이며, {(zombies[0]?.models || []).join(' · ')}가 아직 인용합니다.
          </p>
        </div>
        <div className="zombie-grid">
          <figure className="zombie-figure" data-halflife-chart="1">
            <figcaption className="zombie-cap mono">
              <span>엔진별 인용 반감기 D-일 — 인용된 글 나이의 중앙값</span>
              <span>측정 주 {stamps.week_start} · 출처: GenRank.com · 실제 HTTP 검진 {String(stamps.checkedAt || '').slice(0, 10)}</span>
            </figcaption>
            <HalfLifeDesktop models={models} axisMax={axisMax} />
            <HalfLifeMobile models={models} axisMax={axisMax} />
            <p className="zombie-foot mono">반감기 = 지금 인용 중인 글의 절반이 그보다 오래된 나이(중앙값) · 18개월+ = 548일 초과 · 날짜 미상·죽은 링크는 분모에서 제외</p>
          </figure>
          <div className="zombie-list-wrap">
            <h3 className="zombie-sub">좀비 인용 TOP {zombies.length} — AI가 아직 근거로 대는 가장 오래된 옛 글</h3>
            <ol className="zombie-list" data-zombie-list="1">
              {zombies.map((z, i) => (
                <li key={z.url} className="zombie-row" data-zombie-url={z.url} data-zombie-age={z.ageDays}>
                  <span className="zombie-rank mono">{String(i + 1).padStart(2, '0')}</span>
                  <div className="zombie-main">
                    <p className="zombie-age-line">
                      <strong className="mono">{fmt(z.ageDays)}일 전</strong>
                      <span className="mono"> · {z.effectiveDate} · HTTP {z.httpCode ?? '—'}</span>
                      <span className="zombie-models">{(z.models || []).join(' · ')}</span>
                    </p>
                    <p className="zombie-title">{z.pageTitle || z.url}</p>
                    <div className="mono zombie-url-line">
                      <a href={z.url} target="_blank" rel="noopener noreferrer nofollow" className="src-link zombie-url-chunk">
                        {z.domain} 원문 ↗
                      </a>
                      {z.questionSlug ? (
                        <>
                          <span className="zombie-url-sep">·</span>
                          <GenRankLink href={GENRANK.question(z.questionSlug)} className="src-link zombie-url-chunk">
                            GenRank.com 질문 원문 ↗
                          </GenRankLink>
                          <span className="zombie-url-sep">·</span>
                          <Link href={`/q/${z.questionSlug}/`} className="src-link zombie-url-chunk">
                            검진표
                          </Link>
                        </>
                      ) : null}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
            <p className="zombie-note mono" data-orphan-skip="1">
              출처: GenRank.com API v2 주간 응답(측정 주 {stamps.week_start}) × GeoScope 실제 HTTP GET 검진({String(stamps.checkedAt || '').slice(0, 10)}) · 인용 나이 중앙값·좀비 순위는 GeoScope가 계산한 값이며 GenRank.com 공식 의견이 아닙니다.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
