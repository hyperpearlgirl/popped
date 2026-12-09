/**
 * Popped missing-movie reports.
 *
 * Attach this script to a Google Sheet (Extensions → Apps Script), then deploy it
 * as a web app. See apps-script/README.md for the steps.
 *
 * POST (from the Popped site): adds one report row. No personal data is sent:
 *   { kind: 'movie' | 'user-entered' | 'theater', title, date, theater, details }
 * GET ?action=list&since=<id>&token=<secret> (from the GitHub Action): returns new rows.
 */

var SHEET_NAME = 'Reports';
var HEADERS = ['id', 'received', 'kind', 'title', 'date', 'theater', 'details', 'key'];
var KINDS = ['movie', 'user-entered', 'theater'];
var MAX_PER_HOUR = 600;

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) sh.appendRow(HEADERS);
  return sh;
}

function json_(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj)).setMimeType(ContentService.MimeType.JSON);
}

function clean_(s, max) {
  s = String(s == null ? '' : s).replace(/[\u0000-\u001f]/g, ' ').trim();
  return s.length > max ? s.slice(0, max) : s;
}

function looksLikeJunk_(s) {
  return /https?:\/\/|www\.|<[a-z]|\bselect\b.+\bfrom\b/i.test(s);
}

function doPost(e) {
  try {
    var cache = CacheService.getScriptCache();
    var hourKey = 'count-' + new Date().toISOString().slice(0, 13);
    var count = Number(cache.get(hourKey) || 0);
    if (count >= MAX_PER_HOUR) return json_({ ok: false, error: 'busy' });
    cache.put(hourKey, String(count + 1), 3600);

    var body = JSON.parse(e.postData.contents);
    var kind = clean_(body.kind, 20);
    var title = clean_(body.title, 200);
    var date = clean_(body.date, 10);
    var theater = clean_(body.theater, 120);
    var details = body.details ? clean_(JSON.stringify(body.details), 4000) : '';

    if (KINDS.indexOf(kind) === -1) return json_({ ok: false, error: 'kind' });
    if (kind !== 'theater' && (!title || !/^\d{4}-\d{2}-\d{2}$/.test(date))) return json_({ ok: false, error: 'fields' });
    if (kind === 'theater' && !theater) return json_({ ok: false, error: 'fields' });
    if (looksLikeJunk_(title + ' ' + theater + ' ' + details)) return json_({ ok: false, error: 'junk' });

    var key = [kind, title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim(), kind === 'theater' ? '' : date.slice(0, 7), theater.toLowerCase()].join('|');
    if (cache.get('seen-' + key)) return json_({ ok: true, duplicate: true });

    var lock = LockService.getScriptLock();
    lock.waitLock(10000);
    try {
      var sh = sheet_();
      var last = sh.getLastRow();
      if (last > 1) {
        var keys = sh.getRange(2, 8, last - 1, 1).getValues();
        for (var i = 0; i < keys.length; i++) {
          if (keys[i][0] === key) {
            cache.put('seen-' + key, '1', 21600);
            return json_({ ok: true, duplicate: true });
          }
        }
      }
      var id = last; // header is row 1, so the first report gets id 1
      // Leading apostrophes keep Sheets from turning dates and titles into other types.
      sh.appendRow([id, new Date().toISOString(), kind, "'" + title, date ? "'" + date : '', "'" + theater, details, key]);
      cache.put('seen-' + key, '1', 21600);
      return json_({ ok: true });
    } finally {
      lock.releaseLock();
    }
  } catch (err) {
    return json_({ ok: false, error: 'bad request' });
  }
}

function doGet(e) {
  var token = PropertiesService.getScriptProperties().getProperty('READ_TOKEN');
  if (!token || e.parameter.token !== token) return json_({ ok: false, error: 'unauthorized' });
  if (e.parameter.action !== 'list') return json_({ ok: false, error: 'action' });
  var since = Number(e.parameter.since || 0);
  var sh = sheet_();
  var last = sh.getLastRow();
  if (last < 2) return json_({ ok: true, rows: [] });
  var values = sh.getRange(2, 1, last - 1, HEADERS.length).getValues();
  var rows = [];
  for (var i = 0; i < values.length; i++) {
    var r = values[i];
    if (Number(r[0]) <= since) continue;
    rows.push({ id: Number(r[0]), received: r[1], kind: r[2], title: r[3], date: String(r[4]).replace(/^'/, '').slice(0, 10), theater: r[5], details: r[6] ? JSON.parse(r[6]) : null });
  }
  return json_({ ok: true, rows: rows });
}
