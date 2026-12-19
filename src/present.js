/* Fullscreen presentation */
import { waitForMermaid } from './diagrams.js';
import { $ } from './dom.js';
import { collectSlides } from './preview.js';
import { state } from './state.js';

let presentIdx = 0;
function showPresent(i) {
  if (!state.currentSlides.length) return;
  presentIdx = Math.max(0, Math.min(i, state.currentSlides.length - 1));
  // theme css selectors are all scoped to `div.marpit > svg > ...`:
  // the wrapper must be rebuilt or no rule matches (black slide)
  $('present-stage').innerHTML = '<style>' + state.currentDeckCss + '</style><div class="marpit">' + state.currentSlides[presentIdx] + '</div>';
  const svg = $('present-stage').querySelector('svg');
  if (svg) {
    // re-hydrate mermaid inside presented slide clone is not needed: clone carries rendered svg
  }
  $('present-count').textContent = (presentIdx + 1) + ' / ' + state.currentSlides.length;
}
$('btn-present').addEventListener('click', async () => {
  await waitForMermaid($('preview'));
  state.currentSlides = collectSlides();
  if (!state.currentSlides.length) return;
  $('present').classList.remove('hidden');
  showPresent(0);
  $('present').requestFullscreen && $('present').requestFullscreen().catch(() => {});
});
function exitPresent() {
  $('present').classList.add('hidden');
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}
$('present-exit').addEventListener('click', exitPresent);
$('present-prev').addEventListener('click', () => showPresent(presentIdx - 1));
$('present-next').addEventListener('click', () => showPresent(presentIdx + 1));
document.addEventListener('keydown', (e) => {
  if ($('present').classList.contains('hidden')) return;
  if (e.key === 'ArrowRight' || e.key === ' ') showPresent(presentIdx + 1);
  if (e.key === 'ArrowLeft') showPresent(presentIdx - 1);
  if (e.key === 'Escape') exitPresent();
});
