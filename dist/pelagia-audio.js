// Stereo hydrophone bed, pitched air releases and passing low swells.
// Use one bounded noise buffer and two buses into the gallery compressor.
export function waterAudio(ctx,music,fx){
  const bed=ctx.createGain(),events=ctx.createGain();
  bed.connect(music);events.connect(fx);
  bed.gain.value=events.gain.value=0;
  const noise=ctx.createBuffer(1,ctx.sampleRate*6,ctx.sampleRate);
  const pcm=noise.getChannelData(0);
  for(let i=0;i<pcm.length;i++)pcm[i]=2*Math.random()-1;
  let on=false,phrase=0,next=0;
  const currents=[];
  const panAt=x=>Math.max(-.96,Math.min(.96,(x-5)*.18));
  function contour(src,dest,start,duration,attack,volume,pan,endPan=pan){
    const level=ctx.createGain(),stereo=ctx.createStereoPanner();
    level.gain.setValueAtTime(.00001,start);
    level.gain.exponentialRampToValueAtTime(volume,start+attack);
    level.gain.exponentialRampToValueAtTime(.00001,start+duration);
    stereo.pan.setValueAtTime(pan,start);
    stereo.pan.linearRampToValueAtTime(endPan,start+duration);
    src.connect(level);level.connect(stereo);stereo.connect(dest);
  }
  function note(dest,start,hz,end,duration,attack,volume,pan,drift=pan){
    const osc=ctx.createOscillator();
    osc.frequency.setValueAtTime(hz,start);osc.frequency.exponentialRampToValueAtTime(end,start+duration);
    contour(osc,dest,start,duration,attack,volume,pan,drift);
    osc.start(start);osc.stop(start+duration+.03);
  }
  function wash(start,freq,pan,duration,volume){
    const src=ctx.createBufferSource(),band=ctx.createBiquadFilter();
    src.buffer=noise;src.loop=true;src.connect(band);band.type='bandpass';
    band.frequency.setValueAtTime(freq,start);
    band.frequency.exponentialRampToValueAtTime(freq*.26,start+duration);
    band.Q.value=1.35;
    contour(band,events,start,duration,duration*.39,volume,pan,-pan);
    src.start(start,Math.random()*5);src.stop(start+duration);
  }
  function select(value){
    if(value===on)return;
    on=value;
    const now=ctx.currentTime;
    next=now+.045;
    for(const bus of [bed,events])bus.gain.setTargetAtTime(on?1:0,now,.12);
    if(!on){
      for(const v of currents)v.src.stop(now+.62);
      currents.length=0;
      return;
    }
    for(const side of [-1,1]){
      const src=ctx.createBufferSource(),band=ctx.createBiquadFilter(),level=ctx.createGain(),stereo=ctx.createStereoPanner();
      src.buffer=noise;src.loop=true;src.playbackRate.value=side<0?.69:.81;
      band.type='bandpass';band.frequency.value=173;band.Q.value=.73;level.gain.value=.39;
      stereo.pan.value=side*.77;
      src.connect(band);band.connect(level);level.connect(stereo);stereo.connect(bed);
      src.start(now,side+1.3);currents.push({src,band,level,side});
    }
  }
  function score(){
    const now=ctx.currentTime;
    if(!on||now+.15<next)return;
    next=Math.max(now+.035,next);
    const base=[73.416,55,65.406,48.999][phrase%4];
    for(const [i,k] of [1,1.5,2.003,3.002,4.495].entries()){
      const pan=Math.sin(phrase+i*2)*.78;
      note(bed,next+.21*i,base*k,base*k*(i%2?.991:1.006),11.5,3.7,.148/(1+i*.57),pan,-pan);
    }
    next+=5.75;phrase++;
  }
  function follow(tide){
    if(!on)return;
    const [x,y,z]=tide.rays[0].p;
    const near=1/(1+.07*((x-5)**2+(z-3.5)**2));
    for(const {band,level,side} of currents){
      const weight=near*(1+.67*side*panAt(x));
      band.frequency.setTargetAtTime(134+weight*341+37*Math.sin(ctx.currentTime*.27+side),ctx.currentTime,.19);
      level.gain.setTargetAtTime(.34+.29*weight,ctx.currentTime,.21);
    }
  }
  function cue(kind,[x,z],group){
    const t=ctx.currentTime+.014,pan=panAt(x),depth=1-.042*z;
    if(kind==='rush'||kind==='shoal'){
      const rush=kind==='rush';
      if(rush)wash(t,1270,pan,1.46,.18);
      for(let j=0;j<(rush?8:4);j++){
        const hz=depth*[587.33,739.99,880,1108.73,1318.51][j%5];
        note(events,t+.043*j+.034*Math.random(),hz*.64,hz*1.16,.18+.08*Math.random(),.016,.042,pan);
      }
    }
    if(kind==='flush')wash(t,1550,pan,.9,.2);
    if(kind==='knock'||kind==='clunk'){
      const open=kind==='knock';
      note(events,t,open?178:120,49,.39,.008,.21,pan);
      note(events,t+.038,open?430:270,open?325:150,.24,.01,.061,pan);
      if(open)for(let i=0;i<9;i++)note(events,t+.09*i,255+i*27,430+i*68,.17,.028,.031,pan);
    }
    if(kind==='pearl'){
      note(events,t,880,880,1.78,.023,.054,pan);
      note(events,t+.09,1317.4,1318.5,2.1,.055,.035,pan);
      note(events,t+.17,1760,1760,1.67,.06,.017,pan);
    }
    if(kind==='call'){
      const chord=group>1?[146.83,220,293.66,369.99,440,659.25]:[146.83,220,440];
      chord.forEach((hz,i)=>note(events,t+.175*i,hz*.97,hz,3.86,.39,.077,pan,-pan));
    }
    if(kind==='dive'){
      wash(t,385,pan,5.7,.58);
      note(events,t,86,45,5.5,2.03,.27,pan,-pan);
      note(events,t+.32,220,146.83,4.2,1.4,.078,-pan,pan);
    }
  }
  return {score,select,follow,cue};
}
