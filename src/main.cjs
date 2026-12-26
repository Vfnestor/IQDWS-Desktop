'use strict';
const { app, BrowserWindow, ipcMain, session, safeStorage } = require('electron');
const path = require('node:path');
const fs = require('node:fs/promises');
const { fileURLToPath } = require('node:url');
const { createQueueStore } = require('./offline/queue-store.cjs');
const { createSyncEngine } = require('./offline/sync-engine.cjs');
const RENDERER_FILE = path.resolve(__dirname, 'renderer', 'index.html');
const SESSION_FILE = path.join(app.getPath('userData'), 'auth-session.bin');
let accessToken = null;
let currentUser = null;
let refreshing = null;
const PROFILE_FILE = path.join(app.getPath('userData'), 'auth-profile.bin');
const OFFLINE_PROFILE_MS = 30 * 86400000;
function trusted(event) { try { if (!event.senderFrame || event.senderFrame !== event.sender.mainFrame) return false; const file = path.resolve(fileURLToPath(event.senderFrame.url)); return process.platform === 'win32' ? file.toLowerCase() === RENDERER_FILE.toLowerCase() : file === RENDERER_FILE; } catch { return false; } }
function assertTrusted(event) { if (!trusted(event)) throw Error('UNTRUSTED_IPC_SENDER'); }
function base() { const url = new URL(process.env.IQDWS_API_BASE_URL || 'http://127.0.0.1:3000'); if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw Error('INVALID_API_CONFIGURATION'); if (url.protocol !== 'https:' && !['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) throw Error('HTTPS_REQUIRED_FOR_REMOTE_API'); url.pathname = `${url.pathname.replace(/\/+$/, '')}/`; return url; }
async function api(resource, { method = 'GET', body, token } = {}) { const headers = { accept: 'application/json' }; if (body !== undefined) headers['content-type'] = 'application/json'; if (token) headers.authorization = `Bearer ${token}`; const response = await fetch(new URL(resource.replace(/^\/+/, ''), base()), { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(10000) }); if (response.status === 204) return null; const data = await response.json().catch(() => ({})); if (!response.ok) throw Object.assign(Error(data?.error?.message || 'API_REQUEST_FAILED'), { code: data?.error?.code || 'API_REQUEST_FAILED', status: response.status }); return data; }
async function clearSession() { accessToken = null; currentUser = null; await fs.rm(PROFILE_FILE, { force: true }).catch(() => {}); await fs.rm(SESSION_FILE, { force: true }).catch(() => {}); await fs.rm(`${SESSION_FILE}.tmp`, { force: true }).catch(() => {}); }
async function saveRefreshToken(value) { if (!safeStorage.isEncryptionAvailable()) throw Object.assign(Error('OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE'), { code: 'OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE' }); const temp = `${SESSION_FILE}.tmp`; await fs.writeFile(temp, safeStorage.encryptString(value), { mode: 0o600 }); await fs.rename(temp, SESSION_FILE); }
async function restoreRefreshToken() { if (!safeStorage.isEncryptionAvailable()) throw Error('OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE'); try { return safeStorage.decryptString(await fs.readFile(SESSION_FILE)); } catch { await clearSession(); return null; } }
async function acceptTokens(tokens) {
  // The server has already rotated the refresh token: keep it even if the next call fails.
  await saveRefreshToken(tokens.refreshToken);
  const user = (await api('api/v1/auth/me', { token: tokens.accessToken })).user;
  accessToken = tokens.accessToken; currentUser = user;
  if (!user.passwordChangeRequired) await fs.writeFile(PROFILE_FILE, safeStorage.encryptString(JSON.stringify({ user, base: base().href, savedAt: Date.now() })), { mode: 0o600 });
  return { ok: true, user };
}
const rejected = error => [401, 403].includes(error.status);
async function offlineProfile() {
  try {
    const saved = JSON.parse(safeStorage.decryptString(await fs.readFile(PROFILE_FILE)));
    return saved.base === base().href && Date.now() - saved.savedAt < OFFLINE_PROFILE_MS ? saved.user : null;
  } catch { return null; }
}
async function restore() {
  const refreshToken = await restoreRefreshToken();
  if (!refreshToken) return { ok: false, code: 'NO_SESSION' };
  return acceptTokens(await api('api/v1/auth/refresh', { method: 'POST', body: { refreshToken } }));
}
// Only one refresh may run at a time, because the server revokes reused refresh tokens.
function refreshSession() {
  refreshing ||= restore().catch(async error => { if (rejected(error)) await clearSession(); throw error; }).finally(() => { refreshing = null; });
  return refreshing;
}
const ownerKey = () => currentUser ? `${base().href}|${currentUser.id}` : null;
async function rawRequest(resource, { method = 'GET', body, key } = {}) {
  const headers = { accept: 'application/json', authorization: `Bearer ${accessToken}` };
  if (body !== undefined) headers['content-type'] = 'application/json';
  if (key) headers['idempotency-key'] = key;
  const response = await fetch(new URL(resource, base()), { method, headers, body: body === undefined ? undefined : JSON.stringify(body), redirect: 'error', signal: AbortSignal.timeout(10000) });
  return { status: response.status, data: await response.json().catch(() => ({})) };
}
// A 401 is rejected before execution, so one retry after refreshing is safe.
async function authorizedRequest(owner, resource, options) {
  if (ownerKey() !== owner || !accessToken) throw Object.assign(Error('NOT_SENT'), { code: 'NOT_SENT' });
  const first = await rawRequest(resource, options);
  if (first.status !== 401) return first;
  try { await refreshSession(); } catch { return first; }
  return ownerKey() === owner ? rawRequest(resource, options) : first;
}
let engine = null;
function sync() {
  if (engine) return engine;
  const encryption = fn => value => { if (!safeStorage.isEncryptionAvailable()) throw Object.assign(Error('OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE'), { code: 'OS_CREDENTIAL_ENCRYPTION_UNAVAILABLE' }); return fn(value); };
  const store = createQueueStore({ dir: path.join(app.getPath('userData'), 'offline-queue'), encrypt: encryption(value => safeStorage.encryptString(value)), decrypt: encryption(value => safeStorage.decryptString(value)) });
  engine = createSyncEngine({ store, getOwner: ownerKey, transport: {
    ready: async owner => {
      if (!accessToken) { try { await refreshSession(); } catch { return false; } }
      return Boolean(accessToken) && ownerKey() === owner;
    },
    send: (owner, item) => authorizedRequest(owner, item.path, { method: 'POST', body: item.body, key: item.id }),
    lookup: (owner, key) => authorizedRequest(owner, `api/v1/sync/operations/${encodeURIComponent(key)}`)
  } });
  return engine;
}
async function heartbeat() {
  if (!currentUser) return;
  try { sync().setOnline((await fetch(new URL('api/v1/health', base()), { redirect: 'error', signal: AbortSignal.timeout(5000) })).ok); }
  catch { sync().setOnline(false); return; }
  if (!accessToken) { try { await refreshSession(); } catch { return; } }
  await sync().flush().catch(error => console.error('IQDWS sync failed:', error.code || error.name));
}
function token() { if (!accessToken) throw Object.assign(Error('SESSION_EXPIRED'), { code: 'SESSION_EXPIRED' }); return accessToken; }
function handle(channel, fn) { ipcMain.handle(channel, async (event, ...args) => { assertTrusted(event); try { return await fn(...args); } catch (error) { return { ok: false, code: error.code || 'REQUEST_FAILED' }; } }); }
function queryUrl(resource, query, keys) { const params = new URLSearchParams(); for (const key of keys) if (query?.[key]) params.set(key, String(query[key])); return `${resource}?${params}`; }
handle('iqdws:get-runtime', async () => ({ ok: true, application: 'IQDWS Desktop', version: app.getVersion(), platform: process.platform }));
handle('iqdws:auth-login', async credentials => { try { return await acceptTokens(await api('api/v1/auth/login', { method: 'POST', body: credentials })); } catch (error) { await clearSession(); return { ok: false, code: error.code || 'AUTH_UNAVAILABLE' }; } });
handle('iqdws:auth-restore', async () => {
  try { return await refreshSession(); }
  catch (error) {
    // No connectivity must not destroy the stored session.
    if (!rejected(error)) { const user = await offlineProfile(); if (user) { currentUser = user; return { ok: true, user, offline: true }; } }
    return { ok: false, code: error.code || 'SESSION_EXPIRED' };
  }
});
handle('iqdws:auth-change-password', async input => { const user = (await api('api/v1/auth/change-password', { method: 'POST', body: input, token: token() })).user; currentUser = user; return { ok: true, user }; });
handle('iqdws:auth-logout', async () => { if (refreshing) await refreshing.catch(() => {}); try { if (accessToken) await api('api/v1/auth/logout', { method: 'POST', token: accessToken }); } catch {} await clearSession(); return { ok: true }; });
handle('iqdws:dashboard-get', async query => ({ ok: true, data: await api(queryUrl('api/v1/dashboard', query, ['from', 'to', 'organizationId', 'siteId']), { token: token() }) }));
handle('iqdws:defects-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/defects', query, ['siteId', 'status', 'limit', 'before']), { token: token() }) }));
handle('iqdws:defects-create', async input => sync().submit('defect.create', input));
handle('iqdws:defects-containment', async (id, input) => sync().submit('defect.containment', input, id));
handle('iqdws:defects-close', async (id, input) => ({ ok: true, data: await api(`api/v1/defects/${encodeURIComponent(id)}/close`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ncr-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/defects/ncr', query, ['siteId', 'limit']), { token: token() }) }));
handle('iqdws:ncr-open', async (id, input) => ({ ok: true, data: await api(`api/v1/defects/${encodeURIComponent(id)}/ncr`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ncr-update8d', async (id, input) => ({ ok: true, data: await api(`api/v1/defects/ncr/${encodeURIComponent(id)}/8d`, { method: 'PATCH', body: input, token: token() }) }));
handle('iqdws:ncr-audit', async (id, query) => ({ ok: true, data: await api(queryUrl(`api/v1/defects/ncr/${encodeURIComponent(id)}/audit`, query, ['limit']), { token: token() }) }));
handle('iqdws:suppliers-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/suppliers', query, ['organizationId', 'status', 'limit']), { token: token() }) }));
handle('iqdws:supplier-audits-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/suppliers/audits', query, ['organizationId', 'siteId', 'supplierId', 'limit']), { token: token() }) }));
handle('iqdws:supplier-audits-create', async input => ({ ok: true, data: await api('api/v1/suppliers/audits', { method: 'POST', body: input, token: token() }) }));
handle('iqdws:supplier-audits-update', async (id, input) => ({ ok: true, data: await api(`api/v1/suppliers/audits/${encodeURIComponent(id)}`, { method: 'PATCH', body: input, token: token() }) }));
handle('iqdws:supplier-audits-approve', async (id, input) => ({ ok: true, data: await api(`api/v1/suppliers/audits/${encodeURIComponent(id)}/approve`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:supplier-audits-history', async (id, query) => ({ ok: true, data: await api(queryUrl(`api/v1/suppliers/audits/${encodeURIComponent(id)}/history`, query, ['limit']), { token: token() }) }));
handle('iqdws:fmea-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/fmea', query, ['siteId', 'status', 'limit']), { token: token() }) }));
handle('iqdws:fmea-create', async input => ({ ok: true, data: await api('api/v1/fmea', { method: 'POST', body: input, token: token() }) }));
handle('iqdws:fmea-update', async (id, input) => ({ ok: true, data: await api(`api/v1/fmea/${encodeURIComponent(id)}`, { method: 'PATCH', body: input, token: token() }) }));
handle('iqdws:fmea-approve', async (id, input) => ({ ok: true, data: await api(`api/v1/fmea/${encodeURIComponent(id)}/approve`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:fmea-history', async id => ({ ok: true, data: await api(`api/v1/fmea/${encodeURIComponent(id)}/history`, { token: token() }) }));
handle('iqdws:apqp-projects-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/apqp/projects', query, ['siteId', 'limit']), { token: token() }) }));
handle('iqdws:apqp-projects-create', async input => ({ ok: true, data: await api('api/v1/apqp/projects', { method: 'POST', body: input, token: token() }) }));
handle('iqdws:apqp-projects-update', async (id, input) => ({ ok: true, data: await api(`api/v1/apqp/projects/${encodeURIComponent(id)}`, { method: 'PATCH', body: input, token: token() }) }));
handle('iqdws:apqp-gate-review', async (id, input) => ({ ok: true, data: await api(`api/v1/apqp/projects/${encodeURIComponent(id)}/gates/review`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ppap-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/apqp/ppap', query, ['siteId', 'limit']), { token: token() }) }));
handle('iqdws:ppap-create', async input => ({ ok: true, data: await api('api/v1/apqp/ppap', { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ppap-submit', async (id, input) => ({ ok: true, data: await api(`api/v1/apqp/ppap/${encodeURIComponent(id)}/submit`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ppap-document-verify', async (id, input) => ({ ok: true, data: await api(`api/v1/apqp/ppap/${encodeURIComponent(id)}/documents/verify`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ppap-review', async (id, input) => ({ ok: true, data: await api(`api/v1/apqp/ppap/${encodeURIComponent(id)}/review`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ecr-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/apqp/ecr', query, ['siteId', 'limit']), { token: token() }) }));
handle('iqdws:ecr-create', async input => ({ ok: true, data: await api('api/v1/apqp/ecr', { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ecr-submit', async (id, input) => ({ ok: true, data: await api(`api/v1/apqp/ecr/${encodeURIComponent(id)}/submit`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ecr-decision', async (id, input) => ({ ok: true, data: await api(`api/v1/apqp/ecr/${encodeURIComponent(id)}/decision`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ecr-implement', async (id, input) => ({ ok: true, data: await api(`api/v1/apqp/ecr/${encodeURIComponent(id)}/implement`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ecr-verify', async (id, input) => ({ ok: true, data: await api(`api/v1/apqp/ecr/${encodeURIComponent(id)}/verify`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:apqp-history', async (type, id) => ({ ok: true, data: await api(`api/v1/apqp/${encodeURIComponent(type)}/${encodeURIComponent(id)}/history`, { token: token() }) }));
handle('iqdws:warranty-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/warranty', query, ['siteId','status','limit']), { token: token() }) }));
handle('iqdws:warranty-create', async input => sync().submit('warranty.create', input));
handle('iqdws:warranty-triage', async (id, input) => ({ ok: true, data: await api(`api/v1/warranty/${encodeURIComponent(id)}/triage`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:warranty-authorize-repair', async (id, input) => ({ ok: true, data: await api(`api/v1/warranty/${encodeURIComponent(id)}/repair-authorization`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:warranty-complete-repair', async (id, input) => ({ ok: true, data: await api(`api/v1/warranty/${encodeURIComponent(id)}/repair-completion`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:warranty-report', async query => ({ ok: true, data: await api(queryUrl('api/v1/warranty/reports/summary', query, ['siteId','organizationId']), { token: token() }) }));
handle('iqdws:warranty-history', async id => ({ ok: true, data: await api(`api/v1/warranty/${encodeURIComponent(id)}/history`, { token: token() }) }));
handle('iqdws:workforce-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/workforce', query, ['siteId', 'status', 'limit']), { token: token() }) }));
handle('iqdws:workforce-create', async input => ({ ok: true, data: await api('api/v1/workforce', { method: 'POST', body: input, token: token() }) }));
handle('iqdws:workforce-competency', async (id, input) => ({ ok: true, data: await api(`api/v1/workforce/${encodeURIComponent(id)}/competencies`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:workforce-training', async (id, input) => ({ ok: true, data: await api(`api/v1/workforce/${encodeURIComponent(id)}/training`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:workforce-history', async id => ({ ok: true, data: await api(`api/v1/workforce/${encodeURIComponent(id)}/history`, { token: token() }) }));
handle('iqdws:workforce-assess-training', async (id, trainingId, input) => ({ ok: true, data: await api(`api/v1/workforce/${encodeURIComponent(id)}/training/${encodeURIComponent(trainingId)}/effectiveness`, { method: 'PATCH', body: input, token: token() }) }));
handle('iqdws:ci-list', async query => ({ ok: true, data: await api(queryUrl('api/v1/continuous-improvement', query, ['siteId', 'status', 'limit']), { token: token() }) }));
handle('iqdws:ci-create', async input => sync().submit('ci.create', input));
handle('iqdws:ci-review', async (id, input) => ({ ok: true, data: await api(`api/v1/continuous-improvement/${encodeURIComponent(id)}/review`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ci-start', async (id, input) => ({ ok: true, data: await api(`api/v1/continuous-improvement/${encodeURIComponent(id)}/start`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ci-complete', async (id, input) => ({ ok: true, data: await api(`api/v1/continuous-improvement/${encodeURIComponent(id)}/complete`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ci-verify', async (id, input) => ({ ok: true, data: await api(`api/v1/continuous-improvement/${encodeURIComponent(id)}/verify`, { method: 'POST', body: input, token: token() }) }));
handle('iqdws:ci-history', async id => ({ ok: true, data: await api(`api/v1/continuous-improvement/${encodeURIComponent(id)}/history`, { token: token() }) }));
handle('iqdws:sync-status', async () => sync().status());
handle('iqdws:sync-now', async () => sync().sync());
handle('iqdws:sync-retry', async id => sync().retry(String(id)));
handle('iqdws:sync-discard', async id => sync().discard(String(id)));
function guards(contents) { contents.setWindowOpenHandler(() => ({ action: 'deny' })); contents.on('will-navigate', (event, target) => { try { const file = path.resolve(fileURLToPath(target)); if (process.platform === 'win32' ? file.toLowerCase() !== RENDERER_FILE.toLowerCase() : file !== RENDERER_FILE) event.preventDefault(); } catch { event.preventDefault(); } }); contents.on('will-attach-webview', event => event.preventDefault()); }
function createWindow() { const window = new BrowserWindow({ width: 1440, height: 900, minWidth: 1050, minHeight: 700, show: false, autoHideMenuBar: true, backgroundColor: '#f3f5f8', webPreferences: { preload: path.join(__dirname, 'preload.cjs'), contextIsolation: true, nodeIntegration: false, sandbox: true, webSecurity: true, allowRunningInsecureContent: false, webviewTag: false, devTools: !app.isPackaged } }); window.once('ready-to-show', () => window.show()); window.loadFile(RENDERER_FILE); }
const primaryInstance = app.requestSingleInstanceLock();
if (!primaryInstance) app.quit();
app.on('second-instance', () => { const [window] = BrowserWindow.getAllWindows(); if (window) { if (window.isMinimized()) window.restore(); window.focus(); } });
if (primaryInstance) app.whenReady().then(() => { session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false)); session.defaultSession.setPermissionCheckHandler(() => false); app.on('web-contents-created', (_event, contents) => guards(contents)); createWindow(); setInterval(() => { heartbeat().catch(() => {}); }, 30000); app.on('activate', () => { if (!BrowserWindow.getAllWindows().length) createWindow(); }); }).catch(error => { console.error('IQDWS startup failed:', error.message); app.quit(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });
