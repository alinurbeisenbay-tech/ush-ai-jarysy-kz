/**
 * Үш ай жарысы — деректер қоры (Google Sheets + Apps Script).
 * Бұл кодты Google кестесінің Extensions > Apps Script бөліміне қойып,
 * Deploy > New deployment > Web app (Execute as: Me, Who has access: Anyone) ретінде жарияла.
 */
var TZ = 'Asia/Aqtobe'; // Қазақстан уақыты, UTC+5
var HEAD = ['id', 'nick', 'pin', 'token', 'created', 'updated', 'pts', 'streak', 'quran_pct', 'book', 'book_pct', 'data', 'grp', 'admin'];
var ADMIN_COL = 14; // N бағаны: 1 деп жазылса, сол адам сайтта үш топтың рейтингін көреді.
var GRP_COL = 13; // M бағаны: топ нөмірі (1, 2 немесе 3). Адамды басқа топқа ауыстыру үшін осы ұяшықты өзгерт.
var START = '2026-12-10', END = '2027-03-08';
var MONTHS = [
  {from: '2026-12-10', to: '2027-01-08', q: 15, b: 20, z: 100, s: 100, fa: 1, th: 1},
  {from: '2027-01-09', to: '2027-02-07', q: 25, b: 25, z: 200, s: 200, fa: 2, th: 2},
  {from: '2027-02-08', to: '2027-03-08', q: 50, b: 30, z: 300, s: 300, fa: 7, th: 3}
];

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var s = ss.getSheetByName('players');
  if (!s) { s = ss.insertSheet('players'); s.appendRow(HEAD); s.setFrozenRows(1); }
  if (s.getRange(1, GRP_COL).getValue() !== 'grp') s.getRange(1, GRP_COL, 1, 2).setValues([['grp', 'admin']]);
  return s;
}
function grpOf_(v) { var g = parseInt(v, 10); return g >= 1 && g <= 3 ? g : 0; }
function out_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function today_() { return Utilities.formatDate(new Date(), TZ, 'yyyy-MM-dd'); }
function hash_(pin, id) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(pin) + ':' + id)
    .map(function (b) { return ('0' + (b & 255).toString(16)).slice(-2); }).join('');
}
function rows_() { var s = sheet_(); var v = s.getDataRange().getValues(); return {s: s, v: v}; }
function normNick_(n) { return String(n || '').trim().replace(/\s+/g, ' ').slice(0, 24); }

/* ---------- scoring (сайттағы кодпен бірдей) ---------- */
function addDays_(k, n) { var p = k.split('-'); var d = new Date(Date.UTC(+p[0], p[1] - 1, +p[2] + n)); return d.toISOString().slice(0, 10); }
function phase_(k) { for (var i = 0; i < MONTHS.length; i++) if (k >= MONTHS[i].from && k <= MONTHS[i].to) return MONTHS[i]; return k < START ? MONTHS[0] : MONTHS[2]; }
function weekStart_(k) { var p = k.split('-'); var d = new Date(Date.UTC(+p[0], p[1] - 1, +p[2])); var w = (d.getUTCDay() + 6) % 7; return addDays_(k, -w); }
function qm_(x) { return Math.floor(((+x.qs || 0) + (+x.qt || 0)) / 60); }
function bm_(x) { return Math.floor(((+x.bs || 0) + (+x.bt || 0)) / 60); }
function score_(d, today) {
  var pts = 0, mp = [0, 0, 0], weeks = {};
  Object.keys(d).forEach(function (k) {
    if (k < START || k > END || k > today) return;
    var x = d[k] || {}, m = phase_(k), mi = MONTHS.indexOf(m), q = qm_(x), b = bm_(x), z = +x.z || 0, s = +x.s || 0;
    var p = q + Math.floor(b / 2) + Math.floor(z / 33) + Math.floor(s / 33) + (x.fa ? 15 : 0) + (x.th ? 10 : 0);
    p += (q >= m.q ? 5 : 0) + (b >= m.b ? 5 : 0) + (z >= m.z ? 5 : 0) + (s >= m.s ? 5 : 0);
    pts += p; mp[mi] += p;
    var w = mi + ':' + weekStart_(k); weeks[w] = weeks[w] || {fa: 0, th: 0, m: m, mi: mi};
    weeks[w].fa += x.fa ? 1 : 0; weeks[w].th += x.th ? 1 : 0;
  });
  Object.keys(weeks).forEach(function (w) { var o = weeks[w], p = (o.fa >= o.m.fa ? 10 : 0) + (o.th >= o.m.th ? 10 : 0); pts += p; mp[o.mi] += p; });
  var st = 0, k = today;
  var ok = function (k) { return d[k] && qm_(d[k]) >= phase_(k).q; };
  if (!ok(k)) k = addDays_(k, -1);
  while (k >= START && ok(k)) { st++; k = addDays_(k, -1); }
  return {pts: pts, st: st, mp: mp};
}
function clean_(data) {
  var d = {}, src = (data && data.d) || {};
  Object.keys(src).forEach(function (k) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(k) || k < '2026-12-01' || k > '2027-03-10') return;
    var x = src[k] || {}, c = function (v, max) { v = Math.floor(+v || 0); return Math.max(0, Math.min(max, v)); };
    d[k] = {qs: c(x.qs, 21600), qt: c(x.qt, 14400), bs: c(x.bs, 21600), bt: c(x.bt, 14400), z: c(x.z, 20000), s: c(x.s, 20000), fa: x.fa ? 1 : 0, th: x.th ? 1 : 0};
  });
  var m = (data && data.m) || {};
  var books = {};
  Object.keys(m.books || {}).slice(0, 20).forEach(function (id) { var b = m.books[id] || []; books[String(id).slice(0, 60)] = [Math.max(0, +b[0] || 0), Math.max(1, +b[1] || 1)]; });
  return {d: d, m: {qpage: Math.max(0, Math.min(604, Math.floor(+m.qpage || 0))), books: books, cur: String(m.cur || '').slice(0, 60), curName: String(m.curName || '').slice(0, 80)}};
}

/* ---------- API ---------- */
function doGet(e) {
  var a = (e && e.parameter && e.parameter.a) || 'board';
  if (a === 'board') return out_({ok: true, players: [], total: null, need: 'token'});
  return out_({ok: false, err: 'unknown'});
}
function doPost(e) {
  var b = {};
  try { b = JSON.parse(e.postData.contents); } catch (err) { return out_({ok: false, err: 'bad_json'}); }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    if (b.a === 'register') return out_(register_(b));
    if (b.a === 'login') return out_(login_(b));
    if (b.a === 'save') return out_(save_(b));
    if (b.a === 'board') return out_(board_(b));
    if (b.a === 'setgroup') return out_(setgroup_(b));
    if (b.a === 'quiz') return out_(quiz_(b));
    if (b.a === 'answer') return out_(answer_(b));
    if (String(b.a).indexOf('adm_') === 0) return out_(admin_(b));
    return out_({ok: false, err: 'unknown'});
  } finally { lock.releaseLock(); }
}
function register_(b) {
  var nick = normNick_(b.nick), pin = String(b.pin || '');
  if (nick.length < 2) return {ok: false, err: 'nick_short'};
  if (!/^\d{4}$/.test(pin)) return {ok: false, err: 'pin'};
  var grp = grpOf_(b.grp) || 1; // топ жоқ: бәрі бір рейтингте
  var r = rows_();
  for (var i = 1; i < r.v.length; i++) if (String(r.v[i][1]).toLowerCase() === nick.toLowerCase()) return {ok: false, err: 'nick_taken'};
  var id = Utilities.getUuid().slice(0, 8), token = Utilities.getUuid();
  var now = new Date();
  r.s.appendRow([id, nick, hash_(pin, id), token, now, now, 0, 0, 0, '', 0, JSON.stringify({d: {}, m: {}}), grp]);
  return {ok: true, id: id, nick: nick, token: token, grp: grp, data: {d: {}, m: {}}};
}
function login_(b) {
  var nick = normNick_(b.nick), pin = String(b.pin || '');
  var r = rows_();
  for (var i = 1; i < r.v.length; i++) {
    var row = r.v[i];
    if (String(row[1]).toLowerCase() !== nick.toLowerCase()) continue;
    if (!/^\d{4}$/.test(pin)) return {ok: false, err: 'pin'};
    // PIN ұмытылса: кестеде осы адамның "pin" ұяшығын тазала. Келесі кіргенде жазылған PIN жаңа PIN болады.
    if (!row[2]) { r.s.getRange(i + 1, 3).setValue(hash_(pin, row[0])); }
    else if (hash_(pin, row[0]) !== row[2]) return {ok: false, err: 'pin_wrong'};
    var data = {}; try { data = JSON.parse(row[11] || '{}'); } catch (err) {}
    return {ok: true, id: row[0], nick: row[1], token: row[3], grp: grpOf_(row[12]), admin: String(row[13]).trim() === '1', data: data};
  }
  return {ok: false, err: 'not_found'};
}
function save_(b) {
  var r = rows_();
  for (var i = 1; i < r.v.length; i++) {
    if (r.v[i][3] !== b.token || !b.token) continue;
    var data = clean_(b.data);
    var sc = score_(data.d, today_());
    var cur = data.m.cur, bp = cur && data.m.books[cur] ? Math.round(Math.min(1, (data.m.books[cur][0] + 1) / data.m.books[cur][1]) * 100) : 0;
    r.s.getRange(i + 1, 6, 1, 7).setValues([[new Date(), sc.pts, sc.st, Math.round(data.m.qpage / 604 * 100), data.m.curName || '', bp, JSON.stringify(data)]]);
    return {ok: true, pts: sc.pts, st: sc.st};
  }
  return {ok: false, err: 'token'};
}

/* ---------- апталық квиз ---------- */
// "quiz" парағы: date | n | question | A | B | C | D | correct (A/B/C/D)
// "quiz_results" парағы автоматты түрде құрылады.
var QUIZ_TZS = [TZ];
function fmtDate_(v) { return (v instanceof Date) ? Utilities.formatDate(v, TZ, 'yyyy-MM-dd') : String(v).replace(/^'/, '').trim(); }
var QUIZ_TEST = ['2026-12-03']; // сынақ күндері: кез келген уақытта ашық
function openQuizDate_() {
  var now = new Date();
  var td = Utilities.formatDate(now, TZ, 'yyyy-MM-dd'); if (QUIZ_TEST.indexOf(td) >= 0) return td;
  for (var i = 0; i < QUIZ_TZS.length; i++) {
    var dow = Utilities.formatDate(now, QUIZ_TZS[i], 'u'), h = +Utilities.formatDate(now, QUIZ_TZS[i], 'H');
    if (dow === '5' && h >= 6 && h < 21) return Utilities.formatDate(now, QUIZ_TZS[i], 'yyyy-MM-dd');
  }
  return '';
}
function quizRows_(date) {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('quiz');
  if (!s) return [];
  return s.getDataRange().getValues().slice(1).filter(function (r) { return fmtDate_(r[0]) === date && r[2]; })
    .sort(function (a, b) { return a[1] - b[1]; });
}
function results_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName('quiz_results');
  if (!s) { s = ss.insertSheet('quiz_results'); s.appendRow(['id', 'nick', 'date', 'correct', 'pts', 'time', 'answers']); }
  return s;
}
function player_(token) {
  var r = rows_();
  for (var i = 1; i < r.v.length; i++) if (token && r.v[i][3] === token) return {id: r.v[i][0], nick: r.v[i][1]};
  return null;
}
function quiz_(b) {
  var date = openQuizDate_();
  if (!date) return {ok: true, open: false};
  var rows = quizRows_(date);
  if (!rows.length) return {ok: true, open: false, none: true};
  var p = player_(b.token), done = null;
  if (p) results_().getDataRange().getValues().slice(1).forEach(function (r) { if (r[0] === p.id && fmtDate_(r[2]) === date) done = {correct: +r[3], pts: +r[4]}; });
  return {ok: true, open: true, date: date, done: done,
    questions: rows.map(function (r) { return {q: String(r[2]), o: [r[3], r[4], r[5], r[6]].map(String)}; })};
}
function answer_(b) {
  var p = player_(b.token); if (!p) return {ok: false, err: 'token'};
  var date = openQuizDate_(); if (!date || date !== b.date) return {ok: false, err: 'closed'};
  var rows = quizRows_(date); if (!rows.length) return {ok: false, err: 'closed'};
  var rs = results_(), prev = rs.getDataRange().getValues().slice(1);
  for (var i = 0; i < prev.length; i++) if (prev[i][0] === p.id && fmtDate_(prev[i][2]) === date) return {ok: false, err: 'done'};
  var ans = (b.answers || []).slice(0, rows.length), correct = 0, key = [];
  rows.forEach(function (r, i) { var k = 'ABCD'.indexOf(String(r[7]).trim().toUpperCase()); key.push(k); if (+ans[i] === k) correct++; });
  var pts = correct + (correct === rows.length ? 3 : 0);
  rs.appendRow([p.id, p.nick, "'" + date, correct, pts, new Date(), JSON.stringify(ans)]);
  return {ok: true, correct: correct, total: rows.length, pts: pts, key: key};
}
function quizPts_() {
  var s = SpreadsheetApp.getActiveSpreadsheet().getSheetByName('quiz_results'), m = {};
  if (!s) return m;
  s.getDataRange().getValues().slice(1).forEach(function (r) {
    var id = r[0], d = fmtDate_(r[2]), mi = MONTHS.indexOf(phase_(d));
    m[id] = m[id] || {pts: 0, mp: [0, 0, 0]}; m[id].pts += +r[4] || 0; m[id].mp[mi] += +r[4] || 0;
  });
  return m;
}
function setgroup_(b) {
  var g = grpOf_(b.grp); if (!g) return {ok: false, err: 'grp'};
  var r = rows_();
  for (var i = 1; i < r.v.length; i++) {
    if (!b.token || r.v[i][3] !== b.token) continue;
    var cur = grpOf_(r.v[i][12]); if (cur) return {ok: true, grp: cur};
    r.s.getRange(i + 1, GRP_COL).setValue(g);
    return {ok: true, grp: g};
  }
  return {ok: false, err: 'token'};
}
// Рейтингті тек өз тобындағылар көреді.
function board_(b) {
  var r = rows_(), t = today_(), list = [], tq = 0, tb = 0, tz = 0, ts = 0, me = null;
  for (var i = 1; i < r.v.length; i++) if (b && b.token && r.v[i][3] === b.token) me = r.v[i];
  if (!me) return {ok: true, players: [], total: null, need: 'token'};
  var g = grpOf_(me[12]), admin = String(me[13]).trim() === '1';
  if (!g && !admin) return {ok: true, players: [], total: null, need: 'grp'};
  var QP = quizPts_();
  for (var i = 1; i < r.v.length; i++) {
    var row = r.v[i], data = {};
    if (!admin && grpOf_(row[12]) !== g) continue;
    try { data = JSON.parse(row[11] || '{}'); } catch (err) {}
    var d = data.d || {}, sc = score_(d, t);
    Object.keys(d).forEach(function (k) { if (k < START || k > END) return; tq += qm_(d[k]); tb += bm_(d[k]); tz += +d[k].z || 0; ts += +d[k].s || 0; });
    var qz = QP[row[0]]; if (qz) { sc.pts += qz.pts; for (var j = 0; j < 3; j++) sc.mp[j] += qz.mp[j]; }
    list.push({id: row[0], grp: grpOf_(row[12]), nick: row[1], pts: sc.pts, mp: sc.mp, st: sc.st, qp: +row[8] || 0, book: row[9] || '', bp: +row[10] || 0});
  }
  list.sort(function (a, b) { return b.pts - a.pts || b.st - a.st; });
  return {ok: true, today: t, grp: g, admin: admin, players: list, total: {q: tq, b: tb, z: tz, s: ts}};
}

/* ---------- әкімші беті ---------- */
// Кімде "players" парағының N бағанында (admin) 1 тұрса, сайтта "Басқару" бөлімі ашылады.
function quizSheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet(), s = ss.getSheetByName('quiz');
  if (!s) { s = ss.insertSheet('quiz'); s.appendRow(['date', 'n', 'question', 'A', 'B', 'C', 'D', 'correct']); s.setFrozenRows(1); }
  return s;
}
function admin_(b) {
  var r = rows_(), me = null;
  for (var i = 1; i < r.v.length; i++) if (b.token && r.v[i][3] === b.token) me = r.v[i];
  if (!me) return {ok: false, err: 'token'};
  if (String(me[13]).trim() !== '1') return {ok: false, err: 'not_admin'};
  if (b.a === 'adm_quiz') {
    var qs = {}, res = {};
    quizSheet_().getDataRange().getValues().slice(1).forEach(function (q) {
      if (!q[2]) return; var d = fmtDate_(q[0]); (qs[d] = qs[d] || []).push({n: +q[1] || 0, q: String(q[2]), o: [q[3], q[4], q[5], q[6]].map(String), c: 'ABCD'.indexOf(String(q[7]).trim().toUpperCase())});
    });
    Object.keys(qs).forEach(function (d) { qs[d].sort(function (x, y) { return x.n - y.n; }); });
    results_().getDataRange().getValues().slice(1).forEach(function (x) {
      var d = fmtDate_(x[2]); (res[d] = res[d] || []).push({nick: String(x[1]), correct: +x[3] || 0, pts: +x[4] || 0, time: x[5] instanceof Date ? Utilities.formatDate(x[5], TZ, 'dd.MM HH:mm') : String(x[5])});
    });
    return {ok: true, quiz: qs, results: res, test: QUIZ_TEST};
  }
  if (b.a === 'adm_quiz_save') {
    var date = String(b.date || ''), list = b.questions || [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return {ok: false, err: 'date'};
    if (list.length > 10) return {ok: false, err: 'too_many'};
    var add = [];
    for (var j = 0; j < list.length; j++) {
      var q = list[j] || {}, o = (q.o || []).map(function (x) { return String(x || '').trim().slice(0, 300); }), c = +q.c;
      if (!String(q.q || '').trim() || o.length !== 4 || o.some(function (x) { return !x; }) || !(c >= 0 && c <= 3)) return {ok: false, err: 'incomplete', n: j + 1};
      add.push(["'" + date, j + 1, String(q.q).trim().slice(0, 600), o[0], o[1], o[2], o[3], 'ABCD'[c]]);
    }
    var s = quizSheet_(), all = s.getDataRange().getValues();
    var keep = [all[0]].concat(all.slice(1).filter(function (x) { return fmtDate_(x[0]) !== date && String(x.join('')).trim(); })
      .map(function (x) { x = x.slice(); x[0] = "'" + fmtDate_(x[0]); return x; })); // күн мәтін ретінде қалады
    var out = keep.concat(add);
    s.clearContents();
    s.getRange(1, 1, out.length, 8).setValues(out.map(function (x) { x = x.slice(0, 8); while (x.length < 8) x.push(''); return x; }));
    return {ok: true, saved: add.length};
  }
  if (b.a === 'adm_resetpin') {
    for (var k = 1; k < r.v.length; k++) if (r.v[k][0] === b.id) { r.s.getRange(k + 1, 3).setValue(''); return {ok: true}; }
    return {ok: false, err: 'not_found'};
  }
  return {ok: false, err: 'unknown'};
}
