# ZeroBook — Long-term memory userscript for Zeta AI

[한국어](README.md) | **English** | [日本語](README.ja.md)

An unofficial browser tool for long-running Zeta AI character chats and roleplay. Collect conversations, organize story continuity, characters and important events, and inject relevant memories into the chat.

[Installation and guide](https://e4493089-cmyk.github.io/zeta-userscripts-site/zerobook.html) · [FAQ](https://e4493089-cmyk.github.io/zeta-userscripts-site/faq.html) · [Report an issue](https://github.com/e4493089-cmyk/zeta-memory-userscript/issues)

## Features

- Collect conversations; automatic and manual summarization
- Manage narrative, memory cards, character relationships and knowledge, world settings, lorebooks and user notes
- Per-room automatic memory injection and injection logs
- Reply refinement, backup and restore

## Getting started

1. Install a compatible userscript manager such as Tampermonkey on desktop or supported Android browsers. On iPhone/iPad, use Safari and the dedicated Userscripts loader.
2. Follow the installation guide below and reload Zeta web.
3. Open ZeroBook beside the model selector and create memories manually or through summarization.
4. Enable automatic injection separately in each room.

- [Desktop / Android install](https://raw.githubusercontent.com/e4493089-cmyk/zeta-memory-userscript/main/zerobook.user.js)
- [iOS / iPadOS — Installation and guide](https://e4493089-cmyk.github.io/zeta-userscripts-site/zerobook.html)

## API and privacy

Manual memory cards and TXT/JSON workflows do not require an API key in ZeroBook. Automatic summarization requires a Gemini, OpenRouter or Vertex AI connection; provider charges may apply. External AI summarization sends conversation content to that provider. Memories are stored in your browser; keep backups.

## Important limitations

Automatic injection is experimental and edits actual Zeta replies. Injected text may be visible in the official app or without the script. Replies that cannot be safely edited are skipped, including InfoBox replies in v1.9.17. AI recall is not guaranteed. Disable injection and verify original-text restoration before uninstalling. The script UI and linked guide are currently Korean.

[Other Zeta userscripts](https://github.com/e4493089-cmyk/zeta-userscripts)

Unofficial user-made tools; not affiliated with or endorsed by Zeta or Scatter Lab. Follow applicable service rules and back up your data.
