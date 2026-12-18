// WebSocket-уведомления о изменениях пользователей.
const { WebSocketServer, WebSocket } = require('ws');
const config = require('../../../config');
const logger = require('../services/logger');

let wss = null;

function startWs() {
  wss = new WebSocketServer({ port: config.wsPort });
  wss.on('connection', (socket) => {
    socket.send(JSON.stringify({ type: 'hello', message: 'WebSocket подключен', group: config.group }));
  });
  logger.info(`WebSocket на порту ${config.wsPort}`);
}

function broadcast(payload) {
  if (!wss) return;
  const data = JSON.stringify(payload);
  for (const c of wss.clients) if (c.readyState === WebSocket.OPEN) c.send(data);
}

function stopWs() {
  return new Promise((r) => (wss ? wss.close(r) : r()));
}

module.exports = { startWs, broadcast, stopWs };
