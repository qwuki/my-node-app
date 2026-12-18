// Маршруты REST API.
const Router = require('@koa/router');
const students = require('../controllers/studentController');
const system = require('../controllers/systemController');

const router = new Router({ prefix: '/api' });

// статические пути ДО /:id
router.get('/students/stats', students.stats);
router.get('/students/search', students.search);
router.post('/students/batch', students.batch);
router.get('/students', students.list);
router.post('/students', students.create);
router.get('/students/:id', students.get);
router.put('/students/:id', students.update);
router.delete('/students/:id', students.remove);

router.get('/metrics', system.metrics);
router.get('/cache/stats', system.cacheStats);
router.get('/health', system.health);

module.exports = router;
