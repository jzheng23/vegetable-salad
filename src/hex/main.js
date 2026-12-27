import {
  HEX_COLS,
  HEX_MOVES,
  HEX_ROWS,
  HEX_TARGET,
  HexGame,
  hexAdjacent,
  hexNeighbors,
} from "./engine.js";
import { brandMark, icon, pieceArt, pieceLabel } from "../ui/art.js";
import { formatScore } from "../ui/format.js";

const appEl = document.querySelector("#hex-app");
const boardEl = document.querySelector("#hex-board");
const overlayRoot = document.querySelector("#hex-overlay-root");
const messageEl = document.querySelector("#hex-message");
const boardAreaEl = document.querySelector(".hex-board-area");
const hintButton = document.querySelector('[data-hex-action="hint"]');
const newButton = document.querySelector('[data-hex-action="new"]');
const scoreEl = document.querySelector("[data-hex-score]");
const goalCurrentEl = document.querySelector("[data-hex-goal-current]");
const movesEl = document.querySelector("[data-hex-moves]");
const movesStatEl = movesEl.closest(".hex-stat");
const targetEl = document.querySelector("[data-hex-target]");
const goalBarEl = document.querySelector("[data-hex-goal-bar]");
const goalIconEl = document.querySelector("[data-hex-goal-icon]");

const BOARD_WIDTH_UNITS = 1.5 * (HEX_COLS - 1) + 2;
const BOARD_HEIGHT_UNITS = (HEX_ROWS + 0.5) * Math.sqrt(3);
const TIMING = {
  swap: 190,
  hold: 115,
  clear: 210,
  fall: 245,
  cascadeHold: 45,
  cascadeClear: 185,
  cascadeFall: 200,
  shuffle: 260,
  nudge: 245,
  result: 180,
};

const state = {
  game: null,
  busy: false,
  selected: null,
  tileEls: new Map(),
  hintEls: [],
  hintTimer: 0,
  resultOpen: false,
  ready: false,
};

const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const sameCell = (a, b) => Boolean(a && b && a.r === b.r && a.c === b.c);

function randomSeed() {
  try {
    const values = new Uint32Array(1);
    crypto.getRandomValues(values);
    return values[0] || 1;
  } catch {
    return ((Date.now() & 0xffffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0 || 1;
  }
}

function requestedSeed() {
  const value = Number(new URLSearchParams(location.search).get("seed"));
  return Number.isInteger(value) && value > 0 && value <= 0xffffffff ? value : null;
}

function setStatus(message) {
  messageEl.textContent = message;
}

function cellPosition(r, c) {
  const columnOffset = c % 2 === 0 ? 0 : 0.5;
  return {
    left: `${((1.5 * c) / BOARD_WIDTH_UNITS) * 100}%`,
    top: `${((r + columnOffset) / (HEX_ROWS + 0.5)) * 100}%`,
  };
}

function setupBoardGeometry() {
  boardEl.style.aspectRatio = `${BOARD_WIDTH_UNITS} / ${BOARD_HEIGHT_UNITS}`;
  boardEl.style.setProperty("--hex-w", `${(2 / BOARD_WIDTH_UNITS) * 100}%`);
  boardEl.style.setProperty("--hex-h", `${(Math.sqrt(3) / BOARD_HEIGHT_UNITS) * 100}%`);
}

function tileLabel(veg, r, c) {
  return `${pieceLabel({ kind: "veg", veg })}, column ${c + 1}, row ${r + 1}`;
}

function setTilePosition(element, r, c) {
  const position = cellPosition(r, c);
  const veg = Number(element.dataset.veg);
  element.style.left = position.left;
  element.style.top = position.top;
  element.dataset.r = String(r);
  element.dataset.c = String(c);
  element.setAttribute("aria-label", tileLabel(veg, r, c));
}

function setTileArt(element, veg) {
  element.dataset.veg = String(veg);
  const art = element.querySelector(".hex-tile-art");
  if (art) art.innerHTML = pieceArt({ kind: "veg", veg });
}

function createTileElement(piece, r, c, { spawn = false } = {}) {
  const element = document.createElement("button");
  element.type = "button";
  element.className = "hex-tile";
  element.dataset.id = String(piece.id);
  element.dataset.veg = String(piece.veg);
  element.setAttribute("aria-pressed", "false");
  element.innerHTML = `<span class="hex-tile-face"><span class="hex-tile-art">${pieceArt({
    kind: "veg",
    veg: piece.veg,
  })}</span></span>`;
  setTilePosition(element, r, c);
  if (spawn) element.classList.add("is-spawn");
  return element;
}

function tileAt(r, c) {
  return boardEl.querySelector(`.hex-tile[data-r="${r}"][data-c="${c}"]`);
}

function syncScoreDisplays(score) {
  scoreEl.textContent = formatScore(score);
  goalCurrentEl.textContent = formatScore(score);
  const ratio = state.game ? Math.max(0, Math.min(1, score / state.game.target)) : 0;
  goalBarEl.style.width = `${(ratio * 100).toFixed(2)}%`;
}

function syncMovesDisplay(movesLeft) {
  movesEl.textContent = String(movesLeft);
  movesStatEl.classList.toggle("is-low", movesLeft <= 3);
}

function updateHud() {
  if (!state.game) return;
  syncScoreDisplays(state.game.score);
  syncMovesDisplay(state.game.movesLeft);
}

function setBusy(busy) {
  state.busy = busy;
  boardEl.classList.toggle("is-busy", busy);
  boardEl.setAttribute("aria-busy", busy ? "true" : "false");
  boardAreaEl.classList.toggle("is-busy", busy);
  const playable = Boolean(state.game) && state.game.outcome === "playing";
  hintButton.disabled = busy || !playable;
  newButton.disabled = busy;
}

function clearHint() {
  if (state.hintTimer) {
    window.clearTimeout(state.hintTimer);
    state.hintTimer = 0;
  }
  for (const element of state.hintEls) element.classList.remove("is-hint");
  state.hintEls = [];
}

function clearSelection() {
  state.selected = null;
  for (const element of state.tileEls.values()) {
    element.classList.remove("is-selected", "is-neighbor");
    element.setAttribute("aria-pressed", "false");
  }
}

function chooseCell(r, c) {
  clearHint();
  clearSelection();
  const tile = tileAt(r, c);
  if (!tile) return;
  state.selected = { r, c };
  tile.classList.add("is-selected");
  tile.setAttribute("aria-pressed", "true");
  const neighbors = hexNeighbors(r, c);
  for (const neighbor of neighbors) tileAt(neighbor.r, neighbor.c)?.classList.add("is-neighbor");
  const name = pieceLabel({ kind: "veg", veg: Number(tile.dataset.veg) });
  setStatus(
    `${name} selected. ${neighbors.length} neighboring hex${neighbors.length === 1 ? "" : "es"} highlighted — choose one to swap.`,
  );
}

function renderBoard() {
  state.tileEls.clear();
  state.selected = null;
  state.hintEls = [];
  boardEl.replaceChildren();
  const fragment = document.createDocumentFragment();

  for (let r = 0; r < HEX_ROWS; r += 1) {
    for (let c = 0; c < HEX_COLS; c += 1) {
      const cell = document.createElement("div");
      cell.className = `hex-cell${(r + c) % 2 === 0 ? " is-alt" : ""}`;
      cell.dataset.r = String(r);
      cell.dataset.c = String(c);
      cell.setAttribute("aria-hidden", "true");
      const position = cellPosition(r, c);
      cell.style.left = position.left;
      cell.style.top = position.top;
      fragment.append(cell);
    }
  }

  for (let r = 0; r < HEX_ROWS; r += 1) {
    for (let c = 0; c < HEX_COLS; c += 1) {
      const piece = state.game.board[r][c];
      if (!piece) continue;
      const tile = createTileElement(piece, r, c);
      state.tileEls.set(piece.id, tile);
      fragment.append(tile);
    }
  }
  boardEl.append(fragment);
}

function syncTilesFromGame() {
  const present = new Set();
  for (let r = 0; r < HEX_ROWS; r += 1) {
    for (let c = 0; c < HEX_COLS; c += 1) {
      const piece = state.game.board[r][c];
      if (!piece) continue;
      present.add(piece.id);
      let tile = state.tileEls.get(piece.id);
      if (!tile) {
        tile = createTileElement(piece, r, c);
        boardEl.append(tile);
        state.tileEls.set(piece.id, tile);
      }
      if (Number(tile.dataset.veg) !== piece.veg) setTileArt(tile, piece.veg);
      setTilePosition(tile, r, c);
      tile.classList.remove("is-spawn", "is-matched", "is-clearing", "is-hint", "is-nudged", "is-selected", "is-neighbor");
      tile.setAttribute("aria-pressed", "false");
    }
  }
  for (const [id, tile] of state.tileEls) {
    if (!present.has(id)) {
      tile.remove();
      state.tileEls.delete(id);
    }
  }
}

function closeResult() {
  overlayRoot.replaceChildren();
  appEl.inert = false;
  state.resultOpen = false;
  appEl.classList.remove("has-result");
}

function showResult() {
  const game = state.game;
  if (!game) return;
  const won = game.outcome === "won";
  const movesToSpare = game.movesLeft;
  const title = won ? "Line complete" : "Out of moves";
  const message = won
    ? movesToSpare > 0
      ? `Goal complete with ${movesToSpare} ${movesToSpare === 1 ? "move" : "moves"} to spare.`
      : "Goal complete on your last move."
    : `You scored ${formatScore(game.score)} of ${formatScore(game.target)}.`;

  const overlay = document.createElement("div");
  overlay.className = `hex-result-overlay${won ? " is-win" : " is-loss"}`;
  overlay.innerHTML = `
    <div class="hex-result-card" role="dialog" aria-modal="true" aria-labelledby="hex-result-title" aria-describedby="hex-result-message">
      <div class="hex-result-mark" aria-hidden="true">${icon(won ? "check" : "moves")}</div>
      <p class="eyebrow">${won ? "Hex playtest complete" : "Hex playtest"}</p>
      <h2 id="hex-result-title">${title}</h2>
      <p class="hex-result-message" id="hex-result-message">${message}</p>
      <div class="hex-result-score"><span>Score</span><strong>${formatScore(game.score)}</strong></div>
      <div class="hex-result-actions">
        <button class="hex-btn hex-btn-primary" type="button" data-hex-action="new">Play a new board</button>
        <a class="hex-result-link" href="./index.html">Back to the square game</a>
      </div>
    </div>
  `;
  overlayRoot.replaceChildren(overlay);
  appEl.inert = true;
  state.resultOpen = true;
  appEl.classList.add("has-result");
  state.busy = true;
  requestAnimationFrame(() => {
    overlay.classList.add("is-visible");
    overlay.querySelector(".hex-btn-primary")?.focus({ preventScroll: true });
  });
}

function startNewBoard(seed = randomSeed()) {
  const cameFromResult = state.resultOpen;
  closeResult();
  clearHint();
  clearSelection();
  state.game = new HexGame({ seed });
  renderBoard();
  targetEl.textContent = formatScore(state.game.target);
  updateHud();
  setBusy(false);
  setStatus(`New board. Reach ${formatScore(state.game.target)} in ${HEX_MOVES} moves.`);
  appEl.dataset.hexReady = "true";
  if (cameFromResult) {
    requestAnimationFrame(() => boardEl.querySelector(".hex-tile")?.focus({ preventScroll: true }));
  }
}

function markHint() {
  if (state.busy || !state.game || state.game.outcome !== "playing") return;
  clearHint();
  clearSelection();
  const hint = state.game.getHint();
  if (!hint) {
    setStatus("No legal swap is available. Start a new board.");
    return;
  }
  const first = tileAt(hint.a.r, hint.a.c);
  const second = tileAt(hint.b.r, hint.b.c);
  state.hintEls = [first, second].filter(Boolean);
  for (const tile of state.hintEls) tile.classList.add("is-hint");
  setStatus(`Hint: swap these two hexes. They can score ${formatScore(hint.gain)} points.`);
  state.hintTimer = window.setTimeout(() => {
    clearHint();
    if (!state.selected && !state.busy) setStatus("Tap two neighboring hexes to swap.");
  }, 3000);
}

async function playEvent(event) {
  if (event.type === "swap") {
    for (const move of event.moves) {
      const tile = state.tileEls.get(move.id);
      if (tile) setTilePosition(tile, move.to.r, move.to.c);
    }
    await wait(TIMING.swap);
    return;
  }

  if (event.type === "clear") {
    const cascade = event.depth > 2;
    const hold = cascade ? TIMING.cascadeHold : TIMING.hold;
    const clear = cascade ? TIMING.cascadeClear : TIMING.clear;
    const tiles = event.cells.map((cell) => state.tileEls.get(cell.id)).filter(Boolean);
    for (const tile of tiles) {
      tile.classList.remove("is-selected", "is-neighbor", "is-hint");
      tile.setAttribute("aria-pressed", "false");
      tile.classList.add("is-matched");
    }
    await wait(hold);
    for (const tile of tiles) {
      tile.classList.remove("is-matched");
      tile.classList.add("is-clearing");
    }
    await wait(clear);
    for (const cell of event.cells) {
      const tile = state.tileEls.get(cell.id);
      tile?.remove();
      state.tileEls.delete(cell.id);
    }
    syncScoreDisplays(event.score);
    return;
  }

  if (event.type === "fall") {
    const cascade = event.moves.length > 6 || event.spawns.length > 6;
    const fall = cascade ? TIMING.cascadeFall : TIMING.fall;
    for (const move of event.moves) {
      const tile = state.tileEls.get(move.id);
      if (tile) setTilePosition(tile, move.to.r, move.to.c);
    }
    for (const spawn of event.spawns) {
      const tile = createTileElement(spawn, spawn.to.r, spawn.to.c, { spawn: true });
      state.tileEls.set(spawn.id, tile);
      boardEl.append(tile);
    }
    await wait(fall);
    for (const spawn of event.spawns) state.tileEls.get(spawn.id)?.classList.remove("is-spawn");
    return;
  }

  if (event.type === "shuffle") {
    for (const cell of event.cells) {
      const tile = state.tileEls.get(cell.id);
      if (!tile) continue;
      setTileArt(tile, cell.veg);
      setTilePosition(tile, Number(tile.dataset.r), Number(tile.dataset.c));
    }
    setStatus("No legal swaps left on that board — the hexes reshuffled.");
    await wait(TIMING.shuffle);
  }
}

async function attemptSwap(a, b) {
  if (state.busy || !state.game || state.game.outcome !== "playing") return;
  const first = tileAt(a.r, a.c);
  const second = tileAt(b.r, b.c);
  if (!first || !second) return;
  const result = state.game.attemptSwap(a, b);

  if (!result.valid) {
    setBusy(true);
    first.classList.add("is-nudged");
    second.classList.add("is-nudged");
    await wait(TIMING.nudge);
    first.classList.remove("is-nudged");
    second.classList.remove("is-nudged");
    setBusy(false);
    setStatus("Those two hexes do not make a line. Try another highlighted neighbor.");
    return;
  }

  clearHint();
  clearSelection();
  setBusy(true);
  syncMovesDisplay(state.game.movesLeft);
  for (const event of result.events) await playEvent(event);
  syncTilesFromGame();
  updateHud();
  const waves = result.events.filter((event) => event.type === "clear");
  const cleared = waves.reduce((sum, event) => sum + event.cells.length, 0);
  const summary = `Cleared ${cleared} hex${cleared === 1 ? "" : "es"} in ${waves.length} wave${waves.length === 1 ? "" : "s"}.`;

  if (result.outcome !== "playing") {
    setStatus(summary);
    await wait(TIMING.result);
    showResult();
    return;
  }

  setStatus(summary);
  setBusy(false);
}

function handleBoardClick(event) {
  const tile = event.target.closest(".hex-tile");
  if (state.busy) return;
  if (!tile) {
    if (state.selected) {
      clearSelection();
      setStatus("Tap two neighboring hexes to swap.");
    }
    return;
  }
  const cell = { r: Number(tile.dataset.r), c: Number(tile.dataset.c) };
  if (!state.selected) {
    chooseCell(cell.r, cell.c);
    return;
  }
  if (sameCell(state.selected, cell)) {
    clearSelection();
    setStatus("Tap two neighboring hexes to swap.");
    return;
  }
  if (hexAdjacent(state.selected, cell)) {
    void attemptSwap(state.selected, cell);
    return;
  }
  chooseCell(cell.r, cell.c);
}

function handleActionClick(event) {
  const button = event.target.closest("[data-hex-action]");
  if (!button || button.disabled) return;
  const action = button.dataset.hexAction;
  if (action === "hint") {
    markHint();
    return;
  }
  if (action === "new" && (!state.busy || button.closest(".hex-result-overlay"))) {
    startNewBoard();
  }
}

function init() {
  document.querySelector("[data-hex-brand]").innerHTML = brandMark();
  document.querySelector("[data-hex-back-icon]").innerHTML = icon("arrowLeft");
  document.querySelector("[data-hex-hint-icon]").innerHTML = icon("sparkle");
  document.querySelector("[data-hex-new-icon]").innerHTML = icon("restart");
  goalIconEl.innerHTML = icon("leaf");
  setupBoardGeometry();
  boardEl.addEventListener("click", handleBoardClick);
  document.addEventListener("click", handleActionClick);
  startNewBoard(requestedSeed() ?? randomSeed());
}

init();
