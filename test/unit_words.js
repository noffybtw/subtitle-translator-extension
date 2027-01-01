// A tooltip word is translated inside its own cue, in every language (1.17).
// The code is cut out of the real content.js (from WORD_IN_LINE_MAX to showTip,
// and showTip itself for the race) and runs with a mocked translator. This file
// checks the mechanics: what goes to the translator, what is taken from the answer
// in different scripts, how many requests a word costs, the cue memory, and that a
// late answer for the previous word does not overwrite the tooltip.
'use strict';

var u = require('./unit.js');
var check = u.check;

// A cue as in the overlay: text nodes and span.word in a row.
function line(parts) {
  var nodes = parts.map(function (p) { return typeof p === 'string' ? { textContent: p } : p; });
  for (var i = 0; i < nodes.length; i++) nodes[i].nextSibling = nodes[i + 1] || null;
  return { box: { firstChild: nodes[0] || null }, nodes: nodes };
}

// A cue from a string: words are separate nodes (as the tokenizer does on spaces).
function lineOf(text) {
  return line(text.split(/(\s+)/).filter(function (p) { return p !== ''; }));
}

function cyrillicLangs(src) {
  var m = /var CYRILLIC_LANGS = (\[[^\]]*\]);/.exec(src);
  return JSON.parse(m[1].replace(/'/g, '"'));
}

// Translator with a cache, like the real one: a repeated text comes from the cache, no request.
// answer(text) - a string, an Error or { value, delay }.
function makeTranslator(answer, calls) {
  var cache = {};
  return {
    normLang: function (l) { return l ? String(l).toLowerCase().split(/[-_]/)[0] : null; },
    cached: function (text, lang) { var k = lang + '|' + text; return cache.hasOwnProperty(k) ? cache[k] : null; },
    translate: function (text, lang) {
      var k = lang + '|' + text;
      if (cache.hasOwnProperty(k)) return Promise.resolve(cache[k]);
      calls.push(lang + ':' + text);
      var a = typeof answer === 'function' ? answer(text, lang) : answer;
      var delay = 0;
      if (a && typeof a === 'object' && !(a instanceof Error)) { delay = a.delay || 0; a = a.value; }
      return new Promise(function (resolve, reject) {
        setTimeout(function () {
          if (a instanceof Error) { reject(a); return; }
          cache[k] = a;
          resolve(a);
        }, delay);
      });
    },
    _cache: cache
  };
}

function harness(answer, opts) {
  opts = opts || {};
  var calls = [];
  var translator = makeTranslator(answer, calls);
  var src = u.read('content.js');
  var code = 'function Overlay() {}\n' +
    u.slice(src, '  function guessScriptLanguage(text) {', '  function isCommonWord(word) {') +
    u.slice(src, '  var WORD_IN_LINE_MAX = ', '  Overlay.prototype.showTip = function');
  var api = u.run(code, {
    translator: translator,
    settings: { targetLanguage: opts.tgt || 'ru' },
    CONFIG: { targetLanguage: 'ru' },
    CYRILLIC_LANGS: cyrillicLangs(src),
    HAS_LETTER_RE: /\p{L}/u,
    isProperNoun: function (w) { return (opts.names || []).indexOf(String(w).toLowerCase()) !== -1; },
    setTimeout: setTimeout,
    clearTimeout: clearTimeout,
    flattenText: function (t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
  }, '{ mark: markWordInLine, pick: pickMarked, Overlay: Overlay, script: langScript, off: WORD_IN_LINE_OFF,' +
     ' patience: WORD_IN_LINE_PATIENCE_MS, giveup: WORD_IN_LINE_PAIR_GIVEUP, textScript: textScript, fits: langFitsText }');
  return { api: api, calls: calls, translator: translator };
}

// Hover over word number index of cue text. done(out, err, calls, early).
function hover(h, text, index, lang, done) {
  var ov = new h.api.Overlay();
  var l = lineOf(text);
  ov.original = l.box;
  var el = l.nodes[index];
  var early = [];
  var p = h.api.Overlay.prototype.wordTranslation.call(ov, el, el.textContent, lang, false, function (e) { early.push(e); });
  return p.then(function (out) { done(out, null, h.calls, early); }, function (err) { done(null, err, h.calls, early); });
}

u.suites.words_mark = function () {
  var api = harness('').api;
  var cases = [
    ['latin', ['We', ' ', 'sat', ' ', 'on', ' ', 'the', ' ', 'bank'], 8, 'We sat on the [bank]'],
    ['cyrillic', ['Я', ' ', 'потерял', ' ', 'ключ', ' ', 'от', ' ', 'замка'], 8, 'Я потерял ключ от [замка]'],
    ['hebrew', ['קראתי', ' ', 'את', ' ', 'הספר'], 4, 'קראתי את [הספר]'],
    ['arabic', ['جلسنا', ' ', 'على', ' ', 'ضفة', ' ', 'النهر'], 4, 'جلسنا على [ضفة] النهر'],
    ['cjk', ['昨日', ' ', '銀行', ' ', 'に行った'], 2, '昨日 [銀行] に行った'],
    ['thai', ['เรา', ' ', 'นั่ง', ' ', 'ริมตลิ่ง'], 4, 'เรา นั่ง [ริมตลิ่ง]'],
    ['korean', ['어제', ' ', '은행에', ' ', '갔어'], 2, '어제 [은행에] 갔어']
  ];
  cases.forEach(function (c) {
    var l = line(c[1]);
    var got = api.mark(l.box, l.nodes[c[2]]);
    check(got === c[3], c[0] + ': word in brackets: ' + got);
  });
  var br = line(['[音楽]', ' ', '銀行']);
  check(api.mark(br.box, br.nodes[2]) === null, 'CJK: the cue already has brackets - null');
  var fw = line(['【新闻】', ' ', '我去了', ' ', '银行']);
  var fw2 = line(['［音楽］', ' ', '銀行']);
  check(api.mark(fw.box, fw.nodes[4]) === null && api.mark(fw2.box, fw2.nodes[2]) === null,
    'CJK: the cue has full-width brackets 【】［］ - null (in the answer they would become ours)');
  var nl = line(['He', ' ', 'left', '\n', 'the', ' ', 'bank']);
  check(api.mark(nl.box, nl.nodes[6]) === 'He left the [bank]', 'a line break is a space');
};

u.suites.words_pick = function () {
  var pick = harness('').api.pick;
  function P(out, src, tgt, extra) {
    var ctx = { src: src, tgt: tgt, line: (extra && extra.line) || '', plain: extra && extra.plain };
    return pick(out, ctx);
  }
  // Latin and Cyrillic
  check(P('Мы сидели на [берегу] реки', 'en', 'ru') === 'берегу', 'en->ru: bracket contents');
  check(P('I lost the [key] to the lock', 'ru', 'en') === 'key', 'ru->en: bracket contents');
  check(P('Мы сидели на [bank] реки', 'en', 'ru') === null, 'en->ru: Latin left in the brackets - null');
  check(P('I lost the [ключ]', 'ru', 'en') === null, 'ru->en: Cyrillic left in the brackets - null');
  check(P('Wir saßen am [Ufer]', 'en', 'de') === 'Ufer', 'en->de: one script, translation from the brackets');
  check(P('Wir saßen an der [Bank]', 'en', 'de') === 'Bank', 'en->de: the same word in the original script is not dropped here (wordTranslation decides)');
  check(P('Я втратив [ключ]', 'ru', 'uk') === 'ключ', 'ru->uk: one script');
  check(P('[Я] сидел на [берегу]', 'en', 'ru') === null, 'two pairs of brackets - null');
  check(P('Мы сидели на берегу', 'en', 'ru') === null, 'brackets lost - null');
  check(P('[ , ]', 'en', 'ru') === null && P('[]', 'en', 'ru') === null, 'empty brackets - null');
  check(P('[one two three four five six]', 'ru', 'en') === null, 'more than 5 words - no longer a word translation');
  check(P('сидели ]на[ берегу', 'en', 'ru') === null, 'reversed brackets outside RTL - null');
  check(P('¿Dónde está el [banco]?', 'en', 'es') === 'banco', 'Spanish ¿ ? at the edges do not get in the way');
  check(P('Мы сидели на [ берегу. ]', 'en', 'ru') === 'берегу', 'spaces and a dot inside the brackets are trimmed');
  check(P('Мы сидели на [берегу]', 'en', 'ru', { plain: 'банк' }) === 'берегу', 'the separate word translation differs, but it is not outside the brackets - the brackets are right');
  check(P('Я пошёл в банк у [реки]', 'en', 'ru', { plain: 'банк' }) === null,
    'the brackets moved to the next word (the word translation is outside the brackets) - null');
  check(P('Я пошёл в банк у [реки]', 'en', 'ru') === 'реки', 'without a word translation, moved brackets are not visible - take the brackets');
  // Hebrew - as in 1.15
  check(P('Вчера я ходил к [парикмахеру], и он...', 'he', 'ru') === 'парикмахеру', 'he->ru: bracket contents');
  check(P('Он [לספר] вчера', 'he', 'ru') === null, 'he->ru: Hebrew left in the brackets - null');
  check(pick('Он [לספר] вчера') === null, 'a call without languages - as in 1.15 (Hebrew)');
  // Arabic and RTL
  check(P('جلسنا على [ضفة] النهر', 'en', 'ar') === 'ضفة', 'en->ar: bracket contents');
  check(P('جلسنا على ]ضفة[ النهر', 'en', 'ar') === 'ضفة', 'en->ar: mirrored RTL brackets are accepted');
  check(P('We sat on the [bank]', 'ar', 'en') === 'bank', 'ar->en: bracket contents');
  check(P('We sat on the [ضفة]', 'ar', 'en') === null, 'ar->en: Arabic left in the brackets - null');
  // CJK: full-width brackets, corner brackets, spaces
  check(P('昨日、【銀行】に行きました', 'en', 'ja') === '銀行', 'en->ja: 【】 - our brackets');
  check(P('昨日、［銀行］に行きました', 'en', 'ja') === '銀行', 'en->ja: ［］ - our brackets');
  check(P('昨日、「銀行」に行きました', 'en', 'ja', { line: 'I went to the [bank] yesterday' }) === '銀行',
    'en->ja: 「」 instead of brackets, no quotes in the cue - take it');
  check(P('彼は「銀行」に行ったと言った', 'en', 'ja', { line: 'He said "I went to the [bank]"' }) === null,
    'en->ja: 「」 with quotes in the cue itself - not ours, null');
  check(P('「彼」は「銀行」に行った', 'en', 'ja', { line: 'He went to the [bank]' }) === null, 'two pairs of 「」 - null');
  check(P('我昨天去了 [ 银行 ] 取钱', 'en', 'zh') === '银行', 'en->zh: spaces around and inside the brackets');
  check(P('我昨天去了[bank]取钱', 'en', 'zh') === null, 'en->zh: Latin left in the brackets - null');
  check(P('I went to the [bank] yesterday', 'ja', 'en') === 'bank', 'ja->en: bracket contents');
  check(P('I went to the [銀行] yesterday', 'ja', 'en') === null, 'ja->en: ideographs left in the brackets - null');
  check(P('私は【銀行】へ、【川】へ', 'en', 'ja') === null, 'CJK: two pairs of full-width brackets - null');
  check(P('我在银行旁边的[河]边', 'en', 'zh', { plain: '银行' }) === null, 'zh: the brackets moved (word translation outside the brackets, no spaces) - null');
  check(P('어제 [은행]에 갔어요', 'en', 'ko') === '은행', 'en->ko: bracket contents');
  check(P('I went to the [은행에] yesterday', 'ko', 'en') === null, 'ko->en: Hangul left in the brackets - null');
  check(P('昨日 [銀行] に行った', 'zh', 'ja') === '銀行', 'zh->ja: one CJK script - wordTranslation decides');
  // Thai
  check(P('เรานั่งริม[ตลิ่ง]', 'en', 'th') === 'ตลิ่ง', 'en->th: bracket contents without spaces');
  check(P('เรานั่งริม[bank]', 'en', 'th') === null, 'en->th: Latin left in the brackets - null');
};

u.suites.words_flow = function () {
  var h0 = harness('');
  check(!!h0.api.off.th && !h0.api.off.ja && !h0.api.off.zh && !h0.api.off.he, 'Thai - the old path; Japanese, Chinese, Hebrew - through the cue');
  check(h0.api.script('en') === 'latn' && h0.api.script('uk') === 'cyrl' && h0.api.script('ja') === 'cjk' &&
    h0.api.script('zh-Hant') === 'cjk' && h0.api.script('xx') === null, 'script of a language');
  check(h0.api.patience >= 300 && h0.api.patience <= 500, 'early word translation - about 400 ms: ' + h0.api.patience);

  var BANK = 'We sat on the bank and watched the boats';
  function answer(map) {
    return function (text) {
      for (var k in map) if (map.hasOwnProperty(k) && text === k) return map[k];
      return 'w:' + text;
    };
  }

  // the cue answered fast - one request, translation from the brackets, no early one
  var h1 = harness(answer({ 'We sat on the [bank] and watched the boats': 'Мы сидели на [берегу] и смотрели на лодки' }));
  u.pending.push(hover(h1, BANK, 8, 'en', function (out, err, calls, early) {
    check(out === 'берегу', 'en: meaning from the cue: ' + out);
    check(calls.length === 1 && calls[0] === 'en:We sat on the [bank] and watched the boats',
      'en: fast cue - one request, the word was not asked for separately: ' + calls.join(' | '));
    check(early.length === 0, 'fast cue - no early translation');
    // the same word again - from the cache, no requests
    return hover(h1, BANK, 8, 'en', function (out2) {
      check(out2 === 'берегу' && h1.calls.length === 1, 'hover again - from the cache, no new requests: ' + h1.calls.length);
    });
  }));

  // the cue takes 950 ms - first the word translation, then the meaning from the cue
  var h2 = harness(function (text) {
    if (text === 'bank') return { value: 'банк', delay: 20 };
    return { value: 'Мы сидели на [берегу] и смотрели на лодки', delay: 950 };
  });
  // Hover once the synchronous part of all suites has passed: otherwise their compilations
  // hold the thread longer than 950 ms, by the first timer pass the cue is ready, and
  // the early translation is (rightly) not needed - the test flickered under CPU load.
  // 950 ms leaves room for a loaded host and stays under 1 s: a patience of 1 s fails here.
  var t0 = 0;
  u.pending.push(new Promise(function (r) { setTimeout(r, 0); }).then(function () {
    t0 = Date.now();
    return hover(h2, BANK, 8, 'en', function (out, err, calls, early) {
      check(early.length === 1 && early[0] === 'банк', 'slow cue: the word translation first: ' + JSON.stringify(early));
      check(out === 'берегу' && Date.now() - t0 >= 900, 'then the meaning from the cue: ' + out);
      check(calls.length === 2, 'slow cue - two requests (the old one plus one): ' + calls.join(' | '));
    });
  }));

  // brackets lost - word translation; a second loss on the same cue - no cue from then on
  var h3 = harness(answer({ 'bank': 'банк', 'sat': 'сидел', 'boats': 'лодки', 'watched': 'смотрели' }));
  u.pending.push(hover(h3, BANK, 8, 'en', function (out, err, calls) {
    check(out === 'банк' && calls.length === 2, 'brackets lost - word translation, two requests: ' + calls.join(' | '));
    return hover(h3, BANK, 2, 'en', function () {
      return hover(h3, BANK, 16, 'en', function (out3, err3, calls3) {
        check(out3 === 'лодки', 'third word: word translation');
        check(calls3.length === 5 && calls3[4] === 'en:boats',
          'after two losses on the cue the next word - one request, without the cue: ' + calls3.slice(4).join(' | '));
      });
    });
  }));

  // the word came back while the cue is still in flight - no second cue request
  var h4 = harness(function (text) { return { value: text === 'bank' ? 'банк' : 'Мы сидели на [берегу] и смотрели на лодки', delay: 150 }; });
  var both = [];
  both.push(hover(h4, BANK, 8, 'en', function () {}));
  both.push(hover(h4, BANK, 8, 'en', function () {}));
  u.pending.push(Promise.all(both).then(function () {
    var lines = h4.calls.filter(function (c) { return c.indexOf('[') !== -1; });
    check(lines.length === 1, 'cue in flight - not requested a second time: ' + h4.calls.join(' | '));
  }));

  // a language pair where brackets never work - no cue after WORD_IN_LINE_PAIR_GIVEUP attempts
  var h5 = harness(function (text) { return text.indexOf('[') !== -1 ? text.replace(/[\[\]]/g, '') + ' перевод' : 'п:' + text; });
  var chain = Promise.resolve();
  for (var i = 0; i < h5.api.giveup; i++) {
    (function (n) {
      chain = chain.then(function () { return hover(h5, 'line number ' + n + ' word', 4, 'en', function () {}); });
    })(i);
  }
  u.pending.push(chain.then(function () {
    var before = h5.calls.length;
    return hover(h5, 'another fresh line here', 2, 'en', function (out, err, calls) {
      check(calls.length === before + 1 && calls[before] === 'en:fresh',
        'a pair with no bracket success at all - word translation right away: ' + calls.slice(before).join(' | '));
    });
  }));

  // Thai, same language, a name, a long cue, the word is the whole cue: the old path
  function plainPath(name, h, text, index, lang) {
    u.pending.push(hover(h, text, index, lang, function (out, err, calls) {
      check(calls.length === 1 && calls[0].indexOf('[') === -1, name + ': old path, one request: ' + calls.join(' | '));
    }));
  }
  plainPath('Thai', harness(answer({})), 'เรา นั่ง ริมตลิ่ง', 4, 'th');
  plainPath('proper noun', harness(answer({}), { names: ['mark'] }), 'I told Mark to wait', 4, 'en');
  plainPath('cue longer than 200 characters', harness(answer({})), new Array(45).join('word ') + 'bank', 88, 'en');
  plainPath('the word is the whole cue', harness(answer({})), '銀行に行った', 0, 'ja');
  plainPath('unknown script of the language', harness(answer({})), 'some line with words', 2, 'xx');
  // A label in full-width brackets (【新闻】, ［音楽］ - speaker, sound): the translator
  // lost our [ ], and normalizeBrackets would turn the label into brackets - the tooltip
  // would show the translation of the label ("News"), not of the word.
  var hFw = harness(answer({ '【新闻】 我去了 [银行]': '【Новости】 Я пошёл в банк', '银行': 'банк' }));
  u.pending.push(hover(hFw, '【新闻】 我去了 银行', 4, 'zh', function (out, err, calls) {
    check(out === 'банк' && calls.length === 1 && calls[0] === 'zh:银行',
      'zh: a 【】 label in the cue - old path, translation of the word, not of the label: ' + out + ' / ' + calls.join(' | '));
  }));
  var hFw2 = harness(answer({ '［音楽］ 昨日 [銀行] に行った': '［Music］ I went to the bank yesterday', '銀行': 'bank' }), { tgt: 'en' });
  u.pending.push(hover(hFw2, '［音楽］ 昨日 銀行 に行った', 4, 'ja', function (out, err, calls) {
    check(out === 'bank' && calls.length === 1 && calls[0] === 'ja:銀行',
      'ja: a ［］ label in the cue - old path, translation of the word, not of the label: ' + out + ' / ' + calls.join(' | '));
  }));
  u.pending.push(hover(harness(function (t) { return new Error('same-language'); }, { tgt: 'en' }), BANK, 8, 'en',
    function (out, err, calls) {
      check(!out && err && err.message === 'same-language' && calls.length === 1,
        'same language - word translation error, as before: ' + (err && err.message));
    }));

  // one script, the same word in the brackets
  var h6 = harness(answer({ 'I ate a [Hamburger] today': 'Ich habe heute einen [Hamburger] gegessen', 'Hamburger': 'Hamburger' }), { tgt: 'de' });
  u.pending.push(hover(h6, 'I ate a Hamburger today', 6, 'en', function (out) {
    check(out === 'Hamburger', 'en->de: the same word in the brackets, and the word translation does not change it - trust it: ' + out);
  }));
  var h7 = harness(answer({ 'Hand me the [Gift] please': 'Gib mir bitte das [Gift]', 'Gift': 'Geschenk' }), { tgt: 'de' });
  u.pending.push(hover(h7, 'Hand me the Gift please', 6, 'en', function (out) {
    check(out === 'Geschenk', 'en->de: an untranslated word in the brackets, the word translation differs - word translation: ' + out);
  }));

  // refusals
  u.pending.push(hover(harness(new Error('needs-gesture')), BANK, 8, 'en', function (out, err) {
    check(!out && err && err.message === 'needs-gesture', 'a translator refusal reaches the tooltip as before: ' + (err && err.message));
  }));
  u.pending.push(hover(harness(function (t) { return t === 'bank' ? new Error('word failed') : 'Мы сидели на [берегу] и смотрели на лодки'; }),
    BANK, 8, 'en', function (out, err) {
      check(out === 'берегу' && !err, 'the word alone would not translate, the cue would: take the cue');
    }));
  u.pending.push(hover(harness(function (t) { return t === 'bank' ? 'банк' : new Error('timeout'); }), BANK, 8, 'en',
    function (out) { check(out === 'банк', 'the cue did not translate - word translation: ' + out); }));

  // all scripts: the translation from the brackets reaches the tooltip
  [
    ['ru', 'en', 'Я потерял ключ от двери', 4, 'I lost the [key] to the door', 'key'],
    ['uk', 'ru', 'Ми сіли на лаву в парку', 6, 'Мы сели на [скамейку] в парке', 'скамейку'],
    ['he', 'ru', 'קראתי את הספר הזה', 4, 'Я прочитал эту [книгу]', 'книгу'],
    ['ar', 'en', 'جلسنا على ضفة النهر', 4, 'We sat on the [bank] of the river', 'bank'],
    ['ja', 'en', '昨日 銀行 に行った', 2, 'Yesterday I went to the [bank]', 'bank'],
    ['zh', 'ru', '我 去 银行 取钱', 4, 'Я пошёл в 【банк】 снять деньги', 'банк'],
    ['ko', 'en', '어제 은행에 갔어', 2, 'I went to the [bank] yesterday', 'bank'],
    ['en', 'ja', 'I went to the bank', 8, '私は【銀行】に行きました', '銀行'],
    ['en', 'th', 'We sat on the bank', 8, 'เรานั่งริม[ตลิ่ง]', 'ตลิ่ง']
  ].forEach(function (c) {
    var h = harness(function (text) { return text.indexOf('[') !== -1 ? c[4] : 'w:' + text; }, { tgt: c[1] });
    u.pending.push(hover(h, c[2], c[3], c[0], function (out, err, calls) {
      check(out === c[5] && calls.length === 1, c[0] + '->' + c[1] + ': meaning from the cue, one request: ' + out + ' / ' + calls.join(' | '));
    }));
  });
};

// Race in the tooltip: the real showTip on a small DOM. The early word translation does not
// overwrite a meaning that has already arrived, and a late answer for the previous word does
// not overwrite the tooltip of the next word.
function fakeEl(tag) {
  var el = {
    tagName: tag, className: '', textContent: '', children: [], attrs: {},
    get firstChild() { return this.children[0] || null; },
    appendChild: function (c) { this.children.push(c); return c; },
    removeChild: function (c) { this.children.splice(this.children.indexOf(c), 1); return c; },
    insertBefore: function (c, ref) { var i = this.children.indexOf(ref); this.children.splice(i < 0 ? this.children.length : i, 0, c); return c; },
    setAttribute: function (k, v) { this.attrs[k] = String(v); },
    getAttribute: function (k) { return this.attrs.hasOwnProperty(k) ? this.attrs[k] : null; },
    removeAttribute: function (k) { delete this.attrs[k]; },
    querySelectorAll: function () { return []; },
    classList: { contains: function () { return false; } }
  };
  return el;
}

u.suites.words_race = function () {
  var src = u.read('content.js');
  function setup(answer) {
    var calls = [];
    var translator = makeTranslator(answer, calls);
    var code = 'function Overlay() {}\n' +
      u.slice(src, '  function guessScriptLanguage(text) {', '  function isCommonWord(word) {') +
      u.slice(src, '  var WORD_IN_LINE_MAX = ', '  Overlay.prototype.showTip = function') +
      u.slice(src, '  Overlay.prototype.showTip = function', '  // The sentence may have been completed by the next cue');
    var api = u.run(code, {
      translator: translator,
      settings: { targetLanguage: 'ru', phraseInTip: false },
      CONFIG: { targetLanguage: 'ru' },
      CYRILLIC_LANGS: cyrillicLangs(src),
      HAS_LETTER_RE: /\p{L}/u,
      isProperNoun: function () { return false; },
      setTimeout: setTimeout, clearTimeout: clearTimeout,
      flattenText: function (t) { return String(t || '').replace(/\s+/g, ' ').trim(); },
      document: { createElement: fakeEl },
      vocabulary: { has: function () { return false; } },
      hk: function () { return ''; },
      joinDot: function (parts) { return parts.filter(Boolean).join(' · '); },
      TK: function (k) { return k; },
      aiOffered: function () { return true; },
      T: function (k) { return k; }, TN: function (k) { return k; },
      describeError: function (e) { return 'ERR ' + (e && e.message); },
      waitNote: function () {}
    }, '{ Overlay: Overlay }');
    var ov = new api.Overlay();
    ov.tip = fakeEl('div');
    ov.tipSeq = 0;
    ov.sentenceText = function () { return ''; };
    ov.sureSource = function () { return 'en'; };
    ov.retryDetection = function () {};
    ov.positionTip = function () {};
    ov.withSource = function (run) { return Promise.resolve().then(function () { return run('en', { sure: true }); }); };
    return { ov: ov, calls: calls };
  }
  function dst(ov) {
    for (var i = 0; i < ov.tip.children.length; i++) if (/tip-dst/.test(ov.tip.children[i].className)) return ov.tip.children[i];
    return null;
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  // A cue with what showTip touches on nodes: the word highlight and the search for highlighted ones.
  function domLine(text) {
    var l = lineOf(text);
    l.box.querySelectorAll = function () { return []; };
    l.nodes.forEach(function (n) { n.setAttribute = function () {}; n.removeAttribute = function () {}; });
    return l;
  }

  // Scenarios start on a timer, not on a microtask: right after the synchronous part
  // come the microtasks of other suites with content.js compilations; under CPU load
  // they held the thread longer than 400 ms, and the 400 ms timer list (its head from
  // earlier suites) was walked before the 100 ms list - the early translation went out even
  // with a fast cue, the test flickered.
  // 1) word A: cue 2000 ms, word 10 ms. After 950 ms the cursor is already on word B
  //    (it answers fast). Late answers for A do not reach the tooltip of B.
  //    Read at 950 ms: room for a loaded host, and a patience of 1 s still fails.
  var s1 = setup(function (text) {
    if (text === 'bank') return { value: 'банк', delay: 10 };
    if (text.indexOf('[bank]') !== -1) return { value: 'Мы сидели на [берегу] и смотрели', delay: 2000 };
    if (text.indexOf('[boats]') !== -1) return { value: 'Мы сидели на берегу и смотрели на [лодки]', delay: 30 };
    return 'w:' + text;
  });
  var l1 = domLine('We sat on the bank and watched the boats');
  s1.ov.original = l1.box;
  var shown = [];
  u.pending.push(wait(0).then(function () {
    s1.ov.showTip(l1.nodes[8], 'bank', false);
    return wait(950);
  }).then(function () {
    shown.push(dst(s1.ov).textContent);
    s1.ov.showTip(l1.nodes[16], 'boats', false);
    return wait(1600);
  }).then(function () {
    check(shown[0] === 'банк', 'race: after ~400 ms word A showed the word translation: ' + shown[0]);
    check(dst(s1.ov).textContent === 'лодки', 'race: the late meaning of word A did not overwrite the tooltip of word B: ' + dst(s1.ov).textContent);
    check(s1.ov.tipWord === 'boats' && s1.ov.tipTranslation === 'лодки', 'race: the tooltip and the saved word know word B');
  }));

  // 2) the early word translation and the meaning from the cue are the same - the text is not redrawn
  var s2 = setup(function (text) {
    if (text === 'bank') return { value: 'берег', delay: 5 };
    return { value: 'Мы сидели на [берег] и смотрели', delay: 600 };
  });
  var l2 = domLine('We sat on the bank and watched');
  s2.ov.original = l2.box;
  var writes = [];
  u.pending.push(wait(0).then(function () {
    s2.ov.showTip(l2.nodes[8], 'bank', false);
    return wait(5);
  }).then(function () {
    var el = dst(s2.ov);
    var value = el.textContent;
    Object.defineProperty(el, 'textContent', {
      get: function () { return value; },
      set: function (v) { writes.push(v); value = v; }
    });
    return wait(900);
  }).then(function () {
    check(JSON.stringify(writes) === JSON.stringify(['берег']), 'same early and final translation - one write, no flicker: ' + JSON.stringify(writes));
  }));

  // 3) the meaning from the cue arrived before 400 ms - the early word translation is not shown
  //    and does not cover it later
  var s3 = setup(function (text) {
    if (text === 'bank') return { value: 'банк', delay: 5 };
    return { value: 'Мы сидели на [берегу] и смотрели', delay: 100 };
  });
  var l3 = domLine('We sat on the bank and watched');
  s3.ov.original = l3.box;
  u.pending.push(wait(0).then(function () {
    s3.ov.showTip(l3.nodes[8], 'bank', false);
    return wait(700);
  }).then(function () {
    check(dst(s3.ov).textContent === 'берегу', 'fast cue: the tooltip shows the meaning from the cue: ' + dst(s3.ov).textContent);
    check(s3.calls.length === 1, 'fast cue: the word translation was not requested separately: ' + s3.calls.join(' | '));
  }));
};

// The language guess does not contradict the script of the selected text (1.17).
u.suites.script_fit = function () {
  var api = harness('').api;
  check(api.textScript('deadline') === 'latn' && api.textScript('Ahoj, posílám smlouvu') === 'latn', 'Latin');
  check(api.textScript('дедлайн') === 'cyrl' && api.textScript('ספר') === 'hebr' && api.textScript('كتاب') === 'arab' &&
    api.textScript('銀行') === 'cjk' && api.textScript('은행') === 'hang' && api.textScript('ธนาคาร') === 'thai' &&
    api.textScript('βιβλίο') === 'grek' && api.textScript('किताब') === 'deva', 'Cyrillic, Hebrew, Arabic, CJK, Hangul, Thai, Greek, Devanagari');
  check(api.textScript('2024 - 25') === null, 'no letters - no script');
  check(!api.fits('ru', 'deadline') && !api.fits('uk', 'deadline') && !api.fits('bg', 'Ahoj') && !api.fits('ja', 'deadline'),
    'Latin: not ru, uk, bg, ja');
  check(api.fits('cs', 'Ahoj, posílám smlouvu') && api.fits('en', 'deadline') && api.fits('de', 'Frist'), 'Latin: cs, en, de fit');
  check(!api.fits('en', 'дедлайн') && !api.fits('cs', 'дедлайн') && !api.fits('pl', 'замок') && api.fits('ru', 'замок') && api.fits('sr', 'замок'),
    'Cyrillic: not en, cs, pl; ru and sr fit');
  check(!api.fits('ru', 'ספר') && api.fits('he', 'ספר') && !api.fits('en', '銀行') && api.fits('zh', '銀行') && api.fits('ja', '銀行') &&
    !api.fits('ja', '은행') && api.fits('ko', '은행') && !api.fits('ru', 'ธนาคาร') && api.fits('th', 'ธนาคาร'),
    'Hebrew, CJK, Hangul, Thai - only their own languages');
  check(!api.fits('bn', 'deadline'), 'a language of an unknown script does not fit Latin');
  check(api.fits('ru', '2024') && api.fits('xx', '2024'), 'text without letters conflicts with nothing');
};

// 1.17: a tooltip translated from a guessed language ("translating as from English"
// - the detector is still collecting text) must not put its translation into the saved word. fill
// only fills empty fields, so the guess would stay in the entry forever, although
// saveWord deliberately waits for a sure language. The real showTip and saveWord.
u.suites.words_save_guess = function () {
  var src = u.read('content.js');
  function setup(answer) {
    var calls = [];
    var stored = null;
    var translator = makeTranslator(answer, calls);
    translator.cachedPhrase = function () { return null; };
    var code = 'function Overlay() {}\n' +
      u.slice(src, '  function guessScriptLanguage(text) {', '  function isCommonWord(word) {') +
      u.slice(src, '  var WORD_IN_LINE_MAX = ', '  Overlay.prototype.showTip = function') +
      u.slice(src, '  Overlay.prototype.showTip = function', '  // The sentence may have been completed by the next cue') +
      u.slice(src, '  Overlay.prototype.saveWord = function (word) {', '  Overlay.prototype.removeWord = function');
    var api = u.run(code, {
      translator: translator,
      settings: { targetLanguage: 'ru', phraseInTip: false },
      CONFIG: { targetLanguage: 'ru' },
      CYRILLIC_LANGS: cyrillicLangs(src),
      HAS_LETTER_RE: /\p{L}/u,
      isProperNoun: function () { return false; },
      setTimeout: setTimeout, clearTimeout: clearTimeout,
      flattenText: function (t) { return String(t || '').replace(/\s+/g, ' ').trim(); },
      document: { createElement: fakeEl },
      vocabulary: {
        has: function () { return false; },
        add: function (e) { stored = e; return true; },
        count: function () { return 1; },
        fill: function (w, t, patch) { for (var f in patch) if (patch[f] && !stored[f]) stored[f] = patch[f]; }
      },
      controllers: [],
      location: { host: 'example.com' },
      bumpAdded: function () {},
      hk: function () { return ''; },
      joinDot: function (parts) { return parts.filter(Boolean).join(' · '); },
      TK: function (k) { return k; },
      aiOffered: function () { return true; },
      T: function (k) { return k; }, TN: function (k) { return k; },
      describeError: function (e) { return 'ERR ' + (e && e.message); },
      waitNote: function () {}
    }, '{ Overlay: Overlay }');
    var ov = new api.Overlay();
    ov.tip = fakeEl('div');
    ov.tipSeq = 0;
    ov.sentenceText = function () { return ''; };
    ov.retryDetection = function () {};
    ov.positionTip = function () {};
    ov.toastMessage = function () {};
    // The detector has not answered yet: the tooltip goes with the fallback English (a guess),
    // the saved word waits for a sure language - it arrives later and it is French.
    var sure = null;
    ov.sureSource = function () { return sure; };
    ov.withSource = function (run) { return Promise.resolve().then(function () { return run('en', { sure: false }); }); };
    var later = [];
    ov.afterSource = function (run) { if (sure) run(sure); else later.push(run); };
    return {
      ov: ov, calls: calls,
      stored: function () { return stored; },
      settle: function (lang) { sure = lang; later.splice(0).forEach(function (r) { r(lang); }); }
    };
  }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  function domLine(text) {
    var l = lineOf(text);
    l.box.querySelectorAll = function () { return []; };
    l.nodes.forEach(function (n) { n.setAttribute = function () {}; n.removeAttribute = function () {}; });
    return l;
  }
  function answer(text, lang) {
    if (lang === 'en') return text.indexOf('[') !== -1 ? 'Он пошёл в [банк]' : 'банк (догадка)';
    return text === 'banc' ? 'скамейка' : 'w:' + text;
  }

  // Waits are wide: the saved word's translation is a chain of timers, slow on a loaded host.
  // 1) the tooltip already answered with the guess, then a click
  var s1 = setup(answer);
  var l1 = domLine('Il est assis sur le banc');
  s1.ov.original = l1.box;
  u.pending.push(Promise.resolve().then(function () {
    s1.ov.showTip(l1.nodes[10], 'banc', false);
    return wait(300);
  }).then(function () {
    s1.ov.saveWord('banc');
    s1.settle('fr');
    return wait(1000);
  }).then(function () {
    var e = s1.stored();
    check(e && e.translation === 'скамейка',
      'the tooltip translated with a guess (en) - the saved word gets the translation from the sure language, not the guess: ' + (e && e.translation));
  }));

  // 2) a click while the guessing tooltip is still thinking
  var s2 = setup(function (text, lang) {
    var a = answer(text, lang);
    return lang === 'en' ? { value: a, delay: 60 } : a;
  });
  var l2 = domLine('Il est assis sur le banc');
  s2.ov.original = l2.box;
  u.pending.push(Promise.resolve().then(function () {
    s2.ov.showTip(l2.nodes[10], 'banc', false);
    return wait(5);
  }).then(function () {
    s2.ov.saveWord('banc');
    s2.settle('fr');
    return wait(1000);
  }).then(function () {
    var e = s2.stored();
    check(e && e.translation === 'скамейка',
      'click while the guessing tooltip is still running - the entry does not take its result: ' + (e && e.translation));
  }));
};

if (require.main === module) u.main(['words_mark', 'words_pick', 'words_flow', 'words_race', 'script_fit', 'words_save_guess']);
