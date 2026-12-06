// 关卡配置：16 关，三个阶段，难度逐级递增。
//
// 为什么是 16 关而不是原来的 6 关：
// 原来从 4×4 直接跳 6×6、再跳 9×9，每一步都是"换棋盘尺寸"这种大跳跃，
// 孩子刚熟悉 4×4 就要面对 36 格，挫败感很重。现在每个尺寸内部先爬完自己的台阶。
//
// 三个关键约束：
//   maxTier  —— 允许用到的最高技巧。题目保证只用这些技巧就能解完，
//               孩子绝不会遇到"还没学过"的方法。
//   minTier  —— 必须用到的最低技巧。保证这一关真的在练新东西。
//   blanks   —— 空格数量区间。控制一局的时长（一年级注意力有限）。
//
// assist —— 这一关开着的辅助。越往后越少，"熟练"靠的就是撤掉脚手架。
//
// 关卡难度的两个来源（都很重要）：
//   1. 技巧档位：lastCell < hiddenSingleBox < hiddenSingleLine < nakedSingle < locked < nakedPair
//   2. 同一档位内，空格越多链条越长；辅助越少越难
//
// 各尺寸的能力上限（scripts/explore.js 实测，24 个种子）：
//   4×4  只到 hiddenSingleBox 为止（行列排除等可达率 0%），空格上限 12
//   6×6  到 hiddenSingleLine 为止（92%），nakedSingle 仅 13%、locked 4%，不能当硬要求
//   9×9  六种技巧全部稳定可用（nakedPair 67%）

import { TIERS } from './engine.js';

const T = TIERS;

/** 阶段：按棋盘尺寸分组，首页按这个分栏 */
export const GROUPS = [
  { key: 'g4', title: '4×4 入门', sub: '先在小棋盘上把基本功练熟' },
  { key: 'g6', title: '6×6 进阶', sub: '格子变多，宫变成 2×3 的长方形' },
  { key: 'g9', title: '9×9 挑战', sub: '真正的数独，81 格' },
];

const FULL = { peers: true, sameDigit: true, instantCheck: true, notes: false };
const NO_SAME = { peers: true, sameDigit: false, instantCheck: true, notes: false };
const NO_SAME_NOTES = { peers: true, sameDigit: false, instantCheck: true, notes: true };
const NO_PEERS = { peers: false, sameDigit: false, instantCheck: true, notes: true };
const BARE = { peers: false, sameDigit: false, instantCheck: false, notes: true };

const NEED3 = { games: 3, avgStars: 2 };

export const LEVELS = [
  // ───────────── 4×4 入门：空格从 3 个爬到 12 个 ─────────────
  {
    id: 1,
    key: 'L1',
    group: 'g4',
    name: '4×4 破冰',
    n: 4,
    maxTier: T.lastCell,
    minTier: T.lastCell,
    minBlanks: 2,
    maxBlanks: 3,
    teach: '只缺一格',
    teachText: '这一行只缺一个数，数一数就知道填什么。',
    isNew: true,
    assist: FULL,
    unlock: NEED3,
  },
  {
    id: 2,
    key: 'L2',
    group: 'g4',
    name: '4×4 熟练',
    n: 4,
    maxTier: T.lastCell,
    minTier: T.lastCell,
    minBlanks: 4,
    maxBlanks: 5,
    teach: '多几格',
    teachText: '还是"只缺一格"，只是空的地方多了一点。',
    assist: FULL,
    unlock: NEED3,
  },
  {
    id: 3,
    key: 'L3',
    group: 'g4',
    name: '4×4 挑战',
    n: 4,
    maxTier: T.lastCell,
    minTier: T.lastCell,
    minBlanks: 7,
    maxBlanks: 8,
    teach: '一路推下去',
    teachText: '空格最多的一关。填好一格，再找下一个只缺一格的地方。',
    assist: FULL,
    unlock: NEED3,
  },
  {
    id: 4,
    key: 'L4',
    group: 'g4',
    name: '4×4 排除',
    n: 4,
    maxTier: T.hiddenSingleBox,
    minTier: T.hiddenSingleBox,
    minBlanks: 10,
    maxBlanks: 11,
    teach: '宫内排除',
    teachText: '这个数在这一宫里只能放在一处，别的地方都放不下。',
    isNew: true,
    assist: FULL,
    unlock: NEED3,
  },
  {
    id: 5,
    key: 'L5',
    group: 'g4',
    name: '4×4 精通',
    n: 4,
    maxTier: T.hiddenSingleBox,
    minTier: T.hiddenSingleBox,
    minBlanks: 11,
    maxBlanks: 12,
    teach: '不给你标了',
    teachText: '和上一关一样，但不帮你标出相同的数字了，自己找。',
    assist: NO_SAME,
    unlock: NEED3,
  },

  // ───────────── 6×6 进阶 ─────────────
  {
    id: 6,
    key: 'L6',
    group: 'g6',
    name: '6×6 破冰',
    n: 6,
    maxTier: T.lastCell,
    minTier: T.lastCell,
    minBlanks: 7,
    maxBlanks: 8,
    teach: '宫变长方形了',
    teachText: '6×6 的宫是 2×3 的长方形。先找"只缺一格"的地方。',
    isNew: true,
    assist: NO_SAME,
    unlock: NEED3,
  },
  {
    id: 7,
    key: 'L7',
    group: 'g6',
    name: '6×6 熟练',
    n: 6,
    maxTier: T.lastCell,
    minTier: T.lastCell,
    minBlanks: 12,
    maxBlanks: 13,
    teach: '一路推下去',
    teachText: '和 4×4 一样的方法，格子多了，耐心一点。',
    assist: NO_SAME,
    unlock: NEED3,
  },
  {
    id: 8,
    key: 'L8',
    group: 'g6',
    name: '6×6 排除',
    n: 6,
    maxTier: T.hiddenSingleBox,
    minTier: T.hiddenSingleBox,
    minBlanks: 17,
    maxBlanks: 19,
    teach: '宫内排除',
    teachText: '在 4×4 学过的宫内排除，用到更大的宫里。',
    assist: NO_SAME,
    unlock: NEED3,
  },
  {
    id: 9,
    key: 'L9',
    group: 'g6',
    name: '6×6 进阶',
    n: 6,
    maxTier: T.hiddenSingleLine,
    minTier: T.hiddenSingleBox,
    minBlanks: 21,
    maxBlanks: 23,
    teach: '写候选小字',
    teachText: '格子多了，可以在空格里写下"可能填的数"，再一个个排除。点"小字"按钮。',
    isNew: true,
    assist: NO_SAME_NOTES,
    unlock: NEED3,
  },
  {
    id: 10,
    key: 'L10',
    group: 'g6',
    name: '6×6 精通',
    n: 6,
    maxTier: T.hiddenSingleLine,
    minTier: T.hiddenSingleLine,
    minBlanks: 24,
    maxBlanks: 26,
    teach: '行列排除',
    teachText: '这个数在这一行（或这一列）只能放在一处。',
    isNew: true,
    assist: NO_SAME_NOTES,
    unlock: NEED3,
  },

  // ───────────── 9×9 挑战 ─────────────
  {
    id: 11,
    key: 'L11',
    group: 'g9',
    name: '9×9 破冰',
    n: 9,
    maxTier: T.lastCell,
    minTier: T.lastCell,
    minBlanks: 11,
    maxBlanks: 13,
    teach: '81 格的大棋盘',
    teachText: '9×9 的宫是 3×3 的正方形。别怕，先找"只缺一格"的地方。',
    isNew: true,
    assist: NO_SAME_NOTES,
    unlock: NEED3,
  },
  {
    id: 12,
    key: 'L12',
    group: 'g9',
    name: '9×9 熟练',
    n: 9,
    maxTier: T.lastCell,
    minTier: T.lastCell,
    minBlanks: 19,
    maxBlanks: 21,
    teach: '一路推下去',
    teachText: '只用"只缺一格"就能做完，但格子多，慢慢来。',
    assist: NO_SAME_NOTES,
    unlock: NEED3,
  },
  {
    id: 13,
    key: 'L13',
    group: 'g9',
    name: '9×9 排除',
    n: 9,
    maxTier: T.hiddenSingleBox,
    minTier: T.hiddenSingleBox,
    minBlanks: 28,
    maxBlanks: 33,
    teach: '宫内排除',
    teachText: '在 9×9 的大宫里用宫内排除。',
    assist: NO_SAME_NOTES,
    unlock: NEED3,
  },
  {
    id: 14,
    key: 'L14',
    group: 'g9',
    name: '9×9 进阶',
    n: 9,
    maxTier: T.hiddenSingleLine,
    minTier: T.hiddenSingleLine,
    minBlanks: 38,
    maxBlanks: 42,
    teach: '行列排除',
    teachText: '看这一行、这一列，把放不下这个数的地方都排除掉。',
    isNew: true,
    assist: NO_SAME_NOTES,
    unlock: NEED3,
  },
  {
    id: 15,
    key: 'L15',
    group: 'g9',
    name: '9×9 熟练',
    n: 9,
    maxTier: T.nakedSingle,
    minTier: T.nakedSingle,
    minBlanks: 46,
    maxBlanks: 50,
    teach: '唯一余数',
    teachText: '这一格所在的行、列、宫里其它数都出现了，只剩一个能填。',
    isNew: true,
    assist: NO_PEERS,
    unlock: NEED3,
  },
  {
    id: 16,
    key: 'L16',
    group: 'g9',
    name: '9×9 挑战',
    n: 9,
    maxTier: T.nakedPair,
    minTier: T.locked,
    minBlanks: 53,
    maxBlanks: 57,
    teach: '区块排除 + 数对',
    teachText: '一宫里的某个数都挤在同一行，那这一行别处就不能放它。没有高亮了，全靠自己看。',
    isNew: true,
    assist: BARE,
    unlock: null,
  },
];

export function levelById(id) {
  return LEVELS.find((l) => l.id === Number(id)) || null;
}

export function groupOf(level) {
  return GROUPS.find((g) => g.key === level.group) || GROUPS[0];
}

/** 每一关的出题参数（补上默认 attempts） */
export function puzzleConfig(level, seed) {
  return {
    n: level.n,
    maxTier: level.maxTier,
    minTier: level.minTier,
    minBlanks: level.minBlanks,
    maxBlanks: level.maxBlanks,
    seed,
    attempts: level.n === 9 ? 80 : 120,
  };
}

/** 贴纸墙：按累计完成局数解锁。16 关至少要玩 45 局，门槛按这个跨度铺开。 */
export const STICKERS = [
  { id: 'star', name: '小星星', every: 3 },
  { id: 'rocket', name: '小火箭', every: 6 },
  { id: 'fish', name: '小鱼', every: 10 },
  { id: 'sun', name: '太阳', every: 15 },
  { id: 'moon', name: '月亮', every: 21 },
  { id: 'flower', name: '小花', every: 28 },
  { id: 'boat', name: '小船', every: 36 },
  { id: 'heart', name: '爱心', every: 45 },
  { id: 'crown', name: '皇冠', every: 55 },
  { id: 'trophy', name: '奖杯', every: 70 },
];
