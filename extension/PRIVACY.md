# Privacy Policy - Subtitle Translator

_Last updated: 2026-12-22 (version 1.21.1)_

## Summary

Subtitle Translator does not collect, transmit, or sell any personal data.
There is no analytics and no tracking, and the extension itself sends nothing to the
developer. The only developer-run thing is an optional feedback page on the
developer's website, opened when you remove the extension (see below).

## What the extension stores

Everything below is stored locally in your browser via `chrome.storage.local`.
It never leaves your device and is removed when you uninstall the extension.

- **Settings**: display options, target language and interface language.
- **Your saved word list.** Each entry you save keeps the word or phrase, its
  translation, the subtitle line it came from, the date, and the **hostname** of the
  site you were watching (for example `example.com`). Page titles are never stored.
  Words saved from subtitles never store the page address. Words you save with the
  **“Translate on websites”** feature (on for new installs, see below) also keep the
  **address of the page** you saved them on, next to the sentence they came from,
  so you can go back to it; nothing is saved until you press Save. You can see the
  whole list in the popup, export it to CSV, remove single entries, or clear it.
- **A journal of rare words you met**, kept only while the optional **“Rare words”**
  setting is on (off by default): each rare English word shown in the subtitles, how
  many times you met it, the date you first met it, one subtitle line where it
  appeared, its translation and the hostname of the site. It is capped at 1500 words
  and is shown on the study page so you can add words to your cards.
- **A cache of phrase translations**, so the same subtitle line is not translated
  twice. It holds the recent phrases and their translations and is capped in size.
- **Review progress** for the flashcards: how many times you answered an entry
  correctly and when it is due next.
- **A counter of how often you have seen each word**, kept only while the optional
  “Mark rare words” setting is on. It is a plain word-to-number tally, capped at a
  few thousand entries, used to decide whether a word is still new to you. It records
  no sentences, no timestamps and no sites, it is never included in the backup below,
  and turning the setting off stops it. It exists so that “rare” can mean rare for
  you rather than rare in someone else's corpus, and so the feature works in every
  supported language rather than English alone.
- **Typing translation settings** (since 1.21.0): whether typing translation and its
  auto mode are on, the "from" and "to" languages, a few recently used languages, the
  sites where you switched it off, the sites where a message needs a second Enter to be
  sent, and the translation language you picked for a chat. A chat is kept as a short
  hash of the chat part of its address (8 characters, up to 300 chats), not as the
  address in readable form. **The text you type is never stored.**

### Keyboard shortcuts

If you change a keyboard shortcut in the popup, your key assignments (only the ones
that differ from the defaults, such as `explain: Ctrl+Shift+X`) are stored in
`chrome.storage.sync`, so Chrome carries them to your other computers the same way it
syncs bookmarks. They contain no text you read or saved.

### The one thing that can leave your device

The study page has a **“Backup to your Chrome account”** button. It is off by
default and nothing happens unless you press it. When you do, your word list is
copied into Chrome's synced storage, which means Google syncs it to the other
computers where you are signed in to the same Chrome profile, the same way Chrome
syncs your bookmarks. Google's handling of that data is governed by the
[Google Privacy Policy](https://policies.google.com/privacy). Press **Restore** on
another computer to bring the list back, and clear it by backing up an empty list.
The developer never receives this data.

## What is on after install

A new install of version 1.21.0 or later starts with typing translation (its key; auto
mode stays off), **“Translate on websites”** and **“Skip ads in videos”** already on.
If you updated from an earlier version, these keep the settings you had. Each of them
can be switched off in the popup.

When the browser itself is in English, a new install and “Reset settings” look at the
list of languages in your browser settings and take the first supported one that is not
English as the language subtitles are translated into. Only that one choice is saved, on
your device; the list is neither stored nor sent.

## How translation works

- **Word translations and AI explanations** are performed entirely **on your device**
  by Chrome's built-in AI APIs (Translator API and Prompt API). Subtitle text processed
  this way is not sent over the network.
- **"Translate page" (right-click menu, since 1.20.0)** translates the visible text
  blocks of the page you are on, under each paragraph, only when you choose it from the
  right-click menu, and removes the translation when you choose "Remove page
  translation". It always uses Chrome's on-device Translator - never DeepL, even if you
  entered a DeepL key - so the page text does not leave your device. Nothing from the
  page is stored.
- **Typing translation (since 1.21.0)** works only when you use it: you press its key
  (Alt+T by default) in a text field, or you turned on its auto mode and type in a chat
  box. Then the extension reads the text of that one field and translates it **on your
  device** with Chrome's built-in Translator (the built-in Language Detector tells which
  language you wrote in). The translation and a back-translation into your language are
  shown in a small line next to the field; the translation is written into the field
  when you press the key, or in auto mode when you press Enter, and then Enter sends it
  through the site's own send action - the site handles it like any message you send
  there. The extension does not send the typed text over the network and does not store
  it. It does not work in and does not read fields the page marks as password, email,
  phone, number, search, payment, address, sign-in or one-time code (by field type,
  autocomplete, inputmode, role or field name), code editors, Google Docs, or sites
  where you switched it off. A field without such a mark counts as an ordinary text
  field. "Copy translation" puts the translation on your clipboard only
  when you click it. A small script that starts with every page (`typing-early.js`)
  only listens for key presses and hands them to typing translation; it reads no page
  content and sends nothing. A language pack that is not on your device yet is
  downloaded only when you ask for it (the key, Enter or "Download" in the line).
- **Other meanings of a word and "Meaning in context" (since 1.21.0):** the extra
  meanings under a word's translation are asked from the same on-device Translator (the
  word on its own and, for English words, "to ..." / "the ..."); "Meaning in context"
  uses the on-device Prompt API, as Alt+E does. Nothing of this leaves your device.
- **"Download translation" on the welcome page (since 1.21.0)** asks Chrome to download
  its language pack for on-device translation, the same pack Chrome would download on
  first use. Chrome downloads it itself; the extension sends nothing with it.
- **Optional DeepL integration:** if you enter your own DeepL API key, subtitle
  phrases - and, if you use “Translate on websites”, a phrase you selected on a page and
  asked to translate, and the sentence around it when you save the word - are sent to
  DeepL's servers for translation, using your key, only at the moment a phrase needs to
  be translated. There is no key by default, so DeepL is not used, and this is
  controlled entirely by you. DeepL's processing is governed by the
  [DeepL Privacy Policy](https://www.deepl.com/privacy). Your key is stored locally
  in `chrome.storage.local` and is sent only to DeepL's official API endpoints.

- **"Skip ads in videos" on YouTube (on for new installs):** with it on, the
  extension also hides YouTube's ad blocks on youtube.com pages (promoted items in the
  feed and search, ads next to the player) with a page style; nothing is blocked on the
  network and no request is made for this. With it on (or when you
  press its key on a YouTube video), the first 4 characters of a SHA-256 hash of the YouTube
  video id go to SponsorBlock (`sponsor.ajay.app`) to fetch the sponsor segments other
  viewers marked for videos with that hash prefix; the extension then picks this video's
  segments on your device. The video id itself, your history and the page address are
  never sent. SponsorBlock's handling of requests is governed by its own policy
  (https://sponsor.ajay.app). No permission is needed for this: it is an ordinary
  request from the extension's service worker. YouTube's own ads are skipped locally,
  in the page, without any network request.

So the only things that ever leave your device are the DeepL phrases described above
(only with your own DeepL key), with ad skip on, that 4-character hash prefix, and, when
you remove the extension, the extension version in the feedback page link (plus the
feedback form, only if you choose to send it; see "When you remove the extension").

## Permissions

- **Access to all websites** (`<all_urls>`): the extension works on any website
  with an HTML5 video player and subtitles; the list of such sites cannot be known
  in advance, and selected-text and typing translation work on any site too. The
  content script loads on every page and looks for a `<video>` element. With
  **“Translate on websites”** on (on for new installs), on any page it also looks at
  the text you select yourself (and only that text and the sentence around it) to
  offer a translation; nothing is read or stored until you select something, and
  nothing is saved until you press Save.

  On a page that does have a video, the extension reads the subtitle track. Players
  that draw subtitles with their own markup instead of a `<track>` have no standard
  way to be found, so for the first 30 seconds the extension samples short text
  nodes positioned inside the video frame to identify which one changes like
  subtitles. Only text inside the video area is looked at, it is used only to pick
  that element, and it is never stored or transmitted. Nothing else on the page is
  read, collected, or sent anywhere. When you choose **"Translate page"** in the
  right-click menu, the extension reads the text of that page to translate it on your
  device; it reads nothing else and stores nothing. If typing translation is on (on
  for new installs), the content script also looks at the text of the ordinary text
  field you are typing in, to decide whether to show its line; that text stays in the
  tab's memory and is translated on your device only when you press its key there or
  while auto mode shows its line for that field. Fields the page marks as password,
  email, phone, number, search, payment, address, sign-in or one-time code (by field
  type, autocomplete, inputmode, role or field name), code editors and Google Docs are
  not read for this; a field without such a mark counts as an ordinary text field. No
  other page text is read for this.
- **contextMenus**: adds the single right-click item "Translate page" / "Remove page
  translation". It gives the extension no access to page content by itself.
- **storage**: saving your settings and word list locally; `storage.sync` for the
  user-initiated word list backup and for changed keyboard shortcuts.
- **activeTab**: used for one thing only - reading the hostname of the tab you are
  looking at, so the popup can offer a per-site on/off switch and show which sites
  you have switched off. It is granted only while you have the popup open, and no
  page content is read through it.
- **api.deepl.com / api-free.deepl.com**: used only for the optional DeepL
  integration described above.

### “Share with a friend”

The popup's **“Share with a friend”** button only copies a short message with a
link to the store you installed the extension from to your clipboard when you click
it. It sends nothing itself; you paste and send the message wherever you want.

### Review request

After a day of use, once your word list has 3 saved words, the popup may ask once
(and, if you choose “Later”, once more at 30 words) for a rating in the store
you installed it from. It uses only the local count of your word list and a local date of install or
update; nothing is sent anywhere. “Rate” opens the store's review page.

### When you remove the extension

When the extension is removed, Chrome opens the developer's feedback page
(`https://yaroslavkostyk.space/subtitle-translator/uninstall/`). The only thing in
the link is the extension version (for example `?v=1.20.0`); the extension sends
nothing else. The page is a website on the developer's site, separate from the
extension, and its form is optional. If you send the form, the chosen reason, the
site you say it did not work on (picked from a short list or typed in, up to 80
characters; the extension does not fill it in), the optional comment (up to 600
characters), the extension version and the language the feedback page was shown in (the
page picks it from your browser languages) are stored by the site's host, Netlify;
Netlify also records the sender's IP address, browser user agent and referring page
with each answer. The answers are used only to
improve the extension.

## Contact

Questions about this policy: see the developer contact on the Chrome Web Store listing.

---

# Политика конфиденциальности (RU)

Расширение не собирает, не передаёт и не продаёт персональные данные. Аналитики и
трекинга нет, само расширение разработчику ничего не отправляет. Единственное, что
ведёт разработчик, - необязательная страница отзыва на его сайте, которая
открывается при удалении расширения (см. ниже).

Если включена опция «Отмечать редкие слова», расширение считает, сколько раз вам
встретилось каждое слово: обычный счётчик «слово - число», не более нескольких тысяч
записей. Ни предложений, ни времени, ни адресов сайтов в нём нет, в копию для
синхронизации он не попадает, а выключение опции его останавливает. Нужен он затем,
чтобы «редкое» значило «редкое именно для вас», и чтобы функция работала на всех
поддерживаемых языках, а не только на английском.

Если включена опция «Редкие слова» (по умолчанию выключена), расширение ведёт
журнал редких английских слов из субтитров: слово, сколько раз встретилось, дата
первой встречи, одна реплика с ним, перевод и домен сайта - не больше 1500 слов,
только локально. Его показывает страница тренажёра.

У новой установки версии 1.21.0 и новее сразу включены перевод набора (по клавише;
авторежим выключен), «Перевод на сайтах» и «Пропуск рекламы в роликах». У тех, кто
обновился с прежней версии, эти настройки остаются как были. Каждую из них можно
выключить в окошке расширения.

Если сам браузер на английском, новая установка и «Сброс настроек» смотрят список
языков в настройках браузера и берут первый поддерживаемый неанглийский как язык
перевода субтитров. Сохраняется только этот выбор, на устройстве; сам список не
хранится и никуда не отправляется.

Настройки, список сохранённых слов и кэш переводов фраз хранятся локально
(`chrome.storage.local`) и удаляются вместе с расширением. В записи о слове лежат
само слово, перевод, реплика-пример, дата и домен сайта, на котором вы его сохранили
(например `example.com`); заголовки страниц не сохраняются. Адрес страницы
сохраняется только у слов, сохранённых функцией «Перевод на сайтах» (у новой установки
включена, см. выше), - вместе с предложением, из которого слово взято, и только после
нажатия «Сохранить». Переназначенные горячие клавиши (только отличия от значений по
умолчанию) лежат в `chrome.storage.sync`, и Chrome переносит их на другие ваши
компьютеры, как закладки; текста в них нет.
Перевод слов и объяснения ИИ выполняются на устройстве встроенными API Chrome -
текст субтитров в сеть не уходит.

«Перевод набора» (с 1.21.0) работает, только когда вы им пользуетесь: нажали его
клавишу (по умолчанию Alt+T) в поле ввода или включили авторежим и печатаете в поле
чата. Тогда расширение переводит текст этого одного поля на устройстве
встроенным переводчиком Chrome (язык текста узнаёт встроенный детектор языка Chrome).
Перевод и обратный перевод на ваш язык показываются в строке рядом с полем; в поле
перевод записывается по клавише, а в авторежиме - по Enter, и тогда Enter отправляет
его штатной отправкой сайта: сайт обрабатывает его как любое ваше сообщение. Набранный
текст расширение в сеть не отправляет и не сохраняет. В полях, которые страница помечает
как пароль, почту, телефон, число, поиск, оплату, адрес, вход на сайт или одноразовый
код (по типу поля, autocomplete, inputmode, role или имени поля), в редакторах кода, в
Google Docs и на сайтах, где вы его выключили, перевод набора не работает и текст не
читает. Поле без такой пометки расширение считает обычным полем ввода.
Пока перевод набора включён, расширение смотрит на текст обычного поля, в котором вы
печатаете, чтобы понять, показывать ли строку; этот текст остаётся в памяти вкладки.
«Скопировать перевод» кладёт перевод в буфер обмена только по вашему клику. Маленький
скрипт, который стартует вместе со страницей (`typing-early.js`), только слушает
нажатия клавиш и передаёт их переводу набора; содержимое страницы он не читает и ничего
не отправляет. Языковой пакет, которого ещё нет на устройстве, скачивается только по
вашему действию (клавиша, Enter или «Скачать» в строке).

Для перевода набора локально хранятся его настройки: включён ли он и авторежим, языки
«с какого» и «на какой», несколько недавних языков, сайты, где вы его выключили, сайты,
где сообщение уходит вторым Enter, и язык перевода, выбранный для чата. Чат хранится не
адресом в открытом виде, а коротким хешем части адреса (8 знаков, не больше 300 чатов).
Набранный текст не хранится никогда.

Другие значения слова под переводом спрашиваются у того же переводчика на устройстве
(слово само по себе, у английских слов - «to ...» / «the ...»), а кнопка «По смыслу»
работает через Prompt API на устройстве, как Alt+E. Ничего из этого с устройства не
уходит. Кнопка «Скачать перевод» на странице приветствия просит Chrome скачать его
языковой пакет для перевода на устройстве - тот же, что Chrome скачал бы при первом
переводе; скачивает его сам Chrome, расширение при этом ничего не отправляет.

Пункт «Перевести страницу» в меню правой кнопки (с 1.20.0) переводит видимые блоки
текста страницы и ставит перевод под каждым абзацем - только когда вы сами выбрали
этот пункт; «Убрать перевод страницы» возвращает страницу как была. Перевод делает
только встроенный переводчик Chrome на устройстве, никогда DeepL - даже если вы
вписали ключ DeepL, - поэтому текст страницы с устройства не уходит. Со страницы
ничего не сохраняется.

Контент-скрипт загружается на каждой странице и ищет на ней `<video>`. Если включён
«Перевод на сайтах» (у новой установки включён), на любой странице он ещё смотрит на
текст, который вы сами выделили, и на предложение вокруг него; пока ничего не выделено,
ничего не читается. Если включён «Перевод набора» (у новой установки включён), он ещё
смотрит на текст обычного поля, в котором вы печатаете, чтобы понять, показывать ли
строку, а переводит его, только когда вы нажали в нём клавишу перевода или авторежим
показывает у этого поля свою строку. Поля, которые страница помечает как пароль, почту,
телефон, число, поиск, оплату, адрес, вход на сайт или одноразовый код (по типу поля,
autocomplete, inputmode, role или имени поля), редакторы кода и Google Docs он для этого
не читает; поле без такой пометки считается обычным. Остальной текст страницы для этого
не читается. Если видео есть, а плеер рисует субтитры своей
разметкой вместо `<track>`, расширение первые 30 секунд присматривается к коротким
текстовым узлам внутри кадра, чтобы понять, какой из них ведёт себя как субтитры.
Этот текст никуда не сохраняется и не передаётся.

На странице тренажёра есть кнопка «Копия в аккаунте Chrome». По умолчанию она
ничего не делает: пока вы её не нажали, список никуда не уходит. После нажатия
список копируется в синхронизируемое хранилище браузера - Google разносит его
по другим компьютерам с тем же профилем Chrome, ровно как закладки. Обработка
на стороне Google регулируется политикой конфиденциальности Google. Разработчик
этих данных не получает.

Если вы сами вписали ключ DeepL, фразы субтитров - и фраза, которую вы выделили на
сайте и попросили перевести функцией «Перевод на сайтах», и предложение вокруг неё,
когда вы сохраняете слово, - отправляются на серверы DeepL для перевода - только в
момент перевода и только по вашему ключу. По умолчанию ключа нет, и DeepL не
используется. Обработка на стороне DeepL регулируется их политикой
конфиденциальности.

Если включён «Пропуск рекламы в роликах» (у новой установки включён) или нажата его клавиша
на ролике YouTube, в SponsorBlock (`sponsor.ajay.app`) уходят первые 4 знака хэша
SHA-256 от id ролика - так сервер отдаёт отмеченные зрителями рекламные вставки всех
роликов с этим префиксом, а свой ролик расширение выбирает уже на устройстве. Сам id
ролика, история и адрес страницы не отправляются никогда. Собственную рекламу YouTube
расширение пропускает прямо на странице, без запросов в сеть. Итого с устройства
уходят только фразы в DeepL (с вашим ключом), при включённом пропуске рекламы - этот
префикс хэша из 4 знаков, а при удалении расширения - его версия в ссылке страницы
отзыва (и форма отзыва, только если вы сами её отправите; см. «При удалении расширения»).

Расширение просит доступ ко всем сайтам, потому что плеер с субтитрами может быть
на любом из них, а перевод выделенного текста и перевод набора работают на любом
сайте (что именно читается, описано выше). Разрешение `activeTab` используется ровно
для одного: узнать имя домена текущей вкладки, чтобы в окошке расширения работал
выключатель «на этом сайте». Оно выдаётся только пока окошко открыто, и содержимое
страницы через него не читается. Разрешение `contextMenus` добавляет один пункт в меню
правой кнопки («Перевести страницу» / «Убрать перевод страницы») и само по себе
доступа к содержимому страниц не даёт.

При включённом «Пропуске рекламы в роликах» расширение также прячет рекламные блоки
на страницах youtube.com (продвигаемые ролики в ленте и поиске, реклама рядом с
плеером) стилем страницы - без блокировки запросов и без обращений в сеть.

## «Поделиться с другом»

Кнопка «Поделиться с другом» в окошке расширения только копирует по клику короткое
сообщение со ссылкой на магазин, из которого оно установлено, в буфер обмена. Сама она ничего не
отправляет - сообщение вставляете и отправляете вы.

## Просьба об отзыве

Через сутки после установки или обновления, когда в копилке 3 слова, окошко
расширения может один раз (а после «Позже» - ещё раз, на 30 словах) попросить
оценку в магазине, из которого оно установлено. Для этого используется только локальное число слов в
копилке и локальная дата установки или обновления; никуда ничего не уходит.
«Оценить» открывает страницу отзывов магазина.

## При удалении расширения

Когда расширение удаляют, Chrome открывает страницу отзыва разработчика
(`https://yaroslavkostyk.space/subtitle-translator/uninstall/`). В ссылке только
версия расширения (например, `?v=1.20.0`), больше расширение ничего не отправляет.
Страница - сайт на сайте разработчика, отдельный от расширения, и форма на ней
необязательна. Если вы её отправите, выбранная причина, сайт, на котором, по вашим
словам, не работало (из короткого списка или вписанный вами, до 80 знаков; само
расширение его не подставляет), необязательный комментарий (до 600 знаков), версия
расширения и язык, на котором показана страница отзыва (она выбирает его по языкам
браузера), сохраняются у хостинга сайта - Netlify; вместе с каждым ответом Netlify
записывает IP-адрес отправителя, user agent браузера и страницу, с которой пришли. Ответы используются только для улучшения
расширения.
