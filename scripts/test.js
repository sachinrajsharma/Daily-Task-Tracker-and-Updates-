// Runs every tests/*.test.mjs with Node's built-in test runner.
// Used instead of a glob in package.json because glob patterns need Node 21+, and this project supports Node 20.
const fs = require('fs'), path = require('path'), { spawnSync } = require('child_process');
const dir = path.resolve(__dirname, '..', 'tests');
const files = fs.readdirSync(dir).filter(f => f.endsWith('.test.mjs')).sort().map(f => path.join(dir, f));
if (!files.length) { console.error('No test files found in tests/'); process.exit(1); }
const r = spawnSync(process.execPath, ['--test', ...files], { stdio: 'inherit' });
process.exit(r.status === null ? 1 : r.status);
