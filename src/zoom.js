/* Preview zoom and pan */
import { $ } from './dom.js';
import { effectiveMode } from './front-matter.js';
import { activeDoc, state } from './state.js';

function previewMode() {
  const d = activeDoc();
  if (!d || d.kind === 'pdf') return null;
  return effectiveMode(d);
}
export function applyMarpZoom() {
  const mode = previewMode();
  const z = mode === 'marp' ? state.marpZoom : mode === 'document' ? state.docZoom : 1;
  const lbl = $('zoom-label');
  if (lbl) lbl.textContent = Math.round(z * 100) + '%';
  const pv = $('preview');
  if (!pv) return;
  if (mode === 'document') {
    // plain HTML content scales fine with CSS zoom (unlike the Marp deck)
    pv.style.zoom = String(state.docZoom);
    return;
  }
  pv.style.zoom = '';
  if (mode !== 'marp') return;
  // CSS zoom on .marpit did not scale the slides: the deck CSS sizes each slide
  // svg in vw/vh, so size every slide explicitly in px instead (PowerPoint-like).
  const base = pv.clientWidth;
  if (!base) return;
  pv.querySelectorAll('.marpit > svg').forEach((svg) => {
    svg.style.width = Math.round(base * state.marpZoom) + 'px';
    svg.style.height = 'auto';
    svg.style.maxWidth = 'none';
  });
}
window.addEventListener('resize', () => applyMarpZoom());

$('zoom-label').addEventListener('click', () => {
  if (previewMode() === 'document') {
    state.docZoom = 1;
    localStorage.setItem('md-doc-zoom', '1');
  } else {
    state.marpZoom = 1;
    localStorage.setItem('md-marp-zoom', '1');
  }
  applyMarpZoom();
});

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
    state.marpZoom = Math.min(3, Math.max(0.4, state.marpZoom * f));
    localStorage.setItem('md-marp-zoom', String(state.marpZoom));
  } else {
    state.docZoom = Math.min(3, Math.max(0.4, state.docZoom * f));
    localStorage.setItem('md-doc-zoom', String(state.docZoom));
  }
  applyMarpZoom();
}, { passive: false });
