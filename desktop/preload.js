const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('veDesktop', {
  // Frame & Canvas navigation
  createFrame: (url, rect) => ipcRenderer.send('ve:create-frame', { url, rect }),
  cloneFrame: (frameId, preset) => ipcRenderer.send('ve:clone-frame', { frameId, preset }),
  enterFrame: (frameId) => ipcRenderer.send('ve:enter-frame', frameId),
  exitFrame: () => ipcRenderer.send('ve:exit-frame'),
  updateFrameRect: (frameId, rect) => ipcRenderer.send('ve:update-frame-rect', { frameId, rect }),
  closeFrame: (frameId) => ipcRenderer.send('ve:close-frame', frameId),

  // Canvas Groups
  createCanvasGroup: (name, frameIds) => ipcRenderer.send('ve:create-canvas-group', { name, frameIds }),
  renameCanvasGroup: (groupId, name) => ipcRenderer.send('ve:rename-canvas-group', { groupId, name }),
  deleteCanvasGroup: (groupId) => ipcRenderer.send('ve:delete-canvas-group', groupId),
  moveCanvasGroup: (groupId, dx, dy) => ipcRenderer.send('ve:move-canvas-group', { groupId, dx, dy }),

  // Active frame browser controls
  navigate: (url) => ipcRenderer.send('ve:navigate', url),
  goBack: () => ipcRenderer.send('ve:back'),
  goForward: () => ipcRenderer.send('ve:forward'),
  reload: () => ipcRenderer.send('ve:reload'),
  zoom: (delta) => ipcRenderer.send('ve:zoom', delta),
  toggleDevTools: () => ipcRenderer.send('ve:devtools'),
  copyUrl: () => ipcRenderer.send('ve:copy-url'),
  copyAllPatch: () => ipcRenderer.send('ve:copy-all-patch'),

  // Top-mounted editor toolbar commands
  sendEditorCmd: (cmd) => ipcRenderer.send('ve:editor-cmd', cmd),

  // Events
  onState: (cb) => ipcRenderer.on('ve:state', (_event, data) => cb(data)),
  onLoading: (cb) => ipcRenderer.on('ve:loading', (_event, loading) => cb(loading)),
});
