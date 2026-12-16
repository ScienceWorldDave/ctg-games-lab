import {identity,transform,multiply,point} from './models.js';
import {project} from './spatial.js';
import {clamp} from './game.js';

const colors=['#ff897b','#bff28b','#82c6ff','#fff1ca'];
const angles=[Math.PI/6,-Math.PI/2,5*Math.PI/6];
const polar=(a,r)=>[Math.cos(a)*r,Math.sin(a)*r];
const wrap=a=>Math.atan2(Math.sin(a),Math.cos(a));

export function pivot(o,items,cam,w,h){
  if(!o||o.hidden)return;
  let m=identity;
  for(let p=o.parent;p!=null;){
    const parent=items.find(k=>k.id===p);
    if(!parent||parent.hidden)return;
    m=multiply(transform(parent),m);p=parent.parent;
  }
  const world=point(m,o.pos),[x,y,z]=project(cam.vp,world);
  if(z>0)return {x:(x+1)*w/2,y:(1-y)*h/2,m,world};
}
export function paintGizmo(g,p){
  if(!p)return;
  g.save();g.translate(p.x,p.y);g.lineCap='round';g.textAlign='center';g.textBaseline='middle';g.font='bold 12px system-ui';
  function knob(i,a,r,label){
    const [x,y]=polar(a,r);
    g.beginPath();g.roundRect(x-10,y-10,20,20,4);
    g.fillStyle='#102028';g.fill();g.strokeStyle=colors[i];g.lineWidth=2;g.stroke();
    g.fillStyle=colors[i];g.fillText(label,x,y);
  }
  angles.forEach((a,i)=>{
    for(const [width,color] of [[10,'#0a131ddd'],[5,colors[i]]]){
      g.beginPath();g.arc(0,0,42,a-.9,a+.9);g.lineWidth=width;g.strokeStyle=color;g.stroke();
    }
    knob(i,a,70,'XYZ'[i]);
  });
  knob(3,Math.PI/2,70,'All');
  g.beginPath();g.arc(0,0,9,0,2*Math.PI);g.fillStyle='#ff963d';g.fill();g.strokeStyle='#16202b';g.lineWidth=2;g.stroke();
  g.restore();
}
export function pick(p,x,y){
  if(!p)return;
  const dx=x-p.x,dy=y-p.y,r=Math.hypot(dx,dy),a=Math.atan2(dy,dx);
  if(r<18)return {kind:'pos'};
  if(Math.abs(r-42)<12){
    const axis=angles.findIndex(b=>Math.abs(wrap(a-b))<1.01);
    if(axis>=0)return {kind:'rot',axis,last:a,total:0};
  }
  const axis=[...angles,Math.PI/2].findIndex(b=>{const [u,v]=polar(b,70);return Math.hypot(dx-u,dy-v)<16;});
  if(axis>=0)return {kind:'size',axis,r};
}
export function applyDrag(d,x,y,cam,w,h,quant){
  const {p,o,axis,start}=d,dx=x-p.x,dy=y-p.y;
  if(d.kind==='rot'){
    const a=Math.atan2(dy,dx);
    d.total+=wrap(a-d.last);d.last=a;
    o.rot[axis]=clamp(quant(start[axis]+d.total*180/Math.PI,1),-10000,10000);
  }else if(d.kind==='size'){
    const factor=Math.max(.001,Math.hypot(dx,dy)/d.r);
    for(let i=0;i<3;i++)if(axis===3||i===axis)o.size[i]=clamp(start[i]*factor,.001,10000);
  }else{
    const u=(x-d.grabX)/w-.5,v=.5-(y-d.grabY)/h;
    const dir=cam.normal.map((k,i)=>-k+u*cam.w*cam.right[i]+v*cam.h*cam.up[i]);
    const t=(p.world[1]-cam.eye[1])/dir[1];
    if(t>0&&t<120){
      const pos=cam.eye.map((k,i)=>quant(k+dir[i]*t,0));pos[1]=p.world[1];
      const local=point(new DOMMatrix(p.m).inverse().toFloat64Array(),pos);
      if(local.every(Number.isFinite))o.pos=local.map(n=>clamp(n,-10000,10000));
    }
  }
}
