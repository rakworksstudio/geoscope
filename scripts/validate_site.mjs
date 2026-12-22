#!/usr/bin/env node
// Post-build validation for GeoScope (no external dependencies).
// Checks the dist/ output, the static snapshot, and that no API key leaked into the repo.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { questionVerdictCode } from '../src/lib/decision.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const errors = [];
const warnings = [];
const ok = [];
const CACHE_LABEL = 'Cache-Control public, s-maxage=86400, stale-while-revalidate=604800';

const read = (p) => fs.readFileSync(p, 'utf8');
const exists = (p) => fs.existsSync(p);

// 1) Build output
if (!exists(DIST)) {
  console.error('dist/ not found — run `npm run build` first.');
  process.exit(1);
}
const html = read(path.join(DIST, 'index.html'));
if (!/src="\.\/assets\//.test(html)) errors.push('dist/index.html does not reference ./assets/ (relative base broken)');
else ok.push('index.html uses relative ./assets/ paths (GitHub Pages subpath safe)');
if (!/href="\.\/favicon\.svg"/.test(html)) errors.push('dist/index.html favicon is not relative');
if (!/lang="ko"/.test(html)) errors.push('dist/index.html lang is not ko');
if (/https?:\/\/[^"']+\.js/.test(html)) warnings.push('index.html loads a remote script');

const assetFiles = fs.readdirSync(path.join(DIST, 'assets'));
const jsFile = assetFiles.find((f) => f.endsWith('.js'));
const cssFile = assetFiles.find((f) => f.endsWith('.css'));
if (!jsFile || !cssFile) errors.push('dist/assets missing js or css bundle');
else {
  const js = read(path.join(DIST, 'assets', jsFile));
  const css = read(path.join(DIST, 'assets', cssFile));
  ok.push(`bundle: ${jsFile} (${(js.length / 1024).toFixed(1)} kB), ${cssFile} (${(css.length / 1024).toFixed(1)} kB)`);
  if (/sourceMappingURL/.test(js) || /sourceMappingURL/.test(css)) warnings.push('unexpected source map reference');
  for (const needle of ['GenRank.com', '측정 주', '출처', 'AI끼리 의견 일치', '출처 쏠림', '원문 백데이터', '이번 주 AI 답변에서 드러난 기회', '원문 답변 대질 카드', '실시간 API', '핵심 출처 집중', '의견 갈림 (기회)', 'X-GenRank-Api-Key', '/api/genrank', 'geoscope-genrank-proxy', '실전 액션팩', '한국 vs 글로벌 AI 갭', '성적표 이미지 저장 (PNG)', '요약 링크·텍스트 복사', '언어별 표기 차이', '판정 기준 보기', '실제 견적 아님', 'GeoScope 규칙 판정' ] ) {
    if (!js.includes(needle)) errors.push(`bundle is missing expected string: ${needle}`);
  }
  for (const needle of ['.heat-cell', '.rx-card', '.live-chip', '.live-drawer']) {
    if (!css.includes(needle)) warnings.push(`css missing marker: ${needle}`);
  }
  for (const needle of ['.report-sheet', '.gg-cards', '.sc-canvas', '.ap-md']) {
    if (!css.includes(needle)) warnings.push(`css missing v5 marker: ${needle}`);
  }
  // The snapshot week must come from data/*.json, never be hard-coded in the bundle.
  if (/2026-12-\d{2}/.test(js)) warnings.push('bundle contains a hard-coded 2026-12 week string');
  // v4 framing: aggressive/old phrasing must not survive in the shipped copy.
  for (const banned of ['베끼', '베낀', '돈 태우', '가로채', '소수 독점', '한쪽 쏠림', '떠받칩니다']) {
    if (js.includes(banned)) errors.push(`bundle still contains aggressive/old copy: ${banned}`);
  }
  // v4 live mode: the bundle may reference GenRank.com API v2 for direct-key fallback, but
  // it must call the proxy by default and must never embed a key-shaped string.
  if (/grk_[A-Za-z0-9_-]{8,}/.test(js)) errors.push('bundle contains a key-shaped secret');
  if (!/api\/genrank/.test(js)) errors.push('bundle does not reference /api/genrank proxy');
}

// 1b) Serverless proxy modules (Cloudflare Worker + Vercel Edge Function) + shared core
const proxyFiles = ['shared/genrank-proxy.js', 'worker/index.js', 'worker/wrangler.toml', 'api/genrank.js'];
for (const f of proxyFiles) {
  if (!exists(path.join(ROOT, f))) errors.push(`proxy file missing: ${f}`);
}
if (exists(path.join(ROOT, 'shared/genrank-proxy.js'))) {
  const core = read(path.join(ROOT, 'shared/genrank-proxy.js'));
  for (const needle of ['s-maxage=86400', 'stale-while-revalidate=604800', 'ALLOWED_ROUTES', 'isAllowedPath', 'GENRANK_API_KEY', 'X-GenRank-Api-Key', 'PATH_NOT_ALLOWED', 'METHOD_NOT_ALLOWED', 'SERVER_NOT_CONFIGURED', 'Cache-Control', 'inflightUpstream', 'staleResponse', 'RATE_LIMITED']) {
    if (!core.includes(needle)) errors.push(`shared/genrank-proxy.js missing: ${needle}`);
  }
}
if (exists(path.join(ROOT, 'worker/index.js')) && !read(path.join(ROOT, 'worker/index.js')).includes('handleProxyRequest')) {
  errors.push('worker/index.js does not delegate to handleProxyRequest');
}
if (exists(path.join(ROOT, 'api/genrank.js'))) {
  const vercel = read(path.join(ROOT, 'api/genrank.js'));
  if (!vercel.includes('handleProxyRequest') || !vercel.includes("runtime: 'edge'")) errors.push('api/genrank.js is not a Vercel edge handler using handleProxyRequest');
}
if (proxyFiles.every((f) => exists(path.join(ROOT, f)))) ok.push(`proxy modules: ${proxyFiles.join(', ')} (GET whitelist · GENRANK_API_KEY · ${CACHE_LABEL})`);

// 2) Snapshot in dist/data
const dataDir = path.join(DIST, 'data');
for (const f of ['meta.json', 'index.json', 'models.json', 'sources.json', 'brands.json']) {
  if (!exists(path.join(dataDir, f))) {
    errors.push(`dist/data/${f} missing`);
    continue;
  }
  try {
    JSON.parse(read(path.join(dataDir, f)));
  } catch (e) {
    errors.push(`dist/data/${f} is not valid JSON: ${e.message}`);
  }
}
const meta = JSON.parse(read(path.join(dataDir, 'meta.json')));
const index = JSON.parse(read(path.join(dataDir, 'index.json')));
const models = JSON.parse(read(path.join(dataDir, 'models.json')));
const brands = JSON.parse(read(path.join(dataDir, 'brands.json')));
if (index.total !== 622 || index.categories.length !== 622) errors.push(`index.json: expected 622 categories, got ${index.categories.length}`);
else ok.push(`index.json: ${index.categories.length} Korean categories`);
if (models.models.length !== 6) errors.push(`models.json: expected 6 surfaces, got ${models.models.length}`);
else ok.push(`models.json: ${models.models.length} AI surfaces (${models.models.map((m) => m.name).join(', ')})`);
if (meta.synced_category_count !== meta.curated.length) errors.push('meta.json: curated count mismatch');
let snapOk = 0;
for (const c of meta.curated) {
  const p = path.join(dataDir, 'categories', `${c.key}.json`);
  if (!exists(p)) {
    errors.push(`snapshot missing for curated key ${c.key}`);
    continue;
  }
  try {
    const snap = JSON.parse(read(p));
    const docs = snap.documents || {};
    if (!['rankings', 'matrix', 'citations', 'history', 'graph'].every((k) => docs[k])) {
      errors.push(`${c.key}: snapshot missing one of the five documents`);
      continue;
    }
    if (snap.week_start !== meta.latest_week_start) warnings.push(`${c.key}: week ${snap.week_start} != latest ${meta.latest_week_start}`);
    snapOk += 1;
  } catch (e) {
    errors.push(`${c.key}: invalid JSON (${e.message})`);
  }
}
ok.push(`category snapshots: ${snapOk}/${meta.curated.length} present, week ${meta.latest_week_start}, methodology v${meta.methodology_version}`);
ok.push(`brands.json: ${brands.count} searchable brands`);

// 2a) v9 briefing.json — 홈 "이번 주 결론"·카테고리 카드 요약 (scripts/build_briefing.mjs가 스냅샷에서 미리 계산)
const briefPath = path.join(dataDir, 'briefing.json');
if (!exists(briefPath)) {
  errors.push('dist/data/briefing.json missing — run npm run briefing (or npm run build)');
} else {
  try {
    const br = JSON.parse(read(briefPath));
    if (br.week_start !== meta.latest_week_start) errors.push(`briefing: week ${br.week_start} != latest ${meta.latest_week_start}`);
    if ((br.categories || []).length !== meta.curated.length) errors.push(`briefing: expected ${meta.curated.length} categories, got ${(br.categories || []).length}`);
    if (!br.summary || !br.summary.line) errors.push('briefing: summary.line missing');
    if (!br.lead?.decision?.sentence) errors.push('briefing: lead decision sentence missing');
    if ((br.highlights || []).length !== 3) errors.push(`briefing: expected 3 highlights, got ${(br.highlights || []).length}`);
    const badStatus = (br.categories || []).filter((c) => !['gap', 'edge', 'hold'].includes(c.status));
    if (badStatus.length) errors.push(`briefing: ${badStatus.length} categories with invalid status`);
    const noSentence = (br.categories || []).filter((c) => !c.sentence || !c.short);
    if (noSentence.length) errors.push(`briefing: ${noSentence.length} categories without decision sentence`);
    if (errors.every((e) => !e.startsWith('briefing'))) {
      ok.push(`briefing.json: ${br.categories.length} category decisions (${br.summary.gap} 빈틈 · ${br.summary.edge} 틈 · ${br.summary.hold} 굳어진 판) · lead ${br.lead.type}`);
    }
  } catch (e) {
    errors.push(`briefing.json invalid: ${e.message}`);
  }
}

// 2b) Raw-answer backdata snapshot (v3): questions_index.json + curated category files × ≤4 questions × 6 AI responses
const qIndexPath = path.join(dataDir, 'questions_index.json');
if (!exists(qIndexPath)) {
  errors.push('dist/data/questions_index.json missing');
} else {
  try {
    const qi = JSON.parse(read(qIndexPath));
    const VERDICTS = new Set(['agreed', 'split', 'concentrated']);
    const curatedKeys = (meta.curated || []).map((c) => c.key);
    const expectedCats = curatedKeys.length;
    if (qi.week_start !== meta.latest_week_start) errors.push(`questions_index: week ${qi.week_start} != latest ${meta.latest_week_start}`);
    if ((qi.categories || []).length !== expectedCats) errors.push(`questions_index: expected ${expectedCats} curated categories, got ${(qi.categories || []).length}`);
    const keysInIndex = new Set((qi.categories || []).map((c) => c.key));
    const missingRaw = curatedKeys.filter((k) => !keysInIndex.has(k));
    if (missingRaw.length) errors.push(`questions_index: ${missingRaw.length} curated categories without raw answers (${missingRaw.slice(0, 5).join(', ')})`);
    if ((qi.highlights || []).length !== 3) errors.push(`questions_index: expected 3 highlights, got ${(qi.highlights || []).length}`);
    const slugsByKey = new Map();
    let qFilesOk = 0;
    let qQuestions = 0;
    let qResponses = 0;
    let qCitations = 0;
    let qVerdictMismatch = 0;
    for (const c of qi.categories || []) {
      const p = path.join(dataDir, 'questions', `${c.key}.json`);
      if (!exists(p)) {
        errors.push(`questions snapshot missing for ${c.key}`);
        continue;
      }
      const doc = JSON.parse(read(p));
      if (doc.key !== c.key) errors.push(`${c.key}: key mismatch in questions snapshot`);
      if (doc.week_start !== meta.latest_week_start) errors.push(`${c.key}: questions week ${doc.week_start} != ${meta.latest_week_start}`);
      if (!((doc.questions || []).length >= 1 && (doc.questions || []).length <= 4)) errors.push(`${c.key}: expected 1~4 questions, got ${(doc.questions || []).length}`);
      slugsByKey.set(c.key, new Set());
      for (const q of doc.questions || []) {
        qQuestions += 1;
        slugsByKey.get(c.key).add(q.slug);
        if (!q.slug || !q.text) errors.push(`${c.key}: question missing slug/text`);
        if (!q.stats || !q.verdict || !VERDICTS.has(q.verdict.code)) errors.push(`${c.key}/${q.slug}: missing stats or invalid verdict`);
        else {
          // 정적 verdict(Python sync_questions.py 계산)가 웹 판정 규칙(DECISION_RULES)과 같은지 대조.
          const expectedCode = questionVerdictCode(q.stats);
          if (expectedCode !== q.verdict.code) {
            qVerdictMismatch += 1;
            errors.push(`${c.key}/${q.slug}: stored verdict ${q.verdict.code} != DECISION_RULES ${expectedCode}`);
          }
        }
        const responses = q.responses || [];
        if (responses.length !== 6) errors.push(`${c.key}/${q.slug}: expected 6 AI responses, got ${responses.length}`);
        const modelIds = new Set(responses.map((r) => r.model_id));
        if (modelIds.size !== 6) errors.push(`${c.key}/${q.slug}: duplicate/missing model ids`);
        let citesInQ = 0;
        for (const r of responses) {
          const okText = typeof r.response_text === 'string' && r.response_text.trim().length > 0;
          if (r.status === 'ok' && !okText) errors.push(`${c.key}/${q.slug}/${r.model_id}: ok response without text`);
          if (okText) qResponses += 1;
          const cites = r.citations || [];
          citesInQ += cites.length;
          qCitations += cites.length;
          for (const cit of cites) {
            if (!/^https?:\/\//.test(cit.url || '')) errors.push(`${c.key}/${q.slug}: invalid citation url`);
          }
          for (const e of r.entities || []) {
            if (!e.name) errors.push(`${c.key}/${q.slug}: entity without name`);
          }
        }
        if (citesInQ === 0) errors.push(`${c.key}/${q.slug}: no citation urls`);
      }
      qFilesOk += 1;
    }
    if ((qi.totals?.questions ?? 0) !== qQuestions) errors.push(`questions_index: totals.questions ${qi.totals?.questions} != ${qQuestions}`);
    if ((qi.totals?.categories ?? 0) !== (qi.categories || []).length) errors.push(`questions_index: totals.categories ${qi.totals?.categories} != ${(qi.categories || []).length}`);
    for (const h of qi.highlights || []) {
      for (const f of ['type', 'type_label', 'key', 'category_name', 'question_slug', 'question_text', 'headline', 'metric', 'detail']) {
        if (!h[f]) errors.push(`highlight(${h.type || '?'}): missing ${f}`);
      }
      if (!slugsByKey.get(h.key)?.has(h.question_slug)) errors.push(`highlight(${h.type}): ${h.key}/${h.question_slug} not in question snapshot`);
    }
    if (qFilesOk === expectedCats && (qi.highlights || []).length === 3) {
      ok.push(
        `questions snapshot: ${qFilesOk}/${expectedCats} curated categories, ${qQuestions} questions, ${qResponses} verbatim AI responses, ${qCitations} citations, 3 highlights (${(qi.highlights || []).map((h) => h.type_label).join('·')}) · verdict rule ${qVerdictMismatch} mismatch`,
      );
    }

    // 2b-1) light manifest used by category pages (must mirror questions_index)
    const qmPath = path.join(dataDir, 'questions_manifest.json');
    if (!exists(qmPath)) {
      errors.push('dist/data/questions_manifest.json missing — run npm run briefing/build');
    } else {
      const qm = JSON.parse(read(qmPath));
      if (qm.week_start !== qi.week_start) errors.push('questions_manifest: week mismatch with questions_index');
      if ((qm.categories || []).length !== (qi.categories || []).length) errors.push('questions_manifest: category count mismatch');
      if (JSON.stringify(qm.totals) !== JSON.stringify(qi.totals)) errors.push('questions_manifest: totals mismatch');
      if (errors.every((e) => !e.startsWith('questions_manifest'))) {
        ok.push(`questions_manifest.json: ${qm.categories.length} categories · ${(qm.categories.reduce((a, c) => a + (c.question_count || 0), 0))} questions (${(fs.statSync(qmPath).size / 1024).toFixed(1)} kB)`);
      }
    }
  } catch (e) {
    errors.push(`questions_index.json invalid: ${e.message}`);
  }
}

// 2c) v5 global (language=en) comparison snapshot: global_index.json + global/{key}.json
const giPath = path.join(dataDir, 'global_index.json');
if (!exists(giPath)) {
  errors.push('dist/data/global_index.json missing');
} else {
  try {
    const gi = JSON.parse(read(giPath));
    const cats = gi.categories || [];
    if (gi.language !== 'en') errors.push('global_index: language != en');
    if (gi.count !== cats.length) errors.push('global_index: count mismatch');
    if (cats.length < 10 || cats.length > 15) errors.push(`global_index: expected 10~15 categories, got ${cats.length}`);
    let gOk = 0;
    for (const c of cats) {
      const p = path.join(dataDir, 'global', `${c.key}.json`);
      if (!exists(p)) {
        errors.push(`global snapshot missing: global/${c.key}.json`);
        continue;
      }
      const doc = JSON.parse(read(p));
      const docs = doc.documents || {};
      if (doc.language !== 'en' || docs.rankings?.meta?.language !== 'en') {
        errors.push(`global/${c.key}: not an English-index (language=en) document`);
        continue;
      }
      if (!Array.isArray(docs.rankings?.rankings) || docs.rankings.rankings.length !== 20) {
        errors.push(`global/${c.key}: expected 20 rankings`);
        continue;
      }
      if (!Array.isArray(docs.matrix?.surfaces) || docs.matrix.surfaces.length !== 6 || !Array.isArray(docs.matrix?.rows)) {
        errors.push(`global/${c.key}: matrix missing 6 surfaces or rows`);
        continue;
      }
      if (JSON.stringify((c.top5 || []).map((r) => r.name)) !== JSON.stringify(docs.rankings.rankings.slice(0, 5).map((r) => r.name))) {
        errors.push(`global_index/${c.key}: top5 summary differs from global/${c.key}.json`);
        continue;
      }
      gOk += 1;
    }
    if (gOk === cats.length) {
      ok.push(`global snapshot: ${gOk}/${cats.length} categories (language=en, week ${gi.latest_week_start}, methodology v${gi.methodology_version}, 20 rankings + 6-AI matrix each)`);
    }
  } catch (e) {
    errors.push(`global_index.json invalid: ${e.message}`);
  }
}

// 3) Secret hygiene: no key value or key-shaped string inside repo files
const keyValue = process.env.GENRANK_API_KEY || '';
const scanDirs = ['src', 'public', 'scripts', 'shared', 'worker', 'api', 'index.html', 'package.json', 'vite.config.js', 'README.md', '.github'].map((p) => path.join(ROOT, p));
const textExt = /\.(js|jsx|mjs|cjs|json|md|py|ya?ml|html|css|txt|sh)$/i;
let scanned = 0;
function walk(p) {
  if (!exists(p)) return;
  const st = fs.statSync(p);
  if (st.isDirectory()) {
    for (const name of fs.readdirSync(p)) {
      if (name === 'node_modules' || name === '.git') continue;
      walk(path.join(p, name));
    }
    return;
  }
  if (!textExt.test(p)) return;
  const body = read(p);
  scanned += 1;
  if (/grk_[A-Za-z0-9_-]{8,}/.test(body)) errors.push(`key-shaped secret found in ${path.relative(ROOT, p)}`);
  if (keyValue && keyValue.length > 8 && body.includes(keyValue)) errors.push(`live GENRANK_API_KEY value found in ${path.relative(ROOT, p)}`);
  if (/GENRANK_API_KEY\s*=\s*['"][^'"]+['"]/.test(body)) errors.push(`hard-coded GENRANK_API_KEY assignment in ${path.relative(ROOT, p)}`);
}
for (const d of scanDirs) walk(d);
ok.push(`secret scan: ${scanned} text files, no key-shaped strings or API key values`);

// 4) .env must not exist, raw/ should stay out of the repository (gitignore)
if (exists(path.join(ROOT, '.env'))) errors.push('.env file exists in repo root');
const gitignore = exists(path.join(ROOT, '.gitignore')) ? read(path.join(ROOT, '.gitignore')) : '';
for (const must of ['node_modules/', 'dist/', 'raw/', '.env']) {
  if (!gitignore.includes(must)) warnings.push(`.gitignore missing ${must}`);
}

console.log('=== GeoScope site validation ===');
for (const line of ok) console.log('  OK  ', line);
for (const w of warnings) console.log('  WARN', w);
if (errors.length) {
  for (const e of errors) console.log('  ERR ', e);
  process.exit(1);
}
console.log('OK: dist/ build, snapshot and secret hygiene checks passed');
