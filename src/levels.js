// 关卡配置：按"技巧阶梯"划分，而不是按空格数。
//
// 每一关的三个关键约束：
//   maxTier  —— 允许用到的最高技巧。题目保证只用这些技巧就能解完，
//               孩子绝不会遇到"还没学过"的方法。
//   minTier  —— 必须用到的最低技巧。保证这一关真的在练新东西，
//               而不是一道用旧方法就能秒杀的题。
//   blanks   —— 空格数量区间。控制一局的时长（一年级注意力有限）。
//
// assist —— 这一关开着的辅助。越往后越少，"熟练"靠的就是撤掉脚手架。

import { TIERS } from './engine.js';

export const LEVELS = [
  {
    id: 1,
    key: 'L1',
    name: '4×4 破冰',
    n: 4,
    maxTier: TIERS.lastCell,
    minTier: TIERS.lastCell,
    minBlanks: 4,
    maxBlanks: 8,
    teach: '只缺一格',
    teachText: '这一行只缺一个数，数一数就知道填什么。',
    assist: { peers: true, sameDigit: true, instantCheck: true, notes: false },
    unlock: { games: 5, avgStars: 2 },
  },
  {
    id: 2,
    key: 'L2',
    name: '4×4 排除',
    n: 4,
    maxTier: TIERS.hiddenSingleLine,
    minTier: TIERS.hiddenSingleBox,
    minBlanks: 7,
    maxBlanks: 11,
    teach: '只能放这里',
    teachText: '这个数在这一行只能放在一处，别的地方都放不下。',
    assist: { peers: true, sameDigit: true, instantCheck: true, notes: false },
    unlock: { games: 6, avgStars: 2 },
  },
  {
    id: 3,
    key: 'L3',
    name: '6×6 过渡',
    n: 6,
    maxTier: TIERS.nakedSingle,
    minTier: TIERS.hiddenSingleLine,
    minBlanks: 12,
    maxBlanks: 20,
    teach: '写候选小字',
    teachText: '格子多了，先在格子里写下"可能填的数"，再一个个排除。',
    assist: { peers: true, sameDigit: false, instantCheck: true, notes: true },
    unlock: { games: 8, avgStars: 2 },
  },
  {
    id: 4,
    key: 'L4',
    name: '9×9 入门',
    n: 9,
    maxTier: TIERS.nakedSingle,
    minTier: TIERS.hiddenSingleBox,
    minBlanks: 28,
    maxBlanks: 38,
    teach: '行列排除 + 宫内排除',
    teachText: '看这一行、这一列、这一宫，把放不下这个数的地方都划掉。',
    assist: { peers: false, sameDigit: false, instantCheck: true, notes: true },
    unlock: { games: 10, avgStars: 2 },
  },
  {
    id: 5,
    key: 'L5',
    name: '9×9 熟练',
    n: 9,
    maxTier: TIERS.nakedPair,
    minTier: TIERS.locked,
    minBlanks: 38,
    maxBlanks: 48,
    teach: '区块排除 + 数对',
    teachText: '一宫里的某个数都挤在同一行，那这一行别处就不能放它。',
    assist: { peers: false, sameDigit: false, instantCheck: true, notes: true },
    unlock: { games: 12, avgStars: 2 },
  },
  {
    id: 6,
    key: 'L6',
    name: '9×9 挑战',
    n: 9,
    maxTier: TIERS.nakedPair,
    minTier: TIERS.locked,
    minBlanks: 44,
    maxBlanks: 54,
    teach: '综合运用',
    teachText: '没有高亮了，全靠自己看。',
    assist: { peers: false, sameDigit: false, instantCheck: false, notes: true },
    unlock: null,
  },
];

export function levelById(id) {
  return LEVELS.find((l) => l.id === Number(id)) || null;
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

/** 贴纸墙：每完成若干局解锁一枚 */
export const STICKERS = [
  { id: 'star', name: '小星星', every: 2 },
  { id: 'rocket', name: '小火箭', every: 4 },
  { id: 'fish', name: '小鱼', every: 6 },
  { id: 'sun', name: '太阳', every: 9 },
  { id: 'moon', name: '月亮', every: 12 },
  { id: 'flower', name: '小花', every: 16 },
  { id: 'boat', name: '小船', every: 20 },
  { id: 'heart', name: '爱心', every: 25 },
  { id: 'crown', name: '皇冠', every: 30 },
  { id: 'trophy', name: '奖杯', every: 40 },
];
