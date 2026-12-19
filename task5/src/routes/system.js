// Системные маршруты: health, readiness, metrics, cache stats.
const Router = require('@koa/router');
const metrics = require('../services/metrics');
const cache = require('../services/cache');
const swaggerSpec = require('../docs/swagger');

const router = new Router();

// OpenAPI-спецификация для Swagger UI
router.get('/api-docs.json', (ctx) => { ctx.body = swaggerSpec; });

/**
 * @swagger
 * /health:
 *   get:
 *     summary: Проверка живости сервиса
 *     tags: [System]
 *     responses:
 *       200: { description: OK }
 */
router.get('/health', async (ctx) => {
  await ctx.db.command({ ping: 1 });
  ctx.body = { status: 'ok', db: 'connected', uptimeSec: Math.round(process.uptime()) };
});

/**
 * @swagger
 * /ready:
 *   get:
 *     summary: Готовность принимать трафик
 *     tags: [System]
 *     responses:
 *       200: { description: Ready }
 *       503: { description: Not ready }
 */
router.get('/ready', async (ctx) => {
  try {
    await ctx.db.command({ ping: 1 });
    ctx.body = { ready: true };
  } catch (e) {
    ctx.status = 503;
    ctx.body = { ready: false, error: e.message };
  }
});

/**
 * @swagger
 * /metrics:
 *   get:
 *     summary: Prometheus-метрики
 *     tags: [System]
 *     responses:
 *       200: { description: Metrics in Prometheus text format }
 */
router.get('/metrics', (ctx) => {
  ctx.type = 'text/plain';
  ctx.body = metrics.prometheus();
});

router.get('/metrics/json', (ctx) => { ctx.body = metrics.snapshot(); });
router.get('/cache/stats', (ctx) => { ctx.body = cache.snapshot(); });

module.exports = router;
