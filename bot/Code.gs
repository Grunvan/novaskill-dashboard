/**
 * LENIVINS.AI, задача 2.
 * Telegram-бот, который записывает присланные ему email на лист "Задача 2"
 * этой Google Таблицы.
 *
 * Токен бота хранится только в свойствах скрипта (Script Properties),
 * ключ TELEGRAM_TOKEN. В коде токена нет.
 *
 * Порядок настройки описан в README.md рядом с этим файлом.
 */

var SHEET_NAME = 'Задача 2';
// В веб-приложении getActiveSpreadsheet() возвращает null, поэтому таблицу открываем по ID.
var SPREADSHEET_ID = '1JdPV5ynUb07s_jyIqWGvepKZ1P6-dUxgn11AtHwt-7c';
var HEADER = ['Дата и время', 'Email', 'Telegram'];
var EMAIL_RE = /^[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}$/;
var EMAIL_FIND_RE = /[A-Za-z0-9._%+\-]+@[A-Za-z0-9\-]+(?:\.[A-Za-z0-9\-]+)*\.[A-Za-z]{2,}/g;

/** Проверка веб-приложения в браузере: открыть URL веб-приложения. */
function doGet() {
  return ContentService.createTextOutput('Бот работает. Отправьте email в Telegram.');
}

/** Вебхук Telegram. */
function doPost(e) {
  try {
    if (!e || !e.postData || !e.postData.contents) {
      return ok_();
    }
    var update = JSON.parse(e.postData.contents);
    if (seen_(update.update_id)) {
      return ok_();
    }
    var message = update.message || update.edited_message;
    if (!message || !message.chat) {
      return ok_();
    }

    var chatId = message.chat.id;
    var text = (message.text || '').trim();
    var from = message.from || {};

    if (/^\/start(@\w+)?(\s|$)/.test(text)) {
      sendMessage_(chatId,
        'Здравствуйте! Отправьте мне email, и я запишу его в Google Таблицу на лист "Задача 2".\n' +
        'Например: ivan@example.com');
      return ok_();
    }

    if (!text) {
      sendMessage_(chatId, 'Я понимаю только текстовые сообщения. Пришлите email, например ivan@example.com');
      return ok_();
    }

    var emails = extractEmails_(text);
    if (emails.length === 0) {
      sendMessage_(chatId,
        'Не похоже на email. Проверьте адрес и отправьте ещё раз.\n' +
        'Пример правильного формата: ivan@example.com');
      return ok_();
    }

    var who = from.username ? '@' + from.username : String(from.id || chatId);
    var saved = appendEmails_(emails, who);

    var reply = emails.length === 1
      ? 'Готово! Email ' + emails[0] + ' записан в таблицу (' + saved + ').'
      : 'Готово! Записано адресов: ' + emails.length + ' (' + emails.join(', ') + ').';
    sendMessage_(chatId, reply);
  } catch (err) {
    console.error(err);
    PropertiesService.getScriptProperties().setProperty('LAST_ERROR', new Date().toISOString() + ' ' + String(err && err.stack || err));
    try {
      var upd = JSON.parse(e.postData.contents);
      if (upd.message && upd.message.chat) {
        sendMessage_(upd.message.chat.id, 'Не удалось записать email. Попробуйте ещё раз чуть позже.');
      }
    } catch (ignore) {}
  }
  return ok_();
}

/** Возвращает список корректных email из текста (без дублей). */
function extractEmails_(text) {
  var found = text.match(EMAIL_FIND_RE) || [];
  var result = [];
  found.forEach(function (candidate) {
    var clean = candidate.replace(/^[.\-]+|[.\-]+$/g, '');
    if (EMAIL_RE.test(clean) && clean.indexOf('..') === -1 && result.indexOf(clean) === -1) {
      result.push(clean);
    }
  });
  return result;
}

/** Дописывает строки [дата и время, email, telegram] на лист "Задача 2". */
function appendEmails_(emails, who) {
  var lock = LockService.getScriptLock();
  lock.waitLock(10000);
  try {
    var ss = SpreadsheetApp.openById(SPREADSHEET_ID);
    var sheet = ss.getSheetByName(SHEET_NAME);
    if (!sheet) {
      sheet = ss.insertSheet(SHEET_NAME);
    }
    if (sheet.getLastRow() === 0) {
      sheet.appendRow(HEADER);
      sheet.getRange(1, 1, 1, HEADER.length).setFontWeight('bold');
    }
    var tz = ss.getSpreadsheetTimeZone() || Session.getScriptTimeZone() || 'Europe/Moscow';
    var stamp = Utilities.formatDate(new Date(), tz, 'dd.MM.yyyy HH:mm:ss');
    emails.forEach(function (email) {
      sheet.appendRow([stamp, email, who]);
    });
    return stamp;
  } finally {
    lock.releaseLock();
  }
}

function sendMessage_(chatId, text) {
  var token = getToken_();
  var response = UrlFetchApp.fetch('https://api.telegram.org/bot' + token + '/sendMessage', {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ chat_id: chatId, text: text }),
    muteHttpExceptions: true
  });
  if (response.getResponseCode() !== 200) {
    console.error('Telegram ответил ' + response.getResponseCode() + ': ' + response.getContentText());
  }
}

function getToken_() {
  var token = PropertiesService.getScriptProperties().getProperty('TELEGRAM_TOKEN');
  if (!token) {
    throw new Error('Не задано свойство скрипта TELEGRAM_TOKEN');
  }
  return token;
}

/**
 * Привязывает бота к веб-приложению.
 * Перед запуском сохраните URL веб-приложения в свойстве скрипта WEB_APP_URL
 * (заканчивается на /exec).
 */
function setWebhook() {
  var url = PropertiesService.getScriptProperties().getProperty('WEB_APP_URL');
  if (!url) {
    throw new Error('Не задано свойство скрипта WEB_APP_URL');
  }
  var response = UrlFetchApp.fetch('https://api.telegram.org/bot' + getToken_() + '/setWebhook', {
    method: 'post',
    contentType: 'application/json',
    payload: JSON.stringify({ url: url, allowed_updates: ['message', 'edited_message'] }),
    muteHttpExceptions: true
  });
  console.log(response.getContentText());
}

/** Показывает последнюю ошибку обработки сообщения. */
function showLastError() {
  console.log(PropertiesService.getScriptProperties().getProperty('LAST_ERROR'));
}

/** Проверка записи в таблицу прямо из редактора. */
function testAppend() {
  console.log(appendEmails_(['editor.test@example.com'], 'editor'));
}

/** Показывает текущее состояние вебхука в журнале выполнения. */
function getWebhookInfo() {
  var response = UrlFetchApp.fetch('https://api.telegram.org/bot' + getToken_() + '/getWebhookInfo', {
    muteHttpExceptions: true
  });
  console.log(response.getContentText());
}

/** Отключает вебхук (например, перед переходом на Python-версию). */
function deleteWebhook() {
  var response = UrlFetchApp.fetch('https://api.telegram.org/bot' + getToken_() + '/deleteWebhook', {
    muteHttpExceptions: true
  });
  console.log(response.getContentText());
}

/**
 * Ничего не возвращаем: ответ ContentService у Apps Script уходит через
 * редирект 302, а Telegram считает его ошибкой и шлёт апдейт повторно.
 * Пустой ответ даёт 200.
 */
function ok_() {
  return;
}

/** Защита от повторной обработки одного и того же апдейта. */
function seen_(updateId) {
  if (updateId === undefined || updateId === null) return false;
  var cache = CacheService.getScriptCache();
  var key = 'upd_' + updateId;
  if (cache.get(key)) return true;
  cache.put(key, '1', 21600);
  return false;
}
