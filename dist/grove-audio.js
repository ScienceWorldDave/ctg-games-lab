// Tuned to D major pentatonic. Partial tuples are ratio, level and decay in seconds.
// Each tree has a distinct attack, overtone envelope and phrase in half-second beats.
const voices=[
  ['Harp',.006,[[1,1,.87],[2,.44,.44],[3.004,.22,.37],[4,.12,.18],[5.02,.065,.11]],[[0,62],[.45,69],[.9,74],[1.5,78],[2.4,81]]],
  ['Bowed strings',.65,[[1,1,1.25],[1.004,.57,1.2],[2,.28,1],[3,.2,.95],[4,.08,.88],[5,.057,.8],[6,.036,.75]],[[0,57],[1,64],[3,69]]],
  ['Handpan',.009,[[1,1,.68],[2.002,.73,.49],[3.01,.47,.26],[4.85,.095,.085],[6.3,.05,.036]],[[0,59],[1,66],[1.5,71],[3,62]]],
  ['Distant horns',.47,[[1,.74,1.07],[2,.85,1.25],[3,.5,.79],[4,.23,.54],[5,.12,.4],[6,.07,.32]],[[0,50],[.2,57],[3,62]]],
  ['Pan flute',.083,[[1,1,.6],[2,.17,.4],[3,.073,.33],[4,.035,.25]],[[0,76],[1,74],[2.5,69]]],
  ['Wood and skin',.003,[[1,1,.145],[1.52,.36,.07],[2.14,.19,.064],[3.45,.21,.025]],[[0,50],[.75,62],[1.5,57],[2.5,50],[2.75,62],[3.5,57]]],
  ['Celesta',.004,[[1,1,.8],[2,.21,.43],[3.98,.18,.25],[5.4,.05,.14]],[[0,78],[.5,81],[1.5,86],[3,83]]],
  ['Bass marimba',.007,[[1,1,.44],[4,.54,.125],[9.8,.09,.05]],[[0,45],[1.5,52],[2,57],[3.5,59]]],
  ['Singing bowl',.17,[[1,.75,1.58],[1.003,.45,1.34],[2.01,.28,1.1],[2.995,.35,.91],[5.07,.068,.44]],[[0,64],[2.5,71]]],
  ['Reed choir',.32,[[1,1,1.04],[1.993,.33,.92],[2,.39,.81],[3,.11,.77],[4,.03,.6]],[[0,66],[.5,69],[2,74],[3,78]]]
];
const pitch=n=>440*2**((n-69)/12);
const tau=Math.PI*2;
const chords=[[50,57,64],[47,54,62],[50,57,66],[45,52,62]];
export function forestAudio(ctx,music,fx){
  const gain=(level,bus)=>{
    const node=ctx.createGain();node.gain.value=level;node.connect(bus);return node;
  };
  const bed=gain(0,music),trees=gain(0,fx);
  const reverb=ctx.createConvolver(),ir=ctx.createBuffer(2,Math.ceil(ctx.sampleRate*3.8),ctx.sampleRate);
  for(let c=0;c<2;c++){
    const samples=ir.getChannelData(c);
    let air=0;
    for(let i=0;i<samples.length;i++){
      const t=i/ctx.sampleRate;
      air=.69*air+.31*(Math.random()*2-1);
      samples[i]=t<.042?0:air*Math.exp(-t*1.9);
    }
  }
  reverb.buffer=ir;reverb.connect(trees);
  const send=gain(.46,reverb),far=gain(.95,reverb);
  const dry=gain(.88,trees),distant=gain(.48,trees);
  // Render each instrument once. Pitch and spatial position vary per note.
  function render(index){
    const [,attack,partials,phrase]=voices[index],base=phrase[0][1],hz=pitch(base);
    const rate=24000,length=Math.ceil(rate*(attack+Math.max(...partials.map(p=>p[2]))*4.6));
    const buffer=ctx.createBuffer(1,length,rate),out=buffer.getChannelData(0);
    let phase=0;
    for(let i=0;i<length;i++){
      const t=i/rate;
      let detune=0;
      if(index===5)detune=.53*Math.exp(-t*39);
      if(index===4||index===3)detune=-.024*Math.exp(-t*24);
      if(index===1||index===4||index===9)detune+=.003*Math.sin(tau*4.9*t)*Math.min(1,t*3);
      phase+=tau*hz*(1+detune)/rate;
      let sample=0;
      for(const [ratio,amp,decay] of partials)sample+=Math.sin(phase*ratio)*amp*Math.exp(-Math.max(0,t-attack)/decay);
      out[i]=sample*Math.sin(Math.min(1,t/attack)*Math.PI*.5)*Math.min(1,(length-i)/900)*.38;
    }
    return {buffer,base};
  }
  const samples=voices.map((_,i)=>render(i));
  // A soft two-syllable bird call, with a rising whistle and a shorter reply.
  const bird=ctx.createBuffer(1,14400,24000),song=bird.getChannelData(0);
  let phase=0;
  for(let j=0;j<song.length;j++){
    const t=j/24000,reply=t>.34,u=reply?(t-.34)/.19:t/.26;
    if(u>1)continue;
    const hz=(reply?2340-630*u:1420+790*u)+95*Math.sin(tau*(u*1.4+u*u));
    phase+=tau*hz/24000;
    song[j]=(.29*Math.sin(phase)+.027*Math.sin(2*phase))*Math.sin(Math.PI*u)**2;
  }
  samples.push({buffer:bird,base:90});
  function strike(index,note,when,pan,level,bus){
    const node=ctx.createBufferSource(),pos=ctx.createStereoPanner(),amp=ctx.createGain();
    node.buffer=samples[index].buffer;
    node.playbackRate.value=pitch(note)/pitch(samples[index].base);
    pos.pan.value=pan;amp.gain.value=level;
    node.connect(amp);amp.connect(pos);
    pos.connect(bus);
    node.start(when);return node;
  }
  let start=0,next=0,bar=0,nextBird=0;
  // Separate amplitude envelopes before the shared acoustic space.
  const layers=[0,2,3,4,6,7,8,5].map(i=>{
    const level=gain(0,i===3?distant:dry);
    level.connect(i===3?far:send);
    return {instrument:i,level,value:0,due:0,playing:new Set(),pan:0};
  });
  function release(layer){
    layer.value=0;layer.due=0;
    layer.level.gain.setTargetAtTime(0,ctx.currentTime,.012);
    for(const node of layer.playing)node.stop(ctx.currentTime+.045);
    layer.playing.clear();
  }
  return {
    select(on){
      const now=ctx.currentTime;
      for(const bus of [bed,trees])bus.gain.setTargetAtTime(on?1:0,now,on?.28:.08);
      start=now;next=now+.04;nextBird=now+1.5;bar=0;layers.forEach(release);
    },
    jump(pan){
      const now=ctx.currentTime;
      for(const [i,note] of [69,74,81].entries())
        strike(0,note,now+.012+i*.135,pan,.115-i*.019,dry);
    },
    follow(cedars){
      for(const [i,layer] of layers.entries()){
        const {charge,p}=cedars[i];
        if(layer.value===charge)continue;
        if(!charge){release(layer);continue;}
        if(!layer.value)layer.due=ctx.currentTime+.015;
        layer.pan=Math.max(-.84,Math.min(.84,(p[0]-5)/5));
        layer.value=charge;
        layer.level.gain.setTargetAtTime(charge,ctx.currentTime,.024);
      }
    },
    score(){
      const now=ctx.currentTime;
      const count=layers.filter(layer=>layer.value>0).length;
      layers.forEach((layer,index)=>{
        const i=layer.instrument;
        if(!layer.value||layer.due>now+.07)return;
        const onset=Math.max(now+.005,layer.due);
        const grid=start+Math.ceil((onset-start)*8)/8;
        const level=(i===5?.39:.28)/Math.sqrt(.78+.22*count);
        function play(voice,note,when,volume){
          const src=strike(voice,note,when,layer.pan,volume,layer.level);
          layer.playing.add(src);
          src.onended=()=>layer.playing.delete(src);
        }
        for(const [j,[beat,note]] of voices[i][3].entries())
          play(i,note,beat?grid+beat*.5:onset,level*(1-j*.075));
        // Double a note from the sounding drone chord with a bowed swell.
        const harmony=chords[(bar+(onset<next?3:0))%4];
        play(1,harmony[index%3]+(index%2?0:12),onset+.09,level*.58);
        layer.due=grid+[3,4,3,5,3,2.5,3.5,3,4.5,4][i];
      });
      if(now>=nextBird){
        const active=layers.filter(l=>l.value>.25);
        if(active.length){
          const tree=active[Math.floor(Math.random()*active.length)];
          strike(samples.length-1,86+Math.random()*6,now+.02,tree.pan,.105,tree.level);
          nextBird=now+7+Math.random()*11;
        }
      }
      if(next>ctx.currentTime+.18)return;
      if(next<ctx.currentTime)next=ctx.currentTime+.025;
      // Overlapping bowed fifths with sparse, soft harp answers.
      const chord=chords[bar%4];
      chord.forEach((n,j)=>strike(j===1?9:1,n,next+j*.42,j*.45-.45,.095,bed));
      const phrase=[[69,74,76],[71,66,62],[66,69,78],[76,74,69]][bar%4];
      phrase.forEach((n,j)=>strike(0,n,next+1.45+j*.84,Math.cos(bar+j)*.48,.059-j*.009,bed));
      next+=4.8;bar++;
    }
  };
}
