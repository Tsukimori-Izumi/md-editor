/* Dates: today (Ctrl+;) and a small calendar opened at the cursor */
import { $ } from './dom.js';
import { state } from './state.js';

const dialog = $('calendar');
const grid = $('cal-days');
const pad = (n) => String(n).padStart(2, '0');
const iso = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
let current = new Date(); // the day that has the keyboard focus

function insertDate(date) {
  const view = state.editor;
  view.dispatch(view.state.replaceSelection(iso(date)), { scrollIntoView: true, userEvent: 'input' });
}
export const insertToday = () => insertDate(new Date());

function show(date, focus = true) {
  current = date;
  const y = date.getFullYear();
  const m = date.getMonth();
  const today = iso(new Date());
  $('cal-title').textContent = y + '年' + (m + 1) + '月';
  grid.innerHTML = '';
  for (let day = 1, last = new Date(y, m + 1, 0).getDate(); day <= last; day++) {
    const d = new Date(y, m, day);
    const b = document.createElement('button');
    b.textContent = day;
    b.dataset.day = day;
    b.tabIndex = day === date.getDate() ? 0 : -1;
    b.setAttribute('aria-label', d.toLocaleDateString('ja-JP', { dateStyle: 'full' }));
    if (day === 1) b.style.gridColumnStart = d.getDay() + 1;
    if (iso(d) === today) b.setAttribute('aria-current', 'date');
    grid.appendChild(b);
  }
  if (focus) grid.children[date.getDate() - 1].focus();
}

// the same day in another month, or that month's last day (Jan 31 -> Feb 28)
function addMonths(date, n) {
  const last = new Date(date.getFullYear(), date.getMonth() + n + 1, 0).getDate();
  return new Date(date.getFullYear(), date.getMonth() + n, Math.min(date.getDate(), last));
}
const addDays = (date, n) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + n);

function pick(date) {
  dialog.close();
  insertDate(date);
}

export function openCalendar() {
  if (dialog.open) return;
  const view = state.editor;
  const at = view.coordsAtPos(view.state.selection.main.head) || view.dom.getBoundingClientRect();
  dialog.showModal();
  show(new Date());
  const { offsetWidth: w, offsetHeight: h } = dialog;
  const below = at.bottom + 6;
  const top = below + h <= innerHeight - 8 ? below : at.top - h - 6;
  dialog.style.left = Math.max(8, Math.min(at.left, innerWidth - w - 8)) + 'px';
  dialog.style.top = Math.max(8, Math.min(top, innerHeight - h - 8)) + 'px';
}

grid.addEventListener('click', (e) => {
  if (e.target.dataset.day) pick(new Date(current.getFullYear(), current.getMonth(), +e.target.dataset.day));
});
grid.addEventListener('keydown', (e) => {
  const days = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  const months = { PageUp: -1, PageDown: 1 }[e.key];
  if (!days && !months) return;
  e.preventDefault();
  show(days ? addDays(current, days) : addMonths(current, months));
});
dialog.querySelectorAll('[data-months]').forEach((b) =>
  b.addEventListener('click', () => show(addMonths(current, +b.dataset.months), false)));
$('cal-today').addEventListener('click', () => pick(new Date()));
dialog.addEventListener('mousedown', (e) => { if (e.target === dialog) dialog.close(); }); // backdrop
dialog.addEventListener('close', () => { if (state.editor) state.editor.focus(); });
