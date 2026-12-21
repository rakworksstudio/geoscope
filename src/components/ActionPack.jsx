import React, { useMemo, useState } from 'react';
import { buildActionPack } from '../lib/actionPack.js';
import { copyText, downloadTextFile } from '../lib/browser.js';
import { fmtPct, fmtInt } from '../lib/format.js';

function ReportSheet({ report }) {
  return (
    <article className="report-sheet" data-report-sheet="1" aria-label="임원·팀장 보고용 원페이지 리포트">
      <header className="rs-head">
        <div className="rs-brand">
          <span className="rs-logo">GeoScope</span>
          <span className="rs-badge">{report.badge}</span>
        </div>
        <span className="rs-period">
          측정 주 {report.week} · 방법론 v{report.methodologyVersion} · 출처: GenRank.com
        </span>
      </header>

      <h2 className="rs-title">{report.title}</h2>
      <p className="rs-sub">
        {report.categoryEn ? `${report.categoryEn} · ` : ''}
        {report.group ? `${report.group} · ` : ''}AI {report.aiCount}곳 GenRank.com 데이터
      </p>
      <p className="rs-headline" data-report-headline="1">
        {report.headline}
      </p>

      <div className="rs-kpis">
        {report.kpis.map((k) => (
          <div key={k.label} className="rs-kpi" data-report-kpi={k.label}>
            <span>{k.label}</span>
            <b>{k.value}</b>
            <em>{k.sub}</em>
          </div>
        ))}
      </div>

      <div className="rs-cols">
        <section className="rs-block">
          <h3>지금 먼저 공략할 출처 TOP {report.media3.length}</h3>
          <table className="rs-table">
            <thead>
              <tr>
                <th>#</th>
                <th>도메인</th>
                <th>유형</th>
                <th className="num">인용 AI</th>
                <th className="num">점유</th>
              </tr>
            </thead>
            <tbody>
              {report.media3.map((m, i) => (
                <tr key={m.domain} data-report-domain={m.domain}>
                  <td>{i + 1}</td>
                  <td className="rs-domain">{m.domain}</td>
                  <td>{m.typeText}</td>
                  <td className="num">
                    {m.citeModels}/{report.aiCount}
                  </td>
                  <td className="num">{fmtPct(m.share, 1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>

        <section className="rs-block">
          <h3>비교 포인트{report.rivalName ? ` — vs ${report.rivalName}` : ''}</h3>
          {report.rivalName && report.rivals.length > 0 && (
            <table className="rs-table rs-rival-table">
              <thead>
                <tr>
                  <th>AI</th>
                  <th className="num">우리</th>
                  <th className="num">{report.rivalLabel}</th>
                  <th className="num">차이</th>
                </tr>
              </thead>
              <tbody>
                {report.rivals.map((r) => (
                  <tr key={r.short}>
                    <td>{r.short}</td>
                    <td className="num">{r.my}</td>
                    <td className="num">{r.rival}</td>
                    <td className="num">{r.gap}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <ul className="rs-points">
            {report.points.map((p) => (
              <li key={p}>{p}</li>
            ))}
          </ul>
        </section>
      </div>

      <div className="rs-cols">
        <section className="rs-block">
          <h3>제목 후보 3개</h3>
          <ol className="rs-titles">
            {report.titles.map((t) => (
              <li key={t.text}>
                <b>{t.label}</b> {t.text}
              </li>
            ))}
          </ol>
        </section>
        <section className="rs-block">
          <h3>핵심 체크리스트</h3>
          <ul className="rs-check">
            {report.checklist.map((c) => (
              <li key={c}>☐ {c}</li>
            ))}
          </ul>
        </section>
      </div>

      <footer className="rs-foot">
        <span>{report.disclaimer}</span>
        <b>GeoScope · 출처: GenRank.com</b>
      </footer>
    </article>
  );
}

/**
 * 실전 액션팩 패널 — 요약 탭(scope='category')과 내 브랜드 찾기 탭(scope='brand')에 놓입니다.
 * 버튼을 누르면 GenRank.com 실제 데이터만으로 Markdown 초안과 원페이지 리포트를 즉시 만듭니다.
 */
export default function ActionPack({ scope = 'category', snap, matrix, citations, brand = null, insights = null }) {
  const [nonce, setNonce] = useState(0);
  const [feedback, setFeedback] = useState('');
  const brandSlug = brand?.slug || null;

  const pack = useMemo(() => {
    if (nonce === 0) return null;
    return buildActionPack({ snap, matrix, citations, brand, insights });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [nonce, snap?.key, brandSlug, scope]);

  const flash = (msg) => {
    setFeedback(msg);
    setTimeout(() => setFeedback((cur) => (cur === msg ? '' : cur)), 2600);
  };

  const handleGenerate = () => {
    setNonce((n) => n + 1);
    setFeedback('');
  };

  const handleCopy = async () => {
    if (!pack) return;
    const ok = await copyText(pack.markdown);
    flash(ok ? 'Markdown 초안을 클립보드에 복사했습니다.' : '복사하지 못했습니다. 아래 Markdown 영역을 직접 선택해 복사해 주세요.');
  };

  const handleDownload = () => {
    if (!pack) return;
    const res = downloadTextFile(`${pack.fileBase}.md`, pack.markdown, 'text/markdown;charset=utf-8');
    flash(`.md 파일을 내려받았습니다 (${res.filename}).`);
  };

  const handlePrint = () => {
    if (!pack) return;
    document.body.classList.add('printing-report');
    const cleanup = () => {
      document.body.classList.remove('printing-report');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    try {
      window.print();
    } catch {
      // ignore print dialog errors
    }
  };

  return (
    <section className="panel ap-panel" data-actionpack="1" data-actionpack-scope={scope} data-actionpack-ready={pack ? '1' : '0'}>
      <div className="ap-head">
        <div>
          <h3 className="panel-title">실전 액션팩</h3>
          <p className="panel-sub">
            분석 결과를 <b>① 공략 매체용 비교 콘텐츠 초안(Markdown)</b>과 <b>② 임원·팀장 보고용 원페이지 리포트</b>로 바로 만듭니다.
            상위 인용 도메인·실제 인용 URL 제목 패턴·경쟁사 비교·약한 AI를 실제 GenRank.com 수치로 조합합니다.
          </p>
        </div>
        <button
          type="button"
          className="btn primary ap-generate"
          data-action="generate-actionpack"
          aria-expanded={pack ? 'true' : 'false'}
          onClick={handleGenerate}
        >
          {pack ? '실전 액션팩 다시 생성' : '실전 액션팩 생성'}
        </button>
      </div>

      {pack && (
        <div className="ap-body" data-actionpack-ready="1">
          <p className="ap-disclaimer" data-ap-disclaimer="1">
            {pack.disclaimer}
          </p>

          <div className="ap-toolbar">
            <button type="button" className="btn" data-action="copy-actionpack" onClick={handleCopy}>
              Markdown 복사
            </button>
            <button type="button" className="btn" data-action="download-actionpack" onClick={handleDownload}>
              .md 다운로드
            </button>
            <button type="button" className="btn" data-action="print-report" onClick={handlePrint}>
              인쇄 / PDF 저장
            </button>
            <span className="ap-feedback" role="status" data-ap-feedback="1">
              {feedback}
            </span>
          </div>

          <div className="ap-grid">
            <div className="ap-doc">
              <h4>
                <span className="ap-num">1</span> 공략 매체용 비교 콘텐츠 초안 <small>Markdown · 복사 또는 .md 다운로드</small>
              </h4>
              <pre className="ap-md" data-ap-markdown="1" tabIndex={0}>
                {pack.markdown}
              </pre>
            </div>
            <div className="ap-report-wrap">
              <h4>
                <span className="ap-num">2</span> 임원·팀장 보고용 원페이지 리포트 <small>한 장 · 인쇄 / PDF 저장</small>
              </h4>
              <ReportSheet report={pack.report} />
            </div>
          </div>

          <div className="ap-summary-strip" data-ap-summary="1">
            <span>
              <b>출처 TOP 3</b> {pack.media3.map((m) => m.domain).join(' · ') || '—'}
            </span>
            <span>
              <b>제목 후보</b> {pack.titleCandidates.length}개 · <b>체크리스트</b> {pack.checklist.length}항목 ·{' '}
              <b>실제 인용 글</b> {fmtInt(pack.titlePatterns?.scanned || 0)}개 제목 분석
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
