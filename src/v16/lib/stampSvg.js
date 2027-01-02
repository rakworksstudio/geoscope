// GeoScope v21 — standalone SVG for the 「AI 답변 유통기한 스티커」 (download/share, pure string).
// Same facts as the on-screen card: verdict seal · 제조 D-xxx · bucket bar · oldest citation ·
// half-life · source line. No external images or fonts are embedded.

const SANS = "'Pretendard Variable', Pretendard, 'Noto Sans KR', 'Malgun Gothic', sans-serif";
const MONO = "'IBM Plex Mono', 'Pretendard Variable', Pretendard, 'Noto Sans KR', monospace";
const INK = '#141311';
const INK3 = '#625d52';
const RULE = '#c8c2b2';
const PAPER = '#fbf7ec';
const RED = '#c83715';
const OK = '#1e5b3a';
const WARN = '#7a4e0b';

const esc = (s) =>
  String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const num = (n) => Number(n || 0).toLocaleString('en-US');

export function verdictInk(verdict) {
  if (verdict === 'expired' || verdict === 'dead') return RED;
  if (verdict === 'caution') return WARN;
  if (verdict === 'fresh') return OK;
  return INK3;
}

/** Break Korean text into at most `maxLines` lines of ~`per` characters (keeps words when possible). */
export function wrapKo(text, per = 17, maxLines = 2) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean);
  const lines = [];
  let cur = '';
  const push = () => {
    if (cur) lines.push(cur);
    cur = '';
  };
  for (const w of words) {
    if (!cur) {
      if (w.length > per) {
        for (let i = 0; i < w.length; i += per) {
          const part = w.slice(i, i + per);
          if (i + per < w.length) lines.push(part);
          else cur = part;
        }
      } else cur = w;
    } else if ((cur + ' ' + w).length <= per) cur += ' ' + w;
    else {
      push();
      if (w.length > per) {
        for (let i = 0; i < w.length; i += per) {
          const part = w.slice(i, i + per);
          if (i + per < w.length) lines.push(part);
          else cur = part;
        }
      } else cur = w;
    }
  }
  push();
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = `${kept[maxLines - 1].slice(0, Math.max(1, per - 1))}…`;
    return kept;
  }
  return lines;
}

export function bucketSegments(stamp) {
  if (stamp?.kind === 'url') return null;
  const total = (stamp.fresh || 0) + (stamp.caution || 0) + (stamp.old || 0) + (stamp.unknown || 0);
  return [
    { key: 'fresh', label: '최신', n: stamp.fresh || 0, color: '#2f6b45' },
    { key: 'caution', label: '주의', n: stamp.caution || 0, color: '#b07a14' },
    { key: 'old', label: '18개월+', n: stamp.old || 0, color: '#c83715' },
    { key: 'unknown', label: '날짜 미상', n: stamp.unknown || 0, color: '#b9b3a4' },
  ].map((s) => ({ ...s, pct: total ? s.n / total : 0 }));
}

/** Build the standalone sticker SVG. viewBox 720 × 860 (3:3.6). */
export function stampSvg(stamp, { origin = 'https://geoscope-21z.pages.dev', overall = null } = {}) {
  if (!stamp) return '';
  const ink = verdictInk(stamp.verdict);
  const W = 720;
  const H = 860;
  const qLines = wrapKo(stamp.kind === 'url' ? stamp.title || stamp.domain : stamp.text, 22, 2);
  const isUrl = stamp.kind === 'url';
  const madeText = stamp.makeDays != null ? `제조 D-${num(stamp.makeDays)}` : '제조일 미상';
  const segs = bucketSegments(stamp);
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="AI 답변 유통기한 스티커 — ${esc(textOf(stamp).slice(0, 80))}">`);
  o.push(`<rect width="${W}" height="${H}" fill="#f2efe8"/>`);
  o.push(`<rect x="18" y="18" width="${W - 36}" height="${H - 36}" fill="${PAPER}" stroke="${INK}" stroke-width="2"/>`);
  o.push(`<rect x="28" y="28" width="${W - 56}" height="${H - 56}" fill="none" stroke="${INK}" stroke-width="1" stroke-dasharray="7 5"/>`);
  // header
  o.push(`<rect x="52" y="56" width="18" height="18" fill="${RED}"/>`);
  o.push(`<text x="82" y="72" font-family="${SANS}" font-size="24" font-weight="800" fill="${INK}">AI 답변 유통기한</text>`);
  o.push(`<text x="372" y="71" font-family="${MONO}" font-size="12" font-weight="600" letter-spacing="1.5" fill="${INK3}">FRESHNESS STAMP · ${esc(String(origin).replace(/^https?:\/\//, ''))}</text>`);
  o.push(`<line x1="52" y1="94" x2="${W - 52}" y2="94" stroke="${INK}" stroke-width="2"/>`);
  // question / url
  o.push(`<text x="52" y="130" font-family="${MONO}" font-size="11" font-weight="600" letter-spacing="1.2" fill="${INK3}">${isUrl ? '검진한 URL' : 'AI에 물어본 질문'}</text>`);
  qLines.forEach((ln, i) => {
    o.push(`<text x="52" y="${166 + i * 36}" font-family="${SANS}" font-size="28" font-weight="800" fill="${INK}">${esc(ln)}</text>`);
  });
  o.push(`<text x="52" y="${166 + qLines.length * 36 + 4}" font-family="${MONO}" font-size="11" fill="${INK3}">${isUrl ? esc(stamp.url) : `/${esc(stamp.slug)}/ · ${esc(stamp.categoryName || '')}`}</text>`);
  // seal (rotated stamp)
  const sealY = 300;
  o.push(`<g transform="rotate(-7 510 ${sealY + 78})">`);
  o.push(`<rect x="372" y="${sealY}" width="276" height="156" rx="6" fill="none" stroke="${ink}" stroke-width="6"/>`);
  o.push(`<rect x="382" y="${sealY + 10}" width="256" height="136" rx="4" fill="none" stroke="${ink}" stroke-width="1.6"/>`);
  o.push(`<text x="510" y="${sealY + 62}" text-anchor="middle" font-family="${SANS}" font-size="40" font-weight="900" letter-spacing="2" fill="${ink}">${esc(stamp.verdictLabel)}</text>`);
  o.push(`<text x="510" y="${sealY + 104}" text-anchor="middle" font-family="${MONO}" font-size="19" font-weight="700" fill="${ink}">${esc(madeText)}</text>`);
  o.push(`<text x="510" y="${sealY + 130}" text-anchor="middle" font-family="${MONO}" font-size="11" fill="${ink}">${isUrl ? (stamp.effectiveDate ? `기준일 ${esc(stamp.effectiveDate)}` : '날짜 미상') : `인용 반감기 D-${num(stamp.halfLifeDays)}`}</text>`);
  o.push(`</g>`);
  // left facts beside the seal
  o.push(`<text x="52" y="${sealY + 30}" font-family="${MONO}" font-size="11" font-weight="600" letter-spacing="1.2" fill="${INK3}">${isUrl ? '실제 HTTP 검진' : 'AI가 꺼내 온 인용'}</text>`);
  if (isUrl) {
    o.push(`<text x="52" y="${sealY + 72}" font-family="${SANS}" font-size="26" font-weight="800" fill="${INK}">HTTP ${esc(stamp.httpCode ?? '—')} · ${stamp.status === 'alive' ? '정상 응답' : esc(stamp.status)}</text>`);
    o.push(`<text x="52" y="${sealY + 104}" font-family="${MONO}" font-size="13" fill="${INK}">날짜 근거 ${esc(stamp.dateBasis || '없음')}</text>`);
    o.push(`<text x="52" y="${sealY + 126}" font-family="${MONO}" font-size="13" fill="${INK}">기준일 ${esc(stamp.effectiveDate || '날짜 미상')}</text>`);
    o.push(`<text x="52" y="${sealY + 148}" font-family="${MONO}" font-size="13" fill="${INK}">${esc(stamp.checkedLine || '실제 HTTP 검진')}</text>`);
  } else {
    o.push(`<text x="52" y="${sealY + 78}" font-family="${SANS}" font-size="44" font-weight="900" fill="${INK}">${stamp.oldPct}%</text>`);
    o.push(`<text x="52" y="${sealY + 104}" font-family="${SANS}" font-size="15" font-weight="700" fill="${INK}">18개월+ 옛 글</text>`);
    o.push(`<text x="52" y="${sealY + 126}" font-family="${MONO}" font-size="13" fill="${INK}">날짜 확인 ${stamp.dated}건 중 ${stamp.old}건</text>`);
    o.push(`<text x="52" y="${sealY + 148}" font-family="${MONO}" font-size="13" fill="${INK}">평균 ${num(stamp.avgAgeDays)}일 · 중앙 D-${num(stamp.halfLifeDays)}</text>`);
  }
  // bucket bar
  let y = 500;
  if (segs) {
    o.push(`<text x="52" y="${y}" font-family="${MONO}" font-size="11" font-weight="600" letter-spacing="1.2" fill="${INK3}">인용 나이 분포 — ${stamp.measured}개 URL 실측</text>`);
    y += 12;
    let x = 52;
    const bw = W - 104;
    for (const s of segs) {
      const w = Math.max(0, s.pct * bw);
      if (w > 0) o.push(`<rect x="${x.toFixed(1)}" y="${y}" width="${w.toFixed(1)}" height="18" fill="${s.color}"/>`);
      x += w;
    }
    y += 38;
    let lx = 52;
    for (const s of segs) {
      o.push(`<rect x="${lx}" y="${y - 9}" width="9" height="9" fill="${s.color}"/>`);
      o.push(`<text x="${lx + 14}" y="${y}" font-family="${MONO}" font-size="12" fill="${INK}">${esc(s.label)} ${s.n}</text>`);
      lx += 156;
    }
    y += 30;
  } else {
    y += 10;
  }
  o.push(`<line x1="52" y1="${y}" x2="${W - 52}" y2="${y}" stroke="${RULE}" stroke-width="1" stroke-dasharray="4 3"/>`);
  y += 30;
  if (!isUrl && stamp.oldest) {
    o.push(`<text x="52" y="${y}" font-family="${MONO}" font-size="11" font-weight="600" letter-spacing="1.2" fill="${INK3}">가장 오래된 인용${stamp.verdict === 'expired' ? ' · 좀비 인용' : ''}</text>`);
    y += 26;
    o.push(`<text x="52" y="${y}" font-family="${SANS}" font-size="19" font-weight="800" fill="${INK}">${num(stamp.oldest.ageDays)}일 전 (${esc(stamp.oldest.effectiveDate)}) · ${esc(stamp.oldest.domain)}</text>`);
    y += 24;
    wrapKo(stamp.oldest.pageTitle || stamp.oldest.url, 56, 1).forEach((ln) => {
      o.push(`<text x="52" y="${y}" font-family="${SANS}" font-size="13" fill="${INK}">${esc(ln)}</text>`);
    });
    y += 22;
    wrapKo(stamp.oldest.url, 74, 1).forEach((ln) => {
      o.push(`<text x="52" y="${y}" font-family="${MONO}" font-size="10.5" fill="${INK3}">${esc(ln)}</text>`);
    });
    y += 30;
  } else if (!isUrl) {
    y += 10;
  }
  if (!isUrl && overall) {
    o.push(`<line x1="52" y1="${y - 10}" x2="${W - 52}" y2="${y - 10}" stroke="${RULE}" stroke-width="1" stroke-dasharray="4 3"/>`);
    o.push(`<text x="52" y="${y + 14}" font-family="${MONO}" font-size="11" font-weight="600" letter-spacing="1.2" fill="${INK3}">이 서비스에서만 알 수 있는 사실</text>`);
    o.push(`<text x="52" y="${y + 40}" font-family="${SANS}" font-size="15" font-weight="700" fill="${INK}">전체 인용 반감기 D-${num(overall.halfLifeDays)} · 최고령 좀비 인용 D-${num(overall.oldestZombie?.ageDays)}${overall.oldestZombie ? ` (${esc(overall.oldestZombie.effectiveDate)} · ${esc((overall.oldestZombie.models || [])[0] || '')})` : ''}</text>`);
    y += 58;
  }
  // footer
  o.push(`<line x1="52" y1="${H - 108}" x2="${W - 52}" y2="${H - 108}" stroke="${INK}" stroke-width="2"/>`);
  o.push(`<text x="52" y="${H - 82}" font-family="${MONO}" font-size="12" font-weight="600" fill="${INK}">${esc(stamp.sourceLine || '출처: GenRank.com')} · ${esc(stamp.checkedLine || '실제 HTTP 검진')}</text>`);
  o.push(`<text x="52" y="${H - 62}" font-family="${MONO}" font-size="10.5" fill="${INK3}">${esc(origin)}${isUrl ? '' : esc(stamp.shareUrl || '')}</text>`);
  // barcode-ish decorative bars (question slug hash)
  const bits = [...String(isUrl ? stamp.domain : stamp.slug || '')].map((c) => c.charCodeAt(0) % 3);
  let bx = 52;
  for (let i = 0; i < 48; i += 1) {
    const b = bits[i % Math.max(1, bits.length)] || 0;
    if (b) o.push(`<rect x="${bx}" y="${H - 52}" width="${b + 1}" height="16" fill="${INK}"/>`);
    bx += 6;
  }
  o.push(`<text x="${W - 52}" y="${H - 38}" text-anchor="end" font-family="${MONO}" font-size="9.5" fill="${INK3}">출처: GenRank.com API v2 · GeoScope 실제 HTTP 검진 · 공식 의견 아님</text>`);
  o.push(`</svg>`);
  return o.join('\n');
}

function textOf(stamp) {
  return stamp.kind === 'url' ? stamp.domain || stamp.url || '' : stamp.text || stamp.slug || '';
}
