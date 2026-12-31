/**
 * Real-browser checks for the hex chapter. Requires the local server and a
 * headless Chrome with remote debugging (see scripts/browser-qa.mjs for the
 * same setup). Run with: node --experimental-websocket scripts/browser-qa-hex.mjs
 */
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { BrowserSession } from "./cdp.mjs";
import { SaladGame, HEX_CELLS, hexNeighbors } from "../src/hex/engine.js";
import { LEVELS } from "../src/hex/levels.js";

const BASE = "http://127.0.0.1:4173";
const PORT = 9333;
const levelById = (id) => LEVELS.find((level) => level.id === id);
const checks = [];
const record = (name, detail = "") => {
  checks.push({ name, detail });
  console.log(`PASS  ${name}${detail ? ` — ${detail}` : ""}`);
};

const page = await BrowserSession.open(PORT, `${BASE}/hex.html`);
await page.setMotionPreference("no-preference");
await page.viewport(1440, 1000);

async function fresh(url) {
  await page.navigate(url);
  await page.evaluate(`localStorage.removeItem("vegetable-salad:save:v1")`);
  await page.reload();
  await page.sleep(380);
}

async function openLevel(id) {
  await page.evaluate(`document.querySelector('[data-action="start-level"][data-level="${id}"]').click()`);
  await page.waitFor(`document.querySelector(".board") !== null`, 10000);
  await page.waitFor(`document.querySelector(".board")?.getAttribute("aria-busy") === "false"`, 10000);
  await page.sleep(380);
  assert.equal(await page.evaluate(`document.querySelectorAll(".tile").length > 0`), true);
}

async function goHome() {
  await page.evaluate(`document.querySelector(".back-btn").click()`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length > 0`, 10000);
  await page.sleep(250);
}

async function center(r, c) {
  const point = await page.evaluate(`(() => {
    const element = document.querySelector('.tile[data-r="${r}"][data-c="${c}"]');
    if (!element) return null;
    const box = element.getBoundingClientRect();
    return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  })()`);
  assert.ok(point, `tile ${r},${c} should be visible`);
  return point;
}

async function clickCell(r, c) {
  const point = await center(r, c);
  await page.mouseClick(point.x, point.y);
}

async function settle() {
  await page.waitFor(
    `document.querySelector(".board")?.getAttribute("aria-busy") === "false" || document.querySelector(".result-overlay") !== null`,
    90000,
    80,
  );
  await page.sleep(300);
}

async function playMove(a, b, { poll = false } = {}) {
  await clickCell(a.r, a.c);
  await page.sleep(110);
  const before = await page.evaluate(`({
    selected: document.querySelectorAll(".tile.is-selected").length,
    neighbors: document.querySelectorAll(".tile.is-neighbor").length,
    busy: document.querySelector(".board")?.getAttribute("aria-busy")
  })`);
  await clickCell(b.r, b.c);
  const flags = new Set();
  if (poll) {
    const started = Date.now();
    while (Date.now() - started < 20000) {
      const state = await page.evaluate(`(() => ({
        busy: document.querySelector(".board")?.getAttribute("aria-busy") !== "false",
        result: Boolean(document.querySelector(".result-overlay")),
        matched: Boolean(document.querySelector(".tile.is-matched")),
        clearing: Boolean(document.querySelector(".tile.is-clearing")),
        falling: Boolean(document.querySelector(".tile.is-falling")),
        crumbs: Boolean(document.querySelector(".burst-bit")),
        floating: Boolean(document.querySelector(".fx-float")),
        created: Boolean(document.querySelector(".tile.is-created"))
      }))()`);
      for (const [name, value] of Object.entries(state)) if (name !== "busy" && name !== "result" && value) flags.add(name);
      if (!state.busy) break;
      await page.sleep(35);
    }
  }
  await settle();
  return { before, flags: [...flags] };
}

function freshEngine(level, seed) {
  return new SaladGame(level, { seed });
}

function findInvalidPair(level, seed) {
  const game = freshEngine(level, seed);
  for (const cell of HEX_CELLS) {
    for (const neighbor of hexNeighbors(cell.r, cell.c)) {
      if (neighbor.r < cell.r || (neighbor.r === cell.r && neighbor.c <= cell.c)) continue;
      if (!game.canSwap(cell, neighbor)) return { a: cell, b: neighbor };
    }
  }
  throw new Error("No invalid neighbor pair found.");
}

function findSpecialMove(level, maxSeeds = 120) {
  for (let seed = 1; seed <= maxSeeds; seed += 1) {
    const game = freshEngine(level, seed);
    for (const move of game.getValidMoves()) {
      const sim = game.clone();
      const result = sim.attemptSwap(move.a, move.b);
      const firstClear = result.events.find((event) => event.type === "clear");
      if (result.valid && result.outcome === "playing" && firstClear?.createdCount > 0) {
        const created = firstClear.created[0];
        if (sim.board[created.r][created.c]?.special === created.piece.special) {
          return { seed, move, after: sim, created: firstClear.created };
        }
      }
    }
  }
  throw new Error("No first-move special fixture found.");
}

function findDressingMove(level, maxSeeds = 80) {
  for (let seed = 1; seed <= maxSeeds; seed += 1) {
    const game = freshEngine(level, seed);
    for (const move of game.getValidMoves()) {
      const sim = game.clone();
      const result = sim.attemptSwap(move.a, move.b);
      if (result.valid && result.outcome === "playing" && sim.dressingLeft < game.dressingLeft) {
        return { seed, move, after: sim, beforeDressing: game.dressingLeft, outcome: result.outcome };
      }
    }
  }
  throw new Error("No non-winning dressing move fixture found.");
}

const columnShift = (column) => (column % 2 === 0 ? 0 : 0.5);

function dragDirectionBetween(from, to) {
  const dx = 1.5 * (to.c - from.c);
  const dy = (to.r + columnShift(to.c) - from.r - columnShift(from.c)) * Math.sqrt(3);
  if (Math.abs(dx) < 0.001) return dy < 0 ? "up" : "down";
  return `${dy < 0 ? "upper" : "lower"}-${dx > 0 ? "right" : "left"}`;
}

function findSixDirectionDrags(level, maxSeeds = 240) {
  const order = ["up", "upper-right", "lower-right", "down", "lower-left", "upper-left"];
  const found = new Map();
  for (let seed = 1; seed <= maxSeeds && found.size < order.length; seed += 1) {
    const game = freshEngine(level, seed);
    for (const move of game.getValidMoves()) {
      // A legal swap is reversible, so both drag orientations are valid.
      for (const [from, to] of [
        [move.a, move.b],
        [move.b, move.a],
      ]) {
        const direction = dragDirectionBetween(from, to);
        if (found.has(direction)) continue;
        const sim = game.clone();
        const result = sim.attemptSwap(from, to);
        if (result.valid && result.outcome === "playing") {
          found.set(direction, { direction, seed, from: { ...from }, to: { ...to }, after: sim });
        }
      }
    }
  }
  const missing = order.filter((direction) => !found.has(direction));
  if (missing.length > 0) throw new Error(`Could not find valid level-25 drags for: ${missing.join(", ")}`);
  return order.map((direction) => found.get(direction));
}

try {
  // -----------------------------------------------------------------------
  // 1. Hex home and navigation between the two chapters
  // -----------------------------------------------------------------------
  await fresh(`${BASE}/hex.html`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 25`, 10000);
  const home = await page.evaluate(`(() => {
    const buttons = [...document.querySelectorAll(".level-btn")];
    return {
      title: document.title,
      rootClass: document.querySelector("#app").className,
      levelCount: buttons.length,
      numbers: buttons.map((button) => button.querySelector(".level-number").textContent),
      open: buttons.filter((button) => !button.disabled).map((button) => button.dataset.level),
      completed: buttons.filter((button) => button.classList.contains("is-complete")).length,
      progress: document.querySelector(".level-progress")?.textContent.replace(/\\s+/g, " ").trim(),
      version: document.querySelector(".version-tag")?.textContent,
      heading: document.querySelector("#home-title")?.textContent.replace(/\\s+/g, " ").trim(),
      byline: document.querySelector(".hero-byline")?.textContent.replace(/\\s+/g, " ").trim(),
      blurb: document.querySelector(".mode-blurb")?.textContent.replace(/\\s+/g, " ").trim(),
      squareLink: document.querySelector('.levels-panel .mode-switch-option[href="./index.html"]')?.getAttribute("href"),
      switchInLevelBoard: Boolean(document.querySelector(".levels-panel .mode-switch")),
      topbarModeLink: Boolean(document.querySelector(".topbar a.mode-link")),
      activeMode: document.querySelector(".mode-switch-option.is-active span:first-child")?.textContent.trim(),
      switchRanges: [...document.querySelectorAll(".mode-switch-option .mode-switch-levels")].map((range) => range.textContent.trim()),
      levelColumns: (() => {
        const counts = {};
        for (const button of buttons) {
          const column = button.style.getPropertyValue("--hex-column");
          counts[column] = (counts[column] ?? 0) + 1;
        }
        return Object.keys(counts).sort((a, b) => Number(a) - Number(b)).map((key) => counts[key]);
      })(),
      allHexButtons: buttons.every((button) => getComputedStyle(button).clipPath !== "none"),
      readingOrder: buttons
        .map((button) => {
          const box = button.getBoundingClientRect();
          return { id: Number(button.dataset.level), x: box.x + box.width / 2, y: box.y + box.height / 2 };
        })
        .sort((a, b) => Math.round(a.y / 8) - Math.round(b.y / 8) || a.x - b.x)
        .map((entry) => entry.id),
      sw: document.documentElement.scrollWidth,
      iw: innerWidth
    };
  })()`);
  assert.equal(home.title, "Hex Levels · Vegetable Salad");
  assert.match(home.rootClass, /view-home/);
  assert.match(home.rootClass, /view-hex/);
  assert.equal(home.levelCount, 25);
  assert.equal(home.numbers[0], "25");
  assert.equal(home.numbers[24], "49");
  assert.deepEqual(home.open, ["25"]);
  assert.equal(home.completed, 0);
  assert.match(home.progress, /^0 \/ 25 complete$/);
  assert.equal(home.version, "v1.2.1");
  assert.match(home.heading, /Vegetable/);
  assert.equal(home.byline, "by Jian Zheng");
  assert.match(home.blurb, /Levels 25–49/);
  assert.match(home.blurb, /61-cell hex island/);
  assert.equal(home.squareLink, "./index.html");
  assert.equal(home.switchInLevelBoard, true);
  assert.equal(home.topbarModeLink, false);
  assert.equal(home.activeMode, "Hex");
  assert.deepEqual(home.switchRanges, ["1–24", "25–49"]);
  assert.deepEqual(home.levelColumns, [1, 2, 3, 4, 5, 4, 3, 2, 1]);
  assert.equal(home.allHexButtons, true);
  assert.deepEqual(home.readingOrder, Array.from({ length: 25 }, (_, index) => index + 25));
  assert.ok(home.sw <= home.iw, "Hex home must not scroll horizontally.");
  await page.screenshot("artifacts/hex-qa-home-desktop.png");
  record(
    "Hex home shows levels 25-49 as 25 hex buttons in nine hex columns",
    "columns 1-2-3-4-5-4-3-2-1; reading order is 25 to 49; the Square/Hex mode switch sits inside the level board",
  );

  await page.evaluate(`document.querySelector('.levels-panel .mode-switch-option[href="./index.html"]').click()`);
  await page.waitFor(`location.pathname.endsWith("/index.html") || location.pathname === "/"`, 10000);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 24`, 10000);
  await page.sleep(300);
  const squareHome = await page.evaluate(`({
    title: document.title,
    levels: document.querySelectorAll(".level-btn").length,
    open: [...document.querySelectorAll(".level-btn")].filter((button) => !button.disabled).map((button) => button.dataset.level),
    hexLink: document.querySelector('.levels-panel .mode-switch-option[href="./hex.html"]')?.getAttribute("href"),
    hexLinkText: document.querySelector('.levels-panel .mode-switch-option[href="./hex.html"]')?.textContent.replace(/\\s+/g, " ").trim(),
    switchInLevelBoard: Boolean(document.querySelector(".levels-panel .mode-switch")),
    activeMode: document.querySelector(".mode-switch-option.is-active span:first-child")?.textContent.trim(),
    topbarModeLink: Boolean(document.querySelector(".topbar a.mode-link")),
    rootClass: document.querySelector("#app").className
  })`);
  assert.equal(squareHome.title, "Vegetable Salad");
  assert.equal(squareHome.levels, 24);
  assert.deepEqual(squareHome.open, ["1"]);
  assert.equal(squareHome.hexLink, "./hex.html");
  assert.match(squareHome.hexLinkText, /Hex/);
  assert.match(squareHome.hexLinkText, /25–49/);
  assert.equal(squareHome.switchInLevelBoard, true);
  assert.equal(squareHome.activeMode, "Square");
  assert.equal(squareHome.topbarModeLink, false);
  assert.doesNotMatch(squareHome.rootClass, /view-hex/);
  await page.evaluate(`document.querySelector('.levels-panel .mode-switch-option[href="./hex.html"]').click()`);
  await page.waitFor(`location.pathname.endsWith("/hex.html")`, 10000);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 25`, 10000);
  record(
    "The Square/Hex mode switch sits on the level board and navigates between chapters",
    "square still shows its 24 levels and only level 1 open",
  );

  // -----------------------------------------------------------------------
  // 2. Board geometry, selection highlight, rejection, valid move, keyboard
  // -----------------------------------------------------------------------
  const introLevel = levelById(25);
  await fresh(`${BASE}/hex.html?seed=3`);
  await openLevel(25);
  await page.waitFor(`document.querySelectorAll(".tile").length === 61`, 10000);
  await page.sleep(250);
  const board = await page.evaluate(`(() => {
    const tiles = [...document.querySelectorAll(".tile")];
    const cells = [...document.querySelectorAll(".cell")];
    const byColumn = {};
    for (const tile of tiles) byColumn[tile.dataset.c] = (byColumn[tile.dataset.c] ?? 0) + 1;
    const labels = [...new Set(tiles.map((tile) => tile.getAttribute("aria-label").split(",")[0]))].sort();
    const boardBox = document.querySelector(".board").getBoundingClientRect();
    const frameBox = document.querySelector(".board-frame").getBoundingClientRect();
    return {
      tiles: tiles.length,
      cells: cells.length,
      byColumn,
      labels,
      cornerTiles: tiles.filter((tile) =>
        ["0,0", "0,8", "8,0", "8,8"].includes(tile.dataset.r + "," + tile.dataset.c)).length,
      dressingOverlays: document.querySelectorAll(".dressing-overlay").length,
      wrapOverlays: document.querySelectorAll(".wrap-overlay").length,
      boardRatio: boardBox.width / boardBox.height,
      frameClip: getComputedStyle(document.querySelector(".board-frame"), "::before").clipPath,
      boardFocusOutline: getComputedStyle(document.querySelector(".board")).outlineStyle,
      eyebrow: document.querySelector(".level-intro .eyebrow")?.textContent.replace(/\\s+/g, " ").trim(),
      goalLines: [...document.querySelectorAll(".goal-line")].map((line) => line.dataset.goalLine),
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
      sh: document.documentElement.scrollHeight,
      ih: innerHeight,
      boardBox: { x: Math.round(boardBox.x), y: Math.round(boardBox.y), w: Math.round(boardBox.width), h: Math.round(boardBox.height) },
      frameBox: { x: Math.round(frameBox.x), y: Math.round(frameBox.y), w: Math.round(frameBox.width), h: Math.round(frameBox.height) }
    };
  })()`);
  assert.equal(board.tiles, 61);
  assert.equal(board.cells, 61);
  assert.deepEqual(board.byColumn, { 0: 5, 1: 6, 2: 7, 3: 8, 4: 9, 5: 8, 6: 7, 7: 6, 8: 5 });
  assert.deepEqual(board.labels, ["Broccoli", "Carrot", "Cucumber", "Red cabbage", "Tomato", "Yellow pepper"]);
  assert.equal(board.cornerTiles, 0);
  assert.equal(board.dressingOverlays, 61);
  assert.equal(board.wrapOverlays, 61);
  assert.ok(Math.abs(board.boardRatio - 14 / 15.5884572681) < 0.002);
  assert.match(board.frameClip, /polygon/);
  assert.equal(board.boardFocusOutline, "none");
  assert.match(board.eyebrow, /Hex level 25 \/ 49/);
  assert.deepEqual(board.goalLines, ["score"]);
  assert.ok(board.sw <= board.iw, "Play view must not scroll horizontally.");
  assert.ok(board.frameBox.y >= 0 && board.frameBox.y + board.frameBox.h <= board.ih + 1, "Desktop board should fit the viewport.");
  await page.screenshot("artifacts/hex-qa-board-desktop.png");
  record("Hex board renders 61 tiles and cells in a hex frame with six vegetables", "columns 5-6-7-8-9-8-7-6-5; Broccoli joins the original five; 61 overlays of each type");

  // Selecting a hex shows its six neighbors; a rim cell shows three.
  await clickCell(4, 4);
  await page.sleep(170);
  const centerSelection = await page.evaluate(`({
    selected: [...document.querySelectorAll(".tile.is-selected")].map((tile) => tile.dataset.r + "," + tile.dataset.c),
    neighbors: [...document.querySelectorAll(".tile.is-neighbor")].map((tile) => tile.dataset.r + "," + tile.dataset.c).sort(),
    live: document.querySelector("#live").textContent
  })`);
  assert.deepEqual(centerSelection.selected, ["4,4"]);
  assert.equal(centerSelection.neighbors.length, 6);
  assert.ok(centerSelection.neighbors.every((key) => {
    const [r, c] = key.split(",").map(Number);
    return hexNeighbors(4, 4).some((neighbor) => neighbor.r === r && neighbor.c === c);
  }));
  await clickCell(0, 4);
  await page.sleep(170);
  const rimSelection = await page.evaluate(`({
    selected: [...document.querySelectorAll(".tile.is-selected")].map((tile) => tile.dataset.r + "," + tile.dataset.c),
    neighbors: [...document.querySelectorAll(".tile.is-neighbor")].map((tile) => tile.dataset.r + "," + tile.dataset.c).sort()
  })`);
  assert.deepEqual(rimSelection.selected, ["0,4"]);
  assert.equal(rimSelection.neighbors.length, 3);
  await clickCell(0, 4);
  await page.sleep(150);
  assert.equal(await page.evaluate(`document.querySelectorAll(".tile.is-selected, .tile.is-neighbor").length`), 0);
  await page.screenshot("artifacts/hex-qa-selected.png");
  record("Tap selection highlights six neighbors in the middle and three on the rim", "tap the selected tile again to clear");

  // An invalid adjacent swap bounces without spending a move.
  const invalidPair = findInvalidPair(introLevel, 3);
  await clickCell(invalidPair.a.r, invalidPair.a.c);
  await page.sleep(100);
  const invalidBefore = await page.evaluate(`document.querySelectorAll(".tile.is-selected").length`);
  await clickCell(invalidPair.b.r, invalidPair.b.c);
  await settle();
  await page.sleep(200);
  const invalidAfter = await page.evaluate(`({
    moves: document.querySelector('[data-hud="moves"]').textContent,
    score: document.querySelector('[data-hud="score"]').textContent,
    tiles: document.querySelectorAll(".tile").length,
    live: document.querySelector("#live").textContent
  })`);
  assert.equal(invalidBefore, 1);
  assert.equal(invalidAfter.moves, "20");
  assert.equal(invalidAfter.score, "0");
  assert.equal(invalidAfter.tiles, 61);
  assert.match(invalidAfter.live, /does not line up three/);
  record("An invalid adjacent hex swap is rejected without spending a move", "the HUD stays at 20 moves and 0 points");

  // A valid move updates HUD, score, and overlay layers consistently.
  const validGame = freshEngine(introLevel, 3);
  let validMove = null;
  let validAfter = null;
  let validResult = null;
  for (const move of validGame.getValidMoves()) {
    const sim = validGame.clone();
    const result = sim.attemptSwap(move.a, move.b);
    if (result.valid && result.outcome === "playing") {
      validMove = move;
      validAfter = sim;
      validResult = result;
      break;
    }
  }
  assert.ok(validMove, "fixture should have a non-winning first move");
  assert.equal(validResult.valid, true);
  assert.equal(validResult.outcome, "playing");
  await clickCell(validMove.a.r, validMove.a.c);
  await page.sleep(100);
  await clickCell(validMove.b.r, validMove.b.c);
  await settle();
  const validUi = await page.evaluate(`({
    moves: document.querySelector('[data-hud="moves"]').textContent,
    score: document.querySelector('[data-hud="score"]').textContent,
    goalCurrent: document.querySelector('[data-goal-current="score"]')?.textContent,
    goalBar: document.querySelector('[data-goal-bar="score"]')?.style.width,
    tiles: document.querySelectorAll(".tile").length,
    result: Boolean(document.querySelector(".result-overlay")),
    selected: document.querySelectorAll(".tile.is-selected").length,
    busy: document.querySelector(".board").getAttribute("aria-busy")
  })`);
  assert.equal(validUi.moves, String(validAfter.movesLeft));
  assert.equal(validUi.score, validAfter.score.toLocaleString("en-US"));
  assert.equal(validUi.goalCurrent, validAfter.score.toLocaleString("en-US"));
  assert.equal(validUi.tiles, 61);
  assert.equal(validUi.result, false);
  assert.equal(validUi.selected, 0);
  assert.equal(validUi.busy, "false");
  record("A valid hex swap updates the HUD and refills the island", `score ${validUi.score}, ${validUi.moves} moves left, ${validUi.tiles} tiles`);

  // Keyboard cursor navigation, selection, and Escape.
  await page.evaluate(`document.querySelector(".board").focus()`);
  await page.key("ArrowDown");
  await page.sleep(140);
  const keyboard = await page.evaluate(`({
    keyboardMode: document.querySelector(".board").classList.contains("is-keyboard"),
    cursorRow: document.querySelector(".key-cursor").style.getPropertyValue("--r"),
    cursorColumn: document.querySelector(".key-cursor").style.getPropertyValue("--c"),
    help: document.querySelector("#board-help").textContent
  })`);
  assert.equal(keyboard.keyboardMode, true);
  assert.equal(keyboard.cursorRow, "5");
  assert.equal(keyboard.cursorColumn, "4");
  assert.match(keyboard.help, /Arrow keys move the hex cursor/);
  await page.key("Enter");
  await page.sleep(140);
  assert.deepEqual(
    await page.evaluate(`[...document.querySelectorAll(".tile.is-selected")].map((tile) => tile.dataset.r + "," + tile.dataset.c)`),
    ["5,4"],
  );
  assert.equal(await page.evaluate(`document.querySelectorAll(".tile.is-neighbor").length`), 6);
  await page.key("Escape");
  await page.sleep(140);
  assert.equal(await page.evaluate(`document.querySelectorAll(".tile.is-selected, .tile.is-neighbor").length`), 0);
  assert.equal(await page.evaluate(`document.querySelector(".board").classList.contains("is-keyboard")`), false);
  record("Keyboard cursor moves on the hex board, selects, and clears with Escape", "ArrowDown reaches 5,4; Enter selects it and Escape clears");

  // -----------------------------------------------------------------------
  // 3. Specials and the shared feedback animations
  // -----------------------------------------------------------------------
  const specialMove = findSpecialMove(introLevel);
  const specialKind = specialMove.created[0].piece.special;
  const specialAt = { r: specialMove.created[0].r, c: specialMove.created[0].c };
  const specialLabel = { julienne: /Julienne/, burst: /Crouton Burst/, bottle: /Dressing Bottle/ }[specialKind];
  assert.ok(specialLabel, `unexpected hex special: ${specialKind}`);
  assert.notEqual(specialKind, "fish");
  await fresh(`${BASE}/hex.html?seed=${specialMove.seed}`);
  await openLevel(25);
  const specialPlay = await playMove(specialMove.move.a, specialMove.move.b, { poll: true });
  const specialUi = await page.evaluate(`({
    moves: document.querySelector('[data-hud="moves"]').textContent,
    score: document.querySelector('[data-hud="score"]').textContent,
    specialCount: document.querySelectorAll(".tile.special-${specialKind}").length,
    specialTiles: [...document.querySelectorAll(".tile.special-${specialKind}")].map((tile) => ({
      r: tile.dataset.r,
      c: tile.dataset.c,
      label: tile.getAttribute("aria-label")
    })),
    fishCount: document.querySelectorAll(".tile.special-fish").length,
    result: Boolean(document.querySelector(".result-overlay")),
    tiles: document.querySelectorAll(".tile").length
  })`);
  assert.equal(specialUi.moves, String(specialMove.after.movesLeft));
  assert.equal(specialUi.score, specialMove.after.score.toLocaleString("en-US"));
  assert.equal(specialUi.fishCount, 0, "the hex chapter should not create Snap Pea tiles");
  assert.ok(specialUi.specialCount >= 1, `expected a ${specialKind} tile on the board`);
  const specialTile = specialUi.specialTiles.find(
    (tile) => tile.r === String(specialAt.r) && tile.c === String(specialAt.c),
  );
  assert.ok(specialTile, `expected the created ${specialKind} at ${specialAt.r},${specialAt.c}`);
  assert.match(specialTile.label, specialLabel);
  assert.equal(specialUi.result, false);
  assert.equal(specialUi.tiles, 61);
  for (const flag of ["matched", "clearing", "falling", "crumbs", "floating", "created"]) {
    assert.ok(specialPlay.flags.includes(flag), `expected to observe ${flag} feedback, saw ${specialPlay.flags.join(", ")}`);
  }
  await page.screenshot("artifacts/hex-qa-special.png");
  record(
    `A hex move creates a ${specialKind} and plays the shared feedback states`,
    `${specialTile.label}; no Snap Pea in hex; observed ${specialPlay.flags.join(", ")}`,
  );

  // -----------------------------------------------------------------------
  // 4. Drag, win dialog, save, next level, and reload persistence
  // -----------------------------------------------------------------------
  const sixDirectionDrags = findSixDirectionDrags(introLevel);
  for (const fixture of sixDirectionDrags) {
    await fresh(`${BASE}/hex.html?seed=${fixture.seed}`);
    await openLevel(25);
    const start = await center(fixture.from.r, fixture.from.c);
    const end = await center(fixture.to.r, fixture.to.c);
    const tileId = await page.evaluate(
      `document.querySelector('.tile[data-r="${fixture.from.r}"][data-c="${fixture.from.c}"]').dataset.id`,
    );
    await page.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: start.x, y: start.y });
    await page.send("Input.dispatchMouseEvent", {
      type: "mousePressed",
      x: start.x,
      y: start.y,
      button: "left",
      buttons: 1,
      clickCount: 1,
    });
    for (let step = 1; step <= 6; step += 1) {
      const ratio = step / 6;
      await page.send("Input.dispatchMouseEvent", {
        type: "mouseMoved",
        x: start.x + (end.x - start.x) * ratio,
        y: start.y + (end.y - start.y) * ratio,
        button: "left",
        buttons: 1,
      });
      await page.sleep(16);
    }
    await page.sleep(150);
    const during = await page.evaluate(`(() => {
      const tile = document.querySelector('.tile[data-id="${tileId}"]');
      const hint = document.querySelector(".drag-target");
      const hintBox = hint?.getBoundingClientRect();
      const target = document.querySelector('.tile[data-r="${fixture.to.r}"][data-c="${fixture.to.c}"]');
      const targetBox = target?.getBoundingClientRect();
      return {
        dragging: tile?.classList.contains("is-dragging"),
        dragX: tile?.style.getPropertyValue("--drag-x"),
        dragY: tile?.style.getPropertyValue("--drag-y"),
        hintVisible: hint?.classList.contains("is-visible"),
        hintR: hint?.style.getPropertyValue("--r"),
        hintC: hint?.style.getPropertyValue("--c"),
        hintMatchesTarget:
          Boolean(hintBox && targetBox) &&
          Math.abs(hintBox.x - targetBox.x) < 1 &&
          Math.abs(hintBox.y - targetBox.y) < 1
      };
    })()`);
    const vx = 1.5 * (fixture.to.c - fixture.from.c);
    const vy = (fixture.to.r + columnShift(fixture.to.c) - fixture.from.r - columnShift(fixture.from.c)) * Math.sqrt(3);
    const unitLength = Math.hypot(vx, vy);
    const dragX = Number.parseFloat(during.dragX);
    const dragY = Number.parseFloat(during.dragY);
    const dragLength = Math.hypot(dragX, dragY);
    assert.equal(during.dragging, true, `${fixture.direction}: grabbed tile should be in the dragging state`);
    assert.ok(dragLength > 1, `${fixture.direction}: the tile should visibly lean toward the pointer`);
    assert.ok(
      Math.abs(dragX / dragLength - vx / unitLength) < 0.02 &&
        Math.abs(dragY / dragLength - vy / unitLength) < 0.02,
      `${fixture.direction}: lean should follow (${(vx / unitLength).toFixed(2)}, ${(vy / unitLength).toFixed(2)}), got (${(dragX / dragLength).toFixed(2)}, ${(dragY / dragLength).toFixed(2)})`,
    );
    assert.equal(during.hintVisible, true, `${fixture.direction}: valid target hint should be visible`);
    assert.equal(during.hintR, String(fixture.to.r), `${fixture.direction}: hint row`);
    assert.equal(during.hintC, String(fixture.to.c), `${fixture.direction}: hint column`);
    assert.equal(during.hintMatchesTarget, true, `${fixture.direction}: hint should sit on the target hex`);

    await page.send("Input.dispatchMouseEvent", {
      type: "mouseReleased",
      x: end.x,
      y: end.y,
      button: "left",
      buttons: 0,
      clickCount: 1,
    });
    await settle();
    const dragUi = await page.evaluate(`({
      moves: document.querySelector('[data-hud="moves"]').textContent,
      score: document.querySelector('[data-hud="score"]').textContent,
      tiles: document.querySelectorAll(".tile").length,
      selected: document.querySelectorAll(".tile.is-selected").length,
      dragging: document.querySelectorAll(".tile.is-dragging").length,
      result: Boolean(document.querySelector(".result-overlay"))
    })`);
    assert.equal(dragUi.moves, String(fixture.after.movesLeft), `${fixture.direction}: moves after drag`);
    assert.equal(dragUi.score, fixture.after.score.toLocaleString("en-US"), `${fixture.direction}: score after drag`);
    assert.equal(dragUi.tiles, 61, `${fixture.direction}: board should refill`);
    assert.equal(dragUi.selected, 0);
    assert.equal(dragUi.dragging, 0);
    assert.equal(dragUi.result, false);
  }
  record(
    "Pointer drag follows and completes all six hex directions",
    "up, upper-right, lower-right, down, lower-left, and upper-left; diagonal leans use both axes and every hint lands on the intended neighbor",
  );

  const winningFixture = { seed: 1, from: { r: 5, c: 5 }, to: { r: 6, c: 4 } };
  const winningAfter = freshEngine(introLevel, winningFixture.seed);
  const winningResult = winningAfter.attemptSwap(winningFixture.from, winningFixture.to);
  assert.equal(winningResult.valid, true);
  assert.equal(winningResult.outcome, "won");
  await fresh(`${BASE}/hex.html?seed=${winningFixture.seed}`);
  await openLevel(25);
  const winningPlay = await playMove(winningFixture.from, winningFixture.to, { poll: true });
  await page.waitFor(`document.querySelector(".result-overlay") !== null`, 10000);
  await page.sleep(400);
  const winUi = await page.evaluate(`({
    title: document.querySelector("#result-title")?.textContent,
    message: document.querySelector("#result-message")?.textContent,
    eyebrow: document.querySelector(".result-card .eyebrow")?.textContent.replace(/\\s+/g, " ").trim(),
    score: document.querySelector(".result-score strong")?.textContent,
    primary: document.querySelector(".result-primary")?.textContent,
    secondary: [...document.querySelectorAll(".result-secondary .btn")].map((button) => button.textContent),
    saved: JSON.parse(localStorage.getItem("vegetable-salad:save:v1")),
    tiles: document.querySelectorAll(".tile").length
  })`);
  assert.equal(winUi.title, "Level complete");
  assert.equal(winUi.message, `Goal complete with ${winningAfter.movesLeft} moves to spare.`);
  assert.equal(winUi.eyebrow, "Level 25");
  assert.equal(winUi.score, winningAfter.score.toLocaleString("en-US"));
  assert.equal(winUi.primary, "Next level");
  assert.deepEqual(winUi.secondary, ["Replay", "Levels"]);
  assert.deepEqual(winUi.saved.completed, [25]);
  assert.equal(winUi.tiles, 61);
  for (const flag of ["matched", "clearing", "falling", "crumbs", "floating"]) {
    assert.ok(winningPlay.flags.includes(flag), `expected to observe ${flag} feedback during the winning cascade, saw ${winningPlay.flags.join(", ")}`);
  }
  await page.screenshot("artifacts/hex-qa-result.png");
  await page.evaluate(`document.querySelector(".result-primary").click()`);
  await page.waitFor(`document.querySelectorAll(".tile").length === 61 && document.querySelector(".board")?.getAttribute("aria-busy") === "false"`, 10000);
  await page.sleep(300);
  const nextUi = await page.evaluate(`({
    eyebrow: document.querySelector(".level-intro .eyebrow")?.textContent.replace(/\\s+/g, " ").trim(),
    moves: document.querySelector('[data-hud="moves"]').textContent,
    result: Boolean(document.querySelector(".result-overlay"))
  })`);
  assert.equal(nextUi.eyebrow, "Hex level 26 / 49");
  assert.equal(nextUi.moves, "22");
  assert.equal(nextUi.result, false);
  await goHome();
  const progressed = await page.evaluate(`({
    progress: document.querySelector(".level-progress")?.textContent.replace(/\\s+/g, " ").trim(),
    completed: [...document.querySelectorAll(".level-btn.is-complete")].map((button) => button.dataset.level),
    open: [...document.querySelectorAll(".level-btn")].filter((button) => !button.disabled).map((button) => button.dataset.level)
  })`);
  assert.match(progressed.progress, /^1 \/ 25 complete$/);
  assert.deepEqual(progressed.completed, ["25"]);
  assert.deepEqual(progressed.open, ["25", "26"]);
  await page.reload();
  await page.sleep(600);
  const reloaded = await page.evaluate(`({
    progress: document.querySelector(".level-progress")?.textContent.replace(/\\s+/g, " ").trim(),
    completed: [...document.querySelectorAll(".level-btn.is-complete")].map((button) => button.dataset.level),
    open: [...document.querySelectorAll(".level-btn")].filter((button) => !button.disabled).map((button) => button.dataset.level)
  })`);
  assert.match(reloaded.progress, /^1 \/ 25 complete$/);
  assert.deepEqual(reloaded.completed, ["25"]);
  assert.deepEqual(reloaded.open, ["25", "26"]);
  record("Winning, Next level, returning home, and reloading all preserve hex progress", "completing 25 unlocks 26; progress reads 1 / 25 after reload");

  // -----------------------------------------------------------------------
  // 5. Dressing, wraps, mushrooms, and unlock-all on the hex board
  // -----------------------------------------------------------------------
  const dressingLevel = levelById(28);
  const dressingMove = findDressingMove(dressingLevel);
  await fresh(`${BASE}/hex.html?seed=${dressingMove.seed}`);
  await page.evaluate(`document.querySelector('[data-action="toggle-unlock-all"]').click()`);
  await page.sleep(220);
  assert.equal(
    (await page.evaluate(`[...document.querySelectorAll(".level-btn")].filter((button) => !button.disabled).length`)).toString(),
    "25",
  );
  await openLevel(28);
  const dressingStart = await page.evaluate(`({
    level: document.querySelector(".level-intro .eyebrow")?.textContent.replace(/\\s+/g, " ").trim(),
    tiles: document.querySelectorAll(".tile").length,
    dressing1: document.querySelectorAll('.dressing-overlay[data-layers="1"]').length,
    dressing2: document.querySelectorAll('.dressing-overlay[data-layers="2"]').length,
    goals: [...document.querySelectorAll(".goal-line")].map((line) => line.dataset.goalLine),
    wraps: document.querySelectorAll('.wrap-overlay[data-layers="1"], .wrap-overlay[data-layers="2"]').length
  })`);
  assert.match(dressingStart.level, /Hex level 28/);
  assert.equal(dressingStart.tiles, 61);
  assert.equal(dressingStart.dressing1, 8);
  assert.equal(dressingStart.dressing2, 0);
  assert.equal(dressingStart.wraps, 0);
  assert.deepEqual(dressingStart.goals, ["dressing"]);
  await page.screenshot("artifacts/hex-qa-dressing.png");
  await clickCell(dressingMove.move.a.r, dressingMove.move.a.c);
  await page.sleep(110);
  await clickCell(dressingMove.move.b.r, dressingMove.move.b.c);
  await settle();
  const dressingAfter = await page.evaluate(`({
    dressing1: document.querySelectorAll('.dressing-overlay[data-layers="1"]').length,
    dressing2: document.querySelectorAll('.dressing-overlay[data-layers="2"]').length,
    current: document.querySelector('[data-goal-current="dressing"]')?.textContent,
    total: document.querySelector('[data-goal-total="dressing"]')?.textContent,
    tiles: document.querySelectorAll(".tile").length,
    result: Boolean(document.querySelector(".result-overlay"))
  })`);
  const expectedLayers = { 1: 0, 2: 0 };
  for (const { r, c } of HEX_CELLS) {
    const layers = dressingMove.after.dressing[r][c];
    if (layers === 1 || layers === 2) expectedLayers[layers] += 1;
  }
  assert.equal(dressingAfter.dressing1, expectedLayers[1]);
  assert.equal(dressingAfter.dressing2, expectedLayers[2]);
  assert.equal(dressingAfter.current, String(dressingMove.beforeDressing - dressingMove.after.dressingLeft));
  assert.equal(dressingAfter.total, String(dressingMove.beforeDressing));
  assert.equal(dressingAfter.tiles, 61);
  assert.equal(dressingAfter.result, false);
  const cleanedLayers = dressingMove.beforeDressing - dressingMove.after.dressingLeft;
  record(
    "A dressing move updates hex overlay layers and the HUD counter",
    `${cleanedLayers} layer${cleanedLayers === 1 ? "" : "s"} cleaned; ${dressingAfter.dressing1 + dressingAfter.dressing2} dressed cells remain`,
  );

  await goHome();
  await openLevel(33);
  const wrapStart = await page.evaluate(`({
    tiles: document.querySelectorAll(".tile").length,
    wrap1: document.querySelectorAll('.wrap-overlay[data-layers="1"]').length,
    wrap2: document.querySelectorAll('.wrap-overlay[data-layers="2"]').length,
    dressing: document.querySelectorAll('.dressing-overlay[data-layers="1"], .dressing-overlay[data-layers="2"]').length,
    goals: [...document.querySelectorAll(".goal-line")].map((line) => line.dataset.goalLine)
  })`);
  assert.equal(wrapStart.tiles, 57);
  assert.equal(wrapStart.wrap1, 4);
  assert.equal(wrapStart.wrap2, 0);
  assert.equal(wrapStart.dressing, 0);
  assert.deepEqual(wrapStart.goals, ["score"]);
  await page.screenshot("artifacts/hex-qa-wraps.png");
  record("A hex wrap level renders four hex lettuce wraps and 57 playable tiles", "unlock-all opened all 25 hex levels");

  await goHome();
  await openLevel(35);
  const mushroomStart = await page.evaluate(`({
    tiles: document.querySelectorAll(".tile").length,
    mushrooms: document.querySelectorAll(".tile.is-mushroom").length,
    labels: [...document.querySelectorAll(".tile.is-mushroom")].map((tile) => tile.getAttribute("aria-label")),
    goals: [...document.querySelectorAll(".goal-line")].map((line) => line.dataset.goalLine)
  })`);
  assert.equal(mushroomStart.tiles, 61);
  assert.equal(mushroomStart.mushrooms, 2);
  assert.deepEqual(mushroomStart.labels, ["Mushroom", "Mushroom"]);
  assert.deepEqual(mushroomStart.goals, ["mushrooms"]);
  await page.screenshot("artifacts/hex-qa-mushrooms.png");
  record("A hex mushroom level shows both mushrooms on top of 61 tiles", "mushroom tiles are unswappable and share the square art");

  // -----------------------------------------------------------------------
  // 6. Phone layout and touch play
  // -----------------------------------------------------------------------
  await page.setMotionPreference("no-preference");
  await page.viewport(390, 844, { mobile: true, touch: true });
  await fresh(`${BASE}/hex.html?seed=3`);
  await page.waitFor(`document.querySelectorAll(".level-btn").length === 25`, 10000);
  const mobileHome = await page.evaluate(`(() => {
    const buttons = [...document.querySelectorAll(".level-btn")];
    const counts = {};
    for (const button of buttons) {
      const column = button.style.getPropertyValue("--hex-column");
      counts[column] = (counts[column] ?? 0) + 1;
    }
    const gridBox = document.querySelector(".level-grid").getBoundingClientRect();
    const switchBox = document.querySelector(".mode-switch").getBoundingClientRect();
    return {
      sw: document.documentElement.scrollWidth,
      iw: innerWidth,
      levels: buttons.length,
      columns: Object.keys(counts).sort((a, b) => Number(a) - Number(b)).map((key) => counts[key]),
      allHexButtons: buttons.every((button) => getComputedStyle(button).clipPath !== "none"),
      board: { left: Math.round(gridBox.left), right: Math.round(gridBox.right), width: Math.round(gridBox.width) },
      switchInsideViewport: switchBox.left >= 0 && switchBox.right <= innerWidth
    };
  })()`);
  assert.ok(mobileHome.sw <= mobileHome.iw, "Phone home must not scroll horizontally.");
  assert.equal(mobileHome.levels, 25);
  assert.deepEqual(mobileHome.columns, [1, 2, 3, 4, 5, 4, 3, 2, 1]);
  assert.equal(mobileHome.allHexButtons, true);
  assert.ok(mobileHome.board.left >= 0 && mobileHome.board.right <= mobileHome.iw, "The nine-column hex level board should fit the phone width.");
  assert.equal(mobileHome.switchInsideViewport, true);
  await page.screenshot("artifacts/hex-qa-home-mobile.png");
  const mobileLevel = await page.evaluate(`(() => { const box = document.querySelector('.level-btn[data-level="25"]').getBoundingClientRect(); return { x: box.x + box.width / 2, y: box.y + box.height / 2 }; })()`);
  await page.touchTap(mobileLevel.x, mobileLevel.y);
  await page.waitFor(`document.querySelectorAll(".tile").length === 61`, 10000);
  await page.sleep(400);
  const mobileBoard = await page.evaluate(`(() => {
    const box = document.querySelector(".board").getBoundingClientRect();
    return {
      tiles: document.querySelectorAll(".tile").length,
      board: { x: Math.round(box.x), y: Math.round(box.y), w: Math.round(box.width), h: Math.round(box.height) },
      sw: document.documentElement.scrollWidth,
      iw: innerWidth
    };
  })()`);
  assert.equal(mobileBoard.tiles, 61);
  assert.ok(mobileBoard.sw <= mobileBoard.iw, "Phone play view must not scroll horizontally.");
  assert.ok(mobileBoard.board.x >= 0 && mobileBoard.board.x + mobileBoard.board.w <= mobileBoard.iw, "The whole hex board should fit the phone width.");
  const touchGame = freshEngine(introLevel, 3);
  let touchMove = null;
  let touchAfter = null;
  for (const move of touchGame.getValidMoves()) {
    const sim = touchGame.clone();
    const result = sim.attemptSwap(move.a, move.b);
    if (result.valid && result.outcome === "playing") {
      touchMove = move;
      touchAfter = sim;
      break;
    }
  }
  assert.ok(touchMove, "fixture should have a non-winning touch move");
  const touchA = await center(touchMove.a.r, touchMove.a.c);
  const touchB = await center(touchMove.b.r, touchMove.b.c);
  await page.touchTap(touchA.x, touchA.y);
  await page.sleep(160);
  assert.equal(await page.evaluate(`document.querySelectorAll(".tile.is-selected").length`), 1);
  await page.touchTap(touchB.x, touchB.y);
  await settle();
  const mobileAfter = await page.evaluate(`({
    moves: document.querySelector('[data-hud="moves"]').textContent,
    score: document.querySelector('[data-hud="score"]').textContent,
    tiles: document.querySelectorAll(".tile").length,
    selected: document.querySelectorAll(".tile.is-selected").length,
    result: Boolean(document.querySelector(".result-overlay"))
  })`);
  assert.equal(mobileAfter.moves, String(touchAfter.movesLeft));
  assert.equal(mobileAfter.score, touchAfter.score.toLocaleString("en-US"));
  assert.equal(mobileAfter.tiles, 61);
  assert.equal(mobileAfter.selected, 0);
  assert.equal(mobileAfter.result, false);
  await page.screenshot("artifacts/hex-qa-play-mobile.png");
  record(
    "Touch tap-pair swaps work on the 390px hex layout",
    "nine-column 1-2-3-4-5-4-3-2-1 hex level board, mode switch inside it, 61 tiles in view, no horizontal overflow",
  );

  // -----------------------------------------------------------------------
  // 7. Runtime audit
  // -----------------------------------------------------------------------
  const badResponses = page.responses.filter((response) => response.status >= 400);
  assert.equal(page.exceptions.length, 0, `Browser exceptions: ${page.exceptions.join(" | ")}`);
  assert.equal(page.console.filter((entry) => entry.type === "error").length, 0, `Console errors: ${JSON.stringify(page.console)}`);
  assert.equal(badResponses.length, 0, `Failed requests: ${JSON.stringify(badResponses)}`);
  record("Runtime audit is clean", "no browser exceptions, console errors, or failed local requests");

  fs.mkdirSync("reports", { recursive: true });
  fs.writeFileSync("reports/hex-browser-qa.json", `${JSON.stringify({ checks, console: page.console, exceptions: page.exceptions, badResponses }, null, 2)}\n`, "utf8");
  console.log(`\n${checks.length} hex browser checks passed.`);
} finally {
  await page.close();
}
