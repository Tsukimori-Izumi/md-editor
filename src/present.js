/* Fullscreen presentation */
import { waitForMermaid } from './diagrams.js';
import { $ } from './dom.js';
import { collectSlides, waitForPreview } from './preview.js';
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
  await waitForPreview();
  await waitForMermaid($('preview'));
  state.currentSlides = collectSlides();
  if (!state.currentSlides.length) return;
  $('present').classList.remove('hidden');
  showPresent(0);
  $('present').requestFullscreen && $('present').requestFullscreen().catch(() => {});
});
function exitPresent() {
  closeOverview();
  $('present').classList.add('hidden');
  $('present-stage').innerHTML = '';
  state.currentSlides = [];
  if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
}

/* ---- slide overview: thumbnails of every slide, click to jump ---- */
function openOverview() {
  const ov = $('present-overview');
  ov.innerHTML = '<style>' + state.currentDeckCss + '</style>' + state.currentSlides.map((s, i) =>
    '<div class="ov-cell' + (i === presentIdx ? ' current' : '') + '" data-i="' + i + '" tabindex="0">' +
    '<div class="marpit">' + s + '</div><span class="ov-num">' + (i + 1) + '</span></div>'
  ).join('');
  ov.querySelectorAll('.ov-cell').forEach((cell) => {
    const jump = () => { showPresent(parseInt(cell.dataset.i, 10)); closeOverview(); };
    cell.addEventListener('click', jump);
    cell.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.stopPropagation(); jump(); } });
  });
  ov.classList.remove('hidden');
  $('present-stage').classList.add('hidden');
  const cur = ov.querySelector('.ov-cell.current');
  if (cur) cur.scrollIntoView({ block: 'center' });
}
function closeOverview() {
  $('present-overview').classList.add('hidden');
  $('present-overview').innerHTML = '';
  $('present-stage').classList.remove('hidden');
}
function overviewOpen() { return !$('present-overview').classList.contains('hidden'); }
function toggleOverview() { overviewOpen() ? closeOverview() : openOverview(); }
$('present-overview-btn').addEventListener('click', toggleOverview);
$('present-exit').addEventListener('click', exitPresent);
$('present-prev').addEventListener('click', () => showPresent(presentIdx - 1));
$('present-next').addEventListener('click', () => showPresent(presentIdx + 1));
document.addEventListener('keydown', (e) => {
  if ($('present').classList.contains('hidden')) return;
  if (e.key === 'Escape') { overviewOpen() ? closeOverview() : exitPresent(); return; }
  if (e.key.toLowerCase() === 'g') { toggleOverview(); return; }
  if (overviewOpen()) return;
  if (e.key === 'ArrowRight' || e.key === ' ') showPresent(presentIdx + 1);
  if (e.key === 'ArrowLeft') showPresent(presentIdx - 1);
});
