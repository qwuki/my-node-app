const fs = require('fs');
const os = require('os');
const path = require('path');
const mkTmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'mycli-'));
const rmTmp = (d) => fs.rmSync(d, { recursive: true, force: true });
module.exports = { mkTmp, rmTmp };
