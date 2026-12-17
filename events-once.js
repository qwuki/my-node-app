'use strict';
// ЛР №19, Задание 2: on, once, addListener и управление подписками
const { EventEmitter } = require('events');

const GROUP = 'ББМО-01-23';
const em = new EventEmitter();

// ---------- 1. Сравнение on и once ----------
console.log('=== Сравнение on и once ===');
let onCalls = 0;
let onceCalls = 0;

em.on('tick', (n) => { onCalls++; console.log(`[tick #${n}] on-слушатель`); });       // при каждом событии
em.once('tick', (n) => { onceCalls++; console.log(`[tick #${n}] once-слушатель`); });  // только один раз
console.log(`Слушателей "tick" до emit: ${em.listenerCount('tick')}`);

for (let i = 1; i <= 3; i++) em.emit('tick', i);

console.log(`on-слушатель вызван: ${onCalls} раза`);
console.log(`once-слушатель вызван: ${onceCalls} раз`);
console.log(`Слушателей "tick" после трёх emit: ${em.listenerCount('tick')} (once удалился сам)`);
console.log(`addListener === on: ${em.addListener === em.on} (это алиасы)`);

// ---------- 2. Управление подписками ----------
console.log('\n=== Управление подписками ===');
const a = function listenerA() {};
const b = function listenerB() {};
const c = function listenerC() {};
em.on('data', a);
em.on('data', b);
em.on('data', c);

console.log(`Слушателей до удаления: ${em.listenerCount('data')}`);                  // listenerCount
console.log(`listeners('data'): [${em.listeners('data').map((f) => f.name).join(', ')}]`); // массив функций

em.removeListener('data', b);                                                          // удалить конкретный
console.log(`Слушателей после удаления одного: ${em.listenerCount('data')}`);
console.log(`Остались: [${em.listeners('data').map((f) => f.name).join(', ')}]`);

em.removeAllListeners('data');                                                         // удалить все
console.log(`Слушателей после removeAllListeners: ${em.listenerCount('data')}`);

// ---------- 3. Порядок вызова ----------
console.log('\n=== Порядок вызова ===');
const order = new EventEmitter();
// слушатели вызываются СТРОГО в порядке добавления
order.on('run', () => console.log(`1. Первый слушатель (группа ${GROUP})`));
order.on('run', () => console.log('2. Второй слушатель'));
order.on('run', () => console.log('3. Третий слушатель'));
order.emit('run');

// Бонус: prependListener ставит слушатель в начало очереди
console.log('\n--- prependListener ---');
order.prependListener('run', () => console.log('0. Слушатель, добавленный через prependListener'));
order.emit('run');
