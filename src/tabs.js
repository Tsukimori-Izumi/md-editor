/* Open-document tabs */
import { $, rebuildKeepingFocus } from './dom.js';
import { createEditor } from './editor.js';
import { render } from './preview.js';
import { state } from './state.js';
import { saveSettings } from './storage.js';
import { refreshDocList, selectDoc } from './vault.js';

export function renderTabs() {
  const bar = $('tabbar');
  if (!bar) return;
  rebuildKeepingFocus(bar, () => state.openTabs.forEach((p) => {
    const d = state.docs.find((x) => x.file_path === p);
    if (!d) return;
    const tab = document.createElement('div');
    tab.className = 'tab' + (d.id === state.activeId ? ' active' : '');
    const label = document.createElement('button');
    label.className = 'tab-label';
    label.dataset.key = p;
    if (d.id === state.activeId) label.setAttribute('aria-current', 'page');
    label.textContent = d.title || '無題';
    label.title = p;
    const close = document.createElement('button');
    close.className = 'tab-close';
    close.textContent = '×';
    close.title = 'タブを閉じる（ファイルは残ります）';
    close.setAttribute('aria-label', '「' + (d.title || '無題') + '」のタブを閉じる');
    close.addEventListener('click', (e) => { e.stopPropagation(); closeTab(p); });
    tab.appendChild(label);
    tab.appendChild(close);
    tab.addEventListener('click', () => selectDoc(d.id));
    tab.addEventListener('auxclick', (e) => { if (e.button === 1) closeTab(p); });
    bar.appendChild(tab);
  }));
}

function closeTab(p) {
  const idx = state.openTabs.indexOf(p);
  if (idx < 0) return;
  state.openTabs = state.openTabs.filter((x) => x !== p);
  const d = state.docs.find((x) => x.file_path === p);
  if (d && d.id === state.activeId) {
    state.activeId = null;
    const nextPath = state.openTabs[Math.min(idx, state.openTabs.length - 1)];
    const nd = nextPath ? state.docs.find((x) => x.file_path === nextPath) : null;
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
