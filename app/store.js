/* حفظ مطابقات شركة وبنك واحد في قاعدة قسطاس.
   المفاتيح: A<تاريخ> مطابقة معتمدة، D مسودة المستخدم نفسه، T<بصمة> متابعة بند ناقص. */
(function (root) {
'use strict';
const X = root.CTX, fail = root.Api.fail, at = () => new Date().toISOString();
let user = null, known = '';
const call = (action, extra) => root.Api.call(action, Object.assign({ co: X.co, bank: X.bank }, extra));
/* ضغط البيانات حتى تفتح الصفحة بسرعة */
async function pipe(bytes, s) { return new Uint8Array(await new Response(new Blob([bytes]).stream().pipeThrough(s)).arrayBuffer()); }
function fold(o) { const at = new Map(), t = []; const w = v => { if (typeof v === 'string' && v.length > 20) { if (!at.has(v)) { at.set(v, t.length); t.push(v); } return { $: at.get(v) }; } if (Array.isArray(v)) return v.map(w); if (v && typeof v === 'object') { const x = {}; for (const k in v) if (v[k] !== undefined) x[k] = w(v[k]); return x; } return v; }; return { o: w(o), t }; }
function unfold(p) { const w = v => { if (Array.isArray(v)) return v.map(w); if (v && typeof v === 'object') { if (typeof v.$ === 'number') return p.t[v.$]; const x = {}; for (const k in v) x[k] = w(v[k]); return x; } return v; }; return w(p.o); }
async function pack(o) { const b = await pipe(new TextEncoder().encode(JSON.stringify(fold(o))), new CompressionStream('gzip')); let s = ''; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode.apply(null, b.subarray(i, i + 8192)); return btoa(s); }
async function unpack(z) { return unfold(JSON.parse(new TextDecoder().decode(await pipe(Uint8Array.from(atob(z), c => c.charCodeAt(0)), new DecompressionStream('gzip'))))); }
function print(s) { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return (b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0'); }
const push = (ops, extra) => call('push', Object.assign({ ops }, extra));
const read = v => { try { return JSON.parse(v); } catch (e) { throw fail('broken', 'سجل غير مكتمل في القاعدة. لم يُغيَّر شيء، أعد التحميل'); } };
const meta = st => (st ? { cut: st.cutoff, bank: st.bankBal, book: st.bookBal, left: st.summary.left, odd: st.summary.odd, by: st.summary.by, at: st.summary.at } : {});
const key = cutIso => 'A' + cutIso.replace(/-/g, '');
const Store = {
  async open() {
    if (typeof CompressionStream !== 'function') throw fail('old', 'حدّث المتصفح لاستخدام المطابقة');
    const p = await call('pull'), d = p.docs, track = {}; user = p.user; known = p.sign;
    Object.keys(d).filter(k => k[0] === 'T').forEach(k => { const r = read(d[k]); track[r.k] = r; });
    const full = user.level === 'admin', lv = user.level;
    return { user, can: { work: full || lv === 'work' || lv === 'approve', approve: full || lv === 'approve' }, track, draft: d.D ? await unpack(read(d.D).z) : null, history: await Promise.all(Object.keys(d).filter(k => k[0] === 'A').sort().map(k => unpack(read(d[k]).z))) };
  },
  async saveDraft(d) { await push([d ? { k: 'D', v: JSON.stringify({ at: at(), z: await pack(d) }) } : { k: 'D', del: 1 }]); },
  async saveTrack(list) {
    const t0 = at(), by = user.name || '';
    await push(list.map(t => ({ k: 'T' + print(t.k), v: JSON.stringify({ k: t.k, who: String(t.who || '').slice(0, 80), st: t.st, note: String(t.note || '').slice(0, 1000), snap: t.snap, at: t0, by }) })));
    list.forEach(t => { t.at = t0; t.by = by; });
  },
  /* يُقرأ السجل من القاعدة بعد الحفظ، ولا نعدّه محفوظاً إلا إذا رجع كاملاً */
  async approve(st, cutIso) {
    const z = await pack(st), k = key(cutIso), r = await push([{ k, v: JSON.stringify({ at: at(), by: user.name || '', z }) }, { k: 'D', del: 1 }], { sign: known, meta: meta(st) });
    known = r.sign; const p = await call('pull'); if (!p.docs[k] || read(p.docs[k]).z !== z) throw fail('verify', 'لم يتأكد الحفظ في القاعدة. أعد تحميل الصفحة وتحقق من السجل');
    known = p.sign;
  },
  async undo(cutIso, draft, prev) {
    const ops = [{ k: key(cutIso), del: 1 }]; if (draft) ops.unshift({ k: 'D', v: JSON.stringify({ at: at(), z: await pack(draft) }) });
    known = (await push(ops, { sign: known, meta: meta(prev) })).sign;
  }
};
root.Store = Store; Store._pack = pack; Store._unpack = unpack;
})(window);
