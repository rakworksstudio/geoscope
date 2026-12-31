import React from 'react';
import { Link } from '../lib/router.jsx';
import { GenRankLink, GENRANK } from './Chrome.jsx';

const BASIS_KO = {
  'jsonld:dateModified': 'JSON-LD dateModified',
  'jsonld:datepublished': 'JSON-LD datePublished',
  'naver:se_publishDate': '네이버 블로그 se_publishDate',
  'naver:blog_date': '네이버 블로그 blog_date',
  'header:last-modified': 'HTTP Last-Modified',
  'meta:article:published_time': 'meta article:published_time',
  'meta:article:modified_time': 'meta article:modified_time',
  'meta:og:updated_time': 'meta og:updated_time',
  'meta:datemodified': 'meta dateModified',
  'url_path': 'URL 경로 날짜',
  'time:datetime': 'time[datetime]',
  'jsonld:uploaddate': 'JSON-LD uploadDate',
};

function Chart({ d }) {
  if (d.id === 'model-age-gap' && Array.isArray(d.chart)) {
    const max = Math.max(...d.chart.map((c) => c.oldPct), 1);
    return (
      <div className="dchart" data-chart="model-age-gap" aria-label="모델별 18개월+ 옛 글 인용 비율">
        {d.chart.map((c) => (
          <div className="dbar-row" key={c.name}>
            <span className="dbar-name">{c.name}</span>
            <span className="dbar-track">
              <span className="dbar-fill" style={{ width: `${Math.max(2, (c.oldPct / max) * 100)}%` }} />
            </span>
            <span className="dbar-val mono">
              {c.oldPct}% <em>{c.old.toLocaleString('ko-KR')}/{c.dated.toLocaleString('ko-KR')}</em>
            </span>
          </div>
        ))}
      </div>
    );
  }
  if (d.id === 'jsonld-basis' && Array.isArray(d.chart)) {
    return (
      <div className="dchart" data-chart="jsonld-basis" aria-label="날짜 근거별 인용 수">
        {d.chart.slice(0, 6).map((c) => (
          <div className="dbar-row" key={c.basis}>
            <span className="dbar-name">{BASIS_KO[c.basis] || c.basis}</span>
            <span className="dbar-track">
              <span className="dbar-fill" style={{ width: `${Math.max(2, c.pct)}%` }} />
            </span>
            <span className="dbar-val mono">
              {c.pct}% <em>{c.count.toLocaleString('ko-KR')}</em>
            </span>
          </div>
        ))}
      </div>
    );
  }
  if (d.id === 'same-answer-span' && Array.isArray(d.evidence)) {
    return (
      <div className="span-ev" data-chart="same-answer-span">
        {d.evidence.slice(0, 3).map((e) => (
          <div className="span-row" key={e.slug}>
            <span className="span-t">{e.text}</span>
            <span className="span-n mono">
              {Math.round(e.youngestAgeDays)}일 ↔ {e.oldestAgeDays.toLocaleString('ko-KR')}일 · 차 {e.gapDays.toLocaleString('ko-KR')}일
            </span>
          </div>
        ))}
      </div>
    );
  }
  return null;
}

function Evidence({ d }) {
  if (d.id === 'model-age-gap') {
    return (
      <ul className="dev-list" data-evidence="model-age-gap">
        {d.evidence.map((e) => (
          <li key={e.model}>
            <span className="mono dev-k">{e.model}</span>
            <span>
              날짜 확인 {e.dated.toLocaleString('ko-KR')} · 옛 글 {e.old.toLocaleString('ko-KR')} ({e.oldPctOfDated}%) · 평균 {e.avgAgeDays.toLocaleString('ko-KR')}일
              {e.oldestUrl ? (
                <>
                  {' '}— 가장 오래된 인용{' '}
                  <a href={e.oldestUrl} target="_blank" rel="noopener noreferrer nofollow" className="src-link">
                    {e.oldestUrl.replace(/^https?:\/\/(www\.)?/, '').slice(0, 46)}… ({e.oldestAgeDays.toLocaleString('ko-KR')}일) ↗
                  </a>
                </>
              ) : null}
              {e.questionSlug ? (
                <>
                  {' · '}
                  <GenRankLink href={GENRANK.question(e.questionSlug)} data-evidence-genrank={e.questionSlug}>
                    GenRank.com 질문 ↗
                  </GenRankLink>
                </>
              ) : null}
            </span>
          </li>
        ))}
      </ul>
    );
  }
  if (d.id === 'same-answer-span') {
    return (
      <ul className="dev-list" data-evidence="same-answer-span">
        {d.evidence.map((e) => (
          <li key={e.slug}>
            <Link href={`/q/${e.slug}/`} className="src-link">
              “{e.text}” 질문 검진표 →
            </Link>{' '}
            <GenRankLink href={GENRANK.question(e.questionSlug || e.slug)} className="src-link dev-genrank" data-evidence-genrank={e.questionSlug || e.slug}>
              GenRank.com 질문 ↗
            </GenRankLink>
            <span className="mono dev-urls">
              최신 {e.youngestUrl.replace(/^https?:\/\/(www\.)?/, '').slice(0, 42)}… ({Math.round(e.youngestAgeDays)}일) · 최고령 {e.oldestUrl.replace(/^https?:\/\/(www\.)?/, '').slice(0, 42)}… ({e.oldestAgeDays.toLocaleString('ko-KR')}일)
            </span>
          </li>
        ))}
      </ul>
    );
  }
  if (d.id === 'jsonld-basis') {
    return (
      <ul className="dev-list" data-evidence="jsonld-basis">
        {d.evidence.map((e) => (
          <li key={e.url}>
            <a href={e.url} target="_blank" rel="noopener noreferrer nofollow" className="src-link">
              {e.pageTitle ? e.pageTitle.slice(0, 52) : e.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 52)} ↗
            </a>
            <span className="mono dev-urls">
              {e.effectiveDate?.slice(0, 10)} · {e.ageDays.toLocaleString('ko-KR')}일 · HTTP {e.httpCode} · {e.dateBasis}
            </span>
            {e.questionSlug ? (
              <>
                {' '}
                <GenRankLink href={GENRANK.question(e.questionSlug)} data-evidence-genrank={e.questionSlug}>
                  GenRank.com 질문 ↗
                </GenRankLink>
              </>
            ) : null}
          </li>
        ))}
      </ul>
    );
  }
  return null;
}

export default function Discoveries({ discoveries }) {
  if (!discoveries?.discoveries?.length) return null;
  const t = discoveries.totals || {};
  return (
    <section id="discoveries" className="disc" data-discoveries="1" aria-labelledby="disc-title">
      <div className="wrap">
        <div className="sec-head">
          <p className="sec-kicker mono">
            <span className="sec-no">02</span> 데이터 발견 · DATA DISCOVERIES
          </p>
          <h2 id="disc-title" className="sec-title">
            AI가 인용한 URL {t.uniqueUrls?.toLocaleString('ko-KR')}건을 직접 열어보니 — 이 서비스가 아니면 알 수 없는 세 가지
          </h2>
          <p className="sec-dek">
            GenRank.com API v2 주간 응답(질문 168항목 × AI 6곳)의 인용 URL을 실제 HTTP GET으로 검진한 실측(<span className="mono">{t.measured?.toLocaleString('ko-KR')}</span>건, 측정 주 {discoveries.week_start})에서만 계산했습니다. 지어낸 값은 없습니다 — 재현: <code className="inline-code">npm run discoveries</code> (
            <code className="inline-code">scripts/v16_discoveries.mjs</code>).
          </p>
        </div>
        <div className="disc-grid">
          {discoveries.discoveries.map((d) => (
            <article key={d.id} className="disc-item" data-discovery={d.id}>
              <p className="mono disc-kicker">{d.kicker}</p>
              {d.stat ? (
                <p className="disc-stat">
                  <span className="disc-num">{d.stat.value}</span>
                  <span className="disc-unit">{d.stat.unit}</span>
                </p>
              ) : null}
              {d.stat?.label ? <p className="disc-statlabel">{d.stat.label}{d.stat.compareLabel ? ` · 비교: ${d.stat.compareLabel} ${d.stat.compareValue}${d.stat.unit === '%' ? '%' : ''}` : ''}</p> : null}
              <h3 className="disc-title">{d.title}</h3>
              <p className="disc-detail">{d.detail}</p>
              <Chart d={d} />
              <Evidence d={d} />
              <details className="disc-method">
                <summary>모수 · 방법 · 재현</summary>
                <p>{d.method}</p>
                <p className="mono">
                  표본: {JSON.stringify(d.sample)} · 재현 <code className="inline-code">{discoveries.command}</code> · 스크립트 <code className="inline-code">{discoveries.script}</code>
                </p>
              </details>
            </article>
          ))}
        </div>
        <p className="disc-src mono">
          출처: GenRank.com API v2 주간 응답 · <GenRankLink href={GENRANK.site} /> · 실측 {String(discoveries.checkedAt || '').slice(0, 10)} · 측정 주 {discoveries.week_start}
        </p>
      </div>
    </section>
  );
}
