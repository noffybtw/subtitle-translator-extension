// 1.18: skipping ads in YouTube videos.
// - service worker (the real background.js in vm, fetch and the timer are stubs):
//   SHA-256 prefix, request URL, parsing the SponsorBlock answer; 404 - "no
//   segments" ([]), any other non-200, a network failure, broken JSON and a 15 s timeout - "no
//   answer" (null, 1.20: content.js asks again); the id itself never goes out;
// - content.js: host and video id, the segment under a time, "once per viewing";
// - keymap.js: the new action and its default key;
// - manifest.json: permissions, hosts, content_scripts and web_accessible_resources
//   the same as in 1.17.0 (test/fixtures/manifest-1.17.0.json).
'use strict';

var vm = require('vm');
var nodeCrypto = require('crypto');
var path = require('path');
var u = require('./unit.js');
var check = u.check;

function sha4(id) { return nodeCrypto.createHash('sha256').update(id).digest('hex').slice(0, 4); }

// Live SponsorBlock answers (one manual request, recorded as shapes only):
// GET /api/skipSegments/abcd?categories=["sponsor","selfpromo"] -> HTTP/2 200,
// content-type: application/json; charset=utf-8, access-control-allow-origin: *,
// an array of 68 objects with exactly the keys videoID, segments; a segment has exactly
// UUID, actionType, category, description, locked, segment, videoDuration, votes.
// A prefix nobody has (abcdef1234) -> 404 with the same content-type and
// ACAO and the body `[]` (2 bytes). The stubs repeat both shapes letter for letter, with invented values.
var SB_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*' };
var SB_ITEM_KEYS = ['videoID', 'segments'];
var SB_SEG_KEYS = ['UUID', 'actionType', 'category', 'description', 'locked', 'segment', 'videoDuration', 'votes'];

function sbSeg(category, actionType, segment, uuid, duration, locked, votes) {
  return { UUID: uuid, actionType: actionType, category: category, description: '', locked: locked || 0,
           segment: segment, videoDuration: duration, votes: votes || 0 };
}

// 67 other videos with the same prefix plus ours - 68 in total, as in the live answer.
function answer(id) {
  var list = [];
  for (var i = 0; i < 67; i++) {
    list.push({ videoID: 'fillerVid' + ('0' + i).slice(-2), segments: [sbSeg('sponsor', 'skip', [1 + i, 20 + i], 'x' + i, 600)] });
  }
  list.splice(31, 0, { videoID: id, segments: [
    sbSeg('selfpromo', 'skip', [300.5, 330.25], 'b', 900, 0, 1),
    sbSeg('sponsor', 'skip', [61.2, 95.8], 'a', 900, 1, 10),
    sbSeg('sponsor', 'mute', [400, 410], 'm', 900),
    sbSeg('intro', 'skip', [0, 10], 'i', 900),
    sbSeg('sponsor', 'skip', [500, 500.2], 'tiny', 900),
    sbSeg('sponsor', 'skip', ['x', null], 'bad', 900)
  ] });
  return list;
}

function worker(fetchImpl, opts) {
  opts = opts || {};
  var listener = null;
  var ctx = {
    console: console, setInterval: setInterval, clearInterval: clearInterval,
    setTimeout: opts.setTimeout || setTimeout, clearTimeout: clearTimeout,
    TextEncoder: TextEncoder, Uint8Array: Uint8Array, crypto: nodeCrypto.webcrypto,
    AbortController: AbortController, fetch: fetchImpl,
    chrome: {
      runtime: {
        onInstalled: { addListener: function () {} },
        onMessage: { addListener: function (fn) { listener = fn; } },
        getPlatformInfo: function (cb) { cb({}); },
        getURL: function (p) { return p; }
      },
      storage: { local: { get: function (k, cb) { cb({}); } }, sync: { get: function (k, cb) { cb({}); } } }
    }
  };
  ctx.self = ctx;
  vm.createContext(ctx);
  vm.runInContext(u.read('background.js'), ctx);
  return function (msg) { return new Promise(function (r) { listener(msg, {}, r); }); };
}

// A real Response (exists in Node 18+): the body is a string, headers as from the server.
function response(status, body, headers) {
  var text = typeof body === 'string' ? body : JSON.stringify(body);
  return Promise.resolve(new Response(text, { status: status, headers: headers || SB_HEADERS }));
}

function sameKeys(obj, keys) {
  return JSON.stringify(Object.keys(obj).sort()) === JSON.stringify(keys.slice().sort());
}

u.suites.adskip_bg = function () {
  var ID = 'aBcDeFgHiJk';
  var seen = [];
  var send = worker(function (url, init) { seen.push({ url: url, init: init }); return response(200, answer(ID)); });
  // The live "no segments" answer: 404, JSON body `[]`.
  var notFound = worker(function () { return response(404, '[]'); });
  var limited = worker(function () { return response(429, { message: 'rate limited' }); });
  var broken = worker(function () { return Promise.reject(new TypeError('Failed to fetch')); });
  var badJson = worker(function () { return Promise.resolve({ status: 200, json: function () { return Promise.reject(new SyntaxError('bad')); } }); });
  // Timeout: the server is silent, the timer fires at once - fetch must be aborted.
  var aborted = [];
  var hanging = worker(function (url, init) {
    return new Promise(function (ok, fail) {
      init.signal.addEventListener('abort', function () { aborted.push(true); fail(new Error('AbortError')); });
    });
  }, { setTimeout: function (fn, ms) { if (ms === 15000) { setImmediate(fn); return 1; } return setTimeout(fn, ms); } });
  var noCall = [];
  var invalid = worker(function (url) { noCall.push(url); return response(200, []); });

  u.pending.push(Promise.all([
    send({ kind: 'sb-segments', videoId: ID }),
    notFound({ kind: 'sb-segments', videoId: ID }),
    limited({ kind: 'sb-segments', videoId: ID }),
    broken({ kind: 'sb-segments', videoId: ID }),
    badJson({ kind: 'sb-segments', videoId: ID }),
    hanging({ kind: 'sb-segments', videoId: ID }),
    invalid({ kind: 'sb-segments', videoId: 'not an id' }),
    invalid({ kind: 'sb-segments', videoId: '' })
  ]).then(function (r) {
    var ok = r[0];
    check(ok.ok === true && Array.isArray(ok.value), 'sb-segments answers with a list');
    var segs = ok.value;
    check(segs.length === 2 && segs[0].start === 61.2 && segs[0].end === 95.8 && segs[0].category === 'sponsor' &&
          segs[1].start === 300.5 && segs[1].category === 'selfpromo',
          'only our video, only skip and sponsor/selfpromo, by time: ' + JSON.stringify(segs));
    check(!segs.some(function (s) { return s.uuid === 'm' || s.uuid === 'i' || s.uuid === 'tiny' || s.uuid === 'bad' || s.uuid === 'x1'; }),
          'mute, intro, a segment shorter than 0.5 s, broken and other videos dropped');
    check(seen.length === 1, 'one request');
    var url = seen[0].url;
    var expect = 'https://sponsor.ajay.app/api/skipSegments/' + sha4(ID) +
      '?categories=' + encodeURIComponent('["sponsor","selfpromo"]');
    check(url === expect, 'URL: 4-character prefix of sha256(id) and categories, URL-encoded: ' + url);
    check(url.indexOf(ID) === -1, 'the video id itself does not appear in the request');
    check(seen[0].init.credentials === 'omit' && !!seen[0].init.signal, 'no cookies, with an abort signal');
    check(seen[0].init.referrerPolicy === 'no-referrer', 'no referrer (the extension worker URL does not go out)');
    check(r[1].ok && Array.isArray(r[1].value) && r[1].value.length === 0, '404 with body [] (the live "no segments" answer) - an empty list');
    check(r[2].ok && r[2].value === null, '429 and any other non-200 - null ("no answer", not "no segments")');
    check(r[3].ok && r[3].value === null, 'network failure - null');
    check(r[4].ok && r[4].value === null, 'broken JSON - null');
    check(r[5].ok && r[5].value === null && aborted.length === 1, '15 s timeout: request aborted, null');
    check(r[6].ok && r[6].value.length === 0 && r[7].value.length === 0 && noCall.length === 0, 'not a video id - no network');
  }));

  // The stubs themselves have the same shape as the live answers.
  var live = answer(ID);
  check(live.length === 68 && live.every(function (x) { return sameKeys(x, SB_ITEM_KEYS); }) &&
        live.every(function (x) { return x.segments.every(function (g) { return sameKeys(g, SB_SEG_KEYS); }); }),
        'stub 200: 68 objects with exactly videoID/segments, segments with exactly the 8 keys of the live answer');
  u.pending.push(Promise.all([response(200, live), response(404, '[]')]).then(function (rs) {
    return Promise.all([rs[0].text(), rs[1].text()]).then(function (bodies) {
      check(rs[0].status === 200 && rs[0].headers.get('content-type') === 'application/json; charset=utf-8' &&
            rs[0].headers.get('access-control-allow-origin') === '*', 'stub 200: content-type and ACAO as from the server');
      check(rs[1].status === 404 && bodies[1] === '[]' && bodies[1].length === 2 &&
            rs[1].headers.get('content-type') === 'application/json; charset=utf-8' &&
            rs[1].headers.get('access-control-allow-origin') === '*', 'stub 404: body [] (2 bytes), content-type and ACAO as from the server');
    });
  }));

  // The prefix is computed the same way as in node, on several ids.
  var many = ['dQw4w9WgXcQ', 'aaaaaaaaaaa', '-_-_-_-_-_-', '00000_00000'];
  var urls = [];
  var probe = worker(function (url) { urls.push(url); return response(404, '[]'); });
  u.pending.push(Promise.all(many.map(function (id) { return probe({ kind: 'sb-segments', videoId: id }); })).then(function () {
    var prefixes = urls.map(function (x) { return /skipSegments\/([0-9a-f]+)\?/.exec(x)[1]; });
    // Requests run in parallel, digest does not guarantee the answer order.
    check(JSON.stringify(prefixes.slice().sort()) === JSON.stringify(many.map(sha4).sort()), 'the prefix matches sha256 from node: ' + prefixes);
  }));
};

u.suites.adskip_content = function () {
  var src = u.read('content.js');
  var code = u.slice(src, '  // youtube.com and its subdomains (www, m)', '  var adSkip = (function () {');
  var api = u.run(code, { URL: URL }, '{ host: adYouTubeHost, id: adVideoIdOf, at: adSegmentAt, LEAD: AD_LEAD, TAIL: AD_TAIL, left: adLeftSeconds, SLACK: AD_LEFT_SLACK, MARKS: AD_LEFT_MARKS, autohidden: adLeftAutohidden }');

  check(api.host('www.youtube.com') && api.host('youtube.com') && api.host('m.youtube.com'), 'youtube.com and subdomains');
  check(!api.host('youtube.com.evil.test') && !api.host('notyoutube.com') && !api.host('www.youtube-nocookie.com'), 'look-alike hosts - no');
  check(api.id('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=10s') === 'dQw4w9WgXcQ', 'watch page: v=');
  check(api.id('https://www.youtube.com/embed/dQw4w9WgXcQ?autoplay=1') === 'dQw4w9WgXcQ', 'embed: /embed/ID');
  check(api.id('https://www.youtube.com/shorts/dQw4w9WgXcQ') === null, 'Shorts - no');
  check(api.id('https://www.youtube.com/') === null && api.id('https://www.youtube.com/results?search_query=x') === null, 'home and search - no');
  check(api.id('https://www.youtube.com/watch?v=short') === null, 'broken id - no');
  check(api.id('https://example.com/watch?v=dQw4w9WgXcQ') === null, 'another site - no');

  var segs = [{ start: 10, end: 40 }, { start: 100, end: 130 }];
  check(api.at(segs, 5, {}) === -1, 'before the segment - no');
  check(api.at(segs, 10 - api.LEAD + 0.01, {}) === 0, 'slightly before the start (tolerance ' + api.LEAD + ' s) - already the segment');
  check(api.at(segs, 25, {}) === 0, 'inside the segment');
  check(api.at(segs, 40 - api.TAIL + 0.01, {}) === -1, 'at the very end - no point jumping');
  check(api.at(segs, 110, {}) === 1, 'second segment');
  check(api.at(segs, 25, { 0: true }) === -1, 'an already skipped segment is not skipped again by itself');
  check(api.at(segs, 25, null) === 0, 'for the key (without done) - the skipped one too');
  check(api.at([], 25, {}) === -1 && api.at(null, 25, {}) === -1, 'no segments - no');

  // 1.18: the remaining ad time from the player label.
  var L = api.left;
  check(L('0:15') === 15 && L('1:05') === 65 && L('-0:15') === 15 && L('\u22120:15') === 15, 'remaining time: "0:15", "1:05", "-0:15"');
  check(L('1:02:03') === 3723, 'remaining time with hours: "1:02:03"');
  check(L('Ad · 0:15') === 15 && L('Реклама 1 из 2 · 0:15') === 15 && L('Anuncio (0:15)') === 15 && L('Reklama · 0:07') === 15 - 8,
        'remaining time inside text in any UI language');
  check(L('5') === null && L('Video will play after ad') === null && L('Пропустить через 5') === null,
        'a bare number (countdown to "Skip") and text without a time - not a remaining time');
  check(L('') === null && L(null) === null && L('0:75') === null && L('12:34:56:78') === null, 'empty and unreadable - not a remaining time');
  check(api.SLACK === 2, 'tolerance of matching the remaining ad time against the source - 2 s');

  // 1.18: the remaining time of a stitched (DAI) ad in player 11a45ffb and its autohide.
  var marks = api.MARKS.split(',').map(function (x) { return x.trim(); });
  check(marks.indexOf('.ytp-ad-duration-remaining') >= 0 && marks.indexOf('.ytp-ad-preview-container') >= 0,
        'remaining time: the two older elements in place: ' + api.MARKS);
  check(marks.indexOf('.ytp-ad-duration-remaining--clean-player') >= 0, 'remaining time: and the stitched-ad element (--clean-player)');
  function node(cls, display, parent) {
    var list = cls ? cls.split(' ') : [];
    return { classList: { contains: function (c) { return list.indexOf(c) >= 0; } }, style: { display: display || '' }, parentElement: parent || null };
  }
  var AH = api.autohidden;
  var dai = 'ytp-ad-duration-remaining--clean-player ytp-ad-duration-remaining-autohide';
  var p1 = node('html5-video-player ytp-autohide');
  var box = node('ytp-ad-player-overlay-layout__ad-info-container', '', node('ytp-ad-player-overlay-layout', '', node('video-ads', '', p1)));
  check(AH(node(dai, '', box), p1) === true, 'autohide: class on the remaining time, ytp-autohide on the player - read it');
  check(AH(node(dai, '', box), node('html5-video-player')) === false, 'no ytp-autohide on the player - not autohide');
  check(AH(node('ytp-ad-duration-remaining--clean-player', '', box), p1) === false, 'remaining time without the autohide class - no');
  check(AH(node(dai, 'none', box), p1) === false, 'display: none in the style of the element itself (its own hide()) - no');
  var hiddenBox = node('ytp-ad-player-overlay-layout__ad-info-container', 'none', node('video-ads', '', p1));
  check(AH(node(dai, '', hiddenBox), p1) === false, 'display: none in the style of an ancestor inside the player - no');
  check(AH(node(dai, '', node('x', '', null)), p1) === false, 'the element is not inside this player - no');
  check(AH(null, p1) === false && AH(node(dai, '', box), null) === false, 'no element or player - no');
};

u.suites.adskip_keymap = function () {
  var KM = u.run(u.read('keymap.js'), {}, 'SubtitleKeymap');
  var a = KM.action('adSkip');
  check(a && a.def === 'Alt+KeyQ' && a.scope === 'video', 'action adSkip: Alt+Q, scope video');
  check(KM.conflicts(KM.defaults()).length === 0, 'default keys without conflicts');
  var e = { code: 'KeyQ', key: 'й', altKey: true, ctrlKey: false, shiftKey: false, metaKey: false };
  check(KM.find(KM.defaults(), e, 'video') === 'adSkip', 'Alt+Q on a Russian layout - adSkip');
  check(KM.resolve({ adSkip: 'Alt+KeyK' }).adSkip === 'Alt+KeyK', 'reassignable like the rest');
  // AltGr is not Alt. On Windows AltGr arrives as Ctrl+Alt (German AltGr+Q = "@",
  // Polish AltGr+E = "ę"), on Linux as a separate key without altKey.
  check(KM.find(KM.defaults(), { code: 'KeyQ', key: '@', altKey: true, ctrlKey: true, shiftKey: false, metaKey: false }, 'video') === null,
        'AltGr+Q on a German layout (Ctrl+Alt, "@") - not ad skip');
  check(KM.find(KM.defaults(), { code: 'KeyQ', key: '@', altKey: false, ctrlKey: false, shiftKey: false, metaKey: false }, 'video') === null,
        'AltGr+Q on Linux (without altKey) - not ad skip');

  // 1.18: the user had already put Alt+Q on another video action in 1.17.
  // After the update their choice is intact, and the new action does not take the same key -
  // otherwise the popup would show a red "saved keys
  // conflict" on every open, and the hint in ⚙ and the welcome page would show Alt+Q twice.
  var mine = KM.resolve({ prevLine: 'Alt+KeyQ' });
  check(mine.prevLine === 'Alt+KeyQ', 'the user own Alt+Q from 1.17 is in place');
  check(mine.adSkip === '', 'the new action yields Alt+Q and stays without a key: ' + JSON.stringify(mine.adSkip));
  check(KM.conflicts(mine).length === 0, 'no conflict after the update: ' + JSON.stringify(KM.conflicts(mine)));
  check(KM.find(mine, e, 'video') === 'prevLine', 'Alt+Q calls the user action');
  var both = KM.resolve({ prevLine: 'Alt+KeyQ', adSkip: 'Alt+KeyK' });
  check(both.adSkip === 'Alt+KeyK' && both.prevLine === 'Alt+KeyQ', 'adSkip reassigned by hand is not touched');
  check(KM.resolve({ pageSave: 'Alt+KeyQ' }).adSkip === 'Alt+KeyQ', 'another scope (page) - no conflict, Alt+Q stays with adSkip');
  check(KM.resolve({ mode: 'Alt+KeyR', replay: 'Alt+KeyQ' }).adSkip === '' &&
        KM.resolve({ mode: 'Alt+KeyR', replay: 'Alt+KeyQ' }).replay === 'Alt+KeyQ', 'and with several own keys');
};

u.suites.adskip_manifest = function () {
  var now = JSON.parse(u.read('manifest.json'));
  var old;
  try {
    old = JSON.parse(require('fs').readFileSync(path.join(__dirname, 'fixtures', 'manifest-1.17.0.json'), 'utf8'));
  } catch (e) {
    check(false, 'manifest.json 1.17.0 fixture not readable: ' + e.message);
    return;
  }
  // 1.21: "Typing translation" - three new content scripts after content.js, in the same entry
  // (<all_urls>, all_frames): no more permissions or matches.
  var TYPING_JS = ['typing-core.js', 'typing-write.js', 'typing.js'];
  var EARLY_JS = ['typing-early.js'];   // 1.21: a separate document_start entry, also <all_urls>
  var scripts = now.content_scripts && now.content_scripts[0] && now.content_scripts[0].js;
  check(JSON.stringify((scripts || []).slice(-3)) === JSON.stringify(TYPING_JS),
    'manifest 1.21: typing-core/typing-write/typing.js at the end of the content script list: ' + JSON.stringify(scripts));
  function strip(v) {
    return JSON.parse(JSON.stringify(v || null), function (k, x) {
      // the typing-early.js entry (its js is empty after cleaning) - removed too
      return Array.isArray(x) ? x.filter(function (f) { return TYPING_JS.concat(EARLY_JS).indexOf(f) === -1 && !(f && Array.isArray(f.js) && !f.js.length); }) : x;
    });
  }
  function same(key) {
    var a = key === 'content_scripts' ? strip(now[key]) : now[key];
    return JSON.stringify(a) === JSON.stringify(old[key]);
  }
  // 1.20: the only new permission is contextMenus (the "Translate page" item):
  // Chrome shows no warning for it, an update does not disable the extension.
  check(JSON.stringify(now.permissions) === JSON.stringify(old.permissions.concat(['contextMenus'])),
    'manifest: permissions as in 1.17.0 plus only contextMenus: ' + JSON.stringify(now.permissions));
  ['host_permissions', 'optional_permissions', 'optional_host_permissions',
   'web_accessible_resources', 'content_scripts', 'minimum_chrome_version'].forEach(function (k) {
    check(same(k), 'manifest: ' + k + ' as in 1.17.0' + (k === 'content_scripts' ? ' (except typing-*.js of 1.21)' : ''));
  });
  var keys = Object.keys(now).filter(function (k) { return k !== 'version' && k !== 'permissions'; });
  check(keys.every(same) && Object.keys(old).length === Object.keys(now).length, 'manifest: apart from the version (and contextMenus, typing-*.js) nothing changed');
};

// 1.18: ad-skip labels in
// all eight UI languages - popup, "Hotkeys", player notes,
// the key hint in ⚙. Hyphen only, no U+2013 / U+2014.
var AD_LANGS = ['en', 'uk', 'ru', 'es', 'de', 'pt', 'pl', 'cs'];

function popupBlock(src, lang) {
  var at = src.indexOf('var S_' + lang.toUpperCase() + ' = {');
  return at === -1 ? '' : src.slice(at, src.indexOf('\n};', at));
}

function quoted(block, key) {
  var m = new RegExp('\\b' + key + ": '([^']*)'").exec(block);
  return m ? m[1] : null;
}

u.suites.adskip_texts = function () {
  var popup = u.read('popup.js');
  var content = u.read('content.js');
  var welcome = u.read('welcome.js');
  var want = {
    ru: { label: 'Пропуск рекламы в роликах', note: 'Реклама и её блоки на YouTube, вставки по отметкам зрителей. Данные SponsorBlock',
          act: 'Пропустить рекламу', skipped: 'Вставка пропущена', undo: 'Вернуть', none: 'Здесь вставка не отмечена' },
    en: { label: 'Skip ads in videos', note: 'YouTube ads and ad blocks, sponsor parts marked by viewers. Data: SponsorBlock',
          act: 'Skip ad', skipped: 'Segment skipped', undo: 'Undo', none: 'No segment marked here' }
  };
  function str(key, lang) {
    var m = new RegExp('    ' + key + ': \\{([^\\n]*)\\},\\n').exec(content);
    var v = m && new RegExp('\\b' + lang + ": '([^']*)'").exec(m[1]);
    return v ? v[1] : null;
  }
  AD_LANGS.forEach(function (lang) {
    var b = popupBlock(popup, lang);
    var keysAt = b.indexOf('adSkip:');
    var got = {
      label: quoted(b, 'adLabel'), note: quoted(b, 'adNote'), act: keysAt === -1 ? null : quoted(b.slice(keysAt - 1), 'adSkip'),
      skipped: str('adSkipped', lang), undo: str('adUndo', lang), none: str('adNone', lang),
      legend: str('hkShort_adSkip', lang), welcome: quoted(popupBlock(welcome, lang), 'adSkip')
    };
    var all = Object.keys(got).map(function (k) { return got[k] || ''; }).join('|');
    check(Object.keys(got).every(function (k) { return !!got[k]; }), lang + ': all ad-skip labels in place: ' + JSON.stringify(got));
    check(!/[–—]/.test(all), lang + ': hyphen only, no U+2013 / U+2014');
    check(got.note && got.note.length <= 80 && /SponsorBlock$/.test(got.note),
          lang + ': hint <= 80 characters and ends with the word SponsorBlock (' + (got.note || '').length + ')');
    check(got.legend === (got.act || '').toLowerCase() || (lang === 'de' && got.legend === got.act),
          lang + ': the key hint in ⚙ - the same action: ' + got.legend + ' / ' + got.act);
    check(got.welcome && got.welcome.toLowerCase().indexOf((got.act || '-').toLowerCase()) === 0,
          lang + ': the welcome page names the action the same way: ' + got.welcome);
    check(!/youtube/i.test(got.label || ''), lang + ': the row label without "YouTube" (ads in videos, not a page blocker): ' + got.label);
    if (want[lang]) {
      Object.keys(want[lang]).forEach(function (k) {
        check(got[k] === want[lang][k], lang + ': ' + k + ' = «' + want[lang][k] + '»: ' + got[k]);
      });
    }
  });
};

// 1.18: the first-version labels that the new wording replaced must not come back. Case-insensitive
// search (also for Cyrillic) over all files of the public tree,
// except this file.
var AD_OLD_TEXTS = [
  'Пропуск рекламы на YouTube',
  'Skip ads on YouTube',
  'Пропуск реклами на YouTube',
  'Saltar anuncios en YouTube',
  'Werbung auf YouTube überspringen',
  'Pular anúncios no YouTube',
  'Pomijanie reklam na YouTube',
  'Přeskakování reklam na YouTube',
  '(данные SponsorBlock)',
  '(SponsorBlock data)',
  '(дані SponsorBlock)',
  '(datos de SponsorBlock)',
  '(Daten: SponsorBlock)',
  '(dados do SponsorBlock)',
  '(dane SponsorBlock)',
  '(data SponsorBlock)',
  'Пропущена реклама',
  'Ad skipped',
  'Рекламу пропущено',
  'Anuncio saltado',
  'Werbung übersprungen',
  'Anúncio pulado',
  'Pominięto reklamę',
  'Reklama přeskočena',
  'Здесь реклама не отмечена',
  'No ad is marked here',
  'Тут реклами не позначено',
  'Aquí no hay ningún anuncio marcado',
  'Hier ist keine Werbung markiert',
  'Nenhum anúncio marcado aqui',
  'Tu nie oznaczono reklamy',
  'Tady není označená žádná reklama',
  'Пропустить рекламу на YouTube',
  'Skip the ad on YouTube',
  'Пропустити рекламу на YouTube',
  'Saltar el anuncio en YouTube',
  'Pular o anúncio no YouTube',
  'Pomiń reklamę na YouTube',
  'Přeskočit reklamu na YouTube',
  'Пропускает рекламу YouTube и вставки авторов',
  'Skips YouTube ads and sponsor segments',
  'Пропускає рекламу YouTube і вставки авторів',
  'Salta anuncios de YouTube y patrocinios',
  'Überspringt YouTube-Werbung und Sponsorteile',
  'Pula anúncios do YouTube e patrocínios',
  'Pomija reklamy YouTube i wstawki autorów',
  'Přeskakuje reklamy YouTube a vložky autorů'
];

u.suites.adskip_old_texts = function () {
  var fs = require('fs');
  var files = [];
  (function walk(rel) {
    fs.readdirSync(path.join(u.BASE, rel)).forEach(function (n) {
      var r = rel ? rel + '/' + n : n;
      if (/^(\.git|node_modules|dist)$/.test(n)) return;
      if (fs.statSync(path.join(u.BASE, r)).isDirectory()) walk(r); else files.push(r);
    });
  })('');
  var hits = [];
  files.forEach(function (f) {
    if (/^test\/unit_adskip\.js$|\.(png|jpe?g|ico|zip|woff2?)$/.test(f)) return;
    var text;
    try { text = fs.readFileSync(path.join(u.BASE, f), 'utf8').toLowerCase(); } catch (e) { return; }
    AD_OLD_TEXTS.forEach(function (old) { if (text.indexOf(old.toLowerCase()) !== -1) hits.push(f + ': ' + old); });
  });
  check(hits.length === 0, 'first-version labels (' + AD_OLD_TEXTS.length + ') nowhere in the public tree: ' + JSON.stringify(hits));
  // The README and store-listing checks of the private repo are not part of the public tree.
};

if (require.main === module) u.main(['adskip_bg', 'adskip_content', 'adskip_keymap', 'adskip_manifest', 'adskip_texts', 'adskip_old_texts']);
