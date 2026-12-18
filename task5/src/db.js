// Подключение к MongoDB (один клиент на приложение).
const { MongoClient } = require('mongodb');
const config = require('../../config');

let client = null;
let db = null;

async function connect() {
  if (db) return db;
  client = new MongoClient(config.mongoUri);
  await client.connect();
  db = client.db(config.dbName);
  await db.command({ ping: 1 });
  return db;
}

async function close() {
  if (client) await client.close();
  client = null; db = null;
}

module.exports = { connect, close, getDb: () => db };
