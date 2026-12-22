// Data layer with a dual architecture:
//
//   1. LIVE — when a GenRank.com API v2 proxy is connected (worker/index.js or
//      api/genrank.js via VITE_API_PROXY_URL / the settings drawer's "실시간 API 연결",
//      or a visitor's own API key), every one of the 622 Korean categories is fetched live:
//      /categories/{key}/rankings|matrix|citations|history|graph + /questions +
//      /questions/results (+ /questions/{slug}/results) and assembled by genrankLive.js.
//   2. SNAPSHOT FALLBACK — with no proxy (plain GitHub Pages static hosting), the loaders
//      read the weekly snapshot in public/data/*.json (0 extra calls, 0ms) and anything the
//      snapshot does not cover falls back to the category preview exactly as before.
//
// All URLs are relative to the deployed page (Vite base './'), so the same build works at
// a domain root and under a GitHub Pages project path.

import { getLiveSnapshot, liveFetchJson } from './live.js';
import { fetchLiveCategory, fetchLiveQuestionsDoc, fetchLiveGlobal } from './genrankLive.js';

const cache = new Map(); // epoch-aware dynamic loaders
const staticCache = new Map(); // static snapshot files (shared across epochs)

function dataUrl(path) {
  const base = import.meta.env.BASE_URL || './';
  const normalized = base.endsWith('/') ? base : `${base}/`;
  return `${normalized}data/${path}`;
}

export class NotFoundError extends Error {
  constructor(path) {
    super(`not found: ${path}`);
    this.status = 404;
  }
}

async function rawFetchJson(path) {
  const url = dataUrl(path);
  const res = await fetch(url, { cache: 'no-cache' });
  if (res.status === 404) throw new NotFoundError(path);
  if (!res.ok) throw new Error(`불러오기 실패 (HTTP ${res.status}) · ${path}`);
  // Cloudflare Pages 같은 SPA 호스팅은 없는 .json 에도 index.html을 200으로 돌려줍니다.
  // HTML이 오거나 JSON 파싱이 깨지면 "없는 스냅샷"으로 보고 404(NotFoundError)로 정규화합니다.
  const ct = res.headers.get('content-type') || '';
  if (ct.includes('text/html')) throw new NotFoundError(path);
  try {
    return await res.json();
  } catch {
    throw new NotFoundError(path);
  }
}

/** Static snapshot file (public/data/*.json) — cached forever per page load, also used for live fallback. */
function fetchStaticJson(path) {
  if (!staticCache.has(path)) {
    const p = rawFetchJson(path).catch((err) => {
      staticCache.delete(path);
      throw err;
    });
    staticCache.set(path, p);
  }
  return staticCache.get(path);
}

export function loadCached(name, loader) {
  if (!cache.has(name)) {
    const p = loader().catch((err) => {
      cache.delete(name); // allow retry after a failure
      throw err;
    });
    cache.set(name, p);
  }
  return cache.get(name);
}

// Live mode epoch: bumps whenever the connection switches, so loaders refetch and the
// UI remounts. In static mode the epoch stays 0 and the cache keys are stable.
function epoch() {
  return getLiveSnapshot().epoch;
}
function isLive() {
  return getLiveSnapshot().mode === 'live';
}

/** Resolve a human group label for any live category: curated group first, else the tree root. */
async function resolveGroup(key, categoryInfo) {
  try {
    const meta = await fetchStaticJson('meta.json');
    const hit = (meta?.curated || []).find((c) => c.key === key);
    if (hit?.group) return hit.group;
  } catch {
    // ignore — fall through to the index tree
  }
  try {
    const idx = await fetchStaticJson('index.json');
    const map = indexCategoryMap(idx);
    let cur = map.get(key);
    if (!cur) return categoryInfo?.name_ko || '전체';
    let guard = 0;
    while (cur && cur.level > 1 && cur.parent_key && guard < 6) {
      cur = map.get(cur.parent_key) || null;
      guard += 1;
    }
    return cur?.name_ko || categoryInfo?.name_ko || '전체';
  } catch {
    return '전체';
  }
}

// ---- meta / index / models / sources / brands ----

export const loadMeta = () =>
  loadCached(`meta:${epoch()}`, async () => {
    const meta = await fetchStaticJson('meta.json');
    if (!isLive()) return meta;
    try {
      const firstKey = meta?.curated?.[0]?.key;
      if (!firstKey) return { ...meta, live: true };
      const r = await liveFetchJson(`/categories/${encodeURIComponent(firstKey)}/rankings`, { language: 'ko', limit: '1' });
      return {
        ...meta,
        latest_week_start: r.week_start || meta.latest_week_start,
        methodology_version: r.methodology_version || meta.methodology_version,
        live: true,
      };
    } catch {
      return { ...meta, live: true };
    }
  });

export const loadIndex = () =>
  loadCached(`index:${epoch()}`, async () => {
    if (isLive()) {
      try {
        const live = await liveFetchJson('/categories', { language: 'ko', limit: '1000' });
        if (live && Array.isArray(live.categories) && live.categories.length) return live;
      } catch {
        // fall back to the bundled snapshot
      }
    }
    return fetchStaticJson('index.json');
  });

export const loadModels = () =>
  loadCached(`models:${epoch()}`, async () => {
    if (isLive()) {
      try {
        const live = await liveFetchJson('/models', { language: 'ko', scope: 'national' });
        if (live && Array.isArray(live.models) && live.models.length) return live;
      } catch {
        // fall back to the bundled snapshot
      }
    }
    return fetchStaticJson('models.json');
  });

export const loadSources = () =>
  loadCached(`sources:${epoch()}`, async () => {
    if (isLive()) {
      try {
        const live = await liveFetchJson('/sources', { language: 'ko', scope: 'national', limit: '30' });
        if (live && Array.isArray(live.types) && live.types.length) return live;
      } catch {
        // fall back to the bundled snapshot
      }
    }
    return fetchStaticJson('sources.json');
  });

export const loadBrands = () => fetchStaticJson('brands.json');

// v9 — 홈 "이번 주 결론"·카테고리 카드 요약(스냅샷에서 미리 계산된 briefing.json).
// 없으면 홈은 조용히 하이라이트·카드 기본 정보로 폴백합니다.
export const loadBriefing = () =>
  loadCached('briefing', async () => {
    try {
      return await fetchStaticJson('briefing.json');
    } catch {
      return null;
    }
  });

// ---- category dashboard ----

export const loadCategory = (key) =>
  loadCached(`category:${epoch()}:${key}`, async () => {
    if (isLive()) {
      try {
        return await fetchLiveCategory(liveFetchJson, key, resolveGroup);
      } catch (err) {
        // Fall back to the bundled snapshot when live fails (quota, network, etc.).
        // A live 404 (unknown key) also checks the snapshot once before surfacing 404.
        try {
          return await fetchStaticJson(`categories/${encodeURIComponent(key)}.json`);
        } catch (staticErr) {
          // 프록시가 잘못된 key를 400(PATH_NOT_ALLOWED)으로 막은 경우도 스냅샷에 없으면 404로 정규화해
          // "카테고리를 찾을 수 없습니다" 안내로 보냅니다. 일시 장애(5xx·네트워크)는 원래 오류를 유지합니다.
          if (staticErr?.status === 404 && (err?.status === 400 || err?.status === 404)) throw staticErr;
          throw err;
        }
      }
    }
    return fetchStaticJson(`categories/${encodeURIComponent(key)}.json`);
  });

// ---- raw-answer backdata ----

export const loadQuestionsIndex = () =>
  loadCached('questions_index', () => fetchStaticJson('questions_index.json'));

// 카테고리 페이지가 "이 카테고리에 정적 원문 스냅샷이 있는지"만 확인하는 가벼운 목록(수 KB).
// 전체 questions_index.json은 질문별 stats까지 담아 커서 페이지마다 받지 않습니다.
export const loadQuestionsManifest = () =>
  loadCached('questions_manifest', async () => {
    try {
      return await fetchStaticJson('questions_manifest.json');
    } catch {
      const idx = await fetchStaticJson('questions_index.json');
      return {
        week_start: idx.week_start,
        totals: idx.totals,
        categories: (idx.categories || []).map((c) => ({ key: c.key, group: c.group, name_ko: c.name_ko, question_count: c.question_count })),
      };
    }
  });

export const loadQuestions = (key) =>
  loadCached(`questions:${epoch()}:${key}`, async () => {
    if (isLive()) {
      try {
        const doc = await fetchLiveQuestionsDoc(liveFetchJson, key, resolveGroup);
        if (doc) return doc;
        return { key, questions: [], week_start: null, source: {}, live: true };
      } catch (err) {
        if (err?.status === 404) {
          return { key, questions: [], week_start: null, source: {}, live: true };
        }
        try {
          return await fetchStaticJson(`questions/${encodeURIComponent(key)}.json`);
        } catch {
          throw err;
        }
      }
    }
    return fetchStaticJson(`questions/${encodeURIComponent(key)}.json`);
  });

// ---- v5: global (language=en) comparison ----
// global_index.json lists the categories whose English-index snapshot is bundled in
// public/data/global/. Static mode only loads a global file that is listed there, so
// categories without a global snapshot never trigger a 404 request.
export const loadGlobalIndex = () =>
  loadCached(`global_index:${epoch()}`, () => fetchStaticJson('global_index.json'));

export const loadGlobal = (key) =>
  loadCached(`global:${epoch()}:${key}`, async () => {
    if (isLive()) {
      try {
        return await fetchLiveGlobal(liveFetchJson, key);
      } catch {
        // live en index unavailable for this key: keep the dashboard usable without the gap panel
        return null;
      }
    }
    try {
      const idx = await fetchStaticJson('global_index.json');
      if (!(idx?.categories || []).some((c) => c.key === key)) return null;
      return await fetchStaticJson(`global/${encodeURIComponent(key)}.json`);
    } catch {
      return null;
    }
  });

// ---- helpers kept from v2 ----

export function peekCategory(key) {
  const hit = cache.get(`category:${epoch()}:${key}`);
  return hit && typeof hit.then === 'function' ? hit : null;
}

/** Build a Map key -> category (from /categories index) with level/parent links. */
export function indexCategoryMap(indexDoc) {
  const map = new Map();
  for (const c of indexDoc?.categories || []) map.set(c.key, c);
  return map;
}

/** Root ancestor (level 1) of a category from the /categories index. */
export function rootOf(cat, map) {
  let cur = cat;
  let guard = 0;
  while (cur && cur.level > 1 && cur.parent_key && guard < 6) {
    cur = map.get(cur.parent_key) || null;
    guard += 1;
  }
  return cur;
}

// ---- tiny async hook state helper (no external deps) ----
export function asyncState(promise) {
  return promise;
}
