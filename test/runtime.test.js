// The builds ship only the dependency files found by scripts/runtime-files.mjs. This prunes a copy of
// the app like the desktop build and the container do, and runs the server and security tests on it:
// a file the app needs but the analysis missed makes them fail.
'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');

const ROOT = path.join(__dirname, '..');

test('the pruned app passes the server and security tests', { timeout: 180000 }, () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vibelife-pruned-'));
  try {
    for (const f of ['server.js', 'server', 'package.json', 'public', 'gamemodes', 'node_modules']) {
      fs.cpSync(path.join(ROOT, f), path.join(dir, f), { recursive: true });
    }
    const out = execFileSync(process.execPath, [path.join(ROOT, 'scripts/prune-deps.mjs'), dir], { encoding: 'utf8' });
    assert.match(out, /kept \d+ files/);
    assert.ok(!fs.existsSync(path.join(dir, 'node_modules/@types')), 'type definitions removed');
    assert.ok(!fs.existsSync(path.join(dir, 'node_modules/yargs')), 'qrcode command line tool removed');
    assert.ok(fs.existsSync(path.join(dir, 'node_modules/express/LICENSE')), 'license files kept');

    const r = spawnSync(process.execPath, ['--test', 'test/server.test.js', 'test/security.test.js', 'test/gamemodes.test.js'], {
      cwd: ROOT,
      // NODE_TEST_CONTEXT would make the inner run report to this one instead of running on its own.
      env: { ...process.env, NODE_TEST_CONTEXT: undefined, VIBELIFE_ROOT: dir },
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, r.stdout.split('\n').filter((l) => /^not ok|error|Error/.test(l)).join('\n'));
    const passed = Number((/^# pass (\d+)/m.exec(r.stdout) || [])[1]);
    assert.ok(passed >= 20, `inner tests ran (${passed} passed)`);

  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
