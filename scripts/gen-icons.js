// 生成 PWA 图标（PNG）。纯 Node 实现，不依赖任何第三方库。
// 用法：node scripts/gen-icons.js
import { deflateSync } from 'node:zlib';
import { writeFile, mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(__dirname, '..', 'public', 'icons');

// ── 极简 PNG 编码器 ──
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) {
    const rowStart = y * (width * 4 + 1);
    raw[rowStart] = 0; // filter: none
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ── 绘制 ──
const hex = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];

/** 圆角矩形的有符号距离（内部为负） */
function sdRoundRect(px, py, cx, cy, hw, hh, r) {
  const qx = Math.abs(px - cx) - hw + r;
  const qy = Math.abs(py - cy) - hh + r;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qy, 0));
  const inside = Math.min(Math.max(qx, qy), 0);
  return out + inside - r;
}

/**
 * 图标：奶油色圆角底 + 2×2 彩色小格（数独的最小形态）
 */
function drawIcon(size) {
  const buf = Buffer.alloc(size * size * 4);
  const bg = hex('#FFF8E7');
  const ink = hex('#2C2C2A');
  const cells = [hex('#E24B4A'), hex('#378ADD'), hex('#2E9E4F'), hex('#F0902A')];

  const SS = 3; // 超采样抗锯齿
  const radius = size * 0.22;
  const boardHalf = size * 0.34;
  const gap = size * 0.035;
  const cellHalf = (boardHalf - gap) / 2;
  const boardR = size * 0.06;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const px = x + (sx + 0.5) / SS;
          const py = y + (sy + 0.5) / SS;
          const cx = size / 2;
          const cy = size / 2;

          // 底：圆角方形
          const dBg = sdRoundRect(px, py, cx, cy, size / 2, size / 2, radius);
          if (dBg > 0) continue;

          let c = bg;
          // 棋盘底板（深色描边）
          const dBoard = sdRoundRect(px, py, cx, cy, boardHalf + size * 0.02, boardHalf + size * 0.02, boardR);
          if (dBoard <= 0) {
            c = ink;
            // 四个彩色格
            for (let i = 0; i < 4; i++) {
              const ox = i % 2 === 0 ? -1 : 1;
              const oy = i < 2 ? -1 : 1;
              const ccx = cx + ox * (cellHalf + gap / 2);
              const ccy = cy + oy * (cellHalf + gap / 2);
              if (sdRoundRect(px, py, ccx, ccy, cellHalf, cellHalf, size * 0.03) <= 0) {
                c = cells[i];
                break;
              }
            }
          }
          r += c[0];
          g += c[1];
          b += c[2];
          a += 255;
        }
      }
      const n = SS * SS;
      const o = (y * size + x) * 4;
      if (a === 0) {
        buf[o] = buf[o + 1] = buf[o + 2] = buf[o + 3] = 0;
      } else {
        const covered = a / 255;
        buf[o] = Math.round(r / covered);
        buf[o + 1] = Math.round(g / covered);
        buf[o + 2] = Math.round(b / covered);
        buf[o + 3] = Math.round(a / n);
      }
    }
  }
  return encodePng(size, size, buf);
}

await mkdir(OUT, { recursive: true });
for (const size of [180, 192, 512]) {
  const file = path.join(OUT, `icon-${size}.png`);
  await writeFile(file, drawIcon(size));
  console.log(`生成 ${path.relative(process.cwd(), file)}`);
}
