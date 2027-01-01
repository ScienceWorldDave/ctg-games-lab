'use strict';

const net = require('node:net');
const {once} = require('node:events');
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {validateDelta, probeDelta, switchDelta} = require('./delta.cjs');

const config = {host: '127.0.0.1', timeline: 3, fps: 29.97, molly: '00:00:03:00', pelagia: '00:05:17:29', play: true};
const status = 'SHORTSTATUS SMPTE TL=3';

// Synthetic DeltaServer. Split replies deliberately, and accept CR only.
async function server(t, respond) {
  const received = [];
  const listener = net.createServer(peer => {
    let buffer = '';
    peer.on('data', chunk => {
      buffer += chunk;
      const lines = buffer.split('\r');
      buffer = lines.pop();
      for (const line of lines) {
        received.push(line);
        respond(peer, line, received.length);
      }
    });
  });
  listener.listen(0, config.host);
  await once(listener, 'listening');
  t.after(() => listener.close());
  return {cfg: {...config, port: listener.address().port}, received};
}

test('require local IP, valid mode, fps, timeline, port, and timecode before connecting', async () => {
  assert.equal(validateDelta(config).port, 23);
  assert.equal(validateDelta({...config, timeline: '32'}).timeline, 32);
  for (const invalid of [{host: 'example.com'}, {host: '8.8.8.8'}, {host: '10.5.1.500'},
    {timeline: 'ALL'}, {timeline: 0}, {timeline: 33}, {port: 0}, {port: 65536},
    {fps: 0}, {fps: 121}, {fps: '29.97\rPLAY'}, {play: 'no'},
    {molly: ''}, {pelagia: '00:60:00:10'}, {pelagia: '00:00:00:30'}, {molly: '00:00:01:02\rSTOP'}]) {
    assert.throws(() => validateDelta({...config, ...invalid}), /Delta|timecode/);
  }
  await assert.rejects(() => switchDelta(config, 'x'), /mode/);
  await assert.rejects(() => switchDelta(config), /mode/);
});

test('read-only probe needs no cues and handles fragmented replies', async t => {
  const {cfg, received} = await server(t, peer => {
    peer.write('Playing 0:01:17:1');
    setTimeout(() => peer.write('5\r\nOK\r\n'), 10);
  });
  const result = await probeDelta({...cfg, molly: '', pelagia: '', fps: ''});
  assert.equal(result.time, '00:01:17:15');
  assert.equal(result.state, 'playing');
  assert.deepEqual(received, [status]);
});

test('wait for stop and seek readback, then play exactly once', async t => {
  const states = ['Playing 0:0:0:0', 'Playing 0:0:0:1', 'Stopped 0:0:0:2',
    'Stopped 0:0:0:2', '00:05:17:29 Stopped', '00:05:17:29 Playing'];
  const {cfg, received} = await server(t, (peer, line) => {
    if (line === status) peer.write(states.shift() + '\r\n');
    else peer.write(line + '\r\nOK\r\n');
  });
  assert.equal((await switchDelta(cfg, 'pelagia')).state, 'playing');
  assert.deepEqual(received, [status, 'STOP TL=3', status, status,
    'GOTOTIME 00:05:17:29 29.97 TL=3', status, status, 'PLAY TL=3', status]);
});

test('Molly can be left stopped and control commands need no separate ACK', async t => {
  const {cfg, received} = await server(t, (peer, line) => {
    if (line === status) peer.write('00:00:03:00\r\nStopped\r\n');
  });
  assert.equal((await switchDelta({...cfg, play: false}, 'molly')).state, 'stopped');
  assert.deepEqual(received, [status, 'STOP TL=3', status, 'GOTOTIME 00:00:03:00 29.97 TL=3', status]);
});

test('disabled external control, explicit rejection and disconnect halt the sequence', async t => {
  const blocked = await server(t, peer => peer.write('External Control Comms disabled\r\n'));
  await assert.rejects(switchDelta(blocked.cfg, 'molly'), /disabled/);
  assert.deepEqual(blocked.received, [status]);
  const denied = await server(t, (peer, line) => {
    peer.write(line === status ? '00:00:00:00 Stopped\r' : 'Error invalid timeline\r');
  });
  await assert.rejects(switchDelta(denied.cfg, 'molly'), /invalid timeline/);
  assert.deepEqual(denied.received, [status, 'STOP TL=3']);
  const closed = await server(t, peer => peer.end('OK\r\n'));
  await assert.rejects(switchDelta(closed.cfg, 'molly'), /closed/);
  assert.deepEqual(closed.received, [status]);
});

test('timeout on unrecognized response or wrong position never advances', async t => {
  const unknown = await server(t, peer => peer.write('OK\r\n'));
  const wrong = await server(t, (peer, line) => {
    if (line === status) peer.write('Stopped 00:01:02:03\r\n');
  });
  await Promise.all([
    assert.rejects(switchDelta(unknown.cfg, 'pelagia'), /Unrecognized reply/),
    assert.rejects(switchDelta(wrong.cfg, 'pelagia'), /seek failed.*00:01:02:03/)
  ]);
  assert.deepEqual(unknown.received, [status]);
  assert.deepEqual(wrong.received.filter(line => line !== status),
    ['STOP TL=3', 'GOTOTIME 00:05:17:29 29.97 TL=3']);
});

async function webService(t, respond) {
  const received = [];
  const listener = require('node:http').createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    const path = url.pathname;
    const params = Object.fromEntries(url.searchParams);
    received.push({path, params, method: req.method});
    const data = respond(path.split('/').pop(), res, received.length);
    if (data !== undefined) res.end(JSON.stringify({status: 0, data}));
  });
  listener.listen(0, config.host);
  await once(listener, 'listening');
  t.after(() => listener.close());
  return {cfg: {...config, protocol: 'http', fps: 30, port: listener.address().port}, received};
}

const stopped = {time: '00:00:10:11', mode: 'Stopped'};
const playing = {time: '00:00:11:11', mode: 'Playing'};

test('DWS is opt-in and requires an integer FPS for gotoTime', async () => {
  assert.equal(validateDelta({...config, protocol: 'http', fps: 30}).port, 80);
  assert.throws(() => validateDelta({...config, protocol: 'http'}), /whole-number/);
  assert.throws(() => validateDelta({...config, protocol: 'https'}), /TCP or HTTP/);
  await assert.rejects(probeDelta({...config, protocol: 'file'}), /TCP or HTTP/);
});

test('DWS probe is a single read-only status call', async t => {
  const {cfg, received} = await webService(t, () => playing);
  assert.equal((await probeDelta({...cfg, fps: '', molly: '', pelagia: ''})).time, playing.time);
  assert.deepEqual(received, [{path: '/api/delta/rpc/getShortStatus', params: {tl: '3', smpte: 'true'}, method: 'GET'}]);
});

test('DWS stop and seek are verified before optional playback', async t => {
  for (const play of [true, false]) {
    const replies = [playing, playing, stopped, stopped, {time: config.pelagia, mode: 'Stopped'},
      {time: '00:05:18:01', mode: 'Playing'}];
    const {cfg, received} = await webService(t, rpc => rpc === 'getShortStatus' ? replies.shift() : true);
    assert.equal((await switchDelta({...cfg, play}, 'pelagia')).state, play ? 'playing' : 'stopped');
    const rpc = ['getShortStatus', 'stop', 'getShortStatus', 'getShortStatus', 'gotoTime', 'getShortStatus', 'getShortStatus'];
    if (play) rpc.push('play', 'getShortStatus');
    assert.deepEqual(received, rpc.map(method => ({
      method: 'GET', path: '/api/delta/rpc/' + method,
      params: {tl: '3', ...(method === 'getShortStatus' ? {smpte: 'true'}
        : method === 'gotoTime' ? {time: config.pelagia, frameRate: '30'} : {})}
    })));
  }
});

test('DWS rejects redirects and malformed or oversized replies before control', async t => {
  for (const [send, reason] of [
    [res => res.writeHead(302, {Location: '/moved'}).end(), /HTTP 302/],
    [res => res.end('sign in'), /Expected JSON/],
    [res => res.end('x'.repeat(8500)), /long response/],
    [res => res.end(JSON.stringify({status: 1, data: playing})), /rejected/],
    [res => res.end(JSON.stringify({status: 0, data: {time: '230', mode: 'Stopped'}})), /SMPTE/],
  ]) {
    const {cfg, received} = await webService(t, (_, res) => { send(res); });
    await assert.rejects(switchDelta(cfg, 'molly'), reason);
    assert.equal(received.length, 1);
  }
});

test('DWS never replays or falls back after failed control', async t => {
  const {cfg, received} = await webService(t, rpc => rpc === 'getShortStatus' ? playing : false);
  await assert.rejects(switchDelta(cfg, 'pelagia'), /stop failed.*DeltaGUI/);
  assert.deepEqual(received.map(x => x.path), ['/api/delta/rpc/getShortStatus', '/api/delta/rpc/stop']);
});
