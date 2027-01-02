// GeoScope v16 — shape adapters shared by the build (prerender) and the client router.

export function homeQuestions(questionsIndex) {
  return (questionsIndex?.questions || []).map((q) => ({
    slug: q.slug,
    questionText: q.questionText,
    categoryName: q.categoryName,
    categoryKey: q.categoryKey,
  }));
}

// v21 — the fields the home first screen (StampMachine + StampCard + StampFlow) needs; the
// stamps.json build output keeps the extra metadata for tests and other pages.
export function slimStamps(stamps) {
  if (!stamps) return null;
  const questions = {};
  for (const [slug, q] of Object.entries(stamps.questions || {})) {
    questions[slug] = {
      slug: q.slug,
      text: q.text,
      categoryName: q.categoryName,
      measured: q.measured,
      alive: q.alive,
      dated: q.dated,
      fresh: q.fresh,
      caution: q.caution,
      old: q.old,
      unknown: q.unknown,
      oldPct: q.oldPct,
      halfLifeDays: q.halfLifeDays,
      avgAgeDays: q.avgAgeDays,
      verdict: q.verdict,
      verdictLabel: q.verdictLabel,
      oldest: q.oldest,
    };
  }
  return {
    week_start: stamps.week_start,
    checkedAt: stamps.checkedAt,
    defaultSlug: stamps.defaultSlug,
    sampleChips: stamps.sampleChips,
    overall: stamps.overall,
    counts: stamps.counts,
    questions,
  };
}

export function slimBrandList(brandIndex) {
  return (brandIndex?.brands || []).map((b) => ({
    domain: b.domain,
    mentions: b.mentions,
    questionCount: b.questionCount,
    modelCount: b.modelCount,
    alive: b.alive,
    old: b.old,
    dead: b.dead,
    dated: b.dated,
    avgAgeDays: b.avgAgeDays,
    oldPctOfDated: b.oldPctOfDated,
  }));
}

export function slimCategories(categoriesIndex) {
  return (categoriesIndex?.categories || []).map((c) => ({
    key: c.key,
    group: c.group,
    name_ko: c.name_ko,
    name_en: c.name_en,
    questionCount: c.questionCount,
    uniqueUrls: c.uniqueUrls,
    measured: c.measured,
    alive: c.status?.alive ?? 0,
    dead: c.status?.dead ?? 0,
    old: c.freshnessOfAlive?.old ?? 0,
    down: (c.status?.blocked || 0) + (c.status?.challenge || 0) + (c.status?.timeout || 0) + (c.status?.error || 0) + (c.status?.invalid || 0),
    unknown: c.freshnessOfAlive?.unknown ?? 0,
    fresh: c.freshnessOfAlive?.fresh ?? 0,
    caution: c.freshnessOfAlive?.caution ?? 0,
    week_start: c.week_start,
  }));
}
