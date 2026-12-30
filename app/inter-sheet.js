/* تصدير مطابقة الجواري إلى إكسل: ملف لكل عملة، بنفس شكل الملف المرجعي.
   الترتيب: model يحسب كل ما سيُكتب، build يرسمه، verify يعيد قراءة الملف الناتج ويقارنه بالحركات الأصلية.
   لا يخرج أي ملف من export قبل أن ينجح verify */
(function (root) {
'use strict';
const FILL = { ok: 'FFC6EFCE', diff: 'FFFFEB9C', red: 'FFFFC7CE', rev: 'FFD9D9D9', pool: 'FFBDD7EE' };
const HEAD = 'FFEDEDED', LINE = 'FF999999', YELLOW = 'FFFFFF00', BLUE = 'FFB8CCE4', MONTH = 'FF92D050', TITLE = 'FFD9E1F2', WHY = 'FFC4D79B', RED = 'FFC00000';
const MONTHS = ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر'];
const FULL = { يمني: 'ريال يمني', سعودي: 'ريال سعودي', عماني: 'ريال عماني' };
const total = L => L.reduce((s, r) => s + r.net, 0), uniq = L => Array.from(new Set(L)), v = x => x / 1000;
const parts = d => { const x = new Date(d * 864e5); return [x.getUTCDate(), x.getUTCMonth() + 1, x.getUTCFullYear()]; }, dm = d => parts(d).join('/');
const p2 = n => String(n).padStart(2, '0'), clean = s => String(s || '').replace(/[\\/:*?"<>|[\]\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim();
const byDate = (x, y) => x.date - y.date || x.line - y.line;

/* ---------- ما سيُكتب، محسوباً قبل الرسم ---------- */
/* opt: { co: [{ name, short }, { name, short }], C: تاريخ المطابقة, from, user, formulas, raw: [أ, ب], done: ربط أو حركة وافق عليها المستخدم } */
function model(res, cur, opt) {
  const S = opt.co.map(c => c.short || c.name), done = opt.done || (x => !!x.done), of = r => r.cur === cur, books = [res.a, res.b].map(L => L.filter(of).sort((x, y) => x.line - y.line)), links = res.links.filter(g => of(g.rows[0]) && !g.old), marks = opt.marks || [];
  /* رقم صف كل حركة: بعد كل مطابقة سابقة سطر أحمر */
  const at = books.map(L => { let n = 4, p = 0; const rows = [], bars = []; const upto = k => { for (; p < k; p++) bars.push([n++, marks[p]]); }; L.forEach(r => { upto((r.old || marks.length + 1) - 1); rows.push(n++); }); upto(marks.length); return { rows, bars, end: n }; });
  const code = r => (r.link ? r.link.type : 'red'), docs = L => uniq(L.map(r => r.doc || 'بدون رقم')).join(' + '), side = (g, s) => g.rows.filter(r => r.side === s);
  const other = r => {
    const g = r.link; if (!g) return ''; if (g.kind === 'balance') return 'مغلق بالرصيد، ليس سطراً بسطر'; if (g.kind === 'zero') return 'مبلغها صفر'; if (g.kind === 'tiny') return 'كسور';
    if (g.kind === 'settle') return 'تسوية فروقات ' + MONTHS[parts(r.date)[1] - 1];
    const o = g.type === 'rev' ? g.rows.filter(x => x !== r) : side(g, 1 - r.side); if (g.kind === 'pool' && o.length > 1) return 'مصاريف مجمعة شهر ' + g.month.split('/')[0]; return docs(o);
  };
  const line = r => ({ date: r.date, doc: r.doc, memo: r.memo, net: r.net, r });
  const open = [0, 1].map(s => books[s].filter(r => !r.link).sort(byDate).map(r => Object.assign(line(r), { why: 'لم تقيد في ' + S[1 - s] + (r.checked && r.checked.doubt && !done(r) ? ' (يحتاج مراجعة)' : '') })));

  /* المصاريف المجمعة شهراً شهراً. الفرق دائماً = دفاتر أ + دفاتر ب، ليساوي سطره في الملخص */
  const pools = links.filter(g => g.kind === 'pool'), months = uniq(pools.map(g => g.month)).map(name => {
    const G = pools.filter(g => g.month === name), few = g => (side(g, 0).length <= side(g, 1).length ? 0 : 1), P = few(G[0]), pick = s => [].concat(...G.map(g => side(g, s))).sort(byDate), sum = total([].concat(...G.map(g => g.rows)));
    const covers = [].concat(...G.map(g => g.covers || [])), detail = G.every(g => g.detail), a = total(pick(0)), b = -total(pick(1));
    return { name, side: P, lump: pick(P), items: pick(1 - P), a, b, sum, covers, same: G.every(g => g.type === 'ok'), text: G.some(g => g.type === 'pool') ? (covers.length ? 'الفرق يساوي مجموع ' + covers.length + ' من فروق المبالغ في الشهر نفسه (مفصلة في "رابعاً" تحت دفاتر ' + S[1] + ')' : 'فيه فرق يحتاج مراجعة') : detail ? 'مطابق بالتفصيل' : 'مطابق بالإجمالي' };
  }).sort((x, y) => { const k = m => { const [a, b] = m.name.split('/'); return b * 12 + +a; }; return k(x) - k(y); });
  const covered = new Set([].concat(...months.map(m => m.covers)));

  const diffs = links.filter(g => g.type === 'diff').map(g => { const A = side(g, 0), B = side(g, 1), f = A[0] || B[0], none = 'قيد تسوية'; return { date: f.date, a: A.length ? docs(A) : none, b: B.length ? docs(B) : none, memo: f.memo, na: A.length ? total(A) : null, nb: B.length ? total(B) : null, sum: total(g.rows), big: !!g.note && g.kind !== 'settle', why: covered.has(g), g }; }).sort((x, y) => x.date - y.date || (x.a < y.a ? -1 : 1));

  /* ما يحتاج نظرة قبل الاعتماد: ربط دليله ضعيف، أو فرق كبير، أو معلّق فيه شك */
  const notes = []; links.filter(g => g.kind !== 'pool' && !done(g) && (g.conf === 'maybe' || (g.type === 'diff' && g.note))).forEach(g => g.rows.forEach((r, i) => notes.push(Object.assign(line(r), { first: !i, why: [g.type === 'diff' ? 'فرق مبلغ' : 'مربوط بدليل ضعيف', g.note || g.why].join('، ') }))));
  books.forEach(L => L.filter(r => !r.link && r.checked && r.checked.doubt && !done(r)).forEach(r => notes.push(Object.assign(line(r), { first: true, why: r.checked.text.filter(t => !/^(ليست|لم تُعكس|رقم مرجعها غير|المبلغ غير)|بدليل أقوى$/.test(t)).join('، ') }))));

  /* ملاحظات كتبها المستخدم بنفسه */
  links.filter(g => g.say).forEach(g => g.rows.slice(0, 6).forEach((r, i) => notes.push(Object.assign(line(r), { first: !i, why: g.say })))); books.forEach(L => L.filter(r => !r.link && r.say).forEach(r => notes.push(Object.assign(line(r), { first: true, why: r.say }))));

  const all = books[0].concat(books[1]), sum = t => total(all.filter(r => code(r) === t)), hasPool = all.some(r => code(r) === 'pool');
  const lines = [['red', 'حركات لم تقيد في الطرف الاخر'], ['diff', 'فروقات مبالغ']].concat(months.length ? [['pool', 'فرق المصاريف المجمعة']] : [], [['rev', 'قيود معكوسة'], ['ok', 'مطابق (كسور)']]).map(([k, text]) => ({ k, text, sum: sum(k) }));
  const raw = (opt.raw || [books[0], books[1]]).map(L => L.filter(of)), from = opt.from == null ? Math.min(...res.a.concat(res.b).map(r => r.date)) : opt.from;
  return { cur, co: opt.co, S, C: opt.C, from, at, user: opt.user || '', formulas: !!opt.formulas, books, code, other, open, months, diffs, notes, lines, gap: total(all), hasPool, raw: raw.map(L => ({ n: L.length, dr: L.reduce((s, r) => s + r.dr, 0), cr: L.reduce((s, r) => s + r.cr, 0) })), three: all.some(r => r.dr % 10 || r.cr % 10), names: S.map(s => clean('دفاتر ' + s).slice(0, 31)) };
}
function name(m) { const d = parts(m.C); return clean('مطابقة ' + m.S[0] + ' مع ' + m.S[1] + ' - ' + (/^ال/.test(m.cur) ? '' : 'ال') + m.cur + ' ' + p2(d[0]) + '.' + p2(d[1]) + '.' + d[2]) + '.xlsx'; }

/* ---------- الرسم ---------- */
function build(ExcelJS, m) {
  const W = new ExcelJS.Workbook(); W.creator = m.user; W.lastModifiedBy = m.user; W.created = W.modified = new Date(); W.calcProperties.fullCalcOnLoad = m.formulas;
  const nf = m.three ? '#,##0.000' : '#,##0.00', NUM = nf + ' ;[Red](' + nf + ')', FLAT = nf + ' ;(' + nf + ')', DAY = 'dd/mm/yyyy', date = d => new Date(d * 864e5);
  const edge = c => { const e = c ? { style: 'thin', color: { argb: c } } : { style: 'thin' }; return { left: e, right: e, top: e, bottom: e }; }, BOX = edge(LINE), DARK = edge(), fonts = {};
  const font = (size, bold, color) => fonts[size + bold + color] || (fonts[size + bold + color] = Object.assign({ name: 'Arial', size }, bold ? { bold } : {}, color ? { color: { argb: color } } : {})), solid = c => ({ type: 'pattern', pattern: 'solid', fgColor: { argb: c } });
  const put = (s, ref, value, o) => { const c = s.getCell(ref); o = o || {}; if (value !== null && value !== undefined && value !== '') c.value = value; c.font = font(o.size || 11, !!o.bold, o.color || ''); if (o.fill) c.fill = solid(o.fill); if (o.fmt) c.numFmt = o.fmt; if (o.al) c.alignment = o.al; if (o.box) c.border = o.box; return c; };
  const calc = (formula, value) => (m.formulas ? { formula, result: value } : value), q = n => "'" + n.replace(/'/g, "''") + "'!";
  const page = (s, row) => { s.pageSetup = Object.assign({ paperSize: 9, orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0, margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.5, header: 0.3, footer: 0.3 } }, row ? { printTitlesRow: row } : {}); };
  const span = m.at.map(x => [4, Math.max(4, x.end - 1)]);

  const book = i => {
    const s = W.addWorksheet(m.names[i], { properties: { defaultRowHeight: 13.8 }, views: [{ rightToLeft: true, state: 'frozen', xSplit: 0, ySplit: 3, topLeftCell: 'A4', activeCell: 'A4' }] }), L = m.books[i];
    [12, 16, 70, i ? 12 : 8, 17, 17, 17, 26, 10].forEach((w, j) => { s.getColumn(j + 1).width = w; }); s.getColumn(9).hidden = true; page(s, '3:3');
    put(s, 'A1', m.co[i].name + ' - جاري ' + m.co[1 - i].name + ' - ' + m.cur, { size: 14, bold: true }); s.getRow(1).height = 17.4; put(s, 'A2', 'من ' + dm(m.from) + ' الى ' + dm(m.C));
    ['التاريخ', 'رقم القيد', 'البيان', 'العملة', 'مدين', 'دائن', 'الصافي', 'رقم القيد المقابل', 'كود'].forEach((t, j) => put(s, 'ABCDEFGHI'[j] + 3, t, { bold: true, fill: HEAD, box: BOX }));
    L.forEach((r, k) => {
      const n = m.at[i].rows[k], c = m.code(r), f = r.old ? '' : FILL[c], o = m.other(r), none = !r.dr && !r.cr; put(s, 'A' + n, date(r.date), { fmt: DAY, box: BOX }); [['B', r.doc], ['C', r.memo], ['D', r.cur]].forEach(([x, t]) => put(s, x + n, t, { box: BOX }));
      put(s, 'E' + n, r.dr || none ? v(r.dr) : null, { fmt: NUM, box: BOX, fill: r.dr || none ? f : '' }); put(s, 'F' + n, r.cr ? v(r.cr) : null, { fmt: NUM, box: BOX, fill: r.cr ? f : '' }); put(s, 'G' + n, calc('ROUND(E' + n + '-F' + n + ',3)', v(r.net)), { fmt: NUM, box: BOX });
      const long = o.length > 24; put(s, 'H' + n, o, { box: BOX, al: long ? { vertical: 'top', wrapText: true } : null }); if (long) s.getRow(n).height = 14.4 * wrap(o, 28); put(s, 'I' + n, c, { box: BOX });
    });
    m.at[i].bars.forEach(([n, x]) => put(s, 'A' + n, 'تمت المطابقة الى هنا بتاريخ ' + dm(x.cut) + '، والفارق وقتها ' + (v((x.cur[m.cur] || { gap: 0 }).gap)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 }), { bold: true, color: RED }));
    s.autoFilter = 'A3:I' + (m.at[i].end - 1); put(s, 'A' + m.at[i].end, 'تمت المطابقة الى هنا بتاريخ ' + dm(m.C), { bold: true, color: RED }); return s;
  };
  book(0); const s = book(1); let n = m.at[1].end + 3;

  /* تحت دفاتر الشركة الثانية */
  const band = (text, fill) => { s.mergeCells('A' + n + ':H' + n); put(s, 'A' + n, text, { size: 13, bold: true, fill, al: { horizontal: 'center' } }); s.getRow(n).height = 16.8; n++; };
  const row = (vals, o) => {
    const x = o || {}, k = Math.max(wrap(vals[2], 82), wrap(vals[1], 17), wrap(vals[7], x.wide ? 72 : 28)), y = k > 1 ? { vertical: 'middle' } : {}; if (x.wide) vals = vals.slice(0, 5).concat([vals[7]]);
    vals.forEach((t, j) => { const c = 'ABCDEFGH'[j], money = c === 'E' || (!x.wide && 'FG'.includes(c)), doc = c === 'B' || c === 'H' || (x.wide && c === 'F'); put(s, c + n, t, { bold: x.bold, box: BOX, fill: x.fill || (c === 'C' ? x.memo : ''), fmt: t instanceof Date ? DAY : money ? NUM : '', al: c === 'C' ? { vertical: k > 1 ? 'middle' : 'top', wrapText: true } : k > 1 ? Object.assign(doc ? { wrapText: true } : {}, y) : null }); });
    if (x.wide) { s.mergeCells('F' + n + ':H' + n); } if (k > 1) s.getRow(n).height = 14.4 * k; return n++;
  };
  const none = () => { put(s, 'A' + n, 'لا يوجد'); n++; };
  put(s, 'A' + n, 'المطابقة بين ' + m.co[0].name + ' و' + m.co[1].name + ' الى تاريخ ' + dm(m.C), { size: 13, bold: true }); s.getRow(n).height = 16.8; n += 2;
  put(s, 'A' + n++, 'دليل الألوان', { bold: true });
  [['ok', 'مطابق (موجود في الشركتين)'], ['diff', 'موجود في الشركتين لكن فيه فرق مبلغ'], ['red', 'لم تقيد في الشركة الاخرى'], ['rev', 'قيود متقابلة داخل نفس الشركة (مجموعها صفر)']].concat(m.hasPool ? [['pool', 'مصاريف مجمعة (شركة تقيدها اجمالي) والشهر فيه فرق']] : []).forEach(([k, t]) => { put(s, 'B' + n, ' ', { fill: FILL[k], box: BOX }); put(s, 'C' + n++, t); }); n++;
  band('أولاً: الملخص (الصافي: ' + m.names[0] + ' + ' + m.names[1] + '، المفروض = صفر)', BLUE);
  const item = (text, value, bold, fmt) => { s.mergeCells('A' + n + ':C' + n); put(s, 'A' + n, text, { bold, box: DARK, al: { horizontal: 'right' } }); put(s, 'D' + n, value, { bold, box: DARK, fmt, al: { horizontal: 'right', shrinkToFit: true } }); return n++; };
  item('البند', m.cur, true); const part = (i, k) => { const [x, y] = span[i], w = i ? '' : q(m.names[0]); return 'SUMIF(' + w + '$I$' + x + ':$I$' + y + ',"' + k + '",' + w + '$G$' + x + ':$G$' + y + ')'; };
  const top = n; m.lines.forEach(l => item(l.text, calc('ROUND(' + part(0, l.k) + '+' + part(1, l.k) + ',3)', v(l.sum)), false, NUM)); item('الفارق الاجمالي', calc('ROUND(SUM(D' + top + ':D' + (n - 1) + '),3)', v(m.gap)), true, NUM); n++;
  [0, 1].forEach(i => { band((i ? 'ثالثاً' : 'ثانياً') + ': حركات قيدتها ' + m.S[i] + ' ولم تقيد في ' + m.S[1 - i], YELLOW); row(['التاريخ', 'رقم القيد', 'البيان', 'العملة', 'المبلغ', '', '', 'المشكلة'], { bold: true }); m.open[i].forEach(x => row([date(x.date), x.doc, x.memo, m.cur, v(x.net), '', '', x.why])); if (!m.open[i].length) none(); n++; });
  band('رابعاً: حركات فيها فرق مبلغ', YELLOW); row(['التاريخ', 'قيد ' + m.S[0], 'البيان', 'العملة', 'مبلغ ' + m.S[0], 'مبلغ ' + m.S[1], 'الفرق', 'قيد ' + m.S[1]], { bold: true });
  m.diffs.forEach(x => row([date(x.date), x.a, x.memo, m.cur, x.na === null ? null : v(x.na), x.nb === null ? null : v(x.nb), calc('ROUND(E' + n + '+F' + n + ',3)', v(x.sum)), x.b], { fill: x.big ? YELLOW : '', memo: x.why ? WHY : '' })); if (!m.diffs.length) none();
  if (m.notes.length) { n++; band('ملاحظات', YELLOW); row(['التاريخ', 'رقم القيد', 'البيان', 'العملة', 'المبلغ', '', '', 'الملاحظة'], { bold: true, wide: true }); m.notes.forEach(x => row([date(x.date), x.doc, x.memo, m.cur, v(x.net), '', '', x.first ? x.why : ''], { wide: true })); }

  /* المصاريف المجمعة */
  if (m.months.length) {
    const e = W.addWorksheet('مصاريف المجمعة', { properties: { defaultRowHeight: 13.8 }, views: [{ rightToLeft: true }] }), mid = { horizontal: 'center', vertical: 'middle', wrapText: true }, right = { horizontal: 'right', vertical: 'middle', wrapText: true }, one = m.months.every(x => x.side === m.months[0].side), P = m.months[0].side; [14, 24, 24, 22, 70].forEach((w, j) => { e.getColumn(j + 1).width = w; }); page(e);
    e.mergeCells('A1:C1'); put(e, 'A1', 'المصاريف المجمعة - ' + (FULL[m.cur] || m.cur), { size: 13, bold: true, al: { horizontal: 'right' } }); e.getRow(1).height = 16.8;
    e.mergeCells('A2:E2'); put(e, 'A2', one ? m.S[1 - P] + ' تقيد كل مصروف لوحده، و' + m.S[P] + ' تقيد مصاريف الشهر بقيود اجمالية. هنا نقارن المجموعين.' : 'شركة تقيد كل مصروف لوحده، والاخرى تقيد مصاريف الشهر بقيود اجمالية. هنا نقارن المجموعين.', { al: { horizontal: 'center' } });
    put(e, 'A4', 'اولاً: الخلاصة', { size: 13, bold: true }); const kind = i => (one ? (i === P ? ' (مجمع)' : ' (تفصيل)') : '');
    ['الشهر', 'مجموع ' + m.S[0] + kind(0), 'مجموع ' + m.S[1] + kind(1), 'الفرق', 'النتيجة'].forEach((t, j) => put(e, 'ABCDE'[j] + 5, t, { bold: true, fill: TITLE, box: BOX, al: j === 3 ? right : mid }));
    let k = m.months.length + 8;
    m.months.forEach((x, i) => {
      const n0 = i + 6, f = x.same ? MONTH : '', cell = [], bar = (t, size) => { e.mergeCells('A' + k + ':D' + k); put(e, 'A' + k, t, { size, bold: true, fill: f || TITLE, box: DARK, al: mid }); if (size > 11) e.getRow(k).height = 16.8; k++; };
      const table = (t, L, sd) => {
        const sg = sd ? -1 : 1; bar(t, 11); ['التاريخ', 'رقم القيد', 'المبلغ', 'البيان'].forEach((h, j) => put(e, 'ABCD'[j] + k, h, { bold: true, fill: TITLE, al: j === 3 ? right : mid })); e.mergeCells('D' + k + ':E' + k); k++; const a = k;
        L.forEach(r => { put(e, 'A' + k, date(r.date), { fmt: DAY, box: BOX, al: mid }); put(e, 'B' + k, r.doc, { box: BOX, al: mid }); put(e, 'C' + k, v(r.net * sg), { fmt: FLAT, box: BOX, al: mid }); e.mergeCells('D' + k + ':E' + k); put(e, 'D' + k, r.memo, { box: BOX, al: right }); const w = wrap(r.memo, 112); if (w > 1) e.getRow(k).height = 14.4 * w; k++; });
        put(e, 'B' + k, 'المجموع', { bold: true, box: BOX, al: mid }); put(e, 'C' + k, calc('ROUND(SUM(C' + a + ':C' + (k - 1) + '),3)', v(sg * total(L))), { bold: true, fmt: FLAT, box: BOX, al: mid }); cell[sd] = 'C' + k; k += 2;
      };
      bar('شهر ' + x.name, 13); table('قيود ' + m.S[x.side] + ' (المجمعة)', x.lump, x.side); table('تفصيل ' + m.S[1 - x.side], x.items, 1 - x.side); k++;
      [[x.name], [calc(cell[0], v(x.a)), FLAT], [calc(cell[1], v(x.b)), FLAT], [calc('ROUND(B' + n0 + '-C' + n0 + ',3)', v(x.sum)), FLAT, 1], [x.text, '', 1]].forEach(([t, fmt, bold], j) => put(e, 'ABCDE'[j] + n0, t, { fmt, bold: !!bold, fill: f, box: BOX, al: mid }));
    });
  }
  return W;
}
/* عدد الأسطر التي يحتاجها النص. الحرف اللاتيني والرقم أعرض من الحرف العربي، والقيود لا تنقسم في وسطها */
function wrap(text, max) { let n = 1, w = 0; String(text || '').split(/(\s+)/).forEach(t => { const k = t.length + (t.match(/[A-Z0-9]/g) || []).length * 0.15; if (w + k > max && w) { n++; w = 0; if (!t.trim()) return; } w += k; while (w > max) { n++; w -= max; } }); return n; }

/* ---------- إعادة القراءة بعد الكتابة ---------- */
/* يقرأ بمكتبة أخرى غير التي كتبت، ويحسب كل معادلة من جديد بدل الثقة بنتيجتها المحفوظة */
function verify(XLSX, data, m) {
  const bad = [], wb = XLSX.read(data instanceof Uint8Array ? data : new Uint8Array(data), { cellFormula: true, cellStyles: true, bookFiles: true }), near = (x, y) => Math.abs(x - y) < 0.0006, say = t => { if (bad.length < 20) bad.push(t); };
  const want = m.names.concat(m.months.length ? ['مصاريف المجمعة'] : []); if (wb.SheetNames.join('|') !== want.join('|')) { say('أوراق الملف ليست كما يجب: ' + wb.SheetNames.join('، ')); return bad; }
  const at = (s, ref) => wb.Sheets[s][ref], num = (s, ref) => { const c = at(s, ref); return !c || c.v === undefined || c.v === '' ? 0 : c.t === 'n' ? c.v : NaN; }, text = (s, ref) => { const c = at(s, ref); return c && c.v !== undefined ? String(c.v) : ''; };
  const xy = r => { const x = /^\$?([A-Z]+)\$?(\d+)(?::\$?([A-Z]+)\$?(\d+))?$/.exec(r); return { c: x[1], a: +x[2], b: +(x[4] || x[2]) }; }, list = (s, r, f) => { const x = xy(r), o = []; for (let i = x.a; i <= x.b; i++) o.push(f(s, x.c + i)); return o; };
  const solve = (s, f) => { // المعادلات التي نكتبها فقط: ROUND و SUM و SUMIF والجمع والطرح
    const N = [], keep = x => '{' + (N.push(x) - 1) + '}', ref = "(?:'((?:[^']|'')+)'!)?", on = x => (x ? x.replace(/''/g, "'") : s); let t = f.replace(/^=/, ''); const r = /^ROUND\((.*),3\)$/.exec(t); if (r) t = r[1];
    t = t.replace(new RegExp('SUMIF\\(' + ref + '([$A-Z0-9:]+),"(\\w+)",' + ref + '([$A-Z0-9:]+)\\)', 'g'), (_, s1, r1, k, s2, r2) => { const K = list(on(s1), r1, text), V = list(on(s2), r2, num); return keep(V.reduce((q, x, i) => q + (K[i] === k ? x : 0), 0)); }).replace(/SUM\(([A-Z0-9:]+)\)/g, (_, r1) => keep(list(s, r1, num).reduce((q, x) => q + x, 0))).replace(/\b[A-Z]{1,2}\d+\b/g, x => keep(num(s, x)));
    if (!/^\{\d+\}([+-]\{\d+\})*$/.test(t)) return NaN; let q = 0; t.replace(/([+-]?)\{(\d+)\}/g, (_, g, i) => { q += (g === '-' ? -1 : 1) * N[i]; }); return Math.round(q * 1000) / 1000;
  };
  let formulas = 0; wb.SheetNames.forEach(s => Object.keys(wb.Sheets[s]).forEach(ref => { const c = wb.Sheets[s][ref]; if (ref[0] === '!') return; if (c.t === 'e' || (c.t === 's' && /^#+(REF|N\/A|VALUE|NAME|DIV|NUM|NULL)?[!?#/0]*$/.test(c.v) && c.v !== '')) say('خطأ في الخلية ' + ref + ' من ورقة ' + s); if (c.f) { formulas++; if (!near(solve(s, c.f), c.v)) say('المعادلة في ' + ref + ' من ورقة ' + s + ' لا تساوي الرقم المكتوب'); } }));
  if (!m.formulas && formulas) say('في الملف معادلات والمطلوب بدونها'); if (m.formulas && !formulas) say('الملف بلا معادلات والمطلوب معها');

  /* الورقتان: كل سطر كما هو في الكشف الأصلي */
  const net = [0, 0]; m.names.forEach((s, i) => {
    const L = m.books[i], end = m.at[i].end; m.at[i].bars.forEach(([n]) => { if (!/^تمت المطابقة الى هنا.*والفارق وقتها/.test(text(s, 'A' + n))) say('ورقة ' + s + ': سطر المطابقة السابقة ناقص'); }); let dr = 0, cr = 0; if (!/^تمت المطابقة الى هنا/.test(text(s, 'A' + end))) say('ورقة ' + s + ': عدد الصفوف غير صحيح');
    L.forEach((r, k) => { const n = m.at[i].rows[k], E = num(s, 'E' + n), F = num(s, 'F' + n), g = at(s, 'G' + n); dr += E; cr += F; if (!g || g.t !== 'n') { say('ورقة ' + s + ': الصافي فارغ في الصف ' + n); return; } net[i] += g.v; const d = at(s, 'A' + n), paint = at(s, (r.dr || !r.cr ? 'E' : 'F') + n); if (!near(E, v(r.dr)) || !near(F, v(r.cr)) || !near(g.v, E - F) || text(s, 'B' + n) !== String(r.doc) || text(s, 'I' + n) !== m.code(r)) say('ورقة ' + s + ': الصف ' + n + ' لا يطابق الكشف'); if (!d || d.t !== 'n' || d.v !== r.date + 25569) say('ورقة ' + s + ': التاريخ في الصف ' + n + ' غير صحيح'); if (r.old ? paint && paint.s && paint.s.fgColor && paint.s.fgColor.rgb : !paint || !paint.s || !paint.s.fgColor || !FILL[m.code(r)].endsWith(paint.s.fgColor.rgb)) say('ورقة ' + s + ': لون الصف ' + n + ' غير صحيح'); if (r.link ? !text(s, 'H' + n) : text(s, 'H' + n)) say('ورقة ' + s + ': القيد المقابل في الصف ' + n + ' غير صحيح'); });
    const R = m.raw[i]; if (R.n !== L.length || !near(dr, v(R.dr)) || !near(cr, v(R.cr))) say('ورقة ' + s + ': المجاميع لا تساوي كشف الشركة');
    const f = wb.files && wb.files['xl/worksheets/sheet' + (i + 1) + '.xml'], c = f && (f.content || f._data || f), xml = c ? new TextDecoder().decode(c.getContent ? c.getContent() : c) : ''; if (!/<pane [^>]*ySplit="3"[^>]*>/.test(xml) || !/<pane [^>]*topLeftCell="A4"/.test(xml)) say('ورقة ' + s + ': التجميد ليس عند A4');
  });

  /* الملخص والقوائم تحت الشركة الثانية */
  const s = m.names[1], last = XLSX.utils.decode_range(wb.Sheets[s]['!ref']).e.r + 1, find = (re, from) => { for (let i = from; i <= last; i++) if (re.test(text(s, 'A' + i))) return i; return 0; }, base = m.at[1].end + 1, sums = {};
  m.lines.forEach(l => { const i = find(new RegExp('^' + l.text.replace(/[()]/g, '\\$&') + '$'), base); sums[l.k] = i ? num(s, 'D' + i) : NaN; if (!near(sums[l.k], v(l.sum))) say('سطر «' + l.text + '» في الملخص غير صحيح'); });
  const g = find(/^الفارق الاجمالي$/, base), gap = g ? num(s, 'D' + g) : NaN, raw = v(m.raw[0].dr - m.raw[0].cr + m.raw[1].dr - m.raw[1].cr); if (!near(gap, raw) || !near(net[0] + net[1], raw)) say('الفارق الإجمالي لا يساوي فارق الكشفين');
  if (!near(Object.keys(sums).reduce((q, k) => q + sums[k], 0), gap)) say('مجموع أسطر الملخص لا يساوي الفارق الإجمالي');
  const sect = (re, col, count) => { const a = find(re, base); if (!a) { say('قائمة ناقصة في الملف'); return NaN; } let q = 0, k = 0; for (let i = a + 2; at(s, 'A' + i) && at(s, 'A' + i).t === 'n'; i++) { const c = at(s, col + i); if (!c || c.t !== 'n') { say('خلية فارغة في عمود ' + (col === 'G' ? 'الفرق' : 'المبلغ') + '، الصف ' + i); return NaN; } q += c.v; k++; } if (k !== count) say('عدد أسطر القائمة لا يطابق المطابقة: ' + text(s, 'A' + a)); if (!k && text(s, 'A' + (a + 2)) !== 'لا يوجد') say('القائمة الفارغة بلا «لا يوجد»'); return q; };
  if (!near(sect(/^ثانياً/, 'E', m.open[0].length) + sect(/^ثالثاً/, 'E', m.open[1].length), sums.red)) say('مجموع قائمتي «لم تقيد» لا يساوي الملخص');
  if (!near(sect(/^رابعاً/, 'G', m.diffs.length), sums.diff)) say('مجموع فروق المبالغ لا يساوي الملخص');

  /* المصاريف المجمعة: نجمع الأسطر من جديد ونقارنها بالخلاصة */
  if (m.months.length) { const e = 'مصاريف المجمعة', end = XLSX.utils.decode_range(wb.Sheets[e]['!ref']).e.r + 1; let i = 0, q = 0, got = [], diff = 0;
    for (let k = m.months.length + 8; k <= end; k++) { if (at(e, 'A' + k) && at(e, 'A' + k).t === 'n') q += num(e, 'C' + k); else if (text(e, 'B' + k) === 'المجموع') { if (!near(q, num(e, 'C' + k))) say('مجموع غير صحيح في المصاريف المجمعة، الصف ' + k); got.push(q); q = 0; } }
    m.months.forEach(x => { const n = i + 6, [lump, items] = got.slice(i * 2, i * 2 + 2), a = x.side ? items : lump, b = x.side ? lump : items; i++; const d = at(e, 'D' + n); if (text(e, 'A' + n) !== x.name || !near(num(e, 'B' + n), a) || !near(num(e, 'C' + n), b) || !d || d.t !== 'n' || !near(d.v, a - b)) say('خلاصة شهر ' + x.name + ' لا تساوي تفصيلها'); else diff += d.v; });
    const kos = m.months.filter(x => x.same).reduce((z, x) => z + v(x.sum), 0); if (!near(diff - kos, sums.pool)) say('فرق المصاريف المجمعة لا يساوي الملخص'); }
  return bad;
}

/* ---------- ملف واحد أو كل العملات في ملف مضغوط ---------- */
/* libs: { ExcelJS, XLSX, Inter }. إذا فشل فحص واحد نرمي خطأ فيه الأسباب ولا نعيد أي ملف */
async function make(libs, res, cur, opt) {
  const stop = (t, why) => { const e = new Error(t + ': ' + why.slice(0, 3).join('، ')); e.why = why; throw e; };
  const raw = opt.raw || [res.a, res.b], first = libs.Inter.check(res, raw[0], raw[1]); if (first.length) stop('المطابقة لم تجتز الفحص، فلا يمكن تصديرها', first);
  const m = model(res, cur, opt), buf = await build(libs.ExcelJS, m).xlsx.writeBuffer(), data = new Uint8Array(buf), bad = verify(libs.XLSX, data, m); if (bad.length) stop('ملف ' + cur + ' لم يجتز الفحص بعد كتابته', bad); return { name: name(m), data, model: m };
}
async function makeAll(libs, res, opt) { const out = []; for (const c of uniq(res.a.concat(res.b).map(r => r.cur))) out.push(await make(libs, res, c, opt)); return out; }

/* ملفات الإكسل مضغوطة أصلاً، فنضعها كما هي. الأسماء عربية فنعلن أنها UTF-8 */
let table = null;
function crc(b) { if (!table) table = Array.from({ length: 256 }, (_, i) => { let c = i; for (let k = 0; k < 8; k++) c = c & 1 ? (c >>> 1) ^ 0xEDB88320 : c >>> 1; return c >>> 0; }); let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = table[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
function zip(files, when) {
  const d = when || new Date(), time = d.getHours() << 11 | d.getMinutes() << 5 | d.getSeconds() >> 1, day = (d.getFullYear() - 1980) << 9 | (d.getMonth() + 1) << 5 | d.getDate(), out = [], dir = []; let pos = 0;
  const pack = L => { const b = new Uint8Array(L.reduce((s, x) => s + x[1], 0)), w = new DataView(b.buffer); let i = 0; L.forEach(([x, k]) => { if (k === 2) w.setUint16(i, x, true); else w.setUint32(i, x, true); i += k; }); return b; };
  files.forEach(f => { const n = new TextEncoder().encode(f.name), body = [[20, 2], [0x800, 2], [0, 2], [time, 2], [day, 2], [crc(f.data), 4], [f.data.length, 4], [f.data.length, 4], [n.length, 2], [0, 2]]; out.push(pack([[0x04034b50, 4]].concat(body)), n, f.data); dir.push(pack([[0x02014b50, 4], [20, 2]].concat(body, [[0, 2], [0, 2], [0, 2], [0, 4], [pos, 4]])), n); pos += 30 + n.length + f.data.length; });
  const size = dir.reduce((s, b) => s + b.length, 0), all = out.concat(dir, [pack([[0x06054b50, 4], [0, 2], [0, 2], [files.length, 2], [files.length, 2], [size, 4], [pos, 4], [0, 2]])]), r = new Uint8Array(all.reduce((s, b) => s + b.length, 0)); let i = 0; all.forEach(b => { r.set(b, i); i += b.length; }); return r;
}
function zipName(S, C) { const d = parts(C); return clean('مطابقة ' + S[0] + ' مع ' + S[1] + ' ' + p2(d[0]) + '.' + p2(d[1]) + '.' + d[2]) + '.zip'; }

const api = { model, build, verify, make, makeAll, name, zip, zipName, FILL };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.InterSheet = api;
})(typeof self !== 'undefined' ? self : this);
