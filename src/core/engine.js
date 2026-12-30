import { rngFrom } from "./rng.js";

export const ROWS = 8;
export const COLS = 8;
export const VEG_COUNT = 5;
export const MAX_CASCADES = 100;

export const VEGETABLES = [
  { id: 0, key: "tomato", name: "Tomato" },
  { id: 1, key: "cucumber", name: "Cucumber" },
  { id: 2, key: "carrot", name: "Carrot" },
  { id: 3, key: "cabbage", name: "Red cabbage" },
  { id: 4, key: "pepper", name: "Yellow pepper" },
];

export const SPECIAL_NAMES = {
  julienne: "Julienne",
  burst: "Crouton Burst",
  bottle: "Dressing Bottle",
  fish: "Snap Pea",
};

export const GOAL_LABELS = {
  score: "Fresh score",
  dressing: "Dress the bowl",
  mushrooms: "Picnic pickup",
};

const SPECIALS = new Set(["julienne", "burst", "bottle", "fish"]);
const DIRECTIONS = [
  [-1, 0],
  [1, 0],
  [0, -1],
  [0, 1],
];

const keyOf = (r, c) => `${r},${c}`;
const parseKey = (key) => {
  const [r, c] = key.split(",").map(Number);
  return { r, c };
};
const inBounds = (r, c) => r >= 0 && r < ROWS && c >= 0 && c < COLS;
const createGrid = (value) =>
  Array.from({ length: ROWS }, () => Array(COLS).fill(value));

function emptyGoalList(goals) {
  return new Set(Array.isArray(goals) ? goals : []);
}

/**
 * Returns a list of human-readable problems. An empty list means the level can
 * be passed to SaladGame. Keeping validation here makes the level catalog easy
 * to check in tests and at startup.
 */
export function validateLevelDefinition(level) {
  const errors = [];
  if (!level || typeof level !== "object") return ["Level must be an object."];
  if (!Number.isInteger(level.id) || level.id < 1) errors.push("Level id must be a positive integer.");
  if (!Number.isInteger(level.moves) || level.moves < 1 || level.moves > 200) {
    errors.push("Moves must be an integer between 1 and 200.");
  }

  const goals = Array.isArray(level.goals) ? level.goals : [];
  if (goals.length === 0) errors.push("A level needs at least one goal.");
  if (new Set(goals).size !== goals.length) errors.push("Goals must not repeat.");
  for (const goal of goals) {
    if (!["score", "dressing", "mushrooms"].includes(goal)) {
      errors.push(`Unknown goal "${goal}".`);
    }
  }
  if (goals.includes("score")) {
    if (!Number.isInteger(level.target) || level.target < 1) {
      errors.push("Score goals need a positive integer target.");
    }
  } else if (level.target !== undefined) {
    errors.push("Only score goals should define a target.");
  }

  const wraps = Array.isArray(level.wraps) ? level.wraps : [];
  const dressing = Array.isArray(level.dressing) ? level.dressing : [];
  const mushrooms = Array.isArray(level.mushrooms) ? level.mushrooms : [];
  const occupied = new Set();

  const checkCell = (r, c, label) => {
    if (!Number.isInteger(r) || !Number.isInteger(c) || !inBounds(r, c)) {
      errors.push(`${label} has an invalid cell (${r}, ${c}).`);
      return false;
    }
    const key = keyOf(r, c);
    if (occupied.has(key)) {
      errors.push(`${label} overlaps another feature at (${r}, ${c}).`);
      return false;
    }
    occupied.add(key);
    return true;
  };

  for (const [r, c, layers] of wraps) {
    if (checkCell(r, c, "Lettuce Wrap") && (!Number.isInteger(layers) || layers < 1 || layers > 2)) {
      errors.push("Lettuce Wrap layers must be 1 or 2.");
    }
  }
  for (const [r, c, layers] of dressing) {
    if (checkCell(r, c, "Dressing") && (!Number.isInteger(layers) || layers < 1 || layers > 2)) {
      errors.push("Dressing layers must be 1 or 2.");
    }
  }
  for (const [r, c] of mushrooms) {
    if (checkCell(r, c, "Mushroom") && r >= ROWS - 1) {
      errors.push("A mushroom cannot start on the bottom row.");
    }
  }

  const wrapLayers = wraps.reduce((sum, entry) => sum + (Number(entry[2]) || 0), 0);
  const dressingLayers = dressing.reduce((sum, entry) => sum + (Number(entry[2]) || 0), 0);
  if (goals.includes("dressing") && dressingLayers < 1) {
    errors.push("A dressing goal needs at least one layer of dressing.");
  }
  if (goals.includes("mushrooms") && mushrooms.length < 1) {
    errors.push("A mushroom goal needs at least one mushroom.");
  }
  if (wrapLayers > 0 && wrapLayers + mushrooms.length >= ROWS * COLS - 8) {
    errors.push("Too much of the board is blocked.");
  }
  if (typeof level.tip !== "undefined" && typeof level.tip !== "string") {
    errors.push("Tip must be a string when present.");
  }
  return errors;
}

function parseBoardSpec(spec, makePiece, makeMushroom) {
  if (!Array.isArray(spec) || spec.length !== ROWS) {
    throw new Error("A board spec must have eight rows.");
  }
  return spec.map((row, r) => {
    if (!Array.isArray(row) || row.length !== COLS) {
      throw new Error(`Board spec row ${r} must have eight columns.`);
    }
    return row.map((entry, c) => {
      if (entry === null || entry === undefined) return null;
      if (entry === "M" || entry === "m" || entry?.kind === "mushroom") return makeMushroom();
      if (typeof entry === "number") {
        if (!Number.isInteger(entry) || entry < 0 || entry >= VEG_COUNT) {
          throw new Error(`Invalid vegetable at (${r}, ${c}).`);
        }
        return makePiece(entry);
      }
      if (entry && typeof entry === "object" && Number.isInteger(entry.veg)) {
        const special = entry.special ?? null;
        if (special !== null && !SPECIALS.has(special)) {
          throw new Error(`Unknown special "${special}" at (${r}, ${c}).`);
        }
        if (special === "bottle") return makePiece(null, "bottle");
        return makePiece(entry.veg, special, entry.axis === "col" ? "col" : special === "julienne" ? "row" : null);
      }
      if (entry && typeof entry === "object" && entry.special === "bottle") {
        return makePiece(null, "bottle");
      }
      throw new Error(`Invalid board spec entry at (${r}, ${c}).`);
    });
  });
}

/**
 * Pure-ish game object. Every public swap method mutates this instance and
 * returns an event log. Rendering is intentionally kept outside this file.
 */
export class SaladGame {
  constructor(level, options = {}) {
    const errors = validateLevelDefinition(level);
    if (errors.length > 0) throw new Error(`Invalid level: ${errors.join(" ")}`);

    this.level = level;
    this.rng = rngFrom(options.rng ?? options.seed ?? level.id);
    this.nextId = 1;
    this.wraps = createGrid(0);
    this.dressing = createGrid(0);
    for (const [r, c, layers] of level.wraps ?? []) this.wraps[r][c] = layers;
    for (const [r, c, layers] of level.dressing ?? []) this.dressing[r][c] = layers;

    if (options.boardSpec) {
      this.board = parseBoardSpec(
        options.boardSpec,
        (veg, special = null, axis = null) => this._makeVeg(veg, special, axis),
        () => this._makeMushroom(),
      );
    } else {
      this._generateBoard();
    }

    this.movesLeft = level.moves;
    this.score = 0;
    this.dressingTotal = this._sumGrid(this.dressing);
    this.dressingLeft = this.dressingTotal;
    this.mushroomsTotal = this._countMushrooms();
    this.mushroomsCollected = 0;
    this.wrapLayersLeft = this._sumGrid(this.wraps);
    this.outcome = "playing";
  }

  // ---------------------------------------------------------------------------
  // Setup helpers
  // ---------------------------------------------------------------------------

  _makeVeg(veg, special = null, axis = null) {
    return {
      id: this.nextId++,
      kind: "veg",
      veg: special === "bottle" ? null : veg,
      special,
      axis: special === "julienne" ? axis ?? "row" : null,
    };
  }

  _makeMushroom() {
    return { id: this.nextId++, kind: "mushroom" };
  }

  _sumGrid(grid) {
    return grid.reduce((total, row) => total + row.reduce((sum, value) => sum + value, 0), 0);
  }

  _countMushrooms() {
    let count = 0;
    for (const row of this.board) for (const piece of row) if (piece?.kind === "mushroom") count += 1;
    return count;
  }

  _generateBoard() {
    for (let attempt = 0; attempt < 160; attempt += 1) {
      this.nextId = 1;
      this.board = createGrid(null);
      for (const [r, c] of this.level.mushrooms ?? []) {
        if (this.wraps[r][c] === 0) this.board[r][c] = this._makeMushroom();
      }
      this._fillBoardWithoutMatches();
      if (this.getValidMoves().length > 0) return;
    }
    throw new Error("Could not generate a playable board for this level.");
  }

  _fillBoardWithoutMatches() {
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (this.wraps[r][c] > 0 || this.board[r][c]) continue;
        const forbidden = new Set();
        const left1 = c >= 1 ? this.board[r][c - 1] : null;
        const left2 = c >= 2 ? this.board[r][c - 2] : null;
        if (left1?.kind === "veg" && left2?.kind === "veg" && left1.veg === left2.veg) {
          forbidden.add(left1.veg);
        }
        const up1 = r >= 1 ? this.board[r - 1][c] : null;
        const up2 = r >= 2 ? this.board[r - 2][c] : null;
        if (up1?.kind === "veg" && up2?.kind === "veg" && up1.veg === up2.veg) {
          forbidden.add(up1.veg);
        }
        if (r >= 1 && c >= 1) {
          const diagonal = this.board[r - 1][c - 1];
          const above = this.board[r - 1][c];
          const left = this.board[r][c - 1];
          if (
            diagonal?.kind === "veg" &&
            above?.kind === "veg" &&
            left?.kind === "veg" &&
            diagonal.veg === above.veg &&
            above.veg === left.veg
          ) {
            forbidden.add(above.veg);
          }
        }
        const candidates = [];
        for (let veg = 0; veg < VEG_COUNT; veg += 1) {
          if (!forbidden.has(veg)) candidates.push(veg);
        }
        this.board[r][c] = this._makeVeg(this.rng.pick(candidates));
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Piece predicates
  // ---------------------------------------------------------------------------

  _isVeg(piece) {
    return Boolean(piece && piece.kind === "veg");
  }

  _isSpecial(piece) {
    return this._isVeg(piece) && SPECIALS.has(piece.special);
  }

  _setSpecial(piece, special, axis = null) {
    piece.special = special;
    piece.axis = special === "julienne" ? axis ?? "row" : null;
  }

  _mostCommonVeg() {
    const counts = Array(VEG_COUNT).fill(0);
    for (const row of this.board) {
      for (const piece of row) {
        if (this._isVeg(piece) && piece.veg !== null) counts[piece.veg] += 1;
      }
    }
    let best = -1;
    for (let veg = 0; veg < VEG_COUNT; veg += 1) {
      if (counts[veg] > 0 && (best === -1 || counts[veg] > counts[best])) best = veg;
    }
    return best === -1 ? null : best;
  }

  // ---------------------------------------------------------------------------
  // Matching
  // ---------------------------------------------------------------------------

  _hasMatchAt(r, c) {
    const piece = this.board[r][c];
    if (!this._isVeg(piece) || piece.veg === null) return false;
    const veg = piece.veg;
    let horizontal = 1;
    for (const dc of [-1, 1]) {
      let cc = c + dc;
      while (inBounds(r, cc)) {
        const other = this.board[r][cc];
        if (!this._isVeg(other) || other.veg !== veg) break;
        horizontal += 1;
        cc += dc;
      }
    }
    if (horizontal >= 3) return true;
    let vertical = 1;
    for (const dr of [-1, 1]) {
      let rr = r + dr;
      while (inBounds(rr, c)) {
        const other = this.board[rr][c];
        if (!this._isVeg(other) || other.veg !== veg) break;
        vertical += 1;
        rr += dr;
      }
    }
    return vertical >= 3;
  }

  /**
   * True when the piece at (r,c) belongs to a solid 2x2 square of its colour.
   * This is the other valid-match shape (alongside straight runs of three).
   */
  _hasSquareAt(r, c) {
    const piece = this.board[r][c];
    if (!this._isVeg(piece) || piece.veg === null) return false;
    const veg = piece.veg;
    for (let top = r - 1; top <= r; top += 1) {
      for (let left = c - 1; left <= c; left += 1) {
        if (top < 0 || left < 0 || top >= ROWS - 1 || left >= COLS - 1) continue;
        const a = this.board[top][left];
        const b = this.board[top][left + 1];
        const d = this.board[top + 1][left];
        const e = this.board[top + 1][left + 1];
        if (
          this._isVeg(a) &&
          this._isVeg(b) &&
          this._isVeg(d) &&
          this._isVeg(e) &&
          a.veg === veg &&
          b.veg === veg &&
          d.veg === veg &&
          e.veg === veg
        ) {
          return true;
        }
      }
    }
    return false;
  }

  _findRuns() {
    const runs = [];
    for (let r = 0; r < ROWS; r += 1) {
      let c = 0;
      while (c < COLS) {
        const piece = this.board[r][c];
        if (!this._isVeg(piece) || piece.veg === null) {
          c += 1;
          continue;
        }
        let end = c + 1;
        while (end < COLS) {
          const next = this.board[r][end];
          if (!this._isVeg(next) || next.veg !== piece.veg) break;
          end += 1;
        }
        if (end - c >= 3) {
          const cells = [];
          for (let cc = c; cc < end; cc += 1) cells.push({ r, c: cc });
          runs.push({ dir: "h", veg: piece.veg, cells });
        }
        c = end;
      }
    }
    for (let c = 0; c < COLS; c += 1) {
      let r = 0;
      while (r < ROWS) {
        const piece = this.board[r][c];
        if (!this._isVeg(piece) || piece.veg === null) {
          r += 1;
          continue;
        }
        let end = r + 1;
        while (end < ROWS) {
          const next = this.board[end][c];
          if (!this._isVeg(next) || next.veg !== piece.veg) break;
          end += 1;
        }
        if (end - r >= 3) {
          const cells = [];
          for (let rr = r; rr < end; rr += 1) cells.push({ r: rr, c });
          runs.push({ dir: "v", veg: piece.veg, cells });
        }
        r = end;
      }
    }
    return runs;
  }

  _findSquares() {
    const squares = [];
    for (let r = 0; r < ROWS - 1; r += 1) {
      for (let c = 0; c < COLS - 1; c += 1) {
        const piece = this.board[r][c];
        if (!this._isVeg(piece) || piece.veg === null) continue;
        const veg = piece.veg;
        const others = [this.board[r][c + 1], this.board[r + 1][c], this.board[r + 1][c + 1]];
        if (others.every((other) => this._isVeg(other) && other.veg === veg)) {
          squares.push({
            r,
            c,
            veg,
            cells: [
              { r, c },
              { r, c: c + 1 },
              { r: r + 1, c },
              { r: r + 1, c: c + 1 },
            ],
          });
        }
      }
    }
    return squares;
  }

  _classifyGroup(runs, squares) {
    const longest = runs.length > 0 ? Math.max(...runs.map((run) => run.cells.length)) : 0;
    if (longest >= 5) return { special: "bottle", axis: null };
    const hasHorizontal = runs.some((run) => run.dir === "h");
    const hasVertical = runs.some((run) => run.dir === "v");
    if (hasHorizontal && hasVertical) return { special: "burst", axis: null };
    const four = runs.find((run) => run.cells.length === 4);
    if (four) return { special: "julienne", axis: four.dir === "h" ? "row" : "col" };
    if (squares.length > 0) return { special: "fish", axis: null };
    return null;
  }

  _choosePivot(group, special) {
    const basics = group.cells.filter(({ r, c }) => {
      const piece = this.board[r][c];
      return this._isVeg(piece) && piece.special === null;
    });
    if (basics.length === 0) return null;

    if (special === "fish") {
      for (const square of group.squares ?? []) {
        for (const cell of square.cells) {
          const piece = this.board[cell.r][cell.c];
          if (this._isVeg(piece) && piece.special === null) return { r: cell.r, c: cell.c };
        }
      }
      const fallback = [...basics].sort((a, b) => a.r - b.r || a.c - b.c);
      return fallback[0] ?? null;
    }

    if (special === "burst") {
      const horizontalCells = new Set();
      const verticalCells = new Set();
      for (const run of group.runs) {
        for (const cell of run.cells) (run.dir === "h" ? horizontalCells : verticalCells).add(keyOf(cell.r, cell.c));
      }
      const intersection = basics.find(({ r, c }) => {
        const key = keyOf(r, c);
        return horizontalCells.has(key) && verticalCells.has(key);
      });
      if (intersection) return intersection;
    }

    const mainRun = [...group.runs].sort((a, b) => b.cells.length - a.cells.length)[0];
    const center = (mainRun.cells.length - 1) / 2;
    const runKeys = new Map(mainRun.cells.map((cell, index) => [keyOf(cell.r, cell.c), index]));
    let candidates = basics.filter(({ r, c }) => runKeys.has(keyOf(r, c)));
    if (candidates.length === 0) candidates = basics;
    candidates.sort((a, b) => {
      const ai = runKeys.get(keyOf(a.r, a.c)) ?? 0;
      const bi = runKeys.get(keyOf(b.r, b.c)) ?? 0;
      return Math.abs(ai - center) - Math.abs(bi - center) || ai - bi;
    });
    return candidates[0];
  }

  /**
   * Connected match groups. Runs of three or more are joined to each other and
   * to solid 2x2 squares of the same vegetable. A pure 2x2 acts like a short
   * match: it clears three pieces and leaves a Snap Pea behind, mirroring the
   * way Candy Crush turns a 2x2 square into a Fish booster.
   */
  findMatchGroups() {
    const runs = this._findRuns();
    const squares = this._findSquares();
    if (runs.length === 0 && squares.length === 0) return [];

    const parent = new Map();
    const find = (key) => {
      let current = key;
      while (parent.get(current) !== current) {
        const next = parent.get(current);
        parent.set(current, parent.get(next));
        current = next;
      }
      return current;
    };
    const union = (a, b) => {
      const rootA = find(a);
      const rootB = find(b);
      if (rootA !== rootB) parent.set(rootB, rootA);
    };
    const register = (cells) => {
      for (const cell of cells) {
        const key = keyOf(cell.r, cell.c);
        if (!parent.has(key)) parent.set(key, key);
      }
      const first = keyOf(cells[0].r, cells[0].c);
      for (let index = 1; index < cells.length; index += 1) {
        union(first, keyOf(cells[index].r, cells[index].c));
      }
    };
    for (const run of runs) register(run.cells);
    for (const square of squares) register(square.cells);

    const groupedRuns = new Map();
    for (const run of runs) {
      const root = find(keyOf(run.cells[0].r, run.cells[0].c));
      if (!groupedRuns.has(root)) groupedRuns.set(root, []);
      groupedRuns.get(root).push(run);
    }

    const groupedSquares = new Map();
    for (const square of squares) {
      const root = find(keyOf(square.cells[0].r, square.cells[0].c));
      if (!groupedSquares.has(root)) groupedSquares.set(root, []);
      groupedSquares.get(root).push(square);
    }

    const roots = [...new Set([...groupedRuns.keys(), ...groupedSquares.keys()])];
    const groups = [];
    for (const root of roots) {
      const groupRuns = groupedRuns.get(root) ?? [];
      const groupSquares = groupedSquares.get(root) ?? [];
      const cellMap = new Map();
      const addCells = (cells) => {
        for (const cell of cells) {
          const key = keyOf(cell.r, cell.c);
          if (!cellMap.has(key)) cellMap.set(key, { r: cell.r, c: cell.c, key });
        }
      };
      for (const run of groupRuns) {
        addCells(run.cells);
      }
      for (const square of groupSquares) addCells(square.cells);
      const classification = this._classifyGroup(groupRuns, groupSquares);
      groups.push({
        veg: groupRuns[0]?.veg ?? groupSquares[0].veg,
        runs: groupRuns,
        squares: groupSquares,
        cells: [...cellMap.values()],
        count: cellMap.size,
        special: classification?.special ?? null,
        axis: classification?.axis ?? null,
      });
    }
    return groups;
  }

  // ---------------------------------------------------------------------------
  // Swap validation and legal moves
  // ---------------------------------------------------------------------------

  _checkSwap(a, b) {
    if (!a || !b || !Number.isInteger(a.r) || !Number.isInteger(a.c) || !Number.isInteger(b.r) || !Number.isInteger(b.c)) {
      return { valid: false, reason: "invalid" };
    }
    if (!inBounds(a.r, a.c) || !inBounds(b.r, b.c)) return { valid: false, reason: "invalid" };
    if (Math.abs(a.r - b.r) + Math.abs(a.c - b.c) !== 1) return { valid: false, reason: "not-adjacent" };
    const pieceA = this.board[a.r][a.c];
    const pieceB = this.board[b.r][b.c];
    if (!pieceA || !pieceB) return { valid: false, reason: "empty" };
    if (pieceA.kind === "mushroom" || pieceB.kind === "mushroom") {
      return { valid: false, reason: "immovable" };
    }
    if (pieceA.special === "fish" || pieceB.special === "fish") return { valid: true, reason: null };
    if (pieceA.special === "bottle" || pieceB.special === "bottle") return { valid: true, reason: null };
    if (this._isSpecial(pieceA) && this._isSpecial(pieceB)) return { valid: true, reason: null };

    this.board[a.r][a.c] = pieceB;
    this.board[b.r][b.c] = pieceA;
    const matched =
      this._hasMatchAt(a.r, a.c) ||
      this._hasMatchAt(b.r, b.c) ||
      this._hasSquareAt(a.r, a.c) ||
      this._hasSquareAt(b.r, b.c);
    this.board[a.r][a.c] = pieceA;
    this.board[b.r][b.c] = pieceB;
    return matched ? { valid: true, reason: null } : { valid: false, reason: "no-match" };
  }

  canSwap(a, b) {
    return this._checkSwap(a, b).valid;
  }

  getValidMoves() {
    const moves = [];
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (c + 1 < COLS) {
          const a = { r, c };
          const b = { r, c: c + 1 };
          if (this._checkSwap(a, b).valid) moves.push({ a, b });
        }
        if (r + 1 < ROWS) {
          const a = { r, c };
          const b = { r: r + 1, c };
          if (this._checkSwap(a, b).valid) moves.push({ a, b });
        }
      }
    }
    return moves;
  }

  /**
   * Describe the special-for-special effect after the two pieces have swapped
   * places. `a` and `b` are the original cells; the piece from a now sits at b
   * and the piece from b now sits at a.
   */
  _forcedComboAfterSwap(a, b, pieceA, pieceB) {
    const specialA = this._isSpecial(pieceA);
    const specialB = this._isSpecial(pieceB);
    if (!specialA && !specialB) return null;

    const fishA = pieceA.special === "fish";
    const fishB = pieceB.special === "fish";
    const bottleA = pieceA.special === "bottle";
    const bottleB = pieceB.special === "bottle";
    const positionA = b;
    const positionB = a;

    if (fishA || fishB) {
      if (bottleA || bottleB) {
        // A Dressing Bottle treats a Snap Pea like its vegetable colour: every
        // piece of that colour (including the pea) is hit and the pea fires.
        const bottle = bottleA ? pieceA : pieceB;
        const fish = fishA ? pieceA : pieceB;
        const bottlePosition = bottleA ? positionA : positionB;
        return {
          type: "color",
          veg: fish.veg,
          silentIds: [bottle.id],
          consume: [{ r: bottlePosition.r, c: bottlePosition.c }],
        };
      }
      if (fishA && fishB) {
        const silentIds = [pieceA.id, pieceB.id];
        const consume = [
          { r: positionA.r, c: positionA.c },
          { r: positionB.r, c: positionB.c },
        ];
        return [
          { type: "fish", r: positionA.r, c: positionA.c, veg: pieceA.veg, silentIds, consume },
          { type: "fish", r: positionB.r, c: positionB.c, veg: pieceB.veg, silentIds, consume },
        ];
      }
      const fish = fishA ? pieceA : pieceB;
      const fishPosition = fishA ? positionA : positionB;
      const other = fishA ? pieceB : pieceA;
      const otherPosition = fishA ? positionB : positionA;
      const consume = [{ r: fishPosition.r, c: fishPosition.c }];
      if (other.special) {
        // Hit the other special without silencing it, so it fires its own
        // effect in addition to the pea's target.
        consume.push({ r: otherPosition.r, c: otherPosition.c });
      }
      return {
        type: "fish",
        r: fishPosition.r,
        c: fishPosition.c,
        veg: fish.veg,
        silentIds: [fish.id],
        consume,
      };
    }

    if (bottleA || bottleB) {
      if (bottleA && bottleB) {
        return { type: "full", silentIds: [pieceA.id, pieceB.id] };
      }
      const bottle = bottleA ? pieceA : pieceB;
      const other = bottleA ? pieceB : pieceA;
      const bottlePosition = bottleA ? b : a;
      if (!other.special) {
        return {
          type: "color",
          veg: other.veg,
          silentIds: [bottle.id],
          consume: [{ r: bottlePosition.r, c: bottlePosition.c }],
        };
      }
      return {
        type: "convert",
        veg: other.veg,
        to: other.special,
        silentIds: [bottle.id],
        consume: [{ r: bottlePosition.r, c: bottlePosition.c }],
      };
    }

    if (specialA && specialB) {
      const silentIds = [pieceA.id, pieceB.id];
      if (pieceA.special === "julienne" && pieceB.special === "julienne") {
        const cells = new Map();
        for (const cell of [a, b]) {
          for (let c = 0; c < COLS; c += 1) cells.set(keyOf(cell.r, c), { r: cell.r, c });
          for (let r = 0; r < ROWS; r += 1) cells.set(keyOf(r, cell.c), { r, c: cell.c });
        }
        return { type: "targets", cells: [...cells.values()], silentIds };
      }
      if (pieceA.special === "burst" && pieceB.special === "burst") {
        return { type: "targets", cells: this._areaCells(b, 2), silentIds };
      }
      const burstCenter = pieceA.special === "burst" ? b : a;
      const crossCells = new Map();
      for (let r = burstCenter.r - 1; r <= burstCenter.r + 1; r += 1) {
        if (r < 0 || r >= ROWS) continue;
        for (let c = 0; c < COLS; c += 1) crossCells.set(keyOf(r, c), { r, c });
      }
      for (let c = burstCenter.c - 1; c <= burstCenter.c + 1; c += 1) {
        if (c < 0 || c >= COLS) continue;
        for (let r = 0; r < ROWS; r += 1) crossCells.set(keyOf(r, c), { r, c });
      }
      return { type: "targets", cells: [...crossCells.values()], silentIds };
    }
    return null;
  }

  _areaCells(center, radius) {
    const cells = [];
    for (let r = center.r - radius; r <= center.r + radius; r += 1) {
      for (let c = center.c - radius; c <= center.c + radius; c += 1) {
        if (inBounds(r, c)) cells.push({ r, c });
      }
    }
    return cells;
  }

  /**
   * A Snap Pea eats one helpful target when it wakes up. It prioritises the
   * current level goal, then specials that can start a useful chain, then
   * remaining obstacles, then vegetables (same colour first).
   */
  _chooseFishTarget(fromR, fromC, veg, exclude = new Set()) {
    const free = (r, c) => inBounds(r, c) && !exclude.has(keyOf(r, c));
    const goals = this.level.goals;

    if (goals.includes("dressing")) {
      let best = null;
      let bestLayers = 0;
      for (let r = 0; r < ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          if (this.dressing[r][c] > bestLayers && free(r, c)) {
            bestLayers = this.dressing[r][c];
            best = { r, c };
          }
        }
      }
      if (best) return best;
    }

    if (goals.includes("mushrooms") && this.mushroomsCollected < this.mushroomsTotal) {
      const mushrooms = [];
      for (let r = 0; r < ROWS; r += 1) {
        for (let c = 0; c < COLS; c += 1) {
          if (this.board[r][c]?.kind === "mushroom") mushrooms.push({ r, c });
        }
      }
      mushrooms.sort((a, b) => b.r - a.r || a.c - b.c);
      for (const mushroom of mushrooms) {
        let wrapTarget = null;
        let pieceTarget = null;
        for (let r = mushroom.r + 1; r < ROWS; r += 1) {
          if (this.wraps[r][mushroom.c] > 0) {
            if (free(r, mushroom.c)) {
              wrapTarget = { r, c: mushroom.c };
              break;
            }
            continue;
          }
          const piece = this.board[r][mushroom.c];
          if (piece?.kind === "veg" && free(r, mushroom.c)) {
            pieceTarget = { r, c: mushroom.c };
            break;
          }
        }
        if (wrapTarget) return wrapTarget;
        if (pieceTarget) return pieceTarget;
      }
    }

    let bestSpecial = null;
    let bestRank = 0;
    const ranks = { bottle: 4, burst: 3, julienne: 2, fish: 1 };
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const piece = this.board[r][c];
        if (!this._isSpecial(piece) || !free(r, c)) continue;
        const rank = ranks[piece.special] ?? 0;
        if (rank > bestRank) {
          bestRank = rank;
          bestSpecial = { r, c };
        }
      }
    }
    if (bestSpecial) return bestSpecial;

    let bestWrap = null;
    let bestWrapLayers = 0;
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        if (this.wraps[r][c] > bestWrapLayers && free(r, c)) {
          bestWrapLayers = this.wraps[r][c];
          bestWrap = { r, c };
        }
      }
    }
    if (bestWrap) return bestWrap;

    let sameColour = null;
    let anyColour = null;
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const piece = this.board[r][c];
        if (piece?.kind !== "veg" || piece.special !== null || !free(r, c)) continue;
        if (!anyColour) anyColour = { r, c };
        if (!sameColour && piece.veg === veg) sameColour = { r, c };
      }
    }
    return sameColour ?? anyColour;
  }

  // ---------------------------------------------------------------------------
  // One resolution wave
  // ---------------------------------------------------------------------------

  _resolveWave(forced, depth) {
    const groups = this.findMatchGroups();
    const pending = new Map();
    const created = [];
    const normalMatched = new Set();
    const hitCells = new Set();
    const forcedEffects = forced ? (Array.isArray(forced) ? forced : [forced]) : [];
    const silent = new Set(forcedEffects.flatMap((effect) => effect.silentIds ?? []));
    const activated = new Set();
    const queue = [];

    for (const group of groups) {
      let pivot = null;
      if (group.special) pivot = this._choosePivot(group, group.special);
      if (pivot) {
        const oldPiece = this.board[pivot.r][pivot.c];
        const isBottle = group.special === "bottle";
        const piece = this._makeVeg(
          isBottle ? null : group.veg,
          group.special,
          group.special === "julienne" ? group.axis : null,
        );
        const entry = { r: pivot.r, c: pivot.c, piece, oldPiece };
        pending.set(keyOf(pivot.r, pivot.c), entry);
        created.push(entry);
      }
      for (const cell of group.cells) normalMatched.add(keyOf(cell.r, cell.c));
    }

    const queueSpecial = (piece, r, c) => {
      if (!this._isSpecial(piece) || activated.has(piece.id)) return;
      activated.add(piece.id);
      if (piece.special === "julienne") {
        queue.push({ type: "line", axis: piece.axis ?? "row", r, c });
      } else if (piece.special === "burst") {
        queue.push({ type: "area", center: { r, c }, radius: 1 });
      } else if (piece.special === "bottle") {
        const veg = this._mostCommonVeg();
        if (veg !== null) queue.push({ type: "color", veg });
      } else if (piece.special === "fish") {
        queue.push({ type: "fish", r, c, veg: piece.veg });
      }
    };

    const addHit = (r, c) => {
      if (!inBounds(r, c)) return;
      const key = keyOf(r, c);
      hitCells.add(key);
      if (pending.has(key)) return;
      const piece = this.board[r][c];
      if (this._isVeg(piece) && piece.special && !silent.has(piece.id)) {
        queueSpecial(piece, r, c);
      }
    };

    const applyEffect = (effect) => {
      if (!effect) return;
      if (effect.type === "targets" || effect.type === "full") {
        const cells =
          effect.type === "full"
            ? this._areaCells({ r: Math.floor(ROWS / 2), c: Math.floor(COLS / 2) }, 4)
            : effect.cells;
        for (const cell of cells) addHit(cell.r, cell.c);
        return;
      }
      if (effect.type === "line") {
        if (effect.axis === "row") {
          for (let c = 0; c < COLS; c += 1) addHit(effect.r, c);
        } else {
          for (let r = 0; r < ROWS; r += 1) addHit(r, effect.c);
        }
        return;
      }
      if (effect.type === "area") {
        for (const cell of this._areaCells(effect.center, effect.radius)) addHit(cell.r, cell.c);
        return;
      }
      if (effect.type === "fish") {
        const exclude = new Set(hitCells);
        for (const key of pending.keys()) exclude.add(key);
        const target = this._chooseFishTarget(effect.r, effect.c, effect.veg, exclude);
        if (target) addHit(target.r, target.c);
        return;
      }
      if (effect.type === "color") {
        for (let r = 0; r < ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            const piece = this.board[r][c];
            if (this._isVeg(piece) && piece.veg === effect.veg) addHit(r, c);
          }
        }
        return;
      }
      if (effect.type === "convert") {
        for (let r = 0; r < ROWS; r += 1) {
          for (let c = 0; c < COLS; c += 1) {
            const key = keyOf(r, c);
            if (pending.has(key)) continue;
            const piece = this.board[r][c];
            if (!this._isVeg(piece) || piece.veg !== effect.veg || piece.special === "bottle") continue;
            if (effect.to === "julienne") {
              const axis = piece.special === "julienne" ? piece.axis ?? "row" : (r + c) % 2 === 0 ? "row" : "col";
              this._setSpecial(piece, "julienne", axis);
            } else {
              this._setSpecial(piece, "burst");
            }
            addHit(r, c);
          }
        }
      }
    };

    const drainQueue = () => {
      while (queue.length > 0) {
        const effect = queue.shift();
        applyEffect(effect);
      }
    };

    // Forced combo effects run first, so a Dressing Swirl can transform a
    // special that was also part of an ordinary match before that match fires.
    // Consume every forced participant before any effect selects a Snap Pea
    // target, so a pea cannot waste its effect on another forced participant.
    if (forcedEffects.length > 0) {
      for (const effect of forcedEffects) {
        for (const cell of effect.consume ?? []) addHit(cell.r, cell.c);
      }
      for (const effect of forcedEffects) queue.push(effect);
      drainQueue();
    }
    for (const key of normalMatched) {
      const { r, c } = parseKey(key);
      addHit(r, c);
    }
    drainQueue();

    const removedVeg = new Map();
    for (const key of hitCells) {
      if (pending.has(key)) continue;
      const { r, c } = parseKey(key);
      const piece = this.board[r][c];
      if (this._isVeg(piece)) removedVeg.set(key, { r, c, piece });
    }

    const sortedKeys = (set) =>
      [...set].sort((x, y) => {
        const a = parseKey(x);
        const b = parseKey(y);
        return a.r - b.r || a.c - b.c;
      });

    const dressingHits = [];
    for (const key of sortedKeys(hitCells)) {
      const { r, c } = parseKey(key);
      if (this.dressing[r][c] > 0) {
        this.dressing[r][c] -= 1;
        this.dressingLeft -= 1;
        dressingHits.push({ r, c, left: this.dressing[r][c] });
      }
    }

    const wrapTargets = new Set(hitCells);
    for (const key of normalMatched) {
      const { r, c } = parseKey(key);
      for (const [dr, dc] of DIRECTIONS) {
        const rr = r + dr;
        const cc = c + dc;
        if (inBounds(rr, cc)) wrapTargets.add(keyOf(rr, cc));
      }
    }
    const wrapHits = [];
    for (const key of sortedKeys(wrapTargets)) {
      const { r, c } = parseKey(key);
      if (this.wraps[r][c] > 0) {
        this.wraps[r][c] -= 1;
        this.wrapLayersLeft -= 1;
        wrapHits.push({ r, c, left: this.wraps[r][c] });
      }
    }

    const removed = [];
    for (const entry of removedVeg.values()) {
      this.board[entry.r][entry.c] = null;
      removed.push({ id: entry.piece.id, r: entry.r, c: entry.c, piece: entry.piece, replaced: false });
    }
    for (const entry of pending.values()) {
      this.board[entry.r][entry.c] = entry.piece;
      removed.push({ id: entry.oldPiece.id, r: entry.r, c: entry.c, piece: entry.oldPiece, replaced: true });
    }

    const scoreDelta =
      depth * (50 * removedVeg.size + 100 * pending.size + 100 * dressingHits.length + 100 * wrapHits.length);
    this.score += scoreDelta;
    const changed = removedVeg.size > 0 || pending.size > 0 || dressingHits.length > 0 || wrapHits.length > 0;

    return {
      changed,
      clear: {
        type: "clear",
        depth,
        removed,
        created: created.map(({ r, c, piece }) => ({ id: piece.id, r, c, piece })),
        dressingHits,
        wrapHits,
        scoreDelta,
        score: this.score,
        dressingLeft: this.dressingLeft,
        mushroomsCollected: this.mushroomsCollected,
        clearedCount: removedVeg.size,
        createdCount: created.length,
      },
    };
  }

  // ---------------------------------------------------------------------------
  // Gravity, ingredient pickup, and refill
  // ---------------------------------------------------------------------------

  _compactColumn(c) {
    let segmentStart = 0;
    for (let boundary = 0; boundary <= ROWS; boundary += 1) {
      if (boundary === ROWS || this.wraps[boundary][c] > 0) {
        const end = boundary - 1;
        if (end >= segmentStart) {
          const pieces = [];
          for (let r = segmentStart; r <= end; r += 1) {
            if (this.board[r][c]) pieces.push(this.board[r][c]);
            this.board[r][c] = null;
          }
          let target = end;
          for (let index = pieces.length - 1; index >= 0; index -= 1) {
            this.board[target][c] = pieces[index];
            target -= 1;
          }
        }
        segmentStart = boundary + 1;
      }
    }
  }

  _fillColumn(c, spawns) {
    let segmentStart = 0;
    for (let boundary = 0; boundary <= ROWS; boundary += 1) {
      if (boundary === ROWS || this.wraps[boundary][c] > 0) {
        const empties = [];
        for (let r = segmentStart; r < boundary; r += 1) {
          if (!this.board[r][c]) empties.push(r);
        }
        const count = empties.length;
        for (let index = 0; index < count; index += 1) {
          const r = empties[index];
          const piece = this._makeVeg(this.rng.int(VEG_COUNT));
          this.board[r][c] = piece;
          spawns.push({ id: piece.id, piece, to: { r, c }, fromRow: r - count });
        }
        segmentStart = boundary + 1;
      }
    }
  }

  _settleBoard() {
    const before = new Map();
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const piece = this.board[r][c];
        if (piece) before.set(piece.id, { r, c });
      }
    }

    const collected = [];
    let collectedScore = 0;
    while (true) {
      for (let c = 0; c < COLS; c += 1) this._compactColumn(c);
      let foundAtBottom = false;
      for (let c = 0; c < COLS; c += 1) {
        const piece = this.board[ROWS - 1][c];
        if (piece?.kind === "mushroom") {
          this.board[ROWS - 1][c] = null;
          const start = before.get(piece.id) ?? { r: ROWS - 1, c };
          collected.push({ id: piece.id, piece, from: start, to: { r: ROWS - 1, c } });
          this.mushroomsCollected += 1;
          collectedScore += 500;
          foundAtBottom = true;
        }
      }
      if (!foundAtBottom) break;
    }

    const spawns = [];
    for (let c = 0; c < COLS; c += 1) this._fillColumn(c, spawns);
    this.score += collectedScore;

    const collectedIds = new Set(collected.map((entry) => entry.id));
    const finalPositions = new Map();
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const piece = this.board[r][c];
        if (piece) finalPositions.set(piece.id, { r, c });
      }
    }
    const moves = [];
    for (const [id, from] of before.entries()) {
      if (collectedIds.has(id)) continue;
      const to = finalPositions.get(id);
      if (to && (to.r !== from.r || to.c !== from.c)) moves.push({ id, from, to });
    }

    return {
      type: "fall",
      moves,
      spawns,
      collected,
      scoreDelta: collectedScore,
      score: this.score,
      dressingLeft: this.dressingLeft,
      mushroomsCollected: this.mushroomsCollected,
    };
  }

  // ---------------------------------------------------------------------------
  // Full move resolution
  // ---------------------------------------------------------------------------

  _resolveAll(forced) {
    const events = [];
    let depth = 1;
    let effect = forced;
    while (true) {
      if (!effect && this.findMatchGroups().length === 0) break;
      if (depth > MAX_CASCADES) throw new Error("Cascade safety limit reached.");
      const wave = this._resolveWave(effect, depth);
      effect = null;
      if (!wave.changed) break;
      events.push(wave.clear);
      events.push(this._settleBoard());
      depth += 1;
    }
    return events;
  }

  goalsComplete() {
    for (const goal of this.level.goals) {
      if (goal === "score" && this.score < this.level.target) return false;
      if (goal === "dressing" && this.dressingLeft > 0) return false;
      if (goal === "mushrooms" && this.mushroomsCollected < this.mushroomsTotal) return false;
    }
    return true;
  }

  _evaluateOutcome() {
    if (this.goalsComplete()) return "won";
    if (this.movesLeft <= 0) return "lost";
    return "playing";
  }

  attemptSwap(a, b) {
    if (this.outcome !== "playing") {
      return { valid: false, reason: "finished", events: [], outcome: this.outcome };
    }
    const check = this._checkSwap(a, b);
    if (!check.valid) {
      return {
        valid: false,
        reason: check.reason,
        events: [{ type: "reject", a: { ...a }, b: { ...b }, reason: check.reason }],
        outcome: this.outcome,
      };
    }

    const pieceA = this.board[a.r][a.c];
    const pieceB = this.board[b.r][b.c];
    this.board[a.r][a.c] = pieceB;
    this.board[b.r][b.c] = pieceA;
    this.movesLeft -= 1;

    const events = [
      {
        type: "swap",
        a: { r: a.r, c: a.c },
        b: { r: b.r, c: b.c },
        pieces: [pieceA.id, pieceB.id],
        movesLeft: this.movesLeft,
      },
    ];
    const forced = this._forcedComboAfterSwap(a, b, pieceA, pieceB);
    const comboEvents = this._resolveAll(forced);
    // Mark the clear and refill events from a special combination so the view can
    // slow those down without changing ordinary matches.
    if (forced) {
      for (const event of comboEvents) {
        if (event.type === "clear" || event.type === "fall") event.combo = true;
      }
    }
    events.push(...comboEvents);

    let outcome = this._evaluateOutcome();
    if (outcome === "playing" && this.movesLeft > 0 && this.getValidMoves().length === 0) {
      const shuffleMoves = this.shuffleBoard();
      if (shuffleMoves) events.push({ type: "shuffle", moves: shuffleMoves });
      else outcome = "lost";
    }
    this.outcome = outcome;
    return { valid: true, events, outcome, reason: null };
  }

  /**
   * Rearrange movable vegetables until the board has no immediate matches and
   * at least one legal move. Returns visual moves, or null if no arrangement
   * was found in the bounded number of attempts.
   */
  shuffleBoard() {
    const slots = [];
    const original = [];
    for (let r = 0; r < ROWS; r += 1) {
      for (let c = 0; c < COLS; c += 1) {
        const piece = this.board[r][c];
        if (this._isVeg(piece)) {
          slots.push({ r, c });
          original.push(piece);
        }
      }
    }
    if (slots.length < 2) return null;
    const originalPositions = new Map(original.map((piece, index) => [piece.id, slots[index]]));

    for (let attempt = 0; attempt < 400; attempt += 1) {
      const shuffled = [...original];
      this.rng.shuffle(shuffled);
      for (let index = 0; index < slots.length; index += 1) {
        this.board[slots[index].r][slots[index].c] = shuffled[index];
      }
      if (this.findMatchGroups().length === 0 && this.getValidMoves().length > 0) {
        const moves = [];
        for (let index = 0; index < slots.length; index += 1) {
          const slot = slots[index];
          const piece = shuffled[index];
          const from = originalPositions.get(piece.id);
          if (from && (from.r !== slot.r || from.c !== slot.c)) {
            moves.push({ id: piece.id, from: { ...from }, to: { r: slot.r, c: slot.c } });
          }
        }
        return moves;
      }
    }

    for (let index = 0; index < slots.length; index += 1) {
      this.board[slots[index].r][slots[index].c] = original[index];
    }
    return null;
  }

  /**
   * Snapshot for simulations and bots. The returned game is fully independent
   * from this one, including its future random numbers.
   */
  clone() {
    const copy = Object.create(SaladGame.prototype);
    copy.level = this.level;
    copy.rng = this.rng.clone();
    copy.nextId = this.nextId;
    copy.board = this.board.map((row) => row.map((piece) => (piece ? { ...piece } : null)));
    copy.wraps = this.wraps.map((row) => [...row]);
    copy.dressing = this.dressing.map((row) => [...row]);
    copy.movesLeft = this.movesLeft;
    copy.score = this.score;
    copy.dressingTotal = this.dressingTotal;
    copy.dressingLeft = this.dressingLeft;
    copy.mushroomsTotal = this.mushroomsTotal;
    copy.mushroomsCollected = this.mushroomsCollected;
    copy.wrapLayersLeft = this.wrapLayersLeft;
    copy.outcome = this.outcome;
    return copy;
  }
}
