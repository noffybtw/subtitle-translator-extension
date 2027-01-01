// Popup: engine status, saved words, hotkeys.

'use strict';

// UI language - the choice in this popup or the browser language (ui-lang.js).
var LANG = SubtitleUiLang.current;

var S_RU = {
  translator: 'Переводчик',
  model: 'Объяснения ИИ',
  words: 'В списке',
  clear: 'Очистить',
  cleared: 'Очищено',
  ok: 'готов', download: 'нужна загрузка',
  noBrowser: 'нет в браузере', noPair: 'пара не поддерживается', noDevice: 'не на этом устройстве',
  failed: 'ошибка проверки',
  // The reason in plain words: as the #status-hint line inside the status card and in
  // the row's title. The line is at most two lines in a 300px popup (~80 characters;
  // a browser test measures the lines themselves): long details (memory, disk,
  // internet) go to the row's title, into whyMore. The why texts for unsupported, unavailable and pack download are the same as
  // in the video toasts (STRINGS in content.js; test/unit_i18n.js keeps them equal).
  why: {
    brave: 'Brave отключает переводчик и ИИ Chrome - нужен Google Chrome 138+',
    noTranslator: 'Нет встроенного переводчика - нужен Google Chrome 138+ на компьютере',
    noAi: 'Нет встроенного ИИ - нужен Google Chrome 138+ на компьютере',
    edgeAi: 'В Edge пока нет ИИ-объяснений - перевод слов работает',
    noBoth: 'Нет переводчика и ИИ Chrome - нужен Google Chrome 138+ на компьютере',
    pair: 'Переводчик Chrome не поддерживает эту пару языков - выбери другой язык',
    packDownload: 'Языковой пакет ещё не скачан - открой ⚙ на видео, загрузка начнётся сама',
    modelDownload: 'Модель ИИ скачается при первом объяснении реплики',
    device: 'ИИ Chrome не работает на этом устройстве - мало памяти или места',
    error: 'Проверка не удалась - перезапусти браузер'
  },
  // Two reasons at once (both rows not ready) - one line of two halves: the full
  // texts together would take four lines.
  half: {
    translator: {
      noTranslator: 'Нет переводчика Chrome',
      pair: 'Эту пару языков Chrome не переводит',
      packDownload: 'Языковой пакет - через ⚙ на видео',
      error: 'Проверка переводчика не удалась'
    },
    model: {
      noAi: 'Нет ИИ Chrome',
      edgeAi: 'ИИ-объяснений в Edge пока нет',
      modelDownload: 'ИИ скачается при первом объяснении',
      device: 'ИИ Chrome не идёт на этом устройстве',
      error: 'Проверка ИИ не удалась'
    }
  },
  whyMore: {
    modelDownload: 'Ей нужно 22 ГБ свободного места на диске и безлимитный интернет',
    device: 'Нужна видеокарта с памятью больше 4 ГБ (с Chrome 140 - или 16 ГБ ОЗУ и 4 ядра) и 22 ГБ свободного места на диске'
  },
  deeplLabel: 'DeepL API key (перевод фраз с идиомами)',
  deeplSave: 'Сохранить',
  // The key is an accelerator, not a requirement: without it saved phrases are translated by
  // the built-in model, and it knows about idioms. Promising "literal" here would no longer be true.
  deeplNone: 'Без ключа сохранённые фразы переводит встроенная модель Chrome - она понимает идиомы, но отвечает медленнее. Ключ DeepL быстрее: deepl.com → API → Developer (бесплатно, 1 млн символов разово).',
  deeplNoneEdge: 'Без ключа сохранённые фразы переводит встроенный переводчик Edge, идиомы - дословно. Ключ DeepL их понимает: deepl.com → API → Developer (бесплатно, 1 млн символов разово).',
  deeplOk: function (used, limit) { return 'DeepL активен · ' + used.toLocaleString('ru') + ' / ' + limit.toLocaleString('ru') + ' символов'; },
  deeplBad: 'Ключ не работает: ',
  deeplRemove: 'Удалить',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'ключ неверный или отозван';
    if (code === 456) return 'лимит символов исчерпан';
    if (code === 429) return 'слишком много запросов, попробуй позже';
    return 'ошибка ' + code;
  },
  // 451 comes from DeepL itself: it does not serve some countries. The key is saved
  // and valid, so "The key does not work" would be plainly false here. We do not suggest getting around
  // someone else's restriction - instead we explain that the key is not required at all.
  deepl451: 'Ключ сохранён, но DeepL не обслуживает запросы из твоей страны (ошибка 451). Он и не нужен: фразы переводит сам Chrome, у тебя на компьютере и без интернета.',
  deeplSaved: 'Ключ сохранён. Проверить не вышло: ',
  deeplCleared: 'Ключ удалён - фразы снова переводит Chrome.',
  siteLabel: 'На этом сайте',
  siteOn: 'Включено',
  siteOff: 'Выключено',
  closedPlayer: 'Плеер на этой странице закрыт для расширений - субтитры не прочитать',
  noScript: 'Расширение ещё не работает в этой вкладке - перезагрузи страницу',
  siteNoteOn: 'Клик выключит расширение на этом сайте: страница перезагрузится, и скрипт на ней больше не запустится.',
  siteNoteOff: 'Здесь расширение спит. Клик включит обратно.',
  siteNoteNone: 'Открой вкладку с сайтом, чтобы включить или выключить его.',
  siteNoHost: 'сайт не определён',
  siteDisabledList: 'Выключено на:',
  siteEnableTitle: 'Включить обратно',
  hotkeys: '<div><b>Наведение</b> - перевод слова</div>' +
    '<div><b>Клик по слову</b> - сохранить, повторный клик - убрать</div>' +
    '<div><b>Протяжка по словам</b> - сохранить фразу с переводом</div>' +
    '<div><b>⚙ на видео</b> - язык субтитров и перевода, размер, отступ, подложка, угол кнопок, перевод фразы в тултипе, пауза при наведении, подписи у сохранённых слов, отметка редких слов</div>',
  featuresLabel: 'Функции',
  rareLabel: 'Редкие слова',
  rareNote: 'Над словами вне 5000 самых частых английских - маленький перевод прямо в субтитрах. Встреченные редкие слова собираются в тренажёре.',
  webLabel: 'Перевод на сайтах',
  webNote: function (key) { return 'Выдели слово или фразу на любой странице - нажми пузырёк' + (key ? ' или ' + key : '') + ': перевод и кнопка «Сохранить» в карточки вместе с предложением и адресом страницы.'; },
  adLabel: 'Пропуск рекламы в роликах',
  adNote: 'Реклама и её блоки на YouTube, вставки по отметкам зрителей. Данные SponsorBlock',
  keysLabel: 'Горячие клавиши',
  keysEdit: 'Изменить',
  keysReset: 'Вернуть клавиши по умолчанию',
  keyNone: 'нет',
  keyPress: 'Нажми…',
  keysHelp: 'Нажми сочетание. Esc - отмена, Backspace - убрать клавишу.',
  keysIntro: 'Клик по клавише справа - и нажми новое сочетание.',
  keysMac: 'На Mac клавиша Alt - это Option (⌥).',
  keysSaved: function (act, key) { return act + ': ' + (key || 'без клавиши'); },
  keysConflict: function (key, act) { return key + ' уже занято: «' + act + '». Сначала смени клавишу там.'; },
  keysDone: 'Клавиши по умолчанию возвращены.',
  keysStored: 'Сейчас два действия на одной клавише: ',
  act: {
    mode: 'Режим: HOVER → DUAL → OFF',
    replay: 'Повтор реплики (сразу после смены - предыдущая)',
    prevLine: 'Предыдущая реплика',
    nextLine: 'Следующая реплика',
    pause: 'Пауза и продолжение',
    saveWord: 'Сохранить слово под курсором',
    saveLine: 'Сохранить всю реплику как фразу',
    undo: 'Отменить последнее сохранение или удаление',
    explain: 'Объяснить реплику: идиомы и сленг (при открытом тултипе)',
    speak: 'Произнести слово под курсором или всю реплику',
    pageSave: 'На сайте: перевести и сохранить выделенный текст',
    adSkip: 'Пропустить рекламу',
    typeTranslate: 'Перевод набора',
    typeAuto: 'Набор: авто вкл/выкл'
  },
  list: 'Список',
  study: 'Тренажёр',
  exportBtn: 'Экспорт',
  // 1.20: "Share", the review request, the "Keys" chip.
  share: 'Поделиться с другом',
  shareHint: 'Скопировать короткое сообщение со ссылкой на магазин',
  shareDone: 'Скопировано - вставь в чат',
  shareMsg: 'Пользуюсь бесплатным расширением для Chrome: наводишь на слово в субтитрах - видишь перевод, клик сохраняет слово вместе с предложением. Работает в Chrome на компьютере, аккаунт не нужен.',
  askTitle: 'Оцени Subtitle Translator',
  askText: 'В копилке уже немало слов. Честная оценка {store} помогает другим найти расширение и займёт минуту.',
  askStore: { chrome: 'в Chrome Web Store', edge: 'в Microsoft Edge Add-ons' },
  askRate: 'Оценить',
  askLater: 'Позже',
  askNever: 'Не показывать',
  keysChip: 'Клавиши',
  themeLabel: 'Тема',
  themeAuto: 'Системная',
  themeLight: 'Светлая',
  themeDark: 'Тёмная',
  hide: 'Скрыть',
  search: 'поиск по словам и переводам',
  nothing: 'Ничего не найдено',
  removeTitle: 'Убрать из списка',
  clearConfirm: 'Точно?',
  phraseWord: function (n) {
    var d = n % 10, h = n % 100;
    if (d === 1 && h !== 11) return 'фраза';
    if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return 'фразы';
    return 'фраз';
  },
  countsTitle: function (w, ph) { return 'Слов: ' + w + ', фраз: ' + ph; },
  more: function (n) { return 'и ещё ' + n + '…'; },
  uiLangLabel: 'Язык интерфейса',
  uiLangAuto: 'Авто (язык браузера)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Перевод набора',
  typingNew: 'Новое',
  typingOn: 'Переводить, пока печатаю',
  typingNote: 'В чатах на любом сайте: перевод над полем ввода.',
  typingKey: 'Клавиша',
  typingAuto: 'Авто',
  typingAutoOn: 'Enter отправляет перевод.',
  typingAutoOff: function (key) { return key ? 'Выключено: перевод только по ' + key + '.' : 'Выключено. Назначь клавишу выше, чтобы переводить.'; },
  typingAutoKey: 'Клавиша авто',
  typingLangs: 'Языки',
  typingFrom: 'С языка',
  typingTo: 'На язык',
  typingSitesOff: 'Не переводить на:',
  typingPrivacy: 'Текст переводится на этом компьютере и никуда не отправляется.',
  typingPrivacyDeepl: 'С ключом DeepL текст уходит в DeepL, без ключа остаётся на компьютере.',
  langAuto: 'Авто',
  siteLang: 'Язык субтитров',
  langZhHans: '中文 (упр.)',
  langZhHant: '中文 (трад.)',
  support: '♥ Поддержать: Boosty'
};

var S_EN = {
  translator: 'Translator',
  model: 'AI explain',
  words: 'Saved',
  clear: 'Clear',
  cleared: 'Cleared',
  ok: 'ready', download: 'needs download',
  noBrowser: 'not in this browser', noPair: 'pair not supported', noDevice: 'not on this device',
  failed: 'check failed',
  why: {
    brave: 'Brave turns off Chrome’s translator and AI - you need Google Chrome 138+',
    noTranslator: 'No built-in translator - you need Google Chrome 138+ on a computer',
    noAi: 'No built-in AI - you need Google Chrome 138+ on a computer',
    edgeAi: 'Edge has no AI explanations yet - word translation works',
    noBoth: 'No Chrome translator or AI - you need Google Chrome 138+ on a computer',
    pair: 'Chrome’s translator does not support this language pair - pick another language',
    packDownload: 'The language pack is not downloaded yet - open ⚙ on the video to start',
    modelDownload: 'The AI model downloads with your first line explanation',
    device: 'Chrome does not run its AI on this device - not enough memory or disk space',
    error: 'Check failed - restart the browser'
  },
  half: {
    translator: {
      noTranslator: 'No Chrome translator',
      pair: 'Chrome can’t translate this pair',
      packDownload: 'Language pack - via ⚙ on the video',
      error: 'Translator check failed'
    },
    model: {
      noAi: 'No Chrome AI',
      edgeAi: 'No AI explanations in Edge yet',
      modelDownload: 'The AI model downloads on first use',
      device: 'Chrome’s AI won’t run on this device',
      error: 'AI check failed'
    }
  },
  whyMore: {
    modelDownload: 'It needs 22 GB of free disk space and an unmetered connection',
    device: 'It needs a GPU with more than 4 GB of memory (from Chrome 140, or 16 GB of RAM and 4 cores) and 22 GB of free disk space'
  },
  deeplLabel: 'DeepL API key (idiom-aware phrase translation)',
  deeplSave: 'Save',
  deeplNone: 'Without a key, saved phrases are translated by Chrome’s built-in model - it understands idioms but is slower. A DeepL key is faster: deepl.com → API → Developer (free, 1M characters in total).',
  deeplNoneEdge: 'Without a key, saved phrases are translated by Edge’s built-in translator, idioms word for word. A DeepL key handles idioms: deepl.com → API → Developer (free, 1M characters in total).',
  deeplOk: function (used, limit) { return 'DeepL active · ' + used.toLocaleString('en') + ' / ' + limit.toLocaleString('en') + ' chars'; },
  deeplBad: 'Key does not work: ',
  deeplRemove: 'Remove',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'key is invalid or revoked';
    if (code === 456) return 'character limit used up';
    if (code === 429) return 'too many requests, try later';
    return 'error ' + code;
  },
  deepl451: 'Key saved, but DeepL does not serve requests from your country (error 451). You do not need it: Chrome translates phrases on your own machine, with no internet.',
  deeplSaved: 'Key saved. Could not verify it: ',
  deeplCleared: 'Key removed - phrases are translated by Chrome again.',
  siteLabel: 'On this site',
  siteOn: 'On',
  siteOff: 'Off',
  closedPlayer: 'The player on this page is closed to extensions - its subtitles cannot be read',
  noScript: 'The extension is not running in this tab yet - reload the page',
  siteNoteOn: 'Click to switch the extension off here: the page reloads and the script no longer runs on it.',
  siteNoteOff: 'The extension sleeps here. Click to switch it back on.',
  siteNoteNone: 'Open a tab with a site to switch it on or off.',
  siteNoHost: 'no site detected',
  siteDisabledList: 'Switched off on:',
  siteEnableTitle: 'Switch back on',
  hotkeys: '<div><b>Hover</b> - word translation</div>' +
    '<div><b>Click a word</b> - save it, click again to remove</div>' +
    '<div><b>Drag across words</b> - save the phrase with its translation</div>' +
    '<div><b>⚙ on the video</b> - size, offset, backdrop, target language, phrase translation in the tooltip, pause on hover, glosses next to saved words and phrases</div>',
  featuresLabel: 'Features',
  rareLabel: 'Rare words',
  rareNote: 'Words outside the 5000 most common English words get a small translation right above them in the subtitles. Rare words you meet are collected in the study page.',
  webLabel: 'Translate on websites',
  webNote: function (key) { return 'Select a word or phrase on any page and click the bubble' + (key ? ' or press ' + key : '') + ': translation plus a Save button that adds it to your cards with the sentence and the page address.'; },
  adLabel: 'Skip ads in videos',
  adNote: 'YouTube ads and ad blocks, sponsor parts marked by viewers. Data: SponsorBlock',
  keysLabel: 'Keyboard shortcuts',
  keysEdit: 'Edit',
  keysReset: 'Restore default keys',
  keyNone: 'none',
  keyPress: 'Press…',
  keysHelp: 'Press a key combination. Esc - cancel, Backspace - remove the key.',
  keysIntro: 'Click a key on the right, then press the new combination.',
  keysMac: 'On Mac, Alt is the Option (⌥) key.',
  keysSaved: function (act, key) { return act + ': ' + (key || 'no key'); },
  keysConflict: function (key, act) { return key + ' is already used by “' + act + '”. Change that one first.'; },
  keysDone: 'Default keys restored.',
  keysStored: 'Two actions share a key right now: ',
  act: {
    mode: 'Mode: HOVER → DUAL → OFF',
    replay: 'Replay the line (right after a change - the previous one)',
    prevLine: 'Previous line',
    nextLine: 'Next line',
    pause: 'Pause and resume',
    saveWord: 'Save the hovered word',
    saveLine: 'Save the whole line as a phrase',
    undo: 'Undo the last save or removal',
    explain: 'Explain the line: idioms and slang (with a tooltip open)',
    speak: 'Speak the hovered word, or the whole line',
    pageSave: 'On websites: translate and save the selected text',
    adSkip: 'Skip ad',
    typeTranslate: 'Translate typed text',
    typeAuto: 'Typing: auto on/off'
  },
  list: 'List',
  study: 'Study',
  exportBtn: 'Export',
  share: 'Share with a friend',
  shareHint: 'Copy a short message with the store link',
  shareDone: 'Copied - paste it into a chat',
  shareMsg: 'I use this free Chrome extension for subtitles: hover a word and it shows the translation, a click saves the word with its sentence. Desktop Chrome, no account.',
  askTitle: 'Rate Subtitle Translator',
  askText: 'Your word list is growing. An honest rating {store} helps others find the extension and takes a minute.',
  askStore: { chrome: 'in the Chrome Web Store', edge: 'on Microsoft Edge Add-ons' },
  askRate: 'Rate',
  askLater: 'Later',
  askNever: 'Don\'t show again',
  keysChip: 'Shortcuts',
  themeLabel: 'Theme',
  themeAuto: 'System',
  themeLight: 'Light',
  themeDark: 'Dark',
  hide: 'Hide',
  search: 'search words and translations',
  nothing: 'Nothing found',
  removeTitle: 'Remove from the list',
  clearConfirm: 'Sure?',
  phraseWord: function (n) { return n === 1 ? 'phrase' : 'phrases'; },
  countsTitle: function (w, ph) { return 'Words: ' + w + ', phrases: ' + ph; },
  more: function (n) { return n + ' more…'; },
  uiLangLabel: 'Interface language',
  uiLangAuto: 'Auto (browser language)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Typing translation',
  typingNew: 'New',
  typingOn: 'Translate as I type',
  typingNote: 'In chats on any site: translation appears above the input box.',
  typingKey: 'Key',
  typingAuto: 'Auto',
  typingAutoOn: 'Enter sends the translation.',
  typingAutoOff: function (key) { return key ? 'Off: translation only with ' + key + '.' : 'Off. Set a key above to translate.'; },
  typingAutoKey: 'Auto on/off key',
  typingLangs: 'Languages',
  typingFrom: 'From language',
  typingTo: 'To language',
  typingSitesOff: 'Not on:',
  typingPrivacy: 'Your text is translated on this computer and is not sent anywhere.',
  typingPrivacyDeepl: 'With a DeepL key your text goes to DeepL; without it, it stays here.',
  langAuto: 'Auto',
  siteLang: 'Subtitle language',
  langZhHans: '中文 (Simplified)',
  langZhHant: '中文 (Traditional)',
  support: '♥ Support: Boosty'
};

var S_UK = {
  translator: 'Перекладач',
  model: 'Пояснення ШІ',
  words: 'У списку',
  clear: 'Очистити',
  cleared: 'Очищено',
  ok: 'готовий', download: 'потрібне завантаження',
  noBrowser: 'немає в браузері', noPair: 'пара не підтримується', noDevice: 'не на цьому пристрої',
  failed: 'помилка перевірки',
  why: {
    brave: 'Brave вимикає перекладач і ШІ Chrome - потрібен Google Chrome 138+',
    noTranslator: 'Немає вбудованого перекладача - потрібен Google Chrome 138+ на ПК',
    noAi: 'Немає вбудованого ШІ - потрібен Google Chrome 138+ на ПК',
    edgeAi: 'В Edge поки немає пояснень ШІ - переклад слів працює',
    noBoth: 'Немає перекладача й ШІ Chrome - потрібен Google Chrome 138+ на ПК',
    pair: 'Перекладач Chrome не підтримує цю пару мов - обери іншу мову',
    packDownload: 'Мовний пакет ще не завантажено - відкрий ⚙ на відео, і він завантажиться',
    modelDownload: 'Модель ШІ завантажиться під час першого пояснення репліки',
    device: 'Chrome не запускає ШІ на цьому пристрої - бракує пам’яті чи місця',
    error: 'Перевірка не вдалася - перезапусти браузер'
  },
  half: {
    translator: {
      noTranslator: 'Немає перекладача Chrome',
      pair: 'Цю пару мов Chrome не перекладає',
      packDownload: 'Мовний пакет - через ⚙ на відео',
      error: 'Перевірка перекладача не вдалася'
    },
    model: {
      noAi: 'Немає ШІ Chrome',
      edgeAi: 'Пояснень ШІ в Edge поки немає',
      modelDownload: 'ШІ завантажиться з першим поясненням',
      device: 'ШІ Chrome не працює на цьому пристрої',
      error: 'Перевірка ШІ не вдалася'
    }
  },
  whyMore: {
    modelDownload: 'Їй потрібно 22 ГБ вільного місця на диску й безлімітний інтернет',
    device: 'Потрібна відеокарта з пам’яттю понад 4 ГБ (з Chrome 140 - або 16 ГБ ОЗП і 4 ядра) і 22 ГБ вільного місця на диску'
  },
  deeplLabel: 'DeepL API key (переклад фраз з ідіомами)',
  deeplSave: 'Зберегти',
  deeplNone: 'Без ключа збережені фрази перекладає вбудована модель Chrome - вона розуміє ідіоми, але відповідає повільніше. Ключ DeepL швидший: deepl.com → API → Developer (безкоштовно, 1 млн символів разово).',
  deeplNoneEdge: 'Без ключа збережені фрази перекладає вбудований перекладач Edge, ідіоми - дослівно. Ключ DeepL їх розуміє: deepl.com → API → Developer (безкоштовно, 1 млн символів разово).',
  deeplOk: function (used, limit) { return 'DeepL активний · ' + used.toLocaleString('uk') + ' / ' + limit.toLocaleString('uk') + ' символів'; },
  deeplBad: 'Ключ не працює: ',
  deeplRemove: 'Видалити',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'ключ неправильний або відкликаний';
    if (code === 456) return 'ліміт символів вичерпано';
    if (code === 429) return 'забагато запитів, спробуй пізніше';
    return 'помилка ' + code;
  },
  deepl451: 'Ключ збережено, але DeepL не обслуговує запити з твоєї країни (помилка 451). Він і не потрібен: фрази перекладає сам Chrome, на твоєму комп’ютері й без інтернету.',
  deeplSaved: 'Ключ збережено. Перевірити не вдалося: ',
  deeplCleared: 'Ключ видалено - фрази знову перекладає Chrome.',
  siteLabel: 'На цьому сайті',
  siteOn: 'Увімкнено',
  siteOff: 'Вимкнено',
  closedPlayer: 'Плеєр на цій сторінці закритий для розширень - субтитри не прочитати',
  noScript: 'Розширення ще не працює в цій вкладці - перезавантаж сторінку',
  siteNoteOn: 'Клік вимкне розширення на цьому сайті: сторінка перезавантажиться, і скрипт на ній більше не запуститься.',
  siteNoteOff: 'Тут розширення спить. Клік увімкне його знову.',
  siteNoteNone: 'Відкрий вкладку із сайтом, щоб увімкнути чи вимкнути його.',
  siteNoHost: 'сайт не визначено',
  siteDisabledList: 'Вимкнено на:',
  siteEnableTitle: 'Увімкнути знову',
  hotkeys: '<div><b>Наведення</b> - переклад слова</div>' +
    '<div><b>Клік по слову</b> - зберегти, повторний клік - прибрати</div>' +
    '<div><b>Протягування по словах</b> - зберегти фразу з перекладом</div>' +
    '<div><b>⚙ на відео</b> - мова субтитрів і перекладу, розмір, відступ, підкладка, кут кнопок, переклад фрази в підказці, пауза під час наведення, підписи біля збережених слів, позначка рідкісних слів</div>',
  featuresLabel: 'Функції',
  rareLabel: 'Рідкісні слова',
  rareNote: 'Над словами поза 5000 найчастіших англійських - маленький переклад просто в субтитрах. Рідкісні слова, які траплялися, збираються в тренажері.',
  webLabel: 'Переклад на сайтах',
  webNote: function (key) { return 'Виділи слово чи фразу на будь-якій сторінці й натисни бульбашку' + (key ? ' або ' + key : '') + ': переклад і кнопка «Зберегти» до карток разом із реченням та адресою сторінки.'; },
  adLabel: 'Пропуск реклами в роликах',
  adNote: 'Реклама та її блоки на YouTube, вставки, позначені глядачами. Дані SponsorBlock',
  keysLabel: 'Гарячі клавіші',
  keysEdit: 'Змінити',
  keysReset: 'Повернути клавіші за замовчуванням',
  keyNone: 'немає',
  keyPress: 'Натисни…',
  keysHelp: 'Натисни сполучення клавіш. Esc - скасувати, Backspace - прибрати клавішу.',
  keysIntro: 'Клікни по клавіші праворуч і натисни нове сполучення.',
  keysMac: 'На Mac клавіша Alt - це Option (⌥).',
  keysSaved: function (act, key) { return act + ': ' + (key || 'без клавіші'); },
  keysConflict: function (key, act) { return key + ' уже зайнято: «' + act + '». Спершу зміни клавішу там.'; },
  keysDone: 'Клавіші за замовчуванням повернуто.',
  keysStored: 'Зараз дві дії на одній клавіші: ',
  act: {
    mode: 'Режим: HOVER → DUAL → OFF',
    replay: 'Повтор репліки (одразу після зміни - попередня)',
    prevLine: 'Попередня репліка',
    nextLine: 'Наступна репліка',
    pause: 'Пауза й продовження',
    saveWord: 'Зберегти слово під курсором',
    saveLine: 'Зберегти всю репліку як фразу',
    undo: 'Скасувати останнє збереження чи видалення',
    explain: 'Пояснити репліку: ідіоми й сленг (коли відкрита підказка)',
    speak: 'Вимовити слово під курсором або всю репліку',
    pageSave: 'На сайті: перекласти й зберегти виділений текст',
    adSkip: 'Пропустити рекламу',
    typeTranslate: 'Переклад набору',
    typeAuto: 'Набір: авто увімк/вимк'
  },
  list: 'Список',
  study: 'Тренажер',
  exportBtn: 'Експорт',
  share: 'Поділитися з другом',
  shareHint: 'Скопіювати коротке повідомлення з посиланням на магазин',
  shareDone: 'Скопійовано - встав у чат',
  shareMsg: 'Користуюся безкоштовним розширенням для Chrome: наводиш на слово в субтитрах - бачиш переклад, клік зберігає слово разом із реченням. Працює в Chrome на комп’ютері, акаунт не потрібен.',
  askTitle: 'Оціни Subtitle Translator',
  askText: 'У скарбничці вже чимало слів. Чесна оцінка {store} допомагає іншим знайти розширення й займе хвилину.',
  askStore: { chrome: 'в Chrome Web Store', edge: 'в Microsoft Edge Add-ons' },
  askRate: 'Оцінити',
  askLater: 'Пізніше',
  askNever: 'Не показувати',
  keysChip: 'Клавіші',
  themeLabel: 'Тема',
  themeAuto: 'Системна',
  themeLight: 'Світла',
  themeDark: 'Темна',
  hide: 'Сховати',
  search: 'пошук за словами й перекладами',
  nothing: 'Нічого не знайдено',
  removeTitle: 'Прибрати зі списку',
  clearConfirm: 'Точно?',
  phraseWord: function (n) {
    var d = n % 10, h = n % 100;
    if (d === 1 && h !== 11) return 'фраза';
    if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return 'фрази';
    return 'фраз';
  },
  countsTitle: function (w, ph) { return 'Слів: ' + w + ', фраз: ' + ph; },
  more: function (n) { return 'і ще ' + n + '…'; },
  uiLangLabel: 'Мова інтерфейсу',
  uiLangAuto: 'Авто (мова браузера)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Переклад набору',
  typingNew: 'Нове',
  typingOn: 'Перекладати, поки друкую',
  typingNote: 'У чатах на будь-якому сайті: переклад над полем введення.',
  typingKey: 'Клавіша',
  typingAuto: 'Авто',
  typingAutoOn: 'Enter надсилає переклад.',
  typingAutoOff: function (key) { return key ? 'Вимкнено: переклад лише за ' + key + '.' : 'Вимкнено. Признач клавішу вище, щоб перекладати.'; },
  typingAutoKey: 'Клавіша авто',
  typingLangs: 'Мови',
  typingFrom: 'З мови',
  typingTo: 'На мову',
  typingSitesOff: 'Не перекладати на:',
  typingPrivacy: 'Текст перекладається на цьому комп’ютері й нікуди не надсилається.',
  typingPrivacyDeepl: 'З ключем DeepL текст іде в DeepL, без ключа лишається на комп’ютері.',
  langAuto: 'Авто',
  siteLang: 'Мова субтитрів',
  langZhHans: '中文 (спрощ.)',
  langZhHant: '中文 (трад.)',
  support: '♥ Підтримати: Boosty'
};

var S_ES = {
  translator: 'Traductor',
  model: 'Explicación IA',
  words: 'Guardadas',
  clear: 'Borrar',
  cleared: 'Borrado',
  ok: 'listo', download: 'falta descargar',
  noBrowser: 'no en este navegador', noPair: 'par no compatible', noDevice: 'no en este equipo',
  failed: 'error al comprobar',
  why: {
    brave: 'Brave desactiva el traductor y la IA de Chrome - usa Google Chrome 138+',
    noTranslator: 'Sin traductor integrado - necesitas Google Chrome 138+ en un ordenador',
    noAi: 'Sin IA integrada - necesitas Google Chrome 138+ en un ordenador',
    edgeAi: 'Edge aún no tiene explicaciones con IA - la traducción de palabras funciona',
    noBoth: 'Sin traductor ni IA de Chrome - necesitas Google Chrome 138+ en un ordenador',
    pair: 'El traductor de Chrome no admite este par de idiomas - elige otro idioma',
    packDownload: 'Falta el paquete de idioma - abre ⚙ en el vídeo y se descargará solo',
    modelDownload: 'El modelo de IA se descarga con tu primera explicación de una línea',
    device: 'Chrome no puede usar su IA en este equipo - falta memoria o espacio en disco',
    error: 'La comprobación falló - reinicia el navegador'
  },
  half: {
    translator: {
      noTranslator: 'Sin traductor de Chrome',
      pair: 'Chrome no traduce este par',
      packDownload: 'Paquete de idioma - con ⚙ en el vídeo',
      error: 'Falló la comprobación del traductor'
    },
    model: {
      noAi: 'Sin IA de Chrome',
      edgeAi: 'Edge aún no explica con IA',
      modelDownload: 'La IA se descarga al primer uso',
      device: 'La IA de Chrome no va en este equipo',
      error: 'Falló la comprobación de la IA'
    }
  },
  whyMore: {
    modelDownload: 'Necesita 22 GB libres en disco y una conexión sin límite de datos',
    device: 'Necesita una GPU con más de 4 GB de memoria (desde Chrome 140, o 16 GB de RAM y 4 núcleos) y 22 GB libres en disco'
  },
  deeplLabel: 'Clave API de DeepL (frases con modismos)',
  deeplSave: 'Guardar',
  deeplNone: 'Sin clave, las frases guardadas las traduce el modelo integrado de Chrome: entiende los modismos, pero es más lento. Con una clave de DeepL va más rápido: deepl.com → API → Developer (gratis, 1 millón de caracteres en total).',
  deeplNoneEdge: 'Sin clave, las frases guardadas las traduce el traductor integrado de Edge, los modismos palabra por palabra. DeepL sí los entiende: deepl.com → API → Developer (gratis, 1 millón de caracteres en total).',
  deeplOk: function (used, limit) { return 'DeepL activo · ' + used.toLocaleString('es') + ' / ' + limit.toLocaleString('es') + ' caracteres'; },
  deeplBad: 'La clave no funciona: ',
  deeplRemove: 'Quitar',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'la clave no es válida o fue revocada';
    if (code === 456) return 'límite de caracteres agotado';
    if (code === 429) return 'demasiadas solicitudes, prueba más tarde';
    return 'error ' + code;
  },
  deepl451: 'Clave guardada, pero DeepL no atiende solicitudes desde tu país (error 451). Tampoco la necesitas: Chrome traduce las frases en tu propio equipo, sin internet.',
  deeplSaved: 'Clave guardada. No se pudo comprobar: ',
  deeplCleared: 'Clave quitada - Chrome vuelve a traducir las frases.',
  siteLabel: 'En este sitio',
  siteOn: 'Activada',
  siteOff: 'Desactivada',
  closedPlayer: 'El reproductor de esta página no deja a las extensiones leer los subtítulos',
  noScript: 'La extensión aún no funciona en esta pestaña: recarga la página',
  siteNoteOn: 'Haz clic para desactivar la extensión aquí: la página se recarga y el script deja de ejecutarse en ella.',
  siteNoteOff: 'Aquí la extensión está dormida. Haz clic para volver a activarla.',
  siteNoteNone: 'Abre una pestaña con un sitio para activarla o desactivarla en él.',
  siteNoHost: 'sitio no detectado',
  siteDisabledList: 'Desactivada en:',
  siteEnableTitle: 'Volver a activar',
  hotkeys: '<div><b>Pasar el ratón</b> - traducción de la palabra</div>' +
    '<div><b>Clic en una palabra</b> - guardarla; otro clic la quita</div>' +
    '<div><b>Arrastrar sobre palabras</b> - guardar la frase con su traducción</div>' +
    '<div><b>⚙ en el vídeo</b> - tamaño, margen, fondo, idioma de destino, traducción de la frase en el tooltip, pausa al pasar el ratón, traducción junto a palabras y frases guardadas</div>',
  featuresLabel: 'Funciones',
  rareLabel: 'Palabras infrecuentes',
  rareNote: 'Las palabras que no están entre las 5000 más comunes del inglés llevan una pequeña traducción justo encima, en los subtítulos. Las que te encuentres se reúnen en la página de estudio.',
  webLabel: 'Traducir en webs',
  webNote: function (key) { return 'Selecciona una palabra o frase en cualquier página y haz clic en la burbuja' + (key ? ' o pulsa ' + key : '') + ': verás la traducción y un botón Guardar que la añade a tus tarjetas con la frase y la dirección de la página.'; },
  adLabel: 'Saltar anuncios en vídeos',
  adNote: 'Anuncios de YouTube y sus bloques, patrocinios marcados. Datos: SponsorBlock',
  keysLabel: 'Atajos de teclado',
  keysEdit: 'Editar',
  keysReset: 'Restaurar teclas predeterminadas',
  keyNone: 'ninguna',
  keyPress: 'Pulsa…',
  keysHelp: 'Pulsa una combinación de teclas. Esc - cancelar, Backspace - quitar la tecla.',
  keysIntro: 'Haz clic en una tecla a la derecha y pulsa la nueva combinación.',
  keysMac: 'En Mac, Alt es la tecla Option (⌥).',
  keysSaved: function (act, key) { return act + ': ' + (key || 'sin tecla'); },
  keysConflict: function (key, act) { return key + ' ya está asignada a «' + act + '». Cámbiala allí primero.'; },
  keysDone: 'Teclas predeterminadas restauradas.',
  keysStored: 'Ahora mismo dos acciones comparten tecla: ',
  act: {
    mode: 'Modo: HOVER → DUAL → OFF',
    replay: 'Repetir la línea (justo después de un cambio - la anterior)',
    prevLine: 'Línea anterior',
    nextLine: 'Línea siguiente',
    pause: 'Pausar y reanudar',
    saveWord: 'Guardar la palabra bajo el cursor',
    saveLine: 'Guardar toda la línea como frase',
    undo: 'Deshacer el último guardado o borrado',
    explain: 'Explicar la línea: modismos y jerga (con el tooltip abierto)',
    speak: 'Pronunciar la palabra bajo el cursor o toda la línea',
    pageSave: 'En webs: traducir y guardar el texto seleccionado',
    adSkip: 'Saltar anuncio',
    typeTranslate: 'Traducir lo escrito',
    typeAuto: 'Escritura: auto sí/no'
  },
  list: 'Lista',
  study: 'Estudiar',
  exportBtn: 'Exportar',
  share: 'Compartir con un amigo',
  shareHint: 'Copiar un mensaje corto con el enlace a la tienda',
  shareDone: 'Copiado - pégalo en un chat',
  shareMsg: 'Uso esta extensión gratuita de Chrome para subtítulos: pasas el cursor por una palabra y ves la traducción, un clic guarda la palabra con su frase. Chrome de escritorio, sin cuenta.',
  askTitle: 'Valora Subtitle Translator',
  askText: 'Tu lista de palabras está creciendo. Una valoración sincera {store} ayuda a otros a encontrar la extensión y lleva un minuto.',
  askStore: { chrome: 'en Chrome Web Store', edge: 'en Microsoft Edge Add-ons' },
  askRate: 'Valorar',
  askLater: 'Más tarde',
  askNever: 'No mostrar más',
  keysChip: 'Atajos',
  themeLabel: 'Tema',
  themeAuto: 'Sistema',
  themeLight: 'Claro',
  themeDark: 'Oscuro',
  hide: 'Ocultar',
  search: 'buscar palabras y traducciones',
  nothing: 'Sin resultados',
  removeTitle: 'Quitar de la lista',
  clearConfirm: '¿Seguro?',
  phraseWord: function (n) { return n === 1 ? 'frase' : 'frases'; },
  countsTitle: function (w, ph) { return 'Palabras: ' + w + ', frases: ' + ph; },
  more: function (n) { return 'y ' + n + ' más…'; },
  uiLangLabel: 'Idioma de la interfaz',
  uiLangAuto: 'Auto (idioma del navegador)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Traducción al escribir',
  typingNew: 'Nuevo',
  typingOn: 'Traducir mientras escribo',
  typingNote: 'En chats de cualquier sitio: la traducción aparece sobre el campo.',
  typingKey: 'Tecla',
  typingAuto: 'Auto',
  typingAutoOn: 'Enter envía la traducción.',
  typingAutoOff: function (key) { return key ? 'Desactivado: traducción solo con ' + key + '.' : 'Desactivado. Asigna una tecla arriba para traducir.'; },
  typingAutoKey: 'Tecla de auto',
  typingLangs: 'Idiomas',
  typingFrom: 'Del idioma',
  typingTo: 'Al idioma',
  typingSitesOff: 'No traducir en:',
  typingPrivacy: 'El texto se traduce en este ordenador y no se envía a ningún sitio.',
  typingPrivacyDeepl: 'Con clave DeepL el texto va a DeepL; sin ella se queda en el ordenador.',
  langAuto: 'Auto',
  siteLang: 'Idioma de subtítulos',
  langZhHans: '中文 (simplificado)',
  langZhHant: '中文 (tradicional)',
  support: '♥ Apoyar: Boosty'
};

var S_DE = {
  translator: 'Übersetzer',
  model: 'KI-Erklärung',
  words: 'Gespeichert',
  clear: 'Leeren',
  cleared: 'Geleert',
  ok: 'bereit', download: 'Download nötig',
  noBrowser: 'nicht in diesem Browser', noPair: 'Paar nicht unterstützt', noDevice: 'nicht auf diesem Gerät',
  failed: 'Prüfung fehlgeschlagen',
  why: {
    brave: 'Brave schaltet Übersetzer und KI von Chrome ab - nimm Google Chrome 138+',
    noTranslator: 'Kein integrierter Übersetzer - du brauchst Google Chrome 138+ am Computer',
    noAi: 'Keine integrierte KI - du brauchst Google Chrome 138+ am Computer',
    edgeAi: 'Edge hat noch keine KI-Erklärungen - die Wortübersetzung funktioniert',
    noBoth: 'Kein Übersetzer, keine KI von Chrome - du brauchst Google Chrome 138+ am PC',
    pair: 'Chrome übersetzt dieses Sprachpaar nicht - wähle eine andere Sprache',
    packDownload: 'Sprachpaket fehlt noch - öffne ⚙ im Video, dann lädt es von selbst',
    modelDownload: 'Das KI-Modell wird bei deiner ersten Zeilenerklärung geladen',
    device: 'Chromes KI läuft auf diesem Gerät nicht - zu wenig Speicher oder Platz',
    error: 'Prüfung fehlgeschlagen - starte den Browser neu'
  },
  half: {
    translator: {
      noTranslator: 'Kein Chrome-Übersetzer',
      pair: 'Chrome übersetzt dieses Paar nicht',
      packDownload: 'Sprachpaket - über ⚙ im Video',
      error: 'Übersetzer-Prüfung fehlgeschlagen'
    },
    model: {
      noAi: 'Keine Chrome-KI',
      edgeAi: 'Noch keine KI-Erklärungen in Edge',
      modelDownload: 'KI-Modell lädt beim ersten Einsatz',
      device: 'Chromes KI läuft hier nicht',
      error: 'KI-Prüfung fehlgeschlagen'
    }
  },
  whyMore: {
    modelDownload: 'Es braucht 22 GB freien Speicherplatz und eine Verbindung ohne Datenlimit',
    device: 'Es braucht eine GPU mit mehr als 4 GB Speicher (ab Chrome 140 alternativ 16 GB RAM und 4 Kerne) und 22 GB freien Speicherplatz'
  },
  deeplLabel: 'DeepL-API-Schlüssel (versteht Redewendungen)',
  deeplSave: 'Speichern',
  deeplNone: 'Ohne Schlüssel übersetzt das integrierte Modell von Chrome gespeicherte Phrasen - es versteht Redewendungen, ist aber langsamer. Mit einem DeepL-Schlüssel geht es schneller: deepl.com → API → Developer (kostenlos, insgesamt 1 Mio. Zeichen).',
  deeplNoneEdge: 'Ohne Schlüssel übersetzt der integrierte Übersetzer von Edge gespeicherte Phrasen, Redewendungen Wort für Wort. DeepL versteht sie: deepl.com → API → Developer (kostenlos, insgesamt 1 Mio. Zeichen).',
  deeplOk: function (used, limit) { return 'DeepL aktiv · ' + used.toLocaleString('de') + ' / ' + limit.toLocaleString('de') + ' Zeichen'; },
  deeplBad: 'Schlüssel funktioniert nicht: ',
  deeplRemove: 'Entfernen',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'Schlüssel ungültig oder widerrufen';
    if (code === 456) return 'Zeichenlimit aufgebraucht';
    if (code === 429) return 'zu viele Anfragen, versuch es später';
    return 'Fehler ' + code;
  },
  deepl451: 'Schlüssel gespeichert, aber DeepL bedient keine Anfragen aus deinem Land (Fehler 451). Du brauchst ihn auch nicht: Chrome übersetzt Phrasen direkt auf deinem Rechner, ohne Internet.',
  deeplSaved: 'Schlüssel gespeichert. Prüfen ging nicht: ',
  deeplCleared: 'Schlüssel entfernt - Phrasen übersetzt wieder Chrome.',
  siteLabel: 'Auf dieser Seite',
  siteOn: 'An',
  siteOff: 'Aus',
  closedPlayer: 'Der Player auf dieser Seite lässt Erweiterungen die Untertitel nicht lesen',
  noScript: 'Die Erweiterung läuft in diesem Tab noch nicht - lade die Seite neu',
  siteNoteOn: 'Ein Klick schaltet die Erweiterung hier ab: Die Seite lädt neu, und das Skript läuft dort nicht mehr.',
  siteNoteOff: 'Hier schläft die Erweiterung. Ein Klick schaltet sie wieder ein.',
  siteNoteNone: 'Öffne einen Tab mit einer Website, um sie dort ein- oder auszuschalten.',
  siteNoHost: 'keine Website erkannt',
  siteDisabledList: 'Aus auf:',
  siteEnableTitle: 'Wieder einschalten',
  hotkeys: '<div><b>Hovern</b> - Übersetzung des Worts</div>' +
    '<div><b>Klick aufs Wort</b> - speichern, noch ein Klick - entfernen</div>' +
    '<div><b>Über Wörter ziehen</b> - Phrase mit Übersetzung speichern</div>' +
    '<div><b>⚙ im Video</b> - Größe, Abstand, Hintergrund, Zielsprache, Satzübersetzung im Tooltip, Pause beim Hovern, Übersetzung neben gespeicherten Wörtern und Phrasen</div>',
  featuresLabel: 'Funktionen',
  rareLabel: 'Seltene Wörter',
  rareNote: 'Wörter außerhalb der 5000 häufigsten englischen Wörter bekommen direkt in den Untertiteln eine kleine Übersetzung darüber. Seltene Wörter, denen du begegnest, landen auf der Lernseite.',
  webLabel: 'Auf Websites übersetzen',
  webNote: function (key) { return 'Markiere ein Wort oder eine Phrase auf einer beliebigen Seite und klick auf die Blase' + (key ? ' oder drück ' + key : '') + ': Du bekommst die Übersetzung und einen Speichern-Button, der sie mit Satz und Seitenadresse zu deinen Karten hinzufügt.'; },
  adLabel: 'Videowerbung überspringen',
  adNote: 'YouTube-Werbung und Werbeblöcke, markierte Sponsorteile. Daten: SponsorBlock',
  keysLabel: 'Tastenkürzel',
  keysEdit: 'Ändern',
  keysReset: 'Standardtasten zurück',
  keyNone: 'keine',
  keyPress: 'Drück…',
  keysHelp: 'Drück eine Tastenkombination. Esc - abbrechen, Backspace - Taste entfernen.',
  keysIntro: 'Klick rechts auf eine Taste und drück dann die neue Kombination.',
  keysMac: 'Auf dem Mac ist Alt die Option-Taste (⌥).',
  keysSaved: function (act, key) { return act + ': ' + (key || 'keine Taste'); },
  keysConflict: function (key, act) { return key + ' ist schon belegt: „' + act + '“. Ändere zuerst diese Taste.'; },
  keysDone: 'Standardtasten wiederhergestellt.',
  keysStored: 'Gerade teilen sich zwei Aktionen eine Taste: ',
  act: {
    mode: 'Modus: HOVER → DUAL → OFF',
    replay: 'Zeile wiederholen (direkt nach einem Wechsel - die vorige)',
    prevLine: 'Vorige Zeile',
    nextLine: 'Nächste Zeile',
    pause: 'Pause und weiter',
    saveWord: 'Wort unter dem Mauszeiger speichern',
    saveLine: 'Ganze Zeile als Phrase speichern',
    undo: 'Letztes Speichern oder Entfernen rückgängig machen',
    explain: 'Zeile erklären: Redewendungen und Slang (bei offenem Tooltip)',
    speak: 'Wort unter dem Mauszeiger oder ganze Zeile vorlesen',
    pageSave: 'Auf Websites: markierten Text übersetzen und speichern',
    adSkip: 'Werbung überspringen',
    typeTranslate: 'Getippten Text übersetzen',
    typeAuto: 'Tippen: Auto an/aus'
  },
  list: 'Liste',
  study: 'Lernen',
  exportBtn: 'Export',
  share: 'Mit einem Freund teilen',
  shareHint: 'Kurze Nachricht mit dem Store-Link kopieren',
  shareDone: 'Kopiert - in einen Chat einfügen',
  shareMsg: 'Ich nutze diese kostenlose Chrome-Erweiterung für Untertitel: Maus auf ein Wort, und die Übersetzung erscheint; ein Klick speichert das Wort mit seinem Satz. Chrome am Computer, ohne Konto.',
  askTitle: 'Bewerte Subtitle Translator',
  askText: 'Deine Wortliste wächst. Eine ehrliche Bewertung {store} hilft anderen, die Erweiterung zu finden, und dauert eine Minute.',
  askStore: { chrome: 'im Chrome Web Store', edge: 'bei Microsoft Edge Add-ons' },
  askRate: 'Bewerten',
  askLater: 'Später',
  askNever: 'Nicht mehr zeigen',
  keysChip: 'Tasten',
  themeLabel: 'Design',
  themeAuto: 'System',
  themeLight: 'Hell',
  themeDark: 'Dunkel',
  hide: 'Ausblenden',
  search: 'Wörter und Übersetzungen suchen',
  nothing: 'Nichts gefunden',
  removeTitle: 'Aus der Liste entfernen',
  clearConfirm: 'Sicher?',
  phraseWord: function (n) { return n === 1 ? 'Phrase' : 'Phrasen'; },
  countsTitle: function (w, ph) { return 'Wörter: ' + w + ', Phrasen: ' + ph; },
  more: function (n) { return 'und ' + n + ' weitere…'; },
  uiLangLabel: 'Sprache der Oberfläche',
  uiLangAuto: 'Auto (Browsersprache)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Übersetzung beim Tippen',
  typingNew: 'Neu',
  typingOn: 'Beim Tippen übersetzen',
  typingNote: 'In Chats auf jeder Website: Übersetzung über dem Eingabefeld.',
  typingKey: 'Taste',
  typingAuto: 'Auto',
  typingAutoOn: 'Enter sendet die Übersetzung.',
  typingAutoOff: function (key) { return key ? 'Aus: Übersetzung nur mit ' + key + '.' : 'Aus. Weise oben eine Taste zu, um zu übersetzen.'; },
  typingAutoKey: 'Taste für Auto',
  typingLangs: 'Sprachen',
  typingFrom: 'Von Sprache',
  typingTo: 'Nach Sprache',
  typingSitesOff: 'Nicht übersetzen auf:',
  typingPrivacy: 'Der Text wird auf diesem Computer übersetzt und nirgendwohin gesendet.',
  typingPrivacyDeepl: 'Mit DeepL-Schlüssel geht der Text an DeepL, ohne bleibt er hier.',
  langAuto: 'Auto',
  siteLang: 'Untertitelsprache',
  langZhHans: '中文 (vereinfacht)',
  langZhHant: '中文 (traditionell)',
  support: '♥ Unterstützen: Boosty'
};

var S_PT = {
  translator: 'Tradutor',
  model: 'Explicação IA',
  words: 'Salvas',
  clear: 'Limpar',
  cleared: 'Limpo',
  ok: 'pronto', download: 'precisa baixar',
  noBrowser: 'não neste navegador', noPair: 'par não suportado', noDevice: 'não neste aparelho',
  failed: 'falha na verificação',
  why: {
    brave: 'O Brave desativa o tradutor e a IA do Chrome - use o Google Chrome 138+',
    noTranslator: 'Sem tradutor integrado - você precisa do Google Chrome 138+ no computador',
    noAi: 'Sem IA integrada - você precisa do Google Chrome 138+ no computador',
    edgeAi: 'O Edge ainda não tem explicações por IA - a tradução de palavras funciona',
    noBoth: 'Sem tradutor nem IA do Chrome - use o Google Chrome 138+ no computador',
    pair: 'O tradutor do Chrome não suporta este par de idiomas - escolha outro idioma',
    packDownload: 'O pacote de idioma ainda não foi baixado - abra ⚙ no vídeo para começar',
    modelDownload: 'O modelo de IA é baixado na sua primeira explicação de uma linha',
    device: 'O Chrome não roda a IA neste aparelho - falta memória ou espaço em disco',
    error: 'A verificação falhou - reinicie o navegador'
  },
  half: {
    translator: {
      noTranslator: 'Sem tradutor do Chrome',
      pair: 'O Chrome não traduz este par',
      packDownload: 'Pacote de idioma - pelo ⚙ no vídeo',
      error: 'Falha ao verificar o tradutor'
    },
    model: {
      noAi: 'Sem IA do Chrome',
      edgeAi: 'Sem explicações por IA no Edge',
      modelDownload: 'A IA é baixada no primeiro uso',
      device: 'A IA do Chrome não roda neste aparelho',
      error: 'Falha ao verificar a IA'
    }
  },
  whyMore: {
    modelDownload: 'Ele precisa de 22 GB livres em disco e de uma conexão sem limite de dados',
    device: 'Ele precisa de uma GPU com mais de 4 GB de memória (a partir do Chrome 140, ou 16 GB de RAM e 4 núcleos) e de 22 GB livres em disco'
  },
  deeplLabel: 'Chave da API DeepL (entende expressões idiomáticas)',
  deeplSave: 'Salvar',
  deeplNone: 'Sem chave, as expressões salvas são traduzidas pelo modelo integrado do Chrome - ele entende expressões idiomáticas, mas é mais lento. Com uma chave DeepL fica mais rápido: deepl.com → API → Developer (grátis, 1 milhão de caracteres no total).',
  deeplNoneEdge: 'Sem chave, as expressões salvas são traduzidas pelo tradutor integrado do Edge, as idiomáticas ao pé da letra. O DeepL as entende: deepl.com → API → Developer (grátis, 1 milhão de caracteres no total).',
  deeplOk: function (used, limit) { return 'DeepL ativo · ' + used.toLocaleString('pt-BR') + ' / ' + limit.toLocaleString('pt-BR') + ' caracteres'; },
  deeplBad: 'A chave não funciona: ',
  deeplRemove: 'Remover',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'chave inválida ou revogada';
    if (code === 456) return 'limite de caracteres esgotado';
    if (code === 429) return 'muitas solicitações, tente mais tarde';
    return 'erro ' + code;
  },
  deepl451: 'Chave salva, mas o DeepL não atende solicitações do seu país (erro 451). Você nem precisa dela: o Chrome traduz as expressões no seu próprio computador, sem internet.',
  deeplSaved: 'Chave salva. Não deu para verificar: ',
  deeplCleared: 'Chave removida - o Chrome volta a traduzir as expressões.',
  siteLabel: 'Neste site',
  siteOn: 'Ativado',
  siteOff: 'Desativado',
  closedPlayer: 'O player desta página não deixa extensões lerem as legendas',
  noScript: 'A extensão ainda não funciona nesta aba - recarregue a página',
  siteNoteOn: 'Clique para desativar a extensão aqui: a página recarrega e o script deixa de rodar nela.',
  siteNoteOff: 'Aqui a extensão está dormindo. Clique para reativá-la.',
  siteNoteNone: 'Abra uma aba com um site para ativar ou desativar a extensão nele.',
  siteNoHost: 'nenhum site detectado',
  siteDisabledList: 'Desativada em:',
  siteEnableTitle: 'Reativar',
  hotkeys: '<div><b>Passar o mouse</b> - tradução da palavra</div>' +
    '<div><b>Clicar numa palavra</b> - salvar; outro clique remove</div>' +
    '<div><b>Arrastar sobre palavras</b> - salvar a expressão com a tradução</div>' +
    '<div><b>⚙ no vídeo</b> - tamanho, margem, fundo, idioma de destino, tradução da frase no balão, pausa ao passar o mouse, tradução ao lado de palavras e expressões salvas</div>',
  featuresLabel: 'Recursos',
  rareLabel: 'Palavras raras',
  rareNote: 'Palavras fora das 5000 mais comuns do inglês ganham uma pequena tradução logo acima, nas próprias legendas. As palavras raras que você encontrar ficam reunidas na página de estudo.',
  webLabel: 'Traduzir em sites',
  webNote: function (key) { return 'Selecione uma palavra ou expressão em qualquer página e clique na bolha' + (key ? ' ou pressione ' + key : '') + ': aparece a tradução e um botão Salvar que a adiciona aos seus cartões com a frase e o endereço da página.'; },
  adLabel: 'Pular anúncios nos vídeos',
  adNote: 'Anúncios do YouTube e seus blocos, patrocínios marcados. Dados: SponsorBlock',
  keysLabel: 'Atalhos de teclado',
  keysEdit: 'Editar',
  keysReset: 'Restaurar teclas padrão',
  keyNone: 'nenhuma',
  keyPress: 'Pressione…',
  keysHelp: 'Pressione uma combinação de teclas. Esc - cancelar, Backspace - remover a tecla.',
  keysIntro: 'Clique numa tecla à direita e pressione a nova combinação.',
  keysMac: 'No Mac, Alt é a tecla Option (⌥).',
  keysSaved: function (act, key) { return act + ': ' + (key || 'sem tecla'); },
  keysConflict: function (key, act) { return key + ' já está em uso em “' + act + '”. Troque essa primeiro.'; },
  keysDone: 'Teclas padrão restauradas.',
  keysStored: 'Agora duas ações usam a mesma tecla: ',
  act: {
    mode: 'Modo: HOVER → DUAL → OFF',
    replay: 'Repetir a linha (logo após uma troca - a anterior)',
    prevLine: 'Linha anterior',
    nextLine: 'Próxima linha',
    pause: 'Pausar e continuar',
    saveWord: 'Salvar a palavra sob o cursor',
    saveLine: 'Salvar a linha inteira como expressão',
    undo: 'Desfazer o último salvamento ou remoção',
    explain: 'Explicar a linha: expressões e gírias (com o balão aberto)',
    speak: 'Pronunciar a palavra sob o cursor ou a linha inteira',
    pageSave: 'Em sites: traduzir e salvar o texto selecionado',
    adSkip: 'Pular anúncio',
    typeTranslate: 'Traduzir o digitado',
    typeAuto: 'Digitação: auto liga/desliga'
  },
  list: 'Lista',
  study: 'Estudar',
  exportBtn: 'Exportar',
  share: 'Compartilhar com um amigo',
  shareHint: 'Copiar uma mensagem curta com o link da loja',
  shareDone: 'Copiado - cole num chat',
  shareMsg: 'Uso esta extensão gratuita do Chrome para legendas: passe o mouse sobre uma palavra e veja a tradução, um clique salva a palavra com a frase. Chrome no computador, sem conta.',
  askTitle: 'Avalie o Subtitle Translator',
  askText: 'Sua lista de palavras está crescendo. Uma avaliação sincera {store} ajuda outras pessoas a encontrar a extensão e leva um minuto.',
  askStore: { chrome: 'na Chrome Web Store', edge: 'na loja Microsoft Edge Add-ons' },
  askRate: 'Avaliar',
  askLater: 'Mais tarde',
  askNever: 'Não mostrar mais',
  keysChip: 'Atalhos',
  themeLabel: 'Tema',
  themeAuto: 'Sistema',
  themeLight: 'Claro',
  themeDark: 'Escuro',
  hide: 'Ocultar',
  search: 'buscar palavras e traduções',
  nothing: 'Nada encontrado',
  removeTitle: 'Remover da lista',
  clearConfirm: 'Certeza?',
  phraseWord: function (n) { return n === 1 ? 'expressão' : 'expressões'; },
  countsTitle: function (w, ph) { return 'Palavras: ' + w + ', expressões: ' + ph; },
  more: function (n) { return 'mais ' + n + '…'; },
  uiLangLabel: 'Idioma da interface',
  uiLangAuto: 'Auto (idioma do navegador)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Tradução ao digitar',
  typingNew: 'Novo',
  typingOn: 'Traduzir enquanto digito',
  typingNote: 'Em chats de qualquer site: a tradução aparece acima do campo.',
  typingKey: 'Tecla',
  typingAuto: 'Auto',
  typingAutoOn: 'Enter envia a tradução.',
  typingAutoOff: function (key) { return key ? 'Desligado: tradução só com ' + key + '.' : 'Desligado. Defina uma tecla acima para traduzir.'; },
  typingAutoKey: 'Tecla do auto',
  typingLangs: 'Idiomas',
  typingFrom: 'Do idioma',
  typingTo: 'Para o idioma',
  typingSitesOff: 'Não traduzir em:',
  typingPrivacy: 'O texto é traduzido neste computador e não é enviado a lugar nenhum.',
  typingPrivacyDeepl: 'Com chave DeepL o texto vai para o DeepL; sem ela fica no computador.',
  langAuto: 'Auto',
  siteLang: 'Idioma das legendas',
  langZhHans: '中文 (simplificado)',
  langZhHant: '中文 (tradicional)',
  support: '♥ Apoiar: Boosty'
};

var S_PL = {
  translator: 'Tłumacz',
  model: 'Objaśnienia AI',
  words: 'Zapisane',
  clear: 'Wyczyść',
  cleared: 'Wyczyszczono',
  ok: 'gotowy', download: 'trzeba pobrać',
  noBrowser: 'brak w przeglądarce', noPair: 'para nieobsługiwana', noDevice: 'nie na tym urządzeniu',
  failed: 'błąd sprawdzania',
  why: {
    brave: 'Brave wyłącza tłumacza i AI Chrome - potrzebujesz Google Chrome 138+',
    noTranslator: 'Brak wbudowanego tłumacza - potrzebujesz Google Chrome 138+ na komputerze',
    noAi: 'Brak wbudowanej AI - potrzebujesz Google Chrome 138+ na komputerze',
    edgeAi: 'Edge nie ma jeszcze objaśnień AI - tłumaczenie słów działa',
    noBoth: 'Brak tłumacza i AI Chrome - potrzebujesz Google Chrome 138+ na komputerze',
    pair: 'Tłumacz Chrome nie obsługuje tej pary języków - wybierz inny język',
    packDownload: 'Brak pakietu językowego - otwórz ⚙ na filmie, a pobierze się sam',
    modelDownload: 'Model AI pobierze się przy pierwszym objaśnieniu kwestii',
    device: 'AI Chrome nie działa na tym urządzeniu - za mało pamięci lub miejsca',
    error: 'Sprawdzanie nie powiodło się - uruchom ponownie przeglądarkę'
  },
  half: {
    translator: {
      noTranslator: 'Brak tłumacza Chrome',
      pair: 'Chrome nie tłumaczy tej pary',
      packDownload: 'Pakiet językowy - przez ⚙ na filmie',
      error: 'Błąd sprawdzania tłumacza'
    },
    model: {
      noAi: 'Brak AI Chrome',
      edgeAi: 'Brak objaśnień AI w Edge',
      modelDownload: 'AI pobierze się przy pierwszym użyciu',
      device: 'AI Chrome nie działa na tym urządzeniu',
      error: 'Błąd sprawdzania AI'
    }
  },
  whyMore: {
    modelDownload: 'Potrzebuje 22 GB wolnego miejsca na dysku i połączenia bez limitu danych',
    device: 'Potrzebuje karty graficznej z ponad 4 GB pamięci (od Chrome 140 - albo 16 GB RAM i 4 rdzeni) oraz 22 GB wolnego miejsca na dysku'
  },
  deeplLabel: 'Klucz API DeepL (tłumaczy idiomy)',
  deeplSave: 'Zapisz',
  deeplNone: 'Bez klucza zapisane frazy tłumaczy wbudowany model Chrome - rozumie idiomy, ale działa wolniej. Klucz DeepL jest szybszy: deepl.com → API → Developer (za darmo, łącznie 1 mln znaków).',
  deeplNoneEdge: 'Bez klucza zapisane frazy tłumaczy wbudowany tłumacz Edge, idiomy dosłownie. DeepL je rozumie: deepl.com → API → Developer (za darmo, łącznie 1 mln znaków).',
  deeplOk: function (used, limit) { return 'DeepL aktywny · ' + used.toLocaleString('pl') + ' / ' + limit.toLocaleString('pl') + ' znaków'; },
  deeplBad: 'Klucz nie działa: ',
  deeplRemove: 'Usuń',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'klucz jest nieprawidłowy lub unieważniony';
    if (code === 456) return 'limit znaków wyczerpany';
    if (code === 429) return 'za dużo zapytań, spróbuj później';
    return 'błąd ' + code;
  },
  deepl451: 'Klucz zapisany, ale DeepL nie obsługuje zapytań z twojego kraju (błąd 451). Nie jest ci zresztą potrzebny: frazy tłumaczy sam Chrome, na twoim komputerze i bez internetu.',
  deeplSaved: 'Klucz zapisany. Nie udało się go sprawdzić: ',
  deeplCleared: 'Klucz usunięty - frazy znów tłumaczy Chrome.',
  siteLabel: 'Na tej stronie',
  siteOn: 'Włączone',
  siteOff: 'Wyłączone',
  closedPlayer: 'Odtwarzacz na tej stronie nie pozwala rozszerzeniom czytać napisów',
  noScript: 'Rozszerzenie jeszcze nie działa w tej karcie - odśwież stronę',
  siteNoteOn: 'Kliknij, aby wyłączyć tu rozszerzenie: strona się przeładuje, a skrypt przestanie na niej działać.',
  siteNoteOff: 'Tutaj rozszerzenie śpi. Kliknij, aby je z powrotem włączyć.',
  siteNoteNone: 'Otwórz kartę ze stroną, aby włączyć lub wyłączyć na niej rozszerzenie.',
  siteNoHost: 'nie wykryto strony',
  siteDisabledList: 'Wyłączone na:',
  siteEnableTitle: 'Włącz z powrotem',
  hotkeys: '<div><b>Najechanie</b> - tłumaczenie słowa</div>' +
    '<div><b>Klik w słowo</b> - zapisz, ponowny klik - usuń</div>' +
    '<div><b>Przeciągnięcie po słowach</b> - zapisz frazę z tłumaczeniem</div>' +
    '<div><b>⚙ na filmie</b> - rozmiar, odstęp, tło, język tłumaczenia, tłumaczenie zdania w dymku, pauza po najechaniu, tłumaczenie obok zapisanych słów i fraz</div>',
  featuresLabel: 'Funkcje',
  rareLabel: 'Rzadkie słowa',
  rareNote: 'Nad słowami spoza 5000 najczęstszych słów angielskich pojawia się małe tłumaczenie prosto w napisach. Napotkane rzadkie słowa zbierają się na stronie nauki.',
  webLabel: 'Tłumaczenie na stronach',
  webNote: function (key) { return 'Zaznacz słowo lub frazę na dowolnej stronie i kliknij bąbelek' + (key ? ' albo naciśnij ' + key : '') + ': zobaczysz tłumaczenie i przycisk Zapisz, który doda je do fiszek razem ze zdaniem i adresem strony.'; },
  adLabel: 'Pomijanie reklam w filmach',
  adNote: 'Reklamy YouTube i ich bloki, wstawki oznaczone przez widzów. Dane: SponsorBlock',
  keysLabel: 'Skróty klawiszowe',
  keysEdit: 'Zmień',
  keysReset: 'Przywróć domyślne klawisze',
  keyNone: 'brak',
  keyPress: 'Naciśnij…',
  keysHelp: 'Naciśnij kombinację klawiszy. Esc - anuluj, Backspace - usuń klawisz.',
  keysIntro: 'Kliknij klawisz po prawej i naciśnij nową kombinację.',
  keysMac: 'Na Macu klawisz Alt to Option (⌥).',
  keysSaved: function (act, key) { return act + ': ' + (key || 'bez klawisza'); },
  keysConflict: function (key, act) { return key + ' jest już zajęty: „' + act + '”. Najpierw zmień klawisz tam.'; },
  keysDone: 'Przywrócono domyślne klawisze.',
  keysStored: 'Teraz dwie akcje mają ten sam klawisz: ',
  act: {
    mode: 'Tryb: HOVER → DUAL → OFF',
    replay: 'Powtórz kwestię (tuż po zmianie - poprzednią)',
    prevLine: 'Poprzednia kwestia',
    nextLine: 'Następna kwestia',
    pause: 'Pauza i wznowienie',
    saveWord: 'Zapisz słowo pod kursorem',
    saveLine: 'Zapisz całą kwestię jako frazę',
    undo: 'Cofnij ostatnie zapisanie lub usunięcie',
    explain: 'Objaśnij kwestię: idiomy i slang (przy otwartym dymku)',
    speak: 'Wymów słowo pod kursorem lub całą kwestię',
    pageSave: 'Na stronach: przetłumacz i zapisz zaznaczony tekst',
    adSkip: 'Pomiń reklamę',
    typeTranslate: 'Tłumacz wpisany tekst',
    typeAuto: 'Pisanie: auto wł./wył.'
  },
  list: 'Lista',
  study: 'Nauka',
  exportBtn: 'Eksport',
  share: 'Poleć znajomemu',
  shareHint: 'Skopiuj krótką wiadomość z linkiem do sklepu',
  shareDone: 'Skopiowano - wklej na czacie',
  shareMsg: 'Używam darmowego rozszerzenia Chrome do napisów: najeżdżasz na słowo i widzisz tłumaczenie, kliknięcie zapisuje słowo razem ze zdaniem. Chrome na komputerze, bez konta.',
  askTitle: 'Oceń Subtitle Translator',
  askText: 'Twoja lista słów rośnie. Szczera ocena {store} pomaga innym znaleźć rozszerzenie i zajmie minutę.',
  askStore: { chrome: 'w Chrome Web Store', edge: 'w Microsoft Edge Add-ons' },
  askRate: 'Oceń',
  askLater: 'Później',
  askNever: 'Nie pokazuj',
  keysChip: 'Skróty',
  themeLabel: 'Motyw',
  themeAuto: 'Systemowy',
  themeLight: 'Jasny',
  themeDark: 'Ciemny',
  hide: 'Ukryj',
  search: 'szukaj słów i tłumaczeń',
  nothing: 'Nic nie znaleziono',
  removeTitle: 'Usuń z listy',
  clearConfirm: 'Na pewno?',
  phraseWord: function (n) { return pluralPl(n, 'fraza', 'frazy', 'fraz'); },
  countsTitle: function (w, ph) { return 'Słowa: ' + w + ', frazy: ' + ph; },
  more: function (n) { return 'i jeszcze ' + n + '…'; },
  uiLangLabel: 'Język interfejsu',
  uiLangAuto: 'Auto (język przeglądarki)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Tłumaczenie pisania',
  typingNew: 'Nowość',
  typingOn: 'Tłumacz podczas pisania',
  typingNote: 'W czatach na każdej stronie: tłumaczenie nad polem wpisywania.',
  typingKey: 'Klawisz',
  typingAuto: 'Auto',
  typingAutoOn: 'Enter wysyła tłumaczenie.',
  typingAutoOff: function (key) { return key ? 'Wyłączone: tłumaczenie tylko przez ' + key + '.' : 'Wyłączone. Przypisz klawisz wyżej, aby tłumaczyć.'; },
  typingAutoKey: 'Klawisz auto',
  typingLangs: 'Języki',
  typingFrom: 'Z języka',
  typingTo: 'Na język',
  typingSitesOff: 'Nie tłumacz na:',
  typingPrivacy: 'Tekst jest tłumaczony na tym komputerze i nigdzie nie jest wysyłany.',
  typingPrivacyDeepl: 'Z kluczem DeepL tekst trafia do DeepL, bez klucza zostaje na komputerze.',
  langAuto: 'Auto',
  siteLang: 'Język napisów',
  langZhHans: '中文 (uproszczony)',
  langZhHant: '中文 (tradycyjny)',
  support: '♥ Wesprzyj: Boosty'
};

var S_CS = {
  translator: 'Překladač',
  model: 'Vysvětlení AI',
  words: 'Uloženo',
  clear: 'Vymazat',
  cleared: 'Vymazáno',
  ok: 'připraven', download: 'nutné stáhnout',
  noBrowser: 'není v prohlížeči', noPair: 'pár nepodporován', noDevice: 'ne na tomto zařízení',
  failed: 'kontrola selhala',
  why: {
    brave: 'Brave vypíná překladač a AI Chromu - potřebuješ Google Chrome 138+',
    noTranslator: 'Chybí vestavěný překladač - potřebuješ Google Chrome 138+ na počítači',
    noAi: 'Chybí vestavěná AI - potřebuješ Google Chrome 138+ na počítači',
    edgeAi: 'Edge zatím nemá vysvětlení od AI - překlad slov funguje',
    noBoth: 'Chybí překladač i AI Chromu - potřebuješ Google Chrome 138+ na počítači',
    pair: 'Překladač Chromu tento jazykový pár nepodporuje - vyber jiný jazyk',
    packDownload: 'Jazykový balíček ještě není stažený - otevři ⚙ u videa a stáhne se sám',
    modelDownload: 'Model AI se stáhne při prvním vysvětlení repliky',
    device: 'AI Chromu na tomto zařízení neběží - málo paměti nebo místa na disku',
    error: 'Kontrola selhala - restartuj prohlížeč'
  },
  half: {
    translator: {
      noTranslator: 'Chybí překladač Chromu',
      pair: 'Chrome tento pár nepřeloží',
      packDownload: 'Jazykový balíček - přes ⚙ u videa',
      error: 'Kontrola překladače selhala'
    },
    model: {
      noAi: 'Chybí AI Chromu',
      edgeAi: 'Edge zatím nemá vysvětlení AI',
      modelDownload: 'AI se stáhne při prvním použití',
      device: 'AI Chromu na tomto zařízení neběží',
      error: 'Kontrola AI selhala'
    }
  },
  whyMore: {
    modelDownload: 'Potřebuje 22 GB volného místa na disku a připojení bez limitu dat',
    device: 'Potřebuje grafickou kartu s více než 4 GB paměti (od Chrome 140 případně 16 GB RAM a 4 jádra) a 22 GB volného místa na disku'
  },
  deeplLabel: 'Klíč DeepL API (rozumí idiomům)',
  deeplSave: 'Uložit',
  deeplNone: 'Bez klíče překládá uložené fráze vestavěný model Chromu - rozumí idiomům, ale je pomalejší. S klíčem DeepL je to rychlejší: deepl.com → API → Developer (zdarma, celkem 1 mil. znaků).',
  deeplNoneEdge: 'Bez klíče překládá uložené fráze vestavěný překladač Edge, idiomy doslova. DeepL jim rozumí: deepl.com → API → Developer (zdarma, celkem 1 mil. znaků).',
  deeplOk: function (used, limit) { return 'DeepL aktivní · ' + used.toLocaleString('cs') + ' / ' + limit.toLocaleString('cs') + ' znaků'; },
  deeplBad: 'Klíč nefunguje: ',
  deeplRemove: 'Odebrat',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'klíč je neplatný nebo zrušený';
    if (code === 456) return 'limit znaků je vyčerpaný';
    if (code === 429) return 'příliš mnoho požadavků, zkus to později';
    return 'chyba ' + code;
  },
  deepl451: 'Klíč je uložený, ale DeepL neobsluhuje požadavky z tvé země (chyba 451). Ani ho nepotřebuješ: fráze přeloží sám Chrome, přímo v tvém počítači a bez internetu.',
  deeplSaved: 'Klíč je uložený. Ověřit ho nešlo: ',
  deeplCleared: 'Klíč odebrán - fráze zase překládá Chrome.',
  siteLabel: 'Na tomto webu',
  siteOn: 'Zapnuto',
  siteOff: 'Vypnuto',
  closedPlayer: 'Přehrávač na této stránce nedovolí rozšířením číst titulky',
  noScript: 'Rozšíření na této kartě ještě neběží - obnov stránku',
  siteNoteOn: 'Kliknutím rozšíření tady vypneš: stránka se znovu načte a skript na ní už nepoběží.',
  siteNoteOff: 'Tady rozšíření spí. Kliknutím ho zase zapneš.',
  siteNoteNone: 'Otevři kartu s webem - pak na něm půjde rozšíření zapnout nebo vypnout.',
  siteNoHost: 'web nerozpoznán',
  siteDisabledList: 'Vypnuto na:',
  siteEnableTitle: 'Znovu zapnout',
  hotkeys: '<div><b>Najetí myší</b> - překlad slova</div>' +
    '<div><b>Klik na slovo</b> - uložit, další klik - odebrat</div>' +
    '<div><b>Tažení přes slova</b> - uložit frázi s překladem</div>' +
    '<div><b>⚙ u videa</b> - velikost, odsazení, pozadí, cílový jazyk, překlad věty v bublině, pauza při najetí myší, překlad u uložených slov a frází</div>',
  featuresLabel: 'Funkce',
  rareLabel: 'Vzácná slova',
  rareNote: 'Nad slovy mimo 5000 nejčastějších anglických slov se přímo v titulcích objeví malý překlad. Vzácná slova, na která narazíš, se sbírají na stránce procvičování.',
  webLabel: 'Překlad na webech',
  webNote: function (key) { return 'Označ slovo nebo frázi na libovolné stránce a klikni na bublinku' + (key ? ' nebo stiskni ' + key : '') + ': uvidíš překlad a tlačítko Uložit, které ho přidá do kartiček i s větou a adresou stránky.'; },
  adLabel: 'Přeskočit reklamy ve videích',
  adNote: 'Reklamy a reklamní bloky YouTube, vložky označené diváky. Data: SponsorBlock',
  keysLabel: 'Klávesové zkratky',
  keysEdit: 'Upravit',
  keysReset: 'Obnovit výchozí klávesy',
  keyNone: 'žádná',
  keyPress: 'Stiskni…',
  keysHelp: 'Stiskni kombinaci kláves. Esc - zrušit, Backspace - odebrat klávesu.',
  keysIntro: 'Klikni na klávesu vpravo a stiskni novou kombinaci.',
  keysMac: 'Na Macu je klávesa Alt Option (⌥).',
  keysSaved: function (act, key) { return act + ': ' + (key || 'bez klávesy'); },
  keysConflict: function (key, act) { return key + ' už používá akce „' + act + '“. Nejdřív změň klávesu tam.'; },
  keysDone: 'Výchozí klávesy obnoveny.',
  keysStored: 'Teď mají dvě akce stejnou klávesu: ',
  act: {
    mode: 'Režim: HOVER → DUAL → OFF',
    replay: 'Zopakovat repliku (hned po změně - předchozí)',
    prevLine: 'Předchozí replika',
    nextLine: 'Další replika',
    pause: 'Pauza a pokračování',
    saveWord: 'Uložit slovo pod kurzorem',
    saveLine: 'Uložit celou repliku jako frázi',
    undo: 'Vrátit poslední uložení nebo odebrání',
    explain: 'Vysvětlit repliku: idiomy a slang (při otevřené bublině)',
    speak: 'Vyslovit slovo pod kurzorem nebo celou repliku',
    pageSave: 'Na webech: přeložit a uložit označený text',
    adSkip: 'Přeskočit reklamu',
    typeTranslate: 'Přeložit psaný text',
    typeAuto: 'Psaní: auto zap/vyp'
  },
  list: 'Seznam',
  study: 'Procvičit',
  exportBtn: 'Export',
  share: 'Poslat kamarádovi',
  shareHint: 'Zkopírovat krátkou zprávu s odkazem do obchodu',
  shareDone: 'Zkopírováno - vlož do chatu',
  shareMsg: 'Používám bezplatné rozšíření Chrome na titulky: najedeš na slovo a uvidíš překlad, kliknutím slovo uložíš i s větou. Chrome na počítači, bez účtu.',
  askTitle: 'Ohodnoť Subtitle Translator',
  askText: 'Tvůj seznam slov roste. Upřímné hodnocení {store} pomůže ostatním rozšíření najít a zabere minutu.',
  askStore: { chrome: 'v Chrome Web Store', edge: 'v obchodě Microsoft Edge Add-ons' },
  askRate: 'Ohodnotit',
  askLater: 'Později',
  askNever: 'Nezobrazovat',
  keysChip: 'Zkratky',
  themeLabel: 'Motiv',
  themeAuto: 'Systém',
  themeLight: 'Světlý',
  themeDark: 'Tmavý',
  hide: 'Skrýt',
  search: 'hledat slova a překlady',
  nothing: 'Nic nenalezeno',
  removeTitle: 'Odebrat ze seznamu',
  clearConfirm: 'Opravdu?',
  phraseWord: function (n) { return pluralCs(n, 'fráze', 'fráze', 'frází'); },
  countsTitle: function (w, ph) { return 'Slova: ' + w + ', fráze: ' + ph; },
  more: function (n) { return 'a ještě ' + n + '…'; },
  uiLangLabel: 'Jazyk rozhraní',
  uiLangAuto: 'Auto (jazyk prohlížeče)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Překlad psaní',
  typingNew: 'Novinka',
  typingOn: 'Překládat během psaní',
  typingNote: 'V chatech na libovolném webu: překlad nad polem pro psaní.',
  typingKey: 'Klávesa',
  typingAuto: 'Auto',
  typingAutoOn: 'Enter odešle překlad.',
  typingAutoOff: function (key) { return key ? 'Vypnuto: překlad jen přes ' + key + '.' : 'Vypnuto. Nastav klávesu výše, ať můžeš překládat.'; },
  typingAutoKey: 'Klávesa pro auto',
  typingLangs: 'Jazyky',
  typingFrom: 'Z jazyka',
  typingTo: 'Do jazyka',
  typingSitesOff: 'Nepřekládat na:',
  typingPrivacy: 'Text se překládá na tomto počítači a nikam se neodesílá.',
  typingPrivacyDeepl: 'S klíčem DeepL jde text do DeepL, bez klíče zůstává v počítači.',
  langAuto: 'Auto',
  siteLang: 'Jazyk titulků',
  langZhHans: '中文 (zjednodušená)',
  langZhHant: '中文 (tradiční)',
  support: '♥ Podpořit: Boosty'
};

var S_FR = {
  translator: 'Traducteur',
  model: 'Explication IA',
  words: 'Ma liste',
  clear: 'Effacer',
  cleared: 'Effacé',
  ok: 'prêt', download: 'à télécharger',
  noBrowser: 'indisponible dans ce navigateur', noPair: 'paire non prise en charge', noDevice: 'indisponible sur cet appareil',
  failed: 'échec de la vérification',
  why: {
    brave: 'Brave désactive le traducteur et l’IA de Chrome - il faut Google Chrome 138+',
    noTranslator: 'Pas de traducteur intégré - il faut Google Chrome 138+ sur ordinateur',
    noAi: 'Pas d’IA intégrée - il faut Google Chrome 138+ sur ordinateur',
    edgeAi: 'Edge n’a pas encore d’explications par IA - la traduction des mots fonctionne',
    noBoth: 'Ni traducteur ni IA Chrome - il faut Google Chrome 138+ sur ordinateur',
    pair: 'Chrome ne traduit pas cette paire de langues - choisissez une autre langue',
    packDownload: 'Pack de langue pas encore téléchargé - ouvrez ⚙ sur la vidéo',
    modelDownload: 'Le modèle d’IA se télécharge lors de votre première explication de ligne',
    device: 'Pas d’IA Chrome sur cet appareil - mémoire ou disque insuffisant',
    error: 'Échec de la vérification - redémarrez le navigateur'
  },
  half: {
    translator: {
      noTranslator: 'Pas de traducteur Chrome',
      pair: 'Paire non traduisible par Chrome',
      packDownload: 'Pack de langue - via ⚙ sur la vidéo',
      error: 'Échec de la vérification du traducteur'
    },
    model: {
      noAi: 'Pas d’IA Chrome',
      edgeAi: 'Pas encore d’explications IA dans Edge',
      modelDownload: 'Modèle d’IA téléchargé au premier usage',
      device: 'L’IA de Chrome ne fonctionnera pas ici',
      error: 'Échec de la vérification de l’IA'
    }
  },
  whyMore: {
    modelDownload: 'Il faut 22 Go d’espace disque libre et une connexion non limitée',
    device: 'Il faut un GPU de plus de 4 Go de mémoire (à partir de Chrome 140, ou 16 Go de RAM et 4 cœurs) et 22 Go d’espace disque libre'
  },
  deeplLabel: 'Clé API DeepL (traduction d’expressions idiomatiques)',
  deeplSave: 'Enregistrer',
  deeplNone: 'Sans clé, les expressions enregistrées sont traduites par le modèle intégré à Chrome - il comprend les idiomes mais est plus lent. Une clé DeepL est plus rapide : deepl.com → API → Developer (gratuit, 1 million de caractères au total).',
  deeplNoneEdge: 'Sans clé, les expressions enregistrées sont traduites par le traducteur intégré à Edge, les idiomes mot à mot. DeepL les comprend : deepl.com → API → Developer (gratuit, 1 million de caractères au total).',
  deeplOk: function (used, limit) { return 'DeepL actif · ' + used.toLocaleString('fr') + ' / ' + limit.toLocaleString('fr') + ' car.'; },
  deeplBad: 'La clé ne fonctionne pas : ',
  deeplRemove: 'Supprimer',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'clé invalide ou révoquée';
    if (code === 456) return 'limite de caractères atteinte';
    if (code === 429) return 'trop de requêtes, réessayez plus tard';
    return 'erreur ' + code;
  },
  deepl451: 'Clé enregistrée, mais DeepL ne traite pas les requêtes depuis votre pays (erreur 451). Vous n’en avez pas besoin : Chrome traduit les expressions sur votre appareil, sans internet.',
  deeplSaved: 'Clé enregistrée. Vérification impossible : ',
  deeplCleared: 'Clé supprimée - Chrome traduit de nouveau les expressions.',
  siteLabel: 'Sur ce site',
  siteOn: 'Activé',
  siteOff: 'Désactivé',
  closedPlayer: 'Le lecteur de cette page empêche les extensions de lire les sous-titres',
  noScript: 'L’extension ne fonctionne pas encore dans cet onglet : rechargez la page',
  siteNoteOn: 'Cliquez pour désactiver l’extension ici : la page se recharge et le script ne s’y exécute plus.',
  siteNoteOff: 'L’extension est en veille ici. Cliquez pour la réactiver.',
  siteNoteNone: 'Ouvrez un onglet avec un site pour l’activer ou le désactiver.',
  siteNoHost: 'aucun site détecté',
  siteDisabledList: 'Désactivée sur :',
  siteEnableTitle: 'Réactiver',
  hotkeys: '<div><b>Survol</b> - traduction du mot</div>' +
    '<div><b>Clic sur un mot</b> - l’enregistrer, recliquer pour le retirer</div>' +
    '<div><b>Glisser sur plusieurs mots</b> - enregistrer l’expression avec sa traduction</div>' +
    '<div><b>⚙ sur la vidéo</b> - taille, décalage, fond, langue cible, traduction de l’expression dans l’infobulle, pause au survol, traductions à côté des mots et expressions enregistrés</div>',
  featuresLabel: 'Fonctions',
  rareLabel: 'Mots rares',
  rareNote: 'Les mots en dehors des 5000 mots anglais les plus courants reçoivent une petite traduction juste au-dessus dans les sous-titres. Les mots rares rencontrés sont réunis dans la page d’étude.',
  webLabel: 'Traduire sur les sites',
  webNote: function (key) { return 'Sélectionnez un mot ou une phrase sur n’importe quelle page et cliquez sur la bulle' + (key ? ' ou appuyez sur ' + key : '') + ' : traduction et bouton Enregistrer qui l’ajoute à vos cartes avec la phrase et l’adresse de la page.'; },
  adLabel: 'Passer les pubs des vidéos',
  adNote: 'Pubs YouTube et blocs publicitaires, parties sponsorisées signalées par les spectateurs. Données : SponsorBlock',
  keysLabel: 'Raccourcis clavier',
  keysEdit: 'Modifier',
  keysReset: 'Rétablir les touches par défaut',
  keyNone: 'aucune',
  keyPress: 'Appuyez…',
  keysHelp: 'Appuyez sur une combinaison. Esc - annuler, Retour arrière - retirer la touche.',
  keysIntro: 'Cliquez sur une touche à droite, puis appuyez sur la nouvelle combinaison.',
  keysMac: 'Sur Mac, Alt est la touche Option (⌥).',
  keysSaved: function (act, key) { return act + ' : ' + (key || 'aucune touche'); },
  keysConflict: function (key, act) { return key + ' est déjà utilisée par « ' + act + ' ». Modifiez d’abord celle-ci.'; },
  keysDone: 'Touches par défaut rétablies.',
  keysStored: 'Deux actions partagent une touche : ',
  act: {
    mode: 'Mode : SURVOL → DOUBLE → NON',
    replay: 'Rejouer la ligne (juste après un changement - la précédente)',
    prevLine: 'Ligne précédente',
    nextLine: 'Ligne suivante',
    pause: 'Pause et lecture',
    saveWord: 'Enregistrer le mot survolé',
    saveLine: 'Enregistrer toute la ligne comme expression',
    undo: 'Annuler le dernier ajout ou retrait',
    explain: 'Expliquer la ligne : idiomes et argot (infobulle ouverte)',
    speak: 'Lire à voix haute le mot survolé ou toute la ligne',
    pageSave: 'Sur les sites : traduire et enregistrer le texte sélectionné',
    adSkip: 'Passer la pub',
    typeTranslate: 'Traduire le texte saisi',
    typeAuto: 'Saisie : auto oui/non'
  },
  list: 'Liste',
  study: 'Étudier',
  exportBtn: 'Exporter',
  share: 'Partager avec un ami',
  shareHint: 'Copier un court message avec le lien de la boutique',
  shareDone: 'Copié - collez-le dans une discussion',
  shareMsg: 'J’utilise cette extension Chrome gratuite pour les sous-titres : survolez un mot pour voir la traduction, un clic l’enregistre avec sa phrase. Chrome sur ordinateur, sans compte.',
  askTitle: 'Notez Subtitle Translator',
  askText: 'Votre liste de mots s’allonge. Un avis honnête {store} aide d’autres personnes à trouver l’extension et prend une minute.',
  askStore: { chrome: 'sur le Chrome Web Store', edge: 'sur Microsoft Edge Add-ons' },
  askRate: 'Noter',
  askLater: 'Plus tard',
  askNever: 'Ne plus afficher',
  keysChip: 'Raccourcis',
  themeLabel: 'Thème',
  themeAuto: 'Système',
  themeLight: 'Clair',
  themeDark: 'Sombre',
  hide: 'Masquer',
  search: 'rechercher mots et traductions',
  nothing: 'Aucun résultat',
  removeTitle: 'Retirer de la liste',
  clearConfirm: 'Sûr ?',
  phraseWord: function (n) { return n <= 1 ? 'expression' : 'expressions'; },
  countsTitle: function (w, ph) { return 'Mots : ' + w + ', expressions : ' + ph; },
  more: function (n) { return n + ' de plus…'; },
  uiLangLabel: 'Langue de l’interface',
  uiLangAuto: 'Auto (langue du navigateur)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Traduction de la saisie',
  typingNew: 'Nouveau',
  typingOn: 'Traduire pendant la saisie',
  typingNote: 'Dans les chats de tout site : traduction au-dessus du champ.',
  typingKey: 'Touche',
  typingAuto: 'Auto',
  typingAutoOn: 'Entrée envoie la traduction.',
  typingAutoOff: function (key) { return key ? 'Désactivé : traduction seulement avec ' + key + '.' : 'Désactivé. Choisissez une touche ci-dessus pour traduire.'; },
  typingAutoKey: 'Touche auto',
  typingLangs: 'Langues',
  typingFrom: 'Langue source',
  typingTo: 'Langue cible',
  typingSitesOff: 'Ne pas traduire sur :',
  typingPrivacy: 'Le texte est traduit sur cet ordinateur et n’est envoyé nulle part.',
  typingPrivacyDeepl: 'Avec une clé DeepL, le texte va à DeepL ; sans clé, il reste ici.',
  langAuto: 'Auto',
  siteLang: 'Langue des sous-titres',
  langZhHans: '中文 (simplifié)',
  langZhHant: '中文 (traditionnel)',
  support: '♥ Soutenir : Boosty'
};

var S_IT = {
  translator: 'Traduttore',
  model: 'Spiegazione IA',
  words: 'Salvate',
  clear: 'Svuota',
  cleared: 'Svuotata',
  ok: 'pronto', download: 'da scaricare',
  noBrowser: 'non in questo browser', noPair: 'coppia non supportata', noDevice: 'non su questo dispositivo',
  failed: 'verifica non riuscita',
  why: {
    brave: 'Brave disattiva il traduttore e l’IA di Chrome - serve Google Chrome 138+',
    noTranslator: 'Nessun traduttore integrato - serve Google Chrome 138+ su computer',
    noAi: 'Nessuna IA integrata - serve Google Chrome 138+ su computer',
    edgeAi: 'Edge non ha ancora le spiegazioni IA - la traduzione delle parole funziona',
    noBoth: 'Nessun traduttore o IA di Chrome - serve Google Chrome 138+ su computer',
    pair: 'Chrome non traduce questa coppia di lingue - scegli un’altra lingua',
    packDownload: 'Il pacchetto lingua non è ancora scaricato - apri ⚙ sul video per avviarlo',
    modelDownload: 'Il modello IA si scarica con la prima spiegazione di una riga',
    device: 'IA di Chrome non disponibile qui - memoria o disco insufficienti',
    error: 'Verifica non riuscita - riavvia il browser'
  },
  half: {
    translator: {
      noTranslator: 'Nessun traduttore di Chrome',
      pair: 'Chrome non traduce questa coppia',
      packDownload: 'Pacchetto lingua - da ⚙ sul video',
      error: 'Verifica del traduttore non riuscita'
    },
    model: {
      noAi: 'Nessuna IA di Chrome',
      edgeAi: 'Nessuna spiegazione IA in Edge',
      modelDownload: 'Il modello IA si scarica al primo uso',
      device: 'IA di Chrome non disponibile qui',
      error: 'Verifica dell’IA non riuscita'
    }
  },
  whyMore: {
    modelDownload: 'Servono 22 GB di spazio libero su disco e una connessione non a consumo',
    device: 'Serve una GPU con più di 4 GB di memoria (da Chrome 140, oppure 16 GB di RAM e 4 core) e 22 GB di spazio libero su disco'
  },
  deeplLabel: 'Chiave API DeepL (traduzione di frasi con modi di dire)',
  deeplSave: 'Salva',
  deeplNone: 'Senza chiave, le frasi salvate vengono tradotte dal modello integrato di Chrome - capisce i modi di dire ma è più lento. Con una chiave DeepL è più veloce: deepl.com → API → Developer (gratis, 1 milione di caratteri in totale).',
  deeplNoneEdge: 'Senza chiave, le frasi salvate le traduce il traduttore integrato di Edge, i modi di dire alla lettera. DeepL li capisce: deepl.com → API → Developer (gratis, 1 milione di caratteri in totale).',
  deeplOk: function (used, limit) { return 'DeepL attivo · ' + used.toLocaleString('it') + ' / ' + limit.toLocaleString('it') + ' caratteri'; },
  deeplBad: 'La chiave non funziona: ',
  deeplRemove: 'Rimuovi',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'chiave non valida o revocata';
    if (code === 456) return 'limite di caratteri esaurito';
    if (code === 429) return 'troppe richieste, riprova più tardi';
    return 'errore ' + code;
  },
  deepl451: 'Chiave salvata, ma DeepL non serve richieste dal tuo paese (errore 451). Non ti serve: Chrome traduce le frasi sul tuo computer, senza internet.',
  deeplSaved: 'Chiave salvata. Impossibile verificarla: ',
  deeplCleared: 'Chiave rimossa - le frasi tornano a essere tradotte da Chrome.',
  siteLabel: 'Su questo sito',
  siteOn: 'Sì',
  siteOff: 'No',
  closedPlayer: 'Il lettore di questa pagina non lascia leggere i sottotitoli alle estensioni',
  noScript: 'L’estensione non è ancora attiva in questa scheda: ricarica la pagina',
  siteNoteOn: 'Clicca per disattivare l’estensione qui: la pagina si ricarica e lo script non viene più eseguito.',
  siteNoteOff: 'L’estensione qui è inattiva. Clicca per riattivarla.',
  siteNoteNone: 'Apri una scheda con un sito per attivarla o disattivarla.',
  siteNoHost: 'nessun sito rilevato',
  siteDisabledList: 'Disattivata su:',
  siteEnableTitle: 'Riattiva',
  hotkeys: '<div><b>Passa sopra</b> - traduzione della parola</div>' +
    '<div><b>Clic su una parola</b> - la salva, un altro clic la rimuove</div>' +
    '<div><b>Trascina sulle parole</b> - salva la frase con la sua traduzione</div>' +
    '<div><b>⚙ sul video</b> - dimensione, posizione, sfondo, lingua di destinazione, traduzione della frase nel suggerimento, pausa al passaggio, traduzioni accanto a parole e frasi salvate</div>',
  featuresLabel: 'Funzioni',
  rareLabel: 'Parole rare',
  rareNote: 'Le parole fuori dalle 5000 più comuni dell’inglese hanno una piccola traduzione proprio sopra, nei sottotitoli. Le parole rare che incontri finiscono nella pagina di studio.',
  webLabel: 'Traduci sui siti web',
  webNote: function (key) { return 'Seleziona una parola o una frase in qualsiasi pagina e clicca sul fumetto' + (key ? ' o premi ' + key : '') + ': traduzione più un pulsante Salva che la aggiunge alla tua lista con la frase e l’indirizzo della pagina.'; },
  adLabel: 'Salta le pubblicità nei video',
  adNote: 'Pubblicità di YouTube e blocchi di annunci, parti sponsorizzate segnalate dagli spettatori. Dati: SponsorBlock',
  keysLabel: 'Scorciatoie da tastiera',
  keysEdit: 'Modifica',
  keysReset: 'Ripristina i tasti predefiniti',
  keyNone: 'nessuno',
  keyPress: 'Premi…',
  keysHelp: 'Premi una combinazione di tasti. Esc - annulla, Backspace - rimuovi il tasto.',
  keysIntro: 'Clicca un tasto a destra, poi premi la nuova combinazione.',
  keysMac: 'Su Mac, Alt è il tasto Option (⌥).',
  keysSaved: function (act, key) { return act + ': ' + (key || 'nessun tasto'); },
  keysConflict: function (key, act) { return key + ' è già usato da “' + act + '”. Cambia prima quello.'; },
  keysDone: 'Tasti predefiniti ripristinati.',
  keysStored: 'Due azioni condividono un tasto al momento: ',
  act: {
    mode: 'Modalità: HOVER → DUAL → OFF',
    replay: 'Riascolta la riga (subito dopo un cambio - la precedente)',
    prevLine: 'Riga precedente',
    nextLine: 'Riga successiva',
    pause: 'Pausa e riprendi',
    saveWord: 'Salva la parola sotto il cursore',
    saveLine: 'Salva l’intera riga come frase',
    undo: 'Annulla l’ultimo salvataggio o l’ultima rimozione',
    explain: 'Spiega la riga: modi di dire e slang (con un suggerimento aperto)',
    speak: 'Pronuncia la parola sotto il cursore, o l’intera riga',
    pageSave: 'Sui siti web: traduci e salva il testo selezionato',
    adSkip: 'Salta la pubblicità',
    typeTranslate: 'Traduci il testo scritto',
    typeAuto: 'Scrittura: auto sì/no'
  },
  list: 'Lista',
  study: 'Studia',
  exportBtn: 'Esporta',
  share: 'Consiglia a un amico',
  shareHint: 'Copia un breve messaggio con il link dello store',
  shareDone: 'Copiato - incollalo in una chat',
  shareMsg: 'Uso questa estensione gratuita di Chrome per i sottotitoli: passi su una parola e vedi la traduzione, un clic salva la parola con la sua frase. Chrome per desktop, senza account.',
  askTitle: 'Valuta Subtitle Translator',
  askText: 'La tua lista sta crescendo. Una valutazione sincera {store} aiuta altri a trovare l’estensione e richiede un minuto.',
  askStore: { chrome: 'nel Chrome Web Store', edge: 'su Microsoft Edge Add-ons' },
  askRate: 'Valuta',
  askLater: 'Più tardi',
  askNever: 'Non mostrare più',
  keysChip: 'Tasti',
  themeLabel: 'Tema',
  themeAuto: 'Sistema',
  themeLight: 'Chiaro',
  themeDark: 'Scuro',
  hide: 'Nascondi',
  search: 'cerca parole e traduzioni',
  nothing: 'Nessun risultato',
  removeTitle: 'Rimuovi dalla lista',
  clearConfirm: 'Sicuro?',
  phraseWord: function (n) { return n === 1 ? 'frase' : 'frasi'; },
  countsTitle: function (w, ph) { return 'Parole: ' + w + ', frasi: ' + ph; },
  more: function (n) { return 'altre ' + n + '…'; },
  uiLangLabel: 'Lingua dell’interfaccia',
  uiLangAuto: 'Auto (lingua del browser)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Traduzione mentre scrivi',
  typingNew: 'Nuovo',
  typingOn: 'Traduci mentre scrivo',
  typingNote: 'Nelle chat di ogni sito: la traduzione appare sopra il campo.',
  typingKey: 'Tasto',
  typingAuto: 'Auto',
  typingAutoOn: 'Invio manda la traduzione.',
  typingAutoOff: function (key) { return key ? 'Spento: traduzione solo con ' + key + '.' : 'Spento. Assegna un tasto sopra per tradurre.'; },
  typingAutoKey: 'Tasto auto',
  typingLangs: 'Lingue',
  typingFrom: 'Dalla lingua',
  typingTo: 'Alla lingua',
  typingSitesOff: 'Non tradurre su:',
  typingPrivacy: 'Il testo viene tradotto su questo computer e non va da nessuna parte.',
  typingPrivacyDeepl: 'Con la chiave DeepL il testo va a DeepL, senza resta sul computer.',
  langAuto: 'Auto',
  siteLang: 'Lingua sottotitoli',
  langZhHans: '中文 (semplificato)',
  langZhHant: '中文 (tradizionale)',
  support: '♥ Supporta: Boosty'
};

var S_TR = {
  translator: 'Çevirmen',
  model: 'Yapay zekâ açıklaması',
  words: 'Kayıtlı',
  clear: 'Temizle',
  cleared: 'Temizlendi',
  ok: 'hazır', download: 'indirme gerekli',
  noBrowser: 'bu tarayıcıda yok', noPair: 'çift desteklenmiyor', noDevice: 'bu cihazda yok',
  failed: 'kontrol başarısız',
  why: {
    brave: 'Brave çeviriyi ve yapay zekâyı kapatır - Google Chrome 138+ gerekir',
    noTranslator: 'Yerleşik çevirmen yok - bilgisayarda Google Chrome 138+ gerekir',
    noAi: 'Yerleşik yapay zekâ yok - bilgisayarda Google Chrome 138+ gerekir',
    edgeAi: 'Edge’de yapay zekâ açıklaması henüz yok - kelime çevirisi çalışıyor',
    noBoth: 'Chrome çevirmeni ve yapay zekâsı yok - bilgisayarda Google Chrome 138+ gerekir',
    pair: 'Chrome’un çevirmeni bu dil çiftini desteklemiyor - başka bir dil seçin',
    packDownload: 'Dil paketi henüz indirilmedi - başlatmak için videodaki ⚙ simgesini açın',
    modelDownload: 'Yapay zekâ modeli ilk satır açıklamanızla iner',
    device: 'Chrome yapay zekâsı bu cihazda çalışmıyor - bellek veya disk yetersiz',
    error: 'Kontrol başarısız - tarayıcıyı yeniden başlatın'
  },
  half: {
    translator: {
      noTranslator: 'Chrome çevirmeni yok',
      pair: 'Chrome bu çifti çeviremiyor',
      packDownload: 'Dil paketi - videodaki ⚙ ile',
      error: 'Çevirmen kontrolü başarısız'
    },
    model: {
      noAi: 'Chrome yapay zekâsı yok',
      edgeAi: 'Edge’de yapay zekâ açıklaması yok',
      modelDownload: 'Yapay zekâ modeli ilk kullanımda iner',
      device: 'Chrome yapay zekâsı bu cihazda çalışmaz',
      error: 'Yapay zekâ kontrolü başarısız'
    }
  },
  whyMore: {
    modelDownload: '22 GB boş disk alanı ve sınırsız bir bağlantı gerekir',
    device: '4 GB üzeri belleğe sahip bir GPU (Chrome 140 ile birlikte veya 16 GB RAM ve 4 çekirdek) ve 22 GB boş disk alanı gerekir'
  },
  deeplLabel: 'DeepL API anahtarı (deyimleri anlayan ifade çevirisi)',
  deeplSave: 'Kaydet',
  deeplNone: 'Anahtar yoksa kayıtlı ifadeleri Chrome’un yerleşik modeli çevirir - deyimleri anlar ama daha yavaştır. DeepL anahtarı daha hızlıdır: deepl.com → API → Developer (ücretsiz, toplam 1 milyon karakter).',
  deeplNoneEdge: 'Anahtar yoksa kayıtlı ifadeleri Edge’in yerleşik çevirmeni çevirir, deyimleri kelimesi kelimesine. DeepL deyimleri anlar: deepl.com → API → Developer (ücretsiz, toplam 1 milyon karakter).',
  deeplOk: function (used, limit) { return 'DeepL etkin · ' + used.toLocaleString('tr') + ' / ' + limit.toLocaleString('tr') + ' karakter'; },
  deeplBad: 'Anahtar çalışmıyor: ',
  deeplRemove: 'Kaldır',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'anahtar geçersiz veya iptal edilmiş';
    if (code === 456) return 'karakter sınırı doldu';
    if (code === 429) return 'çok fazla istek, sonra deneyin';
    return 'hata ' + code;
  },
  deepl451: 'Anahtar kaydedildi ama DeepL ülkenizden gelen istekleri kabul etmiyor (hata 451). Gerek yok: Chrome ifadeleri kendi makinenizde, internetsiz çevirir.',
  deeplSaved: 'Anahtar kaydedildi. Doğrulanamadı: ',
  deeplCleared: 'Anahtar kaldırıldı - ifadeleri yine Chrome çeviriyor.',
  siteLabel: 'Bu sitede',
  siteOn: 'Açık',
  siteOff: 'Kapalı',
  closedPlayer: 'Bu sayfadaki oynatıcı, uzantıların altyazıları okumasına izin vermiyor',
  noScript: 'Eklenti bu sekmede henüz çalışmıyor - sayfayı yenileyin',
  siteNoteOn: 'Eklentiyi burada kapatmak için tıklayın: sayfa yenilenir ve betik artık çalışmaz.',
  siteNoteOff: 'Eklenti burada uyuyor. Tekrar açmak için tıklayın.',
  siteNoteNone: 'Açıp kapatmak için bir site sekmesi açın.',
  siteNoHost: 'site algılanmadı',
  siteDisabledList: 'Kapalı olduğu siteler:',
  siteEnableTitle: 'Tekrar aç',
  hotkeys: '<div><b>Üzerine gelin</b> - kelime çevirisi</div>' +
    '<div><b>Kelimeye tıklayın</b> - kaydeder, tekrar tıklayınca kaldırır</div>' +
    '<div><b>Kelimeler üzerinde sürükleyin</b> - ifadeyi çevirisiyle kaydedin</div>' +
    '<div><b>Videodaki ⚙</b> - boyut, konum, arka plan, hedef dil, balonda ifade çevirisi, üzerine gelince duraklatma, kayıtlı kelime ve ifadelerin yanında karşılıklar</div>',
  featuresLabel: 'Özellikler',
  rareLabel: 'Nadir kelimeler',
  rareNote: 'En yaygın 5000 İngilizce kelimenin dışındaki kelimelerin hemen üstünde altyazıda küçük bir çeviri görünür. Karşılaştığınız nadir kelimeler çalışma sayfasında toplanır.',
  webLabel: 'Web sitelerinde çevir',
  webNote: function (key) { return 'Herhangi bir sayfada kelime veya ifade seçip balona tıklayın' + (key ? ' ya da ' + key + ' tuşuna basın' : '') + ': çeviri ve cümle ile sayfa adresiyle birlikte kartlarınıza ekleyen bir Kaydet düğmesi.'; },
  adLabel: 'Videolardaki reklamları atla',
  adNote: 'YouTube reklamları ve izleyicilerin işaretlediği sponsor bölümleri. Veri: SponsorBlock',
  keysLabel: 'Klavye kısayolları',
  keysEdit: 'Düzenle',
  keysReset: 'Varsayılan tuşları geri yükle',
  keyNone: 'yok',
  keyPress: 'Basın…',
  keysHelp: 'Bir tuş kombinasyonuna basın. Esc - iptal, Backspace - tuşu kaldır.',
  keysIntro: 'Sağdaki bir tuşa tıklayın, sonra yeni kombinasyona basın.',
  keysMac: 'Mac’te Alt, Option (⌥) tuşudur.',
  keysSaved: function (act, key) { return act + ': ' + (key || 'tuş yok'); },
  keysConflict: function (key, act) { return key + ' zaten “' + act + '” için kullanılıyor. Önce onu değiştirin.'; },
  keysDone: 'Varsayılan tuşlar geri yüklendi.',
  keysStored: 'Şu anda iki eylem aynı tuşu paylaşıyor: ',
  act: {
    mode: 'Mod: ÜZERİNE GELME → ÇİFT → KAPALI',
    replay: 'Satırı tekrar oynat (değişiklikten hemen sonra - önceki satırı)',
    prevLine: 'Önceki satır',
    nextLine: 'Sonraki satır',
    pause: 'Duraklat ve devam et',
    saveWord: 'Üzerindeki kelimeyi kaydet',
    saveLine: 'Tüm satırı ifade olarak kaydet',
    undo: 'Son kaydı veya silmeyi geri al',
    explain: 'Satırı açıkla: deyimler ve argo (balon açıkken)',
    speak: 'Üzerindeki kelimeyi veya tüm satırı seslendir',
    pageSave: 'Web sitelerinde: seçili metni çevir ve kaydet',
    adSkip: 'Reklamı atla',
    typeTranslate: 'Yazılanı çevir',
    typeAuto: 'Yazma: otomatik aç/kapa'
  },
  list: 'Liste',
  study: 'Çalış',
  exportBtn: 'Dışa aktar',
  share: 'Bir arkadaşınla paylaş',
  shareHint: 'Mağaza bağlantılı kısa bir mesaj kopyala',
  shareDone: 'Kopyalandı - sohbete yapıştır',
  shareMsg: 'Altyazılar için bu ücretsiz Chrome eklentisini kullanıyorum: bir kelimenin üzerine gelince çevirisini gösteriyor, tıklayınca kelimeyi cümlesiyle kaydediyor. Masaüstü Chrome, hesap gerekmez.',
  askTitle: 'Subtitle Translator’ı değerlendir',
  askText: 'Kelime listeniz büyüyor. {store} dürüst bir puan, başkalarının eklentiyi bulmasına yardım eder ve bir dakikanızı alır.',
  askStore: { chrome: 'Chrome Web Mağazası’nda', edge: 'Microsoft Edge Add-ons mağazasında' },
  askRate: 'Puan ver',
  askLater: 'Sonra',
  askNever: 'Bir daha gösterme',
  keysChip: 'Kısayollar',
  themeLabel: 'Tema',
  themeAuto: 'Sistem',
  themeLight: 'Açık',
  themeDark: 'Koyu',
  hide: 'Gizle',
  search: 'kelime ve çeviri ara',
  nothing: 'Hiçbir şey bulunamadı',
  removeTitle: 'Listeden kaldır',
  clearConfirm: 'Emin misin?',
  phraseWord: function (n) { return 'ifade'; },
  countsTitle: function (w, ph) { return 'Kelime: ' + w + ', ifade: ' + ph; },
  more: function (n) { return n + ' tane daha…'; },
  uiLangLabel: 'Arayüz dili',
  uiLangAuto: 'Otomatik (tarayıcı dili)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Yazarken çeviri',
  typingNew: 'Yeni',
  typingOn: 'Yazarken çevir',
  typingNote: 'Her sitedeki sohbetlerde: çeviri giriş alanının üstünde.',
  typingKey: 'Tuş',
  typingAuto: 'Otomatik',
  typingAutoOn: 'Enter çeviriyi gönderir.',
  typingAutoOff: function (key) { return key ? 'Kapalı: çeviri yalnızca ' + key + ' ile.' : 'Kapalı. Çeviri için yukarıdan bir tuş ata.'; },
  typingAutoKey: 'Otomatik tuşu',
  typingLangs: 'Diller',
  typingFrom: 'Kaynak dil',
  typingTo: 'Hedef dil',
  typingSitesOff: 'Kapalı siteler:',
  typingPrivacy: 'Metin bu bilgisayarda çevrilir ve hiçbir yere gönderilmez.',
  typingPrivacyDeepl: 'DeepL anahtarıyla metin DeepL’e gider, anahtarsız bilgisayarda kalır.',
  langAuto: 'Otomatik',
  siteLang: 'Altyazı dili',
  langZhHans: '中文 (basitleştirilmiş)',
  langZhHant: '中文 (geleneksel)',
  support: '♥ Destek: Boosty'
};

var S_JA = {
  translator: '翻訳',
  model: 'AI解説',
  words: '保存済み',
  clear: 'クリア',
  cleared: 'クリアしました',
  ok: '準備完了', download: 'ダウンロードが必要',
  noBrowser: 'このブラウザでは非対応', noPair: '非対応の言語ペア', noDevice: 'この端末では非対応',
  failed: 'チェックに失敗',
  why: {
    brave: 'Braveでは Chrome の翻訳とAIが無効です - Google Chrome 138以降が必要です',
    noTranslator: '内蔵翻訳がありません - パソコン版 Google Chrome 138以降が必要です',
    noAi: '内蔵AIがありません - パソコン版 Google Chrome 138以降が必要です',
    edgeAi: 'Edge ではAI解説をまだ利用できません - 単語の翻訳は使えます',
    noBoth: 'Chrome の翻訳もAIもありません - パソコン版 Google Chrome 138以降が必要です',
    pair: 'Chrome の翻訳はこの言語ペアに対応していません - 別の言語を選んでください',
    packDownload: '言語パックが未ダウンロードです - 動画の ⚙ を開くと開始します',
    modelDownload: 'AIモデルは最初の字幕解説時にダウンロードされます',
    device: 'この端末では Chrome のAIが動作しません - メモリまたはディスク容量が不足しています',
    error: 'チェックに失敗しました - ブラウザを再起動してください'
  },
  half: {
    translator: {
      noTranslator: 'Chrome 翻訳なし',
      pair: 'この言語ペアは翻訳不可',
      packDownload: '言語パック - 動画の ⚙ から',
      error: '翻訳のチェックに失敗'
    },
    model: {
      noAi: 'Chrome AIなし',
      edgeAi: 'Edge はAI解説に未対応',
      modelDownload: 'AIモデルは初回使用時に取得',
      device: 'この端末では Chrome AI を使えません',
      error: 'AIのチェックに失敗'
    }
  },
  whyMore: {
    modelDownload: '22 GB の空きディスク容量と、従量課金でない接続が必要です',
    device: '4 GB を超えるメモリのGPU(Chrome 140以降は、RAM 16 GB とコア数4でも可)と、22 GB の空きディスク容量が必要です'
  },
  deeplLabel: 'DeepL APIキー(慣用句に強いフレーズ翻訳)',
  deeplSave: '保存',
  deeplNone: 'キーがない場合、保存したフレーズは Chrome 内蔵モデルで翻訳されます。慣用句にも対応しますが遅めです。DeepL のキーなら高速です: deepl.com → API → Developer(無料、合計100万文字)。',
  deeplNoneEdge: 'キーがない場合、保存したフレーズは Edge 内蔵の翻訳で訳され、慣用句は直訳になります。DeepL のキーなら慣用句にも対応します: deepl.com → API → Developer(無料、合計100万文字)。',
  deeplOk: function (used, limit) { return 'DeepL 有効 · ' + used.toLocaleString('ja') + ' / ' + limit.toLocaleString('ja') + ' 文字'; },
  deeplBad: 'キーが使えません: ',
  deeplRemove: '削除',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'キーが無効か、取り消されています';
    if (code === 456) return '文字数の上限に達しました';
    if (code === 429) return 'リクエストが多すぎます。後でお試しください';
    return 'エラー ' + code;
  },
  deepl451: 'キーは保存しましたが、DeepL はお住まいの国からのリクエストを受け付けません(エラー 451)。不要です: Chrome がお使いのパソコン上でオフラインのままフレーズを翻訳します。',
  deeplSaved: 'キーを保存しました。確認できませんでした: ',
  deeplCleared: 'キーを削除しました - フレーズは再び Chrome が翻訳します。',
  siteLabel: 'このサイト',
  siteOn: 'オン',
  siteOff: 'オフ',
  closedPlayer: 'このページのプレーヤーは拡張機能に閉じられており、字幕を読めません',
  noScript: 'このタブでは拡張機能がまだ動いていません。ページを再読み込みしてください',
  siteNoteOn: 'クリックでここでの拡張機能をオフにします。ページが再読み込みされ、スクリプトは動作しなくなります。',
  siteNoteOff: 'ここでは拡張機能は停止中です。クリックで再びオンにします。',
  siteNoteNone: 'サイトのタブを開くと、オンとオフを切り替えられます。',
  siteNoHost: 'サイトが見つかりません',
  siteDisabledList: 'オフにしたサイト:',
  siteEnableTitle: '再びオンにする',
  hotkeys: '<div><b>ホバー</b> - 単語を翻訳</div>' +
    '<div><b>単語をクリック</b> - 保存、もう一度クリックで削除</div>' +
    '<div><b>単語をドラッグ</b> - フレーズを翻訳つきで保存</div>' +
    '<div><b>動画の ⚙</b> - サイズ、位置、背景、翻訳先の言語、ツールチップのフレーズ翻訳、ホバー時の一時停止、保存した単語やフレーズの横の訳</div>',
  featuresLabel: '機能',
  rareLabel: '珍しい単語',
  rareNote: '英語の頻出5000語に入らない単語は、字幕のすぐ上に小さな訳が付きます。出会った珍しい単語は学習ページに集まります。',
  webLabel: 'ウェブサイトで翻訳',
  webNote: function (key) { return '任意のページで単語やフレーズを選択し、吹き出しをクリック' + (key ? 'か ' + key + ' を押す' : '') + 'と翻訳が表示されます。「保存」ボタンで、例文とページのアドレスつきでカードに追加できます。'; },
  adLabel: '動画の広告をスキップ',
  adNote: 'YouTube の広告と、視聴者がマークしたスポンサー部分。データ: SponsorBlock',
  keysLabel: 'キーボードショートカット',
  keysEdit: '編集',
  keysReset: '初期設定に戻す',
  keyNone: 'なし',
  keyPress: 'キーを押す…',
  keysHelp: 'キーの組み合わせを押してください。Esc - キャンセル、Backspace - キーを削除。',
  keysIntro: '右側のキーをクリックして、新しい組み合わせを押してください。',
  keysMac: 'Mac では Alt は Option (⌥) キーです。',
  keysSaved: function (act, key) { return act + ': ' + (key || 'キーなし'); },
  keysConflict: function (key, act) { return key + ' はすでに「' + act + '」で使われています。先にそちらを変更してください。'; },
  keysDone: '初期設定に戻しました。',
  keysStored: '現在、2つの操作が同じキーを共有しています: ',
  act: {
    mode: 'モード: ホバー → 二重字幕 → オフ',
    replay: '字幕を再生し直す(切り替え直後は前の字幕)',
    prevLine: '前の字幕',
    nextLine: '次の字幕',
    pause: '一時停止と再開',
    saveWord: 'ホバー中の単語を保存',
    saveLine: '字幕全体をフレーズとして保存',
    undo: '直前の保存や削除を元に戻す',
    explain: '字幕を解説: 慣用句とスラング(ツールチップ表示中)',
    speak: 'ホバー中の単語、または字幕全体を読み上げ',
    pageSave: 'ウェブサイトで: 選択したテキストを翻訳して保存',
    adSkip: '広告をスキップ',
    typeTranslate: '入力を翻訳',
    typeAuto: '入力：自動オン/オフ'
  },
  list: 'リスト',
  study: '学習',
  exportBtn: 'エクスポート',
  share: '友達に教える',
  shareHint: 'ストアのリンクつきの短いメッセージをコピー',
  shareDone: 'コピーしました - チャットに貼り付けてください',
  shareMsg: '字幕用の無料の Chrome 拡張機能を使っています。単語にホバーすると訳が出て、クリックすると例文つきで保存できます。パソコン版 Chrome、アカウント不要。',
  askTitle: 'Subtitle Translator を評価',
  askText: '単語リストが増えてきました。{store}での率直な評価は、他の人が拡張機能を見つける助けになります。1分で済みます。',
  askStore: { chrome: 'Chrome ウェブストア', edge: 'Microsoft Edge Add-ons ' },
  askRate: '評価する',
  askLater: '後で',
  askNever: '今後表示しない',
  keysChip: 'キー',
  themeLabel: 'テーマ',
  themeAuto: 'システム',
  themeLight: 'ライト',
  themeDark: 'ダーク',
  hide: '隠す',
  search: '単語と訳を検索',
  nothing: '見つかりません',
  removeTitle: 'リストから削除',
  clearConfirm: 'よろしいですか?',
  phraseWord: function (n) { return 'フレーズ'; },
  countsTitle: function (w, ph) { return '単語: ' + w + '、フレーズ: ' + ph; },
  more: function (n) { return 'ほか ' + n + ' 件…'; },
  uiLangLabel: '表示言語',
  uiLangAuto: '自動(ブラウザの言語)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: '入力の翻訳',
  typingNew: '新機能',
  typingOn: '入力中に翻訳',
  typingNote: 'どのサイトのチャットでも、入力欄の上に翻訳を表示。',
  typingKey: 'キー',
  typingAuto: '自動',
  typingAutoOn: 'Enter で翻訳を送信。',
  typingAutoOff: function (key) { return key ? 'オフ：翻訳は ' + key + ' のみ。' : 'オフ。翻訳するには上でキーを設定。'; },
  typingAutoKey: '自動のキー',
  typingLangs: '言語',
  typingFrom: '翻訳元',
  typingTo: '翻訳先',
  typingSitesOff: '翻訳しないサイト：',
  typingPrivacy: '文字はこのパソコン上で翻訳され、どこにも送信されません。',
  typingPrivacyDeepl: 'DeepL キーがあると DeepL へ、なければこのパソコン内で翻訳。',
  langAuto: '自動',
  siteLang: '字幕の言語',
  langZhHans: '中文 (簡体字)',
  langZhHant: '中文 (繁体字)',
  support: '♥ 支援: Boosty'
};

var S_KO = {
  translator: '번역기',
  model: 'AI 설명',
  words: '단어장',
  clear: '비우기',
  cleared: '비웠습니다',
  ok: '준비됨', download: '다운로드 필요',
  noBrowser: '이 브라우저에 없음', noPair: '지원하지 않는 언어쌍', noDevice: '이 기기에서 불가',
  failed: '확인 실패',
  why: {
    brave: 'Brave는 Chrome의 번역기와 AI를 끕니다 - Google Chrome 138 이상이 필요합니다',
    noTranslator: '내장 번역기가 없습니다 - 컴퓨터의 Google Chrome 138 이상이 필요합니다',
    noAi: '내장 AI가 없습니다 - 컴퓨터의 Google Chrome 138 이상이 필요합니다',
    edgeAi: 'Edge에는 아직 AI 설명이 없습니다 - 단어 번역은 작동합니다',
    noBoth: 'Chrome 번역기와 AI가 없습니다 - 컴퓨터의 Google Chrome 138 이상이 필요합니다',
    pair: 'Chrome 번역기가 이 언어쌍을 지원하지 않습니다 - 다른 언어를 선택하세요',
    packDownload: '언어 팩이 아직 다운로드되지 않았습니다 - 동영상의 ⚙를 열면 시작됩니다',
    modelDownload: 'AI 모델은 첫 자막 설명 때 다운로드됩니다',
    device: 'Chrome AI가 이 기기에서 실행되지 않습니다 - 메모리 또는 디스크 공간 부족',
    error: '확인 실패 - 브라우저를 다시 시작하세요'
  },
  half: {
    translator: {
      noTranslator: 'Chrome 번역기 없음',
      pair: 'Chrome이 이 언어쌍을 번역할 수 없음',
      packDownload: '언어 팩 - 동영상의 ⚙에서',
      error: '번역기 확인 실패'
    },
    model: {
      noAi: 'Chrome AI 없음',
      edgeAi: 'Edge는 AI 설명 미지원',
      modelDownload: 'AI 모델은 처음 사용할 때 다운로드됨',
      device: 'Chrome AI가 이 기기에서 실행되지 않음',
      error: 'AI 확인 실패'
    }
  },
  whyMore: {
    modelDownload: '여유 디스크 공간 22GB와 데이터 제한 없는 연결이 필요합니다',
    device: '메모리 4GB 초과의 GPU(Chrome 140부터는 RAM 16GB와 4코어)와 여유 디스크 공간 22GB가 필요합니다'
  },
  deeplLabel: 'DeepL API 키 (관용구를 이해하는 구문 번역)',
  deeplSave: '저장',
  deeplNone: '키가 없으면 저장한 구문은 Chrome 내장 모델이 번역합니다 - 관용구를 이해하지만 더 느립니다. DeepL 키를 쓰면 더 빠릅니다: deepl.com → API → Developer (무료, 총 100만 자).',
  deeplNoneEdge: '키가 없으면 저장한 구문은 Edge 내장 번역기가 번역하며 관용구는 직역됩니다. DeepL 키를 쓰면 관용구도 이해합니다: deepl.com → API → Developer (무료, 총 100만 자).',
  deeplOk: function (used, limit) { return 'DeepL 사용 중 · ' + used.toLocaleString('ko') + ' / ' + limit.toLocaleString('ko') + '자'; },
  deeplBad: '키가 작동하지 않습니다: ',
  deeplRemove: '삭제',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return '키가 올바르지 않거나 취소되었습니다';
    if (code === 456) return '글자 수 한도를 모두 썼습니다';
    if (code === 429) return '요청이 너무 많습니다. 나중에 다시 시도하세요';
    return '오류 ' + code;
  },
  deepl451: '키는 저장했지만 DeepL이 사용자의 국가에서 오는 요청을 처리하지 않습니다(오류 451). 없어도 됩니다. Chrome이 인터넷 없이 기기에서 구문을 번역합니다.',
  deeplSaved: '키를 저장했습니다. 확인하지 못했습니다: ',
  deeplCleared: '키를 삭제했습니다 - 구문은 다시 Chrome이 번역합니다.',
  siteLabel: '이 사이트에서',
  siteOn: '켜짐',
  siteOff: '꺼짐',
  closedPlayer: '이 페이지의 플레이어는 확장 프로그램이 자막을 읽을 수 없게 막혀 있습니다',
  noScript: '이 탭에서는 확장 프로그램이 아직 작동하지 않습니다. 페이지를 새로고침하세요',
  siteNoteOn: '클릭하면 여기서 확장 프로그램이 꺼집니다. 페이지가 새로고침되고 스크립트가 더 이상 실행되지 않습니다.',
  siteNoteOff: '이 사이트에서는 확장 프로그램이 쉬고 있습니다. 클릭하면 다시 켜집니다.',
  siteNoteNone: '사이트가 열린 탭에서 켜거나 끌 수 있습니다.',
  siteNoHost: '사이트를 찾을 수 없음',
  siteDisabledList: '꺼진 사이트:',
  siteEnableTitle: '다시 켜기',
  hotkeys: '<div><b>마우스를 올리면</b> - 단어 번역</div>' +
    '<div><b>단어 클릭</b> - 저장, 다시 클릭하면 삭제</div>' +
    '<div><b>여러 단어 드래그</b> - 구문을 번역과 함께 저장</div>' +
    '<div><b>동영상의 ⚙</b> - 크기, 위치, 배경, 번역 언어, 툴팁의 구문 번역, 올려두면 일시정지, 저장한 단어와 구문 옆 번역</div>',
  featuresLabel: '기능',
  rareLabel: '희귀 단어',
  rareNote: '가장 흔한 영어 단어 5000개에 없는 단어는 자막에서 바로 위에 작은 번역이 표시됩니다. 만난 희귀 단어는 학습 페이지에 모입니다.',
  webLabel: '웹사이트에서 번역',
  webNote: function (key) { return '아무 페이지에서 단어나 구문을 선택하고 말풍선을 클릭' + (key ? '하거나 ' + key + ' 키를 누르세요' : '하세요') + ': 번역과 함께 문장과 페이지 주소를 카드에 추가하는 저장 버튼이 나타납니다.'; },
  adLabel: '동영상 광고 건너뛰기',
  adNote: 'YouTube 광고와 광고 구간, 시청자가 표시한 스폰서 구간. 데이터: SponsorBlock',
  keysLabel: '단축키',
  keysEdit: '편집',
  keysReset: '기본 키로 복원',
  keyNone: '없음',
  keyPress: '누르세요…',
  keysHelp: '키 조합을 누르세요. Esc - 취소, Backspace - 키 삭제.',
  keysIntro: '오른쪽의 키를 클릭한 다음 새 조합을 누르세요.',
  keysMac: 'Mac에서 Alt는 Option(⌥) 키입니다.',
  keysSaved: function (act, key) { return act + ': ' + (key || '키 없음'); },
  keysConflict: function (key, act) { return key + ' 키는 이미 “' + act + '”에 사용 중입니다. 먼저 그 키를 변경하세요.'; },
  keysDone: '기본 키를 복원했습니다.',
  keysStored: '지금 두 동작이 같은 키를 쓰고 있습니다: ',
  act: {
    mode: '모드: 호버 → 이중 → 끄기',
    replay: '자막 다시 재생 (변경 직후에는 이전 자막)',
    prevLine: '이전 자막',
    nextLine: '다음 자막',
    pause: '일시정지 및 재개',
    saveWord: '가리킨 단어 저장',
    saveLine: '자막 전체를 구문으로 저장',
    undo: '마지막 저장 또는 삭제 취소',
    explain: '자막 설명: 관용구와 속어 (툴팁이 열린 상태에서)',
    speak: '가리킨 단어 또는 자막 전체 읽기',
    pageSave: '웹사이트에서: 선택한 텍스트 번역 및 저장',
    adSkip: '광고 건너뛰기',
    typeTranslate: '입력 번역',
    typeAuto: '입력: 자동 켜기/끄기'
  },
  list: '목록',
  study: '학습',
  exportBtn: '내보내기',
  share: '친구에게 공유',
  shareHint: '스토어 링크가 포함된 짧은 메시지 복사',
  shareDone: '복사했습니다 - 채팅에 붙여넣으세요',
  shareMsg: '자막용 무료 Chrome 확장 프로그램을 쓰고 있어요. 단어에 마우스를 올리면 번역이 나오고, 클릭하면 문장과 함께 단어가 저장됩니다. 데스크톱 Chrome, 계정 필요 없음.',
  askTitle: 'Subtitle Translator 평가하기',
  askText: '단어장이 늘어나고 있네요. {store} 솔직한 평가를 남겨주시면 다른 사람이 확장 프로그램을 찾는 데 도움이 되며, 1분이면 됩니다.',
  askStore: { chrome: 'Chrome 웹 스토어에', edge: 'Microsoft Edge Add-ons에' },
  askRate: '평가하기',
  askLater: '나중에',
  askNever: '다시 표시 안 함',
  keysChip: '단축키',
  themeLabel: '테마',
  themeAuto: '시스템',
  themeLight: '밝게',
  themeDark: '어둡게',
  hide: '숨기기',
  search: '단어와 번역 검색',
  nothing: '결과 없음',
  removeTitle: '목록에서 삭제',
  clearConfirm: '확실한가요?',
  phraseWord: function (n) { return '구문'; },
  countsTitle: function (w, ph) { return '단어: ' + w + ', 구문: ' + ph; },
  more: function (n) { return n + '개 더…'; },
  uiLangLabel: '인터페이스 언어',
  uiLangAuto: '자동 (브라우저 언어)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: '입력 번역',
  typingNew: '새 기능',
  typingOn: '입력하면서 번역',
  typingNote: '모든 사이트의 채팅에서: 입력창 위에 번역 표시.',
  typingKey: '키',
  typingAuto: '자동',
  typingAutoOn: 'Enter로 번역을 보냅니다.',
  typingAutoOff: function (key) { return key ? '꺼짐: ' + key + '로만 번역.' : '꺼짐. 번역하려면 위에서 키를 지정하세요.'; },
  typingAutoKey: '자동 키',
  typingLangs: '언어',
  typingFrom: '원본 언어',
  typingTo: '번역 언어',
  typingSitesOff: '번역 안 함:',
  typingPrivacy: '텍스트는 이 컴퓨터에서 번역되며 어디로도 전송되지 않습니다.',
  typingPrivacyDeepl: 'DeepL 키가 있으면 DeepL로, 없으면 이 컴퓨터에서 번역합니다.',
  langAuto: '자동',
  siteLang: '자막 언어',
  langZhHans: '中文 (간체)',
  langZhHant: '中文 (번체)',
  support: '♥ 후원: Boosty'
};

var S_ID = {
  translator: 'Penerjemah',
  model: 'Penjelasan AI',
  words: 'Daftar',
  clear: 'Hapus',
  cleared: 'Dihapus',
  ok: 'siap', download: 'perlu diunduh',
  noBrowser: 'tidak ada di browser ini', noPair: 'pasangan bahasa tidak didukung', noDevice: 'tidak di perangkat ini',
  failed: 'pemeriksaan gagal',
  why: {
    brave: 'Brave menonaktifkan penerjemah dan AI Chrome - kamu butuh Google Chrome 138+',
    noTranslator: 'Tidak ada penerjemah bawaan - kamu butuh Google Chrome 138+ di komputer',
    noAi: 'Tidak ada AI bawaan - kamu butuh Google Chrome 138+ di komputer',
    edgeAi: 'Edge belum punya penjelasan AI - terjemahan kata tetap berfungsi',
    noBoth: 'Tidak ada penerjemah atau AI Chrome - kamu butuh Google Chrome 138+ di komputer',
    pair: 'Penerjemah Chrome tidak mendukung pasangan bahasa ini - pilih bahasa lain',
    packDownload: 'Paket bahasa belum diunduh - buka ⚙ di video untuk memulai',
    modelDownload: 'Model AI diunduh saat penjelasan baris pertama',
    device: 'Chrome tidak menjalankan AI di perangkat ini - memori atau ruang disk kurang',
    error: 'Pemeriksaan gagal - mulai ulang browser'
  },
  half: {
    translator: {
      noTranslator: 'Tidak ada penerjemah Chrome',
      pair: 'Pasangan ini tak didukung Chrome',
      packDownload: 'Paket bahasa - lewat ⚙ di video',
      error: 'Pemeriksaan penerjemah gagal'
    },
    model: {
      noAi: 'Tidak ada AI Chrome',
      edgeAi: 'Edge belum punya penjelasan AI',
      modelDownload: 'Model AI diunduh saat pertama dipakai',
      device: 'AI Chrome tidak jalan di perangkat ini',
      error: 'Pemeriksaan AI gagal'
    }
  },
  whyMore: {
    modelDownload: 'Butuh ruang disk kosong 22 GB dan koneksi tanpa batas kuota',
    device: 'Butuh GPU dengan memori lebih dari 4 GB (mulai Chrome 140, atau RAM 16 GB dan 4 core) serta ruang disk kosong 22 GB'
  },
  deeplLabel: 'Kunci API DeepL (terjemahan frasa paham idiom)',
  deeplSave: 'Simpan',
  deeplNone: 'Tanpa kunci, frasa tersimpan diterjemahkan oleh model bawaan Chrome - paham idiom tapi lebih lambat. Kunci DeepL lebih cepat: deepl.com → API → Developer (gratis, total 1 juta karakter).',
  deeplNoneEdge: 'Tanpa kunci, frasa tersimpan diterjemahkan oleh penerjemah bawaan Edge, idiom kata demi kata. DeepL memahaminya: deepl.com → API → Developer (gratis, total 1 juta karakter).',
  deeplOk: function (used, limit) { return 'DeepL aktif · ' + used.toLocaleString('id') + ' / ' + limit.toLocaleString('id') + ' karakter'; },
  deeplBad: 'Kunci tidak berfungsi: ',
  deeplRemove: 'Hapus',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return 'kunci tidak valid atau dicabut';
    if (code === 456) return 'batas karakter habis';
    if (code === 429) return 'terlalu banyak permintaan, coba lagi nanti';
    return 'error ' + code;
  },
  deepl451: 'Kunci disimpan, tapi DeepL tidak melayani permintaan dari negaramu (error 451). Kamu tidak memerlukannya: Chrome menerjemahkan frasa di perangkatmu sendiri, tanpa internet.',
  deeplSaved: 'Kunci disimpan. Tidak bisa diverifikasi: ',
  deeplCleared: 'Kunci dihapus - frasa kembali diterjemahkan oleh Chrome.',
  siteLabel: 'Di situs ini',
  siteOn: 'Aktif',
  siteOff: 'Mati',
  closedPlayer: 'Pemutar di halaman ini tidak mengizinkan ekstensi membaca subtitel',
  noScript: 'Ekstensi belum berjalan di tab ini - muat ulang halamannya',
  siteNoteOn: 'Klik untuk mematikan ekstensi di sini: halaman dimuat ulang dan skrip tidak lagi berjalan.',
  siteNoteOff: 'Ekstensi tidak aktif di sini. Klik untuk mengaktifkannya lagi.',
  siteNoteNone: 'Buka tab situs untuk mengaktifkan atau mematikannya.',
  siteNoHost: 'situs tidak terdeteksi',
  siteDisabledList: 'Dimatikan di:',
  siteEnableTitle: 'Aktifkan lagi',
  hotkeys: '<div><b>Arahkan kursor</b> - terjemahan kata</div>' +
    '<div><b>Klik kata</b> - simpan, klik lagi untuk menghapus</div>' +
    '<div><b>Seret melewati beberapa kata</b> - simpan frasa beserta terjemahannya</div>' +
    '<div><b>⚙ di video</b> - ukuran, posisi, latar, bahasa tujuan, terjemahan frasa di tooltip, jeda saat kursor di atas kata, terjemahan di samping kata dan frasa tersimpan</div>',
  featuresLabel: 'Fitur',
  rareLabel: 'Kata langka',
  rareNote: 'Kata di luar 5000 kata bahasa Inggris tersering mendapat terjemahan kecil tepat di atasnya dalam subtitel. Kata langka yang kamu temui dikumpulkan di halaman belajar.',
  webLabel: 'Terjemahkan di situs web',
  webNote: function (key) { return 'Pilih kata atau frasa di halaman mana pun lalu klik gelembung' + (key ? ' atau tekan ' + key : '') + ': terjemahan plus tombol Simpan yang menambahkannya ke kartumu beserta kalimat dan alamat halamannya.'; },
  adLabel: 'Lewati iklan di video',
  adNote: 'Iklan YouTube dan blok iklan, bagian sponsor yang ditandai penonton. Data: SponsorBlock',
  keysLabel: 'Pintasan keyboard',
  keysEdit: 'Ubah',
  keysReset: 'Pulihkan tombol default',
  keyNone: 'kosong',
  keyPress: 'Tekan…',
  keysHelp: 'Tekan kombinasi tombol. Esc - batal, Backspace - hapus tombol.',
  keysIntro: 'Klik tombol di sebelah kanan, lalu tekan kombinasi baru.',
  keysMac: 'Di Mac, Alt adalah tombol Option (⌥).',
  keysSaved: function (act, key) { return act + ': ' + (key || 'tanpa tombol'); },
  keysConflict: function (key, act) { return key + ' sudah dipakai oleh “' + act + '”. Ubah yang itu dulu.'; },
  keysDone: 'Tombol default dipulihkan.',
  keysStored: 'Dua aksi memakai tombol yang sama saat ini: ',
  act: {
    mode: 'Mode: HOVER → DUAL → OFF',
    replay: 'Ulangi baris (tepat setelah pergantian - baris sebelumnya)',
    prevLine: 'Baris sebelumnya',
    nextLine: 'Baris berikutnya',
    pause: 'Jeda dan lanjutkan',
    saveWord: 'Simpan kata di bawah kursor',
    saveLine: 'Simpan seluruh baris sebagai frasa',
    undo: 'Batalkan simpan atau hapus terakhir',
    explain: 'Jelaskan baris: idiom dan slang (saat tooltip terbuka)',
    speak: 'Ucapkan kata di bawah kursor, atau seluruh baris',
    pageSave: 'Di situs web: terjemahkan dan simpan teks terpilih',
    adSkip: 'Lewati iklan',
    typeTranslate: 'Terjemahkan ketikan',
    typeAuto: 'Ketik: otomatis nyala/mati'
  },
  list: 'Daftar',
  study: 'Belajar',
  exportBtn: 'Ekspor',
  share: 'Bagikan ke teman',
  shareHint: 'Salin pesan singkat berisi tautan toko',
  shareDone: 'Disalin - tempel ke obrolan',
  shareMsg: 'Aku pakai ekstensi Chrome gratis ini untuk subtitel: arahkan kursor ke kata dan terjemahannya muncul, klik untuk menyimpan kata beserta kalimatnya. Chrome desktop, tanpa akun.',
  askTitle: 'Beri nilai Subtitle Translator',
  askText: 'Daftar katamu makin banyak. Ulasan jujur {store} membantu orang lain menemukan ekstensi ini dan hanya butuh semenit.',
  askStore: { chrome: 'di Chrome Web Store', edge: 'di Microsoft Edge Add-ons' },
  askRate: 'Beri nilai',
  askLater: 'Nanti',
  askNever: 'Jangan tampilkan lagi',
  keysChip: 'Pintasan',
  themeLabel: 'Tema',
  themeAuto: 'Sistem',
  themeLight: 'Terang',
  themeDark: 'Gelap',
  hide: 'Sembunyikan',
  search: 'cari kata dan terjemahan',
  nothing: 'Tidak ditemukan',
  removeTitle: 'Hapus dari daftar',
  clearConfirm: 'Yakin?',
  phraseWord: function (n) { return 'frasa'; },
  countsTitle: function (w, ph) { return 'Kata: ' + w + ', frasa: ' + ph; },
  more: function (n) { return n + ' lagi…'; },
  uiLangLabel: 'Bahasa antarmuka',
  uiLangAuto: 'Otomatis (bahasa browser)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: 'Terjemahan ketikan',
  typingNew: 'Baru',
  typingOn: 'Terjemahkan saat mengetik',
  typingNote: 'Di chat situs mana pun: terjemahan muncul di atas kolom ketik.',
  typingKey: 'Tombol',
  typingAuto: 'Otomatis',
  typingAutoOn: 'Enter mengirim terjemahan.',
  typingAutoOff: function (key) { return key ? 'Mati: terjemahan hanya dengan ' + key + '.' : 'Mati. Atur tombol di atas untuk menerjemahkan.'; },
  typingAutoKey: 'Tombol otomatis',
  typingLangs: 'Bahasa',
  typingFrom: 'Dari bahasa',
  typingTo: 'Ke bahasa',
  typingSitesOff: 'Tidak diterjemahkan di:',
  typingPrivacy: 'Teks diterjemahkan di komputer ini dan tidak dikirim ke mana pun.',
  typingPrivacyDeepl: 'Dengan kunci DeepL teks dikirim ke DeepL, tanpa kunci tetap di komputer.',
  langAuto: 'Otomatis',
  siteLang: 'Bahasa subtitle',
  langZhHans: '中文 (Sederhana)',
  langZhHant: '中文 (Tradisional)',
  support: '♥ Dukung: Boosty'
};

var S_ZH_CN = {
  translator: '翻译器',
  model: 'AI 讲解',
  words: '生词本',
  clear: '清空',
  cleared: '已清空',
  ok: '就绪', download: '需要下载',
  noBrowser: '此浏览器不支持', noPair: '不支持该语言对', noDevice: '此设备不支持',
  failed: '检查失败',
  why: {
    brave: 'Brave 会关闭 Chrome 的翻译和 AI 功能 - 需要 Google Chrome 138+',
    noTranslator: '没有内置翻译器 - 需要电脑版 Google Chrome 138+',
    noAi: '没有内置 AI - 需要电脑版 Google Chrome 138+',
    edgeAi: 'Edge 暂不支持 AI 讲解 - 单词翻译可正常使用',
    noBoth: '没有 Chrome 翻译器和 AI - 需要电脑版 Google Chrome 138+',
    pair: 'Chrome 翻译器不支持该语言对 - 请选择其他语言',
    packDownload: '语言包尚未下载 - 请在视频上点击 ⚙ 开始下载',
    modelDownload: 'AI 模型会在首次讲解整句时下载',
    device: 'Chrome 无法在此设备上运行 AI - 内存或磁盘空间不足',
    error: '检查失败 - 请重启浏览器'
  },
  half: {
    translator: {
      noTranslator: '没有 Chrome 翻译器',
      pair: 'Chrome 无法翻译该语言对',
      packDownload: '语言包 - 通过视频上的 ⚙ 下载',
      error: '翻译器检查失败'
    },
    model: {
      noAi: '没有 Chrome AI',
      edgeAi: 'Edge 暂无 AI 讲解',
      modelDownload: 'AI 模型会在首次使用时下载',
      device: 'Chrome AI 无法在此设备上运行',
      error: 'AI 检查失败'
    }
  },
  whyMore: {
    modelDownload: '需要 22 GB 可用磁盘空间和不限流量的网络',
    device: '需要显存超过 4 GB 的 GPU(Chrome 140 起也可用 16 GB 内存和 4 核 CPU)以及 22 GB 可用磁盘空间'
  },
  deeplLabel: 'DeepL API 密钥(可识别习语的短语翻译)',
  deeplSave: '保存',
  deeplNone: '没有密钥时,保存的短语由 Chrome 内置模型翻译 - 能理解习语,但速度较慢。使用 DeepL 密钥更快:deepl.com → API → Developer(免费,共 100 万字符)。',
  deeplNoneEdge: '没有密钥时,保存的短语由 Edge 内置翻译器翻译,习语会直译。DeepL 能理解习语:deepl.com → API → Developer(免费,共 100 万字符)。',
  deeplOk: function (used, limit) { return 'DeepL 已启用 · ' + used.toLocaleString('zh-CN') + ' / ' + limit.toLocaleString('zh-CN') + ' 字符'; },
  deeplBad: '密钥无效:',
  deeplRemove: '移除',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return '密钥无效或已被撤销';
    if (code === 456) return '字符额度已用完';
    if (code === 429) return '请求过多,请稍后再试';
    return '错误 ' + code;
  },
  deepl451: '密钥已保存,但 DeepL 不为你所在的国家或地区提供服务(错误 451)。没有关系:Chrome 会在本机翻译短语,无需联网。',
  deeplSaved: '密钥已保存,但无法验证:',
  deeplCleared: '密钥已移除 - 短语将重新由 Chrome 翻译。',
  siteLabel: '在此网站',
  siteOn: '开',
  siteOff: '关',
  closedPlayer: '此页面的播放器不对扩展开放，无法读取字幕',
  noScript: '扩展尚未在此标签页中运行，请重新加载页面',
  siteNoteOn: '点击即可在此网站关闭扩展:页面会重新加载,脚本不再运行。',
  siteNoteOff: '扩展在此网站已休眠。点击可重新开启。',
  siteNoteNone: '请打开一个网站的标签页,再开启或关闭。',
  siteNoHost: '未检测到网站',
  siteDisabledList: '已关闭的网站:',
  siteEnableTitle: '重新开启',
  hotkeys: '<div><b>悬停</b> - 单词翻译</div>' +
    '<div><b>点击单词</b> - 保存,再点一次取消保存</div>' +
    '<div><b>拖选多个单词</b> - 连同翻译一起保存短语</div>' +
    '<div><b>视频上的 ⚙</b> - 大小、偏移、背景、目标语言、提示框中的短语翻译、悬停暂停、已保存单词和短语旁的释义</div>',
  featuresLabel: '功能',
  rareLabel: '生僻词',
  rareNote: '不在英语最常用 5000 词之内的单词,会在字幕中正上方显示一行小字翻译。遇到的生僻词会收集到学习页面。',
  webLabel: '网页翻译',
  webNote: function (key) { return '在任意页面选中单词或短语,点击气泡' + (key ? '或按 ' + key : '') + ':显示翻译,并有“保存”按钮,可连同例句和网页地址一起加入生词本。'; },
  adLabel: '跳过视频广告',
  adNote: 'YouTube 广告和广告段落,以及观众标记的赞助片段。数据来源:SponsorBlock',
  keysLabel: '键盘快捷键',
  keysEdit: '编辑',
  keysReset: '恢复默认快捷键',
  keyNone: '无',
  keyPress: '请按键…',
  keysHelp: '请按下组合键。Esc - 取消,Backspace - 清除按键。',
  keysIntro: '点击右侧的按键,然后按下新的组合键。',
  keysMac: '在 Mac 上,Alt 是 Option (⌥) 键。',
  keysSaved: function (act, key) { return act + ':' + (key || '无按键'); },
  keysConflict: function (key, act) { return key + ' 已被“' + act + '”使用。请先修改那一项。'; },
  keysDone: '已恢复默认快捷键。',
  keysStored: '目前有两个操作使用同一个键:',
  act: {
    mode: '模式:悬停 → 双语 → 关闭',
    replay: '重播当前句(刚切换后 - 重播上一句)',
    prevLine: '上一句',
    nextLine: '下一句',
    pause: '暂停/继续',
    saveWord: '保存悬停的单词',
    saveLine: '将整句保存为短语',
    undo: '撤销上一次保存或移除',
    explain: '讲解整句:习语和俚语(需先打开提示框)',
    speak: '朗读悬停的单词或整句',
    pageSave: '在网页上:翻译并保存选中的文字',
    adSkip: '跳过广告',
    typeTranslate: '翻译输入内容',
    typeAuto: '输入：自动开/关'
  },
  list: '列表',
  study: '学习',
  exportBtn: '导出',
  share: '分享给朋友',
  shareHint: '复制一段带商店链接的简短消息',
  shareDone: '已复制 - 粘贴到聊天中即可',
  shareMsg: '我在用这个免费的 Chrome 扩展看字幕:悬停单词就显示翻译,点击即可连同例句一起保存。电脑版 Chrome,无需账号。',
  askTitle: '为 Subtitle Translator 评分',
  askText: '你的生词本在不断增长。{store}给出真实评分,能帮助更多人发现这个扩展,只需一分钟。',
  askStore: { chrome: '在 Chrome 应用商店', edge: '在 Microsoft Edge Add-ons ' },
  askRate: '去评分',
  askLater: '以后再说',
  askNever: '不再显示',
  keysChip: '快捷键',
  themeLabel: '主题',
  themeAuto: '跟随系统',
  themeLight: '浅色',
  themeDark: '深色',
  hide: '隐藏',
  search: '搜索单词和翻译',
  nothing: '未找到结果',
  removeTitle: '从列表中移除',
  clearConfirm: '确定?',
  phraseWord: function (n) { return '个短语'; },
  countsTitle: function (w, ph) { return '单词:' + w + ',短语:' + ph; },
  more: function (n) { return '还有 ' + n + ' 个…'; },
  uiLangLabel: '界面语言',
  uiLangAuto: '自动(跟随浏览器语言)',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: '输入翻译',
  typingNew: '新',
  typingOn: '边打字边翻译',
  typingNote: '任何网站的聊天中：翻译显示在输入框上方。',
  typingKey: '按键',
  typingAuto: '自动',
  typingAutoOn: '按 Enter 发送译文。',
  typingAutoOff: function (key) { return key ? '已关闭：仅按 ' + key + ' 翻译。' : '已关闭。请在上方设置按键以翻译。'; },
  typingAutoKey: '自动开关键',
  typingLangs: '语言',
  typingFrom: '源语言',
  typingTo: '目标语言',
  typingSitesOff: '不翻译的网站：',
  typingPrivacy: '文字在这台电脑上翻译，不会发送到任何地方。',
  typingPrivacyDeepl: '有 DeepL 密钥时发往 DeepL，没有则在这台电脑上翻译。',
  langAuto: '自动',
  siteLang: '字幕语言',
  langZhHans: '中文 (简体)',
  langZhHant: '中文 (繁体)',
  support: '♥ 支持:Boosty'
};

var S_ZH_TW = {
  translator: '翻譯',
  model: 'AI 解說',
  words: '已儲存',
  clear: '清除',
  cleared: '已清除',
  ok: '已就緒', download: '需要下載',
  noBrowser: '此瀏覽器不支援', noPair: '不支援此語言組合', noDevice: '此裝置不支援',
  failed: '檢查失敗',
  why: {
    brave: 'Brave 會關閉 Chrome 的翻譯與 AI - 需要 Google Chrome 138 以上版本',
    noTranslator: '沒有內建翻譯 - 需要電腦版 Google Chrome 138 以上版本',
    noAi: '沒有內建 AI - 需要電腦版 Google Chrome 138 以上版本',
    edgeAi: 'Edge 尚未支援 AI 解說 - 單字翻譯可正常使用',
    noBoth: '沒有 Chrome 翻譯與 AI - 需要電腦版 Google Chrome 138 以上版本',
    pair: 'Chrome 翻譯不支援此語言組合 - 請選擇其他語言',
    packDownload: '尚未下載語言包 - 請在影片上開啟 ⚙ 開始下載',
    modelDownload: 'AI 模型會在第一次解說字幕時下載',
    device: 'Chrome 無法在此裝置上執行 AI - 記憶體或磁碟空間不足',
    error: '檢查失敗 - 請重新啟動瀏覽器'
  },
  half: {
    translator: {
      noTranslator: '沒有 Chrome 翻譯',
      pair: 'Chrome 無法翻譯此語言組合',
      packDownload: '語言包 - 請透過影片上的 ⚙',
      error: '翻譯檢查失敗'
    },
    model: {
      noAi: '沒有 Chrome AI',
      edgeAi: 'Edge 尚無 AI 解說',
      modelDownload: 'AI 模型會在首次使用時下載',
      device: 'Chrome AI 無法在此裝置上執行',
      error: 'AI 檢查失敗'
    }
  },
  whyMore: {
    modelDownload: '需要 22 GB 可用磁碟空間和非計量付費的網路連線',
    device: '需要記憶體超過 4 GB 的 GPU（Chrome 140 起也可用 16 GB RAM 和 4 核心 CPU）以及 22 GB 可用磁碟空間'
  },
  deeplLabel: 'DeepL API 金鑰（可理解慣用語的片語翻譯）',
  deeplSave: '儲存',
  deeplNone: '沒有金鑰時，已儲存的片語會由 Chrome 內建模型翻譯 - 能理解慣用語，但速度較慢。使用 DeepL 金鑰會更快：deepl.com → API → Developer（免費，共 100 萬字元）。',
  deeplNoneEdge: '沒有金鑰時，已儲存的片語由 Edge 內建翻譯處理，慣用語會直譯。DeepL 能理解慣用語：deepl.com → API → Developer（免費，共 100 萬字元）。',
  deeplOk: function (used, limit) { return 'DeepL 已啟用 · ' + used.toLocaleString('zh-TW') + ' / ' + limit.toLocaleString('zh-TW') + ' 字元'; },
  deeplBad: '金鑰無法使用：',
  deeplRemove: '移除',
  deeplHttp: function (code) {
    if (code === 403 || code === 401) return '金鑰無效或已被撤銷';
    if (code === 456) return '字元額度已用完';
    if (code === 429) return '要求過於頻繁，請稍後再試';
    return '錯誤 ' + code;
  },
  deepl451: '金鑰已儲存，但 DeepL 不為你所在的國家或地區提供服務（錯誤 451）。你並不需要它：Chrome 會在你的電腦上翻譯片語，不需要網路。',
  deeplSaved: '金鑰已儲存，但無法驗證：',
  deeplCleared: '金鑰已移除 - 片語改由 Chrome 翻譯。',
  siteLabel: '在此網站',
  siteOn: '開啟',
  siteOff: '關閉',
  closedPlayer: '此頁面的播放器不開放給擴充功能，無法讀取字幕',
  noScript: '擴充功能尚未在此分頁執行，請重新載入頁面',
  siteNoteOn: '按一下即可在此關閉擴充功能：頁面會重新載入，且指令碼不再於此執行。',
  siteNoteOff: '擴充功能在此處已休眠。按一下即可重新開啟。',
  siteNoteNone: '請開啟網站分頁，才能開啟或關閉。',
  siteNoHost: '未偵測到網站',
  siteDisabledList: '已關閉的網站：',
  siteEnableTitle: '重新開啟',
  hotkeys: '<div><b>滑過</b> - 單字翻譯</div>' +
    '<div><b>點擊單字</b> - 儲存，再點一次即移除</div>' +
    '<div><b>拖曳選取多個單字</b> - 連同翻譯儲存片語</div>' +
    '<div><b>影片上的 ⚙</b> - 大小、位移、背景、目標語言、提示框中的片語翻譯、滑過時暫停、已儲存單字與片語旁的翻譯</div>',
  featuresLabel: '功能',
  rareLabel: '罕見單字',
  rareNote: '不在最常見 5000 個英文單字內的字，會在字幕中正上方顯示小字翻譯。遇到的罕見單字會收集在學習頁面。',
  webLabel: '在網站上翻譯',
  webNote: function (key) { return '在任何頁面選取單字或片語後，點擊氣泡' + (key ? '或按 ' + key : '') + '：顯示翻譯，並提供「儲存」按鈕，將它連同句子與頁面網址加入你的卡片。'; },
  adLabel: '略過影片廣告',
  adNote: 'YouTube 廣告與廣告區塊，以及觀眾標記的贊助段落。資料來源：SponsorBlock',
  keysLabel: '鍵盤快速鍵',
  keysEdit: '編輯',
  keysReset: '還原預設按鍵',
  keyNone: '無',
  keyPress: '請按鍵…',
  keysHelp: '請按下組合鍵。Esc - 取消，Backspace - 移除按鍵。',
  keysIntro: '點擊右側的按鍵，然後按下新的組合鍵。',
  keysMac: '在 Mac 上，Alt 是 Option (⌥) 鍵。',
  keysSaved: function (act, key) { return act + '：' + (key || '無按鍵'); },
  keysConflict: function (key, act) { return key + ' 已被「' + act + '」使用。請先變更該項目。'; },
  keysDone: '已還原預設按鍵。',
  keysStored: '目前有兩個動作使用相同按鍵：',
  act: {
    mode: '模式：HOVER → DUAL → OFF',
    replay: '重播此句（變更後立即使用 - 重播上一句）',
    prevLine: '上一句',
    nextLine: '下一句',
    pause: '暫停與繼續',
    saveWord: '儲存滑過的單字',
    saveLine: '將整句儲存為片語',
    undo: '復原上次的儲存或移除',
    explain: '解說此句：慣用語與俚語（需先開啟提示框）',
    speak: '朗讀滑過的單字或整句',
    pageSave: '在網站上：翻譯並儲存選取的文字',
    adSkip: '略過廣告',
    typeTranslate: '翻譯輸入內容',
    typeAuto: '輸入：自動開/關'
  },
  list: '清單',
  study: '學習',
  exportBtn: '匯出',
  share: '分享給朋友',
  shareHint: '複製附有商店連結的簡短訊息',
  shareDone: '已複製 - 貼到聊天室即可',
  shareMsg: '我用這個免費的 Chrome 擴充功能看字幕：滑過單字就會顯示翻譯，點一下就能連同句子儲存單字。電腦版 Chrome，不用註冊帳號。',
  askTitle: '為 Subtitle Translator 評分',
  askText: '你的單字本越來越豐富了。{store}給個真誠的評分，能幫助更多人找到這個擴充功能，只需一分鐘。',
  askStore: { chrome: '在 Chrome 線上應用程式商店', edge: '在 Microsoft Edge Add-ons ' },
  askRate: '評分',
  askLater: '稍後',
  askNever: '不再顯示',
  keysChip: '快速鍵',
  themeLabel: '主題',
  themeAuto: '跟隨系統',
  themeLight: '淺色',
  themeDark: '深色',
  hide: '隱藏',
  search: '搜尋單字與翻譯',
  nothing: '找不到結果',
  removeTitle: '從清單移除',
  clearConfirm: '確定嗎？',
  phraseWord: function (n) { return '個片語'; },
  countsTitle: function (w, ph) { return '單字：' + w + '，片語：' + ph; },
  more: function (n) { return '還有 ' + n + ' 個…'; },
  uiLangLabel: '介面語言',
  uiLangAuto: '自動（瀏覽器語言）',
  // 1.21: "Typing translation" and the site subtitle language. Hints <= 80 characters.
  typingLabel: '輸入翻譯',
  typingNew: '新',
  typingOn: '邊打字邊翻譯',
  typingNote: '任何網站的聊天中：翻譯顯示在輸入框上方。',
  typingKey: '按鍵',
  typingAuto: '自動',
  typingAutoOn: '按 Enter 傳送譯文。',
  typingAutoOff: function (key) { return key ? '已關閉：僅按 ' + key + ' 翻譯。' : '已關閉。請在上方設定按鍵以翻譯。'; },
  typingAutoKey: '自動開關鍵',
  typingLangs: '語言',
  typingFrom: '來源語言',
  typingTo: '目標語言',
  typingSitesOff: '不翻譯的網站：',
  typingPrivacy: '文字在這台電腦上翻譯，不會傳送到任何地方。',
  typingPrivacyDeepl: '有 DeepL 金鑰時傳往 DeepL，沒有則在這台電腦上翻譯。',
  langAuto: '自動',
  siteLang: '字幕語言',
  langZhHans: '中文 (簡體)',
  langZhHant: '中文 (繁體)',
  support: '♥ 贊助：Boosty'
};

var S_ALL = { en: S_EN, ru: S_RU, uk: S_UK, es: S_ES, de: S_DE, pt: S_PT, pl: S_PL, cs: S_CS, fr: S_FR, it: S_IT, tr: S_TR, ja: S_JA, ko: S_KO, id: S_ID, 'zh-CN': S_ZH_CN, 'zh-TW': S_ZH_TW };
var S = S_ALL[LANG] || S_EN;
// Texts that name the store follow the store of this copy (inEdgeStore), not the browser:
// a copy installed in Edge from the Chrome Web Store links there, so edgeDict leaves them alone.
var S_STORE = { share: S.shareMsg, ask: Object.assign({}, S.askStore) };
if (SubtitleKeymap.isEdge) SubtitleKeymap.edgeDict(S, LANG);
// lang on the page is for fonts: the same ideographs are drawn differently in ja, zh-CN and zh-TW.
try { document.documentElement.lang = S_ALL[LANG] ? LANG : 'en'; } catch (e) { /* noop */ }

// Polish: 1 - one; 2-4 (except 12-14) - few; the rest, and 21, 22... by the last
// digit, - many ("21 słów", not "słowo" as in Russian).
function pluralPl(n, one, few, many) {
  var d = n % 10, h = n % 100;
  if (n === 1) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}

// Czech: 1 - one; 2-4 - few; the rest - many ("21 slov").
function pluralCs(n, one, few, many) {
  if (n === 1) return one;
  if (n >= 2 && n <= 4) return few;
  return many;
}

var WORDS_KEY = 'subtitle-translator:words';
var SETTINGS_KEY = 'subtitle-translator:settings';
var SITES_KEY = 'subtitle-translator:sites';
var SITESET_KEY = 'subtitle-translator:siteSettings';
var THEME_MIRROR = 'subtitle-translator:theme';

function $(id) { return document.getElementById(id); }

function bg(msg) {
  return new Promise(function (resolve, reject) {
    chrome.runtime.sendMessage(msg, function (r) {
      if (chrome.runtime.lastError) { reject(new Error(chrome.runtime.lastError.message)); return; }
      if (!r || r.ok !== true) { reject(new Error((r && r.error) || 'error')); return; }
      resolve(r.value);
    });
  });
}

// Brave since 1.85 turns off Translator and the Prompt API (brave-browser#49502), and
// "not in the browser" there is not a breakage but the browser's decision. Say so directly.
function isBrave() {
  try { return !!(navigator.brave && navigator.brave.isBrave); } catch (e) { return false; }
}

// Stable Edge has no Prompt API: there is no point in advising Chrome there, translation works.
function isEdge() { return SubtitleKeymap.isEdge; }
function edgeNoAi() { return isEdge() && typeof LanguageModel === 'undefined'; }

// Chrome's answer -> a short status in the row and the reason in plain words. A machine
// "unavailable" tells the user nothing: it used to stand in red, while the actual
// reason hid in the title as a code like "unsupported".
// kind: 'translator' or 'model'. Grey 'v off' - the browser or computer simply
// cannot do this, nothing is broken; red 'v bad' - only a real failure.
// key - the reason name in S.why / S.half / S.whyMore.
function statusReason(kind, value) {
  var v = String(value || '');
  if (v === 'available') return { text: S.ok, cls: 'v ok', key: '' };
  if (v === 'downloadable' || v === 'downloading') {
    return { text: S.download, cls: 'v warn', key: kind === 'model' ? 'modelDownload' : 'packDownload' };
  }
  if (v === 'unsupported') {
    return { text: S.noBrowser, cls: 'v off', key: isBrave() ? 'brave' : (kind !== 'model' ? 'noTranslator' : isEdge() ? 'edgeAi' : 'noAi') };
  }
  if (v === 'unavailable') {
    return kind === 'model'
      ? { text: S.noDevice, cls: 'v off', key: 'device' }
      : { text: S.noPair, cls: 'v off', key: 'pair' };
  }
  // Chrome's own words go to the console: they explain nothing to the user.
  console.warn('[subtitle-translator]', kind, v);
  return { text: S.failed, cls: 'v bad', key: 'error' };
}

// Details that do not fit in the line under the rows go to the row's tooltip.
function reasonTitle(r) {
  // The model requirements in whyMore are Chrome's, Edge has different ones.
  var more = isEdge() && r.kind === 'model' ? '' : S.whyMore[r.key];
  return S.why[r.key] + (more ? '. ' + more : '');
}

function badge(el, kind, value) {
  var r = statusReason(kind, value);
  r.kind = kind;
  el.textContent = r.text;
  el.className = r.cls;
  if (r.key) el.title = reasonTitle(r);
  else el.removeAttribute('title');
  return r;
}

// One line in the status card, no longer than two lines. One reason - its full
// short text. Two - either a shared text (Brave, "neither one", lost connection
// to the worker) or two halves from S.half.
function hintText(list) {
  var rs = [];
  for (var i = 0; i < list.length; i++) if (list[i] && list[i].key) rs.push(list[i]);
  if (!rs.length) return '';
  if (rs.length === 1 || rs[0].key === rs[1].key) return S.why[rs[0].key];
  var keys = [rs[0].key, rs[1].key];
  if (keys.indexOf('brave') !== -1) return S.why.brave;
  if (keys[0] === 'noTranslator' && keys[1] === 'noAi') return S.why.noBoth;
  // Edge before 148: the translator itself comes first, it is too early to talk about the AI.
  if (keys[0] === 'noTranslator' && keys[1] === 'edgeAi') return S.why.noTranslator;
  var parts = [];
  for (var j = 0; j < rs.length; j++) parts.push(S.half[rs[j].kind][rs[j].key]);
  return parts.join('. ');
}

function statusHint(list) {
  var text = hintText(list);
  var hint = $('status-hint');
  hint.textContent = text ? text + '.' : '';
  hint.hidden = !text;
}

var cachedWords = [];
var listOpen = false;
var shownCount = null;   // how many entries the counter showed last time

function refreshWords() {
  chrome.storage.local.get([WORDS_KEY], function (items) {
    var words = items[WORDS_KEY] || [];
    cachedWords = words;
    var phrases = 0;
    for (var i = 0; i < words.length; i++) if (words[i].type === 'phrase') phrases++;
    var counter = $('v-words');
    counter.textContent = phrases
      ? (words.length - phrases) + ' + ' + phrases + ' ' + S.phraseWord(phrases)
      : String(words.length);
    counter.title = S.countsTitle(words.length - phrases, phrases);
    counter.className = 'v';
    // A decreasing counter means a delete or clear right here, confirmed by
    // the disappearing row itself. The first render on open is not an event either.
    if (shownCount !== null && words.length > shownCount) {
      counter.removeAttribute('data-bump');
      void counter.offsetWidth;   // without a reflow the same attribute does not restart the animation
      counter.setAttribute('data-bump', '1');
    }
    shownCount = words.length;
    if (listOpen) renderList();
  });
}

// Saved words: new entries on top, ✕ removes an entry. The list is long, so
// draw the first 200 matches - the rest are reached by search.
function renderList() {
  var box = $('list');
  var q = $('q').value.trim().toLowerCase();
  while (box.firstChild) box.removeChild(box.firstChild);

  var shown = 0;
  var hidden = 0;
  for (var i = cachedWords.length - 1; i >= 0; i--) {
    var entry = cachedWords[i];
    var word = String(entry.word || '');
    var translation = String(entry.translation || '');
    if (q && (word + ' ' + translation).toLowerCase().indexOf(q) === -1) continue;
    if (shown >= 200) { hidden++; continue; }
    shown++;
    box.appendChild(listRow(entry, word, translation));
  }

  if (!shown) {
    var none = document.createElement('div');
    none.className = 'none';
    none.textContent = S.nothing;
    box.appendChild(none);
    return;
  }
  if (hidden) {
    var rest = document.createElement('div');
    rest.className = 'none';
    rest.textContent = S.more(hidden);
    box.appendChild(rest);
  }
}

function listRow(entry, word, translation) {
  var row = document.createElement('div');
  row.className = entry.type === 'phrase' ? 'item ph' : 'item';

  var w = document.createElement('span');
  w.className = 'w';
  w.textContent = word;

  var t = document.createElement('span');
  t.className = 't';
  t.textContent = translation;

  var x = document.createElement('button');
  x.className = 'icon danger x';   // the look comes from ui.css, popup.html adjusts the size
  x.type = 'button';
  x.textContent = '✕';
  x.title = S.removeTitle;
  x.addEventListener('click', function () { removeEntry(entry); });

  row.appendChild(w);
  row.appendChild(t);
  row.appendChild(x);
  return row;
}

function removeEntry(entry) {
  var type = entry.type === 'phrase' ? 'phrase' : 'word';
  var key = String(entry.word || '').toLowerCase();
  var next = [];
  for (var i = 0; i < cachedWords.length; i++) {
    var it = cachedWords[i];
    var same = String(it.word || '').toLowerCase() === key && (it.type === 'phrase' ? 'phrase' : 'word') === type;
    if (!same) next.push(it);
  }
  var patch = {};
  patch[WORDS_KEY] = next;
  chrome.storage.local.set(patch, function () {
    cachedWords = next;
    refreshWords();      // tabs with videos pick up the change through storage.onChanged
  });
}

$('l-translator').textContent = S.translator;
$('l-model').textContent = S.model;   // renderKeys fills in the key
$('l-words').textContent = S.words;
$('btn-export').textContent = S.exportBtn;
$('btn-list').textContent = S.list;

/* ---------------- 1.20: review request ----------------
   The word count comes from the same local word list when the popup opens; no new counters,
   nothing goes out. The reviewAsk.since countdown is set by the background on install
   or update. One text for everyone: no stars, no "do you like it?", no rewards. */
var STORE_ID = 'floomboamhlmkalghefpabefhciknllf';
// A copy from the Edge store has its own id and its own store page. One installed in
// Edge from the Chrome Web Store keeps the Chrome id - its reviews are where it came from.
function inEdgeStore() {
  var id = chrome.runtime.id;
  return isEdge() && !!id && id !== STORE_ID;
}
function storePage() {
  return inEdgeStore() ? 'https://microsoftedge.microsoft.com/addons/detail/' + chrome.runtime.id
    : 'https://chromewebstore.google.com/detail/' + STORE_ID;
}
function reviewUrl() { return storePage() + (inEdgeStore() ? '' : '/reviews'); }
function askText() { return S.askText.replace('{store}', S_STORE.ask[inEdgeStore() ? 'edge' : 'chrome']); }
var REVIEW_DAY = 24 * 3600 * 1000;

// Whether to show the card. ask - reviewAsk from storage: since (ms), later (pressed
// "Later"), never (never again). A pure function - a browser test checks it.
function reviewAskShow(ask, words, now) {
  if (!ask || !ask.since || ask.never) return false;
  if (now - ask.since < REVIEW_DAY) return false;     // not on the install day
  return words >= (ask.later ? 30 : 3);
}

// What to write after the button: "Later" the second time (at 30 words) means never.
function reviewAskAfter(ask, button) {
  var next = {};
  for (var k in ask) if (Object.prototype.hasOwnProperty.call(ask, k)) next[k] = ask[k];
  if (button === 'later' && !ask.later) next.later = true;
  else next.never = true;
  return next;
}

function reviewAskClose() {
  var card = $('ask');
  var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (still) { card.hidden = true; return; }
  card.style.height = card.offsetHeight + 'px';
  void card.offsetHeight;   // without a reflow the height transition does not start
  card.classList.add('closing');
  setTimeout(function () { card.hidden = true; card.classList.remove('closing'); card.style.height = ''; }, 180);
}

function reviewAskInit() {
  $('ask-t').textContent = S.askTitle;
  $('ask-x').textContent = askText();
  $('ask-rate').textContent = S.askRate;
  $('ask-later').textContent = S.askLater;
  $('ask-never').textContent = S.askNever;
  chrome.storage.local.get([WORDS_KEY, 'reviewAsk'], function (items) {
    var list = items[WORDS_KEY] || [];
    var words = 0;
    for (var i = 0; i < list.length; i++) if (list[i].type !== 'phrase') words++;
    var ask = items.reviewAsk || {};
    if (!reviewAskShow(ask, words, Date.now())) return;
    $('ask').hidden = false;
    function answer(button) {
      if (button === 'rate') chrome.tabs.create({ url: reviewUrl() });
      chrome.storage.local.set({ reviewAsk: reviewAskAfter(ask, button) });
      reviewAskClose();
    }
    $('ask-rate').addEventListener('click', function () { answer('rate'); });
    $('ask-later').addEventListener('click', function () { answer('later'); });
    $('ask-never').addEventListener('click', function () { answer('never'); });
  });
}
reviewAskInit();

/* ---------------- 1.20: "Share with a friend" ----------------
   The text and the link go to the clipboard, nothing more. No share sheet, no sending:
   the store rule is not to send messages on the user's behalf without their confirmation.
   The write happens inside the click: outside a gesture the clipboard is closed, and we do not ask for a new permission. */
var SHARE_ICON = 'M8 10V2.5M5.25 5.25L8 2.5l2.75 2.75M4.5 7.5H4a1 1 0 0 0-1 1v4.5a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V8.5a1 1 0 0 0-1-1h-.5';
var SHARE_CHECK = 'M3.5 8.5l3 3 6-7';
var shareTimer = null;

function shareText() { return (inEdgeStore() ? S.shareMsg : S_STORE.share) + '\n' + storePage() + '?utm_source=share'; }

// Fallback for a browser where navigator.clipboard refused (focus moved,
// policy): execCommand copies the selection of a temporary field in the same click.
function shareCopyFallback(text) {
  var ta = document.createElement('textarea');
  ta.value = text;
  ta.setAttribute('readonly', '');
  ta.style.position = 'fixed';
  ta.style.opacity = '0';
  document.body.appendChild(ta);
  ta.select();
  var ok = false;
  try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
  ta.remove();
  return ok;
}

function shareShow(done) {
  var btn = $('btn-share');
  $('share-label').textContent = done ? S.shareDone : S.share;
  $('share-ico').setAttribute('d', done ? SHARE_CHECK : SHARE_ICON);
  btn.classList.toggle('done', done);
}

$('btn-share').title = S.shareHint;
shareShow(false);
$('btn-share').addEventListener('click', function () {
  var text = shareText();
  function ok() {
    shareShow(true);
    clearTimeout(shareTimer);
    shareTimer = setTimeout(function () { shareShow(false); }, 2500);
  }
  function fallback() { if (shareCopyFallback(text)) ok(); }
  var p = null;
  try { p = navigator.clipboard && navigator.clipboard.writeText(text); } catch (e) { p = null; }
  if (p && typeof p.then === 'function') p.then(ok, fallback);
  else fallback();
});
$('btn-clear').textContent = S.clear;
$('q').placeholder = S.search;

$('btn-list').addEventListener('click', function () {
  listOpen = !listOpen;
  $('vocab').className = listOpen ? 'vocab open' : 'vocab';
  $('btn-list').textContent = listOpen ? S.hide : S.list;
  if (listOpen) { renderList(); $('q').focus(); }
});

$('q').addEventListener('input', renderList);
$('hotkeys').innerHTML = S.hotkeys;
$('l-support').textContent = S.support;

refreshWords();

chrome.storage.local.get([SETTINGS_KEY], function (items) {
  var target = (items[SETTINGS_KEY] && items[SETTINGS_KEY].targetLanguage) || SubtitleUiLang.defaultTarget();
  bg({ kind: 'sub-status', target: target }).then(function (st) {
    statusHint([badge($('v-translator'), 'translator', st.translator), badge($('v-model'), 'model', st.model)]);
  }, function (err) {
    // The worker did not answer - one failure for both rows, and one reason.
    var r = badge($('v-translator'), 'translator', 'error: ' + String(err && err.message || err));
    badge($('v-model'), 'model', 'error: ' + String(err && err.message || err));
    statusHint([r]);
  });
});

// CSV and PDF are not two views of the same thing: the first is imported into Anki and Excel,
// the second is read and printed. A 90px button cannot explain that difference, so
// the format choice lives on the export tab of the trainer, and here is the way to it.
$('btn-export').addEventListener('click', function () {
  chrome.tabs.create({ url: chrome.runtime.getURL('study.html#export') });
  window.close();
});

/* ---------------- theme ---------------- */

// The truth is settings.theme in chrome.storage: the video overlay reads it too, and it
// spreads to tabs by itself. The localStorage copy is only needed so that
// the page header can set the theme before the first paint.
var THEMES = ['auto', 'light', 'dark'];

function paintTheme(value) {
  var root = document.documentElement;
  if (value === 'light' || value === 'dark') root.setAttribute('data-theme', value);
  else root.removeAttribute('data-theme');
  try {
    if (value === 'light' || value === 'dark') localStorage.setItem(THEME_MIRROR, value);
    else localStorage.removeItem(THEME_MIRROR);
  } catch (e) { /* private mode */ }
  for (var i = 0; i < THEMES.length; i++) {
    var btn = $('th-' + THEMES[i]);
    if (btn) btn.setAttribute('aria-selected', THEMES[i] === value ? 'true' : 'false');
  }
}

function setTheme(value) {
  paintTheme(value);
  // Read-modify-write: settings also holds the overlay settings, the whole object
  // must not be overwritten.
  chrome.storage.local.get([SETTINGS_KEY], function (items) {
    var settings = items[SETTINGS_KEY] || {};
    settings.theme = value;
    var patch = {};
    patch[SETTINGS_KEY] = settings;
    chrome.storage.local.set(patch);
  });
}

$('l-theme').textContent = S.themeLabel;
$('th-auto').textContent = S.themeAuto;
$('th-light').textContent = S.themeLight;
$('th-dark').textContent = S.themeDark;

for (var ti = 0; ti < THEMES.length; ti++) {
  (function (value) {
    $('th-' + value).addEventListener('click', function () { setTheme(value); });
  })(THEMES[ti]);
}

chrome.storage.local.get([SETTINGS_KEY], function (items) {
  var saved = (items[SETTINGS_KEY] || {}).theme;
  paintTheme(THEMES.indexOf(saved) === -1 ? 'auto' : saved);
});

/* ---------------- turning off per site ---------------- */

// Host key without www: after turning off twitch.tv the user expects that
// www.twitch.tv and m.twitch.tv are off too. The content script also checks parent domains.
function hostKey(url) {
  try {
    var host = new URL(url).hostname.toLowerCase();
    if (host.indexOf('www.') === 0) host = host.slice(4);
    return host;
  } catch (e) { return ''; }
}

var currentHost = '';
var currentTabId = null;
var disabledSites = {};
var currentWeb = false;        // 1.21: the tab is a normal http(s) page, the content script lives there
var siteLangMap = {};          // 1.21: subtitle-translator:siteSettings

function renderSiteList(justOff) {
  var box = $('site-list');
  // The first turn-off raises the whole block from nothing. A caption that jumps in
  // next to a pill that is fading in reads as two separate pieces of news, so
  // this time they arrive together. After that only the new host animates.
  var wasEmpty = !box.firstChild;
  while (box.firstChild) box.removeChild(box.firstChild);

  var hosts = Object.keys(disabledSites).filter(function (h) { return disabledSites[h]; }).sort();
  if (!hosts.length) return;

  var label = document.createElement('span');
  label.className = justOff && wasEmpty ? 'chip in' : 'chip';
  label.style.background = 'none';
  label.style.border = '0';
  label.style.padding = '3px 0';
  label.textContent = S.siteDisabledList;
  box.appendChild(label);

  hosts.forEach(function (host) {
    var chip = document.createElement('span');
    chip.className = host === justOff ? 'chip in' : 'chip';
    chip.appendChild(document.createTextNode(host));
    var x = document.createElement('button');
    // \u0412\u044b\u043a\u043b\u044e\u0447\u0435\u043d\u043d\u044b\u0439 \u0441\u0430\u0439\u0442 \u0432\u043e\u0437\u0432\u0440\u0430\u0449\u0430\u044e\u0442 \u0442\u043e\u043b\u044c\u043a\u043e \u043e\u0442\u0441\u044e\u0434\u0430, \u043f\u043e\u044d\u0442\u043e\u043c\u0443 \u043e\u0440\u0435\u043e\u043b \u043d\u0430\u0436\u0430\u0442\u0438\u044f \u0438 \u043e\u0442\u043a\u043b\u0438\u043a
    // \u0431\u0435\u0440\u0451\u043c \u0433\u043e\u0442\u043e\u0432\u044b\u043c\u0438 \u0443 \u043e\u0441\u0442\u0430\u043b\u044c\u043d\u044b\u0445 \u2715 \u0432 \u0440\u0430\u0441\u0448\u0438\u0440\u0435\u043d\u0438\u0438, \u0430 \u043d\u0435 \u043e\u0441\u0442\u0430\u0432\u043b\u044f\u0435\u043c \u0437\u043d\u0430\u0447\u043e\u043a 16px
    // \u0431\u0435\u0437 \u0432\u0441\u044f\u043a\u043e\u0439 \u0440\u0435\u0430\u043a\u0446\u0438\u0438 \u043d\u0430 \u043d\u0430\u0436\u0430\u0442\u0438\u0435.
    x.className = 'icon danger';
    x.type = 'button';
    x.textContent = '\u2715';
    x.title = S.siteEnableTitle;
    x.addEventListener('click', function () { setSiteDisabled(host, false); });
    chip.appendChild(x);
    box.appendChild(chip);
  });
}

function renderSite(justOff) {
  var btn = $('btn-site');
  var note = $('site-note');
  $('l-site').textContent = S.siteLabel;
  // The full host goes into title: in a 300px column a long name is cut with an ellipsis.
  $('site-host').textContent = currentHost || S.siteNoHost;
  $('site-host').title = currentHost || '';

  var off = !!currentHost && !!disabledSites[currentHost];
  btn.disabled = !currentHost;
  btn.textContent = off ? S.siteOff : S.siteOn;
  if (off) btn.setAttribute('data-off', '1');
  else btn.removeAttribute('data-off');
  note.textContent = !currentHost ? S.siteNoteNone : (off ? S.siteNoteOff : S.siteNoteOn);
  renderSiteList(justOff);
  renderSiteLang();
}

// Reloading the tab is not cosmetic: a site turned off means the script
// starts no timers and no observers, and that is decided once at start.
function setSiteDisabled(host, off) {
  if (off) disabledSites[host] = 1;
  else delete disabledSites[host];
  var patch = {};
  patch[SITES_KEY] = disabledSites;
  chrome.storage.local.set(patch, function () {
    // Bringing a site back is a disappearance, not an arrival: nothing to animate.
    renderSite(off ? host : null);
    if (host === currentHost && currentTabId !== null) {
      try { chrome.tabs.reload(currentTabId); } catch (e) { /* the tab is already closed */ }
    }
  });
}

$('btn-site').addEventListener('click', function () {
  if (!currentHost) return;
  setSiteDisabled(currentHost, !disabledSites[currentHost]);
});

// A player in a closed shadow tree cannot be read. Only the frame that has one answers;
// nobody answered - nothing to show.
function askClosedPlayer() {
  if (currentTabId === null || !chrome.tabs.sendMessage) return;
  chrome.tabs.sendMessage(currentTabId, { kind: 'closed-player' }, function (r) {
    void chrome.runtime.lastError;
    if (!r || !r.closed) return;
    $('player-hint').textContent = S.closedPlayer + '.';
    $('player-hint').hidden = false;
  });
}

// Chrome does not inject our script into a tab opened before the install (or the update), and hovering
// there does nothing. The script is always present except on a page still loading and in the extension store: in the store
// a reload will not help, so say nothing.
var STORES = /^https:\/\/(chromewebstore\.google\.com|chrome\.google\.com\/webstore|microsoftedge\.microsoft\.com\/addons)(\/|$)/i;

function askNoScript(tab) {
  if (!currentWeb || !chrome.tabs.sendMessage || tab.status === 'loading' || STORES.test(tab.url)) return;
  chrome.tabs.sendMessage(tab.id, { kind: 'here' }, { frameId: 0 }, function () {
    var err = chrome.runtime.lastError;
    if (!err || !/Receiving end does not exist/i.test(err.message || '')) return;   // the script is there, it just had nothing to say
    $('player-hint').textContent = S.noScript + '.';
    $('player-hint').hidden = false;
  });
}

// activeTab gives the tab URL only after the user opened the popup themselves.
try {
  chrome.tabs.query({ active: true, currentWindow: true }, function (tabs) {
    var tab = tabs && tabs[0];
    currentTabId = tab ? tab.id : null;
    currentHost = tab ? hostKey(tab.url || '') : '';
    currentWeb = !!tab && /^https?:\/\//i.test(tab.url || '');
    askClosedPlayer();
    if (tab) askNoScript(tab);
    chrome.storage.local.get([SITES_KEY, SITESET_KEY], function (items) {
      disabledSites = items[SITES_KEY] || {};
      siteLangMap = items[SITESET_KEY] || {};
      renderSite();
    });
  });
} catch (e) {
  renderSite();
}

/* ---------------- DeepL ---------------- */

var DEEPL_KEY = 'subtitle-translator:deeplKey';
// The key was changed and DeepL has not confirmed it yet. Kept in storage, not in a variable: the popup may
// be closed before the answer, or there is no network - then the next opening confirms it.
var DEEPL_FRESH = 'subtitle-translator:deeplFresh';

// The first render is not highlighted: when the popup opens nobody is waiting for this line
// yet, and the counters above fill in just as silently.
var deeplPainted = false;

function deeplStatus(text, cls) {
  var el = $('deepl-status');
  el.textContent = text;
  el.className = cls || '';
  // A repeat with the same text is not muted: two "Delete" presses in a row are two
  // answers to two questions, and the second must not look dead. Only a click
  // and a network answer get here, there is no stream of calls.
  if (deeplPainted) {
    el.removeAttribute('data-in');
    void el.offsetWidth;   // the same attribute again does not restart the animation without a style recalc
    el.setAttribute('data-in', '1');
  }
  deeplPainted = true;
}

function refreshDeepl() {
  chrome.storage.local.get([DEEPL_KEY, DEEPL_FRESH], function (items) {
    var key = String(items[DEEPL_KEY] || '').trim();
    $('deepl-key').value = key;
    if (!key) { deeplStatus(edgeNoAi() ? S.deeplNoneEdge : S.deeplNone); return; }
    bg({ kind: 'sub-deepl-usage' }).then(function (usage) {
      // The new key works: phrases translated before it are no longer shown.
      if (items[DEEPL_FRESH]) {
        var patch = { 'subtitle-translator:phraseCache': {} };
        patch[DEEPL_FRESH] = false;
        chrome.storage.local.set(patch);
      }
      deeplStatus(S.deeplOk(usage.character_count || 0, usage.character_limit || 0), 'ok');
    }, function (err) {
      // "DeepL HTTP 403" explains nothing - turn the code into a reason.
      var text = String((err && err.message) || err);
      var code = /HTTP (\d{3})/.exec(text);
      var num = code ? Number(code[1]) : 0;
      // A wrong key really "does not work". Everything else (country
      // block, used-up quota, a server that is down) does not cancel the key, and telling
      // the user it was not saved would be wrong: it is saved.
      if (num === 451) { deeplStatus(S.deepl451, 'warn'); return; }
      if (num === 401 || num === 403) { deeplStatus(S.deeplBad + S.deeplHttp(num), 'bad'); return; }
      deeplStatus(S.deeplSaved + (num ? S.deeplHttp(num) : text), 'warn');
    });
  });
}

$('btn-study').textContent = S.study;
$('btn-study').addEventListener('click', function () {
  chrome.tabs.create({ url: chrome.runtime.getURL('study.html') });
  window.close();
});

$('l-deepl').textContent = S.deeplLabel;
$('btn-deepl').textContent = S.deeplSave;
$('btn-deepl-clear').textContent = S.deeplRemove;
refreshDeepl();

$('btn-deepl-clear').addEventListener('click', function () {
  var patch = {};
  patch[DEEPL_KEY] = '';
  chrome.storage.local.set(patch, function () {
    $('deepl-key').value = '';
    deeplStatus(S.deeplCleared);
  });
});

$('btn-deepl').addEventListener('click', function () {
  var key = $('deepl-key').value.trim();
  var patch = {};
  patch[DEEPL_KEY] = key;
  chrome.storage.local.get([DEEPL_KEY], function (items) {
    if (key && key !== String(items[DEEPL_KEY] || '').trim()) patch[DEEPL_FRESH] = true;
    chrome.storage.local.set(patch, function () {
      if (!key) { deeplStatus(S.deeplCleared); return; }
      refreshDeepl();
    });
  });
});

// One click used to wipe the whole list silently and with no way back - ask a second time.
var clearArmed = null;

function disarmClear() {
  if (clearArmed) { clearTimeout(clearArmed); clearArmed = null; }
  $('btn-clear').textContent = S.clear;
  $('btn-clear').removeAttribute('data-warn');
}

$('btn-clear').addEventListener('click', function () {
  if (!cachedWords.length) { disarmClear(); return; }
  if (!clearArmed) {
    $('btn-clear').textContent = S.clearConfirm;
    $('btn-clear').setAttribute('data-warn', '1');
    clearArmed = setTimeout(disarmClear, 4000);
    return;
  }
  disarmClear();
  var patch = {};
  patch[WORDS_KEY] = [];
  chrome.storage.local.set(patch, function () {
    $('btn-clear').textContent = S.cleared;
    refreshWords();
  });
});

// Words may have changed in a video tab while the popup is open.
try {
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local' || !changes[WORDS_KEY]) return;
    refreshWords();
  });
} catch (e) { /* test stand without onChanged */ }

/* ---------------- hotkeys ---------------- */

// The key map lives in chrome.storage.sync: it moves with the user to their other
// computers. Only the differences from the defaults (keymap.js) are written, so
// users who touched nothing have no key in storage and keep the same keys.
var KM = window.SubtitleKeymap;
var keyMap = KM.defaults();
var recording = null;          // the action now waiting for a key press

function keyNote(text, bad) {
  var el = $('keys-note');
  el.textContent = text || S.keysIntro;
  el.className = bad ? 'keys-note bad' : 'keys-note';
}

// Option on a Mac plays the role of Alt: the labels already say "⌥ Option", and the line
// explains it to those used to "Alt" from guides and videos.
if (KM.isMac) {
  $('keys-mac').textContent = S.keysMac;
  $('keys-mac').hidden = false;
}

function renderKeys() {
  var box = $('keys');
  while (box.firstChild) box.removeChild(box.firstChild);
  KM.ACTIONS.forEach(function (a) {
    // 1.21: keys of the typing scope are assigned only in the "Typing translation" section.
    if (a.scope === 'typing') return;
    // In Edge without the Prompt API the explanation key does nothing.
    if (a.id === 'explain' && edgeNoAi()) return;
    var row = document.createElement('div');
    row.className = 'row';
    var name = document.createElement('span');
    name.className = 'k';
    name.textContent = S.act[a.id] || a.id;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'b key';
    btn.setAttribute('data-action', a.id);
    var label = KM.label(keyMap[a.id]);
    btn.textContent = recording === a.id ? S.keyPress : (label || S.keyNone);
    if (!label && recording !== a.id) btn.setAttribute('data-empty', '1');
    if (recording === a.id) btn.setAttribute('data-rec', '1');
    btn.setAttribute('aria-label', (S.act[a.id] || a.id) + ': ' + (label || S.keyNone));
    btn.addEventListener('click', function () {
      recording = recording === a.id ? null : a.id;
      keyNote(recording ? S.keysHelp : '');
      renderKeys();
      var again = document.querySelector('button.key[data-action="' + a.id + '"]');
      if (again) again.focus();
    });
    row.appendChild(name);
    row.appendChild(btn);
    box.appendChild(row);
  });
  var explain = KM.label(keyMap.explain);
  $('l-model').textContent = S.model + (explain && !edgeNoAi() ? ' (' + explain + ')' : '');
  if ($('n-web') && !$('n-web').hidden) $('n-web').textContent = S.webNote(KM.label(keyMap.pageSave));
  renderTypingKeys();
}

// The hint for key recording sits next to the button that was pressed: the typing scope has
// its own line in the "Typing translation" section, the shared one is in the collapsed key list.
function scopedNote(id, text, bad) {
  var a = KM.action(id);
  if (a && a.scope === 'typing') typingKeyNote(text, bad);
  else keyNote(text, bad);
}

function saveKeys(done) {
  var diff = KM.diff(keyMap);
  var finish = function () { if (done) done(); };
  try {
    if (Object.keys(diff).length) {
      var patch = {};
      patch[KM.STORAGE_KEY] = diff;
      chrome.storage.sync.set(patch, finish);
    } else {
      chrome.storage.sync.remove(KM.STORAGE_KEY, finish);
    }
  } catch (e) { finish(); }
}

function loadKeys() {
  try {
    chrome.storage.sync.get([KM.STORAGE_KEY], function (items) {
      keyMap = KM.resolve(items && items[KM.STORAGE_KEY]);
      renderKeys();
      // In Edge without the AI there is no explain row, so the user has nothing to conflict with.
      var clash = KM.conflicts(keyMap).filter(function (pair) { return !edgeNoAi() || pair.indexOf('explain') === -1; });
      if (clash.length) {
        keyNote(S.keysStored + clash.map(function (pair) {
          return KM.label(keyMap[pair[0]]) + ' - ' + S.act[pair[0]] + ' / ' + S.act[pair[1]];
        }).join('; '), true);
      }
    });
  } catch (e) { renderKeys(); }
}

// Recording runs in the capture phase on the document: otherwise Enter and Space would press the
// button itself, and Tab would move the focus away.
document.addEventListener('keydown', function (e) {
  if (!recording) return;
  var id = recording;
  if (e.key === 'Tab') { recording = null; scopedNote(id, ''); renderKeys(); return; }
  e.preventDefault();
  e.stopPropagation();
  if (e.key === 'Escape') { recording = null; scopedNote(id, ''); renderKeys(); return; }
  var plain = !e.ctrlKey && !e.altKey && !e.shiftKey && !e.metaKey;
  if (plain && (e.key === 'Backspace' || e.key === 'Delete')) {
    keyMap[id] = '';
    recording = null;
    saveKeys(function () { scopedNote(id, S.keysSaved(S.act[id], '')); renderKeys(); });
    return;
  }
  var combo = KM.fromEvent(e);
  if (!combo) return;            // while only a modifier is pressed - wait for the key
  // In Edge without the AI the explain key is no conflict: this action has no row in the list.
  var clash = KM.conflict(edgeNoAi() ? Object.assign({}, keyMap, { explain: '' }) : keyMap, id, combo);
  if (clash) {
    scopedNote(id, S.keysConflict(KM.label(combo), S.act[clash]), true);
    return;                      // recording continues: another key can be pressed
  }
  if (KM.conflict(keyMap, id, combo)) keyMap.explain = '';   // only this one could be left - it gives up the key
  keyMap[id] = combo;
  recording = null;
  saveKeys(function () { scopedNote(id, S.keysSaved(S.act[id], KM.label(combo))); renderKeys(); });
}, true);

$('l-keys').textContent = S.keysLabel;
$('l-keys-edit').textContent = S.keysEdit;
$('hk-open').title = S.keysLabel;
$('hk-label').textContent = S.keysChip;   // 1.20: the chip's visible label is its name for screen readers
$('btn-keys-reset').textContent = S.keysReset;
// Typing translation keys live in their own section - resetting "Hotkeys" does not touch them.
$('btn-keys-reset').addEventListener('click', function () {
  var old = keyMap;
  keyMap = KM.defaults();
  KM.ACTIONS.filter(function (a) { return a.scope === 'typing'; }).forEach(function (a) { keyMap[a.id] = old[a.id]; });
  recording = null;
  saveKeys(function () { keyNote(S.keysDone); renderKeys(); });
});

keyNote('');
renderKeys();
loadKeys();

/* ---------------- features ---------------- */

// Overlay settings are one object: read-modify-write, like the theme above.
// Video tabs pick up the change themselves through storage.onChanged.
function patchSettings(key, value) {
  chrome.storage.local.get([SETTINGS_KEY], function (items) {
    var settings = items[SETTINGS_KEY] || {};
    settings[key] = value;
    var patch = {};
    patch[SETTINGS_KEY] = settings;
    chrome.storage.local.set(patch);
  });
}

$('l-features').textContent = S.featuresLabel;
$('l-rare').textContent = S.rareLabel;
$('n-rare').textContent = S.rareNote;
$('opt-rare').addEventListener('change', function () { patchSettings('rareWords', $('opt-rare').checked); });

chrome.storage.local.get([SETTINGS_KEY], function (items) {
  var saved = items[SETTINGS_KEY] || {};
  $('opt-rare').checked = saved.rareWords === true;   // off by default
  $('opt-web').checked = saved.webTranslate === true;
});

// Translation on sites is a feature that may become paid: the toggle
// is shown only if isProFeatureEnabled (features.js) lets it through.
if (typeof isProFeatureEnabled === 'function' && isProFeatureEnabled('webpage-translate')) {
  $('row-web').hidden = false;
  $('n-web').hidden = false;
  $('l-web').textContent = S.webLabel;
  $('n-web').textContent = S.webNote(KM.label(keyMap.pageSave));
  $('opt-web').addEventListener('change', function () { patchSettings('webTranslate', $('opt-web').checked); });
}

// 1.18: skipping ads in videos. The hint is short (up to 80 characters): the font on
// Linux test machines is wider than Segoe UI. The link is only on the word "SponsorBlock" at the end:
// it credits the data source (CC BY-NC-SA 4.0), it is not a call to go somewhere,
// so its color is the hint color, not the accent.
$('l-ads').textContent = S.adLabel;
(function () {
  var box = $('n-ads');
  var at = S.adNote.lastIndexOf('SponsorBlock');
  if (at === -1) { box.textContent = S.adNote; return; }
  box.appendChild(document.createTextNode(S.adNote.slice(0, at)));
  var a = document.createElement('a');
  a.href = 'https://sponsor.ajay.app/';
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = 'SponsorBlock';
  box.appendChild(a);
  var tail = S.adNote.slice(at + 'SponsorBlock'.length);
  if (tail) box.appendChild(document.createTextNode(tail));
})();
chrome.storage.local.get([SETTINGS_KEY], function (items) {
  $('opt-ads').checked = (items[SETTINGS_KEY] || {}).adSkip === true;   // off by default
});
$('opt-ads').addEventListener('change', function () { patchSettings('adSkip', $('opt-ads').checked); });

/* ---------------- 1.21: site subtitle language ---------------- */

// The same languages as in ⚙ on the video (TARGET_LANGUAGES in content.js): Chrome's built-in
// translator translates between any two of them. Names are in the languages themselves.
var SUB_LANGUAGES = [
  ['en', 'English'], ['ru', 'Русский'], ['uk', 'Українська'], ['pl', 'Polski'], ['cs', 'Čeština'],
  ['sk', 'Slovenčina'], ['sl', 'Slovenščina'], ['hr', 'Hrvatski'], ['bg', 'Български'], ['ro', 'Română'],
  ['hu', 'Magyar'], ['el', 'Ελληνικά'], ['de', 'Deutsch'], ['nl', 'Nederlands'], ['da', 'Dansk'],
  ['no', 'Norsk'], ['sv', 'Svenska'], ['fi', 'Suomi'], ['lt', 'Lietuvių'], ['es', 'Español'],
  ['pt', 'Português'], ['fr', 'Français'], ['it', 'Italiano'], ['tr', 'Türkçe'], ['ar', 'العربية'],
  ['he', 'עברית'], ['hi', 'हिन्दी'], ['bn', 'বাংলা'], ['mr', 'मराठी'], ['ta', 'தமிழ்'], ['te', 'తెలుగు'],
  ['kn', 'ಕನ್ನಡ'], ['th', 'ไทย'], ['vi', 'Tiếng Việt'], ['id', 'Bahasa Indonesia'], ['ja', '日本語'],
  ['ko', '한국어'], ['zh', null], ['zh-Hant', null]
];

function fillLanguages(select, withAuto) {
  while (select.firstChild) select.removeChild(select.firstChild);
  var list = withAuto ? [['auto', S.langAuto]].concat(SUB_LANGUAGES) : SUB_LANGUAGES;
  list.forEach(function (o) {
    var opt = document.createElement('option');
    opt.value = o[0];
    opt.textContent = o[1] || (o[0] === 'zh' ? S.langZhHans : S.langZhHant);
    select.appendChild(opt);
  });
}

// A value missing from the list is shown as "Auto", not as an empty row.
function selectValue(select, value, fallback) {
  select.value = value;
  if (select.value !== value) select.value = fallback;
}

// Which site entry the content script sees: the first found among the host and its
// parent domains (siteHosts/siteOverrides in content.js), even if it has no language.
function siteLangHost(map) {
  var parts = currentHost.split('.');
  var hosts = [currentHost];
  while (parts.length > 2) { parts.shift(); hosts.push(parts.join('.')); }
  for (var i = 0; i < hosts.length; i++) if (map[hosts[i]]) return hosts[i];
  return '';
}

function siteLangSource() {
  var own = siteLangMap[siteLangHost(siteLangMap)];
  if (own) return typeof own.sourceLanguage === 'string' ? own.sourceLanguage : 'auto';
  return 'auto';
}

// The row exists only for a normal page: on chrome://, about: and extension pages
// there is no content script, and on a site that is turned off it sleeps.
function renderSiteLang() {
  var show = currentWeb && !!currentHost && !disabledSites[currentHost];
  $('row-srclang').hidden = !show;
  if (show) selectValue($('site-src'), siteLangSource(), 'auto');
}

// The same entry that rememberForSite in content.js makes: the key is the host without www.,
// "Auto" (the default) is not an exception but its removal. An open tab
// picks up the change itself (store.onExternal -> applySiteOverrides).
function setSiteLanguage(value) {
  var host = currentHost;
  if (!host) return;
  chrome.storage.local.get([SITESET_KEY], function (items) {
    var map = JSON.parse(JSON.stringify(items[SITESET_KEY] || {}));
    // "Auto" removes the language where the tab sees it: if it came from a parent
    // domain (m.example.com <- example.com), otherwise the tab would stay on it.
    var key = value === 'auto' ? (siteLangHost(map) || host) : host;
    var own = map[key] || {};
    if (value === 'auto') delete own.sourceLanguage;
    else own.sourceLanguage = value;
    if (Object.keys(own).length) map[key] = own;
    else delete map[key];
    siteLangMap = map;
    var patch = {};
    patch[SITESET_KEY] = map;
    chrome.storage.local.set(patch);
  });
}

$('l-srclang').textContent = S.siteLang;
fillLanguages($('site-src'), true);
$('site-src').addEventListener('change', function () { setSiteLanguage($('site-src').value); });

/* ---------------- 1.21: typing translation ---------------- */

// chrome.storage.local['subtitle-translator:typing'] = { enabled, auto, from, to, sitesOff,
// twoStep, langs, recent } - the storage and message contract of 1.21. The popup changes
// only its own fields and leaves the rest alone (typing.js maintains twoStep, langs, recent).
// No key - everything is off for existing users, the section is marked "New".
var TYPING_KEY = 'subtitle-translator:typing';
var typingRaw = null;
var TYPING_AUTO = typeof isProFeatureEnabled === 'function' && isProFeatureEnabled('typing-auto');
var TYPING_DEEPL = typeof isProFeatureEnabled === 'function' && isProFeatureEnabled('deepl-user-text');

// to - the same rule as typing.js defaultsCfg and background.js typingDefaults: es only
// with an English UI and no non-English browser languages (a Russian speaker with an English
// Chrome translates into English, not Spanish).
function typingDefaults() {
  var base = function (l) { return String(l || '').toLowerCase().split('-')[0]; };
  var langs = [];
  try { langs = Array.prototype.slice.call(navigator.languages || []); } catch (e) { langs = []; }
  var english = LANG === 'en' && !langs.some(function (l) { return base(l) && base(l) !== 'en'; });
  return { enabled: false, auto: false, from: 'auto', to: english ? 'es' : 'en', sitesOff: {}, twoStep: {}, langs: {}, recent: [] };
}

// What the user sees - the same defaults that typing.js fills in.
function typingCfg() {
  var d = typingDefaults();
  var r = typingRaw || {};
  return {
    enabled: r.enabled === true,
    auto: r.auto === true,
    from: typeof r.from === 'string' && r.from ? r.from : d.from,
    to: typeof r.to === 'string' && r.to ? r.to : d.to,
    sitesOff: r.sitesOff && typeof r.sitesOff === 'object' ? r.sitesOff : {}
  };
}

// Read-modify-write a fresh copy: the line at the field ("Off on this site") may have been
// pressed in a tab while the popup is open. The first write stores the whole object with defaults.
function patchTyping(change) {
  chrome.storage.local.get([TYPING_KEY], function (items) {
    var cur = items[TYPING_KEY];
    var next = cur && typeof cur === 'object' ? JSON.parse(JSON.stringify(cur)) : typingDefaults();
    if (!next.sitesOff || typeof next.sitesOff !== 'object') next.sitesOff = {};
    change(next);
    typingRaw = next;
    var patch = {};
    patch[TYPING_KEY] = next;
    chrome.storage.local.set(patch);
    renderTyping();
  });
}

function typingKeyNote(text, bad) {
  var el = $('typing-note');
  el.textContent = text || '';
  el.className = bad ? 'keys-note bad' : 'keys-note';
}

// The combo as separate kbd keys ("Alt" "T"); while waiting for a press - "Press…".
function typingKbd(boxId, btnId, action) {
  var box = $(boxId);
  var btn = $(btnId);
  while (box.firstChild) box.removeChild(box.firstChild);
  var label = KM.label(keyMap[action]);
  var rec = recording === action;
  if (rec || !label) {
    var span = document.createElement('span');
    span.className = rec ? 'kpress' : 'knone';
    span.textContent = rec ? S.keyPress : S.keyNone;
    box.appendChild(span);
  } else {
    label.split('+').forEach(function (part) {
      var k = document.createElement('kbd');
      k.textContent = part;
      box.appendChild(k);
    });
  }
  btn.textContent = S.keysEdit;
  btn.setAttribute('aria-label', S.act[action] + ': ' + (label || S.keyNone));
  if (rec) btn.setAttribute('data-rec', '1');
  else btn.removeAttribute('data-rec');
}

// Called from renderKeys - even before storage is read below.
function renderTypingKeys() {
  typingKbd('typing-key', 'btn-typing-key', 'typeTranslate');
  typingKbd('typing-autokey', 'btn-typing-autokey', 'typeAuto');
  if (recording !== 'typeTranslate' && recording !== 'typeAuto' && $('typing-note').textContent === S.keysHelp) typingKeyNote('');
  $('n-typing-auto').textContent = typingCfg().auto ? S.typingAutoOn : S.typingAutoOff(KM.label(keyMap.typeTranslate));
}

function renderTypingSites(c) {
  var box = $('typing-sites');
  while (box.firstChild) box.removeChild(box.firstChild);
  var hosts = Object.keys(c.sitesOff).filter(function (h) { return c.sitesOff[h]; }).sort();
  // Not #site-list here: that lists sites where the whole extension sleeps, this one is typing only.
  box.hidden = !c.enabled || !hosts.length;
  if (!hosts.length) return;
  var label = document.createElement('span');
  label.className = 'chip';
  label.style.background = 'none';
  label.style.padding = '3px 0';
  label.textContent = S.typingSitesOff;
  box.appendChild(label);
  hosts.forEach(function (host) {
    var chip = document.createElement('span');
    chip.className = 'chip';
    chip.appendChild(document.createTextNode(host));
    var x = document.createElement('button');
    x.className = 'icon danger';
    x.type = 'button';
    x.textContent = '✕';
    x.title = S.siteEnableTitle;
    x.setAttribute('aria-label', S.siteEnableTitle + ': ' + host);
    x.addEventListener('click', function () { patchTyping(function (next) { delete next.sitesOff[host]; }); });
    chip.appendChild(x);
    box.appendChild(chip);
  });
}

function renderTyping() {
  var c = typingCfg();
  var noAuto = !c.enabled || !TYPING_AUTO;
  $('typing-new').hidden = typingRaw !== null;
  $('opt-typing').checked = c.enabled;
  $('opt-typing-auto').checked = c.auto;
  $('row-typing-key').hidden = !c.enabled;
  $('row-typing-auto').hidden = noAuto;
  $('n-typing-auto').hidden = noAuto;
  $('row-typing-autokey').hidden = noAuto;
  $('row-typing-langs').hidden = !c.enabled;
  selectValue($('typing-from'), c.from, 'auto');
  selectValue($('typing-to'), c.to, typingDefaults().to);
  renderTypingKeys();
  renderTypingSites(c);
}

$('l-typing').textContent = S.typingLabel;
$('typing-new').textContent = S.typingNew;
$('l-typing-on').textContent = S.typingOn;
$('n-typing').textContent = S.typingNote;
// The deepl-user-text flag is off - typed text never goes to DeepL.
$('n-typing-privacy').textContent = TYPING_DEEPL ? S.typingPrivacyDeepl : S.typingPrivacy;
$('l-typing-key').textContent = S.typingKey;
$('l-typing-auto').textContent = S.typingAuto;
$('l-typing-autokey').textContent = S.typingAutoKey;
$('l-typing-langs').textContent = S.typingLangs;
$('typing-from').setAttribute('aria-label', S.typingFrom);
$('typing-to').setAttribute('aria-label', S.typingTo);
fillLanguages($('typing-from'), true);
fillLanguages($('typing-to'), false);

$('opt-typing').addEventListener('change', function () {
  var on = $('opt-typing').checked;
  patchTyping(function (next) { next.enabled = on; });
});
$('opt-typing-auto').addEventListener('change', function () {
  var on = $('opt-typing-auto').checked;
  patchTyping(function (next) { next.auto = on; });
});
$('typing-from').addEventListener('change', function () {
  var v = $('typing-from').value;
  patchTyping(function (next) { next.from = v; });
});
$('typing-to').addEventListener('change', function () {
  var v = $('typing-to').value;
  patchTyping(function (next) { next.to = v; });
});
// The same combo recording as in "Hotkeys" (keydown above), only the hint is here.
[['btn-typing-key', 'typeTranslate'], ['btn-typing-autokey', 'typeAuto']].forEach(function (pair) {
  $(pair[0]).addEventListener('click', function () {
    recording = recording === pair[1] ? null : pair[1];
    typingKeyNote(recording ? S.keysHelp : '');
    renderKeys();
    $(pair[0]).focus();
  });
});

renderTyping();
chrome.storage.local.get([TYPING_KEY], function (items) {
  var raw = items[TYPING_KEY];
  typingRaw = raw && typeof raw === 'object' ? raw : null;
  renderTyping();
});

try {
  chrome.storage.onChanged.addListener(function (changes, area) {
    if (area !== 'local') return;
    if (changes[TYPING_KEY]) {
      var raw = changes[TYPING_KEY].newValue;
      typingRaw = raw && typeof raw === 'object' ? raw : null;
      renderTyping();
    }
    if (changes[SITESET_KEY]) {
      siteLangMap = changes[SITESET_KEY].newValue || {};
      renderSiteLang();
    }
  });
} catch (e) { /* test stand without onChanged */ }

/* ---------------- UI language ---------------- */

// The choice goes into settings.uiLanguage (read by the video overlay and the trainer)
// and into the ui-lang.js mirror, from which the popup and pages render without delay.
// Language names are in the languages themselves: someone who switched to a foreign one by accident will find their own.
var UI_LANG_OPTIONS = [
  ['auto', null], ['en', 'English'], ['uk', 'Українська'], ['ru', 'Русский'],
  ['es', 'Español'], ['de', 'Deutsch'], ['pt', 'Português'], ['pl', 'Polski'], ['cs', 'Čeština'],
  ['fr', 'Français'], ['it', 'Italiano'], ['tr', 'Türkçe'], ['ja', '日本語'], ['ko', '한국어'],
  ['id', 'Bahasa Indonesia'], ['zh-CN', '简体中文'], ['zh-TW', '繁體中文']
];

$('l-uilang').textContent = S.uiLangLabel;
(function () {
  var select = $('ui-lang');
  UI_LANG_OPTIONS.forEach(function (o) {
    var opt = document.createElement('option');
    opt.value = o[0];
    opt.textContent = o[1] || S.uiLangAuto;
    select.appendChild(opt);
  });
  chrome.storage.local.get([SETTINGS_KEY], function (items) {
    var saved = (items[SETTINGS_KEY] || {}).uiLanguage;
    select.value = SubtitleUiLang.LANGS.indexOf(saved) === -1 ? 'auto' : saved;
  });
  select.addEventListener('change', function () {
    var value = select.value;
    chrome.storage.local.get([SETTINGS_KEY], function (items) {
      var settings = items[SETTINGS_KEY] || {};
      settings.uiLanguage = value;
      var patch = {};
      patch[SETTINGS_KEY] = settings;
      chrome.storage.local.set(patch, function () {
        SubtitleUiLang.remember(value);
        // The popup re-renders entirely: labels are spread over the whole file.
        if (SubtitleUiLang.resolve(value) !== LANG) location.reload();
      });
    });
  });
})();

// The mirror may lag behind the choice (it was made in another window) - fix it.
SubtitleUiLang.verify(SETTINGS_KEY, function () { location.reload(); });
