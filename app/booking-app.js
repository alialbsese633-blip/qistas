/* شاشة مطابقة بوكينج: ملفان، ثم النتيجة وملف الإكسل. كل الحساب داخل المتصفح ولا يُحفظ شيء */
(async function () {
'use strict';
const app = document.getElementById('app'), acts = document.getElementById('acts');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const load = src => new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => no(new Error('تعذّر تحميل الصفحة. أعد المحاولة')); document.head.appendChild(s); });
try { await Api.call('home'); for (const f of ['app/lib/xlsx-0.20.3.min.js', 'app/inter-read.js', 'app/booking.js']) await load(f); }
catch (e) { app.innerHTML = '<div class="empty"><p></p><p class="gap"><a class="btn main" href="./">الصفحة الرئيسية</a></p></div>'; app.querySelector('p').textContent = e.message; return; }

const R = window.InterRead, B = window.Booking, money = n => '<span class="num' + (n < 0 ? ' neg' : '') + '">' + R.money(n) + '</span>', day = n => (n == null ? '' : '<span class="num">' + R.fmtDay(n) + '</span>');
const F = [{}, {}]; let res = null, tab = '';
const LABEL = ['تقرير الحجوزات من بوكينج', 'سجل «مستحقات موقع بوكينج» من نتسويت'];
const HINT = ['من موقع بوكينج: تقرير الحجوزات للشهر، وفيه رقم الحجز والعمولة', 'من نتسويت: افتح الحساب ثم Register وصدّره. خذه حتى بعد نهاية الشهر لتظهر التسويات'];

async function read(i, file) {
  const f = F[i] = { name: file.name }; res = null;
  try {
    let wb; try { wb = XLSX.read(new Uint8Array(await file.arrayBuffer()), { raw: true }); } catch (e) { throw new Error('تعذّر فتح الملف. تأكد أنه ملف إكسل صحيح'); }
    if (!i) { f.rows = B.readReport(XLSX, wb); f.say = f.rows.length + ' حجزاً، الوصول من ' + R.fmtDay(Math.min(...f.rows.map(r => r.arrive))) + ' إلى ' + R.fmtDay(Math.max(...f.rows.map(r => r.arrive))); }
    else {
      const x = R.read(XLSX, wb, { cur: 'عماني' }); if (!x.ok) throw new Error(x.problems ? 'لم نقرأ السجل كاملاً. ' + x.problems.slice(0, 5).map(p => (p.line ? 'السطر ' + p.line + ': ' : '') + p.why).join('، ') : 'هذا ليس سجل Register من نتسويت');
      if (x.kind !== 'register') throw new Error('المطلوب سجل الحساب من نتسويت (Register)، حتى يظهر اسم العميل');
      f.rows = x.rows; f.say = x.rows.length + ' حركة، من ' + R.fmtDay(x.from) + ' إلى ' + R.fmtDay(x.to);
    }
  } catch (e) { f.err = e.message; }
  if (F[0].rows && F[1].rows) { res = B.reconcile(F[0].rows, F[1].rows); tab = res.count.missing ? 'missing' : res.count.diff ? 'diff' : 'all'; }
  render();
}
const box = i => '<button class="face ' + (i ? 'bank' : 'book') + '" data-a="file" data-i="' + i + '"><b>' + LABEL[i] + '</b><span>' + HINT[i] + '</span>' + (F[i].name ? '<span class="got">' + esc(F[i].name) + (F[i].say ? '<br>' + esc(F[i].say) : '') + '</span>' : '') + '</button>';

/* ---------- النتيجة ---------- */
const TABS = [['missing', 'لم تقيد'], ['diff', 'فرق مبلغ'], ['late', 'سُويت لاحقاً'], ['extra', 'قيود بلا حجز'], ['earlier', 'أشهر سابقة وتسويات'], ['reversed', 'قيد وعكسه'], ['payments', 'سداد'], ['all', 'كل الحجوزات']];
const listOf = k => (k === 'missing' ? res.rows.filter(x => x.state === 'لم تقيد') : k === 'diff' ? res.rows.filter(x => x.state === 'فرق مبلغ') : k === 'late' ? res.rows.filter(x => x.state === 'سُويت لاحقاً') : k === 'all' ? res.rows : k === 'earlier' ? res.earlier.concat(res.later) : res[k]);
const bookingTable = L => '<div class="wrap"><table class="mv"><thead><tr><th>رقم الحجز</th><th>الضيف</th><th>الوصول</th><th class="num">عمولة بوكينج</th><th class="num">في النظام</th><th>القيد</th><th>الحالة</th></tr></thead><tbody>' + L.map(x => '<tr><td class="num">' + esc(x.b.no) + '</td><td>' + esc(x.b.guest) + '<span class="sub">' + esc(x.b.place) + '</span></td><td>' + day(x.b.arrive) + '</td><td class="num">' + money(x.b.fee) + '</td><td class="num">' + (x.hits.length ? money(x.system) : '') + '</td><td>' + esc(x.hits.map(e => e.doc).join('، ')) + '<span class="sub">' + esc(x.hits.map(e => e.name).join('، ')) + '</span></td><td><b>' + esc(x.state) + '</b><span class="sub">' + esc([x.way ? 'طريقة المطابقة: ' + x.way : '', ...x.notes].filter(Boolean).join('. ')) + '</span></td></tr>').join('') + '</tbody></table></div>';
const entryTable = L => '<div class="wrap"><table class="mv"><thead><tr><th>التاريخ</th><th>القيد</th><th>العميل</th><th>البيان</th><th class="num">المبلغ</th></tr></thead><tbody>' + L.map(e => '<tr><td>' + day(e.date) + '</td><td>' + esc(e.doc) + '</td><td>' + esc(e.name) + '</td><td class="desc">' + esc(e.memo) + '</td><td class="num">' + money(e.net) + '</td></tr>').join('') + '</tbody></table></div>';
function result() {
  const t = res.totals, c = res.count, L = listOf(tab);
  const line = (label, v, cls) => '<div class="rest' + (cls || '') + '"><div>' + label + '</div>' + money(v) + '</div>';
  return '<p class="foot">وصول من ' + day(res.from) + ' إلى ' + day(res.to) + '. طابق ' + (c.ok + c.late) + ' من ' + c.all + ' حجزاً' + (c.zero ? '، و' + c.zero + ' بلا عمولة' : '') + '.</p>' +
    '<div class="why"><header><h3>عمولة بوكينج للشهر</h3>' + money(t.booking) + '</header>' + line('المقيد في النظام لهذه الحجوزات', t.system) + line('لم تقيد (' + c.missing + ')', t.missing) + line('فرق مبلغ (' + c.diff + ')', t.diff) + line('كسور التقريب', t.round) +
    line('المجموع' + (t.ok ? '، ويساوي عمولة بوكينج تماماً' : '، ولا يساوي عمولة بوكينج'), t.system + t.missing + t.diff + t.round, ' total') + '</div>' +
    (t.extra ? '<p class="foot"><b>في النظام قيود عمولة بلا حجز في التقرير: ' + money(t.extra) + '</b></p>' : '') +
    '<nav class="tabs" role="tablist">' + TABS.map(x => '<button role="tab" data-a="tab" data-t="' + x[0] + '" aria-selected="' + (tab === x[0]) + '">' + x[1] + '<em>' + listOf(x[0]).length + '</em></button>').join('') + '</nav><div class="pane">' + (!L.length ? '<p class="empty">لا يوجد شيء هنا.</p>' : L[0].b ? bookingTable(L) : entryTable(L)) + '</div>';
}
function render() {
  acts.innerHTML = res ? '<button class="btn main" data-a="excel">تصدير إكسل</button>' : '';
  app.innerHTML = '<div class="start"><h2>مطابقة بوكينج</h2><p class="lead">ارفع الملفين كما صدّرتهما. تُقرأ داخل جهازك، ولا يُحفظ منها شيء: احفظ النتيجة بتصديرها إلى إكسل.</p><div class="faces">' + box(0) + box(1) + '</div>' + F.map(f => (f.err ? '<div class="err" role="alert"><b>' + esc(f.name) + '</b>\n' + esc(f.err) + '</div>' : '')).join('') + (res ? result() : '') + '</div>';
}

/* ---------- الإكسل، بترتيب ورقة المحاسب ---------- */
async function excel() {
  if (!window.ExcelJS) await load('app/lib/exceljs-4.4.0.min.js');
  const W = new ExcelJS.Workbook(), date = n => (n == null ? '' : new Date(n * 864e5)), val = n => n / 1000;
  const sheet = (name, heads, widths, rows, formats) => {
    const s = W.addWorksheet(name, { views: [{ rightToLeft: true, state: 'frozen', ySplit: 1 }] });
    s.addRow(heads); rows.forEach(r => s.addRow(r)); widths.forEach((w, i) => { s.getColumn(i + 1).width = w; });
    s.getRow(1).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F3864' } }; c.alignment = { horizontal: 'center', vertical: 'middle', wrapText: true }; });
    s.eachRow(r => r.eachCell({ includeEmpty: true }, c => { c.border = { top: { style: 'thin' }, left: { style: 'thin' }, bottom: { style: 'thin' }, right: { style: 'thin' } }; }));
    for (const [col, f] of formats) for (let i = 2; i <= rows.length + 1; i++) s.getCell(i, col).numFmt = f;
    return s;
  };
  const N = '#,##0.000;-#,##0.000', D = 'dd/mm/yyyy', rows = res.rows;
  const main = sheet('المطابقة', ['م', 'رقم الحجز - بوكنج', 'اسم الضيف', 'البناية', 'تاريخ الوصول', 'تاريخ المغادرة', 'تاريخ الحجز', 'إجمالي الحجز', 'عمولة بوكنج', 'حالة المطابقة', 'رقم القيد بالنظام', 'تاريخ القيد', 'اسم العميل في النظام', 'عمولة النظام', 'الفرق', 'طريقة المطابقة', 'ملاحظات'],
    [5, 16, 24, 16, 13, 13, 13, 12, 12, 14, 18, 13, 34, 12, 10, 16, 40],
    rows.map((x, i) => [i + 1, Number(x.b.no), x.b.guest, x.b.place, date(x.b.arrive), date(x.b.leave), date(x.b.booked), x.b.total == null ? '' : val(x.b.total), val(x.b.fee), x.state, x.hits.map(e => e.doc).join('، ') || '-', x.hits.length ? date(x.hits[0].date) : '', x.hits.map(e => e.name).join('، '), x.hits.length ? val(x.system) : '', x.hits.length ? val(x.diff) : '', x.way || '-', x.notes.join('. ')]),
    [[2, '0'], [5, D], [6, D], [7, D], [8, N], [9, N], [12, D], [14, N], [15, N]]);
  const end = rows.length + 1, total = main.addRow(['', '', 'الإجمالي']);
  [[8, 'H'], [9, 'I'], [14, 'N'], [15, 'O']].forEach(([c, L]) => { const col = c === 8 ? x => x.b.total || 0 : c === 9 ? x => x.b.fee : c === 14 ? x => x.system : x => (x.hits.length ? x.diff : 0); total.getCell(c).value = { formula: 'SUM(' + L + '2:' + L + end + ')', result: val(rows.reduce((s, x) => s + col(x), 0)) }; total.getCell(c).numFmt = N; }); total.font = { bold: true };
  const t = res.totals;
  sheet('الملخص', ['البند', 'المبلغ'], [44, 16], [['عمولة بوكنج للشهر', val(t.booking)], ['المقيد في النظام لهذه الحجوزات', val(t.system)], ['لم تقيد في النظام', val(t.missing)], ['فرق مبلغ', val(t.diff)], ['كسور التقريب', val(t.round)], ['قيود عمولة بلا حجز في التقرير', val(t.extra)]], [[2, N]]);
  const entries = (name, L) => sheet(name, ['م', 'التاريخ', 'رقم القيد', 'العميل / الحساب', 'زيادة', 'نقص', 'نص القيد'], [5, 13, 14, 38, 12, 12, 80], L.map((e, i) => [i + 1, date(e.date), e.doc, e.name, e.net > 0 ? val(e.net) : '', e.net < 0 ? val(-e.net) : '', e.memo]), [[2, D], [5, N], [6, N]]);
  entries('قيود بلا حجز', res.extra); entries('أشهر سابقة وتسويات', res.earlier.concat(res.later)); entries('قيد وعكسه', res.reversed); entries('السداد', res.payments);
  const data = await W.xlsx.writeBuffer(), a = document.createElement('a'), name = 'مطابقة بوكينج ' + R.iso(res.from).slice(0, 7) + '.xlsx';
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}

const pick = i => { const n = document.createElement('input'); n.type = 'file'; n.accept = '.xls,.xlsx,.csv,.html,.htm'; n.onchange = () => n.files[0] && read(i, n.files[0]); n.click(); };
document.addEventListener('click', e => { const t = e.target.closest('[data-a]'); if (!t) return; if (t.dataset.a === 'file') pick(+t.dataset.i); else if (t.dataset.a === 'tab') { tab = t.dataset.t; render(); } else if (t.dataset.a === 'excel') excel().catch(x => alert('لم يُصدّر الملف: ' + x.message)); });
['dragover', 'dragleave', 'drop'].forEach(n => document.addEventListener(n, e => { e.preventDefault(); const f = e.target.closest && e.target.closest('.face'); document.querySelectorAll('.face').forEach(x => x.classList.toggle('over', n === 'dragover' && x === f)); if (n === 'drop' && e.dataTransfer.files.length) { const L = Array.from(e.dataTransfer.files); if (L.length === 2) L.forEach(file => read(/register/i.test(file.name) ? 1 : 0, file)); else read(f ? +f.dataset.i : F[0].rows ? 1 : 0, L[0]); } }));
render();
})();
