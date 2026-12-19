// WebSocket-клиент для демонстрации уведомлений:
// node task5/scripts/ws-client.js ws://localhost:3001 "<команда, которая вызовет изменение>"
const WebSocket = require('ws');
const { execSync } = require('child_process');

const url = process.argv[2] || 'ws://localhost:3001';
const trigger = process.argv[3];
const out = [];
const ws = new WebSocket(url);

ws.on('open', () => {
  out.push('[WS] Подключен');
  if (trigger) setTimeout(() => { try { execSync(trigger, { stdio: 'ignore', shell: 'cmd.exe' }); } catch { /* ошибки не важны */ } }, 400);
  setTimeout(() => ws.close(), 2200);
});

ws.on('message', (m) => {
  const e = JSON.parse(m.toString());
  if (e.type === 'hello') out.push(`[WS] ${e.message}`);
  else out.push(`[WS] ${e.type} ${e.action}: ${JSON.stringify(e.user)}`);
});

ws.on('close', () => { console.log(out.join('\n')); process.exit(0); });
ws.on('error', (e) => { out.push('[WS] ошибка: ' + e.message); });
