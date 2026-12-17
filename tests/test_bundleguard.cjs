const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { measureBundleDirs, evaluateBudget } = require('../src/measure');

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'bndguard-'));
fs.mkdirSync(path.join(tmp, 'dist'));
fs.writeFileSync(path.join(tmp, 'dist', 'app.js'), 'console.log("hello");\n'.repeat(2500), 'utf8');
fs.writeFileSync(path.join(tmp, 'dist', 'style.css'), 'body{color:#000}\n'.repeat(1200), 'utf8');
fs.writeFileSync(path.join(tmp, 'dist', 'notes.txt'), 'ignored', 'utf8');

const rep = measureBundleDirs(tmp, ['dist']);
assert.strictEqual(rep.filesCount, 2);
assert.ok(rep.totalRawKb > 60, `Expected >60 KB raw, got ${rep.totalRawKb}`);
assert.ok(rep.totalGzipKb > 0 && rep.totalGzipKb < 5, `Expected compact gzip, got ${rep.totalGzipKb}`);

assert.strictEqual(evaluateBudget(rep, { maxGzipKb: 10 }).passed, true);
assert.strictEqual(evaluateBudget(rep, { maxRawKb: 10 }).passed, false);

fs.rmSync(tmp, { recursive: true, force: true });
console.log('BUNDLEGUARD_CI_ALL_TESTS_PASSED');
