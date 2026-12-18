const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('atolyeDesktop', {
  chooseProject: () => ipcRenderer.invoke('project:choose'),
  createSample: () => ipcRenderer.invoke('project:sample'),
});
