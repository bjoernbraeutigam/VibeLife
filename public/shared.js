// Several players on one phone or tablet ("shared device").
//
// The device keeps a list of seats in localStorage. Every seat has its own sign-in token, so the
// server sees ordinary players. Seat "1" uses the normal token key, so a player who was already
// signed in keeps their seat.
//
//   /play               one seat: the normal player page; several seats: the table (table.js),
//                       one panel per seat, each with its own connection
//   /play?seat=<id>     the normal player page for one seat: joining and editing in full size
(function () {
  const SEATS_KEY = 'vl-seats';
  const ROT_KEY = 'vl-seat-rot';
  const MAX_SEATS = 4;
  const params = new URLSearchParams(location.search);

  function read(key, fallback) {
    try { const v = JSON.parse(localStorage.getItem(key)); return v === null ? fallback : v; } catch { return fallback; }
  }
  function write(key, v) {
    try { localStorage.setItem(key, JSON.stringify(v)); } catch {}
  }
  function seats() {
    const s = read(SEATS_KEY, null);
    return Array.isArray(s) && s.length ? s.map(String).slice(0, MAX_SEATS) : ['1'];
  }
  const tokenKey = (seat) => (!seat || seat === '1' ? 'vl-token' : `vl-token-${seat}`);
  const newId = () => Math.random().toString(36).slice(2, 8);

  // A seat page only for a seat this device knows.
  const seatParam = params.get('seat');
  const seat = seatParam && seats().includes(seatParam) ? seatParam : null;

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

  window.VLShared = {
    max: MAX_SEATS,
    seats,
    count: () => seats().length,
    // limit: players per phone allowed by the game master (settings.seatsPerDevice, default 1)
    canAdd: (limit = 1) => seats().length < Math.min(MAX_SEATS, limit),
    // This page is the seat page of a device with several seats (null: normal page or table).
    seat,
    seatNo: seat ? seats().indexOf(seat) + 1 : 0,
    // true: /play shows the table instead of the normal player page
    table: !seat && seats().length > 1,
    tokenKey: tokenKey(seat || '1'),
    tokenFor: tokenKey,
    // Adds a seat; returns its id (null when the device is full).
    add() {
      const s = seats();
      if (s.length >= MAX_SEATS) return null;
      const id = newId();
      s.push(id);
      write(SEATS_KEY, s);
      return id;
    },
    remove(id) {
      const s = seats().filter((x) => x !== id);
      if (!s.length) s.push('1');
      write(SEATS_KEY, s);
      try { localStorage.removeItem(tokenKey(id)); } catch {}
      const r = read(ROT_KEY, {});
      delete r[id];
      write(ROT_KEY, r);
      collapseIfSingle();
    },
    // Every seat starts upright; a player sitting opposite turns their own panel with ⟲.
    rotated: (id) => !!read(ROT_KEY, {})[id],
    flip(id) {
      const r = read(ROT_KEY, {});
      r[id] = !r[id];
      write(ROT_KEY, r);
      return r[id];
    },
  };
})();
