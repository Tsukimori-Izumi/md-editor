import './style.css';
import 'highlight.js/styles/github.css';
import { basicSetup } from 'codemirror';
import { EditorView, keymap } from '@codemirror/view';
import { indentWithTab } from '@codemirror/commands';
import { EditorState } from '@codemirror/state';
import { markdown } from '@codemirror/lang-markdown';
import { foldAll, unfoldAll } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';
import hljs from 'highlight.js';
import DOMPurify from 'dompurify';
import mermaid from 'mermaid';
import { Marp } from '@marp-team/marp-core';

mermaid.initialize({ startOnLoad: false, theme: 'default', securityLevel: 'loose', fontFamily: '"Noto Sans JP","Yu Gothic UI","Yu Gothic",sans-serif' });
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

function scheduleSave() {
  setSaveStatus('保存中...');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    await window.api.saveDocs({ docs, activeId });
    const now = new Date();
    setSaveStatus('保存済み ' + now.toTimeString().slice(0, 8));
  }, 1000);
}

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
function renderMermaid(el, code) {
  const id = 'mmd-' + (++mmdSeq);
  const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error('描画が10秒を超えました')), 10000));
  Promise.race([mermaid.render(id, code), timeout]).then(({ svg }) => {
    el.innerHTML = svg;
    el.dataset.svg = svg;
    el.querySelector('svg').addEventListener('click', () => openModal(svg));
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
    btn.addEventListener('click', () => { el.innerHTML = '<div class="mmd-loading">図を描画中...</div>'; renderMermaid(el, code); });
    box.appendChild(btn);
    el.appendChild(box);
  });
}

function hydrateMermaid(container, blocks) {
  container.querySelectorAll('.mermaid-block').forEach((el) => {
    const code = blocks[Number(el.dataset.idx)];
    if (code != null) renderMermaid(el, code);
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
  hydrateMermaid(preview, env.mermaidBlocks);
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
  currentDeckCss = css;
  // sanitize each section's innerHTML, then rebuild (DOMPurify drops foreignObject contents)
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  parsed.querySelectorAll('section').forEach((sec) => {
    sec.innerHTML = DOMPurify.sanitize(sec.innerHTML);
  });
  let deckHtml = parsed.body.innerHTML;
  deckHtml = deckHtml.replace(/<p>\s*MDEXEMERMAID(\d+)\s*<\/p>/g,
    (_m, i) => `<div class="mermaid-block" data-idx="${i}"><div class="mmd-loading">図を描画中...</div></div>`);
  const preview = $('preview');
  preview.innerHTML = '<style>' + css + '</style>' + deckHtml;
  fixupImages(preview, doc);
  hydrateMermaid(preview, blocks);
  applyMarpZoom();
}

/* ================= marp zoom (Ctrl+wheel) ================= */
let marpZoom = parseFloat(localStorage.getItem('md-marp-zoom') || '1') || 1;
function applyMarpZoom() {
  const mp = $('preview').querySelector('.marpit');
  if (mp) mp.style.zoom = String(marpZoom);
  const lbl = $('zoom-label');
  if (lbl) lbl.textContent = Math.round(marpZoom * 100) + '%';
}

// slides must be collected at use time (after async mermaid rendering finished)
function collectSlides() {
  return Array.from($('preview').querySelectorAll('.marpit > svg')).map((s) => s.outerHTML);
}

/* ================= render dispatch ================= */
function render() {
  const doc = activeDoc();
  if (!doc) { $('preview').innerHTML = ''; return; }
  const mode = effectiveMode(doc);
  $('preview-pane').dataset.mode = mode;
  $('zoom-label').style.visibility = mode === 'marp' ? 'visible' : 'hidden';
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
        markdown({ codeLanguages: languages }),
        EditorView.lineWrapping,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            const doc = activeDoc();
            if (doc) {
              doc.body = u.state.doc.toString();
              doc.updated_at = Date.now();
              scheduleRender();
              scheduleSave();
            }
          }
          if (u.selectionSet) {
            updateStats();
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

/* ================= doc list UI ================= */
function refreshDocList() {
  const list = $('doc-list');
  list.innerHTML = '';
  [...docs].sort((a, b) => b.updated_at - a.updated_at).forEach((d) => {
    const el = document.createElement('div');
    el.className = 'doc-item' + (d.id === activeId ? ' active' : '');
    const t = document.createElement('div');
    t.className = 't';
    t.textContent = (d.title || '無題') + (d.file_path ? ' ●' : '');
    if (d.file_path) t.title = d.file_path;
    const dt = document.createElement('div');
    dt.className = 'd';
    dt.textContent = new Date(d.updated_at).toLocaleString('ja-JP');
    el.appendChild(t);
    el.appendChild(dt);
    el.addEventListener('click', () => selectDoc(d.id));
    list.appendChild(el);
  });
}

function selectDoc(id) {
  activeId = id;
  const pv = $('preview-scroll');
  pv.classList.remove('swap');
  void pv.offsetWidth;
  pv.classList.add('swap');
  const doc = activeDoc();
  $('doc-title').value = doc ? doc.title : '';
  createEditor(doc ? doc.body : '');
  refreshDocList();
  render();
  scheduleSave();
  if (doc && staleDocIds.has(doc.id)) {
    staleDocIds.delete(doc.id);
    promptExternalChange(doc);
  }
}

function newDoc(title, body, filePath) {
  const doc = { id: uid(), title, body, mode_override: 'auto', updated_at: Date.now(), file_path: filePath || null, temp_images: [] };
  docs.push(doc);
  selectDoc(doc.id);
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
  if (d) newDoc(d.title + ' のコピー', d.body);
});
let undoTimer = null;
let pendingDelete = null;
function finalizePendingDelete() {
  if (!pendingDelete) return;
  if (pendingDelete.doc.file_path) window.api.watchClear({ path: pendingDelete.doc.file_path });
  pendingDelete = null;
  clearTimeout(undoTimer);
  $('undo-bar').classList.add('hidden');
}
$('btn-del').addEventListener('click', () => {
  const d = activeDoc();
  if (!d) return;
  finalizePendingDelete();
  const idx = docs.indexOf(d);
  docs = docs.filter((x) => x.id !== d.id);
  pendingDelete = { doc: d, index: idx };
  if (docs.length === 0) newDoc('無題', '');
  else selectDoc(docs[Math.min(idx, docs.length - 1)].id);
  scheduleSave();
  $('undo-msg').textContent = '「' + (d.title || '無題') + '」を削除しました';
  $('undo-bar').classList.remove('hidden');
  undoTimer = setTimeout(finalizePendingDelete, 8000);
});
$('undo-btn').addEventListener('click', () => {
  if (!pendingDelete) return;
  const { doc, index } = pendingDelete;
  pendingDelete = null;
  clearTimeout(undoTimer);
  $('undo-bar').classList.add('hidden');
  docs.splice(Math.min(index, docs.length), 0, doc);
  selectDoc(doc.id);
  scheduleSave();
});
$('doc-title').addEventListener('input', () => {
  const d = activeDoc();
  if (d) { d.title = $('doc-title').value; d.updated_at = Date.now(); refreshDocList(); scheduleSave(); }
});
document.querySelectorAll('#mode-seg button').forEach((b) => {
  b.addEventListener('click', () => {
    const d = activeDoc();
    if (!d) return;
    d.mode_override = b.dataset.mode;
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
  const files = await window.api.openMd();
  files.forEach((f) => {
    const title = f.name.replace(/\.(md|markdown|txt)$/i, '');
    docs.push({ id: uid(), title, body: f.body, mode_override: 'auto', updated_at: Date.now(), file_path: f.path || null, temp_images: [] });
    if (f.path) window.api.watchSet({ path: f.path, content: f.body });
  });
  if (files.length) selectDoc(docs[docs.length - 1].id);
  scheduleSave();
});
$('btn-export-md').addEventListener('click', async () => {
  const d = activeDoc();
  if (!d) return;
  const savedPath = await window.api.saveFile({
    defaultName: (d.title || 'document') + '.md',
    content: d.body,
    filters: [{ name: 'Markdown', extensions: ['md'] }]
  });
  if (savedPath) {
    showToast('Markdownファイルを保存しました');
    if (savedPath !== d.file_path) await linkDoc(d, savedPath);
  }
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
  for (const f of mdFiles) {
    const text = await f.text();
    docs.push({ id: uid(), title: f.name.replace(/\.(md|markdown|txt)$/i, ''), body: text, mode_override: 'auto', updated_at: Date.now(), file_path: f.path || null, temp_images: [] });
    if (f.path) window.api.watchSet({ path: f.path, content: text });
  }
  if (mdFiles.length) { selectDoc(docs[docs.length - 1].id); scheduleSave(); }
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

async function linkDoc(doc, filePath) {
  doc.file_path = filePath;
  if (doc.temp_images && doc.temp_images.length) {
    const items = doc.temp_images.filter((t) => doc.body.includes(t.url));
    if (items.length) {
      const map = await window.api.moveTempImages({ docPath: filePath, items });
      items.forEach((t) => { if (map[t.abs]) doc.body = doc.body.split(t.url).join(map[t.abs]); });
      doc.temp_images = doc.temp_images.filter((t) => !map[t.abs]);
      if (activeDoc() === doc) { setEditorBody(doc.body); render(); }
    }
  }
  await window.api.watchSet({ path: filePath, content: doc.body });
  refreshDocList();
  scheduleSave();
}

async function saveWithCtrlS() {
  const doc = activeDoc();
  if (!doc) return;
  if (doc.file_path) {
    await window.api.writeFile({ path: doc.file_path, content: doc.body });
    showToast('保存しました：' + doc.file_path.split(/[\\/]/).pop());
  } else {
    const savedPath = await window.api.saveFile({
      defaultName: (doc.title || 'document') + '.md',
      content: doc.body,
      filters: [{ name: 'Markdown', extensions: ['md'] }]
    });
    if (savedPath) {
      await linkDoc(doc, savedPath);
      showToast('保存してファイルと紐づけました');
    }
  }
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
  if (choice === 0) {
    const body = await window.api.readFile({ path: doc.file_path });
    doc.body = body;
    doc.updated_at = Date.now();
    if (activeDoc() === doc) { setEditorBody(body); render(); }
    scheduleSave();
    showToast('再読み込みしました');
  } else if (choice === 1) {
    await window.api.writeFile({ path: doc.file_path, content: doc.body });
    showToast('自分の版で上書きしました');
  }
}
window.api.onFileChanged(({ path }) => {
  const doc = docs.find((d) => d.file_path === path);
  if (!doc) return;
  if (doc.id === activeId) promptExternalChange(doc);
  else {
    staleDocIds.add(doc.id);
    showToast('「' + doc.title + '」が外部で変更されました');
  }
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
  marpZoom = 1;
  localStorage.setItem('md-marp-zoom', '1');
  applyMarpZoom();
});
$('preview-scroll').addEventListener('wheel', (e) => {
  if (!e.ctrlKey) return;
  const doc = activeDoc();
  if (!doc || effectiveMode(doc) !== 'marp') return;
  e.preventDefault();
  marpZoom = Math.min(3, Math.max(0.4, marpZoom * (e.deltaY < 0 ? 1.1 : 1 / 1.1)));
  localStorage.setItem('md-marp-zoom', String(marpZoom));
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

/* ================= init ================= */
(async function init() {
  $('lib-versions').textContent = 'Mermaid 12.x / Marp Core 4.x / CodeMirror 6';
  const saved = await window.api.loadDocs();
  if (saved && Array.isArray(saved.docs) && saved.docs.length) {
    docs = saved.docs;
    docs.forEach((d) => {
      if (d.file_path) window.api.watchSet({ path: d.file_path, content: d.body });
    });
    activeId = saved.activeId && docs.some((d) => d.id === saved.activeId) ? saved.activeId : docs[0].id;
    const doc = activeDoc();
    $('doc-title').value = doc ? doc.title : '';
    createEditor(doc ? doc.body : '');
    refreshDocList();
    render();
  } else {
    docs = [];
    newDoc('文書サンプル', SAMPLE_DOC);
  }
})();
