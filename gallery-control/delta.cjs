'use strict';

// 7thSense DeltaServer, TCP External Control or Delta Web Service on the leader.
// https://portal.7thsense.one/user-guides/resources/ExternalControlHelp.html
// https://portal.7thsense.one/user-guides/pdf-library/Delta%20web%20interface%20apps/M136-4%20DWS%20API%20Specification.pdf
const net = require('node:net');
const http = require('node:http');
const {setTimeout: delay} = require('node:timers/promises');
const stepTimeout = 3500;

function number(value, label, max, integer = true) {
  const n = Number(value);
  if (!['string', 'number'].includes(typeof value) || !/^\d+(?:\.\d+)?$/.test(String(value))
      || n < 1 || n > max || (integer && !Number.isInteger(n))) {
    throw Error(`Delta ${label} must be between 1 and ${max}.`);
  }
  return n;
}

function endpoint(config) {
  const host = config?.host;
  if (!net.isIPv4(host) || !/^(?:10|127|192\.168|172\.(?:1[6-9]|2\d|3[01])|169\.254)\./.test(host)) {
    throw Error('Enter the DeltaServer leader’s local IPv4 address.');
  }
  const protocol = config.protocol === undefined ? 'tcp' : config.protocol;
  if (protocol !== 'tcp' && protocol !== 'http') throw Error('Choose Delta TCP or HTTP.');
  return {host, protocol, port: number(config.port ?? (protocol === 'tcp' ? 23 : 80), 'port', 65535),
    timeline: number(config.timeline ?? 1, 'timeline', 32)};
}

function validateDelta(config, mode) {
  const result = {...config, ...endpoint(config), fps: number(config.fps, 'frame rate', 120, false)};
  if (result.protocol === 'http' && !Number.isInteger(result.fps)) {
    throw Error('Delta Web Service requires a whole-number frame rate. Use TCP for fractional rates.');
  }
  if (result.play === undefined) result.play = true;
  if (typeof result.play !== 'boolean') throw Error('Choose whether to play after the Delta seek.');
  for (const key of mode === undefined ? ['molly', 'pelagia'] : [mode]) {
    if (key !== 'molly' && key !== 'pelagia') throw Error('Unknown Delta mode.');
    const value = result[key];
    if (typeof value !== 'string' || !/^\d\d:[0-5]\d:[0-5]\d:\d{2,3}$/.test(value)
        || Number(value.slice(9)) >= Math.ceil(result.fps)) {
      throw Error(`Enter a valid ${key} timecode as HH:MM:SS:FF at ${result.fps} fps.`);
    }
    result[key] = value.slice(0, 9) + String(Number(value.slice(9))).padStart(2, '0');
  }
  return result;
}

// Handle separators and padding used in SMPTE text. Only accept both a
// playhead position and a transport state. A command echo or OK is not proof.
function parseStatus(text) {
  const tc = text.match(/\b(\d{1,2}):([0-5]?\d):([0-5]?\d)[:;.](\d{1,3})\b/);
  const mode = text.match(/\b(playing|stopped|paused|cued|cueing)\b/i);
  if (!tc || !mode) return;
  const time = tc.slice(1).map(x => String(Number(x)).padStart(2, '0')).join(':');
  return {time, state: mode[1].toLowerCase()};
}

function sample(text) {
  return text.replace(/[^\x20-\x7e]+/g, ' ').trim().slice(0, 140);
}

function run(config, target) {
  const {fps, play, timeline} = config;
  // A read-only status check precedes every change. Only poll status again if
  // the transport is still catching up. Never retry a control command.
  const steps = [{name: 'status', ready: () => true}];
  if (target) {
    steps.push({name: 'stop', command: 'STOP', rpc: 'stop', ready: s => s.state === 'stopped'},
      {name: 'seek', command: `GOTOTIME ${target} ${fps}`, rpc: 'gotoTime', params: {time: target, frameRate: fps},
        ready: s => s.state === 'stopped' && s.time === target});
    if (play) steps.push({name: 'play', command: 'PLAY', rpc: 'play', ready: s => s.state === 'playing'});
  }
  const request = config.protocol === 'http' ? runHTTP : runTCP;
  return request(config, steps).then(status => ({
    ...status, message: `Delta TL ${timeline} · ${status.state} · ${status.time}`
  }));
}

function failed(timeline, step, reason) {
  const hint = step.command ? ' Check the playhead in DeltaGUI before retrying.' : '';
  return Error(`Delta TL ${timeline} ${step.name} failed. ${reason}${hint}`);
}

// Fixed RPCs only, on the same IPv4 address. node:http does not follow redirects.
// DWS defaults gotoTime to andPlay=false. Play is separate after verified seek.
function getRPC({host, port, timeline}, rpc, params, deadline) {
  return new Promise((resolve, reject) => {
    const budget = deadline - Date.now();
    if (budget <= 0) return reject(Error('Delta Web Service timed out.'));
    const query = new URLSearchParams({tl: timeline, ...params});
    const path = `/api/delta/rpc/${rpc}?${query}`;
    const req = http.get({host, port, path, agent: false, headers: {'Cache-Control': 'no-store'}}, res => {
      res.on('error', reject);
      if (res.statusCode !== 200) {
        reject(Error(`Delta Web Service returned HTTP ${res.statusCode}.`));
        return res.destroy();
      }
      let body = '';
      res.setEncoding('utf8');
      res.on('data', chunk => {
        body += chunk;
        if (body.length > 8192) res.destroy(Error('Unexpectedly long response.'));
      });
      res.once('end', () => {
        let reply;
        try { reply = JSON.parse(body); }
        catch { return reject(Error('Expected JSON from Delta Web Service.')); }
        if (reply?.status !== 0 || (rpc !== 'getShortStatus' && reply.data !== true)) {
          return reject(Error(`Delta Web Service rejected ${rpc}.`));
        }
        resolve(reply.data);
      });
    });
    const timer = setTimeout(() => req.destroy(Error('Delta Web Service timed out.')), budget);
    req.once('error', reject);
    req.once('close', () => clearTimeout(timer));
    req.once('upgrade', (_res, socket) => {
      socket.destroy();
      reject(Error('Unexpected protocol upgrade.'));
    });
  });
}

async function runHTTP(config, steps) {
  let last;
  for (const step of steps) {
    const deadline = Date.now() + stepTimeout;
    try {
      if (step.rpc) await getRPC(config, step.rpc, step.params, deadline);
      for (;;) {
        const data = await getRPC(config, 'getShortStatus', {smpte: true}, deadline);
        if (typeof data?.time !== 'string' || !/^\d{1,2}:[0-5]?\d:[0-5]?\d[:;.]\d{1,3}(?:@\d+(?:\.\d+)?)?$/.test(data.time)
            || typeof data.mode !== 'string' || !/^(playing|stopped|paused|cued|cueing)$/i.test(data.mode)) {
          throw Error('Expected a Delta Web Service SMPTE timecode and playback mode.');
        }
        last = parseStatus(`${data.time} ${data.mode}`);
        if (!last) throw Error('Invalid Delta Web Service status.');
        if (step.ready(last)) break;
        if (Date.now() + 160 >= deadline) throw Error(`Last status was ${last.state} at ${last.time}.`);
        await delay(160);
      }
    } catch (err) {
      throw failed(config.timeline, step, err.message);
    }
  }
  return last;
}

function runTCP({host, port, timeline}, steps) {
  return new Promise((resolve, reject) => {
    const socket = net.createConnection({host, port});
    socket.setNoDelay(true);
    socket.setEncoding('latin1');
    let step = steps.shift(), buffer = '', awaitingStatus = false, done = false;
    let timer, deadline, last;
    function finish(error, status) {
      if (done) return;
      done = true;
      clearTimeout(timer);
      clearTimeout(deadline);
      socket.destroy();
      if (error) reject(failed(timeline, step, error));
      else resolve(status);
    }
    function limit() {
      clearTimeout(deadline);
      deadline = setTimeout(() => {
        const detail = last ? `Last status was ${last.state} at ${last.time}.`
          : sample(buffer) ? `Unrecognized reply: ${sample(buffer)}` : 'No status reply. Check TCP External Control.';
        finish(detail);
      }, stepTimeout);
    }
    function query() {
      buffer = '';
      awaitingStatus = true;
      socket.write(`SHORTSTATUS SMPTE TL=${timeline}\r`);
    }
    function receive(chunk) {
      if (done) return;
      buffer += chunk;
      if (buffer.length > 8192) return finish('Unexpectedly long response.');
      if (/\b(?:disabled|invalid|unknown|error|failed|denied|unrecognized|not recognized|unsupported)\b/i.test(buffer)) {
        return finish(sample(buffer));
      }
      if (!awaitingStatus) return;
      // Never interpret a partial frame count at a TCP packet boundary.
      const end = Math.max(buffer.lastIndexOf('\r'), buffer.lastIndexOf('\n'));
      if (end < 0) return;
      const status = parseStatus(buffer.slice(0, end));
      if (!status) return;
      awaitingStatus = false;
      last = status;
      if (!step.ready(status)) {
        timer = setTimeout(query, 160);
        return;
      }
      if (!steps.length) return finish(null, status);
      step = steps.shift();
      limit();
      buffer = '';
      socket.write(`${step.command} TL=${timeline}\r`);
      timer = setTimeout(query, 120);
    }
    limit();
    socket.once('connect', query);
    socket.on('data', receive);
    socket.once('error', error => finish(error.message));
    socket.once('close', () => finish('Connection closed before confirmation.'));
  });
}

async function probeDelta(config) {
  return run(endpoint(config));
}

async function switchDelta(config, mode) {
  if (mode === undefined) throw Error('Choose a Delta mode.');
  const validated = validateDelta(config, mode);
  return run(validated, validated[mode]);
}

module.exports = {validateDelta, probeDelta, switchDelta};
