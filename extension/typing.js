// Subtitle Translator 1.21 - "Typing translation": the controller (typing.js).
//
// The key (Alt+T by default, keymap.js, scope typing) in an allowed field replaces the
// text with its translation; the same key on an unchanged translation brings back the original. Auto mode:
// while the user types in a "message field" (typing-core.js messageLike), a line is shown above the field -
// the translation, a smaller back-translation, a language chip, "Off on this site"; Enter
// inserts the translation and sends it with a synthetic Enter (typing-write.js send); if the site does not
// accept it, this site works in two steps from then on. If the translation is not ready, failed or a pack is downloading,
// Enter sends NOTHING and the line says why; Esc hides the line until the next
// message, after that Enter is native. Shift/Ctrl/Alt/Meta+Enter and IME (isComposing, 229) are left
// alone; a held Enter repeating in a field where Enter is ours is swallowed. If the site's list is open
// (mention, emoji, command), Enter belongs to it. Long text (a document) is not auto-translated.
//
// Storage: chrome.storage.local['subtitle-translator:typing'] = { enabled, auto, from,
// to, sitesOff, twoStep, langs, recent }. No key - enabled: false (existing
// users: nothing changes until they turn it on in the popup). enabled: false, the site
// turned off entirely (subtitle-translator:sites) or typing turned off on the site (sitesOff) -
// not a single listener on the page except chrome.storage.onChanged. The host of an about:blank /
// srcdoc frame is the parent host (core.docHost); no host - do not start. If the extension context
// is gone (update, reload, disabled, removed) - detach for good: no line,
// no listeners, Enter belongs to the site. keydown is caught by typing-early.js (document_start), so that
// our window-capture runs before the site's listeners.
// Target language per chat: langs[hash of the chat key] (core.chatHash - no ids of people and
// channels stay in storage), otherwise to.
// Translation is the worker: type-translate (DeepL only with deepl: true from features.js
// 'deepl-user-text'), type-back (always Chrome); pack - sub-availability / sub-create /
// sub-progress. A pack is downloaded only on an explicit action (key, Enter, "Download").
//
// The line is its own shadow host <subtitle-translator-typing> (closed root), position
// fixed above the field (below it if there is no room above), it does not take focus from the field: buttons use
// mousedown.preventDefault. The look follows the 1.21 design sketch.

(function (root) {
  'use strict';

  var NS = root.SubtitleTyping = root.SubtitleTyping || {};
  if (NS.controller) return;
  var core = NS.core;
  var W = NS.write;
  var KM = root.SubtitleKeymap || null;
  if (!core || !W || typeof document === 'undefined' || !document.documentElement) return;
  if (typeof chrome === 'undefined' || !chrome.storage || !chrome.storage.local || !chrome.runtime) return;

  var KEY = 'subtitle-translator:typing';
  var SETTINGS_KEY = 'subtitle-translator:settings';
  var SITES_KEY = 'subtitle-translator:sites';
  var DEBOUNCE_MS = 350;        // Chrome on the device: typing pause
  var DEBOUNCE_DEEPL_MS = 700;  // DeepL: quota, less often
  var BUSY_SHOW_MS = 300;       // "Translating…" only if the translation takes longer
  var KEY_BUSY_MS = 500;        // the same after the key
  var SLOW_MS = 8000;           // this long without an answer or download progress - say what to do
  var PROGRESS_MS = 250;
  var DOWNLOAD_QUIET_MS = 45000;  // progress was there and stopped: on a slow network that is not a failure yet
  var DOWNLOAD_CAP_MS = 300000;   // this long without any progress - a refusal
  var BLUR_HIDE_MS = 150;
  var LANGS_MAX = 300;
  var RECENT_MAX = 3;
  var GAP = 8;
  var NARROW_PX = 420;
  var DETECT_MIN = 0.5;         // as in the worker (background.js typedSource)
  var LONG_CHARS = 1000;        // longer is not a message: auto does not translate it (the key does)
  var LONG_LINES = 15;
  var KEPT_TO_REMEMBER = 2;     // this many 'kept' in a row and the host is remembered as two-step

  var LANGS = ['en', 'ru', 'uk', 'pl', 'cs', 'sk', 'sl', 'hr', 'bg', 'ro', 'hu', 'el', 'de', 'nl', 'da', 'no', 'sv',
    'fi', 'lt', 'es', 'pt', 'fr', 'it', 'tr', 'ar', 'he', 'hi', 'bn', 'mr', 'ta', 'te', 'kn', 'th', 'vi', 'id', 'ja',
    'ko', 'zh', 'zh-Hant'];
  var UI_LANGS = ['en', 'uk', 'ru', 'es', 'de', 'pt', 'pl', 'cs', 'fr', 'it', 'tr', 'ja', 'ko', 'id', 'zh-CN', 'zh-TW'];

  /* ------------------------------------------------------------ strings */

  // {p} - the pair "RU→EN", {k} - the key from keymap.js.
  var STRINGS = {
    region: { en: 'Subtitle Translator: typing translation', uk: 'Subtitle Translator: переклад набору', ru: 'Subtitle Translator: перевод набора', es: 'Subtitle Translator: traducción al escribir', de: 'Subtitle Translator: Übersetzung beim Tippen', pt: 'Subtitle Translator: tradução ao digitar', pl: 'Subtitle Translator: tłumaczenie pisania', cs: 'Subtitle Translator: překlad psaní', fr: 'Subtitle Translator : traduction de la saisie', it: 'Subtitle Translator: traduzione della scrittura', tr: 'Subtitle Translator: yazarken çeviri', ja: 'Subtitle Translator: 入力の翻訳', ko: 'Subtitle Translator: 입력 번역', id: 'Subtitle Translator: terjemahan ketikan', 'zh-CN': 'Subtitle Translator：输入翻译', 'zh-TW': 'Subtitle Translator：輸入翻譯' },
    offSite: { en: 'Off on this site', uk: 'Вимк. на цьому сайті', ru: 'Выкл на этом сайте', es: 'Desactivar en este sitio', de: 'Auf dieser Seite aus', pt: 'Desligar neste site', pl: 'Wyłącz na tej stronie', cs: 'Vypnout na tomto webu', fr: 'Désactiver sur ce site', it: 'Disattiva su questo sito', tr: 'Bu sitede kapat', ja: 'このサイトでオフ', ko: '이 사이트에서 끄기', id: 'Matikan di situs ini', 'zh-CN': '在此网站关闭', 'zh-TW': '在此網站關閉' },
    offShort: { en: 'Off', uk: 'Вимк.', ru: 'Выкл', es: 'Desactivar', de: 'Aus', pt: 'Desligar', pl: 'Wyłącz', cs: 'Vypnout', fr: 'Désactiver', it: 'Disattiva', tr: 'Kapat', ja: 'オフ', ko: '끄기', id: 'Matikan', 'zh-CN': '关闭', 'zh-TW': '關閉' },
    back: { en: 'Back: ', uk: 'Назад: ', ru: 'Обратно: ', es: 'De vuelta: ', de: 'Zurück: ', pt: 'De volta: ', pl: 'Z powrotem: ', cs: 'Zpět: ', fr: 'Retour : ', it: 'Al contrario: ', tr: 'Geri: ', ja: '逆翻訳: ', ko: '역번역: ', id: 'Balik: ', 'zh-CN': '回译：', 'zh-TW': '回譯：' },
    busy: { en: 'Translating…', uk: 'Перекладає…', ru: 'Переводит…', es: 'Traduciendo…', de: 'Übersetzt…', pt: 'Traduzindo…', pl: 'Tłumaczy…', cs: 'Překládá…', fr: 'Traduction…', it: 'Traduzione…', tr: 'Çevriliyor…', ja: '翻訳中…', ko: '번역 중…', id: 'Menerjemahkan…', 'zh-CN': '正在翻译…', 'zh-TW': '正在翻譯…' },
    slow: { en: 'Waiting for Chrome’s translator. If it takes long, restart the browser or pick another language', uk: 'Чекаю на перекладач Chrome. Якщо довго - перезапусти браузер або обери іншу мову', ru: 'Жду переводчик Chrome. Если долго - перезапусти браузер или выбери другой язык', es: 'Esperando al traductor de Chrome. Si tarda, reinicia el navegador o elige otro idioma', de: 'Warte auf den Übersetzer von Chrome. Dauert es lange, starte den Browser neu oder wähl eine andere Sprache', pt: 'Aguardando o tradutor do Chrome. Se demorar, reinicie o navegador ou escolha outro idioma', pl: 'Czekam na tłumacza Chrome. Jeśli to trwa długo, uruchom ponownie przeglądarkę lub wybierz inny język', cs: 'Čekám na překladač Chromu. Když to trvá dlouho, restartuj prohlížeč nebo vyber jiný jazyk', fr: 'En attente du traducteur de Chrome. Si c’est long, redémarrez le navigateur ou choisissez une autre langue', it: 'In attesa del traduttore di Chrome. Se ci vuole troppo, riavvia il browser o scegli un’altra lingua', tr: 'Chrome çevirmeni bekleniyor. Uzun sürerse tarayıcıyı yeniden başlatın veya başka bir dil seçin', ja: 'Chrome の翻訳を待っています。長くかかる場合は、ブラウザを再起動するか別の言語を選んでください', ko: 'Chrome 번역기를 기다리는 중입니다. 오래 걸리면 브라우저를 다시 시작하거나 다른 언어를 선택하세요', id: 'Menunggu penerjemah Chrome. Jika lama, mulai ulang browser atau pilih bahasa lain', 'zh-CN': '正在等待 Chrome 翻译器。如果等待太久,请重启浏览器或选择其他语言', 'zh-TW': '正在等待 Chrome 翻譯。如果等太久，請重新啟動瀏覽器或選擇其他語言' },
    same: { en: 'Already in {l}', uk: 'Уже потрібною мовою: {l}', ru: 'Уже на нужном языке: {l}', es: 'Ya está en {l}', de: 'Schon auf {l}', pt: 'Já está em {l}', pl: 'Już w tym języku: {l}', cs: 'Už je v tomto jazyce: {l}', fr: 'Déjà en {l}', it: 'Già in {l}', tr: 'Zaten bu dilde: {l}', ja: 'すでに{l}です', ko: '이미 {l}입니다', id: 'Sudah dalam bahasa {l}', 'zh-CN': '已经是{l}', 'zh-TW': '已經是{l}' },
    changeLang: { en: 'Change language', uk: 'Змінити мову', ru: 'Сменить язык', es: 'Cambiar idioma', de: 'Sprache ändern', pt: 'Mudar idioma', pl: 'Zmień język', cs: 'Změnit jazyk', fr: 'Changer de langue', it: 'Cambia lingua', tr: 'Dili değiştir', ja: '言語を変更', ko: '언어 변경', id: 'Ganti bahasa', 'zh-CN': '更改语言', 'zh-TW': '變更語言' },
    createFailed: { en: 'Chrome could not start this translation - pick another language or restart the browser', uk: 'Chrome не зміг увімкнути цей переклад - обери іншу мову або перезапусти браузер', ru: 'Chrome не смог включить этот перевод - выбери другой язык или перезапусти браузер', es: 'Chrome no pudo iniciar esta traducción - elige otro idioma o reinicia el navegador', de: 'Chrome konnte diese Übersetzung nicht starten - wähl eine andere Sprache oder starte den Browser neu', pt: 'O Chrome não conseguiu iniciar esta tradução - escolha outro idioma ou reinicie o navegador', pl: 'Chrome nie uruchomił tego tłumaczenia - wybierz inny język lub uruchom ponownie przeglądarkę', cs: 'Chrome tento překlad nespustil - vyber jiný jazyk nebo restartuj prohlížeč', fr: 'Chrome n’a pas pu lancer cette traduction - choisissez une autre langue ou redémarrez le navigateur', it: 'Chrome non è riuscito ad avviare questa traduzione - scegli un’altra lingua o riavvia il browser', tr: 'Chrome bu çeviriyi başlatamadı - başka bir dil seçin veya tarayıcıyı yeniden başlatın', ja: 'Chrome はこの翻訳を開始できませんでした - 別の言語を選ぶかブラウザを再起動してください', ko: 'Chrome에서 이 번역을 시작하지 못했습니다 - 다른 언어를 선택하거나 브라우저를 다시 시작하세요', id: 'Chrome tidak bisa memulai terjemahan ini - pilih bahasa lain atau mulai ulang browser', 'zh-CN': 'Chrome 未能启动此翻译 - 请选择其他语言或重启浏览器', 'zh-TW': 'Chrome 無法啟動此翻譯 - 請選擇其他語言或重新啟動瀏覽器' },
    needPack: { en: 'Language pack {p} needed', uk: 'Потрібен мовний пакет {p}', ru: 'Нужен языковой пакет {p}', es: 'Falta el paquete de idioma {p}', de: 'Sprachpaket {p} nötig', pt: 'Precisa do pacote de idioma {p}', pl: 'Potrzebny pakiet językowy {p}', cs: 'Je potřeba jazykový balíček {p}', fr: 'Pack de langue {p} requis', it: 'Serve il pacchetto lingua {p}', tr: '{p} dil paketi gerekli', ja: '言語パック {p} が必要です', ko: '언어 팩 {p} 필요', id: 'Perlu paket bahasa {p}', 'zh-CN': '需要语言包 {p}', 'zh-TW': '需要語言套件 {p}' },
    download: { en: 'Download', uk: 'Завантажити', ru: 'Скачать', es: 'Descargar', de: 'Laden', pt: 'Baixar', pl: 'Pobierz', cs: 'Stáhnout', fr: 'Télécharger', it: 'Scarica', tr: 'İndir', ja: 'ダウンロード', ko: '다운로드', id: 'Unduh', 'zh-CN': '下载', 'zh-TW': '下載' },
    downloading: { en: 'Downloading {p}…', uk: 'Завантажую {p}…', ru: 'Скачиваю {p}…', es: 'Descargando {p}…', de: 'Lade {p}…', pt: 'Baixando {p}…', pl: 'Pobieram {p}…', cs: 'Stahuji {p}…', fr: 'Téléchargement {p}…', it: 'Scarico {p}…', tr: '{p} indiriliyor…', ja: '{p} をダウンロード中…', ko: '{p} 다운로드 중…', id: 'Mengunduh {p}…', 'zh-CN': '正在下载 {p}…', 'zh-TW': '正在下載 {p}…' },
    failed: { en: 'Failed - Enter will send nothing', uk: 'Не вдалося - Enter нічого не надішле', ru: 'Не удалось - Enter ничего не отправит', es: 'Error - Enter no enviará nada', de: 'Fehlgeschlagen - Enter sendet nichts', pt: 'Falhou - Enter não envia nada', pl: 'Nie udało się - Enter nic nie wyśle', cs: 'Nepovedlo se - Enter nic neodešle', fr: 'Échec - Entrée n’enverra rien', it: 'Non riuscito - Invio non manderà nulla', tr: 'Olmadı - Enter hiçbir şey göndermez', ja: '失敗 - Enter では何も送信されません', ko: '실패 - Enter로 아무것도 보내지 않습니다', id: 'Gagal - Enter tidak mengirim apa pun', 'zh-CN': '失败 - 按 Enter 不会发送任何内容', 'zh-TW': '失敗 - 按 Enter 不會送出任何內容' },
    notReady: { en: 'Translation not ready - Enter sent nothing', uk: 'Переклад ще не готовий - Enter нічого не надіслав', ru: 'Перевод ещё не готов - Enter ничего не отправил', es: 'La traducción no está lista - Enter no envió nada', de: 'Übersetzung noch nicht fertig - Enter hat nichts gesendet', pt: 'Tradução ainda não pronta - Enter não enviou nada', pl: 'Tłumaczenie jeszcze niegotowe - Enter nic nie wysłał', cs: 'Překlad ještě není hotový - Enter nic neodeslal', fr: 'Traduction pas prête - Entrée n’a rien envoyé', it: 'Traduzione non pronta - Invio non ha mandato nulla', tr: 'Çeviri hazır değil - Enter hiçbir şey göndermedi', ja: '翻訳がまだです - Enter では何も送信していません', ko: '번역이 아직 준비되지 않음 - Enter로 아무것도 보내지 않음', id: 'Terjemahan belum siap - Enter tidak mengirim apa pun', 'zh-CN': '翻译尚未完成 - Enter 未发送任何内容', 'zh-TW': '翻譯尚未完成 - Enter 未送出任何內容' },
    failHint: { en: '{k} - try again, Esc - send as is.', uk: '{k} - ще раз, Esc - надіслати як є.', ru: '{k} - ещё раз, Esc - отправить как есть.', es: '{k}: reintentar, Esc: enviar tal cual.', de: '{k} - noch mal, Esc - so senden.', pt: '{k} - tentar de novo, Esc - enviar como está.', pl: '{k} - jeszcze raz, Esc - wyślij bez zmian.', cs: '{k} - znovu, Esc - odeslat beze změny.', fr: '{k} : réessayer, Échap : envoyer tel quel.', it: '{k}: riprova, Esc: invia così.', tr: '{k} - tekrar dene, Esc - olduğu gibi gönder.', ja: '{k}: もう一度、Esc: そのまま送信。', ko: '{k}: 다시 시도, Esc: 그대로 보내기.', id: '{k} - coba lagi, Esc - kirim apa adanya.', 'zh-CN': '{k}：重试，Esc：按原文发送。', 'zh-TW': '{k}：重試，Esc：按原文送出。' },
    failedPlain: { en: 'Could not translate', uk: 'Не вдалося перекласти', ru: 'Не удалось перевести', es: 'No se pudo traducir', de: 'Übersetzung fehlgeschlagen', pt: 'Não foi possível traduzir', pl: 'Nie udało się przetłumaczyć', cs: 'Nepodařilo se přeložit', fr: 'Traduction impossible', it: 'Impossibile tradurre', tr: 'Çevrilemedi', ja: '翻訳できませんでした', ko: '번역하지 못했습니다', id: 'Gagal menerjemahkan', 'zh-CN': '无法翻译', 'zh-TW': '無法翻譯' },
    retryHint: { en: '{k} - try again.', uk: '{k} - ще раз.', ru: '{k} - ещё раз.', es: '{k}: reintentar.', de: '{k} - noch mal.', pt: '{k} - tentar de novo.', pl: '{k} - jeszcze raz.', cs: '{k} - znovu.', fr: '{k} : réessayer.', it: '{k}: riprova.', tr: '{k} - tekrar dene.', ja: '{k}: もう一度。', ko: '{k}: 다시 시도.', id: '{k} - coba lagi.', 'zh-CN': '{k}：重试。', 'zh-TW': '{k}：重試。' },
    richHint: { en: 'Enter - send as is.', uk: 'Enter - надіслати як є.', ru: 'Enter - отправить как есть.', es: 'Enter: enviar tal cual.', de: 'Enter - so senden.', pt: 'Enter - enviar como está.', pl: 'Enter - wyślij bez zmian.', cs: 'Enter - odeslat beze změny.', fr: 'Entrée : envoyer tel quel.', it: 'Invio: invia così.', tr: 'Enter - olduğu gibi gönder.', ja: 'Enter: そのまま送信。', ko: 'Enter: 그대로 보내기.', id: 'Enter - kirim apa adanya.', 'zh-CN': 'Enter：按原文发送。', 'zh-TW': 'Enter：按原文送出。' },
    escHint: { en: 'Esc - send as is.', uk: 'Esc - надіслати як є.', ru: 'Esc - отправить как есть.', es: 'Esc: enviar tal cual.', de: 'Esc - so senden.', pt: 'Esc - enviar como está.', pl: 'Esc - wyślij bez zmian.', cs: 'Esc - odeslat beze změny.', fr: 'Échap : envoyer tel quel.', it: 'Esc: invia così.', tr: 'Esc - olduğu gibi gönder.', ja: 'Esc: そのまま送信。', ko: 'Esc: 그대로 보내기.', id: 'Esc - kirim apa adanya.', 'zh-CN': 'Esc：按原文发送。', 'zh-TW': 'Esc：按原文送出。' },
    noEngine: { en: 'No on-device translator in this browser', uk: 'У цьому браузері немає перекладача на пристрої', ru: 'В этом браузере нет перевода на устройстве', es: 'Este navegador no tiene traductor local', de: 'Dieser Browser hat keinen lokalen Übersetzer', pt: 'Este navegador não tem tradutor local', pl: 'Ta przeglądarka nie ma tłumacza na urządzeniu', cs: 'Tento prohlížeč nemá překladač v zařízení', fr: 'Pas de traducteur local dans ce navigateur', it: 'Questo browser non ha un traduttore locale', tr: 'Bu tarayıcıda cihaz içi çevirmen yok', ja: 'このブラウザには端末内翻訳がありません', ko: '이 브라우저에는 기기 내 번역기가 없습니다', id: 'Browser ini tidak punya penerjemah di perangkat', 'zh-CN': '此浏览器没有本地翻译', 'zh-TW': '此瀏覽器沒有本機翻譯' },
    unavailable: { en: 'Chrome cannot translate {p}', uk: 'Chrome не перекладає {p}', ru: 'Chrome не переводит {p}', es: 'Chrome no traduce {p}', de: 'Chrome übersetzt {p} nicht', pt: 'O Chrome não traduz {p}', pl: 'Chrome nie tłumaczy {p}', cs: 'Chrome nepřekládá {p}', fr: 'Chrome ne traduit pas {p}', it: 'Chrome non traduce {p}', tr: 'Chrome {p} çevirmiyor', ja: 'Chrome は {p} を翻訳できません', ko: 'Chrome은 {p}를 번역하지 못합니다', id: 'Chrome tidak menerjemahkan {p}', 'zh-CN': 'Chrome 无法翻译 {p}', 'zh-TW': 'Chrome 無法翻譯 {p}' },
    twoStep: { en: 'Translation inserted. Enter - send', uk: 'Переклад вставлено. Enter - надіслати', ru: 'Перевод вставлен. Enter - отправить', es: 'Traducción insertada. Enter: enviar', de: 'Übersetzung eingefügt. Enter - senden', pt: 'Tradução inserida. Enter - enviar', pl: 'Tłumaczenie wstawione. Enter - wyślij', cs: 'Překlad vložen. Enter - odeslat', fr: 'Traduction insérée. Entrée : envoyer', it: 'Traduzione inserita. Invio: invia', tr: 'Çeviri eklendi. Enter - gönder', ja: '翻訳を挿入しました。Enter: 送信', ko: '번역을 넣었습니다. Enter: 보내기', id: 'Terjemahan dimasukkan. Enter - kirim', 'zh-CN': '已插入译文。Enter：发送', 'zh-TW': '已插入譯文。Enter：送出' },
    insertFailed: { en: 'Could not insert', uk: 'Не вдалося вставити', ru: 'Не удалось вставить', es: 'No se pudo insertar', de: 'Einfügen fehlgeschlagen', pt: 'Não foi possível inserir', pl: 'Nie udało się wstawić', cs: 'Nepodařilo se vložit', fr: 'Insertion impossible', it: 'Impossibile inserire', tr: 'Eklenemedi', ja: '挿入できませんでした', ko: '넣지 못했습니다', id: 'Gagal memasukkan', 'zh-CN': '无法插入', 'zh-TW': '無法插入' },
    copy: { en: 'Copy translation', uk: 'Копіювати переклад', ru: 'Скопировать перевод', es: 'Copiar traducción', de: 'Übersetzung kopieren', pt: 'Copiar tradução', pl: 'Kopiuj tłumaczenie', cs: 'Kopírovat překlad', fr: 'Copier la traduction', it: 'Copia traduzione', tr: 'Çeviriyi kopyala', ja: '翻訳をコピー', ko: '번역 복사', id: 'Salin terjemahan', 'zh-CN': '复制译文', 'zh-TW': '複製譯文' },
    copied: { en: 'Copied', uk: 'Скопійовано', ru: 'Скопировано', es: 'Copiado', de: 'Kopiert', pt: 'Copiado', pl: 'Skopiowano', cs: 'Zkopírováno', fr: 'Copié', it: 'Copiato', tr: 'Kopyalandı', ja: 'コピーしました', ko: '복사됨', id: 'Disalin', 'zh-CN': '已复制', 'zh-TW': '已複製' },
    tall: { en: '{k} - insert', uk: '{k} - вставити', ru: '{k} - вставить', es: '{k}: insertar', de: '{k} - einfügen', pt: '{k} - inserir', pl: '{k} - wstaw', cs: '{k} - vložit', fr: '{k} : insérer', it: '{k}: inserisci', tr: '{k} - ekle', ja: '{k}: 挿入', ko: '{k}: 넣기', id: '{k} - masukkan', 'zh-CN': '{k}：插入', 'zh-TW': '{k}：插入' },
    noSource: { en: 'Could not tell the language of the text', uk: 'Не зрозумів, якою мовою текст', ru: 'Не понял, на каком языке текст', es: 'No reconocí el idioma del texto', de: 'Sprache des Textes nicht erkannt', pt: 'Não reconheci o idioma do texto', pl: 'Nie rozpoznano języka tekstu', cs: 'Nepoznal jsem jazyk textu', fr: 'Langue du texte non reconnue', it: 'Non ho riconosciuto la lingua del testo', tr: 'Metnin dili anlaşılamadı', ja: 'テキストの言語がわかりません', ko: '텍스트의 언어를 알 수 없습니다', id: 'Bahasa teks tidak dikenali', 'zh-CN': '无法识别文本的语言', 'zh-TW': '無法辨識文字的語言' },
    pickSource: { en: 'From which language?', uk: 'З якої мови?', ru: 'С какого языка?', es: '¿De qué idioma?', de: 'Aus welcher Sprache?', pt: 'De qual idioma?', pl: 'Z jakiego języka?', cs: 'Z jakého jazyka?', fr: 'Depuis quelle langue ?', it: 'Da quale lingua?', tr: 'Hangi dilden?', ja: '元の言語は？', ko: '어느 언어에서?', id: 'Dari bahasa apa?', 'zh-CN': '从哪种语言？', 'zh-TW': '從哪種語言？' },
    srcMenu: { en: 'Language of this message', uk: 'Мова цього повідомлення', ru: 'Язык этого сообщения', es: 'Idioma de este mensaje', de: 'Sprache dieser Nachricht', pt: 'Idioma desta mensagem', pl: 'Język tej wiadomości', cs: 'Jazyk této zprávy', fr: 'Langue de ce message', it: 'Lingua di questo messaggio', tr: 'Bu mesajın dili', ja: 'このメッセージの言語', ko: '이 메시지의 언어', id: 'Bahasa pesan ini', 'zh-CN': '此消息的语言', 'zh-TW': '此訊息的語言' },
    langMenu: { en: 'Translation language for this chat', uk: 'Мова перекладу для цього чату', ru: 'Язык перевода для этого чата', es: 'Idioma de traducción para este chat', de: 'Übersetzungssprache für diesen Chat', pt: 'Idioma de tradução deste chat', pl: 'Język tłumaczenia dla tego czatu', cs: 'Jazyk překladu pro tento chat', fr: 'Langue de traduction pour ce chat', it: 'Lingua di traduzione per questa chat', tr: 'Bu sohbet için çeviri dili', ja: 'このチャットの翻訳先の言語', ko: '이 채팅의 번역 언어', id: 'Bahasa terjemahan untuk obrolan ini', 'zh-CN': '此聊天的翻译语言', 'zh-TW': '此聊天的翻譯語言' }
  };

  var uiLang = browserUiLang();

  function browserUiLang() {
    try {
      var raw = String((chrome.i18n && chrome.i18n.getUILanguage && chrome.i18n.getUILanguage()) || navigator.language || 'en').toLowerCase();
      if (/^zh(?:[-_]|$)/.test(raw)) return !/[-_]hans(?:[-_]|$)/.test(raw) && /[-_](hant|tw|hk|mo)(?:[-_]|$)/.test(raw) ? 'zh-TW' : 'zh-CN';
      var m = /^(uk|ru|es|de|pt|pl|cs|fr|it|tr|ja|ko|id|in)(?:[-_]|$)/.exec(raw);
      if (!m) return 'en';
      return m[1] === 'in' ? 'id' : m[1];
    } catch (e) { return 'en'; }
  }

  function T(key, vars) {
    var row = STRINGS[key] || {};
    var s = row[uiLang] || row.en || key;
    if (typeof SubtitleKeymap !== 'undefined' && SubtitleKeymap.isEdge) s = SubtitleKeymap.edgeText(s, uiLang);
    if (vars) s = s.replace(/\{(\w)\}/g, function (all, k) { return vars[k] != null ? vars[k] : all; });
    return s;
  }

  /* ------------------------------------------------------------ state */

  var cfg = null;          // normalized typing
  var sitesMap = null;     // subtitle-translator:sites
  var keymap = KM ? KM.defaults() : { typeTranslate: 'Alt+KeyT', typeAuto: '' };
  var loaded = false;
  var attached = false;
  var dead = false;             // the extension context is gone: never start again
  var early = NS.early || null; // typing-early.js: window keydown capture from document_start
  var pairs = new WeakMap();    // field -> { original, translated }
  var picks = new WeakMap();    // field -> "from" language picked after no-source (until sending)
  var avail = {};               // 'src|tgt' -> 'available' (answer for the session)
  var downloads = {};           // 'src|tgt' -> { pct }
  var detectCache = {};
  var seq = 0;
  var job = null;               // { seq, field, text, tgt, pending, result, error, need }
  var debounceTimer = 0;
  var busyTimer = 0;
  var blurTimer = 0;
  var slowTimer = 0;
  var barField = null;          // the field that has the line
  var lastText = null;
  var escaped = false;          // Esc: the line is hidden until the next message
  var writing = 0;              // our own write into the field: its input events are not new edits
  var replaced = 0;             // how many times we wrote into the field (for tests)
  var hotkeys = 0;              // key press in progress
  var keyRuns = new WeakMap();  // field -> last key press: the language was changed on the way, so the earlier one does not write into the field
  var busyFields = new WeakSet();
  var keptRow = {};             // host -> how many times in a row the site did not accept a synthetic Enter
  var observer = null;
  var view = { state: 'hidden', visible: false };

  // Default to - the same rule as in the worker on install (background.js
  // typingDefaults): es only with an English UI and no non-English browser languages.
  function defaultsCfg() {
    var langs = [];
    try { langs = Array.prototype.slice.call(navigator.languages || []); } catch (e) { langs = []; }
    var english = uiLang === 'en' && !langs.some(function (l) { return base(l) && base(l) !== 'en'; });
    return { enabled: false, auto: false, from: 'auto', to: english ? 'es' : 'en', sitesOff: {}, twoStep: {}, langs: {}, recent: [] };
  }

  function obj(v) { return v && typeof v === 'object' && !Array.isArray(v) ? v : {}; }

  function normCfg(raw) {
    var d = defaultsCfg();
    if (!raw || typeof raw !== 'object') return d;
    return {
      enabled: raw.enabled === true,
      auto: raw.auto === true,
      from: typeof raw.from === 'string' && raw.from ? raw.from : 'auto',
      to: typeof raw.to === 'string' && raw.to ? raw.to : d.to,
      sitesOff: obj(raw.sitesOff),
      twoStep: obj(raw.twoStep),
      langs: obj(raw.langs),
      recent: Array.isArray(raw.recent) ? raw.recent.filter(function (c) { return typeof c === 'string'; }) : []
    };
  }

  function host() { return core.docHost(document); }

  function siteHosts() {
    var h = host();
    if (!h) return [];
    var out = [h];
    var parts = h.split('.');
    while (parts.length > 2) { parts.shift(); out.push(parts.join('.')); }
    return out;
  }

  function siteAllOff() {
    if (!sitesMap) return false;
    return siteHosts().some(function (h) { return !!sitesMap[h]; });
  }

  function flag(name) {
    return typeof root.isProFeatureEnabled === 'function' && root.isProFeatureEnabled(name) === true;
  }

  function shouldAttach() {
    return !dead && !!cfg && cfg.enabled && !!host() && !siteAllOff() && !cfg.sitesOff[host()];
  }

  function autoOn() { return attached && cfg.auto && flag('typing-auto'); }

  function useDeepl() { return flag('deepl-user-text'); }

  function chatTgt() {
    var h = core.chatHash(location);
    var code = h && cfg.langs[h];
    return typeof code === 'string' && code ? code : cfg.to;
  }

  function pairLabel(src, tgt) { return langShort(src) + '→' + langShort(tgt); }

  function langShort(code) {
    if (!code || code === 'auto') return '…';
    if (code === 'zh-Hant') return 'ZH-TW';
    return String(code).split('-')[0].toUpperCase();
  }

  function langName(code) {
    try {
      var n = new Intl.DisplayNames([code], { type: 'language' }).of(code);
      if (n) return n.charAt(0).toLocaleUpperCase(code) + n.slice(1);
    } catch (e) { /* old engine */ }
    return code;
  }

  // Language name in the UI language - in the line about the text; the language list keeps the native name.
  function uiName(code) {
    try { return new Intl.DisplayNames([uiLang], { type: 'language' }).of(code) || code; } catch (e) { return code; }
  }

  function keyLabel(id) {
    var combo = keymap[id] || '';
    return KM && combo ? KM.label(combo) : (combo ? combo.replace(/Key([A-Z])/, '$1') : '');
  }

  /* ------------------------------------------------------------ worker */

  // sub-create - no limit here: startDownload keeps its own, counted from the last download progress.
  var TIMEOUTS = { 'sub-create': 0, 'sub-detect': 130000 };

  function bg(msg) {
    return new Promise(function (resolve, reject) {
      if (!alive()) { orphan(); return reject(new Error('orphaned')); }
      var done = false;
      var cap = TIMEOUTS[msg.kind] === undefined ? 30000 : TIMEOUTS[msg.kind];
      var timer = cap && setTimeout(function () { if (!done) { done = true; reject(new Error('timeout')); } }, cap);
      function finish(fn, arg) { if (done) return; done = true; clearTimeout(timer); fn(arg); }
      try {
        chrome.runtime.sendMessage(msg, function (res) {
          var le = chrome.runtime.lastError;
          if (le) { if (!alive()) orphan(); return finish(reject, new Error(le.message || 'no worker')); }
          if (!res || res.ok !== true) return finish(reject, wireError(res && res.error || 'no answer', msg));
          finish(resolve, res.value);
        });
      } catch (e) { orphanIf(e); finish(reject, e); }
    });
  }

  // The extension was updated, reloaded, disabled or removed while the tab is open: Chrome
  // does not inject the content script again, so this one is orphaned (chrome.runtime.id is empty, calls
  // throw "Extension context invalidated"). Detach once and for good. If there was no id
  // from the start (chrome.* stub on test pages), it is an orphan only on such a refusal.
  var hadId = alive();
  function alive() {
    try { return !!(chrome.runtime && chrome.runtime.id) || hadId === false; } catch (e) { return false; }
  }

  function orphanIf(e) {
    if (!alive() || /context invalidated/i.test(String(e && e.message || e))) orphan();
  }

  function orphan() {
    if (dead) return;
    dead = true;
    detach();
    hide();
    if (early) { early.release(); early = null; }
    try { chrome.storage.onChanged.removeListener(onStorage); } catch (e) { /* no context */ }
  }

  // Worker refusals as a string: need-pack:<src>-<tgt> (the pair's pack is not downloaded and download: true
  // is absent) -> code need-pack with the pair; no-source ("auto" language not detected) -> code no-source.
  function wireError(text, msg) {
    text = String(text);
    var m = /^need-pack:(.+)$/.exec(text);
    if (m) {
      var pair = m[1], tgt = msg && msg.tgt ? String(msg.tgt) : '';
      var src = tgt && pair.slice(-tgt.length - 1) === '-' + tgt ? pair.slice(0, -tgt.length - 1) : pair.split('-')[0];
      return err('need-pack', { src: src, tgt: tgt || pair.slice(src.length + 1) });
    }
    return err(text);
  }

  // typing-core in xml mode gives a string where protected parts are <x>…</x> and the text outside them is
  // escaped; the worker takes it as is (decodes entities itself, once) and answers with
  // raw text outside <x>, the <x>…</x> pieces exactly as they came. The core needs the same form
  // it sent: escape outside the pieces sent. Pieces are found as strings (the order
  // may change), not by parsing tags: a "<x>" the user typed next to a piece is text.
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function fromWire(out, sent) {
    var spans = String(sent).split(/(<x>[\s\S]*?<\/x>)/).filter(function (p, i) { return i % 2; });
    var rest = String(out), res = '';
    for (;;) {
      var at = -1, k = -1;
      spans.forEach(function (sp, i) {
        var n = rest.indexOf(sp);
        if (n !== -1 && (at === -1 || n < at || (n === at && sp.length > spans[k].length))) { at = n; k = i; }
      });
      if (k === -1) break;
      res += esc(rest.slice(0, at)) + spans[k];
      rest = rest.slice(at + spans[k].length);
      spans.splice(k, 1);
    }
    return res + esc(rest);
  }

  function detect(text) {
    if (Object.prototype.hasOwnProperty.call(detectCache, text)) return Promise.resolve(detectCache[text]);
    return bg({ kind: 'sub-detect', text: text }).then(function (list) {
      detectCache[text] = Array.isArray(list) ? list : [];
      return detectCache[text];
    });
  }

  function topLang(list) {
    var top = null;
    (list || []).forEach(function (r) { if (r && r.detectedLanguage && (!top || r.confidence > top.confidence)) top = r; });
    // not sure - do not guess: the worker decides itself or refuses with no-source (same threshold)
    return top && top.detectedLanguage !== 'und' && top.confidence >= DETECT_MIN ? String(top.detectedLanguage) : '';
  }

  function base(code) { return String(code || '').toLowerCase().split('-')[0]; }

  function err(code, extra) {
    var e = new Error(code);
    e.code = code;
    if (extra) for (var k in extra) e[k] = extra[k];
    return e;
  }

  // Translate the field text. -> Promise<{ same } | { text, engine, src, tgt }>; refusals:
  // need-pack {src, tgt} (pack not downloaded, no gesture), no-source (text language not understood -
  // the user picks "from"), unavailable, no-engine, other.
  // gesture - key/Enter/button: then the pack is downloaded right away. pick - the "from" language
  // the user picked for this message (after no-source).
  function translateField(text, tgt, gesture, onDownload, onSrc, pick) {
    var from = pick || cfg.from;
    return core.sameLanguage(text, tgt, detect).then(function (plan) {
      if (!plan.translate) return { same: true };
      var srcP = from && from !== 'auto' ? Promise.resolve(from)
        : detect(core.mask(text).text.replace(/⟦\d+⟧/g, ' ')).then(topLang, function () { return ''; });
      return srcP.then(function (src) {
        if (src && base(src) === base(tgt)) return { same: true };
        if (src && onSrc) onSrc(src);
        return pack(src, tgt, gesture, onDownload).then(function () {
          return run(src).catch(function (e) {
            // The worker detected the language and its pack is missing: on a gesture - download and try again.
            if (!e || e.code !== 'need-pack' || !gesture || !e.src || e.src === src) throw e;
            if (onSrc) onSrc(e.src);
            if (onDownload) onDownload(e.src, e.tgt);
            return startDownload(e.src, e.tgt).then(function () { return run(e.src); });
          });
        });
      });
    });

    function run(src) {
      var engine = 'chrome';
      var found = src;
      var allSame = true;
      var deepl = useDeepl();
      return core.translateStyled(text, {
        tgt: tgt,
        xml: true,
        translate: function (s) {
          return bg({ kind: 'type-translate', text: s, src: src || from || 'auto', tgt: tgt, deepl: deepl === true }).then(function (r) {
            if (!r || typeof r.text !== 'string') throw err('empty');
            if (r.engine === 'deepl') engine = 'deepl';
            if (r.src && r.src !== 'und') found = r.src;
            if (!r.same) allSame = false;
            return fromWire(r.text, s);
          });
        }
      }).then(function (out) {
        if (out.skipped || allSame) return { same: true };
        return { text: out.text, engine: engine, src: found, tgt: tgt };
      });
    }
  }

  function backTranslate(text, src, tgt) {
    if (!src) return Promise.resolve('');
    return core.translateStyled(text, {
      tgt: src,
      xml: true,
      translate: function (s) {
        return bg({ kind: 'type-back', text: s, src: tgt, tgt: src }).then(function (r) {
          if (typeof r !== 'string') throw err('empty');
          return fromWire(r, s);
        });
      }
    }).then(function (out) { return out.text; }, function () { return ''; });
  }

  // Pair pack: present - right away; downloading - wait; needed and there is a gesture - download; no gesture - need-pack.
  function pack(src, tgt, gesture, onDownload) {
    if (!src) return Promise.resolve();
    var k = src + '|' + tgt;
    if (avail[k] === 'available') return Promise.resolve();
    if (downloads[k]) { if (onDownload) onDownload(src, tgt); return downloads[k].promise; }
    return bg({ kind: 'sub-availability', src: src, tgt: tgt }).then(function (a) {
      if (a === 'available') { avail[k] = a; return; }
      if (a === 'unsupported') throw err('no-engine');
      if (a === 'unavailable') throw err('unavailable', { src: src, tgt: tgt });
      if (!gesture) throw err('need-pack', { src: src, tgt: tgt });
      if (onDownload) onDownload(src, tgt);
      return startDownload(src, tgt);
    });
  }

  function startDownload(src, tgt) {
    var k = src + '|' + tgt;
    if (downloads[k]) return downloads[k].promise;
    var d = { pct: null, src: src, tgt: tgt, moved: Date.now() };
    var at = null;               // raw progress: a fraction of a percent is progress too
    var cap = 0, done, fail;
    var show = function () {
      if (downloads[k] === d && view.state === 'downloading') render(Object.assign({}, view, downloadView(d)));
    };
    function beat() {
      d.moved = Date.now();
      clearTimeout(cap);
      cap = setTimeout(function () { stop(d.failed = err('create-failed')); }, DOWNLOAD_CAP_MS);
    }
    function open() {
      downloads[k] = d;
      d.failed = null;
      d.promise = new Promise(function (ok, no) { done = ok; fail = no; });
      d.promise.catch(function () { /* whoever waits shows the refusal */ });
      beat();
    }
    function stop(e) {
      clearTimeout(cap);
      if (downloads[k] === d) delete downloads[k];
      if (e) fail(e); else done();
    }
    // The time-out is on screen, but the download came back to life or finished: it is no longer true.
    function late() {
      var e = d.failed;
      d.failed = null;
      if (!job || job.error !== e) return;
      job.error = null;
      job.enter = false;           // Enter was pressed long ago: do not send on our own any more
      if (autoOn()) runJob(job, true); else hide();
    }
    open();
    var poll = setInterval(function () {
      if (Date.now() - d.moved > 2 * DOWNLOAD_CAP_MS) { clearInterval(poll); return; }
      bg({ kind: 'sub-progress', src: src, tgt: tgt }).then(function (p) {
        if (typeof p === 'number' && isFinite(p) && p !== at) {
          at = p;
          d.pct = Math.max(0, Math.min(100, Math.round(p)));
          if (!d.failed) beat();
          else if (!downloads[k]) { var was = d.failed; open(); d.failed = was; late(); }
        }
        show();
      }, show);
    }, PROGRESS_MS);
    bg({ kind: 'sub-create', src: src, tgt: tgt }).then(function () {
      clearInterval(poll);
      avail[k] = 'available';
      if (d.failed) late(); else stop();
    }, function (e) {
      clearInterval(poll);
      if (!d.failed) stop(err(e.message === 'unsupported' ? 'no-engine' : 'create-failed'));   // Chrome's words do not go to the screen
    });
    return d.promise;
  }

  function downloadView(d) {
    var note = T('downloading', { p: pairLabel(d.src, d.tgt) });
    if (d.pct != null) note += ' ' + d.pct + ' %';
    // no progress for long (or none at all) - do not stay silent: the download may have stalled
    var slow = d.moved && Date.now() - d.moved > (d.pct == null ? SLOW_MS : DOWNLOAD_QUIET_MS);
    return { state: 'downloading', note: note, pct: d.pct, act: null, hint: slow ? T('slow') : '' };
  }

  /* ------------------------------------------------------------ auto mode */

  function fieldOk(f) {
    if (!f) return null;
    var k = core.fieldKind(f, { host: host() });
    return k.ok ? k : null;
  }

  function msgLike(f) {
    var h = 0;
    try { h = f.getBoundingClientRect().height; } catch (e) { h = 0; }
    return core.messageLike(f, { height: h, host: host() });
  }

  // The field text changed (or the field got focus).
  function changed(f, force) {
    if (!attached || !f) return;
    // an excluded field (password, e-mail, phone, code...) is not read at all, not even to hide the line
    if (!fieldOk(f)) return;
    var text = W.read(f);
    if (!force && f === barField && text === lastText) return;
    var untouched = text === lastText;
    lastText = text;
    var p = pairs.get(f);
    if (p && !writing && !core.sameText(text, p.translated)) pairs.delete(f);
    if (!core.normText(text)) {
      // the field is empty: the message was sent or erased - Esc no longer applies
      escaped = false;
      picks.delete(f);
      cancelJob();
      if (f === barField) hide();
      return;
    }
    if (writing) return;
    if (!autoOn()) {
      // without auto the line lives only to answer the key: a new edit removes it, a settings
      // write (same text and language) does not
      if (untouched && view.lang && view.lang.tgt === chatTgt()) return;
      if (f === barField && view.visible && view.state !== 'downloading') hide();
      return;
    }
    if (tooLong(text)) {
      // a document, not a message: do not send the whole text to the worker on every pause (the key does)
      cancelJob();
      if (f === barField) hide();
      return;
    }
    var ml = msgLike(f);
    if (!ml.show) { if (f === barField) hide(); return; }
    setBarField(f);
    if (escaped) return;
    if (p && core.sameText(text, p.translated)) return; // our translation is in the field: the line as is
    schedule(f, text, ml);
  }

  function tooLong(text) {
    return text.length > LONG_CHARS || text.split('\n').length > LONG_LINES;
  }

  function cancelJob() {
    seq++;
    job = null;
    clearTimeout(debounceTimer);
    clearTimeout(busyTimer);
    clearTimeout(slowTimer);
    slowTimer = 0;
  }

  function schedule(f, text, ml) {
    var tgt = chatTgt();
    if (job && job.field === f && job.text === text && job.tgt === tgt && (job.pending || job.result || job.error || job.need)) {
      showJob(ml);
      return;
    }
    cancelJob();
    var j = job = { seq: seq, field: f, text: text, tgt: tgt, pending: true, result: null, error: null, need: null, ml: ml, pick: picks.get(f) };
    debounceTimer = setTimeout(function () { runJob(j, false); }, useDeepl() ? DEBOUNCE_DEEPL_MS : DEBOUNCE_MS);
    busyTimer = setTimeout(function () {
      if (job !== j || !j.pending) return;
      if (view.state === 'downloading') return;
      render({ state: 'busy', out: view.visible ? view.out || '' : '', ghost: true, back: '', note: T('busy'), lang: chip(j) });
    }, BUSY_SHOW_MS);
  }

  function runJob(j, gesture) {
    if (job !== j) return Promise.resolve();
    j.pending = true;
    j.error = null;
    j.need = null;
    return translateField(j.text, j.tgt, gesture, function (src, tgt) {
      if (job === j) { j.src = src; render(Object.assign({ out: '', back: '', lang: chip(j) }, downloadView(downloads[src + '|' + tgt] || { src: src, tgt: tgt, pct: null }))); }
    }, function (src) {
      // the text language is known before the translation: the chip "RU → EN" right away, not "… → EN"
      if (job !== j) return;
      j.src = src;
      if (view.visible && el.langText) el.langText.textContent = langShort(src) + ' \u2192 ' + langShort(j.tgt);
    }, j.pick).then(function (res) {
      if (job !== j) return;          // stale: the user has already typed something else
      j.pending = false;
      clearTimeout(busyTimer);
      if (res.same) {
        j.result = { same: true };
        hide();
        // Enter was swallowed ("not ready") and the text is already in the target language: the user
        // was sending it and the text did not change - send it as is, once.
        if (j.enter && core.sameText(W.read(j.field), j.text)) sendAsIs(j);
        return;
      }
      j.result = res;
      j.src = res.src;
      showJob();
      return backTranslate(res.text, res.src, res.tgt).then(function (b) {
        if (job !== j || j.result !== res) return;
        res.back = b;
        showJob();
      });
    }, function (e) {
      if (job !== j) return;
      j.pending = false;
      clearTimeout(busyTimer);
      if (e && e.code === 'need-pack') { j.need = { src: e.src, tgt: e.tgt }; j.src = e.src; }
      else j.error = e || err('failed');
      showJob();
    });
  }

  function chip(j) {
    var src = (j && j.src) || (cfg.from !== 'auto' ? cfg.from : '');
    return { src: src, tgt: (j && j.tgt) || chatTgt() };
  }

  function errorView(e, j) {
    var code = e && (e.code || e.message);
    var k = keyLabel('typeTranslate');
    // Enter in this field is not ours (auto off, tall field, long text): the line promises
    // nothing about Enter and Esc - Enter goes to the site.
    var keyOnly = !enterOurs(barField);
    // The text language is not understood (short, mixed): not an error but a question - "from which?" as a list.
    if (code === 'no-source') return { state: 'no-source', note: T('noSource'), act: 'source', hint: keyOnly ? '' : T('escHint'), out: '', back: '', lang: chip(j) };
    var hint = keyOnly ? (k ? T('retryHint', { k: k }) : '') : k ? T('failHint', { k: k }) : T('escHint');
    var text = keyOnly ? T('failedPlain') : T('failed');
    var act = 'target';
    if (code === 'no-engine') { text = T('noEngine'); act = null; }
    else if (code === 'unavailable') {
      // no such pair - a retry will not bring it: another language or send as is
      text = T('unavailable', { p: pairLabel(e.src, e.tgt) });
      hint = keyOnly ? '' : T('escHint');
    } else if (code === 'create-failed') text = T('createFailed');
    return { state: 'error', err: text, hint: hint, act: act, out: '', back: '', lang: chip(j) };
  }

  // The key was pressed, but the text is already in the target language: say so and let the user change the language.
  function sameView(j) {
    return { state: 'same', hint: T('same', { l: uiName(chatTgt()) }), act: 'target', out: '', back: '', lang: chip(j) };
  }

  // Whether onEnter would intercept a real Enter in this field (not counting an open site list).
  function enterOurs(f) {
    if (!f || !autoOn() || escaped) return false;
    var ml = msgLike(f);
    return !!(ml.show && ml.intercept) && !tooLong(W.read(f));
  }

  // The line's look for the task (ml - the messageLike result, if there already is one).
  function showJob(ml) {
    var j = job;
    if (!j || escaped || !autoOn()) return;
    if (j.field !== barField) return;
    ml = ml || j.ml || msgLike(j.field);
    j.ml = ml;
    if (j.need) {
      var dl = downloads[j.need.src + '|' + j.need.tgt];
      if (dl) return render(Object.assign({ out: '', back: '', lang: chip(j) }, downloadView(dl)));
      return render({ state: 'need-pack', note: T('needPack', { p: pairLabel(j.need.src, j.need.tgt) }), act: 'download', out: '', back: '', lang: chip(j) });
    }
    if (j.error) return render(errorView(j.error, j));
    if (j.result && !j.result.same) {
      var r = j.result;
      var tall = !ml.intercept;
      var k = keyLabel('typeTranslate');
      return render({ state: tall ? 'tall' : 'ready', out: r.text, back: r.back || '', engine: r.engine, lang: chip(j), hint: tall && k ? T('tall', { k: k }) : '', outLang: r.tgt });
    }
    // in progress - the previous look stays, the timer turns on "Translating…"
  }

  /* ------------------------------------------------------------ keys */

  function onKeydown(e) {
    if (!e.isTrusted || !attached) return;
    if (!alive()) {
      // the line is visible and Enter would be ours: swallow this Enter (the original is not sent while the line
      // is visible), the line fades; the next Enter belongs to the site
      if (e.key === 'Enter' && view.visible && autoOn()) { e.preventDefault(); e.stopImmediatePropagation(); }
      return orphan();
    }
    if (e.key === 'Enter') return onEnter(e);
    if (e.key === 'Escape' || e.code === 'Escape') return onEsc(e);
    if (!KM) return;
    var id = KM.find(keymap, e, 'typing');
    if (!id) return;
    var f = W.fieldOf(e.target);
    if (!f || !fieldOk(f)) return;
    if (id === 'typeAuto') {
      e.preventDefault();
      e.stopImmediatePropagation();
      save(function (c) { c.auto = !c.auto; });
      return;
    }
    var text = W.read(f);
    if (!core.normText(text)) return;   // empty field: do not swallow the key (Option+T on a Mac)
    e.preventDefault();
    e.stopImmediatePropagation();
    hotkey(f, text);
  }

  function hotkey(f, text) {
    if (busyFields.has(f)) return Promise.resolve();   // the previous press is still writing into this field
    busyFields.add(f);
    hotkeys++;
    var run = {};
    keyRuns.set(f, run);
    // No answer for half a second - say that we are translating (a download speaks for itself).
    var busy = setTimeout(function () {
      if (keyRuns.get(f) !== run || W.fieldOf(null) !== f || view.state === 'downloading') return;
      if (!core.sameText(W.read(f), text)) return;
      setBarField(f);
      render({ state: 'busy', out: '', back: '', note: T('busy'), lang: chip(job) });
    }, KEY_BUSY_MS);
    var done = function () {
      clearTimeout(busy);
      hotkeys--;
      if (keyRuns.get(f) === run) busyFields.delete(f);
    };
    return hotkeyNow(f, text, run).then(done, done);
  }

  function hotkeyNow(f, text, run) {
    var p = pairs.get(f);
    if (p && core.sameText(text, p.translated)) {
      return write(f, p.original).then(function (r) {
        pairs.delete(f);
        if (r.changed) return;                  // someone else edited the field: stay silent
        if (!r.ok) showInsertFailed(f, p.original, r.reason);
        else if (autoOn()) changed(f, true);
      });
    }
    var tgt = chatTgt();
    var ready = job && job.field === f && job.text === text && job.tgt === tgt && job.result;
    var got;
    if (ready) got = Promise.resolve(job.result);
    else {
      if (!job || job.field !== f || job.text !== text || job.tgt !== tgt) {
        cancelJob();
        job = { seq: seq, field: f, text: text, tgt: tgt, pending: true, result: null, error: null, need: null, pick: picks.get(f) };
      }
      var j = job;
      j.key = true;
      setBarField(f);
      clearTimeout(debounceTimer);
      escaped = false;
      got = translateField(text, tgt, true, function (src, t2) {
        if (keyRuns.get(f) !== run) return;
        render(Object.assign({ out: '', back: '', lang: { src: src, tgt: t2 } }, downloadView(downloads[src + '|' + t2] || { src: src, tgt: t2, pct: null })));
      }, function (src) { if (job === j) j.src = src; }, j.pick).then(function (res) {
        if (job === j) { j.pending = false; j.result = res; j.need = null; j.error = null; j.src = res.src; }
        return res;
      });
    }
    return got.then(function (res) {
      if (keyRuns.get(f) !== run) return;            // another language was picked on the way
      if (!core.sameText(W.read(f), text)) {         // the user kept typing while we translated
        if (!autoOn() && (view.state === 'busy' || view.state === 'downloading')) hide();
        return;
      }
      if (res.same) {
        if (W.fieldOf(null) !== f) return hide();
        setBarField(f);
        return render(sameView(job));
      }
      return write(f, res.text).then(function (r) {
        if (r.changed) { if (view.state === 'busy') hide(); return; }   // someone else edited the field: no line, no pair
        if (!r.ok) return showInsertFailed(f, res.text, r.reason);
        pairs.set(f, { original: text, translated: res.text });
        lastText = W.read(f);
        if (view.visible && view.state !== 'tall' && view.state !== 'ready') hide();
      });
    }, function (e) {
      if (keyRuns.get(f) !== run) return;
      if (job && job.field === f) { job.pending = false; job.error = e; }
      setBarField(f);
      render(errorView(e, job));
    });
  }

  function write(f, text) {
    writing++;
    replaced++;
    return W.replace(f, text).then(function (r) {
      writing--;
      lastText = W.read(f);
      return r;
    }, function (e) {
      writing--;
      return { ok: false, method: null, error: e };
    });
  }

  // reason 'rich' - the field has mention/emoji chips and the writer will not write there: the translation
  // can be copied, and the next Enter goes to the site as is (escaped).
  function showInsertFailed(f, text, reason) {
    setBarField(f);
    var rich = reason === 'rich';
    if (rich && autoOn()) escaped = true;
    render({ state: 'insert-failed', err: T('insertFailed'), act: 'copy', copyText: text, out: text, back: '', lang: chip(job), hint: rich ? T('richHint') : '' });
  }

  // A repeat (e.repeat) gets here: a held Enter in our field is swallowed in onEnter.
  function plainEnter(e) {
    return !e.shiftKey && !e.ctrlKey && !e.altKey && !e.metaKey && !e.isComposing && e.keyCode !== 229;
  }

  function swallow(e) {
    e.preventDefault();
    e.stopImmediatePropagation();
  }

  // The site's list is open (mention, emoji, command): Enter picks an item, it is not ours.
  // By ARIA (the field or its combobox: aria-activedescendant, aria-expanded=true), and without ARIA -
  // a listbox/option is visible AND the word at the cursor starts with @, : or /.
  function listOpen(f) {
    var nodes = [f];
    var combo = f.closest ? f.closest('[role="combobox"]') : null;
    if (combo && combo !== f) nodes.push(combo);
    for (var i = 0; i < nodes.length; i++) {
      var ad = nodes[i].getAttribute('aria-activedescendant');
      if ((ad && ad.trim()) || nodes[i].getAttribute('aria-expanded') === 'true') return true;
    }
    if (!/^[@:\/]/.test(caretWord(f))) return false;
    var scopes = [document];
    var rootNode = f.getRootNode ? f.getRootNode() : document;
    if (rootNode !== document && rootNode.querySelectorAll) scopes.push(rootNode);
    return scopes.some(function (s) {
      return Array.prototype.some.call(s.querySelectorAll('[role="listbox"], [role="option"]'), function (n) {
        return n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';
      });
    });
  }

  // The word before the cursor (up to a space).
  function caretWord(f) {
    var before = '';
    try {
      if (f.tagName === 'TEXTAREA' || f.tagName === 'INPUT') {
        before = f.value.slice(0, f.selectionStart == null ? f.value.length : f.selectionStart);
      } else {
        var rn = f.getRootNode ? f.getRootNode() : document;
        var sel = (rn.getSelection ? rn : document).getSelection();
        if (sel && sel.rangeCount && f.contains(sel.focusNode)) {
          var r = document.createRange();
          r.setStart(f, 0);
          r.setEnd(sel.focusNode, sel.focusOffset);
          before = r.toString();
        }
      }
    } catch (e) { before = ''; }
    var m = /(\S+)$/.exec(before);
    return m ? m[1] : '';
  }

  // Enter went to the site (our translation already in the field, Esc, tall editor): the site clears the field
  // by assignment, without an input event - look at the field ourselves.
  function afterNative(f) {
    [60, 400].forEach(function (ms) { setTimeout(function () { changed(f); }, ms); });
  }

  function onEnter(e) {
    if (!plainEnter(e)) return;
    var f = W.fieldOf(e.target);
    // While we are writing into this field (key or auto), a real Enter does not go to the site:
    // it would send half-written text.
    if (f && (busyFields.has(f) || (writing && f === barField))) return swallow(e);
    if (!autoOn()) return;
    if (!f || f !== barField) return;
    if (escaped) {
      // Esc ("as is") or chips in the field: this Enter goes to the site. The next message again gets
      // the translation right away, without waiting to see the field empty.
      escaped = false;
      cancelJob();
      lastText = null;
      hide();
      return afterNative(f);
    }
    // the site may have changed the field type after the line appeared: do not read an excluded field here either
    if (!fieldOk(f)) return afterNative(f);
    var text = W.read(f);
    if (!core.normText(text)) return;
    var ml = msgLike(f);
    if (!ml.show || !ml.intercept) return afterNative(f);              // tall editor: native Enter
    if (tooLong(text)) return afterNative(f);                           // document: auto does not translate it
    var p = pairs.get(f);
    if (p && core.sameText(text, p.translated)) return afterNative(f); // the translation is already in the field: the second step sends to the site
    if (listOpen(f)) return;                                            // Enter picks from the site's list
    var j = job;
    var fresh = j && j.field === f && core.sameText(j.text, text) && j.tgt === chatTgt();
    if (fresh && j.result && j.result.same) return afterNative(f);     // already in the target language: no line
    // From here Enter is ours: the original is never sent while the line is visible or a translation is on its way.
    swallow(e);
    if (e.repeat) return;                               // held Enter: the first one decided, swallow the repeat
    if (!fresh) {
      // no task for this text (inserted without an event, not seen yet): do not send blindly
      changed(f, true);
      j = job;
      fresh = j && j.field === f && core.sameText(j.text, text) && j.tgt === chatTgt();
    }
    if (view.state === 'downloading') return;           // a pack is downloading: send nothing
    if (fresh && j.need) return downloadFor(j);
    if (fresh && j.error) {
      render(errorView(j.error, j));
      return;
    }
    if (!fresh || !j.result) {
      if (fresh) j.enter = true;                        // if it turns out "already in the target language" - send
      render({ state: 'not-ready', err: T('notReady'), hint: T('escHint'), out: view.visible ? view.out || '' : '', ghost: true, back: '', lang: chip(j) });
      return;
    }
    if (j.result.same) return sendAsIs(j);              // Enter was already swallowed: the user's text as is
    sendTranslation(f, text, j.result.text);
  }

  // The text is already in the target language, Enter was swallowed while finding that out: send as is.
  function sendAsIs(j) {
    var f = j.field;
    j.enter = false;
    writing++;
    return W.send(f, j.text).then(function (res) {
      writing--;
      if (res !== 'sent') return;         // the site did not accept it: the next Enter is native (same)
      picks.delete(f);
      if (job === j) cancelJob();
      lastText = W.read(f);
    }, function () { writing--; });
  }

  function sendTranslation(f, original, tr) {
    var h = host();
    return write(f, tr).then(function (r) {
      // someone else (the site, the user) edited the field: show nothing and remember nothing
      if (r.changed) { cancelJob(); hide(); return; }
      if (!r.ok) return showInsertFailed(f, tr, r.reason);
      pairs.set(f, { original: original, translated: tr });
      if (cfg.twoStep[h]) return twoStep();
      writing++;
      return W.send(f, tr).then(function (res) {
        writing--;
        if (res === 'sent') {
          keptRow[h] = 0;
          // a synthetic Enter works here: a two-step host is no longer two-step
          if (cfg.twoStep[h]) save(function (c) { delete c.twoStep[h]; });
          pairs.delete(f);
          picks.delete(f);
          cancelJob();
          lastText = W.read(f);
          hide();
          return;
        }
        // The site did not accept the synthetic Enter. The field no longer holds the translation - someone
        // else ate the Enter (a list, an edit): it does not count, the line follows what is in the field now.
        if (!core.sameText(W.read(f), tr)) {
          keptRow[h] = 0;
          lastText = null;
          return changed(f, true);
        }
        // Twice in a row - remember it, from now on two steps right away on this site.
        keptRow[h] = (keptRow[h] || 0) + 1;
        if (keptRow[h] >= KEPT_TO_REMEMBER) save(function (c) { c.twoStep[h] = 1; });
        twoStep();
      }, function () { writing--; twoStep(); });
    });

    function twoStep() {
      lastText = W.read(f);
      render({ state: 'two-step', out: tr, back: view.back || '', hint: T('twoStep'), lang: view.lang, engine: view.engine });
    }
  }

  function onEsc(e) {
    if (e.shiftKey || e.ctrlKey || e.altKey || e.metaKey || !view.visible) return;
    var f = W.fieldOf(e.target);
    if (!f || f !== barField) return;
    if (menuOpen()) { closeMenu(); e.preventDefault(); e.stopImmediatePropagation(); return; }
    e.preventDefault();
    e.stopImmediatePropagation();
    escaped = true;
    cancelJob();
    hide();
  }

  /* ------------------------------------------------------------ field events */

  function onInput(e) {
    var f = W.fieldOf(e.target);
    if (f) later(f);
  }

  // Editors that cancel beforeinput (Slate, Lexical) edit the DOM themselves and later: look at
  // the text on the next tick and through the observer.
  function later(f) { setTimeout(function () { changed(f); }, 0); }

  function onFocusIn(e) {
    var f = W.fieldOf(e.target);
    if (!f || !fieldOk(f)) return;
    clearTimeout(blurTimer);
    if (f !== barField) {
      escaped = false;
      hide();
      barField = null;
    }
    observe(f);
    changed(f, true);
  }

  function onFocusOut() {
    clearTimeout(blurTimer);
    blurTimer = setTimeout(function () {
      var f = W.fieldOf(null);
      if (barField && f !== barField) { hide(); closeMenu(); }
    }, BLUR_HIDE_MS);
  }

  function observe(f) {
    if (observer) observer.disconnect();
    observer = null;
    if (f.tagName === 'TEXTAREA' || f.tagName === 'INPUT' || typeof MutationObserver === 'undefined') return;
    observer = new MutationObserver(function () { later(f); });
    observer.observe(f, { childList: true, characterData: true, subtree: true });
  }

  function setBarField(f) {
    if (barField !== f) { barField = f; observe(f); }
  }

  function onNav() {
    if (!attached) return;
    var f = barField;
    if (!f) return;
    cancelJob();
    lastText = null;
    if (view.visible) render(Object.assign({}, view, { lang: { src: view.lang && view.lang.src, tgt: chatTgt() } }));
    changed(f, true);
  }

  function onScroll() { if (view.visible) place(); }

  // keydown - through the typing-early.js hook (its listener was added before the site scripts); without
  // the hook (local test pages, removed after a failed start) - our own listener.
  var HANDLERS = [
    ['input', onInput, true], ['beforeinput', onInput, true],
    ['focusin', onFocusIn, true], ['focusout', onFocusOut, true], ['scroll', onScroll, true],
    ['resize', onScroll, false], ['hashchange', onNav, false], ['popstate', onNav, false]
  ];

  function attach() {
    if (attached) return;
    attached = true;
    if (early) early.keydown = onKeydown; else root.addEventListener('keydown', onKeydown, true);
    HANDLERS.forEach(function (h) { root.addEventListener(h[0], h[1], h[2]); });
    var f = W.fieldOf(null);
    if (f && fieldOk(f)) { observe(f); changed(f, true); }
  }

  function detach() {
    if (!attached) return;
    attached = false;
    if (early) early.keydown = null; else root.removeEventListener('keydown', onKeydown, true);
    HANDLERS.forEach(function (h) { root.removeEventListener(h[0], h[1], h[2]); });
    if (observer) observer.disconnect();
    observer = null;
    cancelJob();
    hide();
    barField = null;
    lastText = null;
  }

  function refresh() {
    if (shouldAttach()) {
      attach();
      if (barField) { cancelJob(); changed(barField, true); }
    } else {
      detach();
      // did not start: remove the early listener (none left on the page); if we start later - our own
      if (early) { early.release(); early = null; }
    }
    if (!autoOn() && view.visible && ['busy', 'same', 'downloading', 'error', 'no-source', 'insert-failed'].indexOf(view.state) === -1) hide();
  }

  /* ------------------------------------------------------------ storage */

  // Write: a fresh copy from storage, edit, write (the popup may have changed another field).
  function save(fn) {
    fn(cfg);
    if (!alive()) return orphan();
    try {
      chrome.storage.local.get([KEY], function (items) {
        var c = normCfg(items && items[KEY]);
        if (!items || !items[KEY]) c.enabled = cfg.enabled;
        fn(c);
        var patch = {};
        patch[KEY] = c;
        try { chrome.storage.local.set(patch); } catch (e) { orphanIf(e); }
      });
    } catch (e) { orphanIf(e); }
  }

  function setChatLang(code) {
    var h = core.chatHash(location);
    var apply = function (c) {
      if (h) {
        delete c.langs[h];
        c.langs[h] = code;
        var keys = Object.keys(c.langs);
        while (keys.length > LANGS_MAX) delete c.langs[keys.shift()];
      } else c.to = code;
      c.recent = [code].concat(c.recent.filter(function (x) { return x !== code; })).slice(0, RECENT_MAX);
    };
    save(apply);
    closeMenu();
    if (!barField) return;
    cancelJob();
    lastText = null;
    if (!autoOn() && view.visible) {
      // the line came from the key: a new language means the same press once more, the earlier one is cancelled
      var f = barField;
      hide();
      if (!writing) busyFields.delete(f);
      lastText = W.read(f);      // the text was not edited: writing the language to storage does not clear the answer
      if (core.normText(lastText)) hotkey(f, lastText);
      return;
    }
    // a choice is an explicit action: translate right away, without the typing pause; the chip changes right away
    if (view.visible) render(Object.assign({}, view, { state: 'busy', ghost: true, note: T('busy'), back: '', lang: { src: view.lang && view.lang.src, tgt: code } }));
    changed(barField, true);
    if (job && job.pending) { clearTimeout(debounceTimer); runJob(job, false); }
  }

  function siteOff() {
    var h = host();
    if (!h) return;   // no host - no line either (shouldAttach); do not write an empty key
    save(function (c) { c.sitesOff[h] = 1; });
    refresh();
  }

  function load() {
    chrome.storage.local.get([KEY, SETTINGS_KEY, SITES_KEY], function (items) {
      items = items || {};
      var s = items[SETTINGS_KEY];
      if (s && typeof s.uiLanguage === 'string' && UI_LANGS.indexOf(s.uiLanguage) !== -1) uiLang = s.uiLanguage;
      cfg = normCfg(items[KEY]);
      sitesMap = items[SITES_KEY] && typeof items[SITES_KEY] === 'object' ? items[SITES_KEY] : null;
      var finish = function () { loaded = true; refresh(); };
      if (KM && chrome.storage.sync) {
        try {
          chrome.storage.sync.get([KM.STORAGE_KEY], function (got) {
            keymap = KM.resolve(got && got[KM.STORAGE_KEY]);
            finish();
          });
          return;
        } catch (e) { /* without sync - default keys */ }
      }
      finish();
    });
  }

  function onStorage(changes, area) {
    if (!loaded || dead) return;
    if (area === 'sync' && KM && changes[KM.STORAGE_KEY]) keymap = KM.resolve(changes[KM.STORAGE_KEY].newValue);
    if (area !== 'local') return;
    var touched = false;
    if (changes[KEY]) { cfg = normCfg(changes[KEY].newValue); touched = true; }
    if (changes[SITES_KEY]) { sitesMap = changes[SITES_KEY].newValue || null; touched = true; }
    if (changes[SETTINGS_KEY]) {
      var s = changes[SETTINGS_KEY].newValue;
      var next = s && UI_LANGS.indexOf(s.uiLanguage) !== -1 ? s.uiLanguage : browserUiLang();
      if (next !== uiLang) { uiLang = next; buildDom(true); touched = true; }
    }
    if (touched) refresh();
  }
  if (chrome.storage.onChanged) chrome.storage.onChanged.addListener(onStorage);

  /* ------------------------------------------------------------ line */

  var CSS = [
    ':host { all: initial; }',
    '.bar { position: fixed; z-index: 2147483646; box-sizing: border-box; color-scheme: light dark; padding: 8px 10px 9px; border-radius: 12px;',
    '  font: 500 13px/1.35 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: light-dark(#1c1c1e, #f2f3f5); text-align: start;',
    '  background: light-dark(rgba(255, 255, 255, .96), rgba(24, 24, 27, .94)); -webkit-backdrop-filter: blur(16px); backdrop-filter: blur(16px);',
    '  border: 1px solid light-dark(rgba(0, 0, 0, .12), rgba(255, 255, 255, .14));',
    '  box-shadow: 0 6px 16px light-dark(rgba(0, 0, 0, .12), rgba(0, 0, 0, .5)), 0 1px 3px light-dark(rgba(0, 0, 0, .08), rgba(0, 0, 0, .35));',
    '  opacity: 0; transform: translateY(4px); transition: opacity 100ms linear, transform 140ms cubic-bezier(.2, 0, 0, 1); }',
    '.bar[hidden] { display: none; }',
    '.bar.on { opacity: 1; transform: none; transition: opacity 140ms cubic-bezier(.2, 0, 0, 1), transform 140ms cubic-bezier(.2, 0, 0, 1); }',
    '.bar.err { border-color: color-mix(in srgb, light-dark(#c8362a, #ff9d8f) 55%, transparent); }',
    '.top { display: flex; align-items: center; gap: 8px; min-height: 24px; direction: ltr; }',
    '.top::before { content: ""; flex: none; width: 7px; height: 7px; border-radius: 50%; background: #ffd140; }',
    'button { font: inherit; color: inherit; margin: 0; cursor: pointer; }',
    'button:focus { outline: none; }',
    'button:focus-visible { outline: 2px solid light-dark(#8a6100, #ffd140); outline-offset: 2px; }',
    '.lang { flex: none; height: 24px; min-width: 24px; display: inline-flex; align-items: center; gap: 5px; padding: 0 8px 0 9px; border-radius: 999px;',
    '  background: light-dark(#f2f2f5, rgba(255, 255, 255, .09)); border: 1px solid light-dark(rgba(0, 0, 0, .09), rgba(255, 255, 255, .10)); font: 600 12px/1 system-ui, sans-serif; }',
    '.cv { width: 5px; height: 5px; border-right: 1.5px solid currentColor; border-bottom: 1.5px solid currentColor; transform: translateY(-2px) rotate(45deg); opacity: .7; }',
    '.state { min-width: 0; display: inline-flex; align-items: center; gap: 6px; font-size: 12px; color: light-dark(#64676d, #a2a7ae); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
    '.state[hidden], .dots[hidden], .engine[hidden], .act[hidden], .out[hidden], .back[hidden], .prog[hidden], .err-line[hidden], .hint[hidden], .menu[hidden] { display: none; }',
    '.dots { width: 18px; height: 4px; flex: none; background: radial-gradient(circle, currentColor 1.6px, transparent 2px) 0 50% / 6px 4px repeat-x; animation: dots 900ms ease-in-out infinite alternate; }',
    '@keyframes dots { from { opacity: .4; } to { opacity: .9; } }',
    '.engine { flex: none; margin-left: auto; font-size: 12px; color: light-dark(#64676d, #a2a7ae); }',
    '.act, .off { flex: none; height: 24px; padding: 0 6px; border: 0; border-radius: 6px; background: none; color: light-dark(#64676d, #a2a7ae); font: 600 12px/1 system-ui, sans-serif; white-space: nowrap; }',
    '.off { margin-left: auto; }',
    '.engine:not([hidden]) + .act, .engine:not([hidden]) ~ .off { margin-left: 0; }',
    '.act:not([hidden]) + .off { margin-left: 0; }',
    '.state:not([hidden]) ~ .act:not([hidden]) { margin-left: auto; }',
    '.act:hover, .off:hover { background: light-dark(#f7f7fa, rgba(255, 255, 255, .09)); color: light-dark(#1c1c1e, #f2f3f5); }',
    '.out { margin: 6px 0 0; font-size: 15px; line-height: 1.35; font-weight: 500; transition: color 120ms linear; white-space: pre-wrap; overflow-wrap: anywhere; max-height: 7.5em; overflow: auto; }',
    '.out.ghost { color: light-dark(#64676d, #a2a7ae); }',
    '.back { margin: 2px 0 0; font-size: 12px; line-height: 1.35; color: light-dark(#64676d, #a2a7ae); white-space: pre-wrap; overflow-wrap: anywhere; max-height: 4.1em; overflow: hidden; }',
    '.prog { margin-top: 8px; height: 4px; border-radius: 2px; background: light-dark(rgba(0, 0, 0, .08), rgba(255, 255, 255, .12)); overflow: hidden; }',
    '.prog i { display: block; height: 100%; width: 0; border-radius: inherit; background: #ffd140; transition: width 200ms linear; }',
    '.err-line { margin: 6px 0 0; font-size: 13px; line-height: 1.35; font-weight: 600; color: light-dark(#c8362a, #ff9d8f); }',
    '.hint { margin: 6px 0 0; font-size: 12px; line-height: 1.4; color: light-dark(#64676d, #a2a7ae); }',
    '.menu { position: absolute; left: 0; bottom: calc(100% + 6px); min-width: 200px; max-height: 260px; overflow: auto; padding: 4px; box-sizing: border-box; border-radius: 10px;',
    '  background: light-dark(#fff, #232326); border: 1px solid light-dark(rgba(0, 0, 0, .12), rgba(255, 255, 255, .14));',
    '  box-shadow: 0 6px 16px light-dark(rgba(0, 0, 0, .12), rgba(0, 0, 0, .5)); }',
    '.menu.down { bottom: auto; top: calc(100% + 6px); }',
    '.menu button { display: flex; width: 100%; min-height: 28px; align-items: center; gap: 8px; padding: 0 8px; border: 0; border-radius: 6px; background: none; text-align: start; font: 500 13px/1.2 system-ui, sans-serif; }',
    '.menu button:hover, .menu button[aria-checked="true"] { background: light-dark(#f2f2f5, rgba(255, 255, 255, .09)); }',
    '.menu button b { min-width: 3.2em; font-weight: 600; font-size: 12px; color: light-dark(#64676d, #a2a7ae); }',
    '.menu hr { border: 0; border-top: 1px solid light-dark(rgba(0, 0, 0, .09), rgba(255, 255, 255, .10)); margin: 4px 2px; }',
    '@media (prefers-reduced-motion: reduce) { .bar, .bar.on { transform: none; transition: opacity 140ms linear; } .dots { animation: none; } .prog i { transition: none; } }',
    '@media (forced-colors: active) { .bar { border-color: CanvasText; } .top::before, .prog i { background: Highlight; forced-color-adjust: none; } }'
  ].join('\n');

  var hostEl = null;
  var shadow = null;
  var el = {};
  var hideTimer = 0;

  function buildDom(rebuild) {
    if (hostEl && !rebuild) {
      if (!hostEl.isConnected) document.documentElement.appendChild(hostEl);
      return;
    }
    if (!hostEl) {
      hostEl = document.createElement('subtitle-translator-typing');
      shadow = hostEl.attachShadow({ mode: 'closed' });
    }
    shadow.textContent = '';
    var style = document.createElement('style');
    style.textContent = CSS;
    shadow.appendChild(style);
    var bar = el.bar = mk('div', 'bar');
    bar.hidden = true;
    bar.setAttribute('role', 'region');
    bar.setAttribute('aria-label', T('region'));
    var top = mk('div', 'top');
    el.lang = mk('button', 'lang');
    el.lang.type = 'button';
    el.lang.setAttribute('aria-haspopup', 'menu');
    el.lang.setAttribute('aria-expanded', 'false');
    el.lang.setAttribute('aria-label', T('langMenu'));
    el.lang.title = T('langMenu');
    el.langText = mk('span', 'lt');
    var cv = mk('span', 'cv');
    cv.setAttribute('aria-hidden', 'true');
    el.lang.appendChild(el.langText);
    el.lang.appendChild(cv);
    el.state = mk('span', 'state');
    el.dots = mk('span', 'dots');
    el.dots.setAttribute('aria-hidden', 'true');
    el.stateText = mk('span', 'st');
    el.state.appendChild(el.dots);
    el.state.appendChild(el.stateText);
    el.engine = mk('span', 'engine');
    el.engine.textContent = 'DeepL';
    el.act = mk('button', 'act');
    el.act.type = 'button';
    el.off = mk('button', 'off');
    el.off.type = 'button';
    el.off.title = T('offSite');
    el.off.setAttribute('aria-label', T('offSite'));
    el.off.textContent = T('offSite');
    [el.lang, el.state, el.engine, el.act, el.off].forEach(function (n) { top.appendChild(n); });
    el.out = mk('p', 'out');
    el.out.setAttribute('dir', 'auto');
    el.back = mk('p', 'back');
    el.back.setAttribute('dir', 'auto');
    el.prog = mk('div', 'prog');
    el.prog.setAttribute('role', 'progressbar');
    el.prog.setAttribute('aria-valuemin', '0');
    el.prog.setAttribute('aria-valuemax', '100');
    el.progFill = document.createElement('i');
    el.prog.appendChild(el.progFill);
    el.errLine = mk('p', 'err-line');
    el.errLine.setAttribute('role', 'alert');
    el.hint = mk('p', 'hint');
    el.menu = mk('div', 'menu');
    el.menu.setAttribute('role', 'menu');
    el.menu.setAttribute('aria-label', T('langMenu'));
    el.menu.hidden = true;
    [top, el.out, el.back, el.prog, el.errLine, el.hint, el.menu].forEach(function (n) { bar.appendChild(n); });
    shadow.appendChild(bar);

    // Focus stays in the field: no button of the line takes it with the mouse.
    bar.addEventListener('mousedown', function (e) { e.preventDefault(); });
    el.lang.addEventListener('click', function () {
      if (menuOpen()) closeMenu();
      else openMenu(view.state === 'no-source' ? 'src' : 'tgt');
    });
    el.off.addEventListener('click', siteOff);
    el.act.addEventListener('click', onAct);
    el.menu.addEventListener('click', function (e) {
      var b = e.target && e.target.closest ? e.target.closest('button[data-lang]') : null;
      if (!b) return;
      if (el.menu.getAttribute('data-mode') === 'src') pickSource(b.getAttribute('data-lang'));
      else setChatLang(b.getAttribute('data-lang'));
    });
    document.documentElement.appendChild(hostEl);
    if (rebuild && view.visible) render(view);
  }

  function mk(tag, cls) {
    var n = document.createElement(tag);
    n.className = cls;
    return n;
  }

  // Pack download on a gesture (Enter, "Download"), then the translation of the same task.
  function downloadFor(j) {
    var need = j.need;
    var d = downloads[need.src + '|' + need.tgt] || { src: need.src, tgt: need.tgt, pct: null };
    render(Object.assign({ out: '', back: '', lang: chip(j) }, downloadView(d)));
    startDownload(need.src, need.tgt).then(function () {
      if (job !== j) return;
      j.need = null;
      runJob(j, true);
    }, function (ex) { if (job === j) { j.need = null; j.error = ex; showJob(); } });
  }

  function onAct() {
    if (view.act === 'download' && job && job.need) {
      if (view.state !== 'downloading') downloadFor(job);
    } else if (view.act === 'source') {
      if (menuOpen()) closeMenu(); else openMenu('src');
    } else if (view.act === 'target') {
      if (menuOpen()) closeMenu(); else openMenu('tgt');
    } else if (view.act === 'copy' && view.copyText) {
      var text = view.copyText;
      var done = function () { render(Object.assign({}, view, { hint: T('copied') })); };
      try {
        navigator.clipboard.writeText(text).then(done, function () { /* no clipboard access - no hint */ });
      } catch (e) { /* old engine */ }
    }
  }

  function menuOpen() { return !!el.menu && !el.menu.hidden; }

  function closeMenu() {
    if (!el.menu) return;
    el.menu.hidden = true;
    el.lang.setAttribute('aria-expanded', 'false');
  }

  // The "from" language for this message (the worker did not understand the text language): lives with the field until
  // sending, the shared from in storage does not change. If it came from the key - insert right away.
  function pickSource(code) {
    closeMenu();
    var j = job;
    if (!j || !code) return;
    picks.set(j.field, code);
    j.pick = code;
    j.src = code;
    j.error = null;
    if (j.key) hotkey(j.field, j.text);
    else runJob(j, false);
  }

  // mode 'tgt' - target language for the chat (default), 'src' - text language after no-source.
  function openMenu(mode) {
    var src = mode === 'src';
    var cur = src ? (job && job.pick) || '' : chatTgt();
    el.menu.textContent = '';
    el.menu.setAttribute('data-mode', src ? 'src' : 'tgt');
    el.menu.setAttribute('aria-label', T(src ? 'srcMenu' : 'langMenu'));
    var recent = src ? [] : cfg.recent.filter(function (c) { return LANGS.indexOf(c) !== -1; }).slice(0, RECENT_MAX);
    var add = function (code) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitemradio');
      b.setAttribute('data-lang', code);
      b.setAttribute('aria-checked', code === cur ? 'true' : 'false');
      var tag = document.createElement('b');
      tag.textContent = langShort(code);
      var name = document.createElement('span');
      name.textContent = langName(code);
      name.setAttribute('lang', code);
      b.appendChild(tag);
      b.appendChild(name);
      el.menu.appendChild(b);
    };
    recent.forEach(add);
    if (recent.length) el.menu.appendChild(document.createElement('hr'));
    LANGS.forEach(function (c) { if (recent.indexOf(c) === -1) add(c); });
    // Above the line, and if it is cramped there - below it (the line near the top of the window).
    var r = el.bar.getBoundingClientRect();
    var up = r.top - 12, down = root.innerHeight - r.bottom - 12;
    var downward = up < 200 && down > up;
    el.menu.classList.toggle('down', downward);
    el.menu.style.maxHeight = Math.max(120, Math.min(260, downward ? down : up)) + 'px';
    el.menu.hidden = false;
    el.lang.setAttribute('aria-expanded', 'true');
  }

  function render(v) {
    if (dead) return;
    if (!barField || !barField.isConnected) return hide();
    buildDom(false);
    clearTimeout(hideTimer);
    view = Object.assign({ out: '', back: '', note: '', err: '', hint: '', act: null, pct: null, engine: '', ghost: false, lang: null }, v, { visible: true });
    var lang = view.lang || chip(job);
    var src = lang.src || (cfg.from !== 'auto' ? cfg.from : '');
    el.langText.textContent = (src ? langShort(src) : '…') + ' → ' + langShort(lang.tgt);
    var busy = view.state === 'busy';
    if (!busy) { clearTimeout(slowTimer); slowTimer = 0; }
    else if (!slowTimer && !view.hint) slowTimer = setTimeout(function () {
      slowTimer = 0;
      if (view.state === 'busy') render(Object.assign({}, view, { hint: T('slow') }));
    }, SLOW_MS);
    el.state.hidden = !view.note;
    el.dots.hidden = !busy;
    el.stateText.textContent = view.note || '';
    el.bar.setAttribute('aria-busy', busy || view.state === 'downloading' ? 'true' : 'false');
    el.engine.hidden = view.engine !== 'deepl' || !view.out;
    el.act.hidden = !view.act;
    el.act.textContent = view.act === 'download' ? T('download') : view.act === 'copy' ? T('copy') : view.act === 'source' ? T('pickSource') : view.act === 'target' ? T('changeLang') : '';
    el.out.hidden = !view.out;
    el.out.textContent = view.out;
    el.out.classList.toggle('ghost', !!view.ghost);
    if (view.outLang) el.out.setAttribute('lang', view.outLang); else el.out.removeAttribute('lang');
    el.back.hidden = !view.back || busy || view.ghost;
    el.back.textContent = view.back ? T('back') + view.back : '';
    el.prog.hidden = !(view.state === 'downloading' && view.pct != null);
    if (!el.prog.hidden) {
      el.prog.setAttribute('aria-valuenow', String(view.pct));
      el.progFill.style.width = view.pct + '%';
    } else el.prog.removeAttribute('aria-valuenow');
    el.errLine.hidden = !view.err;
    el.errLine.textContent = view.err || '';
    el.hint.hidden = !view.hint;
    el.hint.textContent = view.hint || '';
    el.bar.classList.toggle('err', !!view.err);
    el.bar.hidden = false;
    place();
    // a frame between display and opacity - so that the appear transition runs
    if (!el.bar.classList.contains('on')) requestAnimationFrame(function () { if (view.visible) el.bar.classList.add('on'); });
  }

  function hide() {
    closeMenu();
    clearTimeout(slowTimer);
    slowTimer = 0;
    if (!view.visible) return;
    view = { state: 'hidden', visible: false };
    if (!el.bar) return;
    el.bar.classList.remove('on');
    clearTimeout(hideTimer);
    hideTimer = setTimeout(function () { if (!view.visible) el.bar.hidden = true; }, 110);
  }

  // Above the field, edges = the field's edges, 8 px gap; no room above - below the field.
  function place() {
    if (!el.bar || !barField) return;
    var r;
    try { r = barField.getBoundingClientRect(); } catch (e) { return; }
    var vw = document.documentElement.clientWidth || root.innerWidth;
    var vh = root.innerHeight;
    var width = Math.max(Math.min(r.width, vw - 16), Math.min(280, vw - 16));
    var left = Math.max(8, Math.min(r.left, vw - width - 8));
    el.bar.style.width = width + 'px';
    el.bar.style.left = left + 'px';
    var narrow = width < NARROW_PX;
    el.off.textContent = narrow ? T('offShort') : T('offSite');
    var h = el.bar.offsetHeight || 64;
    var top = r.top - GAP - h;
    var below = top < 4;
    if (below) top = Math.min(r.bottom + GAP, vh - h - 4);
    el.bar.classList.toggle('below', below);
    el.bar.style.top = Math.max(4, top) + 'px';
  }

  /* ------------------------------------------------------------ export */

  NS.controller = {
    // Snapshot for tests: lives in the content-script world, the page does not see it.
    state: function () {
      return {
        ready: loaded, attached: attached, visible: !!view.visible, state: view.visible ? view.state : 'hidden',
        out: view.visible ? view.out || '' : '', back: view.visible ? view.back || '' : '',
        note: view.visible ? view.note || '' : '', err: view.visible ? view.err || '' : '',
        hint: view.visible ? view.hint || '' : '', pct: view.visible && view.pct != null ? view.pct : null,
        engine: view.visible ? view.engine || '' : '', chip: el.langText ? el.langText.textContent : '',
        tgt: cfg ? chatTgt() : '', host: host(), replaced: replaced, busy: hotkeys + writing
      };
    },
    root: function () { return shadow; },
    strings: function () { return JSON.parse(JSON.stringify(STRINGS)); }
  };

  load();
})(typeof self !== 'undefined' ? self : this);
