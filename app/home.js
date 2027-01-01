/* الشاشة الأولى: الدخول، ثم الشركات وبنوكها، والمستخدمون للإدارة */
(function () {
'use strict';
const $ = s => document.querySelector(s), app = $('#app'), top = $('#top');
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const count = (n, one, two, few, many) => n === 1 ? one : n === 2 ? two : n >= 3 && n <= 10 ? n + ' ' + few : n + ' ' + many;
const day = n => { const p = new Date(n * 86400000).toISOString().slice(0, 10).split('-'); return '<span class="num">' + p[2] + '/' + p[1] + '/' + p[0] + '</span>'; };
const LEVEL = { admin: ['الإدارة', 'كل الشركات، وإضافة المستخدمين والشركات والبنوك'], approve: ['اعتماد', 'تجهيز المطابقة واعتمادها في الشركات المحددة'], work: ['تجهيز المطابقة', 'رفع الملفات ومتابعة الناقص، دون اعتماد'], view: ['عرض فقط', 'يرى المطابقات المعتمدة ولا يغيّر شيئاً'] };
const ICON = {
  building: '<path d="M5 21V4h9v17M14 9h5v12M3 21h18M8 8h3M8 12h3M8 16h3"/>', globe: '<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>', school: '<path d="M2 9l10-5 10 5-10 5zM6 11.500V17c3 2.500 9 2.500 12 0v-5.500M22 9v6"/>',
  people: '<circle cx="9" cy="8" r="3.500"/><path d="M2.500 20c0-4 3-6 6.500-6s6.500 2 6.500 6M15.500 5a3.500 3.500 0 0 1 0 6.500M18 14.500c2.200.8 3.500 2.700 3.500 5.500"/>', food: '<path d="M7 3v18M4 3v5c0 2 1.500 3 3 3s3-1 3-3V3M17 21v-7M17 14c-3 0-3.500-11 0-11z"/>', shop: '<path d="M4 10v11h16V10M2.500 9L5 3h14l2.500 6c0 3-4.500 3-4.750 0 0 3-4.750 3-4.750 0 0 3-4.750 3-4.750 0 0 3-4.750 3-4.750 0zM10 21v-6h4v6"/>',
  leaf: '<path d="M5 19C3 9 10 4 20 4c0 10-5 17-15 15zM5 19c3-5 6-7.500 10-9.500"/>', truck: '<path d="M2 6h12v11H2zM14 10h4l4 4v3h-8"/><circle cx="7" cy="18" r="2"/><circle cx="17.500" cy="18" r="2"/>'
};
const icon = n => '<svg viewBox="0 0 24 24" aria-hidden="true">' + (ICON[n] || ICON.building) + '</svg>';
const badge = c => logos[c.code] ? '<div class="badge pic"><img src="' + esc(logos[c.code]) + '" alt=""><span>' + esc(c.code) + '</span></div>' : '<div class="badge">' + icon(c.icon) + '<span>' + esc(c.code) + '</span></div>';
let user = null, companies = [], last = {}, duos = {}, logos = {}, users = null, busy = false;

/* ---------- الميزان ---------- */
const stateOf = (c, b) => { const l = last[c.code + '-' + b.id]; return !l || !l.cut ? 'idle' : l.odd ? 'tilt' : l.left === 0 ? 'even' : l.left > 0 ? 'tilt' : 'even'; };
const beam = s => '<svg class="beam ' + s + '" viewBox="0 0 46 32" aria-hidden="true"><rect class="a" x="1" y="3" width="44" height="6" rx="1.7"/><rect class="b" x="1" y="13" width="44" height="6" rx="1.7"/><path class="c" d="M23 21.500l6.500 9h-13z"/></svg>';
const say = (c, b) => { const l = last[c.code + '-' + b.id]; return !l || !l.cut ? 'لم تبدأ المطابقة بعد' : l.odd ? 'حتى ' + day(l.cut) + '، وفيه فرق غير معروف السبب: <span class="num">' + (Number(l.odd) / 1000).toLocaleString('en-US', { minimumFractionDigits: 3 }) + '</span>' : l.left === 0 ? 'مطابق حتى ' + day(l.cut) : l.left > 0 ? 'مطابق حتى ' + day(l.cut) + '، ما عدا ' + count(Number(l.left), 'بنداً واحداً', 'بندين', 'بنود', 'بنداً') : 'آخر مطابقة حتى ' + day(l.cut); };

/* ---------- نوافذ ---------- */
function toast(t) { const o = $('.toast'); if (o) o.remove(); const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 4500); }
/* نافذة نموذج: تبقى مفتوحة حتى ينجح الحفظ، ويظهر الخطأ داخلها */
function form(title, body, yes, work) {
  const d = document.createElement('dialog'); d.className = 'form';
  d.innerHTML = '<form><h3>' + esc(title) + '</h3>' + body + '<div class="err" role="alert" hidden></div><div class="row"><button class="btn main">' + esc(yes) + '</button><button type="button" class="btn" data-x>رجوع</button></div></form>';
  const f = d.querySelector('form'), err = d.querySelector('.err'), go = d.querySelector('.main');
  const shut = () => { d.close(); d.remove(); }; d.querySelector('[data-x]').onclick = shut; d.onclose = () => d.remove();
  f.onsubmit = async e => { e.preventDefault(); err.hidden = true; go.disabled = true; try { await work(new FormData(f), f); shut(); } catch (x) { err.textContent = x.message; err.hidden = false; } go.disabled = false; };
  document.body.appendChild(d); d.showModal(); return d;
}
const field = (label, name, attrs, hint) => '<label class="f">' + label + '<input name="' + name + '" ' + (attrs || '') + '>' + (hint ? '<small>' + hint + '</small>' : '') + '</label>';
const oops = m => Api.fail('form', m);

/* ---------- الدخول ---------- */
function gate(kind, msg) {
  document.body.classList.add('out'); top.hidden = true;
  const pin = kind === 'pin';
  app.innerHTML = '<div class="gate"><form><div class="logo"><img src="icons/mark.svg" alt=""><div><b>قسطاس</b><span>مطابقة الحسابات البنكية</span></div></div>' + (kind === 'setup' ? '<h2>لم تُربط قاعدة البيانات بعد</h2><p>أكمل خطوات الربط الموجودة في ملف README داخل المشروع.</p>' :
    pin ? '<h2>اختر رمزك السري</h2><p class="sub">الرمز الحالي أعطتك إياه الإدارة. اختر رمزاً لا يعرفه غيرك.</p>' + field('الرمز الحالي', 'old', 'type="password" autocomplete="current-password" required dir="ltr"') + field('الرمز الجديد', 'p', 'type="password" autocomplete="new-password" minlength="8" required dir="ltr"', '8 خانات أو أكثر، والأفضل حروف وأرقام معاً') + field('أعد كتابة الرمز الجديد', 'p2', 'type="password" autocomplete="new-password" required dir="ltr"') :
      field('اسم المستخدم', 'u', 'autocomplete="username" autocapitalize="none" spellcheck="false" required dir="ltr"') + field('الرمز السري', 'p', 'type="password" autocomplete="current-password" required dir="ltr"')) +
    '<div class="err" role="alert"' + (msg ? '' : ' hidden') + '>' + esc(msg || '') + '</div>' + (kind === 'setup' ? '' : '<button class="btn main">' + (pin ? 'حفظ الرمز' : 'دخول') + '</button>') + '</form></div>';
  const f = $('.gate form'), err = f.querySelector('.err'), go = f.querySelector('.main');
  f.onsubmit = async e => {
    e.preventDefault(); const v = new FormData(f); err.hidden = true;
    try {
      if (pin && v.get('p') !== v.get('p2')) throw oops('الرمزان الجديدان غير متطابقين');
      go.disabled = true;
      if (pin) await Api.call('pin', { old: v.get('old'), p: v.get('p') }); else { const r = await Api.call('login', { u: v.get('u'), p: v.get('p') }); Api.keep(r.token); if (r.user.must) return gate('pin'); }
      await load();
    } catch (x) { err.textContent = x.message; err.hidden = false; go.disabled = false; if (x.code === 'auth' && pin) gate('login', x.message); }
  };
  const i = f.querySelector('input'); if (i) i.focus();
}
async function load() {
  try { const r = await Api.call('home'); user = r.user; companies = r.companies; last = r.last; duos = r.pairs || {}; logos = r.logos || {}; document.body.classList.remove('out'); render(); }
  catch (e) { if (e.code === 'must') gate('pin'); else if (e.code === 'setup') gate('setup'); else if (e.code === 'auth') gate('login'); else { document.body.classList.remove('out'); app.innerHTML = '<div class="empty"><p>' + esc(e.message) + '</p><p class="gap"><button class="btn main" data-a="load">إعادة المحاولة</button></p></div>'; } }
}

/* ---------- الشاشات ---------- */
const boss = () => user.level === 'admin';
function render() {
  if (!user) return;
  const h = location.hash.slice(1), at = h.startsWith('c/') ? decodeURIComponent(h.slice(2)) : '';
  top.hidden = false;
  top.innerHTML = '<a class="brand" href="#"><img src="icons/mark.svg" alt=""><b>قسطاس</b></a><div><h1>' + esc(user.name) + '</h1><p>' + LEVEL[user.level][0] + '</p></div><div class="acts">' + (boss() ? '<a class="btn" href="#">الشركات</a><a class="btn" href="#users">المستخدمون</a>' : '') + '<button class="btn" data-a="pin">تغيير الرمز</button><button class="btn" data-a="out">خروج</button></div>';
  const c = companies.find(x => x.code === at);
  if (h === 'users' && boss()) return people();
  app.innerHTML = c ? company(c) : list();
}
/* مطابقات لا تخص زوج شركات ولا تُحفظ: تُصدّر إلى إكسل */
const tools = () => (user.level === 'view' ? '' : '<div class="head second"><div><h2>أدوات المطابقة</h2><p>ترفع الملفات وتصدّر النتيجة إلى إكسل، ولا يُحفظ منها شيء.</p></div></div><div class="cos">' + [['inter.html?free=1', 'مطابقة أي حسابين', 'حساب مع حساب، من شركة واحدة أو شركتين'], ['booking.html', 'مطابقة بوكينج', 'تقرير الحجوزات مع حساب مستحقات بوكينج']].map(x => '<a class="firm pairing" href="' + x[0] + '"><div class="id"><div><h3>' + x[1] + '</h3><p>' + x[2] + '</p></div></div></a>').join('') + '</div>');
function list() {
  return '<div class="head"><div><h2>الشركات</h2></div>' + (boss() ? '<div class="push"><button class="btn main" data-a="co">إضافة شركة</button></div>' : '') + '</div>' + (companies.length ? '<div class="cos">' + companies.map(c => '<a class="firm" href="#c/' + esc(c.code) + '"><div class="id">' + badge(c) + '<div><h3>' + esc(c.name) + '</h3><p>' + esc(c.full) + '</p></div></div><ul class="mini">' + (banksOf(c).map(b => '<li>' + beam(stateOf(c, b)) + '<div><b>' + esc(b.name) + '</b><span>' + say(c, b) + '</span></div></li>').join('') || '<li><span>لا يوجد بنك مضاف</span></li>') + '</ul></a>').join('') + '</div>' : '<p class="empty">لا توجد شركة ضمن صلاحيتك. اطلب من الإدارة إضافتك.</p>') + tools();
}
/* «booking» ليس بنكاً: خانة تُحفظ فيها مطابقات بوكينج المعتمدة للشركة */
const banksOf = c => c.banks.filter(b => b.id !== 'booking');
function booking(c) {
  const l = last[c.code + '-booking']; if (user.level === 'view' && !(l && l.cut)) return '';
  const said = l && l.cut ? '<p>آخر مطابقة حتى ' + day(l.cut) + (l.left ? '، وبقي معلقاً ' + l.left : '') + '</p><p>اعتمدها ' + esc(l.by) + '، ' + esc(l.at) + '</p>' : '<p>لم تبدأ المطابقة بعد</p>';
  return '<div class="head second"><div><h2>مطابقة بوكينج</h2><p>عمولة بوكينج مع حساب مستحقاته، وقيد التسوية.</p></div></div><div class="cos"><a class="firm pairing" href="booking.html?c=' + encodeURIComponent(c.code) + '"><div class="id"><div><h3>بوكينج ' + esc(c.name) + '</h3>' + said + '</div></div></a></div>';
}
function company(c) {
  return '<p class="crumb"><a class="link" href="#">كل الشركات</a></p><div class="head"><div class="id">' + badge(c) + '<div><h3>' + esc(c.name) + '</h3><p>' + esc(c.full) + '</p></div></div>' + (boss() ? '<div class="push"><button class="btn" data-a="co" data-c="' + esc(c.code) + '">تعديل الشركة</button></div>' : '') + '</div><div class="accts">' +
    banksOf(c).map(b => { const l = last[c.code + '-' + b.id]; return '<a class="acct" href="bank.html?c=' + encodeURIComponent(c.code) + '&b=' + encodeURIComponent(b.id) + '">' + beam(stateOf(c, b)) + '<h3>' + esc(b.name) + '</h3><p class="say">' + say(c, b) + '</p>' + (l && l.cut ? '<p>اعتمدها ' + esc(l.by) + '، ' + esc(l.at) + '</p>' : '') + '</a>'; }).join('') + (boss() ? '<button class="acct add" data-a="bank" data-c="' + esc(c.code) + '">إضافة بنك</button>' : '') + '</div>' + booking(c) + pairs(c) + tools();
}
/* حال آخر مطابقة بين الشركتين: كل عملة لها فارق غير صفر */
const duo = (a, b) => duos[[a.code, b.code].sort().join('-')];
function duoSay(l) {
  if (!l || !l.cut) return 'لم تبدأ المطابقة بعد'; const K = Object.keys(l.cur || {}), off = K.filter(k => !l.cur[k].st);
  return 'آخر مطابقة حتى ' + day(l.cut) + (off.length ? '. الفارق: ' + off.map(k => esc(k) + ' <span class="num">' + (l.cur[k].gap / 1000).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 3 }) + '</span>').join('، ') : '، ولا يوجد فارق');
}
/* الجاري بين هذه الشركة وكل شركة أخرى ضمن الصلاحية. ترتيب الطرفين ثابت، فالمطابقة نفسها تُفتح من أي الشركتين */
function pairs(c) {
  const rest = companies.filter(x => x !== c && (user.level !== 'view' || duo(c, x))); if (!rest.length) return '';
  return '<div class="head second"><div><h2>مطابقات الجواري</h2><p>الحساب الجاري بين ' + esc(c.name) + ' والشركات الأخرى.</p></div></div><div class="cos">' + rest.map(x => { const p = companies.indexOf(x) < companies.indexOf(c) ? [x, c] : [c, x]; const l = duo(c, x), s = !l || !l.cut ? 'idle' : Object.values(l.cur || {}).every(v => v.st) ? 'even' : 'tilt'; return '<a class="firm pairing" href="inter.html?a=' + encodeURIComponent(p[0].code) + '&b=' + encodeURIComponent(p[1].code) + '"><div class="id">' + badge(x) + '<div><h3>مع ' + esc(x.name) + '</h3><p>' + duoSay(l) + '</p>' + (l && l.cut ? '<p>اعتمدها ' + esc(l.by) + '، ' + esc(l.at) + '</p>' : '') + '</div>' + beam(s) + '</div></a>'; }).join('') + '</div>';
}
async function people() {
  if (!users) { app.innerHTML = '<p class="empty">جارٍ فتح قائمة المستخدمين</p>'; try { users = (await Api.call('users')).users; } catch (e) { app.innerHTML = '<p class="empty">' + esc(e.message) + '</p>'; return; } if (location.hash !== '#users') return; }
  const nm = k => (companies.find(c => c.code === k) || { name: k }).name;
  app.innerHTML = '<div class="head"><div><h2>المستخدمون</h2><p>كل موظف يدخل باسمه ورمزه، ولا يرى إلا الشركات التي تحددها له.</p></div><div class="push"><button class="btn main" data-a="user">إضافة مستخدم</button></div></div><div class="wrap users"><table><thead><tr><th>الموظف</th><th>اسم المستخدم</th><th>الصلاحية</th><th>الشركات</th><th>الحالة</th><th></th></tr></thead><tbody>' +
    users.map(u => '<tr><td><b>' + esc(u.name) + '</b></td><td><span class="num">' + esc(u.u) + '</span></td><td>' + LEVEL[u.level][0] + '</td><td>' + (u.level === 'admin' ? 'كل الشركات' : esc(u.companies.map(nm).join('، ')) || '<span class="miss">لا شيء</span>') + '</td><td><span class="tag ' + (u.off || u.locked ? 'bad' : u.must ? 'warn' : 'book') + '">' + (u.off ? 'موقوف' : u.locked ? 'مقفل ربع ساعة' : u.must ? 'لم يغيّر رمزه بعد' : 'يعمل') + '</span></td><td><button class="link" data-a="user" data-u="' + esc(u.u) + '">تعديل</button></td></tr>').join('') + '</tbody></table></div>';
}

/* ---------- النماذج ---------- */
function userForm(u) {
  const x = u || { level: 'work', companies: [] };
  const d = form(u ? 'تعديل ' + u.name : 'إضافة مستخدم', field('اسم الموظف', 'name', 'required maxlength="60" value="' + esc(x.name || '') + '"') + (u ? '' : field('اسم المستخدم', 'u', 'required dir="ltr" autocapitalize="none" autocomplete="off" pattern="[A-Za-z0-9._\\-]{2,30}"', 'حروف إنجليزية أو أرقام دون مسافات')) +
    field(u ? 'رمز جديد' : 'الرمز السري', 'p', (u ? '' : 'required ') + 'dir="ltr" autocomplete="off" minlength="8"', u ? 'اتركه فارغاً إن لم ترد تغييره' : '8 خانات أو أكثر. سيُطلب من الموظف تغييره عند أول دخول') +
    '<label class="f">الصلاحية<select name="level">' + Object.keys(LEVEL).map(k => '<option value="' + k + '"' + (x.level === k ? ' selected' : '') + '>' + LEVEL[k][0] + '</option>').join('') + '</select><small data-lv></small></label><fieldset data-co><legend>الشركات المسموحة</legend><div class="checks">' + companies.map(c => '<label><input type="checkbox" name="co" value="' + esc(c.code) + '"' + (x.companies.includes(c.code) ? ' checked' : '') + '>' + esc(c.name) + '</label>').join('') + '</div></fieldset>' +
    (u && u.u !== user.u ? '<fieldset><label style="display:flex;gap:10px"><input type="checkbox" name="off"' + (u.off ? ' checked' : '') + '>إيقاف الحساب، ويخرج فوراً من كل أجهزته</label></fieldset>' : ''), u ? 'حفظ التعديل' : 'إضافة المستخدم', async v => {
    const lv = v.get('level'), co = v.getAll('co'); if (lv !== 'admin' && !co.length) throw oops('حدد شركة واحدة على الأقل');
    users = (await Api.call('saveUser', { create: !u, p: v.get('p') || undefined, user: { u: u ? u.u : v.get('u'), name: v.get('name'), level: lv, companies: lv === 'admin' ? [] : co, off: !!v.get('off') } })).users;
    render(); toast(u ? 'حُفظ التعديل' : 'أُضيف المستخدم. أعطه اسم المستخدم والرمز');
  });
  const s = d.querySelector('select'), show = () => { d.querySelector('[data-lv]').textContent = LEVEL[s.value][1]; d.querySelector('[data-co]').hidden = s.value === 'admin'; }; s.onchange = show; show();
}
/* يصغّر الصورة قبل حفظها، ويعيد رسمها فلا يبقى فيها إلا الصورة */
async function shrink(file) {
  let b; try { b = await createImageBitmap(file); } catch (e) { throw oops('تعذّر فتح الصورة. اختر ملف PNG أو JPG'); }
  for (let k = Math.min(1, 220 / b.width, 160 / b.height); ; k *= 0.8) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); c.getContext('2d').drawImage(b, 0, 0, c.width, c.height); const u = c.toDataURL('image/png'); if (u.length <= 45000) return u; }
}
const saveCos = async L => { companies = (await Api.call('saveCompanies', { companies: L })).companies; render(); };
function coForm(c) {
  form(c ? 'تعديل ' + c.name : 'إضافة شركة', field('اسم الشركة', 'name', 'required maxlength="60" value="' + esc(c ? c.name : '') + '"') + field('الاسم الكامل أو الوصف', 'full', 'maxlength="100" value="' + esc(c ? c.full : '') + '"') + (c ? '' : field('رمز الشركة', 'code', 'required dir="ltr" pattern="[A-Za-z0-9]{2,5}" maxlength="5"', 'من حرفين إلى 5 بالإنجليزية، مثل NS. لا يتغير بعد الإضافة')) +
    '<label class="f">لوجو الشركة<input type="file" name="logo" accept="image/png,image/jpeg,image/webp"><small>صورة PNG أو JPG. يُحفظ في قاعدتك الخاصة</small></label>' + (c && logos[c.code] ? '<label class="rm"><input type="checkbox" name="nologo">حذف اللوجو الحالي</label>' : '') + '<fieldset><legend>أو اختر رسماً بدل اللوجو</legend><div class="icons">' + Object.keys(ICON).map(k => '<label><input type="radio" name="icon" value="' + k + '"' + ((c ? c.icon : 'shop') === k ? ' checked' : '') + ' aria-label="' + k + '"><span class="badge">' + icon(k) + '</span></label>').join('') + '</div></fieldset>', c ? 'حفظ التعديل' : 'إضافة الشركة', async v => {
    const o = { name: v.get('name'), full: v.get('full'), icon: v.get('icon') }, file = v.get('logo'), code = c ? c.code : v.get('code').toUpperCase(), img = file && file.size ? await shrink(file) : v.get('nologo') ? '' : null;
    await saveCos(c ? companies.map(x => (x.code === c.code ? Object.assign({}, x, o) : x)) : companies.concat(Object.assign({ code: v.get('code').toUpperCase(), banks: [{ id: 'muscat', name: 'بنك مسقط' }, { id: 'dhofar', name: 'بنك ظفار' }] }, o)));
    if (img !== null) { await Api.call('saveLogo', { co: code, img }); logos[code] = img; render(); }
    toast(c ? 'حُفظ التعديل' : 'أُضيفت الشركة ومعها بنك مسقط وبنك ظفار');
  });
}
const KNOWN = [['nbo', 'البنك الوطني العماني'], ['sohar', 'صحار الدولي'], ['oab', 'بنك عمان العربي'], ['ahli', 'البنك الأهلي'], ['nizwa', 'بنك نزوى'], ['alizz', 'بنك العز الإسلامي'], ['muscat', 'بنك مسقط'], ['dhofar', 'بنك ظفار']];
function bankForm(c) {
  form('إضافة بنك إلى ' + c.name, '<label class="f">البنك<input name="name" list="bankList" required maxlength="60"><small>اختر من القائمة أو اكتب اسماً آخر. لو كان للشركة حسابان في بنك واحد فاكتب ما يميزهما، مثل: بنك مسقط، حساب التوفير</small></label><datalist id="bankList">' + KNOWN.filter(k => !c.banks.some(b => b.name === k[1])).map(k => '<option value="' + k[1] + '">').join('') + '</datalist>', 'إضافة البنك', async v => {
    const name = v.get('name').trim(), k = KNOWN.find(x => x[1] === name) || KNOWN.find(x => name.startsWith(x[1])); if (c.banks.some(b => b.name === name)) throw oops('هذا البنك مضاف');
    let id = k ? k[0] : 'bank', n = 2; while (c.banks.some(b => b.id === id)) id = (k ? k[0] : 'bank') + n++;
    await saveCos(companies.map(x => (x.code === c.code ? Object.assign({}, x, { banks: x.banks.concat({ id, name }) }) : x))); toast('أُضيف البنك');
  });
}
document.addEventListener('click', async e => {
  const t = e.target.closest('[data-a]'); if (!t || busy) return; const c = companies.find(x => x.code === t.dataset.c);
  switch (t.dataset.a) {
    case 'load': load(); break;
    case 'co': coForm(c); break;
    case 'bank': bankForm(c); break;
    case 'user': userForm(t.dataset.u && users.find(u => u.u === t.dataset.u)); break;
    case 'pin': gate('pin'); break;
    case 'out': busy = true; await Api.call('logout').catch(() => {}); Api.keep(null); user = users = null; companies = []; last = {}; duos = {}; logos = {}; busy = false; history.replaceState(null, '', './'); gate('login'); break;
  }
});
addEventListener('hashchange', () => { if (user) { render(); scrollTo(0, 0); } });
if (!Api.ready) gate('setup'); else if (Api.token()) load(); else gate('login');
})();
