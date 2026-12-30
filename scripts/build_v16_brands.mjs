#!/usr/bin/env node
// GeoScope v16 — 「브랜드(인용 도메인) 페이지」 데이터.
//
// 실측 스냅샷(GenRank.com API v2 질문 166개 응답의 인용 목록 + 실제 HTTP 검진 citation-audit.json)만으로
// 인용 도메인(브랜드)별 페이지를 만든다. 지어낸 값 없음.
//
//   입력  public/data/questions/*.json             질문 응답·인용(도메인·URL·모델)
//         public/data/audit/questions-index.json   정규 질문 166개(부모·자식 중복 2개 통합)
//         public/data/citation-audit.json          URL별 실제 HTTP 검진 결과
//   출력  public/data/audit/brand-index.json       상위 브랜드 N개 상세 (브랜드 페이지용)
//         public/data/audit/brands-list.json       브랜드 디렉터리(간략 목록)
//
// 재현: node scripts/build_v16_brands.mjs   (= npm run brands)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'public/data');
export const BRAND_LIMIT = 72;
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
const pct1 = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

export function buildBrands({ audit, questionsDocs, questionIndex, limit = BRAND_LIMIT }) {
  const results = audit.results || {};
  const primaryCat = new Map((questionIndex.questions || []).map((q) => [q.slug, q.categoryKey]));
  const qMeta = new Map((questionIndex.questions || []).map((q) => [q.slug, q]));
  const dom = new Map(); // domain -> aggregate
  const seenQuestionSlug = new Set();

  for (const doc of questionsDocs) {
    for (const q of doc.questions || []) {
      if (seenQuestionSlug.has(q.slug)) continue; // 부모·자식 중복 질문 1회만
      seenQuestionSlug.add(q.slug);
      const names = new Map((q.models || []).map((m) => [m.model_id, m.name || m.model_id]));
      const qDomains = new Map(); // domain -> { mentions, models:Set, urls:Map(url -> {mentions, models:Set, title}) }
      for (const r of q.responses || []) {
        const modelName = names.get(r?.model_id) || r?.model_id || '';
        for (const c of r?.citations || []) {
          if (!c || typeof c.url !== 'string' || !/^https?:\/\//i.test(c.url)) continue;
          const domain = (c.domain || (() => { try { return new URL(c.url).hostname.replace(/^www\./, ''); } catch { return ''; } })()).slice(0, 80);
          if (!domain) continue;
          let d = qDomains.get(domain);
          if (!d) { d = { mentions: 0, models: new Set(), urls: new Map() }; qDomains.set(domain, d); }
          d.mentions += 1;
          if (modelName) d.models.add(modelName);
          let u = d.urls.get(c.url);
          if (!u) { u = { mentions: 0, models: new Set(), title: typeof c.title === 'string' ? c.title.replace(/\s+/g, ' ').trim().slice(0, 140) : '' }; d.urls.set(c.url, u); }
          u.mentions += 1;
          if (modelName) u.models.add(modelName);
        }
      }
      for (const [domain, d] of qDomains) {
        let b = dom.get(domain);
        if (!b) {
          b = { domain, mentions: 0, models: new Set(), questions: new Map(), urls: new Map(), alive: 0, fresh: 0, caution: 0, old: 0, unknown: 0, dead: 0, other: 0, dated: 0, ageSum: 0 };
          dom.set(domain, b);
        }
        b.mentions += d.mentions;
        for (const m of d.models) b.models.add(m);
        b.questions.set(q.slug, { mentions: d.mentions, models: [...d.models].length });
        for (const [url, u] of d.urls) {
          let bu = b.urls.get(url);
          if (!bu) {
            bu = { url, title: u.title, mentions: 0, models: new Set() };
            b.urls.set(url, bu);
            const rec = results[url];
            if (rec) {
              if (rec.status === 'alive') {
                if (rec.freshness === 'fresh' || rec.freshness === 'caution' || rec.freshness === 'old') {
                  b.dated += 1;
                  b.ageSum += rec.ageDays || 0;
                  b[rec.freshness] += 1;
                } else b.unknown += 1;
                b.alive += 1;
              } else if (rec.status === 'dead') b.dead += 1;
              else b.other += 1;
            }
          }
          bu.mentions += u.mentions;
          for (const m of u.models) bu.models.add(m);
        }
      }
    }
  }

  // GenRank.com is the source site itself (its URLs are answered `excluded` by the checker),
  // so it is not a competing brand — keep it out of the brand directory.
  const brands = [...dom.values()]
    .filter((b) => b.domain !== 'genrank.com' && !b.domain.endsWith('.genrank.com'))
    .map((b) => {
      const urls = [...b.urls.values()]
        .map((u) => {
          const rec = results[u.url] || null;
          return {
            url: u.url,
            title: u.title || rec?.pageTitle || '',
            pageTitle: rec?.pageTitle || '',
            mentions: u.mentions,
            models: [...u.models],
            status: rec?.status || null,
            httpCode: rec?.httpCode ?? null,
            freshness: rec?.freshness || 'unknown',
            ageDays: typeof rec?.ageDays === 'number' ? rec.ageDays : null,
            ageMonths: typeof rec?.ageMonths === 'number' ? rec.ageMonths : null,
            effectiveDate: rec?.effectiveDate || null,
            dateBasis: rec?.dateBasis || null,
          };
        })
        .sort((a, b2) => b2.mentions - a.mentions || a.url.localeCompare(b2.url));
      const questions = [...b.questions.entries()]
        .map(([slug, v]) => {
          const qm = qMeta.get(slug) || {};
          const detail = { slug, text: qm.questionText || qm.text || '', categoryKey: primaryCat.get(slug) || qm.categoryKey || '', categoryName: qm.categoryName || '', mentions: v.mentions, models: v.models };
          return detail;
        })
        .sort((a, b2) => b2.mentions - a.mentions || a.slug.localeCompare(b2.slug));
      return {
        domain: b.domain,
        mentions: b.mentions,
        questionCount: b.questions.size,
        modelCount: b.models.size,
        models: [...b.models].sort(),
        urlCount: b.urls.size,
        alive: b.alive,
        fresh: b.fresh,
        caution: b.caution,
        old: b.old,
        unknown: b.unknown,
        dead: b.dead,
        other: b.other,
        dated: b.dated,
        avgAgeDays: b.dated > 0 ? Math.round(b.ageSum / b.dated) : null,
        oldPctOfDated: pct1(b.old, b.dated),
        topUrls: urls.slice(0, 12),
        allUrlCount: urls.length,
        questions: questions.slice(0, 12),
        allQuestionCount: questions.length,
      };
    })
    .sort((a, b) => b.mentions - a.mentions || a.domain.localeCompare(b.domain));

  const listed = brands.filter((b) => b.alive + b.dead + b.other > 0 || b.mentions > 0).slice(0, limit);
  return {
    generatedAt: new Date().toISOString(),
    week_start: questionIndex.week_start || null,
    checkedAt: audit.checkedAt || null,
    source: 'GenRank.com API v2 주간 응답 인용 도메인 + GeoScope 실제 HTTP 검진',
    totalDomains: brands.length,
    listed: listed.length,
    brands: listed,
    list: brands.slice(0, 200).map((b) => ({
      domain: b.domain, mentions: b.mentions, questionCount: b.questionCount, modelCount: b.modelCount,
      alive: b.alive, old: b.old, dead: b.dead, dated: b.dated, avgAgeDays: b.avgAgeDays, oldPctOfDated: b.oldPctOfDated,
    })),
  };
}

function main() {
  const audit = readJson(path.join(DATA, 'citation-audit.json'));
  const questionIndex = readJson(path.join(DATA, 'audit/questions-index.json'));
  const qdir = path.join(DATA, 'questions');
  const questionsDocs = fs.readdirSync(qdir).filter((f) => f.endsWith('.json')).map((f) => readJson(path.join(qdir, f)));
  const out = buildBrands({ audit, questionsDocs, questionIndex });
  const dest = path.join(DATA, 'audit/brand-index.json');
  fs.writeFileSync(dest, JSON.stringify(out) + '\n');
  fs.writeFileSync(path.join(DATA, 'audit/brands-list.json'), JSON.stringify({ generatedAt: out.generatedAt, week_start: out.week_start, checkedAt: out.checkedAt, totalDomains: out.totalDomains, brands: out.list }) + '\n');
  console.log(`Wrote ${path.relative(ROOT, dest)} — ${out.listed} brand pages of ${out.totalDomains} domains, ${(fs.statSync(dest).size / 1024).toFixed(0)} kB`);
  console.log(out.brands.slice(0, 8).map((b) => `${b.domain} m=${b.mentions} q=${b.questionCount} old=${b.old} dead=${b.dead} avg=${b.avgAgeDays}`).join('\n'));
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
