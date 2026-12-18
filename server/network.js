// Addresses: which host names the server answers to, which requests come from this machine, and
// the network address other devices can reach it at.
'use strict';

const fs = require('fs');
const os = require('os');
const { PORT, PUBLIC_URL, ALLOWED_HOSTS, IN_CONTAINER } = require('./config');

// Requests from the server machine itself (the console opens there on start). The Host header
// has to name localhost as well: a web page that rebinds its own domain to 127.0.0.1 (DNS
// rebinding) connects from a local address but keeps its domain in Host. Requests that came
// through a reverse proxy (X-Forwarded-For) are never local.
const isLocalAddress = (a) => /^(::1|127\.\d+\.\d+\.\d+|::ffff:127\.\d+\.\d+\.\d+)$/.test(String(a || ''));
const isLocalHost = (host) => /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])(:\d+)?$/i.test(String(host || ''));
const isLocalRequest = (handshake) =>
  isLocalAddress(handshake.address) && isLocalHost(handshake.headers.host) && !handshake.headers['x-forwarded-for'];

// Only names of the local network: a web page on the internet that points its own domain at the
// server's address (DNS rebinding) sends that domain in Host and is refused. Allowed are IP
// addresses, localhost, names without a dot (router DNS), names ending in a local network domain,
// this computer's name, PUBLIC_URL and ALLOWED_HOSTS. No Host header (old non-browser clients): allowed.
const LOCAL_SUFFIXES = ['.local', '.lan', '.home', '.home.arpa', '.internal', '.localdomain', '.fritz.box'];
function hostAllowed(hostHeader) {
  if (!hostHeader) return true;
  let host;
  try {
    host = new URL(`http://${hostHeader}`).hostname.toLowerCase().replace(/\.$/, '');
  } catch {
    return false;
  }
  if (host.startsWith('[') || /^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return true; // IPv6 / IPv4 address
  if (host === 'localhost' || !host.includes('.')) return true;
  if (LOCAL_SUFFIXES.some((s) => host.endsWith(s))) return true;
  if (host === os.hostname().toLowerCase()) return true;
  if (PUBLIC_URL) {
    try {
      if (host === new URL(PUBLIC_URL).hostname.toLowerCase()) return true;
    } catch {}
  }
  return ALLOWED_HOSTS.some((a) => (a.startsWith('.') ? host.endsWith(a) : host === a));
}
const refusedHosts = new Set(); // log each refused name once
function refuseHost(host) {
  if (refusedHosts.size < 100 && !refusedHosts.has(host)) {
    refusedHosts.add(host);
    console.warn(`Refused a request for the address "${String(host).slice(0, 100)}": not a name of the local network. Own names: ALLOWED_HOSTS (docs/setup.md).`);
  }
}

// Same origin only: other web pages must not open a socket to the game (cross-site WebSocket).
// Requests without Origin (non-browser clients) are allowed; they cannot act for a user's browser.
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try {
    const o = new URL(origin);
    return o.host === req.headers.host || (!!PUBLIC_URL && o.origin === new URL(PUBLIC_URL).origin);
  } catch {
    return false;
  }
}

// Interface of the default route (Linux): the one phones on the same network can reach.
function defaultRouteInterface() {
  try {
    for (const line of fs.readFileSync('/proc/net/route', 'utf8').split('\n').slice(1)) {
      const [iface, dest] = line.trim().split(/\s+/);
      if (dest === '00000000') return iface;
    }
  } catch { /* not Linux */ }
  return null;
}

// Virtual interfaces of VMs, containers and VPNs: not reachable from phones.
const VIRTUAL_IF = /docker|veth|br-|virbr|vmnet|vbox|lxcbr|lxdbr|podman|cni|flannel|tun|tap|wg|zt|tailscale|utun/i;

function lanAddress() {
  const candidates = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    for (const a of list || []) {
      if (a.family === 'IPv4' && !a.internal) candidates.push({ name, address: a.address });
    }
  }
  // The default-route interface first, then typical home-network ranges; VM/docker/VPN last.
  const route = defaultRouteInterface();
  const score = (c) =>
    (c.name === route && !VIRTUAL_IF.test(c.name) ? 10 : 0) +
    (/^192\.168\./.test(c.address) ? 3 : /^10\./.test(c.address) ? 2 : /^172\./.test(c.address) ? 1 : 0) -
    (VIRTUAL_IF.test(c.name) ? 5 : 0);
  candidates.sort((a, b) => score(b) - score(a));
  return candidates[0] ? candidates[0].address : 'localhost';
}

// This computer's IPv4 addresses that phones can reach (no loopback, VM, Docker or VPN interfaces).
function lanAddresses() {
  const out = [];
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    if (VIRTUAL_IF.test(name)) continue;
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal) out.push(a);
  }
  return out;
}

// Address other devices (phones, dashboard) can reach this server at.
function baseUrl(hostHeader) {
  if (PUBLIC_URL) return PUBLIC_URL.replace(/\/+$/, '');
  let host = '', port = String(PORT);
  // Only a plain host[:port] is taken over into links and QR codes.
  const m = /^(\[[0-9a-f:.]+\]|[a-z0-9.-]+)(?::(\d{1,5}))?$/i.exec(String(hostHeader || ''));
  if (m) { host = m[1]; if (m[2]) port = m[2]; }
  // If the display was opened via localhost, phones can't use that — use the LAN IP instead.
  // In a container that IP is internal: keep the address the page was opened with.
  let useHost = host;
  if (!host || isLocalHost(host)) useHost = IN_CONTAINER ? host || 'localhost' : lanAddress();
  const portPart = port === '80' ? '' : ':' + port;
  return `http://${useHost}${portPart}`;
}

function joinUrl(hostHeader) {
  return baseUrl(hostHeader) + '/play';
}

module.exports = { isLocalRequest, hostAllowed, refuseHost, sameOrigin, lanAddress, lanAddresses, baseUrl, joinUrl };
