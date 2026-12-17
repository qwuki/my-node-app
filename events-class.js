'use strict';
// ЛР №19, Задание 3: наследование от EventEmitter (модель подключения к БД)
// Запуск: node events-class.js          — все демонстрации
//         node events-class.js --crash  — реальное падение процесса без слушателя error
const { EventEmitter } = require('events');

const GROUP = 'ББМО-01-23';

class DatabaseConnection extends EventEmitter {
  constructor(name = 'students_db') {
    super();
    this.name = name;
    this.connected = false;
  }

  // Подключение: сначала 'connecting', при успехе — 'connect'
  connect() {
    this.emit('connecting', { db: this.name });
    this.connected = true;
    this.emit('connect', { db: this.name, group: GROUP });
    return this;
  }

  // Запрос: эмитит 'query' с SQL и результатом (имитация)
  query(sql) {
    if (!this.connected) return this.error('Нет соединения с БД');
    const result = /^\s*select/i.test(sql) ? { rows: 50 } : { affected: 1 };
    this.emit('query', { sql, result, group: GROUP });
    return result;
  }

  close() {
    this.emit('closing', { db: this.name });
    this.connected = false;
    this.emit('close', { db: this.name, group: GROUP });
  }

  // Метод error() эмитит специальное событие 'error'
  error(message) {
    this.emit('error', new Error(message));
  }
}

// Подписка на все события
function attachLogger(db) {
  db.on('connecting', () => console.log('[EVENT] Подключение к БД...'));
  db.on('connect', ({ db: n, group }) => console.log(`[EVENT] Соединение установлено (${n}, группа ${group})`));
  db.on('query', ({ sql, result }) => {
    console.log(`[EVENT] Выполнение запроса: ${sql}`);
    console.log(`[EVENT] Результат: ${result.rows !== undefined ? `${result.rows} записей` : `${result.affected} запись добавлена`}`);
  });
  db.on('closing', () => console.log('[EVENT] Закрытие соединения'));
  db.on('close', ({ group }) => console.log(`[EVENT] Соединение закрыто (группа ${group})`));
}

// --crash: событие error БЕЗ слушателя — Node.js выбрасывает исключение и процесс падает
if (process.argv.includes('--crash')) {
  console.log('=== Падение без слушателя error ===');
  new DatabaseConnection().error('Connection timeout');
  console.log('Эта строка не будет выведена');
  return;
}

console.log(`=== DatabaseConnection (группа ${GROUP}) ===`);
const db = new DatabaseConnection();
attachLogger(db);
db.connect();
db.query('SELECT * FROM students');
db.query('INSERT INTO students');
db.close();

// ---------- Паттерн "ошибка как событие" ----------
console.log('\n=== Демонстрация ошибки ===');
const db2 = new DatabaseConnection();
db2.on('error', (err) => console.log(`[EVENT] Ошибка: ${err.message} (группа ${GROUP})`)); // обработчик error
db2.error('Connection timeout');

console.log('\n=== Без слушателя error ===');
const db3 = new DatabaseConnection();
try {
  db3.error('Connection timeout'); // слушателя нет -> emit('error') бросает исключение
} catch (e) {
  console.log(`Выброшено исключение: ${e.message}`);
  console.log('(без try/catch процесс упал бы; для проверки: node events-class.js --crash)');
}
