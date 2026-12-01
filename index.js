const http = require('http');

const FULL_NAME = 'Лискович Егор Вадимович';
const GROUP = '478';
const JOURNAL_NUMBER = 10;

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
  const s = pi.toString(); // "3141592..."
  return s[0] + '.' + s.slice(1); // "3.141592..."
}

const PI = calcPi(JOURNAL_NUMBER);

const server = http.createServer((req, res) => {
  res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
  res.end(`${FULL_NAME}<br>${GROUP}<br>${PI}`);
});

const PORT = 3000;
server.listen(PORT, () => {
  console.log(`Сервер запущен на http://localhost:${PORT}`);
});