// Обработчик Change Stream: уведомления в WebSocket при изменении коллекции.
const logger = require('../services/logger');

function startChangeStream(db, broadcast) {
  const stream = db.collection('students').watch([], { fullDocument: 'updateLookup' });

  stream.on('change', (change) => {
    const doc = change.fullDocument || {};
    logger.info(`[CHANGE] ${change.operationType}: ${JSON.stringify({ _id: String(change.documentKey._id), name: doc.name })}`);
    broadcast({
      type: 'change',
      operationType: change.operationType,
      documentKey: change.documentKey,
      fullDocument: change.fullDocument,
      updateDescription: change.updateDescription,
    });
  });

  stream.on('error', (e) => logger.error(`Change Stream: ${e.message}`));
  return stream;
}

module.exports = { startChangeStream };
