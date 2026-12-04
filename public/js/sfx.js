// 音效：用 WebAudio 实时合成，不需要任何音频文件。
// 首次用户手势后才能发声（浏览器策略），失败时静默降级。

let ctx = null;
let enabled = true;
let master = null;

function ensureCtx() {
  if (ctx) return ctx;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return null;
  try {
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.22;
    master.connect(ctx.destination);
  } catch {
    ctx = null;
  }
  return ctx;
}

/** 必须在用户手势里调用一次，解锁音频 */
export function unlockAudio() {
  const c = ensureCtx();
  if (c && c.state === 'suspended') c.resume().catch(() => {});
}

export function setSoundEnabled(on) {
  enabled = !!on;
}

export function soundEnabled() {
  return enabled;
}

export function isSupported() {
  return !!(window.AudioContext || window.webkitAudioContext);
}

/** 单个音：type 波形，freq 频率，start 起始偏移，dur 时长，vol 音量 */
function tone(freq, start, dur, type = 'sine', vol = 1) {
  const c = ensureCtx();
  if (!c) return;
  const t0 = c.currentTime + start;
  const osc = c.createOscillator();
  const g = c.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  // 快速起音 + 指数衰减，避免爆音
  g.gain.setValueAtTime(0.0001, t0);
  g.gain.exponentialRampToValueAtTime(vol, t0 + 0.012);
  g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.02);
}

const SOUNDS = {
  // 点格子 / 点按钮：很轻的一声
  tap: () => tone(520, 0, 0.06, 'sine', 0.5),
  // 填对：上行两个音
  correct: () => {
    tone(660, 0, 0.09, 'triangle', 0.9);
    tone(990, 0.07, 0.14, 'triangle', 0.9);
  },
  // 填错：低而软的一声，不刺耳
  wrong: () => {
    tone(240, 0, 0.12, 'sine', 0.8);
    tone(200, 0.1, 0.16, 'sine', 0.7);
  },
  // 擦掉 / 撤销
  erase: () => tone(380, 0, 0.07, 'sine', 0.5),
  // 提示
  hint: () => {
    tone(784, 0, 0.08, 'sine', 0.6);
    tone(1047, 0.08, 0.12, 'sine', 0.6);
  },
  // 过关：一串上行琶音
  win: () => {
    [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.22, 'triangle', 0.9));
    tone(1319, 0.46, 0.4, 'triangle', 0.8);
  },
  // 得到贴纸
  sticker: () => {
    [880, 1175, 1568].forEach((f, i) => tone(f, i * 0.08, 0.18, 'sine', 0.8));
  },
  // 解锁新关卡
  unlock: () => {
    [392, 523, 659, 784].forEach((f, i) => tone(f, i * 0.09, 0.2, 'square', 0.45));
  },
};

export function play(name) {
  if (!enabled) return false;
  const fn = SOUNDS[name];
  if (!fn) return false;
  const c = ensureCtx();
  if (!c) return false;
  if (c.state === 'suspended') c.resume().catch(() => {});
  try {
    fn();
    return true;
  } catch {
    return false;
  }
}
