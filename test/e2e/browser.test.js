// Browser tests (Playwright, Chromium): console, dashboard and phones as people use them.
// Needs the browser once: npx playwright install chromium
'use strict';

const { test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { startServer, PIN } = require('../helpers');

let chromium, devices;
try {
  ({ chromium, devices } = require('playwright'));
} catch {
  /* not installed: the tests are skipped */
}
const skip = !chromium && 'playwright is not installed (npm install, npx playwright install chromium)';

let browser, srv, errors, contexts;
before(async () => {
  if (skip) return;
  browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
});
after(async () => { if (browser) await browser.close(); });

// Every test gets its own server and browser contexts, so the order of the tests doesn't matter.
// run(fn): setup, fn, then close the pages before the server stops, and check for page errors.
async function run(fn) {
  srv = await startServer();
  errors = [];
  contexts = [];
  try {
    await fn();
  } finally {
    for (const c of contexts) await c.close();
    await srv.stop();
  }
  assert.deepEqual(errors, [], 'no script errors or CSP violations in the pages');
}

async function page(name, options = {}) {
  const ctx = await browser.newContext(options);
  contexts.push(ctx);
  const p = await ctx.newPage();
  p.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  p.on('console', (m) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) errors.push(`${name}: ${m.text()}`); });
  return p;
}
const phone = (name) => page(name, { ...devices['iPhone 13'] });

async function console_() {
  const p = await page('console', { viewport: { width: 1300, height: 900 } });
  await p.goto(srv.url + '/admin');
  await p.fill('#pinInput', PIN);
  await p.press('#pinInput', 'Enter');
  await p.waitForSelector('#adminView:not(.hidden)');
  return p;
}

async function join(p, name) {
  await p.goto(srv.url + '/play');
  await p.waitForSelector('#joinScreen:not(.hidden)');
  await p.fill('#nameInput', name);
  await p.click('.swatch:not(.taken) >> nth=0');
  await p.click('#joinBtn');
  await p.waitForSelector('#waitScreen:not(.hidden)');
}

const start = async (gm) => gm.click('[data-act="0"]');

test('a full game: join, start, life and commander damage, dashboard, winner', { skip }, () => run(async () => {
  const dash = await page('dashboard', { viewport: { width: 1600, height: 900 } });
  await dash.goto(srv.url + '/dash');
  const gm = await console_();
  const xss = '<img src=x onerror=__xss=1>'; // fits the 28 characters of a name
  const ps = [];
  for (const n of ['Anna', xss, 'Chris']) { const p = await phone(n); await join(p, n); ps.push(p); }
  await dash.waitForFunction((n) => document.querySelector('#lobbyList').textContent.includes(n), xss);

  await start(gm);
  for (const p of ps) await p.waitForSelector('#gameScreen:not(.hidden)');
  assert.equal(await ps[0].textContent('#gLife'), '40');
  await ps[0].click('.lbtn[data-d="-5"]');
  await ps[0].click('.lbtn[data-d="-1"]');
  await ps[0].locator('.cbtn[data-d="1"]').first().click();
  await ps[0].waitForFunction(() => document.querySelector('#gLife').textContent === '33');
  await dash.waitForFunction(() => document.body.textContent.includes('33'));

  for (const p of ps.slice(1)) for (let k = 0; k < 8; k++) await p.click('.lbtn[data-d="-5"]');
  await dash.waitForFunction(() => document.body.textContent.includes('Anna') && document.querySelector('#winner:not(.hidden), .win-chip'));

  for (const p of [dash, gm, ...ps]) assert.equal(await p.evaluate(() => window.__xss), undefined, 'name is shown as text');
}));

test('device switch via the claim QR code', { skip }, () => run(async () => {
  const gm = await console_();
  const old = await phone('old');
  await join(old, 'Anna');
  await join(await phone('other'), 'Ben');
  await start(gm);
  await old.waitForSelector('#gameScreen:not(.hidden)');
  await gm.click('[data-claim] >> nth=0');
  await gm.waitForSelector('#claimModal:not(.hidden)');
  const url = (await gm.textContent('#claimUrl')).replace(/^http:\/\/[^/]+/, srv.url);
  const fresh = await phone('new');
  await fresh.goto(url);
  await fresh.waitForSelector('#gameScreen:not(.hidden)');
  assert.match(await fresh.textContent('#gName'), /Anna/);
  await old.waitForSelector('#noticeScreen:not(.hidden)');
}));

test('two commanders: the switch adds a second counter for opponents', { skip }, () => run(async () => {
  const gm = await console_();
  const anna = await phone('Anna');
  const ben = await phone('Ben');
  await join(anna, 'Anna');
  await join(ben, 'Ben');
  await ben.check('#waitScreen .partner-toggle');
  await start(gm);
  await anna.waitForSelector('#gameScreen:not(.hidden)');
  await anna.waitForSelector('.cmd-row.partner');
  await anna.locator('.cbtn[data-slot="2"][data-d="1"]').first().click();
  await anna.waitForFunction(() => document.querySelector('#gLife').textContent === '39');
}));

test('shared phone: two players on one screen', { skip }, () => run(async () => {
  const gm = await console_();
  const p = await phone('shared');
  await p.goto(srv.url + '/play');
  await p.waitForSelector('#joinScreen:not(.hidden)');
  await p.click('#joinScreen .seat-add');
  await p.waitForSelector('.shared iframe >> nth=1');
  for (const [i, name] of [[0, 'Anna'], [1, 'Ben']]) {
    const f = p.frameLocator(`.shared iframe >> nth=${i}`);
    await f.locator('#joinScreen:not(.hidden)').waitFor();
    await f.locator('#nameInput').fill(name);
    await f.locator('.swatch:not(.taken)').first().click();
    await f.locator('#joinBtn').click();
    await f.locator('#waitScreen:not(.hidden)').waitFor();
  }
  await start(gm);
  const ben = p.frameLocator('.shared iframe >> nth=1');
  await ben.locator('#gameScreen:not(.hidden)').waitFor();
  await ben.locator('.lbtn[data-d="-5"]').click();
  await ben.locator('#gLife', { hasText: '35' }).waitFor();
  assert.equal(await p.frameLocator('.shared iframe >> nth=0').locator('#gLife').textContent(), '40');
}));

test('console: wrong PIN is refused, firewall hint opens on click only', { skip }, () => run(async () => {
  const p = await page('console', { viewport: { width: 1300, height: 900 } });
  await p.goto(srv.url + '/admin');
  await p.fill('#pinInput', '0000');
  await p.press('#pinInput', 'Enter');
  await p.waitForFunction(() => document.querySelector('#pinError').textContent.trim() !== '');
  assert.equal(await p.isVisible('#adminView'), false);
  await p.fill('#pinInput', PIN);
  await p.press('#pinInput', 'Enter');
  await p.waitForSelector('#adminView:not(.hidden)');
  assert.equal(await p.$eval('.ci-help', (d) => d.open), false);
  await p.click('.ci-help summary');
  assert.equal(await p.$eval('.ci-help', (d) => d.open), true);
  assert.match(await p.textContent('.ci-help'), new RegExp(`ufw allow ${srv.port}/tcp`));
  const dash = await page('dashboard');
  await dash.goto(srv.url + '/dash');
  assert.equal(await dash.isVisible('.ci-help'), false, 'no hint on the dashboard');
}));

test('about page: components and licenses, reachable from phone and console', { skip }, () => run(async () => {
  const p = await phone('phone');
  await p.goto(srv.url + '/play');
  await p.waitForSelector('#joinScreen:not(.hidden)');
  await p.click('#joinScreen .about-link');
  await p.waitForSelector('.about-table');
  const text = await p.textContent('#groups');
  for (const name of ['express', 'socket.io', 'qrcode', '@fontsource/cinzel', 'tailwindcss', 'Electrobun', 'Bun']) {
    assert.ok(text.includes(name), name);
  }
  assert.match(await p.textContent('#appLine'), /GPL-3\.0/);
  await p.click('#backLink');
  await p.waitForSelector('#joinScreen:not(.hidden)');
  const evil = await page('evil');
  await evil.goto(srv.url + '/about?from=//evil.example');
  assert.equal(await evil.getAttribute('#backLink', 'href'), '/play', 'no redirect to other sites');
  const gm = await console_();
  await gm.click('.adm-head .about-link');
  await gm.waitForSelector('.about-table');
  await gm.click('#backLink');
  await gm.waitForSelector('#adminView:not(.hidden)');
}));

test('update: a page from another version reloads once with fresh files', { skip }, () => run(async () => {
  const p = await phone('phone');
  await p.goto(srv.url + '/play');
  await p.waitForSelector('#joinScreen:not(.hidden)');
  const version = require('../../package.json').version;
  assert.equal(await p.evaluate(() => localStorage.getItem('vl-version')), version, 'first visit: no reload');
  let loads = 0;
  p.on('load', () => { loads += 1; });
  await p.evaluate(() => localStorage.setItem('vl-version', '0.0.1')); // files from an older version
  await p.reload();
  await p.waitForFunction(() => sessionStorage.getItem('vl-reloaded'));
  await p.waitForSelector('#joinScreen:not(.hidden)');
  await p.waitForTimeout(500);
  assert.equal(loads, 2, 'one extra reload');
  assert.equal(await p.evaluate(() => localStorage.getItem('vl-version')), version);
}));
