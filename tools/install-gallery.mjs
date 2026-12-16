import { constants, copyFileSync, cpSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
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
cpSync(path.join(source, 'dist'), path.join(destination, 'dist'), { recursive: true });

const galleryFiles = {
  'server.mjs': 'server.mjs',
  'operator-relay.mjs': 'operator-relay.mjs',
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
console.log('Gallery files installed in ' + destination);
