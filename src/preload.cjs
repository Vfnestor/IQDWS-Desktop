'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('iqdwsDesktop', Object.freeze({
  getRuntime: () => ipcRenderer.invoke('iqdws:get-runtime'), login: credentials => ipcRenderer.invoke('iqdws:auth-login', credentials),
  restoreSession: () => ipcRenderer.invoke('iqdws:auth-restore'), changePassword: credentials => ipcRenderer.invoke('iqdws:auth-change-password', credentials),
  logout: () => ipcRenderer.invoke('iqdws:auth-logout'), getDashboard: query => ipcRenderer.invoke('iqdws:dashboard-get', query)
}));
