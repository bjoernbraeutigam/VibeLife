// 16 cartoon fantasy faces, each loosely inspired by a well-known Magic commander.
// Original drawings in code (no card art); shared by the server (ids) and all pages (SVG).
(() => {
  const OL = 'rgba(20,10,10,.55)'; // outline
  const st = `stroke="${OL}" stroke-width="1.6"`;

  // ---------- building blocks (viewBox 0 0 100 100, face centred at 50/56)
  const head = (skin, rx = 23, ry = 27, cy = 57) => `<ellipse cx="50" cy="${cy}" rx="${rx}" ry="${ry}" fill="${skin}" ${st}/>`;
  const eye = (x, y, iris, r = 5) =>
    `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r * 1.15}" fill="#fff" ${st}/>` +
    `<circle cx="${x + 0.5}" cy="${y + 0.9}" r="${r * 0.58}" fill="${iris}"/>` +
    `<circle cx="${x + 0.5}" cy="${y + 0.9}" r="${r * 0.28}" fill="#111"/>` +
    `<circle cx="${x + 1.9}" cy="${y - 0.9}" r="${r * 0.22}" fill="#fff"/>`;
  const eyes = (iris, y = 54, dx = 9.5, r = 5) => eye(50 - dx, y, iris, r) + eye(50 + dx, y, iris, r);
  const glowEyes = (c, y = 54, dx = 9.5) =>
    [50 - dx, 50 + dx].map((x) => `<ellipse cx="${x}" cy="${y}" rx="6.5" ry="4.5" fill="${c}" opacity=".35"/><ellipse cx="${x}" cy="${y}" rx="4.2" ry="2.8" fill="${c}"/><ellipse cx="${x}" cy="${y}" rx="1.8" ry="1.2" fill="#fff"/>`).join('');
  const slitEyes = (c, y = 50, dx = 11) =>
    [50 - dx, 50 + dx].map((x) => `<ellipse cx="${x}" cy="${y}" rx="5" ry="4" fill="${c}" ${st}/><ellipse cx="${x}" cy="${y}" rx="1.1" ry="3.4" fill="#111"/>`).join('');
  const brows = (c, angry = false, y = 46, dx = 9.5) => angry
    ? `<path d="M${50 - dx - 6} ${y - 2} L${50 - dx + 5} ${y + 2}" stroke="${c}" stroke-width="3" stroke-linecap="round"/><path d="M${50 + dx + 6} ${y - 2} L${50 + dx - 5} ${y + 2}" stroke="${c}" stroke-width="3" stroke-linecap="round"/>`
    : `<path d="M${50 - dx - 5} ${y} Q${50 - dx} ${y - 3.5} ${50 - dx + 5} ${y}" stroke="${c}" stroke-width="2.6" fill="none" stroke-linecap="round"/><path d="M${50 + dx - 5} ${y} Q${50 + dx} ${y - 3.5} ${50 + dx + 5} ${y}" stroke="${c}" stroke-width="2.6" fill="none" stroke-linecap="round"/>`;
  const blush = (y = 63) => `<ellipse cx="36" cy="${y}" rx="4" ry="2.4" fill="#ff6b81" opacity=".35"/><ellipse cx="64" cy="${y}" rx="4" ry="2.4" fill="#ff6b81" opacity=".35"/>`;
  const smile = (y = 68, w = 7, c = '#5a2418') => `<path d="M${50 - w} ${y} Q50 ${y + 6} ${50 + w} ${y}" stroke="${c}" stroke-width="2.4" fill="none" stroke-linecap="round"/>`;
  const nose = (y = 61, c = 'rgba(0,0,0,.25)') => `<path d="M49 ${y - 4} Q47 ${y} 50 ${y + 1} Q52 ${y + 1} 52 ${y}" stroke="${c}" stroke-width="1.6" fill="none" stroke-linecap="round"/>`;
  const pointEars = (skin, len = 14, y = 54) =>
    `<path d="M28 ${y - 4} L${28 - len} ${y - 12} L30 ${y + 6} Z" fill="${skin}" ${st}/><path d="M72 ${y - 4} L${72 + len} ${y - 12} L70 ${y + 6} Z" fill="${skin}" ${st}/>`;

  const AVATARS = [
    {
      id: 'vampire', name: 'Vampirfürst', hint: 'Edgar Markov', bg: '#3b0d16',
      svg: () =>
        `<path d="M14 100 L22 66 L50 82 L78 66 L86 100 Z" fill="#7a0f1d" ${st}/>` +
        `<path d="M22 66 L30 92 L50 82 Z M78 66 L70 92 L50 82 Z" fill="#b71c2c" ${st}/>` +
        head('#ece4ea', 21, 26, 55) +
        `<path d="M28 50 Q27 26 50 24 Q73 26 72 50 Q66 38 58 36 L50 46 L42 36 Q34 38 28 50 Z" fill="#141018" ${st}/>` +
        glowEyes('#ff1f3d', 54) + brows('#141018', true, 47) + nose(62) +
        `<path d="M42 68 Q50 72 58 67" stroke="#5a1020" stroke-width="2.2" fill="none" stroke-linecap="round"/>` +
        `<path d="M45 69 L46.5 74 L48 69.5 Z M53 69.3 L54.5 74 L56 69 Z" fill="#fff" ${st}/>`,
    },
    {
      id: 'angel', name: 'Engel', hint: 'Giada, Font of Hope', bg: '#87b7e8',
      svg: () =>
        `<path d="M30 60 Q2 50 6 22 Q20 36 26 30 Q20 46 34 50 Z" fill="#fff" ${st}/><path d="M70 60 Q98 50 94 22 Q80 36 74 30 Q80 46 66 50 Z" fill="#fff" ${st}/>` +
        `<ellipse cx="50" cy="56" rx="29" ry="33" fill="#f6c94c" ${st}/>` +
        head('#f8d9c2', 21, 25, 58) +
        `<path d="M29 52 Q30 32 50 31 Q70 32 71 52 Q62 40 50 41 Q38 40 29 52 Z" fill="#f6c94c" ${st}/>` +
        `<ellipse cx="50" cy="20" rx="17" ry="5" fill="none" stroke="#ffe066" stroke-width="3.5"/>` +
        eyes('#2f7de1', 57) + brows('#c99a2e', false, 49) + blush(66) + smile(70, 6),
    },
    {
      id: 'dragon', name: 'Urdrache', hint: 'The Ur-Dragon', bg: '#1d3a2a',
      svg: () =>
        `<path d="M30 36 Q18 18 6 14 Q20 26 22 44 Z" fill="#f3e3b0" ${st}/><path d="M70 36 Q82 18 94 14 Q80 26 78 44 Z" fill="#f3e3b0" ${st}/>` +
        `<path d="M40 22 L44 10 L48 22 Z M52 22 L56 10 L60 22 Z" fill="#2e7d32" ${st}/>` +
        `<ellipse cx="50" cy="48" rx="26" ry="24" fill="#43a047" ${st}/>` +
        `<ellipse cx="50" cy="72" rx="20" ry="16" fill="#81c784" ${st}/>` +
        `<path d="M34 40 Q38 36 42 40 M58 40 Q62 36 66 40 M44 30 Q50 27 56 30" stroke="#2e7d32" stroke-width="2" fill="none"/>` +
        slitEyes('#ffd600', 50) + brows('#1b5e20', true, 43, 11) +
        `<ellipse cx="43" cy="68" rx="2.2" ry="1.4" fill="#1b5e20"/><ellipse cx="57" cy="68" rx="2.2" ry="1.4" fill="#1b5e20"/>` +
        `<path d="M36 78 Q50 86 64 78" stroke="#1b5e20" stroke-width="2.2" fill="none"/>` +
        `<path d="M40 79.5 L42 84 L44 81 Z M56 81 L58 84 L60 79.5 Z" fill="#fff"/>`,
    },
    {
      id: 'elf', name: 'Elfendruide', hint: 'Ezuri, Renegade Leader', bg: '#23472a',
      svg: () =>
        `<ellipse cx="50" cy="60" rx="28" ry="34" fill="#5d3a1e" ${st}/>` +
        pointEars('#e8c29a', 16, 55) + head('#e8c29a', 21, 26, 57) +
        `<path d="M29 50 Q31 31 50 30 Q69 31 71 50 Q60 38 50 40 Q40 38 29 50 Z" fill="#5d3a1e" ${st}/>` +
        [30, 38, 46, 54, 62, 70].map((x, i) => `<ellipse cx="${x}" cy="${33 - (i % 2) * 3}" rx="5" ry="3" transform="rotate(${-30 + i * 12} ${x} ${33 - (i % 2) * 3})" fill="${i % 2 ? '#66bb6a' : '#43a047'}" ${st}/>`).join('') +
        eyes('#2e9d4f', 56) + brows('#5d3a1e', false, 48) + nose(63) + smile(70, 6),
    },
    {
      id: 'goblin', name: 'Goblin-Boss', hint: 'Krenko, Mob Boss', bg: '#6b3a1a',
      svg: () =>
        `<path d="M30 52 L2 36 L28 66 Z" fill="#8bc34a" ${st}/><path d="M70 52 L98 36 L72 66 Z" fill="#8bc34a" ${st}/>` +
        head('#8bc34a', 25, 26, 60) +
        `<path d="M25 46 Q28 24 50 24 Q72 24 75 46 Z" fill="#d32f2f" ${st}/><rect x="23" y="42" width="54" height="7" rx="3" fill="#b71c1c" ${st}/>` +
        `<circle cx="72" cy="40" r="4" fill="#d32f2f" ${st}/>` +
        eyes('#ffb300', 57, 10, 5.5) + brows('#33691e', true, 51) +
        `<ellipse cx="50" cy="64" rx="4.5" ry="3.2" fill="#689f38" ${st}/>` +
        `<path d="M33 70 Q50 86 67 70 Z" fill="#3e1a10" ${st}/>` +
        `<path d="M37 71 L40 76 L43 72 L46 77 L50 72.5 L54 77 L57 72 L60 76 L63 71 Z" fill="#fffde7"/>`,
    },
    {
      id: 'lich', name: 'Lichkönigin', hint: 'Varina, Lich Queen', bg: '#1c2433',
      svg: () =>
        `<path d="M30 30 L34 14 L40 24 L46 8 L50 22 L54 8 L60 24 L66 14 L70 30 Z" fill="#c9a227" ${st}/>` +
        `<circle cx="50" cy="16" r="2.5" fill="#26c6da"/>` +
        `<path d="M27 50 Q27 28 50 28 Q73 28 73 50 Q73 66 64 72 L64 84 L36 84 L36 72 Q27 66 27 50 Z" fill="#ddd6c4" ${st}/>` +
        `<ellipse cx="40" cy="53" rx="7.5" ry="8" fill="#1a1a24"/><ellipse cx="60" cy="53" rx="7.5" ry="8" fill="#1a1a24"/>` +
        glowEyes('#26c6da', 54, 10) +
        `<path d="M50 61 L46 69 L54 69 Z" fill="#1a1a24"/>` +
        `<rect x="38" y="74" width="24" height="9" rx="2" fill="#fff" ${st}/>` +
        [42, 46, 50, 54, 58].map((x) => `<line x1="${x}" y1="74" x2="${x}" y2="83" stroke="${OL}" stroke-width="1.2"/>`).join(''),
    },
    {
      id: 'merfolk', name: 'Meeresvolk', hint: 'Kumena, Tyrant of Orazca', bg: '#0b3d52',
      svg: () =>
        `<path d="M29 46 Q12 40 8 54 Q16 52 14 62 Q22 58 29 64 Z" fill="#80deea" ${st}/><path d="M71 46 Q88 40 92 54 Q84 52 86 62 Q78 58 71 64 Z" fill="#80deea" ${st}/>` +
        `<path d="M38 34 Q42 14 50 10 Q58 14 62 34 Z" fill="#80deea" ${st}/><path d="M50 12 L50 32 M44 18 L46 32 M56 18 L54 32" stroke="#26a69a" stroke-width="1.4"/>` +
        head('#4db6ac', 22, 27, 57) +
        `<path d="M34 64 Q36 66 34 68 M66 64 Q64 66 66 68" stroke="#00796b" stroke-width="1.6" fill="none"/>` +
        eyes('#0d47a1', 54, 9.5, 6) + brows('#00695c', false, 45) + smile(69, 6, '#004d40'),
    },
    {
      id: 'wizard', name: 'Erzmagier', hint: 'Urza, Lord High Artificer', bg: '#1a2858',
      svg: () =>
        `<path d="M22 40 L50 2 L78 40 Z" fill="#283593" ${st}/><ellipse cx="50" cy="40" rx="32" ry="6" fill="#1a237e" ${st}/>` +
        `<path d="M44 20 l1.5 3 3.3.4-2.4 2.3.6 3.3-3-1.6-3 1.6.6-3.3-2.4-2.3 3.3-.4z" fill="#ffd54f"/>` +
        `<circle cx="58" cy="30" r="1.6" fill="#ffd54f"/><circle cx="38" cy="33" r="1.2" fill="#ffd54f"/>` +
        head('#f1cfae', 20, 22, 56) +
        `<path d="M30 60 Q30 92 50 98 Q70 92 70 60 Q62 70 50 68 Q38 70 30 60 Z" fill="#eceff1" ${st}/>` +
        `<path d="M40 66 Q50 61 60 66 Q55 69 50 66 Q45 69 40 66 Z" fill="#eceff1" ${st}/>` +
        eyes('#1e88e5', 53, 8.5, 4.5) +
        `<path d="M33 47 Q40 42 46 47 M54 47 Q60 42 67 47" stroke="#eceff1" stroke-width="4" fill="none" stroke-linecap="round"/>` +
        `<ellipse cx="50" cy="61" rx="3.5" ry="3" fill="#e8a98a" ${st}/>`,
    },
    {
      id: 'knight', name: 'Ritterin', hint: 'Syr Gwyn, Hero of Ashvale', bg: '#5b1e1e',
      svg: () =>
        `<path d="M50 14 Q66 2 80 10 Q66 12 58 22 Z" fill="#e53935" ${st}/>` +
        `<path d="M26 54 Q26 18 50 18 Q74 18 74 54 L74 80 Q62 92 50 92 Q38 92 26 80 Z" fill="#b0bec5" ${st}/>` +
        `<path d="M50 18 L50 92" stroke="#90a4ae" stroke-width="2.5"/>` +
        `<rect x="31" y="47" width="38" height="9" rx="3" fill="#263238" ${st}/>` +
        glowEyes('#4fc3f7', 51.5, 9) +
        [62, 68, 74].map((y) => `<line x1="40" y1="${y}" x2="60" y2="${y}" stroke="#78909c" stroke-width="2.2" stroke-linecap="round"/>`).join('') +
        `<circle cx="32" cy="32" r="2" fill="#eceff1"/><circle cx="68" cy="32" r="2" fill="#eceff1"/>`,
    },
    {
      id: 'dwarf', name: 'Zwergenkrieger', hint: 'Bruenor Battlehammer', bg: '#5a3a1c',
      svg: () =>
        `<path d="M28 34 Q14 30 10 14 Q22 22 30 26 Z M72 34 Q86 30 90 14 Q78 22 70 26 Z" fill="#f5f0e1" ${st}/>` +
        `<path d="M26 40 Q26 18 50 18 Q74 18 74 40 Z" fill="#9e9e9e" ${st}/><rect x="24" y="36" width="52" height="7" rx="3" fill="#757575" ${st}/>` +
        `<line x1="50" y1="18" x2="50" y2="36" stroke="#616161" stroke-width="2.5"/>` +
        head('#eab58f', 21, 22, 56) +
        `<path d="M27 56 Q26 92 50 98 Q74 92 73 56 Q66 66 50 66 Q34 66 27 56 Z" fill="#d84315" ${st}/>` +
        `<path d="M44 86 L44 96 M56 86 L56 96" stroke="#ffca28" stroke-width="3" stroke-linecap="round"/>` +
        eyes('#4e342e', 51, 8.5, 4.2) + brows('#bf360c', true, 45, 9) +
        `<ellipse cx="50" cy="60" rx="6" ry="5" fill="#e0927a" ${st}/>` +
        `<path d="M38 66 Q44 62 50 66 Q56 62 62 66" stroke="#bf360c" stroke-width="4" fill="none" stroke-linecap="round"/>`,
    },
    {
      id: 'leonin', name: 'Löwenkrieger', hint: 'Arahbo, Roar of the World', bg: '#b9621a',
      svg: () =>
        Array.from({ length: 14 }, (_, i) => {
          const a = (i / 14) * Math.PI * 2, x = 50 + Math.cos(a) * 30, y = 55 + Math.sin(a) * 32;
          return `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="11" fill="${i % 2 ? '#8d4a12' : '#a65d1b'}" ${st}/>`;
        }).join('') +
        `<circle cx="32" cy="32" r="7" fill="#f0c27b" ${st}/><circle cx="68" cy="32" r="7" fill="#f0c27b" ${st}/>` +
        `<circle cx="32" cy="32" r="3.5" fill="#d9a05b"/><circle cx="68" cy="32" r="3.5" fill="#d9a05b"/>` +
        head('#f0c27b', 22, 25, 56) +
        `<ellipse cx="50" cy="69" rx="12" ry="9" fill="#fbe3bd" ${st}/>` +
        eyes('#f9a825', 52, 9.5, 5) + brows('#8d4a12', true, 45) +
        `<path d="M45 62 L55 62 L50 67 Z" fill="#4e2a0f" ${st}/>` +
        `<path d="M50 67 L50 71 M50 71 Q46 75 42 72 M50 71 Q54 75 58 72" stroke="#4e2a0f" stroke-width="1.8" fill="none" stroke-linecap="round"/>`,
    },
    {
      id: 'dino', name: 'Dinosaurier', hint: 'Gishath, Sun’s Avatar', bg: '#2f4f1a',
      svg: () =>
        [26, 36, 46, 56, 66].map((x, i) => `<path d="M${x} 34 L${x + 5} ${14 - (i === 2 ? 6 : i % 2 ? 0 : 3)} L${x + 10} 34 Z" fill="${i % 2 ? '#fdd835' : '#ffb300'}" ${st}/>`).join('') +
        `<ellipse cx="50" cy="50" rx="27" ry="21" fill="#ef6c00" ${st}/>` +
        `<path d="M24 56 Q24 88 50 90 Q76 88 76 56 Z" fill="#f57c00" ${st}/>` +
        `<path d="M30 70 Q50 78 70 70" stroke="#4e1f00" stroke-width="2.2" fill="none"/>` +
        [34, 41, 48, 55, 62].map((x) => `<path d="M${x} 71 L${x + 3} 77 L${x + 6} 72 Z" fill="#fffde7"/>`).join('') +
        `<path d="M32 46 Q38 40 44 46 M56 46 Q62 40 68 46" stroke="#bf360c" stroke-width="2" fill="none"/>` +
        slitEyes('#ffee58', 52, 12) +
        `<ellipse cx="44" cy="62" rx="1.8" ry="1.2" fill="#4e1f00"/><ellipse cx="56" cy="62" rx="1.8" ry="1.2" fill="#4e1f00"/>`,
    },
    {
      id: 'demon', name: 'Dämonenfürst', hint: 'Rakdos, Lord of Riots', bg: '#2b0606',
      svg: () =>
        `<path d="M32 38 Q14 30 14 6 Q22 22 38 28 Z" fill="#3e2723" ${st}/><path d="M68 38 Q86 30 86 6 Q78 22 62 28 Z" fill="#3e2723" ${st}/>` +
        pointEars('#c62828', 12, 56) + head('#c62828', 23, 27, 57) +
        `<path d="M40 30 Q50 26 60 30" stroke="#8e0000" stroke-width="2" fill="none"/>` +
        glowEyes('#ffea00', 53, 10) + brows('#4a0000', true, 46, 10) +
        `<path d="M47 60 L50 64 L53 60" stroke="#8e0000" stroke-width="1.8" fill="none"/>` +
        `<path d="M34 69 Q50 84 66 69 Q50 76 34 69 Z" fill="#2b0606" ${st}/>` +
        `<path d="M38 70.5 L40 75 L42 72 Z M58 72 L60 75 L62 70.5 Z" fill="#fff"/>`,
    },
    {
      id: 'pyro', name: 'Pyromantin', hint: 'Chandra, Torch of Defiance', bg: '#3d1206',
      svg: () =>
        `<path d="M22 58 Q14 34 28 20 Q28 34 36 34 Q32 16 46 6 Q46 22 54 24 Q54 10 66 8 Q62 24 70 28 Q78 20 80 30 Q90 44 78 58 Z" fill="#ff7043" ${st}/>` +
        `<path d="M30 52 Q26 38 36 30 Q38 40 44 40 Q42 26 52 20 Q54 32 60 34 Q64 26 70 30 Q76 42 70 52 Z" fill="#ffca28"/>` +
        head('#f3c09a', 21, 25, 58) +
        `<path d="M29 52 Q32 36 50 36 Q68 36 71 52 Q62 44 50 46 Q38 44 29 52 Z" fill="#e64a19" ${st}/>` +
        `<rect x="31" y="41" width="38" height="8" rx="4" fill="#5d4037" ${st}/><circle cx="41" cy="45" r="5" fill="#ffab40" ${st}/><circle cx="59" cy="45" r="5" fill="#ffab40" ${st}/>` +
        eyes('#ff6f00', 58, 9.5, 4.6) + blush(66) + nose(64) + smile(71, 6),
    },
    {
      id: 'necro', name: 'Nekromantin', hint: 'Meren of Clan Nel Toth', bg: '#24163a',
      svg: () =>
        `<path d="M14 100 Q14 40 50 18 Q86 40 86 100 Z" fill="#4a2c6e" ${st}/>` +
        `<path d="M26 100 Q24 52 50 34 Q76 52 74 100 Z" fill="#1d1030"/>` +
        head('#b5d6a7', 19, 24, 60) +
        `<path d="M50 40 L50 48 M44 42 L47 48 M56 42 L53 48" stroke="#2e7d32" stroke-width="1.6" stroke-linecap="round"/>` +
        glowEyes('#69f0ae', 58, 8.5) + brows('#2b1b3d', true, 52, 8.5) +
        `<path d="M44 72 Q50 75 56 72" stroke="#4a148c" stroke-width="2.6" fill="none" stroke-linecap="round"/>` +
        `<circle cx="32" cy="84" r="2.5" fill="#69f0ae" opacity=".8"/><circle cx="70" cy="80" r="1.8" fill="#69f0ae" opacity=".8"/>`,
    },
    {
      id: 'faerie', name: 'Fee', hint: 'Alela, Artful Provocateur', bg: '#3a1d5c',
      svg: () =>
        `<ellipse cx="22" cy="40" rx="16" ry="22" transform="rotate(-25 22 40)" fill="#80d8ff" opacity=".75" ${st}/>` +
        `<ellipse cx="78" cy="40" rx="16" ry="22" transform="rotate(25 78 40)" fill="#80d8ff" opacity=".75" ${st}/>` +
        `<ellipse cx="24" cy="70" rx="10" ry="14" transform="rotate(30 24 70)" fill="#ea80fc" opacity=".75" ${st}/>` +
        `<ellipse cx="76" cy="70" rx="10" ry="14" transform="rotate(-30 76 70)" fill="#ea80fc" opacity=".75" ${st}/>` +
        `<circle cx="50" cy="26" r="10" fill="#7b1fa2" ${st}/>` +
        pointEars('#d7bcff', 12, 58) + head('#d7bcff', 20, 24, 60) +
        `<path d="M30 54 Q32 36 50 36 Q68 36 70 54 Q60 44 50 45 Q40 44 30 54 Z" fill="#8e24aa" ${st}/>` +
        eyes('#7c4dff', 60, 8.5, 5.4) + blush(68) + smile(73, 5, '#6a1b9a') +
        `<circle cx="80" cy="18" r="1.6" fill="#fff"/><circle cx="16" cy="88" r="1.3" fill="#fff"/><circle cx="86" cy="86" r="1.1" fill="#fff"/>`,
    },
  ];

  const cache = {};
  const AV = {
    list: AVATARS.map(({ id, name, hint }) => ({ id, name, hint })),
    ids: AVATARS.map((a) => a.id),
    // Complete SVG for an avatar id; unknown ids get a neutral placeholder.
    svg(id) {
      if (cache[id]) return cache[id];
      const a = AVATARS.find((x) => x.id === id);
      const body = a
        ? `<rect width="100" height="100" fill="${a.bg}"/>${a.svg()}`
        : '<rect width="100" height="100" fill="#3a4152"/><circle cx="50" cy="40" r="16" fill="#8a93a6"/><ellipse cx="50" cy="90" rx="30" ry="22" fill="#8a93a6"/>';
      cache[id] = `<svg viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">${body}</svg>`;
      return cache[id];
    },
  };
  if (typeof window !== 'undefined') window.VLAvatars = AV;
  if (typeof module !== 'undefined') module.exports = AV;
})();
