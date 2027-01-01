# Contributing

Bug reports are the most useful contribution, above all reports about a site where the overlay does not
appear or shows the wrong text. Every site builds its player differently.

## How this repository works

The extension is developed in a private repository. The source of each store release is published here, so
`main` matches the version in the Chrome Web Store, not work in progress. An accepted change goes into the
next store release and appears here with it.

For anything larger than a small fix, please open an issue before writing code.

## Reporting a bug

Use the [bug form](https://github.com/noffybtw/subtitle-translator-extension/issues/new?template=bug_report.yml). What helps most:

- the site and, if it is public, a link to the video;
- browser and version (`chrome://version`), extension version (`chrome://extensions`);
- subtitle language and target language;
- what you saw and what you expected.

Please do not post your DeepL key, or private text from a page, in an issue. Security problems go through
[SECURITY.md](SECURITY.md).

## Running it locally

1. Clone the repository.
2. Open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and pick `extension/`.
3. After an edit, press the reload button of the extension and reload the page.

There is no build step and nothing to install. Checks, with Node 22 and Python 3:

```
npm test
node test/unit.js
python3 build/pack.py && python3 build/pack.py --verify
python3 scripts/check_results.py --approved docs/approved-figures.txt
```

CI runs the same commands on every pull request.

## Code rules

- Plain JavaScript, Manifest V3, no runtime dependencies, no bundler.
- Subtitle text, page text and translator answers are untrusted. They reach the page only through `textContent` or `createTextNode`, never through `innerHTML`.
- No new permission, host or network request without an issue that explains why. `extension/PRIVACY.md` has to stay true.
- A new interface string needs all 16 languages; `test/unit_i18n.js` fails otherwise.
- The unit tests cut code out of the shipped files by section headers and function names. If you rename one, update the test in the same change.
- A fix comes with a test that fails without it, when the code can be tested without a browser. If it cannot, say in the pull request what you checked by hand and where.

## License

By contributing you agree that your contribution is released under the [MIT license](LICENSE) of this repository.
