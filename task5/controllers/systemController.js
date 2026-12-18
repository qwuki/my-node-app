const cache = require('../services/cache');
const { snapshot } = require('../services/metrics');

module.exports = {
  cacheStats: async (ctx) => { ctx.body = cache.stats(); },
  metrics: async (ctx) => { ctx.body = snapshot(); },
};
