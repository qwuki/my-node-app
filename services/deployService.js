'use strict';
// Развёртывание (эмуляция): возвращает URL
const { AppError } = require('../utils/errors');

const ENVIRONMENTS = ['staging', 'production'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function resolveUrl(name, env) {
  return env === 'production' ? `https://${name}.example.com` : `https://${name}-${env}.example.com`;
}

function validateEnv(env) {
  if (!ENVIRONMENTS.includes(env)) {
    throw new AppError(`недопустимое окружение "${env}"`, { hint: `Допустимые значения: ${ENVIRONMENTS.join(', ')}` });
  }
  return env;
}

async function deploy({ name, env, delayMs = 1200 }) {
  validateEnv(env);
  await sleep(delayMs); // имитация работы
  return { url: resolveUrl(name, env), env };
}

module.exports = { ENVIRONMENTS, validateEnv, resolveUrl, deploy };
