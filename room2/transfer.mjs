import {randomBytes} from 'node:crypto';
import {setTimeout as pause} from 'node:timers/promises';
import {client,encode,version} from './school-link.mjs';
import {design,bytes} from './dist/school-design.js';
export function station(config,codec={version,design,size:()=>bytes}){
  const {call}=client(config);
  async function status(){
    const probe=await call('status');
    if(probe.version!==codec.version)throw Error('Update both applications');
    return probe;
  }
  async function release({style,pixels},alive=()=>true){
    if(pixels.byteLength!==codec.size(style.species))throw Error('Paint dimensions');
    const id=randomBytes(16).toString('hex');
    // A cold renderer can still be warming up when the last poll said Ready.
    // Re-check briefly before changing anything on the receiver.
    let probe=await status();
    const until=Date.now()+3500;
    while(probe.mode==='Waiting for Pelagia'&&alive()&&Date.now()<until){
      await pause(180);probe=await status();
    }
    if(!alive())throw Error('Waiting for projector');
    if(probe.mode!=='Ready'||probe.rtt>650)throw Error('Room 3 is busy');
    await call('prepare',encode(id,codec.design(style),Buffer.from(pixels),codec.version),5500);
    let deadline=Date.now()+13000,committing=false,offset=probe.offset;
    while(Date.now()<deadline){
      if(!committing&&!alive())throw Error('Waiting for projector');
      let packet;
      try{
        packet=await call((committing?'commit/':'check/')+id,undefined,1200);
      }catch(e){
        if(!committing||e.message==='Release expired')throw e;
        await pause(100);continue;
      }
      if(packet.phase==='scheduled'){
        const start=Math.round(packet.start-offset);
        if(Date.now()>start+packet.plan.reset*1000)throw Error('Late confirmation');
        return {type:'release',start,plan:packet.plan};
      }
      if(packet.phase==='ready'&&!committing){
        const clock=await status();
        if(clock.rtt>650||!alive())throw Error('Check connection');
        offset=clock.offset;committing=true;deadline=Date.now()+9000;continue;
      }
      await pause(80);
    }
    throw Error('Timed out waiting for Pelagia');
  }
  return {status,release};
}
