import React, { useMemo, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { fmtNum } from '../lib/format.js';
import { WeekTag } from '../components/Chrome.jsx';

export default function BrandsPage({ brands = [], totalDomains = 0, weekStart = '2026-12-20' }) {
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return brands;
    return brands.filter((b) => b.domain.toLowerCase().includes(n));
  }, [brands, q]);
  return (
    <main id="main">
      <div className="wrap page-head">
        <p className="sec-kicker mono">
          <span className="sec-no">B</span> 브랜드 = AI가 인용한 도메인
        </p>
        <h1 className="page-title">AI 답변이 근거로 댄 도메인 {fmtNum(totalDomains)}곳 중 상위 {brands.length}곳</h1>
        <p className="page-dek">
          GenRank.com API v2 주간 응답(질문 166개 × AI 6곳)의 인용 URL을 도메인별로 묶고, 실제 HTTP 검진(생존·발행일·유통기한)을 붙였습니다. 상위 {brands.length}개 브랜드는 각각 개별 주소(<span className="mono">/b/&lt;도메인&gt;/</span>)를 가진 페이지로 열립니다. 어느 질문에서 인용됐고, 인용이 얼마나 낡았으며, 어디에 빈자리가 열렸는지 확인하세요.
        </p>
        <p className="page-meta mono">
          <WeekTag week={weekStart} /> · 실측 2026-12-23 · 인용 언급 = AI 응답에 등장한 인용 횟수
        </p>
      </div>
      <div className="wrap">
        <div className="filter-bar">
          <div className="field filter-search">
            <label htmlFor="brand-q" className="field-label mono">
              도메인 검색
            </label>
            <input id="brand-q" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: naver, news, blog" data-brand-search="1" />
          </div>
          <p className="filter-count mono" role="status">
            {rows.length}곳
          </p>
        </div>
        {rows.length === 0 ? (
          <div className="state-box state-empty" data-brand-empty="1">
            <p className="mono state-code">“{q}”에 맞는 브랜드 없음</p>
            <p className="state-line">상위 {brands.length}곳 밖의 도메인은 아직 개별 페이지가 없습니다. 검색어를 비우고 다시 보세요.</p>
            <button type="button" className="btn btn-solid" onClick={() => setQ('')}>
              검색어 지우기
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="ledger" data-brand-table="1">
              <thead>
                <tr>
                  <th scope="col">#</th>
                  <th scope="col">브랜드(도메인)</th>
                  <th scope="col">인용 언급</th>
                  <th scope="col">질문</th>
                  <th scope="col">AI</th>
                  <th scope="col">정상</th>
                  <th scope="col">18개월+ 옛 글</th>
                  <th scope="col">죽은 링크</th>
                  <th scope="col">평균 인용 연식</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b, i) => (
                  <tr key={b.domain}>
                    <td className="mono">{String(i + 1).padStart(2, '0')}</td>
                    <td>
                      <Link href={`/b/${b.domain}/`} className="src-link">
                        {b.domain}
                      </Link>
                    </td>
                    <td className="mono">
                      <strong>{fmtNum(b.mentions)}</strong>
                    </td>
                    <td className="mono">{fmtNum(b.questionCount)}</td>
                    <td className="mono">{b.modelCount}</td>
                    <td className="mono">{fmtNum(b.alive)}</td>
                    <td className="mono">
                      {fmtNum(b.old)} <span className="cell-sub">{b.dated ? `(${b.oldPctOfDated}%)` : ''}</span>
                    </td>
                    <td className="mono">{fmtNum(b.dead)}</td>
                    <td className="mono">{b.avgAgeDays !== null ? `${fmtNum(b.avgAgeDays)}일` : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </main>
  );
}
