#version 300 es
precision highp float;
precision highp sampler2D;
in vec3 world;
out vec4 result;
uniform sampler2D data, pcb, sprite, rootMap, cedars, flora, terrain, canopy, moss, growth, bays, deck, paths, pcbNext, deckNext, pathsNext;
uniform vec4 spray;
uniform float energy;
uniform int waveCount;
uniform vec4 rapid;
uniform float boost;
uniform int era;
uniform bool isFloor;
#ifdef GALLERY_GARDEN
const bool garden=GALLERY_GARDEN;
#else
uniform bool garden;
#endif
uniform int wall,playerCount,shotCount,firstShot;
uniform vec2 wallStart,wallEnd,effects;
uniform float wallHeight,t,opacity,celebration,motion,frozen,levelAge,blastRadius;
uniform vec4 ice,bomb;
uniform vec2 detonation;
vec4 sampleData(int i){return texelFetch(data,ivec2(i,0),0);}
float lineDistance(vec2 p,vec2 a,vec2 b){
  vec2 ab=b-a;
  return length(p-a-ab*clamp(dot(p-a,ab)/max(dot(ab,ab),.00001),0.,1.));
}
float ink(float d,float width){
  float aa=max(.003,fwidth(d)*.7);
  return 1.-smoothstep(width-aa,width+aa,d);
}
float hash(float i){return fract(sin(i*125.73+19.7)*4375.93);}
mat2 rot(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
vec3 icePad(vec2 q){
  float d=length(q);
  float a=atan(q.y,q.x+.0001);
  float angle=mod(a+.523599,1.047198)-.523599;
  vec2 v=vec2(cos(angle),abs(sin(angle)))*d;
  float crystal=min(lineDistance(v,vec2(0),vec2(.42,0)),lineDistance(v,vec2(.21,0),vec2(.33,.12)));
  float glow=exp(-abs(d-.59)*11.)+.27*exp(-d*2.);
  return vec3(.10,.75,1.)*(glow+ink(abs(d-.67),.018)+ink(crystal,.027)*2.)+vec3(.6,.84,1.)*ink(crystal,.011);
}
vec3 capacitor(vec2 q, vec3 background){
  float d=length(q);
  if(d>.84)return background;
  bool charged=detonation.x<0.;
  float power=charged?.82+.18*sin(t*2.):0.;
  float face=length(q*vec2(1.,1.16));
  vec3 gold=vec3(1.,.46,.065);
  vec3 color=background*(1.-.85*ink(length(q-vec2(.04,-.08)),.38));
  float body=length(vec2(q.x,max(0.,abs(q.y+.05)-.065)*1.16));
  color=mix(color,vec3(.12,.16,.23)+gold*(.12+.48*power)*(.65+.35*sin(q.x*23.)),ink(body,.364));
  color=mix(color,vec3(.05,.09,.14),ink(face,.315));
  color+=vec3(.83,.84,.73)*ink(abs(face-.325),.018)*(.72+.22*cos(q.x*24.));
  float bolt=min(lineDistance(q,vec2(.05,.2),vec2(-.107,-.016)),lineDistance(q,vec2(.11,.016),vec2(-.05,-.2)));
  bolt=min(bolt,lineDistance(q,vec2(-.107,-.016),vec2(.11,.016)));
  color+=vec3(1.,.86,.39)*ink(bolt,.03)*(.22+power);
  float angle=atan(q.y,q.x+.0001);
  float dial=smoothstep(-.4,.15,cos(angle*16.));
  color+=gold*power*(ink(abs(d-.46),.023)*dial+exp(-abs(d-.36)*7.)*.76);
  return color;
}
float noise2(vec2 p){
  vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  float n=dot(i,vec2(1.,157.));
  return mix(mix(hash(n),hash(n+1.),f.x),mix(hash(n+157.),hash(n+158.),f.x),f.y);
}
// Overlapping, independently wandering lights. Vary both the local density
// and the phase of flight so there is no common vertical scroll.
vec3 pollen(vec2 uv,float seed,float speed){
  vec2 p=uv+vec2(.39*sin(1.46*uv.y+seed),.35*cos(1.22*uv.x-seed));
  vec3 light=vec3(0);
  for(int k=0;k<4;k++){
    vec2 cell=floor(p)+vec2(k%2,k/2);
    float n=dot(cell,vec2(17.,91.))+seed;
    float a=hash(n),b=hash(n+71.3),f=hash(n-18.1);
    if(a<.23)continue;
    float clock=t*speed*(.33+.92*f);
    vec2 phase=vec2(clock+37.*b,clock*(.71+b*.59)+51.*a);
    vec2 offset=.19*(vec2(a,b)-.5)+.33*sin(phase)+.15*cos(phase.yx*1.79+13.*f);
    float d=length(p-cell-offset);
    if(d>.39)continue;
    float flash=.5+.5*sin(51.*f+t*(.72+1.61*b)+1.35*sin(phase.x));
    float blink=flash*flash*(.25+.75*flash);
    light+=mix(vec3(.25,.94,.85),vec3(1.,.74,.24),a)*blink*
      (1.27*exp(-d*59.)+.29*exp(-d*13.))*(1.-smoothstep(.28,.39,d));
  }
  return light;
}
// One metre-space coordinate about the complete perimeter, interrupted only by the door.
float startX(int side){return side==3?0.:side==0?10.31:side==1?19.78:26.18;}
float perimeter(vec2 a,int side){
  vec2 origin=side==0?vec2(0):side==1?vec2(9.47,0):side==2?vec2(9.938725,6.382812):vec2(.683284,10.287333);
  return startX(side)+distance(origin,a);
}
vec3 mossAt(vec2 p){
  vec3 ground=texture(moss,p*.31).rgb;
  vec3 detail=texture(moss,p*.73+.14).rgb;
  return ground*(.75+.35*noise2(p*.86+t*.08))+detail*.23;
}
vec3 spriteLight(vec2 q,float phase){
  float flap=.35+.65*abs(sin(t*10.5+phase));
  vec2 wing=vec2(abs(q.x)/flap,q.y);
  vec2 a=rot(-.6)*(wing-vec2(.075,.052));
  vec2 b=rot(.52)*(wing-vec2(.056,-.02));
  float shape=ink(length(a*vec2(1.,2.6)),.085)+ink(length(b*vec2(1.,2.)),.056);
  return vec3(.49,.89,1.)*shape*.78+vec3(1.,.7,.34)*(2.*exp(-length(q*vec2(1.,.48))*76.)+.6*exp(-length(q)*10.));
}
// The distant landscape receives only weather and daylight. All interactive
// lighting is applied to the cutout materials before compositing.
vec3 landscape(float x,float y,vec2 p){
  // Both edges of the repeat overlap in the same direction. No reflected forest.
  // Only illumination and fireflies animate. Every texel stays registered.
  float u=mod(x/12.62+.15,.875);
  vec2 st=vec2(u,1.-y);
  vec2 gx=vec2(dFdx(x)/12.62,-dFdx(y)),gy=vec2(dFdy(x)/12.62,-dFdy(y));
  vec3 right=textureGrad(canopy,st,gx,gy).rgb;
  vec3 left=textureGrad(canopy,st+vec2(.875,0),gx,gy).rgb;
  vec3 back=mix(left,right,smoothstep(.012,.115,u));
  float shade=noise2(vec2(x*.38,y*3.1));
  float rays=pow(.5+.5*cos(x*2.2-y*4.+shade*2.4),5.);
  float breath=.5+.5*sin(t*.27+shade*3.+x*.53);
  back*=.88+.19*shade+.048*breath;
  back*=mix(vec3(.85,.98,1.14),vec3(1.28,1.14,.77),.5+.5*sin(x*.4));
  back+=vec3(.065,.148,.16)*rays*(.38+.37*breath)*(.3+.7*y);
  back+=pollen(vec2(x*.93,world.y*.93),16.,.48)*.32;
  return mix(mossAt(p+world.y*.48),back,smoothstep(0.,.13,y));
}
vec3 blossom(vec3 under,vec2 uv,vec2 anchor,float kind,float size,float aspect,float amount){
  // Each separate flower is attached to a bud, shelf or fern on the cedar.
  vec2 q=(uv-anchor)*vec2(1.,aspect)/size;
  if(max(abs(q.x),abs(q.y))>.64)return under;
  vec2 cell=vec2(mod(kind,2.),floor(kind*.5));
  vec2 texel=clamp(q+.5,vec2(.009),vec2(.991));
  vec4 flower=texture(flora,(cell+texel)*.5);
  float edge=1.-smoothstep(.462,.5,max(abs(q.x),abs(q.y)));
  float glow=exp(-dot(q,q)*6.);
  vec3 tint=kind==1.?vec3(.09,.85,1.):kind==3.?vec3(.52,.35,1.):vec3(1.,.13,.48);
  float breath=.93+.07*sin(t*2.7+kind*4.+anchor.x*18.);
  // Unlit buds on the fuchsias and a green frond occupy the same outline.
  float dormant=kind==0.?.72:kind==2.?.92:0.;
  vec3 leaf=vec3(.16,.34,.21)*dot(flower.rgb,vec3(.32,.53,.15));
  vec3 lit=flower.rgb*(.82+.09*breath)+tint*.035;
  vec3 result=mix(under,mix(leaf,lit,amount),flower.a*edge*mix(dormant,1.,amount));
  return result+tint*amount*glow*breath*.095*(1.-flower.a);
}
vec3 cedarLayer(vec3 back,float dx,float y,int i,vec4 info,vec4 state,float hint){
  float id=float(i);
  bool second=i%2==1;
  float width=i==3?5.56:1.9+.23*sin(1.83*id)+.12*cos(3.12*id);
  float flip=i==3?1.:i%4>=2?-1.:1.;
  float u=.5+dx*flip/width;
  if(u<=0.||u>=1.)return back;
  vec2 st=vec2(u,1.-y*(.939+.061*cos(id*2.3)));
  // Two regular silhouettes in the left half, the old cedar in the right.
  vec2 atlas=vec2(i==3?.5+.5*u:(u+(second?1.:0.))*.25,st.y);
  vec4 tree=texture(cedars,atlas);
  float arrive=state.w-info.x;
  float distUp=world.y+.53*abs(dx)+.13*(noise2(st*16.)-.5);
  float power=max(hint,state.z*smoothstep(-.12,.26,arrive-distUp));
  float front=state.z*exp(-abs(arrive-distUp)*7.);
  float value=dot(tree.rgb,vec3(.24,.58,.18));
  float green=smoothstep(.015,.125,tree.g-max(tree.r*.9,tree.b));
  float leaf=green*smoothstep(.13,.37,value);
  vec3 bark=tree.rgb*vec3(.55,.75,.84)+vec3(.006,.023,.038);
  vec3 violet=mix(vec3(.44,.105,1.),vec3(1.,.13,.58),.5+.5*sin(15.*st.y+5.*st.x+id));
  bark=mix(bark,value*(violet*2.15+.22),power*leaf*(.22+.78*smoothstep(-.33,.38,sin(10.*st.y+id))));
  float trunk=1.-smoothstep(.038,.14,abs(u-.5));
  bark+=vec3(.07,.72,.61)*trunk*(1.-smoothstep(0.,.97,world.y))*(.23+value)*power;
  float filament=pow(.5+.5*sin(st.x*146.+noise2(st*vec2(16.,7.))*13.),13.);
  bark+=vec3(.08,.83,.96)*(front*.6+power*filament*(.24+.19*sin(21.*st.y+3.*t)))*(.3+value);
  // Lose the straight cut of the source frame behind an irregular fern fringe.
  float inset=min(u,1.-u);
  float base=smoothstep(.57,.79,st.y);
  float rim=.48*noise2(st*vec2(17.,38.)+id)+.32*noise2(st*vec2(44.,85.))+.2*noise2(st*191.);
  float edge=i==3?.014:.027+base*(.016+.115*rim);
  vec3 c=mix(back,bark,tree.a*smoothstep(.003,edge,inset));
  if(i!=3&&base>0.&&inset<.35){
    float side=step(.5,u);
    vec2 q=vec2(inset/.35,(st.y-.70-.03*sin(5.*id+side*4.))/.29);
    if(q.y>0.&&q.y<1.){
      vec4 frond=texture(flora,clamp(q,.008,.992)*.5+vec2(0.,.5));
      float a=frond.a*smoothstep(0.,.065,min(min(q.x,1.-q.x),min(q.y,1.-q.y)));
      vec3 leafColor=dot(frond.rgb,vec3(.42,.35,.23))*vec3(.21,.39,.25);
      c=mix(c,mix(leafColor,frond.rgb*.93,power*.65),a);
    }
  }
  float aspect=(wallHeight/width)/(.939+.061*cos(id*2.3));
  // Each cedar has a different selection of two or three plants.
  if(i==3){
    c=blossom(c,st,vec2(.35,.35),3.,.142,aspect,power);
    c=blossom(c,st,vec2(.625,.348),1.,.124,aspect,power);
    c=blossom(c,st,vec2(.724,.586),0.,.146,aspect,power);
  }else if(second){
    if(i==1||i==5||i==9)c=blossom(c,st,vec2(.61,.135),0.,.37,aspect,power);
    if(i==7||i==9)c=blossom(c,st,vec2(.61,.386),3.,.258,aspect,power);
    if(i==5)c=blossom(c,st,vec2(.33,.602),1.,.34,aspect,power);
    if(i==1||i==7)c=blossom(c,st,vec2(.715,.65),1.,.34,aspect,power);
    if(i==9)c=blossom(c,st,vec2(.215,.804),2.,.46,aspect,power);
  }else{
    if(i==0||i==8)c=blossom(c,st,vec2(.431,.255),3.,.31,aspect,power);
    if(i==4)c=blossom(c,st,vec2(.226,.202),0.,.366,aspect,power);
    if(i==0||i==4)c=blossom(c,st,vec2(.802,.433),1.,.31,aspect,power);
    if(i==8)c=blossom(c,st,vec2(.25,.62),1.,.272,aspect,power);
    if(i==0||i==4)c=blossom(c,st,vec2(.742,.836),2.,.498,aspect,power);
  }
  if(power>.001){
    float falloff=1.-smoothstep(.34,.49,abs(u-.5));
    {
      float n=id*2.14,flight=t*.5;
      vec2 pos=vec2(.35*sin(flight*.97+n)+.16*sin(2.61*flight+n),1.86+.91*sin(id*7.)+.39*cos(flight*.92+n)+.089*sin(3.*flight+n));
      c+=power*falloff*spriteLight(vec2(dx,world.y)-pos,n);
    }
    c+=power*falloff*pollen(vec2(dx,world.y)*3.3,23.+id,1.16)*2.3;
  }
  return c;
}
vec3 forestScene(vec2 p,vec2 uv,float span){
  float x=startX(wall)+uv.x, y=uv.y/wallHeight;
  float hint=0.,crest=0.;
  for(int j=0;j<10;j++){
    if(j>=waveCount)break;
    vec4 wave=sampleData(248+j);
    float age=t-wave.z;
    float behind=age*3.-length(p-wave.xy)-world.y;
    hint=max(hint,smoothstep(-.18,.08,behind)*(1.-smoothstep(.83,3.8,behind)));
    crest=max(crest,exp(-abs(behind)*8.)*(1.-smoothstep(6.6,7.5,age)));
  }
  if(!isFloor){
    vec3 c=landscape(x,y,p);
    for(int i=0;i<8;i++){
      float dx=x-sampleData(84+i*2).z;
      int design=int(sampleData(30+i).y);
      if(abs(dx)>(design==3?2.8:1.15))continue;
      c=cedarLayer(c,dx,y,design,sampleData(20+i),sampleData(85+i*2),hint);
    }
    return c;
  }
  // One continuous floor plate. Its trail starts at the diagonal doorway.
  vec3 c=texture(terrain,p/vec2(9.94,10.29)).rgb*vec3(.87,.94,1.08);
  c*=.92+.22*texture(moss,p*.62).g;
  vec2 st=p/10.6;
  vec3 aura=vec3(0);
  for(int i=0;i<6;i++){
    vec2 off=vec2(cos(1.0472*float(i)),sin(1.0472*float(i)));
    aura+=texture(growth,st+off*.0045).rgb*.085+texture(growth,st+off*.011).rgb*.046;
  }
  for(int i=0;i<8;i++){
    vec4 h=sampleData(84+i*2),state=sampleData(85+i*2),info=sampleData(20+i);
    vec2 v=p-state.xy;
    float run=dot(v,h.xy);
    float along=run/info.y;
    if(along<-.001||along>1.)continue;
    vec4 curve=sampleData(30+i);
    float bend=h.w*along+curve.x*sin(curve.z*along)*sin(3.141593*along);
    vec2 q=vec2(.5+(dot(v,vec2(h.y,-h.x))-bend)*info.w/info.z,along);
    if(any(lessThan(q,vec2(0)))||any(greaterThan(q,vec2(1))))continue;
    vec4 root=texture(rootMap,q);
    float delta=state.w-abs(info.x-run);
    float power=max(hint,state.z*smoothstep(-.12,.1,delta));
    float pulse=smoothstep(0.,.065,state.z)*exp(-abs(delta)*9.);
    vec3 material=root.rgb*mix(vec3(.55,.75,.84),vec3(.76,.89,.9),smoothstep(.05,.88,run))+vec3(.006,.023,.038);
    float veins=smoothstep(.16,.52,root.r);
    material+=vec3(.075,.91,.83)*(pulse*.86+power*(.21+veins*(.66+.29*sin(13.*run+6.*t))));
    c=mix(c,material,root.a);
  }
  // Keep the living trails under the plant silhouettes. The root itself
  // reaches the wall at run=0 without smearing a row of bark onto the floor.
  vec3 trail=aura*.32+texture(growth,st).rgb*(.43+.05*sin(t*2.+p.y*5.));
  c+=trail*(1.-min(c,vec3(1.))*.75);
  for(int j=0;j<12;j++){
    vec4 fern=sampleData(50+j);
    vec2 d=(p-fern.xy)/fern.z;
    if(dot(d,d)>1.9)continue;
    vec2 q=rot(float(j)*2.4)*d*.5+.5;
    if(min(min(q.x,q.y),min(1.-q.x,1.-q.y))<.01)continue;
    bool bells=j%3==0;
    vec4 leaf=texture(flora,vec2(q.x,q.y+(bells?0.:1.))*.5);
    float intensity=max(hint,fern.w);
    vec3 green=vec3(.13,.39,.245)*dot(leaf.rgb,vec3(.44,.36,.2));
    vec3 lit=leaf.rgb*.92;
    c=mix(c,mix(green,lit,intensity),leaf.a);
    c+=intensity*leaf.a*vec3(.035,.012,.032);
  }
  return c+vec3(.23,1.,.91)*crest*(.27+c);
}
vec3 tintFor(int e){
  if(e==0)return vec3(1.,.43,.105);
  if(e==1)return vec3(.25,.95,.76);
  if(e==2)return vec3(.64,1.,.24);
  if(e==3)return vec3(.2,.51,1.);
  if(e==4)return vec3(1.,.14,.65);
  return vec3(.07,.92,1.);
}
vec3 powerColor(){return tintFor(era);}
float bevel(vec2 p,vec2 halfSize){
  vec2 v=abs(p)-halfSize;
  return max(v.x,v.y);
}
vec3 rack(vec2 st,int kind){
  vec2 tile=vec2(float(kind%2),float(kind/2));
  return texture(bays,(tile+.012+.976*clamp(st,0.,1.))*.5).rgb;
}
vec3 eraMap(vec2 st,bool incoming){
  if(incoming)return texture(pcbNext,st).rgb;
  return texture(pcb,st).rgb;
}
vec3 transport(vec2 pos,vec3 panel,float rpm,bool incoming){
  // Both reel hubs are measured from one continuous tape, spanning the corner at 26.18 m.
  vec2 delta=pos-vec2(pos.x<26.18?23.55:28.81,2.26);
  float r=length(delta);
  vec3 c=panel;
  float across=abs(pos.x-26.18);
  if(across<2.64){
    float tape=abs(pos.y-(1.12+.06*pow(across/2.64,2.)));
    c=mix(c,vec3(.037,.018,.012),ink(tape,.094));
    c+=vec3(.61,.26,.082)*ink(tape,.049)*(.72+.22*cos(47.*pos.x-t*rpm*42.));
    c+=vec3(.79,.55,.23)*ink(abs(tape-.058),.006);
  }
  if(r<1.51){
    c*=.19+.81*smoothstep(1.23,1.48,r);
    vec2 q=rot(rpm)*delta;
    vec2 hub=vec2(pos.x<26.18?.252:.765,.333);
    vec3 wheel=eraMap(hub+q*vec2(.119,.238),incoming);
    c=mix(c,wheel,ink(r,1.285));
    c+=vec3(.52,.42,.29)*ink(abs(r-1.29),.015)+vec3(.2)*ink(abs(r-1.32),.012);
  }
  float g=length(vec2(across-.95,pos.y-.93));
  c=mix(c,vec3(.12,.14,.12)+vec3(.52,.48,.4)*(.5+.5*sin(g*136.)),ink(g,.132));
  c+=vec3(.7)*ink(abs(g-.14),.012);
  return c;
}
// Short tapered hot flecks. Each flight keeps its direction until it dies.
vec3 sparks(vec2 delta,float seed,float force,vec3 tint,float radius){
  vec3 light=vec3(0);
  for(int k=0;k<12;k++){
    float n=seed+float(k)*1.718;
    float clock=t*(1.36+hash(n)*1.55)+hash(n+6.);
    float age=fract(clock);
    float id=n+floor(clock)*.79;
    float angle=hash(id+1.4)*6.28318;
    vec2 axis=vec2(cos(angle),sin(angle));
    float run=age*(1.44-.51*age)*(.19+hash(id+4.)*.49)*(.62+.63*force);
    vec2 q=delta-axis*(radius+run);
    float tail=.028+.115*force*(1.-age);
    float d=length(q+axis*clamp(-dot(q,axis),0.,tail));
    float energy=(1.-age*age)*smoothstep(0.,.09,age);
    light+=energy*(tint*(.5*exp(-d*35.)+1.6*exp(-d*122.))+vec3(1.,.95,.82)*exp(-length(q)*71.)*2.);
  }
  return light;
}
float train(float phase){
  return pow(.5+.5*cos(6.28318*phase),12.);
}
vec3 hardware(vec2 uv,bool incoming){
  int e=incoming?(era+1)%6:era;
  float restored=incoming?0.:energy;
  vec3 tint=tintFor(e);
  vec3 c;
  if(isFloor){
    vec2 coord=uv*(280./3072.);
    vec3 base=incoming?texture(deckNext,coord).rgb:texture(deck,coord).rgb;
    // R is coverage. G is distance along the routed trace. B identifies
    // the chip or its directed edge and must be read without mip filtering.
    vec3 path=incoming?texture(pathsNext,coord).rgb:texture(paths,coord).rgb;
    ivec2 cell=ivec2(coord*vec2(textureSize(paths,0)));
    int tag=int(texelFetch(paths,cell,0).b*255.+.5);
    float phase=path.g/max(.001,path.r);
    c=base*(.61+.13*restored)+tint*path.r*.075;
    if(!incoming&&tag>0&&tag<150){
      int idx=(tag-1)%50;
      vec3 chip=sampleData(20+idx).xyz;
      vec3 electric=mix(tint,vec3(.52,.91,1.),.52);
      if(tag<50&&chip.z>.001){
        vec2 q=uv-chip.xy;
        c+=chip.z*(sparks(q,float(idx),.64,electric,.046)+electric*(.26+.14*sin(t*12.))*exp(-dot(q,q)*6.));
      }else if(tag>50){
        float other=sampleData(20+idx+(tag>100?7:1)).z;
        float flow=chip.z*train(phase*1.8-t*2.15)+other*train((1.-phase)*1.8-t*2.15);
        c+=electric*path.r*(flow*2.45+.33*max(chip.z,other));
      }
    }
    c+=vec3(.034)*(noise2(uv*132.)-.5);
    if(e==1){
      float seam=abs(fract(uv.y*.625)-.5);
      c+=vec3(.025,.042,.043)*smoothstep(.04,.38,seam);
    }
  }else{
    float x=startX(wall)+uv.x,h=uv.y;
    // Bay boundaries are independent of the wall joins. The service rails,
    // power lines and equipment wells continue round all three corners.
    float cut[10]=float[10](0.,3.83,8.42,11.36,18.74,21.79,25.23,27.13,30.55,32.61);
    int b=0;
    for(int j=1;j<9;j++)if(x>cut[j])b=j;
    float width=cut[b+1]-cut[b],u=(x-cut[b])/width;
    vec2 st=vec2(u,1.-h/wallHeight);
    float frame=min(width*min(u,1.-u),min(h,wallHeight-h)-.24);
    float rpm=t*(.42+restored*3.)*.335;
    int kind=e<=1?e:e==2?2:3;
    if(b==3&&e!=1){
      vec2 loc=st;
      if(e==3){
        vec2 hub=vec2(st.x<.5?.163:.869,.215);
        vec2 r=(st-hub)*vec2(2.,1.);
        float weight=1.-smoothstep(.17,.177,length(r));
        loc=mix(st,hub+rot(t*(.42+restored*3.)*2.2)*r*vec2(.5,1.),weight);
      }
      c=eraMap(loc,incoming);
    }else if(e==1&&(b==5||b==7)){
      float brush=noise2(vec2(x*4.,h*425.));
      c=vec3(.098,.2,.198)*(.84+brush*.31+.11*sin(x*4.));
      float grate=abs(fract(uv.y*11.)-.5);
      if(h<.83)c*=.34+.66*smoothstep(.12,.22,grate);
    }else if(e==1&&b==3){
      c=rack(vec2(fract(2.*u),st.y),1);
      if(u>.5)c*=vec3(.82,1.06,1.09);
    }else if(b==1||b==4||b==7){
      vec2 loc=b==1?st:vec2(.06+.81*st.x,.11+.73*st.y);
      if(b==4)loc=vec2(.98-loc.y,loc.x);
      c=rack(loc,b==4?(e<2?0:e==2?2:3):kind);
      if(e==4)c=c.brg;
    }else if(b==2||b==6||b==8){
      vec2 loc=vec2(st.y,1.-u);
      c=rack(loc,e==1&&b==6?1:e<2?0:e<4?2:3);
      if(e==4)c=c.brg;
      c*=.62;
      for(int k=0;k<7;k++){
        float i=float(k);
        float wire=abs(u-.16-.048*i-.19*sin(h*1.46+i*.13+float(b))-.25);
        c=mix(c,vec3(.016)+tint*(.15+.38*float(k%3==0))*(1.-smoothstep(.0,.019,wire)),ink(wire,.022));
      }
    }else{
      if(e==1)c=rack(vec2(st.x,.4+.58*st.y),b==0?0:1);
      else if(e==3&&b==0)c=rack(st,2)*vec3(.62,.9,1.5);
      else if(e==5||e==3)c=rack(vec2(st.x,.02+.69*st.y),3);
      else c=eraMap(vec2((b==0?.02:.46)+u*.5,.035+st.y*.91),incoming);
    }
    float v=abs(frame-.062);
    vec3 trim=vec3(.055,.072,.081)+tint*.046+vec3(.32)*exp(-v*81.);
    c=mix(trim,c,smoothstep(.086,.132,frame));
    float screw=length(vec2(width*min(u,1.-u)-.055,fract(h*1.35)/1.35-.36));
    c+=vec3(.6)*ink(abs(screw-.028),.009);
    if(e==1)c=transport(vec2(x,h),c,rpm,incoming);
    float rail=min(h,wallHeight-h);
    if(rail<.23){
      c=vec3(.035,.051,.068)+vec3(.18)*pow(.5+.5*cos(rail*84.),4.);
      c+=tint*exp(-abs(rail-.118)*83.)*(.55+.43*cos(x*1.75-t*2.));
      c+=vec3(.36)*ink(abs(length(vec2(fract(x)-.5,rail-.055))-.023),.007);
    }
    float shine=pow(.5+.5*cos(x*.94+h*.62-t*.73),11.);
    c=c*(.69+.23*restored+.11*shine)+c*c*(.23+.2*shine);
    c+=vec3(.032)*(noise2(vec2(x,h)*147.)-.5);
  }
  if(!incoming)for(int j=0;j<10;j++){
    if(j>=waveCount)break;
    vec4 w=sampleData(248+j);
    float age=t-w.z,run=length(world.xz-w.xy)+world.y*.32;
    c+=tint*exp(-abs(run-age*4.54)*7.5)*(1.-smoothstep(w.w-.32,w.w,age*4.54));
  }
  return c;
}
vec3 socketBase(vec3 c,vec2 q,vec3 hue){
  float d=length(q);
  float body=bevel(q,vec2(.445));
  if(era==0||era==1||era==3)body=d-.445;
  if(era==5)body=max(abs(q.x)*.866+abs(q.y)*.5,abs(q.y))-.43;
  if(d>1.04)return c;
  float angle=atan(q.x,q.y+.001);
  float ribs=step(.44,fract(angle*4.46));
  vec2 a=abs(q);
  if(era==0){
    // Wound copper lugs and porcelain terminals.
    float lug=bevel(vec2(a.x-.55,a.y),vec2(.113,.21));
    c=mix(c,vec3(.76,.33,.092)*(.77+.22*cos(q.y*142.)),ink(lug,0.));
    c+=vec3(.87,.71,.49)*ink(abs(length(vec2(a.x-.69,a.y))-.084),.021);
  }else if(era==1){
    // A locking ring on the tape hub.
    float bolt=length(vec2(d-.557,sin(angle*3.)*.46));
    c+=vec3(.47,.44,.35)*ink(abs(d-.548),.038);
    c=mix(c,vec3(.08,.09,.087),ink(bolt,.046));
    c+=vec3(.89,.83,.61)*ink(abs(bolt-.048),.011);
  }else if(era==2){
    // Four banks of plated IC pins.
    float pin=abs(mod(min(a.x,a.y)+.03,.06)-.03);
    float pins=ink(pin,.017)*ink(min(a.x,a.y),.38)*ink(abs(max(a.x,a.y)-.551),.095);
    c=mix(c,vec3(.78,.64,.37)*(.79+.21*cos(max(a.x,a.y)*62.)),pins);
  }else if(era==3){
    float blades=pow(.5+.5*cos(angle*11.+9.*d-t*1.6),2.);
    c=mix(c,vec3(.15,.19,.27)+vec3(.38)*blades,ink(abs(d-.532),.097));
    c+=hue*.7*ink(abs(d-.641),.015);
  }else if(era==4){
    float pipe=abs(a.y-.22);
    c=mix(c,vec3(.13,.14,.2)+hue*.61*exp(-pipe*22.),ink(pipe,.065)*ink(a.x,.84));
    c+=vec3(.7)*ink(abs(a.x-.66),.046)*ink(pipe,.078);
  }else{
    float spokes=abs(sin(angle*6.));
    c+=hue*ink(spokes,.14)*ink(abs(d-.61),.14);
    c+=vec3(.85)*ink(abs(d-.736),.034)*ink(spokes,.23);
  }
  c=mix(c,vec3(.025,.047,.06)+hue*.12,ink(body,.037));
  c+=vec3(.53,.48,.39)*ink(abs(body-.027),.017)*(.66+.34*cos(17.*q.x));
  c+=hue*(.76+.2*cos(t*4.))*(ink(abs(body),.022)+.59*exp(-abs(body)*12.)+ribs*ink(abs(body-.081),.018));
  return c;
}
vec3 sprayCan(vec3 c,vec2 q){
  vec3 pink=vec3(1.,.18,.65);
  float d=bevel(q,vec2(.218,.327));
  c+=pink*.71*exp(-abs(d)*6.);
  c=mix(c,pink*(.49+.48*cos((q.x+.069)*12.))+vec3(.32)*exp(-abs(q.x+.097)*36.),ink(d,0.));
  c+=vec3(.86)*ink(abs(abs(q.y)-.312),.019)*ink(abs(q.x),.219);
  c=mix(c,vec3(.78,.84,.91),ink(bevel(q-vec2(.0,.38),vec2(.157,.045)),0.));
  c=mix(c,vec3(.93,.18,.32),ink(bevel(q-vec2(.0,.46),vec2(.075,.05)),0.));
  c=mix(c,vec3(.03,.054,.071),ink(length(q),.158));
  c+=vec3(.94)*ink(abs(length(q)-.158),.014);
  c+=vec3(.98,.88,.86)*ink(min(lineDistance(q,vec2(-.08),vec2(.08)),lineDistance(q,vec2(.08,-.08),vec2(-.08,.08))),.024);
  for(int k=0;k<5;k++)c+=pink*ink(length(q-vec2(.045*float(k)+.08,.47+.046*sin(float(k)+t*4.))),.016);
  return c;
}
float fog(vec2 p){
  vec2 v=p*2.1+vec2(t*.27,-t*.42);
  return .53*noise2(v)+.28*noise2(v*2.13+t*.33)+.19*noise2(v*5.61-t*.4);
}
// Surface-local insect shading. Wings rotate around the thorax. The shell
// has a rounded normal and each tarsus follows the alternating tripod gait.
vec4 creature(vec2 q,bool beetle,vec4 pose,float seed){
  float variant=beetle?(era==1||era==3||era==4?1.:0.):float(era%2);
  vec2 local=q;
  float shine=0.,shade=1.;
  if(beetle){
    float side=sign(q.x);
    float leg=smoothstep(variant>.5?.23:.39,variant>.5?.37:.54,abs(q.x));
    float group=1.-2.*(1.-smoothstep(.10,.20,abs(q.y-.04)));
    float stride=pose.w*6.283185+(side*group<0.?3.141593:0.);
    local.y+=leg*.119*sin(stride);
    local.x+=leg*side*.048*max(0.,cos(stride));
    vec2 xy=(q-vec2(0.,-.17))*vec2(variant>.5?3.15:2.18,1.55);
    vec3 normal=vec3(xy,sqrt(max(.001,1.-dot(xy,xy))));
    shine=pow(max(0.,dot(normal,normalize(vec3(-.48,.5+.2*sin(t),1.)))),24.)*(1.-leg);
    shade=.76+.46*normal.z;
  }else{
    float hinge=.08;
    float flap=mix(.39+.12*sin(motion*2.+seed),.69+.56*cos(motion*(variant>.5?23.:14.)+seed),pose.y);
    local.x=sign(q.x)*(min(hinge,abs(q.x))+max(0.,abs(q.x)-hinge)/cos(flap));
    shade=.82+.115*cos(flap*2.);
  }
  vec2 at=local*vec2(.5,-.5)+.5;
  if(any(lessThan(at,vec2(.002)))||any(greaterThan(at,vec2(.998))))return vec4(0.);
  float lod=clamp(log2(max(.01,length(fwidth(q))*190.)),0.,3.);
  vec4 bug=textureLod(sprite,(vec2(variant,beetle?1.:0.)+at)*.5,lod);
  if(era==2)bug.rgb=mix(bug.rgb,bug.gbr,.64);
  if(era==3)bug.rgb=bug.brg;
  if(era==4)bug.rgb=mix(bug.rgb,bug.rbg,.89);
  if(era==5)bug.rgb=vec3(.16,.81,1.)*bug.g+vec3(.18,.09,.32)*bug.r;
  bug.rgb=bug.rgb*shade*(beetle?1.24:1.085)+vec3(shine*.83);
  if(era>=4)bug.rgb+=powerColor()*.36*pow(.5+.5*sin(q.y*29.-t*4.),5.);
  bug.a=smoothstep(.06,.84,bug.a);
  return bug;
}
vec3 splatter(vec2 delta,float age,float seed,vec3 tint){
  float d=length(delta);
  float angle=atan(delta.y,delta.x+.0001);
  float size=.36+.094*sin(5.*angle+seed)+.045*cos(9.*angle)+.03*sin(16.*angle+seed);
  float spread=smoothstep(0.,.12,age);
  float puddle=ink(d,size*spread);
  float drip=0.,gleam=0.;
  for(int j=0;j<3;j++){
    float x=.186*(float(j)-1.)+.055*hash(seed+float(j));
    float bottom=-.22-min(.74,age*.52)*(.46+.54*hash(seed+float(j)+9.));
    vec2 drop=vec2(x,bottom);
    float neck=lineDistance(delta,vec2(x,-.12),drop);
    drip=max(drip,max(ink(neck,.024),ink(length(delta-drop),.046))*smoothstep(.1,.48,age));
    gleam+=ink(length(delta-drop-vec2(-.014,.019)),.009);
  }
  puddle=max(puddle,drip);
  float drops=0.;
  for(int j=0;j<8;j++){
    float id=seed+float(j)*11.25;
    float a=hash(id)*6.283;
    vec2 v=vec2(cos(a),sin(a))*(.4+.48*hash(id+1.));
    v.y-=.16*age*age;
    drops+=ink(length(delta-v*spread),.027+.042*hash(id+2.));
  }
  return (tint*(puddle*(.66+.21*sin(angle*3.+d*11.))+drops*1.2)+vec3(.52)*gleam+vec3(.36)*ink(abs(d-size*spread),.012))*(1.-smoothstep(.35,1.68,age));
}
void main(){
  vec2 p=world.xz;
  vec2 tangent=isFloor?vec2(1,0):normalize(wallEnd-wallStart);
  float along=dot(p-wallStart,tangent), span=length(wallEnd-wallStart);
  vec2 uv=isFloor?p:vec2(along,world.y);
  if(!isFloor&&(along<-.01||along>span+.01))discard;
  vec3 color;
  if(garden)color=forestScene(p,uv,span);
  else{
    color=hardware(uv,false);
    if(frozen>0.){
      float reach=length(p-ice.xy)+world.y;
      float cloud=fog(vec2(isFloor?uv.x:startX(wall)+uv.x,uv.y));
      float vapor=(1.-smoothstep(ice.w*4.,ice.w*4.+1.6,reach+cloud))*smoothstep(0.,.7,frozen);
      color=mix(color,color*vec3(.65,.91,1.)+vec3(.14,.38,.57)*cloud,vapor);
      color+=vec3(.44,.82,1.)*exp(-abs(reach-ice.w*4.+cloud)*1.7)*cloud;
    }
    if(isFloor&&ice.z>.5){
      vec2 q=p-ice.xy;
      color=socketBase(color,q,vec3(.07,.73,1.))+icePad(q*1.24)*(.89+.1*sin(t*5.));
    }
    if(isFloor&&spray.z>.5)color=sprayCan(color,p-spray.xy);
    if(spray.w>0.){
      float reach=length(vec3(p-spray.xy,.8*world.y));
      float cloud=fog(vec2(isFloor?uv.x:startX(wall)+uv.x,uv.y));
      float inside=1.-smoothstep(spray.w-.64,spray.w+.37,reach+(cloud-.5)*.72);
      color=mix(color,vec3(.96,.53,.87)*(.42+cloud*.79),inside*(.18+.63*cloud));
    }
    if(!isFloor&&detonation.x>=0.&&detonation.x<.68){
      vec2 here=vec2(startX(wall)+along,world.y);
      vec2 origin=vec2(perimeter(bomb.xy,int(bomb.w)),bomb.z*wallHeight);
      for(int a=0;a<24;a++){
        vec4 hit=sampleData(85+a*3);
        if(hit.z<.5)continue;
        vec4 g=sampleData(84+a*3);
        vec2 end=vec2(perimeter(g.xy,a%4),g.z*wallHeight);
        vec2 v=end-origin;
        float f=clamp(dot(here-origin,v)/max(dot(v,v),.001),0.,1.);
        vec2 spine=origin+f*v;
        float n=noise2(vec2(f*19.,float(a)*31.+floor(detonation.x*21.)));
        float zig=(n-.5)*.39*sin(f*3.14159);
        vec2 orth=normalize(vec2(-v.y,v.x)+.0001);
        float d=length(here-spine-orth*zig);
        float front=detonation.x*blastRadius/.24;
        float flash=(1.-smoothstep(.36,.68,detonation.x))*step(length(spine-origin),front+.08);
        color+=flash*(vec3(.3,.56,1.)*exp(-d*12.)+vec3(1.,.94,.72)*ink(d,.022));
      }
    }
    if(!isFloor){
      for(int slot=0;slot<6;slot++){
        int i=slot*4+wall;
        vec4 g=sampleData(84+i*3),pop=sampleData(85+i*3);
        vec4 pose=sampleData(86+i*3);
        bool beetle=pose.z>.5;
        float age=t-pop.x;
        vec2 dxy=vec2(dot(p-g.xy,tangent),world.y-g.z*wallHeight);
        float d=length(dxy);
        if(pop.w>.5&&age>=0.){
          if(age<effects.x&&d<1.51){
            vec3 tint=beetle?vec3(.18,1.,.52):vec3(1.,.16,.68);
            color+=splatter(dxy,age*1.68/effects.x,float(i),tint);
          }
        }else if(d<.75){
          float r=max(.05,g.w*1.48*smoothstep(0.,.65,levelAge));
          float iPhase=float(i)*3.7;
          vec2 q=rot(pose.x)*dxy/r;
          vec4 bug=creature(q,beetle,pose,iPhase);
          vec2 shadeOffset=vec2(.052,-.075)*(1.+pose.y);
          vec2 shadow=rot(pose.x)*(dxy-shadeOffset)/r;
          float ao=length(shadow*(beetle?vec2(1.3,1.):vec2(.93,1.45)));
          color*=1.-.83*exp(-ao*ao*1.95);
          color+=(beetle?vec3(.08,.9,.89):vec3(1.,.59,.21))*exp(-d*5.4)*.44;
          if(frozen>0.){
            float crystals=noise2(q*32.)+.4*noise2(q*79.);
            float rim=pow(.5+.5*cos(atan(q.y,q.x+.001)*6.),5.);
            float frost=smoothstep(0.,.32,ice.w)*smoothstep(0.,.66,frozen);
            bug.rgb=mix(bug.rgb,vec3(.33,.68,.94)+bug.rgb*.28+vec3(.4)*smoothstep(.71,1.04,crystals),frost*.9);
            color+=vec3(.27,.75,1.)*frost*(.18+.5*rim)*exp(-abs(length(q)-.81)*7.);
          }
          color=mix(color,bug.rgb,bug.a);
        }
      }
    }
    if(!isFloor&&wall==int(bomb.w)){
      vec2 local=vec2(dot(p-bomb.xy,tangent),world.y-bomb.z*wallHeight);
      if(detonation.x<0.){
        vec3 hardwareBase=socketBase(color,local,vec3(1.,.54,.08));
        color=capacitor(local,hardwareBase);
      }
    }
    if(!isFloor&&int(rapid.w)==wall){
      vec2 q=vec2(dot(p-rapid.xy,tangent),world.y-rapid.z*wallHeight);
      float d=length(q);
      vec3 lime=vec3(.61,1.,.09);
      color=socketBase(color,q,lime);
      color=mix(color,vec3(.046,.105,.084),ink(d,.39));
      float chev=abs(mod(q.x+abs(q.y)*.76+.31,.16)-.08);
      color+=lime*(ink(abs(d-.39),.027)+.6*exp(-abs(d-.44-.06*sin(t*5.))*13.));
      color+=vec3(.86,1.,.39)*ink(chev,.035)*ink(abs(q.y),.16)*ink(abs(q.x+abs(q.y)*.76-.06),.22);
    }
    for(int i=0;i<432;i++){
      if(i>=shotCount)break;
      vec4 shot=sampleData(firstShot+i*2),event=sampleData(firstShot+1+i*2);
      float phase=clamp((t-event.x)/event.y,0.,1.);
      float fade=1.-smoothstep(.86,1.,phase);
      float d;
      if(isFloor){
        if(phase>.65||lineDistance(p,shot.xy,shot.zw)>.97)continue;
        vec2 a=mix(shot.xy,shot.zw,clamp((phase-.18)/.43,0.,1.));
        vec2 b=mix(shot.xy,shot.zw,clamp(phase/.43,0.,1.));
        d=lineDistance(p,a,b);fade*=1.-smoothstep(.55,.64,phase);
        float origin=length(p-shot.xy);
        float flare=ink(abs(origin-phase*2.15),.024)*(1.-smoothstep(.04,.34,phase));
        float corner=exp(-abs(phase-.43)*17.)*exp(-length(p-shot.zw)*4.);
        color+=vec3(.14,.93,1.)*(flare+corner*1.75+fade*exp(-length(p-b)*8.));
        vec2 axis=normalize(shot.zw-shot.xy+vec2(.00001));
        float side=dot(p-b,vec2(-axis.y,axis.x)),run=dot(p-b,axis);
        float rail=abs(abs(side)-.085-.026*sin(run*17.-t*12.));
        color+=vec3(.1,.74,1.)*ink(rail,.009)*exp(-abs(run)*2.1)*fade;
      }else if(wall==int(event.z)){
        float head=smoothstep(.37,.84,phase),tail=max(0.,head-.30);
        d=length(p-shot.zw);
        if(d>.88)continue;
        float dy=world.y-head*wallHeight;
        color+=vec3(.28,.86,1.)*exp(-length(vec2(d,dy))*6.)*smoothstep(.35,.43,phase)*fade;
        fade*=step(tail,world.y/wallHeight)*step(world.y/wallHeight,head);
      }else continue;
      color+=fade*(vec3(.09,.94,1.)*exp(-d*11.)*1.6+vec3(.9,1.,1.)*ink(d,.036));
    }
    if(celebration>0.){
      float travel=length(p-vec2(5.023,4.16754))+world.y;
      float front=clamp((celebration-.08)/.9,0.,1.)*11.9-.5;
      float reveal=smoothstep(-.4,.4,front-travel);
      color=mix(color,hardware(uv,true),reveal);
      color+=vec3(.21,.74,.69)*exp(-abs(travel-front)*8.)*.68;
    }
  }
  if(isFloor){
    for(int i=0;i<20;i++){
      if(i>=playerCount)break;
      vec4 player=sampleData(i);
      vec2 aim=player.zw,side=vec2(-aim.y,aim.x);
      float d=length(p-player.xy);
      vec3 stats=sampleData(228+i).xyz;
      if(garden){
        float halo=.56+.48*min(1.,stats.y*.4);
        vec3 hue=mix(vec3(.08,.97,.89),vec3(.83,.26,1.),min(1.,stats.x*.43));
        color+=hue*(.18*exp(-d*d/(halo*halo))+.23*exp(-abs(d-.25)*13.))*(1.-min(color,vec3(1.)));
        continue;
      }
      color+=mix(powerColor(),tintFor((era+1)%6),celebration)*.36*exp(-d*d*1.7);
      float a=atan(p.y-player.y,p.x-player.x+.00001);
      color+=mix(vec3(1.,.65,.08),vec3(.21,1.,1.),step(.998,stats.z))*ink(abs(d-.46),.025)*step((a+3.14159)/6.28318,stats.z)*(1.-smoothstep(0.,.33,celebration));
      color*=1.-.62*exp(-d*d*10.);
      if(d<1.26){
        float seed=sampleData(228+i).w*4.375+.751;
        float drive=min(1.,.19+.29*stats.x+.56*stats.z);
        vec3 tint=mix(vec3(1.,.52,.085),vec3(.18,.88,1.),.5+.5*sin(seed*3.1));
        color+=sparks(p-player.xy,seed,drive,tint,.37)*(.76+.64*drive);
      }
      float marker=ink(abs(d-.36),.026);
      if(!garden){
        vec2 from=player.xy+aim*.31,tip=from+aim*1.15,head=tip-aim*.25;
        float arrow=min(lineDistance(p,from,tip),min(lineDistance(p,tip,head+side*.155),lineDistance(p,tip,head-side*.155)));
        marker+=ink(arrow,.031);
      }
      color+=vec3(.65,1.,.6)*marker;
      if(!garden&&boost>0.)color+=vec3(.69,1.,.12)*ink(abs(d-.49),.032)*step(0.,sin(atan(aim.x,aim.y)+atan(p.y-player.y,p.x-player.x+.001)*12.-t*9.));
    }
  }else{
    float edge=min(abs(world.y),abs(wallHeight-world.y));
    if(!garden)color*=.75+.25*smoothstep(0.,.16,edge);
    if(!garden)color+=mix(powerColor(),tintFor((era+1)%6),celebration)*.45*ink(edge,.011);
    if(!garden)for(int i=0;i<20;i++){
      if(i>=playerCount)break;
      float d=length(p-sampleData(i).xy);
      color+=mix(powerColor(),tintFor((era+1)%6),celebration)*exp(-d*.92-world.y*.82)*(.22+.52*color);
    }
  }
  if(garden){
    // Compress bright highlights together so saturated flowers retain hue.
    float peak=max(color.r,max(color.g,color.b));
    if(peak>.72)color*=(.72+.28*(1.-exp(-3.57*(peak-.72))))/peak;
  }
  color=pow(max(color,vec3(0.)),vec3(1.045));
  result=vec4(clamp(color,0.,1.),opacity);
}
