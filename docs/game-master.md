# Game master console

The console runs at `http://localhost:3000/admin` on the server computer. Other devices reach it at
`http://<IP>:3000/admin`, or on the dashboard at `/` via **⚙ Game master**.
You log in with the admin PIN (see [Installation](installation.md#first-start-set-the-admin-pin)).
The login lasts until the browser tab is closed or you click **Log out**.

## Layout

Only at `/admin` there is an overview at the top: dashboard address with connection status, the
player QR code and the current game status. **Phones can't connect?** opens help on Wi-Fi and the
firewall, with the commands to allow the port (see [desktop app](desktop.md#phones-cannot-connect)).
Below it is the console itself:

1. **Game:** start and run the game
2. **Settings:** format, starting life, turn timer, commander damage, animations, language
3. **Table & turn order:** seats and turns
4. **Players:** edit individual players
5. **Reset everything:** set apart at the very bottom

## Game

| In the lobby | During the game |
|--------------|-----------------|
| **Start game** (from one player) | **New game (same players):** life reset, new starting player |
| | **Draw starting player again** |
| | **Back to lobby:** reset points, players stay, new ones can join |

On start the starting player is drawn at random and shown with an animation on the dashboard.

**Reset everything** ends the game and logs out all players. Settings and the admin PIN are kept.

## Settings

- **Format:** sets the starting life and is shown in the title bar.

  | Format | Life |
  |--------|------|
  | Commander (EDH) | 40 |
  | Pauper Commander (PDH) | 30 |
  | Brawl | 25 |
  | Duel Commander · Oathbreaker · Constructed · Limited (one entry for Standard, Pioneer, Modern, Legacy, Vintage, Pauper, Draft and Sealed too) | 20 |

- **Starting life:** enter your own number, the format then switches to "Custom life total".
  Applies from the next game.
- **Turn timer:** off, track turns without a time limit, or 1–15 minutes per turn (see below).
- **Commander damage also reduces life** (default: on).
- **Animations enabled** (default: on): blood splatter on damage and green sparks on life gain on
  the dashboard.
- **Language:** English or German for the console, dashboard and all phones. The change takes effect
  immediately everywhere and is saved.

## Teams

In the player list each player can be assigned a team (1–4). Team members share one frame on the
dashboard. Players without a team play on their own.

**Winning:** a team wins as soon as at least one member is still in the game and all opposing teams
and solo players are eliminated. Without teams the last player with life left wins.
A player is eliminated at 0 life or less, or with 21 commander damage from one opponent's commander
(with two commanders each counts on its own).

## Table & turn order

The table shows as many seats as players have joined.

- **Assign a seat:** click a player, then a seat. An occupied seat is swapped.
- **Table shape:** round, rectangular (long sides) or square.
- **Move seats:** drag seats with the mouse to where people really sit at the table.
- **Buttons:** Fill empty seats automatically, Clear all seats, Spread seats evenly.

Play goes clockwise, the numbers on the seats show the order. The dashboard arranges the players the
way they sit at the table.

## Turn timer and turns

With the turn timer on, a game goes like this:

1. **Set the seats:** ideally before the start.
2. **Fix the order:** after the draw, starting with the starting player, each player confirms the
   seating on their phone in turn. If someone reports "Not correct", the console shows a notice: fix
   the table and click **Fix order** again. **Skip confirmation** continues without confirming.
3. **Play:** the active player ends their turn on the phone. Then it is the next living player's turn.
   The dashboard and phones show whose turn it is and the time left.

When the time runs out, the timer keeps counting and blinks red; the turn does not end automatically.
The console offers:
- **◀ Back** and **End turn ▶:** move turns back and forward
- **Restart timer**
- **Confirm order again:** in the middle of the game; afterwards play continues with the current player

## Managing players

Each player card shows the avatar with a connection ring (green: connected, red: disconnected) and:

- Change name, colour, avatar and team
- Life with −5/−1/+1/+5 or typed in directly
- **Commander ▼:** correct commander damage per opponent, and set whether the player plays two
  commanders (partner)
- **Reconnect:** see below
- **✕:** remove the player

## Reconnect (switching devices)

If the connection drops, the player stays in the game with all points, and their phone reconnects by
itself. If they come back with a **new device**, or cleared their browser data:

1. Click **Reconnect** on the player. For disconnected players the button is highlighted in gold.
2. The player scans the QR code shown and takes over their seat with all points.

The previous device is logged out. The code works once and for 10 minutes; a new code invalidates the
old one. A server restart invalidates open codes as well.
