// 探索：每个尺寸 + 技巧档位下，挖到最狠能有多少空格？
// 用来给关卡设计定"可达范围"，避免定出生成器做不到的区间。
import { generatePuzzle, TIERS } from '../src/engine.js';

const TIER_NAME = Object.fromEntries(Object.entries(TIERS).map(([k, v]) => [v, k]));
const SEEDS = Number(process.argv[2] || 24);

function stats(arr) {
  const s = [...arr].sort((a, b) => a - b);
  return { min: s[0], p25: s[Math.floor(s.length * 0.25)], mid: s[Math.floor(s.length / 2)], p75: s[Math.floor(s.length * 0.75)], max: s[s.length - 1] };
}

console.log(`每组 ${SEEDS} 个种子\n`);

for (const n of [4, 6, 9]) {
  console.log(`━━━ ${n}×${n}（共 ${n * n} 格）━━━`);
  for (let maxTier = 1; maxTier <= 6; maxTier++) {
    const blanks = [];
    for (let seed = 1; seed <= SEEDS; seed++) {
      // maxBlanks 给到最大，只看"挖到最狠"的天然上限
      const p = generatePuzzle({ n, maxTier, minTier: 1, minBlanks: 0, maxBlanks: n * n, seed, attempts: 12 });
      blanks.push(p.blanks);
    }
    const s = stats(blanks);
    console.log(`  允许到 ${TIER_NAME[maxTier].padEnd(16)} 空格 ${String(s.min).padStart(2)}~${String(s.max).padStart(2)}（中位 ${s.mid}，四分位 ${s.p25}~${s.p75}）`);
  }

  // 各 minTier 的可达率（用最狠挖法 + 不限空格）
  console.log('  ── 要求"必须用到某技巧"时的可达率 ──');
  for (let minTier = 1; minTier <= 6; minTier++) {
    let ok = 0;
    for (let seed = 1; seed <= SEEDS; seed++) {
      const p = generatePuzzle({ n, maxTier: 6, minTier, minBlanks: 0, maxBlanks: n * n, seed, attempts: 12 });
      if (!p.relaxed && p.maxTierUsed >= minTier) ok++;
    }
    const rate = ok / SEEDS;
    const bar = '█'.repeat(Math.round(rate * 20)).padEnd(20, '░');
    console.log(`    必须用到 ${TIER_NAME[minTier].padEnd(16)} ${bar} ${Math.round(rate * 100)}%`);
  }
  console.log('');
}
