/* Entry point: loads every feature module, then opens the vault. */
import './style.css';
import 'highlight.js/styles/github.css';
import { $ } from './dom.js';
import { createEditor } from './editor.js';
import { sanitizeBase } from './paths.js';
import { render } from './preview.js';
import { state } from './state.js';
import { saveSettings } from './storage.js';
import { showToast } from './ui.js';
import { refreshDocList, rescanVault, selectDoc } from './vault.js';
// modules that only register event handlers
import './diagrams.js';
import './modal.js';
import './zoom.js';
import './external-changes.js';
import './present.js';
import './export.js';
import './import.js';
import './format.js';
import './toolbar.js'; // before view.js: Esc closes an open menu first
import './splitter.js';
import './view.js';
import './palette.js';
import './shortcuts.js';
import './about.js';

async function startVault() {
  $('vault-name').textContent = state.vaultPath.split(/[\\/]/).filter(Boolean).pop() || state.vaultPath;
  $('vault-name').title = state.vaultPath;
  $('vault-gate').classList.add('hidden');
  await window.api.watchVault({ root: state.vaultPath });
  await rescanVault();
  if (state.pendingLegacy && state.pendingLegacy.length) {
    const legacy = state.pendingLegacy;
    state.pendingLegacy = null;
    for (const d of legacy) {
      await window.api.createFile({ dir: state.vaultPath, base: sanitizeBase(d.title || '無題'), content: d.body || '' });
    }
    showToast('既存の文書 ' + legacy.length + ' 件をVaultへ移行しました');
    await rescanVault();
  }
  const target = state.docs.find((d) => d.file_path === state.lastPath) || state.docs[0];
  if (target) selectDoc(target.id);
  else { createEditor(''); refreshDocList(); render(); }
  saveSettings();
}

$('btn-pick-vault').addEventListener('click', async () => {
  const p = await window.api.pickVault();
  if (!p) return;
  state.vaultPath = p;
  await startVault();
});
$('btn-vault').addEventListener('click', async () => {
  const p = await window.api.pickVault();
  if (!p || p === state.vaultPath) return;
  state.vaultPath = p;
  state.activeId = null;
  state.docs = [];
  await startVault();
});

(async function init() {
  const saved = await window.api.loadDocs();
  if (saved && Array.isArray(saved.docs)) state.pendingLegacy = saved.docs.length ? saved.docs : null;
  if (saved && saved.vault) {
    state.vaultPath = saved.vault;
    state.overrides = saved.overrides || {};
    state.lastPath = saved.lastPath || null;
    state.openTabs = Array.isArray(saved.openTabs) ? saved.openTabs : [];
  }
  if (!state.vaultPath) {
    $('vault-gate').classList.remove('hidden');
    return;
  }
  await startVault();
})();
