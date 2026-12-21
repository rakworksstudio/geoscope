// Helpers for the raw-answer backdata (AI 6 surfaces' verbatim responses).
// Response text is shown as-is apart from stripping markdown syntax so it reads cleanly.

export function cleanAnswer(raw) {
  let t = String(raw || '').replace(/\r\n?/g, '\n');
  if (!t.trim()) return '';
  const lines = t.split('\n');
  const out = [];
  for (const line of lines) {
    const s = line.trim();
    // Markdown table separator row: |---|:--:|
    if (/^\|?[\s:|-]+\|?$/.test(s) && s.includes('-')) continue;
    // Table row -> "cell · cell · cell"
    if (s.startsWith('|') && s.endsWith('|')) {
      const cells = s
        .slice(1, -1)
        .split('|')
        .map((c) => c.trim())
        .filter((c) => c.length > 0);
      if (cells.length) out.push(cells.join(' · '));
      continue;
    }
    let l = s
      .replace(/^#{1,6}\s*/, '')
      .replace(/^\s*[*•]\s+/, '• ')
      .replace(/^-\s+/, '• ');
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

/** First readable chunk of a cleaned answer, cut at a sentence/line boundary. */
export function excerptOf(text, maxLen = 240) {
  const clean = String(text || '');
  if (clean.length <= maxLen) return clean;
  const window = clean.slice(0, maxLen);
  const cutCandidates = [window.lastIndexOf('\n'), window.lastIndexOf('. '), window.lastIndexOf('다. '), window.lastIndexOf('요. ')];
  const cut = Math.max(...cutCandidates);
  if (cut >= Math.floor(maxLen * 0.55)) {
    const end = clean[cut] === '\n' ? cut : cut + 1;
    return `${clean.slice(0, end).trim()}…`;
  }
  return `${window.trim()}…`;
}

export const VERDICT_META = {
  agreed: { label: '합의됨', tone: 'good', stamp: '합의됨' },
  split: { label: '모델별 분열', tone: 'warn', stamp: '모델별 분열' },
  concentrated: { label: '핵심 출처 집중', tone: 'bad', stamp: '핵심 출처 집중' },
};

export function verdictMeta(verdict) {
  const code = verdict?.code || 'split';
  return {
    code,
    label: verdict?.label || VERDICT_META[code]?.label || '모델별 분열',
    tone: verdict?.tone || VERDICT_META[code]?.tone || 'warn',
    line1: verdict?.line1 || '',
    line2: verdict?.line2 || '',
  };
}

/** Aggregate reading across all questions of one category's backdata document. */
export function categoryEvidence(qdoc) {
  const questions = qdoc?.questions || [];
  const counts = { agreed: 0, split: 0, concentrated: 0 };
  let responses = 0;
  let citations = 0;
  const domains = new Map();
  for (const q of questions) {
    const code = q.verdict?.code || 'split';
    if (counts[code] !== undefined) counts[code] += 1;
    for (const r of q.responses || []) {
      if ((r.response_text || '').trim()) responses += 1;
      for (const c of r.citations || []) {
        if (!c.domain) continue;
        citations += 1;
        if (!domains.has(c.domain)) domains.set(c.domain, { domain: c.domain, citations: 0, models: new Set() });
        const d = domains.get(c.domain);
        d.citations += 1;
        d.models.add(r.model_id);
      }
    }
  }
  const topDomains = [...domains.values()]
    .map((d) => ({ domain: d.domain, citations: d.citations, models: d.models.size }))
    .sort((a, b) => b.models - a.models || b.citations - a.citations || a.domain.localeCompare(b.domain))
    .slice(0, 5);
  return { questionCount: questions.length, counts, responses, citations, uniqueDomains: domains.size, topDomains };
}

export function questionUrl(slug) {
  return `https://www.genrank.com/ko-kr/q/${encodeURIComponent(slug)}`;
}
