import test from "node:test";
import assert from "node:assert/strict";
import { SaladGame } from "../src/core/engine.js";
import { LEVELS } from "../src/content/levels.js";
import { playGame, chooseRandomMove } from "../scripts/bot.js";
import { assertStable } from "./helpers.js";

test("random legal play terminates cleanly with stable boards and consistent scores", () => {
  for (const level of LEVELS) {
    for (let sample = 0; sample < 8; sample += 1) {
      const seed = 9000 + sample * 7907 + level.id * 131;
      const game = new SaladGame(level, { seed });
      let turns = 0;
      while (game.outcome === "playing") {
        turns += 1;
        assert.ok(turns <= level.moves + 1, `level ${level.id} exceeded its move budget`);
        const beforeMoves = game.movesLeft;
        const beforeScore = game.score;
        const move = chooseRandomMove(game);
        assert.ok(move, `level ${level.id} ran out of legal moves while still playing`);
        const result = game.attemptSwap(move.a, move.b);
        assert.equal(result.valid, true);
        assert.equal(result.events[0].type, "swap");
        assert.equal(game.movesLeft, beforeMoves - 1);
        const delta = result.events
          .filter((event) => event.type === "clear" || event.type === "fall")
          .reduce((sum, event) => sum + event.scoreDelta, 0);
        assert.equal(game.score - beforeScore, delta, "event score deltas must add up");
        for (const event of result.events) {
          assert.ok(
            ["swap", "clear", "fall", "shuffle"].includes(event.type),
            `unexpected event ${event.type}`,
          );
        }
        assertStable(game, `level ${level.id} seed ${seed} turn ${turns}`);
        if (game.movesLeft === 0) break;
      }
      assert.ok(["won", "lost"].includes(game.outcome));
      if (game.outcome === "won") assert.equal(game.goalsComplete(), true);
      if (game.outcome === "lost") assert.equal(game.goalsComplete(), false);
    }
  }
});

test("random and goal-aware play never hit the cascade safety limit", () => {
  for (const level of LEVELS) {
    for (let sample = 0; sample < 3; sample += 1) {
      const seed = 4400 + sample * 10007 + level.id * 19;
      assert.doesNotThrow(() => playGame(level, seed, { random: true }));
      assert.doesNotThrow(() => playGame(level, seed + 1));
    }
  }
});

test("the goal-aware bot can complete every campaign level", () => {
  for (const level of LEVELS) {
    let wins = 0;
    let errors = 0;
    for (let sample = 0; sample < 10; sample += 1) {
      const seed = 5000 + sample * 104729 + level.id * 997;
      try {
        const result = playGame(level, seed);
        if (result.outcome === "won") wins += 1;
      } catch (error) {
        errors += 1;
        throw error;
      }
    }
    assert.equal(errors, 0);
    assert.ok(wins > 0, `level ${level.id} should be winnable by the test bot`);
  }
});

test("winning and losing outcomes agree with engine goal state", () => {
  for (const level of LEVELS) {
    for (let sample = 0; sample < 2; sample += 1) {
      const result = playGame(level, 77000 + sample * 9973 + level.id);
      assert.ok(["won", "lost"].includes(result.outcome));
      if (result.outcome === "won") assert.equal(result.game.goalsComplete(), true);
      if (result.outcome === "lost") {
        assert.equal(result.game.goalsComplete(), false);
        assert.equal(result.game.movesLeft, 0);
      }
    }
  }
});
