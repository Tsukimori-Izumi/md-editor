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
  onFileChanged: (cb) => ipcRenderer.on('file:changed', (_e, data) => cb(data))
});
