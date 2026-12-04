// HTTP 服务：托管前端静态文件 + /api 进度接口。零依赖（只用 node 内置模块）。
//
// 启动：node server.js
// 环境变量：
//   PORT      监听端口，默认 8080
//   DATA_DIR  进度文件所在目录，默认 ./data（Docker 里挂载卷到 /data）

import http from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadState, buildView, recordGame, updateSettings, resetProgress } from './src/store.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 8080);
const PUBLIC_DIR = path.join(__dirname, 'public');
const SRC_DIR = path.join(__dirname, 'src');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.txt': 'text/plain; charset=utf-8',
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

/** 读请求体，带大小上限防止内存被打爆 */
function readBody(req, limit = 64 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new Error('请求体过大'));
        req.destroy();
        return;
      }
      chunks.push(c);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('JSON 解析失败'));
      }
    });
    req.on('error', reject);
  });
}

/** 安全地把 URL 路径映射到磁盘文件，阻止目录穿越 */
function safeJoin(base, urlPath) {
  const decoded = decodeURIComponent(urlPath);
  const target = path.normalize(path.join(base, decoded));
  if (!target.startsWith(base)) return null;
  return target;
}

async function serveStatic(res, baseDir, urlPath, cacheable) {
  const filePath = safeJoin(baseDir, urlPath);
  if (!filePath) {
    res.writeHead(403);
    res.end('Forbidden');
    return;
  }
  try {
    const info = await stat(filePath);
    if (info.isDirectory()) {
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    const body = await readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Cache-Control': cacheable ? 'public, max-age=86400' : 'no-cache',
    });
    res.end(body);
  } catch {
    res.writeHead(404);
    res.end('Not found');
  }
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = url.pathname;

    // ── API ──
    if (pathname === '/api/state' && req.method === 'GET') {
      return sendJson(res, 200, buildView());
    }

    if (pathname === '/api/game' && req.method === 'POST') {
      const body = await readBody(req);
      if (!body.levelKey) return sendJson(res, 400, { error: '缺少 levelKey' });
      const result = await recordGame(body);
      return sendJson(res, 200, { ...result, view: buildView() });
    }

    if (pathname === '/api/settings' && req.method === 'POST') {
      const body = await readBody(req);
      await updateSettings(body);
      return sendJson(res, 200, { view: buildView() });
    }

    if (pathname === '/api/reset' && req.method === 'POST') {
      const body = await readBody(req);
      if (body.confirm !== 'RESET') return sendJson(res, 400, { error: '需要确认' });
      await resetProgress();
      return sendJson(res, 200, { view: buildView() });
    }

    if (pathname.startsWith('/api/')) {
      return sendJson(res, 404, { error: '未知接口' });
    }

    // ── 引擎模块：前端直接 import /src/*.js ──
    if (pathname.startsWith('/src/')) {
      return serveStatic(res, SRC_DIR, pathname.slice(4), false);
    }

    // ── 静态文件 ──
    const rel = pathname === '/' ? '/index.html' : pathname;
    return serveStatic(res, PUBLIC_DIR, rel, false);
  } catch (err) {
    console.error('[server]', err);
    if (!res.headersSent) sendJson(res, 500, { error: '服务器内部错误' });
    else res.end();
  }
});

await loadState();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[kid-sudoku] 已启动  http://0.0.0.0:${PORT}`);
  console.log(`[kid-sudoku] 数据目录 ${process.env.DATA_DIR || path.join(__dirname, 'data')}`);
});
