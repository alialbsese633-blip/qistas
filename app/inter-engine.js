/* محرك مطابقة الجواري بين شركتين. منطق خالص بلا واجهة.
   الحركة المطابقة: صافي (أ) + صافي (ب) = صفر، وبنفس العملة. تساوي المبلغ وحده ليس دليلاً.
   نولّد كل الروابط الممكنة مع أدلتها، ثم نختار أفضل مجموعة لا تتعارض. لا نحجز أول مبلغ مساوٍ. */
(function (root) {
'use strict';
const R = typeof module !== 'undefined' && module.exports ? require('./inter-read.js') : root.InterRead;
const TOL = 10; // فرق التقريب المقبول 0.01، ويظهر مجموعه في سطر الكسور

/* ---------- فهم البيان ---------- */
const MONTHS = ['يناير', 'فبراير', 'مارس', 'ابريل', 'مايو', 'يونيو', 'يوليو', 'اغسطس', 'سبتمبر', 'اكتوبر', 'نوفمبر', 'ديسمبر'];
const TYPES = {
  salary: /راتب|مرتب|رواتب|معاش/, bonus: /حافز|حوافز|اكراميه|اكراميات/, advance: /سلفه|سلفيه/, rent: /ايجار|اجار/, fee: /عموله|عمولات/, fuel: /بترول|ديزل|وقود|محروقات|نفطي|مشتقات/,
  porter: /حماله|حمول|تحميل|حما[ءئي]ل/, freight: /(^| )نقل/, repair: /تصليح|اصلاح|صيانه|قطع غيار|بنشر/, travel: /سفر|تذاكر/, fx: /سعر صرف|الي دولار|مصارفه/
};
const REVERSE = /عكس|الغا|معالجه|تصحيح|بالغلط|بالخطا|تكرار|مكرر/;
const STOP = new Set('من الي الى في على علي عن مع ع لكم عليكم مقابل بموجب حسب بحسب قيد رقم رقمه مبلغ حساب الحساب حسابنا حسابكم الاخ الاخوه نظر نضر تاريخ ت شهر لشهر سند اشعار قبض فاتوره ف دفعه م ر ي س ح ش ص شركه طرف المرفق مرفق و او تم ان ما'.split(' '));
const bare = w => w.replace(/^(وال|بال|لل|ال)(?=.{3})/, '');
/* يقسم البيان إلى حقول: مراجع، أشهر، تواريخ، مبالغ مكتوبة، نوع العملية، كلمات */
function parse(memo) {
  let s = ' ' + R.norm(memo).replace(/(\d),(?=\d{3}(?!\d))/g, '$1').replace(/([\u0621-\u064a])(?=\d)|(\d)(?=[\u0621-\u064a])/g, '$1$2 ') + ' ';
  const f = { refs: new Set(), months: new Set(), days: [], amounts: [], types: new Set(), words: [], reverse: REVERSE.test(s) };
  s = s.replace(/(^|[^\d.])(\d{1,2})\s*[-\/\\]\s*(\d{1,2})(?:\s*[-\/\\]\s*(20\d\d|\d\d))?(?![\d.])/g, (all, p, d, m) => { if (+d < 1 || +d > 31 || +m < 1 || +m > 12) return all; f.days.push([+d, +m]); return p + ' '; });
  MONTHS.forEach((n, i) => { if (s.includes(n)) { f.months.add(i + 1); s = s.split(n).join(' '); } });
  s = s.replace(/شهر\s+(\d{1,2})(?!\d)/g, (all, m) => { if (+m >= 1 && +m <= 12) f.months.add(+m); return ' شهر '; });
  s = s.replace(/(^|\D)20[2-3]\d(?!\d)/g, '$1 ');
  s = s.replace(/(سعر\s*(?:ال)?صرف|صرف|[*×x])\s*(\d+(?:\.\d+)?)(?![\d])/g, (all, w, n) => (w === 'صرف' && !n.includes('.') ? all : w + ' '));
  s = s.replace(/(\d+(?:\.\d+)?)\s*(الف)?\s*(ريال|ر ?\.? ?[سيع](?![\u0621-\u064a])|سعودي|يمني|عماني|دولار|درهم)/g, (all, n, k) => { f.amounts.push(Math.round(n * (k ? 1e6 : 1e3))); return ' '; });
  s = s.replace(/(\d+(?:\.\d+)?)\s*الف(?![\u0621-\u064a])/g, (all, n) => { f.amounts.push(Math.round(n * 1e6)); return ' '; });
  s = s.replace(/مبلغ\s*(\d+(?:\.\d+)?)/g, (all, n) => { f.amounts.push(Math.round(n * 1e3)); return ' '; }).replace(/\d+\.\d+/g, ' ');
  (s.match(/\d{3,}/g) || []).forEach(n => { const r = n.replace(/^0+/, ''); if (r.length >= 3) f.refs.add(r); });
  for (const k in TYPES) if (TYPES[k].test(s)) f.types.add(k);
  f.words = Array.from(new Set((s.match(/[\u0621-\u064a]+|[a-z]+/g) || []).filter(w => w.length > 1 && !STOP.has(w)).map(bare)));
  f.flat = s.replace(/[^\u0621-\u064aa-z0-9]+/g, ' ').trim();
  return f;
}
const tail = doc => (R.plain(doc).match(/(\d+)\D*$/) || ['', ''])[1].replace(/^0+/, '');

/* ---------- الأدلة ---------- */
/* وزن المرجع والكلمة من ندرتهما: رقم في حركتين دليل قوي، ورقم في ثمانين حركة لا قيمة له */
function weigh(sides) {
  const refs = new Map(), words = new Map(), docs = sides.map(() => new Map()), amts = new Map(); let n = 0;
  sides.forEach((rows, i) => {
    const seenDoc = new Map();
    rows.forEach(r => {
      n++; r.f = parse(r.memo); r.tail = tail(r.doc);
      const bag = seenDoc.get(r.doc) || seenDoc.set(r.doc, new Set()).get(r.doc); // المرجع المكرر داخل القيد الواحد يُعد مرة
      r.f.refs.forEach(t => { if (bag.has(t)) return; bag.add(t); const c = refs.get(t) || refs.set(t, [0, 0]).get(t); c[i]++; });
      r.f.words.forEach(w => words.set(w, (words.get(w) || 0) + 1));
      if (r.tail.length >= 3) { const L = docs[i].get(r.tail) || docs[i].set(r.tail, []).get(r.tail); L.push(r); }
      const k = i + r.cur + (i ? -r.net : r.net); amts.set(k, (amts.get(k) || 0) + 1);
    });
  });
  // كلمتان ملتصقتان (مثل: سندقبض) تُفصلان إذا كانت كل واحدة منهما كلمة معروفة في الكشفين
  const cut = new Map(), split = w => { if (cut.has(w)) return cut.get(w); let out = null; if (w.length >= 6) for (let i = 3; i <= w.length - 3 && !out; i++) { const u = bare(w.slice(0, i)), v = bare(w.slice(i)); if (u.length > 2 && v.length > 2 && (words.get(u) || 0) >= 5 && (words.get(v) || 0) >= 5 && words.get(w) < Math.min(words.get(u), words.get(v)) * 3) out = [u, v]; } cut.set(w, out); return out; };
  sides.forEach(rows => rows.forEach(r => { if (r.f.words.some(split)) r.f.words = Array.from(new Set([].concat(...r.f.words.map(w => split(w) || [w])))); }));
  const idf = w => Math.log(1 + Math.max(n, 1000) / (words.get(w) || 1)); // كشف من أسطر قليلة لا يجعل كل كلمة شائعة
  sides.forEach(rows => rows.forEach(r => { r.f.norm = Math.sqrt(r.f.words.reduce((s, w) => s + idf(w) ** 2, 0)); }));
  const refScore = t => { const c = refs.get(t) || [0, 0]; return (t.length >= 4 ? 10 : 5) / Math.sqrt(Math.max(1, c[0]) * Math.max(1, c[1])); };
  return { refs, words, docs, amts, idf, refScore };
}
const figures = n => String(Math.abs(n)).replace(/0+$/, '').length; // 70,000 رقم واحد، و71,385 خمسة أرقام
const disjoint = (a, b) => a.size && b.size && !Array.from(a).some(x => b.has(x));
/* كل الأدلة على أن الحركتين عملية واحدة، مع السبب بالعربي */
function evidence(a, b, W) {
  const why = [], against = []; let e = 0, strong = false;
  const shared = Array.from(a.f.refs).filter(t => b.f.refs.has(t)).map(t => [t, W.refScore(t)]).sort((x, y) => y[1] - x[1] || (x[0] < y[0] ? -1 : 1));
  if (shared.length) { const s = Math.min(14, shared.reduce((n, x) => n + x[1], 0)); e += s; if (s >= 1) why.push('مرجع مشترك ' + shared.filter(x => x[1] >= 1).slice(0, 3).map(x => x[0]).join(' و ')); if (s >= 4.5) strong = true; }
  if (a.doc && a.doc === b.doc && /\D/.test(a.doc)) { e += 10; strong = true; why.push('القيد نفسه في الدفترين'); }
  else for (const [x, y] of [[a, b], [b, a]]) if (y.tail.length >= 5 && x.f.refs.has(y.tail) && !y.f.refs.has(y.tail)) { e += 8; strong = true; why.push('البيان يذكر رقم القيد ' + y.doc); }
  let dot = 0, common = 0; const bw = new Set(b.f.words); a.f.words.forEach(w => { if (bw.has(w)) { const v = W.idf(w); dot += v * v; common += v; } });
  const sim = a.f.norm && b.f.norm ? dot / (a.f.norm * b.f.norm) : 0;
  if (a.f.flat && a.f.flat === b.f.flat) { e += Math.min(12, 6 + common / 3); why.push('البيان نفسه'); if (common >= 8) strong = true; }
  else if (sim >= 0.3) { e += sim * Math.min(10, common / 2); if (sim >= 0.8) { why.push('بيان متطابق تقريباً'); if (common >= 14) strong = true; } else why.push('بيان متشابه'); }
  else if (common >= 4) e += Math.min(3, common / 4); // كلمات مشتركة قليلة داخل بيانين طويلين
  const gap = Math.abs(a.date - b.date); e += gap === 0 ? 3 : gap <= 3 ? 2 : gap <= 10 ? 1 : gap <= 31 ? 0 : -Math.min(6, (gap - 31) / 15);
  why.push(gap ? 'فارق ' + (gap === 1 ? 'يوم واحد' : gap === 2 ? 'يومين' : gap <= 10 ? gap + ' أيام' : gap + ' يوماً') : 'نفس التاريخ');
  const only = W.amts.get('0' + a.cur + a.net) === 1 && W.amts.get('1' + b.cur + -b.net) === 1, fig = figures(a.net);
  if (only) { e += Math.min(5, 1 + fig * 0.8); why.push('المبلغ لم يتكرر في الدفترين'); }
  if (W.learn && !shared.length) { const k = a.f.words.find(w => W.learn.has(w) && b.f.words.some(x => W.learn.get(w).has(x))); if (k) { e += 2.5; why.push('كلمة أكدتها سابقاً: ' + k + ' = ' + b.f.words.find(x => W.learn.get(k).has(x))); } }
  if (a.net + b.net !== 0) { e -= 2; why.push('فرق كسور 0.01'); }
  if (disjoint(a.f.months, b.f.months)) { e -= 4; against.push('الشهر مختلف'); }
  if (disjoint(a.f.types, b.f.types)) { e -= 4; against.push('نوع العملية مختلف'); }
  if (!shared.length && a.f.refs.size && b.f.refs.size && !strong) { e -= 1; against.push('مراجع مختلفة'); }
  if (against.length) strong = strong && e >= 12;
  return { e, strong, sim, gap, only, fig, why, against };
}

/* ---------- التوزيع الأمثل ---------- */
/* Hungarian على مجموع الأدلة، مع السماح ببقاء الحركة بلا ربط */
function best(score) {
  const n = score.length, k = score[0].length, m = k + n, INF = 1e15, BAN = 1e7;
  const cost = (i, j) => (j < k ? (score[i][j] > 0 ? -score[i][j] : BAN) : 0);
  const u = new Array(n + 1).fill(0), v = new Array(m + 1).fill(0), p = new Array(m + 1).fill(0), way = new Array(m + 1).fill(0);
  for (let i = 1; i <= n; i++) {
    p[0] = i; let j0 = 0; const minv = new Array(m + 1).fill(INF), used = new Array(m + 1).fill(false);
    do {
      used[j0] = true; const i0 = p[j0]; let delta = INF, j1 = 0;
      for (let j = 1; j <= m; j++) if (!used[j]) { const c = cost(i0 - 1, j - 1) - u[i0] - v[j]; if (c < minv[j]) { minv[j] = c; way[j] = j0; } if (minv[j] < delta) { delta = minv[j]; j1 = j; } }
      for (let j = 0; j <= m; j++) if (used[j]) { u[p[j]] += delta; v[j] -= delta; } else minv[j] -= delta;
      j0 = j1;
    } while (p[j0] !== 0);
    do { const j1 = way[j0]; p[j0] = p[j1]; j0 = j1; } while (j0);
  }
  const out = new Array(n).fill(-1); for (let j = 1; j <= k; j++) if (p[j] && score[p[j] - 1][j - 1] > 0) out[p[j] - 1] = j - 1; return out;
}

/* ---------- المحرك ---------- */
/* ترتيب ثابت لا يعتمد على ترتيب الأسطر في الملف، حتى تعطي الملفات نفسها النتيجة نفسها دائماً */
const order = (x, y) => x.date - y.date || (x.cur < y.cur ? -1 : x.cur > y.cur ? 1 : 0) || Math.abs(x.net) - Math.abs(y.net) || (x.key < y.key ? -1 : x.key > y.key ? 1 : 0);
const total = L => L.reduce((s, r) => s + r.net, 0);
/* A و B: حركات الدفترين كما خرجت من القارئ */
function match(A, B, opt) {
  opt = opt || {};
  const sides = [A, B].map((rows, i) => rows.map(r => Object.assign({}, r, { side: i, link: null })).sort(order)), W = weigh(sides), links = [], all = sides[0].concat(sides[1]);
  if (opt.learn && opt.learn.length) { W.learn = new Map(); opt.learn.forEach(x => (W.learn.get(x.a) || W.learn.set(x.a, new Set()).get(x.a)).add(x.b)); }
  const free = r => !r.link; let halted = 0; const search = (items, target, max) => { const g = combos(items, target, max); if (g.cut) halted++; return g; };
  function add(type, rows, conf, why, extra) { const g = Object.assign({ type, rows, conf, why, sum: total(rows) }, extra); rows.forEach(r => { r.link = g; }); links.push(g); return g; }
  const byAmt = new Map(); all.forEach(r => { const k = r.side + r.cur + r.net; (byAmt.get(k) || byAmt.set(k, []).get(k)).push(r); });
  const at = (side, cur, net) => byAmt.get(side + cur + net) || [];
  const mirror = r => { const L = []; for (let d = -TOL; d <= TOL; d++) at(1 - r.side, r.cur, -r.net + d).forEach(x => L.push(x)); return L; };
  const memo = new Map(), look = (x, y) => { const a = x.side ? y : x, b = x.side ? x : y; let m = memo.get(a); if (!m) memo.set(a, m = new Map()); let v = m.get(b); if (!v) m.set(b, v = evidence(a, b, W)); return v; };

  /* أ) الرصيد الافتتاحي يقابل ما قُيد قبل بداية سجله في الدفترين */
  const starts = all.filter(r => r.type === 'opening');
  Array.from(new Set(starts.map(r => r.cur))).forEach(cur => {
    const O = starts.filter(r => r.cur === cur), S = Math.max(...O.map(r => r.date)), rows = O.concat(all.filter(r => r.type !== 'opening' && r.cur === cur && r.date < S));
    if (new Set(rows.map(r => r.side)).size < 2) return;
    const even = Math.abs(total(rows)) <= TOL;
    add(even ? 'ok' : 'diff', rows, even ? 'likely' : 'maybe', 'الرصيد الافتتاحي يقابل ' + (rows.length - O.length) + ' حركة قبل ' + R.fmtDay(S) + (even ? '، والمجموع صفر' : '، وبينهما فرق'), { kind: 'opening' });
  });

  /* ب) العكس الصريح داخل الشركة: البيان يذكر رقم القيد الملغي، والمبلغ معاكس.
     نتركه إذا كان للقيد ولعكسه مقابلان مؤكدان في الشركة الأخرى: هي أيضاً قيدت الاثنين */
  // من الأحدث إلى الأقدم: قيد يلغي الإلغاء يُربط بالإلغاء أولاً، فيبقى القيد الأصلي قائماً
  all.filter(r => r.f.reverse && r.net).sort((x, y) => order(y, x)).forEach(r => {
    if (!free(r)) return; const hit = [];
    r.f.refs.forEach(t => (W.docs[r.side].get(t) || []).forEach(o => { if (o !== r && o.doc !== r.doc && free(o) && o.cur === r.cur && o.net === -r.net) hit.push(o); }));
    const o = hit.sort((x, y) => Math.abs(x.date - r.date) - Math.abs(y.date - r.date) || order(x, y))[0]; if (!o) return;
    const twin = x => mirror(x).some(y => { if (!free(y)) return false; const v = look(x, y); return v.e >= 5.5; }); if (twin(r) && twin(o)) return;
    add('rev', [o, r].sort(order), 'sure', 'عكس صريح: بيان ' + r.doc + ' يذكر القيد ' + o.doc, { kind: 'explicit' });
  });

  /* ج) واحد لواحد: القوي أولاً، ثم ما له دليل متوسط، ثم الأرقام فقط */
  function pairs(name, allow) {
    const nb = new Map(); all.filter(r => free(r) && r.net).forEach(r => { if (r.side) return; mirror(r).forEach(b => { if (!free(b)) return; const v = look(r, b); if (!allow(v, r, b)) return; (nb.get(r) || nb.set(r, []).get(r)).push(b); (nb.get(b) || nb.set(b, []).get(b)).push(r); }); });
    const done = new Set();
    all.forEach(s => {
      if (!nb.has(s) || done.has(s)) return; const q = [s], comp = [[], []]; done.add(s);
      while (q.length) { const x = q.pop(); comp[x.side].push(x); nb.get(x).forEach(y => { if (!done.has(y)) { done.add(y); q.push(y); } }); }
      comp.forEach(c => c.sort(order)); const flip = order(comp[1][0], comp[0][0]) < 0, L = comp[flip ? 1 : 0], M = comp[flip ? 0 : 1]; // الاتجاه من البيانات لا من ترتيب رفع الملفين
      const near = (x, y) => 1e-4 * Math.min(99, Math.abs(L.indexOf(x) - M.indexOf(y))); // عند التعادل التام: الأول مع الأول
      best(L.map(x => M.map(y => (nb.get(x).includes(y) ? Math.max(0.01, look(x, y).e - near(x, y)) : 0)))).forEach((j, i) => {
        if (j < 0) return; const x = L[i], y = M[j], v = look(x, y), others = nb.get(x).concat(nb.get(y)).filter(z => z !== x && z !== y);
        const rival = others.reduce((m, z) => Math.max(m, look(z.side === x.side ? y : x, z).e), -99); // أقوى بديل
        const conf = name === 'strong' ? 'sure' : name === 'mid' && v.e - rival >= 1.5 ? 'likely' : 'maybe';
        add('ok', x.side ? [y, x] : [x, y], conf, v.why.concat(v.against.map(t => 'انتبه: ' + t)).join('، '), { score: v.e, stage: name, rival, note: v.against.includes('الشهر مختلف') ? 'المطلوب تأكيد الشهر الصحيح' : '' });
      });
    });
  }

  /* د) واحد لعدة، أو عدة لعدة، بالمراجع: البيان يذكر أرقام السندات، ومجموعها يجب أن يساوي المبلغ */
  function byRefs() {
    const holds = new Map(); all.filter(r => free(r) && r.net).forEach(r => { const t = new Set(r.f.refs); if (r.tail.length >= 5) t.add(r.tail); t.forEach(x => (holds.get(x) || holds.set(x, []).get(x)).push(r)); });
    const nb = new Map(); holds.forEach((L, t) => {
      const a = L.filter(r => !r.side), b = L.filter(r => r.side); if (!a.length || !b.length || new Set(L.map(r => r.doc)).size > 8 || L.length > 24) return;
      a.forEach(x => b.forEach(y => { if (x.cur !== y.cur) return; for (const [p, q] of [[x, y], [y, x]]) { const m = nb.get(p) || nb.set(p, new Map()).get(p); if (!m.has(q)) m.set(q, []); m.get(q).push(t); } }));
    });
    // مركز المجموعة: الحركة التي تذكر أكثر من سند، ثم الأكبر مبلغاً
    Array.from(nb.keys()).filter(r => nb.get(r).size > 1).sort((x, y) => nb.get(y).size - nb.get(x).size || Math.abs(y.net) - Math.abs(x.net) || order(x, y)).forEach(r => {
      if (!free(r)) return; const near = Array.from(nb.get(r).keys()).filter(free).sort(order); if (near.length < 2) return;
      const s = subset(near, -r.net); if (!s) return;
      const refs = Array.from(new Set([].concat(...s.pick.map(x => nb.get(r).get(x)))));
      add('ok', [r].concat(s.pick).sort((x, y) => x.side - y.side || order(x, y)), s.count === 1 ? 'sure' : 'maybe', 'السندات ' + refs.slice(0, 8).join(' و ') + ' مذكورة في الطرفين، ومجموع ' + s.pick.length + ' حركات يساوي مبلغ ' + r.doc, { stage: 'refs' });
    });
  }

  /* حركتان متعاكستان في الشركة نفسها وبدليل مشترك، بعد أن لم يوجد لهما مقابل في الأخرى */
  function inside(wide) {
    all.filter(r => free(r) && r.net < 0).forEach(r => {
      if (!free(r)) return; const c = at(r.side, r.cur, -r.net).filter(o => free(o)).map(o => ({ o, v: twinEvidence(o, r, wide) })).filter(x => x.v.strong && x.v.gap <= 45).sort((x, y) => y.v.e - x.v.e || order(x.o, y.o))[0];
      if (c) { const ex = !wide && (r.f.reverse || c.o.f.reverse); add('rev', [c.o, r].sort(order), ex ? 'sure' : 'likely', (ex ? 'قيد وعكسه: ' : 'تقابل بالمبلغ داخل الشركة نفسها: ') + c.v.why.join('، '), { kind: ex ? 'explicit' : 'amount' }); }
    });
  }
  const twinEvidence = (x, y, wide) => { // داخل الشركة نفسها: مرجع يخص هاتين الحركتين فقط، أو البيان نفسه
    const own = t => { let n = 0; sides[x.side].forEach(r => { if (r.f.refs.has(t)) n++; }); return n; };
    const s = Array.from(x.f.refs).filter(t => t.length >= 4 && y.f.refs.has(t) && own(t) <= 4), same = x.f.flat && x.f.flat === y.f.flat && x.f.words.length >= 3, gap = Math.abs(x.date - y.date);
    const kin = wide ? alike([x], [y]).common : 0;
    return { strong: s.length > 0 || same || kin >= 14 || kin >= 9 && figures(x.net) >= 4, e: s.length * 5 + (same ? 6 : 0) + kin / 5 - gap / 10, gap, why: [s.length ? 'مرجع مشترك ' + s.slice(0, 3).join(' و ') : same ? 'البيان نفسه' : 'أسماء مشتركة في البيانين', gap ? 'فارق ' + gap + ' يوم' : 'نفس التاريخ'] };
  };

  /* ---------- المجموعات ---------- */
  const has = (r, re) => re.test(r.f.flat), words = L => new Set([].concat(...L.map(r => r.f.words))), days = (x, y) => Math.abs(x.date - y.date);
  const alike = (X, Y) => { const p = words(X), q = words(Y); let c = 0, m = 0; p.forEach(w => { if (q.has(w)) c += W.idf(w); }); const s = z => { let n = 0; z.forEach(w => { n += W.idf(w); }); return n; }; m = Math.min(s(p), s(q)); return { common: c, part: m ? c / m : 0 }; };
  const clash = (X, Y) => { const u = (L, k) => new Set([].concat(...L.map(r => Array.from(r.f[k])))); return disjoint(u(X, 'months'), u(Y, 'months')) || disjoint(u(X, 'types'), u(Y, 'types')); };
  const kinship = (x, y) => alike([x], [y]).common + (Array.from(x.f.types).some(k => y.f.types.has(k)) ? 5 : 0); // كلمات مشتركة، أو نفس نوع العملية
  const bySide = L => L.slice().sort((x, y) => x.side - y.side || order(x, y)), docsOf = L => Array.from(new Set(L.map(r => r.doc))).join(' و ');
  // احتمال أن يكون تساوي المجموع مصادفة: كم تركيبة ممكنة مقابل كم مبلغ ممكن
  const luck = (n, k, amount) => { let c = 1, all = 0; for (let i = 1; i <= Math.min(k, n); i++) { c = c * (n - i + 1) / i; all += c; } return all / Math.pow(10, Math.min(7, figures(amount) + 1)); };
  // مجموعة تنقسم إلى جزأين مجموع كل منهما صفر ليست مجموعة واحدة، بل ربطان مستقلان
  const whole = L => { if (L.length > 12) return true; for (let m = 1; m < (1 << (L.length - 1)); m++) { let s = 0; for (let i = 0; i < L.length - 1; i++) if (m >> i & 1) s += L[i].net; if (s === 0) return false; } return true; };
  const zero = L => (new Set(L.map(r => r.side)).size === 2 ? 'ok' : 'rev');

  /* و) عمولة أو كسر منفصل: حركتان لنفس العملية بدليل قوي، والفرق بينهما مقيد بسطر مستقل */
  const EXTRA = /عمول|رسوم|تسويه|كسور|فوارق|فارق/;
  const sameDeal = (x, y) => { const v = look(x, y); return v.strong || (v.sim >= 0.75 && v.e >= 6); };
  function extra() {
    const hits = []; all.forEach(a => { if (!free(a) || a.side || !a.net) return; sides[1].forEach(b => {
      if (!free(b) || b.cur !== a.cur || a.net * b.net > 0 && Math.abs(b.net) > 1000 && Math.abs(a.net) > 1000 || days(a, b) > 45) return; const d = a.net + b.net; if (!b.net || Math.abs(d) <= TOL || !sameDeal(a, b)) return;
      [0, 1].forEach(s => at(s, a.cur, -d).forEach(c => { if (!free(c) || c === a || c === b) return; const near = Math.min(days(a, c), days(b, c)), small = Math.abs(d) <= Math.abs(a.net) * 0.02; if (near > 31) return;
        const kin = Math.max(alike([a], [c]).common, alike([b], [c]).common); if (small && has(c, EXTRA) || kin >= 12 && near <= 16 && look(a, b).strong && days(a, b) <= 16) hits.push({ L: [a, b, c], e: look(a, b).e + kin / 2 - near / 10 }); }));
    }); });
    hits.sort((x, y) => y.e - x.e || order(x.L[0], y.L[0]) || order(x.L[2], y.L[2])).forEach(h => { if (!h.L.every(free)) return; const c = h.L[2]; add('ok', bySide(h.L), 'sure', 'نفس العملية في ' + docsOf(h.L.slice(0, 2)) + '، والفرق بينهما مقيد مستقلاً في ' + c.doc, { stage: 'extra' }); });
  }

  /* هـ) عدة أسطر بنفس البيان واليوم مقابل سطر واحد (تعزيز صندوق يومي مثلاً) */
  function daily() {
    all.filter(r => free(r) && r.net).sort(order).forEach(t => {
      if (!free(t)) return; const pool = sides[1 - t.side].filter(r => free(r) && r.cur === t.cur && r.net * t.net < 0 && Math.abs(r.net) <= Math.abs(t.net) && r.date - t.date <= 1 && t.date - r.date <= 5);
      const kin = pool.filter(r => { const v = alike([r], [t]); return v.part >= 0.7 && v.common >= 6; }); if (kin.length < 1) return; const kd = new Set(kin.map(r => r.doc)), cand = kin.concat(pool.filter(r => kd.has(r.doc) && !kin.includes(r))).slice(0, 24);
      const got = search(cand, -t.net, 8).found.filter(L => L.length > 1); if (!got.length) return;
      const rate = L => L.filter(r => kin.includes(r)).length * 2 - L.length - cand.filter(r => !L.includes(r) && L.some(x => x.doc === r.doc)).length - L.reduce((s, r) => s + days(r, t), 0) / L.length * 0.6;
      got.sort((x, y) => rate(y) - rate(x)); const tie = got.length > 1 && rate(got[0]) - rate(got[1]) < 0.3;
      add('ok', bySide([t].concat(got[0])), tie ? 'maybe' : luck(cand.length, got[0].length, t.net) < 0.5 ? 'sure' : 'likely', 'نفس البيان ونفس الأيام: مجموع ' + got[0].length + ' حركات يساوي ' + t.doc + (tie ? '، ويوجد أكثر من حل' : ''), { stage: 'daily', ways: got.length });
    });
  }

  /* هـ) تفصيل القيد: كل أسطر قيد (أو قيدين متقاربين) مقابل كل أسطر قيد في الشركة الأخرى */
  function wholeDoc() {
    const B = [new Map(), new Map()]; all.filter(r => free(r) && r.net).forEach(r => { const k = r.cur + '|' + r.doc + '|' + r.date; (B[r.side].get(k) || B[r.side].set(k, []).get(k)).push(r); });
    const P = B.map(m => Array.from(m.values()).map(L => ({ L, net: total(L), date: L[0].date, cur: L[0].cur, key: L[0].key })).filter(p => p.net)), hits = [];
    const judge = (X, Y) => { // X قيود طرف، و Y قيد واحد في الطرف الآخر
      const p = [].concat(...X.map(x => x.L)), q = Y.L, gap = Math.max(...X.map(x => days(x, Y))), v = alike(p, q), fig = figures(Y.net); if (gap > 45 || clash(p, q)) return;
      const lines = p.length + q.length; let e = v.common / 3 + (fig - 2) * 1.5 - gap / 6 - (X.length - 1) * 3 + (lines > 3 ? 1 : 0); if (gap <= 3) e += 2; if (X.length > 1 && fig < 3 && v.common < 8) return; if (e >= 3) hits.push({ X, Y, p, q, e, v, gap });
    };
    [0, 1].forEach(s => { const by = new Map(); P[s].forEach(x => { const k = x.cur + x.net; (by.get(k) || by.set(k, []).get(k)).push(x); });
      P[1 - s].forEach(Y => {
        (by.get(Y.cur + -Y.net) || []).forEach(X => { if (X.L.length + Y.L.length > 2 && !(s && X.L.length > 1 && Y.L.length > 1)) judge([X], Y); else if (s === 0 && X.L.length + Y.L.length > 2) judge([X], Y); });
        const near = P[s].filter(x => x.cur === Y.cur && days(x, Y) <= 7); near.forEach(x => { if (x.L.length < 2) return; (by.get(Y.cur + (-Y.net - x.net)) || []).forEach(z => { if (z !== x && days(z, Y) <= 7 && days(z, x) <= 7) judge([x, z].sort(order), Y); }); });
      }); });
    hits.sort((x, y) => y.e - x.e || order(x.Y, y.Y) || order(x.X[0], y.X[0])).forEach(h => { const L = h.p.concat(h.q); if (new Set(L).size !== L.length || !L.every(free)) return;
      add('ok', bySide(L), h.e >= 6 && h.X.length === 1 ? 'sure' : 'likely', 'تفصيل القيد: ' + h.p.length + ' أسطر في ' + docsOf(h.p) + ' مجموعها يساوي ' + docsOf(h.q) + (h.gap ? '، فارق ' + h.gap + ' يوم' : '، نفس التاريخ'), { stage: 'doc', score: h.e }); });
  }

  /* ز) قبوضات وإيداع: مبلغ مُودع أو محوّل مقابل عدة سندات، وقد يُخصم منها راتب أو إيجار أو عهدة */
  const CASH = /قبض|ايداع|حوال|اشعار|دفع|عهد|نقدي|سداد|الحساب|يوميه/;
  const SPEND = /بترول|ديزل|غاز|حمول|حماله|حما[ءئي]ل|بنشر|الموصل|مصاريف|مصروف/; // سند مصروف لا يدخل في مجموعة قبوضات
  const joins = (r, t, final) => has(r, CASH) || (final || alike([r], [t]).common >= 7) && !has(r, SPEND);
  function deposits(step) { const final = step === 'final';
    const go = (span, max, mixed) => { const hits = [];
      all.filter(r => free(r) && r.net && has(r, CASH)).forEach(t => {
        const cand = all.filter(r => r !== t && free(r) && r.net && r.cur === t.cur && days(r, t) <= span && joins(r, t, final) && (mixed || r.side !== t.side && r.net * t.net < 0 && Math.abs(r.net) < Math.abs(t.net))); if (cand.length < 2) return;
        const few = cand.sort((x, y) => days(x, t) - days(y, t) || order(x, y)).slice(0, mixed ? 16 : 22), got = search(few, -t.net, max); let list = got.found.filter(L => L.length > 1 && whole([t].concat(L))); if (!list.length) return;
        const rate = L => { const all2 = [t].concat(L), rf = L.map(r => +Array.from(r.f.refs).pop() || 0).filter(Boolean).sort((x, y) => x - y), run = rf.length > 1 && rf[rf.length - 1] - rf[0] <= rf.length + 6 ? 3 : 0; let link = 0; L.forEach(r => { r.f.refs.forEach(x => { if (all2.some(o => o !== r && o.f.refs.has(x))) link += 2; }); link += Math.min(2, alike([r], all2.filter(o => o !== r)).common / 6); });
          return run + link / L.length * 2 + (zero(all2) === 'ok' ? 1 : 0) - L.reduce((s, r) => s + days(r, t), 0) / L.length * 0.7 - L.length * 0.5; };
        list = list.map(L => ({ L, e: rate(L) })).sort((x, y) => y.e - x.e); const odds = luck(few.length, list[0].L.length, t.net);
        hits.push({ t, L: list[0].L, e: list[0].e - Math.log10(1 + odds) * 3, odds, ways: list.length, clear: list.length < 2 || list[0].e - list[1].e >= 1, cut: got.cut });
      });
      hits.sort((x, y) => y.e - x.e || order(x.t, y.t)).forEach(h => { const L = [h.t].concat(h.L); if (!L.every(free) || h.odds > (final ? 1 : 3)) return; const ok = zero(L) === 'ok';
        add(ok ? 'ok' : 'rev', bySide(L), 'maybe', (ok ? 'قبوضات وإيداع: ' : 'قبض وإيداع داخل الشركة نفسها: ') + docsOf(h.L) + ' مجموعها يساوي ' + h.t.doc + (h.clear ? '' : '، ويوجد أكثر من حل'), { stage: 'cash', kind: ok ? undefined : 'amount', ways: h.ways, score: h.e }); });
    };
    if (final) { go(1, 5, true); go(2, 9, true); } else if (step === 'pure') { go(1, 5); go(3, 6); } else { go(2, 5, true); go(5, 9, true); }
  }

  /* مجموعة يجمعها اسم أو عملية: راتب شخصين، سلفة صُرفت بدفعتين، تصفية عهدة فرع. mixed: من الطرفين معاً */
  function named(mixed) {
    const hits = []; all.filter(r => free(r) && r.net).forEach(t => {
      const near = all.filter(r => r !== t && free(r) && r.net && r.cur === t.cur && days(r, t) <= 31 && (mixed || r.side !== t.side && r.net * t.net < 0 && Math.abs(r.net) < Math.abs(t.net)));
      const kin = new Map(near.map(r => [r, kinship(r, t) + Array.from(r.f.refs).filter(x => t.f.refs.has(x)).length * 6 + (t.f.amounts.includes(Math.abs(r.net)) || r.f.amounts.includes(Math.abs(t.net)) ? 6 : 0)])), floor = mixed ? 7 : 5;
      const base = near.filter(r => kin.get(r) >= floor && !clash([r], [t])), kd = new Set(base.map(r => r.side + r.doc)), cand = near.filter(r => base.includes(r) || !mixed && kd.has(r.side + r.doc)).sort((x, y) => kin.get(y) - kin.get(x) || order(x, y)).slice(0, 18); if (cand.length < 2) return;
      const got = search(cand, -t.net, mixed ? 3 : 6).found.filter(L => L.length > 1 && whole([t].concat(L))); if (!got.length) return;
      const rate = L => L.reduce((s, r) => s + Math.min(20, kin.get(r)), 0) / L.length / 3 - L.length * 0.5 - Math.max(...L.map(r => days(r, t))) / 10 + (new Set(L.map(r => r.doc)).size === 1 ? 2 : 0) + (zero([t].concat(L)) === 'ok' ? 1 : 0);
      const list = got.map(L => ({ L, e: rate(L) })).sort((x, y) => y.e - x.e), odds = luck(cand.length, list[0].L.length, t.net); hits.push({ t, L: list[0].L, e: list[0].e - Math.log10(1 + odds) * 3, odds, clear: list.length < 2 || list[0].e - list[1].e >= 1 });
    });
    hits.sort((x, y) => y.e - x.e || order(x.t, y.t)).forEach(h => { const L = [h.t].concat(h.L); if (!L.every(free) || h.odds > 1 || h.e < 0) return; const ty = zero(L);
      add(ty, bySide(L), h.clear && h.odds < 0.3 && h.e >= 1 ? 'likely' : 'maybe', 'أسماء أو مراجع مشتركة، ومجموع ' + docsOf(h.L) + ' يساوي ' + h.t.doc + (h.clear ? '' : '، ويوجد أكثر من حل'), { stage: 'named', score: h.e, kind: ty === 'rev' ? 'amount' : undefined }); });
  }

  /* مبلغ متساوٍ بقي وحده في الطرفين، مع كلمة مشتركة أو مبلغ دقيق. قد يختلف الشهر، فنكتب ملاحظة */
  function lastPairs() {
    const hits = []; all.forEach(a => { if (a.side || !free(a) || !a.net) return; mirror(a).forEach(b => { if (!free(b)) return; const v = look(a, b), k = kinship(a, b), ty = disjoint(a.f.types, b.f.types); if (v.gap > 45 || ty) return; const e = k / 4 + v.fig - v.gap / 10 + (v.only ? 2 : 0); if (k >= 5 || v.fig >= 5 || v.gap <= 1 && v.fig >= 3) hits.push({ a, b, v, k, e }); }); });
    const n = r => hits.filter(h => h.a === r || h.b === r).length;
    hits.forEach(h => { h.solo = n(h.a) === 1 && n(h.b) === 1; }); hits.sort((x, y) => y.e - x.e || order(x.a, y.a) || order(x.b, y.b)).forEach(h => { if (!free(h.a) || !free(h.b)) return; const mon = h.v.against.includes('الشهر مختلف');
      add('ok', [h.a, h.b], h.solo && h.e >= 4 ? 'likely' : 'maybe', (h.solo ? 'المقابل الوحيد الباقي بنفس المبلغ' : 'يوجد أكثر من مقابل بنفس المبلغ') + '، ' + h.v.why.concat(h.v.against.map(x => 'انتبه: ' + x)).join('، '), { stage: 'last', score: h.e, note: mon ? 'المطلوب تأكيد الشهر الصحيح' : '' }); });
  }

  /* ط) فروق المبالغ: نفس العملية بدليل واضح، والمبلغ مختلف */
  function diffs() {
    const nb = []; all.forEach(a => { if (a.side || !free(a) || !a.net) return; sides[1].forEach(b => { if (!free(b) || b.cur !== a.cur || !b.net) return; const g = days(a, b); if (g > 31 || Math.abs(a.net + b.net) <= TOL) return;
      const d = Math.abs(a.net + b.net), big = Math.max(Math.abs(a.net), Math.abs(b.net)), part = d / big, same = a.f.flat && a.f.flat === b.f.flat && a.f.words.length >= 3, v = alike([a], [b]);
      const ref = Array.from(a.f.refs).filter(x => b.f.refs.has(x)).reduce((s, x) => s + W.refScore(x), 0) + (b.tail.length >= 5 && a.f.refs.has(b.tail) || a.tail.length >= 5 && b.f.refs.has(a.tail) ? 8 : 0);
      if (clash([a], [b]) || a.net * b.net > 0 && !(same && g <= 3)) return;
      const kind = Array.from(a.f.types).some(x => b.f.types.has(x)) && Array.from(a.f.months).some(x => b.f.months.has(x)); // نفس نوع العملية ونفس الشهر المذكور
      const e = (same ? 8 : 0) + (kind ? 4 : 0) + Math.min(10, ref) + Math.min(8, v.common / 3) * v.part + (g <= 1 ? 2 : g <= 5 ? 1 : 0) + (part <= 0.002 ? 5 : part <= 0.02 ? 3 : part <= 0.2 ? 0 : -6); const okay = part <= 0.02 ? e >= 7 : part <= 0.2 ? e >= 8 : same && g <= 3; if (okay) nb.push({ a, b, e, part, same, ref, d, g }); }); });
    nb.sort((x, y) => y.e - x.e || order(x.a, y.a) || order(x.b, y.b)).forEach(h => { if (!free(h.a) || !free(h.b)) return; const wild = h.part > 0.5;
      add('diff', [h.a, h.b], h.e >= 9 ? 'sure' : 'likely', [h.same ? 'البيان نفسه' : 'بيان متشابه', h.ref >= 1 ? 'مرجع مشترك' : '', h.g ? 'فارق ' + h.g + ' يوم' : 'نفس التاريخ'].filter(Boolean).join('، ') + '، والمبلغ مختلف', { stage: 'diff', score: h.e, note: wild ? 'فرق كبير جداً: غالباً خطأ في المبلغ أو العملة' : '' }); });
  }
  /* مجموعة قبوضات وتصفية يبقى فيها فرق صغير بلا تفسير */
  function groupDiffs() {
    const hits = []; all.filter(r => free(r) && r.net && has(r, CASH)).forEach(t => {
      const near = all.filter(r => r !== t && free(r) && r.net && r.cur === t.cur && days(r, t) <= 1 && !has(r, SPEND)).sort(order); if (near.length < 2 || near.length > 12) return;
      for (let m = 1; m < (1 << near.length); m++) { const L = near.filter((r, i) => m >> i & 1); if (L.length < 2 || L.length > 6) continue; const G = [t].concat(L), s = Math.abs(total(G)), big = Math.max(...G.map(r => Math.abs(r.net))); if (!s || s > big * 0.008 || zero(G) !== 'ok') continue;
        const k = L.reduce((n, r) => n + Math.min(16, alike([r], G.filter(o => o !== r)).common), 0) / L.length; if (k >= 6) hits.push({ G, t, e: k - s / big * 1000 - L.length + (L.length === near.length ? 4 : 0), s }); } });
    hits.sort((x, y) => y.e - x.e || order(x.t, y.t) || x.G.length - y.G.length).forEach(h => { if (h.G.every(free)) add('diff', bySide(h.G), 'maybe', 'قبوضات وتصفية متقاربة: ' + docsOf(h.G) + '، ويبقى بينها فرق', { stage: 'gdiff', score: h.e }); });
  }
  /* قيد تسوية نهاية الشهر: نقارنه بمجموع فروق الشهر نفسه، ليظهر أن مجموعها صفر */
  const SETTLE = r => /تسويه|فوارق|فروقات|كسور/.test(r.f.flat) && /جاري|رصيد|كسور|فوارق|فروقات/.test(r.f.flat) && !/عهد/.test(r.f.flat);
  const month = r => { const d = new Date(r.date * 864e5); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
  function settle() {
    all.filter(r => free(r) && r.net && SETTLE(r)).forEach(r => { const D = links.filter(g => g.type === 'diff' && g.kind !== 'settle' && g.rows[0].cur === r.cur), m = month(r), now = D.filter(g => g.rows.some(x => month(x) === m)); let use = null;
      if (now.length && Math.abs(total([].concat(...now.map(g => g.rows))) + r.net) <= TOL) use = now;
      else for (let k = 1; k < (1 << Math.min(12, now.length)) && !use; k++) { const S = now.filter((g, i) => k >> i & 1); if (Math.abs(total([].concat(...S.map(g => g.rows))) + r.net) <= TOL) use = S; }
      if (use) add('diff', [r], 'sure', 'قيد تسوية يساوي مجموع ' + use.length + ' من فروق الشهر نفسه، فمجموعها معه صفر', { kind: 'settle', stage: 'settle', covers: use }); });
  }

  /* ح) المصاريف المجمعة: طرف يقيد كل مصروف وحده، والآخر يقيدها بقيود إجمالية */
  const POOL = /مصاريف|مصروفات|تصفيه جاري/;
  function pooled() {
    const seen = new Set(), P0 = all.filter(r => free(r) && r.net && has(r, POOL) && !has(r, /قبض|ايداع/));
    P0.forEach(r => { const k = r.side + r.cur + month(r); if (seen.has(k)) return; seen.add(k); const m = month(r), sign = Math.sign(r.net), V = sides[1 - r.side].filter(x => free(x) && x.net * sign < 0 && x.cur === r.cur && month(x) === m), top = Math.abs(total(P0.filter(x => free(x) && x.side === r.side && x.cur === r.cur && month(x) === m && x.net * sign > 0))), odd = V.filter(x => (has(x, /قبض|ايداع|حوال/) && !has(x, SPEND)) || Math.abs(x.net) > top); // حوالة معلّقة أو مبلغ أكبر من القيد المجمع كله: ليس من تفصيله
      odd.forEach(x => V.splice(V.indexOf(x), 1)); if (V.length < 5) return;
      const mid = V.map(x => Math.abs(x.net)).sort((x, y) => x - y)[V.length >> 1], P = P0.filter(x => free(x) && x.side === r.side && x.cur === r.cur && month(x) === m && x.net * sign > 0 && Math.abs(x.net) > mid * 5); if (!P.length) return;
      // المقاطع المتصلة: سندات متتالية تساوي كل قيد مجمع، تبدأ من أول الشهر ولا تترك فراغاً
      const D = new Map(); V.forEach(x => { const q = x.date + '|' + x.doc; (D.get(q) || D.set(q, []).get(q)).push(x); }); const docs = Array.from(D.values()).sort((x, y) => x[0].date - y[0].date || (+x[0].tail || 0) - (+y[0].tail || 0) || order(x[0], y[0]));
      const tile = (i, left) => { if (!left.length) return i === docs.length ? [] : null; for (const p of left) { let s = p.net; for (let j = i; j < docs.length; j++) { s += total(docs[j]); if (Math.abs(s) <= TOL) { const q = tile(j + 1, left.filter(x => x !== p)); if (q) return [{ p, L: [].concat(...docs.slice(i, j + 1)) }].concat(q); } } } return null; };
      const seg = P.length < 6 ? tile(0, P.slice().sort(order)) : null, name = ((m % 12) + 1) + '/' + Math.floor(m / 12);
      if (seg && P.length > 1) { seg.forEach(x => add('ok', bySide([x.p].concat(x.L)), 'sure', 'مصاريف مجمعة: ' + x.L.length + ' سنداً متتالياً مجموعها يساوي ' + x.p.doc, { stage: 'pool', kind: 'pool', detail: true, month: name })); return; }
      let s = total(P.concat(V)); if (Math.abs(s) > TOL && odd.length) { const q = search(odd, -s, 3).found; if (q.length === 1) { V.push(...q[0]); s = 0; } } // سند يذكر القبض لكنه مصروف، مثل نقص في صندوق
      const all2 = P.concat(V), small = sides[r.side].filter(x => free(x) && !P.includes(x) && x.cur === r.cur && month(x) === m && (SETTLE(x) || x.f.types.has('porter') || has(x, POOL)));
      if (Math.abs(s) <= TOL) { add('ok', bySide(all2), 'likely', 'مصاريف مجمعة: ' + V.length + ' سنداً و' + P.length + ' قيود إجمالية، والمجموعان متساويان', { stage: 'pool', kind: 'pool', detail: false, month: name, note: 'مطابق بالإجمالي' }); return; }
      const G = all2.concat(small), rest = total(G), D2 = links.filter(g => g.type === 'diff' && g.rows[0].cur === r.cur && g.rows.some(x => month(x) === m)), dsum = total([].concat(...D2.map(g => g.rows)));
      if (Math.abs(rest) <= TOL) { add('ok', bySide(G), 'likely', 'مصاريف مجمعة، والمجموعان متساويان', { stage: 'pool', kind: 'pool', detail: false, month: name, note: 'مطابق بالإجمالي' }); return; }
      if (Math.abs(rest) > Math.abs(total(P)) * 0.5) return; // الفرق أكبر من أن تكون مجموعة واحدة
      add('pool', bySide(G), 'maybe', 'مصاريف مجمعة شهر ' + name + ' وفيها فرق', { stage: 'pool', kind: 'pool', month: name, note: D2.length && Math.abs(rest + dsum) <= TOL ? 'الفرق يساوي مجموع ' + D2.length + ' من فروق المبالغ في الشهر نفسه' : '', covers: D2.length && Math.abs(rest + dsum) <= TOL ? D2 : undefined });
    });
  }

  /* ي) جولة الإصلاح: هل أخذ ربط ضعيف مقابل حركة معلّقة؟ نفك الضعيف إذا قلّ عدد المعلّق وبقي الدليل */
  function repair() {
    const drop = g => { g.rows.forEach(r => { r.link = null; }); links.splice(links.indexOf(g), 1); };
    for (let round = 0; round < 3; round++) { let moved = false;
      links.filter(g => g.type === 'ok' && g.conf === 'maybe' && g.rows.length === 2).forEach(g => { if (!links.includes(g)) return;
        const loose = all.filter(r => free(r) && r.net && r.cur === g.rows[0].cur), seek = t => { const c = loose.filter(r => r.side !== t.side && r.net * t.net < 0 && days(r, t) <= 10 && !clash([r], [t])).slice(0, 18); const one = c.filter(r => Math.abs(r.net + t.net) <= TOL && look(r, t).e > g.score - 1).map(r => [r]); const many = search(c, -t.net, 4).found.filter(L => L.length > 1 && L.every(r => alike([r], [t]).common >= 6)); return one.concat(many); };
        const X = seek(g.rows[0]), Y = seek(g.rows[1]); for (const x of X) { const y = Y.find(q => !q.some(r => x.includes(r))); if (!y) continue; drop(g); [[g.rows[0], x], [g.rows[1], y]].forEach(([t, L]) => add('ok', bySide([t].concat(L)), 'likely', 'أُعيد الربط: كان ' + docsOf(g.rows) + ' مربوطين لتساوي المبلغ فقط، والآن لكل منهما مقابل أوضح', { stage: 'repair' })); moved = true; break; } });
      if (!moved) break; }
  }

  /* ل) على ما بقي معلّقاً فقط، فلا تغيّر ربطاً سابقاً: أنماط يراها المحاسب بعينه */
  const written = r => new Set((R.plain(r.memo).replace(/(\d),(?=\d{3}(?!\d))/g, '$1').match(/\d+\.\d{1,3}(?![\d.])/g) || []).map(n => Math.round(n * 1000))); // مبالغ مكتوبة في البيان بكسورها
  const loose = () => all.filter(r => free(r) && r.net && r.type !== 'opening');
  function leftovers() {
    // 1) المبلغ نفسه ومرجع نادر مشترك، ولو تأخر تقييده عند أحد الطرفين
    loose().filter(a => !a.side).forEach(a => { if (!free(a)) return; const c = mirror(a).filter(b => free(b) && days(a, b) <= 92 && !clash([a], [b]) && Array.from(a.f.refs).some(x => x.length >= 4 && b.f.refs.has(x) && W.refScore(x) >= 5)); if (c.length !== 1) return; const v = look(a, c[0]); add('ok', [a, c[0]], 'likely', v.why.join('، '), { stage: 'late', score: v.e }); });
    // 2) سطر واحد يساوي قيداً أو أكثر في الطرف الآخر، وبيانه يذكر هذه المبالغ
    loose().sort((x, y) => Math.abs(y.net) - Math.abs(x.net) || order(x, y)).forEach(t => { if (!free(t)) return; const w = written(t); if (!w.size) return; const D = new Map();
      loose().forEach(r => { if (r.side === t.side || r.cur !== t.cur || r.net * t.net >= 0 || days(r, t) > 92) return; (D.get(r.doc) || D.set(r.doc, []).get(r.doc)).push(r); });
      const G = Array.from(D.values()).filter(L => w.has(Math.abs(total(L)))); if (!G.length || G.length > 8) return;
      const L = [].concat(...G); if (Math.abs(total(L) + t.net) > TOL || L.length < 2) return;
      add('ok', bySide([t].concat(L)), 'likely', 'بيان ' + t.doc + ' يذكر مبالغ ' + docsOf(L) + '، ومجموعها يساويه', { stage: 'written' }); });
    // 3) أسطر قيد واحد الباقية كلها تساوي سطراً واحداً في الطرف الآخر
    const P = new Map(); loose().forEach(r => { const k = r.side + r.cur + r.doc + (r.net < 0 ? '-' : '+'); (P.get(k) || P.set(k, []).get(k)).push(r); });
    const hits = []; P.forEach(L => { if (L.length < 2) return; const c = mirror({ side: L[0].side, cur: L[0].cur, net: total(L) }).filter(x => free(x) && L.every(r => days(r, x) <= 10) && !clash(L, [x])); if (c.length === 1) hits.push({ L, t: c[0] }); });
    hits.forEach(h => { const L = h.L.concat(h.t); if (!L.every(free) || hits.filter(o => o.t === h.t).length > 1) return; add('ok', bySide(L), 'maybe', 'أسطر ' + docsOf(h.L) + ' مجموعها يساوي ' + h.t.doc + '، فارق ' + Math.max(...h.L.map(r => days(r, h.t))) + ' يوم', { stage: 'split' }); });
    // 4) عكس داخل الشركة نفسها: سطر يقول إنه عكس، ويساوي سطراً أو عدة أسطر سابقة
    loose().filter(r => r.f.reverse).sort(order).forEach(r => { if (!free(r)) return; const near = loose().filter(o => o !== r && o.side === r.side && o.cur === r.cur && o.net * r.net < 0 && o.date <= r.date && r.date - o.date <= 120).sort((x, y) => days(x, r) - days(y, r) || order(x, y));
      const one = near.find(o => o.net === -r.net && days(o, r) <= 45);
      if (one) { add('rev', [one, r].sort(order), 'likely', 'عكس داخل الشركة نفسها: بيان ' + r.doc + ' يقول إنه عكس، والمبلغ يطابق ' + one.doc, { kind: 'amount', stage: 'undo' }); return; }
      const kin = near.filter(o => !o.f.reverse && alike([o], [r]).common >= 6 && Math.abs(o.net) < Math.abs(r.net)).slice(0, 14), got = kin.length > 1 ? search(kin, -r.net, 6).found.filter(L => L.length > 1) : []; if (!got.length) return;
      const age = L => L.reduce((s, o) => s + days(o, r), 0) / L.length, L = got.sort((x, y) => age(x) - age(y))[0];
      add('rev', [r].concat(L).sort(order), 'maybe', 'عكس داخل الشركة نفسها: ' + L.length + ' أسطر مجموعها يساوي ' + r.doc, { kind: 'amount', stage: 'undo' }); });
    // 5) المبلغ نفسه، وكلمات أو أسماء مشتركة، والبيانان يذكران الشهر نفسه أو التاريخ نفسه (قيود تُسجّل دفعة واحدة متأخرة)
    const said = (a, b) => Array.from(a.f.months).some(m => b.f.months.has(m)) ? 'الشهر المذكور نفسه' : a.f.days.some(d => b.f.days.some(e => d[0] === e[0] && d[1] === e[1])) ? 'التاريخ المذكور نفسه' : '';
    const named2 = []; loose().filter(a => !a.side).forEach(a => mirror(a).forEach(b => { if (!free(b) || days(a, b) > 120 || clash([a], [b])) return; const k = alike([a], [b]).common, w = said(a, b); if (w && k >= 6) named2.push({ a, b, k, w }); }));
    named2.sort((x, y) => y.k - x.k || days(x.a, x.b) - days(y.a, y.b) || order(x.a, y.a) || order(x.b, y.b)).forEach(h => { if (free(h.a) && free(h.b)) add('ok', [h.a, h.b], 'maybe', 'المبلغ نفسه و' + h.w + ' وكلمات مشتركة، فارق ' + days(h.a, h.b) + ' يوم', { stage: 'month', score: h.k }); });
    // 6) الوحيدان الباقيان بهذا المبلغ في الطرفين، ومعهما قرينة: كلمة مشتركة قريبة التاريخ، أو اسم واضح، أو مبلغ دقيق
    const only = a => { const c = mirror(a).filter(free); return c.length === 1 && mirror(c[0]).filter(free).length === 1 ? c[0] : null; };
    loose().filter(a => !a.side).forEach(a => { if (!free(a)) return; const b = only(a); if (!b || disjoint(a.f.types, b.f.types)) return; const gap = days(a, b), k = alike([a], [b]).common;
      if (!(gap <= 7 && k > 0 || gap <= 15 && k >= 2 || k >= 10 && gap <= 120 || gap <= 31 && figures(a.net) >= 3)) return; const v = look(a, b);
      add('ok', [a, b], 'maybe', 'المقابل الوحيد الباقي بنفس المبلغ، ' + v.why.concat(v.against.map(x => 'انتبه: ' + x)).join('، '), { stage: 'only', score: v.e }); });
  }

  /* ك) قبل كتابة «لم تقيد»: ماذا فحصنا، وماذا وجدنا */
  function verdict(r, end) {
    const out = [], o = 1 - r.side, taken = mirror(r).filter(x => x.link), weak = taken.filter(x => x.link.conf === 'maybe'); let doubt = false;
    if (weak.length) { doubt = true; out.push('المبلغ موجود في الطرف الآخر ومربوط ربطاً ضعيفاً: ' + docsOf(weak.slice(0, 3))); } else out.push(taken.length ? 'المبلغ موجود في الطرف الآخر ' + taken.length + ' مرة، وكلها مربوطة بدليل أقوى' : 'المبلغ غير موجود في الطرف الآخر');
    const c = all.filter(x => x !== r && free(x) && x.side === o && x.cur === r.cur && x.net * r.net < 0 && days(x, r) <= 15).slice(0, 18), got = search(c, -r.net, 4), one = got.found.some(L => L.length === 1), sum = got.found.length; if (sum || got.cut) doubt = true; out.push(one ? 'توجد في الطرف الآخر حركة معلّقة بنفس المبلغ، لكن بلا دليل يربطهما' : sum ? 'قد تكون مجموع عدة حركات معلّقة' : got.cut ? 'لم يكتمل البحث عن مجموعة تساويها' : 'ليست مجموع عدة حركات معلّقة');
    const ref = all.filter(x => x.side === o && Array.from(r.f.refs).some(t => t.length >= 4 && W.refScore(t) >= 3 && x.f.refs.has(t))); if (ref.length) { out.push('رقم مرجعها مذكور في الطرف الآخر: ' + docsOf(ref.slice(0, 3))); if (ref.some(free)) doubt = true; } else out.push('رقم مرجعها غير مذكور في الطرف الآخر');
    const back = at(r.side, r.cur, -r.net).filter(x => free(x) && days(x, r) <= 45); if (back.length) { doubt = true; out.push('توجد حركة معاكسة في الشركة نفسها بلا دليل كافٍ: ' + docsOf(back.slice(0, 3))); } else out.push('لم تُعكس داخل الشركة نفسها'); const late = end - r.date <= 10; if (late) out.push('تاريخها في آخر أيام الكشف، فقد تُقيد لاحقاً');
    return { text: out, doubt, late };
  }

  pairs('strong', v => v.strong && v.e >= 6);
  byRefs();
  pairs('mid', v => v.e >= 5.5 && !(v.against.length && v.e < 8));
  daily();
  extra();
  wholeDoc();
  inside();
  pairs('weak', v => !v.against.includes('نوع العملية مختلف') && !v.against.includes('الشهر مختلف') && v.gap <= 10 && v.e >= 2.5);
  pairs('weak', (v, x, y) => !v.against.includes('نوع العملية مختلف') && !v.against.includes('الشهر مختلف') && v.gap <= 3 && v.e >= 0.5 && has(x, CASH) && has(y, CASH));
  deposits('pure');
  diffs();
  deposits('mixed');
  named(false); named(true);
  lastPairs();
  deposits('final');
  settle();
  inside(true);
  pooled();
  groupDiffs(); settle();
  repair();
  all.filter(r => free(r) && r.net && Math.abs(r.net) <= TOL).forEach(r => add('ok', [r], 'sure', 'مبلغ كسور لا يتجاوز 0.01', { kind: 'tiny' }));
  pairs('weak', v => !v.against.includes('نوع العملية مختلف') && !v.against.includes('الشهر مختلف') && v.gap <= 10 && v.e >= 2.5);
  leftovers();
  all.filter(r => free(r) && !r.net).forEach(r => add('rev', [r], 'sure', 'حركة مبلغها صفر', { kind: 'zero' }));

  const end = Math.max(...all.map(r => r.date), 0), open = all.filter(free); open.forEach(r => { r.checked = verdict(r, end); });
  links.forEach((g, i) => { g.id = i + 1; });
  const out = { a: sides[0], b: sides[1], links, open, halted };
  /* أفضل البدائل لحركة: نفس المبلغ أولاً، ثم ما يشبهها ومبلغه مختلف. للعرض فقط ولا يغيّر شيئاً */
  if (opt.keep) out.options = (r, n) => {
    const now = new Set(r.link ? r.link.rows : []), c = sides[1 - r.side].filter(x => x.cur === r.cur && x.net * r.net < 0 && !now.has(x)).map(x => ({ x, same: Math.abs(x.net + r.net) <= TOL, v: look(r, x) })).filter(o => (o.same ? o.v.gap <= 60 : o.v.e >= 5 && o.v.gap <= 45));
    return c.sort((p, q) => (q.v.e + (q.same ? 6 : 0) + (free(q.x) ? 3 : 0)) - (p.v.e + (p.same ? 6 : 0) + (free(p.x) ? 3 : 0)) || order(p.x, q.x)).slice(0, n || 3).map(o => ({ row: o.x.side + '|' + o.x.key, same: o.same, why: o.v.why.concat(o.v.against.map(t => 'انتبه: ' + t)).join('، ') }));
  };
  return out;
}
/* أصغر مجموعة مجموعها يساوي الهدف تماماً. count عدد الحلول بنفس الحجم: أكثر من واحد يعني أننا لا نختار بصمت */
function subset(items, target) {
  const L = items.slice(0, 20); let steps = 0;
  for (let size = 2; size <= L.length; size++) {
    let pick = null, count = 0;
    (function go(i, left, p) { if (count > 1 || steps++ > 300000) return; if (p.length === size) { if (left === 0) { count++; if (!pick) pick = p.slice(); } return; } for (let j = i; j <= L.length - (size - p.length); j++) { p.push(L[j]); go(j + 1, left - L[j].net, p); p.pop(); } })(0, target, []);
    if (steps > 300000) return null; if (pick) return { pick, count };
  }
  return null;
}

/* كل المجموعات التي مجموعها يساوي الهدف تماماً، من الأصغر إلى الأكبر. cut = توقفنا قبل إكمال البحث */
function combos(items, target, max, limit) {
  const L = items.slice().sort((x, y) => Math.abs(y.net) - Math.abs(x.net) || order(x, y)), n = L.length, found = []; let steps = 0, cut = false;
  const pos = new Array(n + 1).fill(0), neg = new Array(n + 1).fill(0); for (let i = n - 1; i >= 0; i--) { pos[i] = pos[i + 1] + Math.max(0, L[i].net); neg[i] = neg[i + 1] + Math.min(0, L[i].net); }
  const last = new Map(); L.forEach((r, i) => { (last.get(r.net) || last.set(r.net, []).get(r.net)).push(i); });
  for (let size = 1; size <= Math.min(max, n) && !cut; size++) (function go(i, left, p) {
    if (cut || found.length >= 40) return; if (++steps > (limit || 200000)) { cut = true; return; }
    if (p.length === size - 1) { (last.get(left) || []).forEach(j => { if (j >= i) found.push(p.concat(L[j])); }); return; }
    if (left > pos[i] || left < neg[i]) return;
    for (let j = i; j <= n - (size - p.length); j++) { p.push(L[j]); go(j + 1, left - L[j].net, p); p.pop(); }
  })(0, target, []);
  return { found, cut, steps };
}

/* خلاصة كل عملة. تساوي الإجمالي لا يعني أن كل حركة لها مقابل، فلا نكتب «مطابق» وحدها */
function summary(res) {
  const out = {}; res.a.concat(res.b).forEach(r => { const c = out[r.cur] = out[r.cur] || { a: 0, b: 0, gap: 0, ok: 0, rev: 0, diff: 0, pool: 0, red: 0, review: 0, loose: 0 }; c[r.side ? 'b' : 'a']++; c.gap += r.net; c[r.link ? r.link.type : 'red']++; if (r.link ? r.link.conf === 'maybe' && !r.link.done : r.checked.doubt && !r.done) c.review++; if (r.link && r.link.kind === 'pool' && !r.link.detail) c.loose++; });
  Object.keys(out).forEach(k => { const c = out[k], full = !c.diff && !c.pool && !c.red && !c.loose && !c.review; c.state = Math.abs(c.gap) > TOL ? 'غير مطابق' : full ? 'مطابق حركة بحركة' : 'مطابق بالإجمالي'; }); return out;
}

/* ---------- ثوابت تُفحص بعد كل تشغيل ---------- */
function check(res, A, B) {
  const bad = [], all = res.a.concat(res.b), seen = new Set();
  if (res.a.length !== A.length || res.b.length !== B.length) bad.push('عدد حركات النتيجة لا يساوي عدد حركات الملفين');
  res.links.forEach(g => {
    g.rows.forEach(r => { if (seen.has(r)) bad.push('الحركة ' + r.doc + ' في ربطين'); seen.add(r); if (r.link !== g) bad.push('ربط غير متبادل عند ' + r.doc); });
    if (new Set(g.rows.map(r => r.cur)).size > 1) bad.push('ربط فيه أكثر من عملة: ' + g.id);
    const s = total(g.rows), n = new Set(g.rows.map(r => r.side)).size;
    if (g.type === 'diff' && n !== 2 && g.kind !== 'settle') bad.push('فرق مبلغ من شركة واحدة: ' + g.id);
    if (g.type === 'rev' && (s !== 0 || n !== 1)) bad.push('قيود متقابلة غير صحيحة: ' + g.id);
    if (g.type === 'ok' && (Math.abs(s) > TOL || n !== 2 && g.kind !== 'tiny')) bad.push('ربط مطابق مجموعه ليس صفراً: ' + g.id);
  });
  all.forEach(r => { if (!!r.link !== seen.has(r)) bad.push('حركة بلا حالة واضحة: ' + r.doc); });
  const raw = {}, got = {}; A.concat(B).forEach(r => { raw[r.cur] = (raw[r.cur] || 0) + r.net; }); res.links.forEach(g => { const c = g.rows[0].cur; got[c] = (got[c] || 0) + total(g.rows); }); res.open.forEach(r => { got[r.cur] = (got[r.cur] || 0) + r.net; });
  Object.keys(raw).forEach(c => { if (raw[c] !== (got[c] || 0)) bad.push('مجموع الحالات لا يساوي فارق الملفين في ' + c); });
  return bad;
}
/* آخر نظرة على المعلق قبل عرضه: ما لا يحتمل إلا مقابلاً واحداً.
   في الدفترين: المبلغ نفسه معكوساً خلال يوم. في الدفتر نفسه: المبلغ نفسه معكوساً خلال شهر مع كلمة مميزة مشتركة (اسم شخص مثلاً) */
const PLAIN = new Set('مقابل قيمة قيمه مبلغ حساب بموجب اشعار رقم شهر تاريخ نظر الاخ عبر حوالة حواله ايداع سداد دفعة دفعه جاري شركة شركه ريال سعودي يمني دولار عماني'.split(' '));
const names = r => new Set((String(r.memo || '').match(/[\u0621-\u064A]{4,}/g) || []).filter(w => !PLAIN.has(w)));
function pairLeftovers(res) {
  const tie = (type, x, y, kind, why) => { const g = { type, rows: [x, y].sort((a, b) => a.side - b.side || order(a, b)), conf: 'maybe', kind, why, sum: 0 }; g.rows.forEach(r => { r.link = g; delete r.checked; }); res.links.push(g); res.open.splice(res.open.indexOf(x), 1); res.open.splice(res.open.indexOf(y), 1); };
  const pass = (fits, type, kind, why) => res.open.slice().forEach(x => {
    if (x.link || !x.net) return; const only = r => res.open.filter(o => o !== r && o.cur === r.cur && o.net === -r.net && fits(r, o));
    const got = only(x); if (got.length === 1 && only(got[0]).length === 1) tie(type, x, got[0], kind, why);
  });
  pass((r, o) => r.side !== o.side && Math.abs(r.date - o.date) <= 1, 'ok', 'leftover', 'المبلغ نفسه في التاريخ نفسه، ولا يوجد غيرهما معلقاً بهذا المبلغ');
  pass((r, o) => r.side === o.side && Math.abs(r.date - o.date) <= 31 && (w => [...names(o)].some(t => w.has(t)))(names(r)), 'rev', 'amount', 'قيدان متقابلان بالمبلغ نفسه خلال شهر، وبيانهما يذكر الشيء نفسه');
}
/* كما يفعل المحاسب: إذا تطابق الرصيد فما بقي دون مقابل (خصم، عكس، تقسيط) مجموعه صفر، فيُغلق معاً ولا يُسأل عنه */
function settleBalance(res) {
  const all = res.a.concat(res.b), closed = [];
  Array.from(new Set(all.map(r => r.cur))).forEach(cur => {
    const diffs = res.links.filter(g => g.type === 'diff' && !g.old && g.rows[0].cur === cur); let rows = res.open.filter(r => r.cur === cur).concat(...diffs.map(g => g.rows)), left = null;
    if (rows.length && Math.abs(total(rows)) > TOL) { // الفارق كله حركة واحدة معلقة: نتركها وحدها ونغلق الباقي
      left = res.open.filter(r => r.cur === cur && Math.abs(r.net - total(rows)) <= TOL).sort(order).pop(); if (!left) return; rows = rows.filter(r => r !== left);
    }
    closed.push(cur); if (!rows.length) return;
    diffs.forEach(g => res.links.splice(res.links.indexOf(g), 1)); res.open = res.open.filter(r => r.cur !== cur || r === left);
    const two = new Set(rows.map(r => r.side)).size === 2; if (!two && total(rows) !== 0) return; const g = { type: two ? 'ok' : 'rev', conf: 'likely', kind: 'balance', sum: total(rows), rows: rows.sort((a, b) => a.side - b.side || order(a, b)), why: 'الرصيد مطابق: هذه الحركات (خصومات وعكوسات وتقسيط) مجموعها صفر، فأُغلقت معاً دون ربط سطر بسطر' };
    rows.forEach(r => { r.link = g; delete r.checked; }); res.links.push(g);
  });
  return closed;
}
const api = { pairLeftovers, settleBalance,match, check, summary, parse, tail, TOL };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Inter = api;
})(typeof self !== 'undefined' ? self : this);
