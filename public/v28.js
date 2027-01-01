/* v28: أكاديمية كودي — فيديو/امتحانات/تحدي جماعي/تقرير أداء/أدوات أدمن */
(() => {
  'use strict';
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const api = async (url, body, method) => {
    const r = await fetch(url, body || method ? {
      method: method || 'POST', headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
    } : {});
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || 'حصلت مشكلة، جرّب تاني');
    return d;
  };
  const toast = m => window.PPLX ? PPLX.banner(m) : alert(m);
  const celebrate = () => { if (window.PPLX) { PPLX.confetti(140); PPLX.play('levelup'); } };
  const dock = document.querySelector('.px-dock');
  if (!dock) return;

  const reportedErrors = new Set();
  function reportClientError(message, stack) {
    const key = String(message || '').slice(0, 200);
    if (!key || reportedErrors.has(key)) return;
    reportedErrors.add(key);
    fetch('/api/v28/client-error', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: key, stack: String(stack || '').slice(0, 2000), path: location.hash || location.pathname }) }).catch(() => {});
  }
  window.addEventListener('error', e => reportClientError(e.message, e.error && e.error.stack));
  window.addEventListener('unhandledrejection', e => reportClientError(e.reason && e.reason.message || e.reason, e.reason && e.reason.stack));

  const btn = document.createElement('button');
  btn.className = 'px-wide'; btn.textContent = '🚀 أكاديمية كودي';
  btn.title = 'دروس فيديو وامتحانات وتحدي جماعي وتقرير أداء';
  btn.setAttribute('aria-label', 'افتح أكاديمية كودي');
  dock.prepend(btn);

  function panel(html) {
    document.querySelector('.px-panel')?.remove();
    const p = document.createElement('div');
    p.className = 'px-panel'; p.setAttribute('role', 'dialog'); p.setAttribute('aria-modal', 'true');
    p.innerHTML = `<div class="px-card v28-card"><button class="px-x" aria-label="اقفل">✕</button>${html}</div>`;
    p.onclick = e => { if (e.target === p || e.target.closest('.px-x')) p.remove(); };
    document.addEventListener('keydown', function escKey(e) {
      if (e.key === 'Escape') { p.remove(); document.removeEventListener('keydown', escKey); }
    });
    document.body.appendChild(p); p.querySelector('.px-x').focus();
    return p;
  }
  const pct = v => v === null || v === undefined ? '—' : `${v}%`;
  const bar = v => `<div class="v23-bar"><i style="width:${Math.max(0, Math.min(100, Number(v) || 0))}%"></i></div>`;
  async function download(url, filename) {
    const r = await fetch(url);
    if (!r.ok) {
      const d = await r.json().catch(() => ({}));
      throw new Error(d.error || 'التنزيل فشل');
    }
    const blob = await r.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  async function openHub() {
    const p = panel('<h3>🚀 أكاديمية كودي</h3><p>بنحمّل الدروس والامتحانات وتقريرك…</p>');
    let d;
    try { d = await api('/api/v28/hub'); }
    catch (e) {
      p.querySelector('.px-card').innerHTML = '<button class="px-x" aria-label="اقفل">✕</button><h3>🚀 أكاديمية كودي</h3><p>سجّل دخول الأول عشان تشوف الدروس والامتحانات وتقرير الأداء.</p>';
      return;
    }
    const card = p.querySelector('.px-card');
    const r = d.report;
    const categories = d.bank.categories.map(c => c.category);
    card.innerHTML = `<button class="px-x" aria-label="اقفل">✕</button>
      <h3>🚀 أكاديمية كودي يا ${esc(d.user.avatar)} ${esc(d.user.name)}</h3>
      <p>نقاطك <b>${d.user.points}</b> · كوينز <b>${d.user.coins}</b> · بنك الأسئلة <b>${d.bank.total}</b> سؤال</p>
      <div class="v28-tabs" role="tablist" aria-label="أقسام الأكاديمية">
        <button data-tab="videos" class="active">🎬 فيديو</button>
        <button data-tab="exams">📝 امتحانات</button>
        <button data-tab="groups">👥 تحدي جماعي</button>
        <button data-tab="report">📊 تقريري</button>
        ${d.admin ? '<button data-tab="admin">🛠️ الأدمن</button>' : ''}
      </div>

      <section data-pane="videos">
        <h4 class="v23-sec">🎬 دروس الفيديو</h4>
        <p class="v23-small">أغلب الدروس بايثون، وAI درسين بس في الآخر. خلّص الفيديو وخد +5 نقاط و+20 كوين مرة واحدة لكل درس.</p>
        <div class="v28-videos">${d.videos.map(v => `
          <article class="v28-video">
            <div class="v28-video-head"><b>${v.session_no ? `الحصة ${v.session_no}: ` : ''}${esc(v.title.replace(/^فيديو\s*/, ''))}</b>
              <span>${v.watched ? '✅ خلصته' : `${v.progress_pct || 0}%`}</span></div>
            <p class="v23-small">${esc(v.description || '')} · حوالي ${v.duration_min || 10} دقايق</p>
            ${v.kind === 'embed' ? `<div class="v28-frame"><iframe src="${esc(v.embedUrl)}" title="${esc(v.title)}" loading="lazy" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`
              : v.kind === 'file' ? `<video class="v28-player" controls preload="metadata" src="${esc(v.embedUrl)}"></video>`
              : v.kind === 'link' ? `<a class="px-btn" href="${esc(v.video_url)}" target="_blank" rel="noopener noreferrer">افتح الفيديو 🎬</a>`
              : '<div class="v28-empty">🎬 رابط الفيديو لسه ما اتحطش — المدرّس يقدر يضيفه من تبويب الأدمن.</div>'}
            ${bar(v.progress_pct || 0)}
            <div class="v23-row">
              <button class="px-btn" data-video-progress="${v.id}" data-progress="50">شفت نصه</button>
              <button class="px-btn" data-video-progress="${v.id}" data-progress="100" ${v.watched ? 'disabled' : ''}>${v.watched ? 'خلصته ✅' : 'خلصت الفيديو ✅'}</button>
            </div>
          </article>`).join('') || '<p class="v23-small">مفيش دروس فيديو لسه.</p>'}</div>
      </section>

      <section data-pane="exams" hidden>
        <h4 class="v23-sec">📝 امتحانات بمؤقت وشهادات</h4>
        <p class="v23-small">بنك الأسئلة فيه <b>${d.bank.total}</b> سؤال في ${categories.length} تصنيف. النجاح من 50%، والشهادة من 70%.</p>
        <div class="v23-row">
          <select class="v23-input" id="v28-exam-mode" aria-label="نوع الامتحان">
            ${d.examModes.map(m => `<option value="${m.code}">${esc(m.title)} — ${m.questions} أسئلة / ${m.minutes} دقايق</option>`).join('')}
          </select>
          <select class="v23-input" id="v28-exam-category" aria-label="تصنيف الأسئلة">
            <option value="">كل التصنيفات</option>
            ${d.bank.categories.map(c => `<option value="${esc(c.category)}">${esc(c.category)} (${c.total})</option>`).join('')}
          </select>
          <button class="px-btn" id="v28-exam-start">${d.activeExam ? 'كمّل الامتحان اللي بدأته' : 'ابدأ الامتحان'}</button>
        </div>
        <div id="v28-exam-area"></div>
        <h4 class="v23-sec">🏅 آخر امتحاناتي وشهاداتي</h4>
        ${d.examHistory.length ? `<table class="v23-table"><tbody>${d.examHistory.map(e => `<tr>
          <td><b>${esc(e.title)}</b><br><small>${esc(String(e.submittedAt || e.startedAt || '').slice(0, 10))}</small></td>
          <td>${e.status === 'submitted' ? `${e.score}/${e.total} · <b>${e.percent}%</b>` : esc(e.status)}</td>
          <td>${e.certificateCode ? `<button class="px-btn" data-cert="${esc(e.certificateCode)}">الشهادة 🎓</button>` : ''}</td>
        </tr>`).join('')}</tbody></table>` : '<p class="v23-small">لسه ما عملتش امتحان.</p>'}
        <div id="v28-cert-area"></div>
      </section>

      <section data-pane="groups" hidden>
        <h4 class="v23-sec">👥 تحدي برمجة جماعي</h4>
        <p class="v23-small">اعمل تحدي 10 أسئلة وابعت الكود لصحابك (لحد 30 طالب). اللي عمل التحدي ينهيه، وأول 3 ياخدوا كوينز ونقاط.</p>
        <div class="v23-row">
          <input class="v23-input" id="v28-group-title" placeholder="اسم التحدي" maxlength="100" aria-label="اسم التحدي الجماعي">
          <select class="v23-input" id="v28-group-category" aria-label="تصنيف التحدي">
            <option value="">كل التصنيفات</option>
            ${categories.map(c => `<option value="${esc(c)}">${esc(c)}</option>`).join('')}
          </select>
          <button class="px-btn" id="v28-group-create">اعمل تحدي</button>
        </div>
        <div class="v23-row">
          <input class="v23-input" id="v28-group-code" placeholder="كود تحدي صاحبك" aria-label="كود التحدي الجماعي">
          <button class="px-btn" id="v28-group-join">ادخل التحدي</button>
        </div>
        <div id="v28-group-area">
          ${d.groups.length ? d.groups.map(g => `<div class="v23-item" style="text-align:start;margin:8px 0">
            <b>${esc(g.title)}</b> · كود <b dir="ltr">${esc(g.code)}</b> · ${g.status === 'finished' ? 'خلص 🏁' : 'شغال 🔥'}
            <br><small>${g.participants.length} طالب · ${g.participants.filter(x => x.submitted_at).length} سلموا</small>
            <button class="px-btn" data-open-group="${esc(g.code)}">افتح</button>
          </div>`).join('') : '<p class="v23-small">مفيش تحديات جماعية لسه، اعمل أول تحدي.</p>'}
        </div>
      </section>

      <section data-pane="report" hidden>
        <h4 class="v23-sec">📊 تقرير أدائي</h4>
        <div class="v28-stats">
          <div><span>⭐</span><b>${r.points}</b><small>نقطة</small></div>
          <div><span>🔥</span><b>${r.streak}</b><small>يوم سلسلة</small></div>
          <div><span>✅</span><b>${pct(r.attendance.percent)}</b><small>حضور</small></div>
          <div><span>📚</span><b>${r.homework.done}/${r.homework.total}</b><small>واجبات</small></div>
          <div><span>🎬</span><b>${r.videos.done}/${r.videos.total}</b><small>فيديوهات</small></div>
          <div><span>📝</span><b>${pct(r.exams.attempts ? r.exams.avgPercent : null)}</b><small>متوسط امتحانات</small></div>
          <div><span>🏆</span><b>${r.matches.wins}/${r.matches.played}</b><small>فوز ماتشات</small></div>
          <div><span>🏅</span><b>${r.badges}</b><small>شارات</small></div>
        </div>
        <h4 class="v23-sec">نقاطي آخر 8 أسابيع</h4>
        <div class="v28-trend">${r.trend.map(t => `<div><span style="height:${Math.max(6, Math.min(100, t.points))}%"></span><b>${t.points}</b><small>${esc(t.label)}</small></div>`).join('')}</div>
        <h4 class="v23-sec">قوتي حسب التصنيف</h4>
        ${r.categories.length ? r.categories.map(c => `<div class="v28-cat"><span>${esc(c.category)} <small>(${c.correct}/${c.total})</small></span><b>${c.percent}%</b>${bar(c.percent)}</div>`).join('')
          : '<p class="v23-small">اعمل امتحان عشان نشوف قوتك في كل تصنيف.</p>'}
        <h4 class="v23-sec">💡 أعمل إيه بعد كده؟</h4>
        <ul class="v28-tips">${r.recommendations.map(x => `<li>${esc(x)}</li>`).join('')}</ul>
        <button class="px-btn" id="v28-print-report">اطبع / احفظ التقرير 🖨️</button>
      </section>

      ${d.admin ? `<section data-pane="admin" hidden>
        <h4 class="v23-sec">🛠️ إدارة أكاديمية كودي</h4>
        <p class="v23-small">طلاب نشطين ${d.admin.counts.students} · أسئلة ${d.admin.counts.questions} · فيديوهات ${d.admin.counts.videos} · امتحانات ${d.admin.counts.exams} · أخطاء آخر 24 ساعة ${d.admin.counts.errors24h}</p>
        <h4 class="v23-sec">🎬 روابط دروس الفيديو</h4>
        <div class="v23-row">
          <select class="v23-input" id="v28-admin-video-select" aria-label="اختار درس فيديو">
            <option value="">درس جديد</option>
            ${d.admin.videos.map(v => `<option value="${v.id}">${v.is_active ? '' : '(موقوف) '}${esc(v.title)}</option>`).join('')}
          </select>
          <select class="v23-input" id="v28-admin-video-session" aria-label="الحصة المرتبطة">
            <option value="">من غير حصة</option>
            ${d.admin.sessions.map(s => `<option value="${s.id}">الحصة ${s.session_no}: ${esc(s.title)}</option>`).join('')}
          </select>
        </div>
        <input class="v23-input v28-full" id="v28-admin-video-title" placeholder="عنوان الدرس" maxlength="160" aria-label="عنوان درس الفيديو">
        <input class="v23-input v28-full" id="v28-admin-video-url" placeholder="رابط YouTube أو Vimeo أو MP4/WebM" aria-label="رابط الفيديو" dir="ltr">
        <textarea class="v23-code v28-desc" id="v28-admin-video-desc" placeholder="وصف قصير للدرس" aria-label="وصف درس الفيديو"></textarea>
        <div class="v23-row">
          <label>الدقايق <input class="v23-input v28-num" id="v28-admin-video-duration" type="number" min="1" max="240" value="15"></label>
          <label>الترتيب <input class="v23-input v28-num" id="v28-admin-video-sort" type="number" value="999"></label>
          <button class="px-btn" id="v28-admin-video-save">احفظ الدرس</button>
          <button class="px-btn" id="v28-admin-video-delete">أوقف الدرس</button>
        </div>
        <h4 class="v23-sec">⬇️ تصدير ونسخ احتياطي</h4>
        <p class="v23-small">تصدير JSON/CSV من غير كلمات سر أو جلسات. النسخة الاحتياطية الكاملة SQLite للسوبر أدمن بس وبتتسجل في السجل.</p>
        <div class="v23-row">
          <button class="px-btn" id="v28-export-json">تصدير JSON</button>
          <button class="px-btn" id="v28-export-csv">تقرير الطلاب CSV</button>
          ${d.admin.role === 'super_admin' ? '<button class="px-btn" id="v28-backup">نسخة احتياطية كاملة 💾</button>' : ''}
          <button class="px-btn" id="v28-health">فحص صحة الموقع</button>
        </div>
        <div class="v23-out" id="v28-admin-out" aria-live="polite">حالة الموقع والأخطاء هتظهر هنا</div>
        <h4 class="v23-sec">🚨 آخر الأخطاء</h4>
        ${d.admin.errors.length ? `<table class="v23-table"><tbody>${d.admin.errors.map(e => `<tr>
          <td>${esc(String(e.created_at || '').slice(0, 16))}</td><td><b>${esc(e.level)}</b> ${esc(e.message)}<br><small>${esc(e.path || '')} ${e.user_name ? '· ' + esc(e.user_name) : ''}</small></td>
        </tr>`).join('')}</tbody></table>` : '<p class="v23-small">مفيش أخطاء مسجلة ✅</p>'}
      </section>` : ''}
    `;

    card.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
      card.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('active', x === b));
      card.querySelectorAll('[data-pane]').forEach(x => { x.hidden = x.dataset.pane !== b.dataset.tab; });
    });
    card.querySelectorAll('[data-video-progress]').forEach(b => b.onclick = async () => {
      try {
        const out = await api(`/api/v28/videos/${b.dataset.videoProgress}/progress`, { progress: Number(b.dataset.progress) });
        toast(out.reward ? `🎬 خلصت الدرس +${out.reward} نقاط و+20 كوين` : `تقدمك بقى ${out.progress}%`);
        if (out.reward) celebrate();
        openHub();
      } catch (e) { toast(e.message); }
    });

    const examArea = card.querySelector('#v28-exam-area');
    function showExam(exam) {
      let left = exam.secondsLeft;
      const answers = new Array(exam.questions.length).fill(-1);
      examArea.innerHTML = `<div class="v28-exam-head"><b>${esc(exam.title)}</b><span>⏱️ <b id="v28-exam-timer">${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}</b></span></div>
        ${exam.questions.map((q, qi) => `<div class="v23-item" style="text-align:start;margin:8px 0">
          <b>${qi + 1}. ${esc(q.text)}</b><br><small>${esc(q.category)} · ${esc(q.difficulty)}</small>
          <div class="px-opts" style="margin-top:8px">${q.options.map((o, oi) =>
            `<button data-eq="${qi}" data-eo="${oi}">${esc(o)}</button>`).join('')}</div></div>`).join('')}
        <button class="px-btn" id="v28-exam-submit">سلّم الامتحان 📝</button><div id="v28-exam-result"></div>`;
      const timerEl = examArea.querySelector('#v28-exam-timer');
      const timer = setInterval(() => {
        if (!document.body.contains(timerEl)) return clearInterval(timer);
        left = Math.max(0, left - 1);
        timerEl.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
        if (left === 0) { clearInterval(timer); toast('⏱️ وقت الامتحان خلص، سلّم دلوقتي'); }
      }, 1000);
      examArea.querySelectorAll('[data-eq]').forEach(b => b.onclick = () => {
        answers[Number(b.dataset.eq)] = Number(b.dataset.eo);
        b.parentElement.querySelectorAll('button').forEach(x => x.classList.remove('right'));
        b.classList.add('right');
      });
      examArea.querySelector('#v28-exam-submit').onclick = async () => {
        if (answers.includes(-1) && !confirm('في أسئلة لسه ما جاوبتهاش، تسلّم كده؟')) return;
        clearInterval(timer);
        try {
          const out = await api(`/api/v28/exams/${exam.id}/submit`, { answers });
          examArea.querySelector('#v28-exam-result').innerHTML = `
            <div class="v28-result"><b>نتيجتك ${out.exam.score}/${out.exam.total} (${out.exam.percent}%)</b>
            <br><small>+${out.exam.pointsAwarded} نقاط · +${out.exam.coinsAwarded} كوين</small></div>
            ${out.certificate ? certHTML(out.certificate) : '<p class="v23-small">الشهادة من 70%، جرّب تاني وهتوصلها 💪</p>'}
            <h4 class="v23-sec">شرح الإجابات</h4>
            ${out.details.map(x => `<div class="v23-item" style="text-align:start;margin:8px 0">
              <b>${x.correct ? '✅' : '❌'} ${esc(x.question)}</b><br>
              <small>إجابتك: ${esc(x.yourAnswer ?? 'ما جاوبتش')} · الصح: ${esc(x.correctAnswer)}<br>${esc(x.explanation)}</small></div>`).join('')}`;
          if (out.exam.percent >= 70) celebrate();
          bindCertButtons(examArea);
        } catch (e) { toast(e.message); }
      };
      examArea.scrollIntoView({ behavior: 'smooth' });
    }
    function certHTML(c) {
      return `<div class="v23-cert v28-cert"><div style="font-size:44px">🎓</div><h2>شهادة كودي</h2>
        <p>تشهد منصة <b>كودي | CODI</b> إن</p><h3>${esc(c.name)}</h3>
        <p>نجح في <b>${esc(c.title)}</b> بنسبة <b>${c.percent}%</b></p>
        <p><small>رقم الشهادة: <b dir="ltr">${esc(c.code)}</b> · ${esc(String(c.issued_at || '').slice(0, 10))}</small></p>
        <button class="px-btn" onclick="window.print()">اطبع الشهادة 🖨️</button></div>`;
    }
    function bindCertButtons(scope) {
      scope.querySelectorAll('[data-cert]').forEach(b => b.onclick = async () => {
        try {
          const out = await api('/api/v28/certificates/' + encodeURIComponent(b.dataset.cert));
          card.querySelector('#v28-cert-area').innerHTML = certHTML(out.certificate);
          card.querySelector('#v28-cert-area').scrollIntoView({ behavior: 'smooth' });
        } catch (e) { toast(e.message); }
      });
    }
    bindCertButtons(card);
    card.querySelector('#v28-exam-start').onclick = async () => {
      try {
        const out = await api('/api/v28/exams/start', {
          mode: card.querySelector('#v28-exam-mode').value,
          category: card.querySelector('#v28-exam-category').value || null,
        });
        showExam(out.exam);
      } catch (e) { toast(e.message); }
    };
    if (d.activeExam) showExam(d.activeExam);

    const groupArea = card.querySelector('#v28-group-area');
    function showGroup(g) {
      const started = Date.now();
      const answers = new Array(g.questions.length).fill(-1);
      groupArea.innerHTML = `<div class="v28-group">
        <b>${esc(g.title)}</b> · كود <b dir="ltr">${esc(g.code)}</b> · ${g.status === 'finished' ? 'خلص 🏁' : 'شغال 🔥'}
        <table class="v23-table"><tbody>${g.participants.map(x => `<tr class="${x.isMe ? 'v24-me' : ''}">
          <td>${x.position <= 3 && g.status === 'finished' ? ['🥇','🥈','🥉'][x.position - 1] : x.position}</td>
          <td>${esc(x.avatar || '🙂')} ${esc(x.name)}${x.isMe ? ' (أنت)' : ''}</td>
          <td>${x.submitted_at ? `${x.score}/${g.questionCount} · ${Math.round((x.time_ms || 0) / 1000)} ثانية` : 'لسه بيجاوب…'}</td></tr>`).join('')}</tbody></table>
        ${g.questions.length ? `${g.questions.map((q, qi) => `<div class="v23-item" style="text-align:start;margin:8px 0">
          <b>${qi + 1}. ${esc(q.text)}</b><div class="px-opts" style="margin-top:8px">${q.options.map((o, oi) =>
            `<button data-gq="${qi}" data-go="${oi}">${esc(o)}</button>`).join('')}</div></div>`).join('')}
          <button class="px-btn" id="v28-group-submit">سلّم إجاباتي 👥</button>` : ''}
        ${g.isCreator && g.status === 'open' ? '<button class="px-btn" id="v28-group-finish">انهي التحدي ووزّع الجوايز 🏁</button>' : ''}
        <button class="px-btn" id="v28-group-refresh">حدّث الترتيب</button>
        <div id="v28-group-result"></div></div>`;
      groupArea.querySelectorAll('[data-gq]').forEach(b => b.onclick = () => {
        answers[Number(b.dataset.gq)] = Number(b.dataset.go);
        b.parentElement.querySelectorAll('button').forEach(x => x.classList.remove('right'));
        b.classList.add('right');
      });
      groupArea.querySelector('#v28-group-submit')?.addEventListener('click', async () => {
        if (answers.includes(-1)) return toast('جاوب على كل الأسئلة الأول');
        try {
          const out = await api(`/api/v28/groups/${g.code}/answer`, { answers, timeMs: Date.now() - started });
          toast(`نتيجتك ${out.score}/${out.total}`);
          showGroup(out.group);
          groupArea.querySelector('#v28-group-result').innerHTML = out.details.filter(x => !x.correct).map(x =>
            `<div class="v23-item" style="text-align:start;margin:8px 0"><b>❌ ${esc(x.question)}</b><br><small>الصح: ${esc(x.correctAnswer)}<br>${esc(x.explanation)}</small></div>`).join('');
        } catch (e) { toast(e.message); }
      });
      groupArea.querySelector('#v28-group-finish')?.addEventListener('click', async () => {
        if (!confirm('تنهي التحدي وتوزّع جوايز أول 3؟')) return;
        try { const out = await api(`/api/v28/groups/${g.code}/finish`, {}); toast('🏁 التحدي خلص والجوايز اتوزعت'); celebrate(); showGroup(out.group); }
        catch (e) { toast(e.message); }
      });
      groupArea.querySelector('#v28-group-refresh').onclick = async () => {
        try { showGroup((await api('/api/v28/groups/' + g.code)).group); } catch (e) { toast(e.message); }
      };
      groupArea.scrollIntoView({ behavior: 'smooth' });
    }
    card.querySelectorAll('[data-open-group]').forEach(b => b.onclick = async () => {
      try { showGroup((await api('/api/v28/groups/' + b.dataset.openGroup)).group); } catch (e) { toast(e.message); }
    });
    card.querySelector('#v28-group-create').onclick = async () => {
      try {
        const out = await api('/api/v28/groups/create', {
          title: card.querySelector('#v28-group-title').value,
          category: card.querySelector('#v28-group-category').value || null,
        });
        toast(`👥 التحدي اتعمل، كوده ${out.group.code}`); showGroup(out.group);
      } catch (e) { toast(e.message); }
    };
    card.querySelector('#v28-group-join').onclick = async () => {
      try { showGroup((await api('/api/v28/groups/join', { code: card.querySelector('#v28-group-code').value })).group); }
      catch (e) { toast(e.message); }
    };
    card.querySelector('#v28-print-report').onclick = () => window.print();

    if (d.admin) {
      const select = card.querySelector('#v28-admin-video-select');
      const fillVideo = () => {
        const v = d.admin.videos.find(x => String(x.id) === select.value);
        card.querySelector('#v28-admin-video-session').value = v && v.session_id ? String(v.session_id) : '';
        card.querySelector('#v28-admin-video-title').value = v ? v.title : '';
        card.querySelector('#v28-admin-video-url').value = v ? (v.video_url || '') : '';
        card.querySelector('#v28-admin-video-desc').value = v ? (v.description || '') : '';
        card.querySelector('#v28-admin-video-duration').value = v ? (v.duration_min || 15) : 15;
        card.querySelector('#v28-admin-video-sort').value = v ? (v.sort_order || 999) : 999;
      };
      select.onchange = fillVideo;
      card.querySelector('#v28-admin-video-save').onclick = async () => {
        const body = {
          session_id: card.querySelector('#v28-admin-video-session').value || null,
          title: card.querySelector('#v28-admin-video-title').value,
          video_url: card.querySelector('#v28-admin-video-url').value,
          description: card.querySelector('#v28-admin-video-desc').value,
          duration_min: Number(card.querySelector('#v28-admin-video-duration').value),
          sort_order: Number(card.querySelector('#v28-admin-video-sort').value),
          is_active: true,
        };
        try {
          if (select.value) await api('/api/v28/admin/videos/' + select.value, body, 'PUT');
          else await api('/api/v28/admin/videos', body);
          toast('🎬 درس الفيديو اتحفظ'); openHub();
        } catch (e) { toast(e.message); }
      };
      card.querySelector('#v28-admin-video-delete').onclick = async () => {
        if (!select.value) return toast('اختار درس الأول');
        if (!confirm('توقف الدرس ده؟ الطلاب مش هيشوفوه.')) return;
        try { await api('/api/v28/admin/videos/' + select.value, null, 'DELETE'); toast('الدرس اتوقف'); openHub(); }
        catch (e) { toast(e.message); }
      };
      card.querySelector('#v28-export-json').onclick = async () => {
        try { await download('/api/v28/admin/export?format=json', 'codi-export.json'); toast('⬇️ التصدير نزل'); }
        catch (e) { toast(e.message); }
      };
      card.querySelector('#v28-export-csv').onclick = async () => {
        try { await download('/api/v28/admin/export?format=csv', 'codi-students-report.csv'); toast('⬇️ تقرير CSV نزل'); }
        catch (e) { toast(e.message); }
      };
      card.querySelector('#v28-backup')?.addEventListener('click', async () => {
        if (!confirm('تنزّل نسخة احتياطية كاملة من الداتابيز؟ خليها في مكان آمن.')) return;
        try { await download('/api/v28/admin/backup', 'codi-backup.db'); toast('💾 النسخة الاحتياطية نزلت'); }
        catch (e) { toast(e.message); }
      });
      card.querySelector('#v28-health').onclick = async () => {
        const outEl = card.querySelector('#v28-admin-out');
        try {
          const h = await api('/api/health');
          outEl.textContent = `✅ الموقع والداتابيز شغالين — إصدار ${h.version} — ${h.time}`;
        } catch (e) { outEl.textContent = '❌ ' + e.message; }
      };
    }
  }
  btn.onclick = openHub;
})();
