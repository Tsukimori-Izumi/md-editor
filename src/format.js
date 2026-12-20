/* Format bar above the editor, and the edits behind it.
   Every edit is one CodeMirror transaction, so Ctrl+Z takes it back in one step. */
import { redo, redoDepth, undo, undoDepth } from '@codemirror/commands';
import { syntaxTree } from '@codemirror/language';
import { insertToday, openCalendar } from './date.js';
import { $ } from './dom.js';
import { effectiveMode, parseFrontMatter } from './front-matter.js';
import { activeDoc, state } from './state.js';

/* ================= helpers ================= */
// false while a PDF, no document, or only the preview is shown
export function canFormat() {
  const doc = activeDoc();
  return !!(doc && doc.kind !== 'pdf' && state.editor && $('editor').clientHeight > 0);
}

// lines touched by the selection; a selection ending at the very start of a line leaves that line out
function selectedLines(st) {
  const { from, to } = st.selection.main;
  const first = st.doc.lineAt(from);
  let last = st.doc.lineAt(to).number;
  if (last > first.number && st.doc.line(last).from === to) last--;
  const out = [];
  for (let n = first.number; n <= last; n++) out.push(st.doc.line(n));
  return out;
}

function apply(specs) {
  const view = state.editor;
  const { anchor, head } = view.state.selection.main;
  const changes = view.state.changes(specs);
  // the start of a selection stays after an inserted marker, its end before one
  const at = (pos, isEnd) => changes.mapPos(pos, isEnd ? -1 : 1);
  view.dispatch({
    changes,
    selection: { anchor: at(anchor, anchor > head), head: at(head, head > anchor) },
    scrollIntoView: true, userEvent: 'input'
  });
}

function replace(from, to, insert, selFrom, selTo) {
  state.editor.dispatch({
    changes: { from, to, insert },
    selection: { anchor: from + selFrom, head: from + selTo },
    scrollIntoView: true, userEvent: 'input'
  });
}

/* ================= bold / inline code ================= */
const LINE_PREFIX = /^\s*(?:>\s?)*(?:#{1,6} |[-*+] \[[ xX]\] |[-*+] |\d+[.)] )?/;

// the selected text of each line, without list/heading markers and outer spaces
function segments(st) {
  const sel = st.selection.main;
  return selectedLines(st).map((line) => {
    let from = Math.max(sel.from, line.from + LINE_PREFIX.exec(line.text)[0].length);
    if (sel.from > line.from) from = sel.from;
    const to = Math.min(sel.to, line.to);
    if (from >= to) return null;
    const text = st.sliceDoc(from, to);
    from += text.length - text.trimStart().length;
    return text.trim() ? { from, to: from + text.trim().length } : null;
  }).filter(Boolean);
}

// the two marker ranges around (or at the ends of) from..to, or null
function marksAround(st, from, to, mark) {
  const n = mark.length;
  if (st.sliceDoc(Math.max(0, from - n), from) === mark && st.sliceDoc(to, to + n) === mark) {
    return [{ from: from - n, to: from }, { from: to, to: to + n }];
  }
  const text = st.sliceDoc(from, to);
  if (text.length > 2 * n && text.startsWith(mark) && text.endsWith(mark)) {
    return [{ from, to: from + n }, { from: to - n, to }];
  }
  if (mark !== '**') return null;
  for (let node = syntaxTree(st).resolveInner(from, from === to ? -1 : 1); node; node = node.parent) {
    if (node.name === 'StrongEmphasis' && node.from <= from && node.to >= to) {
      return [{ from: node.from, to: node.from + 2 }, { from: node.to - 2, to: node.to }];
    }
  }
  return null;
}

// Markdown does not close 「重要」** directly before a letter: such a marker needs a space outside it
const isPunct = (c) => /[\p{P}\p{S}]/u.test(c);
const isOpen = (c) => !c || /\s/.test(c) || isPunct(c);
function padding(st, from, to) {
  return {
    before: isPunct(st.sliceDoc(from, from + 1)) && !isOpen(st.sliceDoc(Math.max(0, from - 1), from)) ? ' ' : '',
    after: isPunct(st.sliceDoc(to - 1, to)) && !isOpen(st.sliceDoc(to, to + 1)) ? ' ' : ''
  };
}

function toggleInline(mark, placeholder) {
  const st = state.editor.state;
  const sel = st.selection.main;
  if (sel.empty) {
    const marks = marksAround(st, sel.from, sel.from, mark);
    if (marks) apply(marks);
    else replace(sel.from, sel.from, mark + placeholder + mark, mark.length, mark.length + placeholder.length);
    return;
  }
  const segs = segments(st).map((s) => ({ ...s, marks: marksAround(st, s.from, s.to, mark) }));
  if (!segs.length) return;
  if (segs.every((s) => s.marks)) {
    const seen = new Set();
    apply(segs.flatMap((s) => s.marks).filter((m) => !seen.has(m.from) && seen.add(m.from)));
    return;
  }
  apply(segs.filter((s) => !s.marks).flatMap((s) => {
    const pad = mark === '**' ? padding(st, s.from, s.to) : { before: '', after: '' };
    return [{ from: s.from, insert: pad.before + mark }, { from: s.to, insert: mark + pad.after }];
  }));
}

/* ================= headings, lists, quote ================= */
const LINE = /^(\s*)((?:>\s?)*)(#{1,6} |[-*+] \[[ xX]\] |[-*+] |\d+[.)] )?/;
const KINDS = {
  h1: /^# $/, h2: /^## $/, h3: /^### $/,
  ul: /^[-*+] $/, ol: /^\d+[.)] $/, task: /^[-*+] \[/
};
const MARKERS = { h1: '# ', h2: '## ', h3: '### ', ul: '- ', task: '- [ ] ' };

function lineIs(text, kind) {
  const m = LINE.exec(text);
  return kind === 'quote' ? !!m[2] : !!(m[3] && KINDS[kind].test(m[3]));
}

function setLines(kind) {
  const st = state.editor.state;
  let lines = selectedLines(st);
  if (lines.length > 1) lines = lines.filter((l) => l.text.trim()); // blank lines between paragraphs stay blank
  const off = kind !== 'body' && lines.length > 0 && lines.every((l) => lineIs(l.text, kind));
  const numbers = [];
  apply(lines.map((l) => {
    const [whole, indent, quote, marker = ''] = LINE.exec(l.text);
    let next;
    if (kind === 'body') next = '';
    else if (kind === 'quote') next = indent + (off ? '' : quote || '> ') + marker;
    else if (off) next = indent + quote;
    else if (kind === 'ol') {
      const depth = indent.length;
      numbers.length = Math.min(numbers.length, depth + 1); // a new sub-list starts again at 1
      numbers[depth] = (numbers[depth] || 0) + 1;
      next = indent + quote + numbers[depth] + '. ';
    } else next = (kind[0] === 'h' ? '' : indent) + quote + MARKERS[kind];
    return { from: l.from, to: l.from + whole.length, insert: next };
  }).filter((c) => st.sliceDoc(c.from, c.to) !== c.insert));
}

/* ================= blocks: table, diagram, code, slide ================= */
const FENCE = /^ {0,3}(`{3,}|~{3,})(.*)$/;
const isBlank = (line) => !line.text.trim();

// number of the last front matter line (0 = none)
function frontMatterEnd(doc) {
  const src = doc.toString();
  const { raw, body } = parseFrontMatter(src);
  return raw ? doc.lineAt(Math.max(0, src.length - body.length - 1)).number : 0;
}

// calls visit(line, isCode, isFence) for each line from `start`; stops when it returns false
function walk(doc, start, visit) {
  let open = null;
  for (let n = start; n <= doc.lines; n++) {
    const line = doc.line(n);
    const m = FENCE.exec(line.text);
    const wasOpen = open;
    if (m && !open) open = m[1];
    else if (m && m[1][0] === open[0] && m[1].length >= open.length && !m[2].trim()) open = null;
    if (visit(line, !!(wasOpen || open), !!open) === false) return;
  }
}

// Puts a block after the current paragraph, table or code block, never inside it.
function insertBlock(text, selFrom = 0, selTo = selFrom) {
  const { doc, selection } = state.editor.state;
  const fm = frontMatterEnd(doc);
  const cursor = Math.max(doc.lineAt(selection.main.head).number, fm);
  let last = cursor;
  let mode = '';
  walk(doc, fm + 1, (line, isCode, stillOpen) => {
    if (line.number < cursor) return true;
    if (line.number === cursor) {
      mode = isCode ? 'code' : isBlank(line) ? 'blank' : 'text';
      return mode === 'code' ? stillOpen : mode === 'text';
    }
    if (!mode) return false; // cursor in the front matter: right after it
    if (mode === 'code') { last = line.number; return stillOpen; }
    if (isBlank(line) || isCode) return false;
    last = line.number;
    return true;
  });
  const line = doc.line(last);
  const prev = last > 1 ? doc.line(last - 1) : null;
  const next = last < doc.lines ? doc.line(last + 1) : null;
  const blank = isBlank(line);
  const lead = !blank ? '\n\n' : prev && !isBlank(prev) ? '\n' : '';
  const tail = next && !isBlank(next) ? '\n' : '';
  replace(blank ? line.from : line.to, line.to, lead + text + tail, lead.length + selFrom, lead.length + selTo);
}

function insertTable(cols, rows) {
  const head = '| ' + Array.from({ length: cols }, (_, i) => '項目' + (i + 1)).join(' | ') + ' |';
  insertBlock(head + '\n|' + '---|'.repeat(cols) + ('\n|' + '  |'.repeat(cols)).repeat(rows), 2, 5);
}

const FIGURES = {
  'フローチャート': 'flowchart TD\n  A[開始] --> B{確認}\n  B -->|はい| C[終了]\n  B -->|いいえ| A',
  'シーケンス図': 'sequenceDiagram\n  participant A as 利用者\n  participant B as アプリ\n  A->>B: 開く\n  B-->>A: 表示',
  'ガントチャート': 'gantt\n  dateFormat YYYY-MM-DD\n  section 作業\n  設計 :a1, START, 3d\n  実装 :after a1, 5d',
  'クラス図': 'classDiagram\n  class 文書 {\n    +タイトル\n    +保存()\n  }\n  文書 <|-- スライド'
};
function insertFigure(name) {
  const d = new Date();
  const today = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  insertBlock('```mermaid\n' + FIGURES[name].replace('START', today) + '\n```');
}

function insertCode() {
  const st = state.editor.state;
  const sel = st.selection.main;
  const text = st.sliceDoc(sel.from, sel.to);
  if (sel.empty) { insertBlock('```\nコード\n```', 4, 7); return; }
  if (!text.includes('\n')) { toggleInline('`', 'コード'); return; }
  const lines = selectedLines(st);
  const from = lines[0].from;
  const to = lines[lines.length - 1].to;
  const body = st.sliceDoc(from, to);
  const ticks = (body.match(/`{3,}/g) || []).reduce((a, b) => (b.length >= a.length ? b + '`' : a), '```');
  replace(from, to, ticks + '\n' + body + '\n' + ticks, ticks.length + 1, ticks.length + 1 + body.length);
}

function insertLink() {
  const st = state.editor.state;
  const { from, to } = st.selection.main;
  const text = st.sliceDoc(from, to);
  if (/^(https?:\/\/|mailto:)\S+$/i.test(text)) replace(from, to, '[リンク](' + text + ')', 1, 4);
  else {
    const label = text || 'リンク';
    replace(from, to, '[' + label + '](https://)', label.length + 3, label.length + 11);
  }
}

// a rule splits slides, except `---` right under plain text: that makes the text a heading
const RULE = /^ {0,3}([-*_])(?:[ \t]*\1){2,}[ \t]*$/;
const NOT_PLAIN = /^\s*(?:$|#|>|\||<|[-*+] |\d+[.)] |`{3}|~{3})/;
function insertSlide() {
  const { doc, selection } = state.editor.state;
  const fm = frontMatterEnd(doc);
  const cursor = doc.lineAt(selection.main.head).number;
  let last = fm; // last line with text of the current slide
  let prev = null;
  walk(doc, fm + 1, (line, isCode) => {
    const splits = !isCode && RULE.test(line.text) &&
      !(/^\s*-/.test(line.text) && prev && !NOT_PLAIN.test(prev.text));
    if (splits && line.number > cursor) return false;
    if (!isBlank(line)) last = line.number;
    prev = line;
    return true;
  });
  const title = '新しいスライド';
  const hasSlides = last > fm;
  const line = last ? doc.line(last) : null;
  const next = last < doc.lines ? doc.line(last + 1) : null;
  const lead = !line ? '' : hasSlides ? '\n\n---\n\n' : '\n\n';
  const at = line ? line.to : 0;
  const start = lead.length + 3;
  replace(at, at, lead + '## ' + title + (next && !isBlank(next) ? '\n' : ''), start, start + title.length);
}

/* ================= actions ================= */
const isSlides = () => effectiveMode(activeDoc()) === 'marp';
let pickImage = () => {};
export function setImagePicker(fn) { pickImage = fn; } // import.js owns image files

// key: modifiers (C = Ctrl, S = Shift) + KeyboardEvent.code
export const ACTIONS = {
  h1: { name: '大見出し', hint: 'Ctrl+1', key: 'C-Digit1', run: () => setLines('h1') },
  h2: { name: '中見出し', hint: 'Ctrl+2', key: 'C-Digit2', run: () => setLines('h2') },
  h3: { name: '小見出し', hint: 'Ctrl+3', key: 'C-Digit3', run: () => setLines('h3') },
  body: { name: '本文に戻す', hint: 'Ctrl+0', key: 'C-Digit0', run: () => setLines('body') },
  quote: { name: '引用', run: () => setLines('quote') },
  bold: { name: '太字', hint: 'Ctrl+B', key: 'C-KeyB', run: () => toggleInline('**', '太字') },
  link: { name: 'リンク', hint: 'Ctrl+K', key: 'C-KeyK', run: insertLink },
  ul: { name: '箇条書き', hint: 'Ctrl+Shift+8', key: 'CS-Digit8', run: () => setLines('ul') },
  ol: { name: '番号つきリスト', hint: 'Ctrl+Shift+7', key: 'CS-Digit7', run: () => setLines('ol') },
  task: { name: 'チェックリスト', hint: 'Ctrl+Shift+9', key: 'CS-Digit9', run: () => setLines('task') },
  table: { name: '表を挿入', run: () => insertTable(3, 2) }, // the bar itself asks for the size
  image: { name: '画像を挿入', run: () => pickImage() },
  code: { name: 'コード', run: insertCode },
  slide: { name: 'スライドを追加', hint: 'Ctrl+Enter', key: 'C-Enter', run: insertSlide, when: isSlides },
  date: { name: '今日の日付を入れる', hint: 'Ctrl+;', key: 'C-Semicolon', run: insertToday },
  calendar: { name: 'カレンダーから日付を入れる', run: openCalendar },
  'mermaid-docs': { name: 'Mermaidの説明書をブラウザで開く', run: () => window.api.openMermaidDocs() },
  undo: { name: '元に戻す', hint: 'Ctrl+Z', run: () => undo(state.editor) },
  redo: { name: 'やり直す', hint: 'Ctrl+Y', run: () => redo(state.editor) }
};
Object.keys(FIGURES).forEach((name) => {
  ACTIONS['fig:' + name] = { name, palette: '図を挿入：' + name, run: () => insertFigure(name) };
});

export const canRun = (id) => canFormat() && (!ACTIONS[id].when || ACTIONS[id].when());
export function runAction(id) {
  if (!canRun(id)) return;
  ACTIONS[id].run();
  state.editor.focus();
}

/* ================= the bar ================= */
const ICONS = {
  bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z" stroke-width="2.6"/>',
  link: '<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 6 6l1-1"/>',
  ul: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01" stroke-width="2.2"/>',
  ol: '<path d="M10 6h10M10 12h10M10 18h10M4 4.5 5.5 4v5M4 15h2.5L4 19h2.8"/>',
  task: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="m8 12 3 3 5-6"/>',
  table: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="M4 10h16M4 14.5h16M12 5v14"/>',
  figure: '<rect x="3" y="4" width="8" height="5" rx="1"/><rect x="13" y="15" width="8" height="5" rx="1"/><path d="M7 9v8.5h6"/>',
  image: '<rect x="4" y="5" width="16" height="14" rx="1.5"/><path d="m5 17 5-5 4 4 2-2 4 4"/><circle cx="15.5" cy="9.5" r="1"/>',
  code: '<path d="m8 7-5 5 5 5M16 7l5 5-5 5"/>',
  slide: '<rect x="3" y="5" width="18" height="12" rx="1.5"/><path d="M12 8v6M9 11h6"/>',
  undo: '<path d="M8 5 4 9l4 4M4 9h10a5 5 0 0 1 0 10h-3"/>',
  redo: '<path d="m16 5 4 4-4 4M20 9H10a5 5 0 0 0 0 10h3"/>',
  focus: '<path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/>'
};
const icon = (id) => '<svg viewBox="0 0 24 24" aria-hidden="true">' + ICONS[id] + '</svg>';
const tip = (name, hint) => `title="${name}${hint ? '（' + hint + '）' : ''}" aria-label="${name}"`;
const button = (id, label = '', extra = '') =>
  `<button id="fmt-${id}" data-action="${id}" ${tip(ACTIONS[id].name, ACTIONS[id].hint)}${extra}>${icon(id)}${label && `<span class="lb">${label}</span>`}</button>`;
const item = (id, cls = '') =>
  `<button data-action="${id}"><span class="${cls}">${ACTIONS[id].name}</span>${ACTIONS[id].hint ? `<kbd>${ACTIONS[id].hint}</kbd>` : ''}</button>`;
const menu = (id, name, face, panel) =>
  `<span class="menu" data-menu><button id="fmt-${id}" class="menu-btn" ${tip(name)} aria-haspopup="true" aria-expanded="false">${face}</button><span class="menu-panel">${panel}</span></span>`;
const SEP = '<span class="sep"></span>';
const GRID_COLS = 6;
const GRID_ROWS = 4;

const bar = $('format-bar');
bar.innerHTML =
  menu('head', '見出し', '<span>見出し</span><span class="arrow">▾</span>', item('h1', 'h1') + item('h2', 'h2') + item('h3', 'h3') + item('body') + item('quote')) +
  button('bold', '太字', ' aria-pressed="false"') + button('link') + SEP +
  button('ul', '', ' aria-pressed="false"') + button('ol', '', ' aria-pressed="false"') + button('task', '', ' aria-pressed="false"') + SEP +
  menu('table', '表を挿入', icon('table') + '<span class="lb keep">表</span>',
    '<span id="table-grid">' + Array.from({ length: GRID_COLS * GRID_ROWS }, (_, i) => {
      const c = i % GRID_COLS + 1;
      const r = Math.floor(i / GRID_COLS) + 1;
      return `<button data-c="${c}" data-r="${r}" aria-label="${c}列 ${r}行"></button>`;
    }).join('') + '</span><span id="table-size">大きさを選ぶ</span>') +
  menu('figure', '図を挿入', icon('figure') + '<span class="lb keep">図</span>', Object.keys(FIGURES).map((n) => item('fig:' + n)).join('')) +
  button('image', '画像') + button('code') + button('slide', 'スライド追加', ' class="hidden"') +
  '<span class="flex"></span>' + button('undo') + button('redo') +
  `<button id="fmt-focus" ${tip('集中して書く', 'F11')}>${icon('focus')}</button>`;

bar.addEventListener('mousedown', (e) => { if (e.target.closest('button')) e.preventDefault(); }); // keep the selection
bar.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  if (b.dataset.action) runAction(b.dataset.action);
  else if (b.dataset.c && canFormat()) { insertTable(+b.dataset.c, +b.dataset.r); state.editor.focus(); }
  else if (b.id === 'fmt-focus') $('btn-focus').click();
});

const grid = $('table-grid');
function showGridSize(cell) {
  [...grid.children].forEach((x) => x.classList.toggle('in', !!cell && +x.dataset.c <= +cell.dataset.c && +x.dataset.r <= +cell.dataset.r));
  $('table-size').textContent = cell ? `${cell.dataset.c}列 × ${cell.dataset.r}行` : '大きさを選ぶ';
}
['mouseover', 'focusin'].forEach((type) => grid.addEventListener(type, (e) => { if (e.target.dataset.c) showGridSize(e.target); }));
$('fmt-table').addEventListener('click', () => showGridSize(null));

// pressed state of the toggles and undo/redo; called on every editor update
export function updateFormatBar() {
  const st = state.editor.state;
  const { from, to } = st.selection.main;
  const text = st.doc.lineAt(from).text;
  const set = (id, on) => $('fmt-' + id).setAttribute('aria-pressed', String(on));
  const seg = from === to ? { from, to } : segments(st)[0];
  set('bold', !!(seg && marksAround(st, seg.from, seg.to, '**')));
  ['ul', 'ol', 'task'].forEach((kind) => set(kind, lineIs(text, kind)));
  $('fmt-undo').disabled = !undoDepth(st);
  $('fmt-redo').disabled = !redoDepth(st);
}
