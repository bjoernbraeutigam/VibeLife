(() => {
  const $ = (id) => document.getElementById(id);
  const socket = io();
  const TOKEN_KEY = 'vl-token';
  let state = null;
  let myId = null;
  let helloDone = false;
  let editing = false;
  let selectedColor = null;
  let selectedAvatar = null;
  let lastLife = null;
  let clockOffset = 0; // server time − local time
  let wasMyTurn = false;
  let notice = null; // { title, text }

  // A QR code from the game master (?claim=…) lets this device take over an existing seat.
  let claimCode = new URLSearchParams(location.search).get('claim');
  if (claimCode) history.replaceState(null, '', location.pathname);

  const screens = ['connecting', 'joinScreen', 'closedScreen', 'waitScreen', 'gameScreen', 'noticeScreen', 'restoreScreen'];
  function show(id) { screens.forEach((s) => $(s).classList.toggle('hidden', s !== id)); }

  const me = () => state && state.players.find((p) => p.id === myId);
  const buzz = (ms = 12) => navigator.vibrate && navigator.vibrate(ms);

  // Keep the phone's screen on while the page is open (Wake Lock, or a silent video over plain http).
  // Players can switch it off; the choice is remembered on the device.
  const AWAKE_KEY = 'vl-keep-awake';
  function setKeepAwake(on) {
    try { localStorage.setItem(AWAKE_KEY, on ? '1' : '0'); } catch {}
    document.querySelectorAll('.awake-toggle').forEach((el) => { el.checked = on; });
    VLKeepAwake.setEnabled(on);
  }
  let keepAwakeOn = true;
  try { keepAwakeOn = localStorage.getItem(AWAKE_KEY) !== '0'; } catch {}
  document.querySelectorAll('.awake-toggle').forEach((el) => {
    el.checked = keepAwakeOn;
    el.onchange = () => setKeepAwake(el.checked);
  });
  if (!keepAwakeOn) VLKeepAwake.setEnabled(false);
  VLKeepAwake.start();

  // ---------------------------------------------------------------- connection
  socket.on('connect', () => {
    helloDone = false;
    if (claimCode) {
      const code = claimCode;
      claimCode = null;
      socket.emit('player:claim', { code }, (r) => {
        if (r.ok) {
          myId = r.id;
          localStorage.setItem(TOKEN_KEY, r.token);
          helloDone = true;
          buzz(30);
          render();
        } else {
          notice = { title: 'Übernahme fehlgeschlagen', text: r.error };
          hello();
        }
      });
    } else {
      hello();
    }
  });

  function hello() {
    const token = localStorage.getItem(TOKEN_KEY);
    socket.emit('player:hello', { token }, (r) => {
      if (r.ok) myId = r.id;
      else if (r.pending) myId = null; // keep the login until the game master has decided
      else { myId = null; localStorage.removeItem(TOKEN_KEY); }
      helloDone = true;
      render();
    });
  }
  socket.on('disconnect', () => show('connecting'));
  socket.on('state', (s) => {
    // Session just restored or replaced: show "connecting" until the phone has logged in again.
    if (state && state.restore && !s.restore) helloDone = false;
    state = s;
    clockOffset = s.serverNow - Date.now();
    if (s.restore) myId = null; // server restarted: keep the login, wait for the game master
    else if (myId && !me()) forget();
    render();
  });
  socket.on('replaced', () => {
    forget();
    notice = { title: 'Platz übertragen', text: 'Der Spielleiter hat deinen Platz auf ein anderes Gerät übertragen. Hier bist du jetzt abgemeldet.' };
    render();
  });
  // The game master restored the old session or started a new one: log in again.
  socket.on('resession', () => { helloDone = false; hello(); });
  socket.on('kicked', () => { if (myId) forget(); render(); });

  function forget() {
    myId = null;
    editing = false;
    selectedColor = null;
    selectedAvatar = null;
    localStorage.removeItem(TOKEN_KEY);
  }

  // ---------------------------------------------------------------- render
  function render() {
    if (!state || !helloDone || !socket.connected) return show('connecting');
    if (notice) {
      $('noticeTitle').textContent = notice.title;
      $('noticeText').textContent = notice.text;
      document.documentElement.style.removeProperty('--c');
      return show('noticeScreen');
    }
    if (state.restore) {
      document.documentElement.style.removeProperty('--c');
      return show('restoreScreen');
    }
    const p = me();
    if (!p) {
      const full = state.players.length >= state.maxPlayers;
      if (state.phase !== 'lobby' || full) {
        $('closedScreen').querySelector('h1').textContent = full && state.phase === 'lobby' ? 'Spiel ist voll' : 'Spiel läuft bereits';
        return show('closedScreen');
      }
      return renderForm(null);
    }
    if (state.phase === 'lobby') return editing ? renderForm(p) : renderWait(p);
    editing = false;
    renderGame(p);
  }

  function setTheme(hex) {
    document.documentElement.style.setProperty('--c', hex);
    document.documentElement.style.setProperty('--t', VL.textOn(hex));
    document.querySelector('meta[name=theme-color]').content = hex;
  }

  // ---------- join / edit form
  function renderForm(p) {
    const wasHidden = $('joinScreen').classList.contains('hidden');
    show('joinScreen');
    document.documentElement.style.removeProperty('--c');
    $('joinTitle').textContent = p ? 'Bearbeiten' : 'Mitspielen';
    $('joinBtn').textContent = p ? 'Speichern' : 'Beitreten';
    $('cancelEdit').classList.toggle('hidden', !p);
    if (wasHidden) {
      $('nameInput').value = p ? p.name : $('nameInput').value;
      selectedColor = p ? p.color : selectedColor;
      selectedAvatar = p ? p.avatar : selectedAvatar;
    }
    $('nameInput').maxLength = state.maxName;
    updateCount();

    const taken = new Set(state.players.filter((o) => !p || o.id !== p.id).map((o) => o.color));
    if (selectedColor && taken.has(selectedColor)) selectedColor = null;
    $('palette').innerHTML = state.palette.map((c) => `
      <button type="button" class="swatch ${c.id === selectedColor ? 'sel' : ''} ${taken.has(c.id) ? 'taken' : ''}"
        data-color="${c.id}" style="background:${c.hex};color:${VL.textOn(c.hex)}" ${taken.has(c.id) ? 'disabled' : ''}
        aria-label="${c.name}${taken.has(c.id) ? ' (vergeben)' : ''}">${c.id === selectedColor ? '✓' : taken.has(c.id) ? '✕' : ''}</button>`).join('');
    $('palette').querySelectorAll('.swatch').forEach((b) => {
      b.onclick = () => { selectedColor = b.dataset.color; buzz(); renderForm(me()); };
    });

    // Avatars are unique like colours; a free one is preselected so joining stays quick.
    const takenAv = new Set(state.players.filter((o) => !p || o.id !== p.id).map((o) => o.avatar));
    if (selectedAvatar && takenAv.has(selectedAvatar)) selectedAvatar = null;
    if (!selectedAvatar) {
      const free = state.avatars.filter((a) => !takenAv.has(a.id));
      if (free.length) selectedAvatar = free[Math.floor(Math.random() * free.length)].id;
    }
    const cur = state.avatars.find((a) => a.id === selectedAvatar);
    $('avatarName').textContent = cur ? cur.name : '';
    $('avatarGrid').innerHTML = state.avatars.map((a) => `
      <button type="button" class="av-pick ${a.id === selectedAvatar ? 'sel' : ''} ${takenAv.has(a.id) ? 'taken' : ''}"
        data-avatar="${a.id}" ${takenAv.has(a.id) ? 'disabled' : ''} aria-label="${VL.esc(a.name)}${takenAv.has(a.id) ? ' (vergeben)' : ''}">${VLAvatars.svg(a.id)}</button>`).join('');
    $('avatarGrid').querySelectorAll('.av-pick').forEach((b) => {
      b.onclick = () => { selectedAvatar = b.dataset.avatar; buzz(); renderForm(me()); };
    });
  }

  function updateCount() {
    const n = Array.from($('nameInput').value).length;
    $('nameCount').textContent = `${n}/${state ? state.maxName : 28}`;
  }
  $('nameInput').addEventListener('input', updateCount);

  $('joinScreen').onsubmit = (e) => {
    e.preventDefault();
    const name = $('nameInput').value.trim();
    if (!name) return ($('joinError').textContent = 'Bitte einen Namen eingeben.');
    if (!selectedColor) return ($('joinError').textContent = 'Bitte eine Farbe wählen.');
    if (!selectedAvatar) return ($('joinError').textContent = 'Bitte einen Avatar wählen.');
    $('joinError').textContent = '';
    $('nameInput').blur();
    if (me()) {
      socket.emit('player:update', { name, color: selectedColor, avatar: selectedAvatar }, (r) => {
        if (r.error) return ($('joinError').textContent = r.error);
        editing = false;
        render();
      });
    } else {
      socket.emit('player:join', { name, color: selectedColor, avatar: selectedAvatar }, (r) => {
        if (r.error) return ($('joinError').textContent = r.error);
        myId = r.id;
        localStorage.setItem(TOKEN_KEY, r.token);
        buzz(30);
        keepAwake();
        render();
      });
    }
  };
  $('noticeOk').onclick = () => { notice = null; render(); };
  $('cancelEdit').onclick = () => { editing = false; $('joinError').textContent = ''; render(); };

  // ---------- lobby wait
  function renderWait(p) {
    show('waitScreen');
    const hex = VL.colorHex(state, p.color);
    setTheme(hex);
    $('meCard').innerHTML = `<div class="me-av">${VLAvatars.svg(p.avatar)}</div><div class="me-name">${VL.esc(p.name)}</div><div class="me-sub">bist dabei ✓</div>`;
    $('waitCount').textContent = `${state.players.length} von ${state.maxPlayers} Spielern angemeldet`;
  }
  $('editBtn').onclick = () => { editing = true; render(); };
  $('leaveBtn').onclick = async () => {
    if (!(await vlConfirm('Wirklich austreten?', { ok: 'Austreten' }))) return;
    socket.emit('player:leave', {}, (r) => { if (r.ok) { forget(); render(); } });
  };

  // ---------- game
  function renderGame(p) {
    show('gameScreen');
    const hex = VL.colorHex(state, p.color);
    setTheme(hex);
    $('gName').innerHTML = `<span class="g-av">${VLAvatars.svg(p.avatar)}</span><span class="g-name-text">${VL.esc(p.name)}</span>`;
    const starter = state.players.find((o) => o.id === state.startPlayerId);
    $('gStart').textContent = !starter ? '' : starter.id === p.id ? '★ Du beginnst!' : `Start: ${starter.name}`;
    $('gStart').classList.toggle('me', !!starter && starter.id === p.id);

    const lifeEl = $('gLife');
    lifeEl.textContent = p.life;
    if (lastLife !== null && lastLife !== p.life) {
      lifeEl.classList.remove('down', 'up');
      void lifeEl.offsetWidth;
      lifeEl.classList.add(p.life < lastLife ? 'down' : 'up');
    }
    lastLife = p.life;
    $('gDead').classList.toggle('hidden', !VL.isDead(p, state));

    const win = VL.winner(state);
    const iWon = !!win && win.players.some((o) => o.id === p.id);
    $('gWin').classList.toggle('hidden', !win);
    $('gWin').classList.toggle('me', iWon);
    if (win) $('gWin').textContent = iWon ? (win.team ? '🏆 Dein Team hat gewonnen!' : '🏆 Du hast gewonnen!') : `🏆 ${VL.sideName(win)} hat gewonnen`;
    if (win) $('gDead').classList.add('hidden');

    renderTurn(p, win);

    // Overview of everyone's life total: in turn order, else around the table, else teams together / join order.
    const teams = VL.teamsUsed(state);
    const active = win ? null : VL.activePlayer(state);
    const byId = (id) => state.players.find((o) => o.id === id);
    let order;
    if (state.turn.order.length) order = state.turn.order.map(byId).filter(Boolean);
    else if (state.table.seats.some((x) => x.pid)) order = VL.seatOrder(state.table).map((x) => byId(x.pid)).filter(Boolean);
    else order = teams ? VL.sides(state).flatMap((s) => s.players) : state.players;
    order = order.concat(state.players.filter((o) => !order.includes(o)));
    $('gOverview').innerHTML = order.map((o) => {
      const oh = VL.colorHex(state, o.color);
      const cls = ['ov-chip', o.id === p.id ? 'me' : '', VL.isDead(o, state) ? 'dead' : '', o.id === state.startPlayerId ? 'start' : '', active && active.id === o.id ? 'active' : ''].join(' ');
      return `<div class="${cls}" style="--oc:${oh};--ot:${VL.textOn(oh)}">
        <span class="ov-name">${teams && o.team ? `<b class="ov-team">T${o.team}</b>` : ''}${o.id === state.startPlayerId ? '★ ' : ''}${VL.esc(o.name)}</span>
        <span class="ov-life">${o.life}</span>
      </div>`;
    }).join('');

    const others = state.players.filter((o) => o.id !== p.id);
    $('gCmd').innerHTML = others.length
      ? others.map((o) => {
          const v = p.cmd[o.id] || 0;
          const oh = VL.colorHex(state, o.color);
          return `<div class="cmd-row ${v >= 21 ? 'lethal' : ''}">
            <span class="cmd-who" style="--oc:${oh};--ot:${VL.textOn(oh)}">${VL.esc(o.name)}</span>
            <button class="cbtn" data-from="${o.id}" data-d="-1">−</button>
            <span class="cmd-val">${v}</span>
            <button class="cbtn" data-from="${o.id}" data-d="1">+</button>
          </div>`;
        }).join('')
      : '<p class="cmd-hint">Keine Gegner.</p>';
    $('gCmd').querySelectorAll('.cbtn').forEach((b) => {
      b.onclick = () => { buzz(); socket.emit('player:cmd', { fromId: b.dataset.from, delta: Number(b.dataset.d) }); };
    });
    $('gCmdHint').textContent = state.settings.cmdAffectsLife ? 'Commander-Schaden wird automatisch von den Lebenspunkten abgezogen. 21 = raus.' : '21 Commander-Schaden von einem Gegner = raus.';
  }

  // ---------- turns
  function renderTurn(p, win) {
    const t = state.turn;
    const panel = $('gTurn');
    const box = $('confirmBox');
    const on = !win && t && t.status !== 'off';
    panel.classList.toggle('hidden', !on);
    box.classList.add('hidden');
    panel.classList.remove('mine');
    if (!on) { wasMyTurn = false; return; }
    const name = (id) => { const o = state.players.find((x) => x.id === id); return o ? VL.esc(o.name) : '?'; };

    if (t.status === 'seating') {
      panel.innerHTML = '<div class="t-msg">Der Spielleiter legt die Sitzordnung fest …</div>';
    } else if (t.status === 'confirm') {
      const k = t.order.indexOf(p.id);
      if (k === t.confirmed) {
        box.classList.remove('hidden');
        $('confirmText').innerHTML = k === 0
          ? '<b>Du beginnst.</b> Danach geht es im Uhrzeigersinn weiter:'
          : `Du bist direkt nach <b>${name(t.order[k - 1])}</b> dran. Sitzt ${name(t.order[k - 1])} so neben dir?`;
        $('confirmOrder').innerHTML = t.order.map((id) => `<li class="${id === p.id ? 'me' : ''}">${name(id)}</li>`).join('');
        panel.innerHTML = '<div class="t-msg">Bitte die Sitzordnung bestätigen.</div>';
      } else {
        panel.innerHTML = `<div class="t-msg">${k >= 0 && k < t.confirmed ? '✓ Bestätigt. ' : ''}Warte auf <b>${name(t.order[t.confirmed])}</b> (${t.confirmed + 1}/${t.order.length}) …</div>`;
      }
    } else if (t.status === 'running') {
      const mine = t.order[t.active] === p.id;
      panel.classList.toggle('mine', mine);
      if (mine) {
        panel.innerHTML = `<div class="t-row"><span class="t-label">Du bist am Zug · Runde ${t.number}</span><span class="t-timer" data-turn-timer></span></div>
          <button id="endTurn" class="btn primary end-btn">Zug beenden ⏭</button>`;
        $('endTurn').onclick = () => {
          $('endTurn').disabled = true;
          buzz(25);
          socket.emit('player:endTurn', {}, () => {});
        };
      } else {
        // How many turns until it's mine (skipping players who are out).
        let wait = 0;
        for (let k = 1; k < t.order.length; k++) {
          const o = state.players.find((x) => x.id === t.order[(t.active + k) % t.order.length]);
          if (!o) continue;
          if (o.id === p.id) { wait += 1; break; }
          if (!VL.isDead(o, state)) wait += 1;
        }
        const dead = VL.isDead(p, state);
        panel.innerHTML = `<div class="t-row"><span class="t-label"><b>${name(t.order[t.active])}</b> ist am Zug</span><span class="t-timer" data-turn-timer></span></div>
          ${dead ? '' : `<div class="t-sub">${wait === 1 ? 'Du bist als Nächstes dran.' : `Du bist in ${wait} Zügen dran.`}</div>`}`;
      }
      if (mine && !wasMyTurn) buzz([120, 80, 120]);
      wasMyTurn = mine;
    }
    VL.tickTimers(state, clockOffset);
  }
  setInterval(() => state && VL.tickTimers(state, clockOffset), 250);
  $('confirmYes').onclick = () => { buzz(20); socket.emit('player:confirmOrder', { ok: true }, () => {}); };
  $('confirmNo').onclick = async () => {
    if (await vlConfirm('Dem Spielleiter melden, dass die Reihenfolge nicht stimmt?', { ok: 'Melden', danger: false })) socket.emit('player:confirmOrder', { ok: false }, () => {});
  };

  document.querySelectorAll('.lbtn').forEach((b) => {
    b.onclick = () => { buzz(); socket.emit('player:life', { delta: Number(b.dataset.d) }); };
  });

})();
