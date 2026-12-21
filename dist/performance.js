// Report measured time, not estimates from frame rate. CPU phases accumulate
// across substeps in a callback; GPU timings come from asynchronous queries.
export function timings(clock=()=>performance.now()){
  let start=clock(),sample={},stats={};
  return {
    now:clock,
    add(key,ms){sample[key]=(sample[key]??0)+Math.max(0,ms);},
    end(key,at){this.add(key,clock()-at);},
    frame(){
      for(const [key,ms] of Object.entries(sample)){
        const s=stats[key]??={sum:0,peak:0,n:0};
        s.sum+=ms;s.peak=Math.max(s.peak,ms);s.n++;
      }
      sample={};
    },
    report(){
      const elapsed=clock()-start;
      if(elapsed<1000)return;
      const result={elapsed,rows:Object.fromEntries(Object.entries(stats).map(([key,s])=>
        [key,{avg:s.sum/s.n,peak:s.peak,n:s.n}]))};
      stats={};start=clock();return result;
    }
  };
}

export function gpuTimings(gl,record,clock=()=>performance.now()){
  const ext=gl.getExtension('EXT_disjoint_timer_query_webgl2');
  // Never block for a timer result. Bound the number of outstanding queries
  // even when CEF/the graphics driver delays availability.
  const pending=[];
  let active=null,batch=null,next=0,last=null,disjoint=false,nextPoll=0;
  const discard=()=>{
    for(const b of pending)for(const {query} of b)gl.deleteQuery(query);
    pending.length=0;
  };
  return {
    get supported(){return !!ext;},
    get state(){return !ext?'unsupported':disjoint?'disjoint':last==null||clock()-last>3000?'waiting':'ready';},
    poll(){
      if(!ext||clock()<nextPoll)return;
      nextPoll=clock()+100;
      if(gl.getParameter(ext.GPU_DISJOINT_EXT)){
        discard();disjoint=true;last=null;return;
      }
      disjoint=false;
      while(pending.length){
        const b=pending[0];
        if(!b.every(({query})=>gl.getQueryParameter(query,gl.QUERY_RESULT_AVAILABLE)))break;
        pending.shift();
        const sums={};let total=0;
        for(const {key,query} of b){
          const ms=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
          gl.deleteQuery(query);
          if(!Number.isFinite(ms)||ms<0)continue;
          sums[key]=(sums[key]??0)+ms;total+=ms;
        }
        if(Object.keys(sums).length){record({...sums,gpuTotal:total});last=clock();}
      }
    },
    frame(){
      batch=ext&&!disjoint&&pending.length<4&&clock()>=next?[]:null;
      if(batch)next=clock()+180;
    },
    begin(key){
      if(!batch)return;
      const query=gl.createQuery();
      if(!query)return;
      gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
      active={query,key};
    },
    end(){
      if(!active)return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      batch.push(active);active=null;
    },
    finish(){this.end();if(batch?.length)pending.push(batch);batch=null;}
  };
}

// Rendering can run less often than simulation. Keep both denominators,
// plus fence wait duration and skipped callbacks, visible in the report.
export function atlasProfiler(gl,clock=()=>performance.now()){
  const cpu=timings(clock),gpu=timings(clock);
  const timer=gpuTimings(gl,rows=>{
    for(const [key,ms] of Object.entries(rows))gpu.add(key,ms);
    gpu.frame();
  },clock);
  let lastReport,lastFrame,submitted,callbacks=0,completed=0,skipped=0;
  return {
    cpu,timer,
    start(now){
      callbacks++;
      if(lastFrame!=null)cpu.add('callbackInterval',now-lastFrame);
      lastFrame=now;
      timer.poll();
    },
    submitted(){submitted=clock();},
    completed(){
      completed++;
      if(submitted!=null)cpu.add('fenceLatency',clock()-submitted);
      submitted=null;
    },
    skipped(){skipped++;},
    finish(extra){
      cpu.frame();
      const c=cpu.report(),g=gpu.report();
      if(c){
        lastReport={...extra,callbackFps:callbacks*1000/c.elapsed,atlasFps:completed*1000/c.elapsed,
          skippedPercent:callbacks?100*skipped/callbacks:0,cpu:c.rows,gpu:g?.rows??{},gpuState:timer.state};
        callbacks=completed=skipped=0;
      }
      return lastReport;
    }
  };
}
