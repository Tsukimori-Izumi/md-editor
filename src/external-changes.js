/* Handling of files changed outside the app */
import { setEditorBody } from './editor.js';
import { render } from './preview.js';
import { activeDoc, state } from './state.js';
import { showChoice, showToast } from './ui.js';
import { rescanVault, staleDocIds } from './vault.js';

export async function promptExternalChange(doc) {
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
  const doc = state.docs.find((d) => d.file_path === path);
  if (doc && doc.kind === 'pdf') {
    if (doc.id === state.activeId) render();
  } else if (doc) {
    if (doc.id === state.activeId) promptExternalChange(doc);
    else if (!staleDocIds.has(doc.id)) {
      staleDocIds.add(doc.id);
      showToast('「' + doc.title + '」が外部で変更されました');
    }
  }
  clearTimeout(rescanTimer);
  rescanTimer = setTimeout(() => rescanVault(), 400);
});
