'use strict';
// ЛР №19, Задание 1: простой EventEmitter (паттерн "Наблюдатель")
const { EventEmitter } = require('events');

const GROUP = 'ББМО-01-23';
const emitter = new EventEmitter();

console.log('=== Демонстрация EventEmitter ===');

// Регистрируем слушатели (подписчики) на события
emitter.on('greet', (name) => console.log(`[greet] Привет, ${name}!`));
emitter.on('info', () => console.log(`[info] Группа: ${GROUP}`));
emitter.on('bye', () => console.log('[bye] До свидания!'));

// События эмитятся по очереди; аргументы после имени события попадают в слушатель
emitter.emit('greet', process.argv[2] || 'Иван');
emitter.emit('info');
emitter.emit('bye');

// emit() возвращает true, если у события были слушатели, и false, если их не было
const unknownResult = emitter.emit('unknown');
console.log(`Событие "unknown" без слушателей: ${unknownResult}`);

const greetResult = emitter.emit('greet', 'Егор');
console.log(`Событие "greet" со слушателями: ${greetResult}`);
