// 1.21: words in Japanese and Chinese cues. TOKEN_RE takes \p{L}+, and
// a solid run of kanji/kana was one "word" - a hover translated the whole
// cue. Now such a piece is cut by Intl.Segmenter. The code is cut out of the real
// content.js. Exact boundaries depend on the ICU version, so the word count and
// stable words (私, 学生, 中文) are checked, not the full segmentation.
'use strict';

var u = require('./unit.js');
var check = u.check;

function api(sandbox) {
  var src = u.read('content.js');
  var code = u.slice(src, '/* ======================= 3. tokenizer', '/* ======================= 4. overlay-renderer');
  return u.run(code, sandbox || {}, '{ tokenize: tokenize }');
}

// Token snapshot from 1.20.1: scripts with spaces are cut as before.
var SNAPSHOT = [
  ["Don't worry, it's $1,200 - e.g. COVID-19 in the U.S.!",
    '[{"word":true,"text":"Don\'t"},{"word":false,"text":" "},{"word":true,"text":"worry"},{"word":false,"text":", "},{"word":true,"text":"it\'s"},{"word":false,"text":" "},{"word":false,"number":true,"text":"$1,200"},{"word":false,"text":" - "},{"word":true,"text":"e"},{"word":false,"text":"."},{"word":true,"text":"g"},{"word":false,"text":". "},{"word":true,"text":"COVID-19"},{"word":false,"text":" "},{"word":true,"text":"in"},{"word":false,"text":" "},{"word":true,"text":"the"},{"word":false,"text":" "},{"word":true,"text":"U"},{"word":false,"text":"."},{"word":true,"text":"S"},{"word":false,"text":".!"}]'],
  ['Ну что, по-русски: 3,5 рубля… «Привет»?',
    '[{"word":true,"text":"Ну"},{"word":false,"text":" "},{"word":true,"text":"что"},{"word":false,"text":", "},{"word":true,"text":"по-русски"},{"word":false,"text":": "},{"word":false,"number":true,"text":"3,5"},{"word":false,"text":" "},{"word":true,"text":"рубля"},{"word":false,"text":"… «"},{"word":true,"text":"Привет"},{"word":false,"text":"»?"}]'],
  ['שָׁלוֹם, צה"ל בארה"ב 50%',
    '[{"word":true,"text":"שָׁלוֹם"},{"word":false,"text":", "},{"word":true,"text":"צה\\"ל"},{"word":false,"text":" "},{"word":true,"text":"בארה\\"ב"},{"word":false,"text":" "},{"word":false,"number":true,"text":"50%"}]'],
  ['안녕하세요, 저는 학생입니다.',
    '[{"word":true,"text":"안녕하세요"},{"word":false,"text":", "},{"word":true,"text":"저는"},{"word":false,"text":" "},{"word":true,"text":"학생입니다"},{"word":false,"text":"."}]']
];

// Intl with a spy: which languages Segmenter received.
function spyIntl(langs) {
  function Segmenter(lang, opts) {
    langs.push(lang);
    return new Intl.Segmenter(lang, opts);
  }
  return { Segmenter: Segmenter };
}

u.suites.cjk = function () {
  var a = api();
  function toks(line, lang) { return a.tokenize(line, lang); }
  function words(line, lang) { return toks(line, lang).filter(function (t) { return t.word; }).map(function (t) { return t.text; }); }
  function joined(line, lang) { return toks(line, lang).map(function (t) { return t.text; }).join(''); }
  function has(list, w) { return list.indexOf(w) !== -1; }

  check(typeof Intl.Segmenter === 'function', 'Node has Intl.Segmenter (otherwise the test is not honest)');

  var ja = words('私は学生です');
  check(ja.length >= 3, '"私は学生です" - at least 3 words: ' + JSON.stringify(ja));
  check(has(ja, '私') && has(ja, '学生'), '"私は学生です" - has the words 私 and 学生: ' + JSON.stringify(ja));
  check(joined('私は学生です') === '私は学生です', '"私は学生です" - joined tokens == cue');

  var zh = words('我喜欢学习中文');
  check(zh.length >= 3, '"我喜欢学习中文" - at least 3 words: ' + JSON.stringify(zh));
  check(has(zh, '中文'), '"我喜欢学习中文" - has the word 中文: ' + JSON.stringify(zh));
  check(joined('我喜欢学习中文') === '我喜欢学习中文', '"我喜欢学习中文" - joined == cue');

  var ip = words('iPhoneを買った');
  check(has(ip, 'iPhone') && ip.length >= 2, '"iPhoneを買った" - iPhone is a separate word, like Latin before: ' + JSON.stringify(ip));
  check(joined('iPhoneを買った') === 'iPhoneを買った', '"iPhoneを買った" - joined == cue');

  var tk = toks('東京2024年');
  var nums = tk.filter(function (t) { return t.number; }).map(function (t) { return t.text; });
  check(nums.length === 1 && nums[0] === '2024', '"東京2024年" - 2024 is a number, not a word: ' + JSON.stringify(tk));
  check(has(words('東京2024年'), '東京'), '"東京2024年" - 東京 is a word');
  check(joined('東京2024年') === '東京2024年', '"東京2024年" - joined == cue');

  var q = '「はい、そうです。」';
  var qw = words(q);
  check(qw.length >= 2 && qw.every(function (w) { return !/[「」、。]/.test(w); }),
    '«' + q + '" - punctuation is neither words nor inside words: ' + JSON.stringify(qw));
  check(has(qw, 'はい'), '«' + q + '" - はい is a word');
  check(joined(q) === q, '«' + q + '" - joined == cue');

  // Bad samples.
  check(words('。。。').length === 0 && joined('。。。') === '。。。', '"。。。" - not a single word, the text is intact');
  var hw = words('Hello世界');
  check(has(hw, 'Hello') && has(hw, '世界'), '"Hello世界" - Hello and 世界 are different words: ' + JSON.stringify(hw));
  check(joined('Hello世界') === 'Hello世界', '"Hello世界" - joined == cue');
  check(has(words('COVID-19の検査'), 'COVID-19'), '"COVID-19の検査" - COVID-19 whole, as before');
  check(joined('COVID-19の検査、ok') === 'COVID-19の検査、ok', '"COVID-19の検査、ok" - joined == cue');

  SNAPSHOT.forEach(function (s) {
    var got = JSON.stringify(toks(s[0]));
    check(got === s[1], 'byte for byte as on 1.20.1: "' + s[0] + '»' + (got === s[1] ? '' : ' -> ' + got));
    check(JSON.stringify(toks(s[0], 'ja')) === s[1], 'track language ja does not touch a line without ideographs: "' + s[0] + '»');
  });

  // Segmentation language: kana -> ja, ideographs only -> zh, the track language wins.
  var langs = [];
  var spy = api({ Intl: spyIntl(langs) });
  spy.tokenize('私は学生です');
  check(langs[langs.length - 1] === 'ja', 'kana in the cue -> Segmenter("ja"): ' + JSON.stringify(langs));
  spy.tokenize('我喜欢学习中文');
  check(langs[langs.length - 1] === 'zh', 'ideographs only, no language -> Segmenter("zh"): ' + JSON.stringify(langs));
  var before = langs.length;
  spy.tokenize('東京大学', 'ja-JP');
  spy.tokenize('私は学生です', 'en');
  spy.tokenize('Hello world');
  check(langs.length === before, 'Segmenter is created once per language and is not needed for a line without ideographs: ' + JSON.stringify(langs));
  var jaLangs = [];
  api({ Intl: spyIntl(jaLangs) }).tokenize('東京大学', 'ja-JP');
  check(jaLangs.join() === 'ja', 'ideographs and track ja-JP -> Segmenter("ja"): ' + JSON.stringify(jaLangs));
  var zhLangs = [];
  api({ Intl: spyIntl(zhLangs) }).tokenize('私は学生です', 'zh');
  check(zhLangs.join() === 'ja', 'kana beats track language zh -> Segmenter("ja"): ' + JSON.stringify(zhLangs));
  // Regression check: 。、「」【】 have Hira/Kana in Script_Extensions -
  // a Chinese cue with punctuation does not become Japanese.
  ['我喜欢学习中文。', '他说：「你好」、再见', '【新闻】今天天气很好'].forEach(function (line) {
    var pl = [];
    api({ Intl: spyIntl(pl) }).tokenize(line);
    check(pl.join() === 'zh', 'Chinese line with 。、「」【】 -> Segmenter("zh"): ' + line + ' ' + JSON.stringify(pl));
  });
  var kl = [];
  api({ Intl: spyIntl(kl) }).tokenize('コーヒー、ください。');
  check(kl.join() === 'ja', 'katakana with punctuation -> Segmenter("ja"): ' + JSON.stringify(kl));

  // No Intl.Segmenter -> as before: a piece of ideographs is one word, no exceptions.
  var old = api({ Intl: {} });
  var ow = old.tokenize('私は学生です').filter(function (t) { return t.word; }).map(function (t) { return t.text; });
  check(ow.length === 1 && ow[0] === '私は学生です', 'without Intl.Segmenter - as on 1.20.1: ' + JSON.stringify(ow));
  var thrower = api({ Intl: { Segmenter: function () { throw new RangeError('no'); } } });
  var tw = thrower.tokenize('我喜欢学习中文').map(function (t) { return t.text; }).join('');
  check(tw === '我喜欢学习中文', 'Segmenter throws - the cue is intact, as before');
};

if (require.main === module) u.main(['cjk']);
