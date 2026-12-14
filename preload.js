const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('api', {
  loadDocs: () => ipcRenderer.invoke('docs:load'),
  saveDocs: (data) => ipcRenderer.invoke('docs:save', data),
  saveFile: (opts) => ipcRenderer.invoke('file:save', opts),
  openMd: () => ipcRenderer.invoke('file:openMd'),
  generatePdf: (opts) => ipcRenderer.invoke('pdf:generate', opts)
});
