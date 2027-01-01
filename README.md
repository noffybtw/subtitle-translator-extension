# subtitle-translator-extension - hover a word in video subtitles and see its translation

[![ci](https://github.com/noffybtw/subtitle-translator-extension/actions/workflows/ci.yml/badge.svg)](https://github.com/noffybtw/subtitle-translator-extension/actions/workflows/ci.yml)

Source of the Chrome extension **Subtitle Translator**, version 1.22.0, as published in the
[Chrome Web Store](https://chromewebstore.google.com/detail/floomboamhlmkalghefpabefhciknllf):
2,000+ installs, 4.8 rating (store figures, see the store page).

## What it does
People who learn a language by watching videos meet words they do not know in the subtitles.
The extension draws the subtitles of an HTML5 video as its own overlay: hover a word to see its
translation, switch on a second line with the translation of the whole cue, save words and phrases,
then train them as cards in the extension's trainer page with stats and CSV/XLSX export.
Translation runs on Chrome's built-in on-device translator; a DeepL key of your own is optional. The same
package runs in Microsoft Edge (version 148 or later), without the AI explanations.
The UI is in 16 languages [R12]; the store listing has 17 Chrome locale folders [R11] (Portuguese has two, `pt_BR` and `pt_PT`).

## Architecture
```mermaid
flowchart LR
  V[video + text tracks] --> C[content.js: cue reader, word splitter, translation cache]
  C --> U[overlay UI, shadow DOM]
  C <--> B[background.js: translate providers, translator instances]
  B --> T[translation backends, user-supplied key]
  U --> S[study.js: cards, stats in storage]
  P[popup.js: settings] --> C
```
`content.js` reads cues from `<track>` text tracks or, for players without tracks, from the
player's own subtitle element, cleans them (tags, karaoke stamps, entities) and splits them into
words. The overlay lives in a closed shadow root over the video and builds every word with
`createElement` / `textContent`. `background.js` (the MV3 service worker) talks to Chrome's
Translator, Language Detector and Prompt APIs where a content script cannot, and to DeepL only
when the user has entered a key. `study.js` is the trainer page, `popup.js` the settings.
No server of the developer is involved in translation. More in [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Key decisions
| Decision | Options considered | Why this one | Trade-off |
|---|---|---|---|
| Draw subtitles in an own overlay and hide the native rendering | translate the native cue box in place | every word must be a hover target, and players style their cue boxes in incompatible ways | each player family needs a selector or the geometry heuristic to find its subtitle element |
| Chrome's on-device Translator by default, DeepL only with the user's own key | a hosted translation API paid by the developer | no account, no server, subtitle text stays on the device unless the user adds a key | quality and language pairs depend on the user's Chrome; the first model download takes minutes |
| Translate a hovered word inside its cue (marked with brackets), fall back to the single word | translate the word alone | ambiguous words (homographs, Hebrew without vowel points) need the sentence | one extra request per word when the cue is slow; bracket loss is detected and falls back |
| Plain MV3 JavaScript, no bundler, no TypeScript | a TS/bundler build | the published code is what reviewers and users read; the repo is the store build | no static types; checks live in unit tests |
| Unit tests run slices of the shipped files in `node:vm` | a test copy of the logic; a browser test runner in CI | tests exercise exactly the code that ships, offline, without a browser | slices are cut by section markers, so a renamed marker breaks the test loudly |
| Closed shadow root for overlay, cards and menus | normal DOM nodes | pages cannot restyle or read the overlay (saved words, tooltip text) | tests need a debug hook to reach the root |

## How quality is checked
- Tests: `npm test` (= `node --test`) runs the unit files and the new tests; 25 tests passed [R9]. The unit files run their own check harness: 1562 checks [R10] in `node test/unit.js` (every unit suite in one process).
- Bad sample: a cue whose text is an `<img src=x onerror=...>` tag must end up as text, never as HTML: [test/overlay_xss.test.js](test/overlay_xss.test.js) runs the real `Overlay.prototype.paint` and the DUAL translation line (fresh and cached translation) from `extension/content.js` on a fake DOM whose `innerHTML`, `outerHTML` and `insertAdjacentHTML` are traps; the escaped form (`&lt;img ...&gt;`) stays literal text, a raw tag is dropped by the cue cleaner. Each new test was shown red on a deliberately broken copy (`innerHTML` instead of `textContent`, cleaner keeping tags, manifest drift).
- Store build pinned: [test/store_build.test.js](test/store_build.test.js) checks the manifest version, permissions, host permissions, referenced files and the locale folders, and that typed text to DeepL stays switched off in this build (`deepl-user-text` in `extension/features.js`).
- Eval: no eval: the extension has no model output of its own to grade.
- Cost and latency: no live run; nothing here calls a paid API.
- CI: GitHub Actions in the official Node 22 image, unit tests, store zip build and `--verify`, results check, offline, no secrets.

## Failure modes and limits
- Nothing in CI runs a browser. The unit tests run code slices in `node:vm` with stubs: Chrome's Translator, Language Detector and Prompt APIs, DeepL, SponsorBlock and the player DOM are mocked, never called live. Behaviour on real sites was checked by hand during development and is not reproduced here.
- Browser (Selenium) tests and local test pages are not in this repo. The pure functions of typing translation (`typing-core.js`) and the in-cue word translation are covered by `test/unit_typing.js` and `test/unit_words.js`; field writing, the controller and the early key hook (`typing-write.js`, `typing.js`, `typing-early.js`) need a browser and have no test here.
- The public tree equals the store build 1.22.0 token for token; only comments were reworded into English. That comparison is made against the uploaded store package at every release and is not reproducible from this repo alone.
- Code strings are unchanged, so some developer console messages (debug report, a few warnings) are still in Russian, and `ru` / `uk` UI strings sit next to the other locales in the code.
- The overlay XSS test proves the text path of `paint` and the DUAL line; the tooltip, the card on sites and page translation also use `textContent`, but they are not under the same test.
- Udemy and Disney+ selectors come from public descriptions and were not checked on the sites; BBC iPlayer support is a beta. Players inside a closed shadow root cannot be read at all, the popup says so.
- The CI image tag `node:22-bookworm` is not pinned by digest.
- Pronunciation uses the browser's `speechSynthesis` with the default voice for the language. In desktop Chrome that can be a network voice (the "Google ..." voices), which sends the spoken word to Google. `extension/PRIVACY.md` does not mention this yet; that is still open in 1.22.0. This was not run in a browser here.
- Store figures (installs, rating) come from the store, not from a command in this repo.

## Run it
- Install from the [Chrome Web Store](https://chromewebstore.google.com/detail/floomboamhlmkalghefpabefhciknllf), or load it unpacked: open `chrome://extensions`, turn on Developer mode, "Load unpacked", pick the `extension/` folder. Needs Chrome 138 or later on a desktop for the on-device translator.
- Tests: `npm test` (or `node --test`), then `node test/unit.js` for the full check list; Node 22, no dependencies to install.
- Store zip: `python3 build/pack.py` writes `dist/subtitle-translator-<version>.zip`; `--verify` compares it with `extension/`.

## Privacy
Summary of [extension/PRIVACY.md](extension/PRIVACY.md) (English and Russian): settings and the
saved word list stay in `chrome.storage` on the device; key bindings sync through
`chrome.storage.sync`, and an optional backup, started by the user, copies the saved word list to
`chrome.storage.sync`. Translation runs on Chrome's on-device models; text goes to DeepL only if the
user enters their own key. With ad skipping on, only the first four characters of a hash of the
YouTube video id go to SponsorBlock. On uninstall Chrome opens the developer's feedback page with the
extension version in the link and nothing else. No analytics, no tracking.
Not in the policy yet: pronunciation uses the browser's `speechSynthesis` with the default voice
for the language, and in desktop Chrome that can be a network ("Google ...") voice that sends the
spoken word to Google; still open in 1.22.0.

## Project
- Maintainer: Yaroslav Kostyk, author of the extension and publisher of the store listing.
- [CHANGELOG.md](CHANGELOG.md) - versions since 1.0.0. The source here is updated with each store release.
- Bugs and ideas: [issues](https://github.com/noffybtw/subtitle-translator-extension/issues). A site where the overlay does not work is the most useful report.
- [CONTRIBUTING.md](CONTRIBUTING.md) - how to run, test and change the code. [SECURITY.md](SECURITY.md) - how to report a vulnerability privately.

## Stack
- Plain JavaScript (Manifest V3), no runtime dependencies; Chrome built-in Translator, Language Detector and Prompt APIs
- Node 22 built-in `node --test` and `node:vm` - tests only
- Python 3 standard library - `build/pack.py` (store zip) and `scripts/check_results.py` (README numbers)

## How this was built
Designed and reviewed by Yaroslav Kostyk; code written with Claude Code agents under review (see commit trailers).

## License
MIT for the code. Bundled word lists and a few ad-hiding CSS selectors keep their own licenses, see [extension/CREDITS.md](extension/CREDITS.md) and [docs/ATTRIBUTION.md](docs/ATTRIBUTION.md).
