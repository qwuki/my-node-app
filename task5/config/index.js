require('dotenv').config();

module.exports = {
  port: Number(process.env.PORT) || 3000,
  group: process.env.GROUP_NAME || 'ББМО-01-23',
  cacheTtlMs: 60 * 1000,
  bodyLimit: '100kb',
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'student',
    password: process.env.DB_PASSWORD,
    database: process.env.DB_NAME || 'bbmo_01_23',
    charset: 'utf8mb4',
    waitForConnections: true,
    connectionLimit: 10,
  },
};
