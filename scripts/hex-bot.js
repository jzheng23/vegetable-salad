/**
 * Small one-ply hex bots used for balancing and automated checks. They are not
 * shipped in the browser bundle; they only live in scripts and tests.
 */
import { SaladGame, HEX_CELLS, HEX_COLUMN_RANGES } from "../src/hex/engine.js";

function mushroomDepth(game) {
  let remaining = 0;
  for (const { r, c } of HEX_CELLS) {
    if (game.board[r][c]?.kind === "mushroom") {
      remaining += HEX_COLUMN_RANGES[c].bottom - r;
    }
  }
  return remaining;
}

export function chooseGoalMove(game) {
  let best = null;
  let bestValue = -Infinity;
  const goals = new Set(game.level.goals);
  for (const move of game.getValidMoves()) {
    const sim = game.clone();
    const result = sim.attemptSwap(move.a, move.b);
    if (!result.valid) continue;
    let value = sim.score - game.score;
    value += (game.dressingLeft - sim.dressingLeft) * 2500;
    if (goals.has("mushrooms")) {
      value += (sim.mushroomsCollected - game.mushroomsCollected) * 20000;
      value += (mushroomDepth(game) - mushroomDepth(sim)) * 250;
    }
    if (sim.outcome === "lost") value -= 1e9;
    if (sim.outcome === "won") value += 1e9;
    if (value > bestValue) {
      bestValue = value;
      best = move;
    }
  }
  return best;
}

export function chooseRandomMove(game) {
  const moves = game.getValidMoves();
  if (moves.length === 0) return null;
  return moves[game.rng.int(moves.length)];
}

export function playGame(level, seed, { random = false, maxTurns = 200 } = {}) {
  const game = new SaladGame(level, { seed });
  let guard = 0;
  while (game.outcome === "playing" && guard < maxTurns) {
    guard += 1;
    const move = random ? chooseRandomMove(game) : chooseGoalMove(game);
    if (!move) throw new Error(`No legal move found in level ${level.id}.`);
    game.attemptSwap(move.a, move.b);
  }
  return {
    outcome: game.outcome,
    score: game.score,
    movesUsed: level.moves - game.movesLeft,
    game,
  };
}
