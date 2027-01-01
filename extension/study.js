// Trainer: spaced-repetition cards, list, statistics and export.
// A separate page, not the popup: it does not fit into a 300×600 window, and a list
// of hundreds of words is unreadable there.

'use strict';

var WORDS_KEY = 'subtitle-translator:words';
var SETTINGS_KEY = 'subtitle-translator:settings';
var STATS_KEY = 'subtitle-translator:stats';
var RARE_KEY = 'subtitle-translator:rareMet';

// UI language - the choice in the popup or the browser language (ui-lang.js).
var LANG = SubtitleUiLang.current;

var S_RU = {
  title: 'Subtitle Translator - тренажёр',
  tabs: ['Карточки', 'Список', 'Редкие слова', 'Статистика', 'Импорт и экспорт'],
  dir: 'Показывать перевод первым',
  countAll: function (n) { return 'в списке: ' + n; },
  dueNow: function (n) { return n ? 'К повторению сейчас: ' + n : 'На сегодня всё повторено'; },
  show: 'Показать',
  grades: ['Не помню', 'Трудно', 'Хорошо', 'Легко'],
  gradeHint: ['снова через 10 минут', 'скоро', 'по расписанию', 'нескоро'],
  emptyTitle: 'Пока нечего повторять',
  emptyBody: 'Кликай по словам в субтитрах - они попадут сюда. Новые карточки появляются сразу, а повторённые возвращаются по расписанию.',
  doneTitle: 'На сегодня всё',
  doneBody: function (when) { return 'Следующая карточка - ' + when + '. Можно потренировать любые слова: нажми «Повторять всё подряд».'; },
  drill: 'Повторять всё подряд',
  noTranslation: '(перевода нет)',
  search: 'поиск по словам, переводам и репликам',
  filters: [['all', 'все'], ['word', 'только слова'], ['phrase', 'только фразы'], ['due', 'к повторению'], ['new', 'новые']],
  sorts: [['new', 'сначала новые'], ['old', 'сначала старые'], ['az', 'по алфавиту'], ['due', 'по сроку повторения']],
  thWord: 'Слово или фраза', thTr: 'Перевод', thSrc: 'Источник', thDue: 'Повтор',
  nothing: 'Ничего не найдено',
  titleSay: 'Произнести', titleDel: 'Убрать из списка',
  undoDelete: 'Отменить удаление',
  deleted: function (w) { return 'Убрано: ' + w; },
  never: 'новая',
  today: 'сегодня',
  inDays: function (n) { return 'через ' + n + ' ' + plural(n, 'день', 'дня', 'дней'); },
  agoDays: function (n) { return n + ' ' + plural(n, 'день', 'дня', 'дней') + ' назад'; },
  // A tile reads as a number plus a caption, so "1 words" is not acceptable: the popup counter
  // agrees with the number, and this one must too.
  statWords: function (n) { return plural(n, 'слово', 'слова', 'слов'); },
  statPhrases: function (n) { return plural(n, 'фраза', 'фразы', 'фраз'); },
  statDue: 'к повторению', statLearned: 'выучено',
  learnedHint: 'карточка считается выученной после четырёх верных ответов подряд',
  chartAdded: 'Сохранено за последние 14 дней',
  chartRev: 'Повторено за последние 14 дней',
  sources: 'Откуда слова',
  noStats: 'Пока нет данных - они появятся, когда сохранишь первые слова.',
  expCsv: ['CSV', 'Простой текстовый файл. Открывается в Excel и Google Таблицах, импортируется куда угодно.', 'Скачать CSV'],
  expXlsx: ['Excel (.xlsx)', 'Настоящая таблица: жирная шапка, закреплённая строка, фильтры и подобранная ширина колонок.', 'Скачать XLSX'],
  expAnki: ['Anki', 'Файл для импорта в Anki: слово, перевод, реплика-пример и её перевод.', 'Скачать для Anki'],
  expPdf: ['Печать и PDF', 'Аккуратная таблица на А4. В окне печати выбери «Сохранить как PDF».', 'Открыть печать'],
  expBackup: ['Копия в аккаунте Chrome', 'Список уезжает в синхронизируемое хранилище браузера и появляется на других компьютерах с тем же аккаунтом.', 'Сохранить копию'],
  expRestore: ['Восстановить из копии', 'Заменит текущий список тем, что лежит в копии.', 'Восстановить'],
  backupOk: function (n, when) { return 'Копия сохранена: ' + n + ' записей, ' + when + '.'; },
  backupNone: 'Копии пока нет.',
  backupFound: function (n, when) { return 'В копии ' + n + ' записей от ' + when + '.'; },
  backupBig: 'Список не помещается в синхронизацию Chrome - там лимит около 100 КБ. Скачай копию файлом: у неё ограничений нет.',
  backupFail: 'Не удалось сохранить копию: ',
  expFail: 'Не удалось собрать XLSX: ',
  restoreAsk: 'Заменить текущий список копией? Текущие записи будут удалены.',
  restoreOk: function (n) { return 'Восстановлено записей: ' + n; },
  exportEmpty: 'Список пуст - сначала сохрани несколько слов в субтитрах.',
  printTitle: 'Мои слова из субтитров',
  printSub: function (n, d) { return n + ' записей · выгружено ' + d; },
  pWord: 'Слово или фраза', pTr: 'Перевод', pSent: 'Реплика', pSrc: 'Источник',
  grpOut: 'Выгрузка',
  grpKeep: 'Копия и перенос',
  expFile: ['Копия файлом', 'Всё в одном файле: слова, фразы, реплики и прогресс карточек. Размер не ограничен, файл переносится между компьютерами и версиями расширения.', 'Скачать копию'],
  expImport: ['Загрузить слова', 'Из файла копии или из CSV, выгруженного расширением. Новые записи добавятся к списку, совпадающие пропустятся.', 'Выбрать файл…'],
  fileOk: function (n) { return 'Копия скачана: ' + n + ' ' + plural(n, 'запись', 'записи', 'записей') + '.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Добавлено: ' + added + '.';
    if (skipped) out += ' Уже были в списке: ' + skipped + '.';
    if (filled) out += ' У ' + filled + ' из них дописаны пустые поля.';
    return out;
  },
  importFull: function (n) { return 'Не поместилось: ' + n + ' - в списке может быть не больше 5000 записей.'; },
  importNone: 'В файле не нашлось ни одного слова. Нужен CSV, выгруженный расширением, или файл копии.',
  importFail: 'Не удалось прочитать файл: ',
  emptyImport: ['Переносишь слова со старой версии или с другого компьютера?', 'Загрузить из файла'],
  tipToday: 'Сегодня',
  rareLine: function (n) { return n ? 'Редких слов встретилось: ' + n + '. Клик по «В карточки» добавит слово в список.' : ''; },
  rareEmpty: 'Пока пусто. Включи «Редкие слова» в окошке расширения - и редкие слова из английских субтитров будут собираться здесь.',
  rareTh: ['Слово', 'Перевод', 'Раз', 'Впервые', 'Реплика'],
  rareAdd: 'В карточки',
  rareHave: 'в списке',
  rareAdded: function (w) { return 'Добавлено: ' + w; },
  modeCards: 'Карточки',
  modeQuiz: 'Тест',
  quizFew: 'Для теста нужны хотя бы 4 слова с разными переводами - пока обычные карточки.',
  quizAskTr: 'Выбери перевод',
  quizAskWord: 'Выбери слово',
  quizProgress: function (n, total, first) { return 'Вопрос ' + n + ' из ' + total + ' · верно с первого раза: ' + first; },
  quizRight: 'Верно',
  quizWrong: function (answer) { return 'Неверно. Правильно: ' + answer; },
  quizLater: 'Это слово вернётся в конце раунда.',
  quizNext: 'Дальше',
  quizKeys: '1-4 - ответ, Enter - дальше',
  quizDone: 'Раунд окончен',
  quizResult: function (c, n) { return 'С первого раза: ' + c + ' из ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'Новый раунд',
  tipSaved: function (n) { return n ? 'Сохранено: ' + n : 'Ничего не сохранено'; },
  tipRev: function (n) { return n ? 'Повторено: ' + n : 'Повторений не было'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' ' + plural(w, 'слово', 'слова', 'слов'));
    if (p) parts.push(p + ' ' + plural(p, 'фраза', 'фразы', 'фраз'));
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Сейчас в списке: ' + text; },
  tipCorrect: function (c, n) { return 'Верно: ' + c + ' из ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'и ещё ' + n; },
  csvHead: ['Слово/фраза', 'Перевод', 'Предложение', 'Перевод предложения', 'Источник', 'Дата', 'Тип']
};

var S_EN = {
  title: 'Subtitle Translator - study',
  tabs: ['Cards', 'List', 'Rare words', 'Stats', 'Import & export'],
  dir: 'Show the translation first',
  countAll: function (n) { return 'saved: ' + n; },
  dueNow: function (n) { return n ? 'Due now: ' + n : 'Nothing due today'; },
  show: 'Show',
  grades: ['Forgot', 'Hard', 'Good', 'Easy'],
  gradeHint: ['again in 10 minutes', 'soon', 'on schedule', 'much later'],
  emptyTitle: 'Nothing to review yet',
  emptyBody: 'Click words in subtitles and they land here. New cards show up right away; reviewed ones come back on schedule.',
  doneTitle: 'All done for today',
  doneBody: function (when) { return 'Next card is due ' + when + '. You can still drill any words: press “Drill everything”.'; },
  drill: 'Drill everything',
  noTranslation: '(no translation)',
  search: 'search words, translations and lines',
  filters: [['all', 'all'], ['word', 'words only'], ['phrase', 'phrases only'], ['due', 'due'], ['new', 'new']],
  sorts: [['new', 'newest first'], ['old', 'oldest first'], ['az', 'alphabetical'], ['due', 'by due date']],
  thWord: 'Word or phrase', thTr: 'Translation', thSrc: 'Source', thDue: 'Review',
  nothing: 'Nothing found',
  titleSay: 'Speak', titleDel: 'Remove from the list',
  undoDelete: 'Undo',
  deleted: function (w) { return 'Removed: ' + w; },
  never: 'new',
  today: 'today',
  inDays: function (n) { return 'in ' + n + ' day' + (n === 1 ? '' : 's'); },
  agoDays: function (n) { return n + ' day' + (n === 1 ? '' : 's') + ' ago'; },
  statWords: function (n) { return n === 1 ? 'word' : 'words'; },
  statPhrases: function (n) { return n === 1 ? 'phrase' : 'phrases'; },
  statDue: 'due', statLearned: 'learned',
  learnedHint: 'a card counts as learned after four correct answers in a row',
  chartAdded: 'Saved over the last 14 days',
  chartRev: 'Reviewed over the last 14 days',
  sources: 'Where the words came from',
  noStats: 'No data yet - it shows up once you save your first words.',
  expCsv: ['CSV', 'A plain text file. Opens in Excel and Google Sheets, imports anywhere.', 'Download CSV'],
  expXlsx: ['Excel (.xlsx)', 'A real spreadsheet: bold frozen header, filters and sensible column widths.', 'Download XLSX'],
  expAnki: ['Anki', 'A file to import into Anki: word, translation, example line and its translation.', 'Download for Anki'],
  expPdf: ['Print and PDF', 'A clean A4 table. In the print dialog pick “Save as PDF”.', 'Open print view'],
  expBackup: ['Backup to your Chrome account', 'The list goes into synced browser storage and shows up on other computers signed in to the same account.', 'Save backup'],
  expRestore: ['Restore from backup', 'Replaces the current list with whatever is in the backup.', 'Restore'],
  backupOk: function (n, when) { return 'Backup saved: ' + n + ' entries, ' + when + '.'; },
  backupNone: 'No backup yet.',
  backupFound: function (n, when) { return 'Backup holds ' + n + ' entries from ' + when + '.'; },
  backupBig: 'The list does not fit into Chrome sync - it is capped at about 100 KB. Download a backup file instead: it has no limit.',
  backupFail: 'Could not save the backup: ',
  expFail: 'Could not build the XLSX: ',
  restoreAsk: 'Replace the current list with the backup? Current entries will be removed.',
  restoreOk: function (n) { return 'Entries restored: ' + n; },
  exportEmpty: 'The list is empty - save a few words from subtitles first.',
  printTitle: 'My words from subtitles',
  printSub: function (n, d) { return n + ' entries · exported ' + d; },
  pWord: 'Word or phrase', pTr: 'Translation', pSent: 'Line', pSrc: 'Source',
  grpOut: 'Export',
  grpKeep: 'Backup and transfer',
  expFile: ['Backup file', 'Everything in one file: words, phrases, lines and card progress. No size limit; the file moves between computers and extension versions.', 'Download backup'],
  expImport: ['Load words', 'From a backup file or a CSV exported by the extension. New entries are added to the list, matching ones are skipped.', 'Choose file…'],
  fileOk: function (n) { return 'Backup downloaded: ' + n + ' ' + (n === 1 ? 'entry' : 'entries') + '.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Added: ' + added + '.';
    if (skipped) out += ' Already in the list: ' + skipped + '.';
    if (filled) out += ' Filled in empty fields for ' + filled + ' of them.';
    return out;
  },
  importFull: function (n) { return 'Did not fit: ' + n + ' - the list holds at most 5000 entries.'; },
  importNone: 'No words found in the file. It needs a CSV exported by the extension or a backup file.',
  importFail: 'Could not read the file: ',
  emptyImport: ['Moving words over from an older version or another computer?', 'Load from a file'],
  tipToday: 'Today',
  rareLine: function (n) { return n ? 'Rare words met so far: ' + n + '. “Add to cards” puts a word into your list.' : ''; },
  rareEmpty: 'Nothing here yet. Turn on “Rare words” in the extension popup and rare words from English subtitles will collect here.',
  rareTh: ['Word', 'Translation', 'Times', 'First seen', 'Line'],
  rareAdd: 'Add to cards',
  rareHave: 'in the list',
  rareAdded: function (w) { return 'Added: ' + w; },
  modeCards: 'Flashcards',
  modeQuiz: 'Quiz',
  quizFew: 'The quiz needs at least 4 words with different translations - showing regular cards for now.',
  quizAskTr: 'Pick the translation',
  quizAskWord: 'Pick the word',
  quizProgress: function (n, total, first) { return 'Question ' + n + ' of ' + total + ' · right on the first try: ' + first; },
  quizRight: 'Correct',
  quizWrong: function (answer) { return 'Wrong. The answer is: ' + answer; },
  quizLater: 'This one comes back at the end of the round.',
  quizNext: 'Next',
  quizKeys: '1-4 - answer, Enter - next',
  quizDone: 'Round complete',
  quizResult: function (c, n) { return 'Right on the first try: ' + c + ' of ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'New round',
  tipSaved: function (n) { return n ? 'Saved: ' + n : 'Nothing saved'; },
  tipRev: function (n) { return n ? 'Reviewed: ' + n : 'No reviews'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' ' + (w === 1 ? 'word' : 'words'));
    if (p) parts.push(p + ' ' + (p === 1 ? 'phrase' : 'phrases'));
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Still in the list: ' + text; },
  tipCorrect: function (c, n) { return 'Correct: ' + c + ' of ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'and ' + n + ' more'; },
  csvHead: ['Word or phrase', 'Translation', 'Sentence', 'Sentence translation', 'Source', 'Date', 'Type']
};

var S_UK = {
  title: 'Subtitle Translator - тренажер',
  tabs: ['Картки', 'Список', 'Рідкісні слова', 'Статистика', 'Імпорт і експорт'],
  dir: 'Показувати переклад першим',
  countAll: function (n) { return 'у списку: ' + n; },
  dueNow: function (n) { return n ? 'До повторення зараз: ' + n : 'На сьогодні все повторено'; },
  show: 'Показати',
  grades: ['Не пам’ятаю', 'Важко', 'Добре', 'Легко'],
  gradeHint: ['знову за 10 хвилин', 'скоро', 'за розкладом', 'нескоро'],
  emptyTitle: 'Поки нічого повторювати',
  emptyBody: 'Клікай по словах у субтитрах - вони потраплять сюди. Нові картки з’являються одразу, а повторені повертаються за розкладом.',
  doneTitle: 'На сьогодні все',
  doneBody: function (when) { return 'Наступна картка - ' + when + '. Можна потренувати будь-які слова: натисни «Повторювати все підряд».'; },
  drill: 'Повторювати все підряд',
  noTranslation: '(перекладу немає)',
  search: 'пошук за словами, перекладами й репліками',
  filters: [['all', 'усі'], ['word', 'лише слова'], ['phrase', 'лише фрази'], ['due', 'до повторення'], ['new', 'нові']],
  sorts: [['new', 'спершу нові'], ['old', 'спершу старі'], ['az', 'за абеткою'], ['due', 'за строком повторення']],
  thWord: 'Слово чи фраза', thTr: 'Переклад', thSrc: 'Джерело', thDue: 'Повтор',
  nothing: 'Нічого не знайдено',
  titleSay: 'Вимовити', titleDel: 'Прибрати зі списку',
  undoDelete: 'Скасувати видалення',
  deleted: function (w) { return 'Прибрано: ' + w; },
  never: 'нова',
  today: 'сьогодні',
  inDays: function (n) { return 'через ' + n + ' ' + plural(n, 'день', 'дні', 'днів'); },
  agoDays: function (n) { return n + ' ' + plural(n, 'день', 'дні', 'днів') + ' тому'; },
  statWords: function (n) { return plural(n, 'слово', 'слова', 'слів'); },
  statPhrases: function (n) { return plural(n, 'фраза', 'фрази', 'фраз'); },
  statDue: 'до повторення', statLearned: 'вивчено',
  learnedHint: 'картка вважається вивченою після чотирьох правильних відповідей поспіль',
  chartAdded: 'Збережено за останні 14 днів',
  chartRev: 'Повторено за останні 14 днів',
  sources: 'Звідки слова',
  noStats: 'Поки немає даних - вони з’являться, коли збережеш перші слова.',
  expCsv: ['CSV', 'Простий текстовий файл. Відкривається в Excel і Google Таблицях, імпортується будь-куди.', 'Завантажити CSV'],
  expXlsx: ['Excel (.xlsx)', 'Справжня таблиця: жирна шапка, закріплений рядок, фільтри й підібрана ширина колонок.', 'Завантажити XLSX'],
  expAnki: ['Anki', 'Файл для імпорту в Anki: слово, переклад, репліка-приклад і її переклад.', 'Завантажити для Anki'],
  expPdf: ['Друк і PDF', 'Охайна таблиця на А4. У вікні друку вибери «Зберегти як PDF».', 'Відкрити друк'],
  expBackup: ['Копія в акаунті Chrome', 'Список переїжджає в синхронізоване сховище браузера й з’являється на інших комп’ютерах із тим самим акаунтом.', 'Зберегти копію'],
  expRestore: ['Відновити з копії', 'Замінить поточний список тим, що лежить у копії.', 'Відновити'],
  backupOk: function (n, when) { return 'Копію збережено: ' + n + ' ' + plural(n, 'запис', 'записи', 'записів') + ', ' + when + '.'; },
  backupNone: 'Копії поки немає.',
  backupFound: function (n, when) { return 'У копії ' + n + ' ' + plural(n, 'запис', 'записи', 'записів') + ' від ' + when + '.'; },
  backupBig: 'Список не вміщається в синхронізацію Chrome - там ліміт близько 100 КБ. Завантаж копію файлом: у неї обмежень немає.',
  backupFail: 'Не вдалося зберегти копію: ',
  expFail: 'Не вдалося зібрати XLSX: ',
  restoreAsk: 'Замінити поточний список копією? Поточні записи буде видалено.',
  restoreOk: function (n) { return 'Відновлено записів: ' + n; },
  exportEmpty: 'Список порожній - спершу збережи кілька слів у субтитрах.',
  printTitle: 'Мої слова із субтитрів',
  printSub: function (n, d) { return n + ' ' + plural(n, 'запис', 'записи', 'записів') + ' · вивантажено ' + d; },
  pWord: 'Слово чи фраза', pTr: 'Переклад', pSent: 'Репліка', pSrc: 'Джерело',
  grpOut: 'Вивантаження',
  grpKeep: 'Копія й перенесення',
  expFile: ['Копія файлом', 'Усе в одному файлі: слова, фрази, репліки й прогрес карток. Розмір не обмежений, файл переноситься між комп’ютерами й версіями розширення.', 'Завантажити копію'],
  expImport: ['Завантажити слова', 'З файлу копії або з CSV, вивантаженого розширенням. Нові записи додадуться до списку, однакові пропустяться.', 'Вибрати файл…'],
  fileOk: function (n) { return 'Копію завантажено: ' + n + ' ' + plural(n, 'запис', 'записи', 'записів') + '.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Додано: ' + added + '.';
    if (skipped) out += ' Уже були в списку: ' + skipped + '.';
    if (filled) out += ' У ' + filled + ' з них дописано порожні поля.';
    return out;
  },
  importFull: function (n) { return 'Не вмістилося: ' + n + ' - у списку може бути не більше 5000 записів.'; },
  importNone: 'У файлі не знайшлося жодного слова. Потрібен CSV, вивантажений розширенням, або файл копії.',
  importFail: 'Не вдалося прочитати файл: ',
  emptyImport: ['Переносиш слова зі старої версії чи з іншого комп’ютера?', 'Завантажити з файлу'],
  tipToday: 'Сьогодні',
  rareLine: function (n) { return n ? 'Рідкісних слів траплялося: ' + n + '. «До карток» додасть слово до списку.' : ''; },
  rareEmpty: 'Поки порожньо. Увімкни «Рідкісні слова» у віконці розширення - і рідкісні слова з англійських субтитрів збиратимуться тут.',
  rareTh: ['Слово', 'Переклад', 'Разів', 'Уперше', 'Репліка'],
  rareAdd: 'До карток',
  rareHave: 'у списку',
  rareAdded: function (w) { return 'Додано: ' + w; },
  modeCards: 'Картки',
  modeQuiz: 'Тест',
  quizFew: 'Для тесту потрібно щонайменше 4 слова з різними перекладами - поки звичайні картки.',
  quizAskTr: 'Вибери переклад',
  quizAskWord: 'Вибери слово',
  quizProgress: function (n, total, first) { return 'Питання ' + n + ' з ' + total + ' · правильно з першого разу: ' + first; },
  quizRight: 'Правильно',
  quizWrong: function (answer) { return 'Неправильно. Правильна відповідь: ' + answer; },
  quizLater: 'Це слово повернеться наприкінці раунду.',
  quizNext: 'Далі',
  quizKeys: '1-4 - відповідь, Enter - далі',
  quizDone: 'Раунд завершено',
  quizResult: function (c, n) { return 'З першого разу: ' + c + ' з ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'Новий раунд',
  tipSaved: function (n) { return n ? 'Збережено: ' + n : 'Нічого не збережено'; },
  tipRev: function (n) { return n ? 'Повторено: ' + n : 'Повторень не було'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' ' + plural(w, 'слово', 'слова', 'слів'));
    if (p) parts.push(p + ' ' + plural(p, 'фраза', 'фрази', 'фраз'));
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Зараз у списку: ' + text; },
  tipCorrect: function (c, n) { return 'Правильно: ' + c + ' з ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'і ще ' + n; },
  csvHead: ['Слово/фраза', 'Переклад', 'Речення', 'Переклад речення', 'Джерело', 'Дата', 'Тип']
};

var S_ES = {
  title: 'Subtitle Translator - estudio',
  tabs: ['Tarjetas', 'Lista', 'Palabras infrecuentes', 'Estadísticas', 'Importar y exportar'],
  dir: 'Mostrar primero la traducción',
  countAll: function (n) { return 'guardadas: ' + n; },
  dueNow: function (n) { return n ? 'Para repasar ahora: ' + n : 'Nada que repasar hoy'; },
  show: 'Mostrar',
  grades: ['Olvidada', 'Difícil', 'Bien', 'Fácil'],
  gradeHint: ['otra vez en 10 minutos', 'pronto', 'según el plan', 'mucho después'],
  emptyTitle: 'Aún no hay nada que repasar',
  emptyBody: 'Haz clic en palabras de los subtítulos y aparecerán aquí. Las tarjetas nuevas salen enseguida; las repasadas vuelven según el plan.',
  doneTitle: 'Listo por hoy',
  doneBody: function (when) { return 'La próxima tarjeta toca ' + when + '. Aun así puedes practicar cualquier palabra: pulsa «Repasar todo».'; },
  drill: 'Repasar todo',
  noTranslation: '(sin traducción)',
  search: 'buscar palabras, traducciones y líneas',
  filters: [['all', 'todas'], ['word', 'solo palabras'], ['phrase', 'solo frases'], ['due', 'para repasar'], ['new', 'nuevas']],
  sorts: [['new', 'más nuevas primero'], ['old', 'más antiguas primero'], ['az', 'alfabético'], ['due', 'por fecha de repaso']],
  thWord: 'Palabra o frase', thTr: 'Traducción', thSrc: 'Origen', thDue: 'Repaso',
  nothing: 'Sin resultados',
  titleSay: 'Pronunciar', titleDel: 'Quitar de la lista',
  undoDelete: 'Deshacer',
  deleted: function (w) { return 'Quitada: ' + w; },
  never: 'nueva',
  today: 'hoy',
  inDays: function (n) { return 'en ' + n + ' ' + (n === 1 ? 'día' : 'días'); },
  agoDays: function (n) { return 'hace ' + n + ' ' + (n === 1 ? 'día' : 'días'); },
  statWords: function (n) { return n === 1 ? 'palabra' : 'palabras'; },
  statPhrases: function (n) { return n === 1 ? 'frase' : 'frases'; },
  statDue: 'para repasar', statLearned: 'aprendidas',
  learnedHint: 'una tarjeta cuenta como aprendida tras cuatro respuestas correctas seguidas',
  chartAdded: 'Guardadas en los últimos 14 días',
  chartRev: 'Repasadas en los últimos 14 días',
  sources: 'De dónde salen las palabras',
  noStats: 'Aún no hay datos - aparecerán cuando guardes tus primeras palabras.',
  expCsv: ['CSV', 'Un archivo de texto simple. Se abre en Excel y Google Sheets y se importa en cualquier sitio.', 'Descargar CSV'],
  expXlsx: ['Excel (.xlsx)', 'Una hoja de cálculo de verdad: encabezado fijo en negrita, filtros y columnas con un ancho razonable.', 'Descargar XLSX'],
  expAnki: ['Anki', 'Un archivo para importar en Anki: palabra, traducción, línea de ejemplo y su traducción.', 'Descargar para Anki'],
  expPdf: ['Imprimir y PDF', 'Una tabla limpia en A4. En el cuadro de impresión elige «Guardar como PDF».', 'Abrir vista de impresión'],
  expBackup: ['Copia en tu cuenta de Chrome', 'La lista se guarda en el almacenamiento sincronizado del navegador y aparece en otros ordenadores con la misma cuenta.', 'Guardar copia'],
  expRestore: ['Restaurar copia', 'Sustituye la lista actual por lo que haya en la copia.', 'Restaurar'],
  backupOk: function (n, when) { return 'Copia guardada: ' + n + ' entradas, ' + when + '.'; },
  backupNone: 'Aún no hay copia.',
  backupFound: function (n, when) { return 'La copia tiene ' + n + ' entradas del ' + when + '.'; },
  backupBig: 'La lista no cabe en la sincronización de Chrome - el límite es de unos 100 KB. Descarga una copia en archivo: no tiene límite.',
  backupFail: 'No se pudo guardar la copia: ',
  expFail: 'No se pudo crear el XLSX: ',
  restoreAsk: '¿Sustituir la lista actual por la copia? Las entradas actuales se borrarán.',
  restoreOk: function (n) { return 'Entradas restauradas: ' + n; },
  exportEmpty: 'La lista está vacía - primero guarda unas cuantas palabras de los subtítulos.',
  printTitle: 'Mis palabras de los subtítulos',
  printSub: function (n, d) { return n + ' entradas · exportado el ' + d; },
  pWord: 'Palabra o frase', pTr: 'Traducción', pSent: 'Línea', pSrc: 'Origen',
  grpOut: 'Exportar',
  grpKeep: 'Copia y traslado',
  expFile: ['Copia en archivo', 'Todo en un archivo: palabras, frases, líneas y el progreso de las tarjetas. Sin límite de tamaño; el archivo pasa de un ordenador a otro y entre versiones de la extensión.', 'Descargar copia'],
  expImport: ['Cargar palabras', 'Desde un archivo de copia o un CSV exportado por la extensión. Las entradas nuevas se añaden a la lista y las repetidas se omiten.', 'Elegir archivo…'],
  fileOk: function (n) { return 'Copia descargada: ' + n + ' ' + (n === 1 ? 'entrada' : 'entradas') + '.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Añadidas: ' + added + '.';
    if (skipped) out += ' Ya estaban en la lista: ' + skipped + '.';
    if (filled) out += ' Se completaron campos vacíos en ' + filled + ' de ellas.';
    return out;
  },
  importFull: function (n) { return 'No cupieron: ' + n + ' - la lista admite como máximo 5000 entradas.'; },
  importNone: 'No se encontraron palabras en el archivo. Hace falta un CSV exportado por la extensión o un archivo de copia.',
  importFail: 'No se pudo leer el archivo: ',
  emptyImport: ['¿Traes tus palabras de una versión anterior o de otro ordenador?', 'Cargar desde archivo'],
  tipToday: 'Hoy',
  rareLine: function (n) { return n ? 'Palabras infrecuentes encontradas: ' + n + '. «A tarjetas» añade la palabra a tu lista.' : ''; },
  rareEmpty: 'Aquí no hay nada todavía. Activa «Palabras infrecuentes» en la ventana de la extensión y las palabras poco comunes de los subtítulos en inglés se irán reuniendo aquí.',
  rareTh: ['Palabra', 'Traducción', 'Veces', 'Vista por primera vez', 'Línea'],
  rareAdd: 'A tarjetas',
  rareHave: 'en la lista',
  rareAdded: function (w) { return 'Añadida: ' + w; },
  modeCards: 'Tarjetas',
  modeQuiz: 'Test',
  quizFew: 'El test necesita al menos 4 palabras con traducciones distintas - de momento, tarjetas normales.',
  quizAskTr: 'Elige la traducción',
  quizAskWord: 'Elige la palabra',
  quizProgress: function (n, total, first) { return 'Pregunta ' + n + ' de ' + total + ' · acertadas a la primera: ' + first; },
  quizRight: 'Correcto',
  quizWrong: function (answer) { return 'Incorrecto. La respuesta es: ' + answer; },
  quizLater: 'Esta volverá al final de la ronda.',
  quizNext: 'Siguiente',
  quizKeys: '1-4 - respuesta, Enter - siguiente',
  quizDone: 'Ronda terminada',
  quizResult: function (c, n) { return 'Acertadas a la primera: ' + c + ' de ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'Nueva ronda',
  tipSaved: function (n) { return n ? 'Guardadas: ' + n : 'Nada guardado'; },
  tipRev: function (n) { return n ? 'Repasadas: ' + n : 'Sin repasos'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' ' + (w === 1 ? 'palabra' : 'palabras'));
    if (p) parts.push(p + ' ' + (p === 1 ? 'frase' : 'frases'));
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Siguen en la lista: ' + text; },
  tipCorrect: function (c, n) { return 'Correctas: ' + c + ' de ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'y ' + n + ' más'; },
  csvHead: ['Palabra o frase', 'Traducción', 'Oración', 'Traducción de la oración', 'Origen', 'Fecha', 'Tipo']
};

var S_DE = {
  title: 'Subtitle Translator - Lernen',
  tabs: ['Karten', 'Liste', 'Seltene Wörter', 'Statistik', 'Import & Export'],
  dir: 'Übersetzung zuerst zeigen',
  countAll: function (n) { return 'gespeichert: ' + n; },
  dueNow: function (n) { return n ? 'Jetzt fällig: ' + n : 'Heute nichts fällig'; },
  show: 'Zeigen',
  grades: ['Vergessen', 'Schwer', 'Gut', 'Leicht'],
  gradeHint: ['in 10 Minuten wieder', 'bald', 'nach Plan', 'viel später'],
  emptyTitle: 'Noch nichts zu wiederholen',
  emptyBody: 'Klick auf Wörter in den Untertiteln, dann landen sie hier. Neue Karten erscheinen sofort, wiederholte kommen nach Plan zurück.',
  doneTitle: 'Für heute fertig',
  doneBody: function (when) { return 'Die nächste Karte ist ' + when + ' dran. Du kannst trotzdem beliebige Wörter üben: drück „Alles üben“.'; },
  drill: 'Alles üben',
  noTranslation: '(keine Übersetzung)',
  search: 'Wörter, Übersetzungen und Zeilen suchen',
  filters: [['all', 'alle'], ['word', 'nur Wörter'], ['phrase', 'nur Phrasen'], ['due', 'fällig'], ['new', 'neu']],
  sorts: [['new', 'neueste zuerst'], ['old', 'älteste zuerst'], ['az', 'alphabetisch'], ['due', 'nach Fälligkeit']],
  thWord: 'Wort oder Phrase', thTr: 'Übersetzung', thSrc: 'Quelle', thDue: 'Wiederholung',
  nothing: 'Nichts gefunden',
  titleSay: 'Vorlesen', titleDel: 'Aus der Liste entfernen',
  undoDelete: 'Rückgängig',
  deleted: function (w) { return 'Entfernt: ' + w; },
  never: 'neu',
  today: 'heute',
  inDays: function (n) { return 'in ' + n + ' ' + (n === 1 ? 'Tag' : 'Tagen'); },
  agoDays: function (n) { return 'vor ' + n + ' ' + (n === 1 ? 'Tag' : 'Tagen'); },
  statWords: function (n) { return n === 1 ? 'Wort' : 'Wörter'; },
  statPhrases: function (n) { return n === 1 ? 'Phrase' : 'Phrasen'; },
  statDue: 'fällig', statLearned: 'gelernt',
  learnedHint: 'eine Karte gilt nach vier richtigen Antworten in Folge als gelernt',
  chartAdded: 'Gespeichert in den letzten 14 Tagen',
  chartRev: 'Wiederholt in den letzten 14 Tagen',
  sources: 'Woher die Wörter kommen',
  noStats: 'Noch keine Daten - sie erscheinen, sobald du deine ersten Wörter speicherst.',
  expCsv: ['CSV', 'Eine einfache Textdatei. Öffnet sich in Excel und Google Tabellen und lässt sich überall importieren.', 'CSV herunterladen'],
  expXlsx: ['Excel (.xlsx)', 'Eine echte Tabelle: fixierte fette Kopfzeile, Filter und sinnvolle Spaltenbreiten.', 'XLSX herunterladen'],
  expAnki: ['Anki', 'Eine Datei zum Import in Anki: Wort, Übersetzung, Beispielzeile und ihre Übersetzung.', 'Für Anki herunterladen'],
  expPdf: ['Drucken und PDF', 'Eine saubere A4-Tabelle. Wähl im Druckdialog „Als PDF speichern“.', 'Druckansicht öffnen'],
  expBackup: ['Sicherung im Chrome-Konto', 'Die Liste wandert in den synchronisierten Browserspeicher und erscheint auf anderen Computern mit demselben Konto.', 'Sicherung speichern'],
  expRestore: ['Sicherung wiederherstellen', 'Ersetzt die aktuelle Liste durch den Inhalt der Sicherung.', 'Wiederherstellen'],
  backupOk: function (n, when) { return 'Sicherung gespeichert: ' + n + ' Einträge, ' + when + '.'; },
  backupNone: 'Noch keine Sicherung.',
  backupFound: function (n, when) { return 'Die Sicherung enthält ' + n + ' Einträge vom ' + when + '.'; },
  backupBig: 'Die Liste passt nicht in die Chrome-Synchronisierung - dort ist bei etwa 100 KB Schluss. Lade stattdessen eine Sicherungsdatei herunter: Die hat kein Limit.',
  backupFail: 'Sicherung fehlgeschlagen: ',
  expFail: 'XLSX konnte nicht erstellt werden: ',
  restoreAsk: 'Aktuelle Liste durch die Sicherung ersetzen? Die aktuellen Einträge werden gelöscht.',
  restoreOk: function (n) { return 'Wiederhergestellte Einträge: ' + n; },
  exportEmpty: 'Die Liste ist leer - speichere zuerst ein paar Wörter aus Untertiteln.',
  printTitle: 'Meine Wörter aus Untertiteln',
  printSub: function (n, d) { return n + ' Einträge · exportiert am ' + d; },
  pWord: 'Wort oder Phrase', pTr: 'Übersetzung', pSent: 'Zeile', pSrc: 'Quelle',
  grpOut: 'Export',
  grpKeep: 'Sicherung und Umzug',
  expFile: ['Sicherungsdatei', 'Alles in einer Datei: Wörter, Phrasen, Zeilen und Kartenfortschritt. Ohne Größenlimit; die Datei lässt sich zwischen Computern und Versionen der Erweiterung mitnehmen.', 'Sicherung herunterladen'],
  expImport: ['Wörter laden', 'Aus einer Sicherungsdatei oder einer CSV, die die Erweiterung exportiert hat. Neue Einträge kommen zur Liste dazu, vorhandene werden übersprungen.', 'Datei wählen…'],
  fileOk: function (n) { return 'Sicherung heruntergeladen: ' + n + ' ' + (n === 1 ? 'Eintrag' : 'Einträge') + '.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Hinzugefügt: ' + added + '.';
    if (skipped) out += ' Schon in der Liste: ' + skipped + '.';
    if (filled) out += ' Bei ' + filled + ' davon leere Felder ergänzt.';
    return out;
  },
  importFull: function (n) { return 'Kein Platz mehr für: ' + n + ' - die Liste fasst höchstens 5000 Einträge.'; },
  importNone: 'Keine Wörter in der Datei gefunden. Nötig ist eine von der Erweiterung exportierte CSV oder eine Sicherungsdatei.',
  importFail: 'Datei konnte nicht gelesen werden: ',
  emptyImport: ['Ziehst du Wörter von einer älteren Version oder einem anderen Computer um?', 'Aus Datei laden'],
  tipToday: 'Heute',
  rareLine: function (n) { return n ? 'Bisher entdeckte seltene Wörter: ' + n + '. „Zu Karten“ nimmt ein Wort in deine Liste auf.' : ''; },
  rareEmpty: 'Hier ist noch nichts. Schalte „Seltene Wörter“ im Fenster der Erweiterung ein, dann sammeln sich seltene Wörter aus englischen Untertiteln hier.',
  rareTh: ['Wort', 'Übersetzung', 'Mal', 'Zuerst gesehen', 'Zeile'],
  rareAdd: 'Zu Karten',
  rareHave: 'in der Liste',
  rareAdded: function (w) { return 'Hinzugefügt: ' + w; },
  modeCards: 'Karteikarten',
  modeQuiz: 'Quiz',
  quizFew: 'Das Quiz braucht mindestens 4 Wörter mit verschiedenen Übersetzungen - vorerst normale Karten.',
  quizAskTr: 'Wähl die Übersetzung',
  quizAskWord: 'Wähl das Wort',
  quizProgress: function (n, total, first) { return 'Frage ' + n + ' von ' + total + ' · beim ersten Versuch richtig: ' + first; },
  quizRight: 'Richtig',
  quizWrong: function (answer) { return 'Falsch. Richtig ist: ' + answer; },
  quizLater: 'Dieses Wort kommt am Ende der Runde wieder.',
  quizNext: 'Weiter',
  quizKeys: '1-4 - Antwort, Enter - weiter',
  quizDone: 'Runde geschafft',
  quizResult: function (c, n) { return 'Beim ersten Versuch richtig: ' + c + ' von ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'Neue Runde',
  tipSaved: function (n) { return n ? 'Gespeichert: ' + n : 'Nichts gespeichert'; },
  tipRev: function (n) { return n ? 'Wiederholt: ' + n : 'Keine Wiederholungen'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' ' + (w === 1 ? 'Wort' : 'Wörter'));
    if (p) parts.push(p + ' ' + (p === 1 ? 'Phrase' : 'Phrasen'));
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Noch in der Liste: ' + text; },
  tipCorrect: function (c, n) { return 'Richtig: ' + c + ' von ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'und ' + n + ' weitere'; },
  csvHead: ['Wort oder Phrase', 'Übersetzung', 'Satz', 'Satzübersetzung', 'Quelle', 'Datum', 'Typ']
};

var S_PT = {
  title: 'Subtitle Translator - estudo',
  tabs: ['Cartões', 'Lista', 'Palavras raras', 'Estatísticas', 'Importar e exportar'],
  dir: 'Mostrar a tradução primeiro',
  countAll: function (n) { return 'salvas: ' + n; },
  dueNow: function (n) { return n ? 'Para revisar agora: ' + n : 'Nada para revisar hoje'; },
  show: 'Mostrar',
  grades: ['Esqueci', 'Difícil', 'Bom', 'Fácil'],
  gradeHint: ['de novo em 10 minutos', 'em breve', 'no prazo', 'bem depois'],
  emptyTitle: 'Ainda nada para revisar',
  emptyBody: 'Clique em palavras nas legendas e elas aparecem aqui. Cartões novos surgem na hora; os revisados voltam no prazo.',
  doneTitle: 'Tudo feito por hoje',
  doneBody: function (when) { return 'O próximo cartão volta ' + when + '. Mesmo assim, você pode praticar qualquer palavra: clique em “Revisar tudo”.'; },
  drill: 'Revisar tudo',
  noTranslation: '(sem tradução)',
  search: 'buscar palavras, traduções e linhas',
  filters: [['all', 'todas'], ['word', 'só palavras'], ['phrase', 'só expressões'], ['due', 'para revisar'], ['new', 'novas']],
  sorts: [['new', 'mais novas primeiro'], ['old', 'mais antigas primeiro'], ['az', 'ordem alfabética'], ['due', 'por data de revisão']],
  thWord: 'Palavra ou expressão', thTr: 'Tradução', thSrc: 'Origem', thDue: 'Revisão',
  nothing: 'Nada encontrado',
  titleSay: 'Pronunciar', titleDel: 'Remover da lista',
  undoDelete: 'Desfazer',
  deleted: function (w) { return 'Removida: ' + w; },
  never: 'nova',
  today: 'hoje',
  inDays: function (n) { return 'em ' + n + ' ' + (n === 1 ? 'dia' : 'dias'); },
  agoDays: function (n) { return 'há ' + n + ' ' + (n === 1 ? 'dia' : 'dias'); },
  statWords: function (n) { return n === 1 ? 'palavra' : 'palavras'; },
  statPhrases: function (n) { return n === 1 ? 'expressão' : 'expressões'; },
  statDue: 'para revisar', statLearned: 'aprendidas',
  learnedHint: 'um cartão conta como aprendido depois de quatro respostas certas seguidas',
  chartAdded: 'Salvas nos últimos 14 dias',
  chartRev: 'Revisadas nos últimos 14 dias',
  sources: 'De onde vieram as palavras',
  noStats: 'Ainda sem dados - eles aparecem quando você salvar as primeiras palavras.',
  expCsv: ['CSV', 'Um arquivo de texto simples. Abre no Excel e no Planilhas Google e pode ser importado em qualquer lugar.', 'Baixar CSV'],
  expXlsx: ['Excel (.xlsx)', 'Uma planilha de verdade: cabeçalho fixo em negrito, filtros e larguras de coluna adequadas.', 'Baixar XLSX'],
  expAnki: ['Anki', 'Um arquivo para importar no Anki: palavra, tradução, linha de exemplo e a tradução dela.', 'Baixar para o Anki'],
  expPdf: ['Imprimir e PDF', 'Uma tabela limpa em A4. Na janela de impressão, escolha “Salvar como PDF”.', 'Abrir impressão'],
  expBackup: ['Backup na sua conta do Chrome', 'A lista vai para o armazenamento sincronizado do navegador e aparece em outros computadores conectados à mesma conta.', 'Salvar backup'],
  expRestore: ['Restaurar backup', 'Substitui a lista atual pelo que estiver no backup.', 'Restaurar'],
  backupOk: function (n, when) { return 'Backup salvo: ' + n + ' itens, ' + when + '.'; },
  backupNone: 'Ainda não há backup.',
  backupFound: function (n, when) { return 'O backup tem ' + n + ' itens de ' + when + '.'; },
  backupBig: 'A lista não cabe na sincronização do Chrome - o limite é de uns 100 KB. Baixe um arquivo de backup: ele não tem limite.',
  backupFail: 'Não foi possível salvar o backup: ',
  expFail: 'Não foi possível gerar o XLSX: ',
  restoreAsk: 'Substituir a lista atual pelo backup? Os itens atuais serão apagados.',
  restoreOk: function (n) { return 'Itens restaurados: ' + n; },
  exportEmpty: 'A lista está vazia - salve algumas palavras das legendas primeiro.',
  printTitle: 'Minhas palavras das legendas',
  printSub: function (n, d) { return n + ' itens · exportado em ' + d; },
  pWord: 'Palavra ou expressão', pTr: 'Tradução', pSent: 'Linha', pSrc: 'Origem',
  grpOut: 'Exportar',
  grpKeep: 'Backup e transferência',
  expFile: ['Arquivo de backup', 'Tudo num só arquivo: palavras, expressões, linhas e o progresso dos cartões. Sem limite de tamanho; o arquivo passa entre computadores e versões da extensão.', 'Baixar backup'],
  expImport: ['Carregar palavras', 'De um arquivo de backup ou de um CSV exportado pela extensão. Itens novos entram na lista, os repetidos são ignorados.', 'Escolher arquivo…'],
  fileOk: function (n) { return 'Backup baixado: ' + n + ' ' + (n === 1 ? 'item' : 'itens') + '.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Adicionados: ' + added + '.';
    if (skipped) out += ' Já estavam na lista: ' + skipped + '.';
    if (filled) out += ' Campos vazios preenchidos em ' + filled + ' deles.';
    return out;
  },
  importFull: function (n) { return 'Não couberam: ' + n + ' - a lista comporta no máximo 5000 itens.'; },
  importNone: 'Nenhuma palavra encontrada no arquivo. É preciso um CSV exportado pela extensão ou um arquivo de backup.',
  importFail: 'Não foi possível ler o arquivo: ',
  emptyImport: ['Trazendo palavras de uma versão antiga ou de outro computador?', 'Carregar de um arquivo'],
  tipToday: 'Hoje',
  rareLine: function (n) { return n ? 'Palavras raras encontradas até agora: ' + n + '. “Para cartões” coloca a palavra na sua lista.' : ''; },
  rareEmpty: 'Nada aqui ainda. Ative “Palavras raras” na janela da extensão e as palavras raras das legendas em inglês vão se juntando aqui.',
  rareTh: ['Palavra', 'Tradução', 'Vezes', 'Primeira vez', 'Linha'],
  rareAdd: 'Para cartões',
  rareHave: 'na lista',
  rareAdded: function (w) { return 'Adicionada: ' + w; },
  modeCards: 'Cartões',
  modeQuiz: 'Quiz',
  quizFew: 'O quiz precisa de pelo menos 4 palavras com traduções diferentes - por enquanto, cartões normais.',
  quizAskTr: 'Escolha a tradução',
  quizAskWord: 'Escolha a palavra',
  quizProgress: function (n, total, first) { return 'Pergunta ' + n + ' de ' + total + ' · certas de primeira: ' + first; },
  quizRight: 'Certo',
  quizWrong: function (answer) { return 'Errado. A resposta é: ' + answer; },
  quizLater: 'Esta volta no fim da rodada.',
  quizNext: 'Próxima',
  quizKeys: '1-4 - resposta, Enter - próxima',
  quizDone: 'Rodada concluída',
  quizResult: function (c, n) { return 'Certas de primeira: ' + c + ' de ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'Nova rodada',
  tipSaved: function (n) { return n ? 'Salvas: ' + n : 'Nada salvo'; },
  tipRev: function (n) { return n ? 'Revisadas: ' + n : 'Sem revisões'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' ' + (w === 1 ? 'palavra' : 'palavras'));
    if (p) parts.push(p + ' ' + (p === 1 ? 'expressão' : 'expressões'));
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Ainda na lista: ' + text; },
  tipCorrect: function (c, n) { return 'Certas: ' + c + ' de ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'e mais ' + n; },
  csvHead: ['Palavra ou expressão', 'Tradução', 'Frase', 'Tradução da frase', 'Origem', 'Data', 'Tipo']
};

var S_PL = {
  title: 'Subtitle Translator - nauka',
  tabs: ['Fiszki', 'Lista', 'Rzadkie słowa', 'Statystyki', 'Import i eksport'],
  dir: 'Pokazuj najpierw tłumaczenie',
  countAll: function (n) { return 'zapisane: ' + n; },
  dueNow: function (n) { return n ? 'Do powtórki teraz: ' + n : 'Na dziś wszystko powtórzone'; },
  show: 'Pokaż',
  grades: ['Nie pamiętam', 'Trudne', 'Dobrze', 'Łatwe'],
  gradeHint: ['znowu za 10 minut', 'wkrótce', 'zgodnie z planem', 'dużo później'],
  emptyTitle: 'Na razie nie ma czego powtarzać',
  emptyBody: 'Klikaj słowa w napisach - trafią tutaj. Nowe fiszki pojawiają się od razu, a powtórzone wracają zgodnie z planem.',
  doneTitle: 'Na dziś koniec',
  doneBody: function (when) { return 'Następna fiszka: ' + when + '. Możesz poćwiczyć dowolne słowa: kliknij „Powtarzaj wszystko”.'; },
  drill: 'Powtarzaj wszystko',
  noTranslation: '(brak tłumaczenia)',
  search: 'szukaj słów, tłumaczeń i kwestii',
  filters: [['all', 'wszystkie'], ['word', 'tylko słowa'], ['phrase', 'tylko frazy'], ['due', 'do powtórki'], ['new', 'nowe']],
  sorts: [['new', 'najpierw nowe'], ['old', 'najpierw stare'], ['az', 'alfabetycznie'], ['due', 'według terminu powtórki']],
  thWord: 'Słowo lub fraza', thTr: 'Tłumaczenie', thSrc: 'Źródło', thDue: 'Powtórka',
  nothing: 'Nic nie znaleziono',
  titleSay: 'Wymów', titleDel: 'Usuń z listy',
  undoDelete: 'Cofnij',
  deleted: function (w) { return 'Usunięto: ' + w; },
  never: 'nowa',
  today: 'dziś',
  inDays: function (n) { return 'za ' + n + ' ' + pluralPl(n, 'dzień', 'dni', 'dni'); },
  agoDays: function (n) { return n + ' ' + pluralPl(n, 'dzień', 'dni', 'dni') + ' temu'; },
  statWords: function (n) { return pluralPl(n, 'słowo', 'słowa', 'słów'); },
  statPhrases: function (n) { return pluralPl(n, 'fraza', 'frazy', 'fraz'); },
  statDue: 'do powtórki', statLearned: 'opanowane',
  learnedHint: 'fiszka liczy się jako opanowana po czterech poprawnych odpowiedziach z rzędu',
  chartAdded: 'Zapisane w ostatnich 14 dniach',
  chartRev: 'Powtórzone w ostatnich 14 dniach',
  sources: 'Skąd pochodzą słowa',
  noStats: 'Na razie brak danych - pojawią się, gdy zapiszesz pierwsze słowa.',
  expCsv: ['CSV', 'Zwykły plik tekstowy. Otwiera się w Excelu i Arkuszach Google, da się go zaimportować wszędzie.', 'Pobierz CSV'],
  expXlsx: ['Excel (.xlsx)', 'Prawdziwy arkusz: pogrubiony, przypięty nagłówek, filtry i dopasowana szerokość kolumn.', 'Pobierz XLSX'],
  expAnki: ['Anki', 'Plik do importu w Anki: słowo, tłumaczenie, przykładowa kwestia i jej tłumaczenie.', 'Pobierz dla Anki'],
  expPdf: ['Druk i PDF', 'Schludna tabela na A4. W oknie drukowania wybierz „Zapisz jako PDF”.', 'Otwórz podgląd wydruku'],
  expBackup: ['Kopia na koncie Chrome', 'Lista trafia do synchronizowanej pamięci przeglądarki i pojawia się na innych komputerach z tym samym kontem.', 'Zapisz kopię'],
  expRestore: ['Przywróć z kopii', 'Zastępuje obecną listę tym, co jest w kopii.', 'Przywróć'],
  backupOk: function (n, when) { return 'Kopia zapisana: ' + n + ' ' + pluralPl(n, 'wpis', 'wpisy', 'wpisów') + ', ' + when + '.'; },
  backupNone: 'Na razie brak kopii.',
  backupFound: function (n, when) { return 'W kopii: ' + n + ' ' + pluralPl(n, 'wpis', 'wpisy', 'wpisów') + ' z ' + when + '.'; },
  backupBig: 'Lista nie mieści się w synchronizacji Chrome - limit to około 100 KB. Pobierz kopię jako plik: nie ma ograniczeń.',
  backupFail: 'Nie udało się zapisać kopii: ',
  expFail: 'Nie udało się utworzyć XLSX: ',
  restoreAsk: 'Zastąpić obecną listę kopią? Obecne wpisy zostaną usunięte.',
  restoreOk: function (n) { return 'Przywrócone wpisy: ' + n; },
  exportEmpty: 'Lista jest pusta - najpierw zapisz kilka słów z napisów.',
  printTitle: 'Moje słowa z napisów',
  printSub: function (n, d) { return n + ' ' + pluralPl(n, 'wpis', 'wpisy', 'wpisów') + ' · wyeksportowano ' + d; },
  pWord: 'Słowo lub fraza', pTr: 'Tłumaczenie', pSent: 'Kwestia', pSrc: 'Źródło',
  grpOut: 'Eksport',
  grpKeep: 'Kopia i przenoszenie',
  expFile: ['Kopia w pliku', 'Wszystko w jednym pliku: słowa, frazy, kwestie i postęp fiszek. Bez limitu rozmiaru; plik przeniesiesz między komputerami i wersjami rozszerzenia.', 'Pobierz kopię'],
  expImport: ['Wczytaj słowa', 'Z pliku kopii albo z CSV wyeksportowanego przez rozszerzenie. Nowe wpisy dojdą do listy, powtarzające się zostaną pominięte.', 'Wybierz plik…'],
  fileOk: function (n) { return 'Kopia pobrana: ' + n + ' ' + pluralPl(n, 'wpis', 'wpisy', 'wpisów') + '.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Dodano: ' + added + '.';
    if (skipped) out += ' Już były na liście: ' + skipped + '.';
    if (filled) out += ' W ' + filled + ' z nich uzupełniono puste pola.';
    return out;
  },
  importFull: function (n) { return 'Nie zmieściło się: ' + n + ' - lista mieści najwyżej 5000 wpisów.'; },
  importNone: 'W pliku nie znaleziono żadnych słów. Potrzebny jest CSV wyeksportowany przez rozszerzenie albo plik kopii.',
  importFail: 'Nie udało się odczytać pliku: ',
  emptyImport: ['Przenosisz słowa ze starszej wersji lub z innego komputera?', 'Wczytaj z pliku'],
  tipToday: 'Dziś',
  rareLine: function (n) { return n ? 'Napotkane rzadkie słowa: ' + n + '. „Do fiszek” dodaje słowo do listy.' : ''; },
  rareEmpty: 'Na razie pusto. Włącz „Rzadkie słowa” w okienku rozszerzenia, a rzadkie słowa z angielskich napisów będą się tu zbierać.',
  rareTh: ['Słowo', 'Tłumaczenie', 'Razy', 'Pierwszy raz', 'Kwestia'],
  rareAdd: 'Do fiszek',
  rareHave: 'na liście',
  rareAdded: function (w) { return 'Dodano: ' + w; },
  modeCards: 'Fiszki',
  modeQuiz: 'Test',
  quizFew: 'Test wymaga co najmniej 4 słów z różnymi tłumaczeniami - na razie zwykłe fiszki.',
  quizAskTr: 'Wybierz tłumaczenie',
  quizAskWord: 'Wybierz słowo',
  quizProgress: function (n, total, first) { return 'Pytanie ' + n + ' z ' + total + ' · dobrze za pierwszym razem: ' + first; },
  quizRight: 'Dobrze',
  quizWrong: function (answer) { return 'Źle. Poprawnie: ' + answer; },
  quizLater: 'To słowo wróci na koniec rundy.',
  quizNext: 'Dalej',
  quizKeys: '1-4 - odpowiedź, Enter - dalej',
  quizDone: 'Runda zakończona',
  quizResult: function (c, n) { return 'Za pierwszym razem: ' + c + ' z ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'Nowa runda',
  tipSaved: function (n) { return n ? 'Zapisano: ' + n : 'Nic nie zapisano'; },
  tipRev: function (n) { return n ? 'Powtórzono: ' + n : 'Brak powtórek'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' ' + pluralPl(w, 'słowo', 'słowa', 'słów'));
    if (p) parts.push(p + ' ' + pluralPl(p, 'fraza', 'frazy', 'fraz'));
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Teraz na liście: ' + text; },
  tipCorrect: function (c, n) { return 'Dobrze: ' + c + ' z ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'i jeszcze ' + n; },
  csvHead: ['Słowo lub fraza', 'Tłumaczenie', 'Zdanie', 'Tłumaczenie zdania', 'Źródło', 'Data', 'Typ']
};

var S_CS = {
  title: 'Subtitle Translator - procvičování',
  tabs: ['Kartičky', 'Seznam', 'Vzácná slova', 'Statistiky', 'Import a export'],
  dir: 'Zobrazit nejdřív překlad',
  countAll: function (n) { return 'uloženo: ' + n; },
  dueNow: function (n) { return n ? 'K opakování teď: ' + n : 'Na dnešek je vše zopakováno'; },
  show: 'Ukázat',
  grades: ['Nevím', 'Těžké', 'Dobré', 'Snadné'],
  gradeHint: ['znovu za 10 minut', 'brzy', 'podle plánu', 'mnohem později'],
  emptyTitle: 'Zatím není co opakovat',
  emptyBody: 'Klikej na slova v titulcích - objeví se tady. Nové kartičky se ukážou hned, zopakované se vracejí podle plánu.',
  doneTitle: 'Pro dnešek hotovo',
  doneBody: function (when) { return 'Další kartička: ' + when + '. Procvičovat můžeš jakákoli slova: stiskni „Opakovat vše“.'; },
  drill: 'Opakovat vše',
  noTranslation: '(bez překladu)',
  search: 'hledat slova, překlady a repliky',
  filters: [['all', 'vše'], ['word', 'jen slova'], ['phrase', 'jen fráze'], ['due', 'k opakování'], ['new', 'nové']],
  sorts: [['new', 'nejnovější první'], ['old', 'nejstarší první'], ['az', 'abecedně'], ['due', 'podle termínu opakování']],
  thWord: 'Slovo nebo fráze', thTr: 'Překlad', thSrc: 'Zdroj', thDue: 'Opakování',
  nothing: 'Nic nenalezeno',
  titleSay: 'Vyslovit', titleDel: 'Odebrat ze seznamu',
  undoDelete: 'Vrátit',
  deleted: function (w) { return 'Odebráno: ' + w; },
  never: 'nová',
  today: 'dnes',
  inDays: function (n) { return 'za ' + n + ' ' + pluralCs(n, 'den', 'dny', 'dní'); },
  agoDays: function (n) { return 'před ' + n + ' ' + pluralCs(n, 'dnem', 'dny', 'dny'); },
  statWords: function (n) { return pluralCs(n, 'slovo', 'slova', 'slov'); },
  statPhrases: function (n) { return pluralCs(n, 'fráze', 'fráze', 'frází'); },
  statDue: 'k opakování', statLearned: 'naučeno',
  learnedHint: 'kartička se počítá jako naučená po čtyřech správných odpovědích za sebou',
  chartAdded: 'Uloženo za posledních 14 dní',
  chartRev: 'Zopakováno za posledních 14 dní',
  sources: 'Odkud slova pocházejí',
  noStats: 'Zatím žádná data - objeví se, jakmile uložíš první slova.',
  expCsv: ['CSV', 'Obyčejný textový soubor. Otevře se v Excelu i Tabulkách Google a dá se importovat kamkoli.', 'Stáhnout CSV'],
  expXlsx: ['Excel (.xlsx)', 'Skutečná tabulka: tučné ukotvené záhlaví, filtry a rozumná šířka sloupců.', 'Stáhnout XLSX'],
  expAnki: ['Anki', 'Soubor pro import do Anki: slovo, překlad, ukázková replika a její překlad.', 'Stáhnout pro Anki'],
  expPdf: ['Tisk a PDF', 'Úhledná tabulka na A4. V okně tisku zvol „Uložit jako PDF“.', 'Otevřít tisk'],
  expBackup: ['Záloha v účtu Chrome', 'Seznam se uloží do synchronizovaného úložiště prohlížeče a objeví se na dalších počítačích se stejným účtem.', 'Uložit zálohu'],
  expRestore: ['Obnovit ze zálohy', 'Nahradí současný seznam obsahem zálohy.', 'Obnovit'],
  backupOk: function (n, when) { return 'Záloha uložena: ' + n + ' ' + pluralCs(n, 'záznam', 'záznamy', 'záznamů') + ', ' + when + '.'; },
  backupNone: 'Zatím žádná záloha.',
  backupFound: function (n, when) { return 'Záloha obsahuje ' + n + ' ' + pluralCs(n, 'záznam', 'záznamy', 'záznamů') + ' z ' + when + '.'; },
  backupBig: 'Seznam se nevejde do synchronizace Chromu - limit je zhruba 100 KB. Stáhni si zálohu jako soubor: ten žádný limit nemá.',
  backupFail: 'Zálohu se nepodařilo uložit: ',
  expFail: 'XLSX se nepodařilo vytvořit: ',
  restoreAsk: 'Nahradit současný seznam zálohou? Současné záznamy budou smazány.',
  restoreOk: function (n) { return 'Obnovené záznamy: ' + n; },
  exportEmpty: 'Seznam je prázdný - nejdřív si ulož pár slov z titulků.',
  printTitle: 'Moje slova z titulků',
  printSub: function (n, d) { return n + ' ' + pluralCs(n, 'záznam', 'záznamy', 'záznamů') + ' · exportováno ' + d; },
  pWord: 'Slovo nebo fráze', pTr: 'Překlad', pSent: 'Replika', pSrc: 'Zdroj',
  grpOut: 'Export',
  grpKeep: 'Záloha a přenos',
  expFile: ['Záloha do souboru', 'Vše v jednom souboru: slova, fráze, repliky i postup v kartičkách. Bez limitu velikosti; soubor přeneseš mezi počítači i verzemi rozšíření.', 'Stáhnout zálohu'],
  expImport: ['Načíst slova', 'Ze souboru zálohy nebo z CSV exportovaného rozšířením. Nové záznamy se přidají do seznamu, shodné se přeskočí.', 'Vybrat soubor…'],
  fileOk: function (n) { return 'Záloha stažena: ' + n + ' ' + pluralCs(n, 'záznam', 'záznamy', 'záznamů') + '.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Přidáno: ' + added + '.';
    if (skipped) out += ' Už v seznamu: ' + skipped + '.';
    if (filled) out += ' U ' + filled + ' z nich doplněna prázdná pole.';
    return out;
  },
  importFull: function (n) { return 'Nevešlo se: ' + n + ' - seznam pojme nejvýš 5000 záznamů.'; },
  importNone: 'V souboru se nenašlo žádné slovo. Je potřeba CSV exportované rozšířením nebo soubor zálohy.',
  importFail: 'Soubor se nepodařilo přečíst: ',
  emptyImport: ['Přenášíš slova ze starší verze nebo z jiného počítače?', 'Načíst ze souboru'],
  tipToday: 'Dnes',
  rareLine: function (n) { return n ? 'Zatím nalezená vzácná slova: ' + n + '. „Do kartiček“ přidá slovo do seznamu.' : ''; },
  rareEmpty: 'Zatím tu nic není. Zapni „Vzácná slova“ v okně rozšíření a vzácná slova z anglických titulků se budou sbírat tady.',
  rareTh: ['Slovo', 'Překlad', 'Krát', 'Poprvé', 'Replika'],
  rareAdd: 'Do kartiček',
  rareHave: 'v seznamu',
  rareAdded: function (w) { return 'Přidáno: ' + w; },
  modeCards: 'Kartičky',
  modeQuiz: 'Test',
  quizFew: 'Test potřebuje aspoň 4 slova s různými překlady - zatím běžné kartičky.',
  quizAskTr: 'Vyber překlad',
  quizAskWord: 'Vyber slovo',
  quizProgress: function (n, total, first) { return 'Otázka ' + n + ' z ' + total + ' · správně napoprvé: ' + first; },
  quizRight: 'Správně',
  quizWrong: function (answer) { return 'Špatně. Správně je: ' + answer; },
  quizLater: 'Tohle slovo se vrátí na konci kola.',
  quizNext: 'Další',
  quizKeys: '1-4 - odpověď, Enter - další',
  quizDone: 'Kolo dokončeno',
  quizResult: function (c, n) { return 'Napoprvé správně: ' + c + ' z ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'Nové kolo',
  tipSaved: function (n) { return n ? 'Uloženo: ' + n : 'Nic neuloženo'; },
  tipRev: function (n) { return n ? 'Zopakováno: ' + n : 'Žádná opakování'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' ' + pluralCs(w, 'slovo', 'slova', 'slov'));
    if (p) parts.push(p + ' ' + pluralCs(p, 'fráze', 'fráze', 'frází'));
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Teď v seznamu: ' + text; },
  tipCorrect: function (c, n) { return 'Správně: ' + c + ' z ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'a ještě ' + n; },
  csvHead: ['Slovo nebo fráze', 'Překlad', 'Věta', 'Překlad věty', 'Zdroj', 'Datum', 'Typ']
};

var S_FR = {
  title: 'Subtitle Translator - étude',
  tabs: ['Cartes', 'Liste', 'Mots rares', 'Stats', 'Import et export'],
  dir: 'Afficher d’abord la traduction',
  countAll: function (n) { return 'enregistrés : ' + n; },
  dueNow: function (n) { return n ? 'À réviser : ' + n : 'Rien à réviser aujourd’hui'; },
  show: 'Afficher',
  grades: ['Oublié', 'Difficile', 'Bien', 'Facile'],
  gradeHint: ['encore dans 10 minutes', 'bientôt', 'comme prévu', 'bien plus tard'],
  emptyTitle: 'Rien à réviser pour l’instant',
  emptyBody: 'Cliquez sur des mots dans les sous-titres et ils arrivent ici. Les nouvelles cartes apparaissent aussitôt ; les cartes révisées reviennent selon le calendrier.',
  doneTitle: 'Terminé pour aujourd’hui',
  doneBody: function (when) { return 'Prochaine carte : ' + when + '. Vous pouvez quand même réviser tous les mots : appuyez sur « Tout réviser ».'; },
  drill: 'Tout réviser',
  noTranslation: '(pas de traduction)',
  search: 'rechercher mots, traductions et lignes',
  filters: [['all', 'tout'], ['word', 'mots seulement'], ['phrase', 'expressions seulement'], ['due', 'à réviser'], ['new', 'nouveaux']],
  sorts: [['new', 'plus récents d’abord'], ['old', 'plus anciens d’abord'], ['az', 'alphabétique'], ['due', 'par échéance']],
  thWord: 'Mot ou expression', thTr: 'Traduction', thSrc: 'Source', thDue: 'Révision',
  nothing: 'Aucun résultat',
  titleSay: 'Prononcer', titleDel: 'Retirer de la liste',
  undoDelete: 'Annuler',
  deleted: function (w) { return 'Retiré : ' + w; },
  never: 'nouveau',
  today: 'aujourd’hui',
  inDays: function (n) { return 'dans ' + n + ' jour' + (n <= 1 ? '' : 's'); },
  agoDays: function (n) { return 'il y a ' + n + ' jour' + (n <= 1 ? '' : 's'); },
  statWords: function (n) { return n <= 1 ? 'mot' : 'mots'; },
  statPhrases: function (n) { return n <= 1 ? 'expression' : 'expressions'; },
  statDue: 'à réviser', statLearned: 'appris',
  learnedHint: 'une carte est considérée comme apprise après quatre bonnes réponses d’affilée',
  chartAdded: 'Enregistrés ces 14 derniers jours',
  chartRev: 'Révisés ces 14 derniers jours',
  sources: 'Origine des mots',
  noStats: 'Pas encore de données - elles apparaissent dès que vous enregistrez vos premiers mots.',
  expCsv: ['CSV', 'Un fichier texte brut. S’ouvre dans Excel et Google Sheets, s’importe partout.', 'Télécharger le CSV'],
  expXlsx: ['Excel (.xlsx)', 'Un vrai tableur : en-tête gras figé, filtres et largeurs de colonnes adaptées.', 'Télécharger le XLSX'],
  expAnki: ['Anki', 'Un fichier à importer dans Anki : mot, traduction, phrase d’exemple et sa traduction.', 'Télécharger pour Anki'],
  expPdf: ['Impression et PDF', 'Un tableau A4 propre. Dans la fenêtre d’impression, choisissez « Enregistrer au format PDF ».', 'Ouvrir l’aperçu'],
  expBackup: ['Sauvegarde dans votre compte Chrome', 'La liste est placée dans le stockage synchronisé du navigateur et apparaît sur les autres ordinateurs connectés au même compte.', 'Sauvegarder'],
  expRestore: ['Restaurer la sauvegarde', 'Remplace la liste actuelle par le contenu de la sauvegarde.', 'Restaurer'],
  backupOk: function (n, when) { return 'Sauvegarde effectuée : ' + n + ' entrées, ' + when + '.'; },
  backupNone: 'Pas encore de sauvegarde.',
  backupFound: function (n, when) { return 'La sauvegarde contient ' + n + ' entrées du ' + when + '.'; },
  backupBig: 'La liste est trop grande pour la synchronisation Chrome - limite d’environ 100 Ko. Téléchargez plutôt un fichier de sauvegarde : il n’a pas de limite.',
  backupFail: 'Impossible d’enregistrer la sauvegarde : ',
  expFail: 'Impossible de créer le XLSX : ',
  restoreAsk: 'Remplacer la liste actuelle par la sauvegarde ? Les entrées actuelles seront supprimées.',
  restoreOk: function (n) { return 'Entrées restaurées : ' + n; },
  exportEmpty: 'La liste est vide - enregistrez d’abord quelques mots depuis les sous-titres.',
  printTitle: 'Mes mots issus des sous-titres',
  printSub: function (n, d) { return n + ' entrées · exporté le ' + d; },
  pWord: 'Mot ou expression', pTr: 'Traduction', pSent: 'Ligne', pSrc: 'Source',
  grpOut: 'Export',
  grpKeep: 'Sauvegarde et transfert',
  expFile: ['Fichier de sauvegarde', 'Tout dans un seul fichier : mots, expressions, lignes et progression des cartes. Sans limite de taille ; le fichier passe d’un ordinateur ou d’une version de l’extension à l’autre.', 'Télécharger la sauvegarde'],
  expImport: ['Charger des mots', 'Depuis un fichier de sauvegarde ou un CSV exporté par l’extension. Les nouvelles entrées sont ajoutées à la liste, les doublons ignorés.', 'Choisir un fichier…'],
  fileOk: function (n) { return 'Sauvegarde téléchargée : ' + n + ' ' + (n <= 1 ? 'entrée' : 'entrées') + '.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Ajoutées : ' + added + '.';
    if (skipped) out += ' Déjà dans la liste : ' + skipped + '.';
    if (filled) out += ' Champs vides complétés pour ' + filled + ' d’entre elles.';
    return out;
  },
  importFull: function (n) { return 'Non ajoutées faute de place : ' + n + ' - la liste contient au plus 5000 entrées.'; },
  importNone: 'Aucun mot trouvé dans le fichier. Il faut un CSV exporté par l’extension ou un fichier de sauvegarde.',
  importFail: 'Impossible de lire le fichier : ',
  emptyImport: ['Vous transférez des mots depuis une ancienne version ou un autre ordinateur ?', 'Charger depuis un fichier'],
  tipToday: 'Aujourd’hui',
  rareLine: function (n) { return n ? 'Mots rares rencontrés jusqu’ici : ' + n + '. « Ajouter aux cartes » place un mot dans votre liste.' : ''; },
  rareEmpty: 'Rien pour l’instant. Activez « Mots rares » dans la fenêtre de l’extension et les mots rares des sous-titres anglais s’accumuleront ici.',
  rareTh: ['Mot', 'Traduction', 'Fois', 'Première vue', 'Ligne'],
  rareAdd: 'Ajouter aux cartes',
  rareHave: 'dans la liste',
  rareAdded: function (w) { return 'Ajouté : ' + w; },
  modeCards: 'Cartes',
  modeQuiz: 'Quiz',
  quizFew: 'Le quiz demande au moins 4 mots avec des traductions différentes - cartes classiques pour l’instant.',
  quizAskTr: 'Choisissez la traduction',
  quizAskWord: 'Choisissez le mot',
  quizProgress: function (n, total, first) { return 'Question ' + n + ' sur ' + total + ' · bonnes du premier coup : ' + first; },
  quizRight: 'Correct',
  quizWrong: function (answer) { return 'Faux. La réponse est : ' + answer; },
  quizLater: 'Celle-ci reviendra à la fin de la série.',
  quizNext: 'Suivant',
  quizKeys: '1-4 - répondre, Entrée - suivant',
  quizDone: 'Série terminée',
  quizResult: function (c, n) { return 'Bonnes du premier coup : ' + c + ' sur ' + n + ' (' + Math.round(c * 100 / n) + ' %)'; },
  quizNew: 'Nouvelle série',
  tipSaved: function (n) { return n ? 'Enregistrés : ' + n : 'Rien d’enregistré'; },
  tipRev: function (n) { return n ? 'Révisés : ' + n : 'Aucune révision'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' ' + (w <= 1 ? 'mot' : 'mots'));
    if (p) parts.push(p + ' ' + (p <= 1 ? 'expression' : 'expressions'));
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Encore dans la liste : ' + text; },
  tipCorrect: function (c, n) { return 'Correctes : ' + c + ' sur ' + n + ' (' + Math.round(c * 100 / n) + ' %)'; },
  tipMore: function (n) { return 'et ' + n + ' de plus'; },
  csvHead: ['Mot ou expression', 'Traduction', 'Phrase', 'Traduction de la phrase', 'Source', 'Date', 'Type']
};

var S_IT = {
  title: 'Subtitle Translator - studio',
  tabs: ['Schede', 'Lista', 'Parole rare', 'Statistiche', 'Importa ed esporta'],
  dir: 'Mostra prima la traduzione',
  countAll: function (n) { return 'salvate: ' + n; },
  dueNow: function (n) { return n ? 'Da ripassare: ' + n : 'Niente da ripassare oggi'; },
  show: 'Mostra',
  grades: ['Dimenticata', 'Difficile', 'Bene', 'Facile'],
  gradeHint: ['di nuovo tra 10 minuti', 'presto', 'come previsto', 'molto più avanti'],
  emptyTitle: 'Ancora niente da ripassare',
  emptyBody: 'Clicca le parole nei sottotitoli e finiscono qui. Le nuove schede compaiono subito; quelle ripassate tornano secondo programma.',
  doneTitle: 'Tutto fatto per oggi',
  doneBody: function (when) { return 'La prossima scheda è prevista ' + when + '. Puoi comunque allenarti su tutte le parole: premi “Allena tutto”.'; },
  drill: 'Allena tutto',
  noTranslation: '(nessuna traduzione)',
  search: 'cerca parole, traduzioni e righe',
  filters: [['all', 'tutte'], ['word', 'solo parole'], ['phrase', 'solo frasi'], ['due', 'da ripassare'], ['new', 'nuove']],
  sorts: [['new', 'prima le più recenti'], ['old', 'prima le più vecchie'], ['az', 'alfabetico'], ['due', 'per data di ripasso']],
  thWord: 'Parola o frase', thTr: 'Traduzione', thSrc: 'Fonte', thDue: 'Ripasso',
  nothing: 'Nessun risultato',
  titleSay: 'Pronuncia', titleDel: 'Rimuovi dalla lista',
  undoDelete: 'Annulla',
  deleted: function (w) { return 'Rimossa: ' + w; },
  never: 'nuova',
  today: 'oggi',
  inDays: function (n) { return 'tra ' + n + (n === 1 ? ' giorno' : ' giorni'); },
  agoDays: function (n) { return n + (n === 1 ? ' giorno fa' : ' giorni fa'); },
  statWords: function (n) { return n === 1 ? 'parola' : 'parole'; },
  statPhrases: function (n) { return n === 1 ? 'frase' : 'frasi'; },
  statDue: 'da ripassare', statLearned: 'imparate',
  learnedHint: 'una scheda conta come imparata dopo quattro risposte corrette di fila',
  chartAdded: 'Salvate negli ultimi 14 giorni',
  chartRev: 'Ripassate negli ultimi 14 giorni',
  sources: 'Da dove vengono le parole',
  noStats: 'Ancora nessun dato - compare dopo che salvi le prime parole.',
  expCsv: ['CSV', 'Un file di solo testo. Si apre in Excel e Google Sheets, si importa ovunque.', 'Scarica CSV'],
  expXlsx: ['Excel (.xlsx)', 'Un vero foglio di calcolo: intestazione in grassetto bloccata, filtri e larghezze di colonna adeguate.', 'Scarica XLSX'],
  expAnki: ['Anki', 'Un file da importare in Anki: parola, traduzione, riga di esempio e sua traduzione.', 'Scarica per Anki'],
  expPdf: ['Stampa e PDF', 'Una tabella A4 pulita. Nella finestra di stampa scegli “Salva come PDF”.', 'Apri anteprima di stampa'],
  expBackup: ['Backup sul tuo account Chrome', 'La lista va nella memoria sincronizzata del browser e compare sugli altri computer con lo stesso account.', 'Salva backup'],
  expRestore: ['Ripristina dal backup', 'Sostituisce la lista attuale con quella del backup.', 'Ripristina'],
  backupOk: function (n, when) { return 'Backup salvato: ' + n + (n === 1 ? ' voce, ' : ' voci, ') + when + '.'; },
  backupNone: 'Ancora nessun backup.',
  backupFound: function (n, when) { return 'Il backup contiene ' + n + (n === 1 ? ' voce' : ' voci') + ' del ' + when + '.'; },
  backupBig: 'La lista non entra nella sincronizzazione di Chrome - il limite è circa 100 KB. Scarica invece un file di backup: non ha limiti.',
  backupFail: 'Impossibile salvare il backup: ',
  expFail: 'Impossibile creare l’XLSX: ',
  restoreAsk: 'Sostituire la lista attuale con il backup? Le voci attuali verranno rimosse.',
  restoreOk: function (n) { return 'Voci ripristinate: ' + n; },
  exportEmpty: 'La lista è vuota - salva prima qualche parola dai sottotitoli.',
  printTitle: 'Le mie parole dai sottotitoli',
  printSub: function (n, d) { return n + (n === 1 ? ' voce' : ' voci') + ' · esportate il ' + d; },
  pWord: 'Parola o frase', pTr: 'Traduzione', pSent: 'Riga', pSrc: 'Fonte',
  grpOut: 'Esporta',
  grpKeep: 'Backup e trasferimento',
  expFile: ['File di backup', 'Tutto in un solo file: parole, frasi, righe e progressi delle schede. Nessun limite di dimensione; il file passa tra computer e versioni dell’estensione.', 'Scarica backup'],
  expImport: ['Carica parole', 'Da un file di backup o da un CSV esportato dall’estensione. Le nuove voci vengono aggiunte alla lista, quelle già presenti vengono saltate.', 'Scegli file…'],
  fileOk: function (n) { return 'Backup scaricato: ' + n + (n === 1 ? ' voce' : ' voci') + '.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Aggiunte: ' + added + '.';
    if (skipped) out += ' Già nella lista: ' + skipped + '.';
    if (filled) out += ' Campi vuoti compilati per ' + filled + ' di esse.';
    return out;
  },
  importFull: function (n) { return 'Non sono entrate: ' + n + ' - la lista contiene al massimo 5000 voci.'; },
  importNone: 'Nessuna parola trovata nel file. Serve un CSV esportato dall’estensione o un file di backup.',
  importFail: 'Impossibile leggere il file: ',
  emptyImport: ['Stai spostando parole da una versione precedente o da un altro computer?', 'Carica da file'],
  tipToday: 'Oggi',
  rareLine: function (n) { return n ? 'Parole rare incontrate finora: ' + n + '. “Aggiungi alla lista” mette una parola nella tua lista.' : ''; },
  rareEmpty: 'Ancora niente qui. Attiva “Parole rare” nel popup dell’estensione e le parole rare dei sottotitoli in inglese si raccoglieranno qui.',
  rareTh: ['Parola', 'Traduzione', 'Volte', 'Vista la prima volta', 'Riga'],
  rareAdd: 'Aggiungi alla lista',
  rareHave: 'nella lista',
  rareAdded: function (w) { return 'Aggiunta: ' + w; },
  modeCards: 'Flashcard',
  modeQuiz: 'Quiz',
  quizFew: 'Il quiz richiede almeno 4 parole con traduzioni diverse - per ora vedi le schede normali.',
  quizAskTr: 'Scegli la traduzione',
  quizAskWord: 'Scegli la parola',
  quizProgress: function (n, total, first) { return 'Domanda ' + n + ' di ' + total + ' · giuste al primo colpo: ' + first; },
  quizRight: 'Giusto',
  quizWrong: function (answer) { return 'Sbagliato. La risposta è: ' + answer; },
  quizLater: 'Questa tornerà alla fine del giro.',
  quizNext: 'Avanti',
  quizKeys: '1-4 - risposta, Invio - avanti',
  quizDone: 'Giro completato',
  quizResult: function (c, n) { return 'Giuste al primo colpo: ' + c + ' su ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'Nuovo giro',
  tipSaved: function (n) { return n ? 'Salvate: ' + n : 'Niente di salvato'; },
  tipRev: function (n) { return n ? 'Ripassate: ' + n : 'Nessun ripasso'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' ' + (w === 1 ? 'parola' : 'parole'));
    if (p) parts.push(p + ' ' + (p === 1 ? 'frase' : 'frasi'));
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Ancora nella lista: ' + text; },
  tipCorrect: function (c, n) { return 'Corrette: ' + c + ' su ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'e altre ' + n; },
  csvHead: ['Parola o frase', 'Traduzione', 'Frase', 'Traduzione della frase', 'Fonte', 'Data', 'Tipo']
};

var S_TR = {
  title: 'Subtitle Translator - çalışma',
  tabs: ['Kartlar', 'Liste', 'Nadir kelimeler', 'İstatistik', 'İçe ve dışa aktar'],
  dir: 'Önce çeviriyi göster',
  countAll: function (n) { return 'kayıtlı: ' + n; },
  dueNow: function (n) { return n ? 'Şimdi tekrar: ' + n : 'Bugün tekrar yok'; },
  show: 'Göster',
  grades: ['Unuttum', 'Zor', 'İyi', 'Kolay'],
  gradeHint: ['10 dakika sonra tekrar', 'yakında', 'zamanında', 'çok sonra'],
  emptyTitle: 'Henüz tekrar edilecek bir şey yok',
  emptyBody: 'Altyazıdaki kelimelere tıklayın, buraya düşerler. Yeni kartlar hemen görünür; tekrar edilenler zamanı gelince döner.',
  doneTitle: 'Bugünlük hepsi bu',
  doneBody: function (when) { return 'Sıradaki kart: ' + when + '. Yine de istediğiniz kelimeleri çalışabilirsiniz: “Hepsini çalış” düğmesine basın.'; },
  drill: 'Hepsini çalış',
  noTranslation: '(çeviri yok)',
  search: 'kelime, çeviri ve satır ara',
  filters: [['all', 'hepsi'], ['word', 'yalnız kelimeler'], ['phrase', 'yalnız ifadeler'], ['due', 'zamanı gelen'], ['new', 'yeni']],
  sorts: [['new', 'en yeni önce'], ['old', 'en eski önce'], ['az', 'alfabetik'], ['due', 'tekrar tarihine göre']],
  thWord: 'Kelime veya ifade', thTr: 'Çeviri', thSrc: 'Kaynak', thDue: 'Tekrar',
  nothing: 'Hiçbir şey bulunamadı',
  titleSay: 'Seslendir', titleDel: 'Listeden kaldır',
  undoDelete: 'Geri al',
  deleted: function (w) { return 'Kaldırıldı: ' + w; },
  never: 'yeni',
  today: 'bugün',
  inDays: function (n) { return n + ' gün sonra'; },
  agoDays: function (n) { return n + ' gün önce'; },
  statWords: function (n) { return 'kelime'; },
  statPhrases: function (n) { return 'ifade'; },
  statDue: 'zamanı gelen', statLearned: 'öğrenilen',
  learnedHint: 'bir kart, art arda dört doğru cevaptan sonra öğrenilmiş sayılır',
  chartAdded: 'Son 14 günde kaydedilenler',
  chartRev: 'Son 14 günde tekrar edilenler',
  sources: 'Kelimeler nereden geldi',
  noStats: 'Henüz veri yok - ilk kelimelerinizi kaydedince görünür.',
  expCsv: ['CSV', 'Düz metin dosyası. Excel ve Google Sheets’te açılır, her yere aktarılır.', 'CSV indir'],
  expXlsx: ['Excel (.xlsx)', 'Gerçek bir tablo: kalın sabit başlık, filtreler ve uygun sütun genişlikleri.', 'XLSX indir'],
  expAnki: ['Anki', 'Anki’ye aktarılacak dosya: kelime, çeviri, örnek satır ve çevirisi.', 'Anki için indir'],
  expPdf: ['Yazdır ve PDF', 'Temiz bir A4 tablosu. Yazdırma penceresinde “PDF olarak kaydet” seçin.', 'Yazdırma görünümünü aç'],
  expBackup: ['Chrome hesabına yedekle', 'Liste, senkronize tarayıcı depolamasına gider ve aynı hesapla giriş yapılan diğer bilgisayarlarda görünür.', 'Yedeği kaydet'],
  expRestore: ['Yedekten geri yükle', 'Mevcut listeyi yedekteki içerikle değiştirir.', 'Geri yükle'],
  backupOk: function (n, when) { return 'Yedek kaydedildi: ' + n + ' kayıt, ' + when + '.'; },
  backupNone: 'Henüz yedek yok.',
  backupFound: function (n, when) { return 'Yedekte ' + when + ' tarihinden ' + n + ' kayıt var.'; },
  backupBig: 'Liste Chrome senkronizasyonuna sığmıyor - sınır yaklaşık 100 KB. Bunun yerine yedek dosyasını indirin: sınırı yok.',
  backupFail: 'Yedek kaydedilemedi: ',
  expFail: 'XLSX oluşturulamadı: ',
  restoreAsk: 'Mevcut liste yedekle değiştirilsin mi? Mevcut kayıtlar silinecek.',
  restoreOk: function (n) { return 'Geri yüklenen kayıt: ' + n; },
  exportEmpty: 'Liste boş - önce altyazılardan birkaç kelime kaydedin.',
  printTitle: 'Altyazılardan kelimelerim',
  printSub: function (n, d) { return n + ' kayıt · dışa aktarma: ' + d; },
  pWord: 'Kelime veya ifade', pTr: 'Çeviri', pSent: 'Satır', pSrc: 'Kaynak',
  grpOut: 'Dışa aktar',
  grpKeep: 'Yedek ve aktarım',
  expFile: ['Yedek dosyası', 'Her şey tek dosyada: kelimeler, ifadeler, satırlar ve kart ilerlemesi. Boyut sınırı yok; dosya bilgisayarlar ve eklenti sürümleri arasında taşınır.', 'Yedeği indir'],
  expImport: ['Kelime yükle', 'Yedek dosyasından veya eklentinin dışa aktardığı bir CSV’den. Yeni kayıtlar listeye eklenir, eşleşenler atlanır.', 'Dosya seç…'],
  fileOk: function (n) { return 'Yedek indirildi: ' + n + ' kayıt.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Eklenen: ' + added + '.';
    if (skipped) out += ' Listede zaten olan: ' + skipped + '.';
    if (filled) out += ' Bunlardan ' + filled + ' tanesinin boş alanları dolduruldu.';
    return out;
  },
  importFull: function (n) { return 'Sığmayan: ' + n + ' - liste en fazla 5000 kayıt alır.'; },
  importNone: 'Dosyada kelime bulunamadı. Eklentinin dışa aktardığı bir CSV veya yedek dosyası gerekir.',
  importFail: 'Dosya okunamadı: ',
  emptyImport: ['Kelimeleri eski bir sürümden veya başka bir bilgisayardan mı taşıyorsunuz?', 'Dosyadan yükle'],
  tipToday: 'Bugün',
  rareLine: function (n) { return n ? 'Şimdiye kadar görülen nadir kelime: ' + n + '. “Kartlara ekle” bir kelimeyi listenize koyar.' : ''; },
  rareEmpty: 'Burada henüz bir şey yok. Eklenti penceresinde “Nadir kelimeler”i açın, İngilizce altyazılardaki nadir kelimeler burada toplanır.',
  rareTh: ['Kelime', 'Çeviri', 'Sayı', 'İlk görülme', 'Satır'],
  rareAdd: 'Kartlara ekle',
  rareHave: 'listede',
  rareAdded: function (w) { return 'Eklendi: ' + w; },
  modeCards: 'Kartlar',
  modeQuiz: 'Test',
  quizFew: 'Test için çevirileri farklı en az 4 kelime gerekir - şimdilik normal kartlar gösteriliyor.',
  quizAskTr: 'Çeviriyi seçin',
  quizAskWord: 'Kelimeyi seçin',
  quizProgress: function (n, total, first) { return 'Soru ' + n + ' / ' + total + ' · ilk denemede doğru: ' + first; },
  quizRight: 'Doğru',
  quizWrong: function (answer) { return 'Yanlış. Cevap: ' + answer; },
  quizLater: 'Bu soru turun sonunda tekrar gelir.',
  quizNext: 'Sonraki',
  quizKeys: '1-4 - cevapla, Enter - sonraki',
  quizDone: 'Tur tamamlandı',
  quizResult: function (c, n) { return 'İlk denemede doğru: ' + c + ' / ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'Yeni tur',
  tipSaved: function (n) { return n ? 'Kaydedilen: ' + n : 'Kayıt yok'; },
  tipRev: function (n) { return n ? 'Tekrar edilen: ' + n : 'Tekrar yok'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' kelime');
    if (p) parts.push(p + ' ifade');
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Hâlâ listede: ' + text; },
  tipCorrect: function (c, n) { return 'Doğru: ' + c + ' / ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 've ' + n + ' tane daha'; },
  csvHead: ['Kelime veya ifade', 'Çeviri', 'Cümle', 'Cümle çevirisi', 'Kaynak', 'Tarih', 'Tür']
};

var S_JA = {
  title: 'Subtitle Translator - 学習',
  tabs: ['カード', 'リスト', '珍しい単語', '統計', 'インポートとエクスポート'],
  dir: '先に訳を表示',
  countAll: function (n) { return '保存済み: ' + n; },
  dueNow: function (n) { return n ? '復習待ち: ' + n : '今日の復習はありません'; },
  show: '表示',
  grades: ['忘れた', '難しい', '普通', '簡単'],
  gradeHint: ['10分後にもう一度', 'もうすぐ', '予定どおり', 'かなり先'],
  emptyTitle: 'まだ復習するものがありません',
  emptyBody: '字幕の単語をクリックすると、ここに追加されます。新しいカードはすぐに表示され、復習したカードは予定どおり戻ってきます。',
  doneTitle: '今日の分は完了です',
  doneBody: function (when) { return '次のカードの復習は' + when + 'です。「すべて練習」で好きな単語を練習することもできます。'; },
  drill: 'すべて練習',
  noTranslation: '(訳なし)',
  search: '単語、訳、字幕を検索',
  filters: [['all', 'すべて'], ['word', '単語のみ'], ['phrase', 'フレーズのみ'], ['due', '復習待ち'], ['new', '新規']],
  sorts: [['new', '新しい順'], ['old', '古い順'], ['az', '五十音順'], ['due', '復習日順']],
  thWord: '単語またはフレーズ', thTr: '訳', thSrc: '出典', thDue: '復習',
  nothing: '見つかりません',
  titleSay: '読み上げ', titleDel: 'リストから削除',
  undoDelete: '元に戻す',
  deleted: function (w) { return '削除しました: ' + w; },
  never: '新規',
  today: '今日',
  inDays: function (n) { return n + '日後'; },
  agoDays: function (n) { return n + '日前'; },
  statWords: function (n) { return '単語'; },
  statPhrases: function (n) { return 'フレーズ'; },
  statDue: '復習待ち', statLearned: '習得済み',
  learnedHint: '4回連続で正解したカードは習得済みになります',
  chartAdded: '過去14日間の保存数',
  chartRev: '過去14日間の復習数',
  sources: '単語の出どころ',
  noStats: 'まだデータがありません - 最初の単語を保存すると表示されます。',
  expCsv: ['CSV', 'プレーンテキストのファイル。Excel や Google スプレッドシートで開け、どこにでも読み込めます。', 'CSV をダウンロード'],
  expXlsx: ['Excel (.xlsx)', '本格的なスプレッドシート: 太字で固定された見出し、フィルタ、適切な列幅。', 'XLSX をダウンロード'],
  expAnki: ['Anki', 'Anki に読み込むファイル: 単語、訳、例文とその訳。', 'Anki 用にダウンロード'],
  expPdf: ['印刷と PDF', 'すっきりした A4 の表。印刷ダイアログで「PDF に保存」を選んでください。', '印刷ビューを開く'],
  expBackup: ['Chrome アカウントにバックアップ', 'リストは同期されるブラウザのストレージに保存され、同じアカウントでログインした他のパソコンにも表示されます。', 'バックアップを保存'],
  expRestore: ['バックアップから復元', '現在のリストをバックアップの内容に置き換えます。', '復元'],
  backupOk: function (n, when) { return 'バックアップを保存しました: ' + n + '件、' + when + '。'; },
  backupNone: 'バックアップはまだありません。',
  backupFound: function (n, when) { return when + 'のバックアップに' + n + '件あります。'; },
  backupBig: 'リストが Chrome の同期に収まりません(上限は約100 KB)。代わりにバックアップファイルをダウンロードしてください。サイズ制限はありません。',
  backupFail: 'バックアップを保存できませんでした: ',
  expFail: 'XLSX を作成できませんでした: ',
  restoreAsk: '現在のリストをバックアップに置き換えますか? 現在の項目は削除されます。',
  restoreOk: function (n) { return '復元した項目: ' + n; },
  exportEmpty: 'リストが空です - まず字幕から単語をいくつか保存してください。',
  printTitle: '字幕から集めた単語',
  printSub: function (n, d) { return n + '件 · エクスポート日 ' + d; },
  pWord: '単語またはフレーズ', pTr: '訳', pSent: '字幕', pSrc: '出典',
  grpOut: 'エクスポート',
  grpKeep: 'バックアップと移行',
  expFile: ['バックアップファイル', '単語、フレーズ、字幕、カードの進捗をすべて1つのファイルに。サイズ制限なし。パソコンや拡張機能のバージョンをまたいで移せます。', 'バックアップをダウンロード'],
  expImport: ['単語を読み込む', 'バックアップファイル、または拡張機能でエクスポートした CSV から読み込みます。新しい項目は追加され、重複はスキップされます。', 'ファイルを選択…'],
  fileOk: function (n) { return 'バックアップをダウンロードしました: ' + n + '件。'; },
  importOk: function (added, skipped, filled) {
    var out = '追加: ' + added + '件。';
    if (skipped) out += ' リストに登録済み: ' + skipped + '件。';
    if (filled) out += ' そのうち' + filled + '件の空欄を補完しました。';
    return out;
  },
  importFull: function (n) { return '収まらなかった項目: ' + n + ' - リストは最大5000件までです。'; },
  importNone: 'ファイルに単語が見つかりません。拡張機能でエクスポートした CSV かバックアップファイルが必要です。',
  importFail: 'ファイルを読み込めませんでした: ',
  emptyImport: ['古いバージョンや別のパソコンから単語を移しますか?', 'ファイルから読み込む'],
  tipToday: '今日',
  rareLine: function (n) { return n ? 'これまでに出会った珍しい単語: ' + n + '。「カードに追加」でリストに入ります。' : ''; },
  rareEmpty: 'まだありません。拡張機能のポップアップで「珍しい単語」をオンにすると、英語字幕の珍しい単語がここに集まります。',
  rareTh: ['単語', '訳', '回数', '初出', '字幕'],
  rareAdd: 'カードに追加',
  rareHave: 'リストにあります',
  rareAdded: function (w) { return '追加しました: ' + w; },
  modeCards: 'フラッシュカード',
  modeQuiz: 'クイズ',
  quizFew: 'クイズには訳が異なる単語が4つ以上必要です - 今は通常のカードを表示します。',
  quizAskTr: '訳を選んでください',
  quizAskWord: '単語を選んでください',
  quizProgress: function (n, total, first) { return n + ' / ' + total + '問目 · 1回目で正解: ' + first; },
  quizRight: '正解',
  quizWrong: function (answer) { return '不正解。答え: ' + answer; },
  quizLater: 'この問題はラウンドの最後にもう一度出ます。',
  quizNext: '次へ',
  quizKeys: '1-4 - 回答、Enter - 次へ',
  quizDone: 'ラウンド終了',
  quizResult: function (c, n) { return '1回目で正解: ' + n + '問中' + c + '問 (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: '新しいラウンド',
  tipSaved: function (n) { return n ? '保存: ' + n : '保存なし'; },
  tipRev: function (n) { return n ? '復習: ' + n : '復習なし'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push('単語' + w);
    if (p) parts.push('フレーズ' + p);
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'リストに残り: ' + text; },
  tipCorrect: function (c, n) { return '正解: ' + n + '問中' + c + '問 (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'ほか' + n + '件'; },
  csvHead: ['単語またはフレーズ', '訳', '例文', '例文の訳', '出典', '日付', '種類']
};

var S_KO = {
  title: 'Subtitle Translator - 학습',
  tabs: ['카드', '목록', '희귀 단어', '통계', '가져오기 및 내보내기'],
  dir: '번역을 먼저 표시',
  countAll: function (n) { return '저장됨: ' + n; },
  dueNow: function (n) { return n ? '복습할 카드: ' + n : '오늘 복습할 카드 없음'; },
  show: '보기',
  grades: ['잊음', '어려움', '보통', '쉬움'],
  gradeHint: ['10분 후 다시', '곧', '일정대로', '훨씬 나중에'],
  emptyTitle: '아직 복습할 카드가 없습니다',
  emptyBody: '자막의 단어를 클릭하면 여기에 모입니다. 새 카드는 바로 나타나고, 복습한 카드는 일정에 맞춰 다시 나옵니다.',
  doneTitle: '오늘 할 일을 모두 마쳤습니다',
  doneBody: function (when) { return '다음 카드는 ' + when + '에 복습합니다. “모두 연습” 버튼으로 아무 단어나 계속 연습할 수 있습니다.'; },
  drill: '모두 연습',
  noTranslation: '(번역 없음)',
  search: '단어, 번역, 자막 검색',
  filters: [['all', '전체'], ['word', '단어만'], ['phrase', '구문만'], ['due', '복습 예정'], ['new', '새 카드']],
  sorts: [['new', '최신순'], ['old', '오래된 순'], ['az', '가나다순'], ['due', '복습일순']],
  thWord: '단어 또는 구문', thTr: '번역', thSrc: '출처', thDue: '복습',
  nothing: '결과 없음',
  titleSay: '읽기', titleDel: '목록에서 삭제',
  undoDelete: '실행 취소',
  deleted: function (w) { return '삭제됨: ' + w; },
  never: '새 카드',
  today: '오늘',
  inDays: function (n) { return n + '일 후'; },
  agoDays: function (n) { return n + '일 전'; },
  statWords: function (n) { return '단어'; },
  statPhrases: function (n) { return '구문'; },
  statDue: '복습 예정', statLearned: '암기 완료',
  learnedHint: '연속으로 네 번 맞히면 암기 완료로 계산됩니다',
  chartAdded: '최근 14일간 저장',
  chartRev: '최근 14일간 복습',
  sources: '단어를 가져온 곳',
  noStats: '아직 데이터가 없습니다 - 첫 단어를 저장하면 표시됩니다.',
  expCsv: ['CSV', '일반 텍스트 파일입니다. Excel과 Google 스프레드시트에서 열리며 어디서든 가져올 수 있습니다.', 'CSV 다운로드'],
  expXlsx: ['Excel (.xlsx)', '진짜 스프레드시트: 굵은 고정 머리글, 필터, 알맞은 열 너비.', 'XLSX 다운로드'],
  expAnki: ['Anki', 'Anki로 가져올 파일: 단어, 번역, 예문과 그 번역.', 'Anki용 다운로드'],
  expPdf: ['인쇄 및 PDF', '깔끔한 A4 표입니다. 인쇄 창에서 “PDF로 저장”을 선택하세요.', '인쇄 보기 열기'],
  expBackup: ['Chrome 계정에 백업', '목록이 동기화되는 브라우저 저장소에 들어가며, 같은 계정으로 로그인한 다른 컴퓨터에 표시됩니다.', '백업 저장'],
  expRestore: ['백업에서 복원', '현재 목록을 백업 내용으로 바꿉니다.', '복원'],
  backupOk: function (n, when) { return '백업을 저장했습니다: 항목 ' + n + '개, ' + when + '.'; },
  backupNone: '아직 백업이 없습니다.',
  backupFound: function (n, when) { return '백업에 ' + when + ' 항목 ' + n + '개가 있습니다.'; },
  backupBig: '목록이 Chrome 동기화 용량(약 100KB)을 초과합니다. 대신 백업 파일을 다운로드하세요. 용량 제한이 없습니다.',
  backupFail: '백업을 저장하지 못했습니다: ',
  expFail: 'XLSX를 만들지 못했습니다: ',
  restoreAsk: '현재 목록을 백업으로 바꿀까요? 현재 항목은 삭제됩니다.',
  restoreOk: function (n) { return '복원된 항목: ' + n; },
  exportEmpty: '목록이 비어 있습니다 - 먼저 자막에서 단어를 몇 개 저장하세요.',
  printTitle: '자막에서 저장한 내 단어',
  printSub: function (n, d) { return '항목 ' + n + '개 · 내보낸 날짜 ' + d; },
  pWord: '단어 또는 구문', pTr: '번역', pSent: '자막', pSrc: '출처',
  grpOut: '내보내기',
  grpKeep: '백업 및 이전',
  expFile: ['백업 파일', '단어, 구문, 자막, 카드 진행 상황까지 파일 하나에 담습니다. 용량 제한이 없고, 컴퓨터와 확장 프로그램 버전 간에 옮길 수 있습니다.', '백업 다운로드'],
  expImport: ['단어 불러오기', '백업 파일 또는 확장 프로그램이 내보낸 CSV에서 불러옵니다. 새 항목은 목록에 추가되고 중복 항목은 건너뜁니다.', '파일 선택…'],
  fileOk: function (n) { return '백업을 다운로드했습니다: 항목 ' + n + '개.'; },
  importOk: function (added, skipped, filled) {
    var out = '추가됨: ' + added + '.';
    if (skipped) out += ' 이미 목록에 있음: ' + skipped + '.';
    if (filled) out += ' 그중 ' + filled + '개의 빈 필드를 채웠습니다.';
    return out;
  },
  importFull: function (n) { return '들어가지 않음: ' + n + ' - 목록에는 최대 5000개 항목을 담을 수 있습니다.'; },
  importNone: '파일에서 단어를 찾지 못했습니다. 확장 프로그램이 내보낸 CSV 또는 백업 파일이 필요합니다.',
  importFail: '파일을 읽지 못했습니다: ',
  emptyImport: ['이전 버전이나 다른 컴퓨터에서 단어를 옮기시나요?', '파일에서 불러오기'],
  tipToday: '오늘',
  rareLine: function (n) { return n ? '지금까지 만난 희귀 단어: ' + n + '개. “카드에 추가”를 누르면 단어가 목록에 들어갑니다.' : ''; },
  rareEmpty: '아직 아무것도 없습니다. 확장 프로그램 팝업에서 “희귀 단어”를 켜면 영어 자막의 희귀 단어가 여기에 모입니다.',
  rareTh: ['단어', '번역', '횟수', '처음 본 날', '자막'],
  rareAdd: '카드에 추가',
  rareHave: '목록에 있음',
  rareAdded: function (w) { return '추가됨: ' + w; },
  modeCards: '플래시카드',
  modeQuiz: '퀴즈',
  quizFew: '퀴즈에는 번역이 서로 다른 단어가 4개 이상 필요합니다 - 지금은 일반 카드를 표시합니다.',
  quizAskTr: '번역을 고르세요',
  quizAskWord: '단어를 고르세요',
  quizProgress: function (n, total, first) { return total + '문제 중 ' + n + '번 · 한 번에 정답: ' + first; },
  quizRight: '정답',
  quizWrong: function (answer) { return '오답. 정답: ' + answer; },
  quizLater: '이 문제는 라운드 끝에 다시 나옵니다.',
  quizNext: '다음',
  quizKeys: '1-4 - 답 선택, Enter - 다음',
  quizDone: '라운드 완료',
  quizResult: function (c, n) { return '한 번에 정답: ' + n + '개 중 ' + c + '개 (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: '새 라운드',
  tipSaved: function (n) { return n ? '저장됨: ' + n : '저장 없음'; },
  tipRev: function (n) { return n ? '복습: ' + n : '복습 없음'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push('단어 ' + w + '개');
    if (p) parts.push('구문 ' + p + '개');
    return parts.join(' · ');
  },
  tipLeft: function (text) { return '목록에 남음: ' + text; },
  tipCorrect: function (c, n) { return '정답: ' + n + '개 중 ' + c + '개 (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return '외 ' + n + '개'; },
  csvHead: ['단어 또는 구문', '번역', '문장', '문장 번역', '출처', '날짜', '유형']
};

var S_ID = {
  title: 'Subtitle Translator - belajar',
  tabs: ['Kartu', 'Daftar', 'Kata langka', 'Statistik', 'Impor & ekspor'],
  dir: 'Tampilkan terjemahan dulu',
  countAll: function (n) { return 'tersimpan: ' + n; },
  dueNow: function (n) { return n ? 'Jatuh tempo: ' + n : 'Tidak ada yang jatuh tempo hari ini'; },
  show: 'Tampilkan',
  grades: ['Lupa', 'Sulit', 'Bagus', 'Mudah'],
  gradeHint: ['lagi dalam 10 menit', 'segera', 'sesuai jadwal', 'jauh lebih lama'],
  emptyTitle: 'Belum ada yang diulang',
  emptyBody: 'Klik kata di subtitel dan kata itu muncul di sini. Kartu baru langsung tampil; kartu yang sudah diulang kembali sesuai jadwal.',
  doneTitle: 'Selesai untuk hari ini',
  doneBody: function (when) { return 'Kartu berikutnya jatuh tempo ' + when + '. Kamu tetap bisa melatih kata apa pun: tekan “Latih semuanya”.'; },
  drill: 'Latih semuanya',
  noTranslation: '(tanpa terjemahan)',
  search: 'cari kata, terjemahan, dan baris',
  filters: [['all', 'semua'], ['word', 'hanya kata'], ['phrase', 'hanya frasa'], ['due', 'jatuh tempo'], ['new', 'baru']],
  sorts: [['new', 'terbaru dulu'], ['old', 'terlama dulu'], ['az', 'abjad'], ['due', 'menurut jatuh tempo']],
  thWord: 'Kata atau frasa', thTr: 'Terjemahan', thSrc: 'Sumber', thDue: 'Ulasan',
  nothing: 'Tidak ditemukan',
  titleSay: 'Ucapkan', titleDel: 'Hapus dari daftar',
  undoDelete: 'Batalkan',
  deleted: function (w) { return 'Dihapus: ' + w; },
  never: 'baru',
  today: 'hari ini',
  inDays: function (n) { return n + ' hari lagi'; },
  agoDays: function (n) { return n + ' hari lalu'; },
  statWords: function (n) { return 'kata'; },
  statPhrases: function (n) { return 'frasa'; },
  statDue: 'jatuh tempo', statLearned: 'dikuasai',
  learnedHint: 'kartu dianggap dikuasai setelah empat jawaban benar berturut-turut',
  chartAdded: 'Disimpan dalam 14 hari terakhir',
  chartRev: 'Diulang dalam 14 hari terakhir',
  sources: 'Asal kata-kata',
  noStats: 'Belum ada data - muncul setelah kamu menyimpan kata pertama.',
  expCsv: ['CSV', 'File teks biasa. Bisa dibuka di Excel dan Google Sheets, bisa diimpor di mana saja.', 'Unduh CSV'],
  expXlsx: ['Excel (.xlsx)', 'Spreadsheet sungguhan: header tebal yang dibekukan, filter, dan lebar kolom yang pas.', 'Unduh XLSX'],
  expAnki: ['Anki', 'File untuk diimpor ke Anki: kata, terjemahan, baris contoh, dan terjemahannya.', 'Unduh untuk Anki'],
  expPdf: ['Cetak dan PDF', 'Tabel A4 yang rapi. Di dialog cetak pilih “Simpan sebagai PDF”.', 'Buka tampilan cetak'],
  expBackup: ['Cadangan ke akun Chrome', 'Daftar masuk ke penyimpanan browser yang disinkronkan dan muncul di komputer lain yang masuk ke akun yang sama.', 'Simpan cadangan'],
  expRestore: ['Pulihkan dari cadangan', 'Mengganti daftar saat ini dengan isi cadangan.', 'Pulihkan'],
  backupOk: function (n, when) { return 'Cadangan disimpan: ' + n + ' entri, ' + when + '.'; },
  backupNone: 'Belum ada cadangan.',
  backupFound: function (n, when) { return 'Cadangan berisi ' + n + ' entri dari ' + when + '.'; },
  backupBig: 'Daftar tidak muat di sinkronisasi Chrome - batasnya sekitar 100 KB. Unduh file cadangan saja: tanpa batas.',
  backupFail: 'Tidak bisa menyimpan cadangan: ',
  expFail: 'Tidak bisa membuat XLSX: ',
  restoreAsk: 'Ganti daftar saat ini dengan cadangan? Entri saat ini akan dihapus.',
  restoreOk: function (n) { return 'Entri dipulihkan: ' + n; },
  exportEmpty: 'Daftar kosong - simpan beberapa kata dari subtitel dulu.',
  printTitle: 'Kata-kataku dari subtitel',
  printSub: function (n, d) { return n + ' entri · diekspor ' + d; },
  pWord: 'Kata atau frasa', pTr: 'Terjemahan', pSent: 'Baris', pSrc: 'Sumber',
  grpOut: 'Ekspor',
  grpKeep: 'Cadangan dan transfer',
  expFile: ['File cadangan', 'Semuanya dalam satu file: kata, frasa, baris, dan kemajuan kartu. Tanpa batas ukuran; file bisa dipindah antar komputer dan versi ekstensi.', 'Unduh cadangan'],
  expImport: ['Muat kata', 'Dari file cadangan atau CSV hasil ekspor ekstensi. Entri baru ditambahkan ke daftar, yang sama dilewati.', 'Pilih file…'],
  fileOk: function (n) { return 'Cadangan diunduh: ' + n + ' entri.'; },
  importOk: function (added, skipped, filled) {
    var out = 'Ditambahkan: ' + added + '.';
    if (skipped) out += ' Sudah ada di daftar: ' + skipped + '.';
    if (filled) out += ' Kolom kosong diisi untuk ' + filled + ' di antaranya.';
    return out;
  },
  importFull: function (n) { return 'Tidak muat: ' + n + ' - daftar maksimal 5000 entri.'; },
  importNone: 'Tidak ada kata di file. Butuh CSV hasil ekspor ekstensi atau file cadangan.',
  importFail: 'Tidak bisa membaca file: ',
  emptyImport: ['Memindahkan kata dari versi lama atau komputer lain?', 'Muat dari file'],
  tipToday: 'Hari ini',
  rareLine: function (n) { return n ? 'Kata langka yang ditemui: ' + n + '. “Tambah ke kartu” memasukkan kata ke daftarmu.' : ''; },
  rareEmpty: 'Belum ada di sini. Aktifkan “Kata langka” di popup ekstensi dan kata langka dari subtitel bahasa Inggris akan terkumpul di sini.',
  rareTh: ['Kata', 'Terjemahan', 'Kali', 'Pertama terlihat', 'Baris'],
  rareAdd: 'Tambah ke kartu',
  rareHave: 'ada di daftar',
  rareAdded: function (w) { return 'Ditambahkan: ' + w; },
  modeCards: 'Kartu hafalan',
  modeQuiz: 'Kuis',
  quizFew: 'Kuis butuh minimal 4 kata dengan terjemahan berbeda - sementara tampil kartu biasa.',
  quizAskTr: 'Pilih terjemahannya',
  quizAskWord: 'Pilih katanya',
  quizProgress: function (n, total, first) { return 'Pertanyaan ' + n + ' dari ' + total + ' · benar di percobaan pertama: ' + first; },
  quizRight: 'Benar',
  quizWrong: function (answer) { return 'Salah. Jawabannya: ' + answer; },
  quizLater: 'Yang ini muncul lagi di akhir ronde.',
  quizNext: 'Lanjut',
  quizKeys: '1-4 - jawab, Enter - lanjut',
  quizDone: 'Ronde selesai',
  quizResult: function (c, n) { return 'Benar di percobaan pertama: ' + c + ' dari ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  quizNew: 'Ronde baru',
  tipSaved: function (n) { return n ? 'Disimpan: ' + n : 'Tidak ada yang disimpan'; },
  tipRev: function (n) { return n ? 'Diulang: ' + n : 'Tidak ada ulasan'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' kata');
    if (p) parts.push(p + ' frasa');
    return parts.join(' · ');
  },
  tipLeft: function (text) { return 'Masih di daftar: ' + text; },
  tipCorrect: function (c, n) { return 'Benar: ' + c + ' dari ' + n + ' (' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return 'dan ' + n + ' lagi'; },
  csvHead: ['Kata atau frasa', 'Terjemahan', 'Kalimat', 'Terjemahan kalimat', 'Sumber', 'Tanggal', 'Jenis']
};

var S_ZH_CN = {
  title: 'Subtitle Translator - 学习',
  tabs: ['卡片', '列表', '生僻词', '统计', '导入与导出'],
  dir: '先显示翻译',
  countAll: function (n) { return '已保存:' + n; },
  dueNow: function (n) { return n ? '待复习:' + n : '今天没有待复习'; },
  show: '显示答案',
  grades: ['忘记', '困难', '良好', '简单'],
  gradeHint: ['10 分钟后再次出现', '很快', '按计划', '很久以后'],
  emptyTitle: '暂无可复习的内容',
  emptyBody: '在字幕中点击单词,它们就会出现在这里。新卡片会立即显示,复习过的会按计划再次出现。',
  doneTitle: '今天的任务已完成',
  doneBody: function (when) { return '下一张卡片将在' + when + '到期。你仍可练习任意单词:点击“全部练习”。'; },
  drill: '全部练习',
  noTranslation: '(无翻译)',
  search: '搜索单词、翻译和句子',
  filters: [['all', '全部'], ['word', '仅单词'], ['phrase', '仅短语'], ['due', '待复习'], ['new', '新的']],
  sorts: [['new', '最新优先'], ['old', '最早优先'], ['az', '按字母顺序'], ['due', '按到期时间']],
  thWord: '单词或短语', thTr: '翻译', thSrc: '来源', thDue: '复习',
  nothing: '未找到结果',
  titleSay: '朗读', titleDel: '从列表中移除',
  undoDelete: '撤销',
  deleted: function (w) { return '已移除:' + w; },
  never: '新',
  today: '今天',
  inDays: function (n) { return n + ' 天后'; },
  agoDays: function (n) { return n + ' 天前'; },
  statWords: function (n) { return '个单词'; },
  statPhrases: function (n) { return '个短语'; },
  statDue: '待复习', statLearned: '已掌握',
  learnedHint: '连续答对四次的卡片计为已掌握',
  chartAdded: '最近 14 天保存',
  chartRev: '最近 14 天复习',
  sources: '单词来源',
  noStats: '暂无数据 - 保存第一批单词后就会显示。',
  expCsv: ['CSV', '纯文本文件。可用 Excel 和 Google Sheets 打开,可导入任何地方。', '下载 CSV'],
  expXlsx: ['Excel (.xlsx)', '真正的电子表格:粗体冻结表头、筛选和合适的列宽。', '下载 XLSX'],
  expAnki: ['Anki', '可导入 Anki 的文件:单词、翻译、例句及其翻译。', '下载 Anki 文件'],
  expPdf: ['打印与 PDF', '整洁的 A4 表格。在打印对话框中选择“另存为 PDF”。', '打开打印视图'],
  expBackup: ['备份到 Chrome 账号', '列表会存入同步的浏览器存储,并出现在登录同一账号的其他电脑上。', '保存备份'],
  expRestore: ['从备份恢复', '用备份中的内容替换当前列表。', '恢复'],
  backupOk: function (n, when) { return '备份已保存:' + n + ' 条,' + when + '。'; },
  backupNone: '暂无备份。',
  backupFound: function (n, when) { return '备份包含 ' + n + ' 条,时间:' + when + '。'; },
  backupBig: '列表超出 Chrome 同步的容量上限(约 100 KB)。请改为下载备份文件,它没有大小限制。',
  backupFail: '无法保存备份:',
  expFail: '无法生成 XLSX:',
  restoreAsk: '用备份替换当前列表?当前条目将被删除。',
  restoreOk: function (n) { return '已恢复条目:' + n; },
  exportEmpty: '列表为空 - 请先从字幕中保存几个单词。',
  printTitle: '我从字幕中学的单词',
  printSub: function (n, d) { return n + ' 条 · 导出于 ' + d; },
  pWord: '单词或短语', pTr: '翻译', pSent: '句子', pSrc: '来源',
  grpOut: '导出',
  grpKeep: '备份与迁移',
  expFile: ['备份文件', '所有内容集中在一个文件里:单词、短语、句子和卡片进度。没有大小限制;文件可在不同电脑和扩展版本之间迁移。', '下载备份'],
  expImport: ['导入单词', '来自备份文件或扩展导出的 CSV。新条目会加入列表,重复的会被跳过。', '选择文件…'],
  fileOk: function (n) { return '备份已下载:' + n + ' 条。'; },
  importOk: function (added, skipped, filled) {
    var out = '已添加:' + added + '。';
    if (skipped) out += ' 列表中已有:' + skipped + '。';
    if (filled) out += ' 其中 ' + filled + ' 条补全了空白字段。';
    return out;
  },
  importFull: function (n) { return '放不下:' + n + ' - 列表最多容纳 5000 条。'; },
  importNone: '文件中没有找到单词。需要使用扩展导出的 CSV 或备份文件。',
  importFail: '无法读取文件:',
  emptyImport: ['要从旧版本或其他电脑迁移单词吗?', '从文件导入'],
  tipToday: '今天',
  rareLine: function (n) { return n ? '目前遇到的生僻词:' + n + '。点击“加入卡片”可将单词放入你的列表。' : ''; },
  rareEmpty: '这里还没有内容。在扩展弹窗中开启“生僻词”,英语字幕中的生僻词就会收集到这里。',
  rareTh: ['单词', '翻译', '次数', '首次出现', '句子'],
  rareAdd: '加入卡片',
  rareHave: '已在列表中',
  rareAdded: function (w) { return '已添加:' + w; },
  modeCards: '闪卡',
  modeQuiz: '测验',
  quizFew: '测验至少需要 4 个翻译各不相同的单词 - 目前先显示普通卡片。',
  quizAskTr: '选择翻译',
  quizAskWord: '选择单词',
  quizProgress: function (n, total, first) { return '第 ' + n + ' 题,共 ' + total + ' 题 · 一次答对:' + first; },
  quizRight: '正确',
  quizWrong: function (answer) { return '错误。答案是:' + answer; },
  quizLater: '这一题会在本轮结束时再出现。',
  quizNext: '下一题',
  quizKeys: '1-4 - 作答,Enter - 下一题',
  quizDone: '本轮完成',
  quizResult: function (c, n) { return '一次答对:' + c + ' / ' + n + '(' + Math.round(c * 100 / n) + '%)'; },
  quizNew: '新一轮',
  tipSaved: function (n) { return n ? '已保存:' + n : '没有保存'; },
  tipRev: function (n) { return n ? '已复习:' + n : '没有复习'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' 个单词');
    if (p) parts.push(p + ' 个短语');
    return parts.join(' · ');
  },
  tipLeft: function (text) { return '仍在列表中:' + text; },
  tipCorrect: function (c, n) { return '正确:' + c + ' / ' + n + '(' + Math.round(c * 100 / n) + '%)'; },
  tipMore: function (n) { return '另有 ' + n + ' 个'; },
  csvHead: ['单词或短语', '翻译', '句子', '句子翻译', '来源', '日期', '类型']
};

var S_ZH_TW = {
  title: 'Subtitle Translator - 學習',
  tabs: ['字卡', '清單', '罕見單字', '統計', '匯入與匯出'],
  dir: '先顯示翻譯',
  countAll: function (n) { return '已儲存：' + n; },
  dueNow: function (n) { return n ? '待複習：' + n : '今天沒有待複習項目'; },
  show: '顯示',
  grades: ['忘記了', '困難', '良好', '簡單'],
  gradeHint: ['10 分鐘後再出現', '很快', '依進度', '很久以後'],
  emptyTitle: '尚無可複習的內容',
  emptyBody: '在字幕中點擊單字，它們就會出現在這裡。新卡片會立即出現；已複習的卡片會依進度再次出現。',
  doneTitle: '今天都完成了',
  doneBody: function (when) { return '下一張卡片將於' + when + '到期。你仍可練習任何單字：按「全部練習」。'; },
  drill: '全部練習',
  noTranslation: '（沒有翻譯）',
  search: '搜尋單字、翻譯和句子',
  filters: [['all', '全部'], ['word', '僅單字'], ['phrase', '僅片語'], ['due', '待複習'], ['new', '新增']],
  sorts: [['new', '最新優先'], ['old', '最舊優先'], ['az', '依字母排序'], ['due', '依到期日']],
  thWord: '單字或片語', thTr: '翻譯', thSrc: '來源', thDue: '複習',
  nothing: '找不到結果',
  titleSay: '朗讀', titleDel: '從清單移除',
  undoDelete: '復原',
  deleted: function (w) { return '已移除：' + w; },
  never: '新增',
  today: '今天',
  inDays: function (n) { return n + ' 天後'; },
  agoDays: function (n) { return n + ' 天前'; },
  statWords: function (n) { return '個單字'; },
  statPhrases: function (n) { return '個片語'; },
  statDue: '待複習', statLearned: '已學會',
  learnedHint: '連續答對四次的卡片即視為已學會',
  chartAdded: '近 14 天儲存數',
  chartRev: '近 14 天複習數',
  sources: '單字來源',
  noStats: '尚無資料 - 儲存第一批單字後就會顯示。',
  expCsv: ['CSV', '純文字檔案。可用 Excel 和 Google 試算表開啟，各處都能匯入。', '下載 CSV'],
  expXlsx: ['Excel (.xlsx)', '真正的試算表：粗體凍結標題列、篩選器和適當的欄寬。', '下載 XLSX'],
  expAnki: ['Anki', '可匯入 Anki 的檔案：單字、翻譯、例句及其翻譯。', '下載 Anki 檔案'],
  expPdf: ['列印與 PDF', '簡潔的 A4 表格。在列印對話方塊選擇「另存為 PDF」。', '開啟列印檢視'],
  expBackup: ['備份到你的 Chrome 帳戶', '清單會存入同步的瀏覽器儲存空間，並出現在其他登入同一帳戶的電腦上。', '儲存備份'],
  expRestore: ['從備份還原', '以備份中的內容取代目前的清單。', '還原'],
  backupOk: function (n, when) { return '備份已儲存：' + n + ' 筆，' + when + '。'; },
  backupNone: '尚無備份。',
  backupFound: function (n, when) { return '備份包含 ' + n + ' 筆，時間為' + when + '。'; },
  backupBig: '清單超過 Chrome 同步的容量上限（約 100 KB）。請改為下載備份檔案：檔案沒有大小限制。',
  backupFail: '無法儲存備份：',
  expFail: '無法建立 XLSX：',
  restoreAsk: '要以備份取代目前的清單嗎？目前的項目將會被移除。',
  restoreOk: function (n) { return '已還原項目：' + n; },
  exportEmpty: '清單是空的 - 請先從字幕儲存一些單字。',
  printTitle: '我從字幕學到的單字',
  printSub: function (n, d) { return n + ' 筆 · 匯出於 ' + d; },
  pWord: '單字或片語', pTr: '翻譯', pSent: '句子', pSrc: '來源',
  grpOut: '匯出',
  grpKeep: '備份與轉移',
  expFile: ['備份檔案', '所有內容集中在一個檔案：單字、片語、句子和卡片進度。沒有大小限制；檔案可在不同電腦與擴充功能版本之間移轉。', '下載備份'],
  expImport: ['載入單字', '來自備份檔案或擴充功能匯出的 CSV。新項目會加入清單，重複的會略過。', '選擇檔案…'],
  fileOk: function (n) { return '備份已下載：' + n + ' 筆。'; },
  importOk: function (added, skipped, filled) {
    var out = '已新增：' + added + '。';
    if (skipped) out += ' 清單中已有：' + skipped + '。';
    if (filled) out += ' 其中 ' + filled + ' 筆已補齊空白欄位。';
    return out;
  },
  importFull: function (n) { return '放不下：' + n + ' - 清單最多容納 5000 筆。'; },
  importNone: '檔案中找不到單字。需要擴充功能匯出的 CSV 或備份檔案。',
  importFail: '無法讀取檔案：',
  emptyImport: ['要從舊版本或其他電腦轉移單字嗎？', '從檔案載入'],
  tipToday: '今天',
  rareLine: function (n) { return n ? '目前遇到的罕見單字：' + n + '。「加入卡片」會將單字放進你的清單。' : ''; },
  rareEmpty: '這裡還沒有內容。請在擴充功能彈出視窗開啟「罕見單字」，英文字幕中的罕見單字就會收集到這裡。',
  rareTh: ['單字', '翻譯', '次數', '首次出現', '句子'],
  rareAdd: '加入卡片',
  rareHave: '已在清單中',
  rareAdded: function (w) { return '已新增：' + w; },
  modeCards: '字卡',
  modeQuiz: '測驗',
  quizFew: '測驗至少需要 4 個翻譯不同的單字 - 目前先顯示一般卡片。',
  quizAskTr: '選出正確翻譯',
  quizAskWord: '選出正確單字',
  quizProgress: function (n, total, first) { return '第 ' + n + ' / ' + total + ' 題 · 第一次就答對：' + first; },
  quizRight: '答對了',
  quizWrong: function (answer) { return '答錯了。答案是：' + answer; },
  quizLater: '這題會在本輪結束時再出現。',
  quizNext: '下一題',
  quizKeys: '1-4 - 作答，Enter - 下一題',
  quizDone: '本輪完成',
  quizResult: function (c, n) { return '第一次就答對：' + c + ' / ' + n + '（' + Math.round(c * 100 / n) + '%）'; },
  quizNew: '新一輪',
  tipSaved: function (n) { return n ? '已儲存：' + n : '未儲存'; },
  tipRev: function (n) { return n ? '已複習：' + n : '未複習'; },
  tipSplit: function (w, p) {
    var parts = [];
    if (w) parts.push(w + ' 個單字');
    if (p) parts.push(p + ' 個片語');
    return parts.join(' · ');
  },
  tipLeft: function (text) { return '仍在清單中：' + text; },
  tipCorrect: function (c, n) { return '答對：' + c + ' / ' + n + '（' + Math.round(c * 100 / n) + '%）'; },
  tipMore: function (n) { return '還有 ' + n + ' 個'; },
  csvHead: ['單字或片語', '翻譯', '句子', '句子翻譯', '來源', '日期', '類型']
};

var S_ALL = { en: S_EN, ru: S_RU, uk: S_UK, es: S_ES, de: S_DE, pt: S_PT, pl: S_PL, cs: S_CS, fr: S_FR, it: S_IT, tr: S_TR, ja: S_JA, ko: S_KO, id: S_ID, 'zh-CN': S_ZH_CN, 'zh-TW': S_ZH_TW };
var S = S_ALL[LANG] || S_EN;
if (SubtitleKeymap.isEdge) SubtitleKeymap.edgeDict(S, LANG);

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

function plural(n, one, few, many) {
  var d = n % 10, h = n % 100;
  if (d === 1 && h !== 11) return one;
  if (d >= 2 && d <= 4 && (h < 12 || h > 14)) return few;
  return many;
}

function $(id) { return document.getElementById(id); }

function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); }

function el(tag, cls, text) {
  var node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

/* ======================= data ======================= */

var words = [];
var settings = {};
var stats = {};
var rareMet = {};     // word -> { w, n, first, ctx, tr, src } - written by the video tab

// Word plus type: an entry has no other identity, and two identical words
// cannot end up in the list - saving checks the same thing.
function cardKey(entry) {
  if (!entry) return '';
  return (entry.type === 'phrase' ? 'p:' : 'w:') + String(entry.word || '');
}

// After words is replaced, current must point into the new array: the old object is
// orphaned, and a grade on it would not be saved anywhere.
function relinkCurrent() {
  if (!current) return;
  var key = cardKey(current);
  for (var i = 0; i < words.length; i++) {
    if (cardKey(words[i]) === key) { current = words[i]; return; }
  }
  current = null;   // the entry was deleted in another tab
}


// The theme is picked in the popup and stored with the other settings, so
// it arrives here through the same storage. The page header already set it from the localStorage
// mirror - here we only correct it if the mirror lagged, and keep
// the mirror in line with the truth.
function applyTheme(value) {
  var root = document.documentElement;
  if (value === 'light' || value === 'dark') root.setAttribute('data-theme', value);
  else root.removeAttribute('data-theme');
  try {
    if (value === 'light' || value === 'dark') localStorage.setItem('subtitle-translator:theme', value);
    else localStorage.removeItem('subtitle-translator:theme');
  } catch (e) { /* private mode */ }
}

function load(done) {
  chrome.storage.local.get([WORDS_KEY, SETTINGS_KEY, STATS_KEY, RARE_KEY], function (items) {
    words = items[WORDS_KEY] || [];
    if (!Array.isArray(words)) words = [];
    settings = items[SETTINGS_KEY] || {};
    stats = items[STATS_KEY] || {};
    rareMet = (items[RARE_KEY] && items[RARE_KEY].words) || {};
    applyTheme(settings.theme);
    done();
  });
}

var pendingSelfWrites = 0;

function saveWords(done) {
  var patch = {};
  patch[WORDS_KEY] = words;
  pendingSelfWrites++;
  chrome.storage.local.set(patch, function () {
    pendingSelfWrites--;
    if (done) done();
  });
}

function bumpStat(field, by) {
  var day = dayKey(new Date());
  if (!stats[day]) stats[day] = {};
  stats[day][field] = (stats[day][field] || 0) + (by || 1);
  // Keep three months: nobody looks at the chart further back, and it takes space.
  var keys = Object.keys(stats).sort();
  while (keys.length > 92) delete stats[keys.shift()];
  var patch = {};
  patch[STATS_KEY] = stats;
  chrome.storage.local.set(patch);
}

function dayKey(d) {
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function pad2(n) { return (n < 10 ? '0' : '') + n; }

function keyOf(entry) {
  return (entry.type === 'phrase' ? 'p|' : 'w|') + String(entry.word || '').toLowerCase();
}

/* ======================= spaced repetition ======================= */
// Cut-down SM-2: the interval grows by a factor, a mistake resets it to zero.
// The full algorithm is not needed here - there are dozens of cards, not tens of thousands.

var DAY = 86400000;
var MIN_EASE = 1.3;

function due(entry) {
  return typeof entry.due === 'number' ? entry.due : 0;   // no due date - so it is new
}

function isNew(entry) { return typeof entry.due !== 'number'; }

function isDue(entry, now) { return due(entry) <= (now || Date.now()); }

function isLearned(entry) { return (entry.reps || 0) >= 4; }

// grade: 0 forgot, 1 hard, 2 good, 3 easy
function grade(entry, g) {
  var ease = typeof entry.ease === 'number' ? entry.ease : 2.5;
  var ivl = typeof entry.ivl === 'number' ? entry.ivl : 0;
  var reps = entry.reps || 0;

  if (g === 0) {
    entry.lapses = (entry.lapses || 0) + 1;
    entry.reps = 0;
    entry.ivl = 0;
    entry.ease = Math.max(MIN_EASE, ease - 0.2);
    entry.due = Date.now() + 10 * 60000;
    return;
  }

  if (g === 1) {
    entry.ease = Math.max(MIN_EASE, ease - 0.15);
    entry.ivl = ivl > 0 ? Math.max(1, ivl * 1.2) : 1;
  } else if (g === 2) {
    entry.ease = ease;
    entry.ivl = reps === 0 ? 1 : (reps === 1 ? 3 : ivl * ease);
  } else {
    entry.ease = Math.min(3.2, ease + 0.15);
    entry.ivl = reps === 0 ? 3 : ivl * ease * 1.25;
  }
  entry.ivl = Math.min(365, Math.round(entry.ivl * 10) / 10);
  entry.reps = reps + 1;
  entry.due = Date.now() + entry.ivl * DAY;
}

function dueLabel(entry) {
  if (isNew(entry)) return S.never;
  var diff = due(entry) - Date.now();
  var days = Math.round(diff / DAY);
  if (diff <= 0) return S.today;
  if (days <= 0) return S.today;
  return S.inDays(days);
}

/* ======================= tabs ======================= */

var TABS = ['cards', 'list', 'rare', 'stats', 'export'];

function showTab(name) {
  // The undo slot lives only inside a tab: leaving the list forgets the deleted entry.
  lastDeleted = null;
  for (var i = 0; i < TABS.length; i++) {
    var on = TABS[i] === name;
    $('tab-' + TABS[i]).setAttribute('aria-selected', on ? 'true' : 'false');
    $('s-' + TABS[i]).hidden = !on;
  }
  hideChartTip();
  if (name === 'cards') renderCard();
  if (name === 'list') renderList();
  if (name === 'rare') renderRare();
  // The bars grow only when entering the tab. A live update from
  // a video tab (storage.onChanged below) redraws the chart silently.
  if (name === 'stats') { chartRise = true; renderStats(); chartRise = false; }
  if (name === 'export') renderExport();
  try { location.hash = name; } catch (e) { /* noop */ }
}

/* ======================= cards ======================= */

var current = null;
var revealed = false;
var drillMode = false;
// The queue runs out no more than once a day. renderCard also fires on a tab
// switch, on the direction checkbox and on a foreign write to storage, so
// the congratulation is tied to the moment of grading, not to an empty block appearing.
var finishedAt = 0;
// The chart grows as a gesture of entering the tab. A live update from a video tab
// redraws the chart silently: one number changed there, no chart appeared.
var chartRise = false;

function queue() {
  var now = Date.now();
  var out = [];
  for (var i = 0; i < words.length; i++) {
    if (drillMode || isDue(words[i], now)) out.push(words[i]);
  }
  // New mixed with old, but by due date: the most overdue first.
  out.sort(function (a, b) { return due(a) - due(b); });
  return out;
}

function nextCard() {
  var q = queue();
  current = q.length ? q[0] : null;
  revealed = false;
  renderCard();
}

function speak(text, lang) {
  try {
    var synth = window.speechSynthesis;
    if (!synth) return;
    synth.cancel();
    var u = new SpeechSynthesisUtterance(String(text || '').slice(0, 300));
    u.lang = lang || 'en';
    var rate = Number(settings.speechRate);
    u.rate = (rate > 0.4 && rate < 2.5) ? rate : 1;
    synth.speak(u);
  } catch (e) { /* there may be no voice */ }
}

function renderCard() {
  var host = $('card-host');
  clear(host);
  quizShown = false;
  paintStudyMode();

  // The four-option quiz takes distractors from your own list.
  // While it has fewer than four different translations, there is nothing to build a quiz from -
  // show normal cards and say why.
  if (studyMode === 'quiz') {
    if (quizPossible()) { renderQuiz(host); return; }
    if (words.length) host.appendChild(el('div', 'qnote', S.quizFew));
  }

  var q = queue();
  $('due-line').textContent = S.dueNow(q.length);

  if (!words.length) {
    var e1 = el('div', 'empty');
    e1.appendChild(el('h2', null, S.emptyTitle));
    e1.appendChild(el('div', null, S.emptyBody));
    // An empty list on a fresh install is exactly the moment when the user
    // has a CSV from the previous version at hand. The button leads to where it can be loaded.
    var move = el('div', 'move');
    move.appendChild(el('span', null, S.emptyImport[0]));
    var go = el('button', 'b', S.emptyImport[1]);
    go.addEventListener('click', function () { showTab('export'); });
    move.appendChild(go);
    e1.appendChild(move);
    host.appendChild(e1);
    $('btn-say').disabled = true;
    return;
  }

  if (!current || (!drillMode && !isDue(current))) {
    current = q.length ? q[0] : null;
    revealed = false;
  }

  if (!current) {
    var soonest = null;
    for (var i = 0; i < words.length; i++) {
      if (soonest === null || due(words[i]) < soonest) soonest = due(words[i]);
    }
    // Clear the stamp at once: renderCard fires once per completion, and
    // returning to the tab within the same half second is no longer a deserved congratulation.
    var fresh = Date.now() - finishedAt < 500;
    finishedAt = 0;
    var e2 = el('div', fresh ? 'empty in' : 'empty');
    e2.appendChild(el('h2', null, S.doneTitle));
    e2.appendChild(el('div', null, S.doneBody(soonest ? dueLabel({ due: soonest, reps: 1 }) : S.today)));
    var drill = el('button', 'b primary', S.drill);
    drill.style.marginTop = '16px';
    drill.addEventListener('click', function () { drillMode = true; nextCard(); });
    e2.appendChild(drill);
    host.appendChild(e2);
    $('btn-say').disabled = true;
    return;
  }

  $('btn-say').disabled = false;
  var flip = $('dir').checked;
  var front = flip ? (current.translation || S.noTranslation) : current.word;
  var back = flip ? current.word : (current.translation || S.noTranslation);

  // raised - the densest surface of the page: the card stands above everything.
  var card = el('div', 'surface raised card');
  card.appendChild(el('div', 'front', front));

  if (revealed) {
    card.appendChild(el('div', 'back', back));
    if (current.sentence) {
      var ctx = el('div', 'ctx');
      ctx.appendChild(el('b', null, current.sentence));
      if (current.sentenceTranslation) {
        ctx.appendChild(document.createElement('br'));
        ctx.appendChild(document.createTextNode(current.sentenceTranslation));
      }
      card.appendChild(ctx);
    }
    card.appendChild(el('div', 'meta',
      (current.source || '') + (current.date ? ' · ' + current.date : '')));

    var grades = el('div', 'grades');
    for (var g = 0; g < 4; g++) {
      (function (value) {
        var b = el('button', 'b g' + value, S.grades[value]);
        b.title = S.gradeHint[value];
        if (value === 2) b.className = 'b primary';
        b.addEventListener('click', function () { answer(value); });
        grades.appendChild(b);
      })(g);
    }
    card.appendChild(grades);
  } else {
    var show = el('button', 'b primary', S.show);
    show.addEventListener('click', function () { revealed = true; renderCard(); });
    var wrap = el('div', 'grades');
    wrap.appendChild(show);
    card.appendChild(wrap);
  }

  host.appendChild(card);
}

function answer(g) {
  if (!current) return;
  // Grade the entry from the current array, not the one current happens to
  // point to: only that one ends up in chrome.storage on save.
  relinkCurrent();
  if (!current) { nextCard(); return; }
  grade(current, g);
  bumpStat('reviewed');
  if (g >= 2) bumpStat('correct');
  saveWords();
  finishedAt = Date.now();
  nextCard();
}

/* ======================= quiz: four options ======================= */
// A word and four answers: one right, three are translations of your other words.
// The direction is the same as for cards: the "translation first" checkbox asks for the word
// by its translation. A mistake sends the word to the end of the round until answered right.
// The quiz does not touch the repetition schedule: picking from four is easier than recalling,
// and counting it as recalled would be dishonest. The answers do go into statistics.

var MODE_KEY = 'subtitle-translator:studyMode';
var QUIZ_ROUND = 10;
var studyMode = 'cards';
try { if (localStorage.getItem(MODE_KEY) === 'quiz') studyMode = 'quiz'; } catch (e) { /* private mode */ }
var quiz = null;
var quizShown = false;      // the screen shows the quiz itself, not the fallback cards

function setStudyMode(mode) {
  studyMode = mode === 'quiz' ? 'quiz' : 'cards';
  try { localStorage.setItem(MODE_KEY, studyMode); } catch (e) { /* noop */ }
  quiz = null;
  renderCard();
}

function paintStudyMode() {
  var cards = $('sm-cards');
  var test = $('sm-quiz');
  if (!cards || !test) return;
  cards.setAttribute('aria-selected', studyMode === 'cards' ? 'true' : 'false');
  test.setAttribute('aria-selected', studyMode === 'quiz' ? 'true' : 'false');
}

function quizReverse() { return !!$('dir').checked; }

function quizPrompt(entry, reverse) {
  return String((reverse ? entry.translation : entry.word) || '').trim();
}

function quizAnswer(entry, reverse) {
  return String((reverse ? entry.word : entry.translation) || '').trim();
}

// Entries with both a word and a translation qualify for the quiz.
function quizPool() {
  var out = [];
  for (var i = 0; i < words.length; i++) {
    var e = words[i];
    if (String(e.word || '').trim() && String(e.translation || '').trim()) out.push(e);
  }
  return out;
}

function quizPossible() {
  var pool = quizPool();
  var reverse = quizReverse();
  var seen = {};
  var n = 0;
  for (var i = 0; i < pool.length && n < 4; i++) {
    var k = quizAnswer(pool[i], reverse).toLowerCase();
    if (!seen[k]) { seen[k] = 1; n++; }
  }
  return n >= 4;
}

function shuffled(list) {
  var a = list.slice();
  for (var i = a.length - 1; i > 0; i--) {
    var j = Math.floor(Math.random() * (i + 1));
    var t = a[i]; a[i] = a[j]; a[j] = t;
  }
  return a;
}

// Round: first what is due, the rest shuffled.
function newQuizRound() {
  var pool = quizPool();
  var now = Date.now();
  var dueOnes = shuffled(pool.filter(function (e) { return isDue(e, now); }));
  var rest = shuffled(pool.filter(function (e) { return !isDue(e, now); }));
  var items = dueOnes.concat(rest).slice(0, QUIZ_ROUND);
  quiz = {
    reverse: quizReverse(),
    items: items,
    size: items.length,
    pos: 0,
    first: 0,          // right on the first try
    missed: {},        // words that were missed at least once
    options: [],
    correct: -1,
    choice: -1,
    answered: false,
    finished: false
  };
  prepareQuestion();
}

function prepareQuestion() {
  var entry = quiz.items[quiz.pos];
  var answer = quizAnswer(entry, quiz.reverse);
  var seen = {};
  seen[answer.toLowerCase()] = 1;
  var isPhrase = entry.type === 'phrase';
  var pool = quizPool();
  // Distractors of the same kind: a phrase among three single words is guessed
  // by length, not by meaning.
  var same = shuffled(pool.filter(function (e) { return e !== entry && (e.type === 'phrase') === isPhrase; }));
  var other = shuffled(pool.filter(function (e) { return e !== entry && (e.type === 'phrase') !== isPhrase; }));
  var options = [answer];
  var candidates = same.concat(other);
  for (var i = 0; i < candidates.length && options.length < 4; i++) {
    var text = quizAnswer(candidates[i], quiz.reverse);
    var k = text.toLowerCase();
    if (!text || seen[k]) continue;
    seen[k] = 1;
    options.push(text);
  }
  quiz.options = shuffled(options);
  quiz.correct = quiz.options.indexOf(answer);
  quiz.choice = -1;
  quiz.answered = false;
}

function pickOption(i) {
  if (!quiz || quiz.answered || quiz.finished || i < 0 || i >= quiz.options.length) return;
  var entry = quiz.items[quiz.pos];
  var key = keyOf(entry);
  quiz.answered = true;
  quiz.choice = i;
  var right = i === quiz.correct;
  if (right && !quiz.missed[key]) quiz.first++;
  if (!right) {
    quiz.missed[key] = 1;
    // A mistake is not let go: the word goes to the end of the round and is asked again.
    quiz.items.push(entry);
  }
  bumpStat('reviewed');
  if (right) bumpStat('correct');
  renderCard();
}

function nextQuestion() {
  if (!quiz || !quiz.answered) return;
  quiz.pos++;
  if (quiz.pos >= quiz.items.length) quiz.finished = true;
  else prepareQuestion();
  renderCard();
}

function renderQuiz(host) {
  if (!quiz || quiz.reverse !== quizReverse()) newQuizRound();
  quizShown = true;
  $('btn-say').disabled = quiz.finished;

  var card = el('div', 'surface raised card quiz');

  if (quiz.finished) {
    card.className = 'surface raised card quiz done';
    card.appendChild(el('h2', null, S.quizDone));
    card.appendChild(el('div', 'qscore', S.quizResult(quiz.first, quiz.size)));
    var again = el('button', 'b primary', S.quizNew);
    again.addEventListener('click', function () { newQuizRound(); renderCard(); });
    var back = el('button', 'b', S.modeCards);
    back.addEventListener('click', function () { setStudyMode('cards'); });
    var row = el('div', 'grades');
    row.appendChild(again);
    row.appendChild(back);
    card.appendChild(row);
    host.appendChild(card);
    return;
  }

  var entry = quiz.items[quiz.pos];
  card.appendChild(el('div', 'qprog', S.quizProgress(quiz.pos + 1, quiz.items.length, quiz.first)));
  card.appendChild(el('div', 'front', quizPrompt(entry, quiz.reverse)));
  card.appendChild(el('div', 'qask', quiz.reverse ? S.quizAskWord : S.quizAskTr));

  var list = el('div', 'options');
  quiz.options.forEach(function (text, i) {
    var b = el('button', 'b opt');
    b.type = 'button';
    b.setAttribute('data-n', String(i + 1));
    b.appendChild(el('span', 'n', String(i + 1)));
    b.appendChild(el('span', 'ot', text));
    if (quiz.answered) {
      b.disabled = true;
      if (i === quiz.correct) b.className = 'b opt right';
      else if (i === quiz.choice) b.className = 'b opt wrong';
    }
    b.addEventListener('click', function () { pickOption(i); });
    list.appendChild(b);
  });
  card.appendChild(list);

  if (quiz.answered) {
    var right = quiz.choice === quiz.correct;
    var res = el('div', right ? 'qres ok' : 'qres bad',
      right ? S.quizRight : S.quizWrong(quiz.options[quiz.correct]));
    card.appendChild(res);
    if (!right) card.appendChild(el('div', 'meta', S.quizLater));
    if (entry.sentence) {
      var ctx = el('div', 'ctx');
      ctx.appendChild(el('b', null, entry.sentence));
      if (entry.sentenceTranslation) {
        ctx.appendChild(document.createElement('br'));
        ctx.appendChild(document.createTextNode(entry.sentenceTranslation));
      }
      card.appendChild(ctx);
    }
    var next = el('button', 'b primary', S.quizNext);
    next.id = 'quiz-next';
    next.addEventListener('click', nextQuestion);
    var wrap = el('div', 'grades');
    wrap.appendChild(next);
    card.appendChild(wrap);
  }
  card.appendChild(el('div', 'meta qkeys', S.quizKeys));
  host.appendChild(card);
  if (quiz.answered) { var n = $('quiz-next'); if (n) n.focus(); }
}

// Quiz keyboard: 1-4 - answer, Enter or Space - next. true - the key press is ours.
function quizKey(e) {
  if (!quizShown || !quiz) return false;
  if (quiz.finished) {
    if (e.key === 'Enter') { e.preventDefault(); newQuizRound(); renderCard(); return true; }
    return false;
  }
  var n = '1234'.indexOf(e.key);
  if (!quiz.answered) {
    if (n !== -1 && n < quiz.options.length) { e.preventDefault(); pickOption(n); return true; }
    return false;
  }
  if (e.key === 'Enter' || e.code === 'Space' || e.key === ' ') {
    e.preventDefault();
    nextQuestion();
    return true;
  }
  return false;
}

/* ======================= rare words ======================= */
// The log is kept by the video tab while the "Rare words" option is on: words outside
// the 5000 most frequent English words, how many times they were met, when first and in which
// line. Here it can be browsed, and a word can be sent to the cards with one click.

function renderRare() {
  var host = $('rare-host');
  clear(host);
  var list = Object.keys(rareMet).map(function (k) { return rareMet[k]; })
    .filter(function (e) { return e && e.w; });
  list.sort(function (a, b) { return (b.n || 0) - (a.n || 0) || ((b.last || 0) - (a.last || 0)); });
  $('rare-line').textContent = S.rareLine(list.length);
  if (!list.length) {
    host.appendChild(el('div', 'empty', S.rareEmpty));
    return;
  }

  var saved = {};
  for (var i = 0; i < words.length; i++) saved[keyOf(words[i])] = 1;

  var table = el('table', 'list rare');
  var head = el('tr');
  S.rareTh.forEach(function (t) { head.appendChild(el('th', null, t)); });
  head.appendChild(el('th'));
  var thead = el('thead');
  thead.appendChild(head);
  table.appendChild(thead);
  var body = el('tbody');
  list.slice(0, 500).forEach(function (e) {
    var tr = el('tr');
    tr.setAttribute('data-word', e.w);
    tr.appendChild(el('td', 'w', e.w));
    tr.appendChild(el('td', 't', e.tr || ''));
    tr.appendChild(el('td', 'n', String(e.n || 0)));
    tr.appendChild(el('td', 's', e.first || ''));
    tr.appendChild(el('td', 'ctxs', e.ctx || ''));
    var act = el('td', 'act');
    if (saved[keyOf({ word: e.w, type: 'word' })]) {
      act.appendChild(el('span', 'have', S.rareHave));
    } else {
      var add = el('button', 'b add', S.rareAdd);
      add.type = 'button';
      add.addEventListener('click', function () { addRareToCards(e); });
      act.appendChild(add);
    }
    tr.appendChild(act);
    body.appendChild(tr);
  });
  table.appendChild(body);
  host.appendChild(table);
}

// The same entry that a click on a subtitle word saves: word, translation,
// example line and site. The new card goes straight into the repetition queue.
function addRareToCards(e) {
  var entry = {
    word: e.w,
    type: 'word',
    translation: e.tr || '',
    sentence: e.ctx || '',
    sentenceTranslation: '',
    source: e.src || '',
    date: dayKey(new Date())
  };
  for (var i = 0; i < words.length; i++) if (keyOf(words[i]) === keyOf(entry)) { renderRare(); return; }
  words.push(entry);
  saveWords(function () { renderHeader(); });
  bumpStat('added');
  renderRare();
}

/* ======================= list ======================= */

var listQuery = '';
var listFilter = 'all';
var listSort = 'new';
// One undo slot: a delete takes the whole repetition history along with the word.
var lastDeleted = null;
// The undo bar is re-created by every renderList - search, filter, and our own
// storage write. The slide-in plays only right after a delete: a time window, not a flag,
// because renderList fires twice per delete.
var undoAt = 0;

function filtered() {
  var now = Date.now();
  var q = listQuery.trim().toLowerCase();
  var out = [];
  for (var i = 0; i < words.length; i++) {
    var w = words[i];
    if (listFilter === 'word' && w.type === 'phrase') continue;
    if (listFilter === 'phrase' && w.type !== 'phrase') continue;
    if (listFilter === 'due' && !isDue(w, now)) continue;
    if (listFilter === 'new' && !isNew(w)) continue;
    if (q) {
      var hay = (String(w.word || '') + ' ' + String(w.translation || '') + ' ' +
        String(w.sentence || '')).toLowerCase();
      if (hay.indexOf(q) === -1) continue;
    }
    out.push(w);
  }
  if (listSort === 'az') {
    out.sort(function (a, b) {
      return String(a.word || '').toLowerCase().localeCompare(String(b.word || '').toLowerCase());
    });
  } else if (listSort === 'due') {
    out.sort(function (a, b) { return due(a) - due(b); });
  } else if (listSort === 'old') {
    out.sort(function (a, b) { return words.indexOf(a) - words.indexOf(b); });
  } else {
    out.sort(function (a, b) { return words.indexOf(b) - words.indexOf(a); });
  }
  return out;
}

function renderList() {
  var host = $('list-host');
  clear(host);
  var rows = filtered();

  // The undo bar goes before the empty-list check: after deleting the last row
  // matching the search, the user is left exactly without a table.
  if (lastDeleted) {
    var back = lastDeleted;
    var bar = el('div', Date.now() - undoAt < 500 ? 'surface undobar in' : 'surface undobar');
    bar.appendChild(el('span', null, S.deleted(back.entry.word)));
    var undo = el('button', 'b', S.undoDelete);
    undo.addEventListener('click', function () {
      // A second click on the same button and an entry coming back from outside (storage
      // rewritten in another tab) must not insert a duplicate.
      if (lastDeleted !== back) return;
      lastDeleted = null;
      if (words.indexOf(back.entry) !== -1) { renderList(); return; }
      words.splice(Math.min(back.index, words.length), 0, back.entry);
      saveWords(function () { renderList(); renderHeader(); });
    });
    bar.appendChild(undo);
    host.appendChild(bar);
  }

  if (!rows.length) {
    host.appendChild(el('div', 'empty', S.nothing));
    return;
  }

  var table = el('table', 'list');
  var thead = el('thead');
  var htr = el('tr');
  htr.appendChild(el('th', null, S.thWord));
  htr.appendChild(el('th', null, S.thTr));
  htr.appendChild(el('th', null, S.thSrc));
  htr.appendChild(el('th', null, S.thDue));
  htr.appendChild(el('th'));
  thead.appendChild(htr);
  table.appendChild(thead);

  var tbody = el('tbody');
  for (var i = 0; i < rows.length && i < 500; i++) {
    (function (entry) {
      var tr = el('tr', entry.type === 'phrase' ? 'ph' : null);
      var c1 = el('td');
      c1.appendChild(el('div', 'w', entry.word));
      if (entry.sentence) c1.appendChild(el('div', 's', entry.sentence.slice(0, 120)));
      tr.appendChild(c1);
      tr.appendChild(el('td', 't', entry.translation || ''));
      tr.appendChild(el('td', 's', entry.source || ''));
      tr.appendChild(el('td', 's', dueLabel(entry)));

      var act = el('td', 'act');
      var say = el('button', 'icon say', '🔊');
      say.title = S.titleSay;
      say.addEventListener('click', function () { speak(entry.word); });
      var del = el('button', 'icon danger', '✕');
      del.title = S.titleDel;
      del.addEventListener('click', function () {
        var idx = words.indexOf(entry);
        if (idx === -1) return;
        lastDeleted = { entry: entry, index: idx };
        undoAt = Date.now();
        words.splice(idx, 1);
        saveWords(function () { renderList(); renderHeader(); });
      });
      act.appendChild(say);
      act.appendChild(del);
      tr.appendChild(act);
      tbody.appendChild(tr);
    })(rows[i]);
  }
  table.appendChild(tbody);
  host.appendChild(table);
  if (rows.length > 500) {
    host.appendChild(el('div', 'empty', '… ' + (rows.length - 500)));
  }
}

/* ======================= statistics ======================= */

function renderStats() {
  var wrap = $('stat-cards');
  clear(wrap);

  var phrases = 0, dueCount = 0, learned = 0;
  var now = Date.now();
  for (var i = 0; i < words.length; i++) {
    if (words[i].type === 'phrase') phrases++;
    if (isDue(words[i], now)) dueCount++;
    if (isLearned(words[i])) learned++;
  }

  var plain = words.length - phrases;
  var boxes = [
    [plain, S.statWords(plain), ''],
    [phrases, S.statPhrases(phrases), ''],
    [dueCount, S.statDue, ''],
    [learned, S.statLearned, S.learnedHint]
  ];
  for (var b = 0; b < boxes.length; b++) {
    var box = el('div', 'surface stat');
    box.appendChild(el('div', 'n', String(boxes[b][0])));
    box.appendChild(el('div', 'l', boxes[b][1]));
    if (boxes[b][2]) box.title = boxes[b][2];
    wrap.appendChild(box);
  }

  $('t-chart').textContent = S.chartAdded;
  $('t-chart2').textContent = S.chartRev;
  $('t-sources').textContent = S.sources;

  // Which entries landed on which day - for the hint over a bar. One pass
  // over the list for the whole tab, not one pass for each of the 28 bars.
  var byDay = {};
  for (var w = 0; w < words.length; w++) {
    var d = words[w].date;
    if (!d) continue;
    (byDay[d] || (byDay[d] = [])).push(words[w]);
  }

  // A redraw from another tab replaces the bars - a hint over a vanished one
  // would hang in the void.
  hideChartTip();
  drawChart('chart-added', 'chart-days', 'added', S.chartAdded, byDay);
  drawChart('chart-rev', 'chart-days2', 'reviewed', S.chartRev, byDay);
  drawSources();
}

function lastDays(n) {
  var out = [];
  var d = new Date();
  for (var i = n - 1; i >= 0; i--) {
    var day = new Date(d.getTime() - i * DAY);
    out.push(day);
  }
  return out;
}

var DAY_FMT = (function () {
  try {
    return new Intl.DateTimeFormat(LANG, { weekday: 'short', day: 'numeric', month: 'long' });
  } catch (e) { return null; }
})();
var DATE_FMT = (function () {
  try {
    return new Intl.DateTimeFormat(LANG, { day: 'numeric', month: 'long' });
  } catch (e) { return null; }
})();

function capital(text) { return text ? text.charAt(0).toUpperCase() + text.slice(1) : text; }

function dayLabel(date, isToday) {
  if (isToday) return S.tipToday + (DATE_FMT ? ', ' + DATE_FMT.format(date) : '');
  return capital(DAY_FMT ? DAY_FMT.format(date) : dayKey(date));
}

// What to say about the day. A bar shows only height, and the user hovers it
// to learn what stands behind it: how many exactly, what it is made of, which words.
function dayFacts(field, date, isToday, byDay) {
  var key = dayKey(date);
  var row = stats[key] || {};
  var value = row[field] || 0;
  var facts = { day: dayLabel(date, isToday), main: '', sub: '', words: '' };

  if (field === 'reviewed') {
    facts.main = S.tipRev(value);
    var correct = Math.min(row.correct || 0, value);
    if (value) facts.sub = S.tipCorrect(correct, value);
    return facts;
  }

  facts.main = S.tipSaved(value);
  var saved = byDay[key] || [];
  if (!saved.length) return facts;

  var phrases = 0;
  for (var i = 0; i < saved.length; i++) if (saved[i].type === 'phrase') phrases++;
  var split = S.tipSplit(saved.length - phrases, phrases);
  // The day counter does not go down when a word is later removed from the list. If
  // they differ, say honestly that the breakdown is about what is left.
  facts.sub = saved.length === value ? split : S.tipLeft(split);

  // Most recently saved first: those are the ones the user is trying to recall.
  var shown = [];
  for (var k = saved.length - 1; k >= 0 && shown.length < 3; k--) shown.push(saved[k].word);
  facts.words = shown.join(', ');
  if (saved.length > shown.length) facts.words += ' ' + S.tipMore(saved.length - shown.length);
  return facts;
}

function drawChart(barsId, daysId, field, title, byDay) {
  var bars = $(barsId);
  var days = $(daysId);
  clear(bars);
  clear(days);
  wireChart(bars);
  var list = lastDays(14);
  var max = 1;
  var total = 0;
  for (var i = 0; i < list.length; i++) {
    var v = (stats[dayKey(list[i])] || {})[field] || 0;
    total += v;
    if (v > max) max = v;
  }
  bars.setAttribute('role', 'group');
  bars.setAttribute('aria-label', title);
  for (var j = 0; j < list.length; j++) {
    var value = (stats[dayKey(list[j])] || {})[field] || 0;
    var bar = el('div', 'bar');
    var fill = el('div', 'fill' + (value ? '' : ' none') + (chartRise ? ' rise' : ''));
    fill.style.height = Math.round((value / max) * 100) + '%';
    if (chartRise) fill.style.setProperty('--i', String(j));
    bar.appendChild(fill);
    if (total) {
      var facts = dayFacts(field, list[j], j === list.length - 1, byDay);
      bar.chartFacts = facts;
      // One Tab stop for the chart, then arrows: otherwise the tab gets
      // twenty-eight extra stops in a row. Start from today.
      bar.tabIndex = j === list.length - 1 ? 0 : -1;
      bar.setAttribute('role', 'img');
      bar.setAttribute('aria-label', [facts.day, facts.main, facts.sub, facts.words]
        .filter(Boolean).join('. '));
    }
    bars.appendChild(bar);
    days.appendChild(el('span', null, String(list[j].getDate())));
  }
  // An empty chart reads as a rendering failure: fourteen grey dashes look no
  // different from a broken diagram. The bars and the day axis stay in place -
  // they show the window for which there is no data yet.
  if (!total) bars.appendChild(el('div', 'nodata', S.noStats));
}

/* ---------- hint over a bar ---------- */

// One hint per page: it is never needed over two charts at once, and
// moving between bars without appearing again is what makes
// browsing a row fast. The browser computes the position - through anchor positioning.
var chartTip = null;
var tipBar = null;
var tipHideTimer = 0;

function ensureChartTip() {
  if (chartTip) return chartTip;
  chartTip = el('div', 'chart-tip');
  chartTip.id = 'chart-tip';
  chartTip.setAttribute('popover', 'manual');
  // The screen reader has already read the same thing in the bar's aria-label.
  chartTip.setAttribute('aria-hidden', 'true');
  // The cursor can move over the hint and finish reading it - it does not fade from under the mouse.
  chartTip.addEventListener('pointerenter', function () { clearTimeout(tipHideTimer); });
  chartTip.addEventListener('pointerleave', function () { scheduleChartTipHide(); });
  document.body.appendChild(chartTip);

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && tipBar) hideChartTip();
  });
  // A touch screen has no cursor leaving: a tap outside the chart closes the hint.
  document.addEventListener('pointerdown', function (e) {
    if (!tipBar) return;
    var t = e.target;
    if (t && t.closest && (t.closest('.chart') || t.closest('.chart-tip'))) return;
    hideChartTip();
  });
  return chartTip;
}

function showChartTip(bar) {
  if (!bar || !bar.chartFacts) return;
  clearTimeout(tipHideTimer);
  var tip = ensureChartTip();
  if (tipBar === bar && tip.matches(':popover-open')) return;

  var prev = document.querySelector('.chart .bar[data-anchor]');
  if (prev && prev !== bar) prev.removeAttribute('data-anchor');
  if (tipBar && tipBar !== bar) tipBar.removeAttribute('data-active');
  bar.setAttribute('data-anchor', '');
  bar.setAttribute('data-active', '');
  tipBar = bar;

  var f = bar.chartFacts;
  clear(tip);
  tip.appendChild(el('div', 'tip-day', f.day));
  tip.appendChild(el('div', 'tip-main', f.main));
  if (f.sub) tip.appendChild(el('div', 'tip-sub', f.sub));
  if (f.words) tip.appendChild(el('div', 'tip-words', f.words));

  if (!tip.matches(':popover-open')) {
    try { tip.showPopover(); } catch (e) { /* already open */ }
  }
}

function hideChartTip() {
  clearTimeout(tipHideTimer);
  if (tipBar) { tipBar.removeAttribute('data-active'); tipBar = null; }
  // The anchor is not removed: the hint fades in place instead of flying to the page corner.
  if (chartTip && chartTip.matches(':popover-open')) {
    try { chartTip.hidePopover(); } catch (e) { /* already closed */ }
  }
}

// A short pause lets the cursor travel from the bar to the hint itself.
function scheduleChartTipHide() {
  clearTimeout(tipHideTimer);
  tipHideTimer = setTimeout(hideChartTip, 140);
}

function wireChart(bars) {
  if (bars.getAttribute('data-wired')) return;
  bars.setAttribute('data-wired', '1');

  bars.addEventListener('pointerover', function (e) {
    var bar = e.target.closest ? e.target.closest('.bar') : null;
    if (bar && bars.contains(bar)) showChartTip(bar);
  });
  bars.addEventListener('pointerleave', function (e) {
    if (e.pointerType === 'touch') return;
    scheduleChartTipHide();
  });
  bars.addEventListener('focusin', function (e) {
    var bar = e.target.closest ? e.target.closest('.bar') : null;
    if (bar) showChartTip(bar);
  });
  bars.addEventListener('focusout', function (e) {
    if (!e.relatedTarget || !bars.contains(e.relatedTarget)) hideChartTip();
  });
  bars.addEventListener('keydown', function (e) {
    var list = Array.prototype.slice.call(bars.querySelectorAll('.bar[tabindex]'));
    var at = list.indexOf(document.activeElement);
    if (at === -1) return;
    var to;
    if (e.key === 'ArrowLeft') to = at - 1;
    else if (e.key === 'ArrowRight') to = at + 1;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = list.length - 1;
    else return;
    e.preventDefault();
    to = Math.max(0, Math.min(list.length - 1, to));
    list[at].tabIndex = -1;
    list[to].tabIndex = 0;
    list[to].focus();
  });
}

function drawSources() {
  var host = $('sources');
  clear(host);
  var byHost = {};
  for (var i = 0; i < words.length; i++) {
    var src = words[i].source || '-';
    byHost[src] = (byHost[src] || 0) + 1;
  }
  var keys = Object.keys(byHost).sort(function (a, b) { return byHost[b] - byHost[a]; });
  if (!keys.length) {
    host.appendChild(el('div', 'empty', S.noStats));
    return;
  }
  var table = el('table', 'list');
  var tbody = el('tbody');
  for (var k = 0; k < keys.length && k < 12; k++) {
    var tr = el('tr');
    tr.appendChild(el('td', 'w', keys[k]));
    tr.appendChild(el('td', 't', String(byHost[keys[k]])));
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  host.appendChild(table);
}

/* ======================= export ======================= */

function csvCell(value) {
  var text = String(value === null || value === undefined ? '' : value);
  if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

function columns() {
  return S.csvHead.slice();
}

function rowsOf(entry) {
  return [entry.word || '', entry.translation || '', entry.sentence || '',
    entry.sentenceTranslation || '', entry.source || '', entry.date || '',
    entry.type === 'phrase' ? 'phrase' : 'word'];
}

function download(name, blob) {
  var url = URL.createObjectURL(blob);
  var a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(function () { URL.revokeObjectURL(url); }, 4000);
}

function stamp() {
  var d = new Date();
  return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
}

function exportCsv() {
  var lines = [columns().map(csvCell).join(',')];
  for (var i = 0; i < words.length; i++) lines.push(rowsOf(words[i]).map(csvCell).join(','));
  // BOM: without it Excel reads Cyrillic as garbage
  download('subtitle-words-' + stamp() + '.csv',
    new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
}

function exportAnki() {
  // Anki takes TSV reliably: the separator does not occur inside subtitles,
  // and quotes need no escaping.
  var lines = ['#separator:tab', '#html:false',
    '#columns:' + columns().slice(0, 4).join('\t')];
  for (var i = 0; i < words.length; i++) {
    var r = rowsOf(words[i]);
    lines.push(r.slice(0, 4).map(function (c) {
      return String(c).replace(/[\t\r\n]+/g, ' ');
    }).join('\t'));
  }
  download('subtitle-words-anki-' + stamp() + '.txt',
    new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' }));
}

/* ---------- xlsx: OOXML written by hand ----------
   A ready-made library for one table means hundreds of kilobytes in the package and third-party
   code in the store build. Only six parts are needed, and they are static. */

var CRC_TABLE = (function () {
  var table = new Int32Array(256);
  for (var i = 0; i < 256; i++) {
    var c = i;
    for (var k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    table[i] = c;
  }
  return table;
})();

function crc32(bytes) {
  var c = -1;
  for (var i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}

function utf8(text) { return new TextEncoder().encode(text); }

function deflate(bytes) {
  // Chrome has had CompressionStream since version 80 - no own deflate needed.
  if (typeof CompressionStream === 'undefined') return Promise.resolve(null);
  try {
    var cs = new CompressionStream('deflate-raw');
    var stream = new Blob([bytes]).stream().pipeThrough(cs);
    return new Response(stream).arrayBuffer().then(function (buf) { return new Uint8Array(buf); });
  } catch (e) {
    return Promise.resolve(null);
  }
}

function zip(files) {
  // files: [{ name, data: Uint8Array }]
  var jobs = files.map(function (f) {
    return deflate(f.data).then(function (packed) {
      var useDeflate = packed && packed.length < f.data.length;
      return {
        name: f.name,
        raw: f.data,
        body: useDeflate ? packed : f.data,
        method: useDeflate ? 8 : 0,
        crc: crc32(f.data)
      };
    });
  });

  return Promise.all(jobs).then(function (entries) {
    var chunks = [];
    var central = [];
    var offset = 0;

    entries.forEach(function (e) {
      var name = utf8(e.name);
      var local = new Uint8Array(30 + name.length);
      var dv = new DataView(local.buffer);
      dv.setUint32(0, 0x04034b50, true);
      dv.setUint16(4, 20, true);
      dv.setUint16(6, 0x0800, true);        // names in UTF-8
      dv.setUint16(8, e.method, true);
      dv.setUint32(14, e.crc, true);
      dv.setUint32(18, e.body.length, true);
      dv.setUint32(22, e.raw.length, true);
      dv.setUint16(26, name.length, true);
      local.set(name, 30);
      chunks.push(local, e.body);

      var cd = new Uint8Array(46 + name.length);
      var cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, e.method, true);
      cv.setUint32(16, e.crc, true);
      cv.setUint32(20, e.body.length, true);
      cv.setUint32(24, e.raw.length, true);
      cv.setUint16(28, name.length, true);
      cv.setUint32(42, offset, true);
      cd.set(name, 46);
      central.push(cd);

      offset += local.length + e.body.length;
    });

    var centralSize = central.reduce(function (n, c) { return n + c.length; }, 0);
    var end = new Uint8Array(22);
    var ev = new DataView(end.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, centralSize, true);
    ev.setUint32(16, offset, true);

    return new Blob(chunks.concat(central, [end]),
      { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  });
}

function xmlEscape(text) {
  return String(text === null || text === undefined ? '' : text)
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '')
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function colName(i) {
  var name = '';
  i += 1;
  while (i > 0) {
    var rem = (i - 1) % 26;
    name = String.fromCharCode(65 + rem) + name;
    i = Math.floor((i - 1) / 26);
  }
  return name;
}

function sheetXml(header, rows) {
  var widths = [22, 22, 46, 46, 18, 12, 9];
  var cols = widths.map(function (w, i) {
    return '<col min="' + (i + 1) + '" max="' + (i + 1) + '" width="' + w + '" customWidth="1"/>';
  }).join('');

  function row(values, index, style) {
    var cells = values.map(function (v, c) {
      var ref = colName(c) + index;
      return '<c r="' + ref + '" t="inlineStr"' + (style ? ' s="' + style + '"' : '') +
        '><is><t xml:space="preserve">' + xmlEscape(v) + '</t></is></c>';
    }).join('');
    return '<row r="' + index + '">' + cells + '</row>';
  }

  var body = [row(header, 1, 1)];
  for (var i = 0; i < rows.length; i++) body.push(row(rows[i], i + 2));

  var last = colName(header.length - 1) + (rows.length + 1);
  return '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<sheetPr><outlinePr/></sheetPr>' +
    '<dimension ref="A1:' + last + '"/>' +
    '<sheetViews><sheetView workbookViewId="0" tabSelected="1">' +
    '<pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/>' +
    '</sheetView></sheetViews>' +
    '<sheetFormatPr defaultRowHeight="15"/>' +
    '<cols>' + cols + '</cols>' +
    '<sheetData>' + body.join('') + '</sheetData>' +
    '<autoFilter ref="A1:' + colName(header.length - 1) + (rows.length + 1) + '"/>' +
    '</worksheet>';
}

var XLSX_PARTS = {
  '[Content_Types].xml':
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
    '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    '<Default Extension="xml" ContentType="application/xml"/>' +
    '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
    '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
    '<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>' +
    '</Types>',
  '_rels/.rels':
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
    '</Relationships>',
  'xl/workbook.xml':
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
    'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
    '<sheets><sheet name="Words" sheetId="1" r:id="rId1"/></sheets></workbook>',
  'xl/_rels/workbook.xml.rels':
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
    '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
    '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
    '</Relationships>',
  'xl/styles.xml':
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    '<fonts count="2"><font><sz val="11"/><name val="Calibri"/></font>' +
    '<font><b/><sz val="11"/><name val="Calibri"/></font></fonts>' +
    '<fills count="2"><fill><patternFill patternType="none"/></fill>' +
    '<fill><patternFill patternType="gray125"/></fill></fills>' +
    '<borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>' +
    '<cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>' +
    '<cellXfs count="2">' +
    '<xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1">' +
    '<alignment vertical="top" wrapText="1"/></xf>' +
    '<xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>' +
    '</cellXfs><cellStyles count="1">' +
    '<cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'
};

function exportXlsx(button, label) {
  var rows = words.map(rowsOf);
  var files = Object.keys(XLSX_PARTS).map(function (name) {
    return { name: name, data: utf8(XLSX_PARTS[name]) };
  });
  files.push({ name: 'xl/worksheets/sheet1.xml', data: utf8(sheetXml(columns(), rows)) });

  button.disabled = true;
  zip(files).then(function (blob) {
    download('subtitle-words-' + stamp() + '.xlsx', blob);
    button.disabled = false;
    button.textContent = label;
  }, function (err) {
    button.disabled = false;
    // The button label is the only way to repeat the export, so it must not be overwritten with an error:
    // the error used to stay there forever, until the page was reloaded.
    var note = $('export-note');
    note.className = 'note warn';
    note.textContent = S.expFail + String((err && err.message) || err);
  });
}

/* ---------- print ---------- */

function exportPrint() {
  var root = $('print-root');
  clear(root);
  root.appendChild(el('h1', null, S.printTitle));
  root.appendChild(el('div', 'sub', S.printSub(words.length, stamp())));

  var table = el('table');
  var thead = el('thead');
  var htr = el('tr');
  [S.pWord, S.pTr, S.pSent, S.pSrc].forEach(function (h) { htr.appendChild(el('th', null, h)); });
  thead.appendChild(htr);
  table.appendChild(thead);

  var tbody = el('tbody');
  for (var i = 0; i < words.length; i++) {
    var w = words[i];
    var tr = el('tr');
    tr.appendChild(el('td', 'w', w.word || ''));
    tr.appendChild(el('td', 't', w.translation || ''));
    var sent = el('td', 's');
    sent.textContent = w.sentence || '';
    tr.appendChild(sent);
    tr.appendChild(el('td', 'n', w.source || ''));
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  root.appendChild(table);

  // The file name in the print dialog comes from document.title - there is no other lever.
  var was = document.title;
  document.title = 'subtitle-words-' + stamp();
  window.print();
  setTimeout(function () { document.title = was; }, 1000);
}

/* ---------- copy in the account ---------- */

var SYNC_META = 'backupMeta';
var SYNC_CHUNK = 'backupChunk';
// Chrome measures a sync item in bytes of the JSON entry including the key:
// the limit is 8192 per item and 102400 for the whole storage. Chunks used to be cut at
// 7000 characters - but Cyrillic takes two bytes, quotes inside JSON double
// on a second write, and a chunk with translations went over 8192. Hence
// "could not save the copy" on any real list. Now bytes are counted.
var SYNC_ITEM_BYTES = 7800;       // margin for the key and rounding
var SYNC_TOTAL_BYTES = 98000;     // margin for metadata

// How many bytes a character costs inside a JSON string. Besides UTF-8 this counts
// escaping: a quote and a backslash become two characters,
// control characters and '<' are written by Chrome's engine as \uXXXX - that is six.
function jsonCharBytes(code) {
  if (code === 34 || code === 92) return 2;
  if (code < 32 || code === 60 || code === 0x2028 || code === 0x2029) return 6;
  if (code < 0x80) return 1;
  if (code < 0x800) return 2;
  return 3;
}

function syncChunks(payload) {
  var chunks = [];
  var start = 0;
  var bytes = 2;                   // quotes around the string
  var total = 0;
  for (var i = 0; i < payload.length; i++) {
    var code = payload.charCodeAt(i);
    var size;
    var width = 1;
    // A surrogate pair is one four-byte character and must not be split.
    if (code >= 0xD800 && code <= 0xDBFF && i + 1 < payload.length) { size = 4; width = 2; }
    else size = jsonCharBytes(code);
    if (bytes + size > SYNC_ITEM_BYTES) {
      chunks.push(payload.slice(start, i));
      total += bytes;
      start = i;
      bytes = 2;
    }
    bytes += size;
    i += width - 1;
  }
  if (start < payload.length) { chunks.push(payload.slice(start)); total += bytes; }
  return { chunks: chunks, bytes: total };
}

function compact(entry) {
  var out = { w: entry.word, t: entry.translation || '' };
  if (entry.type === 'phrase') out.p = 1;
  if (entry.sentence) out.s = entry.sentence;
  if (entry.sentenceTranslation) out.st = entry.sentenceTranslation;
  if (entry.source) out.h = entry.source;
  if (entry.date) out.d = entry.date;
  if (typeof entry.due === 'number') { out.u = entry.due; out.e = entry.ease; out.r = entry.reps; out.i = entry.ivl; }
  return out;
}

function expand(row) {
  var out = {
    word: row.w, translation: row.t || '', sentence: row.s || '',
    sentenceTranslation: row.st || '', source: row.h || '', date: row.d || '',
    type: row.p ? 'phrase' : 'word'
  };
  if (typeof row.u === 'number') {
    out.due = row.u; out.ease = row.e; out.reps = row.r; out.ivl = row.i;
  }
  return out;
}

function backup(status) {
  var payload = JSON.stringify(words.map(compact));
  var split = syncChunks(payload);
  var chunks = split.chunks;
  if (split.bytes > SYNC_TOTAL_BYTES) { status.textContent = S.backupBig; status.className = 'note warn'; return; }

  var patch = {};
  patch[SYNC_META] = { n: words.length, at: Date.now(), chunks: chunks.length };
  for (var c = 0; c < chunks.length; c++) patch[SYNC_CHUNK + c] = chunks[c];

  chrome.storage.sync.set(patch, function () {
    if (chrome.runtime.lastError) {
      status.textContent = S.backupFail + chrome.runtime.lastError.message;
      status.className = 'note warn';
      return;
    }
    // Remove the tail of a previous, longer copy - otherwise a restore would glue on
    // garbage. How many chunks there were is not known in advance: take all keys.
    chrome.storage.sync.get(null, function (items) {
      var stale = [];
      Object.keys(items || {}).forEach(function (key) {
        if (key.indexOf(SYNC_CHUNK) !== 0) return;
        var n = parseInt(key.slice(SYNC_CHUNK.length), 10);
        if (!(n < chunks.length)) stale.push(key);
      });
      chrome.storage.sync.remove(stale, function () {
        status.textContent = S.backupOk(words.length, new Date().toLocaleString());
        status.className = 'note';
      });
    });
  });
}

function restore(status) {
  chrome.storage.sync.get(null, function (items) {
    var meta = items[SYNC_META];
    if (!meta || !meta.chunks) { status.textContent = S.backupNone; status.className = 'note'; return; }
    var text = '';
    for (var i = 0; i < meta.chunks; i++) text += items[SYNC_CHUNK + i] || '';
    var rows;
    try { rows = JSON.parse(text); } catch (e) { rows = null; }
    if (!rows || !rows.length) { status.textContent = S.backupNone; status.className = 'note'; return; }
    if (!window.confirm(S.restoreAsk)) return;
    words = rows.map(expand);
    saveWords(function () {
      status.textContent = S.restoreOk(words.length);
      status.className = 'note';
      renderHeader();
      renderList();
    });
  });
}

/* ---------- copy as a file and word import ---------- */

// Chrome sync does not move words between installs: an unpacked
// extension and the store extension have different ids, and so different
// storage. A file moves anywhere and has no limit.
var BACKUP_APP = 'subtitle-translator';
var LIST_CAP = 5000;               // the same cap the video engine keeps

function exportBackupFile(status) {
  var body = {
    app: BACKUP_APP,
    kind: 'backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    words: words,
    stats: stats
  };
  download('subtitle-words-backup-' + stamp() + '.json',
    new Blob([JSON.stringify(body, null, 1)], { type: 'application/json' }));
  status.textContent = S.fileOk(words.length);
  status.className = 'note';
}

// CSV parsing per RFC 4180: quoted fields, doubled quotes inside, line
// breaks inside a field. The separator is guessed: the export itself writes commas, while Excel
// with a Russian locale writes semicolons when re-saving.
function parseCsv(text) {
  var body = text.replace(/^(?:[ \t]*#[^\n]*\n)+/, '');
  var head = body.slice(0, 2000);
  var counts = { ',': 0, ';': 0, '\t': 0 };
  var quoted = false;
  for (var h = 0; h < head.length; h++) {
    var ch = head.charAt(h);
    if (ch === '"') quoted = !quoted;
    else if (!quoted && counts.hasOwnProperty(ch)) counts[ch]++;
    else if (!quoted && (ch === '\n' || ch === '\r')) break;
  }
  var sep = ',';
  if (counts[';'] > counts[sep]) sep = ';';
  if (counts['\t'] > counts[sep]) sep = '\t';

  var rows = [];
  var row = [];
  var cell = '';
  var inQuotes = false;
  for (var i = 0; i < text.length; i++) {
    var c = text.charAt(i);
    if (inQuotes) {
      if (c === '"') {
        if (text.charAt(i + 1) === '"') { cell += '"'; i++; }
        else inQuotes = false;
      } else cell += c;
      continue;
    }
    if (c === '"') inQuotes = true;
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\r') { /* a \r\n pair - \n closes the line */ }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else cell += c;
  }
  if (cell !== '' || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

// The export puts an apostrophe before a cell starting with = + - @: otherwise Excel
// would take it for a formula. On import it has to be removed - it is not part of the word.
function unguard(value) {
  var text = String(value || '');
  if (text.charAt(0) === "'" && /^'[=+\-@\t\r]/.test(text)) text = text.slice(1);
  return text.trim();
}

// The export header is in the UI language (S.csvHead), so here are the first eight (the rest are csvHeadField):
// without them a German export would not be recognized on import, and its header
// would land in the list as a phrase.
var CSV_FIELDS = [
  ['word', /^(слово|фраза|слово\/фраза|слово или фраза|слово чи фраза|word|phrase|word or phrase|term|front|palabra o frase|wort oder phrase|palavra ou expressão|słowo lub fraza|slovo nebo fráze)$/],
  ['sentenceTranslation', /^(перевод предложения|перевод реплики|переклад речення|переклад репліки|sentence translation|line translation|traducción de la oración|satzübersetzung|tradução da frase|tłumaczenie zdania|překlad věty)$/],
  ['translation', /^(перевод|переклад|translation|meaning|back|traducción|übersetzung|tradução|tłumaczenie|překlad)$/],
  ['sentence', /^(предложение|реплика|пример|речення|репліка|приклад|sentence|line|context|example|oración|satz|frase|zdanie|věta)$/],
  ['source', /^(источник|сайт|джерело|source|site|origen|quelle|origem|źródło|zdroj)$/],
  ['date', /^(дата|date|added|fecha|datum|data)$/],
  ['type', /^(тип|type|kind|tipo|typ)$/]
];
// Columns in order when there is no header: that is how the export writes, and the Anki file too.
var CSV_ORDER = ['word', 'translation', 'sentence', 'sentenceTranslation', 'source', 'date', 'type'];

// Since 1.20 there are 16 UI languages: the headers of the others are recognized by their own S_*.csvHead
// (exact match; the csvHead order = CSV_ORDER).
var CSV_HEAD_NAMES = null;
function csvHeadField(name) {
  if (!CSV_HEAD_NAMES) {
    CSV_HEAD_NAMES = {};
    for (var lang in S_ALL) {
      var head = S_ALL[lang].csvHead || [];
      for (var h = 0; h < head.length && h < CSV_ORDER.length; h++) {
        var key = String(head[h]).toLowerCase().replace(/\s+/g, ' ');
        if (!CSV_HEAD_NAMES.hasOwnProperty(key)) CSV_HEAD_NAMES[key] = CSV_ORDER[h];
      }
    }
  }
  return CSV_HEAD_NAMES.hasOwnProperty(name) ? CSV_HEAD_NAMES[name] : null;
}

function csvMapping(firstRow) {
  var map = {};
  var hits = 0;
  for (var i = 0; i < firstRow.length; i++) {
    var name = unguard(firstRow[i]).toLowerCase().replace(/\s+/g, ' ');
    for (var f = 0; f < CSV_FIELDS.length; f++) {
      if (map[CSV_FIELDS[f][0]] === undefined && CSV_FIELDS[f][1].test(name)) {
        map[CSV_FIELDS[f][0]] = i;
        hits++;
        break;
      }
    }
    var known = f === CSV_FIELDS.length ? csvHeadField(name) : null;
    if (known && map[known] === undefined) {
      map[known] = i;
      hits++;
    }
  }
  if (map.word !== undefined && hits >= 2) return { map: map, header: true };
  var plain = {};
  for (var k = 0; k < CSV_ORDER.length; k++) plain[CSV_ORDER[k]] = k;
  return { map: plain, header: false };
}

function normDate(value) {
  var text = unguard(value);
  var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(text);
  if (m) return m[1] + '-' + m[2] + '-' + m[3];
  // Excel with a Russian locale re-saves a date as 07.09.2026.
  m = /^(\d{1,2})[./](\d{1,2})[./](\d{4})$/.exec(text);
  if (m) return m[3] + '-' + pad2(+m[2]) + '-' + pad2(+m[1]);
  return '';
}

function entriesFromCsv(text) {
  var rows = parseCsv(text).filter(function (r) {
    // Service lines of the Anki file (#separator:tab, #columns:...) and empty lines.
    // The #columns line is split by tabs into several cells, so look at
    // the first cell, not at the number of cells.
    if (!r.length) return false;
    if (/^\s*#/.test(r[0])) return false;
    return !(r.length === 1 && !r[0].trim());
  });
  if (!rows.length) return [];
  var m = csvMapping(rows[0]);
  var out = [];
  for (var i = m.header ? 1 : 0; i < rows.length; i++) {
    var r = rows[i];
    var get = function (field) {
      var at = m.map[field];
      return at === undefined ? '' : unguard(r[at]);
    };
    var word = get('word');
    if (!word || word.length > 500 || /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/.test(word)) continue;
    var type = get('type').toLowerCase();
    // Old exports had no "Type" column: a space inside gives a phrase away.
    var phrase = type ? /^(phrase|фраза)$/.test(type) : /\s/.test(word);
    out.push({
      word: word,
      type: phrase ? 'phrase' : 'word',
      translation: get('translation'),
      sentence: get('sentence'),
      sentenceTranslation: get('sentenceTranslation'),
      source: get('source'),
      date: normDate(get('date')) || stamp()
    });
  }
  return out;
}

function entriesFromJson(text) {
  var data = JSON.parse(text);
  var list = Array.isArray(data) ? data : (data && Array.isArray(data.words) ? data.words : null);
  if (!list) return [];
  var out = [];
  for (var i = 0; i < list.length; i++) {
    var row = list[i];
    if (!row || typeof row !== 'object') continue;
    // Compact entry from the sync copy: w, t, s...
    var e = (row.word === undefined && row.w !== undefined) ? expand(row) : row;
    var word = String(e.word || '').trim();
    if (!word || word.length > 500) continue;
    var entry = {
      word: word,
      type: e.type === 'phrase' ? 'phrase' : 'word',
      translation: String(e.translation || ''),
      sentence: String(e.sentence || ''),
      sentenceTranslation: String(e.sentenceTranslation || ''),
      source: String(e.source || ''),
      date: normDate(e.date) || stamp()
    };
    if (typeof e.due === 'number') {
      entry.due = e.due; entry.ease = e.ease; entry.reps = e.reps; entry.ivl = e.ivl;
    }
    out.push(entry);
  }
  return out;
}

// Add, do not replace: the user may already have something saved in the new install.
// A match uses the same rule as the video engine: type plus
// the word, case-insensitive. For a matching entry fill in only empty fields and
// the card progress if it has none yet - nothing already accumulated is touched.
function mergeEntries(incoming) {
  var index = {};
  for (var i = 0; i < words.length; i++) index[keyOf(words[i])] = words[i];
  var result = { added: 0, skipped: 0, filled: 0, dropped: 0 };
  var fields = ['translation', 'sentence', 'sentenceTranslation', 'source'];
  for (var j = 0; j < incoming.length; j++) {
    var e = incoming[j];
    var key = keyOf(e);
    var have = index[key];
    if (!have) {
      if (words.length >= LIST_CAP) { result.dropped++; continue; }
      words.push(e);
      index[key] = e;
      result.added++;
      continue;
    }
    result.skipped++;
    var touched = false;
    for (var f = 0; f < fields.length; f++) {
      if (e[fields[f]] && !have[fields[f]]) { have[fields[f]] = e[fields[f]]; touched = true; }
    }
    if (isNew(have) && !isNew(e)) {
      have.due = e.due; have.ease = e.ease; have.reps = e.reps; have.ivl = e.ivl;
      touched = true;
    }
    if (touched) result.filled++;
  }
  return result;
}

// Excel exports on Windows can be in windows-1251. Strict UTF-8 fails on them -
// then read them as Windows Cyrillic instead of showing mojibake.
function decodeText(buffer) {
  try { return new TextDecoder('utf-8', { fatal: true }).decode(buffer); }
  catch (e) { return new TextDecoder('windows-1251').decode(buffer); }
}

function importFile(file, status) {
  file.arrayBuffer().then(function (buffer) {
    var text = decodeText(buffer).replace(/^\uFEFF/, '');
    if (text.indexOf('\u0000') !== -1) {
      status.textContent = S.importNone;
      status.className = 'note warn';
      return;
    }
    var trimmed = text.replace(/^\s+/, '');
    var incoming = (/\.json$/i.test(file.name) || trimmed.charAt(0) === '{' || trimmed.charAt(0) === '[')
      ? entriesFromJson(text)
      : entriesFromCsv(text);
    if (!incoming.length) {
      status.textContent = S.importNone;
      status.className = 'note warn';
      return;
    }
    var r = mergeEntries(incoming);
    saveWords(function () {
      var msg = S.importOk(r.added, r.skipped, r.filled);
      if (r.dropped) msg += ' ' + S.importFull(r.dropped);
      renderHeader();
      renderExport();
      // renderExport rewrites the note - set the import result after it.
      var note = $('export-note');
      note.textContent = msg;
      note.className = r.dropped ? 'note warn' : 'note';
      note.setAttribute('data-result', '1');
    });
  }).catch(function (err) {
    status.textContent = S.importFail + (err && err.message ? err.message : String(err));
    status.className = 'note warn';
  });
}

function renderExport() {
  var host = $('export-rows');
  clear(host);
  var note = $('export-note');
  note.className = 'note';
  note.textContent = words.length ? '' : S.exportEmpty;
  note.removeAttribute('data-result');

  // File choice is a plain input: showOpenFilePicker on an extension page gives nothing
  // beyond it, and input works where that API does not exist.
  var picker = el('input');
  picker.type = 'file';
  picker.accept = '.csv,.json,.txt,text/csv,application/json,text/plain';
  picker.hidden = true;
  picker.addEventListener('change', function () {
    var file = picker.files && picker.files[0];
    picker.value = '';
    if (file) importFile(file, note);
  });
  host.appendChild(picker);

  // Rows that need a non-empty list are dimmed; import and restore
  // are needed exactly on an empty one.
  var groups = [
    [S.grpOut, [
      [S.expCsv, function (b) { exportCsv(); }, true],
      [S.expXlsx, function (b) { exportXlsx(b, S.expXlsx[2]); }, true],
      [S.expAnki, function (b) { exportAnki(); }, true],
      [S.expPdf, function (b) { exportPrint(); }, true]
    ]],
    [S.grpKeep, [
      [S.expImport, function (b) { picker.click(); }, false],
      [S.expFile, function (b) { exportBackupFile(note); }, true],
      [S.expBackup, function (b) { backup(note); }, true],
      [S.expRestore, function (b) { restore(note); }, false]
    ]]
  ];

  groups.forEach(function (group) {
    host.appendChild(el('h3', 'grp', group[0]));
    group[1].forEach(function (row) {
      var def = row[0];
      var line = el('div', 'row2');
      var txt = el('div', 'txt');
      txt.appendChild(el('b', null, def[0]));
      txt.appendChild(el('span', null, def[1]));
      line.appendChild(txt);
      var b = el('button', 'b' + (def === S.expImport && !words.length ? ' primary' : ''), def[2]);
      if (!words.length && row[2]) b.disabled = true;
      b.addEventListener('click', function () { row[1](b); });
      line.appendChild(b);
      host.appendChild(line);
    });
  });

  chrome.storage.sync.get([SYNC_META], function (items) {
    // The answer arrives later than the result of the action just done: without this
    // check "Added: 124" was replaced by "20 entries in the copy" before anyone
    // could read it.
    if (note.getAttribute('data-result')) return;
    var meta = items[SYNC_META];
    if (meta && meta.n) {
      note.textContent = S.backupFound(meta.n, new Date(meta.at).toLocaleString());
    } else if (words.length) {
      note.textContent = S.backupNone;
    }
  });
}

/* ======================= start ======================= */

function renderHeader() {
  $('hdr-count').textContent = S.countAll(words.length);
}

function boot() {
  document.documentElement.lang = LANG;
  // The language mirror may lag behind the choice in the popup - then re-render.
  SubtitleUiLang.verify(SETTINGS_KEY, function () { location.reload(); });
  document.title = S.title;
  $('t-title').textContent = S.title;
  $('t-dir').textContent = S.dir;
  $('q').placeholder = S.search;
  // The button now has no border and no label, so its name comes from the dictionary, like 🔊 in the list.
  $('btn-say').title = S.titleSay;
  for (var i = 0; i < TABS.length; i++) $('tab-' + TABS[i]).textContent = S.tabs[i];

  var filter = $('filter');
  S.filters.forEach(function (f) {
    var o = document.createElement('option');
    o.value = f[0];
    o.textContent = f[1];
    filter.appendChild(o);
  });
  var sort = $('sort');
  S.sorts.forEach(function (f) {
    var o = document.createElement('option');
    o.value = f[0];
    o.textContent = f[1];
    sort.appendChild(o);
  });

  TABS.forEach(function (name) {
    $('tab-' + name).addEventListener('click', function () { showTab(name); });
  });
  $('dir').addEventListener('change', renderCard);
  $('sm-cards').textContent = S.modeCards;
  $('sm-quiz').textContent = S.modeQuiz;
  $('sm-cards').addEventListener('click', function () { setStudyMode('cards'); });
  $('sm-quiz').addEventListener('click', function () { setStudyMode('quiz'); });
  $('btn-say').addEventListener('click', function () {
    if (quizShown && quiz && !quiz.finished) {
      // Speak the word in the language being learned, whichever way the quiz goes.
      speak(quiz.items[quiz.pos].word);
      return;
    }
    if (current) speak($('dir').checked ? current.translation : current.word);
  });
  $('q').addEventListener('input', function () { listQuery = $('q').value; renderList(); });
  filter.addEventListener('change', function () { listFilter = filter.value; renderList(); });
  sort.addEventListener('change', function () { listSort = sort.value; renderList(); });

  // Space shows the card, digits 1-4 answer - hands stay on the keyboard.
  document.addEventListener('keydown', function (e) {
    if ($('s-cards').hidden || e.altKey || e.ctrlKey || e.metaKey) return;
    var tag = e.target && e.target.tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    if (studyMode === 'quiz' && quizKey(e)) return;
    if (quizShown) return;
    if (e.code === 'Space' || e.key === ' ') {
      e.preventDefault();
      if (current && !revealed) { revealed = true; renderCard(); }
      return;
    }
    if (!revealed || !current) return;
    var n = '1234'.indexOf(e.key);
    if (n !== -1) { e.preventDefault(); answer(n); }
  });

  load(function () {
    renderHeader();
    var start = String(location.hash || '').replace('#', '');
    showTab(TABS.indexOf(start) === -1 ? 'cards' : start);
  });

  // Words may have changed in a video tab while the page is open.
  try {
    chrome.storage.onChanged.addListener(function (changes, area) {
      if (area !== 'local') return;
      // The save counter is written by the video tab - without this the chart on an open
      // page stayed at yesterday.
      if (changes[STATS_KEY]) stats = changes[STATS_KEY].newValue || {};
      if (changes[RARE_KEY]) {
        rareMet = (changes[RARE_KEY].newValue && changes[RARE_KEY].newValue.words) || {};
        if (!$('s-rare').hidden) renderRare();
      }
      // Our own write: words is already current, and redrawing the card would reset
      // the revealed side. A foreign one is accepted, and current is moved to the new array.
      var ownWrite = pendingSelfWrites > 0;
      if (changes[WORDS_KEY] && !ownWrite) {
        words = changes[WORDS_KEY].newValue || [];
        relinkCurrent();
      }
      if (changes[SETTINGS_KEY]) {
        settings = changes[SETTINGS_KEY].newValue || {};
        applyTheme(settings.theme);
      }
      if (!changes[WORDS_KEY] && !changes[STATS_KEY]) return;
      renderHeader();
      if (!$('s-list').hidden) renderList();
      if (!$('s-stats').hidden) renderStats();
      if (!$('s-cards').hidden && changes[WORDS_KEY] && !ownWrite) renderCard();
    });
  } catch (e) { /* test stand without onChanged */ }
}

boot();
