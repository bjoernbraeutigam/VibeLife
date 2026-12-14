// Local name in the network: the server answers mDNS queries for <MDNS_NAME>.local and the console
// shows http://<name>.local:<port>/play as a second address. A second server takes <name>-2.local.
// The name comes from MDNS_NAME or from the console (which wins and is kept across restarts).
'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('crypto');
const { startServer, waitFor, admin, call, nextState } = require('./helpers');

// Asks for name.local over multicast DNS; resolves with the A record's address (null after 3 s).
function resolveMdns(host) {
  const mdns = require('multicast-dns')();
  return new Promise((resolve) => {
    const done = (v) => { clearTimeout(timer); clearInterval(again); mdns.destroy(); resolve(v); };
    const timer = setTimeout(() => done(null), 3000);
    mdns.on('response', (r) => {
      const a = (r.answers || []).find((x) => x.type === 'A' && x.name === host);
      if (a) done(a.data);
    });
    const ask = () => mdns.query({ questions: [{ name: host, type: 'A' }] });
    const again = setInterval(ask, 500);
    ask();
  });
}

const joinInfo = async (srv) => (await fetch(srv.url + '/api/join-info')).json();

test('the server answers for its .local name, a second one takes name-2', async () => {
  const name = 'vltest-' + crypto.randomBytes(3).toString('hex');
  const a = await startServer({ env: { MDNS_NAME: name } });
  let b;
  try {
    await waitFor(() => a.log().includes(`${name}.local`), 5000);
    assert.ok(await resolveMdns(`${name}.local`), 'name resolves');
    const info = await joinInfo(a);
    assert.equal(info.localUrl, `http://${name}.local:${a.port}/play`);

    b = await startServer({ env: { MDNS_NAME: name } });
    await waitFor(() => b.log().includes(`${name}-2.local`), 5000);
    assert.equal((await joinInfo(b)).localUrl, `http://${name}-2.local:${b.port}/play`);
  } finally {
    await a.stop();
    if (b) await b.stop();
  }
});

test('MDNS_NAME=0 or an invalid name: no local name', async () => {
  for (const MDNS_NAME of ['0', 'not a name']) {
    const srv = await startServer({ env: { MDNS_NAME } });
    try {
      assert.equal((await joinInfo(srv)).localUrl, null);
      assert.doesNotMatch(srv.log(), /Local name/);
    } finally {
      await srv.stop();
    }
  }
});

test('the console sets the name, turns it off and keeps it across a restart', async () => {
  const name = 'vltest-' + crypto.randomBytes(3).toString('hex');
  let srv = await startServer(); // MDNS_NAME=0: off
  try {
    let gm = await admin(srv);
    assert.equal(gm.last.localHost, null);
    assert.equal((await call(gm, 'admin:settings', { mdnsName: 'not valid!' })).error, 'err.mdnsInvalid');
    assert.deepEqual(await call(gm, 'admin:settings', { mdnsName: `${name}.local` }), { ok: true });
    let st = await nextState(gm, (s) => s.localHost === `${name}.local`);
    assert.equal(st.localName, name);
    assert.ok(await resolveMdns(`${name}.local`), 'name resolves');
    assert.equal((await joinInfo(srv)).localUrl, `http://${name}.local:${srv.port}/play`);

    // Kept across a restart, even though MDNS_NAME says off.
    const { dir } = srv;
    await srv.stop();
    srv = await startServer({ dir });
    gm = await admin(srv);
    await nextState(gm, (s) => s.localHost === `${name}.local`);

    // Empty: off.
    await call(gm, 'admin:settings', { mdnsName: '' });
    st = await nextState(gm, (s) => s.localName === '' && !s.localHost);
    assert.equal((await joinInfo(srv)).localUrl, null);
  } finally {
    await srv.stop();
  }
});

// Another device in the network that answers for name with its own address (like a VibeLife server
// in Docker). skip: how many queries it leaves unanswered first (lost packets).
function otherDevice(name, { skip = 0 } = {}) {
  const mdns = require('multicast-dns')({ reuseAddr: true });
  let seen = 0;
  mdns.on('query', (q) => {
    if (!(q.questions || []).some((x) => x.name === name)) return;
    if (seen++ < skip) return;
    mdns.respond({ answers: [{ name, type: 'A', ttl: 120, data: '10.99.99.99' }] });
  });
  return { stop: () => mdns.destroy() };
}

test('a name used by another device: the server takes name-2', async () => {
  const name = 'vltest-' + crypto.randomBytes(3).toString('hex');
  const other = otherDevice(`${name}.local`);
  const srv = await startServer({ env: { MDNS_NAME: name } });
  try {
    await waitFor(() => srv.log().includes(`${name}-2.local`), 5000);
    assert.match(srv.log(), new RegExp(`${name}\\.local is used by 10\\.99\\.99\\.99`));
    assert.equal((await joinInfo(srv)).localUrl, `http://${name}-2.local:${srv.port}/play`);
  } finally {
    other.stop();
    await srv.stop();
  }
});

test('the other device\'s answers to the probe get lost: the server notices later and moves on', async () => {
  const name = 'vltest-' + crypto.randomBytes(3).toString('hex');
  const other = otherDevice(`${name}.local`, { skip: 3 }); // all three probe queries unanswered
  const srv = await startServer({ env: { MDNS_NAME: name } });
  try {
    await waitFor(() => srv.log().includes(`http://${name}.local:`), 5000); // claimed first
    await waitFor(() => srv.log().includes(`${name}-2.local`), 8000);
    assert.match(srv.log(), /also used by 10\.99\.99\.99, trying the next name/);
    assert.equal((await joinInfo(srv)).localUrl, `http://${name}-2.local:${srv.port}/play`);
  } finally {
    other.stop();
    await srv.stop();
  }
});
