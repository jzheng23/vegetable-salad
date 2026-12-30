# Vegetable Salad

A small, original match-three puzzle game with two chapters:

- **Square:** 24 levels (1–24) on the original 8×8 board.
- **Hex:** 25 levels (25–49) on a five-hexes-per-side, 61-cell hex island, with **Broccoli** as a sixth vegetable.

Both chapters use the same match rules, specials, dressing, Lettuce Wraps, mushrooms, break timer, sound effects, result flow, and local save. There are no accounts, ads, purchases, or tracking.

**Made with DeepSeek.** Code, wording, layout, artwork, and sounds were created for this project.

| Square chapter | Hex chapter |
| --- | --- |
| ![Square home with the Square/Hex mode switch on the level board](screenshots/home-desktop.png) | ![Hex home with the hex-shaped level board and Square/Hex switch](screenshots/hex-home-desktop.png) |

## Play

**Online:** [Square chapter](https://jzheng23.github.io/vegetable-salad/) · [Hex chapter](https://jzheng23.github.io/vegetable-salad/hex.html) · [Help](https://jzheng23.github.io/vegetable-salad/help.html)

Run locally with **Node.js 20+** (no dependencies or build step):

```powershell
cd vegetable-salad
npm start
```

- Square: <http://127.0.0.1:4173/>
- Hex: <http://127.0.0.1:4173/hex.html>
- Help: <http://127.0.0.1:4173/help.html>

Use the **Square / Hex** switch on either level board to change chapters. The hex picker is itself a grid of hex-shaped levels in nine columns: **1, 2, 3, 4, 5, 4, 3, 2, 1**. For a phone on the same Wi-Fi, start the server with `$env:HOST='0.0.0.0'; node server.mjs` and open `http://<this-computer-ip>:4173/hex.html`.

The **Help** button in the top bar opens the short rules page from any screen. During a level it opens in a new tab so the board stays untouched.

## How to play

- Tap two neighboring vegetables, or swipe one toward the other. On hex, selecting a tile highlights its reachable neighbors.
- Match **three or more** along a line. The hex board has three match axes: vertical and two diagonals; gravity is always straight down each column. The hex chapter has **no Snap Pea** — only straight-line matches count.
- Complete the goal before moves run out. Score levels have a target; dressing and mushroom levels ask you to clear every layer or bring every mushroom to its column's bottom.

| Piece or obstacle | How it works |
| --- | --- |
| **Julienne** | Match four in a line. Clears that full square row/column or hex axis. |
| **Crouton Burst** | Cross two runs of three or more. Clears the 3×3 square area or the seven-cell hex center. |
| **Dressing Bottle** | Match five in a straight line. Swap it with any vegetable to clear that color. |
| **Snap Pea** | Square chapter only: four identical vegetables in a 2×2 square. Swap it next to a vegetable to eat a helpful target. |
| **Dressing** | Golden tiles under vegetables. Matching or blasting them removes one layer. |
| **Lettuce Wrap** | Blocks a cell. A match beside it or a blast peels one layer. |
| **Mushroom** | Cannot be swapped or matched. Clear the vegetables below it to let it fall and be collected. |

Special pieces can be swapped together for larger effects. Progress is saved locally and shared by both chapters; each chapter opens at its first level, with an optional **Unlock all levels** switch. A gentle break timer and sound toggle are included.

## Development

- `npm test` — **66 tests** (39 square, 23 hex engine, 4 shared save/progression).
- `npm run simulate` — seeded balance report for the square chapter.
- `npm run simulate:hex` — seeded balance report for the hex chapter.
- Browser QA scripts use the local server and headless Chrome on port 9333:
  - `node --experimental-websocket scripts/browser-qa.mjs` — 33 square checks.
  - `node --experimental-websocket scripts/browser-qa-hex.mjs` — 15 hex checks.
  - `node --experimental-websocket scripts/browser-qa-help.mjs` — 9 Help checks.

The game uses plain ES modules, CSS, and original inline SVG artwork. Square rules live in `src/core/`, hex rules and levels in `src/hex/`, and shared art, sound, formatting, and saving in `src/ui/`. Latest reports are in `reports/`; the `artifacts/` folder is local QA evidence and is not part of the runtime.

## Credits

Created by **Jian Zheng**. Made with **DeepSeek**. All runtime artwork, sounds, layout, and game code are original to this project.
