import React, { useEffect, useMemo, useRef, useState } from 'react';
import { loadBrands } from '../lib/data.js';
import { useAsync, categoryHash } from '../lib/hooks.js';
import { fmtPct, fmtInt, fmtScore, externalUrl, safeHttpUrl } from '../lib/format.js';
import { brandInsights, typeLabel } from '../lib/metrics.js';
import { buildBrandDecision } from '../lib/decision.js';
import { buildActionPack } from '../lib/actionPack.js';
import { buildScorecard, drawScorecard, scorecardSummaryText, buildShareLink } from '../lib/scorecard.js';
import { copyText, downloadTextFile, downloadCanvasPng } from '../lib/browser.js';
import { DeltaChip, IconSearch, WithDomains } from './common.jsx';
import ConclusionCard from './ConclusionCard.jsx';
import CriteriaDisclosure from './CriteriaDisclosure.jsx';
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

function safeFilePart(s) {
  return String(s || 'brand').replace(/[\\/:*?"<>|\s]+/g, '-').slice(0, 60);
}

function csvCell(v) {
  const s = String(v ?? '');
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** 실무용 CSV: AI 6곳 언급률·경쟁사 격차·인용 출처 TOP 도메인을 엑셀/구글시트로 그대로 가져갈 수 있게. */
function buildBrandCsv({ snap, brand, row, aiRows, benchName, benchDomains, insights, citations, matrix }) {
  const lines = [];
  const push = (...cells) => lines.push(cells.map(csvCell).join(','));
  push('GeoScope 브랜드 리포트', '측정 주', snap.week_start, '출처', 'GenRank.com');
  push('카테고리', snap.name_ko, '브랜드', brand.name, '순위', brand.rank ?? row.rank, '점수', fmtScore(brand.score));
  push('종합 언급률', fmtPct(row.totalRate, 1), '언급/답변', `${fmtInt(row.total.mentions)}/${fmtInt(row.total.trials)}`, '언급 AI', `${row.mentionedModels}/${matrix.n}`);
  push('비교 기준', benchName || '');
  push('');
  push('[AI 6곳별 언급률 · 경쟁사 대비 격차]');
  push('AI', '언급률(%)', '언급/답변', benchName ? `${benchName} 언급률(%)` : '비교 언급률(%)', '격차(%p)');
  aiRows.forEach((a) => {
    push(
      a.short,
      (a.rate * 100).toFixed(1),
      `${fmtInt(a.mentions)}/${fmtInt(a.trials)}`,
      a.benchmarkRate != null ? (a.benchmarkRate * 100).toFixed(1) : '',
      a.gap != null ? (a.gap * 100).toFixed(1) : '',
    );
  });
  push('');
  push('[경쟁사 인용 출처 TOP 도메인]');
  push('순위', '도메인', '유형', '인용 응답 수', '점유율(%)', '응답 수');
  const domLookup = new Map((citations?.domains || []).map((d) => [d.domain, d]));
  benchDomains.forEach((d, i) => {
    const dd = domLookup.get(d.domain);
    push(i + 1, d.domain, typeLabel(d.type), fmtInt(d.answers), dd ? (dd.share * 100).toFixed(1) : '', dd ? fmtInt(dd.responses) : '');
  });
  push('참고', insights?.domainSource === 'competitor' && benchName ? `${benchName} 언급 답변에 인용된 사이트` : '이 카테고리 상위 인용 사이트');
  push('');
  push('[요약]');
  push('가장 약한 AI', insights?.weakest?.short || '', insights?.weakest ? fmtPct(insights.weakest.rate, 1) : '');
  push('가장 강한 AI', insights?.strongest?.short || '', insights?.strongest ? fmtPct(insights.strongest.rate, 1) : '');
  return `\ufeff${lines.join('\r\n')}\r\n`;
}

/**
 * 내 브랜드 리포트 — brand picker + one complete report:
 * 종합 순위 · AI 6곳별 격차 바 · 가장 약한 AI · 경쟁사 인용 출처 TOP 3 ·
 * 1200×630 성적표 PNG 미리보기 · 원페이지 보고서(실전 액션팩).
 * Export actions (글 초안 복사 · .md · PDF 인쇄 · PNG · 요약 링크) sit in one clean toolbar.
 */
export default function BrandTab({ snap, matrix, graph, brand, brandSlug, onSelectBrand, citations = null }) {
  const brandsState = useAsync(() => loadBrands(), []);
  const brandsDoc = brandsState.status === 'success' ? brandsState.data : null;
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const [criteriaOpen, setCriteriaOpen] = useState(false);
  const [feedback, setFeedback] = useState('');
  const finderRef = useRef(null);
  const scCanvasRef = useRef(null);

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
      .sort((a, b) => a.name.length - b.name.length || a.name.localeCompare(b.name, 'ko'))
      .slice(0, 8)
      .map((b) => {
        const cat = b.cats.find((c) => c.key === snap.key);
        return { kind: 'extra', slug: b.slug, name: b.name, rank: cat?.rank ?? null, sub: '상위 20위 밖 · 프로필 없음' };
      });
    return [...top, ...extra].slice(0, 12);
  }, [q, matrix, catBrands, matrixIds, matrixSlugs, snap.key]);

  const pickBrand = (slug) => {
    setFeedback('');
    onSelectBrand(slug);
    setQuery('');
    setOpen(false);
  };

  const insights = brand ? brandInsights({ matrix, graph, brand }) : null;
  const brandDecision = useMemo(
    () => (brand && insights?.row ? buildBrandDecision({ snap, brand, insights, citations }) : null),
    [snap, brand, insights, citations],
  );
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
  // 카드 폭이 좁아도 외톨이 줄바꿈이 생기지 않도록 비교 기준은 짧은 말로.
  const benchShort = insights
    ? insights.benchmarkKind === 'leader'
      ? '1위'
      : insights.benchmarkKind === 'rival'
        ? '경쟁사'
        : insights.benchmarkKind === 'runnerup'
          ? '2위'
          : ''
    : '';
  const benchDomains = insights?.benchmarkDomains || [];
  // 터프티 관점: 0~100% 고정 트랙은 비데이터 잉크를 낭비한다.
  // 카테고리 최대 언급률(브랜드·경쟁사 포함) × 1.15를 5%p 눈금으로 올림, 최소 0~50%, 최대 0~100%.
  const maxCmp = aiRows.length ? Math.max(0, ...aiRows.flatMap((a) => [a.rate || 0, a.benchmarkRate || 0])) : 0;
  const axisMax = Math.min(1, Math.max(0.5, Math.ceil(maxCmp * 1.15 * 20) / 20));
  const axisMaxPct = Math.round(axisMax * 100);
  const clampPct = (rate) => Math.max(0, Math.min(100, (rate / axisMax) * 100));

  const actionLine =
    row && benchName && benchDomains.length
      ? `경쟁사 ${benchName} 언급 답변의 ${benchDomains.map((d) => d.domain).join(', ')}에 비교·대안형 페이지를 먼저 올리세요.`
      : '';

  const pack = useMemo(
    () => (row ? buildActionPack({ snap, matrix, citations, brand, insights }) : null),
    [snap, matrix, citations, brand, insights, row],
  );

  const card = useMemo(() => (row ? buildScorecard({ snap, brand, insights, matrix }) : null), [snap, brand, insights, matrix, row]);

  const link = useMemo(() => {
    if (!snap || !brand?.slug) return '';
    return buildShareLink(snap, brand);
  }, [snap, brand]);

  const summaryText = useMemo(() => (card ? scorecardSummaryText(card, link) : ''), [card, link]);

  useEffect(() => {
    if (scCanvasRef.current && card) drawScorecard(scCanvasRef.current, card);
    // Pretendard 웹폰트 로드 후 canvas 성적표를 같은 산세리프로 다시 그립니다.
    if (document.fonts?.ready) {
      let alive = true;
      document.fonts.ready.then(() => {
        if (alive && scCanvasRef.current && card) drawScorecard(scCanvasRef.current, card);
      }).catch(() => {});
      return () => {
        alive = false;
      };
    }
    return undefined;
  }, [card, link]);

  const flash = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((cur) => (cur === msg ? '' : cur)), 3000);
  };

  const handleCopyDraft = async () => {
    if (!pack) return;
    const ok = await copyText(pack.markdown);
    flash(ok ? '비교 글 초안(Markdown)을 클립보드에 복사했습니다.' : '복사하지 못했습니다. 잠시 후 다시 시도해 주세요.');
  };

  const handleDownloadDraft = () => {
    if (!pack) return;
    const res = downloadTextFile(`${pack.fileBase}.md`, pack.markdown, 'text/markdown;charset=utf-8');
    flash(`.md 파일을 내려받았습니다 (${res.filename}).`);
  };

  const handlePrint = () => {
    if (!pack) return;
    // 원페이지 보고서는 기본 접이식이라, 인쇄 직전에 펼쳐 전체 보고서가 A4 한 장으로 나오게 합니다.
    const reportFold = document.querySelector('[data-actionpack]');
    const wasOpen = reportFold && 'open' in reportFold ? reportFold.open : null;
    if (reportFold && 'open' in reportFold) reportFold.open = true;
    document.body.classList.add('printing-report');
    const cleanup = () => {
      document.body.classList.remove('printing-report');
      if (reportFold && wasOpen !== null) reportFold.open = wasOpen;
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    try {
      window.print();
    } catch {
      // ignore print dialog errors
    }
  };

  const handleDownloadScorecard = async () => {
    if (!card) return;
    const filename = `geoscope-scorecard-${safeFilePart(brand.slug || brand.name)}.png`;
    const res = await downloadCanvasPng(scCanvasRef.current, filename);
    flash(res ? `성적표 PNG를 저장했습니다 (${filename}).` : '이미지를 저장하지 못했습니다.');
  };

  const handleCopySummary = async () => {
    if (!summaryText) return;
    const ok = await copyText(summaryText);
    flash(ok ? '성적표 요약 텍스트와 링크를 복사했습니다.' : '복사하지 못했습니다. 미리보기 아래 요약 텍스트를 직접 선택해 주세요.');
  };

  const handleDownloadCsv = () => {
    if (!row) return;
    const csv = buildBrandCsv({ snap, brand, row, aiRows, benchName, benchDomains, insights, citations, matrix });
    const res = downloadTextFile(`${safeFilePart(snap.key)}-${safeFilePart(brand.slug || brand.name)}-geoscope.csv`, csv, 'text/csv;charset=utf-8');
    flash(`CSV를 내려받았습니다 (${res.filename}).`);
  };

  const exportToolbar = (
    <div className="v6-toolbar" role="toolbar" aria-label="브랜드 리포트 내보내기">
      <div className="v6-toolbar-buttons">
        <button type="button" className="btn primary" data-action="copy-actionpack" onClick={handleCopyDraft}>
          글 초안 복사 (Markdown)
        </button>
        <button type="button" className="btn" data-action="download-actionpack" onClick={handleDownloadDraft}>
          .md 다운로드
        </button>
        <button type="button" className="btn" data-action="print-report" onClick={handlePrint}>
          PDF 인쇄 / 저장
        </button>
        <button type="button" className="btn" data-action="download-scorecard" onClick={handleDownloadScorecard}>
          성적표 이미지 저장 (PNG)
        </button>
        <button type="button" className="btn" data-action="copy-scorecard" onClick={handleCopySummary}>
          요약 링크·텍스트 복사
        </button>
      </div>
      <span className="ap-feedback" role="status" data-ap-feedback="1">
        {feedback}
      </span>
    </div>
  );

  return (
    <div className="tab-panel v6-brand" data-tab-panel="brand">
      <div className="finder v6-finder" ref={finderRef}>
        <div className="v6-finder-top">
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
                  <div className="search-empty">{brandsState.status === 'loading' ? '브랜드 목록을 불러오는 중…' : '일치하는 브랜드가 없습니다.'}</div>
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
          <select className="chip select-chip v6-finder-select" value={selectedSlug} aria-label="상위 20개 브랜드 중 선택" onChange={(e) => e.target.value && onSelectBrand(e.target.value)}>
            <option value="">상위 20개 브랜드 선택…</option>
            {matrix.rows.map((r) => (
              <option key={r.id || r.slug} value={r.slug}>
                {r.rank}위 {r.name}
              </option>
            ))}
          </select>
        </div>
        <div className="finder-quick">
          <span className="finder-quick-label">빠른 선택</span>
          <div className="quick-tabs" role="tablist" aria-label="상위 4개 브랜드 빠른 선택">
            {matrix.rows.slice(0, 4).map((r) => (
              <button
                key={r.id || r.slug}
                type="button"
                role="tab"
                aria-selected={r.slug === selectedSlug}
                className={`quick-tab ${r.slug === selectedSlug ? 'active' : ''}`}
                onClick={() => onSelectBrand(r.slug)}
              >
                {r.rank}위 {r.name}
              </button>
            ))}
          </div>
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
          <a className="btn" href={`https://www.genrank.com/ko-kr/e/${encodeURIComponent((brand || catBrand).slug)}`} target="_blank" rel="noopener noreferrer">
            GenRank.com에서 보기 ↗
          </a>
        </div>
      )}

      {row && (
        <>
          {brandDecision && (
            <ConclusionCard
              className="v9-brand-conclusion"
              kicker="이 브랜드의 이번 주 결론"
              status={{ label: `${brand.rank ?? row.rank}위`, tone: 'edge' }}
              context={`${snap.name_ko} · AI ${matrix.n}곳 비교`}
              sentence={brandDecision.sentence}
              facts={brandDecision.facts}
              meta={
                <>
                  측정 주 <b>{snap.week_start}</b> · 출처:{' '}
                  <a href={safeHttpUrl(snap.source?.category_url) || 'https://www.genrank.com/ko-kr'} target="_blank" rel="noopener noreferrer">
                    GenRank.com
                  </a>
                </>
              }
              actions={[
                { label: 'AI 원문 대질로 확인 →', href: categoryHash({ key: snap.key, tab: 'duel' }), id: 'open-duel' },
                { label: '전체 출처 TOP 3 보기', href: '#brand-summary', id: 'jump-summary' },
                {
                  label: criteriaOpen ? '판정 기준 닫기' : '판정 기준 보기',
                  id: 'toggle-criteria',
                  onClick: () => setCriteriaOpen((v) => !v),
                  expanded: criteriaOpen,
                  controls: 'brand-criteria-panel',
                },
              ]}
            />
          )}
          {criteriaOpen && <CriteriaDisclosure hideToggle open id="brand-criteria-panel" className="v9-conclusion-criteria" />}
          <section className="panel brand-summary" id="brand-summary" data-brand={brand.name} data-rank={brand.rank}>
            <div className="bs-head">
              <div className="bs-title">
                <span className="bs-rank">{brand.rank ?? row.rank}위</span>
                <h2>{brand.name}</h2>
                <DeltaChip previousRank={brand.previousRank} rank={brand.rank ?? row.rank} delta={brand.delta} />
                <span className="bs-score">점수 {fmtScore(brand.score)}</span>
              </div>
            </div>

            <div className="bs-grid">
              <div className="bs-cell" data-cell="exposure">
                <span className="bs-label">현재 AI 노출 상태</span>
                <div className="bs-value">
                  {row.mentionedModels}
                  <small>/{matrix.n}개 AI 언급</small>
                </div>
                <p className="bs-sub">
                  종합 언급률 <b>{fmtPct(row.totalRate, 1)}</b> ({fmtInt(row.total.mentions)}/{fmtInt(row.total.trials)}건)
                </p>
                <p className="bs-sub">
                  주간 <b>{brand.rank ?? row.rank}위</b> · 이전 주 {brand.previousRank != null ? `${brand.previousRank}위` : '비교 불가'}
                </p>
              </div>

              <div className="bs-cell bs-cell-weak" data-cell="weakest" data-weakest-ai={weakest?.short || ''}>
                <span className="bs-label">가장 약한 AI</span>
                <div className="bs-value bs-weak-hero">
                  <b className="bs-hero-rate" data-brand-kpi="weakest-rate">{weakest ? fmtPct(weakest.rate, 1) : '—'}</b>
                  {weakest && weakest.gap !== null && (
                    <span className={`bs-hero-gap ${weakest.gap >= 0 ? 'gap-plus' : 'gap-minus'}`} data-brand-kpi="weakest-gap">
                      {signedPp(weakest.gap)}
                    </span>
                  )}
                </div>
                <p className="bs-sub bs-weak-who">
                  <b>{weakest?.short || '—'}</b>
                  {weakest ? (
                    <span className="bs-nowrap"> · {fmtInt(weakest.mentions)}/{fmtInt(weakest.trials)}건</span>
                  ) : null}
                  {weakest && weakest.gap !== null && benchShort ? (
                    <span className="bs-nowrap"> · {benchShort} 대비</span>
                  ) : null}
                </p>
                {strongest && (
                  <p className="bs-sub bs-strongest">
                    <span className="bs-nowrap">가장 잘 나오는 곳</span>{' '}
                    <b>{strongest.short}</b> {fmtPct(strongest.rate, 1)}
                  </p>
                )}
              </div>

              <div className="bs-cell bs-cell-wide" data-cell="sources">
                <span className="bs-label">
                  경쟁사 인용 출처 TOP 3
                  <em className="bs-label-note">{insights.domainSource === 'competitor' && benchName ? `${benchName} 언급 답변에 인용된 사이트` : '이 카테고리 상위 인용 사이트'}</em>
                </span>
                {benchDomains.length === 0 ? (
                  <p className="bs-sub muted">연결된 출처 데이터가 없습니다.</p>
                ) : (
                  <ol className="rival-sources">
                    {benchDomains.map((d, i) => (
                      <li key={d.domain} data-domain={d.domain}>
                        <span className="rs-rank">{i + 1}</span>
                        <a className="dom" href={externalUrl(d.domain)} target="_blank" rel="noopener noreferrer">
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

            {actionLine && (
              <p className="bs-action">
                → <WithDomains text={actionLine} />
              </p>
            )}
          </section>

          <section className="panel v6-cmp-panel" data-axis-max={axisMaxPct}>
            <div className="panel-head">
              <div>
                <h3 className="panel-title">AI 6곳별 언급률 — {benchLabel ? `${benchLabel} 대비` : 'AI별 비교'}</h3>
                <p className="panel-sub">막대 = {brand.name} · 검은 세로선 = {benchName || '비교 기준'} · 오른쪽 숫자 = 차이(브랜드 − 경쟁)</p>
              </div>
              <button type="button" className="btn small-btn brand-csv-btn" data-action="download-csv" onClick={handleDownloadCsv}>
                CSV 내보내기
              </button>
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
              <span className="cmp-axis-note" data-axis-max={axisMaxPct}>
                축 기준 0~{axisMaxPct}%
              </span>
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
                      {a.benchmarkRate != null && <span className="cmp-bench" style={{ width: `${clampPct(a.benchmarkRate)}%` }} />}
                      <span className="cmp-fill" style={{ width: `${clampPct(a.rate)}%` }} />
                      {a.benchmarkRate != null && <i className="cmp-bench-mark" style={{ left: `${clampPct(a.benchmarkRate)}%` }} />}
                    </div>
                    <span className="cmp-value">{fmtPct(a.rate, 1)}</span>
                    <span className={`cmp-gap ${gap != null && gap < 0 ? 'minus' : 'plus'}`}>{signedPp(gap)}</span>
                  </div>
                );
              })}
            </div>
          </section>

          <ScorecardPanel card={card} canvasRef={scCanvasRef} summaryText={summaryText} toolbar={exportToolbar} />

          <ActionPack pack={pack} scope="brand" />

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
                      <th className="num">1위와의 차이</th>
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
