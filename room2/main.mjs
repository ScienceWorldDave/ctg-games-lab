import {app,BrowserWindow,globalShortcut,ipcMain,Menu,powerSaveBlocker,screen} from 'electron';
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {design,bytes} from './dist/school-design.js';
import {station} from './transfer.mjs';
import {readBrushSize} from './kiosk-settings.mjs';

const here=path.dirname(fileURLToPath(import.meta.url));
const installed=path.resolve(here,'../../..');
const root=fs.existsSync(path.join(installed,'.pelagia-room2'))?installed:here;
const file=name=>path.join(root,name);
const log=(...args)=>{
  const message=new Date().toISOString()+' '+args.join(' ')+'\r\n';
  try{
    if((fs.statSync(file('station.log'),{throwIfNoEntry:false})?.size??0)>500000)fs.writeFileSync(file('station.log'),'');
    fs.appendFileSync(file('station.log'),message);
  }catch{console.log(message);}
};
const maintenance='--pelagia-close-for-maintenance';
if(!app.requestSingleInstanceLock())app.exit(0);
else if(process.argv.includes(maintenance))app.exit(0);
else app.on('second-instance',(_event,argv)=>{
  if(argv.includes(maintenance))app.quit();
});
app.commandLine.appendSwitch('disable-pinch');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
app.on('window-all-closed',()=>{});
let exiting=false;
app.on('before-quit',()=>{exiting=true;});
app.on('will-quit',()=>globalShortcut.unregisterAll());
function stop(){exiting=true;app.quit();}
const windows=new Map(),last=new Map(),started=new Map();
let conf={},link,connection='Checking Room 3',busy=false,current,latest,timer,probing=false;
let failureUntil=0;
try{
  conf=JSON.parse(fs.readFileSync(file('station.json'),'utf8').replace(/^\uFEFF/,''));
  if(!conf||typeof conf!=='object')conf={};
  link=station(conf);
}catch(e){log('Configuration',e.message);connection='Pair this station with Room 3';}
const brushSizePercent=readBrushSize(root,log);
const idle=Number.isInteger(conf.idleSeconds)&&conf.idleSeconds>=30?conf.idleSeconds:120;
const preview=conf.preview===true||process.argv.includes('--preview');
const editRole=preview?'preview':'editor';
const roleFor=e=>[...windows].find(([,w])=>!w.isDestroyed()&&w.webContents===e.sender)?.[0];
const alive=()=>[editRole,...(preview?[]:['projector'])].every(r=>windows.has(r)&&Date.now()-(last.get(r)||0)<3600);
function send(role,msg){
  const w=windows.get(role);
  if(w&&!w.isDestroyed()&&!w.webContents.isDestroyed())w.webContents.send('station',msg);
}
function broadcast(msg){for(const r of windows.keys())send(r,msg);}
function status(){
  const ready=alive()&&!busy&&connection==='Ready'&&Date.now()>failureUntil;
  const text=busy?(current?'Follow your fish to Room 3':'Preparing your school'):
    !alive()?'Waiting for projector':Date.now()<failureUntil?'Release interrupted. Your design is saved here.':
    ready?'Ready for Room 3':connection==='Transferring'?'Previous school arriving in Room 3':connection;
  send(editRole,{type:'status',ready,busy,text,idle});
}
async function probe(){
  if(!link||busy||probing)return;
  probing=true;
  const previous=connection;
  try{connection=(await link.status()).mode;}catch(e){
    connection='Room 3 offline';
    if(previous!==connection)log('Connection',e.message);
  }finally{probing=false;status();}
}
function validate(data){
  if(data.pixels!=null&&(!(data.pixels instanceof Uint8Array)||data.pixels.length!==bytes))throw Error('Invalid paint');
  return {type:'design',style:design(data.style),pixels:data.pixels};
}
ipcMain.on('pulse',e=>{const r=roleFor(e);if(r)last.set(r,Date.now());});
ipcMain.on('ready',e=>{
  const r=roleFor(e);if(!r)return;
  if(latest)send(r,latest);
  send(r,{type:'initialized'});
  if(current)send(r,current);
  status();
});
ipcMain.on('edit',(e,data)=>{
  if(busy||roleFor(e)!==editRole)return;
  try{
    const message=validate(data);
    latest={...message,pixels:message.pixels||latest?.pixels};
    send('projector',message);
  }catch(err){log('Edit',err.message);}
});
ipcMain.on('submit',async(e,data)=>{
  if(roleFor(e)!==editRole||busy)return;
  if(!link||!alive()||connection!=='Ready'){status();return;}
  busy=true;status();
  try{
    latest=validate(data);send('projector',latest);
    current=await link.release(latest,alive);
    log('Released school',new Date(current.start).toISOString());
    broadcast(current);status();
    setTimeout(()=>{
      current=latest=null;busy=false;connection='Transferring';
      broadcast({type:'reset'});status();probe();
    },Math.max(0,current.start+1000*current.plan.reset-Date.now()));
  }catch(err){
    log('Release',err.message);busy=false;connection='Checking Room 3';
    failureUntil=Date.now()+3800;status();probe();
  }
});
function create(role,display){
  const w=new BrowserWindow({
    ...display.bounds,show:false,frame:false,backgroundColor:'#000000',autoHideMenuBar:true,
    skipTaskbar:true,alwaysOnTop:true,resizable:false,movable:false,fullscreenable:true,
    focusable:role!=='projector',webPreferences:{
      sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:false,
      backgroundThrottling:false,preload:path.join(here,'preload.cjs')
    }
  });
  windows.set(role,w);started.set(role,Date.now());last.delete(role);
  w.on('close',e=>{if(!exiting)e.preventDefault();});
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  w.webContents.on('will-navigate',e=>e.preventDefault());
  w.webContents.on('before-input-event',(event,input)=>{
    if(input.control&&input.alt&&input.shift&&input.code==='KeyQ')stop();
    if(input.key==='F11'||input.key==='Escape'||input.alt&&input.key==='F4')event.preventDefault();
  });
  w.webContents.on('render-process-gone',(_e,d)=>{
    if(!exiting&&windows.get(role)===w){log(role,d.reason);rebuild();}
  });
  w.webContents.on('did-fail-load',(_e,code,desc)=>log(role,code,desc));
  w.webContents.once('did-finish-load',()=>{
    if(w.isDestroyed())return;
    w.setBounds(display.bounds);
    if(role==='projector')w.showInactive();else w.show();
    w.setKiosk(true);
    if(!w.isFullScreen())w.setFullScreen(true);
    log(role,'opened on',display.id,JSON.stringify(w.getBounds()));
  });
  w.loadFile(path.join(here,'index.html'),{query:{role,brushSizePercent:String(brushSizePercent)}}).catch(err=>log(role,err.message));
}
function layout(){
  if(exiting)return;
  const displays=screen.getAllDisplays(),primary=screen.getPrimaryDisplay();
  log('Displays',JSON.stringify(displays.map(({id,label,bounds})=>({id,label,bounds}))));
  const choose=(value,except)=>displays.find(d=>d.id!==except&&(value==='primary'?d.id===primary.id:
    value==='secondary'?d.id!==primary.id:String(d.id)===String(value)||d.label===value));
  const touch=choose(conf.editorDisplay??'primary');
  const projector=touch&&choose(conf.projectorDisplay??'secondary',touch.id);
  const previous=[...windows.values()];windows.clear();last.clear();
  for(const w of previous)if(!w.isDestroyed())w.destroy();
  if(!touch&&!preview){log('Editor display missing');return;}
  if(projector&&!preview)create('projector',projector);
  create(editRole,touch||primary);
}
function rebuild(){
  clearTimeout(timer);timer=setTimeout(layout,850);
}
app.whenReady().then(()=>{
Menu.setApplicationMenu(null);
powerSaveBlocker.start('prevent-display-sleep');
globalShortcut.register('Control+Alt+Shift+Q',stop);
for(const event of ['display-added','display-removed','display-metrics-changed'])screen.on(event,rebuild);
layout();probe();
setInterval(probe,1900);
setInterval(()=>{
  status();
  for(const role of windows.keys()){
    if(Date.now()-(last.get(role)||started.get(role))>14000){
      log('No rendered frames',role);started.set(role,Date.now());last.delete(role);
      rebuild();break;
    }
  }
},1000);
}).catch(error=>{log("Startup",error.message);app.exit(1);});
