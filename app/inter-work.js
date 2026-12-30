/* يعمل في الخلفية: قراءة الملفين والمطابقة والتصدير، حتى لا تتجمد الصفحة. لا يرسل شيئاً خارج المتصفح */
'use strict';
/* global importScripts, XLSX, ExcelJS, InterRead, Inter, InterReview, InterSheet, InterKeep */
importScripts('inter-read.js', 'inter-engine.js', 'inter-review.js', 'inter-keep.js');
const books = [{}, {}], parts = [{}, {}], files = [null, null]; // parts: كل ملف مقروء في طرفه، وfiles: ملفات الطرف مدمجة
let flipped = false; let keys = [[], []], names = [[], []]; let raw = null, hint = null, pack = null, words = [];
const lib = (name, src) => { if (!self[name]) importScripts(src); };
const lean = f => { const o = Object.assign({}, f); delete o.rows; delete o.parts; return o; };
/* accounts: لكل طرف { رقم الملف: الحسابات المختارة منه } */
const sideFile = (s, accounts) => turn(s, InterRead.merge(keys[s].map((k, n) => ({ name: names[s][n], file: accounts && accounts[s] && accounts[s][k] ? InterRead.pickAccounts(parts[s][k], accounts[s][k]) : parts[s][k] }))));
/* حسابان من دفاتر واحدة قد يُسجَّلان بالإشارة نفسها: نقلب الثاني ليتقابلا */
const turn = (s, f) => (s !== 1 || !flipped ? f : InterRead.flip(f));
const JOB = {
  read: ({ slot, part, buf, opt }) => {
    lib('XLSX', 'lib/xlsx-0.20.3.min.js');
    if (buf) { delete parts[slot][part]; try { books[slot][part] = XLSX.read(new Uint8Array(buf), { raw: true }); } catch (e) { throw new Error('تعذّر فتح الملف. تأكد أنه ملف إكسل صحيح'); } }
    const f = InterRead.read(XLSX, books[slot][part], opt || {}); if (f.rows) parts[slot][part] = f; else delete parts[slot][part]; return lean(f);
  },
  merge: ({ slot, list }) => { keys[slot] = list.map(x => x.part); names[slot] = list.map(x => x.name); files[slot] = null; files[slot] = sideFile(slot); return lean(files[slot]); },
  sides: ({ companies }) => InterRead.sides(files[0], files[1], companies),
  signs: () => { flipped = false; files[0] = sideFile(0); files[1] = sideFile(1); flipped = InterRead.sameSign(files[0], files[1]); files[1] = sideFile(1); return { flipped, files: [lean(files[0]), lean(files[1])] }; },
  /* order: أي ملف هو الطرف الأول. accounts: الحسابات المختارة لكل ملف. to: تاريخ المطابقة */
  /* prev: آخر مطابقة معتمدة، فنبدأ بعدها. learn: ما أكده المستخدم سابقاً */
  match: ({ order, accounts, to, prev, learn }) => {
    const chosen = order.map(i => sideFile(i, accounts)), full = chosen.map(x => x.rows), upto = full.map(L => L.filter(r => r.date <= to)); if (!prev && (!upto[0].length || !upto[1].length)) throw new Error('لا توجد حركات في أحد الكشفين حتى هذا التاريخ');
    // مع مطابقة معتمدة سابقة يكون الرصيد الافتتاحي محسوباً فيها
    if (!prev) chosen.forEach((x, s) => InterRead.openingRows(x).forEach(r => { if (r.date <= to) upto[s].unshift(r); }));
    words = learn || []; let got, k = null; if (prev) k = InterKeep.next(prev, full, to);
    const go = k ? k.free : upto, res = Inter.match(go[0], go[1], { keep: true, learn: words }); hint = res;
    if (k) { const j = InterKeep.join(k, res); got = j; const past = s => k.old.concat(k.hold).reduce((L, g) => L.concat(g.rows.filter(r => r.side === s)), []); raw = [0, 1].map(s => past(s).concat(k.free[s])); } else { got = res; raw = upto; }
    got.links.forEach((g, i) => { g.id = i + 1; }); const bad = Inter.check(got, raw[0], raw[1]); if (bad.length) throw new Error('المطابقة لم تجتز الفحص: ' + bad.slice(0, 3).join('، '));
    pack = Object.assign(InterReview.pack(got), { to, from: raw[0].concat(raw[1]).reduce((m, r) => Math.min(m, r.date), Infinity), marks: prev ? prev.marks : [], alerts: k ? k.alerts : [], unseen: k ? k.unseen : 0, cut: full[0].concat(full[1]).filter(r => r.date > to).length }); return pack;
  },
  /* مسودة أو مطابقة محفوظة نفتحها من جديد */
  load: ({ saved, learn }) => { pack = saved; words = learn || []; hint = null; raw = [0, 1].map(s => pack.rows.filter(r => r.side === s)); return true; },
  options: ({ row, skip }) => {
    const find = () => hint && hint.a.concat(hint.b).find(x => InterReview.id(x) === row); if (!find()) { const L = pack.rows.filter(r => !r.old).map(r => Object.assign({}, r, { checked: undefined, done: undefined })); hint = Inter.match(L.filter(r => !r.side), L.filter(r => r.side), { keep: true, learn: words }); }
    const r = find(), no = new Set(skip || []); if (!r) return []; r.link = null; return hint.options(r, 3 + no.size).filter(o => !no.has(o.row)).slice(0, 3);
  },
  /* النتيجة النهائية للاعتماد، بعد الفحص على الكشوف */
  seal: ({ ops, had }) => {
    const st = InterReview.open(pack, ops); if (st.skipped.length) throw new Error('تعذّر تطبيق قرار من قراراتك: ' + st.skipped[0].why); const bad = Inter.check(st, raw[0], raw[1]); if (bad.length) throw new Error('المطابقة لم تجتز الفحص، فلا يمكن اعتمادها: ' + bad.slice(0, 3).join('، '));
    const m = InterKeep.mark(st, pack.to), l = InterKeep.learn(st, had); return { m, learn: { words: l.words, off: l.off }, pack: Object.assign(InterReview.pack(st), { taught: l.taught, to: pack.to, from: pack.from, cut: pack.cut, alerts: pack.alerts, marks: pack.marks.concat(m) }) };
  },
  /* نعيد تطبيق القرارات هنا على نسخة المحرك الأصلية، ثم نفحص ونصدّر */
  excel: async ({ ops, cur, opt }) => {
    lib('XLSX', 'lib/xlsx-0.20.3.min.js'); lib('ExcelJS', 'lib/exceljs-4.4.0.min.js'); if (!self.InterSheet) importScripts('inter-sheet.js');
    const st = InterReview.open(pack, ops), libs = { ExcelJS, XLSX, Inter }, o = Object.assign({}, opt, { raw, marks: pack.marks.filter(m => m.cut < opt.C) }); if (st.skipped.length) throw new Error('تعذّر تطبيق قرار من قراراتك: ' + st.skipped[0].why);
    if (cur) { const f = await InterSheet.make(libs, st, cur, o); return { name: f.name, data: f.data }; }
    const all = await InterSheet.makeAll(libs, st, o); return { name: InterSheet.zipName(opt.co.map(c => c.short || c.name), opt.C), data: InterSheet.zip(all) };
  }
};
self.onmessage = async e => { const { n, job, x } = e.data; try { const out = await JOB[job](x || {}); self.postMessage({ n, out }, out && out.data ? [out.data.buffer] : []); } catch (err) { self.postMessage({ n, err: String((err && err.message) || err) }); } };
