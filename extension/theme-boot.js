// Set the theme before the first paint: chrome.storage answers asynchronously, and the page
// would flash the wrong theme. The localStorage mirror is read synchronously;
// it can differ from the truth only until storage answers.
//
// A separate file, not an inline <script>: the extension page policy
// (script-src 'self') does not run inline code. That is what happened in 1.12.0 - the script
// was silently blocked and the console showed an error. Loaded synchronously in <head>,
// before the styles, so the attribute is set before the first paint.
try {
  var t = localStorage.getItem('subtitle-translator:theme');
  if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t);
} catch (e) { /* private mode or storage blocked */ }
