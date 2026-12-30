/* كشف المطابقة بشكل ملف المحاسب: سجلات كل طرف متتالية كما صدرت من نتسويت، وعمود رصيد بمعادلات،
   ولون على المبلغ يبين حاله، وسطر «تمت المطابقة الى هنا»، ثم الأرصدة والفارق. منطق خالص بلا واجهة */
(function (root) {
'use strict';
const FILL = { ok: 'FFC6EFCE', diff: 'FFFFEB9C', red: 'FFFFC7CE', rev: 'FFD9D9D9', check: 'FFFCD5B4', bal: 'FFBDD7EE' };
const LEGEND = [['ok', 'مطابق (موجود في الطرفين)'], ['check', 'ربط محتمل غير مؤكد: تأكد منه'], ['bal', 'مغلق بالرصيد: مجموعها صفر، لكن لم يُربط كل سطر بمقابله'], ['diff', 'موجود في الطرفين لكن فيه فرق مبلغ'], ['red', 'لم يقيد في الطرف الآخر'], ['rev', 'قيد وعكسه داخل نفس الدفاتر']];
const R = typeof module !== 'undefined' && module.exports ? require('./inter-read.js') : root.InterRead;
const FMT = '#,##0.00#;-#,##0.00#', date = n => new Date(n * 864e5);
const paint = (c, k) => { c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: FILL[k] } }; };
const sheetName = s => s.replace(/[\\\/?*\[\]:']/g, ' ').slice(0, 31).trim();

/* sides: [{ name, parts: [{ head, opening }], rows }] و status(side, row) يرجع ok أو diff أو red أو rev */
async function make(ExcelJS, { sides, status, to }) {
  if (new Set(sides[0].rows.concat(sides[1].rows).map(r => r.cur)).size > 1) throw new Error('هذا الشكل لكشف بعملة واحدة. صدّر بالشكل المعتاد');
  const W = new ExcelJS.Workbook(), names = [sheetName('جاري ' + sides[1].name), sheetName('جاري ' + sides[0].name)];
  if (names[0] === names[1]) { names[0] = sheetName('1 ' + names[0]); names[1] = sheetName('2 ' + names[1]); }
  const balances = [], lists = { red: [[], []], diff: [], late: [] };
  const done = sides.map((side, s) => {
    const ws = W.addWorksheet(names[s], { views: [{ rightToLeft: true }] });
    [13, 15, 22, 60, 14, 14, 16, 48].forEach((w, i) => { ws.getColumn(i + 1).width = w; });
    ws.properties.defaultRowHeight = 13.5;
    const put = (r, c, v, style) => { const cell = ws.getCell(r, c); cell.value = v; cell.font = Object.assign({ name: 'Arial', size: 8 }, style); return cell; };
    let n = 1;
    side.parts.forEach((part, p) => {
      const all = side.rows.filter(r => (r.part || 0) === p && r.type !== 'opening'), rows = all.filter(r => r.date <= to).sort((a, b) => a.date - b.date || a.line - b.line);
      all.filter(r => r.date > to).forEach(r => lists.late.push([s, r]));
      (part.head || []).forEach(t => put(n++, 1, t, { bold: true, size: 9 }));
      n += 2;
      [['Date', 'Number', 'Payee', '', 'Increase', 'Decrease', 'Balance'], ['', 'Type', 'Account', 'Memo', '', '', '']].forEach(h => { h.forEach((t, i) => { const c = put(n, i + 1, t, { bold: true, size: 7 }); c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFD0D0D0' } }; }); n++; });
      const open = (part.opening || {})[side.cur] || 0; let run = open, prev = null, last = null;
      rows.forEach(r => {
        put(n, 1, date(r.date)).numFmt = 'dd/mm/yyyy'; put(n, 2, r.doc); put(n, 3, r.name || '');
        const k = status(s, r), inc = r.net > 0, cell = put(n, inc ? 5 : 6, Math.abs(r.net) / 1000); cell.numFmt = FMT; paint(cell, k);
        run += r.net;
        const g = put(n, 7, { formula: (prev ? 'G' + prev : String(open / 1000)) + '+E' + n + '-F' + n, result: run / 1000 }); g.numFmt = FMT;
        put(n + 1, 2, r.type || ''); put(n + 1, 3, r.contra || ''); put(n + 1, 4, r.memo).alignment = { wrapText: false };
        if (k === 'red') lists.red[s].push(r); if (k === 'diff') lists.diff.push([s, r]);
        prev = n; last = n + 1; n += 2;
      });
      balances.push({ s, p, title: side.name + (side.parts.length > 1 ? ' - ' + (part.title || 'حساب ' + (p + 1)) : ''), ref: prev ? "'" + names[s] + "'!G" + prev : null, value: run / 1000, last });
      n += 4;
    });
    return { ws, put, end: n };
  });
  const gap = Math.round(balances.reduce((t, b) => t + b.value, 0) * 1000) / 1000, said = gap ? 'الفارق ' + gap.toLocaleString('en-US', { minimumFractionDigits: 2 }) : 'لا يوجد فارق';
  balances.forEach(b => { if (b.last) done[b.s].put(b.last, 8, 'تمت المطابقة الى هنا بتاريخ ' + R.fmtDay(to) + ' - ' + said, { color: { argb: 'FFC00000' }, bold: true }); });
  const { ws, put } = done[0]; let n = done[0].end;
  const head = t => { put(n++, 1, t, { bold: true, size: 10 }); };
  head('المطابقة بين ' + sides[0].name + ' و' + sides[1].name + ' الى تاريخ ' + R.fmtDay(to)); n++;
  head('دليل الألوان'); LEGEND.forEach(([k, t]) => { paint(put(n, 2, ' '), k); put(n++, 3, t); }); n++;
  head('أولاً: الأرصدة'); const first = n;
  balances.forEach(b => { put(n, 4, 'رصيد ' + b.title); put(n++, 5, b.ref ? { formula: b.ref, result: b.value } : b.value).numFmt = FMT; });
  put(n, 4, 'الفارق الإجمالي', { bold: true }); put(n, 5, { formula: 'ROUND(SUM(E' + first + ':E' + (n - 1) + '),3)', result: gap }, { bold: true }).numFmt = FMT; n += 2;
  const items = (title, L) => { head(title); if (!L.length) { put(n++, 4, 'لا يوجد'); } else L.forEach(r => { put(n, 1, date(r.date)).numFmt = 'dd/mm/yyyy'; put(n, 2, r.doc); put(n, 4, r.memo); put(n++, 5, r.net / 1000).numFmt = FMT; }); n++; };
  items('ثانياً: حركات قيدتها ' + sides[1].name + ' ولم تقيد في ' + sides[0].name, lists.red[1]);
  items('ثالثاً: حركات قيدتها ' + sides[0].name + ' ولم تقيد في ' + sides[1].name, lists.red[0]);
  items('رابعاً: حركات فيها فرق مبلغ', lists.diff.map(x => x[1]));
  lists.late.forEach(([s, r]) => put(n++, 1, 'حركة خارج تاريخ المطابقة: ' + r.doc + ' بتاريخ ' + R.fmtDay(r.date) + ' بمبلغ ' + Math.abs(r.net / 1000) + ' (في دفاتر ' + sides[s].name + ')'));
  return { gap, data: await W.xlsx.writeBuffer(), name: 'مطابقة ' + sheetName(sides[0].name) + ' مع ' + sheetName(sides[1].name) + ' الى ' + R.iso(to) + '.xlsx' };
}
const api = { make };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.InterClassic = api;
})(typeof self !== 'undefined' ? self : this);
