import test from "node:test";
import assert from "node:assert/strict";
import {
  HEX_CELL_COUNT,
  HEX_COLS,
  HEX_MOVES,
  HEX_ROWS,
  HEX_TARGET,
  HexGame,
  findHexMatches,
  hexAdjacent,
  hexNeighbors,
} from "../src/hex/engine.js";
import { RNG } from "../src/core/rng.js";

const keyOf = (r, c) => r * HEX_COLS + c;

function emptyBoard() {
  return Array.from({ length: HEX_ROWS }, () => Array(HEX_COLS).fill(null));
}

function boardWith(cells, color = 2) {
  const board = emptyBoard();
  for (const [r, c] of cells) board[r][c] = color;
  return board;
}

function adjacentPairs() {
  const pairs = [];
  for (let r = 0; r < HEX_ROWS; r += 1) {
    for (let c = 0; c < HEX_COLS; c += 1) {
      for (const neighbor of hexNeighbors(r, c)) {
        if (keyOf(neighbor.r, neighbor.c) > keyOf(r, c)) pairs.push({ a: { r, c }, b: neighbor });
      }
    }
  }
  return pairs;
}

function colorKey(piece) {
  return piece ? piece.veg : null;
}

test("the hex board is a 9 by 7 field with true six-way adjacency", () => {
  assert.equal(HEX_ROWS, 7);
  assert.equal(HEX_COLS, 9);
  assert.equal(HEX_CELL_COUNT, 63);
  assert.equal(HEX_TARGET, 15000);
  assert.equal(HEX_MOVES, 18);

  assert.equal(hexNeighbors(3, 4).length, 6);
  assert.ok(hexAdjacent({ r: 3, c: 4 }, { r: 2, c: 3 }), "upper-left diagonal neighbor");
  assert.ok(hexAdjacent({ r: 3, c: 4 }, { r: 3, c: 5 }), "right diagonal neighbor");

  let degreeSum = 0;
  for (let r = 0; r < HEX_ROWS; r += 1) {
    for (let c = 0; c < HEX_COLS; c += 1) {
      for (const neighbor of hexNeighbors(r, c)) {
        assert.ok(hexAdjacent(neighbor, { r, c }), "adjacency must be symmetric");
        degreeSum += 1;
      }
    }
  }
  assert.equal(degreeSum / 2, 158, "the 9 by 7 hex field should have 158 shared edges");
});

test("matches can run along the column and both diagonal hex axes", () => {
  const vertical = findHexMatches(boardWith([[0, 0], [1, 0], [2, 0]]));
  assert.equal(vertical.length, 1);
  assert.equal(vertical[0].axis, "column");
  assert.equal(vertical[0].length, 3);

  const downRight = findHexMatches(boardWith([[0, 0], [0, 1], [1, 2]]));
  assert.equal(downRight.length, 1);
  assert.equal(downRight[0].axis, "diag-down");

  const upRight = findHexMatches(boardWith([[2, 0], [1, 1], [1, 2]]));
  assert.equal(upRight.length, 1);
  assert.equal(upRight[0].axis, "diag-up");
});

test("hex matching does not treat square-grid horizontal triples as lines", () => {
  const groups = findHexMatches(boardWith([[1, 0], [1, 1], [1, 2]]));
  assert.deepEqual(groups, []);
});

test("runs require contiguous cells and include longer matches", () => {
  const four = findHexMatches(boardWith([[0, 0], [1, 0], [2, 0], [3, 0]]));
  assert.equal(four.length, 1);
  assert.equal(four[0].length, 4);

  const gapped = findHexMatches(boardWith([[0, 0], [1, 0], [3, 0]]));
  assert.deepEqual(gapped, []);
});

test("generated hex boards are clean, filled, and always have a legal swap", () => {
  for (let seed = 1; seed <= 20; seed += 1) {
    const game = new HexGame({ seed });
    const pieces = game.board.flat().filter(Boolean);
    assert.equal(pieces.length, HEX_CELL_COUNT);
    assert.equal(new Set(pieces.map((piece) => piece.id)).size, HEX_CELL_COUNT);
    assert.equal(findHexMatches(game.board).length, 0);
    assert.ok(game.getValidMoves().length > 0);
    assert.ok(pieces.every((piece) => piece.veg >= 0 && piece.veg < 5));
  }
});

test("the six-way adjacency creates both vertical and diagonal legal moves", () => {
  const game = new HexGame({ seed: 2 });
  const moves = game.getValidMoves();
  assert.ok(moves.some(({ a, b }) => a.c === b.c), "expected a vertical legal swap");
  assert.ok(moves.some(({ a, b }) => a.c !== b.c), "expected a diagonal legal swap");
  const before = game.board.map((row) => row.map(colorKey));
  game.getValidMoves();
  assert.deepEqual(game.board.map((row) => row.map(colorKey)), before, "checking moves must not mutate the board");
});

test("a diagonal swap can clear a match and settle into a clean full board", () => {
  const game = new HexGame({ seed: 2 });
  const move = game.getValidMoves().find(({ a, b }) => a.c !== b.c);
  assert.ok(move, "seed 2 should offer a diagonal match");
  const result = game.attemptSwap(move.a, move.b);
  assert.equal(result.valid, true);
  assert.equal(game.movesLeft, HEX_MOVES - 1);
  assert.ok(game.score > 0);
  assert.equal(findHexMatches(game.board).length, 0);
  assert.equal(game.board.flat().filter(Boolean).length, HEX_CELL_COUNT);
  assert.equal(result.events[0].type, "swap");
  assert.ok(result.events.some((event) => event.type === "clear"));
  assert.ok(result.events.some((event) => event.type === "fall"));
});

test("invalid and non-neighbor swaps cost nothing", () => {
  const game = new HexGame({ seed: 3 });
  const valid = new Set(game.getValidMoves().map(({ a, b }) => `${keyOf(a.r, a.c)}-${keyOf(b.r, b.c)}`));
  const invalid = adjacentPairs().find(({ a, b }) => !valid.has(`${keyOf(a.r, a.c)}-${keyOf(b.r, b.c)}`));
  assert.ok(invalid, "expected at least one adjacent non-match");
  const before = game.board.map((row) => row.map(colorKey));
  const result = game.attemptSwap(invalid.a, invalid.b);
  assert.equal(result.valid, false);
  assert.equal(result.reason, "no-match");
  assert.equal(game.movesLeft, HEX_MOVES);
  assert.equal(game.score, 0);
  assert.deepEqual(game.board.map((row) => row.map(colorKey)), before);

  const far = game.attemptSwap({ r: 0, c: 0 }, { r: 2, c: 0 });
  assert.equal(far.valid, false);
  assert.equal(far.reason, "not-adjacent");
});

test("the event log reconstructs the final board for the UI", () => {
  const game = new HexGame({ seed: 4, target: 1e12 });
  const hint = game.getHint();
  assert.ok(hint);
  const initialBoard = game.board.map((row) => row.map((piece) => (piece ? { ...piece } : null)));
  const result = game.attemptSwap(hint.a, hint.b);
  assert.equal(result.valid, true);

  const pieces = new Map();
  for (const row of game.board) {
    for (const piece of row) if (piece) pieces.set(piece.id, { r: -1, c: -1, veg: piece.veg });
  }

  const replayed = new Map();
  for (let r = 0; r < HEX_ROWS; r += 1) {
    for (let c = 0; c < HEX_COLS; c += 1) {
      const piece = initialBoard[r][c];
      if (piece) replayed.set(piece.id, { r, c, veg: piece.veg });
    }
  }

  for (const event of result.events) {
    if (event.type === "swap") {
      for (const move of event.moves) {
        const current = replayed.get(move.id);
        assert.deepEqual({ r: current.r, c: current.c }, move.from);
        current.r = move.to.r;
        current.c = move.to.c;
      }
    } else if (event.type === "clear") {
      const byCell = new Map([...replayed].map(([id, pos]) => [`${pos.r},${pos.c}`, { id, ...pos }]));
      for (const cell of event.cells) {
        const actual = byCell.get(`${cell.r},${cell.c}`);
        assert.ok(actual, `clear at ${cell.r},${cell.c} should reference a live tile`);
        assert.equal(actual.id, cell.id);
        assert.equal(actual.veg, cell.veg);
        replayed.delete(cell.id);
      }
    } else if (event.type === "fall") {
      for (const move of event.moves) {
        const current = replayed.get(move.id);
        assert.deepEqual({ r: current.r, c: current.c }, move.from);
        current.r = move.to.r;
        current.c = move.to.c;
      }
      for (const spawn of event.spawns) {
        assert.equal(replayed.has(spawn.id), false);
        replayed.set(spawn.id, { r: spawn.to.r, c: spawn.to.c, veg: spawn.veg });
      }
    } else if (event.type === "shuffle") {
      for (const cell of event.cells) replayed.get(cell.id).veg = cell.veg;
    }
  }

  assert.equal(replayed.size, HEX_CELL_COUNT);
  for (let r = 0; r < HEX_ROWS; r += 1) {
    for (let c = 0; c < HEX_COLS; c += 1) {
      const piece = game.board[r][c];
      assert.ok(piece);
      const replayedPiece = replayed.get(piece.id);
      assert.deepEqual(replayedPiece, { r, c, veg: piece.veg });
    }
  }
});

test("win and loss outcomes follow the score target and move budget", () => {
  const winning = new HexGame({ seed: 5, target: 1 });
  const winMove = winning.getValidMoves()[0];
  const winResult = winning.attemptSwap(winMove.a, winMove.b);
  assert.equal(winResult.valid, true);
  assert.equal(winning.outcome, "won");
  assert.ok(winning.score >= 1);

  const losing = new HexGame({ seed: 5, target: 1e12, moves: 1 });
  const loseMove = losing.getValidMoves()[0];
  const loseResult = losing.attemptSwap(loseMove.a, loseMove.b);
  assert.equal(loseResult.valid, true);
  assert.equal(losing.movesLeft, 0);
  assert.equal(losing.outcome, "lost");
});

test("hints and clones never mutate the live game", () => {
  const game = new HexGame({ seed: 9, target: 1e12 });
  const before = game.board.map((row) => row.map((piece) => (piece ? { ...piece } : null)));
  const hint = game.getHint();
  assert.ok(hint, "a playable board should have a hint");
  assert.equal(game.score, 0);
  assert.equal(game.movesLeft, HEX_MOVES);
  assert.deepEqual(game.board, before);

  const copy = game.clone();
  const result = copy.attemptSwap(hint.a, hint.b);
  assert.equal(result.valid, true);
  assert.equal(game.score, 0);
  assert.equal(game.movesLeft, HEX_MOVES);
  assert.equal(copy.movesLeft, HEX_MOVES - 1);
  assert.ok(copy.score > 0);
  assert.deepEqual(game.board, before);
});

test("repeated moves keep every column full and leave no unresolved matches", () => {
  for (let seed = 1; seed <= 4; seed += 1) {
    const game = new HexGame({ seed, target: 1e12, moves: 10 });
    const picker = new RNG(seed * 101);
    while (game.outcome === "playing") {
      const move = picker.pick(game.getValidMoves());
      const result = game.attemptSwap(move.a, move.b);
      assert.equal(result.valid, true);
      assert.equal(findHexMatches(game.board).length, 0);
      for (const row of game.board) assert.ok(row.every(Boolean));
    }
    assert.equal(game.movesLeft, 0);
    assert.equal(game.outcome, "lost");
  }
});
