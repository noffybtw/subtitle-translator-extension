// Subtitle Translator - service worker.
// Two jobs: translation for content scripts, which have no Translator in the isolated world,
// and explaining a word in context through the Prompt API (Gemini Nano) - Chrome does not give that
// to content scripts at all, only to backgrounds and extension pages.

'use strict';

// 1.20. Feedback page on uninstall - the developer's site, separate from the extension.
// Only the version goes into the link: no language, no id, no settings, no counters.
const UNINSTALL_URL = 'https://yaroslavkostyk.space/subtitle-translator/uninstall/';

// Set on every worker start: the browser stores the URL, but the version changes
// with an update, and onInstalled may not arrive in stripped-down builds and stubs.
function setUninstallPage() {
  try {
    const url = UNINSTALL_URL + '?v=' + encodeURIComponent(chrome.runtime.getManifest().version);
    const p = chrome.runtime.setUninstallURL(url);
    if (p && typeof p.catch === 'function') p.catch(() => {});
  } catch (e) { /* no API (old Chromium, test stub) - simply no page */ }
}
setUninstallPage();

const LANG_NAMES = {
  ru: 'Russian', uk: 'Ukrainian', en: 'English', de: 'German',
  es: 'Spanish', fr: 'French', pl: 'Polish', tr: 'Turkish'
};

// The table covered 8 of the 39 languages, and for the rest the explanation came
// in English whatever the user picked. The browser itself knows the language name.
function langName(code) {
  const low = String(code || '').toLowerCase();
  if (LANG_NAMES[low]) return LANG_NAMES[low];
  try {
    const name = new Intl.DisplayNames(['en'], { type: 'language' }).of(low);
    if (name && name.toLowerCase() !== low) return name;
  } catch (e) { /* engine without Intl.DisplayNames */ }
  return 'English';
}

/* ---------------- wait limits ----------------
   Without them a hung create() stays in the cache forever: the next request waits for the same
   promise, keepalive stops the browser from killing the worker, and the screen shows "…". */

const TIMEOUT = {
  create: 300000,     // this long without download progress, not the whole download: a slow network is not a refusal
  translate: 20000,
  explain: 60000,
  deep: 30000,         // phrase translation by the model: shorter than an explanation, but not instant
  net: 15000
};

// beats - a pack download: every progress event calls everything in the set, and the limit starts over.
function withTimeout(promise, ms, label, beats) {
  let timer = null;
  let arm = null;
  const guard = new Promise((_, reject) => {
    arm = () => {
      clearTimeout(timer);
      timer = setTimeout(() => reject(new Error('timeout: ' + label)), ms);
    };
    arm();
  });
  if (beats) beats.add(arm);
  return Promise.race([promise, guard]).finally(() => {
    clearTimeout(timer);
    if (beats) beats.delete(arm);
  });
}

/* ---------------- translator ---------------- */

const translators = new Map(); // "en|ru" -> Promise<Translator>

// Language pack download progress, when Chrome downloads it here and not in the frame.
// The event arrives here, not in the frame: the translation card on a site showed "…"
// for the whole download. The frame asks for progress itself (sub-progress) while waiting for sub-create:
// that reuses the existing message exchange, without chrome.tabs.
const progress = new Map();    // "en|ru" -> 0..100, not rounded: half a percent is progress too

function getTranslator(src, tgt) {
  const key = src + '|' + tgt;
  if (!translators.has(key)) {
    const beats = new Set();
    const made = Translator.create({
      sourceLanguage: src,
      targetLanguage: tgt,
      monitor(m) {
        m.addEventListener('downloadprogress', (e) => {
          progress.set(key, (e.loaded || 0) * 100);
          beats.forEach((arm) => arm());
        });
      }
    });
    const p = withTimeout(made, TIMEOUT.create, 'translator create', beats)
      .catch((err) => { translators.delete(key); progress.delete(key); throw err; });
    p.catch(() => {});         // sub-create waits for p.late, and the rejection of p would be left unhandled
    // The pack arrived after the limit - the instance is not thrown away, the next translation uses it.
    made.then((t) => {
      progress.delete(key);
      if (!translators.has(key)) translators.set(key, Promise.resolve(t));
    }, () => progress.delete(key));
    // For the content script (sub-create): it shows the time-out itself, but it needs the answer even when it is late.
    p.late = () => withTimeout(made, 2 * TIMEOUT.create, 'translator create', beats);
    translators.set(key, p);
  }
  return translators.get(key);
}

function createLate(src, tgt) {
  const p = getTranslator(src, tgt);
  return p.late ? p.late() : p;
}

// A Translator instance dies together with the model service (restart, low
// memory), and after that every translate() answers "Other generic failures occurred.".
// Such an instance used to live in the cache until the worker was unloaded. Now a failed
// translate() evicts it from the cache, and the translation is retried once on a fresh one.
// A failed create() (language pair, model download) is not retried: getTranslator has already removed
// it from the cache, and waiting for the download a second time would not help.
async function translateText(src, tgt, text) {
  const key = src + '|' + tgt;
  const pending = getTranslator(src, tgt);
  const t = await pending;
  try {
    return await withTimeout(t.translate(text), TIMEOUT.translate, 'translate');
  } catch (err) {
    if (translators.get(key) === pending) translators.delete(key);
    if (/^timeout: /.test(String(err && err.message))) throw err;
    const again = getTranslator(src, tgt);
    const fresh = await again;
    try {
      return await withTimeout(fresh.translate(text), TIMEOUT.translate, 'translate');
    } catch (err2) {
      // The fresh one failed too - do not keep it in the cache: the next request starts from scratch.
      if (translators.get(key) === again) translators.delete(key);
      throw err2;
    }
  }
}

/* ---------------- language detector ----------------
   Subtitles without a language label are identified by the Language Detector API. In a frame Chrome
   downloads its model only after a user gesture, while here, in the service worker,
   no gesture is needed - so the content script comes here when it cannot do it itself. */

let detectorPromise = null;

function getDetector() {
  if (typeof LanguageDetector === 'undefined') return Promise.reject(new Error('no-detector'));
  if (!detectorPromise) {
    detectorPromise = withTimeout(LanguageDetector.availability(), TIMEOUT.net, 'detector availability')
      .then((avail) => {
        if (avail === 'unavailable') throw new Error('detector-unavailable');
        return withTimeout(LanguageDetector.create(), TIMEOUT.create, 'detector create');
      })
      .catch((err) => { detectorPromise = null; throw err; });
  }
  return detectorPromise;
}

async function detectLanguage(text) {
  const detector = await getDetector();
  const list = await withTimeout(detector.detect(String(text || '').slice(0, 2000)), TIMEOUT.translate, 'detect');
  // The message needs a plain object, and the content script needs only the top candidates.
  return Array.from(list || []).slice(0, 3).map((r) => ({
    detectedLanguage: r.detectedLanguage,
    confidence: r.confidence
  }));
}

/* ---------------- Prompt API ---------------- */

let basePromise = null;

function getModel() {
  if (typeof LanguageModel === 'undefined') {
    // Machine code: the content script builds the user-facing text in the user's language.
    return Promise.reject(new Error('no-prompt-api'));
  }
  if (!basePromise) {
    // 'unavailable' is Chrome's own verdict about the device: the model lacks
    // video memory, RAM or disk space, or a policy blocks it. create()
    // then fails with a vague NotSupportedError, while the user needs the reason -
    // hence a machine code; the content script builds the text in the user's language.
    basePromise = withTimeout(LanguageModel.availability(), TIMEOUT.net, 'model availability')
      .then((avail) => {
        if (avail === 'unavailable') throw new Error('model-unavailable');
        return withTimeout(LanguageModel.create(), TIMEOUT.create, 'model create');
      })
      .catch((err) => { basePromise = null; throw err; });
  }
  return basePromise;
}

async function explain(word, sentence, target) {
  const base = await getModel();
  // A fresh context per request: prompt() on a shared session accumulates history.
  const session = base.clone ? await base.clone() : base;
  const target_ = langName(target);
  // Explain the phrase, not the word: the tooltip already showed the literal word translation,
  // what stays unclear is the whole line - especially with idioms and slang.
  const prompt =
    'Subtitle line: "' + (sentence || word) + '"\n' +
    'Reply in ' + target_ + ', exactly two parts:\n' +
    '1) A natural, idiomatic ' + target_ + ' translation of the whole line. Never literal: ' +
    'if the line contains an idiom, slang or a phrasal verb, translate its real meaning.\n' +
    '2) Only if there IS an idiom, slang or a phrasal verb: one short sentence explaining it.\n' +
    'No labels, no numbering, no preamble, no quotes.';
  try {
    return await withTimeout(session.prompt(prompt), TIMEOUT.explain, 'explain');
  } finally {
    if (session !== base && session.destroy) session.destroy();
  }
}

/* ---------------- DeepL ---------------- */

function getDeeplKey() {
  return new Promise((resolve) => {
    chrome.storage.local.get(['subtitle-translator:deeplKey'], (items) => {
      resolve(String(items['subtitle-translator:deeplKey'] || '').trim());
    });
  });
}

// DeepL codes differ from Chrome codes: Norwegian is NB there, and English
// as a target needs a variant. The source does not accept variants.
const DEEPL_LANG = { no: 'NB', nb: 'NB', he: 'HE', 'zh-hant': 'ZH-HANT' };
const DEEPL_TARGET_ONLY = { en: 'EN-US' };

function deeplLang(code, isSource) {
  const low = String(code || '').toLowerCase();
  if (!isSource && DEEPL_TARGET_ONLY[low]) return DEEPL_TARGET_ONLY[low];
  if (DEEPL_LANG[low]) return isSource && low === 'zh-hant' ? 'ZH' : DEEPL_LANG[low];
  return low.split('-')[0].toUpperCase();
}

// Languages that DeepL /v2/translate accepts without a beta flag. Of the extension's 39 languages
// these are missing: hr, hi, bn, mr, ta, te, kn. Such a language used to cost an
// HTTP 400 and a two-minute key pause for all phrases; now a request with it goes
// straight to Chrome Translator, and the key keeps working. The card on sites lets the user
// pick any of the 39 languages, so both the target and the source are checked.
const DEEPL_TARGETS = ['ar', 'bg', 'cs', 'da', 'de', 'el', 'en', 'es', 'et', 'fi', 'fr', 'he', 'hu',
  'id', 'it', 'ja', 'ko', 'lt', 'lv', 'nb', 'no', 'nl', 'pl', 'pt', 'ro', 'ru', 'sk', 'sl', 'sv', 'th',
  'tr', 'uk', 'vi', 'zh', 'zh-hant'];

function deeplSupports(code) {
  const low = String(code || '').toLowerCase();
  return DEEPL_TARGETS.indexOf(low) !== -1 || DEEPL_TARGETS.indexOf(low.split('-')[0]) !== -1;
}

// ":fx" at the end marks the keys of the free plans: both the old Free and the current Developer.
function deeplHost(key) {
  return key.endsWith(':fx') ? 'https://api-free.deepl.com' : 'https://api.deepl.com';
}

// The response code is for the caller, not only for the user: it decides whether
// a retry makes sense.
function deeplError(status) {
  const err = new Error('DeepL HTTP ' + status);
  err.status = status;
  return err;
}

// Refusals that will not go away by themselves: 451 - DeepL does not serve the country, 456 - the
// character quota is used up (on Developer it is one-time), 401/403 - the key is revoked or wrong. Everything else (429, 5xx,
// network drop) is temporary.
function deeplPermanent(status) {
  return status === 451 || status === 456 || status === 401 || status === 403;
}

// While the pause is on, DeepL is not called at all. Without it every phrase would pay
// a network timeout (15 seconds) for a key that will surely not answer. The pause is tied
// to the key itself: paste another one and it stops applying at once.
const DEEPL_PAUSE = { permanent: 3600000, temporary: 120000 };
let deeplPause = { key: '', until: 0 };

function deeplOnHold(key) {
  return deeplPause.key === key && Date.now() < deeplPause.until;
}

async function deeplTranslate(text, src, tgt, key) {
  const res = await fetch(deeplHost(key) + '/v2/translate', {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT.net),
    headers: { 'Authorization': 'DeepL-Auth-Key ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: [text],
      source_lang: deeplLang(src, true),
      target_lang: deeplLang(tgt, false)
    })
  });
  if (!res.ok) throw deeplError(res.status);
  const data = await res.json();
  return data.translations[0].text;
}

async function deeplUsage() {
  const key = await getDeeplKey();
  if (!key) throw new Error('no key');
  const res = await fetch(deeplHost(key) + '/v2/usage', {
    signal: AbortSignal.timeout(TIMEOUT.net),
    headers: { 'Authorization': 'DeepL-Auth-Key ' + key }
  });
  if (!res.ok) throw deeplError(res.status);
  // The key answers again - lift the pause. The popup calls usage on every open,
  // so that is the "check again" button.
  deeplPause = { key: '', until: 0 };
  return res.json();
}

/* ---------------- phrase through the built-in model ----------------
   Translator translates literally and trips over an idiom exactly where people
   select a phrase. The Prompt API understands it but answers in seconds, not instantly,
   so it translates only what the user saved: Alt+A, mouse drag
   and filling in the translation of an already saved phrase. The line translation in the
   tooltip fires on every hover and stays on the fast path. */

// The model likes to wrap the answer in quotes or add a second variant. Take
// the first line and strip quotes; anything that does not look like a translation is dropped -
// better let Translator answer than have the model send reasoning.
function tidyPhrase(out, source) {
  let text = String(out || '').trim().split('\n')[0].trim();
  text = text.replace(/^["'\u00ab\u201c\u2018]+/, '').replace(/["'\u00bb\u201d\u2019]+$/, '').trim();
  if (!text) return '';
  // Three times longer than the original is an explanation, not a translation.
  if (text.length > Math.max(80, source.length * 3)) return '';
  return text;
}

async function phraseByModel(text, tgt) {
  if (typeof LanguageModel === 'undefined') throw new Error('no-prompt-api');
  // The model is not downloaded - do not pull it for one phrase: the download takes minutes,
  // and saving a word would hang all that time.
  const ready = await withTimeout(LanguageModel.availability(), TIMEOUT.net, 'model availability');
  if (ready !== 'available') throw new Error('model-not-ready');

  const base = await getModel();
  const session = base.clone ? await base.clone() : base;
  const prompt =
    'Translate this subtitle phrase into ' + langName(tgt) + ':\n' +
    '"' + text + '"\n' +
    'Give its real meaning, never a word-for-word rendering: if it is an idiom, ' +
    'slang or a phrasal verb, translate what it actually means.\n' +
    'Reply with the translation only - no quotes, no notes, no alternatives.';
  try {
    const out = await withTimeout(session.prompt(prompt), TIMEOUT.deep, 'deep phrase');
    const clean = tidyPhrase(out, text);
    if (!clean) throw new Error('empty-model-answer');
    return clean;
  } finally {
    if (session !== base && session.destroy) session.destroy();
  }
}

// Phrase translation: DeepL if there is a key (it understands idioms), otherwise Chrome Translator.
//
// The fallback is required. A key can stop working at any moment - quota
// used up, revoked, network gone, or DeepL simply does not serve the country (451). Such
// a key used to break phrase translation entirely: a saved broken key was worse
// than none. Now a DeepL refusal only means a literal translation from Chrome.
async function phrase(text, src, tgt, deep) {
  const key = await getDeeplKey();
  if (key && !deeplOnHold(key) && deeplSupports(tgt) && deeplSupports(src)) {
    try {
      return await deeplTranslate(text, src, tgt, key);
    } catch (err) {
      const status = err && err.status;
      deeplPause = {
        key: key,
        until: Date.now() + (deeplPermanent(status) ? DEEPL_PAUSE.permanent : DEEPL_PAUSE.temporary)
      };
      console.warn('DeepL отказал, фразу переводит Chrome:', String(err && err.message || err));
    }
  }
  // Try to translate a saved phrase with the model: it is the only path to an idiom
  // for those without DeepL. If it fails, silently fall back to Translator.
  if (deep) {
    try {
      return await phraseByModel(text, tgt);
    } catch (err) {
      console.warn('Модель фразу не перевела, переводит Translator:', String(err && err.message || err));
    }
  }
  if (typeof Translator !== 'undefined') return translateText(src, tgt, text);
  throw new Error('no-engine');
}

/* ---------------- 1.21: typing translation and "by meaning" ----------------
   New message types: type-translate (text the user typed into a field on a
   site), type-back (back-translation for checking), sense (a word in a subtitle line).
   They go to DeepL ONLY when msg.deepl === true: the decision is made by features.js
   ('deepl-user-text') at the sender; the worker does not load it (the build check rejects
   importScripts) and does not decide itself. Without deepl: true the key is not even read.
   Messages come only from our own contexts (onMessage, not onMessageExternal).

   Typed text arrives in one of the two typing-core.js forms:
   - xml: false - protected parts (URL, @mention, code, emoji) already replaced with placeholders ⟦n⟧;
   - xml: true  - protected parts in <x>…</x> pieces, text outside them escaped (&amp; &lt; &gt;).
   The worker understands both: entities outside <x> are decoded exactly once, lines (\n) are split
   only outside <x> - a multi-line code block stays one piece. Chrome gets a string
   where each <x>…</x> is replaced with a placeholder ⟦n⟧, and the pieces are put back byte for byte;
   DeepL gets the same <x>…</x> with ignore_tags, without a second escaping. In the answer text outside <x>
   is raw (not escaped), and the <x>…</x> pieces are exactly the ones that came in. */

const X_SPAN = /<x>[\s\S]*?<\/x>/g;
const X_SPLIT = /(<x>[\s\S]*?<\/x>)/;
const HAS_LETTER = /\p{L}/u;
const PLACEHOLDER = /⟦(\d+)⟧/g;
// Typed language on "auto": a detector that did not answer within 5 s or is not sure is not awaited
// and not guessed - refusal no-source, the user picks the "from" language.
const DETECT_MS = 5000;
const DETECT_MIN = 0.5;

function baseLang(code) {
  return String(code || '').toLowerCase().split('-')[0];
}

function sameLang(a, b) {
  return !!a && baseLang(a) === baseLang(b);
}

// Entities that typing-core sets in the xml form. One pass: &amp;lt; -> &lt;.
function decodeOutside(s) {
  return s.replace(/&(amp|lt|gt);/g, (m, name) => ({ amp: '&', lt: '<', gt: '>' })[name]);
}

// Text for an answer without translation: raw outside <x>, <x> pieces as they came.
function plainText(text) {
  return String(text).split(X_SPLIT).map((part, i) => (i % 2 ? part : decodeOutside(part))).join('');
}

// Is there anything to translate: letters outside the protected parts. Only emoji, numbers and links - no,
// and the translator is not called at all.
function hasWords(text) {
  return HAS_LETTER.test(decodeOutside(String(text).replace(X_SPAN, ' ')));
}

// Text -> lines; a line is a list of pieces { text } (as it came) and { span } (<x>…</x>).
function typedLines(text) {
  const lines = [[]];
  String(text).split(X_SPLIT).forEach((part, i) => {
    if (i % 2) { lines[lines.length - 1].push({ span: part }); return; }
    part.split('\n').forEach((piece, j) => {
      if (j) lines.push([]);
      if (piece) lines[lines.length - 1].push({ text: piece });
    });
  });
  return lines;
}

function plainLine(line) {
  return line.map((s) => (s.span !== undefined ? s.span : decodeOutside(s.text))).join('');
}

function lineHasWords(line) {
  return line.some((s) => s.text !== undefined && HAS_LETTER.test(decodeOutside(s.text)));
}

// Language of the typed text on "auto". null - unknown: no detector, it failed, did not
// answer within DETECT_MS, answered und or is less sure than DETECT_MIN.
async function typedSource(text) {
  try {
    const sample = decodeOutside(String(text).replace(X_SPAN, ' ')).replace(PLACEHOLDER, ' ');
    const list = await withTimeout(detectLanguage(sample), DETECT_MS, 'detect source');
    let top = null;
    for (const r of list || []) {
      if (r && r.detectedLanguage && (!top || r.confidence > top.confidence)) top = r;
    }
    if (!top || top.detectedLanguage === 'und' || !(top.confidence >= DETECT_MIN)) return null;
    return String(top.detectedLanguage);
  } catch (e) {
    return null;
  }
}

// Design rule: a language pack is downloaded only on an explicit user action, not from typing
// letters. Translator.create starts the download - so without download: true the pair must
// already be downloaded, otherwise refuse with need-pack:<src>-<tgt> without create.
async function packReady(msg, src, tgt) {
  if (typeof Translator === 'undefined') throw new Error('no-engine');
  if (msg.download === true) return;
  let avail = '';
  try {
    avail = await withTimeout(Translator.availability({ sourceLanguage: src, targetLanguage: tgt }),
      TIMEOUT.net, 'translator availability');
  } catch (e) { avail = ''; }
  if (avail !== 'available') throw new Error('need-pack:' + src + '-' + tgt);
}

// A piece without protected parts: the translator trims edge spaces - put them back ourselves.
async function chromePiece(src, tgt, piece) {
  if (!HAS_LETTER.test(piece)) return piece;
  const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(piece);
  return m[1] + await translateText(src, tgt, m[2]) + m[3];
}

async function chromeLine(src, tgt, line) {
  if (!lineHasWords(line)) return plainLine(line);
  const spans = line.filter((s) => s.span !== undefined).map((s) => s.span);
  if (!spans.length) return chromePiece(src, tgt, plainLine(line));
  // Each <x>…</x> becomes a placeholder; numbers continue after the ⟦n⟧ already in the text.
  let first = 0;
  for (const s of line) {
    if (s.text !== undefined) for (const m of s.text.matchAll(PLACEHOLDER)) first = Math.max(first, +m[1] + 1);
  }
  const marks = spans.map((_, i) => '⟦' + (first + i) + '⟧');
  let k = 0;
  const input = line.map((s) => (s.span !== undefined ? marks[k++] : decodeOutside(s.text))).join('');
  const whole = await chromePiece(src, tgt, input);
  if (marks.every((m) => whole.split(m).length === 2)) {
    return marks.reduce((out, m, i) => out.replace(m, () => spans[i]), whole);
  }
  // The translator ate or duplicated a placeholder - translate the pieces between the protected parts.
  const out = [];
  for (const s of line) out.push(s.span !== undefined ? s.span : await chromePiece(src, tgt, decodeOutside(s.text)));
  return out.join('');
}

async function chromeText(src, tgt, text) {
  if (typeof Translator === 'undefined') throw new Error('no-engine');
  const out = [];
  for (const line of typedLines(text)) out.push(await chromeLine(src, tgt, line));
  return out.join('\n');
}

// tag_handling: 'xml' - the text for DeepL must be XML. The xml form is already escaped,
// so only what would break XML is escaped: a bare & (not an entity), < and >.
// For escaped text this changes nothing - there is no second escaping.
function xmlSafe(s) {
  return s.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/gi, '&amp;')
    .replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

function xmlUnescape(s) {
  return s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, '&');
}

function deeplLine(line) {
  const spans = [];
  const xml = line.map((s) => {
    if (s.span === undefined) return xmlSafe(s.text);
    const safe = '<x>' + xmlSafe(s.span.slice(3, -4)) + '</x>';
    spans.push({ safe, orig: s.span });
    return safe;
  }).join('');
  return { xml, spans };
}

function spansChanged() {
  const err = new Error('DeepL: <x> changed');
  err.spans = true;
  return err;
}

// DeepL's answer for a line: each <x> is exactly one of those sent (the order may change),
// entities outside <x> are decoded. A tag lost, extra or changed - refusal, Chrome translates the line.
function fromDeeplLine(out, sent) {
  const left = sent.spans.slice();
  const res = String(out).split(X_SPLIT).map((part, i) => {
    if (!(i % 2)) {
      if (/<\/?x>/.test(part)) throw spansChanged();
      return xmlUnescape(part);
    }
    const k = left.findIndex((s) => s.safe === part);
    if (k === -1) throw spansChanged();
    return left.splice(k, 1)[0].orig;
  }).join('');
  if (left.length) throw spansChanged();
  return res;
}

// Informal register where the language has it (prefer_ - no refusal for the others),
// text form as the user wrote it. custom_instructions and context are not sent for typing: the first
// is untested and risks a 400 answer, the second would mean reading other people's messages.
async function deeplRequest(texts, src, tgt, key, extra) {
  const body = Object.assign({
    text: texts,
    target_lang: deeplLang(tgt, false),
    formality: 'prefer_less',
    preserve_formatting: true,
    model_type: 'prefer_quality_optimized'
  }, extra || {});
  if (src) body.source_lang = deeplLang(src, true);
  const res = await fetch(deeplHost(key) + '/v2/translate', {
    method: 'POST',
    signal: AbortSignal.timeout(TIMEOUT.net),
    headers: { 'Authorization': 'DeepL-Auth-Key ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if (!res.ok) throw deeplError(res.status);
  const data = await res.json();
  if (!data || !Array.isArray(data.translations) || data.translations.length !== texts.length) {
    throw new Error('DeepL: bad answer');
  }
  return data.translations;
}

// A 400 answer refuses our request (parameter, language), not the key: a pause would put
// the key to sleep for saved phrases too; broken <x> tags are not the key either. Other refusals -
// as in phrase().
function deeplFailed(key, err) {
  const status = err && err.status;
  if (status !== 400 && !(err && err.spans)) {
    deeplPause = {
      key: key,
      until: Date.now() + (deeplPermanent(status) ? DEEPL_PAUSE.permanent : DEEPL_PAUSE.temporary)
    };
  }
  console.warn('DeepL отказал (набор, «по смыслу»):', String(err && err.message || err));
}

// The key, if DeepL may be called here: deepl: true, the key is set and not paused, the pair
// is supported (src '' - "auto", DeepL detects it). Otherwise ''.
async function deeplKeyFor(msg, src, tgt) {
  if (msg.deepl !== true) return '';
  const key = await getDeeplKey();
  if (!key || deeplOnHold(key) || !deeplSupports(tgt) || (src && !deeplSupports(src))) return '';
  return key;
}

// DeepL: lines with letters as separate text[], <x> as a tag with ignore_tags. "Auto": same,
// only if DeepL named the target language for EVERY line.
async function deeplTyped(text, src, tgt, key) {
  const lines = typedLines(text);
  const idx = [];
  lines.forEach((line, i) => { if (lineHasWords(line)) idx.push(i); });
  const sent = idx.map((i) => deeplLine(lines[i]));
  const got = await deeplRequest(sent.map((s) => s.xml), src, tgt, key, { tag_handling: 'xml', ignore_tags: ['x'] });
  const out = lines.map(plainLine);
  idx.forEach((i, j) => { out[i] = fromDeeplLine(got[j].text, sent[j]); });
  if (src) return { text: out.join('\n'), engine: 'deepl', src, same: false };
  const langs = got.map((g) => baseLang(g && g.detected_source_language));
  if (langs.every((l) => sameLang(l, tgt))) {
    return { text: lines.map(plainLine).join('\n'), engine: 'deepl', src: langs[0], same: true };
  }
  const found = langs.find((l) => l && !sameLang(l, tgt)) || 'und';
  return { text: out.join('\n'), engine: 'deepl', src: found, same: false };
}

// Refusals on top of the common ones: no-target; no-source ("auto" language not detected); need-pack:<src>-<tgt>
// (the pair's pack is not downloaded and download: true is absent); no-engine (no Translator).
async function typeTranslate(msg) {
  const text = String(msg.text || '');
  const tgt = String(msg.tgt || '');
  if (!tgt) throw new Error('no-target');
  let src = msg.src && msg.src !== 'auto' ? String(msg.src) : '';
  if (!hasWords(text)) return { text: plainText(text), engine: 'chrome', src: src || 'und', same: true };
  if (src && sameLang(src, tgt)) return { text: plainText(text), engine: 'chrome', src, same: true };

  const key = await deeplKeyFor(msg, src, tgt);
  if (key) {
    try {
      return await deeplTyped(text, src, tgt, key);
    } catch (err) {
      deeplFailed(key, err);
    }
  }

  if (!src) src = await typedSource(text);
  if (src === null) throw new Error('no-source');
  if (sameLang(src, tgt)) return { text: plainText(text), engine: 'chrome', src, same: true };
  await packReady(msg, src, tgt);
  return { text: await chromeText(src, tgt, text), engine: 'chrome', src, same: false };
}

// Back-translation is always Chrome: free and independent of DeepL, not its echo.
async function typeBack(msg) {
  const text = String(msg.text || '');
  const tgt = String(msg.tgt || '');
  if (!tgt) throw new Error('no-target');
  if (!hasWords(text)) return plainText(text);
  const src = msg.src && msg.src !== 'auto' ? String(msg.src) : await typedSource(text);
  if (src === null) throw new Error('no-source');
  if (sameLang(src, tgt)) return plainText(text);
  await packReady(msg, src, tgt);
  return chromeText(src, tgt, text);
}

// "By meaning": the model if it is already downloaded (like Alt+E), otherwise DeepL with the line in
// context - only with deepl: true. Neither - no-engine: the sender already has Chrome's literal
// translation, and it will not pretend to be the meaning.
async function sense(msg) {
  const word = String(msg.word || '').trim();
  const sentence = String(msg.sentence || '');
  const src = msg.src && msg.src !== 'auto' ? String(msg.src) : '';
  const tgt = String(msg.tgt || '');
  if (!word || !tgt) throw new Error('no-engine');
  if (typeof LanguageModel !== 'undefined') {
    let ready = '';
    try { ready = await withTimeout(LanguageModel.availability(), TIMEOUT.net, 'model availability'); } catch (e) { ready = ''; }
    if (ready === 'available') {
      try {
        return { text: await explain(word, sentence, tgt), engine: 'model' };
      } catch (err) {
        console.warn('Модель смысл не дала:', String(err && err.message || err));
      }
    }
  }
  const key = await deeplKeyFor(msg, src, tgt);
  if (key) {
    try {
      const got = await deeplRequest([word], src, tgt, key, sentence ? { context: sentence } : null);
      return { text: got[0].text, engine: 'deepl' };
    } catch (err) {
      deeplFailed(key, err);
    }
  }
  throw new Error('no-engine');
}

/* ---------------- default target language ---------------- */

// A copy of DEFAULT_TARGETS and targetOf() from content.js: the worker shares no file with it.
// test/unit_i18n.js checks that the lists and the rule are the same.
const TARGETS = ['en', 'ru', 'uk', 'pl', 'cs', 'sk', 'sl', 'hr', 'bg', 'ro', 'hu', 'el', 'de', 'nl', 'da', 'no', 'sv', 'fi', 'lt', 'es', 'pt', 'fr', 'it', 'tr', 'ar', 'he', 'hi', 'bn', 'mr', 'ta', 'te', 'kn', 'th', 'vi', 'id', 'ja', 'ko', 'zh', 'zh-Hant'];

// Browser language tag -> target language; null - not in the list. Chinese: Hant, TW,
// HK, MO mean Traditional unless the tag says Hans; the rest is Simplified.
const TAG_ALIAS = { iw: 'he', in: 'id', nb: 'no', nn: 'no' };

function targetOf(tag) {
  const raw = String(tag || '').trim().toLowerCase();
  if (/^zh[-_]/.test(raw) && !/[-_]hans(?:[-_]|$)/.test(raw) && /[-_](hant|tw|hk|mo)(?:[-_]|$)/.test(raw)) return 'zh-Hant';
  const low = raw.split(/[-_]/)[0];
  const base = TAG_ALIAS[low] || low;
  return TARGETS.includes(base) ? base : null;
}

function uiLanguage() {
  try { return chrome.i18n.getUILanguage() || ''; } catch (e) { return ''; }
}

/* ---------------- status for the popup ---------------- */

async function status(target) {
  const out = { translator: 'unsupported', model: 'unsupported' };
  const tgt = target || targetOf(uiLanguage()) || 'en';
  // Chrome always calls the en->en pair 'unavailable': with English as the target language
  // the popup showed "Translator: unavailable" on a fully working Chrome.
  const src = String(tgt).toLowerCase().split('-')[0] === 'en' ? 'es' : 'en';
  try {
    if (typeof Translator !== 'undefined') {
      out.translator = await Translator.availability({ sourceLanguage: src, targetLanguage: tgt });
    }
  } catch (e) { out.translator = 'error: ' + (e && e.message || e); }
  try {
    if (typeof LanguageModel !== 'undefined') {
      out.model = await LanguageModel.availability();
    }
  } catch (e) { out.model = 'error: ' + (e && e.message || e); }
  // A DeepL key is set and not paused - yes/no only, the key itself never leaves the worker.
  // The content script ("by meaning", the DeepL variant) checks this against the deepl-user-text flag.
  try {
    const key = await getDeeplKey();
    out.deepl = !!key && !deeplOnHold(key);
  } catch (e) { out.deepl = false; }
  return out;
}

/* ---------------- frequency list ----------------
   5000 frequent English words for the "Rare words" option. Read here, not
   in the content script: there the file would have to be opened to every site through
   web_accessible_resources. The worker keeps the text while it lives. */

let freqText = null;

async function freqList() {
  if (freqText === null) {
    const res = await fetch(chrome.runtime.getURL('data/en-common.txt'));
    if (!res.ok) throw new Error('freq list HTTP ' + res.status);
    freqText = await res.text();
  }
  return freqText;
}

/* ---------------- ad skip: SponsorBlock segments ----------------
   The request goes from here, not from the content script: the worker has its own origin and its own
   CSP, the page's YouTube connect-src does not apply to it, and no permissions are needed -
   the server answers access-control-allow-origin: *. Only the first
   4 characters of the SHA-256 of the video id go out: the server returns all videos with that prefix,
   and ours is picked here. The id itself never leaves the device. SponsorBlock data is
   CC BY-NC-SA 4.0 (see CREDITS.md). */

const SB_API = 'https://sponsor.ajay.app/api/skipSegments/';
const SB_CATEGORIES = ['sponsor', 'selfpromo'];
// 5 s is just enough for a slow server answer (SponsorBlock itself does not
// abort the request at all). A failure is no longer "no segments" (see sbSegments), but there is
// no reason to wait for a retry longer than needed either.
const SB_TIMEOUT = 15000;

async function sbPrefix(videoId) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(String(videoId)));
  return Array.from(new Uint8Array(digest).slice(0, 2), (b) => b.toString(16).padStart(2, '0')).join('');
}

function sbUrl(prefix) {
  return SB_API + prefix + '?categories=' + encodeURIComponent(JSON.stringify(SB_CATEGORIES));
}

// From the answer: only our video, only "skip" and only our two categories;
// broken segments are dropped. [{ start, end, category, uuid }] by time.
function sbPick(json, videoId) {
  const out = [];
  if (!Array.isArray(json)) return out;
  for (const item of json) {
    if (!item || item.videoID !== videoId || !Array.isArray(item.segments)) continue;
    for (const s of item.segments) {
      if (!s || s.actionType !== 'skip' || SB_CATEGORIES.indexOf(s.category) === -1) continue;
      const seg = Array.isArray(s.segment) ? s.segment : [];
      const start = Number(seg[0]);
      const end = Number(seg[1]);
      if (!isFinite(start) || !isFinite(end) || start < 0 || end - start < 0.5) continue;
      out.push({ start, end, category: s.category, uuid: String(s.UUID || '') });
    }
  }
  out.sort((a, b) => a.start - b.start);
  return out;
}

// [] - no segments: 404 (the live answer "nothing for this prefix") or 200 without
// our video. null - no answer: network, timeout, rate limit (429), server failure,
// broken JSON. Before 1.20 that too was "no segments", and the content script remembered it
// until the page reloaded: one slow answer and the video played without skips
// (seen on a real video). The content script does not remember null and
// asks again (adSbDue in content.js) - like SponsorBlock, which caches
// neither errors nor 404.
async function sbSegments(videoId) {
  if (!/^[A-Za-z0-9_-]{11}$/.test(String(videoId || ''))) return [];
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), SB_TIMEOUT);
  try {
    const res = await fetch(sbUrl(await sbPrefix(videoId)), {
      signal: ctrl.signal, credentials: 'omit', referrerPolicy: 'no-referrer'
    });
    if (res.status === 404) return [];
    if (res.status !== 200) return null;
    return sbPick(await res.json(), videoId);
  } catch (e) {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/* ---------------- dispatcher ---------------- */

async function handle(msg, sender) {
  switch (msg && msg.kind) {
    case 'sub-availability':
      if (typeof Translator === 'undefined') return 'unsupported';
      return Translator.availability({ sourceLanguage: msg.src, targetLanguage: msg.tgt });
    case 'sub-create':
      await createLate(msg.src, msg.tgt);
      return 'ok';
    // null - no download, or Chrome sent no progress event.
    case 'sub-progress': {
      const pct = progress.get(msg.src + '|' + msg.tgt);
      return pct === undefined ? null : pct;
    }
    case 'sub-translate':
      return translateText(msg.src, msg.tgt, msg.text);
    case 'sub-detect':
      return detectLanguage(msg.text);
    case 'sub-explain':
      return explain(msg.word, msg.sentence, msg.target);
    case 'sub-phrase':
      return phrase(msg.text, msg.src, msg.tgt, !!msg.deep);
    case 'sub-deepl-usage':
      return deeplUsage();
    case 'sub-freq':
      return freqList();
    case 'sub-status':
      return status(msg.target);
    case 'sb-segments':
      return sbSegments(msg.videoId);
    // 1.21: typing translation and "by meaning" - DeepL only when msg.deepl === true.
    case 'type-translate':
      return typeTranslate(msg);
    case 'type-back':
      return typeBack(msg);
    case 'sense':
      return sense(msg);
    // The content script reports that page translation was turned on or off.
    case 'page-state':
      if (sender && sender.tab && sender.frameId === 0) pageMenuState(sender.tab.id, !!msg.on, sender.tab.active);
      return 'ok';
    // The worker opens the tab: content scripts do not get chrome.tabs.
    case 'sub-open-study':
      chrome.tabs.create({ url: chrome.runtime.getURL('study.html#export') });
      return 'ok';
    default:
      throw new Error('unknown message kind');
  }
}

/* ---------------- keepalive ----------------
   While a long request is pending (the first model download takes minutes), call a light
   chrome API every 20 seconds so that Chrome does not kill the service worker halfway. */

let inFlight = 0;
let keepaliveTimer = null;

function keepalive(delta) {
  inFlight += delta;
  if (inFlight > 0 && !keepaliveTimer) {
    keepaliveTimer = setInterval(() => chrome.runtime.getPlatformInfo(() => {}), 20000);
  } else if (inFlight <= 0 && keepaliveTimer) {
    clearInterval(keepaliveTimer);
    keepaliveTimer = null;
  }
}

// 1.20. Countdown for the review request (popup): the card shows no earlier than
// a day after install or update. Set once - if the mark already exists,
// an update does not move it. Local only, never sent anywhere.
function reviewAskStart() {
  try {
    chrome.storage.local.get(['reviewAsk'], (items) => {
      const ask = (items && items.reviewAsk) || {};
      if (ask.since) return;
      ask.since = Date.now();
      chrome.storage.local.set({ reviewAsk: ask });
    });
  } catch (e) { /* no storage - simply no request */ }
}

// 1.21. Defaults of a NEW install: ad skip, translation on sites and the typing
// translation key are on, auto mode is off. SETTINGS_DEFAULTS in content.js is not
// touched - it fills in a missing key, and for those who updated everything would
// turn on at once. So the explicit values are written here, only on reason 'install' and
// only into keys that do not exist yet: the user's choice (or an early write by content.js) stays intact.
const SETTINGS_KEY = 'subtitle-translator:settings';
const TYPING_KEY = 'subtitle-translator:typing';
const INSTALL_SETTINGS = { adSkip: true, webTranslate: true };

// Default typing translation language: English, and with an English UI - Spanish.
// But if the browser languages (navigator.languages) include a non-English one - English:
// a Russian speaker with an English Chrome types in Russian and translates into English, not Spanish.
function typingDefaults() {
  let ui = '';
  try { ui = chrome.i18n.getUILanguage(); } catch (e) { ui = ''; }
  let langs = [];
  try { langs = Array.from(navigator.languages || []); } catch (e) { langs = []; }
  const english = baseLang(ui) === 'en' && !langs.some((l) => baseLang(l) && baseLang(l) !== 'en');
  return {
    enabled: true, auto: false, from: 'auto', to: english ? 'es' : 'en',
    sitesOff: {}, twoStep: {}, langs: {}, recent: []
  };
}

function fillMissing(saved, defaults) {
  const out = (saved && typeof saved === 'object' && !Array.isArray(saved)) ? Object.assign({}, saved) : {};
  let changed = !(saved && typeof saved === 'object' && !Array.isArray(saved));
  for (const k of Object.keys(defaults)) {
    if (!Object.prototype.hasOwnProperty.call(out, k)) { out[k] = defaults[k]; changed = true; }
  }
  return changed ? out : null;
}

// Target language of a new install. An English Chrome is common among people who also read another
// language, and nobody needs English subtitles translated into English: take the first
// non-English browser language. None, or the UI is not English - null: nothing
// is written, the language follows the UI. Updates never get here.
function installTarget(cb) {
  if (baseLang(uiLanguage()) !== 'en') { cb(null); return; }
  try {
    chrome.i18n.getAcceptLanguages((langs) => {
      const known = chrome.runtime.lastError ? [] : (langs || []).map(targetOf);
      cb(known.find((t) => t && t !== 'en') || null);
    });
  } catch (e) { cb(null); }
}

function installDefaults() {
  installTarget(writeDefaults);
}

function writeDefaults(target) {
  try {
    // Storage is read after the languages: a choice made on the welcome page is already there.
    chrome.storage.local.get([SETTINGS_KEY, TYPING_KEY], (items) => {
      if (chrome.runtime.lastError) return;
      const patch = {};
      const settings = fillMissing(items && items[SETTINGS_KEY],
        target ? Object.assign({ targetLanguage: target }, INSTALL_SETTINGS) : INSTALL_SETTINGS);
      const typing = fillMissing(items && items[TYPING_KEY], typingDefaults());
      if (settings) patch[SETTINGS_KEY] = settings;
      if (typing) patch[TYPING_KEY] = typing;
      if (Object.keys(patch).length) chrome.storage.local.set(patch);
    });
  } catch (e) { /* no storage - content.js defaults stay */ }
}

chrome.runtime.onInstalled.addListener((details) => {
  if (details.reason === 'install' || details.reason === 'update') reviewAskStart();
  if (details.reason === 'install') {
    installDefaults();
    chrome.tabs.create({ url: chrome.runtime.getURL('welcome.html') });
  }
  if (PAGE_MENU_OK) pageMenuCreate();
});

/* ---------------- page translation: context menu item ----------------
   1.20. One item on the page, in a frame, on a selection and on a link. A click sends
   page-translate to the tab's main document (frameId 0) - there content.js
   translates the page bilingually and answers whether the translation is on. A menu item
   has one title for the whole browser, so it is rewritten for the active
   tab: on click, on tab and window change, on page load and when
   content.js itself reports a change (page-state). No "tabs" permission is needed:
   tab ids and onActivated/onUpdated arrive without it, and URLs are not read.
   content.js holds the truth: after a worker restart the state is asked again. */

const PAGE_MENU_ID = 'subtitle-translator-page';
const pageOn = new Map();          // tabId -> true while translation is on in the tab
let pageMenuTitleOn = null;        // the title that is set now (null - not set)

function pageMenuCreate() {
  // removeAll before create: onInstalled and onStartup may both arrive, and a second
  // create with the same id is the error "Cannot create item with duplicate id".
  chrome.contextMenus.removeAll(() => {
    void chrome.runtime.lastError;
    chrome.contextMenus.create({
      id: PAGE_MENU_ID,
      title: chrome.i18n.getMessage('menuTranslatePage'),
      contexts: ['page', 'frame', 'selection', 'link'],
      // Only where content.js works: on chrome://, in the Web Store and in
      // the PDF viewer the item would silently do nothing (found in store review).
      documentUrlPatterns: ['http://*/*', 'https://*/*']
    }, () => { void chrome.runtime.lastError; });
    pageMenuTitleOn = false;
  });
}

function pageMenuTitle(on) {
  if (!PAGE_MENU_OK || pageMenuTitleOn === on) return;
  pageMenuTitleOn = on;
  chrome.contextMenus.update(PAGE_MENU_ID, {
    title: chrome.i18n.getMessage(on ? 'menuUndoPage' : 'menuTranslatePage')
  }, () => { void chrome.runtime.lastError; });
}

function pageMenuState(tabId, on, isActive) {
  if (on) pageOn.set(tabId, true); else pageOn.delete(tabId);
  if (isActive) pageMenuTitle(on);
}

// Ask the tab itself whether translation is on (content.js in the main document).
// No answer (internal page, script not started) - off.
function pageAsk(tabId, action) {
  return new Promise((resolve) => {
    try {
      chrome.tabs.sendMessage(tabId, { kind: 'page-translate', action }, { frameId: 0 }, (res) => {
        if (chrome.runtime.lastError || !res || res.ok !== true) { resolve(null); return; }
        resolve(!!res.on);
      });
    } catch (e) { resolve(null); }
  });
}

async function pageSyncTab(tabId) {
  if (typeof tabId !== 'number' || tabId < 0) return;
  const on = await pageAsk(tabId, 'state');
  if (on) pageOn.set(tabId, true); else pageOn.delete(tabId);
  const [active] = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  if (active && active.id === tabId) pageMenuTitle(!!on);
}

// Without the menu API (stripped-down Chromium build, test stubs) - simply no item.
const PAGE_MENU_OK = !!(chrome.contextMenus && chrome.tabs && chrome.tabs.onActivated && chrome.windows &&
  chrome.runtime.onStartup);

if (PAGE_MENU_OK) {
  chrome.runtime.onStartup.addListener(pageMenuCreate);

  chrome.contextMenus.onClicked.addListener(async (info, tab) => {
    if (info.menuItemId !== PAGE_MENU_ID || !tab || typeof tab.id !== 'number' || tab.id < 0) return;
    const on = await pageAsk(tab.id, 'toggle');
    if (on === null) return;           // the extension does not work on this page
    pageMenuState(tab.id, on, true);
  });

  chrome.tabs.onActivated.addListener((info) => {
    // First what we know - right away; then the tab's own answer.
    pageMenuTitle(pageOn.has(info.tabId));
    pageSyncTab(info.tabId);
  });

  chrome.windows.onFocusChanged.addListener(async (windowId) => {
    if (windowId === chrome.windows.WINDOW_ID_NONE) return;
    const [active] = await chrome.tabs.query({ active: true, windowId });
    if (active) { pageMenuTitle(pageOn.has(active.id)); pageSyncTab(active.id); }
  });

  // A new page load wipes the translation together with the document.
  // After the load ask again: an in-page URL change (SPA) also
  // arrives as loading, and the translation stays during it.
  chrome.tabs.onUpdated.addListener((tabId, change, tab) => {
    if (change.status === 'loading') {
      pageOn.delete(tabId);
      if (tab && tab.active) pageMenuTitle(false);
    } else if (change.status === 'complete' && tab && tab.active) {
      pageSyncTab(tabId);
    }
  });

  chrome.tabs.onRemoved.addListener((tabId) => { pageOn.delete(tabId); });
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  keepalive(1);
  handle(msg, sender).then(
    (value) => { keepalive(-1); sendResponse({ ok: true, value }); },
    (err) => { keepalive(-1); sendResponse({ ok: false, error: String(err && err.message || err) }); }
  );
  return true; // asynchronous answer
});
