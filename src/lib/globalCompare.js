// 한국어(ko) 인덱스와 영어(en, 북미·글로벌) 인덱스의 "한국 vs 글로벌 AI 갭" 계산.
//
// 두 인덱스는 같은 카테고리 key를 쓰지만 브랜드·질문 엔티티는 언어별로 따로 관리되고
// 브랜드 표기도 다릅니다(예: 삼성 갤럭시 S26 울트라 ↔ Samsung Galaxy S26 Ultra).
// 그래서 여기서는 이름 토큰을 대조해 같은 브랜드·상품을 찾습니다.
//   - 라틴 문자·숫자 토큰은 그대로 비교합니다. (모델 번호 숫자 토큰은 한 글자라도 유지)
//   - 한글 토큰은 아래 별칭표(KO_ALIAS)로 영문 표기 토큰으로 바꿔 비교하고,
//     별칭이 없는 한글 토큰은 서로 다른 표기임을 나타내는 불투명 토큰(#...)으로 남깁니다.
//   - 'card', 'edition' 같은 일반어는 STOP_WORDS로 빼고 비교합니다.
//   - 양쪽 모두 모델 번호(숫자가 든 토큰)를 가지고 있는데 하나도 겹치지 않으면 다른 상품으로 봅니다.
//   - 'Pro/Air/Max/Ultra' 같은 라인 표기가 양쪽에 있는데 서로 다르면 다른 상품으로 봅니다.
// 이 대조는 표기 차이를 보정하기 위한 휴리스틱이며, GenRank.com이 제공하는 공식 동일 브랜드
// 판정이 아닙니다. 같은 브랜드의 다른 상품이 한 쌍으로 짝지어질 수 있습니다.

const KO_ALIAS = {
  // 전자·가전·자동차
  삼성: ['samsung'], 삼성전자: ['samsung'], 삼성카드: ['samsung'], 갤럭시: ['galaxy'],
  갤럭시탭: ['galaxy'], 갤럭시북: ['galaxybook'], 엘지: ['lg'], 현대: ['hyundai'],
  현대자동차: ['hyundai'], 현대카드: ['hyundai'], 기아: ['kia'], 제네시스: ['genesis'],
  테슬라: ['tesla'], 애플: ['apple'], 아이폰: ['iphone'], 아이패드: ['ipad'], 맥북: ['macbook'],
  혼다: ['honda'], 도요타: ['toyota'], 렉서스: ['lexus'], 포드: ['ford'],
  구글: ['google'], 픽셀: ['pixel'], 마이크로소프트: ['microsoft'], 코파일럿: ['copilot'],
  챗지피티: ['chatgpt'], 클로드: ['claude'], 제미나이: ['gemini'], 퍼플렉시티: ['perplexity'],
  어도비: ['adobe'], 파이어플라이: ['firefly'], 캔바: ['canva'], 미드저니: ['midjourney'],
  레노버: ['lenovo'], 아이디어패드: ['ideapad'], 슬림: ['slim'], 씽크패드: ['thinkpad'], 델: ['dell'],
  샤오미: ['xiaomi'], 레드미: ['redmi'], 오포: ['oppo'], 비보: ['vivo'], 원플러스: ['oneplus'],
  소니: ['sony'], 파나소닉: ['panasonic'], 다이슨: ['dyson'], 보쉬: ['bosch'], 필립스: ['philips'],
  월풀: ['whirlpool'], 마이탁: ['maytag'], 일렉트로룩스: ['electrolux'], 프리지데어: ['frigidaire'],
  키친에이드: ['kitchenaid'], 코웨이: ['coway'], 캐리어: ['carrier'], 비스포크: ['bespoke'],
  스타일러: ['styler'], 에어드레서: ['airdresser'], 트롬: ['tromm'],
  // 제품 라인 표기
  프로: ['pro'], 맥스: ['max'], 울트라: ['ultra'], 라이트: ['lite'], 플러스: ['plus'], 미니: ['mini'],
  폴드: ['fold'], 플립: ['flip'], 애플티비: ['apple', 'tv'],
  // 미디어·식음
  넷플릭스: ['netflix'], 디즈니: ['disney'], 유튜브: ['youtube'], 스포티파이: ['spotify'],
  아마존: ['amazon'], 크런치롤: ['crunchyroll'], 왓챠: ['watcha'], 티빙: ['tving'],
  스타벅스: ['starbucks'], 네스프레소: ['nespresso'], 일리: ['illy'], 하이네켄: ['heineken'],
  아사히: ['asahi'], 호가든: ['hoegaarden'], 기네스: ['guinness'], 버드와이저: ['budweiser'],
  코로나: ['corona'], 칭따오: ['tsingtao'], 블루문: ['blue', 'moon'], 파울라너: ['paulaner'],
  // 여행·예약·항공
  스카이스캐너: ['skyscanner'], 아고다: ['agoda'], 부킹닷컴: ['booking'], 야놀자: ['yanolja'],
  여기어때: ['yeogi'], 에어비앤비: ['airbnb'], 클룩: ['klook'], 하나투어: ['hanatour'],
  모두투어: ['modetour'], 노랑풍선: ['yellow', 'balloon'], 트립닷컴: ['trip'],
  항공: ['air', 'lines', 'airlines'], 항공사: ['airlines'], 에어: ['air'],
  대한항공: ['korean', 'air'], 아시아나: ['asiana'], 제주항공: ['jeju', 'air'], 진에어: ['jin', 'air'],
  에어부산: ['air', 'busan'], 에어프레미아: ['air', 'premia'], 티웨이: ['tway'],
  일본: ['japan'], 일본항공: ['japan', 'airlines'], 델타: ['delta'], 에미레이트: ['emirates'],
  튀르키예: ['turkish'], 프랑스: ['france'], 에어프랑스: ['air', 'france'], 싱가포르: ['singapore'],
  카타르: ['qatar'], 에바: ['eva'], 스칸디나비아: ['scandinavian'],
  // 피트니스
  애니타임: ['anytime'], 피트니스: ['fitness'], 플래닛: ['planet'], 라이프: ['life'],
  스포애니: ['spoany'], 짐박스: ['gymbox'], 에이블짐: ['able', 'gym'], 바디채널: ['bodychannel'],
  헬스보이짐: ['healthboy'], 커브스: ['curves'], 크로스핏: ['crossfit'],
  // 금융·기타
  신한: ['shinhan'], 신한카드: ['shinhan'], 국민: ['kb'], 국민카드: ['kb'], 우리: ['woori'],
  우리카드: ['woori'], 하나: ['hana'], 하나카드: ['hana'], 롯데: ['lotte'], 롯데카드: ['lotte'],
  토스: ['toss'], 토스뱅크: ['toss'], 케이뱅크: ['kbank'], 카카오: ['kakao'], 네이버: ['naver'],
  쿠팡: ['coupang'],
};

// 띄어쓰기만 다른 기능어(대조에 영향 없음)
const KO_IGNORE = new Set(['계열', '시리즈', '용', '세트', '버전', '앱', '플랫폼']);

// 일반어·수식어 — 브랜드 동일성 판단에서 뺍니다. (pro/max/ultra/air/plus/lite/mini/fold는
// 제품 라인을 구분하므로 빼지 않습니다.)
const STOP_WORDS = new Set([
  'the', 'and', 'for', 'from', 'with', 'of', 'in', 'on', 'to', 'by', 'a', 'an',
  'best', 'top', 'card', 'cards', 'credit', 'brand', 'app', 'apps', 'new', 'edition', 'series',
  'standard', 'basic', 'premium', 'one', 'two', 'three', 'zero', 'first', 'second', 'official',
  'online', 'review', 'reviews', 'guide', 'buying', 'com', 'tab', 'model', 'ai', 'product',
  'products', 'gen', 'generation', 'inch',
]);

// 제품 라인 표기 — 양쪽에 있으면서 겹치지 않으면 다른 라인으로 봅니다.
const LINE_WORDS = new Set(['pro', 'max', 'ultra', 'plus', 'lite', 'mini', 'air', 'fold', 'flip', 'neo', 'duo', 'prime', 'edge']);

// 한국 브랜드(한국 기업 브랜드·라인) 판별용 토큰. 대조가 아니라 '한국 브랜드가 글로벌 AI에
// 진입했는지'를 요약할 때만 씁니다.
const KOREAN_BRAND_TOKENS = new Set([
  'samsung', 'galaxy', 'galaxybook', 'lg', 'hyundai', 'kia', 'genesis', 'naver', 'kakao', 'coupang',
  'toss', 'shinhan', 'kb', 'hana', 'woori', 'lotte', 'kbank', 'coway', 'spoany', 'gymbox', 'able',
  'bodychannel', 'healthboy', 'tving', 'wavve', 'watcha', 'yeogi', 'yanolja', 'hanatour', 'modetour',
  'amorepacific', 'sk', 'kt', 'uplus', 'musinsa', 'baemin', 'karrot', 'tway', 'jeju', 'asiana',
  'jin', 'busan', 'premia', 'tromm', 'bespoke', 'styler', 'airdresser', 'clova', 'wrtn', 'tossbank',
  'cass', 'terra', 'korea', 'korean',
]);

function splitRuns(name) {
  const cleaned = String(name || '')
    .toLowerCase()
    .replace(/[®™©℠]/g, ' ')
    .replace(/[_/·・|+&]/g, ' ');
  return cleaned.match(/[\uac00-\ud7a3]+|[a-z0-9]+/g) || [];
}

export function nameTokens(name) {
  const runs = splitRuns(name);
  const tokens = new Set();
  for (const run of runs) {
    if (/[\uac00-\ud7a3]/.test(run)) {
      if (KO_IGNORE.has(run)) continue;
      const mapped = KO_ALIAS[run];
      if (mapped) {
        for (const t of mapped) if (!STOP_WORDS.has(t)) tokens.add(t);
      } else {
        tokens.add(`#${run}`); // 별칭 없는 한글 토큰: 영문 토큰과 겹치지 않는 불투명 토큰
      }
    } else if (/^\d+$/.test(run)) {
      tokens.add(run); // 모델 번호 숫자(8, 18, 125 …)는 한 자리도 유지
    } else if (run.length >= 2 && !STOP_WORDS.has(run)) {
      tokens.add(run);
    }
  }
  return [...tokens];
}

const normName = (s) =>
  String(s || '')
    .toLowerCase()
    .replace(/[®™©℠]/g, '')
    .replace(/[^a-z0-9\uac00-\ud7a3]/g, '');

const hasDigit = (t) => /\d/.test(t) && !t.startsWith('#');
const isPureNumber = (t) => /^\d+$/.test(t);
const lineTokens = (set) => [...set].filter((t) => LINE_WORDS.has(t));

function scorePair(a, b) {
  const A = a.tokens;
  const B = b.tokens;
  if (!A.size || !B.size) return null;
  const shared = [...A].filter((t) => B.has(t));
  if (shared.length === 0) return null;
  // 숫자만 겹치는 것은 모델 번호 우연 일치로 봅니다.
  if (!shared.some((t) => !isPureNumber(t))) return null;
  const aDigits = [...A].filter(hasDigit);
  const bDigits = [...B].filter(hasDigit);
  if (aDigits.length && bDigits.length && !shared.some(hasDigit)) return null;
  const lineA = lineTokens(A);
  const lineB = lineTokens(B);
  if (lineA.length && lineB.length && !lineA.some((t) => lineB.includes(t))) return null;
  const sizeA = A.size;
  const sizeB = B.size;
  const subset = shared.length === sizeA || shared.length === sizeB;
  if (lineA.length !== lineB.length && !subset) {
    // 한쪽에만 라인 표기가 있고 다른 쪽에 별도 토큰이 남는 경우(예: MacBook Air ↔ MacBook Neo)
    if ((lineA.length && lineB.length === 0) || (lineB.length && lineA.length === 0)) return null;
  }
  // 공유 토큰이 하나뿐이면 그 토큰이 영어 이름의 첫 토큰(브랜드 헤드)이어야 합니다.
  const headShared = A.has(b.bFirst);
  if (shared.length === 1) {
    if (!headShared) return null;
    const extraA = [...A].filter((t) => !B.has(t));
    const extraB = [...B].filter((t) => !A.has(t));
    const bNumericOnly = extraB.every(isPureNumber);
    if (!subset && !bNumericOnly) return null;
    // 영어 쪽이 브랜드명 하나만 있는데 한국 쪽이 모델 번호를 가진 개별 상품이면
    // (예: 삼성 갤럭시 A37 ↔ Samsung) 같은 상품으로 보지 않습니다.
    if (extraB.length === 0 && aDigits.length && extraA.some((t) => !isPureNumber(t))) return null;
  }
  if (normName(a.name) === normName(b.name)) return 100;
  if (sizeA === sizeB && shared.length === sizeA) return 92;
  return shared.length * 10 + (subset ? 6 : 0) + (headShared ? 1 : 0);
}

/**
 * 한국어 TOP 20 ↔ 글로벌(영어) TOP 20 브랜드 대조(일대일).
 * @returns {{pairs: Array, koToEn: Map<number, object>, enToKo: Map<number, object>}}
 */
export function matchBrands(koRows, enRows) {
  const prep = (r) => {
    const tokens = nameTokens(r.name);
    return { row: r, name: r.name, tokens: new Set(tokens), bFirst: tokens[0] || '' };
  };
  const koItems = (koRows || []).map(prep);
  const enItems = (enRows || []).map(prep);

  const candidates = [];
  for (const a of koItems) {
    for (const b of enItems) {
      if (normName(a.name) === normName(b.name)) {
        candidates.push({ a, b, score: 100 });
        continue;
      }
      const s = scorePair(a, b);
      if (s === null) continue;
      candidates.push({ a, b, score: s });
    }
  }
  candidates.sort(
    (x, y) =>
      y.score - x.score ||
      (x.a.row.rank ?? 99) - (y.a.row.rank ?? 99) ||
      (x.b.row.rank ?? 99) - (y.b.row.rank ?? 99),
  );
  const usedKo = new Set();
  const usedEn = new Set();
  const pairs = [];
  for (const c of candidates) {
    const k = c.a.row.rank;
    const e = c.b.row.rank;
    if (usedKo.has(k) || usedEn.has(e)) continue;
    usedKo.add(k);
    usedEn.add(e);
    pairs.push({
      score: c.score,
      ko: c.a.row,
      en: c.b.row,
      shared: [...c.a.tokens].filter((t) => c.b.tokens.has(t) && !t.startsWith('#')),
    });
  }
  pairs.sort((a, b) => (a.ko.rank ?? 99) - (b.ko.rank ?? 99));
  return {
    pairs,
    koToEn: new Map(pairs.map((p) => [p.ko.rank, p])),
    enToKo: new Map(pairs.map((p) => [p.en.rank, p])),
  };
}

function rowMentionRate(matrix, rowId) {
  const row = (matrix?.rows || []).find((r) => r.id === rowId);
  const total = row?.total;
  if (!total || !total.trials) return null;
  return { rate: total.mentions / total.trials, mentions: total.mentions, trials: total.trials };
}

/**
 * 카테고리 하나의 한국 vs 글로벌 비교 데이터.
 * koSnap: 한국어 스냅샷 (documents.rankings / matrix 포함)
 * globalDoc: 영어 스냅샷 (documents.rankings / matrix 포함)
 */
export function buildGlobalGap(koSnap, globalDoc) {
  if (!koSnap || !globalDoc) return null;
  const koRankings = koSnap.documents?.rankings || {};
  const enRankings = globalDoc.documents?.rankings || {};
  const koRows = [...(koRankings.rankings || [])].sort((a, b) => a.rank - b.rank);
  const enRows = [...(enRankings.rankings || [])].sort((a, b) => a.rank - b.rank);
  if (!koRows.length || !enRows.length) return null;

  const koMatrix = koSnap.documents?.matrix || {};
  const enMatrix = globalDoc.documents?.matrix || {};
  const koSurfaces = koMatrix.surfaces || [];
  const enSurfaces = enMatrix.surfaces || [];
  const koById = new Map(koSurfaces.map((s) => [s.model_id, s]));
  const enById = new Map(enSurfaces.map((s) => [s.model_id, s]));

  const { pairs, koToEn, enToKo } = matchBrands(koRows, enRows);

  // AI 모델 구성: model_id 기준 공통 / 한국만 / 글로벌만
  const commonModels = koSurfaces
    .filter((s) => enById.has(s.model_id))
    .map((s) => ({
      model_id: s.model_id,
      koName: s.name || s.model_id,
      enName: enById.get(s.model_id).name || s.model_id,
    }));
  const koOnlyModels = koSurfaces
    .filter((s) => !enById.has(s.model_id))
    .map((s) => ({ model_id: s.model_id, name: s.name || s.model_id }));
  const enOnlyModels = enSurfaces
    .filter((s) => !koById.has(s.model_id))
    .map((s) => ({ model_id: s.model_id, name: s.name || s.model_id }));

  const top5Ko = koRows.slice(0, 5).map((r) => ({
    ...r,
    match: koToEn.get(r.rank) || null,
    mention: rowMentionRate(koMatrix, r.id),
  }));
  const top5En = enRows.slice(0, 5).map((r) => ({
    ...r,
    match: enToKo.get(r.rank) || null,
    mention: rowMentionRate(enMatrix, r.id),
  }));

  const koLeader = koRows[0];
  const enLeader = enRows[0];
  const koLeaderMatch = koToEn.get(koLeader.rank) || null;
  const enLeaderMatch = enToKo.get(enLeader.rank) || null;

  // 한국어 인덱스에 오른 한국 브랜드가 글로벌(영어) TOP 20에 들어갔는지
  const koreanBrands = koRows
    .filter((r) => nameTokens(r.name).some((t) => KOREAN_BRAND_TOKENS.has(t)))
    .map((r) => ({ ko: r, match: koToEn.get(r.rank) || null }));

  const matchedRows = pairs.map((p) => ({
    ko: p.ko,
    en: p.en,
    shared: p.shared,
    koMention: rowMentionRate(koMatrix, p.ko.id),
    enMention: rowMentionRate(enMatrix, p.en.id),
  }));

  return {
    key: koSnap.key,
    koWeek: koSnap.week_start || koRankings.week_start || null,
    koMethodology: koSnap.methodology_version || koRankings.methodology_version || null,
    enWeek: globalDoc.week_start || enRankings.week_start || null,
    enMethodology: globalDoc.methodology_version || enRankings.methodology_version || null,
    weekDiffers: Boolean(koSnap.week_start && globalDoc.week_start && koSnap.week_start !== globalDoc.week_start),
    top5Ko,
    top5En,
    matchedRows,
    matchedCount: pairs.length,
    koLeader: { row: koLeader, match: koLeaderMatch },
    enLeader: { row: enLeader, match: enLeaderMatch },
    koreanBrands,
    koreanBrandsInGlobal: koreanBrands.filter((k) => k.match),
    koreanBrandsMissing: koreanBrands.filter((k) => !k.match),
    surfaces: {
      koCount: koSurfaces.length,
      enCount: enSurfaces.length,
      commonModels,
      koOnlyModels,
      enOnlyModels,
    },
    source: globalDoc.source || null,
  };
}
