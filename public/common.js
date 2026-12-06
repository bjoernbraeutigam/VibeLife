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
};
