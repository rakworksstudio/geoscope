// GeoScope v21 — canvas renderer for the 「AI 답변 유통기한 스티커」 PNG (download/share).
// Draws the same facts as FreshnessStamp.jsx / stampSvg.js using the page's loaded fonts.
// No DOM at import time — only called from a browser click handler.

import { bucketSegments, verdictInk } from './stampSvg.js';

const SANS = "'Pretendard Variable', Pretendard, 'Noto Sans KR', 'Malgun Gothic', sans-serif";
const MONO = "'IBM Plex Mono', 'Pretendard Variable', Pretendard, 'Noto Sans KR', monospace";
const INK = '#141311';
const MUTED = '#625d52';
const PAPER = '#fbf7ec';
const RED = '#c83715';
const RULE = '#c8c2b2';
const W = 460;
const PAD = 30;
const INNER = W - PAD * 2;

const font = (size, weight = 500, family = SANS) => `${weight} ${size}px ${family}`;
const num = (n) => Number(n || 0).toLocaleString('ko-KR');
const pxOf = (f) => Number(/(\d+(?:\.\d+)?)px/.exec(f)?.[1] || 12);

function wrap(ctx, text, f, maxW) {
  ctx.font = f;
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  const hard = (word) => {
    let part = '';
    for (const ch of word) {
      if (part && ctx.measureText(part + ch).width > maxW) {
        lines.push(part);
        part = ch;
      } else part += ch;
    }
    cur = part;
  };
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(cand).width <= maxW) cur = cand;
    else {
      if (cur) lines.push(cur);
      if (ctx.measureText(w).width <= maxW) cur = w;
      else hard(w);
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

export function renderStampCanvas(stamp, { overall = null, origin = 'https://geoscope-21z.pages.dev', scale = 2.5 } = {}) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');
  const ops = [];
  let y = PAD + 6;

  const text = (str, x, top, f, color = INK, align = 'left') => ops.push({ k: 'text', str: String(str), x, y: top + pxOf(f) * 0.82, f, color, align });
  const block = (lines, x, f, color, lh, align = 'left') => {
    for (const ln of lines) {
      text(ln, x, y, f, color, align);
      y += lh;
    }
  };
  const line = (gapB = 10, gapA = 10, color = RULE, width = 1, dashed = true) => {
    y += gapB;
    ops.push({ k: 'line', y, color, width, dashed });
    y += gapA;
  };

  // header
  ops.push({ k: 'rect', x: PAD, y: y + 2, w: 14, h: 14, fill: RED });
  text('AI 답변 유통기한', PAD + 22, y, font(22, 800), INK);
  text('FRESHNESS STAMP', PAD + INNER, y + 6, font(9.5, 700, MONO), MUTED, 'right');
  y += 34;
  line(4, 14, INK, 2, false);

  const isUrl = stamp.kind === 'url';
  text(isUrl ? '검진한 URL' : 'AI에 물어본 질문', PAD, y, font(9, 600, MONO), MUTED);
  y += 15;
  const qF = font(isUrl ? 15 : 21, 800);
  block(wrap(ctx, isUrl ? stamp.title || stamp.domain : stamp.text, qF, INNER), PAD, qF, INK, isUrl ? 20 : 27);
  y += 2;
  text(isUrl ? stamp.url : `/${stamp.slug}/ · ${stamp.categoryName || ''}`, PAD, y, font(9, 500, MONO), MUTED);
  y += 20;
  line(4, 16, RULE, 1, true);

  // seal box
  const ink = verdictInk(stamp.verdict);
  const sealTop = y;
  const sealW = 236;
  const sealH = 112;
  const sealX = W - PAD - sealW;
  ops.push({ k: 'seal', x: sealX, y: sealTop, w: sealW, h: sealH, ink, rot: -6 });
  ops.push({ k: 'sealText', str: stamp.verdictLabel, x: sealX + sealW / 2, y: sealTop + 46, f: font(32, 900), ink, align: 'center' });
  ops.push({ k: 'sealText', str: stamp.makeDays != null ? `제조 D-${num(stamp.makeDays)}` : '제조일 미상', x: sealX + sealW / 2, y: sealTop + 76, f: font(16, 700, MONO), ink, align: 'center' });
  ops.push({
    k: 'sealText',
    str: isUrl ? (stamp.effectiveDate ? `기준일 ${stamp.effectiveDate}` : '날짜 미상') : `인용 반감기 D-${num(stamp.halfLifeDays)}`,
    x: sealX + sealW / 2,
    y: sealTop + 97,
    f: font(10, 500, MONO),
    ink,
    align: 'center',
  });

  // left facts beside the seal
  const leftW = sealX - PAD - 14;
  text(isUrl ? '실제 HTTP 검진' : 'AI가 꺼내 온 인용', PAD, sealTop + 2, font(9, 600, MONO), MUTED);
  if (isUrl) {
    text(`HTTP ${stamp.httpCode ?? '—'} · ${stamp.status === 'alive' ? '정상 응답' : stamp.status}`, PAD, sealTop + 20, font(18, 800), INK);
    block(wrap(ctx, `날짜 근거 ${stamp.dateBasis || '없음'}`, font(11, 500, MONO), leftW), PAD, font(11, 500, MONO), INK, 15);
    block(wrap(ctx, `기준일 ${stamp.effectiveDate || '날짜 미상'}`, font(11, 500, MONO), leftW), PAD, font(11, 500, MONO), INK, 15);
  } else {
    text(`${stamp.oldPct}%`, PAD, sealTop + 16, font(40, 900), INK);
    text('18개월+ 옛 글', PAD, sealTop + 66, font(13, 700), INK);
    text(`날짜 확인 ${stamp.dated}건 중 ${stamp.old}건`, PAD, sealTop + 88, font(11, 500, MONO), INK);
    text(`평균 ${num(stamp.avgAgeDays)}일 · 중앙 D-${num(stamp.halfLifeDays)}`, PAD, sealTop + 105, font(11, 500, MONO), INK);
  }
  // keep y past both columns
  const leftLines = isUrl ? 3 : 4;
  y = Math.max(y + 18, sealTop + sealH + 14, sealTop + 24 + leftLines * 16);

  // bucket bar
  const segs = bucketSegments(stamp);
  if (segs) {
    text(`인용 나이 분포 — ${stamp.measured}개 URL 실측`, PAD, y, font(9, 600, MONO), MUTED);
    y += 15;
    let x = PAD;
    for (const s of segs) {
      const w = Math.max(0, s.pct * INNER);
      if (w > 0) ops.push({ k: 'rect', x, y, w, h: 16, fill: s.color });
      x += w;
    }
    y += 24;
    let lx = PAD;
    for (const s of segs) {
      ops.push({ k: 'rect', x: lx, y: y + 1, w: 8, h: 8, fill: s.color });
      text(`${s.label} ${s.n}`, lx + 12, y - 2, font(10.5, 500, MONO), INK);
      lx += INNER / 4;
    }
    y += 22;
  }
  line(8, 14, RULE, 1, true);

  // oldest citation
  if (!isUrl && stamp.oldest) {
    text(`가장 오래된 인용${stamp.verdict === 'expired' ? ' · 좀비 인용' : ''}`, PAD, y, font(9, 600, MONO), MUTED);
    y += 15;
    text(`${num(stamp.oldest.ageDays)}일 전 (${stamp.oldest.effectiveDate}) · ${stamp.oldest.domain}`, PAD, y, font(15, 800), INK);
    y += 21;
    block(wrap(ctx, stamp.oldest.pageTitle || stamp.oldest.url, font(11, 500), INNER), PAD, font(11, 500), INK, 15);
    block(wrap(ctx, stamp.oldest.url, font(8.5, 500, MONO), INNER), PAD, font(8.5, 500, MONO), MUTED, 11);
    y += 10;
    line(4, 12, RULE, 1, true);
  }

  // overall facts
  if (!isUrl && overall?.oldestZombie) {
    text('이 서비스에서만 알 수 있는 사실', PAD, y, font(9, 600, MONO), MUTED);
    y += 15;
    block(
      wrap(ctx, `전체 인용 반감기 D-${num(overall.halfLifeDays)} · 최고령 좀비 인용 D-${num(overall.oldestZombie.ageDays)} (${overall.oldestZombie.effectiveDate} · ${(overall.oldestZombie.models || [])[0] || ''})`, font(12, 700), INNER),
      PAD,
      font(12, 700),
      INK,
      17,
    );
    y += 12;
  }

  // footer
  line(6, 10, INK, 2, false);
  block(wrap(ctx, `${stamp.sourceLine || '출처: GenRank.com'} · ${stamp.checkedLine || '실제 HTTP 검진'}`, font(9, 600, MONO), INNER), PAD, font(9, 600, MONO), INK, 13);
  block(wrap(ctx, `${origin}${isUrl ? '' : stamp.shareUrl || ''}`, font(9, 500, MONO), INNER), PAD, font(9, 500, MONO), MUTED, 12);
  y += 6;
  // decorative barcode
  const src = String(isUrl ? stamp.domain : stamp.slug || '');
  let bx = PAD;
  for (let i = 0; i < 60; i += 1) {
    const code = src.charCodeAt(i % Math.max(1, src.length)) || 0;
    if (code % 3) ops.push({ k: 'rect', x: bx, y, w: (code % 3) + 1, h: 14, fill: INK });
    bx += 5;
  }
  y += 24;

  const H = Math.ceil(y + PAD - 6);
  canvas.width = Math.round(W * scale);
  canvas.height = Math.round(H * scale);
  ctx.scale(scale, scale);

  // paper + dashed double border
  ctx.fillStyle = '#f2efe8';
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = PAPER;
  ctx.fillRect(10, 10, W - 20, H - 20);
  ctx.strokeStyle = INK;
  ctx.lineWidth = 1.6;
  ctx.strokeRect(10, 10, W - 20, H - 20);
  ctx.save();
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 1;
  ctx.strokeRect(17, 17, W - 34, H - 34);
  ctx.restore();

  ctx.textBaseline = 'alphabetic';
  for (const op of ops) {
    if (op.k === 'text') {
      ctx.font = op.f;
      ctx.fillStyle = op.color;
      ctx.textAlign = op.align;
      ctx.fillText(op.str, op.x, op.y);
    } else if (op.k === 'rect') {
      ctx.fillStyle = op.fill;
      ctx.fillRect(op.x, op.y, op.w, op.h);
    } else if (op.k === 'line') {
      ctx.save();
      ctx.strokeStyle = op.color;
      ctx.lineWidth = op.width;
      if (op.dashed) ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(PAD, op.y);
      ctx.lineTo(W - PAD, op.y);
      ctx.stroke();
      ctx.restore();
    } else if (op.k === 'seal') {
      ctx.save();
      ctx.translate(op.x + op.w / 2, op.y + op.h / 2);
      ctx.rotate((op.rot * Math.PI) / 180);
      ctx.strokeStyle = op.ink;
      ctx.lineWidth = 5;
      ctx.strokeRect(-op.w / 2, -op.h / 2, op.w, op.h);
      ctx.lineWidth = 1.2;
      ctx.strokeRect(-op.w / 2 + 7, -op.h / 2 + 7, op.w - 14, op.h - 14);
      ctx.restore();
    } else if (op.k === 'sealText') {
      ctx.save();
      ctx.translate(sealX + sealW / 2, sealTop + sealH / 2);
      ctx.rotate((-6 * Math.PI) / 180);
      ctx.font = op.f;
      ctx.fillStyle = op.color;
      ctx.textAlign = 'center';
      ctx.fillText(op.str, 0, op.y - (sealTop + sealH / 2) + pxOf(op.f) * 0.34);
      ctx.restore();
    }
  }
  return { canvas, width: canvas.width, height: canvas.height };
}

export async function downloadStampPng(stamp, { overall = null, origin, filename } = {}) {
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    try {
      await document.fonts.ready;
    } catch {
      /* draw with fallbacks */
    }
  }
  const { canvas } = renderStampCanvas(stamp, { overall, origin, scale: 2.5 });
  const blob = await new Promise((resolve) => (canvas.toBlob ? canvas.toBlob((b) => resolve(b), 'image/png') : resolve(null)));
  const name = filename || `geoscope-freshness-stamp-${(stamp?.slug || stamp?.domain || 'ai').replace(/[^a-z0-9-]/gi, '-')}.png`;
  if (blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return { canvas, blob, filename: name };
}
