// 1.20: smooth cue fade-in. The rule "is this a new
// cue" is the pure function subFadeNew of the original userscript (in
// content.js it is the same, the extension build copies it). The fade itself is checked in a browser test.
'use strict';

var u = require('./unit.js');
var check = u.check;

u.suites.fade_1311 = function () {
  var src = u.read('content.js');
  var code = u.slice(src, '  var SUB_FADE_MS = 150;', '  // Calls paint with the text it draws');
  var api = u.run(code, {}, '{ fresh: subFadeNew, MS: SUB_FADE_MS, MIN: SUB_FADE_MIN_SHOWN_MS, GAP: SUB_FADE_GAP_MS }');
  var F = api.fresh;
  var long = 2000;

  check(api.MS === 150 && api.MIN === 300 && api.GAP === 500, 'fade-in 150 ms; shorter than 300 ms - fast change; a gap up to 500 ms - the same cue');
  check(F('', 'Hello there.', 0) === true, 'after a gap between cues - fade-in');
  check(F('Hello there.', 'Something else.', long) === true, 'another cue right after the previous one - fade-in');
  check(F('Hello there.', '', long) === false, 'the cue is gone - nothing to fade in');
  check(F('Hello there.', 'Something else.', 120) === false, 'the previous one stayed 120 ms - fast change, no fade-in (no blinking)');
  check(F('Hello there.', 'Something else.', api.MIN) === true, 'exactly 300 ms - already a normal change');
  // YouTube live subtitles: they add word by word and scroll lines.
  check(F('so I went', 'so I went to the', long) === false, 'the cue grows word by word - no fade-in');
  check(F('so I went to the\nstore yesterday', 'store yesterday\nand bought', long) === false, 'lines scrolled up - no fade-in');
  check(F('so I went to the\nstore yesterday', 'so I went to the', long) === false, 'the cue got shorter (a line removed) - no fade-in');
  check(F('A\nB', 'C\nD', long) === true, 'two new lines - a new cue');
  check(F(' \nB', ' \nD', long) === true, 'empty lines do not count as shared');
  check(F('Hello there.', 'Hello there.', long) === false, 'the same cue - no fade-in');
};

if (require.main === module) u.main(['fade_1311']);
