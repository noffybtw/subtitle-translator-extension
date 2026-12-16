// 1.19: a cue from the shadow tree of the BBC iPlayer player. Cue lines
// (elementText / readSubtitleElement: <br>, blocks, span[breakafter], depth) and
// the search for div[aria-live] in smp-subtitles through open shadow roots
// (findShadowSubtitleElement). The code is cut out of the real content.js and
// run on a small fake DOM: getComputedStyle knows only display.
'use strict';

var u = require('./unit.js');
var check = u.check;

/* ---- fake DOM ---- */

var BLOCK = { DIV: 1, P: 1 };

function text(s) { return { nodeType: 3, nodeValue: s, parentNode: null }; }

function el(tag, attrs, kids) {
  var n = {
    nodeType: 1, tagName: tag.toUpperCase(), attrs: attrs || {}, childNodes: [], children: [],
    parentNode: null, shadowRoot: null, display: null, visits: 0,
    hasAttribute: function (a) { return Object.prototype.hasOwnProperty.call(this.attrs, a); },
    getRootNode: function () { var x = this; while (x.parentNode) x = x.parentNode; return x; },
    querySelectorAll: function (sel) { return qsa(this, sel); },
    // Like the real closest: only its own tree, it does not cross a shadow boundary.
    closest: function (sel) {
      for (var x = this; x && x.nodeType === 1; x = x.parentNode) if (matches(x, sel)) return x;
      return null;
    }
  };
  (kids || []).forEach(function (k) { append(n, k); });
  return n;
}

// Count of native queries per selector: "a normal page - the same calls as before".
var QSA = {};

function matches(x, sel) {
  if (sel === '*') return true;
  if (sel === 'div[aria-live]') return x.tagName === 'DIV' && x.hasAttribute('aria-live');
  if (/^[a-z-]+$/.test(sel)) return x.tagName === sel.toUpperCase();
  throw new Error('selector not supported by the test stand: ' + sel);
}

// querySelectorAll: descendants in its own tree, in document order, does not enter shadows.
function qsa(scope, sel) {
  QSA[sel] = (QSA[sel] || 0) + 1;
  var out = [];
  (function walk(n) {
    for (var i = 0; i < n.children.length; i++) {
      if (matches(n.children[i], sel)) out.push(n.children[i]);
      walk(n.children[i]);
    }
  })(scope);
  return out;
}

function append(parent, kid) {
  kid.parentNode = parent;
  parent.childNodes.push(kid);
  if (kid.nodeType === 1) parent.children.push(kid);
}

// Open root: host.shadowRoot is visible. Closed: visible only from inside.
function shadow(host, kids, closed) {
  var sr = { nodeType: 11, host: host, childNodes: [], children: [], parentNode: null,
    querySelector: function (sel) {
      if (sel !== 'div[aria-live]') throw new Error('selector not supported by the test stand: ' + sel);
      var stack = this.children.slice();
      while (stack.length) {
        var x = stack.shift();
        if (x.tagName === 'DIV' && x.hasAttribute('aria-live')) return x;
        stack = x.children.concat(stack);
      }
      return null;
    },
    querySelectorAll: function (sel) { return qsa(this, sel); },
    getRootNode: function () { return this; } };
  (kids || []).forEach(function (k) { append(sr, k); });
  if (!closed) host.shadowRoot = sr;
  return sr;
}

// players: 0 - no BBC player; 1 - there is one; player - the element itself (isConnected is visible on it).
var DOC = { nodeType: 9, players: 0, queries: 0, player: null,
  querySelector: function (sel) {
    this.queries++;
    return sel === 'smp-toucan-player' && this.players ? (this.player || {}) : null;
  } };

// Our own clock and page URL: the lifetime of the hasShadowPlayer answer is checked without waiting.
var CLOCK = { t: 1000000 };
var LOC = { href: 'https://www.example.com/watch' };

function api(cap) {
  var src = u.read('content.js');
  var code = [
    u.slice(src, '  function cleanCueText(raw) {', '  function isSubtitleTrack(t) {'),
    u.slice(src, '  function flattenText(text) {', '  var SENTENCE_TAIL'),
    u.slice(src, '  var NEWLINE = String.fromCharCode(10);', '  // For known selectors it is enough that the center falls inside the frame'),
    u.slice(src, '  function playerScope(video) {', '  var DOM_SUBTITLE_QUERY'),
    u.slice(src, '  /* --- subtitles in open shadow trees', '  function findDomSubtitleElement(video) {')
  ].join('\n');
  return u.run(code, {
    HTML_ENTITIES: {},
    CONFIG: { shadowSubtitleCap: cap || 2500, shadowWalkCap: 6000, shadowPlayerTtlMs: 2000 },
    document: DOC,
    location: LOC,
    Date: { now: function () { return CLOCK.t; } },
    getComputedStyle: function (n) {
      return { display: n.display || (BLOCK[n.tagName] ? 'block' : (n.tagName === 'BR' ? 'inline' : 'inline')) };
    }
  }, '{ read: readSubtitleElement, text: elementText, find: findShadowSubtitleElement,' +
     ' host: shadowHostOf, contains: composedContains, player: hasShadowPlayer }');
}

// A cue in the imsc.js renderHTML form: root div > region > body > div > p > lines.
function imscCue(pKids) {
  return el('div', {}, [el('div', {}, [el('div', {}, [el('div', {}, [el('p', {}, pKids)])])])]);
}

// smp-toucan-player > (shadow) smp-video-layout > (shadow) div > video + smp-subtitles > (shadow) div[aria-live]
function bbcPlayer(opts) {
  opts = opts || {};
  var container = el('div', { 'aria-live': 'polite' });
  var subs = el('smp-subtitles');
  shadow(subs, [el('style'), container], opts.closedSubs);
  var video = el('video');
  var outer = el('div', { class: 'video_layout_outer_container' }, [video, subs]);
  var layout = el('smp-video-layout');
  shadow(layout, [el('style'), outer]);
  var toucan = el('smp-toucan-player');
  shadow(toucan, [el('style'), layout]);
  var body = el('body', {}, [el('div', { id: 'holder' }, [toucan])]);
  return { body: body, toucan: toucan, video: video, container: container, subs: subs };
}

u.suites.shadow = function () {
  var a = api();

  // Lines
  var p = bbcPlayer();
  p.container.childNodes = []; p.container.children = [];
  append(p.container, imscCue([
    el('span', { breakafter: '' }, [text('Nobody expected the committee')]),
    el('span', {}, [text('to reach a verdict so quickly.')])
  ]));
  check(a.read(p.container) === 'Nobody expected the committee\nto reach a verdict so quickly.',
        'span[breakafter] - a line break, the words did not stick together: ' + JSON.stringify(a.read(p.container)));

  var q = bbcPlayer();
  append(q.container, imscCue([
    el('span', {}, [text('The weather was stubborn')]), el('br'), el('span', {}, [text('all week long.')])
  ]));
  check(a.read(q.container) === 'The weather was stubborn\nall week long.', '<br> - a line break');

  // Two areas (imsc regions) - two lines.
  var r = bbcPlayer();
  append(r.container, el('div', {}, [
    el('div', {}, [el('p', {}, [el('span', {}, [text('Top region line')])])]),
    el('div', {}, [el('p', {}, [el('span', {}, [text('Bottom region line')])])])
  ]));
  check(a.read(r.container) === 'Top region line\nBottom region line', 'blocks (regions, p) - separate lines');

  // Text at the eighth level (imsc with multiRowAlign: span inline-block > span > span).
  function deepCue() {
    var ib = el('span', {}, [el('span', {}, [el('span', {}, [text('Everyone was relieved.')])])]);
    ib.display = 'inline-block';
    return imscCue([ib]);
  }
  var s = bbcPlayer();
  append(s.container, deepCue());
  check(a.read(s.container) === 'Everyone was relieved.', 'deeply nested text in a shadow tree is read');
  var light = el('div', {}, [deepCue()]);
  el('body', {}, [light]);
  check(a.read(light) === '', 'in the normal DOM the old depth limit (6) did not change');

  var e = bbcPlayer();
  check(a.read(e.container) === '', 'empty container - empty cue');
  append(e.container, imscCue([el('span', {}, [text('   ')])]));
  check(a.read(e.container) === '', 'container of spaces - empty cue');

  // Search
  DOC.players = 1;
  var b = bbcPlayer();
  check(a.find(b.video) === b.container, 'from <video> in a shadow: div[aria-live] from the open smp-subtitles root');
  check(a.host(b.video) === b.toucan.shadowRoot.children[1] && a.contains(b.toucan, b.video) && !a.contains(b.subs, b.video),
        'shadowHostOf and composedContains across shadow boundaries');

  var c = bbcPlayer({ closedSubs: true });
  check(a.find(c.video) === null, 'a closed smp-subtitles root is not touched');

  // Our own host (its root is closed, and the tag is skipped as well).
  var o = bbcPlayer();
  var outer = o.subs.parentNode;
  outer.children.splice(outer.children.indexOf(o.subs), 1);
  var ours = el('subtitle-translator-overlay', {}, [o.subs]);
  outer.children.push(ours);
  check(a.find(o.video) === null, 'our overlay host is not entered');

  // Another site with video in a shadow (not BBC): the old node-by-node walk with a cap,
  // no native smp-subtitles queries.
  DOC.players = 0;
  CLOCK.t += 5000;   // the "player exists" answer from earlier checks is stale
  function foreignPlayer() {
    var container = el('div', { 'aria-live': 'polite' });
    var subs = el('smp-subtitles');
    shadow(subs, [container]);
    var video = el('video');
    var xp = el('x-player');
    shadow(xp, [el('div', {}, [video, subs])]);
    el('body', {}, [xp]);
    return { video: video, container: container };
  }
  var small = api(3);
  check(small.find(foreignPlayer().video) === null, 'node cap: the walk on another site stops');
  QSA = {};
  var fp = foreignPlayer();
  check(a.find(fp.video) === fp.container && !QSA['smp-subtitles'] && !QSA['*'],
        'another site with video in a shadow: the old walk, no new queries ' + JSON.stringify(QSA));

  // A normal page: the video is not in a shadow, no BBC player - null at once, no walk.
  var v = el('video');
  var wrap = el('div', {}, [v]);
  el('body', {}, [el('div', {}, [wrap])]);
  var visited = 0;
  Object.defineProperty(wrap, 'children', { get: function () { visited++; return [v]; } });
  CLOCK.t += 5000;
  DOC.queries = 0; QSA = {};
  check(a.find(v) === null && visited === 0 && DOC.queries === 1 && Object.keys(QSA).length === 0,
        'no shadow and no smp-toucan-player - one querySelector, no walk (' + visited + ', ' +
        DOC.queries + ', ' + JSON.stringify(QSA) + ')');

  // Ten polls within a second on a page without a BBC player - one query to the document
  // (ten before the fix). Every pollTick, healDom and scan() asked again.
  CLOCK.t += 5000;
  DOC.queries = 0;
  for (var k = 0; k < 10; k++) { a.find(v); a.player(); CLOCK.t += 100; }
  check(DOC.queries === 1, '10 polls in 1 s without a BBC player - queries to the document: ' + DOC.queries);

  // A BBC player appeared 3 s after start - found no later than 2-3 s after that.
  CLOCK.t += 5000;
  var t0 = CLOCK.t, seenAt = -1;
  for (var tick = 0; tick <= 120 && seenAt < 0; tick++) {
    CLOCK.t = t0 + tick * 100;
    if (CLOCK.t - t0 >= 3000) DOC.players = 1;
    if (a.player()) seenAt = CLOCK.t - t0;
  }
  check(seenAt >= 3000 && seenAt <= 5000, 'a late BBC player (after 3 s) noticed after ' + (seenAt - 3000) + ' ms');

  // Navigation without reload: a "yes" from the previous URL is not kept.
  DOC.players = 1; CLOCK.t += 5000; a.player();
  DOC.players = 0; LOC.href = 'https://www.example.com/other';
  check(a.player() === false, 'a URL change resets the cached "player exists"');
  // The player was removed from the page: a detached element is also a reason to ask again.
  DOC.players = 1; DOC.player = { isConnected: true }; CLOCK.t += 5000; a.player();
  DOC.player.isConnected = false; DOC.players = 0;
  check(a.player() === false, 'the player is detached from the document - cache reset');
  DOC.player = null;

  // The BBC control bar is larger than the node cap, smp-subtitles is the last child of
  // the smp-video-layout root. Every control has its own small open root.
  function controls(n) {
    var bar = el('div', { class: 'video_layout_container' });
    for (var ci = 0; ci < n; ci++) {
      var btn = el('smp-button');
      shadow(btn, [el('style'), el('button', {}, [el('span')])]);
      append(bar, btn);
    }
    return bar;
  }
  function bigPlayer(deeper) {
    var container = el('div', { 'aria-live': 'polite' });
    var subs = el('smp-subtitles');
    shadow(subs, [el('style'), container]);
    var video = el('video');
    var last = subs;
    if (deeper) {
      // One level deeper: a wrapper with its own root around smp-subtitles.
      last = el('smp-subtitles-frame');
      shadow(last, [el('style'), subs]);
    }
    var layout = el('smp-video-layout');
    shadow(layout, [el('style'), el('div', { class: 'video_layout_outer_container' }, [video]), controls(3000), last]);
    var toucan = el('smp-toucan-player');
    shadow(toucan, [el('style'), layout]);
    el('body', {}, [el('div', { id: 'holder' }, [toucan])]);
    return { video: video, container: container };
  }
  DOC.players = 1; CLOCK.t += 5000;
  var big = bigPlayer(false);
  check(a.find(big.video) === big.container, '3000 controls before smp-subtitles - container found');
  var deep = bigPlayer(true);
  check(a.find(deep.video) === deep.container, 'smp-subtitles one level deeper, behind 3000 controls - found');
  var shallowDeep = bbcPlayer();
  var outer2 = shallowDeep.subs.parentNode;
  outer2.children.splice(outer2.children.indexOf(shallowDeep.subs), 1);
  var frame = el('smp-subtitles-frame');
  shadow(frame, [shallowDeep.subs]);
  append(outer2, frame);
  check(a.find(shallowDeep.video) === shallowDeep.container, 'smp-subtitles one level deeper (without a big bar) - found');
  // document.querySelector does not see the player (for example the player itself is in another root or
  // named differently), but the outermost host above the video is an smp-* element: the BBC path.
  DOC.players = 0; CLOCK.t += 5000;
  var lone = bigPlayer(false);
  check(a.find(lone.video) === lone.container, 'an smp-* host above without smp-toucan-player in the document - found');
};

if (require.main === module) u.main(['shadow']);
