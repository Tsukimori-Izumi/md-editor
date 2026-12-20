/* CodeMirror editor, cursor sync, font size, stats */
import { indentWithTab } from '@codemirror/commands';
import { markdown } from '@codemirror/lang-markdown';
import { foldAll, unfoldAll } from '@codemirror/language';
import { languages } from '@codemirror/language-data';
import { EditorState } from '@codemirror/state';
import { EditorView, keymap } from '@codemirror/view';
import { basicSetup } from 'codemirror';
import { $ } from './dom.js';
import { effectiveMode, parseFrontMatter } from './front-matter.js';
import { editorHighlight } from './editor-theme.js';
import { mermaidDesc } from './mermaid-lang.js';
import { scheduleOutline, updateOutlineCurrent } from './outline.js';
import { scheduleRender } from './preview.js';
import { activeDoc, state } from './state.js';
import { scheduleSave } from './storage.js';
import { showToast } from './ui.js';

export function createEditor(initialBody) {
  if (state.editor) state.editor.destroy();
  state.editor = new EditorView({
    state: EditorState.create({
      doc: initialBody,
      extensions: [
        basicSetup,
        editorHighlight,
        keymap.of([indentWithTab]),
        markdown({ codeLanguages: [mermaidDesc, ...languages] }),
        EditorView.lineWrapping,
        EditorView.updateListener.of((u) => {
          if (u.docChanged) {
            const doc = activeDoc();
            if (doc) {
              doc.body = u.state.doc.toString();
              doc.updated_at = Date.now();
              scheduleRender();
              scheduleSave();
              scheduleOutline();
            }
          }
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
  if (pv) pv.style.fontSize = state.fontPx + 'px';
  scheduleRender();
}
window.addEventListener('keydown', (e) => {
  if (!(e.ctrlKey && e.shiftKey)) return;
  const dec = e.key === '<' || e.key === ',' || e.code === 'Comma';
  const inc = e.key === '>' || e.key === '.' || e.code === 'Period';
  if (!dec && !inc) return;
  e.preventDefault();
  state.fontPx = Math.min(26, Math.max(10, state.fontPx + (inc ? 1 : -1)));
  localStorage.setItem('md-font-px', String(state.fontPx));
  applyFontPx();
  showToast('文字サイズ ' + state.fontPx + 'px');
});

/* ================= fold buttons / marp zoom controls ================= */
$('btn-fold-all').addEventListener('click', () => { if (state.editor) foldAll(state.editor); });
$('btn-unfold-all').addEventListener('click', () => { if (state.editor) unfoldAll(state.editor); });
