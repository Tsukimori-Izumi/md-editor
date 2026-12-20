/* Application state shared between modules */
export const state = {
  docs: [],
  activeId: null,
  editor: null,
  vaultPath: null,
  vaultTree: null,
  openTabs: [],
  overrides: {},
  lastPath: null,
  pendingLegacy: null,
  currentSlides: [], // svg outerHTML strings for present/print
  currentDeckCss: '', // marp theme css: slide svgs are meaningless without it (bg/text colors live in the theme)
  mermaidOffset: parseInt(localStorage.getItem('md-mermaid-offset') || '0', 10) || 0,
  marpZoom: parseFloat(localStorage.getItem('md-marp-zoom') || '1') || 1,
  docZoom: parseFloat(localStorage.getItem('md-doc-zoom') || '1') || 1,
  fontPx: parseInt(localStorage.getItem('md-font-px') || '15', 10) || 15, // editor text
};

// the preview is read as finished text, so it is set slightly larger than the source
export const previewFontPx = () => state.fontPx + 1;

export const activeDoc = () => state.docs.find((d) => d.id === state.activeId) || null;
