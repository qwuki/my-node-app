'use strict';
// EventBus: расширение EventEmitter с приоритетами, wildcard-слушателями, once, метриками
// и безопасной обработкой ошибок в слушателях.
const { EventEmitter } = require('events');

const GROUP = 'ББМО-01-23';

class EventBus extends EventEmitter {
  constructor({ group = GROUP } = {}) {
    super();
    this.group = group;
    this._handlers = new Map(); // event -> [{ listener, priority, once, seq }]
    this._any = [];             // wildcard-слушатели [{ listener, seq }]
    this._seq = 0;              // порядковый номер добавления (для одинаковых приоритетов)
    this._metrics = {
      events: new Map(),        // event -> число вызовов
      lastCall: new Map(),      // event -> ISO-время последнего вызова
      errors: new Map(),        // event -> число ошибок в слушателях
      total: 0,
      lastEventAt: null,
    };
  }

  // ---------- Подписка ----------
  _add(event, listener, priority, once) {
    if (typeof listener !== 'function') throw new TypeError('listener должен быть функцией');
    if (typeof priority !== 'number' || Number.isNaN(priority)) throw new TypeError('priority должен быть числом');
    if (!this._handlers.has(event)) this._handlers.set(event, []);
    this._handlers.get(event).push({ listener, priority, once, seq: ++this._seq });
    return this;
  }

  // on(event, listener, priority = 0): чем выше приоритет, тем раньше вызов
  on(event, listener, priority = 0) {
    return this._add(event, listener, priority, false);
  }
  addListener(event, listener, priority = 0) {
    return this.on(event, listener, priority);
  }

  // once: слушатель автоматически удаляется перед первым вызовом
  once(event, listener, priority = 0) {
    return this._add(event, listener, priority, true);
  }

  // onAny: wildcard — вызывается при ЛЮБОМ событии с аргументами (имяСобытия, ...args)
  onAny(listener) {
    if (typeof listener !== 'function') throw new TypeError('listener должен быть функцией');
    this._any.push({ listener, seq: ++this._seq });
    return this;
  }
  offAny(listener) {
    const i = this._any.findIndex((e) => e.listener === listener);
    if (i !== -1) this._any.splice(i, 1);
    return this;
  }

  // ---------- Отписка ----------
  off(event, listener) {
    const list = this._handlers.get(event);
    if (!list) return this;
    for (let i = list.length - 1; i >= 0; i--) {
      if (list[i].listener === listener) { list.splice(i, 1); break; }
    }
    if (!list.length) this._handlers.delete(event);
    return this;
  }
  removeListener(event, listener) {
    return this.off(event, listener);
  }
  removeAllListeners(event) {
    if (event === undefined) { this._handlers.clear(); this._any = []; }
    else this._handlers.delete(event);
    return this;
  }

  // ---------- Информация о слушателях ----------
  _sorted(event) {
    const list = this._handlers.get(event) || [];
    // приоритет по убыванию; при равенстве — порядок добавления (сортировка устойчивая за счёт seq)
    return [...list].sort((a, b) => b.priority - a.priority || a.seq - b.seq);
  }
  listenerCount(event) {
    return (this._handlers.get(event) || []).length;
  }
  listeners(event) {
    return this._sorted(event).map((e) => e.listener);
  }
  eventNames() {
    return [...this._handlers.keys()];
  }

  // ---------- Вызов ----------
  emit(event, ...args) {
    this._record(event);
    return this._dispatch(event, args);
  }

  _record(event) {
    const m = this._metrics;
    m.events.set(event, (m.events.get(event) || 0) + 1);
    m.lastCall.set(event, new Date().toISOString());
    m.lastEventAt = m.lastCall.get(event);
    m.total++;
  }

  _dispatch(event, args) {
    let called = false;

    // 1) wildcard-слушатели
    for (const { listener } of [...this._any]) {
      called = true;
      this._invoke(listener, [event, ...args], event);
    }

    // 2) обычные слушатели с учётом приоритетов
    const list = this._sorted(event);
    if (!list.length && event === 'error') {
      // как у EventEmitter: событие error без слушателя бросает исключение
      const err = args[0] instanceof Error ? args[0] : new Error(`Необработанное событие error: ${String(args[0])}`);
      throw err;
    }
    for (const entry of list) {
      called = true;
      if (entry.once) this._removeEntry(event, entry); // удаляем ДО вызова — повторный emit внутри не вызовет его снова
      this._invoke(entry.listener, args, event);
    }
    return called;
  }

  _removeEntry(event, entry) {
    const list = this._handlers.get(event);
    if (!list) return;
    const i = list.indexOf(entry);
    if (i !== -1) list.splice(i, 1);
    if (!list.length) this._handlers.delete(event);
  }

  // Выполнение слушателя в try/catch: ошибка одного слушателя не ломает остальных.
  // Отклонённые промисы (async-слушатели) тоже ловятся.
  _invoke(fn, args, event) {
    try {
      const result = fn.apply(this, args);
      if (result && typeof result.then === 'function') {
        result.then(undefined, (e) => this._reportError(e, event, fn));
      }
    } catch (e) {
      this._reportError(e, event, fn);
    }
  }

  _reportError(err, event, fn) {
    const error = err instanceof Error ? err : new Error(String(err));
    try { error.eventName = event; error.listenerName = fn.name || 'anonymous'; } catch (_) { /* frozen */ }
    const m = this._metrics.errors;
    m.set(event, (m.get(event) || 0) + 1);

    // Если слушатель самого 'error' упал — не зацикливаемся, пишем в stderr
    if (event !== 'error' && this._handlers.has('error')) {
      try {
        this._dispatch('error', [error]);
        return;
      } catch (e) { /* упадём в console.error ниже */ }
    }
    console.error(`[ERROR] [${this.group}] Ошибка в слушателе "${event}": ${error.message}`);
  }

  // ---------- Метрики ----------
  getMetrics() {
    const obj = (map) => Object.fromEntries(map);
    const listeners = {};
    for (const [event, list] of this._handlers) if (list.length) listeners[event] = list.length;
    return {
      group: this.group,
      events: obj(this._metrics.events),
      total: this._metrics.total,
      lastCall: obj(this._metrics.lastCall),
      lastEventAt: this._metrics.lastEventAt,
      errors: obj(this._metrics.errors),
      listeners,
      anyListeners: this._any.length,
    };
  }
}

module.exports = { EventBus, GROUP };
