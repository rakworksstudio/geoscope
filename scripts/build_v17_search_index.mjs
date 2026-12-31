#!/usr/bin/env node
// GeoScope v17 — build the compact command-palette / receipt index from the measured audit.
//
// Why: the ⌘K palette must search all 166 questions, 72 brands and 42 categories on any route
// without loading the 416 kB brand-index or the 440 kB opportunities snapshot on first paint.
// Every value here is copied verbatim from the audit files — nothing is estimated or invented.
//
// Reads:
//   public/data/audit/questions-index.json
//   public/data/audit/categories-index.json
//   public/data/audit/opportunities.json   (gap / difficulty per question)
//   public/data/audit/brand-index.json     (listed domains only)
// Writes:
//   public/data/audit/search-index.json    (~30 kB)
//
// Deterministic: generatedAt = the audit's checkedAt, no build timestamp.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AUDIT = path.join(ROOT, 'public/data/audit');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

export function buildSearchIndex({ questionsIndex, categoriesIndex, opportunities, brandIndex }) {
  const gapBySlug = new Map((opportunities.questions || []).map((q) => [q.slug, q]));
  const questions = (questionsIndex.questions || []).map((q) => {
    const g = gapBySlug.get(q.slug) || {};
    return {
      slug: q.slug,
      text: q.questionText,
      categoryKey: q.categoryKey,
      categoryName: q.categoryName,
      group: q.group || g.group || '',
      gap: typeof g.gap === 'number' ? g.gap : null,
      gapPctText: g.gapPctText || null,
      difficultyKey: g.difficulty?.key || null,
      difficultyLabel: g.difficulty?.label || null,
      dead: typeof g.dead === 'number' ? g.dead : null,
      err5xx: typeof g.err5xx === 'number' ? g.err5xx : null,
      old: typeof g.old === 'number' ? g.old : null,
      domains: typeof g.domains === 'number' ? g.domains : null,
      aiCount: typeof g.aiCount === 'number' ? g.aiCount : null,
    };
  });
  const brands = (brandIndex.brands || [])
    .map((b) => ({ domain: b.domain, mentions: b.mentions, questionCount: b.questionCount }))
    .sort((a, b) => b.mentions - a.mentions || a.domain.localeCompare(b.domain));
  const categories = (categoriesIndex.categories || []).map((c) => ({
    key: c.key,
    name: c.name_ko,
    en: c.name_en,
    group: c.group,
    questionCount: c.questionCount,
  }));
  return {
    generatedAt: opportunities.checkedAt || questionsIndex.checkedAt || null,
    week_start: opportunities.week_start || questionsIndex.week_start || null,
    source: 'GenRank.com API v2 · GeoScope 실제 HTTP 검진',
    counts: { questions: questions.length, brands: brands.length, categories: categories.length },
    questions,
    brands,
    categories,
  };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const idx = buildSearchIndex({
    questionsIndex: readJson(path.join(AUDIT, 'questions-index.json')),
    categoriesIndex: readJson(path.join(AUDIT, 'categories-index.json')),
    opportunities: readJson(path.join(AUDIT, 'opportunities.json')),
    brandIndex: readJson(path.join(AUDIT, 'brand-index.json')),
  });
  const outPath = path.join(AUDIT, 'search-index.json');
  fs.writeFileSync(outPath, JSON.stringify(idx) + '\n');
  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(
    `search-index.json: ${idx.counts.questions} questions · ${idx.counts.brands} brands · ${idx.counts.categories} categories · ${kb} kB (week ${idx.week_start})`,
  );
}
