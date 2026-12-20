/* File import, drag & drop, pasted images */
import { $ } from './dom.js';
import { setImagePicker } from './format.js';
import { baseTitle, dirOf, isInVault, sanitizeBase } from './paths.js';
import { activeDoc, state } from './state.js';
import { scheduleSave } from './storage.js';
import { showToast } from './ui.js';
import { rescanVault, selectDoc } from './vault.js';

// Copies files into the vault (files already inside it are just opened) and
// selects the last one. readBody: async (file) => markdown text
async function importMarkdown(files, readBody) {
  let targetPath = null;
  for (const f of files) {
    if (f.path && isInVault(f.path)) { targetPath = f.path; continue; }
    const body = await readBody(f);
    const a = activeDoc();
    const dir = (a ? dirOf(a.file_path) : null) || state.vaultPath;
    targetPath = await window.api.createFile({ dir, base: sanitizeBase(baseTitle(f.name)), content: body });
  }
  await rescanVault();
  const target = state.docs.find((d) => d.file_path === targetPath);
  if (target) selectDoc(target.id);
}

$('btn-import').addEventListener('click', async () => {
  if (!state.vaultPath) return;
  const files = await window.api.openMd();
  if (!files.length) return;
  await importMarkdown(files, async (f) => f.body);
  showToast('Vaultへ取り込みました');
});

/* drag & drop .md / images */
window.addEventListener('dragover', (e) => e.preventDefault());
window.addEventListener('drop', async (e) => {
  e.preventDefault();
  const all = Array.from(e.dataTransfer.files || []);
  const mdFiles = all.filter((f) => /\.(md|markdown|txt)$/i.test(f.name));
  const imgFiles = all.filter((f) => /^image\//.test(f.type) || /\.(png|jpe?g|gif|webp)$/i.test(f.name));
  if (mdFiles.length && state.vaultPath) await importMarkdown(mdFiles, (f) => f.text());
  for (const f of imgFiles) await insertImageFile(f);
});

async function insertImageFile(file) {
  const doc = activeDoc();
  if (!doc || !state.editor) return;
  if (doc.kind === 'pdf') { showToast('画像は、編集できる文書に挿入できます'); return; }
  const buf = new Uint8Array(await file.arrayBuffer());
  let ext = ((file.name || '').match(/\.(\w+)$/) || [])[1] || (file.type.split('/')[1] || 'png');
  ext = ext.toLowerCase().replace('jpeg', 'jpg');
  const res = await window.api.saveImage({ docPath: doc.file_path || null, ext, bytes: buf });
  let insert;
  if (res.rel) {
    insert = '![](' + res.rel + ')';
  } else {
    insert = '![](' + res.url + ')';
    (doc.temp_images = doc.temp_images || []).push({ abs: res.abs, name: res.name, url: res.url });
    scheduleSave();
  }
  if (activeDoc() !== doc) return; // another document was opened while saving
  const sel = state.editor.state.selection.main;
  state.editor.dispatch({ changes: { from: sel.from, to: sel.to, insert }, selection: { anchor: sel.from + insert.length } });
  state.editor.focus();
  showToast('画像を挿入しました');
}
// 画像 button: same path as pasting, starting from a file dialog
const picker = $('image-input');
setImagePicker(() => { picker.value = ''; picker.click(); });
picker.addEventListener('change', async () => { for (const f of [...picker.files]) await insertImageFile(f); });

document.addEventListener('paste', (e) => {
  const img = Array.from((e.clipboardData || {}).files || []).find((f) => /^image\//.test(f.type));
  if (img) { e.preventDefault(); insertImageFile(img); }
});
