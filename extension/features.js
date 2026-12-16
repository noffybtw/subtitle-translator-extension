// Subtitle Translator - which features are enabled in this build.
//
// One decision point for features that may become paid later. It is loaded by
// the content script (before content.js, same list in the manifest) and by the popup:
// a feature's code and its toggle ask only here.
//
// Everything is free for now; false only marks what is not released yet (see the table). There is no
// payment code here and there must not be: once a paid option exists, the decision will arrive here
// (for example from chrome.storage) and the rest of the code will not need to change.

(function (root) {
  'use strict';

  if (root.isProFeatureEnabled) return;

  // 'webpage-translate' - translate and save selected text on any site.
  // 1.21 'deepl-user-text' - new DeepL paths with the user's own key: typed text,
  // "by meaning", the DeepL variant for a word. Off until the privacy policy
  // and the Privacy tab of the store listing cover it. The worker does not load this file: the decision
  // reaches it in a message (deepl: true) from the content script or the popup.
  // 'typing-auto' - auto mode of typing translation (a line under the field, Enter sends the translation).
  var PRO_FEATURES = { 'webpage-translate': true, 'deepl-user-text': false, 'typing-auto': true };

  root.isProFeatureEnabled = function (name) {
    return Object.prototype.hasOwnProperty.call(PRO_FEATURES, name) ? PRO_FEATURES[name] === true : false;
  };
})(typeof self !== 'undefined' ? self : this);
