// GeoScope v16 — 「주간 워치리스트 & Diff 엔진」 pure logic.
//
// A watchlist item is a question (slug) or a brand (citation domain). Each “스냅샷” run
// queries the live GenRank.com API v2 (through the Worker) and the real HTTP checker, then
// stores one compact snapshot in localStorage. The next run diffs against the previous one:
//   신규 인용 / 사라진 인용 / 404 전락 / 노후화 진행 / 개선
// and turns the diff into a Monday-morning Slack/Notion report + revisit checklist.
//
// Everything here is pure so it can be unit-tested (scripts/test_v16.mjs).

export const WATCH_KEY = 'geoscope.watch.v16';
export const WATCH_MAX_HISTORY = 4;

export function emptyWatchState() {
  return { v: 1, items: [], snapshots: {} };
}

/**
 * v17 — validate a parsed localStorage watchlist value element by element.
 * F-2: `{v:1,items:[null]}` and `{v:1,items:[…],snapshots:null}` used to crash the home page
 * (React unmounted #root → blank screen on every visit). Every invalid element is dropped and
 * every snapshot bucket must be an array of plain objects; anything else falls back safely.
 */
export function sanitizeWatchState(parsed) {
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed) || parsed.v !== 1 || !Array.isArray(parsed.items)) {
    return emptyWatchState();
  }
  const items = [];
  const seen = new Set();
  for (const it of parsed.items) {
    if (!it || typeof it !== 'object' || Array.isArray(it)) continue;
    if (typeof it.id !== 'string' || !it.id || seen.has(it.id)) continue;
    if (it.kind !== 'question' && it.kind !== 'brand') continue;
    if (typeof it.ref !== 'string' || !it.ref) continue;
    seen.add(it.id);
    items.push({ ...it, label: typeof it.label === 'string' && it.label ? it.label : it.ref });
  }
  const snapshots = {};
  if (parsed.snapshots && typeof parsed.snapshots === 'object' && !Array.isArray(parsed.snapshots)) {
    for (const [k, v] of Object.entries(parsed.snapshots)) {
      if (!Array.isArray(v)) continue;
      const clean = v.filter((s) => s && typeof s === 'object' && !Array.isArray(s));
      if (clean.length) snapshots[k] = clean;
    }
  }
  return { v: 1, items, snapshots };
}

/** Parse the raw localStorage string (never throws) → a safe watch state. */
export function parseWatchStorage(raw) {
  if (typeof raw !== 'string' || !raw) return emptyWatchState();
  try {
    return sanitizeWatchState(JSON.parse(raw));
  } catch {
    return emptyWatchState();
  }
}

export function questionId(slug) {
  return `q:${slug}`;
}
export function brandId(domain) {
  return `b:${domain}`;
}

export function addQuestion(state, { slug, text }) {
  const id = questionId(slug);
  if (!slug || state.items.some((i) => i.id === id)) return state;
  return { ...state, items: [...state.items, { id, kind: 'question', ref: slug, label: text || slug, addedAt: new Date().toISOString() }] };
}

export function addBrand(state, { domain }) {
  const id = brandId(domain);
  if (!domain || state.items.some((i) => i.id === id)) return state;
  return { ...state, items: [...state.items, { id, kind: 'brand', ref: domain, label: domain, addedAt: new Date().toISOString() }] };
}

export function removeItem(state, id) {
  const snapshots = { ...state.snapshots };
  delete snapshots[id];
  return { ...state, items: state.items.filter((i) => i.id !== id), snapshots };
}

/** Shareable permalink: `?watch=q:slug,b:domain` (URL-safe). */
export function watchParam(state) {
  return (state.items || []).map((i) => i.id).join(',');
}

export function parseWatchParam(str) {
  const out = [];
  for (const raw of String(str || '').split(',')) {
    const t = raw.trim();
    if (!t) continue;
    if (t.startsWith('q:')) {
      const slug = t.slice(2);
      if (/^[a-z0-9][a-z0-9-]{0,120}$/.test(slug)) out.push({ id: questionId(slug), kind: 'question', ref: slug });
    } else if (t.startsWith('b:')) {
      const domain = t.slice(2).toLowerCase();
      if (/^[a-z0-9.-]{3,80}$/.test(domain)) out.push({ id: brandId(domain), kind: 'brand', ref: domain });
    }
  }
  return out;
}

export function mergeWatchParam(state, str, labels = {}) {
  let next = state;
  for (const it of parseWatchParam(str)) {
    if (next.items.some((i) => i.id === it.id)) continue;
    const label = labels[it.id] || (it.kind === 'question' ? labels[it.ref] : it.ref) || it.ref;
    next = { ...next, items: [...next.items, { ...it, label, addedAt: new Date().toISOString() }] };
  }
  return next;
}

export function pushSnapshot(state, itemIdValue, snapshot) {
  const hist = state.snapshots[itemIdValue] || [];
  const nextHist = [...hist, snapshot].slice(-WATCH_MAX_HISTORY);
  return { ...state, snapshots: { ...state.snapshots, [itemIdValue]: nextHist } };
}

/**
 * Build a question snapshot from a live GenRank.com API v2 answer + the HTTP checks we ran.
 * citations: [{url, domain, title, models, count}], checks: { [url]: checkResult }
 */
export function buildQuestionSnapshot({ slug, question, weekStart, citations, checks, takenAt }) {
  const urls = {};
  for (const c of citations || []) {
    const chk = checks?.[c.url] || null;
    urls[c.url] = {
      domain: c.domain || '',
      title: (c.title || chk?.pageTitle || '').slice(0, 120),
      models: c.models || [],
      count: c.count || 0,
      checked: !!chk,
      status: chk?.status || 'unchecked',
      httpCode: chk?.httpCode ?? null,
      freshness: chk?.freshness || 'unknown',
      ageDays: typeof chk?.ageDays === 'number' ? chk.ageDays : null,
      effectiveDate: chk?.effectiveDate || null,
    };
  }
  return { kind: 'question', ref: slug, question: question || '', week: weekStart || null, takenAt: takenAt || new Date().toISOString(), citations: urls };
}

export function buildBrandSnapshot({ domain, check, takenAt }) {
  return {
    kind: 'brand',
    ref: domain,
    takenAt: takenAt || new Date().toISOString(),
    brand: {
      status: check?.status || 'error',
      httpCode: check?.httpCode ?? null,
      freshness: check?.freshness || 'unknown',
      ageDays: typeof check?.ageDays === 'number' ? check.ageDays : null,
      effectiveDate: check?.effectiveDate || null,
      hasJsonLd: !!check?.hasJsonLd,
      llmsTxt: !!(check?.llmsTxt && check.llmsTxt.present),
      contentLength: check?.totalContentLength ?? check?.contentLength ?? null,
    },
  };
}

const FRESH_RANK = { fresh: 3, caution: 2, old: 1, unknown: 0 };
const STATUS_RANK = { alive: 3, blocked: 1, challenge: 1, timeout: 1, error: 1, invalid: 1, dead: 0, unchecked: 2 };

/** Diff a question snapshot pair → what changed this week. */
export function diffQuestionSnapshots(prev, next) {
  const out = { added: [], removed: [], dropped: [], aged: [], improved: [], restored: [] };
  if (!prev || !next) return out;
  const p = prev.citations || {};
  const n = next.citations || {};
  for (const url of Object.keys(n)) {
    if (!p[url]) {
      out.added.push({ url, ...n[url] });
      continue;
    }
    const a = p[url];
    const b = n[url];
    if (!b.checked || !a.checked) continue;
    if (a.status === 'alive' && b.status === 'dead') out.dropped.push({ url, from: a, to: b });
    else if (a.status === 'dead' && b.status === 'alive') out.restored.push({ url, from: a, to: b });
    if (a.status === 'alive' && b.status === 'alive') {
      const ra = FRESH_RANK[a.freshness] ?? 0;
      const rb = FRESH_RANK[b.freshness] ?? 0;
      // unknown → old/fresh is a date that appeared; only count real worsening among known states
      if (a.freshness !== 'unknown' && b.freshness !== 'unknown' && rb < ra) out.aged.push({ url, from: a, to: b });
      else if (a.freshness !== 'unknown' && b.freshness !== 'unknown' && rb > ra) out.improved.push({ url, from: a, to: b });
    }
  }
  for (const url of Object.keys(p)) {
    if (!n[url]) out.removed.push({ url, ...p[url] });
  }
  return out;
}

export function diffBrandSnapshots(prev, next) {
  const out = { events: [] };
  if (!prev || !next) return out;
  const a = prev.brand || {};
  const b = next.brand || {};
  if (a.status !== b.status) out.events.push({ kind: 'status', from: a.status, to: b.status, text: `HTTP 상태 ${a.status} → ${b.status}` });
  if (a.freshness !== b.freshness) out.events.push({ kind: 'freshness', from: a.freshness, to: b.freshness, text: `최신성 ${a.freshness} → ${b.freshness}` });
  if (a.llmsTxt !== b.llmsTxt) out.events.push({ kind: 'llms', from: a.llmsTxt, to: b.llmsTxt, text: `llms.txt ${a.llmsTxt ? '있음' : '없음'} → ${b.llmsTxt ? '있음' : '없음'}` });
  if (a.hasJsonLd !== b.hasJsonLd) out.events.push({ kind: 'jsonld', from: a.hasJsonLd, to: b.hasJsonLd, text: `JSON-LD ${a.hasJsonLd ? '있음' : '없음'} → ${b.hasJsonLd ? '있음' : '없음'}` });
  return out;
}

export function diffAny(prev, next) {
  if (!prev || !next) return { first: true, added: [], removed: [], dropped: [], aged: [], improved: [], restored: [], events: [] };
  if (next.kind === 'brand') return { first: false, ...diffBrandSnapshots(prev, next), added: [], removed: [], dropped: [], aged: [], improved: [], restored: [] };
  return { first: false, events: [], ...diffQuestionSnapshots(prev, next) };
}

export function diffCount(d) {
  if (!d || d.first) return 0;
  return (d.added?.length || 0) + (d.removed?.length || 0) + (d.dropped?.length || 0) + (d.aged?.length || 0) + (d.improved?.length || 0) + (d.restored?.length || 0) + (d.events?.length || 0);
}

const FRESH_KO = { fresh: '최신', caution: '주의', old: '오래됨', unknown: '날짜 미상' };
const hostOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
const shortUrl = (url) => String(url || '').replace(/^https?:\/\/(www\.)?/, '').slice(0, 70);

/** Monday-morning Slack / Notion summary (Markdown). */
export function buildMondayReport({ state, results, nowMs, weekStart }) {
  const now = typeof nowMs === 'number' ? nowMs : Date.now();
  const d = new Date(now + 9 * 3600 * 1000);
  const stamp = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
  const lines = [];
  lines.push(`*GeoScope 주간 인용 보고 — ${stamp}*`);
  lines.push(`측정 주 ${weekStart || '—'} · 워치리스트 ${state.items.length}개 · GeoScope 인용 워룸`);
  lines.push('');
  let totalChanges = 0;
  for (const item of state.items) {
    const r = results?.[item.id];
    const diff = r?.diff;
    const head = item.kind === 'question' ? `Q. ${item.label}` : `B. ${item.label}`;
    if (!r || !r.next) {
      lines.push(`• ${head} — 이번 주 스냅샷 없음`);
      continue;
    }
    if (item.kind === 'brand') {
      const ev = diff && !diff.first ? diff.events || [] : [];
      totalChanges += ev.length;
      lines.push(`• ${head} — ${ev.length ? ev.map((e) => e.text).join(' · ') : diff?.first ? '첫 스냅샷 기록' : '변화 없음'}`);
      continue;
    }
    if (!diff || diff.first) {
      const n = Object.keys(r.next.citations || {}).length;
      lines.push(`• ${head} — 첫 스냅샷(인용 ${n}건 기록)`);
      continue;
    }
    const c = diffCount(diff);
    totalChanges += c;
    if (c === 0) {
      lines.push(`• ${head} — 변화 없음 (인용 ${Object.keys(r.next.citations || {}).length}건 유지)`);
      continue;
    }
    const bits = [];
    if (diff.added.length) bits.push(`신규 인용 ${diff.added.length} (${diff.added.slice(0, 2).map((x) => hostOf(x.url)).join(', ')}${diff.added.length > 2 ? ' 외' : ''})`);
    if (diff.removed.length) bits.push(`사라진 인용 ${diff.removed.length}`);
    if (diff.dropped.length) bits.push(`404 전락 ${diff.dropped.length}`);
    if (diff.aged.length) bits.push(`노후화 진행 ${diff.aged.length}`);
    if (diff.improved?.length) bits.push(`개선 ${diff.improved.length}`);
    if (diff.restored?.length) bits.push(`복구 ${diff.restored.length}`);
    lines.push(`• ${head} — ${bits.join(' · ')}`);
    for (const x of diff.dropped.slice(0, 2)) lines.push(`    – 404 전락: ${shortUrl(x.url)} (HTTP ${x.from.httpCode} → ${x.to.httpCode})`);
    for (const x of diff.aged.slice(0, 2)) lines.push(`    – 노후화: ${shortUrl(x.url)} (${FRESH_KO[x.from.freshness]} → ${FRESH_KO[x.to.freshness]})`);
    for (const x of diff.added.slice(0, 2)) lines.push(`    – 신규: ${shortUrl(x.url)}${x.models?.length ? ` (${x.models.slice(0, 2).join(', ')})` : ''}`);
    for (const x of diff.removed.slice(0, 2)) lines.push(`    – 사라짐: ${shortUrl(x.url)}`);
  }
  lines.push('');
  lines.push('이번 주 할 일:');
  const checklist = buildRevisitChecklist(results, state);
  for (const c of checklist.slice(0, 6)) lines.push(`- [ ] ${c}`);
  lines.push('');
  lines.push('출처: GenRank.com API v2 주간 응답 + GeoScope 실제 HTTP 검진 · https://geoscope-21z.pages.dev/');
  return { text: lines.join('\n'), totalChanges, checklist };
}

/** Revisit checklist derived from what the diff actually detected. */
export function buildRevisitChecklist(results, state) {
  const out = [];
  for (const item of state.items || []) {
    const r = results?.[item.id];
    if (!r || !r.next) {
      out.push(`${item.kind === 'question' ? item.label : item.label} — 이번 주 스냅샷을 다시 찍어 주세요.`);
      continue;
    }
    const diff = r.diff;
    if (!diff || diff.first) {
      out.push(`${item.kind === 'question' ? `“${item.label}”` : item.label} — 첫 스냅샷을 기록했습니다. 다음 주에 다시 찍어 변화와 비교하세요.`);
      continue;
    }
    if (item.kind === 'brand') {
      for (const ev of diff.events || []) out.push(`${item.label} — ${ev.text}. ${ev.kind === 'llms' && !ev.to ? 'llms.txt 항목을 올리세요.' : ev.kind === 'jsonld' && !ev.to ? 'JSON-LD를 다시 확인하세요.' : '교체 랩에서 내 페이지를 다시 검사하세요.'}`);
      continue;
    }
    for (const x of diff.dropped) out.push(`“${item.label}” — ${hostOf(x.url)} 페이지가 404(${x.to.httpCode})로 바뀌었습니다. 교체 랩에서 빈자리 탈환 패치를 준비하세요.`);
    for (const x of diff.aged) out.push(`“${item.label}” — ${hostOf(x.url)} 인용이 ${FRESH_KO[x.from.freshness]} → ${FRESH_KO[x.to.freshness]}로 노후화됐습니다. 이 자리를 겨냥한 최신 글을 검토하세요.`);
    for (const x of diff.added) out.push(`“${item.label}” — 새 인용 ${hostOf(x.url)} 등장. 경쟁사 신규 진입인지 확인하세요.`);
    for (const x of diff.removed) out.push(`“${item.label}” — ${hostOf(x.url)} 인용이 사라졌습니다. 내 페이지가 들어갈 자리가 열렸습니다.`);
  }
  if (!out.length) out.push('워치리스트에 질문이나 브랜드를 추가하고 ‘이번 주 스냅샷 찍기’를 눌러 첫 비교를 시작하세요.');
  return out;
}

export function totalChangesOf(results, state) {
  let n = 0;
  for (const item of state.items || []) n += diffCount(results?.[item.id]?.diff);
  return n;
}
