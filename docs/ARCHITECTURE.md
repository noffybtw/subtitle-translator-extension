# Architecture

Manifest V3 extension, plain JavaScript, no build step: the files in `extension/` are the files in
the store zip (`build/pack.py` packs them as they are, without `PRIVACY.md`).

## Files

| File | Runs in | Role |
|---|---|---|
| `manifest.json` | - | permissions `storage`, `activeTab`, `contextMenus`; hosts: the two DeepL API hosts only |
| `features.js` | content script, popup | one place that says which features are enabled in this build |
| `keymap.js` | content script, popup, welcome | hotkey table, defaults, parsing, conflicts; the printed letter on Latin layouts, the key position (`KeyboardEvent.code`) on others; texts for Microsoft Edge |
| `content.js` | every frame (`<all_urls>`) | subtitles, overlay, tooltip, saved words, translation on sites, page translation, ad skip; holds the translation cache |
| `typing-core.js`, `typing-write.js`, `typing.js`, `typing-early.js` | every frame | typing translation: translate what you type in a page field (pure functions, field writing, controller, early keydown hook) |
| `background.js` | service worker | Translator / Language Detector / Prompt API where a content script has no access (it keeps translator instances, not translations), DeepL with the user's key, SponsorBlock segments, context menu, install defaults |
| `popup.html`, `popup.js` | action popup | engine status, saved words, per-site switch, hotkeys, DeepL key, settings |
| `study.html`, `study.js` | extension page | spaced-repetition cards, quiz, list, stats, CSV / XLSX / print export, import |
| `welcome.html`, `welcome.js` | extension page | first-run page: asks for the target language when it cannot tell, downloads the translation pack on a click, opens a sample video |
| `ui-lang.js`, `theme-boot.js`, `ui.css` | extension pages | UI language and theme before first paint, shared design tokens |
| `_locales/*/messages.json` | store, context menu | store name and description per locale, and the two context-menu labels (translate page, remove page translation) |
| `data/en-common.txt` | service worker | 5000 frequent English words for the "Rare words" option |

## content.js sections

The file is split by section headers (`/* ===== n. name ===== */`); the unit tests cut code out
of the shipped file by these headers, so the tests run exactly what ships.

1. translator adapter: frame Translator first, service worker as fallback, per-path cooldowns, phrase translation (DeepL or the on-device model for saved phrases).
2. cue extractor: `cleanCueText` strips tags, karaoke stamps and ASS overrides and decodes entities; DOM cue source for players that draw subtitles themselves (known selectors, then a geometry heuristic, shadow trees for BBC iPlayer). The page's own subtitles win over a track nobody turned on, and the native line is hidden only while the overlay shows its text.
3. tokenizer: words, numbers and punctuation; Hebrew marks; `Intl.Segmenter` for Japanese and Chinese.
4. overlay renderer: one overlay per `<video>` in a closed shadow root; `paint()` builds word spans with `createElement` and `textContent`, the DUAL line is one text node; tooltip, settings panel, toasts.
5. mode toggle and keys; 6. video scanner; 7. translation on sites (selection card) and 7b. bilingual page translation; 8. ad skip on YouTube (player state + SponsorBlock segments).

## Data flow

```mermaid
sequenceDiagram
  participant Page as page video
  participant CS as content.js
  participant SW as background.js
  participant TR as Chrome Translator (on device)
  Page->>CS: cue text (textTracks or player DOM)
  CS->>CS: cleanCueText, tokenize, paint (text nodes only)
  CS->>TR: translate word in its cue (frame)
  alt Translator not available in the frame
    CS->>SW: sub-translate
    SW->>TR: translate
  end
  CS->>CS: tooltip / DUAL line via textContent
```

## Untrusted input

Subtitle text, page text and translator answers all come from outside the extension. They reach the
DOM only through `textContent` and `createTextNode`; SVG icons are built with `createElementNS`
(no markup strings, which also keeps sites with Trusted Types working). The bad-sample test in
`test/overlay_xss.test.js` pins this for the cue line and the DUAL line.

## Storage

`chrome.storage.local`: settings, saved words, per-site settings, statistics, typing settings.
`chrome.storage.sync`: hotkey differences from the defaults and an optional backup copy of the word list.
See `extension/PRIVACY.md` for what leaves the device.
