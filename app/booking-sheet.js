/* ملفا إكسل لمطابقة بوكينج، بنفس ترتيب أوراق المحاسب: المطابقة، وقيد التسوية */
(function (root) {
'use strict';
const node = typeof module !== 'undefined' && module.exports;
const R = node ? require('./inter-read.js') : root.InterRead, B = node ? require('./booking.js') : root.Booking;
const BLUE = 'FF1F4E78', SOFT = 'FFD9E1F2', YELLOW = 'FFFFFF00', N = '#,##0.000;(#,##0.000);-', D = 'dd/mm/yyyy';
const date = n => (n == null ? '' : new Date(n * 864e5)), val = n => n / 1000;
const edge = { style: 'thin' }, box = { top: edge, left: edge, bottom: edge, right: edge };
const solid = argb => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });

function page(W, name, widths) {
  const s = W.addWorksheet(name.slice(0, 31), { views: [{ rightToLeft: true }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, paperSize: 9 } });
  widths.forEach((w, i) => { s.getColumn(i + 1).width = w; });
  return s;
}
function put(s, row, col, value, o) {
  const c = s.getCell(row, col); o = o || {};
  c.value = value; c.font = { name: 'Arial', size: o.size || 10, bold: !!o.bold, color: o.head ? { argb: 'FFFFFFFF' } : undefined };
  c.alignment = { horizontal: o.center || o.head ? 'center' : 'right', vertical: 'middle', wrapText: true, readingOrder: 'rtl' };
  if (!o.bare) c.border = box;
  if (o.head) c.fill = solid(BLUE); else if (o.fill) c.fill = solid(o.fill);
  if (o.fmt) c.numFmt = o.fmt;
  return c;
}
const head = (s, row, list) => list.forEach((t, i) => put(s, row, i + 1, t, { bold: true, head: true }));
function table(s, row, heads, rows, fmts) {
  head(s, row, heads);
  rows.forEach((r, i) => r.forEach((v, j) => put(s, row + 1 + i, j + 1, v, { fmt: fmts && fmts[j] })));
  return row + rows.length + 1;
}
const title = (s, row, text, span) => { s.mergeCells(row, 1, row, span); put(s, row, 1, text, { bold: true, size: 13, bare: true, center: true }); };

/* ---------- قيد التسوية ---------- */
function entry(ExcelJS, J, meta) {
  const W = new ExcelJS.Workbook(), s = page(W, 'قيد ' + R.fmtDay(meta.date).replace(/\//g, '-'), [4, 32, 11, 11, 70, 34, 16, 24, 45]);
  const month = B.monthName(meta.month), span = (r, v) => { s.mergeCells(r, 2, r, 5); put(s, r, 2, v); };
  title(s, 1, 'قيد يومية - تسوية مطابقة عمولات موقع بوكنج (' + month + ')', 9);
  [['الشركة الفرعية', meta.company], ['التاريخ', R.fmtDay(meta.date)], ['فترة النشر', meta.period], ['العملة', 'OmaniRiyal'], ['المذكرة العامة', 'تسوية مطابقة عمولات ومستحقات موقع بوكنج لشهر ' + month]]
    .forEach((x, i) => { put(s, 3 + i, 1, x[0], { bold: true, fill: SOFT }); span(3 + i, x[1]); });
  head(s, 9, ['م', 'الحساب', 'مدين', 'دائن', 'المذكرة (البيان)', 'الاسم', 'الموقع (البناية)', 'المرجع', 'سبب التسوية']);
  J.lines.forEach((l, i) => [i + 1, l.acc, l.dr ? val(l.dr) : '', l.cr ? val(l.cr) : '', l.memo, l.name, l.place, l.ref, l.why]
    .forEach((v, j) => put(s, 10 + i, j + 1, v, { fmt: j === 2 || j === 3 ? N : null, center: j === 0 || j === 2 || j === 3, fill: j === 5 && l.pick ? YELLOW : null })));
  const first = 10, last = 9 + J.lines.length, t = last + 1;
  put(s, t, 1, ''); put(s, t, 2, 'الإجمالي', { bold: true });
  put(s, t, 3, { formula: 'SUM(C' + first + ':C' + last + ')', result: val(J.dr) }, { bold: true, fmt: N, center: true });
  put(s, t, 4, { formula: 'SUM(D' + first + ':D' + last + ')', result: val(J.cr) }, { bold: true, fmt: N, center: true });
  put(s, t, 5, { formula: 'IF(ROUND(C' + t + '-D' + t + ',3)=0,"القيد متوازن","القيد غير متوازن")', result: J.dr === J.cr ? 'القيد متوازن' : 'القيد غير متوازن' }, { bold: true });
  put(s, t + 2, 1, 'أثر القيد على الحسابات', { bold: true, bare: true });
  ['الحساب', 'مدين', 'دائن', 'الصافي'].forEach((x, i) => put(s, t + 3, i + 2, x, { bold: true, head: true }));
  const accs = Array.from(new Set(J.lines.map(l => l.acc)));
  accs.forEach((a, i) => {
    const r = t + 4 + i, dr = J.lines.filter(l => l.acc === a).reduce((x, l) => x + l.dr, 0), cr = J.lines.filter(l => l.acc === a).reduce((x, l) => x + l.cr, 0);
    put(s, r, 2, a);
    put(s, r, 3, { formula: 'SUMIF($B$' + first + ':$B$' + last + ',B' + r + ',$C$' + first + ':$C$' + last + ')', result: val(dr) }, { fmt: N, center: true });
    put(s, r, 4, { formula: 'SUMIF($B$' + first + ':$B$' + last + ',B' + r + ',$D$' + first + ':$D$' + last + ')', result: val(cr) }, { fmt: N, center: true });
    put(s, r, 5, { formula: 'C' + r + '-D' + r, result: val(dr - cr) }, { fmt: N });
  });
  const notes = [];
  if (J.lines.some(l => l.pick)) notes.push('الخلايا الصفراء: يُختار رقم العميل (CUS) من العقد في النظام.');
  if (J.lines.some(l => /RNSNS_____/.test(l.memo))) notes.push('أكمل رقم العقد مكان RNSNS_____ قبل الإدخال.');
  if (J.lines.some(l => /سلف/.test(l.acc))) notes.push('سطر سلف الموظفين يُسجّل باسم الموظف، ويُخصم حسب الإجراء المعتمد.');
  J.left.forEach(it => notes.push('لم يدخل في هذا القيد: ' + (it.no ? 'حجز ' + it.no + ' - ' : '') + it.guest + ' (' + (Math.abs(it.need) / 1000).toFixed(3) + ')، ويبقى معلقاً.'));
  if (notes.length) {
    const n = t + 5 + accs.length; put(s, n, 1, 'ملاحظات:', { bold: true, bare: true });
    notes.forEach((x, i) => { s.mergeCells(n + 1 + i, 2, n + 1 + i, 9); put(s, n + 1 + i, 2, (i + 1) + '. ' + x, { bare: true }); });
  }
  return W;
}

/* ---------- المطابقة ---------- */
const shortState = x => (x.state === 'مطابق' ? 'مطابق' : x.state === 'بلا عمولة' ? 'بلا عمولة' : 'غير مطابق');
function note(x) {
  if (x.state === 'سُويت لاحقاً') return x.hits.map(e => (/تحميل/.test(e.memo) ? 'تمت التسوية: حُمّلت العمولة ' + val(e.net).toFixed(2) + ' على سلفة الموظف بالقيد ' : 'تمت التسوية: أُدخلت العمولة ' + val(e.net).toFixed(2) + ' بالقيد ') + e.doc + ' بتاريخ ' + R.fmtDay(e.date)).join('، ');
  if (x.state === 'مطابق') return x.way === 'مبلغ' ? 'الاسم في النظام مختلف، راجعه' : 'مطابقة تامة';
  return [x.state === 'لم تقيد' ? 'لم تقيد في النظام' : x.state === 'فرق مبلغ' ? 'فرق مبلغ ' + (x.diff / 1000).toFixed(3) : 'عمولة صفر', ...x.notes].join('. ');
}
function extraNote(e) {
  if (!e.pair) return 'لم يُعكس بعد';
  return 'تمت التسوية: عُكس القيد بالقيد ' + e.pair.doc + ' بتاريخ ' + R.fmtDay(e.pair.date);
}
function matching(ExcelJS, res, ledger, report) {
  const W = new ExcelJS.Workbook(), month = B.monthName(res.to), end = B.monthEnd(res.to);
  const a = page(W, 'مستحقات بوكينج النظام', [12, 14, 40, 12, 12, 90]);
  table(a, 1, ['التاريخ', 'رقم القيد', 'العميل', 'زيادة', 'نقص', 'البيان'], ledger.filter(r => r.date >= res.from && r.date <= end).map(r => [date(r.date), r.doc, r.name || '', r.net > 0 ? val(r.net) : '', r.net < 0 ? val(-r.net) : '', r.memo || '']), [D, null, null, N, N]);
  const b = page(W, 'عمولات بوكينج', [36, 22, 26, 10, 14, 14, 14, 10, 11, 11, 8, 14]);
  (report || []).forEach((row, i) => row.forEach((v, j) => put(b, i + 1, j + 1, v, i ? {} : { bold: true, head: true })));
  const m = page(W, 'المطابقة - ' + month.split(' ')[0], [5, 16, 24, 16, 13, 13, 13, 12, 12, 14, 18, 13, 34, 12, 10, 16, 60]);
  const rows = res.rows.map((x, i) => [i + 1, Number(x.b.no), x.b.guest, x.b.place, date(x.b.arrive), date(x.b.leave), date(x.b.booked), x.b.total == null ? '' : val(x.b.total), val(x.b.fee), shortState(x),
    x.state === 'مطابق' || x.state === 'فرق مبلغ' ? x.hits.map(e => e.doc).join('، ') : '-', x.state === 'مطابق' || x.state === 'فرق مبلغ' ? date(x.hits[0].date) : '-', x.state === 'مطابق' || x.state === 'فرق مبلغ' ? x.hits.map(e => e.name).join('، ') : '-',
    x.state === 'مطابق' || x.state === 'فرق مبلغ' ? val(x.system) : '', x.state === 'مطابق' || x.state === 'فرق مبلغ' ? val(x.diff) : '', x.state === 'مطابق' || x.state === 'فرق مبلغ' ? x.way : '-', note(x)]);
  let r = table(m, 1, ['م', 'رقم الحجز - بوكنج', 'اسم الضيف', 'البناية', 'تاريخ الوصول', 'تاريخ المغادرة', 'تاريخ الحجز', 'إجمالي الحجز (OMR)', 'عمولة بوكنج (OMR)', 'حالة المطابقة', 'رقم القيد بالنظام (JV)', 'تاريخ القيد', 'اسم العميل في النظام', 'عمولة النظام (OMR)', 'الفرق (OMR)', 'طريقة المطابقة', 'ملاحظات'], rows, [null, '0', null, null, D, D, D, N, N, null, null, D, null, N, N]);
  put(m, r, 7, 'الإجمالي', { bold: true });
  [[8, 'H', 7], [9, 'I', 8], [14, 'N', 13], [15, 'O', 14]].forEach(([c, L, k]) => put(m, r, c, { formula: 'SUM(' + L + '2:' + L + (r - 1) + ')', result: rows.reduce((s, x) => s + (Number(x[k]) || 0), 0) }, { bold: true, fmt: N }));
  const alone = res.extra.concat(res.reversed.filter(e => e.pair && e.pair.date > end)).sort((x, y) => x.date - y.date);
  if (alone.length) {
    put(m, r + 2, 1, 'قيود عمولة في نت سويت لشهر ' + month.split(' ')[0] + ' بدون حجز مقابل في تقرير بوكنج', { bold: true, bare: true });
    const e = table(m, r + 3, ['م', 'رقم القيد (JV)', 'تاريخ القيد', 'اسم العميل في النظام', 'عمولة النظام (OMR)', 'نص القيد (Memo)', 'التسوية'], alone.map((x, i) => [i + 1, x.doc, date(x.date), x.name, val(x.net), x.memo, extraNote(x)]), [null, null, D, null, N]);
    put(m, e, 4, 'الإجمالي', { bold: true }); put(m, e, 5, { formula: 'SUM(E' + (r + 4) + ':E' + (e - 1) + ')', result: val(alone.reduce((s, x) => s + x.net, 0)) }, { bold: true, fmt: N });
  }
  const p = page(W, 'تسويات الشهر السابق', [5, 13, 14, 38, 13, 13, 100]);
  const lines = L => L.map((e, i) => [i + 1, date(e.date), e.doc, e.name || '-', e.net > 0 ? val(e.net) : '', e.net < 0 ? val(-e.net) : '', e.memo]);
  const block = (row, text, L) => {
    put(p, row, 1, text, { bold: true, bare: true });
    const t = table(p, row + 1, ['م', 'التاريخ', 'رقم القيد (JV)', 'العميل / الحساب', 'زيادة (OMR)', 'نقص (OMR)', 'نص القيد / سبب التسوية'], lines(L), [null, D, null, null, N, N]);
    put(p, t, 4, 'الإجمالي', { bold: true });
    [[5, 'E', 1], [6, 'F', -1]].forEach(([c, col, sign]) => put(p, t, c, L.length ? { formula: 'SUM(' + col + (row + 2) + ':' + col + (t - 1) + ')', result: val(L.reduce((s, e) => s + (e.net * sign > 0 ? e.net * sign : 0), 0)) } : 0, { bold: true, fmt: N }));
    return t;
  };
  const before = res.earlier.concat(res.back, res.payments.filter(e => /فرق|اغلاق|تسوي/.test(R.norm(e.memo)))).sort((x, y) => x.date - y.date);
  const settled = res.rows.filter(x => x.state === 'سُويت لاحقاً').flatMap(x => x.hits);
  const after = settled.concat(res.later.filter(e => !settled.includes(e)), res.reversed.map(e => e.pair).filter(e => e && e.date > end)).filter((e, i, L) => L.indexOf(e) === i).sort((x, y) => x.date - y.date);
  const t = block(1, 'قيود في شهر ' + month.split(' ')[0] + ' تخص أشهر سابقة', before);
  block(t + 3, 'قيود بعد نهاية الشهر تخص ' + month.split(' ')[0] + ' (تسوية مشاكل المطابقة)', after);
  return W;
}
const api = { entry, matching };
if (node) module.exports = api; else root.BookingSheet = api;
})(typeof self !== 'undefined' ? self : this);
