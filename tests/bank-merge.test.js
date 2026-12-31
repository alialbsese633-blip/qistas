/* دمج كشوف البنك: بيانات وهمية */
const path = require('path'), app = f => require(path.join(path.dirname(__dirname), 'app', f));
const E = app('engine.js'), XLSX = app('lib/xlsx-0.20.3.min.js');
let ok = 0, bad = 0;
const is = (c, m) => { if (c) ok++; else { bad++; console.log('x', m); } };
let bal = 1000000;
const all = [];
for (let d = 1; d <= 60; d++) for (let k = 0; k < 4; k++) {
  const back = k === 2 && d % 5 === 0;
  const amt = k === 3 ? -7000 : back ? 7000 : (d * 13 + k * 7) * 100;
  bal += amt; all.push({ d, amt, bal, desc: 'حركة تجريبية ' + d + (back ? ' راجعة' : ' رقم ' + k) });
}
const date = d => { const x = new Date(Date.UTC(2031, 0, d)); return [x.getUTCDate(), x.getUTCMonth() + 1].map(n => String(n).padStart(2, '0')).join('/') + '/2031'; };
function read(rows, name) {
  const table = [['تاريخ المعاملة', 'تاريخ القيد', 'وصف', 'دين', 'مدين', 'الرصيد الجاري']];
  rows.forEach(r => table.push([date(r.d), date(r.d), r.desc, r.amt < 0 ? -r.amt / 1000 : '', r.amt > 0 ? r.amt / 1000 : '', r.bal / 1000]));
  const wb = { SheetNames: ['s'], Sheets: { s: XLSX.utils.aoa_to_sheet(table) } };
  return E.readBank(E.detect(XLSX, wb)[0], name);
}
const cut = (a, b) => all.filter(r => r.d >= a && r.d <= b);
const whole = read(all, 'كل');
const same = (m, label) => {
  is(m.rows.length === whole.rows.length, label + ': العدد ' + m.rows.length + ' من ' + whole.rows.length);
  is(m.rows.every((r, i) => whole.rows[i] && r.id === whole.rows[i].id && r.bal === whole.rows[i].bal), label + ': الترتيب والأرقام');
  is(m.open === whole.open && m.close === whole.close, label + ': الرصيدان');
  is(!m.gaps.length && !m.problems.length, label + ': بلا تنبيهات ' + m.problems[0]);
};
const A = read(cut(1, 30), 'أ'), B = read(cut(25, 54), 'ب'), C = read(cut(55, 60), 'ج');
const merge = l => l.reduce((a, b) => E.mergeBank(a, b));
same(merge([A, B, C]), 'بالترتيب');
same(merge([C, B, A]), 'معكوس');
same(merge([A, C, B]), 'الأوسط أخيراً');
is(merge([A, B]).dups === 24, 'عدد المكرر');
same(merge([whole, B]), 'ملف داخل ملف');
same(merge([B, whole]), 'ملف يحوي ملفاً');
same(merge([A, A, B, C]), 'نفس الملف مرتين');
is(merge([A, A]).files.length === 1, 'الملف المكرر يظهر مرة');
const G = merge([A, C]);
is(G.gaps.length === 1 && /ناقصة/.test(G.gaps[0]), 'نقص بين ملفين يُنبّه');
is(!merge([G, B]).gaps.length, 'سد النقص يزيل التنبيه');
same(merge([G, B]), 'سد النقص');
same(merge([read(all.slice(0, 101), 'د'), read(all.slice(99), 'هـ')]), 'تداخل في نصف يوم');
same(merge([read(all.slice(101), 'هـ'), read(all.slice(0, 101), 'د')]), 'متصلان بلا تداخل');
let other = null;
try { E.mergeBank(Object.assign({}, A, { account: 'OM1' }), Object.assign({}, B, { account: 'OM2' })); } catch (e) { other = e; }
is(other && other.user, 'حسابان مختلفان يُرفضان');
console.log('bank-merge', ok, 'ok', bad, 'bad'); process.exitCode = bad ? 1 : 0;
