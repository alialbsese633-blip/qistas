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
  salary: /راتب|مرتب|رواتب|معاش/, bonus: /حافز|حوافز|اكراميه|اكراميات/, advance: /سلفه|سلفيه/, rent: /ايجار|اجار/, fee: /عموله|عمولات/, fuel: /بترول|ديزل|وقود|محروقات/,
  porter: /حماله|حمول|تحميل/, freight: /(^| )نقل/, repair: /تصليح|اصلاح|صيانه|قطع غيار|بنشر/, travel: /سفر|تذاكر/, fx: /سعر صرف|الي دولار|مصارفه/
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
  const gap = Math.abs(a.date - b.date); e += gap === 0 ? 3 : gap <= 3 ? 2 : gap <= 10 ? 1 : gap <= 31 ? 0 : -Math.min(6, (gap - 31) / 15);
  why.push(gap ? 'فارق ' + gap + ' يوم' : 'نفس التاريخ');
  const only = W.amts.get('0' + a.cur + a.net) === 1 && W.amts.get('1' + b.cur + -b.net) === 1, fig = figures(a.net);
  if (only) { e += Math.min(5, 1 + fig * 0.8); why.push('المبلغ لم يتكرر في الدفترين'); }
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
  const free = r => !r.link;
  function add(type, rows, conf, why, extra) { const g = Object.assign({ type, rows, conf, why, sum: total(rows) }, extra); rows.forEach(r => { r.link = g; }); links.push(g); return g; }
  const byAmt = new Map(); all.forEach(r => { const k = r.side + r.cur + r.net; (byAmt.get(k) || byAmt.set(k, []).get(k)).push(r); });
  const at = (side, cur, net) => byAmt.get(side + cur + net) || [];
  const mirror = r => { const L = []; for (let d = -TOL; d <= TOL; d++) at(1 - r.side, r.cur, -r.net + d).forEach(x => L.push(x)); return L; };
  const memo = new Map(), look = (x, y) => { const a = x.side ? y : x, b = x.side ? x : y; let m = memo.get(a); if (!m) memo.set(a, m = new Map()); let v = m.get(b); if (!v) m.set(b, v = evidence(a, b, W)); return v; };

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
  function inside() {
    all.filter(r => free(r) && r.net < 0).forEach(r => {
      if (!free(r)) return; const c = at(r.side, r.cur, -r.net).filter(o => free(o)).map(o => ({ o, v: twinEvidence(o, r) })).filter(x => x.v.strong && x.v.gap <= 45).sort((x, y) => y.v.e - x.v.e || order(x.o, y.o))[0];
      if (c) { const ex = (r.f.reverse || c.o.f.reverse); add('rev', [c.o, r].sort(order), ex ? 'sure' : 'likely', (ex ? 'قيد وعكسه: ' : 'تقابل بالمبلغ داخل الشركة نفسها: ') + c.v.why.join('، '), { kind: ex ? 'explicit' : 'amount' }); }
    });
  }
  const twinEvidence = (x, y) => { // داخل الشركة نفسها: مرجع يخص هاتين الحركتين فقط، أو البيان نفسه
    const own = t => { let n = 0; sides[x.side].forEach(r => { if (r.f.refs.has(t)) n++; }); return n; };
    const s = Array.from(x.f.refs).filter(t => t.length >= 4 && y.f.refs.has(t) && own(t) <= 4), same = x.f.flat && x.f.flat === y.f.flat && x.f.words.length >= 3, gap = Math.abs(x.date - y.date);
    return { strong: s.length > 0 || same, e: s.length * 5 + (same ? 6 : 0) - gap / 10, gap, why: [s.length ? 'مرجع مشترك ' + s.slice(0, 3).join(' و ') : 'البيان نفسه', gap ? 'فارق ' + gap + ' يوم' : 'نفس التاريخ'] };
  };

  pairs('strong', v => v.strong && v.e >= 6);
  byRefs();
  pairs('mid', v => v.e >= 5.5 && !(v.against.length && v.e < 8));
  inside();
  pairs('weak', v => !v.against.includes('نوع العملية مختلف') && !v.against.includes('الشهر مختلف') && v.gap <= 10 && v.e >= 2.5);
  all.filter(r => free(r) && !r.net).forEach(r => add('rev', [r], 'sure', 'حركة مبلغها صفر', { kind: 'zero' }));

  links.forEach((g, i) => { g.id = i + 1; });
  return { a: sides[0], b: sides[1], links, open: all.filter(free) };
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

/* ---------- ثوابت تُفحص بعد كل تشغيل ---------- */
function check(res, A, B) {
  const bad = [], all = res.a.concat(res.b), seen = new Set();
  if (res.a.length !== A.length || res.b.length !== B.length) bad.push('عدد حركات النتيجة لا يساوي عدد حركات الملفين');
  res.links.forEach(g => {
    g.rows.forEach(r => { if (seen.has(r)) bad.push('الحركة ' + r.doc + ' في ربطين'); seen.add(r); if (r.link !== g) bad.push('ربط غير متبادل عند ' + r.doc); });
    if (new Set(g.rows.map(r => r.cur)).size > 1) bad.push('ربط فيه أكثر من عملة: ' + g.id);
    const s = total(g.rows), n = new Set(g.rows.map(r => r.side)).size;
    if (g.type === 'rev' && (s !== 0 || n !== 1)) bad.push('قيود متقابلة غير صحيحة: ' + g.id);
    if (g.type === 'ok' && (Math.abs(s) > TOL || n !== 2)) bad.push('ربط مطابق مجموعه ليس صفراً: ' + g.id);
  });
  all.forEach(r => { if (!!r.link !== seen.has(r)) bad.push('حركة بلا حالة واضحة: ' + r.doc); });
  const raw = {}, got = {}; A.concat(B).forEach(r => { raw[r.cur] = (raw[r.cur] || 0) + r.net; }); res.links.forEach(g => { const c = g.rows[0].cur; got[c] = (got[c] || 0) + total(g.rows); }); res.open.forEach(r => { got[r.cur] = (got[r.cur] || 0) + r.net; });
  Object.keys(raw).forEach(c => { if (raw[c] !== (got[c] || 0)) bad.push('مجموع الحالات لا يساوي فارق الملفين في ' + c); });
  return bad;
}
const api = { match, check, parse, tail, TOL };
if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Inter = api;
})(typeof self !== 'undefined' ? self : this);
