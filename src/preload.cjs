'use strict';
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('iqdwsDesktop', Object.freeze({
  getRuntime: () => ipcRenderer.invoke('iqdws:get-runtime'),
  login: input => ipcRenderer.invoke('iqdws:auth-login', input),
  restoreSession: () => ipcRenderer.invoke('iqdws:auth-restore'),
  changePassword: input => ipcRenderer.invoke('iqdws:auth-change-password', input),
  logout: () => ipcRenderer.invoke('iqdws:auth-logout'),
  getDashboard: query => ipcRenderer.invoke('iqdws:dashboard-get', query),

  listDefects: query => ipcRenderer.invoke('iqdws:defects-list', query),
  createDefect: input => ipcRenderer.invoke('iqdws:defects-create', input),
  containment: (id, input) => ipcRenderer.invoke('iqdws:defects-containment', id, input),
  closeDefect: (id, input) => ipcRenderer.invoke('iqdws:defects-close', id, input),
  listNcr: query => ipcRenderer.invoke('iqdws:ncr-list', query),
  openNcr: (id, input) => ipcRenderer.invoke('iqdws:ncr-open', id, input),
  update8D: (id, input) => ipcRenderer.invoke('iqdws:ncr-update8d', id, input),
  getNcrAudit: (id, query) => ipcRenderer.invoke('iqdws:ncr-audit', id, query),

  listSuppliers: query => ipcRenderer.invoke('iqdws:suppliers-list', query),
  listSupplierAudits: query => ipcRenderer.invoke('iqdws:supplier-audits-list', query),
  createSupplierAudit: input => ipcRenderer.invoke('iqdws:supplier-audits-create', input),
  updateSupplierAudit: (id, input) => ipcRenderer.invoke('iqdws:supplier-audits-update', id, input),
  approveSupplierAudit: (id, input) => ipcRenderer.invoke('iqdws:supplier-audits-approve', id, input),
  getSupplierAuditHistory: (id, query) => ipcRenderer.invoke('iqdws:supplier-audits-history', id, query),

  listFmea: query => ipcRenderer.invoke('iqdws:fmea-list', query),
  createFmea: input => ipcRenderer.invoke('iqdws:fmea-create', input),
  updateFmea: (id, input) => ipcRenderer.invoke('iqdws:fmea-update', id, input),
  approveFmea: (id, input) => ipcRenderer.invoke('iqdws:fmea-approve', id, input),
  getFmeaHistory: id => ipcRenderer.invoke('iqdws:fmea-history', id)
}));
