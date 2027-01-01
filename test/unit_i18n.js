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

// 1.21.1. Default target language: one rule in three places - content.js, ui-lang.js
// (popup and welcome page) and background.js; they share no file.
u.suites.target_lang = function () {
  var content = u.read('content.js');
  var background = u.read('background.js');
  var contentCode = u.slice(content, '  var DEFAULT_TARGETS = [', '  var CONFIG = {');
  var bgCode = u.slice(background, 'const TARGETS = [', '/* ---------------- status for the popup') +
    u.slice(background, 'function baseLang(code) {', '// Entities') +
    u.slice(background, 'function installTarget(cb) {', 'function installDefaults() {');
  function chromeOf(ui, langs) {
    var i18n = { getUILanguage: function () { return ui; } };
    if (langs) i18n.getAcceptLanguages = function (cb) { cb(langs.slice()); };
    return { i18n: i18n, runtime: { lastError: null } };
  }
  function ofContent(ui, langs) { return u.run(contentCode, { chrome: chromeOf(ui, langs) }, 'defaultTargetLanguage()'); }
  function ofPage(ui) {
    var ctx = { chrome: chromeOf(ui), localStorage: null };
    ctx.self = ctx;
    return u.run(u.read('ui-lang.js'), ctx, 'self.SubtitleUiLang.defaultTarget()');
  }
  function ofWorker(ui) { return u.run(bgCode, { chrome: chromeOf(ui) }, "targetOf(uiLanguage()) || 'en'"); }
  var CASES = [['zh-TW', 'zh-Hant'], ['zh-HK', 'zh-Hant'], ['zh-MO', 'zh-Hant'], ['zh-Hant', 'zh-Hant'],
    ['zh-Hant-TW', 'zh-Hant'], ['zh-Hant-HK', 'zh-Hant'], ['zh_TW', 'zh-Hant'], ['zh_HK', 'zh-Hant'],
    ['zh_Hant', 'zh-Hant'], ['zh_Hant_TW', 'zh-Hant'], ['zh', 'zh'], ['zh-CN', 'zh'], ['zh_CN', 'zh'], ['zh-SG', 'zh'],
    ['zh-Hans', 'zh'], ['zh-Hans-HK', 'zh'], ['zh_Hans_HK', 'zh'], ['ru-RU', 'ru'], ['de-AT', 'de'], ['pt-BR', 'pt'],
    ['es-419', 'es'], ['ja', 'ja'], ['en-US', 'en'], ['en', 'en'], ['sk', 'sk'], ['fil', 'en'], ['', 'en'],
    ['nb', 'no'], ['nb-NO', 'no'], ['nn_NO', 'no'], ['no', 'no'], ['iw', 'he'], ['iw-IL', 'he'], ['in', 'id'], ['in_ID', 'id'], ['inh', 'en']];
  [['content.js', ofContent], ['ui-lang.js', ofPage], ['background.js', ofWorker]].forEach(function (f) {
    var bad = CASES.filter(function (c) { return f[1](c[0]) !== c[1]; })
      .map(function (c) { return c[0] + '->' + f[1](c[0]) + ' (expected ' + c[1] + ')'; });
    check(bad.length === 0, 'browser language -> target language, ' + CASES.length + ' tags, ' + f[0] + ': ' + (bad.length ? bad.join(', ') : 'ok'));
  });

  // 1.22: the welcome page names a browser language we do not translate into.
  [['sr-Latn', 'sr-latn'], ['fil', 'fil'], ['fa', 'fa'], ['en-GB', ''], ['nb', ''], ['iw', ''], ['zh-TW', ''], ['ru', ''], ['', '']].forEach(function (c) {
    var ctx = { chrome: chromeOf(c[0]), localStorage: null };
    ctx.self = ctx;
    var got = u.run(u.read('ui-lang.js'), ctx, 'self.SubtitleUiLang.missing()');
    check(got === c[1], 'browser ' + (c[0] || 'without a language') + ': not in the list - ' + JSON.stringify(got));
  });

  // The list is the same everywhere; the welcome page has the names from ⚙ on the video.
  var codes = u.run(contentCode, { chrome: chromeOf('en') }, 'DEFAULT_TARGETS');
  var panel = u.run('var x = ' + u.slice(content, '  var TARGET_LANGUAGES = [', '];').split(' = ')[1] + ']', {}, 'x');
  var ctx = { chrome: chromeOf('en'), localStorage: null };
  ctx.self = ctx;
  var pairs = u.run(u.read('ui-lang.js'), ctx, 'self.SubtitleUiLang.TARGETS');
  var worker = u.run(bgCode, { chrome: chromeOf('en') }, 'TARGETS');
  function same(a, b) { return JSON.stringify(a) === JSON.stringify(b); }
  var pageCodes = pairs.map(function (p) { return p[0]; });
  check(codes.length === 39 && same(codes, worker) && same(codes, pageCodes) &&
    same(codes.slice().sort(), panel.map(function (o) { return o.code; }).sort()), 'the list of 39 languages is the same in content.js, ⚙, ui-lang.js and background.js');
  var names = {};
  pairs.forEach(function (p) { names[p[0]] = p[1]; });
  var odd = panel.filter(function (o) { return !/^zh/.test(o.code) && names[o.code] !== o.label; }).map(function (o) { return o.code; });
  check(odd.length === 0 && names.zh === '简体中文' && names['zh-Hant'] === '繁體中文', 'language names are the same as in ⚙, the Chinese ones are native' + (odd.length ? ': ' + odd : ''));

  // A new install (background.js) and "Reset settings" (content.js) give the same result.
  // null - the install writes nothing: the language follows the UI.
  [[['en-US', 'ru'], 'en-US', 'ru', 'ru'], [['en-US', 'en'], 'en-US', null, 'en'], [['en-US', 'zh-TW', 'fr'], 'en-US', 'zh-Hant', 'zh-Hant'],
    [['en-GB', 'fil', 'zh-HK'], 'en-GB', 'zh-Hant', 'zh-Hant'], [['en-US', 'zh-CN'], 'en-US', 'zh', 'zh'], [['ru', 'en-US', 'de'], 'en-US', 'ru', 'ru'],
    [['de', 'en', 'fr'], 'de', null, 'de'], [['zh-TW', 'en', 'ja'], 'zh-TW', null, 'zh-Hant'], [['fil', 'ru'], 'fil', null, 'en'], [['en-US', 'nb', 'fr'], 'en-US', 'no', 'no'], [null, 'en-US', null, 'en']
  ].forEach(function (c) {
    var ctx = { chrome: chromeOf(c[1], c[0]) };
    var install = u.run(bgCode, ctx, '(function () { var got = "no answer"; installTarget(function (t) { got = t; }); return got; })()');
    var reset = u.run(contentCode, { chrome: chromeOf(c[1], c[0]) }, '(function () { var got = "no answer"; freshTargetLanguage(function (t) { got = t; }); return got; })()');
    check(install === c[2] && reset === c[3], 'UI ' + c[1] + ', languages ' + JSON.stringify(c[0]) + ': install writes ' + install + ', reset gives ' + reset);
    var keep = ofContent(c[1], c[0]);
    check(keep === (c[1] === 'en-US' || c[1] === 'en-GB' ? 'en' : c[3]), '  no saved language (update) - still ' + keep);
  });

  // Translation: "already in the target language" tells the two Chinese scripts apart.
  var api = u.run(u.slice(content, '  function isHant(lang) {', '  // Browser language tag') + u.slice(content, '    function normLang(lang) {', '    function remember(key, value) {'),
    {}, '{ same: sameLang, tag: sourceTag }');
  [['zh-TW', 'zh-Hant', true], ['zh-HK', 'zh-Hant', true], ['zh_Hant', 'zh-Hant', true], ['zh-Hant', 'zh-Hant', true],
    ['zh-CN', 'zh-Hant', false], ['zh-Hans-HK', 'zh-Hant', false], ['zh', 'zh-Hant', false], ['en', 'zh-Hant', false],
    ['zh-TW', 'zh', true], ['zh', 'zh', true], ['zh-CN', 'zh', true], ['en-US', 'en', true], ['en', 'ru', false], ['nb-NO', 'no', true], ['nn', 'no', true], ['iw', 'he', true]].forEach(function (c) {
    check(api.same(c[0], c[1]) === c[2] && api.same(api.tag(c[0]), c[1]) === c[2],
      'subtitles ' + c[0] + ', target ' + c[1] + ': ' + (c[2] ? 'already in the target language' : 'translated'));
  });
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
    packDownload: 'errGesture', device: 'errNoModel', edgeAi: 'errNoPromptEdge' };
  LANGS.forEach(function (lang) {
    var why = evalLiteral(literalAfter(popup, dictVar(lang))).why;
    Object.keys(pairs).forEach(function (k) {
      var a = why && why[k];
      var b = strings[pairs[k]] && strings[pairs[k]][lang];
      check(!!a && a === b, lang + ': popup why.' + k + ' == STRINGS.' + pairs[k] + (a === b ? '' : ' - «' + a + '» / «' + b + '»'));
    });
  });
};

var EDGE_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/159.0 Safari/537.36 Edg/159.0';
function keymapFor(nav) {
  var box = { navigator: nav };
  new Function('self', u.read('keymap.js'))(box);
  return box.SubtitleKeymap;
}
function edgeKeymap() { return keymapFor({ userAgent: EDGE_UA }); }

// 1.21.1: Edge is recognised by the UA or the brand; Chrome, Brave and Opera are not Edge.
u.suites.edge_detect = function () {
  var chromeUa = EDGE_UA.replace(' Edg/159.0', '');
  check(edgeKeymap().isEdge === true, 'Edge: by "Edg/" in the UA');
  check(keymapFor({ userAgent: chromeUa, userAgentData: { brands: [{ brand: 'Chromium' }, { brand: 'Microsoft Edge' }] } }).isEdge === true,
    'Edge: by the brand when the UA pretends to be Chrome');
  check(keymapFor({ userAgent: chromeUa, userAgentData: { brands: [{ brand: 'Google Chrome' }] } }).isEdge === false, 'Chrome is not Edge');
  check(keymapFor({ userAgent: chromeUa + ' OPR/120.0' }).isEdge === false, 'Opera is not Edge');
  check(keymapFor(undefined).isEdge === false, 'no navigator - not Edge');
};

// 1.21.1: no string that goes through edgeText keeps Chrome in any form
// ("Chromu", "Chromes"), while the store name Chrome Web Store stays whole.
u.suites.edge_text = function () {
  var km = edgeKeymap();
  var left = [];
  var grammar = [];
  // Wrong next to "Edge": preposition, particle, vowel harmony, article.
  var WRONG = { en: /\ba Edge/, fr: /\b[Dd]e Edge/, tr: /Edge’[uıa]/, ko: /Edge(이|은|을|과|으로)(?!다)/ };
  function one(text, lang, where) {
    var out = km.edgeText(text, lang);
    if (/Chrom|138/.test(out.replace(/Chrome Web Store/g, ''))) left.push(where + ': ' + out.slice(0, 90));
    if (WRONG[lang] && WRONG[lang].test(out)) grammar.push(where + ': ' + out.slice(0, 90));
  }
  function walk(o, lang, where) {
    Object.keys(o).forEach(function (k) {
      if (k === 'askStore') return;    // store names do not go through edgeText (S_STORE in popup.js)
      if (typeof o[k] === 'string') one(o[k], lang, where + '.' + k);
      else if (o[k] && typeof o[k] === 'object') walk(o[k], lang, where + '.' + k);
    });
  }
  ['content.js', 'typing.js'].forEach(function (f) {
    var strings = evalLiteral(literalAfter(u.read(f), 'var STRINGS = {'));
    Object.keys(strings).forEach(function (k) {
      LANGS.forEach(function (lang) { if (strings[k][lang]) one(strings[k][lang], lang, f + ':' + lang + '.' + k); });
    });
  });
  LANGS.forEach(function (lang) {
    ['popup.js', 'welcome.js', 'study.js'].forEach(function (f) { walk(evalLiteral(literalAfter(u.read(f), dictVar(lang))), lang, f + ':' + lang); });
  });
  check(left.length === 0, 'edgeText: neither "Chrome" nor "138" in the texts for Edge' + (left.length ? ' - ' + left.length + ': ' + left.slice(0, 12).join(' | ') : ''));
  check(grammar.length === 0, 'edgeText: prepositions, particles and articles next to Edge follow the language rules' + (grammar.length ? ' - ' + grammar.length + ': ' + grammar.slice(0, 12).join(' | ') : ''));
  check(km.edgeText('la IA de Chrome', 'es') === 'la IA de Edge', 'edgeText: leaves the Spanish "de Edge" alone');
  check(km.edgeText('l’IA de Chrome', 'fr') === 'l’IA d’Edge', 'edgeText: the French "d’Edge"');
  check(km.edgeText('Chrome Web Store') === 'Chrome Web Store', 'edgeText: leaves the store name alone');
  check(km.edgeText('нужен Google Chrome 138+ на компьютере') === 'нужен Edge 148+ на компьютере', 'edgeText: the version is Edge 148+');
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
    // The third run is Edge: the dictionary is rewritten by the real edgeDict from keymap.js.
    ['', 'Brave', 'Edge'].forEach(function (browser) {
      if (browser === 'Edge') S = edgeKeymap().edgeDict(S, lang);
      var api = u.run(code, { S: S, isBrave: function () { return browser === 'Brave'; }, isEdge: function () { return browser === 'Edge'; } }, '{ statusReason: statusReason, hintText: hintText }');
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
          if (browser === 'Edge' && /Chrom/.test(text)) long.push(t + '/' + m + ': Chrome named in Edge - ' + text);
          // Failure - red, "cannot do it" - grey.
          if (/^error/.test(t) && rt.cls !== 'v bad') long.push(t + ': class ' + rt.cls);
          if ((t === 'unsupported' || t === 'unavailable') && rt.cls !== 'v off') long.push(t + ': class ' + rt.cls);
          if ((m === 'unsupported' || m === 'unavailable') && rm.cls !== 'v off') long.push(m + ' (AI): class ' + rm.cls);
        });
      });
      check(long.length === 0, lang + (browser ? ', ' + browser : '') + ': ' + seen + ' status combinations - the reason line up to ' +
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
    var fn = u.run(code, { T: T, KEYMAP: null }, 'friendlyBgError');
    var edgeFn = u.run(code, { T: T, KEYMAP: edgeKeymap() }, 'friendlyBgError');
    check(edgeFn('no-prompt-api').message === strings.errNoPromptEdge[lang], lang + ': Edge, no-prompt-api -> errNoPromptEdge');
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

// DeepL API Free (500k a month) can no longer be ordered: new users get the Developer plan,
// 1M characters once. The old promise must not come back in any language.
u.suites.deepl_plan = function () {
  var popup = u.read('popup.js');
  var welcome = u.read('welcome.js');
  LANGS.forEach(function (lang) {
    var p = evalLiteral(literalAfter(popup, dictVar(lang)));
    var w = evalLiteral(literalAfter(welcome, dictVar(lang)));
    [['deeplNone', p.deeplNone], ['deeplNoneEdge', p.deeplNoneEdge], ['s4', w.s4]].forEach(function (x) {
      check(/deepl\.com → API → Developer/.test(x[1]) && !/→ Free|500|50 ?[万萬만]/.test(x[1]) && /1|100/.test(x[1]),
        'DeepL ' + lang + ' ' + x[0] + ': Developer plan and a one-time million: ' + x[1]);
    });
  });
};

// The word for "extension" and the comma are the same as in the neighbouring popup strings.
u.suites.no_script_words = function () {
  var popup = u.read('popup.js');
  var tr = evalLiteral(literalAfter(popup, dictVar('tr'))).noScript;
  var zh = evalLiteral(literalAfter(popup, dictVar('zh-CN'))).noScript;
  check(/^Eklenti /.test(tr), 'tr noScript: Eklenti: ' + tr);
  check(/，/.test(zh) && !/,/.test(zh), 'zh-CN noScript: full-width comma: ' + zh);
};

// Running the file directly - only its own suites (see main in unit.js).
if (require.main === module) u.main(['i18n', 'ui_lang', 'target_lang', 'dashes', 'reasons', 'edge_detect', 'edge_text', 'reasons_short', 'reasons_bg', 'csv_roundtrip', 'deepl_plan', 'no_script_words']);
