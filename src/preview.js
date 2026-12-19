/* Preview rendering (document / Marp / PDF) */
import DOMPurify from 'dompurify';
import { hydrateMermaid } from './diagrams.js';
import { $ } from './dom.js';
import { updateStats } from './editor.js';
import { effectiveMode, parseFrontMatter } from './front-matter.js';
import { fixupImages, md } from './markdown.js';
import { THEME_NAMES, marp } from './marp-themes.js';
import { toFileUrl } from './paths.js';
import { activeDoc, state } from './state.js';
import { applyMarpZoom } from './zoom.js';

let renderTimer = null;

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
  const frame = document.createElement('iframe');
  frame.className = 'pdf-frame';
  frame.src = toFileUrl(doc.file_path);
  pv.appendChild(frame);
}

export function render() {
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

export function scheduleRender() {
  clearTimeout(renderTimer);
  renderTimer = setTimeout(render, 300);
}
