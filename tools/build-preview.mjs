import {readdirSync,cpSync,readFileSync,writeFileSync,mkdirSync,rmSync} from 'node:fs';
import {writeMaps} from './experience-maps.mjs';
import {readBrushSize} from './kiosk-settings.mjs';
import {fileURLToPath} from 'node:url';
process.chdir(fileURLToPath(new URL('../',import.meta.url)));
rmSync('_site',{recursive:true,force:true});
mkdirSync('_site/room2',{recursive:true});
for(const name of ['index.html','app.js','tank.js','style.css'])cpSync('room2/'+name,'_site/room2/'+name);
cpSync('heroes','_site/heroes',{recursive:true,filter:p=>!p.endsWith('windows')});
for(const name of ['model.js','app.js','scene.js']){
 const path='_site/heroes/'+name;
 writeFileSync(path,readFileSync(path,'utf8').replaceAll("'../dist/","'../"));
}
cpSync('preview','_site/room2',{recursive:true});
cpSync('dist','_site',{recursive:true,filter:p=>!/(release|layout)\.json$/.test(p)});
function inject(file,marker,replacement){
 const html=readFileSync(file,'utf8');
 if(!html.includes(marker))throw Error('Missing preview hook '+marker);
 writeFileSync(file,html.replace(marker,replacement));
}
// Maps are generated from the same revision as the simulator. Keep them
// outside the calibrated projector package and the machine settings.
writeMaps('_site/maps');
inject('_site/index.html','</body>',`
<template id="map-links"><nav aria-label="SVG floor maps" class="map-links">
  <a href="./maps/Bioluminescent-Forest-Map.svg" target="_blank" rel="noopener">Forest map · SVG</a>
  <a href="./maps/Pelagia-Map.svg" target="_blank" rel="noopener">Pelagia map · SVG</a>
</nav></template></body>`);
const brushSize=readBrushSize(process.cwd());
for(const station of ['heroes','room2'])
 inject('_site/'+station+'/index.html','<head>','<head>\n<meta name="brush-size-percent" content="'+brushSize+'">');
inject('_site/index.html','</header>','<a class="open-editor" href="./room2/">Room 2 kiosk</a><a class="open-editor" href="./heroes/">Hero kiosk</a></header>');
inject('_site/index.html','</head>','<style>.masthead{flex-wrap:wrap}</style></head>');
inject('_site/room2/index.html','<script type="module" src="./app.js"></script>',`
<link rel="stylesheet" href="./preview.css">
<script type="module" src="./preview.js"></script>`);
inject('_site/room2/index.html','<body>',`<body><nav><a href="../">← Games Lab</a><strong>Room 2 · Simulation</strong><button id="view">Touchscreen only</button></nav>`);
inject('_site/room2/index.html','Checking Room 3','Starting preview');
inject('_site/room2/app.js',"new URLSearchParams(location.search).get('role')||'editor'","'preview'");
const app='_site/room2/app.js';
writeFileSync(app,readFileSync(app,'utf8').replaceAll("'./dist/","'../"));

// Keep returning visitors on one revision across HTML, styles and module imports.
const revision=process.env.GITHUB_SHA||'local';
for(const file of readdirSync('_site',{recursive:true})){
 if(!/\.(html|js)$/.test(file))continue;
 const path='_site/'+file;
 const code=readFileSync(path,'utf8');
 writeFileSync(path,code.replace(/(["'])(\.{1,2}\/[^"'\s?]+\.(?:css|js))\1/g,
  (_,quote,url)=>quote+url+'?v='+revision+quote));
}
