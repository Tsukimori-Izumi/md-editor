/* markdown-it setup and preview image path fixup */
import MarkdownIt from 'markdown-it';
import taskLists from 'markdown-it-task-lists';

// highlight.js is loaded with the first document that has a fenced code language
let hljs = null;
let hljsLoad = null;
export function needsHighlighter(body) {
  return !hljs && /(```|~~~)[ \t]*(?!mermaid\b)[\w+#-]/.test(body);
}
export function loadHighlighter() {
  if (!hljsLoad) {
    hljsLoad = import('highlight.js').then((m) => { hljs = m.default; });
    hljsLoad.catch(() => { hljsLoad = null; });
  }
  return hljsLoad;
}

/* ================= markdown-it ================= */
export const md = new MarkdownIt({
  html: true,
  linkify: true,
  highlight(str, lang) {
    if (lang && hljs && hljs.getLanguage(lang)) {
      try { return '<pre><code class="hljs">' + hljs.highlight(str, { language: lang }).value + '</code></pre>'; }
      catch (e) { /* fallthrough */ }
    }
    return '<pre><code class="hljs">' + md.utils.escapeHtml(str) + '</code></pre>';
  }
}).use(taskLists, { enabled: false });

const defaultFence = md.renderer.rules.fence.bind(md.renderer.rules);
md.renderer.rules.fence = (tokens, idx, options, env, self) => {
  const t = tokens[idx];
  if ((t.info || '').trim() === 'mermaid') {
    const i = env.mermaidBlocks.push(t.content) - 1;
    return `<div class="mermaid-block" data-idx="${i}"><div class="mmd-loading">図を描画中...</div></div>`;
  }
  return defaultFence(tokens, idx, options, env, self);
};

/* ================= preview images (relative src -> file:// of the linked doc) ================= */
const defaultImageRule = md.renderer.rules.image.bind(md.renderer.rules);
md.renderer.rules.image = (tokens, idx, options, env, self) => {
  tokens[idx].attrSet('data-imgsrc', tokens[idx].attrGet('src') || '');
  return defaultImageRule(tokens, idx, options, env, self);
};
export function fixupImages(container, doc) {
  container.querySelectorAll('img').forEach((img) => {
    const raw = img.getAttribute('data-imgsrc') || img.getAttribute('src') || '';
    if (!raw || /^(https?:|data:|blob:|file:)/i.test(raw)) return;
    if (!doc || !doc.file_path) return;
    const dir = doc.file_path.replace(/\\/g, '/').replace(/\/[^/]*$/, '');
    img.src = encodeURI('file:///' + dir + '/' + raw.replace(/^\.\//, ''));
  });
}
