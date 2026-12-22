#!/usr/bin/env node
// GeoScope v9 — 주간 브리핑(홈 결론·카테고리 카드)을 스냅샷에서 미리 계산해 public/data/briefing.json에 저장합니다.
// npm run build 의 prebuild 단계에서 자동 실행됩니다(API 키 불필요, 네트워크 없음).
// 모든 값은 public/data/*.json 의 GenRank.com API v2 원문 수치와 GeoScope 규칙(src/lib/decision.js)으로만 만듭니다.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { matrixAnalytics, citationsAnalytics, momentumAnalytics } from '../src/lib/metrics.js';
import { buildCategoryDecision, summarizeBriefing, buildHighlightDecision } from '../src/lib/decision.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

const meta = readJson(path.join(DATA, 'meta.json'));
const sources = readJson(path.join(DATA, 'sources.json'));
const qIndex = readJson(path.join(DATA, 'questions_index.json'));
const indexDoc = readJson(path.join(DATA, 'index.json'));

const qBySlug = new Map();
for (const cat of qIndex.categories || []) {
  for (const q of cat.questions || []) qBySlug.set(q.slug, q);
}
// 응답의 인용 도메인 유형(type)까지 알아야 기고·제휴/직접 발행을 정확히 가릅니다.
const qFullBySlug = new Map();
for (const h of qIndex.highlights || []) {
  const p = path.join(DATA, 'questions', `${h.key}.json`);
  if (!fs.existsSync(p)) continue;
  const doc = readJson(p);
  for (const q of doc.questions || []) qFullBySlug.set(q.slug, q);
}

const categories = [];
for (const c of meta.curated || []) {
  const snapPath = path.join(DATA, 'categories', `${c.key}.json`);
  if (!fs.existsSync(snapPath)) continue;
  const snap = readJson(snapPath);
  const matrix = matrixAnalytics(snap);
  const citations = citationsAnalytics(snap, sources);
  const momentum = momentumAnalytics(snap);
  const d = buildCategoryDecision({ snap, matrix, citations, momentum });
  const idx = (indexDoc.categories || []).find((x) => x.key === c.key);
  categories.push({
    key: c.key,
    group: c.group,
    name_ko: c.name_ko,
    name_en: c.name_en,
    brands: idx?.brands ?? c.brands ?? null,
    questions: idx?.questions ?? c.questions ?? null,
    leaders: (idx?.leaders || []).slice(0, 3).map((l) => l.name),
    status: d.status,
    statusLabel: d.statusLabel,
    consensus: d.consensus.score,
    consensusText: d.consensus.text,
    leader: d.leader,
    distinctLeaders: d.distinctLeaders,
    divergent: d.divergent,
    source: d.source
      ? {
          domain: d.source.domain,
          share: d.source.share,
          citeModels: d.source.citeModels,
          actionTag: d.source.actionTag,
          actionKey: d.source.actionKey,
          content: d.source.content,
          typeLabel: d.source.typeLabel,
        }
      : null,
    hhi: d.hhi,
    top3Share: d.top3Share,
    short: d.short,
    sentence: d.sentence,
  });
}

const summary = summarizeBriefing(categories.map((c) => ({ status: c.status, source: c.source })));
summary.questions = qIndex.totals?.questions ?? 60;
summary.highlightCount = (qIndex.highlights || []).length;

const highlights = (qIndex.highlights || []).map((h) => {
  const q = qFullBySlug.get(h.question_slug) || qBySlug.get(h.question_slug);
  const d = buildHighlightDecision({ highlight: h, question: q, weekStart: qIndex.week_start || meta.latest_week_start });
  return {
    type: h.type,
    type_label: h.type_label,
    kicker: h.kicker,
    key: h.key,
    category_name: h.category_name,
    group: h.group,
    question_slug: h.question_slug,
    question_text: h.question_text,
    headline: h.headline,
    metric: h.metric,
    metric_unit: h.metric_unit,
    metric_label: h.metric_label,
    detail: h.detail,
    decision: {
      sentence: d.sentence,
      cardAction: d.cardAction,
      actionLine: d.actionLine,
      domain: d.domain,
      content: d.content,
      actionTag: d.actionTag,
      actionKey: d.actionKey,
      deadline: d.deadline,
      facts: d.facts,
      metrics: d.metrics,
      tone: d.tone,
      label: d.label,
    },
  };
});

const leadHl = highlights.find((h) => h.type === 'split') || highlights[0] || null;

const out = {
  // 스냅샷 시각으로 고정 — 빌드마다 파일이 바뀌어 git이 더러워지지 않게(결정적 빌드).
  generated_at: meta.generated_at || null,
  week_start: meta.latest_week_start,
  methodology_version: meta.methodology_version,
  source: meta.source,
  note:
    'week_start·methodology_version·원시 수치는 GenRank.com API v2 스냅샷 원문이며, status·sentence·summary는 GeoScope가 원시 카운트에 규칙(src/lib/decision.js)을 적용해 계산한 값입니다.',
  summary,
  lead: leadHl,
  highlights,
  categories,
};

const dest = path.join(DATA, 'briefing.json');
fs.writeFileSync(dest, `${JSON.stringify(out, null, 2)}\n`);

// v9.1 — 카테고리 페이지용 가벼운 원문 백데이터 목록(questions_manifest.json).
// 전체 questions_index.json은 질문별 stats로 커서, 페이지마다 받지 않도록 목록만 따로 둡니다.
const qManifest = {
  generated_at: qIndex.generated_at || null,
  week_start: qIndex.week_start || meta.latest_week_start,
  methodology_version: qIndex.methodology_version || meta.methodology_version,
  source: qIndex.source,
  totals: qIndex.totals,
  categories: (qIndex.categories || []).map((c) => ({
    key: c.key,
    group: c.group,
    name_ko: c.name_ko,
    name_en: c.name_en,
    question_count: c.question_count,
    has_backdata: true,
  })),
};
const manifestDest = path.join(DATA, 'questions_manifest.json');
fs.writeFileSync(manifestDest, `${JSON.stringify(qManifest)}\n`);
console.log(
  `briefing.json: ${categories.length} categories · ${summary.line} · lead=${leadHl ? leadHl.type + ' ' + leadHl.key : 'none'} (${(fs.statSync(dest).size / 1024).toFixed(1)} kB) · questions_manifest.json: ${qManifest.categories.length} categories (${(fs.statSync(manifestDest).size / 1024).toFixed(1)} kB)`,
);
