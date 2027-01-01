'use strict';
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const net=require('node:net');
const {randomBytes}=require('node:crypto');
const {execFileSync,spawn}=require('node:child_process');
const {createInterface}=require('node:readline/promises');
const {listPm2}=require('./windows.cjs');
const {port}=require('./link.cjs');

async function setup(rl) {
  if(process.platform!=='win32'||parseInt(process.versions.node)<22) throw Error('Use Node.js 22 or later on this Windows PC.');
  const home=path.join(process.env.LOCALAPPDATA,'VisVisStation');
  const file=path.join(home,'pair.json');
  const old=fs.existsSync(file)?JSON.parse(fs.readFileSync(file,'utf8')):{};
  const ask=async(label,value='')=>(await rl.question(label+(value!==''?' ['+value+']':'')+': ')).trim()||String(value);
  const ips=Object.values(os.networkInterfaces()).flat().filter(a=>a.family==='IPv4'&&!a.internal).map(a=>a.address);
  console.log('VisVis station setup. Run as the signed-in exhibit user, between shows.');
  console.log('IPv4 addresses on this computer:',ips.join(', '));
  const host=await ask('This station’s wired IPv4',old.host||(ips.length===1?ips[0]:''));
  const controller=await ask('VisVis wired IPv4',old.controller);
  if(!ips.includes(host)||!net.isIPv4(controller)||controller===host||controller==='0.0.0.0')
    throw Error('Use two different wired IPv4 addresses, including one on this PC.');
  const role=(await ask('Station type (fish / audio / heroes / custom)',old.role)).toLowerCase();
  const profiles=new Map([
    ['fish', ['C:\\CTG\\Pelagia-Room2\\Runtime\\electron.exe',0]],
    ['audio',['C:\\CTG\\Pelagia-Audio\\Pelagia-Audio.exe',1]],
    ['heroes',['C:\\CTG\\Pelagia-Heroes\\Runtime\\electron.exe','']],
    ['custom',['','']]
  ]);
  if(!profiles.has(role)) throw Error('Unknown station type.');
  const [defaultExe,defaultId]=profiles.get(role);
  const processes=await listPm2();
  console.table(processes);
  const value=await ask('Molly PM2 ID (verify the name above)',role===old.role?old.pm2Id:defaultId);
  const proc=processes.find(x=>x.id===Number(value));
  if(!/^\d+$/.test(value)||!proc?.name) throw Error('No process selected. Verify pm2 list first.');
  const input=(await ask('Dedicated Pelagia .exe path',role===old.role?old.exe:defaultExe)).replace(/^"|"$/g,'');
  if(!/^[a-z]:\\.+\.exe$/i.test(input)||!fs.statSync(input,{throwIfNoEntry:false})?.isFile())
    throw Error('Install the Pelagia application first and enter its full executable path.');
  const exe=path.normalize(input);
  const checkout=path.resolve(__dirname,'..');
  if(!fs.existsSync(path.join(checkout,'.git'))) throw Error('Run setup from the Git checkout.');
  console.log('VisVis at '+controller+' will be able to stop/start PM2 '+proc.id+' ('+proc.name+'), open/close '+exe+' and request updates from '+checkout+'.');
  if(await ask('Type YES to pair and start at sign-in')!=='YES') throw Error('Cancelled.');
  const key=randomBytes(16).toString('hex');
  const config={host,controller,key,role,exe,pm2Id:proc.id,pm2Name:proc.name,checkout};
  fs.mkdirSync(home,{recursive:true});
  for(const name of ['link','windows','update','agent']) fs.copyFileSync(path.join(__dirname,name+'.cjs'),path.join(home,name+'.cjs'));
  fs.writeFileSync(file,JSON.stringify(config,null,2));
  // The startup link runs in this user's desktop. No service or system account.
  const ps=path.join(process.env.SystemRoot,'System32','WindowsPowerShell','v1.0','powershell.exe');
  const entry=path.join(home,'agent.cjs');
  const link=`
$ErrorActionPreference='Stop'
$ws=New-Object -ComObject WScript.Shell
$s=$ws.CreateShortcut((Join-Path ([Environment]::GetFolderPath('Startup')) 'VisVis Station.lnk'))
$s.TargetPath=$env:VV_NODE
$s.Arguments='"'+$env:VV_ENTRY+'"'
$s.WorkingDirectory=Split-Path -Parent $env:VV_ENTRY
$s.WindowStyle=7
$s.Save()`;
  execFileSync(ps,['-NoProfile','-NonInteractive','-Command',link],{env:{...process.env,VV_NODE:process.execPath,VV_ENTRY:entry}});
  if(!old.key){
    const child=spawn(process.execPath,[entry],{cwd:home,detached:true,windowsHide:true,stdio:'ignore'});
    child.unref();
  }
  console.log('\nEnter on VisVis under Gallery control > Setup:');
  console.log('Station IP:',host,'  Pairing key:',key);
  console.log('Keep this key private. A new setup replaces the key.');
  console.log('Allow TCP',port,'from',controller,'to',host,'only. Use Allow station.cmd as administrator.');
  if(old.key) console.log('Sign out and back in to replace the old agent. The new pairing applies after sign-in.');
  console.log('Check the station from VisVis. Local diagnostics:',path.join(home,'agent.log'));
}
const rl=createInterface({input:process.stdin,output:process.stdout});
setup(rl).catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>rl.close());
