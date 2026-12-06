// 存储层测试：统计、关卡解锁、贴纸、原子写入。
import test from 'node:test';
import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import { mkdtemp, readFile, writeFile, readdir } from 'node:fs/promises';

// 每次测试用独立临时目录
const tmp = await mkdtemp(path.join(os.tmpdir(), 'kid-sudoku-'));
process.env.DATA_DIR = tmp;

const store = await import('../src/store.js');

test('初始状态：第 1 关解锁，其余锁住', async () => {
  await store.loadState();
  const view = store.buildView();
  assert.equal(view.levels.length, 16);
  assert.equal(view.levels[0].unlocked, true);
  assert.equal(view.levels[1].unlocked, false);
  assert.equal(view.profile.nickname, '小棋手');
  assert.equal(view.totalGames, 0);
});

test('记录一局后统计正确', async () => {
  await store.recordGame({ levelKey: 'L1', seed: 42, seconds: 60, hints: 0, mistakes: 1, stars: 3 });
  const view = store.buildView();
  const l1 = view.levels[0];
  assert.equal(l1.games, 1);
  assert.equal(l1.stars, 3);
  assert.equal(l1.avgStars, 3);
  assert.equal(l1.avgSeconds, 60);
  assert.equal(view.totalGames, 1);
  assert.equal(view.totalStars, 3);
  assert.equal(view.todayGames, 1);
});

test('达到局数与星级才解锁下一关', async () => {
  await store.resetProgress();
  // L1 需要 3 局且平均 2 星
  for (let i = 0; i < 2; i++) {
    await store.recordGame({ levelKey: 'L1', seed: i, seconds: 50, hints: 1, mistakes: 0, stars: 3 });
  }
  assert.equal(store.buildView().levels[1].unlocked, false, '2 局还不该解锁');

  await store.recordGame({ levelKey: 'L1', seed: 99, seconds: 50, hints: 0, mistakes: 0, stars: 3 });
  const view = store.buildView();
  assert.equal(view.levels[0].games, 3);
  assert.equal(view.levels[1].unlocked, true, '3 局平均 3 星应该解锁 L2');
  assert.equal(view.levels[2].unlocked, false);
});

test('星级不够则不解锁', async () => {
  await store.resetProgress();
  for (let i = 0; i < 3; i++) {
    await store.recordGame({ levelKey: 'L1', seed: i, seconds: 50, hints: 5, mistakes: 5, stars: 1 });
  }
  const view = store.buildView();
  assert.equal(view.levels[0].avgStars, 1);
  assert.equal(view.levels[1].unlocked, false, '平均 1 星不该解锁');
});

test('家长强制解锁', async () => {
  await store.updateSettings({ forceUnlock: 12 });
  const view = store.buildView();
  assert.equal(view.levels[11].unlocked, true, '第 12 关应被强制解锁');
  assert.equal(view.levels[12].unlocked, false, '第 13 关不应解锁');
  await store.updateSettings({ forceUnlock: 0 });
  assert.equal(store.buildView().levels[11].unlocked, false);
});

test('贴纸按累计局数解锁', async () => {
  await store.resetProgress();
  const seen = [];
  for (let i = 0; i < 12; i++) {
    const r = await store.recordGame({ levelKey: 'L1', seed: i, seconds: 30, hints: 0, mistakes: 0, stars: 3 });
    seen.push(...r.newStickers);
  }
  // 门槛 3 / 6 / 10 → 12 局应得 3 枚
  assert.equal(seen.length, 3);
  const view = store.buildView();
  assert.equal(view.stickers.filter((s) => s.owned).length, 3);
  assert.equal(view.stickers.find((s) => s.id === 'star').owned, true);
  assert.equal(view.stickers.find((s) => s.id === 'rocket').owned, true);
  assert.equal(view.stickers.find((s) => s.id === 'fish').owned, true);
  assert.equal(view.stickers.find((s) => s.id === 'sun').owned, false);
});

test('解锁条件取自上一关（不是自己）', async () => {
  // 只读配置，不动进度，避免影响后面的落盘断言
  const view = store.buildView();
  // L2 的解锁条件应来自 L1.unlock
  assert.equal(view.levels[1].needGames, 3);
  assert.equal(view.levels[1].needStars, 2);
  // 最后一关没有下一关，但它的"解锁条件"仍来自 L15
  const last = view.levels[view.levels.length - 1];
  assert.equal(last.needGames, 3);
});

test('设置：昵称、朗读开关', async () => {
  await store.updateSettings({ nickname: '  小满  ', voice: false });
  const view = store.buildView();
  assert.equal(view.profile.nickname, '小满');
  assert.equal(view.profile.voice, false);
  // 超长昵称被截断
  await store.updateSettings({ nickname: '一二三四五六七八九十十一十二' });
  assert.equal(store.buildView().profile.nickname.length, 12);
});

test('数据真的落盘，且能重新载入', async () => {
  const raw = JSON.parse(await readFile(path.join(tmp, 'progress.json'), 'utf8'));
  assert.ok(Array.isArray(raw.games));
  assert.ok(raw.games.length > 0);
  assert.equal(raw.profile.nickname, '一二三四五六七八九十十一');
  // 没有残留临时文件
  const files = await readdir(tmp);
  assert.ok(!files.some((f) => f.includes('.tmp-')), `残留临时文件: ${files.join(',')}`);
});

test('损坏的进度文件不会导致崩溃，且留备份', async () => {
  const dir2 = await mkdtemp(path.join(os.tmpdir(), 'kid-sudoku-bad-'));
  await writeFile(path.join(dir2, 'progress.json'), '{ 这不是 JSON', 'utf8');
  // 用子进程验证，避免模块缓存干扰
  const { execFile } = await import('node:child_process');
  const { promisify } = await import('node:util');
  const run = promisify(execFile);
  const script = `
    process.env.DATA_DIR = ${JSON.stringify(dir2)};
    const s = await import(${JSON.stringify(new URL('../src/store.js', import.meta.url).href)});
    await s.loadState();
    const v = s.buildView();
    console.log(JSON.stringify({ levels: v.levels.length, games: v.totalGames }));
  `;
  const { stdout } = await run(process.execPath, ['--input-type=module', '-e', script]);
  const out = JSON.parse(stdout.trim());
  assert.equal(out.levels, 16);
  assert.equal(out.games, 0);
  const files = await readdir(dir2);
  assert.ok(files.some((f) => f.includes('.corrupt-')), '应该留一份损坏文件的备份');
});

test('未知关卡被拒绝', async () => {
  await assert.rejects(() => store.recordGame({ levelKey: 'L99' }), /未知关卡/);
});

test('非法数值被纠正', async () => {
  await store.resetProgress();
  await store.recordGame({ levelKey: 'L1', seed: 'abc', seconds: -5, hints: -1, mistakes: 999, stars: 99 });
  const g = store.buildView().recent[0];
  assert.equal(g.seconds, 0);
  assert.equal(g.hints, 0);
  assert.equal(g.stars, 3);
});
