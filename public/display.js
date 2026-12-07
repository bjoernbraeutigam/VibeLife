(() => {
  const $ = (id) => document.getElementById(id);
  // /dash = dashboard (display only), /admin = game master console (laptop), / = both on one screen
  const MODE = /^\/dash\b/.test(location.pathname) ? 'dash' : /^\/admin\b/.test(location.pathname) ? 'admin' : 'combined';
  document.body.classList.add('mode-' + MODE);
  if (MODE === 'admin') document.title = 'VibeLife – Spielleiter';
  const socket = io();
  let state = null;
  let lastRound = null;
  let isAdmin = false;
  let drawing = false;
  let clockOffset = 0; // server time − local time, for the turn timer
  const openCmd = new Set(); // admin rows with commander damage expanded

  // ---------------------------------------------------------------- QR
  async function loadQr() {
    try {
      const r = await fetch('/api/join-info');
      const info = await r.json();
      $('qr').innerHTML = info.svg;
      $('joinUrl').textContent = info.url;
      $('consoleQr').innerHTML = info.svg;
      $('consoleJoinUrl').textContent = info.url;
      $('dashUrl').textContent = info.dashUrl;
    } catch (e) {
      $('joinUrl').textContent = 'QR-Code konnte nicht geladen werden.';
    }
  }
  loadQr();

  // ---------------------------------------------------------------- state
  socket.on('connect', () => {
    $('status').textContent = '';
    if (MODE !== 'admin') socket.emit('display:hello');
    const pin = MODE !== 'dash' && sessionStorage.getItem('vl-pin');
    if (pin) socket.emit('admin:auth', { pin }, (r) => { isAdmin = r.ok; renderAdmin(); });
  });
  socket.on('disconnect', () => { $('status').textContent = 'Verbindung getrennt …'; });

  socket.on('state', (s) => {
    const prevRound = lastRound;
    state = s;
    clockOffset = s.serverNow - Date.now();
    lastRound = s.round;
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
    `<span class="av ${cls} ${p.connected ? 'on' : 'off'}" title="${p.connected ? 'verbunden' : 'nicht verbunden'}">${VLAvatars.svg(p.avatar)}</span>`;

  // ---------------------------------------------------------------- turn info (top bar)
  function turnInfoHtml() {
    const t = state.turn;
    if (state.phase !== 'running' || !t || t.status === 'off' || VL.winner(state)) return '';
    if (t.status === 'seating') return 'Sitzordnung wird festgelegt …';
    if (t.status === 'confirm') {
      const p = VL.confirmPlayer(state);
      return `Sitzordnung bestätigen: <b>${VL.esc(p ? p.name : '–')}</b> (${t.confirmed + 1}/${t.order.length})`;
    }
    const p = VL.activePlayer(state);
    return `Runde ${t.number} · <b>${VL.esc(p ? p.name : '–')}</b> ist am Zug<span class="tt" data-turn-timer></span>`;
  }
  setInterval(() => VL.tickTimers(state, clockOffset), 250);

  // ---------------------------------------------------------------- console status (/admin)
  function renderConsoleInfo() {
    if (MODE !== 'admin') return;
    const dash = $('dashStatus');
    dash.textContent = state.displays ? `✓ Dashboard verbunden${state.displays > 1 ? ` (${state.displays}×)` : ''}` : '⚠ Noch kein Dashboard verbunden';
    dash.className = 'dash-status ' + (state.displays ? 'ok' : 'warn');
    const online = state.players.filter((p) => p.connected).length;
    const starter = state.players.find((p) => p.id === state.startPlayerId);
    const win = VL.winner(state);
    $('gameStatus').textContent = state.restore
      ? '⚠ Server neu gestartet – bitte unten wählen: letzte Session wiederherstellen oder neu starten.'
      : state.phase === 'running'
      ? `Spiel läuft · ${state.players.length} Spieler · Startspieler: ${starter ? starter.name : '–'}${win ? ` · 🏆 ${VL.sideName(win)} hat gewonnen` : ''}`
      : `Lobby · ${state.players.length} / ${state.maxPlayers} Spieler angemeldet (${online} online)`;
  }

  // Back in the lobby (reset, "Zurück zur Lobby"): nothing of the last game may stay on screen.
  function clearGameOverlays() {
    renderWinner(null);
    stopDraw();
    $('fx').innerHTML = '';
    $('board').innerHTML = ''; // next game starts without "life changed" comparisons
  }

  // ---------------------------------------------------------------- lobby
  function renderLobby() {
    $('lobbyHint').textContent = state.restore
      ? 'Server wurde neu gestartet – der Spielleiter entscheidet gleich, ob die letzte Partie weitergeht.'
      : 'Warte auf den Spielleiter …';
    $('lobbyHint').classList.toggle('restore', !!state.restore);
    $('lobbyCount').textContent = `${state.players.length} / ${state.maxPlayers}`;
    const items = state.players.map((p) => {
      const hex = VL.colorHex(state, p.color);
      return `<li style="--c:${hex};--t:${VL.textOn(hex)}">
        ${avatar(p)}
        <span class="name">${VL.esc(p.name)}</span>
        ${p.team ? `<span class="lteam">Team ${p.team}</span>` : ''}
      </li>`;
    });
    for (let i = state.players.length; i < state.maxPlayers; i++) items.push('<li class="empty">frei</li>');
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
      const cmd = others.map((o) => {
        const v = p.cmd[o.id] || 0;
        const oh = VL.colorHex(state, o.color);
        return `<div class="cmd ${v ? 'has' : ''} ${v >= 21 ? 'lethal' : ''}" title="Commander-Schaden von ${VL.esc(o.name)}">
          <span class="dot" style="background:${oh}"></span><span class="cmd-name">${VL.esc(o.name)}</span><b>${v}</b>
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
          ${isActive ? '<span class="badge turn">▶ Am Zug <span data-turn-timer></span></span>' : ''}
          ${isStart && !isActive ? '<span class="badge">Startspieler</span>' : ''}
        </div>
        <div class="life">${p.life}</div>
        ${others.length ? `<div class="cmds">${cmd}</div>` : ''}
        ${dead ? '<div class="dead-label">Ausgeschieden</div>' : ''}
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
          ${sd.team ? `<div class="side-label">Team ${sd.team}${out ? ' · raus' : ''}</div>` : ''}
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
      ? `<div class="win-team">Team ${win.team}</div><div class="win-members">${win.players.map(chip).join('')}</div>`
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
      g.setAttribute('filter', 'url(#goo)');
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
      for (let i = 0; i < 7; i++) {
        const a = rnd(0, Math.PI * 2), d = rnd(0.3, 0.9) * R;
        dot(Math.cos(a) * d, Math.sin(a) * d, R * rnd(0.35, 0.7), 'core', rnd(0, 60));
      }
      // Droplets flung outwards.
      const drops = 7 + Math.floor(Math.random() * 6);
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
    const n = Math.min(5 + gained, 12);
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
    ov.querySelector('.draw-label').textContent = 'Wer beginnt?';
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
        ov.querySelector('.draw-label').textContent = 'Es beginnt:';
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
    // Keep the screen on, where the browser supports it.
    let lock = null;
    const keepAwake = async () => {
      try { if ('wakeLock' in navigator && !lock && document.visibilityState === 'visible') { lock = await navigator.wakeLock.request('screen'); lock.onrelease = () => { lock = null; }; } } catch (e) {}
    };
    keepAwake();
    document.addEventListener('visibilitychange', keepAwake);
    document.addEventListener('click', keepAwake);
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
    if (pin.length < 4) { $('setupError').textContent = 'Die PIN braucht mindestens 4 Zeichen.'; return; }
    if (pin !== $('setupPin2').value) { $('setupError').textContent = 'Die beiden Eingaben stimmen nicht überein.'; return; }
    socket.emit('admin:setupPin', { pin }, (r) => {
      if (!r || !r.ok) { $('setupError').textContent = (r && r.error) || 'PIN konnte nicht festgelegt werden.'; return; }
      sessionStorage.setItem('vl-pin', pin);
      $('setupError').textContent = '';
      $('setupPin').value = $('setupPin2').value = '';
      isAdmin = true;
      renderAdmin();
    });
  };

  $('pinForm').onsubmit = (e) => {
    e.preventDefault();
    const pin = $('pinInput').value;
    socket.emit('admin:auth', { pin }, (r) => {
      isAdmin = r.ok;
      if (r.ok) { sessionStorage.setItem('vl-pin', pin); $('pinError').textContent = ''; $('pinInput').value = ''; }
      else $('pinError').textContent = 'Falsche PIN.';
      renderAdmin();
    });
  };

  // confirm: optional question; shown in an in-page dialog (window.confirm is unreliable in web views)
  async function send(event, data, confirm) {
    if (confirm) {
      const c = typeof confirm === 'string' ? { text: confirm } : confirm;
      if (!(await vlConfirm(c.text, { ok: c.ok || 'Ja', danger: c.danger }))) return;
    }
    socket.emit(event, data, (r) => {
      $('adminError').textContent = r && r.error ? r.error : '';
      if (r && r.error === 'Kein Adminzugang.') { isAdmin = false; sessionStorage.removeItem('vl-pin'); renderAdmin(); }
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
      const when = new Date(r.savedAt).toLocaleString('de-DE', { weekday: 'short', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit' });
      $('restoreText').innerHTML = `Gespeicherte Session vom <b>${VL.esc(when)}</b>: ${r.phase === 'running' ? 'Partie lief' : 'Lobby'} mit ${r.players.length} Spieler${r.players.length === 1 ? '' : 'n'} (${r.players.map(VL.esc).join(', ')}).`;
      return;
    }

    const running = state.phase === 'running';
    const actions = running
      ? [
          ['admin:restart', 'Neue Partie (gleiche Spieler)', 'primary', 'Neue Partie starten? Lebenspunkte werden zurückgesetzt und der Startspieler neu ausgelost.'],
          ['admin:rerollStart', 'Startspieler neu auslosen', '', null],
          ['admin:toLobby', 'Zurück zur Lobby', '', 'Zurück zur Lobby? Lebenspunkte werden zurückgesetzt, Spieler bleiben angemeldet.'],
        ]
      : [
          ['admin:start', `Spiel starten (${state.players.length} Spieler)`, 'primary', null],
        ];
    $('adminActions').innerHTML = actions
      .map(([ev, label, cls, conf], i) => `<button class="btn ${cls}" data-act="${i}" ${ev === 'admin:start' && !state.players.length ? 'disabled' : ''}>${label}</button>`)
      .join('') + `<p class="hint adm-phase">${running ? 'Partie läuft' : 'Lobby – Spieler können beitreten'}</p>`;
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
    $('resetAllBtn').onclick = () => send('admin:resetAll', {}, { text: 'Wirklich ALLES zurücksetzen? Alle Spieler werden abgemeldet.', ok: 'Alles zurücksetzen' });

    $('setFormat').innerHTML = state.formats
      .map((f) => `<option value="${f.id}" ${f.id === state.settings.format ? 'selected' : ''}>${VL.esc(f.name)}${f.life ? ` – ${f.life} Leben` : ''}</option>`)
      .join('');
    $('setFormat').onchange = (e) => send('admin:settings', { format: e.target.value });
    $('setLife').value = state.settings.startingLife;
    $('setLife').onchange = (e) => send('admin:settings', { startingLife: e.target.value });
    $('setCmdLife').checked = state.settings.cmdAffectsLife;
    $('setCmdLife').onchange = (e) => send('admin:settings', { cmdAffectsLife: e.target.checked });
    $('setAnim').checked = state.settings.animations !== false;
    $('setAnim').onchange = (e) => send('admin:settings', { animations: e.target.checked });
    const tt = state.settings.turnTimer;
    $('setTimer').value = tt === null || tt === undefined ? '' : String(tt);
    $('setTimer').onchange = (e) => send('admin:settings', { turnTimer: e.target.value === '' ? null : Number(e.target.value) });
    renderTable();

    if (!state.players.length) {
      $('adminPlayers').innerHTML = '<p class="hint">Noch keine Spieler angemeldet.</p>';
      return;
    }
    $('adminPlayers').innerHTML = state.players.map((p) => {
      const hex = VL.colorHex(state, p.color);
      const colorOpts = state.palette.map((c) => {
        const taken = state.players.some((o) => o.color === c.id && o.id !== p.id);
        return `<option value="${c.id}" ${c.id === p.color ? 'selected' : ''} ${taken ? 'disabled' : ''}>${c.name}${taken ? ' (vergeben)' : ''}</option>`;
      }).join('');
      const others = state.players.filter((o) => o.id !== p.id);
      const cmdRows = others.map((o) => `
        <div class="cmd-edit">
          <span class="dot" style="background:${VL.colorHex(state, o.color)}"></span>
          <span class="cmd-from">von ${VL.esc(o.name)}</span>
          <button class="mini" data-cmd="${p.id}|${o.id}|-1">−</button>
          <b>${p.cmd[o.id] || 0}</b>
          <button class="mini" data-cmd="${p.id}|${o.id}|1">+</button>
        </div>`).join('');
      return `<div class="ap" style="--c:${hex}">
        <div class="ap-main">
          <div class="ap-fields">
          <div class="ap-who">
          ${avatar(p, 'ap-av')}
          <input type="text" maxlength="${state.maxName}" value="${VL.esc(p.name)}" data-name="${p.id}">
          <select data-color="${p.id}">${colorOpts}</select>
          <select data-avatar="${p.id}" title="Avatar">${state.avatars.map((a) => {
            const taken = state.players.some((o) => o.avatar === a.id && o.id !== p.id);
            return `<option value="${a.id}" ${a.id === p.avatar ? 'selected' : ''} ${taken ? 'disabled' : ''}>${VL.esc(a.name)}${taken ? ' (vergeben)' : ''}</option>`;
          }).join('')}</select>
          <select data-team="${p.id}" title="Team">
            <option value="">Kein Team</option>
            ${Array.from({ length: state.maxTeams }, (_, i) => `<option value="${i + 1}" ${p.team === i + 1 ? 'selected' : ''}>Team ${i + 1}</option>`).join('')}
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
          ${others.length ? `<button class="mini wide" data-toggle="${p.id}">Commander ${openCmd.has(p.id) ? '▲' : '▼'}</button>` : ''}
          <button class="mini reconnect ${p.connected ? '' : 'off'}" data-claim="${p.id}" title="QR-Code anzeigen, um den Spieler (auch auf einem neuen Gerät) wieder zu verbinden">📱 Neu verbinden</button>
          </div>
          </div>
          <button class="mini danger ap-kick" data-kick="${p.id}" title="Spieler entfernen">✕</button>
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
      const [id, fromId, d] = el.dataset.cmd.split('|');
      el.onclick = () => send('admin:cmd', { id, fromId, delta: Number(d) });
    });
    root.querySelectorAll('[data-toggle]').forEach((el) => {
      el.onclick = () => { const id = el.dataset.toggle; openCmd.has(id) ? openCmd.delete(id) : openCmd.add(id); renderAdmin(); };
    });
    root.querySelectorAll('[data-claim]').forEach((el) => { el.onclick = () => showClaim(el.dataset.claim); });
    root.querySelectorAll('[data-kick]').forEach((el) => {
      const p = state.players.find((x) => x.id === el.dataset.kick);
      el.onclick = () => send('admin:kick', { id: el.dataset.kick }, { text: `${p ? p.name : 'Spieler'} wirklich entfernen?`, ok: 'Entfernen' });
    });
  }
  // ---------------------------------------------------------------- table editor (console)
  let tblSel = null; // player id picked for placing
  let tblDrag = null; // seat being moved with the mouse
  const pname = (id) => { const p = state.players.find((x) => x.id === id); return p ? p.name : '?'; };

  function renderTable() {
    if (tblDrag) return; // don't pull the seat away under the mouse
    const tbl = $('tbl');
    const t = state.turn;
    if (tblSel && !state.players.some((p) => p.id === tblSel)) tblSel = null;
    tbl.className = 'tbl shape-' + state.table.shape;
    $('tblShape').value = state.table.shape;
    const num = {};
    VL.seatOrder(state.table).forEach((x, i) => { num[x.index] = i + 1; });
    const active = VL.activePlayer(state);
    tbl.innerHTML = '<div class="tbl-top"><span>im Uhrzeigersinn ↻</span></div>' + state.table.seats.map((x, i) => {
      const p = x.pid && state.players.find((o) => o.id === x.pid);
      const hex = p ? VL.colorHex(state, p.color) : '';
      const cls = ['seat', p ? 'taken' : 'empty', p && p.id === tblSel ? 'sel' : '', p && active && p.id === active.id ? 'active' : ''].join(' ');
      return `<div class="${cls}" data-seat="${i}" style="left:${x.x * 100}%;top:${x.y * 100}%;${p ? `background:${hex};color:${VL.textOn(hex)}` : ''}">
        <span class="seat-no">${num[i]}</span>
        <span class="seat-name">${p ? VL.esc(p.name) : 'frei'}</span>
        ${p && p.id === state.startPlayerId && state.phase === 'running' ? '<span class="seat-star" title="Startspieler">★</span>' : ''}
      </div>`;
    }).join('');

    const seated = new Set(state.table.seats.map((x) => x.pid));
    const free = state.players.filter((p) => !seated.has(p.id));
    $('tblFree').innerHTML = !state.players.length ? '' : free.length
      ? '<div class="tbl-free-title">Noch ohne Platz:</div>' + free.map((p) => {
          const hex = VL.colorHex(state, p.color);
          return `<button class="free-chip ${p.id === tblSel ? 'sel' : ''}" data-free="${p.id}" style="background:${hex};color:${VL.textOn(hex)}">${VL.esc(p.name)}</button>`;
        }).join('')
      : '<div class="tbl-ok">✓ Alle Spieler sitzen am Tisch.</div>';

    $('tblHint').innerHTML = tblSel
      ? `<b>${VL.esc(pname(tblSel))}</b> ausgewählt – jetzt auf einen Platz klicken (ein besetzter Platz wird getauscht).
         ${seated.has(tblSel) ? '<button class="mini" id="tblUnseat">Vom Platz nehmen</button>' : ''}`
      : 'Spieler anklicken, dann einen Platz. Plätze lassen sich mit der Maus an ihre echte Position ziehen. Gespielt wird im Uhrzeigersinn: Platz 1 → 2 → 3 …';

    $('turnPanel').innerHTML = turnPanelHtml(t);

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

  function orderList(t, mode) {
    return `<ol class="order">${t.order.map((id, i) => {
      const mark = mode === 'confirm' ? (i < t.confirmed ? '✓' : i === t.confirmed ? '…' : '') : (i === t.active ? '▶' : '');
      const cls = mode === 'confirm' ? (i < t.confirmed ? 'done' : i === t.confirmed ? 'now' : '') : (i === t.active ? 'now' : '');
      return `<li class="${cls}"><span>${VL.esc(pname(id))}</span><b>${mark}</b></li>`;
    }).join('')}</ol>`;
  }

  function turnPanelHtml(t) {
    if (!VL.turnsOn(state)) {
      return '<p class="hint">Rundentimer ist aus – Züge werden nicht verfolgt. Die Sitzordnung bestimmt trotzdem die Anordnung auf dem Dashboard.</p>';
    }
    if (state.phase !== 'running') {
      return '<p class="hint">Plätze am besten schon jetzt festlegen. Nach der Auslosung des Startspielers bestätigen die Spieler die Reihenfolge nacheinander auf ihrem Handy.</p>';
    }
    if (VL.winner(state)) return '<p class="hint">Partie entschieden – keine Züge mehr.</p>';
    const complete = VL.seatingComplete(state);
    if (t.status === 'seating') {
      return `${t.issue ? `<p class="warn">⚠ ${VL.esc(t.issue.by)} meldet: Reihenfolge stimmt nicht${t.issue.after ? ` (sitzt nicht direkt nach ${VL.esc(t.issue.after)})` : ''}.</p>` : ''}
        <p>Sitzordnung prüfen, dann festlegen. Danach bestätigen die Spieler nacheinander auf ihrem Handy.</p>
        <button class="btn primary" data-turn="fixOrder" ${complete ? '' : 'disabled'}>Reihenfolge festlegen</button>
        ${complete ? '' : '<p class="hint">Erst alle Spieler auf einen Platz setzen.</p>'}`;
    }
    if (t.status === 'confirm') {
      return `<p>Die Spieler bestätigen die Reihenfolge – gerade ist <b>${VL.esc(pname(t.order[t.confirmed]))}</b> dran (${t.confirmed + 1}/${t.order.length}).</p>
        ${orderList(t, 'confirm')}
        <button class="btn" data-turn="skipConfirm">Bestätigung überspringen</button>`;
    }
    return `<p class="turn-now">Runde ${t.number} · <b>${VL.esc(pname(t.order[t.active]))}</b> ist am Zug <span class="tt" data-turn-timer></span></p>
      ${orderList(t, 'run')}
      <div class="turn-btns">
        <button class="btn" data-turn="prev">◀ Zurück</button>
        <button class="btn primary" data-turn="next">Zug beenden ▶</button>
        ${state.settings.turnTimer > 0 ? '<button class="btn" data-turn="restartTimer">Timer neu starten</button>' : ''}
        <button class="btn ghost" data-turn="fixOrder" data-confirm="Sitzordnung neu bestätigen lassen? Es geht danach mit dem aktuellen Spieler weiter." ${complete ? '' : 'disabled'}>Reihenfolge neu bestätigen</button>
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
      el.style.left = tblDrag.nx * 100 + '%';
      el.style.top = tblDrag.ny * 100 + '%';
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
  $('tblClear').onclick = () => send('admin:table', { action: 'clear' }, { text: 'Alle Plätze leeren?', ok: 'Leeren' });
  $('tblRelayout').onclick = () => send('admin:table', { action: 'relayout' });

  // ---------------------------------------------------------------- reconnect (seat takeover)
  let claimFor = null;
  function showClaim(id) {
    const p = state.players.find((x) => x.id === id);
    if (!p) return;
    socket.emit('admin:claimCode', { id }, (r) => {
      if (r.error) { $('adminError').textContent = r.error; return; }
      claimFor = id;
      $('claimName').textContent = p.name;
      $('claimQr').innerHTML = r.svg;
      $('claimUrl').textContent = r.url;
      $('claimMin').textContent = r.minutes;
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
  $('restoreNo').onclick = () => send('admin:restore', { restore: false }, { text: 'Neue Session starten? Die gespeicherte Partie und alle Anmeldungen werden verworfen.', ok: 'Neue Session' });

  $('setLife').addEventListener('blur', () => setTimeout(() => renderAdmin.pending && renderAdmin(), 0));
})();
