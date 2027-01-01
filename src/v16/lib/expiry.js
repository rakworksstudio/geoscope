// GeoScope v19 — pure logic for the first-screen citation-expiry calculator
// (hero component HeroGap.jsx + scripts/test_v19.mjs). No React, deterministic.
// Thresholds are the same ones every page uses: 최신 ≤183일 · 주의 ≤548일(18개월) · 오래됨 >548일.

export const FRESH_MAX_DAYS = 183;
export const CAUTION_MAX_DAYS = 548; // ~18 months

export const AGE_PRESETS = [
  { days: 0, label: '새 글 0일' },
  { days: 30, label: '30일' },
  { days: FRESH_MAX_DAYS, label: '6개월' },
  { days: CAUTION_MAX_DAYS, label: '18개월' },
  { days: 730, label: '2년' },
];

const AGE_KO = { fresh: '최신 (6개월 이내)', caution: '주의 (6~18개월)', old: '오래됨 (18개월 초과)' };

const fmt = (n) => Number(n || 0).toLocaleString('ko-KR');

export function ageClass(ageDays) {
  if (ageDays <= FRESH_MAX_DAYS) return 'fresh';
  if (ageDays <= CAUTION_MAX_DAYS) return 'caution';
  return 'old';
}

export function parseAge(raw) {
  if (raw === '' || raw === null || raw === undefined) return 0;
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(3650, n));
}

/**
 * Citation-expiry sentence for one engine (a `model-age-gap` chart row) and the reader's page age.
 * Every number comes from the measured engine row: avgAgeDays · oldPct · old · dated.
 */
export function expiryLine(engine, ageDays) {
  const cls = ageClass(ageDays);
  const avg = engine.avgAgeDays;
  const diff = avg - ageDays;
  const remain = CAUTION_MAX_DAYS - ageDays;
  const vsAvg = diff >= 0 ? `${engine.name} 인용 평균 ${fmt(avg)}일보다 ${fmt(diff)}일 젊음` : `${engine.name} 인용 평균 ${fmt(avg)}일보다 ${fmt(-diff)}일 늙음`;
  const bound = remain > 0 ? `18개월+ 문턱(548일)까지 ${fmt(remain)}일 남음` : remain === 0 ? '오늘 18개월+ 문턱(548일)에 닿음' : `18개월+ 문턱(548일)을 ${fmt(-remain)}일 넘김`;
  const verdict =
    cls === 'old'
      ? `이 엔진은 그 구간 글을 ${engine.oldPct}%(${fmt(engine.old)}/${fmt(engine.dated)}) 인용합니다`
      : cls === 'caution'
        ? `이 엔진의 18개월+ 옛 글 비율은 ${engine.oldPct}% — 주의 구간에 들어섰습니다`
        : `이 엔진의 18개월+ 옛 글 비율은 ${engine.oldPct}% · 날짜 확인 ${fmt(engine.dated)}건 중 ${fmt(engine.old)}건`;
  return `내 글 ${fmt(ageDays)}일 — ${AGE_KO[cls]} · ${vsAvg} · ${bound} · ${verdict}.`;
}

export { AGE_KO };

/**
 * v20 compact result for the first-screen calculator (badge + one headline + one supporting line).
 * `full` keeps the exact v19 sentence so the folded "계산 문장" details and the tests stay intact.
 */
export function expirySummary(engine, ageDays) {
  const cls = ageClass(ageDays);
  const avg = engine.avgAgeDays;
  const diff = avg - ageDays;
  const remain = CAUTION_MAX_DAYS - ageDays;
  const label = cls === 'fresh' ? '최신' : cls === 'caution' ? '주의' : '오래됨';
  const range = cls === 'fresh' ? '6개월 이내' : cls === 'caution' ? '6~18개월' : '18개월 초과';
  const head = diff >= 0 ? `평균 ${fmt(avg)}일보다 ${fmt(diff)}일 젊음` : `평균 ${fmt(avg)}일보다 ${fmt(-diff)}일 늙음`;
  const bound = remain > 0 ? `548일 문턱까지 ${fmt(remain)}일 남음` : remain === 0 ? '오늘 548일 문턱에 닿음' : `548일 문턱을 ${fmt(-remain)}일 넘김`;
  return {
    cls,
    label,
    range,
    age: `내 글 ${fmt(ageDays)}일`,
    head,
    sub: `${bound} · 이 엔진 18개월+ 옛 글 ${engine.oldPct}%`,
    full: expiryLine(engine, ageDays),
  };
}
