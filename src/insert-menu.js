/* The insert menu: opened by a right click in the editor, or by typing "/" */
import { autocompletion } from '@codemirror/autocomplete';
import { syntaxTree } from '@codemirror/language';
import { EditorState } from '@codemirror/state';
import { $ } from './dom.js';
import { ACTIONS, canFormat, runAction } from './format.js';
import { state } from './state.js';

const ITEMS = [ // null = separator
  { id: 'calendar', label: 'カレンダーから日付を入れる…' },
  { id: 'date', label: '今日の日付を入れる' },
  null,
  { id: 'fig:フローチャート', label: 'フローチャートのひな型を入れる' },
  { id: 'mermaid-docs', label: 'Mermaidの説明書をブラウザで開く' }
].map((it) => it && { ...it, hint: ACTIONS[it.id].hint });

/* ---- right click: the text cursor goes where the mouse is, unless that is inside the selection ---- */
$('editor').addEventListener('contextmenu', (e) => {
  if (!e.target.closest('.cm-content') || !canFormat()) return;
  e.preventDefault();
  const view = state.editor;
  if (e.button === 2) {
    const { from, to } = view.state.selection.main;
    const pos = view.posAtCoords({ x: e.clientX, y: e.clientY }, false);
    if (from === to || pos < from || pos > to) view.dispatch({ selection: { anchor: pos } });
  }
  view.focus();
  window.api.showEditorMenu({ items: ITEMS, x: Math.round(e.clientX), y: Math.round(e.clientY) });
});
window.api.onEditorMenu((id) => runAction(id));

/* ---- "/" at the start of a line or after a space ----
   A completion list, not a real menu: typing on ("1 / 2", "/usr") simply closes it. */
function inCode(st, pos) {
  for (let n = syntaxTree(st).resolveInner(pos, -1); n; n = n.parent) if (/Code/.test(n.name)) return true;
  return false;
}
function slashSource(context) {
  const typed = context.matchBefore(/(?:^|\s)[/／][^\s/／]*$/);
  if (!typed || inCode(context.state, context.pos)) return null;
  const slash = typed.from + typed.text.search(/[/／]/);
  return {
    from: slash + 1,
    validFor: /^[^\s/／]*$/,
    options: ITEMS.filter(Boolean).map((it, i) => ({
      label: it.label, detail: it.hint, boost: -i, // keeps the order of the menu
      apply: (view, _c, _from, to) => {
        view.dispatch({ changes: { from: slash, to }, userEvent: 'delete' });
        runAction(it.id);
      }
    }))
  };
}
export const slashMenu = [
  autocompletion({ icons: false }),
  EditorState.languageData.of(() => [{ autocomplete: slashSource }])
];
