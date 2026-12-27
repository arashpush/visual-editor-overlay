const { app, BrowserWindow, WebContentsView, ipcMain, clipboard } = require('electron');
const path = require('path');
const fs = require('fs');
const { pathToFileURL } = require('url');

const OVERLAY_BUNDLE_PATH = path.join(__dirname, 'dist', 'overlay.iife.js');
const TOP_BAR_HEIGHT = 124;

let mainWindow = null;
let canvasView = null;
let toolbarView = null;

let appMode = 'canvas'; // 'canvas' | 'frame'

const frames = [];
const canvasGroups = [];
let activeFrameId = null;
let lastExitedFrameId = null;
let nextFrameNum = 1;
let nextFamilyNum = 1;
let nextGroupNum = 1;

function getActiveFrame() {
  return frames.find((f) => f.id === activeFrameId) || null;
}

function normalizeUrl(raw) {
  const trimmed = (raw || '').trim();
  if (!trimmed) return null;
  if (/^file:\/\//i.test(trimmed)) return trimmed;
  if (/^file\/\/\//i.test(trimmed)) return `file://${trimmed.slice(6)}`;
  if (trimmed.startsWith('/')) return pathToFileURL(trimmed).href;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (/^\d{2,5}(\/.*)?$/.test(trimmed)) return `http://localhost:${trimmed}`;
  if (/^:\d{2,5}(\/.*)?$/.test(trimmed)) return `http://localhost${trimmed}`;
  if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])(:\d+)?(\/|$)/i.test(trimmed)) {
    return `http://${trimmed}`;
  }
  return `https://${trimmed}`;
}

function getOverlayBundle() {
  try {
    return fs.readFileSync(OVERLAY_BUNDLE_PATH, 'utf8');
  } catch (err) {
    console.error('Failed to read overlay bundle:', err);
    return null;
  }
}

async function injectOverlay(frame) {
  if (!frame || frame.view.webContents.isDestroyed()) return;
  const url = frame.view.webContents.getURL();
  if (!url || url.startsWith('data:')) return;

  const bundle = getOverlayBundle();
  if (!bundle) return;

  try {
    await frame.view.webContents.executeJavaScript(bundle, true);
    if (frame.variant !== 'universal') {
      const uni = frames.find(
        (f) => f.familyId === frame.familyId && f.variant === 'universal' && f.overlayState
      );
      if (uni?.overlayState) {
        frame.view.webContents.send('ve:universal-sync', uni.overlayState);
      }
    }
  } catch (err) {
    console.error('Failed to inject Visual Editor Overlay:', err);
  }
}

async function captureFrameThumbnail(frame) {
  if (!frame || frame.view.webContents.isDestroyed()) return;
  try {
    const img = await frame.view.webContents.capturePage();
    if (!img.isEmpty()) {
      frame.thumbnail = img.resize({ width: Math.min(960, frame.width) }).toDataURL();
      sendState();
    }
  } catch {
    // ignore
  }
}

function computeActiveFrameStageBounds(frame, winW, winH) {
  const TOP_PAD = TOP_BAR_HEIGHT;
  const BOTTOM_PAD = 20;
  const SIDE_PAD = 24;
  const maxW = Math.max(320, winW - SIDE_PAD * 2);
  const maxH = Math.max(320, winH - TOP_PAD - BOTTOM_PAD);
  const fw = Math.min(maxW, Math.max(320, frame.width));
  const fh = Math.min(maxH, Math.max(320, frame.height));
  const fx = Math.round((winW - fw) / 2);
  const fy = Math.round(TOP_PAD + (maxH - fh) / 2);
  return { x: fx, y: fy, width: fw, height: fh };
}

function syncViewBounds() {
  if (!mainWindow || !canvasView || !toolbarView) return;
  const [width, height] = mainWindow.getContentSize();
  const cv = mainWindow.contentView;

  if (appMode === 'canvas') {
    mainWindow.setBackgroundColor('#f3f5f8');
    frames.forEach((f) => {
      f.view.setBounds({ x: 0, y: 0, width: f.width, height: f.height });
    });
    canvasView.setBounds({ x: 0, y: 0, width, height });
    cv.addChildView(canvasView);
    toolbarView.setBounds({ x: -width - 600, y: 0, width, height: TOP_BAR_HEIGHT });
    return;
  }

  // Frame mode: pure white surrounding stage, top bars in y: 0..124, webpage below
  mainWindow.setBackgroundColor('#ffffff');
  canvasView.setBounds({ x: 0, y: 0, width, height });
  cv.addChildView(canvasView, 0);

  const active = getActiveFrame();
  frames.forEach((f) => {
    if (f.id === activeFrameId) {
      f.view.setBounds(computeActiveFrameStageBounds(f, width, height));
      if (typeof f.view.setBorderRadius === 'function') {
        f.view.setBorderRadius(10);
      }
      cv.addChildView(f.view);
    } else {
      f.view.setBounds({ x: -width - 600, y: 0, width: f.width, height: f.height });
    }
  });

  // Always show top bar (never collapses)
  toolbarView.setBounds({ x: 0, y: 0, width, height: TOP_BAR_HEIGHT });
  cv.addChildView(toolbarView);
}

function buildAllFramesPatch() {
  const pages = frames
    .filter((f) => f.overlayState)
    .map((f) => ({
      ...f.overlayState,
      variant: f.variant,
      viewport: { width: f.width, height: f.height },
      familyId: f.familyId,
    }))
    .filter(
      (st) =>
        (st.changes && st.changes.length > 0) ||
        (st.comments && st.comments.length > 0) ||
        (st.groups && st.groups.length > 0)
    );

  return {
    type: 'VISUAL_EDITOR_MULTI_PAGE_PATCH_V1',
    generatedAt: new Date().toISOString(),
    totalPages: pages.length,
    totalChanges: pages.reduce((acc, p) => acc + (p.changes?.length || 0), 0),
    totalComments: pages.reduce((acc, p) => acc + (p.comments?.length || 0), 0),
    pages,
  };
}

function sendState() {
  const active = getActiveFrame();
  const wc = active?.view.webContents;
  const allStats = buildAllFramesPatch();
  const [winW, winH] = mainWindow ? mainWindow.getContentSize() : [1400, 900];

  const payload = {
    mode: appMode,
    url: active ? active.url : '',
    canGoBack: wc ? (wc.navigationHistory ? wc.navigationHistory.canGoBack() : wc.canGoBack()) : false,
    canGoForward: wc ? (wc.navigationHistory ? wc.navigationHistory.canGoForward() : wc.canGoForward()) : false,
    zoomPct: active ? Math.round(active.zoom * 100) : 100,
    isLoading: Boolean(active?.isLoading),
    activeFrameId,
    lastExitedFrameId,
    activeUiState: active?.overlayState?.uiState || null,
    activeStageBounds: active ? computeActiveFrameStageBounds(active, winW, winH) : null,
    totalTrackedCount: allStats.totalChanges + allStats.totalComments,
    canvasGroups,
    frames: frames.map((f) => ({
      id: f.id,
      familyId: f.familyId,
      variant: f.variant,
      title: f.title || 'New Frame',
      url: f.url || '',
      x: f.x,
      y: f.y,
      width: f.width,
      height: f.height,
      isLoading: Boolean(f.isLoading),
      thumbnail: f.thumbnail || null,
      badgeCount:
        (f.overlayState?.changes?.length || 0) + (f.overlayState?.comments?.length || 0),
    })),
  };

  if (canvasView && !canvasView.webContents.isDestroyed()) {
    canvasView.webContents.send('ve:state', payload);
  }
  if (toolbarView && !toolbarView.webContents.isDestroyed()) {
    toolbarView.webContents.send('ve:state', payload);
  }
}

function showLoadErrorPage(frame, failedUrl, errorDescription) {
  if (!frame || frame.view.webContents.isDestroyed()) return;
  const safeUrl = (failedUrl || '').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const safeErr = (errorDescription || 'Unable to connect').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const html = `<!doctype html>
<html>
<head><meta charset="utf-8" /><title>Connection Error</title>
<style>
  body { margin:0; min-height:100vh; display:flex; align-items:center; justify-content:center; background:#f3f5f8; color:#0f172a; font-family:-apple-system,BlinkMacSystemFont,sans-serif; padding:24px; }
  .box { max-width:440px; background:#fff; border:1px solid rgba(15,23,42,0.08); border-radius:24px; padding:28px; text-align:center; box-shadow:0 4px 12px rgba(15,23,42,0.05), 0 20px 44px rgba(15,23,42,0.10); }
  h2 { font-size:18px; margin:0 0 8px; }
  p { font-size:13.5px; color:#64748b; line-height:1.6; margin:0 0 18px; word-break:break-all; }
  code { color:#2563eb; background:#eff6ff; padding:2px 6px; border-radius:6px; }
  button { height:36px; padding:0 20px; border-radius:9999px; border:none; background:#2563eb; color:#fff; font-weight:600; font-size:13px; cursor:pointer; }
</style></head>
<body>
  <div class="box">
    <h2>Could not open page</h2>
    <p><code>${safeUrl}</code><br/>${safeErr}</p>
    <button onclick="location.reload()">Retry</button>
  </div>
</body>
</html>`;
  frame.view.webContents.loadURL(`data:text/html;charset=utf-8,${encodeURIComponent(html)}`);
}

function createFrame(rawUrl, options = {}, enterImmediately = true) {
  const normalized = normalizeUrl(rawUrl);
  if (!normalized) return null;

  const [winW, winH] = mainWindow ? mainWindow.getContentSize() : [1400, 900];
  const idx = frames.length;
  const id = `frame-${nextFrameNum++}`;
  const familyId = options.familyId || `family-${nextFamilyNum++}`;
  const variant = options.variant || 'universal';

  const view = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload-page.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  const frame = {
    id,
    familyId,
    variant,
    view,
    url: normalized,
    title: normalized.replace(/^https?:\/\//i, '').slice(0, 32),
    x: options.x ?? 120 + (idx % 3) * 432,
    y: options.y ?? 120 + Math.floor(idx / 3) * 336,
    width: options.width ?? Math.max(960, winW - 48),
    height: options.height ?? Math.max(600, winH - TOP_BAR_HEIGHT - 24),
    zoom: 1,
    isLoading: true,
    thumbnail: null,
    overlayState: null,
  };

  frames.push(frame);
  mainWindow.contentView.addChildView(view, 0);

  const wc = view.webContents;

  wc.on('before-input-event', (event, input) => {
    if ((input.meta || input.control) && input.shift && input.key.toLowerCase() === 'o') {
      event.preventDefault();
      exitFrameToCanvas();
    }
  });

  wc.on('page-title-updated', (_e, title) => {
    frame.title = title || frame.title;
    sendState();
  });

  wc.on('did-start-loading', () => {
    frame.isLoading = true;
    if (appMode === 'frame' && frame.id === activeFrameId) {
      toolbarView?.webContents.send('ve:loading', true);
    }
    sendState();
  });

  wc.on('did-stop-loading', () => {
    frame.isLoading = false;
    frame.url = wc.getURL();
    if (appMode === 'frame' && frame.id === activeFrameId) {
      toolbarView?.webContents.send('ve:loading', false);
    }
    sendState();
  });

  wc.on('did-finish-load', async () => {
    frame.isLoading = false;
    frame.url = wc.getURL();
    frame.title = wc.getTitle() || frame.title;
    await injectOverlay(frame);
    if (appMode === 'frame' && frame.id === activeFrameId) {
      sendState();
      syncViewBounds();
    } else {
      setTimeout(() => captureFrameThumbnail(frame), 500);
    }
  });

  wc.on('did-navigate-in-page', () => {
    frame.url = wc.getURL();
    injectOverlay(frame);
    if (frame.id === activeFrameId) sendState();
  });

  wc.on('did-fail-load', (_event, errorCode, errorDescription, validatedURL, isMainFrame) => {
    if (!isMainFrame || errorCode === -3) return;
    frame.isLoading = false;
    if (appMode === 'frame' && frame.id === activeFrameId) {
      toolbarView?.webContents.send('ve:loading', false);
    }
    showLoadErrorPage(frame, validatedURL, errorDescription);
  });

  wc.setWindowOpenHandler(({ url }) => {
    wc.loadURL(url);
    return { action: 'deny' };
  });

  wc.loadURL(normalized);
  if (enterImmediately) {
    enterFrame(frame.id);
  } else {
    syncViewBounds();
    sendState();
  }
  return frame;
}

function cloneFrame(frameId, preset) {
  const src = frames.find((f) => f.id === frameId);
  if (!src) return;

  const PRESETS = {
    mobile: { width: 390, height: 844, variant: 'mobile' },
    tablet: { width: 768, height: 1024, variant: 'tablet' },
    desktop: { width: 1280, height: 800, variant: 'desktop' },
    duplicate: { width: src.width, height: src.height, variant: src.variant },
  };
  const cfg = PRESETS[preset] || PRESETS.mobile;
  const snap24 = (v) => Math.round(v / 24) * 24;

  createFrame(
    src.url,
    {
      familyId: src.familyId,
      variant: cfg.variant,
      x: snap24(src.x + src.width + 48),
      y: snap24(src.y),
      width: cfg.width,
      height: cfg.height,
    },
    false
  );
}

function enterFrame(frameId) {
  const frame = frames.find((f) => f.id === frameId);
  if (!frame) return;
  lastExitedFrameId = null;
  activeFrameId = frame.id;
  appMode = 'frame';
  syncViewBounds();
  toolbarView?.webContents.send('ve:loading', Boolean(frame.isLoading));
  sendState();
}

async function exitFrameToCanvas() {
  const active = getActiveFrame();
  if (active) {
    lastExitedFrameId = active.id;
    await captureFrameThumbnail(active);
  }
  appMode = 'canvas';
  activeFrameId = null;
  syncViewBounds();
  sendState();
  setTimeout(() => {
    lastExitedFrameId = null;
  }, 450);
}

function closeFrame(frameId) {
  const idx = frames.findIndex((f) => f.id === frameId);
  if (idx === -1) return;
  const [removed] = frames.splice(idx, 1);

  canvasGroups.forEach((g) => {
    g.frameIds = g.frameIds.filter((id) => id !== frameId);
  });
  for (let i = canvasGroups.length - 1; i >= 0; i--) {
    if (canvasGroups[i].frameIds.length === 0) canvasGroups.splice(i, 1);
  }

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.contentView.removeChildView(removed.view);
  }
  if (!removed.view.webContents.isDestroyed()) {
    removed.view.webContents.close();
  }

  if (activeFrameId === frameId) {
    appMode = 'canvas';
    activeFrameId = null;
  }
  syncViewBounds();
  sendState();
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1400,
    height: 900,
    minWidth: 780,
    minHeight: 560,
    backgroundColor: '#f3f5f8',
    titleBarStyle: 'hiddenInset',
    trafficLightPosition: { x: 16, y: 18 },
    webPreferences: {
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  canvasView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  toolbarView = new WebContentsView({
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });
  toolbarView.setBackgroundColor('#00000000');

  mainWindow.contentView.addChildView(canvasView);
  mainWindow.contentView.addChildView(toolbarView);

  canvasView.webContents.loadFile(path.join(__dirname, 'canvas.html'));
  toolbarView.webContents.loadFile(path.join(__dirname, 'toolbar.html'));

  canvasView.webContents.on('did-finish-load', () => sendState());
  toolbarView.webContents.on('did-finish-load', () => sendState());

  syncViewBounds();
  mainWindow.on('resize', () => {
    syncViewBounds();
    sendState();
  });
}

app.on('certificate-error', (event, _webContents, url, _error, _certificate, callback) => {
  if (/^https:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//i.test(url)) {
    event.preventDefault();
    callback(true);
  } else {
    callback(false);
  }
});

ipcMain.on('ve:tab-state', (event, patchPayload) => {
  const senderFrame = frames.find((f) => f.view.webContents.id === event.sender.id);
  if (!senderFrame) return;
  senderFrame.overlayState = patchPayload;

  if (senderFrame.variant === 'universal') {
    frames.forEach((f) => {
      if (
        f.id !== senderFrame.id &&
        f.familyId === senderFrame.familyId &&
        !f.view.webContents.isDestroyed()
      ) {
        f.view.webContents.send('ve:universal-sync', patchPayload);
      }
    });
  }
  sendState();
});

ipcMain.handle('ve:get-all-patch', () => buildAllFramesPatch());

ipcMain.on('ve:copy-all-patch', () => {
  const payload = buildAllFramesPatch();
  clipboard.writeText(JSON.stringify(payload, null, 2));
});

ipcMain.on('ve:editor-cmd', (_event, cmd) => {
  const active = getActiveFrame();
  if (active && !active.view.webContents.isDestroyed()) {
    active.view.webContents.send('ve:editor-cmd', cmd);
  }
});

ipcMain.on('ve:create-frame', (_event, { url, rect }) => createFrame(url, rect || {}, true));
ipcMain.on('ve:clone-frame', (_event, { frameId, preset }) => cloneFrame(frameId, preset));
ipcMain.on('ve:enter-frame', (_event, frameId) => enterFrame(frameId));
ipcMain.on('ve:exit-frame', () => exitFrameToCanvas());

ipcMain.on('ve:update-frame-rect', (_event, { frameId, rect }) => {
  const frame = frames.find((f) => f.id === frameId);
  if (!frame || !rect) return;
  if (typeof rect.x === 'number') frame.x = rect.x;
  if (typeof rect.y === 'number') frame.y = rect.y;
  if (typeof rect.width === 'number') frame.width = Math.max(320, rect.width);
  if (typeof rect.height === 'number') frame.height = Math.max(320, rect.height);
  if (appMode === 'frame' && frame.id === activeFrameId) {
    syncViewBounds();
  }
  sendState();
});

ipcMain.on('ve:close-frame', (_event, frameId) => closeFrame(frameId));

ipcMain.on('ve:create-canvas-group', (_event, { name, frameIds }) => {
  if (!Array.isArray(frameIds) || frameIds.length === 0) return;
  const id = `cgroup-${nextGroupNum++}`;
  canvasGroups.push({
    id,
    name: (name || '').trim() || `Group ${nextGroupNum - 1}`,
    frameIds: Array.from(new Set(frameIds)),
  });
  sendState();
});

ipcMain.on('ve:rename-canvas-group', (_event, { groupId, name }) => {
  const g = canvasGroups.find((item) => item.id === groupId);
  if (!g) return;
  g.name = (name || '').trim() || g.name;
  sendState();
});

ipcMain.on('ve:delete-canvas-group', (_event, groupId) => {
  const idx = canvasGroups.findIndex((item) => item.id === groupId);
  if (idx !== -1) {
    canvasGroups.splice(idx, 1);
    sendState();
  }
});

ipcMain.on('ve:move-canvas-group', (_event, { groupId, dx, dy }) => {
  const g = canvasGroups.find((item) => item.id === groupId);
  if (!g) return;
  g.frameIds.forEach((fId) => {
    const f = frames.find((item) => item.id === fId);
    if (f) {
      f.x += dx;
      f.y += dy;
    }
  });
  sendState();
});

ipcMain.on('ve:navigate', (_event, rawUrl) => {
  const url = normalizeUrl(rawUrl);
  const active = getActiveFrame();
  if (url && active) {
    active.url = url;
    active.view.webContents.loadURL(url);
  }
});

ipcMain.on('ve:back', () => {
  const wc = getActiveFrame()?.view.webContents;
  if (!wc) return;
  if (wc.navigationHistory?.canGoBack()) wc.navigationHistory.goBack();
  else if (wc.canGoBack()) wc.goBack();
});

ipcMain.on('ve:forward', () => {
  const wc = getActiveFrame()?.view.webContents;
  if (!wc) return;
  if (wc.navigationHistory?.canGoForward()) wc.navigationHistory.goForward();
  else if (wc.canGoForward()) wc.goForward();
});

ipcMain.on('ve:reload', () => {
  const active = getActiveFrame();
  if (!active) return;
  if (active.isLoading) active.view.webContents.stop();
  else active.view.webContents.reload();
});

ipcMain.on('ve:zoom', (_event, delta) => {
  const active = getActiveFrame();
  if (!active) return;
  active.zoom =
    delta === 0
      ? 1
      : Math.min(2, Math.max(0.5, Number((active.zoom + delta).toFixed(2))));
  active.view.webContents.setZoomFactor(active.zoom);
  sendState();
});

ipcMain.on('ve:devtools', () => {
  const wc = getActiveFrame()?.view.webContents;
  if (!wc) return;
  if (wc.isDevToolsOpened()) wc.closeDevTools();
  else wc.openDevTools({ mode: 'right' });
});

ipcMain.on('ve:copy-url', () => {
  const wc = getActiveFrame()?.view.webContents;
  if (!wc) return;
  const url = wc.getURL();
  if (url) clipboard.writeText(url);
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
