// Интеграционные тесты API через supertest + mongodb-memory-server.
// Запуск с реальной БД: RUN_MONGO_TESTS=1 npx jest tests/integration
const request = require('supertest');

let app;
let db;
let client;
let mongod;
let available = false;

beforeAll(async () => {
  if (process.env.RUN_MONGO_TESTS !== '1') {
    console.warn('[SKIP] RUN_MONGO_TESTS!=1: интеграционные тесты требуют MongoDB (mongodb-memory-server)');
    return;
  }
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const { MongoClient } = require('mongodb');
  mongod = await MongoMemoryServer.create();
  client = new MongoClient(mongod.getUri());
  await client.connect();
  db = client.db('test_lab24');
  const { createApp } = require('../../src/app');
  app = createApp(db);
  await require('../../src/models/user').ensureIndexes(db);
  available = true;
}, 60000);

afterAll(async () => {
  if (client) await client.close();
  if (mongod) await mongod.stop();
});

const t = (name, fn) => test(name, async () => {
  if (!available) return; // честный пропуск без скачивания бинарника
  await fn();
});

t('GET /health -> ok', async () => {
  const res = await request(app.callback()).get('/health');
  expect(res.status).toBe(200);
  expect(res.body.db).toBe('connected');
});

t('все ответы содержат X-Group', async () => {
  const res = await request(app.callback()).get('/api/users');
  // HTTP-заголовки только ASCII, поэтому кириллица передаётся в percent-encoding
  expect(res.headers['x-group']).toBe(encodeURIComponent('ББМО-01-23'));
});

t('POST /api/users без токена -> 401', async () => {
  const res = await request(app.callback()).post('/api/users').send({ name: 'Иван', email: 'i@example.com', group_name: 'ББМО-01-23' });
  expect(res.status).toBe(401);
});

t('регистрация, вход и создание пользователя', async () => {
  const reg = await request(app.callback()).post('/api/auth/register')
    .send({ name: 'Иван', email: 'ivan@example.com', password: 'secret123' });
  expect(reg.status).toBe(201);
  const login = await request(app.callback()).post('/api/auth/login')
    .send({ email: 'ivan@example.com', password: 'secret123' });
  expect(login.status).toBe(200);
  const res = await request(app.callback()).post('/api/users')
    .set('Authorization', `Bearer ${login.body.accessToken}`)
    .send({ name: 'Петр', email: 'petr@example.com', group_name: 'ББМО-01-23', age: 20 });
  expect(res.status).toBe(201);
});

t('валидация -> 400, дубликат -> 409, не найдено -> 404', async () => {
  const bad = await request(app.callback()).post('/api/auth/register').send({ name: 'X', email: 'bad', password: '1' });
  expect(bad.status).toBe(400);
  const dup = await request(app.callback()).post('/api/auth/register').send({ name: 'Иван', email: 'ivan@example.com', password: 'secret123' });
  expect(dup.status).toBe(409);
  const nf = await request(app.callback()).get('/api/users/507f1f77bcf86cd799439011');
  expect(nf.status).toBe(404);
});
