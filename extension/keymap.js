// Subtitle Translator - hotkeys: actions, defaults, parsing and comparison.
//
// One file for everyone: it is loaded by the content script (before content.js, same list
// in the manifest) and by the extension pages (popup, welcome). So the default table
// lives in one place, and the overlay hints cannot drift from the settings.
//
// A combo is stored as the string "Ctrl+Alt+Shift+Meta+<code>", where code is the physical
// key (KeyboardEvent.code), independent of the layout: Alt+S on a Russian
// layout is the same KeyS. An empty string is an action without a key.
//
// chrome.storage.sync holds only the differences from the defaults, so
// users who changed nothing have no key at all and keep the same keys.

(function (root) {
  'use strict';

  if (root.SubtitleKeymap) return;

  var STORAGE_KEY = 'subtitle-translator:keymap';

  // scope: video - actions on a video with subtitles; page - on a normal page
  // when text is selected (translation on sites); typing - in an input field (1.21, typing
  // translation: its own row in the popup, not part of the shared key list). One combo in different scopes
  // is not a conflict: Alt+S with text selected on the page saves the selection,
  // without a selection it switches the mode as before.
  var ACTIONS = [
    { id: 'mode', def: 'Alt+KeyS', scope: 'video' },
    { id: 'replay', def: 'Alt+KeyR', scope: 'video' },
    { id: 'prevLine', def: '', scope: 'video' },
    { id: 'nextLine', def: '', scope: 'video' },
    { id: 'pause', def: '', scope: 'video' },
    { id: 'saveWord', def: '', scope: 'video' },
    { id: 'saveLine', def: 'Alt+KeyA', scope: 'video' },
    { id: 'undo', def: 'Alt+KeyZ', scope: 'video' },
    { id: 'explain', def: 'Alt+KeyE', scope: 'video' },
    { id: 'speak', def: 'Alt+KeyD', scope: 'video' },
    // 1.18: skip ads (YouTube and SponsorBlock segments). Alt+Q is free here, in
    // Chrome (Alt+F/E/D/Home) and on YouTube (its keys have no Alt).
    { id: 'adSkip', def: 'Alt+KeyQ', scope: 'video' },
    { id: 'pageSave', def: 'Alt+KeyS', scope: 'page' },
    // 1.21: "Typing translation" (typing.js) - in an input field on a site. Alt+T is free in Chrome
    // (taken: Alt+F/E/D/Home, Alt+Shift+T) and in messengers; video keys are silent in fields,
    // hence a scope of its own. Auto mode has no default: Chrome on Windows uses Alt+Shift+T.
    { id: 'typeTranslate', def: 'Alt+KeyT', scope: 'typing' },
    { id: 'typeAuto', def: '', scope: 'typing' }
  ];

  var MODS = ['Ctrl', 'Alt', 'Shift', 'Meta'];
  var MOD_CODES = /^(Control|Alt|Shift|Meta|OS)(Left|Right)?$|^(ContextMenu|CapsLock|Fn|FnLock)$/;
  // Esc closes hints and cancels key recording in the popup, Tab moves focus.
  var RESERVED = { Escape: 1, Tab: 1 };

  // Fallback on e.key for cases where code is empty (some remote
  // desktops and on-screen keyboards): a letter on the Latin or the Russian
  // layout points to the same physical key.
  var RU_LAYOUT = {
    'й': 'KeyQ', 'ц': 'KeyW', 'у': 'KeyE', 'к': 'KeyR', 'е': 'KeyT', 'н': 'KeyY', 'г': 'KeyU',
    'ш': 'KeyI', 'щ': 'KeyO', 'з': 'KeyP', 'ф': 'KeyA', 'ы': 'KeyS', 'в': 'KeyD', 'а': 'KeyF',
    'п': 'KeyG', 'р': 'KeyH', 'о': 'KeyJ', 'л': 'KeyK', 'д': 'KeyL', 'я': 'KeyZ', 'ч': 'KeyX',
    'с': 'KeyC', 'м': 'KeyV', 'и': 'KeyB', 'т': 'KeyN', 'ь': 'KeyM',
    // the Ukrainian layout differs from the Russian one in three keys
    'і': 'KeyS', 'ї': 'BracketRight', 'є': 'Quote'
  };

  var NAMES = {
    Space: 'Space', Enter: 'Enter', Backspace: 'Backspace', Delete: 'Delete', Insert: 'Insert',
    Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown',
    ArrowLeft: '←', ArrowRight: '→', ArrowUp: '↑', ArrowDown: '↓',
    Comma: ',', Period: '.', Slash: '/', Semicolon: ';', Quote: "'", BracketLeft: '[',
    BracketRight: ']', Backquote: '`', Minus: '-', Equal: '=', Backslash: '\\', IntlBackslash: '\\'
  };

  // On a Mac the Alt key is called Option (⌥) and Meta is Command (⌘). The combo is still stored and
  // compared as "Alt+KeyE" (Option sets altKey); only the label changes:
  // a Mac user will not find an "Alt" key.
  function detectMac(nav) {
    if (!nav) return false;
    try {
      var p = (nav.userAgentData && nav.userAgentData.platform) || nav.platform || nav.userAgent || '';
      return /Mac/i.test(String(p));
    } catch (e) { return false; }
  }

  // The same archive is installed in Microsoft Edge: the translator is there since Edge 148, but
  // stable Edge has no Prompt API (AI explanations). Edge is recognised by "Edg/" or by the brand.
  function detectEdge(nav) {
    if (!nav) return false;
    try {
      if (/\bEdg\//.test(String(nav.userAgent || ''))) return true;
      var brands = (nav.userAgentData && nav.userAgentData.brands) || [];
      for (var i = 0; i < brands.length; i++) if (brands[i].brand === 'Microsoft Edge') return true;
    } catch (e) { /* noop */ }
    return false;
  }

  // "Edge" starts with a vowel and ends differently from "Chrome": the article, the preposition and the
  // ending next to it change. Rules per language: "de Edge" is right in es but not in fr.
  var EDGE_GRAMMAR = {
    en: [[/\ba (?=Edge)/g, 'an ']],
    fr: [[/\bde (?=Edge)/g, 'd’']],
    tr: [[/Edge’un/g, 'Edge’in']],
    ko: [[/Edge이/g, 'Edge가'], [/Edge은/g, 'Edge는']]
  };

  // The texts are written for Chrome 138+; in Edge they name Edge and its version.
  function edgeText(s, lang) {
    var out = String(s).replace(/(?:Google )?Chrom[eu](?! Web Store)/g, 'Edge').replace(/Edge 138/g, 'Edge 148');
    (EDGE_GRAMMAR[lang] || []).forEach(function (r) { out = out.replace(r[0], r[1]); });
    return out;
  }

  // The whole dictionary of a page (popup, welcome page, trainer) in place, string by string.
  function edgeDict(dict, lang) {
    Object.keys(dict).forEach(function (k) {
      if (typeof dict[k] === 'string') dict[k] = edgeText(dict[k], lang);
      else if (dict[k] && typeof dict[k] === 'object') edgeDict(dict[k], lang);
    });
    return dict;
  }

  var IS_MAC = detectMac(root.navigator);
  var IS_EDGE = detectEdge(root.navigator);
  var MAC_NAMES = { Ctrl: '⌃ Ctrl', Alt: '⌥ Option', Shift: '⇧ Shift', Meta: '⌘ Cmd' };

  function codeFromKey(key) {
    var k = String(key || '');
    if (k.length !== 1) return '';
    var low = k.toLowerCase();
    if (low >= 'a' && low <= 'z') return 'Key' + low.toUpperCase();
    if (low >= '0' && low <= '9') return 'Digit' + low;
    return RU_LAYOUT[low] || '';
  }

  function eventCode(e) {
    var code = String((e && e.code) || '');
    if (code && code !== 'Unidentified') return code;
    return codeFromKey(e && e.key);
  }

  function isModifierCode(code) { return MOD_CODES.test(String(code || '')); }

  function split(combo) {
    var parts = String(combo || '').split('+');
    var code = parts.pop();
    // "Ctrl++": plus as a key arrives as code Equal, so an empty tail is garbage.
    var mods = {};
    for (var i = 0; i < parts.length; i++) {
      if (MODS.indexOf(parts[i]) === -1) return null;
      mods[parts[i]] = true;
    }
    if (!code || isModifierCode(code) || RESERVED[code]) return null;
    return { mods: mods, code: code };
  }

  function normalize(combo) {
    if (combo === '' || combo === null || typeof combo === 'undefined') return '';
    var p = split(combo);
    if (!p) return null;
    var out = [];
    for (var i = 0; i < MODS.length; i++) if (p.mods[MODS[i]]) out.push(MODS[i]);
    out.push(p.code);
    return out.join('+');
  }

  // The Latin letter printed on the key ('' - not one). On QWERTZ and AZERTY the letters are not
  // in their usual places, and people press the one they see. On a Mac with ⌥ the event has another letter
  // ("ß", "å", a dead key) - there, as in other alphabets, the position decides.
  function printedLetter(e) {
    var k = String((e && e.key) || '').toLowerCase();
    return /^[a-z]$/.test(k) && !(IS_MAC && e.altKey) ? 'Key' + k.toUpperCase() : '';
  }

  // Combo from an event: '' - only a modifier is pressed (recording not finished yet),
  // null - a key that cannot be assigned.
  function fromEvent(e) {
    var code = printedLetter(e) || eventCode(e);
    if (!code || isModifierCode(code)) return '';
    if (RESERVED[code]) return null;
    var out = [];
    if (e.ctrlKey) out.push('Ctrl');
    if (e.altKey) out.push('Alt');
    if (e.shiftKey) out.push('Shift');
    if (e.metaKey) out.push('Meta');
    out.push(code);
    return out.join('+');
  }

  function matches(combo, e) {
    if (!combo || !e) return false;
    var p = split(combo);
    if (!p) return false;
    if (!!p.mods.Ctrl !== !!e.ctrlKey || !!p.mods.Alt !== !!e.altKey ||
        !!p.mods.Shift !== !!e.shiftKey || !!p.mods.Meta !== !!e.metaKey) return false;
    if (e.code && e.code !== 'Unidentified') {
      var letter = /^Key[A-Z]$/.test(p.code) ? printedLetter(e) : '';
      if (letter) return letter === p.code;
      if (e.code === p.code) return true;
      // The position differs but the letter is the same - by the Russian layout table or on a Mac with ⌥.
      return codeFromKey(e.key) === p.code && /^Key[A-Z]$/.test(p.code);
    }
    return codeFromKey(e.key) === p.code;
  }

  function keyName(code) {
    if (/^Key[A-Z]$/.test(code)) return code.slice(3);
    if (/^Digit\d$/.test(code)) return code.slice(5);
    if (/^Numpad/.test(code)) return 'Num ' + code.slice(6);
    if (NAMES[code]) return NAMES[code];
    return code;
  }

  // "Alt+S", on a Mac "⌥ Option+S". An empty combo is an empty string: the caller
  // decides how to show an action without a key.
  function label(combo) {
    var p = combo ? split(combo) : null;
    if (!p) return '';
    var out = [];
    for (var i = 0; i < MODS.length; i++) {
      if (p.mods[MODS[i]]) out.push(IS_MAC ? MAC_NAMES[MODS[i]] : MODS[i]);
    }
    out.push(keyName(p.code));
    return out.join('+');
  }

  function action(id) {
    for (var i = 0; i < ACTIONS.length; i++) if (ACTIONS[i].id === id) return ACTIONS[i];
    return null;
  }

  function defaults() {
    var out = {};
    for (var i = 0; i < ACTIONS.length; i++) out[ACTIONS[i].id] = ACTIONS[i].def;
    return out;
  }

  // Full table: defaults with the saved differences on top.
  // Broken and unknown entries are dropped silently: an old version or a manual
  // storage edit must not break all keys.
  function resolve(stored) {
    var out = defaults();
    if (!stored || typeof stored !== 'object') return out;
    for (var id in stored) {
      if (!Object.prototype.hasOwnProperty.call(stored, id) || !action(id)) continue;
      var norm = normalize(stored[id]);
      if (norm !== null) out[id] = norm;
    }
    // A new action arrived with an update (1.18: adSkip on Alt+Q), but the user
    // had already put this combo on another action of the same scope. Their
    // choice wins over our default: the new action stays without a key, otherwise
    // the popup would show a "conflict" on every open that the user never
    // created. An action reassigned by hand does not get here.
    for (var i = 0; i < ACTIONS.length; i++) {
      var a = ACTIONS[i];
      if (!a.def || Object.prototype.hasOwnProperty.call(stored, a.id)) continue;
      for (var j = 0; j < ACTIONS.length; j++) {
        var b = ACTIONS[j];
        if (b.id === a.id || b.scope !== a.scope || !Object.prototype.hasOwnProperty.call(stored, b.id)) continue;
        if (out[b.id] === a.def) { out[a.id] = ''; break; }
      }
    }
    return out;
  }

  // What to write to storage: only the differences from the defaults.
  function diff(map) {
    var out = {};
    for (var i = 0; i < ACTIONS.length; i++) {
      var id = ACTIONS[i].id;
      var value = normalize(map[id]);
      if (value === null) continue;
      if (value !== ACTIONS[i].def) out[id] = value;
    }
    return out;
  }

  // Who else uses this combo in the same scope. null - nobody.
  function conflict(map, id, combo) {
    var norm = normalize(combo);
    if (!norm) return null;
    var own = action(id);
    if (!own) return null;
    for (var i = 0; i < ACTIONS.length; i++) {
      var other = ACTIONS[i];
      if (other.id === id || other.scope !== own.scope) continue;
      if (normalize(map[other.id]) === norm) return other.id;
    }
    return null;
  }

  // All conflict pairs of the table - to check what is already saved.
  function conflicts(map) {
    var out = [];
    for (var i = 0; i < ACTIONS.length; i++) {
      for (var j = i + 1; j < ACTIONS.length; j++) {
        var a = ACTIONS[i];
        var b = ACTIONS[j];
        if (a.scope !== b.scope) continue;
        var ka = normalize(map[a.id]);
        if (ka && ka === normalize(map[b.id])) out.push([a.id, b.id]);
      }
    }
    return out;
  }

  // Which action an event triggers. With two actions on one combo
  // (the popup will not save such a table, but storage could be edited by hand)
  // the one higher in the list wins - predictable, not random.
  function find(map, e, scope) {
    for (var i = 0; i < ACTIONS.length; i++) {
      var a = ACTIONS[i];
      if (scope && a.scope !== scope) continue;
      if (matches(map[a.id], e)) return a.id;
    }
    return null;
  }

  root.SubtitleKeymap = {
    STORAGE_KEY: STORAGE_KEY,
    ACTIONS: ACTIONS,
    defaults: defaults,
    resolve: resolve,
    diff: diff,
    normalize: normalize,
    fromEvent: fromEvent,
    matches: matches,
    label: label,
    isMac: IS_MAC,
    isEdge: IS_EDGE,
    edgeText: edgeText,
    edgeDict: edgeDict,
    conflict: conflict,
    conflicts: conflicts,
    find: find,
    action: action
  };
})(typeof self !== 'undefined' ? self : this);
