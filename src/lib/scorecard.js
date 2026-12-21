// 내 브랜드 AI 성적표 — HTML5 <canvas>만으로 1200×630 PNG 카드를 그립니다.
// 외부 라이브러리 없이 브라우저에서 바로 그려 내려받을 수 있고(오프라인·정적 호스팅 100% 동작),
// 카드 안의 모든 수치는 GenRank.com API v2 스냅샷에서 계산한 실제 값입니다.

import { fmtPct, fmtInt, fmtPp, fmtScore } from './format.js';

export const SCORECARD_WIDTH = 1200;
export const SCORECARD_HEIGHT = 630;

function signedPp(gap) {
  if (gap === null || gap === undefined || Number.isNaN(gap)) return '—';
  const v = gap * 100;
  return `${v >= 0 ? '+' : ''}${v.toFixed(1)}%p`;
}

function benchLabelOf(insights) {
  if (!insights || !insights.benchmarkName) return '—';
  const name = insights.benchmarkName;
  if (insights.benchmarkKind === 'leader') return `1위 ${name}`;
  if (insights.benchmarkKind === 'rival') return `1순위 경쟁사 ${name}`;
  if (insights.benchmarkKind === 'runnerup') return `2위 ${name}`;
  return name;
}

/**
 * 브랜드 성적표 데이터(카드·요약 텍스트 공용).
 * @param {object} args { snap, brand, insights, matrix }
 */
export function buildScorecard({ snap, brand, insights, matrix }) {
  if (!snap || !brand || !insights || !insights.row) return null;
  const row = insights.row;
  const rowTotal = row.total || {};
  const bench = insights.benchmarkRow;
  const benchTotal = bench?.total || {};
  const myRate = rowTotal.trials ? rowTotal.mentions / rowTotal.trials : row.totalRate || 0;
  const benchRate = benchTotal.trials ? benchTotal.mentions / benchTotal.trials : null;
  const gap = benchRate === null ? null : myRate - benchRate;
  const strongest = insights.strongest || null;
  const weakest = insights.weakest || null;
  const rank = brand.rank ?? row.rank ?? null;
  const n = matrix?.n || matrix?.surfaces?.length || 6;

  return {
    brandName: brand.name,
    brandSlug: brand.slug || null,
    categoryName: snap.name_ko || snap.key,
    categoryEn: snap.name_en || '',
    categorySlug: snap.key,
    group: snap.group || '',
    rank,
    score: brand.score ?? null,
    mentionedModels: row.mentionedModels ?? 0,
    modelsTotal: n,
    myRate,
    myMentions: rowTotal.mentions ?? 0,
    myTrials: rowTotal.trials ?? 0,
    strongest: strongest
      ? { short: strongest.short || strongest.label, rate: strongest.rate, mentions: strongest.mentions, trials: strongest.trials }
      : null,
    weakest: weakest
      ? { short: weakest.short || weakest.label, rate: weakest.rate, mentions: weakest.mentions, trials: weakest.trials }
      : null,
    benchmarkName: insights.benchmarkName || null,
    benchmarkKind: insights.benchmarkKind || null,
    benchmarkLabel: benchLabelOf(insights),
    benchmarkRate: benchRate,
    gap,
    week: snap.week_start || '—',
    methodologyVersion: snap.methodology_version || '—',
    source: 'GenRank.com',
  };
}

/** Keep Hangul readable in a shared URL (no %EC%8B%A0…), encode only URL-unsafe characters. */
function readableParam(value) {
  return Array.from(String(value ?? ''))
    .map((ch) => (/[A-Za-z0-9\-._~\uAC00-\uD7A3\u3131-\u318E]/.test(ch) ? ch : encodeURIComponent(ch)))
    .join('');
}

/**
 * 성적표 공유 링크.
 * localhost/127.0.0.1(또는 파일)에서는 127.0.0.1 주소를 공유하지 않고 GenRank.com의
 * 공식 카테고리 페이지로 연결합니다. 배포 도메인에서는 현재 배포 경로 + 해시 라우트를 쓰고,
 * brand 파라미터의 한글은 percent-encoding 없이 그대로 남깁니다.
 */
export function buildShareLink(snap, brand, loc = typeof window !== 'undefined' ? window.location : null) {
  const key = snap?.key || snap?.category?.key;
  if (!key) return '';
  const sourceUrl = `https://www.genrank.com/ko-kr/c/${encodeURIComponent(key)}`;
  if (!loc || !loc.hostname) return sourceUrl;
  const host = String(loc.hostname || '').toLowerCase();
  const isLocal =
    host === 'localhost' ||
    host === '127.0.0.1' ||
    host === '::1' ||
    host === '[::1]' ||
    host.endsWith('.local') ||
    loc.protocol === 'file:';
  if (isLocal) return sourceUrl;
  const brandSlug = brand?.slug ? readableParam(brand.slug) : '';
  const qs = `tab=brand${brandSlug ? `&brand=${brandSlug}` : ''}`;
  return `${loc.origin}${loc.pathname || '/'}#/c/${encodeURIComponent(key)}?${qs}`;
}

/** "요약 링크/텍스트 복사"용 텍스트 */
export function scorecardSummaryText(card, link) {
  if (!card) return '';
  const lines = [];
  lines.push(`[GeoScope] ${card.brandName} — ${card.categoryName} AI 성적표`);
  lines.push(
    `종합 ${card.rank}위 · AI ${card.mentionedModels}/${card.modelsTotal}곳 언급 · 언급률 ${fmtPct(card.myRate, 1)}${card.score !== null ? ` · 점수 ${fmtScore(card.score)}` : ''}`,
  );
  if (card.strongest) lines.push(`가장 강한 AI: ${card.strongest.short} ${fmtPct(card.strongest.rate, 1)}`);
  if (card.weakest) lines.push(`가장 약한 AI: ${card.weakest.short} ${fmtPct(card.weakest.rate, 1)}`);
  if (card.benchmarkName) lines.push(`${card.benchmarkLabel}와의 차이: ${signedPp(card.gap)} (${card.benchmarkName} ${card.benchmarkRate !== null ? fmtPct(card.benchmarkRate, 1) : '—'})`);
  lines.push(`측정 주 ${card.week} · 출처: GenRank.com`);
  if (link) lines.push(link);
  return lines.join('\n');
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, radius);
    return;
  }
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function fitFont(ctx, text, maxWidth, size, weight = 700) {
  let s = size;
  while (s > 12) {
    ctx.font = `${weight} ${s}px "Pretendard", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif`;
    if (ctx.measureText(text).width <= maxWidth) break;
    s -= 2;
  }
  return s;
}

function ellipsize(ctx, text, maxWidth) {
  let t = String(text || '');
  if (ctx.measureText(t).width <= maxWidth) return t;
  while (t.length > 1 && ctx.measureText(`${t}…`).width > maxWidth) t = t.slice(0, -1);
  return `${t}…`;
}

const FONT_STACK = '"Pretendard", "Noto Sans KR", "Noto Sans CJK KR", "Malgun Gothic", "Apple SD Gothic Neo", system-ui, sans-serif';

function drawMark(ctx, cx, cy, r, alpha = 1) {
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = '#a5b4fc';
  ctx.lineWidth = Math.max(2.5, r * 0.16);
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.globalAlpha = alpha * 0.45;
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.58, 0, Math.PI * 2);
  ctx.globalAlpha = alpha * 0.8;
  ctx.stroke();
  ctx.globalAlpha = alpha;
  ctx.fillStyle = '#e0e7ff';
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

/** 1200×630 성적표 카드를 canvas에 그립니다. */
export function drawScorecard(canvas, card) {
  if (!canvas || !card) return false;
  const W = SCORECARD_WIDTH;
  const H = SCORECARD_HEIGHT;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return false;

  // 배경: 짙은 남색 → 보라 그라데이션 + 은은한 강조 원
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#0b1222');
  bg.addColorStop(0.55, '#171a44');
  bg.addColorStop(1, '#2a1f63');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  const glow1 = ctx.createRadialGradient(1010, 80, 10, 1010, 80, 320);
  glow1.addColorStop(0, 'rgba(129,140,248,0.35)');
  glow1.addColorStop(1, 'rgba(129,140,248,0)');
  ctx.fillStyle = glow1;
  ctx.fillRect(0, 0, W, H);
  const glow2 = ctx.createRadialGradient(90, 600, 10, 90, 600, 300);
  glow2.addColorStop(0, 'rgba(56,189,248,0.20)');
  glow2.addColorStop(1, 'rgba(56,189,248,0)');
  ctx.fillStyle = glow2;
  ctx.fillRect(0, 0, W, H);

  // 상단 바: GeoScope 로고 · 문구 · 성적표 배지
  drawMark(ctx, 100, 66, 22, 1);
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#ffffff';
  ctx.font = `800 32px ${FONT_STACK}`;
  ctx.textAlign = 'left';
  ctx.fillText('GeoScope', 136, 62);
  ctx.fillStyle = '#a5b4fc';
  ctx.font = `600 18px ${FONT_STACK}`;
  ctx.fillText('AI 6곳이 인용하는 출처', 300, 66);

  const badgeText = '내 브랜드 AI 성적표';
  ctx.font = `700 22px ${FONT_STACK}`;
  const badgeW = ctx.measureText(badgeText).width + 44;
  roundRect(ctx, W - 80 - badgeW, 42, badgeW, 48, 24);
  ctx.fillStyle = 'rgba(165,180,252,0.16)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(165,180,252,0.55)';
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.fillStyle = '#e0e7ff';
  ctx.textAlign = 'center';
  ctx.fillText(badgeText, W - 80 - badgeW / 2, 67);

  // 브랜드명 + 카테고리
  ctx.textAlign = 'left';
  ctx.fillStyle = '#ffffff';
  const nameSize = fitFont(ctx, card.brandName, W - 160, 74, 800);
  ctx.font = `800 ${nameSize}px ${FONT_STACK}`;
  ctx.fillText(card.brandName, 80, 168);

  ctx.fillStyle = '#c7d2fe';
  ctx.font = `600 28px ${FONT_STACK}`;
  const catLine = `${card.categoryName}${card.categoryEn ? ` · ${card.categoryEn}` : ''}${card.group ? `  |  ${card.group}` : ''}`;
  ctx.fillText(ellipsize(ctx, catLine, W - 160), 80, 232);

  // 핵심 지표 카드 3장
  const cards = [
    { label: '종합 순위', value: `${card.rank ?? '—'}위`, sub: card.score !== null ? `점수 ${fmtScore(card.score)}` : '' },
    {
      label: 'AI 노출',
      value: `${card.mentionedModels}/${card.modelsTotal}곳`,
      sub: `언급률 ${fmtPct(card.myRate, 1)} (${fmtInt(card.myMentions)}/${fmtInt(card.myTrials)}건)`,
    },
    {
      label: card.benchmarkName ? (card.benchmarkKind === 'leader' ? '1위와의 차이' : '경쟁사와의 차이') : '1위 비교',
      value: card.benchmarkName ? signedPp(card.gap) : '—',
      sub: card.benchmarkLabel,
    },
  ];
  const cardY = 282;
  const cardH = 176;
  const cardW = 334;
  const gapX = 29;
  cards.forEach((c, i) => {
    const x = 80 + i * (cardW + gapX);
    roundRect(ctx, x, cardY, cardW, cardH, 22);
    ctx.fillStyle = 'rgba(255,255,255,0.075)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = '#a5b4fc';
    ctx.font = `700 22px ${FONT_STACK}`;
    ctx.fillText(c.label, x + 26, cardY + 40);

    ctx.fillStyle = '#ffffff';
    const vs = fitFont(ctx, c.value, cardW - 52, 60, 800);
    ctx.font = `800 ${vs}px ${FONT_STACK}`;
    ctx.fillText(c.value, x + 26, cardY + 96);

    ctx.fillStyle = '#cbd5e1';
    const subSize = fitFont(ctx, c.sub, cardW - 52, 21, 600);
    ctx.font = `600 ${subSize}px ${FONT_STACK}`;
    ctx.fillText(ellipsize(ctx, c.sub, cardW - 52), x + 26, cardY + 146);
  });

  // 가장 강한 AI / 가장 약한 AI
  const aiY = 480;
  const aiH = 76;
  const aiW = 504;
  const aiBoxes = [
    { label: '가장 강한 AI', icon: '▲', color: '#34d399', data: card.strongest },
    { label: '가장 약한 AI', icon: '▼', color: '#fbbf24', data: card.weakest },
  ];
  aiBoxes.forEach((b, i) => {
    const x = 80 + i * (aiW + 32);
    roundRect(ctx, x, aiY, aiW, aiH, 18);
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.14)';
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.textAlign = 'left';
    ctx.fillStyle = b.color;
    ctx.font = `700 22px ${FONT_STACK}`;
    ctx.fillText(`${b.icon} ${b.label}`, x + 24, aiY + 27);

    ctx.fillStyle = '#ffffff';
    const val = b.data ? `${b.data.short}  ${fmtPct(b.data.rate, 1)}` : '—';
    const fs = fitFont(ctx, val, aiW - 48, 30, 800);
    ctx.font = `800 ${fs}px ${FONT_STACK}`;
    ctx.fillText(ellipsize(ctx, val, aiW - 48), x + 24, aiY + 54);
  });

  // 푸터: 측정 주 · 출처 · GeoScope 워터마크 (한 줄 정렬, 하단 여백 확보)
  ctx.textAlign = 'left';
  ctx.fillStyle = '#cbd5e1';
  ctx.font = `600 22px ${FONT_STACK}`;
  ctx.fillText(`측정 주 ${card.week} · 방법론 v${card.methodologyVersion} · 출처: GenRank.com`, 80, 596);

  ctx.textAlign = 'right';
  ctx.fillStyle = 'rgba(224,231,255,0.88)';
  ctx.font = `800 26px ${FONT_STACK}`;
  ctx.fillText('GeoScope', W - 80, 596);

  return true;
}
