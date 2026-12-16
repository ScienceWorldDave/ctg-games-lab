import {waterAudio} from './pelagia-audio.js';
import {forestAudio} from './grove-audio.js';
// Original adaptive score and event voices. Schedule on the audio clock.
export function soundEngine(settings){
  let ocean,sea=false,grove, ctx, music, fx, timer, next=0, beat=0, active=false, paused=false, garden=false;
  let voiceCount=0, lastSplat=-1;
  function setup(){
    ctx=new AudioContext();
    music=ctx.createGain();fx=ctx.createGain();
    const master=ctx.createDynamicsCompressor();
    master.threshold.value=-16;master.ratio.value=6;master.attack.value=.003;
    master.connect(ctx.destination);
    music.connect(master);fx.connect(master);
    const delay=ctx.createDelay(),feedback=ctx.createGain(),filter=ctx.createBiquadFilter();
    delay.delayTime.value=.32;feedback.gain.value=.23;filter.frequency.value=2600;
    music.connect(delay);fx.connect(delay);delay.connect(filter);filter.connect(feedback);
    feedback.connect(delay);feedback.connect(master);
    if(garden||sea)selectSoundscape();
    volumes();
  }
  function selectSoundscape(){
    if(!ctx)return;
    if(garden&&!grove)grove=forestAudio(ctx,music,fx);
    grove?.select(garden);
    if(sea&&!ocean)ocean=waterAudio(ctx,music,fx);
    ocean?.select(sea);
    next=ctx.currentTime+.035;
  }
  function volumes(){
    if(!ctx)return;
    music.gain.setTargetAtTime(settings.music/100,ctx.currentTime,.05);
    fx.gain.setTargetAtTime(settings.sfx/100,ctx.currentTime,.05);
  }
  function voice(bus,freq,end,time,duration,volume,shape='sine',pan=0,attack=.008){
    if(voiceCount>100)return;
    const osc=ctx.createOscillator(), gain=ctx.createGain(), space=ctx.createStereoPanner();
    voiceCount++;osc.onended=()=>voiceCount--;
    osc.type=shape;osc.frequency.setValueAtTime(freq,time);
    osc.frequency.exponentialRampToValueAtTime(end,time+duration);
    space.pan.value=pan;
    gain.gain.setValueAtTime(.0001,time);
    gain.gain.exponentialRampToValueAtTime(volume,time+attack);
    gain.gain.exponentialRampToValueAtTime(.0001,time+duration);
    osc.connect(gain);gain.connect(space);space.connect(bus);
    osc.start(time);osc.stop(time+duration+.03);
  }
  function score(){
    if(!active||paused||ctx.state!=='running')return;
    if(sea){ocean.score();return;}
    if(garden){grove.score();return;}
    if(next<ctx.currentTime)next=ctx.currentTime+.025;
    while(next<ctx.currentTime+.18){
      const index=beat%16,bar=Math.floor(beat/16)%4;
      const root=[110,82.41,98,73.42][bar];
      const tones=[1,1.5,2,2.3784];
      if(index===0){
        tones.forEach((ratio,i)=>{
          const f=root*ratio;
          voice(music,f,f*1.004,next,5.4,.095,'sine',i*.39-.55,.68);
          voice(music,f*2,f*1.993,next,4.6,.026,'triangle',.55-i*.33,.85);
        });
      }
      if(index%4===0)voice(music,100,43,next,.32,.17);
      if(index%2===0){
        const note=root*tones[[0,1,2,1,3,1,2,3][index/2]]*4;
        voice(music,note,note*.999,next,1.15,.063,'sine',Math.sin(beat*.84)*.62,.026);
        voice(music,note*2.01,note*2,next,.32,.022,'sine',-.24);
      }
      if(index%4===2)voice(music,1780,720,next,.074,.021,'triangle',.3);
      beat++;next+=.21;
    }
  }
  async function enable(on){
    if(on&&!ctx)setup();
    active=on;
    if(!ctx)return;
    clearInterval(timer);
    if(active&&!paused){
      await ctx.resume();
      next=ctx.currentTime+.035;
      score();timer=setInterval(score,80);
    }else await ctx.suspend();
  }
  function cue(type,point=[5,4],chain=0){
    if(!active||paused||!ctx||ctx.state!=='running')return;
    if(sea){ocean.cue(type,point,chain);return;}
    const now=ctx.currentTime, pan=Math.max(-.9,Math.min(.9,(point[0]-5)/6));
    const tone=(a,b,d,v,delay=0,shape='sine')=>voice(fx,a,b,now+delay,d,v,shape,pan);
    const notes=(list,spacing=.1,vol=.14)=>list.forEach((f,i)=>tone(f,f*1.002,.95,vol,i*spacing));
    switch(type){
      case 'laser':tone(1150,145,.28,.12,0,'triangle');tone(1940,520,.16,.055);break;
      case 'impact':tone(172,72,.14,.13);tone(870,490,.08,.04);break;
      case 'exit':tone(330,106,.45,.075);break;

      case 'freeze':notes([880,1318.5,1760,2217.46],.09);tone(140,660,1.4,.11);break;
      case 'thaw':notes([1318.5,880,659.25],.08);break;
      case 'nuke':tone(180,28,1.85,.52);tone(470,39,.96,.22,0,'triangle');notes([440,659,880,1318],.055);break;
      case 'clear':notes([220,330,440,554.37,659.25,880,1108.73,1318.51],.13,.25);notes([440,554.37,659.25,880],.008,.17);break;
      case 'level':notes([330,440,660],.13);break;
      case 'splat':
        if(now-lastSplat>.055){
          tone(395,48,.22,.21,0,'triangle');tone(240,630,.10,.09,.045);tone(648,142,.21,.08,.095);
          lastSplat=now;
        }
        break;
      case 'heartwood':
        notes([130.81,196,261.63,329.63,392,493.88,587.33,783.99,987.77,1174.66],.24,.17);
        tone(65.41,130.81,3.8,.24);
        tone(1567.98,1567.98,3.9,.08,2.45);
        break;
      case 'jump':grove?.jump(pan);break;
      case 'spray':{
        const count=ctx.sampleRate*1.5|0,buffer=ctx.createBuffer(1,count,ctx.sampleRate),samples=buffer.getChannelData(0);
        for(let j=0;j<count;j++)samples[j]=(Math.random()-.5)*.15*Math.sin(Math.PI*j/count)**3;
        const noise=ctx.createBufferSource(),band=ctx.createBiquadFilter(),pos=ctx.createStereoPanner();
        pos.pan.value=pan;band.type='bandpass';band.frequency.setValueAtTime(480,now);band.frequency.exponentialRampToValueAtTime(4400,now+1.3);
        noise.buffer=buffer;noise.connect(band);band.connect(pos);pos.connect(fx);noise.start();break;
      }
      case 'boost':notes([330,494,659,988],.05);break;
      case 'burst':tone(840,170,.105,.08,0,'triangle');break;
      case 'switch':if(!garden)notes([330,494,660],.065);break;
      case 'select':tone(660,880,.085,.075);break;
    }
  }
  return {enable,volumes,cue,follow(trees){if(active&&garden&&!paused)grove?.follow(trees);},get active(){return active;},
    followWater(tide){if(sea&&active&&!paused)ocean?.follow(tide);},
    setGame(value,water=false){sea=water;garden=value;beat=0;selectSoundscape();cue('switch');},
    pause(value){paused=value;return enable(active);}};
}
