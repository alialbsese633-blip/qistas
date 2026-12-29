/* الاتصال بقاعدة قسطاس. كل صلاحية تُفحص في القاعدة نفسها، وهذه الصفحة تعرض الرد فقط */
(function (root) {
'use strict';
const KEY = 'qistas_token', URL_ = String((root.QISTAS || {}).API_URL || '').trim();
const fail = (code, msg) => Object.assign(new Error(msg), { code });
const SAY = {
  auth: 'انتهت جلسة الدخول. ادخل من جديد', bad: 'اسم المستخدم أو الرمز غير صحيح', locked: 'محاولات خاطئة كثيرة. انتظر ربع ساعة ثم حاول', off: 'هذا الحساب موقوف. راجع الإدارة',
  forbidden: 'صلاحيتك لا تسمح بهذا', must: 'غيّر رمزك أولاً من الصفحة الرئيسية', weak: 'اختر رمزاً أصعب: 8 خانات أو أكثر، وليس أرقاماً متتالية أو مكررة أو رمزك السابق', busy: 'القاعدة مشغولة. حاول بعد لحظات',
  stale: 'اعتمد أو ألغى مستخدم آخر مطابقة بعد فتحك للصفحة. أعد تحميل الصفحة ثم أكمل', order: 'توجد مطابقة معتمدة بتاريخ أحدث. أعد تحميل الصفحة', scope: 'هذه الشركة أو البنك أو المستخدم غير موجود', exists: 'اسم المستخدم موجود. اختر اسماً آخر',
  name: 'اسم المستخدم حروف إنجليزية أو أرقام دون مسافات، من خانتين إلى 30', fields: 'أكمل الخانات. رمز الشركة من خانتين إلى 5 بالإنجليزية ولا يتكرر', lastadmin: 'لا يمكن إيقاف آخر مدير أو تغيير صلاحيته', logo: 'الصورة كبيرة أو غير صالحة. اختر صورة PNG أو JPG', self: 'لا يمكنك إيقاف حسابك', hasdata: 'لا يمكن حذف شركة أو بنك له مطابقات محفوظة'
};
let mem = null;
const token = () => { try { return sessionStorage.getItem(KEY); } catch (e) { return mem; } };
const keep = t => { mem = t; try { if (t) sessionStorage.setItem(KEY, t); else sessionStorage.removeItem(KEY); } catch (e) { /* التخزين مقفل: تبقى الجلسة لهذه الصفحة فقط */ } };
async function call(action, extra, ms) {
  if (!URL_) throw fail('setup', 'لم تُربط قاعدة قسطاس بعد');
  if (action !== 'login' && !token()) throw fail('auth', SAY.auth);
  const c = new AbortController(), k = setTimeout(() => c.abort(), ms || 60000); let r;
  try { r = await (await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(Object.assign({ action, t: action === 'login' ? undefined : token() }, extra)), signal: c.signal })).json(); }
  catch (e) { throw fail('net', 'تعذّر الاتصال بقاعدة قسطاس. تأكد من الإنترنت'); } finally { clearTimeout(k); }
  if (!r || !r.ok) { const e = (r && r.error) || 'server'; if (e === 'auth') keep(null); throw fail(e, SAY[e] || 'لم تكتمل العملية في القاعدة. حاول مرة ثانية'); }
  return r;
}
/* خروج تلقائي بعد نصف ساعة دون حركة */
let seen = Date.now(); ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach(e => root.addEventListener(e, () => { seen = Date.now(); }, { passive: true }));
setInterval(() => { if (Date.now() - seen > 18e5 && token()) { const t = token(); keep(null); fetch(URL_, { method: 'POST', body: JSON.stringify({ action: 'logout', t }) }).catch(() => {}); location.replace('./'); } }, 30000);
/* لا تُعرض الصفحة داخل موقع آخر */
if (root.top !== root.self) { document.documentElement.hidden = true; throw new Error('framed'); }
root.Api = { call, token, keep, fail, ready: !!URL_ };
})(window);
