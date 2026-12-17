'use strict';
// ЛР №19, Задание 5: EventBus + интеграция с os и http
// Запуск: node event-bus.js [--port=3000] [--no-server]
//   затем:  curl http://localhost:3000/metrics
const http = require('http');
const os = require('os');
const { EventBus, GROUP } = require('./lib/EventBus');

const args = Object.fromEntries(process.argv.slice(2).map((a) => {
  const m = a.match(/^--([^=]+)(?:=(.*))?$/);
  return m ? [m[1], m[2] === undefined ? true : m[2]] : [a, true];
}));
const PORT = Number(args.port) || 3000;

const bus = new EventBus();
const plural = (n, one, few, many) => {
  const a = n % 10, b = n % 100;
  return a === 1 && b !== 11 ? one : a >= 2 && a <= 4 && (b < 10 || b >= 20) ? few : many;
};

console.log(`=== EventBus (группа ${GROUP}) ===`);

// ---------- Приоритеты ----------
console.log('--- Приоритеты ---');
bus.on('priority', () => console.log('[priority 0] Низкий приоритет (по умолчанию)'));       // добавлен первым
bus.on('priority', () => console.log('[priority 10] Высокий приоритет'), 10);
bus.on('priority', () => console.log('[priority 5] Средний приоритет'), 5);
bus.on('priority', () => console.log('[priority 5] Средний приоритет №2 (добавлен позже — вызывается позже)'), 5);
bus.emit('priority');

// ---------- Wildcard ----------
console.log('--- Wildcard ---');
bus.on('greet', (name) => console.log(`[greet] Привет, ${name}!`));
const wildcardLogger = (event, ...a) => console.log(`[onAny] Событие "${event}" с аргументами: ${JSON.stringify(a)}`);
bus.onAny(wildcardLogger);
bus.emit('greet', 'Иван');
bus.emit('info', GROUP);
bus.emit('greet', 'Егор');
bus.offAny(wildcardLogger); // wildcard-логгер больше не нужен в демо

// ---------- Once-кэш ----------
console.log('--- Once-кэш ---');
let onceCalls = 0;
bus.once('tick', () => { onceCalls++; });                 // сработает один раз
bus.on('tick', (n) => console.log(`[tick] Вызов ${n}`));  // обычный — каждый раз
for (let i = 1; i <= 3; i++) bus.emit('tick', i);
console.log(`once-слушатель вызван: ${onceCalls} раз`);
console.log(`Слушателей "tick" осталось: ${bus.listenerCount('tick')}`);

// ---------- Обработка ошибок ----------
console.log('--- Обработка ошибок ---');
// слушатель error с ВЫСОКИМ приоритетом: все ошибки слушателей логируются с указанием группы
bus.on('error', (err) => {
  console.log(`[ERROR] [${GROUP}] Ошибка в слушателе "${err.eventName}": ${err.message}`);
}, 100);
bus.on('test', () => { throw new Error('синхронный слушатель бросил исключение'); });  // try/catch внутри EventBus
bus.on('test', () => console.log('[test] Второй слушатель всё равно выполнился'));
bus.on('test2', async () => { throw new Error('async-слушатель отклонил промис'); });
bus.emit('test');
bus.emit('test2');
bus.emit('test');

// ---------- Метрики ----------
function printMetrics() {
  const m = bus.getMetrics();
  console.log('--- Метрики ---');
  for (const [event, n] of Object.entries(m.events)) {
    const err = m.errors[event];
    console.log(`${event}: ${n} ${plural(n, 'вызов', 'вызова', 'вызовов')}${err ? ` (${err} ${plural(err, 'ошибка', 'ошибки', 'ошибок')})` : ''}`);
  }
  console.log(`Всего событий: ${m.total}`);
  console.log(`Время последнего вызова: ${m.lastEventAt}`);
}
// даём async-слушателю "test2" завершиться, чтобы его ошибка попала в метрики
setTimeout(() => {
  printMetrics();
  if (args['no-server']) return;
  startIntegration();
}, 50);

// ---------- Интеграция с os и http ----------
function startIntegration() {
  console.log('\n--- Интеграция с os и http ---');
  let latestSystem = null;

  // События мониторинга системы (os)
  bus.on('system:stats', (s) => {
    latestSystem = s;
    console.log(`[os] CPU ядер: ${s.cpus} | RAM свободно: ${s.freeMemPercent}% | uptime: ${s.uptimeMin} мин`);
  });
  bus.on('system:stats', (s) => {
    if (s.freeMemPercent < 20) bus.emit('system:warning', `мало памяти: ${s.freeMemPercent}%`);
  }, 5);
  bus.on('system:warning', (msg) => console.log(`[os] ⚠ ${msg}`));

  const collect = () => {
    const total = os.totalmem(), free = os.freemem();
    bus.emit('system:stats', {
      cpus: os.cpus().length,
      freeMemPercent: Math.round((free / total) * 1000) / 10,
      loadavg: os.loadavg(),
      uptimeMin: Math.floor(os.uptime() / 60),
    });
  };
  collect();
  const timer = setInterval(collect, 5000);

  // HTTP-сервер: каждый запрос -> событие 'request'
  bus.on('request', ({ method, url }) => console.log(`[http] ${method} ${url}`));

  const server = http.createServer((req, res) => {
    bus.emit('request', { method: req.method, url: req.url });

    if (req.method === 'GET' && req.url === '/metrics') {
      const m = bus.getMetrics();
      const body = { group: GROUP, events: m.events, total: m.total, listeners: m.listeners, errors: m.errors, lastCall: m.lastCall, system: latestSystem };
      res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
      return res.end(JSON.stringify(body, null, 2));
    }
    if (req.method === 'GET' && req.url === '/') {
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      return res.end(`EventBus (группа ${GROUP}). Метрики: GET /metrics\n`);
    }
    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Не найдено', status: 404 }));
  });

  server.on('error', (e) => {
    console.error(`Ошибка сервера: ${e.code === 'EADDRINUSE' ? `порт ${PORT} занят (используйте --port=3001)` : e.message}`);
    clearInterval(timer);
    process.exit(1);
  });
  server.listen(PORT, () => console.log(`Сервер запущен: http://localhost:${PORT}  (GET /metrics). Ctrl+C для выхода.`));

  process.on('SIGINT', () => {
    clearInterval(timer);
    server.close();
    console.log(`\nОстановлено. Всего событий: ${bus.getMetrics().total}`);
    process.exit(0);
  });
}
