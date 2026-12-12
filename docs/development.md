# Development

## Overview

VibeLife is a single Node.js server (Express 5 + Socket.io 4) with no database and no frontend
framework. The pages are static HTML with vanilla JavaScript. The server keeps the whole game state in
memory, sends it to all clients on every change and saves it as JSON.

```
server.js            Server: HTTP routes, socket events, game logic, save/load
public/
  index.html         Dashboard (/dash), console (/admin) and both together (/)
  display.js         Logic for dashboard and console (mode from the path)
  play.html, play.js Phone page (/play)
  shared.js          Several players on one phone: splits /play into frames /play?seat=<n>
  i18n.js            Translations (English, German) and helpers, also used by the server
  common.js          Shared helpers (colours, winner, teams, table layout, timer), also used by the server
  avatars.js         16 avatars as SVG, also used by the server (valid IDs)
  dialog.js          Confirmation dialog vlConfirm() instead of window.confirm()
  keepawake.js       Keep the screen on: Wake Lock, over http a silent video (keep-awake.mp4)
  css/               built CSS (from styles/, do not edit by hand)
  img/               ornamental frame and background grain (SVG)
styles/              Tailwind sources (design system and views)
data/                game state and admin PIN (not in the repository)
```

`i18n.js`, `common.js` and `avatars.js` are written to work in the browser (`window.I18N`,
`window.VL`, `window.VLAvatars`) and in Node (`require`).

## Routes

| Route | Contents |
|-------|----------|
| `/`, `/dash`, `/admin` | `index.html`, the mode comes from the path |
| `/play` | `play.html` |
| `/tv` | redirect to `/dash` |
| `/api/join-info` | join URL, QR code as SVG and dashboard URL |
| `/fonts/…` | fonts from `node_modules/@fontsource` |
| everything else | static files from `public/` |

## Game state

- After every change the server sends `state` to all clients (`publicState()`). It contains the
  players (without tokens), settings, table, turn, formats, palette, avatars, the server time (for the
  timer), a pending restore dialog and `pinSetup`.
- Saving to `STATE_FILE` is debounced, and paused while the "restore or new" decision after a restart
  is pending.
- Every player has a secret `token` that their phone stores in `localStorage`. With it the phone logs
  in again after a reload or lost connection (`player:hello`).

## Socket events

Every event from a client answers via callback with `{ ok: true, … }` or `{ error: 'err.code', params }`
(see [Translations](#translations)).

**Player (phone)**

| Event | Purpose |
|-------|---------|
| `player:hello` | Log in again with the stored token |
| `player:join` | Join (name, colour, avatar) |
| `player:update` | Change name, colour or avatar in the lobby |
| `player:leave` | Leave the lobby |
| `player:life` | Change life |
| `player:cmd` | Change commander damage (`slot` 2 = the opponent's second commander) |
| `player:partner` | Switch between one and two commanders (partner) |
| `player:confirmOrder` | Confirm or reject the seating order |
| `player:endTurn` | End the turn |
| `player:claim` | Take over a seat with a reconnect code |

**Dashboard:** `display:hello` registers a dashboard so the console can show "Dashboard connected".

**Game master:** `admin:auth` logs in with the PIN, `admin:setupPin` sets the PIN on first start
(only from localhost). All other `admin:*` events require a login:

| Event | Purpose |
|-------|---------|
| `admin:start`, `admin:restart`, `admin:rerollStart`, `admin:toLobby`, `admin:resetAll` | Run the game |
| `admin:restore` | After a restart: restore the session or start a new one |
| `admin:settings` | Format, starting life, commander damage, animations, turn timer, language |
| `admin:edit`, `admin:team`, `admin:kick` | Edit a player, assign a team, remove |
| `admin:life`, `admin:cmd` | Correct life and commander damage |
| `admin:partner` | Set whether a player plays two commanders |
| `admin:seat`, `admin:seatPos`, `admin:table` | Assign and move seats, table shape and table actions |
| `admin:turn` | Fix the order, skip confirmation, move turns, restart the timer |
| `admin:claimCode` | Create a QR code for reconnecting |

**From the server:** `state` (game state), `claimed` (seat was taken over), `replaced` (this device was
replaced), `kicked` (logged out), `resession` (join again after a restore).

## Translations

All texts live in `public/i18n.js`: one dictionary per language (`en`, `de`) with flat keys such as
`set.language` or `err.maxPlayers`. Placeholders are written as `{name}`.

- **Language:** `state.settings.language` (`'en'` or `'de'`, default `'en'`). The game master changes
  it with `admin:settings { language }`. Every client calls `I18N.setLang()` when `state` arrives and
  re-renders. Before the first `state`, the language comes from `localStorage` (`vl-lang`) or the
  browser language. Saves from versions without this setting are loaded as German.
- **Static markup** is translated by `I18N.apply()` via attributes: `data-i18n` (text),
  `data-i18n-html`, `data-i18n-placeholder`, `data-i18n-title`, `data-i18n-aria`, with parameters
  in `data-i18n-params` as JSON.
- **Dynamic texts** use `I18N.t(key, params)`.
- **Server errors** are codes, not texts: `{ error: 'err.pinShort', params: { n: 4 } }`. Clients show
  them with `I18N.err(response)`.
- **Names** of colours, avatars and the custom format are translated by ID (`VL.colorName`,
  `VL.avatarName`, `VL.formatName`). The server's own names are English.
- **Desktop app:** `desktop/src/bun/index.ts` has its own small `TEXT` table for the window title and
  menus and reads the language from `state.json` on start.

To add a language, add an entry to `LANGS` and a full dictionary in `i18n.js`, and a `TEXT` entry in
the desktop app. Missing keys fall back to English.

## Admin PIN

The PIN is stored as an scrypt hash with salt in `PIN_FILE`. The comparison runs in constant time.
`admin:setupPin` is only accepted while no PIN exists, no `ADMIN_PIN` is set and the connection comes
from localhost.

## Design system and CSS

The design is built with [Tailwind CSS](https://tailwindcss.com) v4:

| File | Contents |
|------|----------|
| `styles/theme.css` | Tokens in `@theme`: colours `abyss` (background), `mist` (text), `gold` (accents), `blood` (damage), `verdant` (healing), `arcane`, plus fonts `display`/`heading`/`sans`, shadows and animations. Also the utilities `frame` (gold ornamental frame), `plate` (stone plate), `gilded` (gold lettering), `rune-heading` as well as buttons (`btn`, `primary`, `danger`, `ghost`) and form fields |
| `styles/display.css` | Components for dashboard and console |
| `styles/play.css` | Components for the phones |

The tokens are available as utilities (`bg-abyss-900`, `text-gold-300`, `font-heading`) and as CSS
variables (`var(--color-gold-300)`). Classes generated by JavaScript are defined as components with
`@apply`. The player colour reaches the markup as the CSS variable `--c`.

```bash
npm run build:css   # builds public/css/display.css and public/css/play.css (minified)
npm run watch:css   # rebuilds display.css on every change
```

The build needs Node.js 20 or newer. The built CSS is committed so that `npm start` works without a
build. After changing `styles/` or classes in HTML/JS, rebuild and commit it too.

The fonts (Cinzel, Cinzel Decorative, Alegreya Sans) come from the `@fontsource` packages and are
served locally. The ornamental frame `public/img/frame.svg` is used via `border-image` (slice 24) and
needs a fixed `width`/`height`, otherwise the corners scale wrongly.

## Testing locally

```bash
PORT=3917 STATE_FILE=/tmp/vibelife-test/state.json OPEN_BROWSER=0 npm start
```

A separate `STATE_FILE` keeps test data away from the real game state. The PIN file ends up next to it.
Several players can be simulated with several browser tabs or private windows.
