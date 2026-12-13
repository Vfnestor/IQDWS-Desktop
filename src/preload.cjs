const { contextBridge } = require("electron");
contextBridge.exposeInMainWorld("iqdwsDesktop",Object.freeze({
  application:"IQDWS Desktop",version:"0.1.0",platform:process.platform
}));
