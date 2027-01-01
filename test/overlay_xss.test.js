// Bad sample: subtitle text is untrusted page input. A cue whose text is
// <img src=x onerror=alert(1)> must reach the overlay as text, never as HTML.
// The real Overlay.prototype.paint / renderTranslationLine and the real cue cleaner
// are cut out of extension/content.js (same section markers as test/unit.js) and run
// on a small fake DOM that records every HTML parsing entry point.
'use strict';

var test = require('node:test');
var assert = require('node:assert/strict');
var u = require('./unit.js');

var BAD = '<img src=x onerror=alert(1)>';

// Fake DOM: elements and text nodes only. innerHTML, outerHTML and insertAdjacentHTML
// are traps - the overlay must never call them with cue text.
function fakeDocument() {
  var log = { html: [], created: [] };
  function textNode(s) { return { nodeType: 3, nodeValue: String(s), parentNode: null }; }
  function element(tag) {
    var el = {
      nodeType: 1, tagName: String(tag).toUpperCase(), childNodes: [], parentNode: null,
      className: '', attrs: {}, listeners: {},
      classList: { add: function (c) { el.className = (el.className + ' ' + c).trim(); } },
      appendChild: function (k) { k.parentNode = el; el.childNodes.push(k); return k; },
      removeChild: function (k) { el.childNodes.splice(el.childNodes.indexOf(k), 1); k.parentNode = null; return k; },
      addEventListener: function (type, fn) { el.listeners[type] = fn; },
      setAttribute: function (k, v) { el.attrs[k] = String(v); },
      removeAttribute: function (k) { delete el.attrs[k]; },
      insertAdjacentHTML: function (pos, s) { log.html.push(['insertAdjacentHTML', s]); }
    };
    Object.defineProperty(el, 'firstChild', { get: function () { return el.childNodes[0] || null; } });
    Object.defineProperty(el, 'textContent', {
      get: function () { return el.childNodes.map(function (k) { return k.nodeType === 3 ? k.nodeValue : k.textContent; }).join(''); },
      set: function (s) { el.childNodes = []; if (s !== '') el.appendChild(textNode(s)); }
    });
    ['innerHTML', 'outerHTML'].forEach(function (name) {
      Object.defineProperty(el, name, {
        get: function () { return ''; },
        set: function (s) { log.html.push([name, s]); }
      });
    });
    log.created.push(el.tagName);
    return el;
  }
  return { log: log, element: element, doc: { createElement: element, createTextNode: textNode } };
}

function walk(node, out) {
  out = out || [];
  out.push(node);
  (node.childNodes || []).forEach(function (k) { walk(k, out); });
  return out;
}

var SRC = u.read('content.js');
var CODE = [
  u.slice(SRC, '/* ======================= 3. tokenizer', '/* ======================= 4. overlay-renderer'),
  u.slice(SRC, '  var HTML_ENTITIES = {', '  function isSubtitleTrack(t) {'),
  u.slice(SRC, '  Overlay.prototype.paint = function (text) {', '  var WORD_IN_LINE_MAX = ')
].join('\n');

// One overlay with the real paint/renderTranslationLine; everything around them is a stub.
function overlay(opts) {
  opts = opts || {};
  var dom = fakeDocument();
  var api = u.run('function Overlay() {}\n' + CODE, {
    document: dom.doc,
    settings: { markRare: false, glossSaved: false },
    mode: opts.mode || 'hover',
    vocabulary: { has: function () { return false; } },
    seenWords: { note: function () {} },
    noteProperNoun: function () {},
    translator: {
      cachedPhrase: function () { return opts.cached || null; },
      translatePhrase: function () { opts.asked = true; return Promise.resolve(opts.translation); }
    },
    describeError: function (e) { return String(e); },
    waitNote: function () {},   // shows only our own interface strings, never the cue or the translation
    CONFIG: { errorRepeatMs: 30000 }
  }, '{ Overlay: Overlay, cleanCueText: cleanCueText, tokenize: tokenize }');
  var o = new api.Overlay();
  o.original = dom.element('div');
  o.translation = dom.element('div');
  o.root = dom.element('div');
  o.translationSeq = 0;
  o.wordSpans = [];
  o.noteFade = o.noteSource = o.syncLayout = o.syncRareGlosses = o.noteRareMet = function () {};
  o.refreshWordMarks = function () {};
  o.sourceLanguage = function () { return 'en'; };
  o.sourceInfo = function () { return { sure: true, lang: 'en' }; };
  o.isRareWord = function () { return false; };
  o.sentenceText = function () { return o.currentText; };
  o.sureSource = function () { return 'en'; };
  o.withSource = function (fn) { return Promise.resolve(fn('en')); };
  o.toastMessage = function () {};
  dom.log.created.length = 0;   // the containers above are ours, not output of paint
  return { o: o, dom: dom, api: api };
}

function onlyWordSpans(t, root) {
  var tags = walk(root).filter(function (n) { return n.nodeType === 1; }).map(function (n) { return n.tagName; });
  tags.shift();   // the container itself
  t.diagnostic('elements created under the line: ' + JSON.stringify(tags));
  tags.forEach(function (tag) { assert.equal(tag, 'SPAN', 'only word spans may be created, got ' + tag); });
}

test('bad sample: <img onerror> cue text is painted as text, no HTML sink is touched', function (t) {
  var h = overlay();
  h.o.paint(BAD);
  assert.deepEqual(h.dom.log.html, [], 'innerHTML/outerHTML/insertAdjacentHTML must not be used');
  assert.equal(h.o.original.textContent, BAD, 'the line shows the cue text literally');
  onlyWordSpans(t, h.o.original);
  assert.equal(h.dom.log.created.indexOf('IMG'), -1, 'no <img> element is created');
});

test('bad sample through the cue cleaner: an escaped tag stays literal text in the line', function (t) {
  var h = overlay();
  var text = h.api.cleanCueText('&lt;img src=x onerror=alert(1)&gt;');
  assert.equal(text, BAD, 'entities are decoded to plain characters');
  h.o.paint(text);
  assert.deepEqual(h.dom.log.html, []);
  assert.equal(h.o.original.textContent, BAD);
  onlyWordSpans(t, h.o.original);
});

test('bad sample as a raw tag in a cue: the cleaner drops the tag, nothing reaches the DOM as markup', function () {
  var h = overlay();
  assert.equal(h.api.cleanCueText(BAD), '');
  assert.equal(h.api.cleanCueText('Hi ' + BAD + ' there'), 'Hi there');
  h.o.paint(h.api.cleanCueText('Hi ' + BAD + ' there'));
  assert.deepEqual(h.dom.log.html, []);
  assert.equal(h.o.original.textContent, 'Hi there');
});

test('bad sample in the DUAL translation line: a translation holding markup is set as text', async function () {
  var h = overlay({ mode: 'dual', translation: BAD });
  h.o.paint('Hello there');
  await new Promise(function (r) { setImmediate(r); });
  assert.deepEqual(h.dom.log.html, []);
  assert.equal(h.o.translation.textContent, BAD);
  assert.equal(h.o.translation.childNodes.length, 1);
  assert.equal(h.o.translation.childNodes[0].nodeType, 3, 'the translation is one text node');
});

test('bad sample in the DUAL translation line from the phrase cache: a cached translation holding markup is set as text', function () {
  var opts = { mode: 'dual', cached: BAD, translation: 'not used' };
  var h = overlay(opts);
  h.o.paint('Hello there');
  assert.equal(opts.asked, undefined, 'the cached branch answers without a new request');
  assert.deepEqual(h.dom.log.html, []);
  assert.equal(h.o.translation.textContent, BAD);
  assert.equal(h.o.translation.childNodes.length, 1);
  assert.equal(h.o.translation.childNodes[0].nodeType, 3, 'the cached translation is one text node');
});

test('tokenizer keeps every character of a hostile cue (nothing is lost or reinterpreted)', function () {
  var h = overlay();
  var line = BAD + ' "quoted" & <b>bold</b>';
  var joined = h.api.tokenize(line, 'en').map(function (tk) { return tk.text; }).join('');
  assert.equal(joined, line);
});

test('cue cleaner: karaoke timestamps, style tags and entities', function () {
  var h = overlay();
  assert.equal(h.api.cleanCueText('<00:00:12.500>Hello <c.yellow>big</c> &amp; small&#8217;s'), 'Hello big & small’s');
  assert.equal(h.api.cleanCueText('<v Bob>Two\r\n  lines  </v>'), 'Two\nlines');
  assert.equal(h.api.cleanCueText('&#x110000; stays'), '&#x110000; stays', 'out-of-range reference is left as is');
});
