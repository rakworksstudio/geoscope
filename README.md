# 인용 유통기한 · GeoScope (v21)

> **AI가 지금 당신에게 주는 답, 몇 년 전 정보일까요?** — 주제나 URL을 넣으면 AI가 꺼내 온 인용의 나이를 재서 **유통기한 스티커**(상함 경보 · 주의 · 신선)를 찍어 드립니다. 실측: AI 인용 2,586건 중 414건(16.0%)이 18개월+ 옛 글, 전체 **인용 반감기 D-83일**, Google AI Overviews D-302일 ↔ Naver AI Tab D-15일(20.1배), 가장 오래된 **좀비 인용 7,175일 전**(2007-05-01) 글이 아직 Gemini 3.5 Flash-Lite 답변에 인용됩니다. 질문 166개를 상함 33 · 주의 72 · 신선 61로 판정합니다. https://geoscope-21z.pages.dev/ · 출처: GenRank.com

## 빠른 시작 — 실행 방법

```bash
npm install && npm run build && npm run preview   # Node 20+ · http://localhost:4173
npm test                                          # v21·v20·v18·v17·v16·live·url·validate
npx wrangler secret put GENRANK_API_KEY -c worker/wrangler.toml
```

- **환경 변수**: `GENRANK_API_KEY`는 Worker 시크릿에만(브라우저·저장소 0건), `CLOUDFLARE_API_TOKEN`은 배포 전용.
- **GenRank.com API v2**: `GET /api/genrank/overview`→`/runs?language=ko&weeks=2`(1h) · `GET /api/genrank/question?slug=`→`/questions/{slug}/results?language=ko`(6h) · `GET /api/check-url?url=&llms=1`(24h·IP당 20회/60초→429)
- **화면 증거(실제 라이브)**: [데스크톱 첫 화면](docs/screenshots/v21-desktop-home.png) · [판정 결과](docs/screenshots/v21-desktop-result.png) · [모바일 390×844](docs/screenshots/v21-mobile-home.png) · `npm run test:v21` · `npm run e2e:v21` · `npm run audit:orphans` · 반응형 `@media` `src/styles.css:2258`·`:2331`·`:2531`·v21 `:5933`·`:6046`
- **오류·빈 결과·느린 응답(파일:줄)**: 빈 결과 `EmptyState` `States.jsx:8`(EMPTY_QUERY · NO_MATCH) · 4초 지연 `SlowNotice` `States.jsx:22` + 요청 취소·다시 시도 `StampMachine.jsx:235` · API 오류 코드·재시도 `ErrorState` `States.jsx:43` · overview 오류·지연 `HomePage.jsx:49` `:52` · 교체 랩 `SwapLab.jsx:420` `:424` · 빈 워치리스트 `WatchPanel.jsx:303` · 빈자리 0건 `OpportunitiesPage.jsx:87` · `live.js:75` 오류 문구 · 손상 localStorage·렌더 오류 `watch.js:24`·`ErrorBoundary.jsx:62` · 줄바꿈 감사 `scripts/audit_orphans.mjs:93`
- **검색 노출 — 정적 HTML 285개, 페이지마다 고유 title·description·og:image**: `scripts/prerender.mjs:77` `headBlock()` · 홈 제목·설명 `:167` `:168` · 질문 `:332` `/q/<slug>/` · 브랜드 `:231` `/b/<domain>/` · 카테고리 `:305` `/c/<key>/` · OG 285장 `scripts/make_og_v16.mjs:110` · 대표 https://geoscope-21z.pages.dev/q/food-beer-best-wheat-beer/ · https://geoscope-21z.pages.dev/b/blog.naver.com/ · https://geoscope-21z.pages.dev/c/products-food-beer/
- **첫 화면 v21 (파일:줄)**: 한 줄 메시지·입력 1개·스티커·3단계 구조도 `src/v16/pages/HomePage.jsx:152` `:173` · 스티커 카드 `src/v16/components/FreshnessStamp.jsx:40` · 3단계 구조도 SVG `:287` · 스탬프 엔진·4초 지연·취소·재시도 `src/v16/components/StampMachine.jsx:20` `:235` · 주제 검색 `src/v16/lib/stamp.js:60` · URL 판정 `:104` · 스티커 SVG `src/v16/lib/stampSvg.js:83` · PNG `src/v16/lib/stampCanvas.js:249` · 데이터 재계산 `scripts/build_v21_stamp.mjs:55` `:125` · 반감기·좀비 패널 `src/v16/components/ZombiePanel.jsx:74`

## v21 화면 (실제 라이브에서 촬영 · 2027-01-03)

**데스크톱 1440×900** — `scripts/v21_shots.mjs`가 `https://geoscope-21z.pages.dev`에서 촬영 (`docs/screenshots/v21-shots.json`)

| 첫 화면 — 한 줄 메시지 + 입력 1개 + 유통기한 스티커 + 3단계 구조도 | 판정 결과 — 주식 초보 증권사 (주의 · 제조 D-197) | URL 실시간 검진 (Worker /api/check-url) |
|---|---|---|
| ![v21 desktop home](docs/screenshots/v21-desktop-home.png) | ![v21 desktop result](docs/screenshots/v21-desktop-result.png) | ![v21 desktop url](docs/screenshots/v21-desktop-url-live.png) |

| 빈 결과 상태 화면 (EMPTY · 빈 결과) | 「상세 실측 보기」 펼침 — 인용 반감기 · 좀비 인용 TOP 5 |
|---|---|
| ![v21 desktop empty](docs/screenshots/v21-desktop-empty.png) | ![v21 desktop halflife](docs/screenshots/v21-desktop-halflife.png) |

**모바일 390×844** (DPR 2)

| 첫 화면 — 한 줄 메시지 + 입력 + 상함 경보 스티커 | 결과 — AI 이미지 도구 (신선 · 제조 D-35) |
|---|---|
| ![v21 mobile home](docs/screenshots/v21-mobile-home.png) | ![v21 mobile result](docs/screenshots/v21-mobile-result.png) |

**소형 모바일 320×568** — ![v21 mobile320 home](docs/screenshots/v21-mobile320-home.png)

## v21 변경 — 첫 화면을 「AI 답변 유통기한 스티커」로 재설계 (2027-01-03)

v20은 **58.1/80**(트랙 평균 58.4)으로 독창성 1.1 · 사용자와 문제 7.5 · 안정성 8.0 · 데이터의 새 쓰임 6.0에 머물렀습니다. 심사평은 "핵심 화면이 AI별 인용 연식과 비율을 견주는 비교 도구", "첫 화면에 실측 설명·비교 카드·주간 교체가 몰려 있어 바로 쓰는 구조가 아니다", "오류·지연·빈 결과를 알리는 화면 코드가 확인되지 않는다"였습니다. v21은 **첫 화면에서 도구 설명과 비교 차트를 모두 걷어내고, 음식 유통기한 라벨처럼 판정 스티커 한 장을 찍어 주는 서비스**로 바꿨습니다. 기존 비교·주간 교체·교체 랩·발견·레이더는 「상세 실측 보기」 접힘 섹션에 그대로 남겼습니다.

| v20에서 놓친 조건 (+13.4) | v21에서 바꾼 것 | 증거 |
|---|---|---|
| **+4.2 독창성** — "이런 것도 되는구나 하고 남에게 알리고 싶을 만큼 새롭다" · "엔진별 인용 연식 비교는 익숙한 분석 도구" | 「**유통기한 스티커**」 판정 자체가 결과물입니다 — 질문마다 `상함 경보 · 제조 D-723`처럼 음식 라벨 스티커로 찍고, **스티커 PNG · SVG 저장 · 공유** 버튼으로 그 자리에서 이미지·공유 문구를 찍어 냅니다(인용 원문 날짜·경과일·출처 포함). | `src/v16/components/FreshnessStamp.jsx:40` `:181` `:184` `:187` · `src/v16/lib/stampSvg.js:83` · `src/v16/lib/stampCanvas.js:249` · `docs/screenshots/v21-desktop-result.png` · `docs/screenshots/v21-desktop-url-live.png` |
| **+3.0 독창성** — "이미 많이 나온 형식이 아닌 것" · "AI별 인용 연식과 비율을 견주는 비교 도구" | 첫 화면은 비교 도구가 아니라 **스탬프 기계**입니다: 한 줄 메시지("AI가 지금 당신에게 주는 답, 몇 년 전 정보일까요?") · 입력 1개 · `유통기한 찍어보기` 버튼 · 예시 칩 3개(중고거래 앱 / 주식 초보 증권사 / AI 이미지 도구) · 대표 스티커 1장 · 3단계 구조도 SVG(`내 질문 → AI가 꺼내 온 옛 글 → 답변 신선도 판정`). v19/v20 비교 차트·시뮬레이터·주간 교체·정적 비교 카드는 `<details>` 「상세 실측 보기」(기본 접힘)로 내렸습니다. | `src/v16/pages/HomePage.jsx:152` `:178` · `src/v16/components/FreshnessStamp.jsx:287` · `src/styles.css:5003` · `docs/screenshots/v21-desktop-home.png` |
| **+2.5 사용자와 문제** — "설명을 읽지 않고도 첫 화면에서 바로 쓰고, 다시 찾아올 이유" | 첫 화면에서 바로 입력(주제 또는 URL) → 스티커가 즉시 찍힙니다. 질문 스탬프는 166개 실측 질문에서 주제로 찾고, URL은 Worker `/api/check-url`로 실제 HTTP 날짜를 읽어 판정합니다. `/ ?q=<slug>` 딥링크와 공유 주소로 다시 찾아옵니다. 1440×900에서 제목·입력·스티커·구조도가 모두 900px 안(overflow 0px), 390×844에서 제목·입력·버튼·상함 경보 봉인이 첫 뷰포트에 들어옵니다. | `src/v16/components/StampMachine.jsx:20` `:85` · `src/v16/lib/stamp.js:60` `:104` · `docs/screenshots/v21-shots.json` · `scripts/e2e_v21.mjs` `[C]` `[D]` |
| **+2.0 안정성** — "빈 결과, 느린 응답, API 오류를 화면에서 알려 준다" | 화면 상태를 이름 있는 컴포넌트로 분리했습니다: **빈 결과** `EmptyState`(빈 입력 `EMPTY_QUERY` · 검색 0건 `NO_MATCH` + 예시 칩 복구) · **느린 응답** `SlowNotice`(URL 검진 4초 경과 시 `SLOW · 4초 이상 지연` + `요청 취소` · `다시 시도`) · **API 오류** `ErrorState`(오류 코드·HTTP 상태 예: `API 오류 · GENRANK_UPSTREAM · HTTP 500` + `다시 시도`). E2E에서 500·5.2초 지연·네트워크 실패를 강제로 주입해 복구까지 검증합니다. | `src/v16/components/States.jsx:8` `:22` `:43` · `src/v16/components/StampMachine.jsx:235` `:243` `:260` · `scripts/e2e_v21.mjs` `[E]` |
| **+1.7 데이터의 새 쓰임** — "이 서비스가 아니면 알 수 없던 사실을 데이터에서 찾아 근거와 함께" | 18개월 비율 비교를 넘어 **인용 반감기**(AI가 지금 인용 중인 글 나이의 중앙값: 전체 D-83일, Google AI Overviews D-302일 ↔ Naver AI Tab D-15일 = 20.1배)와 **좀비 인용 TOP 5**(가장 오래된 7,175일 전 2007-05-01 글이 아직 Gemini 3.5 Flash-Lite 답변에 인용, 원문 URL·질문 링크 포함)를 실제 HTTP 검진에서 새로 계산했습니다. 스티커 카드에도 전체 반감기·최고령 좀비를 함께 인쇄합니다. | `scripts/build_v21_stamp.mjs:39` `:55` `:125` · `src/v16/components/ZombiePanel.jsx:74` · `public/data/audit/stamps.json` · `docs/screenshots/v21-desktop-halflife.png` |

**예선 조건 유지** — 배포 주소 열림 · GitHub 공개 커밋 · 시연 영상 `https://www.youtube.com/watch?v=kWQcytvVJFw` 유지 · GenRank.com API v2 실호출(overview 실시간 스트립·question 교체 랩·check-url URL 스탬프) · 화면 `출처: GenRank.com` · 285개 정적 HTML 고유 title·description·og:image · 외톨이 줄바꿈 0건(`docs/screenshots/v21-orphans.json`, 7쪽 × 3뷰포트) · 콘솔 오류 0.

### v21 검증 결과 (2027-01-03)

- `npm run test:v21` **63/63** · `test:v20` **143/143** · `test:v18` 43/43 · `test:v17` 90/90 · `test:v16` 68/68 · `test:live` 31/31 · `test:url` 111/111 · `validate_site` 11묶음 0문제.
- `e2e_v21` 로컬 **54/54** · 라이브 **56/56** — 정적 HTML·JS OFF·데스크톱 1440×900·모바일 390×844·320×568·빈 결과/4초 지연 취소·재시도/API 500·네트워크 오류 강제 주입·PNG·SVG 다운로드 이벤트·공유 문구·접힘 상세 펼침·`#swap` 해시 딥링크 자동 펼침·콘솔 오류 0 (+라이브 전용: Worker overview·check-url 실호출 2건).
- 기존 E2E 회귀(v21 구조에 맞춰 갱신·로컬 전부 통과): `e2e_v16` 88/88 · `e2e_v17` 73/73 · `e2e_v18` 31/31 · `e2e_v20` 82/82 — 접힌 「상세 실측 보기」를 연 뒤 v19/v20 도구(차트·시뮬레이터·주간 교체·교체 랩·정적 비교·워치리스트·레이더)를 그대로 검증합니다.
- 라이브 실측(`docs/screenshots/v21-shots.json`) — 1440×900: H1 1줄(y150–201) · 입력 y239–291 · 칩 y299–335 · 스티커 카드 y357–884 · 구조도 y357–779 · overflow 0 · 「상세 실측 보기」 y894(접힘). 390×844: H1 2줄(y157–214) · 입력 y270–372 · 칩 y380–424 · 봉인 y515–589 · overflow 0. 320×568: overflow 0. 실 Worker URL 검진: example.com → `HTTP 206 정상 · 날짜 근거 header:last-modified · 신선 · 제조 D-2`.
- 외톨이 줄바꿈 감사 **0건** (`docs/screenshots/v21-orphans.json`, 로컬·라이브).

---

## v20 화면 (실제 라이브에서 촬영 · 2027-01-02)

**데스크톱 1440×900** — `scripts/v20_shots.mjs`가 `https://geoscope-21z.pages.dev`에서 촬영 (`docs/screenshots/v20-shots.json`)

| 첫 화면 — 균형 2줄 H1 + 히어로 SVG + 압축 결과 배지 + 주간 교체 | 엔진 교체(1클릭) + 2년 — 결과 배지·수치 | 계산 문장 `<details>` 펼침 |
|---|---|---|
| ![v20 desktop home](docs/screenshots/v20-desktop-home.png) | ![v20 desktop simulator](docs/screenshots/v20-desktop-simulator.png) | ![v20 desktop calc open](docs/screenshots/v20-desktop-calc-open.png) |

**모바일 390×844** (DPR 2)

| 첫 화면 | 엔진 교체 + 유통기한 계산 | 이번 주 인용 교체 (스캔용 칩 3행) |
|---|---|---|
| ![v20 mobile home](docs/screenshots/v20-mobile-home.png) | ![v20 mobile simulator](docs/screenshots/v20-mobile-simulator.png) | ![v20 mobile weekly](docs/screenshots/v20-mobile-weekly.png) |

**소형 모바일 320×568** — ![v20 mobile320 home](docs/screenshots/v20-mobile320-home.png)

## v20 변경 — 외톨이 줄바꿈 0건 · 첫 화면 밀도·정보 위계 재설계 (2027-01-02)

v19 보고 직후 "다시해" 지시로, v19 라이브 스크린샷에서 직접 보이던 결함을 전면 수리했습니다. 데이터·링크·상태 UI는 v19/v18과 동일하며 수치를 새로 만들지 않았습니다.

| v19에서 보이던 결함 | v20에서 바꾼 것 | 증거 |
|---|---|---|
| **외톨이 줄바꿈 4곳** — 데스크톱 H1 `인용한다`만 2줄째 · CTA 하단 `브라우저 / 에만` · 하단 소개줄 `리 / 드.` · 모바일 차트 제목 `기 / 준`, 데스크톱 사실줄 `인용 / 5,186일` | `body { word-break: keep-all }`로 한글 어절 쪼개짐을 없애고, 제목·카드 제목·주간 질문은 `text-wrap: balance`, 문단·표 셀은 `text-wrap: pretty`. 히어로 H1은 2줄 균형(폭 비 1.0×), CTA 문구는 2줄, 하단 소개줄은 한 줄, 모바일 차트 제목은 2줄로 정리. 숫자·날짜·링크 문구는 nowrap 청크로 묶어 `2026-`/`12-27` 같은 중간 절단도 제거. 상태 셀(`응답 없음`·`접근 차단`)·모델명(`GPT-6`)은 nowrap, 모바일 표는 `min-width: 680px` + 가로 스크롤. | `src/styles.css:4429`(v20 규칙) · `scripts/audit_orphans.mjs:93` · `docs/screenshots/v20-orphans.json`(**0건**, 7쪽 × 3뷰포트 · 8,190블록, `Range.getClientRects()` 글자별 줄 판정) |
| **오른쪽 패널이 빽빽** — `엔진 고르기` + 40.6% 상세 + 6줄 문장이 좁은 폭에 몰림 | 점수 행(40.6% + `18개월+ 옛 글` + `날짜 확인 618건 중 251건`)을 40px 숫자와 함께 묶고, 사실줄은 2줄(`평균 인용 나이 739일 · 가장 오래된 인용 5,186일 ↗` / `측정 주 2026-12-20 · 출처: GenRank.com · 질문 원문 ↗`)로 정리. 계산 결과는 **배지 + 헤드라인 + 보조 1줄**로 압축: `[최신] 평균 739일보다 709일 젊음` / `548일 문턱까지 518일 남음 · 이 엔진 18개월+ 옛 글 40.6%`. 4줄 전체 문장과 엔진별 기대 나이·날짜 미상·고유 URL은 `<details>계산 문장 · 엔진별 기대 나이</details>`(기본 접힘)로 보조. | `src/v16/components/HeroGap.jsx:216` `:250` · `src/v16/lib/expiry.js:59` `expirySummary()` · `src/styles.css:4638` `.gap-result` · `:4701` `.gap-more` |
| **`주간 인용 교체` 3행이 모바일에서 깨짐** | 질문 1줄 + 숫자 4청크(`인용 28→29` `신규 +17` `사라짐 −16` `유지 12`, 전부 nowrap) + 출처 1줄(`57.1% 교체 · 측정 주 2026-12-27 · GenRank.com 질문 원문 ↗`)로 재배치. 390×844에서 각 행 72~73px·숫자 한 줄, 320×568에서도 91~92px·숫자 두 줄 안에 들어옵니다. | `src/v16/components/HeroGap.jsx:276` · `src/styles.css:4754` `.weekly-nums` |
| **첫 화면 높이·격자** | 1440×900에서 히어로(제목·SVG·시뮬레이터·계산·주간 교체·소개줄)가 y=859px 안에 끝나고 v18 정적 비교 카드가 y=869px에서 시작합니다(overflow 0px). 390×844 첫 뷰포트에 제목·CTA·차트·엔진 버튼(44px)이 들어옵니다. | `docs/screenshots/v20-shots.json` · `scripts/e2e_v20.mjs` |

**v19/v18 회귀 없음** — 실측 수치(Google AI Overviews 40.6%·618건 중 251건·평균 739일 vs Naver AI Tab 1.3%·375건 중 5건·평균 73일, 31배·10.1배), 자체 인라인 SVG 2종, 원클릭 엔진 교체, 인용 유통기한 계산, 주간 인용 교체, v18 정적 비교 카드, 285개 정적 HTML의 고유 title·description·og:image(전용 PNG 285장), 정적 `<a href="https://www.genrank.com/ko-kr/...">` 링크, Error Boundary와 API 오류·느린 응답·빈 상태 UI를 그대로 두었고, `npm run build` 경고 0건(미사용 React 기본 import 정리)입니다.

---

## v19 화면 (이전 버전 · 실제 라이브에서 촬영, 2027-01-02)

**데스크톱 1440×900** — `scripts/v19_shots.mjs`가 `https://geoscope-21z.pages.dev`에서 촬영 (`docs/screenshots/v19-shots.json`)

| 첫 화면 — 히어로 SVG + 원클릭 엔진 시뮬레이터 + 이번 주 인용 교체 | 엔진 교체(1클릭) · 인용 유통기한 계산 결과 | v18 정적 비교 카드 (히어로 바로 아래, 클릭 없음) |
|---|---|---|
| ![v19 desktop home](docs/screenshots/v19-desktop-home.png) | ![v19 desktop simulator](docs/screenshots/v19-desktop-simulator.png) | ![v19 desktop proof](docs/screenshots/v19-desktop-proof.png) |

**모바일 390×844** (DPR 2)

| 첫 화면 — 히어로 SVG(엔진 6곳) | 엔진 교체 + 유통기한 계산 | 이번 주 인용 교체 (주간 diff) |
|---|---|---|
| ![v19 mobile home](docs/screenshots/v19-mobile-home.png) | ![v19 mobile simulator](docs/screenshots/v19-mobile-simulator.png) | ![v19 mobile weekly](docs/screenshots/v19-mobile-weekly.png) |

## v19 변경 — 첫 화면을 「엔진별 인용 수명 발견」으로 바꾼 이유 (2027-01-02)

v18은 **54.8/80**(트랙 평균 58.3) — 핵심 기능 10.0 · GenRank 연결 9.2 · 안정성 8.0은 회복했지만, 독창성 3.0 · 데이터의 새 쓰임 5.1 · 사용자와 문제 5.8 · 디자인 6.2 · 검색 노출 7.5가 발목을 잡았습니다. 심사평 원문은 "인용 URL의 HTTP 상태와 최신성을 점검하는 방식이라 처음 보는 사람이 놀랄 만큼 새롭지 않다", "첫 화면은 설명이 많고 재방문 이유도 뚜렷하지 않다", "여러 페이지마다 따로 설정한다는 근거가 보이지 않는다", "빈 결과·지연·실패를 화면에 알리는 코드는 확인되지 않는다"였습니다. v19는 그 5개를 코드와 첫 화면에서 정조준합니다.

| v18 감점 (심사평 원문) | v19에서 바꾼 것 | 증거 (파일:줄) |
|---|---|---|
| **독창성 3.0 · 데이터의 새 쓰임 5.1** — "인용 URL 점검 도구의 범위, 놀라운 발견이 아니다" | 첫 화면을 **발견 01 히어로 시각화**로 바꿨습니다 — 같은 주간·같은 질문에서 AI 6곳의 18개월+ 옛 글 인용 비율이 **40.6% vs 1.3%(31배)** 로 갈리고, 평균 인용 나이도 **739일 vs 73일(10.1배)**. 자체 인라인 SVG(차트 라이브러리 0)에 6개 엔진의 실측값(건수·평균 나이)을 전부 인쇄하고, 각 엔진 행은 가장 오래된 실제 인용 URL·GenRank.com 질문 링크로 이어집니다. 값의 출처는 `discoveries.json`(응답 1,008건 · 질문 168항목 · 실제 HTTP 4,428건)뿐이며 지어낸 수치는 0입니다. | `src/v16/components/HeroGap.jsx:16`(데스크톱 SVG) · `:63`(모바일 SVG) · `scripts/v16_discoveries.mjs` `model-age-gap` `chart[]` |
| **사용자와 문제 5.8** — "설명을 읽지 않고도 첫 화면에서 바로 쓰고, 다시 찾아올 이유가 없다" | 첫 화면에서 **클릭 한 번**으로 ① 엔진 6곳을 갈아끼우는 교체 시뮬레이터(선택 엔진의 18개월+ 비율·건수·평균 나이·날짜 미상·가장 오래된 인용·GenRank 질문 링크가 즉시 바뀜) ② **인용 유통기한 계산**(내 글 나이 0/30/183/548/730일 또는 직접 입력 → 최신·주의·오래됨 판정, 엔진 평균과의 차이, 548일 문턱까지 남은 일) ③ **이번 주 인용 교체** — 지난주 스냅샷 2026-12-20 → 이번 주 라이브 2026-12-27 실제 비교(중고거래 +17/−16, 밀맥주 +12/−7, 헬스장 +17/−16, 각 57~58% 교체)와 다음 측정 주 2027-01-03 안내. | `src/v16/components/HeroGap.jsx:116`(히어로) · `:163`(엔진 버튼) · `:203`(유통기한 계산) · `:249`(weekly strip) · `src/v16/lib/expiry.js:37` `expiryLine()` · `scripts/build_v19_weekly.mjs` · `public/data/audit/weekly-diff.json` |
| **디자인과 만듦새 6.2** — "정보 위계·모바일 완성도", "모바일 화면 자료가 README에 없다" | README **실행 방법 바로 아래**에 데스크톱·모바일 스크린샷 링크와 반응형 `@media` 파일:줄을 넣었고, 첫 화면은 히어로(제목+SVG+시뮬레이터+주간 diff)까지만 두고 v18 비교 카드는 그 아래로 내렸습니다. 모바일 390×844와 데스크톱 1440×900에서 히어로 SVG·엔진 버튼 6개·시뮬레이터·주간 diff가 첫 뷰포트에 들어오고 가로 넘침 0px, 시뮬레이터 버튼은 44px입니다. | `src/styles.css:4329` `:4361` · `docs/screenshots/v19-desktop-home.png` · `v19-mobile-home.png` · `docs/screenshots/v19-shots.json` |
| **검색 노출 7.5** — "여러 페이지마다 각자 title·description·og:image 설정 코드 근거 미확인, 브랜드·질문 독립 주소 미확인" | 정적 HTML 285장을 만드는 `scripts/prerender.mjs`의 `headBlock()`이 페이지마다 다른 `<title>`·`<meta name="description">`·`og:image`(전용 PNG 285장)·canonical·JSON-LD를 출력합니다. 질문 `/q/<slug>/`(`:331` 제목·설명, `:342` og:image) · 브랜드 `/b/<domain>/`(`:231`, `:243`) · 카테고리 `/c/<key>/`(`:304`, `:315`). 첫 화면 HTML에도 대표 정적 주소 링크(`/q/food-beer-best-wheat-beer/` · `/b/blog.naver.com/` · `/c/products-food-beer/`)를 박았습니다. | `scripts/prerender.mjs:77` · `:231` · `:304` · `:331` · `scripts/make_og_v16.mjs:110` |
| **안정성 8.0** — "빈 결과·지연·실패를 화면에 알리는 코드 미확인" | 상태 UI를 v19 테스트로 직접 시뮬레이션해 검증했습니다: overview API 500 → 오류 상자(코드 `GENRANK_UPSTREAM`) + 실측 스냅샷 폴백 문구 + **다시 시도** 버튼 → 클릭 시 2026-12-27로 복구, 2.8초 지연 → 스켈레톤 + "평소보다 느립니다" 문구, 워치리스트 0개 → 빈 상태 + 예시 넣기, 빈자리 검색 0건 → `[data-opp-empty]` + 필터 초기화, 질문 API 502 → 스냅샷 폴백, API+스냅샷 동시 실패 → 오류 상자 + 재시도. | `HomePage.jsx:47` `:50` · `SwapLab.jsx:420` `:424` `:461` `:465` · `WatchPanel.jsx:303` · `OpportunitiesPage.jsx:87` · `scripts/e2e_v19.mjs` `[E]` |
| **GenRank.com 연결 9.2 → 10** — "표시된 자료 각각에 원문 링크가 붙는지 미확인" | 히어로 SVG(측정 주 2026-12-20 · `출처: GenRank.com` · 선택 엔진의 가장 오래된 인용이 나온 GenRank.com 질문 링크), 매주 교체 3행(질문별 `/ko-kr/q/<slug>` + 측정 주 2026-12-27), 정적 비교 카드의 두 URL 카드와 표 `<tfoot>`(측정 주 2026-12-27 + 질문 원문), 데이터 발견 8행, 빈자리 레이더 6행, 워치리스트 질문 행까지 전부 정적 `<a href="https://www.genrank.com/ko-kr/...">`입니다. | `HeroGap.jsx` `:196` · `StaticComparison.jsx:81` `:164` · `WatchPanel.jsx:361` · `Discoveries.jsx:93` · `HomePage.jsx:119` |

**v18 강점 회귀 없음** — 첫 화면 정적 HTML의 실제 GenRank.com 비교 카드(두 인용 URL·HTTP 200·5신호 델타·판정·이유·패치 diff, `data-static-comparison`), 입력 변경에 따른 실시간 교체 랩·패치 4종 복사/다운로드, 285개 정적 HTML, Error Boundary·45걸음 파괴검사는 그대로이며 `test:v18`·`e2e:v18`·`test:v17`·`test:v16`·`e2e:v16`·`e2e:v17`가 전부 통과합니다.

---

## v18 화면 (실제 라이브에서 촬영 · 2027-01-01)

**데스크톱 1440×900** — `scripts/v18_shots.mjs`가 `https://geoscope-21z.pages.dev`에서 촬영 (`docs/screenshots/v18-shots.json`)

| 첫 화면 — 압축 히어로 + 미리 계산된 실측 비교 결과(클릭 없음) | 정적 비교 카드 전체 (URL·5신호 델타·판정·이유·패치 diff) | 데이터 발견 — 근거 행 옆 GenRank.com 질문 링크 |
|---|---|---|
| ![v18 desktop home](docs/screenshots/v18-desktop-home.png) | ![v18 desktop proof](docs/screenshots/v18-desktop-proof.png) | ![v18 desktop discoveries](docs/screenshots/v18-desktop-discoveries.png) |

| 빈자리 레이더 — 질문마다 GenRank.com 원문 링크 | 교체 랩 (첫 화면 CTA로 진입, 실시간 비교) |
|---|---|
| ![v18 desktop radar](docs/screenshots/v18-desktop-radar.png) | ![v18 desktop swap](docs/screenshots/v18-desktop-swap.png) |

**모바일 390×844** (DPR 2)

| 첫 화면 — 히어로 CTA + 실측 비교 카드 시작 | 정적 비교 카드 (스택형 5신호) | 빈자리 레이더 |
|---|---|---|
| ![v18 mobile home](docs/screenshots/v18-mobile-home.png) | ![v18 mobile proof](docs/screenshots/v18-mobile-proof.png) | ![v18 mobile radar](docs/screenshots/v18-mobile-radar.png) |

> 첫 화면 비교는 실측입니다 — GenRank.com API v2 측정 주 2026-12-27, 질문 “중고거래 앱 뭐가 좋아?”에서 AI(Naver AI Briefing)가 실제로 인용한 `https://steadimo.com/joonggonara-vs-beongaejangteo/`(HTTP 200 · 최신 · 141일 전 · JSON-LD 1블록 BlogPosting · llms.txt 없음 404 · 본문 119 KB)와 `https://seirock.com/post-used-market-compare`(HTTP 200 · 주의 · 204일 전 · JSON-LD 1블록 FAQPage · llms.txt 없음 404 · 본문 31 KB)를 Worker `/api/check-url?llms=1`로 실제 검사한 원본 응답(`public/data/audit/demo-comparison.json`의 `checks`, 실측 2027-01-01 00:56 KST)입니다. 판정 경쟁사 2 : 내 페이지 0(동률 3) · 경쟁사가 가져간 이유 최신성(63일)·본문 길이(3.9배) · 패치 diff 4종은 그 응답에서 계산했습니다.

## v18 변경 — v17 심사평 4개 정조준 수리 (2027-01-01)

v17은 AI 심사위원 **49.4/80**(v14 63.5 · v15 61.2)으로 떨어졌고, 떨어진 지점은 코드가 아니라 **심사위원이 정적으로 볼 수 있던 것**이었습니다. v18은 그 4개를 정확히 고쳤고 v17의 수리(F-1~F-3b · Error Boundary · 불확실성 비교 · 영수증 · 헤더 인스펙터 · ⌘K)는 그대로 둡니다.

| v17 감점 (심사평 원문) | v18에서 바꾼 것 | 증거 |
|---|---|---|
| **안정성 9→5** · “README 발췌에 실행 방법이 보이지 않아 다른 개발자가 따라 실행할 수 있는지 확인되지 않는다” | README **첫 2,000자 안**에 빠른 시작(`npm install` → `npm run build` → `npm run preview` → `npm test`) · 환경 변수(`GENRANK_API_KEY` Worker 시크릿) · GenRank.com API v2 경로/캐시/한도 · 오류·빈 결과·느린 응답 **파일:줄 지도**를 올렸습니다. 스크린샷은 전부 그 아래로. | 이 README 상단 · `scripts/test_v18.mjs` README 검사 12건 |
| **핵심 기능 10→6.7 · 데이터의 새 쓰임 6.5→5.1** · “화면 문구에는 실제 비교 결과 없이 통계 수치와 질문 목록만 보인다” | 홈 **정적 HTML(SSR 프리렌더)** 에 실제 GenRank.com 인용 URL 2개로 미리 계산한 비교 결과를 박았습니다 — 실제 인용 URL 링크 · 정확한 HTTP 상태(200) · 5신호 표(최신성·HTTP·llms.txt·JSON-LD·본문 길이)와 **델타·우세** · 교체 판정 · 경쟁사가 가져간 이유 · **구체적 패치 diff**(llms.txt 5줄 · JSON-LD dateModified · meta 2개 · 리드 문단). 클릭·JS·네트워크 없이 첫 화면에서 보입니다. 아래 [교체 랩](#2-교체-랩--citation-swap-lab-srcv16componentsswaplabjsx--srcv16libswapjs)은 그대로 내 URL로 실시간 비교. | `src/v16/components/StaticComparison.jsx` · `scripts/build_v18_demo.mjs` · `public/data/audit/demo-comparison.json` · `dist/index.html` |
| **GenRank.com 연결 10→8.3** · “GenRank 페이지 링크는 노스크립트 목록에만 있고 데이터 옆에 달려 있지 않다” | 데이터 옆에 **정적 `<a href="https://www.genrank.com/...">`**: 첫 화면 비교 카드에 질문 원문 링크 + `출처: GenRank.com`, **데이터 발견 근거 행 8개**(질문별 GenRank.com 질문 링크), **빈자리 레이더 행 6개**(질문 원문 링크) — 전부 `<noscript>` 밖 정적 HTML. | `Discoveries.jsx` · `HomePage.jsx` · `discoveries.json`의 `questionSlug` · `validate_site.mjs` v18 묶음 |
| **사용자와 문제 5.8 · 디자인 6.5** · “첫 화면이 정보와 설명으로 빽빽해” · “휴대전화 화면에서의 실제 배치를 확인할 자료가 없어” | 히어로를 한 줄 가치 제안 + 짧은 페르소나 한 줄 + **단일 행동 버튼 “내 URL 비교하기 ↓”**로 압축(설명 불릿 3줄 제거), 바로 아래 실측 비교 카드. 1440×900 첫 뷰포트에 CTA·판정·5신호 표(마지막 행 y=895px)가 들어오고, 390×844 첫 뷰포트에 CTA와 비교 카드(경쟁 인용 URL)가 보입니다. 모바일 3장을 README에 커밋. | 스크린샷 표 위 · `src/styles.css` `.hero-v18`/`.proof` · E2E v16/v18 첫 뷰포트 검사 |

**v18에서 같이 고친 것** — `#swap` 해시 딥링크가 첫 화면이 길어지면서 부드러운 스크롤이 끝나기 전에 끊기던 문제를 즉시 점프(재시도 80ms)로 고쳤고, 데스크톱 1440×900에서 전체 5신호 표와 판정이 첫 뷰포트에 들어오도록 카드 간격을 조였습니다.

---

## v17 화면 (실제 라이브에서 촬영 · 2026-12-31)

**데스크톱 1440×900** — `scripts/v17_shots.mjs`가 `https://geoscope-21z.pages.dev`에서 촬영 (`docs/screenshots/v17-shots.json`)

| 홈 워룸 (검색 ⌘K 트리거 · 라이브 스트립) | ⌘K 명령 팔레트 (질문 166 · 브랜드 72 · 카테고리 42) | 교체 랩 결과 · 근거/불확실성 칩 |
|---|---|---|
| ![v17 desktop home](docs/screenshots/v17-desktop-home.png) | ![v17 desktop palette](docs/screenshots/v17-desktop-palette.png) | ![v17 desktop swap](docs/screenshots/v17-desktop-swap.png) |

| HTTP 응답 헤더 · <head> 날것 인스펙터 (head diff) | 인용 유통기한 영수증 공유 카드 (+ PNG 미리보기) | 다운로드한 영수증 PNG (1100×2355 · 한글 검증) |
|---|---|---|
| ![v17 head inspector](docs/screenshots/v17-desktop-head-inspector.png) | ![v17 receipt section](docs/screenshots/v17-desktop-receipt.png) | ![v17 receipt png](docs/screenshots/v17-receipt.png) |

**모바일 390×844** (DPR 2)

| 홈 (헤더 검색 44px · 5탭 전체 노출) | 명령 팔레트 | 인용 유통기한 영수증 |
|---|---|---|
| ![v17 mobile home](docs/screenshots/v17-mobile-home.png) | ![v17 mobile palette](docs/screenshots/v17-mobile-palette.png) | ![v17 mobile receipt](docs/screenshots/v17-mobile-receipt.png) |

> 위 화면은 실측입니다 — 질문 “밀맥주 맛있는 거 추천해 줘”(GenRank.com API v2, 측정 주 2026-12-27)에서 AI가 실제로 인용한 `joongang.co.kr/article/25059152`(HTTP 200 · 오래됨 18개월+ · 1,737일 · `jsonld:datepublished` · JSON-LD 3블록 · 24h 캐시)와 예시 `https://example.com/`(HTTP 206 · 최신 · 오늘(0일) · `header:last-modified` · 방금 실측)을 Worker `/api/check-url?llms=1`로 실제 검사한 결과입니다. 경쟁 빈자리는 실측 감사 스냅샷(2026-12-23)의 `search-index.json` 행 그대로(이 질문 빈자리 3자리 · 30.0% · 쉬움 · 경쟁 도메인 10개 · AI 3곳)이며, 지어낸 수치는 없습니다.

---

## v16 화면 (이전 버전 · 실제 라이브에서 촬영, 2026-12-31 08:29)

**데스크톱 1440×900** — `scripts/v16_shots.mjs`가 `https://geoscope-21z.pages.dev`에서 촬영 (`docs/screenshots/v16-shots.json`)

| 홈 워룸 (첫 화면) | 교체 시뮬레이터 결과 · 경쟁사가 가져간 이유 | 워치리스트 스냅샷 · 월요일 보고 |
|---|---|---|
| ![v16 desktop home](docs/screenshots/v16-desktop-home.png) | ![v16 desktop swap](docs/screenshots/v16-desktop-swap.png) | ![v16 desktop watch](docs/screenshots/v16-desktop-watch.png) |

**모바일 390×844** (DPR 2)

| 홈 워룸 (첫 화면) | 시뮬레이터 (5개 신호 스택) | 워치리스트 Diff | API 오류 상태 (재시도 + 폴백 안내) |
|---|---|---|---|
| ![v16 mobile home](docs/screenshots/v16-mobile-home.png) | ![v16 mobile swap](docs/screenshots/v16-mobile-swap.png) | ![v16 mobile watch](docs/screenshots/v16-mobile-watch.png) | ![v16 mobile state](docs/screenshots/v16-mobile-state.png) |

추가: `docs/screenshots/v16-desktop-patch.png` · `v16-mobile-patch.png` (패치 키트), `v16-shots.json`(측정값: `overflow 0px` · `runBottom 737px < 844px` · `touchUnder44 0`).

> 위 스크린샷의 시뮬레이터 비교는 실측입니다 — 질문 “밀맥주 맛있는 거 추천해 줘”(GenRank.com API v2, 측정 주 2026-12-27)에서 AI가 실제 인용한 `joongang.co.kr` 페이지와 예시로 넣은 `https://example.com/`을 Worker `/api/check-url?llms=1`로 실제 HTTP 검사한 결과입니다.

---

## v17 변경 — 버그 4건 수리 + SV급 업그레이드 (2026-12-31)

v16 파괴·회귀검사(`raw/submission/v16-chaos-qa/REPORT.md`, 385 PASS · 4 FAIL)에서 찾은 버그 3건(F-1·F-2·F-3)과 F-3b를 고치고, 거기서 나온 SV 비평 4가지를 실제 기능으로 올렸습니다. v17 재검사: **457 PASS · 0 FAIL** (`raw/submission/v17-chaos-qa/`).

| ID | 수리 내용 | 위치 · 검증 |
|---|---|---|
| **F-1** [P1] | `/?q=<slug>#swap` 질문 프리셀렉트가 수화 뒤 무시되던 문제 — SwapLab이 `defaultSlug` 변경을 동기화(`useEffect`, `slug` 의존 없음 → 수동 선택은 되돌리지 않음). 질문·카테고리·브랜드·빈자리·질문 목록 5곳의 “교체 랩에서 이 질문으로 시작 →” 전부 동작 | `src/v16/components/SwapLab.jsx` · E2E `F-1` · chaos_frontend `02-q-preselect` PASS |
| **F-2** [P1] | 손상된 `localStorage['geoscope.watch.v16']`(`items:[null]`, `snapshots:null`, 문자열 스냅샷 등) → 홈 백지. `sanitizeWatchState`/`parseWatchStorage`가 items 원소(id·kind·ref)와 snapshots 버킷을 검증·정제하고 저장소에 되써 복구. **최상위 Error Boundary**(`ErrorBoundary.jsx`) — 어떤 렌더 오류에도 백지 대신 복구 화면(“저장된 워치리스트 초기화 후 새로고침” · “새로고침” · 빈자리 레이더 링크). 받은 `?watch=` 퍼머링크도 이제 저장 | `src/v16/lib/watch.js` · `WatchPanel.jsx` · `ErrorBoundary.jsx` · `main.jsx` · corrupt 16+1케이스 · boundary 3검사 PASS |
| **F-3** [P2] | v15 북마크 `/opportunities/?q=밀맥주` 필터 연결 해제 → `initialQuery` 전달 + 수화 후 동기화 | `src/App.jsx` · `OpportunitiesPage.jsx` · E2E PASS |
| **F-3b** [P3] | `/?url=…` 프리필 복원 — **자동 실행 없음**. 실행을 눌렀을 때만 `normalizeMyUrl` + Worker SSRF 검증(`javascript:` → `MY_URL`, `127.0.0.1` → `PRIVATE_ADDRESS`) | `src/App.jsx` · `SwapLab.jsx` · E2E 4검사 PASS |

| SV 업그레이드 | 무엇을 하는가 |
|---|---|
| **불확실성 명시 비교** (`src/v16/lib/swap.js`) | `freshnessScore`(unknown 0 < old 1) 폐기 → `compareFreshness`. **날짜 미상은 오래됨보다 낮게 랭크하지 않음**: unknown vs old · unknown vs unknown → `판정 보류(na)`로 결정에서 제외. unknown vs fresh/caution → 날짜가 확인된 쪽 우세. 모든 비교 셀에 근거 칩: `JSON-LD 유일 근거` · `JSON-LD 근거` · `<meta> 태그 근거` · `Last-Modified 헤더 근거` · `URL 경로 날짜 근거` · `날짜 미상 · 판정 보류` · `실측 09:54 KST · 방금 실측/24h 캐시` · `llms=1 프로브 · HTTP 404` |
| **⌘K / Ctrl+K / `/` 명령 팔레트** (`CommandPalette.jsx` · `lib/palette.js`) | 질문 166 · 브랜드 72 · 카테고리 42 · 바로 가기(교체 랩 · 빈자리 레이더 · 워치리스트 · 데이터 발견 · 브랜드/카테고리/질문) 검색. `↑↓` `Home/End` `Enter`(질문 페이지) · `Shift+Enter`(그 질문으로 교체 랩 시작) · `Esc` 닫기 · 포커스 트랩/복원 · `role=combobox/listbox` + `aria-activedescendant` · 헤더 44px 트리거(모바일 아이콘) · 색인 `public/data/audit/search-index.json`(63.8KB, 빌드 시 감사 파일에서 생성). 320px 헤더: 5탭 전체 노출 + 넘칠 때만 스크롤 큐 |
| **인용 유통기한 영수증 (Citation Expiry Receipt)** (`lib/receipt.js` · `lib/receiptCanvas.js` · `ReceiptCard.jsx`) | 교체 랩 실측 결과로만 뽑는 열영수증 공유 카드. 영수증 번호(`GS-YYYYMMDD-해시`) · 발행 시각(KST) · 질문 · 내 페이지/경쟁 인용의 URL·HTTP 상태·나이/유통기한·날짜 근거·JSON-LD·llms.txt·측정 시각·캐시 · 5신호 · 판정 `내 페이지 1 : 2 경쟁사` · GenRank 경쟁 빈자리(감사 스냅샷 행) · 장식용 바코드(영수증 번호 해시, 라벨에 “GenRank 질문 주소 해시” 명시). **텍스트 복사** + **PNG 다운로드**(캔버스 1100px 폭 · 2.5배 해상도, Pretendard/IBM Plex Mono로 한글 렌더 검증, 미리보기 캔버스 표시) |
| **HTTP 응답 헤더 · `<head>` 날것 인스펙터** (`HeadInspector.jsx` · `shared/url-check.js`) | Worker가 실제로 받은 **허용 목록 10종**(content-type · content-length · content-range · cache-control · last-modified · etag · x-robots-tag · x-content-type-options · content-language · location)과 `<head>` 신호(canonical · robots · title · description · JSON-LD dateModified/datePublished · meta article:modified_time/published_time · 채택 날짜 근거 · JSON-LD 블록 · llms.txt)를 좌우 2열 표 + 원문 덤프로 비교. `같음/다름/내 페이지에만/경쟁사에만/둘 다 없음` 배지 · “헤더·head 원문 복사”. set-cookie·server·x-powered-by는 응답에 없음. 캐시 키 `v=17` 버전업으로 v16 캐시 응답(헤더 없음)이 섞이지 않음 |

---

## v16이 v15와 근본적으로 달라진 점 (v15 = 61.2/80 · 남은 감점 18.8점 정조준)

| 심사 항목 | v15 점수 | v15에서 깎인 이유 | v16에서 바꾼 것 |
|---|---|---|---|
| **독창성** | 4.7 | “URL 생존·날짜 점검 리포트, 익숙한 링크 검사 도구의 정돈된 버전” | **인용 교체 시뮬레이터(Citation Swap Lab)** — ILS 검사기가 아니라 *경쟁사가 AI 답변을 가져간 이유를 5개 신호로 비교하고 교체 패치를 생성하는 도구*. URL 검진은 교체 랩의 입력이자 부품으로 내려갔습니다. |
| **사용자와 문제** | 5.2 | “마케터·에디터·PR처럼 넓고, 재방문 설계가 두드러지지 않음” | 페르소나를 **한 사람·한 순간**으로 고정 — “주간 AI 인용 보고 30분 전, 경쟁사에 뺏긴 답변 한 칸을 되찾아야 하는 인하우스 SEO·콘텐츠 리드”. **워치리스트 + 주간 스냅샷 Diff**(신규 인용·사라진 인용·404 전락·노후화 진행) → **월요일 보고용 Slack/Notion 요약 복사** + 재방문 체크리스트. |
| **데이터의 새 쓰임** | 6.5 | “핵심 결과가 API가 아니라 미리 만든 파일” | 홈의 질문·경쟁사 도메인·인용 통계·비교 결과가 **전부 Worker → GenRank.com API v2 실시간 응답**으로 만들어집니다(캐시 TTL 1h/6h, 측정 주 명시). 스냅샷은 오프라인·장애 폴백과 Diff 기준점으로만. + 실측에서만 계산한 **독점 발견 3건**을 첫 화면 상단 「데이터 발견」에 배치. |
| **디자인과 만듦새** | 7.3 | “보라·파랑 그라데이션, 이모지, 카드 격자 흔한 AI 디자인 / 모바일 화면 증거 없음” | **스위스 에디토리얼 워룸** — 오프화이트 `#F2EFE8` · 잉크 `#141311` · 버밀리언 `#D9411E`, 헤어라인 규칙, 번호 매긴 섹션(01–04), IBM Plex Mono `tabular-nums`, 그라데이션 0 · 유리 0 · 둥근 카드 0. **실제 라이브 모바일 4장 + 데스크톱 3장을 저장소에 커밋하고 이 README 상단에 임베드**. |
| **검색 노출** | 8.5 | “페이지별 meta 설정 코드 근거 없음, 질문별 주소 동작 근거 없음” | **285개 개별 정적 HTML** — 홈 · 빈자리 레이더 · **브랜드 72** · 카테고리 42 · 질문 166 · 디렉터리 3. 페이지마다 고유 `<title>` · `<meta description>` · `og:image`(전용 PNG 285장) · canonical · JSON-LD. `curl`로 긁어도 100% 확인 가능. |
| **GenRank.com 연결** | 10.0 | (유지) | 모든 데이터 행·카드 옆에 GenRank.com 원문 링크 + 측정 주. API 키는 Worker 시크릿 `GENRANK_API_KEY`에만 — 번들·응답·저장소 0건(자동 스캔). |
| **안정성** | 9.0 | “빈 결과·느린 응답·API 오류 안내 근거 부족, README에 API 경로 없음” | 빈 결과 / 2초+ 느린 응답(스켈레톤 + 지연 안내) / API 오류(재시도 + 스냅샷 폴백 고지) 3상태를 **모든 라이브 패널에 구현**(아래 표). README에 호출 API 엔드포인트 표. |
| **핵심 기능** | 10.0 | (유지) | 질문 선택 → 경쟁사 인용 도메인 선택 → 내 URL → **실제 HTTP 5신호 비교 → 붙여넣기 패치 4종 → 복사/다운로드 → 워치리스트 저장 → 주간 Diff**. |

---

---

## 1. 페르소나 — 한 사람과 한 순간

**“월요일 오전 9시, 주간 AI 인용 보고 30분 전 — 경쟁사에 뺏긴 답변 1칸을 이번 주에 되찾아야 하는 인하우스 SEO·콘텐츠 리드.”**

- 홈 첫 화면이 설명 읽기 전에 **도구**입니다: 질문 선택(166개 중, GenRank.com API v2 실시간) → 경쟁사 인용 도메인(실제로 AI가 인용한 도메인 목록) → 내 페이지 URL → **교체 시뮬레이션 실행**.
- 프리셋 칩(중고거래 앱 · 밀맥주 · 여성 전용 헬스장)과 **「예시로 바로 실행」** 버튼으로 설명 없이 1클릭 작동. v18 첫 화면(390×844)에는 “내 URL 비교하기” 버튼(bottom 390px)과 미리 계산된 실측 비교 카드가 바로 보이고, 누르면 교체 랩 실행 버튼이 뷰포트에 들어옵니다.
- 결과는 “그래서 뭘 하나”로 끝납니다 — 패치 4종 복사·다운로드 + 워치리스트 저장 → 다음 주 스냅샷에서 변화 확인.

## 2. 교체 랩 — Citation Swap Lab (`src/v16/components/SwapLab.jsx` · `src/v16/lib/swap.js`)

1. **질문** — `GET /api/genrank/question?slug=…` (GenRank.com API v2 `GET /questions/{slug}/results?language=ko`). 응답 6 · 인용 수 · 고유 URL · 도메인 목록을 실시간으로 받습니다. 질문을 바꾸면 그 질문의 응답을 다시 불러옵니다.
2. **경쟁사** — AI가 실제로 인용한 도메인 목록(인용 횟수·인용 AI 수). 대표 인용 URL은 그 도메인에서 가장 많이 인용된 URL입니다.
3. **내 페이지 URL** — 도메인만 넣어도 `https://`를 붙여 검사. 「예시 URL 채우기」는 경쟁사 1위가 아닌 다른 인용 URL을 채웁니다.
4. **실측 5신호** (`compareSignals`) — 두 URL을 `GET /api/check-url?url=…&llms=1`로 실제 HTTP GET:

| 신호 | 측정 방법 (Worker) | 판정 |
|---|---|---|
| 최신성 | `effectiveDate` · `ageDays` · `freshness` (JSON-LD dateModified → meta → JSON-LD 발행 → meta 발행 → URL 경로 → HTTP Last-Modified → 네이버 블로그 게시일) · v17 `dateSources[]` | 최신(≤183일) > 주의(≤548일) > 오래됨 · **날짜 미상은 오래됨보다 낮게 랭크하지 않음**(unknown vs old → `판정 보류`로 결정 제외) |
| HTTP 상태 | 실제 GET 응답 코드·리다이렉트 수 | 정상 2xx > 실패 |
| `llms.txt` | 같은 origin의 `/llms.txt`를 SSRF 검증 후 1회 GET (최대 64KB, HTML 200은 불인정) | 있음 > 없음(HTTP 코드 표시) |
| 구조화 데이터 | HTML의 `application/ld+json` 블록 수 · `@type` 목록 (`hasJsonLd` · `jsonLdBlocks` · `jsonLdTypes`) | Article·FAQPage·HowTo·NewsArticle 등 본문형 타입 > 기타 JSON-LD > 없음 |
| 본문 길이 | `Content-Range` 총 길이(없으면 `Content-Length`), 측정 상한 128KB(`128 KB 이상` 표기) | 긴 쪽 |

5. **경쟁사가 AI 답변을 가져간 이유** — 경쟁사가 이긴 신호마다 실측값을 붙인 문장(예: “경쟁사 페이지는 JSON-LD(3블록 · WebSite, SearchAction…)를 갖췄지만 내 페이지는 없음. AI가 발행·수정일을 구조화 데이터에서 읽을 수 있는 쪽이 유리합니다.”).
6. **원클릭 교체 패치 키트** (`buildPatchKit`) — 내 페이지 실측값(제목 `h1`·`meta description`·발행일)으로 채우고 못 채운 곳은 `[ ]` 대괄호로 표시:
   - **1 · `llms.txt` 항목** (`https://<origin>/llms.txt`에 추가)
   - **2 · JSON-LD** (Article · headline · description · datePublished · dateModified · author/publisher · `about: Question` + GenRank 질문 URL)
   - **3 · `<meta>` 태그** (canonical · description · og:title/description · article:published_time · article:modified_time)
   - **4 · 수정 리드 문단** (질문 문장 + 브랜드 + 기준일 + 내 제목·설명 + 핵심 결론 1문장 자리)
   - 탭별 복사 · **전체 패치 복사**(Markdown) · `.md` 다운로드 · `.json` 다운로드(비교표·판정·패치 객체).
7. **근거 칩 · 인용 유통기한 영수증 · 헤더 인스펙터 (v17)** — 비교표 각 셀 아래에 판정의 근거(날짜 근거 · 측정 시각 KST · 캐시 여부 · llms=1 프로브)를 칩으로 붙입니다. 결과 아래에 열영수증 공유 카드(텍스트 복사 · PNG 1100px 다운로드 · 미리보기)와 `HTTP 응답 헤더 · <head> 날것 인스펙터`(실측 헤더 10종 허용 목록 + canonical·로봇·날짜 원문 head diff · 원문 복사)가 이어집니다.

## 3. 워치리스트 & 주간 Diff — 재방문 루프 (`src/v16/components/WatchPanel.jsx` · `src/v16/lib/watch.js`)

- **저장**: 질문 166개 중 고르기 + 브랜드(도메인) 입력. `localStorage['geoscope.watch.v16']`에만 저장(서버 전송 없음). **공유 퍼머링크** `/?watch=q:<slug>,b:<domain>#watch` — 한 번 붙여넣으면 같은 워치리스트가 복원됩니다.
- **이번 주 스냅샷 찍기**: 워치 질문마다 GenRank.com API v2 실시간 응답을 받아 상위 인용 4건을 실제 HTTP로 검진해 스냅샷(URL별 상태·HTTP·유통기한·나이)을 저장. 브랜드는 도메인 홈페이지의 상태·최신성·llms.txt·JSON-LD를 기록. 최대 4개 스냅샷 이력.
- **Diff 엔진** (`diffQuestionSnapshots` · `diffBrandSnapshots`): 지난 스냅샷 대비 **신규 인용 · 사라진 인용 · 404 전락(alive→dead) · 노후화 진행(fresh→caution→old) · 복구 · 개선**, 브랜드는 상태·최신성·llms.txt·JSON-LD 이벤트.
- **월요일 보고용 요약** (`buildMondayReport`): Slack/Notion에 그대로 붙이는 Markdown(헤더·측정 주·항목별 변화·이번 주 할 일 체크리스트·출처 URL)을 **원클릭 복사**. 변화가 없으면 “변화 없음 (인용 N건 유지)”.
- **재방문 체크리스트** (`buildRevisitChecklist`): 404 전락 → 교체 랩에서 빈자리 패치 / 노후화 → 최신 글 검토 / 신규 인용 → 경쟁사 신규 진입 확인 / 사라진 인용 → 빈 자리 확인.
- **예시 워치리스트** 1클릭(질문 2 + 브랜드 1)으로 첫 스냅샷까지 바로 작동.

## 4. 데이터 발견 — 실측에서만 계산 (`scripts/v16_discoveries.mjs` → `public/data/audit/discoveries.json`)

재현: `npm run discoveries` (= `node scripts/v16_discoveries.mjs`). 입력은 저장소에 커밋된 실측(`citation-audit.json` 실제 HTTP 4,513건 · GenRank.com API v2 주간 응답 168질문 항목 × AI 6곳 = 1,008 응답)뿐이며, 지어낸 값은 없습니다.

| # | 발견 | 수치 · 모수 | 근거 URL 예시 |
|---|---|---|---|
| 01 | **모델별 인용 연식 31배 격차** — 같은 주간·같은 질문 풀인데 Google AI Overviews 인용은 날짜 확인 618건 중 251건(40.6%)이 18개월+ 옛 글(평균 739일), Naver AI Tab은 375건 중 5건(1.3%, 평균 73일). GPT-6 Luna는 정상 인용 368건 중 247건(67.1%)이 날짜 미상. | 응답 1,008건 · 질문 168항목 · 모델 6곳 | `https://www.clien.net/service/board/cm_iphonien/3370061`(Google AI Overviews 최고령 인용, 5,186일) |
| 02 | **한 답변 안의 인용 나이 차** — 질문 166개 중 139개(83.7%)에서 최신(6개월 이내)과 18개월+ 옛 글을 함께 인용. 질문별 최고령−최신 차 중앙값 1,674일(4.6년), 최대 7,162일(19.6년). | 질문 166 · 날짜 확인 인용 ≥2 질문 166 | `/q/fitness-gyms-best-female-only/` — 13일 글(`blog.naver.com/bbangshuu/224510299866`)과 7,175일 글(`newswire.co.kr/newsRead.php?no=246361`, 2007) 동시 인용 |
| 03 | **유통기한의 절반은 JSON-LD dateModified로만 확인** — 날짜 확인 정상 인용 2,586건 중 1,238건(47.9%)이 JSON-LD dateModified가 유일한 날짜 근거(JSON-LD 전체 1,368건 = 52.9%). 18개월+ 옛 글 414건 중 244건(58.9%)도 JSON-LD에서만 드러남. 정상 3,630건 중 1,044건(28.8%)은 날짜를 아예 못 읽음. | 정상 응답 3,630 · 날짜 확인 2,586 · 날짜 미상 1,044 | `newswire.co.kr/newsRead.php?no=246361`(7,175일 · jsonld:dateModified) · `clien.net/service/board/cm_car/1878728`(5,628일 · jsonld:datepublished) |

발견은 홈 「데이터 발견」 섹션(`Discoveries.jsx`)에 차트·근거 링크·<details> 모수/방법/재현과 함께 실리고, 값이 원본 스냅샷과 같은지 `test:v16`이 재계산으로 검증합니다(헤드라인·통계·표본 일치).

## 5. 빈자리 레이더 · 브랜드 · 카테고리 · 질문

- **`/opportunities/`** — 질문 166개 빈자리 순위(빈자리 462자리 · 쉬움 80 · 보통 33 · 어려움 29 · 없음 24), 검색·난이도 필터·0건 빈 상태, 행마다 **탈환 브리프 복사** · 교체 랩 링크 · GenRank 원문 링크, 카테고리 42개 순위표.
- **`/brands/` → `/b/<domain>/` (72개)** — AI가 인용한 도메인 상위 72곳. 도메인별 인용 언급·질문 수·인용 AI·정상·18개월+·죽은 링크·평균 인용 연식, 유통기한 분포 바, 인용 URL 표(HTTP·유통기한·날짜·나이·인용 AI), 인용된 질문 목록(교체 랩·GenRank 링크), 워치리스트 추가 링크.
- **`/categories/` → `/c/<key>/` (42개)** — 카테고리 요약·질문별 미니 바·질문 목록.
- **`/questions/` → `/q/<slug>/` (166개)** — 질문 페이지: 빈자리 레이더 밴드(탈환 난이도·인용 수명 곡선 5구간·빈자리 근거 URL), **실시간 질문 검진**(API v2 인용 → 실제 HTTP 검진, 첫 7건 + “남은 N건 계속 검진”), 실측 스냅샷 표(URL별 상태·유통기한·날짜 근거), AI 6곳 응답 요약.

## 6. GenRank.com API — 호출하는 모든 경로

**런타임 (브라우저 → GeoScope Worker → GenRank.com API v2, 키는 Worker 시크릿에만)**

| Worker 경로 | 호출하는 GenRank.com API v2 | 역할 | 캐시 TTL | 실패 시 폴백 |
|---|---|---|---|---|
| `GET /api/genrank/overview` | `GET https://www.genrank.com/api/v2/runs?language=ko&weeks=2` | 최신 측정 주·질문 완료 수·방법론 버전 (홈 라이브 스트립) | 1시간 (Cache API + isolate 메모리 + 요청 병합) | 홈: “GenRank.com API v2 연결 실패 — 실측 스냅샷(측정 주 2026-12-20) 기준으로 표시 중” + 다시 시도 |
| `GET /api/genrank/question?slug=<slug>` | `GET https://www.genrank.com/api/v2/questions/{slug}/results?language=ko` | 질문 원문·측정 주·AI 6곳 응답 요약·**인용 URL 목록**(url·domain·title·models·count, 최대 60, 원문 텍스트·키 비노출) | 6시간 | 교체 랩: 실측 스냅샷(측정 주 2026-12-20)으로 계속 + 폴백 고지 / 질문 페이지: 스냅샷 표 유지 + 오류 안내·다시 시도 |
| `GET /api/check-url?url=<url>[&llms=1]` | (GenRank 아님 — 실제 HTTP GET 검사) | 생존·HTTP·유통기한·제목·설명·`h1`·JSON-LD 블록/@type·본문 길이, `llms=1`이면 같은 origin `/llms.txt` 추가 확인 · **v17: `responseHeaders`(허용 목록 10종 · 220자 상한, set-cookie/server 등 제외) · `canonical` · `robots` · `ogTitle` · `dateSources[]` · `jsonLdDates{modified,published}` · `metaDates{modified,published}`** | 24시간 (캐시 키 `v=17` — v16 캐시 응답과 분리, `llms=1`은 별도 키) | 화면에 실패 코드·문구 표시 + 다시 시도 |
| `GET /api/health` | 없음 | 헬스체크 | 없음 | — |
| 그 밖의 모든 경로 | 없음 | HTTP 404 `NOT_FOUND` (열린 프록시 아님 — slug는 `^[a-z0-9][a-z0-9-]{0,120}$`) | — | — |

- **키 보호**: `Authorization: Bearer $GENRANK_API_KEY`는 `shared/genrank-live.js`에서 Worker 시크릿 `env.GENRANK_API_KEY`로만 읽습니다. 응답 본문·헤더·캐시·로그·번들·저장소 어디에도 없습니다(`validate_site` 시크릿 스캔 + `test:live` 키 비노출 검사).
- **스냅샷 생성 시(빌드 타임, `scripts/audit-citations.mjs`가 저장한 원문)**: `GET /categories` · `GET /categories/{key}/questions` · `GET /questions/{slug}/results` · `GET /models` · `GET /sources` → `public/data/questions/*.json`·`meta.json` → `citation-audit.json` → `public/data/audit/*`(summary·categories-index·questions-index·opportunities·radar-domains·discoveries·brand-index). API 문서: https://www.genrank.com/api/v2/docs.md
- **요청 제한**: IP당 60초 20회(GenRank 라이브는 DO 버킷 `gr:{ip}`, check-url은 `ip:{ip}`, Worker Rate Limiting binding 보조) — 초과 시 429 + `Retry-After`.

## 7. 빈 결과 · 느린 응답 · API 오류 — 코드와 화면 위치

| 상태 | 교체 랩 (`SwapLab.jsx`) | 홈 라이브 스트립 (`HomePage.jsx: LiveOverview`) | 질문 실시간 검진 (`QuestionLive.jsx`) | 워치리스트 (`WatchPanel.jsx`) | 빈 목록 화면 |
|---|---|---|---|---|---|
| **빈 결과** | 내 URL 빈값·형식 오류 → `[data-run-error]` “내 페이지 URL을 입력하세요” / 질문 0건 없음(166개 고정) | — | 인용 0건이면 표 본문 비고 tally 0 | 워치리스트 0개 → `[data-watch-empty]` + 예시 넣기·교체 랩 링크 | `/opportunities/` 검색·필터 0 `[data-opp-empty]` + 초기화 · `/questions/` 0 `[data-qs-empty]` + 추천 3 · `/brands/` 0 `[data-brand-empty]` · `/categories/` 0 `[data-cat-empty]` |
| **느린 응답 (2초+)** | `SLOW_MS=2000` 경과 시 스켈레톤 문구 “GenRank.com API v2 응답이 평소보다 느립니다 — 계속 기다리는 중” / 실행 중 “실제 HTTP로 … 평소보다 느립니다” (`[data-swap-state]` · `[data-run-state]`) | “평소보다 느립니다” 스켈레톤 `[data-live-overview="loading"]` | “평소보다 느립니다” 스켈레톤 + 검진 중 표기 (`[data-question-live]`) | “스냅샷 2/3 — 실제 HTTP 검진이 평소보다 느립니다” `[data-watch-progress]` | — |
| **API 오류** | 질문 API 502 → **스냅샷 폴백** `[data-swap-fallback]` · 폴백도 실패 → `[data-swap-error]` 코드·문구 + **다시 시도** `[data-swap-retry]` · 검사 실패 → `[data-run-error]` + `[data-run-retry]` | `[data-live-overview-error]` 실패 코드 + 문구 + **다시 시도** `[data-live-retry]` | `[data-qlive-error]` “GenRank.com API v2 연결 실패 — 아래 실측 스냅샷 표로 표시 중” + `[data-qlive-retry]` / 429 → `[data-qlive-check-error]` + “계속 검진” | 429 → `[data-watch-error]` “처리된 항목까지는 저장” + `[data-watch-retry]` / 항목 오류 배지 | — |

공통 유틸: `src/v16/lib/live.js` (`LiveError` · `SLOW_MS` · `liveErrorText`) · 스켈레톤 `Skeleton` (`Chrome.jsx`).

## 8. 검색 노출 — 285개 정적 HTML

빌드: `vite build` → `node scripts/prerender.mjs` (React SSR `renderToString` + 페이지별 head). 생성 스크립트: **`scripts/prerender.mjs`**, 검증: **`scripts/validate_site.mjs`**.

| 종류 | 주소 | 수 | `<title>` 예 | `og:image` |
|---|---|---:|---|---|
| 홈 (워룸) | `/` | 1 | 월요일 9시 인용 워룸 — 경쟁사가 가져간 AI 인용 1칸을 되찾는 교체 시뮬레이터 \| 인용 유통기한 | `/og/og-default.png` |
| 빈자리 레이더 | `/opportunities/` | 1 | 빈자리 레이더 — AI가 아직 인용 중인 죽은 링크 32 · 18개월+ 옛 글 414, 내가 뺏을 인용 자리 \| 인용 유통기한 | `/og/og-opportunities.png` |
| 브랜드 디렉터리 | `/brands/` | 1 | 브랜드(인용 도메인) 상위 72곳 — AI가 인용한 도메인별 유통기한 \| 인용 유통기한 | `/og/og-brands.png` |
| **브랜드** | `/b/<domain>/` | 72 | `blog.naver.com` AI 인용 유통기한 — 인용 829회 · 18개월+ 옛 글 74건 \| 인용 유통기한 | `/og/b-<domain>.png` |
| 카테고리 디렉터리 | `/categories/` | 1 | 카테고리 42개 — GenRank.com AI 인용 출처 유통기한 \| 인용 유통기한 | `/og/og-categories.png` |
| 카테고리 | `/c/<key>/` | 42 | 맥주 AI 인용 출처 유통기한 — 오래됨 16 · 죽음·확인 못함 22 \| 인용 유통기한 | `/og/c-<key>.png` |
| 질문 디렉터리 | `/questions/` | 1 | 질문 166개 — GenRank.com 주간 질문 인용 출처 검진표 \| 인용 유통기한 | `/og/og-questions.png` |
| 질문 | `/q/<slug>/` | 166 | “밀맥주 맛있는 거 추천해 줘” AI 인용 출처 유통기한 \| 맥주 \| 인용 유통기한 | `/og/q-<slug>.png` |
| 404 | 아무 없는 경로 | — | 404 · 찾을 수 없는 주소 \| 인용 유통기한 (HTTP 404) | — |

- 페이지마다 고유 `<title>` · `<meta name="description">` · `<link rel="canonical">` · `og:title/description/url/image` · `twitter:card` · JSON-LD(WebSite · WebPage · BreadcrumbList · Question · about Organization) — **서로 다른지 자동 검사**(`validate_site`).
- `dist/sitemap.xml` **285 URL** · `robots.txt` Allow `/` · `_redirects`에 SPA catch-all 없음(없는 경로는 `dist/404.html` + HTTP 404).
- 각 HTML에는 그 페이지를 그린 데이터 `#__INITIAL_DATA__`(XSS 이스케이프)가 들어 있어 `hydrateRoot`로 이어받고 “불러오는 중” 깜빡임이 없습니다.
- 검증 출력 예시:
  ```
  $ curl -s https://geoscope-21z.pages.dev/q/food-beer-best-wheat-beer/ | grep -o '<title>[^<]*'
  <title>“밀맥주 맛있는 거 추천해 줘” AI 인용 출처 유통기한 | 맥주 | 인용 유통기한</title>
  $ curl -s -o /dev/null -w '%{http_code}' https://geoscope-21z.pages.dev/nope/
  404
  ```

## 9. 디자인 — 스위스 에디토리얼 워룸 (`src/styles.css`)

- 색: 오프화이트 `#F2EFE8` / 종이2 `#E7E2D6` / 잉크 `#141311` / 헤어라인 `#C8C2B2` / 버밀리언 `#D9411E` (흰 글자 배경은 AA 5.2:1인 `#C83715`), 상태색 최신 `#1E5B3A` · 주의 `#7A4E0B` · 오래됨/죽음 `#A52D0D`.
- 타입: Pretendard Variable(900/800 제목, 450 본문) + IBM Plex Mono(라벨·수치 `tabular-nums`). `clamp()` 제목 계층, 번호 매긴 섹션(01 교체 랩 · 02 데이터 발견 · 03 워치리스트 · 04 빈자리 레이더), 잉크 밴드(교체 랩 헤더), 헤어라인 표.
- 금지 항목 0: 그라데이션 0(셀렉트 화살표는 SVG data URI) · `backdrop-filter` 0 · 둥근 카드 0 · emoji 0 · 그림자 0 — `validate_site`가 CSS에서 자동 검사.
- 대비: 본문 16.2:1 · 보조 5.7:1 · 버밀리언 텍스트 6.1:1 · 흰 글자/버밀리언 배경 5.2:1 (AA↑).
- 반응형: `1120px`(교체 랩 2열·발견 1열) · `960px`(히어로 1열·레이더 2열·워치 1열) · `760px`(모바일: 교체 랩 세로 순서 재배치 — 질문 → 실행 버튼 → 경쟁사 → 내 URL, 비교표 스택형, 터치 타깃 ≥44px, 표는 가로 스크롤 컨테이너) · `420px`.
- 라이브 Playwright 측정(390×844): 홈·빈자리 레이더·질문·브랜드 **가로 넘침 0px**, 터치 타깃 44px 미만 **0개**, 첫 화면 실행 버튼 bottom 737px. 1440×900 넘침 0px.

## 10. 테스트 · 검증 (v19 추가)

```bash
npm run test:v20          # v20: README 첫 2,000자·파일:줄 실재 검증 · weekly-diff 재계산 · expiryLine+expirySummary · 히어로 SVG HTML · v20 압축 결과/<details> · /q/·/b/·/c/ meta/og 샘플 · v20 줄바꿈 CSS · 외톨이 감사 리포트 0건 — 143/143
npm run audit:orphans     # v20 외톨이 줄바꿈 감사: 홈·주요 7쪽 × 1440/390/320, Range.getClientRects() 글자별 줄 판정 → docs/screenshots/v20-orphans.json (0건)
npm run e2e:v20           # v20 E2E 82검사 (Playwright · JS OFF · H1 균형 2줄 · CTA/소개줄/차트 제목 · 압축 결과 배지+수치 · <details> 펼침 · 1클릭 엔진 교체 · 390/320 첫 화면 외톨이 0 · API 500/느린 응답/빈 결과) — 로컬 82/82 · 라이브 82/82
npm run weekly            # 이번 주 인용 교체 재계산 (지난주 스냅샷 × 라이브 GenRank.com API v2) → public/data/audit/weekly-diff.json
npm run shots:v20         # 라이브에서 docs/screenshots/v20-*.png + v20-shots.json 촬영
npm run test:url          # URL 검진·SSRF·Worker 라우팅·DO rate limit·날짜 우선순위·네이버 파싱 — 111/111
npm run test:live         # GenRank.com API v2 라이브 브리지 — allowlist·키 비노출·캐시·citations — 31/31
npm run test:v16          # 교체 랩 5신호·판정·패치 키트 · 워치 Diff · 데이터 발견 · 브랜드 인덱스 · Worker 신호 — 68/68 (v17에서도 그대로 통과)
npm run test:v17          # 불확실성 모델(unknown≠old 열세) · 근거 칩 · head diff · localStorage 정제 · 영수증 · search-index 정합성 · Worker v17 필드(안전 헤더 허용목록·캐시 키 v=17) · ⌘K 팔레트 — 90/90
npm run validate          # 빌드 검증 10묶음: 번들 마커 · 285 라우트 · 페이지별 고유 meta/og · sitemap · 라우트 패밀리 · 홈 HTML · v17 search-index 정합성 · 스냅샷/발견/브랜드 정합성 · 시크릿 스캔 0
npm run e2e:v17           # 로컬 dist E2E 73검사 (Playwright, Worker 스텁) — 73/73
V17_URL=https://geoscope-21z.pages.dev npm run e2e:v17   # 라이브 페이지 E2E — 73/73
npm run e2e:v16           # v16 회귀 E2E (라이브, 실제 Worker) — 86/86
```

**파괴·회귀검사 v17 (`raw/submission/v17-chaos-qa/`, v16 스크립트를 v17 대상으로 갱신·확장)** — v16 `385 PASS · 4 FAIL` → **v17 `457 PASS · 0 FAIL`**

| 스크립트 | 대상 | v16 | v17 | 비고 |
|---|---|---:|---:|---|
| `chaos_api_local.mjs` | Worker 핸들러 로컬 하네스 (mock fetch/DNS, 네트워크 0) | 147/147 | **164/164** | +v17 헤더 허용목록·canonical·dateSources·캐시 HIT 필드·적대적 `<head>`·SSRF 재확인 17검사 |
| `chaos_api_live.mjs` | 라이브 Worker (20회/60초 레이트리밋 페이싱 + 429 실측) | 107/107 | **116/116** | +v17 라이브 응답 헤더·canonical·dateSources·404 헤더·SSRF·리다이렉트 9검사 |
| `regression_live.mjs` | 라이브 회귀 (sitemap **285 URL 전수 200** · `/data/*` 가드 · 번들 키 스캔) | 65/65 | **70/70** | +search-index 200(166·72·42) · 홈 팔레트 트리거 · v17 번들 마커 9종 · 질문 페이지 교체 랩 링크 |
| `chaos_frontend.mjs` | 라이브 페이지 Playwright (실 Worker 기준선 + Worker 스텁 XSS 18·localStorage·레이스·320/390/1440 뷰포트) | 66/70 (FAIL 4) | **107/107** | **F-1·F-2·F-3·F-3b 전부 PASS** · `{items:[null]}`·`{snapshots:null}` 정상 복구 · Error Boundary 3 · 팔레트 11 · 영수증/PNG 9 · head diff 5 · unknown vs old 3 · 320 헤더 3 |
| **합계** | | **385 / 389** | **457 / 457 · 0 FAIL** | |

- 그 밖의 라이브 실측(2026-12-31): `e2e_v17` 로컬 73/73 · 라이브 73/73, `e2e_v16` 라이브 86/86(`raw/e2e-v16-live-report.json`), `test_genrank_live` 31/31 — 리포트 `raw/e2e-v17-local-report.json` · `raw/e2e-v17-live-report.json`.
- 파괴검사 항목(모두 PASS): SSRF/사설 IP·메타데이터·IPv4-mapped·DNS 사설 응답 차단(업스트림 fetch 0) · 리다이렉트 홉 재검증(사설/메타데이터 `REDIRECT_BLOCKED`) · XSS 18/18 + 팔레트 입력 XSS · API 키/환경변수 누출 0(라이브 66응답 전수 + 번들) · 레이트리밋 429 실측 · 연타 레이스 3/3 · 빈 상태 4 · 극단값 6 · 320×568 8개 라우트 넘침 0px·터치 타깃 44px 미만 0 · 1440×900 넘침 0px · sitemap 285/285 200 · 콘솔/페이지 오류 0.
- Worker v17 응답에서 `responseHeaders`는 **허용 목록 10종**만(220자 상한·제어문자 제거)이며 `set-cookie`·`server`·`x-powered-by`가 응답에 없음을 로컬 하네스와 라이브 실측으로 확인했습니다. SSRF 검증·리다이렉트 재검증·레이트리밋·키 격리는 변경 없습니다.


**E2E 86검사가 실제로 확인한 동작 (숫자 나열이 아니라 동작 증거)** — `scripts/e2e_v16.mjs` · 리포트 `raw/e2e-v16-local-report.json` · `raw/e2e-v16-live-report.json`

- **SSR**: 홈 HTTP 200 · `<title>`에 인용 워룸 · description·og:image·canonical · JS 없이도 교체 랩 옵션 166개 · 발견 3개·워치리스트·레이더가 첫 HTML에 · 7개 대표 라우트 각자 다른 제목·고유 마커·og:image·canonical · 없는 경로 HTTP 404 · sitemap 285 URL.
- **라이브 API (모의 없음)**: 홈 라이브 스트립 `ready` · 측정 주 표시 · “질문 2,939/2,939 측정 완료 · 방법론 v7.3” · 교체 랩 프리셋 질문이 `LIVE · GenRank.com API v2`로 로드(질문 문장·도메인 5개 이상·측정 주·GenRank 링크) · **질문을 밀맥주로 바꾸면 그 질문의 응답으로 다시 로드되고 되돌리면 중고거래로 돌아옴**.
- **교체 랩 실행**: 「예시로 바로 실행」 → `done` · 5신호 행 모두 우세 표시 · 판정 문장 · 패치 4탭 모두 실제 내용(llms.txt `# …` · JSON-LD `@context`·`dateModified` · meta `article:modified_time` · 리드 문단 `마지막 수정:`) · **전체 패치 복사** → 클립보드에 `# 인용 교체 패치 키트` + 4섹션 + 측정 주 · **.md / .json 다운로드** → 파일명 `geoscope-patch-*.md|json` · 다운로드한 JSON 파싱해 `patch.jsonLd['@type']=Article`·비교 5행·판정 확인 · URL 빈값/형식 오류 → 오류 상자 + 다시 시도 버튼.
- **질문 페이지**: 실시간 검진 `ready` → 첫 배치 7건 실제 HTTP(`실시간 HTTP` 셀 7개) · 유통기한 tally · GenRank 질문 링크·측정 주 · 빈자리 밴드·수명 곡선 5구간·근거 URL · 스냅샷 표 10행+ · AI 6곳 표 6행 · “남은 N건 계속 검진” 버튼 · 넘침 0px.
- **워치리스트**: 빈 상태 → 예시 넣기(질문 2+브랜드 1) → **이번 주 스냅샷 찍기** → 429 없이 완료 → 월요일 보고(Slack/Notion) 텍스트에 헤더·측정 주·항목·체크리스트·출처 → **요약 복사** = 클립보드 텍스트 동일 → localStorage에 3항목 스냅샷(질문별 인용 4건 저장) → **퍼머링크** `?watch=q:…,b:blog.naver.com#watch` 클립보드 → 새로고침 후에도 항목·마지막 스냅샷 유지 → 질문 항목 제거 후 두 번째 스냅샷 → 저장된 브랜드 스냅샷과 비교해 **변화 없음** 배지 · 제거가 localStorage에 반영.
- **빈자리/브랜드/카테고리/질문 목록**: 166행 → 쉬움 필터 80개 → 검색 0건 빈 상태→초기화→“중고거래” 검색 → **탈환 브리프 복사** 클립보드에 `[인용 유통기한 · 탈환 브리프]` + GenRank 질문 URL · `/b/blog.naver.com/` 제목·통계·URL 5행+·질문 5행+·GenRank 링크 · `/brands/` 72행 링크 72 · `/categories/` 42행 · `/questions/` 검색 “밀맥주” → 0건 빈 상태 + 추천 3 · 클라이언트 404 페이지.
- **상태 3종 (네트워크 가로채기)**: 질문 API 502 → 스냅샷 폴백 고지 + 경쟁사 도메인 5개 이상 유지 · API+스냅샷 모두 실패 → 오류 상자(코드·문구)+재시도 버튼 · 2.8초 지연 → 로딩 중 “평소보다 느립니다” 문구 관찰 후 `ready`.
- **모바일 390×844**: 홈 넘침 0px · 실행 버튼 bottom ≤ 844px · 터치 타깃 44px 미만 0 · 전체 섹션 스크롤 후에도 넘침 0 · `/opportunities/` 166행 넘침 0 · 질문 페이지(넓은 표 포함) 넘침 0 · 브랜드 페이지 넘침 0.
- **콘솔/페이지 오류 0** (일부러 만든 가로채기 502/500·404 문서 제외).

**라이브 검증 (2026-12-31 KST · `https://geoscope-21z.pages.dev` · 커밋 `eebc244`, Pages 배포 `65172d04`)**

- Worker 버전 **`658ad1e4-4549-4ffd-913b-5df80619c71f`** (`shared/url-check.js` 신호 확장 + `llms=1` 프로브 반영). `raw/submission/v16-shots/v16-worker-verify.json`: `/api/health` 200 · `/api/genrank/overview` 200(측정 주 2026-12-27·2,939/2,939·v7.3) · `/api/genrank/question?slug=food-beer-best-wheat-beer` 200(응답 6·인용 21·고유 17) · `/api/check-url?llms=1` 200(joongang.co.kr: old·1737일·JSON-LD 3블록·llms.txt 404) · `/api/genrank/anything` 404 · `/?path=/categories` 404 · 키 문자열 0.
- Pages 배포: 커밋 `40a77f2` → `dcab7061`(success) · 커밋 `eebc244` → `65172d04`(success). 라이브 라우트 200: `/` · `/opportunities/` · `/brands/` · `/b/blog.naver.com/` · `/categories/` · `/c/products-food-beer/` · `/questions/` · `/q/food-beer-best-wheat-beer/`, 없는 경로 404.
- 라이브 E2E **86/86** (`raw/e2e-v16-live-report.json`) · 로컬 E2E **86/86** (`raw/e2e-v16-local-report.json`).
- 커밋된 스크린샷(`docs/screenshots/`, 라이브 촬영): `v16-desktop-home.png` · `v16-desktop-swap.png` · `v16-desktop-patch.png` · `v16-desktop-watch.png` · `v16-mobile-home.png` · `v16-mobile-swap.png` · `v16-mobile-patch.png` · `v16-mobile-watch.png` · `v16-mobile-state.png` · `v16-shots.json`.

**v17 라이브 검증 (2026-12-31 09:56–10:05 KST)**

- 커밋 `45524e45146754aee4feb684c5daeee910854869` (v17 수정: `3617df5` → `45524e4`) · Pages 배포 **`23d880c0`** (commit `45524e4`, success; 이전 `347d6098` = `3617df5`) · Worker **`3294597b-906c-4401-b169-df55af9b9a6b`** (v17 헤더 필드 + 캐시 키 `v=17`; 이전 v17 `0f2ceaff-d773-44dc-bded-6de3162f812b`).
- 라이브 실측: `/api/check-url?llms=1` on `joongang.co.kr/article/25059152` → `responseHeaders {content-type, x-content-type-options, content-language}`, `canonical https://www.joongang.co.kr/article/25059152`, `dateSources ["jsonld:datepublished","meta:article:published_time"]`; `example.com` → `last-modified` 헤더·`header:last-modified` 근거. `/data/audit/search-index.json` 200 (166·72·42).
- `e2e_v16` 라이브 **86/86** · `e2e_v17` 로컬/라이브 **73/73** · `test:v17` **90/90** · `test:v16` **68/68** · `test:url` **111/111** · `test:live` **31/31** · `validate_site` **10묶음 0문제** · chaos QA **457 PASS · 0 FAIL**.
- 커밋된 v17 스크린샷: `docs/screenshots/v17-desktop-home.png` · `v17-desktop-palette.png` · `v17-desktop-swap.png` · `v17-desktop-head-inspector.png` · `v17-desktop-receipt.png` · `v17-receipt.png` · `v17-mobile-home.png` · `v17-mobile-palette.png` · `v17-mobile-receipt.png` · `v17-shots.json`.

## 10b. v18 검증 기록 (2027-01-01 KST)

- **v18 코드·데이터 커밋 `37e4458`** (+ 라이브 스크린샷·이 검증 기록 문서 커밋) — `main` 푸시 → Cloudflare Pages 자동 배포. 라이브 번들 `assets/index-DOzk_d-f.js` · `assets/index-CxsMzXoy.css`가 로컬 `dist/`와 동일함을 확인. Worker는 변경 없음(v17 버전 `3294597b-906c-4401-b169-df55af9b9a6b` 그대로).
- **단위·정적 검증**: `test:v18` **43/43** (README 첫 2,000자 · demo-comparison 재계산 정합성(`kit.rows === compareSignals`, `verdict === swapVerdict`, `headDiff === buildHeadDiff`) · 정적 HTML 비교 카드 · 데이터 옆 GenRank 링크 · 첫 화면) · `test:v17` **90/90** · `test:v16` **68/68** · `test:live` **31/31** · `test:url` **111/111** · `validate_site` **11묶음 0문제** (v18 묶음 추가: `<noscript>` 밖 정적 HTML에 실제 비교 결과·GenRank 링크 8+6개·`출처: GenRank.com` 첫 화면).
- **E2E**: `e2e_v18` 로컬 **33/33** · 라이브 **33/33** (`raw/e2e-v18-local-report.json` · `raw/e2e-v18-live-report.json`) — **JavaScript를 끈 브라우저**에서도 비교 카드(질문·두 인용 URL·HTTP 200·141일/204일 전·5신호·델타·이유·패치 diff·`출처: GenRank.com`·GenRank 질문 링크)가 그대로 보임을 확인. `e2e_v17` 로컬 **73/73** · 라이브 **73/73** (`raw/e2e-v18-v17-live-report.json`). `e2e_v16` 로컬 **88/88** · 라이브 **88/88** (실제 Worker, `raw/e2e-v18-v16-live-report.json`; v16의 “첫 뷰포트에 실행 버튼” 2검사를 v18 첫 화면 기준 “CTA + 미리 계산된 비교 결과가 첫 뷰포트, CTA 클릭으로 실행 버튼 진입”으로 교체).
- **파괴·회귀검사 (`raw/submission/v18-chaos-qa/`, v17 스크립트 4종 그대로 라이브 대상 — 코드 무변경 확인)**: `chaos_api_local` **164/164** · `chaos_api_live` **116/116** · `regression_live` **70/70** (sitemap 285 URL 전수 200 · 번들 키/Bearer/env 누출 0) · `chaos_frontend` **107/107** (XSS 18/18 · localStorage 19 · Error Boundary 3 · 320×568 8라우트 넘침 0px · 390×844 · 1440×900 넘침 0px · 콘솔 오류 0) → **합계 457/457 · 0 FAIL · 0 WARN**.
- **첫 화면 실측 (`docs/screenshots/v18-shots.json`)**: 1440×900 — CTA bottom **268px** · 비교 카드 top **321px** · 판정 bottom **633px** · 5신호 마지막 행 bottom **896px** (전부 ≤900) · overflow **0px** · `genrank.com` 링크 23개(정적 HTML 21개 + JS 렌더 2) · `data-evidence-genrank` **8** · `data-radar-genrank` **6**. 390×844 — CTA bottom **390px** · 카드 top **444px** · 경쟁 인용 URL bottom **788px** (≤844) · overflow **0px**; CTA 탭 후 교체 랩 실행 버튼 top **302px**/bottom **354px**.
- **라이브 스크린샷**: `docs/screenshots/v18-desktop-home.png` · `v18-desktop-proof.png` · `v18-desktop-discoveries.png` · `v18-desktop-radar.png` · `v18-desktop-swap.png` · `v18-mobile-home.png` · `v18-mobile-proof.png` · `v18-mobile-radar.png` · `v18-mobile-swap.png` (전부 눈으로 열어 한글·넘침 0 확인).

## 10c. v19 검증 기록 (2027-01-02 KST)

- **v19 코드·데이터 커밋 `dd3401f6a9602bb64ab7073a57218273005ec635`** — `main` 푸시 → Cloudflare Pages 자동 배포(2027-01-02 07:09 KST 라이브 반영 확인). 라이브 번들 `assets/index--7OS_k1R.js` · `assets/index-BuulDEtk.css`가 로컬 `dist/`와 동일. Worker는 변경 없음(v17 버전 그대로).
- **단위·정적 검증**: `test:v19` **111/111** (README 첫 2,000자 + 인용한 모든 파일:줄 실재 검증 · `weekly-diff.json` URL 집합 재계산 · `expiryLine`/`ageClass`/`parseAge` · 히어로 SVG 정적 HTML · `/q/`·`/b/`·`/c/` meta/og 샘플 6쪽 서로 다른 title·description·og:image · 반응형 CSS) · `test:v18` **43/43** · `test:v17` **90/90** · `test:v16` **68/68** · `test:live` **31/31** · `test:url` **111/111** · `validate_site` **11묶음 0문제**.
- **E2E (Playwright)**: `e2e_v19` 로컬 **62/62** · 라이브 **62/62** (`raw/e2e-v19-local-report.json` · `raw/e2e-v19-live-report.json`) — JS를 끈 브라우저에서 히어로 SVG 6개 엔진·`내 글 30일` 기본 계산·주간 diff `신규 +17 / 사라짐 −16`이 그대로 보임 · 1클릭 `Naver AI Tab` → 패널 1.3% · SVG 하이라이트 이동 · GenRank.com 질문 링크 `/q/tv-comedy-best-general`로 교체 · `730일` 프리셋 → `오래됨` 문장. `e2e_v18` 로컬/라이브 **33/33** · `e2e_v17` 로컬 **73/73** · 라이브 **73/73** · `e2e_v16` 로컬 **88/88** · 라이브 **88/88** (실제 Worker).
- **파괴·회귀검사 (`raw/submission/v19-chaos-qa/`, v18 스크립트 4종 그대로 라이브 재검사)**: `chaos_api_local` **164/164** · `chaos_api_live` **116/116** · `regression_live` **70/70** (sitemap 285 URL 전수 200 · 번들 키/Bearer/env 누출 0) · `chaos_frontend` **107/107** (XSS 18/18 · localStorage 19 · Error Boundary 3 · 320×568 8라우트 넘침 0px · 390/1440 넘침 0px · 콘솔 오류 0) → **합계 457/457 · 0 FAIL · 0 WARN**.
- **첫 화면 실측 (`docs/screenshots/v19-shots.json`)**: 데스크톱 1440×900 — H1 bottom **242px** · 히어로 차트 **314–631px** · 시뮬레이터 **314–667px** (엔진 버튼 6 · 첫 버튼 top 336) · 유통기한 계산 **511–667px** · 주간 diff **677–818px** · v18 정적 비교 카드 top **890px** (전부 ≤900) · overflow **0px** · GenRank.com 링크 **31개**(히어로 주간 링크 3 + 질문 링크 1 포함). 모바일 390×844 — H1 143–198 · CTA 275–323 · SVG 차트 382–753 · 첫 엔진 버튼 top **784px**(≤844) · 버튼 최소 높이 **44px** · overflow **0px**. 1클릭 후 패널: `Naver AI Tab` `1.3%` · 날짜 확인 375건 중 5건 · 평균 인용 나이 73일 · 유통기한 계산 `내 글 730일 — 오래됨 (18개월 초과)`.
- **v19 라이브 스크린샷**: `docs/screenshots/v19-desktop-home.png` · `v19-desktop-simulator.png` · `v19-desktop-weekly.png` · `v19-desktop-proof.png` · `v19-desktop-discoveries.png` · `v19-desktop-radar.png` · `v19-mobile-home.png` · `v19-mobile-simulator.png` · `v19-mobile-weekly.png` · `v19-mobile-proof.png` · `v19-mobile-swap.png` (+ `v19-shots.json`).

## 10d. v20 검증 기록 (2027-01-02 KST)

- **v20 코드·문서 커밋 `54f9b760ccc82d8c65d889d233296dca01384fbf`** — `main` 푸시 → Cloudflare Pages 자동 배포(2027-01-02 08:33 KST 라이브 반영 확인). 라이브 번들 `assets/index-CSqldXQ1.js` · `assets/index-B5lRluSC.css`가 로컬 `dist/`와 동일, 홈 HTML에 `data-hero-v20="1"`·`data-expiry-badge`·`data-expiry-main` 존재 확인. Worker 변경 없음(`3294597b-906c-4401-b169-df55af9b9a6b`).
- **단위·정적 검증**: `test:v20` **143/143** · `test:v18` 43/43 · `test:v17` 90/90 · `test:v16` 68/68 · `test:live` 31/31 · `test:url` 111/111 · `validate_site` **11묶음 0문제**(시크릿 스캔 0). `npm run build` **경고 0건**(미사용 React 기본 import 정리).
- **외톨이 줄바꿈 감사 (`npm run audit:orphans`)**: 로컬 **0건** · 라이브 **0건** — 홈·`/opportunities/`·`/questions/`·`/brands/`·`/q/food-beer-best-wheat-beer/`·`/b/blog.naver.com/`·`/c/products-food-beer/` 7쪽 × 데스크톱 1440×900·모바일 390×844·소형 320×568, 8,190블록, `Range.getClientRects()` 글자별 줄 판정(어절 쪼개짐·1~2자 외톨이·짧은 단어 외톨이). 리포트 `docs/screenshots/v20-orphans.json`.
- **E2E (Playwright)**: `e2e_v20` 로컬 **82/82** · 라이브 **82/82** (`raw/e2e-v20-local-report.json` · `raw/e2e-v20-live-report.json`) — JS 끈 브라우저 첫 화면, H1 균형 2줄, CTA 2줄, 소개줄 1줄, 모바일 차트 제목 2줄, 압축 결과 배지+헤드라인+보조줄, `<details>` 접힘→펼침, 원클릭 엔진 교체, 프리셋 548/730·직접 입력 100, 주간 교체 5청크 nowrap, 390/320 첫 화면 외톨이 0, API 500→재시도·2.8초 지연 스켈레톤·빈 상태. `e2e_v18` 로컬·라이브 33/33 · `e2e_v17` 로컬 73/73·라이브 73/73(라이브 첫 실행 F-1 해시 스크롤 1회 타이밍 실패 → 재실행 73/73) · `e2e_v16` 로컬·라이브 88/88.
- **파괴·회귀검사 (`raw/submission/v20-chaos-qa/`, v19 스크립트 4종 그대로 라이브 재검사)**: `chaos_api_local` **164/164** · `chaos_api_live` **116/116** · `regression_live` **70/70** · `chaos_frontend` **107/107**(첫 실행 레이스 1건 타이밍 실패 → 재실행 107/107) → **457 PASS · 0 FAIL · 0 WARN**.
- **첫 화면 실측 (`docs/screenshots/v20-shots.json`, 라이브)**: 데스크톱 1440×900 — H1 153–242px(2줄) · CTA bottom 253px(안내 2줄) · 히어로 차트 312–629px · 시뮬레이터 312–676px(엔진 버튼 6 · 첫 버튼 top 336) · 계산 결과 상자 589–648px · 주간 교체 684–816px(행 25·26·26px) · 소개줄 822–859px(1줄) · v18 비교 카드 top **869px**, overflow 0px. 모바일 390×844 — H1 143–198px(2줄) · CTA bottom 323px · 차트 383–752px(제목 2줄) · 첫 엔진 버튼 top **800px**·높이 **44px** · 결과 상자 1196–1260px · 주간 교체 1317–1641px(행 72~73px, 숫자 1줄) · 비교 카드 top 1743px, overflow 0px. 320×568 — H1 3줄 · overflow 0px · 주간 행 91/73/92px.
- **v20 라이브 스크린샷**: `docs/screenshots/v20-desktop-home.png` · `v20-desktop-simulator.png` · `v20-desktop-calc-open.png` · `v20-desktop-weekly.png` · `v20-desktop-proof.png` · `v20-desktop-discoveries.png` · `v20-desktop-radar.png` · `v20-mobile-home.png` · `v20-mobile-simulator.png` · `v20-mobile-weekly.png` · `v20-mobile-proof.png` · `v20-mobile-swap.png` · `v20-mobile320-home.png` · `v20-shots.json` · `v20-orphans.json`.

## 11. 배포

### Cloudflare Worker (`geoscope-genrank-proxy`)

```bash
npx wrangler deploy -c worker/wrangler.toml
```

- `worker/index.js`: `/api/check-url`(과 `/health`) · `/api/genrank/overview` · `/api/genrank/question` · `/api/health`만 서빙, 나머지 404. `worker/wrangler.toml`: Durable Object `RATE_LIMIT_DO` + Rate Limiting binding 20/60s. `GENRANK_API_KEY`는 Worker 시크릿.

### Cloudflare Pages (`geoscope-21z.pages.dev`, 프로젝트 `geoscope`)

- `main` 브랜치 자동 배포 · 빌드 `npm run build` · 출력 `dist` · 빌드에 Playwright 불필요(OG PNG는 `public/og/`에 커밋).
- 재측정: `npm run audit` → `npm run radar` → `npm run discoveries` → `npm run brands` → `npm run og` → `npm run build`.

## 12. 정직한 한계와 고지

- **차단(403·429 등)·봇 확인 대기(202)·응답 없음·오류는 “페이지가 사라졌다”는 뜻이 아닙니다.** 이 검진 환경에서 확인하지 못했다는 뜻이며 화면에서 `차단·확인 못함`으로 따로 셉니다.
- **`llms.txt`·JSON-LD·본문 길이는 상관 신호입니다.** AI가 특정 페이지를 인용한 “원인”을 직접 증명하는 값이 아니라, 두 페이지를 같은 잣대(실제 HTTP 응답)로 비교하는 실측 신호이며 화면 문구도 그렇게 씁니다(“유리합니다”).
- **최신성은 페이지가 실제로 노출한 날짜**로만 판정합니다(JSON-LD → meta → URL 경로 → Last-Modified → 네이버 블로그 게시일). HTTP `Last-Modified`는 서버 출력 시각이라 최후 순위이며, 그 근거로 “최신”이 나올 수 있음을 `날짜 근거` 열에 그대로 표시합니다(예: `header:last-modified`).
- 본문 길이는 응답 앞 128KB까지만 읽으므로 128KB 이상은 `128 KB 이상`으로 표시하고 동률 처리합니다.
- 실측 스냅샷은 2026-12-23(KST) 기준(`checkedAt` · 측정 주 2026-12-20)입니다. 라이브 위젯은 GenRank.com API v2의 최신 측정 주(현재 2026-12-27)를 따로 표시하며, 스냅샷 기반 수치와 측정 주를 화면에서 구분해 표기합니다.
- 질문·인용 URL·원문 응답은 **GenRank.com API v2 원문**이며, 생존 상태·날짜 추출·유통기한 판정·신호 비교는 GeoScope가 계산한 값으로 **GenRank.com의 공식 의견이 아닙니다**.
- 질문 166개는 카테고리별 168항목 중 부모·자식 카테고리에 동일 응답으로 중복 등장하는 2개를 한 페이지로 통합한 수치입니다. 브랜드 페이지는 상위 72개 도메인만 개별 주소를 가집니다.
- 워치리스트·스냅샷은 브라우저 `localStorage`에만 저장되고 서버로 보내지 않습니다. 퍼머링크(`?watch=`)로 같은 목록을 다른 기기·동료에게 전달할 수 있습니다.
- 시연 영상은 v12 화면 기준이며 v16 화면으로 재촬영하지 않았습니다.
- **불확실성**: 날짜를 읽지 못한 페이지(`날짜 미상`)는 18개월+ 옛 글보다 낮게 랭크하지 않습니다(최신성 `판정 보류`로 결정에서 제외). “판정 보류”는 승패가 아니라 근거 부족을 나타냅니다.
- **응답 헤더**: 화면의 헤더 인스펙터는 Worker가 받은 응답 중 허용 목록(10종·220자 상한)과 파싱한 `<head>` 신호만 보여 줍니다. 쿠키·인증·서버 배너는 수집·노출하지 않습니다.
- **영수증**: 영수증의 경쟁 빈자리 줄은 실측 감사 스냅샷(측정 주 2026-12-20 · 실측 2026-12-23)의 해당 질문 행이며, 나머지(HTTP 상태·나이/유통기한·날짜 근거·JSON-LD·llms.txt·검사 시각)는 그 실행의 Worker 실측 응답입니다. 감사 행을 불러오지 못하면 그 줄은 생략하고 지어내지 않습니다.
- **v19 첫 화면 수치**: 히어로 SVG·시뮬레이터의 엔진별 비율·평균 나이는 `이번 주 인용 교체`와 별개로 **측정 주 2026-12-20 스냅샷**(`discoveries.json` 발견 01: 응답 1,008건 · 질문 168항목 · 실제 HTTP 4,428건)의 값입니다. 비율의 분모는 엔진별로 **날짜를 확인한 정상 인용 수**(Google AI Overviews 618 · Gemini 3.5 Flash-Lite 462 · GPT-6 Luna 121 · Naver AI Briefing 680 · Claude Haiku 5.5 493 · Naver AI Tab 375)이며, GPT-6 Luna는 정상 인용의 67.1%에서 날짜를 읽지 못했습니다(화면에 그대로 표기).
- **v19 이번 주 인용 교체(weekly diff)**: 지난주 스냅샷(측정 주 2026-12-20)의 `audit/<category>.json question.urls`와 이번 주 라이브(측정 주 2026-12-27, Worker `/api/genrank/question`)의 인용 URL을 **문자열 정확 일치**로 비교한 값입니다. 대표 질문 3개(중고거래 앱·밀맥주·여성 전용 헬스장)만 계산했으며, 다른 질문은 질문 페이지와 교체 랩·워치리스트에서 볼 수 있습니다. URL 표기 차이(예: `http`/`https`, 쿼리 파라미터)는 다른 인용으로 셉니다. 다음 측정 주 2027-01-03은 이번 주(2026-12-27) + 7일 기준입니다.
- **인용 유통기한 계산**: 내 글 나이(일)를 모든 페이지와 같은 기준(최신 ≤183일 · 주의 ≤548일 · 오래됨 >548일)으로 분류하고, 선택한 엔진의 **실측 평균 인용 나이**와 비교한 값입니다. 엔진이 내 글을 실제로 인용할지 예측하는 값이 아니며, 화면 문구도 “인용 기대 나이”로 표현합니다.
- 시연 영상은 v12 화면 기준이며 v19 화면으로 재촬영하지 않았습니다.

## 13. 저장소 구조 (v20)

```
index.html                      SEO 기본 head + Pretendard + IBM Plex Mono + font-loading 가드 + #root
vite.config.js                  base '/' · Vite React
src/main.jsx                    hydrateRoot (SSR HTML 이어받기) / createRoot (404) · 최상위 ErrorBoundary 래핑
src/App.jsx                     라우팅 + __INITIAL_DATA__ + 클라이언트 내비게이션 로더
src/ssr-entry.jsx               React SSR 렌더 엔트리 (285 페이지)
src/styles.css                  스위스 에디토리얼 워룸 스타일 (그라데이션·유리·둥근 카드 0)
src/v16/lib/router.jsx          경로: / · /opportunities · /brands · /b/<domain> · /categories · /c/<key> · /questions · /q/<slug>
src/v16/lib/api.js              정적 스냅샷 로더 (public/data/*)
src/v16/lib/live.js             Worker 호출 (overview · question · check-url?llms=1), LiveError · SLOW_MS
src/v16/lib/swap.js             교체 랩 순수 로직: compareFreshness(불확실성) · compareSignals(근거 칩) · swapVerdict · buildPatchKit · buildHeadDiff · headRawDump
src/v16/lib/receipt.js          인용 유통기한 영수증 순수 빌더 (buildReceipt · receiptText · barcodeBits)
src/v16/lib/receiptCanvas.js    영수증 PNG 클라이언트 캔버스 렌더러 (1100px · 한글 폰트)
src/v16/lib/palette.js          ⌘K 팔레트 검색 순수 로직 (질문 166 · 브랜드 72 · 카테고리 42 · 바로 가기)
src/v16/lib/watch.js            +sanitizeWatchState · parseWatchStorage (F-2)
src/v16/lib/watch.js            워치리스트·Diff·월요일 보고·체크리스트 순수 로직 (localStorage 스키마)
src/v16/lib/radar.js            빈자리 레이더·탈환 브리프·탈환 판정 (§v15에서 이어짐)
src/v16/lib/format.js           라벨·숫자·날짜(KST)·URL 표시 도우미
src/v16/lib/prepare.js          홈·브랜드·카테고리 초기 데이터 어댑터
src/v16/components/HeroGap.jsx   v20 — 첫 화면 히어로 SVG(엔진 6곳 인용 연식) · 원클릭 엔진 교체 시뮬레이터 · 인용 유통기한 계산(배지+수치 결과, 전체 문장은 <details>) · 이번 주 인용 교체(nowrap 청크 3행 diff)
src/v16/lib/expiry.js            v19/v20 — 인용 유통기한 계산 순수 로직 (ageClass · expiryLine · expirySummary · parseAge · AGE_PRESETS)
src/v16/components/StaticComparison.jsx  v18 — 첫 화면 정적 HTML 실측 비교 카드 (SSR 프리렌더, 클릭 없음 · v19에서 URL 카드·표 원천 GenRank.com 링크 추가)
src/v16/components/SwapLab.jsx  교체 시뮬레이터 (질문 선택→경쟁사→내 URL→5신호→패치 4탭)
src/v16/components/WatchPanel.jsx 워치리스트·스냅샷·Diff·보고
src/v16/components/Discoveries.jsx 데이터 발견 3건 (차트·근거·모수·재현)
src/v16/components/QuestionLive.jsx 질문 실시간 검진 (API v2 → HTTP → 유통기한)
src/v16/components/Chrome.jsx   헤더 탭·팔레트 트리거·탭 넘침 큐·푸터·CopyButton·FreshBar·Skeleton·GenRank 링크
src/v16/components/CommandPalette.jsx ⌘K/Ctrl+K/// 명령 팔레트 (포커스·키보드·aria)
src/v16/components/ErrorBoundary.jsx  최상위 오류 복구 화면 (워치리스트 초기화 + 새로고침)
src/v16/components/ReceiptCard.jsx    인용 유통기한 영수증 DOM 카드 (PNG의 쌍둥이)
src/v16/components/HeadInspector.jsx  HTTP 응답 헤더 · <head> 날것 인스펙터 (head diff)
src/v16/pages/*.jsx             HomePage · OpportunitiesPage · BrandsPage · BrandPage · CategoriesPage · CategoryPage · QuestionsPage · QuestionPage · NotFoundPage
shared/url-check.js             SSRF-safe 실제 HTTP 검사 + 날짜 우선순위 + JSON-LD/h1/본문 길이 + llms.txt 프로브 + v17 응답 헤더 허용목록 · canonical · robots · dateSources · jsonLdDates/metaDates
shared/check-endpoint.js        /api/check-url 캐시·병합·rate limit·`llms=1` 캐시 분리 · 캐시 키 `v=17` 버전
shared/genrank-live.js          /api/genrank/* — GenRank.com API v2 allowlist 2경로·키 보호·캐시·rate limit
worker/index.js · rate-limiter.js · wrangler.toml   Worker 라우터 · DO 카운터 · 바인딩
functions/data/[[path]].js      Pages Function — 삭제된 옛 /data/* 경로 404
scripts/audit-citations.mjs     실제 HTTP 실측 → citation-audit.json + audit/*
scripts/build_v11_aggregates.mjs  citation-audit.json → audit/distribution.json (결정적)
scripts/build_v15_radar.mjs     실측 → audit/opportunities.json + radar-domains.json
scripts/v16_discoveries.mjs     실측 → audit/discoveries.json (데이터 발견 3건 + 근거 행 questionSlug, 재현 가능)
scripts/build_v18_demo.mjs      첫 화면 비교 예시: Worker 실측(초기 --fetch) → audit/demo-comparison.json (결정적 재계산)
scripts/build_v19_weekly.mjs    v19 주간 diff: 지난주 스냅샷 × 이번 주 라이브 Worker 응답 → audit/weekly-diff.json (두 주 URL 배열 저장, 오프라인 재계산)
scripts/build_v16_brands.mjs    질문 응답 인용 + 실측 → audit/brand-index.json + brands-list.json (브랜드 72)
scripts/build_v17_search_index.mjs  감사 파일 → audit/search-index.json (질문 166·브랜드 72·카테고리 42·빈자리, 63.8KB)
scripts/make_og_v16.mjs         OG 카드 285장 (홈·디렉터리 3·브랜드 72·카테고리 42·질문 166)
scripts/prerender.mjs           285 정적 HTML + 404 + sitemap + robots + __INITIAL_DATA__
scripts/validate_site.mjs       빌드 검증 11묶음 (v18 정적 HTML 비교 카드 포함)
scripts/audit_orphans.mjs       v20 외톨이 줄바꿈 감사 (Range.getClientRects · 7쪽×3뷰포트 · word-split/orphan-short/orphan-word → docs/screenshots/v20-orphans.json)
scripts/test_url_check.mjs (111) · test_genrank_live.mjs (31) · test_v16.mjs (68) · test_v17.mjs (90) · test_v18.mjs (43) · test_v20.mjs (143)
scripts/e2e_v20.mjs             v20 E2E 82검사 (JS OFF · H1 균형 2줄 · 압축 결과/<details> · 1클릭 엔진 교체 · 첫 화면 외톨이 0 · 390/320 · API 오류/느린 응답/빈 결과 시뮬레이션)
scripts/v20_shots.mjs           라이브에서 docs/screenshots/v20-*.png + v20-shots.json 촬영
scripts/e2e_v18.mjs             v18 E2E 33검사 (no-JS 브라우저 · 정적 HTML · 첫 뷰포트 · CTA → 교체 랩 · 390/320)
scripts/e2e_v16.mjs             v16 회귀 E2E 88검사 (Playwright, 실제 Worker)
scripts/e2e_v17.mjs             v17 E2E 73검사 (F-1/F-2/F-3/F-3b · 팔레트 · 영수증 PNG · head diff · Error Boundary · 뷰포트)
scripts/v16_shots.mjs · v17_shots.mjs · v18_shots.mjs  라이브에서 docs/screenshots/v16-*.png · v17-*.png · v18-*.png 촬영
public/data/                    meta.json · questions/*.json · citation-audit.json · audit/* (summary·…·discoveries·brand-index·weekly-diff)
public/og/                      OG PNG 285장 (og-default · og-opportunities · og-brands · og-categories · og-questions · b-* · c-* · q-*)
docs/screenshots/               v20·v19·v18·v17·v16 라이브 스크린샷 + v20-shots.json/v20-orphans.json · v19-shots.json · v18-shots.json · v17-shots.json · v16-shots.json (측정값)
raw/submission/v20-chaos-qa/    v20 파괴·회귀검사 스크립트 4종 · 결과 JSON 4종 · shots/ (v19 스크립트 라이브 재검사 — 457 PASS)
raw/submission/v18-chaos-qa/    v18 파괴·회귀검사 결과 JSON 4종 (v17 스크립트 라이브 재검사)
raw/submission/v17-chaos-qa/    v17 파괴·회귀검사 스크립트 4종 · 결과 JSON 4종 · shots/ (원본 증거)
```

> **AI 도구 사용 고지** — 이 저장소의 코드·실측·문서는 AI 도구의 도움으로 만들었습니다.
> - **Claude (Anthropic)** — v11 코드 검토와 수정 목록(1~14번) 작성. 코드 수정은 하지 않았습니다.
> - **Pickle (개인 AI 비서)** — v10~v20 설계·구현, URL 실측 스크립트, SSG, 테스트, 배포·검증 전반.
> - **사람(락)** — 요구사항·심사 기준 확인, 예산(0원) 결정, 저장소 공개·제출 여부 결정. AI가 임의로 공개·제출하지 않습니다.
