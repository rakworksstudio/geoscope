#!/usr/bin/env node
// GeoScope v3 — Playwright E2E for the raw-answer backdata (AI 6 surfaces' verbatim answers)
// and the home "this week's 3 highlights" additions, on top of the v2 dashboard.
// Usage: node scripts/e2e_v3.mjs   (with the built dist/ served at GEOSCOPE_URL)
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const { chromium } = require(process.env.PW_MODULE || '/workspace/.cache/tools/pw/node_modules/playwright');

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
const SHOTS = path.join(ROOT, 'raw/screenshots');
fs.mkdirSync(SHOTS, { recursive: true });

const BASE = process.env.GEOSCOPE_URL || 'http://127.0.0.1:4173/genrank-contest/';
const results = [];
let failures = 0;
function check(name, cond, detail = '') {
  if (!cond) failures += 1;
  results.push({ ok: !!cond, name, detail: cond ? '' : String(detail).slice(0, 400) });
}

const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const meta = readJson(path.join(DATA, 'meta.json'));
const index = readJson(path.join(DATA, 'index.json'));
const qIndex = readJson(path.join(DATA, 'questions_index.json'));
const qDocs = new Map(qIndex.categories.map((c) => [c.key, readJson(path.join(DATA, 'questions', `${c.key}.json`))]));
const WEEK = meta.latest_week_start;
const highlights = qIndex.highlights;
const SERVICES_FOOD = readJson(path.join(DATA, 'categories', 'services-food.json'));
const FOOD_QUESTIONS = readJson(path.join(DATA, 'questions', 'services-food.json'));
const LIVE_KEY = 'services-health-dental';
const FAKE_API_KEY = 'grk_' + 'e2etest00000000';

// ---------- local mock of the GenRank.com API v2 proxy (worker / Vercel shape) ----------
// Used by the live-mode section: answers ?health=1 and ?path=/categories/... from the
// static snapshot, remapping services-food into the non-collected category 서비스-치과.
function liveResultPayload(q) {
  return {
    question: { id: q.id, slug: q.slug, text: q.text, intent: q.intent, topic: q.topic, status: 'active', categories: [LIVE_KEY] },
    week_start: q.week_start,
    methodology_version: q.methodology_version,
    models: q.models,
    responses: q.responses,
    entities: q.entities,
  };
}
function startMockProxy() {
  const log = [];
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://127.0.0.1');
    const cors = {
      'access-control-allow-origin': '*',
      'access-control-allow-methods': 'GET, OPTIONS',
      'access-control-allow-headers': 'Content-Type, X-GenRank-Api-Key',
    };
    const apiKey = req.headers['x-genrank-api-key'] || '';
    log.push({ method: req.method, path: url.searchParams.get('path') || url.pathname, search: url.search, apiKey });
    if (req.method === 'OPTIONS') {
      res.writeHead(204, cors);
      return res.end();
    }
    const send = (status, obj, extra = {}) => {
      res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', ...cors, ...extra });
      res.end(JSON.stringify(obj));
    };
    if (url.searchParams.get('health') === '1') {
      return send(
        200,
        { ok: true, service: 'geoscope-genrank-proxy', configured: true, auth_source: apiKey ? 'request' : 'env', cache: 'public, s-maxage=3600', time: new Date().toISOString() },
        { 'cache-control': 'no-store' },
      );
    }
    const subpath = url.searchParams.get('path') || url.pathname;
    const params = Object.fromEntries(url.searchParams.entries());
    delete params.path;
    if (subpath === '/categories') return send(200, index, { 'cache-control': 'public, s-maxage=3600' });
    if (subpath === '/models') return send(200, readJson(path.join(DATA, 'models.json')), { 'cache-control': 'public, s-maxage=3600' });
    if (subpath === '/sources') return send(200, readJson(path.join(DATA, 'sources.json')), { 'cache-control': 'public, s-maxage=3600' });
    const catMatch = subpath.match(/^\/categories\/([^/]+)(?:\/(rankings|matrix|citations|history|graph|questions))?$/);
    if (catMatch && catMatch[2] === 'questions') {
      return send(
        200,
        {
          category: { key: LIVE_KEY, name_ko: '치과', name_en: 'Dental Clinics', level: 3, geo_mode: null },
          questions: FOOD_QUESTIONS.questions.map((q, i) => ({
            id: q.id,
            slug: q.slug,
            text: q.text,
            intent: q.intent,
            topic: q.topic,
            status: 'active',
            rank: { score: 100 - i },
            weeks_measured: 4,
            first_measured_week: '2026-11-29',
          })),
        },
        { 'cache-control': 'public, s-maxage=3600' },
      );
    }
    if (subpath === '/questions/results') {
      const slugs = String(params.slugs || '').split(',').filter(Boolean);
      const omit = slugs[0]; // force one /questions/{slug}/results fallback call
      const results = slugs
        .filter((s) => s !== omit)
        .map((slug) => FOOD_QUESTIONS.questions.find((q) => q.slug === slug))
        .filter(Boolean)
        .map(liveResultPayload);
      return send(200, { results, missing: omit ? [omit] : [] }, { 'cache-control': 'public, s-maxage=3600' });
    }
    const qMatch = subpath.match(/^\/questions\/([^/]+)\/results$/);
    if (qMatch) {
      const q = FOOD_QUESTIONS.questions.find((x) => x.slug === decodeURIComponent(qMatch[1]));
      if (!q) return send(404, { error: 'no question', code: 'NOT_FOUND' });
      return send(200, liveResultPayload(q), { 'cache-control': 'public, s-maxage=3600' });
    }
    if (catMatch && catMatch[2]) {
      const key = catMatch[1];
      const docName = catMatch[2];
      let doc;
      if (key === LIVE_KEY) doc = SERVICES_FOOD.documents[docName];
      else {
        const p = path.join(DATA, 'categories', `${key}.json`);
        if (!fs.existsSync(p)) return send(404, { error: 'not found', code: 'NOT_FOUND' });
        doc = readJson(p).documents[docName];
      }
      const cloned = JSON.parse(JSON.stringify(doc));
      if (key === LIVE_KEY && cloned.category) {
        cloned.category = { ...cloned.category, key: LIVE_KEY, name_ko: '치과', name_en: 'Dental Clinics', level: 3, geo_mode: null };
      }
      return send(200, cloned, { 'cache-control': 'public, s-maxage=3600' });
    }
    return send(404, { error: 'mock path not found', code: 'NOT_FOUND' });
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve({ server, port: server.address().port, log }));
  });
}
const BANNED_COPY = ['HHI', '교차 AI', '종합적으로', '실행 가능한', '인사이트', '진단하고', '처방합니다', '출처 집중도', '베끼', '베낀', '돈 태우', '가로채', '소수 독점', '한쪽 쏠림', '떠받칩니다'];

// ---- helpers mirrored from src/lib/questions.js (independent parity check) ----
function cleanAnswer(raw) {
  let t = String(raw || '').replace(/\r\n?/g, '\n');
  if (!t.trim()) return '';
  const lines = t.split('\n');
  const out = [];
  for (const line of lines) {
    const s = line.trim();
    if (/^\|?[\s:|-]+\|?$/.test(s) && s.includes('-')) continue;
    if (s.startsWith('|') && s.endsWith('|')) {
      const cells = s
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())
        .filter((c) => c.length > 0);
      if (cells.length) out.push(cells.join(' · '));
      continue;
    }
    let l = s.replace(/^#{1,6}\s*/, '').replace(/^\s*[*•]\s+/, '• ').replace(/^-\s+/, '• ');
    l = l
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\[\d+\]/g, '')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
    out.push(l);
  }
  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
function excerptOf(text, maxLen = 240) {
  const clean = String(text || '');
  if (clean.length <= maxLen) return clean;
  const w = clean.slice(0, maxLen);
  const cutCandidates = [w.lastIndexOf('\n'), w.lastIndexOf('. '), w.lastIndexOf('다. '), w.lastIndexOf('요. ')];
  const cut = Math.max(...cutCandidates);
  if (cut >= Math.floor(maxLen * 0.55)) {
    const end = clean[cut] === '\n' ? cut : cut + 1;
    return `${clean.slice(0, end).trim()}…`;
  }
  return `${w.trim()}…`;
}
function topEntities(r) {
  const ents = (r.entities || []).filter((e) => e.name);
  if (!ents.length) return { names: [], best: null };
  const best = Math.min(...ents.map((e) => e.rank ?? 999));
  const names = [...new Set(ents.filter((e) => (e.rank ?? 999) === best).map((e) => e.name))];
  return { names, best };
}
function topLabel(te) {
  if (!te.names.length) return '특정 브랜드 없음';
  if (te.names.length === 1) return te.names[0];
  return `${te.names[0]} 외 ${te.names.length - 1}`;
}
const fmtPct = (v, d = 1) => `${(v * 100).toFixed(d)}%`;
const fmtInt = (n) => Number(n).toLocaleString('ko-KR');

// ---------- error collectors ----------
const errors = { console: [], page: [], http: [] };
function attach(page) {
  page.on('console', (m) => {
    if (m.type() === 'error') errors.console.push(m.text());
  });
  page.on('pageerror', (e) => errors.page.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.http.push(`${r.status()} ${r.url()}`);
  });
}
async function overflowInfo(page) {
  return page.evaluate(() => {
    const iw = window.innerWidth;
    const sw = document.documentElement.scrollWidth;
    const bad = [];
    if (sw > iw + 1) {
      for (const el of document.querySelectorAll('body *')) {
        const r = el.getBoundingClientRect();
        if (r.width > 0 && r.right > iw + 1) {
          let p = el.parentElement;
          let scrollable = false;
          while (p) {
            const cs = getComputedStyle(p);
            if (/(auto|scroll|hidden)/.test(cs.overflowX)) {
              scrollable = true;
              break;
            }
            p = p.parentElement;
          }
          if (!scrollable) bad.push({ tag: el.tagName, cls: String(el.className).slice(0, 70), right: Math.round(r.right), w: Math.round(r.width) });
        }
      }
    }
    return { iw, sw, overflow: sw - iw, bad: bad.slice(0, 8) };
  });
}
function checkNoOverflow(label, info) {
  check(`${label}: 가로 넘침 0px`, info.overflow <= 0, `scrollWidth ${info.sw} > innerWidth ${info.iw} ${JSON.stringify(info.bad)}`);
}
async function hashOf(page) {
  return decodeURIComponent(await page.evaluate(() => location.hash));
}
async function waitPanel(page, slug) {
  await page.waitForFunction((s) => document.querySelector('article[data-question-panel]')?.dataset.questionPanel === s, slug);
  await page.waitForTimeout(120);
}

// Expected DOM snapshot of one question panel, read from the raw question JSON.
async function readPanel(page) {
  return page.evaluate(() => {
    const panel = document.querySelector('article[data-question-panel]');
    const verdict = panel.querySelector('.bd-verdict');
    const cardEls = [...panel.querySelectorAll('.bd-card')];
    return {
      slug: panel.dataset.questionPanel,
      verdictCode: verdict.dataset.verdict,
      stamp: verdict.querySelector('.bd-verdict-stamp strong')?.textContent?.trim(),
      lines: [...verdict.querySelectorAll('.bd-verdict-line')].map((p) => p.textContent.trim()),
      metaText: verdict.querySelector('.bd-verdict-meta')?.textContent || '',
      extHref: verdict.querySelector('.bd-ext')?.getAttribute('href') || '',
      duel: [...panel.querySelectorAll('.bd-duel-row')].map((el) => ({
        model: el.dataset.duelModel,
        top: el.dataset.duelTop,
        best: el.dataset.duelBest,
        text: el.textContent,
      })),
      cards: cardEls.map((el) => ({
        model: el.dataset.modelCard,
        short: el.dataset.modelShort,
        head: el.querySelector('.bd-card-head')?.textContent || '',
        excerpt: el.querySelector('[data-excerpt]')?.textContent || '',
        hasFull: !!el.querySelector('details.bd-full'),
        mentions: [...el.querySelectorAll('[data-mentions] .bd-chip')].map((x) => x.textContent.trim()),
        cites: [...el.querySelectorAll('.bd-cites a')].map((a) => ({
          href: a.getAttribute('href'),
          url: a.dataset.citationUrl,
          text: a.textContent,
        })),
      })),
      sources: [...panel.querySelectorAll('.bd-source-item')].map((el) => ({
        domain: el.dataset.sourceDomain,
        models: el.dataset.sourceModels,
        text: el.textContent,
        hrefs: [...el.querySelectorAll('a')].map((a) => a.getAttribute('href')),
      })),
      brands: [...panel.querySelectorAll('[data-brand-mention]')].map((el) => ({
        name: el.dataset.brandMention,
        models: el.dataset.brandModels,
        text: el.textContent,
      })),
      tabs: [...document.querySelectorAll('.bd-q-tab')].map((el) => ({
        slug: el.dataset.questionTab,
        verdict: el.dataset.questionVerdict,
        selected: el.getAttribute('aria-selected'),
        text: el.textContent,
      })),
      summaryText: document.querySelector('[data-backdata-summary]')?.textContent || '',
      panelText: document.querySelector('[data-tab-panel="backdata"]')?.textContent || '',
      // GeoScope's own copy only (excludes verbatim AI answers, brand names, citation titles and question text).
      chromeText: [
        '[data-backdata-summary]',
        '.bd-verdict',
        '.bd-block-head',
        '.bd-mini-title',
        '.bd-note',
        '.bd-source-meta',
        '.bd-source-share',
        '#backdata-notes',
      ]
        .map((sel) => [...document.querySelectorAll(sel)].map((el) => el.textContent).join(' '))
        .join(' '),
    };
  });
}

function verifyPanel(label, got, q) {
  check(`${label}: 활성 질문 panel 일치 (${q.slug})`, got.slug === q.slug, got.slug);
  check(`${label}: 판결 코드·스탬프 (${q.verdict.label})`, got.verdictCode === q.verdict.code && got.stamp === q.verdict.label, `${got.verdictCode} / ${got.stamp}`);
  check(`${label}: 판결 근거 2줄 일치`, got.lines[0] === q.verdict.line1 && got.lines[1] === q.verdict.line2, JSON.stringify(got.lines));
  check(`${label}: 측정 주 ${q.week_start} + GenRank.com 질문 원문 링크`, got.metaText.includes(q.week_start) && got.extHref.includes(`/q/${q.slug}`), `${got.metaText.slice(0, 120)} | ${got.extHref}`);

  // duel rows (6 AI surfaces, tie-aware #1)
  check(`${label}: 대질 요약 6행 = AI 6곳`, got.duel.length === 6 && got.duel.every((d, i) => d.model === q.responses[i].model_id), got.duel.map((d) => d.model).join(','));
  let duelOk = true;
  let duelDetail = '';
  q.responses.forEach((r, i) => {
    const te = topEntities(r);
    const d = got.duel[i];
    const labelText = topLabel(te);
    if (!d || d.top !== te.names.join('|') || !d.text.includes(labelText)) {
      duelOk = false;
      duelDetail = `idx ${i}: ${JSON.stringify(d)} vs ${te.names.join('|')} / ${labelText}`;
    }
  });
  check(`${label}: 대질 요약 1순위 브랜드 = 원문 응답 엔티티`, duelOk, duelDetail);

  // six answer cards
  check(`${label}: 원문 답변 카드 6장`, got.cards.length === 6, got.cards.length);
  let excerptOk = true;
  let excerptDetail = '';
  let mentionsOk = true;
  let mentionsDetail = '';
  let citesOk = true;
  let citesDetail = '';
  q.responses.forEach((r, i) => {
    const c = got.cards[i];
    const clean = cleanAnswer(r.response_text);
    const exp = excerptOf(clean, 260);
    if (!c || c.model !== r.model_id || c.excerpt !== exp) {
      excerptOk = false;
      excerptDetail = `idx ${i}: ${JSON.stringify(c?.excerpt?.slice(0, 120))} != ${JSON.stringify(exp.slice(0, 120))}`;
    }
    const ents = (r.entities || []).filter((e) => e.name).sort((a, b) => (a.rank ?? 999) - (b.rank ?? 999));
    const expChips = ents.slice(0, 8).map((e) => `${e.rank ?? '-'}${e.name}`);
    const gotChips = (c?.mentions || []).filter((t) => !t.startsWith('+'));
    if (JSON.stringify(gotChips) !== JSON.stringify(expChips) || (c?.mentions || []).length !== Math.min(8, ents.length) + (ents.length > 8 ? 1 : 0)) {
      mentionsOk = false;
      mentionsDetail = `idx ${i}: ${JSON.stringify(gotChips)} vs ${JSON.stringify(expChips)}`;
    }
    const expUrls = (r.citations || []).slice(0, 4).map((x) => x.url);
    const gotUrls = (c?.cites || []).slice(0, 4).map((x) => x.href);
    if (JSON.stringify(gotUrls) !== JSON.stringify(expUrls) || (c?.cites || []).some((x) => x.url !== x.href)) {
      citesOk = false;
      citesDetail = `idx ${i}: ${JSON.stringify(gotUrls)} vs ${JSON.stringify(expUrls)}`;
    }
  });
  check(`${label}: 6장 발췌 = 원문 정리 텍스트(260자)`, excerptOk, excerptDetail);
  check(`${label}: 6장 언급 브랜드 칩 = 응답 엔티티`, mentionsOk, mentionsDetail);
  check(`${label}: 6장 인용 링크(href·data) = 응답 citations URL`, citesOk, citesDetail);

  // source concentration list
  const expDomains = q.stats.domains || [];
  let srcOk = got.sources.length === expDomains.length;
  let srcDetail = `${got.sources.length} vs ${expDomains.length}`;
  if (srcOk) {
    expDomains.forEach((d, i) => {
      const s = got.sources[i];
      const urls = (d.urls || []).map((u) => u.url);
      if (s.domain !== d.domain || s.models !== String(d.models) || !s.text.includes(`${d.models}/6곳`) || !s.text.includes(`${fmtInt(d.citations)}건`) || !s.text.includes(fmtPct(d.share, 1)) || JSON.stringify(s.hrefs.slice(1, 3)) !== JSON.stringify(urls)) {
        srcOk = false;
        srcDetail = `idx ${i}: ${JSON.stringify(s)} vs ${JSON.stringify(d)}`;
      }
    });
  }
  check(`${label}: 출처 쏠림 목록 = 도메인별 집계·대표 URL`, srcOk, srcDetail);

  // brands mentioned across models
  const expM = q.stats.mentions || [];
  let mOk = got.brands.length === expM.length;
  let mDetail = `${got.brands.length} vs ${expM.length}`;
  if (mOk) {
    expM.forEach((m, i) => {
      const b = got.brands[i];
      if (b.name !== m.name || b.models !== String(m.models) || !b.text.includes(`${m.models}/6곳 · 최고 ${m.best_rank}순위`)) {
        mOk = false;
        mDetail = `idx ${i}: ${JSON.stringify(b)} vs ${JSON.stringify(m)}`;
      }
    });
  }
  check(`${label}: 함께 언급된 브랜드 = stats.mentions`, mOk, mDetail);

  // question tabs
  const docQ = q.docOverride || qDocs.get(q.docKey);
  const tabsOk = got.tabs.length === (docQ?.questions?.length || 4) && got.tabs.every((t, i) => t.slug === docQ.questions[i].slug && t.verdict === docQ.questions[i].verdict.code);
  check(`${label}: 질문 탭 ${docQ?.questions?.length || 4}개 = 질문 목록·판결`, tabsOk, JSON.stringify(got.tabs.map((t) => t.slug)));
  const selected = got.tabs.filter((t) => t.selected === 'true');
  check(`${label}: 선택된 질문 탭 1개·현재 질문`, selected.length === 1 && selected[0].slug === q.slug, JSON.stringify(selected.map((t) => t.slug)));

  // copy hygiene: GeoScope's own copy only (verbatim AI answer texts are quoted as-is)
  const banned = BANNED_COPY.filter((w) => got.chromeText.includes(w));
  check(`${label}: GeoScope 자체 문구에 금지 AI 문체 없음`, banned.length === 0, banned.join(', '));
}

const browser = await chromium.launch();
const report = {};

// =====================================================================
// A. Desktop home highlights → split highlight → backdata tab → question switch
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.hl-card[data-highlight-type]');
  await page.waitForSelector('.cat-card');
  await page.waitForTimeout(350);

  check('home(v3): 하이라이트 카드 3개', (await page.locator('.hl-card[data-highlight-type]').count()) === 3, await page.locator('.hl-card[data-highlight-type]').count());
  check('home(v3): 기존 v2 정밀 진단 카드 42개 유지', (await page.locator('.cat-card').count()) === 42, await page.locator('.cat-card').count());
  check('home(v3): v2 히어로 카피 유지', (await page.locator('.home-hero').innerText()).includes('소비자의 첫 질문은 이미 6개 AI로 옮겨갔습니다'));
  const hlHead = (await page.locator('[data-section="weekly-highlights"]').innerText()).replace(/\s+/g, ' ');
  check('home(v3): 하이라이트 섹션 제목', hlHead.includes('이번 주 AI 답변에서 드러난 기회 3건'), hlHead.slice(0, 120));
  check('home(v3): 하이라이트 라벨 = 의견 갈림 (기회) · 핵심 출처 · 답변 이변', hlHead.includes('의견 갈림 (기회)') && hlHead.includes('핵심 출처') && hlHead.includes('답변 이변'), hlHead.slice(0, 220));
  check(`home(v3): 하이라이트에 측정 주 ${WEEK}·출처 GenRank.com`, hlHead.includes(WEEK) && hlHead.includes('GenRank.com'), hlHead.slice(0, 180));

  const cards = await page.locator('.hl-card[data-highlight-type]').evaluateAll((els) =>
    els.map((el) => ({
      type: el.dataset.highlightType,
      key: el.dataset.highlightKey,
      q: el.dataset.highlightQuestion,
      text: el.textContent,
      href: el.getAttribute('href'),
    })),
  );
  check('home(v3): 하이라이트 순서 = split, concentration, upset', cards.map((c) => c.type).join(',') === 'split,concentration,upset', cards.map((c) => c.type).join(','));
  check('home(v3): 하이라이트 카드 라벨 표기', cards[0]?.text.includes('의견 갈림 (기회)') && cards[1]?.text.includes('핵심 출처') && cards[2]?.text.includes('답변 이변'), cards.map((c) => c.text.slice(0, 80)).join(' | '));
  let hlOk = true;
  let hlDetail = '';
  while (cards.length === 3) {
    for (let i = 0; i < 3; i += 1) {
      const h = highlights[i];
      const c = cards[i];
      const expectedHref = `#/c/${h.key}?tab=backdata&question=${h.question_slug}`;
      if (c.key !== h.key || c.q !== h.question_slug || c.href !== expectedHref || !c.text.includes(h.headline) || !c.text.includes(h.metric) || !c.text.includes(h.question_text) || !c.text.includes(h.category_name) || !c.text.includes(h.type_label)) {
        hlOk = false;
        hlDetail = `idx ${i}: ${JSON.stringify(c)} vs ${JSON.stringify(h)}`;
      }
    }
    break;
  }
  check('home(v3): 하이라이트 3장 = questions_index(수치·헤드라인·링크)', hlOk, hlDetail);
  const homeBody = await page.evaluate(() => document.body.textContent);
  check('home(v3): 금지 AI 문체 없음', !BANNED_COPY.some((w) => homeBody.includes(w)), BANNED_COPY.filter((w) => homeBody.includes(w)).join(', '));
  checkNoOverflow('home(v3) 데스크톱', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v3-home-highlights-desktop.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v3-home-desktop-full.png'), fullPage: true });
  await page.screenshot({ path: path.join(SHOTS, 'v4-home-desktop.png') });

  // ---- highlight 1 (분열) click -> backdata tab ----
  const h0 = highlights[0];
  const d0 = qDocs.get(h0.key);
  const q0 = d0.questions.find((x) => x.slug === h0.question_slug);
  q0.docKey = h0.key;
  await page.locator(`.hl-card[data-highlight-type="${h0.type}"]`).click();
  await page.waitForSelector('[data-tab-panel="backdata"] .bd-card');
  await waitPanel(page, h0.question_slug);
  const hash1 = await hashOf(page);
  check('하이라이트 클릭: 해시 tab=backdata·question', hash1.startsWith(`#/c/${h0.key}?`) && hash1.includes('tab=backdata') && hash1.includes(`question=${h0.question_slug}`), hash1);
  check('하이라이트 클릭: 5번째 탭 원문 백데이터 활성', (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'backdata');
  check('하이라이트 클릭: 탭 5개 (v2 4탭 유지)', (await page.locator('.tab-btn').count()) === 5, await page.locator('.tab-btn').count());
  const got0 = await readPanel(page);
  verifyPanel('분열 질문', got0, q0);

  // category summary strip (4 questions × 6 answers)
  const sumCitations = d0.questions.reduce((a, q) => a + (q.stats?.total_citations || 0), 0);
  check(
    '백데이터 요약: 질문 4 · 응답 24 · 인용 합계',
    got0.summaryText.includes('원문 백데이터') && got0.summaryText.includes(String(d0.questions.length)) && got0.summaryText.includes('24') && got0.summaryText.includes(fmtInt(sumCitations)),
    got0.summaryText.slice(0, 160),
  );

  // full-text details expand on the first card
  const firstCard = page.locator('.bd-card').first();
  const fullExpanded = await firstCard.locator('details.bd-full').count();
  if (fullExpanded) {
    await firstCard.locator('details.bd-full > summary').click();
    await page.waitForFunction(() => document.querySelector('.bd-card details.bd-full')?.open === true);
    const fullText = await firstCard.locator('[data-fulltext]').evaluate((el) => el.textContent);
    const expFull = cleanAnswer(q0.responses[0].response_text);
    check('전문 보기: 원문 전문 = 정리된 전체 텍스트', fullText === expFull, `${fullText.length} vs ${expFull.length}`);
    check('전문 보기: 발췌보다 길다', fullText.length > got0.cards[0].excerpt.length, `${fullText.length} vs ${got0.cards[0].excerpt.length}`);
  } else {
    check('전문 보기: 첫 카드에 전문 펼치기 존재', false, 'no details.bd-full');
  }
  const bodyBack = await page.evaluate(() => document.body.textContent);
  check('백데이터: 측정 주·출처 표기(본문)', bodyBack.includes(WEEK) && bodyBack.includes('GenRank.com'));
  checkNoOverflow('백데이터(분열) 데스크톱', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v3-backdata-split-desktop.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v3-backdata-split-desktop-full.png'), fullPage: true });

  // ---- switch to question 2 within the tab ----
  const q1 = d0.questions[1];
  q1.docKey = h0.key;
  await page.locator(`.bd-q-tab[data-question-tab="${q1.slug}"]`).click();
  await waitPanel(page, q1.slug);
  const hash2 = await hashOf(page);
  check('질문 탭 전환: 해시 question 갱신(replaceState)·tab=backdata 유지', hash2.includes('tab=backdata') && hash2.includes(`question=${q1.slug}`), hash2);
  const got1 = await readPanel(page);
  verifyPanel('질문 2', got1, q1);
  await page.screenshot({ path: path.join(SHOTS, 'v3-backdata-question2-desktop.png') });

  // moving from the backdata tab back to the summary tab (after replaceState) still works
  await page.locator('.tab-btn[data-tab="summary"]').click();
  await page.waitForSelector('[data-tab-panel="summary"] .signal-card');
  await page.waitForTimeout(200);
  const hashBack = await hashOf(page);
  check('탭 전환(백데이터→요약): 해시 정리·v2 요약 패널 렌더', hashBack === `#/c/${h0.key}` && (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'summary', hashBack);
  report.splitFlow = { key: h0.key, question: h0.question_slug, verdict: q0.verdict.label, nextQuestion: q1.slug };
  await ctx.close();
}

// =====================================================================
// B. Summary tab drilldown → backdata; then highlight 2 (쏠림) & 3 (이변)
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);

  // summary drilldown on the split highlight category
  const h0 = highlights[0];
  const d0 = qDocs.get(h0.key);
  await page.goto(`${BASE}#/c/${h0.key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="summary"] .q-drill-item');
  await page.waitForTimeout(300);
  check('summary(v3): v2 신호등 카드 2개 유지', (await page.locator('.signal-card').count()) === 2, await page.locator('.signal-card').count());
  const drill = await page.locator('.q-drill-item').evaluateAll((els) =>
    els.map((el) => ({ slug: el.dataset.qdrill, text: el.textContent, href: el.getAttribute('href') })),
  );
  check('summary(v3): 질문 드릴다운 4개', drill.length === 4, drill.length);
  let drillOk = drill.length === 4;
  let drillDetail = '';
  if (drillOk) {
    d0.questions.forEach((q, i) => {
      const d = drill[i];
      const expHref = `#/c/${h0.key}?tab=backdata&question=${q.slug}`;
      if (d.slug !== q.slug || d.href !== expHref || !d.text.includes(q.text) || !d.text.includes(q.verdict.label) || !d.text.includes(`응답 ${q.stats.models_answered}/${q.stats.models_total}곳`) || !d.text.includes(`인용 ${fmtInt(q.stats.total_citations)}건`) || !d.text.includes(q.stats.plurality_brand)) {
        drillOk = false;
        drillDetail = `idx ${i}: ${JSON.stringify(d)} vs ${q.slug} ${q.verdict.label}`;
      }
    });
  }
  check('summary(v3): 드릴다운 항목 = 질문·판결·응답/인용 수·링크', drillOk, drillDetail);
  checkNoOverflow('summary(v3) 데스크톱', await overflowInfo(page));
  const drillEl = page.locator('.q-drill').first();
  await drillEl.scrollIntoViewIfNeeded();
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'v3-summary-drilldown-desktop.png') });

  // click the 2nd drilldown item -> backdata tab opens that question
  const target = d0.questions[1];
  target.docKey = h0.key;
  await page.locator(`.q-drill-item[data-qdrill="${target.slug}"]`).click();
  await page.waitForSelector('[data-tab-panel="backdata"] .bd-card');
  await waitPanel(page, target.slug);
  const hashD = await hashOf(page);
  check('드릴다운 클릭: 원문 백데이터 탭·해당 질문 열림', hashD.includes('tab=backdata') && hashD.includes(`question=${target.slug}`) && (await page.locator('.tab-btn[aria-selected="true"]').getAttribute('data-tab')) === 'backdata', hashD);
  const gotD = await readPanel(page);
  verifyPanel('드릴다운→질문', gotD, target);
  await page.screenshot({ path: path.join(SHOTS, 'v3-backdata-drilldown-desktop.png') });
  await ctx.close();
}

// highlight 2 (쏠림) & 3 (이변) open the matching question panels
for (const idx of [1, 2]) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  const h = highlights[idx];
  const doc = qDocs.get(h.key);
  const q = doc.questions.find((x) => x.slug === h.question_slug);
  q.docKey = h.key;
  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.hl-card[data-highlight-type]');
  await page.locator(`.hl-card[data-highlight-type="${h.type}"]`).click();
  await page.waitForSelector('[data-tab-panel="backdata"] .bd-card');
  await waitPanel(page, q.slug);
  const got = await readPanel(page);
  verifyPanel(`하이라이트 ${h.type_label}`, got, q);
  if (h.type === 'concentration') {
    const topd = q.stats.top_domain;
    check(`쏠림 질문: 1번 출처 = ${topd.domain} (${topd.models}/6곳)`, got.sources[0]?.domain === topd.domain && got.sources[0]?.models === String(topd.models) && got.panelText.includes(topd.domain), JSON.stringify(got.sources[0]));
  }
  if (h.type === 'upset') {
    const doc0 = readJson(path.join(DATA, 'categories', `${h.key}.json`));
    const leader = [...doc0.documents.rankings.rankings].sort((a, b) => a.rank - b.rank)[0]?.name;
    const mentioned = (q.stats.mentions || []).some((m) => m.name === leader);
    check('이변 질문: 주간 1위 브랜드가 이 질문의 언급 브랜드 목록에 없음', leader && mentioned === false, `leader=${leader} mentioned=${mentioned}`);
    check('이변 질문: 하이라이트 근거에 주간 1위 브랜드·0곳 표기', leader && h.detail.includes(leader) && h.detail.includes('언급한 AI는 없습니다') && h.headline.includes(leader) && h.headline.includes('0곳'), `${h.headline} / ${h.detail}`);
    check('이변 질문: 대질 카드 언급 브랜드 칩에 주간 1위 없음', !got.brands.some((b) => b.name === leader), got.brands.map((b) => b.name).join(','));
  }
  checkNoOverflow(`하이라이트 ${h.type_label} 데스크톱`, await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, `v3-backdata-${h.type}-desktop.png`) });
  await ctx.close();
}

// =====================================================================
// C. Non-collected curated category → graceful empty state + links
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  const nonBackdata = meta.curated.find((c) => !qIndex.categories.some((q) => q.key === c.key));
  await page.goto(`${BASE}#/c/${nonBackdata.key}?tab=backdata`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-empty-backdata="1"]');
  await page.waitForTimeout(200);
  const emptyText = (await page.locator('[data-empty-backdata="1"]').innerText()).replace(/\s+/g, ' ');
  check('비수집 카테고리: 원문 백데이터 미수집 안내', emptyText.includes('원문 백데이터를 수집하지 않았습니다') && emptyText.includes(String(qIndex.totals.questions)), emptyText.slice(0, 160));
  check('비수집 카테고리: 수집된 15개 카테고리 링크', (await page.locator('.bd-other-cats a').count()) === 15, await page.locator('.bd-other-cats a').count());
  checkNoOverflow('비수집 카테고리 백데이터 데스크톱', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v3-backdata-empty-desktop.png') });
  // link into a collected category
  const firstChipped = qIndex.categories[0];
  await page.locator(`.bd-other-cats a[href="#/c/${firstChipped.key}?tab=backdata"]`).click();
  await page.waitForSelector('[data-tab-panel="backdata"] .bd-card');
  await waitPanel(page, qDocs.get(firstChipped.key).questions[0].slug);
  check('비수집 → 수집 카테고리 링크: 백데이터 열림', (await page.locator('article[data-question-panel]').getAttribute('data-question-panel')) === qDocs.get(firstChipped.key).questions[0].slug);
  await ctx.close();
}

// =====================================================================
// D. Mobile 375×812 — overflow 0 on home / backdata / summary
// =====================================================================
{
  const ctx = await browser.newContext({ viewport: { width: 375, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page = await ctx.newPage();
  attach(page);
  await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
  await page.waitForSelector('.hl-card[data-highlight-type]');
  await page.waitForSelector('.cat-card');
  await page.waitForTimeout(400);
  checkNoOverflow('mobile(v3) home', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v3-home-mobile.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v3-home-mobile-full.png'), fullPage: true });

  // v4: the live API connection button and settings drawer fit 375px too
  check('mobile(v3): 우측 상단 실시간 API 버튼 표시', await page.locator('[data-live-button]').isVisible());
  await page.locator('[data-live-button]').click();
  await page.waitForSelector('[data-live-drawer]');
  await page.waitForTimeout(150);
  checkNoOverflow('mobile(v3) live drawer', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v4-live-drawer-mobile.png') });
  await page.locator('.live-close').click();
  await page.waitForSelector('[data-live-drawer]', { state: 'detached' });

  const h0 = highlights[0];
  const q0 = qDocs.get(h0.key).questions.find((x) => x.slug === h0.question_slug);
  q0.docKey = h0.key;
  await page.locator(`.hl-card[data-highlight-type="${h0.type}"]`).click();
  await page.waitForSelector('[data-tab-panel="backdata"] .bd-card');
  await waitPanel(page, h0.question_slug);
  checkNoOverflow('mobile(v3) backdata', await overflowInfo(page));
  await page.screenshot({ path: path.join(SHOTS, 'v3-backdata-mobile.png') });
  await page.screenshot({ path: path.join(SHOTS, 'v3-backdata-mobile-full.png'), fullPage: true });

  // open the full text + switch question on mobile
  const fullCount = await page.locator('.bd-card details.bd-full').count();
  if (fullCount) {
    await page.locator('.bd-card details.bd-full > summary').first().click();
    await page.waitForFunction(() => document.querySelector('.bd-card details.bd-full')?.open === true);
    checkNoOverflow('mobile(v3) backdata+전문', await overflowInfo(page));
  }
  const q1 = qDocs.get(h0.key).questions[1];
  await page.locator(`.bd-q-tab[data-question-tab="${q1.slug}"]`).click();
  await waitPanel(page, q1.slug);
  checkNoOverflow('mobile(v3) backdata 질문2', await overflowInfo(page));
  check('mobile(v3): 질문 전환 후 tab 5개 유지', (await page.locator('.tab-btn').count()) === 5);

  await page.goto(`${BASE}#/c/${h0.key}`, { waitUntil: 'networkidle' });
  await page.waitForSelector('[data-tab-panel="summary"] .q-drill-item');
  await page.waitForTimeout(350);
  checkNoOverflow('mobile(v3) summary', await overflowInfo(page));
  await page.locator('.q-drill').first().scrollIntoViewIfNeeded();
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SHOTS, 'v3-summary-drilldown-mobile.png') });
  await ctx.close();
}

// =====================================================================
// E. v4 live API mode — connect via settings drawer to a local mock proxy,
//    open a category outside the 42 curated (전체 622 중 하나) and its raw answers,
//    then switch back to the weekly snapshot and use the visitor's own key.
// =====================================================================
{
  const mock = await startMockProxy();
  const mockUrl = `http://127.0.0.1:${mock.port}`;
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  const page = await ctx.newPage();
  attach(page);
  try {
    await page.goto(`${BASE}#/`, { waitUntil: 'networkidle' });
    await page.waitForSelector('.cat-card');
    check('live(v4): 기본 모드 = 정적 스냅샷', (await page.locator('[data-live-button]').getAttribute('data-live-mode')) === 'static');

    await page.locator('[data-live-button]').click();
    await page.waitForSelector('[data-live-drawer]');
    await page.locator('[data-live-input-proxy]').fill(mockUrl);
    await page.locator('[data-live-connect]').click();
    await page.waitForSelector('[data-live-message="ok"]');
    await page.waitForFunction(() => document.querySelector('[data-live-button]')?.dataset.liveMode === 'live');
    check('live(v4): 연결 성공 메시지·헤더 칩 실시간 API', (await page.locator('[data-live-button]').innerText()).includes('실시간 API') && (await page.locator('[data-live-message="ok"]').innerText()).includes('622개'), await page.locator('[data-live-message="ok"]').innerText());
    check('live(v4): 프록시 health 확인 호출', mock.log.some((r) => r.search.includes('health=1')), JSON.stringify(mock.log.slice(0, 3)));
    check('live(v4): 연결 후 상태 표시 = 실시간 API (프록시 서버 키)', (await page.locator('[data-live-status]').getAttribute('data-live-status')) === 'live' && (await page.locator('[data-live-status]').innerText()).includes('프록시 서버 키'));
    await page.locator('.live-close').click();
    await page.waitForSelector('[data-live-drawer]', { state: 'detached' });
    await page.waitForSelector('.cat-card');
    await page.waitForTimeout(300);
    check('live(v4): 홈이 실시간 모드 안내로 전환', (await page.locator('main').innerText()).includes('실시간 API에 연결되어 있습니다'));
    check('live(v4): 홈 인덱스 실시간 호출(/categories) 기록', mock.log.some((r) => r.path === '/categories'));

    // Open a category outside the 42 curated snapshots (normally preview-only).
    await page.goto(`${BASE}#/c/${LIVE_KEY}`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-tab-panel="summary"]');
    await page.waitForTimeout(400);
    check('live(v4): 비수집 카테고리(622 중 42 밖)도 전체 대시보드 열림', (await page.locator('.cat-head h1').innerText()) === '치과' && (await page.locator('.tab-btn').count()) === 5 && (await page.locator('.signal-card').count()) === 2, `${await page.locator('.cat-head h1').innerText()} / tabs ${await page.locator('.tab-btn').count()}`);
    check('live(v4): 헤더에 실시간 API 배지·측정 주', (await page.locator('[data-meta-live]').count()) === 1 && (await page.locator('.cat-head').innerText()).includes(WEEK));
    const liveEps = ['rankings', 'matrix', 'citations', 'history', 'graph'];
    check(
      'live(v4): 대시보드 5문서 실시간 호출 기록',
      liveEps.every((ep) => mock.log.some((r) => r.path === `/categories/${LIVE_KEY}/${ep}`)),
      JSON.stringify(mock.log.map((r) => r.path).filter((p) => p.includes(LIVE_KEY)).slice(-8)),
    );
    // parity: the mock serves services-food documents remapped to 치과 → numbers equal the static snapshot math
    const rankByIdL = new Map(SERVICES_FOOD.documents.rankings.rankings.map((r) => [r.id, r.rank]));
    const mxL = SERVICES_FOOD.documents.matrix.rows
      .map((r) => ({ ...r, rank: rankByIdL.has(r.id) ? rankByIdL.get(r.id) : r.rank }))
      .sort((a, b) => (a.rank ?? 9999) - (b.rank ?? 9999));
    const rangeL = (row) => Math.max(...row.cells.map((c) => c.mentions / c.trials)) - Math.min(...row.cells.map((c) => c.mentions / c.trials));
    const top10L = mxL.slice(0, 10);
    const avgRangeL = top10L.reduce((a, r) => a + rangeL(r), 0) / top10L.length;
    const consensusL = Math.round(Math.max(0, Math.min(100, 100 - avgRangeL * 100)));
    const domsL = SERVICES_FOOD.documents.citations.domains;
    const totalRespL = domsL.reduce((a, d) => a + d.responses, 0);
    const hhiL = Math.round(domsL.reduce((a, d) => a + (d.responses / totalRespL) ** 2, 0) * 10000);
    const consTextL = (await page.locator('.signal-card[data-signal="consensus"]').innerText()).replace(/\s+/g, ' ');
    const hhiTextL = (await page.locator('.signal-card[data-signal="hhi"]').innerText()).replace(/\s+/g, ' ');
    check(`live(v4): 요약 신호등 = 실시간 응답으로 동일 계산 (${consensusL} / ${hhiL})`, consTextL.includes(String(consensusL)) && hhiTextL.includes(hhiL.toLocaleString('ko-KR')), `${consTextL.slice(0, 80)} | ${hhiTextL.slice(0, 80)}`);
    const summaryNote = await page.locator('.q-drill-item').count();
    check('live(v4): 요약 탭 질문 드릴다운 4개', summaryNote === 4, summaryNote);
    checkNoOverflow('live(v4) 요약 데스크톱', await overflowInfo(page));
    await page.screenshot({ path: path.join(SHOTS, 'v4-live-summary-desktop.png') });

    // Live raw-answer backdata for the same non-collected category
    await page.locator('.tab-btn[data-tab="backdata"]').click();
    await page.waitForSelector('[data-tab-panel="backdata"] .bd-card');
    const srcQs = FOOD_QUESTIONS.questions;
    await waitPanel(page, srcQs[0].slug);
    const qLive0 = { ...srcQs[0], docOverride: FOOD_QUESTIONS };
    const gotLive0 = await readPanel(page);
    verifyPanel('live 원문 백데이터 질문1', gotLive0, qLive0);
    check('live(v4): 질문 목록·벌크 결과 호출 기록', mock.log.some((r) => r.path === `/categories/${LIVE_KEY}/questions`) && mock.log.some((r) => r.path === '/questions/results'));
    check('live(v4): 벌크 누락분을 /questions/{slug}/results로 보완 호출', mock.log.some((r) => r.path === `/questions/${srcQs[0].slug}/results`), JSON.stringify(mock.log.map((r) => r.path).filter((p) => p.startsWith('/questions')).slice(-5)));
    await page.locator(`.bd-q-tab[data-question-tab="${srcQs[1].slug}"]`).click();
    await waitPanel(page, srcQs[1].slug);
    const qLive1 = { ...srcQs[1], docOverride: FOOD_QUESTIONS };
    const gotLive1 = await readPanel(page);
    verifyPanel('live 원문 백데이터 질문2', gotLive1, qLive1);
    checkNoOverflow('live(v4) 원문 백데이터 데스크톱', await overflowInfo(page));
    await page.screenshot({ path: path.join(SHOTS, 'v4-live-backdata-desktop.png') });

    // Back to snapshot mode: move to a curated category first (curated snapshots exist in
    // static mode too, so switching back never needs a preview 404).
    await page.goto(`${BASE}#/c/services-food`, { waitUntil: 'networkidle' });
    await page.waitForSelector('[data-meta-live]');
    await page.waitForSelector('[data-tab-panel="summary"] .q-drill-item');
    await page.locator('[data-live-button]').click();
    await page.waitForSelector('[data-live-drawer]');
    await page.locator('[data-live-disconnect]').click();
    await page.waitForSelector('[data-live-message="ok"]');
    await page.waitForFunction(() => document.querySelector('[data-live-button]')?.dataset.liveMode === 'static');
    check('live(v4): 스냅샷으로 되돌리기 → 정적 모드', (await page.locator('[data-live-status]').getAttribute('data-live-status')) === 'static' && (await page.locator('[data-live-button]').innerText()).includes('스냅샷 모드'));
    await page.locator('.live-close').click();
    await page.waitForSelector('[data-live-drawer]', { state: 'detached' });
    await page.waitForSelector('[data-tab-panel="summary"] .q-drill-item');
    await page.waitForTimeout(250);
    check('live(v4): 되돌린 뒤 정적 스냅샷 대시보드 정상', (await page.locator('.q-drill-item').count()) === 4 && (await page.locator('[data-meta-live]').count()) === 0 && (await page.locator('.home-hero').count()) === 0);

    // Visitor's own API key (memory only unless the remember checkbox is ticked)
    await page.locator('[data-live-button]').click();
    await page.waitForSelector('[data-live-drawer]');
    await page.locator('[data-live-input-proxy]').fill(mockUrl);
    await page.locator('[data-live-input-key]').fill(FAKE_API_KEY);
    await page.locator('[data-live-connect]').click();
    await page.waitForSelector('[data-live-message="ok"]');
    await page.waitForFunction(() => document.querySelector('[data-live-button]')?.dataset.liveMode === 'live');
    check('live(v4): 내 API 키 연결 → 상태 표시 "내 API 키"', (await page.locator('[data-live-status]').innerText()).includes('내 API 키'), await page.locator('[data-live-status]').innerText());
    check('live(v4): 프록시가 내 키 헤더를 받음을 기록', mock.log.some((r) => r.apiKey === FAKE_API_KEY), JSON.stringify(mock.log.slice(-3).map((r) => r.apiKey)));
    const storedKey = await page.evaluate(() => Object.values(window.localStorage).join(' '));
    check('live(v4): 체크하지 않은 내 API 키는 localStorage에 저장되지 않음', !storedKey.includes(FAKE_API_KEY), storedKey.slice(0, 120));
    await page.locator('[data-live-disconnect]').click();
    await page.waitForSelector('[data-live-message="ok"]');
    await page.waitForFunction(() => document.querySelector('[data-live-button]')?.dataset.liveMode === 'static');
    await page.locator('.live-close').click();
    await page.waitForSelector('[data-live-drawer]', { state: 'detached' });
  } finally {
    await ctx.close();
    await new Promise((resolve) => mock.server.close(resolve));
  }
  report.live = { mockRequests: mock.log.length };
}

await browser.close();

// ---------- global error hygiene ----------
check('런타임(v3): 콘솔 에러 0건', errors.console.length === 0, JSON.stringify(errors.console.slice(0, 5)));
check('런타임(v3): 페이지 에러 0건', errors.page.length === 0, JSON.stringify(errors.page.slice(0, 5)));
check('런타임(v3): HTTP 4xx/5xx 0건', errors.http.length === 0, JSON.stringify(errors.http.slice(0, 5)));

const passed = results.filter((r) => r.ok).length;
console.log(`GeoScope v3 E2E: ${passed}/${results.length} checks passed, failures=${failures}`);
console.log(`console errors=${errors.console.length}, page errors=${errors.page.length}, http errors=${errors.http.length}`);
for (const r of results.filter((x) => !x.ok)) console.log(`FAIL  ${r.name}  → ${r.detail}`);
if (process.env.E2E_VERBOSE) for (const r of results) console.log(`${r.ok ? 'PASS' : 'FAIL'}  ${r.name}`);
const summary = { total: results.length, passed, failures, consoleErrors: errors.console.length, pageErrors: errors.page.length, httpErrors: errors.http, highlights, checks: results };
fs.writeFileSync(path.join(ROOT, 'raw', 'e2e-v3-report.json'), JSON.stringify(summary, null, 2));
process.exit(failures ? 1 : 0);
