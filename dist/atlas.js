// Top-left pixel rectangles for TD. Panel 4 is the floor, x rightward, z downward.
export function validate(layout){
  const {width,height,surfaces}=layout;
  if(![width,height].every(n=>Number.isInteger(n)&&n>0)||surfaces.map(s=>s.panel).sort().join()!=='0,1,2,3,4')throw Error('Invalid gallery layout');
  for(const s of surfaces){
    const {x,y,w,h}=s;
    if(![x,y,w,h].every(Number.isInteger)||Math.min(x,y)<0||Math.min(w,h)<=0||x+w>width||y+h>height)
      throw Error('Out of bounds '+s.name);
    for(const t of surfaces)if(t!==s&&x<t.x+t.w&&x+w>t.x&&y<t.y+t.h&&y+h>t.y)
      throw Error('Overlapping surfaces '+s.name+' and '+t.name);
  }
  return layout;
}
export function scaleLayout(layout,scale){
  if(scale===1)return layout;
  const pixel=edge=>Math.round(edge*scale);
  return validate({
    width:pixel(layout.width),
    height:pixel(layout.height),
    surfaces:layout.surfaces.map(s=>{
      const x=pixel(s.x),y=pixel(s.y);
      return {...s,x,y,w:pixel(s.x+s.w)-x,h:pixel(s.y+s.h)-y};
    })
  });
}
export function flatViews(room,layout){
  const xs=room.corners.map(p=>p[0]),zs=room.corners.map(p=>p[1]);
  const x0=Math.min(...xs),z0=Math.min(...zs),sx=2/(Math.max(...xs)-x0),sz=2/(Math.max(...zs)-z0);
  return layout.surfaces.map(({panel,x,y,w,h})=>{
    const viewport=[x,layout.height-y-h,w,h];
    let vp=[sx,0,0,0, 0,0,0,0, 0,-sz,0,0, -1-x0*sx,1+z0*sz,0,1];
    if(panel!==4){
      const [[ax,az],[bx,bz]]=room.walls[panel],k=2/room.wallLengths[panel]**2;
      const u=(bx-ax)*k,v=(bz-az)*k;
      vp=[u,0,0,0, 0,2/room.height,0,0, v,0,0,0, -1-ax*u-az*v,-1,0,1];
    }
    return {panel,viewport,vp:new Float32Array(vp)};
  });
}
