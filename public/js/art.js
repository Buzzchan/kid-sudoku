// 美术资源：吉祥物、贴纸、棋盘缩略图。全部是内联 SVG，零图片文件。
// 配色统一走 theme 里的数字色与主色，和界面是一套语言。

/** 吉祥物「小咕」——一只猫头鹰。mood: normal | happy | wow | think */
export function owl(mood = 'normal') {
  const ink = '#2C2C2A';
  const body = '#F0902A';
  const bodyDeep = '#C96F12';
  const face = '#FFD9A0';
  const belly = '#FFEBCB';

  let eyes = '';
  if (mood === 'happy') {
    // 眯眼笑：两道弧线
    eyes = `
      <path d="M36 58 Q46 47 56 58" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>
      <path d="M64 58 Q74 47 84 58" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`;
  } else if (mood === 'wow') {
    // 惊讶：眼睛睁大、瞳孔缩小
    eyes = `
      <circle cx="46" cy="56" r="16" fill="#fff"/>
      <circle cx="74" cy="56" r="16" fill="#fff"/>
      <circle cx="46" cy="56" r="5" fill="${ink}"/>
      <circle cx="74" cy="56" r="5" fill="${ink}"/>`;
  } else if (mood === 'think') {
    // 歪头想：一只眼闭着，瞳孔往上看
    eyes = `
      <circle cx="46" cy="56" r="14" fill="#fff"/>
      <circle cx="44" cy="50" r="6" fill="${ink}"/>
      <path d="M64 58 Q74 50 84 58" fill="none" stroke="${ink}" stroke-width="5" stroke-linecap="round"/>`;
  } else {
    eyes = `
      <circle cx="46" cy="56" r="14" fill="#fff"/>
      <circle cx="74" cy="56" r="14" fill="#fff"/>
      <circle cx="47" cy="57" r="6.5" fill="${ink}"/>
      <circle cx="75" cy="57" r="6.5" fill="${ink}"/>
      <circle cx="49" cy="54" r="2" fill="#fff"/>
      <circle cx="77" cy="54" r="2" fill="#fff"/>`;
  }

  const beakOpen = mood === 'wow' || mood === 'happy';

  return `<svg viewBox="0 0 120 120" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
  <ellipse cx="60" cy="112" rx="34" ry="5" fill="#000" opacity=".08"/>
  <path d="M30 34 L38 12 L52 30 Z" fill="${bodyDeep}"/>
  <path d="M90 34 L82 12 L68 30 Z" fill="${bodyDeep}"/>
  <ellipse cx="20" cy="72" rx="9" ry="18" fill="${bodyDeep}"/>
  <ellipse cx="100" cy="72" rx="9" ry="18" fill="${bodyDeep}"/>
  <ellipse cx="60" cy="66" rx="42" ry="45" fill="${body}"/>
  <ellipse cx="60" cy="58" rx="35" ry="27" fill="${face}"/>
  ${eyes}
  <path d="M54 68 L66 68 L60 ${beakOpen ? 80 : 76} Z" fill="${bodyDeep}"/>
  <ellipse cx="60" cy="94" rx="22" ry="15" fill="${belly}"/>
  <path d="M50 92 Q55 97 60 92 M60 92 Q65 97 70 92" fill="none" stroke="${body}" stroke-width="2.5" stroke-linecap="round" opacity=".55"/>
  <rect x="42" y="106" width="14" height="8" rx="4" fill="${bodyDeep}"/>
  <rect x="64" y="106" width="14" height="8" rx="4" fill="${bodyDeep}"/>
</svg>`;
}

const STICKER_ART = {
  star: `<path d="M32 6 L40 24 L60 26 L45 39 L49 59 L32 49 L15 59 L19 39 L4 26 L24 24 Z" fill="#F5B301" stroke="#C98F00" stroke-width="2" stroke-linejoin="round"/>`,
  rocket: `<path d="M32 4 C44 14 46 32 42 44 L22 44 C18 32 20 14 32 4 Z" fill="#fff" stroke="#2C2C2A" stroke-width="2"/><circle cx="32" cy="26" r="7" fill="#5BB8F0" stroke="#2C2C2A" stroke-width="2"/><path d="M22 44 L12 56 L24 52 Z" fill="#E24B4A"/><path d="M42 44 L52 56 L40 52 Z" fill="#E24B4A"/><path d="M26 46 L32 60 L38 46 Z" fill="#F0902A"/>`,
  fish: `<ellipse cx="28" cy="32" rx="20" ry="14" fill="#5BB8F0" stroke="#2C2C2A" stroke-width="2"/><path d="M46 32 L60 20 L60 44 Z" fill="#378ADD" stroke="#2C2C2A" stroke-width="2" stroke-linejoin="round"/><circle cx="18" cy="28" r="3.5" fill="#2C2C2A"/><path d="M26 36 Q30 40 34 36" fill="none" stroke="#2C2C2A" stroke-width="2" stroke-linecap="round"/>`,
  sun: `<circle cx="32" cy="32" r="14" fill="#F5B301" stroke="#C98F00" stroke-width="2"/><g stroke="#F5B301" stroke-width="4" stroke-linecap="round"><path d="M32 6 V12"/><path d="M32 52 V58"/><path d="M6 32 H12"/><path d="M52 32 H58"/><path d="M13 13 L17 17"/><path d="M47 47 L51 51"/><path d="M51 13 L47 17"/><path d="M17 47 L13 51"/></g>`,
  moon: `<path d="M42 8 A24 24 0 1 0 56 40 A19 19 0 0 1 42 8 Z" fill="#F5D76E" stroke="#C98F00" stroke-width="2" stroke-linejoin="round"/><circle cx="44" cy="20" r="2.5" fill="#C98F00"/><circle cx="50" cy="30" r="1.8" fill="#C98F00"/>`,
  flower: `<g fill="#ED93B1" stroke="#D4537E" stroke-width="2"><circle cx="32" cy="16" r="10"/><circle cx="47" cy="27" r="10"/><circle cx="41" cy="45" r="10"/><circle cx="23" cy="45" r="10"/><circle cx="17" cy="27" r="10"/></g><circle cx="32" cy="32" r="9" fill="#F5B301" stroke="#C98F00" stroke-width="2"/>`,
  boat: `<path d="M8 40 H56 L48 54 H16 Z" fill="#E24B4A" stroke="#2C2C2A" stroke-width="2" stroke-linejoin="round"/><path d="M32 8 V40" stroke="#2C2C2A" stroke-width="3" stroke-linecap="round"/><path d="M34 10 L52 34 H34 Z" fill="#fff" stroke="#2C2C2A" stroke-width="2" stroke-linejoin="round"/><path d="M30 16 L14 34 H30 Z" fill="#5BB8F0" stroke="#2C2C2A" stroke-width="2" stroke-linejoin="round"/>`,
  heart: `<path d="M32 56 C10 40 6 26 14 16 C22 8 30 14 32 22 C34 14 42 8 50 16 C58 26 54 40 32 56 Z" fill="#E24B4A" stroke="#A32D2D" stroke-width="2" stroke-linejoin="round"/><path d="M20 22 Q22 16 28 18" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".7"/>`,
  crown: `<path d="M8 46 L6 20 L20 32 L32 14 L44 32 L58 20 L56 46 Z" fill="#F5B301" stroke="#C98F00" stroke-width="2" stroke-linejoin="round"/><rect x="8" y="46" width="48" height="8" rx="3" fill="#F0902A" stroke="#C96F12" stroke-width="2"/><circle cx="32" cy="34" r="4" fill="#E24B4A"/><circle cx="18" cy="38" r="3" fill="#5BB8F0"/><circle cx="46" cy="38" r="3" fill="#5BB8F0"/>`,
  trophy: `<path d="M16 8 H48 V24 C48 36 40 42 32 42 C24 42 16 36 16 24 Z" fill="#F5B301" stroke="#C98F00" stroke-width="2" stroke-linejoin="round"/><path d="M16 12 H6 C6 22 10 26 16 26" fill="none" stroke="#C98F00" stroke-width="3" stroke-linecap="round"/><path d="M48 12 H58 C58 22 54 26 48 26" fill="none" stroke="#C98F00" stroke-width="3" stroke-linecap="round"/><rect x="28" y="42" width="8" height="10" fill="#C98F00"/><rect x="18" y="52" width="28" height="7" rx="3" fill="#F0902A" stroke="#C96F12" stroke-width="2"/>`,
};

/** 贴纸插画。id 对应 levels.js 里 STICKERS 的 id
 *  没解锁的也保留颜色（只是淡一点），让孩子看得见"集齐了能有什么" */
export function sticker(id, owned = true) {
  const art = STICKER_ART[id];
  if (!art) return '';
  const style = owned ? '' : ' style="filter:saturate(.45);opacity:.62"';
  return `<svg viewBox="0 0 64 64" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"${style}>${art}</svg>`;
}

/** 棋盘缩略图：一眼看出这关是几乘几 */
export function miniBoard(n, bh, bw) {
  const size = 100;
  const c = size / n;
  let lines = '';
  for (let i = 1; i < n; i++) {
    const isBoxCol = i % bw === 0;
    const isBoxRow = i % bh === 0;
    lines += `<line x1="${i * c}" y1="0" x2="${i * c}" y2="${size}" stroke="${isBoxCol ? '#2C2C2A' : '#D8CFB8'}" stroke-width="${isBoxCol ? 4 : 1.5}"/>`;
    lines += `<line x1="0" y1="${i * c}" x2="${size}" y2="${i * c}" stroke="${isBoxRow ? '#2C2C2A' : '#D8CFB8'}" stroke-width="${isBoxRow ? 4 : 1.5}"/>`;
  }
  return `<svg viewBox="-3 -3 106 106" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
    <rect x="0" y="0" width="${size}" height="${size}" rx="6" fill="#fff"/>
    ${lines}
    <rect x="0" y="0" width="${size}" height="${size}" rx="6" fill="none" stroke="#2C2C2A" stroke-width="4"/>
  </svg>`;
}

/** 五角星（过关、卡片上的小星星） */
export function starSvg(filled) {
  const fill = filled ? '#F5B301' : '#E6DFCC';
  const stroke = filled ? '#C98F00' : '#D8CFB8';
  return `<svg viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><path d="M12 2.5 L14.9 9 L22 9.6 L16.6 14.2 L18.2 21.2 L12 17.5 L5.8 21.2 L7.4 14.2 L2 9.6 L9.1 9 Z" fill="${fill}" stroke="${stroke}" stroke-width="1.4" stroke-linejoin="round"/></svg>`;
}

/** 喇叭图标（朗读） */
export const ICON_SPEAKER = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 5L6 9H2v6h4l5 4V5z"/><path d="M15.54 8.46a5 5 0 0 1 0 7.07"/></svg>`;
