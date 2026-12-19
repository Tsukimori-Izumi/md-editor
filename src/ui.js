/* Status text, toast and choice dialog */
import { $ } from './dom.js';

export function setSaveStatus(t) {
  const el = $('save-status');
  el.textContent = t;
  el.classList.toggle('saving', t.indexOf('保存中') === 0);
}

let toastTimer = null;
export function showToast(msg) {
  const t = $('toast');
  if (!t) return;
  t.textContent = msg;
  t.classList.remove('hidden');
  requestAnimationFrame(() => t.classList.add('show'));
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    t.classList.remove('show');
    setTimeout(() => t.classList.add('hidden'), 220);
  }, 2200);
}

export function showChoice(msg, labels) {
  return new Promise((resolve) => {
    $('choice-msg').textContent = msg;
    const box = $('choice-btns');
    box.innerHTML = '';
    labels.forEach((label, i) => {
      const b = document.createElement('button');
      b.textContent = label;
      if (i === 0) b.className = 'primary';
      b.addEventListener('click', () => { $('choice').classList.add('hidden'); resolve(i); });
      box.appendChild(b);
    });
    $('choice').classList.remove('hidden');
  });
}
