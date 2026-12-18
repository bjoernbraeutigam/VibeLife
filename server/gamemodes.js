// Game modes (formats): one JSON file each in GAMEMODES_DIR (gamemodes/, see gamemodes/README.md),
// read at start. The file name is the id. 'custom' = life set by hand, always offered.
// Names come from the files; the pages translate only the custom format by id (public/i18n.js).
'use strict';

const fs = require('fs');
const path = require('path');
const { GAMEMODES_DIR } = require('./config');

// Reads and checks the mode files; a file that is not valid is skipped with a warning.
// Returns [{ id, name, life, shared }] sorted by "order", then name, with 'custom' last.
function loadGameModes(dir) {
  const modes = [];
  let files = [];
  try {
    files = fs.readdirSync(dir).filter((f) => f.endsWith('.json')).sort();
  } catch (e) {
    console.warn(`Game modes: cannot read ${dir} (${e.code || e.message}), only the custom life total is offered.`);
  }
  for (const file of files) {
    const id = file.slice(0, -'.json'.length);
    const skip = (why) => console.warn(`Game modes: ${file} skipped: ${why}.`);
    if (!/^[a-z0-9-]{1,40}$/.test(id) || id === 'custom') { skip('the file name must be lowercase letters, digits and - (not "custom")'); continue; }
    let m;
    try {
      m = JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    } catch (e) {
      skip(`not valid JSON (${e.message})`);
      continue;
    }
    if (!m || typeof m !== 'object' || Array.isArray(m)) { skip('not a JSON object'); continue; }
    const name = typeof m.name === 'string' ? m.name.trim().slice(0, 80) : '';
    if (!name) { skip('"name" is missing'); continue; }
    if (!Number.isInteger(m.life) || m.life < 1 || m.life > 999) { skip('"life" must be a whole number from 1 to 999'); continue; }
    if (m.sharedLife !== undefined && typeof m.sharedLife !== 'boolean') { skip('"sharedLife" must be true or false'); continue; }
    if (m.order !== undefined && !Number.isFinite(m.order)) { skip('"order" must be a number'); continue; }
    modes.push({ id, name, life: m.life, shared: m.sharedLife === true, order: m.order ?? Infinity });
  }
  modes.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
  return [...modes.map(({ order, ...m }) => m), { id: 'custom', name: 'Custom life total', life: null }];
}

const FORMATS = loadGameModes(GAMEMODES_DIR);
const formatById = (id) => FORMATS.find((f) => f.id === id);

module.exports = { FORMATS, formatById };
