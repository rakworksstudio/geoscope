import React, { useMemo, useRef, useState, useEffect } from 'react';
import { loadBrands } from '../lib/data.js';
import { useAsync } from '../lib/hooks.js';
import { fmtPct, fmtInt, fmtScore, externalUrl } from '../lib/format.js';
import { brandInsights, typeLabel } from '../lib/metrics.js';
import { SourceBadge, RankBadge, DeltaChip, IconSearch } from './common.jsx';
import ScorecardPanel from './ScorecardPanel.jsx';
import ActionPack from './ActionPack.jsx';

function norm(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, '');
}

function signedPp(gap) {
  if (gap === null || gap === undefined) return '—';
  const v = gap * 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%p`;
}

export default function BrandTab({ snap, matrix, momentum, graph, brand, brandSlug, onSelectBrand, categoryUrl, citations = null }) {
  const brandsState = useAsync(() => loadBrands(), []);
  const brandsDoc = brandsState.status === 'success' ? brandsState.data : null;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const finderRef = useRef(null);

  useEffect(() => {
    const onDocClick = (e) => {
      if (finderRef.current && !finderRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('touchstart', onDocClick);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('touchstart', onDocClick);
    };
  }, []);

  const selectedSlug = brand?.slug || brandSlug || matrix.rows[0]?.slug || '';
  const catBrands = useMemo(
    () => (brandsDoc?.brands || []).filter((b) => (b.cats || []).some((c) => c.key === snap.key)),
    [brandsDoc, snap.key],
  );
  const matrixIds = useMemo(() => new Set(matrix.rows.map((r) => r.id)), [matrix]);
  const matrixSlugs = useMemo(() => new Set(matrix.rows.map((r) => r.slug)), [matrix]);

  const q = norm(query);
  const results = useMemo(() => {
    if (!q) return [];
    const top = matrix.rows
      .filter((r) => norm(r.name).includes(q) || norm(r.slug).includes(q))
      .map((r) => ({ kind: 'top20', slug: r.slug, name: r.name, rank: r.rank, sub: `상위 20위 · ${r.rank}위` }));
    const extra = catBrands
      .filter((b) => !matrixIds.has(b.id) && !matrixSlugs.has(b.slug))
      .filter((b) => norm(b.name).includes(q) || norm(b.slug).includes(q))
      .sort((a, b) => (a.name.length - b.name.length) || a.name.localeCompare(b.name, 'ko'))
      .slice(0, 8)
      .map((b) => {
        const cat = b.cats.find((c) => c.key === snap.key);
        return { kind: 'extra', slug: b.slug, name: b.name, rank: cat?.rank ?? null, sub: '상위 20위 밖 · 프로필 없음' };
      });
    return [...top, ...extra].slice(0, 12);
  }, [q, matrix, catBrands, matrixIds, matrixSlugs, snap.key]);

  const pickBrand = (slug) => {
    onSelectBrand(slug);
    setQuery('');
    setOpen(false);
  };

  const insights = brand ? brandInsights({ matrix, graph, brand }) : null;
  const catBrand = !brand && selectedSlug ? catBrands.find((b) => b.slug === selectedSlug || b.id === selectedSlug) : null;
  const catEntry = catBrand?.cats?.find((c) => c.key === snap.key) || null;

  const row = insights?.row || null;
  const aiRows = insights?.aiRows || [];
  const weakest = insights?.weakest || null;
  const strongest = insights?.strongest || null;
  const bench = insights?.benchmarkRow || null;
  const benchName = insights?.benchmarkName || null;
  const benchLabel = insights
    ? insights.benchmarkKind === 'leader'
      ? `1위 ${benchName}`
      : insights.benchmarkKind === 'rival'
        ? `동시 언급 1순위 경쟁사 ${benchName}`
        : insights.benchmarkKind === 'runnerup'
          ? `2위 ${benchName}`
          : ''
    : '';
  const benchDomains = insights?.benchmarkDomains || [];
  const maxCmp = aiRows.length
    ? Math.max(0.05, ...aiRows.flatMap((a) => [a.rate, a.benchmarkRate || 0]))
    : 0.05;
  const axisMax = Math.min(1, Math.ceil(maxCmp * 20) / 20);

  const actionLine =
    row && benchName && benchDomains.length
      ? `경쟁사 ${benchName} 언급 답변의 ${benchDomains.map((d) => d.domain).join(', ')}에 비교·대안형 페이지를 먼저 올리세요.`
      : '';

  return (
    <div className="tab-panel" data-tab-panel="brand">
      <div className="finder" ref={finderRef}>
        <div className="finder-search">
          <div className="search-box">
            <IconSearch />
            <input
              type="search"
              value={query}
              placeholder={`${snap.name_ko} 상위 20개 브랜드 검색 (예: ${matrix.rows[0]?.name || '브랜드명'})`}
              aria-label="이 카테고리의 브랜드 검색"
              autoComplete="off"
              onFocus={() => setOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (results[0]) pickBrand(results[0].slug);
                } else if (e.key === 'Escape') {
                  setOpen(false);
                }
              }}
            />
            {query && (
              <button
                type="button"
                className="search-clear"
                aria-label="검색어 지우기"
                onClick={() => {
                  setQuery('');
                  setOpen(true);
                }}
              >
                ✕
              </button>
            )}
          </div>
          {open && q && (
            <div className="finder-results" role="listbox" aria-label="브랜드 검색 결과">
              {results.length === 0 && (
                <div className="search-empty">
                  {brandsState.status === 'loading' ? '브랜드 목록을 불러오는 중…' : '일치하는 브랜드가 없습니다.'}
                </div>
              )}
              {results.map((r) => (
                <button key={`${r.kind}-${r.slug}`} type="button" className="search-item" data-kind={r.kind} onClick={() => pickBrand(r.slug)}>
                  <span className="si-main">{r.name}</span>
                  <span className="si-sub">{r.sub}</span>
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="finder-quick">
          <span className="finder-quick-label">빠른 선택</span>
          {matrix.rows.slice(0, 5).map((r) => (
            <button
              key={r.id || r.slug}
              type="button"
              className={`chip ${r.slug === selectedSlug ? 'active' : ''}`}
              onClick={() => onSelectBrand(r.slug)}
            >
              {r.rank}위 {r.name}
            </button>
          ))}
          <select
            className="chip select-chip"
            value={selectedSlug}
            aria-label="상위 20개 브랜드 중 선택"
            onChange={(e) => e.target.value && onSelectBrand(e.target.value)}
          >
            <option value="">상위 20개 브랜드 선택…</option>
            {matrix.rows.map((r) => (
              <option key={r.id || r.slug} value={r.slug}>
                {r.rank}위 {r.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {!brand && !catBrand && (
        <div className="state-box" data-empty-brand="1">
          <h2>브랜드를 찾을 수 없습니다</h2>
          <p>
            <code>{selectedSlug || '—'}</code>에 해당하는 브랜드가 이 카테고리 스냅샷에 없습니다. 위 검색창에서 다시 고르세요.
          </p>
        </div>
      )}

      {!row && (brand || catBrand) && (
        <div className="state-box brand-outside" data-outside-brand="1">
          <h2>
            {brand?.name || catBrand?.name} — 이 카테고리 상위 20위 밖
          </h2>
          <p>
            이번 주 스냅샷은 상위 20개 브랜드만 담아서 AI 6곳 언급률과 출처 기록이 없습니다.
            {catEntry?.rank ? ` 현재 ${catEntry.rank}위입니다.` : ''} GenRank.com에서 전체 순위를 볼 수 있습니다.
          </p>
          <a
            className="btn"
            href={`https://www.genrank.com/ko-kr/e/${encodeURIComponent((brand || catBrand).slug)}`}
            target="_blank"
            rel="noopener noreferrer"
          >
            GenRank.com에서 보기 ↗
          </a>
        </div>
      )}

      {row && (
        <>
          <section className="panel brand-summary" data-brand={brand.name} data-rank={brand.rank}>
            <div className="bs-head">
              <div className="bs-title">
                <span className="bs-rank">{brand.rank ?? row.rank}위</span>
                <h2>{brand.name}</h2>
                <DeltaChip previousRank={brand.previousRank} rank={brand.rank ?? row.rank} delta={brand.delta} />
                <span className="bs-score">점수 {fmtScore(brand.score)}</span>
              </div>
              <SourceBadge week={snap.week_start} href={categoryUrl} />
            </div>

            <div className="bs-grid">
              <div className="bs-cell" data-cell="exposure">
                <span className="bs-label">현재 AI 노출 상태</span>
                <div className="bs-value">
                  {row.mentionedModels}<small>/{matrix.n}개 AI 언급</small>
                </div>
                <p className="bs-sub">
                  종합 언급률 <b>{fmtPct(row.totalRate, 1)}</b> ({fmtInt(row.total.mentions)}/{fmtInt(row.total.trials)}건)
                </p>
                <p className="bs-sub">
                  주간 <b>{brand.rank ?? row.rank}위</b> · 이전 주 {brand.previousRank != null ? `${brand.previousRank}위` : '비교 불가'}
                </p>
              </div>

              <div className="bs-cell" data-cell="weakest" data-weakest-ai={weakest?.short || ''}>
                <span className="bs-label">가장 약한 AI</span>
                <div className="bs-value">
                  {weakest?.short || '—'}
                  <small>{weakest ? fmtPct(weakest.rate, 1) : ''}</small>
                </div>
                <p className="bs-sub">
                  {weakest ? `${fmtInt(weakest.mentions)}/${fmtInt(weakest.trials)}건` : '—'}
                  {weakest && weakest.gap !== null ? (
                    <>
                      {' '}· {benchName ? '경쟁 대비 ' : ''}
                      <b className={weakest.gap >= 0 ? 'gap-plus' : 'gap-minus'}>{signedPp(weakest.gap)}</b>
                    </>
                  ) : null}
                </p>
                {strongest && (
                  <p className="bs-sub">
                    가장 잘 나오는 곳 <b>{strongest.short}</b> {fmtPct(strongest.rate, 1)}
                  </p>
                )}
              </div>

              <div className="bs-cell bs-cell-wide" data-cell="sources">
                <span className="bs-label">
                  지금 먼저 공략할 출처 TOP 3
                  <em className="bs-label-note">
                    {insights.domainSource === 'competitor' && benchName
                      ? `${benchName} 언급 답에 인용된 사이트`
                      : '이 카테고리 상위 인용 사이트'}
                  </em>
                </span>
                {benchDomains.length === 0 ? (
                  <p className="bs-sub muted">연결된 출처 데이터가 없습니다.</p>
                ) : (
                  <ol className="rival-sources">
                    {benchDomains.map((d, i) => (
                      <li key={d.domain} data-domain={d.domain}>
                        <span className="rs-rank">{i + 1}</span>
                        <a href={externalUrl(d.domain)} target="_blank" rel="noopener noreferrer">
                          {d.domain}
                        </a>
                        <span className="type-pill">{typeLabel(d.type)}</span>
                        <b className="rs-count">{fmtInt(d.answers)}건</b>
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </div>

            {actionLine && <p className="bs-action">→ {actionLine}</p>}
          </section>

          <section className="panel">
            <div className="panel-head">
              <div>
                <h3 className="panel-title">AI 6곳별 언급률 — {benchLabel ? `${benchLabel} 대비` : 'AI별 비교'}</h3>
                <p className="panel-sub">막대 = {brand.name} · 회색 표식 = {benchName || '비교 기준'} · 오른쪽 숫자 = 차이(브랜드 − 경쟁)</p>
              </div>
              <SourceBadge week={snap.week_start} href={categoryUrl} />
            </div>
            <div className="cmp-legend">
              <span>
                <i className="cmp-swatch brand" /> {brand.name}
              </span>
              {benchName && (
                <span>
                  <i className="cmp-swatch bench" /> {benchName}
                </span>
              )}
            </div>
            <div className="cmp-list">
              {aiRows.map((a) => {
                const isWeak = a.index === row.worstIdx;
                const isStrong = a.index === row.bestIdx;
                const gap = a.gap;
                return (
                  <div
                    key={a.surface.model_id}
                    className={`cmp-row ${isWeak ? 'is-weak' : ''} ${isStrong ? 'is-strong' : ''}`}
                    data-ai={a.short}
                    data-rate={a.rate.toFixed(4)}
                    data-bench={a.benchmarkRate != null ? a.benchmarkRate.toFixed(4) : ''}
                    data-gap={gap != null ? gap.toFixed(4) : ''}
                    title={`${a.label}: ${fmtPct(a.rate, 1)} (${fmtInt(a.mentions)}/${fmtInt(a.trials)})${a.benchmarkRate != null ? ` · ${benchName}: ${fmtPct(a.benchmarkRate, 1)}` : ''}`}
                  >
                    <span className="cmp-label">
                      {a.short}
                      {isWeak && <em className="weak-tag">최약</em>}
                    </span>
                    <div className="cmp-track">
                      {a.benchmarkRate != null && <span className="cmp-bench" style={{ width: `${(a.benchmarkRate / axisMax) * 100}%` }} />}
                      <span className="cmp-fill" style={{ width: `${(a.rate / axisMax) * 100}%` }} />
                      {a.benchmarkRate != null && <i className="cmp-bench-mark" style={{ left: `${(a.benchmarkRate / axisMax) * 100}%` }} />}
                    </div>
                    <span className="cmp-value">{fmtPct(a.rate, 1)}</span>
                    <span className={`cmp-gap ${gap != null && gap < 0 ? 'minus' : 'plus'}`}>{signedPp(gap)}</span>
                  </div>
                );
              })}
            </div>
          </section>

          {/* v5: 내 브랜드 AI 성적표 이미지 카드 */}
          <ScorecardPanel snap={snap} brand={brand} insights={insights} matrix={matrix} />

          {/* v5: 실전 액션팩 (브랜드 탭 = 내 브랜드 공략) */}
          <ActionPack scope="brand" snap={snap} matrix={matrix} citations={citations} brand={brand} insights={insights} />

          <details className="fold" id="brand-detail">
            <summary>
              <span className="fold-title">브랜드 상세 데이터 펼치기</span>
              <span className="fold-hint">AI별 언급 건수 · 기준 브랜드 {benchName || '—'}</span>
            </summary>
            <div className="fold-body">
              <div className="table-scroll">
                <table className="data brand-detail-table">
                  <thead>
                    <tr>
                      <th>AI</th>
                      <th className="num">{brand.name} 언급률</th>
                      <th className="num">언급/답변</th>
                      <th className="num">{benchName || '기준'} 언급률</th>
                      <th className="num">격차</th>
                    </tr>
                  </thead>
                  <tbody>
                    {aiRows.map((a) => (
                      <tr key={a.surface.model_id}>
                        <td>{a.label}</td>
                        <td className="num">
                          <b>{fmtPct(a.rate, 1)}</b>
                        </td>
                        <td className="num">
                          {fmtInt(a.mentions)}/{fmtInt(a.trials)}
                        </td>
                        <td className="num">{a.benchmarkRate != null ? fmtPct(a.benchmarkRate, 1) : '—'}</td>
                        <td className="num">{signedPp(a.gap)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {bench && (
                <p className="fold-note">
                  비교 기준 {bench.rank}위 {bench.name} · 4주 매트릭스({snap.matrix_window?.from_week} ~ {snap.matrix_window?.to_week}) · 출처 도메인은 최근 4주 동시 언급 그래프의 브랜드–도메인 연결에서 상위 3개입니다.
                </p>
              )}
            </div>
          </details>
        </>
      )}
    </div>
  );
}
