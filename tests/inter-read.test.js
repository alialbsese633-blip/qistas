/* اختبار قراءة كشوف الجواري ببيانات وهمية بالكامل.  التشغيل: node tests/inter-read.test.js */
'use strict';
const path = require('path'), X = require(path.join(__dirname, '../app/lib/xlsx-0.20.3.min.js')), R = require('../app/inter-read.js');
let ok = 0, bad = 0;
const is = (name, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) ok++; else { bad++; console.log('✗ ' + name + '\n   النتيجة: ' + a + '\n   المتوقع: ' + b); } };
const throws = (name, fn, re) => { try { fn(); bad++; console.log('✗ ' + name + ': لم يتوقف'); } catch (e) { is(name, e.user === true && re.test(e.message), true); } };
/* نكتب الملف ثم نقرؤه من جديد كما يفعل التطبيق */
const book = sheets => { const wb = X.utils.book_new(); for (const n in sheets) X.utils.book_append_sheet(wb, X.utils.aoa_to_sheet(sheets[n]), n); return X.read(X.write(wb, { type: 'buffer', bookType: 'xlsx' }), { cellFormula: true, sheetStubs: true, raw: true }); };
const H = ['Internal ID', 'Account', 'Account Type', 'Memo', 'Document Number', 'Date', 'Record Type', 'Currency', 'Exchange Rate', 'Amount (Credit) (Foreign Currency)', 'Amount (Debit) (Foreign Currency)', 0, 'Name'];
const ACC = '100 الاصول : جاري بين الشركات : جاري شركة النخيل (مع الشركات الشقيقه)';
const row = (id, memo, doc, date, cur, cr, dr, acc) => [id, acc || ACC, 'Other Current Asset', memo, doc, date, 'journalentry', cur, 1, cr, dr, 5, 'x'];
const D = 46100, say = f => f.problems.map(p => p.line + ':' + p.why);

{ // نتائج بحث نتسويت
  const body = [row(1, 'سند ١٢٣', 'JV-1', D, 'Yemeni Rial', 100.5, null), row(1, 'سند ١٢٣', 'JV-1', D, 'Yemeni Rial', 100.5, null), row(2, 'صفر', 700, D + 1, 'US Dollar', 0, null), row(3, 'كسر', 'PMT2', D + 2, 'US Dollar', null, 0.01), row(4, 'اجمالي مصاريف', 'JV-9', D + 3, 'United Arab Emirates Dirham', null, 1234.567), row(5, 'x', 'JV-10', D, 'Euro', 3, null)];
  const total = [null, 'Overall Total', null, null, null, null, null, null, 9, 204, 1234.577];
  const f = R.read(X, book({ Results: [H, ...body, total] }));
  is('كل الأسطر قُرئت', [f.ok, f.kind, f.count, f.lines], [true, 'search', 6, { all: 7, blank: 0, totals: 1, bad: 0 }]);
  is('الإجمالي المكتوب يساوي المقروء', f.totalOk, true);
  is('الصافي = مدين − دائن', f.rows.map(r => r.net), [-100500, -100500, 0, 10, 1234567, -3000]);
  is('العملات موحدة، وغير المعروفة باسمها', f.rows.map(r => r.cur), ['يمني', 'يمني', 'دولار', 'دولار', 'درهم', 'Euro']);
  is('الصفر والكسر معلّمان لا محذوفان', f.rows.map(r => r.flag || ''), ['', '', 'zero', 'tiny', '', '']);
  is('سطران متطابقان لهما مفتاحان', new Set(f.rows.map(r => r.key)).size, 6);
  is('رقم المستند نص دائماً', f.rows[2].doc, '700');
  is('المجموع لكل عملة', f.stats['يمني'], { count: 2, dr: 0, cr: 201000, net: -201000 });
  const cut = R.read(X, book({ Results: [H, ...body.slice(1), total] }));
  is('حذف سطر يكشفه الإجمالي', [cut.ok, /إجمالي الملف/.test(say(cut)[0])], [false, true]);
  const order = R.read(X, book({ Results: [H, ...body.slice().reverse(), total] }));
  is('ترتيب الأسطر لا يغيّر المفاتيح', order.rows.map(r => r.key).sort(), f.rows.map(r => r.key).sort());
}
{ // أسطر لا تُفهم: تُعرض برقمها وتوقف المطابقة
  const f = R.read(X, book({ S: [H, row(1, 'a', 'J1', D, 'US Dollar', 5, null), row(2, 'b', 'J2', null, 'US Dollar', 5, null), row(3, 'c', 'J3', D, 'US Dollar', '12x', null), row(4, 'd', 'J4', '31/02/2026', 'US Dollar', 1, null), row(5, 'e', 'J5', D, null, 1, null), Array(13).fill(null), row(6, 'f', 'J6', D, 'US Dollar', null, 5)] }));
  is('الأسطر السليمة فقط', [f.ok, f.count, f.lines.blank], [false, 2, 1]);
  is('أرقام الأسطر المعطوبة', f.problems.map(p => p.line), [3, 4, 5, 6]);
}
{ // كلمة إجمالي في البيان لا تخفي حركة تاريخها معطوب
  const f = R.read(X, book({ S: [H, row(1, 'a', 'J1', D, 'US Dollar', 5, null), row(2, 'اجمالي مصاريف', null, '45/1/2026', 'US Dollar', 7, null)] }));
  is('حركة بيانها إجمالي لا تُحسب سطر إجمالي', [f.ok, f.problems.map(p => p.line), f.lines.totals], [false, [3], 0]);
}
{ // المبالغ
  const a = v => R.amount({ v });
  is('صيغ المبلغ', ['1,234.50', '(1,234.50)', '١٢٣٤٫٥', '٬١', '-7', '12.5-', ' 3 ', 0.1 + 0.2, 770413.9].map(a).map(x => (Number.isNaN(x) ? 'bad' : x)), [1234500, -1234500, 1234500, 'bad', -7000, -12500, 3000, 300, 770413900]);
  is('الغامض لا يُخمّن', ['1.234,50', '12,34', 'abc', '5 USD'].map(a).map(Number.isNaN), [true, true, true, true]);
  is('الفارغ ليس مشكلة', ['', null, '-'].map(a), [null, null, null]);
}
{ // التواريخ
  const d = (v, o) => { const n = R.date({ v }, o); return Number.isNaN(n) ? 'bad' : n === null ? null : R.iso(n); };
  is('صيغ التاريخ', [d(46385), d(46385.999), d('29/12/2026'), d('2026-12-29'), d('2026-12-29T00:00:00'), d('٢٩/١٢/٢٠٢٦'), d('12/29/2026'), d('12/29/2026', 'mdy'), d('')], ['2026-12-29', '2026-12-29', '2026-12-29', '2026-12-29', '2026-12-29', '2026-12-29', 'bad', '2026-12-29', null]);
  is('منتصف الليل بتوقيت عُمان لا يرجع يوماً', d(new Date(Date.UTC(2026, 11, 28, 20))), '2026-12-29');
  const T = ['التاريخ', 'رقم القيد', 'البيان', 'العملة', 'مدين', 'دائن'];
  const us = R.read(X, book({ S: [T, ['03/04/2026', '1', 'a', 'USD', 1, null], ['12/29/2026', '2', 'b', 'USD', null, 1]] }));
  is('ترتيب شهر/يوم يُعرف من الملف كله', [us.rows.map(r => R.iso(r.date)), us.notes.length], [['2026-03-04', '2026-12-29'], 1]);
  const mix = R.read(X, book({ S: [T, ['13/04/2026', '1', 'a', 'USD', 1, null], ['12/29/2026', '2', 'b', 'USD', null, 1]] }));
  is('ملف خلط الترتيبين يتوقف', [mix.ok, mix.problems.length], [false, 1]);
}
{ // جدول عربي عام، بعد أسطر عنوان، وفيه عمود رصيد
  const f = R.read(X, book({ غلاف: [['تقرير']], بيانات: [['شركة'], [], ['التاريخ', 'رقم المستند', 'البيان', 'العُملة', 'مدين', 'دائن', 'الرصيد'], ['1/2/2026', 5, 'أ', 'ريال يمني', '2,000', '', 9], ['المجموع', '', '', '', 2000, 0, '']] }));
  is('جدول عام', [f.ok, f.kind, f.sheet, f.rows[0].net, f.rows[0].cur, f.lines.totals], [true, 'table', 'بيانات', 2000000, 'يمني', 1]);
}
{ // أعمدة غير معروفة: يحددها المستخدم
  const wb = book({ S: [['يوم', 'مرجع', 'تفاصيل', 'قيمة'], ['5/2/2026', 'A1', 'م', -30], ['6/2/2026', 'A2', 'ن', 12]] });
  const q = R.read(X, wb);
  is('يطلب تحديد الأعمدة', [q.ok, q.need, q.heads, q.sample.length], [false, 'map', ['يوم', 'مرجع', 'تفاصيل', 'قيمة'], 2]);
  const map = { date: 0, doc: 1, memo: 2, amt: 3 };
  is('بلا عمود عملة يسأل عنها', R.read(X, wb, { map, row: 0 }).need, 'cur');
  is('يقرأ بعد التحديد', R.read(X, wb, { map, row: 0, cur: 'OmaniRiyal' }).rows.map(r => [r.net, r.cur]), [[-30000, 'عماني'], [12000, 'عماني']]);
}
{ // سجل Register
  const f = R.read(X, book({ R: [['شركة'], ['Register: 100 جاري النخيل'], [], ['Date', 'Number', 'Payee', 'Decrease', 'Increase', 'Balance'], ['', 'Type', 'Account', 'Memo'], ['1/2/2026', 'JV1', '', 50, null, 1], ['', 'Journal', 'x', 'بيان أول'], ['2/2/2026', 'JV2', '', null, 70, 1], ['', 'Journal', 'x', 'بيان ثان']] }), { cur: 'SAR' });
  is('سجل نتسويت', [f.ok, f.kind, f.rows.map(r => [r.net, r.memo, r.cur, r.acct])], [true, 'register', [[-50000, 'بيان أول', 'سعودي', '100 جاري النخيل'], [70000, 'بيان ثان', 'سعودي', '100 جاري النخيل']]]);
}
{ // تصدير Register الذي يكتب Edit مكان تاريخ السطر الثاني
  // نفس ترتيب أعمدة التصدير: البيان في عمود بلا عنوان قبل المبالغ
  const head = [['Date', 'Number', 'Payee', '', 'Increase', 'Decrease', 'Balance'], ['', 'Type', 'Account', 'Memo']];
  const f = R.read(X, book({ R: [...head, ['1/2/2026', 'JV1', '', '', null, 50, 1], ['Edit', 'Journal', 'x', 'بيان أول'], ['2/2/2026', 'JV2', '', '', 70, null, 1], ['', 'Journal', 'x', 'بيان ثان']] }), { cur: 'SAR' });
  is('سطر Edit هو السطر الثاني لا تاريخ خاطئ', [f.ok, f.count, f.rows.map(r => r.memo), f.rows.map(r => r.net)], [true, 2, ['بيان أول', 'بيان ثان'], [-50000, 70000]]);
  const g = R.read(X, book({ R: [...head, ['1/2/2026', 'JV1', '', '', null, 50, 1], ['Edit', 'Journal', 'x', 'مبلغ في سطر Edit', 9, null, 1]] }), { cur: 'SAR' });
  is('سطر Edit فيه مبلغ لا يُبتلع', [g.ok, g.problems.length], [false, 1]);
}
{ // الرصيد الافتتاحي من عمود الرصيد
  const head = [['Date', 'Number', 'Payee', '', 'Increase', 'Decrease', 'Balance'], ['', 'Type', 'Account', 'Memo']];
  const row = (d, n, inc, dec, bal) => [[d, n, '', '', inc, dec, bal], ['', 'Journal', 'x', n]];
  const f = R.read(X, book({ R: [...head, ...row('1/2/2026', 'J1', null, 50, -1050), ...row('2/2/2026', 'J2', 70, null, -980)] }), { cur: 'SAR' });
  is('الرصيد الافتتاحي = أول رصيد ناقص أول حركة', f.opening, { 'سعودي': -1000000 });
  is('وسطره يحمل المبلغ والتاريخ', R.openingRows(f).map(r => [r.type, r.net, r.cr, r.date === f.from]), [['opening', -1000000, 1000000, true]]);
  const other = { stats: { 'سعودي': { net: 980000, count: 1 } } };
  is('الفارق من الرصيد لا من الحركات فقط', R.gaps(f, other)['سعودي'].gap, 0);
  const cut = R.read(X, book({ R: [...head, ...row('1/2/2026', 'J1', null, 50, -1050), ...row('2/2/2026', 'J2', 70, null, -900)] }), { cur: 'SAR' });
  is('رصيد لا يتسلسل لا يُعتمد ونقول ذلك', [cut.opening, cut.notes.some(t => /لا يتسلسل/.test(t))], [{}, true]);
}
{ // حسابان بالإشارة نفسها يُقلب ثانيهما
  const F = (...nets) => ({ rows: nets.map(n => ({ cur: 'سعودي', net: n, dr: Math.max(n, 0), cr: Math.max(-n, 0) })), stats: { 'سعودي': { count: nets.length, dr: 0, cr: 0, net: nets.reduce((s, n) => s + n, 0) } }, accounts: {}, opening: { 'سعودي': 7 } });
  is('الإشارة نفسها', [R.sameSign(F(10, -20, 30), F(10, -20, 30)), R.sameSign(F(10, -20, 30), F(-10, 20, -30))], [true, false]);
  const y = R.flip(F(10, -20));
  is('القلب', [y.rows.map(r => [r.net, r.dr, r.cr]), y.stats['سعودي'].net, y.opening['سعودي']], [[[-10, 0, 10], [20, 20, 0]], 10, -7]);
}
{ // أكثر من ملف في الطرف الواحد
  const head = name => [['Register: ' + name], ['Date', 'Number', 'Payee', '', 'Increase', 'Decrease', 'Balance'], ['', 'Type', 'Account', 'Memo']];
  const row = (d, n, inc, dec, bal) => [[d, n, '', '', inc, dec, bal], ['', 'Journal', 'x', n]];
  const f = (name, ...rows) => R.read(X, book({ R: [...head(name), ...rows.flat()] }), { cur: 'SAR' });
  const a = f('جاري النخيل', row('1/2/2026', 'J1', 10, null, 10)), b = f('عهدة سالم', row('1/3/2026', 'J2', 5, null, 105));
  const m = R.merge([{ name: 'أ', file: a }, { name: 'ب', file: b }]);
  is('حسابان: الحركات والمجموع والرصيد الافتتاحي', [m.count, m.stats['سعودي'].net, m.opening, Object.keys(m.accounts).sort()], [2, 15000, { 'سعودي': 100000 }, ['جاري النخيل', 'عهدة سالم']]);
  is('ترتيب الرفع لا يغيّر المفاتيح', R.merge([{ name: 'ب', file: b }, { name: 'أ', file: a }]).rows.map(r => r.key), m.rows.map(r => r.key));
  is('سطر افتتاحي للحساب الذي له رصيد فقط', R.openingRows(m).map(r => [r.net, R.iso(r.date)]), [[100000, '2026-03-01']]);
  throws('الملف نفسه مرتين يُرفض', () => R.merge([{ name: 'أ', file: a }, { name: 'ج', file: a }]), /مكررة/);
  const later = f('جاري النخيل', row('1/4/2026', 'J3', 7, null, 17));
  const y = R.merge([{ name: 'أ', file: a }, { name: 'د', file: later }]);
  is('الحساب نفسه على فترتين: لا يُحسب الرصيد مرتين', [y.opening, y.stats['سعودي'].net, R.openingRows(y), y.notes.filter(n => /ناقصة/.test(n))], [{}, 17000, [], []]);
  const gap = R.merge([{ name: 'أ', file: a }, { name: 'هـ', file: f('جاري النخيل', row('1/5/2026', 'J4', 1, null, 51)) }]);
  is('فترتان بينهما نقص: ننبه', gap.notes.filter(n => /ناقصة/.test(n)).length, 1);
}
{ // مبلغ محوّل فقط، وأكثر من ورقة، وملف فارغ
  throws('المبلغ المحوّل وحده يُرفض', () => R.read(X, book({ S: [['Internal ID', 'Memo', 'Document Number', 'Date', 'Amount (Credit)', 'Amount (Debit)'], [1, 'a', 'J', D, 1, null]] })), /المحوّل/);
  const both = R.read(X, book({ S: [['Memo', 'Document Number', 'Date', 'Currency', 'Amount (Debit)', 'Amount (Credit)', 'Amount (Debit) (Foreign Currency)', 'Amount (Credit) (Foreign Currency)'], ['a', 'J', D, 'USD', 999, null, 5, null]] }));
  is('يختار عملة الحركة لا المحوّل', both.rows[0].net, 5000);
  const s = [H, row(1, 'a', 'J1', D, 'US Dollar', 5, null)];
  is('ورقتان: يسأل أيهما', R.read(X, book({ A: s, B: s })).sheets, ['A', 'B']);
  is('ويقرأ المختارة', R.read(X, book({ A: s, B: s }), { sheet: 'B' }).count, 1);
  throws('كشف بلا حركات', () => R.read(X, book({ S: [H] })), /لم أجد/);
}
{ // الطرفان
  const C = [{ code: 'NKH', name: 'النخيل', full: '' }, { code: 'WAH', name: 'الواحة فود', full: '' }, { code: 'BHR', name: 'البحر', full: '' }];
  const one = (acc, doc) => R.read(X, book({ S: [H, row(1, 'a', doc, D, 'US Dollar', 5, null, acc)] }));
  const w = one('1 : جاري شركات : جاري الواحه فود (مع الشركات الشقيقه)', 'JVB1'), n = one('2 : جاري النخيل للاغذية', 'JVA1');
  const s = R.sides(w, n, C);
  is('يعرف الطرفين من اسم الحساب لا من رقم القيد', [s.ok, s.owners], [true, ['NKH', 'WAH']]);
  is('جملة التأكيد', s.text, 'الملف الأول دفاتر النخيل، حساب جاري الواحة فود. الملف الثاني دفاتر الواحة فود، حساب جاري النخيل. صحيح؟');
  is('تبديل الملفين يبدّل الطرفين', R.sides(n, w, C).owners, ['WAH', 'NKH']);
  is('نفس الدفاتر مرتين', R.sides(w, w, C).ok, false);
  is('حساب مجهول: يختار المستخدم', R.sides(one('99 متنوع', 'x'), n, C).need, 'sides');
  is('الفارق لكل عملة وحدها', R.gaps(w, n), { 'دولار': { a: -5000, b: -5000, na: 1, nb: 1, gap: -10000 } });
  const two = R.read(X, book({ S: [H, row(1, 'a', 'J1', D, 'US Dollar', 5, null, 'ح1'), row(2, 'b', 'J2', D, 'US Dollar', null, 8, 'ح2'), row(3, 'c', 'J3', D, 'US Dollar', null, 1, 'ح3')] }));
  is('حسابان لطرف واحد', R.pickAccounts(two, ['ح1', 'ح2']).stats['دولار'].net, 3000);
  is('رصيد كل حساب ظاهر', two.accounts['ح2'].cur['دولار'].net, 8000);
}
{ // ورقة فيها سجلان تحت بعض، ورصيدها معادلات بلا قيمة محفوظة، وتحتها قسم خلاصة
  const title = n => [['شركة'], ['Register: ' + n], [], ['Date', 'Number', 'Payee', '', 'Increase', 'Decrease', 'Balance'], ['', 'Type', 'Account', 'Memo']];
  const f = t => ({ t: 'n', f: t }), row = (d, n, inc, dec, bal) => [[d, n, '', '', inc, dec, bal], ['', 'Journal', 'x', n]];
  const sheet = tail => [...title('جاري النخيل'), ...row('1/2/2026', 'J1', 10, null, f('25+E6-F6')), ...row('2/2/2026', 'J2', null, 4, f('G6+E8-F8')), [], ...title('عهدة سالم'), ...row('3/2/2026', 'J3', 7, null, f('0+E16-F16')), [], ...tail];
  const a = R.read(X, book({ R: sheet([['المطابقة بين الشركتين'], ['أولاً: الارصدة'], ['', '', '', 'الفارق', 0]]) }), { cur: 'SAR' });
  is('سجلان في ورقة واحدة', [a.ok, a.count, a.sections, Object.keys(a.accounts).sort()], [true, 3, 2, ['جاري النخيل', 'عهدة سالم']]);
  is('الرصيد الافتتاحي من معادلة أول سطر في كل سجل', a.opening, { 'سعودي': 25000 });
  is('ونذكر أن الخلاصة لم تُقرأ', a.notes.some(t => /قسم الخلاصة/.test(t)), true);
  const b = R.read(X, book({ R: sheet([['أولاً: الارصدة'], ...row('4/2/2026', 'J4', 3, null, 1)]) }), { cur: 'SAR' });
  is('حركة بعد عنوان الخلاصة لا تضيع', [b.ok, b.rows.some(r => r.doc === 'J4') || b.problems.length > 0], [false, true]);
  const c = R.read(X, book({ R: [...title('ح'), ...row('1/2/2026', 'J1', 10, null, f('0+E6-F6')), ...row('2/2/2026', 'J2', 1, null, f('SUM(E6:E8)'))] }), { cur: 'SAR' });
  is('معادلة رصيد بشكل آخر لا نعتمدها', [c.opening, c.notes.some(t => /لا يتسلسل/.test(t))], [{}, true]);
}
console.log('نجح ' + ok + '، فشل ' + bad); process.exit(bad ? 1 : 0);
