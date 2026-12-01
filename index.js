const http = require('http');
const EventEmitter = require('events');
const logger = require('./logger');

function calcPi(digits) {
  const guard = 10;
  const one = 10n ** BigInt(digits + guard);

  function arccot(x) {
    const X = BigInt(x);
    const x2 = X * X;
    let term = one / X;
    let sum = term;
    let n = 1n;
    let sign = -1n;
    while (term !== 0n) {
      term = term / x2;
      n += 2n;
      sum += sign * (term / n);
      sign = -sign;
    }
    return sum;
  }

  const pi = (4n * (4n * arccot(5) - arccot(239))) / 10n ** BigInt(guard);
  const s = pi.toString();
  return s[0] + '.' + s.slice(1);
}

class AppServer extends EventEmitter {
  constructor() {
    super();
    this.server = null;
  }

  start(port) {
    this.server = http.createServer((req, res) => {
      // Событие о входящем запросе
      this.emit('request:received', { url: req.url, method: req.method });

      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Hello from Event-Driven Server!');
    });

    this.server.listen(port, () => {
      this.emit('server:started', port);
    });
  }

  stop() {
    if (!this.server) return;

    this.server.close(() => {
      this.emit('server:stopped');
    });

    
    if (this.server.closeAllConnections) {
      this.server.closeAllConnections();
    }
  }
}


class OrderHandler extends EventEmitter {
  processOrder(orderId) {
    this.emit('order:start', orderId);

    setTimeout(() => {
      this.emit('order:processing', orderId, 'Идёт обработка...');

      setTimeout(() => {
        const sum = Math.floor(Math.random() * 901) + 100; // от 100 до 1000
        this.emit('order:complete', orderId, sum);
      }, 2000);
    }, 2000);
  }
}


class UserTracker extends EventEmitter {
  trackAction(userId, action, metadata) {
    this.emit('user:action', {
      userId: userId,
      action: action,
      timestamp: new Date().toISOString(),
      metadata: metadata,
      id: Math.random().toString(36).substring(2, 11),
    });
  }
}


const app = new AppServer();
const orders = new OrderHandler();
const tracker = new UserTracker();


logger.setupLogger(app);


app.on('server:started', (port) => {
  console.log(` Сервер запущен на порту ${port}`);
});

app.on('request:received', (info) => {
  console.log(` Получен запрос: ${info.method} ${info.url}`);

  // Эндпоинт /order/<id> (пункт 5.4)
  const match = info.url.match(/^\/order\/([^/]+)$/);
  if (info.method === 'GET' && match) {
    orders.processOrder(match[1]);
  }
});

app.on('server:stopped', () => {
  console.log(' Сервер остановлен');
});

orders.on('order:start', (orderId) => {
  console.log(`[order:start] Заказ #${orderId} начат`);
});

orders.on('order:processing', (orderId, text) => {
  console.log(`[order:processing] Заказ #${orderId}: ${text}`);
});

orders.on('order:complete', (orderId, sum) => {
  const pi = calcPi(7); // "3.1415926"
  console.log(` Заказ #${orderId} завершён на сумму ${sum} руб. PI = ${pi}`);
});

tracker.on('user:action', (event) => {
  console.log(` Пользователь ${event.userId} совершил действие "${event.action}"`);
  console.log(`   Время: ${event.timestamp}`);
  console.log(`   ID события: ${event.id}`);
  console.log(`   Доп. данные: ${JSON.stringify(event.metadata)}`);
});

app.start(3000);

tracker.trackAction(1, 'login', { ip: '192.168.0.10', browser: 'Chrome' });
tracker.trackAction(2, 'add_to_cart', { productId: 42, quantity: 3 });
tracker.trackAction(1, 'logout', { reason: 'timeout' });


setTimeout(() => {
  app.stop();
}, 10000);