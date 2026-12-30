#!/usr/bin/env node
// GeoScope v15 — build the 「빈자리 레이더 (Dead Citation Rescue)」 dataset from the measured audit.
//
// Reads (never invents):
//   public/data/audit/questions-index.json   — 166 unique question slugs + primary category
//   public/data/audit/categories-index.json  — 42 categories
//   public/data/audit/<category>.json        — measured citation records per category
//   public/data/audit/summary.json           — unique-URL totals (4,428 measured · 32 dead · 414 old)
// Writes:
//   public/data/audit/opportunities.json     — ranked gap questions + category rank + totals
//   public/data/audit/radar-domains.json     — host → gap-ranked question slugs (lazy-loaded by the URL checker)
//
// Deterministic: generatedAt = the audit's checkedAt, no build timestamp.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { questionRadar, rankQuestions, gapKindOf, GENRANK_QUESTION_BASE } from '../src/v16/lib/radar.js';
import { hostOf, pct } from '../src/v16/lib/format.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const AUDIT = path.join(DATA, 'audit');

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const qIndex = readJson(path.join(AUDIT, 'questions-index.json'));
const cIndex = readJson(path.join(AUDIT, 'categories-index.json'));
const summary = readJson(path.join(AUDIT, 'summary.json'));

const detailCache = new Map();
function detailOf(key) {
  if (!detailCache.has(key)) detailCache.set(key, readJson(path.join(AUDIT, `${key}.json`)));
  return detailCache.get(key);
}

// ---------- 1) per-question radar entries (166 unique slugs, primary category) ----------
const rawQuestions = [];
const uniqueGapUrls = new Set();
const uniqueErr5xx = new Set();
const domainIndex = new Map(); // host -> Set(slug)

for (const meta of qIndex.questions || []) {
  const detail = detailOf(meta.categoryKey);
  const q = (detail.questions || []).find((x) => x.slug === meta.slug);
  if (!q) throw new Error(`question ${meta.slug} not found in category ${meta.categoryKey}`);
  const radar = questionRadar(q, detail);
  radar.gapItems = radar.gapItems.slice(0, 6);
  rawQuestions.push(radar);
  for (const u of q.urls || []) {
    const r = detail.records?.[u];
    if (!r || r.status === 'excluded') continue;
    const kind = gapKindOf(r);
    if (kind === 'dead' || kind === 'old' || kind === 'error5xx') uniqueGapUrls.add(r.url);
    if (kind === 'error5xx') uniqueErr5xx.add(r.url);
    const host = hostOf(r.finalUrl || r.url);
    if (!host) continue;
    if (!domainIndex.has(host)) domainIndex.set(host, new Set());
    domainIndex.get(host).add(meta.slug);
  }
}

const ranked = rankQuestions(rawQuestions).map((r, i) => ({ ...r, rank: i + 1 }));
const rankBySlug = new Map(ranked.map((r) => [r.slug, r.rank]));

// domainIndex: host -> gap-ranked question slugs (top 4 per host)
const domainIndexOut = {};
for (const [host, set] of [...domainIndex.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const slugs = [...set].sort((a, b) => (rankBySlug.get(a) || 999) - (rankBySlug.get(b) || 999)).slice(0, 4);
  domainIndexOut[host] = slugs;
}

// ---------- 2) category ranking (42 categories) ----------
const categoryRank = (cIndex.categories || [])
  .map((c) => {
    const detail = detailOf(c.key);
    const recs = Object.values(detail.records || {}).filter((r) => r && r.status !== 'excluded');
    const dead = recs.filter((r) => r.status === 'dead').length;
    const err5xx = recs.filter((r) => r.status === 'error' && Number(r.httpCode) >= 500).length;
    const old = recs.filter((r) => r.status === 'alive' && r.freshness === 'old').length;
    const gap = dead + err5xx + old;
    const domains = new Set(recs.map((r) => hostOf(r.finalUrl || r.url)).filter(Boolean)).size;
    const catQuestions = ranked.filter((q) => q.categoryKey === c.key);
    const top = catQuestions[0] || null;
    return {
      key: c.key,
      name_ko: c.name_ko,
      group: c.group,
      week: detail.week_start || c.week_start || summary.week_start,
      questions: (detail.questions || []).length,
      measured: recs.length,
      dead,
      err5xx,
      old,
      gap,
      gapPct: recs.length ? Math.round((gap / recs.length) * 1000) / 1000 : 0,
      gapPctText: pct(gap, recs.length),
      domains,
      topQuestionSlug: top?.slug || null,
      topQuestionText: top?.text || null,
    };
  })
  .sort((a, b) => b.gap - a.gap || b.dead - a.dead || b.gapPct - a.gapPct || a.domains - b.domains || a.key.localeCompare(b.key))
  .map((c, i) => ({ ...c, rank: i + 1 }));

// ---------- 3) totals ----------
const sum = (key) => ranked.reduce((a, r) => a + r[key], 0);
const st = summary.totals?.status || {};
const fa = summary.freshnessOfAlive || {};
const totals = {
  questions: ranked.length,
  withGap: ranked.filter((r) => r.gap > 0).length,
  noGap: ranked.filter((r) => r.gap === 0).length,
  easy: ranked.filter((r) => r.difficulty.key === 'easy').length,
  medium: ranked.filter((r) => r.difficulty.key === 'medium').length,
  hard: ranked.filter((r) => r.difficulty.key === 'hard').length,
  // question-citation level (same URL cited by two questions counts in both)
  gapSlots: sum('gap'),
  deadSlots: sum('dead'),
  err5xxSlots: sum('err5xx'),
  oldSlots: sum('old'),
  measuredSlots: sum('measured'),
  // unique-URL level (matches audit/summary.json)
  uniqueMeasured: summary.totals?.measured ?? null,
  uniqueDead: st.dead ?? null,
  uniqueOld: fa.old ?? null,
  uniqueErr5xx: uniqueErr5xx.size,
  uniqueGapUrls: uniqueGapUrls.size,
  gapPctText: pct(sum('gap'), sum('measured')),
};

const out = {
  generatedAt: summary.checkedAt,
  week_start: summary.week_start,
  checkedAt: summary.checkedAt,
  source: 'GenRank.com API v2 · GeoScope 실제 HTTP GET',
  totals,
  categoryRank,
  questions: ranked,
};

const outPath = path.join(AUDIT, 'opportunities.json');
fs.writeFileSync(outPath, JSON.stringify(out) + '\n');
const domPath = path.join(AUDIT, 'radar-domains.json');
fs.writeFileSync(domPath, JSON.stringify({ generatedAt: summary.checkedAt, week_start: summary.week_start, domains: domainIndexOut }) + '\n');
const sizeKb = (fs.statSync(outPath).size / 1024).toFixed(1);
const domKb = (fs.statSync(domPath).size / 1024).toFixed(1);
console.log(
  `opportunities.json: ${ranked.length} questions (${totals.withGap} with gap) · gap slots ${totals.gapSlots} (dead ${totals.deadSlots} · 5xx ${totals.err5xxSlots} · old ${totals.oldSlots}) · unique ${totals.uniqueMeasured} (dead ${totals.uniqueDead} · old ${totals.uniqueOld} · 5xx ${totals.uniqueErr5xx}) · ${categoryRank.length} categories · ${sizeKb} kB · radar-domains.json ${Object.keys(domainIndexOut).length} domains ${domKb} kB`,
);
console.log(`top 5: ${ranked.slice(0, 5).map((r) => `${r.rank}. ${r.slug} gap=${r.gap} (${r.difficulty.label})`).join(' | ')}`);
console.log(`GenRank question base: ${GENRANK_QUESTION_BASE}`);
