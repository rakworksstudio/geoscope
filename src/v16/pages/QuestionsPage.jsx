import React, { useMemo, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { fmtNum } from '../lib/format.js';
import { GenRankLink, GENRANK, WeekTag } from '../components/Chrome.jsx';

export default function QuestionsPage({ questions = [], weekStart = '2026-12-20' }) {
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return questions;
    return questions.filter((x) => `${x.questionText} ${x.categoryName} ${x.slug}`.toLowerCase().includes(n));
  }, [questions, q]);
  return (
    <main id="main">
      <div className="wrap page-head">
        <p className="sec-kicker mono">
          <span className="sec-no">Q</span> 질문 166개
        </p>
        <h1 className="page-title">GenRank.com 주간 질문 166개 — 질문마다 인용 출처 검진표</h1>
        <p className="page-dek">
          질문마다 개별 주소(<span className="mono">/q/&lt;slug&gt;/</span>)가 있고, AI 6곳의 응답에서 인용된 URL을 실제 HTTP로 검진한 생존·유통기한 표와 빈자리 레이더, 실시간 API v2 검진이 함께 열립니다. 질문을 찾아 교체 랩(<span className="mono">/?q=&lt;slug&gt;#swap</span>)으로 바로 넘어가세요.
        </p>
        <p className="page-meta mono">
          <WeekTag week={weekStart} /> · 실측 2026-12-23 · <GenRankLink href={GENRANK.site} />
        </p>
      </div>
      <div className="wrap">
        <div className="filter-bar">
          <div className="field filter-search">
            <label htmlFor="qs-search" className="field-label mono">
              질문·카테고리 검색
            </label>
            <input id="qs-search" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 중고거래, 밀맥주, 헬스장" data-qs-search="1" />
          </div>
          <p className="filter-count mono" role="status" data-qs-count="1">
            {rows.length}개 질문
          </p>
        </div>
        {rows.length === 0 ? (
          <div className="state-box state-empty" data-qs-empty="1">
            <p className="mono state-code">“{q}”에 맞는 질문 없음</p>
            <p className="state-line">질문 문장·카테고리 이름으로 검색하세요. 추천 질문 3개를 열어 볼 수도 있습니다.</p>
            <div className="state-actions">
              <button type="button" className="btn btn-solid" onClick={() => setQ('')}>
                검색어 지우기
              </button>
              {questions.slice(0, 3).map((x) => (
                <Link key={x.slug} href={`/q/${x.slug}/`} className="btn btn-ghost">
                  “{x.questionText.slice(0, 16)}…”
                </Link>
              ))}
            </div>
          </div>
        ) : (
          <ol className="qlist" data-qs-list="1">
            {rows.map((x) => (
              <li key={x.slug} className="qlist-row">
                <Link href={`/q/${x.slug}/`} className="radar-q">
                  “{x.questionText}”
                </Link>
                <span className="mono qlist-meta">
                  {x.categoryName} · 실측 {fmtNum(x.measured)} URL · 정상 {fmtNum(x.status?.alive)} · 옛 글 {fmtNum(x.freshnessOfAlive?.old)} · 죽은 링크 {fmtNum(x.status?.dead)}
                </span>
                <span className="qlist-links">
                  <Link href={`/?q=${x.slug}#swap`} className="textlink">
                    교체 랩 →
                  </Link>
                  <GenRankLink href={GENRANK.question(x.slug)} />
                </span>
              </li>
            ))}
          </ol>
        )}
      </div>
    </main>
  );
}
