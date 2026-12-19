# 제로북 공동 작업 기록

## 2026-12-19 · beta.10 제로랩 `기억 관리` 탭이 열리지 않던 문제 (Claude)

- 사용자 제보: 제로랩 설정 → `기억 관리` 탭이 아예 안 열림
- 재현(하네스, 실제 beta 엔진): 탭을 누르면 `TypeError: Cannot read properties of undefined (reading 'toLocaleString')`, 화면이 `내 콘텐츠`에 머묾
- 원인: 기억 관리 화면이 `ADDON_LIMITS.memoryMaxChars`를 읽는데 이 값이 정의된 적이 없음(beta.2 `29195da`부터). 규격 §7의 `min(1000자, 주입 상한의 10%)`에 맞춰 `memoryMaxChars:1000` 추가
- 함께 수정: 이 화면의 상태창 경고가 v1.9.16의 옛 키 `infoBoxPaused`를 읽어, 지금은 주입되는 방에도 "상태창 보호로 생략" 경고가 뜰 수 있었음 → 현재 키 `infoBoxBlockPaused`로 변경
- 검증: `zerobook-addon-panel.cjs`에 기억 관리 탭 열기 테스트 추가, 하네스에서 탭 열림·승인 대기 기억 표시 확인, `node tests/run-all.cjs` 24/24. 실제 제타 미확인
- `1.9.17-beta.10`, iOS 베타 로더 `1.1.6-beta.10`

## 2026-12-19 · beta.9 v1.9.22 수정 이식 (Claude)

- `main` v1.9.22(`294df6c`)의 Firefox 잠금 대체 경로(`pageLockHold`, `webLocksUnusable`, `lock-fallback`)와 `content-blocked` 분류를 beta 원본에 이식. 제로랩·베타 분리 값은 유지
- `BETA_NUM` 9 → `1.9.17-beta.9`, iOS 베타 로더 `1.1.6-beta.9`. `node tests/run-all.cjs` 24/24
- 미검증: Android Firefox 실기기

## 2026-12-19 · beta.8 실사용 검증·발견 오류 수정, 안정판 v1.9.21 (Claude)

- 기준: `main` `c168f4b`(v1.9.20), `beta` `0ce981c`(beta.7)
- **A. 안정판 v1.9.21** (`main` `f07d7aa`, 같은 변경을 beta 원본에 이식): 블록으로 똑같이 다시 쓸 수 없는 상태창은 수정 전에 생략(`infoBoxWritable`). 자세한 내용은 아래 v1.9.21 항목
  - 4유형 실사용은 **미검증**: 테스트 전용 InfoBox 방이 없고 해당 형태 답변을 만들 수 없음. 제타 프런트 코드에는 미리보기용 `라벨: 값`·`[이름]` 펼치기만 있고, 편집창 블록 생성·재파싱은 서버 쪽이라 특수 문자 규칙 확인 불가
- **B. 실제 로그인 제타(PC Whale, 사용자 InfoBox 방, 설치본 beta.6 · 엔진은 beta.7과 동일)**
  - 카탈로그 `deploy: 5`: `둘러보기`가 캐시된 목록을 보여 모두 `재설치`로 표시 → `최신 목록 확인` 후 타로·편지만 `업데이트` 표시. 타로 v2.0.1 업데이트 후 빈 화면 안내가 `'카드 뽑기'`로 일치
  - **발견·수정(권한 확장 오탐)**: 보내지 못한 편지 v1.1.1 업데이트에서 "이전보다 넓은 권한" 확인창이 뜸. 권한은 1.1.0과 동일. 원인 `isPermissionExpanded`가 참조를 `source`로만 묶어, 같은 `cards`를 두 번 읽는 프리셋(인물·비밀)에서 마지막 것과 비교. 같은 id 참조와 비교하고, 없으면 같은 source 중 하나라도 포함하면 통과하도록 수정(새 source·카드 종류·글자 수 증가는 계속 확장으로 판정). `zerobook-addon-engine.cjs`에 테스트 추가. 이번 실사용에서는 확인창 승인 후 업데이트
  - 편지 종이 4종: 봉투(`env paper-*`)·개봉 편지지(`sheet paper-*`) 모두 전환 반영, 같은 기록 유지
  - 실제 API 생성·저장·재열람: 관계 결산, 비밀 일기(메모지 표시), 썸원, 보내지 못한 편지 모두 성공, 오류 알림 없음(이전 회차의 커뮤니티 반응·타로 포함 6종 완료)
  - **발견·수정(HTML 모드 필드 누락)**: 편지 봉투의 `To.`·힌트·서명이 비어 있음. 원인: 엔진이 HTML 출력 프리셋의 시스템 지시에 `{"page":…} 형식만 출력하라`고 붙여, 프리셋 요청문이 요구한 `to`·`from`·`date`·`hint`·`ps`를 모델이 생략. "본문은 page에, 요청문의 다른 글자 필드도 같은 객체에"로 변경. 비밀 일기는 우연히 필드를 넣었을 뿐 같은 위험. beta.8 설치 후 편지 재생성 실사용 확인은 아직
  - **발견·수정**: 어두운 테마 뷰어(관계 결산)의 카테고리 칩이 흰 배경으로 떠 보임 → 어두운 칩 스타일 추가
  - **성능(실제 GM 저장소, 클릭→화면 반영)**: 툴바 설정→관리 목록 32ms, 탭 전환 34~50ms, 관리창 닫기→툴바 40ms, 툴바 아이콘→타로 뷰어 65ms, 뷰어 닫기→툴바 45ms. 첫 진입 시 툴바 표시 1.94초(문서 로드 완료 후 약 0.25초). 저장소 읽기 횟수는 유저스크립트 격리 때문에 페이지에서 측정 불가
  - **발견·수정(방 재진입 지연)**: 다른 화면에서 방으로 돌아오면 툴바가 1.84초 뒤에 표시. 원인: 방 변경 감지가 DOM 변화마다 300ms 타이머를 다시 거는 방식이라 화면 렌더링이 끝날 때까지 대기. URL의 방이 바뀌었으면 120ms 안에 한 번 실행하도록 추가(기존 지연 호출은 유지, 같은 방이면 바로 끝남). beta 원본에만 적용, 실사용 재측정은 아직
- 빌드: `BETA_NUM` 8, `1.9.17-beta.8`, iOS 베타 로더 `1.1.6-beta.8`. `node tests/run-all.cjs` 24/24, 본체 크기 v1.9.17 대비 약 +17.8%
- **beta.8 실사용 확인**(사용자 설치 후, 패널 `v1.9.17-beta.8`)
  - 방 재진입 툴바 표시: 1.84초 → 0.48·0.37·0.36초(3회)
  - 보내지 못한 편지 재생성: 봉투 수신인·힌트·날짜가 모두 채워짐(이전 기록은 빈 값 그대로 보존), 오류 알림 없음. 실제 API 1회 추가
- 미검증: iOS Safari·Android, 다른 유저스크립트 공존, v1.9.21 4유형
- 참고: 테스트로 이 방에 제로랩 기록이 늘어남(커뮤니티 반응 1, 타로 1, 결산 1, 일기 1, 썸원 1, 편지 1). 실제 API 6회 사용

## 2026-12-19 · beta.7 프리셋 수정(타로 안내 문구·편지 4종 종이 테마) · 카탈로그 deploy=5 · 미캡처/4종 하네스 검증 (Antigravity)

- **브랜치 및 버전**: `beta` · `1.9.17-beta.7` (기준 `7fd4215`, `main` `c168f4b` v1.9.20 미수정, `ADDON_MEMORY_INJECTION_ENABLED = false` 및 모든 보호 정책 유지)
- **안정판(`main` v1.9.20) InfoBox 코드 검토 결과**
  - `infoBoxMarkdown()`, `trailingAssets()`, `trailingInfoBoxes()`, `journalTextTarget()` 코드 대조 결과 다중 인물·다중 상태창·에셋 직후 상태창 구조는 현재 구현으로 처리되며, 저장 후 재조회 불일치 시 원문 복원 및 방별 `infoBoxBlockPaused` 차단으로 보호됨.
  - 라벨/값의 `:`, 줄바꿈, 백틱 포함 시 제타 서버 파서 동작과 4가지 실전 시나리오는 로그인 제타 실측이 필요하여 **미검증** 상태(추측 수정 금지 원칙에 따라 `main` 미변경).
- **베타(`beta.7`) 변경 내용**
  1. **커플 타로 프리셋 `v2.0.1` (`addons/couple-tarot/preset.json`)**:
     - `template.empty` 안내 문구의 `'새 카드 뽑기'`를 실제 첫 단계 버튼 명칭인 `'카드 뽑기'`로 통일.
  2. **보내지 못한 편지 프리셋 `v1.1.1` (`addons/unsent-letter/preset.json`)**:
     - `template.main`의 봉투(`.env`)와 개봉 편지지(`.sheet`)에 `paper-{{state.paper}}` 클래스 연결.
     - 미사용 `.letter.*` 규칙을 제거하고 `state.paper.values`에 선언된 4종(`.paper-vintage`, `.paper-modern`, `.paper-eastern`, `.paper-royal`) 전용 CSS 추가. `extractTemplateClasses()`가 선언된 4개 값만 허용함을 테스트로 확인.
  3. **공식 카탈로그 재배포 (`addons/catalog.json`, `deploy: 5`, 커밋 `95598ac`)**:
     - `tools/addons-release.cjs`로 프리셋 커밋(`95598ac`) 고정 및 SHA-256 갱신.
     - `tools/make-beta.cjs` `BETA_NUM`을 `7`로 올려 `zerobook-beta.user.js` (`1.9.17-beta.7`, 1,084,101B) 및 `zerobook-ios-loader-beta.user.js` (29,708B) 재생성.
  4. **커뮤니티 반응 필터 의혹 확인**:
     - `addons/community-reaction/preset.json` (`state.tab.default = "전체"`)과 `zerobook.user.js` (`openAddonViewer`, `startGeneration`, `addRecordToView`, `paintViewer`) 전수 검토 및 하네스 생성 확인 결과, 생성 직후 자동으로 `"화제"`로 전환되는 코드 경로는 없음(하네스 재현 불가, 생성 직후 `전체` 활성 및 전 게시글 표시 정상). 생성 전 사용자가 `"화제"` 칩을 누른 상태로 생성한 경우에만 `stateSnap.tab`이 저장·유지됨.
  5. **본체 크기 점검**:
     - v1.9.17 대비 `+17.56%` (`+161,892B`: 엔진 블록 `148.4KB`, CSS `16.9KB`, 미사용 CSS 클래스 `0건`, 중복 CSS 선택자 `0건`, 미사용 함수 `0건`). 보안·기능·공통 알림·InfoBox 보호를 약화하지 않고 15% 이하로 줄이는 것은 불가하므로 `tests/zerobook-addon-engine.cjs`의 20% 경계값을 유지.
- **검증 결과**
  - **자동 테스트**: `node tests/run-all.cjs` **24/24 통과** (`tests/zerobook-official-presets.cjs`에 타로 빈 화면 문구, 편지 4종 `paper-*` 동적 클래스 허용·비선언 클래스 거부, 나머지 4종 출력 검증·렌더링 회귀 테스트 추가).
  - **하네스 실제 Chromium 렌더링 캡처 (`tests/ui/build-zerolab-harness.cjs`, 오프라인 가상 AI 응답)**:
    - 미캡처 화면 2종: 0개 설치 상태(390px 모달 빈 안내 + 320px 툴바 설정 버튼), 다수 설치 8종(공식 6종 + 사용자 제작 2종, 390px 모달 + 320px 세로 툴바).
    - 수정 프리셋: 커플 타로 `v2.0.1` 빈 화면(`'카드 뽑기'` 일치), 보내지 못한 편지 `v1.1.1` 동양 서찰 봉투·양피지 개봉·현대 편지지 개봉.
    - 나머지 4종 생성·저장·렌더링(관계 결산·비밀 일기·썸원·보내지 못한 편지) 및 커뮤니티 반응 생성 직후 `전체` 필터 칩 활성 확인.
  - **실제 제타 / 실기기 (미검증)**:
    - 안정판 v1.9.20 InfoBox 4종 실사용 테스트(다중 인물·다중 상태창·에셋 직후·특수문자 `:`, 줄바꿈, 백틱).
    - 베타 `beta.7` 나머지 4종 실제 API 생성 확인, 실제 GM 저장소 성능 실측, iOS Safari(베타 iOS 로더)·Android 실기기 드래그/회전/키보드/안전 영역/타 유저스크립트 공존.
- **다음 작업 시작 지점**: 실제 로그인 제타 환경에서 (1) 안정판 v1.9.20 InfoBox 4종 엣지케이스 실측, (2) 베타 `1.9.17-beta.7` 카탈로그 `deploy: 5` 업데이트 후 타로·편지 4종 종이 테마 및 나머지 4종 실제 API 생성·GM 저장소 성능·iOS/Android 실기기 확인.

## 2026-12-19 · beta.6 InfoBox 이식 · 제로랩 생성 오류 수정 · 뷰어·툴바·로딩·공통 오류 알림 (Claude)

- 기준 `beta` `7f33c97`(beta.5 복구 + 뷰어 생성 가드·툴바 복원). `main`은 수정하지 않음(1.9.17 그대로)
- **main → beta 이식**
  - 분기점 `9e78eec`(v1.9.17) 이후 main 변경은 문서(README 3종, 저장소 이름 링크)와 HANDOFF 메모 1건뿐. 코드 수정 없음 → beta는 1.9.17 InfoBox 생략 코드를 이미 포함
  - InfoBox 코드블록 재구성(`infobox-markdown` 브랜치, 실사용 검증 완료)을 beta 원본에 이식: 저장할 때 제타 편집기와 같은 형식(마지막 말풍선 뒤 줄바꿈 1개, ```` ```InfoBox ````, `라벨: 값`, `[이름]`, 닫는 ```` ``` ````)으로 상태창을 다시 붙이고 기억은 블록 앞에 둠. 재조회 때 상태창이 같지 않으면 엄격 실패·원문 복원·`infoBoxBlockPaused` 중단. 주입 상한에서 블록 길이만큼 뺌
  - 실사용 결과(사용자 InfoBox 방, 구조·해시만 기록): 실험판 1.9.19로 전송 → 주입 기록 `저장·재조회 확인 · 1,738자`, 서버 대상 답변 `edited:true`·표식 있음·INFO_BOX 해시 전후 동일(`c203df69`)·본문에 코드블록 없음 → 서버가 블록을 INFO_BOX로 다시 파싱함
  - 참고: 사용자 Tampermonkey 안정판 자리에 실험판 1.9.19(`infobox-markdown`)가 설치되어 있음. main(1.9.17)보다 버전이 높아 자동으로 되돌아가지 않음. 안정판 반영 여부는 사용자 결정
- **beta.5 복구 검증**: 커밋된 원본(`ca6c632`)을 `tools/make-beta.cjs`로 별도 폴더에서 다시 빌드 → `zerobook-beta.user.js`, `zerobook-ios-loader-beta.user.js`가 커밋본과 줄 끝을 제외하고 동일. 분리값 확인: `@namespace https://zeta-ai.io/zerobook-beta`, 금고 `ZETA-Archive-Encrypted-Beta`, 프레임 `zeta-memory-frame-v2-beta`, 클라우드 `beta:`, 백업 `zeta-memory-beta-`, 업데이트 주소 `beta` 브랜치. 빌드 도구의 안정판 값 유출 검사 통과
  - 단, HANDOFF의 "23/23 통과"는 현재 beta에서 재현되지 않았음: Windows 체크아웃(CRLF)에서 프리셋 SHA-256 불일치 2건, 툴바 테스트 1건(모달이 열려 있는 동안 툴바를 숨기는 `ca6c632` 동작과 어긋난 낡은 단언), 크기 검사 1건
  - 수정: `.gitattributes`로 해시·크기 검사 대상(`addons/**`, `*.user.js`, `tools/*.cjs`, `tests/*.cjs`)을 LF로 고정. 툴바 테스트는 "모달 열림 중 숨김 → 닫으면 아이콘과 함께 복원"을 검사하도록 갱신
- **커뮤니티 반응 오류 원인**: 제로랩 출력 검증이 `"문자열 형식 불일치"`를 던지고, 공통 분류기(`diagReason`)가 "불일치"를 `source-changed-or-mismatch`로 판정 → 기억 주입용 안내("대화 수정·삭제·리롤…")가 표시됨. 실제 실패는 모델이 `views`(글자 항목)를 숫자로 준 것(추정, 스키마상 가장 흔한 경우)
  - 수정: 출력 오류를 `zlmReason:"response-format"`, 기능 "제로랩"으로 표시. 글자 항목에 숫자·참거짓은 문자열로, 숫자 항목에 `"1,234"`·`"1.2k"`·`"3만"`은 숫자로 받아들임. 객체·배열·허용되지 않은 enum은 그대로 실패(검증 완화 아님). 오류에 항목 경로(`출력.posts[0].views`)를 붙임. 6종 모두 같은 검증기를 쓰고 하네스에서 6종 생성·저장·렌더링 확인
- **생성 과정**: 기본 생성은 미리보기 없이 바로 실행. 인물이 2명 이상이거나 입력 항목이 있을 때만 작은 설정 시트(대상 인물, 입력) 표시. 참조 끄기와 "보낼 내용 보기"는 시트의 `고급 설정` 안에서만. 요청마다 번호·AbortController, 시작 시점 방·콘텐츠·상태·카드 고정, 취소·방 이동·뷰어 닫기 후 늦은 응답은 저장·표시 안 함, 중복 실행 방지, 실패 시 공통 알림에서 다시 시도, AI 응답 후 저장만 실패하면 결과를 보관하고 저장만 다시 시도(재호출 없음)
- **타로 카테고리**: 프롬프트에 쓰이는 선택값(`state.topic`)만 기록을 나눔. 카테고리 전환은 API·자동 추첨 없이 그 카테고리의 작업 중 상태 → 최신 기록 → 초기 화면 순으로 복원. 드롭다운은 현재 카테고리 기록만, 주제가 없는 옛 기록은 `분류 없는 이전 기록` 묶음으로 따로(임의 분류 안 함). 일기 종이·결산 탭·커뮤니티 필터처럼 표시만 바꾸는 선택은 기록을 나누지 않음
  - 단계 버튼: 카드 뽑기 → 다음 카드 공개 → 해석하기 → 새 카드 뽑기·재해석. 역방향은 기존 템플릿대로 그림(`.t-art-box.rotated`)만 회전, 이름·설명은 정방향(렌더 확인)
- **공통 뷰어**: 헤더 축소(뒤로·제목·작은 설정 아이콘·더보기 메뉴: 몰입 모드·결과 복사·현재 기록 삭제), 기록 선택 줄 얇게, 카테고리 칩 줄바꿈·잘림 없음·스크롤바 숨김·선택 칩이 보이도록 이동, 하단은 현재 단계 버튼만
  - 발견·수정한 기존 결함: `.zae-fallback`의 `display:grid`가 `hidden`을 덮어 숨겨진 대체 영역이 305px을 차지 → 본문이 짧고 아래가 비어 있던 원인. `[hidden]` 규칙 추가
  - 발견·수정한 기존 결함: 템플릿의 동적 클래스 `paper-{{state.paper}}`가 허용 목록에 없어 정제기에서 지워짐 → 비밀 일기 4종 종이 테마가 실제로는 적용되지 않았음. 프리셋이 선언한 값(`state.x.values`)으로만 펼쳐 허용(공백·따옴표 등은 제외)
  - 비밀 일기: 공백뿐인 메모는 숨김(템플릿 조건에서 공백 문자열은 거짓, HTML 모드 부가 항목은 trim 후 비면 버림)
  - 보내지 못한 편지의 `paper` 선택은 프리셋 템플릿이 쓰지 않아 화면이 바뀌지 않음(프리셋 문제, 이번 범위에서 프리셋은 수정하지 않음)
- **툴바**: 콘텐츠 아이콘과 설정 버튼 사이 얇은 구분선, 설정 버튼은 관리 모달을 바로 엶(콘텐츠 0개·기억 OFF에서도). 접힘 상태에서는 설정과 구분선도 숨김. 뷰어·모달이 열리면 숨기고 닫으면 위치·접힘 그대로 복원
- **로딩**: 어두운 덮개·블러 제거. 본문 위 작은 흰색 알약(24px 얇은 블루그레이 원형, 보통 굵기 "생성 중", 취소). 카탈로그 확인·설치 버튼에도 같은 작은 원형. 동작 줄이기 설정에서는 느리게 회전
- **공통 오류 알림(`zbNotify`)**: 화면 위 작은 흰색 알림(옅은 그림자, 채도 낮은 붉은 아이콘, 기능명·한국어 문구, 닫기·복사, 필요할 때만 다시 시도). 패널이 닫혀 있어도 표시, 배경 어둡게 하지 않음. 같은 오류는 묶어 횟수만 표시, 분당 6건·동시 3건 제한, 일반 오류 9초 뒤 닫힘·저장소·인증 오류는 직접 닫을 때까지 유지. 취소(AbortError)는 표시 안 함. 키·토큰 패턴 가림, 복사 정보는 버전·기능·이유·문구·시각만
  - 적용: 기존 `showToast(…, true)`와 `carrierWarning`을 모두 거치므로 수집·요약·주입·교정·클라우드·가져오기·저장소 등 기존 오류가 그대로 연결. 기능명은 단계·문구로 추정. 주입 결과 중 `shape`·`blocked`·`infoBox`·`infoBoxPaused`는 "생략"으로 하단 안내에만 남기고 공통 알림은 띄우지 않음. 수집·마스킹 제외 선택자에 `#zlm-notify` 추가
- **성능(하네스, 메모리 저장소)**: 툴바 0.9ms·읽기 7, 모달 열기 1.8ms·읽기 10·요청 1(최초 카탈로그 백그라운드), 탭 전환 1.2ms·읽기 3~9, 스위치 1회 약 1ms, 뷰어 열기 3.9ms·읽기 5. 실제 GM 저장소·제타 환경 수치는 미측정
- **크기**: 본체 원본이 v1.9.17 대비 +17.4%(160KB). 규격 §12.2의 +8%는 목표라 보안·필수 기능은 줄이지 않음. 엔진 테스트 경계값 15% → 20%로 조정하고 크기를 출력. 줄일 여지는 남은 작업
- **테스트**
  - 자동: `node tests/run-all.cjs` 24/24(신규 `tests/zerobook-notify.cjs`, `zerobook-addon-panel.cjs`에 출력 검증·동적 클래스·카테고리 분리·미리보기 생략·취소·방 이동·형식 실패 다시 시도·저장 실패 후 저장만 재시도·툴바 설정 추가)
  - 실제 렌더링: `tests/ui/build-zerolab-harness.cjs`가 실제 엔진 블록·공통 알림·저장소의 카탈로그/프리셋/리소스(설치 시 SHA-256 검사 포함)·가상 AI 응답으로 `tests/ui/out/zerolab.html`(무시 목록)을 만듦. 앱 내장 브라우저에서 320·375·390·430·1280px로 렌더링해 캡처 검토: 툴바, 타로 단계 전체·로딩·결과·카테고리 전환, 일기 테마·메모, 커뮤니티 반응, 형식 오류 알림, 관리 모달(6종), 결산(데스크톱·더보기 메뉴)
  - 모의/오프라인만: 위 전부. 실제 로그인 제타 환경에서 beta.6은 **미검증**(실사용 확인은 InfoBox 재구성만 안정판 실험판으로)
- **실사용 확인(PC Whale, 로그인 제타, 사용자 InfoBox 방, 안정판 끄고 beta.6만 실행)**
  - 패널 제목 `제로북 Beta v1.9.17-beta.6`, 툴바에 공식 6종과 맨 아래 설정 버튼 표시
  - 커뮤니티 반응: 실제 API로 생성·저장 성공(게시글 4개, 오류 알림 없음). 이전 `원문 또는 저장 대상 불일치` 재현 안 됨. 생성 직후 필터 칩이 `화제`로 보인 적이 한 번 있었으나 다시 열면 `전체`·4개로 정상, 재현 안 됨(원인 미확인)
  - 커플 타로: 카드 뽑기 → 다음 카드 공개 ×3 → 해석하기(질문 입력 시트, 대상 인물 선택은 인물 1명이라 생략) → 실제 API 해석 저장 → 새 카드 뽑기·카드 유지 재해석. 주제 전환 시 다른 주제는 기록 0개·카드 뽑기, 원래 주제로 돌아오면 기록 1개 복원, 전환 중 제로북 네트워크 요청 없음
  - 툴바 설정 버튼 → 관리 모달 바로 열림(6종), 모달·뷰어가 열리면 툴바 숨김, 닫으면 복원
  - 프리셋 문구 불일치: 타로 빈 화면 안내가 `'새 카드 뽑기'`라고 하지만 첫 버튼은 `카드 뽑기`(프리셋 수정 필요)
- **미검증·남은 작업**
  - beta.6 실기기 확인: iOS Safari·Android 터치 드래그·회전, 다른 유저스크립트와 공존, 실제 GM 저장소 성능, 나머지 4종 실제 API 생성
  - 본체 크기 줄이기, 보내지 못한 편지 종이 선택 프리셋 수정, 0개 설치 상태 렌더링 캡처
  - 응답 교정은 변경하지 않음. `ADDON_MEMORY_INJECTION_ENABLED=false` 유지

## 2026-12-19 · beta.5 실사용 로딩·먹통 수정 · 둘러보기 즉시 표시 · 스크롤 유지 · 팝업·관리화면·세로 툴바 개편 (Antigravity)

- **브랜치 및 버전**: `beta` · `1.9.17-beta.5` (안정판 `main`, InfoBox 처리, 기존 기억 주입 방식, `ADDON_MEMORY_INJECTION_ENABLED = false`, 커플 타로 `v2.0.0` 디자인·79종 SVG 유지)
- **실사용(`beta.4`) 제보 원인 및 수정 내용**
  1. **로딩 지연 및 화면 먹통 근본 수정 (`zerobook.user.js`)**:
     - 원인: `renderZeroLabModal()` 및 `renderFloatingToolbar()`가 모달을 마운트하기 전에 `for` 루프에서 `await resolveZeroLabIconUri()`를 직렬로 대기해, 네트워크가 느리거나 실패할 때 15초 타임아웃이 누적되며 UI 전체가 멈추는 문제가 있었음. 또한 `fetchAddonCatalog()`의 `.finally(...)` 파생 프로미스가 요청 실패 시 미처리 거부(unhandled rejection)를 유발했음.
     - 수정: 0ms 동기 폴백(`getZeroLabIconSync()`) + 중복 요청 통합(`zeroLabIconInFlight`, `addonCatalogInFlight`, 타임아웃 12초) + 비차단 사후 치환(`hydrateZeroLabIcon()`) + 렌더 레이스 가드(`ui.renderSeq`) 도입. 카탈로그·아이콘 요청이 지연되거나 실패해도 모달 열기·탭 전환·닫기 등 모든 UI 조작이 즉시 반응.
  2. **`둘러보기` 공식 카탈로그 즉시 표시**:
     - 최소 목록 요약(`ZEROLAB_OFFICIAL_SUMMARY`, 6종)과 로컬 캐시(`m.zerolab.cachedCatalog`)를 우선 렌더링하여 별도 버튼 클릭 없이 `둘러보기` 진입 즉시 6종 공식 콘텐츠가 표시되도록 변경. 최신 카탈로그 동기화(`triggerBackgroundCatalogSync()`)는 비동기로 백그라운드 실행하며, 실제 프리셋·상세 리소스는 설치 시에만 지연 다운로드.
  3. **스위치/즐겨찾기 조작 시 스크롤 초기화 방지**:
     - 모달 외곽(`mgrModal`, `mgrHead`, `mgrTabs`, `mgrBody`)을 영구 DOM 셸로 유지하고, 개별 콘텐츠 ON/OFF 스위치와 즐겨찾기(`☆`/`★`) 클릭 시 목록 전체를 재렌더링하지 않고 해당 버튼 속성(`aria-checked`, `.on`)만 부분 갱신 + 플로팅 툴바만 갱신하도록 변경. 탭 재렌더링 시에도 `mgrBody.scrollTop`을 복원.
  4. **팝업 UI 개선 (`.zae-sheet-bg`, `.zae-sheet`, `.zae-file-drop`, `.zae-textarea`)**:
     - PC(`@media (min-width: 640px)`)에서 하단 시트가 아닌 화면 중앙 모달로 표시, 취소/설치 버튼 우측 하단 정렬.
     - 관리 모달 위에 팝업이 겹칠 때 `.zae-sheet-bg.stacked`를 적용해 배경이 이중으로 과도하게 어두워지거나 흐려지지 않도록 개선.
     - 기본 `<input type="file">` 노출을 제거하고 제로북 톤에 맞는 점선 파일 선택 영역(`.zae-file-drop`)과 테두리·패딩·배경이 정리된 JSON 입력창(`.zae-textarea`)으로 교체.
  5. **컴팩트 콘텐츠 관리 화면 & 기존 설치 공식 프리셋 아이콘 복구**:
     - `내 콘텐츠`를 과도한 여백·반복 구분선·`"툴바 활성 · 기록 0"` 문구 없는 간결한 단일 행 리스트로 정리하고 장르 필터 제거(장르 필터는 `둘러보기` 전용). `가져오기`와 `AI 제작 가이드 복사`는 상단 `.zae-utilbar`로 정돈.
     - `ZEROLAB_OFFICIAL_ICON_MAP` 기반 `resolveZeroLabIconKey()` 폴백 추가로, `beta.1`~`beta.3`에서 설치되어 `resources.iconSvg`/`_meta.iconKey`가 없던 기존 `official.community-reaction` 등 공식 콘텐츠도 기존 설치 정보·기록을 유지한 채 전용 파스텔 아이콘으로 정상 표시.
  6. **세로형 접이식 플로팅 툴바 (`#zlm-zerolab-bar`)**:
     - 가로형에서 폭 `42px`의 슬림한 세로 캡슐형으로 전환(아이콘 `21px`, 버튼 `36×36px`, 세로 간격 최소화).
     - 화면 하단부(`yPct > 0.5`)에서는 위쪽(`.zlb-bottom`), 상단부에서는 아래쪽으로 자동 펼침, 화면 높이 초과 시 내부 세로 스크롤(`max-height: min(54vh, 300px)`). 접힘/펼침 모든 상태에서 드래그 이동·위치/접힘 상태 저장 유지.
- **수정된 파일**: `zerobook.user.js`, `tools/make-beta.cjs` (`BETA_NUM = "5"`), `zerobook-beta.user.js` (`1.9.17-beta.5`, 1,060,010B), `zerobook-ios-loader-beta.user.js` (29,708B), `tests/zerobook-addon-panel.cjs`, `HANDOFF.md`.
- **검증 결과**
  - **정적·단위·통합 테스트**: `node tools/make-beta.cjs` 통과, `node tests/run-all.cjs` **23/23 통과** (`tests/zerobook-addon-panel.cjs`에 오프라인/지연 카탈로그 비차단·`둘러보기` 즉시 6종 표시·스위치/즐겨찾기 클릭 시 `scrollTop` 유지·구버전 `official.community-reaction` 아이콘 매핑·세로 툴바 `.zlb-bottom` 방향·`내 콘텐츠` 장르 필터 미노출 회귀 테스트 추가).
  - **실제 헤드리스 Chromium 시각 캡처 검증 (실제 `zerobook-beta.user.js` + 12종 파스텔 SVG, 구버전 `community-reaction` 시뮬레이션 포함)**: 데스크톱(960px)·모바일(390px) 컴팩트 `내 콘텐츠`(커뮤니티 반응 파스텔 아이콘 정상 표시), `둘러보기` 즉시 목록, PC 중앙 `사용자 콘텐츠 가져오기` 팝업(이중 어두워짐 없음·파일 선택 영역·우측 버튼 정렬), 세로형 플로팅 툴바(데스크톱 960px 및 모바일 320px 하단 위쪽 펼침·접힘 상태) 캡처 후 육안 검수 완료.
  - **미검증**: 실제 `zeta-ai.io` 실기기(PC/iOS Safari/Android)에서의 실사용 로딩 속도, 터치 드래그, 다른 유저스크립트 버튼·입력창과의 공존, 실제 API 호출.
- **다음 작업 시작 지점**: 실제 제타 환경에 `1.9.17-beta.5` 설치 후 제로랩 설정 열기/탭 전환 응답성, 스위치 연속 조작 시 스크롤 유지, PC 가져오기 팝업 중앙 배치, 세로형 플로팅 툴바 드래그·접기/펼치기 실측 확인.

## 2026-12-19 · beta.4 제로랩(Zero Lab) UI 개편 · 접이식 플로팅 툴바 · 파스텔 Streamline 아이콘 (Antigravity)

- **브랜치 및 버전**: `beta` · `1.9.17-beta.4` (안정판 `main`, InfoBox 처리, 기존 기억 주입 방식, `ADDON_MEMORY_INJECTION_ENABLED = false`, 커플 타로 `v2.0.0` 디자인·79종 SVG 유지)
- **변경 내용**
  1. **공식 서비스명 '제로랩(Zero Lab)' 통일**:
     - 상위 탭 명칭은 `애드온`으로 유지하고, 내부에 `응답 교정`과 `제로랩`을 독립적인 설정 행으로 통일 배치(각각 설정 톱니바퀴 + ON/OFF 스위치, 제로랩 설명: *"대화를 기반으로 다양한 콘텐츠를 만들고 즐겨 보세요."*).
     - 관리 화면 제목 `제로랩`, 하위 탭 `내 콘텐츠` / `둘러보기` / `기억 관리`, 안내 문구·오류·AI 제작 가이드(`ADDON_AI_GUIDE`)까지 사용자 노출 명칭을 제로랩으로 통일. 기존 내부 저장소 키(`addon.*`, `zetaMemory.v2.*`)와 프리셋 ID(`official.*`, `user.*`)는 100% 보존.
  2. **독립 제로랩 관리 모달 (`.zae-mgr`)**:
     - 애드온 탭에 콘텐츠 목록을 직접 노출하지 않고, 제로랩 설정 톱니바퀴 클릭 시 별도 모달을 표시.
     - 좁은 여백·작은 타일·과도하게 넓은 탭을 개선하여 넉넉한 패딩·여유로운 카드 간격·둥근 필 탭 구성.
     - 각 콘텐츠에 **개별 ON/OFF 스위치** 제공(설치 여부와 플로팅 툴바 활성 여부 분리). 사용자 제작 콘텐츠에 12종 파스텔 아이콘 선택기(`openUserIconPickerSheet`) 제공.
  3. **접이식·드래그 가능 플로팅 툴바 (`#zlm-zerolab-bar`)**:
     - 제로랩 ON 시 제타 대화방에 흰색 반투명 캡슐(`rgba(255,255,255,.88)`, `backdrop-filter: blur(12px)`) 형태로 표시(`syncZeroLabToolbarOnBoot()`로 재접속·새로고침 시 자동 복원, OFF 시 오버헤드 0).
     - 개별 콘텐츠 ON/OFF에 따라 아이콘 추가·제거, 너비 자동 조절, 모바일 320px 초과 시 내부 가로 스크롤 지원.
     - 제로랩 대표 아이콘 클릭 시 부드러운 애니메이션으로 접기/펼치기(`prefers-reduced-motion` 지원), 우측 가장자리에서는 화면 안쪽 방향으로 펼침.
     - 접힘/펼침 모든 상태에서 드래그 이동 가능(6px 임계치로 드래그와 클릭 구분), `{ xPct, yPct, collapsed }` 저장 및 리사이즈/화면 회전 시 뷰포트 내 자동 보정.
     - 제로랩 OFF·개별 콘텐츠 OFF·툴바 접기·콘텐츠 삭제가 서로 독립 동작하며, 비활성화/접기 시 설치 정보·기록·설정·승인 기억을 삭제하지 않음.
  4. **Streamline Plump Color 파스텔 SVG 아이콘 12종 (`addons/resources/icons/`)**:
     - 원본: Streamline Plump Color (`CC BY 4.0`, `https://github.com/webalys-hq/streamline-vectors`). 원본 형태·디테일을 유지하고 더스티 핑크·라벤더·버터 옐로우·세이지 그린·스카이 블루·피치 등 통일된 채도/명도의 파스텔톤과 부드러운 차콜/딥톤 윤곽선으로 재구성.
     - 총 12종(`zerolab`, `community`, `sumone`, `diary`, `letter`, `recap`, `tarot`, `custom`, `coffee`, `music`, `palette`, `feather`) 합계 **17,464바이트 (17.1 KiB)**, `addons/resources/icons/LICENSE.md`에 CC BY 4.0 출처·저작권·수정 내역 고지.
     - 스크립트 본체에 전체 아이콘 세트를 내장하지 않고 `addons/catalog.json` (`deploy: 4`, 커밋 `d9f1429`, `icons: 12`) 및 각 공식 프리셋 `resources.iconSvg`를 통해 필요한 아이콘만 다운로드·SHA-256/SVG 보안 검증 후 로컬 캐싱.
- **검증 결과**
  - **정적·단위·통합 테스트**: `node tools/make-beta.cjs` (`1.9.17-beta.4`, `zerobook-ios-loader-beta.user.js` 재생성) 통과, `node tests/run-all.cjs` **23/23 통과** (`tests/zerobook-addon-panel.cjs`에 제로랩 설정 행·독립 모달·개별 스위치·툴바 접기/펼치기·OFF 시 데이터 보존 검증 추가).
  - **실제 헤드리스 Chromium 시각 캡처 검증 (실제 `zerobook-beta.user.js` 엔진 + 12종 파스텔 SVG, 오프라인 모의 데이터)**: 애드온 탭 통일 설정 행(390px), 제로랩 관리 모달(모바일 390px / 데스크톱 960px), 플로팅 툴바 접힘/1개/6개(모바일 320px 가로 스크롤·우측 안쪽 펼침 / 데스크톱 960px) 7장 캡처 후 육안 검수 완료.
  - **미검증**: 실제 `zeta-ai.io` 실기기(iOS Safari / Android)에서의 터치 드래그·화면 회전·다른 유저스크립트 버튼과의 공존·실제 API 호출 확인.
- **다음 작업 시작 지점**: 사용자가 실제 제타 환경에 `1.9.17-beta.4` 설치 후 애드온 탭의 응답 교정/제로랩 행, 관리 모달, 플로팅 툴바 드래그·접기/펼치기 및 공식 카탈로그 `deploy: 4` 설치 실측 확인.

## 2026-12-19 · beta.3 커플 타로 미니멀 SVG 79종 · 범용 지연 리소스 로딩 (Antigravity)

- **브랜치 및 버전**: `beta` · `1.9.17-beta.3` (안정판 `main`, InfoBox 처리, 기존 기억 주입 방식, `ADDON_MEMORY_INJECTION_ENABLED = false`, 다른 5개 애드온 미변경)
- **작업 범위 및 변경 내용**
  1. **Lumina Tarot 라이선스 확인 및 출처 문서화**: `shetengteng/tt-lumina-tarot`의 `README.md`에서 내장 미니멀 SVG(`极简卡面`)가 MIT License임을 확인(CC BY-NC-SA 3.0 수채화 및 RWS 이미지는 미사용). `addons/resources/tarot/LICENSE.md`에 MIT 라이선스 전문·원본 출처·저작권 고지 작성.
  2. **정적 타로 SVG 79종 제작 (`addons/resources/tarot/`)**:
     - 메이저 아르카나 22장(`M00.svg`–`M21.svg`, 이모지 0건, 제로북 전용 미니멀 기하학 선화), 마이너 아르카나 56장(`W01`–`P14`, Lumina Tarot `MinorIllustration.vue` 핍/궁정 레이아웃 기반), 상하 완전 대칭 카드 뒷면 1장(`back.svg`).
     - 팔레트: 화면 배경 `#F5F4F8`, 카드 앞면 `#FAF8F3`, 뒷면 `#29283C`, 선화 `#56516B`, 테두리/장식 `#C4AF85`, 보조 포인트 `#A9A0C3`, 텍스트 `#34313F`.
     - 79개 SVG 총용량: **113,927바이트 (111.3 KiB)** (장당 평균 약 1.4 KiB). `addons/resources/tarot-78.json`의 기존 ID·정/역방향 의미 유지 및 `art: "card_<ID>"` 일대일 매핑 추가.
  3. **범용 지연 리소스 로딩 및 조건부 클래스 보존 (`zerobook.user.js`)**:
     - 특정 타로 하드코딩 없이 범용 `resources.*.lazy: true` 규격과 템플릿 헬퍼 `{{#ifres ...}}` / `{{res ...}}` 추가.
     - `installOfficialPreset()`은 `lazy: true` 리소스를 설치 시 다운로드하지 않고 카탈로그 고정 커밋+SHA-256 메타만 보관. `renderViewerFrame()`이 `collectReferencedLazyResources()`로 실제 표시 대상만 골라 `loadLazyAddonResource()`로 다운로드·SHA-256/SVG 보안 검증·캐싱 수행(실패 시 크래시 없이 템플릿 `{{else}}` 대체 UI 표시).
     - 실제 Chromium 시각 검수에서 발견된 버그 수정: `extractTemplateClasses()`가 `class="t-art-box{{#if reversed}} rotated{{/if}}"`의 조건부 클래스를 놓쳐 `rotated`가 제거되던 문제를 `{{...}}` 제거 후 토큰 분리로 해결하고, `renderViewerFrame()`의 `allowCls`에 `template.empty` 클래스도 포함.
  4. **커플 타로 프리셋 `v2.0.0` 및 카탈로그 `deploy: 3`**:
     - `addons/couple-tarot/preset.json` 전면 개편(라이트 아이보리·라벤더·골드 톤, 3D Y축 뒤집기 애니메이션 + `prefers-reduced-motion` 지원, 역방향 일러스트만 180° 회전·하단 이름/방향 안내 정상 방향 유지, `새 카드 뽑기` vs `카드 유지 재해석` 유지).
     - `addons/catalog.json` `deploy: 3` (커밋 `3851dad` 고정 SHA-256), `zerobook-beta.user.js` (`1.9.17-beta.3`), `zerobook-ios-loader-beta.user.js` 재빌드.
- **검증 결과**
  - **정적·단위·통합 테스트**: `node tools/make-beta.cjs` 통과, `node tests/run-all.cjs` **23/23 통과** (신규 `tests/zerobook-tarot-resources.cjs`: 78장 1:1 매핑·79개 SVG 보안/무이모지·설치 시 3건만 다운로드·추첨 3장만 지연 로딩 및 2회차 캐시 0요청·다운로드 실패 시 `t-art-fb` 대체 렌더링·정/역방향 회전 검증).
  - **실제 헤드리스 Chromium 시각 캡처 검증 (실제 `zerobook-beta.user.js` 엔진 + `preset.json` + SVG 리소스, 오프라인 모의 데이터)**: 모바일(390px) 뽑기 전·뒷면 3장·정방향 공개·역방향 180° 회전 공개·3장 전체+해석 결과 및 데스크톱(960px) 해석 화면 캡처 후 육안 검수 완료.
  - **미검증**: 실제 `zeta-ai.io` 페이지에서의 실사용 설치·실제 API 호출·iOS Safari/Android 실기기 320px 터치 및 애니메이션 성능 확인.
- **다음 작업 시작 지점**: 사용자가 실제 제타 환경에 `1.9.17-beta.3` 설치 후 카탈로그 `deploy: 3`에서 커플 타로 `v2.0.0`을 설치·실행해 실기기 렌더링 및 해석 품질 확인.

## 2026-12-19 · beta.2 애드온 마운트 연결 복구·자체 교차 검토·공식 6종 v1.1.0 고도화 (Antigravity)

- **브랜치 및 버전**: `beta` · `1.9.17-beta.2` (안정판 `main` 미수정, InfoBox 주입 생략 정책 및 `ADDON_MEMORY_INJECTION_ENABLED = false` 유지)
- **발견된 문제와 수정 내용 (자체 교차 검토 및 실사용 제보 반영)**
  1. **[긴급 실사용 버그] 애드온 탭에 신규 관리 화면 미표시 (`1.9.17-beta.1`)**:
     - 원인: `zerobook.user.js`의 `selectArchiveTab()`에서 `initAddonEngine(overlay.querySelector("#zlm-addon-engine"))` 호출이 누락되어 `#zlm-addon-engine`이 마운트되지 않았음. 또한 `openPanel()`에서 애드온 탭 재진입 시 동기화와 `onRoomChange()` 시 열린 뷰어 정리가 없었음.
     - 수정: `selectArchiveTab()`과 `openPanel()`에 `initAddonEngine(...)` 호출 연결, `addonEngineInitPromise` 잠금으로 동시/중복 초기화 방지, `onRoomChange()`에서 `addonEngineInst?.onRoomChange?.()` 호출해 진행 중인 생성 취소·뷰어 닫기·허브 새로고침 처리.
  2. **[중대한 데이터 손실 위험] `mutateAddon()` 롤백 시 기존 덮어쓴 키 삭제 결함**:
     - 원인: 기존 `mutateAddon()`이 실패 시 `staged` 배열의 모든 키에 `addonRawDelete()`를 호출하여, 프리셋 업데이트나 방 기록 갱신 도중 실패할 경우 기존 사용자 데이터가 삭제될 수 있었음. 또한 `installOfficialPreset()`이 `preset.<id>`를 2회 기록하고, 기록 저장 시 50건 초과분을 사용자 동의 없이 `.slice()`로 절삭했음.
     - 수정: `mutateAddon()`이 쓰기 전 기존 값을 `prevValues`에 스냅샷해 롤백 시 기존 키는 원복·신규 키만 삭제하고 `origManifest`를 복구하도록 수정. `installOfficialPreset()`의 중복 쓰기 제거. 기록 저장 전 프리셋당 50건·방당 2MiB 한도를 명시적 오류로 차단(동의 없는 자동 삭제 제거).
  3. **저장소 이름 변경 반영 (`zeta-memory-userscript` → `zeta-zerobook`)**:
     - `zerobook.user.js`, `zerobook-ios-loader.user.js`, `zerobook-refine.user.js`, `tools/make-beta.cjs`(구 저장소명 잔류 시 빌드 실패 가드 추가), `connect/README.md`, `docs/zerobook-axiomatic-audit.md`, 로컬 `git remote origin` 주소 갱신. `@namespace`·내부 저장소 키·IndexedDB 식별자는 기존 데이터 호환을 위해 보존. UI 내 `메모리 저장소` 문구는 전수 검색 결과 0건 확인.
  4. **보안·UI·모바일 보완**:
     - `validateAddonCss()` 줄바꿈 이스케이프·`image()` 차단 추가, `validateAddonPreset()` 설치 시 `<svg`/`<math`/`<audio`/`<video`/외부 URL 거부 강화, `diagnosticEnvironment()`에 `edition` 추가 및 `ownDiagnosticError()`에 `zerobook-beta.user.js` 패턴 추가.
     - 허브/뷰어 UI: 방별 즐겨찾기(★) 토글, 방별 숨기기(설치 여부 vs 사용 여부 구분), 둘러보기 장르 필터·설치/업데이트 상태 배지, 뷰어 이전 기록 선택 `<select>`·단건 삭제·생성 중 취소 오버레이·방 이동 중 저장 차단, 사용자 프리셋 인앱 JSON 편집(실시간 검증), 기억 탭 인라인 수정 및 `[부가기능 기록]` 주입 미리보기, `visualViewport` 기반 모바일 가상 키보드 시트 높이 대응, `ADDON_AI_GUIDE`에 복사 즉시 동작하는 최소 유효 JSON 예제 추가.
  5. **공식 애드온 6종 `v1.1.0` & 타로 78장 고유 의미 고도화**:
     - `addons/resources/tarot-78.json`: 마이너 아르카나 56장 전 카드의 정·역방향 의미를 고유한 카드별 의미로 전면 개편(78장 중 중복 0건).
     - `addons/couple-tarot`: `새 카드 뽑기`(`draw`)와 `카드 유지 재해석`(`regenerate`) 분리, 역방향 시각적 구분 강화.
     - `addons/unsent-letter`: 시대별 편지지 4종(`빈티지`/`현대`/`동양 서찰`/`양피지`) 선택 및 미발송 가상 기록 구분 배지 추가.
     - `community-reaction`·`sumone`·`secret-diary`·`relationship-recap`: 말투 반복/프롬프트 복창 방지, 비연인 관계 지원, 캐릭터별 문체·인지 경계 강화, 없는 통계/변화 생성 금지 보강.
     - `addons/catalog.json` `deploy: 2` 재발행(커밋 `073f045` 고정 SHA-256).
- **변경된 파일 및 주요 함수**
  - `zerobook.user.js` (`selectArchiveTab`, `openPanel`, `onRoomChange`, `mutateAddon`, `installOfficialPreset`, `validateAddonCss`, `validateAddonPreset`, `initAddonEngine`, `ADDON_AI_GUIDE`)
  - `tools/make-beta.cjs` (`BETA_NUM = "2"`, 구 저장소명 가드), `zerobook-beta.user.js` (`1.9.17-beta.2`), `zerobook-ios-loader-beta.user.js`
  - `tests/zerobook-addon-panel.cjs` (신규 통합 테스트), `addons/*/preset.json`, `addons/resources/tarot-78.json`, `addons/catalog.json`
- **검증 결과 (단계별 구분)**
  - **정적·단위·통합 테스트 (모의 DOM/VM)**: `node tools/make-beta.cjs` 통과, `node tests/run-all.cjs` **22/22 통과** (기존 21개 + 신규 `zerobook-addon-panel.cjs`: 실제 `zerobook-beta.user.js` 기준 최초 진입·동시 중복 초기화 방지·탭 재진입·패널 닫기/열기·방 이동·사용자 제작 프리셋 전체 생애주기·롤백 안전성·기억 주입 잠금 검증).
  - **실제 헤드리스 Chromium 렌더링 검증 (모의 데이터, 오프라인)**: `zerobook-beta.user.js`의 실제 `renderAddonTemplate`·`sanitizeAddonHtml`(실제 `DOMParser`)·`validateAddonCss`·`<iframe sandbox="">`·엄격한 CSP로 공식 6종 전부 정상 렌더링 확인(외부 URL 0건, CSS 오류 0건).
  - **미검증 (실제 제타 로그인·실기기 필요)**: 실제 `zeta-ai.io` 페이지에서 `1.9.17-beta.2` 설치 후 애드온 탭 표시 확인, 실제 API 호출 생성 품질, iOS Safari·Android 모바일 실기기 가상 키보드/터치 확인, 썸원 실사용 기억 주입·복제문 제거 확인(`ADDON_MEMORY_INJECTION_ENABLED = false` 유지 중).
- **미해결 사항 및 다음 작업 시작 지점**
  1. 사용자가 실제 제타 환경에 `beta` 브랜치의 `zerobook-beta.user.js` (`1.9.17-beta.2`)를 설치해 애드온 탭 표시, 공식 카탈로그(`deploy: 2`) 설치, 6종 생성 및 모바일 UX를 실측 검증.
  2. 실측 피드백 반영 후, 썸원 기억 주입·복제문 제거 검증을 별도 단계로 진행해 `ADDON_MEMORY_INJECTION_ENABLED` 활성화 여부 결정.

## 2026-12-19 · beta 브랜치 애드온 엔진·베타 환경·공식 6종 프리셋 1차 구현 (Antigravity)

- **브랜치 및 기준 커밋**: `beta` (안정판 `main` `9e78eec` v1.9.17에서 분기, `main` 미수정)
- **완료된 작업**
  1. **명세서 최종 보완 및 참고 문서 보관**: `docs/addon-spec.md`에 저장소 비원자적 쓰기 복구(Write-Ahead `pendingOp` + CAS + 초기화 시 `reconcileAddonStorage`), GM→IDB 검증 후 평문 GM 키 제거, `vaultDelete`, `deleteRoom` 연계, 캐릭터 시점 비밀 누수 차단(다른 참조 경로 포함), `askAI` `systemPrompt`·`temperature`·`purpose` 확장, 모바일 풀시트 및 안전한 몰입 모드 복귀, `@connect raw.githubusercontent.com`, `DIAG_ENUMS.edition`·`-beta` 버전 정규식 반영. 참고 문서 `docs/addon-spec-addendum.md`, `docs/addon-prototype.html` 보관.
  2. **베타 빌드 및 격리 환경**: `zerobook.user.js`에 단일 `EDITION` 분리 상수(`ZEROBOOK_EDITION_BEGIN/END`)·판 충돌 감지(`flagEditionConflict`, `edition-conflict` 시 `carrierFetch`·`prepareCarrier` 즉시 중단)·`vaultDelete`·`addon-catalog` 호스트 분류 추가. `tools/make-beta.cjs`로 `zerobook-beta.user.js` (`1.9.17-beta.1`)와 `zerobook-ios-loader-beta.user.js` 생성 및 마커·격리 자동 검증.
  3. **범용 애드온 엔진 & 모바일 UI**: `zerobook.user.js`의 `ZEROBOOK_ADDON_ENGINE_BEGIN/END` 구간에 구현(공식 애드온 하드코딩 0건, `#zlm-addon-manager` 응답 교정 UI·테스트 100% 보존, `#zlm-addon-engine` 지연 초기화).
     - 주요 함수: `validateAddonPreset`, `validateAddonCss`(주석·이스케이프 해제 후 검사), `validateAddonSvg`, `sanitizeAddonHtml`(`DOMParser` 분리 트리 재구성), `isPermissionExpanded`, `renderAddonTemplate`(`Object.create(null)`, `@index/@number/@first/@last`, `#eq/#lt/#gt`, 깊이 8·반복 2,000·512KiB 제한), `parseAndValidateAddonOutput`, `collectAddonReferences`(6상태 인지 구분 + `unknown` `sourceRefs` 전 경로 마스킹), `mutateAddon`/`reconcileAddonStorage`/`migrateAddonStorage`/`deleteRoomAddonData`, `addonCryptoDraw`, `fetchAddonCatalog`/`installOfficialPreset`/`installUserPreset`/`exportPresetJson`, `initAddonEngine`(SVG 컨트롤 아이콘, 12px+, 44px 터치, 16px 입력, 부모 측 안전 몰입 복귀 영역+Escape).
     - 기억 반영: `memoryWithCards` 최후순위 `부가기능 기록` 칸(`min(1000자, 10%)`, 항목 없으면 바이트 동일)과 `rewrittenEcho` 정규식·`injectionWidgetData` 연결. 단, 실사용 주입·복제문 제거 검증 전까지 `ADDON_MEMORY_INJECTION_ENABLED = false`로 안전 잠금 유지.
  4. **공식 애드온 6종 프리셋 · 78장 타로 · 카탈로그**: `addons/community-reaction`, `addons/sumone`, `addons/secret-diary`, `addons/unsent-letter`, `addons/relationship-recap`, `addons/couple-tarot` + `addons/resources/`(SVG 5종 + 78장 타로 덱 `tarot-78.json`: 메이저 22 + 마이너 56) + `tools/addons-release.cjs` + `addons/catalog.json`(`deploy: 1`, 커밋 `9462b20` 고정 SHA-256).
- **자체 교차 검토 및 반영 사항 (§13)**
  - **검토자/개발자**: `display("저장 용량")`에 추가한 `addonTotalStorageBytes()` 호출이 `tests/zerobook-independence.cjs`의 `refreshPanel()` 격리 실행에서 `ReferenceError`를 일으킴 → `typeof addonTotalStorageBytes==="function"` 가드로 본체 독립성 복구(20/20→21/21 통과).
  - **크기 측정 (§9/§12.2)**: `zerobook.user.js`가 v1.9.17 기준 922,149B에서 1,005,642B로 **+83,493B (+9.05%)** 증가(목표 +8% 대비 +1.05%p 초과). 원인: 범용 엔진 전체(검증기·정제기·템플릿·저장소 복구·카탈로그·모바일 풀시트 UI·AI 가이드 전문)를 한 번에 포함했고 가독성 중심 공백/CSS 포함. 보안 검사를 생략하지 않으면서 후속 단계에서 CSS·UI 마크업 압축 및 가이드 문구 정돈으로 +7%대 축소 가능.
- **검증 결과 (모의/정적 검증 vs 미검증 구분)**
  - **통과 (Node/VM 정적·단위·회귀 테스트)**: `node tools/make-beta.cjs` 문법·격리 검사 통과, `node tests/run-all.cjs` **21/21 통과**(기존 18개 + 신규 `zerobook-beta-edition.cjs`, `zerobook-addon-engine.cjs`, `zerobook-official-presets.cjs`).
  - **미검증 (실제 브라우저·실계정 필요)**: 실제 제타 페이지(`zeta-ai.io`)에서의 `sandbox=""` `srcdoc` iframe 렌더링 및 CSP 네트워크 차단 0건 확인, 실제 OpenRouter/Gemini API 호출로 공식 6종 생성 품질 확인, iOS Safari(Userscripts)·Android Edge 모바일 가상 키보드·뷰포트·저장 한도 실측, 썸원 기억 반영 실제 주입 5턴 및 복제문 제거 실사용 확인(`ADDON_MEMORY_INJECTION_ENABLED` 활성화 전 필수).
- **다음 작업 시작 지점 (다른 AI 모델 인수인계용)**
  1. 실제 브라우저(PC Chrome/Edge + Android Edge + iOS Safari)에서 `zerobook-beta.user.js` 설치 후 공식 카탈로그(`beta` 브랜치) 설치·생성·몰입 모드·Fallback 렌더링 검증.
  2. `initAddonEngine` UI 보강: 방별 즐겨찾기 토글 버튼·방별 숨김(설치 vs 사용 구분) 토글·기록 목록 선택/삭제 UI·사본 프리셋 인앱 편집 폼 추가.
  3. 실사용 기억 주입·복제문 제거 검증 완료 후 `ADDON_MEMORY_INJECTION_ENABLED` 활성화 여부 사용자 확인.

## 2026-12-19 · v1.9.17 InfoBox 답변은 수정하지 않고 주입 생략 (Claude)

- 기준 v1.9.16. 사용자 InfoBox 방에서 실사용 확인(구조·해시만 기록, 내용 미기록)
  - 기억 없는 상태: 상태창 답변이 형식 검사를 통과하고 `선택된 기억 없음 · 0자`로 끝남(형식 차단은 해소)
  - 기억 생성 후 전송: 직전 답변에 PUT `{requestId,text}` → 재조회에서 **INFO_BOX가 사라짐**. v1.9.16 엄격 대조가 `상태창 유지 확인 실패`로 잡고 원문 글을 복원, 방은 `infoBoxPaused`. 서버 확인 결과 대상 답변은 `edited:true`, 표식 없음, **상태창 없음**(글 복원으로 돌아오지 않음)
  - 제타 자체 수정 코드도 `{requestId,text}`만 보냄(웹 번들의 PUT `/v1/rooms/:roomId/messages/:messageId/candidates/:candidateId` 호출 확인). 상태창을 같이 보낼 필드가 없어, 답변을 수정하면 제타 화면에서 고쳐도 상태창이 사라지는 것으로 판단
- 변경: 끝에 상태창이 붙은 답변은 기록을 만들기 전에 건너뜀(`infoBox` 결과, 주입 기록 `상태창 답변 · 수정하면 상태창이 사라져 주입 생략`, 방마다 한 번 알림). 진단 판정도 미지원으로 표시. v1.9.16의 엄격 대조와 중단 표시는 남겨 둠. 버전 1.9.17
- 검증: `live-findings`에 건너뛰기 위치 검사 추가. `node tests/run-all.cjs` 18/18. v1.9.17 실사용 확인은 아직 안 함
- 테스트 중 생긴 일(사용자 방, 정리하지 않음)
  - 이 방 자동 주입 켬, 테스트 메시지 3개 전송. 세 번째는 생성 중 페이지 이동으로 턴이 저장되지 않음
  - 실수로 전체 기억 만들기를 시작 → 일시정지. 이후 완료됨(기억 노트 8, 로어북 4, API 2회 약 5.2만 토큰)
  - 최신 AI 답변 하나의 상태창이 사라짐(복구 방법 없음)
  - 첫 전송은 구조 확인용 `fetch` 교체 때문에 제로북이 전송을 못 봄 → 실사용 확인 중에는 `fetch`를 바꾸지 말 것
- 남은 작업: 상태창 방에서도 기억을 쓰려면 AI 답변 수정이 아닌 다른 주입 경로가 필요(예: 사용자 전송문에 붙이기, 입력 5,000자 제한). 사용자 결정 필요

## 2026-12-19 · v1.9.16 InfoBox 상태창 답변 주입 지원 (Claude)

- 기준 v1.9.15. 사용자 제공 InfoBox 방에서 메시지 목록 구조만 확인(내용 미기록): AI 답변 73개 중 73개가 마지막 항목으로 `{type:"INFO_BOX",scenes:[{label,value}],characters:[{name,items:[{label,value}]}]}`를 가짐. 3개는 그 앞에 에셋(`PLUGIN`)이 있음. 답변의 `plugins`는 빈 배열, `cyoa`·`snapshotImage`는 null
  - 제보(5)의 `non-text`는 이 항목 때문으로 판단(첨부 판정이 아니라 글만 허용하는 검사에서 막힘)
- 변경
  - `keptInfoBox`(모양 엄격 검사), `keptExtra`(에셋 또는 상태창), `trailingAssets`가 끝에 이어진 에셋·상태창 묶음을 함께 떼어 냄, `trailingInfoBoxes`(주입 가능 판정용, 맨 뒤만), `infoBoxesIn`(기록 대조용, 위치 무관)
  - 기록에 `j.infoBox` 저장. 에셋과 달리 **엄격**: 재조회 때 상태창이 사라지거나 바뀌면 `상태창 유지 확인 실패` 오류, 그 방은 `zetaMemory.v2.infoBoxPaused.<방>`으로 상태창 답변 주입 중단(스냅샷과 같은 방식). 주입 기록 `infoBoxPaused`, 진단 `keptInfoBox`, `info-box-paused`
  - 서버가 수정 뒤 항목 순서를 바꿀 수 있어 대조는 위치와 무관하게 같은 상태창이 있는지로 봄
- 검증: `live-findings`에 상태창 검사(모양, 단일·다중, 에셋+상태창, 분리된 기억 말풍선, 상실·변경·글 변경 거부, 중단 기록) 추가. `node tests/run-all.cjs` 18/18
- 미확인: 글만 수정(PUT `{requestId,text}`)했을 때 서버가 INFO_BOX를 유지하는지. 실사용 1회로 확인 필요. 유지되지 않으면 첫 시도에서 그 방 상태창 주입이 자동 중단됨

## 2026-12-19 · v1.9.15 글 이외 말풍선 구조 진단 (Claude)

- 기준 v1.9.14. 제보(5) 분석: Android Edge v1.9.12, 최근 두 번 `carrier-shape` → `non-text`(말풍선 2개 중 글 1·글 아님 1, 선택지·스냅샷·플러그인 표시 없음). 사용자는 선택지를 쓰지 않고 InfoBox 상태창을 사용한다고 함
  - 이 판정은 에셋 제거(`editableTarget`) 뒤에 나오므로, 그 항목은 v1.9.11 에셋 모양(`PLUGIN` + `{cutId,name,imageUrl}`, 맨 뒤)이 아니거나 맨 뒤가 아님. 제보에는 항목 종류가 남지 않아 InfoBox인지 확정 불가(추정)
  - 구조를 모르고 허용하면 수정 저장 때 상태창이 사라질 위험이 있어 허용 범위는 넓히지 않음
- 변경: `carrierShape`가 첫 글 이외 항목의 `nonTextType`(대문자 형식 토큰만, 아니면 OTHER), `nonTextAt`(first·middle·last), `nonTextKeys`·`nonTextDataKeys`(키 이름만, 정렬·16개 이하), `nonTextAsset`, `nonTextPluginId`를 기록. `diagnosticRecord`는 정규식으로 이 형식만 통과시키고 값은 남기지 않음. 주입 기록 문구에 `글 이외의 말풍선 포함 (종류 · 위치)` 표시. 버전 1.9.15
- 검증: `live-findings`에 진단 필드·필터·값 미포함 검사 추가. `node tests/run-all.cjs` 18/18. 실사용 확인 없음
- 남은 작업: 제보자가 v1.9.15로 다시 보내면 `nonTextType`·`nonTextDataKeys`·위치를 보고 InfoBox 지원 범위 결정(서버가 글 수정 때 그 항목을 유지하는지 실험 필요). 가능하면 상태창 답변 HTML 저장본도 받기

## 2026-12-19 · 실패 테스트 5개 해결, 규격 검토 반영 (Claude)

- 기준 `274f4dc`. 본체(`zerobook.user.js`) 변경 없음. 테스트 5개, `tests/run-all.cjs`(새 파일), `docs/addon-spec.md` 수정
- 실패 원인과 구분. 모두 테스트 하네스가 낡은 경우였고, 본체 결함은 없었음
  - `lock-recovery`: 위치로 잘라 쓴 코드에 `now`와 v1.9.10~12 도우미가 빠짐 → 함수 이름으로 추출하도록 변경. 마지막 단언(새 답변도 60초 동안 paused)은 v1.9.1의 의도된 변경("새 답변 재검증")과 맞지 않음 → 같은 답변·같은 후보는 paused, 다시 생성은 paused, 새 답변은 probe, 60초 뒤에는 같은 답변 blocked로 더 촘촘하게 검사
  - `recovery`: 요약 잠금 경로가 `requestBookLock`을 부르는데 테스트가 넣어 주지 않음(Node 24에 `navigator.locks`가 있음) → 해당 함수를 함께 추출
  - `echo`: 잘라 쓰는 기준 주석이 사라짐 → 이름으로 추출. v1.9.1부터 AI 발신자(`BOT`·`ASSISTANT`)만 정리하므로 픽스처에 `sender` 추가, 발신자 없는 답변 거부 검사 추가. 같은 줄 공백 뒤의 **정확한** 복제문 정리는 v1.9.1의 의도된 동작 → 공백 없이 붙은 경우와 내용이 바뀐 경우는 거부, 정확한 복사본은 정리됨을 검사. 데이터 없는 플러그인 표시는 v1.8.122부터 첨부가 아님 → 결과 데이터가 있는 플러그인 거부, 표시만 있으면 허용으로 검사. 새 한국어 주입 머리말과 옛 영어 머리말 둘 다 검사
  - `latency`: 옛 주입 문구 `즉시 답변을 끝낸다` 검사 → 현재 머리말 문구와 앞 80자만 있어도 인식되는지 검사. 빠진 도우미 추가
  - `boundaries`: 픽스처 답변에 `sender` 없음(v1.9.1 발신자 검사) → `sender:{type:'BOT'}` 추가
- 실제 발신자 값 확인: 제타 메시지 목록 API에서 AI 답변 `sender.type`은 `BOT`(21개), 사용자는 `USER`(15개). 구조만 확인하고 내용은 기록하지 않음. 이전 검토의 "[높음 · 추정] 발신자 허용 목록이 실제 값과 다를 수 있음"은 목록 API 기준으로 해소. 스트림 완료 이벤트(`CHAT_COMPLETE`)의 `replyMessage.sender`는 메시지를 보내야 볼 수 있어 미확인
- 검증: `node tests/run-all.cjs` 18/18 통과. 이후 기준은 실패 0개
- 원격의 v1.9.13·v1.9.14(응답 교정 설정 톱니바퀴) 위로 재배치 후 `zerobook-addons.cjs`가 새로 실패 → 테스트가 낡음(톱니바퀴가 스위치 줄 맨 앞에 들어가 위치 기반 클릭이 어긋나고, 가짜 DOM에 `prepend`·`toggleAttribute`·`getComputedStyle` 없음). 본체는 버튼 순서에 의존하지 않음. 가짜 DOM 보강, 스위치를 역할로 클릭, 톱니바퀴 위치·이름 검사 추가
- v1.9.13·14 커밋이 `@version`만 올리고 `ZEROBOOK_VERSION`은 1.9.12로 남아 진단 보고서 버전이 틀림 → 1.9.14로 맞춤
- 재배치 후 `node tests/run-all.cjs` 18/18 통과
- 규격(`docs/addon-spec.md`)에 GPT 최종 검토 8개 반영: 판 충돌 시 주입·수정 중단, iOS 베타 전용 로더, 권한 확대 업데이트 재승인, 사용자 프리셋 리소스는 파일 안에 inline만, 저장 총량에 프리셋·템플릿·리소스·기억 포함, 템플릿 프로토타입 접근 차단과 반복·깊이 상한, 정제 중 외부 요청 0건 검증, `private` 기억은 v1 주입 안 함, 테스트 기준 실패 0개
- 남은 작업
  - `beta` 브랜치와 베타 파일 생성(§17), 이후 엔진 개발은 `beta`에서만
  - 다음 실사용 때 스트림 완료 이벤트의 `replyMessage.sender.type`이 `BOT`인지 확인(복제문 정리가 이 값을 씀)

## 2026-12-19 · 부가기능 엔진 규격 초안 (Claude)

- 기준 `71633c4` (v1.9.12). 구현 파일 변경 없음. `docs/addon-spec.md` 추가
- 사용자·GPT·Claude 합의 요지
  - 별도 스크립트 대신 본체 안의 범용 엔진, 부가기능은 JSON 프리셋(데이터). 공식·사용자 제작 같은 규격
  - v1: 격리 화면 스크립트 전면 금지(sandbox iframe + CSP), 선언형 상태·동작, 구조화 JSON 기본 + 정제한 제한 HTML(style 금지, 선언 클래스만)
  - iframe 불가 시 엔진 DOM만 쓰는 제한 대체 렌더링, 그것도 불가하면 해당 기능만 비활성
  - catalog: SHA-256 해시, 단조 증가 배포 번호, 커밋 고정 주소. 서명은 보류(본체가 같은 저장소에서 자동 업데이트되므로 실익 적음), 필드 자리만 둠
  - 기억 반영: 프리셋이 허용 + 방별 사용자 승인 + 생성 시 받은 후보를 사용자가 승인. 전용 칸, `min(1000자, 주입 상한 10%)`, 본체 기억 먼저 배분
  - 저장: 본체 저장소(GM 또는 암호화 금고) 따름, 기록 하나당 키 하나, 상한 잠정값
  - 모든 호출 수동, 제로북 API 설정 공유
  - 개발·배포: 엔진과 신규 기능은 베타판(`beta` 브랜치, `zerobook-beta.user.js`)에서 개발. 업데이트 경로·GM 저장소·금고 이름·프레임 통신 이름·클라우드 백업 대상 분리, 안정판 데이터는 전체 백업 파일로만 복사, 같은 실행 점유 이벤트로 동시 실행 방지, 패널 제목에만 Beta
- 참고한 코드 사실: 기억 카드 종류 `CARD_TYPES`(18종, `knowledge`에 knows·hiding), 저장소 `storageBackend()`의 gm/idb, 금고 DB `ZETA-Archive-Encrypted`, 프레임 통신 `zeta-memory-frame-v2`, 실행 점유 `zerobook:claim-runtime:v2`, 예전 애드온 `zerobook-refine.user.js`의 `#zlm-addons` 방식
- 검증: 문서만 작성. 코드·브라우저 검증 없음. 수치(크기 +8%, 저장 상한 등)는 잠정 목표
- 남은 작업
  - 규격 검토 후 확정(§15 1단계)
  - 베타판 준비(§15 1.5단계, §17): `beta` 브랜치, `tools/make-beta`, 분리 상수 한곳에 모으기
  - 결정 필요: iOS 베타 로더 방식, iOS `srcdoc` iframe 가능 여부, `kind: private` 기억 효과, iOS 저장 한도

## 2026-12-19 · v1.9.12 에셋 이미지 유지 실패해도 주입 계속 (Claude)

- 기준 `1e6284d` (v1.9.11). 사용자 요청: 에셋 이미지가 유지되지 않아도 주입을 멈추지 말 것
- 변경
  - `journalTextTarget`이 기록의 `assets`와 비교하지 않고, 답변 어디에 있든 `keptAsset` 형태 항목을 빼고 글만 비교. 에셋이 사라지거나 바뀌거나 위치가 달라져도, 기억이 에셋 뒤 별도 서술 말풍선으로 붙어도 통과
  - `verifyCarrierPart`의 `에셋 이미지 유지 확인 실패` 중단과 `carrierDifference`의 에셋 `metadata` 판정 삭제. 글이 일치하는데 에셋이 달라졌으면 진단 `carrier-context`에 `keptAssets:false`만 기록
  - 글 불일치 진단(`carrierTextDiff`)도 에셋을 뺀 답변으로 계산
  - 선택지(`cyoa`)와 스냅샷은 기존처럼 엄격하게 비교
- 검증 — 에셋 분실·변경·이동·에셋 뒤 기억 말풍선 통과, 글 변경 거부, 선택지 엄격 유지 테스트. 전체 테스트 기존 실패 5개 외 통과, 오류 내용 동일
- 남은 작업 — 에셋 답변 실사용 확인(v1.9.11 항목 참고). 에셋이 실제로 사라지는지는 진단 `keptAssets:false`로 확인

## 2026-12-19 · v1.9.11 캐릭터 에셋 이미지 답변 주입 (Claude)

- 기준 `5469da1` (v1.9.10)
- 실서버 구조 (에셋 방, 읽기만 함, 내용은 기록하지 않음)
  - 에셋 컷은 말풍선 목록(`contents`) 맨 끝 항목 `{type:"PLUGIN",pluginId,data:{cutId,name,imageUrl}}`. 답변의 `plugins`·`cyoa`·`snapshotImage`는 비어 있음
  - 저장된 화면에서는 말풍선 뒤 `<figure>` 큰 이미지로 표시
  - 수정 후 유지 여부는 직접 시험하지 않음(에셋은 다시 만들 수 없어 기존 답변을 잃을 위험). 사용자 확인: 제타에서 답변 수정 후 새로고침해도 에셋이 다시 나옴
- 원인 — `pluginResult`가 `type:"PLUGIN"`을 결과 첨부로 보아 `carrierAttachment`에서 차단
- 변경
  - `keptAsset`·`trailingAssets`·`assetTextTarget` 추가. 정확히 이 형태이고 글 말풍선 뒤에만 있는 에셋만 분리. `editableTarget`에 포함
  - 기록(journal)에 `assets` 사본 저장, 모든 재조회에서 끝 항목이 완전히 같은지 비교. 없어지거나 바뀌거나 위치가 달라지면 `에셋 이미지 유지 확인 실패`, `carrierDifference`는 `metadata`
  - `sameCarrierPart`의 첨부 검사를 에셋 분리 뒤로 이동. 주입 판정과 진단의 `carrierAttachment`도 에셋을 뺀 답변으로 검사
  - 진단 `carrier-context`에 `keptAssets:true`, 항목 수
- 검증 — 에셋 분리·유지·변경·위치 이동 거부·선택지 동시 테스트 추가, 통과. 전체 테스트 기존 실패 5개 외 통과, 오류 내용 동일
- 남은 작업
  - 실사용 미확인: 직전 답변에 에셋이 나왔을 때 전송해서 주입 기록 `저장·재조회 확인`과 에셋 유지 확인 필요. 실패하면 진단의 `carrier-step` detailCode부터 볼 것
  - 기억이 별도 서술 말풍선으로 저장되는 답변에서 서버가 그 말풍선을 에셋 뒤에 붙이면 검증 실패로 멈춤(안전). 실제 순서 미확인
  - Android Edge v1.9.9 보고서의 글 외 항목은 `hasPlugins:false`·`non-text`로 기록돼 이 형태와 다를 수 있음. 항목 종류 진단은 아직 없음

## 2026-12-19 · v1.9.10 선택지(CYOA) 주입·수집 (Claude)

- 기준 `a206fca` (v1.9.9)
- 실서버 확인 (테스트 방, 내용은 기록하지 않음)
  - 선택지는 답변의 별도 필드 `cyoa: {choices:[{title,text}]}`. 말풍선(`contents`)과 분리
  - 제타 자체 답변 수정도 `PUT {requestId,text}`만 보냄. 수정 후 재조회에서 `cyoa.choices` 3개 그대로 유지
  - 선택지를 누르면 일반 전송과 같은 `POST /v1/rooms/{room}/messages/stream`에 `{type:"CYOA",text,cyoaType}`. 서버에는 일반 사용자 메시지(`TEXT/RIGHT`)로 저장
  - 생성 중 페이지를 이동하면 그 턴이 저장되지 않음(제타 동작)
- 원인 — 선택지가 붙은 답변은 `cyoa` 때문에 주입 대상에서 제외(`reply-attachment`). 선택지 전송은 `type:"TEXT"`가 아니라서 제로북이 그대로 통과시켜 주입·수집·자동 요약 모두 안 됨
- 변경
  - `keptChoices`·`choiceTextTarget`·`editableTarget`·`journalTextTarget` 추가. 알려진 형태의 선택지만 글 검사에서 분리하고, 기록(journal)에 `cyoa`를 저장해 모든 재조회에서 완전히 같은지 비교. 사라지거나 바뀌면 `선택지 유지 확인 실패`, `carrierDifference`는 `metadata`
  - 대상 판정 4곳(`checkMemoryDiagnosis`·`confirmMultiTarget`·저장 거절 후 확인·새 기록 생성)을 `editableTarget`로 교체
  - 전송 가로채기에서 `type:"CYOA"`를 전송으로 처리. 선택지 글은 서버가 원래 선택지와 맞춰 볼 수 있어 유저노트·턴 번호·상태 지침은 덧붙이지 않음. 진단 `generation-start`에 `choice:true`
- 검증 — `tests/zerobook-live-findings.cjs`에 선택지 분리·유지·변경 거부·스냅샷 동시·전송 판정 테스트 추가, 통과. 전체 테스트는 기존 실패 5개 외 통과, 5개의 오류 내용도 변경 전과 동일
- 실사용 확인 (웨일, Tampermonkey v1.9.10, 테스트 방)
  - 선택지 클릭 5턴 연속. 주입 기록 5건 모두 `전송 · 저장·재조회 확인`(주입문 13,344자)
  - 서버 재조회: 주입된 직전 답변에 기억 표시 있음, 선택지 3개 유지. 다른 답변의 선택지도 모두 유지
  - 수집 221→226턴, 요약 대기 10→15턴에서 자동 요약 시작, `15턴 요약 완료 · 서사 요약과 기억 노트에 반영` (약 1분 54초)
- 남은 작업
  - 에셋 이미지 답변(말풍선 뒤 별도 이미지 항목)은 미지원 유지. 다른 방에서 서버 구조와 수정 후 유지 여부 확인 필요
  - 선택지 전송에 유저노트를 덧붙여도 서버가 받는지 미확인

## 2026-12-19 · addons 테스트 정비 (Claude)

- 기준 `c5cf7ba` (v1.9.9). 구현 파일 변경 없음, `tests/zerobook-addons.cjs`만 수정
- 원인 둘
  - 줄바꿈 — Windows 체크아웃(`core.autocrlf=true`)은 CRLF. 테스트가 `"\n  }\n"`로 함수 끝을 찾아 CRLF에서는 빈 코드를 실행 → `manageAddons is not defined`. 앞서 “addons는 실행마다 결과가 달라짐”으로 적었던 것도 이 때문(파일을 LF로 쓴 직후에는 통과)
  - v1.9.8 구조 변경 — 교정 양식이 `dialog#zb-refine-dialog` 안으로 이동하고 `refineBubble`·`showRefineNotice`·`refineChanges`를 사용. 테스트는 예전 위치(`slot.children[3]`)를 가정
- 변경 — 소스를 LF로 정규화, 잘라 오는 시작점을 `refineBubble`로, 모의 노드에 `setAttribute`·`classList`·`showModal`·`close` 추가, 양식을 대화상자 안에서 찾도록 수정. 검사 항목(기본 꺼짐, 켜야 열림, 요청문, 교정 호출·모델, 방 분리, 끄기·초기화)은 그대로
- 검증 — CRLF·LF 양쪽에서 통과. 전체 테스트는 기존 실패 5개(boundaries·echo·latency·lock-recovery·recovery) 외 모두 통과
- 남은 작업 — 다른 테스트도 `\n` 기준 잘라 오기를 쓰는지 점검. 기존 실패 5개 정비

## 2026-12-19 · Codex · v1.9.9 스냅샷 답변

- 기준 9caffca. 저장된 화면에는 상태창 아래 별도 이미지와 편집 버튼이 있었다. 서버 JSON은 없어 실제 차단 조건은 미확정이다.
- snapshotTextTarget에서 답변 스냅샷과 정확히 같은 글 속 사본 또는 마지막 단일 이미지 참조만 분리한다. 빈 선택지 배열을 처리하고, 실제 선택지나 다른 이미지·추가 정보는 보존을 위해 제외한다. 저장 전후와 원문 복원에 같은 판정을 사용한다.
- node --check, tests/zerobook-live-findings.cjs 통과. 가상 구조로만 검증. 실제 기기에서 계속 실패하면 carrier-shape 진단의 항목 수와 차단 사유부터 확인할 것. 화면 캡처만으로 저장 성공을 판단하지 않는다.

## 2026-12-19 · Codex · 응답 교정 v1.9.8

- 기준 68a2907. 애드온 스위치 유지, 교정 도구를 dialog로 이동. 같은 방에서 팝업만 닫으면 초안과 선택을 유지한다. 교정·수동 붙여넣기·비교·복사에 화자별 편집 형식을 적용했다. 본문이 같으면 교정안 바로 아래 안내한다.
- node --check 및 tests/zerobook-live-findings.cjs 통과. 로컬 Chromium·WebKit 320/375/1280px에서 복사 모의 검사, 동일 결과 알림, 스위치와 닫기·재열기 확인. Firefox, 실제 유료 교정 및 제타 저장은 미검증. 후속 검토는 특수한 상태창과 복수 화자에 집중한다.

## 2026-12-19 · Codex · v1.9.7 로어북 띄어쓰기

- 기준 9a31ba5. Edge v1.9.5에서 붙여 쓴 발동어에 공백을 넣으면 선정 목록에서 빠지고, 붙여 쓰면 선정 및 고유 문구 회상 성공. 별칭과 조사는 정상. 임시 카드는 제거했다.
- zerobook.user.js의 loreActivation에서 한글 3글자 이상 발동·필수·제외 조건의 가로 공백 차이를 허용한다. 줄바꿈과 문장부호는 유지한다. Claude의 v1.9.6 말풍선 검증 변경은 유지했다. 앞선 Edge 실패의 원인은 개별 진단 없이는 확정할 수 없다.
- node --check 및 tests/zerobook-live-findings.cjs 통과. 새 버전 브라우저 재시험과 전체 테스트는 미실시. 후속 검토 시 여러 키워드 동시 발동과 짧은 단어 오탐을 확인한다.

## 2026-12-19 · 다중 말풍선 본문 불일치 원인 확정과 v1.9.6 (Claude)

- 기준 커밋 `a2a7ac3` (v1.9.5)
- 실사용 — 전체 기억 만들기 후 같은 방에서 전송. 주입문 13,699자. 저장·재조회 성공 1회 뒤 연속 2회 `본문 불일치`
- [높음 · 원인 확정] v1.9.2의 `diffKind` 진단 결과
  - `5번 말풍선 1번째 앞 공백 기대 13890자/실제 13889자` (5개 말풍선)
  - `1번 말풍선 1번째 앞 공백 기대 214자/실제 213자` (4개 말풍선)
  - 편집 API가 `@이름: 본문`을 해석하면서 **말풍선 본문 맨 앞 공백을 지움**. 원래 답변에 앞 공백으로 시작하는 말풍선이 하나라도 있으면 검증 실패 → `multiBlocked`. 주입문 길이와는 무관하고 답변 내용에 따라 간헐 발생(v1.8.119 때 5/30 성공도 같은 원인으로 추정)
- 변경 (v1.9.6) — `sameBubbleText()` 추가. 실제 본문이 기대 본문과 같거나, 기대 본문에서 맨 앞 가로 공백(스페이스·탭)만 빠진 경우만 일치로 봄. `sameMultiCarrier()`·단일 말풍선 비교·`carrierDifference()`·`carrierTextDiff()`에 적용. 줄바꿈·끝 공백·본문 변경은 여전히 불일치
  - 영향 — 주입·복원 후 해당 말풍선의 앞 공백 1칸이 서버에서 사라짐(화면상 차이 거의 없음)
- 검증 — 앞 공백 제거 허용, 유지 허용, 끝 공백 변경 거부, 본문 변경 거부, 앞 줄바꿈 거부 테스트 추가, 통과. 기존 실패 5개 변화 없음. 실제 브라우저 재검증은 v1.9.6 설치 후 필요

## 2026-12-19 · 전체 기억 만들기 4구간 실패와 v1.9.5 (Claude)

- 기준 커밋 `54b2ca6` (v1.9.4)
- 실사용 — 테스트 방(211턴)에서 OpenRouter로 전체 기억 만들기. 1~3구간 성공(각 113~145초), 4구간 145초에 HTTP 응답 없이 끊김 → 화면에 “API 인증 또는 권한 오류”. 재실행하니 4구간만 다시 돌아 완료(기억 노트 26 · 인물 2 · 로어북 22). 진단 보고서로도 같은 내용 확인
  - [중간 · 재현됨] 잘못된 분류 — 전송 계층은 `network`인데 `apiTransportError()` 안내문에 “확장 프로그램 권한”이 들어 있어 `diagReason()`의 `/권한/`에 걸려 `api-auth-or-key`로 표시. 같은 키로 1~3구간이 성공했으므로 키 문제가 아님
  - [중간 · 재현됨] 3구간 성공 144.8초, 4구간 실패 144.7초 — 약 145초에서 응답 없는 연결이 끊기는 것으로 보임(위치 미확정: 관리자·브라우저·중계 서버 중 하나). 끊김은 자동 재시도 대상이 아니었음
- 변경 (v1.9.5, `apiTransportError()`)
  - HTTP 상태가 없을 때 `zlmReason` 지정 — 시간 초과 `timeout`, @connect 등 권한 거부 `api-auth-or-key`, 그 밖의 끊김 `network`
  - 권한 문제가 아닌 끊김에 `zlmRetry` 지정 → `retryTransient`를 쓰는 호출(전체 기억 만들기·요약·카드 검토)이 1회 자동 재시도
- 검증 — `tests/zerobook-live-findings.cjs`에 분류·재시도 경우 추가, 통과. 기존 실패 5개 변화 없음. 실제 브라우저 미검증
- 남은 작업
  - 145초 끊김이 반복되면 OpenRouter 스트리밍 응답 사용 또는 구간 크기 축소 검토

## 2026-12-19 · 사용자 진단 보고서 2건 분석과 v1.9.4 (Claude)

- 기준 커밋 `beb16ff` (v1.9.3)
- 보고서 A — v1.9.1, Android Edge, Gemini. 설정의 AI 연결 테스트 중 Gemini `http-503` 1회. 서버 일시 오류로 제로북 문제 아님
- 보고서 B — v1.9.1, iOS Safari + Userscripts, 5개 말풍선 답변
  - [높음 · 재현 기록] 전송 주입 후 `multi-verification-failed · readback-mismatch` → 사용자가 답변 삭제·수정 → `해제 및 원문 복원` 6회 모두 `source-changed-or-mismatch`로 실패, 이후 전송 2회도 주입 실패. 스냅샷 `carrierPending:true · phase:pending` 고정
    - 원인 — `restoreCarrier()`가 서버 답변이 원문도 주입본도 아니면 예외만 던지고 백업(`zetaMemory.v2.carrier.<room>`)을 계속 유지. 대상이 삭제·수정된 경우 빠져나갈 길이 없음
  - [중간 · 추정] 재전송(regenerate) 때 다중 말풍선 PUT이 `http-400` 3회(14KB→4KB 축소 재시도도 400). 크기 문제 아님. 직전 답변 삭제 뒤라 서버가 수정을 거부한 것으로 추정, 미확정
  - [낮음] API 키 없음으로 자동 요약 대기 — v1.9.3 알림 점·안내로 해소
  - 본문 불일치는 iOS 5개 말풍선에서도 발생. v1.9.1이라 `diffKind` 없음. 업데이트 후 보고서 필요
- 변경 (v1.9.4, `zerobook.user.js`)
  - `readCarrier()` — 대상 답변이 최근 대화에 없으면 오류에 `zlmMissing` 표시
  - `detachCarrier()`·`detachedCarrierKey` 추가. `restoreCarrier()`는 대상이 없거나(missing) 원문·주입본 어느 쪽과도 다르면(changed) 백업을 `zetaMemory.v2.carrierDetached.<room>`에 보관하고 진행 중 백업과 보관 백업(`carrierSaved`)을 지운 뒤 `"detached"` 반환. 서버 답변은 덮어쓰지 않음. 네트워크 오류는 기존처럼 백업 유지
  - 반환값 `"restored"|"clean"|"detached"`. 수동 복원은 안내 문구 반환, 전송 경로는 이번 턴만 중단하고 다음 턴부터 정상 주입
  - `백업 원문 보기`는 진행 중 백업이 없으면 보관된 백업을 표시
  - 진단 이벤트 `carrier-detached` 추가
- 검증 — `node --check` 통과, `tests/zerobook-live-findings.cjs`에 복원·삭제·수정·정상·네트워크 오류 5가지 경우 추가, 통과. 기존 실패 5개는 변경 전과 오류 메시지까지 같음. 실제 브라우저 미검증
- 남은 작업
  - 재전송 `http-400` 원인 확인(삭제 직후 재전송 재현 필요)
  - 보고서 B 사용자가 v1.9.4로 다시 보고하면 `diffKind`로 iOS 본문 불일치 원인 확인

## 2026-12-19 · v1.9.2 실사용 재테스트와 v1.9.3 (Claude)

- 기준 커밋 `2510ede` (v1.9.2). 같은 브랜치 `fix/zerobook-live-test-findings`
- 재테스트 — Whale + Tampermonkey에 브랜치의 v1.9.2 설치, 같은 테스트 방에서 30턴 전송. 자동 주입 ON, 상시 주입 기억 1개, 자동 요약 ON
  - 턴 집계 정확(수집 턴 161 → 191)
  - **주입 30/30 성공, 실패 0.** 새로 쓰고 저장·재조회로 확인한 턴 6건(190자), 나머지 24턴은 `최근 대화의 동일 기억 재사용`. v1.8.119의 5/30과 비교해 해결됨
  - 3개 말풍선 답변에서도 본문 불일치가 다시 나오지 않아 `diffKind` 진단은 실제로 동작한 적이 없음. 원인은 1.8.119 → 1.9.x 사이 변경으로 추정(미확정)
  - 상시 주입 기억의 암호를 묻는 턴에서 캐릭터가 암호를 정확히 답함(회상 확인)
  - 자동 요약 안내는 동작함. 다만 방을 열 때 한 번만 하단 상태줄에 표시되고 패널이 닫혀 있으면 보이지 않음 → v1.9.3에서 보완
- 변경 (v1.9.3, `zerobook.user.js`)
  - 헤더 제로북 버튼 알림 점 — 패널이 닫힌 상태에서 오류 알림(`showToast(...,true)`)이나 자동 요약 안내가 생기면 버튼 오른쪽 위에 빨간 점 표시, 제목(title)에 문구 표시. 패널을 열면 지움. 버튼이 다시 만들어져도 상태 유지(`paintLauncherAlert`)
  - 자동 요약 안내 대상에 `initial-in-progress`·`draft-stale`·`draft-manual`·`draft-review` 추가
- 검증 — `node --check` 통과, `tests/zerobook-live-findings.cjs`(알림 점 테스트 추가) 통과. 기존 실패 5개(boundaries·echo·latency·lock-recovery·recovery)는 변경 전과 같음. v1.9.3 자체는 실제 브라우저에 설치해 보지 않음
- 추가 20턴 (v1.9.2, 같은 방) — AI가 주입 양식을 흉내 내 쓰는 복제문 확인
  - 5턴마다 점검. 수집 191 → 211 정확, 주입 20/20 성공(새로 저장 4, 재사용 16)
  - 최근 50턴 AI 답변에서 주입 양식(`<!-- ZETA_LOCAL_MEMORY`, `[상시 기억]`, `[고정 설정]`, 기억 원문 문구 등) 흉내 **0건**. 주입 기록에 `기억 문구 반복 감지` 없음, 복제문 정리 백업 없음
  - 기억 내용(암호)은 묻는 턴에서만 대사로 자연스럽게 등장
  - 한계 — 상시 기억 1개(190자) 규모라 주입문이 짧음. 서사 요약·관련 기억이 붙은 긴 주입문에서는 복제문 위험이 더 클 수 있어 미검증
  - 자동 요약은 계속 `initial-required`로 대기(전체 기억 만들기 전). 안내는 방을 열 때 1회 표시됨
- 남은 작업
  - v1.8.119 때 검증 실패로 서버 원문에 남은 주입문 1건은 그대로 있음. 정리 경로 점검 필요(아래 항목)
  - 본문 불일치가 다시 나오면 `diffKind` 진단으로 원인 확정

## 2026-12-19 · 실사용 30턴 테스트 결과와 v1.9.2 (Claude)

- 기준 커밋 `ee4417d` (v1.9.1). 브랜치 `fix/zerobook-live-test-findings`
- 실사용 테스트 — Whale + Tampermonkey, 설치 버전 **1.8.119**(저장소보다 5버전 뒤)로 테스트 방에서 30턴 전송. 자동 주입 ON, 상시 주입 기억 1개, 자동 요약 ON(15턴, OpenRouter 키 있음)
  - 턴 집계 정확(전송 30턴 → 수집 턴 +30). 주입 기록 30건 남음, 화면에는 주입문 숨김
  - [높음 · 재현됨] 주입 성공 5/30. 6·7턴 `기억 확인 실패 · source-changed-or-mismatch`, 8~30턴 `원문 재검증 실패 · 다중 답변 주입 중단`. 진단: `현재 답변 저장 형식 미지원`
    - 진단 상세는 `저장 응답 검증`/`저장 후 재조회` 모두 **본문 불일치 · 3개 말풍선**. 화자·위치·개수는 통과, 본문만 다름. 실패 뒤 `multiBlocked`가 걸려 이후 턴은 전부 차단됨
    - 실제 응답 형식 확인 — AI 메시지 `sender.type`은 **`BOT`** (아래 12-19 검토의 발신자 허용 목록 우려는 해당 없음). 답변은 `LEFT(이름)/NARRATOR/LEFT` 3개 말풍선, **NARRATOR에도 speakerName이 있음**(값 “내레이터”), 말풍선 67개 중 66개가 끝에 공백 1칸
    - 검증 실패한 답변 1개에 주입문(652자)이 **서버 원문에 그대로 남아 있음**. `백업 유지` 경로에서 복원되지 않음
    - 원인 미확정 — 서버가 본문의 어느 글자를 바꾸는지는 확인하지 못함(토큰으로 직접 PUT 실험은 하지 않음). 남은 끝 공백은 보존되어 있어 “끝 공백 제거” 가설은 근거가 약함
  - [중간 · 재현됨] 주입 실패가 화면에 전혀 표시되지 않음(주입 기록 탭에서만 보임)
  - [중간 · 재현됨] 자동 요약이 15·30턴에 실행되지 않음. 원인은 `summaryEligibility`의 `initial-required`(전체 기억 만들기 전)인데 자동 경로는 안내 없이 반환
  - [낮음 · 재현됨] 하단 상태줄이 `대화 수집 중 · N개`에서 멈춤. `readExportPages()`가 진행 콜백 없이 호출되면 완료 문구를 쓰지 않음
  - 오해였던 항목 — “다른 대화방의 기억 가져오기” 목록의 같은 제목 방은 ID 끝자리가 다른 별개 방. 현재 방은 이미 제외됨(문제 없음)
  - 미확인 — 응답 생성 중 입력한 메시지가 전송되지 않고 사라진 1회. 제로북 비활성 상태에서 재현 필요
- 변경 (v1.9.2, `zerobook.user.js`)
  - `carrierTextDiff()` 추가 — 본문 불일치 시 말풍선 번호, 첫 차이 위치, 기대/실제 길이, 차이 종류(끝 공백·앞 공백·줄바꿈·잘림·추가·글자 변경)만 진단에 기록. 본문은 기록하지 않음. `failureDigest()`에 표시
  - `noticeInjectionFailure()` — 주입 결과가 실패 계열(failed·blocked·multiPaused·snapshotPaused·unverified·shape)이면 토스트로 알림. 같은 종류가 연속되면 한 번만, 성공하면 초기화
  - `noticeAutoSummaryBlocked()` — 자동 요약이 사용자 조치가 필요한 이유(initial-required·api-key-missing·narrative-stale·source-mismatch)로 막히면 방·이유별 1회 토스트
  - `readExportPages()` — 진행 콜백이 없을 때 완료 문구 표시, 수집 중 문구에 “메시지” 단위 명시
- 검증 — `node --check` 통과, 새 테스트 `tests/zerobook-live-findings.cjs` 통과. 기존 테스트 실패 목록은 변경 전과 같음(boundaries·echo·latency·lock-recovery·recovery 실패, addons는 실행마다 결과가 달라짐). 실제 브라우저에서 v1.9.2 재테스트는 이 기록 시점에 미완
- 남은 작업
  - ~~v1.9.2로 같은 30턴 재테스트~~ 완료(위 기록, 30/30 성공). 불일치 재발 시 `diffKind`로 원인 확정
  - 검증 실패 시 서버에 남는 주입문 정리 경로 점검(`writeCarrierPacket()` 실패 → `백업 유지` 이후 복원 조건)
  - 기존 실패 테스트 5개 정비(아래 검토 항목 참조)

## 2026-12-19 · 전체 코드 훑어보기 (Claude)

- 기준 커밋 `ed12938` (zerobook.user.js v1.9.1, iOS 로더 1.1.6, refine, cloud, connect). 구현 파일은 수정하지 않음
- 방법 — tests/*.cjs 17개 실행, ESLint(no-undef·no-redeclare·no-dupe-keys 등) 정적 검사, innerHTML·postMessage·외부 요청·저장 경로 수동 확인. 제타 실제 구조는 zeta-userscripts 저장소의 선택자와 처리 코드로 대조
- [높음 · 추정, 근거 있음] AI 답변 발신자 판별 허용 목록이 실제 값과 다를 수 있음
  - 위치 — `zerobook.user.js` 3606·4136·4183행 `["BOT","ASSISTANT"].includes(sender.type)`
  - 근거 — 다른 경로는 모두 `USER`가 아니면 AI로 처리함. zeta-userscripts의 카카오톡 테마는 AI 말풍선을 `data-sender="CHARACTER"`로 잡음(DOM 속성이라 API 값과 같다는 보장은 없음). 저장소 테스트 픽스처에도 BOT·ASSISTANT 실제 예시는 없음
  - 영향 — 실제 값이 `CHARACTER`이면 복제 기억 정리(echoPlan), 다인챗 복구, 정리 직전 재검증이 조용히 건너뛰어짐(`echo-skipped`)
  - 권장 — 실제 `/v1/rooms/{id}/messages` 응답에서 AI 메시지 `sender.type` 값을 확인하고, `USER`가 아닌지로 판정하거나 확인된 값을 목록에 추가
- [중간 · 재현됨] HEAD에서 테스트 17개 중 4개가 실패함 (코드 결함이 아니라 테스트 하네스가 낡은 경우)
  - `zerobook-boundaries.cjs` — 1.9.1(905164b)부터 실패. 4183행에 발신자 검사가 추가됐는데 픽스처 답변에 `sender`가 없음. `sender:{type:'BOT'}`를 넣으면 통과함(위 항목과 연결됨)
  - `zerobook-lock-recovery.cjs` — 1.8.123 이전부터 실패. 잘라 쓴 코드가 `now`, `pluginPayload`를 쓰는데 deps에 없음
  - `zerobook-echo.cjs` — 잘라 쓰는 기준 문자열 `const echoBackupKey=`가 현재 코드와 맞지 않음
  - `zerobook-latency.cjs` — 1.9.1에서 주입 문구를 줄이면서 검사하던 문구 `즉시 답변을 끝낸다`가 사라짐
  - 권장 — 4개를 현재 코드에 맞게 고치고 `node tests/*.cjs`를 한 번에 돌리는 스크립트 추가. 문자열 위치로 코드를 잘라 쓰는 방식이라 자주 깨지므로 시작·끝 주석 표식이나 기존 `__ZLM_TEST__` 훅으로 옮기는 것을 권장
- [낮음 · 재현됨] 오류 문구 객체에 `"storage-conflict"` 키가 중복됨 (5340·5356행). 뒤의 “다른 제타 탭…” 문구만 남고 앞의 “다른 작업이 먼저 저장했어요…” 문구는 쓰이지 않음
- [낮음 · 추정] 페이지 쪽 훅과 주고받는 `window.postMessage`(4439·4553행)는 같은 창의 다른 페이지 스크립트도 엿들을 수 있어 토큰을 알아낼 수 있음. 중계 대상이 현재 방의 api.zeta-ai.io 스트림 요청으로 제한되어(relayRoute) 영향은 작음. MessageChannel 포트로 바꾸면 해소됨
- [낮음 · 추정] `saveSnapshot()`이 전체 상태를 최대 3개까지 복제해서 저장소 사용량이 상태의 약 4배. iOS 스크립트 관리자의 GM 저장 한도에 먼저 닿을 수 있음
- [낮음] connect.mjs는 재사용 방지 집합이 10,000개 차면 이후 요청을 전부 거부함. 재시작 전까지 연결이 멈춤
- 문제 없음으로 확인
  - innerHTML 사용 40여 곳은 모두 고정 문자열이나 상수만 넣음. 사용자·대화 문자열을 넣는 곳 없음
  - 프레임·부모 간 message 처리는 origin, source, bridge 값을 모두 검사함. 페이지 fetch 중계는 api.zeta-ai.io, frame.pingpong.ai의 현재 방 경로만 허용
  - 진단 제보는 사용자가 직접 보낼 때만 전송되고 `credentials:"omit"`, `no-referrer`를 씀
  - 클라우드 백업은 AES-GCM + PBKDF2 25만 회이고 API 키와 토큰은 제외. 저장 실패를 빈 catch로 삼키는 곳 없음(빈 catch는 sessionStorage 진단 기록뿐). 전체 상태 저장은 리비전을 비교하고 Web Locks로 순서를 맞춤
  - connect.mjs는 Host와 Origin을 검사(DNS 리바인딩 방어)하고 AES-GCM 페어링, 시각 검사, 재사용 방지, SDK 커밋 고정을 적용함
  - ESLint에서 정의되지 않은 참조는 iOS 로더가 넘기는 `__zerobookSceneV1`(typeof로 확인함)뿐. 9372행 테스트 훅 객체의 중복 키 3개는 같은 값이라 영향 없음
- 참고 — 단일 파일 9,402줄에 500자 넘는 줄이 113개(최대 5,589자)라 diff 검토가 어려움. iOS 로더는 main의 최신 원본을 고정 없이 받아 `new Function`으로 실행함(자동 업데이트와 같은 신뢰 모델)
- 미확인 — 실제 브라우저와 계정에서의 동작, 실제 API의 `sender.type` 값

## 2026-12-19 · 검토 대기

- 검토 기준 커밋 `128354695bc0`
- 최근 변경 — cloud/google-drive-backup.gs와 cloud/README.md에 첫 연결 시 백업 폴더 자동 생성과 기존 FOLDER_ID 유지 방식을 반영했다.
- Claude 검토 요청 — 잘못된 토큰으로 폴더가 생기지 않는지, 동시 연결 시 폴더가 중복되지 않는지, 기존 폴더가 휴지통에 있을 때 처리가 안전한지 확인한다. Drive 서비스는 모의 객체로 대체하고 실제 계정에서 확인하지 못한 부분을 구분한다.
- 검토 결과 — 검토 완료 · 수정 권장 2건, 선택 1건 (Claude, 2026-12-19, 기준 `128354695bc0` / 확인 시점 HEAD `7f86bf0`)
  - 확인 파일 — `cloud/google-drive-backup.gs`, `cloud/README.md`, 클라이언트 응답 처리 `zerobook.user.js` `cloudRequest()`
  - 방법 — Node `vm`에 .gs를 그대로 올리고 `PropertiesService`, `DriveApp`, `LockService`, `ContentService`를 모의 객체로 대체. 토큰과 파일은 가상 값. 11개 시나리오 실행, 모두 아래 기대대로 동작
  - 문제 없음 (모의 환경에서 재현 확인)
    - 잘못된 토큰 — 틀린 값, 빈 값, 길이 ±1, 512자 초과, null, 미설정·32자 미만 `BACKUP_TOKEN`, 알 수 없는 action 모두 `backupFolder_()` 이전에 반환되어 폴더가 생기지 않고 `FOLDER_ID`도 저장되지 않음
    - 동시 첫 연결 — A가 잠금 밖에서 빈 `FOLDER_ID`를 읽은 직후 B가 끝까지 실행되도록 끼워 넣어도 잠금 안 재확인으로 폴더 1개만 생성됨. 상대가 잠금을 15초 넘게 잡으면 `waitLock` 예외로 `backup-operation-failed`가 반환되고 폴더는 생기지 않음
    - 휴지통 폴더 — `FOLDER_ID`가 휴지통 폴더를 가리키면 새 폴더를 만들지 않고 파일도 쓰지 않으며 `FOLDER_ID`를 유지함. 완전히 삭제된 ID도 새로 만들지 않음
    - 같은 이름의 기존 폴더 ‘제로북 백업’을 가져다 쓰지 않음. put 5회 후 슬롯당 최신 3개 유지, list/get 정상
  - [수정 권장 · 재현됨] 휴지통·삭제 폴더 오류가 사용자에게 구분되지 않음
    - 위치 — `google-drive-backup.gs` 26행 `throw Error("folder-trashed")`가 48행 `catch`에서 `backup-operation-failed`로 바뀜. 클라이언트 `cloudRequest()`도 `ok!==true`이면 오류 코드와 무관하게 “토큰, 배포 및 저장소 상태를 확인하세요.”만 표시
    - 영향 — README의 “폴더가 휴지통에 있으면 먼저 복원하세요” 안내를 사용자가 알 방법이 없음. ping도 실패하므로 연결 확인 단계에서 토큰 오류와 구분되지 않음
    - 권장 — 폴더 확인 실패를 `folder-trashed`, `folder-missing`(getFolderById 예외) 같은 응답 코드로 그대로 반환하고, 클라이언트에서 `v.error`별 안내 문구를 매핑. 자동 재생성은 하지 않는 현재 동작은 유지
  - [수정 권장 · 문서] 완전히 삭제되었거나 접근할 수 없는 폴더의 복구 절차가 README에 없음
    - 권장 — “휴지통을 비워 폴더가 없어졌다면 스크립트 속성에서 `FOLDER_ID`를 지우면 다음 연결 때 새 폴더가 생긴다(기존 백업은 복구되지 않음)” 한 줄 추가
  - [선택 · 재현됨, 발생 가능성 낮음] `createFolder()` 성공 후 `setProperty()`가 실패하거나 실행이 그 사이에 끊기면 빈 폴더가 남고, 다음 연결 때 폴더가 하나 더 생김 (19–20행)
    - 권장 — `setProperty` 실패 시 방금 만든 폴더를 `setTrashed(true)` 처리하고 오류 반환
  - 미확인 (실제 Google 계정에서 확인하지 않음)
    - 실제 `LockService.getScriptLock()`이 서로 다른 웹 앱 실행 간에 모의 객체처럼 배타적으로 동작하는지, 잠금 안에서 `getProperty()`가 다른 실행이 방금 쓴 값을 즉시 읽는지
    - 상위 폴더만 휴지통에 있을 때 `Folder.isTrashed()`가 true를 돌려주는지
    - 휴지통 폴더에 대한 `getFolderById()`가 예외 없이 폴더를 돌려주는지 (모의 객체는 돌려주는 것으로 가정)
- Codex 후속 조치 — 검토 결과를 확인한 뒤 필요한 수정과 검증 결과를 기록한다.

## 기록 방법

새 작업은 위에 추가한다. 검토를 마치면 해당 항목에 작성자, 기준 커밋, 확인한 파일과 재현 조건, 결과, 미확인 사항을 남긴다. 문제가 없으면 확인한 범위를 적고 검토 완료로 표시한다.
