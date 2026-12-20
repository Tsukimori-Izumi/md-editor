const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  loadDocs: () => ipcRenderer.invoke('docs:load'),
  saveDocs: (data) => ipcRenderer.invoke('docs:save', data),
  saveFile: (opts) => ipcRenderer.invoke('file:save', opts),
  openMd: () => ipcRenderer.invoke('file:openMd'),
  generatePdf: (opts) => ipcRenderer.invoke('pdf:generate', opts),
  writeFile: (opts) => ipcRenderer.invoke('file:write', opts),
  readFile: (opts) => ipcRenderer.invoke('file:read', opts),
  watchSet: (opts) => ipcRenderer.invoke('watch:set', opts),
  watchClear: (opts) => ipcRenderer.invoke('watch:clear', opts),
  saveImage: (opts) => ipcRenderer.invoke('image:save', opts),
  moveTempImages: (opts) => ipcRenderer.invoke('image:moveTemp', opts),
  onFileChanged: (cb) => ipcRenderer.on('file:changed', (_e, data) => cb(data)),
  pickVault: () => ipcRenderer.invoke('vault:pick'),
  scanVault: (opts) => ipcRenderer.invoke('vault:scan', opts),
  watchVault: (opts) => ipcRenderer.invoke('vault:watch', opts),
  createFile: (opts) => ipcRenderer.invoke('file:create', opts),
  trashFile: (opts) => ipcRenderer.invoke('file:trash', opts),
  openExternal: (opts) => ipcRenderer.invoke('file:openExternal', opts),
  renameFile: (opts) => ipcRenderer.invoke('file:rename', opts),
  setPdfFindMode: (opts) => ipcRenderer.invoke('pdf:findMode', opts),
  onPdfKey: (cb) => ipcRenderer.on('pdf:key', (_e, data) => cb(data)),
  onVaultChanged: (cb) => ipcRenderer.on('vault:changed', (_e, data) => cb(data))
});
