const { app, BrowserWindow } = require("electron");
const path = require("node:path");
function createMainWindow() {
  const window = new BrowserWindow({
    width:1440,height:900,minWidth:1100,minHeight:700,show:false,
    webPreferences:{
      preload:path.join(__dirname,"preload.cjs"),
      contextIsolation:true,nodeIntegration:false,sandbox:true
    }
  });
  window.loadFile(path.join(__dirname,"renderer","index.html"));
  window.once("ready-to-show",()=>window.show());
}
app.whenReady().then(()=>{
  createMainWindow();
  app.on("activate",()=>{if(BrowserWindow.getAllWindows().length===0)createMainWindow();});
});
app.on("window-all-closed",()=>{if(process.platform!=="darwin")app.quit();});
