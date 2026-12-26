/* Mermaid rendering and diagram font size control */
import DOMPurify from 'dompurify';
import { $ } from './dom.js';
import { openModal } from './modal.js';
import { scheduleRender } from './preview.js';
import { previewFontPx, state } from './state.js';

const MERMAID_BASE = { startOnLoad: false, theme: 'default', securityLevel: 'loose', fontFamily: '"Noto Sans JP","Yu Gothic UI","Yu Gothic",sans-serif' };

// Mermaid is large: load it when the first diagram appears, not at startup
let mermaidLoad = null;
function loadMermaid() {
  if (!mermaidLoad) {
    mermaidLoad = import('mermaid').then(({ default: mermaid }) => { mermaid.initialize(MERMAID_BASE); return mermaid; });
    mermaidLoad.catch(() => { mermaidLoad = null; }); // let 再試行 load it again
  }
  return mermaidLoad;
}
let wantedFontPx = 0;
let mermaidFontPx = 0;

function syncMermaidFont(mermaid) {
  // diagrams render their text at the surrounding text size:
  // document mode = preview font size, Marp mode = the slide theme's base size.
  // Mermaid 13 needs BOTH fontSize and themeVariables.fontSize, or some diagram
  // types keep the default size (found via the Space build, 2026-12-19).
  const px = wantedFontPx;
  if (px && mermaidFontPx !== px) {
    mermaidFontPx = px;
    mermaid.initialize(Object.assign({}, MERMAID_BASE, {
      fontSize: px,
      themeVariables: { fontSize: px + 'px' },
      // gantt ignores the global fontSize: it has its own (default 11),
      // so drive it from the same control or gantt text never changes
      gantt: { fontSize: px }
    }));
  }
}
function slideFontPx() {
  const m = /section\s*\{[^}]*?font-size:\s*([\d.]+)px/.exec(state.currentDeckCss || '');
  return m ? Math.round(parseFloat(m[1])) : 30;
}

let mmdSeq = 0;
function renderMermaid(el, code, natural) {
  const id = 'mmd-' + (++mmdSeq);
  let timer = null;
  loadMermaid().then((mermaid) => {
    if (!el.isConnected) return null; // replaced by a newer render while loading
    syncMermaidFont(mermaid);
    const timeout = new Promise((_, rej) => { timer = setTimeout(() => rej(new Error('描画が10秒を超えました')), 10000); });
    return Promise.race([mermaid.render(id, code), timeout]);
  }).then((result) => {
    if (!result) return;
    const { svg } = result;
    el.innerHTML = svg;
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
  }).finally(() => clearTimeout(timer));
}

export function hydrateMermaid(container, blocks, mode) {
  // mode: 'doc' (text = body size) | 'marp' (text = slide base size); both pin natural width
  // plus the user's manual offset from the toolbar control (persisted)
  if (mode === 'doc' || mode === 'marp') {
    const base = mode === 'doc' ? previewFontPx() : Math.max(8, slideFontPx() - 2); // marp: slide standard −2pt (user, 2026-12-19)
    wantedFontPx = Math.max(6, base + state.mermaidOffset);
  }
  container.querySelectorAll('.mermaid-block').forEach((el) => {
    const code = blocks[Number(el.dataset.idx)];
    if (code != null) renderMermaid(el, code, !!mode);
  });
}

export function waitForMermaid(container) {
  return new Promise((resolve) => {
    let waited = 0;
    const iv = setInterval(() => {
      waited += 200;
      const loading = container.querySelectorAll('.mmd-loading').length;
      if (loading === 0 || waited > 12000) { clearInterval(iv); resolve(); }
    }, 200);
  });
}

/* ================= mermaid font size control (toolbar) ================= */
function updateMmdLabel() {
  const el = $('mmd-offset');
  if (el) el.textContent = (state.mermaidOffset > 0 ? '+' : state.mermaidOffset < 0 ? '−' : '±') + Math.abs(state.mermaidOffset) + 'pt';
}
function setMermaidOffset(v) {
  state.mermaidOffset = Math.max(-10, Math.min(20, v));
  localStorage.setItem('md-mermaid-offset', String(state.mermaidOffset));
  updateMmdLabel();
  scheduleRender();
}
$('btn-mmd-minus').addEventListener('click', () => setMermaidOffset(state.mermaidOffset - 1));
$('btn-mmd-plus').addEventListener('click', () => setMermaidOffset(state.mermaidOffset + 1));
$('mmd-offset').addEventListener('click', () => setMermaidOffset(0));
updateMmdLabel();
