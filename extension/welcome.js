// Welcome page: opens once after install.

'use strict';

// UI language - the choice in the popup or the browser language (ui-lang.js).
var LANG = SubtitleUiLang.current;

var S_RU = {
  title: 'Subtitle Translator установлен',
  sub: 'Учи любой язык в любую сторону, пока смотришь. Вот всё, что нужно знать:',
  s1h: '1. Открой видео с субтитрами',
  s1: '<p>Любой сайт с HTML5-плеером: YouTube, Netflix, Twitch, онлайн-кинотеатры, локальные файлы. Включи субтитры в самом плеере - расширение подхватит их автоматически.</p><p>Плееры с защищённым видео тоже подходят: субтитры расширение читает из разметки страницы, а не из потока.</p><p>Если на каком-то сайте расширение мешает - выключи его там одной кнопкой: иконка расширения → «На этом сайте».</p><p>Для локальных файлов включи «Разрешить открывать локальные файлы»: chrome://extensions → Subtitle Translator → Сведения.</p>',
  s2h: '2. Наводи, кликай, выделяй',
  s2: '<p><b>Наведение</b> на слово - перевод с фразой целиком.</p><p><b>Клик</b> - слово уходит в копилку и подчёркивается в субтитрах. <b>Повторный клик</b> - убирает его обратно.</p><p><b>Протяжка мышью по нескольким словам</b> - в копилку уходит целая фраза с переводом: то, что нужно для идиом и устойчивых оборотов. Список, поиск, удаление и экспорт - в окошке расширения (иконка на панели).</p><p><b>Кнопка «Тренажёр и экспорт»</b> открывает отдельную страницу: карточки с интервальным повторением, статистика и выгрузка в CSV, Excel, Anki или PDF.</p>',
  s3h: '3. Горячие клавиши',
  s3mac: 'На Mac клавиша Alt - это Option (⌥).',
  // Keys are filled in from the key map (keymap.js): here only what they do.
  s3keys: {
    mode: 'режим: тултип → двойные субтитры → выкл.',
    replay: 'повторить реплику (сразу после смены - предыдущую).',
    saveLine: 'сохранить всю реплику как фразу.',
    undo: 'отменить последнее сохранение или удаление.',
    explain: '<b>при открытом тултипе</b> (наведи на слово): объяснение реплики ИИ - идиомы, сленг.',
    speak: 'произнести слово под курсором, а без тултипа - всю реплику.',
    adSkip: 'пропустить рекламу: рекламу YouTube или вставку блогера, если её отметили зрители в SponsorBlock.'
  },
  s3tail: '<p>Любую клавишу можно сменить: окошко расширения → «Горячие клавиши».</p><p>⚙ на видео - язык субтитров и язык перевода, размер, отступ, подложка, угол кнопок, перевод фразы в тултипе, пауза при наведении, перевод у сохранённых слов, отметка редких слов, список слов с экспортом в CSV.</p>',
  s4h: '4. Совет: ключ DeepL',
  s4: '<p>Бесплатный ключ DeepL API (500 тыс. символов/мес) делает перевод фраз идиомным - «dirty pool» перестаёт быть про бассейн. Взять: deepl.com → API → Free. Вставить: окошко расширения → DeepL API key.</p><p>DeepL не обслуживает часть стран и отвечает ошибкой 451. Ключ при этом сохраняется, но работать начнёт только через VPN; без него фразы переводит Chrome.</p>',
  foot: 'Перевод слов работает на устройстве (Chrome 138+). Кнопка «Скачать перевод» на этой странице скачивает пакет {pair}. Для видео на другом языке нужен свой пакет: открой ⚙ на видео, и загрузка начнётся сама.',
  // 1.20: "Five quick steps". The key of step 4 is filled in by paintSteps() from keymap.js.
  steps: 'Пять быстрых шагов:',
  st1h: 'Открой видео с субтитрами',
  st1: 'Зайди на YouTube, выбери ролик и включи субтитры в самом плеере.',
  st2h: 'Наведи на слово',
  st2: 'Перевод появится прямо над ним, вместе с фразой целиком.',
  st3h: 'Кликни, чтобы сохранить',
  st3: 'Слово уйдёт в копилку вместе с предложением. Повторный клик уберёт его обратно.',
  st4h: 'Нажми',
  st4: 'Сначала наведи на слово: ИИ на устройстве объяснит реплику - идиомы, сленг.',
  st4mac: 'На Mac это Option+E.',
  st5h: 'Нужен Chrome 138 или новее',
  st5: 'Перевод работает на устройстве. Нажми «Скачать перевод» под шагами: Chrome скачает языковую модель - это может занять пару минут, потом работает и без интернета.',
  dlT: 'Перевод на этом компьютере',
  dlS: 'Скачай пакет {pair}, и наведение на слово заработает сразу. Для видео на другом языке нужен свой пакет: он скачается, когда откроешь ⚙ на видео.',
  dlGo: 'Скачать перевод',
  dlBusy: 'Скачивается…',
  dlDoneT: 'Перевод скачан',
  dlDoneS: 'Наведи на слово в строке ниже.',
  dlRetry: 'Ещё раз',
  dlFail: 'Не удалось скачать. Проверь интернет и попробуй ещё раз.',
  dlNoApi: 'Нужен Chrome 138 или новее на компьютере: в этом браузере перевод на устройстве недоступен.',
  dlNoPair: 'Chrome не умеет переводить эту пару языков на этом устройстве.',
  dlDenied: 'Chrome не разрешил загрузку. Попробуй ещё раз.',
  dlNoSpace: 'Не хватает места на диске. Освободи место и попробуй ещё раз.',
  dlHint: 'Скачай перевод и наведи на слово.',
  dlTipFail: 'Не удалось перевести.',
  more: 'Ещё',
  support: '♥ Расширение бесплатное. Понравилось - поддержи разработку на Boosty'
};

var S_EN = {
  title: 'Subtitle Translator installed',
  sub: 'Learn any language, in either direction, while you watch. Everything you need to know:',
  s1h: '1. Open a video with subtitles',
  s1: '<p>Any site with an HTML5 player: YouTube, Netflix, Twitch, streaming sites, local files. Turn subtitles on in the player itself - the extension picks them up automatically.</p><p>Players with protected video work too: subtitles are read from the page markup, not from the video stream.</p><p>If the extension gets in the way on some site, switch it off there with one button: extension icon → “On this site”.</p><p>For local files, enable “Allow access to file URLs”: chrome://extensions → Subtitle Translator → Details.</p>',
  s2h: '2. Hover, click, select',
  s2: '<p><b>Hover</b> a word - translation plus the whole phrase.</p><p><b>Click</b> - the word goes to your word list and gets underlined in subtitles. <b>Click again</b> to remove it.</p><p><b>Drag across several words</b> - the whole phrase goes to the list with its translation: exactly what you need for idioms and set expressions.</p><p>The example above translates into your language; change it in the ⚙ menu on the video. The list itself - search and removal - lives in the extension popup (toolbar icon).</p><p>The <b>“Study and export”</b> button opens a separate page: flashcards with spaced repetition, stats, and export to CSV, Excel, Anki or PDF.</p>',
  s3h: '3. Hotkeys',
  s3mac: 'On Mac, Alt is the Option (⌥) key.',
  s3keys: {
    mode: 'mode: tooltip → dual subtitles → off.',
    replay: 'replay the line (right after a change - the previous one).',
    saveLine: 'save the whole line as a phrase.',
    undo: 'undo the last save or removal.',
    explain: '<b>with a tooltip open</b> (hover a word first): AI explanation of the line - idioms, slang.',
    speak: 'speak the hovered word, or the whole line if no tooltip is open.',
    adSkip: 'skip ad: a YouTube ad, or a sponsor segment if viewers marked it in SponsorBlock.'
  },
  s3tail: '<p>Every key can be changed: extension popup → “Keyboard shortcuts”.</p><p>⚙ on the video - subtitle language and target language, size, offset, backdrop, buttons corner, phrase translation in the tooltip, pause on hover, translation next to saved words, rare-word marks, and the word list with CSV export.</p>',
  s4h: '4. Tip: DeepL key',
  s4: '<p>A free DeepL API key (500k chars/month) makes phrase translation idiom-aware. Get it: deepl.com → API → Free. Paste it: extension popup → DeepL API key.</p><p>DeepL does not serve some countries and answers with error 451. The key is still saved, but it will only work through a VPN; without one Chrome translates phrases.</p>',
  foot: 'Word translation runs on your device (Chrome 138+). The “Download translation” button on this page downloads the {pair} pack. A video in another language needs its own pack: open ⚙ on the video and the download starts by itself.',
  steps: 'Five quick steps:',
  st1h: 'Open a video with subtitles',
  st1: 'Go to YouTube, pick a video and turn subtitles on in the player.',
  st2h: 'Hover a word',
  st2: 'The translation shows up right over it, together with the whole phrase.',
  st3h: 'Click to save',
  st3: 'The word goes to your word list with its sentence. Click again to take it back out.',
  st4h: 'Press',
  st4: 'Hover a word first: an on-device AI explains the line - idioms, slang.',
  st4mac: 'On Mac it is Option+E.',
  st5h: 'Chrome 138 or newer',
  st5: 'Translation runs on your device. Press “Download translation” below the steps: Chrome downloads a language model - it can take a couple of minutes, after that it works offline.',
  dlT: 'Translation on this computer',
  dlS: 'Download the {pair} pack, and hovering a word works right away. A video in another language needs its own pack: it downloads when you open ⚙ on the video.',
  dlGo: 'Download translation',
  dlBusy: 'Downloading…',
  dlDoneT: 'Translation downloaded',
  dlDoneS: 'Hover a word in the line below.',
  dlRetry: 'Try again',
  dlFail: 'Could not download. Check your internet and try again.',
  dlNoApi: 'This needs Chrome 138 or newer on a computer: on-device translation is not available in this browser.',
  dlNoPair: 'Chrome cannot translate this language pair on this device.',
  dlDenied: 'Chrome did not allow the download. Try again.',
  dlNoSpace: 'Not enough disk space. Free some space and try again.',
  dlHint: 'Download the translation, then hover a word.',
  dlTipFail: 'Could not translate.',
  more: 'More',
  support: '♥ The extension is free. If it helps you - support it on Boosty'
};

var S_UK = {
  title: 'Subtitle Translator встановлено',
  sub: 'Вивчай будь-яку мову в будь-який бік, поки дивишся. Ось усе, що треба знати:',
  s1h: '1. Відкрий відео із субтитрами',
  s1: '<p>Будь-який сайт з HTML5-плеєром: YouTube, Netflix, Twitch, онлайн-кінотеатри, локальні файли. Увімкни субтитри в самому плеєрі - розширення підхопить їх автоматично.</p><p>Плеєри із захищеним відео теж підходять: субтитри розширення читає з розмітки сторінки, а не з потоку.</p><p>Якщо на якомусь сайті розширення заважає - вимкни його там однією кнопкою: іконка розширення → «На цьому сайті».</p><p>Для локальних файлів увімкни «Дозволити доступ до URL-адрес файлів»: chrome://extensions → Subtitle Translator → Докладніше.</p>',
  s2h: '2. Наводь, клікай, виділяй',
  s2: '<p><b>Наведення</b> на слово - переклад разом із фразою.</p><p><b>Клік</b> - слово потрапляє до скарбнички й підкреслюється в субтитрах. <b>Повторний клік</b> - прибирає його назад.</p><p><b>Протягни мишею по кількох словах</b> - до скарбнички піде ціла фраза з перекладом: саме те, що потрібно для ідіом і сталих зворотів. Список, пошук, видалення й експорт - у віконці розширення (іконка на панелі).</p><p><b>Кнопка «Тренажер»</b> відкриває окрему сторінку: картки з інтервальним повторенням, тест, статистика й вивантаження в CSV, Excel, Anki чи PDF.</p>',
  s3h: '3. Гарячі клавіші',
  s3mac: 'На Mac клавіша Alt - це Option (⌥).',
  s3keys: {
    mode: 'режим: підказка → подвійні субтитри → вимк.',
    replay: 'повторити репліку (одразу після зміни - попередню).',
    saveLine: 'зберегти всю репліку як фразу.',
    undo: 'скасувати останнє збереження чи видалення.',
    explain: '<b>коли відкрита підказка</b> (наведи на слово): пояснення репліки від ШІ - ідіоми, сленг.',
    speak: 'вимовити слово під курсором, а без підказки - всю репліку.',
    adSkip: 'пропустити рекламу: рекламу YouTube або вставку блогера, якщо її позначили глядачі в SponsorBlock.'
  },
  s3tail: '<p>Будь-яку клавішу можна змінити: віконце розширення → «Гарячі клавіші».</p><p>⚙ на відео - мова субтитрів і мова перекладу, розмір, відступ, підкладка, кут кнопок, переклад фрази в підказці, пауза під час наведення, переклад біля збережених слів, позначка рідкісних слів, список слів з експортом у CSV.</p>',
  s4h: '4. Порада: ключ DeepL',
  s4: '<p>Безкоштовний ключ DeepL API (500 тис. символів/міс) робить переклад фраз ідіоматичним - «dirty pool» перестає бути про басейн. Узяти: deepl.com → API → Free. Вставити: віконце розширення → DeepL API key.</p><p>DeepL не обслуговує частину країн і відповідає помилкою 451. Ключ при цьому зберігається, але працюватиме лише через VPN; без нього фрази перекладає Chrome.</p>',
  foot: 'Переклад слів працює на пристрої (Chrome 138+). Кнопка «Завантажити переклад» на цій сторінці завантажує пакет {pair}. Для відео іншою мовою потрібен свій пакет: відкрий ⚙ на відео, і завантаження почнеться саме.',
  steps: 'П’ять швидких кроків:',
  st1h: 'Відкрий відео із субтитрами',
  st1: 'Зайди на YouTube, обери ролик і ввімкни субтитри в самому плеєрі.',
  st2h: 'Наведи на слово',
  st2: 'Переклад з’явиться просто над ним, разом із фразою.',
  st3h: 'Клікни, щоб зберегти',
  st3: 'Слово піде до скарбнички разом із реченням. Повторний клік прибере його назад.',
  st4h: 'Натисни',
  st4: 'Спочатку наведи на слово: ШІ на пристрої пояснить репліку - ідіоми, сленг.',
  st4mac: 'На Mac це Option+E.',
  st5h: 'Потрібен Chrome 138 або новіший',
  st5: 'Переклад працює на пристрої. Натисни «Завантажити переклад» під кроками: Chrome завантажить мовну модель - це може тривати пару хвилин, потім працює й без інтернету.',
  dlT: 'Переклад на цьому комп’ютері',
  dlS: 'Завантаж пакет {pair}, і наведення на слово запрацює одразу. Для відео іншою мовою потрібен свій пакет: він завантажиться, коли відкриєш ⚙ на відео.',
  dlGo: 'Завантажити переклад',
  dlBusy: 'Завантажується…',
  dlDoneT: 'Переклад завантажено',
  dlDoneS: 'Наведи на слово в рядку нижче.',
  dlRetry: 'Ще раз',
  dlFail: 'Не вдалося завантажити. Перевір інтернет і спробуй ще раз.',
  dlNoApi: 'Потрібен Chrome 138 або новіший на комп’ютері: у цьому браузері переклад на пристрої недоступний.',
  dlNoPair: 'Chrome не вміє перекладати цю пару мов на цьому пристрої.',
  dlDenied: 'Chrome не дозволив завантаження. Спробуй ще раз.',
  dlNoSpace: 'Не вистачає місця на диску. Звільни місце й спробуй ще раз.',
  dlHint: 'Завантаж переклад і наведи на слово.',
  dlTipFail: 'Не вдалося перекласти.',
  more: 'Ще',
  support: '♥ Розширення безкоштовне. Сподобалося - підтримай розробку на Boosty'
};

var S_ES = {
  title: 'Subtitle Translator instalado',
  sub: 'Aprende cualquier idioma, en cualquier dirección, mientras ves vídeos. Esto es todo lo que necesitas saber:',
  s1h: '1. Abre un vídeo con subtítulos',
  s1: '<p>Cualquier sitio con un reproductor HTML5: YouTube, Netflix, Twitch, plataformas de streaming, archivos locales. Activa los subtítulos en el propio reproductor - la extensión los detecta sola.</p><p>Los reproductores con vídeo protegido también sirven: los subtítulos se leen del código de la página, no del flujo de vídeo.</p><p>Si en algún sitio la extensión molesta, desactívala allí con un botón: icono de la extensión → «En este sitio».</p><p>Para archivos locales, activa «Permitir acceso a URLs de archivo»: chrome://extensions → Subtitle Translator → Detalles.</p>',
  s2h: '2. Pasa el ratón, haz clic, selecciona',
  s2: '<p><b>Pasa el ratón</b> por una palabra - traducción y la frase completa.</p><p><b>Clic</b> - la palabra va a tu lista y se subraya en los subtítulos. <b>Otro clic</b> la quita.</p><p><b>Arrastra sobre varias palabras</b> - la frase entera va a la lista con su traducción: justo lo que necesitas para modismos y expresiones hechas.</p><p>El ejemplo de arriba traduce a tu idioma; puedes cambiarlo en el menú ⚙ del vídeo. La lista en sí - búsqueda y borrado - está en la ventana de la extensión (icono de la barra).</p><p>El botón <b>«Estudiar y exportar»</b> abre una página aparte: tarjetas con repaso espaciado, estadísticas y exportación a CSV, Excel, Anki o PDF.</p>',
  s3h: '3. Atajos de teclado',
  s3mac: 'En Mac, Alt es la tecla Option (⌥).',
  s3keys: {
    mode: 'modo: tooltip → subtítulos dobles → desactivado.',
    replay: 'repetir la línea (justo después de un cambio - la anterior).',
    saveLine: 'guardar toda la línea como frase.',
    undo: 'deshacer el último guardado o borrado.',
    explain: '<b>con el tooltip abierto</b> (primero pasa el ratón por una palabra): la IA explica la línea - modismos, jerga.',
    speak: 'pronunciar la palabra bajo el cursor, o toda la línea si no hay tooltip abierto.',
    adSkip: 'saltar anuncio: un anuncio de YouTube o un patrocinio, si los espectadores lo marcaron en SponsorBlock.'
  },
  s3tail: '<p>Puedes cambiar cualquier tecla: ventana de la extensión → «Atajos de teclado».</p><p>⚙ en el vídeo - idioma de los subtítulos e idioma de destino, tamaño, margen, fondo, esquina de los botones, traducción de la frase en el tooltip, pausa al pasar el ratón, traducción junto a las palabras guardadas, marcas de palabras infrecuentes y la lista de palabras con exportación a CSV.</p>',
  s4h: '4. Consejo: clave de DeepL',
  s4: '<p>Una clave gratuita de DeepL API (500 000 caracteres/mes) hace que la traducción de frases entienda los modismos. Consíguela en deepl.com → API → Free. Pégala en la ventana de la extensión → «Clave API de DeepL».</p><p>DeepL no da servicio en algunos países y responde con el error 451. La clave se guarda igualmente, pero solo funcionará a través de una VPN; sin ella, Chrome traduce las frases.</p>',
  foot: 'La traducción de palabras funciona en tu dispositivo (Chrome 138+). El botón «Descargar traducción» de esta página descarga el paquete {pair}. Un vídeo en otro idioma necesita su propio paquete: abre ⚙ en el vídeo y se descargará solo.',
  steps: 'Cinco pasos rápidos:',
  st1h: 'Abre un vídeo con subtítulos',
  st1: 'Entra en YouTube, elige un vídeo y activa los subtítulos en el propio reproductor.',
  st2h: 'Pasa el cursor por una palabra',
  st2: 'La traducción aparece justo encima, junto con la frase entera.',
  st3h: 'Haz clic para guardar',
  st3: 'La palabra va a tu lista con su frase. Otro clic la quita.',
  st4h: 'Pulsa',
  st4: 'Primero pasa el cursor por una palabra: una IA en el dispositivo explica la frase - modismos, jerga.',
  st4mac: 'En Mac es Option+E.',
  st5h: 'Chrome 138 o más reciente',
  st5: 'La traducción funciona en tu dispositivo. Pulsa «Descargar traducción» bajo los pasos: Chrome descargará un modelo de idioma - puede tardar un par de minutos, después funciona sin conexión.',
  dlT: 'Traducción en este ordenador',
  dlS: 'Descarga el paquete {pair} y, al pasar el cursor por una palabra, la traducción aparece al instante. Un vídeo en otro idioma necesita su propio paquete: se descarga al abrir ⚙ en el vídeo.',
  dlGo: 'Descargar traducción',
  dlBusy: 'Descargando…',
  dlDoneT: 'Traducción descargada',
  dlDoneS: 'Pasa el cursor por una palabra de la línea de abajo.',
  dlRetry: 'Reintentar',
  dlFail: 'No se pudo descargar. Comprueba tu conexión e inténtalo de nuevo.',
  dlNoApi: 'Hace falta Chrome 138 o más reciente en un ordenador: este navegador no ofrece traducción en el dispositivo.',
  dlNoPair: 'Chrome no puede traducir este par de idiomas en este dispositivo.',
  dlDenied: 'Chrome no permitió la descarga. Inténtalo de nuevo.',
  dlNoSpace: 'No hay espacio suficiente en el disco. Libera espacio e inténtalo de nuevo.',
  dlHint: 'Descarga la traducción y pasa el cursor por una palabra.',
  dlTipFail: 'No se pudo traducir.',
  more: 'Más',
  support: '♥ La extensión es gratuita. Si te resulta útil, apóyala en Boosty'
};

var S_DE = {
  title: 'Subtitle Translator ist installiert',
  sub: 'Lerne jede Sprache in jede Richtung, während du schaust. Das musst du wissen:',
  s1h: '1. Öffne ein Video mit Untertiteln',
  s1: '<p>Jede Website mit HTML5-Player: YouTube, Netflix, Twitch, Streamingseiten, lokale Dateien. Schalte die Untertitel im Player selbst ein - die Erweiterung übernimmt sie automatisch.</p><p>Auch Player mit geschütztem Video funktionieren: Die Untertitel werden aus dem Markup der Seite gelesen, nicht aus dem Videostream.</p><p>Stört die Erweiterung auf einer Seite, schalte sie dort mit einem Klick ab: Symbol der Erweiterung → „Auf dieser Seite“.</p><p>Für lokale Dateien aktiviere „Zugriff auf Datei-URLs zulassen“: chrome://extensions → Subtitle Translator → Details.</p>',
  s2h: '2. Hovern, klicken, markieren',
  s2: '<p><b>Hover</b> über ein Wort - Übersetzung plus der ganze Satz.</p><p><b>Klick</b> - das Wort kommt in deine Wortliste und wird in den Untertiteln unterstrichen. <b>Noch ein Klick</b> entfernt es wieder.</p><p><b>Über mehrere Wörter ziehen</b> - die ganze Phrase kommt mit Übersetzung in die Liste: genau richtig für Redewendungen und feste Ausdrücke.</p><p>Das Beispiel oben übersetzt in deine Sprache; ändern kannst du sie im ⚙-Menü im Video. Die Liste selbst - Suche und Löschen - findest du im Fenster der Erweiterung (Symbol in der Symbolleiste).</p><p>Der Button <b>„Lernen und Export“</b> öffnet eine eigene Seite: Karteikarten mit verteilter Wiederholung, Statistik und Export nach CSV, Excel, Anki oder PDF.</p>',
  s3h: '3. Tastenkürzel',
  s3mac: 'Auf dem Mac ist Alt die Option-Taste (⌥).',
  s3keys: {
    mode: 'Modus: Tooltip → doppelte Untertitel → aus.',
    replay: 'Zeile wiederholen (direkt nach einem Wechsel - die vorige).',
    saveLine: 'ganze Zeile als Phrase speichern.',
    undo: 'letztes Speichern oder Entfernen rückgängig machen.',
    explain: '<b>bei offenem Tooltip</b> (zuerst über ein Wort hovern): KI-Erklärung der Zeile - Redewendungen, Slang.',
    speak: 'Wort unter dem Mauszeiger vorlesen, ohne offenen Tooltip die ganze Zeile.',
    adSkip: 'Werbung überspringen: YouTube-Werbung oder einen Sponsorteil, wenn Zuschauer ihn in SponsorBlock markiert haben.'
  },
  s3tail: '<p>Jede Taste lässt sich ändern: Fenster der Erweiterung → „Tastenkürzel“.</p><p>⚙ im Video - Untertitelsprache und Zielsprache, Größe, Abstand, Hintergrund, Ecke der Buttons, Satzübersetzung im Tooltip, Pause beim Hovern, Übersetzung neben gespeicherten Wörtern, Markierung seltener Wörter und die Wortliste mit CSV-Export.</p>',
  s4h: '4. Tipp: DeepL-Schlüssel',
  s4: '<p>Mit einem kostenlosen DeepL-API-Schlüssel (500.000 Zeichen/Monat) versteht die Phrasenübersetzung Redewendungen. So bekommst du ihn: deepl.com → API → Free. Einfügen: Fenster der Erweiterung → „DeepL-API-Schlüssel“.</p><p>DeepL bedient manche Länder nicht und antwortet mit Fehler 451. Der Schlüssel wird trotzdem gespeichert, funktioniert dann aber nur über ein VPN; ohne VPN übersetzt Chrome die Phrasen.</p>',
  foot: 'Die Wortübersetzung läuft auf deinem Gerät (Chrome 138+). Der Button „Übersetzung herunterladen“ auf dieser Seite lädt das Paket {pair}. Ein Video in einer anderen Sprache braucht ein eigenes Paket: Öffne ⚙ im Video, dann lädt es von selbst.',
  steps: 'Fünf schnelle Schritte:',
  st1h: 'Video mit Untertiteln öffnen',
  st1: 'Geh auf YouTube, wähle ein Video und schalte die Untertitel im Player ein.',
  st2h: 'Maus auf ein Wort',
  st2: 'Die Übersetzung erscheint direkt darüber, zusammen mit der ganzen Phrase.',
  st3h: 'Klicken zum Speichern',
  st3: 'Das Wort kommt mit seinem Satz in deine Wortliste. Ein zweiter Klick nimmt es wieder heraus.',
  st4h: 'Drücke',
  st4: 'Zuerst mit der Maus auf ein Wort: eine KI auf dem Gerät erklärt die Zeile - Redewendungen, Slang.',
  st4mac: 'Auf dem Mac ist es Option+E.',
  st5h: 'Chrome 138 oder neuer',
  st5: 'Die Übersetzung läuft auf deinem Gerät. Klicke unter den Schritten auf „Übersetzung herunterladen“: Chrome lädt ein Sprachmodell herunter - das kann ein paar Minuten dauern, danach geht es auch offline.',
  dlT: 'Übersetzung auf diesem Computer',
  dlS: 'Lade das Paket {pair} herunter, dann klappt das Hovern über ein Wort sofort. Ein Video in einer anderen Sprache braucht ein eigenes Paket: Es lädt, wenn du ⚙ im Video öffnest.',
  dlGo: 'Übersetzung herunterladen',
  dlBusy: 'Wird heruntergeladen…',
  dlDoneT: 'Übersetzung heruntergeladen',
  dlDoneS: 'Fahre in der Zeile unten über ein Wort.',
  dlRetry: 'Noch einmal',
  dlFail: 'Download fehlgeschlagen. Prüfe deine Internetverbindung und versuche es erneut.',
  dlNoApi: 'Dafür brauchst du Chrome 138 oder neuer auf einem Computer: In diesem Browser gibt es keine Übersetzung auf dem Gerät.',
  dlNoPair: 'Chrome kann dieses Sprachpaar auf diesem Gerät nicht übersetzen.',
  dlDenied: 'Chrome hat den Download nicht erlaubt. Versuche es erneut.',
  dlNoSpace: 'Nicht genug Speicherplatz. Gib Platz frei und versuche es erneut.',
  dlHint: 'Lade die Übersetzung herunter und fahre über ein Wort.',
  dlTipFail: 'Übersetzung fehlgeschlagen.',
  more: 'Mehr',
  support: '♥ Die Erweiterung ist kostenlos. Wenn sie dir hilft, unterstütze sie auf Boosty'
};

var S_PT = {
  title: 'Subtitle Translator instalado',
  sub: 'Aprenda qualquer idioma, em qualquer direção, enquanto assiste. Tudo o que você precisa saber:',
  s1h: '1. Abra um vídeo com legendas',
  s1: '<p>Qualquer site com player HTML5: YouTube, Netflix, Twitch, sites de streaming, arquivos locais. Ative as legendas no próprio player - a extensão as pega automaticamente.</p><p>Players com vídeo protegido também funcionam: as legendas são lidas do código da página, não do fluxo de vídeo.</p><p>Se a extensão atrapalhar em algum site, desative-a lá com um clique: ícone da extensão → “Neste site”.</p><p>Para arquivos locais, ative “Permitir acesso aos URLs de arquivo”: chrome://extensions → Subtitle Translator → Detalhes.</p>',
  s2h: '2. Passe o mouse, clique, selecione',
  s2: '<p><b>Passe o mouse</b> sobre uma palavra - tradução e a frase inteira.</p><p><b>Clique</b> - a palavra vai para a sua lista e fica sublinhada nas legendas. <b>Clique de novo</b> para removê-la.</p><p><b>Arraste sobre várias palavras</b> - a expressão inteira vai para a lista com a tradução: exatamente o que você precisa para expressões idiomáticas e frases feitas.</p><p>O exemplo acima traduz para o seu idioma; você pode mudá-lo no menu ⚙ do vídeo. A lista em si - busca e remoção - fica na janela da extensão (ícone na barra de ferramentas).</p><p>O botão <b>“Estudar e exportar”</b> abre uma página separada: cartões com repetição espaçada, estatísticas e exportação para CSV, Excel, Anki ou PDF.</p>',
  s3h: '3. Atalhos de teclado',
  s3mac: 'No Mac, Alt é a tecla Option (⌥).',
  s3keys: {
    mode: 'modo: balão → legendas duplas → desligado.',
    replay: 'repetir a linha (logo após uma troca - a anterior).',
    saveLine: 'salvar a linha inteira como expressão.',
    undo: 'desfazer o último salvamento ou remoção.',
    explain: '<b>com o balão aberto</b> (passe o mouse sobre uma palavra antes): explicação da linha pela IA - expressões idiomáticas, gírias.',
    speak: 'pronunciar a palavra sob o cursor ou, sem balão aberto, a linha inteira.',
    adSkip: 'pular anúncio: um anúncio do YouTube ou um patrocínio, se os espectadores o marcaram no SponsorBlock.'
  },
  s3tail: '<p>Qualquer tecla pode ser trocada: janela da extensão → “Atalhos de teclado”.</p><p>⚙ no vídeo - idioma das legendas e idioma de destino, tamanho, margem, fundo, canto dos botões, tradução da frase no balão, pausa ao passar o mouse, tradução ao lado das palavras salvas, marcação de palavras raras e a lista de palavras com exportação para CSV.</p>',
  s4h: '4. Dica: chave do DeepL',
  s4: '<p>Uma chave gratuita da API DeepL (500 mil caracteres/mês) faz a tradução de expressões entender o sentido idiomático. Onde conseguir: deepl.com → API → Free. Onde colar: janela da extensão → “Chave da API DeepL”.</p><p>O DeepL não atende alguns países e responde com o erro 451. A chave é salva mesmo assim, mas só vai funcionar por VPN; sem ela, o Chrome traduz as expressões.</p>',
  foot: 'A tradução de palavras roda no seu aparelho (Chrome 138+). O botão “Baixar tradução” desta página baixa o pacote {pair}. Um vídeo em outro idioma precisa do próprio pacote: abra ⚙ no vídeo e o download começa sozinho.',
  steps: 'Cinco passos rápidos:',
  st1h: 'Abra um vídeo com legendas',
  st1: 'Entre no YouTube, escolha um vídeo e ative as legendas no próprio player.',
  st2h: 'Passe o mouse sobre uma palavra',
  st2: 'A tradução aparece logo acima, junto com a frase inteira.',
  st3h: 'Clique para salvar',
  st3: 'A palavra vai para sua lista com a frase. Outro clique a retira.',
  st4h: 'Pressione',
  st4: 'Primeiro passe o mouse sobre uma palavra: uma IA no dispositivo explica a fala - expressões, gírias.',
  st4mac: 'No Mac é Option+E.',
  st5h: 'Chrome 138 ou mais recente',
  st5: 'A tradução roda no seu dispositivo. Clique em “Baixar tradução” abaixo dos passos: o Chrome baixa um modelo de idioma - pode levar alguns minutos, depois funciona offline.',
  dlT: 'Tradução neste computador',
  dlS: 'Baixe o pacote {pair} e, ao passar o mouse sobre uma palavra, a tradução aparece na hora. Um vídeo em outro idioma precisa do próprio pacote: ele é baixado quando você abre ⚙ no vídeo.',
  dlGo: 'Baixar tradução',
  dlBusy: 'Baixando…',
  dlDoneT: 'Tradução baixada',
  dlDoneS: 'Passe o mouse sobre uma palavra da linha abaixo.',
  dlRetry: 'Tentar de novo',
  dlFail: 'Não foi possível baixar. Verifique a internet e tente de novo.',
  dlNoApi: 'É preciso o Chrome 138 ou mais recente em um computador: este navegador não oferece tradução no dispositivo.',
  dlNoPair: 'O Chrome não consegue traduzir este par de idiomas neste dispositivo.',
  dlDenied: 'O Chrome não permitiu o download. Tente de novo.',
  dlNoSpace: 'Não há espaço suficiente no disco. Libere espaço e tente de novo.',
  dlHint: 'Baixe a tradução e passe o mouse sobre uma palavra.',
  dlTipFail: 'Não foi possível traduzir.',
  more: 'Mais',
  support: '♥ A extensão é gratuita. Se ela ajuda você, apoie o projeto no Boosty'
};

var S_PL = {
  title: 'Subtitle Translator zainstalowany',
  sub: 'Ucz się dowolnego języka, w dowolną stronę, podczas oglądania. Oto wszystko, co musisz wiedzieć:',
  s1h: '1. Otwórz film z napisami',
  s1: '<p>Dowolna strona z odtwarzaczem HTML5: YouTube, Netflix, Twitch, serwisy streamingowe, pliki lokalne. Włącz napisy w samym odtwarzaczu - rozszerzenie wychwyci je automatycznie.</p><p>Odtwarzacze z chronionym wideo też działają: napisy są czytane z kodu strony, a nie ze strumienia wideo.</p><p>Jeśli na jakiejś stronie rozszerzenie przeszkadza, wyłącz je tam jednym przyciskiem: ikona rozszerzenia → „Na tej stronie”.</p><p>Dla plików lokalnych włącz „Zezwalaj na dostęp do adresów URL plików”: chrome://extensions → Subtitle Translator → Szczegóły.</p>',
  s2h: '2. Najeżdżaj, klikaj, zaznaczaj',
  s2: '<p><b>Najedź</b> na słowo - tłumaczenie razem z całym zdaniem.</p><p><b>Klik</b> - słowo trafia na twoją listę i zostaje podkreślone w napisach. <b>Ponowny klik</b> je usuwa.</p><p><b>Przeciągnij po kilku słowach</b> - cała fraza trafia na listę z tłumaczeniem: dokładnie to, czego potrzeba do idiomów i stałych wyrażeń.</p><p>Przykład powyżej tłumaczy na twój język; zmienisz go w menu ⚙ na filmie. Sama lista - wyszukiwanie i usuwanie - jest w okienku rozszerzenia (ikona na pasku narzędzi).</p><p>Przycisk <b>„Nauka i eksport”</b> otwiera osobną stronę: fiszki z powtórkami w odstępach, statystyki i eksport do CSV, Excela, Anki lub PDF.</p>',
  s3h: '3. Skróty klawiszowe',
  s3mac: 'Na Macu klawisz Alt to Option (⌥).',
  s3keys: {
    mode: 'tryb: dymek → podwójne napisy → wył.',
    replay: 'powtórz kwestię (tuż po zmianie - poprzednią).',
    saveLine: 'zapisz całą kwestię jako frazę.',
    undo: 'cofnij ostatnie zapisanie lub usunięcie.',
    explain: '<b>przy otwartym dymku</b> (najpierw najedź na słowo): objaśnienie kwestii przez AI - idiomy, slang.',
    speak: 'wymów słowo pod kursorem, a bez otwartego dymku - całą kwestię.',
    adSkip: 'pomiń reklamę: reklamę YouTube albo wstawkę, jeśli widzowie oznaczyli ją w SponsorBlock.'
  },
  s3tail: '<p>Każdy klawisz możesz zmienić: okienko rozszerzenia → „Skróty klawiszowe”.</p><p>⚙ na filmie - język napisów i język tłumaczenia, rozmiar, odstęp, tło, róg przycisków, tłumaczenie zdania w dymku, pauza po najechaniu, tłumaczenie obok zapisanych słów, oznaczanie rzadkich słów i lista słów z eksportem do CSV.</p>',
  s4h: '4. Wskazówka: klucz DeepL',
  s4: '<p>Darmowy klucz DeepL API (500 tys. znaków/mies.) sprawia, że tłumaczenie fraz rozumie idiomy. Skąd go wziąć: deepl.com → API → Free. Gdzie wkleić: okienko rozszerzenia → „Klucz API DeepL”.</p><p>DeepL nie obsługuje części krajów i odpowiada błędem 451. Klucz i tak zostaje zapisany, ale zadziała tylko przez VPN; bez niego frazy tłumaczy Chrome.</p>',
  foot: 'Tłumaczenie słów działa na twoim urządzeniu (Chrome 138+). Przycisk „Pobierz tłumaczenie” na tej stronie pobiera pakiet {pair}. Film w innym języku potrzebuje własnego pakietu: otwórz ⚙ na filmie, a pobierze się sam.',
  steps: 'Pięć szybkich kroków:',
  st1h: 'Otwórz film z napisami',
  st1: 'Wejdź na YouTube, wybierz film i włącz napisy w samym odtwarzaczu.',
  st2h: 'Najedź na słowo',
  st2: 'Tłumaczenie pojawi się tuż nad nim, razem z całą frazą.',
  st3h: 'Kliknij, aby zapisać',
  st3: 'Słowo trafi na twoją listę razem ze zdaniem. Kolejne kliknięcie je usunie.',
  st4h: 'Naciśnij',
  st4: 'Najpierw najedź na słowo: AI na urządzeniu wyjaśni kwestię - idiomy, slang.',
  st4mac: 'Na Macu to Option+E.',
  st5h: 'Chrome 138 lub nowszy',
  st5: 'Tłumaczenie działa na urządzeniu. Kliknij „Pobierz tłumaczenie” pod krokami: Chrome pobierze model językowy - może to potrwać kilka minut, potem działa offline.',
  dlT: 'Tłumaczenie na tym komputerze',
  dlS: 'Pobierz pakiet {pair}, a najechanie na słowo zadziała od razu. Film w innym języku potrzebuje własnego pakietu: pobierze się, gdy otworzysz ⚙ na filmie.',
  dlGo: 'Pobierz tłumaczenie',
  dlBusy: 'Pobieranie…',
  dlDoneT: 'Tłumaczenie pobrane',
  dlDoneS: 'Najedź na słowo w wierszu poniżej.',
  dlRetry: 'Spróbuj ponownie',
  dlFail: 'Nie udało się pobrać. Sprawdź internet i spróbuj ponownie.',
  dlNoApi: 'Potrzebny jest Chrome 138 lub nowszy na komputerze: ta przeglądarka nie ma tłumaczenia na urządzeniu.',
  dlNoPair: 'Chrome nie potrafi tłumaczyć tej pary języków na tym urządzeniu.',
  dlDenied: 'Chrome nie zezwolił na pobieranie. Spróbuj ponownie.',
  dlNoSpace: 'Brak miejsca na dysku. Zwolnij miejsce i spróbuj ponownie.',
  dlHint: 'Pobierz tłumaczenie i najedź na słowo.',
  dlTipFail: 'Nie udało się przetłumaczyć.',
  more: 'Więcej',
  support: '♥ Rozszerzenie jest darmowe. Jeśli ci pomaga, wesprzyj je na Boosty'
};

var S_CS = {
  title: 'Subtitle Translator je nainstalovaný',
  sub: 'Uč se jakýkoli jazyk, oběma směry, zatímco se díváš. Tady je vše, co potřebuješ vědět:',
  s1h: '1. Otevři video s titulky',
  s1: '<p>Jakýkoli web s HTML5 přehrávačem: YouTube, Netflix, Twitch, streamovací weby, místní soubory. Zapni titulky přímo v přehrávači - rozšíření si je převezme automaticky.</p><p>Fungují i přehrávače s chráněným videem: titulky se čtou z kódu stránky, ne z video streamu.</p><p>Když rozšíření na nějakém webu překáží, vypni ho tam jedním tlačítkem: ikona rozšíření → „Na tomto webu“.</p><p>Pro místní soubory zapni „Povolit přístup k adresám URL souborů“: chrome://extensions → Subtitle Translator → Podrobnosti.</p>',
  s2h: '2. Najeď, klikni, označ',
  s2: '<p><b>Najetí myší</b> na slovo - překlad i s celou větou.</p><p><b>Klik</b> - slovo putuje do tvého seznamu a v titulcích se podtrhne. <b>Další klik</b> ho zase odebere.</p><p><b>Tažení přes několik slov</b> - do seznamu putuje celá fráze s překladem: přesně to, co potřebuješ pro idiomy a ustálená spojení.</p><p>Ukázka nahoře překládá do tvého jazyka; změníš ho v nabídce ⚙ u videa. Samotný seznam - hledání a mazání - najdeš v okně rozšíření (ikona na liště).</p><p>Tlačítko <b>„Procvičování a export“</b> otevře samostatnou stránku: kartičky s opakováním v intervalech, statistiky a export do CSV, Excelu, Anki nebo PDF.</p>',
  s3h: '3. Klávesové zkratky',
  s3mac: 'Na Macu je klávesa Alt Option (⌥).',
  s3keys: {
    mode: 'režim: bublina → dvojité titulky → vyp.',
    replay: 'zopakovat repliku (hned po změně - předchozí).',
    saveLine: 'uložit celou repliku jako frázi.',
    undo: 'vrátit poslední uložení nebo odebrání.',
    explain: '<b>při otevřené bublině</b> (nejdřív najeď na slovo): vysvětlení repliky od AI - idiomy, slang.',
    speak: 'vyslovit slovo pod kurzorem, a bez otevřené bubliny celou repliku.',
    adSkip: 'přeskočit reklamu: reklamu YouTube nebo vložku, pokud ji diváci označili v SponsorBlock.'
  },
  s3tail: '<p>Každou klávesu můžeš změnit: okno rozšíření → „Klávesové zkratky“.</p><p>⚙ u videa - jazyk titulků a cílový jazyk, velikost, odsazení, pozadí, roh tlačítek, překlad věty v bublině, pauza při najetí myší, překlad u uložených slov, označení vzácných slov a seznam slov s exportem do CSV.</p>',
  s4h: '4. Tip: klíč DeepL',
  s4: '<p>Bezplatný klíč DeepL API (500 tis. znaků/měsíc) naučí překlad frází rozumět idiomům. Kde ho získat: deepl.com → API → Free. Kam ho vložit: okno rozšíření → „Klíč DeepL API“.</p><p>DeepL některé země neobsluhuje a odpovídá chybou 451. Klíč se i tak uloží, ale fungovat bude jen přes VPN; bez ní fráze překládá Chrome.</p>',
  foot: 'Překlad slov běží na tvém zařízení (Chrome 138+). Tlačítko „Stáhnout překlad“ na této stránce stáhne balíček {pair}. Video v jiném jazyce potřebuje vlastní balíček: otevři ⚙ u videa a stáhne se sám.',
  steps: 'Pět rychlých kroků:',
  st1h: 'Otevři video s titulky',
  st1: 'Jdi na YouTube, vyber video a zapni titulky přímo v přehrávači.',
  st2h: 'Najeď na slovo',
  st2: 'Překlad se objeví přímo nad ním, spolu s celou frází.',
  st3h: 'Klikni a ulož',
  st3: 'Slovo se uloží do seznamu i s větou. Další klik ho zase odebere.',
  st4h: 'Stiskni',
  st4: 'Nejdřív najeď na slovo: AI v zařízení vysvětlí repliku - idiomy, slang.',
  st4mac: 'Na Macu je to Option+E.',
  st5h: 'Chrome 138 nebo novější',
  st5: 'Překlad běží v zařízení. Klikni na „Stáhnout překlad“ pod kroky: Chrome stáhne jazykový model - může to trvat pár minut, pak funguje i offline.',
  dlT: 'Překlad v tomto počítači',
  dlS: 'Stáhni balíček {pair} a najetí na slovo bude fungovat hned. Video v jiném jazyce potřebuje vlastní balíček: stáhne se, když otevřeš ⚙ u videa.',
  dlGo: 'Stáhnout překlad',
  dlBusy: 'Stahuje se…',
  dlDoneT: 'Překlad je stažený',
  dlDoneS: 'Najeď na slovo v řádku níže.',
  dlRetry: 'Zkusit znovu',
  dlFail: 'Stažení se nezdařilo. Zkontroluj internet a zkus to znovu.',
  dlNoApi: 'Potřebuješ Chrome 138 nebo novější v počítači: v tomto prohlížeči překlad v zařízení není.',
  dlNoPair: 'Chrome neumí v tomto zařízení překládat tuto dvojici jazyků.',
  dlDenied: 'Chrome stažení nepovolil. Zkus to znovu.',
  dlNoSpace: 'Na disku není dost místa. Uvolni místo a zkus to znovu.',
  dlHint: 'Stáhni překlad a najeď na slovo.',
  dlTipFail: 'Překlad se nezdařil.',
  more: 'Více',
  support: '♥ Rozšíření je zdarma. Pokud ti pomáhá, podpoř ho na Boosty'
};

var S_FR = {
  title: 'Subtitle Translator est installé',
  sub: 'Apprenez n’importe quelle langue, dans les deux sens, en regardant des vidéos. Tout ce qu’il faut savoir :',
  s1h: '1. Ouvrez une vidéo avec sous-titres',
  s1: '<p>Tout site avec un lecteur HTML5 : YouTube, Netflix, Twitch, sites de streaming, fichiers locaux. Activez les sous-titres dans le lecteur lui-même - l’extension les détecte automatiquement.</p><p>Les lecteurs à vidéo protégée fonctionnent aussi : les sous-titres sont lus dans le code de la page, pas dans le flux vidéo.</p><p>Si l’extension gêne sur un site, désactivez-la là en un clic : icône de l’extension → « Sur ce site ».</p><p>Pour les fichiers locaux, activez « Autoriser l’accès aux URL de fichier » : chrome://extensions → Subtitle Translator → Détails.</p>',
  s2h: '2. Survolez, cliquez, sélectionnez',
  s2: '<p><b>Survolez</b> un mot - traduction et phrase entière.</p><p><b>Cliquez</b> - le mot rejoint votre liste de mots et est souligné dans les sous-titres. <b>Recliquez</b> pour le retirer.</p><p><b>Glissez sur plusieurs mots</b> - toute l’expression est ajoutée à la liste avec sa traduction : idéal pour les idiomes et les locutions.</p><p>L’exemple ci-dessus traduit vers votre langue ; vous pouvez la changer dans le menu ⚙ sur la vidéo. La liste elle-même - recherche et suppression - se trouve dans la fenêtre de l’extension (icône de la barre d’outils).</p><p>Le bouton <b>« Étudier et exporter »</b> ouvre une page séparée : cartes avec répétition espacée, statistiques et export vers CSV, Excel, Anki ou PDF.</p>',
  s3h: '3. Raccourcis',
  s3mac: 'Sur Mac, Alt est la touche Option (⌥).',
  s3keys: {
    mode: 'mode : infobulle → double sous-titre → désactivé.',
    replay: 'rejouer la ligne (juste après un changement - la précédente).',
    saveLine: 'enregistrer toute la ligne comme expression.',
    undo: 'annuler le dernier ajout ou retrait.',
    explain: '<b>infobulle ouverte</b> (survolez d’abord un mot) : explication de la ligne par l’IA - idiomes, argot.',
    speak: 'lire à voix haute le mot survolé, ou toute la ligne si aucune infobulle n’est ouverte.',
    adSkip: 'passer la pub : une pub YouTube, ou un segment sponsorisé signalé dans SponsorBlock.'
  },
  s3tail: '<p>Chaque touche peut être modifiée : fenêtre de l’extension → « Raccourcis clavier ».</p><p>⚙ sur la vidéo - langue des sous-titres et langue cible, taille, décalage, fond, coin des boutons, traduction de l’expression dans l’infobulle, pause au survol, traduction à côté des mots enregistrés, marques des mots rares, et la liste de mots avec export CSV.</p>',
  s4h: '4. Astuce : clé DeepL',
  s4: '<p>Une clé API DeepL gratuite (500 k caractères/mois) rend la traduction des expressions sensible aux idiomes. Obtenez-la : deepl.com → API → Free. Collez-la : fenêtre de l’extension → Clé API DeepL.</p><p>DeepL ne dessert pas certains pays et répond par l’erreur 451. La clé est tout de même enregistrée, mais ne fonctionnera qu’avec un VPN ; sans VPN, Chrome traduit les expressions.</p>',
  foot: 'La traduction des mots s’exécute sur votre appareil (Chrome 138+). Le bouton « Télécharger la traduction » de cette page télécharge le pack {pair}. Une vidéo dans une autre langue a besoin de son propre pack : ouvrez ⚙ sur la vidéo et le téléchargement démarre tout seul.',
  steps: 'Cinq étapes rapides :',
  st1h: 'Ouvrez une vidéo avec sous-titres',
  st1: 'Allez sur YouTube, choisissez une vidéo et activez les sous-titres dans le lecteur.',
  st2h: 'Survolez un mot',
  st2: 'La traduction s’affiche juste au-dessus, avec la phrase entière.',
  st3h: 'Cliquez pour enregistrer',
  st3: 'Le mot rejoint votre liste de mots avec sa phrase. Recliquez pour le retirer.',
  st4h: 'Appuyez sur',
  st4: 'Survolez d’abord un mot : une IA sur l’appareil explique la ligne - idiomes, argot.',
  st4mac: 'Sur Mac : Option+E.',
  st5h: 'Chrome 138 ou plus récent',
  st5: 'La traduction s’exécute sur votre appareil. Cliquez sur « Télécharger la traduction » sous les étapes : Chrome télécharge un modèle de langue - cela peut prendre quelques minutes, ensuite tout fonctionne hors ligne.',
  dlT: 'Traduction sur cet ordinateur',
  dlS: 'Téléchargez le pack {pair} : survoler un mot fonctionne ensuite tout de suite. Une vidéo dans une autre langue a besoin de son propre pack : il se télécharge quand vous ouvrez ⚙ sur la vidéo.',
  dlGo: 'Télécharger la traduction',
  dlBusy: 'Téléchargement…',
  dlDoneT: 'Traduction téléchargée',
  dlDoneS: 'Survolez un mot de la ligne ci-dessous.',
  dlRetry: 'Réessayer',
  dlFail: 'Échec du téléchargement. Vérifiez votre connexion et réessayez.',
  dlNoApi: 'Il faut Chrome 138 ou plus récent sur ordinateur : ce navigateur n’offre pas la traduction sur l’appareil.',
  dlNoPair: 'Chrome ne sait pas traduire cette paire de langues sur cet appareil.',
  dlDenied: 'Chrome n’a pas autorisé le téléchargement. Réessayez.',
  dlNoSpace: 'Espace disque insuffisant. Libérez de la place et réessayez.',
  dlHint: 'Téléchargez la traduction, puis survolez un mot.',
  dlTipFail: 'Échec de la traduction.',
  more: 'Plus',
  support: '♥ L’extension est gratuite. Si elle vous aide - soutenez-la sur Boosty'
};

var S_IT = {
  title: 'Subtitle Translator installato',
  sub: 'Impara qualsiasi lingua, in entrambe le direzioni, mentre guardi. Tutto quello che c’è da sapere:',
  s1h: '1. Apri un video con i sottotitoli',
  s1: '<p>Qualsiasi sito con un lettore HTML5: YouTube, Netflix, Twitch, siti di streaming, file locali. Attiva i sottotitoli nel lettore stesso - l’estensione li rileva automaticamente.</p><p>Funziona anche con i lettori a video protetto: i sottotitoli vengono letti dal codice della pagina, non dal flusso video.</p><p>Se l’estensione dà fastidio su un sito, disattivala lì con un solo pulsante: icona dell’estensione → “Su questo sito”.</p><p>Per i file locali, attiva “Consenti l’accesso agli URL dei file”: chrome://extensions → Subtitle Translator → Dettagli.</p>',
  s2h: '2. Passa, clicca, seleziona',
  s2: '<p><b>Passa sopra</b> una parola - traduzione più l’intera frase.</p><p><b>Clic</b> - la parola va nella tua lista e viene sottolineata nei sottotitoli. <b>Un altro clic</b> la rimuove.</p><p><b>Trascina su più parole</b> - l’intera frase va nella lista con la sua traduzione: esattamente ciò che serve per modi di dire ed espressioni fisse.</p><p>L’esempio qui sopra traduce nella tua lingua; puoi cambiarla nel menu ⚙ sul video. La lista vera e propria - ricerca e rimozione - si trova nel popup dell’estensione (icona nella barra degli strumenti).</p><p>Il pulsante <b>“Studia ed esporta”</b> apre una pagina a parte: flashcard con ripetizione dilazionata, statistiche ed esportazione in CSV, Excel, Anki o PDF.</p>',
  s3h: '3. Scorciatoie',
  s3mac: 'Su Mac, Alt è il tasto Option (⌥).',
  s3keys: {
    mode: 'modalità: suggerimento → doppi sottotitoli → off.',
    replay: 'riascolta la riga (subito dopo un cambio - la precedente).',
    saveLine: 'salva l’intera riga come frase.',
    undo: 'annulla l’ultimo salvataggio o l’ultima rimozione.',
    explain: '<b>con un suggerimento aperto</b> (passa prima su una parola): spiegazione IA della riga - modi di dire, slang.',
    speak: 'pronuncia la parola sotto il cursore, o l’intera riga se nessun suggerimento è aperto.',
    adSkip: 'salta la pubblicità: un annuncio di YouTube, o un segmento sponsorizzato se gli spettatori lo hanno segnalato in SponsorBlock.'
  },
  s3tail: '<p>Ogni tasto si può cambiare: popup dell’estensione → “Scorciatoie da tastiera”.</p><p>⚙ sul video - lingua dei sottotitoli e lingua di destinazione, dimensione, posizione, sfondo, angolo dei pulsanti, traduzione della frase nel suggerimento, pausa al passaggio, traduzione accanto alle parole salvate, evidenziazione delle parole rare e la lista delle parole con esportazione CSV.</p>',
  s4h: '4. Consiglio: chiave DeepL',
  s4: '<p>Una chiave API DeepL gratuita (500k caratteri/mese) rende la traduzione delle frasi attenta ai modi di dire. Dove ottenerla: deepl.com → API → Free. Dove incollarla: popup dell’estensione → Chiave API DeepL.</p><p>DeepL non serve alcuni paesi e risponde con l’errore 451. La chiave viene comunque salvata, ma funzionerà solo tramite VPN; senza, sono le frasi a essere tradotte da Chrome.</p>',
  foot: 'La traduzione delle parole avviene sul tuo dispositivo (Chrome 138+). Il pulsante “Scarica la traduzione” di questa pagina scarica il pacchetto {pair}. Un video in un’altra lingua ha bisogno del suo pacchetto: apri ⚙ sul video e il download parte da solo.',
  steps: 'Cinque passi veloci:',
  st1h: 'Apri un video con i sottotitoli',
  st1: 'Vai su YouTube, scegli un video e attiva i sottotitoli nel lettore.',
  st2h: 'Passa su una parola',
  st2: 'La traduzione compare proprio sopra, insieme all’intera frase.',
  st3h: 'Clicca per salvare',
  st3: 'La parola va nella tua lista con la sua frase. Un altro clic la toglie.',
  st4h: 'Premi',
  st4: 'Passa prima su una parola: un’IA sul dispositivo spiega la riga - modi di dire, slang.',
  st4mac: 'Su Mac è Option+E.',
  st5h: 'Chrome 138 o più recente',
  st5: 'La traduzione avviene sul tuo dispositivo. Premi “Scarica la traduzione” sotto i passi: Chrome scarica un modello linguistico - può richiedere un paio di minuti, poi funziona offline.',
  dlT: 'Traduzione su questo computer',
  dlS: 'Scarica il pacchetto {pair} e il passaggio sulla parola funziona subito. Un video in un’altra lingua ha bisogno del suo pacchetto: si scarica quando apri ⚙ sul video.',
  dlGo: 'Scarica la traduzione',
  dlBusy: 'Download in corso…',
  dlDoneT: 'Traduzione scaricata',
  dlDoneS: 'Passa sopra una parola nella riga qui sotto.',
  dlRetry: 'Riprova',
  dlFail: 'Download non riuscito. Controlla internet e riprova.',
  dlNoApi: 'Serve Chrome 138 o più recente su un computer: questo browser non offre la traduzione sul dispositivo.',
  dlNoPair: 'Chrome non può tradurre questa coppia di lingue su questo dispositivo.',
  dlDenied: 'Chrome non ha consentito il download. Riprova.',
  dlNoSpace: 'Spazio su disco insufficiente. Libera spazio e riprova.',
  dlHint: 'Scarica la traduzione e passa sopra una parola.',
  dlTipFail: 'Traduzione non riuscita.',
  more: 'Altro',
  support: '♥ L’estensione è gratuita. Se ti è utile - sostienila su Boosty'
};

var S_TR = {
  title: 'Subtitle Translator yüklendi',
  sub: 'İzlerken istediğiniz dili, iki yönde de öğrenin. Bilmeniz gereken her şey:',
  s1h: '1. Altyazılı bir video açın',
  s1: '<p>HTML5 oynatıcılı herhangi bir site: YouTube, Netflix, Twitch, yayın siteleri, yerel dosyalar. Altyazıları oynatıcının kendisinden açın - eklenti onları otomatik alır.</p><p>Korumalı video oynatıcılarla da çalışır: altyazılar video akışından değil, sayfa işaretlemesinden okunur.</p><p>Eklenti bir sitede engel olursa orada tek düğmeyle kapatın: eklenti simgesi → “Bu sitede”.</p><p>Yerel dosyalar için “Dosya URL’lerine erişime izin ver” seçeneğini açın: chrome://extensions → Subtitle Translator → Ayrıntılar.</p>',
  s2h: '2. Üzerine gelin, tıklayın, seçin',
  s2: '<p>Bir kelimenin <b>üzerine gelin</b> - çeviri ve tüm ifade görünür.</p><p><b>Tıklayın</b> - kelime listenize girer ve altyazıda altı çizilir. Kaldırmak için <b>tekrar tıklayın</b>.</p><p><b>Birkaç kelime üzerinde sürükleyin</b> - tüm ifade çevirisiyle listeye girer: deyimler ve kalıplar için tam ihtiyacınız olan bu.</p><p>Yukarıdaki örnek kendi dilinize çevirir; dili videodaki ⚙ menüsünden değiştirebilirsiniz. Listenin kendisi - arama ve kaldırma - eklenti penceresinde (araç çubuğu simgesi) bulunur.</p><p><b>“Çalış ve dışa aktar”</b> düğmesi ayrı bir sayfa açar: aralıklı tekrarlı kartlar, istatistikler ve CSV, Excel, Anki veya PDF olarak dışa aktarma.</p>',
  s3h: '3. Kısayollar',
  s3mac: 'Mac’te Alt, Option (⌥) tuşudur.',
  s3keys: {
    mode: 'mod: balon → çift altyazı → kapalı.',
    replay: 'satırı tekrar oynat (değişiklikten hemen sonra - önceki satırı).',
    saveLine: 'tüm satırı ifade olarak kaydet.',
    undo: 'son kaydı veya silmeyi geri al.',
    explain: '<b>balon açıkken</b> (önce bir kelimenin üzerine gelin): satırın yapay zekâ açıklaması - deyimler, argo.',
    speak: 'üzerindeki kelimeyi seslendir, balon açık değilse tüm satırı.',
    adSkip: 'reklamı atla: YouTube reklamı veya izleyiciler SponsorBlock’ta işaretlediyse sponsor bölümü.'
  },
  s3tail: '<p>Her tuş değiştirilebilir: eklenti penceresi → “Klavye kısayolları”.</p><p>Videodaki ⚙ - altyazı dili ve hedef dil, boyut, konum, arka plan, düğmelerin köşesi, balonda ifade çevirisi, üzerine gelince duraklatma, kayıtlı kelimelerin yanında çeviri, nadir kelime işaretleri ve CSV dışa aktarmalı kelime listesi.</p>',
  s4h: '4. İpucu: DeepL anahtarı',
  s4: '<p>Ücretsiz bir DeepL API anahtarı (ayda 500 bin karakter) ifade çevirisini deyimleri anlar hale getirir. Edinin: deepl.com → API → Free. Yapıştırın: eklenti penceresi → DeepL API anahtarı.</p><p>DeepL bazı ülkelere hizmet vermez ve 451 hatası verir. Anahtar yine de kaydedilir ama yalnızca VPN ile çalışır; VPN yoksa ifadeleri Chrome çevirir.</p>',
  foot: 'Kelime çevirisi cihazınızda çalışır (Chrome 138+). Bu sayfadaki “Çeviriyi indir” düğmesi {pair} paketini indirir. Başka dildeki bir video kendi paketini ister: videodaki ⚙ simgesini açın, indirme kendiliğinden başlar.',
  steps: 'Beş hızlı adım:',
  st1h: 'Altyazılı bir video açın',
  st1: 'YouTube’a gidin, bir video seçin ve oynatıcıda altyazıları açın.',
  st2h: 'Bir kelimenin üzerine gelin',
  st2: 'Çeviri, tüm ifadeyle birlikte tam üstünde görünür.',
  st3h: 'Kaydetmek için tıklayın',
  st3: 'Kelime, cümlesiyle birlikte kelime listenize girer. Geri çıkarmak için tekrar tıklayın.',
  st4h: 'Basın',
  st4: 'Önce bir kelimenin üzerine gelin: cihazdaki yapay zekâ satırı açıklar - deyimler, argo.',
  st4mac: 'Mac’te Option+E’dir.',
  st5h: 'Chrome 138 veya yeni',
  st5: 'Çeviri cihazınızda çalışır. Adımların altındaki “Çeviriyi indir” düğmesine basın: Chrome bir dil modeli indirir - birkaç dakika sürebilir, sonra çevrimdışı çalışır.',
  dlT: 'Bu bilgisayarda çeviri',
  dlS: '{pair} paketini indirin; kelimenin üzerine gelince çeviri hemen çalışır. Başka dildeki bir video kendi paketini ister: videodaki ⚙ simgesini açtığınızda indirilir.',
  dlGo: 'Çeviriyi indir',
  dlBusy: 'İndiriliyor…',
  dlDoneT: 'Çeviri indirildi',
  dlDoneS: 'Aşağıdaki satırda bir kelimenin üzerine gelin.',
  dlRetry: 'Tekrar dene',
  dlFail: 'İndirilemedi. İnternetinizi kontrol edip tekrar deneyin.',
  dlNoApi: 'Bilgisayarda Chrome 138 veya yeni sürümü gerekir: bu tarayıcıda cihaz üzerinde çeviri yok.',
  dlNoPair: 'Chrome bu cihazda bu dil çiftini çeviremiyor.',
  dlDenied: 'Chrome indirmeye izin vermedi. Tekrar deneyin.',
  dlNoSpace: 'Diskte yeterli yer yok. Yer açıp tekrar deneyin.',
  dlHint: 'Çeviriyi indirin ve bir kelimenin üzerine gelin.',
  dlTipFail: 'Çevrilemedi.',
  more: 'Daha fazla',
  support: '♥ Eklenti ücretsiz. İşinize yarıyorsa Boosty’de destekleyin'
};

var S_JA = {
  title: 'Subtitle Translator をインストールしました',
  sub: '見ながらどんな言語も、どちらの方向でも学べます。知っておきたいことをまとめました:',
  s1h: '1. 字幕つきの動画を開く',
  s1: '<p>HTML5 プレーヤーのあるサイトならどこでも: YouTube、Netflix、Twitch、配信サイト、ローカルファイル。字幕はプレーヤー側でオンにしてください。拡張機能が自動的に取得します。</p><p>保護された動画のプレーヤーでも使えます。字幕は動画ストリームではなく、ページのマークアップから読み取ります。</p><p>サイトによっては拡張機能が邪魔になる場合、ボタン1つでそのサイトだけオフにできます: 拡張機能アイコン → 「このサイト」。</p><p>ローカルファイルでは「ファイルの URL へのアクセスを許可する」をオンにしてください: chrome://extensions → Subtitle Translator → 詳細。</p>',
  s2h: '2. ホバー、クリック、選択',
  s2: '<p>単語に<b>ホバー</b> - 訳とフレーズ全体が表示されます。</p><p><b>クリック</b> - 単語が単語リストに入り、字幕で下線が付きます。<b>もう一度クリック</b>すると削除されます。</p><p><b>複数の単語をドラッグ</b> - フレーズ全体が訳つきでリストに入ります。慣用句や決まり文句にぴったりです。</p><p>上の例はあなたの言語に翻訳されます。言語は動画の ⚙ メニューで変えられます。検索や削除ができるリストは、拡張機能のポップアップ(ツールバーのアイコン)にあります。</p><p><b>「学習とエクスポート」</b>ボタンで別ページが開きます: 間隔反復のフラッシュカード、統計、CSV、Excel、Anki、PDF へのエクスポート。</p>',
  s3h: '3. ショートカットキー',
  s3mac: 'Mac では Alt は Option (⌥) キーです。',
  s3keys: {
    mode: 'モード: ツールチップ → 二重字幕 → オフ。',
    replay: '字幕を再生し直す(切り替え直後は前の字幕)。',
    saveLine: '字幕全体をフレーズとして保存。',
    undo: '直前の保存や削除を元に戻す。',
    explain: '<b>ツールチップ表示中</b>(先に単語にホバー): 字幕のAI解説 - 慣用句、スラング。',
    speak: 'ホバー中の単語を読み上げ。ツールチップがなければ字幕全体を読み上げ。',
    adSkip: '広告をスキップ: YouTube の広告、または視聴者が SponsorBlock でマークしたスポンサー部分。'
  },
  s3tail: '<p>すべてのキーは変更できます: 拡張機能のポップアップ → 「キーボードショートカット」。</p><p>動画の ⚙ - 字幕の言語と翻訳先の言語、サイズ、位置、背景、ボタンの表示位置、ツールチップのフレーズ翻訳、ホバー時の一時停止、保存した単語の横の訳、珍しい単語のマーク、CSV エクスポートつきの単語リスト。</p>',
  s4h: '4. ヒント: DeepL キー',
  s4: '<p>無料の DeepL API キー(月50万文字)を使うと、フレーズ翻訳が慣用句に対応します。取得方法: deepl.com → API → Free。入力先: 拡張機能のポップアップ → DeepL API キー。</p><p>DeepL は一部の国では利用できず、エラー 451 を返します。その場合もキーは保存されますが、VPN 経由でのみ動作します。VPN がなければ Chrome がフレーズを翻訳します。</p>',
  foot: '単語の翻訳はお使いの端末上で動作します(Chrome 138以降)。このページの「翻訳をダウンロード」ボタンで {pair} の言語パックをダウンロードします。ほかの言語の動画には別の言語パックが必要です。動画の ⚙ を開くと自動でダウンロードが始まります。',
  steps: '5つの簡単なステップ:',
  st1h: '字幕つきの動画を開く',
  st1: 'YouTube で動画を選び、プレーヤーで字幕をオンにします。',
  st2h: '単語にホバー',
  st2: '訳が単語のすぐ上に、フレーズ全体と一緒に表示されます。',
  st3h: 'クリックで保存',
  st3: '単語が例文つきで単語リストに入ります。もう一度クリックすると取り消せます。',
  st4h: '押す',
  st4: '先に単語にホバーしてください: 端末上のAIが字幕を解説します - 慣用句、スラング。',
  st4mac: 'Mac では Option+E です。',
  st5h: 'Chrome 138 以降',
  st5: '翻訳はお使いの端末上で動作します。手順の下の「翻訳をダウンロード」を押すと、Chrome が言語モデルをダウンロードします。数分かかることがありますが、その後はオフラインで使えます。',
  dlT: 'このパソコンでの翻訳',
  dlS: '{pair} の言語パックをダウンロードすると、単語にホバーしてすぐに訳が出ます。ほかの言語の動画には別のパックが必要で、動画の ⚙ を開くとダウンロードされます。',
  dlGo: '翻訳をダウンロード',
  dlBusy: 'ダウンロード中…',
  dlDoneT: '翻訳をダウンロードしました',
  dlDoneS: '下の行の単語にホバーしてみてください。',
  dlRetry: 'もう一度',
  dlFail: 'ダウンロードできませんでした。インターネット接続を確認して、もう一度お試しください。',
  dlNoApi: 'パソコン版の Chrome 138 以降が必要です。このブラウザーでは端末内翻訳を利用できません。',
  dlNoPair: 'この端末では、Chrome はこの言語の組み合わせを翻訳できません。',
  dlDenied: 'Chrome がダウンロードを許可しませんでした。もう一度お試しください。',
  dlNoSpace: 'ディスクの空き容量が足りません。空きを作ってからもう一度お試しください。',
  dlHint: '翻訳をダウンロードして、単語にホバーしてください。',
  dlTipFail: '翻訳できませんでした。',
  more: 'もっと見る',
  support: '♥ この拡張機能は無料です。役に立ったら Boosty で支援してください'
};

var S_KO = {
  title: 'Subtitle Translator가 설치되었습니다',
  sub: '동영상을 보면서 어떤 언어든, 어느 방향이든 배우세요. 알아둘 내용:',
  s1h: '1. 자막이 있는 동영상 열기',
  s1: '<p>HTML5 플레이어를 쓰는 모든 사이트: YouTube, Netflix, Twitch, 스트리밍 사이트, 로컬 파일. 플레이어에서 자막을 켜세요 - 확장 프로그램이 자동으로 인식합니다.</p><p>보호된 동영상 플레이어에서도 작동합니다. 자막은 동영상 스트림이 아니라 페이지 마크업에서 읽습니다.</p><p>특정 사이트에서 확장 프로그램이 방해되면 버튼 하나로 끌 수 있습니다: 확장 프로그램 아이콘 → “이 사이트에서”.</p><p>로컬 파일은 “파일 URL에 대한 액세스 허용”을 켜세요: chrome://extensions → Subtitle Translator → 세부정보.</p>',
  s2h: '2. 올리기, 클릭, 선택',
  s2: '<p>단어에 <b>마우스를 올리면</b> 번역과 전체 구문이 나타납니다.</p><p><b>클릭</b>하면 단어가 단어장에 들어가고 자막에 밑줄이 표시됩니다. <b>다시 클릭</b>하면 삭제됩니다.</p><p><b>여러 단어를 드래그</b>하면 구문 전체가 번역과 함께 목록에 들어갑니다. 관용구와 정형 표현에 딱 맞습니다.</p><p>위 예시는 내 언어로 번역됩니다. 언어는 동영상의 ⚙ 메뉴에서 바꿀 수 있습니다. 검색과 삭제를 포함한 목록은 확장 프로그램 팝업(도구 모음 아이콘)에 있습니다.</p><p><b>“학습 및 내보내기”</b> 버튼은 별도 페이지를 엽니다: 간격 반복 플래시카드, 통계, CSV, Excel, Anki, PDF로 내보내기.</p>',
  s3h: '3. 단축키',
  s3mac: 'Mac에서 Alt는 Option(⌥) 키입니다.',
  s3keys: {
    mode: '모드: 툴팁 → 이중 자막 → 끄기.',
    replay: '자막 다시 재생 (변경 직후에는 이전 자막).',
    saveLine: '자막 전체를 구문으로 저장.',
    undo: '마지막 저장 또는 삭제 취소.',
    explain: '<b>툴팁이 열린 상태에서</b> (먼저 단어에 마우스를 올리세요): 자막의 AI 설명 - 관용구, 속어.',
    speak: '가리킨 단어 읽기, 툴팁이 없으면 자막 전체 읽기.',
    adSkip: '광고 건너뛰기: YouTube 광고 또는 시청자가 SponsorBlock에 표시한 스폰서 구간.'
  },
  s3tail: '<p>모든 키는 변경할 수 있습니다: 확장 프로그램 팝업 → “단축키”.</p><p>동영상의 ⚙ - 자막 언어와 번역 언어, 크기, 위치, 배경, 버튼 모서리, 툴팁의 구문 번역, 올려두면 일시정지, 저장한 단어 옆 번역, 희귀 단어 표시, CSV 내보내기가 있는 단어장.</p>',
  s4h: '4. 팁: DeepL 키',
  s4: '<p>무료 DeepL API 키(월 50만 자)를 쓰면 구문 번역이 관용구를 이해합니다. 발급: deepl.com → API → Free. 입력: 확장 프로그램 팝업 → DeepL API 키.</p><p>DeepL은 일부 국가에서 서비스되지 않으며 오류 451로 응답합니다. 키는 저장되지만 VPN을 통해서만 작동하고, VPN이 없으면 Chrome이 구문을 번역합니다.</p>',
  foot: '단어 번역은 기기에서 실행됩니다(Chrome 138 이상). 이 페이지의 “번역 다운로드” 버튼은 {pair} 언어 팩을 내려받습니다. 다른 언어의 동영상에는 별도의 언어 팩이 필요하며, 동영상의 ⚙를 열면 다운로드가 자동으로 시작됩니다.',
  steps: '간단한 다섯 단계:',
  st1h: '자막이 있는 동영상 열기',
  st1: 'YouTube에서 동영상을 고르고 플레이어에서 자막을 켜세요.',
  st2h: '단어에 마우스 올리기',
  st2: '단어 바로 위에 번역과 전체 구문이 나타납니다.',
  st3h: '클릭해서 저장',
  st3: '단어가 문장과 함께 단어장에 들어갑니다. 다시 클릭하면 뺄 수 있습니다.',
  st4h: '누르기',
  st4: '먼저 단어에 마우스를 올리세요. 기기 내 AI가 자막을 설명합니다 - 관용구, 속어.',
  st4mac: 'Mac에서는 Option+E입니다.',
  st5h: 'Chrome 138 이상',
  st5: '번역은 기기에서 실행됩니다. 단계 아래의 “번역 다운로드”를 누르면 Chrome이 언어 모델을 다운로드합니다 - 몇 분 걸릴 수 있으며, 이후에는 오프라인에서도 작동합니다.',
  dlT: '이 컴퓨터에서의 번역',
  dlS: '{pair} 언어 팩을 다운로드하면 단어에 마우스를 올리는 즉시 번역이 나옵니다. 다른 언어의 동영상에는 별도의 팩이 필요하며, 동영상의 ⚙를 열면 다운로드됩니다.',
  dlGo: '번역 다운로드',
  dlBusy: '다운로드 중…',
  dlDoneT: '번역을 다운로드했습니다',
  dlDoneS: '아래 줄의 단어에 마우스를 올려 보세요.',
  dlRetry: '다시 시도',
  dlFail: '다운로드하지 못했습니다. 인터넷 연결을 확인하고 다시 시도하세요.',
  dlNoApi: '컴퓨터용 Chrome 138 이상이 필요합니다. 이 브라우저에서는 기기 내 번역을 사용할 수 없습니다.',
  dlNoPair: 'Chrome이 이 기기에서 이 언어 조합을 번역할 수 없습니다.',
  dlDenied: 'Chrome이 다운로드를 허용하지 않았습니다. 다시 시도하세요.',
  dlNoSpace: '디스크 공간이 부족합니다. 공간을 확보한 뒤 다시 시도하세요.',
  dlHint: '번역을 다운로드한 뒤 단어에 마우스를 올려 보세요.',
  dlTipFail: '번역하지 못했습니다.',
  more: '더보기',
  support: '♥ 확장 프로그램은 무료입니다. 도움이 되셨다면 Boosty에서 후원해 주세요'
};

var S_ID = {
  title: 'Subtitle Translator terpasang',
  sub: 'Pelajari bahasa apa pun, ke arah mana pun, sambil menonton. Semua yang perlu kamu tahu:',
  s1h: '1. Buka video dengan subtitel',
  s1: '<p>Situs apa pun dengan pemutar HTML5: YouTube, Netflix, Twitch, situs streaming, file lokal. Aktifkan subtitel di pemutarnya sendiri - ekstensi menangkapnya otomatis.</p><p>Pemutar dengan video terproteksi juga bisa: subtitel dibaca dari markup halaman, bukan dari aliran video.</p><p>Kalau ekstensi mengganggu di suatu situs, matikan di sana dengan satu tombol: ikon ekstensi → “Di situs ini”.</p><p>Untuk file lokal, aktifkan “Izinkan akses ke URL file”: chrome://extensions → Subtitle Translator → Detail.</p>',
  s2h: '2. Arahkan, klik, pilih',
  s2: '<p><b>Arahkan kursor</b> ke kata - terjemahan plus seluruh frasanya.</p><p><b>Klik</b> - kata masuk ke daftar katamu dan digarisbawahi di subtitel. <b>Klik lagi</b> untuk menghapusnya.</p><p><b>Seret melewati beberapa kata</b> - seluruh frasa masuk ke daftar beserta terjemahannya: pas untuk idiom dan ungkapan tetap.</p><p>Contoh di atas menerjemahkan ke bahasamu; ganti di menu ⚙ pada video. Daftarnya sendiri - pencarian dan penghapusan - ada di popup ekstensi (ikon di toolbar).</p><p>Tombol <b>“Belajar dan ekspor”</b> membuka halaman terpisah: kartu hafalan dengan pengulangan berjarak, statistik, dan ekspor ke CSV, Excel, Anki, atau PDF.</p>',
  s3h: '3. Pintasan',
  s3mac: 'Di Mac, Alt adalah tombol Option (⌥).',
  s3keys: {
    mode: 'mode: tooltip → subtitel ganda → mati.',
    replay: 'ulangi baris (tepat setelah pergantian - baris sebelumnya).',
    saveLine: 'simpan seluruh baris sebagai frasa.',
    undo: 'batalkan simpan atau hapus terakhir.',
    explain: '<b>saat tooltip terbuka</b> (arahkan kursor ke kata dulu): penjelasan AI untuk baris - idiom, slang.',
    speak: 'ucapkan kata di bawah kursor, atau seluruh baris jika tidak ada tooltip.',
    adSkip: 'lewati iklan: iklan YouTube, atau segmen sponsor jika penonton menandainya di SponsorBlock.'
  },
  s3tail: '<p>Setiap tombol bisa diubah: popup ekstensi → “Pintasan keyboard”.</p><p>⚙ di video - bahasa subtitel dan bahasa tujuan, ukuran, posisi, latar, sudut tombol, terjemahan frasa di tooltip, jeda saat kursor di atas kata, terjemahan di samping kata tersimpan, penanda kata langka, dan daftar kata dengan ekspor CSV.</p>',
  s4h: '4. Tips: kunci DeepL',
  s4: '<p>Kunci API DeepL gratis (500 ribu karakter/bulan) membuat terjemahan frasa paham idiom. Dapatkan: deepl.com → API → Free. Tempel: popup ekstensi → Kunci API DeepL.</p><p>DeepL tidak melayani beberapa negara dan menjawab dengan error 451. Kunci tetap disimpan, tapi hanya berfungsi lewat VPN; tanpa itu Chrome yang menerjemahkan frasa.</p>',
  foot: 'Terjemahan kata berjalan di perangkatmu (Chrome 138+). Tombol “Unduh terjemahan” di halaman ini mengunduh paket {pair}. Video dalam bahasa lain butuh paketnya sendiri: buka ⚙ di video dan unduhan mulai sendiri.',
  steps: 'Lima langkah singkat:',
  st1h: 'Buka video dengan subtitel',
  st1: 'Buka YouTube, pilih video, dan aktifkan subtitel di pemutar.',
  st2h: 'Arahkan kursor ke kata',
  st2: 'Terjemahan muncul tepat di atasnya, bersama seluruh frasanya.',
  st3h: 'Klik untuk menyimpan',
  st3: 'Kata masuk ke daftar katamu beserta kalimatnya. Klik lagi untuk mengeluarkannya.',
  st4h: 'Tekan',
  st4: 'Arahkan kursor ke kata dulu: AI di perangkat menjelaskan baris - idiom, slang.',
  st4mac: 'Di Mac tombolnya Option+E.',
  st5h: 'Chrome 138 atau lebih baru',
  st5: 'Terjemahan berjalan di perangkatmu. Tekan “Unduh terjemahan” di bawah langkah-langkah: Chrome mengunduh model bahasa - bisa memakan beberapa menit, setelah itu berfungsi offline.',
  dlT: 'Terjemahan di komputer ini',
  dlS: 'Unduh paket {pair}, lalu arahkan kursor ke kata dan terjemahan langsung muncul. Video dalam bahasa lain butuh paketnya sendiri: paket itu terunduh saat kamu membuka ⚙ di video.',
  dlGo: 'Unduh terjemahan',
  dlBusy: 'Mengunduh…',
  dlDoneT: 'Terjemahan terunduh',
  dlDoneS: 'Arahkan kursor ke kata di baris di bawah.',
  dlRetry: 'Coba lagi',
  dlFail: 'Gagal mengunduh. Periksa internetmu dan coba lagi.',
  dlNoApi: 'Perlu Chrome 138 atau lebih baru di komputer: peramban ini tidak punya terjemahan di perangkat.',
  dlNoPair: 'Chrome tidak bisa menerjemahkan pasangan bahasa ini di perangkat ini.',
  dlDenied: 'Chrome tidak mengizinkan pengunduhan. Coba lagi.',
  dlNoSpace: 'Ruang disk tidak cukup. Kosongkan ruang lalu coba lagi.',
  dlHint: 'Unduh terjemahannya lalu arahkan kursor ke kata.',
  dlTipFail: 'Gagal menerjemahkan.',
  more: 'Selengkapnya',
  support: '♥ Ekstensi ini gratis. Kalau membantumu - dukung di Boosty'
};

var S_ZH_CN = {
  title: 'Subtitle Translator 安装成功',
  sub: '边看边学任何语言,支持双向翻译。你需要了解的一切:',
  s1h: '1. 打开带字幕的视频',
  s1: '<p>任何使用 HTML5 播放器的网站都可以:YouTube、Netflix、Twitch、流媒体网站、本地文件。请在播放器中打开字幕 - 扩展会自动识别。</p><p>受保护视频的播放器同样适用:字幕是从页面标记中读取的,而不是视频流。</p><p>如果扩展在某个网站上造成干扰,可以用一个按钮在该网站关闭它:扩展图标 → “在此网站”。</p><p>本地文件需要开启“允许访问文件网址”:chrome://extensions → Subtitle Translator → 详情。</p>',
  s2h: '2. 悬停、点击、选择',
  s2: '<p><b>悬停</b>在单词上 - 显示翻译和整句短语。</p><p><b>点击</b> - 单词会加入生词本,并在字幕中加下划线。<b>再点一次</b>即可移除。</p><p><b>拖选多个单词</b> - 整个短语连同翻译加入列表:正适合习语和固定搭配。</p><p>上面的示例会翻译成你的语言;可在视频上的 ⚙ 菜单中更改。列表本身(搜索和移除)在扩展弹窗(工具栏图标)中。</p><p><b>“学习与导出”</b>按钮会打开单独的页面:间隔重复闪卡、统计,以及导出为 CSV、Excel、Anki 或 PDF。</p>',
  s3h: '3. 快捷键',
  s3mac: '在 Mac 上,Alt 是 Option (⌥) 键。',
  s3keys: {
    mode: '模式:提示框 → 双语字幕 → 关闭。',
    replay: '重播当前句(刚切换后 - 重播上一句)。',
    saveLine: '将整句保存为短语。',
    undo: '撤销上一次保存或移除。',
    explain: '<b>打开提示框时</b>(先悬停单词):AI 讲解整句 - 习语、俚语。',
    speak: '朗读悬停的单词;未打开提示框时朗读整句。',
    adSkip: '跳过广告:YouTube 广告,或观众在 SponsorBlock 中标记的赞助片段。'
  },
  s3tail: '<p>每个按键都可以修改:扩展弹窗 → “键盘快捷键”。</p><p>视频上的 ⚙ - 字幕语言和目标语言、大小、偏移、背景、按钮位置、提示框中的短语翻译、悬停暂停、已保存单词旁的翻译、生僻词标记,以及带 CSV 导出的生词本。</p>',
  s4h: '4. 小技巧:DeepL 密钥',
  s4: '<p>免费的 DeepL API 密钥(每月 50 万字符)能让短语翻译识别习语。获取方式:deepl.com → API → Free。填写位置:扩展弹窗 → DeepL API 密钥。</p><p>DeepL 不为部分国家和地区提供服务,会返回错误 451。密钥仍会保存,但只有通过 VPN 才能使用;没有 VPN 时由 Chrome 翻译短语。</p>',
  foot: '单词翻译在你的设备上运行(Chrome 138+)。本页的“下载翻译”按钮会下载 {pair} 语言包。其他语言的视频需要各自的语言包:在视频上打开 ⚙,就会自动开始下载。',
  steps: '五个简单步骤:',
  st1h: '打开带字幕的视频',
  st1: '打开 YouTube,选一个视频,并在播放器中打开字幕。',
  st2h: '悬停在单词上',
  st2: '翻译会直接显示在单词上方,同时显示整句短语。',
  st3h: '点击保存',
  st3: '单词连同例句加入你的生词本。再点一次即可取出。',
  st4h: '按',
  st4: '先悬停在单词上:设备上的 AI 会讲解整句 - 习语、俚语。',
  st4mac: '在 Mac 上是 Option+E。',
  st5h: 'Chrome 138 或更高版本',
  st5: '翻译在你的设备上运行。请点击步骤下方的“下载翻译”,Chrome 会下载语言模型 - 可能需要几分钟,之后可离线使用。',
  dlT: '在这台电脑上翻译',
  dlS: '下载 {pair} 语言包后,悬停在单词上就能立刻显示翻译。其他语言的视频需要各自的语言包,在视频上打开 ⚙ 时会自动下载。',
  dlGo: '下载翻译',
  dlBusy: '正在下载…',
  dlDoneT: '翻译已下载',
  dlDoneS: '把鼠标悬停在下面这行的单词上。',
  dlRetry: '重试',
  dlFail: '下载失败。请检查网络后重试。',
  dlNoApi: '需要电脑版 Chrome 138 或更高版本:此浏览器不支持设备端翻译。',
  dlNoPair: 'Chrome 无法在此设备上翻译这个语言组合。',
  dlDenied: 'Chrome 未允许下载。请重试。',
  dlNoSpace: '磁盘空间不足。请腾出空间后重试。',
  dlHint: '请先下载翻译,再悬停在单词上。',
  dlTipFail: '翻译失败。',
  more: '更多',
  support: '♥ 扩展免费。如果它对你有帮助 - 欢迎在 Boosty 上支持'
};

var S_ZH_TW = {
  title: 'Subtitle Translator 已安裝',
  sub: '邊看影片邊學任何語言，雙向皆可。你需要知道的一切：',
  s1h: '1. 開啟有字幕的影片',
  s1: '<p>任何使用 HTML5 播放器的網站都可以：YouTube、Netflix、Twitch、串流網站、本機檔案。請在播放器中開啟字幕 - 擴充功能會自動抓取。</p><p>受保護的影片播放器也適用：字幕是從頁面標記讀取，而不是從影片串流。</p><p>如果擴充功能在某個網站造成干擾，可用一個按鈕在該網站關閉：擴充功能圖示 → 「在此網站」。</p><p>若要用於本機檔案，請啟用「允許存取檔案網址」：chrome://extensions → Subtitle Translator → 詳細資料。</p>',
  s2h: '2. 滑過、點擊、選取',
  s2: '<p><b>滑過</b>單字 - 顯示翻譯與整個片語。</p><p><b>點擊</b> - 單字會加入你的單字本，並在字幕中加上底線。<b>再點一次</b>即可移除。</p><p><b>拖曳選取多個單字</b> - 整個片語會連同翻譯加入清單：最適合用在慣用語和固定搭配。</p><p>上方範例會翻成你的語言；可在影片上的 ⚙ 選單中更改。清單本身 - 搜尋與移除 - 位於擴充功能彈出視窗（工具列圖示）。</p><p><b>「學習與匯出」</b>按鈕會開啟獨立頁面：間隔重複的字卡、統計，以及匯出成 CSV、Excel、Anki 或 PDF。</p>',
  s3h: '3. 快速鍵',
  s3mac: '在 Mac 上，Alt 是 Option (⌥) 鍵。',
  s3keys: {
    mode: '模式：提示框 → 雙語字幕 → 關閉。',
    replay: '重播此句（變更後立即使用 - 重播上一句）。',
    saveLine: '將整句儲存為片語。',
    undo: '復原上次的儲存或移除。',
    explain: '<b>提示框開啟時</b>（先滑過單字）：AI 解說此句 - 慣用語、俚語。',
    speak: '朗讀滑過的單字；若未開啟提示框，則朗讀整句。',
    adSkip: '略過廣告：YouTube 廣告，或觀眾在 SponsorBlock 標記的贊助段落。'
  },
  s3tail: '<p>每個按鍵都能更改：擴充功能彈出視窗 → 「鍵盤快速鍵」。</p><p>影片上的 ⚙ - 字幕語言與目標語言、大小、位移、背景、按鈕角落、提示框中的片語翻譯、滑過時暫停、已儲存單字旁的翻譯、罕見單字標記，以及可匯出 CSV 的單字本。</p>',
  s4h: '4. 小技巧：DeepL 金鑰',
  s4: '<p>免費的 DeepL API 金鑰（每月 50 萬字元）可讓片語翻譯理解慣用語。取得方式：deepl.com → API → Free。貼上位置：擴充功能彈出視窗 → DeepL API 金鑰。</p><p>DeepL 不為部分國家或地區提供服務，並會回應錯誤 451。金鑰仍會儲存，但必須透過 VPN 才能使用；沒有 VPN 時由 Chrome 翻譯片語。</p>',
  foot: '單字翻譯在你的裝置上執行（Chrome 138 以上）。本頁的「下載翻譯」按鈕會下載 {pair} 語言包。其他語言的影片需要各自的語言包：在影片上開啟 ⚙，就會自動開始下載。',
  steps: '五個簡單步驟：',
  st1h: '開啟有字幕的影片',
  st1: '前往 YouTube，選一部影片，並在播放器中開啟字幕。',
  st2h: '滑過單字',
  st2: '翻譯會直接顯示在單字上方，並附上整個片語。',
  st3h: '點擊即可儲存',
  st3: '單字會連同句子加入你的單字本。再點一次即可取消。',
  st4h: '按下',
  st4: '先滑過單字：裝置上的 AI 會解說此句 - 慣用語、俚語。',
  st4mac: '在 Mac 上是 Option+E。',
  st5h: 'Chrome 138 或更新版本',
  st5: '翻譯在你的裝置上執行。請點擊步驟下方的「下載翻譯」，Chrome 會下載語言模型 - 可能需要幾分鐘，之後即可離線使用。',
  dlT: '在這台電腦上翻譯',
  dlS: '下載 {pair} 語言包後，滑過單字就能立刻顯示翻譯。其他語言的影片需要各自的語言包，在影片上開啟 ⚙ 時會自動下載。',
  dlGo: '下載翻譯',
  dlBusy: '下載中…',
  dlDoneT: '翻譯已下載',
  dlDoneS: '請將滑鼠移到下方這一行的單字上。',
  dlRetry: '重試',
  dlFail: '下載失敗。請檢查網路後再試一次。',
  dlNoApi: '需要電腦版 Chrome 138 或更新版本：此瀏覽器不支援裝置端翻譯。',
  dlNoPair: 'Chrome 無法在此裝置上翻譯這個語言組合。',
  dlDenied: 'Chrome 未允許下載。請再試一次。',
  dlNoSpace: '磁碟空間不足。請釋出空間後再試一次。',
  dlHint: '請先下載翻譯，再滑過單字。',
  dlTipFail: '翻譯失敗。',
  more: '更多',
  support: '♥ 此擴充功能免費。如果對你有幫助 - 歡迎在 Boosty 贊助'
};

var S_ALL = { en: S_EN, ru: S_RU, uk: S_UK, es: S_ES, de: S_DE, pt: S_PT, pl: S_PL, cs: S_CS, fr: S_FR, it: S_IT, tr: S_TR, ja: S_JA, ko: S_KO, id: S_ID, 'zh-CN': S_ZH_CN, 'zh-TW': S_ZH_TW };
var S = S_ALL[LANG] || S_EN;

function set(id, value, html) {
  var el = document.getElementById(id);
  if (html) el.innerHTML = value; else el.textContent = value;
}

set('t-title', S.title);
// 1.20: under the title - "Five quick steps:", the old promise line left together
// with the long cards under "More".
set('t-sub', S.steps);
set('t-more', S.more);
['1', '2', '3', '5'].forEach(function (n) { set('t-st' + n + 'h', S['st' + n + 'h']); set('t-st' + n, S['st' + n]); });
set('t-s1h', S.s1h); set('t-s1', S.s1, true);
set('t-s2h', S.s2h); set('t-s2', S.s2, true);
set('t-s3h', S.s3h);

// Keys come from the user's key map: by default the same Alt+letter (Option on a Mac), but if they were
// already reassigned, the page must not name the old ones.
function kbd(label) {
  return label.split('+').map(function (part) {
    return '<kbd>' + part.replace(/[&<>"]/g, function (c) { return '&#' + c.charCodeAt(0) + ';'; }) + '</kbd>';
  }).join('+');
}

function paintKeys(map) {
  var order = ['mode', 'replay', 'saveLine', 'undo', 'explain', 'speak', 'adSkip'];
  // On a Mac the labels already say "⌥ Option+S"; the line is for those looking for "Alt".
  var html = SubtitleKeymap.isMac ? '<p>' + S.s3mac + '</p>' : '';
  order.forEach(function (id) {
    var label = SubtitleKeymap.label(map[id]);
    if (label) html += '<p>' + kbd(label) + ' - ' + S.s3keys[id] + '</p>';
  });
  set('t-s3', html + S.s3tail, true);
}

// Step 4 - the same explain key as in the current key map (Option on a Mac).
// The phrase "On a Mac this is Option+E" is right only for Alt+E off a Mac: on a Mac the key is already
// named in the title, and after a reassignment the phrase would name the old one.
function paintSteps(map) {
  var label = SubtitleKeymap.label(map.explain);
  set('t-st4h', S.st4h + (label ? ' ' + kbd(label) : ''), true);
  set('t-st4', S.st4 + (!SubtitleKeymap.isMac && label === 'Alt+E' ? ' ' + S.st4mac : ''));
}

paintKeys(SubtitleKeymap.defaults());
paintSteps(SubtitleKeymap.defaults());
try {
  chrome.storage.sync.get([SubtitleKeymap.STORAGE_KEY], function (items) {
    paintKeys(SubtitleKeymap.resolve(items && items[SubtitleKeymap.STORAGE_KEY]));
    paintSteps(SubtitleKeymap.resolve(items && items[SubtitleKeymap.STORAGE_KEY]));
  });
} catch (e) { /* no storage - default keys */ }
/* ---------------- 1.21: the translation pack is downloaded here, with a button ----------------
   The extension page sees Translator directly, and a click is the user gesture that
   Translator.create needs while the pack is not downloaded. Progress - downloadprogress {loaded: 0..1}.
   The sample line is live: hovering a word calls translate() of the same instance. There is no
   pre-written "translation": before the download the caption says "download the translation and hover a word".
   If the pack is already 'downloading' (from a video or another tab), create is not called without a gesture -
   Chrome may refuse, and the user would see an error they did not cause. Show "Downloading…"
   with a button; the first click picks up the download with progress. */

var NBSP = ' ';
var TARGETS = ['en', 'ru', 'uk', 'pl', 'cs', 'sk', 'sl', 'hr', 'bg', 'ro', 'hu', 'el', 'de', 'nl', 'da', 'no', 'sv', 'fi', 'lt', 'es', 'pt', 'fr', 'it', 'tr', 'ar', 'he', 'hi', 'bn', 'mr', 'ta', 'te', 'kn', 'th', 'vi', 'id', 'ja', 'ko', 'zh', 'zh-Hant'];
// Sample: a word in the "from" language. When translating into English the pair is es -> en (like status() in
// background.js: Chrome always calls the en -> en pair 'unavailable'), and the sample is Spanish.
var SAMPLES = {
  en: { line: 'She has been working on this stubborn problem for weeks.', word: 'stubborn' },
  es: { line: 'Lleva semanas trabajando en este problema tan obstinado.', word: 'obstinado' }
};
var SETTINGS_KEY = 'subtitle-translator:settings';

var dl = document.getElementById('dl');
var dlTitle = document.getElementById('dl-title');
var dlText = document.getElementById('dl-text');
var dlBar = document.getElementById('dl-bar');
var dlBtn = document.getElementById('dl-btn');
var dlHint = document.getElementById('t-demo-hint');
var tip = document.getElementById('t-demo-tip');
var lineEl = document.getElementById('t-demo-line');

var pair = null;          // { src, tgt }
var translator = null;    // instance after create
var state = 'check';
var pickup = false;       // 'downloading' from the start without a gesture: "Downloading…" has a button
var tipSeq = 0;           // hover number: a late answer for the previous word does not overwrite the new one
var phraseText = '';
var phraseAnswer;         // promise of the whole line's translation, one per page

function browserTarget() {
  var raw = '';
  try { raw = chrome.i18n.getUILanguage(); } catch (e) { raw = ''; }
  if (!raw) { try { raw = navigator.language || ''; } catch (e2) { raw = ''; } }
  raw = String(raw).toLowerCase().split(/[-_]/)[0];
  return TARGETS.indexOf(raw) === -1 ? 'en' : raw;
}

function pairFor(target) {
  return { src: String(target).toLowerCase().split(/[-_]/)[0] === 'en' ? 'es' : 'en', tgt: target };
}

function withTarget(cb) {
  var done = false;
  function finish(target) { if (!done) { done = true; cb(target || browserTarget()); } }
  try {
    chrome.storage.local.get([SETTINGS_KEY], function (items) {
      var saved = items && items[SETTINGS_KEY];
      finish(saved && saved.targetLanguage);
    });
  } catch (e) { finish(null); }
}

// The texts name the pair the button downloads: {pair} = "EN → RU".
function withPair(text) {
  return pair ? text.replace('{pair}', pair.src.toUpperCase() + NBSP + '→' + NBSP + pair.tgt.toUpperCase()) : text;
}

function show(el, on) { if (on) el.removeAttribute('hidden'); else el.setAttribute('hidden', ''); }

function tick() {
  var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'ok');
  svg.setAttribute('viewBox', '0 0 16 16');
  svg.setAttribute('aria-hidden', 'true');
  var path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  path.setAttribute('d', 'M3 8.5l3.2 3.2L13 4.8');
  path.setAttribute('fill', 'none');
  path.setAttribute('stroke', 'currentColor');
  path.setAttribute('stroke-width', '2');
  path.setAttribute('stroke-linecap', 'round');
  path.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(path);
  return svg;
}

// state: check (not known yet) | idle (button) | busy (pct, or null without events) | done | fail | noapi | nopair
function render(next, pct, message) {
  state = next;
  dl.setAttribute('data-state', next);
  dl.setAttribute('aria-busy', next === 'busy' ? 'true' : 'false');
  document.getElementById('dl-pair').textContent = pair ? pair.src.toUpperCase() + ' → ' + pair.tgt.toUpperCase() : '';
  dlTitle.textContent = '';
  if (next === 'done') dlTitle.appendChild(tick());
  var title = S.dlT;
  if (next === 'busy') title = S.dlBusy + (pct === null || pct === undefined ? '' : NBSP + pct + NBSP + '%');
  else if (next === 'done') title = S.dlDoneT;
  dlTitle.appendChild(document.createTextNode(title));
  var text = '';
  if (next === 'idle' || (next === 'busy' && pickup)) text = withPair(S.dlS);
  else if (next === 'done') text = S.dlDoneS;
  else if (next === 'noapi') text = S.dlNoApi;
  else if (next === 'nopair') text = S.dlNoPair;
  else if (next === 'fail') text = message || S.dlFail;
  dlText.textContent = text;
  show(dlText, !!text);
  // Red only for what failed for the user; "needs Chrome 138" and "pair not supported" are information, not errors.
  dlText.classList.toggle('bad', next === 'fail');
  if (next === 'fail') dlText.setAttribute('role', 'alert'); else dlText.removeAttribute('role');
  var determinate = next === 'busy' && pct !== null && pct !== undefined;
  show(dlBar, determinate);
  if (determinate) {
    dlBar.setAttribute('aria-valuenow', String(pct));
    dlBar.firstElementChild.style.width = pct + '%';
  } else {
    dlBar.removeAttribute('aria-valuenow');
    dlBar.firstElementChild.style.width = '0';
  }
  show(dlBtn, next === 'idle' || next === 'fail' || (next === 'busy' && pickup));
  dlBtn.textContent = next === 'fail' ? S.dlRetry : S.dlGo;
  dlBtn.classList.toggle('primary', next !== 'fail');
  dlBtn.disabled = false;
  show(dlHint, next === 'idle' || next === 'busy' || next === 'fail');
  show(dl, next !== 'check');
}

function reason(err) {
  var name = String(err && err.name || '');
  var msg = String(err && err.message || '');
  if (name === 'NotAllowedError') return S.dlDenied;
  if (name === 'QuotaExceededError' || /space|quota|disk|storage/i.test(msg)) return S.dlNoSpace;
  return S.dlFail;
}

function failed(err) {
  if (err && err.name === 'NotSupportedError') render('nopair');
  else render('fail', null, reason(err));
}

function ready(t) {
  translator = t;
  render('done');
  [].forEach.call(lineEl.querySelectorAll('.w'), function (w) { w.classList.add('live'); w.setAttribute('tabindex', '0'); });
}

// create from the click handler: the user gesture is still alive, there is no await before create.
function download() {
  pickup = false;
  render('busy', null);
  var opts = {
    sourceLanguage: pair.src,
    targetLanguage: pair.tgt,
    monitor: function (m) {
      m.addEventListener('downloadprogress', function (e) {
        if (state !== 'busy') return;
        var loaded = Number(e && e.loaded);
        if (e && e.total > 0 && loaded > 1) loaded = loaded / e.total;
        if (!isFinite(loaded)) return;
        render('busy', Math.round(Math.min(1, Math.max(0, loaded)) * 100));
      });
    }
  };
  var made;
  try { made = Translator.create(opts); } catch (e) { made = Promise.reject(e); }
  made.then(ready, failed);
}

// The pack is already there: an instance without a monitor and without noise, the card says "downloaded" at once.
function load() {
  var made;
  try { made = Translator.create({ sourceLanguage: pair.src, targetLanguage: pair.tgt }); } catch (e) { made = Promise.reject(e); }
  made.then(ready, failed);
}

dlBtn.addEventListener('click', function () { if (state === 'idle' || state === 'fail' || (state === 'busy' && pickup)) download(); });

function paintLine() {
  var sample = SAMPLES[pair.src];
  phraseText = sample.line;
  lineEl.textContent = '';
  lineEl.setAttribute('lang', pair.src);
  sample.line.split(/(\p{L}[\p{L}'’-]*)/u).forEach(function (part, i) {
    if (!part) return;
    if (i % 2 === 0) { lineEl.appendChild(document.createTextNode(part)); return; }
    var w = document.createElement('span');
    w.className = 'w' + (part === sample.word ? ' hint' : '');
    w.textContent = part;
    lineEl.appendChild(w);
  });
}

function hideTip() {
  tipSeq++;
  tip.classList.remove('on');
  [].forEach.call(lineEl.querySelectorAll('.w.on'), function (w) { w.classList.remove('on'); });
}

function showTip(w) {
  if (!translator || !w.classList.contains('live')) return;
  var word = w.textContent;
  var mine = ++tipSeq;
  [].forEach.call(lineEl.querySelectorAll('.w.on, .w.hint'), function (x) { x.classList.remove('on', 'hint'); });
  w.classList.add('on');
  var phrase = document.getElementById('t-demo-phrase');
  function paint(text, withPhrase) {
    document.getElementById('t-demo-src').textContent = word;
    document.getElementById('t-demo-word').textContent = text;
    if (!withPhrase) show(phrase, false);
    tip.classList.add('on');
  }
  translator.translate(word).then(function (text) {
    if (mine !== tipSeq) return;
    paint(text, false);
    if (!phraseAnswer) phraseAnswer = translator.translate(phraseText);
    phraseAnswer.then(function (full) {
      if (mine !== tipSeq) return;
      phrase.textContent = full;
      show(phrase, !!full);
    }, function () { phraseAnswer = null; });
  }, function () {
    if (mine !== tipSeq) return;
    paint(S.dlTipFail, false);
  });
}

lineEl.addEventListener('mouseover', function (e) {
  var w = e.target.closest && e.target.closest('.w');
  if (w && lineEl.contains(w)) showTip(w);
});
lineEl.addEventListener('mouseout', function (e) {
  var to = e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.w');
  if (!to) hideTip();
});
lineEl.addEventListener('focusin', function (e) {
  var w = e.target.closest && e.target.closest('.w');
  if (w) showTip(w);
});
lineEl.addEventListener('focusout', hideTip);

set('t-demo-hint', S.dlHint);
render('check');
if (typeof Translator === 'undefined') {
  withTarget(function (target) { pair = pairFor(target); paintLine(); set('t-foot', withPair(S.foot)); render('noapi'); });
} else {
  withTarget(function (target) {
    pair = pairFor(target);
    paintLine();
    set('t-foot', withPair(S.foot));
    var asked = false;
    // If availability stays silent, the user is not left without a button: a click still asks Chrome honestly.
    var wait = setTimeout(function () { if (state === 'check') render('idle'); }, 2000);
    Translator.availability({ sourceLanguage: pair.src, targetLanguage: pair.tgt }).then(function (a) {
      clearTimeout(wait);
      if (asked) return;
      asked = true;
      // An answer later than the timer: while nobody has clicked (idle) it is still valid; after a click it is not.
      if (state === 'idle') {
        if (a === 'available') load();
        else if (a === 'unavailable') render('nopair');
        return;
      }
      if (state !== 'check') return;
      if (a === 'available') load();
      else if (a === 'downloading') {
        if (navigator.userActivation && navigator.userActivation.isActive) download();
        else { pickup = true; render('busy', null); }
      } else if (a === 'unavailable') render('nopair');
      else render('idle');
    }, function () {
      clearTimeout(wait);
      if (state === 'check') render('nopair');
    });
  });
}

set('t-s4h', S.s4h); set('t-s4', S.s4, true);
document.getElementById('t-support').textContent = S.support;
document.documentElement.lang = LANG;
SubtitleUiLang.verify('subtitle-translator:settings', function () { location.reload(); });
