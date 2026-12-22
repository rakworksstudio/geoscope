import React, { useEffect, useMemo, useRef, useState } from 'react';
import { loadBrands, loadBriefing, loadIndex } from '../lib/data.js';
import { useAsync, categoryHash } from '../lib/hooks.js';
import { useLiveSnapshot } from '../lib/live.js';
import { fmtInt } from '../lib/format.js';
import { IconSearch, IconArrow, SourceBadge, WithDomains, GENRANK_SITE } from './common.jsx';
import WeeklyHighlights from './WeeklyHighlights.jsx';
import WeeklyBriefing from './WeeklyBriefing.jsx';
import CriteriaDisclosure from './CriteriaDisclosure.jsx';

const GROUPS_ORDER = ['외식·식음', '금융', '이커머스', '뷰티·건강', '가전·전자', 'AI·SW', '자동차', '콘텐츠·게임', '생활·서비스'];

function norm(s) {
  return String(s || '').toLowerCase().replace(/\s+/g, '');
}

export default function Home({ meta, go }) {
  const live = useLiveSnapshot();
  const liveMode = live.mode === 'live';
  const indexState = useAsync(() => loadIndex(), []);
  const indexDoc = indexState.status === 'success' ? indexState.data : null;
  const briefState = useAsync(() => loadBriefing(), []);
  const brief = briefState.status === 'success' ? briefState.data : null;
  const [group, setGroup] = useState('전체');
  const [statusFilter, setStatusFilter] = useState('all');
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [brandsDoc, setBrandsDoc] = useState(null);
  const [brandsLoading, setBrandsLoading] = useState(false);
  const [brandsError, setBrandsError] = useState(null);
  const searchRef = useRef(null);

  // Load the brand index lazily (first search interaction) so the home screen stays light.
  const ensureBrands = () => {
    if (brandsDoc || brandsLoading) return;
    setBrandsLoading(true);
    loadBrands()
      .then((doc) => {
        setBrandsDoc(doc);
        setBrandsError(null);
      })
      .catch((err) => setBrandsError(err))
      .finally(() => setBrandsLoading(false));
  };

  useEffect(() => {
    const onDocClick = (e) => {
      if (searchRef.current && !searchRef.current.contains(e.target)) setSearchOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('touchstart', onDocClick);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('touchstart', onDocClick);
    };
  }, []);

  const curated = meta?.curated || [];
  const syncedKeys = useMemo(() => new Set(curated.map((c) => c.key)), [curated]);
  const catByKey = useMemo(() => new Map((indexDoc?.categories || []).map((c) => [c.key, c])), [indexDoc]);
  const briefByKey = useMemo(() => new Map((brief?.categories || []).map((c) => [c.key, c])), [brief]);

  const results = useMemo(() => {
    const q = norm(query);
    if (!q) return { cats: [], brands: [] };
    const pool = indexDoc
      ? indexDoc.categories.map((c) => ({ ...c, synced: syncedKeys.has(c.key) }))
      : curated.map((c) => ({ key: c.key, name_ko: c.name_ko, name_en: c.name_en, brands: c.brands, questions: c.questions, synced: true, level: c.level }));
    const cats = pool
      .filter((c) => norm(c.name_ko).includes(q) || norm(c.name_en).includes(q) || norm(c.key).includes(q))
      .sort((a, b) => Number(b.synced) - Number(a.synced) || (b.brands || 0) - (a.brands || 0))
      .slice(0, 8);
    const brands = (brandsDoc?.brands || [])
      .filter((b) => norm(b.name).includes(q) || norm(b.slug).includes(q))
      .sort((a, b) => Number(b.rank != null) - Number(a.rank != null) || (a.rank || 9999) - (b.rank || 9999) || b.name.length - a.name.length)
      .slice(0, 8);
    return { cats, brands };
  }, [query, indexDoc, curated, brandsDoc, syncedKeys]);

  const hasQuery = query.trim().length > 0;

  // Brand → its synced category (brand tab). If the brand only lives in a
  // preview-only category, open that category's leader preview instead.
  const goBrand = (b) => {
    const syncedCat = (b.cats || []).find((c) => syncedKeys.has(c.key));
    const key = syncedKeys.has(b.primary?.key) ? b.primary.key : syncedCat?.key || b.primary?.key || b.cats?.[0]?.key;
    if (!key) return;
    const synced = syncedKeys.has(key) || liveMode;
    go(categoryHash({ key, tab: synced ? 'brand' : 'summary', brand: synced ? b.slug : null }));
    setSearchOpen(false);
  };

  const pickFirst = () => {
    if (results.cats.length) {
      go(categoryHash({ key: results.cats[0].key }));
      setSearchOpen(false);
    } else if (results.brands.length) {
      goBrand(results.brands[0]);
    }
  };

  const filtered = curated.filter(
    (c) => (group === '전체' || c.group === group) && (statusFilter === 'all' || briefByKey.get(c.key)?.status === statusFilter),
  );
  const statusCounts = useMemo(() => {
    const m = { gap: 0, edge: 0, hold: 0 };
    for (const c of brief?.categories || []) if (m[c.status] != null) m[c.status] += 1;
    return m;
  }, [brief]);
  const groupCounts = useMemo(() => {
    const m = {};
    for (const c of curated) m[c.group] = (m[c.group] || 0) + 1;
    return m;
  }, [curated]);

  return (
    <>
      <section className="home-hero v9-hero">
        <div className="container">
          <div className="v9-hero-top">
            <span className="hero-badge">GenRank.com 개발·영상 공모전 2027 · 개발 트랙 참가번호 0049</span>
            <span className="v9-hero-meta">
              측정 주 <b>{meta?.latest_week_start || '—'}</b> · 방법론 v{meta?.methodology_version || '—'} · 출처:{' '}
              <a href={GENRANK_SITE} target="_blank" rel="noopener noreferrer">
                GenRank.com
              </a>
            </span>
          </div>
          <h1>
            이번 주 AI 6곳이 아직 누구 편도 들지 않은 <em>빈틈</em>과,
            <br className="v9-br" /> 오늘 가장 적은 비용으로 1위를 노릴 <em>실제 출처</em>를 3초 만에.
          </h1>

          <div className="hero-search" ref={searchRef}>
            <div className="search-box">
              <IconSearch />
              <input
                type="search"
                value={query}
                placeholder="카테고리·브랜드 검색 (예: 신용카드, 신한카드, 치킨, 호텔)"
                aria-label="카테고리 또는 브랜드 검색"
                autoComplete="off"
                onFocus={() => {
                  setSearchOpen(true);
                  ensureBrands();
                }}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchOpen(true);
                  ensureBrands();
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') pickFirst();
                  else if (e.key === 'Escape') setSearchOpen(false);
                }}
              />
              {hasQuery && (
                <button
                  type="button"
                  className="search-clear"
                  aria-label="검색어 지우기"
                  onClick={() => {
                    setQuery('');
                    setSearchOpen(true);
                  }}
                >
                  ✕
                </button>
              )}
            </div>

            {searchOpen && hasQuery && (
              <div className="search-results" role="listbox" aria-label="검색 결과">
                <div className="search-group-title">
                  <span>카테고리</span>
                  <span>전체 622개 · 정밀 진단 42개</span>
                </div>
                {results.cats.length === 0 && <div className="search-empty">일치하는 카테고리가 없습니다.</div>}
                {results.cats.map((c) => (
                  <button
                    key={c.key}
                    type="button"
                    className="search-item"
                    data-kind="category"
                    onClick={() => {
                      go(categoryHash({ key: c.key }));
                      setSearchOpen(false);
                    }}
                  >
                    <span className="si-main">{c.name_ko}</span>
                    <span className="si-sub">
                      {c.synced ? '정밀 진단' : liveMode ? '실시간 전체 진단' : '상위 3개만 미리보기'} · 브랜드 {fmtInt(c.brands)}
                    </span>
                  </button>
                ))}
                <div className="search-group-title">
                  <span>브랜드</span>
                  <span>{brandsLoading ? '불러오는 중…' : brandsDoc ? `${fmtInt(brandsDoc.count)}개` : ''}</span>
                </div>
                {brandsError && <div className="search-empty">브랜드 목록을 불러오지 못했습니다.</div>}
                {!brandsLoading && brandsDoc && results.brands.length === 0 && (
                  <div className="search-empty">일치하는 브랜드가 없습니다.</div>
                )}
                {results.brands.map((b) => {
                  const synced = liveMode || (b.cats || []).some((c) => syncedKeys.has(c.key)) || syncedKeys.has(b.primary?.key);
                  return (
                    <button key={b.id} type="button" className="search-item" data-kind="brand" onClick={() => goBrand(b)}>
                      <span className="si-main">{b.name}</span>
                      <span className="si-sub">
                        {b.cats?.[0]?.name || b.primary?.key}
                        {b.rank != null ? ` · ${b.rank}위` : ' · 리더'}
                        {synced ? (syncedKeys.has(b.primary?.key) || (b.cats || []).some((c) => syncedKeys.has(c.key)) ? ' → 내 브랜드 찾기' : ' → 실시간 진단') : ' → 순위 미리보기'}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </section>

      <main id="main">
        <div className="container">
          <WeeklyBriefing meta={meta} />

          <WeeklyHighlights />

          <section className="section v9-cats">
            <div className="section-head">
              <div>
                <h2 className="section-title">이번 주 42개 카테고리</h2>
                <p className="section-desc">
                  카드를 누르면 이번 주 결론과 오늘 공략할 출처가 바로 나옵니다. 상태가 <b>빈틈</b>인 카테고리부터 보세요.
                </p>
              </div>
              <SourceBadge week={meta?.latest_week_start} />
            </div>

            <p className="v9-dir-stats" data-dir-stats="1">
              한국어 카테고리 <b>622</b>개 · 이번 주 정밀 진단 <b>{meta?.synced_category_count ?? 42}</b>개 · AI <b>6</b>곳 비교 · 검색 가능 브랜드{' '}
              <b>{meta ? fmtInt(meta.brand_count) : '—'}</b>
            </p>

            <div className="chip-row" role="tablist" aria-label="카테고리 그룹 필터">
              {['전체', ...GROUPS_ORDER.filter((g) => groupCounts[g])].map((g) => (
                <button
                  key={g}
                  type="button"
                  role="tab"
                  aria-selected={group === g}
                  className={`chip ${group === g ? 'active' : ''}`}
                  onClick={() => setGroup(g)}
                >
                  {g}
                  <small>{g === '전체' ? curated.length : groupCounts[g]}</small>
                </button>
              ))}
            </div>

            {brief?.categories?.length > 0 && (
              <div className="v9-status-row">
                <span className="v9-status-label">상태</span>
                <div className="v9-status-filter" role="tablist" aria-label="카테고리 상태 필터">
                  {[
                    ['all', '전체', curated.length, '모든 정밀 진단 카테고리'],
                    ['gap', '빈틈만', statusCounts.gap, 'AI 6곳의 1순위가 2~6종으로 갈려 아직 빈틈인 카테고리'],
                    ['edge', '틈만', statusCounts.edge, '1위는 있지만 인용 출처·1순위가 열려 있는 카테고리'],
                    ['hold', '굳어진 판만', statusCounts.hold, '1위와 출처가 모두 강한 카테고리'],
                  ].map(([id, label, count, hint]) => (
                    <button
                      key={id}
                      type="button"
                      role="tab"
                      aria-selected={statusFilter === id}
                      title={hint}
                      className={`v9-sf-btn ${statusFilter === id ? 'active' : ''}`}
                      data-status={id}
                      onClick={() => setStatusFilter(id)}
                    >
                      <i aria-hidden="true" />
                      {label} <small>{count}</small>
                    </button>
                  ))}
                </div>
                <p className="v9-status-legend">빈틈 = AI 6곳의 1순위가 갈린 판 · 틈 = 1위는 있지만 출처가 열린 판 · 굳어진 판 = 1위·출처 모두 강함</p>
                <CriteriaDisclosure className="v9-status-criteria" id="home-criteria-panel" />
              </div>
            )}

            {filtered.length === 0 && (
              <div className="v9-cat-empty" data-cat-empty="1">
                <p>이 조건에 맞는 카테고리가 없습니다.</p>
                <button type="button" className="btn small-btn" onClick={() => { setGroup('전체'); setStatusFilter('all'); }}>
                  필터 전체로 되돌리기
                </button>
              </div>
            )}

            <div className="card-grid v9-cat-grid">
              {filtered.map((c) => {
                const idx = catByKey.get(c.key);
                const bd = briefByKey.get(c.key);
                const leaders = idx?.leaders || [];
                return (
                  <a key={c.key} className="cat-card v9-cat" data-status={bd?.status || ''} data-cat-key={c.key} href={categoryHash({ key: c.key })}>
                    <div className="cat-card-top">
                      <span className="badge">{c.group}</span>
                      {bd && (
                        <span
                          className={`v9-status-chip is-${bd.status}`}
                          data-cat-status={bd.status}
                          title={bd.status === 'gap' ? 'AI 6곳의 1순위가 갈려 아직 빈틈' : bd.status === 'edge' ? '1위는 있지만 출처가 열려 있는 틈' : '1위·출처 모두 강한 굳어진 판'}
                        >
                          {bd.statusLabel}
                        </span>
                      )}
                    </div>
                    <h3>{c.name_ko}</h3>
                    {bd ? (
                      <>
                        <p className="v9-cat-short">
                          <WithDomains text={bd.short} />
                        </p>
                        <p className="v9-cat-meta">
                          {bd.status === 'gap' && bd.distinctLeaders >= 4 ? `AI 6곳 1순위 ${bd.distinctLeaders}종` : `1위 ${bd.leader?.name || '—'}`}
                          <span> · 의견 일치 {bd.consensus}</span>
                        </p>
                      </>
                    ) : leaders.length > 0 ? (
                      <ul className="leader-list">
                        {leaders.slice(0, 3).map((l, i) => (
                          <li key={l.id || l.slug || l.name}>
                            <span className="rk">{i + 1}</span>
                            <span className="nm">{l.name}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div>
                        <div className="skeleton skeleton-line" style={{ width: '70%', height: 11 }} />
                        <div className="skeleton skeleton-line" style={{ width: '55%', height: 11 }} />
                      </div>
                    )}
                    <div className="go">
                      이번 주 결론 보기 <IconArrow />
                    </div>
                  </a>
                );
              })}
            </div>
          </section>

          <section className="section">
            <div className="section-head">
              <div>
                <h2 className="section-title">622개 전체 카테고리</h2>
                <p className="section-desc">
                  {liveMode
                    ? '실시간 API에 연결되어 있습니다. 아래 622개 카테고리 어느 것이든 누르면 전체 대시보드와 원문 답변이 바로 열립니다.'
                    : '정밀 진단 42개는 색으로 표시했습니다. 나머지는 상위 3개 브랜드만 보여주며, 실시간 API를 연결하면 622개 전 카테고리가 전체 대시보드로 열립니다.'}
                </p>
              </div>
              <SourceBadge week={meta?.latest_week_start} />
            </div>

            {indexState.status === 'loading' && (
              <div className="browse-box">
                <div className="skeleton skeleton-line" style={{ width: '40%', height: 18, margin: '14px 4px' }} />
                <div className="skeleton skeleton-line" style={{ width: '75%', margin: '0 4px 14px' }} />
              </div>
            )}
            {indexState.status === 'error' && (
              <div className="error-box">
                <strong>전체 카테고리 목록을 불러오지 못했습니다.</strong>
                <p>{String(indexState.error?.message || indexState.error)}</p>
                <button type="button" className="btn" onClick={indexState.reload}>
                  다시 시도
                </button>
              </div>
            )}
            {indexDoc && <CategoryBrowser indexDoc={indexDoc} syncedKeys={syncedKeys} />}
          </section>
        </div>
      </main>
    </>
  );
}

function CategoryBrowser({ indexDoc, syncedKeys }) {
  const tree = useMemo(() => {
    const cats = indexDoc.categories || [];
    const roots = cats.filter((c) => c.level === 1).sort((a, b) => a.name_ko.localeCompare(b.name_ko, 'ko'));
    const childrenOf = new Map();
    for (const c of cats) {
      if (!c.parent_key) continue;
      if (!childrenOf.has(c.parent_key)) childrenOf.set(c.parent_key, []);
      childrenOf.get(c.parent_key).push(c);
    }
    for (const list of childrenOf.values()) list.sort((a, b) => (b.brands || 0) - (a.brands || 0));
    return { roots, childrenOf };
  }, [indexDoc]);

  const countAll = (node) => {
    const kids = tree.childrenOf.get(node.key) || [];
    return 1 + kids.reduce((a, k) => a + countAll(k), 0);
  };

  return (
    <div className="browse-box">
      {tree.roots.map((root, idx) => {
        const l2s = tree.childrenOf.get(root.key) || [];
        return (
          <details key={root.key} className="browse-root" open={idx === 0}>
            <summary>
              <span className="tri">▶</span>
              <span>{root.name_ko}</span>
              <span className="cnt">{countAll(root)}개</span>
            </summary>
            <div className="browse-root-body">
              <div className="browse-chips" style={{ marginBottom: 10 }}>
                <a className={`cat-pill ${syncedKeys.has(root.key) ? 'synced' : ''}`} href={categoryHash({ key: root.key })}>
                  {syncedKeys.has(root.key) && <span className="dot" />}
                  {root.name_ko} 전체
                  {syncedKeys.has(root.key) && <span className="synced-tag">진단</span>}
                </a>
              </div>
              {l2s.map((l2) => {
                const l3s = tree.childrenOf.get(l2.key) || [];
                return (
                  <div key={l2.key} className="browse-l2">
                    <div className="browse-l2-title">
                      <a className={`cat-pill ${syncedKeys.has(l2.key) ? 'synced' : ''}`} href={categoryHash({ key: l2.key })}>
                        {syncedKeys.has(l2.key) && <span className="dot" />}
                        {l2.name_ko}
                        <span className="muted pill-count">{fmtInt(l2.brands)}</span>
                        {syncedKeys.has(l2.key) && <span className="synced-tag">정밀 진단</span>}
                      </a>
                    </div>
                    {l3s.length > 0 && (
                      <div className="browse-chips">
                        {l3s.map((l3) => (
                          <a
                            key={l3.key}
                            className={`cat-pill ${syncedKeys.has(l3.key) ? 'synced' : ''}`}
                            href={categoryHash({ key: l3.key })}
                            title={`${l3.name_ko} · 브랜드 ${fmtInt(l3.brands)} · 질문 ${fmtInt(l3.questions)}`}
                          >
                            {syncedKeys.has(l3.key) && <span className="dot" />}
                            {l3.name_ko}
                            {syncedKeys.has(l3.key) && <span className="synced-tag">진단</span>}
                          </a>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </details>
        );
      })}
    </div>
  );
}
