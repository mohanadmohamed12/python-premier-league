/* v23: مركز المميزات + سوبر أدمن + وصول */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const api = async (url, body) => {
    const r = await fetch(url, body ? { method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(body) } : {});
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'حصلت مشكلة، جرّب تاني');
    return d;
  };
  const toast = m => window.PPLX ? PPLX.banner(m) : alert(m);
  const celebrate = () => { if (window.PPLX) { PPLX.confetti(120); PPLX.play('levelup'); } };

  const dock = document.querySelector('.px-dock');
  if (!dock) return;
  const hubBtn = document.createElement('button');
  hubBtn.className = 'px-wide'; hubBtn.textContent = '🎮 مميزاتي'; hubBtn.title = 'شارات وسلسلة وملعب كود ومتجر';
  hubBtn.setAttribute('aria-label', 'افتح مركز المميزات');
  dock.prepend(hubBtn);
  const fontBtn = document.createElement('button');
  fontBtn.textContent = 'A+'; fontBtn.title = 'كبّر الخط'; fontBtn.setAttribute('aria-label', 'تكبير الخط');
  fontBtn.onclick = () => {
    const on = document.documentElement.classList.toggle('v23-bigfont');
    localStorage.setItem('ppl-bigfont', on ? '1' : '0'); toast(on ? 'الخط كبر 🔍' : 'الخط رجع طبيعي');
  };
  if (localStorage.getItem('ppl-bigfont') === '1') document.documentElement.classList.add('v23-bigfont');
  dock.appendChild(fontBtn);
  const superBtn = document.createElement('button');
  superBtn.className = 'px-wide'; superBtn.textContent = '🛡️ سوبر أدمن'; superBtn.style.display = 'none';
  dock.prepend(superBtn);
  fetch('/api/me').then(r => r.json()).then(d => {
    if (d.user && d.user.role === 'super_admin') superBtn.style.display = '';
  }).catch(() => {});

  function panel(html) {
    document.querySelector('.px-panel')?.remove();
    const p = document.createElement('div'); p.className = 'px-panel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true');
    p.innerHTML = `<div class="px-card"><button class="px-x" aria-label="اقفل">✕</button>${html}</div>`;
    p.onclick = e => { if (e.target === p || e.target.closest('.px-x')) p.remove(); };
    document.addEventListener('keydown', function escKey(e) {
      if (e.key === 'Escape') { p.remove(); document.removeEventListener('keydown', escKey); }
    });
    document.body.appendChild(p);
    p.querySelector('.px-x').focus();
    return p;
  }

  /* ملعب كود: مفسر بايثون مبسط وآمن في المتصفح (print/متغيرات/for/if/قوائم) */
  function runPython(code) {
    if (/import|__|eval|exec|open|input|while|def |class |lambda|globals|locals/.test(code))
      throw new Error('الكود ده فيه حاجة مش مسموحة في الملعب. استخدم print ومتغيرات وfor وif بس.');
    const out = [];
    const env = { print: (...a) => out.push(a.map(v => v === true ? 'True' : v === false ? 'False' : String(v)).join(' ')),
      len: x => x.length, sum: x => x.reduce((a, b) => a + b, 0), range: (a, b) => {
        const s = b === undefined ? 0 : a, e = b === undefined ? a : b, r = [];
        for (let i = s; i < e; i++) r.push(i); return r; },
      str: String, int: x => parseInt(x, 10), abs: Math.abs, max: Math.max, min: Math.min, True: true, False: false };
    const expr = e => {
      let js = e.replace(/("[^"]*"|'[^']*')\s*\*\s*([A-Za-z0-9_]+)/g, '$1.repeat($2)')
        .replace(/\b([A-Za-z_]\w*)\s*\*\s*(\d+)\b/g, "(typeof $1==='string'?$1.repeat($2):$1*$2)")
        .replace(/\/\/+/g, '/')
        .replace(/\[(-?\d+)\]/g, (m, n) => Number(n) < 0 ? `.slice(${n})[0]` : `[${n}]`)
        .replace(/\band\b/g, '&&').replace(/\bor\b/g, '||').replace(/\bnot\b/g, '!');
      const names = js.replace(/"[^"]*"|'[^']*'/g, '').match(/[A-Za-z_][A-Za-z0-9_]*/g) || [];
      for (const n of names) if (!(n in env) && !['repeat','typeof','string'].includes(n)) throw new Error('مش عارف «' + n + '» — راجع الاسم');
      const keys = Object.keys(env);
      return new Function(...keys, '"use strict"; return (' + js + ');')(...keys.map(k => env[k]));
    };
    const lines = code.split('\n').map(l => ({ indent: (l.match(/^ */)[0].length), text: l.trim() })).filter(l => l.text && !l.text.startsWith('#'));
    let steps = 0;
    function execBlock(start, indent) {
      let i = start;
      while (i < lines.length && lines[i].indent >= indent) {
        if (++steps > 500) throw new Error('الكود طويل أوي على الملعب');
        const t = lines[i].text;
        const forM = t.match(/^for\s+([A-Za-z_]\w*)\s+in\s+(.+):$/);
        const ifM = t.match(/^if\s+(.+):$/);
        if (forM) {
          const items = expr(forM[2]); i++;
          for (const v of items) { env[forM[1]] = v; execBlock(i, indent + 1); }
          while (i < lines.length && lines[i].indent > indent) i++;
        } else if (ifM) {
          const cond = expr(ifM[1]); i++;
          const bodyStart = i;
          if (cond) execBlock(i, indent + 1);
          while (i < lines.length && lines[i].indent > indent) i++;
          if (i < lines.length && lines[i].indent === indent && lines[i].text === 'else:') {
            i++;
            if (!cond) execBlock(i, indent + 1);
            while (i < lines.length && lines[i].indent > indent) i++;
          }
          void bodyStart;
        } else if (t === 'else:') { i++; while (i < lines.length && lines[i].indent > indent) i++; }
        else {
          const asg = t.match(/^([A-Za-z_]\w*)\s*(\+|-|\*|)\s*=\s*(.+)$/);
          if (asg && !t.includes('==')) {
            const v = expr(asg[3]);
            env[asg[1]] = asg[2] === '+' ? env[asg[1]] + v : asg[2] === '-' ? env[asg[1]] - v : asg[2] === '*' ? env[asg[1]] * v : v;
          } else expr(t);
          i++;
        }
      }
      return i;
    }
    execBlock(0, 0);
    return out.join('\n');
  }

  async function openHub() {
    const p = panel('<h3>🎮 مركز مميزاتي</h3><p>بنحمّل…</p>');
    let d;
    try { d = await api('/api/v23/hub'); }
    catch (e) { p.querySelector('.px-card').innerHTML = '<button class="px-x">✕</button><h3>🎮 مركز مميزاتي</h3><p>سجّل دخول الأول عشان تشوف مميزاتك.</p>'; return; }
    const card = p.querySelector('.px-card');
    card.innerHTML = `<button class="px-x" aria-label="اقفل">✕</button>
      <h3>🎮 أهلًا ${esc(d.user.avatar)} ${esc(d.user.name)}</h3>
      <p>نقاطك <b>${d.user.points}</b> · كوينز <b>${d.user.coins}</b> · سلسلة أيامك <b>${d.streak} 🔥</b></p>
      <div class="v23-row">
        <button class="px-btn" id="v23-checkin" ${d.checkedInToday ? 'disabled' : ''}>${d.checkedInToday ? '✅ استلمت مكافأة النهاردة' : '🎁 مكافأة الدخول اليومي'}</button>
      </div>
      <h4 class="v23-sec">${esc(d.event.title)}</h4>
      <p class="v23-small">${esc(d.event.desc)} — تقدمك ${d.event.progress}/${d.event.target} نقطة</p>
      <div class="v23-bar"><i style="width:${Math.min(100, d.event.progress / d.event.target * 100)}%"></i></div>
      ${d.event.claimable ? '<button class="px-btn" id="v23-event">استلم 200 كوين 🎉</button>' : d.event.claimed ? '<p class="v23-small">✅ استلمت جايزة الشهر</p>' : ''}
      <h4 class="v23-sec">🏅 شاراتي (${d.badges.filter(b => b.earned).length}/${d.badges.length})</h4>
      <div class="v23-grid">${d.badges.map(b => `<div class="v23-item ${b.earned ? '' : 'locked'}">
        <span class="em">${b.emoji}</span><b>${esc(b.name)}</b><br><small>${esc(b.desc)}</small><br>
        <small>${b.earned ? '✅ كسبتها' : b.progress + '/' + b.target}</small></div>`).join('')}</div>
      <h4 class="v23-sec">💻 ملعب كود بايثون</h4>
      <div class="v23-grid">${d.playground.map(c => `<div class="v23-item">
        <b>${esc(c.title)}</b><br><small>${esc(c.desc)}</small><br>
        <small>+${c.points} نقطة · +${c.coins} كوين ${c.done ? '· ✅ خلصته' : ''}</small><br>
        <button class="px-btn" data-play="${c.code}">العب</button></div>`).join('')}</div>
      <div id="v23-play-area"></div>
      <h4 class="v23-sec">🤝 تحدي صديق</h4>
      <p class="v23-small">اعمل تحدي وابعت الكود لصاحبك، أو ادخل بكود صاحبك. الكسبان بياخد 100 كوين و10 نقاط.</p>
      <div class="v23-row"><button class="px-btn" id="v23-friend-new">اعمل تحدي جديد</button>
        <input class="v23-input" id="v23-friend-code" placeholder="كود صاحبك" aria-label="كود تحدي الصديق">
        <button class="px-btn" id="v23-friend-join">ادخل التحدي</button></div>
      <div id="v23-friend-area"></div>
      <h4 class="v23-sec">🛍️ متجر العناصر</h4>
      <div class="v23-grid">${d.shop.map(i => `<div class="v23-item">
        <span class="em">${i.emoji}</span><b>${esc(i.name)}</b><br><small>${i.price} كوين</small><br>
        ${i.equipped ? '<small>✅ مستخدم دلوقتي</small>'
          : i.owned ? `<button class="px-btn" data-equip="${i.code}">استخدمه</button>`
          : `<button class="px-btn" data-buy="${i.code}">اشتري</button>`}</div>`).join('')}</div>
      <h4 class="v23-sec">🎓 شهادتي</h4>
      <p class="v23-small">الشهادة بتفتح عند ${d.certificate.needed} نقطة — أنت عندك ${d.certificate.points}.</p>
      ${d.certificate.eligible ? '<button class="px-btn" id="v23-cert">اعرض شهادتي واطبعها</button>' : ''}
      <div id="v23-cert-area"></div>`;
    const reload = () => openHub();
    card.querySelector('#v23-checkin')?.addEventListener('click', async () => {
      try { const r = await api('/api/v23/checkin', {}); toast(`🎁 +${r.reward} كوين — سلسلة ${r.streak} يوم 🔥`); celebrate(); reload(); }
      catch (e) { toast(e.message); }
    });
    card.querySelector('#v23-event')?.addEventListener('click', async () => {
      try { await api('/api/v23/event/claim', {}); toast('🎉 +200 كوين من حدث الشهر'); celebrate(); reload(); }
      catch (e) { toast(e.message); }
    });
    card.querySelectorAll('[data-buy]').forEach(b => b.onclick = async () => {
      try { await api('/api/v23/shop/buy', { item: b.dataset.buy }); toast('اتشرى ✅ دوس «استخدمه» عشان تفعّله'); reload(); }
      catch (e) { toast(e.message); }
    });
    card.querySelectorAll('[data-equip]').forEach(b => b.onclick = async () => {
      try { await api('/api/v23/shop/equip', { item: b.dataset.equip }); toast('اتفعّل ✅'); celebrate(); reload(); }
      catch (e) { toast(e.message); }
    });
    card.querySelectorAll('[data-play]').forEach(b => b.onclick = () => {
      const c = d.playground.find(x => x.code === b.dataset.play);
      const area = card.querySelector('#v23-play-area');
      area.innerHTML = `<h4 class="v23-sec">💻 ${esc(c.title)}</h4><p class="v23-small">${esc(c.desc)}</p>
        <textarea class="v23-code" id="v23-code" aria-label="اكتب كود بايثون">${esc(c.starter)}</textarea>
        <div class="v23-row"><button class="px-btn" id="v23-run">▶️ شغّل الكود</button></div>
        <div class="v23-out" id="v23-out" aria-live="polite">الناتج هيظهر هنا</div>`;
      area.scrollIntoView({ behavior: 'smooth' });
      area.querySelector('#v23-run').onclick = async () => {
        const outEl = area.querySelector('#v23-out');
        let output;
        try { output = runPython(area.querySelector('#v23-code').value); }
        catch (e) { outEl.textContent = '⚠️ ' + e.message; return; }
        outEl.textContent = output || '(مفيش ناتج — استخدم print)';
        try {
          const r = await api('/api/v23/playground/complete', { challenge: c.code, output });
          toast(r.already ? '✅ صح! وخلصته قبل كده' : `🎉 صح! +${r.points} نقطة و+${r.coins} كوين`);
          celebrate(); setTimeout(reload, 1200);
        } catch (e) { toast(e.message); }
      };
    });
    const friendArea = card.querySelector('#v23-friend-area');
    function showChallenge(ch) {
      friendArea.innerHTML = `<p><b>كود التحدي: <span dir="ltr">${esc(ch.code)}</span></b> — ابعته لصاحبك
        ${ch.opponent ? '· الخصم: ' + esc(ch.opponent.full_name) : '· مستني صاحبك يدخل بالكود'}</p>
        ${ch.questions.map((q, qi) => `<div class="v23-item" style="text-align:start;margin:8px 0">
          <b>${qi + 1}. ${esc(q.text)}</b>
          <div class="px-opts" style="margin-top:8px">${q.options.map((o, oi) =>
            `<button data-q="${qi}" data-o="${oi}">${esc(o)}</button>`).join('')}</div></div>`).join('')}
        <button class="px-btn" id="v23-friend-submit">ابعت إجاباتي</button>
        <p class="v23-small" id="v23-friend-result"></p>`;
      const answers = new Array(ch.questions.length).fill(-1);
      friendArea.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
        answers[Number(b.dataset.q)] = Number(b.dataset.o);
        b.parentElement.querySelectorAll('button').forEach(x => x.classList.remove('right'));
        b.classList.add('right');
      });
      friendArea.querySelector('#v23-friend-submit').onclick = async () => {
        if (answers.includes(-1)) return toast('جاوب على كل الأسئلة الأول');
        try {
          const r = await api('/api/v23/friends/' + ch.code + '/answer', { answers });
          const c2 = r.challenge;
          friendArea.querySelector('#v23-friend-result').textContent =
            c2.status === 'finished'
              ? `النتيجة: صاحب التحدي ${c2.creatorScore} — الخصم ${c2.opponentScore}. ${c2.winnerId ? '' : 'تعادل ⚖️'}`
              : `نتيجتك ${r.score}/${ch.questions.length} — مستني صاحبك يجاوب`;
          if (c2.status === 'finished') celebrate();
        } catch (e) { toast(e.message); }
      };
      friendArea.scrollIntoView({ behavior: 'smooth' });
    }
    card.querySelector('#v23-friend-new').onclick = async () => {
      try { showChallenge((await api('/api/v23/friends/challenge', {})).challenge); }
      catch (e) { toast(e.message); }
    };
    card.querySelector('#v23-friend-join').onclick = async () => {
      try { showChallenge((await api('/api/v23/friends/join', { code: card.querySelector('#v23-friend-code').value })).challenge); }
      catch (e) { toast(e.message); }
    };
    card.querySelector('#v23-cert')?.addEventListener('click', async () => {
      try {
        const r = await api('/api/v23/certificate', {});
        card.querySelector('#v23-cert-area').innerHTML = `<div class="v23-cert">
          <div style="font-size:44px">🎓🐍</div><h2>شهادة دوري البايثون</h2>
          <p>نشهد إن</p><h2>${esc(r.name)}</h2>
          <p>جمع ${r.points} نقطة في تعلم بايثون وتحديات الدوري</p>
          <p class="v23-small">رقم الشهادة: <span dir="ltr">${esc(r.code)}</span></p></div>
          <div class="v23-row"><button class="px-btn" onclick="window.print()">🖨️ اطبع الشهادة</button></div>`;
        celebrate();
      } catch (e) { toast(e.message); }
    });
  }
  hubBtn.onclick = openHub;

  /* ---------- لوحة السوبر أدمن ---------- */
  async function openSuper() {
    const p = panel('<h3>🛡️ حسابات السوبر أدمن</h3><p>بنحمّل…</p>');
    let d;
    try { d = await api('/api/super-admins'); }
    catch (e) { p.querySelector('.px-card').innerHTML = '<button class="px-x">✕</button><h3>🛡️ السوبر أدمن</h3><p>' + esc(e.message) + '</p>'; return; }
    const card = p.querySelector('.px-card');
    const roleName = r => r === 'super_admin' ? '🛡️ سوبر أدمن' : r === 'admin' ? '🧑‍🏫 أدمن' : '🤝 مساعد';
    card.innerHTML = `<button class="px-x" aria-label="اقفل">✕</button>
      <h3>🛡️ حسابات السوبر أدمن (${d.superCount}/${d.maxSuperSlots})</h3>
      <p class="v23-small">شغالين دلوقتي: ${d.activeSuperCount}. آخر سوبر أدمن شغال محمي من الإيقاف والحذف وتنزيل الصلاحية.</p>
      <table class="v23-table"><tr><th>الاسم</th><th>الإيميل</th><th>الصلاحية</th><th>الحالة</th><th>إجراءات</th></tr>
      ${d.staff.map(s => `<tr><td>${esc(s.avatar || '')} ${esc(s.name)}${s.id === d.me ? ' (أنت)' : ''}</td>
        <td dir="ltr">${esc(s.email)}</td><td>${roleName(s.role)}</td><td>${s.is_active ? '✅ شغال' : '⏸️ موقوف'}</td>
        <td>${s.id === d.me ? '<small>—</small>' : `
          <button class="px-btn" data-toggle="${s.id}">${s.is_active ? 'وقّف' : 'فعّل'}</button>
          <button class="px-btn" data-role="${s.id}" data-next="${s.role === 'super_admin' ? 'admin' : 'super_admin'}">${s.role === 'super_admin' ? 'نزّله أدمن' : 'رقّيه سوبر'}</button>
          <button class="px-btn" data-reset="${s.id}">باسورد جديد</button>
          <button class="px-btn" data-del="${s.id}">احذف</button>`}</td></tr>`).join('')}
      </table>
      <h4 class="v23-sec">➕ حساب جديد</h4>
      <div class="v23-row">
        <input class="v23-input" id="sa-name" placeholder="الاسم" aria-label="اسم الحساب">
        <input class="v23-input" id="sa-email" placeholder="الإيميل" dir="ltr" aria-label="إيميل الحساب">
        <input class="v23-input" id="sa-pass" type="password" placeholder="كلمة سر 8+ حروف" aria-label="كلمة السر">
        <select class="v23-input" id="sa-role" aria-label="الصلاحية">
          <option value="super_admin">🛡️ سوبر أدمن</option><option value="admin">🧑‍🏫 أدمن</option><option value="assistant">🤝 مساعد</option>
        </select>
        <button class="px-btn" id="sa-create">اعمل الحساب</button>
      </div>
      <h4 class="v23-sec">🧾 سجل الإجراءات</h4>
      <table class="v23-table">${d.audit.slice(0, 20).map(a => `<tr>
        <td dir="ltr">${esc(a.created_at || '')}</td><td>${esc(a.actor_name || 'النظام')}</td>
        <td dir="ltr">${esc(a.action)}</td><td>${esc(a.entity || '')} ${esc(a.entity_id || '')}</td></tr>`).join('') || '<tr><td>مفيش إجراءات لسه</td></tr>'}
      </table>`;
    const reload = () => openSuper();
    card.querySelector('#sa-create').onclick = async () => {
      try {
        await api('/api/super-admins', { name: card.querySelector('#sa-name').value,
          email: card.querySelector('#sa-email').value, password: card.querySelector('#sa-pass').value,
          role: card.querySelector('#sa-role').value });
        toast('اتعمل الحساب ✅'); reload();
      } catch (e) { toast(e.message); }
    };
    card.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
      try { await api('/api/super-admins/' + b.dataset.toggle + '/toggle', {}); reload(); } catch (e) { toast(e.message); }
    });
    card.querySelectorAll('[data-role]').forEach(b => b.onclick = async () => {
      try { await api('/api/super-admins/' + b.dataset.role + '/role', { role: b.dataset.next }); reload(); } catch (e) { toast(e.message); }
    });
    card.querySelectorAll('[data-reset]').forEach(b => b.onclick = async () => {
      const pw = prompt('كلمة السر الجديدة (8 حروف على الأقل):');
      if (!pw) return;
      try { await api('/api/super-admins/' + b.dataset.reset + '/reset-password', { password: pw }); toast('اتغيرت كلمة السر ✅'); reload(); }
      catch (e) { toast(e.message); }
    });
    card.querySelectorAll('[data-del]').forEach(b => b.onclick = async () => {
      if (!confirm('متأكد؟ الحساب هيتحذف وتتقفل جلساته.')) return;
      try {
        const r = await fetch('/api/super-admins/' + b.dataset.del, { method: 'DELETE' });
        const j = await r.json().catch(() => ({}));
        if (!r.ok) throw new Error(j.error || 'مشكلة');
        toast('اتحذف ✅'); reload();
      } catch (e) { toast(e.message); }
    });
  }
  superBtn.onclick = openSuper;
})();
