import React from 'react';
import { Link } from '../lib/router.jsx';
import { fmtNum, fmtDate, ageLong, statusLabel, freshnessLabel } from '../lib/format.js';
import { GenRankLink, GENRANK, WeekTag, FreshBar } from '../components/Chrome.jsx';

export default function BrandPage({ brand, totalDomains, weekStart }) {
  if (!brand) return null;
  const b = brand;
  const week = weekStart || '2026-12-20';
  const down = b.other || 0;
  return (
    <main id="main">
      <div className="wrap page-head">
        <p className="sec-kicker mono">
          <span className="sec-no">B</span> 브랜드 페이지 · <Link href="/brands/" className="src-link">브랜드 목록</Link>
        </p>
        <h1 className="page-title brand-h1">{b.domain}</h1>
        <p className="page-dek">
          AI 6곳이 이 도메인을 <strong>{fmtNum(b.mentions)}회</strong> 인용했습니다 — 질문 {fmtNum(b.questionCount)}개 · URL {fmtNum(b.urlCount)}개 · 인용 AI {b.modelCount}곳({b.models.join(', ')}).
          {b.dated ? ` 날짜를 확인한 정상 인용 ${fmtNum(b.dated)}건의 평균 연식은 ${fmtNum(b.avgAgeDays)}일이고, 18개월 넘은 옛 글은 ${fmtNum(b.old)}건(${b.oldPctOfDated}%)입니다.` : ' 날짜를 확인한 정상 인용이 없습니다.'}
        </p>
        <p className="page-meta mono">
          <WeekTag week={week} /> · 실측 2026-12-23 · 전체 {fmtNum(totalDomains)}개 도메인 중 상위 {b.mentions}회 · <Link href={`/?watch=b:${b.domain}#watch`} className="src-link">이 브랜드를 워치리스트에 추가 →</Link>
        </p>
      </div>

      <div className="wrap">
        <div className="statrow" data-brand-stats="1">
          <div className="stat">
            <span className="stat-k mono">인용 언급</span>
            <span className="stat-v">{fmtNum(b.mentions)}</span>
          </div>
          <div className="stat">
            <span className="stat-k mono">인용된 질문</span>
            <span className="stat-v">{fmtNum(b.questionCount)}</span>
          </div>
          <div className="stat">
            <span className="stat-k mono">인용 URL</span>
            <span className="stat-v">{fmtNum(b.urlCount)}</span>
          </div>
          <div className="stat">
            <span className="stat-k mono">정상 응답</span>
            <span className="stat-v">{fmtNum(b.alive)}</span>
          </div>
          <div className="stat stat-red">
            <span className="stat-k mono">18개월+ 옛 글</span>
            <span className="stat-v">{fmtNum(b.old)}</span>
          </div>
          <div className="stat">
            <span className="stat-k mono">죽은 링크</span>
            <span className="stat-v">{fmtNum(b.dead)}</span>
          </div>
        </div>

        <FreshBar fresh={b.fresh} caution={b.caution} old={b.old} unknown={b.unknown} dead={b.dead} down={down} label={`${b.domain} 인용 유통기한 분포`} />

        <section aria-labelledby="brand-urls-title">
          <h2 id="brand-urls-title" className="minihead">
            이 도메인이 인용된 URL {b.allUrlCount > b.topUrls.length ? `(상위 ${b.topUrls.length} / 전체 ${b.allUrlCount})` : `(${b.urls_all || b.topUrls.length})`}
          </h2>
          <div className="table-scroll">
            <table className="ledger" data-brand-urls="1">
              <thead>
                <tr>
                  <th scope="col">페이지</th>
                  <th scope="col">인용 언급</th>
                  <th scope="col">HTTP</th>
                  <th scope="col">유통기한</th>
                  <th scope="col">발행·수정일</th>
                  <th scope="col">나이</th>
                  <th scope="col">인용 AI</th>
                </tr>
              </thead>
              <tbody>
                {b.topUrls.map((u) => (
                  <tr key={u.url}>
                    <td>
                      <a href={u.url} target="_blank" rel="noopener noreferrer nofollow" className="src-link">
                        {u.title ? u.title.slice(0, 60) : u.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 60)}
                      </a>
                      <span className="mono cell-sub">{u.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 72)}</span>
                    </td>
                    <td className="mono">{u.mentions}</td>
                    <td className="mono">{u.httpCode ?? '—'}</td>
                    <td>
                      <span className={`fresh fresh-${u.freshness}`}>{freshnessLabel(u.freshness)}</span>
                    </td>
                    <td className="mono">{fmtDate(u.effectiveDate)}</td>
                    <td className="mono">{u.ageMonths !== null ? ageLong(u.ageMonths) : '—'}</td>
                    <td className="cell-models">{(u.models || []).join(', ')}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        <section aria-labelledby="brand-q-title">
          <h2 id="brand-q-title" className="minihead">
            이 브랜드가 인용된 질문 {b.allQuestionCount > b.questions.length ? `(상위 ${b.questions.length} / 전체 ${b.allQuestionCount})` : ''}
          </h2>
          <ol className="qlist" data-brand-questions="1">
            {b.questions.map((q) => (
              <li key={q.slug} className="qlist-row">
                <Link href={`/q/${q.slug}/`} className="radar-q">
                  “{q.text}”
                </Link>
                <span className="mono qlist-meta">
                  {q.categoryName} · 인용 언급 {q.mentions}회 · AI {q.models}곳
                </span>
                <span className="qlist-links">
                  <Link href={`/?q=${q.slug}#swap`} className="textlink">
                    교체 랩 →
                  </Link>
                  <GenRankLink href={GENRANK.question(q.slug)} />
                </span>
              </li>
            ))}
          </ol>
        </section>

        <p className="page-meta mono">
          출처: GenRank.com API v2 주간 응답 인용 도메인(측정 주 {week}) · GeoScope 실제 HTTP 검진 2026-12-23 · 생존·유통기한 판정은 GeoScope 계산값이며 GenRank.com 공식 의견이 아닙니다. · <GenRankLink href={GENRANK.site} />
        </p>
      </div>
    </main>
  );
}
