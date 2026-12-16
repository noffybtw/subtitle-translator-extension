// Unit tests without a browser: pieces of production code are cut out of extension/*.js by
// section markers and run in node:vm. That way exactly what ships to the store is checked,
// not a copy of the logic.
//
//   node test/unit.js            - all suites
//   node test/unit.js tokenizer  - one suite
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');

var BASE = path.join(__dirname, '..');
var EXT = path.join(BASE, 'extension');

var fails = [];
var passed = 0;

function check(cond, msg) {
  if (cond) { passed++; console.log('  ok   ' + msg); return; }
  fails.push(msg);
  console.log('  FAIL ' + msg);
}

function read(rel) { return fs.readFileSync(path.join(EXT, rel), 'utf8'); }

// A piece of source between two markers. Markers are found as substrings: line numbers
// would drift with the first edit, while section headers live for years.
function slice(src, from, to) {
  var a = src.indexOf(from);
  if (a === -1) throw new Error('marker not found: ' + from);
  var b = to ? src.indexOf(to, a + from.length) : src.length;
  if (b === -1) throw new Error('marker not found: ' + to);
  return src.slice(a, b);
}

function run(code, sandbox, exportsExpr) {
  var ctx = vm.createContext(sandbox || {});
  vm.runInContext(code + '\n;__out = ' + exportsExpr + ';', ctx);
  return ctx.__out;
}

var suites = {};
var pending = [];     // asynchronous suites put their promises here
module.exports = { check: check, read: read, slice: slice, run: run, suites: suites, pending: pending, EXT: EXT, BASE: BASE };

/* ------------------------------------------------------------ tokenizer */

suites.tokenizer = function () {
  var src = read('content.js');
  var code = slice(src, '/* ======================= 3. tokenizer', '/* ======================= 4. overlay-renderer');
  var api = run(code, {}, '{ tokenize: tokenize, isWordChar: isWordChar }');

  function words(line) {
    return api.tokenize(line).filter(function (t) { return t.word; }).map(function (t) { return t.text; });
  }
  function numbers(line) {
    return api.tokenize(line).filter(function (t) { return t.number; }).map(function (t) { return t.text; });
  }
  function joined(line) {
    return api.tokenize(line).map(function (t) { return t.text; }).join('');
  }

  var NUMS = [
    ['It cost 45,000 dollars.', '45,000'],
    ['About 1.5 million', '1.5'],
    ['Er kostet 3,5 Euro', '3,5'],
    ['Meet me at 10:30 tomorrow', '10:30'],
    ['the 2024-25 season', '2024-25'],
    ['only $1,200 left', '$1,200'],
    ['a 50% chance', '50%'],
    ['1,000,000 views', '1,000,000'],
    ['half is 1/2', '1/2'],
    ['it costs 100€', '100€'],
    ['£3.50 please', '£3.50'],
    ['3.14.15', '3.14.15']
  ];
  NUMS.forEach(function (c) {
    var got = numbers(c[0]);
    check(got.length === 1 && got[0] === c[1], 'a number is one token: "' + c[1] + '" in "' + c[0] + '» -> ' + JSON.stringify(got));
    check(words(c[0]).every(function (w) { return !/^\d/.test(w) && w !== '000' && w !== '5'; }),
      'the digits of a number did not become words: ' + JSON.stringify(words(c[0])));
    check(joined(c[0]) === c[0], 'tokens join back without loss: ' + c[0]);
  });

  check(JSON.stringify(words('It cost 45,000 dollars.')) === JSON.stringify(['It', 'cost', 'dollars']),
    'words around the number in place: ' + JSON.stringify(words('It cost 45,000 dollars.')));
  check(JSON.stringify(numbers('Wait, 5, 6, 7.')) === JSON.stringify(['5', '6', '7']),
    'a comma with a space does not glue numbers: ' + JSON.stringify(numbers('Wait, 5, 6, 7.')));
  check(JSON.stringify(numbers('It is 45,000.')) === JSON.stringify(['45,000']),
    'a sentence-final period does not stick to the number');
  check(JSON.stringify(words('e.g. the U.S. army')) === JSON.stringify(['e', 'g', 'the', 'U', 'S', 'army']),
    'abbreviations with periods are cut as before');
  check(JSON.stringify(words("I don't know, rock'n'roll")) === JSON.stringify(['I', "don't", 'know', "rock'n'roll"]),
    'an apostrophe inside a word, as before');
  check(JSON.stringify(words('a 10-year-old kid')) === JSON.stringify(['a', '10-year-old', 'kid']),
    '"10-year-old" stays one word, as before');
  check(JSON.stringify(words('the 1990s and the 4th of July, COVID-19')) ===
    JSON.stringify(['the', '1990s', 'and', 'the', '4th', 'of', 'July', 'COVID-19']),
    'alphanumeric tokens stay words: ' + JSON.stringify(words('the 1990s and the 4th of July, COVID-19')));
  check(JSON.stringify(words('$hello and abc%')) === JSON.stringify(['hello', 'and', 'abc']),
    'a currency sign and percent stick only to digits');
  check(JSON.stringify(words('Привет, мир - 3,5 км')) === JSON.stringify(['Привет', 'мир', 'км']),
    'Cyrillic: words and the number separately');
  check(numbers('Привет, мир - 3,5 км')[0] === '3,5', 'Cyrillic: the number is one token');
  check(api.isWordChar('a') && api.isWordChar('7') && !api.isWordChar(',') && !api.isWordChar(' '),
    'isWordChar did not change');
};

/* ------------------------------------------------------------ keymap */

function loadKeymap(navigator) {
  var ctx = navigator ? { navigator: navigator } : {};
  vm.createContext(ctx);
  vm.runInContext(read('keymap.js'), ctx);
  return ctx.SubtitleKeymap;
}

function key(code, mods, keyChar) {
  mods = mods || {};
  return { code: code, key: keyChar || '', altKey: !!mods.alt, ctrlKey: !!mods.ctrl,
    shiftKey: !!mods.shift, metaKey: !!mods.meta };
}

suites.keymap = function () {
  var KM = loadKeymap();
  var def = KM.defaults();

  // Existing users must not notice a difference: the same six combos.
  var legacy = { mode: 'Alt+KeyS', replay: 'Alt+KeyR', saveLine: 'Alt+KeyA', undo: 'Alt+KeyZ',
    explain: 'Alt+KeyE', speak: 'Alt+KeyD' };
  Object.keys(legacy).forEach(function (id) {
    check(def[id] === legacy[id], 'default ' + id + ' = ' + legacy[id] + ' (as in 1.13)');
  });
  check(def.prevLine === '' && def.nextLine === '' && def.pause === '' && def.saveWord === '',
    'new actions have no default key - nothing is intercepted for existing users');
  check(def.pageSave === 'Alt+KeyS', 'save on site defaults to Alt+S');
  check(KM.conflicts(def).length === 0, 'the default table has no conflicts: ' + JSON.stringify(KM.conflicts(def)));

  check(JSON.stringify(KM.resolve(undefined)) === JSON.stringify(def), 'no key in storage - defaults');
  check(JSON.stringify(KM.resolve({ junk: 'Alt+KeyQ', mode: 'Nope+KeyQ' })) === JSON.stringify(def),
    'garbage in storage is dropped instead of breaking the table');
  var custom = KM.resolve({ explain: 'Ctrl+Shift+KeyX', speak: '' });
  check(custom.explain === 'Ctrl+Shift+KeyX' && custom.speak === '' && custom.mode === 'Alt+KeyS',
    'saved differences are laid over the defaults');
  var d = KM.diff(custom);
  check(Object.keys(d).length === 2 && d.speak === '' && d.explain === 'Ctrl+Shift+KeyX',
    'only differences go to storage: ' + JSON.stringify(KM.diff(custom)));
  check(JSON.stringify(KM.diff(def)) === '{}', 'the default table is an empty diff');
  check(KM.normalize('Shift+Alt+KeyQ') === 'Alt+Shift+KeyQ', 'modifiers in one order');

  check(KM.label('Alt+KeyE') === 'Alt+E', 'Alt+E label');
  check(KM.label('Ctrl+Shift+Digit5') === 'Ctrl+Shift+5', 'label with a digit');
  check(KM.label('Alt+ArrowLeft') === 'Alt+←', 'arrow label');
  check(KM.label('') === '', 'an empty combo - an empty label');

  // Mac: the same combos, other modifier names. Storage and comparison do not change.
  var WIN = { userAgentData: { platform: 'Windows' }, platform: 'Win32',
    userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' };
  var LINUX = { platform: 'Linux x86_64', userAgent: 'Mozilla/5.0 (X11; Linux x86_64)' };
  var MAC_UAD = { userAgentData: { platform: 'macOS' }, platform: 'MacIntel' };
  var MAC_OLD = { platform: 'MacIntel' };
  var MAC_UA = { userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' };
  [['Windows', WIN], ['Linux', LINUX]].forEach(function (pair) {
    var km = loadKeymap(pair[1]);
    check(km.isMac === false, pair[0] + ': not a Mac');
    check(km.label('Alt+KeyE') === 'Alt+E', pair[0] + ': the Alt+E label unchanged');
    check(km.label('Ctrl+Alt+Shift+Meta+KeyK') === 'Ctrl+Alt+Shift+Meta+K', pair[0] + ': all modifiers unchanged');
  });
  check(KM.isMac === false, 'without navigator - not a Mac');
  [['userAgentData', MAC_UAD], ['navigator.platform', MAC_OLD], ['userAgent', MAC_UA]].forEach(function (pair) {
    var km = loadKeymap(pair[1]);
    check(km.isMac === true, 'Mac by ' + pair[0]);
    check(km.label('Alt+KeyE') === '⌥ Option+E', 'Mac (' + pair[0] + '): ⌥ Option+E');
  });
  var mac = loadKeymap(MAC_UAD);
  check(mac.label('Meta+KeyK') === '⌘ Cmd+K', 'Mac: ⌘ Cmd');
  check(mac.label('Ctrl+Shift+Digit5') === '⌃ Ctrl+⇧ Shift+5', 'Mac: ⌃ Ctrl and ⇧ Shift');
  check(mac.label('Ctrl+Alt+Shift+Meta+ArrowLeft') === '⌃ Ctrl+⌥ Option+⇧ Shift+⌘ Cmd+←', 'Mac: all modifiers in order');
  check(mac.label('') === '', 'Mac: an empty combo - an empty label');
  Object.keys(KM.defaults()).forEach(function (id) {
    check(!/Alt/.test(mac.label(KM.defaults()[id])), 'Mac: the label "' + id + '" has no "Alt"');
  });
  // Option sets altKey: the storage format and comparison on a Mac are the same.
  check(mac.fromEvent(key('KeyE', { alt: true }, 'é')) === 'Alt+KeyE', 'Mac: Option+E is recorded as Alt+KeyE');
  check(mac.matches('Alt+KeyE', key('KeyE', { alt: true }, '´')) === true, 'Mac: Option+E matches Alt+KeyE');
  check(JSON.stringify(mac.defaults()) === JSON.stringify(KM.defaults()), 'Mac: the default table is the same');
  check(mac.normalize('Alt+KeyE') === 'Alt+KeyE', 'Mac: normalize does not touch the format');

  check(KM.fromEvent(key('KeyE', { alt: true }, 'e')) === 'Alt+KeyE', 'fromEvent: Alt+E');
  check(KM.fromEvent(key('AltLeft', { alt: true }, 'Alt')) === '', 'fromEvent: a single modifier - keep waiting');
  check(KM.fromEvent(key('Escape', {}, 'Escape')) === null, 'fromEvent: Esc cannot be assigned');
  check(KM.fromEvent(key('', { alt: true }, 'у')) === 'Alt+KeyE', 'fromEvent without code: the Russian-layout letter on the E key is KeyE');

  check(KM.matches('Alt+KeyS', key('KeyS', { alt: true }, 's')), 'Alt+S matches');
  check(KM.matches('Alt+KeyS', key('KeyS', { alt: true }, 'ы')), 'Alt+S on a Russian layout matches');
  check(!KM.matches('Alt+KeyS', key('KeyS', { alt: true, ctrl: true }, 's')), 'Ctrl+Alt+S is not Alt+S');
  check(!KM.matches('Alt+KeyS', key('KeyS', {}, 's')), 'S without Alt is not Alt+S');
  check(KM.find(def, key('KeyE', { alt: true }, 'e'), 'video') === 'explain', 'find: Alt+E -> explain');
  check(KM.find(def, key('KeyS', { alt: true }, 's'), 'page') === 'pageSave', 'find in scope page: Alt+S -> pageSave');
  check(KM.find(def, key('KeyS', { alt: true }, 's'), 'video') === 'mode', 'find in scope video: Alt+S -> mode');
  check(KM.find(custom, key('KeyD', { alt: true }, 'd'), 'video') === null, 'a removed key no longer fires');
  check(KM.find(custom, key('KeyX', { ctrl: true, shift: true }, 'X'), 'video') === 'explain', 'the new key fires');

  check(KM.conflict(def, 'speak', 'Alt+KeyE') === 'explain', 'conflict found: Alt+E already belongs to explain');
  check(KM.conflict(def, 'pageSave', 'Alt+KeyR') === null, 'different scopes do not conflict');
  check(KM.conflict(def, 'explain', 'Alt+KeyE') === null, 'its own combo is not a conflict');
  check(KM.conflicts({ mode: 'Alt+KeyQ', replay: 'Alt+KeyQ' }).length === 1, 'conflicts sees the pair');
};

/* ------------------------------------------------------------ weblangs (1.16) */

// Pure functions of the language menu in the card on sites: site key, target language of
// the card, site memory with a limit, recent ones, search and the order of list rows.
suites.weblangs = function () {
  var src = read('content.js');
  var code = slice(src, '/* ---- card languages: pure functions', '  var WEB_STYLE = [');
  var api = run(code, {}, '{ webSiteKey: webSiteKey, webTargetOf: webTargetOf, webRememberSite: webRememberSite,' +
    ' webPushRecent: webPushRecent, webFold: webFold, webListRows: webListRows, webLangIn: webLangIn,' +
    ' webKnownLang: webKnownLang, LIMIT: WEB_SITE_LIMIT }');
  var list = slice(src, '  var TARGET_LANGUAGES = [', '  var SOURCE_LANGUAGES');
  var LANGS = run(list.replace(/get label\(\) \{ return T\('langZhHan[st]'\); \}/g, "label: '中文'"), {}, 'TARGET_LANGUAGES');
  check(LANGS.length === 39, 'TARGET_LANGUAGES: 39 languages');

  check(api.webSiteKey('www.Example.COM') === 'example.com', 'site key: without www. and in lower case');
  check(api.webSiteKey('m.example.com') === 'm.example.com', 'other subdomains are not touched');
  check(api.webSiteKey('') === '', 'an empty host - an empty key');

  check(api.webTargetOf({ targetLanguage: 'ru' }, LANGS, 'en') === 'ru', 'no choice in the card - the language from ⚙');
  check(api.webTargetOf({ targetLanguage: 'ru', webTargetLanguage: null }, LANGS, 'en') === 'ru', 'null - also from ⚙');
  check(api.webTargetOf({ targetLanguage: 'ru', webTargetLanguage: 'de' }, LANGS, 'en') === 'de', 'the card choice beats ⚙');
  check(api.webTargetOf({ targetLanguage: 'ru', webTargetLanguage: 'xx' }, LANGS, 'en') === 'ru', 'an unknown code - ⚙ again');
  check(api.webTargetOf({ targetLanguage: 'ru', webTargetLanguage: 'zh-Hant' }, LANGS, 'en') === 'zh-Hant', 'zh-Hant as is');
  check(api.webTargetOf({}, LANGS, 'en') === 'en', 'empty settings - the fallback language');

  var map = {};
  for (var i = 0; i < api.LIMIT + 5; i++) map = api.webRememberSite(map, 'h' + i + '.test', 'de');
  var keys = Object.keys(map);
  check(keys.length === 200, 'no more than 200 sites: ' + keys.length);
  check(!map['h0.test'] && !map['h4.test'] && map['h5.test'] && map['h204.test'], 'the oldest dropped out');
  var before = JSON.stringify(map);
  var again = api.webRememberSite(map, 'h10.test', 'fr');
  check(JSON.stringify(map) === before, 'the input map does not change');
  check(Object.keys(again).pop() === 'h10.test' && again['h10.test'] === 'fr', 'a new choice goes to the end, with the new language');
  var gone = api.webRememberSite(again, 'h10.test', null);
  check(!('h10.test' in gone) && Object.keys(gone).length === 199, '"Detect" forgets the site');
  check(JSON.stringify(api.webRememberSite(null, 'a.test', 'de')) === '{"a.test":"de"}', 'from an empty storage');

  check(JSON.stringify(api.webPushRecent(['a', 'b', 'c'], 'b')) === '["b","a","c"]', 'recent: a repeat moves to the top');
  check(JSON.stringify(api.webPushRecent(['a', 'b', 'c'], 'd')) === '["d","a","b"]', 'no more than three recent');
  check(JSON.stringify(api.webPushRecent(null, 'd')) === '["d"]', 'recent from scratch');

  check(api.webFold('Čeština') === 'cestina' && api.webFold('ESPAÑOL') === 'espanol', 'search without diacritics and case');

  function items(ui) {
    var dn = new Intl.DisplayNames([ui], { type: 'language' });
    var en = new Intl.DisplayNames(['en'], { type: 'language' });
    return LANGS.map(function (l) {
      var n = dn.of(l.code === 'zh' ? 'zh-Hans' : l.code);
      return { code: l.code, ui: n.charAt(0).toUpperCase() + n.slice(1), endo: l.label, en: en.of(l.code === 'zh' ? 'zh-Hans' : l.code) };
    });
  }
  var ru = items('ru');
  var auto = { code: 'auto', ui: 'Определить язык', endo: '', en: 'Detect language' };
  var rows = api.webListRows(ru, ['de', 'fr'], '', auto);
  check(rows.length === 1 + 2 + 39, 'without a query: "Detect", 2 recent, 39 languages: ' + rows.length);
  check(rows[0].item.code === 'auto' && rows[1].item.code === 'de' && rows[2].item.code === 'fr' &&
    rows[1].group === 'recent' && rows[3].group === 'all', 'order: "Detect", recent, all');
  check(api.webListRows(ru, ['xx'], '', null).length === 39, 'an unknown recent one is skipped, the target list has no "Detect"');
  function codes(q, ui) { return api.webListRows(ui || ru, [], q, null).map(function (r) { return r.item.code; }); }
  check(codes('нем')[0] === 'de', 'a name in the UI language (a Russian prefix) -> de');
  check(codes('deutsch')[0] === 'de', 'native name: "deutsch" -> de');
  check(codes('german')[0] === 'de', 'English name: "german" -> de');
  check(codes('DE')[0] === 'de', 'code: "DE" -> de first');
  check(codes('cest').indexOf('cs') !== -1, 'without diacritics: "cest" -> Čeština');
  check(codes('ИВРИТ').join() === 'he', 'case does not matter: an upper-case Russian name -> he');
  check(codes('עבר').join() === 'he', 'right to left: "עבר" -> he');
  check(codes('zh-hant')[0] === 'zh-Hant', 'code with a script: zh-hant');
  check(codes('qqq').length === 0, 'nothing found - empty');
  check(codes('укр', items('uk'))[0] === 'uk', 'in Ukrainian: a Ukrainian prefix -> uk first');
  var withAuto = api.webListRows(ru, [], 'опред', auto);
  check(withAuto.length === 1 && withAuto[0].item.code === 'auto', '"Detect" is searchable too');

  check(api.webLangIn('Русский', 'ru', true) === 'на русском', 'ru: Russian in the prepositional form');
  check(api.webLangIn('Английский', 'ru', true) === 'на английском', 'ru: English in the prepositional form');
  check(api.webLangIn('Иврит', 'ru', true) === 'на иврите', 'ru: Hebrew in the prepositional form');
  check(api.webLangIn('Хинди', 'ru', true) === 'на хинди', 'ru: an indeclinable name keeps its form');
  check(api.webLangIn('Китайский, упрощенное письмо', 'ru', true) === 'на китайском, упрощенное письмо', 'ru: Chinese with a script');
  check(api.webLangIn('Російська', 'uk', true) === 'російською', 'uk: the adverbial form');
  check(api.webLangIn('Норвезька', 'uk', true) === 'норвезькою', 'uk: the adverbial form (Norwegian)');
  check(api.webLangIn('Гінді', 'uk', true) === 'на гінді', 'uk: an indeclinable name with a preposition');
  check(api.webLangIn('Іврит', 'uk', true) === 'івритом', 'uk: Hebrew in the adverbial form');
  check(api.webLangIn('Russian', 'en', true) === 'in Russian', 'en: in Russian');
  check(api.webLangIn('Русский', 'ru', false) === 'на языке «Русский»', 'without Intl: the name in quotes');
  // All 39 ru/uk names give a meaningful form.
  ['ru', 'uk'].forEach(function (ui) {
    var bad = items(ui).map(function (it) { return api.webLangIn(it.ui, ui, true); })
      .filter(function (t) { return !/^(на [^ ]+|[^ ]+(ою|ом),?)/.test(t) || /undefined/.test(t); });
    check(bad.length === 0, ui + ': the "already in ..." form for all 39 languages' + (bad.length ? ': ' + bad : ''));
  });
};

/* ------------------------------------------------------------ run */

// only - a suite name or a list of names; empty - all. The unit_*.js files call main with
// their own suites when run directly (`node test/unit_detect.js`): without
// this they only registered suites and silently exited with code 0.
function main(only) {
  var names = only ? [].concat(only) : null;
  // Suites from the neighbouring files register in the same object.
  fs.readdirSync(__dirname).filter(function (n) { return /^unit_.*\.js$/.test(n); }).forEach(function (n) {
    require(path.join(__dirname, n));
  });
  // An unhandled promise rejection is a red error in the page console. Count them
  // over the whole run, not just the first 50 ms after loading the file.
  var unhandled = 0;
  process.on('unhandledRejection', function () { unhandled++; });
  Object.keys(suites).forEach(function (name) {
    if (names && names.indexOf(name) === -1) return;
    console.log(name);
    try { suites[name](); } catch (e) { fails.push(name + ': ' + e.stack); console.log('  FAIL ' + e.stack); }
  });
  // A rejected suite promise (an exception in the asynchronous part) used to break
  // Promise.all silently: the summary was not printed, and the exit code was 0.
  Promise.all(pending.map(function (p) {
    return Promise.resolve(p).then(null, function (e) { check(false, 'an asynchronous suite failed: ' + (e && e.stack || e)); });
  })).then(function () {
    return new Promise(function (r) { setTimeout(r, 50); });
  }).then(function () {
    check(unhandled === 0, 'no unhandled promise rejections: ' + unhandled);
    console.log('\nchecks: ' + (passed + fails.length) + ', failed: ' + fails.length);
    process.exit(fails.length ? 1 : 0);
  });
}
module.exports.main = main;

if (require.main === module) main(process.argv[2]);
