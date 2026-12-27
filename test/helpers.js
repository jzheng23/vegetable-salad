import assert from "node:assert/strict";
import { ROWS, COLS, VEG_COUNT } from "../src/core/engine.js";

/** A safe, match-free Latin-style board that tests can edit in place. */
export function patternSpec(mutate) {
  const spec = Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: COLS }, (_, c) => (c + 2 * r) % VEG_COUNT),
  );
  if (mutate) mutate(spec);
  return spec;
}

export function testLevel(extra = {}) {
  return { id: 1, moves: 40, goals: ["score"], target: 1_000_000_000, ...extra };
}

export function cellKeys(cells) {
  return new Set(cells.map((cell) => `${cell.r},${cell.c}`));
}

export function countVegColor(board, veg) {
  let count = 0;
  for (const row of board) {
    for (const piece of row) {
      if (piece?.kind === "veg" && piece.veg === veg) count += 1;
    }
  }
  return count;
}

export function colorCells(board, veg) {
  const cells = [];
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const piece = board[r][c];
      if (piece?.kind === "veg" && piece.veg === veg) cells.push({ r, c });
    }
  }
  return cells;
}

export function assertStable(game, label = "") {
  assert.equal(game.findMatchGroups().length, 0, `${label} contains an unresolved match`);
  assert.ok(game.movesLeft >= 0, `${label} has negative moves`);
  assert.ok(game.score >= 0, `${label} has negative score`);
  assert.ok(game.dressingLeft >= 0, `${label} has negative dressing`);
  assert.ok(game.wrapLayersLeft >= 0, `${label} has negative wraps`);
  assert.ok(game.mushroomsCollected <= game.mushroomsTotal, `${label} collected too many mushrooms`);

  const ids = new Set();
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      const piece = game.board[r][c];
      if (game.wraps[r][c] > 0) {
        assert.equal(piece, null, `${label} has a piece inside a Lettuce Wrap at ${r},${c}`);
      } else {
        assert.ok(piece, `${label} has an empty open cell at ${r},${c}`);
      }
      if (piece) {
        assert.ok(!ids.has(piece.id), `${label} reused piece id ${piece.id}`);
        ids.add(piece.id);
        if (piece.kind === "veg") {
          if (piece.special === "bottle") {
            assert.equal(piece.veg, null, `${label} has a coloured Dressing Bottle`);
          } else {
            assert.ok(Number.isInteger(piece.veg) && piece.veg >= 0 && piece.veg < VEG_COUNT, `${label} has invalid vegetable`);
          }
        }
      }
      assert.ok(game.wraps[r][c] >= 0 && game.wraps[r][c] <= 2, `${label} has invalid wrap layer`);
      assert.ok(game.dressing[r][c] >= 0 && game.dressing[r][c] <= 2, `${label} has invalid dressing layer`);
    }
  }
  if (game.outcome === "playing" && game.movesLeft > 0) {
    assert.ok(game.getValidMoves().length > 0, `${label} is playing with no legal move`);
  }
}
