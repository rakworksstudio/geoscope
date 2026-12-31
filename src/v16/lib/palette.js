// GeoScope v17 — ⌘K command palette search (pure logic, unit-tested in scripts/test_v17.mjs).
// Data: /data/audit/search-index.json (166 questions · 72 brands · 42 categories + gap rows).

export const QUICK_ACTIONS = [
  { key: 'a:swap', kind: 'action', title: '교체 랩 — Citation Swap Lab', sub: '질문 · 경쟁사 인용 · 내 URL → 5개 신호 실측 비교 · 영수증 · 헤더 인스펙터', href: '/#swap', hint: '홈' },
  { key: 'a:radar', kind: 'action', title: '빈자리 레이더', sub: 'AI가 아직 인용 중인 빈자리 질문 166개 순위 · /opportunities/', href: '/opportunities/', hint: '화면' },
  { key: 'a:watch', kind: 'action', title: '워치리스트 · 주간 Diff', sub: '저장한 질문·브랜드의 주간 스냅샷과 월요일 보고 요약', href: '/#watch', hint: '섹션' },
  { key: 'a:discoveries', kind: 'action', title: '데이터 발견 3건', sub: '실측에서만 나온 인용 나이·JSON-LD 발견', href: '/#discoveries', hint: '섹션' },
  { key: 'a:brands', kind: 'action', title: '브랜드 72개', sub: '인용 도메인별 유통기한·질문', href: '/brands/', hint: '화면' },
  { key: 'a:categories', kind: 'action', title: '카테고리 42개', sub: '카테고리별 인용 유통기한 분포', href: '/categories/', hint: '화면' },
  { key: 'a:questions', kind: 'action', title: '질문 166개', sub: '질문별 인용 출처 검진표', href: '/questions/', hint: '화면' },
];

export const PALETTE_LIMITS = { questions: 8, brands: 6, categories: 6 };

export function buildPaletteGroups(query, index) {
  const needle = String(query || '').trim().toLowerCase();
  const tokens = needle.split(/\s+/).filter(Boolean);
  const match = (hay) => tokens.every((t) => hay.includes(t));
  const groups = [];
  const actions = QUICK_ACTIONS.filter((a) => !needle || match(`${a.title} ${a.sub} ${a.hint}`.toLowerCase()));
  if (actions.length) groups.push({ id: 'actions', label: '바로 가기', items: actions.slice(0, needle ? 4 : QUICK_ACTIONS.length) });
  if (!needle || !index) return groups;

  if (Array.isArray(index.questions)) {
    const items = [];
    for (const x of index.questions) {
      if (!match(`${x.text} ${x.categoryName} ${x.slug} ${x.group || ''}`.toLowerCase())) continue;
      items.push({
        key: `q:${x.slug}`,
        kind: 'question',
        title: `“${x.text}”`,
        sub: `${x.categoryName}${typeof x.gap === 'number' ? ` · 빈자리 ${x.gap}자리${x.difficultyLabel ? ` (${x.difficultyLabel})` : ''}` : ''}`,
        href: `/q/${x.slug}/`,
        altHref: `/?q=${x.slug}#swap`,
        hint: '질문',
      });
      if (items.length >= PALETTE_LIMITS.questions) break;
    }
    if (items.length) groups.push({ id: 'questions', label: `질문 ${items.length}`, items });
  }
  if (Array.isArray(index.brands)) {
    const items = [];
    for (const b of index.brands) {
      if (!match(String(b.domain || '').toLowerCase())) continue;
      items.push({
        key: `b:${b.domain}`,
        kind: 'brand',
        title: b.domain,
        sub: `인용 ${Number(b.mentions || 0).toLocaleString('ko-KR')}회 · 질문 ${b.questionCount ?? '—'}개`,
        href: `/b/${b.domain}/`,
        hint: '브랜드',
      });
      if (items.length >= PALETTE_LIMITS.brands) break;
    }
    if (items.length) groups.push({ id: 'brands', label: `브랜드 ${items.length}`, items });
  }
  if (Array.isArray(index.categories)) {
    const items = [];
    for (const c of index.categories) {
      if (!match(`${c.name} ${c.en || ''} ${c.key} ${c.group || ''}`.toLowerCase())) continue;
      items.push({
        key: `c:${c.key}`,
        kind: 'category',
        title: c.name,
        sub: `${c.group || ''}${c.en ? ` · ${c.en}` : ''} · 질문 ${c.questionCount ?? '—'}개`,
        href: `/c/${c.key}/`,
        hint: '카테고리',
      });
      if (items.length >= PALETTE_LIMITS.categories) break;
    }
    if (items.length) groups.push({ id: 'categories', label: `카테고리 ${items.length}`, items });
  }
  return groups;
}

export function flattenPaletteGroups(groups) {
  const flat = [];
  for (const g of groups || []) for (const it of g.items || []) flat.push(it);
  return flat;
}
