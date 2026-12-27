import test from "node:test";
import assert from "node:assert/strict";
import {
  HEX_FIRST_LEVEL,
  HEX_LAST_LEVEL,
  HEX_LEVEL_COUNT,
  TOTAL_LEVELS,
  countCompletedInRange,
  defaultSave,
  isLevelComplete,
  isLevelUnlocked,
  loadSave,
  nextUnfinishedLevel,
  nextUnfinishedLevelInRange,
  recordCompletion,
  writeSave,
} from "../src/ui/save.js";

class MemoryStorage {
  constructor() {
    this.values = new Map();
  }
  getItem(key) {
    return this.values.has(key) ? this.values.get(key) : null;
  }
  setItem(key, value) {
    this.values.set(key, String(value));
  }
}

const previousStorage = globalThis.localStorage;
const storage = new MemoryStorage();
globalThis.localStorage = storage;

test.after(() => {
  if (previousStorage === undefined) delete globalThis.localStorage;
  else globalThis.localStorage = previousStorage;
});

test("hex levels are numbered 25-49, with 25 always open", () => {
  assert.equal(HEX_FIRST_LEVEL, 25);
  assert.equal(HEX_LAST_LEVEL, 49);
  assert.equal(HEX_LEVEL_COUNT, 25);
  assert.equal(TOTAL_LEVELS, 24);
  const save = defaultSave();
  assert.equal(isLevelUnlocked(save, 1), true, "the square chapter opens at level 1");
  assert.equal(isLevelUnlocked(save, 25), true, "the hex chapter opens at level 25");
  assert.equal(isLevelUnlocked(save, 2), false);
  assert.equal(isLevelUnlocked(save, 26), false);
  assert.equal(isLevelUnlocked(save, 49), false);
  assert.equal(nextUnfinishedLevel(save), 1);
  assert.equal(nextUnfinishedLevelInRange(save, 25, 49), 25);
});

test("square and hex progress are independent while sharing one save", () => {
  let save = defaultSave();
  for (let id = 1; id <= 24; id += 1) save = recordCompletion(save, id);
  assert.equal(nextUnfinishedLevel(save), null);
  assert.equal(isLevelUnlocked(save, 25), true);
  assert.equal(isLevelUnlocked(save, 26), false);
  assert.equal(countCompletedInRange(save, 1, 24), 24);
  assert.equal(countCompletedInRange(save, 25, 49), 0);
  assert.equal(nextUnfinishedLevelInRange(save, 25, 49), 25);

  save = recordCompletion(save, 25);
  assert.equal(isLevelUnlocked(save, 26), true);
  assert.equal(nextUnfinishedLevelInRange(save, 25, 49), 26);
  save = recordCompletion(save, 49);
  assert.equal(countCompletedInRange(save, 25, 49), 2);
  assert.equal(isLevelComplete(save, 49), true);
  assert.equal(nextUnfinishedLevelInRange(save, 25, 49), 26);

  save = { ...save, unlockAll: true };
  assert.equal(isLevelUnlocked(save, 27), true);
});

test("recordCompletion de-duplicates, sorts, and accepts the full 1-49 range", () => {
  let save = defaultSave();
  save = recordCompletion(save, 49);
  save = recordCompletion(save, 25);
  save = recordCompletion(save, 25);
  assert.deepEqual(save.completed, [25, 49]);
  assert.equal(recordCompletion(save, 25), save, "a duplicate returns the same save");
});

test("save loading keeps legacy 1-24 progress and filters the extended range", () => {
  storage.values.clear();
  writeSave({
    ...defaultSave(),
    completed: [1, 2, 24, 25, 49],
    muted: true,
    unlockAll: true,
    timerEnabled: false,
    timerLimitSeconds: 1800,
    timerElapsedSeconds: 42,
  });
  const loaded = loadSave();
  assert.deepEqual(loaded.completed, [1, 2, 24, 25, 49]);
  assert.equal(loaded.muted, true);
  assert.equal(loaded.unlockAll, true);
  assert.equal(loaded.timerEnabled, false);
  assert.equal(loaded.timerLimitSeconds, 1800);
  assert.equal(loaded.timerElapsedSeconds, 42);

  storage.setItem(
    "vegetable-salad:save:v1",
    JSON.stringify({ version: 1, completed: [0, 1, 25, 26.5, 49, 50, "7"], unlockAll: false }),
  );
  const filtered = loadSave();
  assert.deepEqual(filtered.completed, [1, 25, 49]);
  assert.equal(filtered.timerEnabled, true);
  assert.equal(filtered.timerLimitSeconds, 900);

  storage.setItem("vegetable-salad:save:v1", "not json");
  assert.deepEqual(loadSave().completed, []);
});
