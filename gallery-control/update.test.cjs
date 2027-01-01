'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const {promisify} = require('node:util');
const cp = require('node:child_process');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs/promises');
const exec = promisify(cp.execFile);
const original = cp.execFile;
const pulls = [];
let offline = false;

// Substitute a local Git upstream for the single network operation. Everything
// else, including the actual fast-forward, runs in disposable directories.
cp.execFile = Object.assign(function () {}, {
  [promisify.custom]: async (file,args,options) => {
    if (args.includes('pull')) {
      pulls.push(args.slice(-4));
      if (offline) throw Error('do-not-return-auth-data');
      args = [...args.slice(0,-2),path.join(options.cwd,'..','upstream'),'main'];
    }
    return exec(file,args,{...options,env:{...options.env,GIT_ALLOW_PROTOCOL:'file'}});
  }
});
const {update, revision} = require('./update.cjs');
cp.execFile = original;

const remote = 'https://github.com/ScienceWorldDave/ctg-games-lab.git';
const git = async (cwd,...args) => (await exec('git',args,{cwd})).stdout.trim();
async function fixture(t) {
  const root = await fs.mkdtemp(path.join(os.tmpdir(),'visvis updates '));
  t.after(()=>fs.rm(root,{recursive:true,force:true}));
  const upstream = path.join(root,'upstream');
  const checkout = path.join(root,'checkout');
  const dest = path.join(root,'installed app');
  await git(root,'init','-b','main',upstream);
  async function commit(data) {
    await fs.writeFile(path.join(upstream,'file.txt'),data);
    await git(upstream,'add','.');
    await git(upstream,'-c','user.name=Test','-c','user.email=test@example.invalid','commit','-m','test');
    return git(upstream,'rev-parse','--short','HEAD');
  }
  await commit('before');
  await git(root,'clone',upstream,checkout);
  await git(checkout,'remote','set-url','origin',remote);
  await fs.mkdir(path.join(upstream,'tools'));
  return {upstream,checkout,dest,commit};
}

test('pull is per checkout, fast-forward only and never auto-installs',async t=>{
  const {checkout,commit} = await fixture(t);
  const config = {role:'custom',checkout};
  const previous = await revision(config);
  const next = await commit('after');
  assert.notEqual(previous,next);
  assert.equal((await update(config)).revision,next);
  assert.deepEqual(pulls.at(-1),['pull','--ff-only','origin','main']);
  assert.equal(await revision(config),next);
  await assert.rejects(update(config,true),/only supports Git pull/);
});

test('reject local edits, wrong branch, wrong repository and nested checkout before pulling',async t=>{
  const {checkout} = await fixture(t);
  const count = pulls.length;
  await assert.rejects(update({checkout,exe:path.join(checkout,'file.txt')}),/separate checkout/);
  const file = path.join(checkout,'local.txt');
  await fs.writeFile(file,'untracked');
  await assert.rejects(update({checkout}),/untracked/);
  await fs.unlink(file);
  await git(checkout,'checkout','-b','test');
  await assert.rejects(update({checkout}),/main/);
  await git(checkout,'checkout','main');
  await git(checkout,'remote','set-url','origin',remote+'.other');
  await assert.rejects(update({checkout}),/HTTPS/);
  await git(checkout,'remote','set-url','origin',remote);
  await fs.mkdir(path.join(checkout,'nested'));
  await assert.rejects(update({checkout:path.join(checkout,'nested')}),/main/);
  assert.equal(pulls.length,count);
});

test('network failure leaves checkout in place and hides Git diagnostics',async t=>{
  const {checkout,commit} = await fixture(t);
  const old = await revision({checkout});
  await commit('after');
  offline = true;
  try {
    await assert.rejects(update({checkout}),err=>/Wi-Fi/.test(err.message) && !err.message.includes('auth-data'));
  } finally { offline=false; }
  assert.equal(await revision({checkout}),old);
});

for (const role of ['fish','heroes','audio']) test('apply '+role+' with the existing signed-in installation',async t=>{
  const {checkout,upstream,dest,commit} = await fixture(t);
  const audio = role === 'audio';
  const exe = audio ? path.join(dest,'Pelagia-Audio.exe') : path.join(dest,'Runtime','electron.exe');
  const config = {checkout,exe,role};
  await fs.mkdir(path.dirname(exe),{recursive:true});
  await fs.writeFile(exe,'test');
  const app = path.join(dest,'app.txt');
  await fs.writeFile(app,'initial');
  const local = path.join(dest,'station.json');
  await fs.writeFile(local,'local');
  await assert.rejects(update(config,true),/installation/);
  if (audio) {
    await fs.mkdir(path.join(dest,'audio'));
    for (const name of ['pad.mp3','drop.wav']) await fs.writeFile(path.join(dest,'audio',name),'fixture');
    await fs.writeFile(path.join(upstream,'tools','install-pelagia-audio.sh'),'printf installed > "$1/app.txt"\n');
  } else {
    const fish = role === 'fish';
    await fs.writeFile(path.join(dest,fish?'.pelagia-room2':'.pelagia-heroes'),fish?'Pelagia Room 2':'Pelagia Heroes v1');
    const script = path.join(upstream,'tools',fish?'install-room2.mjs':'install-heroes.mjs');
    const code = "import fs from 'node:fs';fs.writeFileSync(process.argv[2]+'/app.txt','installed');";
    if (fish) {
      await fs.writeFile(script,code+'process.exit(1);');
      await commit('broken installer');
      await assert.rejects(update(config,true),/Install failed/);
      assert.equal(await fs.readFile(app,'utf8'),'initial');
    }
    await fs.writeFile(script,code);
  }
  const expected = await commit('working installer');
  const result = await update(config,true);
  assert.equal(result.revision,expected);
  assert.equal(await fs.readFile(app,'utf8'),'installed');
  assert.equal(await fs.readFile(local,'utf8'),'local');
});
