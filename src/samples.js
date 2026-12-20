/* Sample documents */

export const SAMPLE_DOC = `# Merumentへようこそ

これは **文書サンプル** です。左で編集すると、右にすぐプレビューが出ます。

## できること

- [x] Markdown（表・タスクリスト・コード）
- [x] Mermaid v13 の図
- [x] Marp スライド（フロントマターに \`marp: true\`）
- [ ] PDF出力も試してみる

## 表の例

| 項目 | 内容 |
|---|---|
| エディタ | CodeMirror 6 |
| 図 | Mermaid 13 |
| スライド | Marp Core |

## コードの例

\`\`\`js
function greet(name) {
  return "Hello, " + name;
}
\`\`\`

## Mermaid図（フローチャート）

\`\`\`mermaid
flowchart TD
  A[開始] --> B{モードは?}
  B -->|文書| C[文書モード]
  B -->|Marp| D[Marpモード]
  C --> E[PDF出力]
  D --> E
\`\`\`

## Mermaid図（シーケンス図）

\`\`\`mermaid
sequenceDiagram
  participant U as 利用者
  participant E as エディタ
  U->>E: Markdownを書く
  E-->>U: プレビュー表示
  U->>E: PDFボタンを押す
  E-->>U: PDFファイルを保存
\`\`\`
`;

export const SAMPLE_MARP = `---
marp: true
theme: default
size: 16:9
paginate: true
---

# Marpサンプル

Markdownからスライドが作れます

---

## 2枚目：表とコード

| 列1 | 列2 |
|---|---|
| A | B |
| C | D |

\`\`\`js
console.log("marp");
\`\`\`

---

## 3枚目：スライドの中のMermaid

\`\`\`mermaid
flowchart LR
  A[Markdown] --> B[Marp]
  B --> C[スライド]
  B --> D[PDF]
\`\`\`

図をクリックすると拡大でき、SVG／PNGで保存できます。
`;
