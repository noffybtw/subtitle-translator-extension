// Subtitle Translator - UI language of the extension pages (popup, trainer, welcome).
//
// The source of truth is settings.uiLanguage in chrome.storage.local: 'auto' (browser language), 'en',
// 'uk', 'ru', 'es', 'de', 'pt', 'pl', 'cs', since 1.20 'fr', 'it', 'tr', 'ja', 'ko', 'id',
// 'zh-CN' (simplified) or 'zh-TW' (traditional). The video overlay reads it too. Pages render synchronously,
// while storage answers asynchronously, so a mirror sits in localStorage - the same
// as for the theme (theme-boot.js). If the mirror differs from the truth, the page
// re-renders once, already in the right language.

(function (root) {
  'use strict';

  if (root.SubtitleUiLang) return;

  var KEY = 'subtitle-translator:uiLang';
  var LANGS = ['en', 'uk', 'ru', 'es', 'de', 'pt', 'pl', 'cs', 'fr', 'it', 'tr', 'ja', 'ko', 'id', 'zh-CN', 'zh-TW'];

  function browserRaw() {
    var raw = '';
    try {
      raw = (root.chrome && chrome.i18n && chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) ||
        (root.navigator && navigator.language) || '';
    } catch (e) { raw = ''; }
    return String(raw).toLowerCase();
  }

  function fromBrowser() {
    var raw = browserRaw();
    // es-419, de-AT, pt-PT and the like map to their base language (the Portuguese text
    // is Brazilian, but it is still clearer to a European reader than English).
    // Chinese: Hant, TW, HK, MO - traditional, everything else - simplified.
    // "in" is the old code for Indonesian (old Android and Java still send it).
    if (/^zh(?:[-_]|$)/.test(raw)) {
      if (/[-_]hant(?:[-_]|$)/.test(raw)) return 'zh-TW';
      if (/[-_]hans(?:[-_]|$)/.test(raw)) return 'zh-CN';
      return /[-_](tw|hk|mo)(?:[-_]|$)/.test(raw) ? 'zh-TW' : 'zh-CN';
    }
    var m = /^(uk|ru|es|de|pt|pl|cs|fr|it|tr|ja|ko|id|in)(?:[-_]|$)/.exec(raw);
    if (!m) return 'en';
    return m[1] === 'in' ? 'id' : m[1];
  }

  // Target language while none is chosen (popup, welcome page): the browser UI language - the
  // same rule as defaultTargetLanguage() in content.js. TARGETS - the languages of the ⚙ panel on the video, named in themselves.
  var TARGETS = [
    ['en', 'English'], ['ru', 'Русский'], ['uk', 'Українська'], ['pl', 'Polski'], ['cs', 'Čeština'],
    ['sk', 'Slovenčina'], ['sl', 'Slovenščina'], ['hr', 'Hrvatski'], ['bg', 'Български'], ['ro', 'Română'],
    ['hu', 'Magyar'], ['el', 'Ελληνικά'], ['de', 'Deutsch'], ['nl', 'Nederlands'], ['da', 'Dansk'],
    ['no', 'Norsk'], ['sv', 'Svenska'], ['fi', 'Suomi'], ['lt', 'Lietuvių'], ['es', 'Español'],
    ['pt', 'Português'], ['fr', 'Français'], ['it', 'Italiano'], ['tr', 'Türkçe'], ['ar', 'العربية'],
    ['he', 'עברית'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['mr', 'मराठी'], ['ta', 'தமிழ்'], ['te', 'తెలుగు'],
    ['kn', 'ಕನ್ನಡ'], ['th', 'ไทย'], ['vi', 'Tiếng Việt'], ['id', 'Bahasa Indonesia'], ['ja', '日本語'],
    ['ko', '한국어'], ['zh', '简体中文'], ['zh-Hant', '繁體中文']
  ];

  // Old and Norwegian tags - the same table as in content.js and background.js.
  var TAG_ALIAS = { iw: 'he', 'in': 'id', nb: 'no', nn: 'no' };

  // A browser language we do not translate into ('fil', 'sr-Latn'): the welcome page names it; '' - we do.
  function missing() {
    var raw = browserRaw();
    return defaultTarget() === 'en' && !/^en(?:[-_]|$)/.test(raw) ? raw : '';
  }

  function defaultTarget() {
    var raw = browserRaw();
    if (/^zh[-_]/.test(raw)) return fromBrowser() === 'zh-TW' ? 'zh-Hant' : 'zh';
    raw = raw.split(/[-_]/)[0];
    raw = TAG_ALIAS[raw] || raw;
    return TARGETS.some(function (t) { return t[0] === raw; }) ? raw : 'en';
  }

  function resolve(choice) {
    return LANGS.indexOf(choice) !== -1 ? choice : fromBrowser();
  }

  function readMirror() {
    try { return root.localStorage.getItem(KEY); } catch (e) { return null; }
  }

  // true - the mirror now matches the choice. Without this flag, blocked
  // localStorage would turn the check below into an endless reload.
  function remember(choice) {
    try {
      if (LANGS.indexOf(choice) !== -1) root.localStorage.setItem(KEY, choice);
      else root.localStorage.removeItem(KEY);
      return readMirror() === (LANGS.indexOf(choice) !== -1 ? choice : null);
    } catch (e) { return false; }
  }

  var api = {
    KEY: KEY,
    LANGS: LANGS,
    fromBrowser: fromBrowser,
    TARGETS: TARGETS,
    defaultTarget: defaultTarget,
    missing: missing,
    resolve: resolve,
    remember: remember,
    current: resolve(readMirror()),
    // Check against storage: onMismatch is called only if the language really differs and
    // the mirror could be fixed - then a reload shows the right language.
    verify: function (settingsKey, onMismatch) {
      try {
        chrome.storage.local.get([settingsKey], function (items) {
          var saved = (items && items[settingsKey]) || {};
          var choice = saved.uiLanguage || 'auto';
          var want = resolve(choice);
          var ok = remember(choice);
          if (want !== api.current && ok && onMismatch) onMismatch(want);
        });
      } catch (e) { /* test stand without chrome.storage */ }
    }
  };

  root.SubtitleUiLang = api;
})(typeof self !== 'undefined' ? self : this);
