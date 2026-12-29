// Report measured time, not estimates from frame rate. CPU phases accumulate
// across substeps in a callback; GPU timings come from asynchronous queries.
export function timings(clock=()=>performance.now()){
  let start=clock(),stats={};
  return {
    now:clock,
    add(key,ms){
      const s=stats[key]??={sum:0,peak:0,n:0,frame:0,dirty:false};
      s.frame+=Math.max(0,ms);s.dirty=true;
    },
    end(key,at){this.add(key,clock()-at);},
    frame(){
      for(const key in stats){
        const s=stats[key];
        if(!s.dirty)continue;
        s.sum+=s.frame;s.peak=Math.max(s.peak,s.frame);s.n++;
        s.frame=0;s.dirty=false;
      }
    },
    report(now=clock(),force=false){
      const elapsed=now-start;
      if(!force&&elapsed<1000)return;
      const result={elapsed,rows:Object.fromEntries(Object.entries(stats).map(([key,s])=>
        [key,{avg:s.sum/s.n,peak:s.peak,n:s.n}]))};
      stats={};start=now;return result;
    }
  };
}

export function gpuTimings(gl,record,clock=()=>performance.now(),enabled=true){
  const ext=enabled&&gl.getExtension('EXT_disjoint_timer_query_webgl2');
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
    get state(){return !enabled?'off':!ext?'unsupported':disjoint?'disjoint':last==null||clock()-last>3000?'waiting':'ready';},
    poll(){
      if(!ext||(!pending.length&&!disjoint)||clock()<nextPoll)return;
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
        for(const {key,query,phase} of b){
          const ms=gl.getQueryParameter(query,gl.QUERY_RESULT)/1e6;
          gl.deleteQuery(query);
          if(!Number.isFinite(ms)||ms<0)continue;
          sums[key]=(sums[key]??0)+ms;total+=ms;
          if(phase)sums[phase]=(sums[phase]??0)+ms;
        }
        if(Object.keys(sums).length){record({...sums,gpuTotal:total});last=clock();}
      }
    },
    frame(){
      batch=ext&&!disjoint&&pending.length<4&&clock()>=next?[]:null;
      if(batch)next=clock()+180;
    },
    begin(key,phase){
      if(!batch)return;
      const query=gl.createQuery();
      if(!query)return;
      gl.beginQuery(ext.TIME_ELAPSED_EXT,query);
      active={query,key,phase};
    },
    end(){
      if(!active)return;
      gl.endQuery(ext.TIME_ELAPSED_EXT);
      batch.push(active);active=null;
    },
    finish(){this.end();if(batch?.length)pending.push(batch);batch=null;}
  };
}

// A timeout means "not observed yet". Never wait synchronously. Keep
// outstanding work bounded even when a driver stops retiring commands.
export function atlasQueue(gl,profile,limit){
  const fences=new Array(limit);
  let head=0,size=0;
  return {
    ready(){
      while(size){
        const sync=fences[head],state=gl.clientWaitSync(sync,0,0);
        if(state===gl.TIMEOUT_EXPIRED){profile?.busy();break;}
        gl.deleteSync(sync);
        head=(head+1)%limit;size--;
        profile?.completed(state!==gl.WAIT_FAILED);
      }
      if(size<limit)return true;
      profile?.skipped();return false;
    },
    submit(){
      const sync=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0);
      gl.flush();
      if(sync){fences[(head+size)%limit]=sync;size++;}
      profile?.submitted(!!sync);
    }
  };
}

export function atlasProfiler(gl,clock=()=>performance.now(),detail=false,sampleGpu=true){
  const cpu=timings(clock),gpu=timings(clock);
  const timer=gpuTimings(gl,rows=>{
    for(const key in rows)gpu.add(key,rows[key]);
    if(detail)gpuTimes.push(rows.gpuTotal);
    gpu.frame();
  },clock,sampleGpu);
  let lastReport,lastFrame,lastSubmit,callbacks=0,submitted=0,completed=0,skipped=0,busy=0,failed=0;
  const pending=[],intervals=[],work=[],gpuTimes=[];
  const draws=detail?{calls:0,fish:0,possible:0,instanced:0,triangles:0,transparent:0,resolves:0,bytes:0}:null;
  function p95(a){a.sort((x,y)=>x-y);const v=a[Math.ceil(.95*a.length)-1];a.length=0;return v;}
  return {
    cpu,timer,detail,draws,
    start(now){
      callbacks++;
      if(lastFrame!=null){
        cpu.add('callbackInterval',now-lastFrame);
        if(detail)intervals.push(now-lastFrame);
      }
      lastFrame=now;
      timer.poll();
    },
    submitted(ok=true){
      const now=clock();
      if(lastSubmit!=null)cpu.add('submitInterval',now-lastSubmit);
      lastSubmit=now;submitted++;
      if(ok)pending.push(now);else failed++;
    },
    completed(ok=true){
      const start=pending.shift();
      if(!ok){failed++;return;}
      completed++;
      if(start!=null)cpu.add('fenceLatency',clock()-start);
    },
    busy(){busy++;},
    skipped(){skipped++;},
    finish(extra,spent){
      if(detail&&spent!=null)work.push(spent);
      cpu.frame();
      const now=clock(),c=cpu.report(now);
      if(c){
        const g=gpu.report(now,true),hz=1000/c.elapsed;
        lastReport={...extra,callbackFps:callbacks*hz,atlasFps:completed*hz,submitFps:submitted*hz,
          busyPercent:100*busy/callbacks,skippedPercent:100*skipped/callbacks,pending:pending.length,failed,
          cpu:c.rows,gpu:g?.rows??{},gpuState:timer.state};
        if(detail){
          lastReport.p95={interval:p95(intervals),cpu:p95(work),gpu:p95(gpuTimes)};
          lastReport.draws={};
          for(const k in draws){
            if(submitted)lastReport.draws[k]=Math.round(draws[k]/submitted);
            draws[k]=0;
          }
        }
        callbacks=completed=submitted=skipped=busy=failed=0;
      }
      return lastReport;
    }
  };
}

// One row per second, including periods with no EventSource or operator.
// The clean mode never touches the atlas or schedules its own callbacks.
export function localHistory(hud){
  const entries=[],lines=[];
  const headline='UTC,link,visibility,game,visitors,queue,raf/s,submit/s,fence/s,busy%,skip%,p95 interval,cpu,p95 cpu,sim,schools,render,gpu,p95 gpu,draws,view fish,msaa,native,raf delay,submit interval,fence ms,coffer,relay,opaque,fish,alpha,resolve,post,shadows,composite,triangles,bytes,peak callback interval,peak submit interval,peak cpu,peak render,peak relay,peak fence ms';
  const fmt=n=>Number.isFinite(n)?n.toFixed(2):'-';
  const recent=()=>[headline,...lines].join('\n');
  window.ctgPerformance=()=>JSON.stringify(entries);
  let overlay;
  if(hud){
    overlay=document.createElement('pre');
    overlay.style.cssText='position:fixed;top:0;left:0;margin:0;padding:16px;background:#001820ee;color:white;font:26px/1.35 monospace;pointer-events:none';
    document.body.append(overlay);
  }
  return p=>{
    const {cpu:c,gpu:g,p95={},draws:d={}}=p;
    p.utc=new Date().toISOString();
    const rates=[p.callbackFps,p.submitFps,p.atlasFps,p.busyPercent,p.skippedPercent];
    const row=[p.utc,p.connection,p.visibility,p.game,p.visitors,p.queue,
      ...[...rates,p95.interval,c.callbackWork?.avg,p95.cpu,c.simulation?.avg,c.schools?.avg,
         c.renderSubmit?.avg,g.gpuTotal?.avg,p95.gpu].map(fmt),d.calls,d.fish,p.msaa,p.native,
      ...[c.rafDelay,c.submitInterval,c.fenceLatency,c.cofferMesh,c.relay,g.gpuOpaque,g.gpuFish,
        g.gpuAlpha,g.gpuResolve,g.gpuPost,g.gpuShadows,g.gpuComposite].map(v=>fmt(v?.avg)),d.triangles,d.bytes,
      ...[c.callbackInterval,c.submitInterval,c.callbackWork,c.renderSubmit,c.relay,c.fenceLatency].map(v=>fmt(v?.peak))].join(',');
    lines.push(row);entries.push(p);
    if(lines.length>120){lines.shift();entries.shift();}
    if(overlay)overlay.textContent=[
      [p.game,p.connection,p.visibility,p.visitors+' visitors','queue '+p.queue].join('  '),
      'RAF / submitted / fences per s   '+rates.slice(0,3).map(fmt).join('  '),
      'Busy / skipped %   '+rates.slice(3).map(fmt).join('  '),
      'CPU / GPU ms   '+fmt(c.callbackWork?.avg)+' / '+fmt(g.gpuTotal?.avg)+'   p95 '+fmt(p95.cpu)+' / '+fmt(p95.gpu),
      'Simulation / schools ms   '+fmt(c.simulation?.avg)+' / '+fmt(c.schools?.avg),
      'Draws '+(d.calls??'-')+'   fish instances '+(d.fish??'-')+' / '+(d.possible??'-'),
      'RAF interval ms   '+entries.slice(-10).map(v=>fmt(v.cpu.callbackInterval?.avg)).join(' ')
    ].join('\n');
    return recent();
  };
}
