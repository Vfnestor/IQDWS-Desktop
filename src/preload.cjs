'use strict';
const { contextBridge, ipcRenderer } = require('electron');
contextBridge.exposeInMainWorld('iqdwsDesktop', Object.freeze({
  getRuntime: () => ipcRenderer.invoke('iqdws:get-runtime'), login: input => ipcRenderer.invoke('iqdws:auth-login', input), restoreSession: () => ipcRenderer.invoke('iqdws:auth-restore'), changePassword: input => ipcRenderer.invoke('iqdws:auth-change-password', input), logout: () => ipcRenderer.invoke('iqdws:auth-logout'), getDashboard: query => ipcRenderer.invoke('iqdws:dashboard-get', query),
  listDefects: query => ipcRenderer.invoke('iqdws:defects-list', query), createDefect: input => ipcRenderer.invoke('iqdws:defects-create', input), containment: (id, input) => ipcRenderer.invoke('iqdws:defects-containment', id, input), closeDefect: (id, input) => ipcRenderer.invoke('iqdws:defects-close', id, input), listNcr: query => ipcRenderer.invoke('iqdws:ncr-list', query), openNcr: (id, input) => ipcRenderer.invoke('iqdws:ncr-open', id, input), update8D: (id, input) => ipcRenderer.invoke('iqdws:ncr-update8d', id, input), getNcrAudit: (id, query) => ipcRenderer.invoke('iqdws:ncr-audit', id, query),
  listSuppliers: query => ipcRenderer.invoke('iqdws:suppliers-list', query), listSupplierAudits: query => ipcRenderer.invoke('iqdws:supplier-audits-list', query), createSupplierAudit: input => ipcRenderer.invoke('iqdws:supplier-audits-create', input), updateSupplierAudit: (id, input) => ipcRenderer.invoke('iqdws:supplier-audits-update', id, input), approveSupplierAudit: (id, input) => ipcRenderer.invoke('iqdws:supplier-audits-approve', id, input), getSupplierAuditHistory: (id, query) => ipcRenderer.invoke('iqdws:supplier-audits-history', id, query),
  listFmea: query => ipcRenderer.invoke('iqdws:fmea-list', query), createFmea: input => ipcRenderer.invoke('iqdws:fmea-create', input), updateFmea: (id, input) => ipcRenderer.invoke('iqdws:fmea-update', id, input), approveFmea: (id, input) => ipcRenderer.invoke('iqdws:fmea-approve', id, input), getFmeaHistory: id => ipcRenderer.invoke('iqdws:fmea-history', id),
  listApqpProjects: query => ipcRenderer.invoke('iqdws:apqp-projects-list', query), createApqpProject: input => ipcRenderer.invoke('iqdws:apqp-projects-create', input), updateApqpProject: (id, input) => ipcRenderer.invoke('iqdws:apqp-projects-update', id, input), reviewApqpGate: (id, input) => ipcRenderer.invoke('iqdws:apqp-gate-review', id, input),
  listPpap: query => ipcRenderer.invoke('iqdws:ppap-list', query), createPpap: input => ipcRenderer.invoke('iqdws:ppap-create', input), submitPpap: (id, input) => ipcRenderer.invoke('iqdws:ppap-submit', id, input), verifyPpapDocument: (id, input) => ipcRenderer.invoke('iqdws:ppap-document-verify', id, input), reviewPpap: (id, input) => ipcRenderer.invoke('iqdws:ppap-review', id, input),
  listEcr: query => ipcRenderer.invoke('iqdws:ecr-list', query), createEcr: input => ipcRenderer.invoke('iqdws:ecr-create', input), submitEcr: (id, input) => ipcRenderer.invoke('iqdws:ecr-submit', id, input), decideEcr: (id, input) => ipcRenderer.invoke('iqdws:ecr-decision', id, input), implementEcr: (id, input) => ipcRenderer.invoke('iqdws:ecr-implement', id, input), verifyEcr: (id, input) => ipcRenderer.invoke('iqdws:ecr-verify', id, input), getApqpHistory: (type, id) => ipcRenderer.invoke('iqdws:apqp-history', type, id),
  listWarranty: query => ipcRenderer.invoke('iqdws:warranty-list', query), createWarranty: input => ipcRenderer.invoke('iqdws:warranty-create', input), triageWarranty: (id,input) => ipcRenderer.invoke('iqdws:warranty-triage', id, input), authorizeWarrantyRepair: (id,input) => ipcRenderer.invoke('iqdws:warranty-authorize-repair', id, input), completeWarrantyRepair: (id,input) => ipcRenderer.invoke('iqdws:warranty-complete-repair', id, input), getWarrantyReport: query => ipcRenderer.invoke('iqdws:warranty-report', query), getWarrantyHistory: id => ipcRenderer.invoke('iqdws:warranty-history', id),
  listWorkforce: query => ipcRenderer.invoke('iqdws:workforce-list', query),
  createWorkforce: input => ipcRenderer.invoke('iqdws:workforce-create', input),
  addWorkforceCompetency: (id, input) => ipcRenderer.invoke('iqdws:workforce-competency', id, input),
  recordWorkforceTraining: (id, input) => ipcRenderer.invoke('iqdws:workforce-training', id, input),
  getWorkforceHistory: id => ipcRenderer.invoke('iqdws:workforce-history', id),
  assessWorkforceTraining: (id, trainingId, input) => ipcRenderer.invoke('iqdws:workforce-assess-training', id, trainingId, input),
  listInitiatives: query => ipcRenderer.invoke('iqdws:ci-list', query),
  createInitiative: input => ipcRenderer.invoke('iqdws:ci-create', input),
  reviewInitiative: (id, input) => ipcRenderer.invoke('iqdws:ci-review', id, input),
  startInitiative: (id, input) => ipcRenderer.invoke('iqdws:ci-start', id, input),
  completeInitiative: (id, input) => ipcRenderer.invoke('iqdws:ci-complete', id, input),
  verifyInitiative: (id, input) => ipcRenderer.invoke('iqdws:ci-verify', id, input),
  getInitiativeHistory: id => ipcRenderer.invoke('iqdws:ci-history', id),
  getSyncStatus: () => ipcRenderer.invoke('iqdws:sync-status'),
  syncNow: () => ipcRenderer.invoke('iqdws:sync-now'),
  retrySync: id => ipcRenderer.invoke('iqdws:sync-retry', id),
  discardSync: id => ipcRenderer.invoke('iqdws:sync-discard', id)
}));
