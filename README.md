# GeoScope — 이번 주 AI 6곳의 빈틈과 오늘 1위를 노릴 실제 출처를 3초 만에

**대표·브랜드 담당자가 매주 월요일 오전, GenRank.com이 발표한 새 주간 순위를 열어 “AI 6곳이 아직 누구 편도 들지 않은 빈틈은 어디이고, 오늘 가장 적은 비용으로 1위를 노릴 수 있는 실제 출처는 어디인지”를 3초 안에 확인하고 바로 움직이기 위해 여는 웹앱**입니다. 이번 주 수치가 어디서 나왔는지 AI 6곳의 질문별 원문 답변으로 직접 확인하는 `AI 원문 대질` 탭과, 프록시만 연결하면 622개 한국어 카테고리 전부를 실시간 GenRank.com API v2로 여는 `실시간 API` 모드를 함께 제공합니다. 모든 주요 화면 맨 위에는 **이번 주 결론 한 줄(누가·무엇을·얼마로·언제까지)**이 먼저 오고, 숫자·차트·원문 답변은 그 결론의 근거로 뒤에 옵니다. (GenRank.com 개발·영상 공모전 2027 개발 트랙 출품작 · 참가번호 0049)

> 이 저장소는 공모전 제출 전까지 **비공개(private)** 로만 관리하며, 제출 시점에만 사용자 승인 후 공개로 전환합니다.

---

## 1. 프레이밍 — 빈틈과 선점 기회를 봅니다

검색광고·SEO 경쟁이 치열할수록 소비자의 첫 질문은 이미 6개 AI(ChatGPT·네이버 AI 브리핑·Claude·Gemini·구글 AI 개요·네이버 AI탭)로 옮겨갔습니다. GeoScope는 GenRank.com의 주간 데이터를 그대로 읽되, “누가 우리를 무시하는가”가 아니라 **아직 아무도 굳히지 못한 질문·답을 떠받치는 핵심 소수 출처·주간 1위와 원문 답변이 어긋난 지점**이라는 기회의 관점으로 요약합니다.

- 홈 히어로(한 문장): *“이번 주 AI 6곳이 아직 누구 편도 들지 않은 빈틈과, 오늘 가장 적은 비용으로 1위를 노릴 실제 출처를 3초 만에.”*
- **이번 주 결론 한 줄 (v9 결정 레이어)** — 홈·핵심 진단·AI 원문 대질·내 브랜드 리포트·미리보기 화면 맨 위에 `누가 · 무엇을 · 얼마로 · 언제까지` 네 가지 사실과 한 문장 결론을 먼저 둡니다. 예: “1위는 컬리 (Kurly). AI 6곳 모두에서 1위인데도, blog.naver.com을 인용한 AI는 3곳뿐입니다. 오늘 blog.naver.com에 비교·순위 글 1건(직접 발행) — 이번 주 12-26(토)까지.” 숫자와 차트는 그 아래 근거 3개·상세 진단 탭으로 내려갑니다.
- **상태 라벨**: **빈틈**(AI 6곳의 1순위가 2~6종으로 갈리거나 의견 일치 70 미만) · **틈**(1위는 있지만 1순위 2~3종 · 1위 브랜드 AI 커버리지 4곳 이하 · 출처 쏠림 800 미만 중 하나) · **굳어진 판**(그 외). 42개 카테고리 카드와 진단 상단에 표시하고, 홈에서 `빈틈만 / 틈만 / 굳어진 판만` 상태 필터로 좁혀 봅니다.
- **판정 기준 보기 (v9.1)**: 홈 상태 필터·범례, 핵심 진단·브랜드 결론 카드의 버튼, AI 원문 대질의 판결 패널에서 **`판정 기준 보기`**를 1클릭으로 펼치면 빈틈/틈/굳어진 판·질문 판결(합의됨·핵심 출처 집중·모델별 분열)·빈틈 문장 분기·`얼마로` 표기의 실제 임계치를 보여 줍니다. 숫자는 화면에 하드코딩하지 않고 `src/lib/decision.js`의 **`DECISION_RULES` 상수에서 직접 읽어** 표시하며, “빈틈·틈·굳어진 판과 질문 판결은 GeoScope 규칙 판정이며 GenRank.com 공식 의견이 아닙니다”를 함께 명시합니다.
- **행동 유형(비용 축)**: 직접 발행 가능(**무료**) · 입점·리뷰 제휴 · PR·기사 기고 · 기고·제휴 문의 · 공식 스펙·FAQ. 결론의 ‘얼마로’와 근거 카드·공략 출처 TOP 3에 함께 표시합니다. 마감은 측정 주의 마지막 날(토요일, 예: 12-26) — 다음 주간 순위가 측정되기 전입니다. **‘얼마로’ 값은 실제 견적 금액이 아닙니다**: 결론 카드의 ‘얼마로’에는 `실제 견적 아님` 보조 문구를 붙이고, 공략 출처 TOP 3과 판정 기준 패널에 “무료 = 직접 발행·공식 문서 정비 / 협의 = 입점·리뷰 제휴·PR·기사 기고·기고·제휴 문의(외부 비용 별도), 실제 견적 금액은 제공하지 않습니다 — GenRank.com 데이터에 비용 정보가 없습니다”를 명시합니다.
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

## 3. 핵심 흐름: 3탭으로 정리한 진단 → 원문 대질 → 내 브랜드 리포트 (v9: 결론 → 근거 3 → 상세)

### 3.0 v9 화면 구조 — “결론이 먼저, 숫자는 근거로”

- **홈**: 한 문장 히어로 + 검색 → **이번 주 결론 카드**(이번 주 기회 중 ‘의견 갈림’ 질문 하나의 결론 + 누가·무엇을·얼마로·언제까지 + `42개 카테고리 중 20곳이 빈틈 — 39/42곳의 1순위 공략처는 blog.naver.com, 직접 발행(무료)입니다` 주간 요약 + `이 빈틈 열기 →`) → **기회 3건 카드**(결론·행동 먼저) → **42개 카테고리 카드**(상태 칩 · 오늘의 출처 한 줄 · 상태 필터 · **`판정 기준 보기`** · 그룹 필터) → **622개 전체 카테고리** 둘러보기. 데이터는 `public/data/briefing.json`(빌드 시 스냅샷에서 미리 계산, 약 10KB gz).
- **탭 1 `핵심 진단`**: ① 이번 주 결론 카드(상태 칩 + 한 문장 + 4가지 사실 + `AI 원문으로 확인 →` · `내 브랜드 리포트 →` · **`판정 기준 보기`**) → ② **핵심 근거 3개**(근거 1 빈틈: 의견 일치·가장 갈리는 브랜드 미니 바 / 근거 2 핵심 출처: 도메인·AI 인용 수·비중·행동 유형·대표 인용 글 / 근거 3 출처 지형: 출처 쏠림·상위 3곳 점유 스택·주간 최대 상승 브랜드) → ③ **지금 먼저 공략할 출처 TOP 3** → ④ **상세 진단 탭 5개**: `AI 6곳 언급률`(신호등 2개 + 히트맵) · `노드 플로우`(n8n 스타일 인터랙티브 파이프라인) · `글로벌 AI 갭` · `주간 추이 · 경쟁` · `전체 출처`. 탭은 키보드 좌우 이동을 지원합니다.
- **탭 2 `AI 원문 대질`**: 질문 탭(모바일은 한 줄 가로 스크롤) → **이 질문의 결론 카드**(판결 칩 + 한 문장 + 4가지 사실 + `GenRank.com 질문 원문 ↗`) → 판결 근거 → AI 6곳 1순위 대질 → 원문 답변 카드 → 출처 집중·함께 언급된 브랜드 → 원문 백데이터 요약.
- **탭 3 `내 브랜드 리포트`**: 브랜드 선택기 → **이 브랜드의 이번 주 결론 카드**(가장 약한 AI·경쟁사 인용 출처·오늘 할 일) → 현재 AI 노출 상태·가장 약한/강한 AI·경쟁사 인용 출처 TOP 3 → AI 6곳 격차 바 → 1200×630 성적표 PNG → 원페이지 보고서(실전 액션팩) → 상세 표. 내보내기 툴바·CSV·PDF 1장 인쇄는 그대로입니다.
- **미수집 카테고리 미리보기**: 이번 주 결론 카드(상위 1위 + “정밀 진단 42곳 밖” 안내)와 `실시간 API 연결하기 →` 버튼(헤더 설정 드로어를 바로 엽니다).
- **접근성·성능**: Pretendard 가변·동적 서브셋(정적 6굵기 4.5MB → 수십 KB), 본문 대비 WCAG AA(4.5:1) 자동 점검 0건, 건너뛰기 링크, 탭·히트맵 키보드 조작, `prefers-reduced-motion`에서 패킷 모션 정지, 로딩 스켈레톤은 결론→근거 3개 모양 그대로.

### 3.1 세부 기능 (v6.4에서 이어진 그대로 유지되는 사양)

0. **이번 주 AI 답변에서 드러난 기회 3건** — 실제 질문 168개의 원문 답변에서 자동으로 고른 **의견 갈림 (기회)**(AI 6곳의 1순위 브랜드가 가장 갈린 질문) · **핵심 출처**(한 도메인이 가장 많은 AI에 인용된 질문) · **답변 이변**(카테고리 주간 1위 브랜드가 그 질문 답변에서 0곳~소수에게만 언급된 질문) 카드를 누르면 해당 질문의 `AI 원문 대질` 탭이 바로 열립니다.
1. **카테고리·브랜드 선택** — GenRank.com 한국어 인덱스 **622개 카테고리** 전체를 검색·둘러보기 할 수 있고, **1,955개 브랜드**를 검색해 해당 카테고리의 `내 브랜드 리포트` 탭으로 바로 들어갑니다(`#/c/{key}?tab=brand&brand={slug}`, `#/cat/{key}` 별칭도 지원). 이 중 인기·핵심 **42개 카테고리**는 주간 정밀 진단 스냅샷(5개 API 문서)을 내장해 API 키 없이 즉시 엽니다. **실시간 API를 연결하면 42개 밖의 580개 카테고리까지 전부 대시보드·원문 답변으로 열립니다.**
2. **탭 1 — `핵심 진단` (기본, 결론 먼저)** — 5개 탭을 3개 흐름으로 통합해 화면이 끝없이 길어지지 않게 정리했습니다.
   - 상단: 신호등 2개(**AI끼리 의견 일치** 0~100 · **출처 쏠림(소수 출처 집중 여부)** 0~10,000) + 슬림 **결론** 한 줄 + 이 카테고리의 실제 질문 4개로 바로 가는 `원문 답변으로 확인` 링크
   - **n8n 스타일 컴팩트 노드 플로우 + 2계층 인라인 인스펙터 (v6.4)** — 도트 그리드 캔버스 위에 ① 질문/카테고리 → ② AI 6곳 → ③ 인용 출처 TOP 3 → ④ 오늘의 공략 액션을 좌·우 포트와 SVG 베지어 엣지로 연결합니다. **1계층(노드)**은 이름 + 핵심 수치 1~2개 + 상태등만 남긴 미니 타일(데스크톱 AI 노드 59.6px, 전체 파이프라인 527.5px ≤ 540px). **2계층(인스펙터)**은 노드를 클릭하면 파이프라인 바로 아래에 즉시 열려 AI는 1위 브랜드·언급률·가장 많이 인용한 도메인·대표 글 제목·`원문 답변 보기 →`, 출처는 인용한 AI 목록·점유율·대표 인용 URL·공략 팁을 보여줍니다(기본 상태는 핵심 처방 1줄). 엣지 굵기·투명도는 실제 인용 비중에 비례하고, 활성 연결선에는 점선 흐름 + 데이터 패킷 모션이 흐릅니다. 노드 hover/선택 시 미세한 CSS 3D 리프트(`perspective`·`translate3d`)가 적용됩니다. **모바일(375×812)**은 Stage 1 1줄 바 · Stage 2 **2열×3행** 미니 노드(48px) · Stage 3 슬림 2줄 타일 · Stage 4 슬림 액션 바로 재구성해 전체 파이프라인이 **611.5px ≤ 720px** 한 화면에 들어옵니다(320px 초소형 뷰포트도 가로 넘침 0px).
   - 중단: **지금 먼저 공략할 출처 TOP 3** (3열 카드 — 도메인은 줄바꿈 없이 `nowrap`, “지금 당장 비교 콘텐츠를 올리세요 — AI 6곳 중 N곳이 이 출처를 인용합니다” 행동 1줄 + 대표 인용 페이지 링크) + **AI 6곳 언급률 비교** 히트맵(상위 10개 브랜드, `20위까지 보기 (20개)` 토글, 행 클릭 → 해당 브랜드 리포트, 가장 갈리는/가장 합의된 브랜드 하이라이트)
   - 하단(컴팩트 2열 카드): **한국 vs 글로벌 AI 갭** — GenRank.com API v2 `language=en`(북미·글로벌 인덱스) 14개 카테고리의 영어 TOP 5 ↔ 한국어 TOP 5, 한국 1위의 글로벌 순위·글로벌 1위의 한국 순위·한국 브랜드 진입·AI 모델 구성 차이(접이식). 측정 주·방법론 버전이 다르면 안내 문구를 표시합니다(실시간 API 모드에서는 어느 카테고리든 `language=ko`·`language=en` 동시 조회). **주간 급등락 · 경쟁 구도** — 급등/하락 TOP 3·자주 함께 언급된 쌍, `주간 순위 추이 · 동시 언급 지도 펼치기` 접이식(최근 10주 꺾은선 차트 + 브랜드 동시 언급 SVG 그래프 + 선택 브랜드 주간 표)
   - 마지막 접이식: **전체 출처 데이터 펼치기 (20개)** — 도메인 20곳 표 + AI가 인용한 글 전체 목록
3. **탭 2 — `AI 원문 대질`** — 42개 정밀 진단 카테고리 전부 · 질문 168개에 대해 GenRank.com API v2 `/questions/{slug}/results`의 **AI 6곳 원문 답변을 대질**합니다(정적 스냅샷이 42개 카테고리를 모두 덮습니다). 실시간 API 모드에서는 어느 카테고리든 `/categories/{key}/questions` → `/questions/results`(벌크) → 누락분 `/questions/{slug}/results`로 질문 4개를 골라 구성합니다. 질문 탭을 누르면 ① 판결(합의됨 / 모델별 분열 / 핵심 출처 집중)과 근거 2줄(패널의 `판정 기준 보기`로 실제 임계치 확인) → ② AI 6곳이 각각 무엇을 1순위로 꼽았는지 대질 요약, ③ AI별 **원문 답변 카드(2열)** — 기본 3줄 발췌(`-webkit-line-clamp: 3`) + `전문 보기` 토글, 언급한 브랜드 칩, 인용한 실제 출처 링크, ④ 이 질문의 답을 떠받친 출처 도메인 집계(2열)와 함께 언급된 브랜드가 표시됩니다. 원문 텍스트는 저장 시 변형하지 않았고 화면에서는 마크다운 기호만 정리합니다. 정적 모드에서도 42개 정밀 진단 카테고리 모두 원문 백데이터가 있어 대질 탭이 바로 열립니다.
4. **탭 3 — `내 브랜드 리포트`** — 브랜드 검색/선택 후 **한 장의 완성된 브랜드 리포트**:
   - **브랜드 선택기**: 검색창 + 드롭다운 한 줄, 빠른 선택 5개 한 줄
   - **액션 툴바** (성적표 미리보기 우측 사이드에 깔끔히 배치): `글 초안 복사 (Markdown)` · `.md 다운로드` · `PDF 인쇄 / 저장` · `성적표 이미지 저장 (PNG)` · `요약 링크·텍스트 복사`
   - **실무용 CSV 내보내기** (`CSV 내보내기` 버튼, AI 6곳 언급률 패널 우측): AI 6곳별 언급률·언급/답변·경쟁사 기준 언급률·격차(%p), 경쟁사 인용 출처 TOP 도메인(유형·인용 응답 수·점유율·응답 수), 최약/최강 AI 요약을 UTF-8 BOM `.csv`로 내려받아 엑셀·구글시트로 바로 가져갈 수 있습니다(1클릭 저장).
   - 종합 순위·현재 AI 노출 상태·**가장 약한 AI**(최강 AI 함께 표시)·**경쟁사 인용 출처 TOP 3**(경쟁사 언급 답변에 인용된 도메인) · 행동 1줄
   - **AI 6곳별 언급률 — 경쟁사 대비 격차** 바 차트(최약/최강 AI 행 강조, 차이 %p)
   - **1200×630 PNG 성적표 미리보기** — HTML5 `<canvas>`로 그린 내 브랜드 AI 성적표 카드(종합 순위·AI 노출·최강/최약 AI·경쟁 대비 격차·측정 주·`출처: GenRank.com`·GeoScope 워터마크) + 복사용 요약 텍스트. 공유 링크는 `127.0.0.1`/`localhost`에서 GenRank.com 카테고리 URL로 대체하고, 배포 도메인에서는 `brand` 파라미터의 한글을 퍼센트 인코딩 없이 읽히게 남깁니다.
   - **원페이지 보고서 미리보기(실전 액션팩)** — 기본 **접이식(`<details>`)**으로 두어 같은 수치가 세 번 반복되지 않게 합니다. 펼치면 **깔끔하게 렌더링된 보고서 카드만** 표시하고, 생 Markdown(`## 0.`, `|---|`, `**`)은 화면에 뿌리지 않고 툴바의 복사·`.md` 다운로드로만 내보냅니다. 보고서에는 GenRank.com 실제 수치(인용 도메인 TOP 3·실제 인용 URL 제목 패턴·경쟁사 비교 구도·가장 약한 AI)만으로 만든 비교 포인트·제목 후보 3개·핵심 체크리스트·면책 문구가 담기며, `PDF 인쇄 / 저장`은 `@media print` 전용 레이아웃으로 **A4 정확히 1장**입니다
   - 접이식 **브랜드 상세 데이터** (AI별 언급률·언급/답변·격차 표)

모든 화면 헤더·히어로·푸터와 각 분석 카드에 **측정 주(`week_start`)** 와 **`출처: GenRank.com`** 링크를 표시하고, 긴 산출 기준·면책 문구는 페이지 맨 아래 `산출 기준 · 데이터 안내` 접이식 하나로 모았습니다.

## 4. 아키텍처 — 실시간 API 프록시 + 주간 스냅샷 폴백 이중 구조

GenRank.com 주간 순위는 일주일에 한 번 바뀌므로, **기본은 주간 스냅샷**(누구나 API 키 없이 0ms), **연결하면 실시간 API**(622개 전 카테고리)로 동작합니다.

### 4.0 데이터 파이프라인 — 매주 자동으로 쌓이는 실무 DB 구조 (3계층)

GeoScope는 한 번 수집하고 끝나는 데모가 아니라, **① 주간 자동 수집·검증 → ② 스냅샷 DB 적재 → ③ 정적 배포 + 서버리스 실시간 조회**가 매주 반복되는 지속 가능한 DB 구조입니다.

```
┌─ 1) 주간 자동 수집 (GitHub Actions `scripts/sync.workflow.yml.example` → `.github/workflows/sync.yml`, 매주 월 09:30 KST + 화 재시도) ─┐
│  GenRank.com API v2  — Authorization: Bearer $GENRANK_API_KEY (CI/서버 환경변수에만 보관)       │
│     ├─ scripts/sync_genrank.py   : /categories(622) · /models · /sources                        │
│     │                              + 42개 카테고리 × rankings·matrix·citations·history·graph     │
│     ├─ scripts/sync_questions.py : 42개 카테고리 × questions + /questions/results (약 51회 호출) │
│     └─ scripts/sync_global.py    : 14개 카테고리 × language=en rankings·matrix (28회 호출)       │
│                     │  분당 한도 대기·429/5xx 재시도·재개 가능·같은 측정 주는 skip               │
│                     ▼                                                                            │
│  python3 scripts/validate_data.py  → 스냅샷 스키마·정합성 검증 (실패 시 커밋·배포 중단)          │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
                                         │  public/data/*.json 커밋([skip ci])
                                         ▼
┌─ 2) 스냅샷 DB — public/data/*.json (정적 CDN 자산 · API 키 없이 0ms) ────────────────────────────┐
│  index.json (622개 카테고리 트리) · brands.json (1,955개 브랜드) · meta.json · models.json        │
│  categories/{key}.json (42개 × 5 API 문서 원문 그대로 + 출처 URL·동기화 시각)                    │
│  questions/{key}.json (42개 × 질문 4개 × AI 6곳 원문 답변 1,008건 · 인용 4,914건)                │
│  questions_manifest.json (가벼운 목록 6.9KB — 카테고리 페이지가 전체 인덱스 대신 사용)          │
│  global/{key}.json (14개 영어 인덱스) · questions_index.json (홈 하이라이트 3건)                 │
└──────────────────────────────────────────────────────────────────────────────────────────────────┘
                         │                                              │
                         ▼                                              ▼
┌─ 3a) 정적 배포 (GitHub Pages) ──────────────────────┐  ┌─ 3b) 서버리스 실시간 프록시 (worker/·api/) ─────────┐
│ npm run build → dist/ → actions/deploy-pages         │  │ Cloudflare Worker (worker/index.js) / Vercel Edge     │
│ 스냅샷 모드: 42개 정밀 진단 + 42개 원문 질문을        │  │   (api/genrank.js) + shared/genrank-proxy.js          │
│ API 키·네트워크 없이 즉시 서빙                       │  │ GET 전용 · 화이트리스트 · 24h 캐시 + 7일 SWR          │
│ 주간 데이터 갱신 = 자동 재빌드·재배포                 │  │ → GenRank.com API v2: 622개 전 업종 실시간 조회        │
└──────────────────────────────────────────────────────┘  │ 장애 시 스냅샷 폴백 / 친절한 오류 상태(다시 시도)      │
                                                          └────────────────────────────────────────────────────────┘
```

| 계층 | 구성 파일 | 실무 DB 가치 |
| --- | --- | --- |
| ① 수집 | `scripts/sync.workflow.yml.example` · `scripts/sync_genrank.py` · `scripts/sync_questions.py` · `scripts/sync_global.py` | 매주 월요일 09:30 KST 자동 수집(+화요일 재시도, `workflow_dispatch` 수동 실행). `.github/workflows/sync.yml`은 GitHub App 푸시 제한으로 저장소에 두지 않고 예시 파일만 보관합니다. 주간 호출 예산 ≈ 292회(정밀 42×5+3=213 + 원문 약 51 + 글로벌 28)로 일 한도(1,000) 안에서 운영 |
| ② 저장·검증 | `public/data/*.json` · `scripts/validate_data.py` · `scripts/validate_site.mjs` | GenRank.com API v2 응답 **원문 그대로** + 출처 URL·동기화 시각·방법론 버전. 스키마·카운트·시크릿 스캔을 통과해야만 커밋·배포 |
| ③ 서빙 | Vite 정적 빌드 → GitHub Pages · `worker/index.js` · `api/genrank.js` · `shared/genrank-proxy.js` | API 키 없는 스냅샷 0ms 서빙 + 프록시 연결 시 **622개 한국어 카테고리 전 업종** 실시간 조회. 키는 서버 환경변수에만 격리 |
| 이력 | `history` 문서(주간 주차별 순위) · 5개 API 문서 스냅샷 | 측정 주(`week_start`) 단위로 쌓여 주간 순위·인용 변화 시계열 분석이 바로 가능 |

```
[실시간 모드]  브라우저 ──GET /api/genrank?path=...──▶  worker/index.js (Cloudflare)  또는  api/genrank.js (Vercel)
                         (또는 방문자 본인 API 키)              │  GET 화이트리스트 + GENRANK_API_KEY
                                                                ▼
                                                    https://www.genrank.com/api/v2/*   (Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800)

[스냅샷 모드]  GenRank.com API v2 ──(주 1회 GitHub Actions / 로컬)──▶ public/data/*.json ──Vite build──▶ dist/ ──▶ GitHub Pages
```

### 4.1 실시간 API 모드 (v4)

- **서버리스 프록시 진입점 2종** — 둘 다 같은 `shared/genrank-proxy.js` 코어를 사용합니다.
  - `worker/index.js` (+ `worker/wrangler.toml`) — Cloudflare Workers 무료 플랜. `?path=...` 또는 `/api/genrank/...` 경로를 받습니다. Workers Cache API(`caches.default`)로 24시간 캐시(+7일 stale 사본)하며 `ctx.waitUntil`로 비동기 저장합니다.
  - `api/genrank.js` — Vercel Edge Function(`runtime: 'edge'`). `/api/genrank?path=...`로 받고, `Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800` 응답 헤더로 Vercel 엣지 캐시가 반복 요청을 처리합니다.
- **프록시 안전장치 (`shared/genrank-proxy.js`)**
  - **GET 전용**(OPTIONS 프리플라이트 204, 그 외 405 `METHOD_NOT_ALLOWED`).
  - **경로 화이트리스트**: `/categories`, `/categories/{key}`, `/categories/{key}/rankings|matrix|citations|history|graph|questions`, `/questions/results`, `/questions/{slug}/results`, `/models`, `/sources`만 허용. `..`, `//`, 제어문자, 비허용 경로는 400 `PATH_NOT_ALLOWED`.
  - **쿼리 화이트리스트**: `language`(ko/en), `scope`(national/regional), `limit`, `offset`, `q`, `week`, `weeks`, `top`, `nodes`, `min_answers`, `domains`, `urls`, `slugs`(≤50개), `updated_since`만 통과. 그 외·중복·형식 오류는 400.
  - **키 보관**: 서버 환경변수 `GENRANK_API_KEY`만 사용합니다(`Authorization: Bearer`는 프록시가 서버에서 붙임). 키는 응답·로그·캐시에 남지 않습니다. 환경변수가 없으면 500 `SERVER_NOT_CONFIGURED`.
  - **방문자 본인 키(선택)**: 요청 헤더 `X-GenRank-Api-Key`(`grk_...`)가 있으면 서버 키보다 우선 사용합니다. 브라우저에서 GenRank.com API로 직접 호출하면 CORS가 막히므로, 본인 키도 같은 프록시를 거쳐 전달만 합니다.
  - **에러**: 업스트림 상태·본문을 그대로 전달하며 429의 `Retry-After`, `X-RateLimit-*`, `X-Quota-*` 헤더를 노출합니다. 업스트림 연결 실패는 502 `UPSTREAM_UNREACHABLE`, 성공 응답만 `Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800`(실패는 `no-store`).
  - **429 방어·요청 병합 (v9.1)** — ① **in-flight 요청 병합**: 같은 캐시 키의 동시 요청은 하나의 업스트림 호출을 공유합니다(`X-Proxy-Cache: COALESCED`, 업스트림 1회). ② **장기 캐시**: 주간 데이터이므로 24시간 신선(`s-maxage=86400`) + 7일 재검증(`stale-while-revalidate=604800`), 그리고 7일 보존의 stale 사본을 따로 저장합니다. ③ **429 폴백**: 업스트림이 429를 돌려주면 `Retry-After`만큼 전역 쿨다운을 걸어 추가 호출을 멈추고, 같은 URL의 직전 성공 응답이 있으면 `200` + `X-Proxy-Cache: STALE` + `X-Proxy-Upstream-Status: 429`로 대신 돌려줍니다. stale 사본이 없으면 깔끔한 `429` JSON(`code: RATE_LIMITED`, `Retry-After`)을 돌려줍니다.
  - **CORS**: 기본 `Access-Control-Allow-Origin: *`(배포 시 `ALLOWED_ORIGIN`으로 제한 가능), `X-GenRank-Api-Key` 헤더 허용.
  - **헬스 체크**: `GET {프록시}?health=1` → `{ ok: true, service: "geoscope-genrank-proxy", configured, auth_source, cache, time }`.
- **클라이언트 (`src/lib/data.js`, `src/lib/live.js`, `src/lib/genrankLive.js`)**
  - 연결 경로 3가지: ① 빌드 시 `VITE_API_PROXY_URL` 설정, ② 서버리스 호스트에서 `/api/genrank?health=1` 자동 확인(정적 GitHub Pages·localhost에서는 404를 만들지 않도록 자동 확인을 건너뜀), ③ 화면 우측 상단 **`스냅샷 모드` / `실시간 API` 칩 → 설정 드로어 `실시간 API 연결`**에서 프록시 URL(및 선택적으로 본인 API 키) 입력.
  - 설정 드로어에서 연결을 확인하면 즉시 라이브 모드로 전환됩니다. 방문자 API 키는 **브라우저 메모리에만** 두고, “이 브라우저에 저장”을 체크한 경우에만 `localStorage`에 보관합니다(코드·번들·저장소에는 절대 포함하지 않음).
  - 라이브 카테고리 페이지는 `/categories/{key}/rankings` → `/matrix`·`/citations`·`/history`·`/graph`를 실시간 호출해 기존 스냅샷과 동일한 형태로 조립하고, 원문 백데이터는 `/categories/{key}/questions` → `/questions/results`(벌크) → 누락분 `/questions/{slug}/results`로 구성한 뒤 `scripts/sync_questions.py`와 동일한 규칙으로 `stats`·`verdict`를 브라우저에서 계산합니다.
  - **클라이언트 429 방어 (v9.1)** — `liveFetchJson`은 같은 URL의 동시 호출을 **in-flight 병합**하고, HTTP 429를 받으면 `Retry-After`(기본 20초·최대 120초)만큼 로컬 쿨다운을 걸어 추가 네트워크 호출을 멈춥니다. 이때 화면 상단에 **“실시간 API 호출 한도(429) — 스냅샷이 있는 화면은 내장 스냅샷으로 표시합니다”** 안내 배너(`[data-live-notice="rate-limit"]`, 닫기 가능)를 띄우고, `loadCategory`·`loadQuestions` 등은 내장 스냅샷으로 조용히 폴백합니다(스냅샷이 없는 카테고리는 같은 문구의 오류 안내).
  - 홈 인덱스(`/categories?language=ko&limit=1000`), `/models`, `/sources`도 라이브로 갱신하며, 실패하면 조용히 내장 스냅샷으로 폴백합니다.
  - **정적 호스팅(GitHub Pages 단독) 폴백**: 프록시가 없으면 자동 확인조차 하지 않고 기존 42개 정밀 진단 / 42개 원문 질문 스냅샷을 0ms에 읽습니다. 오류도, 추가 요청도 없습니다.
  - 카테고리 페이지는 `questions_manifest.json`(6.9KB)만 읽어 원문 스냅샷 유무·다른 카테고리 링크를 판단하고, 질문별 통계까지 담긴 큰 `questions_index.json`(0.92MB)은 더 이상 모든 카테고리 페이지에서 받지 않습니다.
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
  - 호출: 정밀 진단 42개 카테고리 × `/categories/{key}/questions?language=ko&limit=50` (42회) + 상위 활성 질문 4개씩 모아 `/questions/results?slugs=...` 벌크 조회 (20개씩 9회) = **약 51회 호출**. 이미 같은 측정 주 스냅샷이 있으면 건너뛰고(재개 가능), 2초 간격 순차 호출·429 대기·오류 시 중단으로 한도를 지킵니다(주간 일 한도 1,000 안). `--rebuild-index`는 API 호출 없이 `stats`·`verdict`와 `questions_index.json`을 재계산하고(경량 `questions_manifest.json`은 `npm run build`의 prebuild에서 생성), `--force`로 재수집합니다.
- **글로벌(영어) 비교 동기화 스크립트 (v5)**: `scripts/sync_global.py`
  - 호출: 한국어·영어 인덱스에 같은 key로 존재하는 핵심 카테고리 **14개 × (`/rankings?language=en&limit=20` + `/matrix?language=en&limit=20`) = 28회 호출**만 사용합니다(20~30회 예산 이내). 결과는 `public/data/global/{key}.json`과 `public/data/global_index.json`에 저장합니다.
  - 영어 인덱스 응답의 `meta.language=en`·6개 AI 서피스·20개 랭킹을 확인하고 다르면 실패시킵니다. `--only key1,key2`로 일부만 수집할 수 있고, 키는 환경변수로만 읽습니다.
- **자동 갱신·배포**: `scripts/sync.workflow.yml.example` (`.github/workflows/sync.yml`로 복사해 사용)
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
| `briefing.json` | **v9 주간 브리핑(결정 레이어)** — 42개 카테고리별 `status`(gap/edge/hold) · `sentence`(누가·무엇을·얼마로·언제까지) · `short` · 핵심 출처·주간 요약 · 기회 3건의 결정 문장. `scripts/build_briefing.mjs`가 스냅샷에서 미리 계산하며 `npm run build`의 `prebuild`로 자동 갱신됩니다(생성 시각은 스냅샷 시각으로 고정한 결정적 빌드). |
| `categories/{key}.json` | 카테고리별 스냅샷 42개. `documents.{rankings,matrix,citations,history,graph}`는 **GenRank.com API v2 응답 원문 그대로**(변형 없음) + 출처 URL·동기화 시각 |
| `questions_index.json` | 원문 백데이터 인덱스 — 42개 카테고리 × 질문 4개(총 168개, 판결·1순위 집계·인용 도메인·언급 브랜드)와 홈 하이라이트 3건(의견 갈림 (기회) · 핵심 출처 · 답변 이변). 카테고리 페이지는 이 파일 대신 아래 `questions_manifest.json`을 읽습니다 |
| `questions_manifest.json` | v9.1 경량 목록(6.9KB) — 원문 스냅샷이 있는 42개 카테고리의 key·이름·질문 수와 합계. 카테고리 페이지가 "이 카테고리에 원문이 있는지"·다른 카테고리 링크를 그릴 때만 사용 |
| `questions/{key}.json` | 카테고리별 원문 답변 스냅샷 42개. `responses[].{response_text,entities,citations}`는 `/questions/results` 응답 원문(용량이 큰 `cells_4w`만 제외)이고, `verdict`·`stats`는 GeoScope가 원문으로 계산한 값 |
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
  - **v9 결정 레이어(`src/lib/decision.js`)** — 같은 원시 카운트에 아래 규칙을 적용해 `이번 주 결론 한 줄`을 만듭니다(GeoScope 자체 계산이며 GenRank.com 공식 의견이 아님). 모든 임계치는 **`DECISION_RULES` 상수 한 곳**에 모여 있고, 화면의 `판정 기준 보기`와 `questionVerdictCode()`가 이 상수를 직접 읽습니다. 정적 질문 판결(`scripts/sync_questions.py`)도 같은 값을 계산하며 `scripts/validate_site.mjs`가 웹 판결 규칙과 대조해 불일치가 있으면 빌드 검증을 실패시킵니다.
    - `distinctLeaders` = AI 6곳이 각각 1순위(언급률 최대)로 꼽은 서로 다른 브랜드 수
    - 상태: **빈틈(gap)** = `distinctLeaders ≥ 4` 또는 의견 일치 `< 70` 또는 1위 브랜드 AI 커버리지 `≤ 3/6` · **틈(edge)** = `distinctLeaders 2~3` 또는 1위 커버리지 `≤ 5/6` 또는 출처 쏠림 `< 800` · **굳어진 판(hold)** = 그 외
    - 빈틈 문장 분기: 의견 일치 `< 65` → ‘추천이 제각각’ / 가장 갈리는 브랜드 격차 `≥ 40%p` → 그 브랜드를 앞세운 문장
    - 오늘의 출처 = `/citations` 응답 수 1위 도메인(공략 출처 TOP 3의 1번 카드와 동일). 인용 비중 1위가 아니지만 더 많은 AI가 동시에 인용하는 도메인은 근거 카드에 따로 표시
    - 행동 유형(`classifyDomainAction`): 직접 발행 가능(블로그·커뮤니티·영상 — **무료**) · 입점·리뷰 제휴(쇼핑·디렉터리·비교 플랫폼) · PR·기사 기고(언론·매체) · 기고·제휴 문의(전문 사이트·블로그, `other`) · 공식 스펙·FAQ(그 외 자사·공공·공식 문서)
    - 콘텐츠 단위: 도메인 성격에 따라 `비교·순위 글 1건` / `비교·순위 영상 1건` / `비교·후기 글 1건` / `입점·리뷰 등록 1건` / `기고·보도자료 1건` / `기고·제휴 문의 1건` / `공식 스펙·FAQ 정비 1건`
    - 마감 = 측정 주 시작일(일요일) + 6일인 **토요일**(예 `2026-12-20` → `12-26(토)`) — 다음 주간 순위가 측정되기 전입니다. “무료/협의”는 실제 견적이 아니라 행동 유형을 비용 축으로 옮긴 표현이며(협의 유형은 외부 비용 별도), 결론 카드 ‘얼마로’의 보조 문구는 `실제 견적 아님`입니다.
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
python3 scripts/sync_questions.py           # 42개 카테고리 원문 답변(질문 168개) 수집 (약 51회 호출, 같은 주는 skip)
python3 scripts/sync_global.py              # (선택) 14개 카테고리 영어(글로벌) 랭킹·매트릭스 수집 (28회 호출)
python3 scripts/validate_data.py            # 오프라인 정합성 검증

# 3) 의존성 설치 & 개발 서버
npm ci
npm run dev                                 # http://localhost:5173

# 4) 프로덕션 빌드 & 검증 & 프리뷰
npm run briefing                            # (build의 prebuild로 자동) public/data/briefing.json = v9 주간 결론·카드 요약 재계산
npm run build                               # dist/ 생성 (public/data → dist/data 포함)
node scripts/validate_site.mjs              # 빌드·스냅샷·briefing.json·프록시 모듈·시크릿·카피 위생 검사
node scripts/test_proxy.mjs                 # 프록시 화이트리스트·헤더·캐시·에러·Worker/Vercel 어댑터 모의 검증
npm run preview                             # http://localhost:4173

# 5) E2E (v9) — dist/를 스스로 띄워 검증 (또는 GEOSCOPE_URL로 라이브 검증)
#    (선택) Playwright 패키지는 PW_MODULE=/path/to/playwright 환경변수로 지정
node scripts/e2e_v9.mjs                     # 홈·진단·대질·브랜드·미리보기·404 · 3초 결론 · 근거 3 · 상세 탭 · 모바일 3화면 · 대비 AA · 콘솔/CORS/HTTP 0
GEOSCOPE_URL=https://geoscope-21z.pages.dev/ node scripts/e2e_v9.mjs   # 실시간 API 모드 포함 라이브 검증
node scripts/stress_test.mjs                # (v6.4 세대) 파괴 검사: 없는 해시 · 검색 XSS/긴 문자열 · 프록시 장애 5종 · 연타 20회 · 320px
node scripts/e2e_v6.mjs                     # (레거시) v6.4 UI 기준 E2E — 현재 UI는 e2e_v9로 검증합니다
```

> 스냅샷이 이미 저장소에 들어 있으므로 **API 키 없이도** `npm ci && npm run build`만으로 모든 기능이 동작합니다.
> 빌드는 `base: './'` 상대경로라 `https://<user>.github.io/<repo>/` 같은 하위 경로에서도 그대로 열립니다(해시 라우팅 `#/c/{key}?tab=...&brand=...`).
> 실시간 모드를 직접 확인하려면 ⓐ `api/genrank.js`가 함께 배포된 Vercel 주소에서 `GENRANK_API_KEY`를 설정하거나, ⓑ 화면 우측 상단 `스냅샷 모드` 칩을 눌러 배포한 Worker/Vercel 프록시 URL과 (선택) 본인 API 키를 입력하면 됩니다.

### URL 구조

- `#/` — 홈: 카테고리·브랜드 검색, 이번 주 기회 3건, 42개 카테고리 카드, 622개 전체 카테고리 둘러보기
- `#/c/{key}` (= `#/cat/{key}`) — 카테고리 대시보드. 기본 탭은 `핵심 진단`(해시에 `tab` 없음)
- `#/c/{key}?tab=duel&question={slug}` — AI 원문 대질(질문 선택) · `?tab=brand&brand={slug}` — 내 브랜드 리포트(브랜드 선택)
- 이전 탭 링크 호환(모두 3탭으로 매핑): `?tab=summary`·`?tab=matrix`·`?tab=trend`·`?tab=rx`·`?tab=sources`·`?tab=graph` → 핵심 진단, `?tab=backdata`·`?tab=evidence`·`?tab=raw` → AI 원문 대질, `?tab=brand` → 내 브랜드 리포트. 홈 기회 카드는 `?tab=duel&question={slug}`로 바로 이동합니다
- 정적 모드에서 정밀 진단 대상이 아닌 580개 카테고리(`#/c/{key}`) — `/categories`의 상위 3개 브랜드 미리보기 + GenRank.com 원문 링크. 실시간 API 모드에서는 전체 대시보드가 열립니다
- 없는 key — 오류 안내 화면 / 없는 브랜드 slug — 내 브랜드 찾기 안내 상태

## 6. 사용한 AI 코딩 도구

- **AI 코딩 도구: Pickle(니) AI 어시스턴트** — GenRank.com API v2 문서 분석·스키마 확인, 동기화 스크립트(`scripts/sync_genrank.py`·`scripts/sync_questions.py`·`scripts/sync_global.py`), 데이터 검증 스크립트, React/Vite 웹앱 설계·구현·스타일링, 실시간 API 프록시(`worker/`·`api/`·`shared/`), v5 실전 액션팩·한국 vs 글로벌 AI 갭·성적표 canvas 카드, v6 3탭 통합·UI/UX 리파인(원문 Markdown 노출 제거·도메인 nowrap·렌더링 보고서 카드), v6.1 겹침·공유 링크·중복 위젯 정밀 수정·n8n 스타일 인터랙티브 노드 플로우(`FlowPipeline.jsx`), v7~v8 디자인 리파인, **v9 “월요일 아침 3초 브리핑” 재설계**(결정 레이어 `src/lib/decision.js` · `scripts/build_briefing.mjs` → `briefing.json` · `ConclusionCard` · 화면별 결론→근거 3→상세 탭 구조 · 상태 필터 · Pretendard 가변 서브셋 · 대비 AA 수정 · 키보드 접근성), README·워크플로 작성, 로컬·라이브 브라우저 자동 검증(Playwright)까지 전 과정을 AI 에이전트가 수행했습니다.
- 사용자(락, RAKWORKS STUDIO)가 제품 방향(“진단 + 처방” 결합, 기회 중심 프레이밍), 참가 등록, 최종 검토·배포 승인을 담당했습니다.
- 프레임워크/라이브러리(React 18, Vite 5)는 오픈소스이며, 런타임에 별도의 AI 서비스 호출은 없습니다. 실시간 API 모드에서만 GenRank.com API v2를 프록시를 통해 호출합니다.

## 7. 검증 결과 (v9.1 — 라이브 https://geoscope-21z.pages.dev · 2026-12-22)

### 7.0 v9.1 약점 보강 검증 (최신, 커밋 `deafd4c`)

- **판정 기준 보기**: 홈 상태 필터·범례(`.v9-status-criteria`), 핵심 진단·내 브랜드 리포트 결론 카드의 `판정 기준 보기` 버튼(`data-conclusion-action="toggle-criteria"`), AI 원문 대질 판결 패널(`.v9-verdict-criteria`)에서 1클릭으로 열고 닫힙니다. 내용은 `src/lib/decision.js`의 `DECISION_RULES` 상수에서 직접 렌더한 4섹션(상태 판정 · 질문 판결 · 빈틈 문장 분기 · ‘얼마로’ 표기)이며, “빈틈·틈·굳어진 판과 질문 판결은 GeoScope 규칙 판정이며 GenRank.com 공식 의견이 아닙니다”와 “실제 견적 금액은 제공하지 않습니다 — GenRank.com에 비용 정보가 없습니다”를 함께 표시합니다. e2e는 상수에서 파생한 기대 문자열(4종 이상·70 미만·3곳 이하·800 미만·4곳 이상·40% 이상·2종 이하·40%p 이상 등)과 패널 텍스트를 대조하고, 열림·닫힘·`aria-expanded`·4섹션·가로 넘침 0을 확인합니다.
- **‘얼마로’ 정밀 표기**: 결론 카드의 ‘얼마로’ 보조 문구를 `실제 견적 아님`(`COST_SUB`)으로 통일했고, 공략 출처 TOP 3 부제와 판정 기준 패널에 무료/협의가 행동 유형 표기이며 협의는 **외부 비용 별도**임을 명시했습니다.
- **429 방어·요청 병합·장기 캐시**: `shared/genrank-proxy.js` 재배포(Worker 버전 `58420a60-e369-4999-a4e1-6ec1c7fd6b58`) — `Cache-Control: public, s-maxage=86400, stale-while-revalidate=604800`, in-flight 요청 병합(`X-Proxy-Cache: COALESCED`), 업스트림 429 시 7일 보존 stale 사본으로 `200` + `X-Proxy-Cache: STALE` + `X-Proxy-Upstream-Status: 429` 폴백, 15~60초 전역 쿨다운. 클라이언트(`src/lib/live.js`)도 동일 URL 동시 호출을 병합하고 429 시 20~120초 로컬 쿨다운 + 상단 안내 배너(`[data-live-notice="rate-limit"]`) + 스냅샷 폴백을 수행합니다. Worker `/?health=1` 응답의 `cache`가 새 정책 문자열로 확인됐습니다.
- `node scripts/test_proxy.mjs` — **45/45 통과**(기존 37 + v9.1 8검사): 동시 3회 → 업스트림 1회 병합, 업스트림 429 → STALE 200 폴백, 쿨다운 중 업스트림 재호출 0, stale 없는 429의 `RATE_LIMITED` JSON, Worker Cache API stale 경로, Retry-After 파싱, 장기 캐시 헤더.
- **정적 원문 커버리지 확장**: `public/data/questions/` 15개 카테고리(질문 60 · 원문 응답 360 · 인용 1,740) → **42개 카테고리(질문 168 · 원문 응답 1,008 · 인용 4,914)**. 누락 27개 카테고리를 `scripts/sync_questions.py`로 2초 간격 순차 호출(질문 목록 27회 + 벌크 결과 6회 = 33회, 누락 보완 0)해 채웠고, 실행 직후 `X-Quota-Remaining`은 759/1,000이었습니다. 홈 하이라이트 3건은 확장 후에도 3건(의견 갈림: 비타민 및 영양제 · 핵심 출처: 중고거래 앱 · 답변 이변: AI 및 자동화)으로 재계산됐습니다.
- **성능 부작용 방지**: `questions_index.json`은 0.34MB → 0.92MB가 됐지만 카테고리 페이지는 새 경량 `questions_manifest.json`(6.9KB)만 읽어 원문 유무·다른 카테고리 링크를 그립니다(홈은 계속 `questions_index.json` 미요청).
- `npm run build` · `node scripts/validate_site.mjs` — 통과 (`briefing.json` 42개 결정 · `questions snapshot: 42/42 curated categories, 168 questions, 1008 verbatim AI responses, 4914 citations · verdict rule 0 mismatch` · `questions_manifest.json 6.9 kB` · 시크릿 스캔 160개 파일 0). `python3 scripts/validate_data.py` — OK(기존 `products-food-beer` 동점 경고 3건만).
- `node scripts/e2e_v9.mjs` — 로컬 dist **73/73 통과**, 라이브 `GEOSCOPE_URL=https://geoscope-21z.pages.dev/` **80/80 통과** (마지막 7검사는 라이브 전용: 실시간 API 모드 3 + 429 폴백 시뮬레이션 4). 콘솔 에러 0 · 페이지 에러 0 · CORS 0 · HTTP 4xx/5xx 0(의도적인 404/400 및 429 시뮬레이션 예외) · 가로 넘침 0 · 판정 기준 패널을 연 5개 화면의 대비 AA 미달 0(총 점검 텍스트 308~430개/화면).
  - **레이아웃**: 데스크톱 진단 결론 567px · 근거 3개 bottom 844px(≤900) · 대질 결론 657px · 브랜드 722px. 모바일 진단 결론 756px(≤812, 판정 기준 버튼 1개 추가로 카드 +43px) · 대질 결론 카드 810px(≤812) 유지.
  - **429 시뮬레이션(라이브)**: 브라우저에서 서비스-푸드 프록시 응답을 429로 가로채자 상단에 “실시간 API 호출 한도(429) — 잠시 요청을 쉬고 있습니다. 스냅샷이 있는 화면은 내장 스냅샷으로 표시…” 배너가 뜨고, 결론 카드는 내장 스냅샷(컬리 1위)으로 정상 표시됐으며 `실시간 API` 모드 칩은 유지됐습니다. 닫기 버튼도 동작했습니다.
  - **실제 429 관찰**: 라이브 e2e 첫 실행은 Worker 캐시가 차가운 상태에서 짧은 시간에 여러 페이지(서비스-푸드·비타민·신용카드·사람)를 연속 호출해 업스트림 분당 한도(30)에 걸려 429가 실제로 발생했습니다(그때도 방어 로직이 동작해 화면은 스냅샷으로 표시). e2e가 여는 URL들을 Worker에 2.6초 간격으로 순차 워밍(39회 중 업스트림 MISS 6)한 뒤 재실행해 80/80을 확인했습니다.
- **라이브 스크린샷**: `raw/redesign/shots/v9-1/` — `home-desktop-criteria.png`, `diag-desktop-criteria.png`, `live-ratelimit-desktop.png` 외 라이브 전체 화면 스크린샷과 `run.log`.

### 7.0.1 v9 재설계 검증 (이력)

- **라이브**: Cloudflare Pages `geoscope` (GitHub `rakworksstudio/geoscope` main 자동배포 + 프록시 Worker `geoscope-genrank-proxy.henemi-remote.workers.dev`). 실시간 API 모드 확인(헤더 칩 `실시간 API` · `/categories/services-food/rankings` 등 200 · CORS 0).
- `node scripts/e2e_v9.mjs` (로컬 dist) — **52/52 통과**, `GEOSCOPE_URL=https://geoscope-21z.pages.dev/ node scripts/e2e_v9.mjs` (라이브) — **52/52 통과**, 콘솔 에러 0 · 페이지 에러 0 · CORS 0 · HTTP 4xx/5xx 0(의도적인 없는 카테고리 404/400 제외) · 가로 넘침 0.
  - **3초 결론**: 데스크톱 1280×900 첫 화면에 결론 문장 전체(홈 bottom 686px · 진단 567px · 대질 657px · 브랜드 690px < 900), 모바일 375×812 첫 화면에 홈·진단·대질·브랜드 결론 문장 표시(진단 713px · 대질 810px ≤ 812).
  - **진단 구조**: 결론 → 근거 3개(첫 화면 bottom 820px) → 공략 출처 TOP 3(`top 846px`) → 상세 진단 탭 5개(언급률·노드 플로우·글로벌·주간·전체 출처, 키보드 열기·넘침 0).
  - **모바일 375px 스크롤 3화면(2,436px)**: 결정 정보(결론 + 근거 3 + TOP3)가 **1,836px**에서 끝남(이전 4,960px 화면 전체에 흔어져 있었음). 홈 기회 3건 868px(≤900) · 42개 카드 그리드 2열 2,894px(이전 8,270px).
  - **데이터 요청**: 홈이 `briefing.json`(10KB gz)만 쓰고 `questions_index.json`(340KB, 64KB gz)를 더 이상 받지 않음. 첫 로드 전송량 **4,902KB → 324KB**, FCP 504ms → **380ms**(데스크톱)/212ms(모바일). Pretendard 정적 6굵기 4.5MB → 가변·동적 서브셋.
  - **대비 AA**: 6개 기준 화면의 보이는 텍스트 약 2,800개 요소 자동 점검 **미달 0건**(수정 전 67건 — 보조 텍스트 #a1a1aa/#71717a, 히트맵 0% 셀, 빨간·초록 증감 칸).
- `node scripts/validate_site.mjs` — 통과 (`briefing.json` 42개 결정 · 20 빈틈 · 18 틈 · 4 굳어진 판 · 기회 3건 · 시크릿 0).
- **라이브 스크린샷**: `raw/redesign/shots/round1-live/` · `round2-live/` (홈·진단·대질·브랜드·미리보기·404, 데스크톱·모바일), 이전 화면 `raw/redesign/shots/before/`. 전/후 판정과 라운드별 변경은 `raw/redesign/improvements.md`.
- `node scripts/e2e_v6.mjs`(레거시 v6.4 UI 기준 305검사)는 v9 재설계로 DOM·카피가 바뀌어 더 이상 현재 UI의 기준이 아닙니다. 현재 기준은 `e2e_v9.mjs`입니다.

### 7.1 v6.4 시점 검증 기록 (이력, 이전 UI 기준)

- `npm run build` — Vite 5 프로덕션 빌드 성공(`dist/index.html` + 상대경로 자산 + `dist/data/` 스냅샷, `dist/data/global/` 포함)
- `node scripts/test_proxy.mjs` — **37/37 통과**. 프록시 화이트리스트(`language=ko|en` 포함)·`X-GenRank-Api-Key`·`Cache-Control: public, s-maxage=3600`·Worker/Vercel 어댑터·키 미노출 검증
- `python3 scripts/validate_data.py` — 스냅샷 구조·정합성 검사 통과(42개 카테고리 × 5문서, 622개 인덱스, 1,955개 브랜드, 질문 60개 × 응답 6곳 × 인용 1,740건, v5 글로벌 14개 카테고리)
- `node scripts/validate_site.mjs` — 상대경로·스냅샷·카운트·질문 스냅샷 15/15·글로벌 스냅샷 14/14·시크릿 스캔 124개 파일·프록시 모듈 4종·번들 문자열(`실전 액션팩`·`한국 vs 글로벌 AI 갭`·`성적표 이미지 저장 (PNG)`·`요약 링크·텍스트 복사` 등)·공격적/구식 카피 미포함 통과
- `node scripts/e2e_v6.mjs` — **305/305 통과** (콘솔 에러 0 · 페이지 에러 0 · HTTP 4xx/5xx 0건). v6.4에서 **UX Scorecard** 12개 체크와 CSV 내보내기·컴팩트 파이프라인 회귀가 추가되었습니다:
  - **3탭 구조**: 탭 정확히 3개(`핵심 진단`·`AI 원문 대질`·`내 브랜드 리포트`), 기본 탭 diag, 이전 탭 별칭 9종(`summary`·`matrix`·`trend`·`rx`·`graph`→diag, `backdata`·`raw`·`evidence`→duel, `brand`→brand) 매핑, 홈 하이라이트 카드 → `tab=duel&question=…` 이동
  - **핵심 진단**: 신호등 2개·결론이 스냅샷 계산과 일치, n8n 스타일 컴팩트 노드 플로우(노드 11·포트 22·베지어 엣지 20·포트 좌표 정합·인용 비중별 굵기·클릭/hover 하이라이트·인라인 인스펙터·활성 엣지 패킷 모션·모바일 2열×3행 스택), 공략 출처 TOP 3(도메인·유형·응답·점유·AI 수·행동 문구·대표 URL) 일치, 히트맵 기본 10행/60셀 → `20위까지 보기` 20행/120셀 → 되돌리기, 가장 갈리는/합의된 브랜드 하이라이트, 히트맵 행 클릭 → 해당 브랜드 리포트, 한국 vs 글로벌 TOP 5·1위 카드·한국 브랜드 진입·모델 구성(공통 4·글로벌만 2·한국만 2)·공통 브랜드 3쌍 표(여행 예약)·0쌍 안내(신용카드), 주간 급등/하락 TOP 3·주간 추이/동시 언급 접이식(차트·그래프 20노드), 전체 출처 데이터 접이식(도메인 20행·인용 URL 전체) 일치
  - **AI 원문 대질**: 질문 4개, 판결 코드·근거 2줄·질문 원문 링크·측정 주, 1순위 대질 요약 6행 = 원문 응답 엔티티, 원문 답변 카드 6장 = 3줄 클램프 발췌(260자)·`전문 보기` 전체 원문 일치·인용 링크 일치·언급 브랜드 칩, 질문 전환 시 해시 `tab=duel&question=…` 갱신, 비수집 카테고리(뷰티) 안내 + 15개 카테고리 링크
  - **내 브랜드 리포트**: 상단 액션 툴바 5버튼, 현재 노출·가장 약한 AI(네이버 AI탭 12.5%)·가장 강한 AI·경쟁사 인용 출처 TOP 3(도메인·건수), AI 6곳 격차 바 6행(rate·bench·gap)·최약/최강 강조, 성적표 canvas 1200×630 실제 픽셀 렌더링·요약 텍스트 일치, **생 Markdown 화면 노출 0(`.ap-md`·`[data-ap-markdown]` 없음)**, 렌더링 보고서 카드(KPI 4·출처 3행·비교 6행·제목 후보 3·체크리스트) , 글 초안 복사=클립보드=`pack.markdown` 정확히 일치, `.md` 다운로드 파일명·내용 일치, 요약 링크·텍스트 복사 일치, PNG 다운로드 파일명·시그니처·**1200×630**, PDF 인쇄 → `window.print()` 1회·`@media print`에서 헤더/툴바/성적표/본문 숨기고 보고서만·**A4 PDF 정확히 1장**·`afterprint` 후 클래스 해제, 1위 브랜드 검색 전환 시 “동시 언급 1순위 경쟁사 대비” 라벨·보고서 갱신, 없는 브랜드 안내
  - **도메인 텍스트**: 모든 화면(진단·대질·브랜드·보고서·성적표 요약)에서 `.dom` 토큰이 `white-space: nowrap`으로 한 줄에 온전히 표시되고 잘림(scrollWidth>clientWidth)·줄바꿈(getClientRects>1) **0건**
  - **모바일 375×812**: 홈·진단(폴드 펼침 포함)·대질(전문 보기 펼침)·브랜드(성적표·보고서·상세 펼침) 가로 넘침 **0px**, 탭 3개 한 줄 배치, PNG 다운로드(1200×630)·요약 복사 정상
  - **실시간 프록시 모드**: 모의 프록시로 `language=ko` 대시보드와 `language=en` 랭킹·매트릭스 동시 조회(비수집 카테고리 뷰티에서도 글로벌 갭 표시), 활성 질문 없음 안내, 영어 인덱스가 아닌 응답 폐기 및 안내 문구, 3탭 구조·브랜드 리포트 유지
- `node scripts/stress_test.mjs` — **30/30 통과**: 없는 카테고리/브랜드 해시 안내(앱 크래시 0) · 검색 XSS/특수문자/160자 입력 주입 0·넘침 0 · 프록시 health 500/깨진 JSON/연결 불가/타임아웃(8.0초)/데이터 500 시 스냅샷 폴백·친절한 오류 상태 · 노드·탭 20회 연타 후 노드 11·포트 22·엣지 20 유지 · 320px 모바일 가로 넘침 0px
- **UX Scorecard 실측값 (v6.4)**: 데스크톱(1280×800) FlowPipeline 전체 **527.5px ≤ 540px** (캔버스 420.6px · AI 노드 59.6px · 출처 노드 44.3px · 기본 인스펙터 30px) / 모바일(375×812) FlowPipeline 전체 **611.5px ≤ 720px** (AI 노드 48px · 2열×3행 · 출처 39.3px · 액션 39px · 가로 넘침 0px). 클릭 수: 공략 출처·액션 파악 **0클릭**, AI/출처 근거·원문 **1클릭**(인라인 인스펙터, 스크롤·페이지 이동 0), 브랜드 성적표 PNG 저장 **2클릭**(탭 1 + 저장 1). 도메인 nowrap 위반 **0건**(데스크톱 81개·모바일 검사 전수)
- **보안 점검 (v6.4)**: `grep` 스캔 기준 `grk_*`·`sk-*`·`AIza*`·`ghp_*`·JWT·이메일·API 키 대입값 **0건** (소스·dist 번들·`public/data/`·`git log -p`), `dangerouslySetInnerHTML`/`innerHTML`/`eval`/`new Function` **0건**, `target="_blank"` 앵커 27개 모두 `rel="noopener noreferrer"`, 인용 URL은 `safeHttpUrl()`로 `https?://`만 허용(`javascript:` 차단), `externalUrl()` 도메인 정규식 검증, `npm audit --omit=dev` **0 vulnerabilities**. `127.0.0.1`/`localhost`는 배포 주소가 아니라 공유 링크 살균(`src/lib/scorecard.js`)·자동 연결 가드(`src/lib/live.js`)의 로컬 호스트 판별 문자열로만 존재합니다.
- 새 스크린샷(v6.4): `raw/screenshots/v6-diag-desktop.png`, `raw/screenshots/v6-diag-desktop-top.png`, `raw/screenshots/v6-diag-mobile.png`, `raw/screenshots/v6-brand-desktop.png`, `raw/screenshots/v6-diag-320.png`, `raw/screenshots/v6-home-desktop.png`, `raw/screenshots/v6-brand-mobile.png`, `raw/screenshots/v6-brand-desktop-full.png`, `raw/screenshots/v6-duel-desktop-full.png`, `raw/screenshots/v6-duel-mobile.png`, 인쇄 PDF `raw/screenshots/v6-report-print.pdf`, PNG 내보내기 `raw/screenshots/v6-scorecard-export.png`
- 커밋 위생: `.gitignore`가 `raw/`·`node_modules/`·`dist/`·`.env*`를 제외합니다. `.env` 파일 없음, 하드코딩된 키 없음(시크릿 스캔 통과). GitHub 생성·푸시·공개·GenRank.com 제출은 여전히 수행하지 않았습니다(로컬 작업만).

## 8. 한계와 다음 단계

- **v9 결정 문장은 GeoScope의 규칙 기반 계산입니다.** `이번 주 결론 한 줄`의 상태(빈틈/틈/굳어진 판)·오늘의 출처·행동 유형·콘텐츠 단위·마감은 위 4.4 규칙으로 만든 참고 판단이며 GenRank.com 공식 의견이 아닙니다(화면의 `판정 기준 보기`가 같은 규칙을 상수에서 읽어 표시). “무료/협의”는 실제 견적이 아니라 행동 유형(직접 발행 / 입점·리뷰 제휴 / PR·기사 기고 / 기고·제휴 문의 / 공식 스펙·FAQ)을 비용 축으로 옮긴 표현이며, 협의 유형은 외부 비용 별도·결론 카드 보조 문구는 `실제 견적 아님`입니다.
- **v9 홈 요약(`briefing.json`)은 스냅샷 기준**입니다. 실시간 API 모드에서 카테고리 화면은 실시간 응답으로 같은 규칙을 다시 계산하지만, 홈의 이번 주 결론 카드는 마지막 빌드의 스냅샷(`week_start`) 기준입니다(주간 데이터 특성상 평일에는 같은 주 값).
- **v9 접근성·성능은 자체 스크립트 기준**입니다(대비 AA 계산, 콘솔·HTTP·넘침, 전송량·FCP 실측). Lighthouse 전체 점수나 스크린리더 실기기 검증은 포함하지 않았습니다.
- 기존 `scripts/e2e_v6.mjs`·`stress_test.mjs`는 v6.4 UI 기준 시나리오라 v9 DOM·카피 변경 뒤에는 부분적으로 맞지 않을 수 있습니다. 현재 UI 기준 검증은 `scripts/e2e_v9.mjs`입니다.
- 실시간 모드는 방문자 요청마다 프록시를 거칩니다. 프록시가 없으면(정적 Pages 단독) 42개 정밀 진단 · 42개 원문 백데이터 스냅샷만 열리고, 나머지 580개는 상위 3개 미리보기입니다.
- 실시간 카테고리 페이지 한 번에 대시보드 5회 + 질문 목록 1회 + 결과 1~4회 호출이 발생합니다. GenRank.com 기본 키 한도(분 10~30·일 100~1,000) 안에서 소규모 심사에는 충분하지만, 대량 트래픽은 `s-maxage=86400, stale-while-revalidate=604800` 캐시·동시 요청 병합·429 시 직전 성공 응답(stale) 폴백, 그리고 서버 키(프로젝트 키: 분 30·일 1,000·월 10,000)로 흡수해야 합니다. 429 쿨다운은 프록시 15~60초, 브라우저 20~120초입니다.
- 업스트림이 429를 돌려주고 **직전 성공 응답(stale)도 없는** 첫 요청이면 해당 화면은 한 번은 스냅샷(있으면) 또는 429 오류 안내로 떨어집니다. stale 사본은 환경변수 서버 키로 받은 성공 응답에만 저장되며(방문자 본인 키로 받은 응답은 공유하지 않음), 7일 보존입니다.
- `verdict`·`stats` 계산은 정적 동기화 스크립트(`scripts/sync_questions.py`)와 브라우저 실시간 빌더(`src/lib/genrankLive.js`)가 같은 규칙을 각각 구현합니다. `scripts/validate_site.mjs`가 저장된 질문 판결 168개를 `decision.js`의 `questionVerdictCode()`와 대조해 어긋남을 잡습니다.
- 원문 백데이터 스냅샷은 정밀 진단 42개 카테고리 전부(질문 168개)를 수집합니다. 실시간 모드에서는 이 제한이 사라집니다. 42개 밖의 580개 카테고리는 정적 모드에서 상위 3개 미리보기만 보입니다.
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
