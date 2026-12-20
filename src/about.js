/* ヘルプ > バージョン情報 */
import { $ } from './dom.js';
import { showToast } from './ui.js';

const info = __APP_INFO__; // filled in by bundle.cjs
const parts = { ...info.parts, ...window.api.versions };
const version = info.version + '（v' + info.release + '）';

$('about-version').textContent = 'バージョン ' + version;
Object.entries(parts).forEach(([name, value]) => {
  const dt = document.createElement('dt');
  const dd = document.createElement('dd');
  dt.textContent = name;
  dd.textContent = value;
  $('about-parts').append(dt, dd);
});

$('btn-about').addEventListener('click', () => $('about').showModal());
$('about-close').addEventListener('click', () => $('about').close());
$('about').addEventListener('mousedown', (e) => { if (e.target === $('about')) $('about').close(); }); // backdrop
$('about-copy').addEventListener('click', async () => {
  const text = ['Merument ' + version, ...Object.entries(parts).map(([n, v]) => n + ' ' + v)].join('\n');
  const btn = $('about-copy');
  try {
    await navigator.clipboard.writeText(text);
    btn.textContent = '✓ コピーしました';
    setTimeout(() => { btn.textContent = '情報をコピー'; }, 1500);
  } catch (e) { $('about').close(); showToast('コピーできませんでした'); }
});
