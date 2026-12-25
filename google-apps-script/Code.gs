const SHEET_NAME = "Events";
const HEADERS = ["id", "title", "start", "end", "time", "location", "color"];
const ALLOWED_COLORS = ["blue", "purple", "orange", "teal", "pink"];

function doGet(e) {
  try {
    verifyToken_(e && e.parameter ? e.parameter.token : "");
    const sheet = getSheet_();
    const rows = sheet.getDataRange().getValues();
    const events = rows.slice(1)
      .filter(function (row) { return row[0] !== ""; })
      .map(function (row) {
        return {
          id: String(row[0]),
          title: String(row[1]),
          start: formatDate_(row[2]),
          end: formatDate_(row[3]),
          time: String(row[4] || ""),
          location: String(row[5] || ""),
          color: String(row[6])
        };
      });
    return json_({ ok: true, events: events });
  } catch (error) {
    return json_({ ok: false, error: error.message });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(10000);
    var body = JSON.parse(e.postData.contents);
    verifyToken_(body.token);
    if (!Array.isArray(body.events) || !body.events.every(isValidEvent_)) {
      throw new Error("Danh sách sự kiện không hợp lệ.");
    }

    var sheet = getSheet_();
    var values = [HEADERS].concat(body.events.map(function (event) {
      return [
        event.id,
        event.title,
        event.start,
        event.end,
        event.time,
        event.location,
        event.color
      ];
    }));
    sheet.clearContents();
    sheet.getRange(1, 1, values.length, HEADERS.length).setValues(values);
    return json_({ ok: true, events: body.events });
  } catch (error) {
    return json_({ ok: false, error: error.message });
  } finally {
    if (lock.hasLock()) lock.releaseLock();
  }
}

function getSheet_() {
  var spreadsheetId = PropertiesService.getScriptProperties().getProperty("SPREADSHEET_ID");
  if (!spreadsheetId) throw new Error("Chưa cấu hình Script Property SPREADSHEET_ID.");

  var spreadsheet = SpreadsheetApp.openById(spreadsheetId);
  var sheet = spreadsheet.getSheetByName(SHEET_NAME);
  if (!sheet) sheet = spreadsheet.insertSheet(SHEET_NAME);
  if (sheet.getLastRow() === 0) {
    sheet.getRange(1, 1, 1, HEADERS.length).setValues([HEADERS]);
  }
  return sheet;
}

function verifyToken_(token) {
  var expected = PropertiesService.getScriptProperties().getProperty("API_TOKEN");
  if (!expected) throw new Error("Chưa cấu hình Script Property API_TOKEN.");
  if (!token || token !== expected) throw new Error("Token không hợp lệ.");
}

function isValidEvent_(event) {
  return event &&
    typeof event.id === "string" &&
    typeof event.title === "string" &&
    /^\d{4}-\d{2}-\d{2}$/.test(event.start) &&
    /^\d{4}-\d{2}-\d{2}$/.test(event.end) &&
    typeof event.time === "string" &&
    typeof event.location === "string" &&
    ALLOWED_COLORS.indexOf(event.color) !== -1;
}

function formatDate_(value) {
  if (value instanceof Date) {
    return Utilities.formatDate(value, Session.getScriptTimeZone(), "yyyy-MM-dd");
  }
  return String(value);
}

function json_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
