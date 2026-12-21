import React from 'react';
import { fmtPct, fmtInt, fmtScore } from '../lib/format.js';
import { categoryHash } from '../lib/hooks.js';

function MatchBadge({ kind, rank }) {
  if (rank) {
    return (
      <span className="gg-match on" data-gg-match="1">
        {kind} {rank}위
      </span>
    );
  }
  return (
    <span className="gg-match off" data-gg-match="0">
      {kind} TOP 20 밖
    </span>
  );
}

function Top5Column({ side, title, sub, rows, week }) {
  return (
    <div className="gg-col" data-gg-col={side}>
      <div className="gg-col-head">
        <h3>{title}</h3>
        <span>
          {sub} · 측정 주 {week}
        </span>
      </div>
      <ol className="gg-list">
        {rows.map((r) => (
          <li key={`${side}-${r.rank}`} className="gg-row" data-gg-side={side} data-gg-rank={r.rank} data-gg-name={r.name}>
            <span className="gg-rank">{r.rank}</span>
            <span className="gg-name" title={r.name}>
              {r.name}
            </span>
            <span className="gg-meta">
              <b>{fmtScore(r.score)}</b>점
              {r.mention ? (
                <em>
                  언급 {fmtPct(r.mention.rate, 1)}
                </em>
              ) : null}
            </span>
            {side === 'ko' ? (
              <MatchBadge kind="글로벌" rank={r.match?.en?.rank} />
            ) : (
              <MatchBadge kind="한국" rank={r.match?.ko?.rank} />
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

/**
 * 한국 vs 글로벌(영어) AI 갭 — compact two-column panel that sits in the diagnosis tab's
 * lower card row. All values come straight from the ko snapshot and the language=en snapshot.
 */
export default function GlobalGap({ gap, globalIndex, categoryKey, liveMode }) {
  if (!gap) {
    const cats = globalIndex?.categories || [];
    return (
      <section className="panel gg-block gg-empty" data-section="global-gap" data-global-status="unavailable" data-global-key={categoryKey}>
        <div className="panel-head">
          <div>
            <h2 className="panel-title">한국 vs 글로벌 AI 갭</h2>
            <p className="panel-sub">한국어 AI 6곳과 글로벌(영어) AI 6곳이 각각 뽑은 TOP 5 비교</p>
          </div>
        </div>
        <div className="gg-empty-box">
          <p>
            {liveMode
              ? '이 카테고리의 글로벌(영어) 지수를 지금 불러오지 못했습니다. 실시간 API 연결 상태와 응답을 확인해 주세요.'
              : `이 카테고리는 글로벌(영어) 지수 스냅샷을 수집하지 않았습니다. GeoScope는 한국어 42개 카테고리 가운데 ${cats.length || 14}개 카테고리의 영어 인덱스(랭킹·매트릭스)를 함께 저장합니다.`}
          </p>
          {cats.length > 0 && (
            <div className="gg-empty-chips">
              {cats.map((c) => (
                <a key={c.key} className="chip" href={categoryHash({ key: c.key })}>
                  {c.name_ko}
                </a>
              ))}
            </div>
          )}
        </div>
      </section>
    );
  }

  const { top5Ko, top5En, koLeader, enLeader, surfaces, koreanBrands, koreanBrandsInGlobal } = gap;
  const koRank = koLeader.match?.en?.rank || null;
  const enRank = enLeader.match?.ko?.rank || null;
  const shownKr = koreanBrands.slice(0, 10);
  const restKr = koreanBrands.length - shownKr.length;
  const nKo = surfaces.koCount || 6;
  const nEn = surfaces.enCount || 6;

  return (
    <section className="panel gg-block" data-section="global-gap" data-global-status="ready" data-global-key={gap.key}>
      <div className="panel-head">
        <div>
          <h2 className="panel-title">한국 vs 글로벌 AI 갭</h2>
          <p className="panel-sub">한국어 AI {nKo}곳과 글로벌(영어) AI {nEn}곳이 각각 뽑은 TOP 5를 나란히 비교합니다</p>
        </div>
        <div className="gg-weeks">
          <span className="meta-chip" data-gg-week="ko">
            한국 측정 주 <b>{gap.koWeek}</b> · 방법론 v{gap.koMethodology}
          </span>
          <span className="meta-chip" data-gg-week="en">
            글로벌 측정 주 <b>{gap.enWeek}</b> · 방법론 v{gap.enMethodology}
          </span>
        </div>
      </div>

      {gap.weekDiffers && (
        <p className="gg-week-note" data-gg-week-diff="1">
          두 지수의 측정 주가 다릅니다. 글로벌(영어) 지수는 한국어 지수보다 이전 주에 측정된 값이므로, 주간 변화가 아닌 각 지수의 최신 공개 측정 주 기준으로 비교합니다.
        </p>
      )}

      <div className="gg-cols">
        <Top5Column side="ko" title={`한국 AI ${nKo}곳이 뽑은 TOP 5`} sub="한국어 인덱스" rows={top5Ko} week={gap.koWeek} />
        <Top5Column side="en" title={`글로벌(영어) AI ${nEn}곳이 뽑은 TOP 5`} sub="영어(북미·글로벌) 인덱스" rows={top5En} week={gap.enWeek} />
      </div>

      <div className="gg-cards">
        <article className="gg-card" data-gg-card="ko-leader" data-gg-value={koRank ? `en-${koRank}` : 'out'}>
          <span className="gg-card-label">한국 1위 → 글로벌 순위</span>
          <div className="gg-card-name">{koLeader.row.name}</div>
          <div className="gg-card-value">{koRank ? `글로벌 ${koRank}위` : '글로벌 TOP 20 밖'}</div>
          <p className="gg-card-sub">
            {koRank ? `글로벌(영어) AI ${nEn}곳 순위는 ${koRank}위(${koLeader.match.en.name})입니다.` : `글로벌(영어) AI ${nEn}곳 TOP 20에는 같은 브랜드가 없습니다.`}
          </p>
        </article>

        <article className="gg-card" data-gg-card="en-leader" data-gg-value={enRank ? `ko-${enRank}` : 'out'}>
          <span className="gg-card-label">글로벌 1위 → 한국 순위</span>
          <div className="gg-card-name">{enLeader.row.name}</div>
          <div className="gg-card-value">{enRank ? `한국 ${enRank}위` : '한국 TOP 20 밖'}</div>
          <p className="gg-card-sub">
            {enRank
              ? enRank === 1
                ? '글로벌 1위가 한국어 AI에서도 1위입니다.'
                : `글로벌에선 1위인데 한국어 AI에선 ${enRank}위(${enLeader.match.ko.name})로 밀립니다.`
              : `한국어 AI ${nKo}곳 TOP 20에는 같은 브랜드가 없습니다.`}
          </p>
        </article>

        <article className="gg-card" data-gg-card="korean-brands" data-gg-kr-total={koreanBrands.length} data-gg-kr-in={koreanBrandsInGlobal.length}>
          <span className="gg-card-label">한국 브랜드 글로벌 진입</span>
          {koreanBrands.length === 0 ? (
            <>
              <div className="gg-card-value">해당 없음</div>
              <p className="gg-card-sub">한국어 TOP 20에는 한국 브랜드가 없습니다.</p>
            </>
          ) : (
            <>
              <div className="gg-card-value">
                {koreanBrands.length}곳 중 {koreanBrandsInGlobal.length}곳 진입
              </div>
              <ul className="gg-kr-list">
                {shownKr.map((k) => (
                  <li key={k.ko.slug || k.ko.rank} data-gg-kr={k.ko.name} data-gg-kr-in={k.match ? '1' : '0'}>
                    <span>
                      {k.ko.rank}위 {k.ko.name}
                    </span>
                    <b>{k.match ? `글로벌 ${k.match.en.rank}위` : '글로벌 TOP 20 밖'}</b>
                  </li>
                ))}
                {restKr > 0 && <li className="gg-kr-more">외 {restKr}곳</li>}
              </ul>
            </>
          )}
        </article>
      </div>

      <details className="fold" id="global-matched">
        <summary>
          <span className="fold-title">양쪽 TOP 20에 함께 오른 브랜드 {gap.matchedCount}쌍</span>
          <span className="fold-hint">한국어 순위 ↔ 글로벌 순위 · 언급률 비교</span>
        </summary>
        <div className="fold-body">
          {gap.matchedRows.length === 0 ? (
            <p className="muted small">
              두 인덱스의 TOP 20에서 이름이 겹치는 브랜드가 없습니다. 같은 카테고리라도 한국어 시장과 북미·글로벌 시장의 추천 브랜드가 완전히 다르다는 뜻입니다.
            </p>
          ) : (
            <div className="table-scroll">
              <table className="data gg-match-table">
                <thead>
                  <tr>
                    <th className="num">한국</th>
                    <th>한국어 TOP 20 브랜드</th>
                    <th className="num">글로벌</th>
                    <th>글로벌(영어) 브랜드</th>
                    <th className="num">한국 언급률</th>
                    <th className="num">글로벌 언급률</th>
                  </tr>
                </thead>
                <tbody>
                  {gap.matchedRows.map((m) => (
                    <tr key={`${m.ko.rank}-${m.en.rank}`} data-gg-pair={`${m.ko.rank}-${m.en.rank}`}>
                      <td className="num">{m.ko.rank}</td>
                      <td className="gg-cell-ko">{m.ko.name}</td>
                      <td className="num">{m.en.rank}</td>
                      <td className="gg-cell-en">{m.en.name}</td>
                      <td className="num">{m.koMention ? fmtPct(m.koMention.rate, 1) : '—'}</td>
                      <td className="num">{m.enMention ? fmtPct(m.enMention.rate, 1) : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <p className="fold-note">
            브랜드 대조는 언어별 표기 차이를 한영 별칭표와 이름 토큰 규칙으로 맞춘 GeoScope 자체 계산입니다. GenRank.com의 공식 동일 브랜드 판정이 아니며, 같은 브랜드의 다른 상품이 한 쌍으로 짝지어질 수 있습니다.
          </p>
        </div>
      </details>

      <details className="fold" id="global-models">
        <summary>
          <span className="fold-title">
            AI 모델 구성 차이 — 공통 {surfaces.commonModels.length}곳 · 글로벌만 {surfaces.enOnlyModels.length}곳 · 한국만 {surfaces.koOnlyModels.length}곳
          </span>
          <span className="fold-hint">model_id 기준으로 비교</span>
        </summary>
        <div className="fold-body">
          <div className="gg-model-groups">
            <div>
              <h4>공통 ({surfaces.commonModels.length})</h4>
              <div className="gg-model-chips">
                {surfaces.commonModels.map((m) => (
                  <span key={m.model_id} className="gg-model-chip common" title={`한국어: ${m.koName} · 영어: ${m.enName}`}>
                    {m.enName}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h4>글로벌(영어)에만 ({surfaces.enOnlyModels.length})</h4>
              <div className="gg-model-chips">
                {surfaces.enOnlyModels.map((m) => (
                  <span key={m.model_id} className="gg-model-chip en-only">
                    {m.name}
                  </span>
                ))}
              </div>
            </div>
            <div>
              <h4>한국어에만 ({surfaces.koOnlyModels.length})</h4>
              <div className="gg-model-chips">
                {surfaces.koOnlyModels.map((m) => (
                  <span key={m.model_id} className="gg-model-chip ko-only">
                    {m.name}
                  </span>
                ))}
              </div>
            </div>
          </div>
          <p className="fold-note">
            같은 model_id를 쓰는 AI는 두 인덱스에서 같은 모델이지만, 가중치와 순위는 각 언어 인덱스에서 따로 계산됩니다. 데이터 출처: GenRank.com API v2 (language=ko, language=en).
          </p>
        </div>
      </details>

      <p className="gg-source">
        데이터 출처: <a href="https://www.genrank.com" target="_blank" rel="noopener noreferrer">GenRank.com</a> API v2 · 한국어 인덱스(측정 주 {gap.koWeek})와 영어 인덱스(측정 주 {gap.enWeek}) 원문 수치 기준 · 글로벌 1위 {fmtInt(enLeader.row.score ?? 0)}점
      </p>
    </section>
  );
}
