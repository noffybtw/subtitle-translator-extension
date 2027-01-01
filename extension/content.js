// Subtitle Translator - content script (MV3 port of the userscript).
// Same engine as subtitle-translator.user.js, with all fixes. Differences of the port:
//   - storage is chrome.storage.local, shared by all sites;
//   - if Translator is not visible in the isolated world - translation through the service worker;
//   - Alt+E: explaining a word in context through the Prompt API (Chrome gives it only to extensions);
//   - UI in EN, RU for a Russian browser locale.

(function () {
  'use strict';

  if (window.__subtitleTranslatorLoaded) return;
  window.__subtitleTranslatorLoaded = true;

  // Both worlds see the DOM marker - the page and the isolated world. It keeps the extension
  // from running twice; if the userscript is installed too, it has to be turned off by hand.
  if (document.documentElement) {
    if (document.documentElement.hasAttribute('data-subtitle-translator')) return;
    document.documentElement.setAttribute('data-subtitle-translator', '1');
  }

  /* ======================= i18n ======================= */

  // UI language: the user's choice in the popup (settings.uiLanguage) or the browser language.
  // Until storage answers - the browser language; boot() sets the chosen one.
  var UI_LANGS = ['en', 'uk', 'ru', 'es', 'de', 'pt', 'pl', 'cs', 'fr', 'it', 'tr', 'ja', 'ko', 'id', 'zh-CN', 'zh-TW'];

  // The same choice as in ui-lang.js for the extension pages: es-*, de-*, pt-*
  // (the Brazilian text for pt-PT too), pl, cs, fr, it, tr, ja, ko, id (and the old in);
  // Chinese: Hant, TW, HK, MO - zh-TW, the rest - zh-CN; anything else - English.
  function browserUiLang() {
    try {
      var ui = (typeof chrome !== 'undefined' && chrome.i18n && chrome.i18n.getUILanguage)
        ? chrome.i18n.getUILanguage() : (navigator.language || 'en');
      var raw = String(ui || '').toLowerCase();
      if (/^zh(?:[-_]|$)/.test(raw)) {
        if (/[-_]hant(?:[-_]|$)/.test(raw)) return 'zh-TW';
        if (/[-_]hans(?:[-_]|$)/.test(raw)) return 'zh-CN';
        return /[-_](tw|hk|mo)(?:[-_]|$)/.test(raw) ? 'zh-TW' : 'zh-CN';
      }
      var m = /^(uk|ru|es|de|pt|pl|cs|fr|it|tr|ja|ko|id|in)(?:[-_]|$)/.exec(raw);
      if (!m) return 'en';
      return m[1] === 'in' ? 'id' : m[1];
    } catch (e) { return 'en'; }
  }

  var LANG = browserUiLang();

  // true - the language changed, and the built overlay labels must be rebuilt.
  function setUiLanguage(choice) {
    var next = UI_LANGS.indexOf(choice) !== -1 ? choice : browserUiLang();
    if (next === LANG) return false;
    LANG = next;
    return true;
  }

  var STRINGS = {
    mode_hover: { ru: 'Наведи на слово - перевод. Клик: DUAL', en: 'Hover a word for translation. Click: DUAL', uk: 'Наведи на слово - переклад. Клік: DUAL', es: 'Pasa el ratón por una palabra para traducirla. Clic: DUAL', de: 'Fahr über ein Wort für die Übersetzung. Klick: DUAL', pt: 'Passe o mouse numa palavra para traduzir. Clique: DUAL', pl: 'Najedź na słowo, aby zobaczyć tłumaczenie. Klik: DUAL', cs: 'Najeď na slovo a uvidíš překlad. Klik: DUAL', fr: 'Survolez un mot pour le traduire. Clic : DOUBLE', it: 'Passa su una parola per tradurla. Clic: DUAL', tr: 'Çeviri için kelimenin üzerine gelin. Tıklayın: ÇİFT', ja: '単語にホバーで翻訳。クリック: 二重字幕', ko: '단어에 마우스를 올리면 번역. 클릭: 이중', id: 'Arahkan ke kata untuk terjemahan. Klik: DUAL', 'zh-CN': '悬停单词查看翻译。点击:双语', 'zh-TW': '滑過單字即可翻譯。點擊：DUAL' },
    mode_dual: { ru: 'Строка перевода под репликой. Клик: OFF', en: 'Translation line under subtitles. Click: OFF', uk: 'Рядок перекладу під реплікою. Клік: OFF', es: 'Línea de traducción bajo los subtítulos. Clic: OFF', de: 'Übersetzungszeile unter den Untertiteln. Klick: OFF', pt: 'Linha de tradução sob as legendas. Clique: OFF', pl: 'Linia tłumaczenia pod napisami. Klik: OFF', cs: 'Řádek překladu pod titulky. Klik: OFF', fr: 'Ligne de traduction sous les sous-titres. Clic : NON', it: 'Riga di traduzione sotto i sottotitoli. Clic: OFF', tr: 'Altyazının altında çeviri satırı. Tıklayın: KAPALI', ja: '字幕の下に訳の行を表示。クリック: オフ', ko: '자막 아래에 번역 줄 표시. 클릭: 끄기', id: 'Baris terjemahan di bawah subtitel. Klik: OFF', 'zh-CN': '字幕下方显示翻译行。点击:关闭', 'zh-TW': '字幕下方顯示翻譯行。點擊：OFF' },
    mode_off: { ru: 'Перевод выключен - субтитры показывает плеер. Клик: HOVER', en: 'Translation off - the player shows its own subtitles. Click: HOVER', uk: 'Переклад вимкнено - субтитри показує плеєр. Клік: HOVER', es: 'Traducción desactivada - el reproductor muestra sus propios subtítulos. Clic: HOVER', de: 'Übersetzung aus - der Player zeigt seine eigenen Untertitel. Klick: HOVER', pt: 'Tradução desligada - o player mostra as próprias legendas. Clique: HOVER', pl: 'Tłumaczenie wyłączone - odtwarzacz pokazuje własne napisy. Klik: HOVER', cs: 'Překlad vypnutý - přehrávač ukazuje vlastní titulky. Klik: HOVER', fr: 'Traduction désactivée - le lecteur affiche ses propres sous-titres. Clic : SURVOL', it: 'Traduzione disattivata - il lettore mostra i suoi sottotitoli. Clic: HOVER', tr: 'Çeviri kapalı - oynatıcı kendi altyazılarını gösterir. Tıklayın: ÜZERİNE GELME', ja: '翻訳オフ - プレーヤー本来の字幕を表示。クリック: ホバー', ko: '번역 꺼짐 - 플레이어의 자막만 표시. 클릭: 호버', id: 'Terjemahan mati - pemutar menampilkan subtitelnya sendiri. Klik: HOVER', 'zh-CN': '翻译已关闭 - 播放器显示原字幕。点击:悬停', 'zh-TW': '翻譯已關閉 - 播放器顯示原有字幕。點擊：HOVER' },
    settingsTitle: { ru: 'Настройки субтитров', en: 'Subtitle settings', uk: 'Налаштування субтитрів', es: 'Ajustes de subtítulos', de: 'Untertitel-Einstellungen', pt: 'Configurações de legenda', pl: 'Ustawienia napisów', cs: 'Nastavení titulků', fr: 'Réglages des sous-titres', it: 'Impostazioni sottotitoli', tr: 'Altyazı ayarları', ja: '字幕の設定', ko: '자막 설정', id: 'Pengaturan subtitel', 'zh-CN': '字幕设置', 'zh-TW': '字幕設定' },
    rowSize: { ru: 'Размер', en: 'Size', uk: 'Розмір', es: 'Tamaño', de: 'Größe', pt: 'Tamanho', pl: 'Rozmiar', cs: 'Velikost', fr: 'Taille', it: 'Dimensione', tr: 'Boyut', ja: 'サイズ', ko: '크기', id: 'Ukuran', 'zh-CN': '大小', 'zh-TW': '大小' },
    rowOffset: { ru: 'Отступ', en: 'Offset', uk: 'Відступ', es: 'Margen', de: 'Abstand', pt: 'Margem', pl: 'Odstęp', cs: 'Odsazení', fr: 'Décalage', it: 'Posizione', tr: 'Konum', ja: '位置', ko: '위치', id: 'Posisi', 'zh-CN': '偏移', 'zh-TW': '位移' },
    rowBg: { ru: 'Подложка', en: 'Backdrop', uk: 'Підкладка', es: 'Fondo', de: 'Hintergrund', pt: 'Fundo', pl: 'Tło', cs: 'Pozadí', fr: 'Fond', it: 'Sfondo', tr: 'Arka plan', ja: '背景', ko: '배경', id: 'Latar', 'zh-CN': '背景', 'zh-TW': '背景' },
    rowLang: { ru: 'Язык перевода', en: 'Translate to', uk: 'Мова перекладу', es: 'Traducir a', de: 'Übersetzen in', pt: 'Traduzir para', pl: 'Tłumacz na', cs: 'Překládat do', fr: 'Traduire en', it: 'Traduci in', tr: 'Çeviri dili', ja: '翻訳先', ko: '번역 언어', id: 'Terjemahkan ke', 'zh-CN': '翻译为', 'zh-TW': '翻譯成' },
    rowSrcLang: { ru: 'Язык субтитров', en: 'Subtitles are in', uk: 'Мова субтитрів', es: 'Subtítulos en', de: 'Untertitel auf', pt: 'Legendas em', pl: 'Język napisów', cs: 'Jazyk titulků', fr: 'Sous-titres en', it: 'Sottotitoli in', tr: 'Altyazı dili', ja: '字幕の言語', ko: '자막 언어', id: 'Subtitel berbahasa', 'zh-CN': '字幕语言', 'zh-TW': '字幕語言' },
    rowCorner: { ru: 'Угол кнопок', en: 'Buttons corner', uk: 'Кут кнопок', es: 'Esquina botones', de: 'Button-Ecke', pt: 'Canto dos botões', pl: 'Róg przycisków', cs: 'Roh tlačítek', fr: 'Coin des boutons', it: 'Angolo dei pulsanti', tr: 'Düğme köşesi', ja: 'ボタンの位置', ko: '버튼 모서리', id: 'Sudut tombol', 'zh-CN': '按钮位置', 'zh-TW': '按鈕位置' },
    rowTheme: { ru: 'Тема', en: 'Theme', uk: 'Тема', es: 'Tema', de: 'Design', pt: 'Tema', pl: 'Motyw', cs: 'Motiv', fr: 'Thème', it: 'Tema', tr: 'Tema', ja: 'テーマ', ko: '테마', id: 'Tema', 'zh-CN': '主题', 'zh-TW': '主題' },
    themeAuto: { ru: 'Системная', en: 'System', uk: 'Системна', es: 'Sistema', de: 'System', pt: 'Sistema', pl: 'Systemowy', cs: 'Systém', fr: 'Système', it: 'Sistema', tr: 'Sistem', ja: 'システム', ko: '시스템', id: 'Sistem', 'zh-CN': '跟随系统', 'zh-TW': '跟隨系統' },
    themeLight: { ru: 'Светлая', en: 'Light', uk: 'Світла', es: 'Claro', de: 'Hell', pt: 'Claro', pl: 'Jasny', cs: 'Světlý', fr: 'Clair', it: 'Chiaro', tr: 'Açık', ja: 'ライト', ko: '밝게', id: 'Terang', 'zh-CN': '浅色', 'zh-TW': '淺色' },
    themeDark: { ru: 'Тёмная', en: 'Dark', uk: 'Темна', es: 'Oscuro', de: 'Dunkel', pt: 'Escuro', pl: 'Ciemny', cs: 'Tmavý', fr: 'Sombre', it: 'Scuro', tr: 'Koyu', ja: 'ダーク', ko: '어둡게', id: 'Gelap', 'zh-CN': '深色', 'zh-TW': '深色' },
    langAuto: { ru: 'Авто', en: 'Auto', uk: 'Авто', es: 'Auto', de: 'Auto', pt: 'Auto', pl: 'Auto', cs: 'Auto', fr: 'Auto', it: 'Auto', tr: 'Otomatik', ja: '自動', ko: '자동', id: 'Otomatis', 'zh-CN': '自动', 'zh-TW': '自動' },
    cornerAuto: { ru: 'Авто', en: 'Auto', uk: 'Авто', es: 'Auto', de: 'Auto', pt: 'Auto', pl: 'Auto', cs: 'Auto', fr: 'Auto', it: 'Auto', tr: 'Otomatik', ja: '自動', ko: '자동', id: 'Otomatis', 'zh-CN': '自动', 'zh-TW': '自動' },
    cornerTL: { ru: 'Слева сверху', en: 'Top left', uk: 'Ліворуч угорі', es: 'Arriba izq.', de: 'Oben links', pt: 'Superior esq.', pl: 'Lewy górny', cs: 'Vlevo nahoře', fr: 'En haut à gauche', it: 'In alto a sinistra', tr: 'Sol üst', ja: '左上', ko: '왼쪽 위', id: 'Kiri atas', 'zh-CN': '左上', 'zh-TW': '左上' },
    cornerTR: { ru: 'Справа сверху', en: 'Top right', uk: 'Праворуч угорі', es: 'Arriba der.', de: 'Oben rechts', pt: 'Superior dir.', pl: 'Prawy górny', cs: 'Vpravo nahoře', fr: 'En haut à droite', it: 'In alto a destra', tr: 'Sağ üst', ja: '右上', ko: '오른쪽 위', id: 'Kanan atas', 'zh-CN': '右上', 'zh-TW': '右上' },
    cornerBL: { ru: 'Слева снизу', en: 'Bottom left', uk: 'Ліворуч унизу', es: 'Abajo izq.', de: 'Unten links', pt: 'Inferior esq.', pl: 'Lewy dolny', cs: 'Vlevo dole', fr: 'En bas à gauche', it: 'In basso a sinistra', tr: 'Sol alt', ja: '左下', ko: '왼쪽 아래', id: 'Kiri bawah', 'zh-CN': '左下', 'zh-TW': '左下' },
    cornerBR: { ru: 'Справа снизу', en: 'Bottom right', uk: 'Праворуч унизу', es: 'Abajo der.', de: 'Unten rechts', pt: 'Inferior dir.', pl: 'Prawy dolny', cs: 'Vpravo dole', fr: 'En bas à droite', it: 'In basso a destra', tr: 'Sağ alt', ja: '右下', ko: '오른쪽 아래', id: 'Kanan bawah', 'zh-CN': '右下', 'zh-TW': '右下' },
    secLang: { ru: 'Языки', en: 'Languages', uk: 'Мови', es: 'Idiomas', de: 'Sprachen', pt: 'Idiomas', pl: 'Języki', cs: 'Jazyky', fr: 'Langues', it: 'Lingue', tr: 'Diller', ja: '言語', ko: '언어', id: 'Bahasa', 'zh-CN': '语言', 'zh-TW': '語言' },
    secLook: { ru: 'Вид', en: 'Appearance', uk: 'Вигляд', es: 'Aspecto', de: 'Aussehen', pt: 'Aparência', pl: 'Wygląd', cs: 'Vzhled', fr: 'Apparence', it: 'Aspetto', tr: 'Görünüm', ja: '外観', ko: '모양', id: 'Tampilan', 'zh-CN': '外观', 'zh-TW': '外觀' },
    secBehave: { ru: 'Поведение', en: 'Behaviour', uk: 'Поведінка', es: 'Comportamiento', de: 'Verhalten', pt: 'Comportamento', pl: 'Zachowanie', cs: 'Chování', fr: 'Comportement', it: 'Comportamento', tr: 'Davranış', ja: '動作', ko: '동작', id: 'Perilaku', 'zh-CN': '行为', 'zh-TW': '行為' },
    secWords: { ru: 'Слова', en: 'Words', uk: 'Слова', es: 'Palabras', de: 'Wörter', pt: 'Palavras', pl: 'Słowa', cs: 'Slova', fr: 'Mots', it: 'Parole', tr: 'Kelimeler', ja: '単語', ko: '단어', id: 'Kata', 'zh-CN': '单词', 'zh-TW': '單字' },
    siteRemembered: { ru: 'Запомнено для ', en: 'Remembered for ', uk: 'Запам’ятано для ', es: 'Guardado para ', de: 'Gemerkt für ', pt: 'Lembrado para ', pl: 'Zapamiętano dla ', cs: 'Zapamatováno pro ', fr: 'Mémorisé pour ', it: 'Memorizzato per ', tr: 'Hatırlanan site: ', ja: 'このサイトの設定を記憶: ', ko: '저장된 사이트: ', id: 'Diingat untuk ', 'zh-CN': '已记住:', 'zh-TW': '已記住：' },
    siteForget: { ru: 'Забыть', en: 'Forget', uk: 'Забути', es: 'Olvidar', de: 'Vergessen', pt: 'Esquecer', pl: 'Zapomnij', cs: 'Zapomenout', fr: 'Oublier', it: 'Dimentica', tr: 'Unut', ja: '忘れる', ko: '초기화', id: 'Lupakan', 'zh-CN': '忘记', 'zh-TW': '忘記' },
    siteForgetTitle: { ru: 'Вернуть общие настройки на этом сайте', en: 'Restore the shared settings on this site', uk: 'Повернути спільні налаштування на цьому сайті', es: 'Volver a los ajustes generales en este sitio', de: 'Auf dieser Seite wieder die gemeinsamen Einstellungen nutzen', pt: 'Voltar às configurações gerais neste site', pl: 'Przywróć wspólne ustawienia na tej stronie', cs: 'Vrátit na tomto webu společné nastavení', fr: 'Rétablir les réglages communs sur ce site', it: 'Ripristina le impostazioni condivise su questo sito', tr: 'Bu sitede ortak ayarları geri yükle', ja: 'このサイトで共通の設定に戻す', ko: '이 사이트에 공통 설정 복원', id: 'Pulihkan pengaturan bersama di situs ini', 'zh-CN': '在此网站恢复通用设置', 'zh-TW': '在此網站還原共用設定' },
    siteForgotten: { ru: 'Настройки сайта забыты', en: 'Site settings forgotten', uk: 'Налаштування сайту забуто', es: 'Ajustes del sitio olvidados', de: 'Seiteneinstellungen vergessen', pt: 'Configurações do site esquecidas', pl: 'Ustawienia strony zapomniane', cs: 'Nastavení webu zapomenuto', fr: 'Réglages du site oubliés', it: 'Impostazioni del sito dimenticate', tr: 'Site ayarları unutuldu', ja: 'サイトの設定を削除しました', ko: '사이트 설정을 초기화했습니다', id: 'Pengaturan situs dilupakan', 'zh-CN': '已忘记网站设置', 'zh-TW': '已忘記網站設定' },
    rowPhrase: { ru: 'Перевод реплики в тултипе', en: 'Sentence translation in tooltip', uk: 'Переклад репліки в підказці', es: 'Traducir la frase en el tooltip', de: 'Satzübersetzung im Tooltip', pt: 'Tradução da frase no balão', pl: 'Tłumaczenie zdania w dymku', cs: 'Překlad věty v bublině', fr: 'Traduction de la phrase dans l’infobulle', it: 'Traduzione della frase nel suggerimento', tr: 'Balonda cümle çevirisi', ja: 'ツールチップで文を翻訳', ko: '툴팁에 문장 번역', id: 'Terjemahan kalimat di tooltip', 'zh-CN': '提示框中的整句翻译', 'zh-TW': '提示框中的句子翻譯' },
    rowPause: { ru: 'Пауза при наведении', en: 'Pause on hover', uk: 'Пауза під час наведення', es: 'Pausa al pasar el ratón', de: 'Pause beim Hovern', pt: 'Pausa ao passar o mouse', pl: 'Pauza po najechaniu', cs: 'Pauza při najetí myší', fr: 'Pause au survol', it: 'Pausa al passaggio', tr: 'Üzerine gelince duraklat', ja: 'ホバー時に一時停止', ko: '올려두면 일시정지', id: 'Jeda saat kursor di atas kata', 'zh-CN': '悬停时暂停', 'zh-TW': '滑過時暫停' },
    words: { ru: 'Слова', en: 'Words', uk: 'Слова', es: 'Palabras', de: 'Wörter', pt: 'Palavras', pl: 'Słowa', cs: 'Slova', fr: 'Mots', it: 'Parole', tr: 'Kelimeler', ja: '単語', ko: '단어장', id: 'Kata', 'zh-CN': '生词本', 'zh-TW': '單字' },
    exportBtn: { ru: 'Экспорт', en: 'Export', uk: 'Експорт', es: 'Exportar', de: 'Export', pt: 'Exportar', pl: 'Eksport', cs: 'Export', fr: 'Exporter', it: 'Esporta', tr: 'Dışa aktar', ja: 'エクスポート', ko: '내보내기', id: 'Ekspor', 'zh-CN': '导出', 'zh-TW': '匯出' },
    exportTitle: { ru: 'Список слов и выгрузка: CSV, Excel, Anki, PDF',
      en: 'Word list and export: CSV, Excel, Anki, PDF',
      uk: 'Список слів і вивантаження: CSV, Excel, Anki, PDF',
      es: 'Lista de palabras y exportación: CSV, Excel, Anki, PDF',
      de: 'Wortliste und Export: CSV, Excel, Anki, PDF',
      pt: 'Lista de palavras e exportação: CSV, Excel, Anki, PDF',
      pl: 'Lista słów i eksport: CSV, Excel, Anki, PDF',
      cs: 'Seznam slov a export: CSV, Excel, Anki, PDF',
      fr: 'Liste de mots et export : CSV, Excel, Anki, PDF',
      it: 'Lista di parole ed esportazione: CSV, Excel, Anki, PDF',
      tr: 'Kelime listesi ve dışa aktarma: CSV, Excel, Anki, PDF',
      ja: '単語リストとエクスポート: CSV、Excel、Anki、PDF',
      ko: '단어장 및 내보내기: CSV, Excel, Anki, PDF',
      id: 'Daftar kata dan ekspor: CSV, Excel, Anki, PDF',
      'zh-CN': '生词本与导出:CSV、Excel、Anki、PDF',
      'zh-TW': '單字本與匯出：CSV、Excel、Anki、PDF'
    },
    clear: { ru: 'Очистить', en: 'Clear', uk: 'Очистити', es: 'Borrar', de: 'Leeren', pt: 'Limpar', pl: 'Wyczyść', cs: 'Vymazat', fr: 'Effacer', it: 'Svuota', tr: 'Temizle', ja: 'クリア', ko: '비우기', id: 'Hapus', 'zh-CN': '清空', 'zh-TW': '清除' },
    clearConfirm: { ru: 'Точно?', en: 'Sure?', uk: 'Точно?', es: '¿Seguro?', de: 'Sicher?', pt: 'Certeza?', pl: 'Na pewno?', cs: 'Opravdu?', fr: 'Sûr ?', it: 'Sicuro?', tr: 'Emin misin?', ja: 'よろしいですか?', ko: '확실한가요?', id: 'Yakin?', 'zh-CN': '确定?', 'zh-TW': '確定嗎？' },
    cleared: { ru: 'Список очищен', en: 'List cleared', uk: 'Список очищено', es: 'Lista borrada', de: 'Liste geleert', pt: 'Lista limpa', pl: 'Lista wyczyszczona', cs: 'Seznam vymazán', fr: 'Liste effacée', it: 'Lista svuotata', tr: 'Liste temizlendi', ja: 'リストをクリアしました', ko: '단어장을 비웠습니다', id: 'Daftar dihapus', 'zh-CN': '列表已清空', 'zh-TW': '已清除單字本' },
    clearedUndo: { ru: '{key} вернёт', en: '{key} undoes it', uk: '{key} поверне', es: '{key} lo deshace', de: '{key} macht es rückgängig', pt: '{key} desfaz', pl: '{key} cofnie', cs: '{key} vrátí zpět', fr: '{key} pour annuler', it: '{key} per annullare', tr: '{key} geri alır', ja: '{key} で元に戻す', ko: '{key} 키로 취소', id: '{key} membatalkannya', 'zh-CN': '{key} 可撤销', 'zh-TW': '按 {key} 可復原' },
    inList: { ru: 'В списке', en: 'Saved', uk: 'У списку', es: 'Guardadas', de: 'Gespeichert', pt: 'Salvas', pl: 'Zapisane', cs: 'Uloženo', fr: 'Enregistré', it: 'Salvate', tr: 'Kayıtlı', ja: '保存済み', ko: '저장됨', id: 'Tersimpan', 'zh-CN': '已保存', 'zh-TW': '已儲存' },
    cntWords: { ru: 'Слов', en: 'Words', uk: 'Слів', es: 'Palabras', de: 'Wörter', pt: 'Palavras', pl: 'Słowa', cs: 'Slova', fr: 'Mots', it: 'Parole', tr: 'Kelime', ja: '単語', ko: '단어', id: 'Kata', 'zh-CN': '单词', 'zh-TW': '單字' },
    cntPhrases: { ru: 'фраз', en: 'phrases', uk: 'фраз', es: 'frases', de: 'Phrasen', pt: 'expressões', pl: 'frazy', cs: 'fráze', fr: 'expressions', it: 'frasi', tr: 'ifade', ja: 'フレーズ', ko: '구문', id: 'frasa', 'zh-CN': '短语', 'zh-TW': '片語' },
    restoredList: { ru: 'Список возвращён', en: 'List restored', uk: 'Список повернуто', es: 'Lista recuperada', de: 'Liste wiederhergestellt', pt: 'Lista restaurada', pl: 'Lista przywrócona', cs: 'Seznam obnoven', fr: 'Liste restaurée', it: 'Lista ripristinata', tr: 'Liste geri yüklendi', ja: 'リストを復元しました', ko: '단어장을 복원했습니다', id: 'Daftar dipulihkan', 'zh-CN': '列表已恢复', 'zh-TW': '已還原單字本' },
    dlModel: { ru: 'Скачиваю модель перевода…', en: 'Downloading translation model…', uk: 'Завантажую модель перекладу…', es: 'Descargando el modelo de traducción…', de: 'Übersetzungsmodell wird geladen…', pt: 'Baixando o modelo de tradução…', pl: 'Pobieram model tłumaczenia…', cs: 'Stahuji model překladu…', fr: 'Téléchargement du modèle de traduction…', it: 'Download del modello di traduzione…', tr: 'Çeviri modeli indiriliyor…', ja: '翻訳モデルをダウンロード中…', ko: '번역 모델 다운로드 중…', id: 'Mengunduh model terjemahan…', 'zh-CN': '正在下载翻译模型…', 'zh-TW': '正在下載翻譯模型…' },
    dlDone: { ru: 'Модель готова', en: 'Model ready', uk: 'Модель готова', es: 'Modelo listo', de: 'Modell bereit', pt: 'Modelo pronto', pl: 'Model gotowy', cs: 'Model je připraven', fr: 'Modèle prêt', it: 'Modello pronto', tr: 'Model hazır', ja: 'モデルの準備完了', ko: '모델 준비 완료', id: 'Model siap', 'zh-CN': '模型已就绪', 'zh-TW': '模型已就緒' },
    noSubs: { ru: 'Субтитры не найдены. Если они есть у видео, включи их в плеере', en: 'No subtitles found. If the video has them, turn them on in the player', uk: 'Субтитрів не знайдено. Якщо вони є у відео, увімкни їх у плеєрі', es: 'No hay subtítulos. Si el vídeo los tiene, actívalos en el reproductor', de: 'Keine Untertitel gefunden. Falls das Video welche hat, schalte sie im Player ein', pt: 'Nenhuma legenda encontrada. Se o vídeo tiver legendas, ative-as no player', pl: 'Nie znaleziono napisów. Jeśli film je ma, włącz je w odtwarzaczu', cs: 'Titulky nenalezeny. Pokud je video má, zapni je v přehrávači', fr: 'Aucun sous-titre trouvé. Si la vidéo en a, activez-les dans le lecteur', it: 'Nessun sottotitolo trovato. Se il video li ha, attivali nel lettore', tr: 'Altyazı bulunamadı. Videoda varsa oynatıcıda açın', ja: '字幕が見つかりません。動画に字幕がある場合は、プレーヤーでオンにしてください', ko: '자막을 찾을 수 없습니다. 영상에 자막이 있다면 플레이어에서 켜세요', id: 'Subtitel tidak ditemukan. Jika videonya punya, aktifkan di pemutar', 'zh-CN': '未找到字幕。如果视频有字幕，请在播放器中打开', 'zh-TW': '找不到字幕。如果影片有字幕，請在播放器中開啟' },
    noVideo: { ru: 'Видео здесь нет. Если плеер есть, кликни по нему и нажми {key} ещё раз', en: 'No video found here. If there is a player, click it and press {key} again', uk: 'Відео тут немає. Якщо плеєр є, клікни по ньому й натисни {key} ще раз', es: 'Aquí no hay vídeo. Si ves un reproductor, haz clic en él y pulsa {key} otra vez', de: 'Hier ist kein Video. Falls ein Player da ist, klick ihn an und drücke {key} erneut', pt: 'Nenhum vídeo aqui. Se houver um player, clique nele e pressione {key} de novo', pl: 'Nie ma tu wideo. Jeśli jest odtwarzacz, kliknij go i naciśnij {key} ponownie', cs: 'Žádné video tu není. Pokud je tu přehrávač, klikni na něj a stiskni {key} znovu', fr: 'Pas de vidéo ici. S’il y a un lecteur, cliquez dessus et appuyez encore sur {key}', it: 'Nessun video qui. Se c’è un lettore, cliccaci e premi di nuovo {key}', tr: 'Burada video yok. Oynatıcı varsa tıklayın ve {key} tuşuna yeniden basın', ja: '動画が見つかりません。プレーヤーがあれば、クリックして {key} をもう一度押してください', ko: '여기에 동영상이 없습니다. 플레이어가 있으면 클릭하고 {key} 키를 다시 누르세요', id: 'Tidak ada video di sini. Jika ada pemutar, klik lalu tekan {key} lagi', 'zh-CN': '这里没有视频。如果有播放器，请点击它，再按一次 {key}', 'zh-TW': '這裡沒有影片。如果有播放器，請點擊它，再按一次 {key}' },
    subsOff: { ru: 'Субтитры выключены - включи их в плеере', en: 'Subtitles are off - turn them on in the player', uk: 'Субтитри вимкнено - увімкни їх у плеєрі', es: 'Los subtítulos están desactivados - actívalos en el reproductor', de: 'Untertitel sind aus - schalte sie im Player ein', pt: 'As legendas estão desativadas - ative-as no player', pl: 'Napisy są wyłączone - włącz je w odtwarzaczu', cs: 'Titulky jsou vypnuté - zapni je v přehrávači', fr: 'Les sous-titres sont désactivés - activez-les dans le lecteur', it: 'I sottotitoli sono disattivati - attivali nel lettore', tr: 'Altyazılar kapalı - oynatıcıda açın', ja: '字幕がオフです - プレーヤーでオンにしてください', ko: '자막이 꺼져 있습니다 - 플레이어에서 자막을 켜세요', id: 'Subtitel nonaktif - aktifkan di pemutar', 'zh-CN': '字幕已关闭 - 请在播放器中打开字幕', 'zh-TW': '字幕已關閉 - 請在播放器中開啟字幕' },
    subsOffKey: { ru: 'Субтитры выключены - включи их в плеере или нажми {key}', en: 'Subtitles are off - turn them on in the player or press {key}', uk: 'Субтитри вимкнено - увімкни їх у плеєрі або натисни {key}', es: 'Subtítulos desactivados - actívalos en el reproductor o pulsa {key}', de: 'Untertitel sind aus - schalte sie im Player ein oder drücke {key}', pt: 'Legendas desativadas - ative-as no player ou pressione {key}', pl: 'Napisy są wyłączone - włącz je w odtwarzaczu lub naciśnij {key}', cs: 'Titulky jsou vypnuté - zapni je v přehrávači nebo stiskni {key}', fr: 'Sous-titres désactivés - activez-les dans le lecteur ou appuyez sur {key}', it: 'Sottotitoli disattivati - attivali nel lettore o premi {key}', tr: 'Altyazılar kapalı - oynatıcıda açın veya {key} tuşuna basın', ja: '字幕がオフです - プレーヤーでオンにするか {key} を押してください', ko: '자막이 꺼져 있습니다 - 플레이어에서 켜거나 {key} 키를 누르세요', id: 'Subtitel nonaktif - aktifkan di pemutar atau tekan {key}', 'zh-CN': '字幕已关闭 - 请在播放器中打开或按 {key}', 'zh-TW': '字幕已關閉 - 請在播放器中開啟或按 {key}' },
    emptyList: { ru: 'Список пуст - кликай по словам в субтитрах', en: 'List is empty - click words in subtitles', uk: 'Список порожній - клікай по словах у субтитрах', es: 'La lista está vacía - haz clic en palabras de los subtítulos', de: 'Liste ist leer - klick auf Wörter in den Untertiteln', pt: 'A lista está vazia - clique em palavras nas legendas', pl: 'Lista jest pusta - klikaj słowa w napisach', cs: 'Seznam je prázdný - klikej na slova v titulcích', fr: 'La liste est vide - cliquez sur des mots dans les sous-titres', it: 'La lista è vuota - clicca le parole nei sottotitoli', tr: 'Liste boş - altyazıdaki kelimelere tıklayın', ja: 'リストが空です - 字幕の単語をクリックしてください', ko: '단어장이 비어 있습니다 - 자막의 단어를 클릭하세요', id: 'Daftar kosong - klik kata di subtitel', 'zh-CN': '列表为空 - 请在字幕中点击单词', 'zh-TW': '單字本是空的 - 請在字幕中點擊單字' },
    reset: { ru: 'Сбросить настройки', en: 'Reset settings', uk: 'Скинути налаштування', es: 'Restablecer ajustes', de: 'Zurücksetzen', pt: 'Redefinir configurações', pl: 'Resetuj ustawienia', cs: 'Obnovit nastavení', fr: 'Réinitialiser les réglages', it: 'Ripristina impostazioni', tr: 'Ayarları sıfırla', ja: '設定をリセット', ko: '설정 초기화', id: 'Reset pengaturan', 'zh-CN': '重置设置', 'zh-TW': '重設設定' },
    // Keys in hints are filled in from the user's key map (keymap.js), not
    // written into the text: reassign Alt+E and the hint names the new key.
    panelHint: {
      ru: 'Клик по слову - сохранить, повторный клик - убрать. Протяжка по словам - фраза.',
      en: 'Click a word to save it, click again to remove. Drag across words for a phrase.',
      uk: 'Клік по слову - зберегти, повторний клік - прибрати. Протягни мишею по словах - фраза.',
      es: 'Clic en una palabra para guardarla, otro clic para quitarla. Arrastra sobre varias palabras para una frase.',
      de: 'Klick auf ein Wort speichert es, noch ein Klick entfernt es. Über Wörter ziehen speichert eine Phrase.',
      pt: 'Clique numa palavra para salvar, clique de novo para remover. Arraste sobre palavras para uma expressão.',
      pl: 'Klik w słowo - zapisz, ponowny klik - usuń. Przeciągnij po słowach - fraza.',
      cs: 'Klik na slovo - uložit, další klik - odebrat. Tažení přes slova - fráze.',
      fr: 'Cliquez sur un mot pour l’enregistrer, recliquez pour le retirer. Glissez sur plusieurs mots pour une expression.',
      it: 'Clicca una parola per salvarla, clicca di nuovo per rimuoverla. Trascina sulle parole per una frase.',
      tr: 'Kaydetmek için kelimeye tıklayın, kaldırmak için tekrar tıklayın. İfade için kelimeler üzerinde sürükleyin.',
      ja: '単語をクリックで保存、もう一度クリックで削除。ドラッグでフレーズ。',
      ko: '단어를 클릭하면 저장, 다시 클릭하면 삭제. 여러 단어를 드래그하면 구문.',
      id: 'Klik kata untuk menyimpan, klik lagi untuk menghapus. Seret melewati kata untuk frasa.',
      'zh-CN': '点击单词保存,再点一次移除。拖选多个单词可保存短语。',
      'zh-TW': '點擊單字即可儲存，再點一次即移除。拖曳選取多個單字可儲存片語。'
    },
    hkShort_saveLine: { ru: 'реплика', en: 'whole line', uk: 'репліка', es: 'línea entera', de: 'ganze Zeile', pt: 'linha inteira', pl: 'cała kwestia', cs: 'celá replika', fr: 'toute la ligne', it: 'intera riga', tr: 'tüm satır', ja: '字幕全体', ko: '자막 전체', id: 'seluruh baris', 'zh-CN': '整句', 'zh-TW': '整句' },
    hkShort_undo: { ru: 'отменить', en: 'undo', uk: 'скасувати', es: 'deshacer', de: 'rückgängig', pt: 'desfazer', pl: 'cofnij', cs: 'zpět', fr: 'annuler', it: 'annulla', tr: 'geri al', ja: '元に戻す', ko: '취소', id: 'batal', 'zh-CN': '撤销', 'zh-TW': '復原' },
    hkShort_mode: { ru: 'режим', en: 'mode', uk: 'режим', es: 'modo', de: 'Modus', pt: 'modo', pl: 'tryb', cs: 'režim', fr: 'mode', it: 'modalità', tr: 'mod', ja: 'モード', ko: '모드', id: 'mode', 'zh-CN': '模式', 'zh-TW': '模式' },
    hkShort_replay: { ru: 'повтор', en: 'replay', uk: 'повтор', es: 'repetir', de: 'wiederholen', pt: 'repetir', pl: 'powtórz', cs: 'opakovat', fr: 'rejouer', it: 'riascolta', tr: 'tekrar', ja: '再生し直し', ko: '다시 재생', id: 'ulangi', 'zh-CN': '重播', 'zh-TW': '重播' },
    hkShort_prevLine: { ru: 'предыдущая реплика', en: 'previous line', uk: 'попередня репліка', es: 'línea anterior', de: 'vorige Zeile', pt: 'linha anterior', pl: 'poprzednia kwestia', cs: 'předchozí replika', fr: 'ligne préc.', it: 'riga precedente', tr: 'önceki satır', ja: '前の字幕', ko: '이전 자막', id: 'baris sebelumnya', 'zh-CN': '上一句', 'zh-TW': '上一句' },
    hkShort_nextLine: { ru: 'следующая реплика', en: 'next line', uk: 'наступна репліка', es: 'línea siguiente', de: 'nächste Zeile', pt: 'próxima linha', pl: 'następna kwestia', cs: 'další replika', fr: 'ligne suiv.', it: 'riga successiva', tr: 'sonraki satır', ja: '次の字幕', ko: '다음 자막', id: 'baris berikutnya', 'zh-CN': '下一句', 'zh-TW': '下一句' },
    hkShort_pause: { ru: 'пауза', en: 'pause', uk: 'пауза', es: 'pausa', de: 'Pause', pt: 'pausa', pl: 'pauza', cs: 'pauza', fr: 'pause', it: 'pausa', tr: 'duraklat', ja: '一時停止', ko: '일시정지', id: 'jeda', 'zh-CN': '暂停', 'zh-TW': '暫停' },
    hkShort_saveWord: { ru: 'сохранить слово', en: 'save word', uk: 'зберегти слово', es: 'guardar palabra', de: 'Wort speichern', pt: 'salvar palavra', pl: 'zapisz słowo', cs: 'uložit slovo', fr: 'enreg. le mot', it: 'salva parola', tr: 'kelimeyi kaydet', ja: '単語を保存', ko: '단어 저장', id: 'simpan kata', 'zh-CN': '保存单词', 'zh-TW': '存單字' },
    hkShort_explain: { ru: 'объяснить', en: 'explain', uk: 'пояснити', es: 'explicar', de: 'erklären', pt: 'explicar', pl: 'objaśnij', cs: 'vysvětlit', fr: 'expliquer', it: 'spiega', tr: 'açıkla', ja: '解説', ko: '설명', id: 'jelaskan', 'zh-CN': '讲解', 'zh-TW': '解說' },
    hkShort_speak: { ru: 'произнести', en: 'speak', uk: 'вимовити', es: 'pronunciar', de: 'vorlesen', pt: 'pronunciar', pl: 'wymów', cs: 'vyslovit', fr: 'lire', it: 'pronuncia', tr: 'seslendir', ja: '読み上げ', ko: '읽기', id: 'ucapkan', 'zh-CN': '朗读', 'zh-TW': '朗讀' },
    hkShort_adSkip: { ru: 'пропустить рекламу', en: 'skip ad', uk: 'пропустити рекламу', es: 'saltar anuncio', de: 'Werbung überspringen', pt: 'pular anúncio', pl: 'pomiń reklamę', cs: 'přeskočit reklamu', fr: 'passer la pub', it: 'salta pubblicità', tr: 'reklamı atla', ja: '広告スキップ', ko: '광고 건너뛰기', id: 'lewati iklan', 'zh-CN': '跳过广告', 'zh-TW': '略過廣告' },
    adSkipped: { ru: 'Вставка пропущена', en: 'Segment skipped', uk: 'Вставку пропущено', es: 'Segmento saltado', de: 'Abschnitt übersprungen', pt: 'Trecho pulado', pl: 'Pominięto wstawkę', cs: 'Vložka přeskočena', fr: 'Segment passé', it: 'Segmento saltato', tr: 'Bölüm atlandı', ja: '区間をスキップしました', ko: '구간을 건너뛰었습니다', id: 'Segmen dilewati', 'zh-CN': '已跳过片段', 'zh-TW': '已略過段落' },
    adUndo: { ru: 'Вернуть', en: 'Undo', uk: 'Повернути', es: 'Volver', de: 'Zurück', pt: 'Voltar', pl: 'Cofnij', cs: 'Vrátit', fr: 'Annuler', it: 'Annulla', tr: 'Geri al', ja: '元に戻す', ko: '실행 취소', id: 'Batalkan', 'zh-CN': '撤销', 'zh-TW': '復原' },
    adNone: { ru: 'Здесь вставка не отмечена', en: 'No segment marked here', uk: 'Тут вставку не позначено', es: 'Aquí no hay ningún segmento marcado', de: 'Hier ist kein Abschnitt markiert', pt: 'Nenhum trecho marcado aqui', pl: 'Tu nie oznaczono wstawki', cs: 'Tady není označená žádná vložka', fr: 'Aucun segment signalé ici', it: 'Nessun segmento segnalato qui', tr: 'Burada işaretli bölüm yok', ja: 'ここにマークされた区間はありません', ko: '표시된 구간이 없습니다', id: 'Tidak ada segmen yang ditandai di sini', 'zh-CN': '此处没有标记的片段', 'zh-TW': '此處沒有標記的段落' },
    adCatSponsor: { ru: 'Спонсорская реклама', en: 'Sponsor', uk: 'Спонсорська реклама', es: 'Patrocinio', de: 'Sponsor', pt: 'Patrocínio', pl: 'Sponsor', cs: 'Sponzor', fr: 'Sponsor', it: 'Sponsor', tr: 'Sponsor', ja: 'スポンサー', ko: '스폰서', id: 'Sponsor', 'zh-CN': '赞助', 'zh-TW': '贊助' },
    adCatSelfpromo: { ru: 'Самореклама', en: 'Self-promotion', uk: 'Самореклама', es: 'Autopromoción', de: 'Eigenwerbung', pt: 'Autopromoção', pl: 'Autopromocja', cs: 'Vlastní propagace', fr: 'Autopromotion', it: 'Autopromozione', tr: 'Kendi tanıtımı', ja: '自己宣伝', ko: '자체 홍보', id: 'Promosi diri', 'zh-CN': '自我推广', 'zh-TW': '自我推廣' },
    saved: { ru: 'Сохранено', en: 'Saved', uk: 'Збережено', es: 'Guardada', de: 'Gespeichert', pt: 'Salva', pl: 'Zapisano', cs: 'Uloženo', fr: 'Enregistré', it: 'Salvata', tr: 'Kaydedildi', ja: '保存しました', ko: '저장됨', id: 'Tersimpan', 'zh-CN': '已保存', 'zh-TW': '已儲存' },
    total: { ru: 'всего', en: 'total', uk: 'усього', es: 'en total', de: 'gesamt', pt: 'no total', pl: 'łącznie', cs: 'celkem', fr: 'au total', it: 'in totale', tr: 'toplam', ja: '合計', ko: '전체', id: 'total', 'zh-CN': '共', 'zh-TW': '共' },
    already: { ru: 'Уже в списке', en: 'Already saved', uk: 'Уже в списку', es: 'Ya guardada', de: 'Schon gespeichert', pt: 'Já salva', pl: 'Już na liście', cs: 'Už v seznamu', fr: 'Déjà enregistré', it: 'Già salvata', tr: 'Zaten kayıtlı', ja: '保存済みです', ko: '이미 저장됨', id: 'Sudah tersimpan', 'zh-CN': '已保存过', 'zh-TW': '已儲存過' },
    savedPhrase: { ru: 'Сохранена фраза', en: 'Phrase saved', uk: 'Збережено фразу', es: 'Frase guardada', de: 'Phrase gespeichert', pt: 'Expressão salva', pl: 'Zapisano frazę', cs: 'Fráze uložena', fr: 'Expression enregistrée', it: 'Frase salvata', tr: 'İfade kaydedildi', ja: 'フレーズを保存しました', ko: '구문 저장됨', id: 'Frasa tersimpan', 'zh-CN': '短语已保存', 'zh-TW': '已儲存片語' },
    alreadyPhrase: { ru: 'Фраза уже в списке', en: 'Phrase already saved', uk: 'Фраза вже в списку', es: 'Frase ya guardada', de: 'Phrase schon gespeichert', pt: 'Expressão já salva', pl: 'Fraza już na liście', cs: 'Fráze už je v seznamu', fr: 'Expression déjà enregistrée', it: 'Frase già salvata', tr: 'İfade zaten kayıtlı', ja: 'フレーズは保存済みです', ko: '이미 저장된 구문', id: 'Frasa sudah tersimpan', 'zh-CN': '短语已保存过', 'zh-TW': '片語已儲存過' },
    removed: { ru: 'Убрано', en: 'Removed', uk: 'Прибрано', es: 'Quitada', de: 'Entfernt', pt: 'Removida', pl: 'Usunięto', cs: 'Odebráno', fr: 'Retiré', it: 'Rimossa', tr: 'Kaldırıldı', ja: '削除しました', ko: '삭제됨', id: 'Dihapus', 'zh-CN': '已移除', 'zh-TW': '已移除' },
    removedPhrase: { ru: 'Убрана фраза', en: 'Phrase removed', uk: 'Прибрано фразу', es: 'Frase quitada', de: 'Phrase entfernt', pt: 'Expressão removida', pl: 'Usunięto frazę', cs: 'Fráze odebrána', fr: 'Expression retirée', it: 'Frase rimossa', tr: 'İfade kaldırıldı', ja: 'フレーズを削除しました', ko: '구문 삭제됨', id: 'Frasa dihapus', 'zh-CN': '短语已移除', 'zh-TW': '已移除片語' },
    left: { ru: 'осталось', en: 'left', uk: 'залишилося', es: 'quedan', de: 'übrig', pt: 'restam', pl: 'zostało', cs: 'zbývá', fr: 'restants', it: 'rimaste', tr: 'kaldı', ja: '残り', ko: '남음', id: 'tersisa', 'zh-CN': '剩余', 'zh-TW': '剩餘' },
    restored: { ru: 'Возвращено', en: 'Restored', uk: 'Повернуто', es: 'Recuperada', de: 'Wiederhergestellt', pt: 'Restaurada', pl: 'Przywrócono', cs: 'Obnoveno', fr: 'Restauré', it: 'Ripristinata', tr: 'Geri yüklendi', ja: '復元しました', ko: '복원됨', id: 'Dipulihkan', 'zh-CN': '已恢复', 'zh-TW': '已還原' },
    tipSaved: { ru: 'В списке · клик - убрать', en: 'Saved · click to remove', uk: 'У списку · клік - прибрати', es: 'Guardada · clic para quitar', de: 'Gespeichert · Klick entfernt', pt: 'Salva · clique para remover', pl: 'Na liście · klik - usuń', cs: 'V seznamu · klik - odebrat', fr: 'Enregistré · clic pour retirer', it: 'Salvata · clic per rimuovere', tr: 'Kayıtlı · kaldırmak için tıklayın', ja: '保存済み · クリックで削除', ko: '저장됨 · 클릭하면 삭제', id: 'Tersimpan · klik untuk menghapus', 'zh-CN': '已保存 · 点击移除', 'zh-TW': '已儲存 · 點擊移除' },
    tipUnsaved: { ru: 'Клик - сохранить', en: 'Click to save', uk: 'Клік - зберегти', es: 'Clic para guardar', de: 'Klick speichert', pt: 'Clique para salvar', pl: 'Klik - zapisz', cs: 'Klik - uložit', fr: 'Cliquez pour enregistrer', it: 'Clic per salvare', tr: 'Kaydetmek için tıklayın', ja: 'クリックで保存', ko: '클릭하면 저장', id: 'Klik untuk menyimpan', 'zh-CN': '点击保存', 'zh-TW': '點擊儲存' },
    tipExplains: { ru: '{key} объяснит', en: '{key} explains', uk: '{key} пояснить', es: '{key} explica', de: '{key} erklärt', pt: '{key} explica', pl: '{key} objaśni', cs: '{key} vysvětlí', fr: '{key} explique', it: '{key} spiega', tr: '{key} açıklar', ja: '{key} で解説', ko: '{key} 설명', id: '{key} menjelaskan', 'zh-CN': '{key} 讲解', 'zh-TW': '{key} 解說' },
    tipSpeaks: { ru: '{key} произнесёт', en: '{key} speaks', uk: '{key} вимовить', es: '{key} pronuncia', de: '{key} liest vor', pt: '{key} pronuncia', pl: '{key} wymówi', cs: '{key} vysloví', fr: '{key} lit', it: '{key} pronuncia', tr: '{key} seslendirir', ja: '{key} で読み上げ', ko: '{key} 읽기', id: '{key} mengucapkan', 'zh-CN': '{key} 朗读', 'zh-TW': '{key} 朗讀' },
    hintNoUndo: { ru: 'Нечего отменять', en: 'Nothing to undo', uk: 'Нічого скасовувати', es: 'Nada que deshacer', de: 'Nichts rückgängig zu machen', pt: 'Nada para desfazer', pl: 'Nie ma czego cofnąć', cs: 'Není co vrátit', fr: 'Rien à annuler', it: 'Niente da annullare', tr: 'Geri alınacak bir şey yok', ja: '元に戻す操作はありません', ko: '취소할 항목이 없습니다', id: 'Tidak ada yang dibatalkan', 'zh-CN': '没有可撤销的操作', 'zh-TW': '沒有可復原的動作' },
    hintNoLine: { ru: 'Нет реплики на экране', en: 'No subtitle line on screen', uk: 'На екрані немає репліки', es: 'No hay ninguna línea en pantalla', de: 'Keine Untertitelzeile zu sehen', pt: 'Nenhuma linha de legenda na tela', pl: 'Brak kwestii na ekranie', cs: 'Na obrazovce není žádná replika', fr: 'Aucune ligne de sous-titre à l’écran', it: 'Nessuna riga di sottotitoli sullo schermo', tr: 'Ekranda altyazı satırı yok', ja: '画面に字幕がありません', ko: '화면에 자막이 없습니다', id: 'Tidak ada baris subtitel di layar', 'zh-CN': '屏幕上没有字幕行', 'zh-TW': '畫面上沒有字幕' },
    rowSpeech: { ru: 'Скорость речи', en: 'Speech rate', uk: 'Швидкість мовлення', es: 'Velocidad de voz', de: 'Sprechtempo', pt: 'Velocidade da fala', pl: 'Tempo mowy', cs: 'Rychlost řeči', fr: 'Vitesse de lecture', it: 'Velocità della voce', tr: 'Konuşma hızı', ja: '読み上げ速度', ko: '읽기 속도', id: 'Kecepatan bicara', 'zh-CN': '语速', 'zh-TW': '朗讀速度' },
    rowSpeechTitle: { ru: 'Темп произношения по {key}', en: 'Speech rate for {key}', uk: 'Темп вимови за {key}', es: 'Velocidad de voz para {key}', de: 'Sprechtempo für {key}', pt: 'Velocidade da fala para {key}', pl: 'Tempo wymowy dla {key}', cs: 'Rychlost výslovnosti pro {key}', fr: 'Vitesse de lecture pour {key}', it: 'Velocità della voce per {key}', tr: '{key} için konuşma hızı', ja: '{key} の読み上げ速度', ko: '{key} 읽기 속도', id: 'Kecepatan bicara untuk {key}', 'zh-CN': '{key} 的朗读语速', 'zh-TW': '{key} 的朗讀速度' },
    rowRare: { ru: 'Отмечать редкие слова', en: 'Mark rare words', uk: 'Позначати рідкісні слова', es: 'Marcar palabras infrecuentes', de: 'Seltene Wörter markieren', pt: 'Marcar palavras raras', pl: 'Oznaczaj rzadkie słowa', cs: 'Označovat vzácná slova', fr: 'Marquer les mots rares', it: 'Evidenzia parole rare', tr: 'Nadir kelimeleri işaretle', ja: '珍しい単語をマーク', ko: '희귀 단어 표시', id: 'Tandai kata langka', 'zh-CN': '标记生僻词', 'zh-TW': '標記罕見單字' },
    rowRareGloss: { ru: 'Перевод над редкими словами', en: 'Translation above rare words', uk: 'Переклад над рідкісними словами', es: 'Traducción sobre palabras infrecuentes', de: 'Übersetzung über seltenen Wörtern', pt: 'Tradução acima das palavras raras', pl: 'Tłumaczenie nad rzadkimi słowami', cs: 'Překlad nad vzácnými slovy', fr: 'Traduction au-dessus des mots rares', it: 'Traduzione sopra le parole rare', tr: 'Nadir kelimelerin üstünde çeviri', ja: '珍しい単語の上に訳を表示', ko: '희귀 단어 위에 번역', id: 'Terjemahan di atas kata langka', 'zh-CN': '生僻词上方显示翻译', 'zh-TW': '罕見單字上方顯示翻譯' },
    noSpeech: { ru: 'Произношение недоступно в этом браузере', en: 'Speech is unavailable in this browser', uk: 'Вимова недоступна в цьому браузері', es: 'La voz no está disponible en este navegador', de: 'Vorlesen ist in diesem Browser nicht verfügbar', pt: 'A fala não está disponível neste navegador', pl: 'Wymowa jest niedostępna w tej przeglądarce', cs: 'Výslovnost v tomto prohlížeči není dostupná', fr: 'La synthèse vocale n’est pas disponible dans ce navigateur', it: 'La sintesi vocale non è disponibile in questo browser', tr: 'Bu tarayıcıda konuşma kullanılamıyor', ja: 'このブラウザでは読み上げを利用できません', ko: '이 브라우저에서는 음성을 사용할 수 없습니다', id: 'Suara tidak tersedia di browser ini', 'zh-CN': '此浏览器不支持语音朗读', 'zh-TW': '此瀏覽器無法使用語音' },
    hintNoReplay: { ru: 'Нет реплики для повтора', en: 'Nothing to replay', uk: 'Немає репліки для повтору', es: 'Nada que repetir', de: 'Nichts zu wiederholen', pt: 'Nada para repetir', pl: 'Nie ma czego powtórzyć', cs: 'Není co opakovat', fr: 'Rien à rejouer', it: 'Niente da riascoltare', tr: 'Tekrar oynatılacak bir şey yok', ja: '再生し直す字幕がありません', ko: '다시 재생할 항목이 없습니다', id: 'Tidak ada yang diulang', 'zh-CN': '没有可重播的内容', 'zh-TW': '沒有可重播的內容' },
    hintExplain: { ru: '{key}: сначала наведи на слово в субтитрах', en: '{key}: hover a word in the subtitles first', uk: '{key}: спершу наведи на слово в субтитрах', es: '{key}: primero pasa el ratón por una palabra de los subtítulos', de: '{key}: fahr zuerst über ein Wort in den Untertiteln', pt: '{key}: primeiro passe o mouse sobre uma palavra das legendas', pl: '{key}: najpierw najedź na słowo w napisach', cs: '{key}: nejdřív najeď na slovo v titulcích', fr: '{key} : survolez d’abord un mot dans les sous-titres', it: '{key}: passa prima su una parola nei sottotitoli', tr: '{key}: önce altyazıdaki bir kelimenin üzerine gelin', ja: '{key}: 先に字幕の単語にホバーしてください', ko: '{key}: 먼저 자막의 단어에 마우스를 올리세요', id: '{key}: arahkan kursor ke kata di subtitel dulu', 'zh-CN': '{key}:请先在字幕中悬停一个单词', 'zh-TW': '{key}：請先滑過字幕中的單字' },
    hintSaveWord: { ru: '{key}: сначала наведи на слово в субтитрах', en: '{key}: hover a word in the subtitles first', uk: '{key}: спершу наведи на слово в субтитрах', es: '{key}: primero pasa el ratón por una palabra de los subtítulos', de: '{key}: fahr zuerst über ein Wort in den Untertiteln', pt: '{key}: primeiro passe o mouse sobre uma palavra das legendas', pl: '{key}: najpierw najedź na słowo w napisach', cs: '{key}: nejdřív najeď na slovo v titulcích', fr: '{key} : survolez d’abord un mot dans les sous-titres', it: '{key}: passa prima su una parola nei sottotitoli', tr: '{key}: önce altyazıdaki bir kelimenin üzerine gelin', ja: '{key}: 先に字幕の単語にホバーしてください', ko: '{key}: 먼저 자막의 단어에 마우스를 올리세요', id: '{key}: arahkan kursor ke kata di subtitel dulu', 'zh-CN': '{key}:请先在字幕中悬停一个单词', 'zh-TW': '{key}：請先滑過字幕中的單字' },
    hintNoNext: { ru: 'Следующей реплики нет', en: 'No next line', uk: 'Наступної репліки немає', es: 'No hay línea siguiente', de: 'Keine nächste Zeile', pt: 'Não há próxima linha', pl: 'Brak następnej kwestii', cs: 'Další replika není', fr: 'Pas de ligne suivante', it: 'Nessuna riga successiva', tr: 'Sonraki satır yok', ja: '次の字幕はありません', ko: '다음 자막이 없습니다', id: 'Tidak ada baris berikutnya', 'zh-CN': '没有下一句', 'zh-TW': '沒有下一句' },
    totalCount: { ru: 'всего {n}', en: '{n} in list', uk: 'усього {n}', es: '{n} en la lista', de: '{n} in der Liste', pt: '{n} na lista', pl: 'łącznie {n}', cs: 'celkem {n}', fr: '{n} dans la liste', it: '{n} nella lista', tr: 'listede {n}', ja: 'リスト内 {n} 件', ko: '단어장 {n}개', id: '{n} di daftar', 'zh-CN': '列表共 {n} 条', 'zh-TW': '單字本共 {n} 筆' },
    leftCount: { ru: 'осталось {n}', en: '{n} left', uk: 'залишилося {n}', es: 'quedan {n}', de: '{n} übrig', pt: 'restam {n}', pl: 'zostało {n}', cs: 'zbývá {n}', fr: '{n} restants', it: '{n} rimaste', tr: '{n} kaldı', ja: '残り {n} 件', ko: '{n}개 남음', id: '{n} tersisa', 'zh-CN': '剩余 {n}', 'zh-TW': '剩餘 {n} 筆' },
    rowGloss: { ru: 'Перевод у сохранённых слов и фраз', en: 'Translation next to saved words & phrases', uk: 'Переклад біля збережених слів і фраз', es: 'Traducción junto a palabras y frases guardadas', de: 'Übersetzung neben gespeicherten Wörtern und Phrasen', pt: 'Tradução ao lado de palavras e expressões salvas', pl: 'Tłumaczenie obok zapisanych słów i fraz', cs: 'Překlad u uložených slov a frází', fr: 'Traduction à côté des mots et expressions enregistrés', it: 'Traduzione accanto a parole e frasi salvate', tr: 'Kayıtlı kelime ve ifadelerin yanında çeviri', ja: '保存した単語やフレーズの横に訳を表示', ko: '저장한 단어와 구문 옆에 번역', id: 'Terjemahan di samping kata & frasa tersimpan', 'zh-CN': '已保存单词和短语旁显示翻译', 'zh-TW': '已儲存單字與片語旁顯示翻譯' },
    errUnsupported: { ru: 'Нет встроенного переводчика - нужен Google Chrome 138+ на компьютере', en: 'No built-in translator - you need Google Chrome 138+ on a computer', uk: 'Немає вбудованого перекладача - потрібен Google Chrome 138+ на ПК', es: 'Sin traductor integrado - necesitas Google Chrome 138+ en un ordenador', de: 'Kein integrierter Übersetzer - du brauchst Google Chrome 138+ am Computer', pt: 'Sem tradutor integrado - você precisa do Google Chrome 138+ no computador', pl: 'Brak wbudowanego tłumacza - potrzebujesz Google Chrome 138+ na komputerze', cs: 'Chybí vestavěný překladač - potřebuješ Google Chrome 138+ na počítači', fr: 'Pas de traducteur intégré - il faut Google Chrome 138+ sur ordinateur', it: 'Nessun traduttore integrato - serve Google Chrome 138+ su computer', tr: 'Yerleşik çevirmen yok - bilgisayarda Google Chrome 138+ gerekir', ja: '内蔵翻訳がありません - パソコン版 Google Chrome 138以降が必要です', ko: '내장 번역기가 없습니다 - 컴퓨터의 Google Chrome 138 이상이 필요합니다', id: 'Tidak ada penerjemah bawaan - kamu butuh Google Chrome 138+ di komputer', 'zh-CN': '没有内置翻译器 - 需要电脑版 Google Chrome 138+', 'zh-TW': '沒有內建翻譯 - 需要電腦版 Google Chrome 138 以上版本' },
    errTimeout: { ru: 'Переводчик Chrome не отвечает - попробуй перезапустить браузер', en: 'Chrome translator is not responding - try restarting the browser', uk: 'Перекладач Chrome не відповідає - спробуй перезапустити браузер', es: 'El traductor de Chrome no responde - prueba a reiniciar el navegador', de: 'Der Übersetzer von Chrome antwortet nicht - starte den Browser neu', pt: 'O tradutor do Chrome não está respondendo - tente reiniciar o navegador', pl: 'Tłumacz Chrome nie odpowiada - spróbuj uruchomić ponownie przeglądarkę', cs: 'Překladač Chromu neodpovídá - zkus restartovat prohlížeč', fr: 'Le traducteur de Chrome ne répond pas - essayez de redémarrer le navigateur', it: 'Il traduttore di Chrome non risponde - prova a riavviare il browser', tr: 'Chrome çevirmeni yanıt vermiyor - tarayıcıyı yeniden başlatmayı deneyin', ja: 'Chrome の翻訳が応答しません - ブラウザを再起動してください', ko: 'Chrome 번역기가 응답하지 않습니다 - 브라우저를 다시 시작해 보세요', id: 'Penerjemah Chrome tidak merespons - coba mulai ulang browser', 'zh-CN': 'Chrome 翻译器无响应 - 请尝试重启浏览器', 'zh-TW': 'Chrome 翻譯沒有回應 - 請試著重新啟動瀏覽器' },
    errWait: { ru: 'Жду переводчик Chrome. Если долго - перезапусти браузер или выбери другой язык', en: 'Waiting for Chrome’s translator. If it takes long, restart the browser or pick another language', uk: 'Чекаю на перекладач Chrome. Якщо довго - перезапусти браузер або обери іншу мову', es: 'Esperando al traductor de Chrome. Si tarda, reinicia el navegador o elige otro idioma', de: 'Warte auf den Übersetzer von Chrome. Dauert es lange, starte den Browser neu oder wähl eine andere Sprache', pt: 'Aguardando o tradutor do Chrome. Se demorar, reinicie o navegador ou escolha outro idioma', pl: 'Czekam na tłumacza Chrome. Jeśli to trwa długo, uruchom ponownie przeglądarkę lub wybierz inny język', cs: 'Čekám na překladač Chromu. Když to trvá dlouho, restartuj prohlížeč nebo vyber jiný jazyk', fr: 'En attente du traducteur de Chrome. Si c’est long, redémarrez le navigateur ou choisissez une autre langue', it: 'In attesa del traduttore di Chrome. Se ci vuole troppo, riavvia il browser o scegli un’altra lingua', tr: 'Chrome çevirmeni bekleniyor. Uzun sürerse tarayıcıyı yeniden başlatın veya başka bir dil seçin', ja: 'Chrome の翻訳を待っています。長くかかる場合は、ブラウザを再起動するか別の言語を選んでください', ko: 'Chrome 번역기를 기다리는 중입니다. 오래 걸리면 브라우저를 다시 시작하거나 다른 언어를 선택하세요', id: 'Menunggu penerjemah Chrome. Jika lama, mulai ulang browser atau pilih bahasa lain', 'zh-CN': '正在等待 Chrome 翻译器。如果等待太久,请重启浏览器或选择其他语言', 'zh-TW': '正在等待 Chrome 翻譯。如果等太久，請重新啟動瀏覽器或選擇其他語言' },
    errCreateTimeout: { ru: 'Перевод не загрузился за 5 минут - перезапусти браузер или выбери другой язык', en: 'The translation did not load in 5 minutes - restart the browser or pick another language', uk: 'Переклад не завантажився за 5 хвилин - перезапусти браузер або обери іншу мову', es: 'La traducción no se cargó en 5 minutos - reinicia el navegador o elige otro idioma', de: 'Die Übersetzung wurde in 5 Minuten nicht geladen - starte den Browser neu oder wähl eine andere Sprache', pt: 'A tradução não carregou em 5 minutos - reinicie o navegador ou escolha outro idioma', pl: 'Tłumaczenie nie wczytało się w 5 minut - uruchom ponownie przeglądarkę lub wybierz inny język', cs: 'Překlad se nenačetl do 5 minut - restartuj prohlížeč nebo vyber jiný jazyk', fr: 'La traduction ne s’est pas chargée en 5 minutes - redémarrez le navigateur ou choisissez une autre langue', it: 'La traduzione non si è caricata in 5 minuti - riavvia il browser o scegli un’altra lingua', tr: 'Çeviri 5 dakikada yüklenmedi - tarayıcıyı yeniden başlatın veya başka bir dil seçin', ja: '翻訳が5分以内に読み込まれませんでした - ブラウザを再起動するか別の言語を選んでください', ko: '번역이 5분 안에 로드되지 않았습니다 - 브라우저를 다시 시작하거나 다른 언어를 선택하세요', id: 'Terjemahan tidak termuat dalam 5 menit - mulai ulang browser atau pilih bahasa lain', 'zh-CN': '翻译在 5 分钟内未能加载 - 请重启浏览器或选择其他语言', 'zh-TW': '翻譯在 5 分鐘內未能載入 - 請重新啟動瀏覽器或選擇其他語言' },
    errCreate: { ru: 'Chrome не смог включить этот перевод - выбери другой язык или перезапусти браузер', en: 'Chrome could not start this translation - pick another language or restart the browser', uk: 'Chrome не зміг увімкнути цей переклад - обери іншу мову або перезапусти браузер', es: 'Chrome no pudo iniciar esta traducción - elige otro idioma o reinicia el navegador', de: 'Chrome konnte diese Übersetzung nicht starten - wähl eine andere Sprache oder starte den Browser neu', pt: 'O Chrome não conseguiu iniciar esta tradução - escolha outro idioma ou reinicie o navegador', pl: 'Chrome nie uruchomił tego tłumaczenia - wybierz inny język lub uruchom ponownie przeglądarkę', cs: 'Chrome tento překlad nespustil - vyber jiný jazyk nebo restartuj prohlížeč', fr: 'Chrome n’a pas pu lancer cette traduction - choisissez une autre langue ou redémarrez le navigateur', it: 'Chrome non è riuscito ad avviare questa traduzione - scegli un’altra lingua o riavvia il browser', tr: 'Chrome bu çeviriyi başlatamadı - başka bir dil seçin veya tarayıcıyı yeniden başlatın', ja: 'Chrome はこの翻訳を開始できませんでした - 別の言語を選ぶかブラウザを再起動してください', ko: 'Chrome에서 이 번역을 시작하지 못했습니다 - 다른 언어를 선택하거나 브라우저를 다시 시작하세요', id: 'Chrome tidak bisa memulai terjemahan ini - pilih bahasa lain atau mulai ulang browser', 'zh-CN': 'Chrome 未能启动此翻译 - 请选择其他语言或重启浏览器', 'zh-TW': 'Chrome 無法啟動此翻譯 - 請選擇其他語言或重新啟動瀏覽器' },
    errUnavailable: { ru: 'Переводчик Chrome не поддерживает эту пару языков - выбери другой язык', en: 'Chrome’s translator does not support this language pair - pick another language', uk: 'Перекладач Chrome не підтримує цю пару мов - обери іншу мову', es: 'El traductor de Chrome no admite este par de idiomas - elige otro idioma', de: 'Chrome übersetzt dieses Sprachpaar nicht - wähle eine andere Sprache', pt: 'O tradutor do Chrome não suporta este par de idiomas - escolha outro idioma', pl: 'Tłumacz Chrome nie obsługuje tej pary języków - wybierz inny język', cs: 'Překladač Chromu tento jazykový pár nepodporuje - vyber jiný jazyk', fr: 'Chrome ne traduit pas cette paire de langues - choisissez une autre langue', it: 'Chrome non traduce questa coppia di lingue - scegli un’altra lingua', tr: 'Chrome’un çevirmeni bu dil çiftini desteklemiyor - başka bir dil seçin', ja: 'Chrome の翻訳はこの言語ペアに対応していません - 別の言語を選んでください', ko: 'Chrome 번역기가 이 언어쌍을 지원하지 않습니다 - 다른 언어를 선택하세요', id: 'Penerjemah Chrome tidak mendukung pasangan bahasa ini - pilih bahasa lain', 'zh-CN': 'Chrome 翻译器不支持该语言对 - 请选择其他语言', 'zh-TW': 'Chrome 翻譯不支援此語言組合 - 請選擇其他語言' },
    errGesture: { ru: 'Языковой пакет ещё не скачан - открой ⚙ на видео, загрузка начнётся сама', en: 'The language pack is not downloaded yet - open ⚙ on the video to start', uk: 'Мовний пакет ще не завантажено - відкрий ⚙ на відео, і він завантажиться', es: 'Falta el paquete de idioma - abre ⚙ en el vídeo y se descargará solo', de: 'Sprachpaket fehlt noch - öffne ⚙ im Video, dann lädt es von selbst', pt: 'O pacote de idioma ainda não foi baixado - abra ⚙ no vídeo para começar', pl: 'Brak pakietu językowego - otwórz ⚙ na filmie, a pobierze się sam', cs: 'Jazykový balíček ještě není stažený - otevři ⚙ u videa a stáhne se sám', fr: 'Pack de langue pas encore téléchargé - ouvrez ⚙ sur la vidéo', it: 'Il pacchetto lingua non è ancora scaricato - apri ⚙ sul video per avviarlo', tr: 'Dil paketi henüz indirilmedi - başlatmak için videodaki ⚙ simgesini açın', ja: '言語パックが未ダウンロードです - 動画の ⚙ を開くと開始します', ko: '언어 팩이 아직 다운로드되지 않았습니다 - 동영상의 ⚙를 열면 시작됩니다', id: 'Paket bahasa belum diunduh - buka ⚙ di video untuk memulai', 'zh-CN': '语言包尚未下载 - 请在视频上点击 ⚙ 开始下载', 'zh-TW': '尚未下載語言包 - 請在影片上開啟 ⚙ 開始下載' },
    errSame: { ru: 'Субтитры уже на языке перевода', en: 'Subtitles are already in the target language', uk: 'Субтитри вже мовою перекладу', es: 'Los subtítulos ya están en el idioma de destino', de: 'Die Untertitel sind schon in der Zielsprache', pt: 'As legendas já estão no idioma de destino', pl: 'Napisy są już w języku tłumaczenia', cs: 'Titulky už jsou v cílovém jazyce', fr: 'Les sous-titres sont déjà dans la langue cible', it: 'I sottotitoli sono già nella lingua di destinazione', tr: 'Altyazılar zaten hedef dilde', ja: '字幕はすでに翻訳先の言語です', ko: '자막이 이미 번역 언어로 되어 있습니다', id: 'Subtitel sudah dalam bahasa tujuan', 'zh-CN': '字幕已是目标语言', 'zh-TW': '字幕已經是目標語言' },
    errSameFix: { ru: '. Смени язык в шестерёнке на видео', en: '. Change it with the gear on the video', uk: '. Зміни мову через ⚙ на відео', es: '. Cámbialo con el engranaje del vídeo', de: '. Ändere sie über das Zahnrad im Video', pt: '. Troque o idioma na engrenagem do vídeo', pl: '. Zmień go w ⚙ na filmie', cs: '. Změň jazyk přes ⚙ u videa', fr: '. Changez-la avec l’engrenage sur la vidéo', it: '. Cambiala con l’ingranaggio sul video', tr: '. Videodaki dişli ile değiştirin', ja: '。動画の歯車アイコンで変更できます', ko: '. 동영상의 톱니바퀴에서 변경하세요', id: '. Ubah dengan roda gigi di video', 'zh-CN': '。请通过视频上的齿轮修改', 'zh-TW': '。請用影片上的齒輪變更' },
    errFailed: { ru: 'Перевод не удался - обнови страницу или перезапусти браузер', en: 'Translation failed - reload the page or restart the browser', uk: 'Переклад не вдався - онови сторінку або перезапусти браузер', es: 'La traducción falló - recarga la página o reinicia el navegador', de: 'Übersetzung fehlgeschlagen - lade die Seite oder starte den Browser neu', pt: 'A tradução falhou - recarregue a página ou reinicie o navegador', pl: 'Tłumaczenie nie powiodło się - odśwież stronę lub uruchom ponownie przeglądarkę', cs: 'Překlad se nezdařil - obnov stránku nebo restartuj prohlížeč', fr: 'Échec de la traduction - rechargez la page ou redémarrez le navigateur', it: 'Traduzione non riuscita - ricarica la pagina o riavvia il browser', tr: 'Çeviri başarısız - sayfayı yenileyin veya tarayıcıyı yeniden başlatın', ja: '翻訳に失敗しました - ページを再読み込みするかブラウザを再起動してください', ko: '번역에 실패했습니다 - 페이지를 새로고침하거나 브라우저를 다시 시작하세요', id: 'Terjemahan gagal - muat ulang halaman atau mulai ulang browser', 'zh-CN': '翻译失败 - 请刷新页面或重启浏览器', 'zh-TW': '翻譯失敗 - 請重新整理頁面或重新啟動瀏覽器' },
    explaining: { ru: 'Объясняю…', en: 'Explaining…', uk: 'Пояснюю…', es: 'Explicando…', de: 'Wird erklärt…', pt: 'Explicando…', pl: 'Objaśniam…', cs: 'Vysvětluji…', fr: 'Explication…', it: 'Spiegazione in corso…', tr: 'Açıklanıyor…', ja: '解説中…', ko: '설명 중…', id: 'Menjelaskan…', 'zh-CN': '正在讲解…', 'zh-TW': '解說中…' },
    aiLoading: { ru: 'Chrome скачивает свой ИИ - это идёт минутами, можно смотреть дальше', en: 'Chrome is downloading its AI - this takes minutes, you can keep watching', uk: 'Chrome завантажує свій ШІ - це триває хвилини, можна дивитися далі', es: 'Chrome está descargando su IA - tarda minutos, puedes seguir viendo', de: 'Chrome lädt seine KI herunter - das dauert Minuten, du kannst weiterschauen', pt: 'O Chrome está baixando a IA dele - leva minutos, pode continuar assistindo', pl: 'Chrome pobiera swoją AI - to trwa minuty, możesz oglądać dalej', cs: 'Chrome stahuje svou AI - trvá to minuty, můžeš se dívat dál', fr: 'Chrome télécharge son IA - cela prend des minutes, vous pouvez continuer à regarder', it: 'Chrome sta scaricando la sua IA - ci vogliono minuti, puoi continuare a guardare', tr: 'Chrome yapay zekâsını indiriyor - dakikalar sürer, izlemeye devam edebilirsiniz', ja: 'Chrome がAIをダウンロード中です - 数分かかります。そのまま視聴できます', ko: 'Chrome이 AI를 다운로드하고 있습니다 - 몇 분 걸리니 계속 시청해도 됩니다', id: 'Chrome sedang mengunduh AI-nya - butuh beberapa menit, lanjutkan saja menonton', 'zh-CN': 'Chrome 正在下载它的 AI - 需要几分钟，可以继续观看', 'zh-TW': 'Chrome 正在下載它的 AI - 需要幾分鐘，可以繼續觀看' },
    errReload: { ru: 'Расширение обновилось - перезагрузи страницу (F5)', en: 'Extension was updated - reload the page (F5)', uk: 'Розширення оновилося - перезавантаж сторінку (F5)', es: 'La extensión se ha actualizado - recarga la página (F5)', de: 'Die Erweiterung wurde aktualisiert - lade die Seite neu (F5)', pt: 'A extensão foi atualizada - recarregue a página (F5)', pl: 'Rozszerzenie zostało zaktualizowane - przeładuj stronę (F5)', cs: 'Rozšíření se aktualizovalo - obnov stránku (F5)', fr: 'L’extension a été mise à jour - rechargez la page (F5)', it: 'L’estensione è stata aggiornata - ricarica la pagina (F5)', tr: 'Eklenti güncellendi - sayfayı yenileyin (F5)', ja: '拡張機能が更新されました - ページを再読み込みしてください (F5)', ko: '확장 프로그램이 업데이트되었습니다 - 페이지를 새로고침하세요 (F5)', id: 'Ekstensi diperbarui - muat ulang halaman (F5)', 'zh-CN': '扩展已更新 - 请刷新页面 (F5)', 'zh-TW': '擴充功能已更新 - 請重新載入頁面 (F5)' },
    errLangUnknown: { ru: 'Язык субтитров не определён - выбери его в ⚙ «Язык субтитров»', en: 'Subtitle language not detected - pick it in ⚙ "Subtitles are in"', uk: 'Мову субтитрів не визначено - обери її в ⚙ «Мова субтитрів»', es: 'Idioma de los subtítulos no detectado - elígelo en ⚙ «Subtítulos en»', de: 'Untertitelsprache nicht erkannt - wähl sie in ⚙ „Untertitel auf“', pt: 'Idioma das legendas não detectado - escolha em ⚙ “Legendas em”', pl: 'Nie rozpoznano języka napisów - wybierz go w ⚙ „Język napisów”', cs: 'Jazyk titulků nerozpoznán - vyber ho v ⚙ „Jazyk titulků“', fr: 'Langue des sous-titres non détectée - choisissez-la dans ⚙ « Sous-titres en »', it: 'Lingua dei sottotitoli non rilevata - sceglila in ⚙ "Sottotitoli in"', tr: 'Altyazı dili algılanamadı - ⚙ içinde "Altyazı dili"nden seçin', ja: '字幕の言語を検出できません - ⚙ の「字幕の言語」で選んでください', ko: '자막 언어를 감지하지 못했습니다 - ⚙ "자막 언어"에서 선택하세요', id: 'Bahasa subtitel tidak terdeteksi - pilih di ⚙ "Subtitel berbahasa"', 'zh-CN': '未检测到字幕语言 - 请在 ⚙ “字幕语言”中选择', 'zh-TW': '未偵測到字幕語言 - 請在 ⚙ 的「字幕語言」中選擇' },
    srcUnsure: { ru: 'Язык субтитров не определён - перевожу как с английского. Выбери его в ⚙ «Язык субтитров»', en: 'Subtitle language not detected - translating as English. Pick it in ⚙ "Subtitles are in"', uk: 'Мову субтитрів не визначено - перекладаю як з англійської. Обери її в ⚙ «Мова субтитрів»', es: 'Idioma de los subtítulos no detectado - traduzco como si fuera inglés. Elígelo en ⚙ «Subtítulos en»', de: 'Untertitelsprache nicht erkannt - übersetze vorerst aus dem Englischen. Wähl sie in ⚙ „Untertitel auf“', pt: 'Idioma das legendas não detectado - traduzindo como inglês. Escolha em ⚙ “Legendas em”', pl: 'Nie rozpoznano języka napisów - tłumaczę jak z angielskiego. Wybierz go w ⚙ „Język napisów”', cs: 'Jazyk titulků nerozpoznán - překládám jako z angličtiny. Vyber ho v ⚙ „Jazyk titulků“', fr: 'Langue des sous-titres non détectée - traduction depuis l’anglais. Choisissez-la dans ⚙ « Sous-titres en »', it: 'Lingua dei sottotitoli non rilevata - traduco come inglese. Sceglila in ⚙ "Sottotitoli in"', tr: 'Altyazı dili algılanamadı - İngilizce olarak çevriliyor. ⚙ içinde "Altyazı dili"nden seçin', ja: '字幕の言語を検出できません - 英語として翻訳します。⚙ の「字幕の言語」で選んでください', ko: '자막 언어를 감지하지 못했습니다 - 영어로 번역합니다. ⚙ "자막 언어"에서 선택하세요', id: 'Bahasa subtitel tidak terdeteksi - diterjemahkan sebagai bahasa Inggris. Pilih di ⚙ "Subtitel berbahasa"', 'zh-CN': '未检测到字幕语言 - 按英语翻译。请在 ⚙ “字幕语言”中选择', 'zh-TW': '未偵測到字幕語言 - 以英文翻譯。請在 ⚙ 的「字幕語言」中選擇' },
    errNoPrompt: { ru: 'Нет встроенного ИИ - нужен Google Chrome 138+ на компьютере', en: 'No built-in AI - you need Google Chrome 138+ on a computer', uk: 'Немає вбудованого ШІ - потрібен Google Chrome 138+ на ПК', es: 'Sin IA integrada - necesitas Google Chrome 138+ en un ordenador', de: 'Keine integrierte KI - du brauchst Google Chrome 138+ am Computer', pt: 'Sem IA integrada - você precisa do Google Chrome 138+ no computador', pl: 'Brak wbudowanej AI - potrzebujesz Google Chrome 138+ na komputerze', cs: 'Chybí vestavěná AI - potřebuješ Google Chrome 138+ na počítači', fr: 'Pas d’IA intégrée - il faut Google Chrome 138+ sur ordinateur', it: 'Nessuna IA integrata - serve Google Chrome 138+ su computer', tr: 'Yerleşik yapay zekâ yok - bilgisayarda Google Chrome 138+ gerekir', ja: '内蔵AIがありません - パソコン版 Google Chrome 138以降が必要です', ko: '내장 AI가 없습니다 - 컴퓨터의 Google Chrome 138 이상이 필요합니다', id: 'Tidak ada AI bawaan - kamu butuh Google Chrome 138+ di komputer', 'zh-CN': '没有内置 AI - 需要电脑版 Google Chrome 138+', 'zh-TW': '沒有內建 AI - 需要電腦版 Google Chrome 138 以上版本' },
    errNoPromptEdge: { ru: 'В Edge пока нет ИИ-объяснений - перевод слов работает', en: 'Edge has no AI explanations yet - word translation works', uk: 'В Edge поки немає пояснень ШІ - переклад слів працює', es: 'Edge aún no tiene explicaciones con IA - la traducción de palabras funciona', de: 'Edge hat noch keine KI-Erklärungen - die Wortübersetzung funktioniert', pt: 'O Edge ainda não tem explicações por IA - a tradução de palavras funciona', pl: 'Edge nie ma jeszcze objaśnień AI - tłumaczenie słów działa', cs: 'Edge zatím nemá vysvětlení od AI - překlad slov funguje', fr: 'Edge n’a pas encore d’explications par IA - la traduction des mots fonctionne', it: 'Edge non ha ancora le spiegazioni IA - la traduzione delle parole funziona', tr: 'Edge’de yapay zekâ açıklaması henüz yok - kelime çevirisi çalışıyor', ja: 'Edge ではAI解説をまだ利用できません - 単語の翻訳は使えます', ko: 'Edge에는 아직 AI 설명이 없습니다 - 단어 번역은 작동합니다', id: 'Edge belum punya penjelasan AI - terjemahan kata tetap berfungsi', 'zh-CN': 'Edge 暂不支持 AI 讲解 - 单词翻译可正常使用', 'zh-TW': 'Edge 尚未支援 AI 解說 - 單字翻譯可正常使用' },
    errNoModel: { ru: 'ИИ Chrome не работает на этом устройстве - мало памяти или места', en: 'Chrome does not run its AI on this device - not enough memory or disk space', uk: 'Chrome не запускає ШІ на цьому пристрої - бракує пам’яті чи місця', es: 'Chrome no puede usar su IA en este equipo - falta memoria o espacio en disco', de: 'Chromes KI läuft auf diesem Gerät nicht - zu wenig Speicher oder Platz', pt: 'O Chrome não roda a IA neste aparelho - falta memória ou espaço em disco', pl: 'AI Chrome nie działa na tym urządzeniu - za mało pamięci lub miejsca', cs: 'AI Chromu na tomto zařízení neběží - málo paměti nebo místa na disku', fr: 'Pas d’IA Chrome sur cet appareil - mémoire ou disque insuffisant', it: 'IA di Chrome non disponibile qui - memoria o disco insufficienti', tr: 'Chrome yapay zekâsı bu cihazda çalışmıyor - bellek veya disk yetersiz', ja: 'この端末では Chrome のAIが動作しません - メモリまたはディスク容量が不足しています', ko: 'Chrome AI가 이 기기에서 실행되지 않습니다 - 메모리 또는 디스크 공간 부족', id: 'Chrome tidak menjalankan AI di perangkat ini - memori atau ruang disk kurang', 'zh-CN': 'Chrome 无法在此设备上运行 AI - 内存或磁盘空间不足', 'zh-TW': 'Chrome 無法在此裝置上執行 AI - 記憶體或磁碟空間不足' },
    errAi: { ru: 'ИИ Chrome не ответил - перезапусти браузер', en: 'Chrome’s AI gave no answer - restart the browser', uk: 'ШІ Chrome не відповів - перезапусти браузер', es: 'La IA de Chrome no respondió - reinicia el navegador', de: 'Die KI von Chrome hat nicht geantwortet - starte den Browser neu', pt: 'A IA do Chrome não respondeu - reinicie o navegador', pl: 'AI Chrome nie odpowiedziała - uruchom ponownie przeglądarkę', cs: 'AI Chromu neodpověděla - restartuj prohlížeč', fr: 'L’IA de Chrome n’a pas répondu - redémarrez le navigateur', it: 'L’IA di Chrome non ha risposto - riavvia il browser', tr: 'Chrome yapay zekâsı yanıt vermedi - tarayıcıyı yeniden başlatın', ja: 'Chrome のAIが応答しませんでした - ブラウザを再起動してください', ko: 'Chrome AI가 응답하지 않았습니다 - 브라우저를 다시 시작하세요', id: 'AI Chrome tidak menjawab - mulai ulang browser', 'zh-CN': 'Chrome 的 AI 没有响应 - 请重启浏览器', 'zh-TW': 'Chrome 的 AI 沒有回應 - 請重新啟動瀏覽器' },
    errStorage: { ru: 'Хранилище переполнено - список слов не сохраняется. Выгрузи его в CSV и очисти', en: 'Storage is full - words are no longer saved. Export to CSV and clear the list', uk: 'Сховище переповнене - список слів більше не зберігається. Вивантаж його в CSV і очисти', es: 'El almacenamiento está lleno - ya no se guardan palabras. Exporta a CSV y borra la lista', de: 'Speicher voll - Wörter werden nicht mehr gespeichert. Exportiere als CSV und leere die Liste', pt: 'Armazenamento cheio - as palavras não estão mais sendo salvas. Exporte para CSV e limpe a lista', pl: 'Pamięć jest pełna - słowa nie są już zapisywane. Wyeksportuj listę do CSV i ją wyczyść', cs: 'Úložiště je plné - slova se už neukládají. Exportuj seznam do CSV a vymaž ho', fr: 'Stockage plein - les mots ne sont plus enregistrés. Exportez en CSV et effacez la liste', it: 'Spazio esaurito - le parole non vengono più salvate. Esporta in CSV e svuota la lista', tr: 'Depolama dolu - kelimeler artık kaydedilmiyor. CSV olarak dışa aktarın ve listeyi temizleyin', ja: 'ストレージがいっぱいです - 単語は保存されません。CSV にエクスポートしてリストをクリアしてください', ko: '저장 공간이 가득 차 단어를 더 저장할 수 없습니다. CSV로 내보내고 단어장을 비우세요', id: 'Penyimpanan penuh - kata tidak lagi disimpan. Ekspor ke CSV dan hapus daftar', 'zh-CN': '存储空间已满 - 单词不再保存。请导出为 CSV 并清空列表', 'zh-TW': '儲存空間已滿 - 無法再儲存單字。請匯出 CSV 並清除單字本' },
    deeplBadKey: { ru: 'DeepL: ключ не принят - фразы переводит Chrome', en: 'DeepL: key rejected - Chrome translates phrases instead', uk: 'DeepL: ключ не прийнято - фрази перекладає Chrome', es: 'DeepL: clave rechazada - Chrome traduce las frases', de: 'DeepL: Schlüssel abgelehnt - Chrome übersetzt die Phrasen', pt: 'DeepL: chave recusada - o Chrome traduz as expressões', pl: 'DeepL: klucz odrzucony - frazy tłumaczy Chrome', cs: 'DeepL: klíč odmítnut - fráze překládá Chrome', fr: 'DeepL : clé refusée - Chrome traduit les expressions à la place', it: 'DeepL: chiave rifiutata - le frasi le traduce Chrome', tr: 'DeepL: anahtar reddedildi - ifadeleri Chrome çeviriyor', ja: 'DeepL: キーが拒否されました - 代わりに Chrome がフレーズを翻訳します', ko: 'DeepL: 키가 거부되었습니다 - 대신 Chrome이 구문을 번역합니다', id: 'DeepL: kunci ditolak - Chrome menerjemahkan frasa sebagai gantinya', 'zh-CN': 'DeepL:密钥被拒绝 - 改由 Chrome 翻译短语', 'zh-TW': 'DeepL：金鑰被拒絕 - 改由 Chrome 翻譯片語' },
    deeplQuota: { ru: 'DeepL: месячная квота исчерпана - фразы переводит Chrome', en: 'DeepL: monthly quota used up - Chrome translates phrases instead', uk: 'DeepL: місячну квоту вичерпано - фрази перекладає Chrome', es: 'DeepL: cuota mensual agotada - Chrome traduce las frases', de: 'DeepL: Monatskontingent aufgebraucht - Chrome übersetzt die Phrasen', pt: 'DeepL: cota mensal esgotada - o Chrome traduz as expressões', pl: 'DeepL: miesięczny limit wyczerpany - frazy tłumaczy Chrome', cs: 'DeepL: měsíční limit vyčerpán - fráze překládá Chrome', fr: 'DeepL : quota mensuel épuisé - Chrome traduit les expressions à la place', it: 'DeepL: quota mensile esaurita - le frasi le traduce Chrome', tr: 'DeepL: aylık kota doldu - ifadeleri Chrome çeviriyor', ja: 'DeepL: 今月の上限に達しました - 代わりに Chrome がフレーズを翻訳します', ko: 'DeepL: 월 사용량을 모두 썼습니다 - 대신 Chrome이 구문을 번역합니다', id: 'DeepL: kuota bulanan habis - Chrome menerjemahkan frasa sebagai gantinya', 'zh-CN': 'DeepL:本月额度已用完 - 改由 Chrome 翻译短语', 'zh-TW': 'DeepL：本月額度已用完 - 改由 Chrome 翻譯片語' },
    deeplDown: { ru: 'DeepL не ответил - фразы переводит Chrome', en: 'DeepL did not respond - Chrome translates phrases instead', uk: 'DeepL не відповів - фрази перекладає Chrome', es: 'DeepL no respondió - Chrome traduce las frases', de: 'DeepL antwortet nicht - Chrome übersetzt die Phrasen', pt: 'O DeepL não respondeu - o Chrome traduz as expressões', pl: 'DeepL nie odpowiedział - frazy tłumaczy Chrome', cs: 'DeepL neodpověděl - fráze překládá Chrome', fr: 'DeepL ne répond pas - Chrome traduit les expressions à la place', it: 'DeepL non ha risposto - le frasi le traduce Chrome', tr: 'DeepL yanıt vermedi - ifadeleri Chrome çeviriyor', ja: 'DeepL が応答しません - 代わりに Chrome がフレーズを翻訳します', ko: 'DeepL이 응답하지 않습니다 - 대신 Chrome이 구문을 번역합니다', id: 'DeepL tidak merespons - Chrome menerjemahkan frasa sebagai gantinya', 'zh-CN': 'DeepL 无响应 - 改由 Chrome 翻译短语', 'zh-TW': 'DeepL 沒有回應 - 改由 Chrome 翻譯片語' },
    explainFailed: { ru: 'Объяснение не удалось', en: 'Explanation failed', uk: 'Пояснити не вдалося', es: 'La explicación falló', de: 'Erklärung fehlgeschlagen', pt: 'A explicação falhou', pl: 'Nie udało się objaśnić', cs: 'Vysvětlení se nezdařilo', fr: 'Échec de l’explication', it: 'Spiegazione non riuscita', tr: 'Açıklama başarısız', ja: '解説に失敗しました', ko: '설명에 실패했습니다', id: 'Penjelasan gagal', 'zh-CN': '讲解失败', 'zh-TW': '解說失敗' },
    tipSense: { ru: 'По смыслу', en: 'Meaning in context', uk: 'За змістом', es: 'Sentido en contexto', de: 'Sinn im Kontext', pt: 'Sentido no contexto', pl: 'Sens w kontekście', cs: 'Smysl v kontextu', fr: 'Sens en contexte', it: 'Senso nel contesto', tr: 'Bağlamdaki anlam', ja: '文脈での意味', ko: '문맥상 의미', id: 'Makna dalam konteks', 'zh-CN': '语境中的意思', 'zh-TW': '語境中的意思' },
    csvWord: { ru: 'Слово/фраза', en: 'Word or phrase', uk: 'Слово/фраза', es: 'Palabra o frase', de: 'Wort oder Phrase', pt: 'Palavra ou expressão', pl: 'Słowo lub fraza', cs: 'Slovo nebo fráze', fr: 'Mot ou expression', it: 'Parola o frase', tr: 'Kelime veya ifade', ja: '単語またはフレーズ', ko: '단어 또는 구문', id: 'Kata atau frasa', 'zh-CN': '单词或短语', 'zh-TW': '單字或片語' },
    csvTr: { ru: 'Перевод', en: 'Translation', uk: 'Переклад', es: 'Traducción', de: 'Übersetzung', pt: 'Tradução', pl: 'Tłumaczenie', cs: 'Překlad', fr: 'Traduction', it: 'Traduzione', tr: 'Çeviri', ja: '訳', ko: '번역', id: 'Terjemahan', 'zh-CN': '翻译', 'zh-TW': '翻譯' },
    csvSent: { ru: 'Предложение', en: 'Sentence', uk: 'Речення', es: 'Oración', de: 'Satz', pt: 'Frase', pl: 'Zdanie', cs: 'Věta', fr: 'Phrase', it: 'Frase', tr: 'Cümle', ja: '例文', ko: '문장', id: 'Kalimat', 'zh-CN': '句子', 'zh-TW': '句子' },
    csvSentTr: { ru: 'Перевод предложения', en: 'Sentence translation', uk: 'Переклад речення', es: 'Traducción de la oración', de: 'Satzübersetzung', pt: 'Tradução da frase', pl: 'Tłumaczenie zdania', cs: 'Překlad věty', fr: 'Traduction de la phrase', it: 'Traduzione della frase', tr: 'Cümle çevirisi', ja: '例文の訳', ko: '문장 번역', id: 'Terjemahan kalimat', 'zh-CN': '句子翻译', 'zh-TW': '句子翻譯' },
    csvSrc: { ru: 'Источник', en: 'Source', uk: 'Джерело', es: 'Origen', de: 'Quelle', pt: 'Origem', pl: 'Źródło', cs: 'Zdroj', fr: 'Source', it: 'Fonte', tr: 'Kaynak', ja: '出典', ko: '출처', id: 'Sumber', 'zh-CN': '来源', 'zh-TW': '來源' },
    csvDate: { ru: 'Дата', en: 'Date', uk: 'Дата', es: 'Fecha', de: 'Datum', pt: 'Data', pl: 'Data', cs: 'Datum', fr: 'Date', it: 'Data', tr: 'Tarih', ja: '日付', ko: '날짜', id: 'Tanggal', 'zh-CN': '日期', 'zh-TW': '日期' },
    csvType: { ru: 'Тип', en: 'Type', uk: 'Тип', es: 'Tipo', de: 'Typ', pt: 'Tipo', pl: 'Typ', cs: 'Typ', fr: 'Type', it: 'Tipo', tr: 'Tür', ja: '種類', ko: '유형', id: 'Jenis', 'zh-CN': '类型', 'zh-TW': '類型' },
    resetConfirm: { ru: 'Сбросить всё?', en: 'Reset everything?', uk: 'Скинути все?', es: '¿Restablecer todo?', de: 'Alles zurücksetzen?', pt: 'Redefinir tudo?', pl: 'Zresetować wszystko?', cs: 'Obnovit vše?', fr: 'Tout réinitialiser ?', it: 'Ripristinare tutto?', tr: 'Her şey sıfırlansın mı?', ja: 'すべてリセットしますか?', ko: '모두 초기화할까요?', id: 'Reset semuanya?', 'zh-CN': '重置所有设置?', 'zh-TW': '要全部重設嗎？' },
    resetDone: { ru: 'Настройки сброшены', en: 'Settings reset', uk: 'Налаштування скинуто', es: 'Ajustes restablecidos', de: 'Einstellungen zurückgesetzt', pt: 'Configurações redefinidas', pl: 'Ustawienia zresetowane', cs: 'Nastavení obnoveno', fr: 'Réglages réinitialisés', it: 'Impostazioni ripristinate', tr: 'Ayarlar sıfırlandı', ja: '設定をリセットしました', ko: '설정을 초기화했습니다', id: 'Pengaturan direset', 'zh-CN': '设置已重置', 'zh-TW': '設定已重設' },
    langZhHans: { ru: '中文 (упр.)', en: '中文 (Simplified)', uk: '中文 (спрощ.)', es: '中文 (simplificado)', de: '中文 (vereinfacht)', pt: '中文 (simplificado)', pl: '中文 (uproszczony)', cs: '中文 (zjednodušená)', fr: '中文 (Simplified)', it: '中文 (Simplified)', tr: '中文 (Simplified)', ja: '中文 (簡体字)', ko: '中文 (간체)', id: '中文 (Simplified)', 'zh-CN': '中文 (简体)', 'zh-TW': '中文 (Simplified)' },
    langZhHant: { ru: '中文 (трад.)', en: '中文 (Traditional)', uk: '中文 (трад.)', es: '中文 (tradicional)', de: '中文 (traditionell)', pt: '中文 (tradicional)', pl: '中文 (tradycyjny)', cs: '中文 (tradiční)', fr: '中文 (Traditional)', it: '中文 (Traditional)', tr: '中文 (Traditional)', ja: '中文 (繁体字)', ko: '中文 (번체)', id: '中文 (Traditional)', 'zh-CN': '中文 (繁体)', 'zh-TW': '中文 (Traditional)' },
    webBubble: { ru: 'Перевести', en: 'Translate', uk: 'Перекласти', es: 'Traducir', de: 'Übersetzen', pt: 'Traduzir', pl: 'Przetłumacz', cs: 'Přeložit', fr: 'Traduire', it: 'Traduci', tr: 'Çevir', ja: '翻訳', ko: '번역', id: 'Terjemahkan', 'zh-CN': '翻译', 'zh-TW': '翻譯' },
    webSave: { ru: 'Сохранить', en: 'Save', uk: 'Зберегти', es: 'Guardar', de: 'Speichern', pt: 'Salvar', pl: 'Zapisz', cs: 'Uložit', fr: 'Enregistrer', it: 'Salva', tr: 'Kaydet', ja: '保存', ko: '저장', id: 'Simpan', 'zh-CN': '保存', 'zh-TW': '儲存' },
    webSaved: { ru: 'Сохранено', en: 'Saved', uk: 'Збережено', es: 'Guardado', de: 'Gespeichert', pt: 'Salvo', pl: 'Zapisano', cs: 'Uloženo', fr: 'Enregistré', it: 'Salvata', tr: 'Kaydedildi', ja: '保存済み', ko: '저장됨', id: 'Tersimpan', 'zh-CN': '已保存', 'zh-TW': '已儲存' },
    webListenSrc: { ru: 'Прослушать оригинал', en: 'Listen to the original', uk: 'Прослухати оригінал', es: 'Escuchar el original', de: 'Original anhören', pt: 'Ouvir o original', pl: 'Odsłuchaj oryginał', cs: 'Poslechnout originál', fr: 'Écouter l\'original', it: 'Ascolta l\'originale', tr: 'Orijinali dinle', ja: '原文を聞く', ko: '원문 듣기', id: 'Dengarkan teks asli', 'zh-CN': '朗读原文', 'zh-TW': '聆聽原文' },
    webListenDst: { ru: 'Прослушать перевод', en: 'Listen to the translation', uk: 'Прослухати переклад', es: 'Escuchar la traducción', de: 'Übersetzung anhören', pt: 'Ouvir a tradução', pl: 'Odsłuchaj tłumaczenie', cs: 'Poslechnout překlad', fr: 'Écouter la traduction', it: 'Ascolta la traduzione', tr: 'Çeviriyi dinle', ja: '訳文を聞く', ko: '번역 듣기', id: 'Dengarkan terjemahan', 'zh-CN': '朗读译文', 'zh-TW': '聆聽譯文' },
    webStop: { ru: 'Стоп', en: 'Stop', uk: 'Стоп', es: 'Parar', de: 'Stopp', pt: 'Parar', pl: 'Stop', cs: 'Stop', fr: 'Arrêter', it: 'Stop', tr: 'Durdur', ja: '停止', ko: '중지', id: 'Berhenti', 'zh-CN': '停止', 'zh-TW': '停止' },
    webCopy: { ru: 'Копировать', en: 'Copy', uk: 'Копіювати', es: 'Copiar', de: 'Kopieren', pt: 'Copiar', pl: 'Kopiuj', cs: 'Kopírovat', fr: 'Copier', it: 'Copia', tr: 'Kopyala', ja: 'コピー', ko: '복사', id: 'Salin', 'zh-CN': '复制', 'zh-TW': '複製' },
    webCopied: { ru: 'Скопировано', en: 'Copied', uk: 'Скопійовано', es: 'Copiado', de: 'Kopiert', pt: 'Copiado', pl: 'Skopiowano', cs: 'Zkopírováno', fr: 'Copié', it: 'Copiato', tr: 'Kopyalandı', ja: 'コピーしました', ko: '복사됨', id: 'Disalin', 'zh-CN': '已复制', 'zh-TW': '已複製' },
    webCopyFail: { ru: 'Не удалось скопировать', en: 'Could not copy', uk: 'Не вдалося скопіювати', es: 'No se pudo copiar', de: 'Kopieren fehlgeschlagen', pt: 'Não foi possível copiar', pl: 'Nie udało się skopiować', cs: 'Kopírování se nezdařilo', fr: 'Copie impossible', it: 'Impossibile copiare', tr: 'Kopyalanamadı', ja: 'コピーできませんでした', ko: '복사하지 못했습니다', id: 'Tidak bisa menyalin', 'zh-CN': '无法复制', 'zh-TW': '無法複製' },
    webSrcLang: { ru: 'Язык оригинала', en: 'Source language', uk: 'Мова оригіналу', es: 'Idioma de origen', de: 'Ausgangssprache', pt: 'Idioma de origem', pl: 'Język oryginału', cs: 'Jazyk originálu', fr: 'Langue source', it: 'Lingua di origine', tr: 'Kaynak dil', ja: '翻訳元の言語', ko: '원본 언어', id: 'Bahasa sumber', 'zh-CN': '源语言', 'zh-TW': '來源語言' },
    webDstLang: { ru: 'Язык перевода', en: 'Target language', uk: 'Мова перекладу', es: 'Idioma de destino', de: 'Zielsprache', pt: 'Idioma de destino', pl: 'Język tłumaczenia', cs: 'Cílový jazyk', fr: 'Langue cible', it: 'Lingua di destinazione', tr: 'Hedef dil', ja: '翻訳先の言語', ko: '번역 언어', id: 'Bahasa tujuan', 'zh-CN': '目标语言', 'zh-TW': '目標語言' },
    webDetect: { ru: 'Определить язык', en: 'Detect language', uk: 'Визначити мову', es: 'Detectar idioma', de: 'Sprache erkennen', pt: 'Detectar idioma', pl: 'Wykryj język', cs: 'Rozpoznat jazyk', fr: 'Détecter la langue', it: 'Rileva lingua', tr: 'Dili algıla', ja: '言語を検出', ko: '언어 감지', id: 'Deteksi bahasa', 'zh-CN': '检测语言', 'zh-TW': '偵測語言' },
    webDetected: { ru: '{lang} (определён)', en: '{lang} (detected)', uk: '{lang} (визначено)', es: '{lang} (detectado)', de: '{lang} (erkannt)', pt: '{lang} (detectado)', pl: '{lang} (wykryty)', cs: '{lang} (rozpoznáno)', fr: '{lang} (détecté)', it: '{lang} (rilevata)', tr: '{lang} (algılandı)', ja: '{lang} (検出)', ko: '{lang} (감지됨)', id: '{lang} (terdeteksi)', 'zh-CN': '{lang}(已检测)', 'zh-TW': '{lang}（偵測結果）' },
    webSearch: { ru: 'Найти язык', en: 'Search languages', uk: 'Знайти мову', es: 'Buscar idioma', de: 'Sprache suchen', pt: 'Buscar idioma', pl: 'Szukaj języka', cs: 'Hledat jazyk', fr: 'Rechercher une langue', it: 'Cerca lingue', tr: 'Dil ara', ja: '言語を検索', ko: '언어 검색', id: 'Cari bahasa', 'zh-CN': '搜索语言', 'zh-TW': '搜尋語言' },
    webRecent: { ru: 'Недавние', en: 'Recent', uk: 'Нещодавні', es: 'Recientes', de: 'Zuletzt', pt: 'Recentes', pl: 'Ostatnie', cs: 'Nedávné', fr: 'Récentes', it: 'Recenti', tr: 'Son kullanılanlar', ja: '最近使用', ko: '최근', id: 'Terbaru', 'zh-CN': '最近使用', 'zh-TW': '最近使用' },
    webAllLangs: { ru: 'Все языки', en: 'All languages', uk: 'Усі мови', es: 'Todos los idiomas', de: 'Alle Sprachen', pt: 'Todos os idiomas', pl: 'Wszystkie języki', cs: 'Všechny jazyky', fr: 'Toutes les langues', it: 'Tutte le lingue', tr: 'Tüm diller', ja: 'すべての言語', ko: '모든 언어', id: 'Semua bahasa', 'zh-CN': '所有语言', 'zh-TW': '所有語言' },
    webNoMatch: { ru: 'Такого языка нет', en: 'No such language', uk: 'Такої мови немає', es: 'No existe ese idioma', de: 'Keine solche Sprache', pt: 'Idioma não encontrado', pl: 'Nie ma takiego języka', cs: 'Takový jazyk není', fr: 'Langue introuvable', it: 'Nessuna lingua trovata', tr: 'Böyle bir dil yok', ja: '該当する言語がありません', ko: '해당 언어가 없습니다', id: 'Bahasa tidak ditemukan', 'zh-CN': '没有这种语言', 'zh-TW': '沒有此語言' },
    webSameLang: { ru: 'Текст уже {lang} - выбери язык перевода', en: 'The text is already {lang} - pick a target language', uk: 'Текст уже {lang} - обери мову перекладу', es: 'El texto ya está en {lang} - elige un idioma de destino', de: 'Der Text ist schon auf {lang} - wähl eine Zielsprache', pt: 'O texto já está em {lang} - escolha um idioma de destino', pl: 'Tekst jest już w tym języku ({lang}) - wybierz język tłumaczenia', cs: 'Text už je v tomto jazyce ({lang}) - vyber cílový jazyk', fr: 'Le texte est déjà en {lang} - choisissez une langue cible', it: 'Il testo è già in {lang} - scegli una lingua di destinazione', tr: 'Metin zaten {lang} - bir hedef dil seçin', ja: 'テキストはすでに{lang}です - 翻訳先の言語を選んでください', ko: '텍스트가 이미 {lang}입니다 - 번역 언어를 선택하세요', id: 'Teks sudah dalam bahasa {lang} - pilih bahasa tujuan', 'zh-CN': '文本已是{lang} - 请选择目标语言', 'zh-TW': '文字已經是{lang} - 請選擇目標語言' },
    webTooLong: { ru: 'Слишком длинно - выдели до 300 знаков', en: 'Too long - select up to 300 characters', uk: 'Задовго - виділи до 300 символів', es: 'Demasiado largo - selecciona hasta 300 caracteres', de: 'Zu lang - markiere höchstens 300 Zeichen', pt: 'Longo demais - selecione até 300 caracteres', pl: 'Za długie - zaznacz do 300 znaków', cs: 'Moc dlouhé - označ nejvýš 300 znaků', fr: 'Trop long - sélectionnez 300 caractères au plus', it: 'Troppo lungo - seleziona al massimo 300 caratteri', tr: 'Çok uzun - en fazla 300 karakter seçin', ja: '長すぎます - 300文字以内で選択してください', ko: '너무 깁니다 - 300자까지 선택하세요', id: 'Terlalu panjang - pilih paling banyak 300 karakter', 'zh-CN': '太长了 - 请选择不超过 300 个字符', 'zh-TW': '太長了 - 請選取不超過 300 個字元' },
    webPackMissing: { ru: 'Языковой пакет для этой пары ещё не скачан', en: 'The language pack for this pair is not downloaded yet', uk: 'Мовний пакет для цієї пари ще не завантажено', es: 'El paquete de idioma para este par aún no está descargado', de: 'Das Sprachpaket für dieses Paar ist noch nicht heruntergeladen', pt: 'O pacote de idioma para este par ainda não foi baixado', pl: 'Pakiet językowy dla tej pary nie jest jeszcze pobrany', cs: 'Jazykový balíček pro tento pár ještě není stažený', fr: 'Le pack de langue pour cette paire n’est pas encore téléchargé', it: 'Il pacchetto lingua per questa coppia non è ancora scaricato', tr: 'Bu çift için dil paketi henüz indirilmedi', ja: 'この言語ペアの言語パックが未ダウンロードです', ko: '이 언어쌍의 언어 팩이 아직 다운로드되지 않았습니다', id: 'Paket bahasa untuk pasangan ini belum diunduh', 'zh-CN': '该语言对的语言包尚未下载', 'zh-TW': '尚未下載此語言組合的語言包' },
    webGet: { ru: 'Скачать', en: 'Download', uk: 'Завантажити', es: 'Descargar', de: 'Herunterladen', pt: 'Baixar', pl: 'Pobierz', cs: 'Stáhnout', fr: 'Télécharger', it: 'Scarica', tr: 'İndir', ja: 'ダウンロード', ko: '다운로드', id: 'Unduh', 'zh-CN': '下载', 'zh-TW': '下載' },
    webDownloadStart: { ru: 'Скачиваю языковой пакет...', en: 'Downloading the language pack...', uk: 'Завантажую мовний пакет...', es: 'Descargando el paquete de idioma...', de: 'Sprachpaket wird geladen...', pt: 'Baixando o pacote de idioma...', pl: 'Pobieram pakiet językowy...', cs: 'Stahuji jazykový balíček...', fr: 'Téléchargement du pack de langue...', it: 'Download del pacchetto lingua...', tr: 'Dil paketi indiriliyor...', ja: '言語パックをダウンロード中...', ko: '언어 팩 다운로드 중...', id: 'Mengunduh paket bahasa...', 'zh-CN': '正在下载语言包...', 'zh-TW': '正在下載語言包...' },
    webDownloading: { ru: 'Скачиваю языковой пакет... {n} %', en: 'Downloading the language pack... {n} %', uk: 'Завантажую мовний пакет... {n} %', es: 'Descargando el paquete de idioma... {n} %', de: 'Sprachpaket wird geladen... {n} %', pt: 'Baixando o pacote de idioma... {n} %', pl: 'Pobieram pakiet językowy... {n} %', cs: 'Stahuji jazykový balíček... {n} %', fr: 'Téléchargement du pack de langue... {n} %', it: 'Download del pacchetto lingua... {n} %', tr: 'Dil paketi indiriliyor... %{n}', ja: '言語パックをダウンロード中... {n} %', ko: '언어 팩 다운로드 중... {n} %', id: 'Mengunduh paket bahasa... {n} %', 'zh-CN': '正在下载语言包... {n}%', 'zh-TW': '正在下載語言包... {n}%' },
    // 1.20: bilingual page translation (context menu item).
    pageNeedPack: { ru: 'Перевод страницы: нужен языковой пакет Chrome', en: 'Page translation needs a Chrome language pack', uk: 'Переклад сторінки: потрібен мовний пакет Chrome', es: 'Traducir la página requiere un paquete de idioma de Chrome', de: 'Für die Seitenübersetzung fehlt ein Chrome-Sprachpaket', pt: 'Traduzir a página requer um pacote de idioma do Chrome', pl: 'Tłumaczenie strony wymaga pakietu językowego Chrome', cs: 'Překlad stránky potřebuje jazykový balíček Chromu', fr: 'La traduction de page nécessite un pack de langue Chrome', it: 'La traduzione della pagina richiede un pacchetto lingua di Chrome', tr: 'Sayfa çevirisi için bir Chrome dil paketi gerekir', ja: 'ページの翻訳には Chrome の言語パックが必要です', ko: '페이지 번역에는 Chrome 언어 팩이 필요합니다', id: 'Terjemahan halaman butuh paket bahasa Chrome', 'zh-CN': '网页翻译需要 Chrome 语言包', 'zh-TW': '網頁翻譯需要 Chrome 語言包' },
    pageLimit: { ru: 'Страница очень большая: переведена её часть', en: 'The page is very long: only part of it is translated', uk: 'Сторінка дуже велика: перекладено її частину', es: 'La página es muy larga: solo se traduce una parte', de: 'Die Seite ist sehr lang: nur ein Teil wird übersetzt', pt: 'A página é muito longa: só uma parte é traduzida', pl: 'Strona jest bardzo długa: przetłumaczono tylko część', cs: 'Stránka je velmi dlouhá: přeložena je jen část', fr: 'La page est très longue : seule une partie est traduite', it: 'La pagina è molto lunga: ne viene tradotta solo una parte', tr: 'Sayfa çok uzun: yalnızca bir kısmı çevriliyor', ja: 'ページが非常に長いため、一部のみ翻訳しました', ko: '페이지가 매우 길어 일부만 번역됩니다', id: 'Halaman sangat panjang: hanya sebagian yang diterjemahkan', 'zh-CN': '页面过长:仅翻译了一部分', 'zh-TW': '頁面太長：只翻譯部分內容' },
    pageNothing: { ru: 'Переводить нечего: текст уже на языке перевода', en: 'Nothing to translate: the text is already in your language', uk: 'Перекладати нічого: текст уже мовою перекладу', es: 'Nada que traducir: el texto ya está en tu idioma', de: 'Nichts zu übersetzen: der Text ist schon in deiner Sprache', pt: 'Nada para traduzir: o texto já está no seu idioma', pl: 'Nie ma czego tłumaczyć: tekst jest już w twoim języku', cs: 'Není co překládat: text už je ve tvém jazyce', fr: 'Rien à traduire : le texte est déjà dans votre langue', it: 'Niente da tradurre: il testo è già nella tua lingua', tr: 'Çevrilecek bir şey yok: metin zaten sizin dilinizde', ja: '翻訳するものがありません: テキストはすでにお使いの言語です', ko: '번역할 내용이 없습니다: 텍스트가 이미 사용 중인 언어입니다', id: 'Tidak ada yang diterjemahkan: teks sudah dalam bahasamu', 'zh-CN': '无需翻译:文本已是你的语言', 'zh-TW': '沒有需要翻譯的內容：文字已是你的語言' },
    pageUndo: { ru: 'Убрать перевод', en: 'Remove translation', uk: 'Прибрати переклад', es: 'Quitar traducción', de: 'Übersetzung entfernen', pt: 'Remover tradução', pl: 'Usuń tłumaczenie', cs: 'Odebrat překlad', fr: 'Annuler la traduction', it: 'Rimuovi traduzione', tr: 'Çeviriyi kaldır', ja: '翻訳を元に戻す', ko: '번역 제거', id: 'Hapus terjemahan', 'zh-CN': '移除翻译', 'zh-TW': '移除翻譯' },
    webNoVoice: { ru: 'Для этого языка на компьютере нет голоса', en: 'This computer has no voice for this language', uk: 'Для цієї мови на комп’ютері немає голосу', es: 'Este ordenador no tiene voz para este idioma', de: 'Dieser Computer hat keine Stimme für diese Sprache', pt: 'Este computador não tem voz para este idioma', pl: 'Na tym komputerze nie ma głosu dla tego języka', cs: 'Pro tento jazyk nemá počítač žádný hlas', fr: 'Cet ordinateur n’a pas de voix pour cette langue', it: 'Questo computer non ha una voce per questa lingua', tr: 'Bu bilgisayarda bu dil için ses yok', ja: 'このパソコンにはこの言語の音声がありません', ko: '이 컴퓨터에는 이 언어의 음성이 없습니다', id: 'Komputer ini tidak punya suara untuk bahasa ini', 'zh-CN': '此电脑没有该语言的语音', 'zh-TW': '這台電腦沒有此語言的語音' }
  };

  function T(key) {
    var entry = STRINGS[key];
    var text = entry ? (entry[LANG] || entry.en) : key;
    return KEYMAP && KEYMAP.isEdge ? KEYMAP.edgeText(text, LANG) : text;
  }

  // "11 left" in English and the number-first order in Russian differ, so the number
  // is put inside the string, not glued on outside.
  function TN(key, n) {
    return T(key).replace('{n}', n);
  }

  /* ======================= hotkeys ======================= */

  // The action table and combo parsing live in keymap.js, which is loaded into the same
  // isolated world before this file. The user's key map is in chrome.storage.sync
  // and moves between their computers; until it is read - the defaults.
  var KEYMAP = (typeof SubtitleKeymap !== 'undefined') ? SubtitleKeymap : null;
  var hotkeys = KEYMAP ? KEYMAP.defaults() : {};

  function loadHotkeys(stored) {
    if (KEYMAP) hotkeys = KEYMAP.resolve(stored);
  }

  // "Alt+E" or '' - the action has no key.
  function hk(id) {
    return KEYMAP ? KEYMAP.label(hotkeys[id]) : '';
  }

  // A string with {key}: without a key that part of the hint is not shown at all.
  function TK(key, id) {
    var label = hk(id);
    return label ? T(key).replace('{key}', label) : '';
  }

  // Only the worker knows whether Edge has AI explanations: ask once, at
  // the first hint about keys - in the ⚙ panel or in the tooltip. null - no answer yet.
  // In Chrome it is always true, no messages.
  var edgeAi = null;
  var edgeAiAsked = false;
  function aiOffered() {
    if (!KEYMAP || !KEYMAP.isEdge) return true;
    if (!edgeAiAsked) {
      edgeAiAsked = true;
      sendBg({ kind: 'sub-status', target: settings.targetLanguage }).then(function (st) {
        edgeAi = !!st && st.model !== 'unsupported';
        // The panel was built before the answer - add the explanation key to its hint.
        for (var i = 0; i < controllers.length; i++) controllers[i].syncPanel();
      }, function () { edgeAiAsked = false; });
    }
    return edgeAi;
  }

  // "Alt+A - line, Alt+Z - undo, …" - assigned keys only.
  function hotkeyLegend() {
    var order = ['saveLine', 'undo', 'mode', 'replay', 'prevLine', 'nextLine', 'pause',
      'saveWord', 'explain', 'speak'];
    // Ad skip exists only on YouTube - and only there in the hint.
    if (adYouTubeHost(location.hostname)) order.push('adSkip');
    var parts = [];
    for (var i = 0; i < order.length; i++) {
      if (order[i] === 'explain' && !aiOffered()) continue;
      var label = hk(order[i]);
      if (label) parts.push(label + ' - ' + T('hkShort_' + order[i]));
    }
    return parts.join(', ');
  }

  function joinDot(parts) {
    var out = [];
    for (var i = 0; i < parts.length; i++) if (parts[i]) out.push(parts[i]);
    return out.join(' · ');
  }

  /* ============== bridge to the service worker (translation, explanations) ============== */

  // After the extension is reloaded/updated, content scripts in open tabs
  // lose the connection to it for good ("Extension context invalidated") - only F5 helps.
  // Turn Chrome's cryptic string into a human message.
  var deeplNotified = false;

  function notifyDeeplOnce(err) {
    if (deeplNotified) return;
    var text = String((err && err.message) || err);
    if (text.indexOf('DeepL') === -1) return;
    deeplNotified = true;
    var host = activeController();
    if (!host) return;
    if (text.indexOf('456') !== -1) host.toastMessage(T('deeplQuota'), 8000);
    else if (text.indexOf('403') !== -1 || text.indexOf('401') !== -1) host.toastMessage(T('deeplBadKey'), 8000);
    else host.toastMessage(T('deeplDown'), 8000);
  }

  function friendlyBgError(message) {
    var text = String(message || 'background error');
    if (/context invalidated/i.test(text)) {
      var dead = new Error(T('errReload'));
      dead.code = 'context-dead';   // do not pass this off as "pair not supported"
      return dead;
    }
    if (text === 'no-prompt-api') return said(T(KEYMAP && KEYMAP.isEdge ? 'errNoPromptEdge' : 'errNoPrompt'));
    if (text === 'model-unavailable') return said(T('errNoModel'));
    if (/^timeout: translator create/.test(text)) return said(T('errCreateTimeout'), 'create-timeout');
    if (/^timeout: (?:model|explain)/.test(text)) return said(T('errAi'));   // the AI is silent, not the translator
    if (/^timeout: /.test(text)) return said(T('errTimeout'));
    return new Error(text);
  }

  // An error with our own text: with a code the text can be shown as is. Without a code, message
  // holds the words of Chrome (or of the network), and those go to the console only, never to the screen.
  function said(text, code) {
    var err = new Error(text);
    err.code = code || 'said';
    return err;
  }

  // If the service worker is killed halfway, the sendMessage callback may never arrive,
  // and the tooltip would stay on "…" forever. Keep our own limit: a model download
  // takes minutes, everything else must fit in seconds.
  // The first sub-detect downloads the language detector model - that is not seconds.
  // sub-explain - as long as the worker waits: check 15 s, AI download 300 s, answer 60 s.
  // sub-create - no limit here: getInstance keeps its own, counted from the last download progress.
  var BG_TIMEOUT = { 'sub-create': 0, 'sub-explain': 385000, 'sub-detect': 130000 };
  var BG_TIMEOUT_DEFAULT = 30000;

  function sendBg(message) {
    return new Promise(function (resolve, reject) {
      var done = false;
      var cap = BG_TIMEOUT[message && message.kind];
      if (cap === undefined) cap = BG_TIMEOUT_DEFAULT;
      var timer = cap && setTimeout(function () {
        if (done) return;
        done = true;
        reject(said(T(message && message.kind === 'sub-explain' ? 'errAi' : 'errTimeout')));
      }, cap);

      function finish(fn, arg) {
        if (done) return;
        done = true;
        clearTimeout(timer);
        fn(arg);
      }

      try {
        chrome.runtime.sendMessage(message, function (response) {
          if (chrome.runtime.lastError) { finish(reject, friendlyBgError(chrome.runtime.lastError.message)); return; }
          if (!response || response.ok !== true) { finish(reject, friendlyBgError(response && response.error)); return; }
          finish(resolve, response.value);
        });
      } catch (e) { finish(reject, friendlyBgError(e && e.message)); }
    });
  }

  /* ======================= 0. config + storage ======================= */

  // The default target language is the user's UI language. A hard-coded 'ru' meant
  // that after install a German user got translations into Russian, and "Reset settings"
  // silently sent them back there.
  var DEFAULT_TARGETS = ['en', 'ru', 'uk', 'pl', 'cs', 'sk', 'sl', 'hr', 'bg', 'ro', 'hu', 'el', 'de', 'nl', 'da', 'no', 'sv', 'fi', 'lt', 'es', 'pt', 'fr', 'it', 'tr', 'ar', 'he', 'hi', 'bn', 'mr', 'ta', 'te', 'kn', 'th', 'vi', 'id', 'ja', 'ko', 'zh', 'zh-Hant'];

  // Traditional Chinese by the language tag - the same rule as in ui-lang.js: Hant, TW,
  // HK or MO; Hans beats the region (zh-Hans-HK). A bare zh does not tell the script.
  function isHant(lang) {
    var raw = String(lang || '').trim().toLowerCase();
    if (!/^zh[-_]/.test(raw) || /[-_]hans(?:[-_]|$)/.test(raw)) return false;
    return /[-_](hant|tw|hk|mo)(?:[-_]|$)/.test(raw);
  }

  // Old and Norwegian tags -> a code from our list (the same table is in ui-lang.js and background.js).
  var TAG_ALIAS = { iw: 'he', 'in': 'id', nb: 'no', nn: 'no' };

  // Browser language tag -> target language; null - not in the list.
  function targetOf(lang) {
    if (isHant(lang)) return 'zh-Hant';
    var raw = String(lang || '').toLowerCase().split(/[-_]/)[0];
    raw = TAG_ALIAS[raw] || raw;
    return DEFAULT_TARGETS.indexOf(raw) === -1 ? null : raw;
  }

  function defaultTargetLanguage() {
    var raw = '';
    try {
      if (typeof chrome !== 'undefined' && chrome.i18n && chrome.i18n.getUILanguage) {
        raw = chrome.i18n.getUILanguage();
      }
    } catch (e) { /* test stand without chrome */ }
    if (!raw) { try { raw = navigator.language || ''; } catch (e2) { raw = ''; } }
    return targetOf(raw) || 'en';
  }

  // Target language for "Reset settings" - the same as for a new install (installTarget
  // in background.js): with an English UI, the first non-English browser language.
  // It does not belong in defaultTargetLanguage(): there the rule would also change the language for those
  // who only updated.
  function freshTargetLanguage(cb) {
    var own = defaultTargetLanguage();
    function pick(langs) {
      for (var i = 0; langs && i < langs.length; i++) {
        var t = targetOf(langs[i]);
        if (t && t !== 'en') { cb(t); return; }
      }
      cb(own);
    }
    var ask = null;
    try {
      if (typeof chrome !== 'undefined' && chrome.i18n && chrome.i18n.getAcceptLanguages && /^en(?:[-_]|$)/i.test(chrome.i18n.getUILanguage())) ask = chrome.i18n.getAcceptLanguages;
    } catch (e) { ask = null; }
    if (own !== 'en' || !ask) { cb(own); return; }
    try { ask.call(chrome.i18n, pick); } catch (e2) { cb(own); }
  }

  var CONFIG = {
    targetLanguage: defaultTargetLanguage(),
    fallbackSourceLanguage: 'en',
    minVideoWidth: 180,
    minVideoHeight: 100,
    cacheLimit: 3000,
    layoutPollMs: 400,
    tipHideDelayMs: 90,
    freezeCapMs: 15000,
    keyFreezeMs: 4500,
    settingsSaveDelayMs: 400,   // the slider does not write to storage on every pixel
    maxTranslateChars: 600,     // cap per line: the page must not pour out kilometres of text
    scanMs: 3000,               // how often to look for <video> while there is no overlay
    scanIdleMs: 20000,          // the overlay exists - walking the whole DOM is only a safety net
    seenKnownAt: 8,             // this many encounters in subtitles and the word is no longer new
    seenMinTokens: 2000,        // while less has been watched, do not trust our own data for the language
    seenLimit: 4000,            // cap of the watched-words dictionary, beyond it cut by frequency
    seenFlushMs: 20000,         // counters accumulate in memory and are written in batches
    errorRepeatMs: 30000,       // the same error toast at most once per 30 s           // Alt+A without a mouse: the line holds while the phrase tooltip is visible
    detectMinChars: 24,          // on a couple of words the detector guesses rather than detects
    detectConfidence: 0.7,       // below this confidence the language counts as unknown
    detectGiveUpChars: 400,      // this much text did not help - the language cannot be detected
    detectWindowChars: 600,      // detect on the fresh tail, not on the whole video
    detectRecheckChars: 300,     // this much new text and the language is re-checked
    detectWaitMs: 2500,          // translation does not wait longer than this for the detector's answer
    controlsZoneWidth: 0.34,     // share of the frame width on the right where the buttons show
    controlsZoneHeight: 0.28,    // share of the frame height from the top
    controlsZoneMinPx: 130,
    replayPrevThresholdS: 2,     // Alt+R in the first N seconds of a line goes to the previous one
    shadowWalkCap: 6000,         // node cap when searching for video in shadow trees
    domWritesCap: 50,            // how many times between two polls we hide a node that the page turns back on
    shadowSubtitleCap: 2500,     // node cap when searching for subtitles in the player's shadow trees
    shadowPlayerTtlMs: 2000,     // how long the answer "is there a BBC player on the page" lives
    domProbeCap: 1500,           // cap of subtitle node candidates per pass
    rareDelayMs: 500,            // a line shorter than half a second is not translated for rare-word captions
    rareMaxPerLine: 4,           // more captions over one line is a mess, not help
    rareGlossMaxChars: 28,       // a long translation over a word is cut
    rareMetLimit: 1500,          // cap of the log of rare words met
    webMaxChars: 300             // translation on sites: anything longer is a paragraph, not a word or a phrase
  };

  var MODES = ['hover', 'dual', 'off'];
  var MODE_LABEL = { hover: 'HOVER', dual: 'DUAL', off: 'OFF' };


  var LOG = '[SubTr]';

  // The overlay read reduced motion only from CSS. A repeated toast is drawn from JS and
  // would override the .toast rule of the reduce block, where the shift is removed for good - so
  // the setting has to be asked here too. The query is created once: toastMessage
  // is called from a couple of dozen places.
  var motionQuery = null;
  function reduceMotion() {
    try {
      if (!motionQuery) motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
      return motionQuery.matches;
    } catch (e) { return false; }
  }

  // The host without www and all its parent domains: after turning off twitch.tv the user expects
  // that www.twitch.tv and m.twitch.tv are off too.
  function siteHosts() {
    var host = '';
    try { host = String(location.hostname || '').toLowerCase(); } catch (e) { return []; }
    if (!host) return [];
    if (host.indexOf('www.') === 0) host = host.slice(4);
    var out = [host];
    var parts = host.split('.');
    while (parts.length > 2) { parts.shift(); out.push(parts.join('.')); }
    return out;
  }

  function siteKey() {
    var hosts = siteHosts();
    return hosts.length ? hosts[0] : '';
  }

  // A site turned off means "the script sleeps": no video search, no observers,
  // no timers. A half-way "just do not show" would not remove the slowdown
  // the switch exists for.
  function siteDisabled() {
    var map = store.get('sites', null);
    if (!map) return false;
    var hosts = siteHosts();
    for (var i = 0; i < hosts.length; i++) {
      if (map[hosts[i]]) return true;
    }
    return false;
  }

  // Settings remembered separately for each domain.
  var SITE_KEYS = ['sourceLanguage', 'bottomPct'];
  // Of those - the ones that never go into the shared settings (see the site1_core header).
  var SITE_ONLY_KEYS = ['sourceLanguage'];

  // The shared value of a key that a site currently overrides: settings has already lost it,
  // and it is the shared one that must be written to storage.
  var siteBase = {};

  function siteOverrides() {
    var map = store.get('siteSettings', null);
    if (!map) return null;
    var hosts = siteHosts();
    for (var i = 0; i < hosts.length; i++) {
      if (map[hosts[i]]) return map[hosts[i]];
    }
    return null;
  }

  function applySiteOverrides() {
    siteBase = {};
    for (var j = 0; j < SITE_ONLY_KEYS.length; j++) {
      siteBase[SITE_ONLY_KEYS[j]] = settings[SITE_ONLY_KEYS[j]];
    }
    var own = siteOverrides();
    if (!own) return;
    for (var i = 0; i < SITE_KEYS.length; i++) {
      var key = SITE_KEYS[i];
      if (typeof own[key] !== 'undefined') settings[key] = own[key];
    }
  }

  function rememberForSite(key, value) {
    var host = siteKey();
    if (!host) return;
    var map = store.get('siteSettings', null) || {};
    var own = map[host] || {};
    // Going back to the default value is not an exception but its removal.
    if (value === SETTINGS_DEFAULTS[key]) delete own[key];
    else own[key] = value;

    var empty = true;
    for (var k in own) {
      if (Object.prototype.hasOwnProperty.call(own, k)) { empty = false; break; }
    }
    if (empty) delete map[host]; else map[host] = own;
    store.set('siteSettings', map);
  }

  // "Forget site": remove the exception and go back to the shared settings.
  function forgetSite() {
    var map = store.get('siteSettings', null);
    if (map) {
      var hosts = siteHosts();
      for (var i = 0; i < hosts.length; i++) delete map[hosts[i]];
      store.set('siteSettings', map);
    }
    var saved = store.get('settings', null);
    for (var j = 0; j < SITE_KEYS.length; j++) {
      var key = SITE_KEYS[j];
      settings[key] = (saved && typeof saved[key] !== 'undefined')
        ? saved[key] : SETTINGS_DEFAULTS[key];
    }
    siteBase = {};
    for (var m = 0; m < SITE_ONLY_KEYS.length; m++) {
      siteBase[SITE_ONLY_KEYS[m]] = settings[SITE_ONLY_KEYS[m]];
    }
    pushSettings();
    for (var c = 0; c < controllers.length; c++) controllers[c].syncPanel();
  }

  // chrome.storage.local is a storage shared by all sites. It is read into a cache once
  // at start; changes from other tabs and the popup arrive through onChanged,
  // so tabs do not overwrite each other's words with stale copies.
  var store = (function () {
    var PREFIX = 'subtitle-translator:';
    var OWN_KEYS = ['subtitle-translator:words', 'subtitle-translator:settings',
      'subtitle-translator:mode', 'subtitle-translator:phraseCache',
      'subtitle-translator:seen', 'subtitle-translator:sites',
      'subtitle-translator:siteSettings', 'subtitle-translator:rareMet',
      'subtitle-translator:webSourceBySite', 'subtitle-translator:webLangRecent',
      'subtitle-translator:offHints'];
    var cache = {};
    var externalListeners = [];
    return {
      init: function (done) {
        try {
          chrome.storage.onChanged.addListener(function (changes, area) {
            // The key map is changed in the popup - it lives in sync, not in local.
            if (area === 'sync' && KEYMAP && changes[KEYMAP.STORAGE_KEY]) {
              loadHotkeys(changes[KEYMAP.STORAGE_KEY].newValue);
              for (var h = 0; h < externalListeners.length; h++) {
                try { externalListeners[h]('keymap'); } catch (e) { /* noop */ }
              }
              return;
            }
            if (area !== 'local') return;
            for (var k in changes) {
              if (!Object.prototype.hasOwnProperty.call(changes, k)) continue;
              cache[k] = changes[k].newValue;
              if (k.indexOf(PREFIX) === 0) {
                for (var i = 0; i < externalListeners.length; i++) {
                  try { externalListeners[i](k.slice(PREFIX.length)); } catch (e) { /* noop */ }
                }
              }
            }
          });
        } catch (e) { /* test stand without chrome */ }
        // Read only our own keys: get(null) pulled the whole storage into every
        // frame of every page, including the DeepL key, which the content script does not need.
        // Two reads, one start: keys from sync and everything else from local.
        var waiting = 2;
        function one() { if (--waiting === 0) done(); }
        try {
          chrome.storage.local.get(OWN_KEYS, function (items) {
            cache = items || {};
            one();
          });
        } catch (e) { cache = {}; one(); }
        try {
          if (!KEYMAP || !chrome.storage.sync) throw new Error('no sync');
          chrome.storage.sync.get([KEYMAP.STORAGE_KEY], function (items) {
            // Sync turned off or quota - silently stay on the defaults.
            if (!chrome.runtime.lastError && items) loadHotkeys(items[KEYMAP.STORAGE_KEY]);
            one();
          });
        } catch (e) { one(); }
      },
      onExternal: function (fn) { externalListeners.push(fn); },
      get: function (key, def) {
        var k = PREFIX + key;
        return Object.prototype.hasOwnProperty.call(cache, k) ? cache[k] : def;
      },
      // false - the write did not reach the disk: the extension context died after an
      // update, the data lives only until the tab is closed. Staying silent is not an option.
      set: function (key, value) {
        var k = PREFIX + key;
        cache[k] = value;
        try {
          var patch = {};
          patch[k] = value;
          // Without a callback, a quota overflow (10 MB) went unnoticed:
          // store.set reported success while nothing reached the disk.
          chrome.storage.local.set(patch, function () {
            if (chrome.runtime.lastError) notifyStorageFull(chrome.runtime.lastError.message);
          });
          return true;
        } catch (e) {
          notifyContextDead();
          return false;
        }
      }
    };
  })();

  // How many words were saved each day - the trainer page draws its chart from this.
  // Keep three months: nobody looks at the chart further back.
  function bumpAdded() {
    var key = 'subtitle-translator:stats';
    try {
      chrome.storage.local.get([key], function (items) {
        if (chrome.runtime.lastError) return;
        var stats = items[key] || {};
        var d = new Date();
        var day = d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) +
          '-' + ('0' + d.getDate()).slice(-2);
        if (!stats[day]) stats[day] = {};
        stats[day].added = (stats[day].added || 0) + 1;
        var days = Object.keys(stats).sort();
        while (days.length > 92) delete stats[days.shift()];
        var patch = {};
        patch[key] = stats;
        chrome.storage.local.set(patch);
      });
    } catch (e) { /* the extension context died - statistics are not critical */ }
  }

  var storageFullNotified = false;

  function notifyStorageFull(message) {
    if (storageFullNotified) return;
    storageFullNotified = true;
    console.warn(LOG, 'storage.set:', message);
    if (controllers && controllers.length) controllers[0].toastMessage(T('errStorage'), 9000);
  }

  var contextDeadNotified = false;

  function notifyContextDead() {
    if (contextDeadNotified) return;
    contextDeadNotified = true;
    console.warn(LOG, T('errReload'));
    // Delayed: the "Saved" toast from the click must not cover the warning.
    setTimeout(function () {
      if (controllers && controllers.length) controllers[0].toastMessage(T('errReload'), 9000);
    }, 1500);
  }

  /* ======================= 0b. saved words ======================= */

  // A click on a word puts it here together with an example sentence. In the userscript the storage was localStorage,
  // that is, separate for each site: @grant none gives no shared storage, and moving
  // into the Tampermonkey sandbox for it is risky - Translator may disappear there.
  var vocabulary = (function () {
    var items = [];
    var known = {};

    // Words and phrases are in one list, so the key is composite: the same
    // text saved by a click and by a drag is two different entries.
    function keyOf(entry) {
      var word = String((entry && entry.word) || '').toLowerCase();
      if (!word) return '';
      return (entry && entry.type === 'phrase' ? 'p|' : 'w|') + word;
    }

    // known holds the entry itself, not a flag: entry() and fill() are called on every
    // render for every saved word, and scanning the list there was wasteful.
    var phrasesCache = null;

    function rebuildKnown() {
      known = {};
      phrasesCache = null;
      for (var i = 0; i < items.length; i++) {
        var k = keyOf(items[i]);
        if (k) known[k] = items[i];
      }
    }
    rebuildKnown();

    // The last action on the list: Alt+Z undoes it. Only one is kept -
    // it is a safety net against an accidental click, not a history.
    var undoState = null;

    function keyFor(word, type) {
      return (type === 'phrase' ? 'p|' : 'w|') + String(word || '').toLowerCase();
    }

    function indexOfKey(key) {
      for (var i = 0; i < items.length; i++) {
        if (keyOf(items[i]) === key) return i;
      }
      return -1;
    }

    // The dictionary lives only in the extension storage. The backup copy in the site's localStorage
    // was removed: any site could read and replace it. If a write fails
    // (the extension context died after an update), the user sees a request to reload.
    function save() { store.set('words', items); }

    // Excel and Sheets treat a cell starting with = + - @ or a control character
    // as a formula. Neutralize it with an apostrophe: subtitle text came from someone else's page.
    function csvCell(value) {
      var text = String(value === null || value === undefined ? '' : value);
      if (/^[=+\-@\t\r]/.test(text)) text = "'" + text;
      return '"' + text.replace(/"/g, '""') + '"';
    }

    return {
      load: function () {
        items = store.get('words', []);
        if (!Object.prototype.toString.call(items).match(/Array/)) items = [];
        rebuildKnown();

        // One-time cleanup: old builds kept a copy of the dictionary in the site's localStorage.
        try { localStorage.removeItem('subtitle-translator:words-backup'); } catch (e) { /* noop */ }
      },

      count: function () { return items.length; },

      // "Words: N" was misleading: N included phrases. The panel needs an honest breakdown.
      countPhrases: function () {
        var n = 0;
        for (var i = 0; i < items.length; i++) if (items[i].type === 'phrase') n++;
        return n;
      },

      // Only single words are underlined in subtitles: a whole phrase does not mark a word.
      has: function (word) { return !!known['w|' + String(word || '').toLowerCase()]; },

      add: function (entry) {
        var key = keyOf(entry);
        if (!key || known[key]) return false;
        items.push(entry);
        known[key] = entry;
        phrasesCache = null;
        if (items.length > 5000) {
          var gone = items.shift();
          delete known[keyOf(gone)];    // otherwise has() lies about dropped entries
        }
        undoState = { kind: 'add', entry: entry, index: items.length - 1 };
        save();
        return true;
      },

      // A repeated click on a saved word (and a repeated drag over a phrase)
      // removes the entry; Alt+Z puts it back in its old place.
      remove: function (word, type) {
        var key = keyFor(word, type);
        var at = indexOfKey(key);
        if (at === -1) return null;
        var gone = items.splice(at, 1)[0];
        delete known[key];
        phrasesCache = null;
        undoState = { kind: 'remove', entry: gone, index: at };
        save();
        return gone;
      },

      undo: function () {
        if (!undoState) return null;
        var last = undoState;
        undoState = null;

        if (last.kind === 'clear') {
          items = last.entries.slice();
          rebuildKnown();
          save();
          return { kind: 'clear', count: items.length };
        }

        var key = keyOf(last.entry);
        if (!key) return null;

        if (last.kind === 'add') {
          var at = indexOfKey(key);
          if (at === -1) return null;
          items.splice(at, 1);
          delete known[key];
          phrasesCache = null;
          save();
          return { kind: 'add', entry: last.entry };
        }

        if (known[key]) return null;     // the entry was saved again in the meantime
        items.splice(Math.min(last.index, items.length), 0, last.entry);
        known[key] = last.entry;
        phrasesCache = null;
        save();
        return { kind: 'remove', entry: last.entry };
      },

      // Translation of a saved word - for the caption next to it.
      entry: function (word, type) {
        return known[keyFor(word, type)] || null;
      },

      hasPhrase: function (phrase) { return !!known['p|' + String(phrase || '').toLowerCase()]; },

      // Saved phrases - for captions in the line. Longest first: if one
      // phrase is inside another, the longer one covers the line.
      phrases: function () {
        if (phrasesCache) return phrasesCache;
        var out = [];
        for (var i = 0; i < items.length; i++) {
          if (items[i].type !== 'phrase' || !items[i].word) continue;
          out.push({ key: String(items[i].word).toLowerCase(), word: items[i].word,
            translation: items[i].translation || '' });
        }
        out.sort(function (a, b) { return b.key.length - a.key.length; });
        phrasesCache = out;
        return out;
      },

      // The translation arrives after the click - add it to the already saved entry.
      // Write to disk only if something really changed: every caption next to a saved word
      // used to call save() with the whole list.
      fill: function (word, type, patch) {
        var target = known[keyFor(word, type)];
        if (!target) return;
        var changed = false;
        for (var field in patch) {
          if (!Object.prototype.hasOwnProperty.call(patch, field)) continue;
          if (patch[field] && !target[field]) { target[field] = patch[field]; changed = true; }
        }
        if (!changed) return;
        if (target.type === 'phrase') phrasesCache = null;
        save();
      },

      // Clearing is reversible too: the whole list goes into undo.
      clear: function () {
        if (!items.length) return;
        undoState = { kind: 'clear', entries: items.slice() };
        items = [];
        known = {};
        phrasesCache = null;
        save();
      },

      csv: function () {
        var rows = [[T('csvWord'), T('csvTr'), T('csvSent'), T('csvSentTr'), T('csvSrc'), T('csvDate'), T('csvType')]
          .map(csvCell).join(',')];
        for (var i = 0; i < items.length; i++) {
          var it = items[i];
          rows.push([it.word, it.translation, it.sentence, it.sentenceTranslation,
            it.source, it.date, it.type || 'word'].map(csvCell).join(','));
        }
        return rows.join(NEWLINE);
      }
    };
  })();

  // File download from the userscript: Blob + a click on a temporary link.
  function downloadText(filename, text, mime) {
    try {
      var blob = new Blob([String.fromCharCode(0xFEFF) + text], { type: (mime || 'text/plain') + ';charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.style.display = 'none';
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 2000);
      return true;
    } catch (e) {
      console.warn(LOG, 'не удалось отдать файл:', e);
      return false;
    }
  }

  /* ======================= 1. translator-adapter ======================= */

  var translator = (function () {
    var local = (typeof self !== 'undefined' && 'Translator' in self) ? self.Translator : null;

    // The same Translator in the extension's service worker. Lines
    // and phrases (sub-phrase) have always been translated with it, and words with the frame's own translator.
    var bridge = null;
    if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
      bridge = {
        availability: function (opts) {
          return sendBg({ kind: 'sub-availability', src: opts.sourceLanguage, tgt: opts.targetLanguage });
        },
        // The pack downloads in the worker - the progress events are there, not here. While waiting for
        // sub-create, ask for progress every 700 ms and hand it to the same monitor
        // that listens to the frame translator (the card on a site, the plate on the video).
        // If Chrome sends no progress in the worker either - the answer is null, "…" stays.
        create: function (opts) {
          var listeners = [];
          if (typeof opts.monitor === 'function') {
            try {
              opts.monitor({ addEventListener: function (type, fn) { if (type === 'downloadprogress') listeners.push(fn); } });
            } catch (e) { /* a foreign monitor - just do not show progress */ }
          }
          var waiting = true;
          var last = null;
          var moved = Date.now();
          function poll() {
            // The refusal is on screen, but the download may come back to life - ask for as long again, not forever.
            if (!waiting || !listeners.length || Date.now() - moved > 2 * TIMEOUTS.create) return;
            sendBg({ kind: 'sub-progress', src: opts.sourceLanguage, tgt: opts.targetLanguage }).then(function (pct) {
              if (!waiting) return;
              if (typeof pct === 'number' && pct !== last) {
                last = pct;
                moved = Date.now();
                for (var i = 0; i < listeners.length; i++) {
                  try { listeners[i]({ loaded: pct / 100 }); } catch (e) { /* noop */ }
                }
              }
              setTimeout(poll, 700);
            }, function () { /* old worker or the bridge died - progress is not shown */ });
          }
          setTimeout(poll, 700);
          return sendBg({ kind: 'sub-create', src: opts.sourceLanguage, tgt: opts.targetLanguage }).then(function () {
            waiting = false;
            return {
              translate: function (text) {
                return sendBg({ kind: 'sub-translate', src: opts.sourceLanguage, tgt: opts.targetLanguage, text: text });
              }
            };
          }, function (err) { waiting = false; throw err; });
        }
      };
    }

    // Two paths for translating a word: the translator in the frame and the same one in the service worker.
    // In 1.13 a word went only the first way and a line only the second, and on a failure in the frame
    // the word failed with "Language pair not supported" or "Other generic failures
    // occurred." while the line next to it was translated.
    // Now a word first tries its own path, on a refusal a fresh instance, then
    // the line's path; and only after that it shows an error.
    var ENGINES = [];
    if (local) ENGINES.push({ name: 'local', api: local });
    if (bridge) ENGINES.push({ name: 'bridge', api: bridge });

    var instances = {};          // "local|en|ru" -> Promise<Translator>
    var cache = new Map();       // "en|ru|text" -> translation
    var listeners = [];
    var lateListeners = [];
    // create - this long without a single progress event, not the whole download: a slow network is not a refusal.
    var TIMEOUTS = { availability: 8000, create: 300000, translate: 25000 };

    var phraseStore = {};
    var phraseStoreTimer = null;

    function persistPhrase(key, value) {
      phraseStore[key] = value;
      var keys = Object.keys(phraseStore);
      if (keys.length > 600) delete phraseStore[keys[0]];
      if (phraseStoreTimer) clearTimeout(phraseStoreTimer);
      phraseStoreTimer = setTimeout(function () { store.set('phraseCache', phraseStore); }, 1500);
    }
    // The cooldown after a refusal is per path and pair: one failure in the frame used to
    // mute word translation entirely for a minute, on all pairs and paths.
    var FAILURE_COOLDOWN_MS = 60000;
    var cooldown = {};           // "local|en|ru" -> { err, until }
    var pairOk = {};             // "en|ru" -> this pair has already been translated on this page
    var preferred = {};          // "en|ru" -> the path that worked after the first one refused
    var refused = {};            // "en|ru" -> create() refused after a gesture: no point in sending the user to ⚙ again
    var waits = {};              // "local|en|ru" -> since when we have been waiting for an answer
    var state = {
      supported: ENGINES.length > 0,
      availability: ENGINES.length ? 'unknown' : 'unsupported',
      downloadPercent: null,
      progressAt: 0,
      error: null
    };

    function emit() {
      for (var i = 0; i < listeners.length; i++) {
        try { listeners[i](state); } catch (e) { /* noop */ }
      }
    }

    // The target language lives in the settings; settings is declared further down the file, but
    // it is initialized by the first translation. An explicit language of the call
    // (the translation card on sites) wins: the subtitles stay on their own one meanwhile.
    function targetLang(explicit) {
      if (explicit) return explicit;
      try {
        if (settings && settings.targetLanguage) return settings.targetLanguage;
      } catch (e) { /* not up yet */ }
      return CONFIG.targetLanguage;
    }

    function normLang(lang) {
      if (!lang) return null;
      return String(lang).trim().toLowerCase().split(/[-_]/)[0] || null;
    }

    // Language of the track or the page: keep the "Traditional" mark. The translator still
    // gets zh for this language, the mark is needed only for the comparison below.
    function sourceTag(lang) { return isHant(lang) ? 'zh-Hant' : normLang(lang); }

    // Is the text already in the target language? For zh-Hant only an explicitly Traditional text counts: Simplified
    // can be translated, and a bare zh does not tell the script, so it is translated as before.
    function sameLang(src, tgt) {
      var a = normLang(src);
      return isHant(tgt) ? isHant(src) : (TAG_ALIAS[a] || a) === normLang(tgt);
    }

    function remember(key, value) {
      if (cache.size >= CONFIG.cacheLimit) {
        var first = cache.keys().next();
        if (!first.done) cache.delete(first.value);
      }
      cache.set(key, value);
    }

    function makeError(code, message) {
      var e = new Error(message);
      e.code = code;
      return e;
    }

    // Translator API calls can hang forever if the model service did not start.
    // Without a timeout the tooltip sticks on "..." and explains nothing.
    // beat - a pack download: beat.on() starts the limit over.
    function withTimeout(promise, ms, code, message, beat) {
      return new Promise(function (resolve, reject) {
        var settled = false;
        var timer = 0;
        function arm() {
          clearTimeout(timer);
          if (settled) return;
          timer = setTimeout(function () {
            if (settled) return;
            settled = true;
            reject(makeError(code, message));
          }, ms);
        }
        arm();
        if (beat) beat.on = arm;
        Promise.resolve(promise).then(function (value) {
          if (settled) return;
          settled = true; clearTimeout(timer); resolve(value);
        }, function (err) {
          if (settled) return;
          settled = true; clearTimeout(timer); reject(err);
        });
      });
    }

    // 'unavailable' only if the API itself said so. Any exception of availability()
    // (frame context, bridge, temporary failure) used to be called the same, and
    // the user read "pair not supported" about a pair that worked a second ago.
    // quiet - a call with its own target language (the card on sites): state.availability
    // describes the subtitle path; by it the word captions on the video decide the translator is
    // dead and stay silent until reload. The card's other pair (a language chosen in it,
    // an exotic language from the detector) must neither set nor clear that verdict.
    function availability(engine, src, tgt, quiet) {
      var probe;
      try {
        probe = withTimeout(engine.api.availability({ sourceLanguage: src, targetLanguage: tgt }),
          TIMEOUTS.availability, 'timeout', T('errTimeout'));
      } catch (e) {
        console.warn(LOG, 'availability():', (e && e.message) || e);
        state.error = T('errFailed');
        return Promise.resolve('error');
      }
      return probe.then(function (result) {
        if (!quiet) state.availability = result;
        emit();
        return result;
      }, function (e) {
        var timedOut = e && e.code === 'timeout';
        // A failure of the bridge to the extension is not "language pair not supported":
        // after an extension update a page reload fixes it.
        var bgDead = e && e.code === 'context-dead';
        state.error = describeError(e);
        var verdict = timedOut ? 'timeout' : (bgDead ? 'bg-error' : 'error');
        if (verdict !== 'error' && !quiet) state.availability = verdict;
        emit();
        return verdict;
      });
    }

    // create() refused in Chrome's own words ("Unable to create translator for the given source and
    // target language.") - the screen gets our text. It does not say "pair not supported":
    // availability() did not reject the pair, and create() also refuses on pairs that work.
    function createFailed(e) {
      if (e && e.code && typeof e.code === 'string') return e;     // timeout, connection to the worker
      var raw = String((e && e.message) || e);
      if ((e && e.name === 'NotAllowedError') || /gesture|activation/i.test(raw)) return makeError('needs-gesture', T('errGesture'));
      console.warn(LOG, 'create():', raw);
      return makeError('create-failed', T('errCreate'));
    }

    function getInstance(engine, src, tgt, allowDownload, quiet) {
      var key = engine.name + '|' + src + '|' + tgt;
      if (instances[key]) return instances[key];
      var cd = cooldown[key];
      // Keep a short cooldown after a refusal: otherwise every hover hangs until the timeout again.
      if (cd && Date.now() < cd.until) return Promise.reject(cd.err);

      var made = null;       // create() itself, no limit: the pack may arrive after the refusal
      var beat = {};
      var gaveUp = false;

      function wait() {
        return withTimeout(made, TIMEOUTS.create, 'create-timeout', T('errCreateTimeout'), beat).then(null, function (e) { throw createFailed(e); });
      }
      function late() {
        if (!gaveUp) return;
        gaveUp = false;
        if (instances[key]) return;      // already asked again - that wait will answer
        delete cooldown[key];
        delete refused[src + '|' + tgt];
        state.error = null;
        waits[key] = Date.now();
        instances[key] = wait().then(ready, failed);
        instances[key].then(null, function () { /* the refusal is already recorded */ });
        for (var i = 0; i < lateListeners.length; i++) {
          try { lateListeners[i](); } catch (e) { /* noop */ }
        }
      }

      function ready(instance) {
        delete waits[key];
        if (!quiet) state.availability = 'available';
        state.downloadPercent = null;
        state.error = null;
        delete cooldown[key];
        delete refused[src + '|' + tgt];
        emit();
        return instance;
      }

      function failed(err) {
        delete instances[key];
        delete waits[key];
        gaveUp = !!err && err.code === 'create-timeout';
        state.downloadPercent = null;
        state.error = describeError(err);
        if (allowDownload && err && /^create-/.test(err.code)) refused[src + '|' + tgt] = err;
        // A cooldown makes sense only for a real model refusal: the connection to the background
        // is fixed by a page reload, there is no point in a minute of silence here.
        if (err && err.code !== 'needs-gesture' && err.code !== 'bg-error') {
          cooldown[key] = { err: err, until: Date.now() + FAILURE_COOLDOWN_MS };
        }
        emit();
        throw err;
      }

      waits[key] = Date.now();
      var p = availability(engine, src, tgt, quiet).then(function (avail) {
        if (avail === 'unsupported') throw makeError('unsupported', T('errUnsupported'));
        if (avail === 'timeout') throw makeError('timeout', T('errTimeout'));
        if (avail === 'bg-error') throw makeError('bg-error', state.error);
        if (avail === 'error') throw makeError('failed', T('errFailed'));
        if (avail === 'unavailable') throw makeError('unavailable', T('errUnavailable'));
        if (avail !== 'available' && !allowDownload) {
          throw makeError('needs-gesture', T('errGesture'));
        }
        made = Promise.resolve(engine.api.create({
          sourceLanguage: src,
          targetLanguage: tgt,
          monitor: function (m) {
            m.addEventListener('downloadprogress', function (e) {
              state.downloadPercent = Math.round((e.loaded || 0) * 100);
              state.progressAt = Date.now();
              if (beat.on) beat.on();
              late();
              emit();
            });
          }
        }));
        made.then(late, function () { /* wait() handles the rejection */ });
        return wait();
      }).then(ready, failed);

      instances[key] = p;
      return p;
    }

    // Mark a refusal of translate() itself: only after it does it make sense to re-create
    // the instance. A refusal of availability/create is about the pair and the model, a fresh instance
    // will not help there.
    function translateFailed(e) {
      if (e && typeof e.code === 'string') { e.stage = 'translate'; return e; }   // the text is already ours
      console.warn(LOG, 'translate():', (e && e.message) || e);
      var err = makeError('translate-failed', T('errFailed'));
      err.stage = 'translate';
      return err;
    }

    // One path: the ready instance, and if translate() refused - a fresh one, once.
    // A Translator instance dies together with the model service (restart, low
    // memory, long time in the background), and after that every translate() answers "Other generic
    // failures occurred." In 1.13 such an instance lived in the cache until the page was reloaded.
    function translateOn(engine, clean, src, tgt, allowDownload, quiet) {
      var key = engine.name + '|' + src + '|' + tgt;
      function once() {
        return getInstance(engine, src, tgt, allowDownload, quiet).then(function (instance) {
          var run;
          try { run = instance.translate(clean); } catch (e) { throw translateFailed(e); }
          return withTimeout(run, TIMEOUTS.translate, 'timeout', T('errTimeout')).then(null, function (e) {
            throw translateFailed(e);
          });
        });
      }
      return once().then(null, function (err) {
        if (!err || err.stage !== 'translate') throw err;
        delete instances[key];
        // No point waiting for a hung instance a second time - go straight to the fallback path.
        if (err.code === 'timeout') throw err;
        return once();
      });
    }

    // First the path that already rescued this pair; otherwise the frame, then the worker.
    function engineOrder(pair) {
      var pick = preferred[pair];
      if (!pick) return ENGINES.slice();
      var out = [];
      for (var i = 0; i < ENGINES.length; i++) if (ENGINES[i].name === pick) out.push(ENGINES[i]);
      for (var j = 0; j < ENGINES.length; j++) if (ENGINES[j].name !== pick) out.push(ENGINES[j]);
      return out;
    }

    // The final error after all paths. "Pair not supported" only if all paths
    // said so and the pair was never translated on this page.
    function finalError(errors, pair) {
      var i;
      for (i = 0; i < errors.length; i++) {
        // The gesture already happened and create() refused: "open ⚙" would send the user round in circles.
        if (errors[i] && errors[i].code === 'needs-gesture') return refused[pair] || errors[i];
      }
      var allUnavailable = true;
      for (i = 0; i < errors.length; i++) {
        if (!errors[i] || errors[i].code !== 'unavailable') allUnavailable = false;
      }
      if (allUnavailable && !pairOk[pair]) return errors[errors.length - 1];
      for (i = errors.length - 1; i >= 0; i--) {
        var e = errors[i];
        if (e && e.code !== 'unavailable') return e;
      }
      return makeError('failed', T('errFailed'));
    }

    return {
      state: state,
      onChange: function (fn) { listeners.push(fn); },
      // The download came back to life or finished after the refusal: the refusal on screen is no longer true.
      onLate: function (fn) { lateListeners.push(fn); },
      normLang: normLang,
      sourceTag: sourceTag,

      // Smoke test from the original spec + an initial check of the language pair.
      probe: function () {
        console.log(LOG, "'Translator' in window:", (typeof window !== 'undefined') && ('Translator' in window));
        if (!ENGINES.length) { emit(); return Promise.resolve('unsupported'); }
        return availability(ENGINES[0], CONFIG.fallbackSourceLanguage, targetLang());
      },

      // Warm-up after a user gesture - only here is a model download allowed.
      warmUp: function (srcLang, tgtLang) {
        var src = normLang(srcLang) || CONFIG.fallbackSourceLanguage;
        var tgt = targetLang(tgtLang);
        if (sameLang(srcLang || src, tgt)) { state.error = null; return Promise.resolve(null); }
        cooldown = {};   // an explicit user gesture - give it one more try
        var pair = src + '|' + tgt;
        delete refused[pair];
        var order = engineOrder(pair);
        function warm(i) {
          if (i >= order.length) {
            // The first path refused, the second one lacked a gesture - the reason is in the first.
            if (refused[pair]) state.error = describeError(refused[pair]);
            return Promise.resolve(null);
          }
          return getInstance(order[i], src, tgt, true, !!tgtLang).then(null, function () { return warm(i + 1); });
        }
        return warm(0);
      },

      // Since when the translator has been silent (create() or a phrase in the worker); 0 - waiting for nothing.
      waitingSince: function () {
        var since = 0;
        for (var k in waits) if (Object.prototype.hasOwnProperty.call(waits, k) && (!since || waits[k] < since)) since = waits[k];
        return since;
      },

      // A broken or expired DeepL key used to fail silently: Chrome quietly
      // translated phrases literally, and there was no way to tell.
      // Translation of a whole phrase. Goes through the service worker: DeepL there (if a key is
      // entered in the popup - it understands idioms) or Chrome Translator. If the background is unavailable -
      // silently fall back to the local word-by-word translation.
      // deep - a phrase the user saved: DeepL there, and without it
      // the built-in model that understands idioms. The fast path (line in the tooltip,
      // the translation line in DUAL) bypasses it: it fires on every hover.
      // tgtLang is optional: without it - the target language from the settings, as before.
      translatePhrase: function (text, srcLang, deep, tgtLang) {
        var src = normLang(srcLang) || CONFIG.fallbackSourceLanguage;
        var tgt = targetLang(tgtLang);
        var clean = String(text || '').trim();
        if (!clean) return Promise.resolve('');
        if (sameLang(srcLang || src, tgt)) return Promise.reject(makeError('same-language', T('errSame') + ' (' + tgt + ')' + T('errSameFix')));
        if (clean.length > CONFIG.maxTranslateChars) clean = clean.slice(0, CONFIG.maxTranslateChars);

        var key = 'ph|' + src + '|' + tgt + '|' + clean;
        var deepKey = 'pd|' + src + '|' + tgt + '|' + clean;
        // A ready deep translation fits both paths, but the literal one from the tooltip
        // does not fit the deep one: otherwise the very first hover would close the way to the idiom.
        if (cache.has(deepKey)) return Promise.resolve(cache.get(deepKey));
        if (!deep && cache.has(key)) return Promise.resolve(cache.get(key));

        var self = this;
        var wait = 'ph|' + src + '|' + tgt;
        if (!waits[wait]) waits[wait] = Date.now();
        return sendBg({ kind: 'sub-phrase', text: clean, src: src, tgt: tgt, deep: !!deep }).then(function (out) {
          delete waits[wait];
          pairOk[src + '|' + tgt] = true;
          remember(key, out);
          persistPhrase(key, out);
          if (deep) { remember(deepKey, out); persistPhrase(deepKey, out); }
          return out;
        }, function (err) {
          delete waits[wait];
          notifyDeeplOnce(err);
          return self.translate(clean, srcLang, false, tgtLang).then(function (out) {
            remember(key, out);
            return out;
          });
        });
      },

      // Phrase translations (DeepL spends quota) survive a browser restart:
      // rewatching a series takes lines from chrome.storage, not from the quota.
      loadPhraseCache: function () {
        var saved = store.get('phraseCache', null);
        // Empty - the popup accepted a new DeepL key: forget the old translations here too, and
        // cancel the delayed write, or it would bring them back in a second and a half.
        if (!saved || !Object.keys(saved).length) {
          if (phraseStoreTimer) clearTimeout(phraseStoreTimer);
          phraseStoreTimer = null;
          phraseStore = {};
          Array.from(cache.keys()).forEach(function (k) { if (/^p[hd]\|/.test(k)) cache.delete(k); });
          return;
        }
        phraseStore = saved;
        for (var k in saved) {
          if (!Object.prototype.hasOwnProperty.call(saved, k)) continue;
          cache.set(k, saved[k]);
          // A pair that has already been translated cannot be "not supported".
          var parts = k.split('|');
          if (parts.length > 3) pairOk[parts[1] + '|' + parts[2]] = true;
        }
      },

      cachedPhrase: function (text, srcLang, tgtLang) {
        var src = normLang(srcLang) || CONFIG.fallbackSourceLanguage;
        var tail = '|' + src + '|' + targetLang(tgtLang) + '|' + String(text || '').trim();
        if (cache.has('pd' + tail)) return cache.get('pd' + tail);
        if (cache.has('ph' + tail)) return cache.get('ph' + tail);
        return this.cached(text, srcLang, tgtLang);
      },

      cached: function (text, srcLang, tgtLang) {
        var src = normLang(srcLang) || CONFIG.fallbackSourceLanguage;
        var key = src + '|' + targetLang(tgtLang) + '|' + String(text || '').trim();
        return cache.has(key) ? cache.get(key) : null;
      },

      translate: function (text, srcLang, allowDownload, tgtLang) {
        var src = normLang(srcLang) || CONFIG.fallbackSourceLanguage;
        var tgt = targetLang(tgtLang);
        var clean = String(text || '').trim();
        if (!clean) return Promise.resolve('');
        if (sameLang(srcLang || src, tgt)) return Promise.reject(makeError('same-language', T('errSame') + ' (' + tgt + ')' + T('errSameFix')));
        // A subtitle line is one or two lines of text. Anything longer did not come from subtitles:
        // do not drag kilometres of text into the model and do not burn someone's quota.
        if (clean.length > CONFIG.maxTranslateChars) clean = clean.slice(0, CONFIG.maxTranslateChars);

        var key = src + '|' + tgt + '|' + clean;
        if (cache.has(key)) return Promise.resolve(cache.get(key));

        var pair = src + '|' + tgt;
        var order = engineOrder(pair);
        if (!order.length) return Promise.reject(makeError('unsupported', T('errUnsupported')));
        var errors = [];

        function attempt(i) {
          return translateOn(order[i], clean, src, tgt, !!allowDownload, !!tgtLang).then(function (out) {
            // The first path refused and this one worked - from now on this pair goes straight here.
            if (i > 0) preferred[pair] = order[i].name;
            pairOk[pair] = true;
            remember(key, out);
            return out;
          }, function (err) {
            errors.push(err);
            if (i + 1 >= order.length) throw finalError(errors, pair);
            return attempt(i + 1);
          });
        }
        return attempt(0);
      },

      // For tests: which paths exist, and a state reset between scenarios.
      _debug: {
        engines: function () { return ENGINES.map(function (e) { return e.name; }); },
        preferred: preferred,
        pairOk: pairOk,
        TIMEOUTS: TIMEOUTS,
        reset: function () {
          instances = {};
          cooldown = {};
          refused = {};
          waits = {};
          cache.clear();
          var k;
          for (k in pairOk) if (Object.prototype.hasOwnProperty.call(pairOk, k)) delete pairOk[k];
          for (k in preferred) if (Object.prototype.hasOwnProperty.call(preferred, k)) delete preferred[k];
          state.availability = ENGINES.length ? 'unknown' : 'unsupported';
          state.error = null;
        }
      }
    };
  })();

  // Captions next to saved words are rebuilt on every render. While the translator is
  // known to be dead, calling it for every word is pointless; "unknown" means
  // "not asked yet" - that is not a refusal.
  var BROKEN_STATES = { unsupported: 1, unavailable: 1, timeout: 1, 'bg-error': 1 };

  function translatorBroken() {
    return !!BROKEN_STATES[translator.state.availability];
  }

  // Pronunciation lives in the browser and works offline with the installed voices.
  // It does not report errors: if there is no voice, Chrome simply stays silent.
  // onDone is optional (Alt+D does not pass it): it is called once - on end,
  // error or cancel. A cancel in Chrome arrives as error "interrupted"/"canceled",
  // in other engines as end, so both are listened to. Returns the phrase or false:
  // by it the card on a site knows that its own text is being spoken.
  function speak(text, lang, onDone) {
    var clean = String(text || '').trim();
    if (!clean) return false;
    var synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') return false;
    try {
      synth.cancel();                       // a second Alt+D interrupts the first
      var u = new SpeechSynthesisUtterance(clean.slice(0, 300));
      if (lang) u.lang = lang;
      var rate = Number(settings.speechRate);
      u.rate = (rate > 0.4 && rate < 2.5) ? rate : 1;
      if (typeof onDone === 'function') {
        var done = false;
        u.onend = u.onerror = function () {
          if (done) return;
          done = true;
          try { onDone(); } catch (e) { /* a foreign error must not break the engine */ }
        };
      }
      synth.speak(u);
      return u;
    } catch (e) { return false; }
  }

  // The 2000 most frequent English words in TV and film speech. Anything not here
  // is more likely new to the viewer - such words are highlighted in subtitles by the
  // "Mark rare words" option. The list itself is not ours: it is built from
  // English Wiktionary, "Frequency lists/TV/2006", license CC BY-SA
  // (see extension/CREDITS.md). Works only for English subtitles.
  var COMMON_EN =
    "you i to the a and that it of me what is in this know i'm for no have my don't just not do be" +
    " on your was we it's with so but all well are he oh about right you're get here out going like" +
    " yeah if her she can up want think that's now go him at how got there one did why see come good" +
    " they really as would look when time will okay back can't mean tell i'll from hey were he's could" +
    " didn't yes his been or something who because some had then say ok take an way us little make need" +
    " gonna never we're too love she's i've sure them more over our sorry where what's let thing am" +
    " maybe down man has uh very by there's should anything said much any life even off please doing" +
    " thank give only thought help two talk people still wait into find nothing again things let's doesn't" +
    " call told great before better ever night than away first believe other feel everything work you've" +
    " fine home after last these day keep does put around stop they're i'd guy long isn't always listen" +
    " wanted mr guys huh those big lot happened thanks won't trying kind wrong through talking made" +
    " new being guess hi care bad mom remember getting we'll together dad leave mother place understand" +
    " wouldn't actually hear baby nice father else stay done wasn't their course might mind every enough" +
    " try hell came someone you'll own family whole another house yourself idea ask best must coming" +
    " old looking woman hello which years room money left knew tonight real son hope name same went" +
    " um hmm happy pretty saw girl sir show friend already saying may next three job problem minute" +
    " found world thinking haven't heard honey matter myself couldn't exactly having ah probably happen" +
    " we've hurt boy both while dead gotta alone since excuse start kill hard you'd today car ready" +
    " until without whatever wants hold wanna yet seen deal took once gone called morning supposed friends" +
    " head stuff most used worry second part live truth school face forget true business each cause" +
    " soon knows few telling wife who's use chance run move anyone person bye somebody dr heart such" +
    " miss married point later making meet anyway many phone reason damn lost looks bring case turn" +
    " wish tomorrow kids trust check change end late anymore five least town aren't ha working year" +
    " makes taking means brother play hate ago says beautiful gave fact crazy party sit open afraid" +
    " between important rest fun kid word watch glad everyone days sister minutes everybody bit couple" +
    " whoa either mrs feeling daughter wow gets asked under break promise door set close hand easy question" +
    " doctor tried far walk needs trouble mine though times different killed hospital anybody alright" +
    " wedding shut able die perfect police stand comes hit story ya mm waiting dinner against funny" +
    " husband almost stupid pay answer four office cool eyes news child shouldn't half side yours moment" +
    " sleep read where's started young men sounds lucky pick sometimes bed also date line plan hours" +
    " lose fire free hands serious shit behind inside high ahead week wonderful fight past cut quite" +
    " number he'll sick it'll game eat nobody goes death along save seems finally lives worried upset" +
    " met book brought seem sort safe living children weren't leaving front shot loved asking running" +
    " clear figure hot felt six parents drink absolutely how's daddy sweet alive sense meant happens" +
    " special bet blood ain't kidding lie full meeting dear coffee seeing sound fault water fuck ten" +
    " women welcome buy months hour speak lady jen thinks christmas body order outside hang possible" +
    " worse company mistake ooh handle spend totally giving control here's marriage realize power president" +
    " unless sex girls send needed taken died scared picture talked ass hundred changed completely explain" +
    " playing certainly sign boys relationship loves fucking hair lying choice anywhere secret future" +
    " weird luck she'll turned known touch kiss questions obviously wonder pain calling somewhere throw" +
    " straight grace cold white fast words food none drive feelings they'll worked marry light test" +
    " drop cannot sent city dream protect twenty class surprise its sweetheart forever poor looked mad" +
    " except gun y'know dance takes appreciate especially situation besides weeks pull himself hasn't" +
    " act worth amazing top given expect rather involved swear piece busy law decided black happening" +
    " movie we'd catch country less perhaps step fall watching kept darling dog ms win air honor personal" +
    " moving till admit problems murder strong he'd evil definitely feels information honest eye broke" +
    " missed longer dollars tired evening human starting red entire trip club suppose calm imagine fair" +
    " caught blame street sitting favor apartment court terrible clean learn works rose frasier relax" +
    " million charity accident wake prove smart message missing forgot small interested table become" +
    " mouth pregnant middle ring careful shall dude team ride figured wear shoot stick follow bo angry" +
    " instead buddy write stopped early angel ran war standing forgive jail wearing ladies kinda lunch" +
    " eight gotten hoping thousand ridge music paper tough tape state count college boyfriend proud" +
    " agree birthday bill seven they've history share offer hurry ow feet wondering simple decision" +
    " building ones finish voice herself would've list mess deserve evidence cute dress interesting" +
    " hotel enjoy quiet concerned road eve staying short beat sweetie mention clothes finished fell" +
    " neither fix respect spent prison attention holding calls near surprised bar pass keeping gift" +
    " hadn't putting dark self owe using ice helping bitch normal aunt lawyer apart certain plans girlfriend" +
    " floor whether present earth private box cover judge upstairs shawn sake mommy possibly worst station" +
    " acting accept blow strange saved ivy conversation plane mama yesterday lied quick lately stuck" +
    " lovely security report difference rid tv store she'd bag bought ball single doubt listening major" +
    " walking cops blue deep dangerous buffy park sleeping shh record lord erica moved join key captain" +
    " card crime gentlemen willing window return walked guilty likes fighting difficult soul joke service" +
    " magic favorite uncle promised public bother island seriously cell lead knowing broken advice somehow" +
    " paid losing push helped killing usually earlier boss beginning liked innocent doc rules summer" +
    " ex cop learned thirty risk letting speaking officer ridiculous support afternoon born dreams apologize" +
    " seat nervous across song charge patient cassie boat how'd brain hide detective general planning" +
    " nine huge breakfast horrible age awful pleasure driving hanging picked system sell quit apparently" +
    " dying notice congratulations chief faith gay ho one's month visit could've c'mon aw letter decide" +
    " american double sad press forward fool showed smell seemed spell memory mark pictures slow seconds" +
    " hungry board position hearing kitchen ma'am force fly during space should've realized experience" +
    " kick others grab discuss third cat fifty responsible miles fat reading idiot yep rock rich suddenly" +
    " agent bunch destroy bucks track shoes scene peace arms demon low consider papers medical incredible" +
    " witch er drunk attorney tells knock ways eh cash gives department nose turns keeps beer jealous" +
    " drug sooner cares plenty extra tea won attack ground whose outta weekend matters wrote type gosh" +
    " opportunity king impossible books machine waste pretend named danger wall jump eating proof complete" +
    " slept career arrest star breathe perfectly warm pulled twice easier killer dating suit romantic" +
    " drugs comfortable powers finds checked fit divorce begin ourselves closer ruin although smile" +
    " laugh fish abigail treat fear what'd amber otherwise excited mail hiding cost green stole pacey" +
    " noticed fired excellent lived bringing pop bottom note sudden church bathroom flight la honestly" +
    " sing foot games glass remind bank charges witness finding places tree dare hardly that'll interest" +
    " steal princess silly contact teach shop plus colonel fresh trial invited roll radio art reach" +
    " heh dirty choose emergency dropped butt credit obvious cry locked loving positive nuts agreed" +
    " price goodbye condition guard grow cake mood total crap crying belong lay partner trick pressure" +
    " arm dressed cup lies bus taste neck south nurse raise land cross lots mister carry group whoever" +
    " drinking they'd breaking file lock computer yo wine closed writing spot paying study assume asleep" +
    " turning legal justice bedroom shower camera fill reasons forty bigger nope keys starr breath doctors" +
    " pants freak level french movies gee action area folks cream ugh continue focus wild truly desk" +
    " convince client threw band hurts spending field allow grand answers shirt chair allowed rough" +
    " sees government ought empty round lights insane hall hat bastard wind shows aware dealing pack" +
    " meaning flowers tight hurting ship subject guest chicken pal match arrested sun confused surgery" +
    " expecting deacon unfortunately goddamn lab passed bottle beyond whenever pool opinion naked held" +
    " common starts jerk secrets falling played necessary barely dancing health tests copy video cousin" +
    " planned dry ahem twelve simply skin often english fifteen spirit speech names issue orders nah" +
    " final st results code believed complicated umm research nowhere escape biggest restaurant page" +
    " grateful usual burn address within someplace screw everywhere train film regret goodness mistakes" +
    " heaven details responsibility suspect corner hero dumb terrific mission further gas whoo hole" +
    " memories o'clock truck following ended teeth ruined hank split bear airport bite smoke older liar" +
    " horse showing van project cards desperate themselves search pathetic damage spoke quickly scare" +
    " beach mia brown afford vote settle gold re mentioned due passion stayed rule checking tie hired" +
    " upon rush tad heads concern blew natural champagne connection tickets finger happiness form saving" +
    " kissing hated personally suggest prepared build leg onto leaves downstairs ticket it'd taught" +
    " loose holy staff sea planet duty convinced throwing defense kissed legs according loud practice" +
    " bright babies army where'd warning miracle carrying flying blind queen ugly shopping hates monster" +
    " sight vampire bride coat account clearly celebrate brilliant wanting add moon lips custody center" +
    " screwed buying size toast thoughts student stories however professional stars reality birth attitude" +
    " advantage grandfather sold opened grandma beg changes someday grade cheese roof pizza brothers" +
    " signed bird marrying powerful grown grandmother fake opening expected eventually must've ideas" +
    " exciting covered familiar bomb bout television harmony color heavy schedule records dollar capable" +
    " master numbers practically including correct clue forgotten immediately appointment social nature" +
    " deserves west teacher threat bloody lonely ordered shame local jacket hook destroyed scary loser" +
    " investigation above invite shooting merry port precious lesson criminal growing caused victim" +
    " professor followed funeral considering burning couch strength harder loss view beauty sisters" +
    " several pushed written shock pushing heat chocolate greatest miserable nightmare energy brings" +
    " character became famous enemy crash chances sending recognize healthy boring feed engaged percent" +
    " headed lines treated purpose north knife rights drag fan badly speed hire curious paint pardon" +
    " built behavior closet candy warn gorgeous post milk survive forced operation suck offered hm ends" +
    " dump rent remembered lieutenant trade thanksgiving rain revenge physical available program prefer" +
    " baby's spare pray disappeared aside statement sometime animal sugar meat fantastic breathing laughing" +
    " itself tip stood market affair ours depends cook babe main woods protecting jury national brave" +
    " storm large prince interview football fingers murdered sexy explanation da process picking based" +
    " style stone pieces blah assistant stronger block aah bullshit pie handsome unbelievable anytime" +
    " nearly shake cars wherever serve pulling points medicine facts waited lousy circumstances stage" +
    " disappointed weak trusted license community trash understanding slip cab sounded awake friendship" +
    " stomach weapon threatened don mystery official dick regular river valley understood contract bud" +
    " sexual race basically switch lake frankly issues cheap lifetime deny painting ear clock weight" +
    " garbage why'd tear ears dig bullet selling setting indeed changing singing tiny particular draw" +
    " decent super spring avoid messed filled touched score people's disappear stranger exact pills" +
    " kicked harm recently snow fortune strike pretending raised slayer monkey insurance fancy drove" +
    " cared belongs nights shape dogs base lift stock fashion freedom timing guarantee chest bridge" +
    " woke source patients theory camp original juice burned access watched heading selfish oil drinks" +
    " wise failed period doll committed elevator freeze noise exist science pair edge wasting sat player" +
    " ceremony cartman pig uncomfortable guns vacation staring files bike weather mostly stress sucks" +
    " permission arrived thrown possibility faster example borrow release ate notes joy hoo library" +
    " junior property negative fabulous event doors screaming vision member bone battle safety term" +
    " devil meal fellow asshole apology anger honeymoon wet bail parking fucked non hung protection" +
    " manager fixed god";

  // How many times the viewer has already seen a word in subtitles. Thanks to this "rare"
  // means "rare for you", not "rare in someone else's corpus": the built-in list
  // exists only for English, and people watch in different languages.
  // Counted only while the option is on: off means no data is collected either.
  var seenWords = (function () {
    var counts = {};
    var totals = {};
    var timer = null;

    function prune() {
      var keys = Object.keys(counts);
      if (keys.length <= CONFIG.seenLimit) return;
      keys.sort(function (a, b) { return counts[b] - counts[a]; });
      for (var i = CONFIG.seenLimit; i < keys.length; i++) delete counts[keys[i]];
    }

    function flush() {
      if (!timer) return;
      clearTimeout(timer);
      timer = null;
      prune();
      store.set('seen', { counts: counts, totals: totals });
    }

    return {
      load: function () {
        var saved = store.get('seen', null);
        if (saved && saved.counts) {
          counts = saved.counts;
          totals = saved.totals || {};
        }
      },
      flush: flush,
      note: function (lang, words) {
        if (!words.length) return;
        totals[lang] = (totals[lang] || 0) + words.length;
        for (var i = 0; i < words.length; i++) {
          var key = lang + '|' + words[i];
          counts[key] = (counts[key] || 0) + 1;
        }
        if (!timer) timer = setTimeout(flush, CONFIG.seenFlushMs);
      },
      known: function (lang, word) {
        return (counts[lang + '|' + word] || 0) >= CONFIG.seenKnownAt;
      },
      enough: function (lang) {
        return (totals[lang] || 0) >= CONFIG.seenMinTokens;
      },
      stats: function () {
        return { words: Object.keys(counts).length, totals: totals };
      }
    };
  })();

  // First names, surnames and company names are rare by definition - and the "rare
  // word" mark hung on every John and every corporation. They are recognized by a capital
  // letter not at the start of a sentence and remembered for the page: the second time the word
  // is recognized even where it comes first.
  var properNames = {};

  function noteProperNoun(word, atSentenceStart, lang) {
    var w = String(word || '');
    if (w.length < 2) return;
    // In German all nouns are capitalized - the sign does not work there.
    if (lang === 'de') return;
    var first = w.charAt(0);
    if (first !== first.toUpperCase() || first === first.toLowerCase()) return;   // not an upper-case letter

    // CIA, NASA, BBC: an all-caps abbreviation anywhere in the line.
    var allCaps = w === w.toUpperCase() && w !== w.toLowerCase() && w.length >= 2;
    if (!allCaps && atSentenceStart) return;
    properNames[w.toLowerCase()] = 1;
  }

  function isProperNoun(word) {
    return !!properNames[String(word || '').toLowerCase()];
  }

  var commonIndex = null;

  // This detects the script, not the language: English and German are both written in Latin,
  // and they cannot be told apart this way. But Cyrillic versus Arabic is visible at once, and that
  // is enough not to translate Russian subtitles as English.
  function guessScriptLanguage(text) {
    var t = String(text || '');
    if (!t) return null;
    if (/[\u0400-\u04FF]/.test(t)) {
      if (/[\u0456\u0457\u0454\u0491]/i.test(t)) return 'uk';   // Ukrainian-only letters
      if (/\u044A/.test(t) && !/[\u044B\u044D\u0451]/i.test(t)) return 'bg';   // hard sign without the Russian-only letters
      return 'ru';
    }
    if (/[\u0370-\u03FF]/.test(t)) return 'el';
    if (/[\u0590-\u05FF]/.test(t)) return 'he';
    if (/[\u0600-\u06FF]/.test(t)) return 'ar';
    if (/[\u0900-\u097F]/.test(t)) return 'hi';
    if (/[\u0E00-\u0E7F]/.test(t)) return 'th';
    if (/[\uAC00-\uD7AF]/.test(t)) return 'ko';
    if (/[\u3040-\u30FF]/.test(t)) return 'ja';   // kana is checked before ideographs
    if (/[\u4E00-\u9FFF]/.test(t)) return 'zh';
    return null;
  }

  function isCommonWord(word) {
    if (!commonIndex) {
      commonIndex = {};
      var parts = COMMON_EN.split(' ');
      for (var i = 0; i < parts.length; i++) if (parts[i]) commonIndex[parts[i]] = 1;
    }
    return !!commonIndex[String(word || '').toLowerCase()];
  }

  // The 5000 most frequent English words (data/en-common.txt, wordfreq, CC BY-SA 4.0).
  // Anything missing both here and in the list above is rare, and with the "Rare words" option
  // a small translation appears above it in the line. The service worker reads the file:
  // the content script would have to open it to all sites through
  // web_accessible_resources. Loaded once and only when the option is on.
  var commonWords = (function () {
    var index = null;
    var loading = false;
    var waiters = [];

    function hit(w) { return (index && index[w] === 1) || isCommonWord(w); }

    // Word forms: "stubbornly", "walked", "cities" do not become rare
    // just because only the stem is in the list.
    function isCommon(low) {
      if (hit(low)) return true;
      if (low.indexOf('-') !== -1) {
        var parts = low.split('-');
        for (var i = 0; i < parts.length; i++) if (parts[i] && !isCommon(parts[i])) return false;
        return true;
      }
      var c = [];
      if (/'s$/.test(low)) c.push(low.slice(0, -2));
      if (/ies$/.test(low)) c.push(low.slice(0, -3) + 'y');
      if (/es$/.test(low)) c.push(low.slice(0, -2));
      if (/s$/.test(low)) c.push(low.slice(0, -1));
      if (/ied$/.test(low)) c.push(low.slice(0, -3) + 'y');
      var stem;
      if (/ed$/.test(low)) { stem = low.slice(0, -2); c.push(stem, stem + 'e'); if (/(.)\1$/.test(stem)) c.push(stem.slice(0, -1)); }
      if (/ing$/.test(low)) { stem = low.slice(0, -3); c.push(stem, stem + 'e'); if (/(.)\1$/.test(stem)) c.push(stem.slice(0, -1)); }
      if (/ily$/.test(low)) c.push(low.slice(0, -3) + 'y');
      if (/ly$/.test(low)) c.push(low.slice(0, -2));
      if (/er$/.test(low)) { stem = low.slice(0, -2); c.push(stem, stem + 'e'); if (/(.)\1$/.test(stem)) c.push(stem.slice(0, -1)); }
      if (/est$/.test(low)) { stem = low.slice(0, -3); c.push(stem, stem + 'e'); }
      for (var j = 0; j < c.length; j++) if (c[j].length >= 3 && hit(c[j])) return true;
      return false;
    }

    function parse(text) {
      var out = {};
      var lines = String(text || '').split('\n');
      for (var i = 0; i < lines.length; i++) {
        var w = lines[i].trim();
        if (w && w.charAt(0) !== '#') out[w] = 1;
      }
      return out;
    }

    return {
      ready: function () { return !!index; },
      isCommon: isCommon,
      load: function (cb) {
        if (index) { if (cb) cb(); return; }
        if (cb) waiters.push(cb);
        if (loading) return;
        loading = true;
        sendBg({ kind: 'sub-freq' }).then(function (text) {
          index = parse(text);
          var list = waiters;
          waiters = [];
          for (var i = 0; i < list.length; i++) { try { list[i](); } catch (e) { /* noop */ } }
        }, function (err) {
          // The list did not arrive - the option stays silent, subtitles work as without it.
          loading = false;
          waiters = [];
          console.warn(LOG, 'частотный список не загрузился:', (err && err.message) || err);
        });
      },
      _setForTest: function (text) { index = parse(text); }
    };
  })();

  // Whether a word qualifies for the "rare" caption. English only: the list is English.
  function isRareForGloss(word) {
    var w = String(word || '');
    if (w.length < 4) return false;
    if (!/^[A-Za-z]+(?:['’-][A-Za-z]+)*$/.test(w)) return false;
    if (w === w.toUpperCase()) return false;            // NASA, FBI - abbreviations are not learned
    var low = w.toLowerCase().replace(/’/g, "'");
    if (isProperNoun(low)) return false;
    return !commonWords.isCommon(low);
  }

  // Log of rare words met in subtitles: word, how many times,
  // when first, example line, translation and site. The trainer shows it
  // (the "Rare words" tab) - from there a word goes to the cards with one click.
  // Written only while the option is on and in batches, like the watched counter:
  // a storage write on every line would be noticeable over a long film.
  var rareMet = (function () {
    var pending = {};
    var timer = null;

    function today() {
      var d = new Date();
      return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
    }

    function flush() {
      if (timer) { clearTimeout(timer); timer = null; }
      var keys = Object.keys(pending);
      if (!keys.length) return;
      // The storage cache is live: changes from other tabs arrive through onChanged,
      // so our batch is merged with what is already there, not written over it.
      var saved = store.get('rareMet', null);
      var map = {};
      var old = (saved && saved.words) || {};
      for (var o in old) if (Object.prototype.hasOwnProperty.call(old, o)) map[o] = old[o];
      for (var i = 0; i < keys.length; i++) {
        var k = keys[i];
        var p = pending[k];
        var e = map[k] ? JSON.parse(JSON.stringify(map[k])) : { w: k, n: 0, first: p.first || today() };
        e.n = (e.n || 0) + (p.n || 0);
        if (!e.ctx && p.ctx) e.ctx = p.ctx;
        if (p.tr) e.tr = p.tr;
        if (!e.src && p.src) e.src = p.src;
        if (p.last) e.last = p.last;
        if (e.n > 0) map[k] = e;
      }
      pending = {};
      var all = Object.keys(map);
      if (all.length > CONFIG.rareMetLimit) {
        all.sort(function (a, b) { return (map[b].n - map[a].n) || ((map[b].last || 0) - (map[a].last || 0)); });
        for (var j = CONFIG.rareMetLimit; j < all.length; j++) delete map[all[j]];
      }
      store.set('rareMet', { v: 1, words: map });
    }

    function schedule() {
      if (!timer) timer = setTimeout(flush, CONFIG.seenFlushMs);
    }

    return {
      note: function (word, context) {
        var k = String(word || '').toLowerCase();
        if (!k) return;
        var p = pending[k] || (pending[k] = { n: 0, first: today() });
        p.n++;
        p.last = Date.now();
        if (!p.ctx && context) p.ctx = String(context).slice(0, 300);
        if (!p.src) { try { p.src = location.host; } catch (e) { /* noop */ } }
        schedule();
      },
      translated: function (word, translation) {
        var k = String(word || '').toLowerCase();
        if (!k || !translation) return;
        var p = pending[k] || (pending[k] = { n: 0 });
        p.tr = translation;
        schedule();
      },
      flush: flush
    };
  })();

  /* ================= 1b. subtitle language without a label ================= */

  // Latin script cannot be told apart by script, and any unlabelled Latin text used to
  // count as English: YouTube's French auto-subtitles were translated as
  // English, and when translating into English the tooltip said the text was already in
  // the target language. Now Latin text has two sources: what the site itself knows about
  // the track, and Chrome's built-in language detector (Language Detector API, on the device).

  // Script family. The site's label fits only if the line is written in the same
  // script: a track labelled fr with Cyrillic on screen means auto-translation is
  // on, and the text is right here, not the label.
  var CYRILLIC_LANGS = ['ru', 'uk', 'bg', 'be', 'sr', 'mk', 'kk', 'ky', 'tg', 'mn'];

  function scriptFamily(lang) {
    if (CYRILLIC_LANGS.indexOf(lang) !== -1) return 'cyrl';
    if (lang === 'ja' || lang === 'zh' || lang === 'zh-Hant') return 'cjk';   // Japanese without kana cannot be told from Chinese
    if (lang === 'fa' || lang === 'ur') return 'ar';
    if (lang === 'mr' || lang === 'ne') return 'hi';
    if (/^(el|he|ar|hi|th|ko)$/.test(lang)) return lang;
    return 'latn';
  }

  // The language the player itself wrote on the subtitle node (YouTube sets lang on the subtitle
  // window). Look only inside the node: lang on <html> is the site's UI language.
  function domSubtitleLanguage(el) {
    if (!el || !el.querySelectorAll) return null;
    var nodes = null;
    try { nodes = el.querySelectorAll('[lang]'); } catch (e) { nodes = null; }
    if (nodes && nodes.length) return nodes[nodes.length - 1].getAttribute('lang');
    return el.getAttribute ? el.getAttribute('lang') : null;
  }

  // YouTube gives no <track>: its own markup draws the track, and the language lives in the URL of
  // the /api/timedtext request - lang for any track, including the automatic one (kind=asr),
  // and tlang if auto-translation is on. The URL is visible through Resource Timing: the window's
  // performance buffer is one per page and shared with the extension's isolated world. YouTube
  // overflows the buffer quickly, so fresh requests are caught by a PerformanceObserver.
  var youtubeCaptions = (function () {
    var last = null;     // { video: 'video id', lang: 'fr' }
    var started = false;

    function onYouTube() {
      var host = '';
      try { host = String(location.hostname || '').toLowerCase(); } catch (e) { return false; }
      return /(^|\.)youtube(-nocookie)?\.com$/.test(host);
    }

    function parse(url) {
      if (String(url || '').indexOf('/api/timedtext') === -1) return null;
      var u;
      try { u = new URL(url, location.href); } catch (e) { return null; }
      // hl is the YouTube UI language, not the track's: leave it alone.
      var lang = u.searchParams.get('tlang') || u.searchParams.get('lang');
      return lang ? { video: u.searchParams.get('v') || '', lang: lang } : null;
    }

    function take(entries) {
      for (var i = 0; i < entries.length; i++) {
        var hit = parse(entries[i] && entries[i].name);
        if (hit) last = hit;
      }
    }

    function videoId() {
      try {
        var u = new URL(location.href);
        var v = u.searchParams.get('v');
        if (v) return v;
        var m = /\/(?:shorts|embed|live)\/([\w-]{6,})/.exec(u.pathname);
        return m ? m[1] : '';
      } catch (e) { return ''; }
    }

    return {
      start: function () {
        if (started || !onYouTube()) return;
        started = true;
        try { take(performance.getEntriesByType('resource')); } catch (e) { /* no Resource Timing */ }
        try {
          new PerformanceObserver(function (list) { take(list.getEntries()); })
            .observe({ type: 'resource', buffered: true });
        } catch (e2) { /* old engine - the node label and the detector remain */ }
      },
      videoId: function () { return onYouTube() ? videoId() : ''; },
      language: function () {
        if (!last) return null;
        var id = videoId();
        if (id && last.video && last.video !== id) return null;   // a request of the previous video
        return last.lang;
      },
      _parse: parse
    };
  })();

  // Wrapper over the Language Detector API. The detector model downloads once, and,
  // as with the translator, Chrome allows the download in a frame only after a user
  // gesture - without a gesture we wait for one (allowDownload).
  var langDetector = (function () {
    var api = (typeof self !== 'undefined' && 'LanguageDetector' in self) ? self.LanguageDetector : null;
    // The path through the service worker: there the detector model downloads without a user gesture
    // (Chrome requires a gesture only in a frame), and it also helps if the API is
    // not visible in the frame at all.
    var bridge = (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage)
      ? function (text) {
        return sendBg({ kind: 'sub-detect', text: text }).then(null, function (err) {
          var msg = String((err && err.message) || err);
          if (msg === 'no-detector') throw fail('unsupported', msg);
          if (msg === 'detector-unavailable') throw fail('unavailable', msg);
          throw fail('failed', msg);
        });
      }
      : null;
    var instance = null;   // Promise<LanguageDetector>
    var answered = false;  // the detector has already answered on this page - its answer is worth waiting for
    var TIMEOUTS = { availability: 8000, create: 120000, detect: 8000 };

    function fail(code, message) {
      var e = new Error(message || code);
      e.code = code;
      return e;
    }

    function within(promise, ms) {
      return new Promise(function (resolve, reject) {
        var timer = setTimeout(function () { reject(fail('timeout')); }, ms);
        Promise.resolve(promise).then(function (v) { clearTimeout(timer); resolve(v); },
          function (e) { clearTimeout(timer); reject(e); });
      });
    }

    function local(allowDownload) {
      if (instance) return instance;
      if (!api) return Promise.reject(fail('unsupported'));
      var p = within(api.availability(), TIMEOUTS.availability).then(function (avail) {
        if (avail === 'unavailable') throw fail('unavailable');
        if (avail !== 'available' && !allowDownload) throw fail('needs-gesture');
        return within(api.create(), TIMEOUTS.create);
      });
      instance = p;
      p.then(null, function () { if (instance === p) instance = null; });
      return p;
    }

    return {
      works: function () { return answered; },
      // The answer is a list of {detectedLanguage, confidence} by decreasing confidence.
      detect: function (text, allowDownload) {
        return local(allowDownload).then(function (detector) {
          return within(detector.detect(text), TIMEOUTS.detect);
        }).then(null, function (err) {
          if (!bridge || (err && err.code === 'timeout')) throw err;
          return bridge(text);
        }).then(function (list) {
          answered = true;
          return list;
        });
      }
    };
  })();

  // The detector's best answer that can be trusted; otherwise null. "und" is its own
  // "I don't know".
  function confidentLanguage(list) {
    if (!list || !list.length) return null;
    for (var i = 0; i < list.length; i++) {
      var lang = String((list[i] && list[i].detectedLanguage) || '').toLowerCase().split(/[-_]/)[0];
      if (!lang || lang === 'und') continue;
      return Number(list[i].confidence) >= CONFIG.detectConfidence ? lang : null;
    }
    return null;
  }

  // Errors with a code carry our text. Without a code they are Chrome's words: they tell the user
  // nothing and are always in English, so they are not shown, only logged to the console.
  function describeError(err) {
    var code = err && err.code;
    if (code === 'unsupported') return T('errUnsupported');
    if (code === 'timeout') return T('errTimeout');
    if (code === 'unavailable') return T('errUnavailable');
    if (code === 'needs-gesture') return T('errGesture');
    if (typeof code === 'string') return err.message;
    console.warn(LOG, (err && err.message) || err);
    return T('errFailed');
  }

  // Still no translation: after WAIT_NOTE_MS say what we are waiting for and what to do - an endless
  // "…" looks like a failure. The wait counts from the question to the translator, not from the hover: the second
  // cue in a row does not get another six seconds of silence.
  var WAIT_NOTE_MS = 6000;
  var DOWNLOAD_QUIET_MS = 45000;

  function waitText() {
    var pct = translator.state.downloadPercent;
    // 100 % is not ready yet: the pack is being unpacked, and "restart the browser" would be too early.
    var moving = pct < 100 || Date.now() - translator.state.progressAt < DOWNLOAD_QUIET_MS;
    return pct > 0 && moving ? T('webDownloading').replace('{n}', pct) : T('errWait');
  }

  function waitNote(alive, show) {
    var from = Date.now();
    var timer = setInterval(function () {
      if (!alive()) { clearInterval(timer); return; }
      if (Date.now() - Math.min(from, translator.waitingSince() || from) >= WAIT_NOTE_MS) show(waitText());
    }, 500);
  }

  /* ======================= 2. cue-extractor ======================= */

  var HTML_ENTITIES = {
    '&nbsp;': ' ', '&lt;': '<', '&gt;': '>', '&quot;': '"',
    '&#39;': "'", '&apos;': "'", '&lrm;': '', '&rlm;': '', '&amp;': '&'
  };

  function cleanCueText(raw) {
    if (!raw) return '';
    var text = String(raw);
    text = text.replace(/<\d{1,3}:\d{2}(?::\d{2})?[.,]\d{1,3}>/g, '');   // <00:00:12.500> karaoke timestamps
    text = text.replace(/<\/?[a-zA-Z][^<>]*>/g, '');                      // <b> <i> <c.yellow> <v Bob>
    text = text.replace(/\{\\[^}]*\}/g, '');                              // leftovers of ASS overrides
    text = text.replace(/&[a-zA-Z#0-9]+;/g, function (m) {
      if (Object.prototype.hasOwnProperty.call(HTML_ENTITIES, m)) return HTML_ENTITIES[m];
      // Numeric references occur in subtitles more often than named ones: an apostrophe almost
      // always arrives as &#8217;, and it used to stay in the line like that.
      var hex = /^&#x([0-9a-f]+);$/i.exec(m);
      var dec = /^&#(\d+);$/.exec(m);
      var code = hex ? parseInt(hex[1], 16) : (dec ? parseInt(dec[1], 10) : NaN);
      if (isNaN(code) || code <= 0 || code > 0x10ffff) return m;
      try { return String.fromCodePoint(code); } catch (e) { return m; }
    });
    text = text.replace(/\r\n?/g, '\n');
    text = text.split('\n').map(function (l) {
      return l.replace(/[ \t]+/g, ' ').trim();
    }).filter(Boolean).join('\n');
    return text;
  }

  function isSubtitleTrack(t) {
    return !!t && (t.kind === 'subtitles' || t.kind === 'captions');
  }

  function activeCueText(track) {
    if (!track || !track.activeCues) return '';
    var parts = [];
    for (var i = 0; i < track.activeCues.length; i++) {
      var t = cleanCueText(track.activeCues[i].text);
      if (t) parts.push(t);
    }
    return parts.join('\n');
  }

  // For comparing cues: the track and the page disagree on where a line break is and where a space is.
  function squash(text) { return String(text || '').replace(/\s+/g, ''); }

  // Is there such a cue in the track - not only right now: the page node could be a little behind.
  function hasCueText(track, text) {
    var want = squash(text);
    if (!want) return false;
    if (want === squash(activeCueText(track))) return true;
    for (var i = 0; track.cues && i < track.cues.length; i++) {
      if (squash(cleanCueText(track.cues[i].text)) === want) return true;
    }
    return false;
  }

  // The text goes to the translator as one line - line breaks inside a cue only get in its way.
  function flattenText(text) {
    return String(text || '').replace(/\s+/g, ' ').trim();
  }

  var SENTENCE_TAIL = ' \t\r\n"\'»”)]}';

  function endsSentence(text) {
    var t = String(text || '');
    var i = t.length - 1;
    while (i >= 0 && SENTENCE_TAIL.indexOf(t.charAt(i)) !== -1) i--;
    if (i < 0) return false;
    // An ellipsis means the line is cut off, and this is exactly where it must be glued to the next one
    // ("…turns out I'm" without the rest is translated by the model as nonsense).
    if (t.charAt(i) === '…') return false;
    if (t.charAt(i) === '.' && t.charAt(i - 1) === '.' && t.charAt(i - 2) === '.') return false;
    var last = t.charAt(i);
    return last === '.' || last === '!' || last === '?';
  }

  // Rolling subtitles (YouTube) repeat the tail of the previous line in the next one.
  // Glue by matching words, otherwise the sentence swells with repeats.
  function mergePieces(base, next) {
    if (!base) return next || '';
    if (!next) return base;
    if (base.indexOf(next) !== -1) return base;

    var a = base.split(' ');
    var b = next.split(' ');
    var max = Math.min(a.length, b.length);

    for (var k = max; k > 0; k--) {
      var tail = a.slice(a.length - k).join(' ').toLowerCase();
      var head = b.slice(0, k).join(' ').toLowerCase();
      if (tail !== head) continue;
      var rest = b.slice(k).join(' ');
      return rest ? base + ' ' + rest : base;
    }
    return base + ' ' + next;
  }

  function joinPieces(pieces, limit) {
    var out = '';
    for (var i = 0; i < pieces.length; i++) {
      var piece = flattenText(pieces[i]);
      if (!piece) continue;
      var merged = mergePieces(out, piece);
      if (out && merged.length > limit) break;
      out = merged;
    }
    return out;
  }

  /* ================ 2b. dom-cue-source (players without <track>) ================ */

  // Players that draw subtitles with their own DOM instead of giving a <track>.
  // The found element is also checked by geometry - it must lie inside the video frame.
  // Players that draw subtitles with their own DOM. An exact selector is always better than
  // the heuristic below: it cannot be wrong and hide someone else's element.
  var DOM_SUBTITLE_SELECTORS = [
    '#ytp-caption-window-container',   // YouTube - the container is always in place, even empty
    '.player-timedtext',               // Netflix
    '[data-a-target="player-captions"]',   // Twitch
    '.player-captions-container',          // Twitch, old markup
    '.vjs-text-track-display',         // video.js - dozens of embedded players are built on it
    '.jw-captions',                    // JW Player
    '.plyr__captions',                 // Plyr
    '.shaka-text-container',           // Shaka Player
    // Prime Video: the cue layer stays in place, while the player creates the span with the text anew for
    // every cue. So the layer goes before the text (see stableCaptionNode).
    '.atvwebplayersdk-captions-overlay',
    '.atvwebplayersdk-captions-text',
    '.able-captions',                  // Able Player - the line can also sit below the frame (see nearVideo)
    // not seen live: Udemy and Disney+ come from public sources (December 2026), not checked on
    // the sites themselves.
    '[data-purpose="captions-cue-text"]',                                       // Udemy
    '[class^="well-module--text--"]', '[class*=" well-module--text--"]',         // Udemy, the line below the frame
    '.hive-subtitle-renderer-wrapper', '.TimedTextOverlay',                     // Disney+
    // Playerjs names the cue node 'pjs_' + player id + '_subtitle'. The old
    // [id*="subtitle"] also caught the background of the subtitle button in the control bar -
    // pjsdiv#player_control_pl-subtitle_bg: the bar lies over the frame and comes
    // earlier in the markup than the cue node. The overlay attached to the empty button, the extension's
    // buttons appeared, but no lines did (seen on Playerjs-based sites).
    'pjsdiv[id$="_subtitle" i]',       // Playerjs / CDNPlayer (dozens of similar builds)
    'pjsdiv[id*="subtitle" i]',        // old Playerjs builds; parts of the control bar are cut off by looksLikePlayerControl
    '[id*="subtitle" i][class*="text" i]',
    '[class*="subtitle" i][class*="text" i]'
  ];

  // The player's own buttons, sliders and menus. Their text also changes over time
  // (volume, quality, viewer count), and the heuristic took them for subtitles -
  // and then hid them with visibility. That is how the whole player menu disappeared on Twitch.
  var PLAYER_UI_SELECTOR = 'button, a[href], input, select, textarea, [role="button"],' +
    ' [role="slider"], [role="menu"], [role="menuitem"], [role="tablist"], [role="dialog"]';

  // The whole player can live in a popup window (Netflix trailers), and then role="dialog"
  // sits above the subtitles themselves. That does not disqualify a node from an exact selector.
  var OUTER_UI_SELECTOR = PLAYER_UI_SELECTOR.replace(', [role="dialog"]', '');

  // The subtitle node contains no controls and does not lie inside them.
  // exact - the node was found by an exact selector.
  function looksInteractive(el, exact) {
    try {
      if (el.matches && el.matches(PLAYER_UI_SELECTOR)) return true;
      if (el.querySelector && el.querySelector(PLAYER_UI_SELECTOR)) return true;
      if (el.closest && el.closest(exact ? OUTER_UI_SELECTOR : PLAYER_UI_SELECTOR)) return true;
    } catch (e) { return true; }   // selector not supported - better leave the element alone
    return false;
  }

  // A node found by the heuristic is someone else's markup, where a button can be a plain div. For
  // it the check is wider: names of panel parts and empty clickable nodes inside.
  var PLAYER_PARTS_SELECTOR = 'video, [tabindex]:not([tabindex="-1"]), [role="progressbar"],' +
    ' [class*="control" i], [class*="button" i], [class*="btn" i], [class*="progress" i],' +
    ' [class*="slider" i], [class*="seek" i], [class*="spinner" i]';

  function holdsPlayerParts(el) {
    try {
      // A line that can be focused from the keyboard (or has "control" in its name) is given away by its text: it holds the whole cue.
      var parts = el.querySelectorAll(PLAYER_PARTS_SELECTOR);
      var whole = (el.textContent || '').trim();
      for (var p = 0; p < parts.length; p++) {
        if (parts[p].tagName === 'VIDEO' || !whole || (parts[p].textContent || '').trim() !== whole) return true;
      }
      var all = el.querySelectorAll('*');
      if (getComputedStyle(el).cursor === 'pointer') return false;   // the whole line is clickable
      for (var i = 0; i < all.length; i++) {
        if (!(all[i].textContent || '').trim() && getComputedStyle(all[i]).cursor === 'pointer') return true;
      }
    } catch (e) { return true; }
    return false;
  }

  // Picture subtitles (img, svg, canvas) cannot be read, and hiding them would
  // leave the viewer without subtitles. An icon next to the cue does not count as a picture,
  // nor does a plate under the text: it is hidden together with the line, otherwise there are two lines on screen.
  function holdsPicture(el) {
    var pics;
    try { pics = el.querySelectorAll('img, svg, canvas, picture, object'); } catch (e) { return false; }
    for (var i = 0; i < pics.length; i++) {
      var b = pics[i].getBoundingClientRect();
      if (Math.max(b.width, b.height) >= 60 && !underText(el, b)) return true;
    }
    return false;
  }

  function underText(el, pic) {
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    var range = document.createRange();
    while (walk.nextNode()) {
      if (!walk.currentNode.nodeValue.trim()) continue;
      range.selectNodeContents(walk.currentNode);
      var t = range.getBoundingClientRect();
      var x = t.left + t.width / 2;
      var y = t.top + t.height / 2;
      if (t.width && x > pic.left && x < pic.right && y > pic.top && y < pic.bottom) return true;
    }
    return false;
  }

  // A cue is a sentence, not a label in the player bar. \p{L} cannot be used here:
  // a literal with the u flag is parsed together with the whole file, and on an engine without
  // Unicode property support the whole script would not start. So the scripts are
  // listed by hand.
  var LETTER_CLASS = 'A-Za-z\u00C0-\u024F\u0370-\u03FF\u0400-\u04FF\u0590-\u05FF' +
    '\u0600-\u06FF\u0900-\u097F\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF\uAC00-\uD7AF';
  var LETTERISH = new RegExp('[' + LETTER_CLASS + ']', 'g');
  var WORDISH = new RegExp('[' + LETTER_CLASS + ']{2,}', 'g');
  // Japanese, Chinese and Thai are written without spaces - there are no words to count,
  // so for them the sign is simply the length of the letter part.
  var SPACELESS = /[\u3040-\u30FF\u4E00-\u9FFF\u0E00-\u0E7F]/;

  function looksLikeSubtitleText(text) {
    var t = String(text || '').trim();
    if (t.length < 6 || t.length > 300) return false;

    LETTERISH.lastIndex = 0;
    var letters = t.match(LETTERISH);
    if (!letters) return false;

    if (SPACELESS.test(t)) return letters.length >= 5;

    // "12.4K" (with a localized "thousand" word) is one word of letters. "Auto", "LIVE", "1080p60", "100%",
    // "1:02:13" - even less. A cue is almost always longer.
    WORDISH.lastIndex = 0;
    var words = t.match(WORDISH);
    if (!words) return false;
    if (words.length >= 3) return true;
    return words.length === 2 && t.length >= 14;
  }

  // The player puts subtitles in the center of the frame, while quality, volume, viewer count
  // and stream time go to the corners. That tells them apart more reliably than any class list,
  // which would need updating on every site redesign.
  function horizontallyCentered(el, video) {
    var vb = video.getBoundingClientRect();
    if (!vb.width) return false;
    var b = el.getBoundingClientRect();
    if (!b.width) return false;
    var offset = Math.abs((b.left + b.width / 2) - (vb.left + vb.width / 2)) / vb.width;
    return offset <= 0.2;
  }

  var NEWLINE = String.fromCharCode(10);

  // textContent joins lines without a separator: some players separate lines with <br>,
  // YouTube with nested block spans. Both cases are handled.
  function elementText(el, deep) {
    if (!el) return '';
    var parts = [];
    // imsc.js (iPlayer) puts the cue text deeper than six levels: root div >
    // region > body > div > p > span > span. Six is enough for normal players, and for
    // them the limit stays; a node from a shadow tree gets sixteen.
    // deep - the node already is the subtitle source or is about to become it: read to the bottom,
    // so that text we have not seen ourselves is never hidden (Prime Video: 14 levels).
    var maxDepth = deep ? 64 : (shadowHostOf(el) ? 16 : 6);
    (function walk(node, depth) {
      for (var i = 0; i < node.childNodes.length; i++) {
        var n = node.childNodes[i];
        if (n.nodeType === 3) { parts.push(n.nodeValue); continue; }
        if (n.nodeType !== 1) continue;
        if (n.tagName === 'BR') { parts.push(NEWLINE); continue; }
        if (depth > maxDepth) continue;

        var block = false;
        try {
          var display = getComputedStyle(n).display;
          block = !!display && display.indexOf('inline') !== 0 && display !== 'contents';
        } catch (e) { /* element outside layout - count it as inline */ }

        if (block) parts.push(NEWLINE);
        walk(n, depth + 1);
        if (block) parts.push(NEWLINE);
        // BBC breaks a cue line with the style span[breakafter]::after { content: "\A" }.
        // The content of ::after is not in the DOM, and the last word of a line would stick
        // to the first word of the next one.
        else if (n.hasAttribute && n.hasAttribute('breakafter')) parts.push(NEWLINE);
      }
    })(el, 0);
    return parts.join('');
  }

  // Remove repeats: consecutive identical lines and text made entirely of
  // two identical halves (YouTube keeps the outgoing and the current window in the container).
  function dedupeBlocks(text) {
    var lines = String(text || '').split(NEWLINE)
      .map(function (line) { return flattenText(line); })
      .filter(Boolean);
    if (!lines.length) return '';

    var collapsed = [];
    for (var i = 0; i < lines.length; i++) {
      if (!collapsed.length || collapsed[collapsed.length - 1] !== lines[i]) collapsed.push(lines[i]);
    }

    if (collapsed.length > 1 && collapsed.length % 2 === 0) {
      var half = collapsed.length / 2;
      var identical = true;
      for (var j = 0; j < half; j++) {
        if (collapsed[j] !== collapsed[half + j]) { identical = false; break; }
      }
      if (identical) collapsed = collapsed.slice(0, half);
    }

    return collapsed.join(NEWLINE);
  }

  // YouTube's container may hold several subtitle windows at once - take the last one,
  // otherwise the line doubles and drags garbage into the translation.
  function readSubtitleElement(el, deep) {
    if (!el) return '';
    var windows = null;
    try { windows = el.querySelectorAll('.caption-window'); } catch (e) { windows = null; }
    var source = (windows && windows.length) ? windows[windows.length - 1] : el;
    return dedupeBlocks(cleanCueText(elementText(source, deep)));
  }

  // For known selectors it is enough that the center falls inside the frame: YouTube's subtitle
  // container is wider than the visible video area and would fail the strict check.
  function centeredInVideo(el, video) {
    var vb = video.getBoundingClientRect();
    if (!vb.width || !vb.height) return false;
    var b = el.getBoundingClientRect();
    if (!b.width && !b.height) return false;
    var cx = b.left + b.width / 2;
    var cy = b.top + b.height / 2;
    return cx >= vb.left - 4 && cx <= vb.right + 4 && cy >= vb.top - 4 && cy <= vb.bottom + 4;
  }

  // Able Player and Udemy keep the line below the frame, right next to it. All others must be inside the frame.
  var BELOW_SELECTOR = '.able-captions, [class^="well-module--text--"], [class*=" well-module--text--"]';

  function nearVideo(el, video) {
    if (centeredInVideo(el, video)) return true;
    try { if (!el.matches(BELOW_SELECTOR)) return false; } catch (e) { return false; }
    var vb = video.getBoundingClientRect();
    var b = el.getBoundingClientRect();
    var cx = b.left + b.width / 2;
    return b.width > 0 && cx >= vb.left && cx <= vb.right && b.top >= vb.top && b.top <= vb.bottom + 80;
  }

  // The caption button of a known player says "off". When a video has no subtitles,
  // JW and Plyr hide the button, and YouTube makes the icon half transparent. No judgement during ads.
  var CAPTIONS_OFF_SELECTOR = '.ytp-subtitles-button[aria-pressed="false"], .jw-icon-cc.jw-off,' +
    ' [data-plyr="captions"][aria-pressed="false"]';

  function captionsButtonOff(video) {
    var list;
    try {
      if (video.closest('.ad-showing')) return false;
      list = playerScope(video).querySelectorAll(CAPTIONS_OFF_SELECTOR);
    } catch (e) { return false; }
    for (var i = 0; i < list.length; i++) {
      if (list[i].getClientRects().length && !list[i].querySelector('[fill-opacity="0.3"]')) return true;
    }
    return false;
  }

  // For the heuristic the check is strict - otherwise it is easy to catch someone else's element.
  function insideVideo(el, video) {
    // The player wrapper usually matches the frame by its box and passed the check -
    // and hiding it hid the video itself.
    if (el === video || el.contains(video)) return false;
    var vb = video.getBoundingClientRect();
    if (!vb.width || !vb.height) return false;
    var b = el.getBoundingClientRect();
    if (!b.width) return false;
    return b.left >= vb.left - 14 && b.right <= vb.right + 14 &&
           b.top >= vb.top - 14 && b.bottom <= vb.bottom + 14;
  }

  function playerScope(video) {
    var el = video;
    for (var i = 0; i < 4; i++) {
      if (!el.parentElement || el.parentElement === document.body) break;
      el = el.parentElement;
    }
    return el;
  }

  var DOM_SUBTITLE_QUERY = DOM_SUBTITLE_SELECTORS.join(',');
  // The last three selectors match a part of a name: they also hit unrelated nodes.
  var DOM_EXACT_QUERY = DOM_SUBTITLE_SELECTORS.slice(0, -3).join(',');

  // The node (or its only content, see stableCaptionNode) comes from the list of exact
  // selectors or from the BBC player. A wrapper that holds other text besides the cue does not count.
  function isExactCaptionNode(el) {
    try {
      if (el.matches(DOM_EXACT_QUERY)) return true;
      var inner = el.querySelector(DOM_EXACT_QUERY);
      if (inner && readSubtitleElement(inner, true) === readSubtitleElement(el, true)) return true;
    } catch (e) { return false; }
    return isSmpElement(shadowHostOf(el));
  }

  // A part of the player bar is recognized by its own name: for Playerjs it is
  // player_control_pl-subtitle_bg, for other builds *-btn, *-icon, *_menu.
  // Ancestors are not looked at: video.js has vjs-controls-enabled on the player root,
  // and a check over ancestors would cut off its real subtitle container.
  var CONTROL_NAME = /(^|[\s_\-])(controls?|controlbar|btn|button|icon|menu|toolbar|tooltip|bg)($|[\s_\-])/i;

  function looksLikePlayerControl(el) {
    var cls = typeof el.className === 'string' ? el.className : '';
    if (CONTROL_NAME.test((el.id || '') + ' ' + cls)) return true;
    // A tiny empty node is an icon or a button background, not a place for a cue.
    var b = el.getBoundingClientRect();
    return b.width < 40 && b.height < 40 && !(el.textContent || '').trim();
  }

  /* --- subtitles in open shadow trees (BBC iPlayer) --- */

  // The iPlayer player is built from smp-* elements, and each has its own OPEN shadow root:
  // smp-toucan-player > smp-video-layout > smp-subtitles, and imsc.js draws the cues
  // in div[aria-live] inside the smp-subtitles root. querySelectorAll does not enter
  // shadows, so this node is looked up separately.
  var SHADOW_SUBTITLE_HOST = 'SMP-SUBTITLES';
  var SHADOW_SUBTITLE_INNER = 'div[aria-live]';
  var SHADOW_PLAYER_QUERY = 'smp-toucan-player';
  var OVERLAY_TAG = 'SUBTITLE-TRANSLATOR-OVERLAY';

  // The host of the shadow tree that holds the node; null - the node is in the normal DOM.
  function shadowHostOf(node) {
    var root = null;
    try { root = node && node.getRootNode ? node.getRootNode() : null; } catch (e) { root = null; }
    return (root && root !== node && root.host) || null;
  }

  // contains() across shadow boundaries: el.contains() sees only its own tree.
  function composedContains(outer, node) {
    for (var depth = 0; node && depth < 32; depth++) {
      if (outer === node) return true;
      try { if (outer.contains && outer.contains(node)) return true; } catch (e) { return false; }
      node = shadowHostOf(node);
    }
    return false;
  }

  // The answer "is there a BBC player on the page" lives ~2 s. It is asked by the pollTick of every
  // video without subtitles (every 0.5-2.5 s), by healDom and scan(), and on a big page
  // (YouTube) every question was a wasted walk over the whole document. A late player
  // is found no later than the answer's lifetime. A URL change (navigation without
  // reload) and a player detached from the document reset the cache at once: a stale
  // "yes" is not kept.
  var shadowPlayerCache = { doc: null, href: '', at: 0, el: null };

  function pageHref() {
    try { return String(location.href); } catch (e) { return ''; }
  }

  function hasShadowPlayer() {
    var c = shadowPlayerCache;
    var now = Date.now();
    var href = pageHref();
    if (c.doc === document && c.href === href && now - c.at >= 0 && now - c.at < CONFIG.shadowPlayerTtlMs &&
        !(c.el && c.el.isConnected === false)) return !!c.el;
    var el = null;
    try { el = document.querySelector(SHADOW_PLAYER_QUERY); } catch (e) { el = null; }
    c.doc = document; c.href = href; c.at = now; c.el = el || null;
    return !!el;
  }

  function isSmpElement(el) {
    return !!(el && typeof el.tagName === 'string' && el.tagName.indexOf('SMP-') === 0);
  }

  // div[aria-live] from the open root of the first smp-subtitles inside scope - with one
  // native query. Our node cap does not limit it: the BBC control bar
  // can be larger than the cap, and smp-subtitles is the last child of the
  // smp-video-layout root, so a node-by-node walk never reached it.
  function querySubtitleIn(scope) {
    var list = null;
    try { list = scope.querySelectorAll ? scope.querySelectorAll('smp-subtitles') : null; } catch (e) { list = null; }
    if (!list) return null;
    for (var i = 0; i < list.length; i++) {
      var subs = list[i];
      var sr = subs.shadowRoot || null;
      if (!sr) continue;   // a closed root is not visible from outside
      try { if (subs.closest && subs.closest('subtitle-translator-overlay')) continue; } catch (e) { /* continue */ }
      var inner = null;
      try { inner = sr.querySelector(SHADOW_SUBTITLE_INNER); } catch (e) { inner = null; }
      if (inner) return inner;
    }
    return null;
  }

  // The path for a page with a BBC player. The walk goes over roots, not nodes: in every
  // open root found there is one native smp-subtitles query right away, and only
  // then its nodes are iterated for roots nested deeper. So smp-subtitles
  // is found behind thousands of control-bar nodes and one level deeper than
  // expected (a wrapper around it with its own root). The cap is the same as the video scanner's
  // (shadowWalkCap): iterating querySelectorAll('*') is cheaper than a stack, and scan() on
  // this page walks as much anyway.
  function findSubtitleByRoots(start) {
    var hit = querySubtitleIn(start);
    if (hit) return hit;
    var queue = [start];
    function enter(el) {
      if (el.tagName === OVERLAY_TAG) return null;   // leave our own overlay alone
      var sr = el.shadowRoot || null;
      if (!sr) return null;                          // no root or it is closed
      try { if (el.closest && el.closest('subtitle-translator-overlay')) return null; } catch (e) { /* continue */ }
      if (el.tagName === SHADOW_SUBTITLE_HOST) {
        var inner = null;
        try { inner = sr.querySelector(SHADOW_SUBTITLE_INNER); } catch (e) { inner = null; }
        if (inner) return inner;
      }
      var found = querySubtitleIn(sr);
      if (found) return found;
      queue.push(sr);
      return null;
    }
    hit = enter(start);
    if (hit) return hit;
    var budget = CONFIG.shadowWalkCap;
    for (var q = 0; q < queue.length; q++) {
      var all = null;
      try { all = queue[q].querySelectorAll('*'); } catch (e) { all = null; }
      if (!all) continue;
      for (var i = 0; i < all.length; i++) {
        if (--budget < 0) return null;
        hit = enter(all[i]);
        if (hit) return hit;
      }
    }
    return null;
  }

  function findShadowSubtitleElement(video) {
    // Go up from the video to the outermost host.
    var top = video;
    for (var up = 0; up < 16; up++) {
      var host = shadowHostOf(top);
      if (!host) break;
      top = host;
    }
    // Video in the normal DOM and no BBC player on the page - on other sites
    // the search costs one (cached) querySelector, not a walk.
    var bbc = hasShadowPlayer();
    if (top === video && !bbc) return null;
    var start = top === video ? playerScope(video) : top;

    // A BBC player on the page (or the outermost host is an smp-* element): native
    // queries in every root. smp-toucan-player may sit in another root too -
    // then document.querySelector does not see it, but the smp-* host gives it away.
    if (bbc || isSmpElement(top)) return findSubtitleByRoots(start);

    // Another site with video in a shadow: the old node-by-node walk, without new queries.
    // A closed root is not visible from outside (shadowRoot === null) - do not go there.
    // Node cap: on someone else's heavy page the walk must not become noticeable.
    var budget = CONFIG.shadowSubtitleCap;
    var stack = [start];
    while (stack.length) {
      var el = stack.pop();
      if (--budget < 0) return null;
      if (el.tagName === OVERLAY_TAG) continue;   // leave our own overlay alone
      var sr = el.shadowRoot || null;
      if (el.tagName === SHADOW_SUBTITLE_HOST && sr) {
        var inner = null;
        try { inner = sr.querySelector(SHADOW_SUBTITLE_INNER); } catch (e) { inner = null; }
        if (inner) return inner;
      }
      var kids = el.children || [];
      for (var i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
      if (sr) {
        var inside = sr.children || [];
        for (var j = inside.length - 1; j >= 0; j--) stack.push(inside[j]);
      }
    }
    return null;
  }

  // Prime Video recreates the cue node every time. Attach to the parent: it stays in
  // place, and the layer with the buttons does not vanish between cues. The parent fits only if
  // it holds nothing but this cue.
  var PER_LINE_SELECTOR = '.atvwebplayersdk-captions-text, [data-purpose="captions-cue-text"],' +
    ' [class^="well-module--text--"], [class*=" well-module--text--"]';

  function stableCaptionNode(el, video) {
    var p = el.parentElement;
    try { if (!p || !el.matches(PER_LINE_SELECTOR)) return el; } catch (e) { return el; }
    if (p.contains(video) || looksInteractive(p, true) || holdsPlayerParts(p) || holdsPicture(p)) return el;
    return readSubtitleElement(p, true) === readSubtitleElement(el, true) ? p : el;
  }

  function isPerLineNode(el) {
    try { return el.matches(PER_LINE_SELECTOR) || !!el.querySelector(PER_LINE_SELECTOR); } catch (e) { return false; }
  }

  // These nodes do not lie next to the video (not seen live): on Udemy the line is below the player, on Disney+
  // the video is in the shadow of disney-web-player and the line is in the same shadow or outside.
  var FAR_SELECTOR = '[data-purpose="captions-cue-text"], [class^="well-module--text--"],' +
    ' [class*=" well-module--text--"], .hive-subtitle-renderer-wrapper, .TimedTextOverlay';

  function captionNodes(video) {
    var out = [].slice.call(playerScope(video).querySelectorAll(DOM_SUBTITLE_QUERY));
    var root = video.getRootNode ? video.getRootNode() : null;
    for (var depth = 0; root && root.querySelectorAll && depth < 8; depth++) {
      var far = root.querySelectorAll(FAR_SELECTOR);
      for (var i = 0; i < far.length; i++) if (out.indexOf(far[i]) === -1) out.push(far[i]);
      root = root.host ? root.host.getRootNode() : null;
    }
    return out;
  }

  function findDomSubtitleElement(video) {
    // A node from the BBC shadow tree is an exact hit, like the first selector of the list.
    var shadowEl = findShadowSubtitleElement(video);
    if (shadowEl && centeredInVideo(shadowEl, video) && !looksInteractive(shadowEl, true) &&
        !looksLikePlayerControl(shadowEl)) return shadowEl;

    var found;
    try { found = captionNodes(video); } catch (e) { return null; }

    var best = null;
    var bestRank = DOM_SUBTITLE_SELECTORS.length;
    var bestHasText = false;
    for (var j = 0; j < found.length; j++) {
      var el = found[j];
      // Selectors like [class*="subtitle"] occasionally hit the
      // "Subtitles" button in the player bar too - it must not be hidden.
      if (!nearVideo(el, video) || looksInteractive(el, el.matches(DOM_EXACT_QUERY)) ||
          looksLikePlayerControl(el)) continue;
      var rank = -1;
      for (var i = 0; i < DOM_SUBTITLE_SELECTORS.length; i++) {
        try {
          if (el.matches(DOM_SUBTITLE_SELECTORS[i])) { rank = i; break; }
        } catch (e) { /* the engine did not understand the selector - try the next one */ }
      }
      if (rank === -1) continue;
      // Rank decides first. With equal rank a node with a cue wins over an empty one:
      // it used to be simply the first in the markup.
      var hasText = !!(el.textContent || '').trim();
      // There is text inside, but we cannot read it - leave what is not ours alone.
      if (hasText && !readSubtitleElement(el, true)) continue;
      if (rank < bestRank || (rank === bestRank && hasText && !bestHasText)) {
        best = el;
        bestRank = rank;
        bestHasText = hasText;
      }
      if (bestRank === 0) break;   // nothing more exact than the first in the list will come
    }
    return best && stableCaptionNode(best, video);
  }

  // The exact node that holds a cue right now.
  function spokenExact(video) {
    var el = findDomSubtitleElement(video);
    return el && isExactCaptionNode(el) && readSubtitleElement(el, true) ? el : null;
  }

  // The closest wrapper of the node that has a video is the wrapper of this video, not of a neighbour.
  function nearestVideoIs(el, video) {
    for (var box = el.parentElement; box; box = box.parentElement) {
      if (box.querySelector('video')) return composedContains(box, video);
    }
    return true;
  }

  function sameTexts(outer, inner) {
    for (var text in outer) {
      if (text !== 'count' && text !== 'corner' && !inner[text]) return false;
    }
    return true;
  }

  // Next to el (or to its wrapper inside outer) there is one more text node, maybe still
  // empty: the second line of the cue will go there, so outer is the one to take.
  function hasTextSibling(outer, el) {
    for (; el && el !== outer; el = el.parentElement) {
      var kids = el.parentElement.children;
      for (var i = 0; i < kids.length; i++) {
        if (kids[i] !== el && /^(DIV|SPAN|P|PJSDIV)$/.test(kids[i].tagName)) return true;
      }
    }
    return false;
  }

  // Where in the frame the text of the node stands. One wrapper can hold a player notice ("18+" in a corner) and the cue
  // at the bottom. 'apart' - text at different heights of the frame, 'corner' - all of it at the top and aside, '' - looks
  // like a cue. Lines of one cue stand close together, even as separate nodes. A horizontal gap does not
  // count: that is how cues of two speakers stand. A copy for a screen reader (outside the frame or in
  // a 1x1 box) is not visible and is skipped.
  function strayText(el, video) {
    var vb = video.getBoundingClientRect();
    if (!vb.width || !vb.height) return '';
    var boxes = [];
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    var range = document.createRange();
    while (walk.nextNode()) {
      if (!walk.currentNode.nodeValue.trim()) continue;
      range.selectNodeContents(walk.currentNode);
      var b = range.getBoundingClientRect();
      if (b.right <= vb.left || b.left >= vb.right || b.bottom <= vb.top || b.top >= vb.bottom) continue;
      var box = walk.currentNode.parentElement.getBoundingClientRect();
      if (box.width <= 1 && box.height <= 1) continue;
      if (b.width && b.height) boxes.push({ left: b.left, right: b.right, top: b.top, bottom: b.bottom });
    }
    if (!boxes.length) return '';
    var all = boxes.shift();
    var gapY = vb.height * 0.2;
    for (var i = 0; i < boxes.length; i++) {
      var t = boxes[i];
      if (t.top - all.bottom > gapY || all.top - t.bottom > gapY) continue;
      all = { left: Math.min(all.left, t.left), right: Math.max(all.right, t.right), top: Math.min(all.top, t.top), bottom: Math.max(all.bottom, t.bottom) };
      boxes.splice(i, 1);
      i = -1;   // the group grew - the others may have become closer
    }
    if (boxes.length) return 'apart';
    var off = Math.abs((all.left + all.right) / 2 - (vb.left + vb.width / 2)) / vb.width;
    return off > 0.1 && all.bottom < vb.top + vb.height / 2 ? 'corner' : '';
  }

  // Fallback for players not on the list: an element inside the frame whose text changes
  // over time is the subtitles. Timestamps and containers are filtered out.
  // When a track is already shown, look for its own text in the page markup (cueText - a cue of the track,
  // null - no track): unrelated text never replaces a working track. A transcript line can match
  // once too, so two cues are required.
  function detectDomSubtitleElement(video, onFound, cueText) {
    var samples = new Map();
    var ticks = 0;
    var timer = setInterval(function () {
      ticks++;
      if (ticks > 60) { clearInterval(timer); return; }
      var want = cueText ? cueText() : null;
      if (want === '') return;

      var scope = playerScope(video);
      var candidates;
      try { candidates = scope.querySelectorAll('div, span, p, pjsdiv'); } catch (e) { return; }

      // Cap per pass: Twitch has thousands of nodes inside the player, and iterating all of them
      // every half second noticeably slowed the page by itself.
      var limit = Math.min(candidates.length, CONFIG.domProbeCap);
      var hit = null;
      for (var i = 0; i < limit; i++) {
        var el = candidates[i];
        if (el.children.length > 2) continue;
        var text = (el.textContent || '').trim();
        if (!text || text.length > 300) continue;
        if (want !== null && squash(text) !== want) continue;
        if (/^\d{1,2}:\d{2}/.test(text)) continue;
        if (!looksLikeSubtitleText(text)) continue;
        if (looksInteractive(el)) continue;
        if (!insideVideo(el, video)) continue;
        if (!horizontallyCentered(el, video)) continue;

        var seen = samples.get(el);
        if (!seen) { seen = {}; seen.count = 0; samples.set(el, seen); }
        // A notice and a cue at once - this text does not count. The node is not rejected: a single cue
        // with the second speaker at the top of the frame looks the same.
        var stray = strayText(el, video);
        if (stray === 'apart') continue;
        // The top corner holds both notices (Prime shows three in a row) and cues pushed to the edge:
        // wait for more different texts.
        if (stray === 'corner') seen.corner = true;
        if (!seen[text]) { seen[text] = 1; seen.count++; }
        if (seen.count < (want !== null ? 2 : seen.corner ? 5 : 3)) continue;
        // A wrapper comes before the subtitles themselves in the markup and collects the same texts. Take
        // the innermost node with the same cues: the smaller it is, the less unrelated content
        // is hidden with it. Nodes with parts of the player inside are not taken at all.
        if (hit && !(hit.contains(el) && sameTexts(samples.get(hit), seen) && !hasTextSibling(hit, el))) continue;
        if (holdsPlayerParts(el) || !readSubtitleElement(el, true)) continue;
        hit = el;
      }
      if (hit) { clearInterval(timer); onFound(hit); return; }
      // Half a second is not about saving work but about the sampling rate: less often
      // risks resonance with the cue change period and seeing
      // one and the same text every other time instead of three different ones.
    }, 500);

    return function () { clearInterval(timer); };
  }

  /* ======================= 3. tokenizer ======================= */

  // Hebrew vowel points and cantillation marks are not letters but marks (\p{M}): without them in
  // the class "שָׁלוֹם" fell apart into "ש", "לו", "ם", and each fragment went to
  // translation. Videos for Hebrew learners commonly have vowel points in subtitles.
  // Only the Hebrew range: marks of other scripts are not touched here.
  var HE_MARKS = '\\u0591-\\u05BD\\u05BF\\u05C1\\u05C2\\u05C4\\u05C5\\u05C7';

  var WORD_RE = (function () {
    try {
      return new RegExp("[\\p{L}\\p{N}" + HE_MARKS + "]+(?:['’\\-][\\p{L}\\p{N}" + HE_MARKS + "]+)*", 'gu');
    } catch (e) {
      return /[A-Za-z0-9À-ɏ]+(?:['’\-][A-Za-z0-9À-ɏ]+)*/g;
    }
  })();

  // A cue is cut into tokens by this expression, not WORD_RE: "45,000" fell apart
  // into two clickable words "45" and "000", and each went to translation separately.
  // A period, comma, colon and slash glue a token only between
  // digits (1.5, 3,5, 10:30, 1/2), a currency sign only before a digit ($1,200),
  // percent only after it (50%). "e.g." and "U.S." are cut as before.
  // Gershayim and geresh between Hebrew letters are part of the word: the abbreviations צה"ל, ארה"ב,
  // עו"ד are written with a straight quote or ״, and "בארה"ב" fell apart into "בארה" and "ב".
  var TOKEN_RE = (function () {
    try {
      var w = "[\\p{L}\\p{N}" + HE_MARKS + "]+";
      return new RegExp("(?:[$€£¥₽₴₹](?=\\p{N}))?" + w +
        "(?:['’\\-]" + w + "|(?<=\\p{N})[.,:/]\\p{N}+|(?<=[\\u05D0-\\u05EA" + HE_MARKS + "])[\"\\u05F3\\u05F4](?=[\\u05D0-\\u05EA])" + w + ")*" +
        "(?:(?<=\\p{N})[%‰€₽₴])?", 'gu');
    } catch (e) {
      return WORD_RE;
    }
  })();

  var HAS_LETTER_RE = (function () {
    try { return new RegExp('\\p{L}', 'u'); } catch (e) { return /[A-Za-zÀ-ɏ]/; }
  })();

  // A sign that glues its neighbour into one word. A Japanese or Chinese letter
  // is not: there a neighbouring letter is no sign of "middle of a word", the boundaries are set by
  // Segmenter (see tokenize and syncPhraseMarks).
  function isWordChar(ch) {
    if (!ch || isCjkChar(ch)) return false;
    WORD_RE.lastIndex = 0;
    var m = WORD_RE.exec(ch);
    return !!m && m.index === 0 && m[0].length === ch.length;
  }

  function isCjkChar(ch) {
    return !!ch && !!CJK_RE && CJK_RE.test(ch) && HAS_LETTER_RE.test(ch);
  }

  // Japanese and Chinese are written without spaces: TOKEN_RE returned "私は学生です" as one
  // word, and a hover translated the whole line. A piece with ideographs or kana is
  // cut by Intl.Segmenter (ICU dictionary), the rest of the same piece - Latin,
  // numbers - as before. No Segmenter - whole as before. Thai and other
  // scripts without spaces are not included yet.
  var CJK_RE = null;
  var CJK_RUN_RE = null;
  var KANA_RE = null;
  try {
    CJK_RE = new RegExp('[\\p{scx=Han}\\p{scx=Hira}\\p{scx=Kana}]', 'u');
    CJK_RUN_RE = new RegExp('[\\p{scx=Han}\\p{scx=Hira}\\p{scx=Kana}]+', 'gu');
    // Script, not Script_Extensions: 。、「」【】 have Hira/Kana in scx, and almost any
    // Chinese line with punctuation would be cut as Japanese.
    KANA_RE = new RegExp('[\\p{sc=Hira}\\p{sc=Kana}]', 'u');
  } catch (e) { /* old engine - no segmentation */ }

  var cjkSegmenters = {};

  // Segmentation language: kana - Japanese; only ideographs - Japanese if the track
  // says so, otherwise Chinese. The track language may be a guess, while kana never occurs
  // in Chinese, so kana is stronger. null - nothing to segment with.
  function cjkSegmenter(line, lang) {
    var l = KANA_RE.test(line) || String(lang || '').toLowerCase().split(/[-_]/)[0] === 'ja' ? 'ja' : 'zh';
    if (Object.prototype.hasOwnProperty.call(cjkSegmenters, l)) return cjkSegmenters[l];
    var seg = null;
    try {
      if (typeof Intl === 'object' && Intl && typeof Intl.Segmenter === 'function') {
        seg = new Intl.Segmenter(l, { granularity: 'word' });
      }
    } catch (e) { seg = null; }
    cjkSegmenters[l] = seg;
    return seg;
  }

  function pushToken(tokens, text) {
    if (HAS_LETTER_RE.test(text)) tokens.push({ word: true, text: text });
    else tokens.push({ word: false, number: true, text: text });
  }

  function pushGap(tokens, text) {
    var prev = tokens[tokens.length - 1];
    if (prev && !prev.word && !prev.number) prev.text += text;
    else tokens.push({ word: false, text: text });
  }

  // A TOKEN_RE token with ideographs: script pieces by Segmenter words, the pieces
  // between them ("iPhone", "2024", "COVID-19") as one token, as before.
  // An apostrophe or a hyphen next to an ideograph ("東京-style") is not part of the word.
  function splitCjk(tokens, text, seg) {
    var last = 0;
    var m;
    function plain(piece) {
      var edge = /^(['’\-]*)([\s\S]*?)(['’\-]*)$/.exec(piece);
      if (edge[1]) pushGap(tokens, edge[1]);
      if (edge[2]) pushToken(tokens, edge[2]);
      if (edge[3]) pushGap(tokens, edge[3]);
    }
    CJK_RUN_RE.lastIndex = 0;
    while ((m = CJK_RUN_RE.exec(text)) !== null) {
      if (m.index > last) plain(text.slice(last, m.index));
      var parts;
      try { parts = Array.from(seg.segment(m[0])); } catch (e) { parts = [{ segment: m[0], isWordLike: true }]; }
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].isWordLike) pushToken(tokens, parts[i].segment);
        else pushGap(tokens, parts[i].segment);
      }
      last = m.index + m[0].length;
    }
    if (last < text.length) plain(text.slice(last));
  }

  // A number without a single letter (45,000 / 1.5 / 10:30 / 2024-25 / $1,200 / 50%) is
  // one token but not a word: there is no reason to translate it, or to click it.
  // "1990s", "4th" and "COVID-19" contain letters and stay words.
  // lang - the track language if known: decides between Japanese and Chinese segmentation.
  function tokenize(line, lang) {
    var tokens = [];
    var last = 0;
    var m;
    var seg = CJK_RE && CJK_RE.test(line) ? cjkSegmenter(line, lang) : null;
    TOKEN_RE.lastIndex = 0;
    while ((m = TOKEN_RE.exec(line)) !== null) {
      if (m[0].length === 0) { TOKEN_RE.lastIndex++; continue; }
      if (m.index > last) tokens.push({ word: false, text: line.slice(last, m.index) });
      if (seg && CJK_RE.test(m[0])) splitCjk(tokens, m[0], seg);
      else pushToken(tokens, m[0]);
      last = m.index + m[0].length;
    }
    if (last < line.length) tokens.push({ word: false, text: line.slice(last) });
    return tokens;
  }

  /* ======================= 4. overlay-renderer ======================= */

  var STYLE = [
    ':host { all: initial; }',
    // all: initial also resets color-scheme: the select list opened as a white window
    // over the frame, and empty checkboxes and the unfilled part of sliders were light.
    // Duplicate it on .root: the :host rule loses to the rules of the outer tree,
    // and the page cannot reach .root.
    //
    // The whole overlay theme comes from here too: the colors below use light-dark(),
    // which picks by the used color-scheme. Without a user choice - as in the
    // system, with a choice - as chosen. The order "dark light" makes it dark where
    // the system said nothing: the overlay lies on the video frame, and that is its home.
    ':host, .root { color-scheme: dark light; }',
    '.root[data-theme="light"] { color-scheme: light; }',
    '.root[data-theme="dark"] { color-scheme: dark; }',

    '.root { position: absolute; left: 0; top: 0; right: 0; bottom: 0;',
    '  pointer-events: none; overflow: visible;',
    '  font-family: system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }',

    '.box { position: absolute; left: 50%; bottom: max(9%, 56px); transform: translateX(-50%);',
    '  width: max-content; max-width: 92%; display: flex; flex-direction: column;',
    '  align-items: center; gap: 0.18em; }',
    // gap in em is computed from the element's own font-size, and .box does not set one: after
    // all: initial it is medium, that is 16px, and the gap froze at 2.9px for sizes
    // from 8 to 83px. Compute it from --st-font, like the other cue paddings.
    '.box { gap: calc(var(--st-font, 24px) * 0.18); }',

    // Optical tracking: 1em in calc comes from the element's own font-size,
    // so one formula gives +0.22px at 8px and -1.65px at 83px. It is written in each
    // rule separately: what is inherited is the value already computed in px, wrong for another size.
    // Leading goes inverse to size: the larger the text, the tighter the lines.
    // It used to be the other way round - 1.3 for the cue against 1.28 for a translation half the size.
    // The backdrop and the halo flip together with the text: subtitle readability over
    // an arbitrary frame relies not on the letter color but on a contrasting plate
    // around them. In the light theme that is a white plate and a white halo.
    '.line { color: light-dark(#16171a, #fff); font-size: var(--st-font, 24px); font-weight: 600; line-height: 1.22;',
    '  letter-spacing: calc((17px - 1em) * 0.025);',
    '  text-align: center; white-space: pre-wrap; overflow-wrap: break-word;',
    // The factor 1.7 is not decoration: a white plate over a dark frame at the same
    // alpha gives a mid grey, and dark text gets lost on it. Zero stays
    // zero, the top caps at one by itself - the browser clips alpha above 1.
    '  background: light-dark(rgba(255,255,255,calc(var(--st-bg, 0.45) * 1.7)),',
    '    rgba(0,0,0,var(--st-bg, 0.45)));',
    '  border-radius: 0.18em; padding: 0.06em 0.4em;',
    '  text-shadow: 0 1px 3px light-dark(rgba(255,255,255,0.95), rgba(0,0,0,0.95)),',
    '    0 0 2px light-dark(rgba(255,255,255,0.9), rgba(0,0,0,0.9));',
    '  user-select: none; -webkit-user-select: none; }',   // drag our own selection with the mouse, not the native one
    '.line:empty { display: none; }',

    '.word { pointer-events: auto; cursor: help; border-radius: 0.12em;',
    '  transition: background-color 90ms linear, box-shadow 90ms linear; }',
    // The hover fill is white, not gold: 32% gold over a dark backdrop
    // gives khaki, not gold. The accent is carried by the underline, while solid gold
    // stays the sign of a state (.saved, .phr, .sel) and does not compete with hover.
    // 0.26 was picked by lightness - the same as the old fill gave.
    // The hover fill raises lightness on dark and lowers it on light:
    // both mean "under the cursor", not some new color.
    '.word:hover, .word[data-active="1"] { background: light-dark(rgba(0,0,0,0.14), rgba(255,255,255,0.26));',
    '  box-shadow: inset 0 -0.09em 0 light-dark(#462f00, rgba(255,209,64,0.9)); }',
    // Gold as a state sign does not read on a white plate - take its dark
    // role. Darker than the --accent-text of the extension pages: the YouTube plate in the light
    // theme is translucent white over a dark frame, about #c7c8cb, and the previous
    // step gave 1.6:1 for the mark and 3.1:1 for the caption on it (1.15). The step
    // #674700 / #462f00 keeps 3:1 for marks and 4.5:1 for text while staying yellow.
    '.word.saved { box-shadow: inset 0 -0.14em 0 light-dark(rgba(70,47,0,0.6), rgba(255,209,64,0.55)); }',
    // A rare word is marked barely visibly: they can be a third of a line, and bold
    // marking would turn subtitles into a mess.
    '.word.rare { text-decoration: underline dotted light-dark(rgba(20,105,180,0.8), rgba(130,200,255,0.75));',
    '  text-underline-offset: 0.18em; }',
    '.word.rare.saved, .word.rare.phr { text-decoration: none; }',
    // The translation over a rare word is a caption in the frame above it, not in the line: the cue
    // width does not change when the translation arrives half a second later, and the line does not
    // jump. Increased leading keeps room for captions while the option is on.
    '.root[data-rg="1"] .line { line-height: 1.9; padding-top: 0.2em; }',
    '.word.rg { position: relative; }',
    '.word.rg[data-gloss]::before { content: attr(data-gloss); position: absolute; left: 50%; bottom: 88%;',
    '  transform: translateX(-50%); white-space: nowrap; pointer-events: none;',
    '  font-size: 0.46em; font-weight: 600; line-height: 1.1; letter-spacing: 0;',
    '  color: light-dark(#1d5f96, #9fd2ff); }',
    // words of a saved phrase are underlined as one whole - dotted, to tell them from words
    '.word.phr { box-shadow: none;',
    '  background-image: linear-gradient(90deg, light-dark(rgba(70,47,0,0.8), rgba(255,209,64,0.75)) 60%, transparent 60%);',
    '  background-size: 0.4em 0.14em; background-repeat: repeat-x; background-position: 0 100%; }',
    // The space between words belongs to no span, and a 0.13em halo was not enough
    // to cover it: a selection read as three buttons. Stretch the background
    // to the right of a word whose next word is selected too - the neighbour redraws
    // itself on top, so overshooting is safe and does not depend on the font.
    // The color is opaque on purpose: a translucent layer at the joint would land twice and give
    // a light thread instead of an even band. #ecc23c is what the old
    // rgba(255,209,64,0.92) blended to over a dark backdrop.
    '.word.sel, .word.sel:hover { background: #ecc23c; color: #16171a;',
    '  box-shadow: 0 0 0 0.13em #ecc23c; text-shadow: none; }',
    // Do not stretch outward: a period and a comma are separate text nodes of the cue, they
    // would stay white on yellow.
    '.word.sel:has(+ .word.sel) { padding-right: 0.5em; margin-right: -0.5em; }',
    // While a selection is being dragged, the fill must stay under the cursor, not chase
    // it. It is not only lag: at the joint the neighbour's background lies over the
    // stretched padding-right, and the translucent phase of the transition gives exactly the
    // light thread the selection color above was made opaque for.
    // The transition is turned off on the root, not on .word.sel: a transition is taken from the style after
    // the change, so a rule on .sel would remove the appearing but not the disappearing,
    // and it is the backward drag that is noticeable.
    '.root[data-selecting="1"] .word { transition: none; }',

    // the translation caption next to a saved word (the "Translation next to saved words" option)
    '.gloss { color: light-dark(#674700, #ffd140); font-size: 0.55em; font-weight: 700;',
    '  letter-spacing: calc((17px - 1em) * 0.025);',
    '  margin: 0 0.12em 0 0.34em; vertical-align: 0.22em; white-space: nowrap; opacity: 0.95; }',
    '.gloss:empty { display: none; }',
    // a phrase caption can be a whole sentence (Alt+A) - it may wrap
    '.gloss.ph { white-space: normal; }',
    // a phrase covering the whole cue - its translation on a separate line under it
    '.gloss.blk { display: block; margin: 0.06em 0 0.02em; vertical-align: baseline; font-size: 0.6em; }',

    '.translation { color: light-dark(#674700, #ffe4a3); font-size: calc(var(--st-font, 24px) * 0.72); font-weight: 500;',
    '  line-height: 1.32; letter-spacing: calc((17px - 1em) * 0.025);',
    '  text-align: center; white-space: pre-wrap; max-width: 100%;',
    '  background: light-dark(rgba(255,255,255,calc(var(--st-bg, 0.45) * 1.7)),',
    '    rgba(0,0,0,var(--st-bg, 0.45)));',
    '  border-radius: 0.18em; padding: 0.06em 0.4em;',
    '  text-shadow: 0 1px 3px light-dark(rgba(255,255,255,0.95), rgba(0,0,0,0.95)); }',
    '.translation:empty { display: none; }',
    // The radius was set in em and computed from the element's own size, and the translation is
    // 0.72 times smaller than the cue - the lower plate came out noticeably sharper than the upper one.
    // Compute from the shared --st-font: two plates of one material stand side by side.
    '.line, .translation { border-radius: calc(var(--st-font, 24px) * 0.18); }',

    // The tooltip is a small surface: weaker blur, smaller shadow, thinner rim.
    // The light top rim is light catching the edge of the material; without it
    // a translucent plate looks like a hole, not an object over the frame.
    '.tip { position: absolute; left: 0; top: 0; pointer-events: none; opacity: 0;',
    '  max-width: min(70%, 460px); box-sizing: border-box; color: light-dark(#16171a, #f6f6f7);',
    // A surface smaller than the panel - and a lighter material: weaker blur, thinner rim.
    '  background: light-dark(rgba(255,255,255,0.90), rgba(24,24,27,0.76));',
    '  -webkit-backdrop-filter: blur(20px) saturate(170%);',
    '  backdrop-filter: blur(20px) saturate(170%);',
    '  border: 1px solid light-dark(rgba(0,0,0,0.10), rgba(255,255,255,0.12));',
    '  border-radius: 12px; padding: 9px 12px; text-align: left;',
    // The rim on the top edge is an inset shadow, as on the panel. A pseudo-element with
    // inset: 0 0 auto stretched over the full width and stuck out past the rounding one pixel
    // below the edge: at a height of 1px border-radius collapses to zero, and the tooltip's
    // overflow is visible. An inset shadow is clipped by the rounding itself.
    '  box-shadow: inset 0 1px 0 light-dark(rgba(255,255,255,0.9), rgba(255,255,255,0.18)),',
    '    0 8px 24px light-dark(rgba(0,0,0,0.16), rgba(0,0,0,0.55)),',
    '    0 2px 6px light-dark(rgba(0,0,0,0.10), rgba(0,0,0,0.35));',
    // Grows out of the word instead of fading in from nowhere, like the panel from under the gear;
    // positionTip sets the origin.
    // The base rule is the state the tooltip returns to, so
    // 90ms here is about leaving. The tooltip is dismissed by the cursor leaving, that is, the decision is
    // already made and there is nothing left to read; the same resolution as the toast below.
    '  transform: scale(0.94); transform-origin: 50% 100%;',
    '  transition: opacity 90ms cubic-bezier(0.32, 0.72, 0, 1),',
    '    transform 90ms cubic-bezier(0.32, 0.72, 0, 1);',
    '  font-size: max(13px, calc(var(--st-font, 24px) * 0.6)); line-height: 1.35; }',
    // Arrival is kept at 150ms: the tooltip follows a cursor moving over words, and
    // its growth out of the word must be visible - otherwise it is unclear what it
    // belongs to. A smaller surface than the panel, the same curve for the whole overlay.
    '.tip[data-show="1"] { opacity: 1; transform: none;',
    '  transition: opacity 150ms cubic-bezier(0.32, 0.72, 0, 1),',
    '    transform 150ms cubic-bezier(0.32, 0.72, 0, 1); }',
    '.tip-src { font-size: 0.82em; color: light-dark(#6a6f76, #adb2b9); font-weight: 500;',
    '  letter-spacing: calc((17px - 1em) * 0.03); }',
    '.tip-dst { font-size: 1.06em; font-weight: 650; color: light-dark(#101114, #fff); margin-top: 2px;',
    '  letter-spacing: calc((17px - 1em) * 0.025); overflow-wrap: break-word; }',
    '.tip-phrase { margin-top: 7px; padding-top: 7px;',
    '  border-top: 1px solid light-dark(rgba(0,0,0,0.10), rgba(255,255,255,0.1));',
    '  font-size: 0.85em; color: light-dark(#2c2f34, #d2d6da); }',
    '.tip-phrase:empty { display: none; }',
    // 1.21: other translations of the word - under the main one, smaller and quieter, without captions.
    '.tip-alts { margin-top: 3px; font-size: 0.82em; color: light-dark(#3a3d42, #d0d4d9); }',
    '.tip-alt { overflow-wrap: break-word; }',
    // "By meaning" is the only clickable thing in the tooltip: the tooltip itself has
    // pointer-events: none, otherwise it would catch a cursor moving over words.
    // A closed tooltip is only transparent and lives in the DOM until the next word - its
    // button must not catch clicks on the video (pause) or the cursor.
    '.tip:not([data-show="1"]) .tip-sense { pointer-events: none; visibility: hidden; }',
    '.tip-sense:disabled { cursor: progress; opacity: 0.6; }',
    '.tip-sense { pointer-events: auto; margin-top: 7px; font: inherit; font-size: 0.78em; cursor: pointer;',
    '  padding: 2px 9px; border-radius: 7px; color: inherit;',
    '  background: light-dark(rgba(0,0,0,0.05), rgba(255,255,255,0.1));',
    '  border: 1px solid light-dark(rgba(0,0,0,0.16), rgba(255,255,255,0.2)); }',
    '.tip-wait { font-weight: 500; font-size: 0.92em; }',
    // The language list in a tooltip that will get no translation: it catches the cursor like the "by meaning" button.
    '.tip:not([data-show="1"]) .tip-lang { pointer-events: none; visibility: hidden; }',
    '.tip-lang { pointer-events: auto; display: flex; align-items: center; gap: 8px; margin-top: 7px; font-size: 0.82em; }',
    '.tip-lang select { font: inherit; max-width: 100%; min-width: 0; padding: 3px 6px; border-radius: 7px; cursor: pointer;',
    '  color: light-dark(#16171a, #f6f6f7); background: light-dark(#fff, #2c2c31);',
    '  border: 1px solid light-dark(rgba(0,0,0,0.25), rgba(255,255,255,0.3)); }',
    '.tip-err { color: light-dark(#b3341f, #ffb4a2); font-weight: 500; font-size: 0.92em; }',
    // The key legend is a service line, not content. In yellow it out-shouted
    // the word's own translation, and in grey it was on par with .tip-src: the same #adb2b9
    // and almost the same size, and the eye read it like the word itself. The lowest tier
    // in the tooltip: smaller and dimmer, but set off by a larger margin.
    // pretty keeps the last line from being left with one word.
    '.tip-note { margin-top: 7px; color: light-dark(#7c828a, #8c9199); font-size: 0.7em; text-wrap: pretty; }',

    '.controls { position: absolute; top: 10px; right: 10px; display: flex; gap: 6px;',
    '  align-items: center; }',
    // The buttons and the panel move between frame corners together: the panel always "grows" from under
    // the gear, so each corner has its own origin.
    '.root[data-corner="tl"] .controls { left: 10px; right: auto; }',
    '.root[data-corner="bl"] .controls { left: 10px; right: auto; top: auto; bottom: 10px; }',
    '.root[data-corner="br"] .controls { top: auto; bottom: 10px; }',
    // The two buttons stood in one row with different heights: .gear added a border
    // to its 26px and came out at 28px, while .toggle made 25px from font and padding.
    // Set the outer height for both at once.
    '.toggle, .gear { position: relative; box-sizing: border-box; height: 26px;',
    // The chip is the smallest surface: weak blur, thinner rim, smaller shadow.
    // The fill stays dark though: the frame under the button can be anything.
    '  pointer-events: auto; color: light-dark(#16171a, #fff);',
    '  background: light-dark(rgba(255,255,255,0.82), rgba(0,0,0,0.52));',
    '  -webkit-backdrop-filter: blur(12px) saturate(160%);',
    '  backdrop-filter: blur(12px) saturate(160%);',
    '  border: 1px solid light-dark(rgba(0,0,0,0.16), rgba(255,255,255,0.24));',
    '  border-radius: 999px; cursor: pointer;',
    '  opacity: 0; transition: opacity 150ms linear, transform 90ms ease-out; user-select: none;',
    // Over a light frame the button has nothing to separate it from the picture. The shadow is small:
    // the chip must not float as high as the settings panel.
    '  box-shadow: 0 2px 8px light-dark(rgba(0,0,0,0.22), rgba(0,0,0,0.45));',
    '  text-shadow: 0 1px 2px light-dark(rgba(255,255,255,0.75), rgba(0,0,0,0.65));',
    '  font: 700 11px/1 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }',
    '.toggle { letter-spacing: 0.1em; padding: 0 11px; }',
    '.gear { width: 26px; font-size: 13px; padding: 0; }',
    '.root[data-hover="1"] .toggle, .root[data-hover="1"] .gear,',
    '.root[data-panel="1"] .toggle, .root[data-panel="1"] .gear,',
    // :focus kept the button lit with a ring on it after a normal mouse click -
    // until the end of the film. :focus-visible shows them to keyboard users.
    '.toggle:hover, .gear:hover, .toggle:focus-visible, .gear:focus-visible { opacity: 0.95; }',
    // The ring lies over an arbitrary frame: on a light or yellow shot a yellow
    // outline disappears. A dark halo wider than the ring gives it its own background, and
    // the contrast stops depending on what is on screen. The shadow from the line
    // above is repeated: box-shadow replaces, it does not add.
    '.toggle:focus-visible, .gear:focus-visible {',
    '  outline: 2px solid light-dark(#8a6100, #ffd140); outline-offset: 2px;',
    '  box-shadow: 0 2px 8px light-dark(rgba(0,0,0,0.22), rgba(0,0,0,0.45)),',
    '    0 0 0 6px light-dark(rgba(255,255,255,0.8), rgba(0,0,0,0.6)); }',
    // A press responds immediately, not when the mode changes or the panel opens.
    // opacity is not touched here: the [data-hover] rule is more specific and would win anyway.
    '.toggle:active, .gear:active { transform: scale(0.94);',
    '  background: light-dark(rgba(255,255,255,0.92), rgba(0,0,0,0.82)); }',
    // The tap zone is slightly wider than the button, but only while the buttons are visible: at opacity 0 they
    // catch clicks anyway, and a permanent halo would turn the frame corner into a dead zone
    // and cover the player's own buttons. Horizontally -3px: the 6px gap between
    // buttons is split in half, not taken twice.
    '.root[data-hover="1"] .toggle::after, .root[data-hover="1"] .gear::after,',
    '.root[data-panel="1"] .toggle::after, .root[data-panel="1"] .gear::after {',
    '  content: ""; position: absolute; inset: -8px -3px; }',

    // max-height is required: a 384px panel did not fit into a 360p frame,
    // and the bottom rows ("Reset settings") ended up outside the player.
    '.panel { position: absolute; top: 46px; right: 10px; display: none; pointer-events: none;',
    '  width: 268px; max-width: calc(100% - 20px); box-sizing: border-box; padding: 11px 13px;',
    '  max-height: calc(100% - 56px); overflow-y: auto; overscroll-behavior: contain;',
    '  scrollbar-width: thin;',
    '  scrollbar-color: light-dark(rgba(0,0,0,0.28), rgba(255,255,255,0.3)) transparent;',
    // The panel is the largest overlay surface, and its material is the densest:
    // stronger blur than the tooltip, deeper shadow. Saturation goes up together
    // with the blur - otherwise the frame under the glass fades to grey.
    '  color: light-dark(#1c1c1e, #f2f3f5);',
    '  background: light-dark(rgba(255,255,255,0.88), rgba(24,24,27,0.72));',
    '  -webkit-backdrop-filter: blur(30px) saturate(180%);',
    '  backdrop-filter: blur(30px) saturate(180%);',
    '  border: 1px solid light-dark(rgba(0,0,0,0.10), rgba(255,255,255,0.12)); border-radius: 14px;',
    // The rim on the top edge of the glass is an inset shadow, not a separate layer:
    // a pseudo-element inside the scroller moved with the content and read as
    // a random rule above "LANGUAGES". The shadow is drawn on the border box, is not affected
    // by scrolling and follows the corner radius.
    '  box-shadow: inset 0 1px 0 light-dark(rgba(255,255,255,0.9), rgba(255,255,255,0.18)),',
    '    0 18px 48px light-dark(rgba(0,0,0,0.18), rgba(0,0,0,0.62)),',
    '    0 4px 12px light-dark(rgba(0,0,0,0.10), rgba(0,0,0,0.42));',
    '  text-align: left;',
    '  font: 500 12px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;',
    // The panel grows from under the gear instead of appearing in one frame.
    // display in the transition list (allow-discrete) keeps it visible
    // while it closes; clicks during that time go to the player - see pointer-events above.
    '  opacity: 0; transform: scale(0.96) translateY(-4px); transform-origin: top right;',
    // The material arrives instead of fading in: scale and opacity follow one
    // curve - fast start, long soft settle.
    // It leaves faster than it arrives - the same rule as the tooltip and the toast
    // below: opening the panel is still a decision, closing it is already decided, and the frame under the glass
    // is waiting. There is no reason to hold 268px of blur for extra frames. One rule for the whole
    // overlay: leaving is one step below arriving on the same 90/150/190 ladder -
    // panel 190 -> 150, tooltip and toast 150 -> 90. Each state keeps its own
    // numbers: the browser takes the transition from the style it is going to,
    // so closing reads this rule and opening reads its own.
    '  transition: opacity 150ms cubic-bezier(0.32, 0.72, 0, 1),',
    '    transform 150ms cubic-bezier(0.32, 0.72, 0, 1),',
    '    display 150ms allow-discrete; }',
    // display is not needed in the opening list: it switches immediately anyway, and
    // allow-discrete is needed only on closing - which has its own rule.
    '.root[data-panel="1"] .panel { display: block; opacity: 1; transform: none;',
    '  pointer-events: auto;',
    '  transition: opacity 190ms cubic-bezier(0.32, 0.72, 0, 1),',
    '    transform 190ms cubic-bezier(0.32, 0.72, 0, 1); }',
    '.root[data-corner="tl"] .panel { left: 10px; right: auto; transform-origin: top left; }',
    '.root[data-corner="tr"] .panel { transform-origin: top right; }',
    '.root[data-corner="bl"] .panel { left: 10px; right: auto; top: auto; bottom: 46px;',
    '  transform-origin: bottom left; }',
    '.root[data-corner="br"] .panel { top: auto; bottom: 46px; transform-origin: bottom right; }',
    // At the bottom the panel slides down from under the button, not top-down.
    '.root[data-corner="bl"] .panel, .root[data-corner="br"] .panel {',
    '  transform: scale(0.96) translateY(4px); }',
    // An open panel must reach the zero transform in the bottom corners too:
    // the corner rule weighs as much as the open state and comes later -
    // it won the tie, and the panel stayed at 0.96 and 4px below its place.
    '.root[data-corner="bl"][data-panel="1"] .panel,',
    '.root[data-corner="br"][data-panel="1"] .panel { transform: none; }',
    // A row had no height of its own, and the tallest control set the grid step: rows
    // with a select stood at 34px, the rest at 23px - within one group. 26px is
    // the same height as the .toggle/.gear chips, the panel and the buttons are on one grid.
    '.prow { display: flex; align-items: center; min-height: 26px; gap: 8px; margin: 0; }',
    '.prow > span { flex: 1 1 auto; color: light-dark(#45484d, #c9cdd2); }',
    '.prow > b { flex: 0 0 44px; text-align: right; color: light-dark(#16171a, #fff); font-weight: 600; }',
    // Tabular digits: the value is rewritten on every pixel of a drag, and in
    // proportional figures (system-ui on macOS is SF) "1" is narrower than "0", the line
    // was re-measured, and the number jittered exactly when people look at it.
    '.prow > b { font-variant-numeric: tabular-nums; }',
    // min-width: 0 is required: range has its own min-content width (~129px), and without it
    // flex-basis is ignored - the "Backdrop" row stuck out of the panel together with its value.
    '.prow input[type=range] { flex: 0 0 84px; min-width: 0; accent-color: #ffd140; margin: 0; }',
    // The checkbox is drawn by us: accent-color paints only the checked state, and
    // the empty square stayed native - white and the brightest object on
    // the dark glass. Fill and border are the same as for select and .mini below.
    '.prow input[type=checkbox] { appearance: none; -webkit-appearance: none;',
    '  flex: 0 0 auto; display: inline-grid; place-content: center;',
    '  box-sizing: border-box; width: 15px; height: 15px; margin: 0;',
    '  background: light-dark(rgba(0,0,0,0.04), rgba(255,255,255,0.08));',
    '  border: 1px solid light-dark(rgba(0,0,0,0.16), rgba(255,255,255,0.18));',
    '  border-radius: 5px; cursor: pointer;',
    '  transition: background-color 90ms ease-out, border-color 90ms ease-out; }',
    // The check mark is a pseudo-element border, transparent when unchecked: toggling
    // is then a color transition, not a node appearing, and the row layout is not recalculated.
    '.prow input[type=checkbox]::after { content: ""; width: 3px; height: 7px;',
    '  margin-top: -1px; border: solid transparent; border-width: 0 2px 2px 0;',
    '  transform: rotate(45deg); }',
    '.prow input[type=checkbox]:hover { background: light-dark(rgba(0,0,0,0.08), rgba(255,255,255,0.14)); }',
    '.prow input[type=checkbox]:checked { background: #ffd140; border-color: #ffd140; }',
    '.prow input[type=checkbox]:checked::after { border-color: #16171a; }',
    // The switch is as in the popup (ui.css, role="switch"): a panel setting applies
    // immediately, it is a toggle, not a mark in a list. Off - outline and a dot on the left,
    // on - yellow fill and a dark dot on the right, the dot larger. Smaller than in the
    // popup (30x18): panel text is 12px, and at 30px "Translation next to saved words and phrases"
    // wrapped to a second line. The outline is denser than the select rim: under the glass the frame is
    // sometimes white, sometimes black, it keeps 3:1 against both.
    '.prow input[type=checkbox][role=switch] { width: 26px; height: 16px; border-radius: 999px;',
    '  border: 1.5px solid light-dark(rgba(0,0,0,0.55), rgba(255,255,255,0.6)); }',
    '.prow input[type=checkbox][role=switch]::after { width: 10px; height: 10px; margin: 0; border: 0;',
    '  border-radius: 50%; background: light-dark(#45484d, #c9cdd2); transform: none;',
    '  translate: -5px 0; scale: 0.84;',
    '  transition: translate 190ms cubic-bezier(0.32, 0.72, 0, 1), scale 190ms cubic-bezier(0.32, 0.72, 0, 1),',
    '    background-color 90ms linear; }',
    // The row is a label, hovering the caption highlights the switch too.
    '.prow.chk:hover > input[type=checkbox]:not(:checked) {',
    '  background: light-dark(rgba(0,0,0,0.08), rgba(255,255,255,0.14)); }',
    '.prow.chk:hover > input[type=checkbox][role=switch]:not(:checked)::after { background: light-dark(#16171a, #fff); }',
    // The Chromium flag "Auto Dark Mode for Web Contents" with the browser in light mode
    // paints backgrounds brighter than 205 (0.299R + 0.587G + 0.114B) with its filter: #ffd140 has
    // brightness 206, and a switch that was on became an olive "grey on". The mode shows
    // as the combination "system light, but light-dark() dark" - there the fill is #ffd040
    // (brightness 205, the filter leaves it alone), hover without lightening. CSS cannot tell an
    // explicitly chosen dark theme from the flag, so it stays as it was. Squares are not touched:
    // the filter would lighten the check mark and it would vanish on yellow. As in ui.css.
    '.root { --sw-on: #ffd140; --sw-on-hi: #ffdb66; }',
    '@media (prefers-color-scheme: light) { .root:not([data-theme="dark"]) {',
    '  --sw-on: light-dark(#ffd140, #ffd040); --sw-on-hi: light-dark(#ffdb66, #ffd040); } }',
    '.root[data-theme="light"] { --sw-on: light-dark(#ffd140, #ffd040); --sw-on-hi: light-dark(#ffdb66, #ffd040); }',
    '.prow input[type=checkbox][role=switch]:checked { background: var(--sw-on); border-color: var(--sw-on); }',
    '.prow input[type=checkbox][role=switch]:checked::after { background: #16171a; translate: 5px 0; scale: 1; }',
    // 1.20: a switch that is on never fades - even when disabled: why it is
    // unavailable is said by the line under the row, not by the color. On a white frame yellow gives 1.45:1,
    // so the light theme gets an inner rim; hovering an "on" switch makes the yellow lighter.
    '.prow input[type=checkbox][role=switch]:checked { box-shadow: inset 0 0 0 1px light-dark(rgba(0,0,0,0.16), transparent); }',
    '.prow input[type=checkbox][role=switch]:checked:disabled { opacity: 1; }',
    '.prow input[type=checkbox][role=switch]:checked:not(:disabled):hover,',
    '.prow.chk:hover > input[type=checkbox][role=switch]:checked:not(:disabled) { background: var(--sw-on-hi); border-color: var(--sw-on-hi); }',
    // The select height is set explicitly, not built from padding: it has its own metrics,
    // and with padding the row was again taller than the others.
    // min-width: 0 is required: for a flex item it is auto by default, and the select
    // spread to the longest option of the list - "Bahasa Indonesia". Because of
    // that the language selects stood 13px wider than "Button corner", and the left edges of
    // three controls with the same role did not line up. 132px covers the longest
    // option, so there is nothing to clip.
    '.prow select { flex: 0 0 132px; min-width: 0; box-sizing: border-box; height: 24px;',
    '  color: light-dark(#1c1c1e, #f2f3f5);',
    '  background: light-dark(rgba(0,0,0,0.04), rgba(255,255,255,0.08));',
    '  border: 1px solid light-dark(rgba(0,0,0,0.16), rgba(255,255,255,0.18));',
    '  border-radius: 8px; padding: 0 6px;',
    '  font: inherit; cursor: pointer; }',
    // Chrome draws the open list in a separate window with the select background - which is
    // translucent here: on Windows the window came out white, and the items inherited the light
    // text color of the dark theme - light grey on white. The items have their own opaque
    // background and an explicit color; the closed select does not change.
    '.prow select option, .prow select optgroup { color: light-dark(#1c1c1e, #f2f3f5);',
    '  background-color: light-dark(#ffffff, #202227); }',
    '.prow select option:checked { background-color: light-dark(#e3e3e8, #3a3d44); }',
    '.prow select option:disabled { color: light-dark(#5f6268, #a2a7ae); }',
    '.prow.words { gap: 6px; }',
    // The site exception line is a service line: it is not a setting but a message
    // that this site has its own settings. Quieter than the rows, but larger than the section caption.
    '.prow.site { gap: 6px; }',
    '.prow.site > span { font-size: 11px; color: light-dark(#7c828a, #8c9199); }',
    // The whole checkbox row is the tap target: a 15px square at the right edge of the panel over
    // a moving frame is missed more often than hit. The label also gives the
    // checkbox a name for screen readers. The color is muted on the span: it has its own color
    // from `.prow > span`, inheritance from the label does not override it.
    '.prow.chk { cursor: pointer; -webkit-user-select: none; user-select: none; }',
    '.prow.chk:active > span { color: light-dark(#000, #fff); }',
    // A section is one surface with hairlines between rows, as in the popup:
    // otherwise the panel reads like an inspector, and the link between a caption and its rows relies
    // only on spacing. A negative margin gives the group back the width
    // eaten by its own padding: the row "Translation next to saved words and phrases"
    // already takes the whole line.
    '.pgroup { margin: 0 -8px; padding: 0 7px;',
    '  background: light-dark(rgba(0,0,0,0.03), rgba(255,255,255,0.04));',
    '  border: 1px solid light-dark(rgba(0,0,0,0.09), rgba(255,255,255,0.10));',
    '  border-radius: 9px; }',
    '.pgroup .prow + .prow {',
    '  border-top: 1px solid light-dark(rgba(0,0,0,0.09), rgba(255,255,255,0.10)); }',
    // Section caption: smaller than a row, letter-spaced and muted - it names the group
    // and does not compete with it for attention. A small size needs positive tracking.
    '.pcap { margin: 13px 0 7px; color: light-dark(#7c828a, #8c9199); font-size: 10px; font-weight: 600;',
    '  letter-spacing: 0.06em; text-transform: uppercase; }',
    '.pcap:first-child { margin-top: 0; }',
    '.mini { flex: 0 0 auto; color: light-dark(#1c1c1e, #f2f3f5);',
    '  background: light-dark(rgba(0,0,0,0.04), rgba(255,255,255,0.08));',
    '  border: 1px solid light-dark(rgba(0,0,0,0.16), rgba(255,255,255,0.18));',
    '  border-radius: 8px; padding: 4px 9px;',
    '  font: inherit; cursor: pointer; transition: transform 90ms ease-out; }',
    '.mini:hover { background: light-dark(rgba(0,0,0,0.09), rgba(255,255,255,0.18)); }',
    '.mini[data-warn="1"] { color: light-dark(#674700, #ffd140);',
    '  border-color: light-dark(rgba(138,97,0,0.5), rgba(255,209,64,0.65)); }',
    // text-wrap: pretty is harmful here: in the hint a hyphen has spaces on both
    // sides, and re-balancing carried it to the start of a line. The normal greedy
    // wrap leaves the hyphen at the end, as it should.
    '.hint { margin: 7px 0 9px; color: light-dark(#7c828a, #8c9199); font-size: 11px; line-height: 1.45;',
    '  letter-spacing: 0.01em; }',
    // .preset is the same button as .mini, only full width: border, radius
    // and hover highlight come from there. The height stays its own - this is the main
    // action of the panel, not a chip in a row.
    '.preset { width: 100%; margin-top: 2px; padding: 6px; color: light-dark(#1c1c1e, #f2f3f5);',
    '  background: light-dark(rgba(0,0,0,0.04), rgba(255,255,255,0.08));',
    '  border: 1px solid light-dark(rgba(0,0,0,0.16), rgba(255,255,255,0.18));',
    '  border-radius: 8px; cursor: pointer; font: inherit;',
    '  transition: transform 90ms ease-out; }',
    '.preset:hover { background: light-dark(rgba(0,0,0,0.09), rgba(255,255,255,0.18)); }',
    '.preset[data-warn="1"] { color: light-dark(#674700, #ffd140);',
    '  border-color: light-dark(rgba(138,97,0,0.5), rgba(255,209,64,0.65)); }',
    '.mini:active, .preset:active { transform: scale(0.97);',
    '  background: light-dark(rgba(0,0,0,0.14), rgba(255,255,255,0.26)); }',
    // In the :active rule above transform took 90ms while the fill changed instantly -
    // the press was half animated. The same with hover and the armed delete,
    // where data-warn painted text and border with a jump. The list is the same as for the popup buttons
    // (ui.css, --t-press 90ms): the panel and the extension pages respond the same way.
    '.mini, .preset { transition: background-color 90ms linear, color 90ms linear,',
    '  border-color 90ms linear, transform 90ms ease-out; }',
    // The panel is navigated with Tab, but its controls had no focus ring at all.
    '.mini:focus-visible, .preset:focus-visible, .prow select:focus-visible,',
    '.prow input:focus-visible { outline: 2px solid light-dark(#8a6100, rgba(255,209,64,0.8));',
    '  outline-offset: 2px; }',

    '.toast { position: absolute; top: 10px; left: 50%; transform: translate(-50%, -8px);',
    '  max-width: 80%; color: light-dark(#16171a, #fff);',
    '  background: light-dark(rgba(255,255,255,0.92), rgba(24,24,27,0.78));',
    '  -webkit-backdrop-filter: blur(20px) saturate(170%);',
    '  backdrop-filter: blur(20px) saturate(170%);',
    // The size was pinned to 13px while the subtitle and the tooltip grow with the video -
    // in full screen the toast stayed tiny. Padding and radius in em, so that
    // the whole surface grows, not just the letters.
    '  border: 1px solid light-dark(rgba(0,0,0,0.12), rgba(255,255,255,0.16));',
    '  border-radius: 0.77em; padding: 0.46em 0.77em;',
    '  font-size: max(13px, calc(var(--st-font, 24px) * 0.5)); line-height: 1.3;',
    // Arrives from the top edge it is pinned to, and leaves the same way.
    '  text-align: center; opacity: 0;',
    '  box-shadow: 0 6px 20px light-dark(rgba(0,0,0,0.18), rgba(0,0,0,0.5));',
    '  transition: opacity 90ms cubic-bezier(0.32, 0.72, 0, 1),',
    '    transform 90ms cubic-bezier(0.32, 0.72, 0, 1); pointer-events: none; }',
    // Leaves faster than it arrives: the confirmation has been read, the eyes return
    // to the frame. 90ms is not a fourth number but the lowest step of the same ladder as the
    // press. The curve is the same as for the panel and the tooltip; the built-in ease-out settled
    // sluggishly and broke from the overlay's shared motion.
    '.toast[data-show="1"] { opacity: 1; transform: translate(-50%, 0);',
    '  transition: opacity 150ms cubic-bezier(0.32, 0.72, 0, 1),',
    '    transform 150ms cubic-bezier(0.32, 0.72, 0, 1); }',
    // The toast and the chips are pinned to the same frame edge, and the chips come later in the DOM - so
    // they lie over the text. In a narrow frame a centered toast reaches them,
    // and there is nothing to read the confirmation with. Give the buttons their strip: 220px is the width
    // of the cluster with its margin, taken on both sides because the toast is centered.
    // A lower bound is needed, otherwise in a very narrow frame the toast would collapse into
    // a one-word column. The bl and br corners are not touched: the buttons are at the bottom there.
    '.root[data-corner="tl"] .toast, .root[data-corner="tr"] .toast {',
    '  max-width: min(80%, max(140px, 100% - 220px)); }',

    '@starting-style {',
    '  .root[data-panel="1"] .panel { opacity: 0; transform: scale(0.96) translateY(-4px); }',
    '  .root[data-corner="bl"][data-panel="1"] .panel,',
    '  .root[data-corner="br"][data-panel="1"] .panel {',
    '    opacity: 0; transform: scale(0.96) translateY(4px); }',
    '}',
    // With system reduced motion the panel only fades in. Scale is
    // not applied at all then: removing it from the transition list is not enough - on closing the panel
    // would shrink by 11px with a jump at full opacity and only then fade.
    // System reduced transparency: the glass becomes a solid plate.
    // Blur is removed entirely, opacity goes up - readability must not
    // depend on what happens in the frame under the surface.
    '@media (prefers-reduced-transparency: reduce) {',
    '  .panel { background: light-dark(rgba(255,255,255,0.98), rgba(24,24,27,0.98));',
    '    backdrop-filter: none; -webkit-backdrop-filter: none; }',
    '  .tip { background: light-dark(rgba(255,255,255,0.98), rgba(24,24,27,0.98));',
    '    backdrop-filter: none; -webkit-backdrop-filter: none; }',
    '  .toast { background: light-dark(rgba(255,255,255,0.97), rgba(24,24,27,0.97));',
    '    backdrop-filter: none; -webkit-backdrop-filter: none; }',
    '  .toggle, .gear { background: light-dark(rgba(255,255,255,0.92), rgba(0,0,0,0.85));',
    '    backdrop-filter: none; -webkit-backdrop-filter: none; }',
    '}',
    // Increased contrast: rims become visible borders.
    '@media (prefers-contrast: more) {',
    '  .panel, .toast, .tip { border-color: light-dark(rgba(0,0,0,0.5), rgba(255,255,255,0.55)); }',
    '  .toggle, .gear { border-color: light-dark(rgba(0,0,0,0.6), rgba(255,255,255,0.7)); }',
    '  .prow input[type=checkbox] { border-color: light-dark(rgba(0,0,0,0.5), rgba(255,255,255,0.55)); }',
    '  .prow input[type=checkbox][role=switch]:not(:checked) {',
    '    border-color: light-dark(rgba(0,0,0,0.75), rgba(255,255,255,0.8)); }',
    '  .prow input[type=checkbox][role=switch]:not(:checked)::after { background: light-dark(#16171a, #fff); }',
    // The rim must not lose the shadow: box-shadow replaces entirely, so both shadows
    // are listed again.
    '  .panel { box-shadow: inset 0 1px 0 light-dark(rgba(255,255,255,0.95), rgba(255,255,255,0.4)),',
    '    0 18px 48px light-dark(rgba(0,0,0,0.18), rgba(0,0,0,0.62)),',
    '    0 4px 12px light-dark(rgba(0,0,0,0.10), rgba(0,0,0,0.42)); }',
    // The flag is requested not for the rims: the dimmest overlay text hangs over a moving
    // frame, where the background under the glass lightens with the frame, and the contrast margin
    // is smaller than on a page. The values are the same that ui.css gives --text-3 and --text-2
    // under the same query, the step between tiers is kept.
    '  .pcap, .hint { color: light-dark(#55585e, #b3b8bf); }',
    '  .tip-src, .tip-note { color: light-dark(#3a3d42, #d0d4d9); }',
    '}',
    // appearance: none removes the checkbox from Windows high contrast mode
    // entirely - there the native control is brought back. The switch there is a native
    // square too. Our pseudo-element check mark is removed: over the native control it
    // got the system color, and an UNCHECKED square showed a check mark.
    // 1.20: the switch stays our own (forced-color-adjust: none) in system
    // colors - a tester took the native square in place of the switch for a grey "on".
    '@media (forced-colors: active) {',
    '  .prow input[type=checkbox] { appearance: auto; -webkit-appearance: auto; }',
    '  .prow input[type=checkbox]::after { content: none; }',
    '  .prow input[type=checkbox][role=switch] { appearance: none; -webkit-appearance: none; forced-color-adjust: none;',
    '    background: Canvas; border: 1.5px solid ButtonText; box-shadow: none; }',
    '  .prow input[type=checkbox][role=switch]::after { content: ""; background: ButtonText; }',
    // :not(:disabled) - as in the normal hover rule above: without it that rule
    // is stronger than this one, and on hover a switch that was on turned yellow again.
    '  .prow input[type=checkbox][role=switch]:checked, .prow input[type=checkbox][role=switch]:checked:not(:disabled):hover,',
    '  .prow.chk:hover > input[type=checkbox][role=switch]:checked:not(:disabled) { background: Highlight; border-color: Highlight; }',
    '  .prow input[type=checkbox][role=switch]:checked::after { background: HighlightText; }',
    '  .prow.chk:hover > input[type=checkbox][role=switch]:not(:checked)::after { background: ButtonText; }',
    '  .prow input[type=checkbox][role=switch]:not(:checked):hover, .prow.chk:hover > input[type=checkbox][role=switch]:not(:checked) { background: Canvas; }',
    '}',
    '@media (prefers-reduced-motion: reduce) {',
    // The dot jumps without a slide, the color still changes.
    '  .prow input[type=checkbox][role=switch]::after { transition: background-color 90ms linear; }',
    '  .panel, .root[data-corner="bl"] .panel, .root[data-corner="br"] .panel {',
    '    transform: none; transition: opacity 120ms ease, display 120ms allow-discrete; }',
    // The open state now carries its own transition and weighs more than
    // a single .panel - without this line it would win by specificity in the
    // tl and tr corners, and the panel would again open with the scale removed one line
    // above. The same case as .toast[data-show="1"] below.
    '  .root[data-panel="1"] .panel { transition: opacity 120ms ease; }',
    // The toast shift is removed entirely, not only from the transition list: otherwise
    // on hiding it would jump up by 8px at full opacity.
    '  .toast { transform: translate(-50%, 0); transition: opacity 120ms ease; }',
    // The show rule now carries its own transition and weighs more than a single
    // .toast - reduced motion is repeated for it too.
    '  .toast[data-show="1"] { transition: opacity 120ms ease; }',
    // The same case: scale is removed entirely, not from the transition list, otherwise on
    // hiding the tooltip would shrink with a jump at full opacity.
    '  .tip, .tip[data-show="1"] { transform: none; transition: opacity 120ms ease; }',
    // The panel, toast and tooltip are already still here, but button presses are not. The extension
    // pages remove the scale from pressed buttons under the same query (ui.css) -
    // one answer to one system setting. The :active background stays,
    // the feedback does not disappear.
    '  .toggle:active, .gear:active, .mini:active, .preset:active { transform: none; }',
    '}'
  ].join('\n');

  /* ======================= 5. mode-toggle ======================= */

  var mode = 'hover';

  function loadMode() {
    var saved = store.get('mode', 'hover');
    mode = MODES.indexOf(saved) === -1 ? 'hover' : saved;
  }

  var controllers = [];

  var SETTINGS_DEFAULTS = {
    fontScale: 1,            // factor on the size computed from the frame height
    bottomPct: 9,            // line offset from the bottom of the frame, %
    bgAlpha: 0.45,           // opacity of the backdrop under the text
    phraseInTip: true,       // show the translation of the whole cue in the tooltip
    pauseOnHover: false,     // pause the video while the cursor is on a word
    glossSaved: false,       // caption the translation next to already saved words and phrases
    speechRate: 0.9,         // pronunciation speed for Alt+D
    markRare: false,         // mark words you have barely seen yet
    rareWords: false,        // translation above words outside the 5000 most frequent (English subtitles)
    targetLanguage: defaultTargetLanguage(),
    sourceLanguage: 'auto',  // subtitle language: 'auto' - from the track, site, script or detector
    controlsCorner: 'auto',  // frame corner for the mode and settings buttons
    theme: 'auto',           // 'auto' - as in the system, otherwise 'light' / 'dark'
    uiLanguage: 'auto',      // UI language: 'auto' - as in the browser, otherwise 'en' / 'uk' / 'ru' / 'es' / 'de' / 'pt' / 'pl' / 'cs'
    webTranslate: false,     // translate and save the selection on any site (popup)
    adSkip: false,           // 1.18: automatic ad skipping in YouTube videos (popup); the key works without it
    // Target language of the card on sites, if it was chosen in the card itself.
    // null - the card follows targetLanguage from ⚙. Subtitles do not read it.
    webTargetLanguage: null
  };

  // One theme for the whole product: the popup, trainer and welcome page read this same key.
  var THEMES = [
    { code: 'auto', get label() { return T('themeAuto'); } },
    { code: 'light', get label() { return T('themeLight'); } },
    { code: 'dark', get label() { return T('themeDark'); } }
  ];

  function activeTheme() {
    for (var i = 1; i < THEMES.length; i++) {
      if (THEMES[i].code === settings.theme) return settings.theme;
    }
    return 'auto';
  }

  var PANEL_ROWS = [
    { key: 'fontScale', get label() { return T('rowSize'); }, min: 55, max: 180, step: 5, scale: 100, suffix: '%' },
    { key: 'bottomPct', get label() { return T('rowOffset'); }, min: 2, max: 34, step: 1, scale: 1, suffix: '%' },
    { key: 'bgAlpha', get label() { return T('rowBg'); }, min: 0, max: 85, step: 5, scale: 100, suffix: '%' },
    // The top of the scale was 1.5 with a default of 0.9: a 5% step cannot be told
    // apart by ear, and the setting looked dead. The key is named by the row's hint,
    // not the label: "Speech rate (Alt+D)" did not fit into 268px and wrapped to
    // a second line, breaking the grid step. The hotkey line at the bottom of the panel
    // mentions Alt+D too.
    { key: 'speechRate', get label() { return T('rowSpeech'); }, get title() { return TK('rowSpeechTitle', 'speak'); },
      min: 50, max: 200, step: 10, scale: 100, suffix: '%' }
  ];

  var PANEL_CHECKS = [
    { key: 'phraseInTip', get label() { return T('rowPhrase'); } },
    { key: 'pauseOnHover', get label() { return T('rowPause'); } },
    { key: 'glossSaved', get label() { return T('rowGloss'); } },
    { key: 'markRare', get label() { return T('rowRare'); } },
    { key: 'rareWords', get label() { return T('rowRareGloss'); } }
  ];

  // Thirteen rows in a row read as one list where nothing could be found:
  // the target language stood between "Speech rate" and "Button corner". They are grouped by
  // meaning - what you set up, not the order in which the code was written.
  var PANEL_SECTIONS = [
    { get title() { return T('secLang'); }, keys: ['sourceLanguage', 'targetLanguage'] },
    { get title() { return T('secLook'); }, keys: ['theme', 'fontScale', 'bottomPct', 'bgAlpha', 'controlsCorner'] },
    { get title() { return T('secBehave'); }, keys: ['phraseInTip', 'pauseOnHover', 'glossSaved', 'markRare', 'rareWords', 'speechRate'] }
  ];

  // The full list of Chrome's built-in translator: it translates between any
  // two of them, but routes a pair without English through English - with two
  // language packs and some quality loss.
  // Learning can go either way: Russian subtitles translated into English are
  // as normal a case as English ones translated into Russian.
  var TARGET_LANGUAGES = [
    { code: 'en', label: 'English' },
    { code: 'ru', label: 'Русский' },
    { code: 'uk', label: 'Українська' },
    { code: 'pl', label: 'Polski' },
    { code: 'cs', label: 'Čeština' },
    { code: 'sk', label: 'Slovenčina' },
    { code: 'sl', label: 'Slovenščina' },
    { code: 'hr', label: 'Hrvatski' },
    { code: 'bg', label: 'Български' },
    { code: 'ro', label: 'Română' },
    { code: 'hu', label: 'Magyar' },
    { code: 'el', label: 'Ελληνικά' },
    { code: 'de', label: 'Deutsch' },
    { code: 'nl', label: 'Nederlands' },
    { code: 'da', label: 'Dansk' },
    { code: 'no', label: 'Norsk' },
    { code: 'sv', label: 'Svenska' },
    { code: 'fi', label: 'Suomi' },
    { code: 'lt', label: 'Lietuvių' },
    { code: 'es', label: 'Español' },
    { code: 'pt', label: 'Português' },
    { code: 'fr', label: 'Français' },
    { code: 'it', label: 'Italiano' },
    { code: 'tr', label: 'Türkçe' },
    { code: 'ar', label: 'العربية' },
    { code: 'he', label: 'עברית' },
    { code: 'hi', label: 'हिन्दी' },
    { code: 'bn', label: 'বাংলা' },
    { code: 'mr', label: 'मराठी' },
    { code: 'ta', label: 'தமிழ்' },
    { code: 'te', label: 'తెలుగు' },
    { code: 'kn', label: 'ಕನ್ನಡ' },
    { code: 'th', label: 'ไทย' },
    { code: 'vi', label: 'Tiếng Việt' },
    { code: 'id', label: 'Bahasa Indonesia' },
    { code: 'ja', label: '日本語' },
    { code: 'ko', label: '한국어' },
    { code: 'zh', get label() { return T('langZhHans'); } },
    { code: 'zh-Hant', get label() { return T('langZhHant'); } }
  ];

  var SOURCE_LANGUAGES = [{ code: 'auto', get label() { return T('langAuto'); } }].concat(TARGET_LANGUAGES);

  var CONTROL_CORNERS = [
    { code: 'auto', get label() { return T('cornerAuto'); } },
    { code: 'tl', get label() { return T('cornerTL'); } },
    { code: 'tr', get label() { return T('cornerTR'); } },
    { code: 'bl', get label() { return T('cornerBL'); } },
    { code: 'br', get label() { return T('cornerBR'); } }
  ];

  // On YouTube the top right corner is taken by its own "More videos", "Watch
  // later" and "Share": our buttons covered YouTube's there, and on some
  // videos hid under them. Move left - it is empty there.
  function autoCorner() {
    var host = '';
    try { host = String(location.hostname || '').toLowerCase(); } catch (e) { host = ''; }
    if (/(^|\.)youtube(-nocookie)?\.com$/.test(host)) return 'tl';
    return 'tr';
  }

  function activeCorner() {
    var corner = settings.controlsCorner;
    for (var i = 1; i < CONTROL_CORNERS.length; i++) {
      if (CONTROL_CORNERS[i].code === corner) return corner;
    }
    return autoCorner();
  }

  var settings = {};

  function loadSettings() {
    var saved = store.get('settings', null);
    for (var key in SETTINGS_DEFAULTS) {
      if (!Object.prototype.hasOwnProperty.call(SETTINGS_DEFAULTS, key)) continue;
      settings[key] = (saved && typeof saved[key] !== 'undefined') ? saved[key] : SETTINGS_DEFAULTS[key];
    }
  }

  applySiteOverrides();

  var settingsSaveTimer = null;

  // A slider sends input on every pixel of movement. The screen changes right away,
  // and storage is written once, when the movement is over.
  // settings holds the value with the site override applied, and the site language must not go
  // into the shared settings - replace it with what it was before the override.
  function globalSettings() {
    var out = {};
    for (var key in settings) {
      if (Object.prototype.hasOwnProperty.call(settings, key)) out[key] = settings[key];
    }
    for (var i = 0; i < SITE_ONLY_KEYS.length; i++) {
      var only = SITE_ONLY_KEYS[i];
      if (typeof siteBase[only] !== 'undefined') out[only] = siteBase[only];
    }
    return out;
  }

  function pushSettings(defer) {
    if (settingsSaveTimer) { clearTimeout(settingsSaveTimer); settingsSaveTimer = null; }
    if (defer) {
      settingsSaveTimer = setTimeout(function () {
        settingsSaveTimer = null;
        store.set('settings', globalSettings());
      }, CONFIG.settingsSaveDelayMs);
    } else {
      store.set('settings', globalSettings());
    }
    var relang = setUiLanguage(settings.uiLanguage);
    for (var i = 0; i < controllers.length; i++) {
      if (relang) controllers[i].relabel();
      controllers[i].applySettings();
    }
    if (!siteDisabled()) webPage.sync();
    adSkip.sync();
  }

  function updateSetting(key, value, defer) {
    settings[key] = value;
    if (SITE_KEYS.indexOf(key) !== -1) rememberForSite(key, value);
    pushSettings(defer);
  }

  function resetSettings(done) {
    freshTargetLanguage(function (target) {
      resetTo(target);
      if (done) done();
    });
  }

  function resetTo(target) {
    var was = settings.targetLanguage;
    for (var key in SETTINGS_DEFAULTS) {
      if (Object.prototype.hasOwnProperty.call(SETTINGS_DEFAULTS, key)) {
        settings[key] = SETTINGS_DEFAULTS[key];
      }
    }
    settings.targetLanguage = target;
    // A reset is a reset: what was remembered per site goes too, otherwise the button lies.
    store.set('siteSettings', {});
    siteBase = {};
    for (var only = 0; only < SITE_ONLY_KEYS.length; only++) {
      siteBase[SITE_ONLY_KEYS[only]] = SETTINGS_DEFAULTS[SITE_ONLY_KEYS[only]];
    }
    pushSettings();
    for (var c = 0; c < controllers.length; c++) {
      // Our own write comes back with the new language already set, and onExternal would see no difference.
      if (target !== was) controllers[c].retarget();
      controllers[c].syncPanel();
    }
  }

  // key - they can also be turned on from our side, with the mode key.
  function offHint(key) {
    return key && TK('subsOffKey', 'mode') || T('subsOff');
  }

  function noSubsText() { return T('noSubs'); }

  function setMode(next) {
    if (MODES.indexOf(next) === -1) return;
    mode = next;
    store.set('mode', mode);
    for (var i = 0; i < controllers.length; i++) controllers[i].applyMode();
  }

  function cycleMode() {
    var host = activeController();
    // Subtitles are off in the player: the first press turns them on, the mode stays the same.
    var asked = !!host && host.askTrack();
    if (!asked || mode === 'off') setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
    // Click/hotkey = a user gesture: only now does Chrome allow downloading the
    // model. Warm up one overlay, not all: the page sets the track language, and with
    // a dozen videos that meant a dozen language pack downloads.
    if (!host) return;
    host.warmUp();
    if (mode !== 'off') host.toastMessage(host.offText() || (host.bare ? noSubsText() : ''));
  }

  // Videos without a layer yet: video -> a function that creates the layer and returns it.
  var waiting = new Map();
  var seekers = new Map();     // video -> "an exact caption node has appeared", see meetCaptions

  // Alt+S, and the page has no layer. If there is something to watch, answer right on the frame.
  function answerNoLayer() {
    var pick = null;
    waiting.forEach(function (make, video) {
      if (!video.isConnected || isBackdrop(video)) return;
      var r = video.getBoundingClientRect();
      if (r.width < CONFIG.minVideoWidth || r.height < CONFIG.minVideoHeight) return;
      if (!pick || (pick.paused && !video.paused)) pick = video;
    });
    if (!pick) return false;
    var overlay = waiting.get(pick)();
    noSubsAnnounced = true;
    if (mode === 'off') cycleMode();
    else overlay.toastMessage(overlay.offText() || noSubsText());
    return true;
  }

  /* --- Overlay: one instance per <video> --- */

  function Overlay(video) {
    var self_ = this;

    this.video = video;
    this.track = null;
    this.originalTrackMode = null;
    this.userDisabled = false;         // the track was turned off in the player: do not take it on our own
    this.offTracks = [];               // which tracks were off at that moment
    this.given = null;                 // the mode we gave the track while the line is not ours
    this.homeAt = null;                // where the layer is attached now, see fullscreenHost
    this.homeSince = 0;                // when it was last attached
    this.evicted = 0;                  // how many times in a row the page threw the layer out
    this.pageWon = false;              // subtitles drawn by the page were taken instead of the track
    this.pageCues = null;              // the cues of that track
    this.quietFrom = 0;                // since which second of the video the page node has been silent, see pageQuiet
    this.staleText = '';               // what the page node held when the video changed
    this.trackOff = false;             // there are tracks, but none is taken

    this.domEl = null;                 // subtitle source for players without <track>
    this.domSeen = false;              // a cue has been read from the player node at least once
    this.domObserver = null;
    this.domStyleObserver = null;
    this.domOriginal = {};             // what the node's style held before us
    this.domHidden = false;            // the native node is hidden by us right now
    this.domWrites = 0;                // how many times it was hidden again since the last relayoutAll
    this.domCapped = 0;                // how many relayoutAll in a row hit the limit
    this.domText = '';                 // the cue this was counted on
    this.domExact = false;             // the node was found by an exact selector, not by the heuristic
    this.domPerLine = false;           // the player creates such a node anew for every cue
    this.domGone = false;              // and it is absent now: a pause between cues
    this.domInShadow = false;
    this.inForeignShadow = false;      // the overlay host lies in someone else's shadow tree (iPlayer full screen)

    this.host = document.createElement('subtitle-translator-overlay');
    // closed: the page must not read through host.shadowRoot which words are
    // saved and what the tooltip shows. Tests get the root through the debug API.
    this.shadow = this.host.attachShadow({ mode: 'closed' });

    var style = document.createElement('style');
    style.textContent = STYLE;

    this.root = document.createElement('div');
    this.root.className = 'root';

    this.box = document.createElement('div');
    this.box.className = 'box';

    this.original = document.createElement('div');
    this.original.className = 'line';

    this.translation = document.createElement('div');
    this.translation.className = 'translation';

    this.tip = document.createElement('div');
    this.tip.className = 'tip';

    this.controls = document.createElement('div');
    this.controls.className = 'controls';

    this.gear = document.createElement('button');
    this.gear.className = 'gear';
    this.gear.type = 'button';
    this.gear.textContent = '⚙';
    this.gear.title = T('settingsTitle');

    this.toggle = document.createElement('button');
    this.toggle.className = 'toggle';
    this.toggle.type = 'button';

    this.panel = document.createElement('div');
    this.panel.className = 'panel';

    this.toast = document.createElement('div');
    this.toast.className = 'toast';

    this.controls.appendChild(this.gear);
    this.controls.appendChild(this.toggle);
    this.box.appendChild(this.original);
    this.box.appendChild(this.translation);
    this.root.appendChild(this.box);
    this.root.appendChild(this.tip);
    this.root.appendChild(this.toast);
    this.root.appendChild(this.controls);
    this.root.appendChild(this.panel);
    this.shadow.appendChild(style);
    this.shadow.appendChild(this.root);

    this.currentText = null;
    this.pendingText = null;
    this.history = [];              // the last cues: {text, at} - for Alt+R
    this.wordSpans = [];            // words of the current cue in order - for mouse selection
    this.glossPending = {};         // phrases whose caption translation has already been requested
    this.glossFailed = {};          // and those whose translation failed: no retry
    this.releaseTimer = null;       // delayed unfreeze when the cursor leaves
    this.rareTimer = null;          // delayed translation of the rare words of the current cue
    this.selAnchor = null;          // index of the word the drag started from
    this.selFocus = null;           // index of the word under the cursor now
    this.selDragging = false;
    this.suppressClick = false;     // after a drag a click must not save a single word
    this.tipPhraseEl = null;
    this.tipPhraseText = null;
    // A tooltip called on purpose (Alt+E) does not fade when the cursor leaves: it
    // was asked to be read. It is removed by hovering another word, Esc, a cue
    // change or the freeze limit.
    this.tipPinned = false;
    this.tipHostW = 0;              // frame size at the time the tooltip was computed
    this.tipHostH = 0;
    this.scriptLanguage = null;     // language guessed from the script of the current subtitles
    this.metaLanguage = null;       // language the site itself wrote about the track
    this.trackGen = 0;              // number of the attached track: if it changed, the language is found out again
    this.detection = null;          // detection of the Latin-script language by the detector, see resetSource
    this.resetSource('');
    youtubeCaptions.start();
    this.pausedByHover = false;
    this.frozen = false;
    this.freezeTimer = null;
    this.frozenCue = null;          // the cue the freeze is on (for phrase translation)
    this.stopHeal = null;           // stops repeated heuristic search for the subtitle node
    this.onDestroyed = null;        // the video scanner learns that the overlay died
    this.translationSeq = 0;
    this.tipSeq = 0;
    this.lastError = null;          // so that DUAL does not repeat the same toast
    this.lastErrorAt = 0;
    this.tipTimer = null;
    this.toastTimer = null;
    this.toastAnim = null;
    this.nativeBack = null;         // the player shows the line itself now (null - not decided yet)
    this.layoutApplied = false;     // host geometry has not been set yet
    this.layoutTooSmall = null;
    this.layoutControls = null;
    this.layoutFont = null;
    this.bare = false;              // overlay without subtitles: lives only for the message
    this.destroyed = false;

    this.onCueChange = function () { self_.render(); };

    // Buttons show only when the cursor is near them, not over the whole frame.
    // At start they are highlighted briefly, otherwise nobody would know about them.
    this.setControlsVisible(true);
    this.controlsHintTimer = setTimeout(function () {
      self_.setControlsVisible(false);
    }, 3000);

    this.toggle.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      cycleMode();
    });

    this.gear.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      self_.togglePanel();
      self_.warmUp();
    });

    // A click in the panel must not reach the player and pause the video.
    // Players react to pointerdown/mousedown and to the wheel. No event
    // from the panel may reach the page, otherwise picking from a list pauses
    // or seeks the video.
    // Keys too. The panel lives in a closed shadow root, and from outside the target of a key press is
    // the overlay host, not the <select>. The site's hotkeys do not recognize an input field in it:
    // arrows in "Subtitle language" were taken by the player (preventDefault - and the choice did not change),
    // and "f" while searching for "Français" turned on YouTube full screen. Our own Esc
    // and our own combos are caught earlier, on window in the capture phase.
    var swallow = ['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'wheel',
      'keydown', 'keyup', 'keypress'];
    for (var sw = 0; sw < swallow.length; sw++) {
      this.panel.addEventListener(swallow[sw], function (e) { e.stopPropagation(); });
    }

    this.box.addEventListener('mouseleave', function () {
      if (self_.selDragging) return;      // dragging a selection - do not release the cue
      // .box and .line do not catch the pointer, so mouseleave fires even when the cursor
      // just moves over a space from one word to the next. The cue is released
      // with a delay: if the cursor is already on another word, the cancel arrives earlier.
      self_.scheduleRelease();
    });

    // A click on a word must not reach the player: on many players, YouTube included, it pauses.
    this.box.addEventListener('click', function (e) { e.stopPropagation(); });
    this.box.addEventListener('mousedown', function (e) { e.stopPropagation(); });

    // In full-screen iPlayer the overlay host lives inside the player's shadow tree, and
    // everything bubbling from the host would reach smp-toucan-player: a click would
    // pause, the wheel would change volume, Space would pause, a press would show the bar.
    // In normal mode the host lies in body, the player is not its ancestor - nothing changes.
    // Our own document handlers are set in the capture phase and fire earlier.
    var guarded = ['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'wheel',
      'touchstart', 'touchend', 'contextmenu', 'keydown', 'keyup', 'keypress'];
    var guard = function (e) { if (self_.inForeignShadow) e.stopPropagation(); };
    // passive: the trap sits on the host on every site, and a non-passive wheel/touchstart
    // over the frame is a scroll-blocking handler: page scrolling over the overlay would wait for
    // the main thread. stopPropagation works in a passive listener too.
    for (var gi = 0; gi < guarded.length; gi++) this.host.addEventListener(guarded[gi], guard, { passive: true });


    this.buildPanel();
    this.attachToDom();
    this.refreshTrack();
    this.applyMode();
    this.applySettings();
    this.syncLayout();
  }

  Overlay.prototype.buildPanel = function () {
    var self_ = this;
    this.panelInputs = {};

    // Rows go into the current section group, not into the panel directly: a group is
    // a surface with hairlines, and it links the caption with its rows.
    var slot = this.panel;

    function place(node) { slot.appendChild(node); }

    function findRow(key) {
      for (var i = 0; i < PANEL_ROWS.length; i++) if (PANEL_ROWS[i].key === key) return PANEL_ROWS[i];
      return null;
    }

    function findCheck(key) {
      for (var i = 0; i < PANEL_CHECKS.length; i++) if (PANEL_CHECKS[i].key === key) return PANEL_CHECKS[i];
      return null;
    }

    function addSlider(row) {
      var line = document.createElement('div');
      line.className = 'prow';

      var name = document.createElement('span');
      name.textContent = row.label;
      if (row.title) name.title = row.title;

      var input = document.createElement('input');
      input.type = 'range';
      input.setAttribute('data-key', row.key);
      // The row caption is a separate span, a screen reader does not link it with the control.
      input.setAttribute('aria-label', row.label);
      input.min = String(row.min);
      input.max = String(row.max);
      input.step = String(row.step);
      input.addEventListener('input', function () {
        updateSetting(row.key, Number(input.value) / row.scale, true);
      });
      // The slider was released - commit the value right away without waiting for the timer.
      input.addEventListener('change', function () {
        updateSetting(row.key, Number(input.value) / row.scale);
      });

      var value = document.createElement('b');

      line.appendChild(name);
      line.appendChild(input);
      line.appendChild(value);
      place(line);
      self_.panelInputs[row.key] = { input: input, value: value, row: row };
    }

    function addCheck(check) {
      // The whole row is a label: hitting a 15px square at the right edge of the panel over
      // a moving frame is harder than missing it, and the caption also gives the
      // checkbox a name for screen readers.
      var row = document.createElement('label');
      row.className = 'prow chk';

      var name = document.createElement('span');
      name.textContent = check.label;

      var box = document.createElement('input');
      box.type = 'checkbox';
      box.setAttribute('role', 'switch');
      box.setAttribute('data-key', check.key);
      box.addEventListener('change', function () { updateSetting(check.key, box.checked); });

      row.appendChild(name);
      row.appendChild(box);
      place(row);
      self_.panelInputs[check.key] = { input: box };
    }

    function addSelect(key, label, options, onPick) {
      var row = document.createElement('div');
      row.className = 'prow';

      var name = document.createElement('span');
      name.textContent = label;

      var select = document.createElement('select');
      select.setAttribute('data-key', key);
      select.setAttribute('aria-label', label);
      for (var i = 0; i < options.length; i++) {
        var option = document.createElement('option');
        option.value = options[i].code;
        option.textContent = options[i].label;
        select.appendChild(option);
      }
      select.addEventListener('change', function () {
        updateSetting(key, select.value);
        if (onPick) onPick();
      });

      row.appendChild(name);
      row.appendChild(select);
      place(row);
      self_.panelInputs[key] = { input: select };
    }

    // A language change - on either side - invalidates the drawn cue
    // and needs another language pair from the translator.
    function relanguage() {
      self_.currentText = null;
      self_.render();
      self_.warmUp();
    }

    var builders = {
      targetLanguage: function () {
        addSelect('targetLanguage', T('rowLang'), TARGET_LANGUAGES, relanguage);
      },
      sourceLanguage: function () {
        addSelect('sourceLanguage', T('rowSrcLang'), SOURCE_LANGUAGES, relanguage);
      },
      controlsCorner: function () {
        addSelect('controlsCorner', T('rowCorner'), CONTROL_CORNERS, null);
      },
      theme: function () {
        addSelect('theme', T('rowTheme'), THEMES, null);
      }
    };

    for (var sct = 0; sct < PANEL_SECTIONS.length; sct++) {
      var section = PANEL_SECTIONS[sct];
      var caption = document.createElement('div');
      caption.className = 'pcap';
      caption.textContent = section.title;
      this.panel.appendChild(caption);

      var group = document.createElement('div');
      group.className = 'pgroup';
      this.panel.appendChild(group);
      slot = group;

      for (var k = 0; k < section.keys.length; k++) {
        var key = section.keys[k];
        var slider = findRow(key);
        if (slider) { addSlider(slider); continue; }
        var check = findCheck(key);
        if (check) { addCheck(check); continue; }
        if (builders[key]) builders[key]();
      }
    }

    var wordsCap = document.createElement('div');
    wordsCap.className = 'pcap';
    wordsCap.textContent = T('secWords');
    this.panel.appendChild(wordsCap);

    var wordsRow = document.createElement('div');
    wordsRow.className = 'prow words';
    var wordsName = document.createElement('span');
    this.panelWordsLabel = wordsName;

    var exportBtn = document.createElement('button');
    exportBtn.type = 'button';
    exportBtn.className = 'mini';
    exportBtn.textContent = T('exportBtn');
    exportBtn.title = T('exportTitle');
    exportBtn.addEventListener('click', function () {
      if (!vocabulary.count()) { self_.toastMessage(T('emptyList')); return; }
      sendBg({ kind: 'sub-open-study' });
    });

    var clearBtn = document.createElement('button');
    clearBtn.type = 'button';
    clearBtn.className = 'mini';
    clearBtn.textContent = T('clear');

    // One click wiped the whole list silently. Ask a second time, and the list itself
    // comes back after clearing with Alt+Z.
    var clearArmed = null;
    function disarmClear() {
      if (clearArmed) { clearTimeout(clearArmed); clearArmed = null; }
      clearBtn.textContent = T('clear');
      clearBtn.removeAttribute('data-warn');
    }
    clearBtn.addEventListener('click', function () {
      if (!vocabulary.count()) { disarmClear(); return; }
      if (!clearArmed) {
        clearBtn.textContent = T('clearConfirm');
        clearBtn.setAttribute('data-warn', '1');
        clearArmed = setTimeout(disarmClear, 4000);
        return;
      }
      disarmClear();
      vocabulary.clear();
      for (var i = 0; i < controllers.length; i++) {
        controllers[i].syncPanel();
        controllers[i].refreshWordMarks();
      }
      self_.toastMessage(joinDot([T('cleared'), TK('clearedUndo', 'undo')]));
    });

    wordsRow.appendChild(wordsName);
    wordsRow.appendChild(exportBtn);
    wordsRow.appendChild(clearBtn);

    // The "Words" caption without a surface would be the only one in the panel.
    var wordsGroup = document.createElement('div');
    wordsGroup.className = 'pgroup';
    wordsGroup.appendChild(wordsRow);
    this.panel.appendChild(wordsGroup);

    // The line is shown only when the site really has an exception:
    // while the settings are shared it would be noise. But at the moment it appears
    // the user immediately sees what was remembered and how to undo it.
    var siteRow = document.createElement('div');
    siteRow.className = 'prow site';
    var siteName = document.createElement('span');
    this.panelSiteLabel = siteName;

    var forgetBtn = document.createElement('button');
    forgetBtn.type = 'button';
    forgetBtn.className = 'mini';
    forgetBtn.textContent = T('siteForget');
    forgetBtn.title = T('siteForgetTitle');
    forgetBtn.addEventListener('click', function () {
      forgetSite();
      self_.toastMessage(T('siteForgotten'));
    });

    siteRow.appendChild(siteName);
    siteRow.appendChild(forgetBtn);

    var siteGroup = document.createElement('div');
    siteGroup.className = 'pgroup';
    siteGroup.appendChild(siteRow);
    this.panelSiteGroup = siteGroup;
    this.panel.appendChild(siteGroup);

    var hint = document.createElement('div');
    hint.className = 'hint';
    this.panelHint = hint;   // syncPanel sets the text: in Edge the answer about the AI comes after the panel
    this.panel.appendChild(hint);

    var reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'preset';
    reset.textContent = T('reset');

    // One click reset nine settings at once, including the target language. Ask
    // a second time - like "Clear" two rows above; unlike the word list
    // there is nothing to bring them back with.
    // The label is restored not from a literal but from what is already on the button: in the extension
    // build the string above is replaced with the translated one, and a second literal would have to
    // be translated separately.
    var resetLabel = reset.textContent;
    var resetArmed = null;
    function disarmReset() {
      if (resetArmed) { clearTimeout(resetArmed); resetArmed = null; }
      reset.textContent = resetLabel;
      reset.removeAttribute('data-warn');
    }
    reset.addEventListener('click', function () {
      if (!resetArmed) {
        reset.textContent = T('resetConfirm');
        reset.setAttribute('data-warn', '1');
        resetArmed = setTimeout(disarmReset, 4000);
        return;
      }
      disarmReset();
      resetSettings(function () {
        self_.toastMessage(T('resetDone'));
      });
    });
    this.panel.appendChild(reset);
  };

  Overlay.prototype.syncPanel = function () {
    if (!this.panelInputs) return;
    for (var i = 0; i < PANEL_ROWS.length; i++) {
      var row = PANEL_ROWS[i];
      var ref = this.panelInputs[row.key];
      if (!ref) continue;
      ref.input.value = String(Math.round(settings[row.key] * row.scale));
      ref.value.textContent = ref.input.value + row.suffix;
    }

    for (var c = 0; c < PANEL_CHECKS.length; c++) {
      var check = this.panelInputs[PANEL_CHECKS[c].key];
      if (check) check.input.checked = !!settings[PANEL_CHECKS[c].key];
    }

    if (this.panelInputs.targetLanguage) {
      this.panelInputs.targetLanguage.input.value = settings.targetLanguage;
    }

    if (this.panelInputs.sourceLanguage) {
      this.panelInputs.sourceLanguage.input.value = settings.sourceLanguage;
    }

    if (this.panelInputs.controlsCorner) {
      this.panelInputs.controlsCorner.input.value = settings.controlsCorner;
    }

    if (this.panelInputs.theme) {
      this.panelInputs.theme.input.value = settings.theme;
    }

    if (this.panelSiteGroup) {
      var own = siteOverrides();
      this.panelSiteGroup.style.display = own ? '' : 'none';
      if (own) this.panelSiteLabel.textContent = T('siteRemembered') + siteKey();
    }

    if (this.panelWordsLabel) {
      var phrases = vocabulary.countPhrases();
      var legend = hotkeyLegend();
      this.panelHint.textContent = T('panelHint') + (legend ? ' ' + legend + '.' : '');
      this.panelWordsLabel.textContent = T('inList') + ': ' + vocabulary.count();
      this.panelWordsLabel.title = T('cntWords') + ': ' + (vocabulary.count() - phrases) +
        ', ' + T('cntPhrases') + ': ' + phrases;
    }
  };

  Overlay.prototype.applySettings = function () {
    // The theme is held by color-scheme on .root, and the colors in the styles use
    // light-dark() - so switching costs one attribute, not a repaint.
    this.root.setAttribute('data-theme', activeTheme());
    this.root.setAttribute('data-corner', activeCorner());
    this.root.style.setProperty('--st-bg', String(settings.bgAlpha));
    this.box.style.bottom = 'max(' + settings.bottomPct + '%, 44px)';
    this.refreshWordMarks();
    this.syncPanel();
    this.syncLayout();
  };

  // The target language was changed outside this panel (welcome page, another tab): ask again for the DUAL line and
  // the notes on rare words, otherwise on a pause they would stay in the old language.
  Overlay.prototype.retarget = function () {
    this.hideTip();      // the open tooltip holds a translation into the old language
    this.glossFailed = {};
    this.currentText = null;
    this.render();
  };

  // Keys or the UI language changed on the fly: the panel was built with old
  // labels - rebuild it and the title of the mode button.
  Overlay.prototype.relabel = function () {
    while (this.panel.firstChild) this.panel.removeChild(this.panel.firstChild);
    this.buildPanel();
    this.syncPanel();
    this.gear.title = T('settingsTitle');
    this.toggle.title = T('mode_' + mode) + (hk('mode') ? ' (' + hk('mode') + ')' : '');
  };

  Overlay.prototype.setControlsVisible = function (on) {
    if (on) { this.root.setAttribute('data-hover', '1'); return; }
    if (this.root.getAttribute('data-panel') === '1') return;   // the panel is open - do not hide
    this.root.removeAttribute('data-hover');
  };

  // The button reveal zone is the frame corner where they stand, not the whole frame.
  Overlay.prototype.updatePointer = function (x, y) {
    var rect = this.video.getBoundingClientRect();
    if (!rect.width || !rect.height) { this.setControlsVisible(false); return; }

    var zoneW = Math.max(CONFIG.controlsZoneMinPx, rect.width * CONFIG.controlsZoneWidth);
    var zoneH = Math.max(CONFIG.controlsZoneMinPx, rect.height * CONFIG.controlsZoneHeight);
    var pad = 10;
    var corner = activeCorner();

    var inX = (corner === 'tl' || corner === 'bl')
      ? (x >= rect.left - pad && x <= rect.left + zoneW)
      : (x >= rect.right - zoneW && x <= rect.right + pad);
    var inY = (corner === 'bl' || corner === 'br')
      ? (y >= rect.bottom - zoneH && y <= rect.bottom + pad)
      : (y >= rect.top - pad && y <= rect.top + zoneH);
    var inZone = inX && inY;

    if (inZone && this.controlsHintTimer) {
      clearTimeout(this.controlsHintTimer);
      this.controlsHintTimer = null;
    }
    this.setControlsVisible(inZone);
  };

  // Whether the pointer hit the panel or the gear. By coordinates, not by
  // composedPath: with a closed shadow root the inner nodes are not in the path.
  Overlay.prototype.hitsPanel = function (e) {
    var x = e && e.clientX;
    var y = e && e.clientY;
    if (typeof x !== 'number' || typeof y !== 'number') return true;   // an event without a position - do not close
    if (!x && !y && e.type === 'pointerdown' && !e.pointerType) return true;   // synthetic
    // The gear's tap zone is wider than the gear by ::after, and the tolerance here is the same:
    // otherwise a click on the edge would first close the panel as a "click outside", and then
    // the button's own handler would open it again.
    var parts = [this.panel, this.gear];
    var slopX = [0, 3];
    var slopY = [0, 8];
    for (var i = 0; i < parts.length; i++) {
      var r = parts[i].getBoundingClientRect();
      if (!r.width || !r.height) continue;
      if (x >= r.left - slopX[i] && x <= r.right + slopX[i] &&
          y >= r.top - slopY[i] && y <= r.bottom + slopY[i]) return true;
    }
    return false;
  };

  Overlay.prototype.togglePanel = function (force) {
    var open = (typeof force === 'boolean') ? force : this.root.getAttribute('data-panel') !== '1';
    var self_ = this;

    if (open) {
      this.root.setAttribute('data-panel', '1');
      this.syncPanel();
      if (!this.outsideHandler) {
        // A click outside the panel closes it. The overlay root is closed, so
        // the document's composedPath stops at the host and the inner nodes do not
        // get into it - decide by coordinates.
        this.outsideHandler = function (e) {
          if (self_.hitsPanel(e)) return;
          self_.togglePanel(false);
        };
        document.addEventListener('pointerdown', this.outsideHandler, true);
      }
      return;
    }

    this.root.removeAttribute('data-panel');
    if (this.outsideHandler) {
      document.removeEventListener('pointerdown', this.outsideHandler, true);
      this.outsideHandler = null;
    }
  };

  // document.fullscreenElement for an element from a shadow tree is its outer host;
  // the element itself is visible through shadowRoot.fullscreenElement of open roots.
  function deepFullscreenElement() {
    var el = document.fullscreenElement || document.webkitFullscreenElement || null;
    for (var depth = 0; el && depth < 16; depth++) {
      var inner = el.shadowRoot ? el.shadowRoot.fullscreenElement : null;
      if (!inner || inner === el) break;
      el = inner;
    }
    return el;
  }

  // A modal <dialog> or an open popover around the video. The browser keeps them above the whole
  // page, and our line in body would end up under them. The one closest to the video can
  // also be a fullscreen element: :modal matches it too.
  function topLayerBox(video) {
    var kinds = [':modal', ':popover-open'];
    for (var n = video.assignedSlot || video.parentNode; n; n = n.assignedSlot || n.parentNode || n.host) {
      for (var i = 0; n.matches && i < kinds.length; i++) {
        try { if (n.matches(kinds[i])) return n; } catch (e) { /* an old browser does not know the selector */ }
      }
    }
    return null;
  }

  Overlay.prototype.fullscreenHost = function () {
    var fsEl = document.fullscreenElement || document.webkitFullscreenElement || null;
    var box = topLayerBox(this.video);
    // Fullscreen is closer to the video than the window - the fullscreen rule below applies.
    if (box && box !== fsEl && box !== deepFullscreenElement()) {
      return box.shadowRoot && !box.contains(this.video) ? box.shadowRoot : box;
    }
    if (fsEl && fsEl !== this.video && fsEl.contains && fsEl.contains(this.video)) return fsEl;
    // iPlayer opens fullscreen on smp-toucan-player, while the video lies in its shadow
    // tree: contains() does not see across the boundary, and the overlay stayed in body - behind
    // the full-screen frame. A host child without a <slot> is not rendered, so put
    // the overlay host into the open shadowRoot of the full-screen element.
    if (fsEl && fsEl !== this.video) {
      var deep = deepFullscreenElement();
      if (deep && deep !== this.video) {
        if (deep !== fsEl && deep.contains && deep.contains(this.video)) return deep;
        if (deep.shadowRoot && composedContains(deep, this.video)) return deep.shadowRoot;
      }
      // Fullscreen on a plain div around the player host: the video is in a shadow inside, contains()
      // does not see it, and the overlay stayed in body - and body is not rendered in full-screen
      // mode. The wrapper has no shadow root of its own, a child renders as usual.
      if (!fsEl.shadowRoot && composedContains(fsEl, this.video)) return fsEl;
    }
    return document.body || document.documentElement;
  };

  Overlay.prototype.attachToDom = function () {
    var target = this.homeAt = this.fullscreenHost();
    this.homeSince = Date.now();
    if (!target || this.host.parentNode === target) return;
    target.appendChild(this.host);
    var foreign = shadowHostOf(this.host) !== null;
    if (foreign === this.inForeignShadow) return;
    this.inForeignShadow = foreign;
    // Styles of the player's shadow tree (* {...} and the like) reach our host and
    // beat :host { all: initial }. An inline all: initial !important is beyond them.
    // It also wipes the host geometry, and removing it removes all inline styles: set them again.
    if (foreign) this.host.style.setProperty('all', 'initial', 'important');
    else this.host.style.removeProperty('all');
    this.layoutApplied = false;
    this.syncLayout();
  };

  // The player opened fullscreen on the <video> itself: children cannot be attached there, so our layer
  // is not in it. The fullscreen is not ours - do not leave it and do not re-request it on the
  // parent (Chrome wants a new gesture and threw the viewer back into the window). Meanwhile
  // the player shows the line itself, see canDraw and syncNative.
  Overlay.prototype.bareFullscreen = function () {
    return deepFullscreenElement() === this.video;
  };

  Overlay.prototype.subtitleTracks = function () {
    var list = [];
    var tracks = this.video.textTracks;
    for (var i = 0; i < tracks.length; i++) if (isSubtitleTrack(tracks[i])) list.push(tracks[i]);
    return list;
  };

  Overlay.prototype.refreshTrack = function () {
    if (this.destroyed) return;
    var list = this.subtitleTracks();
    this.trackOff = false;
    if (!list.length) { this.detachTrack(); this.syncLayout(); return; }

    var showing = null;
    var hidden = null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].mode === 'showing') { showing = list[i]; break; }
      if (list[i].mode === 'hidden' && !hidden) hidden = list[i];
    }

    if (showing && showing !== this.track) {
      this.userDisabled = false;
      this.attachTrack(showing);
      return;
    }

    if (this.track && list.indexOf(this.track) !== -1) {
      // In OFF mode we could have returned 'disabled' to the track ourselves - that was not the user.
      if (this.track.mode === 'disabled' && !showing && this.given !== 'disabled') {
        // The user turned subtitles off in the player - do not force ourselves on them.
        this.userDisabled = true;
        this.offTracks = list.filter(function (t) { return t.mode === 'disabled'; });
        this.detachTrack();
      } else {
        // The page itself turned this track on: it will be given back turned on.
        if (showing === this.track && this.given !== 'showing') this.originalTrackMode = 'showing';
        this.syncNative();
        this.render();
        this.syncLayout();
        return;
      }
    }

    // A disabled track became 'hidden': the player drives it again, subtitles were turned back on.
    for (var k = 0; this.userDisabled && k < list.length; k++) {
      if (list[k].mode !== 'hidden' || this.offTracks.indexOf(list[k]) === -1) continue;
      this.userDisabled = false;
      hidden = list[k];
    }

    // 'hidden' - the player itself drives the track. One that nobody turned on is drawn too: many sites have
    // no other subtitles. If the page turns out to have its own subtitles, switch to them, see pageWins.
    var next = null;
    if (!this.userDisabled && !this.pageWon) {
      next = hidden || (this.domEl && this.domExact && this.domSeen ? null : list[0]);
    }
    if (next) { this.attachTrack(next); return; }
    this.detachTrack();
    if (this.domEl) this.render();   // the page node is hidden by us - its cue on screen is ours
    this.trackOff = true;
    this.syncLayout();
  };

  // The mode key or button while subtitles are off. true - turned on.
  Overlay.prototype.askTrack = function () {
    if (this.pageQuiet()) this.pageWon = this.domSeen = false;
    else if (!this.trackOff || this.domSeen) return false;
    this.userDisabled = false;
    this.refreshTrack();
    return !!this.track;
  };

  // The page's subtitles were taken, but its node went silent: a track cue has run without it for more than a second.
  Overlay.prototype.pageQuiet = function () {
    if (!this.pageWon || this.sourceText()) return false;
    var cues = this.pageCues;
    for (var i = 0; cues && i < cues.length; i++) {
      if (cues[i].endTime > this.quietFrom + 1 && cues[i].startTime <= this.video.currentTime) return true;
    }
    return !cues || !cues.length;   // no cues known - trust the node
  };

  // Is the node visible apart from what we have hidden. Our own node is asked through an empty copy
  // next to it: the copy has no style of ours, and there are no writes to the node and no flash of the native line.
  Overlay.prototype.pageShows = function (el) {
    if (!el.getClientRects().length) return false;
    var look = el;
    if (el === this.domEl && (this.pageWon || this.domHidden)) {
      // A copy of a custom element would run its code; for the limit see hideProp.
      if (el.tagName.indexOf('-') !== -1 || this.domWrites >= CONFIG.domWritesCap) return true;
      this.domWrites++;
      look = el.cloneNode(false);
      look.textContent = '-';   // otherwise the :empty rule would apply
      if (this.ownProp('visibility', 'hidden')) look.style.setProperty('visibility', this.domOriginal.visibility || '');
      if (this.ownProp('opacity', '0')) look.style.setProperty('opacity', this.domOriginal.opacity || '');
      look.style.setProperty('animation', 'none', 'important');
      look.style.setProperty('transition', 'none', 'important');
      el.parentNode.insertBefore(look, el);
    }
    var css = getComputedStyle(look);
    var visible = css.visibility === 'visible';
    var clear = css.opacity === '0';
    if (look !== el) look.remove();
    for (var up = el; !clear && (up = up.parentElement || shadowHostOf(up));) clear = getComputedStyle(up).opacity === '0';
    if (clear || visible) return !clear;
    // visible on a descendant beats hidden on an ancestor.
    var walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    while (walk.nextNode()) {
      if (walk.currentNode.nodeValue.trim() && getComputedStyle(walk.currentNode.parentElement || el).visibility === 'visible') return true;
    }
    return false;
  };

  // The track was taken on our own, it was not on in the player: keep looking for the page's subtitles.
  Overlay.prototype.trackGuessed = function () {
    return !!this.track && this.originalTrackMode !== 'showing';
  };

  // Does the page draw its own subtitles in el - then the track is not needed. A node from an exact
  // selector is taken with any text, the others only with the text of the track itself. A 'hidden'
  // track is driven by the player, and unrelated text next to it means nothing.
  Overlay.prototype.pageWins = function (el) {
    if (this.frozen || this.bareFullscreen()) return false;
    var text = this.pageShows(el) ? readSubtitleElement(el, true) : '';
    if (!text || text === this.staleText) return false;
    if (this.originalTrackMode === 'disabled' && isExactCaptionNode(el)) return true;
    return squash(text) === squash(activeCueText(this.track));
  };

  // The source is a page node. The track, if there was one, gets its mode back. But if
  // the page draws the cues of that same track (Plyr does, on cuechange), leave it 'hidden': with 'disabled'
  // there are no events, and the line on screen would freeze.
  Overlay.prototype.takePage = function (el) {
    if (this.track) {
      if (hasCueText(this.track, readSubtitleElement(el, true))) this.originalTrackMode = 'hidden';
      this.pageCues = this.track.cues;   // the list is live, and a 'disabled' track can no longer be asked for it
      this.detachTrack();
      this.pageWon = true;
      this.domSeen = true;
    }
    if (this.domEl === el) this.render();
    else this.attachDom(el);
  };

  // The hint "there are subtitles, but they are off". An empty line is not that case.
  Overlay.prototype.offText = function () {
    if (this.track) return '';
    if (this.trackOff && !this.domSeen) return offHint(true);
    return captionsButtonOff(this.video) ? offHint(false) : '';
  };

  Overlay.prototype.attachTrack = function (track) {
    if (this.destroyed) return;
    if (this.track === track) return;
    this.detachTrack(track.mode === 'showing');
    this.track = track;
    this.domSeen = false;      // the player node could have been showing this same track
    this.pageWon = false;
    this.trackGen++;
    this.originalTrackMode = track.mode;
    track.addEventListener('cuechange', this.onCueChange);
    // Mute the native rendering: cuechange and activeCues stay alive with 'hidden'.
    this.nativeBack = null;
    this.given = null;
    this.syncNative();
    this.render();
    this.syncLayout();
  };

  Overlay.prototype.detachTrack = function (switched) {
    if (!this.track) return;
    try { this.track.removeEventListener('cuechange', this.onCueChange); } catch (e) { /* noop */ }
    // Return only what we changed ourselves: a track that the user has turned off or
    // replaced with another one meanwhile must not be turned back on.
    try {
      if (this.originalTrackMode && this.track.mode === 'hidden') {
        // Another track was picked in the player: giving 'showing' back to the old one means two lines at once,
        // and the tracks would replace each other forever.
        this.track.mode = switched && this.originalTrackMode === 'showing' ? 'disabled' : this.originalTrackMode;
      }
    } catch (e) { /* noop */ }
    this.track = null;
    this.originalTrackMode = null;
    this.pendingText = null;   // otherwise unfreezing would resurrect a line of a dead track
    this.hideTip();
    this.paint('');
  };

  Overlay.prototype.attachDom = function (el) {
    if (this.destroyed) return;
    if (this.domEl === el) return;
    this.detachDom();
    var self_ = this;
    this.domEl = el;
    this.domInShadow = !!shadowHostOf(el);
    this.domExact = isExactCaptionNode(el);
    this.domPerLine = isPerLineNode(el);
    this.domGone = false;
    // The observer fires before the frame is painted: render() has time both to hide the node and to
    // bring it back before the viewer sees it.
    this.domObserver = new MutationObserver(function () { self_.render(); });
    this.domObserver.observe(el, { childList: true, characterData: true, subtree: true });
    // Netflix rewrites the node's style on every cue and wipes our invisibility.
    // Our own write comes here too, but for it hideProp has nothing left to write.
    this.domStyleObserver = new MutationObserver(function () { self_.applyDomHiding(); });
    this.domStyleObserver.observe(el, { attributes: true, attributeFilter: ['style', 'class'] });
    this.render();
    this.syncLayout();
  };

  Overlay.prototype.detachDom = function () {
    if (!this.domEl) return;
    if (this.domObserver) { this.domObserver.disconnect(); this.domObserver = null; }
    if (this.domStyleObserver) { this.domStyleObserver.disconnect(); this.domStyleObserver = null; }
    this.restoreDomVisibility();
    this.domEl = null;
    this.domInShadow = false;
    this.domExact = false;
    this.domPerLine = this.domGone = false;
  };

  // Can we show the line ourselves right now: the mode is on and our layer is visible. In a frame
  // smaller than minVideoWidth x minVideoHeight syncLayout hides it, and in fullscreen on the <video>
  // itself it has no place to be.
  // The page keeps throwing the layer out - no place either.
  // collapsed - what to answer for a collapsed frame (0x0): neither our line nor the native one is
  // visible there, and there is no reason to touch the track mode for it.
  Overlay.prototype.canDraw = function (collapsed) {
    if (mode === 'off' || this.evicted > 3 || this.bareFullscreen()) return false;
    var r = this.video.getBoundingClientRect();
    if (r.width < 1 || r.height < 1) return !!collapsed;
    return r.width >= CONFIG.minVideoWidth && r.height >= CONFIG.minVideoHeight;
  };

  // Only one side shows the line: either we do - the track is 'hidden' and the player node is hidden, or we do not -
  // the track has the mode the page gave it and the node is visible. The track is touched
  // only when the owner changes: while the line is native, its mode belongs to the page and
  // the user.
  Overlay.prototype.syncNative = function () {
    var back = !this.canDraw(true);
    var changed = back !== this.nativeBack;
    this.nativeBack = back;
    if (this.track) {
      try {
        if (back) {
          // A track that was not on is shown only in the page's own fullscreen: before that the line was ours.
          var own = this.originalTrackMode || 'showing';
          if (own === 'disabled' && mode !== 'off' && this.bareFullscreen()) own = 'showing';
          if (own !== this.given) { this.given = own; this.track.mode = own; }
        } else {
          // While the line was not ours, the page could have changed the mode: give back the new one.
          if (this.given && this.track.mode === 'hidden') this.originalTrackMode = 'hidden';
          this.given = null;
          if (this.track.mode === 'showing' || (changed && this.track.mode !== 'hidden')) this.track.mode = 'hidden';
        }
      } catch (e) { /* noop */ }
    }
    this.applyDomHiding();
    if (changed && !back) { this.currentText = null; this.render(); }
  };

  // The text we are showing right now (or will show once the freeze is lifted).
  Overlay.prototype.sourceText = function () {
    if (this.track) return activeCueText(this.track);
    if (this.domGone) return '';
    // A wrapper found by the heuristic: something besides the cue appeared in it - give the screen back to the player.
    if (this.domEl && !this.domExact && strayText(this.domEl, this.video) === 'apart') return '';
    // With subtitles off Plyr hides the whole node, and the last cue stays in it.
    if (this.pageWon && this.domEl && !this.pageShows(this.domEl)) return '';
    return readSubtitleElement(this.domEl, true);
  };

  // The player's native subtitles are hidden, not removed: their text keeps updating,
  // and in OFF mode everything comes back with one line.
  // They are hidden only while we show this text ourselves. Read as empty, or a picture or player
  // buttons inside (they could have been drawn later) - the node stays visible.
  Overlay.prototype.applyDomHiding = function (text) {
    var el = this.domEl;
    if (!el) return;
    if (text === undefined) text = this.sourceText();
    if (text !== this.domText) { this.domText = text; this.domWrites = this.domCapped = 0; }
    if (!text || !this.isActive() || !this.canDraw() || holdsPicture(el) || looksInteractive(el, this.domExact) ||
        (!this.domExact && holdsPlayerParts(el))) {
      this.restoreDomVisibility();
      return;
    }
    this.domHidden = true;
    this.hideProp('visibility', 'hidden');
    // imsc.js (iPlayer) writes an inline visibility: visible on region, body, div, p and span:
    // the initial tts:visibility value is set on the region and inherited downward. visible
    // on a descendant overrides hidden on an ancestor, and the BBC lines stayed under ours.
    // A descendant cannot cancel opacity. Only for a node from a shadow - other players as before.
    if (this.domInShadow) this.hideProp('opacity', '0');
  };

  // Is the value there now ours: the site could have rewritten the style after us.
  Overlay.prototype.ownProp = function (name, value) {
    var s = this.domEl.style;
    return s.getPropertyValue(name) === value && s.getPropertyPriority(name) === 'important';
  };

  // Write only if our value is not there: otherwise our own write would wake the observer
  // forever. The limit is for a page that puts its own value back just as stubbornly; after hitting it
  // twice in a row, give way to the page until the next cue.
  Overlay.prototype.hideProp = function (name, value) {
    if (this.ownProp(name, value) || this.domWrites >= CONFIG.domWritesCap) return;
    this.domWrites++;
    this.domOriginal[name] = this.domEl.style.getPropertyValue(name);
    this.domEl.style.setProperty(name, value, 'important');
  };

  Overlay.prototype.restoreProp = function (name, value) {
    var was = this.domOriginal[name];
    delete this.domOriginal[name];
    if (was === undefined || !this.ownProp(name, value)) return;
    if (was) this.domEl.style.setProperty(name, was);
    else this.domEl.style.removeProperty(name);
  };

  Overlay.prototype.restoreDomVisibility = function () {
    if (!this.domEl || !this.domHidden) return;
    this.domHidden = false;
    this.restoreProp('visibility', 'hidden');
    this.restoreProp('opacity', '0');
  };

  // Players re-create their subtitle node (for example on seeking) - re-attach.
  Overlay.prototype.healDom = function () {
    if (this.destroyed) return;
    if (!this.domEl) return;
    if (this.domEl.isConnected) {
      if (this.domGone) { this.domGone = false; this.render(); }   // the same node was put back
      return;
    }
    var el = findDomSubtitleElement(this.video);
    if (el) { this.attachDom(el); return; }   // attachDom detaches the vanished node itself
    // Prime Video: between cues there is no node at all. Wait for the next one, the buttons stay in place.
    if (this.domPerLine && this.domExact && !this.pageWon) {
      if (!this.domGone) { this.domGone = true; this.render(); }
      return;
    }

    this.searchAgain();
  };

  // There is no node now. Detach and search again, otherwise the overlay would stay
  // on a detached node forever.
  Overlay.prototype.searchAgain = function () {
    var self_ = this;
    this.detachDom();
    this.paint('');
    // The player may create the node anew after every pause: by the time the next one is found, cues are
    // missed. Go back to the track, unless the player's button says "off".
    if (this.pageWon && !captionsButtonOff(this.video)) {
      this.pageWon = this.domSeen = false;
      this.refreshTrack();
      if (this.track) return;
    }
    if (this.stopHeal) { this.stopHeal(); this.stopHeal = null; }

    // Playerjs removes the cue node when subtitles are turned off and creates a new one
    // when they are turned on again - even ten minutes later. The heuristic listens for
    // half a minute, so the selectors keep being asked: rarely and cheaply, until
    // a source is found or the overlay is closed.
    var stopHeuristic = detectDomSubtitleElement(this.video, function (found) {
      stop();
      if (self_.destroyed || self_.track || self_.domEl) return;
      self_.attachDom(spokenExact(self_.video) || found);
    });
    var watch = setInterval(function () {
      if (self_.destroyed || self_.track || self_.domEl) { stop(); return; }
      if (document.hidden) return;
      var again = findDomSubtitleElement(self_.video);
      if (again) { stop(); self_.attachDom(again); }
    }, 2000);
    function stop() {
      clearInterval(watch);
      if (stopHeuristic) { stopHeuristic(); stopHeuristic = null; }
      if (self_.stopHeal === stop) self_.stopHeal = null;
    }
    this.stopHeal = stop;
  };

  // An exact node appeared on the page: take it in the same frame if we have none now or if ours
  // was found by the heuristic.
  Overlay.prototype.meetExact = function () {
    if (this.destroyed || this.track) return;
    if (this.domEl && !this.domEl.isConnected || this.domGone) { this.healDom(); return; }
    if (this.domEl ? this.domExact : !this.stopHeal) return;
    var el = spokenExact(this.video);
    if (!el || !this.pageShows(el)) return;
    if (this.domEl && !nearestVideoIs(el, this.video)) return;   // subtitles of a preview inside our frame
    if (el === this.domEl) this.domExact = true; else this.attachDom(el);
  };

  /* --- subtitle language: manual choice, track, site, script, detector --- */

  // A manual choice beats everything else: tracks are often labelled wrong
  // or not labelled at all, and without a language Russian subtitles were translated as English.
  // sure - the language is known; otherwise lang is the fallback English, and translating from it
  // silently is not allowed (see withSource). pending - the detector is answering right now.
  Overlay.prototype.sourceInfo = function () {
    var picked = settings.sourceLanguage;
    if (picked && picked !== 'auto') return { lang: picked, sure: true, pending: false, by: 'user' };

    var label = this.track && this.track.language;
    if (!label) {
      var el = this.video.querySelector ? this.video.querySelector('track[srclang]') : null;
      label = el && el.getAttribute('srclang');
    }
    var norm = translator.sourceTag(label);
    if (norm) return { lang: norm, sure: true, pending: false, by: 'track' };

    var meta = this.metaLanguage;
    var script = this.scriptLanguage;
    if (meta && (!script || scriptFamily(meta) === scriptFamily(script))) {
      return { lang: meta, sure: true, pending: false, by: 'site' };
    }
    if (script) return { lang: script, sure: true, pending: false, by: 'script' };

    var d = this.detection;
    if (d.state === 'sure') return { lang: d.lang, sure: true, pending: false, by: 'detector' };
    return {
      lang: CONFIG.fallbackSourceLanguage,
      sure: false,
      // An answer is about to come: a request is in flight, or the detector has already
      // answered on this page and only lacks text. While it has never answered (Brave,
      // old Chrome), do not wait: otherwise every first tooltip would hang for nothing.
      pending: d.busy || (d.state === 'collect' && !d.needsGesture && langDetector.works()),
      // No detector, it gave up, or its model waits for a gesture (happens only in the userscript:
      // in the extension the service worker downloads it) - nothing to wait for, go with the fallback language.
      final: d.state === 'none' || d.needsGesture,
      by: 'fallback'
    };
  };

  // For the voice, the word splitter and the word counters. The "Traditional" mark of the track is needed only
  // for translation (sameLang): here Chinese stays one language, as before.
  Overlay.prototype.sourceLanguage = function () {
    var info = this.sourceInfo();
    return info.by === 'user' ? info.lang : translator.normLang(info.lang);
  };

  // Language known - that one; not yet - null: a translation cache from the fallback language does not fit.
  Overlay.prototype.sureSource = function () {
    var info = this.sourceInfo();
    return info.sure ? info.lang : null;
  };

  // The video and track the language conclusion refers to. YouTube changes the video without
  // changing the <video>: then both the stream URL and the video id in the page URL are new.
  Overlay.prototype.sourceKey = function () {
    var src = '';
    try { src = this.video.currentSrc || this.video.src || ''; } catch (e) { src = ''; }
    return this.trackGen + '|' + src + '|' + youtubeCaptions.videoId();
  };

  Overlay.prototype.resetSource = function (key) {
    var old = this.detection;
    this.detection = {
      key: key,
      text: '',              // fresh tail of Latin-script cues
      fresh: 0,              // how many characters arrived since the last request
      state: 'collect',      // collect - accumulate and ask; sure - the language is known; none - cannot be detected
      lang: null,
      busy: false,           // a detector request is in flight
      again: false,
      needsGesture: false,   // the detector model is not downloaded, in a frame we wait for a gesture
      stale: false,          // something was already translated from the fallback language - re-render after the answer
      waiters: [],           // translations waiting for the detector's answer (no longer than detectWaitMs)
      later: []              // translations into the word list waiting for the language without a deadline
    };
    this.scriptLanguage = null;
    this.metaLanguage = null;
    if (old) this.flushSourceWaiters(old);
  };

  // Called on every new cue before markup: script, site label, detector.
  Overlay.prototype.noteSource = function (text) {
    var key = this.sourceKey();
    if (key !== this.detection.key) this.resetSource(key);
    var guessed = guessScriptLanguage(text);
    if (guessed) this.scriptLanguage = guessed;
    this.metaLanguage = this.domEl
      ? translator.sourceTag(domSubtitleLanguage(this.domEl) || youtubeCaptions.language())
      : null;
    // The language was found by something other than the detector (choice in ⚙, script, track, site): the detector
    // will not be asked again, settle/giveUp will not happen - release what was deferred for the word list
    // here, otherwise a saved word would stay without a translation.
    if (this.detection.later.length && this.sourceInfo().sure) this.runLater(this.detection);
    if (guessed) return;
    // Something more reliable than the detector has already given the language (user, track, site, script).
    var by = this.sourceInfo().by;
    if (by !== 'fallback' && by !== 'detector') return;
    this.feedDetector(text);
  };

  Overlay.prototype.feedDetector = function (text) {
    var d = this.detection;
    var flat = flattenText(text);
    if (!flat || d.state === 'none') return;
    // YouTube rolling subtitles extend the same line - do not add the repeat to the tail.
    if (d.text.slice(-flat.length) === flat) return;
    d.text = (d.text ? d.text + ' ' : '') + flat;
    if (d.text.length > CONFIG.detectWindowChars) d.text = d.text.slice(-CONFIG.detectWindowChars);
    d.fresh += flat.length;
    if (d.needsGesture) return;
    if (d.text.length < CONFIG.detectMinChars) return;
    // The language is known - re-check now and then: that catches a track change in players
    // that the page says nothing about.
    if (d.state === 'sure' && d.fresh < CONFIG.detectRecheckChars) return;
    this.runDetection(false);
  };

  Overlay.prototype.runDetection = function (allowDownload) {
    var d = this.detection;
    if (d.busy) { d.again = true; return; }
    d.busy = true;
    d.fresh = 0;
    var sample = d.text;
    var self_ = this;
    langDetector.detect(sample, allowDownload).then(function (list) {
      if (self_.detection !== d) return;
      d.busy = false;
      d.needsGesture = false;
      var lang = confidentLanguage(list);
      // An answer that contradicts the script of the cues (Latin is not Russian) is no answer.
      if (lang && !langFitsText(lang, sample)) lang = null;
      if (lang) self_.settleSource(lang);
      else if (d.state === 'collect' && sample.length >= CONFIG.detectGiveUpChars) self_.giveUpSource();
      else self_.flushSourceWaiters(d);
      if (d.again) {
        d.again = false;
        if (d.state === 'collect' && d.fresh > 0) self_.runDetection(false);
      }
    }, function (err) {
      if (self_.detection !== d) return;
      d.busy = false;
      d.again = false;
      if (d.state === 'sure') return;
      // The model is not downloaded: try again on a gesture (⚙, a click on a word, a mode change).
      if (err && err.code === 'needs-gesture') { d.needsGesture = true; self_.flushSourceWaiters(d); return; }
      self_.giveUpSource();
    });
  };

  Overlay.prototype.settleSource = function (lang) {
    var d = this.detection;
    var changed = d.state !== 'sure' || d.lang !== lang;
    var redraw = changed && (d.stale || d.state === 'sure');
    d.state = 'sure';
    d.lang = lang;
    d.stale = false;
    this.flushSourceWaiters(d);
    this.runLater(d);
    if (redraw) this.redrawForSource();
  };

  // The line was already translated from the fallback language (or the previous one), or the DUAL line
  // was waiting for the language - draw it again, and translate an open word tooltip once more.
  Overlay.prototype.redrawForSource = function () {
    var word = this.tip.getAttribute('data-show') === '1' ? this.tipWord : null;
    this.hideTip();
    this.currentText = null;
    this.render();
    for (var i = 0; word && i < this.wordSpans.length; i++) {
      if (this.wordSpans[i].textContent === word) { this.showTip(this.wordSpans[i], word, false); break; }
    }
  };

  Overlay.prototype.giveUpSource = function () {
    var d = this.detection;
    var redraw = d.stale;
    d.state = 'none';
    d.stale = false;
    this.flushSourceWaiters(d);
    this.runLater(d);
    if (redraw) this.redrawForSource();
  };

  Overlay.prototype.runLater = function (d) {
    var list = d.later;
    d.later = [];
    for (var i = 0; i < list.length; i++) {
      try { list[i](); } catch (e) { /* noop */ }
    }
  };

  // What goes into the word list is translated only from a known language. While the detector
  // accumulates text, defer until its answer; if there will be no answer (no detector) -
  // take the fallback language as before. If the language is unknown and equals the target -
  // no translation at all.
  Overlay.prototype.afterSource = function (run) {
    var self_ = this;
    var info = this.sourceInfo();
    if (!info.sure && !info.final) {
      this.detection.later.push(function () { self_.afterSource(run); });
      return;
    }
    if (!info.sure && info.lang === translator.normLang(settings.targetLanguage)) return;
    run(info.lang);
  };

  Overlay.prototype.flushSourceWaiters = function (d) {
    var list = d.waiters;
    d.waiters = [];
    for (var i = 0; i < list.length; i++) {
      try { list[i](); } catch (e) { /* noop */ }
    }
  };

  // A detector answer takes milliseconds, the first download of its model takes seconds.
  // Translation waits for it no longer than detectWaitMs, then the fallback language with a mark.
  Overlay.prototype.readySource = function () {
    var self_ = this;
    var info = this.sourceInfo();
    if (!info.pending) return Promise.resolve(info);
    return new Promise(function (resolve) {
      var done = false;
      var timer = setTimeout(function () { finish(true); }, CONFIG.detectWaitMs);
      function finish(timedOut) {
        if (done) return;
        var now = self_.sourceInfo();
        // The detector answered without confidence and text is still accumulating - keep waiting, up to the cap.
        if (now.pending && !timedOut) { self_.detection.waiters.push(wake); return; }
        done = true;
        clearTimeout(timer);
        resolve(now.pending ? { lang: now.lang, sure: false, pending: false, final: false, by: 'fallback' } : now);
      }
      function wake() { finish(false); }
      self_.detection.waiters.push(wake);
    });
  };

  // The single entry point for translating cue text. If the language is unknown and equals
  // the target, that is not "already in the target language" but a request to pick the language by hand.
  // strict - a translation the user did not ask for (the DUAL line): a guess is then not
  // shown at all, the line waits for the detector's answer and re-renders.
  Overlay.prototype.withSource = function (run, strict) {
    var self_ = this;
    return this.readySource().then(function (info) {
      if (!info.sure) {
        self_.detection.stale = true;
        if (strict && !info.final) {
          var wait = new Error('lang-wait');
          wait.code = 'lang-wait';
          throw wait;
        }
        if (info.lang === translator.normLang(settings.targetLanguage)) {
          var err = new Error(T('errLangUnknown'));
          err.code = 'lang-unknown';
          throw err;
        }
      }
      return run(info.lang, info);
    });
  };

  // A user gesture: if the detector model was waiting for one, download it now.
  Overlay.prototype.retryDetection = function () {
    var d = this.detection;
    if (!d.needsGesture || d.busy || d.text.length < CONFIG.detectMinChars) return;
    this.runDetection(true);
  };

  Overlay.prototype.isActive = function () {
    return mode !== 'off' && (!!this.track || !!this.domEl);
  };

  Overlay.prototype.applyMode = function () {
    this.toggle.textContent = MODE_LABEL[mode];
    this.toggle.title = T('mode_' + mode) + (hk('mode') ? ' (' + hk('mode') + ')' : '');

    this.syncNative();

    this.currentText = null;
    this.hideTip();
    this.setFrozen(false);     // a freeze under the tooltip must not delay re-rendering in the new mode
    this.render();
    this.syncLayout();
  };

  Overlay.prototype.warmUp = function () {
    if (!this.isActive()) return;
    var self_ = this;
    // The same gesture also starts the detector model download if it was waiting for one.
    this.retryDetection();
    // The translator pack is downloaded for the language that will be detected, not for the fallback.
    var waiting = true;
    this.readySource().then(function (info) {
      // A badge with a percent shows the download progress; if Chrome is silent, say that once too.
      waitNote(function () { return waiting && !self_.destroyed; }, function (text) {
        waiting = false;
        if (translator.state.downloadPercent === null) self_.toastMessage(text, 8000);
      });
      return translator.warmUp(info.lang);
    }).then(function (instance) {
      waiting = false;
      if (instance) {
        self_.glossFailed = {};      // the model is up - captions can be requested again
        self_.currentText = null;
        self_.render();
      } else if (translator.state.error) {
        self_.toastMessage(translator.state.error);
      }
    });
  };

  // The cue holds while the cursor is on a word - otherwise it would slip from under the tooltip.
  // But no longer than freezeCapMs: a mouse forgotten at the bottom of the frame must not hang the subtitles forever.
  Overlay.prototype.setFrozen = function (on, capMs) {
    if (this.destroyed) return;
    var self_ = this;
    if (this.freezeTimer) { clearTimeout(this.freezeTimer); this.freezeTimer = null; }
    // While the line is frozen, take the sentence for translation from the same cue:
    // activeCues have already moved on to the next one by then.
    if (on && !this.frozen) {
      this.frozenCue = (this.track && this.track.activeCues && this.track.activeCues[0]) || null;
    }
    if (!on) this.frozenCue = null;
    this.frozen = !!on;

    if (on) {
      this.freezeTimer = setTimeout(function () {
        // While a selection is dragged, do not release the cue: a re-render would erase it.
        if (self_.selDragging) { self_.setFrozen(true); return; }
        self_.hideTip();
        self_.setFrozen(false);
      }, capMs || CONFIG.freezeCapMs);
      return;
    }

    this.resumeAfterHover();

    if (this.pendingText !== null) {
      var text = this.pendingText;
      this.pendingText = null;
      this.paint(this.isActive() ? text : '');
    }
  };

  Overlay.prototype.scheduleRelease = function () {
    // A pinned tooltip is not released by the cursor leaving - keep the cue
    // with it: the explanation is about that cue.
    if (this.tipPinned) return;
    var self_ = this;
    if (this.releaseTimer) clearTimeout(this.releaseTimer);
    this.releaseTimer = setTimeout(function () {
      self_.releaseTimer = null;
      self_.hideTip();
      self_.setFrozen(false);
    }, this.tipGraceMs());
  };

  Overlay.prototype.cancelRelease = function () {
    if (this.releaseTimer) { clearTimeout(this.releaseTimer); this.releaseTimer = null; }
  };

  Overlay.prototype.pauseForHover = function () {
    if (!settings.pauseOnHover || this.video.paused) return;
    try { this.video.pause(); this.pausedByHover = true; } catch (e) { /* noop */ }
  };

  Overlay.prototype.resumeAfterHover = function () {
    if (!this.pausedByHover) return;
    this.pausedByHover = false;
    try {
      var p = this.video.play();
      if (p && p.catch) p.catch(function () { /* autoplay may not be allowed */ });
    } catch (e) { /* noop */ }
  };

  // Alt+R: seek to the start of the cue. If it has only just started - to the previous one:
  // the typical case of "did not manage to read it and the phrase already changed". Repeated presses
  // go further back, like the "back" button in an audio player.
  Overlay.prototype.replayCue = function () {
    if (this.destroyed || !this.video.isConnected) return false;
    if (!this.track && !this.domEl) return false;    // no source - nothing to seek

    var now = this.video.currentTime;
    var current = null;
    var previous = null;

    if (this.track && this.track.cues && this.track.cues.length) {
      var cues = this.track.cues;
      for (var i = 0; i < cues.length; i++) {
        if (cues[i].startTime > now + 0.05) break;
        previous = current;
        current = cues[i].startTime;
      }
    } else {
      // History is in display order, not time order: after seeking back
      // an early break sent Alt+R to an old cue. Compute the maxima.
      for (var j = 0; j < this.history.length; j++) {
        var at = this.history[j].at;
        if (isNaN(at) || at > now + 0.05) continue;
        if (current === null || at > current) {
          if (current !== null && (previous === null || current > previous)) previous = current;
          current = at;
        } else if (at < current && (previous === null || at > previous)) {
          previous = at;
        }
      }
    }
    if (current === null && !this.track && this.history.length) {
      // After Alt+R we may end up left of the first history entry - take it.
      current = this.history[0].at;
    }
    if (current === null || isNaN(current)) return false;

    var target = current;
    if (previous !== null && now - current < CONFIG.replayPrevThresholdS) target = previous;

    try {
      this.video.currentTime = Math.max(0, target - 0.25);
      var p = this.video.play();
      if (p && p.catch) p.catch(function () { /* noop */ });
    } catch (e) { return false; }
    return true;
  };

  // Previous or next cue. A track has the full list of cues; DOM players
  // have only the history of what was shown, so there is nothing to go forward on there.
  // Playback is not touched: stepping through cues while paused is a normal way to study.
  Overlay.prototype.stepCue = function (dir) {
    if (this.destroyed || !this.video.isConnected) return false;
    var now = this.video.currentTime;
    var target = null;

    if (this.track && this.track.cues && this.track.cues.length) {
      var cues = this.track.cues;
      var cur = -1;
      for (var i = 0; i < cues.length; i++) {
        if (cues[i].startTime > now + 0.05) break;
        cur = i;
      }
      if (dir > 0) {
        if (cur + 1 < cues.length) target = cues[cur + 1].startTime;
      } else if (cur !== -1) {
        // A cue is playing - back means the one before it; a gap between
        // cues - the last one shown.
        var playing = cues[cur].endTime > now;
        var back = playing ? cur - 1 : cur;
        if (back >= 0) target = cues[back].startTime;
      }
    } else if (dir < 0 && this.history.length) {
      var starts = [];
      for (var j = 0; j < this.history.length; j++) {
        var at = this.history[j].at;
        if (!isNaN(at) && at <= now + 0.05 && starts.indexOf(at) === -1) starts.push(at);
      }
      starts.sort(function (a, b) { return a - b; });
      if (starts.length >= 2) target = starts[starts.length - 2];
      else if (starts.length) target = starts[0];
    }

    if (target === null || isNaN(target)) return false;
    try { this.video.currentTime = Math.max(0, target + 0.01); } catch (e) { return false; }
    return true;
  };

  Overlay.prototype.togglePause = function () {
    this.pausedByHover = false;     // the pause is deliberate now - the cursor leaving will not lift it
    try {
      if (this.video.paused) {
        var p = this.video.play();
        if (p && p.catch) p.catch(function () { /* autoplay may not be allowed */ });
      } else {
        this.video.pause();
      }
    } catch (e) { return false; }
    return true;
  };

  // The "save word" key: the word under the cursor, as if it had been clicked.
  Overlay.prototype.saveHoveredWord = function () {
    if (this.tip.getAttribute('data-show') !== '1') return false;
    var el = this.original.querySelector('.word[data-active="1"]');
    if (!el || el.textContent !== this.tipWord) return false;
    this.setFrozen(true, CONFIG.keyFreezeMs);
    this.saveWord(this.tipWord);
    this.showTip(el, el.textContent, true);
    return true;
  };

  Overlay.prototype.saveWord = function (word) {
    // The word is already in the list - a second click removes it (Alt+Z brings it back).
    if (vocabulary.has(word)) { this.removeWord(word); return; }

    var sentence = this.sentenceText();
    var sure = this.sureSource();
    // This word's tooltip has already translated it inside the cue - the word list gets the same
    // meaning, not the word translated out of context. If the tooltip is still thinking, the entry
    // waits for its result (inTipJob): fill only adds to empty fields, and
    // a standalone word translation written at once would close the way to the meaning from the cue.
    var inLine = (this.tipWord === word && this.tipTranslation) || '';
    var inTipJob = (this.tipWord === word && this.tipFinal) || null;

    // Write right away: we cannot wait for the translator, it may think for seconds.
    var added = vocabulary.add({
      word: word,
      type: 'word',
      translation: inLine || (!inTipJob && sure && translator.cached(word, sure)) || '',
      sentence: sentence,
      sentenceTranslation: (sure && translator.cachedPhrase(sentence, sure)) || '',
      source: location.host,
      date: new Date().toISOString().slice(0, 10)
    });

    if (added) bumpAdded();
    this.toastMessage(added
      ? T('saved') + ': ' + word + '  ·  ' + TN('totalCount', vocabulary.count())
      : T('already') + ': ' + word);
    for (var i = 0; i < controllers.length; i++) controllers[i].syncPanel();
    if (!added) return;
    for (var m = 0; m < controllers.length; m++) controllers[m].refreshWordMarks();

    // The translation is added to the entry when it arrives. It stays in the word list for long,
    // so wait for a confident language, not the first one that comes along.
    // A separate word request only if the tooltip did not translate it: otherwise a click
    // would send a third request per word.
    this.afterSource(function (lang) {
      function plain() { return translator.translate(word, lang, true); }
      var job = inTipJob ? inTipJob.then(function (out) { return out || plain(); }, plain) : plain();
      job.then(function (out) {
        vocabulary.fill(word, 'word', {
          translation: out || '',
          sentenceTranslation: translator.cachedPhrase(sentence, lang) || ''
        });
      }, function () { /* the entry stays without a translation - the word and the phrase are already saved */ });
    });
  };

  Overlay.prototype.removeWord = function (word) {
    if (!vocabulary.remove(word, 'word')) return;
    this.toastMessage(T('removed') + ': ' + word + '  ·  ' + TN('leftCount', vocabulary.count()));
    for (var i = 0; i < controllers.length; i++) {
      controllers[i].syncPanel();
      controllers[i].refreshWordMarks();
    }
  };

  Overlay.prototype.removePhrase = function (phrase, anchorEl) {
    if (!vocabulary.remove(phrase, 'phrase')) return;
    this.toastMessage(T('removedPhrase') + ': ' + phrase + '  ·  ' + TN('leftCount', vocabulary.count()));
    for (var i = 0; i < controllers.length; i++) {
      controllers[i].syncPanel();
      controllers[i].refreshWordMarks();
    }
    this.showPhraseTip(anchorEl, phrase);   // the phrase was selected to see it - keep the translation
  };

  // Undo of the last action on the list: both an accidentally saved and an accidentally removed entry.
  // Alt+D: if a tooltip is open - read the word, otherwise the whole visible cue.
  Overlay.prototype.speakCurrent = function () {
    var word = this.tip.getAttribute('data-show') === '1' ? this.tipWord : null;
    var text = word || flattenText(this.currentText || '');
    if (!text) return false;
    if (!speak(text, this.sourceLanguage())) {
      this.toastMessage(T('noSpeech'));
    }
    return true;
  };

  Overlay.prototype.undoVocabulary = function () {
    var done = vocabulary.undo();
    if (!done) return false;
    this.toastMessage(done.kind === 'clear'
      ? T('restoredList') + ': ' + done.count
      : (done.kind === 'add' ? T('removed') : T('restored')) + ': ' + done.entry.word);
    for (var i = 0; i < controllers.length; i++) {
      controllers[i].syncPanel();
      controllers[i].refreshWordMarks();
    }
    return true;
  };

  // Underlining of saved words and the translation captions next to them: rebuilt
  // on the fly - after a click, after Alt+Z and when the option is toggled.
  Overlay.prototype.refreshWordMarks = function () {
    this.clearPhraseMarks();
    for (var i = 0; i < this.wordSpans.length; i++) {
      var span = this.wordSpans[i];
      if (!span.parentNode) continue;
      var word = span.textContent;
      if (vocabulary.has(word)) span.classList.add('saved');
      else span.classList.remove('saved');
      if (this.isRareWord(word)) span.classList.add('rare');
      else span.classList.remove('rare');
      this.syncGloss(span, word);
    }
    this.syncPhraseMarks();
    this.syncRareGlosses();
    this.syncLayout();
  };

  // Saved phrases met in the cue: their words get a dotted underline,
  // the phrase translation is a caption after the last word. Captions of single words inside
  // the phrase are hidden: two translations in a row are hard to read.
  Overlay.prototype.clearPhraseMarks = function () {
    var glosses = this.original.querySelectorAll('.gloss.ph');
    for (var i = 0; i < glosses.length; i++) glosses[i].parentNode.removeChild(glosses[i]);
    for (var j = 0; j < this.wordSpans.length; j++) this.wordSpans[j].classList.remove('phr');
  };

  Overlay.prototype.syncPhraseMarks = function () {
    if (!settings.glossSaved || !this.wordSpans.length) return;
    var phrases = vocabulary.phrases();
    if (!phrases.length) return;

    // Cue text without captions, and the word positions in it. Spaces are collapsed the same way
    // flattenText collapses them when a phrase is saved.
    var nodes = this.original.childNodes;
    var text = '';
    var starts = [];
    var ends = [];
    for (var i = 0; i < nodes.length; i++) {
      var node = nodes[i];
      if (node.nodeType === 1 && node.classList.contains('gloss')) continue;
      if (node.nodeType === 1 && node.classList.contains('word')) {
        starts.push(text.length);
        text += node.textContent;
        ends.push(text.length);
        continue;
      }
      var chunk = node.textContent.replace(/\s+/g, ' ');
      if (chunk.charAt(0) === ' ' && text.charAt(text.length - 1) === ' ') chunk = chunk.slice(1);
      text += chunk;
    }
    if (starts.length !== this.wordSpans.length) return;
    // toLowerCase() of some characters (the Turkish "İ") gives two code units,
    // and all word offsets shift. Then lower the case character by character, keeping the length.
    var lower = text.toLowerCase();
    if (lower.length !== text.length) {
      lower = '';
      for (var c = 0; c < text.length; c++) {
        var one = text.charAt(c).toLowerCase();
        lower += (one.length === 1 ? one : text.charAt(c));
      }
    }

    var claimed = {};
    for (var p = 0; p < phrases.length; p++) {
      var needle = phrases[p].key;
      var from = 0;
      var at;
      while (needle && (at = lower.indexOf(needle, from)) !== -1) {
        from = at + 1;
        var end = at + needle.length;
        // match only at word boundaries: "cake" must not be found in "cakes"
        if (isWordChar(lower.charAt(at - 1)) || isWordChar(lower.charAt(end))) continue;
        // In Japanese and Chinese the neighbour is always a letter: the boundary is the start and end
        // of the word span, i.e. where Segmenter cut ("学生です" in "私は学生です").
        if ((isCjkChar(lower.charAt(at - 1)) || isCjkChar(lower.charAt(at))) && starts.indexOf(at) === -1) continue;
        if ((isCjkChar(lower.charAt(end - 1)) || isCjkChar(lower.charAt(end))) && ends.indexOf(end) === -1) continue;
        var lo = -1;
        var hi = -1;
        for (var w = 0; w < starts.length; w++) {
          if (lo === -1 && starts[w] >= at && starts[w] < end) lo = w;
          if (ends[w] > at && ends[w] <= end) hi = w;
        }
        if (lo === -1 || hi === -1 || hi < lo) continue;
        var busy = false;
        for (var k = lo; k <= hi; k++) if (claimed[k]) { busy = true; break; }
        if (busy) continue;
        for (k = lo; k <= hi; k++) claimed[k] = 1;
        this.markPhrase(lo, hi, phrases[p]);
        from = end;
      }
    }
  };

  Overlay.prototype.markPhrase = function (lo, hi, saved) {
    for (var i = lo; i <= hi; i++) {
      var span = this.wordSpans[i];
      span.classList.add('phr');
      var wordGloss = wordGlossOf(span);
      if (wordGloss) wordGloss.parentNode.removeChild(wordGloss);
    }

    // A phrase covering the whole cue: its translation on a separate line under it. DUAL already has
    // a translation line - do not write it twice.
    var whole = lo === 0 && hi === this.wordSpans.length - 1;
    if (whole && mode === 'dual') return;

    var el = document.createElement('span');
    el.className = whole ? 'gloss ph blk' : 'gloss ph';
    if (whole) {
      this.original.appendChild(el);
    } else {
      var anchor = glossAnchor(this.wordSpans[hi]);
      anchor.parentNode.insertBefore(el, anchor.nextSibling);
    }

    var phrase = saved.word;
    var text = saved.translation || this.phraseCached(phrase) || '';
    if (text) { el.textContent = text; return; }

    // The entry has no translation (saved before it arrived) - fetch it, one request per phrase.
    // The cue may be re-rendered while the request is in flight: keep all captions of this phrase
    // in a list, otherwise the translation reached a discarded element and the new one stayed empty.
    if (translatorBroken()) return;
    if (this.glossFailed[phrase]) return;
    var waiting = this.glossPending[phrase];
    if (waiting) { waiting.push(el); return; }
    this.glossPending[phrase] = [el];
    var self_ = this;
    // strict - as for a word caption (syncGloss): no guess is written into the word list.
    this.phraseTranslate(phrase, true).then(function (out) {
      var list = self_.glossPending[phrase] || [];
      delete self_.glossPending[phrase];
      if (!out) return;
      vocabulary.fill(phrase, 'phrase', { translation: out });
      var wrote = false;
      for (var gi = 0; gi < list.length; gi++) {
        if (!list[gi].parentNode) continue;
        list[gi].textContent = out;
        wrote = true;
      }
      if (wrote) self_.syncLayout();
    }, function (err) {
      delete self_.glossPending[phrase];
      if (err && err.code === 'lang-wait') return;
      self_.glossFailed[phrase] = 1;
    });
  };

  // The caption goes after the punctuation glued to the word: "cake. <translation>", not "cake <translation>.".
  function glossAnchor(span) {
    var next = span.nextSibling;
    if (!next || next.nodeType !== 3) return span;
    var m = /^\S+/.exec(next.textContent);
    if (!m) return span;
    if (m[0].length < next.textContent.length) next.splitText(m[0].length);
    return next;
  }

  function wordGlossOf(span) {
    var next = glossAnchor(span).nextSibling;
    return (next && next.nodeType === 1 && next.className === 'gloss') ? next : null;
  }

  Overlay.prototype.isRareWord = function (word) {
    if (!settings.markRare) return false;
    var clean = String(word || '');
    if (clean.length < 3) return false;
    var lang = this.sourceLanguage();
    var low = clean.toLowerCase();

    // Seen it over and over - so it is hardly rare. This works in any language.
    if (seenWords.known(lang, low)) return false;

    // A proper noun is rare by nature, but there is no point learning it as a word.
    if (isProperNoun(low)) return false;

    // English has a built-in list, so the marks are honest from the first cue.
    if (lang === 'en') return !isCommonWord(low);

    // In other languages rely only on what was watched, and stay silent while it is little:
    // otherwise the whole cue would be underlined and the mark would lose its meaning.
    return seenWords.enough(lang);
  };

  // Captions above rare words. They work only for English subtitles
  // (the list is English) and only if the translation is not into English.
  Overlay.prototype.rareGlossActive = function () {
    if (!settings.rareWords || translator.normLang(settings.targetLanguage) === 'en') return false;
    // English must be known: while the detector accumulates text, French words
    // would get translated as English. When it answers, the cue re-renders (stale).
    var info = this.sourceInfo();
    if (!info.sure && !info.final) { this.detection.stale = true; return false; }
    return info.lang === 'en';
  };

  // Markup is taken from the translation cache instantly; what is not cached is translated
  // in a batch half a second later and only if the cue is still on screen. Rendering the cue
  // itself waits for no request.
  Overlay.prototype.syncRareGlosses = function () {
    var spans = this.wordSpans;
    var active = this.rareGlossActive();
    if (this.rareTimer) { clearTimeout(this.rareTimer); this.rareTimer = null; }
    if (active) this.root.setAttribute('data-rg', '1');
    else this.root.removeAttribute('data-rg');
    var i;
    if (!active || !commonWords.ready()) {
      for (i = 0; i < spans.length; i++) {
        if (!spans[i].classList.contains('rg')) continue;
        spans[i].classList.remove('rg');
        spans[i].removeAttribute('data-gloss');
      }
      if (active) {
        var self0 = this;
        commonWords.load(function () {
          if (!self0.destroyed && self0.wordSpans === spans) self0.syncRareGlosses();
        });
      }
      return;
    }

    var pending = [];
    var inLine = {};
    var count = 0;
    for (i = 0; i < spans.length; i++) {
      var span = spans[i];
      var word = span.textContent;
      // A saved word already has its own caption - a second one above it is redundant.
      var rare = count < CONFIG.rareMaxPerLine && isRareForGloss(word) &&
        !(settings.glossSaved && vocabulary.has(word));
      if (!rare) {
        if (span.classList.contains('rg')) { span.classList.remove('rg'); span.removeAttribute('data-gloss'); }
        continue;
      }
      count++;
      span.classList.add('rg');
      var low = word.toLowerCase();
      var ready = translator.cached(low, 'en');
      if (ready) span.setAttribute('data-gloss', shortGloss(ready));
      else if (!inLine[low]) pending.push(low);
      inLine[low] = 1;
    }
    if (!pending.length || translatorBroken()) return;

    var text = this.currentText;
    var self_ = this;
    this.rareTimer = setTimeout(function () {
      self_.rareTimer = null;
      // The cue changed before half a second passed: no point translating it any more.
      if (self_.destroyed || self_.currentText !== text) return;
      self_.translateRare(pending, text);
    }, CONFIG.rareDelayMs);
  };

  // Two queues in parallel: the built-in translator answers a word in tens of
  // milliseconds, so there is no reason to wait for each in turn, while ten at once would crowd out
  // the tooltip's requests.
  Overlay.prototype.translateRare = function (list, text) {
    var self_ = this;
    var at = 0;
    function next() {
      if (at >= list.length) return;
      if (self_.destroyed || self_.currentText !== text) return;
      var word = list[at++];
      translator.translate(word, 'en', false).then(function (out) {
        if (out) rareMet.translated(word, out);
        if (out && !self_.destroyed && self_.currentText === text) self_.applyRareGloss(word, out);
        next();
      }, function () {
        if (!translatorBroken()) next();
      });
    }
    next();
    next();
  };

  Overlay.prototype.applyRareGloss = function (low, translation) {
    var wrote = false;
    for (var i = 0; i < this.wordSpans.length; i++) {
      var span = this.wordSpans[i];
      if (!span.classList.contains('rg') || span.textContent.toLowerCase() !== low) continue;
      span.setAttribute('data-gloss', shortGloss(translation));
      wrote = true;
    }
    if (wrote) this.syncLayout();
  };

  // Which rare words this cue showed - into the log for the trainer.
  Overlay.prototype.noteRareMet = function () {
    if (!this.root.hasAttribute('data-rg')) return;
    var context = null;
    for (var i = 0; i < this.wordSpans.length; i++) {
      var span = this.wordSpans[i];
      if (!span.classList.contains('rg')) continue;
      if (context === null) context = this.sentenceText();
      rareMet.note(span.textContent, context);
    }
  };

  function shortGloss(text) {
    var t = String(text || '').trim();
    return t.length > CONFIG.rareGlossMaxChars ? t.slice(0, CONFIG.rareGlossMaxChars - 1) + '…' : t;
  }

  Overlay.prototype.syncGloss = function (span, word) {
    var current = wordGlossOf(span);

    if (!settings.glossSaved || !vocabulary.has(word)) {
      if (current) current.parentNode.removeChild(current);
      return;
    }

    var el = current;
    if (!el) {
      el = document.createElement('span');
      el.className = 'gloss';
      var anchor = glossAnchor(span);
      anchor.parentNode.insertBefore(el, anchor.nextSibling);
    }

    var saved = vocabulary.entry(word, 'word');
    var sure = this.sureSource();
    var text = (saved && saved.translation) || (sure && translator.cached(word, sure)) || '';
    if (text) { el.textContent = text; return; }

    // The entry has no translation (saved before it arrived) - fetch it once.
    // The flag lives on the caption node, and paint() creates it anew, so without these
    // two checks every re-render asked for a translation of every word again.
    if (translatorBroken()) return;
    if (this.glossFailed[word]) return;
    if (el.getAttribute('data-pending') === '1') return;
    el.setAttribute('data-pending', '1');
    var self_ = this;
    // strict: the translation goes into the word list, and fill writes only into an empty field - a guess
    // from the fallback language would stay there forever and get ahead of the deferred translation of
    // saveWord. Wait for the language; when it is found, the cue re-renders and the caption
    // asks for the translation again.
    this.withSource(function (lang) {
      return translator.translate(word, lang, false);
    }, true).then(function (out) {
      el.removeAttribute('data-pending');
      if (!out) return;
      vocabulary.fill(word, 'word', { translation: out });
      if (!el.parentNode) return;
      el.textContent = out;
      self_.syncLayout();
    }, function (err) {
      el.removeAttribute('data-pending');
      if (err && err.code === 'lang-wait') return;   // not a failure: the language is still being found out
      self_.glossFailed[word] = 1;
    });
  };

  /* --------- selecting a phrase with the mouse: drag over words, release - saved --------- */

  Overlay.prototype.beginSelection = function (index) {
    this.selAnchor = index;
    this.selFocus = index;
    this.selDragging = true;
    this.root.setAttribute('data-selecting', '1');
    this.paintSelection();
  };

  Overlay.prototype.extendSelection = function (index) {
    if (!this.selDragging) return;
    this.selFocus = index;
    this.paintSelection();
  };

  Overlay.prototype.paintSelection = function () {
    var lo = -1;
    var hi = -1;
    if (this.selAnchor !== null && this.selFocus !== null) {
      lo = Math.min(this.selAnchor, this.selFocus);
      hi = Math.max(this.selAnchor, this.selFocus);
    }
    for (var i = 0; i < this.wordSpans.length; i++) {
      if (i >= lo && i <= hi) this.wordSpans[i].classList.add('sel');
      else this.wordSpans[i].classList.remove('sel');
    }
  };

  Overlay.prototype.clearSelection = function () {
    this.selAnchor = null;
    this.selFocus = null;
    this.selDragging = false;
    this.root.removeAttribute('data-selecting');
    this.paintSelection();
  };

  // The selection text is taken straight from the cue DOM: commas,
  // apostrophes and hyphens between words stay - the phrase goes to translation exactly as it is seen.
  Overlay.prototype.selectionText = function () {
    if (this.selAnchor === null || this.selFocus === null) return '';
    var lo = Math.min(this.selAnchor, this.selFocus);
    var hi = Math.max(this.selAnchor, this.selFocus);
    var first = this.wordSpans[lo];
    var last = this.wordSpans[hi];
    if (!first || !last) return '';

    var nodes = this.original.childNodes;
    var out = '';
    var inside = false;
    for (var i = 0; i < nodes.length; i++) {
      if (nodes[i] === first) inside = true;
      // translation captions next to words are not part of the cue
      if (inside && !(nodes[i].nodeType === 1 && nodes[i].classList.contains('gloss'))) {
        out += nodes[i].textContent;
      }
      if (nodes[i] === last) break;
    }
    return flattenText(out);
  };

  Overlay.prototype.finishSelection = function (e) {
    if (!this.selDragging) return;
    this.selDragging = false;
    // Here, not only in clearSelection: when a phrase is saved the function leaves
    // through savePhrase and does not reach clearSelection.
    this.root.removeAttribute('data-selecting');

    // mouseleave during a drag is ignored, otherwise the selection breaks. If the button
    // was released outside the block, nobody is left to unfreeze - set a short limit.
    var r = this.box.getBoundingClientRect();
    var outside = !e || e.clientX < r.left || e.clientX > r.right ||
      e.clientY < r.top || e.clientY > r.bottom;
    if (outside && this.frozen) this.setFrozen(true, CONFIG.keyFreezeMs);

    if (this.selAnchor === null || this.selFocus === null) return;

    if (this.selFocus === this.selAnchor) { this.clearSelection(); return; }

    var phrase = this.selectionText();
    var anchor = this.wordSpans[Math.min(this.selAnchor, this.selFocus)] || this.box;

    // The click arrives after mouseup: without the flag the drag would also save the word
    // it started on.
    var self_ = this;
    this.suppressClick = true;
    setTimeout(function () { self_.suppressClick = false; }, 0);

    this.savePhrase(phrase, anchor);
  };

  // Alt+A - save the whole visible cue, without the mouse.
  Overlay.prototype.savePhraseLine = function () {
    var text = this.currentText;
    if (!text && this.history.length) text = this.history[this.history.length - 1].text;
    text = flattenText(text || '');
    if (!text) return false;
    // The mouse can be anywhere, mouseleave will not unfreeze - a short limit.
    this.setFrozen(true, CONFIG.keyFreezeMs);
    this.savePhrase(text, this.wordSpans[0] || this.box);
    return true;
  };

  Overlay.prototype.savePhrase = function (phrase, anchorEl) {
    var clean = flattenText(phrase || '');
    if (!clean) return;

    // The same phrase a second time - unsave it (Alt+Z brings it back).
    if (vocabulary.hasPhrase(clean)) { this.removePhrase(clean, anchorEl); return; }

    var context = this.sentenceText();
    var added = vocabulary.add({
      word: clean,
      type: 'phrase',
      translation: this.phraseCached(clean) || '',
      sentence: context === clean ? '' : context,
      sentenceTranslation: context === clean ? '' : (this.phraseCached(context) || ''),
      source: location.host,
      date: new Date().toISOString().slice(0, 10)
    });

    if (added) bumpAdded();
    this.toastMessage(added
      ? T('savedPhrase') + ': ' + clean + '  ·  ' + TN('totalCount', vocabulary.count())
      : T('alreadyPhrase') + ': ' + clean);
    for (var i = 0; i < controllers.length; i++) {
      controllers[i].syncPanel();
      controllers[i].refreshWordMarks();
    }

    // The tooltip itself adds the translation to the entry when it arrives (see showPhraseTip).
    this.showPhraseTip(anchorEl, clean);
  };

  // Tooltip of a selected phrase: the same block as for a word, but translated as a whole -
  // for the idioms people select phrases for.
  Overlay.prototype.showPhraseTip = function (el, phrase) {
    if (this.tipTimer) { clearTimeout(this.tipTimer); this.tipTimer = null; }
    this.tipPinned = false;
    var seq = ++this.tipSeq;
    var self_ = this;
    this.tipWord = phrase;          // Alt+E explains exactly the selected phrase
    this.tipTranslation = null;
    this.tipFinal = null;           // the result of the previous word does not belong to the phrase

    while (this.tip.firstChild) this.tip.removeChild(this.tip.firstChild);

    var srcEl = document.createElement('div');
    srcEl.className = 'tip-src';
    srcEl.textContent = phrase;

    var dstEl = document.createElement('div');
    dstEl.className = 'tip-dst';

    var phraseEl = document.createElement('div');
    phraseEl.className = 'tip-phrase';

    this.tip.appendChild(srcEl);
    this.tip.appendChild(dstEl);
    this.tip.appendChild(phraseEl);
    this.tip.setAttribute('data-show', '1');
    this.tipPhraseEl = phraseEl;
    this.tipPhraseText = null;

    var cached = this.phraseCached(phrase);
    if (cached) {
      dstEl.textContent = cached;
      this.tipTranslation = cached;
      vocabulary.fill(phrase, 'phrase', { translation: cached });
      this.positionTip(el);
      return;
    }

    dstEl.textContent = '…';
    this.positionTip(el);
    var waiting = true;
    waitNote(function () { return waiting && seq === self_.tipSeq; }, function (text) {
      if (dstEl.textContent === text) return;
      dstEl.className = 'tip-dst tip-wait';
      dstEl.textContent = text;
      self_.positionTip(el);
    });
    this.phraseTranslate(phrase).then(function (out) {
      waiting = false;
      vocabulary.fill(phrase, 'phrase', { translation: out || '' });   // the entry is already in the list - add the translation
      if (seq !== self_.tipSeq) return;
      self_.tipTranslation = out || null;
      dstEl.className = 'tip-dst';
      dstEl.textContent = out || '-';
      self_.positionTip(el);
    }, function (err) {
      waiting = false;
      if (seq !== self_.tipSeq) return;
      self_.showTipError(el, dstEl, err, function () { self_.showPhraseTip(el, phrase); });
    });
  };

  // The single point of phrase translation: in the extension build it is replaced by an engine
  // that understands idioms (DeepL, if a key is entered in the popup).
  // strict - see withSource: without a confident language - refusal lang-wait, not a guess.
  Overlay.prototype.phraseTranslate = function (text, strict) {
    return this.withSource(function (lang) {
      return translator.translatePhrase(text, lang, true);
    }, strict);
  };

  Overlay.prototype.phraseCached = function (text) {
    var sure = this.sureSource();
    return sure ? translator.cachedPhrase(text, sure) : null;
  };

  Overlay.prototype.pushHistory = function (text) {
    if (!text) return;
    var last = this.history.length ? this.history[this.history.length - 1] : null;
    if (last && last.text === text) return;
    this.history.push({ text: text, at: this.video.currentTime });
    if (this.history.length > 20) this.history.shift();
  };

  // Phrase translation: <track> tracks have an exact list of cues - assemble the whole
  // sentence (a fragment like "...turns out I'm" is translated by the model as nonsense). For DOM players
  // translate exactly what is on screen: gluing by history on YouTube rolling subtitles
  // gave repeats and garbage, and the viewer expects a translation of what is visible.
  Overlay.prototype.sentenceText = function () {
    if (this.track) return flattenText(this.sentenceFromCues() || this.currentText || '');
    return flattenText(this.currentText || '');
  };

  Overlay.prototype.sentenceFromCues = function () {
    var cues = this.track && this.track.cues;
    var active = (this.frozen && this.frozenCue) ||
      (this.track && this.track.activeCues && this.track.activeCues[0]);
    if (!cues || !active) return this.currentText || '';

    var index = -1;
    for (var i = 0; i < cues.length; i++) {
      if (cues[i] === active) { index = i; break; }
    }
    if (index === -1) return this.currentText || '';

    function cueText(cue) { return flattenText(cleanCueText(cue.text)); }

    var start = index;
    for (var back = 0; back < 3 && start > 0; back++) {
      if (endsSentence(cueText(cues[start - 1]))) break;
      start--;
    }

    var end = index;
    for (var fwd = 0; fwd < 3 && end < cues.length - 1; fwd++) {
      if (endsSentence(cueText(cues[end]))) break;
      end++;
    }

    var parts = [];
    for (var j = start; j <= end; j++) parts.push(cueText(cues[j]));
    return joinPieces(parts, 400);
  };

  /* ---- smooth cue fade-in (1.20) ---- */

  // A new cue fades in over SUB_FADE_MS (ease-out). The text goes into the DOM
  // at once, only the block opacity is animated - no delay, no layout
  // shift. The same cue drawn again does not blink (paint does not even
  // draw it), and these do not count as "new":
  // - a growing and scrolling cue (YouTube live subtitles add word by
  //   word and shift lines up) - the new one shares a line or the start with the previous;
  // - a cue after a very short one (less than SUB_FADE_MIN_SHOWN_MS): frequent changes
  //   with a fade-in each would be blinking;
  // - the same cue coming back after a short gap (SUB_FADE_GAP_MS):
  //   the player rebuilt its subtitle element.
  var SUB_FADE_MS = 150;
  var SUB_FADE_MIN_SHOWN_MS = 300;
  var SUB_FADE_GAP_MS = 500;

  // Pure function (test/unit_fade1311.js): whether to fade in next after prev, if
  // prev stayed on screen for shownMs. An empty prev means there was a gap before next.
  function subFadeNew(prev, next, shownMs) {
    if (!next) return false;
    if (!prev) return true;
    if (shownMs < SUB_FADE_MIN_SHOWN_MS) return false;
    if (next.indexOf(prev) === 0 || prev.indexOf(next) === 0) return false;
    var was = prev.split('\n');
    var now = next.split('\n');
    for (var i = 0; i < now.length; i++) {
      if (now[i].trim() && was.indexOf(now[i]) !== -1) return false;
    }
    return true;
  }

  // Calls paint with the text it draws (empty - the cue is gone).
  Overlay.prototype.noteFade = function (text) {
    var now = Date.now();
    if (!text) {
      if (this.fadeText && !this.fadeGoneAt) this.fadeGoneAt = now;
      return;
    }
    var gone = this.fadeGoneAt;
    var fade = gone && this.fadeText === text && now - gone < SUB_FADE_GAP_MS
      ? false
      : subFadeNew(gone ? '' : (this.fadeText || ''), text, now - (this.fadeAt || 0));
    this.fadeText = text;
    this.fadeAt = now;
    this.fadeGoneAt = 0;
    if (fade) this.fadeIn();
  };

  // Web Animations, not a class with keyframes: restarting a class needs
  // a forced layout recalculation on every cue. A fade-in is already running - do not
  // start again: a jump of opacity back to zero is exactly the blink. System reduced
  // motion - no fade-in.
  Overlay.prototype.fadeIn = function () {
    if (reduceMotion() || typeof this.box.animate !== 'function') return;
    if (this.fadeAnim && this.fadeAnim.playState === 'running') return;
    try {
      this.fadeAnim = this.box.animate([{ opacity: 0 }, { opacity: 1 }], { duration: SUB_FADE_MS, easing: 'ease-out' });
    } catch (e) { this.fadeAnim = null; }
  };

  Overlay.prototype.render = function () {
    if (this.destroyed) return;
    var text = this.sourceText();
    if (text && !this.track && !this.domSeen) this.domSeen = text !== this.staleText && this.pageShows(this.domEl);
    if (text || !(this.quietFrom <= this.video.currentTime)) this.quietFrom = this.video.currentTime;
    this.applyDomHiding(text);

    // Cue history and start time are kept even in OFF: Alt+R depends on them,
    // and it must work regardless of the overlay mode.
    this.pushHistory(text);

    if (!this.isActive()) { this.paint(''); return; }

    // Keep only what is really drawn: Alt+A between cues froze
    // an empty block, and the next cue waited 4.5 s.
    if (this.frozen && this.currentText) {
      this.pendingText = text;
      this.refreshPhrase();      // the sentence may have been completed by the next cue
      return;
    }
    this.paint(text);
  };

  Overlay.prototype.paint = function (text) {
    if (text === this.currentText) return;
    this.currentText = text;
    this.noteFade(text);

    // Look at the language before markup: both the target language and whether
    // the proper-noun sign works for this language depend on it. The detector answers asynchronously and
    // does not delay showing the cue.
    if (text) this.noteSource(text);

    while (this.original.firstChild) this.original.removeChild(this.original.firstChild);
    this.translation.textContent = '';
    this.translationSeq++;
    if (this.rareTimer) { clearTimeout(this.rareTimer); this.rareTimer = null; }
    this.wordSpans = [];
    this.selAnchor = null;
    this.selFocus = null;
    this.selDragging = false;
    this.root.removeAttribute('data-selecting');

    if (!text) { this.syncLayout(); return; }

    var lines = text.split('\n');
    var self_ = this;
    var shown = [];
    var srcLang = this.sourceLanguage();
    // A cue starts at the start of a sentence; a line break inside a subtitle
    // is not a boundary - players break by frame width, not by meaning.
    var atSentenceStart = true;
    for (var i = 0; i < lines.length; i++) {
      if (i > 0) this.original.appendChild(document.createTextNode('\n'));
      var tokens = tokenize(lines[i], srcLang);
      for (var j = 0; j < tokens.length; j++) {
        if (tokens[j].number) {
          // A number is plain cue text: the period inside "1.5" is not the end of a sentence.
          this.original.appendChild(document.createTextNode(tokens[j].text));
          atSentenceStart = false;
          continue;
        }
        if (!tokens[j].word) {
          this.original.appendChild(document.createTextNode(tokens[j].text));
          // Period, exclamation, question mark, ellipsis - a new sentence follows.
          // A dash at the start of a line is a cue of another speaker.
          if (/[.!?\u2026\u2014\u2013\u3002\uff01\uff1f]/.test(tokens[j].text)) atSentenceStart = true;
          continue;
        }
        noteProperNoun(tokens[j].text, atSentenceStart, srcLang);
        atSentenceStart = false;
        var span = document.createElement('span');
        span.className = vocabulary.has(tokens[j].text) ? 'word saved' : 'word';
        if (this.isRareWord(tokens[j].text)) span.classList.add('rare');
        span.textContent = tokens[j].text;
        shown.push(tokens[j].text.toLowerCase());
        (function (el, word, index) {
          el.addEventListener('mouseenter', function () {
            self_.cancelRelease();      // the cursor just moved to the next word
            if (self_.selDragging) { self_.extendSelection(index); return; }
            self_.setFrozen(true);
            self_.pauseForHover();
            self_.showTip(el, word, false);
          });
          el.addEventListener('mouseleave', function () {
            if (self_.selDragging) return;
            self_.hideTipSoon();
          });
          // Held the button and dragged over words - phrase selection; released on the same
          // word - a normal click that saves one word.
          el.addEventListener('mousedown', function (e) {
            if (e.button !== 0) return;
            e.preventDefault();
            e.stopPropagation();
            self_.setFrozen(true);
            self_.pauseForHover();
            self_.beginSelection(index);
          });
          el.addEventListener('click', function (e) {
            e.preventDefault();
            e.stopPropagation();
            if (self_.suppressClick) return;
            self_.saveWord(word);
            self_.showTip(el, word, true);   // click = gesture, the model may be downloaded; the tooltip already knows about the word list
          });
        })(span, tokens[j].text, this.wordSpans.length);
        this.wordSpans.push(span);
        this.original.appendChild(span);
      }
    }

    // Count after markup: otherwise a word from this very cue would
    // make itself familiar.
    // While the Latin-script language is not known, do not count: otherwise French words
    // would settle in the English watched-words dictionary.
    var counted = this.sourceInfo();
    if (settings.markRare && (counted.sure || counted.final)) seenWords.note(srcLang, shown);

    if (settings.glossSaved) this.refreshWordMarks();   // and the rare-word captions too
    else this.syncRareGlosses();
    this.noteRareMet();
    if (mode === 'dual') this.renderTranslationLine();
    this.syncLayout();
  };

  Overlay.prototype.renderTranslationLine = function () {
    var seq = this.translationSeq;
    var self_ = this;
    var flat = this.sentenceText();
    if (!flat) { this.translation.textContent = ''; return; }

    var sure = this.sureSource();
    var cached = sure ? translator.cachedPhrase(flat, sure) : null;
    if (cached) { this.translation.textContent = cached; return; }

    this.translation.textContent = '…';
    var waiting = true;
    this.withSource(function (lang) {
      waitNote(function () { return waiting && seq === self_.translationSeq; }, function (text) {
        if (self_.translation.textContent === text) return;
        self_.translation.textContent = text;
        self_.syncLayout();
      });
      return translator.translatePhrase(flat, lang);
    }, true).then(function (out) {
      waiting = false;
      if (seq !== self_.translationSeq) return;
      self_.translation.textContent = out || '';
      self_.syncLayout();
    }, function (err) {
      waiting = false;
      if (seq !== self_.translationSeq) return;
      self_.translation.textContent = '';
      if (err && err.code === 'lang-wait') return;   // re-renders when the language is known
      // In DUAL an error arrives on every cue - the toast turned into a plate
      // over the video. The same text is repeated no more often than errorRepeatMs.
      var text = describeError(err);
      var now = Date.now();
      if (text === self_.lastError && now - self_.lastErrorAt < CONFIG.errorRepeatMs) return;
      self_.lastError = text;
      self_.lastErrorAt = now;
      self_.toastMessage(text);
    });
  };

  // A word without its cue is often ambiguous. Hebrew is written without vowel points and glues
  // prefixes to the word: ספר is "book", "barber" and "counted". In other languages the same
  // is done by homographs (bank - a bank and a river bank), phrasal verbs (pick up),
  // idioms. Tester feedback was that every third or fourth word was translated wrongly, probably
  // ignoring context. So the word is translated inside its cue: it is
  // marked with square brackets, the whole line is translated, and the tooltip gets what
  // stayed in brackets in the translation. If the brackets got lost, there are several of them, or
  // an untranslated word stayed in brackets - a normal single-word translation.
  // Measured for Hebrew on 54 cues (321 words) with a local script and a stand-in
  // for the Chrome model: ru 73.5% -> 91.6%, en 79.4% -> 95.0%.
  // The translator loses square brackets less often than guillemets, quotes and braces.
  // Since 1.17 - for all languages, measured per language with the same kind of script.
  //
  // The price is an extra request, so:
  // - a standalone word translation is requested only if the cue did not answer within
  //   WORD_IN_LINE_PATIENCE_MS (then it is shown at once, and the meaning from the cue
  //   replaces it when it arrives) or if the brackets failed. No more than two requests
  //   per word: the old one plus the cue;
  // - a cue on which the brackets got lost twice hands its other words straight
  //   to the normal translation; so does a language pair where the brackets never worked within
  //   WORD_IN_LINE_PAIR_GIVEUP attempts, until the page is reloaded.
  var WORD_IN_LINE_MAX = 200;              // longer is not a cue but a paragraph: slow and costly
  var WORD_IN_LINE_PATIENCE_MS = 400;      // longer than this a tooltip with "…" already looks hung
  var WORD_IN_LINE_PAIR_GIVEUP = 6;

  // Languages where a word is not a word: Thai, Lao, Khmer and Burmese are written
  // without spaces, and the tokenizer returns a whole piece of the phrase - then almost the whole cue
  // goes into the brackets, and no context is left.
  var WORD_IN_LINE_OFF = { th: 1, lo: 1, km: 1, my: 1 };

  // The script of the language and of the text. It shows that the translator left the word as it was,
  // and that the language guess contradicts the text (Latin is not Russian, even on
  // a page with lang="ru"). Latin only for languages from the list: the script of an
  // unknown language is not guessed, and so not checked either.
  var WORD_SCRIPTS = {
    latn: /[A-Za-zÀ-ɏḀ-ỿ]/,
    cyrl: /[Ѐ-ӿ]/,
    grek: /[Ͱ-Ͽἀ-῿]/,
    hebr: /[֐-׿]/,
    arab: /[؀-ۿݐ-ݿ]/,
    deva: /[ऀ-ॿ]/,
    beng: /[ঀ-৿]/,
    taml: /[஀-௿]/,
    telu: /[ఀ-౿]/,
    knda: /[ಀ-೿]/,
    thai: /[฀-๿]/,
    hang: /[가-힯ᄀ-ᇿ㄰-㆏]/,
    cjk: /[぀-ヿ㐀-䶿一-鿿]/
  };
  var SCRIPT_OF = {
    el: 'grek', he: 'hebr', iw: 'hebr', ar: 'arab', fa: 'arab', ur: 'arab',
    hi: 'deva', mr: 'deva', ne: 'deva', bn: 'beng', ta: 'taml', te: 'telu', kn: 'knda',
    th: 'thai', ko: 'hang', ja: 'cjk', zh: 'cjk'
  };
  var LATIN_LANGS = ('en es de fr it pt pl cs sk sl hr bs nl sv da no nb nn fi et lv lt hu ro ' +
    'tr az id ms vi tl fil ca eu gl ga cy is mt sq af sw').split(' ');
  // The translator into these languages sometimes returns mirrored brackets: "]word[".
  var RTL_LANGS = { he: 1, iw: 1, ar: 1, fa: 1, ur: 1 };

  function langScript(lang) {
    var l = translator.normLang(lang);
    if (!l) return null;
    if (CYRILLIC_LANGS.indexOf(l) !== -1) return 'cyrl';
    if (SCRIPT_OF[l]) return SCRIPT_OF[l];
    return LATIN_LANGS.indexOf(l) !== -1 ? 'latn' : null;
  }

  // Text script: an unambiguous script (guessScriptLanguage), otherwise Latin,
  // otherwise null - no letters of a known script, nothing to compare with.
  function textScript(text) {
    var byScript = guessScriptLanguage(text);
    if (byScript) return langScript(byScript);
    return WORD_SCRIPTS.latn.test(String(text || '')) ? 'latn' : null;
  }

  // The language lang does not contradict the text script. A language with an unknown script for text
  // in a known script does: Bengali does not fit Latin text.
  function langFitsText(lang, text) {
    var script = textScript(text);
    if (!script || !lang) return true;
    return langScript(lang) === script;
  }

  function wordTarget() {
    var t = null;
    try { t = settings && settings.targetLanguage; } catch (e) { t = null; }
    return t || CONFIG.targetLanguage;     // compared as a whole: zh-Hant without its tail is Simplified Chinese
  }

  // Comparison without case and edge punctuation: "Bank," and "bank" are one word.
  function foldWord(text) {
    return String(text || '').toLowerCase().replace(/[\s.,!?;:«»"'()\-¿¡„“”‘’。、，！？：；「」『』（）·…]+/g, ' ').trim();
  }

  // A word goes through its cue if the language allows. A proper noun
  // needs no translation at all, let alone in context: "Mark" in "Mark left"
  // the translator happily turns into a "mark".
  function wordInLineAllowed(word, src, tgt) {
    if (!src || !tgt || src === translator.normLang(tgt) || WORD_IN_LINE_OFF[src]) return false;
    if (!langScript(src)) return false;
    if (isProperNoun(word)) return false;
    return true;
  }

  // The cue as on screen, the hovered word in brackets. null if the cue itself
  // already has brackets: the translation would not tell which of them are ours.
  function markWordInLine(box, el) {
    var parts = [];
    var found = false;
    for (var node = box.firstChild; node; node = node.nextSibling) {
      // translation captions of saved words (glossSaved) are not part of the cue
      if (node.nodeType === 1 && node.classList.contains('gloss')) continue;
      var text = node.textContent || '';
      if (node === el) { parts.push('[' + text + ']'); found = true; }
      else parts.push(text);
    }
    var line = flattenText(parts.join(''));
    if (!found || line.split('[').length !== 2 || line.split(']').length !== 2) return null;
    // Full-width brackets in the cue (【新闻】, ［音楽］ - speaker and sound labels)
    // would be taken as ours by normalizeBrackets in the answer: if the translator lost our [ ],
    // the tooltip would get the translation of the label, not of the word.
    if (/[［【〔〖⟦］】〕〗⟧]/.test(line)) return null;
    return line;
  }

  // The translator into Chinese and Japanese turns [ ] into full-width
  // brackets 【】［］〔〕, sometimes into corner quotes 「」. Corner quotes are normal Japanese
  // quotes, so they count as brackets only if there is no [ ] at all, there is
  // exactly one pair, and the cue itself had no quotes.
  function normalizeBrackets(text, line) {
    var t = String(text || '').replace(/[［【〔〖⟦]/g, '[').replace(/[］】〕〗⟧]/g, ']');
    if (t.indexOf('[') === -1 && t.indexOf(']') === -1 && !/[「」『』"“”«»]/.test(line || '') &&
        t.split('「').length === 2 && t.split('」').length === 2 && t.indexOf('「') < t.indexOf('」')) {
      t = t.replace('「', '[').replace('」', ']');
    }
    return t;
  }

  // What stayed in brackets in the cue translation. Empty, more than 5 words, brackets
  // not a single pair, a word in the source language left in brackets (if the
  // languages have different scripts) or the translator moved the brackets to a neighbouring word - no word
  // translation can be taken from here, null. ctx: { src, tgt, line, plain } - languages,
  // the cue with brackets and the standalone word translation if it is already known.
  function pickMarked(out, ctx) {
    ctx = ctx || {};
    var text = normalizeBrackets(out, ctx.line);
    if (text.split('[').length !== 2 || text.split(']').length !== 2) return null;
    var open = text.indexOf('[');
    var close = text.indexOf(']');
    if (close < open) {
      if (!RTL_LANGS[translator.normLang(ctx.tgt)]) return null;
      var swap = open; open = close; close = swap;
    }
    var got = text.slice(open + 1, close).replace(/^[\s.,!?;:«»"'()\-¿¡„“”‘’。、，！？：；「」『』（）·…]+|[\s.,!?;:«»"'()\-¿¡„“”‘’。、，！？：；「」『』（）·…]+$/g, '');
    if (!got || got.split(/\s+/).length > 5 || got.length > 60) return null;
    var srcScript = langScript(ctx.src || 'he');
    var tgtScript = langScript(ctx.tgt);
    if (srcScript && srcScript !== tgtScript && WORD_SCRIPTS[srcScript].test(got)) return null;
    // The brackets moved: the standalone word translation stands in the line outside the brackets, and
    // the brackets hold something else. Visible only when the word translation is already known.
    if (ctx.plain) {
      var plain = foldWord(ctx.plain);
      var inside = foldWord(got);
      var outside = foldWord(text.slice(0, open) + ' ' + text.slice(close + 1));
      var spaced = tgtScript !== 'cjk' && tgtScript !== 'thai';
      var there = spaced ? (' ' + outside + ' ').indexOf(' ' + plain + ' ') !== -1 : outside.indexOf(plain) !== -1;
      if (plain && there && inside.indexOf(plain) === -1 && plain.indexOf(inside) === -1) return null;
    }
    return got;
  }

  // Cue memory: (cue without brackets, language, target language) -> how many of its words
  // worked and how many lost the brackets, plus requests in flight - if the cursor came back to
  // a word while its cue is still being translated, no second request is needed.
  var wordLines = new Map();
  var wordPairs = {};

  function wordLineMemo(line, src, tgt) {
    var key = src + '|' + tgt + '|' + line.replace('[', '').replace(']', '');
    var memo = wordLines.get(key);
    if (memo) { wordLines.delete(key); wordLines.set(key, memo); return memo; }
    if (wordLines.size >= 60) wordLines.delete(wordLines.keys().next().value);
    memo = { ok: 0, lost: 0, seen: {}, pending: {} };
    wordLines.set(key, memo);
    return memo;
  }

  function wordPairMemo(src, tgt) {
    var key = src + '|' + tgt;
    return wordPairs[key] || (wordPairs[key] = { ok: 0, lost: 0 });
  }

  // Word translation for the tooltip and the word list - in the context of the cue (see above), with
  // a fallback to a single-word translation. onEarly(translation) is optional: called
  // if the cue takes longer than WORD_IN_LINE_PATIENCE_MS and the word translation is already
  // ready - the tooltip shows it without waiting for the meaning from the cue.
  Overlay.prototype.wordTranslation = function (el, word, lang, allowDownload, onEarly) {
    var src = translator.normLang(lang);
    var tgt = wordTarget();
    var line = el && wordInLineAllowed(word, src, tgt) ? markWordInLine(this.original, el) : null;
    // The word is the whole cue (or the whole piece without spaces): there is no context.
    if (line && (line.length > WORD_IN_LINE_MAX + 2 || !HAS_LETTER_RE.test(line.replace(/\[[^\]]*\]/, '')))) line = null;
    var memo = line ? wordLineMemo(line, src, tgt) : null;
    var pair = line ? wordPairMemo(src, tgt) : null;
    if (memo && memo.lost >= 2 && !memo.ok) line = null;
    if (pair && pair.lost >= WORD_IN_LINE_PAIR_GIVEUP && !pair.ok) line = null;
    if (!line) return translator.translate(word, lang, allowDownload);

    var plain = null;
    var plainOut = translator.cached(word, lang);
    function plainJob() {
      if (!plain) {
        plain = translator.translate(word, lang, allowDownload);
        plain.then(function (out) { plainOut = out; }, function () { /* whoever is waiting shows the error */ });
      }
      return plain;
    }
    var settled = false;
    var timer = onEarly ? setTimeout(function () {
      if (settled) return;
      plainJob().then(function (out) { if (!settled && out) onEarly(out); }, function () { /* wait for the cue */ });
    }, WORD_IN_LINE_PATIENCE_MS) : null;
    function done() { settled = true; if (timer) clearTimeout(timer); }

    var job = memo.pending[line];
    if (!job) {
      job = memo.pending[line] = translator.translate(line, lang, allowDownload);
      job.then(function () { delete memo.pending[line]; }, function () { delete memo.pending[line]; });
    }
    var sameScript = langScript(src) === langScript(tgt);
    return job.then(function (out) {
      var got = pickMarked(out, { src: src, tgt: tgt, line: line, plain: plainOut });
      // A word is counted once: a repeated hover is not a new bracket attempt.
      if (!memo.seen[line]) {
        memo.seen[line] = 1;
        if (got) { memo.ok++; pair.ok++; } else { memo.lost++; pair.lost++; }
      }
      if (!got) return plainJob();
      // One script: "[Hamburger]" in a German translation of an English cue may
      // be both a translation and an untranslated word. Trust it only if the
      // standalone word translation does not change it either.
      if (sameScript && foldWord(got) === foldWord(word)) {
        return plainJob().then(function (p) { return p && foldWord(p) !== foldWord(word) ? p : got; },
          function () { return got; });
      }
      return got;
    }, function () { return plainJob(); }).then(function (v) { done(); return v; },
      function (e) { done(); throw e; });
  };

  /* ---- 1.21: other translations of a word and "by meaning" ----
     Chrome has no synonym dictionary, translate() returns one string. The honest source
     on the device is the same translator asked differently: the word in the cue (that is
     the main translation), the word on its own and - only for an English source -
     "to <word>" and "the <word>" (verb and noun reading). For ambiguous words
     this gives 1-2 real other meanings, for unambiguous ones nothing, and then there is no block.
     Asked after the main translation and only while the tooltip is open. */
  var WORD_VARIANTS_MAX = 2;
  var WORD_VARIANTS_DELAY_MS = 250;
  var TIP_SENSE_GRACE_MS = 450;
  // Function words: "to it" would be returned by the translator in a prepositional form (Russian "to him"), and it
  // would appear under "it" as another translation. A closed list, not guessing.
  var VARIANT_NO_PROBE = {};
  ('to the a an i it is was are be been he she we you they this that and or of in on at ' +
    'for with not do does did have has had my your his her').split(' ').forEach(function (w) { VARIANT_NO_PROBE[w] = 1; });

  // Case, edge punctuation and spaces are not another translation: "Run." = "run".
  function variantKey(text) {
    return String(text || '').toLowerCase().replace(/^[\s\p{P}]+|[\s\p{P}]+$/gu, '').replace(/\s+/g, ' ');
  }

  function wordProbes(word, lang) {
    var out = [word];
    if (translator.normLang(lang) === 'en' && /^[A-Za-z][A-Za-z'-]+$/.test(word) &&
        !VARIANT_NO_PROBE[word.toLowerCase()] && !isProperNoun(word)) {
      // An adverb in -ly is never a verb: "to quickly" is only noise.
      if (!/ly$/i.test(word)) out.push('to ' + word);
      out.push('the ' + word);
    }
    return out;
  }

  // All variant queries are already in the translator cache (the same word again,
  // a click-save) - draw at once, without delay: otherwise the variants and the button
  // would disappear and jump back under a still cursor.
  function wordVariantsCached(word, lang, tgt) {
    var probes = wordProbes(word, lang);
    for (var i = 0; i < probes.length; i++) if (translator.cached(probes[i], lang, tgt) === null) return false;
    return true;
  }

  // Up to two translations different from the shown one and from each other. An echo of the query
  // (the translator returned "to run" as is) is not a variant; a refusal on one query
  // simply means no such variant.
  function wordVariants(word, lang, tgt, shown, alive) {
    var probes = wordProbes(word, lang);
    return Promise.all(probes.map(function (p) {
      if (!alive()) return null;
      return translator.translate(p, lang, false, tgt).then(null, function () { return null; });
    })).then(function (outs) {
      var seen = {};
      seen[variantKey(shown)] = 1;
      for (var p = 0; p < probes.length; p++) seen[variantKey(probes[p])] = 1;
      var list = [];
      for (var i = 0; i < outs.length && list.length < WORD_VARIANTS_MAX; i++) {
        var k = variantKey(outs[i]);
        if (!k || seen[k]) continue;
        seen[k] = 1;
        list.push(String(outs[i]).trim());
      }
      return list;
    });
  }

  // Meaning engines: { model: Prompt API downloaded, deepl: the deepl-user-text flag and a key }.
  // The userscript has neither - there is no "by meaning" button; the extension
  // asks the worker (the extension build replaces these functions).
  // Extension: the model and the DeepL key live in the worker, it is asked no more than once a
  // minute. deepl - only with the deepl-user-text flag (features.js) and only if
  // the worker answered that a key is set and not paused: the content script does not need the key itself, and it
  // never comes here. Flag OFF - no message carries deepl: true.
  var senseCache = null;
  function deeplAllowed() {
    return typeof isProFeatureEnabled === 'function' && isProFeatureEnabled('deepl-user-text');
  }
  function senseEngines() {
    if (senseCache && Date.now() - senseCache.at < 60000) return senseCache.job;
    var job = sendBg({ kind: 'sub-status', target: settings.targetLanguage }).then(function (st) {
      return { model: !!st && st.model === 'available', deepl: deeplAllowed() && !!st && st.deepl === true };
    }, function () { return { model: false, deepl: false }; });
    senseCache = { at: Date.now(), job: job };
    return job;
  }
  // { text, engine: 'model'|'deepl' } or a refusal. model - the same sub-explain as Alt+E.
  function senseAsk(word, sentence, src, tgt, model) {
    if (model) {
      return sendBg({ kind: 'sub-explain', word: word, sentence: sentence, target: tgt }).then(function (text) {
        return { text: text, engine: 'model' };
      });
    }
    if (!deeplAllowed()) return Promise.reject(new Error('no-engine'));
    return sendBg({ kind: 'sense', word: word, sentence: sentence, src: src, tgt: tgt, deepl: true });
  }
  function senseLabel() { return T('tipSense'); }
  function senseFailed() { return T('explainFailed'); }

  // The DeepL variant - the word with its cue in context - only with the flag and a key and
  // only without the model: with the model the worker would answer with an explanation, not a translation.
  // Answers are remembered: hovering the same word in the same cue again is not a new
  // DeepL request (the user's quota). A refusal is not remembered - it may have been temporary.
  var DEEPL_VARIANTS_MAX = 200;
  var deeplVariants = new Map();

  function deeplVariant(eng, word, sentence, src, tgt) {
    if (!eng.deepl || eng.model) return Promise.resolve(null);
    var key = src + '|' + tgt + '|' + word + '|' + sentence;
    var job = deeplVariants.get(key);
    if (job) return job.then(null, function () { return null; });
    job = senseAsk(word, sentence, src, tgt, false).then(function (r) {
      return r && r.engine === 'deepl' && r.text ? String(r.text).trim() : null;
    });
    job.then(null, function () { if (deeplVariants.get(key) === job) deeplVariants.delete(key); });
    if (deeplVariants.size >= DEEPL_VARIANTS_MAX) deeplVariants.delete(deeplVariants.keys().next().value);
    deeplVariants.set(key, job);
    return job.then(null, function () { return null; });
  }

  Overlay.prototype.tipExtras = function (seq, el, word, lang, shown) {
    var self_ = this;
    function alive() { return seq === self_.tipSeq && self_.tip.getAttribute('data-show') === '1'; }
    var sentence = this.sentenceText() || word;
    var tgt = wordTarget();
    var now = wordVariantsCached(word, lang, tgt);
    function run() {
      if (!alive()) return;
      // Via then: a synchronous refusal (no bridge to the worker) also just means "no variants".
      Promise.resolve().then(senseEngines).then(function (eng) {
        if (!alive()) return;
        return Promise.all([wordVariants(word, lang, tgt, shown, alive),
          deeplVariant(eng, word, sentence, lang, tgt)]).then(function (r) {
          if (!alive()) return;
          // All at once: a button appearing before the variants would move from under the cursor.
          self_.paintVariants(el, shown, r[0], r[1]);
          if (eng.model || eng.deepl) self_.addSenseButton(seq, el, word, sentence, lang, tgt, eng);
        });
      }).then(null, function () { /* no variants: the main translation is already shown */ });
    }
    if (now) run();
    else setTimeout(run, WORD_VARIANTS_DELAY_MS);
  };

  // What to show: Chrome's variants and (as a third line) DeepL, if it said something
  // new. null - nothing new, there will be no block at all.
  function freshVariants(shown, list, deepl) {
    var seen = {};
    seen[variantKey(shown)] = 1;
    for (var i = 0; i < list.length; i++) seen[variantKey(list[i])] = 1;
    if (deepl && seen[variantKey(deepl)]) deepl = null;
    return list.length || deepl ? { list: list, deepl: deepl } : null;
  }

  Overlay.prototype.paintVariants = function (el, shown, list, deepl) {
    var fresh = freshVariants(shown, list, deepl);
    if (!fresh) return;
    var box = document.createElement('div');
    box.className = 'tip-alts';
    function row(text, cls) {
      var a = document.createElement('div');
      a.className = cls;
      a.textContent = text;
      box.appendChild(a);
    }
    for (var j = 0; j < fresh.list.length; j++) row(fresh.list[j], 'tip-alt');
    if (fresh.deepl) row(fresh.deepl, 'tip-alt tip-alt-deepl');
    var dst = this.tip.querySelector('.tip-dst');
    this.tip.insertBefore(box, dst ? dst.nextSibling : null);
    this.positionTip(el);
  };

  // The button lives in a tooltip that does not catch the cursor: hovering the button keeps
  // the tooltip open, leaving it is a normal close.
  Overlay.prototype.addSenseButton = function (seq, el, word, sentence, lang, tgt, eng) {
    var self_ = this;
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'tip-sense';
    btn.textContent = senseLabel();
    btn.addEventListener('mouseenter', function () {
      if (self_.tipTimer) { clearTimeout(self_.tipTimer); self_.tipTimer = null; }
      self_.cancelRelease();
    });
    // The tooltip is a sibling of .box, its mouseleave does not reach here: leaving the button
    // releases the cue too (and the hover pause), not only hides the tooltip.
    btn.addEventListener('mouseleave', function () { self_.scheduleRelease(); });
    btn.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); });
    // As with the panel: a press on the button does not reach the player (pause, full screen).
    ['pointerdown', 'pointerup', 'mouseup', 'dblclick'].forEach(function (type) {
      btn.addEventListener(type, function (e) { e.stopPropagation(); });
    });
    btn.addEventListener('click', function (e) {
      e.preventDefault();
      e.stopPropagation();
      if (seq !== self_.tipSeq || btn.disabled) return;
      // While there is no answer, a second click is another model run or a paid request.
      btn.disabled = true;
      function ready() { btn.disabled = false; }
      if (eng.model && typeof self_.explainTip === 'function') {
        if (!self_.explainTip(ready)) ready();
        return;
      }
      var out = self_.tipPhraseEl;
      if (!out) { ready(); return; }
      self_.tipPinned = true;
      self_.setFrozen(true);
      out.textContent = '…';
      senseAsk(word, sentence, lang, tgt, eng.model).then(function (r) {
        ready();
        if (seq !== self_.tipSeq) return;
        out.textContent = (r && r.text) || senseFailed();
        self_.positionTip(el);
      }, function () {
        ready();
        if (seq !== self_.tipSeq) return;
        out.textContent = senseFailed();
        self_.positionTip(el);
      });
    });
    var note = this.tip.querySelector('.tip-note');
    this.tip.insertBefore(btn, note);
    this.positionTip(el);
  };

  // There will be no translation into this language: it can be changed right in the tooltip. The advice "change it in ⚙"
  // sent a newcomer looking for a gear they had not seen yet.
  var TIP_LANG_CODES = { 'same-language': 1, unavailable: 1, 'create-failed': 1, 'create-timeout': 1 };

  Overlay.prototype.showTipError = function (el, dstEl, err, again) {
    var self_ = this;
    dstEl.className = 'tip-dst tip-err';
    dstEl.textContent = describeError(err);
    if (err && TIP_LANG_CODES[err.code]) {
      dstEl.textContent = dstEl.textContent.replace(T('errSameFix'), '');
      var row = document.createElement('label');
      row.className = 'tip-lang';
      row.appendChild(document.createTextNode(T('rowLang')));
      var select = document.createElement('select');
      for (var i = 0; i < TARGET_LANGUAGES.length; i++) {
        var option = document.createElement('option');
        option.value = TARGET_LANGUAGES[i].code;
        option.textContent = TARGET_LANGUAGES[i].label;
        select.appendChild(option);
      }
      select.value = settings.targetLanguage;
      // The system draws the list menu: the cursor moves into it, and the tooltip would close.
      // Pin it on the first press; Esc or another word releases it.
      function hold() {
        self_.cancelRelease();
        if (self_.tipTimer) { clearTimeout(self_.tipTimer); self_.tipTimer = null; }
      }
      function pin() { hold(); self_.tipPinned = true; self_.setFrozen(true); }
      row.addEventListener('mouseenter', hold);
      row.addEventListener('mouseleave', function () { self_.scheduleRelease(); });
      row.addEventListener('focusin', pin);
      ['click', 'dblclick', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'wheel', 'keydown', 'keyup', 'keypress'].forEach(function (type) {
        row.addEventListener(type, function (e) { e.stopPropagation(); });
      });
      select.addEventListener('change', function () {
        updateSetting('targetLanguage', select.value);
        for (var c = 0; c < controllers.length; c++) controllers[c].syncPanel();
        self_.glossFailed = {};
        if (mode === 'dual') self_.renderTranslationLine();
        self_.warmUp();
        if (!el.isConnected) { self_.hideTip(); return; }
        again();
        pin();
      });
      row.appendChild(select);
      this.tip.insertBefore(row, dstEl.nextSibling);
    }
    this.positionTip(el);
  };

  Overlay.prototype.showTip = function (el, word, allowDownload) {
    if (this.tipTimer) { clearTimeout(this.tipTimer); this.tipTimer = null; }
    this.tipPinned = false;   // hovered another word - release the previous explanation
    var seq = ++this.tipSeq;
    var self_ = this;
    var phrase = this.sentenceText();
    var sure = this.sureSource();
    this.tipWord = word;
    this.tipTranslation = null;
    this.tipFinal = null;
    // A click on a word is a gesture: the language detector model, if it was waiting for one, downloads now.
    if (allowDownload) this.retryDetection();

    while (this.tip.firstChild) this.tip.removeChild(this.tip.firstChild);

    var srcEl = document.createElement('div');
    srcEl.className = 'tip-src';
    srcEl.textContent = word;

    var dstEl = document.createElement('div');
    dstEl.className = 'tip-dst';
    dstEl.textContent = '…';

    var phraseEl = document.createElement('div');
    phraseEl.className = 'tip-phrase';

    this.tip.appendChild(srcEl);
    this.tip.appendChild(dstEl);
    this.tip.appendChild(phraseEl);
    // The hint used to be only on saved words, so the user never learned
    // about the click and Alt+E at all.
    var noteEl = document.createElement('div');
    noteEl.className = 'tip-note';
    noteEl.textContent = joinDot([vocabulary.has(word) ? T('tipSaved') : T('tipUnsaved'),
      aiOffered() ? TK('tipExplains', 'explain') : '', TK('tipSpeaks', 'speak')]);
    this.tip.appendChild(noteEl);
    this.tip.setAttribute('data-show', '1');
    // Moving the mouse straight to the next word does not clear the previous highlight - clear it ourselves.
    var lit = this.original.querySelectorAll('.word[data-active="1"]');
    for (var li = 0; li < lit.length; li++) {
      if (lit[li] !== el) lit[li].removeAttribute('data-active');
    }
    el.setAttribute('data-active', '1');
    this.positionTip(el);

    this.tipPhraseEl = phraseEl;
    this.tipPhraseText = null;

    var waiting = true;
    waitNote(function () { return waiting && seq === self_.tipSeq; }, function (text) {
      if (dstEl.textContent === text) return;
      dstEl.className = 'tip-dst tip-wait';
      dstEl.textContent = text;
      self_.positionTip(el);
    });

    var from = null;   // the language the tooltip translated from; null - a guess
    var final = this.withSource(function (lang, info) {
      from = info.sure ? lang : null;
      // A translation from the fallback language would silently look like a normal translation - but it is
      // a guess. Say so plainly and show where to pick the language.
      if (!info.sure && seq === self_.tipSeq) {
        var unsureEl = document.createElement('div');
        unsureEl.className = 'tip-note';
        unsureEl.textContent = T('srcUnsure');
        self_.tip.insertBefore(unsureEl, noteEl);
      }
      // The cue takes long - first the standalone word translation; the meaning from the
      // cue replaces it when it arrives. An answer for a previous word does not get
      // here: it has another seq.
      return self_.wordTranslation(el, word, lang, allowDownload, function (early) {
        if (seq !== self_.tipSeq || !waiting) return;
        waiting = false;
        dstEl.className = 'tip-dst';
        dstEl.textContent = early;
        self_.positionTip(el);
      });
    });
    // The word list waits for the same result the tooltip will show (see saveWord) - but only
    // a translation from a known language. A guess "as if from English" would stay in the entry
    // for long: fill only adds to empty fields, and a translation from the language
    // the detector names later would no longer get in. null - the word list asks itself.
    this.tipFinal = final.then(function (out) { return from ? out : null; }, function () { return null; });
    final.then(function (out) {
      waiting = false;
      if (seq !== self_.tipSeq) return;
      self_.tipTranslation = (from && out) || null;
      // Other translations and "by meaning" only from a known language: variants of a
      // guess "as if from English" would be a guess squared.
      if (from && out) self_.tipExtras(seq, el, word, from, out);
      var text = out || '-';
      // The same text as already shown by the early translation - leave it: no blinking.
      if (dstEl.textContent === text && dstEl.className === 'tip-dst') return;
      dstEl.className = 'tip-dst';
      dstEl.textContent = text;
      self_.positionTip(el);
    }, function (err) {
      waiting = false;
      if (seq !== self_.tipSeq) return;
      self_.showTipError(el, dstEl, err, function () { self_.showTip(el, word, true); });
    });

    if (settings.phraseInTip && phrase && phrase !== word) {
      this.tipPhraseText = phrase;
      var cachedPhrase = sure ? translator.cachedPhrase(phrase, sure) : null;
      if (cachedPhrase) {
        phraseEl.textContent = cachedPhrase;
        this.positionTip(el);
      } else {
        this.withSource(function (lang) {
          return translator.translatePhrase(phrase, lang);
        }).then(function (out) {
          if (seq !== self_.tipSeq) return;
          phraseEl.textContent = out || '';
          self_.positionTip(el);
        }, function () { /* the error is already shown in the main tooltip block */ });
      }
    }
  };

  // The sentence may have been completed by the next cue while the cursor holds the current one.
  Overlay.prototype.refreshPhrase = function () {
    if (!settings.phraseInTip) return;
    if (!this.tipPhraseEl || this.tip.getAttribute('data-show') !== '1') return;

    var sentence = this.sentenceText();
    if (!sentence || sentence === this.tipPhraseText) return;

    this.tipPhraseText = sentence;
    var el = this.tipPhraseEl;
    var seq = this.tipSeq;
    var self_ = this;
    this.withSource(function (lang) {
      return translator.translatePhrase(sentence, lang);
    }).then(function (out) {
      if (seq !== self_.tipSeq || el !== self_.tipPhraseEl) return;
      el.textContent = out || '';
    }, function () { /* silently: the main word translation is already shown */ });
  };

  // Alt+E: explaining a word in the context of the phrase through the Prompt API (on-device LLM).
  // The API itself lives in the service worker - Chrome does not give it to content scripts.
  // done (optional) - an answer or a refusal arrived: the "by meaning" button can be pressed again.
  Overlay.prototype.explainTip = function (done) {
    if (this.tip.getAttribute('data-show') !== '1' || !this.tipWord) return false;
    var el = this.tipPhraseEl;
    if (!el) return false;
    var seq = this.tipSeq;
    var word = this.tipWord;
    var self_ = this;

    this.setFrozen(true);   // restarts the 15-second cue freeze limit
    // An explanation is a paragraph the user asked to read. The tooltip lives while
    // the cursor stays exactly on the word, so without pinning it died
    // 90ms after the user moved the mouse to read the answer.
    this.tipPinned = true;
    el.textContent = T('explaining');
    // The first time Chrome downloads its AI - minutes, not seconds: say so at once.
    var waiting = true;
    sendBg({ kind: 'sub-status', target: settings.targetLanguage }).then(function (st) {
      var model = st && st.model;
      if (!waiting || seq !== self_.tipSeq || (model !== 'downloadable' && model !== 'downloading')) return;
      el.textContent = T('aiLoading');
      self_.positionTip(self_.original.querySelector('.word[data-active="1"]') || self_.box);
    }, function () { /* not known - "Explaining…" stays */ });

    sendBg({
      kind: 'sub-explain',
      word: word,
      sentence: this.sentenceText(),
      target: settings.targetLanguage
    }).then(function (out) {
      waiting = false;
      if (done) done();
      // The model may think longer than the tooltip lives (the first run takes minutes to
      // download). The answer is not thrown away: if the tooltip closed, it is shown as a toast.
      if (seq === self_.tipSeq) {
        // The freeze limit is counted from the answer: the model thinks for seconds, and the reading
        // time went into waiting.
        self_.setFrozen(true);
        el.textContent = out || '';
        self_.positionTip(self_.original.querySelector('.word[data-active="1"]') || self_.box);
      } else if (out) {
        self_.toastMessage(word + ' - ' + out, 12000);
      }
    }, function (err) {
      waiting = false;
      if (done) done();
      if (!(err && err.code)) console.warn(LOG, 'explain:', (err && err.message) || err);
      var msg = err && err.code ? err.message : T('errAi');
      if (seq === self_.tipSeq) el.textContent = msg;
      else self_.toastMessage(msg, 7000);
    });
    return true;
  };

  Overlay.prototype.positionTip = function (el) {
    var hostRect = this.host.getBoundingClientRect();
    if (!hostRect.width || !hostRect.height) return;
    // The frame we compute from: syncLayout will see by it that the box changed
    // size and remove the tooltip from stale coordinates.
    this.tipHostW = hostRect.width;
    this.tipHostH = hostRect.height;
    var wordRect = el.getBoundingClientRect();
    // The size comes from layout, not from getBoundingClientRect: the tooltip has a
    // scale, and a translation arriving in the middle of the appearance would measure the box smaller than
    // it really is - it would be pushed sideways and the side choice would break.
    var tipW = this.tip.offsetWidth;
    var tipH = this.tip.offsetHeight;
    var margin = 8;

    var left = (wordRect.left - hostRect.left) + wordRect.width / 2 - tipW / 2;
    left = Math.min(left, hostRect.width - tipW - margin);
    left = Math.max(margin, left);

    // The tooltip grows asynchronously, and refreshPhrase changes the phrase text entirely
    // without calling positionTip - the inline value survives the growth. Anchor the box
    // by the edge facing the word: then growth goes into the empty frame instead of
    // creeping over the cue.
    var gap = 10;
    var wordTop = wordRect.top - hostRect.top;

    // The origin is the middle of the word: the tooltip unfolds from it, not from
    // its own center. It is not let past the box edge: at the frame edge the clamp
    // above presses it, and the word ends up outside it.
    var wordCx = (wordRect.left - hostRect.left) + wordRect.width / 2;
    var originX = Math.round(Math.max(0, Math.min(tipW, wordCx - left)));

    this.tip.style.left = Math.round(left) + 'px';
    if (wordTop - tipH - gap >= margin) {
      // Above, anchor by the bottom edge; the cap is a safety net so that the top of the box
      // does not go out of the frame (on this call the branch condition guarantees it anyway).
      var above = Math.min(hostRect.height - wordTop + gap,
                           hostRect.height - tipH - margin);
      this.tip.style.top = 'auto';
      this.tip.style.bottom = Math.round(above) + 'px';
      this.tip.style.transformOrigin = originX + 'px 100%';
    } else {
      // Did not fit above - draw below, anchored by the top edge.
      var below = Math.min((wordRect.bottom - hostRect.top) + gap,
                           hostRect.height - tipH - margin);
      this.tip.style.bottom = 'auto';
      this.tip.style.top = Math.round(Math.max(margin, below)) + 'px';
      this.tip.style.transformOrigin = originX + 'px 0';
    }
  };

  Overlay.prototype.hideTipSoon = function () {
    if (this.tipPinned) return;
    var self_ = this;
    if (this.tipTimer) clearTimeout(this.tipTimer);
    this.tipTimer = setTimeout(function () { self_.hideTip(); }, this.tipGraceMs());
  };

  // 1.21: with the "by meaning" button the cursor must have time to reach it - from the word across
  // the gap and the tooltip line; 90 ms is not enough for that. Moving to another word
  // cancels the close at once, so over cues the tooltip moves as before.
  Overlay.prototype.tipGraceMs = function () {
    return this.tip.querySelector('.tip-sense, .tip-lang') ? TIP_SENSE_GRACE_MS : CONFIG.tipHideDelayMs;
  };

  Overlay.prototype.hideTip = function () {
    this.tipSeq++;
    this.tipPinned = false;
    this.tip.removeAttribute('data-show');
    var active = this.original.querySelectorAll('.word[data-active="1"]');
    for (var i = 0; i < active.length; i++) active[i].removeAttribute('data-active');
    if (!this.selDragging) this.clearSelection();
  };

  Overlay.prototype.toastMessage = function (message, ms, quiet) {
    if (!message) return;
    var self_ = this;
    // A second confirmation in a row replaced the text under a still plate:
    // data-show is already set, the transition has nothing to go through, and the second click looked
    // not accepted. A confirmation must arrive anew - from the same place
    // the first one arrives from: otherwise it describes the last action instead of
    // confirming each one.
    var again = !quiet && this.toast.getAttribute('data-show') === '1';
    this.toast.textContent = message;
    this.toast.setAttribute('data-show', '1');
    if (again && !reduceMotion()) {
      // The previous arrival is cancelled, not accumulated: a queue of saves must
      // retarget the plate, not stack animations on each other.
      if (this.toastAnim) this.toastAnim.cancel();
      // The same 150ms and the same curve as the CSS show, and the same -8px shift
      // as the hidden state - a repeat cannot be told from the first arrival.
      // fill is not needed: the end matches what CSS already sets.
      // Opacity does not drop to zero - the message does not blink, it moves.
      this.toastAnim = this.toast.animate(
        [{ opacity: 0.35, transform: 'translate(-50%, -8px)' },
         { opacity: 1, transform: 'translate(-50%, 0)' }],
        { duration: 150, easing: 'cubic-bezier(0.32, 0.72, 0, 1)' });
    }
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(function () { self_.toast.removeAttribute('data-show'); }, ms || 4500);
  };

  Overlay.prototype.syncLayout = function () {
    if (this.destroyed) return;

    var rect = this.video.getBoundingClientRect();
    var tooSmall = rect.width < CONFIG.minVideoWidth || rect.height < CONFIG.minVideoHeight;

    if (rect.width < 1 || rect.height < 1) {
      // The frame collapsed: we did not set the geometry, and a returning frame must
      // go through a full style write, not count as already set.
      this.layoutApplied = false;
      this.host.style.setProperty('visibility', 'hidden', 'important');
      return;
    }

    var controlsDisplay = (mode === 'off' || this.track || this.trackOff || this.domEl || this.bare) ? '' : 'none';
    var fontBase = Math.max(14, Math.min(46, Math.round(rect.height * 0.05)));
    var fontSize = Math.round(fontBase * settings.fontScale) + 'px';

    // The position:fixed check below reads geometry right after writing styles, that is,
    // it forces a layout recalculation of the whole page. For a pinned player the frame does not move
    // on scrolling - there is nothing to write, and the recalculation is wasted.
    // The question is not "did the same numbers arrive" but where the host really stands: both boxes
    // are read BEFORE the first write, while layout is still clean. Then both an ancestor that got
    // a transform (the overlay would drift silently) and styles wiped by the page are visible at once.
    var placed = this.host.getBoundingClientRect();
    if (this.layoutApplied &&
        Math.abs(placed.left - rect.left) <= 0.5 && Math.abs(placed.top - rect.top) <= 0.5 &&
        Math.abs(placed.width - rect.width) <= 0.5 && Math.abs(placed.height - rect.height) <= 0.5 &&
        tooSmall === this.layoutTooSmall && controlsDisplay === this.layoutControls &&
        fontSize === this.layoutFont) return;

    this.layoutApplied = true;
    this.layoutTooSmall = tooSmall;
    this.layoutControls = controlsDisplay;
    this.layoutFont = fontSize;

    var s = this.host.style;
    s.setProperty('position', 'fixed', 'important');
    s.setProperty('display', 'block', 'important');
    s.setProperty('margin', '0', 'important');
    s.setProperty('padding', '0', 'important');
    s.setProperty('border', '0', 'important');
    s.setProperty('transform', 'none', 'important');
    s.setProperty('pointer-events', 'none', 'important');
    s.setProperty('z-index', '2147483646', 'important');
    s.setProperty('left', rect.left + 'px', 'important');
    s.setProperty('top', rect.top + 'px', 'important');
    s.setProperty('width', rect.width + 'px', 'important');
    s.setProperty('height', rect.height + 'px', 'important');
    s.setProperty('max-width', 'none', 'important');   // rules such as dialog > * {max-width}
    s.setProperty('visibility', tooSmall ? 'hidden' : 'visible', 'important');

    // position:fixed breaks if an ancestor has transform/filter - it becomes the
    // containing block. Measure the actual box and make up the difference.
    var got = this.host.getBoundingClientRect();
    var dx = rect.left - got.left;
    var dy = rect.top - got.top;
    if (Math.abs(dx) > 0.5 || Math.abs(dy) > 0.5) {
      s.setProperty('left', (rect.left + dx) + 'px', 'important');
      s.setProperty('top', (rect.top + dy) + 'px', 'important');
    }

    // The tooltip is placed once, from the frame at the time of showing. The frame changed size
    // (fullscreen, window, theater mode) - the word moved, and there is no fresh wordRect
    // here: the cue may have been re-rendered by now. Hide it - the cursor
    // will hover again, and the tooltip will take its place.
    if (this.tip.getAttribute('data-show') === '1' &&
        (Math.abs(got.width - this.tipHostW) > 1 || Math.abs(got.height - this.tipHostH) > 1)) {
      this.hideTip();
    }

    this.controls.style.display = controlsDisplay;
    this.root.style.setProperty('--st-font', fontSize);
  };

  Overlay.prototype.destroy = function () {
    this.destroyed = true;
    this.togglePanel(false);
    this.detachTrack();
    this.detachDom();
    if (this.controlsHintTimer) { clearTimeout(this.controlsHintTimer); this.controlsHintTimer = null; }
    // The freeze limit must not call play() on a discarded video.
    if (this.freezeTimer) { clearTimeout(this.freezeTimer); this.freezeTimer = null; }
    if (this.releaseTimer) { clearTimeout(this.releaseTimer); this.releaseTimer = null; }
    if (this.tipTimer) { clearTimeout(this.tipTimer); this.tipTimer = null; }
    if (this.rareTimer) { clearTimeout(this.rareTimer); this.rareTimer = null; }
    if (this.toastTimer) { clearTimeout(this.toastTimer); this.toastTimer = null; }
    if (this.toastAnim) { this.toastAnim.cancel(); this.toastAnim = null; }
    if (this.stopHeal) { this.stopHeal(); this.stopHeal = null; }
    this.frozen = false;
    this.pausedByHover = false;
    this.pendingText = null;
    if (this.host.parentNode) this.host.parentNode.removeChild(this.host);
    var idx = controllers.indexOf(this);
    if (idx !== -1) controllers.splice(idx, 1);
    if (this.onDestroyed) { var cb = this.onDestroyed; this.onDestroyed = null; cb(); }
  };

  /* ======================= 6. video-scanner ======================= */

  var seen = new WeakSet();
  var noSubsAnnounced = false;   // the "no subtitles" message - once per page
  var offAnnounced = false;      // "subtitles are off" too, and no more than OFF_HINTS times in total
  var OFF_HINTS = 3;

  // A background video of the page: muted, looped, no controls. There is nothing to watch in it.
  function isBackdrop(video) { return video.muted && video.loop && !video.controls; }

  function setupVideo(video) {
    if (!(video instanceof HTMLVideoElement)) return;
    if (seen.has(video)) return;
    seen.add(video);

    var overlay = null;
    var dead = false;

    // The overlay is destroyed (the video was removed from the DOM) - the closure creates nothing more,
    // and the video goes back into the search queue: when it appears in the DOM we build it again.
    function forget() {
      dead = true;
      overlay = null;
      waiting.delete(video);
      if (stopHeuristic) { stopHeuristic(); stopHeuristic = null; }
      seekers.delete(video);
      seen.delete(video);
    }

    function ensureOverlay() {
      if (dead) return;
      var tracks = video.textTracks;
      var hasTrack = false;
      for (var i = 0; i < tracks.length; i++) {
        if (!isSubtitleTrack(tracks[i])) continue;
        // A disabled track of a background video is no reason to put buttons on it.
        if (!overlay && tracks[i].mode === 'disabled' && isBackdrop(video)) continue;
        hasTrack = true;
        break;
      }
      if (!hasTrack) return;
      if (overlay) { overlay.refreshTrack(); return; }
      makeOverlay();
    }

    function makeOverlay() {
      overlay = new Overlay(video);
      overlay.onDestroyed = forget;
      controllers.push(overlay);
      waiting.delete(video);
    }

    // A player without <track> draws subtitles with its own DOM - attach to its element.
    function ensureDomOverlay(el) {
      if (dead) return;
      if (!overlay) makeOverlay();
      overlay.takePage(el);
    }

    waiting.set(video, bareOverlay);
    // No subtitles yet, and an exact node has just appeared: do not wait for the next poll.
    seekers.set(video, function () {
      if (dead || hasSubtitles()) return;
      var el = spokenExact(video);
      if (el) offerPage(el);
    });
    ensureOverlay();

    // The tracks changed: from now on the page may draw subtitles with its own node.
    function onTracks() {
      if (dead) return;
      if (overlay) overlay.refreshTrack();
      else ensureOverlay();
      if (!polling && searching()) pollTick();
    }

    try {
      video.textTracks.addEventListener('addtrack', onTracks);
      video.textTracks.addEventListener('removetrack', onTracks);
      video.textTracks.addEventListener('change', onTracks);
    } catch (e) { /* old engines without EventTarget on TextTrackList */ }

    video.addEventListener('loadedmetadata', onTracks);
    // The next video in the same <video>: decide again where its subtitles come from.
    video.addEventListener('emptied', function () {
      if (!overlay) return;
      overlay.pageWon = overlay.domSeen = false;
      overlay.staleText = readSubtitleElement(overlay.domEl, true);   // the page may clear it later
      if (overlay.domGone) overlay.searchAgain();   // the new video may draw with another node
    });

    function bareOverlay() {
      if (!overlay) makeOverlay();
      overlay.bare = !overlay.track && !overlay.domEl;
      overlay.syncLayout();
      return overlay;
    }

    // The video has subtitles, but they are off: say so at once, not in half a minute. Those who
    // watch without them on purpose see this OFF_HINTS times, then it stays quiet.
    function tellOff() {
      offAnnounced = true;
      var told = store.get('offHints', 0);
      if (told >= OFF_HINTS) return;
      store.set('offHints', told + 1);
      bareOverlay().toastMessage(overlay.offText(), 8000);
    }
    function subsOff() { return overlay ? !!overlay.offText() : captionsButtonOff(video); }

    var offTimer = null;
    function watchOff() {
      if (offTimer) clearInterval(offTimer);
      var ticks = 0;
      var hits = 0;
      offTimer = setInterval(function () {
        if (dead || offAnnounced || ++ticks > 15) { clearInterval(offTimer); offTimer = null; return; }
        // Previews and background videos play muted - they do not need the hint.
        var due = mode !== 'off' && !video.paused && !video.muted && video.currentTime > 3 && subsOff();
        hits = due ? hits + 1 : 0;
        if (hits === 2) tellOff();
      }, 1000);
    }
    video.addEventListener('playing', watchOff);
    if (!video.paused) watchOff();

    // Some players add a track bypassing addtrack, some do not use <track> at all.
    // For the first 30 seconds try often, then a rare background retry: subtitles may
    // be turned on in the player long after the video started.
    var tries = 0;
    var startedAt = Date.now();
    var stopHeuristic = null;
    var polling = true;
    function hasSubtitles() { return !!(overlay && (overlay.track || overlay.domEl)); }
    function searching() { return !hasSubtitles() || overlay.trackGuessed(); }
    // Next to 'hidden' look only at nodes of known players, there is no need to walk the page.
    function wantsHeuristic() {
      return !hasSubtitles() || (overlay.trackGuessed() && overlay.originalTrackMode === 'disabled');
    }
    function offerPage(el) {
      if (dead || !searching()) return;
      if (hasSubtitles() && !overlay.pageWins(el)) return;
      ensureDomOverlay(el);
    }
    // While the heuristic was counting cues, an exact node could have appeared: it matters more.
    function offerGuess(el) {
      var exact = spokenExact(video);
      offerPage(exact && (!hasSubtitles() || overlay.pageWins(exact)) ? exact : el);
    }

    function pollTick() {
      if (dead) return;
      polling = true;
      tries++;
      ensureOverlay();
      if (searching()) {
        var el = findDomSubtitleElement(video) || (overlay && overlay.domEl);
        // One match hands a working track over only to an exact node. A heading or a transcript line can have a
        // part of the name as well: those need two cues, and the heuristic waits for them.
        if (el && (!overlay || !overlay.track || isExactCaptionNode(el))) offerPage(el);
      }
      if (hasSubtitles()) overlay.bare = false;
      if (stopHeuristic && !wantsHeuristic()) stopHeuristic();
      if (!searching()) {
        polling = false;
        return;
      }
      if (!video.isConnected && tries > 6) {
        forget();   // the video was removed from the DOM - it will come back and we will find it again
        return;
      }

      // Nothing to search for in a background tab - just wait for the return.
      if (typeof document !== 'undefined' && document.hidden) {
        setTimeout(pollTick, CONFIG.scanIdleMs);
        return;
      }

      // The video has been playing for half a minute, and there are still no subtitles. Silence reads as breakage:
      // show the buttons right on the frame and explain that they need to be turned on in the player.
      // The search goes on meanwhile - subtitles may be turned on later.
      // Count time, not ticks: the polling rate below changes.
      if (!hasSubtitles() && !noSubsAnnounced && Date.now() - startedAt >= 30000 && !video.paused &&
          video.currentTime > 3 && !isBackdrop(video)) {
        noSubsAnnounced = true;
        bareOverlay();
        if (!subsOff()) overlay.toastMessage(noSubsText(), 8000);
        else if (!offAnnounced) tellOff();
      }
      // The subtitle container of a known player appears together with the player itself.
      // Ask often only in the first seconds - in case the player is assembled
      // gradually; then rare polling, and much later a background safety net.
      // After the first minute: while the video plays - every two and a half seconds.
      // It used to be twenty here, and subtitles turned on in the middle of a film
      // appeared with such a delay that they seemed broken. Polling is cheap -
      // one querySelectorAll over the player. On pause the background safety net is enough.
      var age = Date.now() - startedAt;
      var later = video.paused ? CONFIG.scanIdleMs : 2500;
      setTimeout(pollTick, tries < 10 ? 500 : (age < 60000 ? 2000 : later));
    }
    pollTick();

    // pollTick has already found the source - thirty seconds of heuristic are not needed.
    var heuristicAt = 0;
    function startHeuristic() {
      // Over a background video the text of the page itself changes, those are not subtitles.
      if (dead || !wantsHeuristic() || isBackdrop(video)) return;
      if (stopHeuristic) stopHeuristic();
      heuristicAt = Date.now();
      stopHeuristic = detectDomSubtitleElement(video, offerGuess, function () {
        return overlay && overlay.track ? squash(activeCueText(overlay.track)) : null;
      });
    }
    startHeuristic();

    // The heuristic listens for half a minute. On sites with ads before the film and when
    // subtitles are not turned on right away, that window was wasted. Restart it on
    // playback start - but no more than once a minute: walking the player nodes
    // every half second is noticeable on heavy pages.
    function restartHeuristic() {
      if (dead || !wantsHeuristic()) return;
      if (Date.now() - heuristicAt < 60000) return;
      startHeuristic();
    }
    video.addEventListener('playing', restartHeuristic);
    video.addEventListener('volumechange', restartHeuristic);   // the video was switched to "muted, looped"
  }

  var shadowBudget = 0;

  function collectVideos(root, deep) {
    if (!root || !root.querySelectorAll) return;

    var videos;
    try { videos = root.querySelectorAll('video'); } catch (e) { return; }
    for (var i = 0; i < videos.length; i++) setupVideo(videos[i]);

    if (!deep) return;

    var all;
    try { all = root.querySelectorAll('*'); } catch (e) { return; }
    for (var j = 0; j < all.length; j++) {
      if (--shadowBudget < 0) return;
      if (all[j].shadowRoot) collectVideos(all[j].shadowRoot, true);
    }
  }

  function scan() {
    // Walking all page nodes for the sake of shadow trees is expensive: on Twitch that is
    // tens of thousands of elements every three seconds, and the page noticeably slows down.
    // The video was found by a normal query - so it is in the normal DOM, and there is no reason
    // to go into shadows. Players that hide <video> in a shadow root do not keep a second video outside.
    var plain = 0;
    try { plain = document.querySelectorAll('video').length; } catch (e) { plain = 0; }
    shadowBudget = CONFIG.shadowWalkCap;
    // The exception is the BBC player: its <video> lives in the smp-* shadow tree, and outside
    // the page may hold another video (preview, promo). Then go into the shadow
    // anyway. On other sites this is one querySelector. Disney+ is built the same way (not seen live).
    collectVideos(document, plain === 0 || hasShadowPlayer() || !!document.querySelector('disney-web-player'));
  }

  // setTimeout, not requestAnimationFrame: in a background tab rAF is not called at all,
  // the flag would stick at true and the scanner would die forever - even after returning to the tab.
  var scanQueued = false;
  function queueScan() {
    if (scanQueued) return;
    scanQueued = true;
    setTimeout(function () {
      scanQueued = false;
      scan();
    }, 120);
  }

  // Is there a layer with subtitles: an empty one lives only to answer Alt+S.
  function hasLines() {
    return controllers.some(function (c) { return !c.bare || c.track || c.domEl; });
  }

  function relayoutAll() {
    for (var i = controllers.length - 1; i >= 0; i--) {
      var c = controllers[i];
      if (c.destroyed) { controllers.splice(i, 1); continue; }
      if (!c.video.isConnected) { c.destroy(); continue; }
      c.healDom();
      // The window with the video was opened, closed or rebuilt, and the layer fell out. Put it back at most
      // three times a second: scrolling leads here too, and the page may be throwing it out on purpose.
      var lost = !c.host.isConnected;
      if (!lost) c.evicted = 0;
      if (lost ? Date.now() - c.homeSince > 300 : c.fullscreenHost() !== c.homeAt) {
        if (lost) c.evicted++;
        c.attachToDom();
      }
      // The page node is also hidden by a class on an ancestor, and unrelated content appears next to a node found by the heuristic.
      if (c.pageWon || (c.domEl && !c.domExact)) c.render();
      c.syncLayout();
      c.domCapped = c.domWrites < CONFIG.domWritesCap ? 0 : c.domCapped + 1;
      if (c.domCapped < 2) c.domWrites = 0;
      c.syncNative();   // the frame size, a picture or buttons inside the node could have changed without a new cue
    }
  }

  // Scrolling comes in bursts: each nested scroller has its own event, and all of them
  // are caught in the capture phase on window. Each relayoutAll forces a layout recalculation of the whole
  // page, so the event path is reduced to one recalculation per frame.
  // rAF is fine exactly here, unlike polling: a background tab has no frames, but it
  // has no scrolling either, and the geometry is fixed by setInterval anyway - it calls relayoutAll
  // directly. A flag stuck in a hidden tab is cleared by the first frame after the return.
  var relayoutQueued = false;
  function queueRelayout() {
    if (relayoutQueued) return;
    relayoutQueued = true;
    requestAnimationFrame(function () {
      relayoutQueued = false;
      relayoutAll();
    });
  }

  function onFullscreenChange() {
    for (var i = 0; i < controllers.length; i++) {
      var c = controllers[i];
      if (c.destroyed) continue;
      c.attachToDom();
      c.syncNative();
    }
    setTimeout(relayoutAll, 60);
    setTimeout(relayoutAll, 300);
  }

  // The cursor is listened to on the document, not on <video>: players have their own
  // layers over the video, and mousemove may not reach the element itself.
  var pointerQueued = false;
  var pointerX = -1;
  var pointerY = -1;

  function onPointerMove(e) {
    pointerX = e.clientX;
    pointerY = e.clientY;
    if (pointerQueued) return;
    pointerQueued = true;
    setTimeout(function () {
      pointerQueued = false;
      for (var i = 0; i < controllers.length; i++) {
        if (!controllers[i].destroyed) controllers[i].updatePointer(pointerX, pointerY);
      }
    }, 70);
  }

  function onPointerOut(e) {
    if (e.relatedTarget) return;           // left the window, not moved to a neighbouring element
    for (var i = 0; i < controllers.length; i++) {
      if (!controllers[i].destroyed) controllers[i].setControlsVisible(false);
    }
  }

  // The toast and the action go to the playing video, and if there is none - to any live one.
  function activeController() {
    for (var i = 0; i < controllers.length; i++) {
      if (!controllers[i].destroyed && !controllers[i].video.paused) return controllers[i];
    }
    for (var j = 0; j < controllers.length; j++) {
      if (!controllers[j].destroyed) return controllers[j];
    }
    return null;
  }

  // The button may be released anywhere, including off the subtitles - listen on the document.
  function onPointerUp(e) {
    for (var i = 0; i < controllers.length; i++) {
      if (!controllers[i].destroyed) controllers[i].finishSelection(e);
    }
  }

  // e.target of a field inside shadow DOM is the host, not the input itself. Ask for
  // the active element and descend through nested shadow roots: otherwise Alt+S
  // fired right while typing in the search box of such a player.
  function typingNow() {
    var el = null;
    try { el = document.activeElement; } catch (e) { return false; }
    for (var depth = 0; depth < 10 && el; depth++) {
      if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable) return true;
      if (!el.shadowRoot || !el.shadowRoot.activeElement) return false;
      el = el.shadowRoot.activeElement;
    }
    return false;
  }

  /* ======================= 7. translation on sites ======================= */

  // Select a word or a phrase on any page - a "Translate" bubble appears next to it
  // (or press the "on site" key, Alt+S by default): a tooltip
  // with the translation and a "Save" button. The word goes to the cards together with
  // the sentence from the page and its address.
  //
  // Off by default (popup -> "Translation on sites"). Off means not a single
  // listener on the page. The feature may become paid: it is let through only by
  // isProFeatureEnabled('webpage-translate') from features.js.
  /* ---- card languages: pure functions, checked by test/unit.js (weblangs) ---- */

  var WEB_SITE_LIMIT = 200;     // this many sites remember their source language
  var WEB_RECENT_LIMIT = 3;     // this many recent languages stand above the full list

  // Site key - the host name without "www.": www.example.com and example.com are one site.
  function webSiteKey(hostname) {
    return String(hostname || '').toLowerCase().replace(/^www\./, '');
  }

  function webKnownLang(code, list) {
    for (var i = 0; i < list.length; i++) if (list[i].code === code) return true;
    return false;
  }

  // Target language of the card: the one chosen in it, and until there is one - the same as in ⚙.
  // Old settings do not know the field - for them everything is as in 1.15.
  function webTargetOf(s, list, fallback) {
    var own = s && s.webTargetLanguage;
    if (own && webKnownLang(own, list)) return own;
    return (s && s.targetLanguage) || fallback;
  }

  // A new copy of the "site -> language" map. Empty code - the site is forgotten ("Detect").
  // A fresh choice moves to the end, and beyond the limit the oldest drop out.
  function webRememberSite(map, site, code) {
    var out = {};
    var keys = Object.keys(map || {});
    for (var i = 0; i < keys.length; i++) {
      if (keys[i] !== site) out[keys[i]] = map[keys[i]];
    }
    if (code) out[site] = code;
    var all = Object.keys(out);
    for (var j = 0; j < all.length - WEB_SITE_LIMIT; j++) delete out[all[j]];
    return out;
  }

  function webPushRecent(list, code) {
    var out = [code];
    for (var i = 0; list && i < list.length && out.length < WEB_RECENT_LIMIT; i++) {
      if (list[i] !== code) out.push(list[i]);
    }
    return out;
  }

  // Search ignoring case and diacritics: "cest" finds Čeština, "espanol" finds Español.
  function webFold(text) {
    var t = String(text || '');
    try { t = t.normalize('NFD'); } catch (e) { /* old engine - without normalization */ }
    return t.replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();
  }

  // List rows. items - [{ code, ui, endo, en }] already in the right order.
  // Without a query: "Detect" (if present), recent ones, then all. With a query -
  // only matches, without repeats: first the name start or the code, then the start
  // of any word, then a match inside.
  function webListRows(items, recent, query, autoItem) {
    var rows = [];
    var i;
    var q = webFold(query);
    if (!q) {
      if (autoItem) rows.push({ item: autoItem, group: 'auto' });
      for (i = 0; recent && i < recent.length; i++) {
        for (var k = 0; k < items.length; k++) {
          if (items[k].code === recent[i]) { rows.push({ item: items[k], group: 'recent' }); break; }
        }
      }
      for (i = 0; i < items.length; i++) rows.push({ item: items[i], group: 'all' });
      return rows;
    }
    var buckets = [[], [], []];
    var pool = autoItem ? [autoItem].concat(items) : items;
    for (i = 0; i < pool.length; i++) {
      var it = pool[i];
      var names = [webFold(it.ui), webFold(it.endo), webFold(it.en)];
      var best = webFold(it.code) === q || webFold(it.code).indexOf(q) === 0 ? 0 : 3;
      for (var n = 0; n < names.length; n++) {
        if (!names[n]) continue;
        if (names[n].indexOf(q) === 0) best = Math.min(best, 0);
        else if ((' ' + names[n]).indexOf(' ' + q) !== -1 || names[n].indexOf('(' + q) !== -1) best = Math.min(best, 1);
        else if (names[n].indexOf(q) !== -1) best = Math.min(best, 2);
      }
      if (best < 3) buckets[best].push({ item: it, group: 'found' });
    }
    return buckets[0].concat(buckets[1], buckets[2]);
  }

  // "The text is already in Russian": the language name in the right grammatical case. name - the name from
  // Intl.DisplayNames in the UI language; known=false - there is none, and then the name
  // goes in quotes as is. In Russian the adjective takes the prepositional
  // case ("in English"), indeclinable ones stay as they are ("in Hindi"); in Ukrainian -
  // the adverbial form, indeclinable ones with a preposition.
  function webLangIn(name, ui, known) {
    var n = String(name || '');
    // Spanish, Portuguese, Polish and Czech write language names in
    // lower case ("en ruso"), German capitalizes them ("auf Russisch"). The preposition
    // is in the webSameLang string itself, only the name comes here.
    if (ui === 'es' || ui === 'pt' || ui === 'pl' || ui === 'cs') return known ? n.toLocaleLowerCase(ui) : n;
    if (ui === 'de') return n;
    if (!known) {
      if (ui === 'ru') return 'на языке «' + n + '»';
      if (ui === 'uk') return 'мовою «' + n + '»';
      return 'in ' + n;
    }
    if (ui !== 'ru' && ui !== 'uk') return 'in ' + n;
    var words = n.split(' ');
    var first = words[0].toLowerCase();
    var rest = words.slice(1).join(' ');
    function join(w, prep) { return (prep ? 'на ' : '') + w + (rest ? ' ' + rest : ''); }
    if (ui === 'ru') {
      if (/(ий|ый|ой),?$/.test(first)) return join(first.replace(/(ий|ый|ой)(,?)$/, 'ом$2'), true);
      if (first === 'иврит') return join('иврите', true);
      return join(first, true);
    }
    if (/(ськ|цьк|зьк)а,?$/.test(first)) return join(first.replace(/а(,?)$/, 'ою$1'), false);
    if (first === 'іврит') return join('івритом', false);
    return join(first, true);
  }

  /* ---- language of the selection by its letters (1.18): when there is no detector or it is not sure ---- */

  // Without a detector (Brave, Edge, Chrome without the downloaded model) Latin text went
  // as English, and a Czech letter was translated as English. Many Latin-script languages
  // have letters of their own: ř ů ě - only Czech, ő ű - Hungarian,
  // ß - German. Here ALL non-ASCII letters of each language are listed
  // (not only the special ones): a letter points to the set of languages that
  // have it, and the guess is the intersection of those sets over all letters of the text. There is
  // an answer only if exactly one language from the translator list is in the intersection.
  // A foreign letter in the text (a German surname in a Czech letter) makes the intersection
  // empty - no guess, the old path remains. Languages missing from the translator
  // list (lv, et, is...) are listed only so that their letters are not
  // taken for foreign special letters of their neighbours.
  var WEB_LETTERS = {
    cs: 'áčďéěíňóřšťúůýž',
    sk: 'áäčďéíĺľňóôŕšťúýž',
    pl: 'ąćęłńóśźż',
    sl: 'čšž',
    hr: 'čćđšž',
    lt: 'ąčęėįšųūž',
    lv: 'āčēģīķļņšūž',
    et: 'äöõüšž',
    fi: 'äöåšž',
    sv: 'åäöé',
    da: 'æøåé',
    no: 'æøåéóòô',
    is: 'áéíóúýðþæö',
    de: 'äöüß',
    nl: 'áéíóúàèëïöü',
    hu: 'áéíóöőúüű',
    ro: 'ăâîșțşţ',
    tr: 'çğıöşüâîû',
    az: 'çəğıöşü',
    es: 'áéíñóúü¿¡',
    pt: 'áâãàçéêíóôõú',
    fr: 'àâæçéèêëîïôœùûüÿ',
    it: 'àèéìíòóùúî',
    ca: 'àçèéíïòóúü',
    sq: 'çë',
    mt: 'àċèġħìòùż',
    ga: 'áéíóú',
    // + the whole U+1EA0-U+1EF9 block (tones under the letter: ạ ặ ệ ọ ợ ự...) - see webLetterLangs
    vi: 'àáâãèéêìíòóôõùúýăđĩũơư'
  };
  // Languages whose text almost never comes without its own letters: a Vietnamese phrase -
  // without ơ ư đ or a tone under a letter, an Azerbaijani one - without ə, a Latvian one - without
  // long vowels. No such letters - the language drops out of the intersection: otherwise "não"
  // (Vietnamese has ã too) or Turkish "nasılsın" (Azerbaijani has ı too)
  // would be left without an answer.
  var WEB_LETTERS_MUST = { vi: 'ơưđ', az: 'ə', lv: 'āēīģķļņ' };
  // What the guess may return: Latin-script languages from Chrome's translator list.
  var WEB_LETTER_TARGETS = ' cs sk pl sl hr lt de nl hu ro tr es pt fr it vi da no sv fi ';

  function webLetterLangs(ch) {
    var out = [];
    var code = ch.charCodeAt(0);
    if (code >= 0x1EA0 && code <= 0x1EF9) return ['vi'];
    for (var lang in WEB_LETTERS) {
      if (Object.prototype.hasOwnProperty.call(WEB_LETTERS, lang) && WEB_LETTERS[lang].indexOf(ch) !== -1) out.push(lang);
    }
    return out;
  }

  // Thresholds - so that one loanword does not decide for the whole text:
  // - one or two words (a word was selected): one letter is enough if among the
  //   remaining languages only the winner has it ("příští" -> cs), or two
  //   letters whose intersection gave one language ("teşekkürler": ş and ü -> tr);
  // - three to five words: at least two words with non-ASCII letters are needed (the winner
  //   has all of them - that is the intersection), and at least one has a letter
  //   of the language's own. One loanword in a short English phrase ("See you,
  //   Łukasz", "I love Dvořák", "We love São Paulo") does not change the language: a share of
  //   1/3 and 1/4 is too easily reached by one name here;
  // - six words and more: two words with an own letter, or one, but then words
  //   with non-ASCII letters must be at least every fourth
  //   (MIN_SHARE). "We had coffee at the café and listened to Dvořák" - one
  //   word with ř and 2 words with diacritics out of 10: no guess, English.
  // Pure ASCII never gives a guess.
  var WEB_LETTER_MIN_SHARE = 0.25;
  var WEB_LETTER_SHORT = 5;           // up to this many words - the "two words with letters" rule

  function webLatinGuess(text) {
    var t = String(text || '');
    try { t = t.normalize('NFC'); } catch (e) { /* old engine - as is */ }
    t = t.toLowerCase();
    if (!/[^\u0000-\u007f]/.test(t)) return null;
    var words = t.split(/[\s ]+/);
    var cand = null;              // intersection: lang -> true
    var marks = [];               // for each word - its letters with languages
    var total = 0;
    var i, j, lang;
    for (i = 0; i < words.length; i++) {
      var w = words[i];
      if (!/[a-zÀ-ɏəḀ-ỿ¿¡]/.test(w)) continue;
      total++;
      var mine = [];
      for (j = 0; j < w.length; j++) {
        var ch = w.charAt(j);
        if (ch.charCodeAt(0) < 0x80) continue;
        var langs = webLetterLangs(ch);
        if (!langs.length) continue;     // a sign that is in no list is not evidence
        mine.push(langs);
        var next = {};
        for (var k = 0; k < langs.length; k++) if (!cand || cand[langs[k]]) next[langs[k]] = true;
        cand = next;
      }
      if (mine.length) marks.push(mine);
    }
    if (!cand) return null;
    for (lang in WEB_LETTERS_MUST) {
      if (!Object.prototype.hasOwnProperty.call(WEB_LETTERS_MUST, lang) || !cand[lang]) continue;
      var has = /[Ạ-ỹ]/.test(t) && lang === 'vi';
      for (j = 0; !has && j < WEB_LETTERS_MUST[lang].length; j++) has = t.indexOf(WEB_LETTERS_MUST[lang].charAt(j)) !== -1;
      if (!has) delete cand[lang];
    }
    var left = Object.keys(cand);
    if (left.length !== 1 || WEB_LETTER_TARGETS.indexOf(' ' + left[0] + ' ') === -1) return null;
    var winner = left[0];
    // Words with a letter that, among the languages left after the dropped ones, only
    // the winner has: ã after Vietnamese dropped out is Portuguese.
    var own = 0;
    var letters = 0;
    for (i = 0; i < marks.length; i++) {
      letters += marks[i].length;
      for (j = 0; j < marks[i].length; j++) {
        var alive = marks[i][j].filter(function (l) { return !(l in WEB_LETTERS_MUST) || cand[l]; });
        if (alive.length === 1 && alive[0] === winner) { own++; break; }
      }
    }
    if (total <= 2) return own >= 1 || letters >= 2 ? winner : null;
    if (total <= WEB_LETTER_SHORT) return own >= 1 && marks.length >= 2 ? winner : null;
    if (own >= 2) return winner;
    return own >= 1 && marks.length / total >= WEB_LETTER_MIN_SHARE ? winner : null;
  }

  // Language of the selection without a detector (pure function; pageLang in the card gives it
  // the page lang and the site's subtitle language). Order:
  // 1. an unambiguous script. Within a script the page lang refines what the
  //    letters cannot tell: Cyrillic without the Ukrainian-only letters on lang="uk" is Ukrainian
  //    if it has no Russian-only letters either (short shared words); ideographs only
  //    on lang="ja" are Japanese, not Chinese ("銀行"), on lang="zh-TW" - Traditional;
  // 2. special Latin letters (webLatinGuess) - stronger than the page lang: a mail
  //    UI in English does not make a Czech letter English;
  // 3. the page lang, if its script matches the text script;
  // 4. the subtitle language chosen for the site - with the same condition;
  // 5. the fallback language (English).
  // A confident detector and a language picked by hand in the card beat all
  // of this - the card itself decides those.
  function webGuessLang(text, html, picked, fallback) {
    var byScript = guessScriptLanguage(text);
    if (byScript === 'ru' && html === 'uk' && !/[ыэъё]/i.test(String(text))) return 'uk';
    if (byScript === 'zh' && (html === 'ja' || html === 'zh-Hant')) return html;
    if (byScript) return byScript;
    var byLetters = webLatinGuess(text);
    if (byLetters) return byLetters;
    if (html && langFitsText(html, text)) return html;
    if (picked && langFitsText(picked, text)) return picked;
    return fallback;
  }

  var WEB_STYLE = [
    ':host { all: initial; }',
    '.root { position: fixed; left: 0; top: 0; width: 0; height: 0; z-index: 2147483647;',
    '  color-scheme: dark light;',
    '  font: 500 13px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif; }',
    '.root[data-theme="light"] { color-scheme: light; }',
    '.root[data-theme="dark"] { color-scheme: dark; }',
    '.bubble, .card, .menu { position: fixed; box-sizing: border-box;',
    '  color: light-dark(#16171a, #f6f6f7);',
    '  background: light-dark(rgba(255,255,255,0.96), rgba(24,24,27,0.94));',
    '  -webkit-backdrop-filter: blur(16px) saturate(170%); backdrop-filter: blur(16px) saturate(170%);',
    '  border: 1px solid light-dark(rgba(0,0,0,0.12), rgba(255,255,255,0.14));',
    '  box-shadow: 0 8px 24px light-dark(rgba(0,0,0,0.16), rgba(0,0,0,0.55)),',
    '    0 2px 6px light-dark(rgba(0,0,0,0.10), rgba(0,0,0,0.35)); }',
    // 1.20: instead of the word "Translate" - the extension icon (user feedback asked for the logo
    // instead of the word). The word stayed as the button name and the tooltip. The 30x30 target is no less than 28x28 for a finger and for
    // a mouse; material, rim and shadow as before, the shape is a circle instead of a pill with a word.
    // 1.20: a 30x30 circle with an 18x18 icon, a lighter shadow than the card - the button
    // is small, a heavy shadow made it a blot. Hover - a lighter background and slightly larger,
    // press - slightly smaller: the feedback is visible although there is no word any more.
    '.bubble { display: none; place-items: center; box-sizing: border-box; width: 30px; height: 30px;',
    '  padding: 0; border-radius: 50%; cursor: pointer; font: inherit;',
    '  box-shadow: 0 6px 16px light-dark(rgba(0,0,0,0.16), rgba(0,0,0,0.55)), 0 1px 3px light-dark(rgba(0,0,0,0.10), rgba(0,0,0,0.35));',
    '  transition: transform 120ms cubic-bezier(0.2, 0, 0, 1), background-color 120ms linear; }',
    '.bubble .logo { display: block; width: 18px; height: 18px; pointer-events: none; }',
    // An invisible ring: a 38 px target although the circle is 30 - a miss by a couple of pixels past
    // the edge still presses the button. The design calls for inset -4px from the visible edge, and
    // absolute counts from the padding box - inside a 1px rim, hence -5px.
    '.bubble::after { content: ""; position: absolute; inset: -5px; border-radius: 50%; }',
    '.bubble[data-show="1"] { display: grid; animation: st-bubble-in 140ms ease-out; }',
    '.bubble:hover { background: light-dark(#fff, rgba(40,40,44,0.98)); transform: scale(1.06); }',
    '.bubble:active { transform: scale(0.96); transition-duration: 80ms; }',
    '@keyframes st-bubble-in { from { opacity: 0; scale: 0.9; } }',
    '@keyframes st-bubble-fade { from { opacity: 0; } }',
    '@media (prefers-reduced-motion: reduce) {',
    '  .bubble[data-show="1"] { animation-name: st-bubble-fade; }',
    '  .bubble, .bubble:hover, .bubble:active { transform: none; }',
    '}',
    // The same ring highlights the target-language button when the text is already in it.
    '.bubble:focus-visible, .card button:focus-visible, .menu .q:focus-visible, .card button.lang[data-attn="1"] { outline: 2px solid light-dark(#8a6100, #ffd140); outline-offset: 2px; }',
    '.card { display: none; width: max-content; max-width: min(380px, calc(100vw - 16px)); padding: 10px 12px;',
    '  border-radius: 12px; text-align: left; }',
    '.card[data-show="1"] { display: block; }',
    // Language row: [source ▾] → [target ▾]. The buttons are normal card buttons,
    // a long name is cut with an ellipsis, the full one is in title.
    // direction: ltr - on a site with <html dir="rtl"> the shadow inherits the direction
    // (all: initial does not reset it), and the row was mirrored: the arrow led from the target
    // language to the source language. Language labels are in a span with dir=auto, this does not bother them. The same for the list (.menu).
    '.langs { display: flex; align-items: center; gap: 6px; margin-bottom: 8px; min-width: 0; direction: ltr; }',
    '.card button.lang { flex: 0 1 auto; min-width: 0; display: inline-flex; align-items: center; gap: 5px; }',
    '.card button.lang[aria-expanded="true"] { background: light-dark(rgba(0,0,0,0.09), rgba(255,255,255,0.18)); }',
    '.lang .lt { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
    '.chev { flex: 0 0 auto; width: 10px; height: 10px; fill: none; stroke: currentColor;',
    '  stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }',
    '.langs .to { flex: 0 0 auto; color: light-dark(#6a6f76, #adb2b9); }',
    '.src { font-size: 12px; color: light-dark(#6a6f76, #adb2b9); overflow-wrap: anywhere; }',
    '.dst { font-size: 15px; font-weight: 650; overflow-wrap: anywhere; }',
    // The line "text + a small 🔊" (1.20): the button comes after the last word, in
    // the same line; long text wraps, and 🔊 moves with the end.
    '.line { overflow-wrap: anywhere; }',
    '.line-dst { margin-top: 2px; }',
    '.dst.err { font-size: 13px; font-weight: 500; color: light-dark(#b3341f, #ffb4a2); }',
    '.row { display: flex; align-items: center; gap: 8px; margin-top: 9px; }',
    '.fix { display: none; margin-top: 6px; }',
    '.fix[data-show="1"] { display: block; }',
    // 1.21: other translations of a word - under the translation, smaller; the "by meaning" answer - below.
    '.alts { margin-top: 2px; font-size: 13px; color: light-dark(#3a3d42, #d0d4d9); overflow-wrap: anywhere; }',
    '.sense-out { margin-top: 6px; font-size: 13px; overflow-wrap: anywhere; }',
    // The language list is a sibling of the card, not its descendant: the card has backdrop-filter,
    // and a fixed descendant would be measured from it and clipped by its edge.
    '.menu { display: none; flex-direction: column; width: min(300px, calc(100vw - 16px)); padding: 6px;',
    '  border-radius: 12px; text-align: left; direction: ltr; }',
    '.menu[data-show="1"] { display: flex; }',
    '.menu .q { box-sizing: border-box; width: 100%; margin: 0; font: inherit; font-size: 12px; padding: 5px 9px;',
    '  border-radius: 8px; color: inherit; background: light-dark(rgba(0,0,0,0.04), rgba(255,255,255,0.08));',
    '  border: 1px solid light-dark(rgba(0,0,0,0.16), rgba(255,255,255,0.18)); }',
    // The wheel inside the list does not scroll the page: the card hides on page scroll.
    '.menu .opts { margin-top: 6px; min-height: 0; overflow-y: auto; overscroll-behavior: contain; }',
    '.menu .gl { padding: 6px 8px 2px; font-size: 11px; color: light-dark(#7c828a, #8c9199); }',
    '.menu .opt { display: flex; align-items: baseline; gap: 6px; padding: 5px 8px; border-radius: 8px;',
    '  cursor: pointer; font-size: 13px; }',
    '.menu .opt .ck { flex: 0 0 1em; visibility: hidden; }',
    '.menu .opt[aria-selected="true"] { font-weight: 650; }',
    '.menu .opt[aria-selected="true"] .ck { visibility: visible; }',
    '.menu .opt .nm { min-width: 0; overflow-wrap: anywhere; }',
    '.menu .opt .en { margin-left: auto; padding-left: 8px; font-size: 11px; font-weight: 500;',
    '  color: light-dark(#6a6f76, #adb2b9); white-space: nowrap; }',
    '.menu .opt[data-active="1"] { background: light-dark(rgba(0,0,0,0.09), rgba(255,255,255,0.18)); }',
    '.menu .none { padding: 8px; font-size: 12px; color: light-dark(#6a6f76, #adb2b9); }',
    '.note { flex: 1 1 auto; min-width: 0; font-size: 11px; color: light-dark(#7c828a, #8c9199);',
    '  overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
    '.card button { font: inherit; font-size: 12px; cursor: pointer; border-radius: 8px; padding: 4px 11px;',
    '  color: light-dark(#1c1c1e, #f2f3f5); background: light-dark(rgba(0,0,0,0.04), rgba(255,255,255,0.08));',
    '  border: 1px solid light-dark(rgba(0,0,0,0.16), rgba(255,255,255,0.18)); }',
    '.card button.save { background: #ffd140; border-color: #ffd140; color: #1a1400; font-weight: 600; }',
    '.card button.save:disabled { opacity: 0.55; cursor: default; }',
    '.card button.x { padding: 4px 8px; }',
    // Listen and Copy are borderless icons on the left of the action row: the yellow
    // "Save" stays the only main button of the card. The name is aria-label
    // and title, the glyph is currentColor, so a single color line paints the state.
    '.card button.ib { flex: 0 0 auto; display: inline-grid; place-content: center;',
    '  width: 28px; height: 28px; padding: 0; color: light-dark(#6a6f76, #adb2b9);',
    '  background: transparent; border-color: transparent;',
    '  transition: background-color 90ms linear, color 90ms linear; }',
    '.card button.ib + button.ib { margin-left: -4px; }',
    // 🔊 next to the text is smaller than the row icons (22 and 14 px against 28 and 16), the same drawing.
    '.card button.ib.say { display: inline-grid; vertical-align: middle; width: 22px; height: 22px;',
    '  margin: -3px 0 -2px; margin-inline-start: 3px; border-radius: 6px; }',
    '.card button.say .g { width: 14px; height: 14px; }',
    '.card button.ib:hover { color: light-dark(#16171a, #f6f6f7);',
    '  background: light-dark(rgba(0,0,0,0.09), rgba(255,255,255,0.18)); }',
    '.card button.ib:active { background: light-dark(rgba(0,0,0,0.14), rgba(255,255,255,0.26)); }',
    // Speech in progress: a "stop" square on the pressed fill.
    '.card button.ib[aria-pressed="true"] { color: light-dark(#16171a, #f6f6f7);',
    '  background: light-dark(rgba(0,0,0,0.09), rgba(255,255,255,0.18)); }',
    '.card button.ib[aria-pressed="true"]:hover { background: light-dark(rgba(0,0,0,0.14), rgba(255,255,255,0.26)); }',
    // No voice: aria-disabled, not disabled - disabled has no hover, the title with
    // the reason would not show, and the button would drop out of Tab order.
    '.card button.ib[aria-disabled="true"] { opacity: 0.4; cursor: default; }',
    '.card button.ib[aria-disabled="true"]:hover, .card button.ib[aria-disabled="true"]:active {',
    '  color: light-dark(#6a6f76, #adb2b9); background: transparent; }',
    '.card .g { display: none; width: 16px; height: 16px; fill: none; stroke: currentColor;',
    '  stroke-width: 1.75; stroke-linecap: round; stroke-linejoin: round; }',
    '.card .g-stop { fill: currentColor; }',
    '.say .g-speak, .copy .g-copy { display: block; }',
    '.say[aria-pressed="true"] .g-speak, .copy[data-state] .g-copy { display: none; }',
    '.say[aria-pressed="true"] .g-stop, .copy[data-state="done"] .g-done,',
    '.copy[data-state="fail"] .g-fail { display: block; }',
    // The result color holds under the cursor too: the rule weighs as much as
    // hover and comes later.
    '.card button.copy[data-state="done"] { color: light-dark(#8a6100, #ffd140); }',
    '.card button.copy[data-state="fail"] { color: light-dark(#b3341f, #ffb4a2); }',
    // While speaking - a calm breathing of the glyph, one wave per 1.2 s. Without motion
    // by the system setting - just a square.
    '@keyframes st-speak { 50% { opacity: 0.6; } }',
    '@media (prefers-reduced-motion: no-preference) {',
    '  .say[aria-pressed="true"] .g-stop { animation: st-speak 1.2s ease-in-out infinite; } }',
    // A line for screen readers: "Copied" is said once and politely.
    '.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%);',
    '  white-space: nowrap; }',
    '@media (prefers-contrast: more) {',
    '  .card button.ib { color: light-dark(#16171a, #f6f6f7);',
    '    border-color: light-dark(rgba(0,0,0,0.5), rgba(255,255,255,0.55)); }',
    '  .card button.lang, .menu .q, .menu { border-color: light-dark(rgba(0,0,0,0.5), rgba(255,255,255,0.55)); }',
    '  .menu .gl, .menu .opt .en, .langs .to { color: inherit; } }',
    // Windows contrast mode: border and glyph are system ones, pressed - the system highlight.
    // The bubble icon is a logo picture: system colors do not repaint it,
    // and the button rim is a system one so that the target is visible.
    '@media (forced-colors: active) {',
    '  .bubble { border-color: ButtonText; }',
    '  .bubble .logo { forced-color-adjust: none; }',
    '  .card button.ib { border-color: ButtonText; color: ButtonText; }',
    '  .card button.ib:hover { border-color: Highlight; }',
    '  .card button.ib[aria-pressed="true"] { forced-color-adjust: none; color: HighlightText;',
    '    background: Highlight; border-color: Highlight; }',
    '  .card button.ib[aria-disabled="true"] { opacity: 1; color: GrayText; border-color: GrayText; }',
    '  .card button.copy[data-state] { color: ButtonText; }',
    // The list: borders and highlight are system ones, the selected item gets a border too.
    '  .menu, .menu .q, .card button.lang { border-color: CanvasText; }',
    '  .menu .opt[data-active="1"] { forced-color-adjust: none; color: HighlightText; background: Highlight; }',
    '  .menu .opt[aria-selected="true"] { outline: 1px solid CanvasText; outline-offset: -1px; } }',
    '@media (prefers-reduced-transparency: reduce) {',
    '  .bubble, .card, .menu { backdrop-filter: none; -webkit-backdrop-filter: none;',
    '    background: light-dark(#fff, #18181b); } }'
  ].join('\n');

  var webPage = (function () {
    var host = null;
    var root = null;
    var bubble = null;
    var card = null;
    var longEl = null;           // "too much selected" - shown instead of the card
    var srcEl = null;
    var dstEl = null;
    var noteEl = null;
    var saveBtn = null;
    var listenBtn = null;        // 🔊 of the translation - right after the translation
    var srcListenBtn = null;     // 🔊 of the source - right after the selected text (1.20)
    var copyBtn = null;
    // 1.21: they appear only when there is something to show (cardExtras), otherwise they are not in the DOM.
    var altsEl = null;
    var senseBtn = null;
    var senseOut = null;
    var liveEl = null;
    var shadow = null;
    var listening = false;
    var speech = null;           // the phrase this card is speaking; null - silent
    var speechBtn = null;        // whose phrase this is: listenBtn or srcListenBtn
    var voicesHeard = false;     // voiceschanged has fired: an empty voice list is already an answer
    var copyTimer = null;
    var current = null;          // { text, sentence, rect, lang, tgt, srcMode, detected, translation }
    var seq = 0;
    var checkTimer = null;
    var srcBtn = null;           // [source language ▾]
    var dstBtn = null;           // [target language ▾]
    var fixEl = null;            // the line with "Download" when there is no language pack
    var menu = null;             // language list
    var searchEl = null;
    var optsEl = null;
    var menuFor = null;          // 'src' | 'dst' - whose list is open; null - closed
    var menuRows = [];
    var menuActive = -1;
    var namesCache = {};

    function active() {
      return !!settings.webTranslate && typeof isProFeatureEnabled === 'function' &&
        isProFeatureEnabled('webpage-translate');
    }

    function editable(el) {
      for (var n = el; n && n.nodeType === 1; n = n.parentElement) {
        if (n.tagName === 'INPUT' || n.tagName === 'TEXTAREA' || n.isContentEditable) return true;
      }
      return false;
    }

    // The sentence around the selection - from the nearest text block. textContent, not
    // innerText: it does not make the browser recalculate layout.
    function sentenceAround(el, text) {
      var block = el;
      var BLOCK = /^(P|LI|TD|TH|DD|DT|BLOCKQUOTE|H[1-6]|FIGCAPTION|ARTICLE|SECTION|DIV|MAIN|BODY)$/;
      while (block && block.parentElement && !BLOCK.test(block.tagName)) block = block.parentElement;
      var all = flattenText(String((block && block.textContent) || '')).slice(0, 4000);
      if (!all) return '';
      var low = text.toLowerCase();
      // 。！？ are sentence ends in Japanese and Chinese, 」』 are their quotes.
      var parts = all.match(/[^.!?…。！？]+[.!?…。！？]*["»”’)」』]*\s*/g) || [all];
      for (var i = 0; i < parts.length; i++) {
        if (parts[i].toLowerCase().indexOf(low) !== -1) return parts[i].trim().slice(0, 300);
      }
      var at = all.toLowerCase().indexOf(low);
      if (at === -1) return '';
      return all.slice(Math.max(0, at - 120), at + text.length + 120).trim();
    }

    function readSelection() {
      var sel;
      try { sel = document.getSelection(); } catch (e) { return null; }
      if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
      var text = flattenText(String(sel.toString() || ''));
      if (!text || !HAS_LETTER_RE.test(text)) return null;
      var range = sel.getRangeAt(0);
      var node = range.commonAncestorContainer;
      var el = node && (node.nodeType === 1 ? node : node.parentElement);
      if (!el || editable(el)) return null;
      var rects = range.getClientRects();
      var r = rects.length ? rects[rects.length - 1] : range.getBoundingClientRect();
      if (!r || (!r.width && !r.height)) return null;
      var rect = { left: r.left, top: r.top, right: r.right, bottom: r.bottom };
      if (text.length > CONFIG.webMaxChars) return { rect: rect, tooLong: true };
      return {
        text: text,
        rect: rect,
        sentence: sentenceAround(el, text)
      };
    }

    // Language of the selection without a detector - webGuessLang (the order is described there).
    // The guess never contradicts the text script: in 1.16 a Czech e-mail in a web mail client
    // with a Russian UI and "deadline" in an article on ru.wikipedia.org took the page's lang="ru",
    // and the card said "The text is already in Russian". Since 1.18 Latin text with
    // special letters (ř ů ě, ł ś, ß...) takes the language by its letters, not English.
    function pageLang(text) {
      var html = '';
      try { html = translator.sourceTag(document.documentElement.getAttribute('lang')) || ''; } catch (e) { html = ''; }
      var picked = settings.sourceLanguage && settings.sourceLanguage !== 'auto' ? translator.normLang(settings.sourceLanguage) : '';
      return webGuessLang(text, html, picked, CONFIG.fallbackSourceLanguage);
    }

    /* ---- card languages ---- */

    var SETTINGS_KEY = 'subtitle-translator:settings';

    function siteKey() {
      try { return webSiteKey(location.hostname); } catch (e) { return ''; }
    }

    function cardTarget() {
      return webTargetOf(settings, TARGET_LANGUAGES, CONFIG.targetLanguage);
    }

    // The source language picked by hand on this site; null - "Detect".
    function siteSource() {
      var map = store.get('webSourceBySite', null);
      var code = map && typeof map === 'object' ? map[siteKey()] : null;
      return code && webKnownLang(code, TARGET_LANGUAGES) ? code : null;
    }

    function rememberSource(code) {
      var site = siteKey();
      if (!site) return;
      store.set('webSourceBySite', webRememberSite(store.get('webSourceBySite', null), site, code));
    }

    function recentOf(kind) {
      var saved = store.get('webLangRecent', null);
      var list = saved && Array.isArray(saved[kind]) ? saved[kind] : [];
      return list.filter(function (c) { return webKnownLang(c, TARGET_LANGUAGES); });
    }

    function pushRecent(kind, code) {
      var out = { src: recentOf('src'), dst: recentOf('dst') };
      out[kind] = webPushRecent(out[kind], code);
      store.set('webLangRecent', out);
    }

    // The card's target language goes into the shared settings by read-modify-write, as
    // the popup does: the whole object from the tab's memory would overwrite fresh edits of
    // other tabs. settings.targetLanguage (subtitles) is never touched.
    function rememberTarget(code) {
      settings.webTargetLanguage = code;
      try {
        chrome.storage.local.get([SETTINGS_KEY], function (items) {
          if (chrome.runtime.lastError) return;
          var saved = (items && items[SETTINGS_KEY]) || {};
          saved.webTargetLanguage = code;
          var patch = {};
          patch[SETTINGS_KEY] = saved;
          chrome.storage.local.set(patch, function () {
            if (chrome.runtime.lastError) notifyStorageFull(chrome.runtime.lastError.message);
          });
        });
      } catch (e) { notifyContextDead(); }
    }

    // Language name in the UI language - from Intl.DisplayNames; without it - the native name.
    function intlName(code, ui) {
      try {
        var tag = code === 'zh' ? 'zh-Hans' : code;
        var name = new Intl.DisplayNames([ui], { type: 'language' }).of(tag);
        if (!name || name.toLowerCase() === tag.toLowerCase()) return '';
        return name.charAt(0).toLocaleUpperCase(ui) + name.slice(1);
      } catch (e) { return ''; }
    }

    function namesOf(code) {
      var key = LANG + '|' + code;
      if (namesCache[key]) return namesCache[key];
      var endo = '';
      for (var i = 0; i < TARGET_LANGUAGES.length; i++) {
        if (TARGET_LANGUAGES[i].code === code) endo = TARGET_LANGUAGES[i].label;
      }
      var ui = intlName(code, LANG);
      var out = { code: code, ui: ui || endo || code, endo: endo, en: intlName(code, 'en'), known: !!ui };
      namesCache[key] = out;
      return out;
    }

    function srcLabel(cur) {
      if (cur.srcMode === 'manual') return namesOf(cur.lang).ui;
      return T('webDetected').replace('{lang}', namesOf(cur.detected || cur.lang).ui);
    }

    function paintLangs() {
      if (!host || !current) return;
      var s = srcLabel(current);
      var t = namesOf(current.tgt).ui;
      srcBtn.firstChild.textContent = s;
      srcBtn.title = s;
      srcBtn.setAttribute('aria-label', T('webSrcLang') + ': ' + s);
      dstBtn.firstChild.textContent = t;
      dstBtn.title = t;
      dstBtn.setAttribute('aria-label', T('webDstLang') + ': ' + t);
      paintVoice();     // the source or target language changed - so did the voices
    }

    // The extension icon for the bubble is a vector copy of icons/icon128.png (the same
    // rectangles in 128x128 coordinates, the same colors), not a picture:
    // - an extension file cannot be given to a site without web_accessible_resources, and through
    //   it the site would learn that the extension is installed;
    // - a page with a strict img-src in its CSP might not show a data: image;
    // - the vector is sharp at any screen scale.
    // createElementNS, not innerHTML: on sites with Trusted Types a markup string
    // would not pass.
    var LOGO_RECTS = [
      [0, 0, 128, 128, '#1b1d22', 24],
      [17, 51, 27, 20, '#eceff3'],
      [49, 51, 31, 20, '#ffd140'],
      [85, 51, 25, 20, '#eceff3'],
      [35, 84, 57, 18, '#eceff3']
    ];

    function bubbleLogo() {
      var ns = 'http://www.w3.org/2000/svg';
      var svg = document.createElementNS(ns, 'svg');
      svg.setAttribute('class', 'logo');
      svg.setAttribute('viewBox', '0 0 128 128');
      svg.setAttribute('aria-hidden', 'true');
      svg.setAttribute('focusable', 'false');
      for (var i = 0; i < LOGO_RECTS.length; i++) {
        var r = LOGO_RECTS[i];
        var el = document.createElementNS(ns, 'rect');
        el.setAttribute('x', r[0]);
        el.setAttribute('y', r[1]);
        el.setAttribute('width', r[2]);
        el.setAttribute('height', r[3]);
        el.setAttribute('fill', r[4]);
        if (r[5]) el.setAttribute('rx', r[5]);
        svg.appendChild(el);
      }
      return svg;
    }

    function build() {
      if (host) return;
      host = document.createElement('subtitle-translator-web');
      shadow = host.attachShadow({ mode: 'closed' });
      var style = document.createElement('style');
      style.textContent = WEB_STYLE;
      root = document.createElement('div');
      root.className = 'root';

      bubble = document.createElement('button');
      bubble.type = 'button';
      bubble.className = 'bubble';
      bubble.appendChild(bubbleLogo());

      card = document.createElement('div');
      card.className = 'card';
      card.setAttribute('role', 'dialog');
      // 1.20: the source and the translation each have their own small 🔊
      // right after the text, in the same line: the text is a span, the button comes after it. The button is
      // SVG only, textContent of .src and .dst is as before.
      srcEl = document.createElement('span');
      srcEl.className = 'src';
      // Direction comes from the text itself: selected Hebrew or a translation into Arabic
      // in a card with the page's dir would put the period and brackets on the wrong side.
      // The line too follows the text: in Hebrew the 🔊 goes to its end, on the left.
      srcEl.dir = 'auto';
      dstEl = document.createElement('span');
      dstEl.className = 'dst';
      dstEl.dir = 'auto';
      var srcLine = document.createElement('div');
      srcLine.className = 'line line-src';
      srcLine.dir = 'auto';
      var dstLine = document.createElement('div');
      dstLine.className = 'line line-dst';
      dstLine.dir = 'auto';
      var row = document.createElement('div');
      row.className = 'row';
      noteEl = document.createElement('span');
      noteEl.className = 'note';
      saveBtn = document.createElement('button');
      saveBtn.type = 'button';
      saveBtn.className = 'save';
      var close = document.createElement('button');
      close.type = 'button';
      close.className = 'x';
      close.textContent = '✕';
      // Icons are SVG through createElementNS, not innerHTML: on sites with Trusted
      // Types a markup string would not pass. A 16px drawing, line 1.75, round caps.
      var SVG_NS = 'http://www.w3.org/2000/svg';
      function iconButton(cls, glyphs) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'ib ' + cls;
        for (var i = 0; i < glyphs.length; i++) {
          var svg = document.createElementNS(SVG_NS, 'svg');
          svg.setAttribute('class', 'g g-' + glyphs[i][0]);
          svg.setAttribute('viewBox', '0 0 16 16');
          svg.setAttribute('aria-hidden', 'true');
          var path = document.createElementNS(SVG_NS, 'path');
          path.setAttribute('d', glyphs[i][1]);
          svg.appendChild(path);
          b.appendChild(svg);
        }
        return b;
      }
      var SPEAK_GLYPHS = [
        ['speak', 'M2.5 6.25v3.5h2.25L8 12.5v-9L4.75 6.25zM10.75 5.75a3.2 3.2 0 0 1 0 4.5M12.75 3.75a6 6 0 0 1 0 8.5'],
        ['stop', 'M4.75 4.75h6.5v6.5h-6.5z']
      ];
      listenBtn = iconButton('say listen', SPEAK_GLYPHS);
      listenBtn.setAttribute('aria-pressed', 'false');
      srcListenBtn = iconButton('say listen-src', SPEAK_GLYPHS);
      srcListenBtn.setAttribute('aria-pressed', 'false');
      copyBtn = iconButton('copy', [
        ['copy', 'M6.75 5.75h5.5a1 1 0 0 1 1 1v5.5a1 1 0 0 1-1 1h-5.5a1 1 0 0 1-1-1v-5.5a1 1 0 0 1 1-1zM3.25 10.25v-6.5a1 1 0 0 1 1-1h6.5'],
        ['done', 'M3.5 8.5l3 3 6-7'],
        ['fail', 'M4.5 4.5l7 7M11.5 4.5l-7 7']
      ]);
      liveEl = document.createElement('span');
      liveEl.className = 'sr';
      liveEl.setAttribute('aria-live', 'polite');

      // Language row. Plain buttons: Tab, Enter and screen readers work by themselves.
      function langButton(cls) {
        var b = document.createElement('button');
        b.type = 'button';
        b.className = 'lang ' + cls;
        b.setAttribute('aria-haspopup', 'listbox');
        b.setAttribute('aria-expanded', 'false');
        var label = document.createElement('span');
        label.className = 'lt';
        label.dir = 'auto';
        b.appendChild(label);
        var chev = document.createElementNS(SVG_NS, 'svg');
        chev.setAttribute('class', 'chev');
        chev.setAttribute('viewBox', '0 0 10 10');
        chev.setAttribute('aria-hidden', 'true');
        var line = document.createElementNS(SVG_NS, 'path');
        line.setAttribute('d', 'M2 3.75l3 3 3-3');
        chev.appendChild(line);
        b.appendChild(chev);
        return b;
      }
      var langs = document.createElement('div');
      langs.className = 'langs';
      srcBtn = langButton('lsrc');
      dstBtn = langButton('ldst');
      var to = document.createElement('span');
      to.className = 'to';
      to.setAttribute('aria-hidden', 'true');
      to.textContent = '→';
      langs.appendChild(srcBtn);
      langs.appendChild(to);
      langs.appendChild(dstBtn);

      fixEl = document.createElement('div');
      fixEl.className = 'fix';
      var getBtn = document.createElement('button');
      getBtn.type = 'button';
      getBtn.className = 'get';
      fixEl.appendChild(getBtn);

      menu = document.createElement('div');
      menu.className = 'menu';
      searchEl = document.createElement('input');
      searchEl.className = 'q';
      searchEl.type = 'text';
      searchEl.autocomplete = 'off';
      searchEl.spellcheck = false;
      searchEl.setAttribute('role', 'combobox');
      searchEl.setAttribute('aria-autocomplete', 'list');
      searchEl.setAttribute('aria-expanded', 'true');
      searchEl.setAttribute('aria-controls', 'st-lang-list');
      optsEl = document.createElement('div');
      optsEl.className = 'opts';
      optsEl.id = 'st-lang-list';
      optsEl.setAttribute('role', 'listbox');
      menu.appendChild(searchEl);
      menu.appendChild(optsEl);

      srcLine.appendChild(srcEl);
      srcLine.appendChild(srcListenBtn);
      dstLine.appendChild(dstEl);
      dstLine.appendChild(listenBtn);
      row.appendChild(copyBtn);
      row.appendChild(noteEl);
      row.appendChild(saveBtn);
      row.appendChild(close);
      card.appendChild(langs);
      card.appendChild(srcLine);
      card.appendChild(dstLine);
      card.appendChild(fixEl);
      card.appendChild(row);
      card.appendChild(liveEl);
      longEl = document.createElement('div');
      longEl.className = 'card';
      longEl.setAttribute('role', 'status');
      longEl.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      root.appendChild(bubble);
      root.appendChild(card);
      root.appendChild(longEl);
      root.appendChild(menu);
      shadow.appendChild(style);
      shadow.appendChild(root);

      // The card grows by itself - pack download progress, error text, a long
      // translation - and at the bottom edge of the window it went past it: the position was recalculated
      // only where code changes the text. Now - on every size change
      // (does not fit below - above the selection, as on opening). The language list
      // also changes height while searching, and one opened upward would come off its button.
      if (typeof ResizeObserver === 'function') {
        new ResizeObserver(function () {
          if (isOpen() && current) placeCard(current.rect);
        }).observe(card);
        new ResizeObserver(function () {
          if (menuFor) placeMenu();
        }).observe(menu);
      }

      // A press on the bubble must not clear the selection it appeared for.
      bubble.addEventListener('mousedown', function (e) { e.preventDefault(); e.stopPropagation(); });
      bubble.addEventListener('click', function (e) {
        e.preventDefault();
        e.stopPropagation();
        var sel = readSelection() || current;
        if (sel) open(sel);
      });
      card.addEventListener('mousedown', function (e) { e.stopPropagation(); });
      saveBtn.addEventListener('click', function (e) { e.preventDefault(); save(); });
      listenBtn.addEventListener('click', function (e) { e.preventDefault(); listen(listenBtn); });
      srcListenBtn.addEventListener('click', function (e) { e.preventDefault(); listen(srcListenBtn); });
      copyBtn.addEventListener('click', function (e) { e.preventDefault(); copy(); });
      close.addEventListener('click', function (e) { e.preventDefault(); hide(); });
      srcBtn.addEventListener('click', function (e) { e.preventDefault(); toggleMenu('src'); });
      dstBtn.addEventListener('click', function (e) { e.preventDefault(); toggleMenu('dst'); });
      getBtn.addEventListener('click', function (e) { e.preventDefault(); downloadPack(); });
      menu.addEventListener('mousedown', function (e) {
        e.stopPropagation();
        // Focus stays in the search field: a click on an item must not take it away.
        if (e.target !== searchEl) e.preventDefault();
      });
      // A click outside the list inside the card closes only the list. On its own
      // button - no: its click toggles the list itself. Capture phase: the card
      // stops mousedown from bubbling.
      root.addEventListener('mousedown', function (e) {
        if (!menuFor) return;
        var path = e.composedPath ? e.composedPath() : [];
        if (path.indexOf(menu) !== -1) return;
        if (path.indexOf(menuFor === 'src' ? srcBtn : dstBtn) !== -1) return;
        closeMenu(false);
      }, true);
      searchEl.addEventListener('input', function () { renderMenu(); });
      searchEl.addEventListener('keydown', onMenuKey);
      // Typing in the search is not the site's hotkeys: key presses do not go past the shadow.
      ['keydown', 'keyup', 'keypress'].forEach(function (type) {
        searchEl.addEventListener(type, function (e) { e.stopPropagation(); });
      });
      optsEl.addEventListener('click', function (e) {
        var opt = e.target && e.target.closest ? e.target.closest('.opt') : null;
        if (opt) pickRow(Number(opt.getAttribute('data-i')));
      });
      optsEl.addEventListener('mousemove', function (e) {
        var opt = e.target && e.target.closest ? e.target.closest('.opt') : null;
        if (opt) highlight(Number(opt.getAttribute('data-i')), false);
      });
      // Language pack download progress - into the card while it waits for a translation.
      translator.onChange(function (st) {
        if (!isOpen() || !current || !current.pending) return;
        var pct = st.downloadPercent;
        // A number from a previous, interrupted download is not this one's progress.
        if (pct === null || pct === undefined || pct === current.pctAtStart) return;
        dstEl.className = 'dst';
        dstEl.textContent = T('webDownloading').replace('{n}', pct);
      });
      translator.onLate(function () {
        if (isOpen() && current && current.failed && /^create-/.test(current.failed.code)) translateNow(false);
      });
      (document.documentElement || document.body).appendChild(host);
    }

    // Icon names come from their state. The behaviour (speech, clipboard) sets
    // attributes and calls paintTools(), the labels are taken from here in the current language.
    // The "Listen" name does not change: it is a toggle button, its pressed state is told by
    // aria-pressed, and "Stop" is the title tooltip. There are two buttons, and their names differ
    // ("Listen to the source" / "Listen to the translation"): otherwise a screen reader would read
    // two identical ones.
    function paintListen(btn, key) {
      var mute = btn.getAttribute('aria-disabled') === 'true';
      var speaking = btn.getAttribute('aria-pressed') === 'true';
      btn.setAttribute('aria-label', T(key));
      btn.title = mute ? T('webNoVoice') : T(speaking ? 'webStop' : key);
      if (mute) btn.setAttribute('aria-description', T('webNoVoice'));
      else btn.removeAttribute('aria-description');
    }

    function paintTools() {
      if (!host) return;
      paintListen(srcListenBtn, 'webListenSrc');
      paintListen(listenBtn, 'webListenDst');
      var state = copyBtn.getAttribute('data-state');
      var name = T(state === 'done' ? 'webCopied' : state === 'fail' ? 'webCopyFail' : 'webCopy');
      copyBtn.setAttribute('aria-label', name);
      copyBtn.title = name;
    }

    // The voice is chosen for the card's target language, not for the page language and not for
    // the subtitle language: we read the translation it shows.
    function voiceLang() {
      return translator.normLang((current && current.tgt) || cardTarget()) || '';
    }

    // The source is read with a voice of its own language: the one the source language button shows.
    // current.lang - picked by hand; in auto it equals detected anyway (detectSource).
    // detected stays old after a manual choice: a German word on an English
    // page would be read with an English voice (found in review).
    function srcVoiceLang() {
      return translator.normLang((current && current.lang) || '') || '';
    }

    function langOf(btn) {
      return btn === srcListenBtn ? srcVoiceLang() : voiceLang();
    }

    // 'yes' / 'no' / 'unknown'. Chrome does not return the voice list right away: the first
    // getVoices() can be empty, the real list arrives with the voiceschanged event.
    // Until it has fired, emptiness means nothing - "no voice" is not shown.
    function voiceState(lang) {
      var synth = window.speechSynthesis;
      if (!synth || typeof synth.getVoices !== 'function' ||
        typeof SpeechSynthesisUtterance === 'undefined') return 'no';
      var list;
      try { list = synth.getVoices() || []; } catch (e) { list = []; }
      if (!list.length) return voicesHeard ? 'no' : 'unknown';
      for (var i = 0; i < list.length; i++) {
        if (String(list[i].lang || '').toLowerCase().indexOf(lang) === 0) return 'yes';
      }
      return 'no';
    }

    // aria-disabled, not disabled: the title with the reason must show.
    function paintVoice() {
      if (!host) return;
      [srcListenBtn, listenBtn].forEach(function (btn) {
        if (voiceState(langOf(btn)) === 'no') btn.setAttribute('aria-disabled', 'true');
        else btn.removeAttribute('aria-disabled');
      });
      paintTools();
    }

    function onVoices() {
      voicesHeard = true;
      paintVoice();
    }

    // Silence only our own phrase: speechSynthesis is one per page, and cancel() would stop
    // the site's own speech too. speech is not null - our phrase has not finished yet.
    function stopSpeech() {
      var was = speech;
      speech = null;
      speechBtn = null;
      if (listenBtn) listenBtn.setAttribute('aria-pressed', 'false');
      if (srcListenBtn) srcListenBtn.setAttribute('aria-pressed', 'false');
      if (!was) return;
      try { window.speechSynthesis.cancel(); } catch (e) { /* nothing left to silence */ }
    }

    // btn - whose 🔊 was pressed: the source is read in its language, the translation in its own.
    // If this one is speaking - a click stops it; if the other one is speaking - it goes quiet, and
    // this one starts: there is one voice per card.
    function listen(btn) {
      if (!host || btn.getAttribute('aria-disabled') === 'true') return;
      if (speech) {
        var was = speechBtn;
        stopSpeech();
        paintTools();
        if (was === btn) return;
      }
      // No translation yet or an error - nothing to read.
      var text = !current ? '' : btn === srcListenBtn ? current.text : current.translation;
      if (!text) return;
      var ended = false;
      var mine = speak(text, langOf(btn), function () {
        ended = true;
        if (speech !== mine) return;      // the old phrase ended - do not touch the new one
        speech = null;
        speechBtn = null;
        btn.setAttribute('aria-pressed', 'false');
        paintTools();
      });
      // The engine may have refused at once, in the same call: then do not press the button.
      if (!mine || ended) return;
      speech = mine;
      speechBtn = btn;
      btn.setAttribute('aria-pressed', 'true');
      paintTools();
    }

    function clearCopy() {
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = null;
      if (copyBtn) copyBtn.removeAttribute('data-state');
      if (liveEl) liveEl.textContent = '';
    }

    // Speech and the copy result belong to one card: a new tooltip and
    // closing reset them, otherwise "Stop" or "Copied" would move to someone else's text.
    function resetTools() {
      stopSpeech();
      clearCopy();
      paintTools();
    }

    function copyDone(mine, ok) {
      if (mine !== current || !isOpen()) return;   // the card was already closed or another one opened
      clearCopy();
      copyBtn.setAttribute('data-state', ok ? 'done' : 'fail');
      paintTools();
      // First empty, then text: otherwise a screen reader will not repeat the same line twice.
      liveEl.textContent = '';
      liveEl.textContent = T(ok ? 'webCopied' : 'webCopyFail');
      copyTimer = setTimeout(function () {
        copyTimer = null;
        copyBtn.removeAttribute('data-state');
        paintTools();
        liveEl.textContent = '';
      }, ok ? 1500 : 2500);
    }

    // Fallback: on http pages there is no navigator.clipboard, the site's permission policy
    // may forbid it. The old execCommand('copy') copies the selection -
    // select the text in a temporary field inside our shadow, and then give the
    // page back its selection and focus. Our copy listener on window goes first: sites
    // append "Read more: address" to the copied text, but they do not touch ours.
    function legacyCopy(text) {
      var sel = null;
      var ranges = [];
      try {
        sel = document.getSelection();
        for (var i = 0; sel && i < sel.rangeCount; i++) ranges.push(sel.getRangeAt(i).cloneRange());
      } catch (e) { sel = null; }
      var inner = shadow && shadow.activeElement;
      var outer = document.activeElement;
      var field = document.createElement('textarea');
      field.className = 'sr';
      field.readOnly = true;
      field.tabIndex = -1;
      field.setAttribute('aria-hidden', 'true');
      field.value = text;
      function own(e) {
        try {
          if (e.clipboardData) {
            e.clipboardData.setData('text/plain', text);
            e.preventDefault();
          }
        } catch (err) { /* then the selected field is copied - the same text */ }
        e.stopImmediatePropagation();
      }
      var ok = false;
      root.appendChild(field);
      window.addEventListener('copy', own, true);
      try {
        field.focus({ preventScroll: true });
        field.select();
        ok = !!document.execCommand('copy');
      } catch (e) { ok = false; }
      window.removeEventListener('copy', own, true);
      root.removeChild(field);
      try {
        if (inner && inner.focus) inner.focus({ preventScroll: true });
        else if (outer && outer.focus && outer !== document.body) outer.focus({ preventScroll: true });
      } catch (e) { /* nowhere to return the focus to */ }
      try {
        if (sel) {
          sel.removeAllRanges();
          for (var r = 0; r < ranges.length; r++) sel.addRange(ranges[r]);
        }
      } catch (e) { /* the page selection has already changed */ }
      return ok;
    }

    function copy() {
      if (!host || !current || !current.translation) return;
      var mine = current;
      var text = current.translation;
      clearCopy();
      paintTools();
      var clip = null;
      try { clip = navigator.clipboard; } catch (e) { clip = null; }
      var job = null;
      if (clip && typeof clip.writeText === 'function') {
        try { job = clip.writeText(text); } catch (e) { job = null; }
      }
      if (!job || typeof job.then !== 'function') {
        copyDone(mine, legacyCopy(text));
        return;
      }
      // The refusal arrives as a promise, but still within the gesture (activation lives
      // a few seconds) - execCommand from it works.
      job.then(function () { copyDone(mine, true); }, function () {
        if (mine !== current || !isOpen()) return;
        copyDone(mine, legacyCopy(text));
      });
    }

    function relabel() {
      if (!host) return;
      // There is no text in the button any more: the screen reader name is aria-label, the mouse
      // tooltip is title, both in the UI language.
      bubble.setAttribute('aria-label', T('webBubble'));
      var key = hk('pageSave');
      bubble.title = key ? T('webBubble') + ' (' + key + ')' : T('webBubble');
      // An open card recomputes "Save"/"Saved" from the list: relabel
      // is called on every settings change, and an unconditional "Save" appeared on
      // an already saved word (while the button stayed disabled).
      if (isOpen() && current) paintSaveState();
      else saveBtn.textContent = T('webSave');
      fixEl.firstChild.textContent = T('webGet');
      searchEl.placeholder = T('webSearch');
      searchEl.setAttribute('aria-label', T('webSearch'));
      // Until a target language was picked in the card, it follows ⚙ - an open one too.
      if (isOpen() && current && !current.tgtPicked && !settings.webTargetLanguage &&
          current.tgt !== cardTarget()) {
        current.tgt = cardTarget();
        translateNow(false);
      }
      if (isOpen() && current) paintLangs();
      if (menuFor) renderMenu();
      paintVoice();     // the target language may have changed - look for the voice again
    }

    function place(el, rect) {
      var vw = window.innerWidth || document.documentElement.clientWidth || 0;
      var vh = window.innerHeight || document.documentElement.clientHeight || 0;
      var w = el.offsetWidth;
      var h = el.offsetHeight;
      var left = Math.min(Math.max(8, rect.left), Math.max(8, vw - w - 8));
      var top = rect.bottom + 8;
      if (top + h > vh - 8) top = Math.max(8, rect.top - h - 8);   // did not fit below - above the selection
      el.style.left = Math.round(left) + 'px';
      el.style.top = Math.round(top) + 'px';
    }

    // The card changes size and position (a translation arrived, an error, "…" again), and
    // the open list is its sibling, not a descendant: it will not follow the button by itself and
    // would stay hanging at the old place over the card.
    function placeCard(rect) {
      place(card, rect);
      if (menuFor) placeMenu();
    }

    function showBubble(sel) {
      build();
      relabel();
      root.setAttribute('data-theme', activeTheme());
      current = sel;
      bubble.setAttribute('data-show', '1');
      placeBubble(sel.rect);
    }

    // 1.20: the circle sits 6 px above the top right corner of the selection, its right
    // edge on the right edge of the selection. Above the selection it covers no
    // selected letter (a ~90 px pill below covered the next line).
    // No room above - below the selection, also with a 6 px gap; always inside the window.
    function placeBubble(rect) {
      var vw = window.innerWidth || document.documentElement.clientWidth || 0;
      var vh = window.innerHeight || document.documentElement.clientHeight || 0;
      var w = bubble.offsetWidth || 30;
      var h = bubble.offsetHeight || 30;
      var left = Math.min(Math.max(8, rect.right - w), Math.max(8, vw - w - 8));
      var top = rect.top - 6 - h;
      if (top < 8) top = Math.min(rect.bottom + 6, Math.max(8, vh - h - 8));
      bubble.style.left = Math.round(left) + 'px';
      bubble.style.top = Math.round(top) + 'px';
    }

    function hideBubble() {
      if (bubble) bubble.removeAttribute('data-show');
    }

    function hide() {
      seq++;
      closeMenu(false);
      hideBubble();
      if (card) card.removeAttribute('data-show');
      if (longEl) longEl.removeAttribute('data-show');
      current = null;
      if (host) resetTools();
    }

    function isOpen() { return !!card && (card.getAttribute('data-show') === '1' || longEl.getAttribute('data-show') === '1'); }

    function savedAlready(text, isWord) {
      return isWord ? vocabulary.has(text) : vocabulary.hasPhrase(text);
    }

    function paintSaveState() {
      var isWord = current.isWord;
      var already = savedAlready(current.text, isWord);
      saveBtn.disabled = already;
      saveBtn.textContent = already ? T('webSaved') : T('webSave');
      // Before 1.20 there was a hint "Alt+S again - save" here: removed on
      // user request. The key itself saves as before.
      if (!already) noteEl.textContent = '';
    }

    // The card does not translate anything longer than CONFIG.webMaxChars - one line instead of silence.
    function openLong(sel) {
      hide();
      longEl.textContent = T('webTooLong');
      longEl.setAttribute('data-show', '1');
      place(longEl, sel.rect);
    }

    function open(sel) {
      build();
      relabel();
      root.setAttribute('data-theme', activeTheme());
      if (sel.tooLong) return openLong(sel);
      longEl.removeAttribute('data-show');
      hideBubble();
      resetTools();
      closeMenu(false);
      var manual = siteSource();
      var lang = manual || pageLang(sel.text);
      // Word or phrase - by the same tokenizer as the cue: Japanese and
      // Chinese have no spaces, "私は" is two words, not one.
      var tokens = tokenize(sel.text, lang);
      var wordsIn = tokens.filter(function (t) { return t.word; });
      current = {
        text: sel.text,
        rect: sel.rect,
        sentence: sel.sentence,
        // Source language: picked by hand on this site, otherwise a guess as in
        // 1.15 (script, page lang, subtitle language, English), which
        // the detector may refine later.
        lang: lang,
        srcMode: manual ? 'manual' : 'auto',
        detected: null,
        tgt: cardTarget(),
        tgtPicked: false,
        isWord: wordsIn.length === 1 && wordsIn[0].text === sel.text,
        translation: ''
      };
      srcEl.textContent = sel.text.length > 120 ? sel.text.slice(0, 119) + '…' : sel.text;
      noteEl.textContent = '';
      paintSaveState();
      paintVoice();
      card.setAttribute('data-show', '1');
      translateNow(false);
      if (!manual) detectSource(current);
    }

    // Translation of what the card shows, with its pair. Each run gets a new
    // number: a late answer of a previous pair (or a previous card) will not overwrite the new one.
    // gesture - a run from a user click: then, within the gesture, ask for
    // the pair's model - if there is no pack, Chrome starts downloading it.
    // 1.21: other translations of a word and "by meaning" - the same helpers as the video
    // tooltip (wordVariants, senseEngines, senseAsk). The main translation in the card is
    // the word on its own, so the variants here are "to …"/"the …" of an English word
    // and DeepL with the flag. Asked after the translation and only while the card is open.
    function cardExtras(mine, my) {
      function alive() { return my === seq && mine === current && isOpen(); }
      var shown = mine.translation;
      setTimeout(function () {
        if (!alive()) return;
        Promise.resolve().then(senseEngines).then(function (eng) {
          if (!alive()) return;
          var words = mine.isWord ? Promise.all([wordVariants(mine.text, mine.lang, mine.tgt, shown, alive),
            deeplVariant(eng, mine.text, mine.sentence || mine.text, mine.lang, mine.tgt)]) : Promise.resolve(null);
          return words.then(function (r) {
            if (!alive()) return;
            // All at once: a button appearing before the variants would move from under the cursor.
            if (r) paintAlts(shown, r[0], r[1]);
            if (eng.model || eng.deepl) showSense(mine, eng);
          });
        }).then(null, function () { /* no variants: the translation is already shown */ });
      }, WORD_VARIANTS_DELAY_MS);
    }

    function clearExtras() {
      [altsEl, senseBtn, senseOut].forEach(function (node) {
        if (node && node.parentNode) node.parentNode.removeChild(node);
      });
      altsEl = senseBtn = senseOut = null;
    }

    function paintAlts(shown, list, deepl) {
      var fresh = freshVariants(shown, list, deepl);
      if (!fresh) return;
      altsEl = document.createElement('div');
      altsEl.className = 'alts';
      function row(text, cls) {
        var a = document.createElement('div');
        a.className = cls;
        a.dir = 'auto';
        a.textContent = text;
        altsEl.appendChild(a);
      }
      fresh.list.forEach(function (t) { row(t, 'alt'); });
      if (fresh.deepl) row(fresh.deepl, 'alt alt-deepl');
      var dstLine = dstEl.parentNode;
      dstLine.parentNode.insertBefore(altsEl, dstLine.nextSibling);
      placeCard(current.rect);
    }

    // The button exists only if there is someone to ask for meaning: the model (like Alt+E) or
    // the DeepL flag with a key. The answer is a line under the translation; the literal translation stays.
    function showSense(mine, eng) {
      senseBtn = document.createElement('button');
      senseBtn.type = 'button';
      senseBtn.className = 'sense';
      senseBtn.textContent = senseLabel();
      var btn = senseBtn;
      senseBtn.addEventListener('click', function () {
        if (mine !== current || !isOpen() || btn.disabled) return;
        // While there is no answer, a second click is another model run or a paid request.
        btn.disabled = true;
        if (!senseOut) {
          senseOut = document.createElement('div');
          senseOut.className = 'sense-out';
          senseOut.dir = 'auto';
          card.insertBefore(senseOut, fixEl);
        }
        var out = senseOut;
        out.textContent = eng.model ? T('explaining') : '…';
        placeCard(mine.rect);
        senseAsk(mine.text, mine.sentence || mine.text, mine.lang, mine.tgt, eng.model).then(function (r) {
          btn.disabled = false;
          if (mine !== current || out !== senseOut) return;
          out.textContent = (r && r.text) || senseFailed();
          placeCard(mine.rect);
        }, function () {
          btn.disabled = false;
          if (mine !== current || out !== senseOut) return;
          out.textContent = senseFailed();
          placeCard(mine.rect);
        });
      });
      copyBtn.parentNode.insertBefore(senseBtn, copyBtn.nextSibling);
      placeCard(mine.rect);
    }

    function translateNow(gesture) {
      var mine = current;
      if (!mine) return;
      var my = ++seq;
      mine.translation = '';
      mine.pending = true;
      mine.failed = null;
      mine.pctAtStart = translator.state.downloadPercent;
      dstEl.className = 'dst';
      dstEl.textContent = '…';
      fixEl.removeAttribute('data-show');
      dstBtn.removeAttribute('data-attn');
      clearExtras();
      paintLangs();
      stopSpeech();
      clearCopy();
      paintTools();
      placeCard(mine.rect);
      waitCard(mine, my);
      if (gesture) translator.warmUp(mine.lang, mine.tgt);
      var job = mine.isWord
        ? translator.translate(mine.text, mine.lang, true, mine.tgt)
        : translator.translatePhrase(mine.text, mine.lang, false, mine.tgt);
      job.then(function (out) {
        if (my !== seq) return;
        mine.pending = false;
        mine.translation = out || '';
        dstEl.className = 'dst';
        dstEl.textContent = out || '-';
        placeCard(mine.rect);
        if (out) cardExtras(mine, my);
      }, function (err) {
        if (my !== seq) return;
        mine.pending = false;
        mine.failed = err;
        showError(err);
        placeCard(mine.rect);
      });
    }

    // Chrome is silent and sends no download progress - the card says what it is waiting for.
    function waitCard(mine, my) {
      waitNote(function () { return my === seq && mine.pending; }, function (text) {
        if (dstEl.textContent === text) return;
        dstEl.textContent = text;
        placeCard(mine.rect);
      });
    }

    // The site has neither video nor ⚙: advice about the gear does not fit here.
    // The same language - highlight the target language button; no pack - "Download".
    function showError(err) {
      var code = err && err.code;
      dstEl.className = 'dst err';
      if (code === 'same-language') {
        var n = namesOf(current.tgt);
        dstEl.textContent = T('webSameLang').replace('{lang}', webLangIn(n.ui, LANG, n.known));
        dstBtn.setAttribute('data-attn', '1');
        return;
      }
      var text = describeError(err);
      if (code === 'needs-gesture') {
        dstEl.textContent = T('webPackMissing');
        fixEl.setAttribute('data-show', '1');
        return;
      }
      // The translation did not start: the reason, another language at hand and one more try from a gesture.
      if (/^create-/.test(code)) {
        dstEl.textContent = text;
        dstBtn.setAttribute('data-attn', '1');
        fixEl.setAttribute('data-show', '1');
        return;
      }
      if (code === 'unavailable') dstBtn.setAttribute('data-attn', '1');
      // The engine texts are written for video ("Subtitles already...", "change it in ⚙ on
      // the video"). If one of them still reaches here by a new path - an honest "failed"
      // is better than advice about a gear that is not on the page.
      dstEl.textContent = webVideoWording(text) ? T('errFailed') : text;
    }

    function webVideoWording(text) {
      var t = String(text || '');
      if (t.indexOf('⚙') !== -1) return true;
      var keys = ['errSame', 'errSameFix', 'errGesture', 'errLangUnknown', 'srcUnsure'];
      for (var i = 0; i < keys.length; i++) {
        var all = STRINGS[keys[i]];
        for (var l in all) {
          if (Object.prototype.hasOwnProperty.call(all, l) && all[l] && t.indexOf(all[l].replace(/^\. /, '')) !== -1) return true;
        }
      }
      return false;
    }

    // "Download": the click is a gesture, the pair's model download starts from it.
    function downloadPack() {
      var mine = current;
      if (!mine) return;
      var my = ++seq;
      mine.pending = true;
      mine.pctAtStart = translator.state.downloadPercent;
      fixEl.removeAttribute('data-show');
      dstEl.className = 'dst';
      dstEl.textContent = T('webDownloadStart');
      placeCard(mine.rect);
      waitCard(mine, my);
      translator.warmUp(mine.lang, mine.tgt).then(function () {
        if (my !== seq || mine !== current) return;
        translateNow(false);
      });
    }

    // "Detect": the detector refines the guess from the selection text. The translation does not
    // wait for it - it already runs with the guess; if the detector confidently says otherwise,
    // the translation is repeated once. A short selection (a couple of words) the detector
    // guesses rather than detects - so it is asked about the sentence around it (up to 300
    // characters). An answer that contradicts the script of the selection is dropped:
    // the detector would call an English word in a Russian article Russian by its sentence.
    // No detector (Brave, Edge, old Chrome) or it is not sure - the guess stays.
    function detectSource(mine) {
      if (guessScriptLanguage(mine.text)) return;      // the script is unambiguous
      var sample = mine.text;
      if (sample.length < CONFIG.detectMinChars) {
        sample = mine.sentence && mine.sentence.length > mine.text.length ? mine.sentence.slice(0, 300) : '';
        if (sample.length < CONFIG.detectMinChars) return;
      }
      var job;
      try { job = langDetector.detect(sample, false); } catch (e) { return; }
      job.then(function (list) {
        var lang = confidentLanguage(list);
        if (lang && !langFitsText(lang, mine.text)) lang = null;
        if (!lang || mine !== current || !isOpen() || mine.srcMode !== 'auto') return;
        mine.detected = lang;
        if (lang === translator.normLang(mine.lang)) { paintLangs(); return; }
        mine.lang = lang;
        translateNow(false);
      }, function () { /* no detector - the guess stays */ });
    }

    /* ---- language list ---- */

    function menuButton() { return menuFor === 'src' ? srcBtn : dstBtn; }

    function closeMenu(refocus) {
      if (!menuFor) return false;
      var btn = menuButton();
      menuFor = null;
      menuRows = [];
      menuActive = -1;
      menu.removeAttribute('data-show');
      btn.setAttribute('aria-expanded', 'false');
      searchEl.removeAttribute('aria-activedescendant');
      if (refocus) { try { btn.focus({ preventScroll: true }); } catch (e) { /* the button is already gone */ } }
      return true;
    }

    function toggleMenu(kind) {
      if (!current) return;
      if (menuFor === kind) { closeMenu(true); return; }
      closeMenu(false);
      menuFor = kind;
      var btn = menuButton();
      btn.setAttribute('aria-expanded', 'true');
      optsEl.setAttribute('aria-label', T(kind === 'src' ? 'webSrcLang' : 'webDstLang'));
      searchEl.value = '';
      menu.setAttribute('data-show', '1');
      renderMenu();
      placeMenu();
      highlight(menuActive, true);     // the height is known only now
      try { searchEl.focus({ preventScroll: true }); } catch (e) { /* focus was not given */ }
    }

    // Below the button, and if it does not fit - above it; the height is what there is, then its own scrolling.
    function placeMenu() {
      var vw = window.innerWidth || document.documentElement.clientWidth || 0;
      var vh = window.innerHeight || document.documentElement.clientHeight || 0;
      var r = menuButton().getBoundingClientRect();
      var below = vh - r.bottom - 4 - 8;
      var above = r.top - 4 - 8;
      var up = below < 240 && above > below;
      menu.style.maxHeight = Math.max(80, Math.min(360, up ? above : below)) + 'px';
      var w = menu.offsetWidth;
      var h = menu.offsetHeight;
      menu.style.left = Math.round(Math.min(Math.max(8, r.left), Math.max(8, vw - w - 8))) + 'px';
      menu.style.top = Math.round(up ? Math.max(8, r.top - 4 - h) : r.bottom + 4) + 'px';
    }

    function selectedCode() {
      if (menuFor === 'src') return current.srcMode === 'manual' ? current.lang : 'auto';
      return current.tgt;
    }

    function renderMenu() {
      if (!menuFor || !current) return;
      var items = TARGET_LANGUAGES.map(function (l) { return namesOf(l.code); });
      var collator = null;
      try { collator = new Intl.Collator(LANG); } catch (e) { collator = null; }
      items.sort(function (a, b) { return collator ? collator.compare(a.ui, b.ui) : (a.ui < b.ui ? -1 : 1); });
      var autoItem = menuFor === 'src' ? { code: 'auto', ui: T('webDetect'), endo: '', en: 'Detect language' } : null;
      menuRows = webListRows(items, recentOf(menuFor), searchEl.value, autoItem);
      while (optsEl.firstChild) optsEl.removeChild(optsEl.firstChild);
      menuActive = -1;
      var chosen = selectedCode();
      var group = null;
      var groupName = null;
      var active = -1;
      for (var i = 0; i < menuRows.length; i++) {
        var row = menuRows[i];
        var gname = row.group === 'recent' ? T('webRecent') : (row.group === 'all' ? T('webAllLangs') : '');
        if (!group || gname !== groupName) {
          group = document.createElement('div');
          group.setAttribute('role', 'group');
          if (gname) {
            var gl = document.createElement('div');
            gl.className = 'gl';
            gl.id = 'st-lg-' + i;
            gl.setAttribute('role', 'presentation');
            gl.textContent = gname;
            group.appendChild(gl);
            group.setAttribute('aria-labelledby', gl.id);
          }
          groupName = gname;
          optsEl.appendChild(group);
        }
        var opt = document.createElement('div');
        opt.className = 'opt';
        opt.id = 'st-lo-' + i;
        opt.setAttribute('role', 'option');
        opt.setAttribute('data-i', String(i));
        opt.setAttribute('data-code', row.item.code);
        var isSel = row.item.code === chosen;
        opt.setAttribute('aria-selected', isSel ? 'true' : 'false');
        if (isSel && active === -1) active = i;
        var ck = document.createElement('span');
        ck.className = 'ck';
        ck.setAttribute('aria-hidden', 'true');
        ck.textContent = '✓';
        var nm = document.createElement('span');
        nm.className = 'nm';
        nm.textContent = row.item.ui;
        opt.appendChild(ck);
        opt.appendChild(nm);
        if (row.item.endo && row.item.endo.toLowerCase() !== row.item.ui.toLowerCase()) {
          var en = document.createElement('span');
          en.className = 'en';
          en.dir = 'auto';
          en.lang = row.item.code;
          en.textContent = row.item.endo;
          opt.appendChild(en);
        }
        group.appendChild(opt);
      }
      if (!menuRows.length) {
        var none = document.createElement('div');
        none.className = 'none';
        none.setAttribute('role', 'presentation');
        none.textContent = T('webNoMatch');
        optsEl.appendChild(none);
      }
      // With a query the first match is highlighted, without one - the current choice.
      highlight(searchEl.value.trim() || active === -1 ? (menuRows.length ? 0 : -1) : active, true);
    }

    function highlight(i, scroll) {
      var prev = menuActive >= 0 ? optsEl.querySelector('#st-lo-' + menuActive) : null;
      if (prev) prev.removeAttribute('data-active');
      menuActive = i;
      var el = i >= 0 ? optsEl.querySelector('#st-lo-' + i) : null;
      if (!el) { searchEl.removeAttribute('aria-activedescendant'); return; }
      el.setAttribute('data-active', '1');
      searchEl.setAttribute('aria-activedescendant', el.id);
      // Scrolling by hand: scrollIntoView could move the page too.
      if (scroll) {
        var top = el.offsetTop - optsEl.offsetTop;
        if (top < optsEl.scrollTop) optsEl.scrollTop = top;
        else if (top + el.offsetHeight > optsEl.scrollTop + optsEl.clientHeight) {
          optsEl.scrollTop = top + el.offsetHeight - optsEl.clientHeight;
        }
      }
    }

    function onMenuKey(e) {
      if (!menuFor) return;
      // Typing through an IME (Japanese, Chinese, Korean): Enter confirms
      // the composition, it does not pick a language; arrows browse the IME candidates.
      if (imeKey(e)) return;
      var n = menuRows.length;
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        if (!n) return;
        var step = e.key === 'ArrowDown' ? 1 : -1;
        highlight(menuActive < 0 ? (step > 0 ? 0 : n - 1) : (menuActive + step + n) % n, true);
      } else if (e.key === 'Home' || e.key === 'End') {
        if (!n || searchEl.value) return;      // in a field with text - the normal caret
        e.preventDefault();
        highlight(e.key === 'Home' ? 0 : n - 1, true);
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (menuActive >= 0) pickRow(menuActive);
      } else if (e.key === 'Tab') {
        // Tab leaves the list and closes it: forward - to the next button of the
        // card, backward - to the list button.
        e.preventDefault();
        var btn = menuButton();
        var back = e.shiftKey;
        closeMenu(true);
        if (!back) {
          // The next visible one: "Download" may be hidden.
          var all = card.querySelectorAll('button');
          var after = false;
          for (var k = 0; k < all.length; k++) {
            if (all[k] === btn) { after = true; continue; }
            if (after && all[k].getClientRects().length) {
              try { all[k].focus({ preventScroll: true }); } catch (err) { /* noop */ }
              break;
            }
          }
        }
      }
    }

    function pickRow(i) {
      var row = menuRows[i];
      if (!row || !current) return;
      var kind = menuFor;
      closeMenu(true);
      if (kind === 'src') pickSource(row.item.code);
      else pickTarget(row.item.code);
    }

    // The target language from the card - for all sites, but not for subtitles.
    function pickTarget(code) {
      if (!webKnownLang(code, TARGET_LANGUAGES)) return;
      pushRecent('dst', code);
      rememberTarget(code);
      current.tgt = code;
      current.tgtPicked = true;
      paintVoice();
      translateNow(true);
    }

    // A source language picked by hand - only for this site. "Detect"
    // forgets it and brings back the guess with the detector.
    function pickSource(code) {
      if (code === 'auto') {
        rememberSource(null);
        current.srcMode = 'auto';
        current.lang = current.detected || pageLang(current.text);
        translateNow(true);
        if (!current.detected) detectSource(current);
        return;
      }
      if (!webKnownLang(code, TARGET_LANGUAGES)) return;
      pushRecent('src', code);
      rememberSource(code);
      current.srcMode = 'manual';
      current.lang = code;
      translateNow(true);
    }

    function save() {
      if (!current) return false;
      var entry = current;
      var type = entry.isWord ? 'word' : 'phrase';
      var sentence = entry.sentence && entry.sentence.toLowerCase() !== entry.text.toLowerCase() ? entry.sentence : '';
      var url = '';
      try { url = String(location.href || '').slice(0, 500); } catch (e) { url = ''; }
      var added = vocabulary.add({
        word: entry.text,
        type: type,
        translation: entry.translation || '',
        sentence: sentence,
        sentenceTranslation: '',
        source: location.host,
        url: url,
        date: new Date().toISOString().slice(0, 10)
      });
      if (added) bumpAdded();
      noteEl.textContent = added ? TN('totalCount', vocabulary.count()) : T('already');
      saveBtn.disabled = true;
      saveBtn.textContent = T('webSaved');
      for (var i = 0; i < controllers.length; i++) {
        controllers[i].syncPanel();
        controllers[i].refreshWordMarks();
      }
      if (!added) return true;
      // The translation and the sentence translation are added when they arrive - as for a subtitle word.
      if (!entry.translation) {
        // Fetch the translation with the same pair the card showed.
        var fill = entry.isWord ? translator.translate(entry.text, entry.lang, false, entry.tgt)
          : translator.translatePhrase(entry.text, entry.lang, true, entry.tgt);
        fill.then(function (out) { vocabulary.fill(entry.text, type, { translation: out || '' }); }, function () { /* without a translation */ });
      }
      if (sentence) {
        translator.translatePhrase(sentence, entry.lang, false, entry.tgt).then(function (out) {
          vocabulary.fill(entry.text, type, { sentenceTranslation: out || '' });
        }, function () { /* the entry is already saved */ });
      }
      return true;
    }

    // The selection is changed with mouse and keyboard; look at it after release,
    // not on every selectionchange - those come by the dozen during one drag.
    function scheduleCheck(e) {
      if (e && host && e.composedPath && e.composedPath()[0] && host.contains(e.composedPath()[0])) return;
      if (checkTimer) clearTimeout(checkTimer);
      checkTimer = setTimeout(function () {
        checkTimer = null;
        if (isOpen()) return;
        var sel = readSelection();
        // The end of a long selection is outside the window ("select all") - no icon.
        if (sel && sel.tooLong && (sel.rect.bottom < 0 || sel.rect.top > window.innerHeight)) sel = null;
        if (sel) showBubble(sel); else hideBubble();
      }, 10);
    }

    function onMouseDown(e) {
      if (host && e.composedPath && host === e.composedPath()[0]) return;
      // The list is open - a click outside closes only it, the card stays.
      if (closeMenu(false)) return;
      if (isOpen()) hide();
      else hideBubble();
    }

    function onScroll() { if (bubble && bubble.getAttribute('data-show') === '1') hideBubble(); }

    function sync() {
      var want = active();
      if (want === listening) { if (host) relabel(); return; }
      listening = want;
      var method = want ? 'addEventListener' : 'removeEventListener';
      document[method]('mouseup', scheduleCheck, true);
      document[method]('keyup', scheduleCheck, true);
      document[method]('mousedown', onMouseDown, true);
      window[method]('scroll', onScroll, true);
      var synth = window.speechSynthesis;
      if (synth && typeof synth[method] === 'function') synth[method]('voiceschanged', onVoices);
      if (!want) hide();
    }

    return {
      sync: sync,
      active: active,
      isOpen: isOpen,
      hide: hide,
      // The "on site" key: a tooltip is open - save; something is selected - translate.
      // false - the key is not ours (nothing to translate), the video handles it.
      hotkey: function () {
        if (!active()) return false;
        var sel = readSelection();
        if (isOpen() && current && (!sel || sel.text === current.text)) return save();
        if (!sel) return false;
        open(sel);
        return true;
      },
      save: save,
      // Esc with an open list closes only the list and returns focus to the button.
      escape: function () { return closeMenu(true); },
      menuOpen: function () { return !!menuFor; },
      // Focus is in the list search: keys are typing, not extension commands.
      typing: function () { return !!menuFor && !!shadow && shadow.activeElement === searchEl; },
      _state: function () { return { open: isOpen(), bubble: !!bubble && bubble.getAttribute('data-show') === '1', current: current, menu: menuFor }; },
      _shadowForTest: function () { return root; }
    };
  })();

  // Keys are no longer pinned to Alt+letter: the action is looked up in the user's
  // key map (keymap.js). By default it is the same as before - Alt+S, R, A, Z, E, D.
  // A key eaten by the IME: while composing, Esc cancels the composition and does not
  // close the list or the card. keyCode 229 is how Chrome on Windows marks
  // composition keys that do not have isComposing set yet.
  function imeKey(e) {
    return !!e && (e.isComposing === true || e.keyCode === 229);
  }

  /* ======================= 8. ad skip in YouTube videos (1.18) ======================= */

  // Two kinds of ads. YouTube's own (an insert before and in the middle of a video, "skip in
  // 5 seconds") is shown in the same <video> as the video: it is visible from the
  // player state. Ads read by the creator themselves (a service, a site, their own
  // merch) are visible only from SponsorBlock viewer markup: time segments of
  // the video. We block no network and ask for no permissions; since 1.20, with skipping on,
  // ad blocks outside the video are hidden too (AD_BLOCKS below, CSS only).
  // Skipping itself follows the switch in the popup (settings.adSkip); the key
  // (Alt+Q by default) works without it.

  // youtube.com and its subdomains (www, m): watch pages and embeds.
  function adYouTubeHost(host) {
    var h = String(host || '').toLowerCase();
    return h === 'youtube.com' || /\.youtube\.com$/.test(h);
  }

  // Video id: /watch?v=ID or /embed/ID. Not Shorts: they have their own player, and
  // creator ads are almost never marked in them.
  function adVideoIdOf(href) {
    var u;
    try { u = new URL(String(href || '')); } catch (e) { return null; }
    if (!adYouTubeHost(u.hostname)) return null;
    var id = null;
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else {
      var m = /^\/embed\/([^\/?#]+)/.exec(u.pathname);
      if (m) id = m[1];
    }
    return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  }

  // timeupdate comes about 4 times a second: jump when less than AD_LEAD is left
  // before the segment start - otherwise the first quarter second of the ad
  // would be heard. Near the very end (AD_TAIL) there is no point jumping any more.
  var AD_LEAD = 0.3;
  var AD_TAIL = 0.5;

  // The segment under time t: an index or -1. done - which ones were already skipped:
  // a skipped segment is not skipped again by itself, a manual seek into
  // it stays manual.
  function adSegmentAt(segs, t, done) {
    for (var i = 0; i < (segs || []).length; i++) {
      if (done && done[i]) continue;
      if (t >= segs[i].start - AD_LEAD && t < segs[i].end - AD_TAIL) return i;
    }
    return -1;
  }

  // Overlapping segments are one jump. On a real video, sponsor
  // 3637.89-3683.88 and selfpromo 3637.95-3687.69 were marked by different viewers:
  // one by one there would be two jumps in a row and two notes. Like getLatestEndTimeIndex
  // in SponsorBlock: the skip end grows while the next segment starts
  // inside the one being skipped (or right next to it, within AD_LEAD) and ends
  // later. skip(j) - do not take segment j into the chain (it was brought back by hand).
  // { end, idx }: where to jump and which segments this jump passes (including
  // nested ones).
  function adSkipChain(segs, i, skip) {
    var from = segs[i].start;
    var end = segs[i].end;
    var grew = true;
    while (grew) {
      grew = false;
      for (var j = 0; j < segs.length; j++) {
        if (skip && skip(j)) continue;
        if (segs[j].start >= from && segs[j].start - AD_LEAD <= end && segs[j].end > end) {
          end = segs[j].end;
          grew = true;
        }
      }
    }
    var idx = [];
    for (var k = 0; k < segs.length; k++) {
      if (k === i || (!(skip && skip(k)) && segs[k].start >= from && segs[k].end <= end)) idx.push(k);
    }
    return { end: end, idx: idx };
  }

  // When to ask SponsorBlock about the video again. Segments appear while the video
  // is being watched: a fresh video is marked in its first hours (on one video a segment at
  // 2:50 arrived 45 minutes after the video was opened). Before
  // 1.20 an answer - both empty and failed - lived until the page was reloaded.
  // rec - { ok, at, fails }: ok - the server answered (empty is an answer too), at -
  // when, fails - failures in a row. The answer is refreshed every AD_SB_FRESH_MS and only
  // while the video plays (pause and a background tab do not touch the network).
  // A failure is retried by AD_SB_RETRY_MS; after the last step - also every
  // 5 minutes and only while the video plays.
  var AD_SB_FRESH_MS = 5 * 60 * 1000;
  var AD_SB_RETRY_MS = [10000, 30000, 60000, 120000, 300000];

  function adSbDue(rec, now, playing) {
    if (!rec) return true;
    if (rec.ok) return !!playing && now - rec.at >= AD_SB_FRESH_MS;
    var n = Math.min(Math.max(rec.fails, 1), AD_SB_RETRY_MS.length) - 1;
    return now - rec.at >= AD_SB_RETRY_MS[n] && (!!playing || rec.fails < AD_SB_RETRY_MS.length);
  }

  // 1.20: the segments we skip are visible on the progress bar - soft yellow
  // strips over the red one (a user request). Overlapping ones merge into one:
  // two translucent strips on top of each other would give a dark joint. The end is no
  // further than the duration. [{ left, width, start, end, cats }]: left and width - in
  // percent of the video length, start and end - seconds of the merged strip, cats - its
  // categories in start order, without repeats (the hover label, adBarLabel).
  // The strip count (ranges.length) is a ready counter if someone asks to show it
  // next to the time; it is not shown anywhere now.
  function adBarRanges(segs, duration) {
    var out = [];
    if (!(duration > 0) || !isFinite(duration)) return out;
    var list = (segs || []).slice().sort(function (a, b) { return a.start - b.start; });
    var cur = null;
    for (var i = 0; i < list.length; i++) {
      var s = Math.max(0, list[i].start);
      var e = Math.min(duration, list[i].end);
      if (!(e > s)) continue;
      var cat = list[i].category || 'sponsor';
      if (cur && s <= cur.e) {
        cur.e = Math.max(cur.e, e);
        if (cur.cats.indexOf(cat) === -1) cur.cats.push(cat);
        continue;
      }
      cur = { s: s, e: e, cats: [cat] };
      out.push(cur);
    }
    return out.map(function (r) {
      return { left: r.s / duration * 100, width: (r.e - r.s) / duration * 100, start: r.s, end: r.e, cats: r.cats };
    });
  }

  // Index of the strip under time t (seconds) or -1.
  function adBarAt(ranges, t) {
    for (var i = 0; i < (ranges || []).length; i++) {
      if (t >= ranges[i].start && t <= ranges[i].end) return i;
    }
    return -1;
  }

  // Strip length in words of the UI language: "22 s", "2 min 7 s", "22 sec",
  // "2分钟7秒". Units come from Intl (Chrome 138+ knows them in all 16 languages), there are no own
  // unit strings. Seconds are rounded; an hour and more is also in minutes.
  function adSpanText(sec, lang) {
    var n = Math.max(1, Math.round(sec));
    function unit(u, v) {
      return new Intl.NumberFormat(lang, { style: 'unit', unit: u, unitDisplay: 'short' }).format(v);
    }
    if (n < 60) return unit('second', n);
    var parts = [unit('minute', Math.floor(n / 60))];
    if (n % 60) parts.push(unit('second', n % 60));
    try {
      return new Intl.ListFormat(lang, { type: 'unit', style: 'narrow' }).format(parts);
    } catch (e) {
      return parts.join(' ');
    }
  }

  // A line in the YouTube tooltip above the bar: the strip categories joined by " + " and its
  // length - "Sponsor · 22 s", "Sponsor + Self-promotion · 50 s".
  // names - { category: name in the UI language }.
  function adBarLabel(range, names, lang) {
    var cats = (range.cats || []).map(function (c) { return names[c] || c; });
    return cats.join(' + ') + ' · ' + adSpanText(range.end - range.start, lang);
  }

  // The speed set during a YouTube ad: 16 is Chrome's ceiling.
  var AD_RATE = 16;
  // Seeking "to the end of the ad" is dangerous if the ad sign lingered while
  // the <video> already holds the video itself: we would skip the whole video. So seeking to the end happens
  // once per ad source and only if it looks like an ad:
  // shorter than AD_SEEK_MAX seconds and first seen at the very start (an ad
  // starts at zero, a video after a mid-roll insert does not). The rest is done by
  // muting, speed 16 and the "Skip" button.
  var AD_SEEK_MAX = 180;
  var AD_SEEK_FROM = 5;
  // An ad stitched into the video stream (the same source from zero) before a video
  // shorter than 3 minutes looks the same as a short YouTube ad: seeking "to
  // the end of the ad" would carry the user to the end of the video. So seek to the end
  // only if the player shows the remaining ad time and it matches the remaining time of
  // the source (within AD_LEFT_SLACK seconds): then the source is the
  // ad. A source longer than the remaining ad time means the video follows it in the same stream:
  // no seeking and no speed-up (16x in the quarter second between polls
  // would run into its start), only mute and "Skip".
  var AD_LEFT_SLACK = 2;
  // Where the player writes the remaining ad time. Only the "m:ss" form ("0:15", "1:05",
  // "-0:15", "1:02:03") in any surrounding text: a bare number in a preview is the
  // countdown to the "Skip" button, not the remaining ad time.
  // For stitched (DAI) ads in the current player the remaining time is another element: the class
  // ytp-ad-duration-remaining--clean-player without ytp-ad-duration-remaining
  // (player 11a45ffb). Its remaining time is that of the ad itself, not of the stream.
  var AD_LEFT_MARKS = '.ytp-ad-duration-remaining, .ytp-ad-preview-container, ' +
    '.ytp-ad-duration-remaining--clean-player';
  // The player hides the remaining time of a stitched ad together with its bar: while the mouse
  // is still, the player has the ytp-autohide class, and the player's CSS
  // (.ytp-autohide .ytp-ad-duration-remaining-autohide) gives the element
  // display: none while its text keeps going. Such a remaining time is read. The element's own
  // hiding is different - display: none right in style (on it or an ancestor
  // inside the player): that means "no remaining time", not read.
  var AD_LEFT_AUTOHIDE = 'ytp-ad-duration-remaining-autohide';
  var AD_PLAYER_AUTOHIDE = 'ytp-autohide';

  // Remaining ad time in seconds from the player text; not parsed - null.
  function adLeftSeconds(text) {
    var m = /(?:^|[^\d:])[-−]?(\d{1,2}(?::\d{2}){1,2})(?![\d:])/.exec(String(text || ''));
    if (!m) return null;
    var parts = m[1].split(':');
    var sec = 0;
    for (var i = 0; i < parts.length; i++) {
      var n = parseInt(parts[i], 10);
      if (i > 0 && n > 59) return null;
      sec = sec * 60 + n;
    }
    return sec;
  }

  // The remaining-time element (el) inside the player (p) is hidden only by the
  // player bar autohide (see AD_LEFT_AUTOHIDE). Pure function: needs only classList,
  // style and parentElement.
  function adLeftAutohidden(el, p) {
    if (!el || !p || !el.classList.contains(AD_LEFT_AUTOHIDE) || !p.classList.contains(AD_PLAYER_AUTOHIDE)) return false;
    var n = el;
    for (; n && n !== p; n = n.parentElement) {
      if (n.style && n.style.display === 'none') return false;
    }
    return n === p;
  }
  // A source (currentSrc) that played this many seconds without a single visible
  // ad element is the video itself. It is never muted, sped up or
  // seeked, even if an ad (stitched into the stream) is shown over it later:
  // then only a visible "Skip" is pressed. A false "not an ad" is tolerable -
  // the ad just plays as usual; a false "ad" on the video itself is not.
  var AD_MAIN_AFTER = 2;
  // A key under one player class: wait this long for ad elements.
  var AD_ARM_MS = 8000;
  // YouTube renamed its "Skip" buttons more than once - take all known ones.
  var AD_SKIP_BUTTONS = '.ytp-skip-ad-button, .ytp-ad-skip-button, .ytp-ad-skip-button-modern, ' +
    '.ytp-ad-skip-button-slot button, .ytp-ad-skip-button-container button, button[id^="skip-button"]';
  // Ad signs inside the player's ad module. A banner over a playing video
  // (.ytp-ad-overlay-container) is left out on purpose: it is not an ad instead of
  // the video, and sound and speed must not be touched because of it.
  var AD_MARKS = '.ytp-ad-player-overlay, .ytp-ad-player-overlay-layout, .ytp-ad-preview-container, ' +
    '.ytp-ad-duration-remaining, .ytp-ad-simple-ad-badge, .ytp-ad-badge';

  // The "Undo" button in the player note is our own, not .mini from the ⚙ panel: on one
  // line with the text, without a border, in the toast text color. The accent is not used:
  // a light accent on the white glass of the light theme does not read. Padding and radius
  // in em - it grows with the toast. Vertical padding and the rim are cancelled by
  // a negative margin: the note is no taller with the button than without it. The hit area is
  // an invisible 32px-tall ::before over the button, it does not touch the layout.
  var NOTE_STYLE = [
    '.toast[data-undo="1"][data-show="1"] { pointer-events: auto; }',
    '.toast:not([data-show="1"]) .undo { visibility: hidden; }',
    '.undo { position: relative; display: inline-block; vertical-align: baseline;',
    '  margin: calc(-0.2em - 1px) 0 calc(-0.2em - 1px) 0.6em; padding: 0.2em 0.75em;',
    '  border: 1px solid transparent; border-radius: 1em;',
    '  color: inherit; font: inherit; font-weight: 600; line-height: inherit;',
    '  background: light-dark(rgba(0,0,0,0.07), rgba(255,255,255,0.14));',
    '  cursor: pointer; transition: background-color 90ms linear; }',
    '.undo::before { content: ""; position: absolute; left: 0; right: 0; top: 50%;',
    '  height: 32px; min-width: 32px; transform: translateY(-50%); }',
    '.undo:hover { background: light-dark(rgba(0,0,0,0.14), rgba(255,255,255,0.26)); }',
    '.undo:active { background: light-dark(rgba(0,0,0,0.18), rgba(255,255,255,0.32)); }',
    '.undo:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }',
    // Windows high contrast: system button colors and a visible rim.
    '@media (forced-colors: active) {',
    '  .undo { color: ButtonText; background: ButtonFace; border-color: ButtonText; }',
    '  .undo:focus-visible { outline-color: Highlight; }',
    '}'
  ].join('\n');

  /* ======================= 7b. page translation ======================= */

  // 1.20: right-click an English page and choose to translate it (a user request).
  // Bilingual: the original stays under each paragraph, the translation sits as a quiet
  // twin under it - that is how a language is learned; Chrome already has plain
  // page translation. Started from a context menu item
  // (background.js sends page-translate here), only in the tab's main document.
  //
  // Rules:
  // - the page text never changes: only our own <subtitle-translator-bi>
  //   elements are inserted, and undo removes exactly them (and the observers). Our
  //   state lives in WeakMap/WeakSet, not even attributes are put on foreign nodes;
  // - only Chrome's on-device translator (translator.translate - frame, then
  //   worker), never DeepL, even with a key: a page is thousands of phrases (quota), and
  //   its text must not leave the device;
  // - the target language is the same as for subtitles (settings.targetLanguage); the block
  //   language - script, detector (if sure), special letters, page lang;
  // - order - as people read: IntersectionObserver, 3 requests at a time, a cache by text;
  // - cap: 3000 blocks or 300 000 characters, a long block is cut at sentence ends.
  var PAGE_BLOCK_TAGS = { P: 1, LI: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, BLOCKQUOTE: 1, TD: 1, TH: 1,
    DD: 1, DT: 1, FIGCAPTION: 1, SUMMARY: 1 };
  // Containers that are taken only if they have their own text (not in child blocks).
  var PAGE_BOX_TAGS = { DIV: 1, SECTION: 1, ARTICLE: 1 };
  // The translation goes inside, not after: a sibling element in a list, a table, a definition
  // list and <details> would break their markup.
  // 1.20: for these blocks the translation is the last child of the block itself.
  var PAGE_INSIDE_TAGS = { P: 1, LI: 1, H1: 1, H2: 1, H3: 1, H4: 1, H5: 1, H6: 1, BLOCKQUOTE: 1,
    TD: 1, TH: 1, DT: 1, DD: 1, FIGCAPTION: 1, SUMMARY: 1 };
  // Subtrees that are not translated at all.
  var PAGE_SKIP_TAGS = { NAV: 1, BUTTON: 1, CODE: 1, PRE: 1, KBD: 1, SAMP: 1, SCRIPT: 1, STYLE: 1, NOSCRIPT: 1,
    TEXTAREA: 1, INPUT: 1, SELECT: 1, OPTION: 1, SVG: 1, MATH: 1, TEMPLATE: 1, IFRAME: 1, OBJECT: 1, CANVAS: 1,
    VIDEO: 1, AUDIO: 1, HEAD: 1 };
  // Inside a paragraph these do not get in the text's way: inline code and keys are part of the phrase.
  var PAGE_INLINE_KEEP = { CODE: 1, KBD: 1, SAMP: 1 };
  // Inline elements: the text in them is the container's "own" text.
  var PAGE_INLINE_TAGS = { A: 1, SPAN: 1, B: 1, STRONG: 1, I: 1, EM: 1, U: 1, S: 1, SMALL: 1, MARK: 1, SUB: 1, SUP: 1,
    ABBR: 1, CITE: 1, Q: 1, TIME: 1, LABEL: 1, BR: 1, DEL: 1, INS: 1, BDI: 1, BDO: 1, DFN: 1, VAR: 1, FONT: 1,
    CODE: 1, KBD: 1, SAMP: 1, WBR: 1, DATA: 1, IMG: 1 };
  var PAGE_TAG = 'subtitle-translator-bi';
  var PAGE_LIMITS = { blocks: 3000, chars: 300000, chunk: 500, parallel: 3, scanBatch: 4000, mutationMs: 700,
    mutationCap: 400, detectMs: 1500 };

  var pageTranslate = (function () {
    var on = false;
    var gen = 0;                 // session number: answers of a previous session are dropped after undo
    var inserted = [];           // our own elements - exactly what undo removes
    var known = new WeakSet();   // blocks already taken into work (or dropped)
    var twins = new WeakMap();   // block -> its translation
    var io = null;
    var mo = null;
    var moTimer = null;
    var pendingRoots = [];
    var queue = [];
    var running = 0;
    var cache = new Map();       // language|text -> translation
    var count = 0;
    var chars = 0;
    var limited = false;
    var translatedCount = 0;
    var skippedSame = 0;
    var fails = 0;               // refusals in a row without a single translation
    var saidNothing = false;
    var pageSrc = null;          // page language from a sample (detector), if sure
    var tgt = null;
    var stopError = null;        // a translator refusal after which we do not go on
    var packFailed = null;       // download by the button: not pressed, running or succeeded (false), refused (true)
    var noteHost = null;
    var noteText = null;
    var noteBtn = null;
    var noteTimer = null;
    var stateListeners = [];

    function ours(el) {
      return !!el && el.nodeType === 1 && /^SUBTITLE-TRANSLATOR/.test(el.tagName);
    }

    function skipped(el) {
      if (!el || el.nodeType !== 1) return true;
      var tag = el.tagName.toUpperCase();
      if (PAGE_SKIP_TAGS[tag] || ours(el)) return true;
      if (el.isContentEditable) return true;
      var tr = el.getAttribute('translate');
      if (tr && tr.toLowerCase() === 'no') return true;
      if (el.classList && el.classList.contains('notranslate')) return true;
      return false;
    }

    function hasLetters(text) {
      return /[^\s\d\u0000-@[-`{-¿ -⯿　-〿]{2}/.test(text);
    }

    // Block text without nested candidate blocks (they are translated by themselves) and without
    // skipped subtrees. Inline code and keys inside a phrase are kept.
    function blockText(el) {
      // A block made of code only (<p><code>...</code></p>) is code, not a phrase.
      var plain = collectText(el, false);
      return hasLetters(plain) ? collectText(el, true) : '';
    }

    function collectText(el, keepCode) {
      var out = [];
      function walk(node, depth) {
        for (var c = node.firstChild; c; c = c.nextSibling) {
          if (c.nodeType === 3) { out.push(c.data); continue; }
          if (c.nodeType !== 1) continue;
          var tag = c.tagName.toUpperCase();
          if (tag === 'BR') { out.push(' '); continue; }
          if (ours(c)) continue;
          if (PAGE_INLINE_KEEP[tag]) {
            if (keepCode) out.push(c.textContent);
            continue;
          }
          if (skipped(c)) continue;
          if (candidate(c)) continue;
          if (depth < 12) walk(c, depth + 1);
        }
      }
      walk(el, 0);
      return out.join('').replace(/\s+/g, ' ').trim();
    }

    // The container's own text: text nodes and inline elements directly in it.
    function ownText(el) {
      for (var c = el.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3 && /\S/.test(c.data) && hasLetters(c.data)) return true;
        if (c.nodeType === 1 && PAGE_INLINE_TAGS[c.tagName.toUpperCase()] && !skipped(c) &&
            hasLetters(c.textContent || '')) return true;
      }
      return false;
    }

    function candidate(el) {
      var tag = el.tagName.toUpperCase();
      if (PAGE_BLOCK_TAGS[tag]) return true;
      return !!PAGE_BOX_TAGS[tag] && ownText(el);
    }

    function visible(el) {
      if (!el.getClientRects().length) return false;
      var cs = getComputedStyle(el);
      return cs.visibility !== 'hidden' && cs.visibility !== 'collapse';
    }

    // Candidates in the root subtree (root included) in document order. Skips
    // cut off a whole subtree: nav, code, our own, translate="no" and so on.
    function collect(root, out, cap) {
      var stack = [root];
      while (stack.length && out.length < cap) {
        var el = stack.pop();
        if (!el || el.nodeType !== 1 || skipped(el)) continue;
        if (candidate(el) && !known.has(el)) out.push(el);
        for (var c = el.lastElementChild; c; c = c.previousElementSibling) stack.push(c);
      }
      return out;
    }

    function inSkipped(el) {
      for (var n = el.parentElement; n && n !== document.documentElement; n = n.parentElement) {
        if (skipped(n)) return true;
      }
      return false;
    }

    function addBlocks(list) {
      for (var i = 0; i < list.length; i++) {
        var el = list[i];
        if (known.has(el)) continue;
        known.add(el);
        if (!el.isConnected || inSkipped(el) || !visible(el)) continue;
        var text = blockText(el);
        if (text.length < 2 || !hasLetters(text)) continue;
        if (count >= PAGE_LIMITS.blocks || chars + text.length > PAGE_LIMITS.chars) {
          if (!limited) { limited = true; notice(T('pageLimit'), null, 8000); }
          return;
        }
        count++;
        chars += text.length;
        io.observe(el);
      }
    }

    function scan(root) {
      var list = collect(root, [], PAGE_LIMITS.scanBatch);
      addBlocks(list);
    }

    // Block language. An unambiguous script decides; for Latin - the detector,
    // if sure and its answer does not contradict the script, otherwise special letters, then the page
    // language (detector sample or lang), then English.
    function htmlLang() {
      var l = document.documentElement.getAttribute('lang') || '';
      return translator.normLang(l);
    }

    function guess(text) {
      return webGuessLang(text, htmlLang(), pageSrc, 'en');
    }

    // The block is already in the target language. For zh-Hant only a page that calls itself
    // Simplified is translated; a bare zh does not tell the script - leave it alone, as before.
    function already(src) {
      if (src !== translator.normLang(tgt)) return false;
      return !(isHant(tgt) && /^zh[-_](?:hans|cn|sg)(?:[-_]|$)/i.test(document.documentElement.getAttribute('lang') || ''));
    }

    function detectLang(text) {
      var byScript = guessScriptLanguage(text);
      if (byScript) return Promise.resolve(guess(text));
      if (text.length < CONFIG.detectMinChars) return Promise.resolve(guess(text));
      var job;
      try { job = langDetector.detect(text.slice(0, 600), false); } catch (e) { return Promise.resolve(guess(text)); }
      // The detector is awaited briefly: without a downloaded model the worker downloads it for minutes
      // (that is intended for subtitles), and a page block must not wait - then
      // the language is decided by script, special letters and the page lang.
      var late = new Promise(function (resolve) { setTimeout(function () { resolve(null); }, PAGE_LIMITS.detectMs); });
      return Promise.race([job, late]).then(function (list) {
        var lang = confidentLanguage(list);
        if (lang && langFitsText(lang, text)) return lang;
        return guess(text);
      }, function () { return guess(text); });
    }

    // A long block goes in pieces of up to 500 characters at sentence ends (the translator has a cap
    // per call, and the middle of a sentence translates badly).
    function chunks(text) {
      if (text.length <= PAGE_LIMITS.chunk) return [text];
      var parts = text.match(/[^.!?。！？…]+(?:[.!?。！？…]+["'»”’)\]]*\s*|$)/g) || [text];
      var out = [];
      var cur = '';
      for (var i = 0; i < parts.length; i++) {
        var p = parts[i];
        while (p.length > PAGE_LIMITS.chunk) {
          // A sentence longer than a piece: cut at the last space.
          var cut = p.lastIndexOf(' ', PAGE_LIMITS.chunk);
          if (cut < PAGE_LIMITS.chunk / 2) cut = PAGE_LIMITS.chunk;
          if (cur) { out.push(cur.trim()); cur = ''; }
          out.push(p.slice(0, cut).trim());
          p = p.slice(cut);
        }
        if ((cur + p).length > PAGE_LIMITS.chunk && cur) { out.push(cur.trim()); cur = ''; }
        cur += p;
      }
      if (cur.trim()) out.push(cur.trim());
      return out;
    }

    function translateText(text, src) {
      var key = src + '|' + tgt + '|' + text;
      if (cache.has(key)) return Promise.resolve(cache.get(key));
      var parts = chunks(text);
      var outs = [];
      var i = 0;
      function next() {
        if (i >= parts.length) return Promise.resolve(outs.join(' '));
        var part = parts[i++];
        // No download: no pack - error needs-gesture, and the note offers
        // "Download" (the same path as the card on sites: download on a gesture).
        // The menu command by itself does not start a download of many minutes.
        return translator.translate(part, src, false, tgt).then(function (out) {
          outs.push(String(out || ''));
          return next();
        });
      }
      return next().then(function (out) {
        if (cache.size > 4000) cache.delete(cache.keys().next().value);
        cache.set(key, out);
        return out;
      });
    }

    // The translation is a quiet twin of the original. 1.20: for paragraphs, list items,
    // headings, quotes, cells and captions - the last child of the block itself, not
    // after it: that way it takes the site's font and color, and the spacing to the next block
    // stays the site's own. The left line and the muted color are computed from currentColor -
    // they adapt to light and dark sites by themselves. For other blocks (div and the like with
    // their own text) - the earlier rule: inside only if the parent is flex/grid (otherwise
    // a new column), otherwise after the block with a copy of the font and the bottom margin moved over.
    function placeTwin(el) {
      if (!el.isConnected || twins.has(el)) return null;
      var twin = document.createElement(PAGE_TAG);
      twin.setAttribute('translate', 'no');
      twin.setAttribute('lang', tgt);
      twin.dir = 'auto';
      var tag = el.tagName.toUpperCase();
      var parent = el.parentElement;
      var pcs = parent ? getComputedStyle(parent).display : '';
      var inside = !!PAGE_INSIDE_TAGS[tag] || !parent || /flex|grid|table|contents|ruby/.test(pcs);
      var st = twin.style;
      st.setProperty('display', 'block', 'important');
      st.setProperty('box-sizing', 'border-box');
      st.setProperty('padding', '0');
      st.setProperty('border', '0');
      st.setProperty('background', 'none');
      st.setProperty('max-width', '100%');
      st.setProperty('overflow-wrap', 'anywhere');
      st.setProperty('pointer-events', 'auto');
      st.setProperty('user-select', 'text');
      st.setProperty('position', 'static');
      st.setProperty('float', 'none');
      st.setProperty('opacity', '1');
      st.setProperty('padding-inline-start', '.75em');
      st.setProperty('border-inline-start', '2px solid color-mix(in oklab, #ffd140 70%, currentColor)');
      if (inside) {
        var head = /^H[1-6]$/.test(tag);
        st.setProperty('margin', '.35em 0 0');
        st.setProperty('font-size', head ? '.7em' : '.94em');
        st.setProperty('line-height', '1.5');
        st.setProperty('font-weight', head ? '500' : '400');
        st.setProperty('font-style', 'normal');
        st.setProperty('text-align', 'start');
        el.appendChild(twin);
      } else {
        var cs = getComputedStyle(el);
        st.setProperty('font-family', cs.fontFamily);
        st.setProperty('font-size', cs.fontSize);
        st.setProperty('font-weight', cs.fontWeight);
        st.setProperty('font-style', cs.fontStyle);
        st.setProperty('line-height', cs.lineHeight);
        st.setProperty('letter-spacing', cs.letterSpacing);
        st.setProperty('text-align', cs.textAlign);
        st.setProperty('text-transform', cs.textTransform);
        var below = parseFloat(cs.marginBottom) || 0;
        var gap = Math.round(parseFloat(cs.fontSize) * 0.25) || 3;
        st.setProperty('margin', (gap - below) + 'px ' + cs.marginRight + ' ' + below + 'px ' + cs.marginLeft);
        el.parentNode.insertBefore(twin, el.nextSibling);
      }
      twins.set(el, twin);
      inserted.push(twin);
      return twin;
    }

    // While translating - "···" paler than the translation: the room for the translation is visible at once,
    // and the page does not jump when it arrives.
    function pendTwin(twin) {
      twin.textContent = '\u00b7\u00b7\u00b7';
      twin.setAttribute('data-pending', '1');
      twin.style.setProperty('color', 'color-mix(in srgb, currentColor 40%, transparent)');
      twin.style.setProperty('letter-spacing', '.2em');
    }

    function fillTwin(twin, text) {
      var wasPending = twin.hasAttribute('data-pending');
      twin.removeAttribute('data-pending');
      twin.textContent = text;
      twin.style.setProperty('color', 'color-mix(in srgb, currentColor 80%, transparent)');
      if (wasPending) twin.style.removeProperty('letter-spacing');
      var still = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (wasPending && !still && twin.animate) {
        try { twin.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 160, easing: 'ease-out' }); } catch (e) { /* no animation */ }
      }
    }

    // There will be no translation (error, same language, empty answer) - just remove the placeholder,
    // and the block is free again: after "Download" it gets translated.
    function dropTwin(el, twin) {
      if (!twin) return;
      if (twin.parentNode) twin.parentNode.removeChild(twin);
      var i = inserted.indexOf(twin);
      if (i >= 0) inserted.splice(i, 1);
      if (twins.get(el) === twin) twins.delete(el);
    }

    function insertTwin(el, text) {
      var twin = placeTwin(el);
      if (twin) fillTwin(twin, text);
    }

    function pump() {
      while (on && running < PAGE_LIMITS.parallel && queue.length && !stopError) {
        run(queue.shift());
      }
    }

    function run(el) {
      var my = gen;
      running++;
      var text = blockText(el);
      var twin = placeTwin(el);
      if (twin) pendTwin(twin);
      function done() {
        if (my !== gen) return;
        running--;
        pump();
        // Everything is in the target language - say so instead of staying silent.
        if (!running && !queue.length && !translatedCount && skippedSame && !stopError && !saidNothing) {
          saidNothing = true;
          notice(T('pageNothing'), null, 6000);
        }
      }
      detectLang(text).then(function (src) {
        if (my !== gen) return null;
        src = translator.normLang(src) || 'en';
        if (already(src)) { skippedSame++; dropTwin(el, twin); return null; }
        return translateText(text, src).then(function (out) {
          if (my !== gen || !on) return;
          fails = 0;
          if (out && out.trim() && out.trim() !== text) {
            if (twin && twin.isConnected) fillTwin(twin, out.trim());
            else { dropTwin(el, twin); insertTwin(el, out.trim()); }
            translatedCount++;
          } else dropTwin(el, twin);
        });
      }).then(done, function (err) {
        if (my !== gen) return;
        dropTwin(el, twin);
        failed(err, el);
        done();
      });
    }

    // A translator refusal. No translator or pack - do not go on: a note with
    // the reason (and a "Download" button where it helps). A failure of one block -
    // skip the block, the rest get translated.
    function failed(err, el) {
      var code = err && err.code;
      fails++;
      if (code === 'unsupported' || code === 'needs-gesture' || code === 'unavailable' || /^create-/.test(code) ||
          (fails >= 3 && !translatedCount)) {
        // The block goes back to the queue - it gets translated if the pack is downloaded. So do those that
        // were in work together with the first refusal: otherwise they were lost.
        if (el) queue.unshift(el);
        if (stopError) return;
        stopError = err;
        if (code === 'needs-gesture') notice(T('pageNeedPack'), T('webGet'), 0, download);
        else if (/^create-/.test(code)) notice(describeError(err), T('webGet'), 0, download);
        else notice(describeError(err), null, 10000);
        return;
      }
      if (el) console.warn(LOG, 'перевод блока не удался:', (err && err.message) || err);
    }

    function download() {
      var err = stopError;
      if (!err) return;
      if (packFailed === null) translator.onLate(function () { if (on && stopError && packFailed) download(); });
      packFailed = false;
      notice(T('webDownloadStart'), null, 0);
      var sample = queue[0] ? blockText(queue[0]) : '';
      var my = gen;
      var waiting = true;
      waitNote(function () { return waiting && on && my === gen; }, function (text) { notice(text, null, 0); });
      detectLang(sample).then(function (src) {
        return translator.warmUp(src, tgt);
      }).then(function (inst) {
        waiting = false;
        if (!on || my !== gen) return;
        // A retry may end the same way: show the reason next to the button, not "pack needed" again.
        if (!inst) { packFailed = true; notice(translator.state.error || T('pageNeedPack'), T('webGet'), 0, download); return; }
        stopError = null;
        hideNotice();
        pump();
      });
    }

    // The note in the window corner - its own shadow, the theme as for the card on sites.
    function notice(text, action, ms, onAction) {
      if (!noteHost) {
        noteHost = document.createElement('subtitle-translator-page');
        var sh = noteHost.attachShadow({ mode: 'closed' });
        var style = document.createElement('style');
        style.textContent = [
          ':host { all: initial; }',
          '.n { position: fixed; right: 16px; bottom: 16px; z-index: 2147483647; display: flex; gap: 10px;',
          '  align-items: center; max-width: min(420px, calc(100vw - 32px)); box-sizing: border-box;',
          '  padding: 9px 12px; border-radius: 12px; color-scheme: dark light;',
          '  font: 500 13px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;',
          '  color: light-dark(#16171a, #f6f6f7); background: light-dark(#fff, #18181b);',
          '  border: 1px solid light-dark(rgba(0,0,0,0.14), rgba(255,255,255,0.16));',
          '  box-shadow: 0 8px 24px rgba(0,0,0,0.25); }',
          '.n[data-theme="light"] { color-scheme: light; } .n[data-theme="dark"] { color-scheme: dark; }',
          '.n[hidden] { display: none; }',
          'button { font: inherit; font-weight: 600; cursor: pointer; border-radius: 8px; padding: 4px 10px;',
          '  color: #1a1400; background: #ffd140; border: 1px solid #ffd140; }',
          'button[hidden] { display: none; }',
          'button:focus-visible { outline: 2px solid light-dark(#8a6100, #ffd140); outline-offset: 2px; }',
          '@media (forced-colors: active) { .n { border-color: CanvasText; } button { border-color: ButtonText; } }'
        ].join('\n');
        var box = document.createElement('div');
        box.className = 'n';
        box.setAttribute('role', 'status');
        noteText = document.createElement('span');
        noteBtn = document.createElement('button');
        noteBtn.type = 'button';
        noteBtn.addEventListener('click', function (e) {
          e.preventDefault();
          var fn = noteBtn._run;
          if (fn) fn();
        });
        box.appendChild(noteText);
        box.appendChild(noteBtn);
        sh.appendChild(style);
        sh.appendChild(box);
        noteHost._box = box;
        (document.body || document.documentElement).appendChild(noteHost);
      }
      var box2 = noteHost._box;
      box2.setAttribute('data-theme', activeTheme());
      box2.hidden = false;
      noteText.textContent = text;
      noteBtn.hidden = !action;
      noteBtn.textContent = action || '';
      noteBtn._run = onAction || null;
      if (noteTimer) { clearTimeout(noteTimer); noteTimer = null; }
      if (ms) noteTimer = setTimeout(hideNotice, ms);
    }

    function hideNotice() {
      if (noteTimer) { clearTimeout(noteTimer); noteTimer = null; }
      if (noteHost && noteHost._box) noteHost._box.hidden = true;
    }

    function onIntersect(entries) {
      var seen = [];
      for (var i = 0; i < entries.length; i++) {
        if (!entries[i].isIntersecting) continue;
        seen.push(entries[i]);
        io.unobserve(entries[i].target);
      }
      // Top to bottom, as people read: a batch of intersections does not arrive in order.
      seen.sort(function (a, b) { return a.boundingClientRect.top - b.boundingClientRect.top; });
      for (var j = 0; j < seen.length; j++) queue.push(seen[j].target);
      pump();
    }

    // New blocks (feeds, "show more", SPA): in a batch every 0.7 s, no more than 400
    // roots at a time. Our own insertions are skipped.
    function onMutations(list) {
      for (var i = 0; i < list.length; i++) {
        var added = list[i].addedNodes;
        for (var j = 0; j < added.length; j++) {
          var n = added[j];
          if (n.nodeType !== 1 || ours(n)) continue;
          if (pendingRoots.length < PAGE_LIMITS.mutationCap) pendingRoots.push(n);
        }
      }
      if (pendingRoots.length && !moTimer) moTimer = setTimeout(flushMutations, PAGE_LIMITS.mutationMs);
    }


    function flushMutations() {
      moTimer = null;
      var roots = pendingRoots;
      pendingRoots = [];
      if (!on) return;
      for (var i = 0; i < roots.length && !limited; i++) {
        if (!roots[i].isConnected || inSkipped(roots[i])) continue;
        scan(roots[i]);
        // New text may have landed inside an already known container - it is a candidate itself.
        var up = roots[i].parentElement;
        while (up && !candidate(up)) up = up.parentElement;
        if (up && !known.has(up)) addBlocks([up]);
      }
    }

    function report() {
      for (var i = 0; i < stateListeners.length; i++) {
        try { stateListeners[i](on); } catch (e) { /* noop */ }
      }
    }

    function start() {
      if (on) return;
      on = true;
      gen++;
      tgt = (settings && settings.targetLanguage) || CONFIG.targetLanguage;
      limited = false;
      stopError = null;
      count = chars = translatedCount = skippedSame = fails = 0;
      saidNothing = false;
      known = new WeakSet();
      twins = new WeakMap();
      queue = [];
      running = 0;
      io = new IntersectionObserver(onIntersect, { rootMargin: '300px 0px 300px 0px' });
      mo = new MutationObserver(onMutations);
      if (document.body) {
        scan(document.body);
        mo.observe(document.body, { childList: true, subtree: true });
      }
      // The page language - from a sample of its text, once: Latin in short
      // blocks (headings, captions) would otherwise be guessed from one block.
      var sample = document.body ? String(document.body.innerText || '').slice(0, 1500) : '';
      if (sample.length >= CONFIG.detectMinChars && !guessScriptLanguage(sample)) {
        try {
          langDetector.detect(sample, false).then(function (list) {
            var lang = confidentLanguage(list);
            if (lang && langFitsText(lang, sample)) pageSrc = lang;
          }, function () { /* no detector - the page lang and letters */ });
        } catch (e) { /* noop */ }
      }
      if (!count) notice(T('pageNothing'), null, 6000);
      report();
    }

    function stop() {
      if (!on) return;
      on = false;
      gen++;
      if (io) { io.disconnect(); io = null; }
      if (mo) { mo.disconnect(); mo = null; }
      if (moTimer) { clearTimeout(moTimer); moTimer = null; }
      pendingRoots = [];
      queue = [];
      running = 0;
      for (var i = 0; i < inserted.length; i++) {
        var el = inserted[i];
        if (el.parentNode) el.parentNode.removeChild(el);
      }
      inserted = [];
      twins = new WeakMap();
      known = new WeakSet();
      hideNotice();
      if (noteHost && noteHost.parentNode) noteHost.parentNode.removeChild(noteHost);
      noteHost = null;
      pageSrc = null;
      report();
    }

    return {
      start: start,
      stop: stop,
      toggle: function () { if (on) stop(); else start(); return on; },
      isOn: function () { return on; },
      note: function (text, ms) { notice(text, null, ms); },
      onState: function (fn) { stateListeners.push(fn); },
      _state: function () {
        return { on: on, count: count, chars: chars, queue: queue.length, running: running, inserted: inserted.length,
          translated: translatedCount, same: skippedSame, limited: limited, stopped: stopError ? stopError.code : null };
      },
      _chunks: chunks,
      _limits: PAGE_LIMITS,
      _note: function () {
        if (!noteHost || !noteHost.isConnected) return null;
        return { shown: !noteHost._box.hidden, text: noteText.textContent, button: noteBtn.hidden ? null : noteBtn };
      }
    };
  })();

  // 1.20: with "Skip ads" on, youtube.com pages also hide
  // ad blocks outside the video: promoted cards in the feed and search, ads
  // in the column next to the player, the home page masthead banner, product stickers on the player.
  // CSS hiding of whole renderer containers only - not a blocker: the network is not
  // touched, no permissions are asked, YouTube's anti-blocker mechanics are not touched.
  // The selectors are taken verbatim from the lists uBlock Origin and EasyList run on,
  // none of our own:
  // - easylist/easylist_specific_hide.txt, section "! youtube";
  // - AdguardFilters BaseFilter/sections/specific.txt (ytd-display-ad-renderer).
  // Deliberately NOT taken: #player-ads (uAssets quick-fixes.txt for youtube.com
  // has the exception #@##player-ads - hiding it trips YouTube checks),
  // ads between Shorts (a hidden slot in the Shorts feed would break scrolling), the creator's
  // merch and product shelves (those are not YouTube ads).
  // The feed is a grid of ytd-rich-item-renderer: hide the grid item itself, not
  // the ad inside it, otherwise an empty cell would be left in its place.
  var AD_BLOCKS = [
    // home: ad card in the feed
    '#contents > ytd-rich-item-renderer:has(> ytd-ad-slot-renderer)',
    'ytd-rich-item-renderer:has(> #content > ytd-ad-slot-renderer)',
    'ytd-rich-grid-row > #contents > ytd-rich-item-renderer:has(> #content > ytd-display-ad-renderer)',
    '.grid.ytd-browse > #primary > .style-scope > .ytd-rich-grid-renderer > .ytd-rich-grid-renderer > .ytd-ad-slot-renderer',
    '.ytd-rich-item-renderer.style-scope > .ytd-rich-item-renderer > .ytd-ad-slot-renderer.style-scope',
    // home: masthead banner above the feed
    '.ytd-two-column-browse-results-renderer > ytd-rich-grid-renderer > #masthead-ad.ytd-rich-grid-renderer',
    // search: promoted videos and ad slots
    '.ytd-section-list-renderer > .ytd-item-section-renderer > ytd-search-pyv-renderer.ytd-item-section-renderer',
    'ytd-item-section-renderer > .ytd-item-section-renderer > ytd-ad-slot-renderer.style-scope',
    // watch page: ads in the column next to the player
    '.ytd-watch-flexy > .ytd-watch-next-secondary-results-renderer > ytd-ad-slot-renderer.ytd-watch-next-secondary-results-renderer',
    // over the player: product badge and stickers
    '.ytp-suggested-action > .ytp-suggested-action-badge',
    'yt-overlay-product-sticker',
    // m.youtube.com
    'lazy-list > ad-slot-renderer',
    'ytm-rich-item-renderer > ad-slot-renderer',
    'ytm-companion-slot[data-content-type] > ytm-companion-ad-renderer'
  ];
  var AD_BLOCKS_ID = 'subtitle-translator-ad-blocks';

  // One <style> in the document root: on - inserted, off - removed, and
  // everything is visible at once, without reload. The root, not <head>: on an early page
  // head may not exist yet, and YouTube rebuilds its own <head>.
  function adBlocksApply(on) {
    var el = document.getElementById(AD_BLOCKS_ID);
    if (!on) {
      if (el && el.parentNode) el.parentNode.removeChild(el);
      return;
    }
    if (el) return;
    var root = document.documentElement;
    if (!root) return;
    el = document.createElement('style');
    el.id = AD_BLOCKS_ID;
    el.textContent = AD_BLOCKS.join(',\n') + ' { display: none !important; }';
    root.appendChild(el);
  }

  var adSkip = (function () {
    var bound = false;           // page listeners attached
    var videoId = null;          // the video segs and done refer to
    var segs = [];
    var done = {};
    var loadedFor = null;        // for which id segs have arrived
    var cache = {};              // id -> { list, ok, at, fails } (adSbDue), while the page is open
    var pending = {};            // id -> request in flight
    var watched = null;          // <video> with our timeupdate
    var timer = null;
    var ad = null;               // a YouTube ad is playing and we are fast-forwarding it
    var userState = null;        // the user's sound, volume and speed outside ads
    var guardUntil = 0;          // after an ad YouTube sets its own once more - we put ours back
    var noteHost = null;
    var noteShadow = null;
    var noteToast = null;
    var noteTimer = null;
    var noteMs = 4500;
    var noteHover = false;       // the mouse is over the note with "Undo"
    var noteFocus = false;       // focus on "Undo"
    var undone = {};             // segments the user brought back: they are not skipped by themselves any more
    var sources = {};            // currentSrc -> { clean: seconds without ad elements, at: previous time }
    var sourceCount = 0;
    var stale = false;           // the source changed in the middle of an ad - wait until its elements go away
    var armedUntil = 0;          // a key under one player class: wait for ad elements
    var skipped = {};            // which Skip button was pressed and when

    function enabled() {
      return !!settings.adSkip && !siteDisabled() && adYouTubeHost(location.hostname);
    }

    function shorts() { return /^\/shorts\//.test(location.pathname); }

    function player() {
      return document.querySelector('#movie_player') || document.querySelector('.html5-video-player');
    }

    function mainVideo(p) {
      return p ? (p.querySelector('video.html5-main-video') || p.querySelector('video')) : null;
    }

    function visible(el) {
      return !!el && el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden';
    }

    function skipButton(p) {
      var list = p.querySelectorAll(AD_SKIP_BUTTONS);
      for (var i = 0; i < list.length; i++) if (visible(list[i])) return list[i];
      return null;
    }

    // The player class. YouTube does not always remove it right after an ad, so
    // by itself it touches neither sound, nor speed, nor time.
    function adClass(p) {
      return !!p && (p.classList.contains('ad-showing') || p.classList.contains('ad-interrupting'));
    }

    // Visible elements of the ad module: the "Skip" button, the badge, the ad
    // layer, the preview, the remaining time. If one is renamed, the others remain.
    // Only by them does an ad count as playing.
    function adElements(p) {
      if (!p) return false;
      if (skipButton(p)) return true;
      var marks = p.querySelectorAll(AD_MARKS);
      for (var i = 0; i < marks.length; i++) if (visible(marks[i])) return true;
      return false;
    }

    // Any sign, the class too: SponsorBlock segments are not touched meanwhile -
    // the time in <video> may be ad time. A mistake here is harmless:
    // the segment is simply not skipped.
    function showing(p) {
      return adClass(p) || adElements(p);
    }

    function srcOf(v) {
      return v.currentSrc || v.src || '';
    }

    // How long the source played without ad elements. Counted by video
    // time between polls, jumps (seeking) are not counted.
    function track(v, src, els) {
      if (!src) return;
      var rec = sources[src];
      if (!rec) {
        if (sourceCount >= 50) { sources = {}; sourceCount = 0; }
        rec = sources[src] = { clean: 0, at: null };
        sourceCount++;
      }
      var t = v.currentTime;
      if (!els && !v.paused && rec.at !== null) {
        var dt = t - rec.at;
        if (dt > 0 && dt < 1.5) rec.clean += dt;
      }
      rec.at = t;
    }

    function isMain(src) {
      return !!sources[src] && sources[src].clean >= AD_MAIN_AFTER;
    }

    // The same button at most once in 2 s: the poll runs every 250 ms.
    function clickSkip(p) {
      var btn = skipButton(p);
      if (!btn || (btn === skipped.btn && Date.now() - skipped.at < 2000)) return;
      skipped = { btn: btn, at: Date.now() };
      try { btn.click(); } catch (e) { /* the button was removed */ }
    }

    /* ---- YouTube ads ---- */

    // fromAd - remembered while already on an ad (the key with the switch off,
    // an ad since the page opened): the speed then is the ad's speed
    // (a new src resets it to 1), not the user's choice.
    function remember(v, fromAd) {
      userState = { muted: v.muted, volume: v.volume, rate: v.playbackRate, fromAd: !!fromAd };
    }

    // A speed remembered on an ad is set only in place of our 16: after an
    // ad YouTube itself sets the video speed from its settings, and 1 on top
    // of it would take the user's 1.25 away.
    function restore(v) {
      if (!userState) return;
      try {
        if (v.muted !== userState.muted) v.muted = userState.muted;
        if (v.volume !== userState.volume) v.volume = userState.volume;
        if (v.playbackRate !== userState.rate && (!userState.fromAd || v.playbackRate === AD_RATE)) v.playbackRate = userState.rate;
      } catch (e) { /* the player was swapped on the fly */ }
    }

    // The remaining time is visible - or hidden only by the player bar autohide (then
    // visibility: hidden still means "hidden").
    function leftShown(el, p) {
      return visible(el) || (adLeftAutohidden(el, p) && getComputedStyle(el).visibility !== 'hidden');
    }

    // The remaining ad time shown by the player (the first visible and parsed one).
    function adLeft(p) {
      var list = p ? p.querySelectorAll(AD_LEFT_MARKS) : [];
      for (var i = 0; i < list.length; i++) {
        if (!leftShown(list[i], p)) continue;
        var sec = adLeftSeconds(list[i].textContent);
        if (sec !== null) return sec;
      }
      return null;
    }

    // What this source is to the ad - by the remaining time the player
    // shows. The conclusion holds until the ad ends: at 16x the player label lags
    // behind the source time, and "does not match" is no argument then.
    // 'own' - the remaining time of the source matches the remaining ad time: the source is the ad;
    // 'stitched' - the source is longer: the video follows the ad in the same stream.
    function adKind(p, v) {
      if (ad.kind) return ad.kind;
      var left = adLeft(p);
      var rest = v.duration - v.currentTime;
      if (left === null || !isFinite(rest)) return ad.kind;
      if (rest > left + AD_LEFT_SLACK) ad.kind = 'stitched';
      else if (Math.abs(rest - left) <= AD_LEFT_SLACK) ad.kind = 'own';
      return ad.kind;
    }

    // An ad on its own (not the main) source. What is allowed depends on the remaining
    // ad time (adKind):
    // - own source: sound, speed 16, seek to the end (once per source,
    //   short, seen at zero) and "Skip";
    // - stitched into the stream: only sound and "Skip" - no 16, no seeking;
    // - remaining time not visible: sound and 16 only for a short source seen
    //   at zero, no seeking; otherwise only "Skip".
    // If the source changed, that is another story (endAd).
    function pressAd(p, v) {
      if (!ad) {
        ad = { video: v, src: srcOf(v), seekOk: v.currentTime < AD_SEEK_FROM, seeked: false, kind: null };
        if (!userState) remember(v, true);
      }
      var dur = v.duration;
      var short = ad.seekOk && isFinite(dur) && dur > 0 && dur <= AD_SEEK_MAX;
      var kind = adKind(p, v);
      var mute = kind !== null || short;
      var fast = kind === 'own' || (kind === null && short);
      try {
        if (mute && !v.muted) v.muted = true;
        if (fast && v.playbackRate !== AD_RATE) v.playbackRate = AD_RATE;
        // 16x was set while the remaining time was not yet visible, and now it shows that the
        // video follows the ad: the user's speed right away.
        if (!fast && v.playbackRate === AD_RATE && userState && userState.rate !== AD_RATE) v.playbackRate = userState.rate;
      } catch (e) { /* the speed was not accepted - sound and seeking are enough */ }
      if (kind === 'own' && short && !ad.seeked && v.currentTime < dur - 0.1) {
        ad.seeked = true;
        try { v.currentTime = dur; } catch (e2) { /* not loaded yet */ }
      }
      clickSkip(p);
    }

    // An ad on screen. The main source or a suspicion after a source change -
    // only "Skip"; otherwise everything we can do.
    function handleAd(p, v) {
      if (stale || isMain(srcOf(v))) clickSkip(p);
      else pressAd(p, v);
    }

    function endAd(v) {
      var was = ad;
      ad = null;
      restore(v);
      if (was && was.video !== v) restore(was.video);
      guardUntil = Date.now() + 1500;
    }

    /* ---- segments on the progress bar (1.20) ---- */

    // The strip layer lies in the player's .ytp-progress-bar, like SponsorBlock's
    // #previewbar: the same bar in normal, wide and full-screen
    // mode, the percentages follow its width by themselves. Height and offset are its own too
    // (the visible YouTube bar is thinner than its hover zone and thickens under the mouse);
    // z-index 42 - above the red bar, below the scrubber circle. The mouse passes
    // through. Own tag names: YouTube styles do not touch them. While a YouTube
    // ad plays, <video> has its duration and the bar shows its progress: the layer is hidden.
    var BAR_TAG = 'subtitle-translator-sbbar';
    var BAR_SEG = 'subtitle-translator-sbseg';
    var BAR_STYLE_ID = 'subtitle-translator-sbbar-style';
    // When the mouse is on a yellow strip, the YouTube tooltip above the bar (preview, time,
    // chapter) gets one more line: what segment this is and how long it lasts (a user
    // request). The line is our element, last in the tooltip text block,
    // after YouTube's title and time: their selectors find their own
    // elements first. The tooltip structure (.ytp-tooltip-text-wrapper with
    // .ytp-tooltip-title, .ytp-tooltip-bottom-text, .ytp-tooltip-progress-bar-pill)
    // comes from the player's live DOM and from the SponsorBlock code (master, previewBar.ts).
    // Showing the tooltip with our line on live YouTube is not verified. No block - nothing is shown, there is no window of our own.
    var TIP_TAG = 'subtitle-translator-sbtip';
    var TIP_UP = 'subtitle-translator-sbtip-up';
    var TIP_WRAP = '.ytp-tooltip-text-wrapper';
    // The SponsorBlock extension's layer in the bar (the id from its previewBar.ts): it draws
    // segments itself and writes them into the tooltip - we add no strips and no line of our own, otherwise
    // everything doubles. Skipping stays ours, as before.
    var SB_LAYER = '#previewbar';
    var BAR_CSS = [
      BAR_TAG + ' { position: absolute; left: 0; top: 0; width: 100%; height: 100%; margin: 0; padding: 0;',
      '  display: block; pointer-events: none; z-index: 42;',
      '  transform: scaleY(.667) translateY(-30%) translateY(1.5px); transition: transform .1s cubic-bezier(0, 0, .2, 1); }',
      '.ytp-progress-bar-container:hover ' + BAR_TAG + ', .ytp-progress-bar:hover > ' + BAR_TAG + ' { transform: scaleY(1); }',
      '.ytp-big-mode ' + BAR_TAG + ' { transform: scaleY(.625) translateY(-30%) translateY(1.5px); }',
      '.ytp-big-mode .ytp-progress-bar-container:hover ' + BAR_TAG + ' { transform: scaleY(1); }',
      BAR_SEG + ' { position: absolute; top: 0; height: 100%; min-width: 2px; border-radius: 999px;',
      '  background: rgba(255, 212, 0, .75); pointer-events: none; }',
      '.ad-showing ' + BAR_TAG + ', .ad-interrupting ' + BAR_TAG + ', ' + BAR_TAG + '[hidden] { display: none !important; }',
      // The Windows contrast theme would repaint the background in the canvas color - the strips would vanish.
      '@media (forced-colors: active) { ' + BAR_SEG + ' { forced-color-adjust: none; background: Highlight; } }',
      // The line in the YouTube tooltip - in its font and color, as a separate line under the time.
      TIP_TAG + ' { display: block; margin: 0; padding: 0; font: inherit; color: inherit; text-align: center;',
      '  white-space: nowrap; pointer-events: none; }',
      '.ad-showing ' + TIP_TAG + ', .ad-interrupting ' + TIP_TAG + ', ' + TIP_TAG + '[hidden] { display: none !important; }',
      // The tooltip did not lift itself above the bar (it did not measure our line) - lift it
      // with the translate property: the tooltip's transform stays YouTube's.
      '.' + TIP_UP + ' { translate: 0 var(--' + TIP_UP + ', 0px) !important; }'
    ].join('\n');

    var bar = (function () {
      var layer = null;
      var drawn = '';            // what is drawn: video, duration and strips
      var shown = [];            // strips on the bar (adBarRanges) - for the tooltip
      var tip = null;            // our line in the YouTube tooltip
      var hovering = false;      // mouse listening over the bar

      function styleOn(on) {
        var el = document.getElementById(BAR_STYLE_ID);
        if (!on) {
          if (el && el.parentNode) el.parentNode.removeChild(el);
          return;
        }
        if (el || !document.documentElement) return;
        el = document.createElement('style');
        el.id = BAR_STYLE_ID;
        el.textContent = BAR_CSS;
        document.documentElement.appendChild(el);
      }

      function remove() {
        if (layer && layer.parentNode) layer.parentNode.removeChild(layer);
        drawn = '';
        shown = [];
        hoverOn(false);
        tipHide();
        if (tip && tip.parentNode) tip.parentNode.removeChild(tip);
        styleOn(false);
      }

      /* ---- the line in the YouTube tooltip ---- */

      function tipBox() {
        var w = tip && tip.parentNode;
        return w ? (w.closest('.ytp-tooltip') || w.parentElement) : null;
      }

      function tipHide() {
        var box = tipBox();
        if (tip) tip.hidden = true;
        if (box) {
          box.classList.remove(TIP_UP);
          box.style.removeProperty('--' + TIP_UP);
        }
      }

      // The tooltip YouTube placed lies on the bar (it did not account for our line) -
      // lift it by exactly as much as it overlaps.
      function tipLift() {
        var box = tipBox();
        var p = player();
        var track = p && p.querySelector('.ytp-progress-bar');
        if (!box || !track || !tip || tip.hidden) return;
        var was = parseFloat(box.style.getPropertyValue('--' + TIP_UP)) || 0;
        var over = box.getBoundingClientRect().bottom - was - track.getBoundingClientRect().top;
        if (over > 0.5) {
          box.style.setProperty('--' + TIP_UP, -Math.ceil(over) + 'px');
          box.classList.add(TIP_UP);
        } else if (was) {
          box.classList.remove(TIP_UP);
          box.style.removeProperty('--' + TIP_UP);
        }
      }

      // Listen in the capture phase on document: the line is ready before YouTube's
      // handler on the bar measures and places the tooltip. The time comes from the same
      // .ytp-progress-bar that holds the strips.
      function onHover(e) {
        if (e.type === 'mouseleave') {
          if (e.target && e.target.classList && e.target.classList.contains('ytp-progress-bar-container')) tipHide();
          return;
        }
        var p = player();
        var zone = e.target && e.target.closest ? e.target.closest('.ytp-progress-bar-container') : null;
        if (!zone || !p || !p.contains(zone)) { if (tip && !tip.hidden) tipHide(); return; }
        var track = zone.querySelector('.ytp-progress-bar');
        var v = mainVideo(p);
        var wrap = p.querySelector(TIP_WRAP);
        var r = track && track.getBoundingClientRect();
        var i = -1;
        if (r && r.width > 0 && v && layer && !layer.hidden && !showing(p)) {
          i = adBarAt(shown, (e.clientX - r.left) / r.width * v.duration);
        }
        if (i === -1 || !wrap) { tipHide(); return; }
        if (!tip) {
          tip = document.createElement(TIP_TAG);
          tip.setAttribute('aria-hidden', 'true');
        }
        if (tip.parentNode !== wrap || wrap.lastChild !== tip) wrap.appendChild(tip);
        var text = adBarLabel(shown[i], { sponsor: T('adCatSponsor'), selfpromo: T('adCatSelfpromo') }, LANG);
        if (tip.textContent !== text) tip.textContent = text;
        tip.hidden = false;
        requestAnimationFrame(tipLift);
      }

      function hoverOn(on) {
        if (on === hovering) return;
        hovering = on;
        var f = on ? document.addEventListener : document.removeEventListener;
        f.call(document, 'mousemove', onHover, true);
        f.call(document, 'mouseleave', onHover, true);
      }

      // From the current state: called by a video and segment change, durationchange,
      // settings and polling (YouTube may re-create the bar - the layer is set up again).
      function paint() {
        var p = player();
        var track = p && p.querySelector('.ytp-progress-bar');
        var v = mainVideo(p);
        if (!enabled() || !videoId || loadedFor !== videoId || !segs.length || !track || !v || shorts() ||
            p.querySelector(SB_LAYER)) {
          remove();
          return;
        }
        if (showing(p)) {
          if (layer) layer.hidden = true;
          tipHide();
          return;
        }
        var ranges = adBarRanges(segs, v.duration);
        if (!ranges.length) { remove(); return; }
        shown = ranges;
        hoverOn(true);
        var key = videoId + '|' + v.duration + '|' + JSON.stringify(ranges);
        if (!layer) {
          layer = document.createElement(BAR_TAG);
          layer.setAttribute('aria-hidden', 'true');
        }
        styleOn(true);
        if (layer.parentNode !== track) track.insertBefore(layer, track.firstChild);
        layer.hidden = false;
        if (key === drawn) return;
        drawn = key;
        while (layer.firstChild) layer.removeChild(layer.firstChild);
        for (var i = 0; i < ranges.length; i++) {
          var s = document.createElement(BAR_SEG);
          s.style.left = ranges[i].left + '%';
          s.style.width = ranges[i].width + '%';
          layer.appendChild(s);
        }
      }

      return { paint: paint, remove: remove };
    })();

    /* ---- SponsorBlock segments ---- */

    // A new list for the same video: "already skipped" marks move by
    // segment key, not by index - the indexes in a fresh answer are different.
    function adopt(list) {
      var keys = {};
      for (var i = 0; i < segs.length; i++) if (done[i]) keys[segKey(videoId, segs[i])] = true;
      segs = list;
      done = {};
      for (var j = 0; j < list.length; j++) if (keys[segKey(videoId, list[j])]) done[j] = true;
      loadedFor = videoId;
      bar.paint();
    }

    // force - ask even if the answer is still fresh (the key after a failure).
    // A failure (null from the worker, a bridge error) does not erase the last good list.
    function load(id, force) {
      if (pending[id]) return pending[id];
      var rec = cache[id];
      if (rec && !force && !adSbDue(rec, Date.now(), false)) return Promise.resolve(rec.list);
      pending[id] = sendBg({ kind: 'sb-segments', videoId: id }).then(function (list) {
        return Array.isArray(list) ? list : null;
      }, function () { return null; }).then(function (list) {
        delete pending[id];
        var old = cache[id];
        if (list) cache[id] = { list: list, ok: true, at: Date.now(), fails: 0 };
        else cache[id] = { list: old ? old.list : [], ok: false, at: Date.now(), fails: (old && !old.ok ? old.fails : 0) + 1 };
        if (id === videoId) adopt(cache[id].list);
        return cache[id].list;
      });
      return pending[id];
    }

    // Time to refresh the segments of this video (adSbDue): called by polling.
    function refresh(v) {
      if (!videoId || pending[videoId] || !enabled()) return;
      if (adSbDue(cache[videoId], Date.now(), !v.paused && !v.ended)) load(videoId, true);
    }

    function syncVideo() {
      var id = adVideoIdOf(location.href);
      if (id === videoId) return;
      videoId = id;
      segs = cache[id] ? cache[id].list : [];
      loadedFor = cache[id] ? id : null;
      done = {};
      bar.paint();
      if (id && enabled()) load(id);
    }

    // A segment key for the whole page life: done is reset on a video change,
    // and "Undo" must still apply after going there and back.
    function segKey(id, seg) {
      return id + '|' + (seg.uuid || (seg.start + '-' + seg.end));
    }

    function skipSegment(i, v) {
      var seg = segs[i];
      var id = videoId;
      var chain = adSkipChain(segs, i, function (j) { return !!undone[segKey(id, segs[j])]; });
      // Keys of all segments of the jump - now: segs may have been refreshed by the time of "Undo".
      // "Undo" lifts the whole jump, otherwise an overlapping partner (sponsor +
      // selfpromo) would fire after going there and back (found in review).
      var keys = [];
      for (var k = 0; k < chain.idx.length; k++) {
        done[chain.idx[k]] = true;
        keys.push(segKey(id, segs[chain.idx[k]]));
      }
      try { v.currentTime = chain.end; } catch (e) { return; }
      note(T('adSkipped'), function () {
        for (var n = 0; n < keys.length; n++) undone[keys[n]] = true;
        if (id !== videoId) return;     // the video changed - nothing to seek
        try { v.currentTime = seg.start; } catch (e2) { /* the player was swapped */ }
      });
    }

    function onTime(e) {
      var v = e.target;
      // Polling in a background tab runs once a second, or even once a minute;
      // timeupdate comes with playback itself. The end of an ad is caught
      // here too: otherwise after a stitched ad the video would play muted
      // or at 16x for up to a minute. The ad itself (a click on "Skip" and so on) is still handled in polling.
      if (ad) { if (!adElements(player())) tick(); return; }
      if (!enabled()) return;
      // The URL is already another video's, while polling (in a background tab - once a second and
      // less often) and yt-navigate-finish have not checked the id yet: without this check the first
      // timeupdate of the new video would seek it by the old video's segments.
      syncVideo();
      if (ad || loadedFor !== videoId || !segs.length) return;
      if (showing(player())) return;
      var i = adSegmentAt(segs, v.currentTime, done);
      if (i === -1) return;
      if (undone[segKey(videoId, segs[i])]) { done[i] = true; return; }
      skipSegment(i, v);
    }

    /* ---- watching ---- */

    // The source moved away from the ad one - give the user's sound and speed back right away,
    // without waiting for polling. If ad elements are still visible, the new source
    // counts as suspicious until they go away: it may already be the video itself.
    function onSource(e) {
      var v = e.target;
      if (!ad || srcOf(v) === ad.src) return;
      endAd(v);
      if (adElements(player())) stale = true;
    }

    // The duration changed (a new video, the end of an ad) - redraw the strips.
    function onDuration() { bar.paint(); }

    function watch(v) {
      if (watched === v) return;
      if (watched) {
        watched.removeEventListener('timeupdate', onTime);
        watched.removeEventListener('loadstart', onSource);
        watched.removeEventListener('durationchange', onDuration);
      }
      watched = v;
      if (v) {
        v.addEventListener('timeupdate', onTime);
        v.addEventListener('loadstart', onSource);
        v.addEventListener('durationchange', onDuration);
      }
    }

    function tick() {
      syncVideo();
      var p = player();
      var v = mainVideo(p);
      if (!v || shorts()) {
        bar.paint();
        // Went to Shorts (or there is no player any more) in the middle of an ad: it is no longer
        // handled here - the user's sound and speed right away, not when they come back.
        if (ad) endAd(ad.video);
        if (!enabled()) stop();
        return;
      }
      watch(v);
      refresh(v);
      bar.paint();
      var src = srcOf(v);
      var els = adElements(p);
      track(v, src, els);
      if (ad && (ad.video !== v || ad.src !== src)) {
        endAd(v);
        if (els) stale = true;
      }
      if (!els) stale = false;
      if (els) {
        if (enabled() || ad || Date.now() < armedUntil) handleAd(p, v);
      } else if (ad) {
        endAd(v);
      } else if (Date.now() < guardUntil && userState &&
                 (v.playbackRate === AD_RATE || (v.muted && !userState.muted))) {
        restore(v);              // YouTube restored its own value, not the user
      } else if (!adClass(p)) {
        // Under a single class do not remember: switching the source to the ad already
        // reset the speed to the browser default, and that is not the user's choice.
        remember(v);
      }
      if (!enabled() && !ad && Date.now() >= guardUntil && Date.now() >= armedUntil) stop();
    }

    function start() {
      if (!timer) timer = setInterval(tick, 250);
    }

    function stop() {
      if (timer) { clearInterval(timer); timer = null; }
      // Without polling the user's sound and speed are no longer tracked: what was remembered
      // is stale. The next ad (by the key with the switch off)
      // remembers fresh values instead of restoring the volume and speed of a minute ago.
      if (!ad) userState = null;
    }

    /* ---- note in the player: the same toast as the overlay's ---- */

    // A note with "Undo" lives longer than a plain one: there must be time to find the button.
    var NOTE_UNDO_MS = 6000;
    var NOTE_MS = 4500;

    // Our own host and its events. The overlay toast lets the mouse through
    // (pointer-events: none) - the note with a button is made solid, otherwise a click on
    // "Undo" would go to the player under it. Mouse presses and Enter/Space inside
    // the note go no further: the YouTube player pauses on a click and on Space
    // on its ancestors, and the note lies inside #movie_player.
    function buildNote() {
      noteHost = document.createElement('subtitle-translator-adnote');
      noteHost.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;z-index:2147483000;pointer-events:none;';
      noteShadow = noteHost.attachShadow({ mode: 'closed' });
      var style = document.createElement('style');
      style.textContent = STYLE + '\n' + NOTE_STYLE;
      var root = document.createElement('div');
      root.className = 'root';
      noteToast = document.createElement('div');
      noteToast.className = 'toast';
      root.appendChild(noteToast);
      noteShadow.appendChild(style);
      noteShadow.appendChild(root);
      ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'wheel'].forEach(function (kind) {
        noteToast.addEventListener(kind, function (e) { e.stopPropagation(); });
      });
      ['keydown', 'keyup', 'keypress'].forEach(function (kind) {
        noteToast.addEventListener(kind, function (e) {
          if (e.key === 'Enter' || e.key === ' ' || e.code === 'Space') e.stopPropagation();
        });
      });
      // While the mouse is over the note or focus is in it, it does not hide; when they leave, the countdown
      // starts again. A plain pass-through note gets none of these events.
      noteToast.addEventListener('pointerenter', function () { noteHover = true; armNote(); });
      noteToast.addEventListener('pointerleave', function () { noteHover = false; armNote(); });
      noteToast.addEventListener('focusin', function () { noteFocus = true; armNote(); });
      noteToast.addEventListener('focusout', function () { noteFocus = false; armNote(); });
    }

    function noteLive() {
      return !!noteToast && noteToast.getAttribute('data-show') === '1' && noteToast.getAttribute('data-undo') === '1';
    }

    function note(text, undo) {
      var p = player();
      if (!p) return;
      // A plain note ("No segment marked here") does not erase a live
      // note with "Undo": the user may be reaching for the button right now.
      if (!undo && noteLive()) return;
      if (!noteHost) buildNote();
      if (noteHost.parentNode !== p) p.appendChild(noteHost);
      noteShadow.querySelector('.root').setAttribute('data-theme', activeTheme());
      while (noteToast.firstChild) noteToast.removeChild(noteToast.firstChild);
      var span = document.createElement('span');
      span.textContent = text;
      noteToast.appendChild(span);
      if (undo) {
        var btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'undo';
        btn.textContent = T('adUndo');
        btn.addEventListener('click', function (e) {
          e.stopPropagation();
          undo();
          hideNote();
        });
        noteToast.appendChild(btn);
      }
      noteToast.setAttribute('data-undo', undo ? '1' : '0');
      noteToast.setAttribute('data-show', '1');
      noteMs = undo ? NOTE_UNDO_MS : NOTE_MS;
      if (!undo) { noteHover = false; noteFocus = false; }
      armNote();
    }

    function armNote() {
      if (noteTimer) { clearTimeout(noteTimer); noteTimer = null; }
      if (!noteToast || noteToast.getAttribute('data-show') !== '1') return;
      if (noteToast.getAttribute('data-undo') === '1' && (noteHover || noteFocus)) return;
      noteTimer = setTimeout(hideNote, noteMs);
    }

    function hideNote() {
      if (noteTimer) { clearTimeout(noteTimer); noteTimer = null; }
      if (!noteToast) return;
      var btn = noteToast.querySelector('.undo');
      if (btn && noteShadow.activeElement === btn) btn.blur();
      noteHover = false;
      noteFocus = false;
      noteToast.removeAttribute('data-show');
      noteToast.setAttribute('data-undo', '0');
    }

    /* ---- outside API ---- */

    function bind() {
      if (bound) return;
      bound = true;
      // Navigation between videos without a page reload.
      document.addEventListener('yt-navigate-finish', function () { syncVideo(); if (enabled()) start(); }, true);
    }

    // Start and settings change.
    function sync() {
      if (!adYouTubeHost(location.hostname)) return;
      adBlocksApply(enabled());
      bind();
      if (enabled()) {
        syncVideo();
        if (videoId && loadedFor !== videoId) load(videoId);
        // youtube.com frames without a video (stream chat and the like) need no polling.
        if (window === window.top || videoId) start();
      } else if (!ad) {
        stop();
      }
      bar.paint();       // turned off - the strips go away at once
    }

    // The key. true - the key is ours (YouTube, there is a player), even if there is nothing to skip.
    function hotkey() {
      if (!adYouTubeHost(location.hostname) || siteDisabled() || shorts()) return false;
      var p = player();
      var v = mainVideo(p);
      if (!v) return false;
      bind();
      if (adElements(p)) {
        // Without polling (the switch off) there is no source history - the key is
        // the user's word that an ad is on screen. With history - the same rules.
        handleAd(p, v);
        start();                 // plays the ad to the end and restores sound and speed
        return true;
      }
      // A single player class is not an ad yet, but may be its start: for a few
      // seconds polling waits for its elements (and "Skip"), even with the switch
      // off. An honest "not marked" is not shown under the class.
      var cls = adClass(p);
      if (cls) armedUntil = Date.now() + AD_ARM_MS;
      syncVideo();
      var id = videoId;
      if (!id) { if (!cls) note(T('adNone')); start(); return true; }
      load(id, !!cache[id] && !cache[id].ok).then(function () {
        if (id !== videoId) return;
        var i = adSegmentAt(segs, v.currentTime, null);
        if (i !== -1) skipSegment(i, v);
        else if (!adClass(player())) note(T('adNone'));
      });
      start();
      return true;
    }

    return {
      sync: sync,
      hotkey: hotkey,
      _state: function () {
        return {
          videoId: videoId, segs: segs, done: done, loadedFor: loadedFor, ad: !!ad, timer: !!timer,
          userState: userState, cached: Object.keys(cache), stale: stale,
          sb: JSON.parse(JSON.stringify(cache)),
          main: Object.keys(sources).filter(isMain).length
        };
      },
      _shadowForTest: function () { return noteShadow; }
    };
  })();

  function onKeyDown(e) {
    if (e.repeat) return;      // a held key must not cycle the modes around
    if (imeKey(e)) return;
    if (e.key === 'Escape') {
      if (webPage.escape()) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      for (var i = 0; i < controllers.length; i++) {
        controllers[i].togglePanel(false);
        controllers[i].clearSelection();
        controllers[i].hideTip();   // and the pinned explanation too
      }
      webPage.hide();
      return;
    }
    if (!KEYMAP) return;
    if (webPage.typing()) return;

    // The "on site" key (the same Alt+S by default) fires only if text is selected on the
    // page. No selection - it is the video key again.
    if (KEYMAP.find(hotkeys, e, 'page') === 'pageSave' && webPage.active()) {
      var target = e.target;
      var inField = target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.isContentEditable);
      if (!inField && !typingNow() && webPage.hotkey()) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
    }

    var action = KEYMAP.find(hotkeys, e, 'video');
    if (!action) return;

    // Ad skip does not depend on subtitles: on YouTube without subtitles turned on
    // there is no overlay at all, and the key must work.
    if (action === 'adSkip') {
      var at = e.target;
      if (at && (at.tagName === 'INPUT' || at.tagName === 'TEXTAREA' || at.isContentEditable)) return;
      if (typingNow()) return;
      if (adSkip.hotkey()) { e.preventDefault(); e.stopPropagation(); }
      return;
    }

    if (action !== 'mode' && !hasLines()) return;   // on a page without video and without subtitles the keys are not ours
    var t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (typingNow()) return;
    if (!controllers.length) {
      if (answerNoLayer()) e.preventDefault();
      else noVideoNote(e);
      return;
    }
    e.preventDefault();
    runHotkey(action);
  }

  // There is nothing to watch here: leave the key to the page and say once why it is quiet.
  // If the page answered this key itself, stay silent.
  var noVideoSaid = false;
  function noVideoNote(e) {
    if (noVideoSaid) return;
    setTimeout(function () {
      if (e.defaultPrevented || pageTranslate.isOn()) return;
      noVideoSaid = true;
      pageTranslate.note(TK('noVideo', 'mode'), 6000);
    }, 0);
  }

  function runHotkey(action) {
    var i;

    if (action === 'mode') { cycleMode(); return; }

    if (action === 'explain') {
      for (i = 0; i < controllers.length; i++) {
        if (controllers[i].explainTip()) return;
      }
      var noTip = activeController();
      if (noTip) noTip.toastMessage(aiOffered() === false ? T('errNoPromptEdge') : TK('hintExplain', 'explain'));
      return;
    }

    // Speak. First the video whose tooltip is open.
    if (action === 'speak') {
      for (i = 0; i < controllers.length; i++) {
        if (controllers[i].tip.getAttribute('data-show') === '1' &&
            controllers[i].speakCurrent()) return;
      }
      var voice = activeController();
      if (voice && !voice.speakCurrent()) voice.toastMessage(T('hintNoLine'));
      return;
    }

    // Undo the last save or removal.
    if (action === 'undo') {
      var host = activeController();
      if (!host) return;
      if (!host.undoVocabulary()) host.toastMessage(T('hintNoUndo'));
      return;
    }

    // Save the word under the cursor - the same as a click, only without the mouse.
    if (action === 'saveWord') {
      for (i = 0; i < controllers.length; i++) {
        if (controllers[i].saveHoveredWord()) return;
      }
      var none = activeController();
      if (none) none.toastMessage(TK('hintSaveWord', 'saveWord'));
      return;
    }

    // Save the whole visible cue as a phrase. The playing video first.
    if (action === 'saveLine') {
      for (i = 0; i < controllers.length; i++) {
        if (!controllers[i].video.paused && controllers[i].savePhraseLine()) return;
      }
      for (i = 0; i < controllers.length; i++) {
        if (controllers[i].savePhraseLine()) return;
      }
      var idle = activeController();
      if (idle) idle.toastMessage(T('hintNoLine'));
      return;
    }

    if (action === 'pause') {
      var player = activeController();
      if (player) player.togglePause();
      return;
    }

    if (action === 'prevLine' || action === 'nextLine') {
      var dir = action === 'nextLine' ? 1 : -1;
      var stepped = activeController();
      if (!stepped || !stepped.stepCue(dir)) {
        if (stepped) stepped.toastMessage(dir > 0 ? T('hintNoNext') : T('hintNoReplay'));
      }
      return;
    }

    // Cue replay works in any mode, including OFF.
    // First the playing video, then any with a subtitle source.
    var handled = false;
    for (i = 0; i < controllers.length; i++) {
      if (!controllers[i].video.paused && controllers[i].replayCue()) { handled = true; break; }
    }
    if (!handled) {
      for (var k = 0; k < controllers.length; k++) {
        if (controllers[k].replayCue()) { handled = true; break; }
      }
    }
    if (!handled) {
      var diag = [];
      for (var d = 0; d < controllers.length; d++) {
        var cd = controllers[d];
        diag.push('destroyed=' + cd.destroyed + ' connected=' + cd.video.isConnected +
          ' track=' + !!cd.track + ' dom=' + !!cd.domEl + ' hist=' + cd.history.length +
          ' t=' + Math.round(cd.video.currentTime * 10) / 10);
      }
      console.log(LOG, 'replay: не нашёл куда мотать |', diag.join(' || ') || 'нет контроллеров');
      var lost = activeController();
      if (lost) lost.toastMessage(T('hintNoReplay'));
    }
  }

  // The observer fires before the frame is painted. The player removed the cue node - our line goes
  // with it; it inserted a new one - hide it before it is seen. Records are read only if
  // someone is waiting for a node: on all other pages this is a couple of comparisons.
  function meetCaptions(records) {
    var wanted = false;
    for (var i = 0; i < controllers.length; i++) {
      var c = controllers[i];
      if (c.domEl && c.domPerLine && c.domExact && !c.pageWon && !c.domGone && !c.domEl.isConnected) c.healDom();
      if (!c.track && (c.domEl ? !c.domExact || c.domGone || !c.domEl.isConnected : c.stopHeal)) wanted = true;
    }
    if (!wanted) seekers.forEach(function (fn, video) { if (!wanted) wanted = video.isConnected && !hasSource(video); });
    if (!wanted || !bringsExact(records)) return;
    controllers.slice().forEach(function (o) { o.meetExact(); });
    seekers.forEach(function (fn) { fn(); });
  }

  function hasSource(video) {
    return controllers.some(function (c) { return c.video === video && (c.track || c.domEl); });
  }

  function bringsExact(records) {
    for (var i = 0; i < records.length; i++) {
      var added = records[i].addedNodes;
      if (!added.length) continue;
      if (records[i].target.closest && records[i].target.closest(DOM_EXACT_QUERY)) return true;
      for (var j = 0; j < added.length; j++) {
        var n = added[j];
        if (n.nodeType === 1 && (n.matches(DOM_EXACT_QUERY) || n.querySelector(DOM_EXACT_QUERY))) return true;
      }
    }
    return false;
  }

  var observer = new MutationObserver(function (records) {
    meetCaptions(records);
    // A rescan is already scheduled - no need to go through the records. On pages
    // with a live feed (Twitch chat) that is thousands of wasted querySelector calls a minute.
    if (scanQueued) return;
    for (var i = 0; i < records.length; i++) {
      var added = records[i].addedNodes;
      if (!added) continue;
      for (var j = 0; j < added.length; j++) {
        var n = added[j];
        if (n.nodeType !== 1) continue;
        if (n.tagName === 'VIDEO' || (n.querySelector && n.querySelector('video'))) {
          queueScan();
          return;
        }
      }
    }
  });

  // The download came back to life after a refusal - ask again for the notes and the translation line.
  translator.onLate(function () {
    for (var i = 0; i < controllers.length; i++) {
      controllers[i].glossFailed = {};
      controllers[i].currentText = null;
      controllers[i].render();
    }
  });

  // The first model download takes minutes. Without a percentage the tooltip just hangs on "…",
  // and it seems the extension is broken.
  var lastDownloadPct = null;
  translator.onChange(function (st) {
    var pct = (st.downloadPercent === undefined) ? null : st.downloadPercent;
    if (pct === lastDownloadPct) return;
    var was = lastDownloadPct;
    lastDownloadPct = pct;
    var host = activeController();
    if (!host) return;
    if (pct !== null) {
      // The percentage is a reading, not a confirmation: the plate is held by the same
      // sixty-second timer, and arriving anew on every step would mean
      // jerking a blurred surface over a live frame for the whole download.
      host.toastMessage(T('dlModel') + ' ' + Math.max(0, Math.min(100, pct)) + '%', 60000, true);
    } else if (was !== null && !st.error) {
      host.toastMessage(T('dlDone'), 2500);
    } else if (was !== null && host.toast.textContent.indexOf(T('dlModel')) === 0) {
      host.toast.removeAttribute('data-show');   // the download broke off - the percent is no longer true
    }
  });

  seenWords.load();

  // The tab is being closed - do not lose what was counted in the last seconds.
  window.addEventListener('pagehide', function () { seenWords.flush(); rareMet.flush(); });

  // The site is turned off - attach not a single listener and start not a single timer.
  // That is exactly what the switch is for: on Twitch the extension got in the way of the player itself.
  // Start after chrome.storage has loaded: before that the settings and dictionary are empty.
  function boot() {
  loadSettings();
  setUiLanguage(settings.uiLanguage);
  applySiteOverrides();
  loadMode();
  vocabulary.load();
  translator.loadPhraseCache();
  seenWords.load();

  // Words, settings and mode changed in another tab or in the popup arrive
  // here live: otherwise the tab writes its stale copy over others' changes.
  store.onExternal(function (key) {
    var i;
    if (key === 'words') {
      vocabulary.load();
      for (i = 0; i < controllers.length; i++) {
        controllers[i].syncPanel();
        controllers[i].refreshWordMarks();
      }
      return;
    }
    if (key === 'settings' || key === 'siteSettings') {
      var was = settings.targetLanguage;
      loadSettings();
      applySiteOverrides();
      var relang = setUiLanguage(settings.uiLanguage);
      for (i = 0; i < controllers.length; i++) {
        if (relang) controllers[i].relabel();
        controllers[i].applySettings();
        if (settings.targetLanguage !== was) controllers[i].retarget();
      }
      if (!siteDisabled()) webPage.sync();
      adSkip.sync();
      return;
    }
    if (key === 'mode') {
      loadMode();
      for (i = 0; i < controllers.length; i++) controllers[i].applyMode();
      return;
    }
    if (key === 'phraseCache') { translator.loadPhraseCache(); return; }
    if (key === 'keymap') {
      for (i = 0; i < controllers.length; i++) controllers[i].relabel();
      webPage.sync();
    }
  });

  var siteOff = siteDisabled();
  if (siteOff) console.log(LOG, 'сайт выключен в настройках расширения:', siteKey());

  // Translation on sites lives also where there is no video at all.
  if (!siteOff) webPage.sync();
  // Ad skip: it decides itself whether this is YouTube and whether it is on.
  adSkip.sync();

  if (!siteOff) {
    document.addEventListener('fullscreenchange', onFullscreenChange, true);
    document.addEventListener('webkitfullscreenchange', onFullscreenChange, true);
    window.addEventListener('resize', queueRelayout, true);
    window.addEventListener('scroll', queueRelayout, true);
    window.addEventListener('keydown', onKeyDown, true);
    document.addEventListener('mousemove', onPointerMove, true);
    document.addEventListener('mouseout', onPointerOut, true);
    document.addEventListener('mouseup', onPointerUp, true);
    setInterval(relayoutAll, CONFIG.layoutPollMs);
  }

  // Safety net: video in shadow DOM and players assembled later. The walk is expensive
  // (querySelectorAll('*') going into every shadow root), so while there is no overlay -
  // search often, and once there is one, a MutationObserver catches changes.
  function scanTick() {
    scan();
    setTimeout(scanTick, controllers.length ? CONFIG.scanIdleMs : CONFIG.scanMs);
  }
  if (!siteOff) setTimeout(scanTick, CONFIG.scanMs);

  if (!siteOff) observer.observe(document.documentElement || document, { childList: true, subtree: true });

  // The probe and diagnostics used to run in every frame of every page: on a site
  // with a dozen ad iframes that is a dozen wasted messages to the service worker.
  var isTopFrame = true;
  try { isTopFrame = window.top === window; } catch (e) { isTopFrame = false; }

  var DEBUG = false;
  try { DEBUG = localStorage.getItem('subtitle-translator:debug') === '1'; } catch (e) { /* noop */ }

  if (isTopFrame && !siteOff) {
    translator.probe().then(function (availability) {
      if (!DEBUG) return;
      console.log(LOG, 'availability(' + CONFIG.fallbackSourceLanguage + '->' + settings.targetLanguage + '):',
        availability, '| режим:', mode, '| Alt+S переключает режим');
    });
  }

  if (!siteOff) scan();

  // Diagnostics: what the script sees in this frame. One line per frame.
  function report() {
    var videos = document.querySelectorAll('video');
    var rows = [];
    for (var i = 0; i < videos.length; i++) {
      var v = videos[i];
      var tracks = [];
      for (var j = 0; j < v.textTracks.length; j++) {
        var t = v.textTracks[j];
        tracks.push(t.kind + ' / ' + (t.language || 'без языка') + ' / ' + t.mode +
          ' / ' + (t.cues ? t.cues.length : '?') + ' cues');
      }
      var domEl = findDomSubtitleElement(v);
      rows.push({
        размер: Math.round(v.clientWidth) + 'x' + Math.round(v.clientHeight),
        дорожки: tracks.length ? tracks.join(' ;; ') : 'нет <track>',
        'DOM-субтитры': domEl ? (domEl.tagName.toLowerCase() + (domEl.id ? '#' + domEl.id : '')) : 'не найдены'
      });
    }
    console.log(LOG, 'ОТЧЁТ | фрейм:', location.host + location.pathname,
      '| <video>:', videos.length, '| оверлеев:', controllers.length, rows);
    return rows;
  }

  // report() walks the whole DOM: it is turned on by a localStorage flag, not always.
  if (DEBUG && !siteOff) setTimeout(report, 5000);

  // The "Translate page" context menu item: the background sends page-translate here
  // only to the tab's main document (frameId 0); we answer whether the translation is on -
  // by the answer the background changes the item title. The translation itself also reports a change
  // (page-state) so that the title does not lie. A site turned off does not forbid translation:
  // it is an explicit user command.
  if (isTopFrame && typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    try {
      chrome.runtime.onMessage.addListener(function (msg, sender, reply) {
        if (!msg || msg.kind !== 'page-translate') return false;
        var now = pageTranslate.isOn();
        if (msg.action === 'toggle') now = pageTranslate.toggle();
        else if (msg.action === 'start') { pageTranslate.start(); now = true; }
        else if (msg.action === 'stop') { pageTranslate.stop(); now = false; }
        reply({ ok: true, on: now });
        return false;
      });
      pageTranslate.onState(function (now) {
        try { chrome.runtime.sendMessage({ kind: 'page-state', on: now }, function () { void chrome.runtime.lastError; }); }
        catch (e) { /* the background restarted - the next tab change fixes the title */ }
      });
    } catch (e) { /* without the bridge - no menu item */ }
  }

  // A player in a closed shadow tree is invisible to the page, and it will get no layer - the popup
  // says so. Only the frame that has such a player answers.
  function closedPlayer() {
    if (siteOff || controllers.length || !chrome.dom || !chrome.dom.openOrClosedShadowRoot) return false;
    var budget = CONFIG.shadowWalkCap * 5;   // once per popup opening
    var roots = [{ node: document, closed: false }];
    for (var r = 0; r < roots.length; r++) {
      if (roots[r].closed && roots[r].node.querySelector('video')) return true;
      var all = roots[r].node.querySelectorAll('*');
      for (var i = 0; i < all.length; i++) {
        if (--budget < 0) return false;
        var sr = null;
        try { sr = chrome.dom.openOrClosedShadowRoot(all[i]); } catch (e) { sr = null; }   // svg and the like
        if (sr) roots.push({ node: sr, closed: roots[r].closed || !all[i].shadowRoot });
      }
    }
    return false;
  }

  if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.onMessage) {
    try {
      chrome.runtime.onMessage.addListener(function (msg, sender, reply) {
        if (msg && msg.kind === 'closed-player' && closedPlayer()) reply({ closed: true });
        return false;
      });
    } catch (e) { /* without the bridge the popup stays silent */ }
  }

  window.__subtitleTranslator = {
    setMode: setMode,
    cycleMode: cycleMode,
    getMode: function () { return mode; },
    vocabulary: vocabulary,
    settings: settings,
    report: report,
    controllers: controllers,
    translator: translator,
    siteKey: siteKey,
    uiLanguage: function () { return LANG; },
    siteDisabled: siteDisabled,
    activeCorner: activeCorner,
    activeTheme: activeTheme,
    guessScriptLanguage: guessScriptLanguage,
    youtubeCaptions: youtubeCaptions,
    isProperNoun: isProperNoun,
    siteOverrides: siteOverrides,
    forgetSite: forgetSite,
    updateSetting: updateSetting,
    resetSettings: resetSettings,
    store: store,
    seenWords: seenWords,
    rareMet: rareMet,
    commonWords: commonWords,
    isRareForGloss: isRareForGloss,
    tokenize: tokenize,
    webPage: webPage,
    adSkip: adSkip,
    pageTranslate: pageTranslate
  };
  }

  store.init(boot);
})();
