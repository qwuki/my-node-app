'use strict';
// Хелперы вывода. Правило: данные -> stdout, логи/ошибки/статусы -> stderr.
const chalk = require('chalk');

// Цвета включаем только если stderr — терминал и не задан NO_COLOR
const color = new chalk.Instance({ level: process.stderr.isTTY && !process.env.NO_COLOR ? 1 : 0 });

const toErr = (s) => process.stderr.write(s + '\n');

module.exports = {
  color,
  success: (m) => toErr(`${color.green('✔')} ${m}`),
  warn: (m) => toErr(`${color.yellow('⚠')} ${color.yellow(m)}`),
  error: (m) => toErr(`${color.red('✖')} ${color.red(m)}`),
  info: (m) => toErr(`${color.blue('ℹ')} ${m}`),
  raw: toErr,
  // результат работы программы — в stdout
  data: (m) => process.stdout.write(m + '\n'),
};
