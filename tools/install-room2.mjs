// Supply an extracted official Electron Windows x64 runtime in <destination>/Runtime.
import {copyFileSync,mkdirSync,existsSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const src=fileURLToPath(new URL('../',import.meta.url));
if(!process.argv[2])throw Error('Pass the Room 2 installation directory.');
const root=path.resolve(process.argv[2]);
const runtime=path.join(root,'Runtime'),app=path.join(runtime,'resources/app');
if(!existsSync(path.join(runtime,'electron.exe')))throw Error('Extract the Electron x64 runtime into Runtime first.');
if(existsSync(app)&&!existsSync(path.join(root,'.pelagia-room2')))throw Error('Choose an empty runtime.');
const copy=(from,to)=>{
 const source=path.join(src,from);
 if(from.endsWith('.cmd'))writeFileSync(to,readFileSync(source,'utf8').replace(/\r?\n/g,'\r\n'));
 else copyFileSync(source,to);
};
mkdirSync(path.join(app,'dist'),{recursive:true});
writeFileSync(path.join(root,'.pelagia-room2'),'Pelagia Room 2\n');
rmSync(path.join(runtime,'resources/default_app.asar'),{force:true});
for(const name of ['index.html','style.css','app.js','tank.js','preload.cjs','main.mjs','transfer.mjs','package.json'])
 copy('room2/'+name,path.join(app,name));
for(const name of ['Start Room 2.cmd','Preview on one screen.cmd','Enable startup.cmd','Disable startup.cmd'])
 copy('room2/'+name,path.join(root,name));
for(const name of ['kiosk-brush','school-design','pelagia-mesh','spatial','game','forest','pads'])
 copy('dist/'+name+'.js',path.join(app,'dist',name+'.js'));
copy('gallery/school-link.mjs',path.join(app,'school-link.mjs'));
copy('tools/kiosk-settings.mjs',path.join(app,'kiosk-settings.mjs'));
if(!existsSync(path.join(root,'kiosk-config.json')))copy('kiosk-config.json',path.join(root,'kiosk-config.json'));
// Point operators at their own saved setting rather than a fixed percentage.
const guide=readFileSync(path.join(src,'ROOM2.md'),'utf8')
 .replace(/As in Hero Studio, the brush spans [^.]+\./,
  'Set brushSizePercent in kiosk-config.json beside Start Room 2.cmd, then restart. The value is a percentage of the longest dimension (1 to 100).');
writeFileSync(path.join(root,'READ ME.txt'),guide);
console.log('Room 2 installed in',root);
