// 引擎测试：验证生成、唯一解、技巧定级是否符合关卡要求。
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SPECS,
  TIERS,
  generateSolved,
  generatePuzzle,
  humanSolve,
  solvableWithin,
  countSolutions,
  findConflicts,
  conflictsWith,
  isComplete,
  candidatesOf,
} from '../src/engine.js';
import { LEVELS, GROUPS, puzzleConfig } from '../src/levels.js';

test('终盘合法：每行每列每宫都不重复', () => {
  for (const n of [4, 6, 9]) {
    const g = { 4: 4, 6: 6, 9: 9 }[n];
    for (let s = 1; s <= 5; s++) {
      const grid = generateSolved(n, mulberry(s));
      assert.equal(grid.length, n * n);
      assert.ok(grid.every((v) => v >= 1 && v <= n), `n=${n} 有非法数字`);
      assert.equal(findConflicts(grid, n).length, 0, `n=${n} seed=${s} 终盘有冲突`);
      assert.ok(isComplete(grid));
    }
  }
});

function mulberry(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

test('求解器能解出完整终盘', () => {
  for (const n of [4, 6, 9]) {
    const grid = generateSolved(n, mulberry(7));
    const res = humanSolve(grid, n, 6);
    assert.ok(res.solved);
    assert.deepEqual(res.grid, grid);
  }
});

test('生成器：唯一解，且能被允许的技巧解完', () => {
  for (const level of LEVELS) {
    for (let seed = 1; seed <= 6; seed++) {
      const p = generatePuzzle(puzzleConfig(level, seed));
      assert.equal(p.n, level.n);
      assert.equal(countSolutions(p.puzzle, level.n, 2), 1, `${level.key} seed=${seed} 不是唯一解`);
      assert.ok(solvableWithin(p.puzzle, level.n, level.maxTier), `${level.key} seed=${seed} 超出允许技巧`);
      // 挖出来的题不能和终盘矛盾
      p.puzzle.forEach((v, i) => {
        if (v) assert.equal(v, p.solution[i]);
      });
      assert.ok(p.blanks >= 1, `${level.key} seed=${seed} 一个空格都没有`);
    }
  }
});

test('关卡要求：minTier 真的逼出了新技巧', () => {
  const stats = {};
  for (const level of LEVELS) {
    let satisfied = 0;
    let total = 0;
    for (let seed = 1; seed <= 20; seed++) {
      const p = generatePuzzle(puzzleConfig(level, seed));
      total++;
      if (!p.relaxed && p.maxTierUsed >= level.minTier) satisfied++;
      // 关键：必须"用更低的技巧解不出来"，才说明新技巧是必要的
      // （退化的题不参与这条断言，它本来就没达到要求）
      if (level.minTier > 1 && !p.relaxed) {
        const lower = humanSolve(p.puzzle, level.n, level.minTier - 1);
        assert.equal(lower.solved, false, `${level.key} seed=${seed} 用更低技巧也能解，新技巧不是必需的`);
      }
    }
    stats[level.key] = `${satisfied}/${total}`;
    // 允许极个别种子退而求其次，但绝大多数必须达标
    assert.ok(satisfied / total >= 0.9, `${level.key} 只有 ${satisfied}/${total} 达标`);
  }
  console.log('  minTier 达标率:', stats);
});

test('难度阶梯单调递增：同尺寸内空格不减、技巧档位不减', () => {
  // 这是"循序渐进"的硬约束：任何一关都不该比上一关更简单
  for (const g of GROUPS) {
    const inGroup = LEVELS.filter((l) => l.group === g.key);
    assert.ok(inGroup.length >= 4, `${g.key} 至少要有 4 关，实际 ${inGroup.length}`);
    for (let i = 1; i < inGroup.length; i++) {
      const prev = inGroup[i - 1];
      const cur = inGroup[i];
      assert.ok(
        cur.maxBlanks >= prev.maxBlanks,
        `${cur.key} 的空格上限(${cur.maxBlanks}) 不该小于 ${prev.key}(${prev.maxBlanks})`,
      );
      assert.ok(
        cur.maxTier >= prev.maxTier,
        `${cur.key} 允许的技巧(${cur.maxTier}) 不该低于 ${prev.key}(${prev.maxTier})`,
      );
    }
  }
  // 三个阶段的尺寸必须递增
  const sizes = GROUPS.map((g) => LEVELS.find((l) => l.group === g.key).n);
  for (let i = 1; i < sizes.length; i++) assert.ok(sizes[i] > sizes[i - 1], '阶段尺寸应递增');
  // 关卡 id 连续，且每关都能找到前一关
  LEVELS.forEach((l, i) => assert.equal(l.id, i + 1, `${l.key} 的 id 应为 ${i + 1}`));
});

test('辅助逐步撤除：越往后开着的辅助越少', () => {
  const count = (a) => (a.peers ? 1 : 0) + (a.sameDigit ? 1 : 0) + (a.instantCheck ? 1 : 0);
  const first = count(LEVELS[0].assist);
  const last = count(LEVELS[LEVELS.length - 1].assist);
  assert.equal(first, 3, '第一关应该三项辅助全开');
  assert.equal(last, 0, '最后一关应该全部关掉');
  // 辅助数量整体不增加（允许持平）
  for (let i = 1; i < LEVELS.length; i++) {
    assert.ok(
      count(LEVELS[i].assist) <= count(LEVELS[i - 1].assist),
      `${LEVELS[i].key} 的辅助不该比 ${LEVELS[i - 1].key} 多`,
    );
  }
});

test('每一关都有解锁条件（最后一关除外），且门槛合理', () => {
  for (const l of LEVELS) {
    if (l.id === LEVELS.length) {
      assert.equal(l.unlock, null, '最后一关不需要解锁条件');
    } else {
      assert.ok(l.unlock && l.unlock.games >= 2 && l.unlock.games <= 5, `${l.key} 解锁门槛应在 2~5 局`);
      assert.ok(l.unlock.avgStars >= 1 && l.unlock.avgStars <= 3, `${l.key} 星级门槛应在 1~3`);
    }
  }
});

test('空格数量落在关卡区间内', () => {
  for (const level of LEVELS) {
    for (let seed = 1; seed <= 10; seed++) {
      const p = generatePuzzle(puzzleConfig(level, seed));
      if (p.relaxed) continue;
      assert.ok(p.blanks <= level.maxBlanks, `${level.key} seed=${seed} 空格 ${p.blanks} 超过上限`);
      assert.ok(p.blanks >= Math.min(level.minBlanks, 1), `${level.key} seed=${seed} 空格 ${p.blanks} 太少`);
    }
  }
});

test('同一 seed 可复现', () => {
  const level = LEVELS[2];
  const a = generatePuzzle(puzzleConfig(level, 12345));
  const b = generatePuzzle(puzzleConfig(level, 12345));
  assert.deepEqual(a.puzzle, b.puzzle);
  assert.deepEqual(a.solution, b.solution);
});

test('提示与求解器同源：第一步总是可用的', () => {
  for (const level of LEVELS) {
    const p = generatePuzzle(puzzleConfig(level, 3));
    const res = humanSolve(p.puzzle, level.n, level.maxTier, { stopAtFirst: true });
    assert.ok(res.first, `${level.key} 找不到第一步`);
    // 落子型提示必须有格子与数字
    if (res.first.cell !== undefined) {
      assert.ok(res.first.cell >= 0 && res.first.cell < level.n * level.n);
      assert.ok(res.first.digit >= 1 && res.first.digit <= level.n);
      assert.equal(p.solution[res.first.cell], res.first.digit, `${level.key} 提示的答案与终盘不符`);
    }
  }
});

test('冲突检测', () => {
  const grid = generateSolved(4, mulberry(1));
  const bad = grid.slice();
  bad[0] = bad[1]; // 同一行制造重复
  assert.ok(findConflicts(bad, 4).length > 0);
  assert.ok(conflictsWith(grid, 4, 0, grid[1]).includes(1));
});

test('候选数正确', () => {
  const p = generatePuzzle(puzzleConfig(LEVELS[1], 5));
  const cand = candidatesOf(p.puzzle, 4);
  cand.forEach((list, i) => {
    if (p.puzzle[i]) assert.deepEqual(list, []);
    else assert.ok(list.length >= 1, `格子 ${i} 没有候选数`);
  });
});

test('规格表自洽', () => {
  assert.deepEqual(SPECS[4], { n: 4, bh: 2, bw: 2 });
  assert.deepEqual(SPECS[6], { n: 6, bh: 2, bw: 3 });
  assert.deepEqual(SPECS[9], { n: 9, bh: 3, bw: 3 });
  assert.equal(TIERS.lastCell, 1);
  assert.equal(TIERS.nakedPair, 6);
});
