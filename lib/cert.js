'use strict';
// Самоподписанный сертификат для HTTPS (сохраняется в certs/, чтобы не генерировать каждый раз)
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

async function ensureCert(dir) {
  const keyPath = path.join(dir, 'key.pem');
  const certPath = path.join(dir, 'cert.pem');
  if (fs.existsSync(keyPath) && fs.existsSync(certPath)) {
    return { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath), how: 'certs/ (уже создан)' };
  }
  fs.mkdirSync(dir, { recursive: true });

  // Способ 1: npm-пакет selfsigned (работает на любой ОС; npm i selfsigned)
  try {
    const selfsigned = require('selfsigned');
    const pems = await selfsigned.generate([{ name: 'commonName', value: 'localhost' }], {
      days: 365, keySize: 2048, algorithm: 'sha256',
      extensions: [{ name: 'subjectAltName', altNames: [{ type: 2, value: 'localhost' }, { type: 7, ip: '127.0.0.1' }] }],
    });
    fs.writeFileSync(keyPath, pems.private);
    fs.writeFileSync(certPath, pems.cert);
    return { key: pems.private, cert: pems.cert, how: 'selfsigned' };
  } catch (e) { /* пакета нет — пробуем openssl */ }

  // Способ 2: утилита openssl (есть в Git Bash, Linux, macOS)
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-keyout', keyPath, '-out', certPath,
      '-days', '365', '-subj', '/CN=localhost'], { stdio: 'ignore' });
    return { key: fs.readFileSync(keyPath), cert: fs.readFileSync(certPath), how: 'openssl' };
  } catch (e) { /* openssl недоступен */ }

  return null;
}

module.exports = { ensureCert };
