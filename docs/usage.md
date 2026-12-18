# Usage

## Game master console (`/admin`)

Log in with the admin PIN. The login lasts until the tab is closed or **Log out**.

At the top: dashboard address and connection status, the player QR code with the address to type
in (`http://vibelife.local:3000/play` as a second one, see [setup.md](setup.md#local-name-vibelifelocal)),
the game status and **Phones can't connect?** (network help). Below, from top to bottom:

**Game**

| Lobby | Running game |
|-------|--------------|
| **Start game**: draws the starting player at random (if turned on) | **New game (same players)**, **Draw starting player again**, **Back to lobby** (points reset, players stay) |

During a game, **Roll** with **D6**, **D20** and **Coin** below the game actions rolls a die or flips the coin
for the game master; the dashboard shows the result.

**Table & turn order**: click a player, then a seat (occupied seats are swapped); drag seats to
match the real table; shapes square (default), rectangle, round. Play goes clockwise.

With the turn timer:

1. After the start each phone confirms the seating in turn (starting player first). "Not correct"
   shows a notice in the console; fix the table and click **Fix order**. **Skip confirmation** skips it.
2. The active player ends their turn on the phone. The console has **◀ Back**, **End turn ▶**,
   **Restart timer** and **Confirm order again**. An expired timer blinks; the turn does not end by itself.
3. With a time limit, the active player taps **⚔ Combat phase** to pause the timer (⏸ on all screens)
   and **▶ End combat** to let it run on. The console has the same button. A new turn starts unpaused.

**Game settings**

- **Format**: the game modes from `gamemodes/` (Commander, Brawl, Two-Headed Giant, 20-life
  formats …, see [setup.md](setup.md#game-modes)). Typing another **starting life** switches to a
  custom format.
- **Turn timer**: off, turns without limit, or 1–15 min per turn.
- **Draw the starting player automatically** (default on). Turned off, a game starts without a
  starting player. Press **Draw starting player** when you want one. Turn tracking begins after that.
- **Commander damage also reduces life** (default on).
- **Two-Headed Giant: team mates share one life total**: set by the Two-Headed Giant formats, or by
  hand (a preset then becomes custom). Every life change of a player, including commander damage,
  applies to the whole team. Assign teams under **Players**; the console names players without a team
  (they keep their own life).

**Players**: per player name, colour, avatar, team (1–4), life (±5/±1 or typed), commander damage
per opponent, the two-commander switch, poison, commander tax and own counters (**Commander & counters ▼**), **New phone**, **✕** remove. A red ring
around the avatar means the player is not connected.

**Monarch and Initiative**: per player, **👑** and **🏰** give the marker to that player or take it
back (it moves from whoever holds it).
Markers are cleared by a new game, **Back to lobby**, or when the holder leaves.

**New phone**: **New phone** shows a QR code; scanning it moves the player with all
points to the new device and logs out the old one. The code works once, for 10 minutes.

**Reset everything** removes all players; settings and PIN are kept.

**System settings**

- **Language**: English or German, for all devices at once.
- **Network name**: the server is also reachable as `http://<name>.local:3000` (default `vibelife`,
  empty = off); see [setup.md](setup.md#local-name-vibelifelocal).
- **Animations** on the dashboard (default on).
- **Change PIN**: current PIN, new PIN twice; other logged-in consoles are logged out (not with
  `ADMIN_PIN`, see [setup.md](setup.md#admin-pin)).

**View log** shows the end of the action log (see [setup.md](setup.md#action-log)).

At the very bottom: **Log out** and a link to **About**.

**Winning**: a player is out at 0 life or 21 damage from one commander (two commanders count
separately). The last player, or the last team with a member left, wins. In Two-Headed Giant a team
is out as soon as one of its players is out.

## Phones (`/play`)

1. Enter a name, or keep the suggested one (a random name such as "Umbrella Parrot"; tapping the
   field clears it, 🎲 next to it picks another). Every suggested name has its own avatar.
   Below are 16 avatars to pick from, the suggested one first. Without a name of your own, the name
   changes with the avatar. A free colour is preselected (another can be picked), **Join**. Before the start **Edit** and **Leave**
   are possible.
2. In the game: overview of all life totals, own life with −5/−1/+1/+5, commander damage received per
   opponent (the dashboard shows only opponents who dealt damage). **I play two commanders** gives opponents two counters for you.
   Below that, **Counters**: poison (10 is out, in Two-Headed Giant 15 for the team), commander tax in
   steps of 2 (one per commander) and up to 3 own counters such as energy. Name it, **+ Counter**; × removes
   it. A new game sets all of them to 0 and keeps your own counters.
   **👑 Monarch** and **🏰 Initiative** are chips below the life buttons: tap to take the marker
   (from whoever has it), tap again to give it back. Shared phones have them in each seat's sheet too.
   After your own change **↶ Undo** appears for 8 s and reverts your last change (only your own).
   **🎲** next to your name opens **D6**, **D20** and **Coin**; **Cancel** closes the sheet. The result
   shows under the button for 5 s. One roll per player every 2 s. Shared phones roll from the seat's sheet.
3. With the turn timer: confirm the seating, **End turn** when it is your turn; **⚔ Combat phase**
   pauses a time limit until **▶ End combat**.

The login is stored on the device and survives reloads and lost connections. New players can only
join in the lobby. **Keep screen on** prevents the screen from dimming (on iPhone via a silent video,
which can pause music).

**Sharing a phone**: a phone starts with one player. **+ Add another player on this device**
(before joining or in the lobby) adds more, up to 4. Each new player joins on their own page in full size; afterwards `/play` shows the
**table**: one panel per player (2 halves, 3–4 quarters), each with its own login, life buttons and
**⚔ Commander** (opens the commander damage inside the panel). All panels start upright; **⟲** turns
one for a player sitting opposite. **Leave** in a panel, or **Remove this seat from the device**,
removes it; with one player left the phone returns to the normal view. The bar in the middle (lobby
only) adds a player, installs the app and switches to full screen.

**Install as app**: works best for a shared phone, since the app runs in full screen.
- iPhone/iPad (Safari): Share → **Add to Home Screen**, then open VibeLife from the home screen.
- Android (Chrome): **📲 Install as app**, or browser menu ⋮ → **Install app**. Over a plain http
  address Chrome only adds a shortcut that opens in the browser; a full-screen app would need https,
  which VibeLife does not have in the local network. **⛶ Full screen** helps instead.

## Dashboard (`/dash`)

For the TV. Shows the QR code and the joined players in the lobby, then one tile per player in table
order: avatar with connection ring, name, life, commander damage per opponent (red from 21, `3·5` for
two commanders). Teams share a frame. The title bar shows the format and, with the turn timer, the
round, active player and time left.

Monarch 👑 and Initiative 🏰 show as a badge on the holder's tile. The latest change of a player
shows as a small badge for 4 s: "−5", "+3 ⚔ Ben" (commander damage), "+1 ☠", "+2 Tax" or the name of a
counter, with "· GM" when the game master console made it. Quick taps within 3 s show as one change.
A roll animates, then shows the result and who rolled, for 3 s (no animation when animations are off).

Animations: starting-player draw, victory display, blood on damage, sparks on healing, dice. All of them
are limited so the display stays smooth. **⛶ Fullscreen** hides the button and pointer after 3 s. `/` is the same view
with a **⚙ Game master** button.

## About (`/about`)

Version, license (GPL-3.0) and source code link, and all used software and fonts with their licenses
(full texts at `/licenses.txt`). Linked as **About** at the bottom of the console and at the bottom of the phones'
join and waiting screens, next to **Console** (opens the game master console in a new tab).
