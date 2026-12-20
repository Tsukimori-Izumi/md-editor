/* PDF / Markdown / HTML export and copy */
import DOMPurify from 'dompurify';
import { waitForMermaid } from './diagrams.js';
import { $ } from './dom.js';
import { effectiveMode, parseFrontMatter } from './front-matter.js';
import { collectSlides, waitForPreview } from './preview.js';
import { activeDoc, previewFontPx, state } from './state.js';
import { setSaveStatus, showToast } from './ui.js';

$('btn-pdf').addEventListener('click', async () => {
  const doc = activeDoc();
  if (!doc) return;
  const btn = $('btn-pdf');
  if (btn.disabled) return;
  btn.disabled = true;
  const origLabel = btn.textContent;
  btn.textContent = '生成中...';
  try {
    await waitForPreview();
    await waitForMermaid($('preview'));
    const mode = effectiveMode(doc);
    const area = $('print-area');
    area.innerHTML = '';
    let opts;
    if (mode === 'marp') {
      const { fm } = parseFrontMatter(doc.body);
      const is43 = fm.size === '4:3';
      const wMm = 280;
      const hMm = is43 ? 210 : 157.5;
      const slides = collectSlides();
      // Marp's own @page size (1280x720px) would shrink the slides, so override it
      const pageCss = `@page{size:${wMm}mm ${hMm}mm;margin:0}`;
      area.innerHTML = '<style>' + state.currentDeckCss + pageCss + '</style>' + slides.map((s) =>
        `<div class="print-slide" style="width:${wMm}mm;height:${hMm}mm"><div class="marpit">${s}</div></div>`).join('');
      opts = {
        // printToPDF takes inches; the size is already wide, and landscape:true would swap it
        landscape: false,
        pageSize: { width: wMm / 25.4, height: hMm / 25.4 },
        defaultName: (doc.title || 'slides') + '.pdf'
      };
    } else {
      const div = document.createElement('div');
      div.className = 'print-doc';
      div.innerHTML = $('preview').innerHTML;
      // diagrams are drawn at the preview's text size; print them at the PDF's (14px)
      div.querySelectorAll('.mermaid-block svg').forEach((svg) => {
        const w = parseFloat(svg.style.width);
        if (w) svg.style.width = (w * 14 / previewFontPx()) + 'px';
      });
      area.appendChild(div);
      opts = { landscape: false, pageSize: 'A4', defaultName: (doc.title || 'document') + '.pdf' };
    }
    document.body.classList.add('printing');
    await new Promise((r) => setTimeout(r, 350));
    try {
      const ok = await window.api.generatePdf(opts);
      if (ok) showToast('PDFを保存しました');
    } finally {
      document.body.classList.remove('printing');
      area.innerHTML = '';
    }
  } finally {
    btn.disabled = false;
    btn.textContent = origLabel;
  }
});

$('btn-export-md').addEventListener('click', async () => {
  const d = activeDoc();
  if (!d) return;
  const savedPath = await window.api.saveFile({
    defaultName: (d.title || 'document') + '.md',
    content: d.body,
    filters: [{ name: 'Markdown', extensions: ['md'] }]
  });
  if (savedPath) showToast('コピーを保存しました（Vault内の元文書はそのままです）');
});
$('btn-export-html').addEventListener('click', async () => {
  const d = activeDoc();
  if (!d) return;
  await waitForPreview();
  await waitForMermaid($('preview'));
  let cssText = '';
  document.querySelectorAll('style').forEach((s) => { cssText += s.textContent + '\n'; });
  const html = '<!DOCTYPE html>\n<html lang="ja">\n<head>\n<meta charset="UTF-8">\n<title>' +
    DOMPurify.sanitize(d.title || 'document') + '</title>\n<style>\n' + cssText +
    '\nbody{font-family:"Noto Sans JP","Yu Gothic UI","Yu Gothic",sans-serif;max-width:900px;margin:24px auto;line-height:1.7;padding:0 16px;}\n</style>\n</head>\n<body>\n' +
    $('preview').innerHTML + '\n</body>\n</html>';
  const ok = await window.api.saveFile({
    defaultName: (d.title || 'document') + '.html',
    content: html,
    filters: [{ name: 'HTML', extensions: ['html'] }]
  });
  if (ok) showToast('HTMLファイルを保存しました');
});
$('btn-copy').addEventListener('click', async () => {
  const d = activeDoc();
  if (!d) return;
  const btn = $('btn-copy');
  try {
    await navigator.clipboard.writeText(d.body);
    setSaveStatus('本文をコピーしました');
    const orig = btn.textContent;
    btn.textContent = '✓ コピーしました';
    setTimeout(() => { btn.textContent = orig; }, 1200);
  }
  catch (e) { setSaveStatus('コピーに失敗しました'); }
});
