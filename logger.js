const fs = require('fs');
const path = require('path');

const LOG_FILE = path.join(__dirname, 'logs.txt');


function writeLog(eventName, data) {
  const time = new Date().toISOString();
  const dataText = data === undefined ? '-' : JSON.stringify(data);
  const line = `[${time}] ${eventName}: ${dataText}\n`;

  fs.appendFile(LOG_FILE, line, 'utf8', (err) => {
    if (err) {
      console.error('Ошибка записи в лог:', err.message);
    }
  });
}

function setupLogger(app) {
  const events = ['server:started', 'server:stopped', 'request:received'];

  events.forEach((eventName) => {
    app.on(eventName, (data) => writeLog(eventName, data));
  });
}

module.exports = { setupLogger };