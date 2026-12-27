# Vegetable Salad

Vegetable Salad is a complete, original match-three puzzle game: swap fresh vegetables, build specials, clear dressing, and bring mushrooms to the bottom of the bowl. It now has two chapters: the original **24 square levels (1–24)** and a **25-level hex chapter (25–49)** played on a five-hexes-per-side island. The hex board uses a sixth vegetable, **Broccoli**, which makes the extra match axis harder rather than easier.

The game is deliberately small. There are no purchases, ads, accounts, lives, energy, daily rewards, competitions, leaderboards, events, stories, or retention mechanics. The only additions beyond the puzzles are a local save, a gentle break-reminder timer, and an optional home switch to unlock all levels.

The current build is **v1.2.0**, shown beside the Vegetable Salad title on the home and play screens. The home screen carries the developer byline **by Jian Zheng**.

![Vegetable Salad home screen](screenshots/home-desktop.png)

## Play the demo

**Play online:** <https://jzheng23.github.io/vegetable-salad/>

The square game is at **<http://127.0.0.1:4173/>** and the hex chapter is at **<http://127.0.0.1:4173/hex.html>** while the server is running. Each home screen links to the other chapter. The public GitHub Pages site currently serves the square-only release; the hex chapter is available locally on this branch and is staged by the workflow for the next deployment.

```powershell
cd vegetable-salad
npm start
```

Then open <http://127.0.0.1:4173>.

Requirements: Node.js 20 or newer. There are **no dependencies to install and no build step**; the game is plain ES modules, CSS, and original inline SVG artwork. Any static file server works. To use another port:

```powershell
node server.mjs 8080
```

## Play on another device

### Same Wi-Fi or home network

The default server only listens on this computer. To let a phone, tablet, or another computer on the same trusted network reach it, start the server on all local interfaces:

```powershell
cd vegetable-salad
$env:HOST='0.0.0.0'
node server.mjs
```

Find this computer's Wi-Fi IPv4 address with `ipconfig` and open the following on the other device:

```text
http://<this-computer-ip>:4173
```

On the current setup that address is **<http://192.168.1.153:4173>**. The computer must stay awake with the server running, and both devices must be on the same network. If the page does not load, allow Node.js through Windows Firewall for **Private networks**, or run:

```powershell
New-NetFirewallRule -DisplayName "Vegetable Salad demo (private)" -Direction Inbound -Protocol TCP -LocalPort 4173 -Action Allow -Profile Private
```

Then open **http://&lt;this-computer-ip&gt;:4173/hex.html** for the hex chapter on that device. Only do this on a network you trust. Stop the server and remove the firewall rule when you are finished sharing it.

### Away from home or on another network

The game is published at **<https://jzheng23.github.io/vegetable-salad/>**. Every push to `main` runs the **Deploy Vegetable Salad to GitHub Pages** workflow in `.github/workflows/pages.yml`. That workflow publishes `index.html`, `hex.html`, `src/`, and `assets/`, so the public website contains the playable runtime without tests, reports, or screenshots.

For another public link that does not depend on this computer staying on, upload the contents of `vegetable-salad-web.zip` to a free static host such as Cloudflare Pages (Direct Upload) or Netlify Drop (drag the unzipped folder). There is no backend and no build command; the publish folder is the folder that contains `index.html`. The host will give you an HTTPS link you can open on any device.

Progress is stored in each browser independently. A second device starts at the first level of each chapter (square 1, hex 25); there is no account or cloud sync by design.

### Screens

| Home | Gameplay |
| --- | --- |
| ![Home on desktop](screenshots/home-desktop.png) | ![Gameplay on desktop](screenshots/play-desktop.png) |

| Dressing and wraps in play | Level complete |
| --- | --- |
| ![Dressing level in progress](screenshots/play-dressing-progress.png) | ![Level complete dialog](screenshots/result-desktop.png) |

| Mobile home | Mobile gameplay |
| --- | --- |
| ![Home on a phone](screenshots/home-mobile.png) | ![Gameplay on a phone](screenshots/play-mobile.png) |

### Hex chapter screens

| Hex home (levels 25–49) | Hex gameplay with six neighbors highlighted |
| --- | --- |
| ![Hex home on desktop](screenshots/hex-home-desktop.png) | ![Hex board with a selected tile and its six neighbors highlighted](screenshots/hex-play-selected.png) |

| Dressing on the hex island | Level complete |
| --- | --- |
| ![Dressing levels on the hex board](screenshots/hex-dressing.png) | ![Hex level complete dialog](screenshots/hex-result.png) |

| Hex Snap Pea | Hex play on a phone |
| --- | --- |
| ![A carrot Snap Pea created on the hex board](screenshots/hex-special-fish.png) | ![Hex gameplay on a 390px phone](screenshots/hex-mobile.png) |

## How to play

- Pick an unlocked level from the square chapter's 24-number grid or the hex chapter's 5×5 picker of levels 25–49. Each chapter opens at its first level (1 and 25); complete a level to unlock the next one in that chapter. Completed levels stay open for replay.
- Use the **Unlock all levels** switch at the bottom of either level picker to open all 49 levels for free play. Switch it off to restore normal sequential progression. The setting is saved locally.
- **Tap** one vegetable and then an adjacent one to swap them, or **swipe** one toward its neighbor. On the hex board there are six neighbor directions; selecting a tile highlights the reachable neighbors so the diagonal directions are easy to see.
- A move is valid if it makes a line of three or more of the same vegetable, completes the square board's 2×2 square or the hex board's four-cell rhombus of identical vegetables (creating a Snap Pea), or triggers a special combination. Invalid swaps bounce back and cost nothing.
- Every valid swap costs one move. Cascades resolve automatically before the next move.
- Complete the goal before moves run out. Winning shows a small result dialog with **Next level**, **Replay**, and **Levels** options. Running out of moves simply offers **Try again** or **Back to levels**.

### Keyboard

Focus the board with `Tab`, move the cursor with the **arrow keys**, and press **Enter** or **Space** to select a vegetable and then confirm an adjacent space. Press **Escape** to clear a selection. On the hex board the arrow keys stay on the 61 valid cells and move to the nearest cell in that direction. The board help line changes to explain these controls when keyboard mode is active.

### Sound

The speaker button turns short, original synthesized sound effects on or off. There is no background music. The preference is saved locally.

### Timer and breaks

- The break timer counts **active play time across the whole game**, not just one level. Returning home or starting a different level pauses it and then continues from the same elapsed time; it does not restart at 15:00.
- Time is counted only while a level is open and playable. It pauses on the home screen, in result dialogs, while the reminder is open, in background tabs, and after **60 seconds without input**. The next tap, click, key press, scroll, or pointer movement resumes it.
- Open **Timer** at the bottom of the level picker to set the reminder interval from **1 to 180 minutes**. The default is **15:00**. Clear **Use break reminders** to turn the timer off: the countdown hides and no reminders appear. Both settings and elapsed time are stored locally, and changing the settings starts a fresh cycle.
- At **00:00** a gentle reminder appears. Choose **Finish this level** to dismiss it and keep playing, or **Take a break now** to return to the level list. The level remains playable.
- When that level later ends, the result card includes a **Time for a break** note suggesting a stretch, water, and a rest for your eyes.
- A cycle resets only after its break is acknowledged: leaving the timed-out level's result card, or going home from the reminder. Ordinary trips between levels or to home before time runs out keep the accumulated time.
- The timer is informational: there are no lives, energy, waiting periods, or blocked levels.

| Timer settings | Break reminder |
| --- | --- |
| ![Break reminder timer settings with the reminder switch on and a 15-minute interval](screenshots/timer-settings.png) | ![A gentle break reminder with Finish this level and Take a break now](screenshots/timer-reminder.png) |

### Score display

Scores are shown exactly with commas up to **999,999**. From **1,000,000** upward the HUD switches to compact notation such as **1.2M** or **987.7B**. After each change the browser measures the actual rendered glyph width, not just the character count, and shrinks the font only as much as needed to keep the value inside its HUD card, goal row, or result card. It refits on resize. Hovering a score shows its exact comma-separated value as a tooltip, and the result card uses the same fitting. This was tightened in **v1.1.1** because the previous length-only rule let values such as **123.5M** overrun the desktop score card even though **987.7B** happened to fit.

| Large-score layout check, desktop | Large-score layout check, 360px phone |
| --- | --- |
| ![123.5M fitted inside the desktop score card](screenshots/score-fit-desktop.png) | ![123.5M fitted inside the phone score card](screenshots/score-fit-mobile.png) |

## Motion and feedback

The board is meant to feel alive in small ways:

- **Drag follow:** while a vegetable is held and dragged, it leans a little toward the pointer and lifts with a soft shadow. The movement is capped at roughly a third of a cell, so it never chases the cursor across the board. The neighboring cell gets a dashed target hint when it is a legal destination.
- **A readable beat before matches vanish:** matched vegetables stay highlighted and slightly raised for about 150 ms before they pop. This applies to cascade matches too.
- **Disappear effect:** popping tiles shrink and spin away while bright, vegetable-colored leaf crumbs burst outward. Dressing and wrap hits add gold and green crumbs.
- **Visible falling:** surviving tiles slide down, refill tiles drop in from above the board, and every falling tile has a slight stretch and landing squash. The fall wave lasts about 360 ms, so you can follow it with your eye.
- **No premature after-screen:** the result card is held back until the whole chain has settled, including a short pause after the last tile lands. It never appears while tiles are still highlighted, popping, or falling.

![A cucumber leaning toward the dragged direction with its target cell highlighted](screenshots/play-dragging.png)

| Matched tiles before they pop | Crumbs during the clear |
| --- | --- |
| ![A matched row glowing before it disappears](screenshots/motion-hold.png) | ![Crumbs bursting outward as a match clears](screenshots/motion-clear.png) |

The short board feedback — drag lean, target hint, match highlight, popping, crumbs, falling, and the final settle beat — stays visible even when the system asks for reduced motion. Only ambient bowl bobbing, hover lift, result confetti, and HUD number bounce are omitted. That way a Windows "animation effects off" setting cannot hide the feedback that explains what happened on the board.

The hex chapter shares this feedback code, timings, colors, sound effects, and result flow. Only the hex geometry changes: tiles are clipped as hexes, the drag target picks the nearest of six neighbor directions, and blasts/fills follow the three hex axes and hex columns. Selecting a hex also shows a gold highlight on its reachable neighbors, including the hex-only diagonal directions.

## Goals

| Goal | How it works |
| --- | --- |
| **Fresh score** | Reach the target score before moves run out. |
| **Dress the bowl** | Clear every layer of dressing from the golden tiles. Matching on a dressed tile or hitting it with a blast removes one layer. |
| **Picnic pickup** | Bring every mushroom to the bottom of its column. On the square board that is the bottom row; on the hex island each column's bottom cell can be at a different height. Mushrooms cannot be matched or swapped; clear the vegetables below them so gravity brings them down. |
| **Dress & gather** | Clear all dressing and bring all mushrooms down in the same level. |

Each level's current goal, moves remaining, and score update live in the HUD. There are no star ratings or best-score records. Completing the goal is the only success measure.

## Specials and obstacles

| Piece or obstacle | Created by | Effect |
| --- | --- | --- |
| **Julienne** | Match four in a row or column on square; match four along any of the three hex axes on hex | Clears its full line when matched. A small arrow badge shows its direction (vertical or one of the two hex diagonals). |
| **Crouton Burst** | Match five in a T or L shape on square; cross two runs of three or more on hex | Clears a 3×3 area on square or the center plus its six hex neighbors on the hex board when matched. |
| **Dressing Bottle** | Match five in a straight line | Swap it with any vegetable to clear every piece of that vegetable's type. |
| **Snap Pea** | Four identical vegetables arranged in a 2×2 square on square, or a four-cell rhombus on hex | Swap it with any adjacent vegetable (no line needed) to consume the pea and let it eat one helpful target. It also fires when matched in a line. A curling green pod with peas at the bottom of the tile marks it. |
| **Dressing** | Placed by a level on the board | Sits under a vegetable; matching there or hitting it with a blast peels one layer. Some tiles have two layers. |
| **Lettuce Wrap** | Placed by a level over a cell | Blocks that cell. A match beside it or a blast peels one layer; at zero layers the opened cell fills again. Some wraps have two layers. |
| **Mushroom** | Placed by a level | An unmatchable, unswappable ingredient that falls with gravity and is collected on reaching the bottom cell of its column (the bottom row on square, the shaped rim on hex). |

The Snap Pea is our original salad counterpart to Candy Crush's Fish booster. King's official help confirms that four identical candies in a 2×2 square create the Fish booster ([Learn all about the Fish](https://candycrush.zendesk.com/hc/en-us/articles/25385670407709-Learn-all-about-the-Fish)). Our rule mirrors that: a clean 2×2 square clears three of its four pieces and leaves the Snap Pea behind, even though no straight line of three exists.

![A Snap Pea special tile: a carrot above a curling green pea pod](screenshots/snap-pea.png)

When a Snap Pea eats, it chooses the most helpful target it can find: a dressing tile when dressing is part of the goal, the Lettuce Wrap or vegetable directly below the lowest mushroom on a mushroom goal, another friendly special, a Lettuce Wrap, and finally a vegetable (same colour preferred). A pea never eats a mushroom or a cell already being cleared by the same wave.

A swap that creates a 2×2 square (or a hex rhombus) on its own is a valid move, even when it makes no straight line of three. Earlier builds rejected those swaps before matching; that is fixed and covered by dedicated engine and browser regression tests.

![A pointer swap that completed only a 2x2 square, leaving a newly created Snap Pea on the board](screenshots/snap-pea-swap-desktop.png)

### Special combinations

Swap two adjacent specials together:

- **Julienne + Julienne** — clears every row and column through the swapped cells on square; on hex it clears every line on all three hex axes through both swapped cells.
- **Julienne + Crouton Burst** — clears three rows and three columns centered on the Crouton Burst on square; on hex it clears three parallel width-3 bands, one band on each hex axis, centered on the Burst.
- **Crouton Burst + Crouton Burst** — clears a 5×5 area centered on the cell the first Burst was moved into on square; on hex it clears the radius-2 hex area (19 cells) around that cell.
- **Dressing Bottle + Julienne** — turns every vegetable of that color into a Julienne and fires them all.
- **Dressing Bottle + Crouton Burst** — turns every vegetable of that color into a Crouton Burst and fires them all.
- **Dressing Bottle + Dressing Bottle** — clears every piece on the board and peels every dressing and wrap layer.
- **Snap Pea + any adjacent vegetable** — a valid swap even with no line; the pea is consumed and eats a target, while the partner vegetable takes the pea's old cell.
- **Snap Pea + Snap Pea** — both peas fire and eat two targets.
- **Snap Pea + Dressing Bottle** — the bottle clears every vegetable of the pea's color and the pea fires too.
- **Snap Pea + Julienne or Crouton Burst** — the Snap Pea eats its target and the other special fires its own effect.

Every special or blast effect fires at most once per chain. Blasts peel dressing and wraps they pass through, but never move or remove mushrooms.

## What is permanently excluded

These are product constraints, not a roadmap of future features:

- **No money:** purchases, ads, subscriptions, currencies, shops, boosters, or paid extras
- **No retention traps:** lives, energy, countdowns that end a level, daily rewards, login streaks, daily challenges, limited-time events, battle passes, notifications, or artificial scarcity
- **No social pressure:** accounts, leaderboards, rankings, competitions, friends, gifting, sharing prompts, guilds, or multiplayer
- **No story fluff:** characters, mascots, dialogue, cutscenes, journey maps, quests, chapters, or an ending story
- **No meta progression:** player XP, achievements, trophies, collections, unlockables, cosmetics, or profiles
- **No manipulation:** variable rewards, engagement analytics, tracking, A/B tests, or difficulty tuned for spending or repeat sessions

The production runtime makes no third-party requests. There is no payment, advertising, analytics, or tracking code and no backend.

## Saving

The game writes a single `localStorage` entry:

```text
key: vegetable-salad:save:v1
```

The value is:

```json
{
  "version": 1,
  "completed": [1, 2, 25],
  "muted": false,
  "unlockAll": false,
  "timerEnabled": true,
  "timerLimitSeconds": 900,
  "timerElapsedSeconds": 0
}
```

That is the entire save: completed level numbers across both chapters (1–49), the mute preference, the unlock-all switch, and the break timer's on/off flag, limit, and elapsed active seconds. Square and hex progress share this entry but are counted separately on each home screen. There are no timestamps, streaks, play counts, personal details, or scores. If storage is unavailable, the game still works for the current session.

## Project layout

```text
vegetable-salad/
├── .github/workflows/pages.yml  automatic GitHub Pages deployment
├── index.html               square page shell
├── hex.html                 hex chapter page shell
├── server.mjs               tiny local static server
├── assets/favicon.svg
├── src/
│   ├── main.js              views, input, animation playback, result dialog
│   ├── styles.css           original visual language and responsive layout
│   ├── version.js           the displayed build version
│   ├── hex/
│   │   ├── main.js          hex views, six-neighbor input, hex HUD and animation playback
│   │   ├── engine.js        hex rules: 61-cell island, three axes, six vegetables, specials, goals
│   │   ├── levels.js        all 25 hex level definitions (25–49)
│   │   └── hex.css          hex-only board geometry, tile shape, and overlay overrides
│   ├── core/
│   │   ├── engine.js        rules, matching, specials, gravity, goals, shuffling
│   │   └── rng.js           deterministic seeded random generator
│   ├── content/levels.js    all 24 level definitions
│   └── ui/
│       ├── art.js           original inline SVG vegetables and illustrations
│       ├── audio.js         Web Audio sound effects
│       ├── format.js        measured-width score fitting and MM:SS clock formatting
│       └── save.js          local completion, sound, unlock-all, and timer persistence
├── test/
│   ├── engine.test.js       square rule and fixture tests
│   ├── hex-engine.test.js   hex rule, geometry, special, and gravity fixture tests
│   ├── hex-save.test.js     shared 1–49 progression and save tests
│   ├── simulation.test.js   seeded random and goal-aware playthroughs
│   ├── format.test.js       score formatting and clock tests
│   ├── helpers.js
│   └── hex-helpers.js
├── scripts/
│   ├── bot.js               one-ply balancing bots (not loaded by the game)
│   ├── hex-bot.js           hex balancing bots (not loaded by the game)
│   ├── simulate.mjs         balance report generator
│   ├── simulate-hex.mjs     hex balance report generator
│   ├── cdp.mjs              local Chrome DevTools Protocol helper
│   ├── browser-qa.mjs       real-browser visual and input checks for square
│   └── browser-qa-hex.mjs   real-browser visual and input checks for hex
├── reports/balance.json     latest seeded square balance report
├── reports/hex-balance.json latest seeded hex balance report
├── screenshots/             captured views of the finished demo
└── artifacts/               generated browser QA evidence (ignored; not required to run)
```

### Rules engine

`src/core/engine.js` has no DOM, React, audio, or animation dependencies. It mutates a game position and returns a deterministic event log (`swap`, `clear`, `fall`, `shuffle`, `reject`). The interface plays those events back and locks input until the chain finishes.

The engine covers:

- no-match starting boards with at least one legal move
- swap validation, invalid-swap rejection, move accounting
- run detection, solid 2x2 square detection, and connected T/L groups
- special creation, activation, and one-time effect queueing
- Snap Pea target selection, all special interactions, and every combination
- dressing and wrap layers, including direct blasts and adjacent matches
- gravity through wrap barriers, refill, mushroom collection
- deadlock detection and deterministic shuffling
- score accounting, goals, win/loss outcomes, and independent cloning for simulations
- a cascade safety limit of 100 resolved waves (never reached in testing)

`src/hex/engine.js` exposes the same `SaladGame` interface and event-log shapes (`swap`, `clear`, `fall`, `shuffle`, `reject`) on a radius-4, 61-cell hex island. It keeps square's straight-down gravity, three match axes (column plus the two hex diagonals), special creation/activation, dressing and wrap layers, mushroom pickup, and all special combinations, but translates the geometry: a rhombus replaces the 2×2 square, a hex line and three-axis band replace rows/columns, and the two blast areas are measured with hex distance. Refills draw from six vegetables (indices 0–5) so the extra axis does not make cascades trivial; the square engine still draws from its original five. `src/hex/levels.js` contains 25 handcrafted levels (25–49) using the same validation and feature format as the square catalog.

## Verification

Run everything from the `vegetable-salad` folder.

```powershell
npm test
```

This runs **70 tests**: the original 39 square engine, simulation, and formatting tests, plus 27 hex engine tests and 4 shared save/progression tests.

The original square checks cover:

- deterministic RNG and level validation
- every level generates stable boards across multiple seeds
- valid and invalid swaps, immoveable mushrooms, special creation and effects
- 2x2 Snap Pea creation, a swap that completes a 2x2 square without a line being accepted as valid, its target priorities, and interactions with other specials
- dressing, wraps, gravity, mushroom collection, win/loss checks, cloning, and shuffling
- seeded random playthroughs of every level with state, score, and event-log invariants
- goal-aware simulations confirming every level is completable
- exact/compact score formatting, HUD font guards, and MM:SS clock formatting

The hex checks cover:

- the 61-cell radius-4 island shape, six-neighbor symmetry, and column heights 5-6-7-8-9-8-7-6-5
- hex level validation and stable opening boards for all 25 levels (25–49) across multiple seeds
- valid and invalid swaps, immovable mushrooms, and the three-axis Julienne in every direction
- radius-1 hex Burst, rhombus Snap Pea creation (including a swap that completes a rhombus), and all four special combinations
- dressing and wrap layers, blasts through hex lines, gravity through wrap barriers, mushroom pickup at each column's own bottom cell, win/loss outcomes, cloning, and shuffling
- that every one of the 156 hex neighbor edges is checked exactly once by legal-move generation
- shared save behavior: square (1–24) and hex (25–49) progress, level 25 always open, sequential unlock within each chapter, unlock-all, and filtering of legacy saves

```powershell
npm run simulate
```

This plays seeded games with a one-ply goal-aware bot and a random-legal-move bot and rewrites `reports/balance.json`. The latest run used 40 goal-aware samples and 120 random samples per level:

- the goal-aware bot completed every level (overall win rates 98%–100% with Snap Pea in play)
- the random bot wins are intentionally lower on score and ingredient goals, showing the goals matter
- average goal-aware completion ranges from about 3 moves on the tutorial level to around 14 moves on the later levels

The hex chapter has its own seeded balance generator:

```powershell
npm run simulate:hex
```

It plays the same one-ply goal-aware and random-legal-move bots on the 25 hex levels and rewrites `reports/hex-balance.json`. The final balance run used **3 goal-aware and 30 random samples per level**:

- the goal-aware bot completed every hex level: **75/75 sampled games**, with average completion rising from **1.7 moves** on level 25 to **16.3 moves** on the finale
- random-play win rates span **7% on the hardest later score goals to 100% on the tutorial**, broadly tracking the square chapter's 9%–99% span; a few early dressing levels remain a little more forgiving
- the sixth vegetable, **Broccoli**, is what brings the hex rates into the square chapter's range. With five colours the same hex boards produced far more cascades and were cleared in roughly half the moves

The browser QA script uses an isolated headless Chrome instance over the DevTools protocol. Start the demo server first, start Chrome with remote debugging, then run the script. The `--experimental-websocket` flag is needed on Node 20.

```powershell
# Terminal 1
npm start

# Terminal 2 — start an isolated headless Chrome
& "C:\Program Files\Google\Chrome\Application\chrome.exe" --headless=new --remote-debugging-port=9333 --user-data-dir="$PWD\.browser-cdp" about:blank

# Terminal 3 — drive the real game
node --experimental-websocket scripts/browser-qa.mjs
```

For manual testing, add `?timerSeconds=10` to the demo URL to shorten the reminder limit, or add `?idleSeconds=3` to shorten the idle threshold. These QA-only URL overrides are not saved and never change the configured timer settings; the normal defaults remain 15:00 and 60 seconds.

The latest run passed **33 browser checks** against the rendered square game, including:

- fresh home, the **v1.2.0** version label, timer default **15:00**, level locking, progress display, and sound preference
- the home-screen developer byline **by Jian Zheng**, checked at desktop and 390px mobile widths and confirmed absent from the play view
- customizing the home timer to **02:00**, accumulating elapsed time across a level, the home screen, and another level, pausing on home, and resuming from the same elapsed time
- switching the timer off (countdown hidden and time not counted), then restoring it to **15:00**
- the home **Unlock all levels** switch: all 24 levels open, level 24 loads, the switch survives reload, and switching it off restores the normal locks
- opening a level, a valid pointer swap, an invalid swap bounce-back, and playing to a win
- result dialog, **Next level** flow, local save after reload, and unlock progression
- keyboard cursor, selection, and swap handling
- a real pointer drag: the grabbed tile leans toward the pointer, stops at its small cap, marks the neighboring target, and completes the swap
- observed match highlight, popping, burst crumbs, falling tiles, and a result card that waits until all of those states have finished
- the same match hold, burst crumbs, falling, and delayed result while the browser reports `prefers-reduced-motion: reduce` — the mode used when Windows animation effects are turned off
- mushroom, dressing, wrap, and special artwork on the live board
- a real dressing-level move that clears layers and updates the HUD consistently
- rendered HUD and goal scores tested by actual glyph bounds at **1440, 390, 360, and 320px**, including **123.5M**, **987.7B**, and longer values
- result-card scores fitted at **1440 and 390px**, with the actual result score restored afterward
- a real two-click pointer swap that completes only a 2×2 square: the move is accepted, one move is spent, score rises, and a Snap Pea tile appears
- the visible countdown, the first reminder at zero that leaves the level playable, finishing after timeout, the second break note in the result dialog, and a fresh timer after leaving a finished break cycle
- pausing after inactivity and resuming when the player moves the pointer again
- touch-tap level launch, touch swipe, and two-tap swaps at 390×844
- a 360×740 layout with no horizontal overflow
- reduced-motion behavior and a clean runtime audit of all local requests, console output, and exceptions

The hex chapter has its own real-browser suite, run the same way against a headless Chrome on port 9333:

```powershell
node --experimental-websocket scripts/browser-qa-hex.mjs
```

It passed **15 hex browser checks**:

- hex home with levels 25–49 in a 5×5 picker, only level 25 open, version **v1.2.0**, the shared byline, and a link to the square chapter
- both chapters' home links open the other page, while the square page keeps its 24 levels and only level 1 open
- 61 tiles and 61 cells in the 5-6-7-8-9-8-7-6-5 columns, no corner tiles, a hexagonal wooden frame, 61 overlay elements of each type, and all six vegetables including Broccoli
- selection highlighting six neighbors in the middle and three on the rim; an invalid adjacent swap rejected without spending a move
- a valid swap updating moves, score, goal progress, and refills; keyboard cursor movement, selection, and Escape
- a first move that creates a Snap Pea, with observed match highlight, popping, crumbs, floating score, created-special animation, and falling feedback
- pointer drag and touch tap-pair swaps, including a 390px phone layout with no horizontal overflow
- playing level 25 to a win: result dialog, exact score, saved progress, **Next level** opening 26, back to a 5×5 picker showing 26 available and 27 locked, and persistence after reload
- unlock-all opening all 25 hex levels
- a real dressing move whose overlay layers match the engine and whose HUD counter updates; a wrap level showing four hex wraps and 57 playable tiles; a mushroom level showing both mushrooms
- a clean runtime audit of console output, exceptions, and local requests

The screenshots in `screenshots/` were captured from the finished game in that browser.

## Known boundaries

- Browser game only; no native app packaging
- English-only interface
- Progress is local to the browser profile; there are no accounts or cloud sync
- Sound effects are synthesized in the browser; there is no music
- Level data is handcrafted rather than generated, and there is no level editor UI

## Credits

Code, rules, wording, layout, and all inline SVG artwork were created for this project. There are no third-party runtime libraries, images, fonts, or sounds to license.
