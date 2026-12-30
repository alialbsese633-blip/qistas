/* حفظ مطابقة الجواري وبدء التالية بعدها. منطق خالص بلا واجهة ولا اتصال.
   ما طابقناه واعتمدناه ينتهي. والمعلّق يُرحّل: حركة لم تقيد، أو فرق، أو ربط لم يوافق عليه المستخدم.
   نقارن الكشف الجديد بالمعتمد حركة حركة، فإذا تغيّر قيد معتمد أو حُذف رجع مقابله إلى المطابقة ونبّهنا */
(function (root) {
'use strict';
const node = typeof module !== 'undefined' && module.exports, I = node ? require('./inter-engine.js') : root.Inter;
const COLS = ['line', 'id', 'doc', 'date', 'type', 'cur', 'memo', 'dr', 'cr'], base = r => [r.id || '', r.doc, r.date, r.cur, r.net, r.memo].join('|'), total = L => L.reduce((s, r) => s + r.net, 0);

/* ---------- الشكل المحفوظ ---------- */
/* أعمدة بدل أسطر، والمفتاح يُبنى من جديد عند القراءة، فيصغر الحجم */
function compact(p) {
  const c = {}; COLS.forEach(k => { c[k] = p.rows.map(r => r[k]); }); const seen = p.rows.map(r => (r.key.startsWith(base(r) + '#') ? +r.key.slice(base(r).length + 1) : r.key)), more = {};
  p.rows.forEach((r, i) => { const m = {}; ['checked', 'done', 'say', 'old'].forEach(k => { if (r[k]) m[k] = r[k]; }); if (Object.keys(m).length) more[i] = m; });
  return { v: 1, n: p.n, halted: p.halted, to: p.to, from: p.from, cut: p.cut || 0, marks: p.marks || [], alerts: p.alerts || [], taught: p.taught, unseen: p.unseen, cols: c, seen, more, links: p.links };
}
function expand(d) {
  if (!d || d.v !== 1) throw new Error('هذه المطابقة محفوظة بإصدار أحدث. حدّث الصفحة'); const rows = d.seen.map((s, i) => { const r = {}; COLS.forEach(k => { r[k] = d.cols[k][i]; }); r.net = r.dr - r.cr; r.side = i < d.n ? 0 : 1; r.key = typeof s === 'number' ? base(r) + '#' + s : s; return Object.assign(r, d.more[i]); });
  return { n: d.n, halted: d.halted, to: d.to, from: d.from, cut: d.cut, marks: d.marks, alerts: d.alerts, taught: d.taught, unseen: d.unseen, rows, links: d.links };
}

/* ---------- المطابقة التالية ---------- */
const settled = g => !!g.old || ((g.type === 'ok' || g.type === 'rev') && (g.conf !== 'maybe' || !!g.done)), fixed = g => g.type === 'diff' || g.type === 'pool' ? g.conf !== 'maybe' || !!g.done : false;
const show = r => ({ side: r.side, doc: r.doc, date: r.date, cur: r.cur, net: r.net, memo: r.memo });
/* prev: المعتمد الأخير بعد expand. files: حركات الكشفين كاملة. يرجع ما يدخل المحرك، وما يبقى كما هو، والتنبيهات */
function next(prev, files, to) {
  const all = prev.rows.map(r => Object.assign({}, r, { link: null })), links = prev.links.map(g => Object.assign({}, g, { rows: g.rows.map(i => all[i]) })); links.forEach(g => { if (g.covers) g.covers = g.covers.map(i => links[i]); g.rows.forEach(r => { r.link = g; }); });
  const alerts = [], gone = new Set(), free = [[], []]; let unseen = 0;
  files.forEach((L, s) => {
    const mine = all.filter(r => r.side === s), by = new Map(L.map(r => [r.key, r])), from = L.reduce((m, r) => Math.min(m, r.date), Infinity), used = new Set(), lost = [];
    mine.forEach(r => { if (r.type === 'opening') return; if (r.date < from) { unseen++; return; } if (by.has(r.key)) used.add(r.key); else { gone.add(r); lost.push(r); } });
    const spare = L.filter(r => !used.has(r.key)), extra = spare.filter(r => r.date <= to), late = extra.filter(r => r.date <= prev.to), taken = new Set();
    lost.forEach(r => { // القيد نفسه موجود لكن تغيّر فيه شيء، أو لم يعد موجوداً
      const c = spare.filter(x => !taken.has(x) && x.doc === r.doc && (!r.id || !x.id || x.id === r.id)).map(x => ({ x, v: (x.net === r.net) * 4 + (x.memo === r.memo) * 3 + (x.date === r.date) * 2 + (x.cur === r.cur) })).sort((p, q) => q.v - p.v || p.x.line - q.x.line)[0], now = c && c.v >= 2 ? c.x : null; if (now) taken.add(now);
      const g = r.link; alerts.push({ t: now ? 'changed' : 'deleted', was: show(r), now: now ? show(Object.assign({ side: s }, now)) : null, open: !g || !settled(g), mate: g ? Array.from(new Set(g.rows.filter(x => x.side !== s || g.type === 'rev').filter(x => x !== r).map(x => x.doc))).slice(0, 5) : [] });
    });
    late.filter(x => !taken.has(x)).forEach(x => alerts.push({ t: 'late', now: show(Object.assign({ side: s }, x)), was: null, open: true, mate: [] }));
    extra.forEach(r => free[s].push(Object.assign({}, r, { side: s })));
  });
  const period = prev.marks.length, old = [], hold = [], say = new Map();
  links.forEach(g => { if (g.rows.some(r => gone.has(r))) return; if (settled(g)) { g.old = g.old || period; g.rows.forEach(r => { r.old = g.old; }); old.push(g); } else if (fixed(g)) hold.push(g); });
  const stay = new Set([].concat(...old.concat(hold).map(g => g.rows))); all.forEach(r => { if (stay.has(r) || gone.has(r)) return; if (!r.link && (r.say || r.done)) say.set(r.side + '|' + r.key, { say: r.say, done: r.done }); free[r.side].push(Object.assign({}, r, { link: null, checked: undefined, done: undefined, say: undefined })); });
  hold.concat(old).forEach(g => { if (g.covers && !g.covers.every(x => old.includes(x) || hold.includes(x))) g.covers = undefined; });
  const order = { deleted: 0, changed: 1, late: 2 }; alerts.sort((x, y) => x.open - y.open || order[x.t] - order[y.t] || Math.abs((y.was || y.now).net) - Math.abs((x.was || x.now).net));
  return { old, hold, free, say, alerts, unseen, moved: stay.size - old.reduce((s, g) => s + g.rows.length, 0) + all.filter(r => !stay.has(r) && !gone.has(r)).length };
}
/* نجمع المعتمد سابقاً والمرحّل ونتيجة المحرك في مطابقة واحدة كاملة، فيبقى الفارق هو فارق الدفترين كله */
function join(k, res) {
  const links = k.old.concat(k.hold, res.links), act = k.hold.reduce((L, g) => L.concat(g.rows), []).concat(res.a, res.b), past = k.old.reduce((L, g) => L.concat(g.rows), []);
  links.forEach(g => g.rows.forEach(r => { r.link = g; })); const old = (x, y) => x.old - y.old || x.date - y.date || x.line - y.line, now = (x, y) => x.date - y.date || x.line - y.line;
  const book = s => past.filter(r => r.side === s).sort(old).concat(act.filter(r => r.side === s).sort(now)).map((r, i) => { r.line = i + 1; return r; }), a = book(0), b = book(1), mirror = new Map(); past.forEach(r => { const m = r.side + r.cur + r.net; if (!mirror.has(m)) mirror.set(m, r); });
  res.open.forEach(r => { // «لم تقيد» بعد فحص ما اعتمدناه سابقاً أيضاً
    const o = mirror.get((1 - r.side) + r.cur + -r.net), s = k.say.get(r.side + '|' + r.key); if (o && r.net) r.checked = { text: r.checked.text.filter(t => !/^المبلغ غير موجود/.test(t)).concat('المبلغ نفسه موجود في ' + o.doc + '، وهو معتمد سابقاً مع حركة أخرى'), doubt: true, late: r.checked.late }; if (s) { if (s.say) r.say = s.say; if (s.done) r.done = true; }
  });
  return { a, b, links, open: res.open, halted: res.halted };
}
/* الفارق وقت الاعتماد، يُكتب في سطر «تمت المطابقة الى هنا» وفي بطاقة الزوج */
function mark(st, to) { const s = I.summary(st), m = { cut: to, cur: {} }; Object.keys(s).forEach(c => { m.cur[c] = { gap: s[c].gap, red: s[c].red, st: s[c].state === 'غير مطابق' ? 0 : s[c].state === 'مطابق بالإجمالي' ? 1 : 2 }; }); return m; }

/* ---------- ما نتعلمه من قرارات المستخدم ---------- */
/* كلمتان مختلفتان في حركتين أكد المستخدم أنهما عملية واحدة. لا نستعملها إلا إذا تكررت مرتين، وكدليل إضافي فقط */
function learn(st, had) {
  const L = {}, taught = []; (had && had.words || []).forEach(w => { L[w.a + ' ' + w.b] = Object.assign({}, w); }); const off = new Set(had && had.off || []), n = [new Map(), new Map()], f = new Map(), P = r => { if (!f.has(r)) f.set(r, I.parse(r.memo)); return f.get(r); };
  [st.a, st.b].forEach((B, i) => B.forEach(r => P(r).words.forEach(w => n[i].set(w, (n[i].get(w) || 0) + 1))));
  st.links.forEach(g => {
    if (g.old || g.type !== 'ok' || g.rows.length !== 2 || !(g.conf === 'user' || (g.done && g.conf !== 'sure'))) return; const [x, y] = g.rows, a = P(x).words, b = P(y).words, rare = (w, i) => w.length > 2 && n[i].get(w) <= Math.max(5, (i ? st.b : st.a).length * 0.02), p = a.filter(w => !b.includes(w) && rare(w, 0)), q = b.filter(w => !a.includes(w) && rare(w, 1)); if (p.length > 2 || q.length > 2) return;
    p.forEach(u => q.forEach(v => { const k = u + ' ' + v; if (off.has(k)) return; taught.push(k); if (L[k]) L[k].n++; else L[k] = { a: u, b: v, n: 1 }; }));
  });
  return { taught, words: Object.values(L).sort((x, y) => y.n - x.n || (x.a < y.a ? -1 : 1)).slice(0, 400), off: Array.from(off) };
}
/* إلغاء الاعتماد يلغي ما تعلمناه منه، حتى لا تُحسب الموافقة نفسها مرتين */
function unlearn(had, taught) { const m = new Map(); (taught || []).forEach(k => m.set(k, (m.get(k) || 0) + 1)); return { words: (had && had.words || []).map(w => Object.assign({}, w, { n: w.n - (m.get(w.a + ' ' + w.b) || 0) })).filter(w => w.n > 0), off: had && had.off || [] }; }
const api = { unlearn, compact, expand, next, join, mark, learn, settled };
if (node) module.exports = api; else root.InterKeep = api;
})(typeof self !== 'undefined' ? self : this);
