const fs = require('fs');
const fsp = fs.promises;
const path = require('path');

/**
 * Собственный класс ошибки для файловых операций
 */
class FileOperationError extends Error {
  constructor(message, { code, operation, filename, original } = {}) {
    super(message);
    this.name = 'FileOperationError';
    this.code = code;
    this.operation = operation;
    this.filename = filename;
    this.original = original;
  }
}

const ERROR_MESSAGES = {
  ENOENT: 'Файл или директория не найдены',
  EACCES: 'Нет прав доступа',
  EISDIR: 'Указанный путь является директорией',
  EEXIST: 'Файл уже существует',
  EINVAL: 'Некорректное имя файла'
};

function wrapError(err, operation, filename) {
  if (err instanceof FileOperationError) return err;
  const text = ERROR_MESSAGES[err.code] || 'Неизвестная ошибка файловой системы';
  return new FileOperationError(`${operation} "${filename}": ${text}`, {
    code: err.code || 'UNKNOWN',
    operation,
    filename,
    original: err
  });
}

/**
 * Гибридный менеджер: поддерживает и колбэки, и промисы
 */
class HybridFileManager {
  constructor(baseDir = './data-hybrid') {
    this.baseDir = path.resolve(baseDir);
    if (!fs.existsSync(this.baseDir)) {
      fs.mkdirSync(this.baseDir, { recursive: true });
    }
  }

  /** Проверка имени и защита от выхода за пределы baseDir (../) */
  _resolvePath(filename) {
    if (typeof filename !== 'string' || filename.trim() === '') {
      throw Object.assign(new Error('Имя файла должно быть непустой строкой'), { code: 'EINVAL' });
    }
    const full = path.resolve(this.baseDir, filename);
    if (!full.startsWith(this.baseDir + path.sep)) {
      throw Object.assign(new Error('Выход за пределы базовой директории'), { code: 'EACCES' });
    }
    return full;
  }

  /**
   * Ядро гибридного подхода:
   * есть callback -> колбэк-стиль, нет -> возвращаем промис
   */
  _run(operation, filename, task, callback) {
    const promise = (async () => {
      try {
        return await task();
      } catch (err) {
        throw wrapError(err, operation, filename);
      }
    })();

    if (typeof callback === 'function') {
      promise.then(
        (result) => callback(null, result),
        (err) => callback(err, null)
      );
      return; // в колбэк-стиле ничего не возвращаем
    }
    return promise;
  }

  createFile(filename, content, callback) {
    return this._run('createFile', filename, async () => {
      const p = this._resolvePath(filename);
      await fsp.writeFile(p, content, 'utf8');
      return p;
    }, callback);
  }

  readFile(filename, callback) {
    return this._run('readFile', filename, async () => {
      return fsp.readFile(this._resolvePath(filename), 'utf8');
    }, callback);
  }

  getFileStats(filename, callback) {
    return this._run('getFileStats', filename, async () => {
      const s = await fsp.stat(this._resolvePath(filename));
      return { size: s.size, created: s.birthtime, modified: s.mtime, isFile: s.isFile() };
    }, callback);
  }

  deleteFile(filename, callback) {
    return this._run('deleteFile', filename, async () => {
      await fsp.unlink(this._resolvePath(filename));
    }, callback);
  }

  listFiles(callback) {
    return this._run('listFiles', this.baseDir, async () => {
      const entries = await fsp.readdir(this.baseDir, { withFileTypes: true });
      return entries.filter(e => e.isFile()).map(e => e.name);
    }, callback);
  }
}

module.exports = { HybridFileManager, FileOperationError };