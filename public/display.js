(() => {
  const $ = (id) => document.getElementById(id);
  // /tv = display only (TV), /admin = game master console (laptop), / = both on one screen
  const MODE = /^\/tv\b/.test(location.pathname) ? 'tv' : /^\/admin\b/.test(location.pathname) ? 'admin' : 'combined';
  document.body.classList.add('mode-' + MODE);
  if (MODE === 'admin') document.title = 'VibeLife – Spielleiter';
  const socket = io();
  let state = null;
  let lastRound = null;
  let isAdmin = false;
  let drawing = false;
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
      $('tvUrl').textContent = info.tvUrl;
    } catch (e) {
      $('joinUrl').textContent = 'QR-Code konnte nicht geladen werden.';
    }
  }
  loadQr();

  // ---------------------------------------------------------------- state
  socket.on('connect', () => {
    $('status').textContent = '';
    if (MODE !== 'admin') socket.emit('display:hello');
    const pin = MODE !== 'tv' && sessionStorage.getItem('vl-pin');
    if (pin) socket.emit('admin:auth', { pin }, (r) => { isAdmin = r.ok; renderAdmin(); });
  });
  socket.on('disconnect', () => { $('status').textContent = 'Verbindung getrennt …'; });

  socket.on('state', (s) => {
    const prevRound = lastRound;
    state = s;
    lastRound = s.round;
    render();
    if (MODE !== 'admin' && prevRound !== null && s.round !== prevRound && s.phase === 'running' && s.startPlayerId) playDraw();
  });

  function render() {
    const running = state.phase === 'running';
    $('lobby').classList.toggle('hidden', running);
    $('board').classList.toggle('hidden', !running);
    if (MODE !== 'admin') { if (running) renderBoard(); else renderLobby(); }
    if (MODE !== 'tv') { renderConsoleInfo(); renderAdmin(); }
  }

  // ---------------------------------------------------------------- console status (/admin)
  function renderConsoleInfo() {
    if (MODE !== 'admin') return;
    const tv = $('tvStatus');
    tv.textContent = state.displays ? `✓ Fernseher verbunden${state.displays > 1 ? ` (${state.displays} Anzeigen)` : ''}` : '⚠ Noch keine Anzeige verbunden';
    tv.className = 'tv-status ' + (state.displays ? 'ok' : 'warn');
    const online = state.players.filter((p) => p.connected).length;
    const starter = state.players.find((p) => p.id === state.startPlayerId);
    $('gameStatus').textContent = state.phase === 'running'
      ? `Spiel läuft · ${state.players.length} Spieler · Startspieler: ${starter ? starter.name : '–'}`
      : `Lobby · ${state.players.length} / ${state.maxPlayers} Spieler angemeldet (${online} online)`;
  }

  // ---------------------------------------------------------------- lobby
  function renderLobby() {
    $('lobbyCount').textContent = `${state.players.length} / ${state.maxPlayers}`;
    const items = state.players.map((p) => {
      const hex = VL.colorHex(state, p.color);
      return `<li style="--c:${hex};--t:${VL.textOn(hex)}">
        <span class="name">${VL.esc(p.name)}</span>
        ${p.connected ? '' : '<span class="offline">offline</span>'}
      </li>`;
    });
    for (let i = state.players.length; i < state.maxPlayers; i++) items.push('<li class="empty">frei</li>');
    $('lobbyList').innerHTML = items.join('');
  }

  // ---------------------------------------------------------------- board
  function renderBoard() {
    const n = state.players.length;
    const cols = n <= 1 ? 1 : n <= 4 ? 2 : n <= 6 ? 3 : 4;
    const rows = Math.ceil(n / cols) || 1;
    const board = $('board');
    board.style.setProperty('--cols', cols);
    board.style.setProperty('--rows', rows);
    // Font size for browsers without container query units (older smart-TV browsers).
    board.style.setProperty('--fs', Math.round(Math.min((innerHeight - 70) / rows * 0.42, innerWidth / cols * 0.36)) + 'px');

    // Keep existing tiles so the life change animation can compare values.
    const prev = {};
    board.querySelectorAll('.tile').forEach((t) => { prev[t.dataset.id] = Number(t.dataset.life); });

    const hits = []; // [playerId, lifeLost]
    board.innerHTML = state.players.map((p) => {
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
      if (flash === 'down') hits.push([p.id, prev[p.id] - p.life]);
      return `<div class="tile ${dead ? 'dead' : ''} ${flash}" data-id="${p.id}" data-life="${p.life}" style="--c:${hex};--t:${VL.textOn(hex)}">
        <div class="tile-head">
          <span class="tile-name">${VL.esc(p.name)}</span>
          ${isStart ? '<span class="badge">Startspieler</span>' : ''}
          ${p.connected ? '' : '<span class="badge off">offline</span>'}
        </div>
        <div class="life">${p.life}</div>
        ${others.length ? `<div class="cmds">${cmd}</div>` : ''}
        ${dead ? '<div class="dead-label">Ausgeschieden</div>' : ''}
      </div>`;
    }).join('');
    if (state.settings.bloodFx !== false) {
      hits.forEach(([id, lost]) => {
        const tile = board.querySelector(`.tile[data-id="${id}"]`);
        if (tile) splatter(tile, lost);
      });
    }
  }

  // ---------------------------------------------------------------- blood splatter
  // Drawn in a fixed layer above the board, so re-rendering the tiles doesn't cut it off.
  const SVGNS = 'http://www.w3.org/2000/svg';
  const rnd = (a, b) => a + Math.random() * (b - a);
  function splatter(tile, lost) {
    const box = tile.getBoundingClientRect();
    const base = Math.min(box.width, box.height);
    const count = Math.min(1 + Math.floor(lost / 5), 3);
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
      $('fx').appendChild(svg);
      setTimeout(() => svg.remove(), 3400 + n * 90);
    }
  }

  // ---------------------------------------------------------------- start-player draw
  function playDraw() {
    if (drawing) return;
    drawing = true;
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
      nameEl.style.background = hex;
      nameEl.style.color = VL.textOn(hex);
    };
    const step = () => {
      if (delay > 380 && players[i % players.length].id === winner.id) {
        show(winner);
        ov.classList.add('done');
        ov.querySelector('.draw-label').textContent = 'Es beginnt:';
        setTimeout(() => { ov.classList.add('hidden'); drawing = false; }, 3200);
        return;
      }
      i++;
      show(players[i % players.length]);
      delay = players.length > 1 ? Math.min(450, delay * 1.13) : delay * 3;
      setTimeout(step, delay);
    };
    step();
  }

  // ---------------------------------------------------------------- TV extras
  const claimModal = $('claimModal');
  $('fsBtn').onclick = () => {
    const el = document.documentElement;
    if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    else if (el.requestFullscreen || el.webkitRequestFullscreen) (el.requestFullscreen || el.webkitRequestFullscreen).call(el);
  };
  if (MODE === 'tv') {
    // Hide the mouse pointer and the fullscreen button when nobody is touching the TV.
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

  function send(event, data, confirmText) {
    if (confirmText && !confirm(confirmText)) return;
    socket.emit(event, data, (r) => {
      $('adminError').textContent = r && r.error ? r.error : '';
      if (r && r.error === 'Kein Adminzugang.') { isAdmin = false; sessionStorage.removeItem('vl-pin'); renderAdmin(); }
    });
  }

  function renderAdmin() {
    $('pinView').classList.toggle('hidden', isAdmin);
    $('adminView').classList.toggle('hidden', !isAdmin);
    if (!isAdmin || !state || modal.classList.contains('hidden')) return;
    // Don't rebuild while someone types into a field.
    const active = document.activeElement;
    if (active && active.closest && active.closest('#adminView') && active.matches('input[type=text], input[type=number]')) {
      renderAdmin.pending = true;
      return;
    }
    renderAdmin.pending = false;

    const running = state.phase === 'running';
    const actions = running
      ? [
          ['admin:restart', 'Neue Partie (gleiche Spieler)', 'primary', 'Neue Partie starten? Lebenspunkte werden zurückgesetzt und der Startspieler neu ausgelost.'],
          ['admin:rerollStart', 'Startspieler neu auslosen', '', null],
          ['admin:toLobby', 'Zurück zur Lobby', '', 'Zurück zur Lobby? Lebenspunkte werden zurückgesetzt, Spieler bleiben angemeldet.'],
          ['admin:resetAll', 'Alles zurücksetzen', 'danger', 'Wirklich ALLES zurücksetzen? Alle Spieler werden abgemeldet.'],
        ]
      : [
          ['admin:start', `Spiel starten (${state.players.length} Spieler)`, 'primary', null],
          ['admin:resetAll', 'Alles zurücksetzen', 'danger', 'Wirklich ALLES zurücksetzen? Alle Spieler werden abgemeldet.'],
        ];
    $('adminActions').innerHTML = actions
      .map(([ev, label, cls, conf], i) => `<button class="btn ${cls}" data-act="${i}" ${ev === 'admin:start' && !state.players.length ? 'disabled' : ''}>${label}</button>`)
      .join('') + '<button class="btn ghost" id="logoutBtn">Abmelden</button>';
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

    $('setLife').value = state.settings.startingLife;
    $('setLife').onchange = (e) => send('admin:settings', { startingLife: e.target.value });
    $('setCmdLife').checked = state.settings.cmdAffectsLife;
    $('setCmdLife').onchange = (e) => send('admin:settings', { cmdAffectsLife: e.target.checked });
    $('setBlood').checked = state.settings.bloodFx !== false;
    $('setBlood').onchange = (e) => send('admin:settings', { bloodFx: e.target.checked });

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
          <span class="swatch"></span>
          <input type="text" maxlength="${state.maxName}" value="${VL.esc(p.name)}" data-name="${p.id}">
          <select data-color="${p.id}">${colorOpts}</select>
          <div class="ap-life">
            <button class="mini" data-life="${p.id}|-5">−5</button>
            <button class="mini" data-life="${p.id}|-1">−1</button>
            <input type="number" value="${p.life}" data-setlife="${p.id}">
            <button class="mini" data-life="${p.id}|1">+1</button>
            <button class="mini" data-life="${p.id}|5">+5</button>
          </div>
          ${others.length ? `<button class="mini wide" data-toggle="${p.id}">Commander ${openCmd.has(p.id) ? '▲' : '▼'}</button>` : ''}
          <button class="mini reconnect ${p.connected ? '' : 'off'}" data-claim="${p.id}" title="QR-Code anzeigen, um den Spieler (auch auf einem neuen Gerät) wieder zu verbinden">📱 Neu verbinden</button>
          <button class="mini danger" data-kick="${p.id}" title="Spieler entfernen">✕</button>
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
      el.onclick = () => send('admin:kick', { id: el.dataset.kick }, `${p ? p.name : 'Spieler'} wirklich entfernen?`);
    });
  }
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

  $('setLife').addEventListener('blur', () => setTimeout(() => renderAdmin.pending && renderAdmin(), 0));
})();
