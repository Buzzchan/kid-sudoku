// 出题诊断：统计每关的达标率、空格分布、耗时。
import { generatePuzzle, humanSolve, TIERS } from '../src/engine.js';
import { LEVELS, puzzleConfig } from '../src/levels.js';

const SEEDS = Number(process.argv[2] || 30);
const TIER_NAME = Object.fromEntries(Object.entries(TIERS).map(([k, v]) => [v, k]));

console.log(`每关测试 ${SEEDS} 个种子\n`);
for (const level of LEVELS) {
  const t0 = Date.now();
  let ok = 0;
  const blanks = [];
  const tierHist = {};
  const relaxedSeeds = [];
  for (let seed = 1; seed <= SEEDS; seed++) {
    const p = generatePuzzle(puzzleConfig(level, seed));
    blanks.push(p.blanks);
    tierHist[p.maxTierUsed] = (tierHist[p.maxTierUsed] || 0) + 1;
    if (!p.relaxed && p.maxTierUsed >= level.minTier) ok++;
    else relaxedSeeds.push(seed);
  }
  const ms = (Date.now() - t0) / SEEDS;
  blanks.sort((a, b) => a - b);
  console.log(
    `${level.key} ${level.name.padEnd(10)} 达标 ${String(ok).padStart(3)}/${SEEDS}` +
      `  空格 ${blanks[0]}~${blanks[blanks.length - 1]}（中位 ${blanks[Math.floor(blanks.length / 2)]}）` +
      `  要求 tier>=${level.minTier}(${TIER_NAME[level.minTier]}) 允许 <=${level.maxTier}` +
      `  ${ms.toFixed(1)}ms/局`,
  );
  console.log(
    `    实际用到最高技巧分布: ${Object.entries(tierHist)
      .map(([t, c]) => `${TIER_NAME[t] || 'tier' + t}×${c}`)
      .join('  ')}`,
  );
  if (relaxedSeeds.length) console.log(`    退化的种子: ${relaxedSeeds.slice(0, 12).join(',')}${relaxedSeeds.length > 12 ? ' …' : ''}`);
}
