import { wrapKo, verdictInk, bucketSegments } from '../lib/stampSvg.js';

const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');

function verdictRule(stamp) {
  if (stamp.kind === 'url') return `HTTP ${stamp.httpCode ?? '—'} · ${stamp.dateBasis || '날짜 근거 없음'}`;
  if (stamp.verdict === 'expired') return '기준: 18개월+ 옛 글 30% 이상';
  if (stamp.verdict === 'caution') return '기준: 18개월+ 옛 글 10~30%';
  if (stamp.verdict === 'fresh') return '기준: 18개월+ 옛 글 10% 미만';
  return '기준: 날짜 확인 인용 3건 미만';
}

function BucketBar({ stamp }) {
  const segs = bucketSegments(stamp);
  if (!segs) return null;
  return (
    <div className="stamp-buckets" data-stamp-buckets="1">
      <div className="stamp-bucket-track" role="img" aria-label={`인용 나이 분포 — 최신 ${stamp.fresh}, 주의 ${stamp.caution}, 18개월+ ${stamp.old}, 날짜 미상 ${stamp.unknown}`}>
        {segs.map((s) =>
          s.n > 0 ? <span key={s.key} className={`stamp-bucket-seg sb-${s.key}`} style={{ flexGrow: s.n, flexBasis: 0 }} /> : null,
        )}
      </div>
      <div className="stamp-bucket-legend mono">
        {segs.map((s) => (
          <span key={s.key} data-bucket={s.key} className={s.n ? '' : 'is-zero'}>
            <i className={`stamp-bucket-dot sb-${s.key}`} aria-hidden="true" />
            {s.label} {fmt(s.n)}
          </span>
        ))}
      </div>
    </div>
  );
}

/**
 * The 「AI 답변 유통기한 스티커」 — a food-label / receipt style card.
 * Every number comes from the measured stamp (public/data/audit/stamps.json) or the live
 * /api/check-url response for a URL stamp.
 */
export function StampCard({ stamp, overall = null, origin = 'https://geoscope-21z.pages.dev', onPng, onSvg, onShare, action = { status: 'idle', message: '' } }) {
  if (!stamp) return null;
  const isUrl = stamp.kind === 'url';
  const ink = verdictInk(stamp.verdict);
  return (
    <article
      className={`stamp-card stamp-card-${stamp.verdict}`}
      data-stamp-card="1"
      data-stamp-kind={stamp.kind}
      data-stamp-verdict={stamp.verdict}
      data-stamp-slug={stamp.slug || ''}
      data-stamp-domain={stamp.domain || ''}
      aria-label={`AI 답변 유통기한 스티커 — ${isUrl ? stamp.domain : stamp.text}`}
    >
      <header className="stamp-head">
        <p className="stamp-brand">
          <span className="stamp-brand-sq" aria-hidden="true" />
          <span>AI 답변 유통기한</span>
        </p>
        <p className="stamp-brand-sub mono">FRESHNESS STAMP · 출처: GenRank.com</p>
      </header>
      <div className="stamp-rule is-heavy" aria-hidden="true" />

      <div className="stamp-body">
        <div className="stamp-main">
          <p className="stamp-k mono">{isUrl ? '검진한 URL' : 'AI에 물어본 질문'}</p>
          <p className="stamp-question" data-stamp-question="1">
            {isUrl ? stamp.title || stamp.domain : stamp.text}
          </p>
          <p className="stamp-subline mono" data-stamp-sublabel="1">
            {isUrl ? stamp.url : `/${stamp.slug}/ · ${stamp.categoryName || ''}`}
          </p>

          {isUrl ? (
            <dl className="stamp-facts">
              <div>
                <dt className="mono">HTTP</dt>
                <dd data-stamp-http="1">
                  {stamp.httpCode ?? '—'} · {stamp.status === 'alive' ? '정상 응답' : stamp.status === 'dead' ? '죽은 링크' : '응답 확인 불가'}
                </dd>
              </div>
              <div>
                <dt className="mono">날짜 근거</dt>
                <dd data-stamp-datebasis="1">{stamp.dateBasis || '없음'}</dd>
              </div>
              <div>
                <dt className="mono">기준일</dt>
                <dd data-stamp-effectivedate="1">{stamp.effectiveDate || '날짜 미상'}</dd>
              </div>
            </dl>
          ) : (
            <>
              <dl className="stamp-facts">
                <div>
                  <dt className="mono">18개월+ 옛 글</dt>
                  <dd>
                    <strong data-stamp-oldpct="1">{stamp.oldPct}%</strong> · 날짜 확인 {fmt(stamp.dated)}건 중 {fmt(stamp.old)}건
                  </dd>
                </div>
                <div>
                  <dt className="mono">평균 인용 나이</dt>
                  <dd>{fmt(stamp.avgAgeDays)}일</dd>
                </div>
                <div>
                  <dt className="mono">인용 반감기</dt>
                  <dd>
                    <strong data-stamp-halflife="1">{`D-${fmt(stamp.halfLifeDays)}`}</strong>
                  </dd>
                </div>
              </dl>
              <BucketBar stamp={stamp} />
            </>
          )}
        </div>

        <div className="stamp-seal-wrap">
          <div className="stamp-seal" style={{ color: ink }} data-stamp-seal="1">
            <span className="stamp-seal-label" data-stamp-verdict-label="1">
              {stamp.verdictLabel}
            </span>
            <span className="stamp-seal-made mono" data-stamp-made="1">
              {stamp.makeDays != null ? `제조 D-${fmt(stamp.makeDays)}` : '제조일 미상'}
            </span>
            <span className="stamp-seal-foot mono">
              {isUrl ? (stamp.effectiveDate ? `기준일 ${stamp.effectiveDate}` : '날짜 미상') : `인용 반감기 D-${fmt(stamp.halfLifeDays)}`}
            </span>
          </div>
        </div>
      </div>

      {!isUrl && stamp.oldest ? (
        <div className="stamp-zombie" data-stamp-oldest="1">
          <p className="mono stamp-zombie-k">
            가장 오래된 인용{stamp.verdict === 'expired' ? ' · 좀비 인용' : ''}
          </p>
          <p className="stamp-zombie-line">
            <strong data-stamp-oldest-days="1">{fmt(stamp.oldest.ageDays)}일 전</strong>
            <span className="mono"> ({stamp.oldest.effectiveDate}) · {stamp.oldest.domain}</span>
          </p>
          <p className="stamp-zombie-title">{stamp.oldest.pageTitle || stamp.oldest.url}</p>
          <a href={stamp.oldest.url} target="_blank" rel="noopener noreferrer nofollow" className="mono stamp-zombie-url" data-stamp-oldest-url="1">
            {stamp.oldest.url}
          </a>
        </div>
      ) : null}

      {!isUrl && overall?.oldestZombie ? (
        <div className="stamp-overall" data-stamp-overall="1">
          <p className="mono stamp-overall-k">이 서비스에서만 알 수 있는 사실</p>
          <p className="stamp-overall-line">
            전체 인용 반감기 <strong data-overall-halflife="1">{`D-${fmt(overall.halfLifeDays)}`}</strong>
            <span className="stamp-overall-sep"> · </span>
            최고령 좀비 인용{' '}
            <a href={overall.oldestZombie.url} target="_blank" rel="noopener noreferrer nofollow" className="src-link" data-overall-zombie="1">
              {`D-${fmt(overall.oldestZombie.ageDays)} (${overall.oldestZombie.effectiveDate})`}
            </a>
            <span className="mono">{` · ${(overall.oldestZombie.models || [])[0] || ''}가 아직 인용 중`}</span>
          </p>
        </div>
      ) : null}

      <div className="stamp-rule is-dash" aria-hidden="true" />

      <div className="stamp-foot">
        <p className="stamp-source mono" data-stamp-source="1">
          {stamp.sourceLine} · {stamp.checkedLine}
        </p>
        <div className="stamp-links mono" data-stamp-links="1">
          {isUrl ? (
            <span className="stamp-link-chunk">URL 실시간 검진 · GeoScope Worker /api/check-url</span>
          ) : (
            <>
              <a href={stamp.genrankUrl} target="_blank" rel="noopener noreferrer" className="src-link stamp-link-chunk" data-stamp-genrank="1">
                GenRank.com 질문 원문 ↗
              </a>
              <span className="stamp-link-sep">·</span>
              <span className="stamp-link-chunk">{`측정 주 ${stamp.week_start || '2026-12-20'}`}</span>
            </>
          )}
        </div>
        <div className="stamp-actions" data-stamp-actions="1">
          <button type="button" className="btn btn-solid btn-sm" onClick={onPng} data-stamp-download-png="1">
            스티커 PNG 저장
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onSvg} data-stamp-download-svg="1">
            SVG 저장
          </button>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onShare} data-stamp-share="1">
            공유
          </button>
          {!isUrl && stamp.slug ? (
            <a className="btn btn-ghost btn-sm" href={stamp.path} data-stamp-question-link="1">
              이 질문 검진표 →
            </a>
          ) : null}
        </div>
        <p className="mono stamp-action-state" role="status" aria-live="polite" data-stamp-action-state={action.status} data-stamp-action-message="1">
          {action.status === 'done' || action.status === 'error' ? action.message : ''}
        </p>
        <p className="mono stamp-permalink">
          {`공유 주소 ${origin}${isUrl ? '' : stamp.shareUrl}`}
        </p>
      </div>
    </article>
  );
}

function Arrow({ x1, x2, y, label, vertical = false, y2 }) {
  if (vertical) {
    return (
      <g className="flow-arrow" aria-hidden="true">
        <line x1={x1} y1={y} x2={x1} y2={y2 - 4} stroke="#141311" strokeWidth="1.6" />
        <polygon points={`${x1 - 5},${y2 - 8} ${x1 + 5},${y2 - 8} ${x1},${y2}`} fill="#141311" />
        {label ? (
          <text x={x1 + 10} y={(y + y2) / 2 + 3} className="flow-arrow-label">
            {label}
          </text>
        ) : null}
      </g>
    );
  }
  return (
    <g className="flow-arrow" aria-hidden="true">
      <line x1={x1} y1={y} x2={x2 - 4} y2={y} stroke="#141311" strokeWidth="1.6" />
      <polygon points={`${x2 - 8},${y - 5} ${x2 - 8},${y + 5} ${x2},${y}`} fill="#141311" />
      {label ? (
        <text x={(x1 + x2) / 2} y={y - 10} textAnchor="middle" className="flow-arrow-label">
          {label}
        </text>
      ) : null}
    </g>
  );
}

function flowModel(stamp) {
  const isUrl = stamp?.kind === 'url';
  if (!stamp) return null;
  if (isUrl) {
    return {
      n1: { no: '①', k: '내 URL', lines: wrapKo(stamp.domain || stamp.url, 16, 1), sub: stamp.url.replace(/^https?:\/\//, '').slice(0, 30) },
      n2: {
        no: '②',
        k: '실제 HTTP로 읽은 날짜',
        big: `HTTP ${stamp.httpCode ?? '—'} ${stamp.status === 'alive' ? '정상' : stamp.status}`,
        l1: `날짜 근거 ${stamp.dateBasis || '없음'}`,
        l2: `기준일 ${stamp.effectiveDate || '날짜 미상'}`,
      },
      n3: { no: '③', k: '페이지 유통기한 판정', verdict: stamp.verdictLabel, ink: verdictInk(stamp.verdict), made: stamp.makeDays != null ? `제조 D-${fmt(stamp.makeDays)}` : '제조일 미상', rule: '실제 HTTP 응답 기준' },
      arrowA: 'URL',
      arrowB: 'GET',
    };
  }
  return {
    n1: { no: '①', k: '내 질문', lines: wrapKo(stamp.text, 14, 2), sub: stamp.categoryName || '' },
    n2: {
      no: '②',
      k: 'AI가 꺼내 온 옛 글',
      big: `인용 URL ${fmt(stamp.measured)}개`,
      l1: `18개월+ 옛 글 ${fmt(stamp.old)}개 (${stamp.oldPct}%)`,
      l2: stamp.oldest ? `가장 오래된 인용 ${fmt(stamp.oldest.ageDays)}일 전` : `날짜 확인 ${fmt(stamp.dated)}건`,
      segs: bucketSegments(stamp),
    },
    n3: { no: '③', k: '답변 신선도 판정', verdict: stamp.verdictLabel, ink: verdictInk(stamp.verdict), made: `제조 D-${fmt(stamp.makeDays)}`, rule: verdictRule(stamp) },
    arrowA: 'GenRank.com API v2',
    arrowB: '실제 HTTP 검진',
  };
}

function MiniBuckets({ segs, x, y, w, h = 9 }) {
  if (!segs) return null;
  let cx = x;
  return (
    <g>
      {segs.map((s) => {
        const sw = Math.max(0, s.pct * w);
        const el = sw > 0 ? <rect key={s.key} x={cx} y={y} width={sw} height={h} fill={s.color} /> : null;
        cx += sw;
        return el;
      })}
    </g>
  );
}

/**
 * 3-step structure diagram (own inline SVG): ① 내 질문 → ② AI가 꺼내 온 옛 글 → ③ 답변 신선도 판정.
 * Desktop horizontal (900×204) and mobile vertical (360×412) variants.
 */
export function StampFlow({ stamp, weekStart = '2026-12-20' }) {
  const m = flowModel(stamp);
  if (!m) return null;
  return (
    <figure className="flow-figure" data-stamp-flow="1" aria-label="유통기한 판정 구조 — 내 질문, AI가 꺼내 온 옛 글, 답변 신선도 판정 3단계">
      {/* ── desktop (right column, vertical 3-step flow) ── */}
      <svg className="flow-svg flow-svg-d" viewBox="0 0 560 432" role="img" aria-label={`3단계 구조도: ${m.n1.k} → ${m.n2.k} → ${m.n3.k}`} data-flow-svg="desktop">
        <rect x="0.5" y="0.5" width="559" height="100" fill="none" stroke="#141311" strokeWidth="1.5" />
        <rect x="0" y="0" width="560" height="5" fill="#141311" />
        <text x="16" y="28" className="flow-k">
          {m.n1.no} {m.n1.k}
        </text>
        {m.n1.lines.map((ln, i) => (
          <text key={i} x="16" y={56 + i * 23} className="flow-q">
            {ln}
          </text>
        ))}
        <text x="16" y={m.n1.lines.length > 1 ? 98 : 80} className="flow-sub">
          {m.n1.sub.slice(0, 34)}
        </text>

        <Arrow x1={280} y={101} y2={131} vertical label={m.arrowA} />

        <rect x="0.5" y="131.5" width="559" height="134" fill="none" stroke="#141311" strokeWidth="1.5" />
        <rect x="0" y="131" width="560" height="5" fill="#d9411e" />
        <text x="16" y="159" className="flow-k">
          {m.n2.no} {m.n2.k}
        </text>
        <text x="16" y="196" className="flow-big">
          {m.n2.big}
        </text>
        <text x="16" y="222" className="flow-mid">
          {m.n2.l1}
        </text>
        {m.n2.segs ? <MiniBuckets segs={m.n2.segs} x={16} y={232} w={528} h={10} /> : null}
        <text x="16" y="258" className="flow-sub">
          {m.n2.l2}
        </text>

        <Arrow x1={280} y={266} y2={296} vertical label={m.arrowB} />

        <rect x="0.5" y="296.5" width="559" height="135" fill="none" stroke="#141311" strokeWidth="1.5" />
        <rect x="0" y="296" width="560" height="5" fill={m.n3.ink} />
        <text x="16" y="324" className="flow-k">
          {m.n3.no} {m.n3.k}
        </text>
        <text x="16" y="364" className="flow-verdict" fill={m.n3.ink} data-flow-verdict="1">
          {m.n3.verdict}
        </text>
        <text x="544" y="362" textAnchor="end" className="flow-made" data-flow-made="1">
          {m.n3.made}
        </text>
        <text x="16" y="394" className="flow-sub">
          {m.n3.rule}
        </text>
        <text x="16" y="418" className="flow-sub">
          출처: GenRank.com · 측정 주 {weekStart}
        </text>
      </svg>

      {/* ── mobile ── */}
      <svg className="flow-svg flow-svg-m" viewBox="0 0 360 428" role="img" aria-label={`3단계 구조도: ${m.n1.k} → ${m.n2.k} → ${m.n3.k}`} data-flow-svg="mobile">
        <rect x="0.5" y="0.5" width="359" height="103" fill="none" stroke="#141311" strokeWidth="1.5" />
        <rect x="0" y="0" width="360" height="4" fill="#141311" />
        <text x="14" y="28" className="flow-k">
          {m.n1.no} {m.n1.k}
        </text>
        {m.n1.lines.map((ln, i) => (
          <text key={i} x="14" y={54 + i * 22} className="flow-q-m">
            {ln}
          </text>
        ))}
        <text x="14" y={m.n1.lines.length > 1 ? 100 : 82} className="flow-sub">
          {m.n1.sub.slice(0, 34)}
        </text>

        <Arrow x1={180} y={104} y2={136} vertical label={m.arrowA} />

        <rect x="0.5" y="136.5" width="359" height="125" fill="none" stroke="#141311" strokeWidth="1.5" />
        <rect x="0" y="136" width="360" height="4" fill="#d9411e" />
        <text x="14" y="164" className="flow-k">
          {m.n2.no} {m.n2.k}
        </text>
        <text x="14" y="194" className="flow-big-m">
          {m.n2.big}
        </text>
        <text x="14" y="216" className="flow-mid">
          {m.n2.l1}
        </text>
        {m.n2.segs ? <MiniBuckets segs={m.n2.segs} x={14} y={226} w={330} h={9} /> : null}
        <text x="14" y="252" className="flow-sub">
          {m.n2.l2}
        </text>

        <Arrow x1={180} y={262} y2={294} vertical label={m.arrowB} />

        <rect x="0.5" y="294.5" width="359" height="133" fill="none" stroke="#141311" strokeWidth="1.5" />
        <rect x="0" y="294" width="360" height="4" fill={m.n3.ink} />
        <text x="14" y="322" className="flow-k">
          {m.n3.no} {m.n3.k}
        </text>
        <text x="14" y="356" className="flow-verdict-m" fill={m.n3.ink} data-flow-verdict="1">
          {m.n3.verdict}
        </text>
        <text x="14" y="384" className="flow-made">
          {m.n3.made}
        </text>
        <text x="14" y="408" className="flow-sub">
          {m.n3.rule}
        </text>
      </svg>
    </figure>
  );
}
