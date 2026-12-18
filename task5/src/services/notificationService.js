// Уведомления: имитация email + рассылка в WebSocket.
const logger = require('./logger');
const { broadcast } = require('../ws');

module.exports = {
  userChanged(action, user) {
    logger.info(`[EMAIL] Уведомление отправлено: ${user.email || user.name} (${action})`);
    broadcast({ type: 'user', action, user: { _id: user._id, name: user.name, email: user.email } });
  },
};
