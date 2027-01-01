'use strict';
// Only local setup chooses the checkout, executable and role. No operator-supplied
// command, path, branch or remote is interpreted by this module.
const {execFile} = require('node:child_process');
const fs = require('node:fs/promises');
const path = require('node:path');
const {promisify} = require('node:util');
const exec = promisify(execFile);
const gitExe = process.platform === 'win32' ? 'git.exe' : 'git';
const canonical = /^https:\/\/github\.com\/ScienceWorldDave\/ctg-games-lab(?:\.git)?\/?$/i;
const installers = new Map([
  ['fish', 'tools/install-room2.mjs'],
  ['heroes', 'tools/install-heroes.mjs'],
  ['audio', 'tools/install-pelagia-audio.sh']
]);

async function run(cwd, program, args, message, timeout = 5000) {
  try {
    const {stdout} = await exec(program, args, {
      cwd, windowsHide:true, timeout,
      env:{...process.env, GIT_TERMINAL_PROMPT:'0', GCM_INTERACTIVE:'Never'}
    });
    return stdout.trim();
  } catch (err) {
    // Git output and process errors can contain credentials or local paths.
    throw Error(message + (err.killed ? ' Timed out.' : ''));
  }
}

function checkoutPath(config) {
  if (!config.checkout || !path.isAbsolute(config.checkout)) throw Error('Configure a local Git checkout on this PC.');
  return path.resolve(config.checkout);
}

async function revision(config) {
  const value = await run(checkoutPath(config), gitExe, ['rev-parse','--short','HEAD'], 'Check the Git installation and checkout.');
  if (!/^[0-9a-f]{4,64}$/.test(value)) throw Error('Could not read the Git revision.');
  return value;
}

function inside(parent, child) {
  const rel = path.relative(parent, child);
  return !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
}

async function installation(config, checkout) {
  const {role,exe} = config;
  if (!installers.has(role)) throw Error('This PC only supports Git pull. Use the local installer.');
  try {
    if (!path.isAbsolute(exe) || !(await fs.stat(exe)).isFile()) throw Error();
    const audio = role === 'audio';
    const folder = path.dirname(exe);
    const dest = audio ? folder : path.dirname(folder);
    if (path.basename(exe).toLowerCase() !== (audio ? 'pelagia-audio.exe' : 'electron.exe') ||
        (!audio && path.basename(folder).toLowerCase() !== 'runtime') ||
        path.parse(dest).root === dest || (await fs.lstat(dest)).isSymbolicLink()) throw Error();
    const source = await fs.realpath(checkout);
    const target = await fs.realpath(dest);
    if (inside(source,target) || inside(target,source) || inside(target,__dirname) ||
        !inside(target,await fs.realpath(exe))) throw Error();
    if (audio) {
      for (const name of ['pad.mp3','drop.wav']) await fs.access(path.join(dest,'audio',name));
    } else {
      const marker = role === 'fish' ? '.pelagia-room2' : '.pelagia-heroes';
      const contents = await fs.readFile(path.join(dest,marker),'utf8');
      if (contents.trim() !== (role === 'fish' ? 'Pelagia Room 2' : 'Pelagia Heroes v1')) throw Error();
    }
    return dest;
  } catch {
    throw Error('Check the role and existing installation. Keep the app, agent and Git checkout in separate folders.');
  }
}

// The Room 2 installer copies files in place. Run it against a sibling copy so
// a failed write never leaves the live runtime with mixed versions.
async function installFish(dest, install) {
  const stage = await fs.mkdtemp(path.join(path.dirname(dest),'.pelagia-fish-'));
  const next = path.join(stage,'next');
  const previous = path.join(stage,'previous');
  let preserve = false;
  try {
    await fs.cp(dest,next,{recursive:true, filter:async file=>{
      if ((await fs.lstat(file)).isSymbolicLink()) throw Error('Unexpected link in the Fish installation.');
      return true;
    }});
    await install(next);
    await fs.rename(dest,previous);
    try {
      await fs.rename(next,dest);
    } catch (err) {
      preserve = true;
      await fs.rename(previous,dest);
      preserve = false;
      throw err;
    }
  } finally {
    if (!preserve) await fs.rm(stage,{recursive:true,force:true,maxRetries:2});
  }
}

async function update(config, apply = false) {
  const checkout = checkoutPath(config);
  if (config.exe) {
    const source = await fs.realpath(checkout).catch(()=>null);
    const executable = await fs.realpath(config.exe).catch(()=>path.resolve(config.exe));
    if (!source || inside(source,executable) || inside(source,__dirname))
      throw Error('Use a separate checkout outside the installed app and station agent.');
  }
  const git = (args, message, timeout) => run(checkout,gitExe,args,message,timeout);
  const badCheckout = 'Check Git and the main checkout on this PC.';
  if (await git(['rev-parse','--show-prefix'],badCheckout) !== '' ||
      await git(['symbolic-ref','--quiet','HEAD'],badCheckout) !== 'refs/heads/main') throw Error(badCheckout);
  if (!canonical.test(await git(['remote','get-url','--all','origin'],badCheckout)))
    throw Error('Use the HTTPS ScienceWorldDave/ctg-games-lab origin.');
  const clean = async () => {
    if (await git(['status','--porcelain','--untracked-files=normal'],badCheckout))
      throw Error('Save local edits and untracked files before updating.');
  };
  await clean();
  const dest = apply ? await installation(config, checkout) : null;
  await git(['-c','credential.helper=','-c','credential.interactive=false','-c','http.lowSpeedLimit=1',
    '-c','http.lowSpeedTime=25','pull','--ff-only','origin','main'],
    'Git pull failed. Check Wi-Fi and local changes. No installer was run.', 90000);
  const head = await git(['rev-parse','HEAD'],badCheckout);
  if (head !== await git(['rev-parse','FETCH_HEAD'],badCheckout))
    throw Error('This checkout has local commits. Resolve them before installing.');
  await clean();
  const sha = await revision(config);
  if (!apply) return {revision:sha,message:'Pulled '+sha+'. Checkout only. No installer was run.'};

  const script = installers.get(config.role);
  const failed = 'Pulled '+sha+'. Install failed. Check disk space and file locks on the PC before retrying.';
  await git(['ls-files','--error-unmatch','--',script],failed);
  try {
    if (config.role === 'audio') {
      // Same constant alias as Update Pelagia Audio.cmd, using Git for Windows' sh.
      await git(['-c','alias.pelagia-deploy=!sh '+script,'pelagia-deploy',dest],failed,60000);
    } else {
      const install = target => run(checkout,process.execPath,[script,target],failed,60000);
      if (config.role === 'fish') await installFish(dest,install);
      else await install(dest);
    }
  } catch {
    throw Error(failed);
  }
  return {revision:sha,message:'Installed '+sha+'. Ready for Pelagia mode.'};
}

module.exports = {revision,update};
