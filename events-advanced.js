'use strict';
// ЛР №19, Задание 4: newListener, removeListener, утечки памяти, async-слушатели
const { EventEmitter } = require('events');

const GROUP = 'ББМО-01-23';
const TAG = '[BBMO-01-23]';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const log = (m) => console.log(`${TAG} ${m}`);

// ---------- Система плагинов ----------
class PluginManager extends EventEmitter {
  constructor() {
    super();
    this.plugins = new Map();

    // 'newListener' срабатывает ПЕРЕД добавлением любого слушателя: (имя события, функция)
    this.on('newListener', (event) => {
      if (event === 'newListener' || event === 'removeListener') return; // служебные не логируем
      console.log(`[newListener] Добавлен слушатель "${event}"`);
    });
    // 'removeListener' срабатывает ПОСЛЕ удаления слушателя — удобно для очистки ресурсов
    this.on('removeListener', (event) => {
      console.log(`[removeListener] Удалён слушатель "${event}"`);
    });
  }

  register(plugin) {
    if (this.plugins.has(plugin.name)) throw new Error(`Плагин ${plugin.name} уже зарегистрирован`);
    this.plugins.set(plugin.name, plugin);
    for (const [event, handler] of Object.entries(plugin.handlers)) this.on(event, handler);
    this.emit('plugin:registered', plugin.name);
  }

  unregister(name) {
    const plugin = this.plugins.get(name);
    if (!plugin) throw new Error(`Плагин ${name} не найден`);
    for (const [event, handler] of Object.entries(plugin.handlers)) this.removeListener(event, handler);
    this.plugins.delete(name);
    this.emit('plugin:removed', name);
  }
}

console.log('=== Система плагинов ===');
const manager = new PluginManager();
manager.on('plugin:registered', (name) => console.log(`[PLUGIN] Зарегистрирован: ${name}`));
manager.on('plugin:removed', (name) => console.log(`[PLUGIN] Удалён: ${name}`));

const loggerPlugin = { name: 'LoggerPlugin', handlers: { log: (msg) => console.log(`[LoggerPlugin] ${msg}`) } };
const alertPlugin = { name: 'AlertPlugin', handlers: { alert: (msg) => console.log(`[AlertPlugin] ⚠ ${msg}`) } };

manager.register(loggerPlugin);
manager.register(alertPlugin);
manager.emit('log', 'Тестовое сообщение');
manager.emit('alert', 'Внимание!');
manager.unregister('LoggerPlugin');
console.log(`После удаления плагина emit("log") вернул: ${manager.emit('log', 'ещё одно')} (слушателей нет)`);

// ---------- Утечка памяти ----------
console.log('\n=== Демонстрация утечки ===');
const leaky = new EventEmitter();
for (let i = 0; i < 10; i++) leaky.on('data', () => {});
console.log(`Слушателей до: ${leaky.listenerCount('data')} (лимит без предупреждения: ${leaky.getMaxListeners()})`);

// Подписываемся в цикле и НЕ отписываемся — классическая утечка.
// Node напечатает MaxListenersExceededWarning (в stderr) после 10-го слушателя.
const handlers = [];
for (let i = 0; i < 1000; i++) {
  const h = () => {};
  handlers.push(h);
  leaky.on('data', h);
}
console.log(`Слушателей после добавления 1000: ${leaky.listenerCount('data')}`);

// Решение: хранить ссылки и отписываться через removeListener, когда слушатель больше не нужен
for (const h of handlers) leaky.removeListener('data', h);
console.log(`После removeListener для своих 1000: ${leaky.listenerCount('data')}`);

leaky.removeAllListeners('data');
console.log(`Слушателей после removeAllListeners: ${leaky.listenerCount('data')}`);

// ---------- Асинхронные слушатели ----------
async function asyncDemo() {
  console.log('\n=== Асинхронные слушатели ===');
  const worker = new EventEmitter({ captureRejections: true }); // отклонённые промисы -> событие 'error'

  worker.on('work', async () => {
    log('async-слушатель запущен');
    await sleep(100); // emit() НЕ ждёт эту паузу
    log('async-слушатель завершён через 100ms');
  });
  worker.on('work', () => {
    // setImmediate откладывает выполнение до следующей итерации цикла событий
    setImmediate(() => log('setImmediate: отложенное выполнение'));
  });

  const result = worker.emit('work');
  log(`emit вызван (не ждёт async-слушатель), вернул ${result}`);
  await sleep(200);

  // Ошибка внутри async-слушателя: без captureRejections это был бы unhandledRejection
  worker.on('error', (e) => log(`ошибка async-слушателя перехвачена через событие error: ${e.message}`));
  worker.on('fail', async () => { throw new Error('async-слушатель упал'); });
  worker.emit('fail');
  await sleep(50);
}

// setImmediate: даём Node сначала вывести MaxListenersExceededWarning (он идёт через nextTick)
setImmediate(asyncDemo);
