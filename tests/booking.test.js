/* اختبار مطابقة بوكينج ببيانات وهمية.  التشغيل: node tests/booking.test.js */
'use strict';
const B = require('../app/booking.js');
let ok = 0, bad = 0;
const is = (name, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) ok++; else { bad++; console.log('✗ ' + name + '\n   النتيجة: ' + a + '\n   المتوقع: ' + b); } };
const D = B.when('2026-11-01');
const bk = (no, guest, day, fee) => ({ no, guest, arrive: D + day, leave: D + day + 1, booked: D, status: '', total: fee * 4000, fee: Math.round(fee * 1000), cur: 'OMR', place: 'الفرع' });
const jv = (doc, day, name, amt, memo) => ({ doc, date: D + day, name, net: Math.round(amt * 1000), memo: memo || 'عن العقد', type: 'Journal' });
const by = (r, no) => r.rows.find(x => x.b.no === no);

const r = B.reconcile(
  [bk('1111111111', 'Salim Demo', 0, 2.125), bk('2222222222', 'Hatim Sample', 3, 6.75), bk('3333333333', 'Rolf Test', 8, 17.465), bk('4444444444', 'Nobody Here', 9, 4), bk('5555555555', 'Zero Guest', 10, 0), bk('6666666666', 'Maria Example', 12, 9)],
  [jv('J1', 0, 'CUS100 Salim Demo', 2.13), jv('J2', 3, 'CUS101 عميل باسم عربي', 6.75), jv('J3', 31, 'CUS102 Rolf Test', 17.47, 'تسوية - حجز بوكنج رقم 3333333333'),
    jv('J4', 12, 'CUS103 Maria Example', 7), jv('J5', 5, 'CUS104 Ghost Person', 5.5), jv('J6', 2, 'CUS105 Undone', 3), jv('J7', 4, 'CUS105 Undone', -3), jv('J8', 6, '', -100, 'سداد مستحقات الموقع'), jv('J9', 7, 'CUS106 Old', 40, 'تسوية - حجز بوكنج رقم 9999999999')]);
is('اسم ومبلغ مع كسر التقريب', [by(r, '1111111111').state, by(r, '1111111111').way], ['مطابق', 'اسم ومبلغ']);
is('اسم عربي: المبلغ مع قرب التاريخ، وعليه ملاحظة', [by(r, '2222222222').way, by(r, '2222222222').notes.length], ['مبلغ', 1]);
is('رقم الحجز بعد نهاية الشهر', [by(r, '3333333333').state, by(r, '3333333333').way], ['سُويت لاحقاً', 'رقم الحجز']);
is('بلا قيد', by(r, '4444444444').state, 'لم تقيد');
is('عمولة صفر', by(r, '5555555555').state, 'بلا عمولة');
is('الاسم نفسه ومبلغ مختلف', [by(r, '6666666666').state, by(r, '6666666666').diff], ['فرق مبلغ', 2000]);
is('الباقي مصنف', [r.extra.map(e => e.doc), r.earlier.map(e => e.doc), r.reversed.map(e => e.doc), r.payments.map(e => e.doc)], [['J5'], ['J9'], ['J6'], ['J8']]);
is('المجاميع تساوي عمولة بوكينج', r.totals.ok, true);
is('تواريخ', [B.when('1 نوفمبر 2026'), B.when('1 November 2026'), B.when('01/11/2026')], [D, D, D]);
is('أسماء متقاربة', [B.likeness('Alhabsi Ahmed', 'CUS1 Alhasi Ahmed') >= 0.9, B.likeness('Ali', 'CUS2 Omar') >= 0.5], [true, false]);
/* قيد التسوية، وما يُحفظ عند الاعتماد، والشهر التالي */
const it = B.plan(r), key = k => it.find(x => x.kind === k);
is('بنود القيد', it.map(x => x.kind), ['missing', 'diff', 'extra']);
is('العمولة بخانتين', key('missing').need, 4000);
const J0 = B.journal(it, {});
is('قيد بلا حجز لا يُعكس دون سبب', [J0.need.length, J0.left.map(x => x.kind)], [1, ['extra']]);
const J = B.journal(it, { [key('extra').key]: { way: 'dup' }, [key('missing').key]: { way: 'staff', emp: 'موظف وهمي' } });
is('القيد متوازن', [J.dr, J.cr, J.lines.length], [11500, 11500, 6]);
is('على الموظف', J.lines[0].acc, B.NAMES.staff);
is('التحميل دون اسم موظف يمنع', B.journal(it, { [key('missing').key]: { way: 'staff' } }).need.length, 2);
const rec = B.record(r, it), M = D + 30;
const nx = B.reconcile([bk('7777777777', 'Next Month', 32, 4)],
  [jv('J5', 5, 'CUS104 Ghost Person', 5.5), jv('J1', 0, 'CUS100 Salim Demo', 2.13), jv('N1', 31, 'CUS200 Other Name', 4, 'حجز بوكنج رقم 4444444444'), jv('N2', 31, 'CUS104 Ghost Person', -5.5, 'عكس (قيد J5) لحين رد بوكنج'), jv('N3', 33, 'CUS201 Next Month', 4)], rec);
is('المعلق يُغلق بقيده ولا يأخذه حجز جديد', nx.carry.filter(c => c.hit).map(c => c.hit.doc), ['N1', 'N2']);
is('ما استُهلك لا يعود، والشهر الجديد مطابق', [nx.rows[0].hits.map(e => e.doc), nx.extra.length, nx.totals.ok], [['N3'], 0, true]);
is('الفرق الذي لم يُقيد يبقى', B.plan(nx).map(x => [x.kind, x.old]), [['diff', true]]);
is('عكس مؤقت تحت المتابعة', nx.watch.map(e => e.doc), ['N2']);
is('ويبقى محفوظاً للشهر الذي بعده', B.reconcile([bk('8888888888', 'Later', 62, 1)], [], B.record(nx, B.plan(nx))).watch.map(e => e.doc), ['N2']);
is('اسم الشهر ونهايته', [B.monthName(D), B.monthEnd(D) - D], ['نوفمبر 2026', 29]);
/* أسماء البنايات بالشكلين */
is('اسم البناية', ['فرع أول - نسائم صلاله للأجنحة Nassayem Salalah', 'نسائم الفرع الثاني - Nassayem Second', 'نسائم صلالة الوسطى - Nassayem Center'].map(B.shortPlace), ['فرع أول', 'الفرع الثاني', 'صلالة الوسطى']);
/* قراءة آخر مطابقة من ملف الإكسل الذي نصدّره */
const S = require('../app/booking-sheet.js'), X = require('../app/lib/xlsx-0.20.3.min.js'), Excel = require('../app/lib/exceljs-4.4.0.min.js');
(async () => {
  const L = [jv('JV01', 0, 'CUS1 Salim Demo', 2.13), jv('JV02', 31, 'CUS2 Rolf Test', 17.47, 'حجز بوكنج رقم 3333333333'), jv('JV03', 5, 'CUS3 Ghost Person', 5.5), jv('JV04', 6, 'CUS4 Undone', 3), jv('JV05', 32, 'CUS4 Undone', -3, 'عكس (قيد JV04) لحين رد بوكنج')];
  const R1 = B.reconcile([bk('1111111111', 'Salim Demo', 0, 2.125), bk('3333333333', 'Rolf Test', 8, 17.465), bk('4444444444', 'Nobody Here', 9, 4)], L);
  const b = B.readApproved(X, X.read(await S.matching(Excel, R1, L, [['رقم الحجز']]).xlsx.writeBuffer(), { raw: true }));
  is('الأساس: التاريخ والعدد', [b.cutoff - D, b.count], [29, 3]);
  is('ما استُهلك بعد الشهر', b.used.sort(), ['JV02|*|17470', 'JV05|*|-3000']);
  is('المعلق', b.pending.map(p => [p.kind, p.need]), [['missing', 4000], ['extra', 5500]]);
  is('بانتظار الرد', b.waits.map(w => [w.doc, w.net]), [['JV05', -3000]]);
  console.log('نجح ' + ok + '، فشل ' + bad); process.exit(bad ? 1 : 0);
})();
