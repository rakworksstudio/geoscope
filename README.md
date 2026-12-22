# 인용 유통기한 · GeoScope (v10)

> **AI 6곳이 추천 근거로 댄 출처, 지금 살아 있고 최신 글인가요?**

GenRank.com API v2의 이번 주 질문·AI 6곳 추천 답변에서 **인용된 URL을 실제 HTTP로 호출**해 생존 상태(200·404·410·403·429·무응답)와 발행·수정일, 페이지 제목을 실측하는 **인용 출처 생존·유통기한 검진 서비스**입니다. 기존의 순위 대시보드·브랜드 리포트·AI 의견 비교 화면은 주연에서 내리고, “AI가 추천 근거로 댄 링크가 지금도 살아 있는가”라는 단일 관점으로 전면 재설계했습니다.

- 라이브: **https://geoscope-21z.pages.dev/**
- API 프록시·URL 검진 Worker: **https://geoscope-genrank-proxy.henemi-remote.workers.dev**
- 저장소: `rakworksstudio/geoscope` (**Private 유지**)
- GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작(참가번호 0049) · GenRank.com과 별도로 운영되는 독립 서비스

---

## 1. 누구를 위한 무엇인가

AI 추천을 믿고 사기 전에 확인하는 사람, 그리고 AI가 인용할 글을 쓰기 전에 자기 글의 링크 상태를 확인하는 사람을 위한 도구입니다.

- 홈 첫 화면에서 ① **내가 가진 URL 한 개를 즉시 실시간 검진**(Worker `/api/check-url`)하거나 ② **42개 카테고리 / 166개 질문의 인용 URL 전체 검진표**를 열 수 있습니다.
- 카테고리·질문마다 별도 정적 URL(`/c/{category-key}/`, `/q/{question-slug}/`)이 있고, 검진표에서 **낡거나 위험한 인용만 필터**한 뒤 **Markdown 체크리스트 / CSV / 공유 링크를 복사**해 교체·갱신 작업 목록으로 바로 쓸 수 있습니다.
- 질문 페이지에서는 **AI 6곳별로 어떤 URL을 근거로 댔는지**, 그 URL이 지금 정상인지·오래됐는지·죽었는지·차단됐는지와 원문 응답 발췌를 함께 봅니다.
- 모든 카테고리·질문에 GenRank.com 원본 페이지 링크(`https://www.genrank.com/ko-kr/c/{key}`, `https://www.genrank.com/ko-kr/q/{slug}`)와 측정 주(`2026-12-20`), 실측 시각(`checkedAt`)을 표시합니다.

---

## 2. 2026-12-22 실측 결과 (지어낸 값 없음)

`scripts/audit-citations.mjs`가 42개 카테고리 · 166개 질문(카테고리별 168개 항목, 부모·자식 카테고리에 중복 등장하는 2개 질문은 동일 응답이라 한 페이지로 통합)의 **고유 인용 URL 4,513개**를 실제로 HTTP GET 요청(Range, 리다이렉트 수동 추적, 5초 타임아웃)해 측정한 결과입니다. 확인하지 못한 것은 `blocked`/`timeout`/`error`/`unknown`으로 그대로 남겼습니다.

| 구분 | 개수 |
|---|---:|
| 실측 고유 인용 URL | 4,513 |
| 정상 응답 (HTTP 2xx) | 3,171 |
| 죽은 링크 (HTTP 404·410) | 23 |
| 접근 차단 (401·403·405·406·409·418·429·451…) | 864 |
| 응답 없음 (5초 타임아웃) | 42 |
| 응답 오류 (네트워크·TLS·5xx 등) | 406 |
| 검사 불가 (DNS 실패·비표준 포트·내부 주소 차단) | 7 |
| 유통기한 — 최신 (6개월 이내) | 875 |
| 유통기한 — 주의 (6~18개월) | 342 |
| 유통기한 — 오래됨 (18개월+) | 263 (정상 응답 기준) |
| 유통기한 — 날짜 미상 | 3,033 전체 / 정상 응답 중 1,691 |

**실제로 확인된 대표 사례**

- `https://www.newswire.co.kr/newsRead.php?no=246361` — JSON-LD `dateModified` **2007-05-01**, AI가 “여성 전용으로 다니기 좋은 헬스장 브랜드” 추천 근거로 인용.
- `https://www.clien.net/service/board/cm_car/1878728` — `article:published_time` **2011-07-26**, “자동차 실내 크리닝 잘하는 업체” 질문 인용.
- `https://www.clien.net/service/board/cm_iphonien/3370061` — `article:published_time` **2012-10-10**, “가장 좋은 영상 스트리밍 앱은?” 질문 인용.
- `https://7784doctorate.tistory.com/entry/2026%EB%85%84-%EC%A3%BC%EC%9A%94-%EC%A6%9D%EA%B6%8C%EC%82%AC-%EC%8B%A0%EA%B7%9C-%EA%B0%80%EC%9E%85-%ED%98%9C%ED%83%9D...` — 실제 요청 **HTTP 404**, “주식 계좌 만들려는데 증권사 어디가 좋아?” 질문 인용.
- `https://cndnw.co.kr/cases.php?boardid=cases&idx=60&mNum=0&mode=view&sNum=1` — 실제 요청 **HTTP 410**, “효도폰 추천” 질문 인용.
- `https://www.hankyung.com/article/2025111667721` — **HTTP 403 접근 차단**(봇 차단), AI 3곳이 “모임통장 만들기 좋은 은행” 질문에 인용. “사라짐”이 아니라 “이 검진 환경에서 확인 못 함”으로 표시.

---

## 3. 동작 구조

```
GenRank.com API v2 (주간 질문·AI 6곳 원문 응답·인용 URL)
        │
        ├─ 정적 스냅샷  public/data/questions/{category}.json · categories/ · meta.json …
        │        │
        │        ├─ scripts/audit-citations.mjs  ── 실제 HTTP 실측(SSRF-safe)
        │        │        └─ public/data/citation-audit.json (전체 URL 결과)
        │        │           public/data/audit/summary.json · categories-index.json · questions-index.json
        │        │           public/data/audit/{category}.json (카테고리별 결과)
        │        │
        │        └─ npm run build (vite build + scripts/prerender.mjs, React SSR)
        │                 └─ dist/index.html · dist/c/{key}/index.html · dist/q/{slug}/index.html
        │                    dist/sitemap.xml · dist/robots.txt · dist/og/*.png
        │
        └─ Cloudflare Worker  https://geoscope-genrank-proxy.henemi-remote.workers.dev
                 ├─ /?path=/categories/...            GenRank API v2 프록시(GENRANK_API_KEY 시크릿)
                 └─ /api/check-url?url=...            실시간 URL 생존·유통기한 검진 (SSRF 방어·캐시·rate limit)
```

### 사용한 GenRank.com API v2 경로

GenRank.com API 문서: https://www.genrank.com/api/v2/docs.md

- `GET /categories` — 카테고리 트리
- `GET /categories/{key}/rankings`·`/matrix`·`/citations`·`/history`·`/graph`·`/questions` — 카테고리별 주간 데이터(정적 스냅샷 원문)
- `GET /questions/results`·`/questions/{slug}/results` — 질문별 AI 6곳 원문 응답과 인용 URL
- `GET /models`·`/sources` — AI 6곳 정의·출처 통계
- Worker 프록시 화이트리스트는 위 경로와 `language`·`scope`·`limit`·`offset`·`q`·`week`·`weeks`·`top`·`nodes`·`min_answers`·`domains`·`urls`·`slugs`·`updated_since` 파라미터만 허용합니다.

### URL 실측 방식 (`shared/url-check.js` + `shared/check-endpoint.js`)

1. **SSRF 방어**
   - `http:`/`https:`만 허용, 사용자 이름·비밀번호 포함 URL 거부, 표준 포트(80·443) 외 포트 거부
   - `localhost`·`*.localhost`·`*.local`·`*.internal`·단일 라벨 내부 호스트, 메타데이터 호스트 차단
   - IPv4 사설·루프백·링크로컬(169.254.169.254 포함)·CGNAT·멀티캐스트·예약 대역, IPv6 루프백(`::1`)·ULA(`fc00::/7`)·링크로컬(`fe80::/10`)·IPv4-mapped(`::ffff:127.0.0.1`) 차단
   - 호스트 이름은 **DNS-over-HTTPS(`cloudflare-dns.com`)로 A/AAAA를 조회**해 사설 IP로 풀리면 차단
   - 리다이렉트는 `redirect: 'manual'`로 최대 5회 직접 추적하며 **매 홉마다 같은 SSRF 검증을 다시 수행** (사설 IP로의 리다이렉트는 `REDIRECT_BLOCKED`로 즉시 중단)
2. **실제 요청**: `GET` + `Range: bytes=0-131071`(최대 128KB만 읽음), 타임아웃 5초, `User-Agent: GeoScope-CitationAudit/1.0`
3. **생존 상태 분류**: 2xx `alive` / 404·410 `dead` / 401·403·405·406·409·418·429·451 `blocked` / 타임아웃 `timeout` / 그 밖의 5xx·네트워크·TLS `error` / 검증 실패 `invalid`
4. **날짜 추출(페이지가 실제로 노출한 것만)**
   - HTML `<meta property="article:published_time" | "article:modified_time" | "og:updated_time">`, `datePublished`/`dateModified`/`pubdate`
   - JSON-LD `datePublished`·`dateModified`·`dateCreated`·`uploadDate`
   - URL 경로의 명시적 날짜(`/YYYY/MM/DD/`, `/YYYY/MM/`, `YYYY-MM-DD`) — `/notice/1943`, `jenny-2018` 같은 ID·계정명은 날짜로 오인하지 않도록 제외
   - HTTP `Last-Modified` 헤더(다른 날짜 표기가 없을 때 최후 fallback)
   - 우선순위: 명시적 수정일 → 명시적 발행일 → URL 경로 날짜 → `Last-Modified`. 미래 날짜·파싱 불가 값은 버리고, 없으면 **`unknown`(날짜 미상)**으로 남깁니다. **가짜 날짜·추정 상태를 지어내지 않습니다.**
5. **유통기한 판정**: 확인된 가장 최근 날짜 기준 `fresh` ≤ 183일(약 6개월), `caution` ≤ 548일(약 18개월), `old` > 548일, 날짜 없음 `unknown`
6. **Worker 안정화**: 결과를 24시간 캐시(Cache API + isolate 메모리), 동일 URL 동시 요청 병합, IP당 분당 20회 rate limit(HTTP 429 + `Retry-After`), 응답에 `X-Check-Cache: HIT|MISS|COALESCED`
7. **직접 응답 예시**
   ```bash
   curl 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/api/check-url?url=https%3A%2F%2Fexample.com%2F'
   # → {"ok":true,"status":"alive","httpCode":206,"pageTitle":"Example Domain","freshness":"fresh",...}
   curl 'https://geoscope-genrank-proxy.henemi-remote.workers.dev/api/check-url?url=http%3A%2F%2F169.254.169.254%2F'
   # → HTTP 400 {"ok":false,"code":"PRIVATE_ADDRESS",...}
   ```

### 정적 페이지(SSG)와 검색 노출

- `vite build` 후 `scripts/prerender.mjs`가 React SSR로 **209개 정적 HTML**을 생성합니다: 홈 1 + 카테고리 42 + 질문 166(중복 슬러그 2개는 동일 응답이라 1페이지로 통합).
- 각 HTML의 `<div id="root">` 안에 실제 검진 요약·인용 URL 표(또는 질문의 AI 6곳별 인용)·측정 주·GenRank 링크가 들어 있고, 페이지마다 고유 `<title>`, `<meta name="description">`, `<link rel="canonical">`, `og:title`, `og:description`, `og:image`, `twitter:card`가 있습니다.
- `dist/sitemap.xml` 209 URL, `dist/robots.txt`(`Allow: /`, noindex 없음), `dist/og/og-default.png` + 카테고리별 `dist/og/c-{key}.png`(1200×630 실제 PNG).
- SPA 라우팅도 `/c/{key}/`, `/q/{slug}/` 실제 경로를 사용(`history.pushState` + `popstate`)하며, Cloudflare Pages는 정적 생성된 `index.html`을 첫 응답으로 서빙합니다. 정적 페이지가 없는 경로만 `_redirects`로 SPA `index.html`을 반환합니다.

### 디자인

- 인쇄된 사실 확인지 / 편집부 교정지 스타일: 따뜻한 종이색 `#F6F5F0`, 잉크 `#171714`, 얇은 먹선 `#D8D6CE`, 상태색은 정상 `#1F5E3B`·주의 `#85500F`·오래됨/죽음 `#A62C22`의 **텍스트·작은 도트**만 사용.
- 파란/보라 그라데이션, 이모지 아이콘, 카드 색 띠, 유리 상자, 반복 카드 격자 없음. 표·목록·가로 괘선 중심.
- Pretendard 가변 서브셋, 숫자 `tabular-nums`, URL·HTTP 코드는 모노스페이스.
- 데스크톱(1440×900) · 모바일(375×812) 가로 넘침 0, WCAG AA 대비 미달 0 (자체 검사).

---

## 4. 로컬 실행 (3줄)

```bash
npm ci
npm run build      # vite build + prerender (209 정적 페이지)
npm run preview    # http://localhost:4173
```

실측 캐시를 새로 만들려면(네트워크 필요, 수 분 소요):

```bash
npm run audit      # scripts/audit-citations.mjs → public/data/citation-audit.json + audit/*
```

OG 이미지를 다시 만들려면(선택, 생성된 PNG는 `public/og/`에 커밋됨):

```bash
PW_MODULE=/path/to/playwright npm run og
```

### 테스트

```bash
npm run test:url     # URL 검진·SSRF·Worker 엔드포인트 단위 테스트
npm run test:proxy   # GenRank 프록시 테스트
npm run validate     # 빌드·SSG·실측 데이터 정합성·시크릿 스캔
npm run e2e:v10      # 로컬 dist E2E (Playwright, 스크린샷 raw/v10-shots/)
V10_URL=https://geoscope-21z.pages.dev/ npm run e2e:v10   # 라이브 E2E + 실제 Worker 호출
```

Playwright는 `PW_MODULE`로 모듈 경로를 지정할 수 있고, 없으면 `playwright` 패키지를 찾습니다. 스크린샷은 `raw/v10-shots/`(gitignored), 리포트는 `raw/e2e-v10-report.json`에 저장됩니다.

---

## 5. 배포

### Cloudflare Worker (`geoscope-genrank-proxy`)

```bash
npx wrangler deploy -c worker/wrangler.toml
# 시크릿은 최초 1회만:
npx wrangler secret put GENRANK_API_KEY -c worker/wrangler.toml
```

- `worker/index.js`는 `/api/check-url`(와 `/api/check-url/health`) 요청을 `shared/check-endpoint.js`로, 나머지는 기존 GenRank API 프록시(`shared/genrank-proxy.js`)로 라우팅합니다.
- `GENRANK_API_KEY`는 Worker 시크릿으로만 존재하며 저장소·번들·로그·화면에 노출하지 않습니다. `wrangler deploy`는 기존 시크릿을 유지합니다.

### Cloudflare Pages (`geoscope-21z.pages.dev`)

- `main` 브랜치 자동 배포, 빌드 명령 `npm run build`, 출력 디렉터리 `dist`.
- 빌드에는 Playwright가 필요 없습니다(OG PNG는 `public/og/`에 정적 파일로 포함, SSG는 Vite SSR 빌드 + Node 스크립트만 사용).
- 저장소 `rakworksstudio/geoscope`는 **Private 유지**입니다.

---

## 6. 검증 결과 (v10 · 로컬 빌드 2026-12-22)

- `npm run build` — Vite 빌드 + `Prerendered 209 routes (1 home + 42 categories + 166 unique questions)`, `sitemap.xml` 209 URL.
- `node scripts/test_url_check.mjs` — **80/80 통과** (SSRF 31종 차단·DNS 사설 IP 리다이렉트 차단·리다이렉트 홉 재검증·타임아웃·HTTP 분류·메타/JSON-LD/경로/헤더 날짜 추출·경로 오인 방지·캐시 HIT·동시 요청 병합·rate limit 429·Worker 라우팅).
- `node scripts/test_proxy.mjs` — **45/45 통과** (기존 GenRank 프록시 회귀 없음).
- `node scripts/validate_site.mjs` — **11개 그룹 전체 통과** (SSG 209페이지 고유 title/desc/canonical/og:image, sitemap/robots, OG PNG 1200×630, 실측 4,513건 상태·신선도 합계 및 임계값 정합성, 예시가 실제 레코드와 일치, 시크릿 스캔 225개 파일 0건).
- `node scripts/e2e_v10.mjs` (로컬 dist) — **69/69 통과**, 콘솔 에러 0 · 페이지 에러 0 · CORS 0 · HTTP 4xx/5xx 0(의도한 SSRF 400 제외), 홈·카테고리·질문 데스크톱/모바일 가로 넘침 0, 그라데이션 0, 굵은 색 띠 0, 이모지 0, WCAG AA 미달 0.
- 스크린샷: `raw/v10-shots/` (`home-desktop.png`, `home-mobile.png`, `category-desktop.png`, `category-mobile.png`, `question-desktop.png`, `question-mobile.png` 등).

### 라이브 배포 검증 (2026-12-22 · Cloudflare Pages `geoscope-21z.pages.dev` · Worker `1c36badb-0984-42e7-903f-83abc68023f6`)

- **Pages 자동배포 확인**: `curl https://geoscope-21z.pages.dev/` → HTTP 200 `text/html; charset=utf-8`. 첫 HTML의 `<title>`이 `인용 유통기한 — AI 6곳이 추천 근거로 댄 출처, 지금 살아 있고 최신 글인가요?`, `#root` 안에 실제 콘텐츠 **36,028자**(헤드라인·실측 4,513·오래됨 예시·카테고리 목록).
- **카테고리 SSG**: `curl /c/products-health-vitamins/` → HTTP 200, 고유 title `비타민 및 영양제 AI 인용 출처 유통기한 — 오래됨 9 · 죽음·차단 66 | 인용 유통기한`, canonical `/c/products-health-vitamins/`, og:image `/og/c-products-health-vitamins.png`, `#root` **165,852자**, 인용 URL 행 147개.
- **질문 SSG**: `curl /q/health-vitamins-best-probiotics/` → HTTP 200, 고유 title·canonical, og:image `/og/c-products-health-vitamins.png`, `#root` **64,119자**, AI 6곳 섹션 6개·인용 표·GenRank 원문 링크 포함. 중복 슬러그 `/q/gaming-mobile-best-general-3/`는 `모바일 게임` 기준 1개 페이지로 200.
- **robots.txt / sitemap.xml**: `Allow: /`, `Sitemap: https://geoscope-21z.pages.dev/sitemap.xml`, sitemap `<loc>` **209개**. `og-default.png` HTTP 200 · 63,426 bytes · PNG 1200×630.
- **Worker `/api/check-url` 실측**:
  - `https://example.com/` → `{"ok":true,"status":"alive","httpCode":206,"pageTitle":"Example Domain","freshness":"fresh"}`, 두 번째 요청 `X-Check-Cache: HIT`
  - `https://example.com/geoscope-no-such-page-404` → `status:"dead", httpCode:404, freshness:"unknown"`
  - `http://127.0.0.1/` · `http://169.254.169.254/latest/meta-data/` → HTTP 400 `PRIVATE_ADDRESS`
  - `https://example.com:8443/` → HTTP 400 `URL_PORT_NOT_ALLOWED`, `file:///etc/passwd` → HTTP 400 `URL_SCHEME_NOT_ALLOWED`
  - `/?health=1` → `configured:true` (기존 `GENRANK_API_KEY` 시크릿 유지 확인)
- **라이브 E2E**: `V10_URL=https://geoscope-21z.pages.dev/ npm run e2e:v10` — **72/72 통과** (로컬 검증 69 + 라이브 Worker 실제 호출 3). 콘솔 에러 0 · 페이지 에러 0 · CORS 0 · HTTP 4xx/5xx 0(의도한 SSRF 400 제외), 데스크톱·모바일 WCAG AA 미달 0·가로 넘침 0. 스크린샷 `raw/v10-shots/`.

---

## 7. 정직한 한계와 고지

- **접근 차단(403·429 등)과 응답 없음·오류는 “페이지가 사라졌다”는 뜻이 아닙니다.** 이 검진 환경(IP·User-Agent·봇 차단·지역·일시적 네트워크)에서 확인하지 못했다는 뜻이며 화면에도 그렇게 표시합니다.
- **로그인 벽·자바스크립트 동적 렌더링 페이지는 HTML에 날짜가 없어 `날짜 미상`이 될 수 있습니다.** 날짜가 페이지 어디에도 없으면 추정하지 않습니다.
- `Last-Modified` 헤더는 서버 렌더 시각처럼 최신으로 보일 수 있어, 명시적 메타·JSON-LD·URL 경로 날짜가 있을 때는 그쪽을 우선합니다.
- 실측은 실행 시점의 스냅샷입니다. URL 상태와 페이지 날짜는 이후 바뀔 수 있으며, 화면의 `checkedAt`(실측 시각)을 함께 표시합니다. 실시간 단건 검진은 Worker `/api/check-url`이 24시간 캐시로 응답합니다.
- 질문·AI 6곳 원문 응답·인용 URL은 **GenRank.com API v2 원문**이며, 생존 상태·날짜 추출·유통기한 판정은 GeoScope가 실제 요청으로 계산한 값으로 **GenRank.com의 공식 의견이 아닙니다**.
- 질문 166개는 카테고리별 168개 항목 중 부모·자식 카테고리에 동일 응답으로 중복 등장하는 2개를 한 페이지로 통합한 수치입니다(스냅샷 파일에는 두 카테고리 모두 표시).
- 본 저장소는 GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작(참가번호 0049)이며, 최종 제출은 수행하지 않았습니다.

---

## 8. 저장소 구조 (v10 주요 파일)

```
index.html                    SEO 마커 + Pretendard + #root
vite.config.js                base '/' · Vite React
src/main.jsx                  클라이언트 진입(정적 HTML을 인터랙티브 앱으로 교체)
src/App.jsx                   경로 라우팅 + 정적 스냅샷 로더
src/ssr-entry.jsx             React SSR 렌더 엔트리 (prerender용)
src/v10/                      pages.jsx · ui.jsx · router.jsx · api.js · format.js
src/styles-v10.css            Editorial Paper 스타일
shared/genrank-proxy.js       GenRank API v2 프록시 코어 (화이트리스트·캐시·429 방어)
shared/url-check.js           SSRF-safe URL 검사·날짜 추출·유통기한 판정 (Worker/Node 공용)
shared/check-endpoint.js      /api/check-url 캐시·병합·rate limit·DoH resolver
worker/index.js               Cloudflare Worker 라우터 (프록시 + /api/check-url)
scripts/audit-citations.mjs   실제 HTTP 실측 → citation-audit.json + audit/*
scripts/prerender.mjs         SSG 209페이지 + sitemap.xml + robots.txt + _redirects
scripts/make_og.mjs           OG PNG 43장 생성(1회성, Playwright)
scripts/test_url_check.mjs    SSRF·검사기·엔드포인트 단위 테스트
scripts/e2e_v10.mjs           로컬/라이브 E2E + 디자인·AA 검사 + 스크린샷
scripts/validate_site.mjs     빌드·SSG·실측 정합성·시크릿 검증
public/data/                  GenRank 주간 스냅샷 + citation-audit.json + audit/*
public/og/                    OG 카드 PNG 43장
```
