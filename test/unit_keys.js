// Keys by the printed letter: QWERTZ, AZERTY, Dvorak; a Mac with ⌥ and other alphabets - by position.
// The real extension/keymap.js in a vm, events are {key, code, modifiers} as those layouts send them.
//   node test/unit_keys.js            (ST_EXT=<extension folder> - another build)
'use strict';
const fs = require('fs'), path = require('path'), vm = require('vm');
const u = require('./unit.js');
const check = u.check;
const EXT = process.env.ST_EXT || path.join(__dirname, '..', 'extension');
const SRC = fs.readFileSync(path.join(EXT, 'keymap.js'), 'utf8');
function load(platform) {
  const box = { navigator: { platform, userAgent: platform === 'MacIntel' ? 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)' : 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } };
  box.self = box;
  vm.runInNewContext(SRC, box);
  return box.SubtitleKeymap;
}
const alt = (key, code) => ({ key, code, altKey: true, ctrlKey: false, shiftKey: false, metaKey: false });
const WIN = load('Win32'), MAC = load('MacIntel');
const hits = (KM, combo, e) => KM.matches(combo, e);

u.suites.printed_keys = function () {
  console.log('== Windows, the letter on the key');
  for (const [name, letter, key, code] of [
    ['QWERTZ Z', 'Z', 'z', 'KeyY'], ['QWERTZ Y', 'Y', 'y', 'KeyZ'],
    ['AZERTY A', 'A', 'a', 'KeyQ'], ['AZERTY Q', 'Q', 'q', 'KeyA'],
    ['AZERTY Z', 'Z', 'z', 'KeyW'], ['AZERTY W', 'W', 'w', 'KeyZ'],
    ['Dvorak S', 'S', 's', 'Semicolon'], ['QWERTY S', 'S', 's', 'KeyS'], ['Caps S', 'S', 'S', 'KeyS'],
  ]) {
    check(hits(WIN, 'Alt+Key' + letter, alt(key, code)), name + ': the printed letter works');
    if (code !== 'Key' + letter && /^Key/.test(code)) check(!hits(WIN, 'Alt+' + code, alt(key, code)), name + ': the letter QWERTY has in this place (' + code + ') does not');
    check(WIN.fromEvent(alt(key, code)) === 'Alt+Key' + letter, name + ': recorded in the popup as ' + WIN.fromEvent(alt(key, code)));
  }
  // On AZERTY and QWERTZ every letter finds its own single action, in both scopes.
  const map = WIN.defaults();
  for (const [name, swap] of [['QWERTZ', { Z: 'Y', Y: 'Z' }], ['AZERTY', { A: 'Q', Q: 'A', Z: 'W', W: 'Z', M: 'Semicolon' }]]) {
    const bad = [];
    for (const id in map) {
      const m = /^Alt\+Key([A-Z])$/.exec(map[id]);
      if (!m) continue;
      const to = swap[m[1]] || m[1];
      const got = WIN.find(map, alt(m[1].toLowerCase(), to.length === 1 ? 'Key' + to : to), WIN.ACTIONS.filter((a) => a.id === id)[0].scope);
      if (got !== id) bad.push(map[id] + ' -> ' + got);
    }
    check(!bad.length, name + ': all defaults go by their own letters ' + bad.join(', '));
  }
  console.log('== non-Latin letters and digits - by position, as before');
  check(hits(WIN, 'Alt+KeyS', alt('ы', 'KeyS')), 'Russian layout: the key in the place of S is Alt+S');
  check(hits(WIN, 'Alt+KeyS', alt('σ', 'KeyS')), 'Greek: by position');
  check(hits(WIN, 'Alt+Digit1', alt('&', 'Digit1')), 'AZERTY: a digit without Shift - by position');
  check(WIN.fromEvent(alt('ы', 'KeyS')) === 'Alt+KeyS', 'recorded on a Russian layout - Alt+S');
  console.log('== Mac with ⌥');
  for (const [letter, key] of [['E', 'Dead'], ['E', '´'], ['S', 'ß'], ['A', 'å'], ['Z', 'Ω'], ['R', '®'], ['D', '∂'], ['T', '†']]) {
    check(hits(MAC, 'Alt+Key' + letter, alt(key, 'Key' + letter)), '⌥' + letter + ' ("' + key + '")');
  }
  check(hits(MAC, 'Alt+KeyS', alt('s', 'KeyS')), '⌥S, the letter is not replaced');
  check(hits(MAC, 'Alt+KeyS', alt('x', 'KeyS')), '⌥S, the layout types another Latin letter - by position');
};

if (require.main === module) u.main('printed_keys');
