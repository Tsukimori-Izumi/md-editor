/* Preview rendering (document / Marp / PDF) */
import DOMPurify from 'dompurify';
import { hydrateMermaid } from './diagrams.js';
import { $ } from './dom.js';
import { updateStats } from './editor.js';
import { effectiveMode, parseFrontMatter } from './front-matter.js';
import { fixupImages, loadHighlighter, md, needsHighlighter } from './markdown.js';
import { THEME_NAMES, loadMarp, marp } from './marp-themes.js';
import { toFileUrl } from './paths.js';
import { attachPdfView } from './pdf-find.js';
import { activeDoc, state } from './state.js';
import { applyMarpZoom } from './zoom.js';

let renderTimer = null;
let renderSeq = 0; // a render that had to wait for a library is dropped once a newer one starts
let rendered = Promise.resolve();

// resolves when the preview shows the latest render (diagrams: see waitForMermaid)
export async function waitForPreview() {
  let current;
  do {
    current = rendered;
    await current.catch(() => {});
  } while (current !== rendered);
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
  state.currentSlides = [];
  state.currentDeckCss = '';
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
  state.currentDeckCss = css + '\nsection{justify-content:flex-start;}';
  // sanitize each section's innerHTML, then rebuild (DOMPurify drops foreignObject contents)
  const parsed = new DOMParser().parseFromString(html, 'text/html');
  parsed.querySelectorAll('section').forEach((sec) => {
    sec.innerHTML = DOMPurify.sanitize(sec.innerHTML);
  });
  let deckHtml = parsed.body.innerHTML;
  deckHtml = deckHtml.replace(/<p>\s*MDEXEMERMAID(\d+)\s*<\/p>/g,
    (_m, i) => `<div class="mermaid-block" data-idx="${i}"><div class="mmd-loading">図を描画中...</div></div>`);
  const preview = $('preview');
  preview.innerHTML = '<style>' + state.currentDeckCss + '</style>' + deckHtml;
  fixupImages(preview, doc);
  hydrateMermaid(preview, blocks, 'marp');
  applyMarpZoom();
}

// slides must be collected at use time (after async mermaid rendering finished)
export function collectSlides() {
  return Array.from($('preview').querySelectorAll('.marpit > svg')).map((s) => s.outerHTML);
}

function renderPdf(doc) {
  const pv = $('preview');
  pv.classList.add('pdf-view');
  pv.innerHTML = '';
  const frame = document.createElement('webview');
  frame.className = 'pdf-frame';
  frame.setAttribute('allowpopups', ''); // links go through main's window-open handler
  frame.src = toFileUrl(doc.file_path);
  attachPdfView(frame);
  pv.appendChild(frame);
}

function setMarpControls(isMarp) {
  $('marp-opts').classList.toggle('hidden', !isMarp);
  $('btn-present').classList.toggle('hidden', !isMarp);
  $('fmt-slide').classList.toggle('hidden', !isMarp);
  // one main action at a time: presenting for slides, PDF for documents
  $('btn-pdf').classList.toggle('primary', !isMarp);
}

export function render() {
  const seq = ++renderSeq;
  rendered = Promise.resolve();
  const doc = activeDoc();
  if (!doc || doc.kind !== 'pdf') attachPdfView(null);
  if (!doc) { $('preview').innerHTML = ''; $('preview').classList.remove('pdf-view'); return; }
  if (doc.kind === 'pdf') {
    $('preview-pane').dataset.mode = 'pdf';
    $('zoom-label').style.visibility = 'hidden';
    $('effective-mode').textContent = 'PDF';
    setMarpControls(false);
    renderPdf(doc);
    updateStats();
    return;
  }
  $('preview').classList.remove('pdf-view');
  const mode = effectiveMode(doc);
  $('preview-pane').dataset.mode = mode;
  $('zoom-label').style.visibility = 'visible';
  $('effective-mode').textContent = (mode === 'marp' ? 'Marp' : '文書') +
    (doc.mode_override === 'auto' ? '（自動）' : '（手動）');
  setMarpControls(mode === 'marp');
  document.querySelectorAll('#mode-seg button').forEach((b) =>
    b.classList.toggle('on', b.dataset.mode === doc.mode_override));
  if (mode === 'marp') {
    const { fm } = parseFrontMatter(doc.body);
    $('sel-theme').value = THEME_NAMES.includes(fm.theme) ? fm.theme : 'default';
    $('sel-size').value = fm.size === '4:3' ? '4:3' : '16:9';
  }
  updateStats();
  const paint = () => {
    if (seq !== renderSeq) return;
    if (mode === 'marp') renderMarp(doc);
    else renderDocument(doc);
    applyMarpZoom();
  };
  let loading = null;
  if (mode === 'marp') { if (!marp) loading = loadMarp(); }
  else if (needsHighlighter(doc.body)) loading = loadHighlighter();
  if (!loading) { paint(); return; }
  $('preview').innerHTML = '';
  rendered = loading.then(paint, (err) => {
    console.error(err);
    if (seq === renderSeq) $('preview').textContent = 'プレビューに必要な部品を読み込めませんでした。アプリを起動し直してください。';
  });
}

export function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 300);
}
