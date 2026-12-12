'use strict';
// Обработка ошибок: понятные сообщения в stderr вместо стектрейсов, код возврата 1.
// NODE_ENV=development -> подробности и стектрейс, иначе (production) -> краткое сообщение.
const out = require('./output');

class AppError extends Error {
  /**
   * @param {string} message - краткое описание для пользователя
   * @param {{hint?: string, details?: string, cause?: Error}} [opts]
   */
  constructor(message, { hint, details, cause } = {}) {
    super(message);
    this.name = 'AppError';
    this.hint = hint;
    this.details = details;
    this.cause = cause;
  }
}

const isDev = () => process.env.NODE_ENV === 'development';

// Формирует текст ошибки (отдельная чистая функция — легко тестировать)
function formatError(err) {
  const lines = [];
  const cause = err.cause instanceof Error ? err.cause : null;

  if (isDev()) {
    // development: исходная системная ошибка + стектрейс
    const real = cause || err;
    lines.push(`Ошибка: ${real.message}`);
    if (real.stack) lines.push(real.stack.split('\n').slice(1).join('\n'));
    return lines;
  }

  // production: краткое сообщение без стека
  if (err instanceof AppError) {
    lines.push(`Ошибка: ${err.message}`);
    if (err.hint) lines.push(err.hint);
    if (err.details) lines.push(`Подробности: ${err.details}`);
  } else if (err && err.code === 'ENOENT') {
    lines.push(`Ошибка: файл ${err.path ? require('path').basename(err.path) : ''} не найден`.replace('  ', ' '));
  } else {
    lines.push(`Ошибка: ${err && err.message ? err.message : String(err)}`);
  }
  return lines;
}

// Печатает ошибку и выставляет код возврата 1
function handleFatal(err) {
  const [first, ...rest] = formatError(err instanceof Error ? err : new Error(String(err)));
  out.error(first);
  rest.forEach((l) => out.raw(isDev() ? l : `  ${l}`));
  process.exitCode = 1;
}

// handleFatal + немедленный выход (для uncaughtException / unhandledRejection)
function fatalExit(err) {
  handleFatal(err);
  process.exit(1);
}

// Глобальные перехватчики — страховка от "голых" стектрейсов Node
function installProcessHandlers() {
  process.on('uncaughtException', fatalExit);
  process.on('unhandledRejection', (reason) => fatalExit(reason instanceof Error ? reason : new Error(String(reason))));
}

module.exports = { AppError, formatError, handleFatal, fatalExit, installProcessHandlers, isDev };
