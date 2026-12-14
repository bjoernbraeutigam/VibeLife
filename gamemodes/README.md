# Game modes

One JSON file per game mode. The file name (without `.json`) is the mode's id, which the saved
game state refers to: keep it when you change a mode. The server reads this folder at start.

```json
{
  "name": "Commander (EDH)",
  "life": 40,
  "sharedLife": false,
  "order": 10
}
```

| Field | Required | Meaning |
|---|---|---|
| `name` | yes | Shown in the console and on the dashboard |
| `life` | yes | Starting life, 1–999 |
| `sharedLife` | no | `true`: team mates share one life total (Two-Headed Giant). Default `false` |
| `order` | no | Position in the list, smallest first. Default: after the others, by name |

Id: lowercase letters, digits and `-` only. A file that is not valid is skipped with a warning
in the server output. "Custom life total" is always offered and needs no file.

Another folder can be used with the environment variable `GAMEMODES_DIR`.
