/* v21 extras — صوت/كونفيتي/خريطة/تحدي يومي/إشعارات/ثيم/ترتيب مباشر */
(() => {
  'use strict';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const soundOn = () => localStorage.getItem('ppl-sound') !== 'off';
  let AC = null;
  function tone(freq, t, dur, type = 'triangle', vol = .09) {
    if (!soundOn()) return;
    try {
      AC = AC || new (window.AudioContext || window.webkitAudioContext)();
      if (AC.state === 'suspended') AC.resume();
      const o = AC.createOscillator(), g = AC.createGain(), now = AC.currentTime + t;
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(.0001, now);
      g.gain.linearRampToValueAtTime(vol, now + .02);
      g.gain.exponentialRampToValueAtTime(.0001, now + dur);
      o.connect(g).connect(AC.destination); o.start(now); o.stop(now + dur + .05);
    } catch (e) {}
  }
  const play = kind => {
    if (kind === 'pack') [392,523,659,784,1047,1319].forEach((f,i)=>tone(f,i*.07,.35,'triangle',.1));
    else if (kind === 'win') [523,659,784,1047,784,1047,1319].forEach((f,i)=>tone(f,i*.11,.45,'square',.055));
    else if (kind === 'levelup') [440,554,659,880,1109,1319,1760].forEach((f,i)=>tone(f,i*.09,.5,'triangle',.11));
    else if (kind === 'notify') { tone(880,0,.25); tone(1175,.14,.35); }
    else if (kind === 'click') tone(660,0,.12,'sine',.05);
  };

  function confetti(n = 140) {
    if (reduced) return;
    let cv = document.getElementById('px-confetti');
    if (!cv) { cv = document.createElement('canvas'); cv.id = 'px-confetti'; document.body.appendChild(cv); }
    cv.width = innerWidth; cv.height = innerHeight;
    const ctx = cv.getContext('2d'), colors = ['#F2CB70','#E4486E','#7BE3C0','#8A6BFF','#4FA8F0','#FFA23A'];
    const ps = Array.from({length:n}, () => ({x:Math.random()*cv.width,y:-20-Math.random()*cv.height*.4,
      w:6+Math.random()*7,h:8+Math.random()*9,vy:2.4+Math.random()*3.4,vx:-1.6+Math.random()*3.2,
      r:Math.random()*Math.PI,vr:-.12+Math.random()*.24,c:colors[Math.random()*colors.length|0]}));
    const t0 = performance.now();
    (function frame(t) {
      ctx.clearRect(0,0,cv.width,cv.height);
      ps.forEach(p => { p.x+=p.vx; p.y+=p.vy; p.r+=p.vr;
        ctx.save(); ctx.translate(p.x,p.y); ctx.rotate(p.r); ctx.fillStyle=p.c;
        ctx.fillRect(-p.w/2,-p.h/2,p.w,p.h); ctx.restore(); });
      if (t - t0 < 3200) requestAnimationFrame(frame); else ctx.clearRect(0,0,cv.width,cv.height);
    })(t0);
  }
  function banner(msg) {
    document.querySelector('.px-toast')?.remove();
    const el = document.createElement('div'); el.className='px-toast'; el.textContent=msg;
    document.body.appendChild(el); setTimeout(()=>el.remove(), 4200);
  }
  window.PPLX = { confetti, play, banner };

  /* ---------- الدوك: ثيم/صوت/إشعارات/تحدي/خريطة ---------- */
  const dock = document.createElement('div'); dock.className='px-dock';
  dock.innerHTML = `
    <button id="px-theme" title="ليلي / نهاري"></button>
    <button id="px-sound" title="الصوت"></button>
    <button id="px-bell" title="إشعارات الماتشات">🔔<span class="px-badge" id="px-badge"></span></button>
    <button id="px-daily-btn" title="التحدي اليومي">🎯</button>
    <button id="px-map-btn" title="خريطة الأماكن">🗺️</button>`;
  document.body.appendChild(dock);
  const themeBtn = dock.querySelector('#px-theme'), soundBtn = dock.querySelector('#px-sound');
  const paintDock = () => {
    themeBtn.textContent = document.documentElement.dataset.theme === 'light' ? '🌙' : '☀️';
    soundBtn.textContent = soundOn() ? '🔊' : '🔇';
  };
  themeBtn.onclick = () => {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    localStorage.setItem('ppl-theme', next);
    document.documentElement.dataset.theme = next;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', next==='dark' ? '#140F1E' : '#E7E4DD');
    paintDock(); play('click');
    banner(next==='dark' ? '🌙 الوضع الليلي' : '☀️ الوضع النهاري');
  };
  soundBtn.onclick = () => {
    localStorage.setItem('ppl-sound', soundOn() ? 'off' : 'on'); paintDock();
    if (soundOn()) play('pack');
    banner(soundOn() ? '🔊 الصوت شغال' : '🔇 الصوت مقفول');
  };
  paintDock();
  new MutationObserver(paintDock).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});

  function panel(html) {
    document.querySelector('.px-panel')?.remove();
    const p = document.createElement('div'); p.className='px-panel';
    p.innerHTML = `<div class="px-card"><button class="px-x" aria-label="اقفل">✕</button>${html}</div>`;
    p.onclick = e => { if (e.target===p || e.target.closest('.px-x')) p.remove(); };
    document.body.appendChild(p); return p;
  }

  /* ---------- خريطة الأماكن ---------- */
  const POS = {cairo:[56,40],rome:[50,30],paris:[46,25],london:[44,19],dubai:[61,38],tokyo:[85,34],
               sydney:[89,76],rio:[27,70],newyork:[19,33],vegas:[11,37],alex:[54,36]};
  const SLUGS = {'Cairo Kasbah':'cairo','Rome Colosseum':'rome','Dubai Marina':'dubai','London Palace':'london',
    'Tokyo Temple':'tokyo','Las Vegas Strip':'vegas','Sydney Harbour':'sydney','Rio Carnaval':'rio',
    'New York Plaza':'newyork','Paris Palais':'paris'};
  async function openMap() {
    const p = panel('<h3>🗺️ خريطة الأماكن</h3><p>بنحمّل الأماكن…</p>');
    try {
      const d = await (await fetch('/api/venues')).json();
      if (!d.venues) throw 0;
      const pins = d.venues.map(v => {
        const slug = v.slug || SLUGS[v.name] || 'cairo', [x,y] = POS[slug] || [50,50];
        return `<button class="px-pin ${v.unlocked?'':'locked'}" data-v="${v.id}" style="left:${x}%;top:${y}%"
          title="${esc(v.name)}">${v.unlocked?'📍':'🔒'}<small>${esc(v.name)}</small></button>`;
      }).join('');
      p.querySelector('.px-card').innerHTML = `<button class="px-x">✕</button><h3>🗺️ خريطة الأماكن</h3>
        <p>دوس على أي مكان في الخريطة عشان تشوف تفاصيله وتلعب فيه.</p>
        <div class="px-map">${pins}</div><div id="px-venue-info"></div>`;
      const show = v => {
        const slug = v.slug || SLUGS[v.name] || 'cairo';
        p.querySelector('#px-venue-info').innerHTML = `<div class="px-venue">
          <img src="/img/art/emblem-${slug}.png" alt="" onerror="this.remove()">
          <div><b>${esc(v.name)}</b><br>
          <small>${v.unlocked ? 'مفتوح ✅' : 'مقفول 🔒 — بيفتح عند '+(v.unlock_points||0)+' نقطة'} ·
          فوزاتك ${v.progress||0}/${v.target||20} · الدخول ${v.entry_fee||0} كوين · الجايزة ${v.prize||0} كوين</small><br>
          ${v.unlocked ? `<a class="px-btn" href="#/venue/${v.id}">العب هنا ⚽</a>` : ''}</div></div>`;
        play('click');
      };
      p.querySelectorAll('.px-pin').forEach(b => b.onclick = () => show(d.venues.find(v=>v.id==b.dataset.v)));
      const feat = d.venues.find(v=>v.id===d.featured_id) || d.venues[0]; if (feat) show(feat);
    } catch(e) { p.querySelector('.px-card').innerHTML =
      '<button class="px-x">✕</button><h3>🗺️ خريطة الأماكن</h3><p>سجّل دخول الأول عشان تشوف الخريطة.</p>'; }
  }
  dock.querySelector('#px-map-btn').onclick = openMap;

  /* ---------- التحدي اليومي ---------- */
  const QUIZ = [
    ['إيه ناتج الكود ده؟','print(2 + 3 * 2)',['10','8','12'],1],
    ['إيه ناتج الكود ده؟','x = "Py"\nprint(x * 3)',['PyPyPy','Py3','خطأ'],0],
    ['إيه ناتج الكود ده؟','print(len([1, 2, 3]))',['2','3','6'],1],
    ['إيه ناتج الكود ده؟','print(10 // 3)',['3.33','3','1'],1],
    ['إيه ناتج الكود ده؟','for i in range(3):\n    print(i)',['1 2 3','0 1 2','0 1 2 3'],1],
    ['إيه نوع القيمة دي؟','type(3.5)',['int','str','float'],2],
    ['إيه ناتج الكود ده؟','print("a" + "b")',['ab','a b','خطأ'],0],
    ['إيه ناتج الكود ده؟','x = 5\nx += 2\nprint(x)',['5','7','52'],1],
    ['إيه ناتج الكود ده؟','print(2 ** 3)',['6','8','9'],1],
    ['إيه ناتج الكود ده؟','print([1,2,3][-1])',['1','3','خطأ'],1],
    ['إيه ناتج الكود ده؟','print(7 % 2)',['3','1','3.5'],1],
    ['إيه ناتج الكود ده؟','print(bool(0))',['True','False','0'],1],
    ['إيه ناتج الكود ده؟','s = "python"\nprint(s[0])',['p','y','python'],0],
    ['إيه ناتج الكود ده؟','print(max(4, 9, 2))',['4','2','9'],2],
  ];
  const todayKey = () => new Date().toISOString().slice(0,10);
  function dailyHTML() {
    const day = Math.floor(Date.now()/86400000), q = QUIZ[day % QUIZ.length];
    const done = localStorage.getItem('ppl-daily-done') === todayKey();
    const streak = Number(localStorage.getItem('ppl-daily-streak')||0);
    return `<div class="px-daily" id="px-daily">
      <b>🎯 التحدي اليومي</b> <span>· سلسلة ${streak} يوم 🔥</span>
      <p style="margin:8px 0 0">${q[0]}</p><code>${esc(q[1])}</code>
      ${done ? '<b>خلصت تحدي النهاردة ✅ تعالى بكرة لتحدي جديد</b>'
             : `<div class="px-opts">${q[2].map((o,i)=>`<button data-a="${i}">${esc(o)}</button>`).join('')}</div>`}
    </div>`;
  }
  function wireDaily(root) {
    const day = Math.floor(Date.now()/86400000), q = QUIZ[day % QUIZ.length];
    root.querySelectorAll('#px-daily [data-a]').forEach(b => b.onclick = () => {
      if (Number(b.dataset.a) === q[3]) {
        b.classList.add('right'); play('levelup'); confetti(90);
        const y = new Date(Date.now()-86400000).toISOString().slice(0,10);
        const streak = localStorage.getItem('ppl-daily-last') === y
          ? Number(localStorage.getItem('ppl-daily-streak')||0)+1 : 1;
        localStorage.setItem('ppl-daily-streak', streak);
        localStorage.setItem('ppl-daily-last', todayKey());
        localStorage.setItem('ppl-daily-done', todayKey());
        banner('🎉 صح! خلصت التحدي اليومي');
        setTimeout(()=>{ const el=document.getElementById('px-daily'); if(el) el.outerHTML=dailyHTML(); }, 900);
      } else { b.classList.add('wrong'); b.disabled=true; play('click'); banner('قربت! جرّب تاني 💪'); }
    });
  }
  dock.querySelector('#px-daily-btn').onclick = () => { const p=panel(dailyHTML()); wireDaily(p); };

  /* ---------- إشعارات الماتشات ---------- */
  let lastNotifId = Number(localStorage.getItem('ppl-notif-seen')||0), firstPoll = true;
  async function pollNotifs() {
    try {
      const d = await (await fetch('/api/notifications')).json();
      if (!d.notifications) return;
      const unread = d.notifications.filter(n=>!n.is_read).length;
      const badge = document.getElementById('px-badge');
      badge.textContent = unread; badge.classList.toggle('on', unread>0);
      const fresh = d.notifications.filter(n=>n.id>lastNotifId);
      if (fresh.length) {
        lastNotifId = Math.max(...fresh.map(n=>n.id));
        localStorage.setItem('ppl-notif-seen', lastNotifId);
        if (!firstPoll) fresh.filter(n=>n.type==='match'||/ماتش|خصم/.test(n.title||'')).forEach(n=>{
          play('notify'); banner('⚽ ' + n.title);
          if ('Notification' in window && Notification.permission==='granted')
            new Notification('كودي CODI 🤖', {body:n.title + (n.body?' — '+n.body:''), icon:'/img/logos/codi-mark-v26.png'});
        });
      }
      firstPoll = false;
    } catch(e) {}
  }
  dock.querySelector('#px-bell').onclick = async () => {
    if ('Notification' in window && Notification.permission==='default') {
      const perm = await Notification.requestPermission();
      banner(perm==='granted' ? '🔔 إشعارات الماتشات شغالة' : 'الإشعارات هتظهر جوه الموقع بس');
    }
    location.hash = '#/notifications';
  };
  pollNotifs(); setInterval(pollNotifs, 30000);

  /* ---------- رفع المستوى ---------- */
  async function checkLevel() {
    try {
      const d = await (await fetch('/api/me')).json(); if (!d.user) return;
      const key = 'ppl-rank-' + d.user.id, prev = localStorage.getItem(key), now = d.user.rank?.label;
      if (prev && now && prev !== now) {
        play('levelup'); confetti(180); banner('⬆️ مستواك بقى ' + now + ' 🎉');
      }
      if (now) localStorage.setItem(key, now);
    } catch(e) {}
  }
  checkLevel(); setInterval(checkLevel, 45000);

  /* ---------- ترتيب مباشر أثناء الماتش + حقن التحدي/الخريطة ---------- */
  let liveTimer = null;
  async function paintLive(box) {
    const my = Number(document.getElementById('my-score')?.textContent||0);
    const opp = Number(document.getElementById('opp-score')?.textContent||0);
    const tot = Math.max(1, my+opp), lead = my>opp ? 'أنت متقدم 🔥' : my<opp ? 'الخصم متقدم — عوّضها 💪' : 'تعادل ⚖️';
    let table = box.dataset.table || '';
    if (!box.dataset.loaded || Date.now()-Number(box.dataset.at||0) > 15000) {
      try {
        const d = await (await fetch('/api/leaderboard')).json();
        if (d.rows) {
          const top = d.rows.slice(0,5), me = d.me;
          const rows = top.map(r=>`<tr class="${r.isMe?'me':''}"><td>${r.position}</td><td>${esc(r.full_name)}</td><td>${r.points} نقطة</td></tr>`).join('');
          const mine = me && !top.some(r=>r.isMe)
            ? `<tr class="me"><td>${me.position}</td><td>${esc(me.full_name)} (أنت)</td><td>${me.points} نقطة</td></tr>` : '';
          table = `<table>${rows}${mine}</table>`; box.dataset.table = table;
          box.dataset.loaded = 1; box.dataset.at = Date.now();
        }
      } catch(e) {}
    }
    box.innerHTML = `<div class="px-row"><span>📊 الترتيب المباشر</span><span>${lead}</span>
      <span dir="ltr">${my} — ${opp}</span></div>
      <div class="px-bar"><i style="width:${my/tot*100}%"></i><b style="width:${opp/tot*100}%"></b></div>${table}`;
  }
  function scan() {
    /* تحدي يومي في الرئيسية */
    if (location.hash.startsWith('#/home') && !document.getElementById('px-daily')) {
      const anchor = document.querySelector('.home-head')?.parentElement;
      if (anchor) { anchor.insertAdjacentHTML('beforeend',''); 
        const playBtn = anchor.querySelector('a[href="#/venues"]');
        if (playBtn) { playBtn.insertAdjacentHTML('afterend', dailyHTML()); wireDaily(document); } }
    }
    /* خريطة في صفحة الأماكن */
    if (location.hash.startsWith('#/venues') && !document.getElementById('px-map-inline')) {
      const list = document.querySelector('.vlist');
      if (list) {
        const b = document.createElement('button'); b.id='px-map-inline'; b.className='px-btn';
        b.textContent='🗺️ شوف خريطة الأماكن'; b.onclick=openMap;
        list.parentElement.insertBefore(b, list);
      }
    }
    /* ترتيب مباشر في الماتش */
    const hud = document.querySelector('.match .bp-hud');
    if (hud && !document.getElementById('px-live')) {
      const box = document.createElement('div'); box.id='px-live'; box.className='px-live';
      hud.insertAdjacentElement('afterend', box); paintLive(box);
      clearInterval(liveTimer);
      liveTimer = setInterval(()=>{ const b=document.getElementById('px-live');
        if (!b) return clearInterval(liveTimer); paintLive(b); }, 3000);
    }
  }
  new MutationObserver(()=>scan()).observe(document.getElementById('app')||document.body,{childList:true,subtree:true});
  addEventListener('hashchange', ()=>setTimeout(scan,350));
  setTimeout(scan, 600);
})();
