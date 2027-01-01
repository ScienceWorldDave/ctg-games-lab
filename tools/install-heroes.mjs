// Copy the runtime into a dedicated installation. The existing Room 2
// station is a read-only source of Electron binaries on the first run.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {heroAssets} from '../heroes/windows/host.mjs';

const source=fileURLToPath(new URL('../',import.meta.url));
if(!process.argv[2]||process.argv.length>4)throw Error('Usage: install-heroes.mjs <destination> [Electron runtime folder]');
const dest=path.resolve(process.argv[2]),runtime=path.join(dest,'Runtime');
const marker=path.join(dest,'.pelagia-heroes'),updating=fs.existsSync(marker);
function contains(a,b){
  const relative=path.relative(a,b);
  return !path.isAbsolute(relative)&&relative!=='..'&&!relative.startsWith('..'+path.sep);
}
if(contains(source,dest))throw Error('Choose a destination outside the checkout.');
if(!updating&&fs.existsSync(dest)&&fs.readdirSync(dest).length)throw Error('Choose an empty destination for Heroes.');
const from=updating?runtime:path.resolve(process.argv[3]||'');
if(!updating&&(!process.argv[3]||contains(from,dest)||contains(dest,from)))throw Error('Pass a separate Electron runtime folder.');
if(!fs.existsSync(path.join(from,'electron.exe')))throw Error('Could not find electron.exe in '+from);
const assets=heroAssets(source);
const windows=path.join(source,'heroes/windows');
const markerText='Pelagia Heroes v1\n';
if(updating&&fs.readFileSync(marker,'utf8')!==markerText)throw Error('Unrecognized Heroes installation.');

if(!updating){
  fs.mkdirSync(dest,{recursive:true});
  try{
    fs.cpSync(from,runtime,{
      recursive:true,
      filter:file=>{
        const relative=path.relative(from,file).replaceAll('\\','/');
        // Exclude bundled apps, including Electron's default app, and
        // installation-specific files if the donor runtime contains any.
        return !fs.lstatSync(file).isSymbolicLink()&&
          !/^resources\/(app|app\.asar(?:\.unpacked)?|default_app\.asar)$/i.test(relative)&&
          !/(^|\/)((?:hero-)?station\.json|hero-receiver\.json|station\.log|school-receiver\.json|ctg-network\.json)$/i.test(relative);
      }
    });
    fs.writeFileSync(marker,markerText);
  }catch(error){
    fs.rmSync(runtime,{recursive:true,force:true});
    throw error;
  }
}
const resources=path.join(runtime,'resources'),app=path.join(resources,'app');
fs.mkdirSync(resources,{recursive:true});
const stage=fs.mkdtempSync(path.join(resources,'heroes-'));
try{
  for(const name of ['main.mjs','host.mjs','package.json','preload.cjs'])fs.copyFileSync(path.join(windows,name),path.join(stage,name));
  fs.copyFileSync(path.join(source,'tools/kiosk-settings.mjs'),path.join(stage,'kiosk-settings.mjs'));
  for(const file of ['gallery/school-link.mjs','room2/transfer.mjs']){
    fs.copyFileSync(path.join(source,file),path.join(stage,path.basename(file)));
  }
  fs.mkdirSync(path.join(stage,'dist'),{recursive:true});
  fs.copyFileSync(path.join(source,'dist/school-design.js'),path.join(stage,'dist/school-design.js'));
  const config=path.join(dest,'kiosk-config.json');
  if(!fs.existsSync(config))fs.copyFileSync(path.join(source,'kiosk-config.json'),config);
  for(const name of assets){
    const target=path.join(stage,name);
    fs.mkdirSync(path.dirname(target),{recursive:true});
    fs.copyFileSync(path.join(source,name),target);
  }
  for(const name of ['Start Heroes.cmd','Preview on one screen.cmd']){
    fs.writeFileSync(path.join(dest,name),fs.readFileSync(path.join(windows,name),'utf8').replace(/\r?\n/g,'\r\n'));
  }
  fs.copyFileSync(path.join(source,'HEROES.md'),path.join(dest,'READ ME.txt'));
  const previous=stage+'-old';
  if(fs.existsSync(app))fs.renameSync(app,previous);
  try{fs.renameSync(stage,app);}
  catch(error){
    if(fs.existsSync(previous))fs.renameSync(previous,app);
    throw error;
  }
  if(fs.existsSync(previous))fs.rmSync(previous,{recursive:true});
}finally{fs.rmSync(stage,{recursive:true,force:true});}
console.log('Pelagia Heroes installed in',dest);
