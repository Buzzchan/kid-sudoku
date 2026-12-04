// 与后端通信：进度、设置。失败时不阻塞游戏（本地照常能玩）。

async function request(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json' },
    ...options,
  });
  if (!res.ok) {
    let msg = `请求失败（${res.status}）`;
    try {
      const body = await res.json();
      if (body && body.error) msg = body.error;
    } catch {
      /* 忽略 */
    }
    throw new Error(msg);
  }
  return res.json();
}

export function fetchState() {
  return request('/api/state');
}

/** 记录一局完成，返回 { game, newStickers, view } */
export function submitGame(entry) {
  return request('/api/game', { method: 'POST', body: JSON.stringify(entry) });
}

export function saveSettings(patch) {
  return request('/api/settings', { method: 'POST', body: JSON.stringify(patch) });
}

export function resetAll() {
  return request('/api/reset', { method: 'POST', body: JSON.stringify({ confirm: 'RESET' }) });
}
