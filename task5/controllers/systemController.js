// Системные контроллеры: метрики, кэш, health.
const metrics = require('../services/metrics');
const cache = require('../services/cache');
const { getDb } = require('../config/db');

module.exports = {
  metrics: async (ctx) => { ctx.body = metrics.snapshot(cache.snapshot()); },
  cacheStats: async (ctx) => { ctx.body = cache.snapshot(); },
  health: async (ctx) => {
    await getDb().command({ ping: 1 });
    ctx.body = { status: 'ok', db: 'connected', uptimeSec: Math.round(process.uptime()) };
  },
};
