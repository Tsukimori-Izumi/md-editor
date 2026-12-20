/* Heading outline */
import { $ } from './dom.js';
import { activeDoc, state } from './state.js';

let outlineItems = [];
let outlineTimer = null;
function parseOutline(body) {
  const items = [];
  let inFence = false;
  (body || '').split(/\r?\n/).forEach((line, i) => {
    if (/^\s*(```|~~~)/.test(line)) inFence = !inFence;
    if (inFence) return;
    const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) items.push({ level: m[1].length, text: m[2], line: i });
  });
  return items;
}
export function refreshOutline() {
  const box = $('outline');
  if (!box) return;
  const doc = activeDoc();
  outlineItems = doc ? parseOutline(doc.body) : [];
  box.innerHTML = '';
  if (!outlineItems.length) {
    const e = document.createElement('div');
    e.className = 'ol-empty';
    e.textContent = '見出しなし';
    box.appendChild(e);
    return;
  }
  outlineItems.forEach((it) => {
    const el = document.createElement('button');
    el.className = 'ol-item';
    el.style.paddingLeft = (9 + (it.level - 1) * 13) + 'px';
    el.textContent = it.text;
    el.title = it.text;
    el.addEventListener('click', () => {
      if (!state.editor) return;
      const lineNo = Math.min(it.line + 1, state.editor.state.doc.lines);
      const line = state.editor.state.doc.line(lineNo);
      state.editor.dispatch({ selection: { anchor: line.from }, scrollIntoView: true });
      state.editor.focus();
    });
    box.appendChild(el);
  });
  updateOutlineCurrent();
}
export function scheduleOutline() {
  clearTimeout(outlineTimer);
  outlineTimer = setTimeout(refreshOutline, 300);
}
export function updateOutlineCurrent() {
  if (!state.editor || !outlineItems.length) return;
  const curLine = state.editor.state.doc.lineAt(state.editor.state.selection.main.head).number - 1;
  let cur = -1;
  outlineItems.forEach((it, i) => { if (it.line <= curLine) cur = i; });
  document.querySelectorAll('#outline .ol-item').forEach((el, i) =>
    el.classList.toggle('current', i === cur));
}
