#!/usr/bin/env node
'use strict';
// Точка входа: только подключает обработчики ошибок и запускает commander
const { installProcessHandlers, handleFatal } = require('../utils/errors');
installProcessHandlers();

const { createProgram } = require('../commands');
createProgram().parseAsync(process.argv).catch(handleFatal);
