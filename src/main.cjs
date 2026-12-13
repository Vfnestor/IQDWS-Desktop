'use strict';

const { app, BrowserWindow, ipcMain, session } = require('electron');
const path = require('node:path');
const { fileURLToPath } = require('node:url');

const RENDERER_FILE = path.resolve(__dirname, 'renderer', 'index.html');
const APP_ID = 'iqdws-desktop';

function isTrustedMainFrame(event) {
  try {
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) return false;
    const senderPath = path.resolve(fileURLToPath(event.senderFrame.url));
    return process.platform === 'win32'
      ? senderPath.toLowerCase() === RENDERER_FILE.toLowerCase()
      : senderPath === RENDERER_FILE;
  } catch {
    return false;
  }
}

function assertTrustedMainFrame(event) {
  if (!isTrustedMainFrame(event)) throw new Error('UNTRUSTED_IPC_SENDER');
}

function getApiHealthUrl() {
  const configured = process.env.IQDWS_API_BASE_URL || 'http://127.0.0.1:3000';
  const base = new URL(configured);
  if (!['http:', 'https:'].includes(base.protocol) || base.username || base.password || base.search || base.hash) {
    throw new Error('INVALID_API_CONFIGURATION');
  }
  const loopbackHosts = new Set(['localhost', '127.0.0.1', '[::1]']);
  if (base.protocol !== 'https:' && !loopbackHosts.has(base.hostname)) {
    throw new Error('HTTPS_REQUIRED_FOR_REMOTE_API');
  }
  base.pathname = `${base.pathname.replace(/\/+$/, '')}/`;
  return new URL('api/v1/health', base);
}

ipcMain.handle('iqdws:get-runtime', (event) => {
  assertTrustedMainFrame(event);
  return { application: 'IQDWS Desktop', version: app.getVersion(), platform: process.platform };
});

ipcMain.handle('iqdws:check-api-health', async (event) => {
  assertTrustedMainFrame(event);
  try {
    const response = await fetch(getApiHealthUrl(), {
      method: 'GET',
      headers: { accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) return { ok: false, code: 'API_HTTP_ERROR', status: response.status };
    const payload = await response.json();
    if (payload?.status !== 'ok' || payload?.service !== 'iqdws-backend') {
      return { ok: false, code: 'API_INVALID_RESPONSE' };
    }
    return { ok: true, service: payload.service, apiVersion: payload.apiVersion };
  } catch {
    return { ok: false, code: 'API_UNAVAILABLE' };
  }
});

function installNavigationGuards(contents) {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event, targetUrl) => {
    try {
      const targetPath = path.resolve(fileURLToPath(targetUrl));
      const allowed = process.platform === 'win32'
        ? targetPath.toLowerCase() === RENDERER_FILE.toLowerCase()
        : targetPath === RENDERER_FILE;
      if (!allowed) event.preventDefault();
    } catch {
      event.preventDefault();
    }
  });
  contents.on('will-attach-webview', (event) => event.preventDefault());
}

function createMainWindow() {
  const window = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1100,
    minHeight: 700,
    show: false,
    autoHideMenuBar: true,
    backgroundColor: '#f3f5f8',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      allowRunningInsecureContent: false,
      webviewTag: false,
      devTools: !app.isPackaged
    }
  });

  window.once('ready-to-show', () => window.show());
  window.loadFile(RENDERER_FILE);
  return window;
}

app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_webContents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  app.on('web-contents-created', (_event, contents) => installNavigationGuards(contents));
  createMainWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createMainWindow();
  });
}).catch((error) => {
  console.error(`${APP_ID} startup failed:`, error.message);
  app.quit();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
