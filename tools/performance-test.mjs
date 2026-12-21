import assert from 'node:assert/strict';
import {atlasProfiler,gpuTimings,timings} from '../dist/performance.js';
import {pelagia} from '../dist/pelagia.js';
import {parseGallery} from '../dist/game.js';
import {readFileSync} from 'node:fs';

let t=0;
const clock=()=>t;
const cpu=timings(clock);
cpu.add('avoidance',2);cpu.add('avoidance',3);cpu.frame();
cpu.add('avoidance',1);cpu.frame();t=1000;
assert.deepEqual(cpu.report().rows.avoidance,{avg:3,peak:5,n:2});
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
gpu.frame();gpu.begin('wall');gpu.end();gpu.begin('composite');gpu.end();gpu.begin('composite');gpu.end();gpu.finish();
gpu.poll();assert.equal(results,0);
ready=true;t+=101;gpu.poll();
assert.deepEqual(readings,[{wall:1,composite:5,gpuTotal:6}]);assert.equal(deleted,3);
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
for(const key of ['simulation','schools','avoidance','pairForecast','rayForecast','contacts','contactGrid','manta','treasure'])assert(lastReport.rows[key].n>0);
console.log('CPU phase aggregation, GPU sample groups, nonblocking results, bounded queue, disjoint recovery and fence counters passed.');
console.log('Headless idle Pelagia CPU sample (not gallery PC)',lastReport.rows);
