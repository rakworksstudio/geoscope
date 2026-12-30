import React, { useMemo, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { fmtNum } from '../lib/format.js';
import { WeekTag } from '../components/Chrome.jsx';

export default function CategoriesPage({ categories = [], weekStart = '2026-12-20' }) {
  const [q, setQ] = useState('');
  const rows = useMemo(() => {
    const n = q.trim().toLowerCase();
    if (!n) return categories;
    return categories.filter((c) => `${c.name_ko} ${c.name_en} ${c.group} ${c.key}`.toLowerCase().includes(n));
  }, [categories, q]);
  const groups = useMemo(() => [...new Set(categories.map((c) => c.group))], [categories]);
  return (
    <main id="main">
      <div className="wrap page-head">
        <p className="sec-kicker mono">
          <span className="sec-no">C</span> 카테고리 42개
        </p>
        <h1 className="page-title">GenRank.com 카테고리별 AI 인용 출처 유통기한</h1>
        <p className="page-dek">
          카테고리마다 개별 주소(<span className="mono">/c/&lt;key&gt;/</span>)가 있습니다. 질문 {fmtNum(categories.reduce((n, c) => n + (c.questionCount || 0), 0))}개의 AI 6곳 답변에서 인용된 URL을 실제 HTTP로 검진한 정상·오래됨(18개월+)·죽은 링크·차단·확인 못함을 카테고리별로 정리했습니다.
        </p>
        <p className="page-meta mono">
          <WeekTag week={weekStart} /> · 실측 2026-12-23 · 그룹 {groups.length}개
        </p>
      </div>
      <div className="wrap">
        <div className="filter-bar">
          <div className="field filter-search">
            <label htmlFor="cat-q" className="field-label mono">
              카테고리 검색
            </label>
            <input id="cat-q" className="input" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 헬스장, AI, 호텔" data-cat-search="1" />
          </div>
          <p className="filter-count mono" role="status">
            {rows.length}개 카테고리
          </p>
        </div>
        {rows.length === 0 ? (
          <div className="state-box state-empty" data-cat-empty="1">
            <p className="mono state-code">“{q}”에 맞는 카테고리 없음</p>
            <p className="state-line">카테고리 이름·영문 이름·그룹으로 검색하세요.</p>
            <button type="button" className="btn btn-solid" onClick={() => setQ('')}>
              검색어 지우기
            </button>
          </div>
        ) : (
          <div className="table-scroll">
            <table className="ledger" data-cat-table="1">
              <thead>
                <tr>
                  <th scope="col">카테고리</th>
                  <th scope="col">그룹</th>
                  <th scope="col">질문</th>
                  <th scope="col">실측 URL</th>
                  <th scope="col">정상</th>
                  <th scope="col">최신</th>
                  <th scope="col">주의</th>
                  <th scope="col">18개월+</th>
                  <th scope="col">죽은 링크</th>
                  <th scope="col">차단·확인 못함</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.key}>
                    <td>
                      <Link href={`/c/${c.key}/`} className="src-link">
                        {c.name_ko}
                      </Link>
                      <span className="mono cell-sub">{c.name_en}</span>
                    </td>
                    <td>{c.group}</td>
                    <td className="mono">{c.questionCount}</td>
                    <td className="mono">{fmtNum(c.measured)}</td>
                    <td className="mono">{fmtNum(c.alive)}</td>
                    <td className="mono">{fmtNum(c.fresh)}</td>
                    <td className="mono">{fmtNum(c.caution)}</td>
                    <td className="mono">
                      <strong>{fmtNum(c.old)}</strong>
                    </td>
                    <td className="mono">{fmtNum(c.dead)}</td>
                    <td className="mono">{fmtNum(c.down)}</td>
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
