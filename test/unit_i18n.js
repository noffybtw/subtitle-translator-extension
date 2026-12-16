// Completeness of the UI translations: every string exists in all sixteen languages - en,
// ru, uk, since 1.17 es, de, pt, pl, cs, since 1.20 fr, it, tr, ja, ko, id, zh-CN, zh-TW.
//
// The dictionaries are cut out of the extension files themselves (var STRINGS in content.js,
// var S_EN / S_RU / ... / S_CS in popup.js, study.js, welcome.js) and run in vm.
// The test fails if a key is missing in at least one language, if a string has different
// placeholders ({key}, {n}), if arrays differ in length, if a function returns nothing in one of
// the languages - and if a long dash crept into the extension files.
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
var u = require('./unit.js');
var check = u.check;

var LANGS = ['en', 'ru', 'uk', 'es', 'de', 'pt', 'pl', 'cs', 'fr', 'it', 'tr', 'ja', 'ko', 'id', 'zh-CN', 'zh-TW'];

// Dictionary name in the file: zh-CN -> S_ZH_CN.
function dictVar(lang) { return 'var S_' + lang.toUpperCase().replace('-', '_') + ' = {'; }

var S_ALL_LINE = 'var S_ALL = { ' + LANGS.map(function (l) {
  return (/-/.test(l) ? "'" + l + "'" : l) + ': ' + dictVar(l).slice(4, -4);
}).join(', ') + ' };';
// _locales folders: Portuguese in the store is two locales (Brazil and Portugal).
var LOCALES = ['en', 'ru', 'uk', 'es', 'de', 'pt_BR', 'pt_PT', 'pl', 'cs',
  // since 1.19 - only the store listing (name and short description), the UI is not translated into these
  'zh_TW', 'zh_CN', 'tr', 'it', 'fr', 'ja', 'ko', 'id'];

// The object literal starting at the first "{" after the marker - aware of strings and comments.
function literalAfter(src, marker) {
  var at = src.indexOf(marker);
  if (at === -1) throw new Error('no marker ' + marker);
  var i = src.indexOf('{', at + marker.length - 1);
  var depth = 0;
  var q = null;
  for (var j = i; j < src.length; j++) {
    var c = src[j];
    if (q) {
      if (c === '\\') { j++; continue; }
      if (c === q) q = null;
      continue;
    }
    if (c === '/' && src[j + 1] === '/') { j = src.indexOf('\n', j); continue; }
    if (c === '/' && src[j + 1] === '*') { j = src.indexOf('*/', j) + 1; continue; }
    if (c === "'" || c === '"' || c === '`') { q = c; continue; }
    if (c === '{') depth++;
    if (c === '}') { depth--; if (depth === 0) return src.slice(i, j + 1); }
  }
  throw new Error('unclosed literal after ' + marker);
}

function plural(n, one, few, many) {
  var d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}

// Polish and Czech - as in study.js and popup.js.
function pluralPl(n, one, few, many) {
  var d = n % 10, h = n % 100;
  if (n === 1) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}

function pluralCs(n, one, few, many) {
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
}

function evalLiteral(text) {
  var ctx = vm.createContext({ plural: plural, pluralPl: pluralPl, pluralCs: pluralCs, Math: Math });
  return vm.runInContext('(' + text + ')', ctx);
}

function placeholders(s) {
  return (String(s).match(/\{[a-z]+\}/g) || []).sort().join(',');
}

var SAMPLE_ARGS = [1, 2, 5, 21];

// Two values of one key in different languages must be of the same kind.
function compare(where, a, b, langB) {
  var ta = Array.isArray(a) ? 'array' : typeof a;
  var tb = Array.isArray(b) ? 'array' : typeof b;
  if (ta !== tb) { check(false, where + ': in ' + langB + ' a different type (' + tb + ' instead of ' + ta + ')'); return; }
  if (ta === 'string') {
    if (!String(b).trim() && String(a).trim()) check(false, where + ': empty string in ' + langB);
    if (placeholders(a) !== placeholders(b)) check(false, where + ': placeholders differ in ' + langB);
    return;
  }
  if (ta === 'array') {
    if (a.length !== b.length) { check(false, where + ': array length in ' + langB + ' ' + b.length + ' instead of ' + a.length); return; }
    for (var i = 0; i < a.length; i++) compare(where + '[' + i + ']', a[i], b[i], langB);
    return;
  }
  if (ta === 'function') {
    if (a.length !== b.length) check(false, where + ': the function in ' + langB + ' has a different number of arguments');
    SAMPLE_ARGS.forEach(function (n) {
      var args = [];
      for (var k = 0; k < Math.max(1, b.length); k++) args.push(k === 0 && typeof n === 'number' ? n : 3);
      var out;
      try { out = b.apply(null, args); } catch (e) { check(false, where + ': the function in ' + langB + ' throws: ' + e.message); return; }
      if (typeof out !== 'string' || !out.trim() && args[0] !== 0) {
        // dueNow(0) and rareLine(0) are legitimately empty - call them with a non-zero value
        check(false, where + '(' + args.join(',') + ') in ' + langB + ' returned ' + JSON.stringify(out));
      }
      if (/undefined|NaN/.test(out)) check(false, where + ' in ' + langB + ': ' + out);
    });
    return;
  }
  if (ta === 'object' && a) {
    var ka = Object.keys(a).sort();
    var kb = Object.keys(b).sort();
    ka.forEach(function (k) {
      if (!(k in b)) { check(false, where + '.' + k + ': missing in ' + langB); return; }
      compare(where + '.' + k, a[k], b[k], langB);
    });
    kb.forEach(function (k) { if (!(k in a)) check(false, where + '.' + k + ': extra key in ' + langB); });
  }
}

u.suites.i18n = function () {
  // --- content.js: { ru, en, uk } for every key
  var content = u.read('content.js');
  var strings = evalLiteral(literalAfter(content, 'var STRINGS = {'));
  var keys = Object.keys(strings);
  var bad = [];
  keys.forEach(function (k) {
    LANGS.forEach(function (lang) {
      var v = strings[k][lang];
      if (typeof v !== 'string' || !v.length) bad.push(k + '.' + lang);
    });
    LANGS.forEach(function (lang) {
      if (placeholders(strings[k].en) !== placeholders(strings[k][lang])) bad.push(k + ' (placeholders in ' + lang + ')');
    });
  });
  check(bad.length === 0, 'content.js STRINGS: all ' + keys.length + ' keys in ' + LANGS.join('/') + (bad.length ? ' - missing: ' + bad.join(', ') : ''));

  // Every T('key') in the code exists in the table.
  var used = {};
  // A key both as the first argument and as a ternary branch: T(ok ? 'webCopied' : 'webCopyFail').
  // Strings after === ('done') are comparisons, not keys: take only after "(", "?" and ":".
  (content.match(/\bT[KN]?\([^()]*\)/g) || []).forEach(function (call) {
    var args = call.replace(/^T[KN]?\(/, '');
    var re = /(?:^|[?:])\s*'([A-Za-z0-9_]+)'/g;
    for (var m = re.exec(args); m; m = re.exec(args)) used[m[1]] = 1;
  });
  check(used.webCopyFail && used.webStop && used.webCopied, 'T(...) with a ternary is checked too: ' +
    ['webCopyFail', 'webStop', 'webCopied'].filter(function (k) { return used[k]; }));
  // T('mode_' + mode) and T('hkShort_' + id) are composite keys: they are checked by name below.
  var missing = Object.keys(used).filter(function (k) { return !/_$/.test(k) && !strings[k]; });
  ['mode_hover', 'mode_dual', 'mode_off'].forEach(function (k) { if (!strings[k]) missing.push(k); });
  check(missing.length === 0, 'content.js: every T(...) exists in STRINGS' + (missing.length ? ' - missing: ' + missing.join(', ') : ''));
  var shortKeys = ['saveLine', 'undo', 'mode', 'replay', 'prevLine', 'nextLine', 'pause', 'saveWord', 'explain', 'speak'];
  var noShort = shortKeys.filter(function (id) { return !strings['hkShort_' + id]; });
  check(noShort.length === 0, 'content.js: every key action has a short name' + (noShort.length ? ': ' + noShort : ''));

  // --- extension pages: three dictionaries of the same shape
  ['popup.js', 'study.js', 'welcome.js'].forEach(function (file) {
    var src = u.read(file);
    var tables = {};
    LANGS.forEach(function (lang) {
      tables[lang] = evalLiteral(literalAfter(src, dictVar(lang)));
    });
    var before = 0;
    LANGS.slice(1).forEach(function (lang) { compare(file, tables.en, tables[lang], lang); });
    check(true, file + ': ' + LANGS.join('/') + ' - ' + Object.keys(tables.en).length + ' keys, the shape matches (failures above, if any)');
    check(src.indexOf(S_ALL_LINE) !== -1, file + ': S_ALL knows all ' + LANGS.length + ' languages');
    // Every S.key the code reads exists in the dictionary.
    var usedKeys = {};
    (src.match(/\bS\.([A-Za-z0-9_]+)/g) || []).forEach(function (m) { usedKeys[m.slice(2)] = 1; });
    var absent = Object.keys(usedKeys).filter(function (k) { return !(k in tables.en); });
    check(absent.length === 0, file + ': every S.* from the code exists in the dictionary' + (absent.length ? ' - missing: ' + absent.join(', ') : ''));
  });

  // --- keymap: every action has a label in the popup in all languages
  var popup = u.read('popup.js');
  var ctx = {};
  vm.createContext(ctx);
  vm.runInContext(u.read('keymap.js'), ctx);
  LANGS.forEach(function (lang) {
    var t = evalLiteral(literalAfter(popup, dictVar(lang)));
    // 1.21: the typing scope is not part of the popup's shared key list - its row is in the
    // "Typing translation" section with its own labels (checked by a browser test).
    var none = ctx.SubtitleKeymap.ACTIONS.filter(function (a) { return a.scope !== 'typing' && (!t.act || !t.act[a.id]); }).map(function (a) { return a.id; });
    check(none.length === 0, 'popup ' + lang + ': labels of all key actions' + (none.length ? ' - missing: ' + none : ''));
  });

  // --- _locales
  var loc = {};
  LOCALES.forEach(function (lang) {
    loc[lang] = JSON.parse(fs.readFileSync(path.join(u.EXT, '_locales', lang, 'messages.json'), 'utf8'));
  });
  LOCALES.forEach(function (lang) {
    var same = JSON.stringify(Object.keys(loc[lang]).sort()) === JSON.stringify(Object.keys(loc.en).sort());
    check(same, '_locales/' + lang + ': the same keys as en');
    Object.keys(loc[lang]).forEach(function (k) {
      check(!!String(loc[lang][k].message || '').trim(), '_locales/' + lang + '/' + k + ' is not empty');
    });
    check(loc[lang].extDesc.message.length <= 132, '_locales/' + lang + ': extDesc no longer than 132 characters');
    check(loc[lang].extName.message.length <= 75, '_locales/' + lang + ': extName no longer than 75 characters');
  });
};

// UI language: ui-lang.js and content.js choose the same way, the popup offers
// all languages under their own names.
u.suites.ui_lang = function () {
  function uiLang(browser) {
    var ctx = { chrome: { i18n: { getUILanguage: function () { return browser; } } }, localStorage: null };
    ctx.self = ctx;
    vm.createContext(ctx);
    vm.runInContext(u.read('ui-lang.js'), ctx);
    return ctx.SubtitleUiLang;
  }
  var content = u.read('content.js');
  var code = u.slice(content, '  var UI_LANGS = [', '  var LANG = browserUiLang();');
  function contentLang(browser) {
    return u.run(code, { chrome: { i18n: { getUILanguage: function () { return browser; } } } }, 'browserUiLang()');
  }
  var CASES = [['es-419', 'es'], ['es', 'es'], ['de-AT', 'de'], ['de', 'de'], ['pt-BR', 'pt'], ['pt-PT', 'pt'],
    ['pl', 'pl'], ['pl-PL', 'pl'], ['cs', 'cs'], ['cs-CZ', 'cs'], ['uk', 'uk'], ['ru-RU', 'ru'], ['en-US', 'en'],
    ['sk', 'en'], ['csb', 'en'],
    // 1.20: eight new languages; Chinese by script and region, in is the old code of id
    ['fr', 'fr'], ['fr-CA', 'fr'], ['it-IT', 'it'], ['tr-TR', 'tr'], ['ja-JP', 'ja'], ['ko-KR', 'ko'],
    ['id-ID', 'id'], ['in', 'id'], ['in-ID', 'id'], ['zh-TW', 'zh-TW'], ['zh-HK', 'zh-TW'], ['zh-MO', 'zh-TW'],
    ['zh-Hant', 'zh-TW'], ['zh-Hant-TW', 'zh-TW'], ['zh_TW', 'zh-TW'], ['zh-CN', 'zh-CN'], ['zh', 'zh-CN'],
    ['zh-SG', 'zh-CN'], ['zh-Hans-HK', 'zh-CN'], ['fil', 'en'], ['ind', 'en']];
  var bad = CASES.filter(function (c) { return uiLang(c[0]).fromBrowser() !== c[1] || contentLang(c[0]) !== c[1]; });
  check(bad.length === 0, 'browser language -> UI language (ui-lang.js and content.js): ' +
    (bad.length ? bad.map(function (c) { return c[0] + '->' + uiLang(c[0]).fromBrowser() + '/' + contentLang(c[0]); }) : 'ok'));
  var api = uiLang('en');
  check(JSON.stringify(api.LANGS.slice().sort()) === JSON.stringify(LANGS.slice().sort()), 'ui-lang.js knows all ' + LANGS.length + ' languages: ' + api.LANGS);
  check(api.resolve('cs') === 'cs' && api.resolve('de') === 'de' && api.resolve('zh-TW') === 'zh-TW' && api.resolve('el') === 'en', 'the user choice beats the browser language');
  var popup = u.read('popup.js');
  var names = { es: 'Español', de: 'Deutsch', pt: 'Português', pl: 'Polski', cs: 'Čeština', fr: 'Français',
    it: 'Italiano', tr: 'Türkçe', ja: '日本語', ko: '한국어', id: 'Bahasa Indonesia', 'zh-CN': '简体中文', 'zh-TW': '繁體中文' };
  var missing = Object.keys(names).filter(function (k) { return popup.indexOf("['" + k + "', '" + names[k] + "']") === -1; });
  check(missing.length === 0, 'popup: UI languages under their own names' + (missing.length ? ' - missing: ' + missing : ''));
  var uiConst = /var UI_LANGS = (\[[^\]]*\]);/.exec(content);
  check(uiConst && JSON.stringify(JSON.parse(uiConst[1].replace(/'/g, '"')).sort()) === JSON.stringify(LANGS.slice().sort()),
    'content.js UI_LANGS - all ' + LANGS.length + ' languages');
};

// Long dashes (U+2014, U+2013) are forbidden in the extension texts: hyphen only.
u.suites.dashes = function () {
  var found = [];
  (function walk(dir) {
    fs.readdirSync(dir).forEach(function (name) {
      var full = path.join(dir, name);
      if (fs.statSync(full).isDirectory()) { walk(full); return; }
      if (!/\.(js|html|css|json|md|txt)$/.test(name)) return;
      var lines = fs.readFileSync(full, 'utf8').split('\n');
      lines.forEach(function (line, i) {
        if (/[—–]/.test(line)) found.push(path.relative(u.BASE, full) + ':' + (i + 1));
      });
    });
  })(u.EXT);
  check(found.length === 0, 'no long dashes in extension/' + (found.length ? ': ' + found.join(', ') : ''));
};

// 1.15: the plain-words reason is the same in the popup and in the video toasts.
u.suites.reasons = function () {
  var strings = evalLiteral(literalAfter(u.read('content.js'), 'var STRINGS = {'));
  var popup = u.read('popup.js');
  var pairs = { noTranslator: 'errUnsupported', noAi: 'errNoPrompt', pair: 'errUnavailable',
    packDownload: 'errGesture', device: 'errNoModel' };
  LANGS.forEach(function (lang) {
    var why = evalLiteral(literalAfter(popup, dictVar(lang))).why;
    Object.keys(pairs).forEach(function (k) {
      var a = why && why[k];
      var b = strings[pairs[k]] && strings[pairs[k]][lang];
      check(!!a && a === b, lang + ': popup why.' + k + ' == STRINGS.' + pairs[k] + (a === b ? '' : ' - «' + a + '» / «' + b + '»'));
    });
  });
};

// 1.15: the reason line in the status card is at most two lines in a 300px
// popup, that is ~80 characters. All Chrome answers for both rows
// and all their combinations are checked - with the real statusReason and hintText from popup.js.
var HINT_MAX = 80;
u.suites.reasons_short = function () {
  var popup = u.read('popup.js');
  var code = u.slice(popup, 'function statusReason(kind, value) {', 'function badge(el, kind, value) {') +
    u.slice(popup, 'function hintText(list) {', 'function statusHint(list) {');
  var VALUES = ['available', 'downloadable', 'unsupported', 'unavailable', 'error: Could not establish connection'];
  LANGS.forEach(function (lang) {
    var S = evalLiteral(literalAfter(popup, dictVar(lang)));
    [false, true].forEach(function (brave) {
      var api = u.run(code, { S: S, isBrave: function () { return brave; } }, '{ statusReason: statusReason, hintText: hintText }');
      var long = [];
      var seen = 0;
      VALUES.forEach(function (t) {
        VALUES.forEach(function (m) {
          var rt = api.statusReason('translator', t); rt.kind = 'translator';
          var rm = api.statusReason('model', m); rm.kind = 'model';
          var text = api.hintText([rt, rm]);
          if (rt.key || rm.key) {
            seen++;
            if (!text || /undefined/.test(text)) long.push(t + '/' + m + ': empty "' + text + '»');
            else if (text.length + 1 > HINT_MAX) long.push(t + '/' + m + ' (' + (text.length + 1) + '): ' + text);
          } else if (text) long.push(t + '/' + m + ': extra line "' + text + '»');
          // Failure - red, "cannot do it" - grey.
          if (/^error/.test(t) && rt.cls !== 'v bad') long.push(t + ': class ' + rt.cls);
          if ((t === 'unsupported' || t === 'unavailable') && rt.cls !== 'v off') long.push(t + ': class ' + rt.cls);
          if ((m === 'unsupported' || m === 'unavailable') && rm.cls !== 'v off') long.push(m + ' (AI): class ' + rm.cls);
        });
      });
      check(long.length === 0, lang + (brave ? ', Brave' : '') + ': ' + seen + ' status combinations - the reason line up to ' +
        HINT_MAX + ' characters, classes v off / v bad' + (long.length ? ' - ' + long.join(' | ') : ''));
    });
    // Details only for existing reasons: a typo in a key would silently lose the text.
    var stray = Object.keys(S.whyMore).filter(function (k) { return !(k in S.why); });
    check(stray.length === 0, lang + ': S.whyMore only for reasons from S.why' + (stray.length ? ' - ' + stray : ''));
  });
};

// Machine reasons from the service worker turn into the same text as in the popup.
u.suites.reasons_bg = function () {
  var content = u.read('content.js');
  var strings = evalLiteral(literalAfter(content, 'var STRINGS = {'));
  var code = u.slice(content, '  function friendlyBgError(message) {', '  // If the service worker is killed');
  LANGS.forEach(function (lang) {
    var T = function (k) { return strings[k][lang]; };
    var fn = u.run(code, { T: T }, 'friendlyBgError');
    check(fn('model-unavailable').message === strings.errNoModel[lang], lang + ': model-unavailable -> errNoModel');
    check(fn('no-prompt-api').message === strings.errNoPrompt[lang], lang + ': no-prompt-api -> errNoPrompt');
  });
};

// 1.17: a CSV exported in any UI language is imported back.
// The export writes the header in the UI language (S.csvHead), while the import recognized only
// ru/uk/en: the header of a German export was not recognized, columns were taken in order -
// and the line "Wort oder Phrase, Übersetzung..." landed in the list as a phrase.
u.suites.csv_roundtrip = function () {
  var src = u.read('study.js');
  var code = u.slice(src, 'function pad2(n) {', '\n') +
    u.slice(src, 'function csvCell(value) {', 'function columns() {') +
    u.slice(src, 'function rowsOf(entry) {', 'function download(name, blob) {') +
    u.slice(src, 'function stamp() {', 'function exportCsv() {') +
    u.slice(src, 'function parseCsv(text) {', 'function entriesFromJson(text) {');
  // Headers of 16 languages are recognized by S_ALL[*].csvHead (csvHeadField) - pass the same dictionaries.
  var all = {};
  LANGS.forEach(function (lang) { all[lang] = evalLiteral(literalAfter(src, dictVar(lang))); });
  var api = u.run(code, { S_ALL: all }, '{ cell: csvCell, row: rowsOf, parse: entriesFromCsv }');
  var entry = { word: 'cut corners', type: 'phrase', translation: 'халтурить', sentence: 'Do not cut corners.',
    sentenceTranslation: 'Не халтурь.', source: 'example.com', date: '2026-10-01' };
  LANGS.forEach(function (lang) {
    var head = evalLiteral(literalAfter(src, dictVar(lang))).csvHead;
    // That is how exportCsv writes; the second variant - Excel re-saved with ";".
    var comma = [head.map(api.cell).join(','), api.row(entry).map(api.cell).join(',')].join('\r\n');
    var semi = [head.join(';'), api.row(entry).join(';')].join('\r\n');
    [['comma', comma], ['Excel, «;»', semi]].forEach(function (v) {
      var got = api.parse(v[1]);
      var e = got[0] || {};
      check(got.length === 1 && e.word === 'cut corners' && e.type === 'phrase' && e.translation === 'халтурить' &&
        e.sentence === 'Do not cut corners.' && e.sentenceTranslation === 'Не халтурь.' && e.source === 'example.com' &&
        e.date === '2026-10-01',
        'CSV ' + lang + ' (' + v[0] + '): header recognized, one entry by its columns: ' + JSON.stringify(got));
    });
  });
};

// Running the file directly - only its own suites (see main in unit.js).
if (require.main === module) u.main(['i18n', 'ui_lang', 'dashes', 'reasons', 'reasons_short', 'reasons_bg', 'csv_roundtrip']);
