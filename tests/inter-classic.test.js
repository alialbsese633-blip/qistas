/* اختبار الإغلاق بالرصيد وكشف المطابقة ببيانات وهمية.  التشغيل: node tests/inter-classic.test.js */
'use strict';
const path = require('path'), app = f => require(path.join(__dirname, '../app/' + f));
const E = app('inter-engine.js'), C = app('inter-classic.js'), ExcelJS = app('lib/exceljs-4.4.0.min.js');
let ok = 0, bad = 0; const is = (n, a, b) => { if (JSON.stringify(a) === JSON.stringify(b)) ok++; else { bad++; console.log('فشل: ' + n + ' ' + JSON.stringify(a)); } };
let line = 0; const row = (side, net, d) => ({ side, net, cur: 'عماني', date: 20000 + d, line: ++line, doc: 'J' + line, key: 'k' + line, memo: 'حركة ' + line, dr: Math.max(net, 0), cr: Math.max(-net, 0) });
const fresh = rows => ({ a: rows.filter(r => !r.side), b: rows.filter(r => r.side), links: [], open: rows.slice() });
{ // الرصيد مطابق: خصم وتقسيط دون مقابل بالسطر يُغلقان معاً
  const res = fresh([row(0, 100000, 1), row(0, -10000, 2), row(1, -60000, 3), row(1, -30000, 4)]);
  is('أغلقت العملة', E.settleBalance(res), ['عماني']);
  is('لا شيء معلق', [res.open.length, res.links.length, res.links[0].kind, res.links[0].rows.length], [0, 1, 'balance', 4]);
  is('الفحوص', E.check(res, res.a, res.b), []);
}
{ // فيه فارق حقيقي: لا نغلق شيئاً
  const res = fresh([row(0, 100000, 1), row(1, -99000, 2)]);
  is('لا إغلاق', [E.settleBalance(res), res.open.length], [[], 2]);
}
{ // الفارق حركة واحدة: تبقى وحدها ظاهرة
  const res = fresh([row(0, 100000, 1), row(1, -60000, 2), row(1, -40000, 3), row(0, 7000, 4)]);
  E.settleBalance(res);
  is('بقيت الحركة التي تصنع الفارق', [res.open.map(r => r.net), res.links[0].rows.length, E.check(res, res.a, res.b)], [[7000], 3, []]);
}
(async () => {
  const a = [row(0, 50000, 1), row(0, -5000, 2)], b = [row(1, -45000, 3)], side = (name, rows) => ({ name, rows, cur: 'عماني', parts: [{ head: ['شركة وهمية'], opening: {} }] });
  const out = await C.make(ExcelJS, { sides: [side('الأولى', a), side('الثانية', b)], status: () => 'ok', to: 20010 });
  const W = new ExcelJS.Workbook(); await W.xlsx.load(out.data);
  const text = []; W.worksheets.forEach(s => s.eachRow(r => r.eachCell(c => text.push(c.value))));
  is('ورقتان والفارق صفر', [W.worksheets.length, out.gap, text.some(v => typeof v === 'string' && /لا يوجد فارق/.test(v))], [2, 0, true]);
  is('الرصيد بمعادلات', text.some(v => v && v.formula && /\+E\d+-F\d+/.test(v.formula)), true);
  console.log('نجح ' + ok + '، فشل ' + bad); process.exit(bad ? 1 : 0);
})();
