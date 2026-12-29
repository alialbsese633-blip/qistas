/* يفتح مطابقة الجواري بين شركتين بعد أن تؤكد القاعدة أن المستخدم مسموح له في الشركتين معاً */
(async function () {
  const q = new URLSearchParams(location.search), app = document.getElementById('app');
  const say = (t, href, label) => { app.innerHTML = '<div class="empty"><p></p><p class="gap"><a class="btn main"></a></p></div>'; app.querySelector('p').textContent = t; const a = app.querySelector('a'); a.textContent = label; a.href = href; };
  try {
    const home = await Api.call('home'), of = k => home.companies.find(x => x.code === q.get(k)), a = of('a'), b = of('b');
    if (!a || !b || a === b) return say('هذه المطابقة تحتاج صلاحية على الشركتين معاً', './', 'الصفحة الرئيسية');
    if (!home.pairs) return say('قاعدة قسطاس تحتاج تحديثاً قبل استخدام مطابقة الجواري', './', 'الصفحة الرئيسية');
    window.CTX = { a, b, all: home.companies.map(c => ({ code: c.code, name: c.name, full: c.full })), user: home.user.name };
    document.getElementById('title').textContent = 'مطابقة الجاري بين ' + a.name + ' و' + b.name; document.title = a.name + ' و' + b.name + ' | قسطاس'; document.getElementById('home').href = './#c/' + encodeURIComponent(a.code);
    for (const f of ['store', 'inter-read', 'inter-engine', 'inter-review', 'inter-keep', 'inter-store', 'inter-app']) await new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'app/' + f + '.js'; s.onload = ok; s.onerror = () => no(new Error('تعذّر تحميل الصفحة. أعد المحاولة')); document.head.appendChild(s); });
  } catch (e) { const out = e.code === 'auth' || e.code === 'must' || e.code === 'setup'; say(e.message, out ? './' : location.href, out ? 'الصفحة الرئيسية' : 'إعادة المحاولة'); }
})();
