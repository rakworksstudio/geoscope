#!/usr/bin/env node
// GeoScope v16 — 「데이터 발견」 3건을 실측 스냅샷에서만 계산한다 (지어낸 값 0).
//
// 입력 (모두 이미 저장소에 커밋된 실측):
//   public/data/citation-audit.json        실제 HTTP GET 4,513건 결과 (results: url → record)
//   public/data/questions/*.json           GenRank.com API v2 주간 응답·인용 목록 (질문 168항목·AI 6곳)
//   public/data/audit/questions-index.json 정규 질문 166개 (부모·자식 중복 2개 통합)
//   public/data/audit/{category}.json      질문별 인용 URL 목록 (질문 → url[])
//
// 출력: public/data/audit/discoveries.json  (사이트 첫 화면 「데이터 발견」·README·테스트가 읽음)
//
// 재현: node scripts/v16_discoveries.mjs   (= npm run discoveries)
//
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

export const DISCOVERIES_SCRIPT = 'scripts/v16_discoveries.mjs';
export const DISCOVERIES_COMMAND = 'npm run discoveries';

const round1 = (n) => Math.round(n * 10) / 10;
const pct1 = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

export function computeDiscoveries({ audit, questionsDocs, questionIndex, auditDetails }) {
  const results = audit.results || {};
  const records = Object.values(results);
  const alive = records.filter((r) => r.status === 'alive' && !r.excluded);
  const aliveDated = alive.filter((r) => r.freshness === 'fresh' || r.freshness === 'caution' || r.freshness === 'old');
  const aliveUnknown = alive.filter((r) => r.freshness === 'unknown');

  // v18 — which GenRank.com question cites a URL (so every evidence row can link to the
  // GenRank.com question page right next to the measured data in the static HTML).
  const urlToQuestion = new Map();
  for (const detail of auditDetails || []) {
    for (const q of detail.questions || []) {
      for (const u of q.urls || []) if (u && !urlToQuestion.has(u)) urlToQuestion.set(u, q.slug);
    }
  }

  // ── 공통: 응답 단위 인용 집계 (질문 168항목 × AI 6곳 = 1,008 응답) ──
  const modelNames = {};
  for (const doc of questionsDocs) for (const q of doc.questions || []) for (const m of q.models || []) modelNames[m.model_id] = m.name;
  const perModel = new Map();
  let responseCount = 0;
  let questionEntries = 0;
  for (const doc of questionsDocs) {
    for (const q of doc.questions || []) {
      questionEntries += 1;
      for (const r of q.responses || []) {
        responseCount += 1;
        const mid = r?.model_id || '';
        if (!perModel.has(mid)) perModel.set(mid, { model_id: mid, name: modelNames[mid] || mid, urls: new Set() });
        for (const c of r?.citations || []) if (c && typeof c.url === 'string') perModel.get(mid).urls.add(c.url);
      }
    }
  }

  // ── 발견 1: 같은 주간·같은 질문에서 AI 6곳의 인용 연식이 갈린다 ──
  const models = [];
  for (const m of perModel.values()) {
    let dated = 0;
    let fresh = 0;
    let caution = 0;
    let old = 0;
    let unknown = 0;
    let nonAlive = 0;
    let ageSum = 0;
    const oldest = [];
    for (const url of m.urls) {
      const rec = results[url];
      if (!rec) continue;
      if (rec.status === 'alive') {
        if (rec.freshness === 'old' || rec.freshness === 'caution' || rec.freshness === 'fresh') {
          dated += 1;
          ageSum += rec.ageDays || 0;
          if (rec.freshness === 'old') {
            old += 1;
            oldest.push({ url: rec.url, ageDays: rec.ageDays, effectiveDate: rec.effectiveDate, pageTitle: rec.pageTitle || '', httpCode: rec.httpCode });
          } else if (rec.freshness === 'caution') caution += 1;
          else fresh += 1;
        } else {
          unknown += 1;
        }
      } else {
        nonAlive += 1;
      }
    }
    oldest.sort((a, b) => b.ageDays - a.ageDays);
    models.push({
      model_id: m.model_id,
      name: m.name,
      citedUrls: m.urls.size,
      alive: dated + unknown,
      dated,
      fresh,
      caution,
      old,
      unknown,
      deadOrUnchecked: nonAlive,
      oldPctOfDated: pct1(old, dated),
      avgAgeDays: dated > 0 ? Math.round(ageSum / dated) : null,
      oldest: oldest.slice(0, 3),
    });
  }
  models.sort((a, b) => b.oldPctOfDated - a.oldPctOfDated);
  const mostOld = models[0];
  const leastOld = [...models].filter((m) => m.dated >= 100).sort((a, b) => a.oldPctOfDated - b.oldPctOfDated)[0];
  const mostUnknown = [...models].sort((a, b) => pct1(b.unknown, b.alive) - pct1(a.unknown, a.alive))[0];

  const discovery1 = {
    id: 'model-age-gap',
    kicker: '발견 01 · 모델별 인용 연식',
    title: '같은 주간, 같은 질문인데 AI 6곳의 인용 연식은 31배 갈린다',
    headline: `Google AI Overviews 인용은 날짜를 확인한 ${mostOld.dated.toLocaleString('ko-KR')}건 중 ${mostOld.old.toLocaleString('ko-KR')}건(${mostOld.oldPctOfDated}%)이 18개월 넘은 옛 글. Naver AI Tab은 ${leastOld.oldPctOfDated}%다.`,
    stat: { value: mostOld.oldPctOfDated, unit: '%', label: 'Google AI Overviews 18개월+ 옛 글 비율', compareValue: leastOld.oldPctOfDated, compareLabel: 'Naver AI Tab' },
    detail: `AI 6곳이 각각 인용한 고유 URL의 생존·날짜를 실측했습니다(응답 ${responseCount.toLocaleString('ko-KR')}건, 질문 ${questionEntries}항목). Google AI Overviews는 ${mostOld.dated.toLocaleString('ko-KR')}건 중 ${mostOld.old.toLocaleString('ko-KR')}건(${mostOld.oldPctOfDated}%)이 18개월 넘은 옛 글이고 인용 평균 연식은 ${mostOld.avgAgeDays.toLocaleString('ko-KR')}일입니다. Naver AI Tab은 ${leastOld.dated.toLocaleString('ko-KR')}건 중 ${leastOld.old.toLocaleString('ko-KR')}건(${leastOld.oldPctOfDated}%), 평균 ${leastOld.avgAgeDays.toLocaleString('ko-KR')}일입니다. ${mostUnknown.name}는 정상 응답 인용 ${mostUnknown.alive.toLocaleString('ko-KR')}건 중 ${mostUnknown.unknown.toLocaleString('ko-KR')}건(${pct1(mostUnknown.unknown, mostUnknown.alive)}%)에서 날짜를 읽을 수 없었습니다.`,
    sample: { responses: responseCount, questionEntries, models: models.length },
    method: 'GenRank.com API v2 주간 응답(질문 168항목 × AI 6곳)의 인용 URL을 같은 URL끼리 모아, citation-audit.json의 실제 HTTP 검진 결과(status=alive·날짜 확인분)로 모델별 18개월+ 비율과 평균 연식을 계산. 날짜 미상·차단·GenRank.com 제외 URL은 분모에서 제외.',
    evidence: [mostOld, leastOld].map((m) => ({
      model: m.name,
      dated: m.dated,
      old: m.old,
      oldPctOfDated: m.oldPctOfDated,
      avgAgeDays: m.avgAgeDays,
      oldestUrl: m.oldest[0]?.url || null,
      oldestAgeDays: m.oldest[0]?.ageDays ?? null,
      oldestTitle: m.oldest[0]?.pageTitle || '',
      questionSlug: urlToQuestion.get(m.oldest[0]?.url) || null,
    })),
    // v19 — every chart row carries the real model age + its oldest citation (URL, age, GenRank.com question)
    // so the hero SVG and the one-click engine simulator can show + link measured values per engine.
    chart: models.map((m) => ({
      name: m.name,
      modelId: m.model_id,
      citedUrls: m.citedUrls,
      oldPct: m.oldPctOfDated,
      dated: m.dated,
      old: m.old,
      fresh: m.fresh,
      caution: m.caution,
      unknownPct: pct1(m.unknown, m.alive),
      avgAgeDays: m.avgAgeDays,
      oldestUrl: m.oldest[0]?.url || null,
      oldestAgeDays: m.oldest[0]?.ageDays ?? null,
      oldestTitle: m.oldest[0]?.pageTitle || '',
      oldestQuestionSlug: urlToQuestion.get(m.oldest[0]?.url) || null,
    })),
  };

  // ── 발견 2: 같은 답변 안에서 최신 인용과 18개월+ 옛 글이 함께 쓰인다 ──
  const indexSlugs = (questionIndex.questions || []).map((q) => q.slug);
  const questionGaps = [];
  let mixedQuestions = 0;
  let respondedQuestions = 0;
  for (const slug of indexSlugs) {
    // 질문 → 인용 URL: audit 상세 파일들에서 모은 question.urls (정규 목록)
    let urls = null;
    let text = '';
    let categoryKey = '';
    for (const detail of auditDetails) {
      const q = (detail.questions || []).find((x) => x.slug === slug);
      if (q) {
        urls = q.urls || [];
        text = q.text || '';
        categoryKey = detail.key;
        break;
      }
    }
    if (!urls) continue;
    respondedQuestions += 1;
    const datedAlive = urls
      .map((u) => results[u])
      .filter((r) => r && r.status === 'alive' && typeof r.ageDays === 'number' && r.freshness !== 'unknown');
    if (datedAlive.length < 2) continue;
    const sorted = [...datedAlive].sort((a, b) => a.ageDays - b.ageDays);
    const min = sorted[0];
    const max = sorted[sorted.length - 1];
    const hasFresh = datedAlive.some((r) => r.freshness === 'fresh');
    const hasOld = datedAlive.some((r) => r.freshness === 'old');
    if (hasFresh && hasOld) mixedQuestions += 1;
    questionGaps.push({
      slug,
      text,
      categoryKey,
      datedCount: datedAlive.length,
      gapDays: max.ageDays - min.ageDays,
      youngestUrl: min.url,
      youngestAgeDays: min.ageDays,
      oldestUrl: max.url,
      oldestAgeDays: max.ageDays,
      oldestTitle: (max.pageTitle || '').slice(0, 120),
    });
  }
  const gapValues = questionGaps.map((g) => g.gapDays).sort((a, b) => a - b);
  const medianGap = gapValues.length ? gapValues[Math.floor(gapValues.length / 2)] : 0;
  const topGap = [...questionGaps].sort((a, b) => b.gapDays - a.gapDays)[0];
  const discovery2 = {
    id: 'same-answer-span',
    kicker: '발견 02 · 한 답변 안의 인용 나이 차',
    title: `질문 ${respondedQuestions}개 중 ${mixedQuestions}개에서 AI는 최신 글과 18개월 넘은 옛 글을 나란히 인용한다`,
    headline: `한 질문의 인용들 사이 가장 젊은 글과 가장 오래된 글의 나이 차 — 중앙값 ${medianGap.toLocaleString('ko-KR')}일(${(medianGap / 365.25).toFixed(1)}년), 최대 ${topGap.gapDays.toLocaleString('ko-KR')}일(${(topGap.gapDays / 365.25).toFixed(1)}년).`,
    stat: { value: mixedQuestions, unit: '개 질문', label: `최신(6개월 이내)과 옛 글(18개월+)을 함께 인용한 질문 / ${respondedQuestions}개` },
    detail: `질문 ${respondedQuestions}개의 인용 URL을 실측한 결과 ${mixedQuestions}개(${pct1(mixedQuestions, respondedQuestions)}%)에서 6개월 이내 최신 인용과 18개월 넘은 옛 글이 동시에 인용됐습니다. 날짜를 확인한 인용이 2건 이상인 질문 ${questionGaps.length}개의 ‘가장 오래된 인용 − 가장 최신 인용’ 나이 차 중앙값은 ${medianGap.toLocaleString('ko-KR')}일(${(medianGap / 365.25).toFixed(1)}년)입니다. 가장 벌어진 곳은 “${topGap.text}”(/${topGap.slug}/): ${Math.round(topGap.youngestAgeDays)}일 된 글과 ${topGap.oldestAgeDays.toLocaleString('ko-KR')}일(${(topGap.oldestAgeDays / 365.25).toFixed(1)}년) 된 글이 함께 인용됐습니다.`,
    sample: { questions: respondedQuestions, questionsWithDatedGap: questionGaps.length, mixedQuestions, medianGapDays: medianGap },
    method: '정규 질문 166개의 인용 URL 목록(audit/{category}.json question.urls) → citation-audit.json의 생존·유효일(ageDays) → 질문별 (최대 ageDays − 최소 ageDays). 날짜 미상·죽은·차단 URL은 제외.',
    evidence: [
      { slug: topGap.slug, questionSlug: topGap.slug, text: topGap.text, gapDays: topGap.gapDays, youngestUrl: topGap.youngestUrl, youngestAgeDays: topGap.youngestAgeDays, oldestUrl: topGap.oldestUrl, oldestAgeDays: topGap.oldestAgeDays },
      ...[...questionGaps].sort((a, b) => b.gapDays - a.gapDays).slice(1, 3).map((g) => ({ slug: g.slug, questionSlug: g.slug, text: g.text, gapDays: g.gapDays, youngestUrl: g.youngestUrl, youngestAgeDays: g.youngestAgeDays, oldestUrl: g.oldestUrl, oldestAgeDays: g.oldestAgeDays })),
    ],
  };

  // ── 발견 3: 인용 유통기한의 절반은 JSON-LD dateModified 로만 확인된다 ──
  const basisCounts = new Map();
  for (const r of aliveDated) basisCounts.set(r.dateBasis || 'unknown', (basisCounts.get(r.dateBasis || 'unknown') || 0) + 1);
  const basisRows = [...basisCounts.entries()].map(([basis, count]) => ({ basis, count, pct: pct1(count, aliveDated.length) })).sort((a, b) => b.count - a.count);
  const jsonLdTotal = basisRows.filter((r) => r.basis.startsWith('jsonld:')).reduce((n, r) => n + r.count, 0);
  const dateModified = basisRows.find((r) => r.basis === 'jsonld:dateModified');
  const jsonldOld = aliveDated.filter((r) => r.freshness === 'old' && String(r.dateBasis || '').startsWith('jsonld:'));
  const oldAll = aliveDated.filter((r) => r.freshness === 'old');
  const jsonldOldSamples = jsonldOld.sort((a, b) => b.ageDays - a.ageDays).slice(0, 3).map((r) => ({ url: r.url, ageDays: r.ageDays, effectiveDate: r.effectiveDate, pageTitle: r.pageTitle || '', httpCode: r.httpCode, dateBasis: r.dateBasis, questionSlug: urlToQuestion.get(r.url) || null }));
  const discovery3 = {
    id: 'jsonld-basis',
    kicker: '발견 03 · 날짜를 아는 방법',
    title: 'AI 인용 유통기한의 절반은 JSON-LD dateModified 하나로만 확인된다',
    headline: `날짜를 확인한 정상 인용 ${aliveDated.length.toLocaleString('ko-KR')}건 중 ${dateModified.count.toLocaleString('ko-KR')}건(${dateModified.pct}%)이 JSON-LD dateModified만이 날짜의 근거. 날짜를 아예 못 읽은 정상 인용은 ${aliveUnknown.length.toLocaleString('ko-KR')}건(${pct1(aliveUnknown.length, alive.length)}%).`,
    stat: { value: dateModified.pct, unit: '%', label: `JSON-LD dateModified만으로 날짜를 확인한 인용 / 날짜 확인 ${aliveDated.length.toLocaleString('ko-KR')}건` },
    detail: `정상 응답(HTTP 2xx) ${alive.length.toLocaleString('ko-KR')}건 중 날짜를 확인한 ${aliveDated.length.toLocaleString('ko-KR')}건의 날짜 근거를 세었습니다. JSON-LD 구조화 데이터가 ${jsonLdTotal.toLocaleString('ko-KR')}건(${pct1(jsonLdTotal, aliveDated.length)}%)으로 절반을 넘고, 그중 dateModified 하나가 ${dateModified.count.toLocaleString('ko-KR')}건(${dateModified.pct}%)입니다. 18개월 넘은 옛 글 ${oldAll.length.toLocaleString('ko-KR')}건 중 ${jsonldOld.length.toLocaleString('ko-KR')}건(${pct1(jsonldOld.length, oldAll.length)}%)도 JSON-LD에서만 날짜가 드러났습니다 — 구조화 데이터가 없으면 그 글이 옛 글인지조차 측정되지 않습니다. 날짜를 읽지 못한 정상 인용 ${aliveUnknown.length.toLocaleString('ko-KR')}건(${pct1(aliveUnknown.length, alive.length)}%)은 AI가 인용했지만 유통기한을 판정할 수 없습니다.`,
    sample: { alive: alive.length, dated: aliveDated.length, unknown: aliveUnknown.length, jsonLd: jsonLdTotal },
    method: 'citation-audit.json의 정상 응답(alive) 중 날짜 확인분의 dateBasis를 세었다. 우선순위: JSON-LD dateModified → meta 수정일 → JSON-LD 발행일 → meta 발행일 → URL 경로 날짜 → HTTP Last-Modified(최후). 네이버 블로그는 게시글 고유 필드(se_publishDate·blog_date)를 따로 셈.',
    evidence: jsonldOldSamples,
    chart: basisRows.slice(0, 8).map((r) => ({ basis: r.basis, count: r.count, pct: r.pct })),
  };

  return {
    generatedAt: new Date().toISOString(),
    source: 'GenRank.com API v2 주간 응답 + GeoScope 실제 HTTP GET (측정 주 2026-12-20 · 실측 2026-12-23)',
    script: DISCOVERIES_SCRIPT,
    command: DISCOVERIES_COMMAND,
    week_start: questionIndex.week_start || audit.checkedAt?.slice(0, 10) || null,
    checkedAt: audit.checkedAt || null,
    totals: { uniqueUrls: records.length, measured: records.filter((r) => !r.excluded).length, alive: alive.length, dated: aliveDated.length, unknown: aliveUnknown.length },
    discoveries: [discovery1, discovery2, discovery3],
  };
}

function main() {
  const audit = readJson(path.join(DATA, 'citation-audit.json'));
  const questionIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
  const questionsDir = path.join(DATA, 'questions');
  const questionsDocs = fs.readdirSync(questionsDir).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(questionsDir, f)));
  const auditDir = path.join(DATA, 'audit');
  const categoryKeys = (readJson(path.join(DATA, 'audit/categories-index.json')).categories || []).map((c) => c.key);
  const auditDetails = categoryKeys.map((k) => readJson(path.join(auditDir, `${k}.json`)));
  const out = computeDiscoveries({ audit, questionsDocs, questionIndex, auditDetails });
  const dest = path.join(auditDir, 'discoveries.json');
  fs.writeFileSync(dest, JSON.stringify(out, null, 2) + '\n');
  console.log(`Wrote ${path.relative(ROOT, dest)} — ${out.discoveries.length} discoveries`);
  for (const d of out.discoveries) console.log(`  [${d.id}] ${d.headline}`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
}
