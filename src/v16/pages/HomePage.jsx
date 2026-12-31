import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from '../lib/router.jsx';
import { SLOW_MS, SNAPSHOT_WEEK, fetchOverview, liveErrorText } from '../lib/live.js';
import { fmtDateTime, fmtNum } from '../lib/format.js';
import { rescueBrief } from '../lib/radar.js';
import SwapLab from '../components/SwapLab.jsx';
import Discoveries from '../components/Discoveries.jsx';
import WatchPanel from '../components/WatchPanel.jsx';
import StaticComparison from '../components/StaticComparison.jsx';
import { CopyButton, GenRankLink, GENRANK, Skeleton } from '../components/Chrome.jsx';

function LiveOverview() {
  const [ov, setOv] = useState({ status: 'loading', data: null, error: null, slow: false });
  const seq = useRef(0);
  const load = useCallback(() => {
    const s = ++seq.current;
    setOv({ status: 'loading', data: null, error: null, slow: false });
    const slowTimer = setTimeout(() => {
      if (seq.current === s) setOv((x) => (x.status === 'loading' ? { ...x, slow: true } : x));
    }, SLOW_MS);
    fetchOverview()
      .then((d) => {
        if (seq.current !== s) return;
        setOv({ status: 'ready', data: d, error: null, slow: false });
      })
      .catch((err) => {
        if (seq.current !== s) return;
        setOv({ status: 'error', data: null, error: err, slow: false });
      })
      .finally(() => clearTimeout(slowTimer));
  }, []);
  useEffect(() => {
    load();
    return () => {
      seq.current += 1;
    };
  }, [load]);

  const d = ov.data;
  return (
    <div className="livebox" data-live-overview={ov.status} aria-live="polite">
      <p className="livebox-k mono">
        <span className={`live-dot live-${ov.status}`} aria-hidden="true" /> GENRANK.COM API v2 · 주간 실행
      </p>
      {ov.status === 'loading' ? (
        <Skeleton lines={2} label={ov.slow ? 'GenRank.com API 응답이 평소보다 느립니다 — 계속 기다리는 중' : '최신 측정 주를 불러오는 중'} />
      ) : null}
      {ov.status === 'error' ? (
        <div className="livebox-error" role="alert" data-live-overview-error="1">
          <p className="livebox-line">
            GenRank.com API v2 연결 실패({ov.error?.code || 'ERROR'}) — 실측 스냅샷(측정 주 <span className="mono">{SNAPSHOT_WEEK}</span>) 기준으로 표시 중입니다.
          </p>
          <p className="livebox-detail">{liveErrorText(ov.error)}</p>
          <button type="button" className="btn btn-ghost" onClick={load} data-live-retry="1">
            다시 시도
          </button>
        </div>
      ) : null}
      {ov.status === 'ready' && d ? (
        <>
          <p className="livebox-week">
            <span className="mono">측정 주</span> <strong data-live-week="1">{d.week_start}</strong>
            <span className="livebox-sep" aria-hidden="true">
              /
            </span>
            <span className="mono">질문 {fmtNum(d.questions_completed)}/{fmtNum(d.questions_total)} 측정 완료</span>
            <span className="livebox-sep" aria-hidden="true">
              /
            </span>
            <span className="mono">방법론 v{d.methodology_version || '—'}</span>
          </p>
          <p className="livebox-meta mono">
            스냅샷 {SNAPSHOT_WEEK} 대비 +{deltaDays(SNAPSHOT_WEEK, d.week_start)}일 · 확인 {fmtDateTime(d.fetchedAt)} KST · <code className="inline-code">GET /api/genrank/overview</code>
          </p>
          <p className="livebox-meta">
            이 주간 평균: 질문 1개당 AI 6곳 응답·인용이 모두 이 API에서 옵니다. <GenRankLink href={GENRANK.site} />
          </p>
        </>
      ) : null}
    </div>
  );
}

function deltaDays(a, b) {
  const t1 = Date.parse(a);
  const t2 = Date.parse(b);
  if (Number.isNaN(t1) || Number.isNaN(t2)) return '—';
  return Math.round((t2 - t1) / 86400000);
}

function RadarTop({ radar }) {
  if (!radar?.questions?.length) return null;
  const t = radar.totals || {};
  return (
    <section id="radar" className="radartop" data-radar-section="1" aria-labelledby="radar-title">
      <div className="wrap">
        <div className="sec-head">
          <p className="sec-kicker mono">
            <span className="sec-no">04</span> 빈자리 레이더 · DEAD CITATION RESCUE
          </p>
          <h2 id="radar-title" className="sec-title">
            AI가 아직 인용 중인 죽은 링크 {fmtNum(t.uniqueDead)} · 18개월+ 옛 글 {fmtNum(t.uniqueOld)} — 이번 주에 뺏을 수 있는 인용 자리
          </h2>
          <p className="sec-dek">
            질문 {fmtNum(t.questions)}개 중 {fmtNum(t.withGap)}개에 빈자리 {fmtNum(t.gapSlots)}자리(죽은 링크 {fmtNum(t.uniqueDead)} · HTTP 5xx {fmtNum(t.uniqueErr5xx)} · 18개월+ 옛 글 {fmtNum(t.uniqueOld)}). 빈자리 순위에서 질문을 고르거나 바로 <Link href="/q/ecommerce-best-general-2/" className="src-link">교체 랩</Link>으로 넘어가세요.
          </p>
        </div>
        <ol className="radar-list" data-radar-list="1">
          {radar.questions.map((q, i) => (
            <li key={q.slug} className="radar-row" data-radar-slug={q.slug}>
              <span className="radar-rank mono">{String(i + 1).padStart(2, '0')}</span>
              <div className="radar-main">
                <Link href={`/q/${q.slug}/`} className="radar-q">
                  “{q.text}”
                </Link>
                <p className="radar-meta mono">
                  {q.categoryName} · 빈자리 {q.gap}자리 ({q.gapPctText}) · 죽은 링크 {q.dead} · 5xx {q.err5xx} · 옛 글 {q.old} · 경쟁 도메인 {q.domains} · AI {q.aiCount}곳 ·{' '}
                  <GenRankLink href={GENRANK.question(q.slug)} data-radar-genrank={q.slug}>
                    GenRank.com 질문 원문 ↗
                  </GenRankLink>
                </p>
                <p className="radar-domains">
                  경쟁 상위: {(q.topDomains || []).slice(0, 4).map((d) => `${d.domain}(${d.count})`).join(' · ')}
                </p>
              </div>
              <div className="radar-side">
                <span className={`diff-badge diff-${q.difficulty?.key || 'none'}`}>{q.difficulty?.label || '—'}</span>
                <CopyButton text={() => rescueBrief(q)} label="탈환 브리프 복사" copiedLabel="브리프 복사됨" className="btn btn-ghost btn-sm" testid={`radar-brief-${q.slug}`} />
              </div>
            </li>
          ))}
        </ol>
        <p className="radar-more">
          <Link href="/opportunities/" className="btn btn-solid">
            전체 166개 질문 빈자리 순위 →
          </Link>{' '}
          <Link href="/brands/" className="btn btn-ghost">
            브랜드(인용 도메인) 72개 →
          </Link>
        </p>
      </div>
    </section>
  );
}

export default function HomePage({ discoveries, radar, questions, preselectSlug, prefillUrl = '', demo = null }) {
  return (
    <main id="main">
      <section className="hero hero-v18" aria-labelledby="hero-title">
        <div className="wrap">
          <p className="kicker mono">
            월요일 09:00 <span className="kicker-sep">/</span> 주간 AI 인용 보고 30분 전
          </p>
          <div className="hero-v18-grid">
            <div className="hero-copy">
              <h1 id="hero-title" className="hero-title">
                경쟁사가 가져간 <em>인용 1칸</em>을 이번 주에 되찾는다
              </h1>
              <p className="hero-line">
                질문·경쟁 인용·내 페이지 세 개를 넣으면 5개 신호를 실제 HTTP로 비교해 <b>왜 경쟁사가 인용됐는지</b>와 <b>붙여넣을 패치 4종</b>을 바로
                만듭니다.
              </p>
              <p className="persona persona-v18">
                <strong>이 서비스를 여는 사람과 순간 —</strong> 주간 AI 인용 보고 30분 전, 경쟁사에 뺏긴 답변 한 칸을 되찾아야 하는 인하우스 SEO·콘텐츠 리드.
              </p>
            </div>
            <div className="hero-cta">
              <a href="#swap" className="btn btn-red btn-lg" data-hero-cta="1">
                내 URL 비교하기 ↓
              </a>
              <p className="hero-cta-note mono">
                실제 HTTP GET · AI 키 없음 · 결과는 브라우저에만 · <GenRankLink href={GENRANK.site} />
              </p>
            </div>
          </div>
        </div>
      </section>

      <StaticComparison demo={demo} />

      <section className="live-strip" data-live-strip="1" aria-label="GenRank.com API v2 실시간 상태와 실측 규모">
        <div className="wrap live-strip-grid">
          <LiveOverview />
          <div className="hero-facts mono">
            <span>
              실측 URL <strong>4,428</strong>
            </span>
            <span>
              날짜 확인 <strong>2,586</strong>
            </span>
            <span>
              18개월+ 옛 글 <strong>414</strong> (16.0%)
            </span>
            <span>
              죽은 링크 <strong>32</strong>
            </span>
          </div>
        </div>
      </section>

      <div className="wrap">
        <SwapLab questions={questions} defaultSlug={preselectSlug || 'ecommerce-best-general-2'} defaultMyUrl={prefillUrl} />
      </div>

      <Discoveries discoveries={discoveries} />

      <WatchPanel questions={questions} />

      <RadarTop radar={radar} />
    </main>
  );
}
