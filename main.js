const { app, BrowserWindow, ipcMain, dialog, shell, webContents, Menu } = require('electron');
const fs = require('fs');
const path = require('path');

let win = null;

function docsFile() {
  return path.join(app.getPath('userData'), 'documents.json');
}

function createWindow() {
  win = new BrowserWindow({
    width: 1440,
    height: 900,
    title: 'Merument',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
      webviewTag: true // PDF viewer only, see will-attach-webview below
    }
  });
  win.setMenuBarVisibility(false);
  // Ctrl+wheel / pinch must reach the page (Marp preview zoom), not Chromium's page zoom
  try { win.webContents.setVisualZoomLevelLimits(1, 1); } catch (e) { /* older runtime */ }
  win.webContents.on('will-attach-webview', (e, prefs, params) => {
    delete prefs.preload;
    prefs.nodeIntegration = false;
    prefs.contextIsolation = true;
    prefs.sandbox = true;
    if (!/^file:\/\/\/[^?#]+\.pdf$/i.test(params.src)) e.preventDefault();
  });
  win.webContents.on('did-attach-webview', (_e, guest) => setupPdfGuest(guest));
  win.loadFile('index.html');
}

// ---- PDF viewer (webview) ----
function setupPdfGuest(guest) {
  const openLink = (url) => { if (/^(https?|mailto):/i.test(url)) shell.openExternal(url); };
  guest.setWindowOpenHandler(({ url }) => { openLink(url); return { action: 'deny' }; });
  guest.on('will-navigate', (e) => {
    if (e.url.split('#')[0] === guest.getURL().split('#')[0]) return;
    e.preventDefault();
    openLink(e.url);
  });
  // keys pressed inside the PDF never reach the app page: forward the search keys
  guest.on('before-input-event', (e, input) => {
    if (input.type !== 'keyDown') return;
    let key = null;
    if (input.control && !input.shift && !input.alt && input.key.toLowerCase() === 'f') key = 'find';
    else if (input.control && !input.shift && !input.alt && input.key.toLowerCase() === 'p') key = 'palette';
    else if (input.key === 'F3') key = 'next';
    else if (input.key === 'Escape') key = 'close';
    if (!key) return;
    if (key !== 'close') e.preventDefault();
    if ((key === 'find' || key === 'palette') && win) win.webContents.focus();
    if (win) win.webContents.send('pdf:key', { key, shift: input.shift });
  });
}

// While searching, make the viewer's own text (title, page numbers, outline)
// inert: find-in-page skips inert content, so only the PDF body is matched.
function pdfFindModeScript(on) {
  return `(() => {
    const sheet = window.__findSheet || (window.__findSheet = new CSSStyleSheet());
    sheet.replaceSync(${on} ? '#title, #divider, #pagelength, #pageNumber { interactivity: inert; }' : '');
    const walk = (root) => {
      if (!root.adoptedStyleSheets.includes(sheet)) root.adoptedStyleSheets = [...root.adoptedStyleSheets, sheet];
      root.querySelectorAll('*').forEach((n) => { if (n.shadowRoot) walk(n.shadowRoot); });
    };
    walk(document);
  })()`;
}
ipcMain.handle('pdf:findMode', async (_e, opts) => {
  const guest = webContents.fromId(opts.id);
  if (!guest || guest.getType() !== 'webview') return false;
  const viewer = guest.mainFrame.framesInSubtree.find((f) => f.url.startsWith('chrome-extension://'));
  if (!viewer) return false;
  try { await viewer.executeJavaScript(pdfFindModeScript(!!opts.on)); } catch (e) { return false; }
  return true;
});

app.whenReady().then(createWindow);
app.on('window-all-closed', () => app.quit());
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) createWindow();
});

// ---- documents storage (userData/documents.json) ----
ipcMain.handle('docs:load', async () => {
  try {
    const raw = fs.readFileSync(docsFile(), 'utf8');
    return JSON.parse(raw);
  } catch (e) {
    return null;
  }
});

ipcMain.handle('docs:save', async (_e, data) => {
  fs.mkdirSync(path.dirname(docsFile()), { recursive: true });
  fs.writeFileSync(docsFile(), JSON.stringify(data), 'utf8');
  return true;
});

// ---- generic file save (md / html / svg / png / txt) ----
ipcMain.handle('file:save', async (_e, opts) => {
  const { defaultName, content, filters, binary } = opts;
  const res = await dialog.showSaveDialog(win, {
    defaultPath: defaultName,
    filters: filters || [{ name: 'All Files', extensions: ['*'] }]
  });
  if (res.canceled || !res.filePath) return false;
  if (binary) {
    fs.writeFileSync(res.filePath, Buffer.from(content));
  } else {
    fs.writeFileSync(res.filePath, content, 'utf8');
  }
  return res.filePath;
});

// ---- md import via dialog ----
ipcMain.handle('file:openMd', async () => {
  const res = await dialog.showOpenDialog(win, {
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: 'Markdown', extensions: ['md', 'markdown', 'txt'] }]
  });
  if (res.canceled) return [];
  return res.filePaths.map((p) => ({
    name: path.basename(p),
    path: p,
    body: fs.readFileSync(p, 'utf8')
  }));
});

// ---- linked file: direct write / read (Ctrl+S overwrite, reload) ----
ipcMain.handle('file:write', async (_e, opts) => {
  fs.writeFileSync(opts.path, opts.content, 'utf8');
  knownContent.set(opts.path, opts.content);
  return true;
});
ipcMain.handle('file:read', async (_e, opts) => {
  const body = fs.readFileSync(opts.path, 'utf8');
  knownContent.set(opts.path, body);
  return body;
});

// ---- linked file watching (external change detection) ----
// knownContent holds the last content we wrote or read; a watch event whose
// on-disk content differs is a genuine external change.
const knownContent = new Map();
const watchers = new Map();
ipcMain.handle('watch:set', async (_e, opts) => {
  knownContent.set(opts.path, opts.content);
  if (watchers.has(opts.path)) return true;
  let timer = null;
  try {
    const w = fs.watch(opts.path, () => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(() => {
        let cur = null;
        try { cur = fs.readFileSync(opts.path, 'utf8'); } catch (e) { return; }
        if (cur !== knownContent.get(opts.path)) {
          knownContent.set(opts.path, cur);
          if (win) win.webContents.send('file:changed', { path: opts.path });
        }
      }, 300);
    });
    w.on('error', () => {});
    watchers.set(opts.path, w);
  } catch (e) { /* file may not exist yet */ }
  return true;
});
ipcMain.handle('watch:clear', async (_e, opts) => {
  const w = watchers.get(opts.path);
  if (w) { try { w.close(); } catch (e) {} watchers.delete(opts.path); }
  knownContent.delete(opts.path);
  return true;
});

// ---- pasted / dropped images ----
const stampCounters = new Map();
function imageStampName(ext) {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const stamp = d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes());
  const n = (stampCounters.get(stamp) || 0) + 1;
  stampCounters.set(stamp, n);
  return stamp + '-' + p(n) + '.' + ext;
}
ipcMain.handle('image:save', async (_e, opts) => {
  const name = imageStampName(opts.ext || 'png');
  const dir = opts.docPath
    ? path.join(path.dirname(opts.docPath), 'assets')
    : path.join(app.getPath('userData'), 'temp-assets');
  fs.mkdirSync(dir, { recursive: true });
  const abs = path.join(dir, name);
  fs.writeFileSync(abs, Buffer.from(opts.bytes));
  return {
    name,
    abs,
    rel: opts.docPath ? 'assets/' + name : null,
    url: 'file:///' + abs.replace(/\\/g, '/')
  };
});
ipcMain.handle('image:moveTemp', async (_e, opts) => {
  const dir = path.join(path.dirname(opts.docPath), 'assets');
  fs.mkdirSync(dir, { recursive: true });
  const map = {};
  for (const item of opts.items || []) {
    let finalName = item.name;
    let dest = path.join(dir, finalName);
    let i = 2;
    while (fs.existsSync(dest) && path.resolve(dest) !== path.resolve(item.abs)) {
      const dot = item.name.lastIndexOf('.');
      finalName = item.name.slice(0, dot) + '-' + i + item.name.slice(dot);
      dest = path.join(dir, finalName);
      i++;
    }
    try { fs.renameSync(item.abs, dest); } catch (e) { try { fs.copyFileSync(item.abs, dest); fs.unlinkSync(item.abs); } catch (e2) {} }
    map[item.abs] = 'assets/' + finalName;
  }
  return map;
});

// ---- vault (Obsidian-style folder of .md files) ----
ipcMain.handle('vault:pick', async () => {
  const res = await dialog.showOpenDialog(win, { properties: ['openDirectory', 'createDirectory'] });
  if (res.canceled || !res.filePaths.length) return null;
  return res.filePaths[0];
});

const MD_EXTS = ['.md', '.markdown', '.txt'];
function scanDir(dir) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch (e) { return []; }
  const out = [];
  for (const ent of entries) {
    if (ent.name.startsWith('.')) continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      const children = scanDir(p);
      if (children.length) out.push({ type: 'dir', name: ent.name, path: p, children });
    } else if (MD_EXTS.includes(path.extname(ent.name).toLowerCase())) {
      let body = '';
      let mtime = 0;
      let unloaded = true;
      try {
        const st = fs.statSync(p);
        mtime = st.mtimeMs;
        if (st.size <= 5 * 1024 * 1024) { body = fs.readFileSync(p, 'utf8'); unloaded = false; }
      } catch (e) { /* unreadable file: stays unloaded */ }
      if (!unloaded) knownContent.set(p, body);
      out.push({ type: 'file', name: ent.name, path: p, body, mtime, unloaded }); // unloaded: read when opened
    } else if (path.extname(ent.name).toLowerCase() === '.pdf') {
      let mtime = 0;
      try { mtime = fs.statSync(p).mtimeMs; } catch (e) { /* ignore */ }
      out.push({ type: 'file', name: ent.name, path: p, pdf: true, body: '', mtime });
    }
  }
  out.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name, 'ja') : a.type === 'dir' ? -1 : 1));
  return out;
}
ipcMain.handle('vault:scan', async (_e, opts) => scanDir(opts.root));

function uniqueFilePath(dir, base) {
  let candidate = path.join(dir, base + '.md');
  let i = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, base + ' ' + i + '.md');
    i++;
  }
  return candidate;
}
ipcMain.handle('file:create', async (_e, opts) => {
  const p = uniqueFilePath(opts.dir, opts.base || '無題');
  fs.writeFileSync(p, opts.content || '', 'utf8');
  knownContent.set(p, opts.content || '');
  return p;
});
ipcMain.handle('file:trash', async (_e, opts) => {
  await shell.trashItem(opts.path);
  knownContent.delete(opts.path);
  return true;
});
ipcMain.handle('file:openExternal', async (_e, opts) => {
  await shell.openPath(opts.path);
  return true;
});
ipcMain.handle('file:menu', async (_e, opts) => {
  const click = () => (opts.isRoot ? shell.openPath(opts.path) : shell.showItemInFolder(opts.path));
  Menu.buildFromTemplate([{ label: 'エクスプローラーで表示', click }]).popup({ window: win, x: opts.x, y: opts.y });
  return true;
});
// items: { id, label, hint } or null for a line; the choice goes back as its id (src/insert-menu.js)
ipcMain.handle('editor:menu', async (_e, opts) => {
  Menu.buildFromTemplate(opts.items.map((it) => (it ? {
    label: it.label, accelerator: it.hint, registerAccelerator: false,
    click: () => { if (win) win.webContents.send('editor:menu', it.id); }
  } : { type: 'separator' }))).popup({ window: win, x: opts.x, y: opts.y });
  return true;
});
ipcMain.handle('docs:mermaid', async () => {
  await shell.openExternal('https://mermaid.js.org/intro/');
  return true;
});
ipcMain.handle('file:rename', async (_e, opts) => {
  const dir = path.dirname(opts.path);
  const dest = uniqueFilePath(dir, opts.base || '無題');
  if (path.resolve(dest) === path.resolve(opts.path)) return opts.path;
  fs.renameSync(opts.path, dest);
  const body = knownContent.get(opts.path);
  knownContent.delete(opts.path);
  if (body !== undefined) knownContent.set(dest, body);
  return dest;
});

// Watch the whole vault; suppress events caused by our own writes by
// comparing against knownContent, exactly like the per-file watcher.
let vaultWatcher = null;
let vaultTimer = null;
ipcMain.handle('vault:watch', async (_e, opts) => {
  if (vaultWatcher) { try { vaultWatcher.close(); } catch (e) {} vaultWatcher = null; }
  if (!opts.root) return true;
  try {
    vaultWatcher = fs.watch(opts.root, { recursive: true }, (_evt, filename) => {
      if (!filename) return;
      const ext = path.extname(filename).toLowerCase();
      if (!MD_EXTS.includes(ext) && ext !== '.pdf') return;
      if (vaultTimer) clearTimeout(vaultTimer);
      vaultTimer = setTimeout(() => {
        const p = path.join(opts.root, filename);
        if (ext === '.pdf') { if (win) win.webContents.send('vault:changed', { path: p }); return; }
        let cur = null;
        try { cur = fs.readFileSync(p, 'utf8'); } catch (e) { /* deleted: still notify */ }
        if (cur !== null && cur === knownContent.get(p)) return;
        if (cur !== null) knownContent.set(p, cur);
        if (win) win.webContents.send('vault:changed', { path: p });
      }, 300);
    });
    vaultWatcher.on('error', () => {});
  } catch (e) { /* unsupported fs: no live updates */ }
  return true;
});

// ---- PDF: renderer prepares print layout first, then asks main to print ----
ipcMain.handle('pdf:generate', async (_e, opts) => {
  const { landscape, pageSize, defaultName } = opts;
  const pdfOpts = {
    printBackground: true,
    landscape: !!landscape,
    margins: { marginType: 'none' },
    pageSize: pageSize || 'A4'
  };
  const data = await win.webContents.printToPDF(pdfOpts);
  const res = await dialog.showSaveDialog(win, {
    defaultPath: defaultName || 'document.pdf',
    filters: [{ name: 'PDF', extensions: ['pdf'] }]
  });
  if (res.canceled || !res.filePath) return false;
  fs.writeFileSync(res.filePath, data);
  return true;
});
