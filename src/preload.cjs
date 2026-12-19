'use strict';
const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('iqdwsDesktop',Object.freeze({
getRuntime:()=>ipcRenderer.invoke('iqdws:get-runtime'),login:x=>ipcRenderer.invoke('iqdws:auth-login',x),restoreSession:()=>ipcRenderer.invoke('iqdws:auth-restore'),changePassword:x=>ipcRenderer.invoke('iqdws:auth-change-password',x),logout:()=>ipcRenderer.invoke('iqdws:auth-logout'),getDashboard:x=>ipcRenderer.invoke('iqdws:dashboard-get',x),
listDefects:x=>ipcRenderer.invoke('iqdws:defects-list',x),createDefect:x=>ipcRenderer.invoke('iqdws:defects-create',x),containment:(id,x)=>ipcRenderer.invoke('iqdws:defects-containment',id,x),closeDefect:(id,x)=>ipcRenderer.invoke('iqdws:defects-close',id,x),listNcr:x=>ipcRenderer.invoke('iqdws:ncr-list',x),openNcr:(id,x)=>ipcRenderer.invoke('iqdws:ncr-open',id,x),update8D:(id,x)=>ipcRenderer.invoke('iqdws:ncr-update8d',id,x),getNcrAudit:(id,x)=>ipcRenderer.invoke('iqdws:ncr-audit',id,x)
}));
