# GeoScope — AI 6곳이 인용하는 출처에서 다음 1위를 먼저 잡습니다

**대표·브랜드 담당자가 매주 월요일 오전, GenRank.com이 발표한 새 주간 순위를 열어 “AI 6곳이 아직 누구 편도 들지 않은 빈틈은 어디이고, 오늘 가장 적은 비용으로 1위를 노릴 수 있는 실제 출처는 어디인지”를 3초 안에 확인하고 바로 움직이기 위해 여는 웹앱**입니다. 이번 주 수치가 어디서 나왔는지 AI 6곳의 질문별 원문 답변으로 직접 확인하는 `원문 백데이터` 탭과, 프록시만 연결하면 622개 한국어 카테고리 전부를 실시간 GenRank.com API v2로 여는 `실시간 API` 모드를 함께 제공합니다. (GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작 · 참가번호 0049)

> 이 저장소는 공모전 제출 전까지 **비공개(private)** 로만 관리하며, 제출 시점에만 사용자 승인 후 공개로 전환합니다.

---

## 1. 프레이밍 — 빈틈과 선점 기회를 봅니다

검색광고·SEO 경쟁이 치열할수록 소비자의 첫 질문은 이미 6개 AI(ChatGPT·네이버 AI 브리핑·Claude·Gemini·구글 AI 개요·네이버 AI탭)로 옮겨갔습니다. GeoScope는 GenRank.com의 주간 데이터를 그대로 읽되, “누가 우리를 무시하는가”가 아니라 **아직 아무도 굳히지 못한 질문·답을 떠받치는 핵심 소수 출처·주간 1위와 원문 답변이 어긋난 지점**이라는 기회의 관점으로 요약합니다.

- 홈 히어로: *“검색광고·SEO 경쟁이 치열할수록, 소비자의 첫 질문은 이미 6개 AI로 옮겨갔습니다.”* / *“GenRank.com의 6개 AI 데이터를 엮어 보면, AI가 아직 누구 편도 들지 않은 빈틈과 오늘 가장 적은 비용으로 1위를 노릴 수 있는 실제 출처가 보입니다.”*
- 이번 주 기회 3건 라벨: **의견 갈림 (기회)** · **핵심 출처** · **답변 이변**
- 지표 표현: `출처 쏠림` 수치의 구간은 **핵심 소수 출처 집중**(2,500 이상) · **한쪽 집중**(1,500~2,500) · **여러 곳 분산**(1,500 미만)으로 부르고, 원문 백데이터 판결은 **합의됨 · 모델별 분열 · 핵심 출처 집중**으로 표시합니다.
- 모든 화면은 단정한 존댓말을 쓰고, 과격한 표현은 “인용합니다”, “핵심 소수 출처 집중”, “먼저 공략할 출처”처럼 날카롭되 품격 있는 표현으로 다듬었습니다.

## 2. 지금 사람들은 어떻게 하고, 이 서비스로 무엇이 나아지나

| 지금 사람이 하는 방식 | GeoScope가 줄이거나 나아지게 하는 것 |
| --- | --- |
| ChatGPT·Claude·Gemini·네이버 AI·구글 AI에 같은 질문을 하나씩 던져 브랜드 언급을 손으로 세어 본다 | GenRank.com이 6개 AI 서피스에서 수집한 **주간 언급·순위·출처 카운트**를 카테고리 단위로 한 화면에 모아 보여줍니다 |
| “AI가 우리 업계를 어디 보고 추천하지?”를 감으로 추정한다 | **출처 쏠림 지수·도메인 점유율·출처 유형 비중**으로 어느 도메인·유형이 답변을 이끄는지 숫자로 보여줍니다 |
| 경쟁사별 AI 추천 편차를 비교하려면 표를 여러 개 만든다 | **6개 AI 언급률 히트맵(최대−최소 격차)** 이 상위 20개 브랜드를 한 표에서 비교합니다 |
| GEO 마케팅 채널을 “블로그? 언론? 커뮤니티?” 중 찍어서 정한다 | **규칙 기반 GEO 처방 카드**(출처 유형 1순위, 교차 AI 커버리지 도메인, AI별 1순위 채널 차이, 쏠림 구간 전략, 실제 인용 URL, 동시 언급 경쟁사)가 근거 수치와 함께 무엇을 어디에 올릴지 제시합니다 |
| 주간 순위 급등락을 매주 스프레드시트로 옮긴다 | **주간 급등락·신규 진입·최근 10주 순위 추이**(방법론 대버전 전환 구간에서 선 분리)를 자동으로 보여줍니다 |

## 3. 핵심 흐름: 3초 요약 → 오늘 할 일 (4탭) + 원문 백데이터 (5번째 탭)

0. **이번 주 AI 답변에서 드러난 기회 3건 (홈 히어로 바로 아래)** — 실제 질문 60개의 원문 답변에서 자동으로 고른 **의견 갈림 (기회)**(AI 6곳의 1순위 브랜드가 가장 갈린 질문) · **핵심 출처**(한 도메인이 가장 많은 AI에 인용된 질문) · **답변 이변**(카테고리 주간 1위 브랜드가 그 질문 답변에서 0곳~소수에게만 언급된 질문) 카드를 누르면 해당 질문의 원문 백데이터 탭이 바로 열립니다.
1. **카테고리·브랜드 선택** — GenRank.com 한국어 인덱스 **622개 카테고리** 전체를 검색·둘러보기 할 수 있고, **1,955개 브랜드**를 검색해 해당 카테고리의 `내 브랜드 찾기` 탭으로 바로 들어갑니다(`#/c/{key}?tab=brand&brand={slug}`, `#/cat/{key}` 별칭도 지원). 이 중 인기·핵심 **42개 카테고리**는 주간 정밀 진단 스냅샷(5개 API 문서)을 내장해 API 키 없이 즉시 엽니다. **실시간 API를 연결하면 42개 밖의 580개 카테고리까지 전부 대시보드·원문 답변으로 열립니다.**
2. **탭 1 — `요약 · 처방` (기본, 결론 먼저)**
   - 신호등 2개: **AI끼리 의견 일치**(0~100) · **출처 쏠림(소수 출처 집중 여부)**(0~10,000)
   - **결론** 한 줄 + **오늘 할 일** 한 줄
   - **지금 먼저 공략할 출처 TOP 3** 카드: 각 카드에 “지금 당장 비교 콘텐츠를 올리세요 — AI 6곳 중 N곳이 이 출처를 인용합니다” 행동 1줄 + 대표 인용 페이지 링크
   - 핵심 차트 2개: AI 6곳별 출처 유형 비중(누적 가로 막대) · 1~5위 브랜드 AI별 언급률(닷플롯)
   - **AI 6곳 원문 답변으로 직접 확인하기**: 이 카테고리의 실제 질문 4개를 판결 배지와 응답·인용 수와 함께 나열하고, 누르면 `원문 백데이터` 탭의 해당 질문이 바로 열립니다.
   - 나머지 **전체 출처 데이터 펼치기 (20개)**: 도메인 20곳 표 + AI가 인용한 글 전체 목록 (접이식)
3. **탭 2 — `AI별 편차`** — 브랜드×AI 6곳 히트맵(기본 상위 10개, “20위까지 더 보기” 토글), AI가 가장 다르게 보는 브랜드 / 가장 비슷하게 보는 브랜드 1개씩 하이라이트
4. **탭 3 — `경쟁 · 주간 추이`** — 이번 주 급등/하락 TOP 3 배지 · 같이 호명되는 브랜드 SVG 그래프(노드 클릭 선택) · 최근 10주 상위 10위 꺾은선 차트 · 주간 순위 표/자주 묶이는 브랜드 쌍은 접이식
5. **탭 4 — `내 브랜드 찾기`** — 브랜드 검색/선택 후 1장 요약: 현재 AI 노출 상태 · 가장 약한 AI(최강 AI) · 지금 먼저 공략할 출처 TOP 3(경쟁사 언급 답변에 인용된 도메인) · AI 6곳별 언급률과 경쟁사 대비 차이 · 행동 1줄
   - **v5 — 내 브랜드 AI 성적표 이미지**: 브랜드명 · 카테고리 · 종합 순위와 AI 6곳 노출 수 · 가장 강한/약한 AI · 1위(또는 1순위 경쟁사) 대비 격차 · 측정 주 · `출처: GenRank.com` · GeoScope 워터마크를 담은 **1200×630 PNG 카드**를 HTML5 `<canvas>`로 바로 그려 미리보기하고 `성적표 이미지 저장 (PNG)`로 내려받습니다. `요약 링크·텍스트 복사`는 같은 수치와 `#/c/{key}?tab=brand&brand={slug}` 링크를 클립보드에 복사합니다(외부 라이브러리 없음 · 오프라인 동작).
   - **v5 — 실전 액션팩(브랜드 공략)**: `실전 액션팩 생성` 버튼을 누르면 내 브랜드 vs 경쟁사 비교표 · 제목 후보 3개 · 체크리스트 · 경쟁사 인용 출처를 담은 콘텐츠 초안과 원페이지 리포트를 만듭니다.
6. **v5 — 실전 액션팩 (`요약 · 처방` 탭·`내 브랜드 찾기` 탭 공통)** — `실전 액션팩 생성`을 누르면 GenRank.com 실제 수치(인용 도메인 TOP 3 · 실제 인용 URL 제목 패턴 · 경쟁사 비교 구도 · 가장 약한 AI)만으로 **① 공략 매체용 비교 콘텐츠 초안(Markdown 복사 / `.md` 다운로드)**과 **② 임원·팀장 보고용 원페이지 리포트(`인쇄 / PDF 저장`, `@media print` 전용 레이아웃 · A4 1장)**를 화면에서 바로 만듭니다. 초안에는 “GenRank.com 실제 인용 데이터를 바탕으로 GeoScope가 구성한 참고 초안”이라는 면책 문구를 화면·Markdown·리포트 모두에 표시합니다.
7. **v5 — `한국 vs 글로벌 AI 갭` (`요약 · 처방` 탭 섹션)** — GenRank.com API v2 `language=en`(북미·글로벌 인덱스)으로 같은 카테고리 key의 영어 랭킹·매트릭스를 함께 저장한 14개 카테고리에서 **한국 AI 6곳이 뽑은 TOP 5 ↔ 글로벌(영어) AI 6곳이 뽑은 TOP 5**를 나란히 비교합니다. 한국 1위의 글로벌 순위, 글로벌 1위의 한국 순위(“글로벌에선 1위인데 한국 AI에선 N위”), 한국 브랜드의 글로벌 TOP 20 진입 여부, 양쪽에 함께 오른 브랜드와 언급률, AI 모델 구성 차이(공통 4 · 글로벌만 2 · 한국만 2)를 보여주고, 두 지수의 측정 주·방법론 버전이 다르면 안내 문구를 표시합니다. 실시간 API 모드에서는 `language=ko`와 `language=en`을 같은 프록시로 동시에 조회해 어느 카테고리든 이 섹션이 열립니다.
8. **탭 5 — `원문 백데이터`** — 42개 정밀 진단 카테고리 중 15개 카테고리 · 질문 60개에 대해 GenRank.com API v2 `/questions/{slug}/results`의 **AI 6곳 원문 답변을 대질**합니다. 실시간 API 모드에서는 15개 카테고리 제한 없이 어느 카테고리든 `/categories/{key}/questions` → `/questions/results`(벌크) → 누락분 `/questions/{slug}/results`로 질문 4개를 골라 구성합니다. 질문 탭을 누르면 ① 판결 스탬프(**합의됨 / 모델별 분열 / 핵심 출처 집중**)와 근거 2줄, ② AI 6곳이 각각 무엇을 1순위로 꼽았는지 대질 요약, ③ AI별 **원문 답변 발췌 + 전문 보기**, **언급한 브랜드 칩**, **인용한 실제 출처 링크**(전부), ④ 이 질문의 답을 떠받친 출처 도메인 순위(인용 AI 수·건수·점유율·대표 URL), ⑤ 함께 언급된 브랜드가 표시됩니다. 원문 텍스트는 저장 시 변형하지 않았고 화면에서는 마크다운 기호만 정리합니다. 정적 모드에서 원문 백데이터가 없는 27개 카테고리에서는 수집된 15개 카테고리 링크를 안내합니다.

모든 화면 헤더·히어로·푸터와 각 분석 카드에 **측정 주(`week_start`)** 와 **`출처: GenRank.com`** 링크를 표시하고, 긴 산출 기준·면책 문구는 페이지 맨 아래 `산출 기준 · 데이터 안내` 접이식 하나로 모았습니다.

## 4. 아키텍처 — 실시간 API 프록시 + 주간 스냅샷 폴백 이중 구조

GenRank.com 주간 순위는 일주일에 한 번 바뀌므로, **기본은 주간 스냅샷**(누구나 API 키 없이 0ms), **연결하면 실시간 API**(622개 전 카테고리)로 동작합니다.

```
[실시간 모드]  브라우저 ──GET /api/genrank?path=...──▶  worker/index.js (Cloudflare)  또는  api/genrank.js (Vercel)
                         (또는 방문자 본인 API 키)              │  GET 화이트리스트 + GENRANK_API_KEY
                                                                ▼
                                                    https://www.genrank.com/api/v2/*   (Cache-Control: public, s-maxage=3600)

[스냅샷 모드]  GenRank.com API v2 ──(주 1회 GitHub Actions / 로컬)──▶ public/data/*.json ──Vite build──▶ dist/ ──▶ GitHub Pages
```

### 4.1 실시간 API 모드 (v4)

- **서버리스 프록시 진입점 2종** — 둘 다 같은 `shared/genrank-proxy.js` 코어를 사용합니다.
  - `worker/index.js` (+ `worker/wrangler.toml`) — Cloudflare Workers 무료 플랜. `?path=...` 또는 `/api/genrank/...` 경로를 받습니다. Workers Cache API(`caches.default`)로 한 시간 캐시하며 `ctx.waitUntil`로 비동기 저장합니다.
  - `api/genrank.js` — Vercel Edge Function(`runtime: 'edge'`). `/api/genrank?path=...`로 받고, `Cache-Control: public, s-maxage=3600` 응답 헤더로 Vercel 엣지 캐시가 반복 요청을 처리합니다.
- **프록시 안전장치 (`shared/genrank-proxy.js`)**
  - **GET 전용**(OPTIONS 프리플라이트 204, 그 외 405 `METHOD_NOT_ALLOWED`).
  - **경로 화이트리스트**: `/categories`, `/categories/{key}`, `/categories/{key}/rankings|matrix|citations|history|graph|questions`, `/questions/results`, `/questions/{slug}/results`, `/models`, `/sources`만 허용. `..`, `//`, 제어문자, 비허용 경로는 400 `PATH_NOT_ALLOWED`.
  - **쿼리 화이트리스트**: `language`(ko/en), `scope`(national/regional), `limit`, `offset`, `q`, `week`, `weeks`, `top`, `nodes`, `min_answers`, `domains`, `urls`, `slugs`(≤50개), `updated_since`만 통과. 그 외·중복·형식 오류는 400.
  - **키 보관**: 서버 환경변수 `GENRANK_API_KEY`만 사용합니다(`Authorization: Bearer`는 프록시가 서버에서 붙임). 키는 응답·로그·캐시에 남지 않습니다. 환경변수가 없으면 500 `SERVER_NOT_CONFIGURED`.
  - **방문자 본인 키(선택)**: 요청 헤더 `X-GenRank-Api-Key`(`grk_...`)가 있으면 서버 키보다 우선 사용합니다. 브라우저에서 GenRank.com API로 직접 호출하면 CORS가 막히므로, 본인 키도 같은 프록시를 거쳐 전달만 합니다.
  - **에러**: 업스트림 상태·본문을 그대로 전달하며 429의 `Retry-After`, `X-RateLimit-*`, `X-Quota-*` 헤더를 노출합니다. 업스트림 연결 실패는 502 `UPSTREAM_UNREACHABLE`, 성공 응답만 `Cache-Control: public, s-maxage=3600`(실패는 `no-store`).
  - **CORS**: 기본 `Access-Control-Allow-Origin: *`(배포 시 `ALLOWED_ORIGIN`으로 제한 가능), `X-GenRank-Api-Key` 헤더 허용.
  - **헬스 체크**: `GET {프록시}?health=1` → `{ ok: true, service: "geoscope-genrank-proxy", configured, auth_source, cache, time }`.
- **클라이언트 (`src/lib/data.js`, `src/lib/live.js`, `src/lib/genrankLive.js`)**
  - 연결 경로 3가지: ① 빌드 시 `VITE_API_PROXY_URL` 설정, ② 서버리스 호스트에서 `/api/genrank?health=1` 자동 확인(정적 GitHub Pages·localhost에서는 404를 만들지 않도록 자동 확인을 건너뜀), ③ 화면 우측 상단 **`스냅샷 모드` / `실시간 API` 칩 → 설정 드로어 `실시간 API 연결`**에서 프록시 URL(및 선택적으로 본인 API 키) 입력.
  - 설정 드로어에서 연결을 확인하면 즉시 라이브 모드로 전환됩니다. 방문자 API 키는 **브라우저 메모리에만** 두고, “이 브라우저에 저장”을 체크한 경우에만 `localStorage`에 보관합니다(코드·번들·저장소에는 절대 포함하지 않음).
  - 라이브 카테고리 페이지는 `/categories/{key}/rankings` → `/matrix`·`/citations`·`/history`·`/graph`를 실시간 호출해 기존 스냅샷과 동일한 형태로 조립하고, 원문 백데이터는 `/categories/{key}/questions` → `/questions/results`(벌크) → 누락분 `/questions/{slug}/results`로 구성한 뒤 `scripts/sync_questions.py`와 동일한 규칙으로 `stats`·`verdict`를 브라우저에서 계산합니다.
  - 홈 인덱스(`/categories?language=ko&limit=1000`), `/models`, `/sources`도 라이브로 갱신하며, 실패하면 조용히 내장 스냅샷으로 폴백합니다.
  - **정적 호스팅(GitHub Pages 단독) 폴백**: 프록시가 없으면 자동 확인조차 하지 않고 기존 42개/15개 스냅샷을 0ms에 읽습니다. 오류도, 추가 요청도 없습니다.
  - 이전에 확인한 연결은 새로고침 때 낙관적으로 복원한 뒤 헬스 체크로 재확인하고, 실패하면 스냅샷으로 되돌립니다. “스냅샷으로 되돌리기”를 누르면 이 브라우저에서는 자동 연결을 멈춥니다.
- **프록시 배포 예시**
  ```bash
  # Cloudflare Workers (무료)
  npx wrangler deploy -c worker/wrangler.toml
  npx wrangler secret put GENRANK_API_KEY -c worker/wrangler.toml
  # (선택) CORS를 내 사이트로 제한
  npx wrangler secret put ALLOWED_ORIGIN -c worker/wrangler.toml

  # Vercel: 이 저장소를 Import 후 프로젝트 환경변수에 GENRANK_API_KEY 설정 → /api/genrank 자동 생성
  # 빌드 시 프록시 주소를 고정하려면:
  VITE_API_PROXY_URL="https://geoscope-genrank-proxy.<account>.workers.dev" npm run build
  ```

### 4.2 주간 스냅샷 동기화 (기존 v2/v3)

- **API 키 보안**: `GENRANK_API_KEY`는 `scripts/sync_genrank.py`·`scripts/sync_questions.py`가 `os.environ["GENRANK_API_KEY"]`로만 읽습니다. 코드·저장소·데이터 파일 어디에도 키를 넣지 않았습니다(`scripts/validate_site.mjs`가 `src/`, `public/`, `scripts/`, `shared/`, `worker/`, `api/`, `README.md` 전체에서 키 형태 문자열·키 값을 스캔).
- **동기화 스크립트**: `scripts/sync_genrank.py`
  - 호출: `/categories`(622개 전체), `/models`, `/sources?(scope=national)`, 그리고 42개 카테고리 × `/rankings`·`/matrix`·`/citations`·`/history`·`/graph` (문서당 파라미터: limit 20 등 고정)
  - 응답 헤더(`X-RateLimit-*`, `X-Quota-*`, `Retry-After`)를 읽어 분당 한도(30건) 창이 차면 대기하고 429/5xx를 재시도합니다. 최초 전체 동기화는 215회 호출로 약 8분, 이후 주간 갱신은 42×5+3 = 213회 호출로 하루 한도(1,000) 안에서 끝납니다.
  - 이미 받은 같은 주 스냅샷은 건너뛰고(재개 가능), `--force`로 재수집합니다.
- **원문 질문 동기화 스크립트**: `scripts/sync_questions.py`
  - 호출: 15개 카테고리 × `/categories/{key}/questions?language=ko&limit=50` (15회) + 상위 활성 질문 4개씩 모아 `/questions/results?slugs=...` 벌크 조회 (20개씩 3회) = **18회 호출**. `--rebuild-index`는 API 호출 없이 `stats`·`verdict`와 `questions_index.json`만 재계산합니다.
  - 이미 같은 측정 주 스냅샷이 있으면 건너뛰고(재개 가능), `--force`로 재수집합니다.
- **글로벌(영어) 비교 동기화 스크립트 (v5)**: `scripts/sync_global.py`
  - 호출: 한국어·영어 인덱스에 같은 key로 존재하는 핵심 카테고리 **14개 × (`/rankings?language=en&limit=20` + `/matrix?language=en&limit=20`) = 28회 호출**만 사용합니다(20~30회 예산 이내). 결과는 `public/data/global/{key}.json`과 `public/data/global_index.json`에 저장합니다.
  - 영어 인덱스 응답의 `meta.language=en`·6개 AI 서피스·20개 랭킹을 확인하고 다르면 실패시킵니다. `--only key1,key2`로 일부만 수집할 수 있고, 키는 환경변수로만 읽습니다.
- **자동 갱신·배포**: `.github/workflows/sync.yml`
  - 매주 월요일 09:30 KST(00:30 UTC) + 화요일 같은 시각 재시도, `workflow_dispatch` 수동 실행
  - `secrets.GENRANK_API_KEY`로 동기화(`sync_genrank.py` → `sync_questions.py`) → `validate_data.py` → `npm ci && npm run build` → `validate_site.mjs` → `public/data` 커밋(`[skip ci]`) → GitHub Pages 배포(`actions/deploy-pages`)
  - GitHub Pages 배포는 공개 저장소(또는 Pages가 허용된 플랜)에서 동작하며, 제출 시 공개 전환 후 첫 실행(또는 수동 실행)으로 배포됩니다.

### 4.3 스냅샷 파일 구조 (`public/data/`)

| 파일 | 내용 |
| --- | --- |
| `meta.json` | 최신 측정 주, 방법론 버전, 동기화 시각, 42개 정밀 진단 카테고리 목록(그룹·이름·브랜드/질문 수·GenRank URL), 6개 AI 패널 |
| `index.json` | `/categories?language=ko&limit=1000` 응답 원문 — 622개 카테고리 트리, 브랜드·질문 수, 상위 3개 리더 |
| `models.json` | `/models?language=ko&scope=national` 응답 원문 — 6개 AI 서피스의 가중치·수집 방식 |
| `sources.json` | `/sources?language=ko&scope=national&limit=30` 응답 원문 — 전체 인덱스 출처 유형 비중 비교 기준 |
| `brands.json` | 검색용 브랜드 인덱스 1,955개(622개 카테고리 리더 + 42개 카테고리 상위 20위) |
| `categories/{key}.json` | 카테고리별 스냅샷 42개. `documents.{rankings,matrix,citations,history,graph}`는 **GenRank.com API v2 응답 원문 그대로**(변형 없음) + 출처 URL·동기화 시각 |
| `questions_index.json` | 원문 백데이터 인덱스 — 15개 카테고리 × 질문 4개(판결·1순위 집계·인용 도메인·언급 브랜드)와 홈 하이라이트 3건(의견 갈림 (기회) · 핵심 출처 · 답변 이변) |
| `questions/{key}.json` | 카테고리별 원문 답변 스냅샷 15개. `responses[].{response_text,entities,citations}`는 `/questions/results` 응답 원문(용량이 큰 `cells_4w`만 제외)이고, `verdict`·`stats`는 GeoScope가 원문으로 계산한 값 |
| `global_index.json` | v5 글로벌(영어) 비교 인덱스 — 수집한 14개 카테고리의 한국어/영어 이름, 영어 측정 주·방법론, 글로벌 TOP 5 요약, 파일 경로 |
| `global/{key}.json` | v5 카테고리별 영어(`language=en`) 스냅샷 14개. `documents.{rankings,matrix}`는 GenRank.com API v2 `language=en` 응답 원문 그대로 + 출처 URL·동기화 시각 |

### 4.4 지표 정의(원시 수치와 GeoScope 계산 구분)

- **원시 수치 (GenRank.com 응답 그대로)**: 순위(`rank`), 점수(`score`), 이전 주 순위(`previous_rank`), 답변 수(`trials`), 언급 수(`mentions`), 도메인별 응답·질문·인용 AI 수(`responses`, `questions`, `models`), 출처 유형별 응답(`types[].by_model[].responses`), 인용 URL(`urls[].responses`), 동시 언급(`edges[].answers`), 주간 이력(`points[].rank`).
- **GeoScope 화면 계산 (브라우저에서 원시 카운트로 계산, 화면 아래 `산출 기준 · 데이터 안내`에 명시)**:
  - AI끼리 의견 일치 = `100 − (상위 10개 브랜드의 AI 6곳 언급률 최대−최소 격차(%p) 평균)` (0~100)
  - 브랜드 편차(AI 격차) = 해당 브랜드의 AI 6곳 언급률 최대−최소(%p)
  - 출처 쏠림 = `Σ(상위 20개 도메인 응답 점유율)² × 10,000` — `/citations`가 도메인을 최대 20개까지 반환하므로 분모는 상위 20개 도메인 응답 합
  - 상위 k곳 점유율 = 상위 k곳 응답 ÷ 상위 20곳 응답 합
  - AI 6곳 중 몇 곳이 인용 = 도메인을 인용한 AI 수(`models` 필드 및 `by_model`)
  - 판결: 합의됨(6곳 중 4곳 이상 같은 1순위 브랜드, 1순위 브랜드 2종 이하) / 핵심 출처 집중(한 도메인을 4곳 이상 인용, 또는 3곳 이상·점유율 40% 이상) / 나머지 모델별 분열
  - 결론·오늘 할 일·브랜드 비교 문구 = 위 수치·유형 비중·AI별 1순위 도메인·동시 언급·주간 상승폭을 규칙으로 조합(GenRank.com 공식 의견 아님을 화면에 표기)
- **순위 정합성**: `/matrix` 행의 `rank`가 같은 주 `/rankings`와 1~2계단 다르게 오는 API 사례(동점 처리, 예: `products-food-beer` 16~18위)가 있어, 화면의 순위 표시·정렬은 그 주 `/rankings` 순위를 기준으로 하고 `scripts/validate_data.py`가 차이를 경고로 기록합니다.
- **v5 파생 계산**: 실전 액션팩의 제목 패턴 통계(평균 제목 길이·숫자/괄호/비교 표현 개수)·제목 후보·체크리스트 문구, 성적표 카드의 격차(%p), 한국 vs 글로벌 브랜드 대조는 모두 위 GenRank.com 원문 수치로 GeoScope가 계산한 참고 값입니다. 글로벌(영어) 인덱스는 한국어 인덱스와 측정 주·방법론 버전이 다를 수 있어(예: 한국어 2026-12-20·v7.2 / 영어 2026-11-29·v5.1) 화면에 두 측정 주를 각각 표시합니다. 브랜드 대조는 한영 별칭표와 이름 토큰 규칙(모델 번호·제품 라인 불일치 제외)으로 맞춘 GeoScope 자체 계산이며 GenRank.com의 공식 동일 브랜드 판정이 아닙니다 — 같은 브랜드의 다른 상품이 한 쌍으로 짝지어질 수 있습니다.

## 5. 로컬 실행·검증·배포

요구 사항: Python 3.10+, Node.js 20+ (npm)

```bash
# 1) 저장소 클론 후 프로젝트 폴더로 이동
cd genrank-contest

# 2) (선택) 최신 GenRank.com 데이터로 스냅샷 갱신 — 키는 환경변수로만 전달(파일에 저장 금지)
read -rs GENRANK_API_KEY && export GENRANK_API_KEY   # 키를 화면·히스토리에 남기지 않고 입력
# (Windows PowerShell: $env:GENRANK_API_KEY=Read-Host "GenRank API key")
python3 scripts/sync_genrank.py             # 재개 가능, --force 로 전 강제 재수집
python3 scripts/sync_questions.py           # 15개 카테고리 원문 답변(질문 60개) 수집 (18회 호출)
python3 scripts/sync_global.py              # (선택) 14개 카테고리 영어(글로벌) 랭킹·매트릭스 수집 (28회 호출)
python3 scripts/validate_data.py            # 오프라인 정합성 검증

# 3) 의존성 설치 & 개발 서버
npm ci
npm run dev                                 # http://localhost:5173

# 4) 프로덕션 빌드 & 검증 & 프리뷰
npm run build                               # dist/ 생성 (public/data → dist/data 포함)
node scripts/validate_site.mjs              # 빌드·스냅샷·프록시 모듈·시크릿·카피 위생 검사
node scripts/test_proxy.mjs                 # 프록시 화이트리스트·헤더·캐시·에러·Worker/Vercel 어댑터 모의 검증
npm run preview                             # http://localhost:4173

# 5) E2E (dist/를 /genrank-contest/ 하위 경로로 서빙한 상태에서)
node scripts/e2e_v2.mjs                     # 대시보드 회귀 + v4 카피·실시간 연결 UI
node scripts/e2e_v3.mjs                     # 원문 백데이터 + 홈 기회 3건 + 실시간 API 모드(로컬 모의 프록시)
node scripts/e2e_v5.mjs                     # v5 액션팩(복사·.md·인쇄 A4 1장) · 글로벌 갭 · 성적표 PNG · 실시간 language=en
```

> 스냅샷이 이미 저장소에 들어 있으므로 **API 키 없이도** `npm ci && npm run build`만으로 모든 기능이 동작합니다.
> 빌드는 `base: './'` 상대경로라 `https://<user>.github.io/<repo>/` 같은 하위 경로에서도 그대로 열립니다(해시 라우팅 `#/c/{key}?tab=...&brand=...`).
> 실시간 모드를 직접 확인하려면 ⓐ `api/genrank.js`가 함께 배포된 Vercel 주소에서 `GENRANK_API_KEY`를 설정하거나, ⓑ 화면 우측 상단 `스냅샷 모드` 칩을 눌러 배포한 Worker/Vercel 프록시 URL과 (선택) 본인 API 키를 입력하면 됩니다.

### URL 구조

- `#/` — 홈: 카테고리·브랜드 검색, 이번 주 기회 3건, 42개 카테고리 카드, 622개 전체 카테고리 둘러보기
- `#/c/{key}` (= `#/cat/{key}`) — 카테고리 대시보드. 기본 탭은 `요약 · 처방`(해시에 `tab` 없음)
- `#/c/{key}?tab=matrix` — AI별 편차 · `?tab=trend` — 경쟁 · 주간 추이 · `?tab=brand&brand={slug}` — 내 브랜드 찾기(브랜드 선택)
- `#/c/{key}?tab=backdata&question={slug}` — 원문 백데이터(질문 선택). 홈 기회 카드·요약 탭 질문 목록에서 이 주소로 바로 이동합니다
- 이전 6탭 링크 호환: `?tab=rx`·`?tab=sources` → 요약 · 처방, `?tab=graph` → 경쟁 · 주간 추이, `?tab=evidence`·`?tab=raw` → 원문 백데이터
- 정적 모드에서 정밀 진단 대상이 아닌 580개 카테고리(`#/c/{key}`) — `/categories`의 상위 3개 브랜드 미리보기 + GenRank.com 원문 링크. 실시간 API 모드에서는 전체 대시보드가 열립니다
- 없는 key — 오류 안내 화면 / 없는 브랜드 slug — 내 브랜드 찾기 안내 상태

## 6. 사용한 AI 코딩 도구

- **AI 코딩 도구: Pickle(니) AI 어시스턴트** — GenRank.com API v2 문서 분석·스키마 확인, 동기화 스크립트(`scripts/sync_genrank.py`·`scripts/sync_questions.py`·`scripts/sync_global.py`), 데이터 검증 스크립트, React/Vite 웹앱 설계·구현·스타일링, 실시간 API 프록시(`worker/`·`api/`·`shared/`), v5 실전 액션팩·한국 vs 글로벌 AI 갭·성적표 canvas 카드, README·GitHub Actions 워크플로 작성, 로컬 브라우저 자동 검증(Playwright)까지 전 과정을 AI 에이전트가 수행했습니다.
- 사용자(락, RAKWORKS STUDIO)가 제품 방향(“진단 + 처방” 결합, 기회 중심 프레이밍), 참가 등록, 최종 검토·배포 승인을 담당했습니다.
- 프레임워크/라이브러리(React 18, Vite 5)는 오픈소스이며, 런타임에 별도의 AI 서비스 호출은 없습니다. 실시간 API 모드에서만 GenRank.com API v2를 프록시를 통해 호출합니다.

## 7. 검증 결과 (2026-12-21 v5 실전 액션팩·글로벌 갭·성적표 업그레이드 기준, 로컬)

- `npm run build` — Vite 5 프로덕션 빌드 성공(`dist/index.html` + 상대경로 자산 + `dist/data/` 스냅샷, `dist/data/global/` 포함)
- `node scripts/test_proxy.mjs` — **37/37 통과**. 로컬 모의 업스트림으로 OPTIONS CORS, GET 외 405, 경로·쿼리 화이트리스트(`language=ko|en` 포함), `Authorization: Bearer` 서버 키 주입·`X-GenRank-Api-Key` 우선·형식 오류 400·키 없음 500, `Cache-Control: public, s-maxage=3600`, 업스트림 404/429(`Retry-After`) 전달, `/questions/results`·`/questions/{slug}/results` 허용, Cloudflare Worker 어댑터(캐시 MISS→HIT, `/api/genrank/{path}` 경로, health), Vercel Edge 어댑터(health·차단·모델 응답)를 검증하고 응답·본문에 키가 새지 않음을 확인
- `python3 scripts/validate_data.py` — 스냅샷 구조·정합성 검사 통과(42개 카테고리 × 5문서, 622개 인덱스, 1,955개 브랜드, 질문 60개 × 응답 6곳 × 인용 1,740건 + **v5 글로벌 14개 카테고리**: `language=en`·20랭킹·6 AI 매트릭스·`global_index.json` TOP 5 일치)
- `node scripts/validate_site.mjs` — 상대경로·스냅샷·카운트·질문 스냅샷 15/15·**글로벌 스냅샷 14/14**·시크릿 스캔 125개 파일·프록시 모듈 4종 존재/마커·번들 내 v5 문자열(`실전 액션팩`·`한국 vs 글로벌 AI 갭`·`성적표 이미지 저장 (PNG)` 등)·공격적/구식 카피 미포함 통과
- `node scripts/e2e_v2.mjs` — **129/129 통과**. 기존 v2 회귀 없음(콘솔 에러(실제) 0건·페이지 에러 0건, 예상 404 3건만 발생), 1280×900 · 375×812 가로 넘침 0px
- `node scripts/e2e_v3.mjs` — **172/172 통과**. 원문 백데이터·홈 기회 3건·v4 실시간 모드(모의 프록시·`치과` 비수집 카테고리 대시보드·원문 답변·본인 키 미저장) 회귀 없음, 콘솔·페이지·HTTP 에러 0건
- `node scripts/e2e_v5.mjs` — **85/85 통과** (콘솔·페이지·HTTP 에러 0건):
  - **한국 vs 글로벌 AI 갭**: 비수집 카테고리(뷰티) 안내 + 14개 링크, 수집 카테고리(여행 예약)에서 한국/글로벌 TOP 5·점수·언급률·순위 배지가 각 스냅샷 JSON과 일치, “한국 측정 주 2026-12-20 / 글로벌 측정 주 2026-11-29” 병기와 측정 주 차이 안내, 글로벌 1위 `Google Flights` → 한국 9위 카드, 한국 브랜드 5곳 중 0곳 진입 카드, 공통 브랜드 3쌍 표(스카이스캐너 2↔3, 부킹닷컴 6↔2, Google Flights 9↔1) 값 일치, AI 모델 구성(공통 4·글로벌만 2·한국만 2), 신용카드(공통 0쌍 안내)
  - **실전 액션팩**: 요약 탭(카테고리 공략)·브랜드 탭(2위 신한카드 Deep Oil vs 1위 신한카드 Mr.Life)에서 생성 → 면책 문구·인용 도메인 TOP 3·실제 인용 URL 제목 패턴·제목 후보 3개·6 AI 비교표·체크리스트 5+·금지 문체 없음 확인, Markdown 복사=클립보드 일치, `.md` 다운로드 파일명·내용 일치, 원페이지 리포트 KPI 4·출처 3행·제목 3·체크리스트, 인쇄 버튼 → `window.print()` 1회 · `@media print`에서 헤더·푸터·탭·본문·Markdown 숨김 · **A4 PDF 정확히 1장**
  - **내 브랜드 AI 성적표**: canvas 1200×630 실제 픽셀 렌더링, 요약 텍스트(순위·AI 노출 수·가장 강한/약한 AI·1위(또는 1순위 경쟁사) 대비 격차·측정 주·`출처: GenRank.com`·링크)가 스냅샷 계산과 일치, 복사=클립보드 일치, PNG 다운로드 파일명·PNG 시그니처·**1200×630**·용량 확인, 1위 브랜드는 “1순위 경쟁사 대비” 라벨
  - **모바일 375×812**: 글로벌 갭·액션팩·성적표 패널 가로 넘침 0px, 성적표 미리보기 축소 표시 및 PNG 다운로드·복사 정상 동작
  - **실시간 프록시 모드**: 모의 프록시로 `language=ko` 대시보드와 `language=en` 랭킹·매트릭스를 동시 호출해 정적 비수집 카테고리에서도 갭 섹션 표시, 영어 응답이 아닌 응답은 버리고 안내 문구 표시
- 새 스크린샷: `raw/screenshots/v5-actionpack-desktop.png`, `raw/screenshots/v5-global-desktop.png`, `raw/screenshots/v5-scorecard-desktop.png`, `raw/screenshots/v5-actionpack-mobile.png`, `raw/screenshots/v5-global-mobile.png`, `raw/screenshots/v5-scorecard-mobile.png`, 인쇄 PDF `raw/screenshots/v5-report-print.pdf`, PNG 내보내기 `raw/screenshots/v5-scorecard-export.png`
- 커밋 위생: `.gitignore`가 `raw/`·`node_modules/`·`dist/`·`.env*`를 제외합니다. `.env` 파일 없음, 하드코딩된 키 없음(시크릿 스캔 통과). GitHub 생성·푸시·공개·GenRank.com 제출은 여전히 수행하지 않았습니다(로컬 작업만).

## 8. 한계와 다음 단계

- 실시간 모드는 방문자 요청마다 프록시를 거칩니다. 프록시가 없으면(정적 Pages 단독) 기존처럼 42개 정밀 진단 · 15개 원문 백데이터 스냅샷만 열리고, 나머지 580개는 상위 3개 미리보기입니다.
- 실시간 카테고리 페이지 한 번에 대시보드 5회 + 질문 목록 1회 + 결과 1~4회 호출이 발생합니다. GenRank.com 기본 키 한도(분 10~30·일 100~1,000) 안에서 소규모 심사에는 충분하지만, 대량 트래픽은 `s-maxage=3600` 캐시와 서버 키(프로젝트 키: 분 30·일 1,000·월 10,000)로 흡수해야 합니다.
- `verdict`·`stats` 계산은 정적 동기화 스크립트(`scripts/sync_questions.py`)와 브라우저 실시간 빌더(`src/lib/genrankLive.js`)가 같은 규칙을 각각 구현합니다. 규칙을 바꿀 때는 두 곳을 함께 고쳐야 합니다.
- 원문 백데이터 스냅샷은 15개 핵심 카테고리 × 질문 4개(총 60개)만 수집합니다. 실시간 모드에서는 이 제한이 사라집니다.
- 글로벌(영어) 지수 스냅샷은 14개 카테고리의 랭킹·매트릭스만 수집합니다(인용·추이·그래프는 미수집, 28회 호출 예산). 영어 인덱스의 측정 주·방법론 버전이 한국어 인덱스보다 이전일 수 있어(현재 2026-11-29·v5.1) 화면에 두 측정 주를 각각 표시합니다. 브랜드 대조는 한영 별칭표·이름 토큰 규칙 기반 GeoScope 자체 계산이며 공식 동일 브랜드 판정이 아닙니다.
- 실전 액션팩·성적표 카드의 제목 후보·체크리스트·카드 문구는 GenRank.com 원문 수치로 GeoScope가 규칙으로 구성한 참고 초안입니다. 브라우저 기본 인쇄 엔진에 따라 PDF 글꼴·여백이 조금 달라질 수 있습니다(Chromium 기준 A4 1장 검증).
- 판결(합의됨 / 모델별 분열 / 핵심 출처 집중)은 GeoScope가 원문 응답의 1순위 브랜드와 인용 도메인 집계에 규칙을 적용해 계산한 값입니다. 같은 순위로 여러 브랜드를 꼽은 응답은 모두 1순위로 셉니다.
- `/citations`가 도메인을 20개까지 반환하므로 출처 쏠림 지수·점유율은 “상위 20개 도메인 기준”이며 화면에 그대로 명시합니다.
- `/history`는 상위 10위 밖 순위도 일부 포함하므로 그래프는 상위 10위 구간만 그리고 표에는 실제 값을 표시합니다(10위 밖은 `*`).
- GitHub 저장소 생성·푸시·Pages 배포·GenRank.com 제출은 아직 하지 않았습니다. 저장소 생성 시 **반드시 `--private`** 으로 만들고, 제출 시점에만 사용자 승인 후 공개 전환합니다.

## 9. 데이터 출처 및 고지

- 모든 순위·점수·언급·답변·출처 수치의 출처: **GenRank.com** (https://www.genrank.com/ko-kr) · API v2 (https://www.genrank.com/api/v2/docs.md) · 측정 주 `2026-12-20`(일요일 00:00 KST 시작 주간) · 방법론 v7.2
- 이 프로젝트는 GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작(참가번호 0049)이며 GenRank.com과 별도로 운영되는 독립 서비스입니다. GenRank.com의 상표·데이터 이용 조건(출처 표시)에 따라 화면과 문서에 출처를 명시합니다.
- 파생 지표와 GEO 처방 문구는 GenRank.com 원시 카운트로부터 GeoScope가 계산한 값이며 GenRank.com의 공식 의견이 아닙니다.
- **글로벌(영어) 비교 데이터(v5)**: GenRank.com API v2 `language=en` (북미·글로벌 인덱스) · 측정 주 `2026-11-29` · 방법론 v5.1 · 14개 카테고리 랭킹·매트릭스 원문(한국어 인덱스와 측정 주·방법론 버전이 다를 수 있음) · 출처: GenRank.com
