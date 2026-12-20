/* Ctrl+P: find a document, text inside documents, or a command */
import { $ } from './dom.js';
import { ACTIONS, canRun, runAction } from './format.js';
import { activeDoc, state } from './state.js';
import { selectDoc } from './vault.js';

const dialog = $('palette');
const input = $('palette-input');
const list = $('palette-list');
const LIMIT = 40;
let items = [];
let current = 0;

// menu entries reachable from here: [button id, name when it differs from its label, hint]
const MENU = [
  ['sample-blank', '新規文書', 'Ctrl+N'], ['sample-doc'], ['sample-marp'], ['btn-import', '.mdを取り込む', 'Ctrl+O'],
  ['btn-export-md', 'コピーを.mdで保存'], ['btn-export-html', 'HTMLに出力'], ['btn-pdf'], ['btn-present'], ['btn-dup', 'この文書を複製'],
  ['btn-find', '文書内を検索', 'Ctrl+F'], ['btn-copy', '本文をコピー'], ['btn-focus', '集中して書く', 'F11'], ['btn-sidebar', 'ファイル一覧の表示を切り替え'], ['btn-about']
];

function commands() {
  const formats = Object.keys(ACTIONS).filter(canRun)
    .map((id) => ({ text: ACTIONS[id].palette || ACTIONS[id].name, hint: ACTIONS[id].hint || '書式・挿入', run: () => runAction(id) }));
  const menus = MENU.filter(([id]) => !$(id).disabled && !$(id).classList.contains('hidden'))
    .map(([id, name, hint]) => ({ text: name || $(id).textContent.trim(), hint: hint || 'メニュー', run: () => $(id).click() }));
  return [...formats, ...menus];
}

function folderOf(doc) {
  const rel = doc.file_path.slice(state.vaultPath.length).split(/[\\/]/).filter(Boolean).slice(0, -1).join(' / ');
  return rel || (doc.kind === 'pdf' ? 'PDF' : '文書');
}

function openAt(doc, pos) {
  selectDoc(doc.id);
  if (doc.kind === 'pdf' || activeDoc() !== doc || !state.editor) return;
  if (pos != null) {
    const lineNo = doc.body.slice(0, pos).split(/\r?\n/).length;
    state.editor.dispatch({ selection: { anchor: state.editor.state.doc.line(lineNo).from }, scrollIntoView: true });
  }
  state.editor.focus();
}

function search(query) {
  const asDoc = (d) => ({ text: d.title, hint: folderOf(d), run: () => openAt(d) });
  if (!query) {
    const recent = [...state.docs].sort((a, b) => b.updated_at - a.updated_at).slice(0, 8);
    return [...recent.map(asDoc), ...commands()];
  }
  const re = new RegExp(query.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
  const found = [...state.docs.filter((d) => re.test(d.title)).map(asDoc), ...commands().filter((c) => re.test(c.text))];
  for (const d of state.docs) {
    if (found.length >= LIMIT) break;
    const m = d.kind === 'pdf' ? null : re.exec(d.body);
    if (!m) continue;
    const start = d.body.lastIndexOf('\n', m.index) + 1;
    const line = d.body.slice(Math.max(start, m.index - 16), m.index + 60).split(/\r?\n/)[0].trim();
    found.push({ text: d.title, sub: line, hint: '本文', run: () => openAt(d, m.index) });
  }
  return found.slice(0, LIMIT);
}

function setCurrent(i) {
  current = i;
  [...list.children].forEach((el, n) => el.setAttribute('aria-selected', String(n === i)));
  const el = list.children[i];
  if (items.length && el) { el.scrollIntoView({ block: 'nearest' }); input.setAttribute('aria-activedescendant', el.id); }
  else input.removeAttribute('aria-activedescendant');
}

function refresh() {
  items = search(input.value.trim());
  list.innerHTML = '';
  items.forEach((it, i) => {
    const el = document.createElement('div');
    el.id = 'palette-item-' + i;
    el.className = 'palette-item';
    el.setAttribute('role', 'option');
    for (const [cls, text] of [['name', it.text], ['sub', it.sub], ['hint', it.hint]]) {
      if (!text) continue;
      const span = document.createElement('span');
      span.className = cls;
      span.textContent = text;
      el.appendChild(span);
    }
    el.addEventListener('click', () => choose(i));
    list.appendChild(el);
  });
  $('palette-none').classList.toggle('hidden', items.length > 0);
  setCurrent(0);
}

function choose(i) {
  const it = items[i];
  if (!it) return;
  dialog.close();
  it.run();
}

export function openPalette() {
  if (dialog.open || !state.vaultPath) return;
  input.value = '';
  dialog.showModal();
  refresh();
}

input.addEventListener('input', refresh);
input.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  const step = { ArrowDown: 1, ArrowUp: -1 }[e.key];
  if (step && items.length) { e.preventDefault(); setCurrent((current + step + items.length) % items.length); }
  else if (e.key === 'Enter') { e.preventDefault(); choose(current); }
});
dialog.addEventListener('close', () => { items = []; list.innerHTML = ''; });
dialog.addEventListener('mousedown', (e) => { if (e.target === dialog) dialog.close(); }); // backdrop
$('btn-search').addEventListener('click', openPalette);
