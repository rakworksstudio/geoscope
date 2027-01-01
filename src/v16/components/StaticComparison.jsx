import React from 'react';
import { GENRANK, GenRankLink } from './Chrome.jsx';
import { humanBytes, freshnessClass } from '../lib/swap.js';

// GeoScope v18 — the ONE real, pre-computed GenRank.com comparison rendered inside the static
// (SSR / prerendered) home page HTML. No click, no fetch, no JavaScript needed to see it:
// every value comes from public/data/audit/demo-comparison.json, whose `checks` are two real
// Worker /api/check-url?llms=1 responses for two real citations of the question.
// The interactive Swap Lab below /#swap runs the same comparison for any URL the user enters.

const WIN_KO = { me: '내 페이지', comp: '경쟁사', tie: '동률', na: '판정 보류' };
const FRESH_KO = { fresh: '최신 (6개월 이내)', caution: '주의 (6~18개월)', old: '오래됨 (18개월 초과)', unknown: '날짜 미상' };

function factLine(check) {
  if (!check) return '검사 결과 없음';
  const http = `HTTP ${check.httpCode ?? '—'} ${check.status === 'alive' ? '정상 응답' : check.status === 'dead' ? '죽은 링크' : check.status || ''}`.trim();
  const fresh = check.status === 'alive' ? `${FRESH_KO[freshnessClass(check)] || '날짜 미상'} · ${typeof check.ageDays === 'number' ? `${Number(check.ageDays).toLocaleString('ko-KR')}일 전` : '날짜 미상'}` : '날짜 판정 불가';
  return `${http} · ${fresh}`;
}

function signalLine(check) {
  if (!check) return '';
  const types = (check.jsonLdTypes || []).slice(0, 2).join(', ');
  const jsonld = check.hasJsonLd ? `JSON-LD ${check.jsonLdBlocks}블록${types ? ` (${types})` : ''}` : 'JSON-LD 없음';
  const l = check.llmsTxt;
  const llms = l ? (l.present ? `llms.txt 있음 (${humanBytes(l.bytes)})` : `llms.txt 없음 (HTTP ${l.httpCode ?? '—'})`) : 'llms.txt 미확인';
  return `${jsonld} · ${llms} · 본문 ${humanBytes(check.totalContentLength ?? check.contentLength)}`;
}

function patchDiffLines(demo) {
  const { kit, headDiff, checks } = demo;
  const patch = kit?.patch;
  if (!patch) return [];
  const diff = {};
  for (const r of headDiff || []) diff[r.key] = r;
  const lines = [];

  const mix = checks?.mine?.llmsTxt;
  lines.push(`# 1) /llms.txt — 내 페이지 HTTP ${mix?.httpCode ?? '—'} → 아래 ${patch.llmsTxt.split('\n').length}줄 추가`);
  for (const l of patch.llmsTxt.split('\n')) lines.push(l ? `+ ${l}` : '+');
  lines.push('');

  const jm = diff['date:jsonld-modified'];
  const newModified = patch.jsonLdObject?.dateModified || '';
  lines.push(`# 2) JSON-LD dateModified — 지금 "${jm?.mine ?? '없음'}" · 경쟁사 "${jm?.comp ?? '없음'}"`);
  lines.push(`+ "dateModified": ${JSON.stringify(newModified)}`);
  lines.push('');

  const mm = diff['date:meta-modified'];
  lines.push(`# 3) <meta> — 지금 없음 · 경쟁사 "${mm?.comp ?? '없음'}"`);
  for (const l of patch.metaTags.split('\n').filter((x) => /article:(published|modified)_time/.test(x))) lines.push(`+ ${l}`);
  lines.push('');
  lines.push(`# 4) 리드 첫 2~3문장 — 질문에 대한 직접 답 + 근거 수치 1개`);
  for (const l of patch.leadParagraph.split('\n').filter(Boolean)) lines.push(`+ ${l}`);
  return lines;
}

export default function StaticComparison({ demo }) {
  if (!demo || !demo.kit || !Array.isArray(demo.kit.rows) || demo.kit.rows.length !== 5) return null;
  const { question, competitor, mine, checks, kit, deltas, checkedAtKst } = demo;
  const rows = kit.rows;
  const v = kit.verdict || { tone: 'tie', line: '', meWins: [], compWins: [], ties: 0 };
  const reasons = rows.filter((r) => r.winner === 'comp');
  const diffLines = patchDiffLines(demo);
  const compCheck = checks?.comp;
  const mineCheck = checks?.mine;

  return (
    <section id="demo" className="proof" data-static-comparison="1" data-demo-verdict={v.tone} data-demo-slug={question.slug} aria-labelledby="proof-title">
      <div className="wrap">
        <div className="proof-head">
          <p className="sec-kicker mono">
            <span className="sec-no">실측</span> 미리 계산된 GenRank.com 비교 결과 — 클릭 없이 바로 보임
          </p>
          <h2 id="proof-title" className="proof-title">
            “{question.text}” — AI가 인용한 경쟁 페이지 vs 내 페이지, 5개 신호 실측
          </h2>
          <p className="proof-meta mono">
            GenRank.com API v2 측정 주 <strong data-demo-week="1">{question.weekStart}</strong> · 인용 {question.citationTotal}개 · 실측{' '}
            <strong data-demo-checked="1">{checkedAtKst}</strong> · <strong data-demo-source="1">출처: GenRank.com</strong> ·{' '}
            <a href={question.genrankUrl} target="_blank" rel="noopener noreferrer" className="src-link" data-demo-genrank-link="1">
              GenRank.com 질문 원문 ↗
            </a>
          </p>
          <p className="proof-note">
            아래는 GenRank.com API v2가 이 질문(“{question.text}”)에 실제로 인용한 두 URL을 GeoScope Worker가 방금 실제 HTTP GET으로 검진한 원본 응답입니다. 값을 지어내지 않았고,
            같은 비교를 아래 <a href="#swap" className="src-link">교체 랩</a>에서 내 URL로 다시 돌릴 수 있습니다.
          </p>
        </div>

        <div className="proof-urls">
          <div className="proof-url proof-url-comp" data-demo-side="comp">
            <p className="mono proof-url-k">경쟁 인용 — AI가 실제로 인용한 페이지 ({competitor.citedBy?.join(', ') || 'GenRank.com'})</p>
            <a href={competitor.url} target="_blank" rel="noopener noreferrer nofollow" className="proof-url-link" data-demo-comp-url="1">
              {competitor.url}
            </a>
            <p className="proof-url-facts mono">{factLine(compCheck)}</p>
            <p className="proof-url-facts mono">{signalLine(compCheck)}</p>
            <p className="proof-url-src mono">
              출처: GenRank.com 인용 · 측정 주 {question.weekStart} ·{' '}
              <a href={question.genrankUrl} target="_blank" rel="noopener noreferrer" className="src-link" data-demo-url-genrank="comp">
                GenRank.com 질문 원문 ↗
              </a>
            </p>
          </div>
          <div className="proof-url proof-url-mine" data-demo-side="mine">
            <p className="mono proof-url-k">내 페이지 예시 — 같은 질문에서 AI가 인용한 다른 URL ({mine.citedBy?.join(', ') || 'GenRank.com'})</p>
            <a href={mine.url} target="_blank" rel="noopener noreferrer nofollow" className="proof-url-link" data-demo-my-url="1">
              {mine.url}
            </a>
            <p className="proof-url-facts mono">{factLine(mineCheck)}</p>
            <p className="proof-url-facts mono">{signalLine(mineCheck)}</p>
            <p className="proof-url-src mono">
              출처: GenRank.com 인용 · 측정 주 {question.weekStart} ·{' '}
              <a href={question.genrankUrl} target="_blank" rel="noopener noreferrer" className="src-link" data-demo-url-genrank="mine">
                GenRank.com 질문 원문 ↗
              </a>
            </p>
          </div>
        </div>

        <div className="proof-verdict" data-demo-verdict-line="1">
          <p className="mono proof-verdict-k">
            교체 판정 · 경쟁사 {v.compWins?.length ?? 0} : 내 페이지 {v.meWins?.length ?? 0}
            {v.ties ? ` · 동률·보류 ${v.ties}` : ''} — 경쟁 인용이 지금 근거에서 앞섭니다
          </p>
          <p className="proof-verdict-line">{v.line}</p>
        </div>

        <div className="proof-main">
          <table className="cmp proof-cmp" data-demo-table="1">
            <caption className="sr-only">미리 계산된 내 페이지와 경쟁 인용 페이지의 5개 신호 실측 비교</caption>
            <thead>
              <tr>
                <th scope="col">신호</th>
                <th scope="col">경쟁 인용 ({competitor.host})</th>
                <th scope="col">내 페이지 예시 ({mine.host})</th>
                <th scope="col">델타 · 우세</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id} data-demo-signal={r.id} data-winner={r.winner}>
                  <th scope="row">{r.label}</th>
                  <td data-label="경쟁 인용">
                    <strong>{r.comp.main}</strong>
                    {r.comp.sub ? <span className="mono cell-sub">{r.comp.sub}</span> : null}
                  </td>
                  <td data-label="내 페이지">
                    <strong>{r.mine.main}</strong>
                    {r.mine.sub ? <span className="mono cell-sub">{r.mine.sub}</span> : null}
                  </td>
                  <td data-label="델타 · 우세">
                    <span className={`win win-${r.winner}`}>{WIN_KO[r.winner] || r.winner}</span>{' '}
                    <span className="proof-delta">{deltas?.[r.id]?.delta || ''}</span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="proof-src-line mono" data-demo-tfoot-genrank="1">
            위 5개 신호 행의 원천 — GenRank.com API v2 측정 주 <strong>{question.weekStart}</strong> · 인용 URL{' '}
            <a href={question.genrankUrl} target="_blank" rel="noopener noreferrer" className="src-link">
              GenRank.com 질문 원문 ↗
            </a>{' '}
            · 신호 값은 두 URL을 GeoScope Worker가 실제 HTTP GET으로 검진한 실측({checkedAtKst})
          </p>
        </div>

        <div className="proof-side">
          <div className="proof-side-col">
            <h3 className="proof-sub">경쟁사가 가져간 이유</h3>
            {reasons.length ? (
              <ol className="proof-reasons" data-demo-reasons="1">
                {reasons.map((r, i) => (
                  <li key={r.id} data-demo-reason={r.id}>
                    <span className="mono proof-reason-no">{String(i + 1).padStart(2, '0')}</span>
                    <div>
                      <p className="proof-reason-t">{r.label}</p>
                      <p className="proof-reason-d">{r.why}</p>
                    </div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="proof-reason-d">경쟁사가 앞선 신호가 없습니다 — 내 페이지가 이미 모든 결정 신호에서 앞서거나 같습니다.</p>
            )}
          </div>
          <div className="proof-side-col">
            <h3 className="proof-sub">붙여넣을 패치 diff — 실측값으로 만든 4종</h3>
            <pre className="code proof-diff" data-demo-patch="1">
              {diffLines.join('\n')}
            </pre>
            <p className="proof-side-note mono">
              전체 패치(llms.txt · JSON-LD · &lt;meta&gt; · 리드 문단)는 아래 교체 랩에서 복사·.md/.json 다운로드 · 실측 시각 {checkedAtKst} · 출처: GenRank.com
            </p>
          </div>
        </div>

        <p className="proof-cta-row">
          <a className="btn btn-red btn-lg" href="#swap" data-proof-cta="1">
            내 URL 비교하기 ↓
          </a>
          <span className="mono proof-cta-note">질문 · 경쟁 인용 · 내 페이지를 바꾸면 아래 교체 랩이 실제 HTTP로 다시 계산합니다.</span>
        </p>
      </div>
    </section>
  );
}
