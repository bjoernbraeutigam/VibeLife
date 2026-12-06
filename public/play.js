(() => {
  const $ = (id) => document.getElementById(id);
  const socket = io();
  const TOKEN_KEY = 'vl-token';
  let state = null;
  let myId = null;
  let helloDone = false;
  let editing = false;
  let selectedColor = null;
  let lastLife = null;
  let notice = null; // { title, text }

  // A QR code from the game master (?claim=…) lets this device take over an existing seat.
  let claimCode = new URLSearchParams(location.search).get('claim');
  if (claimCode) history.replaceState(null, '', location.pathname);

  const screens = ['connecting', 'joinScreen', 'closedScreen', 'waitScreen', 'gameScreen', 'noticeScreen'];
  function show(id) { screens.forEach((s) => $(s).classList.toggle('hidden', s !== id)); }

  const me = () => state && state.players.find((p) => p.id === myId);
  const buzz = (ms = 12) => navigator.vibrate && navigator.vibrate(ms);

  // Keep the phone's screen on while playing.
  let wakeLock = null;
  async function keepAwake() {
    try { if ('wakeLock' in navigator && !wakeLock) { wakeLock = await navigator.wakeLock.request('screen'); wakeLock.onrelease = () => { wakeLock = null; }; } } catch {}
  }
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' && keepAwake());
  document.addEventListener('click', keepAwake, { once: true });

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
      else { myId = null; localStorage.removeItem(TOKEN_KEY); }
      helloDone = true;
      render();
    });
  }
  socket.on('disconnect', () => show('connecting'));
  socket.on('state', (s) => {
    state = s;
    if (myId && !me()) forget();
    render();
  });
  socket.on('replaced', () => {
    forget();
    notice = { title: 'Platz übertragen', text: 'Der Spielleiter hat deinen Platz auf ein anderes Gerät übertragen. Hier bist du jetzt abgemeldet.' };
    render();
  });
  socket.on('kicked', () => { if (myId) forget(); render(); });

  function forget() {
    myId = null;
    editing = false;
    selectedColor = null;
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
    $('joinError').textContent = '';
    $('nameInput').blur();
    if (me()) {
      socket.emit('player:update', { name, color: selectedColor }, (r) => {
        if (r.error) return ($('joinError').textContent = r.error);
        editing = false;
        render();
      });
    } else {
      socket.emit('player:join', { name, color: selectedColor }, (r) => {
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
    $('meCard').innerHTML = `<div class="me-name">${VL.esc(p.name)}</div><div class="me-sub">bist dabei ✓</div>`;
    $('waitCount').textContent = `${state.players.length} von ${state.maxPlayers} Spielern angemeldet`;
  }
  $('editBtn').onclick = () => { editing = true; render(); };
  $('leaveBtn').onclick = () => {
    if (!confirm('Wirklich austreten?')) return;
    socket.emit('player:leave', {}, (r) => { if (r.ok) { forget(); render(); } });
  };

  // ---------- game
  function renderGame(p) {
    show('gameScreen');
    const hex = VL.colorHex(state, p.color);
    setTheme(hex);
    $('gName').textContent = p.name;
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

    // Overview of everyone's life total: teams together, otherwise in join order.
    const teams = VL.teamsUsed(state);
    const order = teams ? VL.sides(state).flatMap((s) => s.players) : state.players;
    $('gOverview').innerHTML = order.map((o) => {
      const oh = VL.colorHex(state, o.color);
      const cls = ['ov-chip', o.id === p.id ? 'me' : '', VL.isDead(o, state) ? 'dead' : '', o.id === state.startPlayerId ? 'start' : ''].join(' ');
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

  document.querySelectorAll('.lbtn').forEach((b) => {
    b.onclick = () => { buzz(); socket.emit('player:life', { delta: Number(b.dataset.d) }); };
  });

})();
