# Results
Every number in README.md comes from a row below. Raw output of each run is in results/<run-id>/.
The store figures in README.md (installs, rating) are not measurements of this repo; they are listed in docs/approved-figures.txt.

| ID | Metric | Value | Unit | Command | Date (UTC) | Environment | Commit | Raw |
|----|--------|-------|------|---------|------------|-------------|--------|-----|
| R1 | tests passed | 19 | tests | `node --test` | 2026-12-16 | E1 | root commit (tree as committed) | results/20261216-tests/node-test.txt |
| R2 | unit harness checks passed | 944 | checks | `node test/unit.js` | 2026-12-16 | E1 | root commit (tree as committed) | results/20261216-tests/unit-checks.txt |
| R3 | Chrome locale folders | 17 | folders | `node -e "console.log(require('fs').readdirSync('extension/_locales').length)"` | 2026-12-16 | E1 | root commit (tree as committed) | results/20261216-locales/locales.txt |

## Environments
E1: Linux x86_64, 6 vCPU, 11 GB RAM, Node 22.23.4 (results/20261216-tests/node-version.txt), no dependencies installed; no browser, no network

## Live-call budget
Cap for this repo: 0 calls. Used: 0 (run ids: none). Provider: none - this repo makes no LLM call.
Calls that failed or were retried count toward the cap.
