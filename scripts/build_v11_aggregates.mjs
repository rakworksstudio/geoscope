#!/usr/bin/env node
// GeoScope v12 — build the small, real-data aggregates the home spread needs.
//
// Reads (never invents):
//   public/data/citation-audit.json   — measured citation records
//   public/data/audit/summary.json    — official totals + examples
// Writes:
//   public/data/audit/distribution.json
//     · years[]      : 발행·수정 연도별 건수 (최신/주의/오래됨 분해)
//     · dated        : 날짜를 확인한 정상 페이지 수
//     · samples      : URL 검진기 1클릭 실전 샘플 3개 — chosen dynamically from the measured
//                      records and validated (no domain is hard-coded)
//
// The output has no timestamp of its own (generatedAt = the audit's checkedAt) so running the
// build twice on the same audit data produces the identical file and no needless git diff.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const audit = JSON.parse(fs.readFileSync(path.join(DATA, 'citation-audit.json'), 'utf8'));
const summary = JSON.parse(fs.readFileSync(path.join(DATA, 'audit/summary.json'), 'utf8'));
const results = audit.results || {};
const records = Object.values(results);

const byYear = new Map();
let dated = 0;
for (const r of records) {
  if (!r.effectiveDate) continue;
  const ms = Date.parse(r.effectiveDate);
  if (Number.isNaN(ms)) continue;
  dated += 1;
  const y = new Date(ms).getUTCFullYear();
  if (!byYear.has(y)) byYear.set(y, { year: y, total: 0, fresh: 0, caution: 0, old: 0 });
  const b = byYear.get(y);
  b.total += 1;
  if (r.status === 'alive' && b[r.freshness] !== undefined) b[r.freshness] += 1;
}
const years = [...byYear.values()].sort((a, b) => a.year - b.year);
const firstYear = years[0]?.year ?? null;
const lastYear = years[years.length - 1]?.year ?? null;

// --- one-click live samples: chosen from measured records only, then validated ---
const hostOf = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
const oldTop =
  [...records]
    .filter((r) => r.status === 'alive' && r.freshness === 'old' && r.effectiveDate)
    .sort((a, b) => (b.ageMonths || 0) - (a.ageMonths || 0) || String(a.url).localeCompare(String(b.url)))[0] ||
  records.find((r) => r.status === 'alive' && r.freshness === 'old');
const deadPick =
  [...records]
    .filter((r) => r.status === 'dead' && Number.isFinite(r.httpCode))
    .sort((a, b) => String(a.url).localeCompare(String(b.url)))[0] || records.find((r) => r.status === 'dead');
const freshPick =
  [...records]
    .filter((r) => r.status === 'alive' && r.freshness === 'fresh' && r.httpCode === 200 && r.ageDays >= 30 && r.ageDays <= 150)
    .sort((a, b) => (b.ageDays || 0) - (a.ageDays || 0) || String(a.url).localeCompare(String(b.url)))[0] ||
  records.find((r) => r.status === 'alive' && r.freshness === 'fresh');

if (!oldTop || !deadPick || !freshPick) {
  throw new Error('Could not select measured samples (old/dead/fresh) from the audit results.');
}
// Validate the dynamic picks against the contract the UI assumes.
if (!(oldTop.status === 'alive' && oldTop.freshness === 'old')) throw new Error(`old sample is not an old alive record: ${oldTop.url}`);
if (!(deadPick.status === 'dead')) throw new Error(`dead sample is not dead: ${deadPick.url}`);
if (!(freshPick.status === 'alive' && freshPick.freshness === 'fresh')) throw new Error(`fresh sample is not fresh: ${freshPick.url}`);
if (!results[oldTop.url] || !results[deadPick.url] || !results[freshPick.url]) throw new Error('sample URL missing from audit results');

const samples = {
  old: {
    url: oldTop.url,
    domain: hostOf(oldTop.url),
    year: oldTop.effectiveDate ? Number(oldTop.effectiveDate.slice(0, 4)) : null,
    label: `${hostOf(oldTop.url)} · ${oldTop.effectiveDate ? oldTop.effectiveDate.slice(0, 4) : ''}년 글`,
  },
  dead: {
    url: deadPick.url,
    domain: hostOf(deadPick.url),
    httpCode: deadPick.httpCode,
    label: `${hostOf(deadPick.url)} · HTTP ${deadPick.httpCode}`,
  },
  fresh: {
    url: freshPick.url,
    domain: hostOf(freshPick.url),
    ageDays: freshPick.ageDays,
    label: `${hostOf(freshPick.url)} · 최신 정상 글`,
  },
};

const distribution = {
  checkedAt: summary.checkedAt,
  week_start: summary.week_start,
  total: records.length,
  measured: summary.totals?.measured ?? records.filter((r) => r.status !== 'excluded').length,
  excluded: summary.totals?.excluded ?? 0,
  dated,
  years,
  yearRange: [firstYear, lastYear],
  samples,
};

const out = path.join(DATA, 'audit/distribution.json');
fs.writeFileSync(out, JSON.stringify(distribution, null, 2) + '\n');
console.log(
  `distribution.json: ${years.length} years (${firstYear}–${lastYear}), dated ${dated}/${records.length}`,
  `\n  samples: old=${samples.old.url}\n           dead=${samples.dead.url}\n           fresh=${samples.fresh.url}`,
);
