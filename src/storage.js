/* Autosave, Ctrl+S and settings persistence */
import { activeDoc, state } from './state.js';
import { setSaveStatus, showToast } from './ui.js';

let saveTimer = null;

let settingsTimer = null;
export function saveSettings() {
  clearTimeout(settingsTimer);
  settingsTimer = setTimeout(() => {
    const a = activeDoc();
    window.api.saveDocs({ vault: state.vaultPath, overrides: state.overrides, lastPath: a ? a.file_path : null, openTabs: state.openTabs });
  }, 400);
}

/* autosave: edits go straight to the .md files in the vault */
export function scheduleSave() {
  setSaveStatus('保存中...');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(flushSaves, 700);
}
export async function flushSaves() {
  for (const d of state.docs) {
    if (d.file_path && d.kind !== 'pdf' && d.body !== d.savedBody) {
      await window.api.writeFile({ path: d.file_path, content: d.body });
      d.savedBody = d.body;
    }
  }
  saveSettings();
  const now = new Date();
  setSaveStatus('保存済み ' + now.toTimeString().slice(0, 8));
}

async function saveWithCtrlS() {
  const doc = activeDoc();
  if (!doc || !doc.file_path) return;
  await flushSaves();
  showToast('保存しました：' + doc.file_path.split(/[\\/]/).pop());
}
window.addEventListener('keydown', (e) => {
  if (e.ctrlKey && !e.shiftKey && !e.altKey && (e.key === 's' || e.key === 'S')) {
    e.preventDefault();
    saveWithCtrlS();
  }
});
