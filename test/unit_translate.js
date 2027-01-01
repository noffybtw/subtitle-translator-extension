// A 1.14 bug: a word was not translated where the cue
// next to it was. The translator adapter is cut out of the real content.js and
// run with a mocked Translator in the frame and a mocked service worker.
'use strict';

var vm = require('vm');
var u = require('./unit.js');
var check = u.check;

function genericError() {
  var e = new Error('Other generic failures occurred.');
  e.name = 'UnknownError';
  return e;
}

// local: false - Translator is not visible in the frame; otherwise the frame behaviour.
// bg(msg) - the service worker's answer: a value or an exception.
function harness(opts) {
  var calls = { availability: 0, create: 0, translate: [], bg: [], msgs: [], targets: [] };
  var src = u.read('content.js');
  var code = u.slice(src, '/* ======================= i18n', '  // Captions next to saved words are rebuilt');
  var ctx = {
    console: { log: function () {}, warn: function () {} },
    setTimeout: setTimeout, clearTimeout: clearTimeout,
    activeController: function () { return null; },
    controllers: [],
    chrome: {
      storage: { local: { get: function (k, cb) { cb({}); }, set: function (patch, cb) { if (cb) cb(); } } },
      i18n: { getUILanguage: function () { return opts.ui || 'ru'; } },
      runtime: {
        lastError: null,
        sendMessage: function (msg, cb) {
          calls.bg.push(msg.kind + (msg.text ? ':' + msg.text : ''));
          calls.msgs.push(msg);
          Promise.resolve().then(function () {
            try {
              var value = (opts.bg || defaultBg)(msg);
              Promise.resolve(value).then(function (v) { cb({ ok: true, value: v }); },
                function (e) { cb({ ok: false, error: String((e && e.message) || e) }); });
            } catch (e) { cb({ ok: false, error: String((e && e.message) || e) }); }
          });
        }
      }
    }
  };
  ctx.self = ctx;
  // describeError sits below the translator in the file; a stub is enough here.
  ctx.describeError = function (e) { return String((e && e.message) || e); };
  if (opts.settings) ctx.settings = opts.settings;
  if (opts.local !== false) {
    var L = opts.local || {};
    ctx.Translator = {
      availability: function (o) {
        calls.availability++;
        if (L.availability instanceof Function) return L.availability(calls.availability, o);
        return Promise.resolve(L.availability || 'available');
      },
      create: function (o) {
        calls.create++;
        calls.targets.push(o && o.targetLanguage);
        var n = calls.create;
        if (L.create instanceof Function) return L.create(n);
        return Promise.resolve({
          translate: function (text) {
            calls.translate.push(text);
            if (L.translate) return L.translate(text, n, calls.translate.length);
            return Promise.resolve('local:' + text);
          }
        });
      }
    };
  }
  var api = u.run(code, ctx, '{ translator: translator, describeError: typeof describeError === "function" ? describeError : null, T: T }');
  api.calls = calls;
  return api;
}

function defaultBg(msg) {
  if (msg.kind === 'sub-availability') return 'available';
  if (msg.kind === 'sub-create') return 'ok';
  if (msg.kind === 'sub-translate' || msg.kind === 'sub-phrase') return 'bg:' + msg.text;
  return null;
}

// describeError lives further down the file - take its text separately.
function describer() {
  var src = u.read('content.js');
  var code = u.slice(src, '  function describeError(err) {', '  /* ======================= 2. cue-extractor');
  return function (T) {
    return u.run(code, { T: T, LOG: '[test]', console: { warn: function () {} } }, 'describeError');
  };
}

function settle(p) {
  return p.then(function (v) { return { ok: true, value: v }; }, function (e) { return { ok: false, err: e }; });
}

var ERR_UNAVAILABLE_RU = 'Переводчик Chrome не поддерживает эту пару языков - выбери другой язык';

u.suites.translate = function () {
  // The suites are asynchronous: chain them and wait at the end of the process.
  var describe = describer();
  var steps = [];
  function step(name, fn) { steps.push({ name: name, fn: fn }); }

  step('iframe: the pair is "unavailable" in the frame, the worker translates - the word is translated by the worker', function () {
    var h = harness({ local: { availability: 'unavailable' } });
    return settle(h.translator.translate('phenom', 'en', false)).then(function (r) {
      check(r.ok && r.value === 'bg:phenom', 'phenom translated through the worker: ' + JSON.stringify(r.ok ? r.value : String(r.err && r.err.message)));
      check(h.calls.bg.indexOf('sub-translate:phenom') !== -1, 'went to sub-translate');
      var before = h.calls.availability;
      return settle(h.translator.translate('half', 'en', false)).then(function (r2) {
        check(r2.ok && r2.value === 'bg:half', 'the next word is translated too');
        check(h.calls.availability === before, 'and right away by the worker - the frame is not asked a second time');
      });
    });
  });

  step('a temporary availability() failure in the frame is not "pair not supported"', function () {
    var h = harness({ local: { availability: function (n) { return n === 1 ? Promise.reject(new Error('The execution context is not valid.')) : Promise.resolve('available'); } } });
    return settle(h.translator.translate('phenom', 'en', false)).then(function (r) {
      check(r.ok && r.value === 'bg:phenom', 'word translated by the fallback path: ' + (r.ok ? r.value : r.err.message));
    });
  });

  step('dead instance in the frame: translate() refused once - a fresh instance translates', function () {
    var h = harness({ local: { translate: function (text, created) {
      return created === 1 ? Promise.reject(genericError()) : Promise.resolve('local:' + text);
    } } });
    return settle(h.translator.translate('half', 'en', false)).then(function (r) {
      check(r.ok && r.value === 'local:half', 'half translated: ' + (r.ok ? r.value : r.err.message));
      check(h.calls.create === 2, 'instance re-created once: create=' + h.calls.create);
      check(h.calls.bg.filter(function (k) { return /^sub-translate/.test(k); }).length === 0, 'the worker was not needed');
      return settle(h.translator.translate('cake', 'en', false)).then(function (r2) {
        check(r2.ok && h.calls.create === 2, 'the fresh instance keeps working');
      });
    });
  });

  step('the frame instance is dead for good - the worker translates the word', function () {
    var h = harness({ local: { translate: function () { return Promise.reject(genericError()); } } });
    return settle(h.translator.translate('half', 'en', false)).then(function (r) {
      check(r.ok && r.value === 'bg:half', 'half translated by the worker: ' + (r.ok ? r.value : r.err.message));
      check(h.calls.create === 2, 'first a fresh instance in the frame was honestly tried');
    });
  });

  step('both paths refused - "Translation failed" without the raw Chrome text, not "pair not supported"', function () {
    var h = harness({
      local: { translate: function () { return Promise.reject(genericError()); } },
      bg: function (msg) { if (msg.kind === 'sub-translate') throw genericError(); return defaultBg(msg); }
    });
    var describeError = describe(h.T);
    return settle(h.translator.translate('half', 'en', false)).then(function (r) {
      var text = r.ok ? '' : describeError(r.err);
      check(!r.ok && text === 'Перевод не удался - обнови страницу или перезапусти браузер', 'error text: ' + text);
      check(text.indexOf(ERR_UNAVAILABLE_RU) === -1, 'not "pair not supported"');
    });
  });

  step('a cue of this pair has just been translated - the word cannot get "pair not supported"', function () {
    var h = harness({
      local: { availability: 'unavailable' },
      bg: function (msg) {
        if (msg.kind === 'sub-phrase') return 'bg:' + msg.text;
        if (msg.kind === 'sub-availability') return 'unavailable';
        return defaultBg(msg);
      }
    });
    var describeError = describe(h.T);
    return settle(h.translator.translatePhrase('The phenom ate half of the cake.', 'en')).then(function (p) {
      check(p.ok, 'cue translated');
      return settle(h.translator.translate('phenom', 'en', false));
    }).then(function (r) {
      var text = r.ok ? '' : describeError(r.err);
      check(!r.ok && text.indexOf(ERR_UNAVAILABLE_RU) === -1, 'after the cue translation there is no "pair not supported": ' + text);
      check(text.indexOf('Перевод не удался') === 0, 'but a general translation error: ' + text);
    });
  });

  step('the pair really is not supported (both paths, the pair was never translated) - say so', function () {
    var h = harness({
      local: { availability: 'unavailable' },
      bg: function (msg) { return msg.kind === 'sub-availability' ? 'unavailable' : defaultBg(msg); }
    });
    var describeError = describe(h.T);
    return settle(h.translator.translate('hello', 'en', false)).then(function (r) {
      check(!r.ok && describeError(r.err) === ERR_UNAVAILABLE_RU, 'a real pair refusal is shown as is: ' + (r.ok ? r.value : describeError(r.err)));
    });
  });

  step('cooldown per path and pair: an en|ru failure does not mute de|ru', function () {
    var h = harness({
      local: { availability: function () { return Promise.resolve('available'); },
        create: function (n) { return n === 1 ? Promise.reject(new Error('boom')) : Promise.resolve({ translate: function (t) { return Promise.resolve('local:' + t); } }); } },
      bg: function (msg) { if (msg.kind === 'sub-translate' || msg.kind === 'sub-create') throw new Error('bg down'); return defaultBg(msg); }
    });
    return settle(h.translator.translate('one', 'en', false)).then(function (r) {
      check(!r.ok, 'en|ru failed (create and the worker refused)');
      return settle(h.translator.translate('eins', 'de', false));
    }).then(function (r2) {
      check(r2.ok && r2.value === 'local:eins', 'de|ru is translated - a shared cooldown does not hold it: ' + (r2.ok ? r2.value : r2.err.message));
    });
  });

  step('Translator is not visible in the frame (isolated world) - everything goes through the worker, as in 1.13', function () {
    var h = harness({ local: false });
    check(JSON.stringify(h.translator._debug.engines()) === '["bridge"]', 'one path - the worker');
    return settle(h.translator.translate('half', 'en', false)).then(function (r) {
      check(r.ok && r.value === 'bg:half', 'translated: ' + (r.ok ? r.value : r.err.message));
    });
  });

  step('translate() hung in the frame - straight to the worker without a second wait', function () {
    var h = harness({ local: { translate: function () { return new Promise(function () {}); } } });
    h.translator._debug.TIMEOUTS.translate = 60;
    return settle(h.translator.translate('slow', 'en', false)).then(function (r) {
      check(r.ok && r.value === 'bg:slow', 'after the timeout - the worker: ' + (r.ok ? r.value : r.err.message));
      check(h.calls.create === 1, 'the hung instance was not awaited a second time: create=' + h.calls.create);
    });
  });

  step('the same language - an error at once, no fallback paths', function () {
    var h = harness({});
    return settle(h.translator.translate('привет', 'ru', false)).then(function (r) {
      check(!r.ok && r.err.code === 'same-language' && h.calls.bg.length === 0 && h.calls.availability === 0,
        'same-language without calls to the engines');
    });
  });

  step('the normal case is unchanged: the frame translates itself, the worker is not touched', function () {
    var h = harness({});
    return settle(h.translator.translate('cake', 'en', false)).then(function (r) {
      check(r.ok && r.value === 'local:cake' && h.calls.bg.length === 0 && h.calls.create === 1, 'one create, not a single message to the worker');
    });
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

// 1.16: an explicit target language of the call (the card on sites). Without it - the language from
// the settings, as before; with it the settings do not change, and the cache is split by pair.
u.suites.translate_target = function () {
  var steps = [];
  function step(name, fn) { steps.push({ name: name, fn: fn }); }

  step('translate with its own language', function () {
    var settings = { targetLanguage: 'ru' };
    var h = harness({ settings: settings });
    return settle(h.translator.translate('half', 'en', false, 'de')).then(function (r) {
      check(r.ok && r.value === 'local:half', 'translated: ' + (r.ok ? r.value : r.err.message));
      check(h.calls.targets.join() === 'de', 'model created for en->de: ' + h.calls.targets);
      check(settings.targetLanguage === 'ru', 'settings.targetLanguage untouched');
      check(h.translator.cached('half', 'en', 'de') === 'local:half', 'cache of the en|de pair');
      check(h.translator.cached('half', 'en') === null, 'not in the cache of the settings pair (en|ru)');
      return settle(h.translator.translate('half', 'en', false)).then(function (r2) {
        check(r2.ok && h.calls.targets.join() === 'de,ru', 'without a language - the settings pair again: ' + h.calls.targets);
      });
    });
  });

  step('translatePhrase passes the language to the service worker', function () {
    var settings = { targetLanguage: 'ru' };
    var h = harness({ settings: settings });
    return settle(h.translator.translatePhrase('a long phrase', 'en', false, 'fr')).then(function (r) {
      var m = h.calls.msgs.filter(function (x) { return x.kind === 'sub-phrase'; });
      check(r.ok && m.length === 1 && m[0].tgt === 'fr' && m[0].src === 'en', 'sub-phrase with tgt=fr: ' + JSON.stringify(m));
      check(h.translator.cachedPhrase('a long phrase', 'en', 'fr') === 'bg:a long phrase', 'cachedPhrase of the en|fr pair');
      check(h.translator.cachedPhrase('a long phrase', 'en') === null, 'not in the settings pair');
      return settle(h.translator.translatePhrase('other phrase', 'en')).then(function () {
        var last = h.calls.msgs.filter(function (x) { return x.kind === 'sub-phrase'; }).pop();
        check(last.tgt === 'ru', 'without a language - tgt from the settings: ' + last.tgt);
      });
    });
  });

  step('worker refusal: the frame fallback path with the same language', function () {
    var h = harness({ settings: { targetLanguage: 'ru' }, bg: function (msg) {
      if (msg.kind === 'sub-phrase') throw new Error('Other generic failures occurred.');
      return defaultBg(msg);
    } });
    return settle(h.translator.translatePhrase('a long phrase', 'en', false, 'de')).then(function (r) {
      check(r.ok && r.value === 'local:a long phrase' && h.calls.targets.join() === 'de', 'the frame translated en->de: ' + h.calls.targets);
    });
  });

  step('the same language and warmUp', function () {
    var h = harness({ settings: { targetLanguage: 'ru' } });
    return settle(h.translator.translate('Hallo', 'de', true, 'de')).then(function (r) {
      check(!r.ok && r.err.code === 'same-language', 'de->de - same-language');
      return h.translator.warmUp('en', 'it').then(function () {
        check(h.calls.targets.join() === 'it', 'warmUp downloads the en->it pair: ' + h.calls.targets);
      });
    });
  });

  // translator.state.availability is the state of the subtitle path: by it the captions of
  // saved and rare words on the video decide that the translator is dead and stay silent until
  // reload. If the card's pair with its own language (a chosen target language,
  // an exotic language from the detector) failed, the subtitles are not broken by that.
  step('a card pair refusal does not mute the subtitle path', function () {
    function verdict(src, tgt) { return tgt === 'kn' || (src === 'en' && tgt === 'ru' && broken) ? 'unavailable' : 'available'; }
    var broken = false;
    var h = harness({
      settings: { targetLanguage: 'ru' },
      local: { availability: function (n, o) { return Promise.resolve(verdict(o.sourceLanguage, o.targetLanguage)); } },
      bg: function (msg) {
        if (msg.kind === 'sub-availability') return verdict(msg.src, msg.tgt);
        return defaultBg(msg);
      }
    });
    return settle(h.translator.translate('verdict', 'en', true, 'kn')).then(function (r) {
      check(!r.ok && r.err.code === 'unavailable', 'en->kn unavailable: ' + (r.ok ? r.value : r.err.code));
      check(h.translator.state.availability !== 'unavailable', 'the subtitle path is not marked broken: ' + h.translator.state.availability);
      return settle(h.translator.warmUp('en', 'kn'));
    }).then(function () {
      check(h.translator.state.availability !== 'unavailable', 'and after warmUp of the card pair: ' + h.translator.state.availability);
      broken = true;
      return settle(h.translator.translate('half', 'en', false));
    }).then(function (r) {
      check(!r.ok && h.translator.state.availability === 'unavailable', 'the own subtitle pair still sets the state: ' + h.translator.state.availability);
      return settle(h.translator.translate('cake', 'en', false, 'de'));
    }).then(function (r) {
      check(r.ok && h.translator.state.availability === 'unavailable', 'a card pair success does not "repair" the subtitles: ' + h.translator.state.availability);
    });
  });

  var chain = steps.reduce(function (p, s) {
    return p.then(function () { return s.fn(); }).then(null, function (e) { check(false, s.name + ': ' + (e && e.stack || e)); });
  }, Promise.resolve());
  u.pending.push(chain);
};

// 1.17: the pack downloads in the service worker - the frame asks for download progress
// itself (sub-progress) while waiting for sub-create, and hands it to the same monitor
// as the frame translator: the card and the plate see state.downloadPercent.
u.suites.translate_progress = function () {
  var steps = [70, 70, 35, 80];
  var created = false;
  var api = harness({
    local: false,
    bg: function (msg) {
      if (msg.kind === 'sub-availability') return 'downloadable';
      if (msg.kind === 'sub-create') {
        // ready once all progress has been handed over: by the clock a loaded host fitted in fewer polls
        return new Promise(function (r) { (function wait() { if (steps.length) { setTimeout(wait, 50); return; } setTimeout(function () { created = true; r('ok'); }, 100); })(); });
      }
      if (msg.kind === 'sub-progress') return created ? null : (steps.length ? steps.shift() : 95);
      if (msg.kind === 'sub-translate') return 'bg:' + msg.text;
      return null;
    }
  });
  var seen = [];
  api.translator.onChange(function (st) { if (st.downloadPercent !== null) seen.push(st.downloadPercent); });
  u.pending.push(api.translator.warmUp('en', 'it').then(function () {
    check(JSON.stringify(seen.slice(0, 3)) === JSON.stringify([70, 35, 80]),
      'progress from the worker reaches state.downloadPercent, a repeat is not duplicated: ' + JSON.stringify(seen));
    check(api.translator.state.downloadPercent === null, 'the pack is ready - progress reset');
    var polls = api.calls.bg.filter(function (k) { return k === 'sub-progress'; }).length;
    return new Promise(function (r) { setTimeout(r, 1600); }).then(function () {
      var after = api.calls.bg.filter(function (k) { return k === 'sub-progress'; }).length;
      check(after === polls, 'after sub-create progress is no longer asked: ' + polls + ' -> ' + after);
    });
  }));

  // The worker knows no progress (Chrome sent no events) - nothing is shown.
  var api2 = harness({
    local: false,
    bg: function (msg) {
      if (msg.kind === 'sub-availability') return 'downloadable';
      if (msg.kind === 'sub-create') return new Promise(function (r) { setTimeout(function () { r('ok'); }, 1600); });
      if (msg.kind === 'sub-progress') return null;
      return 'bg:' + msg.text;
    }
  });
  var seen2 = [];
  api2.translator.onChange(function (st) { if (st.downloadPercent !== null) seen2.push(st.downloadPercent); });
  u.pending.push(api2.translator.warmUp('en', 'it').then(function () {
    check(seen2.length === 0, 'no progress events in the worker - no percentages, "…" stays: ' + JSON.stringify(seen2));
  }));
};

// 1.17: the second half of the same change - the service worker itself. The test above replaces
// the worker entirely; here it is the real background.js: downloadprogress events of the
// Translator.create monitor reach the sub-progress answer while create is
// in flight, and are reset when it finishes (with success or refusal).
u.suites.translate_progress_bg = function () {
  var listener = null;
  var monitors = [];
  var finish = {};
  var ctx = {
    console: console, setTimeout: setTimeout, clearTimeout: clearTimeout,
    setInterval: setInterval, clearInterval: clearInterval,
    chrome: {
      runtime: {
        onInstalled: { addListener: function () {} },
        onMessage: { addListener: function (fn) { listener = fn; } },
        getPlatformInfo: function (cb) { cb({}); },
        getURL: function (p) { return p; }
      },
      storage: { local: { get: function (k, cb) { cb({}); } }, sync: { get: function (k, cb) { cb({}); } } }
    },
    Translator: {
      availability: function () { return Promise.resolve('downloadable'); },
      create: function (o) {
        var handlers = [];
        if (o.monitor) o.monitor({ addEventListener: function (t, fn) { if (t === 'downloadprogress') handlers.push(fn); } });
        monitors.push(function (loaded) { handlers.forEach(function (fn) { fn({ loaded: loaded }); }); });
        return new Promise(function (ok, fail) {
          finish[o.sourceLanguage + '|' + o.targetLanguage] = { ok: ok, fail: fail };
        });
      }
    }
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(u.read('background.js'), ctx);
  function send(msg) {
    return new Promise(function (r) { listener(msg, {}, r); });
  }
  function tick() { return new Promise(function (r) { setTimeout(r, 5); }); }
  var progress = function (src, tgt) { return send({ kind: 'sub-progress', src: src, tgt: tgt }); };

  var created = send({ kind: 'sub-create', src: 'en', tgt: 'it' });
  var failed = send({ kind: 'sub-create', src: 'en', tgt: 'pl' });
  var log = [];
  u.pending.push(tick().then(function () {
    return progress('en', 'it');
  }).then(function (r) {
    log.push(r.value);
    monitors[0](0.42);
    return progress('en', 'it');
  }).then(function (r) {
    log.push(r.value);
    monitors[0](0.871);
    return progress('en', 'it');
  }).then(function (r) {
    log.push(r.value);
    return progress('en', 'pl');
  }).then(function (r) {
    check(JSON.stringify(log) === JSON.stringify([null, 42, 87.1]),
      'worker: null before events, then the last percentage of the pair: ' + JSON.stringify(log));
    check(r.ok && r.value === null, 'worker: another pair has its own progress (no events - null): ' + JSON.stringify(r));
    monitors[1](0.5);
    finish['en|it'].ok({ translate: function () { return Promise.resolve(''); } });
    finish['en|pl'].fail(new Error('nope'));
    return Promise.all([created, failed]);
  }).then(function (res) {
    check(res[0].ok && !res[1].ok, 'create of one pair succeeded, of the other - not');
    return Promise.all([progress('en', 'it'), progress('en', 'pl')]);
  }).then(function (r) {
    check(r[0].value === null && r[1].value === null, 'create finished - the pair progress reset: ' + JSON.stringify(r));
  }));
};

// 1.22: the download limit counts from the last progress; the pack arrived after the refusal - the worker
// keeps the instance, and sub-create answers even late (the content script takes its refusal back).
u.suites.translate_late_bg = function () {
  var listener = null, creates = 0, fire = null, finish = null;
  var ctx = {
    console: console, clearTimeout: clearTimeout, setInterval: setInterval, clearInterval: clearInterval,
    setTimeout: function (fn, ms) { return setTimeout(fn, ms >= 100000 ? ms / 250 : ms); },   // 300 s -> 1.2 s
    chrome: {
      runtime: {
        onInstalled: { addListener: function () {} },
        onMessage: { addListener: function (fn) { listener = fn; } },
        getPlatformInfo: function (cb) { cb({}); },
        getURL: function (p) { return p; }
      },
      storage: { local: { get: function (k, cb) { cb({}); } }, sync: { get: function (k, cb) { cb({}); } } }
    },
    Translator: {
      availability: function () { return Promise.resolve('downloadable'); },
      create: function (o) {
        creates++;
        o.monitor({ addEventListener: function (t, fn) { fire = fn; } });
        return new Promise(function (ok) { finish = ok; });
      }
    }
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(u.read('background.js'), ctx);
  function send(msg) { return new Promise(function (r) { listener(msg, {}, r); }); }
  function wait(ms) { return new Promise(function (r) { setTimeout(r, ms); }); }
  var made = { translate: function (t) { return Promise.resolve('late:' + t); } };
  var answer = null, text = null;
  send({ kind: 'sub-create', src: 'en', tgt: 'it' }).then(function (r) { answer = r; });
  send({ kind: 'sub-translate', src: 'en', tgt: 'it', text: 'a' }).then(function (r) { text = r; });
  var chain = wait(5);
  for (var i = 1; i <= 4; i++) (function (n) { chain = chain.then(function () { fire({ loaded: n / 10 }); return wait(450); }); })(i);
  u.pending.push(chain.then(function () {
    check(answer === null && text === null, 'worker: progress runs longer than the limit - no refusal: ' + JSON.stringify([answer, text]));
    return (function idle() { return text ? null : wait(30).then(idle); })();
  }).then(function () {
    check(answer === null && text && !text.ok, 'worker: no progress - the translation is refused, sub-create still waits for the pack: ' + JSON.stringify([answer, text]));
    finish(made);
    return wait(5);
  }).then(function () {
    check(answer && answer.ok, 'worker: the pack arrived - sub-create answered: ' + JSON.stringify(answer));
    return send({ kind: 'sub-translate', src: 'en', tgt: 'it', text: 'b' });
  }).then(function (r) {
    check(r.value === 'late:b' && creates === 1, 'worker: the late instance is in use, no second create(): ' + JSON.stringify([r, creates]));
  }));
};

// Running the file directly - only its own suites (see main in unit.js).
if (require.main === module) u.main(['translate', 'translate_target', 'translate_progress', 'translate_progress_bg', 'translate_late_bg']);
