setTimeout(() => {
  console.log('1. setTimeout');
}, 0);

setImmediate(() => {
  console.log('2. setImmediate');
});

process.nextTick(() => {
  console.log('3. process.nextTick');
});

Promise.resolve().then(() => {
  console.log('4. Promise.then');
});

console.log('5. Синхронный код');

/*
Порядок вывода:
  5. Синхронный код
  3. process.nextTick
  4. Promise.then
  1. setTimeout
  2. setImmediate

Объяснение:
1) Сначала выполняется весь синхронный код основного модуля (call stack),
   поэтому "5. Синхронный код" выводится первым. Остальные колбэки только
   ставятся в очереди.
2) Сразу после синхронного кода, ещё ДО входа в цикл событий, Node.js
   опустошает очередь process.nextTick (у неё наивысший приоритет).
3) Затем опустошается очередь микрозадач (Promise.then).
   Порядок: nextTick -> микрозадачи промисов.
4) Только после этого начинается цикл событий. Фаза timers: выполняется
   колбэк setTimeout(0) (по факту задержка >= 1 мс).
5) Далее фазы pending callbacks, poll и check. В фазе check выполняются
   колбэки setImmediate.

Примечание: в главном модуле порядок setTimeout(0) и setImmediate формально
не гарантирован (зависит от времени запуска процесса). Внутри I/O-колбэка
setImmediate всегда выполнится раньше setTimeout.
*/
