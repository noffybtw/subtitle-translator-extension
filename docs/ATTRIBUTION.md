# Attribution

## Listed in the extension

Third-party data with source links and licenses is listed in
[extension/CREDITS.md](../extension/CREDITS.md) (shipped inside the store build):

- `extension/data/en-common.txt` - English word frequency list from wordfreq, CC BY-SA 4.0.
- The 2000-word TV and film list inside `extension/content.js` - English Wiktionary, Frequency lists/TV/2006, CC BY-SA.
- SponsorBlock segment data is fetched at run time, not bundled; it is CC BY-NC-SA 4.0.

## Ad-hiding selectors

The array `AD_BLOCKS` in `extension/content.js` holds CSS selectors for ad containers on YouTube pages. They are
taken from public filter lists:

- [EasyList](https://easylist.to/), by The EasyList authors, dual licensed GPL-3.0-or-later and CC BY-SA 3.0 or later; used here under CC BY-SA.
- [AdGuard Filters](https://github.com/AdguardTeam/AdguardFilters), GPL-3.0: the `ytd-display-ad-renderer` selector.

The comment above the array names both lists. `extension/CREDITS.md` of 1.22.0 does not list them yet.

## Scope of the MIT license

The MIT license in [LICENSE](../LICENSE) covers the extension's own code, not the lists and selectors above.
