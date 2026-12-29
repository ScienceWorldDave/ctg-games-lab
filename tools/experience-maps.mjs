// Offline, dependency-free SVG export. Run node tools/experience-maps.mjs <folder>.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parseGallery,createGame} from '../dist/game.js';
import {anchors,creek,bank} from '../dist/forest-habitat.js';
import {animalsAt,mothFlight,buckPeriod} from '../dist/forest-routes.js';
import {pelagiaMapData} from './pelagia-map-data.mjs';

const room=parseGallery(readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const forest=createGame(room,{},'forest').forest,cedars=anchors(forest.trees);

const paper='#faf9f1',ink='#112e33',muted='#435e60',grid='#b5c9c3',white='#ffffff';
const fern='#28744e',root='#a24c24',water='#088997',owl='#5737a2',buck='#c14425',moth='#b52f71';
const crab='#ad4131',sand='#995411',turtle='#117042',ray='#03558b',shark='#813878',shoal='#00878d';
const tau=2*Math.PI;
let svg='',sea,accent;
const emit=s=>{svg+=s+'\n';},fmt=x=>+x.toFixed(2);
const escape=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;');
const start=(id,attrs='')=>emit('<g '+(id?'id="'+id+'" ':'')+attrs+'>'),end=()=>emit('</g>');
const xy=(x,y)=>fmt(x)+','+fmt(y);
function rect(x,y,w,h,color,extra=''){emit(`<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${color}" ${extra}/>`);}
function label(x,y,value,size=20,color=ink,weight=400,anchor='start',extra=''){
  emit('<text x="'+fmt(x)+'" y="'+fmt(y)+'" fill="'+color+'" font-size="'+size+'" font-weight="'+weight+'" text-anchor="'+anchor+'" '+extra+'>'+escape(value)+'</text>');
}
function cap(x,y,t,color=muted,anchor='start',size=17){
  label(x,y,t,size,color,700,anchor,'letter-spacing="2"');
}
function title(t){emit('<title>'+escape(t)+'</title>');}
function circle([x,y],r,fill,stroke='none',width=1,ex=''){
  emit('<circle cx="'+fmt(x)+'" cy="'+fmt(y)+'" r="'+fmt(r)+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+fmt(width)+'" '+ex+'/>');
}
function path(points,stroke,width=1,fill='none',ex=''){
  if(!points.length)return;
  const d=typeof points==='string'?points:'M'+points.map(p=>xy(...p)).join(' ');
  emit('<path d="'+d+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+fmt(width)+'" '+ex+'/>');
}
const poly=(p,c,edge='none',w=1,ex='')=>path('M'+p.map(q=>xy(...q)).join(' ')+'Z',edge,w,c,ex);
const line=(a,b,c,w=1,ex='')=>path([a,b],c,w,'none',ex);
const sample=(n,fn)=>Array.from({length:n+1},(_,i)=>fn(i/n));
const xz=([x,,z])=>[x,z];
function plan(x,y,k){
  const p=([a,b])=>[x+a*k,y+b*k];p.k=k;return p;
}
const floor=plan(196,307,71),floorOutline=room.floor.map(floor);
function badge(pos,t,c,r=16){
  circle(pos,r,c,paper,2);
  label(pos[0],pos[1]+5.8,t,t.length>1?15:17,white,700,'middle');
}
function pin(p,t,c,dx,dy){
  const x=p[0]+dx,y=p[1]+dy;
  line(p,[x,y],c,1.7);
  circle(p,4,c,paper,1.3);
  label(x+(dx<0?-5:5),y+6,t,17,c,700,dx<0?'end':'start','stroke="'+paper+'" stroke-width="5" paint-order="stroke"');
}
function arrow(a,b,c,k=1){
  const d=Math.atan2(b[1]-a[1],b[0]-a[0]);
  const p=(x,y)=>[b[0]+k*(Math.cos(d)*x-Math.sin(d)*y),b[1]+k*(Math.sin(d)*x+Math.cos(d)*y)];
  poly([p(5,0),p(-10,6),p(-7,0),p(-10,-6)],c,paper,1);
}
function route(id,name,pts,color,w=4,arrows=[.35,.8],dash='',halo=true){
  start(id);title(name);
  if(halo)path(pts,paper,w+3);
  path(pts,color,w,'none',dash?'stroke-dasharray="'+dash+'"':'');
  for(const f of arrows){
    const i=Math.max(1,Math.round((pts.length-1)*f));
    arrow(pts[i-1],pts[i],color,Math.max(1,w/3));
  }
  end();
}
function bar(x,y,n,k,step=1){
  label(x,y-12,'0',16,ink,600,'middle');
  for(let i=0;i<n;i++){
    rect(x+i*k*step,y,k*step,8,i%2?paper:ink,'stroke="'+ink+'"');
    label(x+(i+1)*k*step,y-12,(i+1)*step+(i===n-1?' m':''),16,ink,600,'middle');
  }
}
function shell(p,w){
  for(const [a,b] of room.walls)line(p(a),p(b),ink,w);
  line(p(room.door0),p(room.floor[3]),muted,w*.56,'stroke-dasharray="9 8"');
}
function header(name){
  const id=sea?'02':'01';
  svg='<?xml version="1.0" encoding="UTF-8"?>\n<svg xmlns="http://www.w3.org/2000/svg" width="2160" height="1528" viewBox="0 0 2160 1528" font-family="Arial, Liberation Sans, sans-serif" stroke-linejoin="round" stroke-linecap="round" role="img" aria-labelledby="name description">\n';
  emit('<title id="name">'+name+' | Floor triggers and animal paths</title>');
  emit('<desc id="description">Metric gallery plan with wall 2 at top and exit at lower left. '+(sea?'Scallop, flounder, crabs, reefs, schools and animal routes.':'Eight cedar root systems, twelve fern patches, creek, deer, owls and moths.')+' The second plan shows the wider 3D world from above. Directions follow time.</desc>');
  emit('<defs><clipPath id="floor-mask"><path d="M'+floorOutline.map(p=>xy(...p)).join(' ')+'Z"/></clipPath><clipPath id="world-window"><rect x="1104" y="241" width="992" height="802"/></clipPath></defs>');
  rect(0,0,2160,1528,paper);
  start('sheet');
  rect(64,46,43,10,accent);cap(124,57,'CTG  /  GAMES LAB     +     INTERACTION MAPS',accent);
  label(61,138,name,67,ink,700,'start','font-family="Georgia, Liberation Serif, serif"');
  label(1250,88,'Gallery coordinates',25,ink,700);
  label(1250,124,'Metres from the wall 1 and 2 junction',22,muted);
  path([[1765,119],[1765,68],[1817,68]],accent,3);arrow([1765,74],[1765,119],accent);arrow([1774,68],[1817,68],accent);
  label(1827,75,'+X',19,accent,700);label(1782,124,'+Z',19,accent,700);
  line([1910,52],[1910,138],grid,2);cap(2096,62,'SHEET',muted,'end');label(2096,132,id+' / 02',45,ink,700,'end');
  line([64,169],[2096,169],ink,2);
  for(const [x,t,s] of [[64,'A   /   Floor triggers','1 m grid'],[1104,'B   /   Animal routes',sea?'5 m grid':'2 m grid']]){
    label(x,217,t,31,ink,700);label(x+992,217,s,20,muted,600,'end');
    rect(x,241,992,802,sea?'#ebf3f3':'#eff3e9','stroke="'+grid+'"');
  }
  end();
}
function floorPlan(){
  start('gallery-plan');
  poly(floorOutline,sea?'#daebee':'#e0ecdb');
  for(let i=0;i<=10;i++){
    const [x,y]=floor([i,i]);
    line([x,294],[x,922],grid,1,'stroke-dasharray="3 6"');
    label(x,280,i,17,muted,500,'middle');
    if(i<=8){
      line([176,y],[929,y],grid,1,'stroke-dasharray="3 6"');
      label(156,y+6,i,17,muted,500,'end');
    }
  }
  cap(964,281,'+X',accent);cap(156,923,'+Z',accent,'end');
  start('floor-interactions','clip-path="url(#floor-mask)"');
  if(sea)reefFloor();else cedarFloor();
  end();
  start('projection-walls');shell(floor,6);
  for(const [p,t,a] of [[[5.47,0],'WALL  2',0],[[9.65,2.17],'WALL  3',86],[[6.75,6.87],'WALL  4',-8.8],[[.342,5.15],'WALL  1',-93.8]]){
    const [x,y]=floor(p);start('', 'transform="translate('+xy(x,y)+') rotate('+a+')"');
    rect(-51,-13,102,26,ink);cap(0,5,t,paper,'middle',14);end();
  }
  end();
  if(!sea)forestKeys();else reefKeys();
  cap(332,913,'EXIT',muted,'middle',16);
  path([[332,933],[332,949],[302,979]],muted,2);arrow([332,949],[302,979],muted);
  bar(713,998,3,floor.k);
  end();
}
function waterCourse(p,lo,hi){
  const edge=(side,scale)=>sample(260,t=>{
    const z=lo+t*(hi-lo),x=creek(z);
    return p([x-side*scale*bank(x,z),z]);
  });
  for(const [k,c] of [[1.14,'#a9cfbe'],[1,'#91d5d6'],[.78,'#bce5df']])
    poly(edge(1,k).concat(edge(-1,k).reverse()),c);
  for(const side of [-1,1])path(edge(side,1),water,1.7);
  path(edge(1,.16),water,1.4,'none','stroke-dasharray="6 10"');
}
function cedarFloor(){
  waterCourse(floor,-1,10);
  // A stem's radius varies with longitudinal distance at the test point.
  // Build its envelope from segment strips and endpoint discs, evaluating
  // that linear radius at each offset, as in ecosystem.touch().
  for(const [i,t] of forest.trees.entries()){
    start('root-zone-'+(i+1),'fill-opacity="1" opacity=".43"');title('Cedar '+(i+1)+' • 4.5 s charge');
    const dot=v=>v[0]*t.axis[0]+v[1]*t.axis[1],k=.09/t.length;
    const offset=(q,n)=>{
      const r=(.31-k*dot([q[0]-t.base[0],q[1]-t.base[1]]))/(1+k*dot(n));
      return floor([q[0]+n[0]*r,q[1]+n[1]*r]);
    };
    const stem=t.paths[0];
    for(const [j,b] of stem.entries()){
      poly(sample(22,f=>offset(b,[Math.sin(f*tau),Math.cos(f*tau)])),root);
      if(!j)continue;
      const a=stem[j-1],x=a[1]-b[1],z=b[0]-a[0],r=Math.hypot(x,z),n=[x/r,z/r],m=[-x/r,-z/r];
      poly([offset(a,n),offset(b,n),offset(b,m),offset(a,m)],root);
    }
    for(const branch of t.paths.slice(1))path(branch.map(floor),root,.34*floor.k);
    end();
  }
  for(const t of forest.trees)for(const [j,points] of t.paths.entries())path(points.map(floor),root,j?1.6:3);
  forest.ferns.forEach(({p,r},i)=>{
    const [x,y]=floor(p);
    start('fern-'+(i+1));title('Fern '+(i+1)+' • '+(r+.14).toFixed(3)+' m contact radius');
    circle([x,y],(r+.14)*floor.k,'#9bc592',fern,2,'fill-opacity=".62"');
    start('','transform="translate('+xy(x,y)+') rotate('+(i%2?24:-25)+')"');
    path([[0,19],[0,-18]],fern,2.3);
    for(let j=0;j<6;j++)for(const side of [1,-1]){
      const y=12-j*5,r=side*(11-j*.92);
      path('M0 '+y+'q'+r+' 0 '+r+' -8Q0 '+(y-5)+' 0 '+y,fern,.8,fern);
    }
    end();end();
  });
}
function forestKeys(){
  for(const [j,t] of forest.trees.entries()){
    const a=floor(t.base),b=floor(t.paths[0][4]);line(a,b,root,3);badge(b,''+(j+1),root,15);
  }
  pin(floor([creek(6.62)+.41,6.62]),'Creek',water,22,114);
}

function reefFloor(){
  for(const h of sea.hotspots.slice(2)){
    const [a,b]=h.points.map(floor);
    start('zone-'+h.id);title(h.name+' • '+h.action+' '+h.outerAction);
    for(const r of [h.outerRadius,h.radius]){
      const wide=r===h.outerRadius;
      line(a,b,crab,r*floor.k*2,'stroke-opacity="'+(wide?.085:.19)+'"');
      const angle=Math.atan2(b[1]-a[1],b[0]-a[0]);
      const arc=(q,k)=>sample(48,t=>[q[0]+r*floor.k*Math.sin(angle+Math.PI*(t+k)),q[1]-r*floor.k*Math.cos(angle+Math.PI*(t+k))]);
      poly(arc(b,0).concat(arc(a,1)),'none',crab,wide?1.7:2.6,wide?'stroke-dasharray="8 7"':'');
    }
    line(a,b,crab,8);end();
  }
  const [pearl,fish]=sea.hotspots,[a]=pearl.points.map(floor),[b]=fish.points.map(floor);
  start('zone-pearl');title(pearl.action);
  circle(a,pearl.radius*floor.k,'#abdbd7',water,3);
  circle(a,pearl.innerRadius*floor.k,white,water,2);
  end();start('zone-flounder');title(fish.action+' '+fish.outerAction);
  circle(b,fish.outerRadius*floor.k,'none',sand,2,'stroke-dasharray="6 6"');
  circle(b,fish.radius*floor.k,'#fce3a6',sand,3);
  end();
  for(const r of sea.routes){
    const manta=r.id.startsWith('manta');
    if(!manta&&!r.id.startsWith('flounder'))continue;
    for(const [j,pts] of r.floorSegments.entries())
      route('projection-'+r.id+'-'+j,r.name+' • visible on floor',pts.map(floor),manta?ray:sand,manta?3.2:4,[.62],r.kind==='fixed'?'':'8 7');
  }
  badge(a,'P',water);badge(b,'F',sand);
}
function reefKeys(){
  for(const [i,h] of sea.hotspots.slice(2).entries()){
    const [a,b]=h.points.map(floor),[x,z]=[[0,34],[-35,0],[0,-34],[35,0]][i];
    badge([(a[0]+b[0])/2+x,(a[1]+b[1])/2+z],'C'+(i+1),crab,18);
  }
  pin(floor([2.55,2.38]).map((v,j)=>v+(j?-19:23)),'Flounder',sand,80,-5);
  pin(floor([5.26,3.29]),'Pearl',water,48,-50);
  const track=sea.routes.find(r=>r.id==='manta-dive').floorSegments[0];
  if(track)pin(floor(track[Math.floor(track.length*.7)]),'Invited manta',ray,26,68);
  cap(550,894,'FLOOR PROJECTION',muted,'start',15);
  label(550,924,'Paths stop at the wall seams.',20,muted);
}

function world(){
  const k=sea?21.2:41.5,p=plan(1600-room.center[0]*k,642-(sea?3.65:3.94)*k,k);
  start('world-plan','clip-path="url(#world-window)"');
  const gap=sea?5:2;
  for(let n=-35;n<=35;n++)for(const vertical of [false,true]){
    const [x,y]=p([gap*n,gap*n]);
    if(vertical&&x>1104&&x<2096)line([x,241],[x,1043],grid,1,'stroke-dasharray="3 6"');
    if(!vertical&&y>241&&y<1043)line([1104,y],[2096,y],grid,1,'stroke-dasharray="3 6"');
  }
  if(sea)reefWorld(p);else cedarWorld(p);
  start('world-distance');
  rect(1858,966,224,63,paper,'fill-opacity=".95"');
  bar(1893,1009,sea?2:3,p.k,sea?3:1);end();end();
}
function cedarWorld(p){
  waterCourse(p,-8,18);
  // Outer bands trace the two banks. Floor and world use the same creek.
  for(const tree of cedars){
    const {x,z,radius,index:i}=tree,q=p([x,z]);
    start('trunk-'+(i+1));title('Cedar '+(i+1));
    for(const r of [1.45,1.22,1,.74]){
      const colour=r>1?'#a1c1a6':fern;
      poly(sample(82,t=>{
        const a=t*tau,l=radius*r*(1+.045*Math.cos(11*a)+.07*Math.sin(6*a+i));
        return p([x+l*Math.cos(a),z+l*Math.sin(a)]);
      }),r>1?'#d1e2c7':'#a6c8aa',colour,1.2);
    }
    badge(q,String(i+1),fern);end();
  }
  poly(room.floor.map(p),white,'none',1,'fill-opacity=".64"');
  for(const [i,tree] of cedars.entries()){
    const points=sample(36,t=>p(tree.trail(t*tree.climb)));
    route('signal-'+(i+1),'Root pulse to cedar '+(i+1),points,root,2.5,[.25],'3 5',false);
    path(forest.trees[i].paths[0].map(p),root,1.4,'none','opacity=".67"');
  }
  shell(p,4.5);
  cap(...p([4.9,3.88]),'GALLERY',ink,'middle',15);
  for(const [i,tree] of cedars.entries()){
    const pts=sample(92,t=>p(xz(mothFlight(i,5.92*t,1.27+i*1.05,tree))));
    route('moth-'+(i+1),'Example moth ascent '+(i+1),pts,moth,2.7,[.47],'6 3',false);
  }
  const flight=sample(340,t=>p(xz(animalsAt(t*13.6)[1].p)));
  const deer=sample(420,t=>p(xz(animalsAt(t*buckPeriod)[0].p)));
  route('owl','Owl circuit',flight,owl,4.2,[.15,.38,.6,.86]);
  route('blacktail','Black-tailed deer',deer,buck,5,[.44,.94]);
  for(const t of [8,26])circle(p(xz(animalsAt(t)[0].p)),6.5,buck,paper,2);
  pin(p(xz(animalsAt(26)[0].p)),'Deer',buck,-40,-26);
  pin(p(xz(animalsAt(6.6)[1].p)),'Owl',owl,54,28);
  pin(p(xz(mothFlight(5,2.6,6.52,cedars[5]))),'Moth',moth,50,-82);
  pin(p([creek(11.45),11.45]),'Creek',water,58,.1);
}
function reefWorld(p){
  for(const m of sea.features){
    if(m.points.length===1)continue;
    const [fill,edge]=({
      distant:['#dae9e9','#bcd3d4'],shelf:['#b1d1ce','#72aba9'],reef:['#c6dddd','#82b9b9'],
      ledge:['#efc4b2',crab],arch:['#68a9a9','#166b70'],coffer:['#eecc79',sand],shell:['#81ded6',water]
    })[m.kind];
    start('feature-'+m.id);title(m.name);poly(m.points.map(p),fill,edge,m.kind==='coffer'?2.3:1.4);end();
  }
  poly(room.floor.map(p),white,'none',1,'fill-opacity=".61"');shell(p,4);
  for(const family of ['whale','manta','turtle','flounder','crab']){
    for(const r of sea.routes.filter(r=>r.id.startsWith(family))){
      const c=({whale:shark,crab,flounder:sand,turtle,manta:ray})[family];
      const pts=r.points.map(p);
      const arrows=family==='whale'?[.37,.62]:family==='crab'?[1]:family==='flounder'?[.45]:r.id==='manta-dive'?[.3,.74]:[.12,.38,.65,.9];
      route(r.id,r.name,pts,c,family==='whale'?3.6:family==='flounder'?3.2:4,arrows,r.kind==='sample'?'9 7':'');
      if(family==='crab'){
        const a=pts[0],i=Number(r.id.at(-1))-1;
        const [x,y]=[[-12,-21],[24,4],[23,13],[-22,-14]][i];
        badge([a[0]+x,a[1]+y],'C'+(i+1),crab);
      }
    }
  }
  const site=id=>p(sea.features.find(m=>m.id===id).center);
  pin(site('coffer'),'Coffer',sand,51,-47);
  pin(p([sea.features.find(m=>m.id==='arch').center[0]-1.42,room.center[1]+1.93]),'Reef arch',ink,-26,37);
  pin(site('burrow'),'Sand',sand,-21,-42);
  pin(site('shell'),'Scallop',water,39,49);
  pin(site('shelf-2'),'Coral shelf',ink,44,-46);
  const at=(id,f)=>{
    const pts=sea.routes.find(r=>r.id===id).points;
    return p(pts[Math.floor(pts.length*f)]);
  };
  pin(at('turtle',.1),'Turtle',turtle,48,33);
  pin(at('whale-1',.37),'Whale shark',shark,45,-38);
  pin(at('manta-1',.54),'Large manta',ray,47,18);
  pin(at('manta-2',.76),'Small manta',ray,-26,30);
}
function entry(x,y,c,t,lines,mark){
  if(mark==='route'||mark==='sample'){
    line([x+1,y-8],[x+39,y-8],c,4,mark==='sample'?'stroke-dasharray="5 5"':'');
    arrow([x+4,y-8],[x+33,y-8],c,1.2);
  }else if(mark)badge([x+17,y-8],mark,c,15);
  else circle([x+17,y-8],11,c,ink,1,'fill-opacity=".58"');
  label(x+54,y,t,23,ink,700);
  lines.forEach((s,i)=>label(x+1,y+33+i*27,s,20,muted));
}
function forestNotes(){
  entry(64,1109,root,'Cedar roots',['Stand on a shaded strand for 4.5 s. The','closest root takes the charge. Each number','links a root to its tree beyond the wall.'],'1');
  entry(64,1290,fern,'Fern patches',['Each of the twelve circles marks the full','reach of a fern. Step inside to light the','fronds and release spores.']);
  entry(585,1109,water,'Creek and clearing',['Steps leave light across the entire floor,','including the water. Between roots, sparks','travel to a nearby tree.']);
  entry(585,1290,root,'Shared bloom',['Wake two cedars at once to light the grove.','The bloom can repeat after 18 s. Stay still','anywhere to invite a second owl.']);
  entry(1104,1109,buck,'Black-tailed deer',['A 38 s walk around the ford beyond wall 2.','Dots mark the two pauses. The deer grazes','or raises its head to watch visitors.'],'route');
  entry(1104,1290,owl,'Owl flight',['A 13.6 s circuit outside the gallery. The','invited owl descends, follows the same','route and climbs away.'],'route');
  entry(1625,1109,moth,'Moth ascents',['Pink lines show example flights. Moths','emerge beyond the projection boundary','and spiral upward along the bark.'],'sample');
  entry(1625,1290,fern,'Cedar trunks',['Green rings mark the trunks. Short brown','dashes follow the light as it moves from','the floor onto each cedar.'],'1');
}
function reefNotes(){
  entry(64,1109,water,'Pearl',['The pearl brightens within 0.62 m of centre.','Stand within 0.26 m for full brightness.','Centre at X 4.98 m, Z 3.56 m.'],'P');
  entry(64,1290,sand,'Flounder',['Step within 0.85 m of X 2.55 m, Z 2.38 m.','The fish darts to the octopus coffer. After','17.3 s, clear the 1.28 m ring to reset.'],'F');
  entry(585,1109,crab,'Crab encounters',['Approach within 1.65 m at up to 1.05 m/s.','Pause for 2 s to get a wave. Jump or duck','within 2.5 m to send the crab into hiding.'],'C1');
  entry(585,1290,ray,'Manta invitation',['Rest anywhere below 0.42 m/s for 3 s.','Two resting visitors within 2.35 m can','link after 0.8 s. Dashes show a sample dive.'],'route');
  entry(1104,1109,turtle,'Turtle and mantas',['Green tracks the turtle. Blue tracks two','mantas. Each circuit lasts 63 s. Red arrows','show crabs emerging from the ledges.'],'route');
  entry(1104,1290,shark,'Whale shark',['Four sample passes, spaced 158 s apart.','The tracks continue beyond the map.','Reef shapes outline the underwater terrain.'],'sample');
  entry(1625,1109,shoal,'Schools of fish',['Slow steps attract fish across the floor.','Running above 1.65 m/s scatters them.'],'sample');
  const p=plan(1710,1306,8.7);
  start('fish-inset');title(sea.rules.join(' '));
  rect(1626,1196,262,231,'#e3efef','stroke="'+grid+'"');
  poly(room.floor.map(p),white);shell(p,2);
  for(const r of sea.routes.filter(r=>/^(shoal|deep)/.test(r.id)))route(r.id,r.name,r.points.map(p),r.id.startsWith('deep')?owl:shoal,1.55,[],r.id.startsWith('deep')?'5 3':'',false);
  label(1910,1236,'Sample paths',19,ink,700);
  label(1910,1270,'Shallow shoals',19,shoal,700);
  label(1910,1300,'Deep lanes',19,owl,700);
  bar(1913,1396,2,p.k,5);end();
}
function render(data,dir){
  sea=data;accent=sea?ray:fern;
  header(sea?'Pelagia':'Bioluminescent Forest');
  floorPlan();world();
  start('key');if(sea)reefNotes();else forestNotes();end();
  line([64,1451],[2096,1451],ink,1.6);
  label(64,1494,'CTG    /    '+(sea?'PELAGIA':'BIOLUMINESCENT FOREST'),17,accent,700,'start','letter-spacing="1.6"');
  label(2096,1494,sea?'A shows floor projections from a 1.54 m eye height. B shows world positions from above.':'Arrows show direction of travel. The dashed line at the exit marks the tracking limit.',20,muted,400,'end');
  emit('</svg>');
  if(/NaN|Infinity|undefined/.test(svg))throw Error('Invalid diagram data');
  writeFileSync(join(dir,sea?'Pelagia-Map.svg':'Bioluminescent-Forest-Map.svg'),svg);
}
export function writeMaps(dir){
  mkdirSync(dir,{recursive:true});
  render(null,dir);
  render(pelagiaMapData(room),dir);
}
if(process.argv[1]&&fileURLToPath(import.meta.url)===resolve(process.argv[1]))writeMaps(process.argv[2]||'experience-maps');
