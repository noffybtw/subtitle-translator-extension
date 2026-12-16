// Subtitle Translator 1.21 - "Typing translation": early keydown (typing-early.js, document_start).
//
// Listeners on the same target and phase run in the order they were added. typing.js starts at document_idle,
// and a site's window-capture listener added earlier would see the real Enter with the original text while
// the line is visible. This listener is added before any page script and hands the event to
// typing.js through the keydown hook (the content-script world is shared). If typing.js did not start, there is no
// hook and this listener does nothing; release() removes it entirely.
(function (root) {
  'use strict';
  var NS = root.SubtitleTyping = root.SubtitleTyping || {};
  if (NS.early) return;
  function onKey(e) { var fn = NS.early && NS.early.keydown; if (fn) fn(e); }
  root.addEventListener('keydown', onKey, true);
  NS.early = {
    keydown: null,
    release: function () { root.removeEventListener('keydown', onKey, true); NS.early = null; }
  };
})(typeof self !== 'undefined' ? self : this);
