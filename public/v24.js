/* v24: دوري أسبوعي/كلانات/سريع/خريطة تقدم/شرح غلط/هدايا/شرف/PWA */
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
  const celebrate = () => { if (window.PPLX) { PPLX.confetti(130); PPLX.play('levelup'); } };
  const dock = document.querySelector('.px-dock');
  if (!dock) return;

  let deferredInstall = null;
  window.addEventListener('beforeinstallprompt', e => { e.preventDefault(); deferredInstall = e; });
  if ('serviceWorker' in navigator) {
    const hadController = !!navigator.serviceWorker.controller;
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (hadController && !reloaded) { reloaded = true; location.reload(); }
    });
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js?v=26', { updateViaCache: 'none' })
        .then(reg => reg.update()).catch(() => {});
    });
  }
  window.addEventListener('offline', () => toast('📴 النت قطع — الموقع هيكمل من النسخة المحفوظة على قد ما يقدر'));
  window.addEventListener('online', () => toast('✅ النت رجع'));

  const btn = document.createElement('button');
  btn.className = 'px-wide'; btn.textContent = '🏆 الدوري+'; btn.title = 'دوري أسبوعي وكلانات ومباريات سريعة وهدايا';
  btn.setAttribute('aria-label', 'افتح الدوري بلس');
  dock.prepend(btn);

  function panel(html) {
    document.querySelector('.px-panel')?.remove();
    const p = document.createElement('div'); p.className = 'px-panel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true');
    p.innerHTML = `<div class="px-card"><button class="px-x" aria-label="اقفل">✕</button>${html}</div>`;
    p.onclick = e => { if (e.target === p || e.target.closest('.px-x')) p.remove(); };
    document.addEventListener('keydown', function escKey(e) {
      if (e.key === 'Escape') { p.remove(); document.removeEventListener('keydown', escKey); }
    });
    document.body.appendChild(p); p.querySelector('.px-x').focus();
    return p;
  }
  const table = (rows, meId) => `<table class="v23-table"><tbody>${rows.map(r =>
    `<tr class="${r.id === meId ? 'v24-me' : ''}"><td>${r.position <= 3 ? ['🥇','🥈','🥉'][r.position - 1] : r.position}</td>
     <td>${esc(r.avatar || '🙂')} ${esc(r.name)}${r.id === meId ? ' (أنت)' : ''}</td><td><b>${r.points}</b> نقطة</td></tr>`).join('') ||
     '<tr><td>لسه مفيش نقاط في الفترة دي</td></tr>'}</tbody></table>`;
  const periodHTML = (title, icon, st, type, meId) => `
    <h4 class="v23-sec">${icon} ${title}</h4>
    <p class="v23-small">جوايز أول 5: ${st.rewards.map((r, i) => `${i + 1}. ${r} كوين`).join(' · ')} — بتتوزع بعد نهاية الفترة وتستلمها من هنا.</p>
    ${table(st.top, meId)}
    <p class="v23-small">مركزك دلوقتي: <b>${st.me ? st.me.position : '—'}</b> · نقاطك في الفترة: <b>${st.me ? st.me.points : 0}</b></p>
    ${st.previous.claimable
      ? `<button class="px-btn" data-claim="${type}">🎁 استلم جايزة الفترة اللي فاتت: ${st.previous.reward} كوين (مركز ${st.previous.me.position})</button>`
      : st.previous.claimed ? '<p class="v23-small">✅ استلمت جايزة الفترة اللي فاتت</p>' : ''}`;

  function explainLocal(text) {
    const t = text.toLowerCase();
    if (/syntaxerror|invalid syntax|نحو/.test(t)) return 'غالبًا ناقص نقطتين : بعد if أو for، أو قوس/علامة تنصيص مش مقفولة. راجع آخر سطر قبل الخطأ.';
    if (/nameerror|not defined|مش معرف/.test(t)) return 'في اسم متغير مكتوب غلط أو لسه ما اتعرفش. اتأكد إنك عملت المتغير قبل ما تستخدمه، وبنفس الحروف بالظبط.';
    if (/indentation|indent|مسافة/.test(t)) return 'المسافات في أول السطر مهمة في بايثون. اللي جوه if أو for لازم يبقى مزاح بنفس عدد المسافات.';
    if (/typeerror|unsupported|نوع/.test(t)) return 'بتجمع أو بتقارن أنواع مختلفة، زي نص مع رقم. حوّل الرقم بـ str() أو النص لرقم بـ int() حسب المطلوب.';
    if (/index|list|قائمة/.test(t)) return 'القوائم بتبدأ من صفر، وآخر مكان هو len ناقص واحد. راجع رقم العنصر اللي بتطلبه.';
    if (/range|for|تكرار/.test(t)) return 'range بتقف قبل الرقم الأخير: range(1, 6) بتطلع 1 لحد 5. عدّ القيم واحدة واحدة.';
    if (/print|ناتج/.test(t)) return 'امشِ على الكود سطر سطر واكتب قيمة كل متغير على ورقة، وافتكر ترتيب العمليات: أقواس، ضرب وقسمة، جمع وطرح.';
    return 'قسّم المشكلة: جرّب الكود على مثال صغير، واطبع القيم الوسيطة بـ print عشان تعرف الغلط بدأ منين بالظبط.';
  }

  async function openHub() {
    const p = panel('<h3>🏆 الدوري+</h3><p>بنحمّل…</p>');
    let d;
    try { d = await api('/api/v24/hub'); }
    catch (e) {
      p.querySelector('.px-card').innerHTML = '<button class="px-x" aria-label="اقفل">✕</button><h3>🏆 الدوري+</h3><p>سجّل دخول الأول عشان تشوف الدوري والكلانات والهدايا.</p>';
      return;
    }
    const card = p.querySelector('.px-card');
    const mine = d.clans.mine;
    card.innerHTML = `<button class="px-x" aria-label="اقفل">✕</button>
      <h3>🏆 الدوري+ يا ${esc(d.user.avatar)} ${esc(d.user.name)}</h3>
      <p>نقاطك <b>${d.user.points}</b> · كوينز <b>${d.user.coins}</b> · إشعارات جديدة <b>${d.unread}</b></p>
      <div class="v23-row">
        <button class="px-btn" id="v24-install">${deferredInstall ? '📱 ثبّت التطبيق' : '📱 تثبيت التطبيق'}</button>
        <button class="px-btn" id="v24-notifs">🔔 إشعاراتي (${d.unread})</button>
      </div>
      <div id="v24-notif-area"></div>

      ${periodHTML('الدوري الأسبوعي', '📅', d.weekly, 'week', d.user.id)}
      ${periodHTML('لوحة شرف الشهر', '🏆', d.monthly, 'month', d.user.id)}

      <h4 class="v23-sec">🛡️ الكلانات</h4>
      ${mine ? `<div class="v23-item" style="text-align:start">
          <b>${esc(mine.emoji)} ${esc(mine.name)}</b> · نقاط الكلان <b>${mine.points}</b><br>
          <small>كود الدخول: <b dir="ltr">${esc(mine.join_code)}</b> — ابعته لصحابك</small>
          <table class="v23-table"><tbody>${mine.members.map(m =>
            `<tr class="${m.id === d.user.id ? 'v24-me' : ''}"><td>${esc(m.avatar || '🙂')} ${esc(m.name)} ${m.role === 'owner' ? '👑' : ''}</td><td><b>${m.points}</b> نقطة</td></tr>`).join('')}</tbody></table>
          <button class="px-btn" id="v24-clan-leave">سيب الكلان</button>
        </div>`
      : `<p class="v23-small">اعمل كلان مع صحابك أو ادخل بكود كلان. نقاطكم بتتجمع وتتنافسوا مع باقي الكلانات.</p>
        <div class="v23-row">
          <input class="v23-input" id="v24-clan-name" placeholder="اسم الكلان" maxlength="40" aria-label="اسم الكلان">
          <input class="v23-input v24-emoji" id="v24-clan-emoji" value="🐍" maxlength="4" aria-label="إيموجي الكلان">
          <button class="px-btn" id="v24-clan-create">اعمل كلان</button>
        </div>
        <div class="v23-row">
          <input class="v23-input" id="v24-clan-code" placeholder="كود كلان صاحبك" aria-label="كود الكلان">
          <button class="px-btn" id="v24-clan-join">ادخل الكلان</button>
        </div>`}
      ${d.clans.top.length ? `<p class="v23-small" style="margin-top:10px"><b>أقوى الكلانات:</b></p>
        <table class="v23-table"><tbody>${d.clans.top.map((c, i) =>
          `<tr class="${c.isMine ? 'v24-me' : ''}"><td>${i + 1}</td><td>${esc(c.emoji)} ${esc(c.name)}</td><td>${c.members} عضو</td><td><b>${c.points}</b> نقطة</td></tr>`).join('')}</tbody></table>` : ''}

      <h4 class="v23-sec">⚡ مباراة أسئلة سريعة</h4>
      <p class="v23-small">10 أسئلة، الأسرع والأصح يكسب. الكسبان +150 كوين و+15 نقطة، والخسران +25 كوين. بعد الإجابة هنشرحلك غلطاتك.</p>
      <div class="v23-row">
        <button class="px-btn" id="v24-quick-new">اعمل مباراة</button>
        <input class="v23-input" id="v24-quick-code" placeholder="كود مباراة صاحبك" aria-label="كود المباراة السريعة">
        <button class="px-btn" id="v24-quick-join">ادخل المباراة</button>
      </div>
      <div id="v24-quick-area"></div>

      <h4 class="v23-sec">🗺️ خريطة تقدم الكورس</h4>
      <p class="v23-small">أغلب الكورس بايثون، وAI جزء صغير في الآخر. كل حصة: ملخص + واجب + أسئلة.</p>
      <div class="v24-path">${d.courseMap.map(s => `
        <div class="v24-node ${s.status}">
          <span class="v24-dot">${s.status === 'done' ? '✅' : s.status === 'locked' ? '🔒' : s.session_no}</span>
          <div><b>${esc(s.title)}</b><br><small>${s.locked ? 'مقفولة — خلّص اللي قبلها' :
            s.steps.map(x => `${x.done ? '✅' : '⬜'} ${x.label}`).join(' · ')}</small>
          <div class="v23-bar"><i style="width:${s.progress}%"></i></div></div>
        </div>`).join('') || '<p class="v23-small">لسه مفيش حصص</p>'}</div>

      <h4 class="v23-sec">🤖 مساعد شرح الغلط</h4>
      <p class="v23-small">اكتب رسالة الخطأ أو السؤال اللي غلطت فيه، وهنشرحلك السبب محليًا من غير أي خدمة خارجية.</p>
      <textarea class="v23-code" id="v24-explain-text" placeholder="مثال: NameError: name 'x' is not defined" aria-label="اكتب الخطأ أو السؤال"></textarea>
      <div class="v23-row"><button class="px-btn" id="v24-explain-btn">اشرحلي الغلط</button></div>
      <div class="v23-out" id="v24-explain-out" aria-live="polite">الشرح هيظهر هنا</div>

      <h4 class="v23-sec">🎁 متجر الهدايا بالنقاط</h4>
      <p class="v23-small">هدايا رقمية جوه اللعبة بس، بتتخصم من نقاطك وتوصلك على طول.</p>
      <div class="v23-grid">${d.gifts.map(g => `<div class="v23-item">
        <span class="em">${g.emoji}</span><b>${esc(g.name)}</b><br><small>${esc(g.desc)}</small><br>
        <small><b>${g.cost} نقطة</b></small><br>
        <button class="px-btn" data-gift="${g.code}" ${d.user.points < g.cost ? 'disabled' : ''}>استبدل</button></div>`).join('')}</div>
      ${d.giftHistory.length ? `<p class="v23-small"><b>آخر هداياك:</b> ${d.giftHistory.map(h => esc(h.reward_label)).join(' · ')}</p>` : ''}

      <h4 class="v23-sec">🎙️ واجبات صوت وفيديو</h4>
      ${d.assignments.length ? `
        <p class="v23-small">اختار واجب، واكتب إجابة أو حط رابط صوت/فيديو أو ارفع ملف صغير (لحد حوالي 1.3 ميجا).</p>
        <select class="v23-input" id="v24-hw-select" aria-label="اختار الواجب" style="width:100%">
          ${d.assignments.map(a => `<option value="${a.id}">${esc(a.title)}${a.session_title ? ' — ' + esc(a.session_title) : ''}${a.opens_at ? ' · بيفتح ' + esc(String(a.opens_at).slice(0, 10)) : ''}</option>`).join('')}
        </select>
        <textarea class="v23-code" id="v24-hw-text" placeholder="إجابتك المكتوبة (اختياري لو هتبعت صوت/فيديو)" aria-label="إجابة الواجب" style="direction:rtl;text-align:start;font-family:inherit"></textarea>
        <div class="v23-row">
          <select class="v23-input" id="v24-hw-type" aria-label="نوع الملف" style="flex:0 0 130px">
            <option value="audio">🎙️ صوت</option><option value="video">🎬 فيديو</option>
          </select>
          <input class="v23-input" id="v24-hw-link" placeholder="رابط صوت/فيديو (اختياري)" aria-label="رابط الصوت أو الفيديو">
        </div>
        <div class="v23-row">
          <input type="file" id="v24-hw-file" accept="audio/*,video/*" aria-label="ارفع ملف صوت أو فيديو">
          <button class="px-btn" id="v24-hw-submit">سلّم الواجب</button>
        </div>`
      : '<p class="v23-small">مفيش واجبات مفتوحة مستنية تسليم دلوقتي ✅</p>'}
    `;
    const reload = () => openHub();

    card.querySelector('#v24-install').onclick = async () => {
      if (deferredInstall) {
        deferredInstall.prompt();
        const choice = await deferredInstall.userChoice.catch(() => null);
        if (choice && choice.outcome === 'accepted') { toast('📱 التطبيق اتثبت'); celebrate(); }
        deferredInstall = null;
      } else {
        toast('من قائمة المتصفح اختار «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية» 📱');
      }
    };
    card.querySelector('#v24-notifs').onclick = () => {
      const area = card.querySelector('#v24-notif-area');
      area.innerHTML = d.notifications.length ? `<div class="v24-notifs">${d.notifications.map(n => `
        <div class="v23-item ${n.is_read ? '' : 'v24-unread'}" style="text-align:start">
          <b>${esc(n.title)}</b><br><small>${esc(n.body || '')}</small><br>
          ${n.is_read ? '<small>اتقرت ✅</small>' : `<button class="px-btn" data-read="${n.id}">علّمها مقروءة</button>`}
        </div>`).join('')}
        <button class="px-btn" id="v24-read-all">علّم الكل مقروء</button></div>`
        : '<p class="v23-small">مفيش إشعارات لسه</p>';
      area.querySelectorAll('[data-read]').forEach(b => b.onclick = async () => {
        try { await api('/api/v24/notifications/read', { id: Number(b.dataset.read) }); reload(); } catch (e) { toast(e.message); }
      });
      area.querySelector('#v24-read-all')?.addEventListener('click', async () => {
        try { await api('/api/v24/notifications/read', {}); toast('✅ كل الإشعارات اتقرت'); reload(); } catch (e) { toast(e.message); }
      });
      area.scrollIntoView({ behavior: 'smooth' });
    };
    card.querySelectorAll('[data-claim]').forEach(b => b.onclick = async () => {
      try { const r = await api('/api/v24/period/claim', { type: b.dataset.claim });
        toast(`🎉 +${r.reward} كوين — مركزك كان ${r.rank}`); celebrate(); reload(); }
      catch (e) { toast(e.message); }
    });
    card.querySelector('#v24-clan-create')?.addEventListener('click', async () => {
      try { const r = await api('/api/v24/clans/create', {
          name: card.querySelector('#v24-clan-name').value,
          emoji: card.querySelector('#v24-clan-emoji').value });
        toast(`🛡️ الكلان اتعمل! كوده ${r.clan.join_code}`); celebrate(); reload(); }
      catch (e) { toast(e.message); }
    });
    card.querySelector('#v24-clan-join')?.addEventListener('click', async () => {
      try { await api('/api/v24/clans/join', { code: card.querySelector('#v24-clan-code').value });
        toast('🛡️ دخلت الكلان'); celebrate(); reload(); }
      catch (e) { toast(e.message); }
    });
    card.querySelector('#v24-clan-leave')?.addEventListener('click', async () => {
      if (!confirm('متأكد إنك هتسيب الكلان؟')) return;
      try { await api('/api/v24/clans/leave', {}); toast('سيبت الكلان'); reload(); }
      catch (e) { toast(e.message); }
    });

    const quickArea = card.querySelector('#v24-quick-area');
    function showBattle(battle) {
      const started = Date.now();
      quickArea.innerHTML = `<p><b>كود المباراة: <span dir="ltr">${esc(battle.code)}</span></b> — ابعته لصاحبك
        ${battle.opponent ? '· الخصم: ' + esc(battle.opponent.name) : '· مستني خصمك يدخل بالكود'} · ⏱️ <span id="v24-timer">0</span> ثانية</p>
        ${battle.questions.map((q, qi) => `<div class="v23-item" style="text-align:start;margin:8px 0">
          <b>${qi + 1}. ${esc(q.text)}</b>
          <div class="px-opts" style="margin-top:8px">${q.options.map((o, oi) =>
            `<button data-q="${qi}" data-o="${oi}">${esc(o)}</button>`).join('')}</div></div>`).join('')}
        <button class="px-btn" id="v24-quick-submit">ابعت إجاباتي ⚡</button>
        <div id="v24-quick-result"></div>`;
      const timer = setInterval(() => {
        const el = quickArea.querySelector('#v24-timer');
        if (!el) return clearInterval(timer);
        el.textContent = Math.floor((Date.now() - started) / 1000);
      }, 500);
      const answers = new Array(battle.questions.length).fill(-1);
      quickArea.querySelectorAll('[data-q]').forEach(b => b.onclick = () => {
        answers[Number(b.dataset.q)] = Number(b.dataset.o);
        b.parentElement.querySelectorAll('button').forEach(x => x.classList.remove('right'));
        b.classList.add('right');
      });
      quickArea.querySelector('#v24-quick-submit').onclick = async () => {
        if (answers.includes(-1)) return toast('جاوب على كل الأسئلة الأول');
        clearInterval(timer);
        try {
          const r = await api('/api/v24/quick/' + battle.code + '/answer',
            { answers, timeMs: Date.now() - started });
          const b2 = r.battle;
          quickArea.querySelector('#v24-quick-result').innerHTML =
            `<p><b>نتيجتك ${r.score}/${battle.questions.length}</b> في ${Math.round(r.timeMs / 1000)} ثانية
             ${b2.status === 'finished'
               ? `· صاحب المباراة ${b2.creatorScore} — الخصم ${b2.opponentScore}. ${b2.winnerId ? '' : 'تعادل ⚖️'}`
               : '· مستني خصمك يجاوب'}</p>
             ${r.explanations.length ? `<h4 class="v23-sec">🤖 شرح غلطاتك</h4>${r.explanations.map(x =>
               `<div class="v23-item" style="text-align:start;margin:8px 0"><b>${esc(x.question)}</b><br>
                <small>${esc(x.explanation)}<br>${esc(x.tip)}</small></div>`).join('')}`
               : '<p>🎉 ولا غلطة! برافو عليك</p>'}`;
          if (b2.status === 'finished') celebrate();
        } catch (e) { toast(e.message); }
      };
      quickArea.scrollIntoView({ behavior: 'smooth' });
    }
    card.querySelector('#v24-quick-new').onclick = async () => {
      try { showBattle((await api('/api/v24/quick/create', {})).battle); }
      catch (e) { toast(e.message); }
    };
    card.querySelector('#v24-quick-join').onclick = async () => {
      try { showBattle((await api('/api/v24/quick/join',
        { code: card.querySelector('#v24-quick-code').value })).battle); }
      catch (e) { toast(e.message); }
    };

    card.querySelector('#v24-explain-btn').onclick = () => {
      const text = card.querySelector('#v24-explain-text').value.trim();
      card.querySelector('#v24-explain-out').textContent =
        text ? explainLocal(text) : 'اكتب الخطأ أو السؤال الأول';
    };
    card.querySelectorAll('[data-gift]').forEach(b => b.onclick = async () => {
      if (!confirm('هتستبدل نقاطك بالهدية دي، تمام؟')) return;
      try { const r = await api('/api/v24/gifts/redeem', { item: b.dataset.gift });
        toast(`🎁 ${r.label} — نقاطك بقت ${r.points}`); celebrate(); reload(); }
      catch (e) { toast(e.message); }
    });
    card.querySelector('#v24-hw-submit')?.addEventListener('click', async () => {
      const id = card.querySelector('#v24-hw-select').value;
      const file = card.querySelector('#v24-hw-file').files[0];
      const link = card.querySelector('#v24-hw-link').value.trim();
      let mediaType = card.querySelector('#v24-hw-type').value;
      let mediaUrl = link, mediaName = null;
      try {
        if (file) {
          if (file.size > 1300000) return toast('الملف كبير، خليه أقل من حوالي 1.3 ميجا أو ابعته كرابط');
          if (!/^(audio|video)\//.test(file.type)) return toast('اختار ملف صوت أو فيديو');
          mediaType = file.type.startsWith('video/') ? 'video' : 'audio';
          mediaName = file.name;
          mediaUrl = await new Promise((resolve, reject) => {
            const fr = new FileReader();
            fr.onload = () => resolve(fr.result); fr.onerror = reject;
            fr.readAsDataURL(file);
          });
        }
        const r = await api(`/api/assignments/${id}/submit`, {
          content: card.querySelector('#v24-hw-text').value,
          mediaType: mediaUrl ? mediaType : null, mediaUrl: mediaUrl || null, mediaName });
        toast(r.message || 'استلمنا واجبك ✅'); celebrate(); reload();
      } catch (e) { toast(e.message); }
    });
  }
  btn.onclick = openHub;
})();
