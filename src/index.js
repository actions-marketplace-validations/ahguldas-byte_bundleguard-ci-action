const fs = require('fs');
const path = require('path');
const { measureBundleDirs, evaluateBudget } = require('./measure');

const POLAR_ORG_ID = '851767e0-8e67-4d0e-aa95-508a41d0eb48';
const PRO_CHECKOUT_URL = 'https://buy.polar.sh/polar_cl_7t617fIOXZhZTXFLICPVKfKIMDsspEBmMT4o10ZKqL2';

function getInput(name, def = '') {
  const key = 'INPUT_' + name.replace(/ /g, '_').toUpperCase();
  return (process.env[key] ?? def).trim();
}

function setOutput(name, value) {
  const outPath = process.env.GITHUB_OUTPUT;
  if (outPath) fs.appendFileSync(outPath, `${name}=${value}\n`, 'utf8');
}

async function validatePolarLicense(key) {
  if (!key || key.length < 8) return false;
  try {
    const res = await fetch('https://api.polar.sh/v1/customer-portal/license-keys/validate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ key, organization_id: POLAR_ORG_ID, benefit_id: '488e42fc-7765-4a6c-9d4a-ad0750e72dea' }),
    });
    if (!res.ok) return false;
    const data = await res.json();
    const st = String(data.status || '').toLowerCase();
    return st === 'granted';
  } catch (_) {
    return false;
  }
}

async function postPrComment(token, body) {
  const repo = process.env.GITHUB_REPOSITORY;
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!token || !repo || !eventPath || !fs.existsSync(eventPath)) return;
  try {
    const ev = JSON.parse(fs.readFileSync(eventPath, 'utf8'));
    const prNumber = ev?.pull_request?.number || ev?.number;
    if (!prNumber) return;
    await fetch(`https://api.github.com/repos/${repo}/issues/${prNumber}/comments`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'application/vnd.github+json',
        'Content-Type': 'application/json',
        'User-Agent': 'BundleGuard-CI/1.0',
      },
      body: JSON.stringify({ body }),
    });
  } catch (_) {}
}

async function main() {
  const workspace = process.env.GITHUB_WORKSPACE || process.cwd();
  const distDir = getInput('dist_dir', 'dist');
  const exts = getInput('extensions', '.js,.mjs,.cjs,.css,.wasm').split(',').map((s) => s.trim()).filter(Boolean);
  const maxGzipKb = parseFloat(getInput('max_gzip_kb', '250')) || 0;
  const maxRawKb = parseFloat(getInput('max_raw_kb', '0')) || 0;
  const failOnBudget = getInput('fail_on_budget', 'true').toLowerCase() !== 'false';
  const githubToken = getInput('github_token', '');
  const licenseKey = getInput('license_key', '');
  const extraDirsRaw = getInput('extra_dirs', '');
  const reportFile = getInput('report_file', '');

  const isPro = await validatePolarLicense(licenseKey);
  const dirs = [distDir];
  if (extraDirsRaw) {
    if (isPro) {
      dirs.push(...extraDirsRaw.split(',').map((s) => s.trim()).filter(Boolean));
    } else {
      console.log(`::warning::extra_dirs monorepo auditing requires BundleGuard CI Pro (${PRO_CHECKOUT_URL}).`);
    }
  }

  const report = measureBundleDirs(workspace, dirs, exts);
  const check = evaluateBudget(report, { maxGzipKb, maxRawKb });

  console.log(`BundleGuard CI measured ${report.filesCount} file(s): Raw ${report.totalRawKb} KB | Gzip ${report.totalGzipKb} KB.`);
  for (const b of check.breaches) {
    console.log(`::error::${b}`);
  }

  if (reportFile) {
    if (isPro) {
      const p = path.resolve(workspace, reportFile);
      fs.writeFileSync(p, JSON.stringify({ ...report, budget: check }, null, 2), 'utf8');
    } else {
      console.log(`::warning::report_file export requires BundleGuard CI Pro (${PRO_CHECKOUT_URL}).`);
    }
  }

  setOutput('total_raw_kb', String(report.totalRawKb));
  setOutput('total_gzip_kb', String(report.totalGzipKb));
  setOutput('files_count', String(report.filesCount));
  setOutput('status', check.passed ? 'pass' : 'fail');

  if (githubToken) {
    const lines = [
      `### ${check.passed ? '📦' : '🚨'} BundleGuard CI — Bundle Size Report`,
      `- **Total Gzip Size:** \`${report.totalGzipKb} KB\`${maxGzipKb > 0 ? ` (Budget: \`${maxGzipKb} KB\`)` : ''}`,
      `- **Total Raw Size:** \`${report.totalRawKb} KB\` across \`${report.filesCount}\` file(s)`,
    ];
    if (check.breaches.length) {
      lines.push('', ...check.breaches.map((b) => `- ❌ ${b}`));
    }
    if (report.files.length) {
      lines.push('', '| Asset | Raw | Gzip (lvl 9) |', '|---|---:|---:|');
      for (const f of report.files.slice(0, 15)) {
        lines.push(`| \`${f.file}\` | ${f.rawKb} KB | **${f.gzipKb} KB** |`);
      }
    }
    await postPrComment(githubToken, lines.join('\n'));
  }

  if (!check.passed && failOnBudget) {
    process.exitCode = 1;
  }
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
