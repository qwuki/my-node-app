// OpenAPI/Swagger-спецификация (swagger-jsdoc собирает её из JSDoc в routes/controllers).
const path = require('path');
const swaggerJsdoc = require('swagger-jsdoc');
const config = require('../../../config');

const options = {
  definition: {
    openapi: '3.0.0',
    info: {
      title: 'ЛР24 · Users REST API',
      version: '1.0.0',
      description: `REST API для работы с пользователями (MongoDB + Koa.js). Группа ${config.group}.`,
    },
    servers: [{ url: `http://localhost:${config.port}` }],
    components: {
      securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
      schemas: {
        User: {
          type: 'object',
          properties: {
            _id: { type: 'string' },
            name: { type: 'string' },
            email: { type: 'string' },
            group_name: { type: 'string', example: 'ББМО-01-23' },
            age: { type: 'integer' },
            course: { type: 'integer' },
          },
        },
      },
    },
  },
  apis: [
    path.join(__dirname, '..', 'routes', '*.js'),
    path.join(__dirname, '..', 'controllers', '*.js'),
  ].map((p) => p.replace(/\\/g, '/')), // glob на Windows требует прямые слэши
};

module.exports = swaggerJsdoc(options);
