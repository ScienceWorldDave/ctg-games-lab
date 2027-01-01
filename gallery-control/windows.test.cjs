'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {controller,parseList} = require('./windows.cjs');
const fish = {role:'fish', exe:'C:\\CTG\\Pelagia-Room2\\Runtime\\electron.exe', pm2Name:'Molly', pm2Id:0};
const audio = {role:'audio', exe:'C:\\CTG\\Pelagia-Audio\\Pelagia-Audio.exe', pm2Name:'Ableton', pm2Id:1};

function fake(data = {}) {
  const state = {pm2:'online',app:false,writes:[],...data};
  const io = {
    async sleep() {},
    async checkInstall() { if (state.outdated) throw Error('maintenance hook missing'); },
    async listPm2() {
      return [fish,audio].map(c => ({name:c.pm2Name, id:c.pm2Id, status:state.pm2}));
    },
    async inspect() { return {running:state.app,visible:state.app && !state.hidden}; },
    async launch(c) { state.writes.push('open '+c.exe); state.app = true; },
    async closeApp(c) { state.writes.push('close '+c.exe); state.app = false; },
    async pm2(verb,id) { state.writes.push(verb+' '+id); state.pm2 = verb==='start'?'online':'stopped'; }
  };
  return {state,io,run:controller(io)};
}
test('only numeric PM2 ID, exact name and state are exposed, never environment', () => {
  const list = parseList('[PM2] Started\n[{"name":"Molly","pm_id":0,"pm2_env":{"status":"online","SECRET":"value"}}]\r\n');
  assert.deepEqual(list,[{name:'Molly',id:0,status:'online'}]);
  assert.throws(() => parseList('PRIVATE'),e=> !e.message.includes('PRIVATE'));
});
for (const c of [fish,audio]) test(c.role+' switches in sequence and repeat requests do nothing',async () => {
  const {state,run} = fake();
  assert.equal((await run(c,'check')).mode,'molly');
  assert.equal((await run(c,'status')).pelagiaRunning,false);
  assert.deepEqual(state.writes,[]);
  for (const action of ['pelagia','pelagia','molly','molly'])
    assert.equal((await run(c,action)).mode,action);
  assert.deepEqual(state.writes,['stop '+c.pm2Id,'open '+c.exe,'close '+c.exe,'start '+c.pm2Id]);
});
test('reject ambiguous, incomplete or changed PM2 pairing and invalid app paths',async () => {
  const {state,run,io} = fake();
  for (const patch of [{pm2Id:null},{pm2Id:'0'},{pm2Id:'0 & dir'},{pm2Id:-1},{pm2Id:1},
    {pm2Name:''},{pm2Name:'molly'},{exe:'relative.exe'},{exe:'C:\\a\\..\\b.exe'},{exe:'C:\\run.cmd'}])
    await assert.rejects(run({...fish,...patch},'pelagia'));
  await assert.rejects(run(fish,'arbitrary'));
  state.pm2='launching';
  await assert.rejects(run(fish,'pelagia'),/not stable/);
  const rows = await io.listPm2();
  io.listPm2 = async () => rows.concat(rows);
  await assert.rejects(run(fish,'pelagia'),/changed/);
  assert.deepEqual(state.writes,[]);
});
test('if pairing changes during app close no PM2 command is sent',async () => {
  const {state,run,io} = fake({pm2:'stopped',app:true});
  io.closeApp = async () => {
    state.app = false;
    io.listPm2 = async () => [{id:0,name:'Other',status:'stopped'}];
  };
  await assert.rejects(run(fish,'molly'),/changed/);
  assert.deepEqual(state.writes,[]);
});
test('outdated kiosk can be inspected but blocks a switch to Pelagia',async () => {
  const {state,run} = fake({outdated:true});
  assert.equal((await run(fish,'status')).mode,'molly');
  await assert.rejects(run(fish,'check'),/maintenance/);
  await assert.rejects(run(fish,'pelagia'),/maintenance/);
  assert.deepEqual(state.writes,[]);
});
test('failed launch compensates a PM2 stop only if Pelagia is absent',async () => {
  const {state,run,io} = fake();
  io.launch = async () => { throw Error('Launch failed'); };
  await assert.rejects(run(fish,'pelagia'),/online again/);
  assert.deepEqual(state.writes,['stop 0','start 0']);
  io.launch = async () => { state.app=true; throw Error('Launch uncertain'); };
  await assert.rejects(run(fish,'pelagia'),/still running/);
  assert.deepEqual(state.writes,['stop 0','start 0','stop 0']);
});
test('failed close never starts Molly on top of Pelagia',async () => {
  const {state,run,io} = fake({pm2:'stopped',app:true});
  io.closeApp = async () => { throw Error('Close refused'); };
  await assert.rejects(run(fish,'molly'),/Close refused/);
  assert.deepEqual(state.writes,[]);
});
test('PM2 stop must be confirmed before launch',async () => {
  const {state,run,io} = fake();
  io.pm2 = async () => {};
  await assert.rejects(run(audio,'pelagia'),/did not reach stopped/);
  assert.deepEqual(state.writes,[]);
});
test('mixed and hidden states block updates and never count as Pelagia ready',async () => {
  const {state,run} = fake({app:true});
  assert.equal((await run(fish,'status')).mode,'mixed');
  state.pm2='stopped'; state.hidden=true;
  const status = await run(fish,'status');
  assert.equal(status.mode,'unknown');
  assert.equal(status.pelagiaRunning,true);
  assert.deepEqual(state.writes,[]);
});
