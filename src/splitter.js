/* Editor / preview divider drag */
import { $ } from './dom.js';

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
