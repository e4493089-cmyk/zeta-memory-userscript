# 제로북 부가기능 엔진 규격 보완안 (`docs/addon-spec.md` 추가·수정용)

- 기준 커밋: `9e78eec` (`zerobook.user.js` v1.9.17, `zerobook-ios-loader.user.js` v1.1.6)
- 목적: 실제 본체 코드와 대조해 확인한 기술적 충돌·누락 8건을 해결하고, 모바일 우선 UX 및 감성 애드온 표현력을 보안 제약 안에서 확보하기 위한 규격 보완안.
- 본 문서는 기존 `docs/addon-spec.md`의 해당 절에 바로 병합할 수 있도록 절 번호 기준으로 정리했다.

---

## 1. 네트워크·권한 계약 보완 (§9, §12.1)

### 발견된 문제
- `zerobook.user.js` 헤더의 `@connect`에 `raw.githubusercontent.com`이 빠져 있어 catalog·프리셋·리소스 다운로드가 Tampermonkey에서 차단된다.
- 본체 `request()`는 OpenRouter·Gemini·Vertex 외 모든 호스트를 `api: "cloud"`로 분류해 진단과 오류 안내가 섞인다.

### 규격 추가안
- **§9.1 배포 전제 조건**:
  - 베타판 및 병합 후 안정판 유저스크립트 헤더에 `@connect raw.githubusercontent.com`을 추가한다.
  - catalog 및 리소스 요청은 항상 `anonymous: true`, `GET` 전용, `https://raw.githubusercontent.com/<owner>/<repo>/...` 경로로만 제한한다.
- **§12.1 진단 스키마**:
  - `DIAG_ENUMS.api`에 `"addon-catalog"`를 추가해 `raw.githubusercontent.com` 요청이 클라우드 백업 오류로 오분류되지 않게 한다.
  - `DIAG_EVENTS`에 `addon-init`, `addon-render`, `addon-error`, `addon-catalog-fetch`, `addon-memory-inject`를 추가한다(자유 문자열·내용 미기록).

---

## 2. 저장소 인덱싱 · 금고 삭제 · 전환/방 삭제 정합성 (§10.1, §10.3, §10.4)

### 발견된 문제
- `zerobook.user.js`와 `zerobook-ios-loader.user.js` 모두 `GM_listValues`를 선언·주입하지 않으므로, 분산 키(`addon.record.*`, `addon.resource.*` 등)를 스캔할 수 없다.
- 암호화 IndexedDB 금고(`ZETA-Archive-Encrypted`)에는 `vaultRead`, `vaultWrite`만 있고 **`vaultDelete`가 없다.**
- `switchArchiveStorage()`는 `state`·`snapshots`만 이전하며, `deleteRoom()`은 부가기능 키를 정리하지 않는다.

### 규격 추가안
- **§10.1 전역 매니페스트 인덱스 도입 (`GM_listValues` 비의존)**:
  - `zetaMemory.v2.addon.engine` 키에 전역 인덱스(`presets`, `templates`, `resources`, `rooms` 각각의 키 목록과 바이트 수, 참조 카운트)를 보관한다.
  - 모든 부가기능 쓰기·삭제는 `serializedMutation("addon", ...)` 전용 잠금 도메인에서 데이터 키와 인덱스를 함께 갱신한다.
- **§10.1 금고 연동 및 전환 규칙**:
  - 본체 금고 헬퍼에 `vaultDelete(name)`를 추가한다.
  - `switchArchiveStorage()`(GM ↔ IDB 전환) 시 `addon.engine` 인덱스를 기준으로 모든 부가기능 키를 함께 이전하고 바이트/개수 검증을 수행한다.
  - GM → IDB 전환 검증이 완료되면 GM에 남아 있던 부가기능 평문 키 처리 정책(즉시 삭제 또는 사용자 확인 후 삭제)을 명시한다.
- **§10.4 방 삭제 연계**:
  - 본체 `deleteRoom()` 실행 시 해당 방의 `addon.room.<roomId>`, `addon.memory.<roomId>`, `addon.record.<roomId>.*`도 함께 삭제할지 확인(기본: 함께 삭제)하고 전역 인덱스를 갱신한다.

---

## 3. `askAI` 확장: 시스템 프롬프트 분리 · 온도 · JSON 복구 · 사용량 구분 (§3.3, §3.4, §4)

### 발견된 문제
- 현재 `askGemini()`와 `askAIInternal()`은 `temperature: 0.1` 고정 + 단일 `user` 메시지만 전송한다. 창작형 애드온(일기·편지·커뮤니티·타로)에서 문체가 경직되고 `regenerate`가 반복 결과를 낸다.
- `askAI()`가 모든 호출을 `summary-api-*` 이벤트로 기록하며, `recordApiUsage()`에 호출 구분(`purpose`) 필드가 없다.

### 규격 추가안
- **§3.3 프롬프트 실행 계약**:
  - `prompt`에 선택 필드 `temperature`(허용 범위 `0.2 ~ 1.0`, 기본 `0.7`, 엔진이 강제 클램핑)를 추가한다.
  - 엔진은 `askAI` 옵션에 `{ systemPrompt, temperature, purpose: "addon" }`를 전달한다.
  - Gemini/Vertex는 `systemInstruction`, OpenRouter는 `messages[0].role = "system"`으로 분리 전송한다. `system` 역할을 지원하지 않는 모델(Gemma 등)만 본체에서 안전 구분선과 함께 병합 폴백한다.
- **§3.4 JSON 응답 1차 정규화**:
  - `mode: "json"` 응답 검증 직전에 마크다운 코드 펜스 제거(`stripFence`) 및 첫 `{`~마지막 `}` 추출을 1회 시도한 뒤 스키마를 엄격 검증한다. 파싱 실패·스키마 위반 시 부분 수용 없이 전체 실패 처리하는 원칙은 유지한다.
- **§4 사용량 및 진단 분리**:
  - `recordApiUsage()` 행에 `purpose: "summary" | "addon"`을 기록해 최근 API 사용량 화면에서 본체 요약과 부가기능 호출을 구분 집계한다.

---

## 4. 기억 주입 동기 구조 · 복제문 정리 · InfoBox 방 연계 (§7.2, §7.4)

### 발견된 문제
- `memoryWithCards()`는 동기 함수이며 섹션 헤더가 대괄호 없는 `고정 설정`, `상시 기억` 등이다.
- `rewrittenEcho()`의 섹션 탐지 정규식과 `INJECTION_GROUPS` / `injectionWidgetData()`가 기존 6개 섹션명만 인식한다.
- v1.9.17 기준 InfoBox 상태창 방은 답변 수정 시 상태창이 소실되어 주입을 생략한다.

### 규격 추가안
- **§7.4 주입 경로**:
  - 비동기 주입 준비 단계(`memoryCarrierText` 호출 직전)에서 해당 방의 승인된 부가기능 기억이 1건 이상일 때만 저장소에서 읽어 `addonMemories` 선택 인자로 `memoryWithCards()`에 넘긴다. 승인 항목이 없거나 엔진이 꺼져 있으면 조회·문자열 추가를 일절 생략해 바이트 단위 동일성을 보장한다.
  - 섹션 헤더를 본체 규칙과 통일(`부가기능 기록`)하거나 `[부가기능 기록]`을 쓰되, `rewrittenEcho()` 섹션 정규식·`INJECTION_GROUPS`·주입 기록 위젯에 `addon` 항목을 함께 등록한다.
- **§7.2 InfoBox 방 안내**:
  - 현재 방이 `infoBoxPaused`이거나 최근 답변이 상태창으로 주입 생략된 상태면, 부가기능 기억 승인 화면에 *"현재 방은 상태창 보호로 본편 자동 주입이 생략되고 있어요(보관·열람은 가능)"* 안내를 표시한다.

---

## 5. 베타 버전 표기와 진단·iOS 로더 정규식 호환 (§14, §17.3, §17.6)

### 발견된 문제
- `diagnosticRecord()`의 `scriptVersion`은 숫자·점 형식(`^\d{1,4}(?:\.\d{1,6}){0,4}$`)만 허용해 `-beta` 문자열이 누락된다.
- `zerobook-ios-loader.user.js`의 `sourceVersion()`도 `^\d+\.\d+\.\d+$`만 통과시킨다.

### 규격 추가안
- **§17.3 진단·버전 분리**:
  - `DIAG_ENUMS.edition = ["stable", "beta"]`를 추가하고, `scriptVersion` 정규식을 `-beta(?:\.\d+)?` 접미사까지 허용하도록 확장한다.
  - `tools/make-beta` 검증 항목에 `// zerobook-ios-bridge-v1` 및 `// zerobook-core-end-v1` 마커 보존 검사를 추가한다.
  - 베타 iOS 로더(`zerobook-ios-loader-beta.user.js`)는 `@name 제로북 Beta`, `@namespace https://zeta-ai.io/zerobook-beta`, `-beta` 버전 문자열을 인식하도록 생성한다.

---

## 6. 선언형 템플릿 · CSS · 시점 참조 표현력 보강 (§3.5, §3.6, §6.1)

### 발견된 문제
- `{{#if path}}`만으로는 타로 순차 공개(`@index < state.revealed`), 탭 활성 분기(`state.tab === 'timeline'`), 정/역방향 표시를 선언형으로 표현하기 어렵다.
- `perspective: "target"`이 본체 `knowledgeRows()`의 6가지 인지 상태(`known`, `hiding`, `suspects`, `mistaken`, `uncertain`, `unknown`) 중 어디까지 포함·제외하는지 모호하다.

### 규격 추가안
- **§3.5 템플릿 안전 내장 헬퍼 (임의 식 평가 금지 유지)**:
  - `{{#each}}` 블록 안에서 `{{@index}}`(0부터), `{{@number}}`(1부터), `{{@first}}`, `{{@last}}` 메타 변수를 제공한다.
  - 비교 블록 헬퍼 3종만 추가한다: `{{#eq a b}}…{{else}}…{{/eq}}`, `{{#lt a b}}…{{/lt}}`, `{{#gt a b}}…{{/gt}}`. 인자는 경로 또는 리터럴(문자열/숫자/불리언)만 허용한다.
- **§3.6 CSS 허용 기능 명시**:
  - 외부 통신·실행 위험 구문(`url(`, `@import`, `@font-face`, `expression(`, `image-set(` 등)은 기존대로 전면 차단한다.
  - 감성 디자인 구현을 위해 **CSS 커스텀 속성(`--*`), `linear-gradient` / `radial-gradient` / `repeating-linear-gradient`, `border-radius`, `box-shadow`, `transform`, `@keyframes`(외부 참조 없는 단순 전환)** 는 허용됨을 명세에 명시한다.
- **§6.1 `perspective: "target"` 6상태 매핑 및 화자 폴백**:
  - 포함: `known`("[알고 있음]"), `hiding`("[알지만 숨기는 중]"), `suspects`("[의심 중]"), `mistaken`("[잘못 알고 있음]"), `uncertain`("[불확실]").
  - **엄격 제외**: `unknown`("모르는 것으로 확인") 및 `conflict` 카드는 프롬프트에 넣지 않는다(전지적 시점 누수 방지).
  - 인물 카드가 아직 없는 방에서는 수집된 대화(`archiveLedger`/`turns`)의 발화자 이름 목록을 대상 인물 후보(`targets`) 폴백으로 사용한다.

---

## 7. 모바일 우선 렌더링 레이아웃 및 기존 애드온 공존 (§8.1, §0)

### 발견된 문제
- 모바일(360~430px)에서 패널 본문 안에 고정 높이 `iframe`을 넣으면 바깥 패널과 안쪽 `iframe`이 스크롤을 서로 가로채는 **이중 스크롤(Scroll Trap)** 이 발생한다.
- 현재 `#zlm-addon-manager`에는 v1.9.14 응답 교정 UI와 테스트(`tests/zerobook-addons.cjs`)가 직접 결합되어 있다.

### 규격 추가안
- **§8.1 모바일 풀시트 뷰어 규칙**:
  - 개별 애드온 실행 시 모바일에서는 전체 화면 시트(`100dvh`, `overflow: hidden`, `display: flex; flex-direction: column`)를 열고, **상단 48px 미니 헤더 + 중앙 `flex: 1` `sandbox` iframe + 하단 Sticky 액션 독(`env(safe-area-inset-bottom)` 대응)** 으로 배치한다.
  - iframe이 남은 뷰포트 전체를 점유하므로 내부 스크립트 기반 자동 높이 조절 없이도 이중 스크롤이 발생하지 않는다.
  - 상단 헤더에 **몰입(캡처) 모드** 토글을 두어 헤더·하단 독을 숨기고 결과 화면만 깔끔히 감상·캡처할 수 있게 한다.
- **§0 기존 응답 교정과의 공존**:
  - 기존 `#zlm-addon-manager`의 응답 교정 스위치·톱니바퀴·`dialog#zb-refine-dialog` 구조는 그대로 유지해 `tests/zerobook-addons.cjs` 회귀를 방지하고, 신규 범용 엔진은 별도 형제 컨테이너(`#zlm-addon-engine`)에 마운트한다.

---

## 8. 본체 크기 기준 갱신 (§12.2)

- 기준 시점(v1.9.17) `zerobook.user.js` 실제 크기는 **약 922KB (9,746줄)** 이다. §12.2의 기준 수치(895KB)를 최신 안정판 기준으로 갱신해 측정 오차를 없앤다.
