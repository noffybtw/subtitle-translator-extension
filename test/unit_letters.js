// 1.18: the language of a page selection from special Latin letters (webLatinGuess)
// and the card's guess order (webGuessLang): script, lang="uk"/"ja" within the
// script, letters, page lang, the site's subtitle language, English. The code
// is cut out of the real content.js.
'use strict';

var u = require('./unit.js');
var check = u.check;

function api() {
  var src = u.read('content.js');
  var code = [
    u.slice(src, '  function guessScriptLanguage(text) {', '  function isCommonWord(word) {'),
    u.slice(src, '  // The script of the language and of the text.', '  function wordTarget() {'),
    u.slice(src, '  /* ---- language of the selection by its letters (1.18)', '  var WEB_STYLE = [')
  ].join('\n');
  // langScript calls translator.normLang, and WORD_SCRIPTS is declared above the slice.
  var head = /  var CYRILLIC_LANGS = [^\n]*\n/.exec(src)[0] + u.slice(src, '  var WORD_SCRIPTS = {', '  var SCRIPT_OF = {');
  return u.run(head + code, {
    translator: { normLang: function (l) { return l ? String(l).trim().toLowerCase().split(/[-_]/)[0] || null : null; } }
  }, '{ guess: webLatinGuess, page: webGuessLang }');
}

// A synthetic Czech two-line selection (the shape of a real e-mail selection).
var CS_SAMPLE = 'Dobrý den,\nděkujeme za zprávu, odpovíme vám pravděpodobně už následující pracovní den.';

u.suites.letters = function () {
  var a = api();
  var g = a.guess;

  // Per language: a phrase and, where there is one, a single word.
  var CASES = [
    ['cs', CS_SAMPLE],
    ['cs', 'příští'],
    ['cs', 'Děkuji, už jsem to dostal.'],
    ['sk', 'Ďakujem, ľudia sú tu veľmi milí.'],
    ['sk', 'ľúbim'],
    ['pl', 'Dzień dobry, jak się masz?'],
    ['pl', 'Łódź jest dużym miastem w Polsce.'],
    ['pl', 'źródło'],
    ['de', 'Die Straße ist heute für Fußgänger geschlossen.'],
    ['de', 'Grüße'],
    ['hu', 'Köszönöm szépen, ez nagyon jó idő.'],
    ['hu', 'erőművű'],
    ['ro', 'Bună ziua, ce mai faceți?'],
    ['ro', 'Mulțumesc pentru ajutor, ești foarte amabil.'],
    ['tr', 'Günaydın, nasılsın? Bugün hava çok güzel.'],
    ['tr', 'teşekkürler'],
    ['es', '¿Dónde está la estación de tren?'],
    ['es', 'La niña juega en el jardín.'],
    ['es', 'mañana'],
    ['pt', 'Não sei onde ficam as informações.'],
    ['pt', 'não'],
    ['vi', 'Xin chào, bạn khỏe không?'],
    ['vi', 'Cảm ơn bạn rất nhiều.'],
    ['lt', 'Ačiū, viskas gerai, ėjau namo.']
  ];
  CASES.forEach(function (c) {
    var got = g(c[1]);
    check(got === c[0], 'letters: "' + c[1].replace(/\n/g, ' / ') + '» -> ' + c[0] + ' (got ' + got + ')');
  });
  // The same phrases in upper case and in NFD (letter + mark separately) - the same answer.
  check(g(CS_SAMPLE.toUpperCase()) === 'cs', 'upper case - the same answer');
  check(g(CS_SAMPLE.normalize('NFD')) === 'cs', 'NFD (letter and mark separately) - the same answer');

  // No unambiguous letters - no guess: the old path remains.
  var NONE = [
    ['plain ASCII', 'The committee reached a unanimous verdict.'],
    ['ASCII Czech without special letters', 'smlouvu'],
    ['café in English', 'We met at a small café near the station.'],
    ['naïve in English', 'That was a naïve thing to say.'],
    ['Müller in English', 'The report was written by Thomas Müller last year.'],
    ['a single Müller', 'Müller'],
    ['a single café', 'café'],
    ['Dvořák + café in English', 'We had coffee at the café and listened to Dvořák.'],
    ['Łódź in English', 'She moved to Łódź after the war ended.'],
    ['Straße in English', 'I walked down the Straße to the old church.'],
    ['one ß in five words (threshold 1/4)', 'Die Straße ist heute geschlossen.'],
    ['German without ß (ä ö ü exist in other languages too)', 'Ich möchte über die Brücke gehen.'],
    ['Spanish without ñ ¿ ¡ (á é are in many)', 'Está aquí.'],
    ['Czech with a German surname (the letters disagree)', 'Pan Müller převzal zásilku.'],
    ['Danish/Norwegian (ø æ in both)', 'Jeg kører hjem på søndag.'],
    ['Finnish (ä ö are not special)', 'Hyvää päivää, mitä kuuluu?'],
    ['Latvian - not a translator language', 'Paldies, viss ir kārtībā.']
  ];
  NONE.forEach(function (c) {
    var got = g(c[1]);
    check(got === null, 'no guess: ' + c[0] + ' (got ' + got + ')');
  });

  // 1.18: 3-5 words need two words with non-ASCII letters (one of them with
  // a letter of the language's own). One loanword in a short English phrase does
  // not change the language, the old path decides.
  [
    'See you, Łukasz',
    'I love Dvořák',
    'I said mañana',
    'We love São Paulo',
    'Thanks Gdańsk team'
  ].forEach(function (t) {
    var got = g(t);
    check(got === null, 'one loanword in 3-5 words - no guess: "' + t + '" (got ' + got + ')');
    check(a.page(t, 'en', '', 'en') === 'en', 'C2: «' + t + '" on lang="en" - English (the old path)');
  });
  [
    ['cs', 'Děkuji, mám se dobře'],
    ['pl', 'Dzień dobry, jak się masz'],
    ['pt', 'Já não sei nada'],
    ['es', '¿Dónde está el baño?'],
    ['cs', 'Thanks, Dvořák']
  ].forEach(function (c) {
    var got = g(c[1]);
    check(got === c[0], 'the guess stays: "' + c[1] + '» -> ' + c[0] + ' (got ' + got + ')');
  });

  // webGuessLang order: (text, page lang, site subtitle language, fallback).
  var P = a.page;
  check(P(CS_SAMPLE, 'ru', '', 'en') === 'cs', 'Czech sample on lang="ru" - Czech by its letters');
  check(P(CS_SAMPLE, 'en', '', 'en') === 'cs', 'letters beat a lang="en" page (a mail UI in English)');
  check(P('The committee reached a verdict.', 'cs', '', 'en') === 'cs', 'ASCII on lang="cs" - the page language, as in 1.16');
  check(P('The committee reached a verdict.', 'ru', '', 'en') === 'en', 'ASCII on lang="ru" - English, as in 1.17');
  check(P('The committee reached a verdict.', 'ru', 'de', 'en') === 'de', 'ASCII: the site subtitle language in Latin script');
  check(P('smlouvu', 'ru', '', 'en') === 'en', 'one word without special letters on lang="ru" - English (the detector refines it by the sentence)');

  // Cyrillic on lang="uk" and ideographs on lang="ja".
  check(P('мова', 'uk', '', 'en') === 'uk', 'lang="uk": a shared word - Ukrainian');
  check(P('так', 'uk', '', 'en') === 'uk', 'lang="uk": a shared word - Ukrainian');
  check(P('мова', 'ru', '', 'en') === 'ru', 'reverse: a shared word on lang="ru" - Russian');
  check(P('мова', '', '', 'en') === 'ru', 'reverse: a shared word without lang - Russian, as before');
  check(P('мы были', 'uk', '', 'en') === 'ru', 'lang="uk", but a Russian-only letter - Russian');
  check(P('это', 'uk', '', 'en') === 'ru', 'lang="uk", but a Russian-only letter - Russian');
  check(P('объявление', 'uk', '', 'en') !== 'uk', 'lang="uk", but the hard sign - not Ukrainian (hard sign without Russian-only letters is Bulgarian, as before)');
  check(P('ещё', 'uk', '', 'en') === 'ru', 'lang="uk", but a Russian-only letter - Russian');
  check(P('їжак', 'ru', '', 'en') === 'uk', 'Ukrainian-only letters - Ukrainian on any page');
  check(P('銀行', 'ja', '', 'en') === 'ja', 'lang="ja": ideographs only - Japanese');
  check(P('銀行', 'zh', '', 'en') === 'zh', 'reverse: ideographs on lang="zh" - Chinese');
  check(P('銀行', 'en', '', 'en') === 'zh', 'reverse: ideographs on lang="en" - Chinese, as before');
  check(P('ぎんこう', 'zh', '', 'en') === 'ja', 'kana - Japanese on any page');
};

if (require.main === module) u.main(['letters']);
