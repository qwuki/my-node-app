'use strict';
// Middleware-конвейер на чистом http: массив функций (req, res, next).
// Функция с 4 аргументами (err, req, res, next) — обработчик ошибок (как в Express).
function createPipeline() {
  const stack = [];

  const pipeline = {
    use(fn) {
      stack.push(fn);
      return pipeline;
    },

    handle(req, res) {
      let i = 0;
      req.trace = []; // для демонстрации: какие middleware отработали

      // выполнение функции с перехватом и синхронных исключений, и отклонённых промисов (async)
      const run = (fn, args) => {
        try {
          const r = fn(...args);
          if (r && typeof r.then === 'function') r.catch(next);
        } catch (e) {
          next(e);
        }
      };

      function next(err) {
        const fn = stack[i++];
        if (!fn) {
          // конвейер закончился: необработанная ошибка -> 500
          if (err && !res.headersSent) {
            res.writeHead(500, { 'Content-Type': 'application/json; charset=utf-8' });
            res.end(JSON.stringify({ error: 'Внутренняя ошибка сервера', status: 500 }));
          }
          return;
        }
        if (err) {
          if (fn.length === 4) { req.trace.push(`${fn.name || 'errorHandler'} (error)`); return run(fn, [err, req, res, next]); }
          return next(err); // обычные middleware пропускаем, пока не встретится обработчик ошибок
        }
        if (fn.length === 4) return next(); // обработчик ошибок без ошибки — пропускаем
        req.trace.push(fn.name || 'anonymous');
        run(fn, [req, res, next]);
      }
      next();
    },
  };
  return pipeline;
}

module.exports = { createPipeline };
