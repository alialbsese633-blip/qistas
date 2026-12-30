/* قرارات المستخدم فوق نتيجة محرك الجواري. منطق خالص بلا واجهة.
   نحفظ نتيجة المحرك كما هي، ونعيد تطبيق القرارات عليها بالترتيب. فالتراجع هو حذف آخر قرار، والمحرك لا يغيّر قراراً أبداً.
   القرارات: yes موافقة، cut فك ربط، tie ربط يدوي، note ملاحظة. كل قرار يحمل مفاتيح حركاته لا أرقام صفوفها */
(function (root) {
'use strict';
const node = typeof module !== 'undefined' && module.exports, R = node ? require('./inter-read.js') : root.InterRead, I = node ? require('./inter-engine.js') : root.Inter;
const id = r => r.side + '|' + r.key, total = L => L.reduce((s, r) => s + r.net, 0), uniq = L => Array.from(new Set(L)), docs = L => { const u = uniq(L.map(r => r.doc || 'بدون رقم')); return u.slice(0, 4).join(' و') + (u.length > 4 ? ' و' + (u.length - 4) + ' غيرها' : ''); };
const side = (L, s) => L.filter(r => r.side === s), many = (n, one, two, few, lot) => (n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + lot), moves = n => many(n, 'حركة واحدة', 'حركتان', 'حركات', 'حركة');

/* النتيجة تنتقل من الخلفية إلى الصفحة دون الحقول التي يحتاجها المحرك وحده */
function pack(res) {
  const all = res.a.concat(res.b), at = new Map(all.map((r, i) => [r, i])), ln = new Map(res.links.map((g, i) => [g, i]));
  return { n: res.a.length, halted: res.halted, rows: all.map(r => ({ line: r.line, id: r.id, type: r.type, doc: r.doc, date: r.date, memo: r.memo, cur: r.cur, dr: r.dr, cr: r.cr, net: r.net, key: r.key, side: r.side, checked: r.link ? undefined : r.checked, done: r.done || undefined, say: r.say || undefined, old: r.old })), links: res.links.map(g => ({ type: g.type, kind: g.kind, conf: g.conf, why: g.why, sum: g.sum, note: g.note, month: g.month, detail: g.detail, done: g.done || undefined, say: g.say || undefined, old: g.old, rows: g.rows.map(r => at.get(r)), covers: g.covers ? g.covers.map(x => ln.get(x)) : undefined })) };
}
function open(p, ops) { const all = p.rows.map(r => Object.assign({}, r)), st = { a: all.slice(0, p.n), b: all.slice(p.n), all, base: p, byId: new Map(all.map(r => [id(r), r])), halted: p.halted, ops: (ops || []).slice(), links: [], open: [], skipped: [] }; build(st); return st; }
function build(st) {
  st.all.forEach((r, i) => { const o = st.base.rows[i]; r.link = null; r.done = !!o.done; r.say = o.say || ''; r.checked = o.checked; });
  const L = st.base.links.map(g => Object.assign({}, g, { rows: g.rows.map(i => st.all[i]), done: !!g.done, say: g.say || '' })); L.forEach(g => { if (g.covers) g.covers = g.covers.map(i => L[i]); g.rows.forEach(r => { r.link = g; }); });
  st.links = L; st.skipped = []; st.ops.forEach(o => { const why = apply(st, o); if (why) st.skipped.push({ op: o, why }); });
  // قيد تسوية أو مصاريف كان فرقها يساوي فروقاً معينة: إذا تغيّر واحد منها فلم يعد التفسير صحيحاً
  st.links.forEach(g => { if (!g.covers || g.covers.every(x => st.links.includes(x))) return; g.covers = undefined; g.done = false; g.note = 'تغيّرت الفروق التي كانت تفسره، فراجعه'; if (g.kind === 'settle') g.why = 'قيد تسوية. ' + g.note; g.conf = 'maybe'; });
  st.links.forEach((g, i) => { g.id = i + 1; }); st.open = st.all.filter(r => !r.link); return st;
}
/* إخراج حركات من روابطها. مجموعة المصاريف تبقى بما بقي فيها، وأي ربط آخر ينفك كله */
function release(st, rows) {
  const out = new Set(rows);
  uniq(rows.map(r => r.link).filter(Boolean)).forEach(g => {
    const rest = g.rows.filter(r => !out.has(r)), gone = rest.length && g.kind === 'pool' && new Set(rest.map(r => r.side)).size === 2 ? g.rows.filter(r => out.has(r)) : g.rows;
    gone.forEach(r => { const o = g.rows.filter(x => x !== r && (g.type === 'rev' || x.side !== r.side)); r.link = null; r.checked = { text: [g.kind === 'pool' ? 'كانت ضمن المصاريف المجمعة لشهر ' + g.month + ' وأخرجتها أنت' : 'كانت مربوطة مع ' + (docs(o) || 'لا شيء') + ' وفككت الربط أنت'], doubt: true, late: false }; });
    if (gone === g.rows) { st.links.splice(st.links.indexOf(g), 1); return; }
    g.rows = rest; g.sum = total(rest); g.detail = false; g.done = false; g.covers = undefined; const even = Math.abs(g.sum) <= I.TOL; g.type = even ? 'ok' : 'pool'; g.conf = even ? 'likely' : 'maybe'; g.note = even ? 'مطابق بالإجمالي' : ''; g.why = 'مصاريف مجمعة شهر ' + g.month + ' بعد أن أخرجت منها ' + moves(gone.length) + (even ? '، والمجموعان متساويان' : '، وفيها فرق');
  });
}
/* هل يمكن ربط هذه الحركات معاً، وماذا تكون: ok أو diff أو rev */
function judge(rows) {
  const sum = total(rows), a = side(rows, 0), b = side(rows, 1), base = { sum, a: total(a), b: total(b), na: a.length, nb: b.length }, no = why => Object.assign(base, { type: null, why });
  if (rows.length < 2) return no('اختر حركتين أو أكثر'); if (new Set(rows.map(r => r.cur)).size > 1) return no('لا يمكن ربط عملتين مختلفتين');
  if (a.length && b.length) return Object.assign(base, Math.abs(sum) <= I.TOL ? { type: 'ok', why: 'المجموع صفر' } : { type: 'diff', why: 'فيها فرق مبلغ' });
  return sum === 0 ? Object.assign(base, { type: 'rev', why: 'قيود متقابلة داخل الشركة نفسها' }) : no('كلها من شركة واحدة ومجموعها ليس صفراً. اختر من الشركة الأخرى أيضاً');
}
function apply(st, o) {
  const rows = o.rows.map(k => st.byId.get(k)); if (!rows.length || rows.some(r => !r)) return 'حركة في هذا القرار لم تعد موجودة في الملف';
  if (rows.some(r => r.old)) return 'هذه الحركة معتمدة في مطابقة سابقة';
  const g = rows[0].link, whole = g && g.rows.length === rows.length && rows.every(r => r.link === g);
  if (o.t === 'yes') { if (whole) g.done = true; else if (!g && rows.length === 1) rows[0].done = true; else return 'تغيّر الربط الذي وافقت عليه'; return ''; }
  if (o.t === 'cut') { if (rows.some(r => !r.link)) return 'الربط غير موجود'; release(st, rows); return ''; }
  if (o.t === 'note') { if (whole) g.say = o.text; else if (rows.length === 1) rows[0].say = o.text; else return 'تغيّر الربط الذي كتبت عليه الملاحظة'; return ''; }
  if (o.t === 'tie') {
    const j = judge(rows); if (!j.type) return j.why; if (j.type === 'diff' && !o.diff) return 'لم تؤكد أنه فرق مبلغ'; release(st, rows);
    const n = { type: j.type, conf: 'user', kind: j.type === 'rev' ? 'user' : undefined, why: 'ربطتها أنت يدوياً', sum: j.sum, note: '', rows: side(rows, 0).concat(side(rows, 1)), done: true, say: '' }; n.rows.forEach(r => { r.link = n; }); st.links.push(n); return '';
  }
  return 'قرار غير معروف';
}
/* ينفّذ قراراً أو أكثر كخطوة واحدة. إذا تعذّر واحد منها نرجع كما كنا ونقول السبب */
function act(st, list) {
  const L = [].concat(list), step = (st.ops.length ? st.ops[st.ops.length - 1].step : 0) + 1, keep = st.ops.length, was = st.skipped.length; st.ops = st.ops.concat(L.map(o => Object.assign({}, o, { step }))); build(st);
  if (st.skipped.length > was) { const why = st.skipped[st.skipped.length - 1].why; st.ops = st.ops.slice(0, keep); build(st); return why; } return '';
}
function undo(st) { if (!st.ops.length) return false; const s = st.ops[st.ops.length - 1].step; st.ops = st.ops.filter(o => o.step !== s); build(st); return true; }
const ids = x => (x.rows ? x.rows : [x]).map(id);
/* الروابط التي ستنفك إذا ربطنا هذه الحركات معاً، لنسأل المستخدم قبل ذلك */
const breaks = rows => uniq(rows.map(r => r.link).filter(Boolean)).filter(g => !(g.kind === 'pool'));

/* ---------- ما يحتاج نظر المستخدم ---------- */
/* look: لا نعتمده دون موافقة. info: مرجّح، للاطلاع. الترتيب من الأكبر مبلغاً */
function needs(st, cur) {
  const look = [], info = [], big = L => L.reduce((m, r) => Math.max(m, Math.abs(r.net)), 0);
  st.links.forEach(g => { if (g.old || g.done || g.conf === 'user' || (cur && g.rows[0].cur !== cur)) return; if (g.conf === 'maybe' || (g.type === 'diff' && g.note)) look.push({ g, rows: g.rows, size: g.kind === 'pool' ? Math.abs(g.sum) : big(g.rows) }); else if (g.conf === 'likely') info.push({ g, rows: g.rows, size: big(g.rows) }); });
  st.open.forEach(r => { if (!r.done && r.checked && r.checked.doubt && (!cur || r.cur === cur)) look.push({ r, rows: [r], size: Math.abs(r.net) }); });
  const by = (x, y) => y.size - x.size || (id(x.rows[0]) < id(y.rows[0]) ? -1 : 1); return { look: look.sort(by), info: info.sort(by) };
}
/* سؤال واحد بنعم أو لا */
function question(x, S) {
  if (x.r) return 'هل هي فعلاً لم تقيد في ' + S[1 - x.r.side] + '؟'; const g = x.g;
  if (g.kind === 'pool') return g.type === 'ok' ? 'المجموعان متساويان دون مطابقة كل سند. هل تعتمدها بالإجمالي؟' : 'هل هذا الفرق هو سبب اختلاف مصاريف شهر ' + g.month + '؟';
  if (g.kind === 'opening') return 'هل هذا الفرق بين الرصيد الافتتاحي وما قبله صحيح؟'; if (g.kind === 'settle') return 'هل هذا قيد تسوية لفروق الشهر؟'; if (g.type === 'diff') return g.rows.length === 2 ? 'هل هما عملية واحدة ومبلغ إحداهما خطأ؟' : 'هل هذه عملية واحدة وفيها فرق؟';
  if (g.type === 'rev') return 'هل هذه القيود تلغي بعضها داخل ' + S[g.rows[0].side] + '؟'; return g.rows.length === 2 ? 'هل هاتان الحركتان عملية واحدة؟' : 'هل هذه الحركات عملية واحدة؟';
}

/* ---------- اشرح لي ---------- */
/* قوالب ثابتة من بيانات الربط، لا نص مولّد. S أسماء الشركتين */
function explain(x, S) {
  const m = n => R.money(Math.abs(n)), g = x.rows ? x : x.link, out = [], cur = (x.rows ? x.rows[0] : x).cur, dir = r => (r.net < 0 ? 'دائن' : 'مدين');
  if (!g) { out.push(x.doc + ' مقيد في دفاتر ' + S[x.side] + ' ' + dir(x) + ' بمبلغ ' + m(x.net) + ' ' + cur + '، ولم أجد مقابله في دفاتر ' + S[1 - x.side] + '.'); if (x.checked) out.push('ماذا فحصت: ' + x.checked.text.join('. ') + '.'); return out; }
  const a = side(g.rows, 0), b = side(g.rows, 1), part = (L, s) => (L.length === 1 ? L[0].doc : moves(L.length)) + ' في دفاتر ' + S[s] + ' بصافي ' + (total(L) < 0 ? 'دائن ' : 'مدين ') + m(total(L)) + ' ' + cur;
  if (g.kind === 'settle') out.push(g.rows[0].doc + ' قيد تسوية في دفاتر ' + S[g.rows[0].side] + ' بمبلغ ' + m(g.sum) + ' ' + cur + '.'); else if (g.type === 'rev') out.push(docs(g.rows) + ' كلها في دفاتر ' + S[g.rows[0].side] + ' وتلغي بعضها، فمجموعها صفر. لا تؤثر على الفارق، لكنها غير موجودة عند ' + S[1 - g.rows[0].side] + '.'); else if (a.length && b.length) out.push(part(a, 0) + '، يقابله ' + part(b, 1) + '.'); else out.push('مبلغ كسور صغير جداً في دفاتر ' + S[g.rows[0].side] + '.');
  if (g.type === 'diff' && a.length && b.length) out.push('الفرق بينهما ' + m(g.sum) + ' ' + cur + '. لا نستطيع أن نقول أي الشركتين كتبت المبلغ خطأ، فارجع إلى المستند.'); if (g.kind === 'pool' && g.type === 'pool') out.push('الفرق بين المجموعين ' + m(g.sum) + ' ' + cur + '.');
  out.push('سبب الربط: ' + g.why + '.'); if (g.conf === 'maybe' && g.type === 'ok' && g.kind !== 'pool' && !g.done) out.push('الدليل ضعيف: المبلغ متساوٍ، لكن لا يوجد مرجع أو بيان يؤكد أنها عملية واحدة. لذلك نسألك قبل اعتمادها.'); if (g.covers) out.push('الفروق المقصودة: ' + g.covers.map(d => docs(d.rows) + ' (' + m(d.sum) + ')').join('، ') + '.'); if (g.note) out.push('انتبه: ' + g.note + '.'); if (g.done && g.conf !== 'user') out.push('وافقت عليه.'); return out;
}
/* من أين جاء كل سطر في الخلاصة. المجموع هنا محسوب من الحركات نفسها */
function lines(st, cur, S) {
  const L = st.links.filter(g => g.rows[0].cur === cur), o = s => st.open.filter(r => r.cur === cur && r.side === s), t = (k, f) => L.filter(g => g.type === k && (!f || f(g))), sum = X => X.reduce((s, x) => s + (x.rows ? total(x.rows) : x.net), 0), row = (k, text, items) => ({ k, text, items, sum: sum(items) });
  const frac = t('ok', g => total(g.rows) !== 0), out = [row('red0', 'لم تقيد في ' + S[1], o(0)), row('red1', 'لم تقيد في ' + S[0], o(1)), row('open', 'فرق الرصيد الافتتاحي', t('diff', g => g.kind === 'opening')), row('diff', 'فروق مبالغ', t('diff', g => g.kind !== 'opening')), row('pool', 'فرق المصاريف المجمعة', t('pool')), row('rev', 'قيود متقابلة داخل الشركة نفسها', t('rev', g => !g.old)), row('ok', 'كسور داخل الحركات المطابقة', frac)]; return { rows: out, gap: total(st.all.filter(r => r.cur === cur)), sum: out.reduce((s, x) => s + x.sum, 0) };
}
/* بحث واحد في الطرفين: مبلغ أو رقم أو أي كلمات من البيان */
function finder(q) {
  const s = R.norm(q).trim(); if (!s) return () => true; const n = /^-?[\d,]+(\.\d*)?$/.test(s) ? s.replace(/[-,]/g, '') : '', w = s.split(' ').filter(Boolean);
  return r => { if (n && (String(Math.abs(r.net) / 1000) === String(+n) || (n.length > 3 && !n.includes('.') && String(Math.floor(Math.abs(r.net) / 1000)).startsWith(n)))) return true; const t = r.flat || (r.flat = R.norm(r.doc + ' ' + r.memo)); return w.every(x => t.includes(x)); };
}
const api = { pack, open, act, undo, ids, id, judge, breaks, needs, question, explain, lines, finder, docs, moves, side, total };
if (node) module.exports = api; else root.InterReview = api;
})(typeof self !== 'undefined' ? self : this);
