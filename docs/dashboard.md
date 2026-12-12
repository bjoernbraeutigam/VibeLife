# Dashboard

The dashboard is the big display for everyone at the table, meant for a TV or second screen.
Address: `http://<IP>:3000/dash` (the old address `/tv` redirects). At `/` the dashboard is also
available with the **⚙ Game master** button.

## Fullscreen

**⛶ Fullscreen** makes the display fill the screen. The mouse pointer and the button hide after 3
seconds without movement. While the dashboard is open, the screen stays on (on some TVs only after a
click or a key press on the remote).

## Title bar

- **VibeLife** and the selected **format**, e.g. "Commander (EDH)"
- with the turn timer: **round**, whose turn it is, and the time left

## Lobby

Before the start the dashboard shows the QR code for joining and the list of joined players with
free seats (up to 8).

## Playing field

Each player has a tile in their colour with a gold frame:

- **Avatar with connection ring:** green = phone connected, red = disconnected
- **Name**, the label **Starting player** or **▶ Turn** with the time left
- **Life** large in the middle
- **Commander damage** per opponent along the bottom, red from 21; for an opponent with two
  commanders both values in one chip (`3·5`)

The tiles are arranged the way the players sit at the table (see
[Table & turn order](game-master.md#table--turn-order)). The active player has a pulsing gold border.
Eliminated players turn grey with the label **Eliminated**.

With **teams**, the members of a team share one frame with the team name. A team that is completely
out is marked "out".

The dashboard uses the language the game master selected in the console.

## Animations

With **Animations enabled** in the console (default: on) the dashboard shows:

- **Blood splatter** when a player loses life
- **Rising green sparks** when a player gains life

To keep the dashboard smooth even with many quick changes, at most 6 effects of each kind are visible
at once, at most 2 per player and at most one every 250 ms per player. Older effects are removed.

## Starting player and winner

- **Start:** an animation draws the starting player ("Who goes first?" → "Going first:").
- **Winner:** once the winner is decided, **Victory** appears with name and avatar, for teams with all
  members of the winning team.

When the game master goes back to the lobby, the winner display and effects disappear.
