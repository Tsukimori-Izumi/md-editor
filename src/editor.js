/* CodeMirror editor, cursor sync, font size, stats */
import { indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { foldAll, unfoldAll } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { $ } from './dom.js';
import { updateFormatBar } from './format.js';
import { effectiveMode, parseFrontMatter } from './front-matter.js';
import { editorHighlight } from './editor-theme.js';
import { slashMenu } from './insert-menu.js';
import { mermaidDesc } from './mermaid-lang.js';
import { scheduleOutline, updateOutlineCurrent } from './outline.js';
import { scheduleRender } from './preview.js';
import { activeDoc, previewFontPx, state } from './state.js';
import { scheduleSave } from './storage.js';
import { showToast } from './ui.js';

const SEARCH_JA = EditorState.phrases.of({
  Find: '検索', Replace: '置換後の文字', next: '次へ', previous: '前へ', all: 'すべて選択',
  'match case': '大文字と小文字を区別', regexp: '正規表現', 'by word': '単語単位',
  replace: '置換', 'replace all': 'すべて置換', close: '閉じる'
});

export function createEditor(initialBody) {
  if (state.editor) state.editor.destroy();
  state.editor = new EditorView({
    state: EditorState.create({
      doc: initialBody,
      extensions: [
        basicSetup,
        editorHighlight,
        keymap.of([indentWithTab]),
        SEARCH_JA,
        slashMenu,
        markdown({ codeLanguages: [mermaidDesc, ...languages] }),
        EditorView.lineWrapping,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            const doc = activeDoc();
            if (doc && doc.kind !== 'pdf') { // a PDF must never take over the hidden editor's text
              doc.body = u.state.doc.toString();
              doc.updated_at = Date.now();
              scheduleRender();
              scheduleSave();
              scheduleOutline();
            }
          }
          if (u.docChanged || u.selectionSet) updateFormatBar();
          if (u.selectionSet) {
            updateStats();
            updateOutlineCurrent();
            if ($('chk-sync').checked) syncFromCursor();
          }
        })
      ]
    }),
    parent: $('editor')
  });
  applyFontPx();
  updateFormatBar();
  state.editor.scrollDOM.addEventListener('scroll', () => {
    if (!$('chk-sync').checked) return;
    const doc = activeDoc();
    if (!doc || effectiveMode(doc) !== 'document') return;
    const sc = state.editor.scrollDOM;
    const ratio = sc.scrollTop / Math.max(1, sc.scrollHeight - sc.clientHeight);
    const pv = $('preview-scroll');
    pv.scrollTop = ratio * Math.max(0, pv.scrollHeight - pv.clientHeight);
  });
}

function syncFromCursor() {
  const doc = activeDoc();
  if (!doc || effectiveMode(doc) !== 'marp') return;
  const pos = state.editor.state.selection.main.head;
  const upto = state.editor.state.doc.sliceString(0, pos);
  const { body } = parseFrontMatter(upto);
  const idx = (body.match(/^---\s*$/gm) || []).length;
  const slides = $('preview').querySelectorAll('.marpit > svg');
  if (slides[idx]) {
    const pv = $('preview-scroll');
    pv.scrollTop = slides[idx].offsetTop - 20;
  }
}

export function setEditorBody(body) {
  if (!state.editor) return;
  state.editor.dispatch({ changes: { from: 0, to: state.editor.state.doc.length, insert: body } });
}

export function updateStats() {
  const el = $('doc-stats');
  const doc = activeDoc();
  if (!el || !doc) return;
  if (state.editor) {
    const sel = state.editor.state.selection.main;
    if (!sel.empty) {
      el.textContent = '選択 ' + state.editor.state.sliceDoc(sel.from, sel.to).replace(/\s/g, '').length + '文字';
      return;
    }
  }
  el.textContent = doc.body.replace(/\s/g, '').length + '文字 / ' + (doc.body ? doc.body.split(/\r?\n/).length : 0) + '行';
}

function applyFontPx() {
  const cm = document.querySelector('#editor .cm-editor');
  if (cm) cm.style.fontSize = state.fontPx + 'px';
  const pv = $('preview');
  if (pv) pv.style.fontSize = previewFontPx() + 'px';
  $('font-size').textContent = state.fontPx + 'px';
}
function setFontPx(px) {
  state.fontPx = Math.min(26, Math.max(10, px));
  localStorage.setItem('md-font-px', String(state.fontPx));
  applyFontPx();
  scheduleRender(); // diagrams follow the text size
}
$('btn-font-minus').addEventListener('click', () => setFontPx(state.fontPx - 1));
$('btn-font-plus').addEventListener('click', () => setFontPx(state.fontPx + 1));
window.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey && e.shiftKey)) return;
  const dec = e.key === '<' || e.key === ',' || e.code === 'Comma';
  const inc = e.key === '>' || e.key === '.' || e.code === 'Period';
  if (!dec && !inc) return;
  e.preventDefault();
  setFontPx(state.fontPx + (inc ? 1 : -1));
  showToast('文字サイズ ' + state.fontPx + 'px');
});

/* ================= fold buttons / marp zoom controls ================= */
$('btn-fold-all').addEventListener('click', () => { if (state.editor) foldAll(state.editor); });
$('btn-unfold-all').addEventListener('click', () => { if (state.editor) unfoldAll(state.editor); });
