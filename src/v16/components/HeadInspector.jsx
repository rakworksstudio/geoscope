import React, { useMemo } from 'react';
import { buildHeadDiff, headRawDump, HEAD_DIFF_STATUS_KO, brandFromUrl } from '../lib/swap.js';
import { CopyButton } from './Chrome.jsx';

/**
 * v17 — 「HTTP 응답 헤더 · <head> 날것 인스펙터」 (head diff drawer).
 * Shows only what the Worker actually returned for this run: the allowlisted response headers
 * (content-type · cache-control · last-modified · x-robots-tag · content-length · content-range ·
 * etag · content-language) and parsed <head> signals. Missing signals are marked, never filled.
 */
export default function HeadInspector({ mine, comp, myUrl, competitorUrl }) {
  const rows = useMemo(() => buildHeadDiff(mine, comp), [mine, comp]);
  const counts = useMemo(() => {
    const c = { same: 0, diff: 0, onlyMine: 0, onlyComp: 0, none: 0 };
    for (const r of rows) c[r.status] = (c[r.status] || 0) + 1;
    return c;
  }, [rows]);
  const mineDump = useMemo(() => headRawDump(mine, myUrl), [mine, myUrl]);
  const compDump = useMemo(() => headRawDump(comp, competitorUrl), [comp, competitorUrl]);
  const copyText = useMemo(
    () => `# 인용 유통기한 · HTTP 응답 헤더 · <head> 날것 비교\n\n## 내 페이지\n${mineDump}\n\n## 경쟁 인용\n${compDump}\n\n${rows
      .map((r) => `[${HEAD_DIFF_STATUS_KO[r.status]}] ${r.label}: ${r.mine ?? '—'} | ${r.comp ?? '—'}`)
      .join('\n')}`,
    [mineDump, compDump, rows],
  );

  return (
    <details className="headraw" data-head-inspector="1" open>
      <summary className="headraw-summary">
        <span className="headraw-title">
          <span className="mono headraw-no">05</span> HTTP 응답 헤더 · &lt;head&gt; 날것 인스펙터
        </span>
        <span className="mono headraw-count" data-head-diff-count="1">
          다름 {counts.diff} · 한쪽만 {counts.onlyMine + counts.onlyComp} · 같음 {counts.same} · 없음 {counts.none}
        </span>
      </summary>
      <p className="headraw-note">
        이번 실행에서 Worker <code className="inline-code">/api/check-url?llms=1</code>이 실제로 받은 응답 헤더(허용 목록 10종)와{' '}
        <code className="inline-code">&lt;head&gt;</code> 메타만 보여 줍니다. “—”는 응답에 없었거나 응답 자체가 없다는 뜻이지, 지어낸 값이
        아닙니다.
      </p>

      <div className="headraw-grid">
        <div className="table-scroll headraw-table-wrap">
          <table className="headraw-table" data-head-diff="1">
            <caption className="sr-only">내 페이지와 경쟁사 인용 페이지의 HTTP 응답 헤더 및 head 메타 차이</caption>
            <thead>
              <tr>
                <th scope="col">신호</th>
                <th scope="col">내 페이지 ({brandFromUrl(myUrl) || '—'})</th>
                <th scope="col">경쟁사 ({brandFromUrl(competitorUrl) || '—'})</th>
                <th scope="col">차이</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} data-head-row={r.key} data-head-status={r.status} className={`hr-row hr-${r.status}`}>
                  <th scope="row" className="mono hr-label">
                    {r.label}
                  </th>
                  <td className="mono hr-val" data-head-side="mine">
                    {r.mine ?? <span className="hr-none">— 없음</span>}
                  </td>
                  <td className="mono hr-val" data-head-side="comp">
                    {r.comp ?? <span className="hr-none">— 없음</span>}
                  </td>
                  <td>
                    <span className={`hr-badge hr-badge-${r.status}`}>
                      {r.status === 'onlyMine' ? '내 페이지에만' : r.status === 'onlyComp' ? '경쟁사에만' : HEAD_DIFF_STATUS_KO[r.status]}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="headraw-dumps">
          <div className="headraw-dump" data-head-raw="mine">
            <div className="headraw-dump-head">
              <p className="mono headraw-dump-k">내 페이지 — 응답 헤더 + head 원문</p>
            </div>
            <pre className="code headraw-pre">{mineDump}</pre>
          </div>
          <div className="headraw-dump" data-head-raw="comp">
            <div className="headraw-dump-head">
              <p className="mono headraw-dump-k">경쟁 인용 — 응답 헤더 + head 원문</p>
            </div>
            <pre className="code headraw-pre">{compDump}</pre>
          </div>
          <div className="headraw-actions">
            <CopyButton text={copyText} label="헤더·head 원문 복사" copiedLabel="원문 복사됨" className="btn btn-ghost" testid="head-raw-copy" />
          </div>
        </div>
      </div>
    </details>
  );
}
