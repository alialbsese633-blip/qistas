/* التصدير المبسط: يفهمه من لا يعرف المحاسبة. ورقة خلاصة، ثم ورقة لكل عملة: ماذا حصل وماذا نعمل.
   يأخذ أرقامه من InterSheet.model نفسه، حتى لا يختلف عن التقرير المفصل */
(function (root) {
'use strict';
const FILL = { red: 'FFFFC7CE', diff: 'FFFFEB9C', pool: 'FFBDD7EE', good: 'FFC6EFCE', head: 'FF1D3B69' };
const v = x => x / 1000, p2 = n => String(n).padStart(2, '0');
const parts = d => { const x = new Date(d * 864e5); return [x.getUTCDate(), x.getUTCMonth() + 1, x.getUTCFullYear()]; };
const clean = s => String(s || '').replace(/[\\/:*?"<>|[\]\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
const say = n => v(Math.abs(n)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 });

/* تشخيص المحاسب للمعلق: تلميحات للفحص فقط، لا تربط شيئاً ولا تغيّر الفارق */
const words = t => new Set(String(t || '').match(/[\u0621-\u064A]{3,}/g) || []);
const alike = (a, b) => { const x = words(a), y = words(b); let n = 0; x.forEach(w => { if (y.has(w)) n++; }); return n / Math.max(1, x.size, y.size); };
const digits = n => String(Math.abs(n)).split('').sort().join('');
function hints(m, s, x, all, to) {
  const out = [], other = 1 - s, mine = (m.books || [[], []]), loose = m.open[other];
  const twin = mine[s].find(r => r !== x.r && r.link && r.net === x.net && Math.abs(r.date - x.date) <= 10 && alike(r.memo, x.memo) >= 0.7);
  if (twin) out.push('قد يكون مقيداً مرتين: يشبه القيد ' + twin.doc);
  const same = loose.find(y => y.net === x.net && Math.abs(y.date - x.date) <= 31);
  if (same) out.push('عند ' + m.S[other] + ' قيد بنفس المبلغ ونفس الاتجاه (' + same.doc + '): ربما أحدهما معكوس');
  const swap = loose.find(y => y.net !== -x.net && Math.sign(y.net) !== Math.sign(x.net) && digits(y.net) === digits(x.net) && Math.abs(y.date - x.date) <= 31);
  if (swap) out.push('قد يكون خطأ قلب أرقام: ' + say(x.net) + ' و' + say(swap.net) + ' (' + swap.doc + ')');
  (all || []).filter(o => o !== m && o.cur !== m.cur).forEach(o => { const y = o.open[other].find(q => q.net === -x.net && Math.abs(q.date - x.date) <= 7); if (y) out.push('نفس المبلغ معلق بعملة ' + o.cur + ' (' + y.doc + '): ربما العملة غلط'); });
  if (to && to - x.date <= 5) out.push('في آخر أيام المطابقة: ربما لم يُسجَّل بعد');
  else if (to && to - x.date > 60) out.push('معلق من ' + (to - x.date) + ' يوماً');
  return out.join('، ');
}

/* كل ما يصنع الفرق في عملة واحدة، بجمل بسيطة. مجموع effect يساوي الفارق */
function items(m, all, to) {
  const S = m.S, out = [];
  [0, 1].forEach(s => m.open[s].forEach(x => out.push({ kind: 'red', date: x.date, what: S[s] + ' كتبتها، و' + S[1 - s] + ' ما كتبتها', todo: S[1 - s] + ' تكتبها (تجعل جاري ' + S[s] + (x.net > 0 ? ' دائناً' : ' مديناً') + ')، وإذا كانت خطأ ' + S[s] + ' تلغيها', hint: hints(m, s, x, all, to), amount: Math.abs(x.net), effect: x.net, memo: x.memo, doc: x.doc })));
  m.diffs.forEach(x => {
    const both = x.na !== null && x.nb !== null, s = x.na !== null ? 0 : 1;
    out.push({ kind: 'diff', date: x.date, what: both ? 'المبلغ مختلف: ' + S[0] + ' كتبت ' + say(x.na) + '، و' + S[1] + ' كتبت ' + say(x.nb) : 'قيد تسوية عند ' + S[s] + ' لا يقابله شيء', todo: both ? 'اتفقوا على المبلغ الصحيح، ثم يُعدَّل الخطأ' : 'تأكدوا من سبب القيد', amount: Math.abs(x.sum), effect: x.sum, memo: x.memo, doc: (x.na !== null ? x.a : '') + (both ? ' / ' : '') + (x.nb !== null ? x.b : '') });
  });
  m.months.filter(x => !x.same && x.sum).forEach(x => out.push({ kind: 'pool', date: null, what: 'مصاريف شهر ' + x.name + ' مجموعها مختلف: عند ' + S[0] + ' ' + say(x.a) + '، وعند ' + S[1] + ' ' + say(x.b), todo: 'راجعوا مصاريف هذا الشهر (تفصيلها في التقرير المفصل)', amount: Math.abs(x.sum), effect: x.sum, memo: '', doc: '' }));
  const rest = m.gap - out.reduce((q, x) => q + x.effect, 0);
  if (rest) out.push({ kind: 'diff', date: null, what: 'كسور صغيرة متراكمة', todo: 'لا شيء', amount: Math.abs(rest), effect: rest, memo: '', doc: '' });
  return out;
}

/* opt: { models: [InterSheet.model لكل عملة], to } */
async function make(ExcelJS, opt) {
  const M = opt.models, S = M[0].S, W = new ExcelJS.Workbook(), d = parts(opt.to), date = d.join('/');
  const edge = { style: 'thin', color: { argb: 'FF999999' } }, BOX = { left: edge, right: edge, top: edge, bottom: edge };
  const put = (s, ref, value, o) => { const c = s.getCell(ref); o = o || {}; if (value !== null && value !== '' && value !== undefined) c.value = value; c.font = { name: 'Arial', size: o.size || 12, bold: !!o.bold }; if (o.fill === FILL.head) c.font.color = { argb: 'FFFFFFFF' }; if (o.fill) c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: o.fill } }; if (o.fmt) c.numFmt = o.fmt; c.alignment = { vertical: 'middle', wrapText: !!o.wrap, horizontal: o.center ? 'center' : 'right', readingOrder: 'rtl' }; if (o.box) c.border = BOX; return c; };
  const sheet = (name, widths) => { const s = W.addWorksheet(name, { views: [{ rightToLeft: true }] }); widths.forEach((w, i) => { s.getColumn(i + 1).width = w; }); s.pageSetup = { paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 }; return s; };
  const NUM = '#,##0.00#', SIGNED = '#,##0.00#;[Red]-#,##0.00#;0';
  const front = sheet('الخلاصة', [22, 20, 34, 30]);
  front.mergeCells('A1:D1'); put(front, 'A1', 'مطابقة ' + S[0] + ' مع ' + S[1] + ' حتى ' + date, { size: 16, bold: true, center: true }); front.getRow(1).height = 26;
  ['العملة', 'الفرق بينكم', 'النتيجة', 'كم شيء يحتاج عمل؟'].forEach((t, i) => put(front, 'ABCD'[i] + 3, t, { bold: true, fill: FILL.head, box: true, center: true }));

  M.forEach((m, k) => {
    const L = items(m, M, opt.to), name = clean(m.cur).slice(0, 31), s = sheet(name, [6, 13, 52, 46, 16, 16, 55, 26, 46]), good = !m.gap;
    const verdict = good ? (L.length ? '✅ الرصيد متطابق، وفيه أشياء تُرتَّب' : '✅ متطابقين تماماً') : '❌ فيه فرق ' + say(m.gap) + ' ' + m.cur;
    s.mergeCells('A1:I1'); put(s, 'A1', m.cur + ': ' + verdict, { size: 15, bold: true, fill: good ? FILL.good : FILL.red }); s.getRow(1).height = 24;
    let n = 3, total = null;
    if (!L.length) { put(s, 'C3', 'لا يوجد شيء تعمله 👍', { size: 14 }); }
    else {
      ['#', 'التاريخ', 'ماذا حصل؟', 'ماذا نعمل؟', 'المبلغ', 'يغيّر الفرق بـ', 'البيان', 'رقم القيد', 'ملاحظة المحاسب'].forEach((t, i) => put(s, 'ABCDEFGHI'[i] + n, t, { bold: true, fill: FILL.head, box: true, center: true })); n++;
      const first = n;
      L.forEach((x, i) => {
        [i + 1, x.date === null ? '' : new Date(x.date * 864e5), x.what, x.todo, v(x.amount), v(x.effect), x.memo, x.doc, x.hint || ''].forEach((t, j) => put(s, 'ABCDEFGHI'[j] + n, t, { box: true, wrap: true, fill: j < 4 ? FILL[x.kind] : '', fmt: j === 1 ? 'dd/mm/yyyy' : j === 4 ? NUM : j === 5 ? SIGNED : '' })); n++;
      });
      s.mergeCells('A' + n + ':E' + n); put(s, 'A' + n, 'المجموع (يساوي الفرق)', { bold: true, box: true }); put(s, 'F' + n, { formula: 'ROUND(SUM(F' + first + ':F' + (n - 1) + '),3)', result: v(m.gap) }, { bold: true, box: true, fmt: SIGNED }); total = 'F' + n;
    }
    const check = m.notes.filter(x => x.first);
    if (check.length) {
      n += 2; put(s, 'C' + n, 'تأكد من هذه (ربطناها ولسنا متأكدين 100%)', { bold: true }); n++;
      check.forEach(x => { [['B', new Date(x.date * 864e5), 'dd/mm/yyyy'], ['C', x.r && x.r.link && x.r.link.type === 'diff' ? 'المبلغين فيهم فرق، تأكدوا أنهم لنفس العملية' : 'تأكدوا أن هذا القيد ومقابله لنفس العملية', ''], ['E', v(Math.abs(x.net)), NUM], ['G', x.memo, ''], ['H', x.doc, '']].forEach(([c, t, fmt]) => put(s, c + n, t, { box: true, wrap: true, fmt })); n++; });
    }
    const shut = (m.books || []).flatMap((B, side) => B.filter(r => r.link && r.link.kind === 'balance').map(r => ({ r, side })));
    if (shut.length) {
      n += 2; put(s, 'C' + n, 'أُغلقت بالمجموع (' + shut.length + '): مجموعها صفر، لكن لم نربط كل سطر بمقابله', { bold: true, fill: FILL.pool }); n++;
      shut.forEach(({ r, side }) => { [['B', new Date(r.date * 864e5), 'dd/mm/yyyy'], ['C', 'عند ' + m.S[side], ''], ['E', v(r.net), SIGNED], ['G', r.memo, ''], ['H', r.doc, '']].forEach(([c, t, fmt]) => put(s, c + n, t, { box: true, wrap: true, fmt })); n++; });
    }
    const row = 4 + k;
    put(front, 'A' + row, m.cur, { bold: true, box: true, center: true });
    put(front, 'B' + row, total ? { formula: "'" + name.replace(/'/g, "''") + "'!" + total, result: v(m.gap) } : 0, { box: true, center: true, fmt: SIGNED });
    put(front, 'C' + row, verdict, { box: true, center: true, fill: good ? FILL.good : FILL.red });
    put(front, 'D' + row, L.length, { box: true, center: true });
  });
  let n = 5 + M.length;
  put(front, 'A' + n++, 'كيف أقرأ الملف؟', { bold: true });
  [[FILL.red, 'واحد كتبها والثاني ما كتبها'], [FILL.diff, 'الاثنين كتبوها لكن المبلغ مختلف'], [FILL.pool, 'مصاريف شهر كامل مجموعها مختلف']].forEach(([fill, t]) => { put(front, 'A' + n, ' ', { fill, box: true }); front.mergeCells('B' + n + ':D' + n); put(front, 'B' + n, t); n++; });
  put(front, 'A' + (n + 1), 'افتح ورقة كل عملة من تحت لترى التفاصيل.');
  return { name: clean('مطابقة مبسطة ' + S[0] + ' مع ' + S[1] + ' ' + p2(d[0]) + '.' + p2(d[1]) + '.' + d[2]) + '.xlsx', data: await W.xlsx.writeBuffer() };
}

const api = { make, items, hints };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.InterSimple = api;
})(typeof self !== 'undefined' ? self : this);
