const {ipcRenderer,contextBridge}=require('electron');
contextBridge.exposeInMainWorld('kiosk',{
  listen(callback){ipcRenderer.on('station',(_e,message)=>callback(message));},
  pulse(){ipcRenderer.send('pulse');},
  ready(){ipcRenderer.send('ready');},
  edit(data){ipcRenderer.send('edit',data);},
  submit(data){ipcRenderer.send('submit',data);}
});
