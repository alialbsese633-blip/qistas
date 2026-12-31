/* مطابقة رئيس الحسابات أساساً، ثم المطابقة التالية بعدها: بيانات وهمية */
const path = require('path'), app = f => require(path.join(path.dirname(__dirname), 'app', f));
const E = app('engine.js'), XLSX = app('lib/xlsx-0.20.3.min.js');
let ok = 0, bad = 0;
const is = (c, m) => { if (c) ok++; else { bad++; console.log('x', m); } };
const book = sheets => ({ SheetNames: sheets.map(s => s[0]), Sheets: Object.fromEntries(sheets.map(([n, a]) => [n, XLSX.utils.aoa_to_sheet(a)])) });
const BH = ['تاريخ المعاملة', 'تاريخ القيد', 'وصف', 'دين', 'مدين', 'الرصيد الجاري'];
const summary = (extra) => [['ملخص مطابقة تجريبية الى تاريخ 30/11//2031'], ['رقم المعالجة', 'التاريخ', 'البيان', 'المبلغ', 'المعالجة'],
  ['', '', 'رصيد الشركة', 650], ['P9', '', 'Transfer TEST B unknown LFT222', 250], ['', '', 'صافي رصيد الشركة', 900], [],
  ['', '', 'رصيد البنك', 1350], ['', '', 'شيك تجريبي رقم 5', -500], ['', '', 'قبض تحويل تجريبي', extra], ['', '', 'صافي رصيد البنك', 850 + extra]];
const workbook = extra => book([
  ['كشف البنك', [BH, ['10/11/2031', '10/11/2031', 'Transfer TEST A LFT111', '', 100, 1100], ['30/11/2031', '30/11/2031', 'Transfer TEST B unknown LFT222', '', 250, 1350]]],
  ['كشف الشركة', [['Test Co'], ['Test Bank Register'], ['Date', 'Number', '', 'Payment', 'Deposit', 'Balance'], ['', 'Type', 'Memo'],
    ['10/11/2031', 'T1', 'قبض تجريبي أول', '', 100, 1100], ['30/11/2031', 'T2', 'قبض تحويل تجريبي', '', 50, 1150], ['30/11/2031', 'T3', 'شيك تجريبي رقم 5', 500, '', 650]]],
  ['الملخص', summary(extra)]
]);
const base = E.readAccountant(XLSX, workbook(50), 'base.xlsx');
is(base.cutoff === E.fromIso('2031-11-30') && base.bankBal === 1350000 && base.bookBal === 650000, 'التاريخ والرصيدان');
is(base.carry.length === 3 && base.residue === 0, 'البنود المعلقة ' + base.carry.length + ' والمتبقي ' + base.residue);
is(base.carry.every(r => !r.carriedDiff), 'كل بند مربوط بحركته');
let err = null; try { E.readAccountant(XLSX, workbook(60), 'x'); } catch (e) { err = e; }
is(err && err.user, 'ملخص لا يتوازن يُرفض');

/* المطابقة التالية: تصدير نتسويت ببيان على سطرين يشمل نوفمبر */
const next = E.readBank(E.detect(XLSX, book([['s', [BH, ['01/12/2031', '01/12/2031', 'Outward Cheque TEST 5', 500, '', 850], ['01/12/2031', '30/11/2031', 'Transfer late TEST', '', 50, 900]]]]))[0], 'dec.xlsx');
const reg = rows => {
  const t = [['Test Co'], ['Test Bank Register'], ['Date', 'Number', '', 'Payment', 'Deposit', 'Balance'], ['', 'Type', 'Account', 'Memo']];
  rows.forEach(([d, n, memo, pay, dep, bal]) => t.push([d, n, '', pay, dep, bal], ['', 'Journal', 'X', memo]));
  return E.readBook(E.detect(XLSX, book([['r', t]]))[0]);
};
const nov = [['10/11/2031', 'T1', 'قبض تجريبي أول', '', 100, 1100], ['30/11/2031', 'T2', 'قبض تحويل تجريبي', '', 50, 1150], ['30/11/2031', 'T3', 'شيك تجريبي رقم 5', 500, '', 650]];
const booked = ['01/12/2031', 'P9', 'Transfer TEST B unknown LFT222', '', 250, 900];
const R = E.reconcile({ bank: next, book: reg(nov.concat([booked])), cutoff: E.fromIso('2031-12-01'), prev: base, manual: {} });
is(R.bankBal === 900000 && R.bookBal === 900000 && R.unexplained === 0, 'المطابقة التالية بلا فرق: ' + R.unexplained);
is(!R.groups.some(g => g.type === 'open'), 'كل المعلقات أُقفلت');
is(R.rows.book === 3 && R.rows.bank === 3, 'قيود نوفمبر لا تتكرر: ' + JSON.stringify(R.rows));
is(!R.warnings.some(w => w.kind === 'changed'), 'لا تنبيه تعديل كاذب');
const gone = E.reconcile({ bank: next, book: reg([nov[0], nov[2], booked]), cutoff: E.fromIso('2031-12-01'), prev: base, manual: {} });
is(gone.warnings.some(w => w.kind === 'changed') || gone.unexplained !== 0, 'حذف قيد قديم يظهر');
const late = E.reconcile({ bank: next, book: reg(nov.concat([['29/11/2031', 'L1', 'قيد متأخر', '', 7, 657], booked])), cutoff: E.fromIso('2031-12-01'), prev: base, manual: {} });
is(late.warnings.some(w => w.kind === 'info' && /سابق/.test(w.text)), 'قيد أُدخل بتاريخ سابق يُنبّه');
console.log('bank-base', ok, 'ok', bad, 'bad'); process.exitCode = bad ? 1 : 0;
