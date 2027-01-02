#!/usr/bin/env node
// GeoScope v21 — unit / static checks for 「AI 답변 유통기한 스티커 (Freshness Stamp)」 (run after build):
//   1) stamps.json integrity: recomputed from the raw real audit (no invented numbers), 166 stamps,
//      verdict distribution, 인용 반감기 (median citation age) + 좀비 인용 TOP 5
//   2) lib/stamp.js: URL detection, topic search (166 real questions), empty results, URL-check
//      stamp mapping, share text, download names
//   3) lib/stampSvg.js: standalone sticker SVG (verdict · 제조 D-xxx · oldest citation · overall
//      half-life/zombie · 출처: GenRank.com) — balanced tags, no external image, no gradients
//   4) states: EmptyState / SlowNotice (4s) / ErrorState components + explicit data hooks
//   5) static home HTML (no JS): ONE headline · ONE input + button · sample chips · default stamp
//      card (실측 중고거래 앱 상함 경보 D-723) · 3-step structure SVG · everything else folded in
//      「상세 실측 보기」 <details> (closed) · old v19/v20 tools still inside · source + GenRank link
//   6) CSS v21 rules (mobile stacking, 44px actions, no gradients) + v21 files exist
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { computeStamps, verdictOf } from './build_v21_stamp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'public/data');
const read = (p) => fs.readFileSync(p, 'utf8');
const readJson = (p) => JSON.parse(read(p));
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);

const results = [];
let failures = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  if (!ok) {
    failures += 1;
    console.log(`✗ ${name}${detail ? ` — ${String(detail).slice(0, 320)}` : ''}`);
  }
}

// ─────────────── 1) stamps.json integrity (recomputed from raw real audit) ───────────────
const stamps = readJson(path.join(DATA, 'audit/stamps.json'));
const d = stamps.questions[stamps.defaultSlug];
const c = stamps.questions[stamps.sampleChips[1].slug];
const f = stamps.questions[stamps.sampleChips[2].slug];
{
  const audit = readJson(path.join(DATA, 'citation-audit.json'));
  const questionIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
  const questionsDir = path.join(DATA, 'questions');
  const questionsDocs = fs.readdirSync(questionsDir).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(questionsDir, f)));
  const categoryKeys = (readJson(path.join(DATA, 'audit/categories-index.json')).categories || []).map((c) => c.key);
  const auditDetails = categoryKeys.map((k) => readJson(path.join(DATA, 'audit', `${k}.json`)));
  const recomputed = computeStamps({ audit, questionsDocs, questionIndex, auditDetails });
  const a = { ...stamps, generatedAt: '' };
  const b = { ...recomputed, generatedAt: '' };
  check('stamps.json equals a fresh recompute from citation-audit + GenRank responses (no hand-written numbers)', JSON.stringify(a) === JSON.stringify(b));
  check('stamps: 166 questions stamped · 상함 33 · 주의 72 · 신선 61', Object.keys(stamps.questions).length === 166 && stamps.counts.expired === 33 && stamps.counts.caution === 72 && stamps.counts.fresh === 61 && stamps.counts.total === 166, JSON.stringify(stamps.counts));
  check('stamps: every question has verdict rule applied consistently', Object.values(stamps.questions).every((q) => q.verdict === verdictOf({ old: q.old, dated: q.dated }).key && q.verdictLabel === verdictOf({ old: q.old, dated: q.dated }).label && q.genrankUrl === `https://www.genrank.com/ko-kr/q/${q.slug}` && q.path === `/q/${q.slug}/` && q.halfLifeDays !== null && q.halfLifeDays !== undefined && q.oldest && q.oldest.url?.startsWith('http')));
  check('verdictOf thresholds: <10% 신선 · 10~30% 주의 · ≥30% 상함 경보 · <3 dated 판정 보류', verdictOf({ old: 0, dated: 10 }).key === 'fresh' && verdictOf({ old: 1, dated: 10 }).key === 'caution' && verdictOf({ old: 3, dated: 10 }).key === 'expired' && verdictOf({ old: 1, dated: 2 }).key === 'unknown');

  const o = stamps.overall;
  check('overall: 인용 반감기 D-83 (median of 2,586 dated alive citations) · 18개월+ 16% (414/2,586)', o.dated === 2586 && o.old === 414 && o.oldPct === 16 && o.halfLifeDays === 83, JSON.stringify({ dated: o.dated, old: o.old, oldPct: o.oldPct, halfLifeDays: o.halfLifeDays }));
  check('overall: 최고령 좀비 인용 D-7,175 (2007-05-01 · newswire.co.kr · Gemini 3.5 Flash-Lite · fitness-gyms-best-female-only)', o.oldestZombie.ageDays === 7175 && o.oldestZombie.effectiveDate === '2007-05-01' && o.oldestZombie.domain === 'newswire.co.kr' && o.oldestZombie.models.includes('Gemini 3.5 Flash-Lite') && o.oldestZombie.questionSlug === 'fitness-gyms-best-female-only' && o.oldestZombie.url.startsWith('https://www.newswire.co.kr/'), JSON.stringify(o.oldestZombie));
  check('overall: 좀비 인용 TOP 5 descending by age with URL + date + model', o.zombies.length === 5 && o.zombies.every((z, i) => z.url.startsWith('http') && z.ageDays > 548 && /^\d{4}-\d{2}-\d{2}$/.test(z.effectiveDate) && z.models.length > 0 && (i === 0 || o.zombies[i - 1].ageDays >= z.ageDays)), JSON.stringify(o.zombies.map((z) => z.ageDays)));
  const mm = Object.fromEntries(o.models.map((m) => [m.name, m]));
  check('models: 인용 반감기 Google AI Overviews D-302 · Gemini 3.5 Flash-Lite D-181 · Claude Haiku 5.5 D-96 · Naver AI Briefing D-27 · GPT-6 Luna D-19 · Naver AI Tab D-15', mm['Google AI Overviews'].halfLifeDays === 302 && mm['Gemini 3.5 Flash-Lite'].halfLifeDays === 181 && mm['Claude Haiku 5.5'].halfLifeDays === 96 && mm['Naver AI Briefing'].halfLifeDays === 27 && mm['GPT-6 Luna'].halfLifeDays === 19 && mm['Naver AI Tab'].halfLifeDays === 15, JSON.stringify(o.models));
  check('models: half-life ratio 20.1× (D-302 vs D-15) and sorted descending', o.models.length === 6 && Math.round((o.models[0].halfLifeDays / o.models[5].halfLifeDays) * 10) / 10 === 20.1 && o.models.every((m, i) => i === 0 || o.models[i - 1].halfLifeDays >= m.halfLifeDays));

  check('default stamp (중고거래 앱 뭐가 좋아?): 상함 경보 · 제조 D-723 · 55% (20건 중 11건) · oldest 2,276일 (2020-09-28, clien.net)', d.slug === 'ecommerce-best-general-2' && d.text === '중고거래 앱 뭐가 좋아?' && d.verdict === 'expired' && d.verdictLabel === '상함 경보' && d.halfLifeDays === 723 && d.old === 11 && d.dated === 20 && d.oldPct === 55 && d.oldest.ageDays === 2276 && d.oldest.effectiveDate === '2020-09-28' && d.oldest.domain === 'clien.net', JSON.stringify(d));
  check('sample chips: 주의 (주식 초보 증권사 D-197 · 12.5%) · 신선 (AI 이미지 도구 D-35 · 3.6%)', stamps.sampleChips.length === 3 && c.verdict === 'caution' && c.halfLifeDays === 197 && c.oldPct === 12.5 && f.verdict === 'fresh' && f.halfLifeDays === 35 && f.oldPct === 3.6, JSON.stringify([c.verdict, c.halfLifeDays, f.verdict, f.halfLifeDays]));
}

// ─────────────── 2) lib/stamp.js ───────────────
{
  const st = await imp('src/v16/lib/stamp.js');
  check('isUrlQuery: https URL · bare domain · rejects plain words and spaces', st.isUrlQuery('https://example.com/a') && st.isUrlQuery('example.com/post') && st.isUrlQuery('blog.naver.com/x') && !st.isUrlQuery('중고거래 앱') && !st.isUrlQuery('wine') && !st.isUrlQuery('example.com has space'));
  check('normalizeUrlInput adds https:// only when missing', st.normalizeUrlInput('example.com/post') === 'https://example.com/post' && st.normalizeUrlInput('http://a.com') === 'http://a.com');
  const hit = (q) => st.searchStamps(stamps, q);
  check('search: sample chips resolve to their 3 measured questions', hit('중고거래 앱').stamp.slug === 'ecommerce-best-general-2' && hit('주식 초보 증권사').stamp.slug === 'financial-investing-best-general-2' && hit('AI 이미지 도구').stamp.slug === 'ai-image-generation-tools-ko');
  check('search: free text “편의점 와인” → food-wine-best-general · “가성비 좋은 전기차” → 전기차 질문 · compact “중고거래앱” works', hit('편의점 와인').stamp.slug === 'food-wine-best-general' && hit('가성비 좋은 전기차').stamp.slug === 'electric-cars-offer-value-money-ko' && hit('중고거래앱').stamp.slug === 'ecommerce-best-general-2');
  check('search: empty query → EMPTY_QUERY · nonsense → NO_MATCH (empty result screen)', hit('').status === 'empty' && hit('').reason === 'EMPTY_QUERY' && hit('zzzz 없는 주제').status === 'empty' && hit('zzzz 없는 주제').reason === 'NO_MATCH');
  const qs = st.questionStamp(d, { weekStart: '2026-12-20', checkedAt: '2026-12-23T02:38:02.104Z' });
  check('questionStamp: kind · makeDays · shareUrl /?q= · path · genrankUrl · source line', qs.kind === 'question' && qs.makeDays === 723 && qs.shareUrl === '/?q=ecommerce-best-general-2' && qs.path === '/q/ecommerce-best-general-2/' && qs.genrankUrl === 'https://www.genrank.com/ko-kr/q/ecommerce-best-general-2' && qs.sourceLine === '출처: GenRank.com · 측정 주 2026-12-20');
  const u1 = st.urlStampFromCheck('https://example.com/a', { status: 'alive', httpCode: 200, freshness: 'old', ageDays: 700, effectiveDate: '2025-01-01T00:00:00.000Z', dateBasis: 'jsonld:dateModified', pageTitle: '옛 글' });
  const u2 = st.urlStampFromCheck('https://example.com/b', { status: 'alive', httpCode: 200, freshness: 'fresh', ageDays: 12, effectiveDate: '2026-12-20T00:00:00.000Z', dateBasis: 'meta:article:modified_time' });
  const u3 = st.urlStampFromCheck('https://example.com/c', { status: 'dead', httpCode: 404, freshness: 'unknown' });
  check('urlStampFromCheck: old → 상함 경보/expired · fresh → 신선/fresh · dead → 죽은 페이지/dead · ageDays → makeDays', u1.verdict === 'expired' && u1.verdictLabel === '상함 경보' && u1.makeDays === 700 && u2.verdict === 'fresh' && u2.verdictLabel === '신선' && u3.verdict === 'dead' && u3.verdictLabel === '죽은 페이지' && u1.kind === 'url', JSON.stringify([u1.verdict, u2.verdict, u3.verdict]));
  const share = st.stampShareText(qs, 'https://geoscope-21z.pages.dev');
  check('stampShareText: verdict · 제조 D-723 · oldest 2,276일 + URL · 반감기 · 출처: GenRank.com · share URL', share.includes('[상함 경보] 제조 D-723') && share.includes('2,276일 전 (2020-09-28)') && share.includes('https://www.clien.net/service/board/cm_iphonien/15429962') && share.includes('인용 반감기 D-723') && share.includes('출처: GenRank.com') && share.includes('https://geoscope-21z.pages.dev/?q=ecommerce-best-general-2'), share);
  check('stampDownloadName: question / url filenames', st.stampDownloadName(qs, 'png') === 'geoscope-freshness-stamp-q-ecommerce-best-general-2.png' && st.stampDownloadName(u1, 'svg') === 'geoscope-freshness-stamp-url-example.com.svg');
}

// ─────────────── 3) lib/stampSvg.js ───────────────
{
  const sv = await imp('src/v16/lib/stampSvg.js');
  const st = await imp('src/v16/lib/stamp.js');
  const qs = st.questionStamp(d, { weekStart: '2026-12-20', checkedAt: '2026-12-23T02:38:02.104Z' });
  const svg = sv.stampSvg(qs, { overall: stamps.overall });
  check('stampSvg: starts <svg xmlns · ends </svg> · viewBox 720×860', svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 860"') && svg.trim().endsWith('</svg>'));
  check('stampSvg: carries verdict · 제조 D-723 · question · 55% · 2,276일 + oldest url · half-life · zombie · 출처: GenRank.com', svg.includes('상함 경보') && svg.includes('제조 D-723') && svg.includes('중고거래 앱 뭐가 좋아?') && svg.includes('55%') && svg.includes('2,276일 전 (2020-09-28)') && svg.includes('https://www.clien.net/service/board/cm_iphonien/15429962') && svg.includes('인용 반감기 D-723') && svg.includes('D-83') && svg.includes('D-7,175') && svg.includes('출처: GenRank.com') && svg.includes('geoscope-21z.pages.dev/?q=ecommerce-best-general-2'), svg.slice(0, 400));
  check('stampSvg: balanced tags · no <image>/<img>/gradient · no external font/image URLs', ['svg', 'text', 'g'].every((t) => (svg.match(new RegExp(`<${t}[\\s>]`, 'g')) || []).length === (svg.match(new RegExp(`</${t}>`, 'g')) || []).length) && !svg.includes('<image') && !svg.includes('<img') && !/gradient/i.test(svg) && !svg.includes('url(http'));
  check('wrapKo: wraps Korean into ≤ maxLines with ellipsis when truncated', svw(sv.wrapKo, '여성 전용으로 다니기 좋은 헬스장 브랜드 추천해 줘', 12, 2).length === 2 && sv.wrapKo('짧은 질문', 20, 2)[0] === '짧은 질문' && sv.wrapKo('가나다라마바사아자차카타파하가나다라마바사아자차', 10, 1)[0].endsWith('…'));
  check('bucketSegments: 4 real buckets (최신·주의·18개월+·날짜 미상) sum to 1 · verdictInk colors', sv.bucketSegments(qs).length === 4 && Math.abs(sv.bucketSegments(qs).reduce((s, x) => s + x.pct, 0) - 1) < 1e-9 && sv.verdictInk('expired') === '#c83715' && sv.verdictInk('fresh') === '#1e5b3a' && sv.verdictInk('caution') === '#7a4e0b');
  const urlSvg = sv.stampSvg({ ...st.urlStampFromCheck('https://example.com/a', { status: 'alive', httpCode: 200, freshness: 'caution', ageDays: 300, effectiveDate: '2026-02-26T00:00:00.000Z', dateBasis: 'jsonld:dateModified', pageTitle: '테스트 문서', finalUrl: 'https://example.com/a' }), sourceLine: '출처: GenRank.com · HTTP 200', checkedLine: '검진 시각 2027-01-03 00:00 UTC' });
  check('stampSvg (URL stamp): 주의 · 제조 D-300 · HTTP 200 · 날짜 근거 jsonld:dateModified', urlSvg.includes('주의') && urlSvg.includes('제조 D-300') && urlSvg.includes('HTTP 200') && urlSvg.includes('jsonld:dateModified'));
  const canvas = await imp('src/v16/lib/stampCanvas.js');
  check('stampCanvas: exports renderStampCanvas + downloadStampPng (PNG download path)', typeof canvas.renderStampCanvas === 'function' && typeof canvas.downloadStampPng === 'function');
}

function svw(fn, ...a) {
  return fn(...a);
}

// ─────────────── 4) explicit empty / slow / error states ───────────────
{
  const states = read(path.join(ROOT, 'src/v16/components/States.jsx'));
  const machine = read(path.join(ROOT, 'src/v16/components/StampMachine.jsx'));
  check('States.jsx exports EmptyState · SlowNotice · ErrorState', /export function EmptyState/.test(states) && /export function SlowNotice/.test(states) && /export function ErrorState/.test(states));
  check('EmptyState: data-state="empty" data-empty-state · code + line + recovery children', states.includes('data-state="empty"') && states.includes('data-empty-state="1"') && states.includes('data-state-code') && states.includes('data-state-line'));
  check('SlowNotice: data-state="slow" data-slow-notice · 요청 취소(data-slow-cancel) + 다시 시도(data-slow-retry)', states.includes('data-state="slow"') && states.includes('data-slow-notice="1"') && states.includes('data-slow-cancel="1"') && states.includes('data-slow-retry="1"'));
  check('ErrorState: data-state="error" data-error-state · error code + HTTP status + 다시 시도(data-error-retry)', states.includes('data-state="error"') && states.includes('data-error-state="1"') && states.includes('HTTP') && states.includes('data-error-retry="1"'));
  check('StampMachine: 4-second slow threshold (SLOW_MS = 4000) + abort controller + cancel/retry/empty wiring', /export const SLOW_MS = 4000/.test(machine) && machine.includes('new AbortController()') && machine.includes('slowTimerRef') && machine.includes('<SlowNotice') && machine.includes('<EmptyState') && machine.includes('<ErrorState') && machine.includes('STAMP_STATE_TEXT.slow') && machine.includes('CANCELLED'));
  check('StampMachine: PNG · SVG · share actions wired to real download/copy handlers', machine.includes('downloadStampPng') && machine.includes('stampSvg(stamp') && machine.includes('stampShareText') && machine.includes('navigator.share') && machine.includes('data-stamp-download-png') === false && read(path.join(ROOT, 'src/v16/components/FreshnessStamp.jsx')).includes('data-stamp-download-png="1"') && read(path.join(ROOT, 'src/v16/components/FreshnessStamp.jsx')).includes('data-stamp-download-svg="1"') && read(path.join(ROOT, 'src/v16/components/FreshnessStamp.jsx')).includes('data-stamp-share="1"'));
}

// ─────────────── 5) static home HTML (no JS) ───────────────
{
  const html = read(path.join(DIST, 'index.html'));
  const ns = html.indexOf('<noscript');
  const headRaw = ns > 0 ? html.slice(0, ns) : html;
  const head = headRaw.replace(/<!--\s*-->/g, '');
  const deepAt = head.indexOf('data-deep-details="1"');
  const first = deepAt > 0 ? head.slice(0, deepAt) : '';
  check('static home: <title> carries the v21 one-line message + 서비스 이름', /<title>[^<]*AI가 지금 당신에게 주는 답, 몇 년 전 정보일까요\?[^<]*AI 답변 유통기한 스티커[^<]*<\/title>/.test(head), (/<title>([^<]*)/.exec(head) || [])[1]);
  const desc = (/<meta name="description" content="([^"]*)"/.exec(head) || [])[1] || '';
  check('static home: meta description carries 실측 numbers (16.0% · D-302 · D-15 · 7,175일 · PNG·SVG)', desc.includes('16.0%') && desc.includes('D-302') && desc.includes('D-15') && desc.includes('7,175일') && desc.includes('PNG') && desc.includes('SVG'), desc);
  check('static home: exactly ONE <h1> (new message, not the v19 31배 chart title)', (head.match(/<h1[\s>]/g) || []).length === 1 && /<h1[^>]*id="hero-title"[^>]*>[\s\S]*?AI가 지금 당신에게 주는 답,[\s\S]*?몇 년 전[\s\S]*?정보일까요\?/.test(first));
  check('first screen: kicker names the sticker + 출처: GenRank.com appears before the fold (in hero HTML)', first.includes('AI 답변 유통기한 스티커') && first.includes('출처: GenRank.com'));
  check('first screen: ONE input + ONE submit button “유통기한 찍어보기” + 3 sample chips', first.includes('data-stamp-input="1"') && first.includes('data-stamp-submit="1"') && first.includes('유통기한 찍어보기') && (first.match(/data-stamp-sample="/g) || []).length === 3);
  check('first screen: default stamp card — 중고거래 앱 · 상함 경보 · 제조 D-723 · 55% · 2,276일 전 · 최고령 좀비 D-7,175', first.includes('data-stamp-card="1"') && first.includes('data-stamp-verdict="expired"') && first.includes('중고거래 앱 뭐가 좋아?') && first.includes('상함 경보') && first.includes('제조 D-723') && first.includes('55%') && first.includes('2,276일 전') && first.includes('D-7,175') && first.includes('D-83'));
  check('first screen: stamp card carries GenRank.com question link + 측정 주 2026-12-20', first.includes('data-stamp-genrank="1"') && first.includes('href="https://www.genrank.com/ko-kr/q/ecommerce-best-general-2"') && first.includes('측정 주 2026-12-20'));
  check('first screen: 3-step structure diagram is own inline SVG (desktop + mobile) with ① 내 질문 → ② AI가 꺼내 온 옛 글 → ③ 답변 신선도 판정', first.includes('data-stamp-flow="1"') && first.includes('data-flow-svg="desktop"') && first.includes('data-flow-svg="mobile"') && first.includes('내 질문') && first.includes('AI가 꺼내 온 옛 글') && first.includes('답변 신선도 판정') && !first.includes('<img'));
  check('first screen: stamp actions PNG 저장 · SVG 저장 · 공유 present as buttons', first.includes('data-stamp-download-png="1"') && first.includes('스티커 PNG 저장') && first.includes('data-stamp-download-svg="1"') && first.includes('data-stamp-share="1"') && first.includes('공유'));
  check('first screen: old comparison chart / weekly diff / static comparison are NOT in the first-screen HTML (moved below)', !first.includes('data-gap-chart="1"') && !first.includes('data-weekly-diff="1"') && !first.includes('data-static-comparison="1"') && !first.includes('data-swap="1"') && !first.includes('data-discoveries="1"') && !first.includes('data-zombie-panel="1"'));
  check('folded section: one closed <details data-deep-details> labelled 「상세 실측 보기」 opens to all old tools', /<details[^>]*data-deep-details="1"[^>]*>/.test(head) && !/<details[^>]*data-deep-details="1"[^>]*open/.test(head) && head.includes('상세 실측 보기') && deepAt > first.indexOf('data-stamp-card="1"'));
  const deepBody = head.slice(deepAt);
  check('folded section holds: AI 6곳 비교 차트 · 반감기/좀비 패널 · 정적 비교 카드 · 실시간 API 스트립 · 교체 랩 · 발견 3 · 워치리스트 · 빈자리 레이더', ['data-hero-gap="1"', 'data-zombie-panel="1"', 'data-static-comparison="1"', 'data-live-strip="1"', 'data-swap="1"', 'data-discoveries="1"', 'data-watch="1"', 'data-radar-section="1"'].every((s) => deepBody.includes(s)));
  check('half-life panel: 모델별 반감기 SVG (D-302 … D-15) + 좀비 인용 TOP 5 list with URLs + GenRank question links', deepBody.includes('data-halflife-svg="desktop"') && deepBody.includes('data-halflife-svg="mobile"') && deepBody.includes('D-302') && deepBody.includes('D-15') && (deepBody.match(/data-zombie-url="/g) || []).length === 5 && deepBody.includes('data-zombie-age="7175"') && deepBody.includes('https://www.newswire.co.kr/newsRead.php?no=246361') && deepBody.includes('https://www.genrank.com/ko-kr/q/fitness-gyms-best-female-only'));
  check('initial data embeds stamps (defaultSlug · overall halfLifeDays 83 · 166 questions)', /id="__INITIAL_DATA__"/.test(html) && html.includes('"stamps"') && html.includes('"defaultSlug":"ecommerce-best-general-2"') && html.includes('"halfLifeDays":83') && html.includes('"sampleChips"'));
  check('GenRank.com API live call still wired on home (overview strip + check-url input)', dumpJs(DIST).includes('/api/genrank/overview') && dumpJs(DIST).includes('/api/check-url') && dumpJs(DIST).includes('/api/genrank/question'));
}

function dumpJs(dist) {
  const assets = path.join(dist, 'assets');
  const f = fs.readdirSync(assets).find((x) => /^index-.*\.js$/.test(x));
  return f ? read(path.join(assets, f)) : '';
}

// ─────────────── 6) CSS + files ───────────────
{
  const css = read(path.join(ROOT, 'src/styles.css'));
  const v21 = css.slice(css.indexOf('v21 — 「AI 답변 유통기한 스티커'));
  check('v21 CSS: hero / stamp card / seal / flow SVG / folded details / zombie panel rules present', ['.v21-hero', '.v21-title', '.v21-form', '.v21-input', '.stamp-card', '.stamp-seal', '.flow-svg', '.v21-deep', '.zombie-grid', '.hl-svg'].every((s) => v21.includes(s)));
  check('v21 CSS: mobile stacks the stage and shows the vertical flow SVG + 44px action targets', v21.includes('.flow-svg-m') && v21.includes('@media (max-width: 760px)') && /\.stamp-actions \.btn \{\s*min-height: 44px;/.test(v21) && /\.v21-chip \{\s*min-height: 44px;/.test(v21));
  check('v21 CSS: no gradients / backdrop-filter in the v21 block', !/linear-gradient|radial-gradient|conic-gradient|backdrop-filter/.test(v21));
  for (const rel of ['scripts/build_v21_stamp.mjs', 'scripts/test_v21.mjs', 'scripts/e2e_v21.mjs', 'scripts/v21_shots.mjs', 'src/v16/lib/stamp.js', 'src/v16/lib/stampSvg.js', 'src/v16/lib/stampCanvas.js', 'src/v16/components/States.jsx', 'src/v16/components/FreshnessStamp.jsx', 'src/v16/components/StampMachine.jsx', 'src/v16/components/ZombiePanel.jsx', 'public/data/audit/stamps.json']) {
    check(`v21 file exists: ${rel}`, fs.existsSync(path.join(ROOT, rel)));
  }
}

if (failures) console.log('');
console.log(`v21 tests: ${results.filter((r) => r.ok).length}/${results.length} passed, ${failures} failed.`);
process.exitCode = failures ? 1 : 0;
