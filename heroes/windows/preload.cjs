const {ipcRenderer,contextBridge}=require('electron');
contextBridge.exposeInMainWorld('heroStation',{
  paired:true,
  release:job=>ipcRenderer.invoke('hero-release',job)
});
