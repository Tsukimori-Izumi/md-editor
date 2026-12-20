/* Ctrl+F search inside the PDF viewer.
   The PDF lives in its own <webview>, so a search never matches the app's own UI. */
import { $ } from './dom.js';
import { activeDoc } from './state.js';

const bar = $('pdf-find');
const input = $('pdf-find-input');
const count = $('pdf-find-count');
let view = null;
let searched = ''; // text of the running search session ('' = none)
let timer = null;

const isOpen = () => !bar.classList.contains('hidden');

function clearMatches() {
  clearTimeout(timer);
  if (searched && view) view.stopFindInPage('clearSelection');
  searched = '';
  count.textContent = '';
  bar.classList.remove('none');
}

async function search(forward = true) {
  clearTimeout(timer);
  const text = input.value;
  if (!view) return;
  if (!text) { clearMatches(); return; }
  const isNew = text !== searched;
  searched = text;
  if (isNew) {
    // the viewer's toolbar and thumbnails contain text too; keep it out of the results
    const target = view;
    await window.api.setPdfFindMode({ id: target.getWebContentsId(), on: true });
    if (target !== view || searched !== text) return;
  }
  view.findInPage(text, { findNext: isNew, forward });
}

export function openFind() {
  const doc = activeDoc();
  if (!doc || doc.kind !== 'pdf' || !view) return;
  bar.classList.remove('hidden');
  input.focus();
  input.select();
  if (input.value && input.value !== searched) search();
}

function closeFind() {
  if (!isOpen()) return;
  clearMatches();
  bar.classList.add('hidden');
  if (view) {
    window.api.setPdfFindMode({ id: view.getWebContentsId(), on: false });
    view.focus();
  }
}

/* called by the preview whenever the shown PDF changes; null = no PDF */
export function attachPdfView(webview) {
  clearTimeout(timer);
  view = null;
  searched = '';
  count.textContent = '';
  bar.classList.remove('none');
  bar.classList.add('hidden');
  if (!webview) return;
  webview.addEventListener('dom-ready', () => { if (webview.isConnected) view = webview; }, { once: true });
  webview.addEventListener('found-in-page', (e) => {
    const r = e.result;
    if (webview !== view || !searched || !r.finalUpdate) return;
    bar.classList.toggle('none', r.matches === 0);
    count.textContent = r.matches ? r.activeMatchOrdinal + ' / ' + r.matches + '件' : '見つかりません';
  });
}

input.addEventListener('input', (e) => {
  clearTimeout(timer);
  if (!e.isComposing) timer = setTimeout(search, 200);
});
input.addEventListener('compositionend', () => {
  clearTimeout(timer);
  timer = setTimeout(search, 200);
});
bar.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.key === 'Enter' && e.target === input) { e.preventDefault(); search(!e.shiftKey); }
  else if (e.key === 'Escape') { e.preventDefault(); closeFind(); }
});
$('pdf-find-prev').addEventListener('click', () => search(false));
$('pdf-find-next').addEventListener('click', () => search(true));
$('pdf-find-close').addEventListener('click', closeFind);

function handleKey(key, shift) {
  if (key === 'find') openFind();
  else if (key === 'next' && isOpen()) search(!shift);
  else if (key === 'close') closeFind();
}
window.addEventListener('keydown', (e) => {
  const doc = activeDoc();
  if (!doc || doc.kind !== 'pdf') return;
  if (e.ctrlKey && !e.shiftKey && !e.altKey && e.key.toLowerCase() === 'f') { e.preventDefault(); handleKey('find'); }
  else if (e.key === 'F3') { e.preventDefault(); handleKey('next', e.shiftKey); }
});
// same keys while the PDF itself has the focus (they never reach this window)
window.api.onPdfKey(({ key, shift }) => handleKey(key, shift));
