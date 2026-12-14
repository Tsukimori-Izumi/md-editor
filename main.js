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
  return true;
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
    body: fs.readFileSync(p, 'utf8')
  }));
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
