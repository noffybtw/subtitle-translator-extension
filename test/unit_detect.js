// 1.15: subtitle language without a label. YouTube French auto-subtitles counted as
// English: Latin cannot be told apart by script, and the fallback language is en. The
// detection code is cut out of the real content.js and run with a mocked
// LanguageDetector: what gets detected, what stays as it was, what waits for text.
'use strict';

var vm = require('vm');
var u = require('./unit.js');
var check = u.check;

// Marker words: the stub detector is sure if the text has at least three of them.
var MARKERS = {
  fr: ['les', 'est', 'pas', 'une', 'je', 'que', 'nous', 'avec', 'pour', 'dans'],
  de: ['ich', 'nicht', 'und', 'ist', 'das', 'wir', 'mit', 'der', 'die', 'ein'],
  es: ['el', 'los', 'que', 'pero', 'está', 'una', 'por', 'para', 'muy', 'con'],
  en: ['the', 'and', 'is', 'you', 'that', 'with', 'this', 'are', 'we', 'have']
};

function fakeDetect(text) {
  var words = String(text).toLowerCase().split(/[^a-zà-ÿ']+/);
  var scores = [];
  Object.keys(MARKERS).forEach(function (lang) {
    var n = 0;
    words.forEach(function (w) { if (MARKERS[lang].indexOf(w) !== -1) n++; });
    scores.push({ detectedLanguage: lang, confidence: n });
  });
  scores.sort(function (a, b) { return b.confidence - a.confidence; });
  var top = scores[0];
  var out = [{ detectedLanguage: top.detectedLanguage, confidence: top.confidence >= 3 ? 0.95 : 0.3 }];
  out.push({ detectedLanguage: 'und', confidence: 0.01 });
  return out;
}

function config(src) {
  var keys = ['detectMinChars', 'detectConfidence', 'detectGiveUpChars', 'detectWindowChars',
    'detectRecheckChars', 'detectWaitMs'];
  var cfg = { fallbackSourceLanguage: 'en' };
  keys.forEach(function (k) {
    var m = new RegExp(k + ': ([0-9.]+)').exec(src);
    if (!m) throw new Error('no ' + k + ' in CONFIG');
    cfg[k] = Number(m[1]);
  });
  return cfg;
}

// opts.detector: false - no API; an object - the stub behaviour.
// opts.bg(msg) - the service worker's answer to sub-detect (then there is a bridge).
function harness(opts) {
  opts = opts || {};
  var src = u.read('content.js');
  var code = [
    u.slice(src, '  function guessScriptLanguage(text) {', '  function isCommonWord(word) {'),
    u.slice(src, '  function flattenText(text) {', '  var SENTENCE_TAIL'),
    u.slice(src, '  /* ================= 1b. subtitle language without a label', '  function describeError(err) {'),
    // script of the language and the text (langFitsText): the detector's answer does not contradict the cue script
    u.slice(src, '  // The script of the language and of the text.', '  function wordTarget() {'),
    '  function Overlay() {}\n',
    u.slice(src, '  /* --- subtitle language: manual choice, track, site, script, detector --- */',
      '  Overlay.prototype.isActive = function')
  ].concat(opts.gloss ? [u.slice(src, '  Overlay.prototype.syncGloss = function',
      '  /* --------- selecting a phrase with the mouse')] : []).join('\n');
  var calls = { availability: 0, create: 0, detect: [], bg: [] };
  var D = opts.detector || {};
  var ctx = {
    console: console,
    setTimeout: setTimeout, clearTimeout: clearTimeout, URL: URL,
    CONFIG: config(src),
    settings: { sourceLanguage: 'auto', targetLanguage: opts.target || 'ru' },
    translator: {
      normLang: function (l) { return l ? String(l).trim().toLowerCase().split(/[-_]/)[0] || null : null; },
      // The "Traditional" mark from the tag of the track or the site; the function itself is tested in unit_i18n.js.
      sourceTag: function (l) { return /^zh[-_](hant|tw|hk|mo)/i.test(l || '') ? 'zh-Hant' : this.normLang(l); }
    },
    location: { hostname: opts.host || 'example.com', href: opts.href || 'https://example.com/watch' },
    T: function (k) { return k; }
  };
  ctx.self = ctx;
  if (opts.waitMs) ctx.CONFIG.detectWaitMs = opts.waitMs;
  if (opts.gloss) {
    // The caption of a saved word: caption node, word list, translator with a language mark.
    ctx.settings.glossSaved = true;
    ctx.records = {};
    ctx.vocabulary = {
      has: function (w) { return !!ctx.records[w]; },
      entry: function (w) { return ctx.records[w] || null; },
      fill: function (w, t, patch) {
        var r = ctx.records[w];
        for (var f in patch) if (r && patch[f] && !r[f]) r[f] = patch[f];
      }
    };
    ctx.translator.cached = function () { return null; };
    ctx.translator.translate = function (text, lang) { return Promise.resolve(lang + '>ru:' + text); };
    ctx.translatorBroken = function () { return false; };
    ctx.wordGlossOf = function () { return null; };
    ctx.glossAnchor = function (span) { return span; };
    ctx.document = { createElement: function () {
      var a = {};
      return { className: '', textContent: '', parentNode: null,
        setAttribute: function (k, v) { a[k] = v; }, getAttribute: function (k) { return k in a ? a[k] : null; },
        removeAttribute: function (k) { delete a[k]; } };
    } };
  }
  if (opts.detector !== false) {
    ctx.LanguageDetector = {
      availability: function () {
        calls.availability++;
        return Promise.resolve(D.availability ? D.availability(calls.availability) : 'available');
      },
      create: function () {
        calls.create++;
        return Promise.resolve({
          detect: function (text) {
            calls.detect.push(text);
            if (D.answer) return Promise.resolve(D.answer(text));
            if (D.delay) return new Promise(function (r) { setTimeout(function () { r(fakeDetect(text)); }, D.delay); });
            return Promise.resolve(fakeDetect(text));
          }
        });
      }
    };
  }
  if (opts.bg) {
    ctx.chrome = { runtime: { sendMessage: function () {} } };
    ctx.sendBg = function (msg) {
      calls.bg.push(msg.kind);
      try { return Promise.resolve(opts.bg(msg)); } catch (e) { return Promise.reject(e); }
    };
  }
  var api = u.run(code, ctx, '{ Overlay: Overlay, youtubeCaptions: youtubeCaptions, ' +
    'confidentLanguage: confidentLanguage, settings: settings }');
  api.records = ctx.records;
  api.calls = calls;
  api.overlay = function (video) {
    var o = Object.create(api.Overlay.prototype);
    o.video = video || { currentSrc: 'blob:one', querySelector: function () { return null; } };
    o.track = null;
    o.domEl = null;
    o.trackGen = 0;
    o.renders = 0;
    o.tipWord = null;
    o.wordSpans = [];
    o.tip = { getAttribute: function () { return null; } };
    o.hideTip = function () {};
    o.showTip = function () {};
    o.render = function () { o.renders++; };
    o.glossFailed = {};
    o.syncLayout = function () {};
    o.resetSource('');
    return o;
  };
  return api;
}

function tick(ms) { return new Promise(function (r) { setTimeout(r, ms || 5); }); }

var FR = ['Je ne sais pas ce que tu veux dire.', 'Nous sommes partis avec les enfants pour une semaine.',
  'C\'est une idée que je trouve dans les livres.'];
var DE = ['Ich weiß nicht, was das ist.', 'Wir fahren mit der Bahn und die Kinder sind mit.',
  'Das ist ein Problem, und ich verstehe es nicht.'];
var ES = ['Pero no sé lo que está pasando.', 'Los niños están con una amiga para el fin de semana.',
  'Es muy difícil, pero lo hacemos con calma.'];
var EN = ['I don\'t know what you mean.', 'We have been there with the kids and that is fine.',
  'This is the thing you are looking for.'];

function feed(o, lines) {
  lines.forEach(function (l) { o.noteSource(l); });
  return tick(10);
}

u.suites.detect = function () {
  var steps = [];
  function step(name, fn) { steps.push({ name: name, fn: fn }); }

  // 1.17: a detector answer that contradicts the cue script is no answer.
  step('Latin: the detector said ru - the language is not accepted', function () {
    var h = harness({ detector: { answer: function () { return [{ detectedLanguage: 'ru', confidence: 0.97 }]; } } });
    var o = h.overlay();
    return feed(o, EN).then(function () {
      var info = o.sourceInfo();
      check(info.lang !== 'ru' && info.by !== 'detector', 'Latin did not become Russian: ' + JSON.stringify(info));
    });
  });

  [['fr', FR], ['de', DE], ['es', ES], ['en', EN]].forEach(function (pair) {
    step('unlabelled Latin: ' + pair[0] + ' is detected by the detector', function () {
      var h = harness();
      var o = h.overlay();
      return feed(o, pair[1]).then(function () {
        var info = o.sourceInfo();
        check(info.lang === pair[0] && info.sure && info.by === 'detector',
          pair[0] + ': language ' + info.lang + ', confident, from the detector (' + info.by + ')');
        check(h.calls.detect.length >= 1, pair[0] + ': the detector was asked');
      });
    });
  });

  step('Cyrillic, Hebrew, CJK - by script, as before, the detector is not touched', function () {
    var cases = [['ru', 'Я не знаю, что ты имеешь в виду.'], ['uk', 'Я не знаю, що ти маєш на увазі.'],
      ['he', 'אני לא יודע מה אתה רוצה'], ['ja', 'これはテストです'], ['zh', '我不知道你在说什么'],
      ['ko', '무슨 말인지 모르겠어요']];
    var h = harness();
    var all = cases.map(function (c) {
      var o = h.overlay();
      o.noteSource(c[1]);
      var info = o.sourceInfo();
      check(info.lang === c[0] && info.sure && info.by === 'script', c[0] + ': by script, ' + info.lang + '/' + info.by);
      return o;
    });
    return tick(10).then(function () {
      check(h.calls.detect.length === 0 && h.calls.create === 0, 'the detector was never called: ' + h.calls.detect.length);
      return all;
    });
  });

  // Chrome's translator has no (or almost no) Serbian, Persian and Marathi: the detector would
  // name them, and instead of a translation from a close language there would be a dead end. The script decides.
  var SHARED = [['sr', 'ru', 'Не знам шта хоћеш да кажеш, али слушам те.'], ['fa', 'ar', 'من نمی‌دانم چه می‌خواهی بگویی دوست من'],
    ['mr', 'hi', 'मला माहित नाही तुला काय म्हणायचे आहे']];
  SHARED.forEach(function (c) {
    step(c[0] + ': language by script - ' + c[1] + ', the detector is not asked', function () {
      var h = harness({ detector: { answer: function () { return [{ detectedLanguage: c[0], confidence: 0.97 }]; } } });
      var o = h.overlay();
      o.noteSource(c[2]);
      return tick(10).then(function () {
        var info = o.sourceInfo();
        check(info.lang === c[1] && info.sure && info.by === 'script', info.lang + '/' + info.by);
        check(h.calls.detect.length === 0 && o.renders === 0, 'no question, no redraw: ' + h.calls.detect.length + ', ' + o.renders);
      });
    });
    step(c[0] + ': the site tag does not give way to a guess by the same script', function () {
      var o = harness({ detector: false }).overlay();
      o.domEl = { querySelectorAll: function () { return [{ getAttribute: function () { return c[0]; } }]; } };
      o.noteSource(c[2]);
      check(o.sourceInfo().lang === c[0] && o.sourceInfo().by === 'site', o.sourceInfo().lang + '/' + o.sourceInfo().by);
    });
  });

  step('little text - the language is not confirmed, the detector is not asked', function () {
    var h = harness();
    var o = h.overlay();
    return feed(o, ['Oui.', 'Merci !']).then(function () {
      var info = o.sourceInfo();
      check(!info.sure && info.lang === 'en' && info.by === 'fallback' && !info.final,
        'not sure, fallback en, waiting for text: ' + JSON.stringify(info));
      check(h.calls.detect.length === 0, 'the detector does not guess from two words');
    });
  });

  step('much text without a confident answer - the detector gives up, the language is not confirmed', function () {
    var h = harness();
    var o = h.overlay();
    var noise = [];
    for (var i = 0; i < 12; i++) noise.push('Lorem ipsum dolor sit amet ' + i + ', consectetur adipiscing.');
    return feed(o, noise).then(function () {
      var info = o.sourceInfo();
      check(!info.sure && info.final, 'gave up: ' + JSON.stringify(info));
    });
  });

  step('no API: the language is not confirmed at once; equal to the target - a request to pick the language', function () {
    var h = harness({ detector: false, target: 'en' });
    var o = h.overlay();
    return feed(o, FR).then(function () {
      var info = o.sourceInfo();
      check(!info.sure && info.final, 'without a detector - final, not sure');
      return o.withSource(function () { return 'перевод'; }).then(function () {
        check(false, 'a translation from an unchecked en into en must not happen');
      }, function (err) {
        check(err && err.code === 'lang-unknown' && err.message === 'errLangUnknown',
          'error lang-unknown with the errLangUnknown text, not "already in the target language": ' + (err && err.code));
      });
    });
  });

  step('no API, the target is not English: translation goes from en but is marked as a guess', function () {
    var h = harness({ detector: false, target: 'ru' });
    var o = h.overlay();
    return feed(o, FR).then(function () {
      return o.withSource(function (lang, info) { return lang + ':' + info.sure; });
    }).then(function (out) {
      check(out === 'en:false', 'translation from the fallback en is marked sure=false: ' + out);
      check(o.detection.stale === true, 'the line is marked for re-render');
    });
  });

  step('a manual choice beats the detector and the site label', function () {
    var h = harness();
    var o = h.overlay();
    h.settings.sourceLanguage = 'fr';
    o.domEl = { querySelectorAll: function () { return [{ getAttribute: function () { return 'de'; } }]; } };
    return feed(o, DE).then(function () {
      var info = o.sourceInfo();
      check(info.lang === 'fr' && info.by === 'user', 'fr chosen - it stays: ' + info.lang + '/' + info.by);
      check(h.calls.detect.length === 0, 'with a manual choice the detector is not started');
    });
  });

  step('the video changed - the language is detected again', function () {
    var h = harness();
    var video = { currentSrc: 'blob:one', querySelector: function () { return null; } };
    var o = h.overlay(video);
    return feed(o, FR).then(function () {
      check(o.sourceInfo().lang === 'fr', 'first video - fr');
      video.currentSrc = 'blob:two';
      return feed(o, DE);
    }).then(function () {
      check(o.sourceInfo().lang === 'de', 'second video - de: ' + o.sourceInfo().lang);
    });
  });

  step('the track changed without a video change - the re-check catches the new language', function () {
    var h = harness();
    var o = h.overlay();
    var more = DE.concat(DE, DE, DE, DE, DE, DE, DE).map(function (l, i) { return l + ' ' + i; });
    return feed(o, FR).then(function () {
      return feed(o, more);
    }).then(function () {
      check(o.sourceInfo().lang === 'de', 'after 300+ characters of German - de: ' + o.sourceInfo().lang);
      check(o.renders >= 1, 'the cue re-rendered for the new language');
    });
  });

  step('the translation waits for the detector in flight and gets its answer, not en', function () {
    var h = harness({ detector: { delay: 60 } });
    var o = h.overlay();
    FR.forEach(function (l) { o.noteSource(l); });
    check(o.sourceInfo().pending, 'a detector request is in flight');
    return o.withSource(function (lang, info) { return lang + ':' + info.sure; }).then(function (out) {
      check(out === 'fr:true', 'translation went from fr after the answer: ' + out);
      check(o.renders === 0, 'no re-render was needed - nothing was translated from en');
    });
  });

  step('translated from the fallback language before the answer - re-rendered after it', function () {
    var h = harness({ detector: { delay: 30 } });
    var o = h.overlay();
    o.noteSource('Oui, merci.');
    return o.withSource(function (lang) { return lang; }).then(function (lang) {
      check(lang === 'en', 'a short line - fallback en');
      return feed(o, FR);
    }).then(function () { return tick(80); }).then(function () {
      check(o.sourceInfo().lang === 'fr' && o.renders === 1, 'fr and one re-render: ' + o.renders);
    });
  });

  step('word list: the word translation waits for a confident language', function () {
    var h = harness({ detector: { delay: 20 } });
    var o = h.overlay();
    var got = [];
    o.noteSource('Oui.');
    o.afterSource(function (lang) { got.push(lang); });
    check(got.length === 0, 'while the language is unclear - no translation');
    return feed(o, FR).then(function () { return tick(60); }).then(function () {
      check(got.length === 1 && got[0] === 'fr', 'translation into the word list - from fr: ' + got);
    });
  });

  // The language was found by something other than the detector: the user picked it in ⚙ (relanguage re-renders
  // the cue - noteSource), or the next cue came in another script. The detector
  // is not asked after that, settle/giveUp will not happen - and the translation of a word
  // saved earlier was never added (found in review).
  step('word list: language chosen in ⚙ while the detector accumulated text - the translation goes with it', function () {
    var h = harness();
    var o = h.overlay();
    var got = [];
    o.noteSource('Oui.');
    o.afterSource(function (lang) { got.push(lang); });
    check(got.length === 0, 'while the language is unclear - no translation');
    h.settings.sourceLanguage = 'fr';
    o.noteSource('Oui.');
    return tick(10).then(function () {
      h.settings.sourceLanguage = 'auto';
      check(got.length === 1 && got[0] === 'fr', 'after the choice in ⚙ the word list translation is from fr: ' + got);
    });
  });

  step('word list: the next cue gave the language by script - the translation goes with it', function () {
    var h = harness();
    var o = h.overlay();
    var got = [];
    o.noteSource('Okay.');
    o.afterSource(function (lang) { got.push(lang); });
    o.noteSource('Привет, как дела?');
    return tick(10).then(function () {
      check(got.length === 1 && got[0] === 'ru', 'by script - ru: ' + got);
    });
  });

  // Captions of saved words (glossSaved) fetch a translation the entry does not have
  // and add it to the word list. The word has just been saved, the detector is still
  // answering: after detectWaitMs the caption translated from the fallback en and stored
  // the guess forever (fill writes only into an empty field), bypassing the deferred translation of
  // saveWord (found in review).
  step('a saved-word caption does not write a guessed translation into the word list', function () {
    // The detector answers after 600 ms: the first check (~70 ms) stays before it on a loaded host.
    var h = harness({ detector: { delay: 600 }, gloss: true, waitMs: 20 });
    var o = h.overlay();
    h.records.enfants = { word: 'enfants', translation: '' };
    var span = { parentNode: { insertBefore: function () {} }, nextSibling: null };
    return feed(o, FR.slice(0, 2)).then(function () {
      check(o.sourceInfo().pending, 'the detector is still answering');
      o.syncGloss(span, 'enfants');
      return tick(60);
    }).then(function () {
      check(!h.records.enfants.translation, 'while the language is unclear - the entry is empty: ' + h.records.enfants.translation);
      return tick(700);
    }).then(function () {
      check(o.sourceInfo().lang === 'fr' && o.renders >= 1, 'the language is known - the cue re-rendered: ' + o.renders);
      o.syncGloss(span, 'enfants');
      return tick(10);
    }).then(function () {
      check(h.records.enfants.translation === 'fr>ru:enfants', 'the entry holds the translation from fr: ' + h.records.enfants.translation);
    });
  });

  step('site label on the subtitle node (YouTube lang) - without a detector', function () {
    var h = harness();
    var o = h.overlay();
    o.domEl = { querySelectorAll: function () { return [{ getAttribute: function () { return 'fr'; } }]; } };
    return feed(o, ['Bonjour.']).then(function () {
      var info = o.sourceInfo();
      check(info.lang === 'fr' && info.sure && info.by === 'site', 'fr from the site: ' + info.lang + '/' + info.by);
      check(h.calls.detect.length === 0, 'no detector needed');
      o.noteSource('Привет, как дела?');
      info = o.sourceInfo();
      check(info.lang === 'ru' && info.by === 'script', 'label fr, but Cyrillic on screen (auto-translation) - ru by script');
    });
  });

  step('YouTube timedtext: lang, kind=asr, tlang; hl is not taken for the track language', function () {
    var h = harness({ host: 'www.youtube.com', href: 'https://www.youtube.com/watch?v=abcdefghijk' });
    var p = h.youtubeCaptions._parse;
    var a = p('https://www.youtube.com/api/timedtext?v=abcdefghijk&hl=en&kind=asr&lang=fr&fmt=json3');
    check(a && a.lang === 'fr' && a.video === 'abcdefghijk', 'auto-subtitles fr: ' + JSON.stringify(a));
    var b = p('https://www.youtube.com/api/timedtext?v=x&lang=fr&tlang=de&hl=ru');
    check(b && b.lang === 'de', 'auto-translation - the tlang language: ' + JSON.stringify(b));
    check(p('https://www.youtube.com/youtubei/v1/player') === null, 'an unrelated request - ignored');
    check(h.youtubeCaptions.videoId() === 'abcdefghijk', 'video id from the page URL');
  });

  step('detector model not downloaded, no bridge: wait for a gesture, download on the gesture', function () {
    var h = harness({ detector: { availability: function (n) { return n === 1 ? 'downloadable' : 'available'; } } });
    var o = h.overlay();
    return feed(o, FR).then(function () {
      check(o.detection.needsGesture && !o.sourceInfo().sure, 'no model download without a gesture');
      check(o.sourceInfo().final, 'while waiting for a gesture - fallback language with a mark, the DUAL line does not hang empty');
      check(h.calls.create === 0, 'create() was not called');
      o.retryDetection();
      return tick(20);
    }).then(function () {
      check(h.calls.create === 1 && o.sourceInfo().lang === 'fr', 'after the gesture - create and fr');
    });
  });

  step('extension: the model is not downloaded in the frame - the service worker detects', function () {
    var h = harness({
      detector: { availability: function () { return 'downloadable'; } },
      bg: function (msg) { return msg.kind === 'sub-detect' ? fakeDetect(msg.text) : null; }
    });
    var o = h.overlay();
    return feed(o, ES).then(function () {
      check(h.calls.bg.indexOf('sub-detect') !== -1 && h.calls.create === 0, 'went to the worker, nothing downloaded in the frame');
      check(o.sourceInfo().lang === 'es', 'es from the worker');
    });
  });

  step('extension: no detector in the frame or in the worker - final, no hangs', function () {
    var h = harness({ detector: false, bg: function () { throw new Error('no-detector'); } });
    var o = h.overlay();
    return feed(o, FR).then(function () {
      var info = o.sourceInfo();
      check(!info.sure && info.final && !info.pending, 'final: ' + JSON.stringify(info));
    });
  });

  step('the DUAL line does not show a guess: it waits for the answer and re-renders', function () {
    var h = harness();
    var o = h.overlay();
    o.noteSource('Oui.');
    return o.withSource(function () { return 'перевод'; }, true).then(function () {
      check(false, 'the DUAL line must not be translated from an unchecked en');
    }, function (err) {
      check(err && err.code === 'lang-wait', 'lang-wait, not a translation from en: ' + (err && err.code));
      return feed(o, FR).then(function () {
        check(o.sourceInfo().lang === 'fr' && o.renders === 1, 'the language arrived - the line re-rendered: ' + o.renders);
      });
    });
  });

  step('the detector gave up after the line had waited - re-render with the fallback language', function () {
    var h = harness({ detector: false });
    var o = h.overlay();
    o.noteSource('Oui.');
    return o.withSource(function () { return 'x'; }, true).then(null, function (err) {
      check(err && err.code === 'lang-wait', 'while the detector was not tried - the line waits');
      return feed(o, FR);
    }).then(function () {
      check(o.sourceInfo().final && o.renders === 1, 'gave up - the line re-rendered and goes with a mark');
      return o.withSource(function (lang) { return lang; }, true);
    }).then(function (lang) {
      check(lang === 'en', 'after the detector refused, the DUAL line goes with en, as in 1.14.1');
    });
  });

  step('the detector has already answered on the page - the tooltip waits for it while text accumulates', function () {
    var h = harness();
    var o = h.overlay();
    return feed(o, FR).then(function () {
      var video = o.video;
      video.currentSrc = 'blob:next';
      o.noteSource('Ich bin da.');
      check(o.sourceInfo().pending, 'new video, little text, working detector - wait');
      var p = o.withSource(function (lang) { return lang; });
      DE.forEach(function (l) { o.noteSource(l); });
      return p;
    }).then(function (lang) {
      check(lang === 'de', 'the tooltip waited for de: ' + lang);
    });
  });

  step('confidentLanguage: und and low confidence - not a language', function () {
    var h = harness();
    check(h.confidentLanguage([{ detectedLanguage: 'und', confidence: 0.9 }]) === null, 'und is not a language');
    check(h.confidentLanguage([{ detectedLanguage: 'fr', confidence: 0.5 }]) === null, '0.5 is too little');
    check(h.confidentLanguage([{ detectedLanguage: 'pt-BR', confidence: 0.9 }]) === 'pt', 'pt-BR -> pt');
  });

  var chain = Promise.resolve();
  steps.forEach(function (s) {
    chain = chain.then(function () {
      console.log('  - ' + s.name);
      return s.fn();
    }).then(null, function (e) { check(false, s.name + ': ' + (e && e.stack || e)); });
  });
  u.pending.push(chain);
};

// Running the file directly - only its own suites (see main in unit.js).
if (require.main === module) u.main(['detect']);
