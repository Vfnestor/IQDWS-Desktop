'use strict';

const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('iqdwsDesktop', Object.freeze({
  getRuntime: () => ipcRenderer.invoke('iqdws:get-runtime'),
  login: credentials => ipcRenderer.invoke('iqdws:auth-login', credentials),
  restoreSession: () => ipcRenderer.invoke('iqdws:auth-restore'),
  logout: () => ipcRenderer.invoke('iqdws:auth-logout')
}));
