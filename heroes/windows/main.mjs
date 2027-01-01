import {readFileSync} from 'node:fs';
import {station} from './transfer.mjs';
import {heroVersion,design,paintBytes} from './dist/hero-design.js';
import {app,ipcMain,BrowserWindow,globalShortcut,Menu,powerSaveBlocker,screen} from 'electron';
import {fileURLToPath} from 'node:url';
import {displays,startHost} from './host.mjs';
import {readBrushSize} from './kiosk-settings.mjs';

const maintenance='--pelagia-close-for-maintenance';
if(!app.requestSingleInstanceLock())app.exit(0);
else if(process.argv.includes(maintenance))app.exit(0);
else app.on('second-instance',(_event,argv)=>{
  if(argv.includes(maintenance))app.quit();
});
app.commandLine.appendSwitch('disable-pinch');
app.commandLine.appendSwitch('disable-renderer-backgrounding');
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows');
const preview=process.argv.includes('--preview');
const brushSizePercent=readBrushSize(fileURLToPath(new URL('../../../',import.meta.url)));
const windows=new Map();
let bridge,sending=false;
if(!preview){
  try{
    const config=JSON.parse(readFileSync(new URL('../../../hero-station.json',import.meta.url),'utf8').replace(/^\uFEFF/,''));
    bridge=station(config,{version:heroVersion,design,size:paintBytes});
  }catch(error){
    if(error.code!=='ENOENT')throw error;
  }
}
ipcMain.handle('hero-release',async(event,job)=>{
  const alive=()=>windows.get('editor')?.w.webContents===event.sender&&windows.has('projector')&&!exiting;
  if(!bridge||sending||!alive())return {error:'Waiting for projector'};
  sending=true;
  try{return await bridge.release(job,alive);}
  catch(error){return {error:error.message==='Room 3 is busy'?error.message:'Room 3 is unavailable'};}
  finally{sending=false;}
});
let host,timer,exiting=false;
app.on('window-all-closed',()=>{});
app.on('before-quit',()=>{exiting=true;clearTimeout(timer);});
app.on('will-quit',()=>{
  globalShortcut.unregisterAll();
  host?.close();
});

function schedule(){
  clearTimeout(timer);
  timer=setTimeout(layout,750);
}
function create(role,display){
  const w=new BrowserWindow({
    ...display.bounds,show:false,frame:false,resizable:false,movable:false,skipTaskbar:true,
    alwaysOnTop:true,focusable:role!=='projector',backgroundColor:'#000000',
    webPreferences:{
      preload:role==='editor'&&bridge?fileURLToPath(new URL('./preload.cjs',import.meta.url)):undefined,
      sandbox:true,contextIsolation:true,nodeIntegration:false,devTools:false,backgroundThrottling:false
    }
  });
  windows.set(role,{display,w});
  w.on('close',e=>{if(!exiting)e.preventDefault();});
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}));
  w.webContents.on('will-navigate',e=>e.preventDefault());
  w.webContents.on('before-input-event',(event,key)=>{
    if(key.control&&key.alt&&key.shift&&key.code==='KeyQ')app.quit();
    if(key.key==='F11'||key.key==='Escape'||key.alt&&key.key==='F4')event.preventDefault();
  });
  function recover(){
    if(exiting||windows.get(role)?.w!==w)return;
    windows.delete(role);
    if(!w.isDestroyed())w.destroy();
    schedule();
  }
  w.webContents.on('render-process-gone',recover);
  w.webContents.once('did-finish-load',()=>{
    if(w.isDestroyed())return;
    w.setBounds(display.bounds);
    if(role==='projector')w.showInactive();else w.show();
    w.setKiosk(true);
    if(!w.isFullScreen())w.setFullScreen(true);
  });
  const url=new URL(host.url(role));
  if(bridge&&role==='editor')url.searchParams.set('paired','1');
  url.searchParams.set('brushSizePercent',brushSizePercent);
  w.loadURL(url.href).catch(recover);
}

function layout(){
  if(exiting)return;
  const desired=new Map(displays(screen.getPrimaryDisplay(),screen.getAllDisplays(),preview));
  for(const [role,{display,w}] of windows){
    const next=desired.get(role);
    if(next?.id===display.id&&JSON.stringify(next.bounds)===JSON.stringify(display.bounds))continue;
    windows.delete(role);
    if(!w.isDestroyed())w.destroy();
  }
  for(const [role,display] of desired)if(!windows.has(role))create(role,display);
}

app.whenReady().then(async()=>{
  host=await startHost(fileURLToPath(new URL('.',import.meta.url)));
  Menu.setApplicationMenu(null);
  powerSaveBlocker.start('prevent-display-sleep');
  globalShortcut.register('Control+Alt+Shift+Q',()=>app.quit());
  for(const event of ['display-added','display-removed','display-metrics-changed'])screen.on(event,schedule);
  layout();
}).catch(error=>{console.error(error);app.exit(1);});
