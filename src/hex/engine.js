import { rngFrom } from "../core/rng.js";

export const HEX_RADIUS = 4;
export const HEX_ROWS = HEX_RADIUS * 2 + 1;
export const HEX_COLS = HEX_ROWS;
export const VEG_COUNT = 6;
export const MAX_CASCADES = 100;
export const HEX_CELL_COUNT = 1 + 3 * HEX_RADIUS * (HEX_RADIUS + 1);

export const VEGETABLES = [
  { id: 0, key: "tomato", name: "Tomato" },
  { id: 1, key: "cucumber", name: "Cucumber" },
  { id: 2, key: "carrot", name: "Carrot" },
  { id: 3, key: "cabbage", name: "Red cabbage" },
  { id: 4, key: "pepper", name: "Yellow pepper" },
  { id: 5, key: "broccoli", name: "Broccoli" },
];

export const SPECIAL_NAMES = {
  julienne: "Julienne",
  burst: "Crouton Burst",
  bottle: "Dressing Bottle",
};

export const GOAL_LABELS = {
  score: "Fresh score",
  dressing: "Dress the bowl",
  mushrooms: "Picnic pickup",
};

const SPECIALS = new Set(["julienne", "burst", "bottle"]);
export const JULIENNE_AXES = ["column", "diag-down", "diag-up"];

const keyOf = (r, c) => `${r},${c}`;
const parseKey = (key) => {
  const [r, c] = key.split(",").map(Number);
  return { r, c };
};
const createGrid = (value) =>
  Array.from({ length: HEX_ROWS }, () => Array(HEX_COLS).fill(value));

export function hexAxial(r, c) {
  return {
    q: c - HEX_RADIUS,
    r: r - Math.floor(c / 2) - Math.floor(HEX_RADIUS / 2),
  };
}

export function hexCellExists(r, c) {
  if (r < 0 || r >= HEX_ROWS || c < 0 || c >= HEX_COLS) return false;
  const axial = hexAxial(r, c);
  return (
    Math.abs(axial.q) <= HEX_RADIUS &&
    Math.abs(axial.r) <= HEX_RADIUS &&
    Math.abs(axial.q + axial.r) <= HEX_RADIUS
  );
}

function buildHexCells() {
  const cells = [];
  for (let r = 0; r < HEX_ROWS; r += 1) {
    for (let c = 0; c < HEX_COLS; c += 1) {
      if (hexCellExists(r, c)) cells.push({ r, c });
    }
  }
  return cells;
}

export const HEX_CELLS = buildHexCells();
export const HEX_COLUMN_RANGES = Array.from({ length: HEX_COLS }, (_, c) => {
  const rows = HEX_CELLS.filter((cell) => cell.c === c).map((cell) => cell.r);
  return { c, top: Math.min(...rows), bottom: Math.max(...rows) };
});

export function hexNeighbors(r, c) {
  if (!hexCellExists(r, c)) return [];
  const neighbors = [];
  const add = (rr, cc) => {
    if (hexCellExists(rr, cc)) neighbors.push({ r: rr, c: cc });
  };
  add(r - 1, c);
  add(r + 1, c);
  if (c % 2 === 0) {
    add(r - 1, c - 1);
    add(r, c - 1);
    add(r - 1, c + 1);
    add(r, c + 1);
  } else {
    add(r, c - 1);
    add(r + 1, c - 1);
    add(r, c + 1);
    add(r + 1, c + 1);
  }
  return neighbors;
}

export function hexAdjacent(a, b) {
  return hexNeighbors(a.r, a.c).some((neighbor) => neighbor.r === b.r && neighbor.c === b.c);
}

function lineKey(axis, axial) {
  if (axis === "column") return axial.q;
  if (axis === "diag-down") return axial.r;
  if (axis === "diag-up") return axial.q + axial.r;
  return 0;
}

function cellsOnLine(axis, value) {
  return HEX_CELLS.filter((cell) => lineKey(axis, hexAxial(cell.r, cell.c)) === value);
}

export function hexLineCells(axis, r, c) {
  return cellsOnLine(axis, lineKey(axis, hexAxial(r, c)));
}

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
    if (!Number.isInteger(r) || !Number.isInteger(c) || !hexCellExists(r, c)) {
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
    if (checkCell(r, c, "Mushroom") && r === HEX_COLUMN_RANGES[c]?.bottom) {
      errors.push("A mushroom cannot start on the bottom cell of its column.");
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
  if (wrapLayers > 0 && wrapLayers + mushrooms.length >= HEX_CELL_COUNT - 8) {
    errors.push("Too much of the board is blocked.");
  }
  if (typeof level.tip !== "undefined" && typeof level.tip !== "string") {
    errors.push("Tip must be a string when present.");
  }
  return errors;
}

function parseBoardSpec(spec, makePiece, makeMushroom) {
  if (!Array.isArray(spec) || spec.length !== HEX_ROWS) {
    throw new Error("A board spec must have nine rows.");
  }
  return spec.map((row, r) => {
    if (!Array.isArray(row) || row.length !== HEX_COLS) {
      throw new Error(`Board spec row ${r} must have nine columns.`);
    }
    return row.map((entry, c) => {
      if (!hexCellExists(r, c)) return null;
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
        const axis = JULIENNE_AXES.includes(entry.axis) ? entry.axis : "column";
        return makePiece(entry.veg, special, special === "julienne" ? axis : null);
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
      axis: special === "julienne" ? axis ?? "column" : null,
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
      if (!this._fillBoardWithoutMatches()) continue;
      if (this.getValidMoves().length > 0) return;
    }
    throw new Error("Could not generate a playable board for this level.");
  }

  _fillBoardWithoutMatches() {
    for (const { r, c } of HEX_CELLS) {
      if (this.wraps[r][c] > 0 || this.board[r][c]) continue;
      let placed = false;
      for (const veg of this.rng.shuffle(Array.from({ length: VEG_COUNT }, (_, index) => index))) {
        this.board[r][c] = { id: 0, kind: "veg", veg, special: null, axis: null };
        const createsMatch = this.findMatchGroups().some((group) =>
          group.cells.some((cell) => cell.r === r && cell.c === c),
        );
        if (!createsMatch) {
          this.board[r][c] = this._makeVeg(veg);
          placed = true;
          break;
        }
        this.board[r][c] = null;
      }
      if (!placed) return false;
    }
    return true;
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
    piece.axis = special === "julienne" ? axis ?? "column" : null;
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
    for (const axis of JULIENNE_AXES) {
      const line = hexLineCells(axis, r, c).sort((left, right) =>
        axis === "column"
          ? left.r - right.r
          : hexAxial(left.r, left.c).q - hexAxial(right.r, right.c).q,
      );
      const index = line.findIndex((cell) => cell.r === r && cell.c === c);
      if (index < 0) continue;
      let length = 1;
      for (let step = index - 1; step >= 0; step -= 1) {
        const other = this.board[line[step].r][line[step].c];
        if (!this._isVeg(other) || other.veg !== veg) break;
        length += 1;
      }
      for (let step = index + 1; step < line.length; step += 1) {
        const other = this.board[line[step].r][line[step].c];
        if (!this._isVeg(other) || other.veg !== veg) break;
        length += 1;
      }
      if (length >= 3) return true;
    }
    return false;
  }

  _findRuns() {
    const lines = new Map();
    const add = (axis, lineKeyValue, order, r, c, color) => {
      const id = `${axis}:${lineKeyValue}`;
      let line = lines.get(id);
      if (!line) {
        line = { axis, cells: [] };
        lines.set(id, line);
      }
      line.cells.push({ r, c, order, color });
    };
    for (const { r, c } of HEX_CELLS) {
      const piece = this.board[r][c];
      const color = this._isVeg(piece) && piece.veg !== null ? piece.veg : null;
      const axial = hexAxial(r, c);
      add("column", axial.q, r, r, c, color);
      add("diag-down", axial.r, axial.q, r, c, color);
      add("diag-up", axial.q + axial.r, axial.q, r, c, color);
    }

    const runs = [];
    for (const line of lines.values()) {
      const cells = line.cells.sort((a, b) => a.order - b.order);
      let run = [];
      let previous = null;
      const flush = () => {
        if (run.length >= 3) {
          runs.push({
            dir: line.axis,
            veg: run[0].color,
            cells: run.map(({ r, c }) => ({ r, c })),
          });
        }
        run = [];
      };
      for (const cell of cells) {
        if (cell.color === null) {
          flush();
          previous = null;
          continue;
        }
        if (previous && (previous.color !== cell.color || previous.order + 1 !== cell.order)) {
          flush();
          previous = null;
        }
        run.push(cell);
        previous = cell;
      }
      flush();
    }
    return runs;
  }

  _classifyGroup(runs) {
    const longest = runs.length > 0 ? Math.max(...runs.map((run) => run.cells.length)) : 0;
    if (longest >= 5) return { special: "bottle", axis: null };
    const axes = new Set(runs.map((run) => run.dir));
    if (axes.size >= 2) return { special: "burst", axis: null };
    const four = runs.find((run) => run.cells.length === 4);
    if (four) return { special: "julienne", axis: four.dir };
    return null;
  }

  _choosePivot(group, special) {
    const basics = group.cells.filter(({ r, c }) => {
      const piece = this.board[r][c];
      return this._isVeg(piece) && piece.special === null;
    });
    if (basics.length === 0) return null;

    if (special === "burst") {
      const cellsByAxis = new Map();
      for (const run of group.runs) {
        if (!cellsByAxis.has(run.dir)) cellsByAxis.set(run.dir, new Set());
        for (const cell of run.cells) cellsByAxis.get(run.dir).add(keyOf(cell.r, cell.c));
      }
      const intersection = basics.find(({ r, c }) => {
        const key = keyOf(r, c);
        let axes = 0;
        for (const cells of cellsByAxis.values()) if (cells.has(key)) axes += 1;
        return axes >= 2;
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
   * Connected match groups: runs of three or more along the three hex axes,
   * joined where they cross at a shared cell. The hex chapter deliberately has
   * no Snap Pea / rhombus rule; only straight-line matches count.
   */
  findMatchGroups() {
    const runs = this._findRuns();
    if (runs.length === 0) return [];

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

    const groupedRuns = new Map();
    for (const run of runs) {
      const root = find(keyOf(run.cells[0].r, run.cells[0].c));
      if (!groupedRuns.has(root)) groupedRuns.set(root, []);
      groupedRuns.get(root).push(run);
    }

    const groups = [];
    for (const groupRuns of groupedRuns.values()) {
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
      const classification = this._classifyGroup(groupRuns);
      groups.push({
        veg: groupRuns[0].veg,
        runs: groupRuns,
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
    if (!hexCellExists(a.r, a.c) || !hexCellExists(b.r, b.c)) return { valid: false, reason: "invalid" };
    if (!hexAdjacent(a, b)) return { valid: false, reason: "not-adjacent" };
    const pieceA = this.board[a.r][a.c];
    const pieceB = this.board[b.r][b.c];
    if (!pieceA || !pieceB) return { valid: false, reason: "empty" };
    if (pieceA.kind === "mushroom" || pieceB.kind === "mushroom") {
      return { valid: false, reason: "immovable" };
    }
    if (pieceA.special === "bottle" || pieceB.special === "bottle") return { valid: true, reason: null };
    if (this._isSpecial(pieceA) && this._isSpecial(pieceB)) return { valid: true, reason: null };

    this.board[a.r][a.c] = pieceB;
    this.board[b.r][b.c] = pieceA;
    const matched = this._hasMatchAt(a.r, a.c) || this._hasMatchAt(b.r, b.c);
    this.board[a.r][a.c] = pieceA;
    this.board[b.r][b.c] = pieceB;
    return matched ? { valid: true, reason: null } : { valid: false, reason: "no-match" };
  }

  canSwap(a, b) {
    return this._checkSwap(a, b).valid;
  }

  getValidMoves() {
    const moves = [];
    for (const { r, c } of HEX_CELLS) {
      for (const neighbor of hexNeighbors(r, c)) {
        if (neighbor.r < r || (neighbor.r === r && neighbor.c <= c)) continue;
        const a = { r, c };
        const b = neighbor;
        if (this._checkSwap(a, b).valid) moves.push({ a, b });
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

    const bottleA = pieceA.special === "bottle";
    const bottleB = pieceB.special === "bottle";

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
          for (const axis of JULIENNE_AXES) {
            for (const hit of hexLineCells(axis, cell.r, cell.c)) {
              cells.set(keyOf(hit.r, hit.c), hit);
            }
          }
        }
        return { type: "targets", cells: [...cells.values()], silentIds };
      }
      if (pieceA.special === "burst" && pieceB.special === "burst") {
        return { type: "targets", cells: this._areaCells(b, 2), silentIds };
      }
      const burstCenter = pieceA.special === "burst" ? b : a;
      const crossCells = new Map();
      const centerAxial = hexAxial(burstCenter.r, burstCenter.c);
      for (const axis of JULIENNE_AXES) {
        const base = lineKey(axis, centerAxial);
        for (const offset of [-1, 0, 1]) {
          for (const hit of cellsOnLine(axis, base + offset)) {
            crossCells.set(keyOf(hit.r, hit.c), hit);
          }
        }
      }
      return { type: "targets", cells: [...crossCells.values()], silentIds };
    }
    return null;
  }

  _areaCells(center, radius) {
    const centerAxial = hexAxial(center.r, center.c);
    return HEX_CELLS.filter((cell) => {
      const axial = hexAxial(cell.r, cell.c);
      const dq = axial.q - centerAxial.q;
      const dr = axial.r - centerAxial.r;
      return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2 <= radius;
    }).map((cell) => ({ ...cell }));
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
        queue.push({ type: "line", axis: piece.axis ?? "column", r, c });
      } else if (piece.special === "burst") {
        queue.push({ type: "area", center: { r, c }, radius: 1 });
      } else if (piece.special === "bottle") {
        const veg = this._mostCommonVeg();
        if (veg !== null) queue.push({ type: "color", veg });
      }
    };

    const addHit = (r, c) => {
      if (!hexCellExists(r, c)) return;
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
            ? this._areaCells({ r: Math.floor(HEX_ROWS / 2), c: Math.floor(HEX_COLS / 2) }, HEX_RADIUS)
            : effect.cells;
        for (const cell of cells) addHit(cell.r, cell.c);
        return;
      }
      if (effect.type === "line") {
        for (const cell of hexLineCells(effect.axis, effect.r, effect.c)) addHit(cell.r, cell.c);
        return;
      }
      if (effect.type === "area") {
        for (const cell of this._areaCells(effect.center, effect.radius)) addHit(cell.r, cell.c);
        return;
      }
      if (effect.type === "color") {
        for (const { r, c } of HEX_CELLS) {
            const piece = this.board[r][c];
            if (this._isVeg(piece) && piece.veg === effect.veg) addHit(r, c);
        }
        return;
      }
      if (effect.type === "convert") {
        for (const { r, c } of HEX_CELLS) {
            const key = keyOf(r, c);
            if (pending.has(key)) continue;
            const piece = this.board[r][c];
            if (!this._isVeg(piece) || piece.veg !== effect.veg || piece.special === "bottle") continue;
            if (effect.to === "julienne") {
              const axis =
                piece.special === "julienne"
                  ? piece.axis ?? "column"
                  : JULIENNE_AXES[(hexAxial(r, c).q + hexAxial(r, c).r) % JULIENNE_AXES.length];
              this._setSpecial(piece, "julienne", axis);
            } else {
              this._setSpecial(piece, "burst");
            }
            addHit(r, c);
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
    // Consume every forced participant before resolving the forced effects.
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
      for (const neighbor of hexNeighbors(r, c)) wrapTargets.add(keyOf(neighbor.r, neighbor.c));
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
    const { top, bottom } = HEX_COLUMN_RANGES[c];
    let segmentStart = top;
    for (let boundary = top; boundary <= bottom + 1; boundary += 1) {
      if (boundary === bottom + 1 || this.wraps[boundary][c] > 0) {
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
    const { top, bottom } = HEX_COLUMN_RANGES[c];
    let segmentStart = top;
    for (let boundary = top; boundary <= bottom + 1; boundary += 1) {
      if (boundary === bottom + 1 || this.wraps[boundary][c] > 0) {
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
    for (const { r, c } of HEX_CELLS) {
      const piece = this.board[r][c];
      if (piece) before.set(piece.id, { r, c });
    }

    const collected = [];
    let collectedScore = 0;
    while (true) {
      for (let c = 0; c < HEX_COLS; c += 1) this._compactColumn(c);
      let foundAtBottom = false;
      for (let c = 0; c < HEX_COLS; c += 1) {
        const bottom = HEX_COLUMN_RANGES[c].bottom;
        const piece = this.board[bottom][c];
        if (piece?.kind === "mushroom") {
          this.board[bottom][c] = null;
          const start = before.get(piece.id) ?? { r: bottom, c };
          collected.push({ id: piece.id, piece, from: start, to: { r: bottom, c } });
          this.mushroomsCollected += 1;
          collectedScore += 500;
          foundAtBottom = true;
        }
      }
      if (!foundAtBottom) break;
    }

    const spawns = [];
    for (let c = 0; c < HEX_COLS; c += 1) this._fillColumn(c, spawns);
    this.score += collectedScore;

    const collectedIds = new Set(collected.map((entry) => entry.id));
    const finalPositions = new Map();
    for (const { r, c } of HEX_CELLS) {
      const piece = this.board[r][c];
      if (piece) finalPositions.set(piece.id, { r, c });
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
    events.push(...this._resolveAll(forced));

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
    for (const { r, c } of HEX_CELLS) {
      const piece = this.board[r][c];
      if (this._isVeg(piece)) {
        slots.push({ r, c });
        original.push(piece);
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
