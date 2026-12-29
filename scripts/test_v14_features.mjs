#!/usr/bin/env node
// GeoScope v14 — unit tests for the "next action" features:
// action checklist / action summary copy, check-to-check diff, recheck-due badge,
// and the "내 검진 목록" CSV / Markdown exports.
//
// Run: node scripts/test_v14_features.mjs

import {
  actionChecklist,
  actionSummaryText,
  diffChecks,
  elapsedSince,
  needsRecheck,
  slimCheck,
  myChecksCsv,
  myChecksMarkdown,
  RECHECK_AFTER_MS,
} from '../src/v11/format.js';

const results = [];
let failures = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  if (!ok) {
    failures += 1;
    console.log(`✗ ${name}${detail ? ` — ${detail}` : ''}`);
  }
}

const NOW = Date.parse('2026-12-29T06:00:00Z');
const OLD_RESULT = {
  url: 'https://www.newswire.co.kr/newsRead.php?no=246361',
  finalUrl: 'https://www.newswire.co.kr/newsRead.php?no=246361',
  checkedAt: '2026-12-23T02:17:27.482Z',
  status: 'alive',
  httpCode: 206,
  pageTitle: '30분 워크아웃 다이어트 프로그램',
  effectiveDate: '2007-05-01T15:00:00.000Z',
  dateBasis: 'jsonld:dateModified',
  ageMonths: 235.7,
  freshness: 'old',
};

// ---------- 1) actionChecklist: one clear next action per verdict ----------
{
  check('checklist old: update / replace / re-check (3 steps)', actionChecklist(OLD_RESULT).length === 3 && actionChecklist(OLD_RESULT)[0].includes('최신 내용으로 갱신') && actionChecklist(OLD_RESULT)[2].includes('다시 검진'));
  const dead = actionChecklist({ status: 'dead', freshness: 'unknown' });
  check('checklist dead: remove / redirect / re-check', dead.length === 3 && dead[0].includes('링크를 빼거나') && dead[1].includes('리다이렉트'));
  const blocked = actionChecklist({ status: 'blocked', freshness: 'unknown' });
  check('checklist blocked: open directly / do not cite yet / swap source', blocked.length === 3 && blocked[0].includes('직접 열어') && blocked[1].includes('쓰지 마세요'));
  const fresh = actionChecklist({ status: 'alive', freshness: 'fresh' });
  check('checklist fresh: keep / re-check in 6 months', fresh.length === 2 && fresh[0].includes('그대로 인용해도 좋습니다') && fresh[1].includes('6개월 뒤'));
  const unknown = actionChecklist({ status: 'alive', freshness: 'unknown' });
  check('checklist unknown date: add date markup / cite dated source', unknown.length === 3 && unknown[0].includes('datePublished'));
  const caution = actionChecklist({ status: 'alive', freshness: 'caution' });
  check('checklist caution: verify numbers / update / re-check', caution.length === 3 && caution[0].includes('수치'));
}

// ---------- 2) actionSummaryText: one-click copy text ----------
{
  const text = actionSummaryText(OLD_RESULT);
  check('summary copy: header + URL + verdict + date + age', text.includes('[인용 유통기한 · 조치 요약]') && text.includes('대상 URL: https://www.newswire.co.kr/newsRead.php?no=246361') && text.includes('판정: 오래됨 · 18개월+ · HTTP 206') && text.includes('2007.05.01') && text.includes('19년 8개월 전'), text.slice(0, 300));
  check('summary copy: AI risk line + numbered steps + recheck link', text.includes('AI 인용 리스크:') && text.includes('1. 이 페이지를 최신 내용으로 갱신') && text.includes('다시 검진: https://geoscope-21z.pages.dev/?url=https%3A%2F%2Fwww.newswire.co.kr') && text.includes('출처: GenRank.com API v2'));
  check('summary copy: no banned "이번 주" wording', !text.includes('이번 주'));
  const dead = actionSummaryText({ ...OLD_RESULT, status: 'dead', httpCode: 404, freshness: 'unknown', effectiveDate: null, ageMonths: null });
  check('summary copy dead: 죽은 링크 (HTTP 404) + 날짜 미상', dead.includes('판정: 죽은 링크 (HTTP 404)') && dead.includes('날짜 미상') && dead.includes('링크를 빼거나'));
  check('summary copy null → empty string', actionSummaryText(null) === '');
}

// ---------- 3) diffChecks: what changed between two checks ----------
{
  const prevOld = { status: 'alive', httpCode: 200, freshness: 'old', effectiveDate: '2020-05-01T00:00:00.000Z' };
  const nextFresh = { status: 'alive', httpCode: 200, freshness: 'fresh', effectiveDate: '2026-12-01T00:00:00.000Z' };
  const d1 = diffChecks(prevOld, nextFresh);
  check('diff: old → fresh + date change', d1.changed === true && d1.summary === '유통기한 오래됨 → 최신 · 발행·수정일 2020.05.01 → 2026.12.01', d1.summary);
  const d2 = diffChecks(prevOld, { ...prevOld });
  check('diff: identical checks → unchanged', d2.changed === false && d2.summary === '' && d2.items.length === 0);
  const d3 = diffChecks({ status: 'dead', httpCode: 404, freshness: 'unknown', effectiveDate: null }, { status: 'alive', httpCode: 200, freshness: 'fresh', effectiveDate: '2026-12-01T00:00:00.000Z' });
  check('diff: dead 404 → alive 200 leads with HTTP then status then date', d3.summary.startsWith('HTTP 404 → 200 · 상태 죽은 링크 → 정상') && d3.summary.includes('발행·수정일 날짜 미상 → 2026.12.01'), d3.summary);
  const d4 = diffChecks(null, nextFresh);
  check('diff: first check has no previous → not a change', d4.changed === false && d4.first === true);
  const d5 = diffChecks({ status: 'alive', httpCode: 200, freshness: 'unknown', effectiveDate: null }, { status: 'alive', httpCode: 200, freshness: 'fresh', effectiveDate: '2026-12-01T00:00:00.000Z' });
  check('diff: unknown date → fresh shows both freshness and date', d5.summary === '유통기한 날짜 미상 → 최신 · 발행·수정일 날짜 미상 → 2026.12.01', d5.summary);
  const d6 = diffChecks({ status: 'blocked', httpCode: 403, freshness: 'unknown', effectiveDate: null }, { status: 'blocked', httpCode: 429, freshness: 'unknown', effectiveDate: null });
  check('diff: blocked 403 → 429 keeps freshness out (not alive)', d6.summary === 'HTTP 403 → 429 · 상태 접근 차단 → 접근 차단' || (d6.summary === 'HTTP 403 → 429' && d6.items.length === 1), d6.summary);
}

// ---------- 4) needsRecheck / elapsedSince ----------
{
  const t = new Date(NOW - 23 * 3600 * 1000).toISOString();
  const t2 = new Date(NOW - RECHECK_AFTER_MS - 1000).toISOString();
  check('recheck due: 23 h old → false', needsRecheck({ checkedAt: t }, NOW) === false);
  check('recheck due: 24 h+ old → true', needsRecheck({ checkedAt: t2 }, NOW) === true);
  check('recheck due: missing checkedAt → false', needsRecheck({}, NOW) === false && needsRecheck(null, NOW) === false);
  check('elapsedSince: 2 days → "2일 전"', elapsedSince(new Date(NOW - 2 * 24 * 3600 * 1000).toISOString(), NOW) === '2일 전');
  check('elapsedSince: 3 h → "3시간 전"', elapsedSince(new Date(NOW - 3 * 3600 * 1000).toISOString(), NOW) === '3시간 전');
}

// ---------- 5) slimCheck ----------
{
  const s = slimCheck(OLD_RESULT);
  check('slimCheck keeps verdict/date/http/checkedAt', s.status === 'alive' && s.freshness === 'old' && s.httpCode === 206 && s.effectiveDate === OLD_RESULT.effectiveDate && s.checkedAt === OLD_RESULT.checkedAt && s.pageTitle === OLD_RESULT.pageTitle);
  check('slimCheck drops heavy fields', !('elapsedMs' in s) && !('bytesRead' in s) && !('redirects' in s));
}

// ---------- 6) my checks exports (CSV / Markdown) ----------
{
  const items = [
    {
      id: 'url:https://www.newswire.co.kr/newsRead.php?no=246361',
      type: 'url',
      url: 'https://www.newswire.co.kr/newsRead.php?no=246361',
      finalUrl: 'https://www.newswire.co.kr/newsRead.php?no=246361',
      title: '30분 워크아웃, "다이어트" 프로그램',
      addedAt: '2026-12-28T01:00:00.000Z',
      last: { ...slimCheck(OLD_RESULT), checkedAt: '2026-12-28T02:00:00.000Z' },
      prev: { ...slimCheck(OLD_RESULT), freshness: 'caution', effectiveDate: '2024-01-01T00:00:00.000Z' },
      changes: [],
      checkCount: 2,
    },
    {
      id: 'q:health-vitamins-best-probiotics',
      type: 'question',
      slug: 'health-vitamins-best-probiotics',
      title: '장 건강에 좋은 유산균 추천해 줘',
      href: '/q/health-vitamins-best-probiotics/',
      addedAt: '2026-12-28T03:00:00.000Z',
    },
  ];
  const csv = myChecksCsv(items, NOW);
  const lines = csv.trim().split('\n');
  check('CSV: header row', lines[0] === 'type,url_or_question,title,verdict,http_code,freshness,date,date_basis,last_checked,recheck_due,previous_http_code,previous_status,change,action');
  check('CSV: one row per item', lines.length === 3);
  check('CSV: URL row carries verdict/http/change/action + escaped quotes', lines[1].startsWith('url,https://www.newswire.co.kr/newsRead.php?no=246361,"30분 워크아웃, ""다이어트"" 프로그램",오래됨 · 18개월+,206,old,') && lines[1].includes('유통기한 주의 → 오래됨') && lines[1].includes('최신 자료로 교체·재작성'));
  check('CSV: recheck_due yes after 24h', lines[1].includes('2026-12-28T02:00:00.000Z,yes,'));
  check('CSV: question row', lines[2].startsWith('question,https://geoscope-21z.pages.dev/q/health-vitamins-best-probiotics/,장 건강에 좋은 유산균 추천해 줘,질문'));
  check('CSV empty: header only', myChecksCsv([], NOW).trim() === lines[0]);

  const md = myChecksMarkdown(items, NOW);
  check('Markdown: title + count + export time + source', md.startsWith('# 인용 유통기한 — 내 검진 목록 (2건)') && md.includes('내보낸 시각: 2026.12.29 15:00 KST') && md.includes('출처: GenRank.com API v2 · GeoScope 실제 HTTP GET'));
  check('Markdown: URL checklist item + verdict + change + action', md.includes('- [ ] https://www.newswire.co.kr/newsRead.php?no=246361') && md.includes('판정: 오래됨 · 18개월+ · HTTP 206 · 2007.05.01') && md.includes('지난 검진 대비: 유통기한 주의 → 오래됨') && md.includes('(다시 검진 필요)') && md.includes('할 일: 최신 자료로 교체·재작성'));
  check('Markdown: question item links to the site', md.includes('- [ ] 질문 “장 건강에 좋은 유산균 추천해 줘” — https://geoscope-21z.pages.dev/q/health-vitamins-best-probiotics/'));
  check('Markdown: no banned "이번 주" wording', !md.includes('이번 주') && !csv.includes('이번 주'));
}

console.log(`\nv14 feature tests: ${results.filter((r) => r.ok).length}/${results.length} passed, ${failures} failed.`);
if (failures > 0) process.exit(1);
