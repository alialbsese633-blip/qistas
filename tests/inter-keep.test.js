/* اختبار الحفظ وبدء المطابقة التالية، ببيانات وهمية.  node tests/inter-keep.test.js */
const I = require('../app/inter-engine.js'), V = require('../app/inter-review.js'), K = require('../app/inter-keep.js'); let ok = 0, bad = 0;
const is = (n, a, b) => { const x = JSON.stringify(a), y = JSON.stringify(b); if (x === y) ok++; else { bad++; console.log('✗ ' + n + '\n  ' + x + '\n  ' + y); } };
const row = (doc, date, memo, net) => { const r = { line: 0, id: doc, doc, date, type: '', cur: 'دولار', memo, dr: net > 0 ? net * 1000 : 0, cr: net < 0 ? -net * 1000 : 0 }; r.net = r.dr - r.cr; r.key = [r.id, r.doc, r.date, r.cur, r.net, r.memo].join('|') + '#1'; return r; };
const book = L => L.map((r, i) => Object.assign({}, r, { line: i + 1 }));
const A1 = [row('A1', 100, 'حوالة رقم 55501 سالم', 100), row('A2', 101, 'حوالة رقم 55502 ناصر', 250), row('A3', 105, 'فاتورة شحن رقم 909091', 333)], B1 = [row('B1', 100, 'حوالة رقم 55501 سالم', -100), row('B2', 101, 'حوالة رقم 55502 ناصر', -250), row('B3', 104, 'ايجار مخزن عقد 9911', -47)];
const A2 = [row('A4', 112, 'سداد ايجار مخزن عقد 9911', 47), row('A5', 113, 'حوالة رقم 55503 خالد', 80)], B2 = [row('B4', 111, 'فاتورة شحن رقم 909091', -333), row('B5', 113, 'حوالة رقم 55503 خالد', -80)];
const go = (prev, files, to) => { let g, raw, k; if (!prev) { raw = files.map(L => book(L).filter(r => r.date <= to)); g = I.match(raw[0], raw[1], { keep: true }); } else { k = K.next(prev, files.map(book), to); const m = I.match(k.free[0], k.free[1], { keep: true }); g = K.join(k, m); raw = [0, 1].map(s => k.old.concat(k.hold).reduce((L, x) => L.concat(x.rows.filter(r => r.side === s)), []).concat(k.free[s])); } is('فحص المحرك', I.check(g, raw[0], raw[1]), []); return Object.assign(V.pack(g), { to, from: 100, cut: 0, marks: prev ? prev.marks : [], alerts: k ? k.alerts : [], unseen: k && k.unseen }); };
const seal = (p, ops) => { const st = V.open(p, ops || []), l = K.learn(st, null); return K.expand(JSON.parse(JSON.stringify(K.compact(Object.assign(V.pack(st), { taught: l.taught, to: p.to, from: p.from, cut: 0, alerts: p.alerts, marks: p.marks.concat(K.mark(st, p.to)) }))))); };
const state = p => { const st = V.open(p, []); return Object.fromEntries(st.all.map(r => [r.doc, r.old ? 'old' : r.link ? r.link.type + ':' + r.link.rows.filter(x => x !== r).map(x => x.doc) : 'red'])); };

const p1 = go(null, [A1, B1], 110), s1 = seal(p1);
is('الأولى', state(p1), { A1: 'ok:B1', A2: 'ok:B2', A3: 'red', B1: 'ok:A1', B2: 'ok:A2', B3: 'red' }); is('الفارق وقتها', s1.marks, [{ cut: 110, cur: { دولار: { gap: 286000, red: 2, st: 0 } } }]);
is('القراءة بعد الحفظ', JSON.stringify(V.pack(V.open(s1, []))), JSON.stringify(V.pack(V.open(p1, []))));
const p2 = go(s1, [A1.concat(A2), B1.concat(B2)], 120);
is('المعلّق طابق الجديد', state(p2), { A1: 'old', A2: 'old', A3: 'ok:B4', A4: 'ok:B3', A5: 'ok:B5', B1: 'old', B2: 'old', B3: 'ok:A4', B4: 'ok:A3', B5: 'ok:A5' }); is('بلا تنبيهات', p2.alerts, []); is('الفارق صفر', I.summary(V.open(p2, [])).دولار.gap, 0);
const st2 = V.open(p2, []), old = st2.all.find(r => r.doc === 'A1'); is('المعتمد لا يُفك', V.act(st2, { t: 'cut', rows: V.ids(old.link) }), 'هذه الحركة معتمدة في مطابقة سابقة'); is('ولا يُسأل عنه', V.needs(st2, 'دولار').look.length + V.needs(st2, 'دولار').info.filter(x => x.g.old).length, 0);
const s2 = seal(p2), p3 = go(s2, [A1.concat(A2, [row('A6', 125, 'حوالة رقم 55509', 10)]), B1.concat(B2)], 130); is('الثالثة تحفظ رقم كل فترة', V.open(p3, []).all.filter(r => r.side === 0).map(r => r.old || 0), [1, 1, 2, 2, 2, 0]); is('علامتان', p3.marks.map(m => m.cut), [110, 120]);
/* الكشف الجديد يبدأ بعد المعتمد */
const half = go(s1, [A2, B2], 120); is('كشف من بعد التاريخ', [half.alerts, half.unseen, state(half)], [[], 6, state(p2)]);
/* تغيّر بعد الاعتماد */
const A0 = row('A0', 99, 'رسوم 808081', 3), B0 = row('B0', 99, 'رسوم 808081', -3), s0 = seal(go(null, [[A0].concat(A1), [B0].concat(B1)], 110));
const X = [[A0].concat(A1.filter(r => r.doc !== 'A1')).concat(A2, [row('A9', 103, 'قيد متأخر', 5)]), [B0].concat(B1.filter(r => r.doc !== 'B2'), [row('B2', 101, 'حوالة رقم 55502 ناصر', -260)], B2)], t = go(s0, X, 120);
is('حذف وتغيير وإضافة', t.alerts.map(a => [a.t, a.open, a.was && a.was.doc, a.now && a.now.net, a.mate]), [['deleted', false, 'A1', null, ['B1']], ['changed', false, 'B2', -260000, ['A2']], ['late', true, null, 5000, []]]); is('مقابل المحذوف رجع', state(t).B1, 'red'); is('والفارق فارق الكشفين', I.summary(V.open(t, [])).دولار.gap, X[0].concat(X[1]).reduce((s, r) => s + r.net, 0));
const later = go(s0, [[A0].concat(A1.filter(r => r.doc !== 'A1'), [row('A1', 140, 'حوالة رقم 55501 سالم', 100)], A2), [B0].concat(B1, B2)], 120); is('قيد نُقل إلى تاريخ لاحق: تغيّر، لا حُذف', later.alerts.map(a => [a.t, a.now && a.now.date]), [['changed', 140]]); is('ولا يدخل قبل تاريخه', state(later).A1, undefined);
/* المعلّق يحمل ملاحظة المستخدم */
const note = V.open(p1, []), a3 = note.all.find(r => r.doc === 'A3'); V.act(note, { t: 'note', rows: [V.id(a3)], text: 'اسأل المخزن' }); is('الملاحظة تُرحّل', V.open(go(seal(p1, note.ops), [A1, B1], 115), []).all.find(r => r.doc === 'A3').say, 'اسأل المخزن');
/* التعلم */
const la = [row('C1', 100, 'صرف الغافري', 71), row('C2', 101, 'صرف مبارك', 91)], lb = [row('D1', 108, 'قبض بلعرب', -71), row('D2', 101, 'قبض مبارك', -91)], lp = go(null, [la, lb], 110), ls = V.open(lp, []), gg = ls.all.find(r => r.doc === 'C1'), hh = ls.all.find(r => r.doc === 'D1');
if (gg.link) V.act(ls, { t: 'yes', rows: V.ids(gg.link) }); else V.act(ls, { t: 'tie', rows: [V.id(gg), V.id(hh)] }); const l1 = K.learn(ls, null), w = l1.words.find(x => x.b === 'بلعرب'); is('تعلم كلمتين', !!w && w.n, 1); const l2 = K.learn(ls, l1); is('تكررت', l2.words.find(x => x.b === 'بلعرب').n, 2); is('إلغاء الاعتماد يرجعها', K.unlearn(l2, l2.taught).words, l1.words); is('المحذوفة لا ترجع', K.learn(ls, { words: [], off: [w.a + ' ' + w.b] }).words.some(x => x.b === 'بلعرب' && x.a === w.a), false);
const ma = [row('C1', 100, 'صرف الغافري', 71), row('C2', 100, 'صرف الحارثي', 71)], mb = [row('D1', 100, 'قبض بلعرب', -71), row('D2', 100, 'قبض المعمري', -71)], hint = I.match(book(ma), book(mb), { keep: true, learn: [{ a: 'الغافري', b: 'بلعرب' }].map(x => ({ a: I.parse(x.a).words[0], b: I.parse(x.b).words[0] })) }), c1 = hint.a[0]; is('المتعلَّم يرجّح المقابل الصحيح', c1.link && c1.link.rows.map(r => r.doc), ['C1', 'D1']);
let e = ''; try { K.expand({ v: 9 }); } catch (x) { e = x.message; } is('إصدار أحدث', e, 'هذه المطابقة محفوظة بإصدار أحدث. حدّث الصفحة');
/* الرصيد الافتتاحي المعتمد لا يظهر كأنه حُذف في المطابقة التالية */
const open0 = Object.assign(row('رصيد', 100, 'الرصيد الافتتاحي', -100), { type: 'opening' }), oa = [row('P1', 90, 'سلفة قديمة 1212', 100)], ob = [open0, row('Q2', 101, 'حوالة رقم 55502 ناصر', -20)], oc = [row('P2', 101, 'حوالة رقم 55502 ناصر', 20)];
const o1 = seal(go(null, [oa.concat(oc), ob], 110)), o2 = go(o1, [oa.concat(oc), ob.slice(1)], 120); is('بلا تنبيه ولا فارق', [o2.alerts, I.summary(V.open(o2, [])).دولار.gap], [[], 0]);
console.log('نجح ' + ok + '، فشل ' + bad); process.exitCode = bad ? 1 : 0;
