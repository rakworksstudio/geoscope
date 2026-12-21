import React from 'react';
import { fmtPct, fmtInt } from '../lib/format.js';
import { WithDomains } from './common.jsx';

/**
 * 원페이지 보고서 — rendered report card only. The raw Markdown draft never hits the
 * screen; it is what the "글 초안 복사 (Markdown)" / ".md 다운로드" toolbar buttons export.
 */
export function ReportSheet({ report }) {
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
        <WithDomains text={report.headline} />
      </p>

      <div className="rs-kpis">
        {report.kpis.map((k) => (
          <div key={k.label} className="rs-kpi" data-report-kpi={k.label}>
            <span>{k.label}</span>
            <b data-value={k.value}>
              <WithDomains text={k.value} />
            </b>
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
                  <td className="rs-domain dom">{m.domain}</td>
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
              <li key={p}>
                <WithDomains text={p} />
              </li>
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
                <b>{t.label}</b> <WithDomains text={t.text} />
              </li>
            ))}
          </ol>
        </section>
        <section className="rs-block">
          <h3>핵심 체크리스트</h3>
          <ul className="rs-check">
            {report.checklist.map((c) => (
              <li key={c}>
                ☐ <WithDomains text={c} />
              </li>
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
 * 실전 액션팩 패널 — brand report tab. The rendered one-page report is the main content;
 * copy / .md download / print(–PDF) / PNG scorecard live in the action toolbar above it
 * (see BrandTab). DOM keeps the `data-actionpack` structure so the print stylesheet can
 * isolate `.report-sheet` on one A4 page.
 */
export default function ActionPack({ pack = null, scope = 'brand' }) {
  if (!pack) return null;
  return (
    <section className="panel ap-panel" data-actionpack="1" data-actionpack-scope={scope} data-actionpack-ready={pack ? '1' : '0'}>
      <div className="ap-head">
        <div>
          <h3 className="panel-title">원페이지 보고서 미리보기 · 실전 액션팩</h3>
          <p className="panel-sub">
            지금 화면의 렌더링된 보고서가 그대로 인쇄·PDF가 됩니다. 상단 툴바에서 글 초안 복사(Markdown)·.md 다운로드·PDF 인쇄를 실행하세요.
          </p>
        </div>
      </div>
      <div className="ap-body">
        <p className="ap-disclaimer" data-ap-disclaimer="1">
          {pack.disclaimer}
        </p>
        <div className="ap-grid">
          <div className="ap-report-wrap">
            <ReportSheet report={pack.report} />
          </div>
        </div>
        <div className="ap-summary-strip" data-ap-summary="1">
          <span>
            <b>출처 TOP 3</b> {pack.media3.map((m) => m.domain).join(' · ') || '—'}
          </span>
          <span>
            <b>제목 후보</b> {pack.titleCandidates.length}개 · <b>체크리스트</b> {pack.checklist.length}항목 · <b>실제 인용 글</b> {fmtInt(pack.titlePatterns?.scanned || 0)}개 제목 분석 ·{' '}
            <b>원문</b> {fmtInt(pack.markdown.length)}자
          </span>
        </div>
      </div>
    </section>
  );
}
