// Local name (mDNS): answers multicast DNS queries for <name>.local with this computer's network
// address, so phones and the TV can open http://vibelife.local:3000 instead of the IP. If another
// device already uses the name, the next free one is taken (vibelife-2.local …). Needs UDP port 5353.
// Also announces the service _vibelife._tcp (DNS-SD), so apps (Android TV) find every VibeLife
// server in the network with its port and version.
'use strict';

const { PORT, VERSION, MDNS_DEFAULT, mdnsName } = require('./config');
const { store } = require('./state');
const { lanAddresses } = require('./network');

const SERVICE = '_vibelife._tcp.local';
const SERVICES = '_services._dns-sd._udp.local';
let mdnsHost = null; // e.g. 'vibelife.local' once the name is ours
let mdns = null; // the running responder
let mdnsRun = 0; // counts restarts: timers of an old run do nothing
let mdnsError = null; // why the name is not available (e.g. the port is blocked)
// A server that finds its new name also answered by another device within this time gives it up.
const MDNS_YIELD_MS = 15000;
// Called whenever the name or its error changes (the server sends the new state to all clients).
let broadcast = () => {};
const onChange = (fn) => { broadcast = fn; };
const status = () => ({ host: mdnsHost, error: mdnsError });

// The configured name: from the console (settings.mdnsName, '' = off) or else MDNS_NAME.
function localName() {
  const v = store.state.settings.mdnsName;
  return typeof v === 'string' && mdnsName(v) !== null ? mdnsName(v) : MDNS_DEFAULT;
}

function ipv4ToInt(ip) {
  return ip.split('.').reduce((n, x) => (n << 8) + Number(x), 0) >>> 0;
}
// Records with TTL 0 ("goodbye"): devices forget the name and the service at once.
function goodbye(host) {
  const label = host.replace(/\.local$/, '');
  return [
    ...lanAddresses().map((a) => ({ name: host, type: 'A', ttl: 0, data: a.address })),
    { name: SERVICE, type: 'PTR', ttl: 0, data: `VibeLife (${label}).${SERVICE}` },
  ];
}

// Before the process ends: say goodbye, so Android TV removes this server from its list.
function mdnsGoodbye(done) {
  if (!mdns || !mdnsHost) return done();
  const t = setTimeout(done, 300);
  mdns.respond({ answers: goodbye(mdnsHost) }, () => { clearTimeout(t); done(); });
}

// Stops the responder (saying goodbye for the claimed name) and starts it with the configured name.
function restartMdns() {
  const run = ++mdnsRun;
  if (mdns) {
    const old = mdns;
    if (mdnsHost) old.respond({ answers: goodbye(mdnsHost) }, () => old.destroy());
    else old.destroy();
    mdns = null;
  }
  if (mdnsHost) mdnsHost = null;
  mdnsError = null;
  broadcast();
  const base = localName();
  if (!base) return;
  try {
    mdns = require('multicast-dns')({ reuseAddr: true });
  } catch (e) {
    console.log(`  Local name (mDNS):     not available (${e.message})`);
    mdnsError = e.message;
    return;
  }
  const own = mdns;
  let host = null; // name being probed, then claimed
  let n = 1; // vibelife.local, vibelife-2.local …
  let conflict = null; // address of another device that answers for the name being probed
  let claimedAt = 0;
  // The address in the asker's own network first; all of them if none matches.
  const answersFor = (from) => {
    const list = lanAddresses();
    const near = list.filter((a) => a.netmask && from && (ipv4ToInt(a.address) & ipv4ToInt(a.netmask)) === (ipv4ToInt(from) & ipv4ToInt(a.netmask)));
    return (near.length ? near : list).map((a) => ({ name: host, type: 'A', ttl: 120, flush: true, data: a.address }));
  };
  // DNS-SD: the instance "VibeLife (vibelife)._vibelife._tcp.local" points to host and port.
  const instance = () => `VibeLife (${host.replace(/\.local$/, '')}).${SERVICE}`;
  const ptr = (ttl = 4500) => ({ name: SERVICE, type: 'PTR', ttl, data: instance() });
  const srvTxt = (ttl = 120) => [
    { name: instance(), type: 'SRV', ttl, flush: true, data: { port: PORT, target: host, priority: 0, weight: 0 } },
    { name: instance(), type: 'TXT', ttl: ttl * 37, flush: true, data: [`version=${VERSION}`, 'path=/dash'] },
  ];
  own.on('error', (e) => {
    console.log(`  Local name (mDNS):     not available (${e.code || e.message})`);
    try { own.destroy(); } catch {}
    if (mdns === own) { mdns = null; mdnsHost = null; mdnsError = e.code || e.message; broadcast(); }
  });
  own.on('warning', () => {});
  own.on('response', (res) => {
    if (run !== mdnsRun || !host) return;
    const theirs = (res.answers || []).filter((a) => a.type === 'A' && String(a.name).toLowerCase() === host);
    if (!theirs.length) return;
    // While probing this server does not answer yet: any answer means the name is taken.
    if (!mdnsHost) { conflict = conflict || theirs[0].data; return; }
    // Claimed: an answer with another device's address means two servers use the name. The one that
    // came last (claimed it within the last few seconds, a probe answer was lost) moves on.
    const mine = new Set(lanAddresses().map((a) => a.address));
    const other = theirs.find((a) => !mine.has(a.data));
    if (!other) return;
    if (Date.now() - claimedAt < MDNS_YIELD_MS) {
      console.log(`  Local name (mDNS):     ${host} is also used by ${other.data}, trying the next name`);
      own.respond({ answers: goodbye(host).filter((r) => r.type === 'PTR') }); // our service entry only
      mdnsHost = null;
      broadcast();
      n++;
      probe();
    } else if (!warned.has(other.data)) {
      warned.add(other.data);
      console.log(`  Local name (mDNS):     ${host} is also answered by ${other.data} (that server should use another name)`);
    }
  });
  const warned = new Set();
  own.on('query', (q, rinfo) => {
    if (run !== mdnsRun || !mdnsHost) return;
    const addr = answersFor(rinfo.address);
    if (!addr.length) return;
    const answers = [];
    const additionals = [];
    const lc = (x) => String(x.name).toLowerCase();
    const is = (x, ...types) => types.includes(x.type) || x.type === 'ANY';
    for (const x of q.questions || []) {
      if (lc(x) === mdnsHost && is(x, 'A')) answers.push(...addr);
      else if (lc(x) === SERVICE.toLowerCase() && is(x, 'PTR')) { answers.push(ptr()); additionals.push(...srvTxt(), ...addr); }
      else if (lc(x) === instance().toLowerCase() && is(x, 'SRV', 'TXT')) { answers.push(...srvTxt()); additionals.push(...addr); }
      else if (lc(x) === SERVICES && is(x, 'PTR')) answers.push({ name: SERVICES, type: 'PTR', ttl: 4500, data: SERVICE });
    }
    if (!answers.length) return;
    // Port 5353: answer to everyone (multicast); other ports are simple resolvers that want a direct reply.
    if (rinfo.port === 5353) own.respond({ answers, additionals });
    else own.respond({ id: q.id, questions: q.questions, answers, additionals }, { port: rinfo.port, address: rinfo.address });
  });
  // Ask for the name three times, 250 ms apart (one lost packet must not hide another server); if
  // nobody else answers, it is ours.
  const probe = () => {
    host = `${base}${n > 1 ? '-' + n : ''}.local`;
    conflict = null;
    const probing = host;
    const ask = (i) => {
      if (run !== mdnsRun || host !== probing || mdnsHost) return;
      own.query({ questions: [{ name: host, type: 'A' }] });
      if (i < 2) setTimeout(() => ask(i + 1), 250).unref();
    };
    ask(0);
    setTimeout(() => {
      if (run !== mdnsRun || host !== probing) return;
      if (conflict) console.log(`  Local name (mDNS):     ${host} is used by ${conflict}`);
      if (conflict && n < 9) { n++; return probe(); }
      if (conflict) { console.log('  Local name (mDNS):     all names taken'); mdnsError = 'taken'; broadcast(); return; }
      mdnsHost = host;
      claimedAt = Date.now();
      // Ask once more after 1 and 4 s: another server whose answer to the probe got lost answers
      // now, and this one moves on (see 'response').
      for (const ms of [1000, 4000]) {
        setTimeout(() => {
          if (run === mdnsRun && mdnsHost === probing) own.query({ questions: [{ name: probing, type: 'A' }] });
        }, ms).unref();
      }
      const answers = answersFor(null);
      if (answers.length) own.respond({ answers: [...answers, ptr(), ...srvTxt()] }); // announce
      console.log(`  Local name (mDNS):     http://${mdnsHost}${PORT === 80 ? '' : ':' + PORT}/`);
      broadcast(); // consoles show the new address
    }, 1000).unref();
  };
  probe();
}

module.exports = { onChange, status, localName, restartMdns, mdnsGoodbye };
