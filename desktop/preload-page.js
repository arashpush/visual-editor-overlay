const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('__veHostBridge', {
  syncTabState: (patchPayload) => ipcRenderer.send('ve:tab-state', patchPayload),
  requestAllTabsPatch: () => ipcRenderer.invoke('ve:get-all-patch'),
  onUniversalSync: (cb) => ipcRenderer.on('ve:universal-sync', (_event, payload) => cb(payload)),
  onEditorCommand: (cb) => ipcRenderer.on('ve:editor-cmd', (_event, cmd) => cb(cmd)),
});
