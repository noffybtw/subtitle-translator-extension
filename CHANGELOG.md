# Changelog

Versions of the extension as packaged for the Chrome Web Store. A date is the day the store package was
built, not the day the store approved it. This repository was created with 1.21.0; entries before that are
written from the development history and the archived packages, and their source is not in this repository.

## 1.22.0 - 2026-12-24

- If the translator does not start, the tooltip, the popup and the welcome page say what happened and what to do next. "Not supported" is shown only when Chrome itself says so. Another language can be picked right in the tooltip.
- After a few seconds of silence a line says what the extension is waiting for. A slow download counts from its last progress, not from its start.
- The welcome page asks for the target language when it cannot tell, has a "Try it on a video" button and a hint to reload tabs that were open before the install.
- Shortcuts follow the letter printed on the key on QWERTZ and AZERTY keyboards. A shortcut recorded on such a keyboard has to be recorded again.
- Fullscreen on plain `<video>` players is no longer dropped.
- The player's own subtitles are hidden only while the extension shows their text. Picture subtitles are left alone.
- Subtitles turned off in the player stay off; Alt+S turns them back on.
- The overlay is visible when the player sits in a modal dialog or a popover.
- Prime Video, Udemy and Disney+ caption nodes. Prime Video was checked on a trailer; Udemy and Disney+ come from public descriptions and were not checked on the sites.
- Background videos (muted, looped, no controls) no longer get buttons.
- The ad skip presses the same Skip button at most once in 2 seconds.
- Texts about DeepL describe the current Developer plan (1M characters once) instead of the closed Free plan.

## 1.21.1 - 2026-12-22

- Microsoft Edge 148+: the popup, the tooltip and the welcome page say what works there. AI explanations are not offered in Edge, because stable Edge has no Prompt API.
- Traditional Chinese is the default target language for Taiwan, Hong Kong and Macau.
- The review request shows after 3 saved words instead of 10, never on the first day.

## 1.21.0 - 2026-12-16

- Typing translation: Alt+T replaces the text in a page field with its translation, Alt+T again brings the original back. Optional auto mode for chat boxes. It runs on Chrome's on-device translator and skips password, payment, login and similar fields.
- Japanese and Chinese subtitles are split into words.
- The subtitle language of a site can be set in the popup.
- Up to two other meanings under a word, and a "Meaning in context" button where Chrome's built-in AI is available.
- The welcome page downloads the translation pack with a progress bar.
- Includes 1.20.1.

## 1.20.1 - 2026-12-14

Not published on its own, shipped with 1.21.0.

- Switches stay yellow under Chromium's "Auto Dark Mode for Web Contents" flag.

## 1.20.0 - 2026-11-14

- "Translate page" in the context menu: each paragraph keeps its original and gets the translation under it. New permission: `contextMenus`.
- "Skip ads in videos" also hides ad blocks on YouTube pages and marks sponsor segments on the progress bar.
- The interface is in 16 languages: French, Italian, Turkish, Japanese, Korean, Indonesian, Simplified and Traditional Chinese were added.
- Readable drop-down lists in the dark theme, a five-step welcome page, a feedback page on uninstall (the link carries only the version).
- Includes 1.19.0.

## 1.19.0 - 2026-11-03

Not published on its own, shipped with 1.20.0.

- Players that draw subtitles inside shadow DOM (BBC iPlayer, beta) get the overlay.

## 1.18.0 - 2026-11-02

- Translation on sites recognises Latin-script languages by their own letters when Chrome's language detector is missing or unsure.
- "Skip ads in videos", off by default: YouTube ads are muted, sped up and skipped; sponsor segments are skipped by SponsorBlock data, with an Undo button.

## 1.17.0 - 2026-10-22

- A word is translated by the meaning of its subtitle line in every language, not only in Hebrew.
- Interface in Spanish, German, Portuguese, Polish and Czech.
- Fixed: Latin text on pages with a Russian interface was treated as Russian.
- Fixed: input methods for Japanese, Chinese and Korean in the language search; the card could leave the window.

## 1.16.0 - 2026-10-13

- Language menu in the translation card on sites: source and target language, search, recent languages.
- A missing language pack has a Download button with progress.

## 1.15.0 - 2026-10-11

- Subtitles without a language label are no longer assumed to be English: the language comes from the site or from Chrome's language detector.
- Hebrew words are translated inside their line.
- The popup explains in plain words why the translator or the AI is unavailable.
- Listen and Copy buttons in the card on sites.
- Fixed: with English as the target language the popup showed "Translator: unavailable" on a working Chrome.

## 1.14.1 - 2026-10-03

- Mac key names (Option, Cmd) in shortcut labels.

## 1.14.0 - 2026-09-30

- Rare words: an optional small translation above uncommon English words.
- Quiz mode in the trainer, remappable shortcuts, translation of selected text on any site (optional).
- Ukrainian interface and an interface language switch.
- Numbers such as 45,000 or 10:30 are one token.
- Fixed: a single word could fail to translate while the whole line translated fine.

## 1.13.0 - 2026-09-13

- Backup of the word list to a file, and import from a file or a CSV.

## 1.12.0 - 2026-09-07

- Light, dark and system theme.

## 1.11.0 - 2026-09-06

- Settings remembered per site, subtitle language picked by hand, corner for the buttons. New permission: `activeTab`. Packages for 1.7 to 1.10 were not archived, so their changes are counted here.

## 1.6.0 - 2026-09-04

- Trainer page with cards, list, statistics and export; pronunciation (Alt+D); marks on rare words.

## 1.5.0 - 2026-09-03

- The list can be cleared with undo; the model download shows its state; a hint when the player has no subtitles on.

## 1.4.0 - 2026-09-01

- A second click removes a saved word, Alt+Z undoes it; the word list can be searched in the popup; translations next to saved words.

## 1.3.0 - 2026-08-31

- Drag across words to save a phrase; date and type columns in the CSV export.

## 1.2.0 - 2026-08-31

- Open tabs and the popup share one word list and no longer overwrite each other's changes.

## 1.1.2 - 2026-08-31

- Support link in the popup and on the welcome page.

## 1.1.1 - 2026-08-31

- After an update of the extension an open page asks for a reload.

## 1.1.0 - 2026-08-30

- Welcome page.

## 1.0.0 - 2026-08-30

- First package: hover translation with Chrome's on-device translator, dual subtitles, AI explanation of a phrase, optional DeepL key, saved words with CSV export.
