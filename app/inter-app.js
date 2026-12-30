/* شاشة مطابقة الجواري: رفع الكشفين، تأكيد الطرفين والتاريخ، النتيجة، المراجعة، الحفظ والاعتماد، التصدير.
   كل الحساب في الخلفية (inter-work.js) وفي inter-review.js. هنا العرض والأزرار فقط */
(function () {
'use strict';
const X = window.CTX, R = window.InterRead, I = window.Inter, V = window.InterReview, app = document.getElementById('app'), acts = document.getElementById('acts'), sync = document.getElementById('sync'), $ = s => document.querySelector(s);
const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const N = [X.a.name, X.b.name], FREE = !!X.free, num = n => '<span class="num' + (n < 0 ? ' neg' : '') + '">' + R.money(n) + '</span>', day = n => '<span class="num">' + R.fmtDay(n) + '</span>';
const PAGE = 60, F = [{ parts: [] }, { parts: [] }]; let nextPart = 1; let step = 'files', err = '', sides = null, order = null, picked = [null, null], to = '', busy = '', st = null, sum = null, cut = 0;
let evenAt = null; let cur = '', tab = 'look', q = '', lim = PAGE, sel = new Set(), opened = new Set(), told = new Map(), alts = new Map(), who = '';
/* kept: ما في القاعدة. ro: نعرض مطابقة معتمدة ولا نغيّرها. draft: رقم المسودة المحفوظة */
const DB = window.InterStore; let kept = null, ro = null, draft = '', dirty = false, saving = null, slow = 0, bad = '';

/* ---------- الخلفية ---------- */
let worker = null, seq = 0; const wait = new Map();
function start() {
  worker = new Worker('app/inter-work.js');
  worker.onmessage = e => { const w = wait.get(e.data.n); if (!w) return; wait.delete(e.data.n); if (e.data.err !== undefined) w.no(new Error(e.data.err)); else w.ok(e.data.out); };
  worker.onerror = () => { wait.forEach(w => w.no(new Error('توقفت المعالجة. حدّث الصفحة وأعد رفع الملفين'))); wait.clear(); };
}
const job = (name, x, move) => new Promise((ok, no) => { if (!worker) start(); const n = ++seq; wait.set(n, { ok, no }); worker.postMessage({ n, job: name, x }, move || []); });

/* ---------- نوافذ ---------- */
function toast(t) { const o = $('.toast'); if (o) o.remove(); const e = document.createElement('div'); e.className = 'toast'; e.setAttribute('role', 'status'); e.textContent = t; document.body.appendChild(e); setTimeout(() => e.remove(), 4500); }
function ask(title, body, yes, inner) {
  return new Promise(ok => {
    const d = document.createElement('dialog'), end = v => { if (d.open) d.close(); d.remove(); ok(v); }; // لا ننتظر حدث الإغلاق: المتصفح قد يؤخره إذا كانت النافذة في الخلفية
    d.innerHTML = '<form method="dialog"><h3>' + esc(title) + '</h3><p>' + esc(body) + '</p>' + (inner || '') + '<div class="row"><button class="btn main" value="1">' + esc(yes) + '</button><button class="btn" value="" formnovalidate>رجوع</button></div></form>';
    d.querySelector('form').onsubmit = e => { e.preventDefault(); end(e.submitter && e.submitter.value ? new FormData(e.target) : null); };
    d.onclose = () => end(null); document.body.appendChild(d); d.showModal();
  });
}
function download(data, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([data], { type: name.endsWith('.zip') ? 'application/zip' : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }

/* ---------- الحفظ ---------- */
/* المسودة تُحفظ وحدها بعد كل قرار. حفظ واحد في كل مرة، والأحدث يكفي */
const lastKey = () => (kept.list.length ? kept.list[kept.list.length - 1].k : ''), lastCut = () => (kept.last ? kept.last.to : null), words = () => (kept.learn && kept.learn.words || []).filter(w => w.n > 1);
const status = () => (step !== 'result' || ro ? '' : FREE ? 'لا تُحفظ: صدّرها إلى إكسل' : bad ? 'لم يُحفظ عملك' : dirty || saving ? 'جارٍ الحفظ' : 'محفوظ، ولم يُعتمد بعد');
function flag() { sync.textContent = status(); sync.classList.toggle('miss', !!bad && step === 'result' && !ro); const p = $('#unsaved'); if (p) { p.hidden = !bad; p.querySelector('span').textContent = bad; } }
function touch() { if (ro) return; dirty = true; bad = ''; flag(); clearTimeout(slow); slow = setTimeout(flush, 900); }
async function flush() {
  clearTimeout(slow); while (saving) await saving; if (!dirty || !st || ro) return !bad; dirty = false;
  saving = (async () => { try { if (!draft) draft = await DB.saveBase(st.base, lastKey()); await DB.saveOps(draft, st.ops); bad = ''; } catch (e) { dirty = true; bad = e.message; } })();
  await saving; saving = null; flag(); return !bad;
}
function show(p, ops, key) { st = V.open(p, ops); cut = p.cut || 0; to = R.iso(p.to); ro = key || null; refresh(); cur = Object.keys(sum).sort((a, b) => sum[b].ask - sum[a].ask || Math.abs(sum[b].gap) - Math.abs(sum[a].gap))[0]; tab = !ro && p.alerts.length ? 'alert' : !ro && V.needs(st, cur).look.length ? 'look' : 'gap'; step = 'result'; sel.clear(); opened.clear(); told.clear(); alts.clear(); q = ''; who = ''; lim = PAGE; bad = ''; dirty = false; }
/* عمل له انتظار: نقفل الأزرار ونعرض السبب إذا فشل */
async function heavy(say, f) { busy = 'x'; document.body.classList.add('busy'); toast(say); try { return await f(); } catch (e) { await ask('لم تكتمل العملية', e.message, 'حسناً'); return null; } finally { busy = ''; document.body.classList.remove('busy'); } }
async function begin() {
  app.innerHTML = '<div class="empty"><p>جارٍ فتح آخر مطابقة محفوظة</p><progress></progress></div>';
  try { kept = await DB.open(); } catch (e) { app.innerHTML = '<div class="empty"><p></p><p class="gap"><button class="btn main" data-a="reload">إعادة المحاولة</button></p></div>'; app.querySelector('p').textContent = e.message; return; }
  if (!kept.can.work) { if (kept.last) { await job('load', { saved: kept.last }); show(kept.last, [], lastKey()); render(); } else app.innerHTML = '<p class="empty">صلاحيتك عرض فقط، ولا توجد مطابقة معتمدة لعرضها بعد.</p>'; return; }
  if (kept.draft && kept.draft.after === lastKey()) { await resume(); return; } render();
}
async function resume() { await job('load', { saved: kept.draft.pack, learn: words() }); draft = kept.draft.id; show(kept.draft.pack, kept.draft.ops, null); render(); toast('رجعنا إلى حيث توقفت'); }
async function approve() {
  const L = Object.keys(sum), left = L.reduce((n, c) => n + sum[c].ask, 0), reds = L.reduce((n, c) => n + sum[c].red, 0);
  const v = await ask('اعتماد المطابقة حتى ' + R.fmtDay(st.base.to), 'المطابقة التالية تبدأ بعد هذا التاريخ، ويُرحّل إليها كل ما لم يُحل: ' + V.moves(reds) + ' لم تقيد، والفروق.' + (left ? ' وبقي ' + left + ' لم تراجعها، وستُرحّل أيضاً.' : ''), 'نعم، اعتمدها', '<div class="wrap"><table class="gaps"><thead><tr><th>العملة</th><th class="num">الفارق</th></tr></thead><tbody>' + L.map(c => '<tr><td>' + esc(c) + '</td><td class="num">' + num(sum[c].gap) + '</td></tr>').join('') + '</tbody></table></div>'); if (!v) return;
  const done = await heavy('جارٍ الاعتماد والتأكد من الحفظ', async () => { clearTimeout(slow); while (saving) await saving; const s = await job('seal', { ops: st.ops, had: kept.learn }); await DB.approve(s.pack, s.m, s.learn); dirty = false; await job('load', { saved: s.pack }); kept = await DB.open(); return s; }); if (!done) { touch(); return; }
  draft = ''; show(kept.last, [], lastKey()); render(); scrollTo(0, 0); toast('اعتُمدت المطابقة وتأكدنا من حفظها');
}
async function unapprove() {
  if (!(await ask('إلغاء الاعتماد', 'ترجع المطابقة حتى ' + R.fmtDay(st.base.to) + ' مسودة عندك بكل قراراتها، ولا تظهر لغيرك حتى تعتمدها من جديد.' + (kept.draft ? ' والمسودة التي بدأتها بعدها ستُحذف.' : ''), 'نعم، ألغِ الاعتماد'))) return;
  const p = Object.assign({}, kept.last, { marks: kept.last.marks.slice(0, -1), taught: undefined }), before = kept.list.length > 1 ? kept.list[kept.list.length - 2].k : '';
  if (!(await heavy('جارٍ إلغاء الاعتماد', async () => { await DB.undo(p, before, InterKeep.unlearn(kept.learn, kept.last.taught)); kept = await DB.open(); return true; }))) return; await resume();
}
async function openPast(k) { const p = k === lastKey() ? kept.last : await heavy('جارٍ فتح المطابقة', () => DB.past(k)); if (!p) return; await job('load', { saved: p }); show(p, [], k); render(); scrollTo(0, 0); }
/* ما هو محفوظ لهذا الزوج، فوق خانتي الملفين */
function shelf() {
  const L = kept.list.slice().reverse(), W = kept.learn && kept.learn.words || [], old = kept.draft && kept.draft.after !== lastKey();
  return (kept.draft && !old ? '<div class="err note"><b>عندك مطابقة لم تعتمدها حتى ' + day(kept.draft.pack.to) + '</b>\n<button class="btn small main" data-a="resume">أكملها</button> <button class="btn small" data-a="drop">احذفها وابدأ من جديد</button></div>' : '') + (old ? '<div class="err note"><b>عندك مسودة قديمة</b>\nاعتُمدت أو أُلغيت مطابقة بعد أن بدأتها، فلا يمكن إكمالها. ارفع الكشفين لتبدأ من جديد. <button class="btn small" data-a="drop">حذف المسودة</button></div>' : '') +
    (L.length ? '<section class="shelf"><h3>المطابقات المعتمدة</h3><ul>' + L.map(x => '<li><div><b>حتى ' + day(x.m.cut) + '</b><small>اعتمدها ' + esc(x.by) + '، ' + esc(x.at) + '</small></div><button class="btn small" data-a="past" data-k="' + esc(x.k) + '">عرضها</button></li>').join('') + '</ul><p class="foot">المطابقة الجديدة تبدأ بعد ' + day(lastCut()) + '. ارفع الكشف كاملاً إن أمكن، حتى نتأكد أن ما اعتمدته لم يتغير.</p></section>' : '') +
    (W.length ? '<details class="shelf"><summary>كلمات تعلمناها من قراراتك (' + W.length + ')</summary><p class="foot">إذا أكدت مرتين أن كلمتين مختلفتين تعنيان الشيء نفسه، نستعملهما دليلاً إضافياً فقط. لا تغيّر أي مطابقة معتمدة.</p><ul>' + W.slice(0, 100).map(w => '<li><div>' + esc(w.a) + ' = ' + esc(w.b) + '<small>أكدتها ' + (w.n === 1 ? 'مرة، ولا نستعملها بعد' : w.n === 2 ? 'مرتين' : w.n + ' مرات') + '</small></div><button class="btn small" data-a="forget" data-x="' + esc(w.a) + '" data-y="' + esc(w.b) + '">حذف</button></li>').join('') + '</ul></details>' : '');
}

/* ---------- 1. الملفان ---------- */
/* نحفظ اختيار الأعمدة لكل شكل ملف: عناوين الأعمدة فقط، ولا شيء من الحركات */
const KEEP = 'qistas-inter-cols', saved = () => { try { return JSON.parse(localStorage.getItem(KEEP)) || {}; } catch (e) { return {}; } };
/* كل طرف قائمة ملفات. F[i].info هو الملفات مدمجة، ولا يوجد إلا إذا قُرئت كلها */
async function read(i, p, opt, buf) {
  p.busy = true; p.err = ''; F[i].info = null; F[i].err = ''; sides = null; err = ''; render();
  try {
    p.opt = Object.assign({}, buf ? {} : p.opt, opt); p.info = await job('read', { slot: i, part: p.id, buf, opt: p.opt }, buf ? [buf] : []);
    if (p.info.need === 'map' && !p.opt.map) { const m = saved()[p.info.sign]; if (m) { p.opt = Object.assign({}, p.opt, { map: m, sheet: p.info.sheet, row: p.info.row }); p.info = await job('read', { slot: i, part: p.id, opt: p.opt }); } }
  } catch (e) { p.info = null; p.err = e.message; }
  p.busy = false; await combine(i);
}
async function combine(i) {
  const f = F[i], L = f.parts; f.info = null; f.err = ''; sides = null; err = ''; f.name = L.map(p => p.name).join(' + ');
  if (L.length && L.every(p => p.info && p.info.ok && !p.busy)) { try { f.info = await job('merge', { slot: i, list: L.map(p => ({ part: p.id, name: p.name })) }); } catch (e) { f.err = e.message; } }
  if (F.every(x => x.info)) await know(); render();
}
async function take(i, files) {
  const L = Array.from(files), split = i === null && L.length === 2 && !F[0].parts.length && !F[1].parts.length, side = i === null ? (F[0].parts.length ? 1 : 0) : i;
  for (const [n, file] of L.entries()) { const k = split ? n : side, p = { id: nextPart++, name: file.name, busy: true }; F[k].parts.push(p); await read(k, p, {}, await file.arrayBuffer()); }
}
function filesList() {
  return F.some(f => f.parts.length) ? '<div class="files">' + F.map((f, i) => '<ul>' + (f.parts.length ? '<li><b>' + (i ? 'ملفات الكشف الثاني' : 'ملفات الكشف الأول') + '</b></li>' : '') + f.parts.map(p => '<li><span>' + esc(p.name) + (p.info && p.info.ok ? '<small>' + V.moves(p.info.count) + '، من ' + day(p.info.from) + ' إلى ' + day(p.info.to) + '</small>' : '') + '</span><button class="btn small" data-a="unfile" data-i="' + i + '" data-p="' + p.id + '" aria-label="احذف ' + esc(p.name) + '">حذف</button></li>').join('') + (f.parts.length ? '<li><button class="btn small" data-a="file" data-i="' + i + '">أضف ملفاً آخر لهذا الطرف</button></li>' : '') + '</ul>').join('') + '</div>' : '';
}
const accName = (info, i) => { const L = Object.keys(info.accounts).filter(Boolean); return L.length === 1 ? L[0].replace(/[\\\/?*\[\]:']/g, ' ').slice(0, 29).replace(L[0].length > 28 ? /\s+\S*$/ : /$^/, '').trim() : i ? 'الحساب الثاني' : 'الحساب الأول'; }; // حدود أسماء أوراق الإكسل
/* مطابقة حرة: لا شركات، الملف الأول طرف والثاني طرف، والاسم من الكشف */
async function knowFree() {
  const s = await job('signs'); F.forEach((f, i) => { f.info = s.files[i]; });
  F.forEach((f, i) => { N[i] = accName(f.info, i); }); if (N[0].slice(0, 20) === N[1].slice(0, 20)) { N[0] = 'الحساب الأول'; N[1] = 'الحساب الثاني'; } X.a.name = N[0]; X.b.name = N[1];
  picked = [null, null]; order = [0, 1]; to = R.iso(Math.max(F[0].info.to, F[1].info.to));
  sides = { ok: true, text: 'الطرف الأول «' + N[0] + '»، والثاني «' + N[1] + '».' + (s.flipped ? ' الحسابان مسجلان بالإشارة نفسها، فقلبنا إشارة الثاني (المدين دائن) ليتقابلا، في الشاشة والإكسل.' : '') };
}
async function know() {
  if (X.free) { await knowFree(); return balanceDate(); }
  const s = await job('sides', { companies: X.all }).catch(e => ({ ok: false, why: e.message })); picked = [null, null]; order = null; sides = s; to = R.iso(Math.max(F[0].info.to, F[1].info.to));
  if (!s.ok) { if (s.why) { err = s.why; sides = null; } return; }
  order = [s.owners.indexOf(X.a.code), s.owners.indexOf(X.b.code)];
  await balanceDate();
  if (order.includes(-1)) { const nm = c => (X.all.find(x => x.code === c) || { name: c }).name; err = 'هذان كشفا ' + nm(s.owners[0]) + ' و' + nm(s.owners[1]) + '، وهذه صفحة مطابقة ' + N[0] + ' مع ' + N[1] + '. ارفع الكشفين الصحيحين.'; sides = null; }
}
/* نقترح آخر تاريخ يتطابق فيه الرصيدان */
async function balanceDate() { evenAt = await job('even').catch(() => null); if (evenAt && (!kept.last || evenAt > lastCut())) to = R.iso(evenAt); }
const PICK = [['date', 'التاريخ', 1], ['doc', 'رقم القيد', 1], ['memo', 'البيان', 1], ['dr', 'المدين'], ['cr', 'الدائن'], ['amt', 'أو المبلغ في عمود واحد'], ['cur', 'العملة'], ['acct', 'الحساب']];
const fileNeeds = (f, i) => (f.err ? '<div class="err" role="alert">' + esc(f.err) + '</div>' : '') + f.parts.map(p => partNeeds(p, i)).join('');
function partNeeds(f, i) {
  if (f.err) return '<div class="err" role="alert"><b>' + esc(f.name) + '</b>\n' + esc(f.err) + '</div>'; const x = f.info; if (!x || x.ok) return ''; const pick = (label, k, opts) => '<label>' + label + '<select data-pick="' + k + '" data-i="' + i + '" data-p="' + f.id + '"><option value="">اختر</option>' + opts + '</select></label>', op = (v, t, on) => '<option value="' + esc(v) + '"' + (on ? ' selected' : '') + '>' + esc(t) + '</option>';
  if (x.need === 'sheet') return '<div class="ask"><h3>في الملف «' + esc(f.name) + '» أكثر من كشف. أي ورقة نقرأ؟</h3><div class="go">' + pick('الورقة', 'sheet', x.sheets.map(s => op(s, s)).join('')) + '</div></div>';
  if (x.need === 'cur') return '<div class="ask"><h3>الملف «' + esc(f.name) + '» ليس فيه عمود عملة. ما عملة هذا الكشف؟</h3><div class="go">' + pick('العملة', 'cur', R.CURRENCIES.map(c => op(c.name, c.name)).join('')) + '</div></div>';
  if (x.need === 'map') return '<form class="ask" data-map="' + i + '" data-p="' + f.id + '"><h3>لم أعرف أعمدة الملف «' + esc(f.name) + '»</h3><p>حدد عمود كل خانة. سنتذكر اختيارك للملفات التي لها نفس العناوين.</p><div class="inner"><table><thead><tr>' + x.heads.map(h => '<th>' + esc(h || '-') + '</th>').join('') + '</tr></thead><tbody>' + x.sample.slice(0, 3).map(r => '<tr>' + r.map(c => '<td>' + esc(String(c).slice(0, 40)) + '</td>').join('') + '</tr>').join('') + '</tbody></table></div><div class="go">' + PICK.map(p => '<label>' + p[1] + '<select name="' + p[0] + '"' + (p[2] ? ' required' : '') + '><option value="">' + (p[2] ? 'اختر' : 'لا يوجد') + '</option>' + x.heads.map((h, j) => op(j, h || 'عمود ' + (j + 1), x.guess[p[0]] === j)).join('') + '</select></label>').join('') + '<button class="btn main">قراءة الملف</button></div></form>';
  return '<div class="err" role="alert"><b>لم نقرأ «' + esc(f.name) + '» كاملاً، فلا يمكن المتابعة</b>' + x.problems.slice(0, 12).map(p => '\n' + (p.line ? 'السطر ' + p.line + ': ' : '') + esc(p.why)).join('') + (x.problems.length > 12 ? '\nو' + (x.problems.length - 12) + ' غيرها' : '') + '</div>';
}
function face(i) {
  const f = F[i], x = f.info, k = order && !order.includes(-1) ? order.indexOf(i) : i; // بعد القراءة نكتب صاحب الملف الفعلي، ولو رُفع الملفان معكوسين
  return '<button class="face ' + (i ? 'bank' : 'book') + '" data-a="file" data-i="' + i + '"><b>' + (i ? 'الكشف الثاني' : 'الكشف الأول') + '</b><span>' + (FREE ? 'كشف حساب من نتسويت أو إكسل' : 'حساب جاري ' + esc(N[1 - k]) + ' من دفاتر ' + esc(N[k])) + '</span>' + (f.parts.some(p => p.busy) ? '<span class="got">جارٍ القراءة</span>' : x && x.ok ? '<span class="got">' + (f.parts.length > 1 ? f.parts.length + ' ملفات' : esc(f.name)) + '<br>' + V.moves(x.count) + '، من ' + day(x.from) + ' إلى ' + day(x.to) + '</span>' : f.name ? '<span class="got">' + esc(f.name) + '</span>' : '') + '</button>';
}
function confirmBox() {
  if (!F.every(f => f.info) || !sides) return ''; const O = order || [0, 1], g = R.gaps(F[O[0]].info, F[O[1]].info);
  const who = sides.ok ? '<p class="say">' + esc(sides.text) + '</p>' : order ? '<p class="say">الملف الأول دفاتر ' + esc(N[order.indexOf(0)]) + '، والملف الثاني دفاتر ' + esc(N[order.indexOf(1)]) + '.</p>' : sides.need === 'sides' ? '<p class="say">لم أعرف من اسم الحساب لأي شركة كل ملف. من أي دفاتر الملف الأول «' + esc(F[0].name) + '»؟</p>' : '';
  const pick = sides.ok ? '' : sides.need === 'sides' ? '<div class="chips">' + [X.a, X.b].map((c, k) => '<button data-a="own" data-k="' + k + '" aria-pressed="' + (!!order && order[k] === 0) + '">دفاتر ' + esc(c.name) + '</button>').join('') + '</div>' : '';
  const acc = F.map((f, i) => f.parts.map(p => { const L = Object.keys(p.info.accounts), on = picked[i] && picked[i][p.id]; return L.length < 2 ? '' : '<fieldset class="accs"><legend>الملف «' + esc(p.name) + '» فيه أكثر من حساب. اختر ما يدخل في المطابقة:</legend>' + L.map(a => '<label><input type="checkbox" data-acc="' + i + '" data-p="' + p.id + '" value="' + esc(a) + '"' + (!on || on.includes(a) ? ' checked' : '') + '><span>' + esc(a || 'بدون اسم') + '<small>' + V.moves(p.info.accounts[a].count) + '، ' + Object.keys(p.info.accounts[a].cur).map(c => esc(c) + ' ' + num(p.info.accounts[a].cur[c].net)).join('، ') + '</small></span></label>').join('') + '</fieldset>'; }).join('')).join('');
  const notes = F.map((f, i) => f.info.notes.map(t => '<li>الملف ' + (i ? 'الثاني' : 'الأول') + ': ' + esc(t) + '</li>').join('')).join('');
  return '<section class="confirm"><h3>تأكد قبل المطابقة</h3>' + who + pick + acc + (order ? '<div class="wrap"><table class="gaps"><thead><tr><th>العملة</th><th class="num">' + esc(N[0]) + '</th><th class="num">' + esc(N[1]) + '</th><th class="num">الفارق</th></tr></thead><tbody>' + Object.keys(g).map(c => '<tr><td><b>' + esc(c) + '</b></td><td class="num">' + num(g[c].a) + '<small>' + V.moves(g[c].na) + '</small></td><td class="num">' + num(g[c].b) + '<small>' + V.moves(g[c].nb) + '</small></td><td class="num"><b>' + num(g[c].gap) + '</b></td></tr>').join('') + '</tbody></table></div>' : '') + (kept.last ? '<p class="foot">الجدول من الملفين وحدهما. الفارق بعد المطابقة يشمل المعتمد السابق أيضاً.</p>' + F.map((f, i) => (f.info.from > lastCut() + 1 ? '<p class="foot"><b>الملف ' + (i ? 'الثاني' : 'الأول') + ' يبدأ من ' + day(f.info.from) + '، وآخر مطابقة كانت حتى ' + day(lastCut()) + '. تأكد أنه لا توجد حركات بينهما.</b></p>' : '')).join('') : '') + (notes ? '<ul class="hints">' + notes + '</ul>' : '') +
    (evenAt ? '<p class="say"><b>الرصيد مطابق حتى ' + day(evenAt) + '</b>، فاخترت هذا التاريخ. ما بعده يظهر خارج المطابقة.</p>' : '') + '<div class="go"><label>المطابقة حتى تاريخ<input type="date" id="to" value="' + to + '" min="' + R.iso(kept.last ? lastCut() + 1 : Math.min(F[0].info.from, F[1].info.from)) + '"></label><button class="btn main" data-a="run"' + (order ? '' : ' disabled') + '>صحيح، ابدأ المطابقة</button><span class="hint">آخر حركة في الملف الأول ' + day(F[0].info.to) + '، وفي الثاني ' + day(F[1].info.to) + '. ' + (F[0].info.to !== F[1].info.to ? 'إذا كان أحد الكشفين مأخوذاً حتى تاريخ أقدم فاختر الأقدم، حتى لا تظهر حركات كأنها لم تقيد.' : '') + '</span></div></section>';
}
const fileScreen = () => '<div class="start"><h2>' + (FREE ? 'مطابقة أي حسابين' : 'مطابقة ' + esc(N[0]) + ' مع ' + esc(N[1])) + '</h2><p class="lead">' + (FREE ? 'ارفع كشف كل حساب في خانة، من شركة واحدة أو شركتين. يمكنك رفع أكثر من ملف للطرف الواحد. الملفات تُقرأ داخل جهازك، ولا تُحفظ هذه المطابقة: صدّرها إلى إكسل.' : 'ارفع كشف الحساب الجاري من دفاتر كل شركة كما صدّرته من نتسويت. إذا كان للشركة أكثر من حساب، ارفع كل ملفاتها في خانتها. الملفان يُقرآن داخل جهازك، وتُحفظ المطابقة في قاعدة قسطاس الخاصة بك.') + '</p>' + shelf() + '<div class="faces">' + face(0) + face(1) + '</div>' + filesList() + (err ? '<div class="err" role="alert">' + esc(err) + '</div>' : '') + F.map(fileNeeds).join('') + confirmBox() + '</div>';

async function run() {
  const t = $('#to').value, d = t && R.day(...t.split('-').map(Number)); if (!d) { toast('اختر تاريخ المطابقة'); return; } if (kept.last && d <= lastCut()) { toast('توجد مطابقة معتمدة حتى ' + R.fmtDay(lastCut()) + '. اختر تاريخاً بعدها'); return; } to = t; busy = 'جارٍ مطابقة الكشفين'; err = ''; render();
  try { const p = await job('match', { order, accounts: picked, to: d, prev: kept.last, learn: words() }); draft = ''; show(p, [], null); dirty = true; }
  catch (e) { err = e.message; }
  busy = ''; render(); scrollTo(0, 0); if (dirty) flush();
}

/* ---------- 2. النتيجة ---------- */
/* العدد في البطاقة هو عدد القرارات والروابط، كما في القوائم تحتها، لا عدد الأسطر */
const refresh = () => { sum = I.summary(st); Object.keys(sum).forEach(c => { sum[c].ask = V.needs(st, c).look.length; sum[c].gaps = st.links.filter(g => g.rows[0].cur === c && (g.type === 'diff' || g.type === 'pool')).length; }); };
const CONF = { sure: 'مؤكد', likely: 'مرجّح', maybe: 'محتمل', user: 'يدوي' };
function stateOf(x) {
  if (x.old) return ['past', 'معتمد سابقاً']; if (x.rows && x.kind === 'balance') return ['pool', 'مغلق بالرصيد']; if (!x.rows) return ['red', 'لم تقيد في ' + N[1 - x.side]]; if (x.type === 'ok') return ['ok', x.conf === 'maybe' && !x.done ? 'ينتظر موافقتك' : x.kind === 'pool' && !x.detail ? 'مطابق بالإجمالي' : x.kind === 'pool' ? 'مطابق بالتفصيل' : 'مطابق'];
  if (x.kind === 'opening') return x.type === 'ok' ? ['ok', 'يقابل الرصيد الافتتاحي'] : ['diff', 'فرق الرصيد الافتتاحي'];
  return x.type === 'diff' ? ['diff', x.kind === 'settle' ? 'قيد تسوية' : 'فرق مبلغ'] : x.type === 'pool' ? ['pool', 'مصاريف مجمعة فيها فرق'] : ['rev', x.kind === 'explicit' ? 'عكس صريح' : x.kind === 'amount' ? 'تقابل بالمبلغ' : 'قيود متقابلة'];
}
const tag = x => { const s = stateOf(x); return '<span class="st ' + s[0] + '">' + esc(s[1]) + '</span>'; }, at = r => st.all.indexOf(r);
const fresh = L => L.filter(x => !x.old), inCur = L => L.filter(x => (x.rows ? x.rows[0] : x).cur === cur), size = g => Math.max(...[0].concat(g.rows.map(r => Math.abs(r.net))));
/* خلاصة العملة المعروضة: الحكم أولاً، ثم عدد الأسطر في كل حالة. المحتمل والمعلق يمنعان كلمة «متطابقان» */
function verdict() {
  const s = sum[cur]; if (!s) return ''; const n = { ok: 0, maybe: 0, net: 0, bal: 0, open: 0 };
  fresh(inCur(st.all)).forEach(r => { const g = r.link; n[!g ? 'open' : g.kind === 'balance' ? 'bal' : g.conf === 'maybe' && !g.done ? 'maybe' : g.type === 'ok' ? 'ok' : 'net']++; });
  const off = Number(s.gap) !== 0, wait = !off && (n.open || n.maybe), k = off ? 'off' : wait ? 'wait' : 'even';
  const head = off ? 'يوجد فرق ' + num(s.gap) : wait ? 'الفارق صفر، وباقي حركات تحتاج نظرك' : 'الحسابان متطابقان';
  const tile = (c, t, label) => '<button class="' + c + '-k" data-a="tab" data-t="' + t + '"><b class="num">' + n[c].toLocaleString('en-US') + '</b>' + label + '</button>';
  return '<section class="verdict ' + k + '"><i aria-hidden="true">' + (off ? '!' : wait ? '؟' : '✓') + '</i><h2>' + head + '</h2><p>' + esc(cur) + '</p></section><div class="kpis">' + tile('ok', 'all', 'سطر مطابق') + tile('maybe', 'look', 'محتمل، تأكد منه') + tile('net', 'all', 'فروق ومتقابلة') + tile('bal', 'all', 'مغلق بالرصيد') + tile('open', 'red', 'لم تقيد') + '</div>';
}
function cards() {
  return '<div class="curs" role="group" aria-label="العملات">' + Object.keys(sum).map(c => { const s = sum[c]; return '<button data-a="cur" data-c="' + esc(c) + '" aria-pressed="' + (c === cur) + '"><span class="nm">' + esc(c) + '</span><b>' + num(s.gap) + '</b><span class="stt ' + (s.state === 'غير مطابق' ? 'no' : 'ok') + '">' + esc(s.state) + '</span><small>لم تقيد: ' + s.red + '<br>الفروق: ' + s.gaps + '<br>تحتاج نظرك: ' + s.ask + '</small></button>'; }).join('') + '</div>';
}
function tabs() {
  const n = V.needs(st, cur), L = fresh(inCur(st.links)), c = { alert: st.base.alerts.length, look: n.look.length, gap: null, red: inCur(st.open).length, diff: L.filter(g => g.type === 'diff' || g.type === 'pool').length, rev: L.filter(g => g.type === 'rev').length, all: fresh(inCur(st.all)).length };
  return '<nav class="tabs" role="tablist">' + (st.base.alerts.length ? [['alert', 'تغيّر بعد الاعتماد']] : []).concat([['look', 'يحتاج نظرك'], ['gap', 'من أين الفارق'], ['red', 'لم تقيد'], ['diff', 'الفروق'], ['rev', 'متقابلة'], ['all', 'كل الحركات']]).map(t => '<button role="tab" data-a="tab" data-t="' + t[0] + '" aria-selected="' + (tab === t[0] && !q) + '">' + t[1] + (c[t[0]] === null ? '' : '<em>' + c[t[0]] + '</em>') + '</button>').join('') + '</nav>';
}
/* بطاقة ربط أو حركة مفتوحة: الطرفان، السبب، والأزرار */
function sideRows(g, s) {
  const L = V.side(g.rows, s), pool = g.kind === 'pool', line = r => '<li><div><b>' + esc(r.doc || 'بدون رقم') + '</b> ' + day(r.date) + '<p>' + esc(r.memo) + '</p>' + (pool && !ro && !g.old && g.rows.length > 2 ? '<button class="link" data-a="out" data-r="' + at(r) + '">أخرجها من المجموعة</button>' : '') + '</div>' + num(r.net) + '</li>';
  return '<div class="half"><h4><span>' + esc(N[s]) + '</span>' + (L.length > 1 ? num(V.total(L)) : '') + '</h4>' + (L.length ? '<ul>' + L.slice(0, 3).map(line).join('') + '</ul>' + (L.length > 3 ? '<details><summary>عرض باقي الحركات (' + (L.length - 3) + ')</summary><ul>' + L.slice(3).map(line).join('') + '</ul></details>' : '') : '<p class="nil">' + (g.type === 'rev' ? 'غير موجودة هنا' : 'لا يوجد') + '</p>') + '</div>';
}
const anchor = g => { const a = V.side(g.rows, 0), b = V.side(g.rows, 1); return !a.length ? b : !b.length ? a : b.length < a.length ? b : a; };
function card(x) {
  const g = x.rows ? x : null, r = g ? anchor(g)[0] : x, k = g ? 'data-g="' + g.id + '"' : 'data-r="' + at(x) + '"', key = V.id(r), still = ro || x.old, want = still ? false : g ? !g.done && g.conf !== 'user' && (g.conf !== 'sure' || g.type === 'diff') : !x.done && x.checked && x.checked.doubt;
  const alt = alts.get(key), btn = (a, t, main) => '<button class="btn small' + (main ? ' main' : '') + '" data-a="' + a + '" ' + k + '>' + t + '</button>';
  return '<article class="pair"><header>' + tag(x) + (g ? '<span class="cf">' + CONF[g.conf] + '</span>' + (V.total(g.rows) ? '<span class="cf">الفرق ' + num(V.total(g.rows)) + '</span>' : '') : '') + ((g ? g.done && g.conf !== 'user' : x.done) ? '<span class="ok">وافقت عليه</span>' : '') + '</header>' +
    (g ? '<div class="two">' + sideRows(g, 0) + sideRows(g, 1) + '</div>' : '<div class="two">' + [0, 1].map(s => (s === x.side ? sideRows({ rows: [x] }, s) : '<div class="half"><h4><span>' + esc(N[s]) + '</span></h4><p class="nil">لم تقيد هنا</p></div>')).join('') + '</div>') +
    (g ? '<p class="rs">' + esc(g.why) + (g.note ? '. <b>' + esc(g.note) + '</b>' : '') + '</p>' : x.checked && x.checked.text.length ? '<p class="rs">' + esc(x.checked.text.join('. ')) + '</p>' : '') + (x.say ? '<p class="mine">ملاحظتك: ' + esc(x.say) + '</p>' : '') +
    (want ? '<p class="qn">' + esc(V.question(g ? { g } : { r: x }, N)) + '</p>' : '') + '<div class="bts">' + (want ? btn('yes', 'نعم، موافق', 1) : '') + (still ? '' : (g ? btn('cut', 'فك الربط') : '') + btn('other', g ? 'اربط بغيرها' : 'ابحث عن مقابلها') + btn('alt', 'أقرب البدائل') + btn('note', 'ملاحظة')) + btn('tell', 'اشرح لي') + '</div>' +
    (told.has(key) ? '<div class="tell">' + V.explain(x, N).map(t => '<p>' + esc(t) + '</p>').join('') + '</div>' : '') +
    (alt ? '<div class="alt">' + (alt.length ? '<h4>أقرب البدائل للحركة ' + esc(r.doc) + '</h4><ul>' + alt.map(o => { const y = st.byId.get(o.row); return '<li><div><b>' + esc(y.doc) + '</b> ' + day(y.date) + ' ' + tag(y.link || y) + '<p>' + esc(y.memo) + '</p><p class="raw">' + (o.same ? '' : 'المبلغ مختلف. ') + esc(o.why) + '</p></div><div class="en">' + num(y.net) + '<button class="btn small" data-a="use" data-r="' + at(r) + '" data-o="' + at(y) + '">اربط بهذه</button></div></li>'; }).join('') + '</ul>' : '<p>لا توجد حركة قريبة منها عند الشركة الأخرى.</p>') + '</div>' : '') + '</article>';
}
const more = n => (n > lim ? '<p class="more-btn"><button class="btn" data-a="more">عرض المزيد، بقي ' + (n - lim) + '</button></p>' : '');
const list = (L, none) => (L.length ? L.slice(0, lim).map(card).join('') + more(L.length) : '<p class="empty">' + none + '</p>');
function table(L, none) {
  if (!L.length) return '<p class="empty">' + none + '</p>';
  return '<div class="wrap"><table class="mv"><thead><tr><th>' + (ro ? '' : '<span class="sr">اختيار</span>') + '</th><th>التاريخ</th><th>القيد</th><th>البيان</th><th class="num">الصافي</th><th>الحالة</th></tr></thead><tbody>' + L.slice(0, lim).map(r => { const i = at(r), k = V.id(r), on = opened.has(k); return '<tr class="click' + (sel.has(k) ? ' on' : '') + '" data-a="row" data-r="' + i + '"><td>' + (ro || r.old ? '' : '<input type="checkbox" data-sel="' + i + '"' + (sel.has(k) ? ' checked' : '') + ' aria-label="اختيار ' + esc(r.doc) + '">') + '</td><td>' + day(r.date) + '</td><td><button class="link" aria-expanded="' + on + '">' + esc(r.doc || 'بدون رقم') + '</button><span class="sub">' + esc(N[r.side]) + '</span></td><td class="desc">' + esc(r.memo) + '</td><td class="num">' + num(r.net) + '</td><td>' + tag(r.link || r) + '</td></tr>' + (on ? '<tr class="detail"><td colspan="6">' + card(r.link || r) + '</td></tr>' : ''); }).join('') + '</tbody></table></div>' + more(L.length);
}
/* ما تغيّر في الدفاتر بعد اعتماده */
function alertView() {
  const L = st.base.alerts, T = { deleted: ['red', 'حُذف من الكشف'], changed: ['diff', 'تغيّر'], late: ['pool', 'أُضيف بتاريخ قديم'] }, row = (t, r) => '<li><div><b>' + esc(r.doc || 'بدون رقم') + '</b> ' + day(r.date) + '<p>' + (t ? t + '. ' : '') + esc(r.memo) + '</p></div><span>' + num(r.net) + ' ' + esc(r.cur) + '</span></li>';
  return '<p class="foot">قارنّا الكشفين بما اعتمدته من قبل. القيد المعتمد الذي تغيّر أو حُذف رجع مقابله إلى هذه المطابقة.</p>' + L.slice(0, lim).map(x => '<article class="pair"><header><span class="st ' + T[x.t][0] + '">' + T[x.t][1] + '</span><span class="cf">دفاتر ' + esc(N[(x.was || x.now).side]) + '</span>' + (x.open ? '' : '<span class="cf">كان معتمداً</span>') + '</header><ul>' + (x.was ? row(x.now ? 'كان' : '', x.was) : '') + (x.now ? row(x.was ? 'وأصبح' : '', x.now) : '') + '</ul>' + (x.mate.length ? '<p class="rs">كان مربوطاً مع ' + esc(x.mate.join('، ')) + '</p>' : '') + '</article>').join('') + more(L.length);
}
function gapView() {
  const l = V.lines(st, cur, N), go = { red0: 'red', red1: 'red', open: 'diff', diff: 'diff', pool: 'diff', rev: 'rev', ok: '' };
  return '<div class="why"><header><h3>الفارق في حساب ' + esc(cur) + '</h3>' + num(l.gap) + '</header>' + l.rows.filter(x => x.items.length).map(x => '<div class="rest"><div>' + esc(x.text) + ' <small>(' + x.items.length + ')</small>' + (go[x.k] ? ' <button class="link" data-a="tab" data-t="' + go[x.k] + '"' + (x.k.startsWith('red') ? ' data-w="' + x.k.slice(3) + '"' : '') + '>عرضها</button>' : '') + '</div>' + num(x.sum) + '</div>').join('') + '<div class="rest total"><div>المجموع' + (l.sum === l.gap ? '، ويساوي الفارق تماماً' : '، ولا يساوي الفارق') + '</div>' + num(l.sum) + '</div></div><p class="foot">الفارق هو رصيد ' + esc(N[0]) + ' ' + num(V.total(inCur(st.a))) + ' زائد رصيد ' + esc(N[1]) + ' ' + num(V.total(inCur(st.b))) + '، والمفروض أن يكون صفراً.' + st.base.marks.filter(m => m.cut < st.base.to && m.cur[cur]).slice(-1).map(m => ' وكان الفارق وقت مطابقة ' + day(m.cut) + ' ' + num(m.cur[cur].gap) + '.').join('') + '</p>';
}
const big = (x, y) => Math.abs(y.net) - Math.abs(x.net) || at(x) - at(y), sideChips = () => '<div class="chips">' + [['', FREE ? 'الطرفان' : 'الشركتان'], ['0', 'قيود ' + N[0]], ['1', 'قيود ' + N[1]]].map(c => '<button data-a="who" data-w="' + c[0] + '" aria-pressed="' + (who === c[0]) + '">' + esc(c[1]) + '</button>').join('') + '</div>', mine = r => who === '' || r.side === +who;
function body() {
  if (q) return sideChips() + table(inCur(st.all).filter(mine).filter(V.finder(q)).sort(big), 'لا توجد حركة بهذا المبلغ أو الرقم أو الكلمة في ' + esc(cur) + '.');
  if (tab === 'alert') return alertView(); if (tab === 'gap') return gapView(); if (tab === 'red') return sideChips() + '<p class="foot">' + (who === '0' ? 'مقيدة في ' + esc(N[0]) + ' ولم تقيد في ' + esc(N[1]) : who === '1' ? 'مقيدة في ' + esc(N[1]) + ' ولم تقيد في ' + esc(N[0]) : 'حركات موجودة عند شركة واحدة فقط') + '. اضغط الحركة لترى ماذا فحصنا.</p>' + table(inCur(st.open).filter(mine).sort(big), 'لا توجد حركات ناقصة.');
  if (tab === 'all') return sideChips() + (st.base.marks.length && st.all.some(r => r.old) ? '<p class="foot">الحركات المعتمدة سابقاً لا تظهر هنا. ابحث برقمها أو مبلغها لتراها.</p>' : '') + table(fresh(inCur(st.all)).filter(mine).sort((x, y) => x.date - y.date || at(x) - at(y)), 'لا توجد حركات.');
  if (tab === 'diff') return list(inCur(st.links).filter(g => g.type === 'diff' || g.type === 'pool').sort((x, y) => Math.abs(V.total(y.rows)) - Math.abs(V.total(x.rows)) || x.id - y.id), 'لا توجد فروق مبالغ.');
  if (tab === 'rev') { const L = fresh(inCur(st.links)).filter(g => g.type === 'rev'), e = L.filter(g => g.kind === 'explicit').length; return '<p class="foot">قيود داخل شركة واحدة تلغي بعضها. لا تغيّر الفارق، لكنها غير موجودة عند الشركة الأخرى. عكس صريح: ' + e + '، وتقابل بالمبلغ أو يدوي: ' + (L.length - e) + '.</p>' + list(L.sort((x, y) => (x.kind === 'explicit') - (y.kind === 'explicit') || size(y) - size(x) || x.id - y.id), 'لا توجد قيود متقابلة.'); }
  const n = V.needs(st, cur); return list(n.look.map(x => x.g || x.r), ro ? 'لا يوجد شيء تُرك دون مراجعة في ' + esc(cur) + '.' : 'لا يوجد شيء ينتظر قرارك في ' + esc(cur) + '.') + (n.info.length ? '<details class="info"' + (opened.has('info') ? ' open' : '') + '><summary>روابط مرجّحة، للاطلاع (' + n.info.length + ')</summary><p class="foot">دليلها جيد لكنه ليس قاطعاً. راجعها إن أردت، ثم وافق عليها معاً.</p>' + (ro ? '' : '<p><button class="btn small" data-a="allyes">موافق عليها كلها</button></p>') + n.info.slice(0, lim).map(x => card(x.g)).join('') + more(n.info.length) + '</details>' : '');
}
function dock() {
  const L = Array.from(sel).map(k => st.byId.get(k)).filter(Boolean); if (!L.length) return ''; const j = V.judge(L);
  return '<div class="dock"><div><small>' + esc(N[0]) + ' (' + j.na + ')</small><b class="num">' + R.money(j.a) + '</b></div><div><small>' + esc(N[1]) + ' (' + j.nb + ')</small><b class="num">' + R.money(j.b) + '</b></div><div><small>المجموع</small><b class="num">' + R.money(j.sum) + '</b></div><div class="wy">' + esc(j.why) + '</div><div class="push"><button class="btn" data-a="tie"' + (j.type ? '' : ' disabled') + '>' + (j.type === 'diff' ? 'ربط مع فرق مبلغ' : 'ربط') + '</button><button class="btn ghost" data-a="clear">إلغاء الاختيار</button></div></div>';
}
function resultScreen() {
  const h = ro && (kept.list.find(x => x.k === ro) || {}), mark = st.base.marks.filter(m => m.cut < st.base.to).slice(-1)[0], held = mark ? st.all.filter(r => !r.old && r.date <= mark.cut).length : 0;
  return '<p class="unsaved" id="unsaved"' + (bad ? '' : ' hidden') + '><span>' + esc(bad) + '</span> <button class="btn small" data-a="save">أعد الحفظ</button></p><p class="foot">' + (ro ? '<b>مطابقة معتمدة حتى ' + day(st.base.to) + '</b>، اعتمدها ' + esc(h.by) + ' في ' + esc(h.at) + '.' : 'المطابقة حتى ' + day(st.base.to) + '.' + (mark ? ' تمت المطابقة قبلها حتى ' + day(mark.cut) + '، ومعنا منها ' + V.moves(held) + ' لم تُحل.' : '')) + (st.base.unseen && !ro ? ' ' + V.moves(st.base.unseen) + ' معتمدة أقدم من بداية الكشفين، فلم نفحص هل تغيّرت.' : '') + (cut && !ro ? ' خارج المطابقة: ' + V.moves(cut) + ' بعد هذا التاريخ.' : '') + (st.halted ? ' بعض المجموعات كبيرة جداً ولم تُفحص كل احتمالاتها.' : '') + '</p>' + cards() + '<div id="verdict">' + verdict() + '</div><div class="tools find"><input type="search" id="q" placeholder="ابحث بمبلغ أو رقم قيد أو أي كلمة، ' + (FREE ? 'في الطرفين معاً' : 'في الشركتين معاً') + '" value="' + esc(q) + '" aria-label="بحث">' + (ro ? '' : '<button class="btn" data-a="undo"' + (st.ops.length ? '' : ' disabled') + '>تراجع عن آخر خطوة</button>') + '</div><div id="tabs">' + tabs() + '</div><div class="pane" id="pane">' + body() + '</div><div id="dock">' + dock() + '</div>';
}
function render() {
  document.body.classList.toggle('busy', !!busy);
  acts.innerHTML = step === 'result' ? (kept.can.work ? '<button class="btn" data-a="again">' + (ro ? 'مطابقة جديدة' : 'ملفات أخرى') + '</button>' : '') + (ro && ro === lastKey() && kept.can.approve ? '<button class="btn" data-a="unapprove">إلغاء الاعتماد</button>' : '') + '<button class="btn' + (ro || !kept.can.approve ? ' main' : '') + '" data-a="excel">تصدير إكسل</button>' + (!ro && kept.can.approve ? '<button class="btn main" data-a="approve">اعتماد المطابقة</button>' : '') : '';
  app.innerHTML = busy && step === 'files' ? '<div class="empty"><p>' + esc(busy) + '</p><progress></progress><p>قد يأخذ نصف دقيقة في الكشوف الكبيرة.</p></div>' : step === 'files' ? fileScreen() : resultScreen(); flag();
}
/* يحدّث القائمة وحدها حتى لا يضيع مؤشر البحث */
function part() { $('#tabs').innerHTML = tabs(); $('#pane').innerHTML = body(); $('#dock').innerHTML = dock(); }

/* ---------- القرارات ---------- */
function act(ops, done) { const why = V.act(st, ops); if (why) { toast(why); return false; } touch(); refresh(); sel = new Set(Array.from(sel).filter(k => st.byId.has(k))); render(); toast(done); return true; }
async function tie(rows) {
  const j = V.judge(rows); if (!j.type) { toast(j.why); return; } const b = V.breaks(rows), same = b.length === 1 && b[0].rows.length === rows.length && rows.every(r => r.link === b[0]); if (same) { toast('هذه الحركات مربوطة معاً أصلاً'); return; }
  const warn = b.length ? 'سينفك الربط الحالي: ' + b.slice(0, 3).map(g => V.docs(g.rows)).join('، ') + (b.length > 3 ? ' وغيرها' : '') + '. ' : '';
  if (j.type === 'diff') { if (!(await ask('هل هو فرق مبلغ؟', 'المجموع ليس صفراً، والفرق ' + R.money(j.sum) + ' ' + rows[0].cur + '. ' + warn + 'وافق فقط إذا كنت متأكداً أنها عملية واحدة كُتب مبلغها مختلفاً.', 'نعم، فرق مبلغ'))) return; }
  else if (b.length && !(await ask('ربط الحركات', warn, 'نعم، اربطها'))) return;
  if (act({ t: 'tie', diff: j.type === 'diff', rows: rows.map(V.id) }, 'رُبطت الحركات')) { sel.clear(); $('#dock').innerHTML = ''; part(); }
}
async function excel() {
  // «بشكل السجلات» لعملة واحدة فقط، وهو الافتراضي حينها
  const reg = Object.keys(sum).length === 1, opt = (val, text, on) => '<label><input type="radio" name="w" value="' + val + '"' + (on ? ' checked' : '') + '>' + text + '</label>';
  const v = await ask('تصدير إكسل', '', 'تصدير', '<fieldset class="ex">' + (reg ? opt('classic', 'بشكل السجلات: سجلات الطرفين ملونة، والأرصدة والفارق', true) : '') + opt('all', 'بشكل ملف المطابقة: ملف لكل عملة، مضغوطة', !reg) + opt('simple', 'مبسّط يفهمه أي أحد: ماذا حصل وماذا نعمل') + opt('one', 'ملف المطابقة: ' + esc(cur) + ' فقط') + '</fieldset><label class="ex"><input type="checkbox" name="f">بالمعادلات، حتى تتغير المجاميع إذا عدّلت رقماً</label>'); if (!v) return;
  const left = v.get('w') === 'one' ? sum[cur].ask : Object.values(sum).reduce((s, x) => s + x.ask, 0); busy = 'x'; document.body.classList.add('busy'); toast('جارٍ تجهيز ملف الإكسل وفحصه');
  try { const o = { co: [X.a, X.b].map(c => ({ name: c.name, short: c.name })), C: st.base.to, user: X.user, formulas: !!v.get('f') }, w = v.get('w'); const f = w === 'classic' ? await job('classic', { ops: st.ops, co: [X.a.name, X.b.name] }) : w === 'simple' ? await job('simple', { ops: st.ops, opt: o }) : await job('excel', { ops: st.ops, cur: w === 'one' ? cur : null, opt: o }); download(f.data, f.name); toast('صُدّر ' + f.name + (left ? '. فيه ' + left + ' لم تراجعها بعد' : '')); }
  catch (e) { await ask('لم يُصدّر الملف', e.message, 'حسناً'); }
  busy = ''; document.body.classList.remove('busy');
}

/* ---------- الأحداث ---------- */
const target = t => (t.dataset.g ? st.links.find(g => g.id === +t.dataset.g) : st.all[+t.dataset.r]);
document.addEventListener('click', async e => {
  if (e.target.matches('[data-sel]')) return; const t = e.target.closest('[data-a]'); if (!t || busy) return; const a = t.dataset.a;
  if (a === 'file') { const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = '.xls,.xlsx,.xlsm,.csv,.html,.htm'; i.onchange = () => take(+t.dataset.i, i.files); i.click(); return; }
  if (a === 'unfile') { const k = +t.dataset.i; F[k].parts = F[k].parts.filter(p => p.id !== +t.dataset.p); picked = [null, null]; await combine(k); return; }
  if (a === 'own') { const k = +t.dataset.k; order = k ? [1, 0] : [0, 1]; keepTo(); render(); return; }
  if (a === 'run') { run(); return; }
  if (a === 'reload') { location.reload(); return; }
  if (a === 'past') { openPast(t.dataset.k); return; } if (a === 'resume') { resume(); return; }
  if (a === 'drop') { if (await ask('حذف المسودة', 'ستُحذف مسودتك وقراراتك فيها، ولا يمكن استرجاعها. المطابقات المعتمدة لا تتأثر.', 'نعم، احذفها')) { if (await heavy('جارٍ حذف المسودة', async () => { await DB.drop(); return true; })) { kept.draft = null; render(); toast('حُذفت المسودة'); } } return; }
  if (a === 'forget') { const k = t.dataset.x + ' ' + t.dataset.y, L = { words: kept.learn.words.filter(w => w.a + ' ' + w.b !== k), off: (kept.learn.off || []).concat(k) }; if (await heavy('جارٍ الحذف', async () => { await DB.saveLearn(L); return true; })) { kept.learn = L; render(); toast('حُذفت، ولن نتعلمها مرة أخرى'); } return; }
  if (!st) return; const x = t.dataset.g || t.dataset.r ? target(t) : null, key = x && V.id(x.rows ? anchor(x)[0] : x);
  switch (a) {
    case 'save': touch(); flush(); break;
    case 'approve': approve(); break;
    case 'unapprove': unapprove(); break;
    case 'cur': cur = t.dataset.c; lim = PAGE; sel.clear(); render(); break;
    case 'tab': tab = t.dataset.t; q = ''; who = t.dataset.w || ''; lim = PAGE; render(); break;
    case 'who': who = t.dataset.w; lim = PAGE; part(); break;
    case 'more': lim += PAGE * 2; part(); break;
    case 'row': { const k = V.id(x); if (opened.has(k)) opened.delete(k); else opened.add(k); part(); break; }
    case 'yes': act({ t: 'yes', rows: V.ids(x) }, 'سُجلت موافقتك'); break;
    case 'allyes': { const L = V.needs(st, cur).info; if (await ask('الموافقة على ' + L.length + ' ربطاً', 'ستُعتمد كل الروابط المرجّحة في ' + cur + '. يمكنك التراجع عنها بخطوة واحدة.', 'موافق عليها')) act(L.map(i => ({ t: 'yes', rows: V.ids(i.g) })), 'سُجلت موافقتك'); break; }
    case 'cut': if (x.rows.length <= 2 || (await ask('فك الربط', 'سينفك ربط ' + V.moves(x.rows.length) + '، وتصبح كلها بلا مقابل حتى تربطها.', 'فك الربط'))) act({ t: 'cut', rows: V.ids(x) }, 'انفك الربط'); break;
    case 'out': act({ t: 'cut', rows: [V.id(x)] }, 'خرجت الحركة من المجموعة'); break;
    case 'other': { const L = x.rows ? anchor(x) : [x]; sel = new Set((L.length > 20 ? [] : L).map(V.id)); who = String(1 - L[0].side); tab = 'all'; q = String(Math.abs(V.total(L)) / 1000); lim = PAGE; render(); scrollTo(0, 0); toast('اختر مقابلها من ' + N[1 - L[0].side] + '. غيّر البحث إذا لم تجدها'); break; }
    case 'alt': if (alts.has(key)) alts.delete(key); else { try { alts.set(key, await job('options', { row: key, skip: x.rows ? V.ids(x) : [] })); } catch (er) { toast(er.message); } } part(); break;
    case 'use': tie([x, st.all[+t.dataset.o]]); break;
    case 'tell': if (told.has(key)) told.delete(key); else told.set(key, 1); part(); break;
    case 'note': { const v = await ask('ملاحظة', 'ستظهر في الشاشة وفي ملف الإكسل. اتركها فارغة لحذفها.', 'حفظ الملاحظة', '<textarea name="n" rows="3" maxlength="300">' + esc(x.say || '') + '</textarea>'); if (v && v.get('n').trim() !== (x.say || '')) act({ t: 'note', rows: V.ids(x), text: v.get('n').trim() }, 'كُتبت الملاحظة'); break; }
    case 'tie': tie(Array.from(sel).map(k => st.byId.get(k))); break;
    case 'clear': sel.clear(); part(); break;
    case 'undo': V.undo(st); touch(); refresh(); render(); toast('رجعنا خطوة واحدة'); break;
    case 'excel': excel(); break;
    case 'again': if (!ro && !(await flush()) && !(await ask('ملفات أخرى', 'آخر قراراتك لم تُحفظ: ' + bad, 'اترك ولا تحفظها'))) break; if (!ro) kept.draft = { id: draft, after: lastKey(), pack: st.base, ops: st.ops }; { step = 'files'; st = null; ro = null; bad = ''; dirty = false; F[0] = { parts: [] }; F[1] = { parts: [] }; sides = order = null; err = ''; render(); } break;
  }
});
const keepTo = () => { if ($('#to')) to = $('#to').value || to; };
document.addEventListener('change', e => {
  const t = e.target; if (t.dataset.sel !== undefined) { const k = V.id(st.all[+t.dataset.sel]); if (t.checked) sel.add(k); else sel.delete(k); t.closest('tr').classList.toggle('on', t.checked); $('#dock').innerHTML = dock(); return; }
  if (t.dataset.pick && t.value) { read(+t.dataset.i, F[+t.dataset.i].parts.find(p => p.id === +t.dataset.p), { [t.dataset.pick]: t.value }); return; }
  if (t.dataset.acc !== undefined) { const i = +t.dataset.acc, L = Array.from(document.querySelectorAll('[data-acc="' + i + '"][data-p="' + t.dataset.p + '"]')).filter(b => b.checked).map(b => b.value); if (!L.length) { t.checked = true; toast('اختر حساباً واحداً على الأقل'); return; } (picked[i] = picked[i] || {})[t.dataset.p] = L; }
});
document.addEventListener('toggle', e => { if (e.target.classList && e.target.classList.contains('info')) { if (e.target.open) opened.add('info'); else opened.delete('info'); } }, true);
let typing = 0; document.addEventListener('input', e => { if (e.target.id !== 'q') return; clearTimeout(typing); typing = setTimeout(() => { q = e.target.value.trim(); lim = PAGE; part(); }, 180); });
document.addEventListener('submit', e => {
  const f = e.target.closest('[data-map]'); if (!f) return; e.preventDefault(); const i = +f.dataset.map, v = new FormData(f), m = {}; PICK.forEach(p => { if (v.get(p[0]) !== '') m[p[0]] = +v.get(p[0]); });
  if (m.amt === undefined ? m.dr === undefined || m.cr === undefined : m.dr !== undefined || m.cr !== undefined) { toast('حدد عمودي المدين والدائن، أو عمود المبلغ الواحد وحده'); return; }
  const p = F[i].parts.find(y => y.id === +f.dataset.p), x = p.info; try { localStorage.setItem(KEEP, JSON.stringify(Object.assign(saved(), { [x.sign]: m }))); } catch (er) { /* المتصفح يمنع الحفظ: نكمل بدونه */ } read(i, p, { map: m, sheet: x.sheet, row: x.row }).then(async () => { for (const [k, side] of F.entries()) for (const o of side.parts) { const y = o.info; if (y && y.need === 'map' && y.sign === x.sign) await read(k, o, { map: m, sheet: y.sheet, row: y.row }); } }); // الملفات الأخرى بالعناوين نفسها: لا نسأل مرتين
});
['dragover', 'dragleave', 'drop'].forEach(n => document.addEventListener(n, e => { e.preventDefault(); const f = e.target.closest && e.target.closest('.face'); document.querySelectorAll('.face').forEach(x => x.classList.toggle('over', n === 'dragover' && x === f)); if (n === 'drop' && step === 'files' && !busy && e.dataTransfer.files.length) take(f ? +f.dataset.i : null, e.dataTransfer.files); }));
addEventListener('beforeunload', e => { if (dirty || saving || FREE && step === 'result') e.preventDefault(); });
begin();
})();
