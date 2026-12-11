'use strict';
// Обёртка над ora: спиннер -> галочка при успехе / крестик при ошибке. Пишет в stderr.
const ora = require('ora');

async function withSpinner(text, fn, successText) {
  const spinner = ora({ text, stream: process.stderr }).start();
  try {
    const result = await fn();
    spinner.succeed(typeof successText === 'function' ? successText(result) : successText || text);
    return result;
  } catch (err) {
    spinner.fail(text);
    throw err;
  }
}

module.exports = { withSpinner };
