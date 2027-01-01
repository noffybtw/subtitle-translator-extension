// 1.21: pure functions of "typing translation" (extension/typing-core.js): allowed field,
// "message field", mask and style mirror, chat key and its hash, "already in the target language",
// text normalization for comparisons. The file loads two ways - as a content script
// (global self, like keymap.js) and through require - and both must give the same result.
// The Translator / LanguageDetector stubs follow the shape of the real ones (string -> string;
// detect -> [{detectedLanguage, confidence}]); how they behave in real Chrome is
// not verified, so the bad samples (stubs that eat and duplicate placeholders) are here.
'use strict';

var fs = require('fs');
var path = require('path');
var vm = require('vm');
var u = require('./unit.js');
var check = u.check;

var FILE = path.join(u.EXT, 'typing-core.js');

function loadVm() {
  var ctx = {};
  vm.createContext(ctx);
  vm.runInContext(u.read('typing-core.js'), ctx);
  return ctx.SubtitleTyping && ctx.SubtitleTyping.core;
}
function loadNode() { return require(FILE); }

// Fake field: exactly the properties fieldKind reads on a real element.
function el(p) {
  p = p || {};
  var attrs = p.attrs || {};
  var o = {
    tagName: (p.tag || 'TEXTAREA').toUpperCase(),
    type: p.type,
    id: p.id || '', name: p.name || '', placeholder: p.placeholder || '',
    className: p.cls || '',
    readOnly: !!p.readOnly, disabled: !!p.disabled,
    isContentEditable: !!p.ce,
    parentElement: p.parent || null,
    ownerDocument: { designMode: p.design || 'off', location: { hostname: p.host != null ? p.host : 'chat.example.com' } },
    getAttribute: function (n) { return Object.prototype.hasOwnProperty.call(attrs, n) ? attrs[n] : null; },
    getBoundingClientRect: function () { return { height: p.height == null ? 60 : p.height }; }
  };
  if (p.type === undefined && o.tagName === 'INPUT') o.type = 'text';
  if (p.type === undefined && o.tagName === 'TEXTAREA') o.type = 'textarea';
  if (p.hostEl) o.getRootNode = function () { return { host: p.hostEl }; };
  // about:blank / srcdoc frame: hostname '', the parent host is in ancestorOrigins (DOMStringList) or document.domain
  if (p.ancestors) o.ownerDocument.location.ancestorOrigins = p.ancestors;
  if (p.domain != null) o.ownerDocument.domain = p.domain;
  return o;
}
function box(tag, cls, parent) { return el({ tag: tag, cls: cls, parent: parent }); }

function asyncTest(name, fn) {
  u.pending.push(Promise.resolve().then(fn).then(null, function (e) { check(false, name + ': failed ' + (e && e.stack || e)); }));
}

// Language of the line under the field: the script in the tag beats the country (zh-Hans-HK is Simplified).
u.suites.typing_ui_lang = function () {
  var code = u.slice(u.read('typing.js'), '  function browserUiLang() {', '  function T(key, vars) {');
  [['zh-Hans-HK', 'zh-CN'], ['zh-Hant-HK', 'zh-TW'], ['zh-HK', 'zh-TW'], ['zh', 'zh-CN'], ['in', 'id'], ['nb', 'en']].forEach(function (c) {
    var ctx = { chrome: { i18n: { getUILanguage: function () { return c[0]; } } }, navigator: {} };
    var got = u.run(code, ctx, 'browserUiLang()');
    check(got === c[1], c[0] + ' -> ' + got);
  });
};

u.suites.typing = function () {
  var core, nodeCore;
  try { core = loadVm(); nodeCore = loadNode(); } catch (e) { check(false, 'typing-core.js does not load: ' + e.message); return; }
  check(!!core && typeof core.fieldKind === 'function', 'self.SubtitleTyping.core exports fieldKind');
  check(Object.keys(core).sort().join() === Object.keys(nodeCore).sort().join(), 'module.exports and self.SubtitleTyping.core - the same set of names');
  var src = fs.readFileSync(FILE, 'utf8');
  check(!/\bchrome\./.test(src.replace(/\/\/.*$/gm, '')), 'typing-core.js has no chrome.*');
  check(!/importScripts\(/.test(src), 'typing-core.js has no importScripts');

  fieldKinds(core);
  messageLikes(core);
  masks(core);
  pipelines(core);
  chats(core);
  languages(core);
  texts(core);
};

/* ------------------------------------------------------------ fieldKind */

function fieldKinds(core) {
  function why(p) { var r = core.fieldKind(el(p)); return r.ok ? 'ok' : r.reason; }
  function ok(p) { return core.fieldKind(el(p)).ok === true; }

  check(ok({ tag: 'textarea' }) && core.fieldKind(el({ tag: 'textarea' })).kind === 'textarea', 'textarea allowed');
  check(ok({ tag: 'input', type: 'text' }) && core.fieldKind(el({ tag: 'input', type: 'text' })).multiline === false, 'input type=text allowed, single-line');
  check(ok({ tag: 'input', type: '' }), 'input without type allowed');
  var ce = core.fieldKind(el({ tag: 'div', ce: true }));
  check(ce.ok && ce.kind === 'editable' && ce.multiline === true, 'contenteditable allowed');
  check(why({ tag: 'div', ce: false }) === 'not-editable', 'div without contenteditable - not a field');
  check(ok({ tag: 'div', ce: true, attrs: { role: 'textbox' } }), 'role=textbox (Telegram, Slate) allowed');
  check(ok({ tag: 'textarea', name: 'query', placeholder: 'Поиск' }), 'hint names do not apply to textarea (only to a single-line input)');
  check(ok({ tag: 'input', type: 'text', name: 'title' }), 'input type=text with a neutral name allowed');
  check(ok({ tag: 'textarea', attrs: { autocomplete: 'off', inputmode: 'text' } }), 'autocomplete=off and inputmode=text do not forbid');
  check(ok({ tag: 'div', ce: true, attrs: { 'aria-autocomplete': 'none' } }), 'aria-autocomplete=none does not forbid');

  ['password', 'email', 'number', 'url', 'tel', 'search', 'date', 'datetime-local', 'month', 'week', 'time',
    'color', 'file', 'hidden', 'checkbox', 'range'].forEach(function (t) {
    check(why({ tag: 'input', type: t }) === 'type', 'input type=' + t + ' forbidden');
  });
  ['searchbox', 'combobox'].forEach(function (r) {
    check(why({ tag: 'div', ce: true, attrs: { role: r } }) === 'role', 'role=' + r + ' forbidden');
  });
  ['list', 'inline', 'both'].forEach(function (v) {
    check(why({ tag: 'input', type: 'text', attrs: { 'aria-autocomplete': v } }) === 'aria-autocomplete', 'input aria-autocomplete=' + v + ' forbidden');
  });
  // Chat composers with @mention suggestions (Discord/Slate, Slack, X/Draft.js forms - markup from memory, not verified):
  // aria-autocomplete on a multi-line field does not forbid. Searches are cut off by role.
  var composer = { 'aria-multiline': 'true', 'aria-autocomplete': 'list' };
  check(why({ tag: 'div', ce: true, attrs: Object.assign({ role: 'textbox', 'aria-haspopup': 'listbox' }, composer) }) === 'ok', 'contenteditable role=textbox aria-autocomplete=list (Discord) allowed');
  check(why({ tag: 'div', ce: true, attrs: composer }) === 'ok', 'contenteditable aria-autocomplete=list (Slack, X) allowed');
  check(why({ tag: 'textarea', attrs: { 'aria-autocomplete': 'both' } }) === 'ok', 'textarea aria-autocomplete=both allowed');
  check(why({ tag: 'div', ce: true, attrs: { role: 'combobox', 'aria-autocomplete': 'list' } }) === 'role', 'search: contenteditable role=combobox aria-autocomplete=list forbidden');
  check(why({ tag: 'textarea', attrs: { role: 'combobox', 'aria-autocomplete': 'both' } }) === 'role', 'search: textarea role=combobox (Google) forbidden');
  ['numeric', 'decimal', 'tel', 'email', 'url', 'search'].forEach(function (m) {
    check(why({ tag: 'textarea', attrs: { inputmode: m } }) === 'inputmode', 'inputmode=' + m + ' forbidden');
  });
  ['cc-number', 'cc-name', 'cc-exp', 'cc-csc', 'street-address', 'address-line1', 'billing address-level2', 'postal-code',
    'country', 'country-name', 'name', 'given-name', 'family-name', 'tel', 'tel-national', 'email', 'username',
    'new-password', 'current-password', 'one-time-code', 'organization', 'bday', 'bday-day',
    'section-blue shipping street-address'].forEach(function (a) {
    check(why({ tag: 'input', type: 'text', attrs: { autocomplete: a } }) === 'autocomplete', 'autocomplete="' + a + '" forbidden');
  });
  check(why({ tag: 'textarea', readOnly: true }) === 'readonly', 'readOnly forbidden');
  check(why({ tag: 'textarea', attrs: { 'aria-readonly': 'true' } }) === 'readonly', 'aria-readonly=true forbidden');
  check(why({ tag: 'textarea', disabled: true }) === 'disabled', 'disabled forbidden');
  check(why({ tag: 'div', ce: true, attrs: { 'aria-disabled': 'true' } }) === 'disabled', 'aria-disabled=true forbidden');
  check(why({ tag: 'div', ce: true, attrs: { 'aria-disabled': 'false' } }) === 'ok', 'aria-disabled=false does not forbid');
  check(why({ tag: 'div', ce: true, design: 'on' }) === 'design-mode', 'designMode=on forbidden');

  ['CodeMirror', 'cm-editor', 'monaco-editor', 'ace_editor'].forEach(function (c) {
    var anc = box('div', 'wrap ' + c + ' x');
    check(why({ tag: 'div', ce: true, parent: box('div', '', anc) }) === 'code-editor', 'ancestor .' + c + ' forbidden');
  });
  check(why({ tag: 'textarea', cls: 'CodeMirror-code' }) === 'ok', 'a namesake class CodeMirror-code (not an editor ancestor) is not confused');
  var cmHost = box('div', 'cm-editor');
  check(why({ tag: 'div', ce: true, hostEl: cmHost }) === 'code-editor', 'a code editor behind a shadow DOM boundary (host) is recognized');
  check(why({ tag: 'textarea', host: 'docs.google.com' }) === 'docs', 'docs.google.com forbidden');
  check(core.fieldKind(el({ tag: 'textarea', host: 'mail.google.com' })).ok === true, 'mail.google.com (Gmail) allowed');
  check(core.fieldKind(el({ tag: 'textarea' }), { host: 'docs.google.com' }).reason === 'docs', 'host can be passed explicitly (iframe)');
  // Docs input frame (.docs-texteventtarget-iframe, about:blank; markup from memory, not verified): hostname ''.
  check(why({ tag: 'body', ce: true, host: '', ancestors: ['https://docs.google.com'] }) === 'docs', 'about:blank in a Docs frame: host from ancestorOrigins[0] - forbidden');
  check(why({ tag: 'body', ce: true, host: '', domain: 'docs.google.com' }) === 'docs', 'about:blank in a Docs frame without ancestorOrigins: host from document.domain - forbidden');
  check(why({ tag: 'body', ce: true, host: '' }) === 'docs', 'empty hostname and the host cannot be found - not translated (may be Docs)');
  check(why({ tag: 'body', ce: true, host: '', ancestors: ['null'], domain: '' }) === 'docs', 'sandbox (origin "null") without domain - not translated');
  check(why({ tag: 'body', ce: true, host: '', ancestors: ['https://mail.google.com'] }) === 'ok', 'about:blank Gmail message editor (parent host mail.google.com) allowed');
  check(why({ tag: 'body', ce: true, host: '', domain: 'chat.example.com' }) === 'ok', 'about:blank with an inherited domain of an ordinary site allowed');
  check(why({ tag: 'div', ce: true, parent: box('SUBTITLE-TRANSLATOR-OVERLAY') }) === 'own', 'own SUBTITLE-TRANSLATOR* elements forbidden');
  check(why({ tag: 'textarea', hostEl: box('subtitle-translator-web') }) === 'own', 'own element behind a shadow boundary forbidden');

  ['search', 'Поиск', 'find', 'query', 'login', 'username', 'pass', 'card', 'cvv', 'cvc', 'iban', 'e-mail', 'email', 'phone',
    'zip', 'postal', 'otp', 'coupon', 'promo'].forEach(function (w) {
    check(why({ tag: 'input', type: 'text', name: 'f_' + w }) === 'name-hint', 'field name with "' + w + '" (input) forbidden');
  });
  check(why({ tag: 'input', type: 'text', placeholder: 'Поиск по сайту' }) === 'name-hint', 'placeholder with the Russian word for "search" forbidden');
  check(why({ tag: 'input', type: 'text', attrs: { 'aria-label': 'Card number' } }) === 'name-hint', 'aria-label "Card number" forbidden');
  check(why({ tag: 'input', type: 'text', id: 'user-name' }) === 'name-hint', 'id "user-name" forbidden');
  check(core.fieldKind(null).ok === false, 'fieldKind(null) - not a field, no exception');
}

/* ------------------------------------------------------------ messageLike */

function messageLikes(core) {
  var m1 = core.messageLike(el({ tag: 'textarea', height: 60 }));
  check(m1.show && m1.intercept, 'textarea 60 px - a message field: line and Enter');
  var m2 = core.messageLike(el({ tag: 'div', ce: true, height: 400 }));
  check(m2.show && !m2.intercept && m2.reason === 'tall', 'tall editor (e-mail): the line is shown, Enter is not intercepted');
  var m3 = core.messageLike(el({ tag: 'input', type: 'text', height: 30 }));
  check(!m3.show && !m3.intercept && m3.reason === 'single-line', 'a single-line input does not take part in auto mode');
  check(!core.messageLike(el({ tag: 'textarea', type: 'x', attrs: { role: 'searchbox' } })).show, 'a forbidden field is not a message field');
  check(!core.messageLike(el({ tag: 'div', ce: true, height: 0 })).show, 'invisible (height 0) - not a message field');
  check(core.messageLike(el({ tag: 'div', ce: true, height: 200 })).intercept === true, 'exactly 200 px is still a message field');
  check(core.messageLike(el({ tag: 'div', ce: true }), { height: 201 }).intercept === false, 'the height can be passed explicitly: 201 px - tall');
}

/* ------------------------------------------------------------ mask */

function masks(core) {
  var samples = [
    'смотри https://a.b/c?d=1 и @user 😀', 'ок)))', 'пиши на a.b@example.com до 10:30 или 3,5 часа', '#тег `код()` и ```\nа = 1\n```',
    'привет :) как дела ;) xD', '👨‍👩‍👧 🇷🇺 👍🏽 1️⃣', 'в 5 кг и 10pm', '(привет) (мир', 'сайт www.example.com/путь, ещё t.me/chan.'];
  samples.forEach(function (s) {
    var m = core.mask(s);
    check(core.unmask(m.text, m.items) === s, 'mask/unmask returns it byte for byte: ' + JSON.stringify(s));
  });
  function types(s) { return core.mask(s).items.map(function (i) { return i.type; }).join(); }
  function raws(s) { return core.mask(s).items.map(function (i) { return i.raw; }); }
  check(types('смотри https://a.b/c?d=1 и @user 😀') === 'url,mention,emoji', 'url, mention, emoji found in order');
  check(raws('см https://a.b/c?d=1.')[0] === 'https://a.b/c?d=1', 'a dot after a link is not part of it');
  check(raws('(https://a.b/c)')[0] === 'https://a.b/c', 'a closing bracket after a link is not part of it');
  check(raws('https://en.wikipedia.org/wiki/A_(b)')[0] === 'https://en.wikipedia.org/wiki/A_(b)', 'a paired bracket inside a link stays');
  check(raws('пиши a.b@example.com.')[0] === 'a.b@example.com', 'e-mail found');
  check(types('в 10:30 за 3,5 тыс') === 'number,number' && raws('в 10:30 за 3,5 тыс').join('|') === '10:30|3,5', 'numbers: time and decimal comma as one');
  check(types('на 2\u20133 дня') === 'number' && raws('на 2\u20133 дня')[0] === '2\u20133', 'numbers: a range with a dash as one');
  check(types('5кг и 10pm и 10:30pm') === '', 'a number glued to letters is not masked');
  check(raws('#тег и #tag2')[0] === '#тег' && raws('#тег и #tag2')[1] === '#tag2', 'hashtags');
  check(types('используй `x = 1` тут') === 'code', 'code in backticks');
  check(core.mask('```\nа\nб\n```').text.indexOf('\n') === -1, 'a code block with line breaks - one placeholder (lines are split after the mask)');
  check(types('👨‍👩‍👧 🇷🇺 👍🏽') === 'emoji,emoji,emoji', 'ZWJ family, flag and skin tone - one emoji each');
  check(types('привет :) как дела ;) xD') === 'emoticon,emoticon,emoticon', 'smileys :) ;) xD');
  check(types('ок))) ну ((( ладно') === 'emoticon,emoticon', 'bracket smileys of three and more');
  check(types('t.me/chan.') === 'url', 'an address without a scheme with a known domain - a link');
  check(types('слово.рф и файл.txt') === '', 'non-links are not touched');
  // Case is given explicitly, without the i flag.
  check(types('see:p') === '' && types('итог:d') === '', 'word:letter - not a smiley (see:p and a Cyrillic word:d)');
  check(types('Maybe.Be') === '', '"Maybe.Be" - not a link (domain all lower or all upper case)');
  check(types('ну :p ладно') === 'emoticon' && types('ок :P') === 'emoticon' && types('Note:D') === 'emoticon', 'smileys :p (standalone), :P and :D stay');
  check(raws('HTTPS://A.B/C и WWW.Example.com и T.ME/x и ya.RU')
    .join('|') === 'HTTPS://A.B/C|WWW.Example.com|T.ME/x|ya.RU', 'scheme, www. and an upper-case domain - links');
  check(core.mask('привет').items.length === 0 && core.mask('привет').text === 'привет', 'without protected parts the text does not change');
  check(core.mask('').text === '', 'empty string');
  var m = core.mask('а @x б @y');
  check(m.text.indexOf(core.ph(0)) !== -1 && m.text.indexOf(core.ph(1)) !== -1, 'ph(n) - the very placeholders in the mask');
  check(core.checkPlaceholders('b ' + core.ph(1) + ' a ' + core.ph(0), m.items) === true, 'the order of placeholders may change');
  check(core.checkPlaceholders(core.ph(0), m.items) === false, 'an eaten placeholder is noticed');
  check(core.checkPlaceholders(core.ph(0) + core.ph(0) + core.ph(1), m.items) === false, 'a doubled placeholder is noticed');
  check(core.checkPlaceholders('a', []) === true, 'no placeholders - nothing to check');
}

/* ------------------------------------------------------------ pipeline */

// Stub translator: words from the dictionary, the rest (placeholders, punctuation) untouched.
var DICT = { 'привет': 'Hello', 'как': 'how', 'дела': 'are you', 'смотри': 'Look at', 'и': 'and', 'ок': 'okay', 'потом': 'later', 'тест': 'Test' };
function stub(extra) {
  var calls = [];
  function tr(s) {
    calls.push(s);
    var out = s.replace(/\p{L}+/gu, function (w) { return DICT[w.toLowerCase()] || w; });
    return extra ? extra(out, s) : out;
  }
  var fn = function (s) { return Promise.resolve().then(function () { return tr(s); }); };
  fn.calls = calls;
  return fn;
}
function run(core, text, opts, extra) {
  var t = stub(extra);
  opts = opts || {};
  opts.translate = t;
  return core.translateStyled(text, opts).then(function (r) { r.calls = t.calls; return r; });
}

function pipelines(core) {
  var T = function (name, text, want, opts, extra, more) {
    asyncTest(name, function () {
      return run(core, text, opts, extra).then(function (r) {
        check(r.text === want, name + ': ' + JSON.stringify(text) + ' -> ' + JSON.stringify(r.text) + (r.text === want ? '' : ' (expected ' + JSON.stringify(want) + ')'));
        if (more) more(r);
      });
    });
  };
  var dot = function (o) { return o + '.'; };
  var bad = function (t) { return /[⟦⟧]|\[\[|\{\{/.test(t); };

  // Style mirroring cases.
  T('style: no capitals, no commas, no final dot - mirrored', 'привет как дела', 'hello how are you', { tgt: 'en' }, function (o) { return 'Hello, how are you.'; });
  T('style: the question mark of the translator stays', 'привет как дела', 'hello how are you?', { tgt: 'en' }, function () { return 'Hello, how are you?'; });
  T('style: capital, comma and question mark of the original', 'Привет, как дела?', 'Hello, how are you?', { tgt: 'en' }, function () { return 'hello, how are you.'; });
  T('style: commas of the original - as the translator gave them', 'привет, как дела', 'hello, how are you', { tgt: 'en' }, function () { return 'Hello, how are you.'; });
  T('style: a ))) smiley - brackets in place', 'ок)))', 'okay)))', { tgt: 'en' }, dot);
  T('style: the ellipsis of the original is copied', 'потом...', 'later...', { tgt: 'en' }, dot);
  T('style: ??? of the original is copied as is', 'ты серьёзно???', 'are you serious???', { tgt: 'en' }, function () { return 'Are you serious?'; });
  T('style: original with ?, translation without the mark', 'ты где?', 'where are you?', { tgt: 'en' }, function () { return 'Where are you'; });
  T('style: original with a dot - the translator dot stays', 'Привет.', 'Hello.', { tgt: 'en' });
  T('style: link, mention and emoji in place', 'смотри https://a.b/c?d=1 и @user 😀',
    'look at https://a.b/c?d=1 and @user 😀', { tgt: 'en' }, dot,
    function (r) { check(!bad(r.text), 'style, link case: placeholders do not stick out in the text'); check(r.path === 'whole', 'style, link case: the whole path'); });
  T('style: two lines - two lines', 'привет\nпотом', 'hello\nlater', { tgt: 'en' }, dot);
  T('style: an empty line and spaces at the line edges are kept', '  привет  \n\n потом ', '  hello  \n\n later ', { tgt: 'en' }, dot,
    function (r) { check(r.calls.length === 2, 'style, empty line case: the empty line is not sent to the translator (' + r.calls.length + ' calls)'); });
  T('style: emoji at the start and at the end', '😀 привет 👍', '😀 hello 👍', { tgt: 'en' }, dot);
  T('style: a line break inside a code block stays', '```\nx = 1\n```\nпривет', '```\nx = 1\n```\nhello', { tgt: 'en' }, dot);
  T('style: a capital in the original - a capital in the translation', 'Привет', 'Hello', { tgt: 'en' }, function () { return 'hello.'; });
  T('style: no capitals - sentence starts go lower case too', 'привет. потом', 'hello. later', { tgt: 'en' }, function () { return 'Hello. Later.'; });
  T('style: a capital in the original - sentence starts are not touched', 'Привет. потом', 'Hello. Later', { tgt: 'en' }, function () { return 'Hello. Later.'; });
  T('style: a name in the middle stays', 'привет, Вася', 'hello, Vasya', { tgt: 'en' }, function () { return 'Hello, Vasya.'; });
  T('style: no capitals - a name in the middle stays (correctness over mimicry)', 'привет вася', 'hello Vasya', { tgt: 'en' }, function () { return 'Hello Vasya.'; });
  T('style: all capitals - as the translator gave it', 'ПРИВЕТ', 'Hello', { tgt: 'en' }, function () { return 'Hello.'; });

  // German: capitalized nouns stay.
  T('style de: "Hund" is not lowered', 'собака там', 'Hund da', { tgt: 'de' }, function () { return 'Hund da.'; });
  T('style de: a pronoun is lowered', 'я здесь', 'ich bin hier', { tgt: 'de' }, function () { return 'Ich bin hier.'; });
  T('style de: "Hund" mid-sentence - not touched even with no capitals', 'я здесь собака там', 'ich habe Hund da', { tgt: 'de' }, function () { return 'Ich habe Hund da.'; });
  // English "I".
  T('style I: "I" at the start is not lowered', 'я думаю да', 'I think so', { tgt: 'en' }, function () { return 'I think so.'; });
  T('style I\'m: "I\'m" is not lowered', 'я здесь', "I'm here", { tgt: 'en' }, function () { return "I'm here."; });
  T('style I after a dot: not lowered', 'привет. я здесь', "hello. I'm here", { tgt: 'en' }, function () { return "Hello. I'm here."; });
  T('style I not English: "I" (Polish "and") is lowered', 'привет', 'i tak', { tgt: 'pl' }, function () { return 'I tak.'; });
  T('style abbreviation: "OK" stays', 'ок', 'OK', { tgt: 'en' }, function () { return 'OK.'; });
  // A script without case: the translator's case is not touched.
  T('style CJK: original without case - the translator case stays', '你好', 'Hello there', { tgt: 'en' }, function () { return 'Hello there.'; });

  // Nothing to translate - the translator is not called.
  ['😀😀', '123', 'https://a.b/c', '  \n ', '@user #x', ':)', ''].forEach(function (s) {
    asyncTest('no letters ' + JSON.stringify(s), function () {
      return run(core, s, { tgt: 'en' }).then(function (r) {
        check(r.calls.length === 0 && r.text === s && r.skipped === 'no-letters', 'no letters ' + JSON.stringify(s) + ': translator not called, text unchanged');
      });
    });
  });

  // Bad sample 1: the translator eats placeholders -> the piece-by-piece path.
  var eat = function (out) { for (var i = 0; i < 9; i++) out = out.split(core.ph(i)).join(''); return out.replace(/ {2,}/g, ' '); };
  T('ate placeholders', 'смотри https://a.b/c?d=1 и @user', 'look at https://a.b/c?d=1 and @user', { tgt: 'en' },
    function (out, input) { return input.indexOf(core.ph(0)) === -1 ? out : dot(eat(out)); },
    function (r) {
      check(r.path === 'pieces', 'ate placeholders: the piece-by-piece path ran (' + r.path + ')');
      check(r.text.split('https://a.b/c?d=1').length === 2 && r.text.split('@user').length === 2, 'ate placeholders: link and mention once each');
      check(!bad(r.text), 'ate placeholders: no placeholders stick out');
    });
  // Bad sample 2: it duplicates placeholders.
  T('doubled placeholders', 'смотри https://a.b/c?d=1 и @user', 'look at https://a.b/c?d=1 and @user', { tgt: 'en' },
    function (out, input) { return input.indexOf(core.ph(0)) === -1 ? out : dot(out.split(core.ph(0)).join(core.ph(0) + ' ' + core.ph(0))); },
    function (r) {
      check(r.path === 'pieces', 'doubled placeholders: the piece-by-piece path ran (' + r.path + ')');
      check(r.text.split('https://a.b/c?d=1').length === 2, 'doubled placeholders: link once');
    });
  // Swapped order - not an error.
  T('swapped placeholders', 'смотри @a и @b', 'look at @b and @a', { tgt: 'en' },
    function (out, input) { return input.indexOf(core.ph(0)) === -1 ? out : 'Look at ' + core.ph(1) + ' and ' + core.ph(0) + '.'; },
    function (r) { check(r.path === 'whole', 'swapped placeholders: the whole path, not an error'); });
  // The piece-by-piece path adds no foreign dots or capitals.
  T('pieces: inner pieces without a dot and in lower case', 'смотри @a и @b', 'look at @a and @b', { tgt: 'en' },
    function (out, input) { return input.indexOf(core.ph(0)) === -1 ? dot(out.replace(/^and$/, 'And')) : ''; },
    function (r) { check(r.path === 'pieces', 'pieces: empty whole answer -> pieces'); });
  // Empty answer and refusal: an exception, not a silent empty text.
  asyncTest('empty answer', function () {
    return core.translateStyled('привет', { tgt: 'en', translate: function () { return Promise.resolve('  '); } })
      .then(function () { check(false, 'an empty translator answer must give a refusal'); }, function (e) { check(/empty/.test(e.message), 'an empty translator answer - refusal "empty"'); });
  });
  asyncTest('translator refusal', function () {
    return core.translateStyled('привет', { tgt: 'en', translate: function () { return Promise.reject(new Error('boom')); } })
      .then(function () { check(false, 'a translator refusal must reach the caller'); }, function (e) { check(e.message === 'boom', 'a translator refusal arrives as is'); });
  });
  asyncTest('synchronous translator exception', function () {
    var p;
    try { p = core.translateStyled('привет', { tgt: 'en', translate: function () { throw new Error('sync'); } }); }
    catch (e) { check(false, 'a synchronous translator exception must not escape from translateStyled'); return; }
    return p.then(function () { check(false, 'expected a refusal'); }, function (e) { check(e.message === 'sync', 'a synchronous translator exception - a rejected promise'); });
  });
  asyncTest('line 1 refused, line 2 threw synchronously', function () {
    var unhandled = [];
    var onUnhandled = function (e) { unhandled.push(e && e.message); };
    process.on('unhandledRejection', onUnhandled);
    var n = 0;
    var tr = function () { n++; if (n === 1) return Promise.reject(new Error('line1-net')); throw new Error('line2-sync'); };
    return core.translateStyled('привет\nпотом', { tgt: 'en', translate: tr }).then(function () { return 'resolved'; }, function (e) { return e.message; })
      .then(function (got) {
        // unhandledRejection arrives after the microtask queue; wait one timer tick
        return new Promise(function (res) { setTimeout(res, 20); }).then(function () {
          process.removeListener('unhandledRejection', onUnhandled);
          check(got === 'line1-net' || got === 'line2-sync', 'two lines, both failing: the refusal reaches the caller (' + got + ')');
          check(unhandled.length === 0, 'two lines, both failing: no unhandled refusal of line 1 (' + unhandled.join() + ')');
        });
      });
  });
  asyncTest('no translator', function () {
    return core.translateStyled('привет', { tgt: 'en' }).then(function () { check(false, 'expected a refusal'); }, function () { check(true, 'no opts.translate - a rejected promise'); });
  });
  // Tag mode for DeepL.
  asyncTest('xml mode', function () {
    var seen = [];
    var tr = function (s) { seen.push(s); return Promise.resolve(s.replace('смотри', 'look at') + '.'); };
    return core.translateStyled('смотри https://a.b/?x=1&y=2 < 3', { tgt: 'en', xml: true, translate: tr }).then(function (r) {
      check(seen.length === 1 && seen[0] === 'смотри <x>https://a.b/?x=1&amp;y=2</x> &lt; <x>3</x>', 'xml: the translator gets <x>…</x> and escaped text: ' + JSON.stringify(seen[0]));
      check(r.text === 'look at https://a.b/?x=1&y=2 < 3', 'xml: after translation the link and "<" are in place: ' + JSON.stringify(r.text));
      check(r.path === 'whole', 'xml: the whole path');
    });
  });
  asyncTest('xml mode: touched tag contents', function () {
    var n = 0;
    var tr = function (s) { n++; return Promise.resolve(s.replace('смотри', 'look at').replace('a.b', 'a.c')); };
    return core.translateStyled('смотри https://a.b/c', { tgt: 'en', xml: true, translate: tr }).then(function (r) {
      check(r.path === 'pieces' && /https:\/\/a\.b\/c/.test(r.text) && !/a\.c/.test(r.text), 'xml: a change inside <x> is noticed -> pieces, address intact: ' + JSON.stringify(r.text));
    });
  });
  // Lines running in parallel keep their order.
  asyncTest('line order', function () {
    var delays = { 'привет': 30, 'потом': 5, 'тест': 15 };
    var tr = function (s) { return new Promise(function (res) { setTimeout(function () { res((DICT[s] || s)); }, delays[s] || 0); }); };
    return core.translateStyled('привет\nпотом\nтест', { tgt: 'en', translate: tr }).then(function (r) {
      check(r.text === 'hello\nlater\ntest', 'line order with different answer speeds: ' + JSON.stringify(r.text));
    });
  });
  // mirror directly.
  var st = core.styleOf('привет как дела');
  check(st.noCaps === true && st.noCommas === true, 'styleOf: no capitals, no commas');
  st = core.styleOf('Привет, как дела?');
  check(st.noCaps === false && st.noCommas === false, 'styleOf: a capital and a comma');
  check(core.styleOf('你好').noCaps === false, 'styleOf: a script without case - noCaps off');
  check(core.styleOf('ПРИВЕТ').noCaps === false, 'styleOf: there are capitals');
  check(core.mirror('привет', 'Hello, there.', { tgt: 'en', noCaps: true, noCommas: false }) === 'hello, there', 'mirror directly');
}

/* ------------------------------------------------------------ chatKey */

function chats(core) {
  var K = core.chatKey;
  check(K('https://web.telegram.org/k/#-100123') === 'telegram:-100123', 'chatKey: Telegram K, group');
  check(K('https://web.telegram.org/a/#@example') === 'telegram:@example', 'chatKey: Telegram A, @name');
  check(K('https://web.telegram.org/a/#12345') === 'telegram:12345', 'chatKey: Telegram A, id');
  check(K('https://web.telegram.org/k/#-100123?thread=5') === 'telegram:-100123', 'chatKey: forum topic - the same chat');
  check(K('https://web.telegram.org/k/') === 'web.telegram.org', 'chatKey: Telegram without a chat - the site');
  check(K('https://discord.com/channels/123/456') === 'discord:123/456', 'chatKey: Discord channel');
  check(K('https://discord.com/channels/12/34/56') === 'discord:12/34', 'chatKey: Discord, link to a message - the same channel');
  check(K('https://discord.com/channels/@me/789') === 'discord:@me/789', 'chatKey: Discord, direct messages');
  check(K('https://discord.com/channels/@me') === 'discord.com', 'chatKey: Discord without a channel - the site');
  check(K('https://www.messenger.com/t/1234567') === 'messenger:1234567', 'chatKey: Messenger');
  check(K('https://www.facebook.com/messages/t/1234567') === 'messenger:1234567', 'chatKey: facebook.com/messages - the same chat as in Messenger');
  check(K('https://www.messenger.com/e2ee/t/1234567/') === 'messenger:1234567', 'chatKey: Messenger e2ee');
  check(K('https://www.instagram.com/direct/t/1789/') === 'instagram:1789', 'chatKey: Instagram');
  check(K('https://www.instagram.com/p/abc/') === 'instagram.com', 'chatKey: Instagram outside direct messages - the site');
  check(K('https://app.slack.com/client/T01/C02') === 'slack:T01/C02', 'chatKey: Slack');
  check(K('https://app.slack.com/client/T01/C02/thread/C02-1.2') === 'slack:T01/C02', 'chatKey: Slack, thread - the same channel');
  check(K('https://app.slack.com/client/T01') === 'app.slack.com', 'chatKey: Slack without a channel - the site');
  check(K('https://web.whatsapp.com/') === 'web.whatsapp.com', 'chatKey: WhatsApp - the host');
  check(K('https://www.example.com/a/b?c=1#d') === 'example.com', 'chatKey: others - the host without www');
  check(K({ hostname: 'discord.com', pathname: '/channels/1/2', hash: '', href: 'https://discord.com/channels/1/2' }) === 'discord:1/2', 'chatKey: accepts a Location-like object');
  check(K({ hostname: 'web.telegram.org', pathname: '/k/', hash: '#777', href: 'https://web.telegram.org/k/#777' }) === 'telegram:777', 'chatKey: Location-like, hash as a separate field');
  check(K('') === '' && K(null) === '' && K('не адрес') === '', 'chatKey: garbage - empty string, no exception');
  check(K('HTTPS://WEB.TELEGRAM.ORG/K/#@Example') === 'telegram:@example', 'chatKey: case does not matter');

  check(core.hash('') === '811c9dc5', 'hash: FNV-1a empty vector');
  check(core.hash('a') === 'e40c292c', 'hash: FNV-1a «a»');
  check(core.hash('foobar') === 'bf9cf968', 'hash: FNV-1a «foobar»');
  check(core.hash('привет') === '8148137f', 'hash: Cyrillic as UTF-8 (checked against a Python FNV-1a)');
  var h1 = core.chatHash('https://discord.com/channels/123/456');
  check(/^[0-9a-f]{8}$/.test(h1) && h1 === core.chatHash('https://discord.com/channels/123/456/9') && h1 !== core.chatHash('https://discord.com/channels/123/457'),
    'chatHash: same chat - same hash, another chat - another hash');
  var h2 = core.chatHash('https://discord.com/channels/98765432/13572468');
  check(h2 === core.hash('discord:98765432/13572468') && h2.indexOf('98765432') === -1 && h2.indexOf('13572468') === -1 && h2.indexOf('discord') === -1,
    'chatHash - a hash of the key, no id or site in plain text: ' + h2);
  check(core.hostOf('https://www.Example.com:8080/x') === 'example.com', 'hostOf: without www, lower case, without port');
  check(core.hostOf({ hostname: 'web.telegram.org' }) === 'web.telegram.org', 'hostOf: Location-like');
  // docHost - the host for sitesOff in typing.js: for an about:blank / srcdoc frame, the parent host
  var D = core.docHost;
  check(typeof D === 'function', 'docHost exported');
  if (typeof D !== 'function') return;
  check(D({ location: { hostname: 'www.Chat.Example.com' } }) === 'chat.example.com', 'docHost: own host without www, as hostOf');
  check(D({ location: { hostname: '', href: 'about:blank', ancestorOrigins: ['https://web.telegram.org'] }, domain: 'web.telegram.org' }) === 'web.telegram.org',
    'docHost: about:blank frame of a host page - the parent host');
  check(D({ location: { hostname: '', href: 'about:srcdoc', ancestorOrigins: ['http://localhost:8080'] }, domain: 'localhost' }) === 'localhost',
    'docHost: srcdoc frame - the parent host without port');
  check(D({ location: { hostname: '', href: 'about:blank', ancestorOrigins: [] }, domain: '' }) === '', 'docHost: top frame without a host - empty');
  check(D(null) === '', 'docHost: no document - empty');
}

/* ------------------------------------------------------------ language */

function languages(core) {
  var P = core.langPlan;
  check(P('привет как дела', 'en').verdict === 'other-script', 'language: Cyrillic with target en - not the target');
  var p = P('hello how are you doing today', 'en');
  check(p.verdict === 'maybe-same' && p.needDetector === true, 'language: Latin with target en, from 20 characters - detector needed');
  p = P('hello', 'en');
  check(p.verdict === 'maybe-same' && p.needDetector === false, 'language: short Latin - no detector needed');
  check(P('😀 123 :)', 'en').verdict === 'empty', 'language: no letters');
  check(P('привет', 'ru').verdict === 'maybe-same' && P('привет', 'uk').verdict === 'maybe-same', 'language: Cyrillic with a Cyrillic target');
  check(P('hello', 'ru').verdict === 'other-script', 'language: Latin with target ru');
  check(P('你好', 'ja').verdict === 'maybe-same', 'language: Han characters with target ja - maybe');
  check(P('これは本です', 'zh').verdict === 'other-script', 'language: kana with target zh - Japanese, not the target');
  check(P('你好吗', 'zh').verdict === 'maybe-same' && P('你好吗', 'en').verdict === 'other-script', 'language: Han characters');
  check(P('안녕하세요', 'ko').verdict === 'maybe-same' && P('안녕하세요', 'en').verdict === 'other-script', 'language: Hangul');
  check(P('привет hello world', 'en').verdict === 'maybe-same', 'language: a mix - by the dominant script');
  check(P('hello', 'EN-US').verdict === 'maybe-same', 'language: target code with a region');
  check(P('hello', 'xx').verdict === 'maybe-same', 'language: unknown target - the engine decides');

  function det(res, calls) {
    return function (text) { if (calls) calls.n++; return Promise.resolve(res); };
  }
  var longEn = 'hello how are you doing today my friend';
  asyncTest('same en', function () {
    var c = { n: 0 };
    return core.sameLanguage(longEn, 'en', det([{ detectedLanguage: 'en', confidence: 0.93 }], c)).then(function (r) {
      check(r.translate === false && c.n === 1, 'language: detector "en" 0.93 - not translated');
    });
  });
  asyncTest('same low conf', function () {
    return core.sameLanguage(longEn, 'en', det([{ detectedLanguage: 'en', confidence: 0.59 }])).then(function (r) {
      check(r.translate === true, 'language: confidence 0.59 - translated');
    });
  });
  asyncTest('same other lang', function () {
    return core.sameLanguage(longEn, 'en', det([{ detectedLanguage: 'es', confidence: 0.95 }, { detectedLanguage: 'en', confidence: 0.02 }])).then(function (r) {
      check(r.translate === true, 'language: detector "es" - translated');
    });
  });
  asyncTest('same region code', function () {
    return core.sameLanguage(longEn, 'en', det([{ detectedLanguage: 'en-US', confidence: 0.9 }])).then(function (r) {
      check(r.translate === false, 'language: "en-US" = en');
    });
  });
  asyncTest('same short', function () {
    var c = { n: 0 };
    return core.sameLanguage('hello', 'en', det([{ detectedLanguage: 'en', confidence: 0.99 }], c)).then(function (r) {
      check(r.translate === true && c.n === 0, 'language: short text - detector not called, the engine decides');
    });
  });
  asyncTest('same script', function () {
    var c = { n: 0 };
    return core.sameLanguage('привет как дела у тебя сегодня вечером', 'en', det([{ detectedLanguage: 'en', confidence: 0.99 }], c)).then(function (r) {
      check(r.translate === true && c.n === 0 && r.why === 'script', 'language: Cyrillic with target en - detector not called');
    });
  });
  asyncTest('same empty', function () {
    return core.sameLanguage('😀', 'en', det([])).then(function (r) {
      check(r.translate === false && r.why === 'no-letters', 'language: only emoji - nothing to translate');
    });
  });
  asyncTest('same detector throws', function () {
    return core.sameLanguage(longEn, 'en', function () { return Promise.reject(new Error('nope')); }).then(function (r) {
      check(r.translate === true, 'language: the detector failed - do not get in the way, translate');
    });
  });
  asyncTest('same no detector', function () {
    return core.sameLanguage(longEn, 'en', null).then(function (r) {
      check(r.translate === true, 'language: no detector - translate');
    });
  });
  asyncTest('same empty detection', function () {
    return core.sameLanguage(longEn, 'en', det([])).then(function (r) {
      check(r.translate === true, 'language: the detector returned nothing - translate');
    });
  });
}

/* ------------------------------------------------------------ normalization */

function texts(core) {
  check(core.normText('  a  b \r\n\r\n c​ ') === 'a b\nc', 'normText: spaces, nbsp, CRLF, empty lines, zero width');
  check(core.normText('a\t\tb') === 'a b', 'normText: tabs');
  check(core.normText('é') === 'é', 'normText: NFC');
  check(core.normText('👨‍👩') === '👨‍👩', 'normText: ZWJ inside an emoji stays');
  check(core.normText(null) === '' && core.normText(undefined) === '', 'normText: not a string - empty');
  check(core.sameText('Hello  there\n', 'Hello there') === true, 'sameText: only whitespace differs');
  check(core.sameText('a\n\nb', 'a\nb') === true, 'sameText: an extra empty editor line does not matter');
  check(core.sameText('Hello', 'hello') === false, 'sameText: case differs');
  check(core.sameText('Hello', 'Hello!') === false, 'sameText: different text');
}

if (require.main === module) u.main(['typing', 'typing_ui_lang']);
