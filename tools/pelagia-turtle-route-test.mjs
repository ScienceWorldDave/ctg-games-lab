import assert from 'node:assert/strict';
import fs from 'node:fs';
import {parseGallery,rayHit} from '../dist/game.js';
import {circuit,mantaNavigation} from '../dist/pelagia-navigation.js';
import {manta} from '../dist/pelagia-mesh.js';
import {turtlePose} from '../dist/pelagia-turtle-route.js';

const {sin,cos,tan,hypot,min,max,abs}=Math;
const room=parseGallery(fs.readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const [cx,cz]=room.center,eye=1.54,radius=1.1;

// Enclose each manta triangle over all possible wing and tail phases,
// including the tail lift as the animal pitches. Test the whole turtle
// against these volumes so the clocks need not agree on subsequent laps.
const {vertices,indices}=manta(),boxes=[];
for(let i=0;i<indices.length;i+=3){
  let x0=10,x1=-10,y0=10,y1=-10,z0=10,z1=-10;
  for(let j=0;j<3;j++){
    const k=indices[i+j]*10,x=vertices[k],y=vertices[k+1],z=vertices[k+2];
    const wing=(x/2.86)**2,tail=max(0,z-1.2),fold=x*(1-.136*wing);
    const r=.041+.055*tail;
    x0=min(x0,min(x,fold)-.097*tail);x1=max(x1,max(x,fold)+.097*tail);
    y0=min(y0,y-1.28*wing-r);y1=max(y1,y+1.66*wing+r);
    z0=min(z0,z);z1=max(z1,z);
  }
  boxes.push({x0,x1,y0,y1,z0,z1});
}
function clearance(p,ray){
  const {yaw,pitch,bank,size}=ray;
  const [dx,dy,dz]=p.map((v,i)=>(v-ray.p[i])/size);
  if(size*hypot(dx,dy,dz)>6.5)return Infinity;
  const side=dx*cos(yaw)+dz*sin(yaw),back=dz*cos(yaw)-dx*sin(yaw);
  const up=dy*cos(pitch)+back*sin(pitch);
  const x=side*cos(bank)+up*sin(bank),y=up*cos(bank)-side*sin(bank);
  const z=back*cos(pitch)-dy*sin(pitch),tilt=.85*abs(tan(pitch));
  let nearest=Infinity;
  for(const b of boxes){
    const lift=tilt*max(0,b.z1-1.2);
    nearest=min(nearest,max(0,b.x0-x,x-b.x1)**2+
      max(0,b.y0-y-lift,y-lift-b.y1)**2+max(0,b.z0-z,z-b.z1)**2);
  }
  return Math.sqrt(nearest)*size;
}

const tide={},nav=mantaNavigation(room,tide);
const visits=[null,...[[0,0],[-4,-3],[4,-3],[-4,3],[4,3]].map(([x,z])=>nav.invite(1.7,[cx+x,cz+z],1))];
const walls=new Set(),dt=1/30;
let closest=Infinity,near=0,previous=turtlePose(room.center,0);
for(let i=1;i<=circuit/dt;i++){
  const t=i*dt,pose=turtlePose(room.center,t),{p,yaw,pitch,bank}=pose;
  const delta=p.map((v,j)=>v-previous.p[j]),speed=hypot(...delta)/dt;
  const forward=cos(pitch)*(sin(yaw)*delta[0]-cos(yaw)*delta[2])+sin(pitch)*delta[1];
  assert(speed>.35&&speed<1&&forward>.999*speed*dt);
  for(const k of ['yaw','pitch','bank'])assert(abs(pose[k]-previous[k])<.4*dt);
  previous=pose;
  const dx=p[0]-cx,dz=p[2]-cz;
  const {wall,point:[a,b]}=rayHit(room.center,[dx,dz],room);
  const scale=hypot(a-cx,b-cz)/hypot(dx,dz),h=eye+(p[1]-eye)*scale;
  assert(h>2.15&&h<room.height-.7);
  if(wall>=0)walls.add(wall);
  if(t>=25&&t<=40&&wall===0&&scale>.9&&scale<1.1&&bank>.4)near+=dt;
  closest=min(closest,clearance(p,nav.pose(t,1)));
  for(const pass of visits){
    if(pass&&(t<pass.time||t>pass.time+pass.duration))continue;
    tide.pass=pass;
    closest=min(closest,clearance(p,nav.pose(t,0)));
  }
}
assert.equal(walls.size,4);
assert(near>6,'Give the front wall a sustained life-size broadside');
assert(closest>radius+.18,'Leave room for the stroke surge and between-sample travel');
console.log('Sea turtle circuit, close pass and manta clearance',{near,closest});
