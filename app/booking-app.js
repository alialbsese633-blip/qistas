/* شاشة مطابقة بوكينج: ملفان، ثم النتيجة وقيد التسوية. قراءة الملفات والحساب داخل المتصفح،
   ولا يُحفظ في القاعدة إلا ما تعتمده من مطابقة شركة (booking.html?c=رمز الشركة) */
(async function () {
'use strict';
const app = document.getElementById('app'), acts = document.getElementById('acts');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('تعذّر تحميل الصفحة. أعد المحاولة')); document.head.appendChild(s); });
const co = new URLSearchParams(location.search).get('c');
let company = null, me = null, store = null, history = [], saving = false;
const saved = () => !!company && company.banks.some(b => b.id === 'booking');
async function openStore() {
  window.CTX = { co, bank: 'booking' };
  if (!window.Store) await load('app/store.js');
  store = await window.Store.open(); history = store.history.slice().sort((a, b) => a.cutoff - b.cutoff);
}
try {
  const home = await Api.call('home'); me = home.user;
  for (const f of ['app/lib/xlsx-0.20.3.min.js', 'app/inter-read.js', 'app/booking.js', 'app/booking-sheet.js']) await load(f);
  if (co) {
    company = home.companies.find(x => x.code === co);
    if (!company) throw new Error('هذه الشركة غير موجودة، أو صلاحيتك لا تشملها');
    document.getElementById('title').textContent = 'مطابقة بوكينج، ' + company.name; document.title = 'بوكينج ' + company.name + ' | قسطاس'; document.getElementById('home').href = './#c/' + encodeURIComponent(co);
    if (saved()) await openStore();
  }
} catch (e) { app.innerHTML = '<div class="empty"><p></p><p class="gap"><a class="btn main" href="./">الصفحة الرئيسية</a></p></div>'; app.querySelector('p').textContent = e.message; return; }

const R = window.InterRead, B = window.Booking, S = window.BookingSheet;
const money = n => '<span class="num' + (n < 0 ? ' neg' : '') + '">' + R.money(n) + '</span>', day = n => (n == null ? '' : '<span class="num">' + R.fmtDay(n) + '</span>');
const F = [{}, {}]; let res = null, tab = '', choice = {}, when = null, sheet = null; // sheet: آخر مطابقة من ملف إكسل لم تُثبّت بعد
const LABEL = ['تقرير الحجوزات من بوكينج', 'سجل «مستحقات موقع بوكينج» من نتسويت'];
const HINT = ['من موقع بوكينج: تقرير الحجوزات للشهر، وفيه رقم الحجز والعمولة', 'من نتسويت: افتح الحساب ثم Register وصدّره. خذه حتى بعد نهاية الشهر لتظهر التسويات'];

/* المطابقات المعتمدة السابقة لهذه الفترة: ما استُهلك فيها وما بقي معلقاً */
const before = from => history.filter(h => h.cutoff < from);
const covered = () => res && history.some(h => h.cutoff >= res.from);
function run() {
  res = null; if (!F[0].rows || !F[1].rows) return;
  const from = Math.min(...F[0].rows.map(r => r.arrive)); let base = before(from);
  if (!history.length && sheet && sheet.cutoff < from) base = [sheet];
  const last = base[base.length - 1];
  res = B.reconcile(F[0].rows, F[1].rows, last && { used: base.flatMap(h => h.used || []), pending: last.pending || [], waits: last.waits || [] });
  res.last = last || null;
}
async function read(i, file) {
  const f = F[i] = { name: file.name };
  try {
    let wb; try { wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { raw: true }); } catch (e) { throw new Error('تعذّر فتح الملف. تأكد أنه ملف إكسل صحيح'); }
    if (!i) { f.rows = B.readReport(XLSX, wb); f.matrix = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }); f.say = f.rows.length + ' حجزاً، الوصول من ' + R.fmtDay(Math.min(...f.rows.map(r => r.arrive))) + ' إلى ' + R.fmtDay(Math.max(...f.rows.map(r => r.arrive))); }
    else {
      const x = R.read(XLSX, wb, { cur: 'عماني' }); if (!x.ok) throw new Error(x.problems ? 'لم نقرأ السجل كاملاً. ' + x.problems.slice(0, 5).map(p => (p.line ? 'السطر ' + p.line + ': ' : '') + p.why).join('، ') : 'هذا ليس سجل Register من نتسويت');
      if (x.kind !== 'register') throw new Error('المطلوب سجل الحساب من نتسويت (Register)، حتى يظهر اسم العميل');
      const top = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { header: 1, raw: true, defval: '' }).slice(0, 5).map(r => String(r[0] || '')).find(t => t.includes(' : '));
      f.sub = top ? top.split(' : ').pop().trim() : '';
      f.rows = x.rows; f.from = x.from; f.say = x.rows.length + ' حركة، من ' + R.fmtDay(x.from) + ' إلى ' + R.fmtDay(x.to);
    }
  } catch (e) { f.err = e.message; }
  run();
  if (res) { choice = {}; when = null; tab = res.count.missing ? 'missing' : res.count.diff ? 'diff' : 'all'; }
  render();
}
const box = i => '<button class="face ' + (i ? 'bank' : 'book') + '" data-a="file" data-i="' + i + '"><b>' + LABEL[i] + '</b><span>' + HINT[i] + '</span>' + (F[i].name ? '<span class="got">' + esc(F[i].name) + (F[i].say ? '<br>' + esc(F[i].say) : '') + '</span>' : '') + '</button>';

/* ---------- ما اعتُمد ---------- */
function baseCard() {
  if (!company) return '';
  const last = history[history.length - 1];
  if (!last) {
    const up = '<button class="btn' + (sheet ? '' : ' main') + '" data-a="base">' + (sheet ? 'تغيير الملف' : 'ارفع آخر مطابقة (ملف الإكسل)') + '</button>', bad = sheetError ? '<div class="err" role="alert">' + esc(sheetError) + '</div>' : '';
    if (!sheet) return '<div class="digest part"><p><b>لم تُثبّت مطابقة بوكينج سابقة لهذه الشركة.</b> ارفع ملف آخر مطابقة تمت، ليكون الأساس الذي نكمل من بعده.</p><p class="row">' + up + '</p>' + bad + '</div>';
    const may = saved() ? store.can.approve : me.level === 'admin';
    return '<div class="digest full"><p><b>آخر مطابقة في الملف حتى ' + R.fmtDay(sheet.cutoff) + '</b>: ' + sheet.count + ' حجزاً، ' + (sheet.pending.length ? 'بقي معلقاً ' + sheet.pending.length : 'لم يبق شيء معلق') + (sheet.waits.length ? '، وبانتظار رد بوكينج ' + sheet.waits.length : '') + '.</p><p>اسحب الآن: تقرير حجوزات ' + B.monthName(sheet.cutoff + 1) + '، وسجل الحساب من ' + R.fmtDay(sheet.cutoff + 1) + ' حتى اليوم.</p><p class="row">' + (may ? '<button class="btn main" data-a="pin"' + (saving ? ' disabled' : '') + '>ثبّتها أساساً</button>' : '<span>تثبيتها لمن له صلاحية الاعتماد.</span>') + up + '</p>' + bad + '</div>';
  }
  return '<div class="digest full"><p><b>آخر مطابقة معتمدة حتى ' + R.fmtDay(last.cutoff) + '</b>، اعتمدها ' + esc(last.summary.by) + '، ' + esc(last.summary.at) + (last.pending.length ? '. بقي معلقاً ' + last.pending.length : '، ولم يبق شيء معلق') + '.</p><p>اسحب الآن: تقرير حجوزات ' + B.monthName(last.cutoff + 1) + '، وسجل الحساب من ' + R.fmtDay(last.cutoff + 1) + ' حتى اليوم.</p>' +
    (store.can.approve ? '<p><button class="link" data-a="undo">إلغاء اعتماد ' + B.monthName(last.cutoff) + '</button></p>' : '') + '</div>';
}
function followUp() {
  const C = res.carry, W = res.watch; if (!C.length && !W.length) return '';
  const line = (title, sub) => '<li><b>' + title + '</b><span class="sub">' + sub + '</span></li>';
  return '<div class="why"><header><h3>متابعة ما بقي من قبل</h3></header><ul class="carried">' +
    C.map(c => line((c.hit ? 'أُغلق: ' : 'ما زال معلقاً: ') + esc(c.guest) + (c.no ? ' · ' + esc(c.no) : ''), R.money(Math.abs(c.need)) + (c.hit ? '، بالقيد ' + esc(c.hit.doc) + ' بتاريخ ' + R.fmtDay(c.hit.date) + (c.byAmount ? '. طابقناه بالمبلغ والتاريخ، والاسم في القيد «' + esc(c.hit.name) + '»' : '') : '، دخل في قيد التسوية أدناه'))).join('') +
    W.map(e => line('بانتظار رد بوكينج: ' + esc(e.name), 'عمولة ' + R.money(-e.net) + ' عُكست مؤقتاً بالقيد ' + esc(e.doc) + ' بتاريخ ' + R.fmtDay(e.date) + '. إذا أضافها بوكينج فأعد قيدها')).join('') + '</ul></div>';
}

/* ---------- رفع آخر مطابقة وتثبيتها ---------- */
let sheetError = '';
async function readBase(file) {
  sheet = null; sheetError = '';
  try { let wb; try { wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { raw: true }); } catch (e) { throw new Error('تعذّر فتح الملف. تأكد أنه ملف إكسل صحيح'); } sheet = B.readApproved(XLSX, wb); }
  catch (e) { sheetError = file.name + ': ' + e.message; }
  run(); if (res) { choice = {}; when = null; }
  render();
}
/* أول حفظ للشركة يضيف خانة بوكينج في القاعدة */
async function enable() {
  if (saved()) return;
  const L = (await Api.call('home')).companies.map(c => (c.code === co && !c.banks.some(b => b.id === 'booking') ? Object.assign({}, c, { banks: c.banks.concat({ id: 'booking', name: 'مطابقة بوكينج' }) }) : c));
  company = (await Api.call('saveCompanies', { companies: L })).companies.find(c => c.code === co);
  await openStore();
}
const sign = left => ({ left, odd: 0, by: me.name, at: new Date().toLocaleDateString('en-GB') });
async function pinBase() {
  if (!sheet || !confirm('تثبيت مطابقة ' + B.monthName(sheet.cutoff) + ' أساساً؟' + (saved() ? '' : '\nسيُفعّل حفظ مطابقة بوكينج لهذه الشركة.'))) return;
  saving = true; render();
  try {
    await enable();
    if (history.length) throw new Error('توجد مطابقة محفوظة من قبل. أعد تحميل الصفحة');
    const { count, ...base } = sheet;
    await window.Store.approve(Object.assign(base, { summary: sign(base.pending.length) }), R.iso(sheet.cutoff));
    await openStore(); sheet = null;
  } finally { saving = false; run(); render(); }
}
/* ---------- قيد التسوية ---------- */
const WAYS = { missing: [['fee', 'تُقيد عمولة'], ['staff', 'تُحمّل على موظف'], ['skip', 'لا تقيد الآن']], diff: [['fee', 'تُقيد تسوية الفرق'], ['skip', 'لا تقيد الآن']], extra: [['', 'اختر سبب العكس'], ['return', 'مرتجع على العقد'], ['noshow', 'عدم حضور بالخطأ، بانتظار رد بوكينج'], ['dup', 'مقيدة مرتين'], ['cancel', 'غير موجود في تقرير بوكينج'], ['other', 'سبب آخر'], ['skip', 'لا يُعكس']] };
const pick = (it, k) => (choice[it.key] && choice[it.key][k] !== undefined ? choice[it.key][k] : it[k] || '');
const input = (it, k, label, dir) => '<label>' + label + '<input data-k="' + esc(it.key) + '" data-f="' + k + '" value="' + esc(pick(it, k)) + '"' + (dir ? ' dir="ltr"' : '') + '></label>';
function entryPanel(items, J) {
  if (!items.length) return '<div class="digest full"><p><b>كل البنود مقيدة، ولا يلزم قيد تسوية.</b>' + (res.count.late ? ' منها ' + res.count.late + ' قُيدت بعد نهاية الشهر وظهرت في السجل.' : '') + '</p></div>';
  const row = it => {
    const way = pick(it, 'way'), title = (it.kind === 'missing' ? 'لم تقيد' : it.kind === 'diff' ? 'فرق مبلغ' : 'قيد بلا حجز') + (it.old ? '، من شهر سابق' : '');
    return '<li><div><b>' + esc(it.guest) + '</b><span class="sub">' + title + (it.no ? ' · حجز ' + esc(it.no) : ' · ' + esc(it.doc)) + (it.place ? ' · ' + esc(it.place) : '') + '</span></div>' + money(Math.abs(it.need)) +
      '<div class="fix"><label>المعالجة<select data-k="' + esc(it.key) + '" data-f="way">' + WAYS[it.kind].map(w => '<option value="' + w[0] + '"' + (way === w[0] ? ' selected' : '') + '>' + w[1] + '</option>').join('') + '</select></label>' +
      (way === 'staff' ? input(it, 'emp', 'اسم الموظف') : '') + (way === 'other' ? input(it, 'why', 'السبب') : '') + (way !== 'staff' && way !== 'skip' ? input(it, 'ref', 'رقم العقد RNSNS', true) : '') + (it.kind === 'extra' && !it.place ? input(it, 'place', 'البناية') : '') + '</div></li>';
  };
  return '<div class="why"><header><h3>قيد تسوية بوكينج</h3><span>' + items.length + ' بند</span></header><ul class="entries">' + items.map(row).join('') + '</ul>' +
    '<div class="entry-foot"><label>تاريخ القيد<input type="date" data-f="date" value="' + R.iso(when) + '"></label><div>مدين ' + money(J.dr) + ' · دائن ' + money(J.cr) + '</div>' +
    (J.need.length ? '<p class="miss">قبل التصدير: ' + esc(J.need.map(n => n.say + ' (' + n.it.guest + ')').join('، ')) + '</p>' : '') +
    '<button class="btn main" data-a="entry"' + (J.need.length || !J.lines.length ? ' disabled' : '') + '>تصدير قيد التسوية</button></div></div>';
}
function approveBar(items) {
  if (!company) return '<p class="foot">لحفظ المطابقة والمتابعة من بعدها، افتح بوكينج من صفحة الشركة.</p>';
  if (covered()) return '<p class="foot">هذه الفترة معتمدة من قبل.</p>';
  if (saved() ? !store.can.approve : me.level !== 'admin') return '<p class="foot">اعتماد المطابقة لمن له صلاحية الاعتماد' + (saved() ? '' : '، وأول اعتماد يقوم به المدير') + '.</p>';
  return '<div class="entry-foot"><button class="btn main" data-a="approve"' + (saving ? ' disabled' : '') + '>اعتماد المطابقة حتى ' + R.fmtDay(B.monthEnd(res.to)) + '</button><span>' + (items.length ? 'ما لم يُقيد بعد (' + items.length + ') يُحفظ معلقاً ويُتابع في الشهر القادم.' : 'لا يوجد شيء معلق.') + '</span></div>';
}

/* ---------- النتيجة ---------- */
const TABS = [['missing', 'لم تقيد'], ['diff', 'فرق مبلغ'], ['late', 'سُويت لاحقاً'], ['extra', 'قيود بلا حجز'], ['earlier', 'أشهر سابقة وتسويات'], ['reversed', 'قيد وعكسه'], ['payments', 'سداد'], ['all', 'كل الحجوزات']];
const listOf = k => (k === 'missing' ? res.rows.filter(x => x.state === 'لم تقيد') : k === 'diff' ? res.rows.filter(x => x.state === 'فرق مبلغ') : k === 'late' ? res.rows.filter(x => x.state === 'سُويت لاحقاً') : k === 'all' ? res.rows : k === 'earlier' ? res.earlier.concat(res.back, res.later) : res[k]);
const bookingTable = L => '<div class="wrap"><table class="mv"><thead><tr><th>رقم الحجز</th><th>الضيف</th><th>الوصول</th><th class="num">عمولة بوكينج</th><th class="num">في النظام</th><th>القيد</th><th>الحالة</th></tr></thead><tbody>' + L.map(x => '<tr><td class="num">' + esc(x.b.no) + '</td><td>' + esc(x.b.guest) + '<span class="sub">' + esc(x.b.place) + '</span></td><td>' + day(x.b.arrive) + '</td><td class="num">' + money(x.b.fee) + '</td><td class="num">' + (x.hits.length ? money(x.system) : '') + '</td><td>' + esc(x.hits.map(e => e.doc).join('، ')) + '<span class="sub">' + esc(x.hits.map(e => e.name).join('، ')) + '</span></td><td><b>' + esc(x.state) + '</b><span class="sub">' + esc([x.way ? 'طريقة المطابقة: ' + x.way : '', ...x.notes].filter(Boolean).join('. ')) + '</span></td></tr>').join('') + '</tbody></table></div>';
const entryTable = L => '<div class="wrap"><table class="mv"><thead><tr><th>التاريخ</th><th>القيد</th><th>العميل</th><th>البيان</th><th class="num">المبلغ</th></tr></thead><tbody>' + L.map(e => '<tr><td>' + day(e.date) + '</td><td>' + esc(e.doc) + '</td><td>' + esc(e.name) + '</td><td class="desc">' + esc(e.memo) + '</td><td class="num">' + money(e.net) + '</td></tr>').join('') + '</tbody></table></div>';
function result() {
  const t = res.totals, c = res.count, L = listOf(tab), items = B.plan(res);
  if (when === null) when = B.monthEnd(res.to) + 1;
  const J = B.journal(items, choice);
  const line = (label, v, cls) => '<div class="rest' + (cls || '') + '"><div>' + label + '</div>' + money(v) + '</div>';
  const warn = res.last && F[1].from > res.last.cutoff + 1 ? '<div class="err" role="alert">السجل يبدأ من ' + R.fmtDay(F[1].from) + '، وآخر اعتماد حتى ' + R.fmtDay(res.last.cutoff) + '. صدّره من ' + R.fmtDay(res.last.cutoff + 1) + ' حتى لا تفوتنا تسوية.</div>' :
    res.last && res.from - res.last.cutoff > 20 ? '<div class="err" role="alert">بين آخر اعتماد وهذا التقرير فترة لم تُطابق.</div>' : '';
  return warn + '<p class="foot">وصول من ' + day(res.from) + ' إلى ' + day(res.to) + '. طابق ' + (c.ok + c.late) + ' من ' + c.all + ' حجزاً' + (c.zero ? '، و' + c.zero + ' بلا عمولة' : '') + '.</p>' +
    '<div class="why"><header><h3>عمولة بوكينج للشهر</h3>' + money(t.booking) + '</header>' + line('المقيد في النظام لهذه الحجوزات', t.system) + line('لم تقيد (' + c.missing + ')', t.missing) + line('فرق مبلغ (' + c.diff + ')', t.diff) + line('كسور التقريب', t.round) +
    line('المجموع' + (t.ok ? '، ويساوي عمولة بوكينج تماماً' : '، ولا يساوي عمولة بوكينج'), t.system + t.missing + t.diff + t.round, ' total') + '</div>' +
    (t.extra ? '<p class="foot"><b>في النظام قيود عمولة بلا حجز في التقرير: ' + money(t.extra) + '</b></p>' : '') +
    followUp() + entryPanel(items, J) + approveBar(items) +
    '<nav class="tabs" role="tablist">' + TABS.map(x => '<button role="tab" data-a="tab" data-t="' + x[0] + '" aria-selected="' + (tab === x[0]) + '">' + x[1] + '<em>' + listOf(x[0]).length + '</em></button>').join('') + '</nav><div class="pane">' + (!L.length ? '<p class="empty">لا يوجد شيء هنا.</p>' : L[0].b ? bookingTable(L) : entryTable(L)) + '</div>';
}
function render() {
  acts.innerHTML = res ? '<button class="btn main" data-a="excel">تصدير المطابقة</button>' : '';
  app.innerHTML = '<div class="start"><h2>مطابقة بوكينج</h2><p class="lead">ارفع الملفين كما صدّرتهما. تُقرأ داخل جهازك' + (company ? '، ولا يُحفظ في القاعدة إلا ما تعتمده.' : '، ولا يُحفظ منها شيء: احفظ النتيجة بتصديرها إلى إكسل.') + '</p>' + baseCard() + '<div class="faces">' + box(0) + box(1) + '</div>' + F.map(f => (f.err ? '<div class="err" role="alert"><b>' + esc(f.name) + '</b>\n' + esc(f.err) + '</div>' : '')).join('') + (res ? result() : '') + '</div>';
}

/* ---------- التصدير والاعتماد ---------- */
async function download(make, name) {
  if (!window.ExcelJS) await load('app/lib/exceljs-4.4.0.min.js');
  const data = await make(window.ExcelJS).xlsx.writeBuffer(), a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
const matching = () => download(X => S.matching(X, res, F[1].rows, F[0].matrix), 'مطابقة بوكينج لشهر ' + B.monthName(res.to) + '.xlsx');
function entryFile() {
  const J = B.journal(B.plan(res), choice), d = R.fmtDay(when).replace(/\//g, '-');
  const meta = { company: F[1].sub || (company ? company.full : ''), date: when, month: res.to, period: new Date(when * 864e5).toLocaleDateString('en-US', { month: 'short', year: 'numeric', timeZone: 'UTC' }) };
  return download(X => S.entry(X, J, meta), 'قيد_تسوية_بوكنج_' + d + '.xlsx');
}
async function approve() {
  const items = B.plan(res), cut = B.monthEnd(res.to);
  if (!confirm('اعتماد مطابقة بوكينج حتى ' + R.fmtDay(cut) + '؟' + (items.length ? '\nبنود لم تُقيد بعد: ' + items.length + '. ستُحفظ معلقة.' : '') + (saved() ? '' : '\nسيُفعّل حفظ مطابقة بوكينج لهذه الشركة.'))) return;
  saving = true; render();
  try {
    await enable();
    const rec = B.record(res, items), t = res.totals;
    const st = { cutoff: cut, from: res.from, to: res.to, bankBal: t.booking, bookBal: t.system, used: rec.used, pending: rec.pending, waits: rec.waits, summary: sign(rec.pending.length) };
    await window.Store.approve(st, R.iso(cut));
    await openStore();
    alert('حُفظت المطابقة. المطابقة القادمة تبدأ من ' + R.fmtDay(cut + 1));
  } finally { saving = false; render(); }
}
async function undo() {
  const last = history[history.length - 1]; if (!last || !confirm('إلغاء اعتماد مطابقة ' + B.monthName(last.cutoff) + '؟ يُحذف من السجل، ويمكنك اعتماده من جديد.')) return;
  await window.Store.undo(R.iso(last.cutoff), null, history[history.length - 2]);
  await openStore(); run(); render();
}
const choose = i => { const n = document.createElement('input'); n.type = 'file'; n.accept = '.xls,.xlsx,.csv,.html,.htm'; n.onchange = () => n.files[0] && read(i, n.files[0]); n.click(); };
const chooseBase = () => { const n = document.createElement('input'); n.type = 'file'; n.accept = '.xlsx,.xls'; n.onchange = () => n.files[0] && readBase(n.files[0]); n.click(); };
const ACT = { base: chooseBase, pin: pinBase, file: t => choose(+t.dataset.i), tab: t => { tab = t.dataset.t; render(); }, excel: matching, entry: entryFile, approve, undo };
document.addEventListener('click', async e => { const t = e.target.closest('[data-a]'); if (!t || !ACT[t.dataset.a]) return; try { await ACT[t.dataset.a](t); } catch (x) { alert('لم تكتمل العملية: ' + x.message); } });
document.addEventListener('change', e => {
  const t = e.target, f = t.dataset && t.dataset.f; if (!f) return;
  if (f === 'date') { const p = t.value.split('-').map(Number); if (p.length === 3) when = R.day(p[0], p[1], p[2]); }
  else (choice[t.dataset.k] = choice[t.dataset.k] || {})[f] = t.value;
  const y = scrollY; render(); scrollTo(0, y);
});
['dragover', 'dragleave', 'drop'].forEach(n => document.addEventListener(n, e => { e.preventDefault(); const f = e.target.closest && e.target.closest('.face'); document.querySelectorAll('.face').forEach(x => x.classList.toggle('over', n === 'dragover' && x === f)); if (n === 'drop' && e.dataTransfer.files.length) { const L = Array.from(e.dataTransfer.files); if (L.length === 2) L.forEach(file => read(/register/i.test(file.name) ? 1 : 0, file)); else read(f ? +f.dataset.i : F[0].rows ? 1 : 0, L[0]); } }));
render();
})();
