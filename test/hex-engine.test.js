import test from "node:test";
import assert from "node:assert/strict";
import {
  SaladGame,
  HEX_CELLS,
  HEX_CELL_COUNT,
  HEX_COLS,
  HEX_COLUMN_RANGES,
  HEX_RADIUS,
  HEX_ROWS,
  JULIENNE_AXES,
  VEG_COUNT,
  VEGETABLES,
  hexAdjacent,
  hexAxial,
  hexCellExists,
  hexLineCells,
  hexNeighbors,
  validateLevelDefinition,
} from "../src/hex/engine.js";
import { LEVELS } from "../src/hex/levels.js";
import {
  assertStable,
  cellKeys,
  cleanSpec,
  colorCells,
  countVegColor,
  fixtureSpec,
  patternSpec,
  testLevel,
} from "./hex-helpers.js";

const keysOf = (cells) => cellKeys(cells);

test("the playfield is a 61-cell radius-4 hex island with six neighbors", () => {
  assert.equal(HEX_RADIUS, 4);
  assert.equal(HEX_ROWS, 9);
  assert.equal(HEX_COLS, 9);
  assert.equal(HEX_CELL_COUNT, 61);
  assert.equal(HEX_CELLS.length, 61);
  assert.deepEqual(
    HEX_COLUMN_RANGES.map((column) => column.bottom - column.top + 1),
    [5, 6, 7, 8, 9, 8, 7, 6, 5],
  );
  assert.equal(hexCellExists(0, 0), false);
  assert.equal(hexCellExists(0, 4), true);
  assert.equal(hexCellExists(4, 0), true);
  assert.equal(hexCellExists(8, 0), false);
  assert.equal(hexCellExists(4, 4), true);
  assert.equal(HEX_CELLS.filter((cell) => !hexCellExists(cell.r, cell.c)).length, 0);
  assert.equal(hexNeighbors(4, 4).length, 6);
  assert.equal(hexNeighbors(0, 4).length, 3);
  assert.ok(hexAdjacent({ r: 4, c: 4 }, { r: 4, c: 5 }));

  let directedEdges = 0;
  for (const { r, c } of HEX_CELLS) {
    for (const neighbor of hexNeighbors(r, c)) {
      directedEdges += 1;
      assert.ok(hexAdjacent(neighbor, { r, c }), `neighbor relation at ${r},${c} must be symmetric`);
    }
  }
  assert.equal(directedEdges / 2, 156);
  assert.equal(VEG_COUNT, 6);
  assert.ok(VEGETABLES.some((vegetable) => vegetable.key === "broccoli"));
});

test("hex level validation catches broken definitions", () => {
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
    validateLevelDefinition(testLevel({ goals: ["mushrooms"], mushrooms: [[6, 0]] })).join(" "),
    /cannot start on the bottom cell of its column/,
  );
  assert.match(
    validateLevelDefinition(testLevel({ goals: ["score"], target: 100, wraps: [[0, 0, 1]] })).join(" "),
    /invalid cell/,
  );
});

test("all 25 hex campaign levels validate and generate stable opening boards", () => {
  assert.equal(LEVELS.length, 25);
  assert.deepEqual(LEVELS.map((level) => level.id), Array.from({ length: 25 }, (_, index) => index + 25));
  for (const level of LEVELS) {
    assert.deepEqual(validateLevelDefinition(level), [], `level ${level.id}`);
    for (const seed of [1, 2, 8675309]) {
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
  for (const a of HEX_CELLS) {
    for (const b of hexNeighbors(a.r, a.c)) {
      if (b.r < a.r || (b.r === a.r && b.c <= a.c)) continue;
      if (!before.canSwap(a, b)) {
        invalid = { a: { ...a }, b: { ...b } };
        break;
      }
    }
    if (invalid) break;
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
  assert.equal(before.attemptSwap({ r: 0, c: 4 }, { r: 2, c: 4 }).reason, "not-adjacent");
  assert.equal(before.attemptSwap({ r: 0, c: 0 }, { r: 0, c: 3 }).reason, "invalid");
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

test("a Julienne clears the column, down-right diagonal, or up-right diagonal it is matched in", () => {
  const cases = [
    {
      name: "column",
      seed: 2,
      cells: [{ r: 3, c: 4 }, { r: 4, c: 4 }, { r: 5, c: 4 }],
      mutate(board) {
        board[3][4] = { veg: 0, special: "julienne", axis: "column" };
        board[4][4] = 0;
        board[5][4] = 0;
      },
    },
    {
      name: "down-right diagonal",
      seed: 2,
      cells: [{ r: 4, c: 3 }, { r: 5, c: 4 }, { r: 5, c: 5 }],
      mutate(board) {
        board[4][3] = { veg: 0, special: "julienne", axis: "diag-down" };
        board[5][4] = 0;
        board[5][5] = 0;
      },
    },
    {
      name: "up-right diagonal",
      seed: 2,
      cells: [{ r: 4, c: 4 }, { r: 4, c: 3 }, { r: 3, c: 5 }],
      mutate(board) {
        board[4][4] = { veg: 0, special: "julienne", axis: "diag-up" };
        board[4][3] = 0;
        board[3][5] = 0;
      },
    },
  ];
  for (const testCase of cases) {
    const spec = fixtureSpec(testCase.seed, testCase.mutate);
    const game = new SaladGame(testLevel(), { seed: 5, boardSpec: spec });
    const groups = game.findMatchGroups();
    assert.equal(groups.length, 1, `${testCase.name} should contain one match group`);
    assert.equal(groups[0].runs.length, 1);
    assert.equal(groups[0].runs[0].dir, testCase.name === "column" ? "column" : testCase.name === "down-right diagonal" ? "diag-down" : "diag-up");
    const specialLocation = testCase.cells.find(({ r, c }) => game.board[r][c].special === "julienne");
    const line = hexLineCells(
      testCase.name === "column" ? "column" : testCase.name === "down-right diagonal" ? "diag-down" : "diag-up",
      specialLocation.r,
      specialLocation.c,
    );
    const wave = game._resolveWave(null, 1);
    assert.equal(wave.clear.createdCount, 0);
    assert.equal(wave.clear.clearedCount, line.length);
    assert.deepEqual(keysOf(wave.clear.removed), keysOf(line));
  }
});

test("a Crouton Burst matched in a line clears its radius-1 hex neighbourhood", () => {
  const spec = fixtureSpec(1, (board) => {
    board[4][4] = { veg: 5, special: "burst" };
    board[5][4] = 5;
    board[6][4] = 5;
  });
  const game = new SaladGame(testLevel(), { seed: 6, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 1);
  const wave = game._resolveWave(null, 1);
  assert.equal(wave.clear.createdCount, 0);
  const expected = [...game._areaCells({ r: 4, c: 4 }, 1), { r: 6, c: 4 }];
  assert.equal(wave.clear.clearedCount, expected.length);
  assert.deepEqual(keysOf(wave.clear.removed), keysOf(expected));
});

test("special creation on hex lines: rhombus fish, Julienne directions, bottle, and burst", () => {
  const cases = [
    {
      name: "a pure rhombus makes a Snap Pea",
      seed: 4,
      mutate(board) {
        board[4][4] = 1;
        board[4][5] = 1;
        board[3][5] = 1;
        board[4][6] = 1;
      },
      special: "fish",
      axis: null,
      pivots: [[4, 4], [4, 5], [3, 5], [4, 6]],
      cleared: 3,
    },
    {
      name: "four in a column makes a column Julienne",
      seed: 4,
      mutate(board) {
        for (let r = 2; r <= 5; r += 1) board[r][4] = 1;
      },
      special: "julienne",
      axis: "column",
      pivots: [[2, 4], [3, 4], [4, 4], [5, 4]],
      cleared: 3,
    },
    {
      name: "four on the down-right diagonal makes a diagonal Julienne",
      seed: 5,
      mutate(board) {
        board[4][3] = 2;
        board[5][4] = 2;
        board[5][5] = 2;
        board[6][6] = 2;
      },
      special: "julienne",
      axis: "diag-down",
      pivots: [[4, 3], [5, 4], [5, 5], [6, 6]],
      cleared: 3,
    },
    {
      name: "four on the up-right diagonal makes a diagonal Julienne",
      seed: 4,
      mutate(board) {
        board[5][2] = 3;
        board[4][3] = 3;
        board[4][4] = 3;
        board[3][5] = 3;
      },
      special: "julienne",
      axis: "diag-up",
      pivots: [[5, 2], [4, 3], [4, 4], [3, 5]],
      cleared: 3,
    },
    {
      name: "five in a column makes a Dressing Bottle",
      seed: 6,
      mutate(board) {
        for (let r = 2; r <= 6; r += 1) board[r][4] = 4;
      },
      special: "bottle",
      axis: null,
      pivots: [[2, 4], [3, 4], [4, 4], [5, 4], [6, 4]],
      cleared: 4,
    },
    {
      name: "two crossing runs make a Crouton Burst at the junction",
      seed: 13,
      mutate(board) {
        board[3][4] = 2;
        board[4][4] = 2;
        board[5][4] = 2;
        board[4][3] = 2;
        board[3][5] = 2;
      },
      special: "burst",
      axis: null,
      pivots: [[4, 4]],
      cleared: 4,
    },
  ];
  for (const testCase of cases) {
    const spec = fixtureSpec(testCase.seed, testCase.mutate);
    const game = new SaladGame(testLevel(), { seed: 10, boardSpec: spec });
    const groups = game.findMatchGroups();
    assert.equal(groups.length, 1, `${testCase.name} should be one group`);
    assert.equal(groups[0].special, testCase.special, testCase.name);
    assert.equal(groups[0].axis, testCase.axis, testCase.name);
    const wave = game._resolveWave(null, 1);
    assert.equal(wave.clear.createdCount, 1, testCase.name);
    assert.equal(wave.clear.clearedCount, testCase.cleared, testCase.name);
    const created = wave.clear.created[0];
    assert.equal(created.piece.special, testCase.special);
    assert.equal(created.piece.axis, testCase.axis);
    assert.ok(testCase.pivots.some(([r, c]) => r === created.r && c === created.c), "pivot should be on the match");
    if (testCase.special === "bottle") assert.equal(created.piece.veg, null);
    assert.equal(game.board[created.r][created.c].id, created.id);
    const replaced = wave.clear.removed.filter((entry) => entry.replaced);
    assert.equal(replaced.length, 1);
    assert.equal(wave.clear.removed.filter((entry) => !entry.replaced).length, testCase.cleared);
  }
});

test("Snap Pea creation clears three of the rhombus and leaves the pea behind", () => {
  const spec = fixtureSpec(4, (board) => {
    board[4][4] = 1;
    board[4][5] = 1;
    board[3][5] = 1;
    board[4][6] = 1;
  });
  const game = new SaladGame(testLevel(), { seed: 10, boardSpec: spec });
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
  assert.equal(created.piece.veg, 1);
  assert.ok([[4, 4], [4, 5], [3, 5], [4, 6]].some(([r, c]) => r === created.r && c === created.c));
  assert.equal(game.board[created.r][created.c].id, created.id);
});

test("a swap that completes a hex rhombus is a valid move and creates a Snap Pea", () => {
  const spec = fixtureSpec(1, (board) => {
    board[0][3] = 2;
    board[0][4] = 2;
    board[0][5] = 2;
  });
  const game = new SaladGame(testLevel(), { seed: 5, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 0, "the rhombus does not exist until the swap");
  assert.equal(game.canSwap({ r: 1, c: 4 }, { r: 2, c: 4 }), true);
  const result = game.attemptSwap({ r: 1, c: 4 }, { r: 2, c: 4 });
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  assert.equal(firstClear.createdCount, 1);
  assert.equal(firstClear.created[0].piece.special, "fish");
  assert.deepEqual({ r: firstClear.created[0].r, c: firstClear.created[0].c }, { r: 0, c: 3 });
});

test("Dressing Bottle + regular vegetable clears every piece of that vegetable", () => {
  const spec = patternSpec((board) => {
    board[4][4] = { special: "bottle" };
  });
  const game = new SaladGame(testLevel(), { seed: 5, boardSpec: spec });
  const targetVeg = game.board[4][5].veg;
  const expected = countVegColor(game.board, targetVeg);
  const bottleId = game.board[4][4].id;
  assert.equal(game.findMatchGroups().length, 0);
  const result = game.attemptSwap({ r: 4, c: 4 }, { r: 4, c: 5 });
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  assert.equal(firstClear.clearedCount, expected + 1, "vegetables of that colour plus the consumed bottle");
  assert.ok(firstClear.removed.some((entry) => entry.id === bottleId));
  assert.equal(firstClear.createdCount, 0);
});

test("Snap Pea swaps with a neighbor and eats a target without consuming the neighbor", () => {
  const base = cleanSpec(1);
  const fishCell = { r: 4, c: 4 };
  const partnerCell = hexNeighbors(fishCell.r, fishCell.c).find((cell) => base[cell.r][cell.c] !== base[fishCell.r][fishCell.c]);
  assert.ok(partnerCell, "fixture should have a differently coloured neighbor");
  const spec = fixtureSpec(1, (board) => {
    board[fishCell.r][fishCell.c] = { veg: board[fishCell.r][fishCell.c], special: "fish" };
  });
  const level = testLevel({
    goals: ["dressing"],
    moves: 20,
    dressing: [
      [2, 2, 2],
      [2, 6, 1],
    ],
  });
  delete level.target;
  const game = new SaladGame(level, { seed: 5, boardSpec: spec });
  const fishId = game.board[fishCell.r][fishCell.c].id;
  const partnerId = game.board[partnerCell.r][partnerCell.c].id;
  assert.equal(game.findMatchGroups().length, 0);
  assert.equal(game.canSwap(fishCell, partnerCell), true);
  const result = game.attemptSwap(fishCell, partnerCell);
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  assert.equal(firstClear.removed.filter((entry) => entry.id === fishId).length, 1);
  assert.equal(firstClear.removed.some((entry) => entry.id === partnerId), false, "the partner vegetable is not consumed");
  assert.equal(firstClear.createdCount, 0);
  assert.equal(firstClear.clearedCount, 2, "the pea and the eaten dressed vegetable");
  assert.deepEqual(firstClear.dressingHits.find((hit) => hit.r === 2 && hit.c === 2), { r: 2, c: 2, left: 1 });
  assert.equal(game.board[fishCell.r][fishCell.c].id, partnerId, "the partner takes the pea's old cell");
  let fishRemaining = false;
  for (const row of game.board) for (const piece of row) if (piece?.special === "fish") fishRemaining = true;
  assert.equal(fishRemaining, false);
});

test("Snap Pea peels a Lettuce Wrap when no special or goal tile is available", () => {
  const spec = fixtureSpec(1, (board) => {
    board[4][4] = { veg: board[4][4], special: "fish" };
  });
  const level = testLevel({ moves: 20, wraps: [[2, 2, 2]] });
  const game = new SaladGame(level, { seed: 5, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 0);
  const result = game.attemptSwap({ r: 4, c: 4 }, { r: 4, c: 5 });
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  assert.deepEqual(firstClear.wrapHits.find((hit) => hit.r === 2 && hit.c === 2), { r: 2, c: 2, left: 1 });
});

test("two Snap Peas can be swapped together and each eats a target", () => {
  const spec = fixtureSpec(1, (board) => {
    board[4][4] = { veg: board[4][4], special: "fish" };
    board[4][5] = { veg: board[4][5], special: "fish" };
  });
  const level = testLevel({
    moves: 20,
    goals: ["dressing"],
    dressing: [
      [2, 2, 1],
      [2, 6, 1],
    ],
  });
  delete level.target;
  const game = new SaladGame(level, { seed: 5, boardSpec: spec });
  const fishIds = [game.board[4][4].id, game.board[4][5].id];
  assert.equal(game.findMatchGroups().length, 0);
  const result = game.attemptSwap({ r: 4, c: 4 }, { r: 4, c: 5 });
  assert.equal(result.valid, true);
  const firstClear = result.events.find((event) => event.type === "clear");
  for (const id of fishIds) assert.equal(firstClear.removed.filter((entry) => entry.id === id).length, 1);
  assert.equal(game.dressing[2][2], 0);
  assert.equal(game.dressing[2][6], 0);
  let fishRemaining = false;
  for (const row of game.board) for (const piece of row) if (piece?.special === "fish") fishRemaining = true;
  assert.equal(fishRemaining, false);
});

test("Dressing Bottle + a colour special becomes a Dressing Swirl", () => {
  for (const special of ["julienne", "burst"]) {
    const spec = fixtureSpec(1, (board) => {
      board[4][4] = { special: "bottle" };
      board[4][5] = { veg: board[4][5], special, axis: "column" };
    });
    const game = new SaladGame(testLevel(), { seed: 5, boardSpec: spec });
    const targetVeg = game.board[4][5].veg;
    const targetCells = colorCells(game.board, targetVeg);
    assert.equal(game.findMatchGroups().length, 0);
    const result = game.attemptSwap({ r: 4, c: 4 }, { r: 4, c: 5 });
    assert.equal(result.valid, true);
    const firstClear = result.events.find((event) => event.type === "clear");
    const removedKeys = keysOf(firstClear.removed);
    for (const cell of targetCells) assert.ok(removedKeys.has(`${cell.r},${cell.c}`));
    const converted = firstClear.removed.filter((entry) => entry.piece.veg === targetVeg && entry.piece.special === special);
    assert.equal(converted.length, targetCells.length);
    assert.ok(firstClear.clearedCount > targetCells.length, "converted specials must also fire");
    assert.ok(firstClear.clearedCount <= 61);
    assertStable(game, `Dressing Swirl ${special}`);
  }
});

test("special combinations use the hex lines, hex bands, and hex area", () => {
  const a = { r: 4, c: 3 };
  const b = { r: 4, c: 4 };
  const makeGame = (first, second) =>
    new SaladGame(testLevel(), {
      seed: 7,
      boardSpec: fixtureSpec(1, (board) => {
        board[a.r][a.c] = { veg: board[a.r][a.c], ...first };
        board[b.r][b.c] = { veg: board[b.r][b.c], ...second };
      }),
    });

  const julienne = { special: "julienne", axis: "column" };
  const burst = { special: "burst" };
  const doubleJulienne = makeGame(julienne, julienne);
  const julienneCells = new Set();
  for (const cell of [a, b]) {
    for (const axis of JULIENNE_AXES) {
      for (const hit of hexLineCells(axis, cell.r, cell.c)) julienneCells.add(`${hit.r},${hit.c}`);
    }
  }
  const julienneEffect = doubleJulienne._forcedComboAfterSwap(a, b, doubleJulienne.board[a.r][a.c], doubleJulienne.board[b.r][b.c]);
  assert.equal(julienneEffect.type, "targets");
  assert.equal(new Set(julienneEffect.cells.map((cell) => `${cell.r},${cell.c}`)).size, julienneCells.size);
  assert.deepEqual(new Set(julienneEffect.cells.map((cell) => `${cell.r},${cell.c}`)), julienneCells);

  const doubleBurst = makeGame(burst, burst);
  const burstEffect = doubleBurst._forcedComboAfterSwap(a, b, doubleBurst.board[a.r][a.c], doubleBurst.board[b.r][b.c]);
  assert.equal(burstEffect.type, "targets");
  assert.equal(new Set(burstEffect.cells.map((cell) => `${cell.r},${cell.c}`)).size, doubleBurst._areaCells(b, 2).length);

  const mixed = makeGame(julienne, burst);
  const mixedEffect = mixed._forcedComboAfterSwap(a, b, mixed.board[a.r][a.c], mixed.board[b.r][b.c]);
  assert.equal(mixedEffect.type, "targets");
  const center = hexAxial(a.r, a.c);
  const expectedBand = new Set();
  for (const cell of HEX_CELLS) {
    const axial = hexAxial(cell.r, cell.c);
    if (
      Math.abs(axial.q - center.q) <= 1 ||
      Math.abs(axial.r - center.r) <= 1 ||
      Math.abs(axial.q + axial.r - (center.q + center.r)) <= 1
    ) {
      expectedBand.add(`${cell.r},${cell.c}`);
    }
  }
  assert.deepEqual(new Set(mixedEffect.cells.map((cell) => `${cell.r},${cell.c}`)), expectedBand);
  assert.equal(expectedBand.size, mixedEffect.cells.length);

  const twoBottles = new SaladGame(testLevel(), {
    seed: 8,
    boardSpec: fixtureSpec(1, (board) => {
      board[a.r][a.c] = { special: "bottle" };
      board[b.r][b.c] = { special: "bottle" };
    }),
  });
  assert.equal(twoBottles.findMatchGroups().length, 0);
  const bottleResult = twoBottles.attemptSwap(a, b);
  assert.equal(bottleResult.valid, true);
  const bottleClear = bottleResult.events.find((event) => event.type === "clear");
  assert.equal(bottleClear.clearedCount, 61);
  assertStable(twoBottles, "two Dressing Bottles");
});

test("a special caught in a Julienne blast fires once and extends the chain", () => {
  const spec = fixtureSpec(2, (board) => {
    board[3][4] = { veg: 0, special: "julienne", axis: "column" };
    board[4][4] = 0;
    board[5][4] = 0;
    board[6][4] = { veg: board[6][4], special: "julienne", axis: "diag-up" };
  });
  const game = new SaladGame(testLevel(), { seed: 12, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 1);
  const wave = game._resolveWave(null, 1);
  const keys = keysOf(wave.clear.removed);
  for (const cell of hexLineCells("column", 3, 4)) assert.ok(keys.has(`${cell.r},${cell.c}`), "first Julienne column should clear");
  for (const cell of hexLineCells("diag-up", 6, 4)) assert.ok(keys.has(`${cell.r},${cell.c}`), "second Julienne diagonal should clear");
  const removedIds = wave.clear.removed.map((entry) => entry.id);
  assert.equal(new Set(removedIds).size, removedIds.length, "no special may be removed twice");
});

test("dressing loses one layer per hit, including from Julienne blasts", () => {
  const spec = fixtureSpec(2, (board) => {
    board[3][4] = 0;
    board[4][4] = 0;
    board[5][4] = 0;
  });
  const level = testLevel({
    goals: ["dressing"],
    moves: 30,
    dressing: [
      [3, 4, 2],
      [4, 4, 2],
      [5, 4, 1],
      [2, 2, 1],
    ],
  });
  delete level.target;
  const game = new SaladGame(level, { seed: 13, boardSpec: spec });
  assert.equal(game.dressingTotal, 6);
  assert.equal(game.dressingLeft, 6);
  assert.equal(game.findMatchGroups().length, 1);
  const wave = game._resolveWave(null, 1);
  assert.equal(game.dressingLeft, 3);
  assert.equal(game.dressing[3][4], 1);
  assert.equal(game.dressing[4][4], 1);
  assert.equal(game.dressing[5][4], 0);
  assert.equal(game.dressing[2][2], 1);
  assert.equal(game.goalsComplete(), false);
  assert.ok(wave.clear.dressingHits.length >= 3);
});

test("a column Julienne wipes dressing far from the match", () => {
  const spec = fixtureSpec(2, (board) => {
    board[3][4] = { veg: 0, special: "julienne", axis: "column" };
    board[4][4] = 0;
    board[5][4] = 0;
  });
  const level = testLevel({ goals: ["dressing"], moves: 30, dressing: [[1, 4, 2]] });
  delete level.target;
  const game = new SaladGame(level, { seed: 15, boardSpec: spec });
  assert.equal(game.findMatchGroups().length, 1);
  const wave = game._resolveWave(null, 1);
  assert.equal(game.dressing[1][4], 1);
  assert.ok(wave.clear.dressingHits.some((hit) => hit.r === 1 && hit.c === 4 && hit.left === 1));
});

test("a match beside a Lettuce Wrap peels one layer; blasts peel directly", () => {
  const spec = fixtureSpec(2, (board) => {
    board[3][4] = { veg: 0, special: "julienne", axis: "column" };
    board[4][4] = 0;
    board[5][4] = 0;
    board[3][3] = null;
    board[0][4] = null;
  });
  const level = testLevel({ moves: 30, wraps: [[3, 3, 2], [0, 4, 2]] });
  const game = new SaladGame(level, { seed: 16, boardSpec: spec });
  const wave = game._resolveWave(null, 1);
  assert.equal(game.wraps[3][3], 1, "wrap beside the match peels exactly one layer");
  assert.equal(game.wraps[0][4], 1, "blast through a far wrapped cell peels it too");
  assert.equal(game.wrapLayersLeft, 2);
  assert.ok(wave.clear.wrapHits.some((hit) => hit.r === 3 && hit.c === 3 && hit.left === 1));
  assert.ok(wave.clear.wrapHits.some((hit) => hit.r === 0 && hit.c === 4 && hit.left === 1));
});

test("a fully peeled Lettuce Wrap opens its cell for gravity and refill", () => {
  const spec = fixtureSpec(2, (board) => {
    board[4][4] = 0;
    board[5][4] = 0;
    board[6][4] = 0;
    board[3][4] = null;
  });
  const level = testLevel({ moves: 30, wraps: [[3, 4, 1]] });
  const game = new SaladGame(level, { seed: 17, boardSpec: spec });
  assert.equal(game.wraps[3][4], 1);
  assert.equal(game.board[3][4], null);
  game._resolveWave(null, 1);
  assert.equal(game.wraps[3][4], 0);
  game._settleBoard();
  assert.ok(game.board[3][4], "the opened wrap cell should fill when the board settles");
  game._resolveAll();
  assertStable(game, "opened wrap");
});

test("a mushroom falls and is collected at the bottom of its hex column", () => {
  const spec = fixtureSpec(1, (board) => {
    board[5][4] = "M";
    board[6][4] = 0;
    board[7][4] = 0;
    board[8][4] = 0;
  });
  const level = testLevel({ goals: ["mushrooms"], moves: 20, mushrooms: [[5, 4]] });
  delete level.target;
  const game = new SaladGame(level, { seed: 21, boardSpec: spec });
  assert.equal(game.mushroomsTotal, 1);
  assert.equal(game.mushroomsCollected, 0);
  const wave = game._resolveWave(null, 1);
  assert.equal(wave.changed, true);
  const fall = game._settleBoard();
  assert.equal(game.mushroomsCollected, 1);
  assert.equal(fall.collected.length, 1);
  assert.deepEqual(fall.collected[0].to, { r: 8, c: 4 });
  assert.equal(fall.scoreDelta, 500);
  assert.equal(game.goalsComplete(), true);
  let stillThere = false;
  for (const row of game.board) for (const piece of row) if (piece?.kind === "mushroom") stillThere = true;
  assert.equal(stillThere, false);
});

test("a mushroom waits above a Lettuce Wrap until the wrap is cleared", () => {
  const spec = fixtureSpec(1, (board) => {
    board[5][4] = "M";
    board[6][4] = null;
  });
  const level = testLevel({ goals: ["mushrooms"], moves: 20, wraps: [[6, 4, 1]], mushrooms: [[5, 4]] });
  delete level.target;
  const game = new SaladGame(level, { seed: 22, boardSpec: spec });
  game._settleBoard();
  assert.equal(game.mushroomsCollected, 0);
  assert.equal(game.board[5][4].kind, "mushroom");
  assert.equal(game.wraps[6][4], 1);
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
  const spec = fixtureSpec(2, (board) => {
    board[3][4] = 0;
    board[4][4] = 0;
    board[5][4] = 0;
  });
  const level = testLevel({ goals: ["dressing"], moves: 20, dressing: [[4, 4, 2]] });
  delete level.target;
  const game = new SaladGame(level, { seed: 25, boardSpec: spec });
  game._resolveWave(null, 1);
  assert.equal(game.dressing[4][4], 1);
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
  assert.equal(clone.board.length, 9);
  assert.equal(clone.board[0].length, 9);

  const shuffleGame = new SaladGame(testLevel(), { seed: 32 });
  const idsBefore = new Set();
  for (const { r, c } of HEX_CELLS) if (shuffleGame.board[r][c]) idsBefore.add(shuffleGame.board[r][c].id);
  const moves = shuffleGame.shuffleBoard();
  assert.ok(Array.isArray(moves));
  assert.equal(shuffleGame.findMatchGroups().length, 0);
  assert.ok(shuffleGame.getValidMoves().length > 0);
  const idsAfter = new Set();
  for (const { r, c } of HEX_CELLS) if (shuffleGame.board[r][c]) idsAfter.add(shuffleGame.board[r][c].id);
  assert.deepEqual(idsAfter, idsBefore, "shuffle must keep the same piece objects");
  assert.ok(moves.every((move) => idsBefore.has(move.id)));
});

test("valid moves enumerate every legal six-neighbor swap exactly once", () => {
  const game = new SaladGame(testLevel(), { seed: 41 });
  const valid = game.getValidMoves();
  assert.ok(valid.length > 0);
  for (const move of valid) assert.equal(game.canSwap(move.a, move.b), true);
  const listed = new Set(
    valid.map((move) => {
      const first = `${move.a.r},${move.a.c}`;
      const second = `${move.b.r},${move.b.c}`;
      return first < second ? `${first}~${second}` : `${second}~${first}`;
    }),
  );
  assert.equal(listed.size, valid.length, "no duplicate moves");
  let checked = 0;
  for (const cell of HEX_CELLS) {
    for (const neighbor of hexNeighbors(cell.r, cell.c)) {
      if (neighbor.r < cell.r || (neighbor.r === cell.r && neighbor.c <= cell.c)) continue;
      const first = `${cell.r},${cell.c}`;
      const second = `${neighbor.r},${neighbor.c}`;
      const key = first < second ? `${first}~${second}` : `${second}~${first}`;
      const legal = game.canSwap(cell, neighbor);
      assert.equal(listed.has(key), legal);
      if (legal) assert.ok(listed.has(key));
      checked += 1;
    }
  }
  assert.equal(checked, 156);
});
