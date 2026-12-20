/* Keyboard shortcuts of the format bar, the palette and the menus */
import { openSearchPanel } from '@codemirror/search';
import { $ } from './dom.js';
import { ACTIONS, canFormat, canRun, runAction } from './format.js';
import { openPalette } from './palette.js';
import { openFind } from './pdf-find.js';
import { activeDoc, state } from './state.js';
import { setView } from './view.js';

const byKey = new Map(Object.keys(ACTIONS).filter((id) => ACTIONS[id].key).map((id) => [ACTIONS[id].key, id]));
const isCovered = () => !!document.querySelector('dialog[open]') ||
  ['modal', 'choice', 'vault-gate', 'present'].some((id) => !$(id).classList.contains('hidden'));

function findInDoc() {
  const doc = activeDoc();
  if (!doc) return;
  if (doc.kind === 'pdf') { openFind(); return; }
  if (!canFormat()) setView('split'); // the matches are shown in the editor
  openSearchPanel(state.editor);
}
$('btn-find').addEventListener('click', findInDoc);

const APP_KEYS = {
  'C-KeyP': openPalette,
  'C-KeyN': () => $('btn-new').click(),
  'C-KeyO': () => $('btn-import').click(),
  '-F11': () => $(document.body.classList.contains('focus') ? 'btn-focus-exit' : 'btn-focus').click()
};

// capture phase: these win over CodeMirror's own bindings (Ctrl+Enter)
window.addEventListener('keydown', (e) => {
  if (e.isComposing || e.altKey || e.metaKey) return;
  const key = (e.ctrlKey ? 'C' : '') + (e.shiftKey ? 'S' : '') + '-' + e.code;
  const inEditor = !!e.target.closest?.('.cm-content');
  const inField = !inEditor && !!e.target.closest?.('input, select, textarea');
  let run = APP_KEYS[key];
  if (key === 'C-KeyF' && !inEditor && activeDoc()?.kind !== 'pdf') run = findInDoc; // elsewhere: CodeMirror, pdf-find.js
  const id = byKey.get(key);
  if (!run && id && !inField && canRun(id)) run = () => runAction(id);
  if (!run) return;
  if (isCovered()) { if (APP_KEYS[key]) e.preventDefault(); return; }
  e.preventDefault();
  e.stopPropagation();
  if (!e.repeat) run();
}, true);

window.api.onPdfKey(({ key }) => { if (key === 'palette' && !isCovered()) openPalette(); });
