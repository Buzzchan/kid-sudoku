// 朗读：用浏览器自带的语音合成，不依赖任何后端服务。
// iPad Safari 支持 zh-CN 语音；不支持时静默降级，不影响游戏。

let enabled = true;
let voices = [];

function loadVoices() {
  if (!('speechSynthesis' in window)) return;
  voices = window.speechSynthesis.getVoices() || [];
}

if ('speechSynthesis' in window) {
  loadVoices();
  window.speechSynthesis.addEventListener?.('voiceschanged', loadVoices);
}

export function setVoiceEnabled(on) {
  enabled = !!on;
  if (!enabled) stopSpeaking();
}

export function voiceEnabled() {
  return enabled;
}

export function isSupported() {
  return 'speechSynthesis' in window;
}

function pickVoice() {
  if (!voices.length) loadVoices();
  const zh = voices.filter((v) => /^(zh|cmn)/i.test(v.lang));
  if (!zh.length) return null;
  // 优先挑本地合成（iPad 上更稳、延迟低），其次普通话
  return (
    zh.find((v) => v.localService && /CN/i.test(v.lang)) ||
    zh.find((v) => v.localService) ||
    zh.find((v) => /CN/i.test(v.lang)) ||
    zh[0]
  );
}

export function stopSpeaking() {
  if (isSupported()) window.speechSynthesis.cancel();
}

/**
 * 念一句话。
 * @param {string} text
 * @param {object} opts { force: 即使关了朗读也念（家长面板不用） }
 */
export function speak(text, opts = {}) {
  if (!isSupported()) return false;
  if (!enabled && !opts.force) return false;
  if (!text) return false;
  try {
    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    const v = pickVoice();
    if (v) u.voice = v;
    u.lang = 'zh-CN';
    u.rate = 0.92; // 慢一点，一年级听得清
    u.pitch = 1.05;
    window.speechSynthesis.speak(u);
    return true;
  } catch {
    return false;
  }
}
