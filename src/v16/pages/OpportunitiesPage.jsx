import React, { useEffect, useMemo, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { rescueBrief, gapLine } from '../lib/radar.js';
import { fmtNum } from '../lib/format.js';
import { CopyButton, GenRankLink, GENRANK, WeekTag } from '../components/Chrome.jsx';

const DIFFS = [
  { key: 'all', label: '전체' },
  { key: 'easy', label: '쉬움' },
  { key: 'medium', label: '보통' },
  { key: 'hard', label: '어려움' },
  { key: 'none', label: '빈자리 없음' },
];

export default function OpportunitiesPage({ opportunities, initialQuery = '' }) {
  const [q, setQ] = useState(initialQuery);
  const [diff, setDiff] = useState('all');
  // v17 F-3: App reads ?q= only after hydration (SSR first render has no query), so sync it here.
  useEffect(() => {
    if (initialQuery) setQ(initialQuery);
  }, [initialQuery]);
  const opp = opportunities;
  const t = opp.totals;
  const week = opp.week_start;

  const counts = useMemo(
    () => ({
      all: opp.questions.length,
      easy: opp.questions.filter((x) => x.difficulty?.key === 'easy').length,
      medium: opp.questions.filter((x) => x.difficulty?.key === 'medium').length,
      hard: opp.questions.filter((x) => x.difficulty?.key === 'hard').length,
      none: opp.questions.filter((x) => x.difficulty?.key === 'none').length,
    }),
    [opp.questions],
  );

  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return opp.questions.filter((x) => {
      if (diff !== 'all' && x.difficulty?.key !== diff) return false;
      if (!needle) return true;
      return `${x.text} ${x.categoryName} ${(x.topDomains || []).map((d) => d.domain).join(' ')}`.toLowerCase().includes(needle);
    });
  }, [opp.questions, q, diff]);

  const reset = () => {
    setQ('');
    setDiff('all');
  };

  return (
    <main id="main">
      <div className="wrap page-head">
        <p className="sec-kicker mono">
          <span className="sec-no">R</span> 빈자리 레이더 · DEAD CITATION RESCUE
        </p>
        <h1 className="page-title">AI가 아직 인용 중인 빈자리 {fmtNum(t.gapSlots)}자리 — 이번 주에 뺏을 질문 166개</h1>
        <p className="page-dek">
          죽은 링크(HTTP 404·410) · HTTP 5xx · 18개월 넘은 옛 글은 링크 검사 도구의 “오류”가 아니라 <strong>내 새 글이 들어갈 수 있는 인용 자리</strong>입니다. 차단(403·429)·봇 확인 대기(202)·무응답·검사 불가는 “확인하지 못함”이라 빈자리로 세지 않습니다. 질문 {fmtNum(t.questions)}개 중 {fmtNum(t.withGap)}개에 빈자리 — 쉬움 {fmtNum(t.easy)} · 보통 {fmtNum(t.medium)} · 어려움 {fmtNum(t.hard)} · 없음 {fmtNum(t.noGap)}.
        </p>
        <p className="page-meta mono">
          <WeekTag week={week} /> · 실측 2026-12-23 · 실제 HTTP GET {fmtNum(t.uniqueMeasured)} URL · <GenRankLink href={GENRANK.site} />
        </p>
      </div>

      <div className="wrap">
        <div className="filter-bar" data-opp-filters="1">
          <div className="field filter-search">
            <label htmlFor="opp-q" className="field-label mono">
              질문·카테고리·경쟁 도메인 검색
            </label>
            <input id="opp-q" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 중고거래, 헬스장, blog.naver.com" data-opp-search="1" />
          </div>
          <div className="diff-tabs" role="tablist" aria-label="탈환 난이도 필터">
            {DIFFS.map((d) => (
              <button key={d.key} type="button" role="tab" aria-selected={diff === d.key} className={`chip${diff === d.key ? ' is-on' : ''}`} onClick={() => setDiff(d.key)} data-opp-diff={d.key}>
                {d.label} <span className="mono">{counts[d.key]}</span>
              </button>
            ))}
          </div>
        </div>
        <p className="filter-count mono" role="status" data-opp-count="1">
          {rows.length}개 질문
        </p>

        {rows.length === 0 ? (
          <div className="state-box state-empty" data-opp-empty="1">
            <p className="mono state-code">조건에 맞는 빈자리 질문 0개</p>
            <p className="state-line">“{q}” · {DIFFS.find((d) => d.key === diff)?.label} 조건에 맞는 질문이 없습니다. 검색어를 지우거나 필터를 초기화하세요.</p>
            <div className="state-actions">
              <button type="button" className="btn btn-solid" onClick={reset} data-opp-reset="1">
                필터 초기화
              </button>
              {opp.questions.slice(0, 3).map((x) => (
                <Link key={x.slug} href={`/q/${x.slug}/`} className="btn btn-ghost">
                  “{x.text.slice(0, 16)}…”
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <ol className="radar-list radar-full" data-radar-list="1">
            {rows.map((x) => (
              <li key={x.slug} className="radar-row" data-radar-slug={x.slug} data-rank={x.rank}>
                <span className="radar-rank mono">{String(x.rank).padStart(3, '0')}</span>
                <div className="radar-main">
                  <Link href={`/q/${x.slug}/`} className="radar-q">
                    “{x.text}”
                  </Link>
                  <p className="radar-meta mono">
                    {x.categoryName} · 빈자리 {x.gap}자리 ({x.gapPctText}) · 죽은 링크 {x.dead} · 5xx {x.err5xx} · 옛 글 {x.old} · 경쟁 도메인 {x.domains} · AI {x.aiCount}곳
                  </p>
                  {x.gapItems?.length ? (
                    <ul className="gap-items">
                      {x.gapItems.slice(0, 3).map((g) => (
                        <li key={g.url}>
                          <span className="mono gap-kind">{gapLine(g)}</span> <span className="gap-title">{g.pageTitle?.slice(0, 56) || g.domain}</span>
                        </li>
                      ))}
                    </ul>
                  ) : null}
                  <p className="radar-domains">
                    경쟁 상위: {(x.topDomains || []).slice(0, 4).map((d) => `${d.domain}(${d.count})`).join(' · ')}
                  </p>
                </div>
                <div className="radar-side">
                  <span className={`diff-badge diff-${x.difficulty?.key || 'none'}`}>{x.difficulty?.label || '—'}</span>
                  <CopyButton text={() => rescueBrief(x)} label="탈환 브리프 복사" copiedLabel="브리프 복사됨" className="btn btn-ghost btn-sm" testid={`radar-brief-${x.slug}`} />
                  <Link href={`/?q=${x.slug}#swap`} className="textlink">
                    교체 랩에서 시작 →
                  </Link>
                  <GenRankLink href={GENRANK.question(x.slug)} />
                </div>
              </li>
            ))}
          </ol>
        )}

        <section className="catrank" aria-labelledby="catrank-title">
          <h2 id="catrank-title" className="minihead">
            카테고리 42개 빈자리 순위
          </h2>
          <div className="table-scroll">
            <table className="ledger">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">카테고리</th>
                  <th scope="col">질문</th>
                  <th scope="col">빈자리</th>
                  <th scope="col">비율</th>
                  <th scope="col">죽은 링크</th>
                  <th scope="col">5xx</th>
                  <th scope="col">18개월+</th>
                  <th scope="col">최대 빈자리 질문</th>
                </tr>
              </thead>
              <tbody>
                {(opp.categoryRank || []).map((c) => (
                  <tr key={c.key}>
                    <td className="mono">{c.rank}</td>
                    <td>
                      <Link href={`/c/${c.key}/`} className="src-link">
                        {c.name_ko}
                      </Link>
                    </td>
                    <td className="mono">{c.questions}</td>
                    <td className="mono">
                      <strong>{c.gap}</strong>
                    </td>
                    <td className="mono">{c.gapPctText}</td>
                    <td className="mono">{c.dead}</td>
                    <td className="mono">{c.err5xx}</td>
                    <td className="mono">{c.old}</td>
                    <td>
                      <Link href={`/q/${c.topQuestionSlug}/`} className="src-link">
                        {c.topQuestionText}
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <p className="page-meta mono">
          산식: 빈자리 = 죽은 링크(404·410) + HTTP 5xx + 18개월 초과 옛 글(발행·수정일 기준). 차단·봇 확인 대기·무응답·검사 불가는 제외. 출처: GenRank.com API v2 측정 주 {week} · GeoScope 실제 HTTP 검진 2026-12-23.
        </p>
      </div>
    </main>
  );
}
