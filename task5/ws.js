// WebSocket-сервер для уведомлений о изменениях в реальном времени.
const { WebSocketServer, WebSocket } = require('ws');
const config = require('./config');
const logger = require('./services/logger');

let wss = null;

function startWs() {
  wss = new WebSocketServer({ port: config.wsPort });
  wss.on('connection', (socket) => {
    socket.send(JSON.stringify({ type: 'hello', message: 'WebSocket подключен', group: config.group }));
  });
  logger.info(`WebSocket на порту ${config.wsPort}`);
  return wss;
}

function broadcast(payload) {
  if (!wss) return;
  const data = JSON.stringify(payload);
  for (const client of wss.clients) {
    if (client.readyState === WebSocket.OPEN) client.send(data);
  }
}

function stopWs() {
  return new Promise((resolve) => (wss ? wss.close(resolve) : resolve()));
}

module.exports = { startWs, broadcast, stopWs };
