// E2E-тест полного цикла авторизации (нужна реальная MongoDB).
// Запуск: RUN_MONGO_TESTS=1 npx jest tests/e2e
const request = require('supertest');

let app;
let client;
let mongod;
let available = false;

beforeAll(async () => {
  if (process.env.RUN_MONGO_TESTS !== '1') {
    console.warn('[SKIP] RUN_MONGO_TESTS!=1: E2E-тесты требуют MongoDB');
    return;
  }
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const { MongoClient } = require('mongodb');
  mongod = await MongoMemoryServer.create();
  client = new MongoClient(mongod.getUri());
  await client.connect();
  const db = client.db('test_e2e');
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
  if (!available) return;
  await fn();
});

t('register -> login -> refresh -> logout -> refresh 401', async () => {
  const api = request(app.callback());
  const reg = await api.post('/api/auth/register').send({ name: 'Анна', email: 'anna@example.com', password: 'secret123' });
  expect(reg.status).toBe(201);
  expect(reg.body.accessToken).toBeTruthy();

  const login = await api.post('/api/auth/login').send({ email: 'anna@example.com', password: 'secret123' });
  expect(login.status).toBe(200);
  const { refreshToken } = login.body;

  const refreshed = await api.post('/api/auth/refresh').send({ refreshToken });
  expect(refreshed.status).toBe(200);
  expect(refreshed.body.accessToken).toBeTruthy();

  await api.post('/api/auth/logout').send({ refreshToken: refreshed.body.refreshToken });
  const afterLogout = await api.post('/api/auth/refresh').send({ refreshToken: refreshed.body.refreshToken });
  expect(afterLogout.status).toBe(401);
});

t('неверный пароль -> 401 без деталей', async () => {
  const res = await request(app.callback()).post('/api/auth/login').send({ email: 'anna@example.com', password: 'wrong' });
  expect(res.status).toBe(401);
  expect(res.body.error).toBe('Invalid credentials');
});
