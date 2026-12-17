const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

function walkFiles(dir, exts, baseDir, out = []) {
  if (!fs.existsSync(dir)) return out;
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) {
      if (ent.name === 'node_modules' || ent.name === '.git') continue;
      walkFiles(full, exts, baseDir, out);
    } else if (ent.isFile()) {
      const ext = path.extname(ent.name).toLowerCase();
      if (exts.size === 0 || exts.has(ext)) {
        const buf = fs.readFileSync(full);
        const gz = zlib.gzipSync(buf, { level: 9 });
        out.push({
          file: path.relative(baseDir, full).replace(/\\/g, '/'),
          rawBytes: buf.length,
          gzipBytes: gz.length,
          rawKb: Number((buf.length / 1024).toFixed(2)),
          gzipKb: Number((gz.length / 1024).toFixed(2)),
        });
      }
    }
  }
  return out;
}

function measureBundleDirs(rootDir, dirs, extList = ['.js', '.mjs', '.cjs', '.css', '.wasm']) {
  const exts = new Set(extList.map((e) => (e.startsWith('.') ? e.toLowerCase() : '.' + e.toLowerCase())));
  const files = [];
  for (const d of dirs) {
    const abs = path.resolve(rootDir, d);
    walkFiles(abs, exts, rootDir, files);
  }
  files.sort((a, b) => b.gzipBytes - a.gzipBytes);
  const totalRawBytes = files.reduce((s, f) => s + f.rawBytes, 0);
  const totalGzipBytes = files.reduce((s, f) => s + f.gzipBytes, 0);
  return {
    filesCount: files.length,
    totalRawBytes,
    totalGzipBytes,
    totalRawKb: Number((totalRawBytes / 1024).toFixed(2)),
    totalGzipKb: Number((totalGzipBytes / 1024).toFixed(2)),
    files,
  };
}

function evaluateBudget(report, { maxGzipKb = 0, maxRawKb = 0 } = {}) {
  const breaches = [];
  if (maxGzipKb > 0 && report.totalGzipKb > maxGzipKb) {
    breaches.push(`Gzip bundle size ${report.totalGzipKb} KB exceeds budget ${maxGzipKb} KB (+${(report.totalGzipKb - maxGzipKb).toFixed(2)} KB)`);
  }
  if (maxRawKb > 0 && report.totalRawKb > maxRawKb) {
    breaches.push(`Raw bundle size ${report.totalRawKb} KB exceeds budget ${maxRawKb} KB (+${(report.totalRawKb - maxRawKb).toFixed(2)} KB)`);
  }
  return {
    passed: breaches.length === 0,
    breaches,
  };
}

module.exports = {
  measureBundleDirs,
  evaluateBudget,
};
