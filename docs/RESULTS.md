# Results
Every number in README.md comes from a row below. Raw output of each run is in results/<run-id>/.
The store figures in README.md (installs, rating) are not measurements of this repo; they are listed in docs/approved-figures.txt.

| ID | Metric | Value | Unit | Command | Date (UTC) | Environment | Commit | Raw |
|----|--------|-------|------|---------|------------|-------------|--------|-----|
| R1 | tests passed | 19 | tests | `node --test` | 2026-12-16 | E1 | root commit (tree as committed) | results/20261216-tests/node-test.txt |
| R2 | unit harness checks passed | 944 | checks | `node test/unit.js` | 2026-12-16 | E1 | root commit (tree as committed) | results/20261216-tests/unit-checks.txt |
| R3 | Chrome locale folders | 17 | folders | `node -e "console.log(require('fs').readdirSync('extension/_locales').length)"` | 2026-12-16 | E1 | root commit (tree as committed) | results/20261216-locales/locales.txt |
| R4 | tests passed | 23 | tests | `node --test` | 2026-12-17 | E1 | df68e94 | results/20261217-tests/node-test.txt |
| R5 | unit harness checks passed | 1342 | checks | `node test/unit.js` | 2026-12-17 | E1 | df68e94 | results/20261217-tests/unit-checks.txt |
| R6 | Chrome locale folders | 17 | folders | `node -e "console.log(require('fs').readdirSync('extension/_locales').length)"` | 2026-12-17 | E1 | df68e94 | results/20261217-locales/locales.txt |
| R7 | UI languages | 16 | languages | `node -e "const vm=require('vm'),c=vm.createContext({});vm.runInContext(require('fs').readFileSync('extension/ui-lang.js','utf8'),c);console.log(c.SubtitleUiLang.LANGS.length)"` | 2026-12-17 | E1 | df68e94 | results/20261217-locales/ui-languages.txt |
| R8 | store zip differences from extension/ | 0 | files | `python3 build/pack.py && python3 build/pack.py --verify` | 2026-12-17 | E1 | df68e94 | results/20261217-tests/pack-verify.txt |
| R9 | tests passed | 25 | tests | `node --test` | 2027-01-01 | E1 | c00d362 | results/20270101-tests/node-test.txt |
| R10 | unit harness checks passed | 1562 | checks | `node test/unit.js` | 2027-01-01 | E1 | c00d362 | results/20270101-tests/unit-checks.txt |
| R11 | Chrome locale folders | 17 | folders | `node -e "console.log(require('fs').readdirSync('extension/_locales').length)"` | 2027-01-01 | E1 | c00d362 | results/20270101-locales/locales.txt |
| R12 | UI languages | 16 | languages | `node -e "const vm=require('vm'),c=vm.createContext({});vm.runInContext(require('fs').readFileSync('extension/ui-lang.js','utf8'),c);console.log(c.SubtitleUiLang.LANGS.length)"` | 2027-01-01 | E1 | c00d362 | results/20270101-locales/ui-languages.txt |
| R13 | store zip differences from extension/ | 0 | files | `python3 build/pack.py && python3 build/pack.py --verify` | 2027-01-01 | E1 | c00d362 | results/20270101-tests/pack-verify.txt |

## Environments
E1: Linux x86_64, 6 vCPU, 11 GB RAM, Node 22.23.4 (results/20261216-tests/node-version.txt, results/20261217-tests/node-version.txt, results/20270101-tests/node-version.txt), no dependencies installed; no browser, no network

## Live-call budget
Cap for this repo: 0 calls. Used: 0 (run ids: none). Provider: none - this repo makes no LLM call.
Calls that failed or were retried count toward the cap.
