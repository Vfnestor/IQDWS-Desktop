'use strict';
const { app, BrowserWindow, ipcMain, session, safeStorage } = require('electron');
const path = require('node:path'), fs = require('node:fs/promises');
const { fileURLToPath } = require('node:url');
const RENDERER_FILE = path.resolve(__dirname, 'renderer', 'index.html');
const SESSION_FILE = path.join(app.getPath('userData'), 'auth-session.bin');
let accessToken = null;

function trusted(event) {
  try {
    if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) return false;
    const candidate = path.resolve(fileURLToPath(event.senderFrame.url));
    return process.platform === 'win32' ? candidate.toLowerCase() === RENDERER_FILE.toLowerCase() : candidate === RENDERER_FILE;
  } catch { return false; }
}
function assertTrusted(event) { if (!trusted(event)) throw new Error('UNTRUSTED_IPC_SENDER'); }
function base() {
  const value = new URL(process.env.IQDWS_API_BASE_URL || 'http://127.0.0.1:3000');
  if (!['http:', 'https:'].includes(value.protocol) || value.username || value.password || value.search || value.hash)
    throw Error('INVALID_API_CONFIGURATION');
  if (value.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(value.hostname))
    throw Error('HTTPS_REQUIRED_FOR_REMOTE_API');
  value.pathname = `${value.pathname.replace(/\/+$/, '')}/`;
  return value;
}
function apiUrl(resource) { return new URL(resource.replace(/^\/+/, ''), base()); }
async function api(resource, { method = 'GET', body, token } = {}) {
  const headers = { accept: 'application/json' };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (token) headers.authorization = `Bearer ${token}`;
  const response = await fetch(apiUrl(resource), {
    method, headers, body: body === undefined ? undefined : JSON.stringify(body),
    redirect: 'error', signal: AbortSignal.timeout(10000)
  });
  if (response.status === 204) return null;
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw Object.assign(
    Error(data?.error?.message || 'API_REQUEST_FAILED'),
    { code: data?.error?.code || 'API_REQUEST_FAILED', status: response.status }
  );
  return data;
}
async function clearSession() {
  accessToken = null;
  await fs.rm(SESSION_FILE, { force: true }).catch(() => {});
  await fs.rm(`${SESSION_FILE}.tmp`, { force: true }).catch(() => {});
}
async function saveRefreshToken(value) {
  if (!safeStorage.isEncryptionAvailable())
    throw Object.assign(Error('OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE'), { code: 'OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE' });
  const temporary = `${SESSION_FILE}.tmp`;
  await fs.writeFile(temporary, safeStorage.encryptString(value), { mode: 0o600 });
  await fs.rename(temporary, SESSION_FILE);
}
async function restoreRefreshToken() {
  if (!safeStorage.isEncryptionAvailable()) throw Error('OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE');
  try { return safeStorage.decryptString(await fs.readFile(SESSION_FILE)); }
  catch { await clearSession(); return null; }
}
async function acceptTokens(tokens) {
  const user = (await api('api/v1/auth/me', { token: tokens.accessToken })).user;
  accessToken = tokens.accessToken;
  await saveRefreshToken(tokens.refreshToken);
  return { ok: true, user };
}
function token() {
  if (!accessToken) throw Object.assign(Error('SESSION_EXPIRED'), { code: 'SESSION_EXPIRED' });
  return accessToken;
}
function handle(channel, callback) {
  ipcMain.handle(channel, async (event, ...args) => {
    assertTrusted(event);
    try { return await callback(...args); }
    catch (error) { return { ok: false, code: error.code || 'REQUEST_FAILED' }; }
  });
}

handle('iqdws:get-runtime', async () => ({ ok: true, application: 'IQDWS Desktop', version: app.getVersion(), platform: process.platform }));
handle('iqdws:auth-login', async credentials => {
  try { return await acceptTokens(await api('api/v1/auth/login', { method: 'POST', body: credentials })); }
  catch (error) { await clearSession(); return { ok: false, code: error.code || 'AUTH_UNAVAILABLE' }; }
});
handle('iqdws:auth-restore', async () => {
  try {
    const refreshToken = await restoreRefreshToken();
    return refreshToken
      ? await acceptTokens(await api('api/v1/auth/refresh', { method: 'POST', body: { refreshToken } }))
      : { ok: false, code: 'NO_SESSION' };
  } catch (error) { await clearSession(); return { ok: false, code: error.code || 'SESSION_EXPIRED' }; }
});
handle('iqdws:auth-change-password', async input => {
  const result = await api('api/v1/auth/change-password', { method: 'POST', body: input, token: token() });
  return { ok: true, user: result.user };
});
handle('iqdws:auth-logout', async () => {
  try { if (accessToken) await api('api/v1/auth/logout', { method: 'POST', token: accessToken }); } catch {}
  await clearSession();
  return { ok: true };
});
handle('iqdws:dashboard-get', async query => {
  const params = new URLSearchParams();
  for (const key of ['from', 'to', 'organizationId', 'siteId']) if (query?.[key]) params.set(key, String(query[key]));
  return { ok: true, data: await api(`api/v1/dashboard?${params}`, { token: token() }) };
});
handle('iqdws:defects-list', async query => {
  const params = new URLSearchParams();
  for (const key of ['siteId', 'status', 'limit', 'before']) if (query?.[key]) params.set(key, String(query[key]));
  return { ok: true, data: await api(`api/v1/defects?${params}`, { token: token() }) };
});
handle('iqdws:defects-create', async input => ({ ok: true, data: await api('api/v1/defects', { method: 'POST', body: input, token: token() }) }));
handle('iqdws:defects-containment', async (id, input) => ({ ok: true, data: await api(`api/v1/defects/${encodeURIComponent(id)}/containment`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:defects-close', async (id, input) => ({ ok: true, data: await api(`api/v1/defects/${encodeURIComponent(id)}/close`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ncr-list', async query => {
  const params = new URLSearchParams();
  for (const key of ['siteId', 'limit']) if (query?.[key]) params.set(key, String(query[key]));
  return { ok: true, data: await api(`api/v1/defects/ncr?${params}`, { token: token() }) };
});
handle('iqdws:ncr-open', async (id, input) => ({ ok: true, data: await api(`api/v1/defects/${encodeURIComponent(id)}/ncr`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ncr-update8d', async (id, input) => ({ ok: true, data: await api(`api/v1/defects/ncr/${encodeURIComponent(id)}/8d`, { method: 'PATCH', body: input, token: token() }) }));
handle('iqdws:ncr-audit', async (id, query) => {
  const params = new URLSearchParams(); if (query?.limit) params.set('limit', String(query.limit));
  return { ok: true, data: await api(`api/v1/defects/ncr/${encodeURIComponent(id)}/audit?${params}`, { token: token() }) };
});
handle('iqdws:suppliers-list', async query => {
  const params = new URLSearchParams();
  for (const key of ['organizationId', 'status', 'limit']) if (query?.[key]) params.set(key, String(query[key]));
  return { ok: true, data: await api(`api/v1/suppliers?${params}`, { token: token() }) };
});
handle('iqdws:supplier-audits-list', async query => {
  const params = new URLSearchParams();
  for (const key of ['organizationId', 'siteId', 'supplierId', 'limit']) if (query?.[key]) params.set(key, String(query[key]));
  return { ok: true, data: await api(`api/v1/suppliers/audits?${params}`, { token: token() }) };
});
handle('iqdws:supplier-audits-create', async input => ({ ok: true, data: await api('api/v1/suppliers/audits', { method: 'POST', body: input, token: token() }) }));
handle('iqdws:supplier-audits-update', async (id, input) => ({ ok: true, data: await api(`api/v1/suppliers/audits/${encodeURIComponent(id)}`, { method: 'PATCH', body: input, token: token() }) }));
handle('iqdws:supplier-audits-approve', async (id, input) => ({ ok: true, data: await api(`api/v1/suppliers/audits/${encodeURIComponent(id)}/approve`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:supplier-audits-history', async (id, query) => {
  const params = new URLSearchParams(); if (query?.limit) params.set('limit', String(query.limit));
  return { ok: true, data: await api(`api/v1/suppliers/audits/${encodeURIComponent(id)}/history?${params}`, { token: token() }) };
});
handle('iqdws:fmea-list', async query => {
  const params = new URLSearchParams();
  for (const key of ['siteId', 'status', 'limit']) if (query?.[key]) params.set(key, String(query[key]));
  return { ok: true, data: await api(`api/v1/fmea?${params}`, { token: token() }) };
});
handle('iqdws:fmea-create', async input => ({ ok: true, data: await api('api/v1/fmea', { method: 'POST', body: input, token: token() }) }));
handle('iqdws:fmea-update', async (id, input) => ({ ok: true, data: await api(`api/v1/fmea/${encodeURIComponent(id)}`, { method: 'PATCH', body: input, token: token() }) }));
handle('iqdws:fmea-approve', async (id, input) => ({ ok: true, data: await api(`api/v1/fmea/${encodeURIComponent(id)}/approve`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:fmea-history', async id => ({ ok: true, data: await api(`api/v1/fmea/${encodeURIComponent(id)}/history`, { token: token() }) }));

function guards(contents) {
  contents.setWindowOpenHandler(() => ({ action: 'deny' }));
  contents.on('will-navigate', (event, target) => {
    try {
      const candidate = path.resolve(fileURLToPath(target));
      const allowed = process.platform === 'win32' ? candidate.toLowerCase() === RENDERER_FILE.toLowerCase() : candidate === RENDERER_FILE;
      if (!allowed) event.preventDefault();
    } catch { event.preventDefault(); }
  });
  contents.on('will-attach-webview', event => event.preventDefault());
}
function createWindow() {
  const window = new BrowserWindow({
    width: 1440, height: 900, minWidth: 1050, minHeight: 700,
    show: false, autoHideMenuBar: true, backgroundColor: '#f3f5f8',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true,
      nodeIntegration: false, sandbox: true, webSecurity: true,
      allowRunningInsecureContent: false, webviewTag: false, devTools: !app.isPackaged
    }
  });
  window.once('ready-to-show', () => window.show());
  window.loadFile(RENDERER_FILE);
}
app.whenReady().then(() => {
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false));
  session.defaultSession.setPermissionCheckHandler(() => false);
  app.on('web-contents-created', (_event, contents) => guards(contents));
  createWindow();
  app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); });
}).catch(error => { console.error('IQDWS startup failed:', error.message); app.quit(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
