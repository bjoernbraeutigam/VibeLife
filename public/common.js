// Shared helpers for display and player pages.
window.VL = {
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
    return p.life <= 0 || Object.values(p.cmd).some((v) => v >= 21);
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
    return side.team ? `Team ${side.team}` : side.players[0].name;
  },
};
