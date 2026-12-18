const Router = require('@koa/router');
const students = require('../controllers/studentController');
const groups = require('../controllers/groupController');
const system = require('../controllers/systemController');

const router = new Router({ prefix: '/api' });

// статические пути (stats, batch) - ДО /:id
router.get('/students/stats', students.stats);
router.post('/students/batch', students.batch);
router.get('/students', students.list);
router.post('/students', students.create);
router.get('/students/:id', students.get);
router.put('/students/:id', students.update);
router.delete('/students/:id', students.remove);

router.get('/groups', groups.list);
router.post('/groups', groups.create);
router.get('/groups/:id/students', groups.students);

router.get('/cache/stats', system.cacheStats);
router.get('/metrics', system.metrics);

module.exports = router;
