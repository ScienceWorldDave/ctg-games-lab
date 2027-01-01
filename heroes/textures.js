// Repeat a colour-tinted tile in UV space. Brush strokes and fills sample
// the same coordinates, even across separate touches and shape changes.
export const textures=['Solid','Scales','Circuit','Flannel','Fur','Spots','Tiger','Bubbles','Stars'];
export function tile(name,colour){
  const canvas=document.createElement('canvas');
  canvas.width=canvas.height=192;
  const c=canvas.getContext('2d');
  let seed=4623;
  const rand=()=>((seed=Math.imul(1664525,seed)+1013904223>>>0)/4294967296);
  const light='#fff4cb',dark='#101735';
  const line=(coords,ink,width)=>{
    c.strokeStyle=ink;c.lineWidth=width;c.beginPath();
    for(let i=0;i<coords.length;i+=2)c.lineTo(coords[i],coords[i+1]);
    c.stroke();
  };
  const dot=(x,y,r,ink)=>{
    c.fillStyle=ink;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill();
  };
  c.fillStyle=colour;c.fillRect(0,0,192,192);
  if(name==='Scales'){
    for(let j=0;j<6;j++)for(let i=0;i<4;i++){
      const x=48*i+j%2*24,y=32*j;
      for(const dx of [0,192])for(const dy of [0,192]){
        c.beginPath();
        for(let k=0;k<6;k++){
          const a=k*Math.PI/3;
          c.lineTo(x+dx+24*Math.sin(a)*1.15,y+dy+21.33*Math.cos(a));
        }
        c.closePath();c.strokeStyle=light;c.lineWidth=4;c.stroke();
        c.fillStyle=dark+'55';c.fill();
        line([x+dx-17,y+dy-6,x+dx,y+dy-14,x+dx+17,y+dy-6],light+'88',3);
      }
    }
  }else if(name==='Circuit'){
    c.fillStyle=dark+'90';c.fillRect(0,0,192,192);
    for(let i=0;i<8;i++){
      const x=8+i*24,y=18+(i*71)%132;
      line([x,0,x,y,x+13,y+13,x+13,192],colour,5);
      line([x+11,0,x+11,y-13],light,2);
      dot(x+11,y-13,5,light);dot(x+11,y-13,2,dark);
      dot(x+13,y+18,6,colour);dot(x+13,y+18,3,light);
    }
  }else if(name==='Flannel'){
    for(let i=0;i<2;i++){
      for(const x of [0,96]){
        c.fillStyle=dark+'83';c.fillRect(x+7,0,43,192);
        c.fillStyle=dark+'ca';c.fillRect(x+15,0,5,192);
        c.fillStyle=light+'cc';c.fillRect(x+68,0,3,192);c.fillRect(x+76,0,2,192);
      }
      c.translate(192,0);c.rotate(Math.PI/2);
    }
    for(let i=-192;i<192;i+=4)line([i,0,i+192,192],'#ffffff33',1);
  }else if(name==='Fur'){
    for(let i=0;i<2200;i++){
      const x=rand()*192,y=rand()*192,d=10+rand()*28,k=8*Math.sin(x*Math.PI/48)+rand()*6;
      const ink=rand()<.45?light+'64':dark+'6a';
      for(const a of [x,x-192,x+192])for(const b of [y,y-192])
        line([a,b,a+k,b+d*.57,a+k*.65,b+d],ink,1.6);
    }
  }else if(name==='Tiger'){
    c.fillStyle=dark;
    for(let i=0;i<6;i++){
      const x=i*32+14;
      c.beginPath();c.moveTo(x-9,0);c.bezierCurveTo(x-6,54,x+28,44,x-3,140);
      c.bezierCurveTo(x+9,75,x+28,83,x+9,0);c.fill();
      c.beginPath();c.moveTo(x-9,192);c.quadraticCurveTo(x-4,97,x+27,112);
      c.quadraticCurveTo(x+5,131,x+9,192);c.fill();
    }
  }else if(name!=='Solid'){
    for(let j=0;j<4;j++)for(let i=0;i<4;i++){
      const x=20+48*i+(j%2)*8,y=24+48*j,r=8+rand()*10;
      if(name==='Stars'){
        c.beginPath();
        for(let k=0;k<10;k++){
          const a=k*Math.PI/5,s=k%2?r*.45:r;
          c.lineTo(x+s*Math.sin(a),y-s*Math.cos(a));
        }
        c.fillStyle=light;c.fill();dot(x-14,y+17,2,dark);
      }else if(name==='Bubbles'){
        dot(x,y,r,'#ffffffaa');dot(x,y,r-2,colour);
        dot(x,y,r-2,'#083a7160');dot(x-r*.36,y-r*.4,r*.22,'#ffffffef');
      }else{
        dot(x,y,r,dark);dot(x,y,r*.66,light);dot(x-15,y+16,3,dark);
      }
    }
  }
  return canvas;
}
export function texturePixels(name,colour,width,height){
  if(name==='Solid')return null;
  const canvas=document.createElement('canvas');
  canvas.width=width;canvas.height=height;
  const c=canvas.getContext('2d'),pattern=c.createPattern(tile(name,colour),'repeat');
  c.scale(.75,.75);c.fillStyle=pattern;c.fillRect(0,0,width*2,height*2);
  return c.getImageData(0,0,width,height).data;
}
