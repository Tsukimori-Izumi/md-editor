// Bundles src/ into renderer/. The version list shown under ヘルプ > バージョン情報
// is read from the packages that really go into the bundle.
const fs = require('fs');
const path = require('path');
const esbuild = require('esbuild');

const pkg = require('./package.json');
const versionOf = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, 'node_modules', name, 'package.json'), 'utf8')).version;
const info = {
  version: pkg.version,
  release: pkg.release,
  parts: {
    Mermaid: versionOf('mermaid'),
    'Marp Core': versionOf('@marp-team/marp-core'),
    CodeMirror: versionOf('codemirror')
  }
};

fs.rmSync(path.join(__dirname, 'renderer'), { recursive: true, force: true });
esbuild.build({
  entryPoints: ['src/renderer.js'], absWorkingDir: __dirname, outdir: 'renderer',
  bundle: true, platform: 'browser', format: 'esm', splitting: true, minify: true,
  define: { __APP_INFO__: JSON.stringify(info) }, logLevel: 'info', logLimit: 20
}).catch(() => process.exit(1));
