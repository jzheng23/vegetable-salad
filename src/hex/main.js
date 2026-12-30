import {
  SaladGame,
  GOAL_LABELS,
  HEX_CELLS,
  HEX_COLS,
  HEX_ROWS,
  hexAdjacent,
  hexCellExists,
  hexNeighbors,
} from "./engine.js";
import { LEVELS } from "./levels.js";
import {
  brandMark,
  dressingOverlayInner,
  icon,
  pieceArt,
  pieceLabel,
  saladBowlSvg,
  wrapOverlayInner,
} from "../ui/art.js";
import {
  HEX_FIRST_LEVEL,
  HEX_LAST_LEVEL,
  HEX_LEVEL_COUNT,
  countCompletedInRange,
  isLevelComplete,
  isLevelUnlocked,
  loadSave,
  nextUnfinishedLevelInRange,
  recordCompletion,
  writeSave,
} from "../ui/save.js";
import { SoundBoard } from "../ui/audio.js";
import {
  fitNumberText,
  formatClock,
  formatExact,
  formatScore,
  hudNumberClass,
} from "../ui/format.js";
import { APP_VERSION_LABEL } from "../version.js";

const root = document.querySelector("#app");
const liveRegion = document.querySelector("#live");
const sound = new SoundBoard();
const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
const requestedTimerSeconds = Number(new URLSearchParams(window.location.search).get("timerSeconds"));
const QUERY_TIMER_SECONDS =
  Number.isInteger(requestedTimerSeconds) && requestedTimerSeconds > 0 && requestedTimerSeconds <= 10800
    ? requestedTimerSeconds
    : null;
const requestedIdleSeconds = Number(new URLSearchParams(window.location.search).get("idleSeconds"));
const IDLE_PAUSE_AFTER_MS =
  (Number.isInteger(requestedIdleSeconds) && requestedIdleSeconds > 0 && requestedIdleSeconds <= 600
    ? requestedIdleSeconds
    : 60) * 1000;

const LEVEL_BY_ID = new Map(LEVELS.map((level) => [level.id, level]));
const BOARD_WIDTH_UNITS = 1.5 * (HEX_COLS - 1) + 2;
const BOARD_ROW_UNITS = HEX_ROWS;
const requestedSeed = Number(new URLSearchParams(window.location.search).get("seed"));
const QUERY_SEED = Number.isInteger(requestedSeed) && requestedSeed > 0 && requestedSeed <= 0xffffffff ? requestedSeed : null;

const DEFAULT_BOARD_HELP = "Tap two neighboring vegetables, or swipe one toward the other.";
const KEYBOARD_BOARD_HELP = "Arrow keys move the hex cursor. Enter selects or swaps. Escape clears the selection.";
const HELP_ICON = `<svg class="icon" viewBox="0 0 40 40" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><circle cx="20" cy="20" r="14.5"/><path d="M15.4 15.7a5.1 5.1 0 1 1 7.6 4.4c-1.6.9-2.6 2-2.6 3.7"/><path d="M20.4 28.4v.2"/></svg>`;

function createInitialState() {
  const save = loadSave();
  sound.setMuted(save.muted);
  const now = performance.now();
  return {
    save,
    view: "home",
    levelId: null,
    game: null,
    busy: false,
    selected: null,
    keyboardMode: false,
    keyCell: { r: 4, c: 4 },
    pointer: null,
    lastActivityAt: now,
    timer: {
      elapsedMs: save.timerElapsedSeconds * 1000,
      lastTick: now,
      idle: false,
      reminderShown: false,
      breakPresented: false,
      intervalId: null,
    },
    timerReminderOpen: false,
    display: { movesLeft: 0, score: 0, dressingLeft: 0, mushroomsCollected: 0 },
    els: {},
  };
}

let appState = createInitialState();
let announceTimer = null;

// ---------------------------------------------------------------------------
// Small utilities
// ---------------------------------------------------------------------------

const reduced = () => reducedMotionQuery.matches;
const wait = (milliseconds) => new Promise((resolve) => setTimeout(resolve, milliseconds));
const sameCell = (a, b) => Boolean(a && b && a.r === b.r && a.c === b.c);
const adjacent = (a, b) => Boolean(a && b && hexAdjacent(a, b));
const hexShift = (column) => (column % 2 === 0 ? 0 : 0.5);
const cellCenterPercent = (row, column) => ({
  x: ((1.5 * column + 1) / BOARD_WIDTH_UNITS) * 100,
  y: ((row + hexShift(column) + 0.5) / BOARD_ROW_UNITS) * 100,
});
function setCellVars(element, row, column) {
  if (!element) return;
  element.style.setProperty("--r", row);
  element.style.setProperty("--c", column);
  element.style.setProperty("--shift", hexShift(column));
}
const goalNames = { score: "Score", dressing: "Dressing", mushrooms: "Mushrooms" };

function announce(message) {
  window.clearTimeout(announceTimer);
  liveRegion.textContent = "";
  announceTimer = window.setTimeout(() => {
    liveRegion.textContent = message;
  }, 30);
}

function randomSeed() {
  try {
    const values = new Uint32Array(1);
    globalThis.crypto.getRandomValues(values);
    return values[0] || 1;
  } catch {
    return ((Date.now() & 0xffffffff) ^ Math.floor(Math.random() * 0xffffffff)) >>> 0 || 1;
  }
}

function goalTitle(level) {
  if (level.goals.includes("score")) return GOAL_LABELS.score;
  if (level.goals.includes("dressing") && level.goals.includes("mushrooms")) return "Dress & gather";
  if (level.goals.includes("dressing")) return GOAL_LABELS.dressing;
  return GOAL_LABELS.mushrooms;
}

function levelDressingTotal(level) {
  return (level.dressing ?? []).reduce((sum, entry) => sum + entry[2], 0);
}

function isMuted() {
  return appState.save.muted;
}

// ---------------------------------------------------------------------------
// Shared interface pieces
// ---------------------------------------------------------------------------

function soundButtonMarkup() {
  const muted = isMuted();
  return `<button class="icon-btn sound-toggle" type="button" data-action="toggle-sound" aria-label="${muted ? "Turn sound on" : "Mute sound"}" aria-pressed="${muted}" title="${muted ? "Turn sound on" : "Mute sound"}">${icon(muted ? "soundOff" : "soundOn")}</button>`;
}

function updateSoundButtons() {
  const muted = isMuted();
  for (const button of root.querySelectorAll('[data-action="toggle-sound"]')) {
    button.innerHTML = icon(muted ? "soundOff" : "soundOn");
    button.setAttribute("aria-label", muted ? "Turn sound on" : "Mute sound");
    button.setAttribute("title", muted ? "Turn sound on" : "Mute sound");
    button.setAttribute("aria-pressed", String(muted));
  }
}

function brandBlock() {
  return `<div class="brand">${brandMark()}<span class="brand-name">Vegetable Salad</span><span class="version-tag" title="Game version">${APP_VERSION_LABEL}</span></div>`;
}

function helpLinkMarkup({ newTab = false } = {}) {
  const target = newTab ? ' target="_blank" rel="noopener"' : "";
  const label = newTab ? "How to play — opens in a new tab" : "How to play";
  return `<a class="help-link" href="./help.html?from=hex"${target} aria-label="${label}" title="How to play">${HELP_ICON}<span>Help</span></a>`;
}

function topbarMarkup({ back = false, helpInNewTab = false } = {}) {
  return `
    <header class="topbar">
      ${back ? `<button class="back-btn" type="button" data-action="home" aria-label="Back to the hex level list">${icon("arrowLeft")}<span>Levels</span></button>` : `<span class="topbar-spacer" aria-hidden="true"></span>`}
      ${brandBlock()}
      <div class="topbar-actions">
        ${helpLinkMarkup({ newTab: helpInNewTab })}
        ${soundButtonMarkup()}
      </div>
    </header>
  `;
}

function modeSwitchMarkup(active) {
  return `
    <nav class="mode-switch" aria-label="Switch between square and hex mode">
      <a class="mode-switch-option${active === "square" ? " is-active" : ""}" href="./index.html"${active === "square" ? ' aria-current="page"' : ""}>
        <span>Square</span><span class="mode-switch-levels">1–24</span>
      </a>
      <a class="mode-switch-option${active === "hex" ? " is-active" : ""}" href="./hex.html"${active === "hex" ? ' aria-current="page"' : ""}>
        <span>Hex</span><span class="mode-switch-levels">25–49</span>
      </a>
    </nav>
  `;
}

/**
 * Lay the 25 hex levels out as a hex-shaped board. Reading top to bottom, the
 * nine visual rows have 1, 2, 3, 4, 5, 4, 3, 2, 1 buttons and levels run in
 * order from 25 to 49. The result is nine columns with that same 1-2-3-4-5-4-3-2-1
 * count, staggered so every button is a hex in a honeycomb.
 */
function buildHexLevelLayout() {
  const rowLengths = [1, 2, 3, 4, 5, 4, 3, 2, 1];
  const columns = Array.from({ length: 9 }, () => []);
  let levelIndex = 0;
  for (const length of rowLengths) {
    const firstColumn = 4 - (length - 1);
    const lastColumn = 4 + (length - 1);
    for (let column = firstColumn; column <= lastColumn; column += 2) {
      columns[column].push(levelIndex);
      levelIndex += 1;
    }
  }
  const layout = Array.from({ length: 25 }, () => ({ column: 0, slot: 0 }));
  columns.forEach((indices, column) => {
    indices.forEach((index, row) => {
      layout[index] = { column, slot: row - (indices.length - 1) / 2 };
    });
  });
  return layout;
}

const HEX_LEVEL_LAYOUT = buildHexLevelLayout();

// ---------------------------------------------------------------------------
// Home / level picker
// ---------------------------------------------------------------------------

function renderHome() {
  appState.timerReminderOpen = false;
  appState.view = "home";
  appState.levelId = null;
  appState.game = null;
  appState.busy = false;
  appState.selected = null;
  appState.pointer = null;
  appState.els = {};
  document.title = "Hex Levels · Vegetable Salad";
  root.className = "app view-home view-hex";

  const completedCount = countCompletedInRange(appState.save, HEX_FIRST_LEVEL, HEX_LAST_LEVEL);
  const next = nextUnfinishedLevelInRange(appState.save, HEX_FIRST_LEVEL, HEX_LAST_LEVEL);
  const allUnlocked = Boolean(appState.save.unlockAll);
  const timerSummary = appState.save.timerEnabled ? formatClock(appState.save.timerLimitSeconds) : "Off";
  const buttons = LEVELS.map((level, index) => {
    const position = HEX_LEVEL_LAYOUT[index];
    const complete = isLevelComplete(appState.save, level.id);
    const unlocked = isLevelUnlocked(appState.save, level.id);
    const isNext = next === level.id;
    const classes = ["level-btn", complete ? "is-complete" : "", unlocked ? "is-open" : "is-locked", isNext ? "is-next" : ""]
      .filter(Boolean)
      .join(" ");
    const label = complete
      ? `Level ${level.id}, complete. Play again.`
      : unlocked
        ? `Level ${level.id}, available.`
        : `Level ${level.id}, locked.`;
    const badge = complete
      ? `<span class="level-badge level-check">${icon("check")}</span>`
      : unlocked
        ? isNext
          ? `<span class="level-badge level-next-dot" aria-hidden="true"></span>`
          : ""
        : `<span class="level-badge level-lock">${icon("lock")}</span>`;
    return `<button class="${classes}" type="button" data-action="start-level" data-level="${level.id}" style="--hex-column:${position.column};--hex-slot:${position.slot}" aria-label="${label}" ${unlocked ? "" : "disabled"}>
      <span class="level-number">${String(level.id).padStart(2, "0")}</span>
      ${badge}
    </button>`;
  }).join("");

  root.innerHTML = `
    <div class="home-shell">
      ${topbarMarkup()}
      <main class="home-main">
        <section class="hero" aria-labelledby="home-title">
          <div class="hero-copy">
            <p class="eyebrow">A fresh little puzzle · Hex chapter</p>
            <h1 id="home-title">Vegetable<br><em>Salad</em></h1>
            <p class="hero-sub">Match, swap, and clear your way across the hex garden.</p>
            <p class="hero-byline">by <strong>Jian Zheng</strong></p>
            <p class="mode-blurb"><span class="hex-pill" aria-hidden="true">Hex</span> Levels 25–49 · 25 puzzles on a 61-cell hex island</p>
          </div>
          <div class="hero-art">${saladBowlSvg()}</div>
        </section>
        <section class="levels-panel" aria-labelledby="levels-title">
          <div class="levels-head">
            <div>
              <p class="eyebrow">25 handcrafted hex puzzles</p>
              <h2 id="levels-title">Choose a hex level</h2>
            </div>
            <p class="level-progress" aria-live="polite">${completedCount} <span>/ ${HEX_LEVEL_COUNT} complete</span></p>
          </div>
          ${modeSwitchMarkup("hex")}
          <div class="level-grid is-hex-grid" role="group" aria-label="Hex level board, levels 25 to 49">${buttons}</div>
          <div class="levels-footer-row">
            <p class="levels-foot">Progress is saved on this device.</p>
            <div class="levels-quick-settings">
              <button class="timer-settings-btn" type="button" data-action="open-timer-settings" data-enabled="${appState.save.timerEnabled}" aria-label="Break timer settings, ${appState.save.timerEnabled ? formatClock(appState.save.timerLimitSeconds) : "off"}" title="Break timer settings">
                ${icon("clock", "timer-icon")}
                <span class="timer-settings-label">Timer</span>
                <span class="timer-settings-value" data-timer-summary>${timerSummary}</span>
              </button>
              <button class="unlock-toggle" type="button" role="switch" aria-checked="${allUnlocked}" data-action="toggle-unlock-all" aria-label="Unlock all levels" title="Unlock every level for free play">
                <span class="unlock-switch" aria-hidden="true"><span></span></span>
                <span class="unlock-label">Unlock all levels</span>
              </button>
            </div>
          </div>
        </section>
      </main>
      <footer class="home-footer">Just the puzzle. No lives, purchases, ads, or streaks.</footer>
    </div>
  `;
  window.scrollTo({ top: 0, behavior: "auto" });
}

// ---------------------------------------------------------------------------
// Play view
// ---------------------------------------------------------------------------

function goalLinesMarkup(level) {
  return level.goals
    .map((goal) => {
      const iconName = goal === "score" ? "score" : goal === "dressing" ? "drop" : "mushroom";
      let current = "0";
      let total = "";
      if (goal === "score") {
        total = formatScore(level.target);
      } else if (goal === "dressing") {
        total = String(levelDressingTotal(level));
      } else {
        total = String(level.mushrooms.length);
      }
      return `
        <div class="goal-line" data-goal-line="${goal}">
          <span class="goal-icon">${icon(iconName)}</span>
          <div class="goal-copy">
            <div class="goal-name-row">
              <span class="goal-name">${goalNames[goal]}</span>
              <span class="goal-value"><strong data-goal-current="${goal}">${current}</strong><span class="goal-of">/ <span data-goal-total="${goal}">${total}</span></span></span>
            </div>
            <div class="goal-bar" aria-hidden="true"><i data-goal-bar="${goal}"></i></div>
          </div>
        </div>
      `;
    })
    .join("");
}

function hudMarkup(level) {
  return `
    <section class="hud" aria-label="Level status">
      <div class="hud-card hud-goal">
        <span class="hud-label">Goal</span>
        <div class="goal-lines">${goalLinesMarkup(level)}</div>
      </div>
      <div class="hud-card hud-moves">
        <span class="hud-label">Moves left</span>
        <strong class="hud-value" data-hud="moves">${level.moves}</strong>
      </div>
      <div class="hud-card hud-score">
        <span class="hud-label">Score</span>
        <strong class="hud-value" data-hud="score">0</strong>
      </div>
    </section>
  `;
}

function cellsMarkup() {
  let markup = "";
  for (const { r, c } of HEX_CELLS) {
    markup += `<div class="cell hex-cell${(r + c) % 2 === 1 ? " is-alt" : ""}" style="--r:${r};--c:${c};--shift:${hexShift(c)}" aria-hidden="true"></div>`;
  }
  return markup;
}

function renderPlay() {
  const level = LEVEL_BY_ID.get(appState.levelId);
  appState.view = "play";
  document.title = `Level ${level.id} · Hex · Vegetable Salad`;
  root.className = "app view-play view-hex";
  root.innerHTML = `
    <div class="play-shell">
      ${topbarMarkup({ back: true, helpInNewTab: true })}
      <main class="play-layout">
        <div class="level-intro">
          <div class="level-intro-top">
            <p class="eyebrow">Hex level ${String(level.id).padStart(2, "0")} <span class="eyebrow-sep">/</span> ${HEX_LAST_LEVEL}</p>
            <div class="timer-chip" id="level-timer" role="timer" aria-label="Time remaining" ${appState.save.timerEnabled ? "" : "hidden"}>
              ${icon("clock", "timer-icon")}
              <span data-timer-value>${formatClock(timerRemainingSeconds())}</span>
            </div>
          </div>
          <h1>${goalTitle(level)}</h1>
        </div>
        ${hudMarkup(level)}
        <aside class="tip-box" aria-label="Tip">
          <span class="tip-icon">${icon("leaf")}</span>
          <p>${level.tip}</p>
        </aside>
        <section class="board-area" aria-label="Puzzle board">
          <div class="board-frame">
            <div class="board" tabindex="0" role="application" aria-label="Level ${level.id} hex puzzle board. ${goalTitle(level)}. Use arrow keys to move, Enter to select or swap, or use a mouse or touch." aria-describedby="board-help">
              <div class="cells" aria-hidden="true">${cellsMarkup()}</div>
              <div class="tile-layer"></div>
              <div class="dressing-layer" aria-hidden="true"></div>
              <div class="wrap-layer" aria-hidden="true"></div>
              <div class="fx-layer" aria-hidden="true"></div>
              <div class="drag-target" aria-hidden="true"></div>
              <div class="key-cursor" aria-hidden="true"></div>
            </div>
          </div>
          <p class="board-help" id="board-help">${DEFAULT_BOARD_HELP}</p>
        </section>
      </main>
    </div>
  `;
  mountBoard();
  window.scrollTo({ top: 0, behavior: "auto" });
}

function startLevel(id) {
  const level = LEVEL_BY_ID.get(id);
  if (!level || appState.busy) return;
  if (!isLevelUnlocked(appState.save, id)) return;
  sound.unlock();
  appState.levelId = id;
  appState.game = new SaladGame(level, { seed: QUERY_SEED ?? randomSeed() });
  appState.busy = false;
  appState.selected = null;
  appState.pointer = null;
  appState.keyboardMode = false;
  appState.keyCell = { r: 4, c: 4 };
  appState.display = {
    movesLeft: level.moves,
    score: 0,
    dressingLeft: appState.game.dressingTotal,
    mushroomsCollected: 0,
  };
  renderPlay();
  appState.timer.lastTick = performance.now();
  maybeShowTimeUpReminder();
}

// ---------------------------------------------------------------------------
// Board DOM and animations
// ---------------------------------------------------------------------------

function tileById(id) {
  return appState.els.tileLayer?.querySelector(`.tile[data-id="${id}"]`) ?? null;
}

function tileAt(r, c) {
  return appState.els.tileLayer?.querySelector(`.tile[data-r="${r}"][data-c="${c}"]`) ?? null;
}

function overlayAt(layer, r, c) {
  return layer?.querySelector(`[data-r="${r}"][data-c="${c}"]`) ?? null;
}

function createTile(piece, row, col, { instant = false, created = false } = {}) {
  const element = document.createElement("div");
  const specialClass = piece.kind === "veg" && piece.special ? ` special-${piece.special}` : "";
  element.className = `tile${piece.kind === "mushroom" ? " is-mushroom" : ""}${specialClass}${created ? " is-created" : ""}${instant ? " no-transition" : ""}`;
  element.dataset.id = String(piece.id);
  element.dataset.r = String(row);
  element.dataset.c = String(col);
  element.style.setProperty("--x", col);
  element.style.setProperty("--y", row);
  element.style.setProperty("--shift", hexShift(col));
  element.setAttribute("role", "img");
  element.setAttribute("aria-label", pieceLabel(piece));
  element.innerHTML = `<div class="tile-inner">${pieceArt(piece)}</div>`;
  return element;
}

function placeTile(element, row, col, milliseconds = null) {
  if (!element) return;
  if (milliseconds !== null) {
    element.style.transitionDuration = `${milliseconds}ms`;
  }
  element.style.setProperty("--x", col);
  element.style.setProperty("--y", row);
  element.style.setProperty("--shift", hexShift(col));
  element.dataset.r = String(row);
  element.dataset.c = String(col);
}

function buildOverlays() {
  const dressingFragment = document.createDocumentFragment();
  const wrapFragment = document.createDocumentFragment();
  for (const { r, c } of HEX_CELLS) {
    const dressing = document.createElement("div");
    dressing.className = "dressing-overlay no-transition";
    dressing.dataset.r = String(r);
    dressing.dataset.c = String(c);
    setCellVars(dressing, r, c);
    dressing.dataset.layers = "0";
    dressing.innerHTML = dressingOverlayInner();
    dressingFragment.append(dressing);

    const wrap = document.createElement("div");
    wrap.className = "wrap-overlay no-transition";
    wrap.dataset.r = String(r);
    wrap.dataset.c = String(c);
    setCellVars(wrap, r, c);
    wrap.dataset.layers = "0";
    wrap.innerHTML = wrapOverlayInner();
    wrapFragment.append(wrap);
  }
  appState.els.dressingLayer.replaceChildren(dressingFragment);
  appState.els.wrapLayer.replaceChildren(wrapFragment);
}

function setOverlayLayers(layer, r, c, layers) {
  const overlay = overlayAt(layer, r, c);
  if (overlay) overlay.dataset.layers = String(layers);
}

function syncOverlays({ instant = false } = {}) {
  const game = appState.game;
  if (!game || !appState.els.dressingLayer) return;
  if (instant) {
    for (const overlay of root.querySelectorAll(".dressing-overlay, .wrap-overlay")) overlay.classList.add("no-transition");
  }
  for (const { r, c } of HEX_CELLS) {
    setOverlayLayers(appState.els.dressingLayer, r, c, game.dressing[r][c]);
    setOverlayLayers(appState.els.wrapLayer, r, c, game.wraps[r][c]);
  }
  if (instant) {
    void appState.els.board.offsetWidth;
    for (const overlay of root.querySelectorAll(".dressing-overlay, .wrap-overlay")) overlay.classList.remove("no-transition");
  }
}

function mountBoard() {
  const board = root.querySelector(".board");
  const tileLayer = board.querySelector(".tile-layer");
  appState.els = {
    board,
    tileLayer,
    dressingLayer: board.querySelector(".dressing-layer"),
    wrapLayer: board.querySelector(".wrap-layer"),
    fxLayer: board.querySelector(".fx-layer"),
    dragTarget: board.querySelector(".drag-target"),
    keyCursor: board.querySelector(".key-cursor"),
    boardHelp: root.querySelector("#board-help"),
    backButton: root.querySelector(".back-btn"),
  };
  const fragment = document.createDocumentFragment();
  for (const { r, c } of HEX_CELLS) {
    const piece = appState.game.board[r][c];
    if (piece) fragment.append(createTile(piece, r, c, { instant: true }));
  }
  tileLayer.replaceChildren(fragment);
  buildOverlays();
  syncOverlays({ instant: true });
  updateHud();
  updateTimerDisplay();
  updateSelectionUI();
  updateKeyboardCursor();
  bindBoardInput(board);
  setBoardBusy(false);
  void board.offsetWidth;
  for (const tile of tileLayer.querySelectorAll(".tile.no-transition")) tile.classList.remove("no-transition");
}

// ---------------------------------------------------------------------------
// HUD
// ---------------------------------------------------------------------------

function bump(element) {
  if (!element || reduced() || typeof element.animate !== "function") return;
  element.animate(
    [
      { transform: "scale(1)" },
      { transform: "scale(1.1)" },
      { transform: "scale(1)" },
    ],
    { duration: 230, easing: "ease-out" },
  );
}

function updateHud({ bumpScore = false } = {}) {
  const game = appState.game;
  if (!game || !appState.els.board) return;
  const display = appState.display;

  const movesElement = root.querySelector('[data-hud="moves"]');
  if (movesElement) {
    movesElement.textContent = String(display.movesLeft);
    movesElement.closest(".hud-moves")?.classList.toggle("is-low", display.movesLeft <= 3);
  }
  const scoreElement = root.querySelector('[data-hud="score"]');
  if (scoreElement) {
    const nextScore = formatScore(display.score);
    const scoreChanged = scoreElement.textContent !== nextScore;
    fitNumberText(scoreElement, display.score);
    if (scoreChanged && bumpScore) bump(scoreElement);
  }

  for (const goal of game.level.goals) {
    let current;
    let total;
    if (goal === "score") {
      current = display.score;
      total = game.level.target;
    } else if (goal === "dressing") {
      total = game.dressingTotal;
      current = total - display.dressingLeft;
    } else {
      total = game.mushroomsTotal;
      current = display.mushroomsCollected;
    }
    const currentElement = root.querySelector(`[data-goal-current="${goal}"]`);
    if (currentElement) fitNumberText(currentElement, current);
    const bar = root.querySelector(`[data-goal-bar="${goal}"]`);
    if (bar) {
      const ratio = total > 0 ? Math.max(0, Math.min(1, current / total)) : 0;
      bar.style.width = `${(ratio * 100).toFixed(2)}%`;
    }
  }
}

function refitVisibleScores() {
  if (appState.view !== "play" || !appState.game) return;
  updateHud();
  const resultScore = root.querySelector(".result-score strong");
  if (resultScore) fitNumberText(resultScore, appState.game.score);
}

function updateDisplayFromEvent(event) {
  for (const key of ["movesLeft", "score", "dressingLeft", "mushroomsCollected"]) {
    if (event[key] !== undefined) appState.display[key] = event[key];
  }
}

function refreshDisplayFromGame() {
  const game = appState.game;
  appState.display = {
    movesLeft: game.movesLeft,
    score: game.score,
    dressingLeft: game.dressingLeft,
    mushroomsCollected: game.mushroomsCollected,
  };
}

// ---------------------------------------------------------------------------
// Gentle accumulative break timer and reminders
// ---------------------------------------------------------------------------

function timerLimitSeconds() {
  return QUERY_TIMER_SECONDS ?? appState.save.timerLimitSeconds;
}

function timerLimitMs() {
  return timerLimitSeconds() * 1000;
}

function timerRemainingMs() {
  return Math.max(0, timerLimitMs() - appState.timer.elapsedMs);
}

function timerExpired() {
  return timerRemainingMs() <= 0;
}

function timerRemainingSeconds() {
  return Math.max(0, Math.ceil(timerRemainingMs() / 1000));
}

function timerAriaLabel(remainingSeconds) {
  if (remainingSeconds <= 0) return "Time is up";
  const minutes = Math.floor(remainingSeconds / 60);
  const seconds = remainingSeconds % 60;
  return `Time remaining: ${minutes} minute${minutes === 1 ? "" : "s"} ${seconds} second${seconds === 1 ? "" : "s"}`;
}

function updateTimerDisplay() {
  const chip = root.querySelector(".timer-chip");
  const valueElement = root.querySelector("[data-timer-value]");
  const timer = appState.timer;
  if (!chip || !valueElement || !timer) return;
  if (!appState.save.timerEnabled) {
    chip.hidden = true;
    chip.classList.remove("is-low", "is-expired");
    chip.setAttribute("aria-hidden", "true");
    return;
  }
  chip.hidden = false;
  chip.removeAttribute("aria-hidden");
  const remainingMs = timerRemainingMs();
  const remaining = Math.max(0, Math.ceil(remainingMs / 1000));
  const expired = remainingMs <= 0;
  valueElement.textContent = formatClock(remaining);
  chip.classList.toggle("is-low", !expired && remaining <= 60);
  chip.classList.toggle("is-expired", expired);
  chip.setAttribute("aria-label", timerAriaLabel(expired ? 0 : remaining));
  chip.title = expired ? "Break reminder timer finished" : `Break timer: ${formatClock(remaining)} left`;
}

function persistTimerElapsed() {
  const timer = appState.timer;
  if (!timer) return;
  const wholeSeconds = Math.floor(timer.elapsedMs / 1000);
  if (wholeSeconds === appState.save.timerElapsedSeconds) return;
  appState.save = { ...appState.save, timerElapsedSeconds: wholeSeconds };
  writeSave(appState.save);
}

/**
 * Reset the active-time cycle after a break has been taken or acknowledged:
 * leaving the result card of a timed-out level, or going home after the
 * first reminder. Ordinary level changes and home visits never call this.
 */
function resetTimerCycle() {
  const timer = appState.timer;
  if (!timer) return;
  timer.elapsedMs = 0;
  timer.reminderShown = false;
  timer.breakPresented = false;
  timer.idle = false;
  timer.lastTick = performance.now();
  appState.timerReminderOpen = false;
  if (appState.save.timerElapsedSeconds !== 0) {
    appState.save = { ...appState.save, timerElapsedSeconds: 0 };
    writeSave(appState.save);
  }
  updateTimerDisplay();
}

function isTimerCounting() {
  return (
    appState.save.timerEnabled &&
    appState.view === "play" &&
    Boolean(appState.game) &&
    appState.game.outcome === "playing" &&
    document.visibilityState === "visible" &&
    !appState.timer.idle &&
    !appState.timerReminderOpen &&
    !root.querySelector(".result-overlay")
  );
}

function noteUserActivity() {
  appState.lastActivityAt = performance.now();
  if (appState.timer?.idle) {
    appState.timer.idle = false;
    appState.timer.lastTick = performance.now();
  }
}

/**
 * Accumulates active play seconds across levels. Time spent on the home
 * screen, result dialogs, background tabs, or after our idle threshold is not
 * counted. A cycle lasts until its break is completed/acknowledged.
 */
function timerTick() {
  const timer = appState.timer;
  if (!timer) return;
  const now = performance.now();
  const delta = Math.max(0, Math.min(now - timer.lastTick, 1000));
  timer.lastTick = now;
  if (now - appState.lastActivityAt >= IDLE_PAUSE_AFTER_MS) timer.idle = true;
  if (!appState.save.timerEnabled || timer.elapsedMs >= timerLimitMs()) return;
  if (!isTimerCounting()) return;

  const limit = timerLimitMs();
  const previousWholeSecond = Math.floor(timer.elapsedMs / 1000);
  timer.elapsedMs = Math.min(limit, timer.elapsedMs + delta);
  updateTimerDisplay();
  const wholeSecond = Math.floor(timer.elapsedMs / 1000);
  if (wholeSecond !== previousWholeSecond) persistTimerElapsed();
  if (timer.elapsedMs >= limit) {
    persistTimerElapsed();
    maybeShowTimeUpReminder();
  }
}

function maybeShowTimeUpReminder() {
  const timer = appState.timer;
  if (!timer || !appState.save.timerEnabled || !timerExpired() || timer.reminderShown) return;
  if (appState.view !== "play" || !appState.game || appState.game.outcome !== "playing" || appState.busy) return;
  if (root.querySelector(".result-overlay") || root.querySelector(".reminder-overlay")) return;
  const shell = root.querySelector(".play-shell");
  if (!shell) return;

  timer.reminderShown = true;
  timer.breakPresented = true;
  appState.timerReminderOpen = true;
  const limitLabel = formatClock(timerLimitSeconds());
  const overlay = document.createElement("div");
  overlay.className = "reminder-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "reminder-title");
  overlay.setAttribute("aria-describedby", "reminder-message");
  overlay.innerHTML = `
    <div class="reminder-card">
      <div class="reminder-emblem" aria-hidden="true">${icon("cup")}</div>
      <p class="eyebrow">A gentle reminder</p>
      <h2 id="reminder-title">Time's up for now</h2>
      <p class="reminder-message" id="reminder-message">You've reached ${limitLabel}. You can finish this level if you like — when it's done, take a break to stretch, sip some water, and rest your eyes.</p>
      <div class="reminder-actions">
        <button class="btn btn-primary reminder-primary" type="button" data-action="dismiss-time-reminder">Finish this level</button>
        <button class="btn btn-quiet" type="button" data-action="home">Take a break now</button>
      </div>
    </div>
  `;
  shell.append(overlay);
  for (const child of shell.children) {
    if (child !== overlay) child.inert = true;
  }
  requestAnimationFrame(() => {
    overlay.classList.add("is-visible");
    overlay.querySelector(".reminder-primary")?.focus({ preventScroll: true });
  });
}

function dismissTimeReminder() {
  const shell = root.querySelector(".play-shell");
  const overlay = root.querySelector(".reminder-overlay");
  if (!shell || !overlay) return;
  overlay.remove();
  appState.timerReminderOpen = false;
  const resultOverlay = shell.querySelector(".result-overlay");
  for (const child of shell.children) {
    child.inert = Boolean(resultOverlay && child !== resultOverlay);
  }
  appState.els.board?.focus({ preventScroll: true });
  announce("Reminder dismissed. You can finish the level.");
}

function breakNoteMarkup() {
  if (!appState.save.timerEnabled || !timerExpired()) return "";
  return `
    <div class="break-note" role="note">
      <span class="break-note-icon" aria-hidden="true">${icon("cup")}</span>
      <div>
        <strong>Time for a break</strong>
        <p>You've reached ${formatClock(timerLimitSeconds())}. Stretch, sip some water, and rest your eyes before the next puzzle.</p>
      </div>
    </div>
  `;
}

function updateHomeTimerSummary() {
  const button = root.querySelector(".timer-settings-btn");
  if (!button) return;
  const enabled = appState.save.timerEnabled;
  const value = button.querySelector("[data-timer-summary]");
  if (value) value.textContent = enabled ? formatClock(appState.save.timerLimitSeconds) : "Off";
  button.dataset.enabled = String(enabled);
  button.setAttribute(
    "aria-label",
    enabled ? `Break timer settings, ${formatClock(appState.save.timerLimitSeconds)}` : "Break timer settings, off",
  );
}

function applyTimerSettings(enabled, seconds) {
  appState.save = {
    ...appState.save,
    timerEnabled: Boolean(enabled),
    timerLimitSeconds: seconds,
    timerElapsedSeconds: 0,
  };
  writeSave(appState.save);
  const timer = appState.timer;
  timer.elapsedMs = 0;
  timer.reminderShown = false;
  timer.breakPresented = false;
  timer.idle = false;
  timer.lastTick = performance.now();
  appState.timerReminderOpen = false;
  updateTimerDisplay();
  updateHomeTimerSummary();
  announce(
    appState.save.timerEnabled
      ? `Break timer set to ${formatClock(seconds)}.`
      : "Break reminder timer turned off.",
  );
}

function closeTimerSettings(restoreFocus = true) {
  const overlay = root.querySelector(".settings-overlay");
  const shell = root.querySelector(".home-shell");
  if (!overlay) return;
  overlay.remove();
  if (shell) {
    for (const child of shell.children) child.inert = false;
  }
  if (restoreFocus) root.querySelector(".timer-settings-btn")?.focus({ preventScroll: true });
}

function saveTimerSettingsFromForm() {
  const enabledInput = root.querySelector("#timer-enabled");
  const minutesInput = root.querySelector("#timer-minutes");
  const errorElement = root.querySelector("#timer-settings-error");
  if (!enabledInput || !minutesInput) return;
  const enabled = enabledInput.checked;
  let minutes = Math.max(1, Math.round(appState.save.timerLimitSeconds / 60));
  if (enabled) {
    const raw = Number(minutesInput.value);
    if (!Number.isInteger(raw) || raw < 1 || raw > 180) {
      if (errorElement) {
        errorElement.textContent = "Choose a whole number of minutes from 1 to 180.";
        errorElement.hidden = false;
      }
      minutesInput.focus();
      return;
    }
    minutes = raw;
  }
  if (errorElement) errorElement.hidden = true;
  applyTimerSettings(enabled, minutes * 60);
  closeTimerSettings(true);
}

function openTimerSettings() {
  if (appState.view !== "home" || appState.busy) return;
  if (root.querySelector(".settings-overlay")) return;
  const shell = root.querySelector(".home-shell");
  if (!shell) return;
  const enabled = appState.save.timerEnabled;
  const minutes = Math.max(1, Math.min(180, Math.round(appState.save.timerLimitSeconds / 60)));
  const idleSeconds = Math.round(IDLE_PAUSE_AFTER_MS / 1000);
  const overlay = document.createElement("div");
  overlay.className = "settings-overlay";
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "timer-settings-title");
  overlay.innerHTML = `
    <div class="settings-card">
      <div class="settings-head">
        <span class="reminder-emblem settings-emblem" aria-hidden="true">${icon("clock")}</span>
        <div>
          <p class="eyebrow">Preferences</p>
          <h2 id="timer-settings-title">Break reminder timer</h2>
        </div>
      </div>
      <p class="settings-description">Counts active time spent playing levels. The count carries over when you go home or start another level, and pauses after ${idleSeconds} seconds without any input. It never ends a level.</p>
      <form class="timer-form" id="timer-form" novalidate>
        <label class="setting-row" for="timer-enabled">
          <span class="setting-copy">
            <strong>Use break reminders</strong>
            <small>Turn off to hide the timer and skip all break pop-ups.</small>
          </span>
          <span class="switch-field">
            <input type="checkbox" id="timer-enabled" ${enabled ? "checked" : ""} />
            <span class="switch-visual" aria-hidden="true"></span>
          </span>
        </label>
        <label class="setting-row" for="timer-minutes">
          <span class="setting-copy">
            <strong>Remind me after</strong>
            <small>1–180 minutes. Changing this starts a new timer cycle.</small>
          </span>
          <span class="duration-field">
            <input type="number" id="timer-minutes" min="1" max="180" step="1" inputmode="numeric" value="${minutes}" ${enabled ? "" : "disabled"} aria-label="Minutes between break reminders" />
            <span>min</span>
          </span>
        </label>
        <p class="settings-error" id="timer-settings-error" role="alert" hidden></p>
        <div class="settings-actions">
          <button class="btn btn-primary" type="submit">Save timer</button>
          <button class="btn btn-quiet" type="button" data-action="close-timer-settings">Cancel</button>
        </div>
      </form>
    </div>
  `;
  shell.append(overlay);
  for (const child of shell.children) {
    if (child !== overlay) child.inert = true;
  }
  const enabledInput = overlay.querySelector("#timer-enabled");
  const minutesInput = overlay.querySelector("#timer-minutes");
  enabledInput.addEventListener("change", () => {
    minutesInput.disabled = !enabledInput.checked;
    if (enabledInput.checked) minutesInput.focus();
  });
  overlay.querySelector("#timer-form").addEventListener("submit", (event) => {
    event.preventDefault();
    saveTimerSettingsFromForm();
  });
  requestAnimationFrame(() => {
    overlay.classList.add("is-visible");
    enabledInput.focus({ preventScroll: true });
  });
}

// ---------------------------------------------------------------------------
// Motion and board feedback
// ---------------------------------------------------------------------------

const timings = () =>
  ({ swap: 160, hold: 150, clear: 230, created: 190, fall: 360, shuffle: 300, reject: 115, collect: 150, settle: 450 });

const VEG_BURST_COLORS = ["#e95642", "#4f9e62", "#ee8b2d", "#8a52a2", "#f1c23a", "#4e9556"];

function showFxFloat(text, sub, xPercent, yPercent) {
  const layer = appState.els.fxLayer;
  if (!layer) return;
  const element = document.createElement("div");
  element.className = "fx-float";
  element.style.setProperty("--fx-x", `${xPercent}%`);
  element.style.setProperty("--fx-y", `${yPercent}%`);
  element.innerHTML = `<strong>${text}</strong>${sub ? `<span>${sub}</span>` : ""}`;
  layer.append(element);
  window.setTimeout(() => element.remove(), 1100);
}

function burstCellsFromEvent(event) {
  const cells = event.removed
    .filter((entry) => entry.piece?.kind === "veg")
    .map((entry) => ({
      r: entry.r,
      c: entry.c,
      color:
        entry.piece.special === "bottle"
          ? "#e4ad4d"
          : VEG_BURST_COLORS[entry.piece.veg] ?? "#e4ad4d",
    }));
  if (cells.length === 0) {
    for (const hit of event.dressingHits ?? []) cells.push({ r: hit.r, c: hit.c, color: "#e3b04b" });
    for (const hit of event.wrapHits ?? []) cells.push({ r: hit.r, c: hit.c, color: "#5a9657" });
  }
  return cells;
}

/**
 * A handful of small, leaf-shaped crumbs fly out from cleared cells. Purely
 * decorative: the rules engine already resolved everything before this runs.
 */
function spawnBurstBits(cells) {
  const layer = appState.els.fxLayer;
  if (!layer || cells.length === 0) return;
  const cellSize = appState.els.board.getBoundingClientRect().width / 7;
  const perCell = cells.length > 32 ? 2 : cells.length > 16 ? 3 : 4;
  const bits = [];
  const fragment = document.createDocumentFragment();
  for (const cell of cells) {
    for (let index = 0; index < perCell; index += 1) {
      const bit = document.createElement("i");
      bit.className = "burst-bit";
      const angle = Math.random() * Math.PI * 2;
      const reach = cellSize * (0.38 + Math.random() * 0.44);
      const center = cellCenterPercent(cell.r, cell.c);
      bit.style.left = `${center.x}%`;
      bit.style.top = `${center.y}%`;
      bit.style.setProperty("--dx", `${(Math.cos(angle) * reach).toFixed(1)}px`);
      bit.style.setProperty("--dy", `${(Math.sin(angle) * reach - cellSize * 0.14).toFixed(1)}px`);
      bit.style.setProperty("--rot", `${Math.round((Math.random() - 0.5) * 360)}deg`);
      bit.style.setProperty("--bit-color", cell.color);
      bit.style.setProperty("--bit-size", `${Math.max(6, cellSize * (0.13 + Math.random() * 0.08)).toFixed(1)}px`);
      bit.style.setProperty("--bit-delay", `${Math.round(Math.random() * 30)}ms`);
      bit.addEventListener("animationend", () => bit.remove(), { once: true });
      bits.push(bit);
      fragment.append(bit);
    }
  }
  layer.append(fragment);
  window.setTimeout(() => {
    for (const bit of bits) bit.remove();
  }, 980);
}

function handleOverlayHits(event) {
  for (const hit of event.dressingHits ?? []) {
    setOverlayLayers(appState.els.dressingLayer, hit.r, hit.c, hit.left);
  }
  for (const hit of event.wrapHits ?? []) {
    setOverlayLayers(appState.els.wrapLayer, hit.r, hit.c, hit.left);
  }
}

function mountTileSequenceForSpawns(spawnElements, fallMs, fallingElements) {
  if (spawnElements.length === 0) return;
  void appState.els.tileLayer.offsetWidth;
  for (const { element, to } of spawnElements) {
    element.classList.remove("no-transition");
    element.classList.add("is-falling");
    placeTile(element, to.r, to.c, fallMs);
    fallingElements.push(element);
  }
}

async function animateSwap(event) {
  const t = timings();
  const [firstId, secondId] = event.pieces;
  const first = tileById(firstId);
  const second = tileById(secondId);
  for (const element of [first, second]) {
    if (!element) continue;
    element.classList.remove("is-dragging");
    element.style.removeProperty("--drag-x");
    element.style.removeProperty("--drag-y");
  }
  appState.els.dragTarget?.classList.remove("is-visible");
  sound.play("swap");
  if (first) placeTile(first, event.b.r, event.b.c, t.swap);
  if (second) placeTile(second, event.a.r, event.a.c, t.swap);
  await wait(t.swap + 10);
  updateDisplayFromEvent(event);
  updateHud();
}

async function animateClear(event) {
  const t = timings();
  const tiles = [];
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  for (const entry of event.removed) {
    const element = tileById(entry.id);
    if (!element) continue;
    sumX += 1.5 * entry.c + 1;
    sumY += entry.r + hexShift(entry.c) + 0.5;
    count += 1;
    element.classList.remove("is-selected", "is-falling", "is-clearing");
    element.classList.add("is-matched");
    tiles.push(element);
  }

  // Hold the matched pieces for a beat so the player can read what matched
  // before they pop. Cascaded matches get the same readable pause.
  if (tiles.length > 0) await wait(t.hold);
  for (const element of tiles) {
    element.classList.remove("is-matched");
    element.classList.add("is-clearing");
  }

  spawnBurstBits(burstCellsFromEvent(event));
  updateDisplayFromEvent(event);
  updateHud({ bumpScore: true });
  handleOverlayHits(event);

  if (event.scoreDelta > 0) {
    let xUnit = count > 0 ? sumX / count : BOARD_WIDTH_UNITS / 2;
    let yUnit = count > 0 ? sumY / count : BOARD_ROW_UNITS / 2;
    if (count === 0 && event.dressingHits?.length) {
      xUnit = 1.5 * event.dressingHits[0].c + 1;
      yUnit = event.dressingHits[0].r + hexShift(event.dressingHits[0].c) + 0.5;
    }
    showFxFloat(
      `+${formatScore(event.scoreDelta)}`,
      event.depth > 1 ? `Cascade ×${event.depth}` : "",
      (xUnit / BOARD_WIDTH_UNITS) * 100,
      (yUnit / BOARD_ROW_UNITS) * 100,
    );
  }
  if (event.createdCount > 0) sound.play("special");
  else sound.play("match", { depth: event.depth });

  await wait(t.clear);
  for (const element of tiles) element.remove();

  for (const created of event.created) {
    const element = createTile(created.piece, created.r, created.c, { created: true });
    appState.els.tileLayer.append(element);
  }
  if (event.created.length > 0) {
    await wait(t.created);
    for (const created of event.created) {
      tileById(created.id)?.classList.remove("is-created");
    }
  }
}

async function animateFall(event) {
  const t = timings();
  const spawnEntries = [];
  const fallingElements = [];
  for (const spawn of event.spawns) {
    const element = createTile(spawn.piece, spawn.fromRow, spawn.to.c, { instant: true });
    appState.els.tileLayer.append(element);
    spawnEntries.push({ element, to: spawn.to });
  }
  for (const move of event.moves) {
    const element = tileById(move.id);
    if (!element) continue;
    element.classList.add("is-falling");
    placeTile(element, move.to.r, move.to.c, t.fall);
    fallingElements.push(element);
  }
  for (const collected of event.collected) {
    const element = tileById(collected.id);
    if (!element) continue;
    element.classList.add("is-falling");
    placeTile(element, collected.to.r, collected.to.c, t.fall);
    fallingElements.push(element);
  }
  mountTileSequenceForSpawns(spawnEntries, t.fall, fallingElements);

  if (spawnEntries.length > 0 || event.moves.length > 0) sound.play("fall");
  updateDisplayFromEvent(event);
  updateHud({ bumpScore: event.scoreDelta > 0 });
  if (event.collected.length > 0 && event.scoreDelta > 0) {
    const first = event.collected[0];
    const center = cellCenterPercent(first.to.r, first.to.c);
    showFxFloat(`+${formatScore(event.scoreDelta)}`, "Mushroom", center.x, center.y);
  }
  await wait(t.fall);
  for (const element of fallingElements) element.classList.remove("is-falling");
  for (const collected of event.collected) {
    const element = tileById(collected.id);
    if (!element) continue;
    element.classList.add("is-collecting");
  }
  if (event.collected.length > 0) {
    sound.play("collect");
    await wait(t.collect);
    for (const collected of event.collected) tileById(collected.id)?.remove();
  }
}

async function animateShuffle(event) {
  const t = timings();
  for (const move of event.moves) {
    const element = tileById(move.id);
    if (element) placeTile(element, move.to.r, move.to.c, t.shuffle);
  }
  sound.play("shuffle");
  await wait(t.shuffle + 10);
}

async function playEvents(events) {
  for (const event of events) {
    if (event.type === "swap") await animateSwap(event);
    else if (event.type === "clear") await animateClear(event);
    else if (event.type === "fall") await animateFall(event);
    else if (event.type === "shuffle") await animateShuffle(event);
  }
}

async function animateInvalid(a, b, reason) {
  const t = timings();
  sound.play("reject");
  if (reason === "no-match") {
    const first = tileAt(a.r, a.c);
    const second = tileAt(b.r, b.c);
    if (first && second) {
      placeTile(first, b.r, b.c, t.reject);
      placeTile(second, a.r, a.c, t.reject);
      await wait(t.reject + 15);
      placeTile(first, a.r, a.c, t.reject);
      placeTile(second, b.r, b.c, t.reject);
      await wait(t.reject + 15);
    }
  } else {
    const first = tileAt(a.r, a.c);
    if (first) {
      first.classList.remove("is-nudged");
      void first.offsetWidth;
      first.classList.add("is-nudged");
      await wait(260);
      first.classList.remove("is-nudged");
    }
  }
  const message =
    reason === "immovable"
      ? "Mushrooms cannot be swapped. Clear the vegetables below them instead."
      : reason === "empty"
        ? "That space is blocked. Choose a vegetable beside the Lettuce Wrap."
        : "That swap does not line up three. Try another pair.";
  announce(message);
}

function hardSyncBoard() {
  const game = appState.game;
  if (!game || !appState.els.tileLayer) return;
  const fragment = document.createDocumentFragment();
  for (const { r, c } of HEX_CELLS) {
    const piece = game.board[r][c];
    if (piece) fragment.append(createTile(piece, r, c, { instant: true }));
  }
  appState.els.tileLayer.replaceChildren(fragment);
  appState.els.fxLayer.replaceChildren();
  refreshDisplayFromGame();
  syncOverlays({ instant: true });
  updateHud();
  void appState.els.board.offsetWidth;
  for (const tile of appState.els.tileLayer.querySelectorAll(".tile.no-transition")) tile.classList.remove("no-transition");
  updateSelectionUI();
}

// ---------------------------------------------------------------------------
// Input and selection
// ---------------------------------------------------------------------------

function setBoardBusy(busy) {
  appState.busy = busy;
  if (appState.els.board) {
    appState.els.board.classList.toggle("is-busy", busy);
    appState.els.board.setAttribute("aria-busy", String(busy));
  }
  if (appState.els.backButton) appState.els.backButton.disabled = busy;
}

function updateSelectionUI() {
  const layer = appState.els.tileLayer;
  if (!layer) return;
  for (const tile of layer.querySelectorAll(".tile.is-selected, .tile.is-neighbor")) {
    tile.classList.remove("is-selected", "is-neighbor");
  }
  if (!appState.selected) return;
  const selectedTile = tileAt(appState.selected.r, appState.selected.c);
  selectedTile?.classList.add("is-selected");
  if (selectedTile?.classList.contains("is-mushroom")) return;
  // Hex-only affordance: show the six (or fewer, on the rim) cells this tile
  // can actually reach. The square board's four orthogonal neighbors need no
  // such hint; on hex the diagonal directions are easy to miss.
  for (const neighbor of hexNeighbors(appState.selected.r, appState.selected.c)) {
    const candidate = tileAt(neighbor.r, neighbor.c);
    if (candidate && !candidate.classList.contains("is-mushroom")) candidate.classList.add("is-neighbor");
  }
}

function clearSelection() {
  appState.selected = null;
  updateSelectionUI();
}

function selectCell(cell) {
  const tile = tileAt(cell.r, cell.c);
  if (!tile) return;
  appState.selected = { r: cell.r, c: cell.c };
  updateSelectionUI();
  announce(`${tile.getAttribute("aria-label")} selected. Choose an adjacent space to swap.`);
}

function updateKeyboardCursor() {
  const board = appState.els.board;
  if (!board) return;
  board.classList.toggle("is-keyboard", appState.keyboardMode);
  setCellVars(appState.els.keyCursor, appState.keyCell.r, appState.keyCell.c);
  appState.els.boardHelp.textContent = appState.keyboardMode ? KEYBOARD_BOARD_HELP : DEFAULT_BOARD_HELP;
}

function setKeyboardMode(enabled) {
  appState.keyboardMode = enabled;
  updateKeyboardCursor();
}

function handleBoardKeyDown(event) {
  const board = appState.els.board;
  const game = appState.game;
  if (!board || !game || appState.busy || game.outcome !== "playing") return;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) {
    event.preventDefault();
    sound.unlock();
    setKeyboardMode(true);
    const current = appState.keyCell;
    const even = current.c % 2 === 0;
    let candidates;
    if (event.key === "ArrowUp") candidates = [[-1, 0]];
    else if (event.key === "ArrowDown") candidates = [[1, 0]];
    else if (event.key === "ArrowLeft") candidates = even ? [[0, -1], [-1, -1]] : [[0, -1], [1, -1]];
    else candidates = even ? [[0, 1], [-1, 1]] : [[0, 1], [1, 1]];
    for (const [dr, dc] of candidates) {
      const next = { r: current.r + dr, c: current.c + dc };
      if (hexCellExists(next.r, next.c)) {
        appState.keyCell = next;
        break;
      }
    }
    updateKeyboardCursor();
    const tile = tileAt(appState.keyCell.r, appState.keyCell.c);
    if (tile) {
      announce(`${tile.getAttribute("aria-label")}. ${appState.selected ? "Press Enter to select or swap." : "Press Enter to select."}`);
    } else {
      announce("Blocked space. Keep moving to find a vegetable.");
    }
    return;
  }
  if (event.key === "Enter" || event.key === " ") {
    event.preventDefault();
    sound.unlock();
    setKeyboardMode(true);
    const cell = appState.keyCell;
    const tile = tileAt(cell.r, cell.c);
    if (!appState.selected) {
      if (tile) selectCell(cell);
      else announce("Empty space. Move to a vegetable first.");
      return;
    }
    if (sameCell(appState.selected, cell)) {
      clearSelection();
      announce("Selection cleared.");
      return;
    }
    if (adjacent(appState.selected, cell)) {
      if (!tile) {
        announce("There is no vegetable in that space.");
        return;
      }
      const from = { ...appState.selected };
      clearSelection();
      attemptMove(from, cell);
      return;
    }
    if (tile) selectCell(cell);
    else announce("Choose a vegetable in an adjacent space.");
    return;
  }
  if (event.key === "Escape") {
    event.preventDefault();
    setKeyboardMode(false);
    clearSelection();
    announce("Selection cleared.");
  }
}

function resetDragVisual(tile = null) {
  const draggedTile = tile ?? (appState.pointer ? tileById(appState.pointer.tileId) : null);
  if (draggedTile) {
    draggedTile.classList.remove("is-dragging");
    draggedTile.style.removeProperty("--drag-x");
    draggedTile.style.removeProperty("--drag-y");
  }
  appState.els.dragTarget?.classList.remove("is-visible");
}

function showDragTarget(target) {
  const hint = appState.els.dragTarget;
  if (!hint) return;
  if (!target) {
    hint.classList.remove("is-visible");
    return;
  }
  setCellVars(hint, target.r, target.c);
  hint.classList.add("is-visible");
}

const HEX_ROW_SCALE = Math.sqrt(3);

/** Screen-space vector from one hex centre to an adjacent one, in tile units. */
function neighborDragVector(from, to) {
  return {
    x: 1.5 * (to.c - from.c),
    y: (to.r + hexShift(to.c) - (from.r + hexShift(from.c))) * HEX_ROW_SCALE,
  };
}

/** Pick the neighbor cell whose hex-centre direction best matches the drag. */
function dragTargetFor(from, dx, dy) {
  const distance = Math.hypot(dx, dy);
  if (distance < 1) return null;
  let best = null;
  let bestAlignment = -Infinity;
  for (const neighbor of hexNeighbors(from.r, from.c)) {
    const vector = neighborDragVector(from, neighbor);
    const length = Math.hypot(vector.x, vector.y);
    const alignment = (vector.x * dx + vector.y * dy) / (length * distance);
    if (alignment > bestAlignment) {
      bestAlignment = alignment;
      best = {
        r: neighbor.r,
        c: neighbor.c,
        dirX: vector.x / length,
        dirY: vector.y / length,
      };
    }
  }
  return best;
}

/**
 * Let the grabbed vegetable lean toward the drag by a capped fraction of a
 * cell. It never chases the pointer across the board; once the cap is reached
 * it stays put and the next cell simply gets a dashed target hint.
 */
function updateDragVisual(event) {
  const start = appState.pointer;
  if (!start || start.pointerId !== event.pointerId) return;
  const tile = tileById(start.tileId);
  if (!tile) return;
  if (tile.classList.contains("is-mushroom")) {
    tile.classList.remove("is-dragging");
    tile.style.removeProperty("--drag-x");
    tile.style.removeProperty("--drag-y");
    showDragTarget(null);
    return;
  }
  const dx = event.clientX - start.x;
  const dy = event.clientY - start.y;
  const distance = Math.hypot(dx, dy);
  if (distance < 3) {
    tile.classList.remove("is-dragging");
    tile.style.removeProperty("--drag-x");
    tile.style.removeProperty("--drag-y");
    showDragTarget(null);
    return;
  }

  const target = dragTargetFor(start, dx, dy);
  if (!target) return;
  const maxOffset = (appState.els.board.getBoundingClientRect().width / 7) * 0.34;
  const offset = Math.min(maxOffset, distance * 0.82);
  tile.style.transitionDuration = "75ms";
  // Lean along the chosen neighbor's actual hex-centre direction. Using both
  // axes for the four diagonal neighbors gives the hex board all six drag
  // directions instead of square's four cardinal directions.
  tile.style.setProperty("--drag-x", `${(target.dirX * offset).toFixed(2)}px`);
  tile.style.setProperty("--drag-y", `${(target.dirY * offset).toFixed(2)}px`);
  if (!tile.classList.contains("is-dragging")) {
    tile.classList.add("is-dragging");
    if (appState.selected) clearSelection();
  }

  const targetTile = tileAt(target.r, target.c);
  const validTarget =
    targetTile &&
    !targetTile.classList.contains("is-mushroom") &&
    appState.game?.canSwap(start, target);
  showDragTarget(validTarget ? target : null);
}

function bindBoardInput(board) {
  board.addEventListener("pointerdown", (event) => {
    const game = appState.game;
    if (!game || appState.busy || game.outcome !== "playing") return;
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const tile = event.target.closest(".tile");
    if (!tile) {
      if (appState.selected) clearSelection();
      return;
    }
    sound.unlock();
    board.focus({ preventScroll: true });
    setKeyboardMode(false);
    appState.pointer = {
      pointerId: event.pointerId,
      r: Number(tile.dataset.r),
      c: Number(tile.dataset.c),
      tileId: tile.dataset.id,
      x: event.clientX,
      y: event.clientY,
    };
    try {
      board.setPointerCapture(event.pointerId);
    } catch {
      // Pointer capture is a convenience; pointerup still works without it.
    }
    event.preventDefault();
  });

  board.addEventListener("pointermove", (event) => {
    if (!appState.pointer || appState.pointer.pointerId !== event.pointerId) return;
    updateDragVisual(event);
  });

  board.addEventListener("pointerup", (event) => {
    const start = appState.pointer;
    if (!start || start.pointerId !== event.pointerId) return;
    resetDragVisual(tileById(start.tileId));
    appState.pointer = null;
    try {
      board.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore browsers without pointer capture.
    }
    if (appState.busy || appState.game?.outcome !== "playing") return;
    const from = { r: start.r, c: start.c };
    if (!tileAt(from.r, from.c)) return;
    const rect = board.getBoundingClientRect();
    const threshold = Math.max(14, (rect.width / 7) * 0.24);
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (Math.hypot(dx, dy) > threshold) {
      const target = dragTargetFor(from, dx, dy);
      clearSelection();
      if (target) attemptMove(from, target);
      return;
    }
    const chosen = appState.selected;
    if (!chosen) {
      selectCell(from);
    } else if (sameCell(chosen, from)) {
      clearSelection();
      announce("Selection cleared.");
    } else if (adjacent(chosen, from)) {
      clearSelection();
      attemptMove(chosen, from);
    } else {
      selectCell(from);
    }
  });

  board.addEventListener("pointercancel", () => {
    if (appState.pointer) resetDragVisual(tileById(appState.pointer.tileId));
    appState.pointer = null;
  });
  board.addEventListener("keydown", handleBoardKeyDown);
}

// ---------------------------------------------------------------------------
// A turn and the result dialog
// ---------------------------------------------------------------------------

async function attemptMove(a, b) {
  const game = appState.game;
  if (!game || appState.busy || game.outcome !== "playing") return;
  clearSelection();
  setBoardBusy(true);
  try {
    const result = game.attemptSwap(a, b);
    if (!result.valid) {
      await animateInvalid(a, b, result.reason);
      updateDisplayFromEvent(result);
      return;
    }
    await playEvents(result.events);
    refreshDisplayFromGame();
    updateHud();
    syncOverlays();
    updateSelectionUI();
    if (game.outcome !== "playing") {
      // Let the last tiles visibly land and give the player a beat with the
      // completed board before any result card covers it.
      await wait(timings().settle);
      if (game.outcome === "won") {
        appState.save = recordCompletion(appState.save, appState.levelId);
        writeSave(appState.save);
        sound.play("win");
        showResult();
      } else if (game.outcome === "lost") {
        sound.play("lose");
        showResult();
      }
    }
  } catch (error) {
    console.error(error);
    if (appState.game && appState.view === "play") {
      hardSyncBoard();
      announce("The board was refreshed.");
    }
  } finally {
    if (appState.view === "play" && appState.game) {
      setBoardBusy(false);
      maybeShowTimeUpReminder();
    }
  }
}

function resultConfettiMarkup() {
  return `<div class="result-confetti" aria-hidden="true">${Array.from(
    { length: 10 },
    (_, index) => `<i style="--i:${index}"></i>`,
  ).join("")}</div>`;
}

function showResult() {
  if (!appState.game) return;
  const game = appState.game;
  const id = appState.levelId;
  const won = game.outcome === "won";
  const lastLevel = id === HEX_LAST_LEVEL;
  const score = formatScore(game.score);
  const scoreClass = hudNumberClass(score);
  const movesToSpare = game.movesLeft;
  const shell = root.querySelector(".play-shell");
  if (!shell) return;
  if (appState.save.timerEnabled && timerExpired()) appState.timer.breakPresented = true;

  const title = !won ? "Out of moves" : lastLevel ? "All 25 hex levels complete" : "Level complete";
  const message = !won
    ? "The goal is still open. Try again whenever you like."
    : lastLevel
      ? "You finished every puzzle in the hex chapter."
      : movesToSpare > 0
        ? `Goal complete with ${movesToSpare} ${movesToSpare === 1 ? "move" : "moves"} to spare.`
        : "Goal complete on your last move.";

  let actions;
  if (!won) {
    actions = `
      <button class="btn btn-primary result-primary" type="button" data-action="start-level" data-level="${id}">Try again</button>
      <button class="btn btn-quiet" type="button" data-action="home">Back to levels</button>
    `;
  } else if (lastLevel) {
    actions = `
      <button class="btn btn-primary result-primary" type="button" data-action="home">Back to levels</button>
      <button class="btn btn-quiet" type="button" data-action="start-level" data-level="${id}">Replay level 49</button>
    `;
  } else {
    actions = `
      <button class="btn btn-primary result-primary" type="button" data-action="start-level" data-level="${id + 1}">Next level</button>
      <div class="result-secondary">
        <button class="btn btn-quiet" type="button" data-action="start-level" data-level="${id}">Replay</button>
        <button class="btn btn-quiet" type="button" data-action="home">Levels</button>
      </div>
    `;
  }

  const overlay = document.createElement("div");
  overlay.className = `result-overlay ${won ? "is-win" : "is-loss"}`;
  overlay.setAttribute("role", "dialog");
  overlay.setAttribute("aria-modal", "true");
  overlay.setAttribute("aria-labelledby", "result-title");
  overlay.setAttribute("aria-describedby", "result-message");
  overlay.innerHTML = `
    ${won ? resultConfettiMarkup() : ""}
    <div class="result-card">
      <div class="result-emblem" aria-hidden="true">${icon(won ? "check" : "moves")}</div>
      <p class="eyebrow">Level ${String(id).padStart(2, "0")} ${lastLevel ? `<span class="eyebrow-sep">/</span> ${HEX_LAST_LEVEL}` : ""}</p>
      <h2 id="result-title">${title}</h2>
      <p class="result-message" id="result-message">${message}</p>
      ${breakNoteMarkup()}
      <div class="result-score"><span>Score</span><strong class="${scoreClass}" title="${formatExact(game.score)}">${score}</strong></div>
      <div class="result-actions">${actions}</div>
    </div>
  `;
  shell.append(overlay);
  fitNumberText(overlay.querySelector(".result-score strong"), game.score);
  for (const child of shell.children) {
    if (child !== overlay) child.inert = true;
  }
  requestAnimationFrame(() => {
    overlay.classList.add("is-visible");
    overlay.querySelector(".result-primary")?.focus({ preventScroll: true });
  });
}

// ---------------------------------------------------------------------------
// Global actions and startup
// ---------------------------------------------------------------------------

function toggleSound() {
  sound.unlock();
  appState.save = { ...appState.save, muted: !appState.save.muted };
  writeSave(appState.save);
  sound.setMuted(appState.save.muted);
  updateSoundButtons();
  announce(appState.save.muted ? "Sound muted." : "Sound on.");
}

function toggleUnlockAll() {
  if (appState.view !== "home" || appState.busy) return;
  const scrollPosition = window.scrollY;
  appState.save = { ...appState.save, unlockAll: !appState.save.unlockAll };
  writeSave(appState.save);
  renderHome();
  window.scrollTo({ top: scrollPosition, behavior: "auto" });
  root.querySelector('[data-action="toggle-unlock-all"]')?.focus({ preventScroll: true });
  announce(appState.save.unlockAll ? "All levels unlocked." : "Levels unlock in order again.");
}

root.addEventListener("click", (event) => {
  const button = event.target.closest("[data-action]");
  if (!button || button.disabled) return;
  const action = button.dataset.action;
  if (action === "toggle-sound") {
    toggleSound();
    return;
  }
  if (action === "toggle-unlock-all") {
    toggleUnlockAll();
    return;
  }
  if (action === "dismiss-time-reminder") {
    dismissTimeReminder();
    return;
  }
  if (action === "open-timer-settings") {
    openTimerSettings();
    return;
  }
  if (action === "close-timer-settings") {
    closeTimerSettings(true);
    return;
  }
  sound.unlock();
  if (action === "home") {
    if (appState.busy) return;
    if (appState.timer?.breakPresented) resetTimerCycle();
    renderHome();
  } else if (action === "start-level") {
    if (appState.busy) return;
    if (appState.timer?.breakPresented) resetTimerCycle();
    startLevel(Number(button.dataset.level));
  }
});

for (const eventName of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"]) {
  window.addEventListener(eventName, noteUserActivity, { passive: true });
}
document.addEventListener("visibilitychange", () => {
  appState.lastActivityAt = performance.now();
  appState.timer.lastTick = performance.now();
});
window.addEventListener("pagehide", persistTimerElapsed);
window.addEventListener("resize", refitVisibleScores);
window.visualViewport?.addEventListener("resize", refitVisibleScores);
window.addEventListener("keydown", (event) => {
  if (event.key === "Escape" && root.querySelector(".settings-overlay")) {
    event.preventDefault();
    closeTimerSettings(true);
  }
});
appState.timer.intervalId = window.setInterval(timerTick, 250);
renderHome();
