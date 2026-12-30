import React, { useMemo } from 'react';
import { Link } from '../lib/router.jsx';
import { fmtNum, fmtDate, pct } from '../lib/format.js';
import { GenRankLink, GENRANK, WeekTag, FreshBar } from '../components/Chrome.jsx';

export default function CategoryPage({ detail }) {
  if (!detail) return null;
  const records = detail.records || {};
  const s = useMemo(() => {
    const recs = Object.values(records);
    const alive = recs.filter((r) => r.status === 'alive');
    const st = { alive: alive.length, dead: 0, blocked: 0, challenge: 0, timeout: 0, error: 0, invalid: 0, excluded: 0 };
    const fr = { fresh: 0, caution: 0, old: 0, unknown: 0 };
    for (const r of recs) st[r.status] = (st[r.status] || 0) + 1;
    for (const r of alive) fr[r.freshness in fr ? r.freshness : 'unknown'] += 1;
    const down = st.blocked + st.challenge + st.timeout + st.error + st.invalid;
    return { total: recs.length, measured: recs.length - st.excluded, excluded: st.excluded, st, fr, down, aliveOld: fr.old };
  }, [records]);

  const qRows = useMemo(
    () =>
      (detail.questions || []).map((q) => {
        const recs = (q.urls || []).map((u) => records[u]).filter(Boolean);
        const measured = recs.filter((r) => r.status !== 'excluded');
        const alive = measured.filter((r) => r.status === 'alive');
        return {
          slug: q.slug,
          text: q.text,
          urlCount: (q.urls || []).length,
          measured: measured.length,
          alive: alive.length,
          old: alive.filter((r) => r.freshness === 'old').length,
          fresh: alive.filter((r) => r.freshness === 'fresh').length,
          dead: measured.filter((r) => r.status === 'dead').length,
          err5xx: measured.filter((r) => r.status === 'error' && Number(r.httpCode) >= 500).length,
          down: measured.filter((r) => ['blocked', 'challenge', 'timeout', 'invalid'].includes(r.status)).length,
          unknown: alive.filter((r) => r.freshness === 'unknown').length,
        };
      }),
    [detail.questions, records],
  );

  const maxUrls = Math.max(1, ...qRows.map((q) => q.urlCount));

  return (
    <main id="main">
      <div className="wrap page-head">
        <p className="sec-kicker mono">
          <span className="sec-no">C</span> 카테고리 · <Link href="/categories/" className="src-link">카테고리 목록</Link> · {detail.group}
        </p>
        <h1 className="page-title">{detail.name_ko}</h1>
        <p className="page-dek">
          {detail.name_en} · 질문 {detail.questions.length}개의 AI 6곳 답변에서 인용된 URL {fmtNum(s.total)}개 중 출처 사이트 GenRank.com {fmtNum(s.excluded)}개를 빼고 <strong>{fmtNum(s.measured)}개</strong>를 실제 HTTP로 검진했습니다. 정상 {fmtNum(s.st.alive)} · 오래됨(18개월+) {fmtNum(s.aliveOld)} · 죽은 링크 {fmtNum(s.st.dead)} · 차단·확인 못함 {fmtNum(s.down)} · 날짜 미상 {fmtNum(s.fr.unknown)}.
        </p>
        <p className="page-meta mono">
          <WeekTag week={detail.week_start} /> · 실측 {fmtDate(detail.checkedAt)} · <GenRankLink href={GENRANK.category(detail.key)} /> · <Link href="/opportunities/" className="src-link">빈자리 레이더에서 보기 →</Link>
        </p>
      </div>
      <div className="wrap">
        <FreshBar fresh={s.fr.fresh} caution={s.fr.caution} old={s.fr.old} unknown={s.fr.unknown} dead={s.st.dead} down={s.down} label={`${detail.name_ko} 유통기한 분포`} />

        <h2 className="minihead">질문 {qRows.length}개</h2>
        <ol className="qlist" data-cat-questions="1">
          {qRows.map((q) => (
            <li key={q.slug} className="qlist-row qlist-rich" data-cat-q={q.slug}>
              <div className="qlist-main">
                <Link href={`/q/${q.slug}/`} className="radar-q">
                  “{q.text}”
                </Link>
                <p className="radar-meta mono">
                  실측 {q.measured} URL · 정상 {q.alive} · 최신 {q.fresh} · 18개월+ {q.old} · 죽은 링크 {q.dead} · 5xx {q.err5xx} · 차단·확인 못함 {q.down} · 날짜 미상 {q.unknown}
                </p>
                <div className="qbar" aria-hidden="true">
                  <span className="qb-fresh" style={{ width: `${(q.fresh / maxUrls) * 100}%` }} />
                  <span className="qb-caution" style={{ width: `${((q.old * 0.6) / maxUrls) * 100}%` }} />
                  <span className="qb-old" style={{ width: `${(q.old / maxUrls) * 100}%` }} />
                </div>
              </div>
              <div className="qlist-links">
                <Link href={`/?q=${q.slug}#swap`} className="textlink">
                  교체 랩 →
                </Link>
                <GenRankLink href={GENRANK.question(q.slug)} />
              </div>
            </li>
          ))}
        </ol>

        <p className="page-meta mono">
          산식: 오래됨 = 정상 응답(HTTP 2xx) 중 발행·수정일이 18개월(548일) 초과. 차단·확인 못함은 “페이지가 사라졌다”는 뜻이 아니며 정상에 합치지 않습니다. · 출처: GenRank.com API v2 측정 주 {detail.week_start} · GeoScope 실제 HTTP 검진 {fmtDate(detail.checkedAt)} · <GenRankLink href={GENRANK.site} />
        </p>
      </div>
    </main>
  );
}
