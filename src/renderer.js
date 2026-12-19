import './style.css';
import 'highlight.js/styles/github.css';
import { basicSetup } from 'codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { EditorState } from '@codemirror/state';
import { markdown } from '@codemirror/lang-markdown';
import { foldAll, unfoldAll, StreamLanguage, LanguageDescription, LanguageSupport } from '@codemirror/language';

/* ---- mermaid syntax highlighting inside ```mermaid fences (context-aware) ---- */
const MERMAID_HEADS = /^(flowchart|graph|sequenceDiagram|classDiagram|stateDiagram(?:-v2)?|erDiagram|gantt|pie|userJourney|journey|gitGraph|mindmap|timeline|quadrantChart|sankey-beta|xychart-beta|block-beta|architecture-beta|swimlane(?:-beta)?|requirementDiagram|C4\w*|kanban|packet-beta|radar-beta|treemap-beta)\b/;
const MERMAID_WORDS = /^(subgraph|end|direction|click|style|classDef|class|linkStyle|activate|deactivate|participant|actor|note|loop|alt|opt|par|and|else|rect|title|section|dateFormat|axisFormat|TB|TD|BT|RL|LR)\b/;
const mermaidLang = StreamLanguage.define({
  name: 'mermaid',
  token(stream) {
    if (stream.eatSpace()) return null;
    if (stream.match('%%')) { stream.skipToEnd(); return 'comment'; }
    if (stream.match('"')) {
      let ch;
      while ((ch = stream.next()) != null) { if (ch === '"') break; }
      return 'string';
    }
    if (stream.sol() && stream.match(MERMAID_HEADS)) return 'keyword';
    if (stream.match(MERMAID_WORDS)) return 'keyword';
    if (stream.match(/^(<-->|-->|---|--x|--o|==>|===|-\.->|->>|-->>|->|--)/)) return 'operator';
    if (stream.match(/^\|[^|]*\|/)) return 'string';
    if (stream.match(/^\d+(?:\.\d+)?/)) return 'number';
    if (stream.match(/^[\p{L}\p{N}_-]+(?=\s*[[({"])/u)) return 'variableName';
    stream.next();
    return null;
  }
});
const mermaidDesc = LanguageDescription.of({ name: 'mermaid', alias: ['mmd'], support: new LanguageSupport(mermaidLang) });
import { languages } from '@codemirror/language-data';
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import hljs from 'highlight.js';
import DOMPurify from 'dompurify';
import mermaid from 'mermaid';
import { Marp } from '@marp-team/marp-core';

const MERMAID_BASE = { startOnLoad: false, theme: 'default', securityLevel: 'loose', fontFamily: '"Noto Sans JP","Yu Gothic UI","Yu Gothic",sans-serif' };
mermaid.initialize(MERMAID_BASE);
let mermaidFontPx = 0;
let mermaidOffset = parseInt(localStorage.getItem('md-mermaid-offset') || '0', 10) || 0;
function syncMermaidFont(px) {
  // diagrams render their text at the surrounding text size:
  // document mode = body font size (fontPx), Marp mode = the slide theme's base size.
  // Mermaid 13 needs BOTH fontSize and themeVariables.fontSize, or some diagram
  // types keep the default size (found via the Space build, 2026-12-19).
  if (px && mermaidFontPx !== px) {
    mermaidFontPx = px;
    mermaid.initialize(Object.assign({}, MERMAID_BASE, {
      fontSize: px,
      themeVariables: { fontSize: px + 'px' }
    }));
  }
}
function slideFontPx() {
  const m = /section\s*\{[^}]*?font-size:\s*([\d.]+)px/.exec(currentDeckCss || '');
  return m ? Math.round(parseFloat(m[1])) : 30;
}
const marp = new Marp({ html: true });

/* ================= custom marp themes ================= */
const THEME_FONT = '"Noto Sans JP","Yu Gothic UI","Yu Gothic",sans-serif';
const CUSTOM_THEMES = {
  report: `/* @theme report */
@import 'default';
section { background:#ffffff; color:#1f2328; font-family:${THEME_FONT}; padding:56px 64px; }
h1 { color:#17457f; border-bottom:3px solid #2f6fd0; padding-bottom:10px; }
h2 { color:#17457f; border-bottom:1px solid #d3d8e0; padding-bottom:6px; }
a { color:#2f6fd0; }
code { background:#eef2f7; }
pre { background:#f6f8fa; }
blockquote { color:#57606a; border-left-color:#2f6fd0; }
section::after { color:#98a0ab; }`,
  midnight: `/* @theme midnight */
@import 'default';
section { background:#101623; color:#e6eaf2; font-family:${THEME_FONT}; padding:56px 64px; }
h1, h2, h3 { color:#8ab8ff; }
h1 { border-bottom:3px solid #2f6fd0; padding-bottom:10px; }
h2 { border-bottom:1px solid #2a364d; padding-bottom:6px; }
a { color:#7cc4ff; }
code { background:#1d2637; color:#f0c987; }
pre { background:#1d2637; }
pre code { color:#e6eaf2; }
blockquote { color:#aeb9cc; border-left-color:#2f6fd0; }
table th, table td { border-color:#33415c; }
section::after { color:#5b6b87; }`,
  sakura: `/* @theme sakura */
@import 'default';
section { background:#fff7fa; color:#4a2b35; font-family:${THEME_FONT}; padding:56px 64px; }
h1 { color:#d6336c; }
h2 { color:#b02557; border-bottom:2px solid #f7c9d8; padding-bottom:6px; }
a { color:#d6336c; }
code { background:#fdeef3; }
pre { background:#fdf1f5; }
blockquote { color:#8a5a68; border-left-color:#f0a6c0; }
section::after { color:#d79cae; }`,
  forest: `/* @theme forest */
@import 'default';
section { background:#f7faf5; color:#22331f; font-family:${THEME_FONT}; padding:56px 64px; }
h1 { color:#2e6b34; }
h2 { color:#2e6b34; border-bottom:2px solid #cfe3c8; padding-bottom:6px; }
a { color:#2e7d46; }
code { background:#eaf3e4; }
pre { background:#eff6ea; }
blockquote { color:#55704f; border-left-color:#8fbc7a; }
section::after { color:#93ad8b; }`
};
Object.values(CUSTOM_THEMES).forEach((css) => { try { marp.themeSet.add(css); } catch (e) { /* theme rejected: built-ins still work */ } });
const THEME_NAMES = ['default', 'gaia', 'uncover'].concat(Object.keys(CUSTOM_THEMES));

/* ================= samples ================= */
const SAMPLE_DOC = `# MDエディタへようこそ

これは **文書サンプル** です。左で編集すると、右にすぐプレビューが出ます。

## できること

- [x] Markdown（表・タスクリスト・コード）
- [x] Mermaid v12 の図
- [x] Marp スライド（フロントマターに \`marp: true\`）
- [ ] PDF出力も試してみる

## 表の例

| 項目 | 内容 |
|---|---|
| エディタ | CodeMirror 6 |
| 図 | Mermaid 12 |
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

const SAMPLE_MARP = `---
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

/* ================= state ================= */
let docs = [];
let activeId = null;
let editor = null;
let saveTimer = null;
let vaultPath = null;
let vaultTree = null;
let openTabs = [];
let overrides = {};
let lastPath = null;
let pendingLegacy = null;
const closedDirs = new Set();
let renderTimer = null;
let currentSlides = []; // svg outerHTML strings for present/print
let currentDeckCss = ''; // marp theme css: slide svgs are meaningless without it (bg/text colors live in the theme)
let modalSvg = '';

const $ = (id) => document.getElementById(id);
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
const activeDoc = () => docs.find((d) => d.id === activeId) || null;

function setSaveStatus(t) {
  const el = $('save-status');
  el.textContent = t;
  el.classList.toggle('saving', t.indexOf('保存中') === 0);
}

let toastTimer = null;
function showToast(msg) {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.classList.add('hidden'), 220);
  }, 2200);
}

let settingsTimer = null;
function saveSettings() {
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(() => {
    const a = activeDoc();
    window.api.saveDocs({ vault: vaultPath, overrides, lastPath: a ? a.file_path : null, openTabs });
  }, 400);
}

/* autosave: edits go straight to the .md files in the vault */
function scheduleSave() {
  setSaveStatus('保存中...');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSaves, 700);
}
async function flushSaves() {
  for (const d of docs) {
    if (d.file_path && d.body !== d.savedBody) {
      await window.api.writeFile({ path: d.file_path, content: d.body });
      d.savedBody = d.body;
    }
  }
  saveSettings();
  const now = new Date();
  setSaveStatus('保存済み ' + now.toTimeString().slice(0, 8));
}

const sanitizeBase = (s) => (s || '無題').replace(/[\\/:*?"<>|]/g, '_').trim() || '無題';
const baseTitle = (name) => name.replace(/\.(md|markdown|txt|pdf)$/i, '');
const dirOf = (p) => p ? p.replace(/[\\/][^\\/]*$/, '') : null;
const isInVault = (p) => {
  if (!vaultPath || !p) return false;
  const v = vaultPath.replace(/[\\/]+$/, '').toLowerCase();
  const t = p.toLowerCase();
  return t === v || t.startsWith(v + '\\') || t.startsWith(v + '/');
};

/* ================= front matter / mode ================= */
function parseFrontMatter(src) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { fm: {}, body: src, raw: '' };
  const fm = {};
  m[1].split(/\r?\n/).forEach((line) => {
    const kv = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/);
    if (kv) fm[kv[1]] = kv[2].trim();
  });
  return { fm, body: src.slice(m[0].length), raw: m[1] };
}

function setFmValue(src, key, value) {
  const m = src.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) {
    return `---\nmarp: true\n${key}: ${value}\n---\n\n` + src;
  }
  let inner = m[1];
  const re = new RegExp('^' + key + ':.*$', 'm');
  if (re.test(inner)) inner = inner.replace(re, `${key}: ${value}`);
  else inner = inner + `\n${key}: ${value}`;
  return `---\n${inner}\n---\n` + src.slice(m[0].length);
}

function effectiveMode(doc) {
  if (!doc) return 'document';
  if (doc.mode_override === 'document' || doc.mode_override === 'marp') return doc.mode_override;
  const { fm } = parseFrontMatter(doc.body);
  return fm.marp === 'true' ? 'marp' : 'document';
}

/* ================= markdown-it ================= */
const md = new MarkdownIt({
  html: true,
  linkify: true,
  highlight(str, lang) {
    if (lang && hljs.getLanguage(lang)) {
      try { return '<pre><code class="hljs">' + hljs.highlight(str, { language: lang }).value + '</code></pre>'; }
      catch (e) { /* fallthrough */ }
    }
    return '<pre><code class="hljs">' + md.utils.escapeHtml(str) + '</code></pre>';
  }
}).use(taskLists, { enabled: false });

const defaultFence = md.renderer.rules.fence.bind(md.renderer.rules);
md.renderer.rules.fence = (tokens, idx, options, env, self) => {
  const t = tokens[idx];
  if ((t.info || '').trim() === 'mermaid') {
    const i = env.mermaidBlocks.push(t.content) - 1;
    return `<div class="mermaid-block" data-idx="${i}"><div class="mmd-loading">図を描画中...</div></div>`;
  }
  return defaultFence(tokens, idx, options, env, self);
};

/* ================= mermaid ================= */
let mmdSeq = 0;
function renderMermaid(el, code, natural) {
  const id = 'mmd-' + (++mmdSeq);
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('描画が10秒を超えました')), 10000));
  Promise.race([mermaid.render(id, code), timeout]).then(({ svg }) => {
    el.innerHTML = svg;
    el.dataset.svg = svg;
    const svgEl = el.querySelector('svg');
    if (natural && svgEl) {
      // pin the svg to its natural (viewBox) width so diagram text = body text size
      const vb = svgEl.viewBox && svgEl.viewBox.baseVal;
      if (vb && vb.width > 0) {
        svgEl.style.width = vb.width + 'px';
        svgEl.style.height = 'auto';
        svgEl.style.maxWidth = '100%';
      }
    }
    if (svgEl) svgEl.addEventListener('click', () => openModal(svg));
  }).catch((err) => {
    el.innerHTML = '';
    const box = document.createElement('div');
    box.className = 'mmd-error';
    box.innerHTML = '<div>図の描画に失敗しました: ' + DOMPurify.sanitize(String(err && err.message || err)) + '</div>';
    const pre = document.createElement('pre');
    pre.textContent = code;
    box.appendChild(pre);
    const btn = document.createElement('button');
    btn.textContent = '再試行';
    btn.addEventListener('click', () => { el.innerHTML = '<div class="mmd-loading">図を描画中...</div>'; renderMermaid(el, code, natural); });
    box.appendChild(btn);
    el.appendChild(box);
  });
}

function hydrateMermaid(container, blocks, mode) {
  // mode: 'doc' (text = body size) | 'marp' (text = slide base size); both pin natural width
  // plus the user's manual offset from the toolbar control (persisted)
  if (mode === 'doc' || mode === 'marp') {
    const base = mode === 'doc' ? fontPx : Math.max(8, slideFontPx() - 2); // marp: slide standard −2pt (user, 2026-12-19)
    syncMermaidFont(Math.max(6, base + mermaidOffset));
  }
  container.querySelectorAll('.mermaid-block').forEach((el) => {
    const code = blocks[Number(el.dataset.idx)];
    if (code != null) renderMermaid(el, code, !!mode);
  });
}

/* ================= preview images (relative src -> file:// of the linked doc) ================= */
const defaultImageRule = md.renderer.rules.image.bind(md.renderer.rules);
md.renderer.rules.image = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet('data-imgsrc', tokens[idx].attrGet('src') || '');
  return defaultImageRule(tokens, idx, options, env, self);
};
function fixupImages(container, doc) {
  container.querySelectorAll('img').forEach((img) => {
    const raw = img.getAttribute('data-imgsrc') || img.getAttribute('src') || '';
    if (!raw || /^(https?:|data:|blob:|file:)/i.test(raw)) return;
    if (!doc || !doc.file_path) return;
    const dir = doc.file_path.replace(/\\/g, '/').replace(/\/[^/]*$/, '');
    img.src = encodeURI('file:///' + dir + '/' + raw.replace(/^\.\//, ''));
  });
}

/* ================= render: document ================= */
function renderDocument(doc) {
  const env = { mermaidBlocks: [] };
  const rawHtml = md.render(doc.body, env);
  const clean = DOMPurify.sanitize(rawHtml);
  const preview = $('preview');
  preview.innerHTML = clean;
  fixupImages(preview, doc);
  hydrateMermaid(preview, env.mermaidBlocks, 'doc');
  currentSlides = [];
  currentDeckCss = '';
}

/* ================= render: marp ================= */
function renderMarp(doc) {
  const blocks = [];
  const src = doc.body.replace(/```mermaid\r?\n([\s\S]*?)```/g, (_m, code) => {
    const i = blocks.push(code) - 1;
    return '\nMDEXEMERMAID' + i + '\n';
  });
  const { html, css } = marp.render(src);
  // Marp themes vertically center slide content; the user wants headings top-left,
  // so slides start from the top (class-based centering like .lead still wins).
  currentDeckCss = css + '\nsection{justify-content:flex-start;}';
  // sanitize each section's innerHTML, then rebuild (DOMPurify drops foreignObject contents)
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  parsed.querySelectorAll('section').forEach((sec) => {
    sec.innerHTML = DOMPurify.sanitize(sec.innerHTML);
  });
  let deckHtml = parsed.body.innerHTML;
  deckHtml = deckHtml.replace(/<p>\s*MDEXEMERMAID(\d+)\s*<\/p>/g,
    (_m, i) => `<div class="mermaid-block" data-idx="${i}"><div class="mmd-loading">図を描画中...</div></div>`);
  const preview = $('preview');
  preview.innerHTML = '<style>' + currentDeckCss + '</style>' + deckHtml;
  fixupImages(preview, doc);
  hydrateMermaid(preview, blocks, 'marp');
  applyMarpZoom();
}

/* ================= marp zoom (Ctrl+wheel) ================= */
let marpZoom = parseFloat(localStorage.getItem('md-marp-zoom') || '1') || 1;
let docZoom = parseFloat(localStorage.getItem('md-doc-zoom') || '1') || 1;
function previewMode() {
  const d = activeDoc();
  if (!d || d.kind === 'pdf') return null;
  return effectiveMode(d);
}
function applyMarpZoom() {
  const mode = previewMode();
  const z = mode === 'marp' ? marpZoom : mode === 'document' ? docZoom : 1;
  const lbl = $('zoom-label');
  if (lbl) lbl.textContent = Math.round(z * 100) + '%';
  const pv = $('preview');
  if (!pv) return;
  if (mode === 'document') {
    // plain HTML content scales fine with CSS zoom (unlike the Marp deck)
    pv.style.zoom = String(docZoom);
    return;
  }
  pv.style.zoom = '';
  if (mode !== 'marp') return;
  // CSS zoom on .marpit did not scale the slides: the deck CSS sizes each slide
  // svg in vw/vh, so size every slide explicitly in px instead (PowerPoint-like).
  const base = pv.clientWidth;
  if (!base) return;
  pv.querySelectorAll('.marpit > svg').forEach((svg) => {
    svg.style.width = Math.round(base * marpZoom) + 'px';
    svg.style.height = 'auto';
    svg.style.maxWidth = 'none';
  });
}
window.addEventListener('resize', () => applyMarpZoom());

// slides must be collected at use time (after async mermaid rendering finished)
function collectSlides() {
  return Array.from($('preview').querySelectorAll('.marpit > svg')).map((s) => s.outerHTML);
}

/* ================= render dispatch ================= */
function toFileUrl(p) {
  const parts = String(p).replace(/\\/g, '/').split('/');
  return 'file:///' + parts.map((s, i) => (i === 0 ? s : encodeURIComponent(s))).join('/');
}
function renderPdf(doc) {
  const pv = $('preview');
  pv.classList.add('pdf-view');
  pv.innerHTML = '';
  const frame = document.createElement('iframe');
  frame.className = 'pdf-frame';
  frame.src = toFileUrl(doc.file_path);
  pv.appendChild(frame);
}

function render() {
  const doc = activeDoc();
  if (!doc) { $('preview').innerHTML = ''; $('preview').classList.remove('pdf-view'); return; }
  if (doc.kind === 'pdf') {
    $('preview-pane').dataset.mode = 'pdf';
    $('zoom-label').style.visibility = 'hidden';
    $('effective-mode').textContent = '表示中: PDF';
    $('marp-opts').classList.add('hidden');
    renderPdf(doc);
    updateStats();
    return;
  }
  $('preview').classList.remove('pdf-view');
  const mode = effectiveMode(doc);
  $('preview-pane').dataset.mode = mode;
  $('zoom-label').style.visibility = 'visible';
  $('effective-mode').textContent = '表示中: ' + (mode === 'marp' ? 'Marp' : '文書') +
    (doc.mode_override === 'auto' ? '（自動）' : '（手動）');
  $('marp-opts').classList.toggle('hidden', mode !== 'marp');
  document.querySelectorAll('#mode-seg button').forEach((b) =>
    b.classList.toggle('on', b.dataset.mode === doc.mode_override));
  layoutSegPill();
  if (mode === 'marp') {
    const { fm } = parseFrontMatter(doc.body);
    $('sel-theme').value = THEME_NAMES.includes(fm.theme) ? fm.theme : 'default';
    $('sel-size').value = fm.size === '4:3' ? '4:3' : '16:9';
    renderMarp(doc);
  } else {
    renderDocument(doc);
  }
  applyMarpZoom();
  updateStats();
}

function layoutSegPill() {
  const pill = $('seg-pill');
  const on = document.querySelector('#mode-seg button.on');
  if (!pill || !on) return;
  const targetX = on.offsetLeft;
  const targetW = on.offsetWidth;
  // spring-like move: animate from the *current* on-screen position (interruptible)
  const parentRect = pill.parentElement.getBoundingClientRect();
  const curRect = pill.getBoundingClientRect();
  const curX = curRect.left - parentRect.left;
  const curW = curRect.width;
  pill.style.opacity = '1';
  pill.style.transform = 'translateX(' + targetX + 'px)';
  pill.style.width = targetW + 'px';
  if (curW > 0 && (Math.abs(curX - targetX) > 0.5 || Math.abs(curW - targetW) > 0.5)) {
    pill.animate([
      { transform: 'translateX(' + curX + 'px)', width: curW + 'px' },
      { transform: 'translateX(' + targetX + 'px)', width: targetW + 'px' }
    ], { duration: 300, easing: 'cubic-bezier(0.16, 1, 0.3, 1)' });
  }
}
window.addEventListener('resize', layoutSegPill);

function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 300);
}

/* ================= editor ================= */
function createEditor(initialBody) {
  if (editor) editor.destroy();
  editor = new EditorView({
    state: EditorState.create({
      doc: initialBody,
      extensions: [
        basicSetup,
        keymap.of([indentWithTab]),
        markdown({ codeLanguages: [mermaidDesc, ...languages] }),
        EditorView.lineWrapping,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            const doc = activeDoc();
            if (doc) {
              doc.body = u.state.doc.toString();
              doc.updated_at = Date.now();
              scheduleRender();
              scheduleSave();
              scheduleOutline();
            }
          }
          if (u.selectionSet) {
            updateStats();
            updateOutlineCurrent();
            if ($('chk-sync').checked) syncFromCursor();
          }
        })
      ]
    }),
    parent: $('editor')
  });
  applyFontPx();
  editor.scrollDOM.addEventListener('scroll', () => {
    if (!$('chk-sync').checked) return;
    const doc = activeDoc();
    if (!doc || effectiveMode(doc) !== 'document') return;
    const sc = editor.scrollDOM;
    const ratio = sc.scrollTop / Math.max(1, sc.scrollHeight - sc.clientHeight);
    const pv = $('preview-scroll');
    pv.scrollTop = ratio * Math.max(0, pv.scrollHeight - pv.clientHeight);
  });
}

function syncFromCursor() {
  const doc = activeDoc();
  if (!doc || effectiveMode(doc) !== 'marp') return;
  const pos = editor.state.selection.main.head;
  const upto = editor.state.doc.sliceString(0, pos);
  const { body } = parseFrontMatter(upto);
  const idx = (body.match(/^---\s*$/gm) || []).length;
  const slides = $('preview').querySelectorAll('.marpit > svg');
  if (slides[idx]) {
    const pv = $('preview-scroll');
    pv.scrollTop = slides[idx].offsetTop - 20;
  }
}

function setEditorBody(body) {
  if (!editor) return;
  editor.dispatch({ changes: { from: 0, to: editor.state.doc.length, insert: body } });
}

/* ================= doc list UI (vault folder tree) ================= */
function flattenTree(nodes, out) {
  for (const n of nodes || []) {
    if (n.type === 'file') out.push(n);
    else flattenTree(n.children, out);
  }
  return out;
}

function applyScan(tree) {
  vaultTree = tree;
  const files = flattenTree(tree, []);
  const oldByPath = new Map(docs.map((d) => [d.file_path, d]));
  docs = files.map((f) => {
    const old = oldByPath.get(f.path);
    if (old) {
      // adopt the disk body only when it cannot clobber local state:
      // not the active doc, no unsaved edits, no pending external-change choice
      if (old.body === old.savedBody && old.id !== activeId && !staleDocIds.has(old.id)) {
        old.body = f.body;
        old.savedBody = f.body;
      }
      old.updated_at = f.mtime;
      return old;
    }
    return {
      id: uid(), title: baseTitle(f.name), body: f.body, savedBody: f.body,
      kind: f.pdf ? 'pdf' : 'md',
      mode_override: overrides[f.path] || 'auto', updated_at: f.mtime,
      file_path: f.path, temp_images: []
    };
  });
  openTabs = openTabs.filter((p) => docs.some((d) => d.file_path === p));
  if (activeId && !docs.some((d) => d.id === activeId)) {
    activeId = null;
    if (docs.length) selectDoc(docs[0].id);
    else {
      createEditor(''); $('doc-title').value = ''; render();
      $('editor-pane').classList.remove('hidden');
      $('splitter').classList.remove('hidden');
      $('btn-open-external').classList.add('hidden');
    }
  }
  refreshDocList();
}

function refreshDocList() {
  const list = $('doc-list');
  list.innerHTML = '';
  if (vaultTree) buildTreeDom(vaultTree, list);
  renderTabs();
}

/* ================= open-document tabs ================= */
function renderTabs() {
  const bar = $('tabbar');
  if (!bar) return;
  bar.innerHTML = '';
  openTabs.forEach((p) => {
    const d = docs.find((x) => x.file_path === p);
    if (!d) return;
    const tab = document.createElement('div');
    tab.className = 'tab' + (d.id === activeId ? ' active' : '');
    const label = document.createElement('span');
    label.className = 'tab-label';
    label.textContent = d.title || '無題';
    label.title = p;
    const close = document.createElement('button');
    close.className = 'tab-close';
    close.textContent = '×';
    close.title = 'タブを閉じる（ファイルは残ります）';
    close.addEventListener('click', (e) => { e.stopPropagation(); closeTab(p); });
    tab.appendChild(label);
    tab.appendChild(close);
    tab.addEventListener('click', () => selectDoc(d.id));
    tab.addEventListener('auxclick', (e) => { if (e.button === 1) closeTab(p); });
    bar.appendChild(tab);
  });
}

/* ================= heading outline ================= */
let outlineItems = [];
let outlineTimer = null;
function parseOutline(body) {
  const items = [];
  let inFence = false;
  (body || '').split(/\r?\n/).forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (inFence) return;
    const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) items.push({ level: m[1].length, text: m[2], line: i });
  });
  return items;
}
function refreshOutline() {
  const box = $('outline');
  if (!box) return;
  const doc = activeDoc();
  outlineItems = doc ? parseOutline(doc.body) : [];
  box.innerHTML = '';
  if (!outlineItems.length) {
    const e = document.createElement('div');
    e.className = 'ol-empty';
    e.textContent = '見出しなし';
    box.appendChild(e);
    return;
  }
  outlineItems.forEach((it) => {
    const el = document.createElement('div');
    el.className = 'ol-item';
    el.style.paddingLeft = (9 + (it.level - 1) * 13) + 'px';
    el.textContent = it.text;
    el.title = it.text;
    el.addEventListener('click', () => {
      if (!editor) return;
      const lineNo = Math.min(it.line + 1, editor.state.doc.lines);
      const line = editor.state.doc.line(lineNo);
      editor.dispatch({ selection: { anchor: line.from }, scrollIntoView: true });
      editor.focus();
    });
    box.appendChild(el);
  });
  updateOutlineCurrent();
}
function scheduleOutline() {
  clearTimeout(outlineTimer);
  outlineTimer = setTimeout(refreshOutline, 300);
}
function updateOutlineCurrent() {
  if (!editor || !outlineItems.length) return;
  const curLine = editor.state.doc.lineAt(editor.state.selection.main.head).number - 1;
  let cur = -1;
  outlineItems.forEach((it, i) => { if (it.line <= curLine) cur = i; });
  document.querySelectorAll('#outline .ol-item').forEach((el, i) =>
    el.classList.toggle('current', i === cur));
}

function closeTab(p) {
  const idx = openTabs.indexOf(p);
  if (idx < 0) return;
  openTabs = openTabs.filter((x) => x !== p);
  const d = docs.find((x) => x.file_path === p);
  if (d && d.id === activeId) {
    activeId = null;
    const nextPath = openTabs[Math.min(idx, openTabs.length - 1)];
    const nd = nextPath ? docs.find((x) => x.file_path === nextPath) : null;
    if (nd) { selectDoc(nd.id); return; }
    createEditor('');
    $('doc-title').value = '';
    $('editor-pane').classList.remove('hidden');
    $('splitter').classList.remove('hidden');
    $('doc-title').readOnly = false;
    $('btn-open-external').classList.add('hidden');
    render();
    refreshDocList();
  }
  renderTabs();
  saveSettings();
}

function buildTreeDom(nodes, parent) {
  nodes.forEach((n) => {
    if (n.type === 'dir') {
      const wrap = document.createElement('div');
      wrap.className = 'tree-dir' + (closedDirs.has(n.path) ? ' closed' : '');
      const head = document.createElement('div');
      head.className = 'tree-dir-head';
      const caret = document.createElement('span');
      caret.className = 'caret';
      caret.textContent = '▼';
      const label = document.createElement('span');
      label.textContent = n.name;
      head.appendChild(caret);
      head.appendChild(label);
      head.addEventListener('click', () => {
        if (closedDirs.has(n.path)) closedDirs.delete(n.path);
        else closedDirs.add(n.path);
        wrap.classList.toggle('closed');
      });
      const children = document.createElement('div');
      children.className = 'tree-children';
      wrap.appendChild(head);
      wrap.appendChild(children);
      parent.appendChild(wrap);
      buildTreeDom(n.children, children);
    } else {
      const d = docs.find((x) => x.file_path === n.path);
      if (!d) return;
      const el = document.createElement('div');
      el.className = 'doc-item' + (d.id === activeId ? ' active' : '');
      const t = document.createElement('div');
      t.className = 't';
      t.textContent = d.title || '無題';
      t.title = d.file_path;
      el.appendChild(t);
      if (d.kind === 'pdf') {
        const badge = document.createElement('span');
        badge.className = 'pdf-badge';
        badge.textContent = 'PDF';
        el.appendChild(badge);
      }
      el.addEventListener('click', () => selectDoc(d.id));
      parent.appendChild(el);
    }
  });
}

async function rescanVault() {
  if (!vaultPath) return;
  const tree = await window.api.scanVault({ root: vaultPath });
  applyScan(tree);
}

function selectDoc(id) {
  activeId = id;
  const sel = activeDoc();
  if (sel && sel.file_path && !openTabs.includes(sel.file_path)) openTabs.push(sel.file_path);
  const pv = $('preview-scroll');
  pv.classList.remove('swap');
  void pv.offsetWidth;
  pv.classList.add('swap');
  const doc = activeDoc();
  $('doc-title').value = doc ? doc.title : '';
  const isPdf = !!(doc && doc.kind === 'pdf');
  $('editor-pane').classList.toggle('hidden', isPdf);
  $('splitter').classList.toggle('hidden', isPdf);
  $('doc-title').readOnly = isPdf;
  $('btn-dup').disabled = isPdf;
  $('btn-open-external').classList.toggle('hidden', !isPdf);
  if (!isPdf) createEditor(doc ? doc.body : '');
  refreshDocList();
  refreshOutline();
  render();
  scheduleSave();
  if (doc && staleDocIds.has(doc.id)) {
    staleDocIds.delete(doc.id);
    promptExternalChange(doc);
  }
}

async function newDoc(title, body, targetDir) {
  if (!vaultPath) { $('vault-gate').classList.remove('hidden'); return null; }
  const a = activeDoc();
  const dir = targetDir || (a ? dirOf(a.file_path) : null) || vaultPath;
  const p = await window.api.createFile({ dir, base: sanitizeBase(title), content: body || '' });
  await rescanVault();
  const doc = docs.find((d) => d.file_path === p);
  if (doc) selectDoc(doc.id);
  return doc;
}

/* ================= modal (enlarge / save) ================= */
function openModal(svg) {
  modalSvg = svg;
  $('modal-body').innerHTML = svg;
  $('modal').classList.remove('hidden');
}
$('modal-close').addEventListener('click', () => $('modal').classList.add('hidden'));
$('modal-svg').addEventListener('click', async () => {
  await window.api.saveFile({
    defaultName: 'figure.svg',
    content: modalSvg,
    filters: [{ name: 'SVG', extensions: ['svg'] }]
  });
});
$('modal-png').addEventListener('click', async () => {
  const blob = new Blob([modalSvg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = (img.width || 800) * scale;
  canvas.height = (img.height || 600) * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  const pngBlob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  const buf = new Uint8Array(await pngBlob.arrayBuffer());
  await window.api.saveFile({
    defaultName: 'figure.png',
    content: Array.from(buf),
    binary: true,
    filters: [{ name: 'PNG', extensions: ['png'] }]
  });
});

/* ================= presentation ================= */
let presentIdx = 0;
function showPresent(i) {
  if (!currentSlides.length) return;
  presentIdx = Math.max(0, Math.min(i, currentSlides.length - 1));
  // theme css selectors are all scoped to `div.marpit > svg > ...`:
  // the wrapper must be rebuilt or no rule matches (black slide)
  $('present-stage').innerHTML = '<style>' + currentDeckCss + '</style><div class="marpit">' + currentSlides[presentIdx] + '</div>';
  const svg = $('present-stage').querySelector('svg');
  if (svg) {
    // re-hydrate mermaid inside presented slide clone is not needed: clone carries rendered svg
  }
  $('present-count').textContent = (presentIdx + 1) + ' / ' + currentSlides.length;
}
$('btn-present').addEventListener('click', async () => {
  await waitForMermaid($('preview'));
  currentSlides = collectSlides();
  if (!currentSlides.length) return;
  $('present').classList.remove('hidden');
  showPresent(0);
  $('present').requestFullscreen && $('present').requestFullscreen().catch(() => {});
});
function exitPresent() {
  $('present').classList.add('hidden');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
$('present-exit').addEventListener('click', exitPresent);
$('present-prev').addEventListener('click', () => showPresent(presentIdx - 1));
$('present-next').addEventListener('click', () => showPresent(presentIdx + 1));
document.addEventListener('keydown', (e) => {
  if ($('present').classList.contains('hidden')) return;
  if (e.key === 'ArrowRight' || e.key === ' ') showPresent(presentIdx + 1);
  if (e.key === 'ArrowLeft') showPresent(presentIdx - 1);
  if (e.key === 'Escape') exitPresent();
});

/* ================= PDF ================= */
function waitForMermaid(container) {
  return new Promise((resolve) => {
    let waited = 0;
    const iv = setInterval(() => {
      waited += 200;
      const loading = container.querySelectorAll('.mmd-loading').length;
      if (loading === 0 || waited > 12000) { clearInterval(iv); resolve(); }
    }, 200);
  });
}

$('btn-pdf').addEventListener('click', async () => {
  const doc = activeDoc();
  if (!doc) return;
  const btn = $('btn-pdf');
  if (btn.disabled) return;
  btn.disabled = true;
  const origLabel = btn.textContent;
  btn.textContent = '生成中...';
  try {
  await waitForMermaid($('preview'));
  const mode = effectiveMode(doc);
  const area = $('print-area');
  area.innerHTML = '';
  let opts;
  if (mode === 'marp') {
    const { fm } = parseFrontMatter(doc.body);
    const is43 = fm.size === '4:3';
    const slides = collectSlides();
    area.innerHTML = '<style>' + currentDeckCss + '</style>' + slides.map((s) =>
      `<div class="print-slide" style="width:280mm;height:${is43 ? '210mm' : '157.5mm'}"><div class="marpit">${s}</div></div>`).join('');
    opts = {
      landscape: true,
      pageSize: { width: 280000, height: is43 ? 210000 : 157500 },
      defaultName: (doc.title || 'slides') + '.pdf'
    };
  } else {
    const div = document.createElement('div');
    div.className = 'print-doc';
    div.innerHTML = $('preview').innerHTML;
    area.appendChild(div);
    opts = { landscape: false, pageSize: 'A4', defaultName: (doc.title || 'document') + '.pdf' };
  }
  document.body.classList.add('printing');
  await new Promise((r) => setTimeout(r, 350));
  try {
    const ok = await window.api.generatePdf(opts);
    if (ok) showToast('PDFを保存しました');
  } finally {
    document.body.classList.remove('printing');
    area.innerHTML = '';
  }
  } finally {
    btn.disabled = false;
    btn.textContent = origLabel;
  }
});

/* ================= toolbar wiring ================= */
$('btn-new').addEventListener('click', () => newDoc('無題', ''));
$('btn-dup').addEventListener('click', () => {
  const d = activeDoc();
  if (d) newDoc(d.title + ' のコピー', d.body, dirOf(d.file_path));
});
$('btn-del').addEventListener('click', async () => {
  const d = activeDoc();
  if (!d || !d.file_path) return;
  const idx = docs.indexOf(d);
  const title = d.title;
  activeId = null;
  await window.api.trashFile({ path: d.file_path });
  showToast('「' + title + '」をゴミ箱へ移動しました');
  await rescanVault();
  if (docs.length) selectDoc(docs[Math.min(idx, docs.length - 1)].id);
  else { createEditor(''); $('doc-title').value = ''; render(); refreshDocList(); }
});
$('doc-title').addEventListener('change', async () => {
  const d = activeDoc();
  if (!d || !d.file_path) return;
  const base = sanitizeBase($('doc-title').value.trim());
  if (base === d.title) { $('doc-title').value = d.title; return; }
  await flushSaves();
  const oldPath = d.file_path;
  const np = await window.api.renameFile({ path: oldPath, base });
  if (np !== oldPath) {
    if (overrides[oldPath]) { overrides[np] = overrides[oldPath]; delete overrides[oldPath]; }
    lastPath = np;
  }
  await rescanVault();
  const nd = docs.find((x) => x.file_path === np);
  if (nd) selectDoc(nd.id);
});
document.querySelectorAll('#mode-seg button').forEach((b) => {
  b.addEventListener('click', () => {
    const d = activeDoc();
    if (!d) return;
    d.mode_override = b.dataset.mode;
    if (d.file_path) overrides[d.file_path] = d.mode_override;
    render();
    scheduleSave();
  });
});
function applyFmChange(key, value) {
  const d = activeDoc();
  if (!d) return;
  const next = setFmValue(d.body, key, value);
  d.body = next;
  setEditorBody(next);
  scheduleRender();
  scheduleSave();
}
$('sel-theme').addEventListener('change', () => applyFmChange('theme', $('sel-theme').value));
$('sel-size').addEventListener('change', () => applyFmChange('size', $('sel-size').value));

$('btn-import').addEventListener('click', async () => {
  if (!vaultPath) return;
  const files = await window.api.openMd();
  if (!files.length) return;
  let targetPath = null;
  for (const f of files) {
    if (f.path && isInVault(f.path)) { targetPath = f.path; continue; }
    const a = activeDoc();
    const dir = (a ? dirOf(a.file_path) : null) || vaultPath;
    targetPath = await window.api.createFile({ dir, base: sanitizeBase(baseTitle(f.name)), content: f.body });
  }
  await rescanVault();
  const target = docs.find((d) => d.file_path === targetPath);
  if (target) selectDoc(target.id);
  showToast('Vaultへ取り込みました');
});
$('btn-export-md').addEventListener('click', async () => {
  const d = activeDoc();
  if (!d) return;
  const savedPath = await window.api.saveFile({
    defaultName: (d.title || 'document') + '.md',
    content: d.body,
    filters: [{ name: 'Markdown', extensions: ['md'] }]
  });
  if (savedPath) showToast('コピーを保存しました（Vault内の元文書はそのままです）');
});
$('btn-export-html').addEventListener('click', async () => {
  const d = activeDoc();
  if (!d) return;
  await waitForMermaid($('preview'));
  const mode = effectiveMode(d);
  let cssText = '';
  document.querySelectorAll('style').forEach((s) => { cssText += s.textContent + '\n'; });
  const html = '<!DOCTYPE html>\n<html lang="ja">\n<head>\n<meta charset="UTF-8">\n<title>' +
    DOMPurify.sanitize(d.title || 'document') + '</title>\n<style>\n' + cssText +
    '\nbody{font-family:"Noto Sans JP","Yu Gothic UI","Yu Gothic",sans-serif;max-width:900px;margin:24px auto;line-height:1.7;padding:0 16px;}\n</style>\n</head>\n<body>\n' +
    $('preview').innerHTML + '\n</body>\n</html>';
  const ok = await window.api.saveFile({
    defaultName: (d.title || 'document') + '.html',
    content: html,
    filters: [{ name: 'HTML', extensions: ['html'] }]
  });
  if (ok) showToast('HTMLファイルを保存しました');
});
$('btn-copy').addEventListener('click', async () => {
  const d = activeDoc();
  if (!d) return;
  const btn = $('btn-copy');
  try {
    await navigator.clipboard.writeText(d.body);
    setSaveStatus('本文をコピーしました');
    const orig = btn.textContent;
    btn.textContent = '✓ コピーしました';
    setTimeout(() => { btn.textContent = orig; }, 1200);
  }
  catch (e) { setSaveStatus('コピーに失敗しました'); }
});

$('sample-doc').addEventListener('click', () => newDoc('文書サンプル', SAMPLE_DOC));
$('sample-marp').addEventListener('click', () => newDoc('Marpサンプル', SAMPLE_MARP));
$('sample-blank').addEventListener('click', () => newDoc('無題', ''));

/* drag & drop .md / images */
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  const all = Array.from(e.dataTransfer.files || []);
  const mdFiles = all.filter((f) => /\.(md|markdown|txt)$/i.test(f.name));
  const imgFiles = all.filter((f) => /^image\//.test(f.type) || /\.(png|jpe?g|gif|webp)$/i.test(f.name));
  let targetPath = null;
  for (const f of mdFiles) {
    if (f.path && isInVault(f.path)) { targetPath = f.path; continue; }
    if (!vaultPath) continue;
    const text = await f.text();
    const a = activeDoc();
    const dir = (a ? dirOf(a.file_path) : null) || vaultPath;
    targetPath = await window.api.createFile({ dir, base: sanitizeBase(baseTitle(f.name)), content: text });
  }
  if (mdFiles.length && vaultPath) {
    await rescanVault();
    const target = docs.find((d) => d.file_path === targetPath);
    if (target) selectDoc(target.id);
  }
  for (const f of imgFiles) await insertImageFile(f);
});

/* ================= file linking / Ctrl+S / external changes / images / stats ================= */
const staleDocIds = new Set();

function showChoice(msg, labels) {
  return new Promise((resolve) => {
    $('choice-msg').textContent = msg;
    const box = $('choice-btns');
    box.innerHTML = '';
    labels.forEach((label, i) => {
      const b = document.createElement('button');
      b.textContent = label;
      if (i === 0) b.className = 'primary';
      b.addEventListener('click', () => { $('choice').classList.add('hidden'); resolve(i); });
      box.appendChild(b);
    });
    $('choice').classList.remove('hidden');
  });
}

async function saveWithCtrlS() {
  const doc = activeDoc();
  if (!doc || !doc.file_path) return;
  await flushSaves();
  showToast('保存しました：' + doc.file_path.split(/[\\/]/).pop());
}
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && !e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S')) {
    e.preventDefault();
    saveWithCtrlS();
  }
});

async function promptExternalChange(doc) {
  const choice = await showChoice('「' + doc.title + '」が外部で変更されました。どうしますか？',
    ['再読み込み', '自分の版で上書き', '触らない']);
  staleDocIds.delete(doc.id);
  if (choice === 0) {
    const body = await window.api.readFile({ path: doc.file_path });
    doc.body = body;
    doc.savedBody = body;
    doc.updated_at = Date.now();
    if (activeDoc() === doc) { setEditorBody(body); render(); }
    showToast('再読み込みしました');
  } else if (choice === 1) {
    await window.api.writeFile({ path: doc.file_path, content: doc.body });
    doc.savedBody = doc.body;
    showToast('自分の版で上書きしました');
  }
}
let rescanTimer = null;
window.api.onVaultChanged(({ path }) => {
  const doc = docs.find((d) => d.file_path === path);
  if (doc && doc.kind === 'pdf') {
    if (doc.id === activeId) render();
  } else if (doc) {
    if (doc.id === activeId) promptExternalChange(doc);
    else if (!staleDocIds.has(doc.id)) {
      staleDocIds.add(doc.id);
      showToast('「' + doc.title + '」が外部で変更されました');
    }
  }
  clearTimeout(rescanTimer);
  rescanTimer = setTimeout(() => rescanVault(), 400);
});

async function insertImageFile(file) {
  const doc = activeDoc();
  if (!doc || !editor) return;
  const buf = new Uint8Array(await file.arrayBuffer());
  let ext = ((file.name || '').match(/\.(\w+)$/) || [])[1] || (file.type.split('/')[1] || 'png');
  ext = ext.toLowerCase().replace('jpeg', 'jpg');
  const res = await window.api.saveImage({ docPath: doc.file_path || null, ext, bytes: Array.from(buf) });
  let insert;
  if (res.rel) {
    insert = '![](' + res.rel + ')';
  } else {
    insert = '![](' + res.url + ')';
    (doc.temp_images = doc.temp_images || []).push({ abs: res.abs, name: res.name, url: res.url });
    scheduleSave();
  }
  const sel = editor.state.selection.main;
  editor.dispatch({ changes: { from: sel.from, to: sel.to, insert }, selection: { anchor: sel.from + insert.length } });
  editor.focus();
  showToast('画像を挿入しました');
}
document.addEventListener('paste', (e) => {
  const img = Array.from((e.clipboardData || {}).files || []).find((f) => /^image\//.test(f.type));
  if (img) { e.preventDefault(); insertImageFile(img); }
});

function updateStats() {
  const el = $('doc-stats');
  const doc = activeDoc();
  if (!el || !doc) return;
  if (editor) {
    const sel = editor.state.selection.main;
    if (!sel.empty) {
      el.textContent = '選択 ' + editor.state.sliceDoc(sel.from, sel.to).replace(/\s/g, '').length + '文字';
      return;
    }
  }
  el.textContent = doc.body.replace(/\s/g, '').length + '文字 / ' + (doc.body ? doc.body.split(/\r?\n/).length : 0) + '行';
}

/* ================= font size (Ctrl+Shift+< / >) ================= */
let fontPx = parseInt(localStorage.getItem('md-font-px') || '14', 10) || 14;
function applyFontPx() {
  const cm = document.querySelector('#editor .cm-editor');
  if (cm) cm.style.fontSize = fontPx + 'px';
  const pv = $('preview');
  if (pv) pv.style.fontSize = fontPx + 'px';
  scheduleRender();
}
window.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey && e.shiftKey)) return;
  const dec = e.key === '<' || e.key === ',' || e.code === 'Comma';
  const inc = e.key === '>' || e.key === '.' || e.code === 'Period';
  if (!dec && !inc) return;
  e.preventDefault();
  fontPx = Math.min(26, Math.max(10, fontPx + (inc ? 1 : -1)));
  localStorage.setItem('md-font-px', String(fontPx));
  applyFontPx();
  showToast('文字サイズ ' + fontPx + 'px');
});

/* ================= fold buttons / marp zoom controls ================= */
$('btn-fold-all').addEventListener('click', () => { if (editor) foldAll(editor); });
$('btn-unfold-all').addEventListener('click', () => { if (editor) unfoldAll(editor); });
$('zoom-label').addEventListener('click', () => {
  if (previewMode() === 'document') {
    docZoom = 1;
    localStorage.setItem('md-doc-zoom', '1');
  } else {
    marpZoom = 1;
    localStorage.setItem('md-marp-zoom', '1');
  }
  applyMarpZoom();
});
/* ================= dropdown menus (normalized menu bar) ================= */
function closeMenus() {
  document.querySelectorAll('[data-menu].open').forEach((m) => m.classList.remove('open'));
}
document.querySelectorAll('[data-menu]').forEach((menu) => {
  const btn = menu.querySelector('.menu-btn');
  if (btn) btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const was = menu.classList.contains('open');
    closeMenus();
    if (!was) menu.classList.add('open');
  });
  menu.querySelectorAll('.menu-panel > button').forEach((b) =>
    b.addEventListener('click', () => closeMenus()));
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-menu]')) closeMenus();
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape') closeMenus(); });

$('btn-open-external').addEventListener('click', () => {
  const doc = activeDoc();
  if (doc && doc.kind === 'pdf') window.api.openExternal({ path: doc.file_path });
});

/* ================= mermaid font size control (toolbar) ================= */
function updateMmdLabel() {
  const el = $('mmd-offset');
  if (el) el.textContent = (mermaidOffset > 0 ? '+' : mermaidOffset < 0 ? '−' : '±') + Math.abs(mermaidOffset) + 'pt';
}
function setMermaidOffset(v) {
  mermaidOffset = Math.max(-10, Math.min(20, v));
  localStorage.setItem('md-mermaid-offset', String(mermaidOffset));
  updateMmdLabel();
  scheduleRender();
}
$('btn-mmd-minus').addEventListener('click', () => setMermaidOffset(mermaidOffset - 1));
$('btn-mmd-plus').addEventListener('click', () => setMermaidOffset(mermaidOffset + 1));
$('mmd-offset').addEventListener('click', () => setMermaidOffset(0));
updateMmdLabel();

/* ================= preview pan (Ctrl + right-drag, PowerPoint-style) ================= */
(function initPreviewPan() {
  const sc = $('preview-scroll');
  if (!sc) return;
  let pan = null;
  sc.addEventListener('mousedown', (e) => {
    if (!e.ctrlKey || e.button !== 2) return;
    e.preventDefault();
    pan = { x: e.clientX, y: e.clientY, sl: sc.scrollLeft, st: sc.scrollTop };
    sc.style.cursor = 'grabbing';
  });
  window.addEventListener('mousemove', (e) => {
    if (!pan) return;
    sc.scrollLeft = pan.sl - (e.clientX - pan.x);
    sc.scrollTop = pan.st - (e.clientY - pan.y);
  });
  window.addEventListener('mouseup', () => {
    if (!pan) return;
    pan = null;
    sc.style.cursor = '';
  });
  sc.addEventListener('contextmenu', (e) => { if (e.ctrlKey) e.preventDefault(); });
})();

$('preview-scroll').addEventListener('wheel', (e) => {
  if (!e.ctrlKey) return;
  const mode = previewMode();
  if (mode !== 'marp' && mode !== 'document') return;
  e.preventDefault();
  const f = e.deltaY < 0 ? 1.1 : 1 / 1.1;
  if (mode === 'marp') {
    marpZoom = Math.min(3, Math.max(0.4, marpZoom * f));
    localStorage.setItem('md-marp-zoom', String(marpZoom));
  } else {
    docZoom = Math.min(3, Math.max(0.4, docZoom * f));
    localStorage.setItem('md-doc-zoom', String(docZoom));
  }
  applyMarpZoom();
}, { passive: false });

/* ================= splitter (editor/preview divider drag) ================= */
(function initSplitter() {
  const splitter = $('splitter');
  const editorPane = $('editor-pane');
  const panes = $('panes');
  if (!splitter || !editorPane || !panes) return;
  const saved = parseFloat(localStorage.getItem('md-split') || '');
  if (saved > 0.15 && saved < 0.85) editorPane.style.width = (saved * 100) + '%';
  let dragging = false;
  splitter.addEventListener('mousedown', (e) => {
    dragging = true;
    e.preventDefault();
    document.body.style.cursor = 'col-resize';
  });
  window.addEventListener('mousemove', (e) => {
    if (!dragging) return;
    const r = panes.getBoundingClientRect();
    let ratio = (e.clientX - r.left) / r.width;
    ratio = Math.max(0.15, Math.min(0.85, ratio));
    editorPane.style.width = (ratio * 100) + '%';
  });
  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    document.body.style.cursor = '';
    const r = panes.getBoundingClientRect();
    localStorage.setItem('md-split', String(editorPane.getBoundingClientRect().width / r.width));
  });
})();

/* ================= init (vault) ================= */
async function startVault() {
  $('vault-name').textContent = vaultPath.split(/[\\/]/).filter(Boolean).pop() || vaultPath;
  $('vault-name').title = vaultPath;
  $('vault-gate').classList.add('hidden');
  await window.api.watchVault({ root: vaultPath });
  await rescanVault();
  if (pendingLegacy && pendingLegacy.length) {
    const legacy = pendingLegacy;
    pendingLegacy = null;
    for (const d of legacy) {
      await window.api.createFile({ dir: vaultPath, base: sanitizeBase(d.title || '無題'), content: d.body || '' });
    }
    showToast('既存の文書 ' + legacy.length + ' 件をVaultへ移行しました');
    await rescanVault();
  }
  const target = docs.find((d) => d.file_path === lastPath) || docs[0];
  if (target) selectDoc(target.id);
  else { createEditor(''); refreshDocList(); render(); }
  saveSettings();
}

$('btn-pick-vault').addEventListener('click', async () => {
  const p = await window.api.pickVault();
  if (!p) return;
  vaultPath = p;
  await startVault();
});
$('btn-vault').addEventListener('click', async () => {
  const p = await window.api.pickVault();
  if (!p || p === vaultPath) return;
  vaultPath = p;
  activeId = null;
  docs = [];
  await startVault();
});

(async function init() {
  $('lib-versions').textContent = 'Mermaid 13.x / Marp Core 4.x / CodeMirror 6';
  const saved = await window.api.loadDocs();
  if (saved && Array.isArray(saved.docs)) pendingLegacy = saved.docs.length ? saved.docs : null;
  if (saved && saved.vault) {
    vaultPath = saved.vault;
    overrides = saved.overrides || {};
    lastPath = saved.lastPath || null;
    openTabs = Array.isArray(saved.openTabs) ? saved.openTabs : [];
  }
  if (!vaultPath) {
    $('vault-gate').classList.remove('hidden');
    return;
  }
  await startVault();
})();
