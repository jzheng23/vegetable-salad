/**
 * Local preferences only: completion, sound, unlock-all, and the break timer
 * (on/off, limit, and active seconds). No accounts, timestamps, streaks, or
 * analytics.
 */
const STORAGE_KEY = "vegetable-salad:save:v1";
export const TOTAL_LEVELS = 24;
export const HEX_FIRST_LEVEL = 25;
export const HEX_LEVEL_COUNT = 25;
export const HEX_LAST_LEVEL = HEX_FIRST_LEVEL + HEX_LEVEL_COUNT - 1;
const MAX_LEVEL = HEX_LAST_LEVEL;

export function defaultSave() {
  return {
    version: 1,
    completed: [],
    muted: false,
    unlockAll: false,
    timerEnabled: true,
    timerLimitSeconds: 900,
    timerElapsedSeconds: 0,
  };
}

function storage() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

export function loadSave() {
  try {
    const target = storage();
    if (!target) return defaultSave();
    const raw = target.getItem(STORAGE_KEY);
    if (!raw) return defaultSave();
    const parsed = JSON.parse(raw);
    const completed = Array.isArray(parsed.completed)
      ? [...new Set(parsed.completed.filter((id) => Number.isInteger(id) && id >= 1 && id <= MAX_LEVEL))].sort(
          (a, b) => a - b,
        )
      : [];
    const timerLimitSeconds =
      Number.isInteger(parsed.timerLimitSeconds) && parsed.timerLimitSeconds >= 60 && parsed.timerLimitSeconds <= 10800
        ? parsed.timerLimitSeconds
        : 900;
    const timerElapsedSeconds =
      Number.isInteger(parsed.timerElapsedSeconds) && parsed.timerElapsedSeconds >= 0
        ? parsed.timerElapsedSeconds
        : 0;
    return {
      version: 1,
      completed,
      muted: Boolean(parsed.muted),
      unlockAll: Boolean(parsed.unlockAll),
      timerEnabled: parsed.timerEnabled !== false,
      timerLimitSeconds,
      timerElapsedSeconds,
    };
  } catch {
    return defaultSave();
  }
}

export function writeSave(save) {
  try {
    storage()?.setItem(
      STORAGE_KEY,
      JSON.stringify({
        version: 1,
        completed: save.completed,
        muted: save.muted,
        unlockAll: Boolean(save.unlockAll),
        timerEnabled: save.timerEnabled !== false,
        timerLimitSeconds: save.timerLimitSeconds,
        timerElapsedSeconds: save.timerElapsedSeconds,
      }),
    );
  } catch {
    // Progress saving is a convenience. If storage is unavailable, play still works.
  }
}

export function isLevelUnlocked(save, id) {
  if (save.unlockAll) return true;
  return id === 1 || id === HEX_FIRST_LEVEL || save.completed.includes(id) || save.completed.includes(id - 1);
}

export function isLevelComplete(save, id) {
  return save.completed.includes(id);
}

export function nextUnfinishedLevel(save) {
  for (let id = 1; id <= TOTAL_LEVELS; id += 1) {
    if (!save.completed.includes(id) && isLevelUnlocked(save, id)) return id;
  }
  return null;
}

export function countCompletedInRange(save, first, last) {
  return save.completed.filter((id) => id >= first && id <= last).length;
}

export function nextUnfinishedLevelInRange(save, first, last) {
  for (let id = first; id <= last; id += 1) {
    if (!save.completed.includes(id) && isLevelUnlocked(save, id)) return id;
  }
  return null;
}

export function recordCompletion(save, id) {
  if (save.completed.includes(id)) return save;
  return { ...save, completed: [...save.completed, id].sort((a, b) => a - b) };
}
