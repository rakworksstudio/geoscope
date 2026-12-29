# 인용 유통기한 · GeoScope (v15)

> **AI가 추천 근거로 댄 인용, 날짜를 확인한 2,586건 중 414건(16.0%)은 18개월 넘은 옛 글.**
> **AI 추천 답변에 인용된 내 URL, 지금 살아 있고 최신인가 — 3초 검진 → 조치 요약 → 다시 검진하며 변한 것만 챙기는 인용 유통기한 추적 도구.**
> **빈자리 레이더 (v15) — AI가 아직 인용 중인 죽은 링크 32 · HTTP 5xx 10 · 18개월+ 옛 글 414는 새 글이 뺏을 수 있는 "인용 빈자리"입니다. 빈자리 순위·탈환 난이도·인용 수명 곡선·원클릭 탈환 브리프.**

GenRank.com API v2의 주간 질문·AI 6곳 추천 답변에서 **인용된 URL을 실제 HTTP로 호출**해 생존 상태와 발행·수정일, 페이지 제목을 실측하는 **인용 출처 생존·유통기한 검진 서비스**입니다. v14부터 첫 화면이 실측 보고서가 아니라 **내 URL·내 질문을 3초 안에 검진하는 도구**이고, 결과를 본 뒤 바로 할 다음 행동(조치 요약 복사, 내 검진 목록에 저장 → 다시 검진하며 변화 비교, CSV·Markdown 내보내기)까지 한 화면에서 끝납니다. **v15의 「빈자리 레이더(Dead Citation Rescue)」**는 프레이밍을 뒤집습니다 — AI가 아직 근거로 대는 죽은 링크·HTTP 5xx·18개월+ 옛 글은 링크 검사 도구의 "오류"가 아니라 **내 새 글이 들어갈 수 있는 인용 자리(빈자리)**이며, 질문별 빈자리 순위·탈환 난이도·인용 수명 곡선과 **원클릭 탈환 브리프**(어떤 제목·핵심 근거·발행일 신호로 써야 AI가 인용을 갈아탈지)를 줍니다.

- 라이브: **https://geoscope-21z.pages.dev/**
- Worker: **https://geoscope-genrank-proxy.henemi-remote.workers.dev** — `/api/check-url`(URL 실측 검진) · `/api/genrank/overview` · `/api/genrank/question?slug=…`(GenRank.com API v2 라이브 요약 + 인용 URL 목록) · `/api/health`
- 시연 영상(공개): **https://www.youtube.com/watch?v=kWQcytvVJFw** (60초, v12 화면 기준)
- 저장소: `rakworksstudio/geoscope`
- GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작(참가번호 0049) · GenRank.com과 별도로 운영되는 독립 서비스
- 빈자리 레이더: **https://geoscope-21z.pages.dev/opportunities/**

### 화면과 반응형 근거 (v15 · 390×844 모바일 / 1440×900 데스크톱)

| 화면 | 모바일 390×844 | 데스크톱 1440×900 |
|---|---|---|
| 홈 — 첫 화면 실시간 지표 + URL 검진기 | ![v15 mobile home](docs/screenshots/v15-mobile-home.png) | ![v15 desktop home](docs/screenshots/v15-desktop-home.png) |
| 빈자리 레이더 (`/opportunities/` · 홈 `#radar`) | ![v15 mobile radar](docs/screenshots/v15-mobile-radar.png) | `/opportunities/` (상위 6 + 166 + 42) |
| 질문 검진 + 탈환 밴드·인용 수명 곡선 | ![v15 mobile question](docs/screenshots/v15-mobile-question.png) | `/q/<slug>/` |

- **CSS `@media` 브레이크포인트**: `max-width: 1120px` · `980px`(데이터 표 → 스택형 행) · `960px`(헤더 내비 → 메뉴 드로어, 2열 → 1열, 카테고리 순위 3열) · `760px`(빈자리 행 2열 재배치, 터치 타깃 44px, 카테고리 순위 모바일 라인) · `700px`(첫 화면 검진기·라이브 지표 압축, URL 검진 입력창을 첫 화면 안에 유지) · `480px`(숫자·태그 축소).
- **가로 넘침 0px**: 390×844에서 홈 · `/opportunities/` · 질문(`/q/…/`) 세 화면 모두 `document.documentElement.scrollWidth − window.innerWidth = 0`. 1440×900도 0px. (Playwright E2E 자동 검사)
- **터치 타깃 ≥ 44px**: 390×844에서 보이는 모든 `button` · `input` · `select` · `.btn` 높이가 44px 이상 — 44px 미만 **0개**. 빈자리 행 `탈환 브리프 복사` 44px, 실전 샘플 칩 · 필터 탭 · 메뉴 토글 · 검색 입력 44px.
- **첫 화면**: 390×844에서 URL 검진 입력창 bottom **763px < 844px** (검진 버튼 bottom 821px), 빈자리 레이더는 검진기 바로 아래. 1440×900에서 입력창이 첫 화면 안. 375×812에서도 입력창이 첫 화면 안.
- **타이포·색**: Hahmlet 세리프 제목 + Pretendard 본문 + 모노 수치, 종이 `#F6F5F0` · 잉크 `#171714` · 먹선 `#D9D7CF`. 그라데이션 0 · 이모지 0 · 유리 상자(`backdrop-filter`) 0 · 3px 이상 색 띠 0 · WCAG AA 미달 0 · 화면에 깨진 `%XX` URL 0 (자동 검사).
- 커밋된 스크린샷: `docs/screenshots/v15-desktop-home.png` · `v15-mobile-home.png` · `v15-mobile-radar.png` · `v15-mobile-question.png` (라이브 390×844·1440×900, `scripts/v15_shots.mjs`로 촬영). E2E 산출물: `raw/v11-shots/v15-*.png`.

## 빠른 시작 (5줄)

```bash
npm ci                                           # 1) 설치 (Node 20+, Playwright는 E2E·OG 재생성 때만 필요)
npm run build                                    # 2) 집계 + 빈자리 레이더 데이터 + Vite 빌드 + 210개 정적 HTML 프리렌더(홈 1 + 빈자리 레이더 1 + 카테고리 42 + 질문 166)
npm run preview                                  # 3) 로컬 미리보기 → http://localhost:4173
npm run test:url && npm run test:decode && npm run test:live && npm run test:v14 && npm run test:v15 && npm run validate   # 4) 테스트 (111 · 141 · 31 · 34 · 58 · 22묶음)
npx wrangler deploy -c worker/wrangler.toml      # 5) Worker 배포. 시크릿 GENRANK_API_KEY는 `npx wrangler secret put GENRANK_API_KEY -c worker/wrangler.toml` (값은 Cloudflare Worker 시크릿에만 저장). Pages는 main 푸시로 자동배포(빌드 명령 `npm run build`, 출력 `dist`, 환경변수 불필요)
```

- **환경변수**: `GENRANK_API_KEY` — Worker 시크릿으로만 존재(클라이언트·응답·저장소·번들에 없음). 로컬 Worker 개발은 `worker/.dev.vars`에 `GENRANK_API_KEY=…` 또는 `wrangler dev -c worker/wrangler.toml --var GENRANK_API_KEY:…`. 선택: `ALLOWED_ORIGIN`, CI 배포용 `CLOUDFLARE_API_TOKEN`.
- **배포 순서**: `worker/` 변경 시 `npx wrangler deploy -c worker/wrangler.toml` → `main` 푸시(Cloudflare Pages 자동 배포 `npm run build` → `dist`).
- 상세 실행·배포·검증 방법은 아래 [4. 로컬 실행](#4-로컬-실행) · [5. 배포](#5-배포)에 있습니다.


> **AI 도구 사용 고지** — 이 저장소의 코드·실측·문서는 AI 도구의 도움으로 만들었습니다.
> - **Claude (Anthropic)** — v11 코드 검토와 수정 목록(1~14번) 작성. 코드 수정은 하지 않았습니다.
> - **Pickle (개인 AI 비서)** — v10~v15 설계·구현, URL 실측 스크립트, SSG, 테스트, 배포·검증 전반.
> - **사람(락)** — 요구사항·심사 기준 확인, 예산(0원) 결정, 저장소 공개·제출 여부 결정. AI가 임의로 공개·제출하지 않습니다.

---

## v15 — 빈자리 레이더 (Dead Citation Rescue) · 탈환 브리프 · 모바일 390 완성도 (2026-12-30)

v14 재심사 **63.5/80**의 남은 감점(독창성 4.3 · 디자인과 만듦새 5.7 · 사용자와 문제 7.8 · 데이터의 새 쓰임 8.0 · 검색 노출 9.5 · GenRank 연결 9.2 · 안정성 9.0)을 정조준했습니다. 핵심은 프레이밍의 전환입니다 — **"URL 생존·날짜 검사기"가 아니라 "AI가 아직 인용 중인 죽은 링크·18개월+ 옛 글 = 내가 새 글로 뺏을 수 있는 빈자리(Citation Gap)"**.

### 1) 독창성 — 빈자리 레이더 (`src/v11/radar.js` · `radar.jsx` · `pages.jsx`, `/opportunities/`)

- **빈자리 = 확인된 것만**: 죽은 링크(실제 HTTP 404·410) + HTTP 5xx 오류 + 18개월 넘은 옛 글(정상 응답이지만 발행·수정일 18개월 초과). 차단(403·429)·봇 확인 대기(202)·무응답·검사 불가는 "확인하지 못함"이라 빈자리로 세지 않습니다.
- **실측(측정 주 2026-12-20)**: 질문 166개 중 **142개**에 빈자리 **462자리**(질문별 인용 합계) — 고유 URL 기준 죽은 링크 **32** · HTTP 5xx **10** · 18개월+ 옛 글 **414**. 탈환 난이도 쉬움 80 · 보통 33 · 어려움 29 · 빈자리 없음 24. 1위 `ecommerce-best-general-2` "중고거래 앱 뭐가 좋아?" 빈자리 11자리(39.3%, 경쟁 도메인 19개).
- **`/opportunities/`(210번째 정적 페이지)**: 166개 질문 빈자리 순위(빈자리 → 죽은 링크 → 빈자리 비율 → 경쟁 도메인 수), 경쟁 도메인·인용 AI 수, 죽은 링크/5xx/18개월+ 분해, 행마다 **탈환 브리프 복사**, 검색·난이도(쉬움/보통/어려움/빈자리 없음)·분야 필터, 42개 카테고리 빈자리 순위, 산식·출처.
- **홈**: URL 검진기 바로 아래 `빈자리 레이더` 섹션(상위 6개 질문 + 카테고리 8개 + 전체 링크). 헤더·모바일 드로어·footer에 빈자리 레이더 링크.
- **질문 페이지**: `RESCUE RADAR` 밴드 — 탈환 난이도, 빈자리 수, 경쟁 도메인·인용 AI, **인용 수명 곡선**(정상 응답 인용의 0–6 / 6–12 / 12–18 / 18개월+ / 날짜 미상, 인용 나이 중앙값, 6개월 안에 만료 구간 진입 수), **빈자리 근거 URL 목록**(빈자리 종류·HTTP·날짜·나이·페이지 제목·인용 AI), 탈환 브리프 복사.
- **URL 검진 결과 — 탈환 판정**: 유지됨(6개월 이내) / 위험(6~18개월·날짜 미상·확인 못함) / 탈환 당할 위험(18개월+ 옛 글) / 빈자리(죽은 링크·5xx). 이 도메인이 인용된 경쟁 빈자리 질문으로 바로 연결(`public/data/audit/radar-domains.json`, 1,716개 도메인).
- **탈환 브리프**: 질문 · GenRank.com 질문 원문 URL · 빈자리 근거 URL(인용 AI·HTTP·날짜) · 경쟁 도메인 · 이미 채택된 최신 인용 + ① 제목 ② 핵심 근거 ③ 발행일 신호(JSON-LD `datePublished`·`dateModified`, meta `article:published_time`·`article:modified_time`, URL 경로 날짜) ④ 뺏은 뒤 재검진.
- 데이터 생성: `scripts/build_v15_radar.mjs` → `public/data/audit/opportunities.json`(166 질문·42 카테고리·436.8 kB) + `radar-domains.json`(108.3 kB). 실측 스냅샷에서만 계산하고 지어낸 값 없음(`validate_site`가 감사 레코드와 1:1 대조).

### 2) 데이터의 새 쓰임 — 홈 첫 화면 실시간 API v2 지표 (`live.jsx`)

- `/api/genrank/overview` 실시간 응답이 첫 화면 지표를 만듭니다: **최신 측정 주 2026-12-27 · 스냅샷 2026-12-20 대비 +7일 · 측정 완료 (질문 2,939/2,939) · 방법론 v7.3 · 확인 시각**. `data-live-week` · `data-live-delta-days` 속성으로 검증합니다.
- API 실패 시: **"GenRank.com API v2 연결 실패 — 실측 스냅샷(측정 주 2026-12-20)으로 표시 중입니다"** 안내와 함께 스냅샷 지표·빈자리 순위를 그대로 유지합니다.

### 3) 디자인과 만듦새 — 탈(脫)격자 + 모바일 390 (`styles-v11.css`)

- 빈자리 순위·카테고리 순위·인용 수명 곡선을 카드 상자 없이 **먹선 구분 행 · 세리프 순번 · 모노 수치 · 잉크색 밴드**로 구성했습니다(보라/파랑 그라데이션 · 이모지 · 유리 상자 · 3px 이상 색 띠 없음).
- 390×844 자동 검증: 가로 넘침 **0px**, 44px 미만 터치 타깃 **0개**, WCAG AA 미달 0, 깨진 `%XX` URL 0 (홈·`/opportunities/`·질문). 1440×900도 넘침 0px.

### 4) 검색 노출 — 페이지별 meta 전수 검증 (`prerender.mjs` · `validate_site.mjs`)

| 페이지 | `<title>` | `meta description` | `og:image` | canonical |
|---|---|---|---|---|
| 홈 `/` | 인용 유통기한 — AI가 추천 근거로 댄 인용, 날짜를 확인한 2,586건 중 414건(16.0%)은 18개월 넘은 옛 글 | 실측 요약 + 3초 검진 + 조치 요약 + 빈자리 레이더 | `/og/og-default.png` | `https://geoscope-21z.pages.dev/` |
| 빈자리 레이더 `/opportunities/` | 빈자리 레이더 — AI가 아직 인용 중인 죽은 링크 32 · 18개월+ 옛 글 414, 내가 뺏을 인용 자리 \| 인용 유통기한 | 질문 166개·실측 4,428 URL에서 빈자리 462자리 — 순위·경쟁 도메인·수명 곡선·탈환 브리프 | `/og/og-opportunities.png` | `…/opportunities/` |
| 카테고리 `/c/<key>/` (42) | `<카테고리> AI 인용 출처 유통기한 — 오래됨 N · 죽음·확인 못함 N \| 인용 유통기한` | 카테고리 질문·실측 URL·정상/오래됨/죽은 링크·차단·측정 주 | `/og/c-<key>.png` | `…/c/<key>/` |
| 질문 `/q/<slug>/` (166) | `“<질문>” AI 인용 출처 유통기한 \| <카테고리> \| 인용 유통기한` | 질문의 인용 URL 실측 + 정상·오래됨·주의·최신·죽은 링크·확인 못함 | `/og/q-<slug>.png` (질문 166장 각각) | `…/q/<slug>/` |

- 새 `scripts/make_og_questions.mjs`가 질문 166쪽 각각의 공유 카드(`public/og/q-<slug>.png` — 질문 문장·카테고리·탈환 난이도·빈자리 수)를 만들고, `/opportunities/`는 `og-opportunities.png`를 씁니다. `sitemap.xml` **210 URL**, 모든 쪽 JSON-LD(WebSite·WebPage·BreadcrumbList·Question).
- `validate_site`가 홈·`/opportunities/`·카테고리·질문 4종의 `<title>`·description·`og:image`·canonical이 **서로 다른지** 자동 검사합니다.

### 5) GenRank.com 연결 — 데이터 행마다 원문 링크 + 측정 주

- 홈 68개(빈자리 6행 + 카테고리 8행 + 최악 사례·예시 22 + 디렉터리 42 + 질문 카드·상단·footer), `/opportunities/` 210개(질문 166 + 카테고리 42 + 합계·caption), 질문 페이지 42개 이상, 카테고리 인용 표 행마다 — **`GenRank.com 원문/질문 원문 ↗` + `측정 주 2026-12-20`**을 데이터 옆에 직접 노출합니다. 라이브 질문 검진 행과 AI 모델 섹션에도 추가했습니다.

### 6) 안정성 — 빈 결과(Empty State) 화면

- **URL 검진 빈 입력**: "검진할 URL이 비어 있습니다" + 이유 + 샘플 3개 + "URL 입력창으로" 버튼.
- **내 질문 찾기 0건**: “검색어”에 맞는 질문 없음 + 검색어 지우기 + 추천 질문 3개.
- **`/opportunities/` 필터·검색 0건**: 조건에 맞는 빈자리 질문 없음 + 필터 초기화 + 추천 질문 3개.
- **인용 필터 0건**: "이 질문에는 ‘죽은 링크’ 인용이 0건입니다" + 전체 인용 보기 + 빈자리 레이더 보기.
- **내 검진 목록 비었을 때**: 이유 + URL 검진하러 가기 + 빈자리 레이더 보기.

### 7) 테스트 (v15 추가)

- `npm run test:v15` **58/58**: gapKindOf(차단·무응답은 빈자리 아님)·ageBuckets·median·difficulty 규칙·retakeVerdict 4판정·실측 정합성(dead 32·old 414·measured 4,428)·rescueBrief·rankQuestions·slimRadar·도메인 인덱스·ageLong 보정("5년 12개월" → "6년").
- 기존 유지: `test:url` 111/111 · `test:decode` 141/141 · `test:live` 31/31 · `test:v14` 34/34 · `validate_site` **22묶음**(시크릿 스캔 0).
- `e2e:v11` 로컬 **225/225** (v14 157 → +68: v15 SSG 8 · 데스크톱 30 · 모바일 390 30) · 라이브 **229/229** (배포 후 기록).

### 8) v15 배포·라이브 검증 (2026-12-30)

- **커밋**: `bcb24d3`(v15 코드·데이터·OG 166장·테스트·README) → 본 검증 기록·`docs/screenshots/` 커밋(제출 시 HEAD).
- **Pages 배포**: `92278792-586f-4be5-b1d6-07fc5740f1b3` (production, 2026-12-30 08:43 KST, commit `bcb24d3a9cc4f70598fe5a95dfeda0e5ff5099ee`) · 라이브 https://geoscope-21z.pages.dev/ · `/opportunities/` HTTP 200. **Worker는 v15에서 변경 없음** — v14 버전 `422d0851-2656-440a-8739-45a9014ccc01` 유지(`/api/health` 200 · `/api/genrank/overview` 200 확인).
- **E2E 라이브**: `V11_URL=https://geoscope-21z.pages.dev/ npm run e2e:v11` → **229/229** 통과 (로컬 225/225 + 라이브 전용 4).
- **라이브 브라우저 검증(실 API·실 HTTP, 모의 없음)**: **15/15** — ① 홈 첫 화면 live overview 실시간: 측정 주 2026-12-27 · 스냅샷 2026-12-20 대비 +7일 · 질문 2,939/2,939 완료 · 방법론 v7.3 ② 빈자리 레이더 상위 6 + 카테고리 8, #1 중고거래 앱 11자리 ③ 탈환 브리프 복사(클립보드) ④ 2007년 인용 실시간 검진 → **탈환 판정 "탈환 당할 위험" · 경쟁 빈자리 1곳(fitness-gyms-best-female-only)** ⑤ URL 빈 입력 empty state ⑥ 질문 찾기 0건 empty state + 추천 3 ⑦ `/opportunities/` 166 순위 + 42 카테고리 + 166 브리프, 넘침 0 ⑧ 필터 쉬움 80 · 금융+쉬움 12 · 0건 empty state + 초기화 ⑨ 질문 `food-beer-best-wheat-beer` RESCUE RADAR(빈자리 3·쉬움·수명 곡선 5구간·근거 3) ⑩ 실시간 질문 검진: API v2 응답 6개 · 인용 21건(고유 17) · 측정 주 2026-12-27 → 실제 HTTP 검진 → 판정 ⑪ 행마다 GenRank 원문 링크 + 측정 주 2026-12-27 ⑫ 모바일 390×844: 넘침 0px · 입력창 bottom 763 < 844 · 44px 미만 터치 타깃 0개 · 레이더 6행 ⑬ 모바일 `/opportunities/`: 넘침 0 · 166행 + 42 카테고리 · 44px 미만 0.
- **커밋된 스크린샷(`docs/screenshots/`, 라이브 390×844·1440×900, `scripts/v15_shots.mjs`)**: `v15-desktop-home.png` · `v15-desktop-radar.png` · `v15-desktop-opportunities.png` · `v15-mobile-home.png` · `v15-mobile-radar.png` · `v15-mobile-opportunities.png` · `v15-mobile-question.png` + `v15-shots.json`(측정값: overflow 0 · inputBottom 763 · touchTargetsUnder44 0).
- **검증 산출물**: `raw/submission/v15-shots/` — `v15-live-verify-report-*.json`, 라이브 스크린샷, `v15-live-brief-*.txt`, `e2e-v11-live-report.json`, GenRank 재제출 확인 스크린샷.

---

## v14 — 도구 우선 첫 화면 · 결과→다음 행동 · API v2 인용 URL 실시간 질문 검진 (2026-12-29)

v13 예선 심사(50.3/80)의 감점을 정조준한 개선: **사용자와 문제 2.5(최대 감점)** · **핵심 기능 “결과 → 다음 행동”** · **데이터의 새 쓰임 “핵심 결과를 API 응답으로”** · **GenRank.com 링크가 `noscript`에만 보인다** · **README 실행 방법 0.5/3** · 검색 노출(JSON-LD).

### 1) 첫 화면 = 실측 보고서가 아니라 3초 검진 도구 (`src/v11/pages.jsx` · `ui.jsx`)

- 홈 첫 화면 순서를 **데이터라인 → GenRank API v2 라이브 스트립 → 상단 GenRank.com 링크 줄 → URL 검진기(잉크 밴드)**로 바꿨습니다. 1440×900에서 입력창이 첫 화면 안(y≈350px), 375×812에서도 첫 화면 안(입력창 아래 끝 < 812px)에 바로 보입니다.
- 검진기 제목: **“AI 답변에 인용된 내 URL, 지금 살아 있고 최신인가”** — 사용 순간을 첫 문장에 명시: “마케터·에디터·PR 담당자가 AI 답변·보도자료에 내 사이트가 오래된 채 인용됐거나 죽은 링크가 됐는지, URL 하나로 3초 안에 확인”.
- 같은 검진기 안에 **“내 질문 찾기”** 입력창(질문 166개를 제목·카테고리로 검색 → 질문 페이지 → 그 질문의 API v2 실시간 검진으로 이동).
- 실측 보고서(헤드라인·스택드 바·연도 차트·최악 사례·8칸 숫자·예시 목록·카테고리 디렉터리·방법론)는 도구 아래 `hero-report` 섹션에 **그대로 보존**했습니다(수치·문구 변경 없음).

### 2) 결과 → 다음 행동 (`ui.jsx` · `live.jsx` · `format.js`)

- **다음 할 일 체크리스트**: 검진 결과 카드 아래 판정별 2~3단계(오래됨 → 갱신·링크 교체·재검진, 죽은 링크 → 제거·리다이렉트, 차단 → 직접 확인 전 인용 보류, 최신 → 유지)를 바로 보여 줍니다.
- **원클릭 “조치 요약 복사”**: `[인용 유통기한 · 조치 요약]` + 대상 URL·판정·날짜 근거·AI 인용 리스크·할 일 번호 목록·다시 검진 링크(`/?url=…`)를 클립보드로.
- **내 검진 목록(localStorage `geoscope.mylist.v1`) 강화**: 저장 시 상태·HTTP·유통기한·발행일·검진 시각 기록. **다시 검진**하면 지난 검진과 비교해 “지난 검진 대비: HTTP 404 → 200 · 상태 죽은 링크 → 정상 · 유통기한 오래됨 → 최신 · 발행·수정일 2007.05.01 → 2026.12.01”처럼 표시하고 **변화 있음** 배지를 답니다. 24시간(Worker 캐시 TTL)이 지난 항목에는 **다시 검진 필요** 배지.
- **전체 다시 검진**(요청 제한 429 시 `Retry-After`만큼 기다려 재시도), **개별 삭제**.
- **CSV / Markdown 내보내기**(다운로드 파일 `geoscope-my-checks-YYYY-MM-DD.csv|.md`): 판정·HTTP·날짜·마지막 검진·다시 검진 필요·이전 값·변화·할 일 컬럼. 팀·클라이언트에 바로 공유합니다.

### 3) 데이터의 새 쓰임 — API v2 응답이 핵심 검진 결과를 만든다 (`shared/genrank-live.js` · `live.jsx`)

- `/api/genrank/question?slug=…` 응답에 **인용 URL 목록**(`citations`: url · domain · title · 인용 AI 목록 · 인용 횟수, 최대 60개, `citations_truncated`)을 추가했습니다. 원문 AI 텍스트와 키는 여전히 내려가지 않습니다.
- 질문 페이지의 **LIVE QUESTION CHECK** 패널: ① GenRank.com API v2에서 방금 받은 인용 URL 목록(응답 수·인용 수·측정 주·확인 시각) → ② 각 인용 URL에 Worker `/api/check-url` 실제 HTTP GET → ③ 유통기한 판정(정상·최신·주의·오래됨·날짜 미상·죽은 링크·차단·확인 못함). 행마다 **실시간 HTTP** / **v12 스냅샷** 출처 배지.
- 자동 실행은 최대 20건(IP당 분당 20회 제한), 초과분은 “남은 N건 계속 검진” 버튼. 검진이 실패·요청 제한(429)된 인용만 v12 실측 스냅샷(측정 주 2026-12-20)으로 대체하고 그 사실을 행에 표시합니다. API 조회 자체가 실패하면(502 등) 실시간 검진 없이 v12 스냅샷으로 표시 + 실패 코드 안내.
- 업스트림에 null 모델·null 응답 같은 비정상 행이 섞여도(예: `financial-loans-transactional-general-2`에서 v13 Worker가 1101 오류를 냄) 요약이 중단되지 않도록 방어하고, 예상 밖 예외도 CORS 헤더가 있는 JSON 500(`WORKER_ERROR`)으로 바꿔 화면이 스냅샷 폴백을 유지하게 했습니다.

### 4) 렌더되는 화면의 GenRank.com 링크 (`ui.jsx` · `index.html`)

- 상단 `GenrankSourceLinks`(렌더되는 `<a>`): GenRank.com 홈 · API v2 문서 · 개발·영상 공모전 2027 · AI 및 자동화 카테고리 · 한국어 AI 챗봇 질문.
- 홈 **GenRank.com 질문 카드 4장**: 실제 실측에서 문제 인용이 나온 질문 — 이 사이트의 질문 검진표 링크 + GenRank.com 질문 원문 + 카테고리 원문 링크.
- 하단 footer에 GenRank.com · API 문서 · 공모전 링크. 홈 `#root` 안에 GenRank.com `<a>` 링크 38개(빌드 검증). `noscript` 링크는 그대로 유지.

### 5) 검색 노출 — JSON-LD 구조화 데이터 (`scripts/prerender.mjs`)

- 모든 209개 페이지 head에 `<script type="application/ld+json">`: WebSite(홈) + WebPage(각 쪽) + BreadcrumbList(카테고리·질문) + 질문 페이지 `mainEntity: Question`.
- 기존 `<title>`·`meta description`·`canonical`·`og:*`·`twitter:*`·`sitemap.xml` 209 URL·정적 HTML 유지.

### 6) 테스트 (v14 추가)

- `npm run test:live` **31/31**: `/api/genrank/question`의 `citations` 목록(모델별 중복 제거·카운트·제목 정리), 60개 상한 + `citations_truncated`, null 모델/응답/인용·비http URL 내성, 키·원문 텍스트 비노출.
- `npm run test:v14` **34/34**: 판정별 체크리스트, 조치 요약 텍스트, 검진 간 변화(diff) 요약, 24시간 재검진 배지, CSV/Markdown 내보내기(이스케이프 포함).
- `npm run e2e:v11` 로컬 **157/157**: 도구 우선 첫 화면(데스크톱·모바일), 렌더 GenRank 링크, 질문 찾기, 조치 요약 복사, 내 검진 목록 저장→변화→배지→CSV/MD 다운로드→전체 재검진→삭제, 질문 실시간 검진(API v2 → HTTP → 판정, 429 스냅샷 폴백, API 실패 폴백).
- `npm run validate` **17묶음**: 번들 v14 문구, 홈 JSON-LD, 렌더 GenRank 링크 수, 모든 쪽 JSON-LD, 시크릿 스캔 0.

### 7) v14 배포·라이브 검증 (2026-12-29 09:31~09:34 KST)

- Worker 배포 버전 `422d0851-2656-440a-8739-45a9014ccc01`. `/api/genrank/question?slug=accommodations-best-general` → 측정 주 2026-12-27 · 응답 6 · 인용 25 · 고유 URL 24 · `citations` 24개. 이전에 1101 예외를 내던 `financial-loans-transactional-general-2` → 200 · 인용 24개. `/api/genrank/anything`·`/?path=/categories` 404, `/api/health` 200, 응답에 키 0.
- 라이브 E2E (`V11_URL=https://geoscope-21z.pages.dev/ node scripts/e2e_v11.mjs`) **161/161 통과** · 로컬 E2E 157/157.
- 라이브 브라우저 검증 11/11 (스크린샷·리포트 `raw/submission/v14-shots/`):
  - 첫 화면(1440×900) 입력창이 첫 화면 안 · 375×812 입력창 첫 화면 안 + 가로 넘침 0 · 렌더 GenRank 링크 38개 · 라이브 스트립 `API v2 연결됨`.
  - newswire.co.kr(2007년 글) 실시간 검진 → 만료 스탬프 · 다음 할 일 3단계 · 조치 요약 복사 · 내 검진 목록 저장 → 다시 검진(2회 검진) → CSV/Markdown 실제 다운로드.
  - `/q/accommodations-best-general/`: API v2 응답 6 · 인용 25(고유 24) → 자동 실시간 HTTP 검진 20/24 · v12 스냅샷 1 · 대기 3 · 판정 “정상 16 · 최신 8 · 주의 1 · 오래됨 1 · 날짜 미상 6 · 차단·확인 못함 5”.
- Pages 자동 배포 후 홈 HTML에 v14 문구(`내 질문 찾기`, `data-genrank-cards`, JSON-LD) 확인.

---

## v13 — GenRank.com API v2 라이브 연결 + 내 검진 목록 (2026-12-29)

v12가 GenRank 프록시를 끄고 정적 스냅샷만 쓰면서, 예선 심사위원(Claude·Gemini·JEV·Liquid)이 “코드에서 GenRank.com API 호출을 찾지 못했다”며 예선 기준 **“GenRank.com API를 씀”**에서 막았습니다. v13은 열린 프록시를 되살리지 않고, **고정 allowlist 두 경로만** 서버(Worker)에서 호출하는 라이브 다리를 다시 놓았습니다.

### 1) Worker 라이브 경로 (`shared/genrank-live.js` + `worker/index.js`)

| Worker 경로 | 호출하는 GenRank.com API v2 | 응답 요약 | 캐시 |
|---|---|---|---|
| `GET /api/genrank/overview` | `GET https://www.genrank.com/api/v2/runs?language=ko&weeks=2` | 최신 측정 주(`week_start`)·상태(`completed` 등)·질문 수(`questions_total`/`questions_completed`)·방법론 버전·생성 시각·최근 run 목록 | 1시간 |
| `GET /api/genrank/question?slug=<slug>` | `GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko` | 질문 원문·측정 주·방법론 버전·AI 응답 수·모델별 인용 수·전체 인용 수(고유 URL 수) | 6시간 |

- **인증**: `Authorization: Bearer $GENRANK_API_KEY`. 키는 **Cloudflare Worker 시크릿**(`wrangler secret put GENRANK_API_KEY -c worker/wrangler.toml`)에서만 읽고, 응답 본문·헤더·캐시 항목·로그·번들·저장소 어디에도 넣지 않습니다.
- **열린 프록시가 아님**: 임의의 `path`를 받지 않습니다. 위 두 경로 외에는 모두 HTTP 404(`NOT_FOUND`)이고, `slug`는 `^[a-z0-9][a-z0-9-]{0,120}$`만 허용합니다.
- **캐시·요청 제한**: Workers Cache API(엣지) + isolate 메모리 캐시 + 동시 요청 병합. IP당 60초 20회 제한을 `/api/check-url`과 같은 Durable Object(`RATE_LIMIT_DO`, 버킷 `gr:{ip}`)와 Rate Limiting binding으로 겁니다. 초과 시 HTTP 429 `RATE_LIMITED` + `Retry-After`.
- **폴백**: GenRank.com API가 5초 안에 응답하지 않거나 오류를 돌려주면 Worker는 502 `GENRANK_UPSTREAM`을 돌려주고, 화면은 기존 v12 실측 스냅샷(측정 주 2026-12-20)을 그대로 보여 줍니다. 날짜·수치를 지어내지 않습니다.

```bash
curl 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/api/genrank/overview'
# → {"ok":true,"source":"GenRank.com API v2","endpoint":"/runs?language=ko&weeks=2","week_start":"2026-12-27","status":"completed",...}
curl 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/api/genrank/question?slug=accommodations-best-general'
# → {"ok":true,"source":"GenRank.com API v2","response_count":6,"citation_total":25,"unique_citations":23,...}
curl 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/api/genrank/anything'
# → HTTP 404 {"ok":false,"code":"NOT_FOUND",...}
```

### 2) 화면

- **홈·질문 페이지 상단 라이브 스트립**(`src/v11/live.jsx` → `GenrankLiveBar`): 브라우저가 Worker `/api/genrank/overview`(홈) 또는 `/api/genrank/question?slug=…`(질문)를 실제로 호출해 “GenRank.com API v2 연결됨 · 최신 측정 주 … · 측정 완료 (질문 N/N) · 방법론 v7.3 · 확인 시각”을 표시합니다. 스냅샷 측정 주(2026-12-20)와 다르면 “새 측정 주 … 공개 — 이 페이지의 실측표는 측정 주 2026-12-20 스냅샷 기준입니다”를 함께 적습니다. 실패하면 “GenRank.com API v2 연결 실패 — v12 실측 스냅샷 표시 중”으로 폴백합니다.
- **내 검진 목록**(localStorage `geoscope.mylist.v1`): 홈 검진기 결과의 “＋ 내 검진 목록에 저장”, 질문 페이지의 “＋ 이 질문 저장”으로 이 브라우저에만 쌓이고, 목록에서 URL을 **다시 검진**(`/api/check-url`)하거나 **삭제**할 수 있습니다. 서버로 보내지 않습니다.
- **index.html 정적 마크업**: JavaScript 없이도 GenRank.com 홈·API 문서·공모전·주요 카테고리 12개·질문 3개 원문 링크가 첫 HTML에 들어가도록 `<noscript>` 블록을 추가했습니다(빌드된 모든 HTML에도 남습니다).

### 3) v12에서 그대로 지킨 것

- `/api/check-url`의 SSRF 차단 31종·DoH 사설 IP 차단·리다이렉트 홉 재검증·24시간 캐시·Durable Object 20회/60초 제한은 변경 없습니다.
- `functions/data/[[path]].js`의 옛 `/data/*` 경로 404 차단, 모든 쪽 `출처: GenRank.com`, 209개 정적 HTML·고유 title/description/canonical/og:image는 그대로입니다.
- 4,513건 중 GenRank.com 85건 제외·2,586건 날짜 확인·414건(16.0%) 오래됨 등 v12 실측 수치는 바꾸지 않았습니다.

---

## v12 — Claude 검토 1~14번 전면 반영 (2026-12-23)

### 1) 대표 숫자를 다시 쟀습니다 (측정 오류 제거)

v11 첫 화면의 “3건 중 1건은 지금 열리지 않거나 낡았습니다(35.6%)”는 **측정 쪽 사정으로 생긴 숫자(429 거절 664 · 일시적 연결 거부 383 · 봇 차단 200 등)를 “열리지 않는다”에 합친 것**이어서 완전히 제거했습니다. v12는 다시 잰 실측값만 씁니다.

| 구분 | v11 (2026-12-22) | v12 (2026-12-23 재측정) |
|---|---:|---:|
| 수집 고유 인용 URL | 4,513 | 4,513 |
| **검진 제외 — 출처 사이트(GenRank.com) · 요청 0회** | — (429 거절 85로 집계) | **85** |
| **실제 HTTP로 검진한 URL(모든 비율의 분모)** | 4,513 | **4,428** |
| 정상 응답 (HTTP 2xx) | 3,171 | **3,630** |
| 죽은 링크 (HTTP 404·410) | 23 | **32 (0.7%)** |
| 차단 (401·403·405·406·409·418·429·451) | 864 | 626 |
| **확인 대기 — HTTP 202 봇 확인 화면** | (정상으로 잘못 셈 48) | **48** |
| 응답 없음 (5초 타임아웃) | 42 | 53 |
| 응답 오류 (5xx·TLS·네트워크) | 406 | 31 |
| 검사 불가 (DNS 실패·비표준 포트) | 7 | 8 |
| **차단·확인 못 함 합계** (차단+봇 확인 대기+무응답+오류+검사 불가) | 1,319 (29.2%) | **766 (17.3%)** |
| 정상 응답 중 발행·수정일 확인 (날짜 확인 건) | 1,480 | **2,586** |
| — 최신 (6개월 이내) | 875 | **1,694** |
| — 주의 (6~18개월) | 342 | **478** |
| — **오래됨 (18개월 초과)** | 263 (17.8%) | **414 (16.0%)** |
| 정상 응답 중 날짜 미상 | 1,691 (53.3%) | **1,044 (28.8%)** |
| (참고) 오래됨 + 죽은 링크 = 확정 문제 | 286 (6.3%) | **446 (10.1%)** |

- 바뀐 이유: ① GenRank.com 85건을 요청 없이 `excluded`로 분리 ② HTTP 202 AWS WAF 봇 확인 화면 48건을 `challenge`로 분리(정상에서 제외) ③ **네이버 블로그 917건 중 903건의 작성일을 새로 읽음** ④ 날짜 우선순위 버그 수정(서버 시각이 발행일을 덮던 문제) ⑤ 429는 `Retry-After` 만큼 기다려 최대 2회 재시도, 연결 거부(ECONNREFUSED)는 별도 저속 재측정.
- **차단·확인 못 함은 “열리지 않는다”에 합치지 않습니다.** 대표 문장은 “날짜를 확인한 2,586건 중 414건(16.0%)은 18개월 넘은 옛 글”이고, 차단·확인 못함(766건)은 별도 셀·별도 문장으로만 표시하며 “페이지가 사라졌다는 뜻이 아니다”라고 함께 적습니다.

### 2) 판정 정확도

- **날짜 우선순위 (v12)**: `JSON-LD dateModified` → `meta 수정일(article:modified_time · og:updated_time · dateModified)` → `JSON-LD 발행일(datePublished·dateCreated·uploadDate)` → `meta 발행일(article:published_time · pubdate)` → `URL 경로 날짜(/YYYY/MM/DD/)` → `HTTP Last-Modified(서버 출력 시각, 최후 순위)`.
  - v11 버그: `Last-Modified`가 `modified`로 분류돼 메타 수정일이 없으면 발행일·URL 날짜보다 먼저 채택됐습니다.
  - 회귀 테스트: `발행일 2015-03-01 + HTTP Last-Modified 어제` → `old(오래됨)` 판정. `serverModifiedAt` 필드로 별도 보관.
- **네이버 블로그 작성일**: `blog.naver.com/{id}/{no}`(PC 프레임)은 `PostView.naver?blogId=..&logNo=..`를 거쳐 `se_publishDate`, `m.blog.naver.com` 모바일 페이지는 `blog_date`에서 작성일(KST)을 읽습니다. 새 요청도 매 홉 SSRF 검증을 다시 하고 **Naver Blog 호스트만** 허용하며, 리다이렉트는 최대 3홉입니다. 실측 결과 917건 중 **903건**이 날짜 확인(최신 704 · 주의 67 · 오래됨 132), 14건은 날짜 미상.
- **GenRank.com 제외**: `genrank.com`과 모든 하위 도메인은 DNS 조회도 HTTP 요청도 하지 않고 `status: "excluded"` / 화면 표시 `검진 제외 (출처 사이트)`로 분리 집계합니다. 라이브 검진기에 넣어도 요청 없이 같은 응답을 돌려줍니다.
- **HTTP 202 봇 확인**: `x-amzn-waf-action: challenge` + 빈 본문(48건, 전부 `news.jkn.co.kr`)은 `alive`가 아니라 `challenge`(확인 대기)로 분류합니다.

### 3) API 키 보호

- **GenRank 프록시 종료**: `worker/index.js`는 이제 `/api/check-url`(과 `/api/check-url/health`)·`/api/health`만 서빙하고 **나머지 경로 전부 HTTP 404**입니다. `?path=/categories` 같은 옛 프록시 경로는 라이브에서 404를 돌려줍니다(v11 화면은 프록시를 쓰지 않았습니다).
- **쓰지 않는 GenRank 데이터 삭제**: `public/data/`의 옛 파일(`brands.json`·`index.json`·`questions_index.json`·`categories/`·`global/`·`briefing.json`·`models.json`·`sources.json`·`questions_manifest.json`·`global_index.json`)과 `shared/genrank-proxy.js`·`api/genrank.js`를 삭제했습니다(약 6.1MB).

### 4) 요청 제한 — 실제로 걸립니다 (라이브 확인)

- `/api/check-url`은 **Durable Object(IP별 1개 인스턴스)로 정확히 20회/60초** 제한합니다(`worker/rate-limiter.js`, `worker/wrangler.toml`의 `[[durable_objects.bindings]]` · `new_sqlite_classes`, Workers 무료 플랜에서 동작). Cloudflare Workers Rate Limiting binding(`[[ratelimits]]` 20/60s)을 2차 보조로 함께 걸었습니다.
- 라이브 실측: 연속 30회 호출 → **1~20번째 200, 21번째부터 30번째까지 전부 429**(`code: RATE_LIMITED`, `Retry-After` 있음, `X-RateLimit-Remaining: 0`).

### 5) 화면·완성도

- **깜빡임(CLS) 제거**: `scripts/prerender.mjs`가 각 정적 HTML에 그 쪽을 그린 데이터를 `#__INITIAL_DATA__` JSON(`<` → `\u003c` 이스케이프)으로 넣고, `src/main.jsx`가 `hydrateRoot`로 이어받습니다(`container.innerHTML = ''` 삭제). 클라이언트 내비게이션 때만 데이터를 다시 읽습니다. 웹폰트 교체 순간의 레이아웃 이동은 `html.font-loading` 동안 히어로 블록을 잠시 비표시(공간 유지)로 막았습니다.
  - Playwright 측정: 홈 **모바일 390px CLS 0 · 데스크톱 1440px CLS ≤ 0.01**, “불러오는 중” 화면 0회.
- **모든 쪽 `출처: GenRank.com`**: `SiteFooter`를 통일해 209개 라우트 + 404 전부 하단에 정확히 `출처: GenRank.com` 문자열이 있습니다(validate가 전수 검사).
- **없는 주소 HTTP 404**: SPA catch-all(`/* /index.html 200`)을 제거하고 `dist/404.html`을 추가했습니다. 라이브 `/c/does-not-exist/` → HTTP 404 + 404 안내.
- **옛 데이터 주소 404**: Cloudflare Pages는 삭제된 정적 자산을 최대 7일까지 보존 캐시(asset retention)에서 계속 먼저 서빙할 수 있어, `functions/data/[[path]].js` Pages Function이 보존 캐시보다 먼저 실행되어 옛 데이터 경로(`/data/brands.json`·`/data/categories/*`·`/data/global/*` 등)에 HTTP 404를 돌려줍니다(현재 데이터 `/data/meta.json`·`/data/audit/*`·`/data/questions/*`는 `next()`로 그대로 서빙).
- **“이번 주” 정리**: `측정 주 2026-12-20 · 실측 2026-12-23 KST`처럼 실제 측정 주·실측 시각만 표시합니다.
- **작은 개선**: `distribution.json`에서 생성 시각을 없애 빌드마다 diff가 나지 않게 함(결정적 출력), URL 검진 샘플 3개는 실측 데이터에서 고르고 계약을 검증(하드코딩 도메인 제거), 필터 탭을 실제 탭리스트로 보완(`aria-controls`·`tabpanel` 연결, 좌우 화살표·Home/End로 이동·선택, roving tabindex).

---

## 1. 누구를 위한 무엇인가

AI 추천에 내 사이트·문서가 오래된 채 인용됐거나 죽은 링크가 됐는지 바로 점검하려는 **마케터·에디터·PR 담당자**, 그리고 AI가 인용할 글을 쓰기 전에 자기 링크 상태를 확인하는 사람을 위한 **인용 유통기한 추적·재방문 비교 도구**입니다. 단순 통계 대시보드가 아니라, "AI 답변의 인용이 유통기한을 넘기면 알려 주고, 다시 검진했을 때 무엇이 달라졌는지 보여 주는" 도구입니다.

- 홈 첫 화면(도구 우선): ① **내 URL 한 개를 3초 안에 즉시 검진**(Worker `/api/check-url`) → 결과 아래 **다음 할 일 + 조치 요약 복사 + 내 검진 목록에 저장**, ② **내 질문 찾기**(166개 질문 검색 → 질문 페이지의 **API v2 실시간 질문 검진**).
- **내 검진 목록**(이 브라우저에만 저장): 다시 검진하며 **이전 검진 대비 변화**(HTTP 상태·유통기한·발행일)와 **다시 검진 필요** 배지 확인 → **CSV / Markdown 내보내기**로 팀·클라이언트 공유.
- 질문 페이지: **GenRank.com API v2에서 방금 받은 인용 URL 목록**에 각각 실제 HTTP 검진을 돌려 유통기한 판정(실시간 HTTP / v12 스냅샷 출처 배지) + 42개 카테고리 / 166개 질문의 인용 URL 검진표(**낡거나 위험** 필터 → Markdown / CSV / 공유 링크 복사) + **AI 6곳별 인용 출처와 원문 응답 발췌**.
- 모든 카테고리·질문에 GenRank.com 원본 페이지 링크(`https://www.genrank.com/ko-kr/c/{key}`, `https://www.genrank.com/ko-kr/q/{slug}`)와 측정 주(`2026-12-20`), 실측 시각(`checkedAt`)을 표시합니다.

---

## 2. 실측 결과 (v12 · 2026-12-23 재측정 · 지어낸 값 없음)

`scripts/audit-citations.mjs`가 42개 카테고리 · 166개 질문(카테고리별 168개 항목, 부모·자식 카테고리에 중복 등장하는 2개 질문은 동일 응답이라 한 페이지로 통합)의 **고유 인용 URL 4,513개**를 모아, 출처 사이트 GenRank.com 85개를 제외한 **4,428개를 실제 HTTP GET**으로 측정한 결과입니다(`checkedAt` 2026-12-23T02:38Z = 11:38 KST, 02:01Z~02:38Z 사이 분산 측정).

- 측정 규칙: 호스트당 동시 1요청 + 250ms 간격, HTTP 429는 `Retry-After`(최대 20초)만큼 기다려 최대 2회 재시도, `ECONNREFUSED` 같은 네트워크 오류는 2초→8초 간격으로 재시도하고 **한 번에 몰린 거부(측정 환경 문제)는 별도 저속 재측정**으로 다시 쟀습니다. 1차 모음에서 `ECONNREFUSED`로 실패했다가 재측정에서 살아난 레코드가 **809건**이며, 각 레코드에 `retriedFrom`(첫 실패 상태)이 남아 있습니다.
- 위 표(v12)와 같은 수치입니다. 전체 레코드: `public/data/citation-audit.json`, 요약: `public/data/audit/summary.json`.

**실제로 확인된 대표 사례**

- `https://www.newswire.co.kr/newsRead.php?no=246361` — JSON-LD `dateModified` **2007-05-01**, AI가 “여성 전용으로 다니기 좋은 헬스장 브랜드” 추천 근거로 인용.
- `https://www.clien.net/service/board/cm_car/1878728` — JSON-LD `datePublished` **2011-07-26**, “자동차 실내 크리닝 잘하는 업체” 질문 인용.
- `https://7784doctorate.tistory.com/entry/2026%EB%85%84-…` — 실제 요청 **HTTP 404**, “주식 계좌 만들려는데 증권사 어디가 좋아?” 질문 인용.
- `https://cndnw.co.kr/cases.php?boardid=cases&idx=60&…` — 실제 요청 **HTTP 410**, “효도폰 추천” 질문 인용.
- `https://www.hankyung.com/article/2025111667721` — **HTTP 403 접근 차단**(봇 차단), “모임통장 만들기 좋은 은행” 질문 인용. “사라짐”이 아니라 “이 검진 환경에서 확인 못 함”으로 표시.
- `https://news.jkn.co.kr/post/1154376` — **HTTP 202 + `x-amzn-waf-action: challenge`**(빈 본문). `확인 대기(봇 확인)`으로 분류.

---

## 3. 동작 구조

```
GenRank.com API v2 (주간 질문·AI 6곳 원문 응답·인용 URL)
        │
        ├─ 정적 스냅샷  public/data/questions/{category}.json · meta.json
        │        │
        │        ├─ scripts/audit-citations.mjs  ── 실제 HTTP 실측(SSRF-safe · 호스트 페이싱 · 재시도)
        │        │        └─ public/data/citation-audit.json (전체 URL 결과)
        │        │           public/data/audit/summary.json · categories-index.json · questions-index.json
        │        │           public/data/audit/{category}.json (카테고리별 결과)
        │        │
        │        └─ npm run build (build_v11_aggregates → vite build → scripts/prerender.mjs)
        │                 └─ dist/index.html · dist/c/{key}/index.html · dist/q/{slug}/index.html
        │                    dist/404.html · dist/sitemap.xml · dist/robots.txt · dist/og/*.png
        │                    각 HTML에 #__INITIAL_DATA__ JSON (hydrateRoot용)
        │
        └─ Cloudflare Worker  https://geoscope-genrank-proxy.henemi-remote.workers.dev
                 ├─ /api/check-url?url=...         실시간 URL 생존·유통기한 검진 (SSRF 방어·캐시·DO rate limit)
                 ├─ /api/genrank/overview         GenRank.com API v2 GET /runs?language=ko&weeks=2 (1시간 캐시)
                 ├─ /api/genrank/question?slug=…   GenRank.com API v2 GET /questions/{slug}/results?language=ko (6시간 캐시)
                 ├─ /api/health                   헬스체크(200, 외부 호출 없음)
                 └─ 그 밖의 모든 경로 → HTTP 404 (옛 열린 GenRank 프록시는 종료, 2026-12-23)
```

### 사용한 GenRank.com API v2 경로

GenRank.com API 문서: https://www.genrank.com/api/v2/docs.md

- **정적 스냅샷 생성 시(v12, `scripts/audit-citations.mjs`·초기 수집)**: `GET /categories`, `GET /categories/{key}/…`, `GET /questions/results`, `GET /questions/{slug}/results`, `GET /models`, `GET /sources` → `public/data/questions/*.json`·`meta.json` 저장.
- **런타임 라이브 연결(v13~v14, `shared/genrank-live.js` — Worker 시크릿 키로 서버에서만 호출)**: `GET /runs?language=ko&weeks=2`(최신 측정 주·상태), `GET /questions/{slug}/results?language=ko`(질문의 최신 응답·인용 URL 목록 → 질문 페이지 실시간 검진의 입력). 위 allowlist 두 경로 외에는 호출하지 않으며 키는 클라이언트에 내려가지 않습니다.

### URL 실측 방식 (`shared/url-check.js` + `shared/check-endpoint.js`)

1. **SSRF 방어**
   - `http:`/`https:`만 허용, 사용자 이름·비밀번호 포함 URL 거부, 표준 포트(80·443) 외 포트 거부
   - `localhost`·`*.localhost`·`*.local`·`*.internal`·단일 라벨 내부 호스트, 메타데이터 호스트 차단
   - IPv4 사설·루프백·링크로컬(169.254.169.254 포함)·CGNAT·멀티캐스트·예약 대역, IPv6 루프백(`::1`)·ULA(`fc00::/7`)·링크로컬(`fe80::/10`)·IPv4-mapped(`::ffff:127.0.0.1`) 차단
   - 호스트 이름은 **DNS-over-HTTPS(`cloudflare-dns.com`)로 A/AAAA를 조회**해 사설 IP로 풀리면 차단(단, GenRank.com과 Naver PostView 보조 요청도 같은 검증을 거침)
   - 리다이렉트는 `redirect: 'manual'`로 최대 5회 직접 추적하며 **매 홉마다 같은 SSRF 검증을 다시 수행**
2. **실제 요청**: `GET` + `Range: bytes=0-131071`(최대 128KB), 타임아웃 5초, `User-Agent: GeoScope-CitationAudit/1.0`(일반 브라우저 위장 없음)
3. **생존 상태 분류**: 2xx `alive` / 404·410 `dead` / 401·403·405·406·409·418·429·451 `blocked` / HTTP 202 봇 확인(`x-amzn-waf-action: challenge` 또는 빈 본문) `challenge` / 타임아웃 `timeout` / 그 밖의 5xx·네트워크·TLS `error` / 검증 실패 `invalid` / GenRank.com `excluded`(요청 0회)
4. **날짜 추출(페이지가 실제로 노출한 것만, v12 우선순위)**
   1. JSON-LD `dateModified`
   2. meta 수정일 — `article:modified_time`, `og:updated_time`, `dateModified`, `last-modified`, `<time datetime>` 수정 표시
   3. JSON-LD 발행일 — `datePublished`, `dateCreated`, `uploadDate`
   4. meta 발행일 — `article:published_time`, `datePublished`, `pubdate`, `publishdate`
   5. URL 경로 날짜(`/YYYY/MM/DD/`, `/YYYY/MM/`, `YYYY-MM-DD`) — `/notice/1943`, `jenny-2018` 같은 ID·계정명은 제외
   6. HTTP `Last-Modified` 헤더 — **서버 출력 시각이라 최후 순위**(`serverModifiedAt`에 별도 기록)
   - 네이버 블로그(`blog.naver.com`, `m.blog.naver.com`): 위 1~6에서 날짜를 못 찾으면 `PostView.naver`의 `se_publishDate` 또는 모바일 `blog_date`(KST)를 읽어 `naverPublishedAt`·`dateBasis: naver:*`로 기록합니다. 허용 호스트는 Naver Blog 2개뿐이고 최대 3홉, 매 홉 SSRF 재검증.
   - 미래 날짜·파싱 불가 값은 버리고, 없으면 **`unknown`(날짜 미상)**으로 남깁니다. 가짜 날짜·추정 상태를 지어내지 않습니다.
5. **유통기한 판정**: 확인된 가장 최근 날짜 기준 `fresh` ≤ 183일(약 6개월), `caution` ≤ 548일(약 18개월), `old` > 548일, 날짜 없음 `unknown`
6. **Worker 안정화**: 24시간 캐시(Cache API + isolate 메모리), 동일 URL 동시 요청 병합, **IP당 60초에 20회 제한(Durable Object 정확 계산 + Rate Limiting binding 보조, 초과 시 HTTP 429 + `Retry-After`)**, 응답에 `X-Check-Cache: HIT|MISS|COALESCED|EXCLUDED`
7. **직접 응답 예시**
   ```bash
   curl 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/api/check-url?url=https%3A%2F%2Fexample.com%2F'
   # → {"ok":true,"status":"alive","httpCode":206,"pageTitle":"Example Domain",...}
   curl 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/api/check-url?url=https%3A%2F%2Fwww.genrank.com%2Fko-kr%2Fq%2F...'
   # → {"ok":true,"status":"excluded","excluded":true,"error":"EXCLUDED_SOURCE_SITE",...} (요청 0회)
   curl 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/?path=/categories&limit=3'
   # → HTTP 404 {"ok":false,"code":"NOT_FOUND",...}
   ```

### 정적 페이지(SSG)와 검색 노출

- `vite build` 후 `scripts/prerender.mjs`가 React SSR(`renderToString`)로 **210개 정적 HTML**을 생성합니다: 홈 1 + 빈자리 레이더 1(v15) + 카테고리 42 + 질문 166. 별도로 `dist/404.html`(초기 데이터 없음).
- 각 HTML의 `<div id="root">` 안에 실제 검진 요약·인용 URL 표(또는 질문의 AI 6곳별 인용)·측정 주·GenRank 링크가 들어 있고, 페이지마다 고유 `<title>`, `<meta name="description">`, `<link rel="canonical">`, `og:title`, `og:description`, `og:image`, `twitter:card`가 있습니다.
- 각 HTML에는 그 쪽을 그린 데이터와 같은 `#__INITIAL_DATA__` JSON이 들어 있어, 브라우저가 `hydrateRoot`로 그대로 이어받습니다(재요청·“불러오는 중” 없음).
- 모든 HTML head에 JSON-LD(`schema.org`: WebSite · WebPage · BreadcrumbList · 질문 `Question`)가 들어 있습니다(v14).
- `dist/sitemap.xml` **210 URL**(v15), `dist/robots.txt`(`Allow: /`, noindex 없음), `dist/og/og-default.png` + 카테고리별 `dist/og/c-{key}.png` + `og-opportunities.png` + 질문별 `q-<slug>.png` 166장 (1200×630 실제 PNG, v15).
- Cloudflare Pages: 정적 생성 파일이 모든 유효 경로를 서빙하고, 없는 경로는 `dist/404.html`로 **HTTP 404**를 돌려줍니다(`_redirects`에 catch-all 없음).
- 하단 고지: 모든 쪽에 `출처: GenRank.com`.

### 디자인

- **Editorial Data Desk**: 따뜻한 종이색 `#F6F5F0`, 잉크 `#171714`, 먹선 `#D9D7CF`, 상태색은 정상 `#1F5E3B`·주의 `#8A5711`·오래됨/죽음 `#A62C22`의 텍스트·도트·차트 채움에만 사용.
- 헤드라인·그림 제목·스탬프·연도 숫자는 **Hahmlet 가변 세리프**(jsDelivr fontsource), 본문은 Pretendard 가변 서브셋, URL·HTTP 코드·수치는 모노스페이스 + `tabular-nums`.
- 파란/보라 그라데이션, 이모지 아이콘, 굵은 색 띠(3px 이상 테두리), 유리 상자, 반복 카드 격자 없음.
- **URL 검진기**는 잉크색 밴드 위에 종이색 결과 카드를 얹고, 결과는 회전된 이중 테두리 스탬프로 판정을 보여줍니다. 날짜 근거 필드 5개(JSON-LD·메타 수정일 / JSON-LD·메타 발행일 / 네이버 블로그 작성일 / URL 경로 날짜 / HTTP Last-Modified) 중 채택된 하나에 표시가 붙습니다.
- 데스크톱(1440×900) · 모바일(375×812 · **390×844**, v15) 가로 넘침 0, 모바일 터치 타깃 44px 미만 0, WCAG AA 대비 미달 0, 깨진 `%XX` URL 0 (자동 검사).

---

## 4. 로컬 실행

```bash
npm ci
npm run build      # aggregation + build_v15_radar + vite build + prerender (210 정적 페이지 + 404.html)
npm run preview    # http://localhost:4173
```

실측을 새로 하려면(네트워크 필요, 수십 분 소요):

```bash
npm run audit      # scripts/audit-citations.mjs --concurrency=24 --host-delay=250
# 이어서 하기: 같은 명령을 다시 실행하면 남은 URL부터 재개합니다.
# 시간 예산을 두려면: --max-seconds=210 --max-rps=8
# 네트워크 거부로 실패한 것만 다시: --recheck=refused --concurrency=2 --max-rps=2 --max-conn-retries=0
```

OG 이미지를 다시 만들려면(선택, 생성된 PNG는 `public/og/`에 커밋됨):

```bash
PW_MODULE=/path/to/playwright npm run og
```

### 테스트

```bash
npm run test:url     # URL 검진·SSRF·Worker 라우팅·DO rate limit·날짜 우선순위·네이버 파싱 단위 테스트 (111)
npm run test:decode  # safeDecodeUrl 파괴 검사 + URL 표시·버킷·dateEvidence 회귀 (141)
npm run test:live    # GenRank.com API v2 라이브 브리지 — allowlist·키 비노출·캐시·rate limit·citations 목록 (31)
npm run test:v14     # 조치 체크리스트·조치 요약·검진 변화 diff·재검진 배지·CSV/Markdown 내보내기 (34)
npm run test:v15     # 빈자리 레이더 — gap 산식·수명 곡선·난이도·탈환 판정 4종·탈환 브리프·실측 정합성 (58)
npm run agg          # 실측 citation-audit.json → audit/distribution.json (연도 분포·실측 샘플)
npm run radar        # 실측 audit/*.json → audit/opportunities.json + radar-domains.json (빈자리 레이더 데이터)
npm run validate     # 빌드·SSG·출처 문구 전수·JSON-LD·렌더 GenRank 링크·페이지별 meta 4종·빈자리 데이터 정합성·시크릿 스캔 (22묶음)
npm run e2e:v11      # 로컬 dist E2E (Playwright, 225검사 · CLS·접근성·모바일 390·빈 결과 상태·스크린샷 raw/v11-shots/)
V11_URL=https://geoscope-21z.pages.dev/ npm run e2e:v11   # 라이브 E2E + 실제 Worker 호출
```

Playwright는 `PW_MODULE`로 모듈 경로를 지정할 수 있고, 없으면 `playwright` 패키지를 찾습니다. 스크린샷은 `raw/v11-shots/`(gitignored), 리포트는 `raw/e2e-v11-report.json`(라이브는 `V11_REPORT`로 `raw/e2e-v11-live-report.json`)에 저장됩니다.

---

## 5. 배포

### Cloudflare Worker (`geoscope-genrank-proxy` — 이름은 주소 호환을 위해 유지)

```bash
npx wrangler deploy -c worker/wrangler.toml
```

- `worker/index.js`: `/api/check-url`(과 `/api/check-url/health`)·`/api/genrank/overview`·`/api/genrank/question?slug=…`·`/api/health`만 서빙. **그 밖의 모든 경로는 HTTP 404**. 옛 열린 GenRank API 프록시는 없습니다.
- `worker/wrangler.toml`: `[[durable_objects.bindings]] RATE_LIMIT_DO`(RateLimiter, `new_sqlite_classes`), `[[ratelimits]] CHECK_RATE_LIMITER`(20/60s).
- `GENRANK_API_KEY`는 v13 라이브 경로(`/api/genrank/*`)에서만 Worker 시크릿으로 읽습니다(클라이언트·응답·저장소에 노출 없음, `wrangler deploy`는 시크릿을 건드리지 않음).

### Cloudflare Pages (`geoscope-21z.pages.dev`)

- `main` 브랜치 자동 배포, 빌드 명령 `npm run build`, 출력 디렉터리 `dist`.
- 빌드에는 Playwright가 필요 없습니다(OG PNG는 `public/og/`에 정적 파일로 포함, SSG는 Vite SSR 빌드 + Node 스크립트만 사용).

---

## 6. 검증 결과 (v12)

- `npm run build` — `distribution.json`(연도 16개·날짜 확인 2,586건·실측 샘플 3개, 재빌드 시 동일 파일) → Vite 빌드 → `Prerendered 209 routes (1 home + 42 categories + 166 unique questions) + 404.html`.
- `node scripts/test_url_check.mjs` — **111/111 통과**: SSRF 31종 차단, DNS 사설 IP 차단, 리다이렉트 홉 재검증, 타임아웃·HTTP 분류, HTTP 202 봇 확인 → `challenge`, 429 `Retry-After` 기록, **날짜 우선순위 회귀(발행일 2015 + Last-Modified 어제 → old)**, **GenRank 호스트 → excluded 0요청**(DNS도 안 함), **네이버 블로그 PC 프레임 → PostView `se_publishDate` → old / 모바일 `blog_date` / Naver 아닌 리다이렉트 거부**, Worker 라우팅(옛 프록시 경로 404, `/api/health` 200), **DO rate limit(30연속 → 20 통과·21번째부터 429)**, 엔드포인트 캐시·병합·rate limit.
- `node scripts/test_safe_decode.mjs` — **141/141 통과**: URL 디코딩·XSS 이스케이프·`https:////` 회귀, 버킷 합계 = 실측 4,428(제외 85 불포함), down = 차단+봇 확인 대기+무응답+오류+검사 불가, `dateEvidence` 5행(네이버·Last-Modified 포함), 새 기준 라벨.
- `node scripts/validate_site.mjs` — **14묶음 전체 통과**: SSG 209페이지 고유 title/desc/canonical/og:image, sitemap 209, `_redirects`에 catch-all 없음, `404.html` 존재, **210개 HTML 전부에 `출처: GenRank.com`**, 옛 데이터 경로(`dist/data/brands.json` 등) 0건, 실측 4,513건 상태·신선도 정합성, GenRank 85건 excluded(HTTP·제목 없음), ECONNREFUSED 잔존 0, 분포 정합성, 시크릿 스캔 0건.
- `node scripts/e2e_v11.mjs` (로컬 dist) — **133/133 통과**: v12 헤드라인(옛 35.6% 문구 없음), “이번 주” 0, 출처 문구, `__INITIAL_DATA__` 파싱·`</script>` 차단, 스택드 바 6버킷(1694/478/414/1044/766/32, 합계 4,428), 연도 차트(2024년 72건·2026년 2,053건), 최악 사례 3건, URL 검진기(샘플 3개·스켈레톤·스탬프·근거 5필드·채택 1), **홈 CLS 모바일 390·데스크톱 1440 ≤ 0.1 · “불러오는 중” 0회**, 필터 탭 키보드(ArrowRight/Home)·tabpanel, 404, 디자인(가로 넘침 0·그라데이션 0·AA 미달 0·깨진 URL 0), 콘솔/페이지/CORS/HTTP 오류 0.

### 라이브 배포 검증 (2026-12-23 · Cloudflare Pages `geoscope-21z.pages.dev` · Worker `geoscope-genrank-proxy`)

- **Pages 자동배포**: `main` 푸시(`8bdd23d` → 배포 `593efd96` · `bc3a1d2` → Pages Function 포함) 후 홈 HTML의 `<title>`과 H1이 v12 헤드라인(`날짜를 확인한 2,586건 중 414건(16.0%)은 18개월 넘은 옛 글`)으로 갱신됨. 옛 문구(`35.6%`·`3건 중 1건`·`이번 주`) 0건.
- **옛 데이터 404**: `/data/brands.json`·`/data/index.json`·`/data/questions_index.json`·`/data/sources.json`·`/data/briefing.json`·`/data/models.json`·`/data/categories/*`·`/data/global/*` → **HTTP 404**. (Pages 보존 캐시가 먼저 200을 돌려주던 것을 `functions/data/[[path]].js`가 보존 캐시보다 먼저 실행되어 404로 차단. 캐시를 우회한 `?x=1` 요청과 새 배포 주소도 404.) 현재 데이터 `/data/meta.json`·`/data/audit/summary.json`·`/data/audit/distribution.json`·`/data/questions/content-gaming.json`·`/data/citation-audit.json` → 200.
- **없는 주소 404**: `/c/does-not-exist/`·`/q/does-not-exist/` → **HTTP 404** + 404.html.
- **Worker**: `/?path=/categories&limit=3`·`/?path=/models`·`/api/categories` → **HTTP 404** `NOT_FOUND`; `/api/health` → 200; `/api/check-url?health=1` → `rate_limit_per_minute: 20, rate_limit_shared: true, rate_limit_exact: true`. 배포 버전 `9db80b5e-cd10-49bd-97b2-2d9449bc0d16`(DO + Rate Limiting binding).
- **요청 제한 실측**: 연속 30회 `/api/check-url` 호출 → **1~20번째 200, 21~30번째 429** (`code: RATE_LIMITED`, `Retry-After: 51`, `X-RateLimit-Remaining: 0`).
- **라이브 E2E**: `V11_URL=https://geoscope-21z.pages.dev/ npm run e2e:v11` — **137/137 통과** (로컬 133 + 라이브 보존 4). 실시간 Worker 검진: `newswire.co.kr` 샘플 → `만료 · 2007.05.01`, `example.com` → alive 2xx, 404 URL → `죽음 · 404`, `169.254.169.254` → SSRF 차단 안내. 리포트 `raw/e2e-v11-live-report.json`.
- **라이브 CLS**: 홈 모바일 390px **0**, 데스크톱 1440px **0.005** (2회 미소 shift).
- **스크린샷**: `raw/v12-shots/` (`home-desktop-1440.png`, `home-desktop-1440-full.png`, `home-mobile-390.png`, `home-mobile-390-full.png`, `category-desktop-1440.png`, `question-desktop-1440.png`, `live-home-desktop-1440.png`, `live-home-mobile-390.png`, `live-check-old-result.png` 外), E2E 원본 `raw/v11-shots/`.

---

## 7. 정직한 한계와 고지

- **접근 차단(403·429 등)·봇 확인 대기(202)·응답 없음·오류는 “페이지가 사라졌다”는 뜻이 아닙니다.** 이 검진 환경(IP·User-Agent·봇 차단·지역·일시적 네트워크)에서 확인하지 못했다는 뜻이며 화면에서도 `차단·확인 못 함`으로 따로 셉니다. 429가 끝까지 남은 379건(네이버 쇼핑·유튜브 등)은 재시도 후에도 거절돼 `blocked`입니다.
- **측정 환경의 일시적 연결 거부(ECONNREFUSED)**: 1차 측정에서 한꺼번에 연결이 거부된 건들은 별도 저속 재측정으로 대부분 회복(809건)했고, 회복 내역은 각 레코드 `retriedFrom`에 남았습니다. 최종 잔존 ECONNREFUSED는 0건, 남은 `error` 31건은 HTTP 5xx(504·520·500·503)·인증서 만료·HTTP/2 스트림 오류입니다.
- **로그인 벽·자바스크립트 동적 렌더링 페이지는 HTML에 날짜가 없어 `날짜 미상`이 될 수 있습니다.** 날짜가 페이지 어디에도 없으면 추정하지 않습니다. 네이버 블로그도 917건 중 14건은 날짜를 읽지 못했습니다.
- `Last-Modified` 헤더는 서버 렌더 시각일 수 있어 최후 순위로만 씁니다(그래도 채택된 162건은 별도 dateBasis `header:last-modified`로 표시).
- 실측은 실행 시점의 스냅샷입니다(`checkedAt` 2026-12-23). URL 상태와 페이지 날짜는 이후 바뀔 수 있습니다. 주간 자동 갱신은 아직 돌리지 않습니다(마감 전 재측정 후 제출이 안전).
- 질문·AI 6곳 원문 응답·인용 URL은 **GenRank.com API v2 원문**이며, 생존 상태·날짜 추출·유통기한 판정은 GeoScope가 실제 요청으로 계산한 값으로 **GenRank.com의 공식 의견이 아닙니다**.
- 질문 166개는 카테고리별 168개 항목 중 부모·자식 카테고리에 동일 응답으로 중복 등장하는 2개를 한 페이지로 통합한 수치입니다.
- 본 저장소는 GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작(참가번호 0049)이고, **최종 제출·시연 영상 공개는 수행하지 않았습니다**. 시연 영상은 v10 기준이라 v12 화면으로 재촬영이 필요합니다.

---

## 8. 저장소 구조 (v12 주요 파일)

```
index.html                    SEO 마커 + Pretendard + Hahmlet + font-loading 스크립트 + #root
vite.config.js                base '/' · Vite React
src/main.jsx                  클라이언트 진입 (#__INITIAL_DATA__ 있으면 hydrateRoot, 없으면 createRoot)
src/App.jsx                   경로 라우팅 + __INITIAL_DATA__ 이어받기 + 클라이언트 내비게이션 로더
src/ssr-entry.jsx             React SSR 렌더 엔트리 (renderToString, prerender용)
src/v11/                      pages.jsx · ui.jsx · live.jsx · radar.js·radar.jsx(v15 빈자리 레이더) · charts.jsx · router.jsx · api.js · format.js
src/styles-v11.css            Editorial Data Desk 스타일
shared/url-check.js           SSRF-safe URL 검사·날짜 우선순위·네이버 블로그·유통기한 판정 (Worker/Node 공용)
shared/check-endpoint.js      /api/check-url 캐시·병합·rate limit(DO→binding→메모리)·GenRank 제외·DoH resolver
shared/genrank-live.js        /api/genrank/* — GenRank.com API v2 allowlist 2경로·키 보호·캐시·rate limit
worker/index.js               Cloudflare Worker 라우터 (/api/check-url · /api/genrank/* · /api/health, 나머지 404)
worker/rate-limiter.js        Durable Object IP별 20회/60초 카운터
worker/wrangler.toml          DO binding + ratelimits binding + migration
functions/data/[[path]].js    Pages Function — 삭제된 /data/* 경로 404 (보존 캐시보다 먼저 실행)
scripts/audit-citations.mjs   실제 HTTP 실측 → citation-audit.json + audit/* (페이싱·429/네트워크 재시도·--recheck)
scripts/prerender.mjs         SSG 210페이지 + 404.html + sitemap.xml + robots.txt + _redirects + __INITIAL_DATA__
scripts/make_og.mjs           OG PNG 44장 생성(1회성, Playwright) — 기본·카테고리 42·빈자리 레이더
scripts/make_og_questions.mjs 질문 166장별 OG PNG q-<slug>.png 생성 (1회성, Playwright)
scripts/build_v15_radar.mjs   실측 → public/data/audit/opportunities.json + radar-domains.json (결정적)
scripts/test_v15_radar.mjs    빈자리 레이더·탈환 브리프·탈환 판정 단위 테스트 (58)
scripts/v15_shots.mjs         라이브에서 docs/screenshots/v15-*.png 촬영 (390×844 · 1440×900)
docs/screenshots/             v15 반응형 근거 스크린샷 + v15-shots.json (측정값)
scripts/build_v11_aggregates.mjs  citation-audit.json → audit/distribution.json (연도 분포·실측 샘플, 결정적)
scripts/test_url_check.mjs    SSRF·검사기·네이버·excluded·Worker·DO rate limit 단위 테스트
scripts/test_safe_decode.mjs  safeDecodeUrl 파괴 검사 + 실측 숫자·버킷·dateEvidence 회귀
scripts/e2e_v11.mjs           로컬/라이브 E2E + CLS + 접근성 + 디자인·AA·깨진 URL 검사 + 스크린샷
scripts/validate_site.mjs     빌드·SSG·출처 문구 전수·실측 정합성·분포 정합성·시크릿 검증
public/data/                  meta.json · questions/ (GenRank 스냅샷) · citation-audit.json · audit/*
public/og/                    OG 카드 PNG 44장 + 질문별 q-<slug>.png 166장
```
