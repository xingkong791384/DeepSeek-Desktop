# Third-party notices

DeepSeek Desktop is a community project. It is **not affiliated with, endorsed by, or sponsored by DeepSeek**. “DeepSeek” and the whale mark are trademarks of their respective owner.

## DeepSeek chat-demo (upstream)

- Project: <https://github.com/deepseek-ai/chat-demo>
- Version used: `0.1.4`
- License: MIT (see `LICENSE`; the original `Copyright (c) 2026 DeepSeek` notice is retained)
- Files under `src/` began from chat-demo and were modified for this project: desktop bridge, account authentication UI, persona presets and custom persona editor, fast/expert modes, image upload, welcome suggestions, and related translations and styles.

## DeepSeek whale mark

- Source: [Simple Icons — DeepSeek](https://simpleicons.org/?q=deepseek) / <https://github.com/simple-icons/simple-icons>
- Icon license: CC0 1.0 Universal for the SVG path.
- The DeepSeek name and logo remain trademarks of DeepSeek. The mark is used here only to identify the service this client connects to and the source project. The app-icon tile (blue rounded square) was composed for this project from that mark.

## Account authorization flow

- The account sign-in flow (`desktop/account.cjs` and the related renderer components) was implemented by observing and re-implementing behavior of DeepSeek Harness's `dsh-deepseek-account` integration. No DeepSeek Harness source code is included in this repository.
- Endpoints, request shapes, and token header names may change at any time and are not covered by a stability guarantee from DeepSeek.

## Runtime and build dependencies

This project uses Electron, React, Zustand, Rspack, Mermaid, KaTeX, Prism, IDB, fflate and other packages. Their license texts are distributed in their npm packages (`node_modules/<package>/LICENSE*`) and are not vendored into this repository.

## Reference app

The Android DeepSeek app (2.10.0) was used only as a design/feature reference while building the desktop app. No code or resources from the APK are included in this repository or its release artifacts.
