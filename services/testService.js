'use strict';
// Запуск тестов проекта через встроенный раннер Node (node --test) и разбор результата
const { spawn } = require('child_process');
const { AppError } = require('../utils/errors');

// Чистая функция разбора TAP-вывода — тестируется без запуска процессов
function parseTap(text) {
  const num = (key) => {
    const m = text.match(new RegExp(`^# ${key} (\\d+)`, 'm'));
    return m ? Number(m[1]) : 0;
  };
  const cov = text.match(/all files\s*\|\s*([\d.]+)/i);
  return { total: num('tests'), passed: num('pass'), failed: num('fail'), coverage: cov ? Number(cov[1]) : null };
}

function runTests({ cwd = process.cwd(), coverage = false } = {}) {
  return new Promise((resolve, reject) => {
    const args = ['--test', '--test-reporter=tap'];
    if (coverage) args.push('--experimental-test-coverage');
    const child = spawn('node', args, { cwd });
    let out = '';
    child.stdout.on('data', (d) => (out += d));
    child.stderr.on('data', (d) => (out += d));
    child.on('error', () => reject(new AppError('не удалось запустить Node.js', { hint: 'Для команды test в системе должен быть установлен Node.js' })));
    child.on('close', (code) => {
      const result = parseTap(out);
      if (!result.total) return reject(new AppError('тесты не найдены', { hint: 'Создайте файлы *.test.js (например, tests/index.test.js)' }));
      resolve({ ...result, exitCode: code, output: out });
    });
  });
}

module.exports = { runTests, parseTap };
