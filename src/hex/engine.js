import { rngFrom } from "../core/rng.js";

/**
 * A true flat-top hex board in an odd-q vertical layout, shaped as a hexagon.
 *
 * The 61 cells form a radius-4 hex island. Columns are vertically stacked and
 * odd columns are shifted down by half a hex, so one cell has six neighbors.
 * The three straight-line axes are the column, the "\" diagonal, and the "/"
 * diagonal. The row and column sizes below describe the bounding box; use
 * hexCellExists or HEX_CELLS to iterate the actual island.
 */
export const HEX_RADIUS = 4;
export const HEX_ROWS = HEX_RADIUS * 2 + 1;
export const HEX_COLS = HEX_ROWS;
export const HEX_COLOR_COUNT = 5;
export const HEX_CELL_COUNT = 1 + 3 * HEX_RADIUS * (HEX_RADIUS + 1);
export const HEX_TARGET = 15000;
export const HEX_MOVES = 18;

const keyOf = (r, c) => r * HEX_COLS + c;
const sameCell = (a, b) => a.r === b.r && a.c === b.c;

function inBounds(r, c) {
  return r >= 0 && r < HEX_ROWS && c >= 0 && c < HEX_COLS;
}

/** Centered axial coordinates for an offset cell on the radius-4 island. */
export function hexAxial(r, c) {
  return {
    q: c - HEX_RADIUS,
    r: r - Math.floor(c / 2) - Math.floor(HEX_RADIUS / 2),
  };
}

export function hexCellExists(r, c) {
  if (!inBounds(r, c)) return false;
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

function colorOf(cell) {
  if (cell === null || cell === undefined) return null;
  return typeof cell === "object" ? cell.veg : cell;
}

function swapCells(board, a, b) {
  const first = board[a.r][a.c];
  board[a.r][a.c] = board[b.r][b.c];
  board[b.r][b.c] = first;
}

/** The six edge-neighbors of a hex cell, in bounds. */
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
  return hexNeighbors(a.r, a.c).some((neighbor) => sameCell(neighbor, b));
}

/**
 * Find every contiguous run of three or more vegetables along all three hex
 * axes. The function accepts a board of pieces or a board of colour numbers,
 * which the generator and tests use directly.
 */
export function findHexMatches(board) {
  const lines = new Map();
  const add = (axis, lineKey, order, r, c, color) => {
    const id = `${axis}:${lineKey}`;
    let line = lines.get(id);
    if (!line) {
      line = { axis, cells: [] };
      lines.set(id, line);
    }
    line.cells.push({ r, c, order, color });
  };

  for (const { r, c } of HEX_CELLS) {
    const color = colorOf(board[r]?.[c]);
    const { q, r: axialRow } = hexAxial(r, c);
    add("column", q, r, r, c, color);
    add("diag-down", axialRow, q, r, c, color);
    add("diag-up", q + axialRow, q, r, c, color);
  }

  const groups = [];
  for (const line of lines.values()) {
    const cells = line.cells.sort((a, b) => a.order - b.order);
    let run = [];
    let previous = null;
    const flush = () => {
      if (run.length >= 3) {
        groups.push({
          axis: line.axis,
          color: run[0].color,
          length: run.length,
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
  return groups;
}

/** Every swap of two neighboring cells that would create a line match. */
export function getValidHexSwaps(board) {
  const swaps = [];
  for (const { r, c } of HEX_CELLS) {
    if (colorOf(board[r]?.[c]) === null) continue;
    for (const neighbor of hexNeighbors(r, c)) {
      if (keyOf(neighbor.r, neighbor.c) <= keyOf(r, c)) continue;
      if (colorOf(board[neighbor.r]?.[neighbor.c]) === null) continue;
      const a = { r, c };
      const b = neighbor;
      swapCells(board, a, b);
      const groups = findHexMatches(board);
      const matched = groups.some((group) =>
        group.cells.some((cell) => sameCell(cell, a) || sameCell(cell, b)),
      );
      swapCells(board, a, b);
      if (matched) swaps.push({ a, b });
    }
  }
  return swaps;
}

/**
 * Build a colour grid with no matches and at least one legal swap. Only the
 * 61 island cells are filled; the unused corners of the bounding box stay null.
 */
function generateCleanGrid(rng) {
  for (let attempt = 0; attempt < 500; attempt += 1) {
    const board = Array.from({ length: HEX_ROWS }, () => Array(HEX_COLS).fill(null));
    let complete = true;
    for (const { r, c } of HEX_CELLS) {
      const choices = rng.shuffle([0, 1, 2, 3, 4]);
      let placed = false;
      for (const color of choices) {
        board[r][c] = color;
        const groups = findHexMatches(board);
        if (!groups.some((group) => group.cells.some((cell) => cell.r === r && cell.c === c))) {
          placed = true;
          break;
        }
        board[r][c] = null;
      }
      if (!placed) {
        complete = false;
        break;
      }
    }
    if (!complete || findHexMatches(board).length > 0) continue;
    if (getValidHexSwaps(board).length === 0) continue;
    return board;
  }
  throw new Error("Could not generate a playable hex board.");
}

export class HexGame {
  constructor({ seed = 1, target = HEX_TARGET, moves = HEX_MOVES, spec = null } = {}) {
    if (!Number.isInteger(target) || target < 1) throw new Error("The score target must be a positive integer.");
    if (!Number.isInteger(moves) || moves < 1) throw new Error("The move budget must be a positive integer.");
    this.rng = rngFrom(seed);
    this.ids = { next: 1 };
    this.target = target;
    this.movesLeft = moves;
    this.score = 0;
    this.outcome = "playing";

    if (spec) {
      if (!Array.isArray(spec) || spec.length !== HEX_ROWS || spec.some((row) => !Array.isArray(row) || row.length !== HEX_COLS)) {
        throw new Error("A hex board spec must have nine rows of nine cells.");
      }
      this.board = Array.from({ length: HEX_ROWS }, (_, r) =>
        Array.from({ length: HEX_COLS }, (_, c) => {
          if (!hexCellExists(r, c)) return null;
          const veg = colorOf(spec[r][c]);
          return veg === null ? null : { id: this.ids.next++, veg };
        }),
      );
    } else {
      this.board = this.generateBoard();
    }
  }

  generateBoard() {
    const colors = generateCleanGrid(this.rng);
    return colors.map((row, r) =>
      row.map((veg, c) => {
        if (!hexCellExists(r, c)) return null;
        return { id: this.ids.next++, veg };
      }),
    );
  }

  getValidMoves() {
    return getValidHexSwaps(this.board);
  }

  getHint() {
    let best = null;
    for (const move of this.getValidMoves()) {
      const copy = this.clone();
      const result = copy.attemptSwap(move.a, move.b);
      const gain = result.valid ? result.score - this.score : -1;
      if (result.valid && (!best || gain > best.gain)) best = { ...move, gain };
    }
    return best;
  }

  attemptSwap(a, b) {
    if (this.outcome !== "playing") return { valid: false, reason: "finished", events: [] };
    if (!a || !b || !hexCellExists(a.r, a.c) || !hexCellExists(b.r, b.c)) {
      return { valid: false, reason: "invalid", events: [] };
    }
    if (!hexAdjacent(a, b)) return { valid: false, reason: "not-adjacent", events: [] };
    if (!this.board[a.r][a.c] || !this.board[b.r][b.c]) {
      return { valid: false, reason: "empty", events: [] };
    }

    const pieceA = this.board[a.r][a.c];
    const pieceB = this.board[b.r][b.c];
    swapCells(this.board, a, b);
    let groups = findHexMatches(this.board);
    const createsMatch = groups.some((group) =>
      group.cells.some((cell) => sameCell(cell, a) || sameCell(cell, b)),
    );
    if (!createsMatch) {
      swapCells(this.board, a, b);
      return { valid: false, reason: "no-match", events: [] };
    }

    this.movesLeft -= 1;
    const events = [
      {
        type: "swap",
        moves: [
          { id: pieceA.id, from: { ...a }, to: { ...b } },
          { id: pieceB.id, from: { ...b }, to: { ...a } },
        ],
      },
    ];

    let depth = 1;
    while (groups.length > 0) {
      const clearedMap = new Map();
      for (const group of groups) {
        for (const cell of group.cells) clearedMap.set(keyOf(cell.r, cell.c), cell);
      }
      const cleared = [...clearedMap.values()]
        .sort((left, right) => keyOf(left.r, left.c) - keyOf(right.r, right.c))
        .map(({ r, c }) => {
          const piece = this.board[r][c];
          return { r, c, id: piece.id, veg: piece.veg };
        });

      const scoreDelta = depth * 50 * cleared.length;
      this.score += scoreDelta;
      events.push({ type: "clear", depth, cells: cleared, scoreDelta, score: this.score });

      for (const cell of cleared) this.board[cell.r][cell.c] = null;

      const moves = [];
      const spawns = [];
      for (let c = 0; c < HEX_COLS; c += 1) {
        const { top, bottom } = HEX_COLUMN_RANGES[c];
        let write = bottom;
        for (let r = bottom; r >= top; r -= 1) {
          const piece = this.board[r][c];
          if (!piece) continue;
          if (r !== write) {
            this.board[write][c] = piece;
            this.board[r][c] = null;
            moves.push({ id: piece.id, from: { r, c }, to: { r: write, c } });
          }
          write -= 1;
        }
        for (let r = write; r >= top; r -= 1) {
          const piece = { id: this.ids.next++, veg: this.rng.int(HEX_COLOR_COUNT) };
          this.board[r][c] = piece;
          spawns.push({ id: piece.id, veg: piece.veg, to: { r, c } });
        }
      }
      events.push({ type: "fall", moves, spawns });
      groups = findHexMatches(this.board);
      depth += 1;
    }

    if (this.score >= this.target) this.outcome = "won";
    else if (this.movesLeft <= 0) this.outcome = "lost";

    if (this.outcome === "playing" && this.getValidMoves().length === 0) {
      this.reshuffle();
      events.push({
        type: "shuffle",
        cells: this.board.flatMap((row) => row.filter(Boolean)).map((piece) => ({ id: piece.id, veg: piece.veg })),
      });
    }

    return {
      valid: true,
      reason: null,
      events,
      outcome: this.outcome,
      score: this.score,
      movesLeft: this.movesLeft,
    };
  }

  reshuffle() {
    const colors = generateCleanGrid(this.rng);
    for (const { r, c } of HEX_CELLS) this.board[r][c].veg = colors[r][c];
  }

  clone() {
    const copy = Object.create(HexGame.prototype);
    copy.rng = this.rng.clone();
    copy.ids = { next: this.ids.next };
    copy.target = this.target;
    copy.movesLeft = this.movesLeft;
    copy.score = this.score;
    copy.outcome = this.outcome;
    copy.board = this.board.map((row) => row.map((piece) => (piece ? { ...piece } : null)));
    return copy;
  }
}
