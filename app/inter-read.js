/* قراءة كشوف الجواري بين شركتين في قسطاس. منطق خالص بلا واجهة.
   المبالغ أعداد صحيحة بالأجزاء من ألف، والصافي = المدين − الدائن.
   القاعدة: لا يُحذف سطر بصمت. كل سطر في الملف إما حركة، أو سطر إجمالي، أو سطر فارغ، أو مشكلة تُعرض برقمها وتوقف المطابقة. */
(function (root) {
'use strict';
const DAY = 86400000, AR = '٠١٢٣٤٥٦٧٨٩', FA = '۰۱۲۳۴۵۶۷۸۹';
const digits = s => s.replace(/[٠-٩]/g, d => AR.indexOf(d)).replace(/[۰-۹]/g, d => FA.indexOf(d));
const plain = v => digits(String(v == null ? '' : v)).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, '').replace(/[\s\u00a0]+/g, ' ').trim();
/* توحيد الحروف للمقارنة فقط. النص المعروض يبقى كما كتبه المحاسب */
const norm = v => plain(v).toLowerCase().replace(/[\u064b-\u065f\u0670\u0640]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي');
const day = (y, m, d) => Math.round(Date.UTC(y, m - 1, d) / DAY);
const iso = n => new Date(n * DAY).toISOString().slice(0, 10);
const fmtDay = n => iso(n).split('-').reverse().join('/');
const money = n => (n / 1000).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 });
function fail(msg) { const e = new Error(msg); e.user = true; throw e; }

/* ---------- العملات ---------- */
const CURRENCIES = [
  { code: 'YER', name: 'يمني', dec: 2, alias: ['yemeni rial', 'yemen rial', 'yer', 'يمني', 'ريال يمني'] },
  { code: 'USD', name: 'دولار', dec: 2, alias: ['us dollar', 'usd', 'usa', 'دولار', 'دولار امريكي'] },
  { code: 'SAR', name: 'سعودي', dec: 2, alias: ['saudi arabia', 'saudi riyal', 'saudi rial', 'sar', 'سعودي', 'ريال سعودي'] },
  { code: 'OMR', name: 'عماني', dec: 3, alias: ['omanirial', 'omaniriyal', 'omani rial', 'omani riyal', 'rial omani', 'omr', 'عماني', 'ريال عماني'] },
  { code: 'AED', name: 'درهم', dec: 2, alias: ['uae dirham', 'united arab emirates dirham', 'aed', 'درهم', 'درهم اماراتي'] }
];
/* عملة غير معروفة تبقى باسمها ولا تُحذف */
function currency(v) { const n = norm(v); return CURRENCIES.find(c => c.alias.includes(n)) || { code: plain(v), name: plain(v), dec: 2, unknown: true }; }

/* ---------- الخلايا ---------- */
const val = c => (c && c.t !== 'z' && c.v != null && c.v !== '' ? c.v : null); // z: معادلة بلا قيمة محفوظة
const text = c => plain(val(c));
/* يرجع null للخلية الفارغة، وNaN لخلية فيها شيء لا يُفهم كمبلغ: الأولى صفر والثانية مشكلة */
function amount(c) {
  const v = val(c); if (v === null) return null;
  if (typeof v === 'number') return Number.isFinite(v) ? Math.round(v * 1000) : NaN;
  let s = digits(String(v)).replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff\s\u00a0]/g, '').replace(/٬/g, ',').replace(/٫/g, '.').replace(/−/g, '-');
  if (!s || s === '-') return null;
  if (/^\(.+\)$/.test(s)) s = '-' + s.slice(1, -1); else if (/^[\d.,]+-$/.test(s)) s = '-' + s.slice(0, -1);
  return /^-?(\d+|\d{1,3}(,\d{3})+)(\.\d+)?$/.test(s) ? Math.round(Number(s.replace(/,/g, '')) * 1000) : NaN;
}
function realDay(y, m, d) { const n = day(y, m, d), t = new Date(n * DAY); return m >= 1 && m <= 12 && t.getUTCDate() === d ? n : NaN; }
/* order: ترتيب اليوم والشهر في هذا الملف كله، ويُعرف من dateOrder */
function date(c, order) {
  const v = val(c); if (v === null) return null;
  if (v instanceof Date) return Math.floor((v.getTime() + DAY / 2) / DAY); // منتصف الليل المحلي قد يقع في اليوم السابق
  if (typeof v === 'number') return v > 20000 && v < 80000 ? Math.floor(v + 1e-6) - 25569 : NaN;
  const s = plain(v); let m = s.match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})(?!\d)/);
  if (m) return order === 'mdy' ? realDay(+m[3], +m[1], +m[2]) : realDay(+m[3], +m[2], +m[1]);
  m = s.match(/^(\d{4})[\/\-.](\d{1,2})[\/\-.](\d{1,2})(?!\d)/);
  return m ? realDay(+m[1], +m[2], +m[3]) : NaN;
}
/* الأصل يوم/شهر. لا نقلبه إلا إذا أثبت الملف نفسه أن الشهر أولاً */
function dateOrder(g, from, col) {
  let first = 0, second = 0;
  for (let i = from; i < g.rows; i++) { const m = text(g.at(i, col)).match(/^(\d{1,2})[\/\-.](\d{1,2})[\/\-.]\d{4}/); if (m) { if (+m[1] > 12) first++; if (+m[2] > 12) second++; } }
  return second && !first ? 'mdy' : 'dmy';
}

/* ---------- معرفة شكل الملف ---------- */
function grid(XLSX, ws) { const r = XLSX.utils.decode_range(ws['!ref'] || 'A1'); return { rows: r.e.r + 1, cols: Math.min(r.e.c + 1, 60), at: (i, j) => ws[XLSX.utils.encode_cell({ r: i, c: j })] }; }
const HEADS = {
  id: [/^internal id$/, /^المعرف( الداخلي)?$/], acct: [/^account$/, /^(اسم )?الحساب$/], memo: [/^memo( \(main\))?$/, /^(البيان|الوصف|الشرح)$/, /^description$/],
  doc: [/^document number$/, /^رقم (القيد|المستند|السند)$/, /^(number|doc no\.?|الرقم)$/], date: [/^(date|التاريخ)$/, /^تاريخ (القيد|المستند|الحركه)$/],
  type: [/^record type$/, /^type$/, /^نوع (القيد|المستند|السند)$/], cur: [/^(currency|العمله)$/],
  cr: [/credit.*foreign currency/, /^(credit|دائن|الدائن)$/], dr: [/debit.*foreign currency/, /^(debit|مدين|المدين)$/]
};
const CONVERTED = /^amount \((credit|debit)\)$/;
const REG = { date: /^(date|التاريخ)$/, doc: /^(number|الرقم)$/, dec: /^(payment|decrease|المدفوعات)$/, inc: /^(deposit|increase|الايداع)$/, bal: /^(balance|الرصيد)$/ };
const REQUIRED = ['date', 'doc', 'memo', 'dr', 'cr'];
function headerMap(g, i) {
  const h = []; for (let j = 0; j < g.cols; j++) h.push(norm(val(g.at(i, j)))); const map = {};
  for (const k in HEADS) for (const re of HEADS[k]) { const j = h.findIndex(t => re.test(t)); if (j >= 0) { map[k] = j; break; } }
  return { map, heads: h };
}
/* يعرف نوع الملف من محتواه لا من اسمه، ويفتش كل الأوراق */
function detect(XLSX, wb) {
  const out = [];
  for (const name of wb.SheetNames) {
    const g = grid(XLSX, wb.Sheets[name]); let best = null;
    for (let i = 0; i < Math.min(g.rows, 40) && !best; i++) {
      const { map, heads } = headerMap(g, i), r = {};
      for (const k in REG) { const j = heads.findIndex(t => REG[k].test(t)); if (j >= 0) r[k] = j; }
      if (Object.keys(REG).every(k => r[k] !== undefined)) best = { kind: 'register', row: i, map: r };
      else if (REQUIRED.every(k => map[k] !== undefined)) best = { kind: map.id !== undefined && map.type !== undefined ? 'search' : 'table', row: i, map };
      else if (map.date !== undefined && map.doc !== undefined && heads.some(t => CONVERTED.test(t))) best = { kind: 'converted', row: i, map };
    }
    if (best) out.push(Object.assign(best, { name, g }));
  }
  return out;
}
/* ملف لم نعرف أعمدته: نرجع العناوين وأول أسطر ليحددها المستخدم */
function ask(XLSX, wb, name) {
  const g = grid(XLSX, wb.Sheets[name]); let row = 0, most = 0;
  for (let i = 0; i < Math.min(g.rows, 40); i++) { let n = 0; for (let j = 0; j < g.cols; j++) if (typeof val(g.at(i, j)) === 'string') n++; if (n > most) { most = n; row = i; } }
  const line = i => { const a = []; for (let j = 0; j < g.cols; j++) a.push(text(g.at(i, j))); return a; };
  const heads = line(row), sample = []; for (let i = row + 1; i < Math.min(g.rows, row + 6); i++) sample.push(line(i));
  return { ok: false, need: 'map', sheet: name, sheets: wb.SheetNames.slice(), row, heads, sample, guess: headerMap(g, row).map, sign: heads.map(norm).join('|') };
}

/* ---------- القراءة ---------- */
const TOTAL = /^(overall total|grand total|total\b|الاجمالي|اجمالي|المجموع|مجموع)/;
/* opt: sheet اسم الورقة، map و row أعمدة حددها المستخدم، cur عملة الملف إذا لم يكن فيه عمود عملة */
function read(XLSX, wb, opt) {
  opt = opt || {};
  const found = detect(XLSX, wb); let src;
  if (opt.map) { const name = opt.sheet || wb.SheetNames[0]; if (!wb.Sheets[name]) fail('الورقة «' + name + '» غير موجودة في الملف'); src = { kind: 'table', name, g: grid(XLSX, wb.Sheets[name]), row: opt.row || 0, map: opt.map }; }
  else if (opt.sheet) src = found.find(s => s.name === opt.sheet);
  else if (found.length > 1) return { ok: false, need: 'sheet', sheets: found.map(s => s.name) };
  else src = found[0];
  if (!src) return ask(XLSX, wb, opt.sheet || wb.SheetNames.slice().sort((a, b) => grid(XLSX, wb.Sheets[b]).rows - grid(XLSX, wb.Sheets[a]).rows)[0]);
  if (src.kind === 'converted') fail('الكشف فيه المبلغ المحوّل فقط. أضف في بحث نتسويت عمودي Amount (Debit) (Foreign Currency) و Amount (Credit) (Foreign Currency) ثم صدّره من جديد.');
  const res = src.kind === 'register' ? readRegister(src) : readTable(src);
  return finish(res, src, opt);
}
function readTable(src) {
  const { g, map: m } = src, rows = [], bad = [], totals = []; let blank = 0;
  const at = (i, k) => (m[k] === undefined || m[k] === null ? undefined : g.at(i, m[k])), order = dateOrder(g, src.row + 1, m.date);
  for (let i = src.row + 1; i < g.rows; i++) {
    let any = false, total = false;
    for (let j = 0; j < g.cols; j++) { const v = val(g.at(i, j)); if (v !== null && plain(v)) { any = true; if (typeof v === 'string' && TOTAL.test(norm(v))) total = true; } }
    if (!any) { blank++; continue; }
    const d = date(at(i, 'date'), order), doc = text(at(i, 'doc')), dr = amount(at(i, 'dr')), cr = amount(at(i, 'cr')), one = amount(at(i, 'amt'));
    // سطر الإجمالي: كلمة إجمالي بلا تاريخ ولا رقم قيد. حركة بيانها يبدأ بكلمة «إجمالي» لها تاريخ فلا تدخل هنا
    const word = k => { const t = text(at(i, k)); return !t || TOTAL.test(norm(t)); };
    if (total && word('date') && word('doc')) { totals.push({ line: i + 1, overall: /overall|grand/.test(norm(rowText(g, i))), dr, cr }); continue; }
    const why = [];
    if (d === null) why.push('بلا تاريخ'); else if (Number.isNaN(d)) why.push('تاريخ غير مفهوم «' + text(at(i, 'date')) + '»');
    if (Number.isNaN(dr)) why.push('مبلغ مدين غير مفهوم «' + text(at(i, 'dr')) + '»');
    if (Number.isNaN(cr)) why.push('مبلغ دائن غير مفهوم «' + text(at(i, 'cr')) + '»');
    if (Number.isNaN(one)) why.push('مبلغ غير مفهوم «' + text(at(i, 'amt')) + '»');
    if (m.cur !== undefined && !text(at(i, 'cur'))) why.push('بلا عملة');
    if (why.length) { bad.push({ line: i + 1, why: why.join('، '), text: rowText(g, i).slice(0, 120) }); continue; }
    rows.push({ line: i + 1, id: text(at(i, 'id')), acct: text(at(i, 'acct')), doc, date: d, type: text(at(i, 'type')), curRaw: text(at(i, 'cur')), memo: text(at(i, 'memo')), dr: m.amt !== undefined ? Math.max(one || 0, 0) : dr || 0, cr: m.amt !== undefined ? Math.max(-(one || 0), 0) : cr || 0 });
  }
  return { rows, bad, totals, blank, order, lines: g.rows - src.row - 1 };
}
function rowText(g, i) { const a = []; for (let j = 0; j < g.cols; j++) { const t = text(g.at(i, j)); if (t) a.push(t); } return a.join(' | '); }
/* ورقة واحدة قد تجمع أكثر من سجل تحت بعض، كما في ملف المطابقة المجمّع.
   يرجع سطر العناوين التالي إذا كان السطر i أول عنوان سجل جديد: ما بينهما نص في العمود الأول وحده */
function nextRegister(g, i, m) {
  for (let h = i; h < Math.min(g.rows, i + 9); h++) {
    if (['date', 'doc', 'inc', 'dec', 'bal'].every(k => REG[k].test(norm(val(g.at(h, m[k])))))) return h > i ? h : -1;
    for (let j = 0; j < g.cols; j++) if (j !== m.date && text(g.at(h, j))) return -1;
  }
  return -1;
}
/* بداية قسم الخلاصة المكتوب تحت السجلات */
const SUMMARY = /^(المطابقه بين |دليل الالوان|اولا ?:? ?الارصده)/;
/* خانة الرصيد معادلة بلا قيمة محفوظة: «رصيد السطر السابق + الإيداع - المدفوع». نقبلها بهذا الشكل وحده */
function chained(c, line, prev) {
  const f = c && (c.t === 'z' || c.v === undefined) && typeof c.f === 'string' && c.f.replace(/[$ ]/g, '').match(/^(-?\d+(?:\.\d+)?|[A-Z]+(\d+))\+[A-Z]+(\d+)-[A-Z]+(\d+)$/);
  if (!f || +f[3] !== line || +f[4] !== line) return null;
  if (f[2] === undefined) return prev === null ? { open: Math.round(Number(f[1]) * 1000) } : null;
  return +f[2] === prev ? {} : null;
}
/* سجل نتسويت Register: كل حركة سطران، والثاني فيه النوع والبيان */
function readRegister(src) {
  const { g, map: m, row } = src, rows = [], bad = [], sub = {}; let blank = 0, acct = '';
  for (let i = 0; i < row; i++) { const t = text(g.at(i, 0)); if (/register/i.test(t)) acct = t.replace(/register\s*:?/i, '').trim(); }
  for (let j = 0; j < g.cols; j++) { const t = norm(val(g.at(row + 1, j))); if (t === 'type' || t === 'memo' || t === 'account') sub[t] = j; }
  let who; for (let j = 0; j < g.cols; j++) if (norm(val(g.at(row, j))) === 'payee') who = j; // اسم العميل أو المورد، تحتاجه مطابقة بوكينج
  if (sub.type === undefined || sub.memo === undefined) fail('سجل نتسويت لا يحتوي سطر «Type / Account / Memo». صدّر السجل من Register مباشرة دون تعديل.');
  const order = dateOrder(g, row + 2, m.date); let last = false;
  // الرصيد الافتتاحي = رصيد أول حركة ناقص صافيها. لا نعتمده إلا إذا تسلسل عمود الرصيد في كل الحركات
  let open = null, run = null, chain = true, prevLine = null, total = 0, sections = 1, tail = 0;
  const close = () => { if (open !== null) total += open; open = null; run = null; prevLine = null; };
  for (let i = row + 2; i < g.rows; i++) {
    const d = date(g.at(i, m.date), order), full = rowText(g, i);
    if (!full) { blank++; last = false; continue; }
    if (d === null || Number.isNaN(d)) {
      const h = nextRegister(g, i, m);
      if (h > 0) {
        for (let k = i; k < h; k++) { const t = text(g.at(k, m.date)); if (/register/i.test(t)) acct = t.replace(/register\s*:?/i, '').trim(); }
        close(); sections++; last = false; i = h + 1; continue;
      }
      // قسم الخلاصة: لا نتوقف عنده إلا إذا لم يبقَ بعده أي سطر له تاريخ ومبلغ
      if (SUMMARY.test(norm(val(g.at(i, m.date))))) {
        let more = false; for (let k = i + 1; k < g.rows && !more; k++) { const x = date(g.at(k, m.date), order); more = x !== null && !Number.isNaN(x) && (val(g.at(k, m.inc)) !== null || val(g.at(k, m.dec)) !== null); }
        if (!more) { tail = i + 1; break; }
      }
    }
    // بعض تصديرات نتسويت تكتب Edit في خانة التاريخ من السطر الثاني
    const edit = /^edit$/i.test(text(g.at(i, m.date))) && val(g.at(i, m.inc)) === null && val(g.at(i, m.dec)) === null;
    if ((d === null || edit) && last) { rows[rows.length - 1].type = text(g.at(i, sub.type)); rows[rows.length - 1].memo = text(g.at(i, sub.memo)); if (sub.account !== undefined) rows[rows.length - 1].contra = text(g.at(i, sub.account)); last = false; continue; }
    const inc = amount(g.at(i, m.inc)), dec = amount(g.at(i, m.dec));
    if (d === null || Number.isNaN(d) || Number.isNaN(inc) || Number.isNaN(dec)) { bad.push({ line: i + 1, why: d === null || Number.isNaN(d) ? 'تاريخ غير مفهوم' : 'مبلغ غير مفهوم', text: full.slice(0, 120) }); last = false; continue; }
    const b = amount(g.at(i, m.bal)), net = (inc || 0) - (dec || 0);
    const f = b === null ? chained(g.at(i, m.bal), i + 1, prevLine) : null;
    if (f) { if (f.open !== undefined) open = f.open; run = (run === null ? f.open : run) + net; }
    else if (b === null || Number.isNaN(b) || (run !== null && Math.abs(run + net - b) > 5)) chain = false; else { if (run === null) open = b - net; run = b; }
    prevLine = i + 1;
    rows.push({ line: i + 1, id: '', acct, name: who === undefined ? '' : text(g.at(i, who)), doc: text(g.at(i, m.doc)), date: d, type: '', curRaw: '', memo: '', dr: inc || 0, cr: dec || 0 }); last = true;
  }
  const head = []; for (let i = 0; i < row; i++) { const t = text(g.at(i, 0)); if (t) head.push(t); }
  close();
  return { head, rows, bad, totals: [], blank, order, lines: null, open: chain ? total : null, broken: !chain, sections, tail };
}
function finish(r, src, opt) {
  const { rows, bad } = r, notes = [];
  if (!rows.length && !bad.length) fail('لم أجد أي حركة في الورقة «' + src.name + '».');
  const hasCur = rows.some(x => x.curRaw);
  if (!hasCur && !opt.cur) return { ok: false, need: 'cur', sheet: src.name, count: rows.length };
  const seen = {}, stats = {}, accounts = {}, unknown = new Set();
  rows.forEach(x => {
    const c = currency(x.curRaw || opt.cur); x.cur = c.name; delete x.curRaw; if (c.unknown) unknown.add(c.name);
    x.net = x.dr - x.cr;
    if (!x.net) x.flag = 'zero'; else if (Math.abs(x.net) <= 10) x.flag = 'tiny';
    // رقم المستند ليس مفتاحاً فريداً: القيد الواحد له أسطر كثيرة، فالمفتاح يجمع كل ما في السطر مع عدّاد للتكرار
    const k = [x.id, x.doc, x.date, x.cur, x.net, x.memo].join('|'); seen[k] = (seen[k] || 0) + 1; x.key = k + '#' + seen[k];
    add(stats, x.cur, x); add((accounts[x.acct] = accounts[x.acct] || { count: 0, cur: {} }).cur, x.cur, x); accounts[x.acct].count++;
  });
  const problems = bad.slice();
  // الإجمالي المكتوب في آخر الملف فحص مستقل: إذا لم يساوِ ما قرأناه فقد ضاع سطر أو عُدّل الملف
  const over = r.totals.find(t => (t.overall || r.totals.length === 1) && typeof t.dr === 'number' && typeof t.cr === 'number' && !Number.isNaN(t.dr + t.cr)); let totalOk = null;
  if (over && !bad.length) { const a = rows.reduce((s, x) => s + x.dr, 0), b = rows.reduce((s, x) => s + x.cr, 0); totalOk = Math.abs(a - over.dr) <= 5 && Math.abs(b - over.cr) <= 5; if (!totalOk) problems.push({ line: over.line, why: 'إجمالي الملف لا يساوي مجموع الأسطر المقروءة. مدين: ' + money(over.dr) + ' مقابل ' + money(a) + '، دائن: ' + money(over.cr) + ' مقابل ' + money(b), text: '' }); }
  if (r.lines !== null && rows.length + bad.length + r.totals.length + r.blank !== r.lines) problems.push({ line: 0, why: 'عدد المقروء لا يساوي عدد أسطر الملف', text: '' });
  const z = rows.filter(x => x.flag === 'zero').length, t = rows.filter(x => x.flag === 'tiny').length;
  const n = k => (k === 1 ? 'حركة واحدة' : k === 2 ? 'حركتان' : k <= 10 ? k + ' حركات' : k + ' حركة');
  if (z) notes.push(n(z) + ' مبلغها صفر. قُرئت ولم تُحذف'); if (t) notes.push(n(t) + ' مبلغها 0.01 أو أقل. قُرئت ولم تُحذف');
  unknown.forEach(n => notes.push('عملة غير معروفة «' + n + '». ستظهر باسمها'));
  if (r.order === 'mdy') notes.push('التواريخ في هذا الملف مكتوبة بترتيب شهر/يوم، وقُرئت على هذا الأساس');
  if (r.sections > 1) notes.push('في هذه الورقة ' + r.sections + ' سجلات تحت بعض، وقُرئت كلها');
  if (r.tail) notes.push('قسم الخلاصة من السطر ' + r.tail + ' إلى آخر الورقة لم يُقرأ كحركات');
  const opening = {};
  if (r.open) { const c = rows[0].cur; opening[c] = r.open; notes.push('الرصيد الافتتاحي في السجل ' + money(r.open) + ' ' + c + '. يدخل في الفارق'); }
  if (r.broken) notes.push('لم أستطع حساب الرصيد الافتتاحي لأن عمود الرصيد لا يتسلسل، فالفارق من الحركات فقط. صدّر السجل من Register دون تعديل أو ترتيب');
  const days = rows.map(x => x.date), lo = days.reduce((a, b) => Math.min(a, b), Infinity), hi = days.reduce((a, b) => Math.max(a, b), -Infinity);
  return { ok: !problems.length, opening, head: r.head, title: Object.keys(accounts).join('، '), kind: src.kind, sheet: src.name, sections: r.sections || 1, rows, problems, notes, stats, accounts, from: lo, to: hi, count: rows.length, lines: { all: r.lines, blank: r.blank, totals: r.totals.length, bad: bad.length }, totalOk };
}
function add(o, k, x) { const s = o[k] = o[k] || { count: 0, dr: 0, cr: 0, net: 0 }; s.count++; s.dr += x.dr; s.cr += x.cr; s.net += x.net; }
/* الجاري قد يكون موزعاً على أكثر من حساب في الشركة نفسها: نأخذ ما اختاره المستخدم ونعامله كحساب واحد */
function pickAccounts(file, names) {
  const on = new Set(names), rows = file.rows.filter(r => on.has(r.acct)), stats = {}; if (!rows.length) fail('لم تختر أي حساب فيه حركات.'); rows.forEach(x => add(stats, x.cur, x));
  const accounts = {}; names.forEach(n => { if (file.accounts[n]) accounts[n] = file.accounts[n]; });
  return Object.assign({}, file, { opening: names.length === Object.keys(file.accounts).length ? file.opening : {}, rows, stats, accounts, count: rows.length, from: rows.reduce((a, r) => Math.min(a, r.date), Infinity), to: rows.reduce((a, r) => Math.max(a, r.date), -Infinity) });
}

/* الرصيد الافتتاحي سطر كغيره، فيدخل في الفارق والخلاصة والتصدير من تلقاء نفسه */
function openingRows(file) {
  if (file.parts) { const seen = {}; return [].concat(...file.parts.map(openingRows)).map(r => { seen[r.key] = (seen[r.key] || 0) + 1; return seen[r.key] > 1 ? Object.assign(r, { key: r.key + '|' + seen[r.key] }) : r; }); }
  return Object.keys(file.opening || {}).map(c => { const net = file.opening[c]; return { line: 0, id: '', acct: '', doc: 'رصيد افتتاحي', date: file.from, type: 'opening', cur: c, memo: 'الرصيد الافتتاحي في السجل قبل ' + fmtDay(file.from), dr: Math.max(net, 0), cr: Math.max(-net, 0), net, key: 'opening|' + c + '|' + file.from }; });
}

/* الطرف قد يكون أكثر من ملف: حسابان جاريان للشركة نفسها، أو الحساب نفسه على فترتين. L: [{ name, file }] */
function merge(L) {
  if (L.length === 1) return L[0].file;
  // ترتيب ثابت لا يتبع ترتيب الرفع، حتى تبقى مفاتيح الحركات المتشابهة كما هي في المرة القادمة
  const acct = x => Object.keys(x.file.accounts).sort().join('|'), M = L.slice().sort((a, b) => (acct(a) < acct(b) ? -1 : acct(a) > acct(b) ? 1 : a.file.from - b.file.from));
  const base = r => r.key.slice(0, r.key.lastIndexOf('#')), seen = {}, rows = [], stats = {}, accounts = {}, notes = [], opening = {}, parts = [], prev = {};
  M.forEach(x => {
    const a = acct(x), p = prev[a], file = Object.assign({}, x.file);
    if (p) { // الحساب نفسه في ملفين: لا حركة مكررة، ورصيد افتتاحي واحد هو رصيد الأقدم
      const had = new Set(p.file.rows.map(base)), twice = file.rows.filter(r => had.has(base(r))).length;
      if (twice) fail('الملفان «' + p.name + '» و«' + x.name + '» فيهما ' + twice + ' حركة مكررة للحساب نفسه. ربما رفعت الملف مرتين أو كشفين متداخلين. احذف أحدهما');
      Object.keys(file.opening || {}).forEach(c => { if (p.end[c] !== undefined && Math.abs(p.end[c] - file.opening[c]) > 5) notes.push('بين «' + p.name + '» و«' + x.name + '» حركات ناقصة: رصيد نهاية الأول لا يساوي رصيد بداية الثاني'); });
      file.opening = {};
    }
    const end = Object.assign({}, p && p.end); Object.keys(x.file.stats).forEach(c => { end[c] = (p ? end[c] || 0 : (x.file.opening || {})[c] || 0) + x.file.stats[c].net; });
    prev[a] = { name: x.name, file: p ? Object.assign({}, p.file, { rows: p.file.rows.concat(file.rows) }) : file, end };
    parts.push(file);
    file.rows.forEach(r => { const k = base(r); seen[k] = (seen[k] || 0) + 1; const y = Object.assign({}, r, { key: k + '#' + seen[k], part: parts.length - 1 }); rows.push(y); add(stats, y.cur, y); });
    Object.keys(file.accounts).forEach(n => { const o = accounts[n] = accounts[n] || { count: 0, cur: {} }; o.count += file.accounts[n].count; Object.keys(file.accounts[n].cur).forEach(c => { const s = o.cur[c] = o.cur[c] || { count: 0, dr: 0, cr: 0, net: 0 }; for (const k in s) s[k] += file.accounts[n].cur[c][k]; }); });
    Object.keys(file.opening || {}).forEach(c => { opening[c] = (opening[c] || 0) + file.opening[c]; });
    x.file.notes.forEach(t => notes.push('«' + x.name + '»: ' + t));
  });
  return { ok: true, kind: 'multi', parts, rows, stats, accounts, notes, opening, count: rows.length, from: Math.min(...M.map(x => x.file.from)), to: Math.max(...M.map(x => x.file.to)) };
}

/* هل يسجل الحسابان العملية الواحدة بالإشارة نفسها؟ نعد المبالغ المتقابلة والمتساوية */
function sameSign(a, b) {
  const have = new Map(); a.rows.forEach(r => { const k = r.cur + r.net; have.set(k, (have.get(k) || 0) + 1); });
  let same = 0, opposite = 0; const used = {}; b.rows.forEach(r => { if (!r.net) return; const take = (net, tag) => { const k = r.cur + net, u = used[tag + k] || 0; if (u < (have.get(k) || 0)) { used[tag + k] = u + 1; return 1; } return 0; }; same += take(r.net, 's'); opposite += take(-r.net, 'o'); });
  return same > opposite * 1.5 && same >= 2;
}
/* يقلب إشارة ملف كامل: المدين دائن والعكس */
function flip(f) {
  const neg = o => { const x = {}; for (const k in o) x[k] = -o[k]; return x; }, sw = s => ({ count: s.count, dr: s.cr, cr: s.dr, net: -s.net }), each = (o, g) => { const x = {}; for (const k in o) x[k] = g(o[k]); return x; };
  const out = Object.assign({}, f, { rows: f.rows.map(r => Object.assign({}, r, { dr: r.cr, cr: r.dr, net: -r.net })), stats: each(f.stats, sw), accounts: each(f.accounts, a => ({ count: a.count, cur: each(a.cur, sw) })), opening: neg(f.opening || {}) });
  if (f.parts) out.parts = f.parts.map(flip); return out;
}

/* ---------- معرفة الطرفين ---------- */
const words = s => norm(s).replace(/[^\u0621-\u064aa-z0-9 ]/g, ' ').split(' ').filter(w => w && !/^(شركه|ل|و|llc)$/.test(w)).map(w => w.replace(/^ال(?=.{3})/, ''));
/* اسم الحساب يذكر الشركة الأخرى: «جاري شركة ب» موجود في دفاتر الشركة أ. بادئة رقم القيد لا تكفي، فقد تحمل حركة بادئة الشركة الأخرى */
function mentioned(acct, companies) {
  const w = words(acct.split(' : ').pop().replace(/\(.*?\)/g, ' '));
  return companies.filter(c => [c.name, c.full].some(n => { const p = words(n || ''); return p.length && p.every(x => w.includes(x)); }));
}
function sides(a, b, companies) {
  const partner = f => { const hit = Object.keys(f.accounts).map(n => mentioned(n, companies)).filter(h => !(f.parts || f.sections > 1) || h.length); const codes = new Set([].concat(...hit).map(c => c.code)); return hit.length && hit.every(h => h.length === 1) && codes.size === 1 ? hit[0][0] : null; };
  const pa = partner(a), pb = partner(b);
  if (pa && pb && pa.code === pb.code) return { ok: false, why: 'الملفان من دفاتر الشركة نفسها: كلاهما حساب جاري ' + pa.name + '. ارفع كشف كل شركة.' };
  if (!pa || !pb) return { ok: false, need: 'sides', guess: [pb, pa].map(c => c && c.code) };
  const say = (n, o, p) => 'الملف ' + n + ' دفاتر ' + o.name + '، حساب جاري ' + p.name + '.';
  return { ok: true, owners: [pb.code, pa.code], text: say('الأول', pb, pa) + ' ' + say('الثاني', pa, pb) + ' صحيح؟' };
}
/* الفارق لكل عملة: مجموع صافي الطرفين، والمفروض صفر. كل عملة مستقلة */
function gaps(a, b) { const o = {}; [a, b].forEach((f, i) => Object.keys(f.stats).forEach(c => { const g = o[c] = o[c] || { a: 0, b: 0, na: 0, nb: 0, gap: 0 }; g[i ? 'b' : 'a'] = f.stats[c].net + ((f.opening || {})[c] || 0); g[i ? 'nb' : 'na'] = f.stats[c].count; g.gap = g.a + g.b; })); return o; }

const api = { merge, flip, sameSign, detect, read, openingRows, pickAccounts, sides, gaps, currency, CURRENCIES, amount, date, norm, plain, iso, fmtDay, day, money };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.InterRead = api;
})(typeof self !== 'undefined' ? self : this);
