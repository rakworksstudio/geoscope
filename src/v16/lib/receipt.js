// GeoScope v17 — 「인용 유통기한 영수증 (Citation Expiry Receipt)」 pure builder.
//
// A thermal-receipt styled share card built ONLY from the live check results the Worker
// returned for this run (no cached audit numbers, no invented stats):
//   URL · check timestamp · HTTP status · age/expiry verdict · date-evidence source ·
//   JSON-LD / llms.txt flags · 5-signal verdict · GenRank.com competitive gap for the question.
//
// Pure (no DOM) so it is unit-tested in scripts/test_v17.mjs and rendered by both the React card
// (ReceiptCard.jsx) and the client-side canvas PNG renderer (receiptCanvas.js).

import { FRESH_KO, ageText, humanBytes, dateBasisChip, compareSignals, swapVerdict, brandFromUrl } from './swap.js';

const STATUS_KO = {
  alive: '정상',
  dead: '죽은 링크',
  blocked: '접근 차단',
  challenge: '확인 대기(봇 확인)',
  timeout: '응답 없음',
  error: '응답 오류',
  invalid: '검사 불가',
  excluded: '검진 제외',
};

export const WINNER_KO = { me: '내 페이지', comp: '경쟁사', tie: '동률', na: '판정 보류' };

function fnv1a(str) {
  let h = 0x811c9dc5;
  const s = String(str || '');
  for (let i = 0; i < s.length; i += 1) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** Deterministic decorative barcode bits from a receipt number (not a real barcode / not data). */
export function barcodeBits(seedStr, n = 64) {
  let x = fnv1a(seedStr) || 0x9e3779b9;
  const bits = [];
  for (let i = 0; i < n; i += 1) {
    x ^= x << 13;
    x >>>= 0;
    x ^= x >>> 17;
    x ^= x << 5;
    x >>>= 0;
    bits.push(x & 1);
  }
  // guard bars at both ends, like a receipt barcode
  bits[0] = 1;
  bits[1] = 1;
  bits[2] = 0;
  bits[n - 3] = 0;
  bits[n - 2] = 1;
  bits[n - 1] = 1;
  return bits;
}

export function kstDateTime(iso) {
  if (!iso) return null;
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return null;
  const k = new Date(t + 9 * 3600 * 1000);
  const y = k.getUTCFullYear();
  const m = String(k.getUTCMonth() + 1).padStart(2, '0');
  const d = String(k.getUTCDate()).padStart(2, '0');
  const hh = String(k.getUTCHours()).padStart(2, '0');
  const mm = String(k.getUTCMinutes()).padStart(2, '0');
  return `${y}.${m}.${d} ${hh}:${mm} KST`;
}

function kstYmd(iso) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '00000000';
  const k = new Date(t + 9 * 3600 * 1000);
  return `${k.getUTCFullYear()}${String(k.getUTCMonth() + 1).padStart(2, '0')}${String(k.getUTCDate()).padStart(2, '0')}`;
}

function sideInfo(check, url) {
  const u = url || check?.finalUrl || check?.url || '';
  if (!check) {
    return {
      url: u, host: brandFromUrl(u), httpCode: null, status: null, statusKo: '검사 없음', http: '—',
      freshness: 'unknown', freshnessKo: '검사 없음', age: '—', dateBasis: null, basisChip: null, dateValue: null,
      jsonLdFlag: false, jsonLd: '—', llmsFlag: false, llms: '—', measured: null, measuredKst: null,
      cache: null, cacheKo: null, chips: [],
    };
  }
  const alive = check.status === 'alive';
  return {
    url: u,
    host: brandFromUrl(u),
    httpCode: check.httpCode ?? null,
    status: check.status || 'error',
    statusKo: STATUS_KO[check.status] || check.status || '—',
    http: check.httpCode != null ? `HTTP ${check.httpCode} · ${STATUS_KO[check.status] || check.status}` : STATUS_KO[check.status] || '—',
    freshness: alive ? (check.freshness || 'unknown') : 'unknown',
    freshnessKo: alive ? (FRESH_KO[check.freshness] || '날짜 미상') : '응답 없음',
    age: alive ? ageText(check) : '—',
    dateBasis: check.dateBasis || null,
    basisChip: dateBasisChip(check),
    dateValue: check.effectiveDate ? String(check.effectiveDate).slice(0, 10) : null,
    jsonLdFlag: !!(alive && check.hasJsonLd),
    jsonLd: alive ? `${check.hasJsonLd ? '있음' : '없음'}${check.hasJsonLd ? ` · ${Number(check.jsonLdBlocks || 0)}블록` : ''}${check.jsonLdTypes?.length ? ` (${check.jsonLdTypes.slice(0, 3).join(', ')})` : ''}` : '—',
    llmsFlag: !!(check.llmsTxt && check.llmsTxt.present),
    llms: check.llmsTxt ? (check.llmsTxt.present ? `있음 (HTTP ${check.llmsTxt.httpCode ?? '—'} · ${humanBytes(check.llmsTxt.bytes)})` : `없음 (HTTP ${check.llmsTxt.httpCode ?? '—'})`) : '확인 안 함',
    measured: check.checkedAt || null,
    measuredKst: kstDateTime(check.checkedAt),
    cache: check.cache || null,
    cacheKo: check.cache === 'HIT' ? '24h 캐시' : check.cache === 'MISS' ? '방금 실측' : check.cache === 'COALESCED' ? '동시요청 병합' : null,
    chips: [dateBasisChip(check), check.llmsTxt ? `llms=1 프로브` : null].filter(Boolean),
  };
}

/**
 * Build the receipt object from one Swap Lab run.
 * @param {object} p
 * @param {string} p.question
 * @param {string} p.questionSlug
 * @param {string|null} [p.weekStart]
 * @param {object} [p.kit]    buildPatchKit() result (rows + verdict already computed)
 * @param {object} p.mine     /api/check-url result for my URL
 * @param {object} p.comp     /api/check-url result for the competitor citation URL
 * @param {string} p.competitorUrl
 * @param {string} p.myUrl
 * @param {string|null} [p.checkedAt]
 * @param {object|null} [p.gap] row from audit search-index (gap / difficulty / dead / err5xx / old / domains / aiCount)
 */
export function buildReceipt({ question, questionSlug, weekStart, kit, mine, comp, competitorUrl, myUrl, checkedAt, gap, nowMs }) {
  const rows = kit?.rows?.length ? kit.rows : compareSignals(mine, comp);
  const verdict = kit?.verdict || swapVerdict(rows);
  const issuedIso = checkedAt || mine?.checkedAt || comp?.checkedAt || new Date(nowMs || Date.now()).toISOString();
  const seedInput = `${myUrl || ''}|${competitorUrl || ''}|${issuedIso}|${questionSlug || ''}`;
  const hash = fnv1a(seedInput).toString(36).toUpperCase().padStart(7, '0').slice(-6);
  const receiptNo = `GS-${kstYmd(issuedIso)}-${hash}`;
  const m = sideInfo(mine, myUrl);
  const c = sideInfo(comp, competitorUrl);
  const signals = rows.map((r) => ({
    id: r.id,
    label: r.label,
    mine: r.mine.main,
    comp: r.comp.main,
    winner: r.winner,
    winnerKo: WINNER_KO[r.winner] || r.winner,
  }));
  const gapInfo =
    gap && typeof gap.gap === 'number'
      ? {
          gap: gap.gap,
          gapPctText: gap.gapPctText || null,
          difficultyKey: gap.difficultyKey || null,
          difficultyLabel: gap.difficultyLabel || null,
          dead: typeof gap.dead === 'number' ? gap.dead : null,
          err5xx: typeof gap.err5xx === 'number' ? gap.err5xx : null,
          old: typeof gap.old === 'number' ? gap.old : null,
          domains: typeof gap.domains === 'number' ? gap.domains : null,
          aiCount: typeof gap.aiCount === 'number' ? gap.aiCount : null,
        }
      : null;
  const questionUrl = questionSlug ? `https://www.genrank.com/ko-kr/q/${questionSlug}` : null;
  const receipt = {
    receiptNo,
    hash,
    issuedAtIso: issuedIso,
    issuedAtKst: kstDateTime(issuedIso),
    question: question || '',
    questionSlug: questionSlug || '',
    questionUrl,
    weekStart: weekStart || null,
    myUrl: m.url,
    myHost: m.host,
    mine: m,
    competitorUrl: c.url,
    compHost: c.host,
    comp: c,
    signals,
    verdict: {
      tone: verdict.tone,
      line: verdict.line,
      meWins: verdict.meWins?.length ?? 0,
      compWins: verdict.compWins?.length ?? 0,
      ties: verdict.ties ?? 0,
      pending: verdict.pending ?? 0,
      totalDecided: verdict.totalDecided ?? 0,
      score: `내 페이지 ${verdict.meWins?.length ?? 0} : ${verdict.compWins?.length ?? 0} 경쟁사`,
    },
    gap: gapInfo,
    barcode: barcodeBits(receiptNo),
    source: 'Worker /api/check-url?llms=1 · GenRank.com API v2',
  };
  receipt.text = receiptText(receipt);
  return receipt;
}

const RULE = '────────────────────────────────────────';
const HEAVY = '━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━';

function sideLines(label, s) {
  const out = [];
  out.push(` ${label}  ${s.host || '—'}`);
  out.push(`   ${s.url || '—'}`);
  out.push(`   ${s.http} · ${s.freshnessKo} · ${s.age}`);
  out.push(`   날짜 근거  ${s.dateBasis || '없음'}${s.basisChip ? ` · ${s.basisChip}` : ''}`);
  out.push(`   구조화     JSON-LD ${s.jsonLd}`);
  out.push(`   llms.txt   ${s.llms}`);
  out.push(`   측정       ${s.measuredKst || '—'}${s.cacheKo ? ` · ${s.cacheKo}` : ''}`);
  return out;
}

/** Monospace, copy-paste friendly receipt text (clipboard “영수증 텍스트 복사”). */
export function receiptText(r) {
  const lines = [];
  lines.push(HEAVY);
  lines.push(' 인용 유통기한 · CITATION EXPIRY RECEIPT');
  lines.push(' 인용 유통기한 (GeoScope) · geoscope-21z.pages.dev');
  lines.push(HEAVY);
  lines.push(` 영수증 번호   ${r.receiptNo}`);
  lines.push(` 발행 시각     ${r.issuedAtKst || '—'}`);
  lines.push(` 측정 주       ${r.weekStart || '—'} · GenRank.com API v2`);
  lines.push(` 질문          “${r.question}”`);
  if (r.questionUrl) lines.push(` 원문          ${r.questionUrl}`);
  lines.push(RULE);
  lines.push(...sideLines('내 페이지', r.mine));
  lines.push(RULE);
  lines.push(...sideLines('경쟁 인용', r.comp));
  lines.push(RULE);
  lines.push(' 신호        내 페이지 / 경쟁사 → 우세');
  for (const s of r.signals) {
    lines.push(` · ${s.label}: ${s.mine}  vs  ${s.comp}  →  ${s.winnerKo}`);
  }
  lines.push(RULE);
  lines.push(` 판정        ${r.verdict.score}${r.verdict.pending ? ` · 판정 보류 ${r.verdict.pending}` : ''}`);
  lines.push(`             ${r.verdict.line}`);
  if (r.gap) {
    const g = r.gap;
    lines.push(` 경쟁 빈자리  이 질문 빈자리 ${g.gap}자리${g.gapPctText ? ` (${g.gapPctText})` : ''}${g.difficultyLabel ? ` · ${g.difficultyLabel}` : ''}`);
    const parts = [];
    if (g.dead != null) parts.push(`죽은 링크 ${g.dead}`);
    if (g.err5xx != null) parts.push(`HTTP 5xx ${g.err5xx}`);
    if (g.old != null) parts.push(`18개월+ 옛 글 ${g.old}`);
    if (g.domains != null) parts.push(`경쟁 도메인 ${g.domains}개`);
    if (g.aiCount != null) parts.push(`AI ${g.aiCount}곳`);
    if (parts.length) lines.push(`             ${parts.join(' · ')}`);
  }
  lines.push(RULE);
  lines.push(` ${r.source} 실측 응답으로만 뽑았습니다.`);
  lines.push(' 다시 뽑으면 그 시점의 HTTP 응답으로 갱신됩니다. · geoscope-21z.pages.dev');
  lines.push(` ${r.barcode.map((b) => (b ? '▮' : ' ')).join('')}`);
  lines.push(` ${r.receiptNo} · GenRank 질문 주소 해시`);
  return lines.join('\n');
}

