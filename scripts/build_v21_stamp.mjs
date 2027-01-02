#!/usr/bin/env node
// GeoScope v21 — 「AI 답변 유통기한 스티커 (Freshness Stamp)」 data builder.
//
// Everything here is recomputed from the committed real measurements — nothing is invented:
//   public/data/citation-audit.json        실제 HTTP GET 4,513건 (status · freshness · ageDays · effectiveDate)
//   public/data/questions/*.json           GenRank.com API v2 주간 응답·인용 (question × AI 6곳)
//   public/data/audit/{category}.json      질문별 인용 URL 목록 (question.urls)
//   public/data/audit/questions-index.json 정규 질문 166개
//   public/data/audit/opportunities.json   질문별 빈자리·연식 분포·models
//
// Output: public/data/audit/stamps.json — the 166 per-question freshness stamps plus the
// service-level 「인용 반감기」(median citation age) and 「좀비 인용 TOP 5」(oldest citations that
// AI still returns, with URL + date + the model that still cites them).
//
// 재현: node scripts/build_v21_stamp.mjs   (= npm run stamp)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

export const STAMP_SCRIPT = 'scripts/build_v21_stamp.mjs';
export const STAMP_COMMAND = 'npm run stamp';

const round1 = (n) => Math.round(n * 10) / 10;
const median = (sorted) => (sorted.length ? sorted[Math.floor(sorted.length / 2)] : null);
const domainOf = (url) => {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
const dateOf = (iso) => String(iso || '').slice(0, 10);

/** Verdict rule (fixed, unit-tested): share of 18개월+ old articles among dated alive citations. */
export function verdictOf({ old, dated }) {
  if (!dated || dated < 3) return { key: 'unknown', label: '판정 보류' };
  const pct = (old / dated) * 100;
  if (pct >= 30) return { key: 'expired', label: '상함 경보' };
  if (pct >= 10) return { key: 'caution', label: '주의' };
  return { key: 'fresh', label: '신선' };
}

export const SAMPLE_SLUGS = ['ecommerce-best-general-2', 'financial-investing-best-general-2', 'ai-image-generation-tools-ko'];
export const SAMPLE_CHIPS = [
  { slug: 'ecommerce-best-general-2', label: '중고거래 앱' },
  { slug: 'financial-investing-best-general-2', label: '주식 초보 증권사' },
  { slug: 'ai-image-generation-tools-ko', label: 'AI 이미지 도구' },
];
export const DEFAULT_SLUG = 'ecommerce-best-general-2';

export function computeStamps({ audit, questionsDocs, questionIndex, auditDetails }) {
  const results = audit.results || {};
  const checkedAt = audit.checkedAt || null;

  // URL → citing model names, URL → citing questions (from the real GenRank.com API v2 responses)
  const modelName = {};
  const urlModels = new Map();
  const urlQuestions = new Map();
  for (const doc of questionsDocs) {
    for (const q of doc.questions || []) {
      for (const m of q.models || []) modelName[m.model_id] = m.name;
    }
  }
  for (const doc of questionsDocs) {
    for (const q of doc.questions || []) {
      for (const r of q.responses || []) {
        for (const c of r.citations || []) {
          if (!c || typeof c.url !== 'string') continue;
          if (!urlModels.has(c.url)) urlModels.set(c.url, new Set());
          urlModels.get(c.url).add(modelName[r.model_id] || r.model_id);
          if (!urlQuestions.has(c.url)) urlQuestions.set(c.url, new Set());
          urlQuestions.get(c.url).add(q.slug);
        }
      }
    }
  }

  const isDatedAlive = (r) => r && r.status === 'alive' && (r.freshness === 'fresh' || r.freshness === 'caution' || r.freshness === 'old');

  // ── 전체 · 모델별: 인용 반감기(나이 중앙값)와 최고령 좀비 인용 ──
  const allDated = Object.values(results).filter(isDatedAlive);
  const allAges = allDated.map((r) => r.ageDays).sort((a, b) => a - b);
  const overall = {
    dated: allDated.length,
    old: allDated.filter((r) => r.freshness === 'old').length,
    oldPct: round1((allDated.filter((r) => r.freshness === 'old').length / allDated.length) * 100),
    halfLifeDays: median(allAges),
    p25Days: allAges[Math.floor(allAges.length * 0.25)] ?? null,
    p75Days: allAges[Math.floor(allAges.length * 0.75)] ?? null,
    measured: audit.totals?.measured ?? null,
    week_start: audit.source?.week_start || questionIndex.week_start || null,
    checkedAt,
  };

  // per-model url sets
  const perModel = new Map();
  for (const [url, models] of urlModels) {
    for (const m of models) {
      if (!perModel.has(m)) perModel.set(m, new Set());
      perModel.get(m).add(url);
    }
  }
  const models = [];
  for (const [name, urls] of perModel) {
    const recs = [...urls].map((u) => results[u]).filter(isDatedAlive);
    const ages = recs.map((r) => r.ageDays).sort((a, b) => a - b);
    const old = recs.filter((r) => r.freshness === 'old').length;
    models.push({
      name,
      dated: recs.length,
      old,
      oldPct: round1((old / recs.length) * 100),
      halfLifeDays: median(ages),
      avgAgeDays: recs.length ? Math.round(ages.reduce((s, x) => s + x, 0) / ages.length) : null,
    });
  }
  models.sort((a, b) => b.halfLifeDays - a.halfLifeDays);
  overall.models = models;

  // 좀비 인용 TOP 5 — 가장 오래된 18개월+ 옛 글 (실제 HTTP 생존 + 날짜 확인 + AI가 아직 인용)
  const zombies = allDated
    .filter((r) => r.freshness === 'old')
    .sort((a, b) => b.ageDays - a.ageDays)
    .slice(0, 5)
    .map((r) => {
      const qSlugs = [...(urlQuestions.get(r.url) || [])];
      return {
        url: r.url,
        domain: domainOf(r.url),
        ageDays: r.ageDays,
        effectiveDate: dateOf(r.effectiveDate),
        pageTitle: r.pageTitle || '',
        models: [...(urlModels.get(r.url) || [])],
        questionSlug: qSlugs[0] || null,
        questionSlugs: qSlugs,
        dateBasis: r.dateBasis || null,
        httpCode: r.httpCode ?? null,
      };
    });
  overall.zombies = zombies;
  overall.oldestZombie = zombies[0] || null;

  // ── 질문별 스티커 166개 ──
  const questionUrls = new Map();
  for (const detail of auditDetails || []) {
    for (const q of detail.questions || []) questionUrls.set(q.slug, q.urls || []);
  }
  const questions = {};
  let expired = 0;
  let caution = 0;
  let fresh = 0;
  let unknown = 0;
  for (const qi of questionIndex.questions || []) {
    const urls = questionUrls.get(qi.slug) || [];
    const recs = urls.map((u) => results[u]).filter(Boolean);
    const alive = recs.filter((r) => r.status === 'alive');
    const datedAlive = alive.filter((r) => r.freshness !== 'unknown');
    const ages = datedAlive.map((r) => r.ageDays).sort((a, b) => a - b);
    const freshN = datedAlive.filter((r) => r.freshness === 'fresh').length;
    const cautionN = datedAlive.filter((r) => r.freshness === 'caution').length;
    const oldN = datedAlive.filter((r) => r.freshness === 'old').length;
    const unknownN = alive.length - datedAlive.length;
    const v = verdictOf({ old: oldN, dated: datedAlive.length });
    if (v.key === 'expired') expired += 1;
    else if (v.key === 'caution') caution += 1;
    else if (v.key === 'fresh') fresh += 1;
    else unknown += 1;
    const oldestRec = datedAlive.length ? [...datedAlive].sort((a, b) => b.ageDays - a.ageDays)[0] : null;
    const oldest = oldestRec
      ? {
          url: oldestRec.url,
          domain: domainOf(oldestRec.url),
          ageDays: oldestRec.ageDays,
          effectiveDate: dateOf(oldestRec.effectiveDate),
          pageTitle: oldestRec.pageTitle || '',
          models: [...(urlModels.get(oldestRec.url) || [])],
          httpCode: oldestRec.httpCode ?? null,
        }
      : null;
    questions[qi.slug] = {
      slug: qi.slug,
      text: qi.questionText,
      categoryKey: qi.categoryKey,
      categoryName: qi.categoryName,
      measured: recs.filter((r) => !r.excluded).length,
      alive: alive.length,
      dated: datedAlive.length,
      fresh: freshN,
      caution: cautionN,
      old: oldN,
      unknown: unknownN,
      oldPct: datedAlive.length ? round1((oldN / datedAlive.length) * 100) : 0,
      halfLifeDays: median(ages),
      avgAgeDays: ages.length ? Math.round(ages.reduce((s, x) => s + x, 0) / ages.length) : null,
      verdict: v.key,
      verdictLabel: v.label,
      oldest,
      genrankUrl: `https://www.genrank.com/ko-kr/q/${qi.slug}`,
      path: `/q/${qi.slug}/`,
    };
  }

  return {
    generatedAt: new Date().toISOString(),
    script: STAMP_SCRIPT,
    command: STAMP_COMMAND,
    source: 'GenRank.com API v2 주간 응답(질문 168항목 × AI 6곳) + GeoScope 실제 HTTP 검진 4,428건 (측정 주 2026-12-20 · 실측 2026-12-23)',
    week_start: overall.week_start,
    checkedAt,
    defaultSlug: DEFAULT_SLUG,
    samples: SAMPLE_SLUGS,
    sampleChips: SAMPLE_CHIPS,
    overall,
    counts: { expired, caution, fresh, unknown, total: Object.keys(questions).length },
    questions,
  };
}

function main() {
  const audit = readJson(path.join(DATA, 'citation-audit.json'));
  const questionIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
  const questionsDir = path.join(DATA, 'questions');
  const questionsDocs = fs
    .readdirSync(questionsDir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => readJson(path.join(questionsDir, f)));
  const categoryKeys = (readJson(path.join(DATA, 'audit/categories-index.json')).categories || []).map((c) => c.key);
  const auditDetails = categoryKeys.map((k) => readJson(path.join(DATA, 'audit', `${k}.json`)));
  const out = computeStamps({ audit, questionsDocs, questionIndex, auditDetails });
  const dest = path.join(DATA, 'audit/stamps.json');
  fs.writeFileSync(dest, JSON.stringify(out, null, 2) + '\n');
  console.log(`Wrote ${path.relative(ROOT, dest)} — ${out.counts.total} stamps (상함 ${out.counts.expired} · 주의 ${out.counts.caution} · 신선 ${out.counts.fresh})`);
  console.log(`  인용 반감기 D-${out.overall.halfLifeDays} · 18개월+ ${out.overall.oldPct}% · 최고령 좀비 인용 D-${out.overall.oldestZombie?.ageDays} (${out.overall.oldestZombie?.effectiveDate})`);
  for (const m of out.overall.models) console.log(`  [${m.name}] 반감기 D-${m.halfLifeDays} · 18개월+ ${m.oldPct}% · ${m.dated}건`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
