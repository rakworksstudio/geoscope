#!/usr/bin/env node
// GeoScope v15 — unit tests for the 「빈자리 레이더 (Dead Citation Rescue)」 logic.
// Uses synthetic records for rule coverage and the real measured snapshot for data integrity.
//
// Run: node scripts/test_v15_radar.mjs

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  gapKindOf,
  buildAgeBuckets,
  medianOf,
  rescueDifficulty,
  questionRadar,
  rankQuestions,
  retakeVerdict,
  rescueBrief,
  slimRadar,
  competitionForHost,
  gapLine,
} from '../src/v11/radar.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const AUDIT = path.join(ROOT, 'public/data/audit');
const readJson = (name) => JSON.parse(fs.readFileSync(path.join(AUDIT, name), 'utf8'));

const results = [];
let failures = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  if (!ok) {
    failures += 1;
    console.log(`✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

// ---------- 1) gapKindOf: only confirmed empty/expiring slots are gaps ----------
{
  check('gapKindOf: dead → dead', gapKindOf({ status: 'dead', httpCode: 404 }) === 'dead');
  check('gapKindOf: HTTP 500 error → error5xx', gapKindOf({ status: 'error', httpCode: 500 }) === 'error5xx');
  check('gapKindOf: HTTP 504 error → error5xx', gapKindOf({ status: 'error', httpCode: 504 }) === 'error5xx');
  check('gapKindOf: network error (no 5xx) → null', gapKindOf({ status: 'error', httpCode: null }) === null);
  check('gapKindOf: alive old → old', gapKindOf({ status: 'alive', freshness: 'old' }) === 'old');
  check('gapKindOf: alive fresh/caution/unknown → null', gapKindOf({ status: 'alive', freshness: 'fresh' }) === null && gapKindOf({ status: 'alive', freshness: 'caution' }) === null && gapKindOf({ status: 'alive', freshness: 'unknown' }) === null);
  check('gapKindOf: blocked / challenge / timeout / invalid / excluded → null (unverified is not a gap)', ['blocked', 'challenge', 'timeout', 'invalid', 'excluded'].every((s) => gapKindOf({ status: s }) === null));
}

// ---------- 2) age buckets + median + difficulty rules ----------
{
  const b = buildAgeBuckets([
    { status: 'alive', freshness: 'fresh', ageMonths: 2 },
    { status: 'alive', freshness: 'caution', ageMonths: 8 },
    { status: 'alive', freshness: 'caution', ageMonths: 15 },
    { status: 'alive', freshness: 'old', ageMonths: 24 },
    { status: 'alive', freshness: 'unknown', ageMonths: null },
    { status: 'dead', freshness: 'unknown', ageMonths: null },
  ]);
  check('ageBuckets: 0–6 / 6–12 / 12–18 / 18+ / unknown split', b.m0_6 === 1 && b.m6_12 === 1 && b.m12_18 === 1 && b.m18plus === 1 && b.unknown === 1, JSON.stringify(b));
  check('medianOf: odd / even / empty', medianOf([1, 2, 3]) === 2 && medianOf([1, 2, 3, 4]) === 2.5 && medianOf([]) === null && medianOf([null, undefined]) === null);

  const easy = rescueDifficulty({ gap: 3, gapPct: 0.05, dead: 0, err5xx: 0 });
  const easy2 = rescueDifficulty({ gap: 2, gapPct: 0.25, dead: 0, err5xx: 0 });
  const med = rescueDifficulty({ gap: 2, gapPct: 0.05, dead: 0, err5xx: 0 });
  const med2 = rescueDifficulty({ gap: 1, gapPct: 0.03, dead: 1, err5xx: 0 });
  const hard = rescueDifficulty({ gap: 1, gapPct: 0.03, dead: 0, err5xx: 0 });
  const none = rescueDifficulty({ gap: 0, gapPct: 0, dead: 0, err5xx: 0 });
  check('difficulty: gap 3+ → 쉬움', easy.key === 'easy' && easy.label === '쉬움');
  check('difficulty: share 25%+ → 쉬움', easy2.key === 'easy');
  check('difficulty: gap 2 → 보통', med.key === 'medium' && med.label === '보통');
  check('difficulty: dead link present → 보통', med2.key === 'medium');
  check('difficulty: single old-only small share → 어려움', hard.key === 'hard' && hard.label === '어려움');
  check('difficulty: no gap → 빈자리 없음', none.key === 'none' && none.label === '빈자리 없음');
}

// ---------- 3) retakeVerdict: 유지됨 / 위험 / 탈환 당할 위험 / 빈자리 ----------
{
  const v = (r) => retakeVerdict(r);
  const dead = v({ status: 'dead', httpCode: 404 });
  const e5 = v({ status: 'error', httpCode: 503 });
  const target = v({ status: 'alive', freshness: 'old', ageMonths: 30 });
  const caution = v({ status: 'alive', freshness: 'caution', ageMonths: 10 });
  const unknown = v({ status: 'alive', freshness: 'unknown' });
  const fresh = v({ status: 'alive', freshness: 'fresh', ageMonths: 1 });
  const blocked = v({ status: 'blocked', httpCode: 403 });
  check('retake: dead 404 → 빈자리 (vacant)', dead.key === 'vacant' && dead.label === '빈자리' && dead.tone === 'bad' && dead.line.includes('404'));
  check('retake: HTTP 503 → 빈자리', e5.key === 'vacant' && e5.label === '빈자리');
  check('retake: alive old → 탈환 당할 위험 (target)', target.key === 'target' && target.label === '탈환 당할 위험' && target.line.includes('2년 6개월') && target.line.includes('최신 글'));
  check('retake: caution → 위험 (risk)', caution.key === 'risk' && caution.label === '위험');
  check('retake: unknown date → 위험', unknown.key === 'risk' && unknown.label === '위험' && unknown.line.includes('발행일'));
  check('retake: fresh → 유지됨 (keep)', fresh.key === 'keep' && fresh.label === '유지됨' && fresh.tone === 'ok');
  check('retake: blocked → 위험', blocked.key === 'risk' && blocked.label === '위험');
  check('retake: excluded / null → null', v({ status: 'excluded' }) === null && v(null) === null);
  check('retake: the three verdict words exist (유지됨 · 위험 · 탈환 당할 위험)', ['유지됨', '위험', '탈환 당할 위험'].every((w) => [dead, e5, target, caution, unknown, fresh, blocked].some((x) => x.label === w)));
}

// ---------- 4) real measured snapshot integrity ----------
const summary = readJson('summary.json');
const qIndex = readJson('questions-index.json');
const opp = readJson('opportunities.json');
const dom = readJson('radar-domains.json');
const t = opp.totals;
{
  check('opportunities: 166 unique questions', opp.questions.length === 166 && qIndex.questions.length === 166);
  check('opportunities: ranks 1..166 sequential', opp.questions.every((q, i) => q.rank === i + 1));
  check('opportunities: sorted by gap desc', opp.questions.every((q, i, arr) => i === 0 || arr[i - 1].gap >= q.gap));
  check('opportunities: dead slots == summary dead (32)', t.deadSlots === summary.totals.status.dead && t.deadSlots === 32, `${t.deadSlots}`);
  check('opportunities: unique old == summary old (414)', t.uniqueOld === summary.freshnessOfAlive.old && t.uniqueOld === 414, `${t.uniqueOld}`);
  check('opportunities: unique measured == summary measured (4,428)', t.uniqueMeasured === summary.totals.measured && t.uniqueMeasured === 4428, `${t.uniqueMeasured}`);
  check('opportunities: old slots == dead+5xx+old relation holds', t.gapSlots === t.deadSlots + t.err5xxSlots + t.oldSlots && t.gapSlots === t.questions === 166 ? true : t.gapSlots === t.deadSlots + t.err5xxSlots + t.oldSlots, JSON.stringify(t));
  check('opportunities: withGap + noGap = 166', t.withGap + t.noGap === 166 && t.withGap === opp.questions.filter((q) => q.gap > 0).length, JSON.stringify({ w: t.withGap, n: t.noGap }));
  check('opportunities: difficulty tallies sum to 166', t.easy + t.medium + t.hard + t.noGap === 166, JSON.stringify({ e: t.easy, m: t.medium, h: t.hard, n: t.noGap }));
  check('opportunities: 42 categories ranked by gap', opp.categoryRank.length === 42 && opp.categoryRank.every((c, i, arr) => c.rank === i + 1 && (i === 0 || arr[i - 1].gap >= c.gap)));
  check('opportunities: week + checkedAt match the audit', opp.week_start === summary.week_start && opp.checkedAt === summary.checkedAt);
  const top = opp.questions[0];
  check('opportunities: #1 is ecommerce-best-general-2 with gap 11 (3 old? all old) + 19 domains', top.slug === 'ecommerce-best-general-2' && top.gap === 11 && top.domains === 19 && top.difficulty.key === 'easy', JSON.stringify({ slug: top.slug, gap: top.gap, domains: top.domains }));
  const deadQ = opp.questions.find((q) => q.dead > 0);
  check('opportunities: at least one question has a dead-link gap recorded', !!deadQ && deadQ.gapItems.some((g) => g.kind === 'dead' && g.httpCode >= 400), deadQ?.slug);
  const buckets = top.ageBuckets;
  check('opportunities: age buckets sum to alive count (lifespan curve)', buckets.m0_6 + buckets.m6_12 + buckets.m12_18 + buckets.m18plus + buckets.unknown === top.alive, JSON.stringify({ b: buckets, alive: top.alive }));
  check('opportunities: gapItems capped at 6 and carry url/kind/models', opp.questions.every((q) => q.gapItems.length <= 6 && q.gapItems.every((g) => g.url && g.kind && Array.isArray(g.models))));
  check('opportunities: every question carries its GenRank slug + week', opp.questions.every((q) => q.slug && q.week === opp.week_start));
  check('opportunities: no invented domain gap stats — domains <= measured', opp.questions.every((q) => q.domains <= q.measured));
}

// ---------- 5) rescueBrief text ----------
{
  const top = opp.questions[0];
  const brief = rescueBrief(top);
  check('brief: header + question + GenRank original URL + measured week', brief.startsWith('[인용 유통기한 · 탈환 브리프]') && brief.includes('질문: “중고거래 앱 뭐가 좋아?”') && brief.includes('https://www.genrank.com/ko-kr/q/ecommerce-best-general-2') && brief.includes('측정 주 2026-12-20'), brief.slice(0, 200));
  check('brief: gap tally line with dead/5xx/old counts', brief.includes('지금 비어 있는 인용 자리: 11곳') && brief.includes('죽은 링크(HTTP 404·410) 0') && brief.includes('HTTP 5xx 오류 0') && brief.includes('18개월 넘은 옛 글 11') && brief.includes('경쟁 도메인 19개') && brief.includes('탈환 난이도 쉬움'));
  check('brief: lists real gap URLs with kind + age + citing AI', brief.includes('■ AI가 아직 근거로 대는, 뺏을 자리') && brief.includes('- [18개월+ 옛 글 · HTTP 200 · 2020.09.28 · 6년 3개월 전] https://www.clien.net/service/board/cm_iphonien/15429962') && brief.includes('인용 AI: Google AI Overviews'));
  check('brief: fresh citation examples are real measured URLs', brief.includes('■ 이미 AI가 채택한 최신 인용') && top.freshExamples.every((f) => brief.includes(f.domain)));
  check('brief: title / evidence / publish-date signals (JSON-LD datePublished·dateModified + article:published_time·article:modified_time)', brief.includes('■ 탈환 브리프') && brief.includes('1) 제목:') && brief.includes('2) 핵심 근거:') && brief.includes('3) 발행일 신호:') && brief.includes('datePublished') && brief.includes('dateModified') && brief.includes('article:published_time') && brief.includes('article:modified_time') && brief.includes('/2026/12/'));
  check('brief: no banned "이번 주" wording', !brief.includes('이번 주'));

  const deadQ = opp.questions.find((q) => q.dead > 0);
  const deadBrief = rescueBrief(deadQ);
  check('brief (dead-link question): shows [죽은 링크 · HTTP 4xx/5xx] line', deadBrief.includes('[죽은 링크 · HTTP 4') || deadBrief.includes('[죽은 링크 · HTTP 5'), deadBrief.slice(0, 400));
  check('brief(null) → empty string', rescueBrief(null) === '');
}

// ---------- 6) questionRadar on a real category detail + helpers ----------
{
  const detail = readJson(`${opp.questions[0].categoryKey}.json`);
  const q = detail.questions.find((x) => x.slug === opp.questions[0].slug);
  const r = questionRadar(q, detail);
  check('questionRadar: recomputes the same gap as opportunities.json', r.gap === opp.questions[0].gap && r.measured === opp.questions[0].measured && r.domains === opp.questions[0].domains);
  check('questionRadar: excludes GenRank.com source URLs from measured', (q.urls || []).length >= r.measured);
  check('questionRadar: every gap item is a confirmed gap (never blocked/timeout)', r.gapItems.every((g) => ['dead', 'error5xx', 'old'].includes(g.kind)));

  const ranked = rankQuestions([{ slug: 'b', gap: 2, dead: 0, gapPct: 0.1, domains: 5 }, { slug: 'a', gap: 2, dead: 1, gapPct: 0.1, domains: 9 }, { slug: 'c', gap: 5, dead: 0, gapPct: 0.05, domains: 1 }]);
  check('rankQuestions: gap desc then dead desc', ranked.map((x) => x.slug).join(',') === 'c,a,b', ranked.map((x) => x.slug).join(','));

  const slim = slimRadar(opp, 6, 8);
  check('slimRadar: 6 questions + 8 categories + totals, no domainIndex', slim.questions.length === 6 && slim.categoryRank.length === 8 && !!slim.totals && !('domainIndex' in slim));

  check('radar-domains: blog.naver.com maps to gap-ranked question slugs (≤4)', Array.isArray(dom.domains['blog.naver.com']) && dom.domains['blog.naver.com'].length >= 1 && dom.domains['blog.naver.com'].length <= 4, JSON.stringify(dom.domains['blog.naver.com']));
  check('competitionForHost: strips www and returns slugs; unknown → []', competitionForHost(dom.domains, 'www.blog.naver.com').length >= 1 && competitionForHost(dom.domains, 'not-a-real-host.example').length === 0 && competitionForHost(null, 'blog.naver.com').length === 0);
  check('gapLine: kind + HTTP + date + age for old', gapLine({ kind: 'old', kindLabel: '18개월+ 옛 글', httpCode: 200, effectiveDate: '2020-09-28T10:01:13.000Z', ageMonths: 74.8 }) === '18개월+ 옛 글 · HTTP 200 · 2020.09.28 · 6년 3개월 전', gapLine({ kind: 'old', kindLabel: '18개월+ 옛 글', httpCode: 200, effectiveDate: '2020-09-28T10:01:13.000Z', ageMonths: 74.8 }));
  check('ageLong: 71.6 months rounds up to 6년 (never "5년 12개월")', (await import('../src/v11/format.js')).ageLong(71.6) === '6년');
}

console.log(`\nv15 radar tests: ${results.filter((r) => r.ok).length}/${results.length} passed, ${failures} failed.`);
if (failures > 0) process.exit(1);
