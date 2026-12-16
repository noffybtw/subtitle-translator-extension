// Subtitle Translator - "Typing translation": pure functions. No DOM writes and no chrome.* here:
// whether a field is allowed, whether it is a "message field", the mask for protected text, style mirroring
// ("translates the way you write"), the chat key and its hash, "already in the target language", text
// normalization for comparisons. Writing into the field is typing-write.js, the controller and the line are typing.js.
//
// One file for two users: the content script sees it as self.SubtitleTyping.core (the manifest loads
// it before the other two), unit tests through require or vm (module.exports).
//
// The translation engine comes in as a function translate(string) -> Promise<string>: Chrome
// Translator and DeepL are the caller's business. Here we only decide what to hand it and how,
// and what to do with the answer.

(function (root) {
  'use strict';

  if (root.SubtitleTyping && root.SubtitleTyping.core) return;

  /* ------------------------------------------------------------ helpers */

  function lower(s) { return String(s == null ? '' : s).toLowerCase(); }

  function attr(el, name) {
    try {
      var v = el.getAttribute && el.getAttribute(name);
      return v == null ? '' : String(v);
    } catch (e) { return ''; }
  }

  // Parent that crosses the shadow DOM boundary: a shadow root has parentElement = null,
  // but getRootNode().host is the element it lives in.
  function parentOf(n) {
    if (!n) return null;
    if (n.parentElement) return n.parentElement;
    try {
      var r = n.getRootNode && n.getRootNode();
      if (r && r !== n && r.host) return r.host;
    } catch (e) {}
    return null;
  }

  function hasClass(n, cls) {
    if (n.classList && typeof n.classList.contains === 'function') return n.classList.contains(cls);
    var c = n.className;
    if (c && typeof c === 'object') c = c.baseVal;      // SVG
    return (' ' + String(c || '').replace(/\s+/g, ' ') + ' ').indexOf(' ' + cls + ' ') !== -1;
  }

  function baseLang(l) { return lower(l).trim().split(/[-_]/)[0]; }

  var LETTER = /\p{L}/u;
  var CASED_LOWER = /\p{Ll}/u;
  var CASED_UPPER = /[\p{Lu}\p{Lt}]/u;

  /* ------------------------------------------------------------ fieldKind */

  var CODE_EDITORS = ['CodeMirror', 'cm-editor', 'monaco-editor', 'ace_editor'];
  var BAD_TYPES_OK = { '': 1, text: 1 };    // only text is allowed for input
  var BAD_ROLES = { searchbox: 1, combobox: 1 };
  var BAD_INPUTMODES = { numeric: 1, decimal: 1, tel: 1, email: 1, url: 1, search: 1 };
  // autocomplete: payment, address and account data. The value is a word list
  // ("section-x shipping street-address"); any of them forbids.
  var BAD_AUTOCOMPLETE = /^(cc-.*|.*address.*|postal-code|country.*|name|given-name|family-name|additional-name|honorific-.*|tel.*|email|username|.*password|one-time-code|organization.*|bday.*)$/;
  var NAME_HINT = /search|поиск|find|query|login|user|pass|card|cvv|cvc|iban|e-?mail|phone|zip|postal|otp|coupon|promo/i;

  // Document host without www. (the sitesOff key, as in hostOf). about:blank and srcdoc frames
  // have an empty hostname (that is how Google Docs takes input): then the parent host from ancestorOrigins,
  // otherwise the inherited document.domain. '' - host unknown.
  function docHost(doc) {
    if (!doc) return '';
    var loc = doc.location;
    var h = loc && loc.hostname;
    if (h) return cleanHost(h);
    try {
      var ao = loc && loc.ancestorOrigins;
      if (ao && ao.length && ao[0]) {
        h = hostOf(String(ao[0]));
        if (h) return h;
      }
    } catch (e) {}
    try { if (doc.domain) return cleanHost(doc.domain); } catch (e) {}
    return '';
  }

  // Whether text in this field may be translated with the key. el is a real element or an object with the same
  // properties (in tests). opts.host - host name if the field is in an iframe with another document.
  // -> { ok: true, kind: 'textarea'|'input'|'editable', multiline } | { ok: false, reason }
  function fieldKind(el, opts) {
    if (!el || typeof el !== 'object') return { ok: false, reason: 'no-element' };
    var doc = el.ownerDocument || null;
    var host = lower((opts && opts.host) || docHost(doc));
    var n, depth;

    // Ancestors (across the shadow DOM boundary): our own elements and code editors.
    for (n = el, depth = 0; n && depth < 200; n = parentOf(n), depth++) {
      if (/^SUBTITLE-TRANSLATOR/i.test(String(n.tagName || ''))) return { ok: false, reason: 'own' };
    }
    // an unknown host may turn out to be a Docs frame - do not risk it
    if (host === 'docs.google.com' || !host) return { ok: false, reason: 'docs' };
    if (doc && doc.designMode === 'on') return { ok: false, reason: 'design-mode' };
    for (n = el, depth = 0; n && depth < 200; n = parentOf(n), depth++) {
      for (var i = 0; i < CODE_EDITORS.length; i++) {
        if (hasClass(n, CODE_EDITORS[i])) return { ok: false, reason: 'code-editor' };
      }
    }

    var tag = String(el.tagName || '').toUpperCase();
    var kind;
    if (tag === 'TEXTAREA') kind = 'textarea';
    else if (tag === 'INPUT') kind = 'input';
    else if (el.isContentEditable === true) kind = 'editable';
    else return { ok: false, reason: 'not-editable' };

    if (el.disabled || lower(attr(el, 'aria-disabled')) === 'true') return { ok: false, reason: 'disabled' };
    if (el.readOnly || lower(attr(el, 'aria-readonly')) === 'true') return { ok: false, reason: 'readonly' };

    if (kind === 'input') {
      var type = lower(typeof el.type === 'string' ? el.type : attr(el, 'type'));
      if (!BAD_TYPES_OK[type]) return { ok: false, reason: 'type' };
    }
    if (BAD_ROLES[lower(attr(el, 'role'))]) return { ok: false, reason: 'role' };
    // input only: multi-line chat composers set aria-autocomplete="list" for
    // @mention suggestions; searches in textarea/contenteditable are cut off by role above
    var aa = kind === 'input' ? lower(attr(el, 'aria-autocomplete')) : '';
    if (aa && aa !== 'none') return { ok: false, reason: 'aria-autocomplete' };
    if (BAD_INPUTMODES[lower(attr(el, 'inputmode') || el.inputMode)]) return { ok: false, reason: 'inputmode' };
    var ac = lower(attr(el, 'autocomplete') || el.autocomplete).split(/\s+/);
    for (var j = 0; j < ac.length; j++) {
      if (ac[j] && BAD_AUTOCOMPLETE.test(ac[j])) return { ok: false, reason: 'autocomplete' };
    }
    if (kind === 'input') {
      var hay = [el.name, el.id, el.placeholder, attr(el, 'aria-label')].join(' ');
      if (NAME_HINT.test(hay)) return { ok: false, reason: 'name-hint' };
    }
    return { ok: true, kind: kind, multiline: kind !== 'input' };
  }

  var TALL_PX = 200;

  // "Message field" for auto mode: multi-line, passed fieldKind, no taller than ~200 px.
  // show - show the line with the translation; intercept - also intercept Enter (in a tall
  // editor, a letter or a note, Enter keeps its own meaning).
  function messageLike(el, opts) {
    var k = fieldKind(el, opts);
    if (!k.ok) return { show: false, intercept: false, reason: k.reason };
    if (!k.multiline) return { show: false, intercept: false, kind: k.kind, reason: 'single-line' };
    var h = opts && opts.height != null ? opts.height : NaN;
    if (!(h >= 0)) {
      try { h = el.getBoundingClientRect().height; } catch (e) { h = NaN; }
    }
    if (!(h > 0)) return { show: false, intercept: false, kind: k.kind, reason: 'hidden' };
    if (h > TALL_PX) return { show: true, intercept: false, kind: k.kind, reason: 'tall' };
    return { show: true, intercept: true, kind: k.kind, reason: 'ok' };
  }

  /* ------------------------------------------------------------ mask */

  // What is not translated: code blocks and code, links, e-mail, @mentions, #tags, emoji, smileys,
  // numbers. One pass, left to right: for matches at the same position the earlier
  // alternative wins. A placeholder is ph(n); placeholder brackets in the text are protected too, so that
  // unmask(mask(x)) returns x byte for byte for any x.
  var OPEN = '\u27E6', CLOSE = '\u27E7';
  function ph(n) { return OPEN + n + CLOSE; }
  var PH_RE = /\u27E6(\d+)\u27E7/g;

  var MASK_PARTS = [
    ['code', /```[\s\S]*?```/u],
    ['code', /`[^`\n]+`/u],
    // case without the i flag: scheme and www. in any case, the domain all lower or all upper case
    ['url', /(?:[hH][tT][tT][pP][sS]?:\/\/|[wW]{3}\.)[^\s<>"«»]+/u],
    ['url', /(?<![\p{L}\p{N}_@.\-])(?:[\p{L}\p{N}\-]+\.)+(?:com|org|net|io|me|ru|ua|by|kz|app|dev|gg|tv|ly|be|COM|ORG|NET|IO|ME|RU|UA|BY|KZ|APP|DEV|GG|TV|LY|BE)(?![\p{L}\p{N}_\-])(?:\/[^\s<>"«»]*)?/u],
    ['email', /(?<![\p{L}\p{N}._%+\-])[\p{L}\p{N}._%+\-]+@[\p{L}\p{N}\-]+(?:\.[\p{L}\p{N}\-]+)+/u],
    ['mention', /(?<![\p{L}\p{N}_])@[\p{L}\p{N}_]+(?:\.[\p{L}\p{N}_]+)*/u],
    ['tag', /(?<![\p{L}\p{N}_&\/])#[\p{L}\p{N}_]+/u],
    // flag, keycap, ZWJ sequence with skin tone and presentation selector
    ['emoji', /\p{Regional_Indicator}{2}|[#*0-9]\uFE0F?\u20E3|\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?(?:\u200D\p{Extended_Pictographic}(?:\uFE0F|\p{Emoji_Modifier})?)*[\u{E0020}-\u{E007F}]*/u],
    // :) ;) :-( :D :P xD <3 ^_^ and runs of up to three brackets; "ok)" and "ok))" separately, when the tail is cut.
    // Lowercase :p only when not glued to a word ("see:p" is not a smiley)
    ['emoticon', /[:;=][\-^']?[)(DP]+(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])[:;=][\-^']?p+(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])[xXхХ][Dd]+(?![\p{L}\p{N}])|<3|\^_\^|\){3,}|\({3,}/u],
    ['number', /(?<![\p{L}\p{N}_])\p{Nd}+(?:[.,:\/\-\u2013]\p{Nd}+)*(?![\p{L}\p{N}_]|[.,:\/\-\u2013]\p{N})/u],
    ['literal', /[\u27E6\u27E7]/u]
  ];
  var MASK_RE = new RegExp(MASK_PARTS.map(function (p, i) { return '(?<m' + i + '>' + p[1].source + ')'; }).join('|'), 'gu');

  // Trailing punctuation does not belong to a link: "see https://a.b/c." and "(https://a.b/c)".
  function trimUrl(raw) {
    var tail = '';
    for (;;) {
      var last = raw.slice(-1);
      if (!last) break;
      var cut = /[.,;:!?…»'"\u201d\u2019]/.test(last);
      if (!cut && (last === ')' || last === ']' || last === '}')) {
        var open = last === ')' ? '(' : last === ']' ? '[' : '{';
        cut = raw.split(last).length > raw.split(open).length;
      }
      if (!cut) break;
      tail = last + tail;
      raw = raw.slice(0, -1);
    }
    return [raw, tail];
  }

  // -> { text: text with placeholders, items: [{ ph, raw, type }] }
  function mask(text) {
    text = String(text == null ? '' : text);
    var items = [];
    var out = text.replace(MASK_RE, function () {
      var g = arguments[arguments.length - 1];
      var raw = arguments[0], type = '', i;
      for (i = 0; i < MASK_PARTS.length; i++) {
        if (g['m' + i] !== undefined) { type = MASK_PARTS[i][0]; break; }
      }
      var tail = '';
      if (type === 'url') { var t = trimUrl(raw); raw = t[0]; tail = t[1]; }
      var item = { ph: ph(items.length), raw: raw, type: type };
      items.push(item);
      return item.ph + tail;
    });
    return { text: out, items: items };
  }

  function unmask(text, items) {
    return String(text).replace(PH_RE, function (m, n) {
      var it = items[+n];
      return it && it.ph === m ? it.raw : m;
    });
  }

  // Each placeholder from items appears in the text exactly once and there are no foreign ones: the translator may eat
  // a placeholder, duplicate it or invent its own. Order does not matter.
  function checkPlaceholders(text, items) {
    var want = {}, i;
    for (i = 0; i < items.length; i++) want[items[i].ph] = 0;
    var m;
    PH_RE.lastIndex = 0;
    while ((m = PH_RE.exec(text))) {
      if (!Object.prototype.hasOwnProperty.call(want, m[0])) { PH_RE.lastIndex = 0; return false; }
      want[m[0]]++;
    }
    for (i = 0; i < items.length; i++) if (want[items[i].ph] !== 1) return false;
    return true;
  }

  function hasLetter(s) { return LETTER.test(s); }

  /* ------------------------------------------------------------ style mirror */

  var DE_LOWER = {};
  ('ich du er sie es wir ihr der die das den dem des ein eine einen einem einer eines und oder aber ja nein wie was wer wo wann ' +
   'warum wieso weil dass ob wenn in an auf aus bei mit nach von zu zum zur für um über unter vor hallo hi danke bitte gut ' +
   'mein meine dein deine sein seine unser unsere kein keine noch auch schon nur doch dann da hier jetzt heute morgen mal ' +
   'ok okay super klar genau also')
    .split(' ').forEach(function (w) { DE_LOWER[w] = 1; });

  var OPENERS = '\\s"\'\u201c\u2018\u00ab(\\[\u00bf\u00a1';
  var TERM = '.!?\u2026\u3002\uff01\uff1f';
  var FIRST_RE = new RegExp('^([' + OPENERS + ']*)(\\p{L}[\\p{L}\'\u2019]*)', 'u');
  var SENT_RE = new RegExp('(^|[' + TERM + ']\\s+)([' + OPENERS + ']*)(\\p{L}[\\p{L}\'\u2019]*)', 'gu');
  var TERM_END = new RegExp('[' + TERM + ']+$');

  function upperCount(w) { return (w.match(/\p{Lu}/gu) || []).length; }

  // Whether to lower the first letter of a word: "OK", "McDonald" - no; English "I" - no; in German
  // nouns are capitalized: lower only words from a closed list.
  function canLower(word, tgt) {
    if (upperCount(word) >= 2) return false;
    if (tgt === 'en' && /^I(?:['\u2019](?:m|ll|d|ve|re|s))?$/.test(word)) return false;
    if (tgt === 'de' && !DE_LOWER[word.toLowerCase()]) return false;
    return true;
  }
  function lowerFirst(word) { var c = Array.from(word)[0]; return c.toLowerCase() + word.slice(c.length); }
  function upperFirst(word) { var c = Array.from(word)[0]; return c.toUpperCase() + word.slice(c.length); }

  // Style of the whole message: no capitals at all (and some lowercase) - noCaps; no commas at all -
  // noCommas. Scripts without case (CJK) carry no capitalization style.
  function styleOf(text) {
    var m = mask(text).text;
    return {
      noCaps: CASED_LOWER.test(m) && !CASED_UPPER.test(m),
      noCommas: !/[,\uff0c\u3001]/.test(m)
    };
  }

  // First letter of a line as in the original: lower -> lower, upper -> upper.
  // If the line does not start with a letter (placeholder, digit), the rule stays silent.
  function mirrorFirst(orig, t, tgt) {
    var o = FIRST_RE.exec(orig), w = FIRST_RE.exec(t);
    if (!o || !w) return t;
    var oc = Array.from(o[2])[0];
    var word = w[2];
    var at = w[1].length;
    var fixed = word;
    if (CASED_LOWER.test(oc) && !CASED_UPPER.test(oc)) {
      if (CASED_UPPER.test(Array.from(word)[0]) && canLower(word, tgt)) fixed = lowerFirst(word);
    } else if (CASED_UPPER.test(oc)) {
      if (CASED_LOWER.test(Array.from(word)[0]) && upperCount(word) === 0) fixed = upperFirst(word);
    }
    return t.slice(0, at) + fixed + t.slice(at + word.length);
  }

  function lowerSentenceStarts(t, tgt) {
    return t.replace(SENT_RE, function (m, pre, open, word) {
      if (CASED_UPPER.test(Array.from(word)[0]) && canLower(word, tgt)) return pre + open + lowerFirst(word);
      return m;
    });
  }

  function normRun(s) {
    return s.replace(/\u3002/g, '.').replace(/\uff01/g, '!').replace(/\uff1f/g, '?').replace(/\.{3}/g, '\u2026');
  }

  // Fits the translation of one line to how the original is written. Both texts contain placeholders.
  // style: { tgt, noCaps, noCommas } (see styleOf).
  function mirror(orig, trans, style) {
    style = style || {};
    var tgt = baseLang(style.tgt);
    var t = String(trans == null ? '' : trans).trim();
    var cased = CASED_LOWER.test(orig) || CASED_UPPER.test(orig);

    if (cased) t = style.noCaps ? lowerSentenceStarts(t, tgt) : mirrorFirst(orig, t, tgt);

    if (style.noCommas) {
      t = t.replace(/\s*,\s*/g, ' ').replace(/\s*[\uff0c\u3001]\s*/g, '').trim();
    }

    // End: ? ! … of the original are copied as is ("???" stays "???"); if the original has no
    // mark at the end, drop the translator's period (the translator's ? and ! stay - they carry meaning).
    var oRun = TERM_END.exec(orig);
    var tRun = TERM_END.exec(t);
    var strong = oRun && /[?!\u2026\uff01\uff1f]|\.{2,}/.test(oRun[0]);
    if (strong) {
      if (!tRun) t += oRun[0];
      else if (normRun(tRun[0]) !== normRun(oRun[0])) t = t.slice(0, t.length - tRun[0].length) + oRun[0];
    } else if (!oRun && tRun && /^[.\u3002]$/.test(tRun[0])) {
      t = t.slice(0, -1).replace(/\s+$/, '');
    }
    return t;
  }

  /* ------------------------------------------------------------ line translation */

  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function unesc(s) {
    return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');
  }

  // A line for the engine in tag mode (DeepL: tag_handling xml, ignore_tags x): protected parts as
  // <x>…</x>, the rest of the text escaped.
  function toXml(core, items) {
    var byPh = {};
    items.forEach(function (it) { byPh[it.ph] = it; });
    return core.split(/(\u27E6\d+\u27E7)/).map(function (part, i) {
      return i % 2 ? '<x>' + esc(byPh[part].raw) + '</x>' : esc(part);
    }).join('');
  }

  // The engine's tag-mode answer back to the placeholder form; null - tags were touched
  // (extra, missing, content changed).
  function fromXml(out, items) {
    var used = {};
    var ok = true;
    var res = out.split(/(<x>[\s\S]*?<\/x>)/).map(function (part, i) {
      if (!ok) return '';
      if (i % 2) {
        var inner = unesc(part.slice(3, -4));
        for (var k = 0; k < items.length; k++) {
          if (!used[items[k].ph] && items[k].raw === inner) { used[items[k].ph] = 1; return items[k].ph; }
        }
        ok = false;
        return '';
      }
      if (/<\/?x>/.test(part)) { ok = false; return ''; }
      return unesc(part);
    }).join('');
    if (!ok) return null;
    for (var j = 0; j < items.length; j++) if (!used[items[j].ph]) return null;
    return res;
  }

  function isPeelable(items, n) { var it = items[+n]; return !!it && (it.type === 'emoji' || it.type === 'emoticon'); }

  // Line -> { indent, lead, core, tail, outdent }: edge spaces and emoji/smileys at the start and
  // end are cut off and glued back as is. "ok)" and "ok))" is a smiley if the line has more closing
  // brackets than opening ones.
  function parseLine(line, items) {
    var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(line);
    var indent = m[1], rest = m[2], outdent = m[3], lead = '', tail = '', r;
    for (;;) {
      var before = rest;
      if ((r = /^\u27E6(\d+)\u27E7\s*/.exec(rest)) && isPeelable(items, r[1])) {
        lead += r[0];
        rest = rest.slice(r[0].length);
      }
      if ((r = /(\s*)\u27E6(\d+)\u27E7$/.exec(rest)) && isPeelable(items, r[2])) {
        tail = r[0] + tail;
        rest = rest.slice(0, r.index);
      }
      var close = /\)+$/.exec(rest), open = /\(+$/.exec(rest);
      var nOpen = (rest.match(/\(/g) || []).length, nClose = (rest.match(/\)/g) || []).length;
      var n = 0;
      if (close && nClose > nOpen) n = Math.min(close[0].length, nClose - nOpen);
      else if (open && nOpen > nClose) n = Math.min(open[0].length, nOpen - nClose);
      if (n) {
        tail = rest.slice(-n) + tail;
        rest = rest.slice(0, -n);
        var ws = /\s*$/.exec(rest)[0];
        if (ws) { tail = ws + tail; rest = rest.slice(0, rest.length - ws.length); }
      }
      if (rest === before) break;
    }
    return { indent: indent, lead: lead, core: rest, tail: tail, outdent: outdent };
  }

  function emptyError() { var e = new Error('empty translation'); e.code = 'empty'; return e; }

  // Piecewise path: the pieces between protected fragments are translated separately
  // (nothing foreign in them, nothing to lose) and glued around the fragments as they were.
  function translatePieces(core, tr, style) {
    var parts = core.split(/(\u27E6\d+\u27E7)/);
    return Promise.all(parts.map(function (part, idx) {
      if (idx % 2 || !hasLetter(part)) return part;
      var m = /^(\s*)([\s\S]*?)(\s*)$/.exec(part);
      return tr(m[2]).then(function (out) {
        if (typeof out !== 'string' || !out.trim()) throw emptyError();
        var t = mirrorFirst(m[2], out.trim(), baseLang(style.tgt));
        // something follows the piece (a placeholder or text): a stray period in the middle of the line is extra
        if (/\S/.test(parts.slice(idx + 1).join('')) && !TERM_END.test(m[2])) t = t.replace(/[.\u3002]$/, '');
        return m[1] + t + m[3];
      });
    })).then(function (done) { return done.join(''); });
  }

  // Translate text "the way the person writes".
  //   opts.translate(string) -> Promise<string>   the engine (required)
  //   opts.tgt            target language code (for German and the English "I")
  //   opts.xml            the engine accepts <x>…</x> tags (DeepL)
  // -> { text, path: 'whole'|'pieces'|'none', skipped?: 'no-letters' }
  // No letter outside the protected parts - the engine is not called. An engine refusal goes out as is;
  // an empty answer or one with broken placeholders takes the piecewise path; empty there too - error 'empty'.
  function translateStyled(text, opts) {
    // an exception in translate (or its absence) is a rejected promise, not a synchronous failure
    return Promise.resolve().then(function () { return translateNow(text, opts); });
  }

  function translateNow(text, opts) {
    opts = opts || {};
    var orig = String(text == null ? '' : text);
    var tgt = baseLang(opts.tgt);
    var m = mask(orig.replace(/\r\n?/g, '\n'));
    if (!hasLetter(m.text)) return Promise.resolve({ text: orig, path: 'none', skipped: 'no-letters' });

    var style = styleOf(orig);
    style.tgt = tgt;
    var xml = !!opts.xml;
    var tr = function (s) { return Promise.resolve().then(function () { return opts.translate(xml ? esc(s) : s); }).then(function (out) { return xml && typeof out === 'string' ? unesc(out) : out; }); };
    var path = 'whole';

    var jobs = m.text.split('\n').map(function (line) {
      var p = parseLine(line, m.items);
      if (!hasLetter(p.core)) return Promise.resolve(line);
      var lineItems = m.items.filter(function (it) { return p.core.indexOf(it.ph) !== -1; });
      var input = xml ? toXml(p.core, lineItems) : p.core;
      // via then: a synchronous exception on line N rejects its promise, and Promise.all
      // is still created and handles the rejections of the other lines
      return Promise.resolve().then(function () { return opts.translate(input); }).then(function (out) {
        if (typeof out !== 'string' || !out.trim()) return null;
        var back = xml ? fromXml(out, lineItems) : out;
        return back !== null && checkPlaceholders(back, lineItems) ? back : null;
      }).then(function (whole) {
        if (whole !== null) return whole;
        path = 'pieces';
        return translatePieces(p.core, tr, style);
      }).then(function (t) {
        return p.indent + p.lead + mirror(p.core, t, style) + p.tail + p.outdent;
      });
    });
    return Promise.all(jobs).then(function (lines) {
      return { text: unmask(lines.join('\n'), m.items), path: path };
    });
  }

  /* ------------------------------------------------------------ chat and site */

  // URL -> { host, path, hash }. Own parsing instead of URL: the function works where
  // there is no global URL, and accepts a Location-like object.
  function parseLoc(loc) {
    if (!loc) return null;
    var href = typeof loc === 'string' ? loc : (typeof loc === 'object' && !loc.hostname && typeof loc.href === 'string' ? loc.href : null);
    if (href !== null) {
      var m = /^[a-z][a-z0-9+.\-]*:\/\/(?:[^\/?#@]*@)?([^\/?#:]+)(?::\d+)?([^?#]*)(\?[^#]*)?(#.*)?$/i.exec(href.trim());
      return m ? { host: m[1], path: m[2] || '', hash: m[4] || '' } : null;
    }
    if (typeof loc === 'object' && loc.hostname) {
      return { host: String(loc.hostname), path: String(loc.pathname || ''), hash: String(loc.hash || '') };
    }
    return null;
  }

  function cleanHost(h) { return lower(h).replace(/^www\./, ''); }

  function hostOf(loc) {
    var p = parseLoc(loc);
    return p ? cleanHost(p.host) : '';
  }

  // Chat key where the URL names a chat, otherwise the site. The URL forms are from memory and
  // not checked on live sites; a mistake here costs one extra language choice, no more.
  function chatKey(loc) {
    var p = parseLoc(loc);
    if (!p) return '';
    var host = cleanHost(p.host), path = p.path, m;
    if (/^web[akz]?\.telegram\.org$/.test(host)) {
      var h = p.hash.replace(/^#/, '');
      var peer = (m = /[?&]p=([^&]+)/.exec(h)) ? m[1] : h.split(/[?\/]/)[0];
      return peer ? 'telegram:' + lower(peer) : host;
    }
    if (/^(?:(?:ptb|canary)\.)?discord(?:app)?\.com$/.test(host) && (m = /^\/channels\/(@me|\d+)\/(\d+)/.exec(path))) {
      return 'discord:' + m[1] + '/' + m[2];
    }
    if ((host === 'messenger.com' && (m = /^\/(?:e2ee\/)?t\/([^\/?#]+)/i.exec(path))) ||
        (/^(?:m\.)?facebook\.com$/.test(host) && (m = /^\/messages\/(?:e2ee\/)?t\/([^\/?#]+)/i.exec(path)))) {
      return 'messenger:' + m[1];
    }
    if (host === 'instagram.com' && (m = /^\/direct\/t\/([^\/?#]+)/i.exec(path))) return 'instagram:' + m[1];
    if (host === 'app.slack.com' && (m = /^\/client\/([A-Za-z0-9]+)\/([CDG][A-Za-z0-9]+)/.exec(path))) {
      return 'slack:' + m[1] + '/' + m[2];
    }
    return host;
  }

  // FNV-1a, 32 bits, over UTF-8 bytes -> 8 hex. This goes into storage, not the ids of people and channels.
  function hash(str) {
    var h = 0x811c9dc5 | 0;
    var s = String(str == null ? '' : str);
    for (var i = 0; i < s.length; i++) {
      var c = s.codePointAt(i), bytes;
      if (c > 0xffff) i++;
      if (c >= 0xd800 && c <= 0xdfff) c = 0xfffd;      // lone surrogate
      if (c < 0x80) bytes = [c];
      else if (c < 0x800) bytes = [0xc0 | (c >> 6), 0x80 | (c & 63)];
      else if (c < 0x10000) bytes = [0xe0 | (c >> 12), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)];
      else bytes = [0xf0 | (c >> 18), 0x80 | ((c >> 12) & 63), 0x80 | ((c >> 6) & 63), 0x80 | (c & 63)];
      for (var k = 0; k < bytes.length; k++) h = Math.imul(h ^ bytes[k], 16777619);
    }
    return ('00000000' + (h >>> 0).toString(16)).slice(-8);
  }

  function chatHash(loc) {
    var k = chatKey(loc);
    return k ? hash(k) : '';
  }

  /* ------------------------------------------------------------ "already in the target language" */

  // Which scripts the target language uses. Language not in the list - the engine decides.
  var TARGET_SCRIPTS = {};
  [
    ['Latn', 'en es de fr it pt nl pl cs sk sl hr ro hu sv da no nb nn fi tr id ms vi ca et lv lt sq af eu gl is ga cy mt fil tl sw'],
    ['Cyrl', 'ru uk be bg sr mk kk ky mn tg'],
    ['Grek', 'el'], ['Arab', 'ar fa ur ps ug'], ['Hebr', 'he iw yi'], ['Deva', 'hi mr ne'], ['Thai', 'th'],
    ['Hang', 'ko'], ['Han', 'zh'], ['Jpan', 'ja'], ['Geor', 'ka'], ['Armn', 'hy'], ['Beng', 'bn'], ['Taml', 'ta']
  ].forEach(function (row) { row[1].split(' ').forEach(function (l) { TARGET_SCRIPTS[l] = row[0]; }); });

  var SCRIPT_RE = {
    Latn: /\p{Script=Latin}/gu, Cyrl: /\p{Script=Cyrillic}/gu, Grek: /\p{Script=Greek}/gu, Arab: /\p{Script=Arabic}/gu,
    Hebr: /\p{Script=Hebrew}/gu, Deva: /\p{Script=Devanagari}/gu, Thai: /\p{Script=Thai}/gu, Hang: /\p{Script=Hangul}/gu,
    Kana: /[\p{Script=Hiragana}\p{Script=Katakana}]/gu, Han: /\p{Script=Han}/gu, Geor: /\p{Script=Georgian}/gu,
    Armn: /\p{Script=Armenian}/gu, Beng: /\p{Script=Bengali}/gu, Taml: /\p{Script=Tamil}/gu
  };
  var DETECT_MIN_LETTERS = 20;
  var DETECT_MIN_CONFIDENCE = 0.6;

  function countScripts(text) {
    var counts = {}, total = (text.match(/\p{L}/gu) || []).length;
    Object.keys(SCRIPT_RE).forEach(function (k) { counts[k] = (text.match(SCRIPT_RE[k]) || []).length; });
    return { counts: counts, total: total };
  }

  // By script: 'empty' (no letters), 'other-script' (the script is not the target language's -
  // Cyrillic with target en is surely not the target), 'maybe-same' (same script, the detector or
  // the engine decides). needDetector - from 20 letters on it is worth asking LanguageDetector.
  function langPlan(text, tgt) {
    var t = baseLang(tgt);
    var plain = mask(text).text.replace(PH_RE, ' ');
    var sc = countScripts(plain);
    var out = { verdict: 'empty', letters: sc.total, needDetector: false, scripts: sc.counts };
    if (!sc.total) return out;
    var script = TARGET_SCRIPTS[t];
    var verdict = 'maybe-same';
    if (script) {
      var mine = script === 'Jpan' ? sc.counts.Han + sc.counts.Kana : sc.counts[script] || 0;
      if (mine / sc.total < 0.5) verdict = 'other-script';
      if (t === 'zh' && sc.counts.Kana > 0) verdict = 'other-script';
    }
    out.verdict = verdict;
    out.needDetector = verdict === 'maybe-same' && sc.total >= DETECT_MIN_LETTERS;
    return out;
  }

  // Whether to translate the text into tgt. detect(text) -> Promise<[{ detectedLanguage, confidence }]>
  // (the LanguageDetector answer shape); no detector or it failed - do not block, translate.
  // -> Promise<{ translate: bool, why }>
  function sameLanguage(text, tgt, detect) {
    var p = langPlan(text, tgt);
    if (p.verdict === 'empty') return Promise.resolve({ translate: false, why: 'no-letters' });
    if (p.verdict === 'other-script') return Promise.resolve({ translate: true, why: 'script' });
    if (!p.needDetector) return Promise.resolve({ translate: true, why: 'short' });
    if (typeof detect !== 'function') return Promise.resolve({ translate: true, why: 'no-detector' });
    var plain = mask(text).text.replace(PH_RE, ' ').replace(/\s+/g, ' ').trim();
    var t = baseLang(tgt);
    return Promise.resolve().then(function () { return detect(plain); }).then(function (res) {
      var top = null;
      (Array.isArray(res) ? res : []).forEach(function (r) {
        if (r && (!top || r.confidence > top.confidence)) top = r;
      });
      if (top && baseLang(top.detectedLanguage) === t && top.confidence >= DETECT_MIN_CONFIDENCE) {
        return { translate: false, why: 'detector' };
      }
      return { translate: true, why: 'detector-other' };
    }, function () { return { translate: true, why: 'detector-failed' }; });
  }

  /* ------------------------------------------------------------ normalization */

  // For "the field still holds our translation" checks: spaces, nbsp, zero width, CRLF, empty
  // lines (editors split paragraphs differently), NFC. Case and punctuation are left alone.
  function normText(s) {
    if (typeof s !== 'string') return '';
    return s.normalize('NFC').replace(/\r\n?/g, '\n').replace(/[\u200b\u2060\ufeff]/g, '')
      .replace(/[\u00a0\u2007\u202f\t ]+/g, ' ')
      .split('\n').map(function (l) { return l.trim(); }).join('\n')
      .replace(/\n{2,}/g, '\n').trim();
  }
  function sameText(a, b) { return normText(a) === normText(b); }

  /* ------------------------------------------------------------ export */

  var core = {
    fieldKind: fieldKind,
    messageLike: messageLike,
    ph: ph,
    mask: mask,
    unmask: unmask,
    checkPlaceholders: checkPlaceholders,
    styleOf: styleOf,
    mirror: mirror,
    translateStyled: translateStyled,
    hostOf: hostOf,
    docHost: docHost,
    chatKey: chatKey,
    chatHash: chatHash,
    hash: hash,
    langPlan: langPlan,
    sameLanguage: sameLanguage,
    normText: normText,
    sameText: sameText
  };

  root.SubtitleTyping = root.SubtitleTyping || {};
  root.SubtitleTyping.core = core;
  if (typeof module !== 'undefined' && module.exports) module.exports = core;
})(typeof self !== 'undefined' ? self : this);
