/* Toolbar buttons and dropdown menus */
import { $ } from './dom.js';
import { createEditor, setEditorBody } from './editor.js';
import { setFmValue } from './front-matter.js';
import { dirOf, sanitizeBase } from './paths.js';
import { render, scheduleRender } from './preview.js';
import { SAMPLE_DOC, SAMPLE_MARP } from './samples.js';
import { activeDoc, state } from './state.js';
import { flushSaves, scheduleSave } from './storage.js';
import { showToast } from './ui.js';
import { newDoc, refreshDocList, rescanVault, selectDoc } from './vault.js';

$('btn-new').addEventListener('click', () => newDoc('無題', ''));
$('btn-dup').addEventListener('click', () => {
  const d = activeDoc();
  if (d) newDoc(d.title + ' のコピー', d.body, dirOf(d.file_path));
});
$('btn-del').addEventListener('click', async () => {
  const d = activeDoc();
  if (!d || !d.file_path) return;
  const idx = state.docs.indexOf(d);
  const title = d.title;
  state.activeId = null;
  await window.api.trashFile({ path: d.file_path });
  showToast('「' + title + '」をゴミ箱へ移動しました');
  await rescanVault();
  if (state.docs.length) selectDoc(state.docs[Math.min(idx, state.docs.length - 1)].id);
  else { createEditor(''); $('doc-title').value = ''; render(); refreshDocList(); }
});
$('doc-title').addEventListener('change', async () => {
  const d = activeDoc();
  if (!d || !d.file_path) return;
  const base = sanitizeBase($('doc-title').value.trim());
  if (base === d.title) { $('doc-title').value = d.title; return; }
  await flushSaves();
  const oldPath = d.file_path;
  const np = await window.api.renameFile({ path: oldPath, base });
  if (np !== oldPath) {
    if (state.overrides[oldPath]) { state.overrides[np] = state.overrides[oldPath]; delete state.overrides[oldPath]; }
    state.lastPath = np;
  }
  await rescanVault();
  const nd = state.docs.find((x) => x.file_path === np);
  if (nd) selectDoc(nd.id);
});
document.querySelectorAll('#mode-seg button').forEach((b) => {
  b.addEventListener('click', () => {
    const d = activeDoc();
    if (!d) return;
    d.mode_override = b.dataset.mode;
    if (d.file_path) state.overrides[d.file_path] = d.mode_override;
    render();
    scheduleSave();
  });
});
function applyFmChange(key, value) {
  const d = activeDoc();
  if (!d) return;
  const next = setFmValue(d.body, key, value);
  d.body = next;
  setEditorBody(next);
  scheduleRender();
  scheduleSave();
}
$('sel-theme').addEventListener('change', () => applyFmChange('theme', $('sel-theme').value));
$('sel-size').addEventListener('change', () => applyFmChange('size', $('sel-size').value));

$('sample-doc').addEventListener('click', () => newDoc('文書サンプル', SAMPLE_DOC));
$('sample-marp').addEventListener('click', () => newDoc('Marpサンプル', SAMPLE_MARP));
$('sample-blank').addEventListener('click', () => newDoc('無題', ''));

/* ================= dropdown menus (normalized menu bar) ================= */
function closeMenus() {
  const open = document.querySelectorAll('[data-menu].open');
  open.forEach((m) => {
    m.classList.remove('open');
    m.querySelector('.menu-btn').setAttribute('aria-expanded', 'false');
  });
  return open.length > 0;
}
const menuItems = (menu) => [...menu.querySelectorAll('.menu-panel :is(button, input)')];
document.querySelectorAll('[data-menu]').forEach((menu) => {
  const btn = menu.querySelector('.menu-btn');
  btn.addEventListener('click', (e) => {
    const was = menu.classList.contains('open');
    closeMenus();
    if (was) return;
    menu.classList.add('open');
    btn.setAttribute('aria-expanded', 'true');
    if (e.detail === 0) menuItems(menu)[0].focus(); // opened from the keyboard
  });
  menu.querySelectorAll('.menu-panel > button, #table-grid button').forEach((b) =>
    b.addEventListener('click', () => closeMenus()));
  menu.addEventListener('keydown', (e) => {
    const grid = e.target.closest('#table-grid');
    const step = (grid ? { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -6, ArrowDown: 6 } : { ArrowUp: -1, ArrowDown: 1 })[e.key];
    if (!step || !menu.classList.contains('open')) return;
    e.preventDefault();
    const items = menuItems(menu);
    const next = items.indexOf(document.activeElement) + step;
    if (grid) items[next]?.focus();
    else items[(next + items.length) % items.length].focus();
  });
});
document.addEventListener('click', (e) => {
  if (!e.target.closest('[data-menu]')) closeMenus();
});
document.addEventListener('keydown', (e) => {
  if (e.key !== 'Escape') return;
  const menu = document.activeElement.closest('[data-menu].open');
  if (!closeMenus()) return;
  e.preventDefault();
  if (menu) menu.querySelector('.menu-btn').focus();
});

$('btn-open-external').addEventListener('click', () => {
  const doc = activeDoc();
  if (doc && doc.kind === 'pdf') window.api.openExternal({ path: doc.file_path });
});
