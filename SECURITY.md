# Security policy

## Supported versions

Only the latest version in the Chrome Web Store gets fixes. Chrome updates installed copies by itself.

## Reporting a vulnerability

Please do not open a public issue. Use GitHub's private form:
[Report a vulnerability](https://github.com/noffybtw/subtitle-translator-extension/security/advisories/new).

Include the extension and browser version, the steps or a test page that shows the problem, and what an
attacker gains from it.

## What is in scope

The extension reads text it does not control: subtitles, page text, translator answers, imported word lists.
Of most interest are:

- text from a page, a subtitle file, an import or a translator that is executed or rendered as markup;
- a page that reads the saved words, the settings or the DeepL key;
- text that leaves the device in a way [extension/PRIVACY.md](extension/PRIVACY.md) does not describe;
- typing translation working in a field it must not read, for example a password or payment field.

## Out of scope

- Problems in Chrome, DeepL, SponsorBlock or the sites themselves.
- Attacks that need a modified copy of the extension or control of the browser profile.
