import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {spawnSync} from 'node:child_process';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {displays,heroAssets,startHost} from '../heroes/windows/host.mjs';

const touch={id:51},projection={id:17};
assert.deepEqual(displays(touch,[projection,touch],false),[['projector',projection],['editor',touch]]);
assert.deepEqual(displays(touch,[touch],false),[['preview',touch]]);
assert.deepEqual(displays(touch,[projection,touch],true),[['preview',touch]]);

const src=fileURLToPath(new URL('../',import.meta.url));
const test=fs.mkdtempSync(path.join(os.tmpdir(),'pelagia-heroes-'));
const donor=path.join(test,'Room 2','Runtime'),dest=path.join(test,'Heroes installation');
const app=path.join(dest,'Runtime','resources','app');
function install(...args){
  return spawnSync(process.execPath,[path.join(src,'tools/install-heroes.mjs'),...args],{encoding:'utf8'});
}
let host;
try{
  // A small stand-in for a Room 2 installation. No Electron or paired
  // hardware is necessary to check installer isolation and the web host.
  for(const name of ['electron.exe','locales/en-US.pak','resources/default_app.asar','resources/app.asar',
    'resources/app/transfer.mjs','resources/app/dist/game.js','station.json']){
    const file=path.join(donor,name);
    fs.mkdirSync(path.dirname(file),{recursive:true});
    fs.writeFileSync(file,'donor');
  }
  assert.notEqual(install(path.dirname(donor),donor).status,0);
  assert.notEqual(install(path.join(donor,'subfolder'),donor).status,0);
  assert.notEqual(install(dest,path.join(test,'missing')).status,0);
  const first=install(dest,donor);
  assert.equal(first.status,0,first.stderr);
  assert.deepEqual(fs.readFileSync(path.join(app,'transfer.mjs')),fs.readFileSync(path.join(src,'room2/transfer.mjs')));
  const config=path.join(dest,'kiosk-config.json');
  const defaults=JSON.parse(fs.readFileSync(path.join(src,'kiosk-config.json'),'utf8'));
  assert.deepEqual(JSON.parse(fs.readFileSync(config,'utf8')),defaults);
  const custom={...defaults,brushSizePercent:defaults.brushSizePercent===21?22:21};
  fs.writeFileSync(config,JSON.stringify(custom));
  assert.equal(fs.readFileSync(path.join(donor,'resources/app/transfer.mjs'),'utf8'),'donor');
  assert.equal(fs.readFileSync(path.join(dest,'Runtime/locales/en-US.pak'),'utf8'),'donor');
  for(const name of ['resources/default_app.asar','resources/app.asar','station.json']){
    assert(!fs.existsSync(path.join(dest,'Runtime',name)),name);
  }
  fs.writeFileSync(path.join(app,'heroes','stale.js'),'old');
  const update=install(dest);
  assert.equal(update.status,0,update.stderr);
  assert.deepEqual(JSON.parse(fs.readFileSync(config,'utf8')),custom);
  const {readBrushSize}=await import(pathToFileURL(path.join(app,'kiosk-settings.mjs')));
  assert.equal(readBrushSize(dest),custom.brushSizePercent);
  assert(!fs.existsSync(path.join(app,'heroes','stale.js')));
  assert(fs.readFileSync(path.join(dest,'Start Heroes.cmd'),'utf8').includes('\r\n'));
  const main=JSON.parse(fs.readFileSync(path.join(app,'package.json'),'utf8')).main;
  assert.equal(spawnSync(process.execPath,['--check',path.join(app,main)]).status,0);
  await import(pathToFileURL(path.join(app,'heroes/model.js')));
  host=await startHost(app);
  const editor=new URL(host.url('editor')),projector=new URL(host.url('projector'));
  assert.equal(editor.origin,projector.origin);
  assert.equal(editor.hostname,'127.0.0.1');
  assert.equal(projector.searchParams.get('role'),'projector');
  assert.equal((await fetch(editor)).status,200);
  assert.equal((await fetch(projector)).status,200);
  for(const file of heroAssets(src)){
    const response=await fetch(editor.origin+'/'+file);
    assert.equal(response.status,200,file);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),fs.readFileSync(path.join(src,file)),file);
    if(file.endsWith('.js')){
      assert.equal(response.headers.get('Content-Type'),'text/javascript');
      const js=fs.readFileSync(path.join(src,file),'utf8');
      for(const [,relative] of js.matchAll(/\b(?:from|import)\s*['"](\.{1,2}\/[^'"]+)['"]/g)){
        const dep=new URL(relative,response.url);
        assert.equal((await fetch(dep,{method:'HEAD'})).status,200,dep.href);
      }
    }
  }
  for(const file of ['station.json','hero-station.json','preload.cjs','transfer.mjs','main.mjs','heroes/windows/host.mjs','dist/layout.json','room2/app.js','schools/status'])
    assert.equal((await fetch(editor.origin+'/'+file)).status,404,file);
  assert.equal((await fetch(editor,{method:'POST'})).status,404);
  console.log('Heroes installation, isolated update, role selection, local resources and module imports passed.');
}finally{
  host?.close();
  fs.rmSync(test,{recursive:true,force:true});
}
