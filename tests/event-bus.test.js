// Запуск: node --test tests/
const test = require('node:test');
const assert = require('node:assert');
const { EventBus } = require('../lib/EventBus');

test('приоритеты: выше — раньше, при равенстве — порядок добавления', () => {
  const bus = new EventBus();
  const order = [];
  bus.on('e', () => order.push('0'));
  bus.on('e', () => order.push('10'), 10);
  bus.on('e', () => order.push('5a'), 5);
  bus.on('e', () => order.push('5b'), 5);
  bus.emit('e');
  assert.deepStrictEqual(order, ['10', '5a', '5b', '0']);
});

test('once вызывается один раз', () => {
  const bus = new EventBus();
  let n = 0;
  bus.once('e', () => n++);
  bus.emit('e'); bus.emit('e');
  assert.strictEqual(n, 1);
  assert.strictEqual(bus.listenerCount('e'), 0);
});

test('emit возвращает true/false', () => {
  const bus = new EventBus();
  assert.strictEqual(bus.emit('none'), false);
  bus.on('x', () => {});
  assert.strictEqual(bus.emit('x'), true);
});

test('onAny получает имя события и аргументы', () => {
  const bus = new EventBus();
  const got = [];
  bus.onAny((e, ...a) => got.push([e, a]));
  bus.emit('greet', 'Иван');
  assert.deepStrictEqual(got, [['greet', ['Иван']]]);
});

test('off удаляет слушатель', () => {
  const bus = new EventBus();
  const f = () => {};
  bus.on('e', f);
  bus.off('e', f);
  assert.strictEqual(bus.listenerCount('e'), 0);
});

test('ошибка в слушателе уходит в error и не ломает остальные', () => {
  const bus = new EventBus();
  const errors = [];
  let second = false;
  bus.on('error', (e) => errors.push(e.eventName), 100);
  bus.on('t', () => { throw new Error('x'); });
  bus.on('t', () => { second = true; });
  bus.emit('t');
  assert.deepStrictEqual(errors, ['t']);
  assert.ok(second);
  assert.strictEqual(bus.getMetrics().errors.t, 1);
});

test('emit("error") без слушателя бросает исключение', () => {
  const bus = new EventBus();
  assert.throws(() => bus.emit('error', new Error('boom')), /boom/);
});

test('метрики считают вызовы и общее число событий', () => {
  const bus = new EventBus();
  bus.emit('a'); bus.emit('a'); bus.emit('b');
  const m = bus.getMetrics();
  assert.strictEqual(m.events.a, 2);
  assert.strictEqual(m.total, 3);
  assert.ok(m.lastCall.a);
});
