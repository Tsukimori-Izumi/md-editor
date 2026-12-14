const { app, BrowserWindow, ipcMain, dialog } = require('electron');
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
    title: 'MDエディタ',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });
  win.setMenuBarVisibility(false);
  win.loadFile('index.html');
}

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
