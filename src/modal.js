/* Diagram modal: enlarge, save as SVG / PNG */
import { $ } from './dom.js';

let modalSvg = '';

export function openModal(svg) {
  modalSvg = svg;
  $('modal-body').innerHTML = svg;
  $('modal').classList.remove('hidden');
}
$('modal-close').addEventListener('click', () => {
  $('modal').classList.add('hidden');
  $('modal-body').innerHTML = '';
  modalSvg = '';
});
$('modal-svg').addEventListener('click', async () => {
  await window.api.saveFile({
    defaultName: 'figure.svg',
    content: modalSvg,
    filters: [{ name: 'SVG', extensions: ['svg'] }]
  });
});
$('modal-png').addEventListener('click', async () => {
  const blob = new Blob([modalSvg], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const img = new Image();
  await new Promise((res, rej) => { img.onload = res; img.onerror = rej; img.src = url; });
  const scale = 2;
  const canvas = document.createElement('canvas');
  canvas.width = (img.width || 800) * scale;
  canvas.height = (img.height || 600) * scale;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  URL.revokeObjectURL(url);
  const pngBlob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
  const buf = new Uint8Array(await pngBlob.arrayBuffer());
  await window.api.saveFile({
    defaultName: 'figure.png',
    content: buf,
    binary: true,
    filters: [{ name: 'PNG', extensions: ['png'] }]
  });
});
