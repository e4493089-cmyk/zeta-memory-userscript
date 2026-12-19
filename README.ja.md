# ZeroBook（ゼロブック）— Zeta AI 長期記憶ユーザースクリプト

[한국어](README.md) | [English](README.en.md) | **日本語**

Zeta AI の長期キャラクターチャット・ロールプレイ向け非公式ブラウザツールです。会話を収集し、物語や人物関係、設定、重要な出来事を整理して、関連する記憶を AI に渡します。

[導入・ガイド](https://e4493089-cmyk.github.io/zeta-userscripts-site/zerobook.html) · [FAQ](https://e4493089-cmyk.github.io/zeta-userscripts-site/faq.html) · [不具合報告](https://github.com/e4493089-cmyk/zeta-memory-userscript/issues)

## 主な機能

- 会話の収集、自動・手動要約
- あらすじ、記憶カード、人物関係・認知情報、世界設定、ロアブック、ユーザーノートの管理
- ルームごとの自動記憶注入と履歴
- AI 返信の推敲、バックアップ・復元

## 使い方

1. PC・対応 Android ブラウザに Tampermonkey などを導入します。iPhone/iPad は Safari と Userscripts 専用ローダーを使用します。
2. 下記の導入ガイドに従ってインストールし、Zeta の Web ページを再読み込みします。
3. モデル選択欄の横から ZeroBook を開き、手動または要約で記憶を作成します。
4. 自動記憶注入はルームごとに有効にします。

- [PC / Android インストール](https://raw.githubusercontent.com/e4493089-cmyk/zeta-memory-userscript/main/zerobook.user.js)
- [iOS / iPadOS — 導入・ガイド](https://e4493089-cmyk.github.io/zeta-userscripts-site/zerobook.html)

## API とプライバシー

手動記憶カードや TXT/JSON を使った手動要約には ZeroBook の API キーは不要です。自動要約には Gemini、OpenRouter または Vertex AI との接続が必要で、料金が発生する場合があります。外部 AI で要約すると会話内容が提供元に送信されます。記憶はブラウザに保存されるため、バックアップを推奨します。

## 注意事項

自動記憶注入は Zeta の実際の返信を編集する実験機能です。公式アプリやスクリプト未導入の環境では注入文が表示される場合があります。安全に編集できない返信はスキップされ、v1.9.17 では InfoBox 付き返信も対象外です。AI がすべての記憶を参照する保証はありません。削除前に注入を解除し、原文の復元を確認してください。現在、UI とリンク先のガイドは韓国語です。

[その他の Zeta ユーザースクリプト](https://github.com/e4493089-cmyk/zeta-userscripts)

非公式のユーザー制作ツールです。Zeta または Scatter Lab とは関係ありません。サービスの規約を守り、利用前にバックアップしてください。
