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
const shortPlace = s => R.plain(s).replace(/^(?:ل?شقق )?نسائم /, '').split(/\s*[-–]?\s*(?:ل?شقق )?(?:نسائم|Nassayem)/i)[0].trim() || R.plain(s).slice(0, 30);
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
const sig = e => [e.doc, R.plain(e.name || ''), e.net].join('|');
// بيان النظام قد يُقطع قبل «لحين رد بوكنج»، فنكتفي أيضاً بعدم حضور سُجّل بالخطأ
const WAIT = /لحين رد|بانتظار رد|عدم حضور.*بالخط/;
function reconcile(bookings, ledger, prev) {
  const from = Math.min(...bookings.map(b => b.arrive)), to = Math.max(...bookings.map(b => b.arrive));
  const done = new Map(); ((prev && prev.used) || []).forEach(k => done.set(k, (done.get(k) || 0) + 1));
  const E = ledger.map(r => ({ doc: r.doc, date: r.date, name: r.name || '', memo: r.memo || '', net: r.net, type: r.type || '', used: '' })).filter(e => { if (!e.net) return false; for (const k of [sig(e), e.doc.toUpperCase() + '|*|' + e.net]) { const n = done.get(k); if (n) { done.set(k, n - 1); return false; } } return true; }); // ما استُهلك في مطابقة معتمدة لا يعود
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
  // 0ب) ما بقي معلقاً من المطابقة المعتمدة: يُطابق قيده قبل أن يأخذه حجز من هذا الشهر
  const carry = ((prev && prev.pending) || []).map(p => {
    const c = Object.assign({}, p, { hit: null });
    if (p.kind === 'missing' || p.kind === 'diff') {
      const want = p.need, up = e => !e.used && Math.sign(e.net) === Math.sign(want);
      const e = E.find(e => up(e) && nums(e).includes(p.no)) || E.find(e => up(e) && !nums(e).length && Math.abs(e.net - want) <= TOL && likeness(p.guest, e.name) >= 0.5);
      if (e) { e.used = 'معلق'; c.hit = e; }
    } else if (p.kind === 'extra') { const e = E.find(e => sig(e) === p.sig); if (e && e.pair) c.hit = e.pair; }
    return c;
  });
  // 1) رقم الحجز مكتوب في البيان، مهما كان تاريخ القيد
  E.forEach(e => { if (e.used) return; const x = nums(e).map(n => byNo.get(n)).find(Boolean); if (x) take(x, e, 'رقم الحجز'); });
  const open = () => res.filter(x => !x.hits.length && x.b.fee);
  const usable = (x, e) => !e.used && e.net > 0 && !PAY.test(R.norm(e.type)) && !nums(e).length;
  const match = (rows, ok, rank, way) => { const got = assign(rows, rows.map(x => E.filter(e => usable(x, e) && ok(x, e)).sort((p, q) => rank(x, p) - rank(x, q)))); got.forEach((e, i) => take(rows[i], e, way)); };
  const gap = (x, e) => Math.abs(e.date - x.b.arrive) + (e.date < x.b.arrive ? 0.5 : 0);
  // 2) الاسم والمبلغ
  match(open(), (x, e) => Math.abs(e.net - x.b.fee) <= TOL && e.date >= x.b.arrive - 7 && gap(x, e) <= 45 && likeness(x.b.guest, e.name) >= 0.5, (x, e) => gap(x, e) - likeness(x.b.guest, e.name) * 10, 'اسم ومبلغ');
  carry.filter(c => !c.hit && c.kind === 'missing' && c.arrive != null).forEach(c => {
    const L = E.filter(e => !e.used && e.net > 0 && !PAY.test(R.norm(e.type)) && !nums(e).length && Math.abs(e.net - c.need) <= TOL && e.date >= c.arrive - 2 && e.date <= Math.max(c.arrive, c.leave || c.arrive) + 3);
    if (L.length === 1) { L[0].used = 'معلق'; c.hit = L[0]; c.byAmount = true; }
  });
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
  // عكس في هذا الشهر لقيد من شهر سابق، وعكس بعد الشهر لقيد منه
  const back = E.filter(e => e.used === 'عكس' && e.net < 0 && e.date >= from && e.date <= to && e.pair.date < from);
  // عكس مؤقت ينتظر رد بوكينج: يبقى تحت المتابعة حتى يأتي قيد جديد يعيد العمولة
  const all = ledger.map(r => ({ doc: r.doc, date: r.date, name: r.name || '', memo: r.memo || '', net: r.net }));
  const waiting = all.filter(e => e.net < 0 && WAIT.test(R.norm(e.memo)));
  ((prev && prev.waits) || []).forEach(w => { if (!waiting.some(e => sig(e) === sig(w))) waiting.push(w); });
  const watch = waiting.filter(e => !all.some(p => p.net === -e.net && p.date > e.date && (nums(p).some(n => nums(e).includes(n)) || p.name && p.name === e.name)));
  const count = s => res.filter(x => x.state === s).length;
  return { from, to, rows: res, extra, earlier, reversed, payments, later, back, watch, carry, totals, count: { all: res.length, ok: count('مطابق'), late: count('سُويت لاحقاً'), diff: count('فرق مبلغ'), missing: count('لم تقيد'), zero: count('بلا عمولة'), extra: extra.length } };
}
/* ---------- آخر مطابقة من ملف الإكسل: بأوراق المحاسب، أو بما صدّرناه ---------- */
const table = (XLSX, wb, name) => XLSX.utils.sheet_to_json(wb.Sheets[name], { header: 1, raw: true, defval: '' }).map(r => r.map(v => v));
const col = (head, re) => head.findIndex(t => re.test(t));
function readApproved(XLSX, wb) {
  const main = wb.SheetNames.find(n => /^المطابقة/.test(R.plain(n)));
  if (!main) fail('هذا ليس ملف مطابقة بوكينج: لا توجد فيه ورقة «المطابقة»');
  const L = table(XLSX, wb, main), h = L[0].map(R.norm);
  const c = { no: col(h, /^رقم الحجز/), guest: col(h, /^اسم الضيف/), place: col(h, /^البنايه/), arrive: col(h, /الوصول/), leave: col(h, /المغادره/), fee: col(h, /^عموله بو/), sys: col(h, /^عموله النظام/), state: col(h, /^حاله/), note: col(h, /^ملاحظات/) };
  if ([c.no, c.arrive, c.fee, c.state, c.note].some(x => x < 0)) fail('لم أعرف أعمدة ورقة المطابقة');
  const from = [], used = new Map(), pending = [], waits = [];
  // المفتاح رقم القيد والمبلغ فقط: اسم الحساب في الملف قد يختلف عنه في السجل
  const take = (src, doc, net) => { doc = R.plain(doc).toUpperCase(); if (!/^JV/.test(doc) || !net) return; const k = doc + '|*|' + net; src.set(k, (src.get(k) || 0) + 1); };
  const a = new Map(), b = new Map(), x = new Map();
  let fees = 0, system = 0, i = 1;
  for (; i < L.length; i++) {
    const r = L[i], no = R.plain(r[c.no]).replace(/\D/g, ''); if (no.length < 8) break;
    const fee = money(r[c.fee]) || 0, arrive = when(r[c.arrive]), note = R.plain(r[c.note]), settled = /تمت التسويه|تمت التسوية/.test(note);
    if (arrive === null) fail('تاريخ وصول غير مفهوم في ورقة المطابقة، السطر ' + (i + 1));
    from.push(arrive); fees += fee; system += money(r[c.sys]) || 0;
    const jv = note.match(/بالقيد (JV[A-Z]*\d+)/i); if (settled && jv) take(a, jv[1], r2(fee));
    if (!settled && R.norm(r[c.state]) === R.norm('غير مطابق') && fee) pending.push({ key: 'm' + no, kind: 'missing', no, guest: R.plain(r[c.guest]), place: R.plain(r[c.place]), fee, month: arrive, arrive, leave: when(r[c.leave]), need: r2(fee), way: 'fee' });
  }
  if (!from.length) fail('ورقة المطابقة لا تحتوي حجوزات');
  const first = Math.min(...from), last = Math.max(...from), cutoff = monthEnd(last);
  const wait = (doc, date, name, net, memo) => { if (net < 0 && WAIT.test(R.norm(memo))) waits.push({ doc, date, name, net, memo }); };
  // قيود العمولة بلا حجز، أسفل الورقة
  const top = L.findIndex((r, k) => k >= i && r.map(R.norm).some(t => /^التسويه/.test(t)));
  if (top >= 0) {
    const e = L[top].map(R.norm), d = { doc: col(e, /^رقم القيد/), date: col(e, /^تاريخ/), name: col(e, /^اسم العميل/), net: col(e, /^عموله/), memo: col(e, /^نص القيد/), how: col(e, /^التسويه/) };
    for (let k = top + 1; k < L.length; k++) {
      const r = L[k], doc = R.plain(r[d.doc]); if (!/^JV/i.test(doc)) break;
      const net = money(r[d.net]) || 0, how = R.plain(r[d.how]), name = R.plain(r[d.name]), jv = how.match(/بالقيد (JV[A-Z]*\d+)/i), on = when((how.match(/بتاريخ (\d{1,2}[\/.]\d{1,2}[\/.]\d{4})/) || [])[1]);
      if (jv) { take(x, jv[1], -net); wait(jv[1], on === null ? cutoff + 1 : on, name, -net, how); }
      else pending.push({ key: 'x' + [doc, name, net].join('|'), kind: 'extra', sig: [doc, name, net].join('|'), need: net, doc, date: when(r[d.date]), name, guest: name, ref: contract(r[d.memo]), place: '', month: when(r[d.date]) || last, way: '' });
    }
  }
  // قيود الأشهر: ما كان بعد نهاية الشهر استُهلك، والعكس المؤقت يبقى تحت المتابعة
  const other = wb.SheetNames.find(n => /تسويات/.test(R.plain(n)));
  if (other) {
    let d = null;
    table(XLSX, wb, other).forEach(r => {
      const t = r.map(R.norm);
      if (t.some(v => /^رقم القيد/.test(v))) { d = { doc: col(t, /^رقم القيد/), date: col(t, /^التاريخ/), name: col(t, /^العميل/), up: col(t, /^زياده/), down: col(t, /^نقص/), memo: col(t, /^نص القيد/) }; return; }
      if (!d || !/^JV/i.test(R.plain(r[d.doc]))) return;
      const date = when(r[d.date]), net = (money(r[d.up]) || 0) - (money(r[d.down]) || 0), doc = R.plain(r[d.doc]);
      if (date !== null && date > cutoff) take(b, doc, net);
      wait(doc, date, R.plain(r[d.name]), net, R.plain(r[d.memo]));
    });
  }
  // القيد الواحد قد يُذكر في أكثر من موضع، فنأخذ أكبر عدد ظهر فيه لا المجموع
  [a, b, x].forEach(m => m.forEach((n, k) => used.set(k, Math.max(used.get(k) || 0, n))));
  const list = []; used.forEach((n, k) => { for (let j = 0; j < n; j++) list.push(k); });
  const seen = new Set();
  return { cutoff, from: first, to: last, bankBal: fees, bookBal: system, count: from.length, used: list, pending, waits: waits.filter(w => { const k = w.doc + '|' + w.net; if (seen.has(k)) return false; seen.add(k); return true; }) };
}
/* ---------- قيد التسوية ---------- */
const AR = ['يناير', 'فبراير', 'مارس', 'أبريل', 'مايو', 'يونيو', 'يوليو', 'أغسطس', 'سبتمبر', 'أكتوبر', 'نوفمبر', 'ديسمبر'];
const parts = n => { const d = new Date(n * 864e5); return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate() }; };
const monthName = n => AR[parts(n).m] + ' ' + parts(n).y;
const monthEnd = n => { const p = parts(n); return Date.UTC(p.y, p.m + 1, 0) / 864e5; };
const r2 = v => Math.sign(v) * Math.round(Math.abs(v) / 10) * 10; // النظام يقيد خانتين
const contract = s => (String(s).match(/RNSNS\d+/i) || [''])[0].toUpperCase();
const money3 = v => (v / 1000).toFixed(3);
const WHY = { return: 'تم عمل مرتجع على العقد، والحجز في بوكنج مسجّل مرة واحدة', dup: 'العمولة مقيدة مرتين لنفس الحجز', noshow: 'سُجّل عدم حضور في بوكنج بالخطأ - عكس لحين رد بوكنج على طلب التصحيح', cancel: 'الحجز غير موجود في تقرير بوكنج (ملغي أو لم يحضر)', other: '' };
/* كل ما يحتاج قيداً: من هذا الشهر، وما بقي من قبله */
function plan(res) {
  const items = [];
  const add = o => items.push(o);
  res.carry.filter(c => !c.hit).forEach(c => add(Object.assign({}, c, { key: c.key, old: true, hit: undefined })));
  res.rows.forEach(x => {
    const base = { no: x.b.no, guest: x.b.guest, place: x.b.place, fee: x.b.fee, month: x.b.arrive, arrive: x.b.arrive, leave: x.b.leave };
    if (x.state === 'لم تقيد') add(Object.assign(base, { key: 'm' + x.b.no, kind: 'missing', need: r2(x.b.fee), way: 'fee' }));
    else if (x.state === 'فرق مبلغ') add(Object.assign(base, { key: 'd' + x.b.no, kind: 'diff', need: r2(x.diff), system: x.system, doc: x.hits.map(e => e.doc).join('، '), ref: contract(x.hits[0].memo), name: x.hits[0].name, way: 'fee' }));
  });
  res.extra.forEach(e => {
    const twin = res.rows.find(x => x.hits.length && x.b.fee && likeness(x.b.guest, e.name) >= 0.5);
    add({ key: 'x' + sig(e), kind: 'extra', sig: sig(e), need: e.net, doc: e.doc, date: e.date, name: e.name, guest: e.name, ref: contract(e.memo), place: twin ? twin.b.place : '', month: e.date, way: twin ? 'return' : '' });
  });
  return items;
}
const NAMES = { sales: '7001 - Sales : Sales Income Account', due: '6405 - مستحقات موقع بوكنج', staff: '375150 - سلف الموظفين' };
/* سطران لكل بند. way: fee عمولة، staff على موظف، skip يبقى معلقاً، أو سبب العكس */
function journal(items, choice, acc) {
  const A = Object.assign({}, NAMES, acc), lines = [], left = [], need = [];
  items.forEach(it => {
    const c = choice[it.key] || {}, way = c.way !== undefined ? c.way : it.way, ref = String(c.ref !== undefined ? c.ref : it.ref || '').trim().toUpperCase(), place = String(c.place !== undefined ? c.place : it.place || '').trim(), emp = String(c.emp || '').trim(), why = String(c.why || '').trim(), when = monthName(it.month);
    if (way === 'skip') { left.push(it); return; }
    if (it.kind === 'extra' && (!way || way === 'other' && !why)) { need.push({ it, say: 'اختر سبب العكس' }); left.push(it); return; }
    if (way === 'staff' && !emp) { need.push({ it, say: 'اكتب اسم الموظف' }); left.push(it); return; }
    const amt = Math.abs(it.need), pair = (dr, cr, o) => { lines.push(Object.assign({ acc: dr, dr: amt, cr: 0 }, o), Object.assign({ acc: cr, dr: 0, cr: amt }, o)); };
    const head = (ref || 'RNSNS_____') + ' ';
    if (it.kind === 'extra') {
      const reason = way === 'other' ? why : WHY[way];
      pair(A.due, A.sales, { memo: head + 'عكس عمولة موقع بوكنج عن العقد رقم (قيد ' + it.doc + ') - ' + reason, name: it.name, pick: false, place, ref: [it.doc, ref].filter(Boolean).join(' / '), why: when + ': ' + reason });
    } else if (way === 'staff') {
      pair(A.staff, A.due, { memo: 'تحميل الموظف ' + emp + ' عمولة موقع بوكنج عن حجز رقم ' + it.no + ' - العميل ' + it.guest + ' لم يحضر ولم يُسجّل له عدم حضور في بوكنج', name: emp + ' (موظف)', pick: false, place, ref: it.no, why: when + ': لا يوجد حجز في النظام ولم يُسجّل عدم حضور في بوكنج - يتحملها الموظف' });
    } else if (it.kind === 'diff') {
      const o = { memo: head + 'تسوية فرق عمولة موقع بوكنج عن العقد رقم - حجز بوكنج رقم ' + it.no + ' - العمولة حسب بوكنج ' + money3(it.fee) + ' والمسجّل ' + money3(it.system) + ' (قيد ' + it.doc + ')', name: it.name, pick: false, place, ref: [it.no, ref].filter(Boolean).join(' / '), why: when + ': فرق بين عمولة بوكنج والمقيد' };
      if (it.need > 0) pair(A.sales, A.due, o); else pair(A.due, A.sales, o);
    } else {
      pair(A.sales, A.due, { memo: head + 'موقع بوكنج عن العقد رقم - حجز بوكنج رقم ' + it.no + ' - عمولة لم تُسجّل في ' + when, name: 'يُختار من العقد (' + it.guest + ')', pick: true, place, ref: [it.no, ref].filter(Boolean).join(' / '), why: when + ': العمولة لم تُقيد في النظام' });
    }
  });
  const sum = k => lines.reduce((s, l) => s + l[k], 0);
  return { lines, left, need, dr: sum('dr'), cr: sum('cr') };
}
/* ما يُحفظ عند الاعتماد: القيود المستهلكة، وما بقي معلقاً */
function record(res, items) {
  const used = [];
  res.rows.forEach(x => x.hits.forEach(e => used.push(sig(e))));
  res.reversed.concat(res.back).forEach(e => { used.push(sig(e)); if (e.pair) used.push(sig(e.pair)); });
  res.later.forEach(e => used.push(sig(e)));
  res.carry.filter(c => c.hit).forEach(c => { used.push(sig(c.hit)); if (c.kind === 'extra') used.push(c.sig); });
  const pending = items.map(({ old, hit, ...p }) => p);
  const waits = res.watch.map(e => ({ doc: e.doc, date: e.date, name: e.name, memo: e.memo, net: e.net }));
  return { used, pending, waits };
}
const api = { shortPlace, readApproved, readReport, reconcile, likeness, when, plan, journal, record, sig, monthName, monthEnd, WHY, NAMES, TOL };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Booking = api;
})(typeof self !== 'undefined' ? self : this);
