// Several players on one phone or tablet ("shared device").
//
// The device keeps a list of seats in localStorage. With more than one seat, /play turns into a
// split screen: every seat is an iframe running the normal player page (/play?seat=<id>) with its
// own connection and its own sign-in token, so the server sees ordinary players. Seat "1" uses
// the normal token key, so a player who was already signed in keeps their seat.
//
// Frames talk to this page with postMessage: add a seat, remove their seat, flip their seat.
(function () {
  const SEATS_KEY = 'vl-seats';
  const ROT_KEY = 'vl-seat-rot';
  const MAX_SEATS = 4;
  const params = new URLSearchParams(location.search);
  const seatParam = params.get('seat');
  const inFrame = !!seatParam && window.parent !== window;

  function read(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch { return fallback; }
  }
  function write(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
  }
  function seats() {
    const s = read(SEATS_KEY, null);
    return Array.isArray(s) && s.length ? s.map(String) : ['1'];
  }
  const tokenKey = (seat) => (!seat || seat === '1' ? 'vl-token' : `vl-token-${seat}`);
  const newId = () => Math.random().toString(36).slice(2, 8);

  // Seats in the top row face the other way by default (players sit opposite each other).
  function topRow(i, n) {
    return n === 2 ? i === 0 : n === 3 ? i === 0 : i < 2;
  }
  function rotated(seat, i, n) {
    const r = read(ROT_KEY, {});
    return seat in r ? !!r[seat] : topRow(i, n);
  }

  function addSeat() {
    const s = seats();
    if (s.length >= MAX_SEATS) return null;
    const id = newId();
    s.push(id);
    write(SEATS_KEY, s);
    return id;
  }

  // Back to one seat: the remaining player moves to seat "1" (normal token key).
  function collapseIfSingle() {
    const s = seats();
    if (s.length !== 1) return false;
    if (s[0] !== '1') {
      try {
        const tok = localStorage.getItem(tokenKey(s[0]));
        if (tok) localStorage.setItem('vl-token', tok); else localStorage.removeItem('vl-token');
        localStorage.removeItem(tokenKey(s[0]));
      } catch {}
    }
    try { localStorage.removeItem(SEATS_KEY); localStorage.removeItem(ROT_KEY); } catch {}
    return true;
  }

  function removeSeat(seat) {
    const s = seats().filter((x) => x !== seat);
    if (!s.length) s.push('1');
    write(SEATS_KEY, s);
    try { localStorage.removeItem(tokenKey(seat)); } catch {}
    const r = read(ROT_KEY, {});
    delete r[seat];
    write(ROT_KEY, r);
  }

  // ---------------------------------------------------------------- split screen (top page)
  function startSplit() {
    document.body.classList.add('shared-host');
    document.querySelectorAll('body > *:not(script)').forEach((el) => el.classList.add('hidden'));
    const root = document.createElement('div');
    root.className = 'shared';
    document.body.appendChild(root);
    const frames = new Map(); // seat -> iframe

    // A reconnect code (?claim=…) opened on a shared device goes to a new seat.
    let claim = params.get('claim');
    if (claim) {
      history.replaceState(null, '', location.pathname);
      if (!addSeat()) claim = null;
    }

    function layout() {
      const s = seats();
      if (collapseIfSingle()) { location.replace('/play'); return; }
      root.dataset.n = String(s.length);
      for (const [seat, f] of frames) if (!s.includes(seat)) { f.remove(); frames.delete(seat); }
      s.forEach((seat, i) => {
        let f = frames.get(seat);
        if (!f) {
          f = document.createElement('iframe');
          f.setAttribute('allow', 'screen-wake-lock; fullscreen');
          f.title = `VibeLife ${i + 1}`;
          const extra = claim && i === s.length - 1 ? `&claim=${encodeURIComponent(claim)}` : '';
          f.src = `/play?seat=${encodeURIComponent(seat)}${extra}`;
          frames.set(seat, f);
        }
        f.style.order = String(i);
        f.classList.toggle('rot', rotated(seat, i, s.length));
        f.classList.toggle('wide', s.length === 3 && i === 0);
        if (f.parentNode !== root) root.appendChild(f);
      });
      claim = null;
    }

    window.addEventListener('message', (e) => {
      if (e.origin !== location.origin || !e.data || e.data.vl !== 'seat') return;
      const seat = [...frames].find(([, f]) => f.contentWindow === e.source)?.[0];
      if (!seat) return;
      if (e.data.action === 'add') addSeat();
      else if (e.data.action === 'remove') removeSeat(seat);
      else if (e.data.action === 'flip') {
        const s = seats();
        const r = read(ROT_KEY, {});
        r[seat] = !rotated(seat, s.indexOf(seat), s.length);
        write(ROT_KEY, r);
      }
      layout();
    });

    // Keep the screen on for all seats (the frames leave that to this page).
    try { if (localStorage.getItem('vl-keep-awake') === '0') VLKeepAwake.setEnabled(false); } catch {}
    VLKeepAwake.start();
    layout();
  }

  window.VLShared = {
    inFrame,
    seat: inFrame ? seatParam : '1',
    tokenKey: tokenKey(inFrame ? seatParam : '1'),
    max: MAX_SEATS,
    count: () => seats().length,
    canAdd: () => seats().length < MAX_SEATS,
    // true: this page shows the split screen and must not run the player page itself
    split: !inFrame && seats().length > 1,
    startSplit,
    // From a seat: ask for another seat on this device.
    add() {
      if (inFrame) { parent.postMessage({ vl: 'seat', action: 'add' }, location.origin); return; }
      if (addSeat()) location.reload();
    },
    remove() { if (inFrame) parent.postMessage({ vl: 'seat', action: 'remove' }, location.origin); },
    flip() { if (inFrame) parent.postMessage({ vl: 'seat', action: 'flip' }, location.origin); },
  };
})();
