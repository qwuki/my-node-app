// Общие вспомогательные функции для всех заданий
const fsp = require('fs/promises');

/** Добавляет ведущий ноль */
function pad(n) {
  return String(n).padStart(2, '0');
}

/** Дата и время в формате ГГГГ-ММ-ДД ЧЧ:ММ:СС */
function formatDate(d = new Date()) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ` +
         `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** Человекочитаемый размер */
function formatSize(bytes) {
  if (bytes >= 1024 * 1024) return (bytes / 1024 / 1024).toFixed(2) + ' МБ';
  if (bytes >= 1024) return Math.round(bytes / 1024) + ' КБ';
  return bytes + ' Б';
}

/** Число с разделителями тысяч: 100,000 */
function fmtNum(n) {
  return n.toLocaleString('en-US');
}

/** Склонение: 1 файл, 2 файла, 5 файлов */
function plural(n, one, few, many) {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return few;
  return many;
}

/** Проверка существования пути (без исключений) */
async function exists(p) {
  try {
    await fsp.access(p);
    return true;
  } catch {
    return false;
  }
}

/** Единая обработка ошибок файловой системы */
function handleError(err) {
  const reasons = {
    ENOENT: 'файл или папка не найдены',
    EACCES: 'нет прав доступа',
    EPERM: 'операция не разрешена',
    EEXIST: 'уже существует',
    EISDIR: 'ожидался файл, но это папка',
    ENOTDIR: 'ожидалась папка, но это файл',
    ENOTEMPTY: 'папка не пуста',
    ENOSPC: 'нет места на диске'
  };
  const reason = reasons[err.code] || err.message;
  console.error(`❌ Ошибка${err.code ? ' [' + err.code + ']' : ''}: ${reason}`);
  if (err.path) console.error(`   Путь: ${err.path}`);
  process.exitCode = 1;
}

module.exports = { formatDate, formatSize, fmtNum, plural, exists, handleError };