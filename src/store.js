// 进度存储：一个 JSON 文件，原子写入。零依赖。
//
// 为什么不用 SQLite：原生模块在 ARM 架构的 NAS 上编译容易出问题。
// 一个孩子玩的数据量极小（几千局也才几百 KB），JSON 完全够用。
//
// 数据结构见 DEFAULT_STATE。

import { readFile, writeFile, rename, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { LEVELS, STICKERS } from './levels.js';

const DATA_DIR = process.env.DATA_DIR || path.resolve(process.cwd(), 'data');
const DATA_FILE = path.join(DATA_DIR, 'progress.json');

const DEFAULT_STATE = {
  version: 1,
  profile: {
    nickname: '小棋手',
    voice: true,
    sound: true,
    createdAt: null,
  },
  /** 家长手动解锁到第几关（0 表示完全按进度自动解锁） */
  forceUnlock: 0,
  /** 每一关的统计，由 games 聚合而来 */
  levels: {},
  /** 每一局的记录 */
  games: [],
  /** 已解锁的贴纸 id */
  stickers: [],
  /** 累计星星 */
  totalStars: 0,
};

let state = null;
let writeChain = Promise.resolve();

function emptyLevelStat() {
  return { games: 0, stars: 0, hints: 0, mistakes: 0, seconds: 0, bestSeconds: null };
}

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

/** 启动时载入；文件不存在或损坏则用默认值（并保留损坏文件的备份） */
export async function loadState() {
  if (state) return state;
  await mkdir(DATA_DIR, { recursive: true });
  if (!existsSync(DATA_FILE)) {
    state = clone(DEFAULT_STATE);
    state.profile.createdAt = new Date().toISOString();
    await persist();
    return state;
  }
  try {
    const raw = await readFile(DATA_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    state = { ...clone(DEFAULT_STATE), ...parsed };
    state.profile = { ...DEFAULT_STATE.profile, ...(parsed.profile || {}) };
    state.levels = parsed.levels || {};
    state.games = Array.isArray(parsed.games) ? parsed.games : [];
    state.stickers = Array.isArray(parsed.stickers) ? parsed.stickers : [];
  } catch (err) {
    // 损坏就备份一份再重来，绝不静默丢数据
    const backup = `${DATA_FILE}.corrupt-${Date.now()}`;
    try {
      await rename(DATA_FILE, backup);
      console.error(`[store] 进度文件损坏，已备份到 ${backup}`, err.message);
    } catch {
      console.error('[store] 进度文件损坏且备份失败', err.message);
    }
    state = clone(DEFAULT_STATE);
    state.profile.createdAt = new Date().toISOString();
    await persist();
  }
  return state;
}

/** 原子写入：先写临时文件再 rename，避免断电写坏 */
async function persist() {
  const tmp = `${DATA_FILE}.tmp-${process.pid}`;
  const body = JSON.stringify(state, null, 2);
  writeChain = writeChain.then(async () => {
    await writeFile(tmp, body, 'utf8');
    await rename(tmp, DATA_FILE);
  });
  return writeChain;
}

export function getState() {
  if (!state) throw new Error('store 未初始化，请先 await loadState()');
  return state;
}

/** 某一关是否已解锁 */
export function isUnlocked(levelId) {
  const s = getState();
  if (levelId === 1) return true;
  if (s.forceUnlock >= levelId) return true;
  const prev = LEVELS.find((l) => l.id === levelId - 1);
  if (!prev || !prev.unlock) return false;
  const stat = s.levels[prev.key];
  if (!stat || stat.games < prev.unlock.games) return false;
  const avg = stat.stars / stat.games;
  return avg >= prev.unlock.avgStars;
}

/** 记录一局完成，并更新统计、贴纸、星星 */
export async function recordGame(entry) {
  const s = getState();
  const level = LEVELS.find((l) => l.key === entry.levelKey);
  if (!level) throw new Error(`未知关卡 ${entry.levelKey}`);

  const stars = Math.max(1, Math.min(3, Number(entry.stars) || 1));
  const game = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    levelKey: level.key,
    n: level.n,
    seed: Number(entry.seed) || 0,
    seconds: Math.max(0, Math.round(Number(entry.seconds) || 0)),
    hints: Math.max(0, Math.round(Number(entry.hints) || 0)),
    mistakes: Math.max(0, Math.round(Number(entry.mistakes) || 0)),
    stars,
    finishedAt: new Date().toISOString(),
  };
  s.games.push(game);

  const stat = s.levels[level.key] || emptyLevelStat();
  stat.games += 1;
  stat.stars += stars;
  stat.hints += game.hints;
  stat.mistakes += game.mistakes;
  stat.seconds += game.seconds;
  stat.bestSeconds = stat.bestSeconds === null ? game.seconds : Math.min(stat.bestSeconds, game.seconds);
  s.levels[level.key] = stat;
  s.totalStars = Object.values(s.levels).reduce((sum, l) => sum + (l.stars || 0), 0);

  // 贴纸：按累计完成局数解锁
  const total = s.games.length;
  const newly = [];
  for (const st of STICKERS) {
    if (total >= st.every && !s.stickers.includes(st.id)) {
      s.stickers.push(st.id);
      newly.push(st.id);
    }
  }

  await persist();
  return { game, newStickers: newly };
}

/** 修改昵称、朗读开关、家长强制解锁 */
export async function updateSettings(patch) {
  const s = getState();
  if (typeof patch.nickname === 'string') {
    const name = patch.nickname.trim().slice(0, 12);
    if (name) s.profile.nickname = name;
  }
  if (typeof patch.voice === 'boolean') s.profile.voice = patch.voice;
  if (typeof patch.sound === 'boolean') s.profile.sound = patch.sound;
  if (patch.forceUnlock !== undefined) {
    const v = Number(patch.forceUnlock) || 0;
    s.forceUnlock = Math.max(0, Math.min(LEVELS.length, Math.floor(v)));
  }
  await persist();
  return s;
}

/** 清空进度（家长操作） */
export async function resetProgress() {
  const s = getState();
  const keep = {
    nickname: s.profile.nickname,
    voice: s.profile.voice,
    sound: s.profile.sound,
    createdAt: s.profile.createdAt,
  };
  state = clone(DEFAULT_STATE);
  state.profile = keep;
  await persist();
  return state;
}

/** 给前端的完整视图：关卡进度 + 贴纸 + 汇总统计 */
export function buildView() {
  const s = getState();
  const levels = LEVELS.map((l) => {
    const stat = s.levels[l.key] || emptyLevelStat();
    // 解锁"这一关"的条件写在"上一关"的 unlock 里
    const prev = LEVELS.find((x) => x.id === l.id - 1);
    const need = prev && prev.unlock ? prev.unlock : null;
    return {
      id: l.id,
      key: l.key,
      group: l.group,
      name: l.name,
      n: l.n,
      teach: l.teach,
      unlocked: isUnlocked(l.id),
      games: stat.games,
      stars: stat.stars,
      avgStars: stat.games ? +(stat.stars / stat.games).toFixed(2) : 0,
      avgSeconds: stat.games ? Math.round(stat.seconds / stat.games) : 0,
      avgHints: stat.games ? +(stat.hints / stat.games).toFixed(2) : 0,
      avgMistakes: stat.games ? +(stat.mistakes / stat.games).toFixed(2) : 0,
      bestSeconds: stat.bestSeconds,
      needGames: need ? need.games : 0,
      needStars: need ? need.avgStars : 0,
    };
  });

  const totalGames = s.games.length;
  const recent = s.games.slice(-20).reverse();
  const today = new Date().toISOString().slice(0, 10);
  const todayGames = s.games.filter((g) => g.finishedAt.slice(0, 10) === today).length;

  // 最近 7 天每天做了几局
  const days = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    days.push({ date: d, games: s.games.filter((g) => g.finishedAt.slice(0, 10) === d).length });
  }

  return {
    profile: s.profile,
    forceUnlock: s.forceUnlock,
    levels,
    stickers: STICKERS.map((st) => ({
      id: st.id,
      name: st.name,
      every: st.every,
      owned: s.stickers.includes(st.id),
    })),
    totalGames,
    totalStars: s.totalStars,
    todayGames,
    days,
    recent: recent.map((g) => ({
      levelKey: g.levelKey,
      stars: g.stars,
      seconds: g.seconds,
      hints: g.hints,
      mistakes: g.mistakes,
      finishedAt: g.finishedAt,
    })),
  };
}
