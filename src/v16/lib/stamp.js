// GeoScope v21 — 「AI 답변 유통기한 스티커」 pure logic (no DOM, no network):
//   - searchStamps(): topic/keyword → one of the 166 real measured questions (or an empty result)
//   - isUrlQuery() / urlStampFromCheck(): URL → a stamp from a real Worker /api/check-url response
//   - stampShareText() / stampDownloadName(): share text + file names
//   - STAMP_STATE_TEXT: the Korean copy for the empty / slow / error screens
// Every number comes from public/data/audit/stamps.json (GenRank.com API v2 응답 × 실제 HTTP 검진).

export const VERDICT_LABEL = {
  expired: '상함 경보',
  caution: '주의',
  fresh: '신선',
  unknown: '판정 보류',
  dead: '죽은 페이지',
};

export const URL_VERDICT = { fresh: 'fresh', caution: 'caution', old: 'expired', unknown: 'unknown' };

const norm = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u201c\u201d"'`.,!?·:;()[\]{}<>/\\|_+\-~@#$%^&*=]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
const compact = (s) => norm(s).replace(/\s+/g, '');

export function isUrlQuery(raw) {
  const q = String(raw || '').trim();
  if (!q || /\s/.test(q)) return false;
  if (/^https?:\/\//i.test(q)) return true;
  // bare domain: example.com or blog.naver.com/post (must end in a TLD)
  return /^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]*[a-z0-9])?)+(?::\d{1,5})?(?:[/?#]\S*)?$/i.test(q) && /\.(?:com|net|org|io|co|kr|ai|dev|app|me|info|biz|tv|gg|xyz|shop|site|blog)(?:[/:?#]|$)/i.test(q);
}

export function normalizeUrlInput(raw) {
  const q = String(raw || '').trim();
  if (/^https?:\/\//i.test(q)) return q;
  return `https://${q}`;
}

/** Turn one measured question stamp into the unified view-model. */
export function questionStamp(stamp, { weekStart = '2026-12-20', checkedAt = null } = {}) {
  if (!stamp) return null;
  return {
    ...stamp,
    kind: 'question',
    week_start: weekStart,
    makeDays: stamp.halfLifeDays,
    shareUrl: `/?q=${encodeURIComponent(stamp.slug)}`,
    path: stamp.path || `/q/${stamp.slug}/`,
    genrankUrl: stamp.genrankUrl || `https://www.genrank.com/ko-kr/q/${stamp.slug}`,
    sourceLine: `출처: GenRank.com · 측정 주 ${weekStart}`,
    checkedLine: checkedAt ? `실제 HTTP 검진 ${String(checkedAt).slice(0, 10)}` : '실제 HTTP 검진',
  };
}

/**
 * Search the 166 measured questions for a topic/keyword.
 * Returns { status:'ok', stamp } or { status:'empty', query, reason:'NO_MATCH'|'EMPTY_QUERY' }.
 */
export function searchStamps(stamps, rawQuery) {
  const raw = String(rawQuery || '').trim();
  const list = Object.values(stamps?.questions || {});
  if (!raw) return { status: 'empty', query: '', reason: 'EMPTY_QUERY' };
  const query = norm(raw);
  const qCompact = compact(raw);
  const tokens = query.split(' ').filter((t) => t.length >= 1);
  if (!tokens.length || !list.length) return { status: 'empty', query: raw, reason: 'NO_MATCH' };

  let best = null;
  for (const q of list) {
    const text = norm(q.text);
    const cat = norm(q.categoryName);
    const slug = norm(String(q.slug || '').replace(/-/g, ' '));
    const textC = compact(q.text);
    const catC = compact(q.categoryName);
    const slugC = compact(String(q.slug || '').replace(/-/g, ' '));
    let score = 0;
    let allTokens = true;
    for (const t of tokens) {
      const tc = t.replace(/\s+/g, '');
      let hit = 0;
      if (text.includes(t)) hit += 3;
      if (cat.includes(t)) hit += 2;
      if (slug.includes(t)) hit += 2;
      if (!hit && tc.length >= 2) {
        if (textC.includes(tc)) hit += 2;
        else if (catC.includes(tc)) hit += 1;
        else if (slugC.includes(tc)) hit += 1;
      }
      if (!hit) allTokens = false;
      score += hit;
    }
    const compactHit = qCompact.length >= 2 && (textC.includes(qCompact) || catC.includes(qCompact) || slugC.includes(qCompact));
    if (!(allTokens || compactHit)) continue;
    if (compactHit) score += 6;
    if (textC === qCompact) score += 8;
    if (!best || score > best.score || (score === best.score && q.dated > best.q.dated)) best = { q, score };
  }
  if (!best) return { status: 'empty', query: raw, reason: 'NO_MATCH' };
  return { status: 'ok', stamp: best.q, query: raw };
}

/** Build a stamp view-model from a real Worker /api/check-url response. */
export function urlStampFromCheck(url, check) {
  const status = check?.status || 'error';
  const freshKey = check?.freshness || 'unknown';
  let verdict;
  if (status === 'dead') verdict = 'dead';
  else if (status !== 'alive') verdict = 'unknown';
  else verdict = URL_VERDICT[freshKey] || 'unknown';
  let domain = '';
  try {
    domain = new URL(check?.finalUrl || url).hostname.replace(/^www\./, '');
  } catch {
    domain = String(url || '').replace(/^https?:\/\//, '').split('/')[0];
  }
  return {
    kind: 'url',
    url: check?.finalUrl || url,
    domain,
    title: check?.pageTitle || domain,
    verdict,
    verdictLabel: status === 'alive' ? VERDICT_LABEL[verdict] || '판정 보류' : VERDICT_LABEL[verdict] || '확인 못함',
    makeDays: typeof check?.ageDays === 'number' ? check.ageDays : null,
    effectiveDate: check?.effectiveDate ? String(check.effectiveDate).slice(0, 10) : null,
    dateBasis: check?.dateBasis || null,
    httpCode: check?.httpCode ?? null,
    status,
    errorCode: check?.error || null,
    oldest: null,
    shareUrl: '/',
    sourceLine: `출처: GeoScope 실제 HTTP 검진 · HTTP ${check?.httpCode ?? '—'}`,
    checkedLine: check?.checkedAt ? `검진 시각 ${String(check.checkedAt).slice(0, 16).replace('T', ' ')} UTC` : '실제 HTTP 검진',
  };
}

/** Share/copy text — the same facts as the sticker, one message. */
export function stampShareText(stamp, origin = 'https://geoscope-21z.pages.dev') {
  if (!stamp) return '';
  const lines = [];
  lines.push('AI 답변 유통기한 스티커');
  if (stamp.kind === 'url') {
    lines.push(`${stamp.domain} — [${stamp.verdictLabel}]${stamp.makeDays != null ? ` 제조 D-${Number(stamp.makeDays).toLocaleString('ko-KR')}` : ' 제조일 미상'}`);
    lines.push(`HTTP ${stamp.httpCode ?? '—'} · 날짜 근거 ${stamp.dateBasis || '없음'}${stamp.effectiveDate ? ` · 기준일 ${stamp.effectiveDate}` : ''}`);
    lines.push(`${stamp.sourceLine}`);
    lines.push(origin);
    return lines.join('\n');
  }
  lines.push(`“${stamp.text}”`);
  lines.push(
    `[${stamp.verdictLabel}] 제조 D-${Number(stamp.makeDays).toLocaleString('ko-KR')} — 인용 ${stamp.dated}건 중 ${stamp.old}건(${stamp.oldPct}%)이 18개월+ 옛 글`,
  );
  if (stamp.oldest) {
    lines.push(
      `가장 오래된 인용: ${Number(stamp.oldest.ageDays).toLocaleString('ko-KR')}일 전 (${stamp.oldest.effectiveDate})${stamp.oldest.pageTitle ? ` “${stamp.oldest.pageTitle}”` : ''} — ${stamp.oldest.url}`,
    );
  }
  lines.push(`인용 반감기 D-${Number(stamp.halfLifeDays).toLocaleString('ko-KR')} · ${stamp.sourceLine} · 실제 HTTP 검진`);
  lines.push(`${origin}${stamp.shareUrl}`);
  return lines.join('\n');
}

export function stampDownloadName(stamp, ext = 'png') {
  const base = stamp?.kind === 'url' ? `url-${stamp.domain || 'page'}` : `q-${stamp?.slug || 'ai'}`;
  return `geoscope-freshness-stamp-${base}.${ext}`;
}

/** Korean copy for the three explicit state screens (empty / slow / error). */
export const STAMP_STATE_TEXT = {
  emptyQuery: {
    code: 'EMPTY_QUERY · 빈 입력',
    line: '찍을 주제나 URL을 입력해 주세요. 아래 예시 칩을 눌러도 바로 찍힙니다.',
  },
  noMatch: {
    code: 'EMPTY · 빈 결과',
    line: (q) => `“${q}”에 맞는 실측 질문이 166개 중 없습니다. 다른 주제를 넣거나 URL을 직접 검진해 보세요.`,
  },
  loading: '유통기한을 찍는 중 — 입력한 URL을 실제 HTTP로 열어 날짜를 읽고 있습니다.',
  slow: {
    code: 'SLOW · 4초 이상 지연',
    line: '응답이 4초 넘게 걸리고 있습니다. 계속 기다리거나 요청을 취소할 수 있습니다.',
  },
  error: {
    code: (code, status) => `API 오류 · ${code || 'ERROR'}${status ? ` · HTTP ${status}` : ''}`,
    cancelled: '요청을 취소했습니다. 같은 URL로 다시 찍어 볼 수 있습니다.',
  },
};
