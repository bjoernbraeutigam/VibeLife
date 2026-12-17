// Dashboard (/dash, the TV) and game master console (/admin); / shows both on one screen.
// Renders the state the server pushes over Socket.IO; console actions are 'admin:*' messages,
// answered only after the PIN login.
(() => {
  const $ = (id) => document.getElementById(id);
  // /dash = dashboard (display only), /admin = game master console (laptop), / = both on one screen
  const MODE = /^\/dash\b/.test(location.pathname) ? 'dash' : /^\/admin\b/.test(location.pathname) ? 'admin' : 'combined';
  document.body.classList.add('mode-' + MODE);
  // The about page leads back here.
  document.querySelectorAll('.about-link').forEach((a) => { a.href = '/about?from=' + location.pathname; });
  const t = I18N.t;
  const setTitle = () => { document.title = t(MODE === 'admin' ? 'title.admin' : 'title.dash'); };
  setTitle();
  const socket = io({ auth: { v: VL.clientVersion() } });
  let state = null;
  let lastRound = null;
  let isAdmin = false;
  let drawing = false;
  let clockOffset = 0; // server time − local time, for the turn timer
  const openCmd = new Set(); // admin rows with commander damage expanded

  // ---------------------------------------------------------------- QR
  // Addresses are links: a click opens the page in a new tab (e.g. to test it on this computer).
  // Not in the Android TV app, which adds VibeLifeTV/<version> to its user agent: there they are plain text.
  const TV_APP = /\bVibeLifeTV\//.test(navigator.userAgent);
  function link(el, url) {
    if (TV_APP) { el.textContent = url; return; }
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = url;
    el.replaceChildren(a);
  }
  // "View log": the end of the action log, newest lines at the bottom.
  function loadLog() {
    socket.emit('admin:log', {}, (r) => {
      if (!r || !r.ok) { $('logText').textContent = I18N.err(r || {}); return; }
      $('logFile').textContent = r.file + (r.cut ? ` · ${t('log.cut')}` : '');
      $('logText').textContent = r.text || t('log.empty');
      $('logText').scrollTop = $('logText').scrollHeight;
    });
  }
  async function loadQr() {
    try {
      const r = await fetch('/api/join-info');
      const info = await r.json();
      $('qr').innerHTML = info.svg;
      link($('joinUrl'), info.url);
      $('consoleQr').innerHTML = info.svg;
      link($('consoleJoinUrl'), info.url);
      // Firewall hint with the port the phones actually use.
      $('fwHint').dataset.i18nParams = JSON.stringify({ port: new URL(info.url).port || '80' });
      I18N.apply($('fwHint').parentElement);
      link($('dashUrl'), info.dashUrl);
      // The local name (vibelife.local) as a second address to type in.
      for (const id of ['localUrl', 'consoleLocalUrl']) {
        $(id).classList.toggle('hidden', !info.localUrl);
        if (info.localUrl) link($(id).lastElementChild, info.localUrl);
      }
    } catch (e) {
      $('joinUrl').textContent = t('qr.failed');
    }
  }
  loadQr();
  let localHost = null; // the server's mDNS name is ready a moment after the start

  // ---------------------------------------------------------------- state
  socket.on('connect', () => {
    $('status').textContent = '';
    if (MODE !== 'admin') socket.emit('display:hello');
    const pin = MODE !== 'dash' && sessionStorage.getItem('vl-pin');
    if (pin) socket.emit('admin:auth', { pin }, (r) => { isAdmin = r.ok; renderAdmin(); });
  });
  socket.on('disconnect', () => { $('status').textContent = t('status.disconnected'); });

  socket.on('state', (s) => {
    if (VL.checkVersion(s.version)) return; // server updated: reloading with fresh files
    const prevRound = lastRound;
    state = s;
    $('appVersion').textContent = s.version ? `v${s.version}` : '';
    if ((s.localHost || null) !== localHost) { localHost = s.localHost || null; loadQr(); }
    clockOffset = s.serverNow - Date.now();
    lastRound = s.round;
    if (I18N.setLang(s.settings.language)) { setTitle(); $('board').innerHTML = ''; } // rebuild everything in the new language
    render();
    if (MODE !== 'admin' && prevRound !== null && s.round !== prevRound && s.phase === 'running' && s.startPlayerId) playDraw();
  });

  function render() {
    const running = state.phase === 'running';
    $('formatName').textContent = VL.formatLabel(state);
    $('turnInfo').innerHTML = turnInfoHtml();
    $('lobby').classList.toggle('hidden', running);
    $('board').classList.toggle('hidden', !running);
    if (MODE !== 'admin') {
      if (running) renderBoard();
      else { clearGameOverlays(); renderLobby(); }
    }
    if (MODE !== 'dash') { renderConsoleInfo(); renderAdmin(); }
  }

  // Avatar with a green (connected) or red (not connected) frame.
  const avatar = (p, cls = '') =>
    `<span class="av ${cls} ${p.connected ? 'on' : 'off'}" title="${t(p.connected ? 'av.on' : 'av.off')}">${VLAvatars.svg(p.avatar)}</span>`;

  // ---------------------------------------------------------------- turn info (top bar)
  function turnInfoHtml() {
    const tn = state.turn;
    if (state.phase !== 'running' || !tn || tn.status === 'off' || VL.winner(state)) return '';
    if (tn.status === 'seating') return t('turn.seating');
    if (tn.status === 'confirm') {
      const p = VL.confirmPlayer(state);
      return t('turn.confirm', { name: VL.esc(p ? p.name : '–'), i: tn.confirmed + 1, n: tn.order.length });
    }
    const p = VL.activePlayer(state);
    return t('turn.now', { n: tn.number, name: VL.esc(p ? p.name : '–') }) + '<span class="tt" data-turn-timer></span>'
      + (VL.inCombat(state) ? ` <span class="tt-combat">${t('turn.combat')}</span>` : '');
  }
  setInterval(() => VL.tickTimers(state, clockOffset), 250);

  // ---------------------------------------------------------------- console status (/admin)
  function renderConsoleInfo() {
    if (MODE !== 'admin') return;
    const dash = $('dashStatus');
    dash.textContent = state.displays ? t('ci.dashOk') + (state.displays > 1 ? ` (${state.displays}×)` : '') : t('ci.dashWarn');
    dash.className = 'dash-status ' + (state.displays ? 'ok' : 'warn');
    const online = state.players.filter((p) => p.connected).length;
    const starter = state.players.find((p) => p.id === state.startPlayerId);
    const win = VL.winner(state);
    $('gameStatus').textContent = state.restore
      ? t('status.restore')
      : state.phase === 'running'
      ? t('status.running', { n: state.players.length, name: starter ? starter.name : '–' }) + (win ? t('status.won', { name: VL.sideName(win) }) : '')
      : t('status.lobby', { n: state.players.length, max: state.maxPlayers, online });
  }

  // Back in the lobby (reset, "Back to lobby"): nothing of the last game may stay on screen.
  function clearGameOverlays() {
    renderWinner(null);
    stopDraw();
    $('fx').innerHTML = '';
    $('board').innerHTML = ''; // next game starts without "life changed" comparisons
  }

  // ---------------------------------------------------------------- lobby
  function renderLobby() {
    $('lobbyHint').textContent = t(state.restore ? 'lobby.restore' : 'lobby.wait');
    $('lobbyHint').classList.toggle('restore', !!state.restore);
    $('lobbyCount').textContent = `${state.players.length} / ${state.maxPlayers}`;
    const items = state.players.map((p) => {
      const hex = VL.colorHex(state, p.color);
      return `<li style="--c:${hex};--t:${VL.textOn(hex)}">
        ${avatar(p)}
        <span class="name">${VL.esc(p.name)}</span>
        ${p.team ? `<span class="lteam">${t('team', { n: p.team })}</span>` : ''}
      </li>`;
    });
    for (let i = state.players.length; i < state.maxPlayers; i++) items.push(`<li class="empty">${t('lobby.free')}</li>`);
    $('lobbyList').innerHTML = items.join('');
  }

  // ---------------------------------------------------------------- board
  // Column count that gives the largest tiles (a bit wider than tall) for n tiles in a w×h box.
  function bestCols(n, w, h) {
    let best = 1, bestScore = 0;
    for (let c = 1; c <= n; c++) {
      const score = Math.min(w / c / 1.4, h / Math.ceil(n / c));
      if (score > bestScore) { bestScore = score; best = c; }
    }
    return best;
  }
  // Font size for browsers without container query units (older smart-TV browsers).
  const fallbackFs = (w, h, cols, rows) => Math.round(Math.min(h / rows * 0.42, w / cols * 0.36)) + 'px';

  // Grid cell for every player so the tiles follow the seating around the table:
  // seated players go to the cells closest to their seat, everybody else fills up in join order.
  let placeCache = { key: null, map: null };
  function tablePlacement(cols, rows) {
    const ids = new Set(state.players.map((p) => p.id));
    const seated = state.table.seats.filter((x) => x.pid && ids.has(x.pid));
    if (!seated.length) return null;
    const key = JSON.stringify([cols, rows, seated.map((x) => [x.pid, x.x, x.y]), [...ids]]);
    if (placeCache.key === key) return placeCache.map;
    const cells = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push({ r, c, x: (c + 0.5) / cols, y: (r + 0.5) / rows });
    // At most 8 players and 8 cells: trying every assignment is cheap.
    let best = null, bestCost = Infinity;
    const used = cells.map(() => false), pick = [];
    (function dfs(i, cost) {
      if (cost >= bestCost) return;
      if (i === seated.length) { bestCost = cost; best = pick.slice(); return; }
      for (let k = 0; k < cells.length; k++) {
        if (used[k]) continue;
        used[k] = true; pick[i] = k;
        dfs(i + 1, cost + (cells[k].x - seated[i].x) ** 2 + (cells[k].y - seated[i].y) ** 2);
        used[k] = false;
      }
    })(0, 0);
    const map = {};
    seated.forEach((x, i) => { map[x.pid] = cells[best[i]]; });
    const free = cells.filter((_, k) => !best.includes(k));
    state.players.forEach((p) => { if (!map[p.id]) map[p.id] = free.shift(); });
    placeCache = { key, map };
    return map;
  }

  function renderBoard() {
    const board = $('board');
    const W = board.clientWidth || innerWidth;
    const H = board.clientHeight || innerHeight - 70;
    const win = VL.winner(state);
    const winIds = new Set(win ? win.players.map((p) => p.id) : []);
    const active = win ? null : VL.activePlayer(state);
    let place = null; // player id -> grid cell

    // Keep existing tiles so the life change animation can compare values.
    const prev = {};
    board.querySelectorAll('.tile').forEach((t) => { prev[t.dataset.id] = Number(t.dataset.life); });

    const hits = []; // [playerId, lifeChange]
    const tile = (p) => {
      const hex = VL.colorHex(state, p.color);
      const dead = VL.isDead(p, state);
      const isStart = p.id === state.startPlayerId;
      const others = state.players.filter((o) => o.id !== p.id);
      // Opponent with two commanders: both values in the same chip ("3·5").
      const cmd = others.map((o) => {
        const v1 = VL.cmdValue(p, o.id, 1);
        const v2 = o.partner ? VL.cmdValue(p, o.id, 2) : 0;
        const oh = VL.colorHex(state, o.color);
        const vals = o.partner ? `<b class="${v1 >= 21 ? 'lethal-v' : ''}">${v1}</b><i class="cmd-sep">·</i><b class="${v2 >= 21 ? 'lethal-v' : ''}">${v2}</b>` : `<b>${v1}</b>`;
        return `<div class="cmd ${v1 || v2 ? 'has' : ''} ${v1 >= 21 || v2 >= 21 ? 'lethal' : ''}" title="${t(o.partner ? 'tile.cmdFrom2' : 'tile.cmdFrom', { name: VL.esc(o.name) })}">
          <span class="dot" style="background:${oh}"></span><span class="cmd-name">${VL.esc(o.name)}</span>${vals}
        </div>`;
      }).join('');
      let flash = '';
      if (prev[p.id] !== undefined && prev[p.id] !== p.life) flash = p.life < prev[p.id] ? 'down' : 'up';
      if (flash) hits.push([p.id, p.life - prev[p.id]]);
      const isActive = active && active.id === p.id;
      const cell = place && place[p.id];
      const pos = cell ? `grid-row:${cell.r + 1};grid-column:${cell.c + 1};` : '';
      return `<div class="tile ${dead ? 'dead' : ''} ${winIds.has(p.id) ? 'won' : ''} ${isActive ? 'active' : ''} ${flash}" data-id="${p.id}" data-life="${p.life}" style="${pos}--c:${hex};--t:${VL.textOn(hex)}">
        <div class="tile-head">
          ${avatar(p, 'tile-av')}
          <span class="tile-name">${VL.esc(p.name)}</span>
          ${isActive ? `<span class="badge turn">${VL.inCombat(state) ? '⚔' : t('tile.turn')} <span data-turn-timer></span></span>` : ''}
          ${isStart && !isActive ? `<span class="badge">${t('tile.start')}</span>` : ''}
        </div>
        <div class="life">${p.life}</div>
        ${others.length ? `<div class="cmds">${cmd}</div>` : ''}
        ${dead ? `<div class="dead-label">${t('tile.out')}</div>` : ''}
      </div>`;
    };

    const grouped = VL.teamsUsed(state);
    board.classList.toggle('grouped', grouped);
    if (!grouped) {
      const n = state.players.length;
      const cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4;
      const rows = Math.ceil(n / cols) || 1;
      board.style.setProperty('--cols', cols);
      board.style.setProperty('--rows', rows);
      board.style.setProperty('--fs', fallbackFs(W, H, cols, rows));
      place = tablePlacement(cols, rows);
      board.innerHTML = state.players.map(tile).join('');
    } else {
      // One framed box per team; players without a team get their own unframed box.
      const sides = VL.sides(state);
      const gc = bestCols(sides.length, W, H);
      const gr = Math.ceil(sides.length / gc);
      board.style.setProperty('--cols', gc);
      board.style.setProperty('--rows', gr);
      const cw = W / gc, ch = H / gr;
      board.innerHTML = sides.map((sd) => {
        const n = sd.players.length;
        const ih = ch - (sd.team ? 50 : 0);
        const c = bestCols(n, cw, ih);
        const r = Math.ceil(n / c);
        const out = sd.players.every((p) => VL.isDead(p, state));
        const won = win && sd.players.includes(win.players[0]);
        return `<div class="side ${sd.team ? 'team' : 'solo'} ${out ? 'out' : ''} ${won ? 'won' : ''}" style="--cols:${c};--rows:${r};--fs:${fallbackFs(cw, ih, c, r)}">
          ${sd.team ? `<div class="side-label">${t('team', { n: sd.team })}${state.settings.sharedLife ? t('side.shared', { life: sd.players[0].life }) : ''}${out ? t('side.out') : ''}</div>` : ''}
          <div class="side-tiles">${sd.players.map(tile).join('')}</div>
        </div>`;
      }).join('');
    }

    if (state.settings.animations !== false) {
      hits.forEach(([id, change]) => {
        const el = board.querySelector(`.tile[data-id="${id}"]`);
        if (!el || !fxAllowed(id, change < 0 ? 'splat' : 'heal')) return;
        if (change < 0) splatter(el, id, -change);
        else heal(el, id, change);
      });
    }
    renderWinner(win);
    VL.tickTimers(state, clockOffset);
  }

  // ---------------------------------------------------------------- winner
  let shownWinner = null; // key of the winner currently on screen, so it animates only once
  function renderWinner(win) {
    const ov = $('winner');
    const key = win ? (win.team ? 't' + win.team : 'p' + win.players[0].id) : null;
    if (!key || MODE === 'admin') { ov.classList.add('hidden'); shownWinner = null; return; }
    const chip = (p) => {
      const hex = VL.colorHex(state, p.color);
      return `<span class="win-chip" style="--c:${hex}"><span class="win-av">${VLAvatars.svg(p.avatar)}</span>${VL.esc(p.name)}</span>`;
    };
    $('winName').innerHTML = win.team
      ? `<div class="win-team">${t('team', { n: win.team })}</div><div class="win-members">${win.players.map(chip).join('')}</div>`
      : chip(win.players[0]);
    if (shownWinner !== key) {
      ov.classList.remove('hidden', 'pop');
      void ov.offsetWidth;
      ov.classList.add('pop');
      shownWinner = key;
    }
  }

  // ---------------------------------------------------------------- effects (blood / life gain)
  // Drawn in a fixed layer above the board, so re-rendering the tiles doesn't cut it off.
  // Limits keep the dashboard smooth when life changes come in quickly.
  const FX_MAX = 6; // effects of one kind on screen at once
  const FX_PER_TILE = 2; // effects of one kind per player at once
  const FX_GAP_MS = 250; // a new effect for the same player at most this often
  const fxLast = {}; // `${kind}|${playerId}` -> time of the last effect
  function fxAllowed(id, kind) {
    const k = kind + '|' + id, now = performance.now();
    if (fxLast[k] && now - fxLast[k] < FX_GAP_MS) return false;
    fxLast[k] = now;
    return true;
  }
  // Adds an effect element; the oldest ones make room when a limit is reached.
  function addFx(el, kind, id, ms) {
    const layer = $('fx');
    const trim = (list, max) => { for (let i = 0; i <= list.length - max; i++) list[i].remove(); };
    trim(layer.querySelectorAll(`.${kind}`), FX_MAX);
    trim(layer.querySelectorAll(`.${kind}[data-pid="${id}"]`), FX_PER_TILE);
    el.setAttribute('data-pid', id);
    layer.appendChild(el);
    setTimeout(() => el.remove(), ms);
  }

  const SVGNS = 'http://www.w3.org/2000/svg';
  const rnd = (a, b) => a + Math.random() * (b - a);
  function splatter(tile, id, lost) {
    const box = tile.getBoundingClientRect();
    const base = Math.min(box.width, box.height);
    const count = Math.min(1 + Math.floor(lost / 5), 2);
    for (let n = 0; n < count; n++) {
      // Bigger hits make bigger splats.
      const R = base * Math.min(0.07 + lost * 0.008, 0.12) * rnd(0.75, 1.15);
      const cx = box.left + box.width * rnd(0.2, 0.8);
      const cy = box.top + box.height * rnd(0.25, 0.75);
      const size = R * 8;
      const svg = document.createElementNS(SVGNS, 'svg');
      svg.setAttribute('class', 'splat');
      svg.setAttribute('viewBox', `${-size / 2} ${-size / 2} ${size} ${size}`);
      Object.assign(svg.style, { left: `${cx - size / 2}px`, top: `${cy - size / 2}px`, width: `${size}px`, height: `${size}px`, animationDelay: `${n * 90}ms` });
      const g = document.createElementNS(SVGNS, 'g');
      // The goo filter (blur + threshold) is drawn again on every frame: too slow for TV boxes.
      if (!TV_APP) g.setAttribute('filter', 'url(#goo)');
      const dot = (x, y, r, cls, delay, extra = {}) => {
        const c = document.createElementNS(SVGNS, 'circle');
        c.setAttribute('cx', x); c.setAttribute('cy', y); c.setAttribute('r', r);
        if (cls) c.setAttribute('class', cls);
        c.style.animationDelay = `${n * 90 + delay}ms`;
        Object.entries(extra).forEach(([k, v]) => c.style.setProperty(k, v));
        g.appendChild(c);
      };
      // Irregular core made of overlapping blobs.
      dot(0, 0, R, 'core', 0);
      for (let i = 0; i < (TV_APP ? 4 : 7); i++) {
        const a = rnd(0, Math.PI * 2), d = rnd(0.3, 0.9) * R;
        dot(Math.cos(a) * d, Math.sin(a) * d, R * rnd(0.35, 0.7), 'core', rnd(0, 60));
      }
      // Droplets flung outwards.
      const drops = TV_APP ? 4 + Math.floor(Math.random() * 3) : 7 + Math.floor(Math.random() * 6);
      for (let i = 0; i < drops; i++) {
        const a = rnd(0, Math.PI * 2), d = R * rnd(1.4, 3.6);
        dot(0, 0, Math.max(4, R * rnd(0.12, 0.28)), 'drop', rnd(0, 80), { '--dx': `${Math.cos(a) * d}px`, '--dy': `${Math.sin(a) * d}px` });
      }
      // A few drips running down.
      for (let i = 0; i < 3; i++) {
        const x = rnd(-0.7, 0.7) * R;
        const drip = document.createElementNS(SVGNS, 'rect');
        const w = Math.max(6, R * rnd(0.18, 0.3));
        drip.setAttribute('x', x - w / 2); drip.setAttribute('y', 0);
        drip.setAttribute('width', w); drip.setAttribute('height', R * rnd(1.6, 3));
        drip.setAttribute('rx', w / 2);
        drip.setAttribute('class', 'drip');
        drip.style.animationDelay = `${n * 90 + 250 + rnd(0, 300)}ms`;
        g.appendChild(drip);
      }
      svg.appendChild(g);
      addFx(svg, 'splat', id, 3400 + n * 90);
    }
  }

  // Life gain: green sparks and plus signs rising from the life total.
  function heal(tile, id, gained) {
    const life = tile.querySelector('.life') || tile;
    const box = life.getBoundingClientRect();
    const size = Math.min(box.width, box.height);
    const el = document.createElement('div');
    el.className = 'heal';
    Object.assign(el.style, { left: `${box.left + box.width / 2}px`, top: `${box.top + box.height / 2}px`, '--s': `${size}px` });
    let html = '<span class="heal-ring"></span>';
    const n = Math.min(5 + gained, TV_APP ? 7 : 12);
    for (let i = 0; i < n; i++) {
      const plus = i % 3 === 0;
      html += `<span class="${plus ? 'heal-plus' : 'heal-spark'}" style="--x:${rnd(-0.45, 0.45) * size}px;--y:${rnd(0.35, 0.75) * size}px;--d:${Math.round(rnd(0, 350))}ms;--z:${rnd(0.6, 1.2).toFixed(2)}">${plus ? '+' : ''}</span>`;
    }
    el.innerHTML = html;
    addFx(el, 'heal', id, 1900);
  }

  // ---------------------------------------------------------------- start-player draw
  let drawRun = 0; // bumped to cancel a running draw animation
  function stopDraw() {
    drawRun += 1;
    drawing = false;
    $('draw').classList.add('hidden');
  }
  function playDraw() {
    if (drawing) return;
    drawing = true;
    const run = ++drawRun;
    const ov = $('draw');
    const nameEl = $('drawName');
    const players = state.players.slice();
    const winner = players.find((p) => p.id === state.startPlayerId);
    if (!winner) { drawing = false; return; }
    ov.classList.remove('hidden', 'done');
    ov.querySelector('.draw-label').textContent = t('draw.who');
    let i = Math.floor(Math.random() * players.length);
    let delay = 60;
    const show = (p) => {
      const hex = VL.colorHex(state, p.color);
      nameEl.textContent = p.name;
      nameEl.style.setProperty('--c', hex);
    };
    const step = () => {
      if (run !== drawRun) return;
      if (delay > 380 && players[i % players.length].id === winner.id) {
        show(winner);
        ov.classList.add('done');
        ov.querySelector('.draw-label').textContent = t('draw.starts');
        setTimeout(() => { if (run === drawRun) { ov.classList.add('hidden'); drawing = false; } }, 3200);
        return;
      }
      i++;
      show(players[i % players.length]);
      delay = players.length > 1 ? Math.min(450, delay * 1.13) : delay * 3;
      setTimeout(step, delay);
    };
    step();
  }

  // ---------------------------------------------------------------- dashboard extras
  const claimModal = $('claimModal');
  $('fsBtn').onclick = () => {
    const el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else if (el.requestFullscreen || el.webkitRequestFullscreen) (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  };
  // The Android TV app shows the dashboard full screen anyway; instead it gets a reload button,
  // which keeps the focus (nothing else to select on the TV), so OK on the remote reloads.
  if (TV_APP) {
    document.body.classList.add('tv-app'); // lighter effects for the weak GPUs of TV boxes (display.css)
    $('fsBtn').style.display = 'none';
    const reload = $('reloadBtn');
    reload.classList.remove('hidden');
    reload.onclick = () => location.reload();
    reload.focus();
  }
  if (MODE === 'dash') {
    // Hide the mouse pointer and the fullscreen button when nobody is touching the dashboard.
    let idleTimer;
    const wake = () => {
      document.body.classList.remove('idle');
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => document.body.classList.add('idle'), 3000);
    };
    ['mousemove', 'keydown', 'touchstart'].forEach((ev) => document.addEventListener(ev, wake));
    wake();
    // Keep the screen on (Wake Lock, or a silent video over plain http).
    VLKeepAwake.start();
    window.addEventListener('resize', () => state && state.phase === 'running' && renderBoard());
  }

  // ---------------------------------------------------------------- admin
  const modal = $('adminModal');
  if (MODE === 'admin') modal.classList.remove('hidden');
  const closeModal = () => { if (MODE !== 'admin') modal.classList.add('hidden'); };
  $('adminBtn').onclick = () => {
    modal.classList.remove('hidden');
    renderAdmin();
    if (!isAdmin) setTimeout(() => $('pinInput').focus(), 50);
  };
  modal.addEventListener('click', (e) => {
    if (e.target === modal || e.target.closest('[data-close]')) closeModal();
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && claimModal.classList.contains('hidden')) closeModal(); });

  // First start: set the admin PIN (only accepted from the server machine itself).
  const IS_LOCAL = /^(localhost|127\.\d+\.\d+\.\d+|\[::1\])$/.test(location.hostname);
  $('setupForm').onsubmit = (e) => {
    e.preventDefault();
    const pin = $('setupPin').value;
    if (pin.length < 4) { $('setupError').textContent = t('setup.tooShort'); return; }
    if (pin !== $('setupPin2').value) { $('setupError').textContent = t('setup.mismatch'); return; }
    socket.emit('admin:setupPin', { pin }, (r) => {
      if (!r || !r.ok) { $('setupError').textContent = I18N.err(r) || t('setup.failed'); return; }
      sessionStorage.setItem('vl-pin', pin);
      $('setupError').textContent = '';
      $('setupPin').value = $('setupPin2').value = '';
      isAdmin = true;
      renderAdmin();
    });
  };

  // Change the PIN (System settings). The server logs out other consoles.
  $('pinChangeForm').onsubmit = (e) => {
    e.preventDefault();
    const msg = $('pinChangeMsg');
    const current = $('pinCurrent').value, pin = $('pinNew').value;
    msg.classList.add('error');
    if (pin.length < 4) { msg.textContent = t('setup.tooShort'); return; }
    if (pin !== $('pinNew2').value) { msg.textContent = t('setup.mismatch'); return; }
    socket.emit('admin:changePin', { current, pin }, (r) => {
      if (!r || !r.ok) { msg.textContent = I18N.err(r) || t('setup.failed'); return; }
      sessionStorage.setItem('vl-pin', pin);
      $('pinCurrent').value = $('pinNew').value = $('pinNew2').value = '';
      msg.classList.remove('error');
      msg.textContent = t('pinChange.done');
    });
  };
  socket.on('admin:revoked', () => {
    isAdmin = false;
    sessionStorage.removeItem('vl-pin');
    $('pinError').textContent = t('pinChange.revoked');
    renderAdmin();
  });

  $('pinForm').onsubmit = (e) => {
    e.preventDefault();
    const pin = $('pinInput').value;
    socket.emit('admin:auth', { pin }, (r) => {
      isAdmin = r.ok;
      if (r.ok) { sessionStorage.setItem('vl-pin', pin); $('pinError').textContent = ''; $('pinInput').value = ''; }
      else $('pinError').textContent = r.error ? I18N.err(r) : t('pin.wrong');
      renderAdmin();
    });
  };

  // confirm: optional question; shown in an in-page dialog (window.confirm is unreliable in web views)
  async function send(event, data, confirm) {
    if (confirm) {
      const c = typeof confirm === 'string' ? { text: confirm } : confirm;
      if (!(await vlConfirm(c.text, { ok: c.ok || t('dlg.yes'), danger: c.danger }))) return;
    }
    socket.emit(event, data, (r) => {
      $('adminError').textContent = I18N.err(r);
      if (r && r.error === 'err.noAdmin') { isAdmin = false; sessionStorage.removeItem('vl-pin'); renderAdmin(); }
    });
  }

  function renderAdmin() {
    $('pinView').classList.toggle('hidden', isAdmin);
    $('adminView').classList.toggle('hidden', !isAdmin);
    const setup = !!(state && state.pinSetup) && !isAdmin;
    $('pinLogin').classList.toggle('hidden', setup);
    $('pinSetup').classList.toggle('hidden', !setup || !IS_LOCAL);
    $('pinSetupRemote').classList.toggle('hidden', !setup || IS_LOCAL);
    if (!isAdmin || !state || modal.classList.contains('hidden')) return;
    // Don't rebuild while someone types into a field.
    const active = document.activeElement;
    if (active && active.closest && active.closest('#adminView') && active.matches('input[type=text], input[type=number]')) {
      renderAdmin.pending = true;
      return;
    }
    renderAdmin.pending = false;

    // After a restart nothing else can be done until the game master picks a session.
    const r = state.restore;
    $('adminView').classList.toggle('restore-pending', !!r);
    $('restoreBox').classList.toggle('hidden', !r);
    if (r) {
      const when = new Date(r.savedAt).toLocaleString(I18N.locale, { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
      $('restoreText').innerHTML = t(r.players.length === 1 ? 'restore.text1' : 'restore.textN', {
        when: VL.esc(when),
        what: t(r.phase === 'running' ? 'restore.running' : 'restore.lobby'),
        n: r.players.length,
        names: r.players.map(VL.esc).join(', '),
      });
      return;
    }

    const running = state.phase === 'running';
    const actions = running
      ? [
          ['admin:restart', t('act.restart'), 'primary', t('act.restartQ')],
          ['admin:rerollStart', t(state.startPlayerId ? 'act.reroll' : 'act.draw'), '', null],
          ['admin:toLobby', t('act.lobby'), '', t('act.lobbyQ')],
        ]
      : [
          ['admin:start', t('act.start', { n: state.players.length }), 'primary', null],
        ];
    $('adminActions').innerHTML = actions
      .map(([ev, label, cls, conf], i) => `<button class="btn ${cls}" data-act="${i}" ${ev === 'admin:start' && !state.players.length ? 'disabled' : ''}>${label}</button>`)
      .join('') + `<p class="hint adm-phase">${t(running ? 'adm.phaseRunning' : 'adm.phaseLobby')}</p>`;
    $('adminActions').querySelectorAll('[data-act]').forEach((b) => {
      const [ev, , , conf] = actions[Number(b.dataset.act)];
      b.onclick = () => send(ev, {}, conf);
    });
    $('logoutBtn').onclick = () => {
      isAdmin = false;
      sessionStorage.removeItem('vl-pin');
      socket.emit('admin:auth', { pin: '' });
      renderAdmin();
    };
    $('logRefresh').onclick = loadLog;
    $('logView').ontoggle = () => { if ($('logView').open) loadLog(); };
    $('resetAllBtn').onclick = () => send('admin:resetAll', {}, { text: t('reset.q'), ok: t('reset.btn') });

    $('setFormat').innerHTML = state.formats
      .map((f) => `<option value="${f.id}" ${f.id === state.settings.format ? 'selected' : ''}>${VL.esc(VL.formatName(f))}${f.life ? ` – ${t('fmt.life', { life: f.life })}` : ''}</option>`)
      .join('');
    $('setFormat').onchange = (e) => send('admin:settings', { format: e.target.value });
    $('setLife').value = state.settings.startingLife;
    $('setLife').onchange = (e) => send('admin:settings', { startingLife: e.target.value });
    $('setShared').checked = !!state.settings.sharedLife;
    $('setShared').onchange = (e) => send('admin:settings', { sharedLife: e.target.checked });
    // Two-Headed Giant needs teams: say who has none yet.
    const solo = state.settings.sharedLife ? state.players.filter((p) => !p.team) : [];
    $('sharedHint').classList.toggle('hidden', !solo.length);
    $('sharedHint').textContent = solo.length ? t('set.sharedHint', { names: solo.map((p) => p.name).join(', ') }) : '';
    $('setAutoStart').checked = state.settings.autoStart !== false;
    $('setAutoStart').onchange = (e) => send('admin:settings', { autoStart: e.target.checked });
    $('setCmdLife').checked = state.settings.cmdAffectsLife;
    $('setCmdLife').onchange = (e) => send('admin:settings', { cmdAffectsLife: e.target.checked });
    $('setAnim').checked = state.settings.animations !== false;
    $('setAnim').onchange = (e) => send('admin:settings', { animations: e.target.checked });
    const tt = state.settings.turnTimer;
    $('setTimer').value = tt === null || tt === undefined ? '' : String(tt);
    $('setTimer').onchange = (e) => send('admin:settings', { turnTimer: e.target.value === '' ? null : Number(e.target.value) });
    $('setLanguage').innerHTML = I18N.LANGS
      .map((l) => `<option value="${l.id}" ${l.id === state.settings.language ? 'selected' : ''}>${l.name}</option>`)
      .join('');
    $('setLanguage').onchange = (e) => send('admin:settings', { language: e.target.value });
    // Local name in the network (vibelife.local); empty = off.
    if (document.activeElement !== $('setMdns')) $('setMdns').value = state.localName || '';
    $('pinChangeForm').classList.toggle('hidden', !!state.pinFromEnv);
    $('pinEnvHint').classList.toggle('hidden', !state.pinFromEnv);
    $('setMdns').placeholder = state.localDefault || t('set.mdnsOff');
    $('setMdns').onchange = (e) => send('admin:settings', { mdnsName: e.target.value.trim() });
    const port = location.port ? ':' + location.port : '';
    $('mdnsHint').textContent = state.localHost ? t('set.mdnsOn', { url: `http://${state.localHost}${port}` })
      : !state.localName ? t('set.mdnsHintOff')
      : state.localError ? t('set.mdnsError', { error: state.localError }) : t('set.mdnsWait');
    renderTable();

    if (!state.players.length) {
      $('adminPlayers').innerHTML = `<p class="hint">${t('adm.noPlayers')}</p>`;
      return;
    }
    $('adminPlayers').innerHTML = state.players.map((p) => {
      const hex = VL.colorHex(state, p.color);
      const colorOpts = state.palette.map((c) => {
        const taken = state.players.some((o) => o.color === c.id && o.id !== p.id);
        return `<option value="${c.id}" ${c.id === p.color ? 'selected' : ''} ${taken ? 'disabled' : ''}>${VL.colorName(c)}${taken ? t('taken') : ''}</option>`;
      }).join('');
      const others = state.players.filter((o) => o.id !== p.id);
      const cmdStep = (o, n) => `
          <button class="mini" data-cmd="${p.id}|${o.id}|-1|${n}">−</button>
          <b>${o.partner ? `<small>${n}:</small>` : ''}${VL.cmdValue(p, o.id, n)}</b>
          <button class="mini" data-cmd="${p.id}|${o.id}|1|${n}">+</button>`;
      const cmdRows = `<label class="check partner-check"><input type="checkbox" data-partner="${p.id}" ${p.partner ? 'checked' : ''}> ${t('adm.partner', { name: VL.esc(p.name) })}</label>`
        + others.map((o) => `
        <div class="cmd-edit">
          <span class="dot" style="background:${VL.colorHex(state, o.color)}"></span>
          <span class="cmd-from">${t('adm.cmdFrom', { name: VL.esc(o.name) })}</span>
          ${cmdStep(o, 1)}${o.partner ? `<span class="cmd-gap"></span>${cmdStep(o, 2)}` : ''}
        </div>`).join('');
      return `<div class="ap" style="--c:${hex}">
        <div class="ap-main">
          <div class="ap-fields">
          <div class="ap-who">
          ${avatar(p, 'ap-av')}
          <input type="text" maxlength="${state.maxName}" value="${VL.esc(p.name)}" data-name="${p.id}">
          <select data-color="${p.id}">${colorOpts}</select>
          <select data-avatar="${p.id}" title="${t('adm.avatar')}">${VLAvatars.list.slice().sort((x, y) => VL.avatarName(x).localeCompare(VL.avatarName(y))).map((a) => {
            const taken = state.players.some((o) => o.avatar === a.id && o.id !== p.id);
            return `<option value="${a.id}" ${a.id === p.avatar ? 'selected' : ''} ${taken ? 'disabled' : ''}>${VL.esc(VL.avatarName(a))}${taken ? t('taken') : ''}</option>`;
          }).join('')}</select>
          <select data-team="${p.id}" title="${t('adm.team')}">
            <option value="">${t('adm.noTeam')}</option>
            ${Array.from({ length: state.maxTeams }, (_, i) => `<option value="${i + 1}" ${p.team === i + 1 ? 'selected' : ''}>${t('team', { n: i + 1 })}</option>`).join('')}
          </select>
          </div>
          <div class="ap-play">
          <div class="ap-life">
            <button class="mini" data-life="${p.id}|-5">−5</button>
            <button class="mini" data-life="${p.id}|-1">−1</button>
            <input type="number" value="${p.life}" data-setlife="${p.id}">
            <button class="mini" data-life="${p.id}|1">+1</button>
            <button class="mini" data-life="${p.id}|5">+5</button>
          </div>
          ${others.length ? `<button class="mini wide" data-toggle="${p.id}">${t('adm.commander')} ${openCmd.has(p.id) ? '▲' : '▼'}</button>` : ''}
          <button class="mini reconnect ${p.connected ? '' : 'off'}" data-claim="${p.id}" title="${t('adm.reconnectTitle')}">${t('adm.reconnect')}</button>
          </div>
          </div>
          <button class="mini danger ap-kick" data-kick="${p.id}" title="${t('adm.kickTitle')}">✕</button>
        </div>
        ${openCmd.has(p.id) ? `<div class="ap-cmd">${cmdRows}</div>` : ''}
      </div>`;
    }).join('');

    const root = $('adminPlayers');
    root.querySelectorAll('[data-name]').forEach((el) => {
      el.onchange = () => send('admin:edit', { id: el.dataset.name, name: el.value });
      el.onblur = () => setTimeout(() => renderAdmin.pending && renderAdmin(), 0);
    });
    root.querySelectorAll('[data-color]').forEach((el) => { el.onchange = () => send('admin:edit', { id: el.dataset.color, color: el.value }); });
    root.querySelectorAll('[data-avatar]').forEach((el) => { el.onchange = () => send('admin:edit', { id: el.dataset.avatar, avatar: el.value }); });
    root.querySelectorAll('[data-team]').forEach((el) => { el.onchange = () => send('admin:team', { id: el.dataset.team, team: el.value || null }); });
    root.querySelectorAll('[data-life]').forEach((el) => {
      const [id, d] = el.dataset.life.split('|');
      el.onclick = () => send('admin:life', { id, delta: Number(d) });
    });
    root.querySelectorAll('[data-setlife]').forEach((el) => {
      el.onchange = () => send('admin:life', { id: el.dataset.setlife, value: el.value });
      el.onblur = () => setTimeout(() => renderAdmin.pending && renderAdmin(), 0);
    });
    root.querySelectorAll('[data-cmd]').forEach((el) => {
      const [id, fromId, d, slot] = el.dataset.cmd.split('|');
      el.onclick = () => send('admin:cmd', { id, fromId, delta: Number(d), slot: Number(slot) });
    });
    root.querySelectorAll('[data-partner]').forEach((el) => {
      el.onchange = () => send('admin:partner', { id: el.dataset.partner, on: el.checked });
    });
    root.querySelectorAll('[data-toggle]').forEach((el) => {
      el.onclick = () => { const id = el.dataset.toggle; openCmd.has(id) ? openCmd.delete(id) : openCmd.add(id); renderAdmin(); };
    });
    root.querySelectorAll('[data-claim]').forEach((el) => { el.onclick = () => showClaim(el.dataset.claim); });
    root.querySelectorAll('[data-kick]').forEach((el) => {
      const p = state.players.find((x) => x.id === el.dataset.kick);
      el.onclick = () => send('admin:kick', { id: el.dataset.kick }, { text: t('adm.kickQ', { name: p ? p.name : t('player') }), ok: t('adm.kickOk') });
    });
  }
  // ---------------------------------------------------------------- table editor (console)
  let tblSel = null; // player id picked for placing
  let tblDrag = null; // seat being moved with the mouse
  const pname = (id) => { const p = state.players.find((x) => x.id === id); return p ? p.name : '?'; };

  // Seat position inside the table box; a seat never sticks out over the edge (half a seat + its number).
  const seatX = (x) => `clamp(3.2rem, ${x * 100}%, calc(100% - 3rem))`;
  const seatY = (y) => `clamp(2.2rem, ${y * 100}%, calc(100% - 1.8rem))`;
  function renderTable() {
    if (tblDrag) return; // don't pull the seat away under the mouse
    const tbl = $('tbl');
    const tn = state.turn;
    if (tblSel && !state.players.some((p) => p.id === tblSel)) tblSel = null;
    tbl.className = 'tbl shape-' + state.table.shape;
    $('tblShape').value = state.table.shape;
    const num = {};
    VL.seatOrder(state.table).forEach((x, i) => { num[x.index] = i + 1; });
    const active = VL.activePlayer(state);
    tbl.innerHTML = `<div class="tbl-top"><span>${t('tbl.clockwise')}</span></div>` + state.table.seats.map((x, i) => {
      const p = x.pid && state.players.find((o) => o.id === x.pid);
      const hex = p ? VL.colorHex(state, p.color) : '';
      const cls = ['seat', p ? 'taken' : 'empty', p && p.id === tblSel ? 'sel' : '', p && active && p.id === active.id ? 'active' : ''].join(' ');
      return `<div class="${cls}" data-seat="${i}" style="left:${seatX(x.x)};top:${seatY(x.y)};${p ? `background:${hex};color:${VL.textOn(hex)}` : ''}">
        <span class="seat-no">${num[i]}</span>
        <span class="seat-name">${p ? VL.esc(p.name) : t('tbl.free')}</span>
        ${p && p.id === state.startPlayerId && state.phase === 'running' ? `<span class="seat-star" title="${t('tile.start')}">★</span>` : ''}
      </div>`;
    }).join('');

    const seated = new Set(state.table.seats.map((x) => x.pid));
    const free = state.players.filter((p) => !seated.has(p.id));
    $('tblFree').innerHTML = !state.players.length ? '' : free.length
      ? `<div class="tbl-free-title">${t('tbl.noSeat')}</div>` + free.map((p) => {
          const hex = VL.colorHex(state, p.color);
          return `<button class="free-chip ${p.id === tblSel ? 'sel' : ''}" data-free="${p.id}" style="background:${hex};color:${VL.textOn(hex)}">${VL.esc(p.name)}</button>`;
        }).join('')
      : `<div class="tbl-ok">${t('tbl.allSeated')}</div>`;

    $('tblHint').innerHTML = tblSel
      ? `${t('tbl.selected', { name: VL.esc(pname(tblSel)) })}
         ${seated.has(tblSel) ? `<button class="mini" id="tblUnseat">${t('tbl.unseat')}</button>` : ''}`
      : t('tbl.help');

    $('turnPanel').innerHTML = turnPanelHtml(tn);

    tbl.querySelectorAll('.seat').forEach((el) => { el.onpointerdown = (e) => seatDown(e, el); });
    $('tblFree').querySelectorAll('[data-free]').forEach((el) => {
      el.onclick = () => { tblSel = tblSel === el.dataset.free ? null : el.dataset.free; renderTable(); };
    });
    if ($('tblUnseat')) $('tblUnseat').onclick = () => {
      const i = state.table.seats.findIndex((x) => x.pid === tblSel);
      tblSel = null;
      if (i >= 0) send('admin:seat', { seat: i, pid: null });
    };
    $('turnPanel').querySelectorAll('[data-turn]').forEach((el) => {
      el.onclick = () => send('admin:turn', { action: el.dataset.turn }, el.dataset.confirm ? { text: el.dataset.confirm, danger: false } : null);
    });
    VL.tickTimers(state, clockOffset);
  }

  function orderList(tn, mode) {
    return `<ol class="order">${tn.order.map((id, i) => {
      const mark = mode === 'confirm' ? (i < tn.confirmed ? '✓' : i === tn.confirmed ? '…' : '') : (i === tn.active ? '▶' : '');
      const cls = mode === 'confirm' ? (i < tn.confirmed ? 'done' : i === tn.confirmed ? 'now' : '') : (i === tn.active ? 'now' : '');
      return `<li class="${cls}"><span>${VL.esc(pname(id))}</span><b>${mark}</b></li>`;
    }).join('')}</ol>`;
  }

  function turnPanelHtml(tn) {
    if (!VL.turnsOn(state)) return `<p class="hint">${t('turnp.off')}</p>`;
    if (state.phase !== 'running') return `<p class="hint">${t('turnp.lobby')}</p>`;
    if (VL.winner(state)) return `<p class="hint">${t('turnp.decided')}</p>`;
    const complete = VL.seatingComplete(state);
    if (tn.status === 'seating') {
      const issue = tn.issue
        ? `<p class="warn">${VL.esc(t(tn.issue.after ? 'turnp.issueAfter' : 'turnp.issue', { by: tn.issue.by, after: tn.issue.after }))}</p>`
        : '';
      return `${issue}
        <p>${t('turnp.check')}</p>
        <button class="btn primary" data-turn="fixOrder" ${complete ? '' : 'disabled'}>${t('turnp.fix')}</button>
        ${complete ? '' : `<p class="hint">${t('turnp.seatAll')}</p>`}`;
    }
    if (tn.status === 'confirm') {
      return `<p>${t('turnp.confirming', { name: VL.esc(pname(tn.order[tn.confirmed])), i: tn.confirmed + 1, n: tn.order.length })}</p>
        ${orderList(tn, 'confirm')}
        <button class="btn" data-turn="skipConfirm">${t('turnp.skip')}</button>`;
    }
    return `<p class="turn-now">${t('turn.now', { n: tn.number, name: VL.esc(pname(tn.order[tn.active])) })} <span class="tt" data-turn-timer></span></p>
      ${orderList(tn, 'run')}
      <div class="turn-btns">
        <button class="btn" data-turn="prev">${t('turnp.prev')}</button>
        <button class="btn primary" data-turn="next">${t('turnp.next')}</button>
        ${state.settings.turnTimer > 0 ? `<button class="btn" data-turn="restartTimer">${t('turnp.restartTimer')}</button>
          <button class="btn" data-turn="${VL.inCombat(state) ? 'combatEnd' : 'combat'}">${t(VL.inCombat(state) ? 'pturn.combatEnd' : 'pturn.combat')}</button>` : ''}
        <button class="btn ghost" data-turn="fixOrder" data-confirm="${VL.esc(t('turnp.reconfirmQ'))}" ${complete ? '' : 'disabled'}>${t('turnp.reconfirm')}</button>
      </div>`;
  }

  function seatDown(e, el) {
    if (e.button !== 0) return;
    e.preventDefault();
    const i = Number(el.dataset.seat);
    tblDrag = { i, x0: e.clientX, y0: e.clientY, moved: false };
    el.setPointerCapture(e.pointerId);
    el.onpointermove = (ev) => {
      if (!tblDrag) return;
      if (!tblDrag.moved && Math.hypot(ev.clientX - tblDrag.x0, ev.clientY - tblDrag.y0) < 5) return;
      tblDrag.moved = true;
      el.classList.add('dragging');
      const r = $('tbl').getBoundingClientRect();
      tblDrag.nx = Math.min(0.97, Math.max(0.03, (ev.clientX - r.left) / r.width));
      tblDrag.ny = Math.min(0.97, Math.max(0.03, (ev.clientY - r.top) / r.height));
      el.style.left = seatX(tblDrag.nx);
      el.style.top = seatY(tblDrag.ny);
    };
    el.onpointerup = el.onpointercancel = () => {
      const d = tblDrag;
      tblDrag = null;
      el.onpointermove = el.onpointerup = el.onpointercancel = null;
      if (!d) return;
      if (d.moved) send('admin:seatPos', { seat: d.i, x: d.nx, y: d.ny });
      else clickSeat(d.i);
    };
  }

  function clickSeat(i) {
    const seat = state.table.seats[i];
    if (tblSel) {
      if (seat.pid !== tblSel) send('admin:seat', { seat: i, pid: tblSel });
      tblSel = null;
      renderTable();
    } else if (seat.pid) {
      tblSel = seat.pid;
      renderTable();
    }
  }

  $('tblShape').onchange = (e) => send('admin:table', { shape: e.target.value });
  $('tblAuto').onclick = () => send('admin:table', { action: 'autofill' });
  $('tblClear').onclick = () => send('admin:table', { action: 'clear' }, { text: t('tbl.clearQ'), ok: t('tbl.clearOk') });
  $('tblRelayout').onclick = () => send('admin:table', { action: 'relayout' });

  // ---------------------------------------------------------------- reconnect (seat takeover)
  let claimFor = null;
  function showClaim(id) {
    const p = state.players.find((x) => x.id === id);
    if (!p) return;
    socket.emit('admin:claimCode', { id }, (r) => {
      if (r.error) { $('adminError').textContent = I18N.err(r); return; }
      claimFor = id;
      $('claimName').textContent = p.name;
      $('claimQr').innerHTML = r.svg;
      $('claimUrl').textContent = r.url;
      $('claimHint').textContent = t('claim.hint', { min: r.minutes });
      claimModal.classList.remove('hidden');
    });
  }
  function hideClaim() { claimFor = null; claimModal.classList.add('hidden'); $('claimQr').innerHTML = ''; }
  claimModal.addEventListener('click', (e) => { if (e.target === claimModal || e.target.closest('[data-close-claim]')) hideClaim(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') hideClaim(); });
  // Close as soon as the code has been used, or if the player is gone.
  socket.on('claimed', ({ id }) => { if (id === claimFor) hideClaim(); });
  socket.on('state', (s) => { if (claimFor && !s.players.some((p) => p.id === claimFor)) hideClaim(); });

  $('restoreYes').onclick = () => send('admin:restore', { restore: true });
  $('restoreNo').onclick = () => send('admin:restore', { restore: false }, { text: t('restore.noQ'), ok: t('restore.noOk') });

  $('setLife').addEventListener('blur', () => setTimeout(() => renderAdmin.pending && renderAdmin(), 0));
})();
