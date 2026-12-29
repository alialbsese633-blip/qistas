/* اختبارات ملف إكسل الجواري. كل الأسماء والأرقام هنا وهمية.  node tests/inter-sheet.test.js */
const path = require('path'), root = path.dirname(__dirname), at = f => require(path.join(root, 'app', f));
const ExcelJS = at('lib/exceljs-4.4.0.min.js'), XLSX = at('lib/xlsx-0.20.3.min.js'), Inter = at('inter-engine.js'), S = at('inter-sheet.js'), libs = { ExcelJS, XLSX, Inter };
let ok = 0, bad = 0; const is = (name, got, want) => { const a = JSON.stringify(got), b = JSON.stringify(want); if (a === b) ok++; else { bad++; console.log('✗ ' + name + '\n   النتيجة: ' + a + '\n   المتوقع: ' + b); } };
const has = (name, list, re) => { if (list.some(t => re.test(t))) ok++; else { bad++; console.log('✗ ' + name + '\n   ' + JSON.stringify(list.slice(0, 4))); } };
const D = 20453, C = D + 40, co = [{ name: 'شركة النخيل للتجارة', short: 'النخيل' }, { name: 'شركة المرجان', short: 'المرجان' }];
const rows = (side, L) => L.map((x, i) => { const k = Math.round(x[2] * 1000); return { line: i + 2, id: '', acct: '', doc: x[0], date: D + x[1], type: '', memo: x[3], cur: x[4] || 'يمني', dr: Math.max(k, 0), cr: Math.max(-k, 0), net: k, key: side + '-' + i, side }; });

const A = rows(0, [['JVA100', 1, 45000, 'حوالة عبر الصراف اشعار 700100'], ['JVA101', 2, -8250, 'سداد فاتورة رقم 700200'], ['JVA102', 3, 990, 'خطأ في الادخال'], ['JVA103', 4, -990, 'عكس القيد JVA102 خطأ في الادخال'], ['JVA104', 5, 77000, 'حوالة لم تصل بعد اشعار 700300'],
  ['501', 6, 1200, 'أجرة نقل بضاعة'], ['502', 7, 3400, 'قيمة بترول سيارة'], ['503', 8, 5600, 'حمالة نازل كراتين'], ['504', 9, 2300, 'قيمة ديزل سيارة'], ['505', 10, 4100, 'أجرة تنظيف مخزن'], ['506', 11, 1900, 'قيمة قرطاسية'], ['JVA200', 3, 12.345, 'شراء قطع غيار سيارة فاتورة 700400', 'عماني'], ['JVA300', 3, 500, '=1+1 نص يبدأ بعلامة يساوي اشعار 700500', 'سعودي']]);
const B = rows(1, [['JVB100', 1, -45000, 'حوالة عبر الصراف اشعار 700100'], ['JVB101', 2, 8200, 'سداد فاتورة رقم 700200'], ['JVB900', 28, -18500, 'مقابل مصاريف الشركة لشهر كامل'], ['JVB105', 30, 6500, 'راتب موظف جديد'], ['JVB200', 3, -12.345, 'شراء قطع غيار سيارة فاتورة 700400', 'عماني'], ['JVB300', 3, -500, 'نص يبدأ بعلامة يساوي اشعار 700500', 'سعودي']]);
const res = Inter.match(A, B), opt = { co, C, user: 'مستخدم تجريبي', raw: [A, B] };
const load = async d => { const w = new ExcelJS.Workbook(); await w.xlsx.load(d); return w; }, find = (s, re) => { for (let i = 1; i <= s.rowCount; i++) if (re.test(String(s.getCell('A' + i).value || ''))) return i; return 0; };

(async () => {
  const f = await S.make(libs, res, 'يمني', opt), m = f.model, w = await load(f.data), [a, b, e] = w.worksheets;
  is('اسم الملف', f.name, 'مطابقة النخيل مع المرجان - اليمني ' + S.name(m).slice(-15)); is('الأوراق', w.worksheets.map(s => s.name), ['دفاتر النخيل', 'دفاتر المرجان', 'مصاريف المجمعة']); is('المؤلف', w.creator, 'مستخدم تجريبي');
  is('16: التجميد', [a, b].map(s => [s.views[0].state, s.views[0].ySplit, s.views[0].topLeftCell, s.views[0].rightToLeft]), [['frozen', 3, 'A4', true], ['frozen', 3, 'A4', true]]);
  is('العنوان', [a.getCell('A1').value, b.getCell('A1').value], ['شركة النخيل للتجارة - جاري شركة المرجان - يمني', 'شركة المرجان - جاري شركة النخيل للتجارة - يمني']);
  is('التصفية والطباعة', [a.autoFilter, a.pageSetup.orientation, a.pageSetup.fitToWidth, a.pageSetup.printTitlesRow, a.getColumn(9).hidden], ['A3:I14', 'landscape', 1, '3:3', true]);
  is('التلوين في خانة المبلغ فقط', ['A', 'E', 'F', 'G', 'H'].map(c => ((a.getCell(c + 4).fill || {}).fgColor || {}).argb || ''), ['', 'FFC6EFCE', '', '', '']);
  is('ألوان الحالات', [5, 6, 8].map(n => (n === 5 ? a.getCell('F5') : a.getCell('E' + n)).fill.fgColor.argb), ['FFFFEB9C', 'FFD9D9D9', 'FFFFC7CE']);
  is('أنواع القيم', [a.getCell('A4').value instanceof Date, typeof a.getCell('E4').value, typeof a.getCell('G4').value, a.getCell('A4').numFmt], [true, 'number', 'number', 'dd/mm/yyyy']);
  is('القيد المقابل', [a.getCell('H4').value, b.getCell('H4').value, a.getCell('H9').value, a.getCell('H8').value], ['JVB100', 'JVA100', 'JVB900', null]);
  is('سطر النهاية', [/^تمت المطابقة الى هنا بتاريخ/.test(a.getCell('A15').value), a.getCell('A15').font.color.argb], [true, 'FFC00000']);
  is('الملخص', m.lines.map(l => [l.k, l.sum]), [['red', 83500000], ['diff', -50000], ['pool', 0], ['rev', 0], ['ok', 0]]); is('الفارق', [m.gap, b.getCell('D' + find(b, /^الفارق الاجمالي/)).value], [83450000, 83450]);
  is('صياغة لم تقيد', [m.open[0][0].why, m.open[1][0].why].map(t => t.replace(/ \(.*/, '')), ['لم تقيد في المرجان', 'لم تقيد في النخيل']); is('لا نكتب غير مقيد', JSON.stringify(b.getSheetValues()).includes('غير مقيد'), false);
  const p = find(b, /^رابعاً/); is('15: عمود الفرق', [b.getCell('E' + (p + 2)).value, b.getCell('F' + (p + 2)).value, b.getCell('G' + (p + 2)).value], [-8250, 8200, -50]);
  is('المصاريف المجمعة', ['A6', 'B6', 'C6', 'D6', 'E6'].map(c => e.getCell(c).value).slice(1), [18500, 18500, 0, 'مطابق بالإجمالي']); is('شهر مطابق أخضر', e.getCell('A6').fill.fgColor.argb, 'FF92D050');

  const o = await S.make(libs, res, 'عماني', opt), ow = await load(o.data), os = ow.worksheets[1]; is('العماني ثلاث خانات', ow.worksheets[0].getCell('E4').numFmt.startsWith('#,##0.000'), true); is('بلا ورقة مصاريف', ow.worksheets.length, 2);
  is('قائمة فارغة', [/^ثانياً/, /^ثالثاً/, /^رابعاً/].map(re => os.getCell('A' + (find(os, re) + 2)).value), ['لا يوجد', 'لا يوجد', 'لا يوجد']); is('بلا ملاحظات', find(os, /^ملاحظات/), 0);
  const y = await S.make(libs, res, 'سعودي', opt), yw = await load(y.data); is('نص يبدأ بيساوي يبقى نصاً', [yw.worksheets[0].getCell('C4').value.slice(0, 4), yw.worksheets[0].getCell('E4').numFmt.startsWith('#,##0.00 ')], ['=1+1', true]);

  is('حوالة معلقة في الشهر نفسه لا تفسد المصاريف المجمعة', [m.months.length, m.months[0].items.length, m.open[0].map(x => x.doc)], [1, 6, ['JVA104']]);

  /* مع معادلات: النتيجة نفسها */
  const g = await S.make(libs, res, 'يمني', Object.assign({}, opt, { formulas: true })), gw = await load(g.data); let n = 0, same = true;
  w.worksheets.forEach((s, i) => s.eachRow((r, k) => r.eachCell((c, j) => { const x = gw.worksheets[i].getRow(k).getCell(j).value; if (x && x.formula) { n++; if (Math.abs((x.result || 0) - c.value) > 1e-9) same = false; } }))); is('المعادلات تعطي النتيجة نفسها', [n > 20, same], [true, true]);

  /* الفاحص يكشف الخطأ: نفسد الملف عمداً */
  const spoil = async (src, fn) => { const x = await load(src.data); fn(x.worksheets); return S.verify(XLSX, new Uint8Array(await x.xlsx.writeBuffer()), src.model); };
  is('إعادة الكتابة دون إفساد سليمة', await spoil(f, () => {}), []); is('ملف المعادلات دون إفساد سليم', await spoil(g, () => {}), []);
  has('مبلغ متغيّر', await spoil(f, s => { s[0].getCell('E4').value = 45001; }), /الصف 4 لا يطابق/); has('صافٍ فارغ', await spoil(f, s => { s[1].getCell('G5').value = null; }), /الصافي فارغ/);
  has('15: فرق مكتوب صفراً', await spoil(f, s => { s[1].getCell('G' + (p + 2)).value = 0; }), /فروق المبالغ لا يساوي/); has('فرق فارغ', await spoil(f, s => { s[1].getCell('G' + (p + 2)).value = null; }), /خلية فارغة في عمود الفرق/);
  has('15: معادلة خاطئة', await spoil(g, s => { const c = s[1].getCell('G' + (p + 2)); c.value = { formula: 'ROUND(E' + (p + 2) + '-F' + (p + 2) + ',3)', result: c.value.result }; }), /المعادلة في G/); has('خطأ إكسل', await spoil(f, s => { s[1].getCell('D' + (find(s[1], /^قيود معكوسة/))).value = { error: '#REF!' }; }), /خطأ في الخلية/);
  has('16: تجميد خاطئ', await spoil(f, s => { s[1].views = [{ rightToLeft: true, state: 'frozen', xSplit: 0, ySplit: 2720, topLeftCell: 'A2721' }]; }), /التجميد/); has('لون خاطئ', await spoil(f, s => { s[0].getCell('E8').fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFC6EFCE' } }; }), /لون الصف 8/);
  has('ملخص خاطئ', await spoil(f, s => { s[1].getCell('D' + find(s[1], /^حركات لم تقيد في الطرف/)).value = 0; }), /الملخص غير صحيح/); has('تفصيل شهر ناقص', await spoil(f, s => { s[2].getCell('C17').value = 1; }), /المصاريف المجمعة|خلاصة شهر/); has('تاريخ خاطئ', await spoil(f, s => { s[0].getCell('A4').value = new Date(0); }), /التاريخ في الصف 4/);
  const ghost = A.concat(rows(0, [['X', 1, 5, 'سطر ناقص']])); let stop = ''; try { await S.make(libs, res, 'يمني', Object.assign({}, opt, { raw: [ghost, B] })); } catch (x) { stop = x.message; } is('حركة ناقصة تمنع التصدير', /لم تجتز الفحص/.test(stop), true);

  /* الطرفان بالعكس: المجمع في الأولى */
  const turn = L => L.map(r => Object.assign({}, r, { side: 1 - r.side, link: undefined })), B2 = turn(B), A2 = turn(A), r2 = Inter.match(B2, A2), f2 = await S.make(libs, r2, 'يمني', { co: [co[1], co[0]], C, raw: [B2, A2] }); is('الطرفان بالعكس', [f2.model.gap, f2.model.open.map(x => x.length), f2.model.months.map(x => [x.side, x.a, x.b])], [83450000, [1, 1], [[0, -18500000, -18500000]]]);

  /* ملف مضغوط */
  const all = await S.makeAll(libs, res, opt), z = S.zip(all), u = XLSX.CFB.read(z, { type: 'array' }); is('كل العملات', all.length, 3); is('المضغوط', u.FileIndex.filter(x => /\.xlsx$/.test(x.name)).map(x => x.content.length).sort(), all.map(x => x.data.length).sort()); is('اسم المضغوط', /^مطابقة النخيل مع المرجان \d\d\.\d\d\.\d{4}\.zip$/.test(S.zipName(['النخيل', 'المرجان'], C)), true);
  console.log('نجح ' + ok + '، فشل ' + bad); process.exitCode = bad ? 1 : 0;
})().catch(e => { console.log('توقف الاختبار: ' + String(e.why || e.stack || e).slice(-600)); process.exitCode = 1; });
