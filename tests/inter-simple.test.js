/* اختبار التصدير المبسط وربط المعلق الواضح ببيانات وهمية.  التشغيل: node tests/inter-simple.test.js */
'use strict';
const path = require('path'), app = f => require(path.join(__dirname, '..', 'app', f));
const E = app('inter-engine.js'), S = app('inter-simple.js'), ExcelJS = app('lib/exceljs-4.4.0.min.js');
let ok = 0, fail = 0; const t = (name, cond) => { if (cond) ok++; else { fail++; console.log('✗ ' + name); } };
let line = 0; const row = (side, date, net, memo) => ({ side, date, net, memo: memo || '', cur: 'عماني', doc: 'D' + ++line, key: 'k' + line, line, link: null, checked: {} });
const res = rows => ({ a: rows.filter(r => !r.side), b: rows.filter(r => r.side), open: rows.slice(), links: [] });

let r = res([row(0, 100, 88771, 'حافز المندوب سالم'), row(0, 106, -88771, 'قيد حافز للاخ سالم'), row(0, 200, 73137, 'إيداع'), row(1, 200, -73137, 'معالجة')]);
E.pairLeftovers(r);
t('متقابلان في الدفتر نفسه بينهما اسم', r.links.some(g => g.type === 'rev' && g.rows.length === 2));
t('المبلغ نفسه في التاريخ نفسه بين الدفترين', r.links.some(g => g.type === 'ok'));
t('لا يبقى معلق', !r.open.length);
r = res([row(0, 100, 73137), row(1, 100, -73137), row(1, 100, -73137)]); E.pairLeftovers(r);
t('مقابلان محتملان: لا نختار', !r.links.length && r.open.length === 3);
r = res([row(0, 100, 7013, 'ايجار مكتب'), row(0, 110, -7013, 'وقود سيارة')]); E.pairLeftovers(r);
t('لا كلمة مشتركة: لا نربط', !r.links.length);

{ // تشخيص المعلق
  const q = (date, net, doc) => ({ date, net, doc, memo: 'بند تجريبي' }), m = { S: ['ألف', 'باء'], cur: 'عماني', books: [[], []], open: [[q(100, 6158, 'A9')], [q(101, -6518, 'B9')]] };
  t('قلب أرقام', S.hints(m, 0, m.open[0][0], [m], 102).includes('قلب أرقام'));
  t('آخر الأيام', S.hints(m, 0, m.open[0][0], [m], 102).includes('لم يُسجَّل بعد'));
}

(async () => {  const open = (date, net, doc) => ({ date, net, doc, memo: 'بيان وهمي' });
  const model = { S: ['ألف', 'باء'], cur: 'عماني', gap: 61455, open: [[open(20000, 73137, 'A1')], [open(20001, -21319, 'B1')]], diffs: [{ date: 20002, a: 'A2', b: 'B2', na: 73137, nb: -64000, sum: 9137, memo: '' }], months: [], notes: [] };
  const L = S.items(model); t('مجموع البنود يساوي الفارق', L.reduce((q, x) => q + x.effect, 0) === model.gap); t('الكسور تظهر وحدها', L.length === 4 && L[3].effect === 500);
  const out = await S.make(ExcelJS, { models: [model], to: 20010 }), W = new ExcelJS.Workbook(); await W.xlsx.load(out.data);
  t('ورقة خلاصة وورقة للعملة', W.worksheets.map(s => s.name).join() === 'الخلاصة,عماني');
  t('الفرق في الخلاصة', W.getWorksheet('الخلاصة').getCell('B4').value.result === 61.455);
  t('النتيجة بلغة بسيطة', String(W.getWorksheet('الخلاصة').getCell('C4').value).includes('فيه فرق 61.455'));
  console.log(ok + ' passed, ' + fail + ' failed'); process.exit(fail ? 1 : 0);
})();

