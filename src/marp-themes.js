/* Marp instance and custom slide themes */

/* ================= custom marp themes ================= */
const THEME_FONT = '"Noto Sans JP","Yu Gothic UI","Yu Gothic",sans-serif';
const CUSTOM_THEMES = {
  report: `/* @theme report */
@import 'default';
section { background:#ffffff; color:#1f2328; font-family:${THEME_FONT}; padding:56px 64px; }
h1 { color:#17457f; border-bottom:3px solid #2f6fd0; padding-bottom:10px; }
h2 { color:#17457f; border-bottom:1px solid #d3d8e0; padding-bottom:6px; }
a { color:#2f6fd0; }
code { background:#eef2f7; }
pre { background:#f6f8fa; }
blockquote { color:#57606a; border-left-color:#2f6fd0; }
section::after { color:#98a0ab; }`,
  midnight: `/* @theme midnight */
@import 'default';
section { background:#101623; color:#e6eaf2; font-family:${THEME_FONT}; padding:56px 64px; }
h1, h2, h3 { color:#8ab8ff; }
h1 { border-bottom:3px solid #2f6fd0; padding-bottom:10px; }
h2 { border-bottom:1px solid #2a364d; padding-bottom:6px; }
a { color:#7cc4ff; }
code { background:#1d2637; color:#f0c987; }
pre { background:#1d2637; }
pre code { color:#e6eaf2; }
blockquote { color:#aeb9cc; border-left-color:#2f6fd0; }
table th, table td { border-color:#33415c; }
section::after { color:#5b6b87; }`,
  sakura: `/* @theme sakura */
@import 'default';
section { background:#fff7fa; color:#4a2b35; font-family:${THEME_FONT}; padding:56px 64px; }
h1 { color:#d6336c; }
h2 { color:#b02557; border-bottom:2px solid #f7c9d8; padding-bottom:6px; }
a { color:#d6336c; }
code { background:#fdeef3; }
pre { background:#fdf1f5; }
blockquote { color:#8a5a68; border-left-color:#f0a6c0; }
section::after { color:#d79cae; }`,
  forest: `/* @theme forest */
@import 'default';
section { background:#f7faf5; color:#22331f; font-family:${THEME_FONT}; padding:56px 64px; }
h1 { color:#2e6b34; }
h2 { color:#2e6b34; border-bottom:2px solid #cfe3c8; padding-bottom:6px; }
a { color:#2e7d46; }
code { background:#eaf3e4; }
pre { background:#eff6ea; }
blockquote { color:#55704f; border-left-color:#8fbc7a; }
section::after { color:#93ad8b; }`
};

// Marp Core (with its math engines) is large: load it when the first deck is shown
export let marp = null;
let marpLoad = null;
export function loadMarp() {
  if (!marpLoad) {
    marpLoad = import('@marp-team/marp-core').then(({ default: { Marp } }) => { // CommonJS package
      const m = new Marp({ html: true });
      Object.values(CUSTOM_THEMES).forEach((css) => { try { m.themeSet.add(css); } catch (e) { /* theme rejected: built-ins still work */ } });
      marp = m;
    });
    marpLoad.catch(() => { marpLoad = null; });
  }
  return marpLoad;
}
export const THEME_NAMES = ['default', 'gaia', 'uncover'].concat(Object.keys(CUSTOM_THEMES));
