/* يعمل في الخلفية: قراءة الملفين والمطابقة والتصدير، حتى لا تتجمد الصفحة. لا يرسل شيئاً خارج المتصفح */
'use strict';
/* global importScripts, XLSX, ExcelJS, InterRead, Inter, InterReview, InterSheet */
importScripts('inter-read.js', 'inter-engine.js', 'inter-review.js');
const books = [null, null], files = [null, null]; let raw = null, res = null, pack = null;
const lib = (name, src) => { if (!self[name]) importScripts(src); };
const lean = f => { const o = Object.assign({}, f); delete o.rows; return o; };
const JOB = {
  read: ({ slot, buf, opt }) => {
    lib('XLSX', 'lib/xlsx-0.20.3.min.js');
    if (buf) { files[slot] = null; try { books[slot] = XLSX.read(new Uint8Array(buf), { raw: true }); } catch (e) { throw new Error('تعذّر فتح الملف. تأكد أنه ملف إكسل صحيح'); } }
    const f = InterRead.read(XLSX, books[slot], opt || {}); files[slot] = f.rows ? f : null; return lean(f);
  },
  sides: ({ companies }) => InterRead.sides(files[0], files[1], companies),
  /* order: أي ملف هو الطرف الأول. accounts: الحسابات المختارة لكل ملف. to: تاريخ المطابقة */
  match: ({ order, accounts, to }) => {
    const full = order.map(i => (accounts && accounts[i] ? InterRead.pickAccounts(files[i], accounts[i]) : files[i]).rows); raw = full.map(L => L.filter(r => r.date <= to)); if (!raw[0].length || !raw[1].length) throw new Error('لا توجد حركات في أحد الكشفين حتى هذا التاريخ');
    res = Inter.match(raw[0], raw[1], { keep: true }); const bad = Inter.check(res, raw[0], raw[1]); if (bad.length) throw new Error('المطابقة لم تجتز الفحص: ' + bad.slice(0, 3).join('، ')); pack = InterReview.pack(res); pack.cut = full[0].length + full[1].length - raw[0].length - raw[1].length; return pack;
  },
  options: ({ row }) => { const r = res.a.concat(res.b).find(x => InterReview.id(x) === row); return r ? res.options(r, 3) : []; },
  /* نعيد تطبيق القرارات هنا على نسخة المحرك الأصلية، ثم نفحص ونصدّر */
  excel: async ({ ops, cur, opt }) => {
    lib('XLSX', 'lib/xlsx-0.20.3.min.js'); lib('ExcelJS', 'lib/exceljs-4.4.0.min.js'); if (!self.InterSheet) importScripts('inter-sheet.js');
    const st = InterReview.open(pack, ops), libs = { ExcelJS, XLSX, Inter }, o = Object.assign({}, opt, { raw }); if (st.skipped.length) throw new Error('تعذّر تطبيق قرار من قراراتك: ' + st.skipped[0].why);
    if (cur) { const f = await InterSheet.make(libs, st, cur, o); return { name: f.name, data: f.data }; }
    const all = await InterSheet.makeAll(libs, st, o); return { name: InterSheet.zipName(opt.co.map(c => c.short || c.name), opt.C), data: InterSheet.zip(all) };
  }
};
self.onmessage = async e => { const { n, job, x } = e.data; try { const out = await JOB[job](x || {}); self.postMessage({ n, out }, out && out.data ? [out.data.buffer] : []); } catch (err) { self.postMessage({ n, err: String((err && err.message) || err) }); } };
