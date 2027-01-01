import { useMemo } from 'react';
import { Link } from '../lib/router.jsx';
import { fmtNum, fmtDate, fmtDateTime, pct, ageLong, statusLabel, freshnessLabel, hostOf } from '../lib/format.js';
import { questionRadar, rescueBrief, gapLine } from '../lib/radar.js';
import { GenRankLink, GENRANK, WeekTag, FreshBar, CopyButton } from '../components/Chrome.jsx';
import QuestionLive from '../components/QuestionLive.jsx';

const RISK_ORDER = { dead: 0, error: 1, old: 2, unknown: 3, caution: 4, fresh: 5 };

function riskKey(r) {
  if (r.status === 'dead') return 0;
  if (r.status === 'error' && Number(r.httpCode) >= 500) return 1;
  if (r.status === 'alive') return RISK_ORDER[r.freshness] ?? 3;
  return 3.5;
}

export default function QuestionPage({ question, detail, categoryMeta }) {
  const slug = question.slug;
  const detailQuestion = useMemo(() => (detail.questions || []).find((q) => q.slug === slug) || { slug, text: question.text, urls: [] }, [detail.questions, slug, question.text]);
  const records = useMemo(
    () =>
      (detailQuestion.urls || [])
        .map((u) => detail.records?.[u])
        .filter(Boolean)
        .sort((a, b) => riskKey(a) - riskKey(b) || String(a.url).localeCompare(String(b.url))),
    [detailQuestion.urls, detail.records],
  );
  const stats = useMemo(() => {
    const measured = records.filter((r) => r.status !== 'excluded');
    const alive = measured.filter((r) => r.status === 'alive');
    const fr = { fresh: 0, caution: 0, old: 0, unknown: 0 };
    for (const r of alive) fr[r.freshness in fr ? r.freshness : 'unknown'] += 1;
    const dead = measured.filter((r) => r.status === 'dead').length;
    const down = measured.filter((r) => ['blocked', 'challenge', 'timeout', 'invalid'].includes(r.status) || (r.status === 'error' && !(Number(r.httpCode) >= 300))).length;
    return { total: (detailQuestion.urls || []).length, measured: measured.length, alive: alive.length, ...fr, dead, down };
  }, [records, detailQuestion.urls]);
  const radar = useMemo(() => questionRadar(detailQuestion, detail), [detailQuestion, detail]);
  const week = detail.week_start || '2026-12-20';

  const modelNames = useMemo(() => new Map((question.models || []).map((m) => [m.model_id, m.name || m.model_id])), [question.models]);
  const modelRows = useMemo(() => {
    const counts = new Map();
    for (const r of question.responses || []) {
      const name = modelNames.get(r.model_id) || r.model_id;
      const cur = counts.get(name) || { name, citations: 0, domains: new Set() };
      for (const c of r.citations || []) {
        cur.citations += 1;
        if (c.domain) cur.domains.add(c.domain);
      }
      counts.set(name, cur);
    }
    return [...counts.values()].map((m) => ({ name: m.name, citations: m.citations, domains: m.domains.size })).sort((a, b) => b.citations - a.citations);
  }, [question.responses, modelNames]);

  const buckets = radar.ageBuckets || {};
  const maxBucket = Math.max(1, buckets.m0_6 || 0, buckets.m6_12 || 0, buckets.m12_18 || 0, buckets.m18plus || 0, buckets.unknown || 0);

  return (
    <main id="main">
      <div className="wrap page-head">
        <p className="sec-kicker mono">
          <span className="sec-no">Q</span> 질문 검진 · <Link href={`/c/${detail.key}/`} className="src-link">{detail.name_ko}</Link> · <Link href="/questions/" className="src-link">질문 목록</Link>
        </p>
        <h1 className="page-title">“{question.text}”</h1>
        <p className="page-dek">
          AI 6곳의 답변에서 인용된 URL {fmtNum(stats.total)}개 중 출처 사이트 {fmtNum(stats.total - stats.measured)}개를 빼고 <strong>{fmtNum(stats.measured)}개</strong>를 실제 HTTP로 검진했습니다. 정상 {fmtNum(stats.alive)} · 최신 {fmtNum(stats.fresh)} · 주의 {fmtNum(stats.caution)} · 오래됨(18개월+) {fmtNum(stats.old)} · 날짜 미상 {fmtNum(stats.unknown)} · 죽은 링크 {fmtNum(stats.dead)} · 차단·확인 못함 {fmtNum(stats.down)}.
        </p>
        <p className="page-meta mono">
          <WeekTag week={week} /> · 실측 {fmtDateTime(detail.checkedAt)} KST · <GenRankLink href={GENRANK.question(slug)} /> ·{' '}
          <Link href={`/?q=${slug}#swap`} className="src-link">교체 랩에서 이 질문으로 시작 →</Link> · <Link href={`/?watch=q:${slug}#watch`} className="src-link">워치리스트에 추가 →</Link>
        </p>
      </div>

      <div className="wrap">
        <FreshBar fresh={stats.fresh} caution={stats.caution} old={stats.old} unknown={stats.unknown} dead={stats.dead} down={stats.down} label={`${question.text} 인용 유통기한 분포`} />

        {/* 빈자리 레이더 밴드 */}
        <section className="rescue" data-question-radar={slug} data-radar-gap={radar.gap} data-radar-difficulty={radar.difficulty?.key} aria-labelledby="rescue-title">
          <div className="rescue-head">
            <div>
              <p className="mono rescue-k">빈자리 레이더 · RESCUE</p>
              <h2 id="rescue-title" className="minihead">
                이 질문의 빈자리 {radar.gap}자리 — 탈환 난이도 {radar.difficulty?.label}
              </h2>
              <p className="rescue-line">{radar.difficulty?.note} 죽은 링크 {radar.dead} · HTTP 5xx {radar.err5xx} · 18개월+ 옛 글 {radar.old} / 실측 {radar.measured} URL({radar.gapPctText}) · 경쟁 도메인 {radar.domains}개 · 인용 AI {radar.aiCount}곳.</p>
            </div>
            <CopyButton text={() => rescueBrief(radar)} label="탈환 브리프 복사" copiedLabel="브리프 복사됨" className="btn btn-solid" testid="rescue-brief" />
          </div>

          <div className="rescue-grid">
            <div className="lifecycle" aria-label="인용 수명 곡선">
              <h3 className="minihead">인용 수명 곡선</h3>
              {[
                ['m0_6', '0–6개월'],
                ['m6_12', '6–12개월'],
                ['m12_18', '12–18개월'],
                ['m18plus', '18개월+'],
                ['unknown', '날짜 미상'],
              ].map(([k, label]) => (
                <div key={k} className="lc-row" data-lifespan-bucket={k}>
                  <span className="lc-label mono">{label}</span>
                  <span className="lc-track">
                    <span className={`lc-fill lc-${k}`} style={{ width: `${(buckets[k] || 0) / maxBucket * 100}%` }} />
                  </span>
                  <span className="lc-val mono">{buckets[k] || 0}</span>
                </div>
              ))}
              <p className="lc-note mono">
                인용 나이 중앙값 {radar.medianAgeMonths !== null && radar.medianAgeMonths !== undefined ? `${radar.medianAgeMonths}개월` : '—'} · 6개월 안에 만료 구간(18개월+) 진입 {radar.expiringSoon}건 · 정상 응답 중 날짜 확인 {radar.dated}건
              </p>
            </div>
            <div className="gap-evidence">
              <h3 className="minihead">AI가 아직 근거로 대는 빈자리</h3>
              {radar.gapItems.length ? (
                <ul className="gap-ev" data-radar-evidence="1">
                  {radar.gapItems.slice(0, 6).map((g) => (
                    <li key={g.url} data-radar-evidence-url={g.url}>
                      <span className="mono gap-kind">{gapLine(g)}</span>
                      <span className="gap-title">{g.pageTitle ? g.pageTitle.slice(0, 64) : g.domain}</span>
                      <span className="mono gap-url">{g.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 72)}</span>
                      {g.models && g.models.length ? <span className="mono gap-models">인용 AI: {g.models.join(', ')}</span> : null}
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="empty-inline">이 질문에는 확인된 빈자리(죽은 링크·5xx·18개월+ 옛 글)가 없습니다. 경쟁 인용이 모두 최신이거나 확인하지 못한 URL뿐입니다.</p>
              )}
            </div>
          </div>
        </section>

        {/* 실시간 API v2 검진 */}
        <QuestionLive slug={slug} />

        {/* 실측 스냅샷 표 */}
        <section aria-labelledby="snap-title">
          <h2 id="snap-title" className="minihead">
            실측 스냅샷 — 인용 URL {stats.total}개 검진 결과 (측정 주 {week} · 실측 {fmtDate(detail.checkedAt)})
          </h2>
          <div className="table-scroll">
            <table className="ledger" data-question-records="1">
              <thead>
                <tr>
                  <th scope="col">인용 페이지</th>
                  <th scope="col">HTTP</th>
                  <th scope="col">상태</th>
                  <th scope="col">유통기한</th>
                  <th scope="col">발행·수정일</th>
                  <th scope="col">나이</th>
                  <th scope="col">날짜 근거</th>
                </tr>
              </thead>
              <tbody>
                {records.map((r) => (
                  <tr key={r.url}>
                    <td>
                      <span className="cell-title">{r.pageTitle ? r.pageTitle.slice(0, 64) : hostOf(r.url)}</span>
                      <span className="mono cell-sub">{r.url.replace(/^https?:\/\/(www\.)?/, '').slice(0, 76)}</span>
                    </td>
                    <td className="mono">{r.httpCode ?? '—'}</td>
                    <td className="cell-status">{statusLabel(r.status)}</td>
                    <td>
                      <span className={`fresh fresh-${r.status === 'alive' ? r.freshness : 'down'}`}>{r.status === 'alive' ? freshnessLabel(r.freshness) : '—'}</span>
                    </td>
                    <td className="mono">{fmtDate(r.effectiveDate)}</td>
                    <td className="mono">{r.ageMonths !== null && r.ageMonths !== undefined ? ageLong(r.ageMonths) : '—'}</td>
                    <td className="mono cell-src">{r.dateBasis || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>

        {/* AI 6곳 응답 요약 */}
        <section aria-labelledby="models-title" className="models">
          <h2 id="models-title" className="minihead">
            AI 6곳은 이 질문에 어떻게 답했나
          </h2>
          {question.verdict ? (
            <p className="verdict-note">
              <strong>{question.verdict.label}</strong> — {question.verdict.line1} {question.verdict.line2}
            </p>
          ) : null}
          <div className="table-scroll">
            <table className="ledger" data-models-table="1">
              <thead>
                <tr>
                  <th scope="col">AI</th>
                  <th scope="col">이 질문 인용 수</th>
                  <th scope="col">고유 도메인</th>
                </tr>
              </thead>
              <tbody>
                {modelRows.map((m) => (
                  <tr key={m.name}>
                    <td>{m.name}</td>
                    <td className="mono">{m.citations}</td>
                    <td className="mono">{m.domains}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {question.verdict?.line1 ? (
            <p className="page-meta mono">
              GenRank.com API v2 원문 응답 요약(측정 주 {question.week_start || week} · 방법론 v{question.methodology_version || '—'}) · 응답 원문은 <GenRankLink href={GENRANK.question(slug)} />에서 확인 · 출처: GenRank.com
            </p>
          ) : null}
        </section>

        <p className="page-meta mono">
          같은 카테고리: <Link href={`/c/${detail.key}/`} className="src-link">{detail.name_ko} 전체 질문 →</Link> · <Link href="/opportunities/" className="src-link">빈자리 레이더 →</Link> · 출처: GenRank.com API v2 측정 주 {week} · GeoScope 실제 HTTP 검진 {fmtDate(detail.checkedAt)}
        </p>
      </div>
    </main>
  );
}
