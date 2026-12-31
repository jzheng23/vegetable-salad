/**
 * End-to-end visual and interaction checks against a real Chromium instance.
 *
 * Start Chrome separately with --remote-debugging-port=9333, then run:
 *   node --experimental-websocket scripts/browser-qa.mjs
 */
import assert from "node:assert/strict";
import path from "node:path";
import { BrowserSession } from "./cdp.mjs";

const port = Number(process.env.CDP_PORT || 9333);
const baseUrl = process.env.DEMO_URL || "http://127.0.0.1:4173/";
const artifactRoot = path.resolve("artifacts");
const shot = (name) => path.join(artifactRoot, name);
const SAVE_KEY = "vegetable-salad:save:v1";

const results = [];
const record = (name, detail = "") => {
  results.push({ name, detail });
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
};

const page = await BrowserSession.open(port, baseUrl);
await page.setMotionPreference("no-preference");
await page.viewport(1440, 1000);
await page.waitFor("document.querySelectorAll('.level-btn').length === 24");

const snapshot = () =>
  page.evaluate(`(() => {
    const board = document.querySelector('.board');
    const result = document.querySelector('.result-overlay');
    const boardRect = board ? (() => {
      const r = board.getBoundingClientRect();
      return { x: r.x, y: r.y, w: r.width, h: r.height };
    })() : null;
    let save = null;
    try { save = JSON.parse(localStorage.getItem(${JSON.stringify(SAVE_KEY)}) || 'null'); } catch {}
    return {
      view: document.querySelector('.view-home') ? 'home' : 'play',
      pageTitle: document.title,
      heading: document.querySelector('h1')?.innerText ?? '',
      levelHeading: document.querySelector('.level-intro h1')?.innerText ?? '',
      movesLeft: Number(document.querySelector('[data-hud="moves"]')?.textContent ?? NaN),
      score: Number(String(document.querySelector('[data-hud="score"]')?.textContent ?? '0').replaceAll(',', '')),
      goalText: [...document.querySelectorAll('.goal-value')].map((el) => el.innerText.replace(/\\s+/g, ' ').trim()),
      tiles: [...document.querySelectorAll('.tile')].map((el) => ({
        id: Number(el.dataset.id), r: Number(el.dataset.r), c: Number(el.dataset.c),
        label: el.getAttribute('aria-label') ?? '', kind: el.className
      })),
      busy: board?.getAttribute('aria-busy') === 'true',
      boardRect,
      selected: [...document.querySelectorAll('.tile.is-selected')].map((el) => ({ r: Number(el.dataset.r), c: Number(el.dataset.c) })),
      result: result ? {
        title: result.querySelector('h2')?.textContent ?? '',
        message: result.querySelector('.result-message')?.textContent ?? '',
        score: result.querySelector('.result-score strong')?.textContent ?? '',
        breakTitle: result.querySelector('.break-note strong')?.textContent ?? null,
        breakText: result.querySelector('.break-note p')?.textContent ?? null,
        buttons: [...result.querySelectorAll('button')].map((b) => b.textContent.trim())
      } : null,
      reminderOpen: Boolean(document.querySelector('.reminder-overlay')),
      settingsOpen: Boolean(document.querySelector('.settings-overlay')),
      timerText: document.querySelector('[data-timer-value]')?.textContent ?? null,
      timerClass: document.querySelector('.timer-chip')?.className ?? '',
      timerVisible: (() => { const chip = document.querySelector('.timer-chip'); return Boolean(chip && !chip.hidden); })(),
      timerSummary: document.querySelector('[data-timer-summary]')?.textContent ?? null,
      versionText: document.querySelector('.version-tag')?.textContent ?? null,
      developerText: document.querySelector('.hero-byline')?.textContent?.trim() ?? null,
      unlockChecked: document.querySelector('[data-action="toggle-unlock-all"]')?.getAttribute('aria-checked') ?? null,
      completed: [...document.querySelectorAll('.level-btn.is-complete')].map((b) => Number(b.dataset.level)),
      openLevels: [...document.querySelectorAll('.level-btn.is-open')].map((b) => Number(b.dataset.level)),
      locked: document.querySelectorAll('.level-btn.is-locked').length,
      progressText: document.querySelector('.level-progress')?.innerText.replace(/\\s+/g, ' ').trim() ?? '',
      soundPressed: document.querySelector('.sound-toggle')?.getAttribute('aria-pressed') ?? null,
      viewport: { w: innerWidth, h: innerHeight, sw: document.documentElement.scrollWidth, sh: document.documentElement.scrollHeight, scrollY },
      dressingOverlays: [...document.querySelectorAll('.dressing-overlay')].filter((el) => el.dataset.layers !== '0').length,
      wrapOverlays: [...document.querySelectorAll('.wrap-overlay')].filter((el) => el.dataset.layers !== '0').length,
      dressingCells: [...document.querySelectorAll('.dressing-overlay')].filter((el) => el.dataset.layers !== '0').map((el) => ({ r: Number(el.dataset.r), c: Number(el.dataset.c), layers: Number(el.dataset.layers) })),
      wrapCells: [...document.querySelectorAll('.wrap-overlay')].filter((el) => el.dataset.layers !== '0').map((el) => ({ r: Number(el.dataset.r), c: Number(el.dataset.c), layers: Number(el.dataset.layers) })),
      goalCurrent: [...document.querySelectorAll('[data-goal-current]')].map((el) => ({ goal: el.dataset.goalCurrent, value: Number(el.textContent.replaceAll(',', '')) })),
      save
    };
  })()`);

const centerOf = async (selector) => {
  const point = await page.evaluate(`(() => {
    const el = document.querySelector(${JSON.stringify(selector)});
    if (!el) return null;
    el.scrollIntoView({ block: 'center', inline: 'center' });
    const r = el.getBoundingClientRect();
    return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
  })()`);
  await page.sleep(120);
  return point;
};

const clickSelector = async (selector) => {
  const point = await centerOf(selector);
  assert.ok(point, `Could not find ${selector}.`);
  await page.mouseClick(point.x, point.y);
  await page.sleep(180);
};

const freshStart = async () => {
  await page.evaluate("localStorage.clear()");
  await page.reload();
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(250);
};

const seedProgress = async (completed) => {
  await page.evaluate(`localStorage.setItem(${JSON.stringify(SAVE_KEY)}, ${JSON.stringify(
    JSON.stringify({ version: 1, completed, muted: false, unlockAll: false }),
  )})`);
  await page.reload();
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(250);
};

const waitForTurnStart = () =>
  page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'true'", 2200, 24);
const waitForTurnEnd = async () => {
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'", 25000, 55);
  await page.sleep(90);
};

const colorOf = (tile) => {
  if (tile.label.startsWith("Dressing Bottle")) return null;
  if (tile.label === "Mushroom") return "Mushroom";
  const comma = tile.label.indexOf(",");
  return comma === -1 ? tile.label : tile.label.slice(0, comma);
};

const isSpecialTile = (tile) =>
  tile.label.includes("Julienne") ||
  tile.label.includes("Crouton Burst") ||
  tile.label.includes("Snap Pea") ||
  tile.label.startsWith("Dressing Bottle");

/**
 * Rank adjacent pairs using the same public colour rules, so the test usually
 * chooses legal moves first instead of trying all 112 pairs. Every move still
 * happens through real pointer events on the rendered board.
 */
function rankPairs(tiles) {
  const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
  const byCell = new Map();
  for (const tile of tiles) {
    grid[tile.r][tile.c] = colorOf(tile);
    byCell.set(`${tile.r},${tile.c}`, tile);
  }

  const lineLength = (r, c, color, board) => {
    if (!color) return 0;
    let best = 1;
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      let length = 1;
      for (const sign of [-1, 1]) {
        let rr = r + dr * sign;
        let cc = c + dc * sign;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr][cc] === color) {
          length += 1;
          rr += dr * sign;
          cc += dc * sign;
        }
      }
      best = Math.max(best, length);
    }
    return best;
  };

  const pairs = [];
  for (let r = 0; r < 8; r += 1) {
    for (let c = 0; c < 8; c += 1) {
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr >= 8 || cc >= 8) continue;
        const a = byCell.get(`${r},${c}`);
        const b = byCell.get(`${rr},${cc}`);
        if (!a || !b) continue;
        const aMush = a.label === "Mushroom";
        const bMush = b.label === "Mushroom";
        let score = -1;
        let likely = false;
        if (!aMush && !bMush) {
          const aBottle = a.label.startsWith("Dressing Bottle");
          const bBottle = b.label.startsWith("Dressing Bottle");
          if (a.label.includes("Snap Pea") || b.label.includes("Snap Pea")) {
            likely = true;
            score = 100;
          } else if (aBottle || bBottle) {
            likely = true;
            score = 100;
          } else if (isSpecialTile(a) && isSpecialTile(b)) {
            likely = true;
            score = 95;
          } else {
            const colorA = colorOf(a);
            const colorB = colorOf(b);
            const copy = grid.map((row) => [...row]);
            copy[r][c] = colorB;
            copy[rr][cc] = colorA;
            const lenA = lineLength(r, c, colorB, copy);
            const lenB = lineLength(rr, cc, colorA, copy);
            const maxLine = Math.max(lenA, lenB);
            if (maxLine >= 3) {
              likely = true;
              score = maxLine >= 5 ? 90 : maxLine === 4 ? 70 : 30 + (lenA >= 3 && lenB >= 3 ? 25 : 0);
            }
          }
        }
        pairs.push({ a: { r, c }, b: { r: rr, c: cc }, likely, score });
      }
    }
  }
  return pairs.sort((left, right) => Number(right.likely) - Number(left.likely) || right.score - left.score);
}

/**
 * Find a swap that creates a solid 2x2 square and no straight line at all.
 * This is the case an earlier build rejected before matching. The rendered
 * labels are read directly so the test can choose it through real input.
 */
function findSquareOnlyPair(tiles) {
  const grid = Array.from({ length: 8 }, () => Array(8).fill(null));
  const byCell = new Map();
  for (const tile of tiles) {
    grid[tile.r][tile.c] = colorOf(tile);
    byCell.set(`${tile.r},${tile.c}`, tile);
  }
  const lineAt = (board, r, c, color) => {
    for (const [dr, dc] of [[0, 1], [1, 0]]) {
      let length = 1;
      for (const sign of [-1, 1]) {
        let rr = r + dr * sign;
        let cc = c + dc * sign;
        while (rr >= 0 && rr < 8 && cc >= 0 && cc < 8 && board[rr][cc] === color) {
          length += 1;
          rr += dr * sign;
          cc += dc * sign;
        }
      }
      if (length >= 3) return true;
    }
    return false;
  };
  const squareAt = (board, r, c, color) => {
    for (let top = r - 1; top <= r; top += 1) {
      for (let left = c - 1; left <= c; left += 1) {
        if (top < 0 || left < 0 || top > 6 || left > 6) continue;
        if (
          board[top][left] === color &&
          board[top][left + 1] === color &&
          board[top + 1][left] === color &&
          board[top + 1][left + 1] === color
        ) {
          return true;
        }
      }
    }
    return false;
  };
  for (const [dr, dc] of [[0, 1], [1, 0]]) {
    for (let r = 0; r < 8; r += 1) {
      for (let c = 0; c < 8; c += 1) {
        const rr = r + dr;
        const cc = c + dc;
        if (rr >= 8 || cc >= 8) continue;
        const a = byCell.get(`${r},${c}`);
        const b = byCell.get(`${rr},${cc}`);
        if (!a || !b || isSpecialTile(a) || isSpecialTile(b)) continue;
        const colorA = colorOf(a);
        const colorB = colorOf(b);
        if (!colorA || !colorB || colorA === "Mushroom" || colorB === "Mushroom") continue;
        const copy = grid.map((row) => [...row]);
        copy[r][c] = colorB;
        copy[rr][cc] = colorA;
        if (lineAt(copy, r, c, colorB) || lineAt(copy, rr, cc, colorA)) continue;
        if (squareAt(copy, r, c, colorB) || squareAt(copy, rr, cc, colorA)) {
          return { a: { r, c }, b: { r: rr, c: cc } };
        }
      }
    }
  }
  return null;
}

function rankDressingPairs(snap) {
  const pairs = rankPairs(snap.tiles);
  const dressed = new Map(snap.dressingCells.map((cell) => [`${cell.r},${cell.c}`, cell.layers]));
  const wrapped = new Set(snap.wrapCells.map((cell) => `${cell.r},${cell.c}`));
  const targetValue = (pair) => {
    let value = 0;
    for (const cell of [pair.a, pair.b]) {
      if (dressed.has(`${cell.r},${cell.c}`)) value += 8;
      for (const [dr, dc] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (wrapped.has(`${cell.r + dr},${cell.c + dc}`)) value += 4;
      }
    }
    return value;
  };
  return pairs
    .map((pair) => ({ ...pair, target: targetValue(pair) }))
    .sort((left, right) => Number(right.likely) - Number(left.likely) || right.target - left.target || right.score - left.score);
}

const tileCenter = (boardRect, cell) => ({
  x: boardRect.x + (cell.c + 0.5) * (boardRect.w / 8),
  y: boardRect.y + (cell.r + 0.5) * (boardRect.h / 8),
});

async function attemptDesktop(a, b) {
  const before = await snapshot();
  if (!before.boardRect) throw new Error("No board is visible.");
  const first = tileCenter(before.boardRect, a);
  const second = tileCenter(before.boardRect, b);
  await page.mouseClick(first.x, first.y);
  await page.sleep(55);
  await page.mouseClick(second.x, second.y);
  await waitForTurnStart();
  await waitForTurnEnd();
  return await snapshot();
}

async function attemptTouch(a, b, mode = "tap") {
  const before = await snapshot();
  if (!before.boardRect) throw new Error("No board is visible.");
  const first = tileCenter(before.boardRect, a);
  const second = tileCenter(before.boardRect, b);
  if (mode === "swipe") {
    await page.touchSwipe(first.x, first.y, second.x, second.y);
  } else {
    await page.touchTap(first.x, first.y);
    await page.sleep(80);
    await page.touchTap(second.x, second.y);
  }
  await waitForTurnStart();
  await waitForTurnEnd();
  return await snapshot();
}

async function playOneValidMove({ touch = false, touchMode = "tap", ranker = (snap) => rankPairs(snap.tiles) } = {}) {
  const before = await snapshot();
  const pairs = ranker(before);
  for (const pair of pairs) {
    const after = touch ? await attemptTouch(pair.a, pair.b, touchMode) : await attemptDesktop(pair.a, pair.b);
    if (after.result || after.movesLeft < before.movesLeft) {
      return { move: pair, after, before };
    }
    assert.equal(after.movesLeft, before.movesLeft, "A rejected swap must not spend a move.");
  }
  throw new Error("No valid move was found on the rendered board.");
}

async function driveToResult({ touch = false, maxTurns = 20 } = {}) {
  let last = await snapshot();
  let turn = 0;
  let screenshotTaken = false;
  while (!last.result && turn < maxTurns) {
    turn += 1;
    const { after, before } = await playOneValidMove({ touch });
    last = after;
    if (!after.result && !screenshotTaken && after.score > 0) {
      await page.screenshot(shot(touch ? "play-mobile-progress.png" : "play-desktop-progress.png"));
      screenshotTaken = true;
    }
    assert.ok(after.movesLeft <= before.movesLeft - 1 || after.result, "A valid move should spend exactly one move.");
    assert.ok(after.score >= before.score, "Score should never go down.");
  }
  return { snapshot: last, turns: turn };
}

async function installMotionTrace() {
  await page.evaluate(`(() => {
    window.__saladMotion = {
      matchedSeen: false, clearingSeen: false, fallingSeen: false, particlesSeen: false,
      lastMatched: 0, lastClearing: 0, lastFalling: 0, overlay: null
    };
    clearInterval(window.__saladMotionTimer);
    window.__saladMotionTimer = setInterval(() => {
      const trace = window.__saladMotion;
      const now = performance.now();
      const count = (selector) => document.querySelectorAll(selector).length;
      if (count(".tile.is-matched")) { trace.matchedSeen = true; trace.lastMatched = now; }
      if (count(".tile.is-clearing")) { trace.clearingSeen = true; trace.lastClearing = now; }
      if (count(".tile.is-falling")) { trace.fallingSeen = true; trace.lastFalling = now; }
      if (count(".burst-bit")) trace.particlesSeen = true;
      if (!trace.overlay && document.querySelector(".result-overlay")) {
        trace.overlay = {
          now,
          falling: count(".tile.is-falling"),
          clearing: count(".tile.is-clearing"),
          collecting: count(".tile.is-collecting"),
          matched: count(".tile.is-matched")
        };
      }
    }, 12);
  })()`);
}

function takeMotionTrace() {
  return page.evaluate("(() => { clearInterval(window.__saladMotionTimer); return window.__saladMotion; })()");
}

function assertMotionSequence(trace, context) {
  assert.equal(trace.matchedSeen, true, `${context}: matched tiles should have a visible highlighted hold before disappearing.`);
  assert.equal(trace.clearingSeen, true, `${context}: cleared tiles should run the pop animation.`);
  assert.equal(trace.fallingSeen, true, `${context}: refilled and dropped tiles should be marked as falling.`);
  assert.equal(trace.particlesSeen, true, `${context}: clearing should create visible burst particles.`);
  assert.ok(trace.overlay, `${context}: the result overlay should be observed at the end of the level.`);
  assert.deepEqual(
    {
      falling: trace.overlay.falling,
      clearing: trace.overlay.clearing,
      collecting: trace.overlay.collecting,
      matched: trace.overlay.matched,
    },
    { falling: 0, clearing: 0, collecting: 0, matched: 0 },
    `${context}: no result overlay may appear while tiles are still highlighted, clearing, or falling.`,
  );
  const overlayLead = trace.overlay.now - trace.lastFalling;
  assert.ok(
    overlayLead > 140,
    `${context}: the result card should wait for the settle beat after falling (observed lead ${Math.round(overlayLead)}ms).`,
  );
  return overlayLead;
}

async function openTimerSettings() {
  await clickSelector(".timer-settings-btn");
  await page.waitFor("document.querySelector('.settings-overlay.is-visible') !== null", 3000, 40);
  await page.sleep(160);
}

async function submitTimerSettings(enabled, minutes = null) {
  await page.evaluate(`(() => {
    const enabledInput = document.querySelector("#timer-enabled");
    if (enabledInput.checked !== ${enabled ? "true" : "false"}) enabledInput.click();
    const minutesInput = document.querySelector("#timer-minutes");
    if (${minutes === null ? "null" : JSON.stringify(String(minutes))} !== null) {
      minutesInput.value = ${JSON.stringify(minutes === null ? "" : String(minutes))};
      minutesInput.dispatchEvent(new Event("input", { bubbles: true }));
      minutesInput.dispatchEvent(new Event("change", { bubbles: true }));
    }
    document.querySelector("#timer-form").requestSubmit();
  })()`);
  await page.waitFor("document.querySelector('.settings-overlay') === null", 3000, 40);
  await page.sleep(220);
}

function readSavedTimer() {
  return page.evaluate(`(() => {
    const raw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return {
      elapsed: parsed.timerElapsedSeconds,
      limit: parsed.timerLimitSeconds,
      enabled: parsed.timerEnabled
    };
  })()`);
}

function resetTimerForQa() {
  return page.evaluate(`(() => {
    const raw = localStorage.getItem(${JSON.stringify(SAVE_KEY)});
    if (!raw) return;
    const parsed = JSON.parse(raw);
    parsed.timerElapsedSeconds = 0;
    parsed.timerEnabled = true;
    parsed.timerLimitSeconds = 900;
    localStorage.setItem(${JSON.stringify(SAVE_KEY)}, JSON.stringify(parsed));
  })()`);
}

const clockSeconds = (text) => {
  const [minutes, seconds] = String(text).split(":").map(Number);
  return minutes * 60 + seconds;
};

try {
  // -----------------------------------------------------------------------
  // Desktop: fresh home
  // -----------------------------------------------------------------------
  await freshStart();
  let home = await snapshot();
  assert.equal(home.view, "home");
  assert.equal(home.tiles.length, 0);
  assert.equal(home.completed.length, 0);
  assert.equal(home.openLevels.length, 1);
  assert.equal(home.locked, 23);
  assert.equal(home.pageTitle, "Vegetable Salad");
  assert.ok(home.heading.includes("Vegetable") && home.heading.includes("Salad"));
  assert.equal(home.versionText, "v1.2.1");
  assert.equal(home.developerText, "by Jian Zheng");
  assert.equal(home.timerSummary, "15:00");
  assert.ok(home.viewport.sw <= home.viewport.w, "Home should not scroll horizontally.");
  await page.screenshot(shot("home-desktop.png"));
  record("Fresh desktop home renders with one unlocked level", "version v1.2.1 visible, byline by Jian Zheng, timer default 15:00, 23 levels locked");

  // Unlock-all is a home-only switch. It opens every level, survives a reload,
  // and restores the normal progression locks when switched off again.
  assert.equal(home.unlockChecked, "false");
  await clickSelector('[data-action="toggle-unlock-all"]');
  await page.sleep(220);
  let unlockedHome = await snapshot();
  assert.equal(unlockedHome.unlockChecked, "true");
  assert.equal(unlockedHome.locked, 0);
  assert.equal(unlockedHome.openLevels.length, 24);
  assert.equal(unlockedHome.save.unlockAll, true);
  assert.equal(await page.evaluate("document.querySelector('.level-btn[data-level=\"24\"]').disabled"), false);
  await clickSelector('.level-btn[data-level="24"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(220);
  const level24 = await snapshot();
  assert.equal(level24.levelHeading, "Dress & gather");
  assert.match(level24.timerText ?? "", /^(15:00|14:5[0-9])$/, "The level timer should start at 15:00.");
  await clickSelector(".back-btn");
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.reload();
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(280);
  const persistedUnlock = await snapshot();
  assert.equal(persistedUnlock.unlockChecked, "true");
  assert.equal(persistedUnlock.locked, 0);
  assert.equal(persistedUnlock.save.unlockAll, true);
  await clickSelector('[data-action="toggle-unlock-all"]');
  await page.sleep(220);
  const relockedHome = await snapshot();
  assert.equal(relockedHome.unlockChecked, "false");
  assert.equal(relockedHome.locked, 23);
  assert.equal(relockedHome.save.unlockAll, false);
  record(
    "Home unlock-all switch opens every level until switched off",
    "24 levels available, level 24 opens, reload keeps the switch on, off restores 23 locks",
  );

  // Sound toggle persists only a preference.
  await clickSelector(".sound-toggle");
  let afterToggle = await snapshot();
  assert.equal(afterToggle.soundPressed, "true");
  assert.equal(afterToggle.save.muted, true);
  await clickSelector(".sound-toggle");
  afterToggle = await snapshot();
  assert.equal(afterToggle.soundPressed, "false");
  assert.equal(afterToggle.save.muted, false);
  record("Sound toggle updates the button, preference, and saved state");

  // -----------------------------------------------------------------------
  // Break timer: customization, accumulation across levels/home, off switch
  // -----------------------------------------------------------------------
  await openTimerSettings();
  const timerDialog = await page.evaluate(`(() => ({
    enabled: document.querySelector("#timer-enabled").checked,
    minutes: document.querySelector("#timer-minutes").value,
    title: document.querySelector("#timer-settings-title")?.textContent ?? ""
  }))()`);
  assert.equal(timerDialog.enabled, true);
  assert.equal(timerDialog.minutes, "15");
  assert.match(timerDialog.title, /Break reminder timer/i);
  await page.screenshot(shot("timer-settings.png"));
  await submitTimerSettings(true, 2);
  const customTimerHome = await snapshot();
  assert.equal(customTimerHome.timerSummary, "02:00");
  assert.equal(customTimerHome.settingsOpen, false);
  let savedTimer = await readSavedTimer();
  assert.deepEqual(savedTimer, { elapsed: 0, limit: 120, enabled: true });

  await clickSelector('.level-btn[data-level="1"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(180);
  const timedLevelA = await snapshot();
  assert.equal(timedLevelA.timerVisible, true);
  assert.match(timedLevelA.timerText ?? "", /^(02:00|01:5[0-9])$/);
  await page.sleep(1500);
  const elapsedWhilePlaying = (await readSavedTimer()).elapsed;
  assert.ok(elapsedWhilePlaying >= 1, "The timer should accumulate while a level is open.");
  await clickSelector(".back-btn");
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  const elapsedAtHome = (await readSavedTimer()).elapsed;
  assert.ok(elapsedAtHome >= elapsedWhilePlaying);
  await page.sleep(1300);
  const elapsedAfterHomeWait = (await readSavedTimer()).elapsed;
  assert.equal(elapsedAfterHomeWait, elapsedAtHome, "Time spent on home should not count.");
  await clickSelector('.level-btn[data-level="1"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(280);
  const timedLevelB = await snapshot();
  const resumedSeconds = clockSeconds(timedLevelB.timerText);
  assert.ok(resumedSeconds < 120, "Starting another level must not reset the timer.");
  assert.ok(resumedSeconds >= 112, `Expected the timer near two minutes less elapsed time, got ${timedLevelB.timerText}.`);
  record(
    "Break timer is customizable and accumulates across home and new levels",
    `set to 02:00; elapsed ${elapsedAtHome}s before home, paused on home, resumed at ${timedLevelB.timerText}`,
  );
  await clickSelector(".back-btn");
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");

  await openTimerSettings();
  await submitTimerSettings(false);
  const offHome = await snapshot();
  assert.equal(offHome.timerSummary, "Off");
  assert.equal(offHome.settingsOpen, false);
  savedTimer = await readSavedTimer();
  assert.equal(savedTimer.enabled, false);
  assert.equal(savedTimer.elapsed, 0);
  await clickSelector('.level-btn[data-level="1"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(220);
  const offPlay = await snapshot();
  assert.equal(offPlay.timerVisible, false, "The countdown chip should be hidden while the timer is off.");
  assert.equal(offPlay.versionText, "v1.2.1");
  await clickSelector(".back-btn");
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");

  await openTimerSettings();
  const offDialog = await page.evaluate(`(() => ({
    checked: document.querySelector("#timer-enabled").checked,
    minutesDisabled: document.querySelector("#timer-minutes").disabled
  }))()`);
  assert.equal(offDialog.checked, false);
  assert.equal(offDialog.minutesDisabled, true);
  await submitTimerSettings(true, 15);
  const restoredHome = await snapshot();
  assert.equal(restoredHome.timerSummary, "15:00");
  assert.equal(restoredHome.settingsOpen, false);
  savedTimer = await readSavedTimer();
  assert.deepEqual(savedTimer, { elapsed: 0, limit: 900, enabled: true });
  record(
    "Break timer can be switched off and restored",
    "switching it off hides the countdown and skips counting; restored to 15:00",
  );

  // -----------------------------------------------------------------------
  // Desktop: level 1, real pointer play to a win
  // -----------------------------------------------------------------------
  await clickSelector('.level-btn[data-level="1"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(250);
  let play = await snapshot();
  assert.equal(play.view, "play");
  assert.equal(play.levelHeading, "Fresh score");
  assert.equal(play.developerText, null, "The developer byline belongs on the home screen only.");
  assert.equal(play.movesLeft, 20);
  assert.equal(play.tiles.length, 64);
  assert.equal(play.tiles.filter((tile) => tile.label === "Mushroom").length, 0);
  assert.ok(play.boardRect.x >= 0 && play.boardRect.x + play.boardRect.w <= play.viewport.w);
  assert.match(play.timerText ?? "", /^(15:00|14:5[0-9])$/, "The default level timer should show 15:00.");
  await page.screenshot(shot("play-desktop.png"));

  // Measure the rendered glyphs, not the clamped inline box. The old check
  // read the element's 109px layout width while "123.5M" was painting 122px.
  // Exercise the HUD and goal counter at desktop and phone widths.
  const scoreFitChecks = [];
  for (const [width, height] of [
    [1440, 1000],
    [390, 844],
    [360, 740],
    [320, 700],
  ]) {
    await page.viewport(width, height);
    await page.sleep(180);
    scoreFitChecks.push(
      await page.evaluate(`(async () => {
        const { fitNumberText } = await import("./src/ui/format.js");
        const values = [999999, 123456789, 987654321098, 999999999999999, 1e18, 1e21, 1e30];
        const value = document.querySelector(".hud-score .hud-value");
        const card = value.closest(".hud-card");
        const cardStyle = getComputedStyle(card);
        const cardRect = card.getBoundingClientRect();
        const cardInner = {
          left: cardRect.left + (parseFloat(cardStyle.borderLeftWidth) || 0) + (parseFloat(cardStyle.paddingLeft) || 0),
          right: cardRect.right - (parseFloat(cardStyle.borderRightWidth) || 0) - (parseFloat(cardStyle.paddingRight) || 0)
        };
        const current = document.querySelector('[data-goal-current="score"]');
        const row = current.closest(".goal-name-row");
        const name = row.querySelector(".goal-name");
        const suffix = current.closest(".goal-value").querySelector(".goal-of");
        const rowStyle = getComputedStyle(row);
        const rowRect = row.getBoundingClientRect();
        const rowRight = rowRect.right - (parseFloat(rowStyle.borderRightWidth) || 0) - (parseFloat(rowStyle.paddingRight) || 0);
        const glyphOf = (element) => {
          const range = document.createRange();
          range.selectNodeContents(element);
          return range.getBoundingClientRect();
        };
        const rows = [];
        for (const n of values) {
          fitNumberText(value, n);
          fitNumberText(current, n);
          const glyph = glyphOf(value);
          const currentGlyph = glyphOf(current);
          const suffixRect = suffix.getBoundingClientRect();
          rows.push({
            n,
            text: value.textContent,
            title: value.title,
            cls: value.className,
            fontSize: parseFloat(getComputedStyle(value).fontSize),
            glyphWidth: Math.round(glyph.width * 100) / 100,
            fits: glyph.left >= cardInner.left - 0.5 && glyph.right <= cardInner.right + 0.5,
            goalFits: currentGlyph.left >= rowRect.left - 0.5 && currentGlyph.right <= suffixRect.left + 1 && suffixRect.right <= rowRight + 0.5
          });
        }
        fitNumberText(value, 0);
        fitNumberText(current, 0);
        return {
          viewport: [innerWidth, innerHeight],
          cardWidth: Math.round(cardInner.right - cardInner.left),
          pageOverflow: document.documentElement.scrollWidth > innerWidth,
          rows
        };
      })()`),
    );
  }
  await page.viewport(1440, 1000);
  await page.sleep(250);
  for (const check of scoreFitChecks) {
    const width = check.viewport[0];
    assert.equal(check.pageOverflow, false, `No horizontal overflow at ${width}px.`);
    assert.equal(check.rows[0].text, "999,999");
    assert.equal(check.rows[0].title, "999,999");
    assert.match(check.rows[0].cls, /is-long/);
    const compactM = check.rows.find((row) => row.n === 123456789);
    assert.equal(compactM.text, "123.5M");
    assert.equal(compactM.title, "123,456,789");
    const compactB = check.rows.find((row) => row.n === 987654321098);
    assert.equal(compactB.text, "987.7B");
    assert.ok(
      check.rows.every((row) => row.fits),
      `Every rendered HUD score must fit its ${check.cardWidth}px card at ${width}px: ${JSON.stringify(check.rows.filter((row) => !row.fits))}`,
    );
    assert.ok(
      check.rows.every((row) => row.goalFits),
      `Every goal counter must fit its row at ${width}px: ${JSON.stringify(check.rows.filter((row) => !row.goalFits))}`,
    );
  }
  const desktopCompactM = scoreFitChecks[0].rows.find((row) => row.n === 123456789);
  assert.ok(desktopCompactM.fontSize < 39, "123.5M must shrink below its 39px base at desktop width.");
  record(
    "Rendered scores fit the HUD and goal row at desktop and phone widths",
    `123.5M paints ${desktopCompactM.glyphWidth}px at ${desktopCompactM.fontSize}px in a ${scoreFitChecks[0].cardWidth}px card; ${scoreFitChecks.length} widths × 7 values pass`,
  );

  // Sample the animation state every few frames so the test can verify the
  // real sequence: highlight → clear → particles/fall → settle → result.
  await installMotionTrace();

  const move1 = await playOneValidMove();
  assert.ok(move1.after.movesLeft === 19 || move1.after.result, "First real move should spend one move.");
  assert.ok(move1.after.score > 0, "First real move should add score.");
  if (!move1.after.result) await page.screenshot(shot("play-desktop-first-move.png"));
  record(
    "Valid pointer swap reaches the engine and updates the board",
    `moves ${play.movesLeft} → ${move1.after.movesLeft}, score ${move1.before.score} → ${move1.after.score}`,
  );

  // A clearly invalid swap costs nothing.
  const stable = await snapshot();
  const invalidPair = rankPairs(stable.tiles).find((pair) => !pair.likely) ?? { a: { r: 0, c: 0 }, b: { r: 0, c: 1 } };
  const afterInvalid = await attemptDesktop(invalidPair.a, invalidPair.b);
  assert.equal(afterInvalid.movesLeft, stable.movesLeft, "Invalid swap should not consume a move.");
  assert.equal(afterInvalid.score, stable.score, "Invalid swap should not change score.");
  record("Invalid adjacent swap bounces back without spending a move");

  // Dragging nudges the grabbed tile toward the pointer but caps the lean so
  // it never chases the cursor across the board. The neighbor gets a hint.
  const dragBefore = await snapshot();
  const dragPair = rankPairs(dragBefore.tiles).find((pair) => pair.likely);
  assert.ok(dragPair, "Expected a legal candidate pair to exercise dragging.");
  const dragStart = tileCenter(dragBefore.boardRect, dragPair.a);
  const dragEnd = tileCenter(dragBefore.boardRect, dragPair.b);
  const fullDx = dragEnd.x - dragStart.x;
  const fullDy = dragEnd.y - dragStart.y;
  const readDragState = () =>
    page.evaluate(`(() => {
      const dragged = document.querySelector(".tile.is-dragging");
      const target = document.querySelector(".drag-target");
      const board = document.querySelector(".board");
      if (!dragged || !target || !board) return null;
      return {
        label: dragged.getAttribute("aria-label"),
        dx: parseFloat(dragged.style.getPropertyValue("--drag-x")) || 0,
        dy: parseFloat(dragged.style.getPropertyValue("--drag-y")) || 0,
        targetVisible: target.classList.contains("is-visible"),
        targetR: Number(target.style.getPropertyValue("--r")),
        targetC: Number(target.style.getPropertyValue("--c")),
        cell: board.getBoundingClientRect().width / 8
      };
    })()`);

  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: dragStart.x, y: dragStart.y });
  await page.send("Input.dispatchMouseEvent", {
    type: "mousePressed",
    x: dragStart.x,
    y: dragStart.y,
    button: "left",
    buttons: 1,
    clickCount: 1,
  });
  await page.sleep(35);
  for (const ratio of [0.12, 0.22, 0.32]) {
    await page.send("Input.dispatchMouseEvent", {
      type: "mouseMoved",
      x: dragStart.x + fullDx * ratio,
      y: dragStart.y + fullDy * ratio,
      button: "left",
      buttons: 1,
    });
    await page.sleep(30);
  }
  await page.sleep(70);
  const dragNear = await readDragState();
  assert.ok(dragNear, "Dragging should give the grabbed tile the .is-dragging state.");
  const nearMagnitude = Math.hypot(dragNear.dx, dragNear.dy);
  assert.ok(nearMagnitude > 4, "The dragged tile should visibly lean toward the pointer.");
  assert.equal(dragNear.targetVisible, true, "Dragging toward a neighboring vegetable should mark that cell.");
  assert.equal(dragNear.targetR, dragPair.b.r);
  assert.equal(dragNear.targetC, dragPair.b.c);

  let dragFarPoint = { x: dragStart.x, y: dragStart.y };
  for (const ratio of [0.55, 0.72, 0.9]) {
    dragFarPoint = { x: dragStart.x + fullDx * ratio, y: dragStart.y + fullDy * ratio };
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: dragFarPoint.x, y: dragFarPoint.y, buttons: 1 });
    await page.sleep(28);
  }
  await page.sleep(75);
  const dragFar = await readDragState();
  assert.ok(dragFar, "The tile should remain marked while the drag is held.");
  const farMagnitude = Math.hypot(dragFar.dx, dragFar.dy);
  assert.ok(farMagnitude <= dragFar.cell * 0.35 + 0.2, "Follow must be capped at about a third of a cell.");
  assert.ok(farMagnitude > nearMagnitude, "The tile should continue leaning a little as the pointer moves farther.");
  assert.ok(farMagnitude < dragFar.cell * 0.45, "The tile must not follow the pointer all the way into the neighbor.");
  assert.equal(dragFar.targetVisible, true);
  await page.screenshot(shot("play-drag-desktop.png"));
  await page.send("Input.dispatchMouseEvent", {
    type: "mouseReleased",
    x: dragFarPoint.x,
    y: dragFarPoint.y,
    button: "left",
    buttons: 0,
    clickCount: 1,
  });
  await waitForTurnStart();
  await waitForTurnEnd();
  const afterDrag = await snapshot();
  assert.ok(
    afterDrag.result || afterDrag.movesLeft === dragBefore.movesLeft - 1,
    "Releasing a drag toward a valid neighbor should play the swap.",
  );
  record(
    "Dragged vegetable leans toward the pointer, stops at a small cap, and highlights its neighbor",
    `offset ${nearMagnitude.toFixed(1)}px near → ${farMagnitude.toFixed(1)}px far, capped under ${(dragFar.cell * 0.35 + 0.2).toFixed(1)}px of a ${dragFar.cell.toFixed(1)}px cell`,
  );

  // Finish the level using real pointer input.
  const finished = await driveToResult();
  const win = finished.snapshot;
  assert.ok(win.result, "Level 1 should finish after enough valid moves.");
  assert.equal(win.result.title, "Level complete");
  assert.ok(win.result.buttons.includes("Next level"));
  assert.ok(win.result.buttons.includes("Replay"));
  assert.ok(win.result.buttons.includes("Levels"));
  assert.deepEqual(win.save?.completed, [1]);
  assert.equal(win.save?.muted, false);
  assert.ok(!("timestamp" in win.save) && !("streak" in win.save), "The save should not contain engagement timestamps or streaks.");
  await page.sleep(450);
  await page.screenshot(shot("result-desktop.png"));
  record("Playing level 1 to completion shows the result dialog", `${finished.turns} valid pointer moves after warm-up, result score ${win.result.score}`);

  // The result card is a different, narrower score container. Exercise its
  // real fitting path at desktop and phone widths, then restore the real score.
  const resultFitChecks = [];
  for (const [width, height] of [
    [1440, 1000],
    [390, 844],
  ]) {
    await page.viewport(width, height);
    await page.sleep(240);
    resultFitChecks.push(
      await page.evaluate(`(async () => {
        const { fitNumberText } = await import("./src/ui/format.js");
        const strong = document.querySelector(".result-score strong");
        const box = strong.closest(".result-score");
        const card = box.closest(".result-card");
        const originalValue = Number(strong.title.replaceAll(",", ""));
        const rows = [];
        for (const n of [999999, 123456789, 987654321098, 1e18, 1e21, 1e30]) {
          fitNumberText(strong, n);
          const range = document.createRange();
          range.selectNodeContents(strong);
          const glyph = range.getBoundingClientRect();
          const boxStyle = getComputedStyle(box);
          const boxRect = box.getBoundingClientRect();
          const boxInner = {
            left: boxRect.left + (parseFloat(boxStyle.borderLeftWidth) || 0) + (parseFloat(boxStyle.paddingLeft) || 0),
            right: boxRect.right - (parseFloat(boxStyle.borderRightWidth) || 0) - (parseFloat(boxStyle.paddingRight) || 0)
          };
          const cardStyle = getComputedStyle(card);
          const cardRect = card.getBoundingClientRect();
          const cardInner = {
            left: cardRect.left + (parseFloat(cardStyle.borderLeftWidth) || 0) + (parseFloat(cardStyle.paddingLeft) || 0),
            right: cardRect.right - (parseFloat(cardStyle.borderRightWidth) || 0) - (parseFloat(cardStyle.paddingRight) || 0)
          };
          rows.push({
            n,
            text: strong.textContent,
            title: strong.title,
            fontSize: parseFloat(getComputedStyle(strong).fontSize),
            glyphWidth: Math.round(glyph.width * 100) / 100,
            fitsBox: glyph.left >= boxInner.left - 0.5 && glyph.right <= boxInner.right + 0.5,
            boxFitsCard: boxRect.left >= cardInner.left - 0.5 && boxRect.right <= cardInner.right + 0.5
          });
        }
        fitNumberText(strong, originalValue);
        return {
          viewport: [innerWidth, innerHeight],
          restoredText: strong.textContent,
          restoredTitle: strong.title,
          overlayFits: document.querySelector(".result-overlay").scrollWidth <= document.querySelector(".result-overlay").clientWidth + 1,
          rows
        };
      })()`),
    );
  }
  await page.viewport(1440, 1000);
  await page.sleep(240);
  for (const check of resultFitChecks) {
    const width = check.viewport[0];
    assert.equal(check.restoredText, win.result.score);
    assert.equal(check.restoredTitle, win.result.score);
    assert.equal(check.overlayFits, true, `The result dialog must not overflow at ${width}px.`);
    assert.ok(
      check.rows.every((row) => row.fitsBox && row.boxFitsCard),
      `Every result score must fit inside its card at ${width}px: ${JSON.stringify(check.rows.filter((row) => !row.fitsBox || !row.boxFitsCard))}`,
    );
  }
  record(
    "Result-card scores fit at desktop and phone widths",
    `6 values tested at ${resultFitChecks.map((check) => `${check.viewport[0]}px`).join(" and ")}; real result score restored`,
  );

  const motionTrace = await takeMotionTrace();
  const overlayLead = assertMotionSequence(motionTrace, "Normal motion");
  record(
    "Match hold, burst bits, fall animation, and delayed result are all observable",
    `highlight → clear → particles/fall → result; result appeared ${Math.round(overlayLead)}ms after the last falling frame`,
  );

  // Reload verifies local persistence and return to level picker.
  await page.reload();
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(300);
  let homeAfterWin = await snapshot();
  assert.equal(homeAfterWin.view, "home");
  assert.deepEqual(homeAfterWin.completed, [1]);
  assert.deepEqual(homeAfterWin.openLevels, [1, 2]);
  assert.equal(homeAfterWin.locked, 22);
  assert.match(homeAfterWin.progressText, /1\s*\/\s*24 complete/i);
  assert.equal(homeAfterWin.save.version, 1);
  assert.deepEqual(homeAfterWin.save.completed, [1]);
  assert.equal(homeAfterWin.save.muted, false);
  assert.equal(homeAfterWin.save.unlockAll, false);
  assert.equal(homeAfterWin.save.timerEnabled, true);
  assert.equal(homeAfterWin.save.timerLimitSeconds, 900);
  assert.ok(Number.isInteger(homeAfterWin.save.timerElapsedSeconds) && homeAfterWin.save.timerElapsedSeconds >= 0);
  await page.screenshot(shot("home-progress-desktop.png"));
  record("Reload preserves completion and unlocks the next level", `completed [1], open [1,2], progress "${homeAfterWin.progressText}"`);

  // -----------------------------------------------------------------------
  // A real pointer swap that completes only a 2x2 square must be accepted.
  // Level 1 starts clean, so retry fresh boards until this move exists.
  // -----------------------------------------------------------------------
  let squarePair = null;
  let squareAttempts = 0;
  while (!squarePair && squareAttempts < 12) {
    squareAttempts += 1;
    await clickSelector('.level-btn[data-level="1"]');
    await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
    await page.sleep(240);
    squarePair = findSquareOnlyPair((await snapshot()).tiles);
    if (!squarePair) {
      await clickSelector(".back-btn");
      await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
      await page.sleep(140);
    }
  }
  assert.ok(squarePair, "Expected a generated level 1 board containing a 2x2-only swap.");
  await page.evaluate(`(() => {
    window.__qaSawSnapPea = false;
    const mark = () => {
      if (document.querySelector(".tile.special-fish")) window.__qaSawSnapPea = true;
    };
    window.__qaFishObserver?.disconnect();
    window.__qaFishObserver = new MutationObserver(mark);
    window.__qaFishObserver.observe(document.querySelector(".board"), {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"]
    });
    mark();
  })()`);
  const beforeSquare = await snapshot();
  const afterSquare = await attemptDesktop(squarePair.a, squarePair.b);
  const sawSnapPea = await page.evaluate("Boolean(window.__qaSawSnapPea)");
  await page.evaluate("window.__qaFishObserver?.disconnect()");
  assert.equal(afterSquare.busy, false);
  assert.equal(afterSquare.movesLeft, beforeSquare.movesLeft - 1, "A 2x2-only swap should spend one move.");
  assert.ok(afterSquare.score > beforeSquare.score, "A 2x2-only swap should add score.");
  assert.equal(sawSnapPea, true, "The swap should visibly create a Snap Pea tile.");
  if (afterSquare.tiles.some((tile) => tile.label.includes("Snap Pea"))) {
    await page.screenshot(shot("snap-pea-swap-desktop.png"));
  }
  record(
    "A pointer swap that completes only a 2x2 square is accepted and creates a Snap Pea",
    `board attempt ${squareAttempts}, swap (${squarePair.a.r},${squarePair.a.c}) ↔ (${squarePair.b.r},${squarePair.b.c}); moves ${beforeSquare.movesLeft} → ${afterSquare.movesLeft}, score ${beforeSquare.score} → ${afterSquare.score}`,
  );
  await clickSelector(".back-btn");
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(160);

  // Next level from the result flow.
  await clickSelector('.level-btn[data-level="2"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(250);
  let level2 = await snapshot();
  assert.equal(level2.pageTitle, "Level 2 · Vegetable Salad");
  assert.equal(level2.movesLeft, 22);
  // Back to home through the top bar.
  await clickSelector(".back-btn");
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  record("Level picker launches level 2, and Back returns to the picker");

  // -----------------------------------------------------------------------
  // Desktop: keyboard selection and swap
  // -----------------------------------------------------------------------
  await clickSelector('.level-btn[data-level="2"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(200);
  await page.evaluate("document.querySelector('.board').focus()");
  await page.key("ArrowRight");
  await page.sleep(120);
  assert.equal(await page.evaluate("document.querySelector('.board').classList.contains('is-keyboard')"), true);
  await page.key("Enter");
  await page.sleep(120);
  let keyboard = await snapshot();
  let selected = keyboard.selected;
  if (!selected.length) {
    // If the cursor happened to land on a wrapped/blocked cell, move once and try again.
    await page.key("ArrowDown");
    await page.key("Enter");
    await page.sleep(120);
    keyboard = await snapshot();
    selected = keyboard.selected;
  }
  assert.equal(selected.length, 1, "Enter on a keyboard cursor over a tile should select it.");
  const selectedCell = selected[0];
  const directionKey = selectedCell.c < 7 ? "ArrowRight" : "ArrowLeft";
  await page.key(directionKey);
  await page.sleep(100);
  const boardHelp = await page.evaluate("document.querySelector('#board-help').textContent");
  assert.match(boardHelp, /Arrow keys move the cursor/);
  await page.key("Enter");
  await waitForTurnStart();
  await waitForTurnEnd();
  const afterKeyboard = await snapshot();
  assert.ok(afterKeyboard.movesLeft <= 22 && afterKeyboard.score >= 0);
  record("Keyboard cursor, selection, and swap path work", `selected (${selectedCell.r},${selectedCell.c}), moves left ${afterKeyboard.movesLeft}`);
  await page.key("Escape");
  await clickSelector(".back-btn");
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");

  // -----------------------------------------------------------------------
  // Desktop: dressing/wrap and mushroom artwork states
  // -----------------------------------------------------------------------
  await seedProgress([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  await clickSelector('.level-btn[data-level="11"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(250);
  let mushrooms = await snapshot();
  assert.equal(mushrooms.levelHeading, "Picnic pickup");
  assert.equal(mushrooms.tiles.filter((tile) => tile.label === "Mushroom").length, 2);
  await page.screenshot(shot("play-mushrooms-desktop.png"));
  record("Mushroom level renders both ingredients with their own goal counter");
  await clickSelector(".back-btn");
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");

  await seedProgress([1, 2, 3, 4, 5, 6, 7, 8, 9]);
  await clickSelector('.level-btn[data-level="10"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(300);
  let dressed = await snapshot();
  assert.equal(dressed.levelHeading, "Dress the bowl");
  assert.equal(dressed.dressingOverlays, 8);
  assert.equal(dressed.wrapOverlays, 4);
  assert.ok(dressed.tiles.length === 60, "Four wrapped cells should leave 60 vegetables.");
  await page.screenshot(shot("play-level10.png"));
  record("Dressing tiles and Lettuce Wraps render as distinct layers", "8 dressing overlays, 4 wraps, 60 vegetables");

  // Keep playing with real pointer events until a dressing or wrap layer is
  // visibly cleared, then verify the HUD and overlays agree.
  let dressingFeedback = false;
  for (let turn = 0; turn < 14; turn += 1) {
    const current = await snapshot();
    if (current.result) break;
    const { after } = await playOneValidMove({ ranker: rankDressingPairs });
    const layersLeft = after.dressingCells.reduce((sum, cell) => sum + cell.layers, 0);
    const wrapsLeft = after.wrapCells.reduce((sum, cell) => sum + cell.layers, 0);
    const dressingGoal = after.goalCurrent.find((goal) => goal.goal === "dressing");
    assert.ok(dressingGoal, "Dressing goal counter should remain visible.");
    assert.equal(dressingGoal.value, 8 - layersLeft, "HUD dressing count should match visible dressing layers.");
    assert.ok(layersLeft <= 8 && wrapsLeft <= 4, "Layers should only decrease.");
    if (layersLeft < 8 || wrapsLeft < 4) {
      dressingFeedback = true;
      await page.sleep(350);
      await page.screenshot(shot("play-dressing-progress.png"));
      record(
        "A real move clears dressing/wrap layers and updates the HUD",
        `${turn + 1} valid move(s); dressing layers left ${layersLeft}, wrap layers left ${wrapsLeft}`,
      );
      break;
    }
  }
  assert.ok(dressingFeedback, "Expected a dressing or wrap layer to clear during the level 10 sample.");

  // -----------------------------------------------------------------------
  // Desktop: play a special-heavy level and capture any created special
  // -----------------------------------------------------------------------
  await seedProgress([1, 2, 3, 4, 5, 6, 7]);
  await clickSelector('.level-btn[data-level="8"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(250);
  let specialsCaptured = false;
  for (let turn = 0; turn < 12; turn += 1) {
    const before = await snapshot();
    if (before.result) break;
    const { after } = await playOneValidMove();
    const specials = after.tiles.filter(isSpecialTile);
    if (specials.length > 0) {
      await page.screenshot(shot("play-special-desktop.png"));
      specialsCaptured = true;
      record("A created special candy renders with its own artwork", specials.map((tile) => tile.label).join(" | "));
      break;
    }
  }
  if (!specialsCaptured) console.log("NOTE  No special appeared during the short level 8 sample; special visuals are covered by engine tests.");
  await clickSelector(".back-btn").catch(() => {});
  await page.sleep(200);

  // -----------------------------------------------------------------------
  // Mobile: home, gameplay, swipe and tap input
  // -----------------------------------------------------------------------
  await seedProgress([1, 2]);
  await page.viewport(390, 844, { mobile: true, touch: true });
  await page.reload();
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(350);
  let mobileHome = await snapshot();
  assert.equal(mobileHome.view, "home");
  assert.ok(mobileHome.viewport.sw <= mobileHome.viewport.w, "Mobile home must not scroll horizontally.");
  assert.equal(mobileHome.completed.length, 2);
  assert.equal(mobileHome.developerText, "by Jian Zheng");
  await page.screenshot(shot("home-mobile-top.png"));
  await page.evaluate("document.querySelector('.levels-panel').scrollIntoView({block:'start'})");
  await page.sleep(220);
  await page.screenshot(shot("home-mobile-levels.png"));
  record("Mobile home fits 390px without horizontal scrolling", `viewport ${mobileHome.viewport.w}×${mobileHome.viewport.h}, content height ${mobileHome.viewport.sh}`);
  record("Developer byline appears on desktop and mobile home", `"${home.developerText}" at 1440px and "${mobileHome.developerText}" at 390px`);

  // Start level 2 through a touch tap.
  const mobileLevelPoint = await centerOf('.level-btn[data-level="2"]');
  await page.touchTap(mobileLevelPoint.x, mobileLevelPoint.y);
  await page.waitFor("document.querySelector('.board') && document.querySelector('.board').getAttribute('aria-busy') === 'false'");
  await page.sleep(350);
  let mobilePlay = await snapshot();
  assert.equal(mobilePlay.pageTitle, "Level 2 · Vegetable Salad");
  assert.ok(mobilePlay.viewport.sw <= mobilePlay.viewport.w, "Mobile play must not scroll horizontally.");
  assert.ok(mobilePlay.boardRect.x >= 0 && mobilePlay.boardRect.x + mobilePlay.boardRect.w <= mobilePlay.viewport.w);
  await page.screenshot(shot("play-mobile.png"));
  record("Touch tap on a level button launches gameplay on mobile", "board fits inside 390px viewport");

  // First valid mobile move via a tactile swipe.
  const swipeMove = await playOneValidMove({ touch: true, touchMode: "swipe" });
  assert.ok(swipeMove.after.result || swipeMove.after.movesLeft === mobilePlay.movesLeft - 1 || swipeMove.after.movesLeft <= mobilePlay.movesLeft - 1);
  await page.screenshot(shot("play-mobile-progress.png"));
  record("Touch swipe makes a valid board move", `moves ${mobilePlay.movesLeft} → ${swipeMove.after.movesLeft}, score ${swipeMove.after.score}`);

  // If the level is still running, make one valid tap-tap move too.
  if (!(await snapshot()).result) {
    const tapMove = await playOneValidMove({ touch: "tap" });
    assert.ok(tapMove.after.score >= swipeMove.after.score);
    record("Two touch taps make another valid board move", `moves left ${tapMove.after.movesLeft}`);
  }

  // A narrower phone still gets a usable board and no sideways scrolling.
  await page.viewport(360, 740, { mobile: true, touch: true });
  await page.reload();
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(300);
  const smallHome = await snapshot();
  assert.ok(smallHome.viewport.sw <= smallHome.viewport.w, "The 360px home should not scroll horizontally.");
  await page.screenshot(shot("home-mobile-360.png"));
  const smallLevelPoint = await centerOf('.level-btn[data-level="3"]');
  await page.touchTap(smallLevelPoint.x, smallLevelPoint.y);
  await page.waitFor("document.querySelector('.board') && document.querySelector('.board').getAttribute('aria-busy') === 'false'");
  await page.sleep(300);
  const smallPlay = await snapshot();
  assert.equal(smallPlay.levelHeading, "Fresh score");
  assert.ok(smallPlay.viewport.sw <= smallPlay.viewport.w, "The 360px board view should not scroll horizontally.");
  assert.ok(smallPlay.boardRect.x >= 0 && smallPlay.boardRect.x + smallPlay.boardRect.w <= smallPlay.viewport.w);
  await page.screenshot(shot("play-mobile-360.png"));
  record("360px phone width remains usable with no horizontal overflow", `board width ${Math.round(smallPlay.boardRect.w)}px inside 360px viewport`);

  // -----------------------------------------------------------------------
  // Reduced-motion mode
  // -----------------------------------------------------------------------
  await page.setMotionPreference("reduce");
  await page.viewport(1440, 1000);
  await page.reload();
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(250);
  const reducedInfo = await page.evaluate(`(() => {
    const bob = document.querySelector('.float-bob');
    return { matches: matchMedia('(prefers-reduced-motion: reduce)').matches, animation: bob ? getComputedStyle(bob).animationName : null };
  })()`);
  assert.equal(reducedInfo.matches, true);
  assert.equal(reducedInfo.animation, "none");
  record("Reduced-motion preference disables decorative animation");

  // The user's Windows setting can report reduce-motion. Core gameplay
  // feedback must remain visible in that mode, not be silently skipped.
  await clickSelector('.level-btn[data-level="1"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(220);
  await installMotionTrace();
  const reducedFinish = await driveToResult();
  assert.ok(reducedFinish.snapshot.result, "Level 1 should still finish with reduced motion active.");
  const reducedTrace = await takeMotionTrace();
  const reducedLead = assertMotionSequence(reducedTrace, "Reduced motion");
  await page.screenshot(shot("result-reduced-motion.png"));
  record(
    "Gameplay feedback remains visible with reduced motion active",
    `highlight, burst bits, falling, and delayed result still observed; result appeared ${Math.round(reducedLead)}ms after the last falling frame`,
  );

  // -----------------------------------------------------------------------
  // Gentle timer: shortened to four seconds for QA
  // -----------------------------------------------------------------------
  await resetTimerForQa();
  await page.navigate(`${baseUrl}?timerSeconds=4&idleSeconds=60`);
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(250);
  await clickSelector('.level-btn[data-level="1"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(180);
  const timedStart = await snapshot();
  assert.match(timedStart.timerText ?? "", /^00:0[1-4]$/, "The QA timer should start near 00:04.");
  assert.equal(timedStart.reminderOpen, false);
  const movesBeforeReminder = timedStart.movesLeft;
  await page.waitFor("document.querySelector('.reminder-overlay.is-visible') !== null", 7000, 60);
  await page.sleep(300);
  const reminderState = await snapshot();
  assert.equal(reminderState.reminderOpen, true);
  assert.equal(reminderState.result, null, "The timer reminder must not end the level.");
  assert.equal(reminderState.movesLeft, movesBeforeReminder);
  assert.equal(reminderState.timerText, "00:00");
  assert.match(reminderState.timerClass, /is-expired/);
  const reminderCopy = await page.evaluate(`(() => {
    const overlay = document.querySelector(".reminder-overlay");
    return {
      title: overlay.querySelector("h2")?.textContent ?? "",
      message: document.querySelector("#reminder-message")?.textContent ?? "",
      buttons: [...overlay.querySelectorAll("button")].map((button) => button.textContent.trim())
    };
  })()`);
  assert.match(reminderCopy.title, /Time's up/i);
  assert.match(reminderCopy.message, /finish this level/i);
  assert.match(reminderCopy.message, /break/i);
  assert.ok(reminderCopy.buttons.includes("Finish this level"));
  await page.screenshot(shot("timer-reminder.png"));
  record(
    "Countdown timer reaches zero and pauses on a gentle reminder",
    `timer ${timedStart.timerText} → 00:00; level still open with ${movesBeforeReminder} moves`,
  );

  await clickSelector(".reminder-primary");
  await page.waitFor("document.querySelector('.reminder-overlay') === null", 3000, 40);
  await page.sleep(220);
  const afterReminderDismiss = await snapshot();
  assert.equal(afterReminderDismiss.reminderOpen, false);
  assert.equal(afterReminderDismiss.result, null);
  assert.equal(afterReminderDismiss.movesLeft, movesBeforeReminder);
  assert.match(afterReminderDismiss.timerClass, /is-expired/);
  const timerFinish = await driveToResult();
  assert.ok(timerFinish.snapshot.result, "Level 1 should still be finishable after the timer reminder.");
  assert.equal(timerFinish.snapshot.result.breakTitle, "Time for a break");
  assert.match(timerFinish.snapshot.result.breakText ?? "", /stretch|water|rest/i);
  await page.sleep(350);
  await page.screenshot(shot("result-break-reminder.png"));
  record(
    "Finishing after the timer expiry shows the second break reminder",
    "Result card contains the 'Time for a break' note",
  );

  await clickSelector('.result-overlay [data-action="home"]');
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(220);
  const afterBreakHome = await snapshot();
  const afterBreakTimer = await readSavedTimer();
  assert.equal(afterBreakTimer.elapsed, 0, "Leaving the finished break cycle should reset elapsed time.");
  assert.equal(afterBreakHome.timerSummary, "15:00");
  await clickSelector('.level-btn[data-level="1"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(180);
  const freshCycle = await snapshot();
  assert.match(freshCycle.timerText ?? "", /^00:0[1-4]$/, "A new cycle should restart at the configured limit.");
  record(
    "Leaving a finished break cycle starts a fresh timer",
    `elapsed reset to 0 and the new level opened at ${freshCycle.timerText}`,
  );
  await clickSelector(".back-btn");
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");

  // -----------------------------------------------------------------------
  // Inactivity pause: the QA URL uses a 2-second idle threshold
  // -----------------------------------------------------------------------
  await resetTimerForQa();
  await page.navigate(`${baseUrl}?timerSeconds=30&idleSeconds=2`);
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");
  await page.sleep(220);
  await clickSelector('.level-btn[data-level="1"]');
  await page.waitFor("document.querySelector('.board')?.getAttribute('aria-busy') === 'false'");
  await page.sleep(3700);
  const idleElapsed = (await readSavedTimer()).elapsed;
  assert.ok(idleElapsed >= 1 && idleElapsed <= 3, `Timer should pause after two quiet seconds; saved ${idleElapsed}s.`);
  await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: 300, y: 300 });
  await page.sleep(1700);
  const resumedElapsed = (await readSavedTimer()).elapsed;
  assert.ok(resumedElapsed > idleElapsed, "Next activity should resume the countdown.");
  record(
    "Timer pauses after inactivity and resumes on the next operation",
    `stopped at ${idleElapsed}s after 3.7s untouched; resumed to ${resumedElapsed}s after a pointer move`,
  );

  // -----------------------------------------------------------------------
  // Network, console, and error audit
  // -----------------------------------------------------------------------
  const external = page.responses.filter((response) => !response.url.startsWith(baseUrl) && !response.url.startsWith("data:"));
  assert.deepEqual(external, [], "The demo must not request third-party resources.");
  assert.deepEqual(page.exceptions, [], "There should be no uncaught browser exceptions.");
  assert.deepEqual(page.console, [], "There should be no console warnings or errors.");
  const statuses = new Set(page.responses.map((response) => response.status));
  assert.ok([...statuses].every((status) => status < 400), `Unexpected HTTP status: ${[...statuses].join(", ")}`);
  record("Runtime audit is clean", `${page.responses.length} local requests, all successful; no console errors or external calls`);

  // Leave the test browser on a clean slate.
  await page.setMotionPreference("no-preference");
  await page.evaluate("localStorage.clear()");
  await page.navigate(baseUrl);
  await page.waitFor("document.querySelectorAll('.level-btn').length === 24");

  console.log(`\nALL ${results.length} BROWSER CHECKS PASSED`);
} catch (error) {
  console.error("\nBROWSER QA FAILED:", error);
  console.error("Console errors:", page.console);
  console.error("Exceptions:", page.exceptions);
  try {
    await page.screenshot(shot("failure-state.png"));
    console.error("Current state:", JSON.stringify(await snapshot(), null, 2));
  } catch {
    // Nothing more to capture.
  }
  process.exitCode = 1;
} finally {
  await page.close();
}
