import assert from 'node:assert/strict';
import {localHistory,atlasQueue,atlasProfiler,gpuTimings,timings} from '../dist/performance.js';
import {pelagia} from '../dist/pelagia.js';
import {parseGallery} from '../dist/game.js';
import {readFileSync} from 'node:fs';

let t=0;
const clock=()=>t;
const cpu=timings(clock);
cpu.add('guide',2);cpu.add('guide',3);cpu.frame();
cpu.add('guide',1);cpu.frame();t=1000;
assert.deepEqual(cpu.report().rows.guide,{avg:3,peak:5,n:2});
assert.equal(cpu.report(),undefined);

// No synchronous GPU wait or result read unless queries are ready. Exercise
// grouped passes, disjoint cleanup, queue cap and unavailable CEF extension.
let ready=false,disjoint=false,active,deleted=0,issued=0,results=0;
const ext={TIME_ELAPSED_EXT:1,GPU_DISJOINT_EXT:2};
const gl={
  getExtension:()=>ext,getParameter:()=>disjoint,QUERY_RESULT_AVAILABLE:3,QUERY_RESULT:4,
  createQuery:()=>({id:++issued}),
  beginQuery(target,q){assert(!active);active=q;},endQuery(){assert(active);active=null;},
  deleteQuery(){deleted++;},
  getQueryParameter(q,k){if(k===3)return ready;assert(ready);results++;return q.id*1e6;}
};
const readings=[],gpu=gpuTimings(gl,row=>readings.push(row),clock);
gpu.frame();gpu.begin('wall','opaque');gpu.end();gpu.begin('composite');gpu.end();gpu.begin('composite');gpu.end();gpu.finish();
gpu.poll();assert.equal(results,0);
ready=true;t+=101;gpu.poll();
assert.deepEqual(readings,[{wall:1,opaque:1,composite:5,gpuTotal:6}]);assert.equal(deleted,3);
ready=false;
for(let i=0;i<8;i++){t+=200;gpu.poll();gpu.frame();gpu.begin('wall');gpu.end();gpu.finish();}
assert.equal(issued,7);assert.equal(results,3);
disjoint=true;t+=101;gpu.poll();assert.equal(deleted,issued);assert.equal(gpu.state,'disjoint');
const noGpu={getExtension:()=>null};
const p=atlasProfiler(noGpu,clock);
for(let i=0;i<10;i++){
  t+=100;p.start(t);p.cpu.add('simulation',3);
  if(i%2){p.completed();p.skipped();}else p.submitted();
  p.timer.frame();p.timer.begin('test');p.timer.end();p.timer.finish();
  const r=p.finish({width:7420});
  if(i===9){
    assert.equal(r.callbackFps,10);assert.equal(r.atlasFps,5);assert.equal(r.skippedPercent,50);
    assert.equal(r.gpuState,'unsupported');assert.equal(r.cpu.simulation.avg,3);assert.equal(r.cpu.fenceLatency.avg,100);
  }
}
const room=parseGallery(readFileSync(new URL('../dist/CTGWalls.obj',import.meta.url),'utf8'));
const game=pelagia(room),real=timings(),now=performance.now();
let count=0,lastReport;
while(performance.now()-now<1500){
  const start=real.now();game.tick(1/60,[],real);real.end('simulation',start);real.frame();count++;
  lastReport=real.report()??lastReport;
}
assert(count>0&&lastReport);
for(const key of ['simulation','schools','guide','background','manta','treasure'])assert(lastReport.rows[key].n>0);
console.log('CPU phase aggregation, GPU sample groups, nonblocking results, bounded queue, disjoint recovery and fence counters passed.');
console.log('Headless idle Pelagia CPU sample (not gallery PC)',lastReport.rows);

// Force a fence to become observable only on the second callback. This
// models scheduling lag, not the GPU duration or the TOP texture transfer.
function exercise(limit,lag){
  let frame=0,time=0,outstanding=0,peak=0,sent=0;
  const gl={...noGpu,TIMEOUT_EXPIRED:1,WAIT_FAILED:2,flush(){},
    fenceSync(){peak=Math.max(peak,++outstanding);return {due:frame+lag};},
    clientWaitSync(sync,flags,timeout){assert.equal(timeout,0);return sync.due<=frame?3:1;},
    deleteSync(){outstanding--;}};
  const profile=atlasProfiler(gl,()=>time,true),queue=atlasQueue(gl,profile,limit);
  let r;
  for(frame=1;frame<=120;frame++){
    time=frame*1000/60;
    profile.start(time);
    if(queue.ready()){queue.submit();sent++;}
    r=profile.finish({connection:frame>60?'offline':'online'},4);
  }
  assert(peak<=limit);assert.equal(r.p95.cpu,4);assert.equal(r.connection,'offline');
  return sent;
}
assert.equal(exercise(1,2),60);
assert.equal(exercise(2,2),120);
assert.equal(exercise(2,1),120);
assert.equal(exercise(2,Infinity),2);
globalThis.window={};
const history=localHistory(false);
let csv;
for(let i=0;i<130;i++)csv=history({cpu:{},gpu:{},draws:{},p95:{},connection:i===90?'offline':'online',i});
const rows=JSON.parse(window.ctgPerformance());
assert.equal(rows[0].i,10);assert.equal(rows.length,120);assert(csv.includes('offline'));

// A single late frame vanishes in the average and even the p95. Keep the
// peak in ordinary playback, without querying the GPU for any pass timings.
const playback=atlasProfiler({getExtension:()=>assert.fail('queried driver')},clock,false,false);
let sample;
for(let frame=0;frame<60;frame++){
  t+=frame===30?50:16.5;
  playback.start(t);
  playback.timer.frame();playback.timer.begin('gpuUpload');playback.timer.end();playback.timer.finish();
  playback.submitted();playback.completed();playback.cpu.add('callbackWork',2);
  sample=playback.finish({game:'pelagia'});
}
assert.equal(sample.gpuState,'off');
assert.equal(sample.cpu.submitInterval.peak,50);
const [columns,data]=localHistory(false)(sample).split('\n').map(line=>line.split(','));
assert.equal(columns.length,data.length);
assert.equal(data[columns.indexOf('peak submit interval')],'50.00');
assert.equal(data[columns.indexOf('peak cpu')],'2.00');
delete globalThis.window;
console.log('Delayed and stalled fences, callback limits and offline history passed');

// A camera cannot discard a triangle crossing the screen simply because
// every vertex lies outside. Include the full shader excursion of kelp.
const {frustum,viewIndices}=await import('../dist/pelagia-render.js');
const box=frustum([1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]);
const vertex=(x,y,m=1)=>[x,y,0,0,1,0,0,1,0,m];
const vertices=new Float32Array([
  ...vertex(-2,-2),...vertex(2,-2),...vertex(0,2),
  ...vertex(1.1,0,8),...vertex(1.5,.1),...vertex(1.4,-.1),...vertex(1.1,0)
]);
const indices=new Uint32Array([0,1,2,3,4,5,6,4,5]);
assert.deepEqual([...viewIndices({vertices,indices},box)],[0,1,2,3,4,5]);
assert(box(1.15,0,0,.2));assert(!box(1.25,0,0,.2));
console.log('Crossing triangles, moving kelp and seam padding passed');

// Reconstruct the three dynamic GPU buffers using only changed ranges.
// Include particle births, hiding the octopus, and the return to rest.
const {cofferRig}=await import('../dist/pelagia-coffer.js');
const build=cofferRig(room),buffers=[];
let partial=false;
for(const age of [-1,0,.12,1.8,2.25,2.30,3.7,4.1,6.6,8,12,15.9,-1]){
  const b=build({time:20+age,tide:{treasure:{age}}},age<0);
  if(b.dirty&&b.indexStart>0)partial=true;
  for(const [i,src,offset] of [[0,b.vertices,b.vertexStart],[1,b.indices,b.indexStart],[2,b.rest,b.restStart]]){
    const dst=buffers[i]??=new src.constructor(b.capacity[i]/4);
    if(i===0||b.dirty)dst.set(src.subarray(offset),offset);
    assert.deepEqual(dst.subarray(0,src.length),src);
  }
}
assert(partial);
console.log('Partial Pelagia uploads reconstruct all chest, octopus and particle buffers');
