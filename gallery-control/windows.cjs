'use strict';
// Local, interactive Windows user only. No command line or path comes from the network.
const {execFile, spawn} = require('node:child_process');
const {promisify} = require('node:util');
const fs = require('node:fs/promises');
const path = require('node:path').win32;
const sleep = require('node:timers/promises').setTimeout;
const exec = promisify(execFile);
const system = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32');
const quitArg = '--pelagia-close-for-maintenance';
const kiosk = c => c.role === 'fish' || c.role === 'heroes';

async function pm2(verb, id) {
  if (process.platform !== 'win32') throw Error('Run the station on Windows.');
  if (verb !== 'jlist' && (!['start','stop'].includes(verb) || !Number.isSafeInteger(id) || id < 0))
    throw Error('Invalid PM2 action.');
  // npm installs a .cmd shim. Never pass names, switches or arbitrary text to cmd.
  const command = verb === 'jlist' ? 'pm2.cmd jlist' : 'pm2.cmd ' + verb + ' ' + id;
  try {
    const {stdout} = await exec(path.join(system, 'cmd.exe'), ['/d','/c',command], {
      cwd: system, windowsHide: true, timeout: 10000, maxBuffer: 8 * 1024 * 1024
    });
    return stdout;
  } catch {
    // PM2 output can contain the full environment, including credentials.
    throw Error('PM2 ' + verb + ' failed or timed out. Check pm2 list under the signed-in station account.');
  }
}

function parseList(raw) {
  // PM2 may print a daemon-start notice ahead of its one-line JSON list.
  try {
    const rows = JSON.parse(raw.trim().split(/\r?\n/).pop());
    return rows.map(p => ({id: p.pm_id, name: p.name, status: p.pm2_env.status}));
  } catch {
    throw Error('Could not read PM2 process list. Check pm2 jlist locally.');
  }
}
async function listPm2() { return parseList(await pm2('jlist')); }

// Check the executable, current Windows session and owner SID. Never broadcast
// keyboard shortcuts or terminate other applications by name. Even a hidden
// child that is still using the installation must block an update.
const inspectScript = String.raw`
$ErrorActionPreference = 'Stop'
$exe = $env:PELAGIA_CONTROL_EXE
$name = [IO.Path]::GetFileName($exe)
$session = (Get-Process -Id $PID).SessionId
if ($session -eq 0) { throw 'Interactive login required' }
$user = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
$running = $false
$visible = $false
$items = Get-CimInstance -ClassName Win32_Process -Filter "SessionId=$session" | Where-Object { $_.Name -ieq $name }
foreach ($item in $items) {
  if (!$item.ExecutablePath) { throw 'Could not identify process' }
  if ($item.ExecutablePath -ine $exe) { continue }
  $p = Get-Process -Id $item.ProcessId -ErrorAction SilentlyContinue
  if (!$p) { continue }
  try {
    $owner = Invoke-CimMethod -InputObject $item -MethodName GetOwnerSid
    if ($owner.ReturnValue -ne 0 -or $owner.Sid -ne $user) { throw 'Process owner mismatch' }
    if ($p.Path -ine $exe -or $p.SessionId -ne $session) { throw 'Process changed' }
  } catch {
    # Chromium helper processes can exit between enumeration and inspection.
    if ($p.HasExited) { continue }
    throw
  }
  $running = $true
  if ($p.MainWindowHandle -ne [IntPtr]::Zero) {
    $visible = $true
    if ($env:PELAGIA_CONTROL_CLOSE -eq '1' -and !$p.CloseMainWindow()) { throw 'Close refused' }
  }
}
[pscustomobject]@{running=$running; visible=$visible} | ConvertTo-Json -Compress
`;
async function inspect(c, close = false) {
  try {
    const {stdout} = await exec(path.join(system,'WindowsPowerShell','v1.0','powershell.exe'),
      ['-NoProfile','-NonInteractive','-Command', inspectScript], {
        windowsHide: true, timeout: 8000,
        env: {...process.env, PELAGIA_CONTROL_EXE: c.exe, PELAGIA_CONTROL_CLOSE: close ? '1' : '0'}
      });
    const state = JSON.parse(stdout);
    if (typeof state.running !== 'boolean' || typeof state.visible !== 'boolean') throw Error();
    return state;
  } catch {
    throw Error('Could not ' + (close ? 'close' : 'inspect') + ' Pelagia safely. Verify the Windows session, app path and account.');
  }
}

async function checkInstall(c) {
  if (!(await fs.stat(c.exe).catch(() => null))?.isFile()) throw Error('Pelagia executable missing. Check the local station setup.');
  if (kiosk(c)) {
    const main = path.join(path.dirname(c.exe),'resources','app','main.mjs');
    const code = await fs.readFile(main,'utf8').catch(() => '');
    if (!code.includes(quitArg)) throw Error('Install the updated kiosk with maintenance support before switching.');
  }
}

function launch(c, args = []) {
  return new Promise((resolve,reject) => {
    const env = {...process.env};
    delete env.ELECTRON_RUN_AS_NODE;
    const app = spawn(c.exe, args, {cwd: path.dirname(c.exe), env, detached: true, stdio: 'ignore'});
    app.once('error', () => reject(Error('Could not open the configured Pelagia application.')));
    app.once('spawn', () => { app.unref(); resolve(); });
  });
}
async function closeApp(c) {
  // Room 2 and Heroes deliberately veto WM_CLOSE. Their primary instance
  // accepts an explicit quit request and exits with the normal success code.
  if (kiosk(c)) {
    await checkInstall(c);
    await launch(c,[quitArg]);
  } else await inspect(c,true);
}

function controller(io) {
  return async function runStation(c, action) {
    if (!['check','status','molly','pelagia'].includes(action)) throw Error('Unknown action.');
    const {pm2Id, pm2Name, exe} = c;
    if (!Number.isSafeInteger(pm2Id) || pm2Id < 0 || typeof pm2Name !== 'string' || !pm2Name.trim())
      throw Error('Pair an exact PM2 name and ID on the station first.');
    if (typeof exe !== 'string' || !/^[a-z]:\\.+\.exe$/i.test(exe) || path.normalize(exe) !== exe)
      throw Error('Configure the full local path to the dedicated Pelagia executable.');
    const readPm2 = async () => {
      const matches = (await io.listPm2()).filter(p => p.id === pm2Id);
      if (matches.length !== 1 || matches[0].name !== pm2Name)
        throw Error('PM2 name or ID changed. Check pm2 list and pair the correct process locally.');
      const state = matches[0].status;
      if (!['online','stopped'].includes(state)) throw Error('PM2 is not stable. Check pm2 list locally.');
      return state;
    };
    const read = async () => {
      const [state, app] = await Promise.all([readPm2(), io.inspect(c)]);
      const mode = state === 'online' ? (app.running ? 'mixed' : 'molly') :
        (app.visible ? 'pelagia' : 'unknown');
      const message = 'PM2 ' + pm2Id + ' (' + pm2Name + ') ' + state +
        ' · Pelagia ' + (app.visible ? 'window open' : app.running ? 'running without window' : 'closed');
      return {mode, message, pm2Id, pm2Name, pelagiaRunning: app.running};
    };
    const changePm2 = async target => {
      if (await readPm2() !== target) {
        await io.pm2(target === 'online' ? 'start' : 'stop',pm2Id);
        await io.sleep(1000);
        if (await readPm2() !== target) throw Error('PM2 did not reach ' + target + '. Check pm2 list locally.');
      }
    };
    const waitForApp = async open => {
      const deadline = Date.now() + 12000;
      do {
        await io.sleep(750);
        const app = await io.inspect(c);
        if (open ? app.visible : !app.running) return;
      } while (Date.now() < deadline);
      throw Error(open ? 'Pelagia did not show a window.' : 'Pelagia did not close. Check the station locally.');
    };
    if (action === 'check' || action === 'pelagia') await io.checkInstall(c);
    const before = await read();
    if (action === 'check' || action === 'status' || before.mode === action) return before;
    if (action === 'molly') {
      if (before.pelagiaRunning) {
        await io.closeApp(c);
        await waitForApp(false);
      }
      await changePm2('online');
      const after = await read();
      if (after.mode !== 'molly') throw Error('Molly could not be verified. Check the station.');
      return after;
    }
    try {
      await changePm2('stopped');
      if (!before.pelagiaRunning) await io.launch(c);
      await waitForApp(true);
      await io.sleep(1500);
      const after = await read();
      if (after.mode !== 'pelagia') throw Error('Pelagia did not stay open.');
      return after;
    } catch (error) {
      // Restore a previously working Molly only when Pelagia is confirmed gone.
      if (before.mode !== 'molly') throw error;
      let recovery;
      try {
        if ((await io.inspect(c)).running) recovery = 'Pelagia is still running. Verify the station before retrying.';
        else {
          await changePm2('online');
          recovery = 'Molly PM2 process online again.';
        }
      } catch { recovery = 'Could not verify recovery. Check this station locally.'; }
      throw Error(error.message + ' ' + recovery);
    }
  };
}

const runStation = controller({pm2, listPm2, checkInstall, inspect, closeApp, launch, sleep});
module.exports = {runStation, listPm2, controller, parseList};
