// Подключение к MongoDB: один клиент на всё приложение.
const { MongoClient } = require('mongodb');
const config = require('./index');

let client = null;
let db = null;

async function connect() {
  if (db) return db;
  client = new MongoClient(config.mongoUri, { maxPoolSize: 10 });
  await client.connect();
  db = client.db(config.dbName);
  await db.command({ ping: 1 }); // проверка соединения
  return db;
}

async function getDb() {
  if (!db) throw new Error('MongoDB не подключена: сначала вызовите connect()');
  return db;
}

function getClient() {
  if (!client) throw new Error('MongoDB не подключена: сначала вызовите connect()');
  return client;
}

async function close() {
  if (client) await client.close();
  client = null;
  db = null;
}

module.exports = { connect, getDb, getClient, close };
