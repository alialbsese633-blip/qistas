/* حفظ مطابقات الجواري بين شركتين في قاعدة قسطاس.
   المفاتيح: A<تاريخ> معتمدة، P كشوف مسودة المستخدم، D قراراته فيها، L ما تعلمناه من الزوج.
   الكشوف كبيرة فتُحفظ مرة واحدة، والقرارات صغيرة فتُحفظ بعد كل خطوة */
(function (root) {
'use strict';
const X = root.CTX, fail = root.Api.fail, Z = root.Store, K = root.InterKeep; let known = '';
const call = (action, extra) => root.Api.call(action, Object.assign({ pair: [X.a.code, X.b.code] }, extra), 120000), read = v => { try { return JSON.parse(v); } catch (e) { throw fail('broken', 'سجل غير مكتمل في القاعدة. لم يُغيَّر شيء، أعد التحميل'); } };
const load = async v => K.expand(await Z._unpack(read(v).z)), key = to => 'A' + root.InterRead.iso(to).replace(/-/g, '');
root.InterStore = {
  key,
  async open() {
    if (typeof CompressionStream !== 'function') throw fail('old', 'حدّث المتصفح لاستخدام المطابقة');
    const p = await call('pull'), d = p.docs, lv = p.user.level, last = p.list.length ? p.list[p.list.length - 1].k : ''; known = p.sign;
    const base = d.P ? read(d.P) : null; return { list: p.list, last: last ? await load(d[last]) : null, learn: d.L ? read(d.L) : null, can: { work: lv !== 'view', approve: lv === 'admin' || lv === 'approve' }, draft: base ? { after: base.after, pack: K.expand(await Z._unpack(base.z)), ops: d.D ? (x => (x.id === base.id ? x.ops : []))(read(d.D)) : [], id: base.id } : null };
  },
  async past(k) { const p = await call('pull', { k }); return load(p.docs[k]); },
  /* after: آخر اعتماد بُنيت عليه المسودة. إذا اعتمد غيرنا بعدها عرفنا أنها قديمة */
  async saveBase(pack, after) { const id = Date.now().toString(36); await call('push', { ops: [{ k: 'P', v: JSON.stringify({ id, after, z: await Z._pack(K.compact(pack)) }) }, { k: 'D', v: JSON.stringify({ id, ops: [] }) }] }); return id; },
  saveOps: (id, ops) => call('push', { ops: [{ k: 'D', v: JSON.stringify({ id, ops }) }] }),
  drop: () => call('push', { ops: [{ k: 'P', del: 1 }, { k: 'D', del: 1 }] }),
  saveLearn: L => call('push', { ops: [{ k: 'L', v: JSON.stringify(L) }] }),
  /* نقرأ السجل بعد الحفظ، ولا نعدّه محفوظاً إلا إذا رجع كاملاً */
  async approve(pack, m, learn) {
    const z = await Z._pack(K.compact(pack)), k = key(pack.to); known = (await call('push', { sign: known, ops: [{ k, v: JSON.stringify({ m, z }) }, { k: 'L', v: JSON.stringify(learn) }] })).sign;
    const p = await call('pull'); if (!p.docs[k] || read(p.docs[k]).z !== z) throw fail('verify', 'لم يتأكد الحفظ في القاعدة. أعد تحميل الصفحة وتحقق من السجل'); known = p.sign; await this.drop();
  },
  /* إلغاء الاعتماد يرجعها مسودة بكل قراراتها */
  async undo(pack, after, learn) { const id = Date.now().toString(36); known = (await call('push', { sign: known, ops: [{ k: 'P', v: JSON.stringify({ id, after, z: await Z._pack(K.compact(pack)) }) }, { k: 'D', v: JSON.stringify({ id, ops: [] }) }, { k: 'L', v: JSON.stringify(learn) }, { k: key(pack.to), del: 1 }] })).sign; return id; }
};
})(window);
