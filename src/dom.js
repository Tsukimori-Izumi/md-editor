/* DOM lookup helper */

export const $ = (id) => document.getElementById(id);

// Rebuilds a list without losing the keyboard position: items are matched by data-key.
export function rebuildKeepingFocus(box, build) {
  const key = box.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  box.innerHTML = '';
  build();
  if (key) [...box.querySelectorAll('[data-key]')].find((el) => el.dataset.key === key)?.focus();
}
