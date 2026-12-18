// Dashboard effects: blood splatter when a player loses life, green sparks when they gain it.
// Drawn in a fixed layer (#fx) above the board, so re-rendering the tiles doesn't cut them off.
// Limits keep the dashboard smooth when life changes come in quickly.
(() => {
  // Lighter effects in the Android TV app (weak GPUs), which adds VibeLifeTV/<version> to its user agent.
  const TV_APP = /\bVibeLifeTV\//.test(navigator.userAgent);
  const $ = (id) => document.getElementById(id);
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

  // Shows the effect for a life change of player id (tile = their tile on the board).
  function lifeChanged(tile, id, change) {
    if (!fxAllowed(id, change < 0 ? 'splat' : 'heal')) return;
    if (change < 0) splatter(tile, id, -change);
    else heal(tile, id, change);
  }

  window.VLFx = { lifeChanged };
})();
