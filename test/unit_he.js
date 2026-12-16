// 1.15: a Hebrew word is translated inside its cue (since 1.17 - any word;
// the shared checks for all languages are in a test file not included in this repo). The code is cut out of the
// real content.js (markWordInLine, pickMarked, Overlay.prototype.wordTranslation)
// and run with a mocked translator. Accuracy on a data set is measured by a local script;
// here - the mechanics: what goes to the translator, what is taken from the answer, the fallback to
// a word translation, and that Thai takes the old path.
'use strict';

var u = require('./unit.js');
var check = u.check;

// A cue as in the overlay: text nodes and span.word in a row.
function line(parts) {
  var nodes = parts.map(function (p) { return typeof p === 'string' ? { textContent: p } : p; });
  for (var i = 0; i < nodes.length; i++) nodes[i].nextSibling = nodes[i + 1] || null;
  return { box: { firstChild: nodes[0] || null }, nodes: nodes };
}

// The translation caption of a saved word (the glossSaved setting): span.gloss in the same cue.
function gloss(text, cls) {
  var list = (cls || 'gloss').split(' ');
  return { nodeType: 1, textContent: text, classList: { contains: function (c) { return list.indexOf(c) !== -1; } } };
}

// answer(text) - the translator's answer: a string, an Error (refusal) or a function.
// Since 1.17 the code is shared by all languages - here it runs on Hebrew.
function harness(answer, tgt) {
  var calls = [];
  var translator = {
    normLang: function (l) { return l ? String(l).toLowerCase().split(/[-_]/)[0] : null; },
    cached: function () { return null; },
    translate: function (text, lang) {
      calls.push(lang + ':' + text);
      var a = typeof answer === 'function' ? answer(text) : answer;
      return a instanceof Error ? Promise.reject(a) : Promise.resolve(a);
    }
  };
  var src = u.read('content.js');
  var code = 'function Overlay() {}\n' +
    u.slice(src, '  var WORD_IN_LINE_MAX = ', '  Overlay.prototype.showTip = function');
  var api = u.run(code, {
    translator: translator,
    settings: { targetLanguage: tgt || 'ru' },
    CONFIG: { targetLanguage: 'ru' },
    CYRILLIC_LANGS: ['ru', 'uk', 'bg', 'be', 'sr', 'mk', 'kk', 'ky', 'tg', 'mn'],
    HAS_LETTER_RE: /\p{L}/u,
    isProperNoun: function () { return false; },
    setTimeout: setTimeout, clearTimeout: clearTimeout,
    flattenText: function (t) { return String(t || '').replace(/\s+/g, ' ').trim(); }
  }, '{ mark: markWordInLine, pick: pickMarked, Overlay: Overlay, off: WORD_IN_LINE_OFF }');
  return { api: api, calls: calls };
}

u.suites.he_word_in_line = function () {
  var h = harness('');
  var api = h.api;

  // --- cue markup
  var l = line(['הלכתי', ' ', 'לספר', ' ', 'אתמול', '\n', 'והוא', ' ', 'קיצר']);
  check(api.mark(l.box, l.nodes[2]) === 'הלכתי [לספר] אתמול והוא קיצר',
    'the word in brackets, a line break becomes a space: ' + api.mark(l.box, l.nodes[2]));
  check(api.mark(l.box, { textContent: 'x' }) === null, 'the word is not in the cue - null');
  var br = line(['[מוזיקה]', ' ', 'שלום']);
  check(api.mark(br.box, br.nodes[2]) === null, 'the cue already has brackets - null (cannot tell which are ours)');
  var gl = line(['הוא', ' ', 'שם', gloss('там'), ' ', 'את', ' ', 'הספר', ' ', 'בצד', gloss('в сторону', 'gloss ph blk')]);
  check(api.mark(gl.box, gl.nodes[5]) === 'הוא שם [את] הספר בצד',
    'captions of saved words do not go into the cue: ' + api.mark(gl.box, gl.nodes[5]));

  // --- what is taken from the translation
  check(api.pick('Вчера я ходил к [парикмахеру], и он...') === 'парикмахеру', 'content of the brackets');
  check(api.pick('I went to the [barber.] yesterday') === 'barber', 'edge punctuation is trimmed');
  check(api.pick('Вчера я ходил к парикмахеру') === null, 'the brackets got lost - null');
  check(api.pick('[Я] ходил к [парикмахеру]') === null, 'two pairs of brackets - null');
  check(api.pick('[]') === null && api.pick('[ , ]') === null, 'empty brackets - null');
  check(api.pick('Он [לספר] вчера') === null, 'Hebrew stayed in the brackets - null');
  check(api.pick('[one two three four five six]') === null, 'more than 5 words - no longer a word translation');
  check(api.pick('ходил ]к[ парикмахеру') === null, 'brackets reversed - null');

  check(!api.off.he && !api.off.iw && !api.off.en && !api.off.ar,
    'since 1.17 all languages go through the cue, Hebrew too (he and the old code iw)');

  // --- translation path
  function tip(answer, lang, done) {
    var hh = harness(answer);
    var ov = new hh.api.Overlay();
    var ll = line(['קראתי', ' ', 'את', ' ', 'הספר', ' ', 'הזה']);
    ov.original = ll.box;
    var p = ov.wordTranslation(ll.nodes[4], 'הספר', lang, false);
    u.pending.push(p.then(function (out) { done(out, null, hh.calls); },
      function (err) { done(null, err, hh.calls); }));
  }

  tip(function (t) { return t === 'הספר' ? 'книга?' : 'Я прочитал эту [книгу]'; }, 'he', function (out, err, calls) {
    check(out === 'книгу', 'Hebrew: the tooltip gets the translation from the cue: ' + out);
    check(calls.length === 1 && calls[0] === 'he:קראתי את [הספר] הזה',
      'Hebrew: cue with brackets, the word alone was not requested (the cue answered at once): ' + calls.join(' | '));
  });
  tip(function (t) { return t === 'הספר' ? 'книга' : 'Я прочитал эту книгу'; }, 'he', function (out) {
    check(out === 'книга', 'brackets lost - a single-word translation, as before: ' + out);
  });
  tip(function (t) { return t === 'הספר' ? 'книга' : new Error('timeout'); }, 'he', function (out) {
    check(out === 'книга', 'the cue was not translated - a single-word translation: ' + out);
  });
  tip(new Error('needs-gesture'), 'he', function (out, err) {
    check(!out && err && err.message === 'needs-gesture', 'a translator refusal reaches the tooltip as before: ' + (err && err.message));
  });
  tip(function (t) { return t === 'הספר' ? new Error('word failed') : 'Я прочитал эту [книгу]'; }, 'he', function (out, err) {
    check(out === 'книгу' && !err, 'the word alone failed, the cue did not: take the cue');
  });
  ['th'].forEach(function (lang) {
    tip(function (t) { return 'w:' + t; }, lang, function (out, err, calls) {
      check(out === 'w:הספר' && calls.length === 1, lang + ': the old path, one request per word: ' + calls.join(' | '));
    });
  });
};

// Tokenizer: vowel points and gershayim glue a Hebrew word, and in the other
// scripts the split is the same as before the change (the old expression is below, as it was
// in 1.15).
u.suites.he_tokenizer = function () {
  var fs = require('fs');
  var path = require('path');
  var src = u.read('content.js');
  var code = u.slice(src, '/* ======================= 3. tokenizer', '/* ======================= 4. overlay-renderer');
  var api = u.run(code, {}, '{ tokenize: tokenize }');
  function words(line) { return api.tokenize(line).filter(function (t) { return t.word; }).map(function (t) { return t.text; }); }
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }

  check(same(words('שָׁלוֹם לְכֻלָּם, מָה שְׁלוֹמְךָ?'), ['שָׁלוֹם', 'לְכֻלָּם', 'מָה', 'שְׁלוֹמְךָ']), 'a word with vowel points is one word');
  check(same(words('הוא גר בארה"ב, אחי בצה״ל ועו"ד'), ['הוא', 'גר', 'בארה"ב', 'אחי', 'בצה״ל', 'ועו"ד']), 'abbreviations with gershayim (\" and ״) are one word');
  check(same(words('ג׳וב תכל\'ס'), ['ג׳וב', 'תכל\'ס']), 'geresh ׳ and an apostrophe inside a word');
  check(same(words('הוא אמר "שלום" ו"להתראות"'), ['הוא', 'אמר', 'שלום', 'ו"להתראות']) ||
        same(words('הוא אמר "שלום" ו"להתראות"'), ['הוא', 'אמר', 'שלום', 'ו', 'להתראות']),
        'quotes around a word do not stick to the neighbours: ' + JSON.stringify(words('הוא אמר "שלום" ו"להתראות"')));
  check(same(words('כל־כך טוב'), ['כל', 'כך', 'טוב']), 'maqaf ־ still separates words');

  var OLD = new RegExp("(?:[$€£¥₽₴₹](?=\\p{N}))?[\\p{L}\\p{N}]+" +
    "(?:['’\\-][\\p{L}\\p{N}]+|(?<=\\p{N})[.,:/]\\p{N}+)*(?:(?<=\\p{N})[%‰€₽₴])?", 'gu');
  function oldWords(line) { return (line.match(OLD) || []).filter(function (t) { return /\p{L}/u.test(t); }); }

  var corpus = [
    'I don\'t know what "you" mean - it\'s 45,000 $1,200 50% e.g. U.S. COVID-19',
    'Je ne sais pas ce que tu veux dire. C\'est l\'homme.',
    'Это — тест: «слово», и 10:30; ну-ка, по-моему',
    'Це мій дім, пам’ятаєш?',
    'مَرْحَبًا بِكُمْ فِي قَنَاتِي', 'नमस्ते, आप कैसे हैं?', 'สวัสดีครับ', 'Xin chào các bạn',
    '日本語のテキスト、です。', '안녕하세요 여러분', 'Ελληνικά "λόγια" εδώ', 'naïve café — „Zitat“ ‘quote’'
  ];
  fs.readdirSync(path.join(__dirname)).filter(function (n) { return /\.vtt$/.test(n); }).forEach(function (n) {
    fs.readFileSync(path.join(__dirname, n), 'utf8').split(/\r?\n/).forEach(function (l) {
      if (l && !/-->|^WEBVTT|^\d+$/.test(l)) corpus.push(l);
    });
  });
  // 1.21: ideographs and kana are cut by Intl.Segmenter (unit_cjk.js) - words there are smaller,
  // but made of the same letters.
  var CJK = /[\p{scx=Han}\p{scx=Hira}\p{scx=Kana}]/u;
  var diff = corpus.filter(function (l) {
    return CJK.test(l) ? words(l).join('') !== oldWords(l).join('') : !same(words(l), oldWords(l));
  });
  check(diff.length === 0, 'not Hebrew: the split is as before the change on ' + corpus.length + ' lines' +
    (diff.length ? ' - differs: ' + diff.map(function (l) { return l + ' -> ' + JSON.stringify(words(l)) + ' / ' + JSON.stringify(oldWords(l)); }).join(' | ') : ''));
};

// Saving a word: the word list gets what the tooltip showed (the translation inside
// the cue), not the word translated out of context. vocabulary.fill only adds to empty
// fields: if the entry got the cached "book" right away,
// "barber" from the tooltip would no longer get in (found in review). Since 1.17 - in all
// languages, and if the tooltip is still thinking, the entry waits for its result (tipFinal).
u.suites.he_save = function () {
  function save(lang, tip, cache, final) {
    var stored = null;
    var filled = [];
    var calls = [];
    var src = u.read('content.js');
    var code = 'function Overlay() {}\n' +
      u.slice(src, '  Overlay.prototype.saveWord = function (word) {', '  Overlay.prototype.removeWord = function');
    var ctx = {
      translator: {
        normLang: function (l) { return l ? String(l).toLowerCase().split(/[-_]/)[0] : null; },
        cached: function (text, l) { return cache[l + ':' + text] || null; },
        cachedPhrase: function (text, l) { return cache[l + ':' + text] || null; },
        translate: function (text, l) { calls.push(text); return Promise.resolve(cache[l + ':' + text] || ''); }
      },
      vocabulary: {
        has: function () { return false; },
        add: function (e) { stored = e; return true; },
        count: function () { return 1; },
        fill: function (w, t, patch) {
          filled.push(patch);
          for (var f in patch) if (patch[f] && !stored[f]) stored[f] = patch[f];
        }
      },
      controllers: [],
      location: { host: 'example.com' },
      bumpAdded: function () {},
      T: function (k) { return k; }, TN: function (k) { return k; }
    };
    var api = u.run(code, ctx, '{ Overlay: Overlay }');
    var ov = new api.Overlay();
    ov.sentenceText = function () { return 'קראתי את הספר הזה'; };
    ov.sureSource = function () { return lang; };
    ov.afterSource = function (run) { run(lang); };
    ov.toastMessage = function () {};
    ov.tipWord = 'הספר';
    ov.tipTranslation = tip;
    ov.tipFinal = final || (tip ? Promise.resolve(tip) : null);
    ov.saveWord('הספר');
    // The entry is read once the tooltip has given its result, and 30 ms after that. A 30 ms
    // timer started right away was flaky: Node walks the timer lists by the deadline of their
    // head, and under CPU load (compiling content.js in neighbouring save() calls) the 30 ms list
    // with its head from a previous save() ran before the tooltip's 10 ms timer - the entry
    // was read before its result.
    var tipDone = ov.tipFinal ? ov.tipFinal.then(null, function () { /* a tooltip refusal is a result too */ }) : Promise.resolve();
    return tipDone.then(function () {
      return new Promise(function (r) { setTimeout(r, 30); });
    }).then(function () { return { e: stored, calls: calls }; });
  }

  u.pending.push(save('he', 'парикмахер', { 'he:הספר': 'книга' }).then(function (r) {
    check(r.e && r.e.translation === 'парикмахер',
      'Hebrew: the word list gets the tooltip translation, not the cached word alone: ' + (r.e && r.e.translation));
  }));
  u.pending.push(save('he', null, { 'he:הספר': 'книга' }).then(function (r) {
    check(r.e && r.e.translation === 'книга', 'Hebrew without a tooltip - a word translation, as before: ' + (r.e && r.e.translation));
  }));
  u.pending.push(save('fr', 'chose', { 'fr:הספר': 'книга' }).then(function (r) {
    check(r.e && r.e.translation === 'chose', 'since 1.17 other languages too - the translation from the tooltip: ' + (r.e && r.e.translation));
  }));
  var later = new Promise(function (r) { setTimeout(function () { r('парикмахер'); }, 10); });
  u.pending.push(save('he', null, { 'he:הספר': 'книга' }, later).then(function (r) {
    check(r.e && r.e.translation === 'парикмахер',
      'the tooltip was still thinking - the entry waited for its result, not the word cache: ' + (r.e && r.e.translation));
    check(r.calls.indexOf('הספר') === -1, 'the tooltip gave a translation - no separate word request goes out on the click: ' + r.calls.join(' | '));
  }));
  u.pending.push(save('he', null, { 'he:הספר': 'книга' }, Promise.reject(new Error('needs-gesture'))).then(function (r) {
    check(r.e && r.e.translation === 'книга', 'the tooltip could not (no gesture) - word translation on the click: ' + (r.e && r.e.translation));
  }));
};

// A refusal of the "word on its own" request after the cue has already answered must not
// surface unhandled: the shared counter in unit.js (main) catches that over the whole run.

if (require.main === module) u.main(['he_word_in_line', 'he_tokenizer', 'he_save']);
