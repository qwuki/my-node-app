// Общая конфигурация для заданий 1-5. Секреты берутся из .env
require('dotenv').config();

module.exports = {
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017',
  dbName: process.env.DB_NAME || 'bbmo_01_23',
  group: process.env.GROUP_NAME || 'ББМО-01-23',
  port: Number(process.env.PORT) || 3000,
  wsPort: Number(process.env.WS_PORT) || 3001,
};
