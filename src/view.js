/* Layout switch (edit / split / preview) and focus mode */
import { $ } from './dom.js';
import { activeDoc, state } from './state.js';
import { showToast } from './ui.js';
import { applyMarpZoom } from './zoom.js';

const VIEWS = ['edit', 'split', 'preview'];
const viewButtons = document.querySelectorAll('#view-seg button');

// pane widths changed: slides are sized in px and CodeMirror caches its layout
function relayout() {
  applyMarpZoom();
  if (state.editor) state.editor.requestMeasure();
}

function setView(view) {
  $('panes').dataset.view = view;
  viewButtons.forEach((b) => {
    b.classList.toggle('on', b.dataset.view === view);
    b.setAttribute('aria-pressed', String(b.dataset.view === view));
  });
  localStorage.setItem('md-view', view);
  relayout();
}
viewButtons.forEach((b) => b.addEventListener('click', () => setView(b.dataset.view)));

function setFocusMode(on) {
  document.body.classList.toggle('focus', on);
  relayout();
  if (state.editor) state.editor.focus();
}
$('btn-focus').addEventListener('click', () => {
  const doc = activeDoc();
  if (!doc || doc.kind === 'pdf') { showToast('編集できる文書を開いてください'); return; }
  setFocusMode(true);
});
$('btn-focus-exit').addEventListener('click', () => setFocusMode(false));
document.addEventListener('keydown', (e) => {
  // Esc that cancels IME input or closes the editor's search panel must not leave focus mode
  if (e.key !== 'Escape' || e.isComposing || e.defaultPrevented) return;
  if (document.body.classList.contains('focus')) setFocusMode(false);
});

const savedView = localStorage.getItem('md-view');
setView(VIEWS.includes(savedView) ? savedView : 'split');
