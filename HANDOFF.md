# 제로북 공동 작업 기록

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
