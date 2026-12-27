import test from "node:test";
import assert from "node:assert/strict";
import {
  SaladGame,
  ROWS,
  COLS,
  VEG_COUNT,
  validateLevelDefinition,
  MAX_CASCADES,
} from "../src/core/engine.js";
import { RNG } from "../src/core/rng.js";
import {
  patternSpec,
  testLevel,
  cellKeys,
  countVegColor,
  colorCells,
  assertStable,
} from "./helpers.js";

test("RNG is deterministic, bounded, and clones independently", () => {
  const a = new RNG(12345);
  const b = new RNG(12345);
  const c = new RNG(54321);
  const first = Array.from({ length: 48 }, () => a.next());
  const second = Array.from({ length: 48 }, () => b.next());
  assert.deepEqual(first, second);
  assert.notDeepEqual(first, Array.from({ length: 48 }, () => c.next()));
  assert.ok(first.every((value) => value >= 0 && value < 1));
  for (let index = 0; index < 1000; index += 1) {
    const value = a.int(7);
    assert.ok(Number.isInteger(value) && value >= 0 && value < 7);
  }
  const copy = b.clone();
  const fromB = b.next();
  const fromCopy = copy.next();
  assert.equal(fromB, fromCopy);
});

test("level validation catches broken definitions", () => {
  assert.deepEqual(validateLevelDefinition(testLevel()), []);
  assert.match(validateLevelDefinition(testLevel({ goals: [] })).join(" "), /at least one goal/);
  assert.match(validateLevelDefinition(testLevel({ goals: ["sugar"] })).join(" "), /Unknown goal/);
  assert.match(validateLevelDefinition(testLevel({ target: 0 })).join(" "), /positive integer target/);
  assert.match(validateLevelDefinition(testLevel({ goals: ["dressing"] })).join(" "), /needs at least one layer/);
  assert.match(validateLevelDefinition(testLevel({ goals: ["mushrooms"] })).join(" "), /needs at least one mushroom/);
  assert.match(
    validateLevelDefinition(testLevel({ goals: ["dressing"], dressing: [[4, 4, 1]], wraps: [[4, 4, 1]] })).join(" "),
    /overlaps another feature/,
  );
  assert.match(
    validateLevelDefinition(testLevel({ goals: ["score"], target: 100, dressing: [[4, 4, 3]] })).join(" "),
    /Dressing layers must be 1 or 2/,
  );
  assert.match(
    validateLevelDefinition(testLevel({ goals: ["mushrooms"], mushrooms: [[7, 4]] })).join(" "),
    /cannot start on the bottom row/,
  );
});

test("all campaign levels validate and generate stable opening boards", async () => {
  const { LEVELS } = await import("../src/content/levels.js");
  assert.equal(LEVELS.length, 24);
  assert.deepEqual(LEVELS.map((level) => level.id), Array.from({ length: 24 }, (_, index) => index + 1));
  for (const level of LEVELS) {
    assert.deepEqual(validateLevelDefinition(level), [], `level ${level.id}`);
    for (const seed of [1, 2, 3, 4, 5, 8675309]) {
      const game = new SaladGame(level, { seed });
      assertStable(game, `level ${level.id} seed ${seed}`);
      assert.equal(game.getValidMoves().length > 0, true);
      assert.equal(game.movesLeft, level.moves);
      assert.equal(game.score, 0);
      assert.equal(game.outcome, "playing");
    }
  }
});

test("valid swaps spend one move; invalid swaps leave the position untouched", () => {
  const level = testLevel();
  const game = new SaladGame(level, { seed: 42 });
  const before = game.clone();
  const moves = game.getValidMoves();
  assert.ok(moves.length > 0);
  const result = game.attemptSwap(moves[0].a, moves[0].b);
  assert.equal(result.valid, true);
  assert.equal(result.events[0].type, "swap");
  assert.equal(game.movesLeft, level.moves - 1);
  assert.equal(result.events[0].movesLeft, game.movesLeft);
  assert.ok(result.events.some((event) => event.type === "clear"));
  assert.ok(game.score > 0);
  assertStable(game, "after valid swap");

  let invalid = null;
  for (let r = 0; r < ROWS && !invalid; r += 1) {
    for (let c = 0; c < COLS && !invalid; c += 1) {
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const a = { r, c };
        const b = { r: r + dr, c: c + dc };
        if (b.r >= ROWS || b.c >= COLS) continue;
        if (!before.canSwap(a, b)) invalid = { a, b };
      }
    }
  }
  assert.ok(invalid, "fixture should contain an invalid adjacent swap");
  const snapshot = JSON.stringify({ board: before.board, movesLeft: before.movesLeft, score: before.score });
  const rejected = before.attemptSwap(invalid.a, invalid.b);
  assert.equal(rejected.valid, false);
  assert.equal(rejected.events.length, 1);
  assert.equal(rejected.events[0].type, "reject");
  assert.equal(
    JSON.stringify({ board: before.board, movesLeft: before.movesLeft, score: before.score }),
    snapshot,
  );
  assert.equal(before.attemptSwap({ r: 0, c: 0 }, { r: 2, c: 0 }).reason, "not-adjacent");
});

test("mushrooms cannot be swapped and a rejected move costs nothing", () => {
  const level = testLevel({ goals: ["mushrooms"], moves: 15, mushrooms: [[4, 3]] });
  delete level.target;
  const game = new SaladGame(level, { seed: 3 });
  assert.equal(game.mushroomsTotal, 1);
  assert.equal(game.board[4][3].kind, "mushroom");
  const result = game.attemptSwap({ r: 4, c: 3 }, { r: 4, c: 4 });
  assert.equal(result.valid, false);
  assert.equal(result.reason, "immovable");
  assert.equal(result.events[0].type, "reject");
  assert.equal(game.movesLeft, 15);
  assert.equal(game.score, 0);
  assertStable(game, "mushroom swap rejected");
});

test("a Julienne clears the row or column it is matched in", () => {
  // Horizontal Julienne, part of an ordinary 3-match in row 4.
  let spec = patternSpec((board) => {
    board[4][1] = 0;
    board[4][2] = 0;
    board[4][3] = { veg: 0, special: "julienne", axis: "row" };
  });
  let game = new SaladGame(testLevel(), { seed: 5, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 1, "row fixture should have a single group");
  let wave = game._resolveWave(null, 1);
  assert.equal(wave.clear.createdCount, 0);
  assert.equal(wave.clear.clearedCount, 8, "row blast should clear the whole row");
  assert.ok(wave.clear.removed.every((entry) => entry.r === 4));

  // Vertical Julienne, part of an ordinary 3-match in column 4.
  spec = patternSpec((board) => {
    board[3][4] = 0;
    board[4][4] = 0;
    board[2][4] = { veg: 0, special: "julienne", axis: "col" };
  });
  game = new SaladGame(testLevel(), { seed: 5, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 1, "column fixture should have a single group");
  wave = game._resolveWave(null, 1);
  assert.equal(wave.clear.createdCount, 0);
  assert.equal(wave.clear.clearedCount, 8, "column blast should clear the whole column");
  assert.ok(wave.clear.removed.every((entry) => entry.c === 4));
});

test("a Crouton Burst matched in a line clears its 3x3 neighbourhood", () => {
  const spec = patternSpec((board) => {
    board[4][2] = 0;
    board[4][3] = 0;
    board[4][4] = { veg: 0, special: "burst" };
  });
  const game = new SaladGame(testLevel(), { seed: 6, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 1);
  const wave = game._resolveWave(null, 1);
  assert.equal(wave.clear.createdCount, 0);
  assert.equal(wave.clear.clearedCount, 10, "3x3 blast plus the match cell just outside it");
  const keys = cellKeys(wave.clear.removed);
  assert.ok(keys.has("4,2"), "the ordinary match extends one cell left of the blast");
  for (let r = 3; r <= 5; r += 1) {
    for (let c = 3; c <= 5; c += 1) assert.ok(keys.has(`${r},${c}`));
  }
});

// ---------------------------------------------------------------------------
// Special creation
// ---------------------------------------------------------------------------

const creationCases = [
  {
    name: "a 2x2 square makes a Snap Pea",
    mutate(board) {
      board[0][0] = 1;
      board[0][1] = 1;
      board[1][0] = 1;
      board[1][1] = 1;
    },
    special: "fish",
    axis: null,
    pivot: { r: 0, c: 0 },
    cleared: 3,
  },
  {
    name: "four in a horizontal line makes a row Julienne",
    mutate(board) {
      for (let c = 2; c <= 5; c += 1) board[4][c] = 1;
    },
    special: "julienne",
    axis: "row",
    pivot: { r: 4, c: 3 },
    cleared: 3,
  },
  {
    name: "four in a vertical line makes a column Julienne",
    mutate(board) {
      for (let r = 2; r <= 5; r += 1) board[r][3] = 2;
    },
    special: "julienne",
    axis: "col",
    pivot: { r: 3, c: 3 },
    cleared: 3,
  },
  {
    name: "five in a horizontal line makes a Dressing Bottle",
    mutate(board) {
      for (let c = 1; c <= 5; c += 1) board[4][c] = 4;
      board[4][6] = 0;
    },
    special: "bottle",
    axis: null,
    pivot: { r: 4, c: 3 },
    cleared: 4,
  },
  {
    name: "a T shape of five makes a Crouton Burst at the junction",
    mutate(board) {
      for (let c = 2; c <= 4; c += 1) board[4][c] = 1;
      for (let r = 2; r <= 4; r += 1) board[r][3] = 1;
    },
    special: "burst",
    axis: null,
    pivot: { r: 4, c: 3 },
    cleared: 4,
  },
  {
    name: "an L shape of five makes a Crouton Burst at the corner",
    mutate(board) {
      for (let r = 2; r <= 4; r += 1) board[r][2] = 1;
      board[4][3] = 1;
      board[4][4] = 1;
    },
    special: "burst",
    axis: null,
    pivot: { r: 4, c: 2 },
    cleared: 4,
  },
];

for (const testCase of creationCases) {
  test(`special creation: ${testCase.name}`, () => {
    const spec = patternSpec(testCase.mutate);
    const game = new SaladGame(testLevel(), { seed: 10, boardSpec: spec });
    const groups = game.findMatchGroups();
    assert.equal(groups.length, 1, "fixture should contain exactly one group");
    assert.equal(groups[0].special, testCase.special);
    const wave = game._resolveWave(null, 1);
    assert.equal(wave.clear.createdCount, 1);
    assert.equal(wave.clear.clearedCount, testCase.cleared);
    const created = wave.clear.created[0];
    assert.equal(created.r, testCase.pivot.r);
    assert.equal(created.c, testCase.pivot.c);
    assert.equal(created.piece.special, testCase.special);
    assert.equal(created.piece.axis, testCase.axis);
    assert.equal(game.board[created.r][created.c].id, created.id);
    const replaced = wave.clear.removed.filter((entry) => entry.replaced);
    assert.equal(replaced.length, 1);
    assert.equal(replaced[0].r, created.r);
    assert.equal(replaced[0].c, created.c);
    assert.equal(wave.clear.removed.filter((entry) => !entry.replaced).length, testCase.cleared);
  });
}

// ---------------------------------------------------------------------------
// Specials and combinations
// ---------------------------------------------------------------------------

function performAdjacentSwap(spec, a, b, level = testLevel()) {
  const game = new SaladGame(level, { seed: 5, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 0, "fixture must not start with matches");
  const result = game.attemptSwap(a, b);
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  return { game, result, firstClear };
}

test("Dressing Bottle + regular vegetable clears every piece of that vegetable", () => {
  const spec = patternSpec((board) => {
    board[4][3] = { special: "bottle" };
  });
  const game = new SaladGame(testLevel(), { seed: 5, boardSpec: spec });
  const targetVeg = game.board[4][4].veg;
  const expected = countVegColor(game.board, targetVeg);
  const bottleId = game.board[4][3].id;
  assert.equal(game.findMatchGroups().length, 0);
  const result = game.attemptSwap({ r: 4, c: 3 }, { r: 4, c: 4 });
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  assert.equal(firstClear.clearedCount, expected + 1, "vegetables of that colour plus the consumed bottle");
  assert.ok(firstClear.removed.some((entry) => entry.id === bottleId));
  assert.equal(firstClear.createdCount, 0);
});

test("Snap Pea creation clears three of the square and leaves the pea on a pivot", () => {
  let fixture = null;
  for (let r = 0; r < 7 && !fixture; r += 1) {
    for (let c = 0; c < 7 && !fixture; c += 1) {
      for (let veg = 0; veg < VEG_COUNT && !fixture; veg += 1) {
        const spec = patternSpec((board) => {
          for (const [rr, cc] of [[r, c], [r, c + 1], [r + 1, c], [r + 1, c + 1]]) board[rr][cc] = veg;
        });
        const game = new SaladGame(testLevel(), { seed: 5, boardSpec: spec });
        const groups = game.findMatchGroups();
        if (groups.length === 1 && groups[0].count === 4 && groups[0].special === "fish") {
          fixture = { r, c, veg, spec };
        }
      }
    }
  }
  assert.ok(fixture, "Pattern board should contain a clean pure 2x2 fixture.");
  const game = new SaladGame(testLevel(), { seed: 5, boardSpec: fixture.spec });
  const group = game.findMatchGroups()[0];
  assert.equal(group.runs.length, 0);
  assert.equal(group.squares.length, 1);
  assert.equal(group.special, "fish");
  assert.equal(group.axis, null);
  const wave = game._resolveWave(null, 1);
  assert.equal(wave.clear.createdCount, 1);
  assert.equal(wave.clear.clearedCount, 3);
  const created = wave.clear.created[0];
  assert.equal(created.piece.special, "fish");
  assert.equal(created.piece.veg, fixture.veg);
  assert.deepEqual({ r: created.r, c: created.c }, { r: fixture.r, c: fixture.c });
  assert.equal(game.board[created.r][created.c].id, created.id);
});

test("a swap that completes a 2x2 square is a valid move and creates a Snap Pea", () => {
  const spec = patternSpec((board) => {
    board[0][0] = 1;
    board[0][1] = 1;
    board[1][0] = 1;
    board[1][1] = 0;
    board[1][2] = 1;
  });
  const game = new SaladGame(testLevel(), { seed: 5, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 0, "the 2x2 square does not exist until the swap");
  assert.equal(game.canSwap({ r: 1, c: 1 }, { r: 1, c: 2 }), true);
  const result = game.attemptSwap({ r: 1, c: 1 }, { r: 1, c: 2 });
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  assert.equal(firstClear.createdCount, 1);
  assert.equal(firstClear.created[0].piece.special, "fish");
  assert.deepEqual({ r: firstClear.created[0].r, c: firstClear.created[0].c }, { r: 0, c: 0 });
});

test("Snap Pea swaps with an adjacent vegetable of another colour and eats a dressed tile", () => {
  const spec = patternSpec((board) => {
    board[4][3] = { veg: board[4][3], special: "fish" };
  });
  const level = testLevel({
    goals: ["dressing"],
    moves: 20,
    dressing: [
      [6, 1, 2],
      [2, 6, 1],
    ],
  });
  delete level.target;
  const game = new SaladGame(level, { seed: 5, boardSpec: spec });
  const fishId = game.board[4][3].id;
  const partnerId = game.board[4][4].id;
  assert.equal(game.findMatchGroups().length, 0);
  assert.notEqual(game.board[4][3].veg, game.board[4][4].veg, "fixture should test a different-colour partner");
  assert.equal(game.canSwap({ r: 4, c: 3 }, { r: 4, c: 4 }), true);
  const result = game.attemptSwap({ r: 4, c: 3 }, { r: 4, c: 4 });
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  assert.equal(firstClear.removed.filter((entry) => entry.id === fishId).length, 1);
  assert.equal(firstClear.removed.some((entry) => entry.id === partnerId), false, "the partner vegetable is not consumed");
  assert.equal(firstClear.createdCount, 0);
  assert.equal(firstClear.clearedCount, 2, "the pea and the eaten dressed vegetable");
  const dressingHit = firstClear.dressingHits.find((hit) => hit.r === 6 && hit.c === 1);
  assert.deepEqual(dressingHit, { r: 6, c: 1, left: 1 });
  assert.equal(game.board[4][3].id, partnerId, "the partner takes the pea's old cell");
  let fishRemaining = false;
  for (const row of game.board) for (const piece of row) if (piece?.special === "fish") fishRemaining = true;
  assert.equal(fishRemaining, false);
});

test("Snap Pea peels a Lettuce Wrap when no goal tile or special is available", () => {
  const spec = patternSpec((board) => {
    board[4][3] = { veg: board[4][3], special: "fish" };
  });
  const level = testLevel({ moves: 20, wraps: [[6, 1, 2]] });
  const game = new SaladGame(level, { seed: 5, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 0);
  const result = game.attemptSwap({ r: 4, c: 3 }, { r: 4, c: 4 });
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  assert.deepEqual(firstClear.wrapHits.find((hit) => hit.r === 6 && hit.c === 1), { r: 6, c: 1, left: 1 });
});

test("two Snap Peas can be swapped together and each eats a target", () => {
  const spec = patternSpec((board) => {
    board[4][3] = { veg: board[4][3], special: "fish" };
    board[4][4] = { veg: board[4][4], special: "fish" };
  });
  const level = testLevel({
    moves: 20,
    goals: ["dressing"],
    dressing: [
      [6, 1, 2],
      [6, 6, 1],
    ],
  });
  delete level.target;
  const game = new SaladGame(level, { seed: 5, boardSpec: spec });
  const fishIds = [game.board[4][3].id, game.board[4][4].id];
  assert.equal(game.findMatchGroups().length, 0);
  const result = game.attemptSwap({ r: 4, c: 3 }, { r: 4, c: 4 });
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  for (const id of fishIds) assert.equal(firstClear.removed.filter((entry) => entry.id === id).length, 1);
  assert.equal(game.dressing[6][1], 1);
  assert.equal(game.dressing[6][6], 0);
  let fishRemaining = false;
  for (const row of game.board) for (const piece of row) if (piece?.special === "fish") fishRemaining = true;
  assert.equal(fishRemaining, false);
});

test("Dressing Bottle + a colour special becomes a Dressing Swirl", () => {
  for (const special of ["julienne", "burst"]) {
    const spec = patternSpec((board) => {
      board[4][3] = { special: "bottle" };
      board[4][4] = { veg: 3, special, axis: "row" };
    });
    const game = new SaladGame(testLevel(), { seed: 5, boardSpec: spec });
    const targetCells = colorCells(game.board, 3);
    assert.equal(game.findMatchGroups().length, 0);
    const result = game.attemptSwap({ r: 4, c: 3 }, { r: 4, c: 4 });
    assert.equal(result.valid, true);
    const firstClear = result.events.find((event) => event.type === "clear");
    const removedKeys = cellKeys(firstClear.removed);
    for (const cell of targetCells) assert.ok(removedKeys.has(`${cell.r},${cell.c}`));
    const converted = firstClear.removed.filter((entry) => entry.piece.veg === 3 && entry.piece.special === special);
    assert.equal(converted.length, targetCells.length);
    assert.ok(firstClear.clearedCount > targetCells.length, "converted specials must also fire");
    assert.ok(firstClear.clearedCount <= 64);
    assertStable(game, `Dressing Swirl ${special}`);
  }
});

test("special combinations clear the expected shapes", () => {
  const cases = [
    {
      name: "Julienne + Julienne",
      a: { veg: 2, special: "julienne", axis: "row" },
      b: { veg: 3, special: "julienne", axis: "col" },
      expected: 22,
    },
    {
      name: "Julienne + Crouton Burst",
      a: { veg: 2, special: "julienne", axis: "row" },
      b: { veg: 3, special: "burst" },
      expected: 39,
    },
    {
      name: "Crouton Burst + Crouton Burst",
      a: { veg: 2, special: "burst" },
      b: { veg: 3, special: "burst" },
      expected: 25,
    },
    {
      name: "Dressing Bottle + Dressing Bottle",
      a: { special: "bottle" },
      b: { special: "bottle" },
      expected: 64,
    },
  ];
  for (const combo of cases) {
    const spec = patternSpec((board) => {
      board[4][3] = combo.a;
      board[4][4] = combo.b;
    });
    const { game, firstClear } = performAdjacentSwap(spec, { r: 4, c: 3 }, { r: 4, c: 4 });
    assert.equal(firstClear.clearedCount, combo.expected, combo.name);
    assertStable(game, combo.name);
  }
});

test("a special caught in a blast fires once and extends the chain", () => {
  const spec = patternSpec((board) => {
    // A row-clearing Julienne matched on the left, and a second Julienne in
    // the same row whose column blast should fire as part of the same wave.
    board[4][1] = 0;
    board[4][2] = 0;
    board[4][3] = { veg: 0, special: "julienne", axis: "row" };
    board[4][6] = { veg: 2, special: "julienne", axis: "col" };
  });
  const game = new SaladGame(testLevel(), { seed: 12, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 1);
  const wave = game._resolveWave(null, 1);
  const keys = cellKeys(wave.clear.removed);
  for (let r = 0; r < ROWS; r += 1) assert.ok(keys.has(`${r},6`), "second Julienne column should clear");
  const removedIds = wave.clear.removed.map((entry) => entry.id);
  assert.equal(new Set(removedIds).size, removedIds.length, "no special may be removed twice");
});

test("dressing loses one layer per hit, including from blasts", () => {
  const level = testLevel({ goals: ["dressing"], target: undefined, dressing: [[4, 3, 2], [4, 4, 1], [5, 0, 1]] });
  delete level.target;
  const spec = patternSpec((board) => {
    board[4][2] = 0;
    board[4][3] = 0;
    board[4][4] = 0;
  });
  let game = new SaladGame(level, { seed: 13, boardSpec: spec });
  assert.equal(game.dressingTotal, 4);
  assert.equal(game.dressingLeft, 4);
  let wave = game._resolveWave(null, 1);
  assert.equal(game.dressingLeft, 2);
  assert.equal(game.dressing[4][3], 1);
  assert.equal(game.dressing[4][4], 0);
  assert.equal(game.dressing[5][0], 1);

  // A second visit to the same two-layer tile clears its final layer.
  game._settleBoard();
  // Use a fresh fixture for the final layer so this test measures only the
  // layering behavior and not any follow-up cascades.
  const spec2 = patternSpec((board) => {
    board[4][2] = 0;
    board[4][3] = 0;
    board[4][4] = 0;
  });
  const game2 = new SaladGame(
    testLevel({ goals: ["dressing"], target: undefined, dressing: [[4, 3, 1]], moves: 40 }),
    { seed: 14, boardSpec: spec2 },
  );
  const wave2 = game2._resolveWave(null, 1);
  assert.equal(game2.dressing[4][3], 0);
  assert.equal(wave2.clear.dressingHits.find((hit) => hit.r === 4 && hit.c === 3).left, 0);
  assert.equal(game2.dressingLeft, 0);
  assert.equal(game2.goalsComplete(), true);
  assert.ok(wave.clear.dressingHits.length >= 2);
});

test("a row blast wipes dressing far away without needing a match there", () => {
  const level = testLevel({ goals: ["dressing"], target: undefined, dressing: [[4, 0, 2]] });
  delete level.target;
  const spec = patternSpec((board) => {
    board[4][1] = 0;
    board[4][2] = 0;
    board[4][3] = { veg: 0, special: "julienne", axis: "row" };
  });
  const game = new SaladGame(level, { seed: 15, boardSpec: spec });
  const wave = game._resolveWave(null, 1);
  assert.equal(game.dressing[4][0], 1);
  assert.ok(wave.clear.dressingHits.some((hit) => hit.r === 4 && hit.c === 0 && hit.left === 1));
});

test("a match beside a Lettuce Wrap peels one layer; blasts peel directly", () => {
  const level = testLevel({ wraps: [[3, 3, 2], [4, 0, 2]] });
  const spec = patternSpec((board) => {
    board[4][1] = 0;
    board[4][2] = 0;
    board[4][3] = { veg: 0, special: "julienne", axis: "row" };
  });
  const game = new SaladGame(level, { seed: 16, boardSpec: spec });
  const wave = game._resolveWave(null, 1);
  assert.equal(game.wraps[3][3], 1, "wrap beside the match peels exactly one layer");
  assert.equal(game.wraps[4][0], 1, "blast through a wrapped cell peels it too");
  assert.equal(game.wrapLayersLeft, 2);
  assert.ok(wave.clear.wrapHits.some((hit) => hit.r === 3 && hit.c === 3 && hit.left === 1));
  assert.ok(wave.clear.wrapHits.some((hit) => hit.r === 4 && hit.c === 0 && hit.left === 1));
});

test("a fully peeled Lettuce Wrap opens its cell for gravity and refill", () => {
  const level = testLevel({ wraps: [[3, 4, 1]] });
  const spec = patternSpec((board) => {
    board[4][2] = 0;
    board[4][3] = 0;
    board[4][4] = 0;
    board[3][4] = null;
  });
  const game = new SaladGame(level, { seed: 17, boardSpec: spec });
  assert.equal(game.wraps[3][4], 1);
  assert.equal(game.board[3][4], null);
  game._resolveWave(null, 1);
  assert.equal(game.wraps[3][4], 0);
  game._settleBoard();
  assert.ok(game.board[3][4], "open wrapped cell should fill when it settles");
  assertStable(game, "opened wrap");
});

// ---------------------------------------------------------------------------
// Ingredients, gravity, saving, and outcomes
// ---------------------------------------------------------------------------

test("a mushroom falls and is collected on the bottom row", () => {
  const level = testLevel({ goals: ["mushrooms"], target: undefined, moves: 20, mushrooms: [[6, 3]] });
  delete level.target;
  const spec = patternSpec((board) => {
    board[6][3] = "M";
    board[7][2] = 0;
    board[7][3] = 0;
    board[7][4] = 0;
  });
  const game = new SaladGame(level, { seed: 21, boardSpec: spec });
  assert.equal(game.mushroomsTotal, 1);
  assert.equal(game.mushroomsCollected, 0);
  const wave = game._resolveWave(null, 1);
  assert.equal(wave.changed, true);
  const fall = game._settleBoard();
  assert.equal(game.mushroomsCollected, 1);
  assert.equal(fall.collected.length, 1);
  assert.equal(fall.collected[0].to.r, 7);
  assert.equal(fall.scoreDelta, 500);
  assert.equal(game.goalsComplete(), true);
  let stillThere = false;
  for (const row of game.board) for (const piece of row) if (piece?.kind === "mushroom") stillThere = true;
  assert.equal(stillThere, false);
});

test("a mushroom waits above a wrapped cell until the wrap is cleared", () => {
  const level = testLevel({ goals: ["mushrooms"], target: undefined, wraps: [[6, 3, 1]], mushrooms: [[5, 3]] });
  delete level.target;
  const spec = patternSpec((board) => {
    board[5][3] = "M";
  });
  const game = new SaladGame(level, { seed: 22, boardSpec: spec });
  game._settleBoard();
  assert.equal(game.mushroomsCollected, 0);
  assert.equal(game.board[5][3].kind, "mushroom");
  assert.equal(game.wraps[6][3], 1);
});

test("scoring the last required goal wins before a zero-move loss check", () => {
  const swapGame = new SaladGame(testLevel({ moves: 1, target: 1 }), { seed: 23 });
  const move = swapGame.getValidMoves()[0];
  const res = swapGame.attemptSwap(move.a, move.b);
  assert.equal(swapGame.movesLeft, 0);
  assert.ok(swapGame.score >= 1);
  assert.equal(res.outcome, "won");

  const loseGame = new SaladGame(testLevel({ moves: 1, target: 1_000_000_000 }), { seed: 24 });
  const losingMove = loseGame.getValidMoves()[0];
  const losingRes = loseGame.attemptSwap(losingMove.a, losingMove.b);
  assert.equal(loseGame.movesLeft, 0);
  assert.equal(losingRes.outcome, "lost");
  assert.equal(loseGame.attemptSwap(losingMove.a, losingMove.b).reason, "finished");
});

test("dressing win requires every layer, not just every decorated cell", () => {
  const level = testLevel({ goals: ["dressing"], target: undefined, dressing: [[4, 3, 2]], moves: 20 });
  delete level.target;
  const spec = patternSpec((board) => {
    board[4][2] = 0;
    board[4][3] = 0;
    board[4][4] = 0;
  });
  const game = new SaladGame(level, { seed: 25, boardSpec: spec });
  game._resolveWave(null, 1);
  assert.equal(game.dressing[4][3], 1);
  assert.equal(game.goalsComplete(), false);
});

test("a clone is independent and the shuffle preserves pieces", () => {
  const game = new SaladGame(testLevel(), { seed: 31 });
  const clone = game.clone();
  const move = game.getValidMoves()[0];
  game.attemptSwap(move.a, move.b);
  assert.equal(clone.movesLeft, 40);
  assert.equal(clone.score, 0);
  assert.notEqual(clone.rng.state, game.rng.state);

  const shuffleGame = new SaladGame(testLevel(), { seed: 32 });
  const idsBefore = new Set();
  for (const row of shuffleGame.board) for (const piece of row) if (piece) idsBefore.add(piece.id);
  const moves = shuffleGame.shuffleBoard();
  assert.ok(Array.isArray(moves));
  assert.equal(shuffleGame.findMatchGroups().length, 0);
  assert.ok(shuffleGame.getValidMoves().length > 0);
  const idsAfter = new Set();
  for (const row of shuffleGame.board) for (const piece of row) if (piece) idsAfter.add(piece.id);
  assert.deepEqual(idsAfter, idsBefore, "shuffle must keep the same piece objects");
  assert.ok(moves.every((move) => idsBefore.has(move.id)));
});

test("valid moves only include swaps that match or fire a special", () => {
  const game = new SaladGame(testLevel(), { seed: 41 });
  const valid = game.getValidMoves();
  assert.ok(valid.length > 0);
  for (const move of valid) assert.equal(game.canSwap(move.a, move.b), true);
  let checked = 0;
  for (let r = 0; r < ROWS; r += 1) {
    for (let c = 0; c < COLS; c += 1) {
      for (const [dr, dc] of [[0, 1], [1, 0]]) {
        const b = { r: r + dr, c: c + dc };
        if (b.r >= ROWS || b.c >= COLS) continue;
        const listed = valid.some(
          (move) =>
            (move.a.r === r && move.a.c === c && move.b.r === b.r && move.b.c === b.c) ||
            (move.b.r === r && move.b.c === c && move.a.r === b.r && move.a.c === b.c),
        );
        assert.equal(listed, game.canSwap({ r, c }, b));
        checked += 1;
      }
    }
  }
  assert.equal(checked, 112);
});

void MAX_CASCADES;
