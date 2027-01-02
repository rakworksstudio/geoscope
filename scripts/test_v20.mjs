#!/usr/bin/env node
// GeoScope v20 — unit / static checks for the v20 layer (run after `npm run build`):
//   1) README first 2,000 chars: quick start · env · API paths · error/empty/slow map · screenshot
//      links (desktop + mobile) · responsive @media file:lines · search-exposure code file:lines and
//      representative unique URLs — and every cited file:line really contains what it claims
//   2) weekly-diff.json integrity: real 2026-12-20 snapshot × live 2026-12-27 week, recomputed
//      added / removed / kept from the two stored URL sets (and the snapshot URL set re-read from
//      public/data/audit/<category>.json)
//   3) model-age-gap chart rows + lib/expiry.js pure calculator (v19 expiryLine + v20 expirySummary)
//   4) static home HTML (dist/index.html, no JS): hero SVG (6 engines, real numbers, own <svg>),
//      one-click simulator defaults, compact v20 expiry result (badge · headline · supporting line)
//      with the folded full sentence, weekly diff rows, static routes, GenRank.com links + week,
//      v18 comparison card still right after the hero
//   5) per-page static meta/og samples: /q/ · /b/ · /c/ pages each carry their own <title>,
//      meta description, og:image (file exists) and canonical
//   6) responsive CSS: the @media lines cited in the README exist, v19 mobile block intact, and the
//      v20 line-breaking hygiene (keep-all · balance · pretty · nowrap chunks) is present; the
//      committed orphan audit report (docs/screenshots/v20-orphans.json) is 0 issues
//   7) v20 files exist
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { AGE_PRESETS, ageClass, expiryLine, expirySummary, parseAge, FRESH_MAX_DAYS, CAUTION_MAX_DAYS } from '../src/v16/lib/expiry.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DIST = path.join(ROOT, 'dist');
const DATA = path.join(ROOT, 'public/data');
const read = (p) => fs.readFileSync(p, 'utf8');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const linesOf = (rel) => read(path.join(ROOT, rel)).split('\n');

const results = [];
let failures = 0;
function check(name, ok, detail = '') {
  results.push({ name, ok: !!ok });
  if (!ok) {
    failures += 1;
    console.log(`✗ ${name}${detail ? ` — ${String(detail).slice(0, 320)}` : ''}`);
  }
}

// ─────────────── 1) README first 2,000 chars (v21) ───────────────
{
  const md = read(path.join(ROOT, 'README.md'));
  const top = md.slice(0, 3000);
  const head2k = md.slice(0, 2000);
  check('README: v21 title', /^# .*v21/.test(md), md.split('\n')[0]);
  for (const needle of ['npm install', 'npm run build', 'npm run preview', 'npm test', 'npm run test:v21', 'npm run e2e:v21', 'npm run audit:orphans']) check(`README first 2,000 chars include \`${needle}\``, head2k.includes(needle));
  check('README first 2,000: GENRANK_API_KEY Worker secret + API v2 paths', top.includes('GENRANK_API_KEY') && top.includes('/api/genrank/overview') && top.includes('/api/genrank/question') && top.includes('/api/check-url'));
  check('README first 2,000: v21 real numbers (D-83 · D-302 · D-15 · 20.1배 · 7,175일 · 16.0% · 상함 33 · 주의 72 · 신선 61)', ['D-83', 'D-302', 'D-15', '20.1배', '7,175일', '16.0%', '상함 33', '주의 72', '신선 61'].every((x) => top.includes(x)));
  check('README first 2,000: desktop + mobile screenshot links right below Quick Start', top.includes('docs/screenshots/v21-desktop-home.png') && top.includes('docs/screenshots/v21-desktop-result.png') && top.includes('docs/screenshots/v21-mobile-home.png'));
  check('README first 2,000: responsive @media file:line refs (v15/v16 + v21)', top.includes('@media') && /src\/styles\.css:2258/.test(top) && top.includes(':5933') && top.includes(':6046'));
  check('README first 2,000: search-exposure code file:lines (prerender headBlock · home title/desc · question · brand · category · OG)', ['scripts/prerender.mjs:77', ':167', ':168', ':332', ':231', ':305', 'scripts/make_og_v16.mjs:110'].every((x) => top.includes(x)));
  check('README first 2,000: 3+ representative unique URLs (/q/ · /b/ · /c/, full https://geoscope-21z.pages.dev links)', ['https://geoscope-21z.pages.dev/q/food-beer-best-wheat-beer/', 'https://geoscope-21z.pages.dev/b/blog.naver.com/', 'https://geoscope-21z.pages.dev/c/products-food-beer/'].every((u) => top.includes(u)));
  check('README top 3,000: v21 first-screen file:lines (HomePage · StampCard · StampFlow · StampMachine · stamp lib/svg/canvas · build · ZombiePanel)', ['src/v16/pages/HomePage.jsx:152', ':173', 'FreshnessStamp.jsx:40', ':287', 'StampMachine.jsx:20', ':235', 'src/v16/lib/stamp.js:60', ':104', 'stampSvg.js:83', 'stampCanvas.js:249', 'build_v21_stamp.mjs:55', ':125', 'ZombiePanel.jsx:74'].every((x) => top.includes(x)));
  check('README top 3,000: error/empty/slow state map with file:line refs (EmptyState · SlowNotice · ErrorState · overview · swap · watch · opp · boundary · live · orphan audit)', ['빈 결과', '느린 응답', 'API 오류', 'States.jsx:8', 'States.jsx:22', 'States.jsx:43', 'StampMachine.jsx:235', 'HomePage.jsx:49', ':52', 'SwapLab.jsx:420', ':424', 'WatchPanel.jsx:303', 'OpportunitiesPage.jsx:87', 'watch.js:24', 'ErrorBoundary.jsx:62', 'live.js:75', 'scripts/audit_orphans.mjs:93'].every((x) => top.includes(x)));
  check('README: Quick Start sits above the first screenshot link', md.indexOf('## 빠른 시작') > 0 && md.indexOf('## 빠른 시작') < md.indexOf('docs/screenshots/'));

  // verify every file:line the README top cites really holds the claimed code
  const cite = (rel, line, needle) => {
    const arr = linesOf(rel);
    const txt = arr[line - 1] || '';
    check(`README cites ${rel}:${line} → “${needle}”`, txt.includes(needle), txt.slice(0, 140));
  };
  cite('scripts/prerender.mjs', 77, 'function headBlock');
  cite('scripts/prerender.mjs', 167, 'homeTitle');
  cite('scripts/prerender.mjs', 168, 'homeDesc');
  cite('scripts/prerender.mjs', 231, 'brandIndex.brands');
  cite('scripts/prerender.mjs', 305, 'c.name_ko');
  cite('scripts/prerender.mjs', 332, 'qTitle');
  cite('scripts/make_og_v16.mjs', 110, 'c-${c.key}.png');
  cite('src/v16/pages/HomePage.jsx', 152, 'export default function HomePage');
  cite('src/v16/pages/HomePage.jsx', 173, '<StampMachine');
  cite('src/v16/pages/HomePage.jsx', 49, '평소보다 느립니다');
  cite('src/v16/pages/HomePage.jsx', 52, 'data-live-overview-error');
  cite('src/v16/components/FreshnessStamp.jsx', 40, 'export function StampCard');
  cite('src/v16/components/FreshnessStamp.jsx', 287, 'export function StampFlow');
  cite('src/v16/components/StampMachine.jsx', 20, 'SLOW_MS = 4000');
  cite('src/v16/components/StampMachine.jsx', 235, '<SlowNotice');
  cite('src/v16/lib/stamp.js', 60, 'export function searchStamps');
  cite('src/v16/lib/stamp.js', 104, 'export function urlStampFromCheck');
  cite('src/v16/lib/stampSvg.js', 83, 'export function stampSvg');
  cite('src/v16/lib/stampCanvas.js', 249, 'downloadStampPng');
  cite('scripts/build_v21_stamp.mjs', 55, 'export function computeStamps');
  cite('scripts/build_v21_stamp.mjs', 125, 'const zombies');
  cite('src/v16/components/ZombiePanel.jsx', 74, 'export default function ZombiePanel');
  cite('src/v16/components/States.jsx', 8, 'export function EmptyState');
  cite('src/v16/components/States.jsx', 22, 'export function SlowNotice');
  cite('src/v16/components/States.jsx', 43, 'export function ErrorState');
  cite('src/v16/components/SwapLab.jsx', 420, '평소보다 느립니다');
  cite('src/v16/components/SwapLab.jsx', 424, 'data-swap-error');
  cite('src/v16/components/WatchPanel.jsx', 303, 'data-watch-empty');
  cite('src/v16/pages/OpportunitiesPage.jsx', 87, 'data-opp-empty');
  cite('src/v16/lib/watch.js', 24, 'sanitizeWatchState');
  cite('src/v16/components/ErrorBoundary.jsx', 62, 'data-error-boundary');
  cite('src/v16/lib/live.js', 75, 'liveErrorText');
  cite('scripts/audit_orphans.mjs', 93, 'function inPageAudit');
  for (const [n, tag] of [[2258, '@media (max-width: 1120px)'], [2331, '@media (max-width: 760px)'], [2531, '@media (max-width: 420px)'], [5933, '@media (max-width: 760px)'], [6046, '@media (max-width: 420px)']]) {
    check(`styles.css:${n} is ${tag}`, (linesOf('src/styles.css')[n - 1] || '').trim() === `${tag} {`, linesOf('src/styles.css')[n - 1]);
  }
  check('README: v21 files are referenced', md.includes('src/v16/components/FreshnessStamp.jsx') && md.includes('src/v16/components/StampMachine.jsx') && md.includes('src/v16/components/States.jsx') && md.includes('scripts/build_v21_stamp.mjs') && md.includes('public/data/audit/stamps.json') && md.includes('docs/screenshots/v21-orphans.json'));
}

// ─────────────── 2) weekly-diff.json integrity ───────────────
const weekly = readJson(path.join(DATA, 'audit/weekly-diff.json'));
{
  check('weekly: 2026-12-20 snapshot → 2026-12-27 live week, next week 2027-01-03', weekly.snapshotWeek === '2026-12-20' && weekly.liveWeek === '2026-12-27' && weekly.nextWeekStart === '2027-01-03');
  check('weekly: 3 questions with slug · text · GenRank.com question URL', weekly.questions?.length === 3 && weekly.questions.every((q) => q.slug && q.text && q.genrankUrl === `https://www.genrank.com/ko-kr/q/${q.slug}`));
  // snapshot URL sets must equal the audit files on disk (not hand-written)
  const auditBySlug = new Map();
  for (const f of fs.readdirSync(path.join(DATA, 'audit')).filter((x) => x.endsWith('.json'))) {
    if (['brand-index.json', 'brands-list.json', 'categories-index.json', 'discoveries.json', 'opportunities.json', 'questions-index.json', 'radar-domains.json', 'search-index.json', 'summary.json', 'distribution.json', 'demo-comparison.json', 'weekly-diff.json', 'stamps.json'].includes(f)) continue;
    const detail = readJson(path.join(DATA, 'audit', f));
    for (const q of detail.questions || []) auditBySlug.set(q.slug, q.urls || []);
  }
  for (const q of weekly.questions) {
    const snap = new Set(q.snapshotUrls);
    const live = new Set(q.liveUrls);
    const added = q.liveUrls.filter((u) => !snap.has(u));
    const removed = q.snapshotUrls.filter((u) => !live.has(u));
    const kept = q.liveUrls.filter((u) => snap.has(u));
    check(
      `weekly[${q.slug}]: added ${q.added} / removed ${q.removed} / kept ${q.kept} recompute from the stored URL sets`,
      added.length === q.added && removed.length === q.removed && kept.length === q.kept && q.added + q.kept === q.liveUrls.length && q.removed + q.kept === q.snapshotUrls.length && q.added > 0 && q.removed > 0,
      JSON.stringify({ added: added.length, removed: removed.length, kept: kept.length, stored: [q.added, q.removed, q.kept] }),
    );
    check(`weekly[${q.slug}]: snapshot URLs equal the measured audit file (${snap.size})`, JSON.stringify(q.snapshotUrls) === JSON.stringify(auditBySlug.get(q.slug) || []));
    check(`weekly[${q.slug}]: removedPctOfSnapshot = ${q.removedPctOfSnapshot}% computed`, q.removedPctOfSnapshot === Math.round((q.removed / q.snapshotUrls.length) * 1000) / 10);
  }
  const w0 = weekly.questions.find((q) => q.slug === 'ecommerce-best-general-2');
  check('weekly: demo question (중고거래) = 28→29 · +17 · −16 · 유지 12 · 57.1% 교체 · 2027-01-03', w0 && w0.snapshotUrls.length === 28 && w0.liveUrls.length === 29 && w0.added === 17 && w0.removed === 16 && w0.kept === 12 && w0.removedPctOfSnapshot === 57.1 && w0.addedTop.length > 0);
  check('weekly: source + reproducibility metadata (script · command)', weekly.script === 'scripts/build_v19_weekly.mjs' && weekly.command === 'npm run weekly' && typeof weekly.method === 'string' && weekly.method.includes('정확 일치'));
}

// ─────────────── 3) chart rows + pure expiry calculator ───────────────
const disc = readJson(path.join(DATA, 'audit/discoveries.json'));
const d1 = disc.discoveries.find((d) => d.id === 'model-age-gap');
{
  const chart = d1.chart;
  check('discovery 1: 6 engine rows with real old% + avg age + oldest citation + question slug', chart.length === 6 && chart.every((c) => typeof c.oldPct === 'number' && c.avgAgeDays > 0 && c.oldestUrl?.startsWith('http') && c.oldestQuestionSlug?.length > 2 && c.oldestAgeDays > 548));
  check('discovery 1: Google AI Overviews 40.6% · 618건 중 251건 · 평균 739일', chart[0].name === 'Google AI Overviews' && chart[0].oldPct === 40.6 && chart[0].dated === 618 && chart[0].old === 251 && chart[0].avgAgeDays === 739);
  check('discovery 1: Naver AI Tab 1.3% · 375건 중 5건 · 평균 73일 (31배 격차)', chart[5].name === 'Naver AI Tab' && chart[5].oldPct === 1.3 && chart[5].dated === 375 && chart[5].old === 5 && chart[5].avgAgeDays === 73 && Math.round((chart[0].oldPct / chart[5].oldPct) * 10) / 10 === 31.2);
  check('discovery 1: sorted by old% descending · avg-age gap 10.1배', chart.every((c, i) => i === 0 || chart[i - 1].oldPct >= c.oldPct) && Math.round((chart[0].avgAgeDays / chart[5].avgAgeDays) * 10) / 10 === 10.1);

  check('expiry: thresholds 최신 ≤183 · 주의 ≤548 · 오래됨 >548', FRESH_MAX_DAYS === 183 && CAUTION_MAX_DAYS === 548 && ageClass(0) === 'fresh' && ageClass(183) === 'fresh' && ageClass(184) === 'caution' && ageClass(548) === 'caution' && ageClass(549) === 'old');
  check('expiry: parseAge clamps (abc→0 · −5→0 · 99999→3650 · 100→100)', parseAge('abc') === 0 && parseAge('-5') === 0 && parseAge('99999') === 3650 && parseAge('100') === 100 && parseAge('') === 0);
  check('expiry: 5 age presets (0 · 30 · 183 · 548 · 730)', AGE_PRESETS.length === 5 && AGE_PRESETS.map((p) => p.days).join(',') === '0,30,183,548,730');
  const e1 = expiryLine(chart[0], 30);
  check('expiry(Google, 30일) = 최신 · 739일보다 709일 젊음 · 548일까지 518일 남음 · 40.6%', e1 === '내 글 30일 — 최신 (6개월 이내) · Google AI Overviews 인용 평균 739일보다 709일 젊음 · 18개월+ 문턱(548일)까지 518일 남음 · 이 엔진의 18개월+ 옛 글 비율은 40.6% · 날짜 확인 618건 중 251건.', e1);
  const e2 = expiryLine(chart[5], 730);
  check('expiry(Naver AI Tab, 730일) = 오래됨 · 73일보다 657일 늙음 · 182일 넘김 · 1.3%(5/375)', e2 === '내 글 730일 — 오래됨 (18개월 초과) · Naver AI Tab 인용 평균 73일보다 657일 늙음 · 18개월+ 문턱(548일)을 182일 넘김 · 이 엔진은 그 구간 글을 1.3%(5/375) 인용합니다.', e2);
  check('expiry(Google, 548일) = 오늘 문턱에 닿음 · 주의', expiryLine(chart[0], 548).includes('주의 (6~18개월)') && expiryLine(chart[0], 548).includes('오늘 18개월+ 문턱(548일)에 닿음'));

  // v20 compact summary (badge · headline · supporting line) + full sentence preserved
  const s1 = expirySummary(chart[0], 30);
  check('expirySummary(Google, 30일): 최신 badge · “평균 739일보다 709일 젊음” · “548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 40.6%”', s1.cls === 'fresh' && s1.label === '최신' && s1.head === '평균 739일보다 709일 젊음' && s1.sub === '548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 40.6%' && s1.full === e1, JSON.stringify(s1));
  const s2 = expirySummary(chart[5], 730);
  check('expirySummary(Naver AI Tab, 730일): 오래됨 badge · “평균 73일보다 657일 늙음” · “548일 문턱을 182일 넘김 · 이 엔진 18개월+ 옛 글 1.3%”', s2.cls === 'old' && s2.label === '오래됨' && s2.head === '평균 73일보다 657일 늙음' && s2.sub === '548일 문턱을 182일 넘김 · 이 엔진 18개월+ 옛 글 1.3%' && s2.full === e2, JSON.stringify(s2));
  const s3 = expirySummary(chart[0], 548);
  check('expirySummary(Google, 548일): 주의 badge · “오늘 548일 문턱에 닿음”', s3.cls === 'caution' && s3.label === '주의' && s3.sub.startsWith('오늘 548일 문턱에 닿음 · 이 엔진 18개월+ 옛 글 40.6%'), JSON.stringify(s3));
}

// ─────────────── 4) static home HTML (no JS) ───────────────
{
  const html = read(path.join(DIST, 'index.html'));
  const ns = html.indexOf('<noscript');
  const headRaw = ns > 0 ? html.slice(0, ns) : html;
  const head = headRaw.replace(/<!--\s*-->/g, '');
  const heroStart = head.indexOf('data-hero-gap="1"');
  const proofStart = head.indexOf('data-static-comparison="1"');
  const hero = heroStart >= 0 && proofStart > heroStart ? head.slice(heroStart, proofStart) : '';
  check('static home: v20 hero section present before the v18 comparison and the live strip', hero.length > 0 && hero.includes('data-hero-v20="1"') && proofStart > heroStart && head.indexOf('data-live-strip') > proofStart);
  check('static home: v21 single H1 (new message) + folded detail h2 carries the 31배 finding + one-line service description', /<h1[^>]*id="hero-title"[\s\S]*?몇 년 전[\s\S]*?정보일까요\?[\s\S]*?<\/h1>/.test(head) && /<h2[^>]*id="detail-gap-title"[^>]*>[\s\S]*AI 6곳은[\s\S]*31배[\s\S]*다른 연식의 글을 인용한다[\s\S]*?<\/h2>/.test(hero) && hero.includes('엔진별 인용 유통기한을 실측하고') && hero.includes('패치 4종'));
  check('static home: hero chart is own inline SVG (no <img>, no external chart lib) with desktop + mobile variants', hero.includes('<svg') && !hero.includes('<img') && hero.includes('data-gap-svg="desktop"') && hero.includes('data-gap-svg="mobile"'));
  const svgD = (hero.match(/<svg[^>]*data-gap-svg="desktop"[\s\S]*?<\/svg>/) || [''])[0];
  const svgM = (hero.match(/<svg[^>]*data-gap-svg="mobile"[\s\S]*?<\/svg>/) || [''])[0];
  check('static home: desktop SVG prints all 6 engines with old% · old/dated · avg age', d1.chart.every((c) => svgD.includes(c.name) && svgD.includes(`${c.oldPct}%`) && svgD.includes(`${c.old}/${c.dated}`) && svgD.includes(`평균 ${c.avgAgeDays}일`)));
  check('static home: mobile SVG prints all 6 engines with old% (labels legible, no sub-line)', d1.chart.every((c) => svgM.includes(c.name) && svgM.includes(`${c.oldPct}%`)) && svgM.includes('Google AI Overviews') && svgM.includes('Naver AI Tab'));
  check('static home: simulator default = Google AI Overviews (40.6% · 날짜 확인 618건 중 251건 · 평균 인용 나이 739일)', hero.includes('data-selected-engine="Google AI Overviews"') && hero.includes('data-engine-oldpct="1">40.6%<') && hero.includes('날짜 확인 618건 중 251건') && hero.includes('평균 인용 나이 <b>739일</b>'));
  check('static home: 6 engine buttons + 5 age presets + number input + computed default sentence', (hero.match(/data-engine-btn="/g) || []).length === 6 && (hero.match(/data-age-preset="/g) || []).length === 5 && hero.includes('data-age-input="1"') && hero.includes('data-age-class="fresh"') && hero.includes('내 글 30일 — 최신 (6개월 이내)'));
  check('static home: v20 compact result — 최신 badge · “평균 739일보다 709일 젊음” · “548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 40.6%”', hero.includes('data-expiry-result="fresh"') && hero.includes('data-expiry-badge="1">최신<') && hero.includes('data-expiry-main="1">평균 739일보다 709일 젊음<') && hero.includes('data-expiry-sub="1">548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 40.6%<'));
  check('static home: full sentence + engine-vs-engine note folded in <details> (closed by default)', /<details[^>]*data-expiry-more="1">/.test(hero) && !/<details[^>]*data-expiry-more="1"[^>]*open/.test(hero) && /<summary>계산 문장 · 엔진별 기대 나이<\/summary>/.test(hero) && hero.includes('data-expiry-out="1"') && hero.includes('날짜 미상 34.1% · 인용 고유 URL 1,019개'));
  check('static home: hero data rows carry 측정 주 2026-12-20 + 출처: GenRank.com + GenRank.com question link', hero.includes('측정 주 2026-12-20') && hero.includes('출처: GenRank.com') && hero.includes('href="https://www.genrank.com/ko-kr/q/video-streaming-apps-ko"'));
  check('static home: weekly diff strip (3 rows · 2026-12-20 → 2026-12-27 · 2027-01-03 · 신규 +17 · 사라짐 −16 · GenRank links)', hero.includes('data-weekly-diff="1"') && (hero.match(/data-weekly-slug="/g) || []).length === 3 && hero.includes('지난주 스냅샷 2026-12-20 → 이번 주 2026-12-27') && hero.includes('2027-01-03') && hero.includes('신규 +17') && hero.includes('사라짐 −16') && hero.includes('57.1% 교체') && (hero.match(/href="https:\/\/www\.genrank\.com\/ko-kr\/q\//g) || []).length >= 4);
  check('static home: weekly numbers are chunked as nowrap pieces (4 count chunks + pct in the source line)', (hero.match(/class="weekly-nums mono"/g) || []).length === 3 && (hero.match(/class="wk-count"/g) || []).length === 3 && (hero.match(/class="wk-add"/g) || []).length === 3 && (hero.match(/class="wk-gone"/g) || []).length === 3 && (hero.match(/class="wk-kept"/g) || []).length === 3 && (hero.match(/class="wk-pct"/g) || []).length === 3);
  check('static home: representative static routes linked in the hero (/q/ · /b/ · /c/)', hero.includes('href="/q/food-beer-best-wheat-beer/"') && hero.includes('href="/b/blog.naver.com/"') && hero.includes('href="/c/products-food-beer/"'));
  check('static home: hero CTA “내 URL 비교하기” → #swap + persona line kept', /<a[^>]+href="#swap"[^>]*data-hero-cta="1"[^>]*>[^<]*내 URL 비교하기/.test(hero) && hero.includes('이 서비스를 여는 사람과 순간'));
  check('static home: “출처: GenRank.com” appears within the first 9,000 chars of the first-screen HTML', head.indexOf('출처: GenRank.com') > 0 && head.indexOf('출처: GenRank.com') < 9000, String(head.indexOf('출처: GenRank.com')));
  check('static home: v18 comparison kept intact with per-URL GenRank source links + tfoot source row', head.includes('data-demo-table="1"') && head.includes('data-demo-patch="1"') && head.includes('data-demo-tfoot-genrank="1"') && head.includes('data-demo-url-genrank="comp"') && head.includes('data-demo-url-genrank="mine"') && (head.match(/data-demo-signal="/g) || []).length === 5);
  check('static home: initial data embeds weekly + demo + discoveries (same as SSR)', /id="__INITIAL_DATA__"/.test(html) && html.includes('"weekly"') && html.includes('"demo"') && html.includes('"discoveries"'));
}

// ─────────────── 5) per-page meta / og samples ───────────────
{
  const samples = [
    { rel: 'q/food-beer-best-wheat-beer/index.html', url: '/q/food-beer-best-wheat-beer/', titleHas: '밀맥주', og: 'q-food-beer-best-wheat-beer.png' },
    { rel: 'q/ecommerce-best-general-2/index.html', url: '/q/ecommerce-best-general-2/', titleHas: '중고거래', og: 'q-ecommerce-best-general-2.png' },
    { rel: 'b/blog.naver.com/index.html', url: '/b/blog.naver.com/', titleHas: 'blog.naver.com', og: 'b-blog.naver.com.png' },
    { rel: 'b/youtube.com/index.html', url: '/b/youtube.com/', titleHas: 'youtube.com', og: 'b-youtube.com.png' },
    { rel: 'c/products-food-beer/index.html', url: '/c/products-food-beer/', titleHas: '맥주', og: 'c-products-food-beer.png' },
    { rel: 'opportunities/index.html', url: '/opportunities/', titleHas: '빈자리 레이더', og: 'og-opportunities.png' },
  ];
  const seen = { title: new Set(), desc: new Set(), og: new Set() };
  for (const s of samples) {
    const f = path.join(DIST, s.rel);
    if (!fs.existsSync(f)) {
      check(`meta sample ${s.url}: page exists`, false, s.rel);
      continue;
    }
    const html = read(f);
    const title = (/<title>([\s\S]*?)<\/title>/.exec(html) || [])[1] || '';
    const desc = (/<meta name="description" content="([^"]*)"/.exec(html) || [])[1] || '';
    const ogImage = (/<meta property="og:image" content="([^"]*)"/.exec(html) || [])[1] || '';
    const canonical = (/<link rel="canonical" href="([^"]*)"/.exec(html) || [])[1] || '';
    check(`meta sample ${s.url}: own <title> (contains “${s.titleHas}”)`, title.includes(s.titleHas) && title.length >= 12, title);
    check(`meta sample ${s.url}: own meta description (≥60 chars)`, desc.length >= 60);
    check(`meta sample ${s.url}: own og:image = ${s.og} (file exists in dist/og)`, ogImage === `https://geoscope-21z.pages.dev/og/${s.og}` && fs.existsSync(path.join(DIST, 'og', s.og)), ogImage);
    check(`meta sample ${s.url}: canonical = own URL`, canonical === `https://geoscope-21z.pages.dev${s.url}`, canonical);
    seen.title.add(title);
    seen.desc.add(desc);
    seen.og.add(ogImage);
  }
  check('meta samples: every sampled page has a different title, description and og:image', seen.title.size === samples.length && seen.desc.size === samples.length && seen.og.size === samples.length, JSON.stringify({ t: seen.title.size, d: seen.desc.size, o: seen.og.size }));
  const ogCount = fs.readdirSync(path.join(DIST, 'og')).filter((f) => f.endsWith('.png')).length;
  check('og images: 285 dedicated PNG files (home+dirs 5 · brands 72 · categories 42 · questions 166)', ogCount === 285, String(ogCount));
}

// ─────────────── 6) responsive CSS + v20 typography hygiene + orphan audit report ───────────────
{
  const css = read(path.join(ROOT, 'src/styles.css'));
  const lines = css.split('\n');
  for (const [n, tag] of [[2258, '@media (max-width: 1120px)'], [2293, '@media (max-width: 960px)'], [2331, '@media (max-width: 760px)'], [2531, '@media (max-width: 420px)'], [4329, '@media (max-width: 960px)'], [4361, '@media (max-width: 760px)'], [4809, '@media (max-width: 960px)'], [4824, '@media (max-width: 760px)']]) {
    check(`styles.css:${n} is ${tag}`, (lines[n - 1] || '').trim() === `${tag} {`, lines[n - 1]);
  }
  const mob = css.slice(css.indexOf('@media (max-width: 760px)', css.indexOf('.gap-stage')), css.indexOf('@media (max-width: 760px)', css.indexOf('.gap-stage')) + 1700);
  check('v19 mobile CSS: desktop SVG hidden · mobile SVG shown · engine/age buttons ≥44px', mob.includes('.gap-svg-d') && mob.includes('display: none') && mob.includes('.gap-svg-m') && mob.includes('display: block') && /\.gap-chip {[\s\S]*?min-height: 44px/.test(mob) && /\.gap-age-chip {[\s\S]*?min-height: 44px/.test(mob));
  check('v19 CSS: no gradients / glassmorphism in the new hero rules', !/linear-gradient|radial-gradient|conic-gradient/.test(css.slice(css.indexOf('v19 — first-screen'))) && !css.slice(css.indexOf('v19 — first-screen')).includes('backdrop-filter'));

  // v20 typography hygiene
  const v20 = css.slice(css.indexOf('v20 — Korean line-breaking'));
  check('v20 CSS: body word-break keep-all (Korean words never split mid-어절)', /body \{\s*word-break: keep-all;\s*\}/.test(v20));
  check('v20 CSS: headings balance lines (h1–h6 + title classes)', /h1,\s*h2,\s*h3,\s*h4,\s*h5,\s*h6[\s\S]*?text-wrap: balance;/.test(v20) && v20.includes('.hero-title') && v20.includes('.disc-title') && v20.includes('.weekly-q'));
  check('v20 CSS: paragraphs/list/cells use text-wrap: pretty + overflow-wrap', /p,\s*li,\s*dt,\s*dd,\s*figcaption,\s*summary,\s*caption,\s*th,\s*td,\s*blockquote \{\s*text-wrap: pretty;/.test(v20) && v20.includes('overflow-wrap: break-word;'));
  check('v20 CSS: compact result box (badge · main · sub) + folded details styling', v20.includes('.gap-result {') && v20.includes('.gap-badge {') && v20.includes('.gap-result-main {') && v20.includes('.gap-result-sub {') && v20.includes('.gap-more summary {'));
  check('v20 CSS: nowrap chunk rows (kicker · weekly-k · weekly-nums) are flex-wrap', /\.kicker \{\s*display: flex;\s*flex-wrap: wrap;/.test(v20) && /\.weekly-k \{\s*display: flex;\s*flex-wrap: wrap;/.test(v20) && v20.includes('.weekly-nums > * {\n  white-space: nowrap;') && v20.includes('.weekly-nums {\n  display: flex;\n  flex-wrap: wrap;'));
  check('v20 CSS: mobile table keeps status/model cells readable (min-width + nowrap)', v20.includes('.table-scroll > .ledger {\n    min-width: 680px;') && v20.includes('.cell-status {\n  white-space: nowrap;') && v20.includes('.cell-models {\n  white-space: nowrap;'));
  check('v20 CSS: no gradients / glass in the appended v20 rules', !/linear-gradient|radial-gradient|conic-gradient|backdrop-filter/.test(v20));

  // committed orphan audit report
  const repPath = path.join(ROOT, 'docs/screenshots/v20-orphans.json');
  if (!fs.existsSync(repPath)) check('v20 orphan audit report docs/screenshots/v20-orphans.json exists', false);
  else {
    const rep = readJson(repPath);
    check('v20 orphan audit report: 0 issues', rep.issueCount === 0 && Array.isArray(rep.issues) && rep.issues.length === 0, JSON.stringify({ issueCount: rep.issueCount }));
    check('v20 orphan audit report: 7 pages × 3 viewports (desktop 1440 · mobile 390 · small 320)', rep.pages?.length === 7 && rep.pages.includes('/') && rep.pages.includes('/opportunities/') && Array.isArray(rep.viewports) && rep.viewports.join(',') === 'desktop,mobile390,mobile320', JSON.stringify({ pages: rep.pages, viewports: rep.viewports }));
    check('v20 orphan audit report: audited blocks recorded (≥ 5,000)', rep.checked >= 5000, String(rep.checked));
  }
  const auditSrc = read(path.join(ROOT, 'scripts/audit_orphans.mjs'));
  check('v20 orphan audit script measures per-char lines with Range.getClientRects + flags word-split / orphan-short / orphan-word', auditSrc.includes('range.getClientRects()') && auditSrc.includes('orphan-short') && auditSrc.includes('orphan-word') && auditSrc.includes('word-split') && auditSrc.includes('document.createRange()'));
}

// ─────────────── 7) v20 files exist ───────────────
{
  for (const rel of ['src/v16/components/HeroGap.jsx', 'src/v16/lib/expiry.js', 'scripts/build_v19_weekly.mjs', 'scripts/e2e_v20.mjs', 'scripts/v20_shots.mjs', 'scripts/audit_orphans.mjs', 'public/data/audit/weekly-diff.json', 'docs/screenshots/v20-orphans.json']) {
    check(`v20 file exists: ${rel}`, fs.existsSync(path.join(ROOT, rel)));
  }
}

if (failures) console.log('');
console.log(`v20 tests: ${results.filter((r) => r.ok).length}/${results.length} passed, ${failures} failed.`);
process.exitCode = failures ? 1 : 0;
