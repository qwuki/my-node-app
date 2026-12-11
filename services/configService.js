'use strict';
// Чтение config.json проекта (бизнес-логика, без вывода в консоль)
const fs = require('fs');
const path = require('path');
const { AppError } = require('../utils/errors');

function loadConfig(configPath = 'config.json', cwd = process.cwd()) {
  const abs = path.resolve(cwd, configPath);
  let text;
  try {
    text = fs.readFileSync(abs, 'utf8');
  } catch (e) {
    if (e.code === 'ENOENT') {
      throw new AppError('файл конфигурации не найден', {
        hint: 'Укажите путь через --config',
        details: `${path.basename(abs)} отсутствует в ${path.dirname(abs) === cwd ? 'корне проекта' : path.dirname(abs)}`,
        cause: e, // исходная ошибка видна в режиме development
      });
    }
    throw e;
  }
  let config;
  try {
    config = JSON.parse(text);
  } catch (e) {
    throw new AppError('файл конфигурации содержит некорректный JSON', { details: e.message, cause: e });
  }
  if (!config.name || typeof config.name !== 'string') {
    throw new AppError('в конфигурации не указано поле "name"');
  }
  return config;
}

module.exports = { loadConfig };
