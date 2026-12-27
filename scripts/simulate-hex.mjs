/**
 * Play seeded hex games through the real engine and print a balance report.
 * Usage:
 *   node scripts/simulate-hex.mjs [goal-aware-samples] [random-samples]
 */
import fs from "node:fs";
import path from "node:path";
import { LEVELS } from "../src/hex/levels.js";
import { playGame } from "./hex-bot.js";

const goalSamples = Number(process.argv[2] || 40);
const randomSamples = Number(process.argv[3] || 120);

function summarize(level, count, { random }) {
  let wins = 0;
  let movesUsed = 0;
  let score = 0;
  let losses = 0;
  for (let sample = 0; sample < count; sample += 1) {
    const seed = random
      ? 9000 + sample * 7907 + level.id * 131
      : 5000 + sample * 104729 + level.id * 997;
    const result = playGame(level, seed, { random });
    if (result.outcome === "won") wins += 1;
    else losses += 1;
    movesUsed += result.movesUsed;
    score += result.score;
  }
  return {
    wins,
    samples: count,
    winRate: Number((wins / count).toFixed(3)),
    averageMovesUsed: Number((movesUsed / count).toFixed(1)),
    averageScore: Math.round(score / count),
  };
}

const report = {
  note: "Seeded local simulations for hex balance only. No player or network data is involved.",
  seeds: {
    goalAware: "5000 + i * 104729 + levelId * 997",
    random: "9000 + i * 7907 + levelId * 131",
  },
  levels: [],
};

const header = "Lvl  Goal                     Moves  Goal-aware bot     Random bot";
console.log(header);
console.log("-".repeat(header.length + 8));

for (const level of LEVELS) {
  const goalAware = summarize(level, goalSamples, { random: false });
  const random = summarize(level, randomSamples, { random: true });
  const goals = level.goals.map((goal) => (goal === "score" ? `score ${level.target}` : goal)).join(" + ");
  report.levels.push({
    id: level.id,
    moves: level.moves,
    goals: level.goals,
    target: level.target ?? null,
    dressingLayers: (level.dressing ?? []).reduce((sum, entry) => sum + entry[2], 0),
    wrapLayers: (level.wraps ?? []).reduce((sum, entry) => sum + entry[2], 0),
    mushrooms: level.mushrooms?.length ?? 0,
    goalAware,
    random,
  });
  console.log(
    `${String(level.id).padStart(3)}  ${goals.padEnd(22)} ${String(level.moves).padStart(5)}  ${String(goalAware.wins).padStart(2)}/${String(goalSamples).padEnd(2)} (${String(Math.round(goalAware.winRate * 100)).padStart(3)}%, ${goalAware.averageMovesUsed.toFixed(1).padStart(4)} moves)  ${String(random.wins).padStart(3)}/${String(randomSamples).padEnd(3)} (${String(Math.round(random.winRate * 100)).padStart(3)}%)`,
  );
}

fs.mkdirSync(path.resolve("reports"), { recursive: true });
const outputPath = path.resolve("reports", "hex-balance.json");
fs.writeFileSync(outputPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
console.log(`\nSaved ${outputPath}`);
