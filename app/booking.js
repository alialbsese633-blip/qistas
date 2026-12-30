/* مطابقة عمولات بوكينج: تقرير الحجوزات من بوكينج مقابل سجل حساب «مستحقات بوكينج» من نتسويت. منطق خالص بلا واجهة.
   المبالغ أعداد صحيحة بالأجزاء من ألف. موجب في السجل = عمولة مقيدة، سالب = عكس أو سداد.
   ترتيب الدليل: رقم الحجز في البيان، ثم اسم الضيف مع المبلغ، ثم المبلغ مع قرب التاريخ من الوصول. */
(function (root) {
'use strict';
const R = typeof module !== 'undefined' && module.exports ? require('./inter-read.js') : root.InterRead;
const TOL = 11; // بوكينج يكتب ثلاث خانات، والنظام خانتين
const MONTHS = { 'يناير': 1, 'فبراير': 2, 'مارس': 3, 'ابريل': 4, 'مايو': 5, 'يونيو': 6, 'يوليو': 7, 'اغسطس': 8, 'سبتمبر': 9, 'اكتوبر': 10, 'نوفمبر': 11, 'ديسمبر': 12, january: 1, february: 2, march: 3, april: 4, may: 5, june: 6, july: 7, august: 8, september: 9, october: 10, november: 11, december: 12, jan: 1, feb: 2, mar: 3, apr: 4, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
function fail(msg) { const e = new Error(msg); e.user = true; throw e; }
function when(v) {
  if (v === '' || v == null) return null;
  if (typeof v === 'number') return v > 20000 && v < 80000 ? Math.floor(v) - 25569 : null;
  const s = R.norm(v); let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/); if (m) return R.day(+m[1], +m[2], +m[3]);
  m = s.match(/(\d{1,2})[\s\-]+([\u0621-\u064a]+|[a-z]+)[\s\-,]+(\d{4})/); if (m && MONTHS[m[2]]) return R.day(+m[3], MONTHS[m[2]], +m[1]);
  m = s.match(/^(\d{1,2})[\/.](\d{1,2})[\/.](\d{4})/); return m ? R.day(+m[3], +m[2], +m[1]) : null;
}
function money(v) { if (typeof v === 'number') return Math.round(v * 1000); const s = R.plain(v).replace(/[^\d.\-]/g, ''); return s && !isNaN(+s) ? Math.round(+s * 1000) : null; }

/* ---------- تقرير بوكينج ---------- */
const HEAD = {
  no: [/^رقم الحجز/, /^(book|reservation|booking) ?(number|no\.?|id)$/], guest: [/^اسم صاحب الحجز/, /^اسم (الضيف|العميل)/, /^(booker|guest) name/, /^booked by$/],
  arrive: [/^(تاريخ )?الوصول/, /^(check-?in|arrival)/], leave: [/^(تاريخ )?المغادره/, /^(check-?out|departure)/], booked: [/^تم حجزه/, /^تاريخ الحجز/, /^booked on/],
  status: [/^الحاله/, /^status/], total: [/^اجمالي/, /^(final|total) (amount|price)/, /^amount$/, /^price$/], fee: [/^العموله/, /^مبلغ العموله/, /^commission( amount)?$/],
  cur: [/^العمله/, /^currency/], place: [/^اسم مكان/, /^property( name)?$/, /^البنايه/]
};
const shortPlace = s => R.plain(s).split(/\s*[-–]?\s*(?:ل?شقق )?(?:نسائم|Nassayem)/i)[0].trim() || R.plain(s).slice(0, 30);
function readReport(XLSX, wb) {
  for (const name of wb.SheetNames) {
    const L = XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' });
    for (let i = 0; i < Math.min(15, L.length); i++) {
      const h = L[i].map(R.norm), m = {}; for (const k in HEAD) for (const re of HEAD[k]) { const j = h.findIndex(t => re.test(t)); if (j >= 0) { m[k] = j; break; } }
      if (m.no === undefined || m.fee === undefined || m.guest === undefined || m.arrive === undefined) continue;
      const rows = [], bad = [], seen = new Set();
      for (let k = i + 1; k < L.length; k++) {
        const x = L[k]; if (!x.some(v => v !== '')) continue;
        const get = f => (m[f] === undefined ? '' : x[m[f]]), no = R.plain(get('no')).replace(/\D/g, ''), fee = money(get('fee')), arrive = when(get('arrive'));
        if (!no) continue; // سطر إجمالي أو ملاحظة
        if (fee === null || arrive === null) { bad.push('السطر ' + (k + 1) + ': ' + (fee === null ? 'العمولة غير مفهومة' : 'تاريخ الوصول غير مفهوم')); continue; }
        if (seen.has(no)) { bad.push('السطر ' + (k + 1) + ': رقم الحجز ' + no + ' مكرر'); continue; } seen.add(no);
        rows.push({ no, guest: R.plain(get('guest')), arrive, leave: when(get('leave')), booked: when(get('booked')), status: R.plain(get('status')), total: money(get('total')), fee, cur: R.plain(get('cur')), place: shortPlace(get('place')) });
      }
      if (bad.length) fail('لم نقرأ تقرير بوكينج كاملاً:\n' + bad.slice(0, 8).join('\n'));
      if (!rows.length) fail('تقرير بوكينج لا يحتوي حجوزات');
      return rows;
    }
  }
  fail('لم أعرف أعمدة تقرير بوكينج. المطلوب: رقم الحجز، اسم صاحب الحجز، الوصول، العمولة');
}

/* ---------- الأسماء ---------- */
function tokens(s) {
  return Array.from(new Set(R.norm(s).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/^cus\s*\d+/, '').replace(/(^| )r ?#.*$/, '').replace(/#.*$/, '').split(/[^a-z\u0621-\u064a\u0400-\u04ff]+/).filter(w => w.length > 1 && !['بن', 'بنت', 'co', 'al', 'bin'].includes(w))));
}
const near = (a, b) => { if (a === b) return true; if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false; let i = 0, j = 0, miss = 0; while (i < a.length && j < b.length) { if (a[i] === b[j]) { i++; j++; continue; } if (++miss > 1) return false; if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; } } return miss + (a.length - i) + (b.length - j) <= 1; };
function likeness(a, b) { const p = tokens(a), q = tokens(b); if (!p.length || !q.length) return 0; const hit = p.filter(w => q.some(x => near(w, x))).length; return hit / Math.min(p.length, q.length); }

/* ---------- المطابقة ---------- */
const PAY = /سداد|اغلاق|دفعه|تحويل بنكي|payment/;
/* أزواج واحد لواحد بأكبر عدد ممكن، ونفضل الأقرب */
function assign(left, cands) {
  const owner = new Map(), mine = new Map();
  const grow = (i, seen) => { for (const e of cands[i]) { if (seen.has(e)) continue; seen.add(e); if (!owner.has(e) || grow(owner.get(e), seen)) { owner.set(e, i); mine.set(i, e); return true; } } return false; };
  left.forEach((x, i) => { const free = cands[i].find(e => !owner.has(e)); if (free) { owner.set(free, i); mine.set(i, free); } else grow(i, new Set()); });
  return mine;
}
function reconcile(bookings, ledger) {
  const from = Math.min(...bookings.map(b => b.arrive)), to = Math.max(...bookings.map(b => b.arrive));
  const E = ledger.map(r => ({ doc: r.doc, date: r.date, name: r.name || '', memo: r.memo || '', net: r.net, type: r.type || '', used: '' })).filter(e => e.net);
  const res = bookings.slice().sort((a, b) => a.arrive - b.arrive || (a.no < b.no ? -1 : 1)).map(b => ({ b, hits: [], way: '', state: '', notes: [] }));
  const byNo = new Map(res.map(x => [x.b.no, x]));
  const take = (x, e, way) => { e.used = x.b.no; x.hits.push(e); if (!x.way) x.way = way; };
  // 0) قيد ثم عكسه بنفس العميل والمبلغ، قبل أن يذكر أي منهما رقم حجز
  const nums = e => (R.plain(e.memo).match(/(?<!\d)\d{10}(?!\d)/g) || []);
  E.filter(e => e.net < 0 && !PAY.test(R.norm(e.memo + ' ' + e.type))).forEach(n => {
    const cited = (R.plain(n.memo).match(/JV[A-Z]*\d+/gi) || []).map(s => s.toUpperCase());
    const p = E.find(e => !e.used && e.net === -n.net && e.date <= n.date && (cited.includes(e.doc.toUpperCase()) || e.name && e.name === n.name && !nums(n).length));
    if (p && !n.used) { p.used = n.used = 'عكس'; p.pair = n; n.pair = p; }
  });
  // 1) رقم الحجز مكتوب في البيان، مهما كان تاريخ القيد
  E.forEach(e => { if (e.used) return; const x = nums(e).map(n => byNo.get(n)).find(Boolean); if (x) take(x, e, 'رقم الحجز'); });
  const open = () => res.filter(x => !x.hits.length && x.b.fee);
  const usable = (x, e) => !e.used && e.net > 0 && !PAY.test(R.norm(e.type)) && !nums(e).length;
  const match = (rows, ok, rank, way) => { const got = assign(rows, rows.map(x => E.filter(e => usable(x, e) && ok(x, e)).sort((p, q) => rank(x, p) - rank(x, q)))); got.forEach((e, i) => take(rows[i], e, way)); };
  const gap = (x, e) => Math.abs(e.date - x.b.arrive) + (e.date < x.b.arrive ? 0.5 : 0);
  // 2) الاسم والمبلغ
  match(open(), (x, e) => Math.abs(e.net - x.b.fee) <= TOL && e.date >= x.b.arrive - 7 && gap(x, e) <= 45 && likeness(x.b.guest, e.name) >= 0.5, (x, e) => gap(x, e) - likeness(x.b.guest, e.name) * 10, 'اسم ومبلغ');
  // 3) المبلغ وحده: الاسم في النظام قد يكون بالعربي أو باسم شخص آخر، فالتاريخ قريب من الإقامة
  match(open(), (x, e) => Math.abs(e.net - x.b.fee) <= TOL && e.date >= x.b.arrive - 2 && e.date <= Math.max(x.b.arrive, x.b.leave || x.b.arrive) + 3, gap, 'مبلغ');
  // 4) الاسم نفسه ومبلغ مختلف
  match(open(), (x, e) => gap(x, e) <= 10 && likeness(x.b.guest, e.name) >= 0.66, gap, 'اسم، والمبلغ مختلف');
  res.forEach(x => {
    x.system = x.hits.reduce((s, e) => s + e.net, 0); x.diff = x.b.fee - x.system;
    const after = x.hits.length && x.hits.every(e => e.date > to); // لم تكن مقيدة في الشهر، وقيد التسوية جاء بعده
    if (!x.hits.length) x.state = x.b.fee ? 'لم تقيد' : 'بلا عمولة';
    else if (Math.abs(x.diff) <= TOL) x.state = after ? 'سُويت لاحقاً' : 'مطابق'; else x.state = 'فرق مبلغ';
    if (x.way === 'مبلغ') x.notes.push('الاسم في النظام مختلف، راجعه');
    if (after) x.notes.push('لم تكن مقيدة حتى نهاية الشهر، وقيدها بتاريخ ' + R.fmtDay(x.hits[0].date));
  });
  // ما بقي في السجل
  const extra = [], earlier = [], reversed = [], payments = [], later = [];
  E.forEach(e => {
    if (e.used === 'عكس') { if (e.net > 0 && e.date >= from && e.date <= to) reversed.push(e); return; }
    if (e.used) return;
    const t = R.norm(e.memo + ' ' + e.type);
    if (e.date < from) return;
    if (e.net < 0 && PAY.test(t)) { if (e.date <= to) payments.push(e); return; }
    if (e.date > to) { if (nums(e).length || /تسويه/.test(t)) later.push(e); return; }
    if (nums(e).length || /تسويه|اشهر سابقه/.test(t)) earlier.push(e);
    else if (e.net < 0) earlier.push(e);
    else extra.push(e);
  });
  // عمولة صفر وللضيف قيد بلا حجز: غالباً حجز لم يحضر ولم يُعكس قيده
  res.filter(x => !x.b.fee && !x.hits.length).forEach(x => { const e = extra.find(e => likeness(x.b.guest, e.name) >= 0.5 && Math.abs(e.date - x.b.arrive) <= 10); if (e) x.notes.push('عمولته صفر في بوكينج، لكن يوجد قيد ' + e.doc + ' باسمه'); });
  res.filter(x => x.state === 'لم تقيد').forEach(x => { const e = extra.find(e => likeness(x.b.guest, e.name) >= 0.5); if (e) x.notes.push('يوجد قيد قريب باسمه: ' + e.doc); });
  const sum = (L, f) => L.reduce((s, x) => s + f(x), 0);
  const totals = {
    booking: sum(res, x => x.b.fee), missing: sum(res.filter(x => x.state === 'لم تقيد'), x => x.b.fee),
    diff: sum(res.filter(x => x.state === 'فرق مبلغ'), x => x.diff), round: sum(res.filter(x => x.state === 'مطابق' || x.state === 'سُويت لاحقاً'), x => x.diff),
    system: sum(res, x => x.system), extra: sum(extra, e => e.net), earlier: sum(earlier, e => e.net)
  };
  totals.ok = totals.booking === totals.system + totals.missing + totals.diff + totals.round + sum(res.filter(x => x.state === 'بلا عمولة'), x => x.diff);
  const count = s => res.filter(x => x.state === s).length;
  return { from, to, rows: res, extra, earlier, reversed, payments, later, totals, count: { all: res.length, ok: count('مطابق'), late: count('سُويت لاحقاً'), diff: count('فرق مبلغ'), missing: count('لم تقيد'), zero: count('بلا عمولة'), extra: extra.length } };
}
const api = { readReport, reconcile, likeness, when, TOL };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Booking = api;
})(typeof self !== 'undefined' ? self : this);
