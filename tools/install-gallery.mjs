import {createHash} from "node:crypto";
import { constants, lstatSync, readFileSync, renameSync, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('../', import.meta.url));
const requestedPath = process.argv[2] ?? (process.platform === 'win32' ? 'C:\\CTG\\CTG-Local' : '');
if (!requestedPath || process.argv.length > 3) {
  console.error('Usage: node tools/install-gallery.mjs <production folder>');
  process.exit(1);
}
const destination = path.resolve(requestedPath);
const relativePath = path.relative(source, destination);
if (!relativePath || (!relativePath.startsWith('..' + path.sep) && relativePath !== '..' && !path.isAbsolute(relativePath))) {
  throw new Error('Choose a production folder outside the Git checkout.');
}
const marker = path.join(destination, '.ctg-github-install');
if (existsSync(destination) && !existsSync(marker) && readdirSync(destination).length) {
  throw new Error('This folder already contains an installation. Choose an empty folder.');
}

mkdirSync(destination, { recursive: true });
writeFileSync(marker, 'CTG Games Lab installed from a Git checkout\n');
for (const directory of ['dist', 'tools', 'touchdesigner']) {
  mkdirSync(path.join(destination, directory), { recursive: true });
}
// Move only unmodified assets listed in the previous installation catalog.
// Preserve edits, unknown files and all per-room calibration.
const dist = path.join(destination, 'dist');
const catalog = path.join(dist, 'release.json');
if (existsSync(catalog)) {
  const old = JSON.parse(readFileSync(catalog, 'utf8')).files;
  const current = JSON.parse(readFileSync(path.join(source, 'dist', 'release.json'), 'utf8')).files;
  const backup = path.join(destination, 'Game backups', new Date().toISOString().replaceAll(':','-'));
  for (const [name, hash] of Object.entries(old)) {
    if (Object.hasOwn(current, name) || !/^(?:heartwood(?:-[a-z]+)?\.(?:js|css)|maps\/(?:heartwood|hall)\d+\.webp)$/.test(name)) continue;
    const file = path.join(dist, name);
    if (!existsSync(file) || !lstatSync(file).isFile() || lstatSync(path.dirname(file)).isSymbolicLink()) continue;
    const data = name.endsWith('.webp') ? readFileSync(file) : readFileSync(file,'utf8').replaceAll('\r\n','\n');
    if (createHash('sha256').update(data).digest('hex') !== hash) continue;
    const target = path.join(backup, name);
    mkdirSync(path.dirname(target), {recursive:true});
    renameSync(file, target);
  }
}
cpSync(path.join(source, 'dist'), path.join(destination, 'dist'), { recursive: true });

const galleryFiles = {
  'server.mjs': 'server.mjs',
  'school-link.mjs': 'school-link.mjs',
  'school-receiver.mjs': 'school-receiver.mjs',
  'operator-relay.mjs': 'operator-relay.mjs',
  'network.mjs': 'network.mjs',
  'Start.cmd': 'Start.cmd',
  'Stop.cmd': 'Stop.cmd',
  'stop-server.mjs': 'tools/stop-server.mjs',
  'gallery.html': 'dist/gallery.html',
  'gallery.js': 'dist/gallery.js',
  'live.css': 'dist/live.css',
  'live.js': 'dist/live.js',
  'projection-link.js': 'dist/projection-link.js',
  'tracking.js': 'dist/tracking.js',
  'build_outputs.py': 'touchdesigner/build_outputs.py',
  'send_tracking.py': 'touchdesigner/send_tracking.py'
};
for (const [name, target] of Object.entries(galleryFiles)) {
  copyFileSync(path.join(source, 'gallery', name), path.join(destination, target));
}

const installationFiles = {
  'layout.json': 'dist/layout.json',
  'WebGL Games.toe': 'touchdesigner/WebGL Games.toe',
  'ScienceWorld_CTG_Walls.tox': 'touchdesigner/ScienceWorld_CTG_Walls.tox'
};
for (const [name, target] of Object.entries(installationFiles)) {
  try {
    copyFileSync(path.join(source, 'touchdesigner', name), path.join(destination, target), constants.COPYFILE_EXCL);
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
}
// Local control never enters dist/ or the static preview.
const control=path.join(destination,'gallery-control');
mkdirSync(control,{recursive:true});
for(const name of ['panel.cjs','manager.cjs','link.cjs','update.cjs','delta.cjs','index.html','panel.js','panel.css','README.md']){
  copyFileSync(path.join(source,'gallery-control',name),path.join(control,name));
}
writeFileSync(path.join(control,'checkout.json'),JSON.stringify({checkout:source}));
console.log('Gallery files installed in ' + destination);
for (const name of ['Pair Room 2.cmd','Allow Room 2.cmd','Pair Heroes.cmd','Allow Heroes.cmd','pair-room2.mjs']) {
  const target=path.join(destination,name.endsWith('.cmd')?'.':'tools',name);
  const code=readFileSync(path.join(source,'tools',name),'utf8');
  writeFileSync(target,name.endsWith('.cmd')?code.replace(/\r?\n/g,'\r\n'):code);
}
copyFileSync(path.join(source,'ROOM2.md'),path.join(destination,'READ ME.txt'));
