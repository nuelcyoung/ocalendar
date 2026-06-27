/*** CONFIG ***/
const SHEET_ID = '';
const AVAILABILITY_TAB = 'Availability';
const BOOKINGS_TAB = 'Bookings';
const SETTINGS_TAB = 'Settings';

const APP_VERSION = '2.0.0';
const PROP_INSTALLED_AT = 'OCAL_INSTALLED_AT';
const PROP_VERSION = 'OCAL_VERSION';

// Anti-abuse limits for the public booking endpoint (rolling 1-hour window).
const RATE_LIMIT_PER_EMAIL = 3;    // max bookings per email address
const RATE_LIMIT_GLOBAL = 30;      // max bookings across all visitors
const RATE_LIMIT_WINDOW_SEC = 3600;

const BOOKINGS_HEADER = [
  'BookingId', 'Date', 'Time', 'Name', 'Email', 'Phone',
  'Notes', 'Created', 'EventId', 'MeetLink', 'Status', 'CancelToken'
];

const getSpreadsheet_ = () => SHEET_ID ? SpreadsheetApp.openById(SHEET_ID) : SpreadsheetApp.getActive();

/*** MENU ***/
function onOpen() {
  const menu = SpreadsheetApp.getUi().createMenu('📅 oCalendar');
  const items = isInstalled_()
    ? [['Show booking link', 'showBookingUrl'], ['View bookings', 'jumpToBookings'], ['Cancel a booking…', 'showCancelDialog'],
       null, ['Install status', 'showStatus'], ['Reset everything…', 'resetWithConfirm']]
    : [['Run setup', 'setup'], null, ['About', 'showAbout']];
  items.forEach(i => i ? menu.addItem(i[0], i[1]) : menu.addSeparator());
  menu.addToUi();
}

/*** SETUP / RESET ***/
function setup() {
  const ui = SpreadsheetApp.getUi();
  const ss = getSpreadsheet_();
  if (!ss) throw new Error('Open this from inside the Google Sheet (Extensions → Apps Script).');

  if (isInstalled_()) return toast_(ss, 'Already installed — use the 📅 oCalendar menu.');

  try {
    ensureTab_(ss, AVAILABILITY_TAB, seedAvailability_());
    ensureTab_(ss, BOOKINGS_TAB, [BOOKINGS_HEADER]);
    ensureTab_(ss, SETTINGS_TAB, seedSettings_());

    _settingsCache = null;
    formatTabs_(ss);
    removeBlankDefaultSheet_(ss);

    setProp_(PROP_INSTALLED_AT, new Date().toISOString());
    setProp_(PROP_VERSION, APP_VERSION);
    onOpen();
    activate_(ss, SETTINGS_TAB);
    toast_(ss, 'Setup complete. Customize the Settings tab, then deploy the web app.', 'oCalendar', 8);
  } catch (err) {
    safeAlert_(ui, 'Setup failed', 'Something went wrong. Check the script execution log for details.');
  }
}

function reset_() {
  const ss = getSpreadsheet_();
  if (!ss.getSheetByName('__scratch')) ss.insertSheet('__scratch');
  [AVAILABILITY_TAB, BOOKINGS_TAB, SETTINGS_TAB].forEach(name => {
    const sh = ss.getSheetByName(name);
    if (sh) ss.deleteSheet(sh);
  });
  const scratch = ss.getSheetByName('__scratch');
  if (scratch) { scratch.setName('Sheet1'); scratch.clear(); }

  delProp_(PROP_INSTALLED_AT);
  delProp_(PROP_VERSION);
  _settingsCache = null;
  try { onOpen(); } catch (e) {}
}

function resetWithConfirm() {
  const ui = SpreadsheetApp.getUi();
  const r = ui.alert('Reset oCalendar?',
    'This deletes the Availability, Bookings and Settings tabs and clears the install state. ' +
    'Run setup again to reinstall.\n\nContinue?', ui.ButtonSet.YES_NO);
  if (r === ui.Button.YES) reset_();
}

/*** MENU HANDLERS ***/
function showAbout() {
  const html =
    '<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;padding:18px;line-height:1.6;color:#1a1816">' +
      '<h2 style="margin:0 0 8px;color:#d64527">oCalendar</h2>' +
      '<p style="margin:0 0 12px;color:#373737">A self-contained booking page that runs straight from this Google Sheet.</p>' +
      '<ul style="margin:0 0 12px;padding-left:18px;color:#373737">' +
        '<li>List your open times per weekday in the <b>Availability</b> tab</li>' +
        '<li>Deploy the script once as a web app</li>' +
        '<li>Share the link — visitors pick a slot and leave their details</li>' +
        '<li>Each booking lands in the <b>Bookings</b> tab with a Google Meet link</li>' +
        '<li>Both sides receive a confirmation email</li>' +
      '</ul>' +
      '<p style="margin:0;color:#888;font-size:13px">Open 📅 oCalendar → Run setup to begin.</p>' +
    '</div>';
  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutput(html).setWidth(440).setHeight(340), 'About oCalendar');
}

function showBookingUrl() {
  let url = cleanExecUrl_(settingStr_('web_app_url', ''));
  if (!url) { try { url = cleanExecUrl_(ScriptApp.getService().getUrl()); } catch (e) {} }
  const valid = !!url && url.includes('/exec');

  const shareBlock = valid
    ? `<p style="font-size:13px;color:#373737;margin:0 0 6px">Share this link — anyone can book a time with you:</p>
       <p style="background:#faf8f5;border:1px solid #ddd8d2;border-radius:8px;padding:12px;word-break:break-all;font-size:13px;margin:0 0 18px">
         <a href="${escapeAttr_(url)}" target="_blank" style="color:#d64527;text-decoration:none">${escapeHtml_(url)}</a>
       </p>`
    : '<p style="font-size:13px;color:#373737;margin:0 0 14px">Deploy the web app first (Deploy → New deployment → Web app, ' +
      'Execute as: Me · Access: Anyone), then paste the <code>/exec</code> URL below.</p>';

  const html =
    '<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;padding:20px;color:#1a1816">' +
      '<h3 style="margin:0 0 12px;color:#d64527">Booking link</h3>' + shareBlock +
      `<label style="display:block;font-size:12px;font-weight:600;margin:0 0 6px">${valid ? 'Update saved URL' : 'Paste your web app URL'}</label>` +
      '<input id="u" type="url" value="' + escapeAttr_(valid ? url : '') + '" ' +
        'placeholder="https://script.google.com/macros/s/XXXX/exec" ' +
        'style="width:100%;padding:10px;border:1.5px solid #ddd8d2;border-radius:8px;font-size:13px;box-sizing:border-box;margin:0 0 12px">' +
      '<button id="save" style="background:#d64527;color:#fff;border:0;padding:10px 18px;border-radius:8px;font-weight:600;cursor:pointer;font-family:inherit">Save</button>' +
      '<span id="m" style="margin-left:10px;font-size:13px"></span>' +
      '<script>' +
        'function show(t,c){var m=document.getElementById("m");m.textContent=t;m.style.color=c;}' +
        'document.getElementById("save").onclick=function(){' +
          'var u=document.getElementById("u").value.trim();' +
          'if(!u){show("Paste a URL.","#c0392b");return;}' +
          'show("Saving…","#d64527");' +
          'google.script.run' +
            '.withSuccessHandler(function(){show("\u2713 Saved","#15803d");setTimeout(function(){google.script.host.close();},700);})' +
            '.withFailureHandler(function(e){show("\u2717 Could not save. Please try again.","#c0392b");})' +
            '.saveWebAppUrl(u);' +
        '};' +
      '</script>' +
    '</div>';

  SpreadsheetApp.getUi().showModalDialog(
    HtmlService.createHtmlOutput(html).setWidth(560).setHeight(valid ? 360 : 320), 'Booking link');
}

function saveWebAppUrl(url) {
  requireOwner_();
  url = cleanExecUrl_(url);
  if (!url) throw new Error('Please paste a URL.');
  if (!url.includes('script.google.com')) throw new Error('That is not an Apps Script URL.');
  if (!url.includes('/exec')) throw new Error('The URL must end in /exec.');
  setSetting_('web_app_url', url);
}

function jumpToBookings() { activate_(getSpreadsheet_(), BOOKINGS_TAB); }

function showCancelDialog() {
  const ui = SpreadsheetApp.getUi();
  const list = listConfirmedBookings_();
  if (!list.length) return safeAlert_(ui, 'Nothing to cancel', 'There are no active bookings right now.');

  const options = list.map(b =>
    `<option value="${escapeAttr_(b.id)}">${escapeHtml_(b.label)}</option>`
  ).join('');

  const html =
    '<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;padding:20px;color:#1a1816">' +
      '<h3 style="margin:0 0 12px;color:#d64527">Cancel a booking</h3>' +
      '<p style="font-size:13px;color:#373737;margin:0 0 12px">The visitor is emailed a cancellation and the calendar event is removed. ' +
      'The slot becomes bookable again.</p>' +
      '<label style="display:block;font-size:12px;font-weight:600;margin:0 0 6px">Booking</label>' +
      `<select id="b" style="width:100%;padding:10px;border:1.5px solid #ddd8d2;border-radius:8px;font-size:13px;box-sizing:border-box;margin:0 0 14px;font-family:inherit">${options}</select>` +
      '<button id="go" style="background:#d64527;color:#fff;border:0;padding:10px 18px;border-radius:8px;font-weight:600;cursor:pointer;font-family:inherit">Cancel this booking</button>' +
      '<span id="m" style="margin-left:10px;font-size:13px"></span>' +
      '<script>' +
        'var armed=false;' +
        'function show(t,c){var m=document.getElementById("m");m.textContent=t;m.style.color=c;}' +
        'var go=document.getElementById("go");' +
        'go.onclick=function(){' +
          'var id=document.getElementById("b").value;' +
          'if(!id){show("Pick a booking.","#c0392b");return;}' +
          'if(!armed){armed=true;go.textContent="Click again to confirm";show("This cannot be undone.","#373737");return;}' +
          'show("Cancelling…","#d64527");go.disabled=true;' +
          'google.script.run' +
            '.withSuccessHandler(function(r){' +
              'if(r&&r.error){show("\u2717 "+r.error,"#c0392b");go.disabled=false;armed=false;go.textContent="Cancel this booking";return;}' +
              'show("\u2713 Cancelled","#15803d");setTimeout(function(){google.script.host.close();},900);' +
            '})' +
            '.withFailureHandler(function(e){show("\u2717 Could not cancel. Please try again.","#c0392b");go.disabled=false;armed=false;go.textContent="Cancel this booking";})' +
            '.cancelBooking(id);' +
        '};' +
      '</script>' +
    '</div>';

  ui.showModalDialog(HtmlService.createHtmlOutput(html).setWidth(520).setHeight(280), 'Cancel a booking');
}

function showStatus() {
  let liveUrl = '';
  try { liveUrl = cleanExecUrl_(ScriptApp.getService().getUrl()); } catch (e) {}
  const saved = cleanExecUrl_(settingStr_('web_app_url', ''));
  SpreadsheetApp.getUi().alert(
    'oCalendar — status\n\n' +
    `Version:     ${APP_VERSION}\n` +
    `Installed:   ${prop_(PROP_INSTALLED_AT) || 'not yet'}\n` +
    `Web app URL: ${saved || liveUrl || 'not deployed'}`
  );
}

/*** SETTINGS ***/
function seedSettings_() {
  const email = Session.getActiveUser().getEmail() || Session.getEffectiveUser().getEmail() || 'you@example.com';
  return [
    ['setting', 'value', 'what it does'],
    ['business_name', 'Set your business name', 'Your business name (header + emails)'],
    ['appointment_label', 'Consultation', 'The label for appointments (e.g. "Consultation", "Session")'],
    ['owner_name', 'Your Name', 'Who emails are signed from'],
    ['owner_email', email, 'Where booking notifications are sent'],
    ['brand_color', '#d64527', 'Accent color on the booking page + email header'],
    ['days_ahead', 30, 'How many days into the future visitors can book'],
    ['appointment_duration_min', 60, 'Length of each appointment in minutes'],
    ['notify_owner', true, 'Email YOU when someone books'],
    ['confirmation_subject', 'Your {{appointment_label}} is confirmed for {{date}} at {{time}}', 'Visitor confirmation email subject'],
    ['confirmation_message', 'Thank you for booking. Your appointment is confirmed and we look forward to meeting you.', 'Personal message in confirmation email'],
    ['web_app_url', '', 'Paste your deployed Web App URL here']
  ];
}

let _settingsCache = null;
const loadSettings_ = () => {
  if (_settingsCache) return _settingsCache;
  const sh = ensureTab_(getSpreadsheet_(), SETTINGS_TAB, seedSettings_());
  const values = sh.getDataRange().getValues();
  const map = {};
  for (let i = 1; i < values.length; i++) {
    const key = String(values[i][0]).trim();
    if (key) map[key] = values[i][1];
  }
  return _settingsCache = map;
};

const isEmpty_ = v => v === '' || v == null;
const settingVal_ = key => loadSettings_()[key];
const settingStr_ = (key, def) => {
  const v = settingVal_(key);
  return isEmpty_(v) ? def : String(v).trim();
};
const settingNum_ = (key, def) => {
  const v = settingVal_(key);
  const n = Number(v);
  return (isEmpty_(v) || isNaN(n)) ? def : n;
};
const settingBool_ = (key, def) => {
  const v = settingVal_(key);
  if (isEmpty_(v)) return def;
  if (typeof v === 'boolean') return v;
  return ['true', 'yes', '1'].includes(String(v).trim().toLowerCase());
};

function setSetting_(key, value) {
  const sh = ensureTab_(getSpreadsheet_(), SETTINGS_TAB, seedSettings_());
  const keys = sh.getRange(1, 1, Math.max(sh.getLastRow(), 1), 1).getValues();
  for (let i = 1; i < keys.length; i++) {
    if (String(keys[i][0]).trim() === key) {
      sh.getRange(i + 1, 2).setValue(value);
      _settingsCache = null;
      return;
    }
  }
  sh.appendRow([key, value, '']);
  _settingsCache = null;
}

/*** WEB APP ENTRY ***/
function doGet(e) {
  const params = e?.parameter || {};
  if (params.action === 'cancel') return renderCancelPage_(params.id, params.t);
  if (params.action === 'reschedule') return renderReschedulePage_(params.id, params.t);
  return renderBookingPage_(null);
}

function renderBookingPage_(reschedule) {
  const t = HtmlService.createTemplateFromFile('Index');
  const businessName = settingStr_('business_name', '');
  const brand = settingStr_('brand_color', '#d64527');
  const rgb = hexToRgb_(brand);

  t.businessName = businessName;
  t.businessNameJs = jsString_(businessName);
  t.brand = brand;
  t.brandSoft = `rgba(${rgb.r},${rgb.g},${rgb.b},0.12)`;
  t.brandTint = `rgba(${rgb.r},${rgb.g},${rgb.b},0.04)`;
  t.config = JSON.stringify({
    daysAhead: settingNum_('days_ahead', 30),
    availableWeekdays: loadAvailability_().map(a => a.weekday),
    reschedule: reschedule || null
  }).replace(/</g, '\\u003c');
  return t.evaluate()
    .setTitle(businessName || 'Book a meeting')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function renderReschedulePage_(idRaw, tokenRaw) {
  const id = safeParam_(idRaw);
  const token = safeParam_(tokenRaw);
  const label = settingStr_('appointment_label', 'appointment');
  const info = getCancelInfo_(id, token);

  if (info.error) return cancelPageOutput_(cancelState_('Link not valid', escapeHtml_(info.error)), 'Reschedule');
  if (info.status === 'cancelled') {
    return cancelPageOutput_(
      cancelState_('Cannot reschedule', `This ${escapeHtml_(label)} was cancelled. Please book a new time instead.`),
      'Reschedule');
  }
  return renderBookingPage_({ id, token, oldDateLabel: info.dateLabel, oldTime: info.time });
}

/*** CANCEL PAGE (visitor self-service) ***/
function renderCancelPage_(idRaw, tokenRaw) {
  const id = safeParam_(idRaw);
  const token = safeParam_(tokenRaw);
  const brand = settingStr_('brand_color', '#d64527');
  const businessName = settingStr_('business_name', '');
  const label = settingStr_('appointment_label', 'appointment');

  const info = getCancelInfo_(id, token);

  let inner;
  if (info.error) {
    inner = cancelState_('Link not valid', escapeHtml_(info.error));
  } else if (info.status === 'cancelled') {
    inner = cancelState_(capitalize_(label) + ' already cancelled',
      `This ${escapeHtml_(label)} on <b>${escapeHtml_(info.dateLabel)} at ${escapeHtml_(info.time)}</b> is already cancelled.`);
  } else {
    inner =
      `<h2 style="margin:0 0 6px;font-size:20px;color:#1a1816;">Cancel your ${escapeHtml_(label)}?</h2>` +
      `<p style="margin:0 0 18px;color:#373737;font-size:14px;">This frees the slot for someone else. You'll get a confirmation email.</p>` +
      `<div style="background:#faf8f5;border:1px solid #ddd8d2;border-radius:10px;padding:16px 18px;margin:0 0 22px;">` +
        `<div style="font-size:16px;font-weight:600;color:#1a1816;">${escapeHtml_(info.dateLabel)}</div>` +
        `<div style="font-size:15px;color:#373737;margin-top:2px;">${escapeHtml_(info.time)}</div>` +
      `</div>` +
      `<button id="go" style="background:${brand};color:#fff;border:0;padding:12px 24px;border-radius:9px;font-weight:600;font-size:15px;cursor:pointer;font-family:inherit;">Cancel this booking</button>` +
      `<div id="m" style="margin-top:14px;font-size:14px;min-height:18px;"></div>` +
      `<script>` +
        `var ID=${jsString_(id)},TK=${jsString_(token)},DONE=${jsString_(cancelDoneInner_(brand, label))};` +
        `function show(t,c){var m=document.getElementById("m");m.textContent=t;m.style.color=c;}` +
        `var go=document.getElementById("go");` +
        `go.onclick=function(){go.disabled=true;show("Cancelling…","#373737");` +
          `google.script.run.withSuccessHandler(function(r){` +
            `if(r&&r.error){show(r.error,"#c0392b");go.disabled=false;return;}` +
            `document.getElementById("card").innerHTML=DONE;` +
          `}).withFailureHandler(function(e){show("Something went wrong. Please try again.","#c0392b");go.disabled=false;}).cancelByToken(ID,TK);` +
        `};` +
      `</script>`;
  }

  return cancelPageOutput_(inner, 'Cancel booking');
}

function cancelPageOutput_(inner, title) {
  return HtmlService.createHtmlOutput(cancelPageHtml_(settingStr_('business_name', ''), inner))
    .setTitle(title || 'Booking')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function getCancelInfo_(id, token) {
  if (!id || !token) return { error: 'This cancellation link is incomplete.' };
  const data = getBookingsData_();
  if (!data.sh || data.idx.id < 0 || data.idx.token < 0) return { error: 'Cancellation is not available.' };

  const match = data.rows.find(r => r.id === id);
  if (!match || !match.token || !timingSafeEqual_(match.token, token)) {
    return { error: 'This cancellation link is invalid or has expired.' };
  }
  let dateLabel = match.date;
  try { dateLabel = Utilities.formatDate(parseDateOnly_(match.date), Session.getScriptTimeZone(), 'EEEE, MMMM d, yyyy'); } catch (e) {}
  return { status: match.status.toLowerCase(), time: match.time, dateLabel };
}

function cancelPageHtml_(businessName, inner) {
  return '<!doctype html><html><head><meta charset="utf-8"></head>' +
    '<body style="margin:0;background:#f5f0eb;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;padding:32px 16px;">' +
      '<div style="max-width:460px;margin:0 auto;">' +
        `<div style="text-align:center;margin-bottom:16px;font-size:18px;font-weight:700;color:#1a1816;">${escapeHtml_(businessName || '')}</div>` +
        `<div id="card" style="background:#fff;border-radius:16px;padding:28px;box-shadow:0 6px 30px rgba(0,0,0,.06);">${inner}</div>` +
      '</div>' +
    '</body></html>';
}

function cancelState_(title, bodyHtml) {
  return `<h2 style="margin:0 0 12px;font-size:20px;color:#1a1816;">${escapeHtml_(title)}</h2>` +
         `<p style="margin:0;color:#373737;font-size:15px;line-height:1.6;">${bodyHtml}</p>`;
}

function cancelDoneInner_(brand, label) {
  return '<div style="text-align:center;">' +
    `<div style="width:64px;height:64px;border-radius:50%;background:rgba(0,0,0,.04);margin:0 auto 18px;line-height:64px;font-size:30px;color:${brand};">✓</div>` +
    '<h2 style="margin:0 0 10px;font-size:22px;color:#1a1816;">Booking cancelled</h2>' +
    `<p style="margin:0;color:#373737;font-size:15px;">Your ${escapeHtml_(label)} has been cancelled and a confirmation email is on its way.</p>` +
    '</div>';
}

/*** AVAILABILITY ***/
function seedAvailability_() {
  const sample = '9:00 AM, 10:00 AM, 11:00 AM, 2:00 PM, 3:00 PM';
  return [['Weekday', 'Times'], ['Monday', sample], ['Tuesday', sample], ['Wednesday', sample],
          ['Thursday', sample], ['Friday', sample]];
}

function loadAvailability_() {
  const sh = ensureTab_(getSpreadsheet_(), AVAILABILITY_TAB, seedAvailability_());
  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];

  const header = normalizeHeader_(values[0]);
  const wIdx = header.indexOf('weekday');
  const tIdx = header.indexOf('times');
  if (wIdx < 0 || tIdx < 0) throw new Error('Availability needs "Weekday" and "Times" headers');

  return values.slice(1)
    .map(row => ({ weekday: String(row[wIdx]).trim(), times: String(row[tIdx]).trim() }))
    .filter(r => r.weekday);
}

function getAvailableTimes(dateStr, ignoreId) {
  const weekday = Utilities.formatDate(parseDateOnly_(dateStr), Session.getScriptTimeZone(), 'EEEE');
  const row = loadAvailability_().find(a => a.weekday.toLowerCase() === weekday.toLowerCase());
  if (!row) return [];

  const booked = getBookedTimesForDate_(dateStr, ignoreId);
  return String(row.times).split(',').map(t => t.trim()).filter(Boolean)
    .filter(t => !booked.includes(t));
}

/*** BOOKINGS ***/
function getBookedTimesForDate_(dateStr, ignoreId) {
  const sh = getSpreadsheet_().getSheetByName(BOOKINGS_TAB);
  if (!sh) return [];

  const values = sh.getDataRange().getValues();
  if (values.length < 2) return [];

  const header = normalizeHeader_(values[0]);
  const dIdx = header.indexOf('date');
  const tIdx = header.indexOf('time');
  const sIdx = header.indexOf('status');
  const idIdx = header.indexOf('bookingid');
  if (dIdx < 0 || tIdx < 0) return [];

  const tz = Session.getScriptTimeZone();
  return values.slice(1)
    .filter(row => {
      if (normalizeDate_(row[dIdx], tz) !== dateStr) return false;
      if (sIdx >= 0 && String(row[sIdx]).trim().toLowerCase() === 'cancelled') return false;
      if (ignoreId && idIdx >= 0 && String(row[idIdx]).trim() === ignoreId) return false;
      return true;
    })
    .map(row => String(row[tIdx]).trim());
}

function createBooking(b) {
  if (!b?.date || !b?.time || !b?.name || !b?.email) return { error: 'Missing required fields.' };
  if (!isValidEmail_(b.email)) return { error: 'Please enter a valid email address.' };

  return withLock_(function () {
    if (!checkRateLimit_(b.email)) {
      return { error: 'Too many booking attempts right now. Please try again later.' };
    }
    if (!getAvailableTimes(b.date).includes(b.time)) {
      return { error: 'Sorry, that time was just taken. Please pick another.' };
    }
    return insertBooking_(b, {});
  });
}

function rescheduleBooking(oldId, token, b) {
  oldId = String(oldId || '').trim();
  token = String(token || '').trim();
  if (!oldId || !token) return { error: 'This reschedule link is invalid.' };
  if (!b?.date || !b?.time || !b?.name || !b?.email) return { error: 'Missing required fields.' };
  if (!isValidEmail_(b.email)) return { error: 'Please enter a valid email address.' };

  return withLock_(function () {
    const data = getBookingsData_();
    if (!data.sh || data.idx.id < 0 || data.idx.token < 0) {
      return { error: 'Reschedule is not available for this booking.' };
    }

    const old = data.rows.find(r => r.id === oldId);
    if (!old || !old.token || !timingSafeEqual_(old.token, token)) {
      return { error: 'This reschedule link is invalid or has expired.' };
    }
    if (old.status.toLowerCase() === 'cancelled') {
      return { error: 'This booking was cancelled and can no longer be rescheduled.' };
    }

    if (!getAvailableTimes(b.date, oldId).includes(b.time)) {
      return { error: 'Sorry, that time was just taken. Please pick another.' };
    }

    const result = insertBooking_(b, { notifyOwner: false });
    cancelRow_(data, old, { sendVisitorEmail: false });
    try { notifyOwnerRescheduled_(old, b); } catch (e) {}

    result.rescheduled_from = { date: old.date, time: old.time };
    return result;
  });
}

function insertBooking_(b, opts = {}) {
  const ss = getSpreadsheet_();
  const sh = ensureTab_(ss, BOOKINGS_TAB, [BOOKINGS_HEADER]);
  ensureBookingsColumns_(sh);

  let meetLink = '', eventId = '', calendarError = '';
  try {
    const ev = createCalendarEvent_(b);
    meetLink = ev.meetLink || '';
    eventId = ev.eventId || '';
  } catch (e) {
    calendarError = String(e?.message || e);
    console.warn('Calendar step failed (no Meet link): ' + calendarError);
  }

  const bookingId = newBookingId_();
  const cancelToken = newCancelToken_();
  sh.appendRow([
    bookingId,
    "'" + b.date,
    "'" + b.time,
    sanitizeCell_(b.name), sanitizeCell_(b.email), sanitizeCell_(b.phone || ''), sanitizeCell_(b.notes || ''),
    new Date(), eventId, meetLink, 'confirmed', cancelToken
  ]);

  sendConfirmation_(b, meetLink,
    actionUrl_('cancel', bookingId, cancelToken),
    actionUrl_('reschedule', bookingId, cancelToken));
  if (opts.notifyOwner !== false) notifyOwner_(b, meetLink);

  const result = { booking_id: bookingId, date: b.date, time: b.time, email: b.email, meet_link: meetLink };
  if (calendarError) result.calendar_error = 'Your booking is confirmed, but the calendar invite could not be created.';
  return result;
}

function newBookingId_() {
  return 'BK-' + Utilities.getUuid().replace(/-/g, '').slice(0, 16).toUpperCase();
}

function newCancelToken_() { return Utilities.getUuid().replace(/-/g, ''); }

function webAppUrl_() {
  let url = cleanExecUrl_(settingStr_('web_app_url', ''));
  if (!url || !url.includes('/exec')) {
    try { url = cleanExecUrl_(ScriptApp.getService().getUrl()); } catch (e) { url = ''; }
  }
  return (url && url.includes('/exec')) ? url : '';
}

function actionUrl_(action, bookingId, token) {
  const base = webAppUrl_();
  if (!base || !token) return '';
  return `${base}?action=${action}&id=${encodeURIComponent(bookingId)}&t=${encodeURIComponent(token)}`;
}

function ensureBookingsColumns_(sh) {
  const lastCol = Math.max(sh.getLastColumn(), 1);
  const header = sh.getRange(1, 1, 1, lastCol).getValues()[0].map(h => String(h).trim().toLowerCase());
  let next = sh.getLastColumn();
  BOOKINGS_HEADER.forEach(name => {
    if (!header.includes(name.toLowerCase())) sh.getRange(1, ++next).setValue(name);
  });
}

/*** CANCELLATION ***/
function getBookingsData_() {
  const sh = getSpreadsheet_().getSheetByName(BOOKINGS_TAB);
  if (!sh) return { sh: null, idx: {}, rows: [] };

  const values = sh.getDataRange().getValues();
  if (values.length < 2) return { sh, idx: {}, rows: [] };

  const header = normalizeHeader_(values[0]);
  const col = name => header.indexOf(name);
  const idx = {
    id: col('bookingid'), date: col('date'), time: col('time'), name: col('name'),
    email: col('email'), eventId: col('eventid'), status: col('status'), token: col('canceltoken')
  };
  const tz = Session.getScriptTimeZone();
  const get = (r, k) => idx[k] >= 0 ? r[idx[k]] : '';

  const rows = values.slice(1).map((r, i) => ({
    _row: i + 2,
    id: String(get(r, 'id')).trim(),
    date: idx.date >= 0 ? normalizeDate_(r[idx.date], tz) : '',
    time: String(get(r, 'time')).trim(),
    name: String(get(r, 'name')).trim(),
    email: String(get(r, 'email')).trim(),
    eventId: String(get(r, 'eventId')).trim(),
    status: String(get(r, 'status')).trim(),
    token: String(get(r, 'token')).trim()
  }));
  return { sh, idx, rows };
}

function listConfirmedBookings_() {
  return getBookingsData_().rows
    .filter(r => r.id && r.status.toLowerCase() !== 'cancelled')
    .sort((a, b) => bookingSortKey_(a) - bookingSortKey_(b))
    .map(r => ({ id: r.id, label: cancelLabel_(r) }));
}

function bookingSortKey_(r) {
  try { return parseDateTime_(r.date, r.time).getTime(); } catch (e) { return Number.MAX_SAFE_INTEGER; }
}

function cancelLabel_(r) {
  let datePart = r.date;
  try { datePart = Utilities.formatDate(parseDateOnly_(r.date), Session.getScriptTimeZone(), 'EEE, MMM d'); } catch (e) {}
  return `${datePart} · ${r.time} — ${r.name || '(no name)'}`;
}

function cancelBooking(bookingId) {
  requireOwner_();
  bookingId = String(bookingId || '').trim();
  if (!bookingId) return { error: 'No booking selected.' };

  return withLock_(function () {
    const data = getBookingsData_();
    if (!data.sh || data.idx.id < 0 || data.idx.status < 0) {
      return { error: 'The Bookings tab is missing the BookingId/Status columns.' };
    }

    const match = data.rows.find(r => r.id === bookingId);
    if (!match) return { error: 'Booking not found.' };
    if (match.status.toLowerCase() === 'cancelled') return { error: 'That booking is already cancelled.' };

    return cancelRow_(data, match, { notifyOwner: true });
  });
}

function cancelByToken(bookingId, token) {
  bookingId = String(bookingId || '').trim();
  token = String(token || '').trim();
  if (!bookingId || !token) return { error: 'This cancellation link is incomplete.' };

  return withLock_(function () {
    const data = getBookingsData_();
    if (!data.sh || data.idx.id < 0 || data.idx.status < 0 || data.idx.token < 0) {
      return { error: 'Cancellation is not available for this booking.' };
    }

    const match = data.rows.find(r => r.id === bookingId);
    if (!match || !match.token || !timingSafeEqual_(match.token, token)) {
      return { error: 'This cancellation link is invalid or has expired.' };
    }
    if (match.status.toLowerCase() === 'cancelled') {
      return { ok: true, already: true, date: match.date, time: match.time, name: match.name };
    }

    return cancelRow_(data, match, { notifyOwner: true });
  });
}

function cancelRow_(data, match, opts = {}) {
  if (!data.sh || data.idx.status < 0) {
    return { error: 'The Bookings tab is missing the Status column.' };
  }

  data.sh.getRange(match._row, data.idx.status + 1).setValue('cancelled');

  if (match.eventId) {
    try { Calendar.Events.remove('primary', match.eventId, { sendUpdates: 'none' }); }
    catch (e) { console.warn('Could not remove calendar event: ' + e); }
  }

  if (opts.sendVisitorEmail !== false && match.email) {
    try { sendCancellation_(match); } catch (e) { console.warn('Cancellation email failed: ' + e); }
  }

  if (opts.notifyOwner) {
    try { notifyOwnerCancelled_(match); } catch (e) { console.warn('Owner cancel notification failed: ' + e); }
  }

  return { ok: true, booking_id: match.id, date: match.date, time: match.time, name: match.name };
}

/*** CALENDAR + MEET ***/
function createCalendarEvent_(b) {
  const durationMin = settingNum_('appointment_duration_min', 30);
  const label = settingStr_('appointment_label', 'appointment');
  const start = parseDateTime_(b.date, b.time);
  const end = new Date(start.getTime() + durationMin * 60 * 1000);
  const tz = Session.getScriptTimeZone();

  const event = {
    summary: `${b.name} — ${label}`,
    description: `${b.notes || ''}\nPhone: ${b.phone || '—'}`,
    start: { dateTime: start.toISOString(), timeZone: tz },
    end: { dateTime: end.toISOString(), timeZone: tz },
    attendees: [{ email: b.email }],
    conferenceData: {
      createRequest: {
        requestId: Utilities.getUuid(),
        conferenceSolutionKey: { type: 'hangoutsMeet' }
      }
    }
  };

  let created = Calendar.Events.insert(event, 'primary', { conferenceDataVersion: 1, sendUpdates: 'all' });
  let meetLink = extractMeetLink_(created);

  for (let i = 0; i < 6 && !meetLink; i++) {
    Utilities.sleep(1500);
    created = Calendar.Events.get('primary', created.id, { conferenceDataVersion: 1 });
    meetLink = extractMeetLink_(created);
  }

  return { eventId: created.id, meetLink };
}

function extractMeetLink_(ev) {
  const video = ev?.conferenceData?.entryPoints?.find(e => e.entryPointType === 'video');
  return video?.uri || ev?.hangoutLink || '';
}

/*** EMAIL ***/
function emailCtx_(b) {
  const businessName = settingStr_('business_name', '');
  return {
    businessName,
    ownerName: settingStr_('owner_name', businessName),
    brand: settingStr_('brand_color', '#d64527'),
    label: settingStr_('appointment_label', 'appointment'),
    niceDate: friendlyDate_(b.date)
  };
}

function sendMail_(to, subject, html, text, name) {
  if (!to) return;
  try { MailApp.sendEmail({ to, subject, htmlBody: html, body: text, name }); }
  catch (e) { console.warn('Email failed: ' + e); }
}

function notifyOwner_(b, meetLink) {
  if (!settingBool_('notify_owner', true)) return;
  const { businessName, ownerName, brand, label, niceDate } = emailCtx_(b);
  const to = settingStr_('owner_email', '') || Session.getEffectiveUser().getEmail();
  if (!to) return;

  const subject = `New ${label}: ${b.name} — ${niceDate} at ${b.time}`;
  const rows = [['Name', b.name], ['Email', b.email], ['Phone', b.phone || '—'],
                ['Date', niceDate], ['Time', b.time], ['Notes', b.notes || '—']];
  const html = buildEmailHtml_({ brand, businessName, heading: 'New booking', message: `You have a new ${label}.`, rows, meetLink });
  const text = `You have a new ${label}.\n\n` + rows.map(r => `${r[0]}:  ${r[1]}`).join('\n') + (meetLink ? `\n\nGoogle Meet: ${meetLink}` : '');
  sendMail_(to, subject, html, text, businessName || ownerName);
}

function sendConfirmation_(b, meetLink, cancelUrl, rescheduleUrl) {
  const { businessName, ownerName, brand, label, niceDate } = emailCtx_(b);
  const ctx = { name: b.name, date: niceDate, time: b.time, appointment_label: label, business_name: businessName };
  const subject = applyTemplate_(settingStr_('confirmation_subject', `Your ${label} is confirmed for {{date}} at {{time}}`), ctx);
  const message = applyTemplate_(settingStr_('confirmation_message', 'Thank you for booking. Your appointment is confirmed.'), ctx);

  const html = buildEmailHtml_({
    brand, businessName,
    heading: capitalize_(label) + ' confirmed',
    greeting: 'Hi ' + escapeHtml_(b.name) + ',',
    message, meetLink, ownerName, cancelUrl, rescheduleUrl,
    rows: [['Date', niceDate], ['Time', b.time], ['With', businessName || ownerName]]
  });

  const text = [
    `Hi ${b.name},`, '', message, '',
    `Date: ${niceDate}`, `Time: ${b.time}`,
    meetLink ? `Google Meet: ${meetLink}` : '',
    rescheduleUrl ? `Reschedule: ${rescheduleUrl}` : '',
    cancelUrl ? `Cancel: ${cancelUrl}` : '',
    '', ownerName ? `— ${ownerName}` : ''
  ].join('\n');

  sendMail_(b.email, subject, html, text, businessName || ownerName);
}

function sendCancellation_(booking) {
  const { businessName, ownerName, brand, label, niceDate } = emailCtx_(booking);
  const subject = `Your ${label} on ${niceDate} has been cancelled`;
  const message = `Your ${label} below has been cancelled. If this wasn't expected, just reply to this email and we'll rebook you.`;

  const html = buildEmailHtml_({
    brand, businessName,
    heading: capitalize_(label) + ' cancelled',
    greeting: 'Hi ' + escapeHtml_(booking.name) + ',',
    message, ownerName,
    rows: [['Date', niceDate], ['Time', booking.time], ['With', businessName || ownerName]]
  });

  const text = [
    `Hi ${booking.name},`, '',
    `Your ${label} has been cancelled.`, '',
    `Date: ${niceDate}`, `Time: ${booking.time}`, '',
    ownerName ? `— ${ownerName}` : ''
  ].join('\n');

  sendMail_(booking.email, subject, html, text, businessName || ownerName);
}

function notifyOwnerCancelled_(booking) {
  if (!settingBool_('notify_owner', true)) return;
  const { businessName, ownerName, brand, label, niceDate } = emailCtx_(booking);
  const to = settingStr_('owner_email', '') || Session.getEffectiveUser().getEmail();
  if (!to) return;

  const subject = `Cancelled: ${booking.name} — ${niceDate} at ${booking.time}`;
  const html = buildEmailHtml_({
    brand, businessName,
    heading: 'Booking cancelled',
    message: `${booking.name} cancelled their ${label}. The slot is open for booking again.`,
    rows: [['Name', booking.name], ['Email', booking.email || '—'], ['Date', niceDate], ['Time', booking.time]]
  });
  const text = `${booking.name} cancelled their ${label}.\n\n` +
    `Date: ${niceDate}\nTime: ${booking.time}\nEmail: ${booking.email || '—'}`;
  sendMail_(to, subject, html, text, businessName || ownerName);
}

function notifyOwnerRescheduled_(oldB, newB) {
  if (!settingBool_('notify_owner', true)) return;
  const { businessName, ownerName, brand, label } = emailCtx_(newB);
  const to = settingStr_('owner_email', '') || Session.getEffectiveUser().getEmail();
  if (!to) return;

  const oldNice = friendlyDate_(oldB.date);
  const newNice = friendlyDate_(newB.date);
  const subject = `Rescheduled: ${newB.name} — now ${newNice} at ${newB.time}`;
  const html = buildEmailHtml_({
    brand, businessName,
    heading: 'Booking rescheduled',
    message: `${newB.name} moved their ${label}. The old slot is open again.`,
    rows: [['Name', newB.name], ['Email', newB.email || '—'],
           ['From', `${oldNice} at ${oldB.time}`], ['To', `${newNice} at ${newB.time}`]]
  });
  const text = `${newB.name} rescheduled their ${label}.\n\n` +
    `From: ${oldNice} at ${oldB.time}\nTo: ${newNice} at ${newB.time}\nEmail: ${newB.email || '—'}`;
  sendMail_(to, subject, html, text, businessName || ownerName);
}

function buildEmailHtml_(o) {
  const brand = o.brand || '#d64527';
  const rows = (o.rows || []).map(r =>
    `<tr><td style="padding:7px 14px;color:#666;font-size:13px;white-space:nowrap;">${escapeHtml_(r[0])}</td>` +
        `<td style="padding:7px 14px;color:#1a1816;font-size:14px;font-weight:600;">${escapeHtml_(r[1])}</td></tr>`
  ).join('');

  const meetBtn = o.meetLink
    ? `<div style="margin:24px 0 4px;"><a href="${escapeAttr_(o.meetLink)}" style="display:inline-block;background:${brand};color:#fff;text-decoration:none;padding:12px 28px;border-radius:8px;font-weight:600;font-size:14px;">Join Google Meet</a></div>`
    : '';

  const manageLinks = [
    o.rescheduleUrl && `<a href="${escapeAttr_(o.rescheduleUrl)}" style="color:${brand};text-decoration:underline;">Reschedule</a>`,
    o.cancelUrl && `<a href="${escapeAttr_(o.cancelUrl)}" style="color:${brand};text-decoration:underline;">Cancel</a>`
  ].filter(Boolean);
  const cancelLink = manageLinks.length
    ? `<p style="margin:18px 0 0;font-size:13px;color:#888;">Need to make a change? ${manageLinks.join(' &nbsp;·&nbsp; ')}</p>`
    : '';

  return `<div style="font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;background:#f5f0eb;padding:24px;">` +
    `<div style="max-width:520px;margin:0 auto;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,.06);">` +
      `<div style="background:${brand};padding:18px 28px;color:#fff;font-size:18px;font-weight:700;">${escapeHtml_(o.businessName || '')}</div>` +
      `<div style="padding:28px;">` +
        `<h2 style="margin:0 0 14px;font-size:20px;color:#1a1816;">${escapeHtml_(o.heading || '')}</h2>` +
        (o.greeting ? `<p style="margin:0 0 12px;color:#373737;font-size:14px;">${o.greeting}</p>` : '') +
        (o.message ? `<p style="margin:0 0 18px;color:#373737;font-size:14px;line-height:1.6;">${escapeHtml_(o.message)}</p>` : '') +
        `<table style="border-collapse:collapse;background:#faf8f5;border-radius:10px;">${rows}</table>` +
        meetBtn + cancelLink +
        (o.ownerName ? `<p style="margin:24px 0 0;color:#888;font-size:13px;">— ${escapeHtml_(o.ownerName)}</p>` : '') +
      `</div>` +
    `</div>` +
  `</div>`;
}

/*** TABS ***/
function ensureTab_(ss, name, seedRows) {
  let sh = ss.getSheetByName(name);
  if (!sh) sh = ss.insertSheet(name);
  if (sh.getLastRow() === 0 && seedRows?.length) {
    sh.getRange(1, 1, seedRows.length, seedRows[0].length).setValues(seedRows);
  }
  sh.setFrozenRows(1);
  return sh;
}

function formatTabs_(ss) {
  const brand = settingStr_('brand_color', '#d64527');

  [AVAILABILITY_TAB, BOOKINGS_TAB, SETTINGS_TAB].forEach(name => {
    const sh = ss.getSheetByName(name);
    if (!sh || sh.getLastColumn() < 1) return;
    sh.setFrozenRows(1);
    sh.getRange(1, 1, 1, sh.getLastColumn()).setFontWeight('bold').setBackground(brand).setFontColor('#ffffff');
  });

  const av = ss.getSheetByName(AVAILABILITY_TAB);
  if (av) { av.setColumnWidth(1, 140); av.setColumnWidth(2, 460); }

  const st = ss.getSheetByName(SETTINGS_TAB);
  if (st) {
    st.setColumnWidth(1, 200);
    st.setColumnWidth(2, 360);
    st.setColumnWidth(3, 480);
    st.getRange(2, 2, Math.max(st.getLastRow() - 1, 1), 2).setWrap(true);
  }

  const bk = ss.getSheetByName(BOOKINGS_TAB);
  if (bk) applyBookingStatusColors_(bk);
}

function applyBookingStatusColors_(sh) {
  const statusCol = BOOKINGS_HEADER.indexOf('Status') + 1;
  if (statusCol < 1) return;
  const col = columnLetter_(statusCol);
  const range = sh.getRange(2, 1, 1000, BOOKINGS_HEADER.length);
  const confirmed = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=$' + col + '2="confirmed"').setBackground('#e6f4ea').setRanges([range]).build();
  const cancelled = SpreadsheetApp.newConditionalFormatRule()
    .whenFormulaSatisfied('=$' + col + '2="cancelled"').setBackground('#fce8e6').setRanges([range]).build();
  sh.setConditionalFormatRules([confirmed, cancelled]);
}

function removeBlankDefaultSheet_(ss) {
  const def = ss.getSheetByName('Sheet1');
  if (def && def.getLastRow() === 0 && ss.getSheets().length > 1) {
    try { ss.deleteSheet(def); } catch (e) {}
  }
}

/*** HELPERS ***/
const normalizeHeader_ = row => row.map(h => String(h).trim().toLowerCase());

const applyTemplate_ = (tpl, ctx) =>
  String(tpl).replace(/\{\{\s*(\w+)\s*\}\}/g, (_, k) => ctx[k] == null ? '' : String(ctx[k]));

const friendlyDate_ = dateStr =>
  Utilities.formatDate(parseDateOnly_(dateStr), Session.getScriptTimeZone(), 'EEEE, MMMM d, yyyy');

function hexToRgb_(hex) {
  const h = String(hex || '').trim().replace(/^#/, '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  const n = parseInt(full, 16);
  if (isNaN(n)) return { r: 214, g: 69, b: 39 };
  return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
}

const escapeHtml_ = s =>
  String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const escapeAttr_ = s => escapeHtml_(s).replace(/'/g, '&#39;');

const safeParam_ = s => String(s || '').replace(/[^A-Za-z0-9_-]/g, '');

const jsString_ = s => JSON.stringify(String(s == null ? '' : s)).replace(/</g, '\\u003c');

const capitalize_ = s => {
  s = String(s || '');
  return s.charAt(0).toUpperCase() + s.slice(1);
};

const parseDateOnly_ = dateStr => {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(y, m - 1, d);
};

const normalizeDate_ = (val, tz) =>
  val instanceof Date ? Utilities.formatDate(val, tz, 'yyyy-MM-dd') : String(val).trim().slice(0, 10);

function parseDateTime_(dateStr, timeStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  const match = timeStr.trim().match(/^(\d{1,2}):(\d{2})\s*([AaPp][Mm])?$/);
  let hh = parseInt(match[1], 10);
  const mm = parseInt(match[2], 10);
  const ap = match[3] ? match[3].toUpperCase() : '';
  if (ap === 'PM' && hh < 12) hh += 12;
  if (ap === 'AM' && hh === 12) hh = 0;
  return new Date(y, m - 1, d, hh, mm, 0);
}

function columnLetter_(n) {
  let s = '';
  while (n > 0) {
    const m = (n - 1) % 26;
    s = String.fromCharCode(65 + m) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

const cleanExecUrl_ = url => {
  url = String(url || '').trim();
  const i = url.indexOf('/exec');
  return i >= 0 ? url.slice(0, i + 5) : url;
};

function withLock_(fn) {
  const lock = LockService.getScriptLock();
  try { lock.waitLock(10000); }
  catch (e) { return { error: 'Server busy, please try again.' }; }
  try { return fn(); } finally { lock.releaseLock(); }
}

/*** SECURITY HELPERS ***/
// Allow only the owner/editor running from the Sheet. For an anonymous web-app
// caller the active user's email is empty, so this throws; inside the bound
// spreadsheet the active and effective users match.
function requireOwner_() {
  const active = Session.getActiveUser().getEmail();
  if (!active || active !== Session.getEffectiveUser().getEmail()) {
    throw new Error('Not authorized.');
  }
}

// Neutralize spreadsheet formula injection: a leading =,+,-,@ (or whitespace
// control char) would otherwise be evaluated when the owner opens the sheet.
// The apostrophe is consumed by Sheets as the text-format marker on read-back.
const sanitizeCell_ = v => {
  const s = String(v == null ? '' : v);
  return /^[=+\-@\t\r\n]/.test(s) ? "'" + s : s;
};

const isValidEmail_ = s => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(s == null ? '' : s).trim());

// Length-independent, content-constant-time string comparison for tokens.
function timingSafeEqual_(a, b) {
  a = String(a == null ? '' : a);
  b = String(b == null ? '' : b);
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// Rolling 1-hour booking caps for the anonymous endpoint: per email and global.
// Increments only when the request is allowed through.
function checkRateLimit_(email) {
  const cache = CacheService.getScriptCache();
  if (!cache) return true;
  const ek = 'rl_e_' + Utilities.base64EncodeWebSafe(String(email || '').trim().toLowerCase());
  const gk = 'rl_global';
  const ec = Number(cache.get(ek) || 0);
  const gc = Number(cache.get(gk) || 0);
  if (ec >= RATE_LIMIT_PER_EMAIL || gc >= RATE_LIMIT_GLOBAL) return false;
  cache.put(ek, String(ec + 1), RATE_LIMIT_WINDOW_SEC);
  cache.put(gk, String(gc + 1), RATE_LIMIT_WINDOW_SEC);
  return true;
}

/*** SCRIPT PROPERTIES ***/
const prop_ = k => PropertiesService.getScriptProperties().getProperty(k);
const setProp_ = (k, v) => PropertiesService.getScriptProperties().setProperty(k, String(v));
const delProp_ = k => PropertiesService.getScriptProperties().deleteProperty(k);
const isInstalled_ = () => !!prop_(PROP_INSTALLED_AT);

/*** UI HELPERS ***/
const safeAlert_ = (ui, title, body) => { try { ui.alert(title, body, ui.ButtonSet.OK); } catch (e) {} };
const toast_ = (ss, msg, title, seconds) => { try { ss.toast(msg, title || 'oCalendar', seconds || 6); } catch (e) {} };
const activate_ = (ss, name) => { const sh = ss.getSheetByName(name); if (sh) ss.setActiveSheet(sh); };
