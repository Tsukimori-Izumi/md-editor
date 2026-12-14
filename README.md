# MDエディタ

Markdown / Marp / Mermaid に対応した Windows 向けデスクトップエディタ（Electron製、ポータブルexe）。

## 機能

- 文書モード / Marpスライドモードの切り替え（フロントマター対応、自動判定あり）
- Marpテーマ7種（default / gaia / uncover / レポート / ミッドナイト / さくら / フォレスト）
- Mermaid図の描画、シンタックスハイライト、プレゼンテーションモード
- PDF出力（文書 / Marp）、HTML出力、.md保存（Electronのファイルダイアログ経由）
- Markdown折り畳み（見出し・コードブロック）、編集／プレビューの分割ドラッグ
- Ctrl+ホイールでMarpスライド拡大、Ctrl+Shift+＜＞で文字サイズ変更
- 文書は自動保存（localStorage）

## ビルド

前提: Node.js / npm（Windows）

```bat
runbuild.cmd
```

`dist\MDEditor-portable.exe` が生成される。未署名のポータブルexeのため、初回起動時にSmartScreenが出たら「詳細情報」→「実行」を選ぶ。

## 使い方

- Marpスライドの区切りは `---`（見出しでの自動分割はしない）
- テーマやサイズ等の設定はフロントマターと画面上のコントロールから変更できる

## 技術構成

Electron 45 / CodeMirror 6 / @marp-team/marp-core 4 / Mermaid 12 / markdown-it / DOMPurify（CDN不使用、すべてバンドル）
