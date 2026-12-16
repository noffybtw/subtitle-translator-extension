// Subtitle Translator 1.21 - "Typing translation": writing into page fields (typing-write.js).
//
// Find the field, read its text, replace it so that the site editor's own model
// updates, and send the message. There are no "is this field allowed" decisions here -
// that is fieldKind in typing-core.js; this file is only about "how".
//
// Replacement is a ladder of methods, with a check "the field holds exactly the wanted text" after each step:
//   textarea/input:   insertText (execCommand: real beforeinput/input, the field's Ctrl+Z
//                     keeps working) -> native value setter + input (React controlled fields);
//   contenteditable:  select the root, wait for selectionchange (editors take their
//                     selection from it), then a synthetic paste with DataTransfer
//                     (the real clipboard is not touched) -> beforeinput insertFromPaste
//                     -> insertText. The order differs from the first design (insertText first there):
//                     see steps().
// If none gives the wanted text -> put the original text back the same way: a page field
// is never left half-done. But if someone else changed the field meanwhile
// (the user kept typing, the site sent on a real Enter) - write nothing more.
// Focus not on the field (disabled, hidden, inert) - do not write: execCommand writes into the active
// element, which is another field by then. A field with content that read() cannot return 1:1
// (mention chips, emoji with ids) is not touched either.
//
// Sending: a synthetic Enter in the field; if after SEND_WAIT_MS the field is not empty, the site did
// not accept it ('kept'), and the controller then works in two steps. Tested on local editor test
// pages; behaviour on live sites is checked by hand.
//
// Loaded in the content script after typing-core.js; API - self.SubtitleTyping.write.

(function (root) {
  'use strict';

  var NS = root.SubtitleTyping = root.SubtitleTyping || {};
  if (NS.write) return;

  var SELECTION_WAIT_MS = 150; // selectionchange is asynchronous; do not wait longer
  var SELECTION_SYNC_MS = 30;  // and a bit more: Slate throttles selectionchange
  var QUIET_MS = 60;           // the field does not change for this long - the editor finished re-rendering
  var QUIET_MAX_MS = 800;
  var VERIFY_MS = 250;         // late DOM edits by the editor (rollback, re-render from the model)
  var SEND_WAIT_MS = 400;      // in this time a site that accepted Enter clears the field
  var SEND_SETTLE_MS = 120;    // before Enter: the editor model catches up with the DOM (timer-based update)

  var RICH_ID = /^data-.*id$/i; // data-user-id, data-document-id: a mention, a custom emoji
  var TEXT_INPUTS = /^(|text|search|email|url|tel|password|number)$/;
  var BLOCK = /^(P|DIV|LI|UL|OL|H[1-6]|BLOCKQUOTE|PRE|TABLE|TBODY|TR|TD|TH|SECTION|ARTICLE|HEADER|FOOTER|FIGURE|FIGCAPTION|DL|DT|DD|HR)$/;

  function wait(ms) {
    return new Promise(function (resolve) { setTimeout(resolve, ms); });
  }

  function isValueField(el) {
    return !!el && (el.tagName === 'TEXTAREA' ||
      (el.tagName === 'INPUT' && TEXT_INPUTS.test(String(el.type || '').toLowerCase())));
  }

  // Editor root: the topmost contenteditable ancestor (Draft, Lexical and others keep
  // focus and events on the root, and inner nodes are isContentEditable too).
  function editingHost(el) {
    if (!el || !el.isContentEditable) return null;
    while (el.parentElement && el.parentElement.isContentEditable) el = el.parentElement;
    return el;
  }

  // Field from the event target (or the active element). e.target for a field inside shadow DOM is
  // the host, so descend through the activeElement of shadow roots, like typingNow in content.js.
  function fieldOf(target) {
    var el = target || null;
    try {
      if (el && el.nodeType === 3) el = el.parentElement;
      if (el && el.nodeType === 9) el = el.activeElement;
      if (!el) el = document.activeElement;
    } catch (e) { return null; }
    for (var depth = 0; depth < 10 && el; depth++) {
      if (isValueField(el)) return el;
      if (el.isContentEditable) return editingHost(el);
      if (!el.shadowRoot || !el.shadowRoot.activeElement) break;
      el = el.shadowRoot.activeElement;
    }
    // The target is a non-editable island inside the editor (a mention chip, contenteditable=false):
    // the field is the nearest editable ancestor.
    for (var up = el && el.parentElement; up; up = up.parentElement) {
      if (up.isContentEditable) return editingHost(up);
    }
    return null;
  }

  // Active element with descent into shadow roots - the same depth as fieldOf.
  function deepActive(doc) {
    var el = doc.activeElement;
    for (var depth = 0; depth < 10 && el && el.shadowRoot && el.shadowRoot.activeElement; depth++) {
      el = el.shadowRoot.activeElement;
    }
    return el;
  }

  // Focus is on the field (for contenteditable - on the root or inside it).
  function focused(field) {
    var el = deepActive(field.ownerDocument || document);
    if (!el) return false;
    return el === field || (!isValueField(field) && field.contains(el));
  }

  function skipped(el) {
    var tag = el.tagName;
    return tag === 'SCRIPT' || tag === 'STYLE' || tag === 'TEMPLATE' ||
      el.hasAttribute('data-slate-placeholder');
  }

  function isBlock(el) {
    return BLOCK.test(el.tagName);
  }

  function hasContent(node) {
    if (node.nodeType === 3) return /[^\u200B\uFEFF]/.test(node.data);
    if (node.nodeType !== 1 || skipped(node)) return false;
    if (node.tagName === 'BR' || node.tagName === 'IMG' || isBlock(node)) return true;
    for (var c = node.firstChild; c; c = c.nextSibling) if (hasContent(c)) return true;
    return false;
  }

  // A <br> at the end of a block adds no line (that is how the browser renders: "a<br>" is one line,
  // an empty editor paragraph is <p><br></p>).
  function trailingBreak(br, host) {
    for (var n = br; n && n !== host; n = n.parentNode) {
      for (var s = n.nextSibling; s; s = s.nextSibling) if (hasContent(s)) return false;
      if (n.parentNode && n.parentNode.nodeType === 1 && isBlock(n.parentNode)) return true;
    }
    return true;
  }

  // contenteditable text as the user sees it: a block is a line, <br> is a line break.
  // innerText does not fit: for <p> it puts an empty line between paragraphs.
  function readEditable(host) {
    var lines = [];
    var cur = null;
    function put(s) { cur = (cur === null ? '' : cur) + s; }
    function flush() { if (cur !== null) { lines.push(cur); cur = null; } }
    function walk(node) {
      for (var c = node.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3) { put(c.data); continue; }
        if (c.nodeType !== 1 || skipped(c)) continue;
        if (c.tagName === 'BR') {
          if (trailingBreak(c, host)) put('');
          else { put(''); flush(); put(''); }
          continue;
        }
        if (c.tagName === 'IMG') { put(c.getAttribute('alt') || ''); continue; }
        if (isBlock(c)) {
          flush();
          var before = lines.length;
          walk(c);
          if (cur === null && lines.length === before) put('');
          flush();
          continue;
        }
        walk(c);
      }
    }
    walk(host);
    flush();
    return lines.join('\n').replace(/[\u200B\uFEFF]/g, '').replace(/\u00A0/g, ' ');
  }

  // Whether contenteditable holds what read() does not return 1:1: a non-editable island (a mention
  // chip), an image without alt, a node with data-…id (custom emoji, mention id). Replacing the text
  // would spoil such a field, and putting it back would not restore the old nodes.
  function rich(field) {
    if (isValueField(field)) return false;
    var all = field.getElementsByTagName('*');
    for (var k = 0; k < all.length; k++) {
      var el = all[k];
      var hidden = false;
      for (var up = el; up && up !== field; up = up.parentElement) if (skipped(up)) { hidden = true; break; }
      if (hidden) continue;
      if (el.getAttribute('contenteditable') === 'false') return true;
      if (el.tagName === 'IMG' && !el.getAttribute('alt')) return true;
      for (var a = 0; a < el.attributes.length; a++) if (RICH_ID.test(el.attributes[a].name)) return true;
    }
    return false;
  }

  function read(field) {
    if (!field) return '';
    if (isValueField(field)) return String(field.value);
    return readEditable(field);
  }

  // Comparison: spaces and non-breaking spaces, line ends and \r do not count as a difference.
  function norm(s) {
    return String(s == null ? '' : s).replace(/[\u200B\uFEFF]/g, '').replace(/\u00A0/g, ' ')
      .replace(/\r\n?/g, '\n').split('\n').map(function (l) { return l.replace(/[ \t]+/g, ' ').trim(); })
      .join('\n').trim();
  }

  function same(a, b) {
    return norm(a) === norm(b);
  }

  // Wait until the field stops changing: editors re-render the DOM from the model
  // (React - in a microtask or a frame), and some roll back a foreign edit.
  // seen (optional) is called on every batch of mutations.
  function quiet(field, seen) {
    return new Promise(function (resolve) {
      var start = Date.now();
      var last = start;
      var mo = null;
      try {
        mo = new MutationObserver(function () { last = Date.now(); if (seen) seen(); });
        mo.observe(field, { childList: true, subtree: true, characterData: true, attributes: true });
      } catch (e) { mo = null; }
      (function tick() {
        var now = Date.now();
        if (now - last >= QUIET_MS || now - start >= QUIET_MAX_MS) {
          if (mo) mo.disconnect();
          resolve();
        } else setTimeout(tick, 15);
      })();
    });
  }

  function exec(field, text) {
    var doc = field.ownerDocument || document;
    try {
      return text === '' ? doc.execCommand('delete', false) : doc.execCommand('insertText', false, text);
    } catch (e) {
      return false;
    }
  }

  function selectValue(field) {
    try { field.focus({ preventScroll: true }); } catch (e) { field.focus(); }
    try { field.select(); } catch (e) { /* field without a selection */ }
  }

  function setValue(field, text) {
    var proto = field.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    var desc = Object.getOwnPropertyDescriptor(proto, 'value');
    // Native setter past the React wrapper: otherwise its value tracker would not see the change.
    if (desc && desc.set) desc.set.call(field, text);
    else field.value = text;
    field.dispatchEvent(new InputEvent('input', {
      bubbles: true, composed: true, inputType: 'insertReplacementText', data: text
    }));
    field.dispatchEvent(new Event('change', { bubbles: true }));
  }

  function selectEditable(field) {
    var doc = field.ownerDocument || document;
    try { field.focus({ preventScroll: true }); } catch (e) { field.focus(); }
    var sel = doc.getSelection();
    if (!sel) return Promise.resolve();
    return new Promise(function (resolve) {
      var done = false;
      function finish() {
        if (done) return;
        done = true;
        doc.removeEventListener('selectionchange', finish);
        setTimeout(resolve, SELECTION_SYNC_MS);
      }
      doc.addEventListener('selectionchange', finish);
      var range = doc.createRange();
      range.selectNodeContents(field);
      sel.removeAllRanges();
      sel.addRange(range);
      setTimeout(finish, SELECTION_WAIT_MS);
    });
  }

  function pasteData(text) {
    var dt = new DataTransfer();
    dt.setData('text/plain', text);
    return dt;
  }

  function paste(field, text) {
    var ev = new ClipboardEvent('paste', {
      clipboardData: pasteData(text), bubbles: true, cancelable: true, composed: true
    });
    field.dispatchEvent(ev);
    return ev.defaultPrevented;
  }

  function beforeInputPaste(field, text) {
    var ev = new InputEvent('beforeinput', {
      inputType: 'insertFromPaste', dataTransfer: pasteData(text),
      bubbles: true, cancelable: true, composed: true
    });
    field.dispatchEvent(ev);
    return ev.defaultPrevented;
  }

  // Ladder steps: [name, prepare, action]. If the action returned false, the editor did not
  // take the event and there is no need to wait for the check.
  function steps(field, text) {
    if (isValueField(field)) {
      var list = [['insertText', selectValue, exec]];
      // insertText cuts at maxlength; the setter would set a text longer than the site's limit.
      if (!(field.maxLength >= 0 && text.length > field.maxLength)) {
        list.push(['setter', selectValue, function (f, t) { setValue(f, t); return true; }]);
      }
      return list;
    }
    // insertText goes last: Slate (and probably other beforeinput-based editors) neither takes its
    // DOM edit into its model nor rolls it back - the field shows the translation while the
    // original gets sent (caught on a local Slate test page). An editor with a model handles
    // the paste itself (preventDefault), a field without a library does not notice it,
    // and then insertText works: there the DOM is the model.
    return [
      ['paste', selectEditable, paste],
      ['beforeinput', selectEditable, beforeInputPaste],
      ['insertText', selectEditable, exec]
    ];
  }

  var CHANGED = { fail: 'changed' }; // the field was changed by something other than a ladder step
  var NO_FOCUS = { fail: 'focus' };   // focus is not on the field - the step would write into another one

  // previous - the field text before the ladder: a step after which it did not change and nobody
  // took the event does not wait for the check. -> step name | null (none gave the text) |
  // CHANGED | NO_FOCUS (ladder stopped, no more writes).
  // seen - what the last step left in the field: any other text (neither seen nor previous) is
  // no longer us but the user or the site. A return to previous is the field's own rollback (the late test case).
  function ladder(field, text, previous) {
    var list = steps(field, text);
    var i = 0;
    var seen = previous;
    function next() {
      if (i >= list.length) return Promise.resolve(null);
      var step = list[i++];
      return Promise.resolve(step[1](field)).then(function () {
        if (!field.isConnected) return null;
        if (!focused(field)) return NO_FOCUS;
        var before = read(field);
        if (!same(before, seen) && !same(before, previous)) return CHANGED;
        var taken = step[2](field, text);
        var now = read(field);
        if (!taken && same(now, previous)) return next();
        // The wanted text was in the field: right away or after the editor re-rendered (Draft - later).
        var hit = same(now, text);
        return quiet(field, function () { hit = hit || same(read(field), text); }).then(function () {
          var left = read(field);
          // The step gave the wanted text, and it disappeared into something other than the original - someone removed or extended it.
          if (!same(left, text)) {
            if (hit && !same(left, previous)) return CHANGED;
            seen = left;
            return next();
          }
          seen = left;
          // Hold for another VERIFY_MS: an editor rollback arrives later than the insertion itself.
          return wait(VERIFY_MS).then(function () { return quiet(field); }).then(function () {
            var later = read(field);
            if (same(later, text)) return step[0];
            if (!same(later, previous)) return CHANGED;
            seen = later;
            return next();
          });
        });
      });
    }
    return next();
  }

  function stopped(field, why, original) {
    if (why === NO_FOCUS) return { ok: false, method: null, restored: false, reason: 'focus' };
    return { ok: false, method: null, restored: field.isConnected && same(read(field), original), changed: true };
  }

  // -> {ok, method}: method is the method that worked ('insertText' | 'setter' | 'paste' |
  // 'beforeinput'). Failure -> {ok: false, method: null, restored}: the original text
  // was put back the same way (restored = the field holds the original text again). Without writing and without
  // restoring: {..., reason: 'focus'} - focus is not on the field; {..., reason: 'rich'} - the field has
  // chips/emoji with ids; {..., changed: true} - someone else changed the field during the write.
  function replace(field, text) {
    text = String(text == null ? '' : text).replace(/\r\n?/g, '\n');
    if (!field || !field.isConnected) return Promise.resolve({ ok: false, method: null, restored: false });
    var original = read(field);
    if (same(original, text) && original === text) return Promise.resolve({ ok: true, method: 'none' });
    if (rich(field)) return Promise.resolve({ ok: false, method: null, restored: false, reason: 'rich' });
    return ladder(field, text, original).then(function (method) {
      if (typeof method === 'string') return { ok: true, method: method };
      if (method) return stopped(field, method, original);
      if (!field.isConnected || same(read(field), original)) {
        return { ok: false, method: null, restored: field.isConnected };
      }
      return ladder(field, original, read(field)).then(function (back) {
        if (back && typeof back !== 'string') return stopped(field, back, original);
        return { ok: false, method: null, restored: field.isConnected && same(read(field), original) };
      });
    });
  }

  function enterEvent(type, field) {
    return keyEvent(type, field, 'Enter', 13);
  }

  function keyEvent(type, field, name, code) {
    var doc = field.ownerDocument || document;
    var init = {
      key: name, code: name, keyCode: code, which: code, charCode: type === 'keypress' ? code : 0,
      bubbles: true, cancelable: true, composed: true, view: doc.defaultView
    };
    var ev = new KeyboardEvent(type, init);
    // Old handlers (Draft.js) look at keyCode/which; not every Chrome version accepts
    // them in the init dictionary.
    ['keyCode', 'which', 'charCode'].forEach(function (k) {
      if (ev[k] !== init[k]) {
        try { Object.defineProperty(ev, k, { get: function () { return init[k]; } }); } catch (e) { /* read-only */ }
      }
    });
    return ev;
  }

  // Synthetic Enter in the field. -> 'sent' (the field is empty or the field node was removed - the site
  // sent and re-created the composer) or 'kept'. expected (optional): if the field no longer
  // holds this text, Enter is not sent at all. If the site did not accept Enter and the editor itself turned
  // it into a line break, remove the extra line (the field holds expected again).
  function send(field, expected) {
    if (!field || !field.isConnected) return Promise.resolve('kept');
    if (expected != null && !same(read(field), expected)) return Promise.resolve('kept');
    return wait(SEND_SETTLE_MS).then(function () { return quiet(field); }).then(function () {
      if (expected != null && !same(read(field), expected)) return 'kept';
      if (norm(read(field)) === '') return 'kept';
      var target = field;
      var before = read(field);
      var down = enterEvent('keydown', target);
      target.dispatchEvent(down);
      if (!down.defaultPrevented) target.dispatchEvent(enterEvent('keypress', target));
      target.dispatchEvent(enterEvent('keyup', target));
      var start = Date.now();
      return new Promise(function (resolve) {
        (function tick() {
          if (!field.isConnected) return resolve('sent');
          if (norm(read(field)) === '') return resolve('sent');
          if (Date.now() - start < SEND_WAIT_MS) return setTimeout(tick, 25);
          var now = read(field);
          if (now === before || now.replace(/\n+$/, '') !== before.replace(/\n+$/, '')) return resolve('kept');
          // The editor made a line break out of our Enter - remove it the same way:
          // a synthetic Backspace (Lexical, ProseMirror, Draft, Quill take it), otherwise
          // replace. Select-all + paste in Lexical leaves the line break at the end of the paragraph.
          var extra = now.length - now.replace(/\n+$/, '').length - (before.length - before.replace(/\n+$/, '').length);
          for (var k = 0; k < extra; k++) {
            field.dispatchEvent(keyEvent('keydown', field, 'Backspace', 8));
            field.dispatchEvent(keyEvent('keyup', field, 'Backspace', 8));
          }
          var kept = function () { resolve('kept'); };
          quiet(field).then(function () {
            if (read(field) === before) return kept();
            return replace(field, expected != null ? expected : before).then(kept, kept);
          });
        })();
      });
    });
  }

  NS.write = {
    fieldOf: fieldOf,
    read: read,
    replace: replace,
    send: send,
    same: same
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = NS.write;
})(typeof self !== 'undefined' ? self : this);
