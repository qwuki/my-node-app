// Общая конфигурация для заданий 1-5. Секреты берутся из .env
require('dotenv').config();

module.exports = {
  mongoUri: process.env.MONGO_URI || 'mongodb://localhost:27017',
  dbName: process.env.DB_NAME || 'bbmo_01_23',
  group: process.env.GROUP_NAME || 'ББМО-01-23',
  port: Number(process.env.PORT) || 3000,
  wsPort: Number(process.env.WS_PORT) || 3001,
  jwtSecret: process.env.JWT_SECRET || 'dev-jwt-secret-change-me',
  jwtRefreshSecret: process.env.JWT_REFRESH_SECRET || 'dev-refresh-secret-change-me',
  accessTtl: process.env.ACCESS_TTL || '15m',
  refreshTtl: process.env.REFRESH_TTL || '7d',
  cacheTtlMs: Number(process.env.CACHE_TTL_MS) || 60_000,
  corsOrigins: (process.env.CORS_ORIGINS || 'http://localhost:3000,http://localhost:5173').split(','),
};
