// Shared helpers for the server, the dashboard/console and the player pages.
// Default player names (see VL.randomName): animals and everyday objects.
const NAME_PARTS = {
  en: {
    animals: [
      'Badger', 'Otter', 'Llama', 'Penguin', 'Hedgehog', 'Wombat', 'Platypus', 'Axolotl', 'Capybara', 'Sloth',
      'Raccoon', 'Walrus', 'Narwhal', 'Alpaca', 'Lemur', 'Ferret', 'Pelican', 'Toucan', 'Squirrel', 'Beaver',
      'Moose', 'Panda', 'Gecko', 'Hamster', 'Koala', 'Kangaroo', 'Giraffe', 'Zebra', 'Hippo', 'Rhino', 'Meerkat',
      'Mongoose', 'Armadillo', 'Anteater', 'Aardvark', 'Okapi', 'Tapir', 'Yak', 'Bison', 'Camel', 'Donkey', 'Goat',
      'Sheep', 'Pig', 'Cow', 'Duck', 'Goose', 'Swan', 'Flamingo', 'Parrot', 'Owl', 'Puffin', 'Ostrich', 'Emu',
      'Kiwi', 'Seagull', 'Crow', 'Magpie', 'Hummingbird', 'Woodpecker', 'Peacock', 'Turkey', 'Chicken', 'Frog',
      'Toad', 'Newt', 'Iguana', 'Chameleon', 'Tortoise', 'Crocodile', 'Octopus', 'Squid', 'Jellyfish', 'Lobster',
      'Crab', 'Shrimp', 'Seal', 'Dolphin', 'Orca', 'Manatee', 'Pufferfish', 'Seahorse', 'Starfish', 'Goldfish',
      'Snail', 'Ladybug', 'Bumblebee', 'Beetle', 'Firefly', 'Cricket', 'Moth', 'Caterpillar', 'Fox', 'Wolf', 'Bear',
      'Lynx', 'Mole', 'Bat', 'Chinchilla', 'Rabbit'],
    things: [
      'Teapot', 'Waffle', 'Umbrella', 'Toaster', 'Banjo', 'Pancake', 'Sock', 'Kazoo', 'Spatula', 'Lantern', 'Teacup',
      'Pretzel', 'Pickle', 'Trombone', 'Cupcake', 'Doorknob', 'Muffin', 'Noodle', 'Broom', 'Bagel', 'Cactus',
      'Jellybean', 'Accordion', 'Slipper', 'Ladle', 'Whisk', 'Colander', 'Kettle', 'Saucepan', 'Teaspoon', 'Mitten',
      'Scarf', 'Beanie', 'Bowtie', 'Sweater', 'Backpack', 'Suitcase', 'Bucket', 'Shovel', 'Rake', 'Flowerpot',
      'Doormat', 'Pillow', 'Blanket', 'Toothbrush', 'Hairbrush', 'Comb', 'Bathtub', 'Sponge', 'Plunger', 'Stapler',
      'Paperclip', 'Crayon', 'Pencil', 'Eraser', 'Ruler', 'Notebook', 'Envelope', 'Postcard', 'Balloon', 'Kite',
      'Yo-Yo', 'Frisbee', 'Marble', 'Domino', 'Whistle', 'Tambourine', 'Ukulele', 'Bagpipe', 'Harmonica',
      'Xylophone', 'Cowbell', 'Bongo', 'Biscuit', 'Croissant', 'Donut', 'Dumpling', 'Burrito', 'Taco', 'Meatball',
      'Potato', 'Turnip', 'Pumpkin', 'Radish', 'Coconut', 'Pineapple', 'Avocado', 'Cookie', 'Marshmallow',
      'Lollipop', 'Popcorn', 'Sandwich', 'Cheese', 'Lamp', 'Clock', 'Rocket', 'Tractor', 'Scooter', 'Skateboard',
      'Wheelbarrow'],
    join: (animal, thing) => `${thing} ${animal}`,
  },
  de: {
    animals: [
      'Dachs', 'Otter', 'Lama', 'Pinguin', 'Igel', 'Wombat', 'Schnabeltier', 'Axolotl', 'Capybara', 'Faultier',
      'Waschbär', 'Walross', 'Narwal', 'Alpaka', 'Lemur', 'Frettchen', 'Pelikan', 'Tukan', 'Eichhörnchen', 'Biber',
      'Elch', 'Panda', 'Gecko', 'Hamster', 'Koala', 'Känguru', 'Giraffe', 'Zebra', 'Nilpferd', 'Nashorn',
      'Erdmännchen', 'Mungo', 'Gürteltier', 'Ameisenbär', 'Erdferkel', 'Okapi', 'Tapir', 'Yak', 'Bison', 'Kamel',
      'Esel', 'Ziege', 'Schaf', 'Schwein', 'Kuh', 'Ente', 'Gans', 'Schwan', 'Flamingo', 'Papagei', 'Eule', 'Strauß',
      'Emu', 'Kiwi', 'Möwe', 'Krähe', 'Elster', 'Kolibri', 'Specht', 'Pfau', 'Truthahn', 'Huhn', 'Frosch', 'Kröte',
      'Molch', 'Leguan', 'Chamäleon', 'Schildkröte', 'Krokodil', 'Krake', 'Tintenfisch', 'Qualle', 'Hummer',
      'Krabbe', 'Garnele', 'Robbe', 'Delfin', 'Orca', 'Seekuh', 'Kugelfisch', 'Seepferdchen', 'Seestern',
      'Goldfisch', 'Schnecke', 'Marienkäfer', 'Hummel', 'Käfer', 'Glühwürmchen', 'Grille', 'Motte', 'Raupe', 'Fuchs',
      'Wolf', 'Bär', 'Luchs', 'Maulwurf', 'Fledermaus', 'Chinchilla', 'Kaninchen', 'Murmeltier'],
    things: [
      'Teekanne', 'Waffel', 'Regenschirm', 'Toaster', 'Banjo', 'Pfannkuchen', 'Socke', 'Kazoo', 'Laterne',
      'Teetasse', 'Brezel', 'Gewürzgurke', 'Posaune', 'Muffin', 'Türklinke', 'Nudel', 'Besen', 'Kaktus', 'Akkordeon',
      'Hausschuh', 'Gummiente', 'Kochlöffel', 'Zahnbürste', 'Blumentopf', 'Schöpfkelle', 'Schneebesen',
      'Wasserkocher', 'Kochtopf', 'Teelöffel', 'Fäustling', 'Schal', 'Mütze', 'Fliege', 'Pullover', 'Rucksack',
      'Koffer', 'Eimer', 'Schaufel', 'Harke', 'Fußmatte', 'Kissen', 'Kuscheldecke', 'Haarbürste', 'Kamm',
      'Badewanne', 'Schwamm', 'Pömpel', 'Tacker', 'Büroklammer', 'Bleistift', 'Radiergummi', 'Lineal', 'Notizbuch',
      'Postkarte', 'Luftballon', 'Drachen', 'Jojo', 'Frisbee', 'Murmel', 'Dominostein', 'Tamburin', 'Ukulele',
      'Dudelsack', 'Xylofon', 'Kuhglocke', 'Bongo', 'Keks', 'Croissant', 'Donut', 'Knödel', 'Burrito', 'Taco',
      'Frikadelle', 'Kartoffel', 'Rübe', 'Kürbis', 'Radieschen', 'Kokosnuss', 'Ananas', 'Avocado', 'Marshmallow',
      'Lutscher', 'Popcorn', 'Butterbrot', 'Käse', 'Lampe', 'Wecker', 'Rakete', 'Traktor', 'Roller', 'Skateboard',
      'Schubkarre', 'Hängematte', 'Schneekugel', 'Gießkanne', 'Sofakissen', 'Pantoffel', 'Strohhut', 'Gummistiefel',
      'Zipfelmütze'],
    join: (animal, thing) => `${animal} mit ${thing}`,
  },
};

const VL = {
  colorHex(state, id) {
    const c = state.palette.find((x) => x.id === id);
    return c ? c.hex : '#666';
  },
  // Black or white text, whichever reads better on the given background.
  textOn(hex) {
    const n = parseInt(hex.slice(1), 16);
    const ch = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    const L = 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
    return L > 0.35 ? '#111' : '#fff';
  },
  esc(s) {
    return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  },
  isDead(p, state) {
    const out = (q) => q.life <= 0 || Object.values(q.cmd).some((v) => v >= 21);
    // Two-Headed Giant: when one player loses (e.g. 21 commander damage), the whole team loses.
    if (state && state.settings && state.settings.sharedLife && p.team) return state.players.some((q) => q.team === p.team && out(q));
    return out(p);
  },
  // Commander damage that p received from the opponent's commander n (1 or 2).
  cmdValue(p, fromId, n = 1) {
    return p.cmd[n === 2 ? `${fromId}:2` : fromId] || 0;
  },
  // ---------- updates
  // Version of the files this browser last loaded (sent to the server for the action log).
  clientVersion() {
    try { return localStorage.getItem('vl-version') || ''; } catch { return ''; }
  },
  // Every state carries the server version. A page whose files come from another version (an update,
  // or the browser cache) fetches its files again past the cache and reloads – once per version.
  checkVersion(version) {
    if (typeof window === 'undefined' || !version) return false;
    if (!VL.pageVersion) {
      let known = null;
      try { known = localStorage.getItem('vl-version'); } catch {}
      VL.pageVersion = version;
      // First visit: the files were just loaded, so nothing to refresh.
      if (known === null || known === version) {
        try { localStorage.setItem('vl-version', version); } catch {}
        return false;
      }
    } else if (VL.pageVersion === version) return false;
    try {
      localStorage.setItem('vl-version', version);
      if (sessionStorage.getItem('vl-reloaded') === version) return false; // reloaded already: no loop
      sessionStorage.setItem('vl-reloaded', version);
    } catch {
      return false; // no storage: a reload could not tell that it already happened
    }
    const urls = [location.pathname, ...[...document.scripts].map((s) => s.src), ...[...document.querySelectorAll('link[rel="stylesheet"]')].map((l) => l.href)].filter(Boolean);
    Promise.all(urls.map((u) => fetch(u, { cache: 'reload' }).catch(() => {}))).then(() => {
      // A seat of a shared phone reloads the whole split screen.
      try { (window.top || window).location.reload(); } catch { location.reload(); }
    });
    return true;
  },
  teamsUsed(state) {
    return state.players.some((p) => p.team);
  },
  // Opposing sides: one per team (by team number), then every player without a team on their own.
  sides(state) {
    const teams = new Map();
    const solo = [];
    for (const p of state.players) {
      if (!p.team) { solo.push({ team: null, players: [p] }); continue; }
      if (!teams.has(p.team)) teams.set(p.team, { team: p.team, players: [] });
      teams.get(p.team).players.push(p);
    }
    return [...[...teams.values()].sort((a, b) => a.team - b.team), ...solo];
  },
  // The side that is left standing once every other side is out, or null.
  winner(state) {
    if (state.phase !== 'running') return null;
    const sides = VL.sides(state);
    if (sides.length < 2) return null;
    const alive = sides.filter((s) => s.players.some((p) => !VL.isDead(p, state)));
    return alive.length === 1 ? alive[0] : null;
  },
  sideName(side) {
    return side.team ? `Team ${side.team}` : side.players[0].name; // "Team" reads the same in English and German
  },

  // ---------- table & seating
  // Seat positions (0..1 within the table area) for n seats, numbered clockwise from the top left.
  tableLayout(shape, n) {
    const out = [];
    if (shape === 'rect') {
      // Long table: seats along both long sides, top left→right, bottom right→left.
      const top = Math.ceil(n / 2), bottom = n - top;
      for (let i = 0; i < top; i++) out.push({ x: 0.1 + 0.8 * (i + 0.5) / top, y: 0.1 });
      for (let i = 0; i < bottom; i++) out.push({ x: 0.9 - 0.8 * (i + 0.5) / bottom, y: 0.9 });
    } else if (shape === 'square') {
      // Evenly around all four sides.
      for (let i = 0; i < n; i++) {
        const t = ((i + 0.5) / n) * 4, side = Math.floor(t), f = t - side, a = 0.12 + 0.76 * f;
        out.push([{ x: a, y: 0.08 }, { x: 0.92, y: a }, { x: 1 - a, y: 0.92 }, { x: 0.08, y: 1 - a }][side]);
      }
    } else {
      for (let i = 0; i < n; i++) {
        const t = -Math.PI / 2 - Math.PI / n + (i * 2 * Math.PI) / n;
        out.push({ x: 0.5 + 0.42 * Math.cos(t), y: 0.5 + 0.4 * Math.sin(t) });
      }
    }
    return out
      .map((p) => ({ x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000 }))
      .sort((a, b) => VL.seatKey(a) - VL.seatKey(b));
  },
  // Clockwise angle of a seat around the table centre (screen coordinates), counted from the top left.
  seatKey(s) {
    const start = (-160 * Math.PI) / 180;
    return (Math.atan2(s.y - 0.5, s.x - 0.5) - start + 4 * Math.PI) % (2 * Math.PI);
  },
  // Seats in clockwise order around the table, counted from the top left.
  seatOrder(table) {
    return table.seats.map((s, i) => ({ ...s, index: i })).sort((a, b) => VL.seatKey(a) - VL.seatKey(b));
  },
  seatingComplete(state) {
    return state.table.seats.length > 0 && state.table.seats.every((s) => s.pid);
  },
  // Player ids clockwise around the table, starting with startId.
  orderFrom(state, startId) {
    const ids = VL.seatOrder(state.table).map((s) => s.pid).filter(Boolean);
    const k = Math.max(0, ids.indexOf(startId));
    return ids.slice(k).concat(ids.slice(0, k));
  },

  // ---------- turns
  turnsOn(state) {
    return state.settings.turnTimer !== null && state.settings.turnTimer !== undefined;
  },
  activePlayer(state) {
    const t = state.turn;
    if (!t || t.status !== 'running') return null;
    return state.players.find((p) => p.id === t.order[t.active]) || null;
  },
  // Player who has to confirm the seating next.
  confirmPlayer(state) {
    const t = state.turn;
    if (!t || t.status !== 'confirm') return null;
    return state.players.find((p) => p.id === t.order[t.confirmed]) || null;
  },
  // Milliseconds left in the current turn (negative = overtime), or null without a time limit.
  turnLeft(state, serverNow) {
    const t = state.turn;
    if (!t || t.status !== 'running' || !(state.settings.turnTimer > 0)) return null;
    // In the combat phase the clock stands at the moment it was paused.
    return t.startedAt + state.settings.turnTimer * 1000 - (t.combatAt || serverNow);
  },
  // Combat phase running: the turn timer is paused.
  inCombat(state) {
    const t = state && state.turn;
    return !!(t && t.status === 'running' && t.combatAt && state.settings.turnTimer > 0);
  },
  fmtTime(ms) {
    const neg = ms < 0;
    const s = Math.ceil(Math.abs(ms) / 1000);
    return `${neg ? '+' : ''}${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  },
  // Refresh every [data-turn-timer] element; call it a few times per second.
  tickTimers(state, clockOffset) {
    const left = state ? VL.turnLeft(state, Date.now() + clockOffset) : null;
    const paused = VL.inCombat(state);
    document.querySelectorAll('[data-turn-timer]').forEach((el) => {
      el.textContent = left === null ? '' : (paused ? '⏸ ' : '') + VL.fmtTime(left);
      el.classList.toggle('paused', paused);
      el.classList.toggle('low', left !== null && left >= 0 && left <= 15000);
      el.classList.toggle('over', left !== null && left < 0);
    });
  },
  // Display name of a format, colour or avatar in the current language (pages only, needs i18n.js).
  formatName(f) {
    return f.id === 'custom' ? I18N.t('fmt.customName') : f.name;
  },
  colorName(c) {
    return I18N.t('color.' + c.id);
  },
  avatarName(a) {
    return I18N.t('avatar.' + a.id);
  },
  // A random default player name: an animal with an everyday object, no human names, so nobody
  // is assigned a gender. English "Teapot Badger", German "Dachs mit Teekanne". Names in `taken`
  // (any case) and names longer than `max` characters are not used.
  randomName(lang, taken = [], max = 28) {
    const parts = NAME_PARTS[lang] || NAME_PARTS.en;
    const used = new Set(taken.map((n) => String(n).toLowerCase()));
    const pick = (list) => list[Math.floor(Math.random() * list.length)];
    for (let i = 0; i < 200; i++) {
      const name = parts.join(pick(parts.animals), pick(parts.things));
      if (Array.from(name).length <= max && !used.has(name.toLowerCase())) return name;
    }
    return parts.join(pick(parts.animals), String(taken.length + 1));
  },
  formatLabel(state) {
    const f = state.formats.find((x) => x.id === state.settings.format);
    return f && f.life ? f.name : I18N.t('fmt.custom', { life: state.settings.startingLife });
  },
};
if (typeof window !== 'undefined') window.VL = VL;
if (typeof module !== 'undefined') module.exports = VL;
