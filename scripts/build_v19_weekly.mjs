#!/usr/bin/env node
// GeoScope v19 — 「이번 주 인용 교체」 weekly diff, computed from two real measurements:
//   지난주 스냅샷 : public/data/audit/<category>.json question.urls (GenRank.com API v2 주간 응답, 측정 주 2026-12-20)
//   이번 주 라이브 : GeoScope Worker GET /api/genrank/question?slug=<slug> → GenRank.com API v2 주간 응답 (측정 주 2026-12-27)
//
// For each question it compares the exact citation URL strings of the two weeks and stores the
// raw sets in the output so scripts/test_v19.mjs can recompute added / removed / kept offline.
//
// Output: public/data/audit/weekly-diff.json   (홈 첫 화면 「이번 주 인교 교체」 + README + tests)
// Run:    node scripts/build_v19_weekly.mjs     (= npm run weekly)   — needs the live Worker.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const AUDIT = path.join(DATA, 'audit');
const WORKER = process.env.GEOSCOPE_WORKER || 'https://geoscope-genrank-proxy.henemi-remote.workers.dev';
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

export const WEEKLY_SCRIPT = 'scripts/build_v19_weekly.mjs';
export const WEEKLY_COMMAND = 'npm run weekly';

// Three questions from the home first screen (demo comparison + two presets).
export const WEEKLY_SLUGS = ['ecommerce-best-general-2', 'food-beer-best-wheat-beer', 'fitness-gyms-best-female-only'];

const NON_AUDIT = new Set([
  'brand-index.json',
  'brands-list.json',
  'categories-index.json',
  'discoveries.json',
  'opportunities.json',
  'questions-index.json',
  'radar-domains.json',
  'search-index.json',
  'summary.json',
  'distribution.json',
  'demo-comparison.json',
  'weekly-diff.json',
]);

function hostOf(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

export function snapshotQuestions() {
  const map = new Map();
  for (const f of fs.readdirSync(AUDIT).filter((x) => x.endsWith('.json') && !NON_AUDIT.has(x))) {
    const detail = readJson(path.join(AUDIT, f));
    for (const q of detail.questions || []) map.set(q.slug, { ...q, categoryKey: detail.key, weekStart: detail.week_start });
  }
  return map;
}

export function diffQuestion(snap, live, slug) {
  const snapUrls = snap?.urls || [];
  const liveCits = Array.isArray(live?.citations) ? live.citations : [];
  const liveUrls = liveCits.map((c) => c.url);
  const snapSet = new Set(snapUrls);
  const liveSet = new Set(liveUrls);
  const added = liveUrls.filter((u) => !snapSet.has(u));
  const removed = snapUrls.filter((u) => !liveSet.has(u));
  const kept = liveUrls.filter((u) => snapSet.has(u));
  const citByUrl = new Map(liveCits.map((c) => [c.url, c]));
  return {
    slug,
    text: snap?.text || live?.question || slug,
    categoryKey: snap?.categoryKey || null,
    snapshotWeek: snap?.weekStart || null,
    liveWeek: live?.week_start || null,
    snapshotUrls: snapUrls,
    liveUrls,
    added: added.length,
    removed: removed.length,
    kept: kept.length,
    removedPctOfSnapshot: snapUrls.length ? Math.round((removed.length / snapUrls.length) * 1000) / 10 : 0,
    addedPctOfLive: liveUrls.length ? Math.round((added.length / liveUrls.length) * 1000) / 10 : 0,
    addedTop: added.slice(0, 4).map((url) => ({ url, domain: citByUrl.get(url)?.domain || hostOf(url), models: citByUrl.get(url)?.models || [], count: citByUrl.get(url)?.count || 1 })),
    removedTop: removed.slice(0, 4).map((url) => ({ url, domain: hostOf(url) })),
    genrankUrl: `https://www.genrank.com/ko-kr/q/${slug}`,
  };
}

function addDays(iso, days) {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return null;
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function getJson(url) {
  const res = await fetch(url, { headers: { Accept: 'application/json' } });
  let body = null;
  try {
    body = await res.json();
  } catch {
    body = null;
  }
  if (!res.ok || !body || body.ok === false) {
    const code = body?.code || `HTTP_${res.status}`;
    throw new Error(`${url} → ${res.status} ${code}`);
  }
  return body;
}

async function main() {
  const snaps = snapshotQuestions();
  const overview = await getJson(`${WORKER}/api/genrank/overview`);
  const questions = [];
  for (const slug of WEEKLY_SLUGS) {
    const snap = snaps.get(slug);
    if (!snap) throw new Error(`snapshot question not found: ${slug}`);
    const live = await getJson(`${WORKER}/api/genrank/question?slug=${encodeURIComponent(slug)}`);
    if (live.citations_truncated) throw new Error(`live citations truncated for ${slug} — cannot diff`);
    questions.push(diffQuestion(snap, live, slug));
  }
  const liveWeek = overview.week_start || questions[0]?.liveWeek || null;
  const snapshotWeek = questions[0]?.snapshotWeek || null;
  const out = {
    generatedAt: new Date().toISOString(),
    script: WEEKLY_SCRIPT,
    command: WEEKLY_COMMAND,
    source: 'GenRank.com API v2 주간 응답 (지난주 스냅샷 파일 + 이번 주 라이브 Worker 응답)',
    method:
      '같은 질문의 인용 URL 문자열을 주간끼리 정확 일치로 비교: 지난주 스냅샷 = public/data/audit/<category>.json question.urls (측정 주 2026-12-20), 이번 주 = Worker /api/genrank/question → GenRank.com API v2 GET /questions/{slug}/results?language=ko (측정 주 2026-12-27). 두 주의 원본 URL 배열을 함께 저장해 오프라인 재계산이 가능하다.',
    snapshotWeek,
    liveWeek,
    nextWeekStart: liveWeek ? addDays(liveWeek, 7) : null,
    worker: WORKER,
    overview: {
      week_start: overview.week_start || null,
      questions_completed: overview.questions_completed ?? null,
      questions_total: overview.questions_total ?? null,
      methodology_version: overview.methodology_version || null,
      fetchedAt: overview.fetchedAt || null,
    },
    questions,
  };
  const dest = path.join(AUDIT, 'weekly-diff.json');
  fs.writeFileSync(dest, JSON.stringify(out, null, 2) + '\n');
  console.log(`Wrote ${path.relative(ROOT, dest)} — ${snapshotWeek} → ${liveWeek} (${questions.length} questions)`);
  for (const q of questions) console.log(`  [${q.slug}] 인용 ${q.snapshotUrls.length}→${q.liveUrls.length} · 신규 +${q.added} · 사라짐 −${q.removed} · 유지 ${q.kept}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
