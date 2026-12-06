// 数独乐园 —— 前端主逻辑
import { LEVELS, GROUPS, puzzleConfig, STICKERS } from '/src/levels.js';
import {
  geometry,
  SPECS,
  generatePuzzle,
  humanSolve,
  conflictsWith,
  findConflicts,
  isComplete,
} from '/src/engine.js';
import { buildHint, randomPraise } from '/src/hints.js';
import { fetchState, submitGame, saveSettings, resetAll } from './js/api.js';
import { speak, stopSpeaking, setVoiceEnabled, isSupported as voiceSupported } from './js/voice.js';
import { owl, sticker as stickerArt, miniBoard, starSvg } from './js/art.js';
import {
  play as sfx,
  setSoundEnabled,
  soundEnabled,
  unlockAudio,
  isSupported as sfxSupported,
} from './js/sfx.js';

const $ = (id) => document.getElementById(id);

/** 1~9 每个数字一个固定颜色 */
const DIGIT_COLOR = {
  1: 'var(--d1)', 2: 'var(--d2)', 3: 'var(--d3)',
  4: 'var(--d4)', 5: 'var(--d5)', 6: 'var(--d6)',
  7: 'var(--d7)', 8: 'var(--d8)', 9: 'var(--d9)',
};

/** 全局状态 */
const app = {
  view: null,
  screen: 'home',
  // 当前这一局
  level: null,
  n: 0,
  seed: 0,
  puzzle: null, //   题目（0 = 空格）
  solution: null,
  grid: null, //     玩家当前盘面
  notes: {}, //      候选小字：cell -> number[]
  given: null, //    布尔数组，是否题目给的
  selected: -1,
  notesMode: false,
  history: [], //    撤销栈
  mistakes: 0,
  hints: 0,
  hintState: null, // { key, stage }
  startedAt: 0,
  finished: false,
  wrongCells: [],
};

// ───────────────────────── 工具 ─────────────────────────

function showToast(text, ms = 1800) {
  const el = $('toast');
  el.textContent = text;
  el.hidden = false;
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => {
    el.hidden = true;
  }, ms);
}

function showScreen(name) {
  app.screen = name;
  $('screen-home').classList.toggle('active', name === 'home');
  $('screen-play').classList.toggle('active', name === 'play');
  if (name !== 'play') stopSpeaking();
}

function formatSeconds(sec) {
  if (!sec || sec < 60) return `${sec || 0} 秒`;
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return s ? `${m} 分 ${s} 秒` : `${m} 分`;
}

function newSeed() {
  return (Math.floor(Math.random() * 2147483647) + 1) | 0;
}

/** 换吉祥物表情 */
function setMascot(id, mood) {
  const el = $(id);
  if (el) el.innerHTML = owl(mood);
}

/** 画彩带：过关时撒一把 */
function burstConfetti(count = 46) {
  const box = $('confetti');
  if (!box) return;
  box.textContent = '';
  const colors = ['#F0902A', '#E24B4A', '#2E9E4F', '#378ADD', '#F5B301', '#D4537E', '#7F5AC8'];
  for (let i = 0; i < count; i++) {
    const p = document.createElement('i');
    p.style.left = `${Math.random() * 100}%`;
    p.style.background = colors[i % colors.length];
    p.style.animationDuration = `${1.6 + Math.random() * 1.6}s`;
    p.style.animationDelay = `${Math.random() * 0.5}s`;
    p.style.transform = `rotate(${Math.floor(Math.random() * 360)}deg)`;
    box.appendChild(p);
  }
  clearTimeout(burstConfetti.timer);
  burstConfetti.timer = setTimeout(() => {
    box.textContent = '';
  }, 4200);
}

function clearConfetti() {
  const box = $('confetti');
  if (box) box.textContent = '';
  clearTimeout(burstConfetti.timer);
}

// ───────────────────────── 首页 ─────────────────────────

function fallbackView() {
  // 拿不到后端时也能玩：只开第 1 关，进度不保存
  return {
    profile: { nickname: '小棋手', voice: true },
    forceUnlock: 0,
    levels: LEVELS.map((l) => {
      const prev = LEVELS.find((x) => x.id === l.id - 1);
      const need = prev && prev.unlock ? prev.unlock : null;
      return {
        id: l.id, key: l.key, group: l.group, name: l.name, n: l.n, teach: l.teach,
        unlocked: l.id === 1, games: 0, stars: 0, avgStars: 0,
        avgSeconds: 0, avgHints: 0, avgMistakes: 0, bestSeconds: null,
        needGames: need ? need.games : 0, needStars: need ? need.avgStars : 0,
      };
    }),
    stickers: STICKERS.map((s) => ({ ...s, owned: false })),
    totalGames: 0, totalStars: 0, todayGames: 0, days: [], recent: [],
  };
}

function renderHome() {
  const v = app.view;
  $('home-greeting').textContent = `${v.profile.nickname}的数独乐园`;
  $('home-stars').textContent = v.totalStars;
  $('home-stickers').textContent = v.stickers.filter((s) => s.owned).length;

  // 吉祥物和副标题随状态变化：今天玩过了就开心
  setMascot('home-mascot', v.todayGames > 0 ? 'happy' : 'normal');
  const nextLocked = v.levels.find((l) => !l.unlocked);
  $('home-sub').textContent =
    v.totalGames === 0
      ? '选一关，开始吧'
      : v.todayGames > 0
        ? `今天已经玩了 ${v.todayGames} 局，真棒`
        : nextLocked
          ? `再玩几局，就能开新关卡`
          : '全部关卡都开了，真厉害';

  const grid = $('level-grid');
  grid.textContent = '';

  // 当前该玩哪一关：已解锁里"还没做满局数"的第一关；都做满了就是最后一关
  const unlockedLevels = v.levels.filter((l) => l.unlocked);
  const stillWorking = unlockedLevels.find((l) => {
    const cfg = LEVELS.find((x) => x.id === l.id);
    return cfg.unlock && l.games < cfg.unlock.games;
  });
  const currentId = (stillWorking || unlockedLevels[unlockedLevels.length - 1] || v.levels[0]).id;

  // 按阶段分栏：16 关平铺一屏太乱，孩子需要"现在在哪一段"的方位感
  for (const group of GROUPS) {
    const inGroup = v.levels.filter((l) => l.group === group.key);
    if (!inGroup.length) continue;

    const section = document.createElement('section');
    section.className = 'level-group';

    const head = document.createElement('div');
    head.className = 'level-group-head';
    const title = document.createElement('h2');
    title.textContent = group.title;
    const sub = document.createElement('span');
    sub.textContent = group.sub;
    head.append(title, sub);
    section.appendChild(head);

    const cards = document.createElement('div');
    cards.className = 'level-cards';

    for (const lv of inGroup) {
      const level = LEVELS.find((l) => l.id === lv.id);
      const card = document.createElement('button');
      card.className = `level-card${lv.unlocked ? '' : ' locked'}${lv.id === currentId ? ' current' : ''}`;
      card.disabled = !lv.unlocked;
      card.dataset.level = lv.id;

      // 顶部：棋盘缩略图 + 名字
      const top = document.createElement('div');
      top.className = 'level-top';

      const thumb = document.createElement('div');
      thumb.className = 'level-thumb';
      thumb.innerHTML = miniBoard(level.n, SPECS[level.n].bh, SPECS[level.n].bw);

      const headBox = document.createElement('div');
      headBox.className = 'level-head';
      const keyRow = document.createElement('div');
      keyRow.className = 'level-key-row';
      const key = document.createElement('span');
      key.className = 'level-key';
      key.textContent = lv.key;
      keyRow.appendChild(key);
      if (level.isNew && lv.unlocked) {
        const badge = document.createElement('span');
        badge.className = 'level-new';
        badge.textContent = '新本领';
        keyRow.appendChild(badge);
      }
      const name = document.createElement('p');
      name.className = 'level-name';
      name.textContent = lv.name;
      headBox.append(keyRow, name);
      top.append(thumb, headBox);

      const teach = document.createElement('p');
      teach.className = 'level-teach';
      teach.textContent = lv.unlocked ? lv.teach : '先过上一关';

      // 底部：星星 + 进度条 / 解锁条件
      const foot = document.createElement('div');
      foot.className = 'level-foot';
      if (lv.unlocked) {
        const stars = document.createElement('span');
        stars.className = 'level-stars';
        const filled = lv.games ? Math.round(lv.avgStars) : 0;
        for (let i = 1; i <= 3; i++) {
          const s = document.createElement('span');
          s.innerHTML = starSvg(i <= filled);
          stars.appendChild(s.firstChild);
        }
        foot.appendChild(stars);

        // 进度条：这一关做满 N 局才能开下一关
        const need = level.unlock;
        if (need) {
          const bar = document.createElement('div');
          bar.className = 'level-progress';
          const fill = document.createElement('div');
          fill.className = 'level-progress-bar';
          fill.style.width = `${Math.min(100, Math.round((lv.games / need.games) * 100))}%`;
          bar.appendChild(fill);
          const info = document.createElement('span');
          info.textContent = lv.games >= need.games ? `已满 ${need.games} 局` : `${lv.games}/${need.games} 局`;
          foot.append(bar, info);
        } else {
          const info = document.createElement('span');
          info.textContent = lv.games ? `已玩 ${lv.games} 局` : '还没玩过';
          foot.appendChild(info);
        }
      } else {
        const lock = document.createElement('span');
        lock.className = 'level-lock';
        lock.innerHTML = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`;
        const need = document.createElement('span');
        need.textContent = `上一关：${lv.needGames} 局且平均 ${lv.needStars} 星`;
        lock.appendChild(need);
        foot.appendChild(lock);
      }

      // 难度标签：空格数
      const meta = document.createElement('div');
      meta.className = 'level-meta';
      meta.textContent = `空格 ${level.maxBlanks} · ${level.n}×${level.n}`;

      card.append(top, teach, meta, foot);
      card.addEventListener('click', () => startLevel(lv.id));
      cards.appendChild(card);
    }

    section.appendChild(cards);
    grid.appendChild(section);
  }

  // 回到首页时滚到当前关，免得她在一堆锁着的关卡里找
  const cur = grid.querySelector('.level-card.current');
  if (cur) {
    try {
      cur.scrollIntoView({ block: 'nearest', behavior: 'instant' });
    } catch {
      /* 老浏览器不支持 instant，忽略 */
    }
  }

  // 贴纸墙：真插画
  const list = $('sticker-list');
  list.textContent = '';
  for (const st of v.stickers) {
    const chip = document.createElement('div');
    chip.className = `sticker-chip${st.owned ? ' owned' : ' not-owned'}`;
    chip.innerHTML = stickerArt(st.id, st.owned);
    const label = document.createElement('span');
    label.textContent = st.owned ? st.name : `${st.every} 局解锁`;
    chip.appendChild(label);
    list.appendChild(chip);
  }
}

// ───────────────────────── 开局 ─────────────────────────

function startLevel(levelId) {
  const level = LEVELS.find((l) => l.id === Number(levelId));
  if (!level) return;
  const lvView = app.view.levels.find((l) => l.id === level.id);
  if (lvView && !lvView.unlocked) {
    showToast('这一关还没解锁');
    return;
  }

  app.level = level;
  app.n = level.n;
  app.seed = newSeed();

  const made = generatePuzzle(puzzleConfig(level, app.seed));
  app.puzzle = made.puzzle;
  app.solution = made.solution;
  app.grid = made.puzzle.slice();
  app.given = made.puzzle.map((v) => v !== 0);
  app.notes = {};
  app.selected = -1;
  app.notesMode = false;
  app.history = [];
  app.mistakes = 0;
  app.hints = 0;
  app.hintState = null;
  app.finished = false;
  app.wrongCells = [];
  app.startedAt = Date.now();

  $('play-level-name').textContent = `${level.key} · ${level.name}`;
  $('bubble').hidden = true;
  $('btn-notes').hidden = !level.assist.notes;
  $('btn-notes').classList.remove('on');
  // 没有"小字"按钮的关卡，工具栏按 3 列排，不然右边空一格
  $('btn-notes').parentElement.style.gridTemplateColumns = `repeat(${level.assist.notes ? 4 : 3}, 1fr)`;
  setMascot('teach-mascot', 'think');
  sfx('tap');

  buildBoard();
  buildPad();
  updatePadColumns();
  renderBoard();
  updateProgress();

  // 第一次进这一关：先讲这一关的新本领
  const seenKey = `kid-sudoku-teach-${level.key}`;
  let seen = false;
  try {
    seen = localStorage.getItem(seenKey) === '1';
  } catch {
    /* 隐私模式下 localStorage 可能不可用 */
  }
  if (!seen) {
    $('teach-tag').textContent = `新本领 · ${level.teach}`;
    $('teach-text').textContent = level.teachText;
    $('teach-card').hidden = false;
  } else {
    $('teach-card').hidden = true;
  }

  showScreen('play');
}

function dismissTeach() {
  $('teach-card').hidden = true;
  try {
    localStorage.setItem(`kid-sudoku-teach-${app.level.key}`, '1');
  } catch {
    /* 忽略 */
  }
  if (app.view.profile.voice) speak(app.level.teachText);
}

// ───────────────────────── 棋盘 ─────────────────────────

function buildBoard() {
  const board = $('board');
  const n = app.n;
  const g = geometry(n);
  board.textContent = '';
  board.className = `board n${n}`;
  board.style.gridTemplateColumns = `repeat(${n}, 1fr)`;
  board.style.gridTemplateRows = `repeat(${n}, 1fr)`;

  const bw = g.bw;
  const bh = g.bh;
  for (let i = 0; i < n * n; i++) {
    const cell = document.createElement('div');
    cell.className = 'cell';
    cell.dataset.i = String(i);
    cell.setAttribute('role', 'gridcell');
    const r = g.rowOf(i);
    const c = g.colOf(i);
    // 宫的右/下边界加粗
    if (c % bw === bw - 1 && c !== n - 1) cell.classList.add('box-r');
    if (r % bh === bh - 1 && r !== n - 1) cell.classList.add('box-b');
    cell.addEventListener('click', () => selectCell(i));
    board.appendChild(cell);
  }
}

function cellEl(i) {
  return $('board').children[i];
}

function renderBoard() {
  const n = app.n;
  const level = app.level;
  const g = geometry(n);
  const sel = app.selected;
  const selVal = sel >= 0 ? app.grid[sel] : 0;
  const hintCells = app.hintCells || [];
  const hintTarget = app.hintTarget ?? -1;
  const conflictSet = new Set(findConflicts(app.grid, n));

  for (let i = 0; i < n * n; i++) {
    const el = cellEl(i);
    const v = app.grid[i];
    const classes = ['cell'];
    if (el.classList.contains('box-r')) classes.push('box-r');
    if (el.classList.contains('box-b')) classes.push('box-b');

    if (app.given[i]) classes.push('given');
    else if (v) classes.push('user');

    if (sel >= 0 && i !== sel && level.assist.peers && g.peers[sel].includes(i)) classes.push('peer');
    if (selVal && level.assist.sameDigit && v === selVal && i !== sel) classes.push('same');
    if (i === sel) classes.push('selected');
    if (hintCells.includes(i)) classes.push('hint-area');
    if (i === hintTarget) classes.push('hint-focus');
    if (app.wrongCells.includes(i)) classes.push('conflict');
    else if (level.assist.instantCheck && conflictSet.has(i)) classes.push('conflict');

    el.className = classes.join(' ');

    // 内容
    el.textContent = '';
    if (v) {
      const span = document.createElement('span');
      span.className = 'num';
      span.textContent = String(v);
      span.style.color = app.given[i] ? '' : DIGIT_COLOR[v];
      el.appendChild(span);
    } else {
      const list = app.notes[i];
      if (list && list.length) {
        const box = document.createElement('div');
        box.className = 'notes';
        for (let d = 1; d <= n; d++) {
          const s = document.createElement('span');
          if (list.includes(d)) {
            s.textContent = String(d);
            s.style.color = DIGIT_COLOR[d];
          }
          box.appendChild(s);
        }
        el.appendChild(box);
      }
    }
  }
  updatePadDone();
}

function buildPad() {
  const pad = $('pad');
  pad.textContent = '';
  for (let d = 1; d <= app.n; d++) {
    const btn = document.createElement('button');
    btn.className = 'pad-key';
    btn.textContent = String(d);
    btn.dataset.d = String(d);
    btn.style.color = DIGIT_COLOR[d];
    btn.addEventListener('click', () => inputDigit(d));
    pad.appendChild(btn);
  }
}

/** 横屏 9 个数字排 3 列，竖屏排成一行；4×4 / 6×6 直接一行 */
function updatePadColumns() {
  const pad = $('pad');
  const n = app.n;
  const narrow = window.matchMedia('(orientation: portrait), (max-width: 820px)').matches;
  const cols = narrow ? n : n <= 4 ? n : 3;
  pad.style.gridTemplateColumns = `repeat(${cols}, 1fr)`;
}

function updatePadDone() {
  const n = app.n;
  const counts = new Array(n + 1).fill(0);
  for (const v of app.grid) if (v) counts[v]++;
  for (const btn of $('pad').children) {
    const d = Number(btn.dataset.d);
    btn.classList.toggle('done', counts[d] >= n);
  }
}

function updateProgress() {
  const left = app.grid.filter((v) => !v).length;
  $('play-progress').textContent = left ? `还差 ${left} 格` : '填满啦';
}

// ───────────────────────── 交互 ─────────────────────────

function selectCell(i) {
  if (app.finished) return;
  if (app.selected !== i) sfx('tap');
  app.selected = i;
  renderBoard();
}

function pushHistory(i) {
  app.history.push({
    cell: i,
    value: app.grid[i],
    notes: app.notes[i] ? app.notes[i].slice() : null,
  });
  if (app.history.length > 500) app.history.shift();
}

function clearHint() {
  app.hintCells = [];
  app.hintTarget = -1;
  app.hintState = null;
  $('bubble').hidden = true;
}

function findWrong() {
  const out = [];
  for (let i = 0; i < app.grid.length; i++) {
    if (app.grid[i] && app.grid[i] !== app.solution[i]) out.push(i);
  }
  return out;
}

function inputDigit(d) {
  if (app.finished) return;
  const i = app.selected;
  if (i < 0) {
    showToast('先点一个格子');
    return;
  }
  if (app.given[i]) {
    showToast('这一格是题目给的，不能改');
    return;
  }

  clearHint();
  app.wrongCells = [];

  // ── 候选小字模式 ──
  if (app.notesMode && app.level.assist.notes) {
    pushHistory(i);
    if (app.grid[i]) {
      // 有数字时先擦掉数字再写小字
      app.grid[i] = 0;
    }
    const list = app.notes[i] ? app.notes[i].slice() : [];
    const at = list.indexOf(d);
    if (at >= 0) list.splice(at, 1);
    else list.push(d);
    list.sort((x, y) => x - y);
    app.notes[i] = list;
    renderBoard();
    updateProgress();
    return;
  }

  // ── 填数字 ──
  if (app.grid[i] === d) {
    // 再点一次同一个数 = 擦掉
    pushHistory(i);
    app.grid[i] = 0;
    renderBoard();
    updateProgress();
    return;
  }

  const assist = app.level.assist;
  if (assist.instantCheck) {
    if (d !== app.solution[i]) {
      // 错了不惩罚：不落子，只轻轻提示原因
      app.mistakes++;
      const clash = conflictsWith(app.grid, app.n, i, d);
      const el = cellEl(i);
      el.classList.remove('wrong');
      void el.offsetWidth; // 重新触发动画
      el.classList.add('wrong');
      const unit = clash.length ? '这一格所在的行、列或宫里' : '';
      const msg = clash.length
        ? `${unit}已经有 ${d} 了，换一个试试。`
        : `这里不是 ${d}，再想一想。`;
      sfx('wrong');
      showBubble(msg, [i, ...clash], null, 'wow');
      speak(msg);
      return;
    }
  }

  pushHistory(i);
  app.grid[i] = d;
  delete app.notes[i];
  sfx('correct');
  renderBoard();
  const el = cellEl(i);
  el.classList.add('pop');
  setTimeout(() => el.classList.remove('pop'), 240);
  updateProgress();
  checkComplete();
}

function eraseCell() {
  if (app.finished) return;
  const i = app.selected;
  if (i < 0) return;
  if (app.given[i]) {
    showToast('这一格是题目给的，不能擦');
    return;
  }
  if (!app.grid[i] && !app.notes[i]) return;
  clearHint();
  pushHistory(i);
  app.grid[i] = 0;
  delete app.notes[i];
  app.wrongCells = [];
  sfx('erase');
  renderBoard();
  updateProgress();
}

function undo() {
  if (app.finished) return;
  const last = app.history.pop();
  if (!last) {
    showToast('没有可以撤销的了');
    return;
  }
  clearHint();
  app.grid[last.cell] = last.value;
  if (last.notes) app.notes[last.cell] = last.notes;
  else delete app.notes[last.cell];
  app.wrongCells = [];
  app.selected = last.cell;
  sfx('erase');
  renderBoard();
  updateProgress();
}

function toggleNotes() {
  app.notesMode = !app.notesMode;
  $('btn-notes').classList.toggle('on', app.notesMode);
  showToast(app.notesMode ? '小字模式：写候选数' : '数字模式');
}

// ───────────────────────── 提示 ─────────────────────────

function showBubble(text, cells = [], target = null, mood = 'think') {
  const bubble = $('bubble');
  $('bubble-text').textContent = text;
  bubble.hidden = false;
  setMascot('bubble-mascot', mood);
  app.hintCells = cells;
  app.hintTarget = target;
  renderBoard();
}

function onHint() {
  if (app.finished) return;

  // 先看有没有填错的格子（L6 没有即时纠错，可能已经错了）
  const wrong = findWrong();
  if (wrong.length) {
    app.wrongCells = wrong;
    const msg = '有格子填错了，先看看标红的格子。';
    showBubble(msg, wrong, null);
    speak(msg);
    return;
  }

  const res = humanSolve(app.grid, app.n, app.level.maxTier, { stopAtFirst: true });
  if (!res.first) {
    const msg = '已经填完啦！';
    showBubble(msg, [], null);
    speak(msg);
    return;
  }

  const hint = buildHint(res.first, app.n);
  const key = `${hint.tech}:${res.first.cell ?? ''}:${res.first.digit ?? ''}`;
  let stage = 0;
  if (app.hintState && app.hintState.key === key) {
    stage = Math.min(app.hintState.stage + 1, hint.stages.length - 1);
  } else {
    app.hints++;
  }
  app.hintState = { key, stage };

  const s = hint.stages[stage];
  sfx('hint');
  // 前两档是"想一想"，最后一档才给答案，表情跟着变
  showBubble(s.text, s.cells, s.target, stage === hint.stages.length - 1 ? 'happy' : 'think');
  speak(s.text);
  if (s.target !== null) {
    app.selected = s.target;
    renderBoard();
  }
}

// ───────────────────────── 过关 ─────────────────────────

function checkComplete() {
  if (!isComplete(app.grid)) return;

  // 没有即时纠错的关卡：填满时才知道对不对
  const wrong = findWrong();
  if (wrong.length) {
    app.wrongCells = wrong;
    const msg = '有几格填错了，看看标红的格子。';
    showBubble(msg, wrong, null);
    speak(msg);
    return;
  }

  app.finished = true;
  stopSpeaking();
  clearHint();
  app.selected = -1; // 过关后清掉选中高亮，别让棋盘花成一片
  renderBoard();
  const seconds = Math.max(1, Math.round((Date.now() - app.startedAt) / 1000));

  // 星级：不出错不用提示 = 3 星
  let stars = 3;
  if (app.hints > 2 || app.mistakes > 3) stars = 1;
  else if (app.hints > 0 || app.mistakes > 1) stars = 2;

  showWin(stars, seconds);
}

async function showWin(stars, seconds) {
  $('win-title').textContent = randomPraise();
  $('win-sub').textContent = `用了 ${formatSeconds(seconds)}，得到 ${stars} 颗星`;
  $('win-stickers').hidden = true;
  $('win-stickers').textContent = '';
  setMascot('win-mascot', 'happy');

  const starBox = $('win-stars');
  starBox.textContent = '';
  for (let i = 1; i <= 3; i++) {
    const s = document.createElement('div');
    s.className = `win-star${i <= stars ? ' on' : ''}`;
    s.innerHTML = starSvg(i <= stars);
    starBox.appendChild(s);
  }
  $('win-modal').hidden = false;
  burstConfetti();
  sfx('win');
  speak($('win-title').textContent);

  // 记到后端
  try {
    const before = new Set(app.view.levels.filter((l) => l.unlocked).map((l) => l.id));
    const result = await submitGame({
      levelKey: app.level.key,
      seed: app.seed,
      seconds,
      hints: app.hints,
      mistakes: app.mistakes,
      stars,
    });
    app.view = result.view;
    const newly = result.newStickers || [];
    const freshLevel = app.view.levels.find((l) => l.unlocked && !before.has(l.id));

    if (newly.length) {
      const found = newly.map((id) => app.view.stickers.find((s) => s.id === id)).filter(Boolean);
      const box = $('win-stickers');
      box.textContent = '';
      box.innerHTML = found.map((s) => stickerArt(s.id, true)).join('');
      const text = document.createElement('span');
      text.textContent = `得到新贴纸：${found.map((s) => s.name).join('、')}`;
      box.appendChild(text);
      box.hidden = false;
      setTimeout(() => sfx('sticker'), 600);
    }
    if (freshLevel) {
      $('win-sub').textContent = `解锁了新关卡：${freshLevel.name}`;
      setTimeout(() => sfx('unlock'), 900);
    }
    renderHome();
  } catch (err) {
    // 记录失败不影响孩子继续玩
    console.warn('记录进度失败：', err);
    showToast('进度没能保存，但可以继续玩');
  }
}

function closeWin() {
  $('win-modal').hidden = true;
  clearConfetti();
}

// ───────────────────────── 家长面板 ─────────────────────────

let gateAnswer = 0;

function openParent() {
  $('parent-gate').hidden = false;
  $('parent-body').hidden = true;
  const a = 6 + Math.floor(Math.random() * 4); // 6~9
  const b = 6 + Math.floor(Math.random() * 4);
  gateAnswer = a * b;
  $('gate-question').textContent = `${a} × ${b} = ?`;
  $('gate-input').value = '';
  $('gate-error').hidden = true;
  $('parent-modal').hidden = false;
  setTimeout(() => $('gate-input').focus(), 60);
}

function tryGate() {
  const v = Number($('gate-input').value);
  if (v === gateAnswer) {
    $('parent-gate').hidden = true;
    $('parent-body').hidden = false;
    renderParent();
  } else {
    $('gate-error').hidden = false;
    $('gate-input').value = '';
    $('gate-input').focus();
  }
}

function renderParent() {
  const v = app.view;
  $('p-total-games').textContent = v.totalGames;
  $('p-total-stars').textContent = v.totalStars;
  $('p-today-games').textContent = v.todayGames;

  // 近 7 天
  const chart = $('p-days');
  chart.textContent = '';
  const max = Math.max(1, ...v.days.map((d) => d.games));
  v.days.forEach((d, idx) => {
    const col = document.createElement('div');
    col.className = 'day-col';
    const num = document.createElement('span');
    num.className = 'day-num';
    num.textContent = String(d.games);
    const bar = document.createElement('div');
    bar.className = `day-bar${d.games ? '' : ' zero'}`;
    bar.style.height = `${Math.max(4, Math.round((d.games / max) * 46))}px`;
    const label = document.createElement('span');
    label.className = 'day-label';
    label.textContent = idx === v.days.length - 1 ? '今天' : d.date.slice(5);
    col.append(num, bar, label);
    chart.appendChild(col);
  });

  // 各关表格
  const rows = $('p-level-rows');
  rows.textContent = '';
  for (const lv of v.levels) {
    const tr = document.createElement('tr');
    const cells = [
      `${lv.key} ${lv.name}`,
      String(lv.games),
      lv.games ? lv.avgStars.toFixed(1) : '—',
      lv.games ? formatSeconds(lv.avgSeconds) : '—',
      lv.games ? lv.avgHints.toFixed(1) : '—',
      lv.games ? lv.avgMistakes.toFixed(1) : '—',
    ];
    for (const text of cells) {
      const td = document.createElement('td');
      td.textContent = text;
      tr.appendChild(td);
    }
    rows.appendChild(tr);
  }

  $('p-diagnose').textContent = diagnose(v);

  $('set-nickname').value = v.profile.nickname;
  $('set-voice').checked = !!v.profile.voice;
  $('set-voice').disabled = !voiceSupported();
  $('set-sound').checked = v.profile.sound !== false;
  $('set-sound').disabled = !sfxSupported();
  $('set-unlock').value = String(v.forceUnlock || 0);
  $('reset-confirm').hidden = true;
}

/** 首页声音开关的图标状态 */
function renderSoundButton() {
  const on = soundEnabled();
  const btn = $('btn-sound');
  btn.querySelectorAll('.sound-wave').forEach((el) => {
    el.style.display = on ? '' : 'none';
  });
  btn.querySelectorAll('.sound-off').forEach((el) => {
    el.style.display = on ? 'none' : '';
  });
  btn.setAttribute('aria-pressed', String(on));
}

/** 给家长的一句话诊断：指出该在哪一关多陪陪 */
function diagnose(v) {
  if (!v.totalGames) return '还没有玩过。等她玩几局，这里会告诉你哪一关需要多陪一陪。';

  const played = v.levels.filter((l) => l.games > 0);
  const weakest = played
    .slice()
    .sort((a, b) => b.avgHints + b.avgMistakes - (a.avgHints + a.avgMistakes))[0];
  const current = played[played.length - 1];
  const nextLocked = v.levels.find((l) => !l.unlocked);

  const parts = [];
  parts.push(`目前在 ${current.key} ${current.name}，累计 ${v.totalGames} 局。`);
  if (weakest && weakest.games >= 2 && weakest.avgHints + weakest.avgMistakes > 1) {
    parts.push(
      `${weakest.key} 平均每局提示 ${weakest.avgHints.toFixed(1)} 次、错 ${weakest.avgMistakes.toFixed(1)} 次，` +
        '这一关值得多陪她做几局。',
    );
  } else {
    parts.push('整体很顺，可以让她自己往下闯。');
  }
  if (nextLocked) {
    const prev = v.levels.find((l) => l.id === nextLocked.id - 1);
    if (prev && prev.games >= nextLocked.needGames && prev.avgStars < nextLocked.needStars) {
      parts.push(
        `${prev.key} 已经做了 ${prev.games} 局，但平均只有 ${prev.avgStars.toFixed(1)} 星，` +
          `要到 ${nextLocked.needStars} 星才能解锁 ${nextLocked.key}。`,
      );
    }
  }
  return parts.join('');
}

async function saveSettingsFromPanel() {
  const patch = {
    nickname: $('set-nickname').value,
    voice: $('set-voice').checked,
    sound: $('set-sound').checked,
    forceUnlock: Number($('set-unlock').value),
  };
  try {
    const res = await saveSettings(patch);
    app.view = res.view;
    setVoiceEnabled(app.view.profile.voice);
    setSoundEnabled(app.view.profile.sound !== false);
    renderSoundButton();
    renderHome();
    $('save-toast').hidden = false;
    setTimeout(() => {
      $('save-toast').hidden = true;
    }, 1500);
  } catch (err) {
    showToast(`保存失败：${err.message}`);
  }
}

async function doReset() {
  try {
    const res = await resetAll();
    app.view = res.view;
    renderHome();
    renderParent();
    $('reset-confirm').hidden = true;
    showToast('进度已清空');
  } catch (err) {
    showToast(`清空失败：${err.message}`);
  }
}

// ───────────────────────── 事件绑定 ─────────────────────────

function bindEvents() {
  // 浏览器要求先有用户手势才能出声：第一次点击时解锁
  document.addEventListener('pointerdown', unlockAudio, { once: true });

  $('btn-sound').addEventListener('click', async () => {
    unlockAudio();
    const next = !soundEnabled();
    setSoundEnabled(next);
    renderSoundButton();
    if (next) sfx('tap');
    // 记住这个偏好
    try {
      const res = await saveSettings({ sound: next });
      app.view = res.view;
    } catch {
      /* 存不下也不影响本次使用 */
    }
  });

  $('btn-back').addEventListener('click', () => {
    showScreen('home');
    renderHome();
  });
  $('btn-speak').addEventListener('click', () => {
    const text = $('bubble').hidden ? $('teach-text').textContent : $('bubble-text').textContent;
    if (text) speak(text, { force: true });
    else showToast('没有可以读的内容');
  });
  $('btn-bubble-speak').addEventListener('click', () => speak($('bubble-text').textContent, { force: true }));
  $('btn-teach-ok').addEventListener('click', dismissTeach);

  $('btn-undo').addEventListener('click', undo);
  $('btn-erase').addEventListener('click', eraseCell);
  $('btn-notes').addEventListener('click', toggleNotes);
  $('btn-hint').addEventListener('click', onHint);

  $('btn-win-next').addEventListener('click', () => {
    closeWin();
    startLevel(app.level.id);
  });
  $('btn-win-home').addEventListener('click', () => {
    closeWin();
    showScreen('home');
    renderHome();
  });

  $('btn-parent').addEventListener('click', () => {
    setMascot('gate-mascot', 'think');
    openParent();
  });
  $('btn-parent-close').addEventListener('click', () => {
    $('parent-modal').hidden = true;
  });
  $('btn-gate-go').addEventListener('click', tryGate);
  $('gate-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter') tryGate();
  });
  $('btn-save-settings').addEventListener('click', saveSettingsFromPanel);
  $('btn-reset').addEventListener('click', () => {
    $('reset-confirm').hidden = false;
  });
  $('btn-reset-no').addEventListener('click', () => {
    $('reset-confirm').hidden = true;
  });
  $('btn-reset-yes').addEventListener('click', doReset);

  // 点遮罩关闭弹窗
  for (const id of ['parent-modal', 'win-modal']) {
    $(id).addEventListener('click', (e) => {
      if (e.target === $(id)) $(id).hidden = true;
    });
  }

  window.addEventListener('resize', updatePadColumns);
  window.addEventListener('orientationchange', updatePadColumns);

  // 键盘支持（电脑上游玩时用）
  document.addEventListener('keydown', (e) => {
    if (app.screen !== 'play' || !$('win-modal').hidden || !$('parent-modal').hidden) return;
    if (e.target && /INPUT|SELECT|TEXTAREA/.test(e.target.tagName)) return;

    if (/^[1-9]$/.test(e.key)) {
      const d = Number(e.key);
      if (d <= app.n) inputDigit(d);
    } else if (e.key === 'Backspace' || e.key === 'Delete' || e.key === '0') {
      eraseCell();
    } else if (e.key === 'z' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      undo();
    } else if (e.key === 'h' || e.key === 'H') {
      onHint();
    } else if (e.key === 'n' || e.key === 'N') {
      if (app.level.assist.notes) toggleNotes();
    } else if (e.key.startsWith('Arrow')) {
      moveSelection(e.key);
      e.preventDefault();
    }
  });
}

function moveSelection(key) {
  const n = app.n;
  let i = app.selected;
  if (i < 0) i = 0;
  else {
    const r = Math.floor(i / n);
    const c = i % n;
    if (key === 'ArrowUp') i = ((r + n - 1) % n) * n + c;
    else if (key === 'ArrowDown') i = ((r + 1) % n) * n + c;
    else if (key === 'ArrowLeft') i = r * n + ((c + n - 1) % n);
    else if (key === 'ArrowRight') i = r * n + ((c + 1) % n);
  }
  app.selected = i;
  renderBoard();
}

// ───────────────────────── 启动 ─────────────────────────

async function boot() {
  bindEvents();
  try {
    app.view = await fetchState();
  } catch (err) {
    console.warn('读取进度失败，使用离线模式：', err);
    app.view = fallbackView();
    showToast('连不上服务器，本次进度不会保存', 3000);
  }
  setVoiceEnabled(app.view.profile.voice);
  setSoundEnabled(app.view.profile.sound !== false);
  renderSoundButton();
  renderHome();
  showScreen('home');
}

boot();
