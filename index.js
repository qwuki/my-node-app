const app = new AppServer();
app.start(3000);
// Эмуляция остановки через 10 секунд
setTimeout(() => {
 app.stop();
}, 10000);
