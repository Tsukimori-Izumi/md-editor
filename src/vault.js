/* Vault scan, folder tree, document selection */
import { $, rebuildKeepingFocus } from './dom.js';
import { createEditor } from './editor.js';
import { promptExternalChange } from './external-changes.js';
import { refreshOutline } from './outline.js';
import { baseTitle, dirOf, sanitizeBase } from './paths.js';
import { render } from './preview.js';
import { activeDoc, state } from './state.js';
import { scheduleSave } from './storage.js';
import { renderTabs } from './tabs.js';
import { showToast } from './ui.js';

const closedDirs = new Set();

const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

export const staleDocIds = new Set();

function flattenTree(nodes, out) {
  for (const n of nodes || []) {
    if (n.type === 'file') out.push(n);
    else flattenTree(n.children, out);
  }
  return out;
}

function applyScan(tree) {
  state.vaultTree = tree;
  const files = flattenTree(tree, []);
  const oldByPath = new Map(state.docs.map((d) => [d.file_path, d]));
  state.docs = files.map((f) => {
    const old = oldByPath.get(f.path);
    if (old) {
      // adopt the disk body only when it cannot clobber local state:
      // not the active doc, no unsaved edits, no pending external-change choice
      if (old.body === old.savedBody && old.id !== state.activeId && !staleDocIds.has(old.id)) {
        old.body = f.body;
        old.savedBody = f.body;
        old.unloaded = !!f.unloaded;
      }
      old.updated_at = f.mtime;
      return old;
    }
    return {
      id: uid(), title: baseTitle(f.name), body: f.body, savedBody: f.body,
      unloaded: !!f.unloaded, kind: f.pdf ? 'pdf' : 'md',
      mode_override: state.overrides[f.path] || 'auto', updated_at: f.mtime,
      file_path: f.path, temp_images: []
    };
  });
  state.openTabs = state.openTabs.filter((p) => state.docs.some((d) => d.file_path === p));
  if (state.activeId && !state.docs.some((d) => d.id === state.activeId)) {
    state.activeId = null;
    if (state.docs.length) selectDoc(state.docs[0].id);
    else {
      createEditor(''); $('doc-title').value = ''; render();
      $('editor-pane').classList.remove('hidden');
      $('splitter').classList.remove('hidden');
      $('btn-open-external').classList.add('hidden');
    }
  }
  refreshDocList();
}

export function refreshDocList() {
  const list = $('doc-list');
  rebuildKeepingFocus(list, () => { if (state.vaultTree) buildTreeDom(state.vaultTree, list); });
  renderTabs();
}

function buildTreeDom(nodes, parent) {
  nodes.forEach((n) => {
    if (n.type === 'dir') {
      const wrap = document.createElement('div');
      wrap.className = 'tree-dir' + (closedDirs.has(n.path) ? ' closed' : '');
      const head = document.createElement('button');
      head.className = 'tree-dir-head';
      head.dataset.key = n.path;
      head.setAttribute('aria-expanded', String(!closedDirs.has(n.path)));
      const caret = document.createElement('span');
      caret.className = 'caret';
      caret.textContent = '▼';
      const label = document.createElement('span');
      label.textContent = n.name;
      head.appendChild(caret);
      head.appendChild(label);
      head.addEventListener('click', () => {
        if (closedDirs.has(n.path)) closedDirs.delete(n.path);
        else closedDirs.add(n.path);
        wrap.classList.toggle('closed');
        head.setAttribute('aria-expanded', String(!closedDirs.has(n.path)));
      });
      const children = document.createElement('div');
      children.className = 'tree-children';
      wrap.appendChild(head);
      wrap.appendChild(children);
      parent.appendChild(wrap);
      buildTreeDom(n.children, children);
    } else {
      const d = state.docs.find((x) => x.file_path === n.path);
      if (!d) return;
      const el = document.createElement('button');
      el.className = 'doc-item' + (d.id === state.activeId ? ' active' : '');
      el.dataset.key = n.path;
      if (d.id === state.activeId) el.setAttribute('aria-current', 'page');
      const t = document.createElement('span');
      t.className = 't';
      t.textContent = d.title || '無題';
      t.title = d.file_path;
      el.appendChild(t);
      if (d.kind === 'pdf') {
        const badge = document.createElement('span');
        badge.className = 'pdf-badge';
        badge.textContent = 'PDF';
        el.appendChild(badge);
      }
      el.addEventListener('click', () => selectDoc(d.id));
      parent.appendChild(el);
    }
  });
}

// right click: a file or folder is shown selected in Explorer, the empty area opens the vault folder
$('doc-list').addEventListener('contextmenu', (e) => {
  if (!state.vaultPath) return;
  e.preventDefault();
  const item = e.target.closest('[data-key]');
  window.api.showFileMenu({ path: item ? item.dataset.key : state.vaultPath, isRoot: !item, x: Math.round(e.clientX), y: Math.round(e.clientY) });
});

export async function rescanVault() {
  if (!state.vaultPath) return;
  const tree = await window.api.scanVault({ root: state.vaultPath });
  applyScan(tree);
}

// A large or unreadable file is listed without its text. It is read before it opens:
// an empty editor would autosave over the real content.
let opening = 0;
async function loadThenSelect(doc) {
  const ticket = opening;
  try {
    const body = await window.api.readFile({ path: doc.file_path });
    doc.body = body;
    doc.savedBody = body;
    doc.unloaded = false;
  } catch (e) {
    if (ticket === opening) showToast('「' + doc.title + '」を読み込めませんでした');
    return;
  }
  if (ticket === opening && state.docs.includes(doc)) selectDoc(doc.id);
}

export function selectDoc(id) {
  opening++;
  const target = state.docs.find((d) => d.id === id);
  if (target && target.unloaded) { loadThenSelect(target); return; }
  state.activeId = id;
  const sel = activeDoc();
  if (sel && sel.file_path && !state.openTabs.includes(sel.file_path)) state.openTabs.push(sel.file_path);
  const pv = $('preview-scroll');
  pv.classList.remove('swap');
  void pv.offsetWidth;
  pv.classList.add('swap');
  const doc = activeDoc();
  $('doc-title').value = doc ? doc.title : '';
  const isPdf = !!(doc && doc.kind === 'pdf');
  $('editor-pane').classList.toggle('hidden', isPdf);
  $('splitter').classList.toggle('hidden', isPdf);
  $('doc-title').readOnly = isPdf;
  $('btn-dup').disabled = isPdf;
  $('btn-open-external').classList.toggle('hidden', !isPdf);
  if (!isPdf) createEditor(doc ? doc.body : '');
  refreshDocList();
  refreshOutline();
  render();
  scheduleSave();
  if (doc && staleDocIds.has(doc.id)) {
    staleDocIds.delete(doc.id);
    promptExternalChange(doc);
  }
}

export async function newDoc(title, body, targetDir) {
  if (!state.vaultPath) { $('vault-gate').classList.remove('hidden'); return null; }
  const a = activeDoc();
  const dir = targetDir || (a ? dirOf(a.file_path) : null) || state.vaultPath;
  const p = await window.api.createFile({ dir, base: sanitizeBase(title), content: body || '' });
  await rescanVault();
  const doc = state.docs.find((d) => d.file_path === p);
  if (doc) selectDoc(doc.id);
  return doc;
}
