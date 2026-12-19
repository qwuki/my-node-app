// Общая конфигурация для заданий 1-4. Секреты берутся из .env
require('dotenv').config();

module.exports = {
  host: process.env.DB_HOST || 'localhost',
  port: Number(process.env.DB_PORT) || 3306,
  user: process.env.DB_USER || 'student',
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME || 'bbmo_01_23',
  charset: 'utf8mb4',
};
