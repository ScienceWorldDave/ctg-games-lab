import {frames,project} from './spatial.js';

// An operator-only layer. Clip segments at the same near plane as the
// world camera, so flying through a wall never flips its guides behind us.
export function galleryGuides(canvas,room){
  const ctx=canvas.getContext('2d'),panels=frames(room);
  const [x,z]=room.center,eye=[x,1.54,z],base=[x,0,z];
  let previous;
  return function draw(view){
    if(!view)return;
    const w=canvas.clientWidth,h=canvas.clientHeight,r=Math.min(2,window.devicePixelRatio||1);
    const key=[w,h,r,...view.vp].join(',');
    if(previous===key)return;
    previous=key;
    canvas.width=Math.round(w*r);canvas.height=Math.round(h*r);
    ctx.setTransform(r,0,0,r,0,0);
    ctx.textBaseline='middle';ctx.textAlign='center';ctx.font='600 11px system-ui';
    ctx.lineJoin='round';ctx.lineCap='round';
    ctx.shadowColor='#041519';ctx.shadowBlur=2;
    function point(p){
      const [u,v,d]=project(view.vp,p);
      return [(1+u)*w/2,(1-v)*h/2,d];
    }
    function line(a,b,color,size){
      let p=point(a),q=point(b);
      const near=.08;
      if(p[2]<near&&q[2]<near)return;
      if(p[2]<near||q[2]<near){
        const k=(near-p[2])/(q[2]-p[2]);
        const cut=point(a.map((v,i)=>v+(b[i]-v)*k));
        if(p[2]<near)p=cut;else q=cut;
      }
      ctx.strokeStyle=color;ctx.lineWidth=size;
      ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(q[0],q[1]);ctx.stroke();
    }
    const labels=[];
    function label(at,text,color,width){
      let [u,v,d]=point(at);
      if(d<.08||u<0||v<0||u>w||v>h)return;
      while(labels.some(([x,y,b])=>Math.abs(x-u)<(width+b)/2+3&&Math.abs(y-v)<23))v-=24;
      labels.push([u,v,width]);
      ctx.fillStyle='#08191fe6';ctx.beginPath();ctx.roundRect(u-width/2,v-29,width,20,5);ctx.fill();
      ctx.fillStyle=color;ctx.fillText(text,u,v-19);
    }
    const corners=new Map();
    for(const s of panels)for(const p of s.corners)corners.set(p.map(n=>n.toFixed(4)).join(),p);
    ctx.setLineDash([5,5]);
    for(const p of corners.values())line(eye,p,'#d3ff98ad',1);
    ctx.setLineDash([]);
    for(const s of panels){
      s.corners.forEach((p,i)=>line(p,s.corners[(i+1)%4],s.panel===4?'#7ff7f8dc':'#b9ecf2c4',1.25));

    }
    line(eye,base,'#ccff94',1.75);
    for(const p of [base,eye]){
      const [u,v,d]=point(p);
      if(d<.08)continue;
      ctx.beginPath();ctx.arc(u,v,p===base?4:5,0,2*Math.PI);
      ctx.fillStyle=p===base?'#182824':'#c3f28e';ctx.fill();
      ctx.strokeStyle=p===base?'#c3f28e':'#152727';ctx.lineWidth=1.5;ctx.stroke();
    }
    label(eye,'Sweet spot','#c3f28e',81);
    for(const s of panels)if(s.panel!==4)
      label(s.at(s.panel===2?.3:.5,1),'Wall '+[2,3,4,1][s.panel],'#e4fcfc',56);
  };
}
