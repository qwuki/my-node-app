'use strict';
// Создание структуры проекта (init)
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { AppError } = require('../utils/errors');

const PROJECT_TYPES = ['web', 'cli', 'lib', 'service'];

function validateName(name) {
  if (!name || !/^[a-z0-9][a-z0-9-_]*$/i.test(name)) {
    throw new AppError(`недопустимое имя проекта "${name || ''}"`, {
      hint: 'Допустимы латинские буквы, цифры, "-" и "_"; имя должно начинаться с буквы или цифры',
    });
  }
  return name;
}

function validateType(type) {
  if (!PROJECT_TYPES.includes(type)) {
    throw new AppError(`недопустимый тип проекта "${type}"`, { hint: `Допустимые значения: ${PROJECT_TYPES.join(', ')}` });
  }
  return type;
}

// Чистая функция: содержимое файлов шаблона (удобно тестировать без диска)
function buildTemplate(name, type) {
  return {
    'package.json': JSON.stringify(
      { name, version: '1.0.0', type: 'commonjs', main: 'src/index.js', scripts: { test: 'node --test' } }, null, 2) + '\n',
    'config.json': JSON.stringify({ name, type, srcDir: 'src', outDir: 'dist' }, null, 2) + '\n',
    'src/index.js': `// ${name} (${type})\nfunction hello() {\n  return 'Hello from ${name}!';\n}\n\nmodule.exports = { hello };\n`,
    'tests/index.test.js':
      `const test = require('node:test');\nconst assert = require('node:assert');\nconst { hello } = require('../src/index');\n\n` +
      `test('hello возвращает приветствие', () => {\n  assert.match(hello(), /Hello/);\n});\n\n` +
      `test('арифметика работает', () => {\n  assert.strictEqual(2 + 2, 4);\n});\n`,
    '.gitignore': 'node_modules/\ndist/\n.env\n',
    'README.md': `# ${name}\n\nПроект типа "${type}", создан через my-cli.\n`,
  };
}

function createProjectFiles(name, type, { baseDir = process.cwd(), force = false } = {}) {
  validateName(name);
  validateType(type);
  const dir = path.join(baseDir, name);
  if (fs.existsSync(dir) && !force) {
    throw new AppError(`каталог "${name}" уже существует`, { hint: 'Используйте --force для перезаписи' });
  }
  const files = buildTemplate(name, type);
  for (const [rel, content] of Object.entries(files)) {
    const abs = path.join(dir, rel);
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, content, 'utf8');
  }
  return { dir, files: Object.keys(files) };
}

// git init; возвращает false, если git не установлен
function initGit(dir) {
  const r = spawnSync('git', ['init', '-q'], { cwd: dir, stdio: 'ignore' });
  return r.status === 0;
}

// Установка зависимостей (npm install); у шаблона зависимостей нет, но шаг реальный
function installDependencies(dir) {
  const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
  const r = spawnSync(npm, ['install', '--no-audit', '--no-fund', '--silent'], { cwd: dir, stdio: 'ignore' });
  if (r.error || r.status !== 0) throw new AppError('не удалось установить зависимости (npm install)');
  return true;
}

module.exports = { PROJECT_TYPES, validateName, validateType, buildTemplate, createProjectFiles, initGit, installDependencies };
