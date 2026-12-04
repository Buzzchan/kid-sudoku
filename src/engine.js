// 数独引擎：生成、唯一解校验、人类技巧求解、按技巧定级。
// 零依赖，纯函数，浏览器与 Node 共用。
//
// 设计要点：
// 1. 难度不按"挖多少格"分，而按"解开它必须用到哪些技巧"分。
// 2. 求解器模拟人的思路，只用逻辑技巧（不暴力搜索），并且技巧按由易到难
//    分成 6 个 tier。关卡决定允许用到的最高 tier，以及必须用到的最低 tier。
// 3. 求解器与提示系统同源：提示就是求解器找到的"下一步"。

/** 棋盘规格：n 为边长，bh/bw 为宫的行列尺寸 */
export const SPECS = {
  4: { n: 4, bh: 2, bw: 2 },
  6: { n: 6, bh: 2, bw: 3 },
  9: { n: 9, bh: 3, bw: 3 },
};

/** 技巧阶梯：由易到难。关卡按它来划分。 */
export const TIERS = {
  lastCell: 1, //         某行/列/宫只缺一格
  hiddenSingleBox: 2, //  宫内排除：这个数在本宫只能放一处
  hiddenSingleLine: 3, // 行列排除：这个数在本行/本列只能放一处
  nakedSingle: 4, //      唯一余数：这一格只剩一个候选
  locked: 5, //           区块排除：一宫的某数都在同一行/列
  nakedPair: 6, //        数对：两格锁定两个数
};

export const TIER_NAMES = Object.keys(TIERS);

// ───────────────────────── 随机数 ─────────────────────────

/** 可复现的伪随机数发生器（同一 seed 必然得到同一局题） */
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle(arr, rng) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

// ───────────────────────── 几何 ─────────────────────────

const geoCache = new Map();

/** 预计算棋盘几何：行、列、宫、同伴格（peer） */
export function geometry(n) {
  const cached = geoCache.get(n);
  if (cached) return cached;

  const { bh, bw } = SPECS[n];
  const total = n * n;
  const rowOf = (i) => Math.floor(i / n);
  const colOf = (i) => i % n;
  const boxOf = (i) => Math.floor(rowOf(i) / bh) * (n / bw) + Math.floor(colOf(i) / bw);

  const rows = [];
  const cols = [];
  const boxes = [];
  for (let r = 0; r < n; r++) {
    const a = [];
    for (let c = 0; c < n; c++) a.push(r * n + c);
    rows.push(a);
  }
  for (let c = 0; c < n; c++) {
    const a = [];
    for (let r = 0; r < n; r++) a.push(r * n + c);
    cols.push(a);
  }
  for (let b = 0; b < n; b++) {
    const a = [];
    for (let i = 0; i < total; i++) if (boxOf(i) === b) a.push(i);
    boxes.push(a);
  }

  const peers = [];
  for (let i = 0; i < total; i++) {
    const s = new Set([...rows[rowOf(i)], ...cols[colOf(i)], ...boxes[boxOf(i)]]);
    s.delete(i);
    peers.push([...s]);
  }

  const units = [];
  rows.forEach((cells, index) => units.push({ type: 'row', index, cells }));
  cols.forEach((cells, index) => units.push({ type: 'col', index, cells }));
  boxes.forEach((cells, index) => units.push({ type: 'box', index, cells }));

  const g = { n, bh, bw, total, rowOf, colOf, boxOf, rows, cols, boxes, peers, units };
  geoCache.set(n, g);
  return g;
}

// ───────────────────────── 位运算小工具 ─────────────────────────

function popcount(m) {
  let c = 0;
  while (m) {
    m &= m - 1;
    c++;
  }
  return c;
}

/** 取最低位的下标（0 起），mask 为 0 时返回 -1 */
function lowestBitIndex(m) {
  return m === 0 ? -1 : 31 - Math.clz32(m & -m);
}

function bitsToDigits(mask, n) {
  const out = [];
  for (let d = 1; d <= n; d++) if (mask & (1 << (d - 1))) out.push(d);
  return out;
}

// ───────────────────────── 生成终盘 ─────────────────────────

/** 生成一个完整终盘 */
export function generateSolved(n, rng) {
  const g = geometry(n);
  const grid = new Array(g.total).fill(0);

  function canPlace(i, d) {
    for (const p of g.peers[i]) if (grid[p] === d) return false;
    return true;
  }

  function fill(i) {
    if (i === g.total) return true;
    const digits = shuffle(
      Array.from({ length: n }, (_, k) => k + 1),
      rng,
    );
    for (const d of digits) {
      if (!canPlace(i, d)) continue;
      grid[i] = d;
      if (fill(i + 1)) return true;
      grid[i] = 0;
    }
    return false;
  }

  fill(0);
  return grid;
}

// ───────────────────────── 候选数 ─────────────────────────

function computeCandidates(grid, g) {
  const full = (1 << g.n) - 1;
  const cand = new Int32Array(g.total);
  for (let i = 0; i < g.total; i++) {
    if (grid[i]) {
      cand[i] = 0;
      continue;
    }
    let used = 0;
    for (const p of g.peers[i]) if (grid[p]) used |= 1 << (grid[p] - 1);
    cand[i] = full & ~used;
  }
  return cand;
}

/** 给界面用：返回每格的候选数字数组 */
export function candidatesOf(grid, n) {
  const g = geometry(n);
  const cand = computeCandidates(grid, g);
  return Array.from(cand, (m) => bitsToDigits(m, n));
}

// ───────────────────────── 各技巧的"找一步" ─────────────────────────

function unitUsedMask(grid, cells) {
  let used = 0;
  for (const c of cells) if (grid[c]) used |= 1 << (grid[c] - 1);
  return used;
}

/** tier 1：某行/列/宫只缺一格 */
function findLastCell(grid, g) {
  const full = (1 << g.n) - 1;
  for (const u of g.units) {
    let empty = -1;
    let cnt = 0;
    for (const c of u.cells) {
      if (grid[c]) continue;
      empty = c;
      cnt++;
      if (cnt > 1) break;
    }
    if (cnt !== 1) continue;
    const missing = full & ~unitUsedMask(grid, u.cells);
    const digit = lowestBitIndex(missing) + 1;
    return {
      tech: 'lastCell',
      tier: TIERS.lastCell,
      cell: empty,
      digit,
      unit: { type: u.type, index: u.index },
      unitCells: u.cells.slice(),
    };
  }
  return null;
}

/** tier 2 / 3：某个数在某个单元里只能放一处 */
function findHiddenSingle(grid, g, cand, boxOnly) {
  for (const u of g.units) {
    if (boxOnly && u.type !== 'box') continue;
    if (!boxOnly && u.type === 'box') continue;
    const used = unitUsedMask(grid, u.cells);
    for (let d = 1; d <= g.n; d++) {
      const bit = 1 << (d - 1);
      if (used & bit) continue;
      let spot = -1;
      let cnt = 0;
      for (const c of u.cells) {
        if (grid[c] || !(cand[c] & bit)) continue;
        spot = c;
        cnt++;
        if (cnt > 1) break;
      }
      if (cnt !== 1) continue;
      // blockers：那些"挡着它"的已填格（它们让其它格子放不下 d）
      const blockers = [];
      const seen = new Set();
      for (const c of u.cells) {
        if (c === spot || grid[c]) continue;
        for (const p of g.peers[c]) {
          if (grid[p] === d && !seen.has(p)) {
            seen.add(p);
            blockers.push(p);
          }
        }
      }
      return {
        tech: boxOnly ? 'hiddenSingleBox' : 'hiddenSingleLine',
        tier: boxOnly ? TIERS.hiddenSingleBox : TIERS.hiddenSingleLine,
        cell: spot,
        digit: d,
        unit: { type: u.type, index: u.index },
        unitCells: u.cells.slice(),
        blockers,
      };
    }
  }
  return null;
}

/** tier 4：这一格只剩一个候选 */
function findNakedSingle(grid, g, cand) {
  for (let i = 0; i < g.total; i++) {
    if (grid[i] || popcount(cand[i]) !== 1) continue;
    const digit = lowestBitIndex(cand[i]) + 1;
    let used = 0;
    const filledPeers = [];
    for (const p of g.peers[i]) {
      if (!grid[p]) continue;
      used |= 1 << (grid[p] - 1);
      filledPeers.push(p);
    }
    const units = [
      { type: 'row', index: g.rowOf(i), cells: g.rows[g.rowOf(i)] },
      { type: 'col', index: g.colOf(i), cells: g.cols[g.colOf(i)] },
      { type: 'box', index: g.boxOf(i), cells: g.boxes[g.boxOf(i)] },
    ];
    return {
      tech: 'nakedSingle',
      tier: TIERS.nakedSingle,
      cell: i,
      digit,
      seen: bitsToDigits(used, g.n),
      filledPeers,
      units,
    };
  }
  return null;
}

/** tier 5：区块排除（宫→行/列 的 pointing，以及 行/列→宫 的 claiming） */
function findLocked(grid, g, cand) {
  // pointing：某个数在本宫里都落在同一行（或同一列）
  for (const box of g.boxes) {
    for (let d = 1; d <= g.n; d++) {
      const bit = 1 << (d - 1);
      const spots = box.filter((c) => !grid[c] && cand[c] & bit);
      if (spots.length < 2) continue;
      const r = g.rowOf(spots[0]);
      const c0 = g.colOf(spots[0]);
      if (spots.every((c) => g.rowOf(c) === r)) {
        const elim = g.rows[r].filter((c) => !grid[c] && g.boxOf(c) !== g.boxOf(spots[0]) && cand[c] & bit);
        if (elim.length) {
          return {
            tech: 'locked',
            tier: TIERS.locked,
            sub: 'pointing',
            digit: d,
            box: { type: 'box', index: g.boxOf(spots[0]), cells: box },
            line: { type: 'row', index: r, cells: g.rows[r] },
            spots,
            elimCells: elim,
            mask: bit,
          };
        }
      }
      if (spots.every((c) => g.colOf(c) === c0)) {
        const elim = g.cols[c0].filter((c) => !grid[c] && g.boxOf(c) !== g.boxOf(spots[0]) && cand[c] & bit);
        if (elim.length) {
          return {
            tech: 'locked',
            tier: TIERS.locked,
            sub: 'pointing',
            digit: d,
            box: { type: 'box', index: g.boxOf(spots[0]), cells: box },
            line: { type: 'col', index: c0, cells: g.cols[c0] },
            spots,
            elimCells: elim,
            mask: bit,
          };
        }
      }
    }
  }
  // claiming：某个数在本行（或本列）里都落在同一宫
  const lines = [...g.rows.map((cells, index) => ({ type: 'row', index, cells })), ...g.cols.map((cells, index) => ({ type: 'col', index, cells }))];
  for (const line of lines) {
    for (let d = 1; d <= g.n; d++) {
      const bit = 1 << (d - 1);
      const spots = line.cells.filter((c) => !grid[c] && cand[c] & bit);
      if (spots.length < 2) continue;
      const b = g.boxOf(spots[0]);
      if (!spots.every((c) => g.boxOf(c) === b)) continue;
      const boxCells = g.boxes[b];
      const elim = boxCells.filter((c) => !grid[c] && !line.cells.includes(c) && cand[c] & bit);
      if (elim.length) {
        return {
          tech: 'locked',
          tier: TIERS.locked,
          sub: 'claiming',
          digit: d,
          box: { type: 'box', index: b, cells: boxCells },
          line,
          spots,
          elimCells: elim,
          mask: bit,
        };
      }
    }
  }
  return null;
}

/** tier 6：数对——同单元两格的候选完全相同且只有两个 */
function findNakedPair(grid, g, cand) {
  for (const u of g.units) {
    const two = u.cells.filter((c) => !grid[c] && popcount(cand[c]) === 2);
    for (let a = 0; a < two.length; a++) {
      for (let b = a + 1; b < two.length; b++) {
        const mask = cand[two[a]];
        if (mask !== cand[two[b]]) continue;
        const elim = u.cells.filter((c) => !grid[c] && c !== two[a] && c !== two[b] && cand[c] & mask);
        if (!elim.length) continue;
        return {
          tech: 'nakedPair',
          tier: TIERS.nakedPair,
          unit: { type: u.type, index: u.index },
          unitCells: u.cells.slice(),
          pairCells: [two[a], two[b]],
          digits: bitsToDigits(mask, g.n),
          elimCells: elim,
          mask,
        };
      }
    }
  }
  return null;
}

function findStep(grid, g, cand, maxTier) {
  if (maxTier >= TIERS.lastCell) {
    const s = findLastCell(grid, g);
    if (s) return s;
  }
  if (maxTier >= TIERS.hiddenSingleBox) {
    const s = findHiddenSingle(grid, g, cand, true);
    if (s) return s;
  }
  if (maxTier >= TIERS.hiddenSingleLine) {
    const s = findHiddenSingle(grid, g, cand, false);
    if (s) return s;
  }
  if (maxTier >= TIERS.nakedSingle) {
    const s = findNakedSingle(grid, g, cand);
    if (s) return s;
  }
  if (maxTier >= TIERS.locked) {
    const s = findLocked(grid, g, cand);
    if (s) return s;
  }
  if (maxTier >= TIERS.nakedPair) {
    const s = findNakedPair(grid, g, cand);
    if (s) return s;
  }
  return null;
}

function applyStep(step, grid, g, cand) {
  if (step.cell !== undefined) {
    const bit = 1 << (step.digit - 1);
    grid[step.cell] = step.digit;
    cand[step.cell] = 0;
    for (const p of g.peers[step.cell]) cand[p] &= ~bit;
  } else {
    for (const c of step.elimCells) cand[c] &= ~step.mask;
  }
}

// ───────────────────────── 人类技巧求解器 ─────────────────────────

/**
 * 用"人的思路"解题。
 * @param {number[]} puzzle  题目（0 表示空格）
 * @param {number}   n       边长
 * @param {number}   maxTier 允许用到的最高技巧 tier
 * @param {object}   opts    { record: 是否记录每一步, stopAtFirst: 找到第一步就返回 }
 * @returns {{solved:boolean, steps:object[], maxTierUsed:number, counts:object, grid:number[]}}
 */
export function humanSolve(puzzle, n, maxTier = 6, opts = {}) {
  const g = geometry(n);
  const grid = puzzle.slice();
  const cand = computeCandidates(grid, g);
  const steps = [];
  const counts = {};
  let maxTierUsed = 0;
  let solved = true;

  for (let guard = 0; guard < 2000; guard++) {
    if (grid.every((v) => v !== 0)) break;
    const step = findStep(grid, g, cand, maxTier);
    if (!step) {
      solved = false;
      break;
    }
    if (step.tier > maxTierUsed) maxTierUsed = step.tier;
    counts[step.tech] = (counts[step.tech] || 0) + 1;
    if (opts.record) steps.push(step);
    if (opts.stopAtFirst) return { solved: false, steps, maxTierUsed, counts, grid, first: step };
    applyStep(step, grid, g, cand);
  }

  return { solved, steps, maxTierUsed, counts, grid };
}

/** 只判断"能不能用这些技巧解出来"，不记录步骤（挖洞时高频调用） */
export function solvableWithin(puzzle, n, maxTier) {
  return humanSolve(puzzle, n, maxTier).solved;
}

// ───────────────────────── 暴力求解（测试与兜底用） ─────────────────────────

/** 数解的个数，最多数到 limit 就停 */
export function countSolutions(puzzle, n, limit = 2) {
  const g = geometry(n);
  const grid = puzzle.slice();
  let count = 0;

  function canPlace(i, d) {
    for (const p of g.peers[i]) if (grid[p] === d) return false;
    return true;
  }

  function rec() {
    if (count >= limit) return;
    let i = grid.indexOf(0);
    if (i === -1) {
      count++;
      return;
    }
    for (let d = 1; d <= n; d++) {
      if (!canPlace(i, d)) continue;
      grid[i] = d;
      rec();
      grid[i] = 0;
      if (count >= limit) return;
    }
  }

  rec();
  return count;
}

// ───────────────────────── 出题 ─────────────────────────

/**
 * 按"技巧要求"出一道题。
 *
 * 两阶段策略（关键）：
 *   阶段一 挖到最狠 —— 随机顺序挖洞，只要"允许的技巧还能解"就继续挖。
 *                      挖到底的题通常需要较高阶技巧。
 *   阶段二 回填线索 —— 把线索一个个填回去，直到空格数降到本关上限。
 *                      填回去时必须保证"比本关更低的技巧仍然解不出来"，
 *                      否则这一步作废。
 * 这样既保证了本关的新技巧是**必需的**（不是可选项），
 * 又让每局空格数稳定在同一个区间（一年级孩子需要可预期的一局时长）。
 *
 * @param {object} cfg
 *   n          边长
 *   maxTier    允许用到的最高技巧
 *   minTier    必须用到的最低技巧（保证这一关真的在练新东西）
 *   minBlanks  最少空格
 *   maxBlanks  最多空格
 *   seed       随机种子（同一 seed 必然得到同一局题）
 *   attempts   最多尝试次数
 */
export function generatePuzzle(cfg) {
  const { n, maxTier, minTier = 1, minBlanks = 0, maxBlanks = n * n, seed = 1, attempts = 40 } = cfg;
  const g = geometry(n);
  const needsTier = minTier > 1;
  let best = null;

  // 本关要求的技巧是否"必需"：比它低的技巧必须解不出来
  const meetsTier = (puzzle) => !needsTier || !solvableWithin(puzzle, n, minTier - 1);

  for (let a = 0; a < attempts; a++) {
    const rng = mulberry32((seed * 2654435761 + a * 40503) >>> 0);
    const solution = generateSolved(n, rng);
    const puzzle = solution.slice();
    const order = shuffle(
      Array.from({ length: g.total }, (_, i) => i),
      rng,
    );

    // ── 阶段一：挖到最狠 ──
    let blanks = 0;
    for (const idx of order) {
      const keep = puzzle[idx];
      puzzle[idx] = 0;
      if (solvableWithin(puzzle, n, maxTier)) {
        blanks++;
      } else {
        puzzle[idx] = keep;
      }
    }

    // 挖到底都不需要新技巧 —— 这个终盘没用，换一个
    if (!meetsTier(puzzle)) continue;

    // ── 阶段二：回填线索，直到空格数降到位 ──
    const filled = shuffle(
      order.filter((i) => puzzle[i] !== 0),
      rng,
    );
    for (const idx of filled) {
      if (blanks <= maxBlanks) break;
      puzzle[idx] = solution[idx];
      blanks--;
      if (solvableWithin(puzzle, n, maxTier) && meetsTier(puzzle)) {
        // 填回去依然达标，保留
      } else {
        puzzle[idx] = 0;
        blanks++;
      }
    }

    if (blanks < minBlanks) continue;
    const res = humanSolve(puzzle, n, maxTier, { record: true });
    if (!res.solved) continue;

    const candidate = {
      n,
      seed,
      attempt: a,
      puzzle,
      solution,
      blanks,
      maxTierUsed: res.maxTierUsed,
      counts: res.counts,
      relaxed: false,
    };
    if (res.maxTierUsed >= minTier) return candidate;
    if (!best || res.maxTierUsed > best.maxTierUsed || (res.maxTierUsed === best.maxTierUsed && blanks > best.blanks)) {
      best = candidate;
    }
  }

  if (best) {
    best.relaxed = true;
    return best;
  }
  // 极端兜底：至少给一个能解的题
  const rng = mulberry32(seed >>> 0);
  const solution = generateSolved(n, rng);
  return {
    n,
    seed,
    attempt: -1,
    puzzle: solution.slice(),
    solution,
    blanks: 0,
    maxTierUsed: 0,
    counts: {},
    relaxed: true,
  };
}

// ───────────────────────── 校验 ─────────────────────────

/** 返回所有"和同伴重复"的格子（用于错误轻提示） */
export function findConflicts(grid, n) {
  const g = geometry(n);
  const bad = new Set();
  for (let i = 0; i < g.total; i++) {
    const v = grid[i];
    if (!v) continue;
    for (const p of g.peers[i]) if (grid[p] === v) bad.add(i);
  }
  return [...bad];
}

/** 找出与 (cell, digit) 直接冲突的已填格 */
export function conflictsWith(grid, n, cell, digit) {
  const g = geometry(n);
  return g.peers[cell].filter((p) => grid[p] === digit);
}

/** 棋盘是否已填满 */
export function isComplete(grid) {
  return grid.every((v) => v !== 0);
}
