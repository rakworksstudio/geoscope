// GeoScope v17 — client-side canvas renderer for the 「인용 유통기한 영수증」 share card (PNG).
//
// Draws the same record that ReceiptCard.jsx shows in the DOM — thermal paper, dashed rules,
// zigzag cut edges, mono typography, Korean text via Pretendard (already loaded by the page).
// No DOM at import time: only called from a browser click handler.

import { WINNER_KO } from './receipt.js';

const SANS = "'Pretendard Variable', Pretendard, 'Noto Sans KR', 'Malgun Gothic', sans-serif";
const MONO = "'IBM Plex Mono', 'Pretendard Variable', Pretendard, 'Noto Sans KR', monospace";
const INK = '#171614';
const MUTED = '#615c52';
const PAPER = '#fbfaf5';
const RED = '#c83715';
const RULE = '#b9b3a4';
const ZIG = 10;
const LOGICAL_W = 440;
const PAD = 26;
const INNER = LOGICAL_W - PAD * 2;

function fontOf(size, weight = 500, family = SANS) {
  return `${weight} ${size}px ${family}`;
}

function wrapText(ctx, text, font, maxW) {
  ctx.font = font;
  const words = String(text ?? '').split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  const addLongWord = (word) => {
    let part = '';
    for (const ch of word) {
      if (part && ctx.measureText(part + ch).width > maxW) {
        lines.push(part);
        part = ch;
      } else {
        part += ch;
      }
    }
    cur = part;
  };
  for (const w of words) {
    const cand = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(cand).width <= maxW) {
      cur = cand;
    } else {
      if (cur) lines.push(cur);
      if (ctx.measureText(w).width <= maxW) cur = w;
      else addLongWord(w);
    }
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

/**
 * Render the receipt to a canvas.
 * @param {object} r  buildReceipt() result
 * @param {{scale?: number}} [opts]
 * @returns {{canvas: HTMLCanvasElement, width: number, height: number}}
 */
export function renderReceiptCanvas(r, opts = {}) {
  const scale = Math.max(1, Math.min(4, opts.scale || 2.5));
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('canvas unavailable');

  // ---------- pass 1: measure & collect draw ops (in logical units) ----------
  const ops = [];
  let y = ZIG + 16;
  ctx.textBaseline = 'alphabetic';

  const text = (str, x, top, font, color = INK, align = 'left') => {
    ops.push({ k: 'text', str: String(str), x, y: top + fontPx(font) * 0.82, font, color, align });
  };
  const blockLines = (lines, x, font, color, lh) => {
    for (const line of lines) {
      text(line, x, y, font, color, 'left');
      y += lh;
    }
  };
  const center = (str, font, color, gap = 0) => {
    text(str, LOGICAL_W / 2, y, font, color, 'center');
    y += fontPx(font) * 1.32 + gap;
  };
  const dashed = (gap = 9) => {
    y += gap;
    ops.push({ k: 'dash', y });
    y += gap;
  };
  const solid = (width = 1.5, color = INK, gap = 8) => {
    y += gap;
    ops.push({ k: 'line', y, width, color });
    y += gap;
  };
  const labeled = (label, value, { valueFont = fontOf(10, 500, MONO), valueColor = INK, gap = 3, wrap = true, lh = 14 } = {}) => {
    text(label, PAD, y, fontOf(8.5, 600, MONO), MUTED, 'left');
    const lines = wrap ? wrapText(ctx, value, valueFont, INNER - 86) : [String(value)];
    blockLines(lines, PAD + 82, valueFont, valueColor, lh);
    y += gap;
  };

  // header
  center('인용 유통기한', fontOf(24, 800, SANS), INK, 1);
  center('CITATION EXPIRY RECEIPT', fontOf(9.5, 600, MONO), MUTED, 2);
  solid(2, INK, 6);
  center('geoscope-21z.pages.dev', fontOf(8.5, 500, MONO), MUTED, 2);
  dashed(8);

  // meta
  labeled('영수증 번호', r.receiptNo, { valueFont: fontOf(11, 600, MONO) });
  labeled('발행 시각', r.issuedAtKst || '—', { valueFont: fontOf(10, 500, MONO) });
  labeled('측정 주', `${r.weekStart || '—'} · GenRank.com API v2`, { valueFont: fontOf(10, 500, MONO) });
  labeled('질문', `“${r.question}”`, { valueFont: fontOf(12.5, 700, SANS), lh: 17 });
  if (r.questionUrl) labeled('원문', r.questionUrl, { valueFont: fontOf(8.5, 500, MONO), valueColor: MUTED, lh: 12 });
  dashed(9);

  // side sections
  const side = (title, s) => {
    text(title, PAD, y, fontOf(8.5, 600, MONO), MUTED, 'left');
    y += 13;
    text(s.host || '—', PAD, y, fontOf(15, 800, SANS), INK, 'left');
    y += 20;
    blockLines(wrapText(ctx, s.url || '—', fontOf(8.5, 500, MONO), INNER), PAD, fontOf(8.5, 500, MONO), MUTED, 12);
    y += 3;
    const statusColor = s.status === 'alive' ? INK : RED;
    blockLines(wrapText(ctx, `${s.http} · ${s.freshnessKo} · ${s.age}`, fontOf(11.5, 700, SANS), INNER), PAD, fontOf(11.5, 700, SANS), statusColor, 16);
    y += 4;
    labeled('날짜 근거', `${s.dateBasis || '없음'}${s.basisChip ? ` · ${s.basisChip}` : ''}`, { valueFont: fontOf(9.5, 500, MONO), lh: 13 });
    labeled('구조화', `JSON-LD ${s.jsonLd}`, { valueFont: fontOf(9.5, 500, MONO), lh: 13 });
    labeled('llms.txt', s.llms, { valueFont: fontOf(9.5, 500, MONO), lh: 13 });
    labeled('측정', `${s.measuredKst || '—'}${s.cacheKo ? ` · ${s.cacheKo}` : ''}`, { valueFont: fontOf(9.5, 500, MONO), lh: 13 });
  };
  side('내 페이지', r.mine);
  dashed(9);
  side('경쟁 인용', r.comp);
  dashed(9);

  // signal table — 4 columns: label 86 · mine 112 · comp 100 · winner right-aligned
  const COL_LABEL = PAD;
  const COL_MINE = PAD + 92;
  const COL_COMP = PAD + 212;
  const COL_WIN_RIGHT = PAD + INNER;
  text('신호', COL_LABEL, y, fontOf(8.5, 600, MONO), MUTED);
  text('내 페이지', COL_MINE, y, fontOf(8.5, 600, MONO), MUTED);
  text('경쟁사', COL_COMP, y, fontOf(8.5, 600, MONO), MUTED);
  text('우세', COL_WIN_RIGHT, y, fontOf(8.5, 600, MONO), MUTED, 'right');
  y += 14;
  ops.push({ k: 'line', y, width: 0.75, color: RULE, dashed: true });
  y += 7;
  for (const sig of r.signals) {
    const fMine = fontOf(9.5, 500, MONO);
    const fLabel = fontOf(10.5, 700, SANS);
    const labelLines = wrapText(ctx, sig.label, fLabel, 86);
    const mineLines = wrapText(ctx, sig.mine, fMine, 112);
    const compLines = wrapText(ctx, sig.comp, fMine, 100);
    const rowTop = y;
    let yl = rowTop;
    for (const line of labelLines) { text(line, COL_LABEL, yl, fLabel, INK); yl += 13.5; }
    let ym = rowTop;
    for (const line of mineLines) { text(line, COL_MINE, ym, fMine, INK); ym += 12.5; }
    let yc = rowTop;
    for (const line of compLines) { text(line, COL_COMP, yc, fMine, INK); yc += 12.5; }
    const rowsH = Math.max(labelLines.length * 13.5, mineLines.length * 12.5, compLines.length * 12.5);
    const winColor = sig.winner === 'me' ? INK : sig.winner === 'comp' ? RED : MUTED;
    text(WINNER_KO[sig.winner] || sig.winner, COL_WIN_RIGHT, rowTop, fontOf(9.5, 700, SANS), winColor, 'right');
    y = rowTop + rowsH + 6;
  }
  dashed(9);

  // verdict
  text('판정', PAD, y, fontOf(8.5, 600, MONO), MUTED);
  text(r.verdict.score, PAD, y + 12, fontOf(19, 800, SANS), INK);
  if (r.verdict.pending) text(`판정 보류 ${r.verdict.pending}`, PAD + INNER, y + 16, fontOf(9.5, 600, MONO), MUTED, 'right');
  y += 40;
  blockLines(wrapText(ctx, r.verdict.line, fontOf(11, 500, SANS), INNER), PAD, fontOf(11, 500, SANS), INK, 16);
  y += 6;

  // GenRank competitive gap box
  if (r.gap) {
    const g = r.gap;
    const head = `이 질문 빈자리 ${g.gap}자리${g.gapPctText ? ` (${g.gapPctText})` : ''}${g.difficultyLabel ? ` · ${g.difficultyLabel}` : ''}`;
    const parts = [];
    if (g.dead != null) parts.push(`죽은 링크 ${g.dead}`);
    if (g.err5xx != null) parts.push(`HTTP 5xx ${g.err5xx}`);
    if (g.old != null) parts.push(`18개월+ 옛 글 ${g.old}`);
    if (g.domains != null) parts.push(`경쟁 도메인 ${g.domains}개`);
    if (g.aiCount != null) parts.push(`AI ${g.aiCount}곳`);
    const boxTop = y;
    const headLines = wrapText(ctx, head, fontOf(11.5, 700, SANS), INNER - 14);
    const partLines = wrapText(ctx, parts.join(' · '), fontOf(9, 500, MONO), INNER - 14);
    y += 8;
    text('경쟁 빈자리', PAD + 10, y, fontOf(8.5, 600, MONO), RED);
    y += 13;
    blockLines(headLines, PAD + 10, fontOf(11.5, 700, SANS), INK, 15);
    blockLines(partLines, PAD + 10, fontOf(9, 500, MONO), MUTED, 12.5);
    y += 8;
    ops.push({ k: 'box', top: boxTop, bottom: y });
    y += 4;
  }
  dashed(9);

  // footer
  blockLines(wrapText(ctx, `${r.source} 실측 응답으로만 뽑았습니다. 다시 뽑으면 그 시점의 HTTP 응답으로 갱신됩니다.`, fontOf(8, 500, MONO), INNER), PAD, fontOf(8, 500, MONO), MUTED, 11);
  y += 8;
  // barcode (decorative hash of the receipt number — labelled as such)
  const barcodeTop = y;
  const nBits = r.barcode.length;
  const unit = INNER / (nBits * 2);
  ops.push({ k: 'barcode', top: barcodeTop, bits: r.barcode, unit });
  y += 38;
  center(`${r.receiptNo} · GenRank 질문 주소 해시`, fontOf(8, 600, MONO), MUTED, 0);
  y += 4;
  dashed(6);
  y += ZIG + 12;
  const H = Math.ceil(y);

  // ---------- pass 2: real pixels ----------
  const Wpx = Math.round(LOGICAL_W * scale);
  const Hpx = Math.round(H * scale);
  canvas.width = Wpx;
  canvas.height = Hpx;
  ctx.scale(scale, scale);

  // paper with zigzag top & bottom cut
  const step = 8;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  for (let x = 0; x < LOGICAL_W; x += step) ctx.lineTo(x + step / 2, ZIG);
  ctx.lineTo(LOGICAL_W, 0);
  ctx.lineTo(LOGICAL_W, H);
  for (let x = LOGICAL_W; x > 0; x -= step) ctx.lineTo(x - step / 2, H - ZIG);
  ctx.lineTo(0, H);
  ctx.closePath();
  ctx.fillStyle = PAPER;
  ctx.fill();

  ctx.textBaseline = 'alphabetic';
  for (const op of ops) {
    if (op.k === 'text') {
      ctx.font = op.font;
      ctx.fillStyle = op.color;
      ctx.textAlign = op.align;
      ctx.fillText(op.str, op.x, op.y);
    } else if (op.k === 'dash') {
      ctx.save();
      ctx.strokeStyle = RULE;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 3]);
      ctx.beginPath();
      ctx.moveTo(PAD, op.y);
      ctx.lineTo(LOGICAL_W - PAD, op.y);
      ctx.stroke();
      ctx.restore();
    } else if (op.k === 'line') {
      ctx.save();
      ctx.strokeStyle = op.color;
      ctx.lineWidth = op.width;
      if (op.dashed) ctx.setLineDash([2, 2.5]);
      ctx.beginPath();
      ctx.moveTo(PAD, op.y);
      ctx.lineTo(LOGICAL_W - PAD, op.y);
      ctx.stroke();
      ctx.restore();
    } else if (op.k === 'box') {
      ctx.save();
      ctx.fillStyle = 'rgba(200,55,21,0.07)';
      ctx.fillRect(PAD, op.top, INNER, op.bottom - op.top);
      ctx.fillStyle = RED;
      ctx.fillRect(PAD, op.top, 2.5, op.bottom - op.top);
      ctx.restore();
    } else if (op.k === 'barcode') {
      ctx.fillStyle = INK;
      for (let i = 0; i < op.bits.length; i += 1) {
        if (op.bits[i]) ctx.fillRect(PAD + i * op.unit * 2, op.top, op.unit * 1.15, 34);
      }
    }
  }
  return { canvas, width: Wpx, height: Hpx };
}

function fontPx(font) {
  const m = /(\d+(?:\.\d+)?)px/.exec(font);
  return m ? Number(m[1]) : 12;
}

/** Draw and trigger a browser download of the receipt PNG. Resolves to { canvas, blob, filename }. */
export async function downloadReceiptPng(receipt, filename) {
  if (typeof document !== 'undefined' && document.fonts && document.fonts.ready) {
    try { await document.fonts.ready; } catch { /* draw with fallbacks */ }
  }
  const { canvas } = renderReceiptCanvas(receipt, { scale: 2.5 });
  const blob = await new Promise((resolve) => {
    if (canvas.toBlob) canvas.toBlob((b) => resolve(b), 'image/png');
    else resolve(null);
  });
  const name = filename || `geoscope-receipt-${receipt.questionSlug || 'citation'}.png`;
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
