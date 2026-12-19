# 제로북 (ZeroBook) — 제타 AI 장기기억 유저스크립트

**한국어** | [English](README.en.md) | [日本語](README.ja.md)

제타(Zeta AI)에서 긴 캐릭터챗의 줄거리, 인물 관계, 설정과 중요한 사건을 정리하고 관련 기억을 AI에 전달하는 비공식 브라우저 도구입니다.

[설치 및 가이드](https://e4493089-cmyk.github.io/zeta-userscripts-site/zerobook.html) · [FAQ](https://e4493089-cmyk.github.io/zeta-userscripts-site/faq.html) · [오류 제보](https://github.com/e4493089-cmyk/zeta-memory-userscript/issues)

## 주요 기능

- 대화 원문 수집 및 자동·수동 요약
- 서사, 기억 카드, 인물 관계·인지 정보, 세계관, 로어북, 유저노트 관리
- 방별 자동 기억 주입 및 주입 기록
- 응답 교정 및 백업·복원

## 시작하기

1. PC 또는 지원 Android 브라우저에 Tampermonkey 등 호환 관리자를 설치하세요. iPhone/iPad는 Safari와 Userscripts 전용 로더를 사용하세요.
2. 아래 설치 안내에서 환경에 맞는 파일을 설치하고 제타 웹을 새로고침하세요.
3. 대화방 상단 모델 옆 제로북 버튼을 열고 기억을 직접 추가하거나 요약으로 구축하세요.
4. 기억을 전달하려면 각 방에서 자동 주입을 켜세요.

- [PC / Android 설치](https://raw.githubusercontent.com/e4493089-cmyk/zeta-memory-userscript/main/zerobook.user.js)
- [iOS / iPadOS — 설치 및 가이드](https://e4493089-cmyk.github.io/zeta-userscripts-site/zerobook.html)

## API와 개인정보

직접 기억을 작성하거나 TXT/JSON으로 수동 요약하면 제로북 API 키 없이 사용할 수 있습니다. 자동 요약은 Gemini, OpenRouter 또는 Vertex AI 연결이 필요하며 요금은 제공자에 따라 다릅니다. 외부 AI 요약 시 대화가 해당 서비스로 전송됩니다. 기억은 브라우저에 저장되며 백업을 권장합니다.

## 주의사항

자동 주입은 실제 제타 답변을 수정하는 실험 기능입니다. 공식 앱이나 스크립트가 없는 환경에서 주입문이 보일 수 있습니다. 안전하게 수정할 수 없는 답변은 생략하며, v1.9.17에서는 InfoBox 답변도 생략합니다. AI가 모든 기억을 읽는 것은 보장되지 않습니다. 제거 전 해제 및 원문 복원을 확인하세요.

[다른 제타 유저스크립트](https://github.com/e4493089-cmyk/zeta-userscripts)

비공식 사용자 제작 도구이며 Zeta 또는 Scatter Lab과 관련이 없습니다. 서비스 규칙을 준수하고 사용 전 백업하세요.
