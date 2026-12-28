/* يفتح مطابقة بنك واحد بعد أن تؤكد القاعدة أن المستخدم مسموح له */
(async function () {
  const q = new URLSearchParams(location.search), co = q.get('c'), bank = q.get('b'), app = document.getElementById('app');
  const say = (t, href, label) => { app.innerHTML = '<div class="empty"><p></p><p class="gap"><a class="btn main"></a></p></div>'; app.querySelector('p').textContent = t; const a = app.querySelector('a'); a.textContent = label; a.href = href; };
  try {
    const home = await Api.call('home'), c = home.companies.find(x => x.code === co), b = c && c.banks.find(x => x.id === bank);
    if (!b) return say('هذا الحساب غير موجود، أو صلاحيتك لا تشمله', './', 'الصفحة الرئيسية');
    window.CTX = { co, bank, name: b.name, coName: c.name, full: c.full };
    document.getElementById('title').textContent = 'مطابقة ' + b.name + '، ' + c.name; document.title = b.name + ' ' + c.name + ' | قسطاس'; document.getElementById('home').href = './#c/' + encodeURIComponent(co);
    for (const f of ['engine', 'store', 'sheet', 'app']) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'app/' + f + '.js'; s.onload = ok; s.onerror = () => no(new Error('تعذّر تحميل الصفحة. أعد المحاولة')); document.head.appendChild(s); });
  } catch (e) { const out = e.code === 'auth' || e.code === 'must' || e.code === 'setup'; say(e.message, out ? './' : location.href, out ? 'الصفحة الرئيسية' : 'إعادة المحاولة'); }
})();
