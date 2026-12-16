# Third-party content

## English frequency word list

The extension bundles a list of the 2000 most frequent English word forms in
television and film dialogue. It is one half of the optional “Mark rare words”
setting: a word is treated as already familiar if it appears in this list **or** if
the viewer has already met it often enough in the subtitles they actually watched.
The second half is counted locally on the viewer's own machine and is what makes the
setting work in languages other than English, where no bundled list exists.

- **Source:** English Wiktionary, *Frequency lists/TV/2006* - a frequency count
  over 29,213,800 words of TV and movie scripts and transcripts.
  https://en.wiktionary.org/wiki/Wiktionary:Frequency_lists/TV/2006
- **Licence:** Creative Commons Attribution-ShareAlike
  (https://creativecommons.org/licenses/by-sa/4.0/), per the Wiktionary footer:
  “Text is available under the Creative Commons Attribution-ShareAlike License;
  additional terms may apply.”
- **Changes made:** kept ranks 1-2318, lowercased, dropped digits, single letters
  other than *a* and *i*, non-ASCII entries and words tagged as proper nouns in at
  least 70% of SUBTLEX-US occurrences; kept contractions such as *don't* and *it's*;
  added *god* back by hand. Truncated to 2001 entries.
- **ShareAlike scope:** the word list itself stays under CC BY-SA. It is bundled
  alongside the extension as a separate work; the extension's own source code is
  not derived from it and is not covered by that licence.

SUBTLEX-US was consulted only to classify proper nouns while building the list.
None of its data is redistributed here.

## English word frequency list (5000 words)

`data/en-common.txt` holds the 5000 most frequent English words. It drives the
optional "Rare words" setting: a word outside this list (and outside the list
above) gets a small translation above it in the subtitle line.

- **Source:** wordfreq 3.1.1 by Robyn Speer, `top_n_list('en', ...)`.
  https://github.com/rspeer/wordfreq
- **Licence:** the wordfreq data is distributed under Creative Commons
  Attribution-ShareAlike 4.0 (https://creativecommons.org/licenses/by-sa/4.0/);
  it is built from sources including SUBTLEX, OpenSubtitles, Wikipedia and
  Google Books Ngrams, as credited in the wordfreq README.
- **Changes made:** kept entries made only of the letters a-z with inner
  apostrophes or hyphens, dropped numbers and single letters other than *a* and
  *i*, kept the first 5000 in frequency order.
- **ShareAlike scope:** as above, the list is a separate bundled work; the
  extension's own code is not derived from it.

## SponsorBlock segments

Uses SponsorBlock data licensed under CC BY-NC-SA 4.0 (https://creativecommons.org/licenses/by-nc-sa/4.0/) from https://sponsor.ajay.app/.

The optional "Skip ads in videos" setting asks SponsorBlock for the sponsor and
self-promotion segments that its community marked in a video, and skips them. The data
is fetched at run time and is not bundled or modified; the extension is free and uses
it non-commercially. The attribution is also shown next to the switch in the popup.
