# BundleGuard CI — PR Bundle Size & Gzip Budget Blocker

Catch JavaScript & CSS bundle bloat **before merge**. **BundleGuard CI** measures exact raw and level-9 gzip sizes across your build output in under 1 second with **zero external npm dependencies** and posts a clean size table directly on Pull Requests.

## Quick Start

```yaml
name: Bundle Budget
on: [pull_request]

jobs:
  bundle-guard:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - run: npm ci && npm run build
      - uses: ahguldas-byte/bundleguard-ci-action@v1.0.0
        with:
          dist_dir: 'dist'
          max_gzip_kb: '200'
          github_token: ${{ secrets.GITHUB_TOKEN }}
```

## Features
- **Zero-Dependency Native Gzip (Level 9):** No installs, no external servers, runs in milliseconds on your GitHub runner.
- **Per-Asset PR Breakdown Table:** Highlights the largest `.js`, `.mjs`, `.css`, and `.wasm` chunks right in the PR conversation.
- **Hard CI Size Budgets:** Automatically fails PR checks when `max_gzip_kb` or `max_raw_kb` is exceeded.
- **Optional Team Pro ($19/mo):** Monorepo multi-directory budgets (`extra_dirs`) and JSON metrics artifact export (`report_file`).
