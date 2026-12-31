'use strict';
/* دوري البايثون — واجهة الطالب والأدمن (بدون أي مكتبة خارجية) */

const app = document.getElementById('app');
const tabbar = document.getElementById('tabbar');
const modalRoot = document.getElementById('modal-root');
const S = { user: null, matchTimer: null, pollTimer: null, pollBusy: false };

/* ================= أيقونات وعوالم ================= */
const ICONS = {
  home: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 11.4 12 4.2l8 7.2"/><path d="M6.6 10.6V19.8h10.8v-9.2"/></svg>',
  cards: '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3.2" y="6.4" width="11.4" height="13.4" rx="3"/><path d="M8.2 3.6h9.4A2.4 2.4 0 0 1 20 6v9.2"/></svg>',
  market: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.4 8.4h15.2l-1.3 9.6a2 2 0 0 1-2 1.7H7.7a2 2 0 0 1-2-1.7L4.4 8.4Z"/><path d="M9 8.4V6.6a3 3 0 0 1 6 0v1.8"/></svg>',
  play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 4.8 19 12 8 19.2Z"/></svg>',
  book: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 6A2.5 2.5 0 0 1 7 3.5h12.5v17H7A2.5 2.5 0 0 1 4.5 18Z"/><path d="M4.5 18h15"/></svg>',
  chart: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 19.4h16"/><path d="M7.4 19.4v-7.2"/><path d="M12 19.4V6"/><path d="M16.6 19.4v-5.4"/></svg>',
  user: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.4" r="3.6"/><path d="M5.2 19.8c1.2-3.5 3.7-5.3 6.8-5.3s5.6 1.8 6.8 5.3"/></svg>',
  trophy: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8.4 4h7.2v3.8a3.6 3.6 0 0 1-7.2 0Z"/><path d="M8.4 5.2H5.8v1.4a3.4 3.4 0 0 0 3.2 3.4"/><path d="M15.6 5.2h2.6v1.4a3.4 3.4 0 0 1-3.2 3.4"/><path d="M12 11.4v4.2"/><path d="M8.6 19.8h6.8"/></svg>',
  search: '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.4"/><path d="m15.8 15.8 4 4"/></svg>',
  bolt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13.4 3 6 13.4h4.6L10.2 21 18 10.4h-4.7Z"/></svg>'
};
const WORLDS = {
  study: {
    label: 'المحاضرات', icon: 'book',
    routes: ['study', 'sessions', 'session', 'assignment', 'points', 'profile', 'notifications', 'privacy', 'report', 'certificate'],
    tabs: [['#/study', 'المحاضرات', 'book'], ['#/sessions', 'الحصص', 'book'], ['#/points', 'درجاتي', 'chart'], ['#/profile', 'حسابي', 'user']]
  },
  game: {
    label: 'اللعبة', icon: 'play',
    routes: ['home', 'cards', 'market', 'venues', 'leaderboard', 'match', 'wallet', 'code'],
    tabs: [['#/home', 'الدوري', 'home'], ['#/cards', 'كروتي', 'cards'], ['#/market', 'السوق', 'market'], ['#/venues', 'الماتش', 'play']]
  }
};
function worldOf(name) {
  if (name === 'admin') return 'study';
  for (const k of Object.keys(WORLDS)) if (WORLDS[k].routes.includes(name)) return k;
  return 'game';
}

/* ================= مشاهد المدن (SVG بطبقات ضوء وهوا) ================= */
const SCENES = {
  cairo:  { sky: ['#2B1730', '#7E3B46', '#F2AC6A'], sun: '#FFCB84', sunX: 296, sunY: 214, sunR: 15,
            haze: '#E79A5E', far: '#3B2233', mid: '#251427', near: '#120A15', ground: '#1A1018',
            accent: '#FFB36B', water: true },
  alex:   { sky: ['#122740', '#2E6A8C', '#ABD8E8'], sun: '#EAF8FF', sunX: 96, sunY: 186, sunR: 17,
            haze: '#9FD2E4', far: '#26445C', mid: '#152C42', near: '#0A1826', ground: '#0C1A26',
            accent: '#8FE3FF', water: true },
  dubai:  { sky: ['#2A1636', '#8A3F60', '#F5B06B'], sun: '#FFD894', sunX: 264, sunY: 222, sunR: 14,
            haze: '#F0AE6E', far: '#4A2A46', mid: '#2C1832', near: '#150B1A', ground: '#1B1020',
            accent: '#FFD070', water: false },
  london: { sky: ['#1A2038', '#3D4C74', '#AAB6D6'], sun: '#E8EEFF', sunX: 122, sunY: 198, sunR: 13,
            haze: '#AAB6D6', far: '#2E3550', mid: '#1C2137', near: '#0D1020', ground: '#101422',
            accent: '#DCE3FF', water: true },
  tokyo:  { sky: ['#1E0E36', '#5E2878', '#D884BE'], sun: '#FFB6E6', sunX: 292, sunY: 204, sunR: 13,
            haze: '#D989C0', far: '#3D1E52', mid: '#241033', near: '#110718', ground: '#170A20',
            accent: '#FF9BE8', water: false },
  vegas:  { sky: ['#240C2A', '#8A2352', '#F0778E'], sun: '#FFA9B8', sunX: 88, sunY: 216, sunR: 13,
            haze: '#E0708C', far: '#4A1636', mid: '#2A0C24', near: '#13060F', ground: '#190812',
            accent: '#FF8FA8', water: false }
};

function sceneRnd(seed) {
  let s = 0;
  for (let i = 0; i < seed.length; i++) s = (s * 31 + seed.charCodeAt(i)) >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/* شريط عمارات فيه شبابيك مولّعة */
function cityBand(rnd, y, minH, maxH, fill, winFill, gapMin, gapMax) {
  let x = -24, solid = '', wins = '';
  while (x < 424) {
    const w = 16 + Math.round(rnd() * 30);
    const h = minH + Math.round(rnd() * (maxH - minH));
    solid += `<rect x="${x}" y="${y - h}" width="${w}" height="${h + 4}" fill="${fill}"/>`;
    if (winFill) wins += `<rect x="${x}" y="${y - h}" width="${w}" height="${h}" fill="url(#${winFill})"/>`;
    if (rnd() > 0.78) solid += `<rect x="${x + w / 2 - 0.6}" y="${y - h - 9 - rnd() * 12}" width="1.2" height="${9 + rnd() * 12}" fill="${fill}"/>`;
    x += w + gapMin + Math.round(rnd() * (gapMax - gapMin));
  }
  return solid + wins;
}

function venueScene(slug, uid, extraClass) {
  const s = SCENES[slug] || SCENES.cairo;
  const g = 'g' + String(uid).replace(/[^a-zA-Z0-9]/g, '');
  const rnd = sceneRnd(slug + uid);
  const horizon = 372;
  const win = `win${g}`;
  const sky = `<defs>
      <linearGradient id="sky${g}" x1="0" y1="0" x2="0" y2="390" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="${s.sky[0]}"/><stop offset=".42" stop-color="${s.sky[1]}"/><stop offset="1" stop-color="${s.sky[2]}"/>
      </linearGradient>
      <radialGradient id="sunGlow${g}" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="${s.sun}" stop-opacity=".85"/><stop offset=".45" stop-color="${s.sun}" stop-opacity=".28"/>
        <stop offset="1" stop-color="${s.sun}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="haze${g}" x1="0" y1="230" x2="0" y2="386" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="${s.haze}" stop-opacity="0"/><stop offset=".8" stop-color="${s.haze}" stop-opacity=".5"/>
        <stop offset="1" stop-color="${s.haze}" stop-opacity=".18"/>
      </linearGradient>
      <linearGradient id="ground${g}" x1="0" y1="372" x2="0" y2="560" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="${s.ground}"/><stop offset=".5" stop-color="${s.ground}" stop-opacity=".92"/>
        <stop offset="1" stop-color="${s.sky[0]}"/>
      </linearGradient>
      <radialGradient id="vig${g}" cx=".5" cy=".42" r=".78">
        <stop offset=".52" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".46"/>
      </radialGradient>
      <filter id="blur${g}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="7"/></filter>
      <filter id="blur2${g}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="18"/></filter>
      <filter id="grain${g}" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="3" stitchTiles="stitch"/>
        <feColorMatrix type="saturate" values="0"/>
      </filter>
      <pattern id="${win}" width="7" height="9" patternUnits="userSpaceOnUse">
        <rect width="7" height="9" fill="none"/>
        <rect x="1.6" y="2" width="2" height="3" fill="${s.accent}" opacity=".85"/>
        <rect x="4.6" y="5.4" width="2" height="2.4" fill="${s.accent}" opacity=".38"/>
      </pattern>
    </defs>
    <rect width="400" height="560" fill="url(#sky${g})"/>
    <circle cx="${s.sunX}" cy="${s.sunY}" r="150" fill="url(#sunGlow${g})" opacity=".62"/>
    <circle cx="${s.sunX}" cy="${s.sunY}" r="58" fill="url(#sunGlow${g})" opacity=".85"/>
    <circle cx="${s.sunX}" cy="${s.sunY}" r="${s.sunR}" fill="${s.sun}" opacity=".95"/>`;

  const clouds = `<g filter="url(#blur${g})" opacity=".30" fill="${s.haze}">
      <ellipse cx="${60 + rnd() * 80}" cy="${120 + rnd() * 40}" rx="${70 + rnd() * 40}" ry="${11 + rnd() * 6}"/>
      <ellipse cx="${230 + rnd() * 90}" cy="${92 + rnd() * 50}" rx="${90 + rnd() * 50}" ry="${13 + rnd() * 7}"/>
      <ellipse cx="${150 + rnd() * 120}" cy="${186 + rnd() * 30}" rx="${80 + rnd() * 40}" ry="${9 + rnd() * 5}"/>
    </g>`;

  const farBand = `<g opacity=".85">${cityBand(rnd, horizon, 40, 110, s.far, null, 4, 14)}</g>
    <rect y="${horizon - 150}" width="400" height="160" fill="url(#haze${g})"/>`;

  const midBand = `<g opacity=".96">${cityBand(rnd, horizon + 6, 34, 96, s.mid, win, 3, 11)}</g>`;

  const landmarks = {
    cairo: `<g opacity=".97"><path d="M-6 ${horizon} L74 ${horizon - 96} L154 ${horizon}Z" fill="${s.near}"/>
      <path d="M110 ${horizon} L176 ${horizon - 66} L242 ${horizon}Z" fill="${s.near}" opacity=".92"/>
      <path d="M74 ${horizon - 96} L88 ${horizon - 88} L60 ${horizon - 88}Z" fill="${s.accent}" opacity=".35"/></g>`,
    alex: `<g opacity=".97"><rect x="158" y="${horizon - 128}" width="26" height="128" fill="${s.near}"/>
      <rect x="152" y="${horizon - 140}" width="38" height="13" rx="3" fill="${s.near}"/>
      <circle cx="171" cy="${horizon - 148}" r="8" fill="${s.accent}" opacity=".8"/>
      <circle cx="171" cy="${horizon - 148}" r="20" fill="${s.accent}" opacity=".18" filter="url(#blur${g})"/></g>`,
    dubai: `<g opacity=".97"><path d="M196 ${horizon - 210} L202 ${horizon} L190 ${horizon}Z" fill="${s.near}"/>
      <path d="M206 ${horizon - 150} L212 ${horizon} L200 ${horizon}Z" fill="${s.near}" opacity=".9"/>
      <rect x="150" y="${horizon - 70}" width="26" height="70" fill="${s.near}"/>
      <rect x="226" y="${horizon - 84}" width="30" height="84" fill="${s.near}" opacity=".95"/>
      <rect x="152" y="${horizon - 70}" width="22" height="66" fill="url(#${win})" opacity=".8"/></g>`,
    london: `<g opacity=".97"><rect x="118" y="${horizon - 118}" width="24" height="118" fill="${s.near}"/>
      <path d="M118 ${horizon - 118} L130 ${horizon - 140} L142 ${horizon - 118}Z" fill="${s.near}"/>
      <circle cx="130" cy="${horizon - 96}" r="7" fill="${s.accent}" opacity=".9"/>
      <circle cx="282" cy="${horizon - 58}" r="44" fill="none" stroke="${s.near}" stroke-width="6"/>
      <g stroke="${s.near}" stroke-width="2" opacity=".95"><path d="M282 ${horizon - 102}v88"/><path d="M238 ${horizon - 58}h88"/>
      <path d="M251 ${horizon - 89}l62 62"/><path d="M313 ${horizon - 89}l-62 62"/></g>
      <g fill="${s.accent}" opacity=".7"><circle cx="282" cy="${horizon - 102}" r="2.4"/><circle cx="282" cy="${horizon - 14}" r="2.4"/>
      <circle cx="238" cy="${horizon - 58}" r="2.4"/><circle cx="326" cy="${horizon - 58}" r="2.4"/></g></g>`,
    tokyo: `<g opacity=".97"><path d="M92 ${horizon - 40} h80 l-10 10 h-60Z" fill="${s.near}"/>
      <path d="M104 ${horizon - 78} h56 l-6 8 h-44Z" fill="${s.near}"/>
      <path d="M120 ${horizon - 106} h24 l-4 8 h-16Z" fill="${s.near}"/>
      <rect x="118" y="${horizon - 40}" width="10" height="40" fill="${s.near}"/>
      <rect x="138" y="${horizon - 40}" width="10" height="40" fill="${s.near}"/>
      <rect x="222" y="${horizon - 92}" width="48" height="92" fill="${s.near}"/>
      <rect x="226" y="${horizon - 88}" width="40" height="84" fill="url(#${win})" opacity=".9"/>
      <g fill="${s.accent}" opacity=".8"><rect x="120" y="${horizon - 104}" width="3" height="3"/><rect x="141" y="${horizon - 104}" width="3" height="3"/></g></g>`,
    vegas: `<g opacity=".97"><circle cx="118" cy="${horizon - 66}" r="48" fill="none" stroke="${s.near}" stroke-width="5"/>
      <g stroke="${s.near}" stroke-width="2" opacity=".95"><path d="M118 ${horizon - 114}v96"/><path d="M70 ${horizon - 66}h96"/>
      <path d="M84 ${horizon - 100}l68 68"/><path d="M152 ${horizon - 100}l-68 68"/></g>
      <g fill="${s.accent}" opacity=".85"><circle cx="118" cy="${horizon - 114}" r="2.6"/><circle cx="70" cy="${horizon - 66}" r="2.6"/>
      <circle cx="166" cy="${horizon - 66}" r="2.6"/><circle cx="118" cy="${horizon - 18}" r="2.6"/></g>
      <rect x="226" y="${horizon - 96}" width="34" height="96" fill="${s.near}"/>
      <rect x="272" y="${horizon - 74}" width="26" height="74" fill="${s.near}" opacity=".92"/>
      <rect x="230" y="${horizon - 90}" width="26" height="88" fill="url(#${win})" opacity=".9"/></g>`
  };

  const ground = `<rect y="${horizon}" width="400" height="${560 - horizon}" fill="url(#ground${g})"/>
    <g opacity=".5" filter="url(#blur${g})">
      <rect x="${s.sunX - 26}" y="${horizon + 4}" width="52" height="120" fill="${s.sun}" opacity=".22"/>
      <rect x="${s.sunX - 8}" y="${horizon + 4}" width="16" height="150" fill="${s.sun}" opacity=".3"/>
    </g>
    <g opacity=".38">${Array.from({ length: 9 }, () => {
      const x = Math.round(rnd() * 400), w = 1 + rnd() * 2.4, y = horizon + 8 + rnd() * 60, h = 20 + rnd() * 90;
      return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${s.accent}" opacity="${(0.15 + rnd() * 0.35).toFixed(2)}"/>`;
    }).join('')}</g>
    <g filter="url(#blur2${g})" opacity=".55">${Array.from({ length: 7 }, () => {
      const x = 20 + rnd() * 360, y = horizon - 30 - rnd() * 90, r = 2 + rnd() * 5;
      return `<circle cx="${x}" cy="${y}" r="${r}" fill="${s.accent}" opacity="${(0.25 + rnd() * 0.5).toFixed(2)}"/>`;
    }).join('')}</g>`;

  return `<svg viewBox="0 0 400 560" preserveAspectRatio="xMidYMid meet" class="${extraClass || ''}" aria-hidden="true">
    ${sky}${clouds}${farBand}${midBand}${landmarks[slug] || landmarks.cairo}
    <rect y="${horizon - 6}" width="400" height="8" fill="${s.haze}" opacity=".18"/>
    ${ground}
    <rect width="400" height="560" filter="url(#grain${g})" opacity=".12"/>
    <rect width="400" height="560" fill="url(#vig${g})"/>
  </svg>`;
}

/* ================= شرائح ورسوم صغيرة ================= */
function sparkline(vals, up) {
  const w = 56, h = 22, pad = 2.5;
  const arr = (vals && vals.length > 1) ? vals : [1, 1.02];
  const min = Math.min(...arr), max = Math.max(...arr), rng = Math.max(0.0001, max - min);
  const pts = arr.map((v, i) => [pad + (i / (arr.length - 1)) * (w - pad * 2), h - pad - ((v - min) / rng) * (h - pad * 2)]);
  const line = pts.map(p => p[0].toFixed(1) + ',' + p[1].toFixed(1)).join(' ');
  const area = `${pad},${h} ${line} ${w - pad},${h}`;
  const col = up ? '#1FA97F' : '#D6405F';
  return `<svg class="spark" viewBox="0 0 ${w} ${h}" aria-hidden="true"><polygon class="area" points="${area}" fill="${col}"/><polyline points="${line}" stroke="${col}"/></svg>`;
}
function rankRing(rank, avatar) {
  const p = Math.max(0, Math.min(100, Number(rank && rank.progress) || 0));
  const r = 33, c = 2 * Math.PI * r;
  return `<div class="rank-ring"><svg viewBox="0 0 84 84" aria-hidden="true">
      <defs><linearGradient id="rankGrad" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0" stop-color="#6B57D8"/><stop offset="1" stop-color="#9C8BFF"/></linearGradient></defs>
      <circle class="rr-track" cx="42" cy="42" r="${r}"/>
      <circle class="rr-fg" cx="42" cy="42" r="${r}" stroke-dasharray="${c.toFixed(1)}" stroke-dashoffset="${(c * (1 - p / 100)).toFixed(1)}"/>
    </svg><span class="rr-core">${esc(avatar || '🙂')}<span class="lvl">${esc((rank && rank.label) || '')}</span></span></div>`;
}

/* ================= حركة: عدّاد + ميل الكروت ================= */
const REDUCED = () => window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
function initCounters(root) {
  if (REDUCED()) return;
  root.querySelectorAll('[data-count]').forEach(el => {
    const to = Number(el.dataset.count) || 0;
    if (!to) { el.textContent = '0'; return; }
    const dur = 720, t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      const eased = 1 - Math.pow(1 - k, 3);
      el.textContent = String(Math.round(to * eased));
      if (k < 1) requestAnimationFrame(step);
    };
    el.textContent = '0';
    requestAnimationFrame(step);
  });
}
function wireCardFlip(root) {
  root.querySelectorAll('.fut:not(.sz-sm)').forEach(card => {
    if (card.dataset.flipWired) return;
    card.dataset.flipWired = '1';
    card.onclick = (e) => {
      const open = e.target.closest('[data-open]');
      if (open) { e.stopPropagation(); openCard(open.dataset.open); return; }
      card.classList.toggle('flipped');
    };
  });
}

function initTilt(root) {
  if (REDUCED()) return;
  root.querySelectorAll('.fut').forEach(card => {
    if (card.dataset.tilt) return;
    card.dataset.tilt = '1';
    const move = (e) => {
      const r = card.getBoundingClientRect();
      const px = (e.clientX - r.left) / r.width - 0.5;
      const py = (e.clientY - r.top) / r.height - 0.5;
      card.style.setProperty('--ry', (px * 16).toFixed(2) + 'deg');
      card.style.setProperty('--rx', (-py * 16).toFixed(2) + 'deg');
      card.style.setProperty('--px', (50 + px * 62).toFixed(1) + '%');
      card.style.setProperty('--py', (24 + py * 58).toFixed(1) + '%');
    };
    card.addEventListener('pointermove', e => { card.classList.add('tilting'); move(e); });
    const reset = () => {
      card.classList.remove('tilting');
      card.style.setProperty('--rx', '0deg'); card.style.setProperty('--ry', '0deg');
      card.style.setProperty('--px', '50%'); card.style.setProperty('--py', '24%');
    };
    card.addEventListener('pointerleave', reset);
    card.addEventListener('pointercancel', reset);
  });
}

/* ================= أصوات اختيارية ================= */
const SND = { on: localStorage.getItem('ppl-sound') !== 'off', ctx: null };
function beep(kind) {
  if (!SND.on) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    SND.ctx = SND.ctx || new AC();
    const ctx = SND.ctx, now = ctx.currentTime;
    const notes = kind === 'win' ? [[523, 0], [659, .09], [784, .18], [1047, .27]]
      : kind === 'lose' ? [[392, 0], [311, .13], [233, .26]]
        : kind === 'ok' ? [[784, 0], [1047, .07]] : [[330, 0], [247, .1]];
    notes.forEach(([f, t]) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now + t);
      g.gain.linearRampToValueAtTime(0.09, now + t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, now + t + 0.3);
      o.connect(g).connect(ctx.destination);
      o.start(now + t); o.stop(now + t + 0.32);
    });
  } catch (e) { /* الصوت مش أساسي */ }
}
function toggleSound() {
  SND.on = !SND.on;
  localStorage.setItem('ppl-sound', SND.on ? 'on' : 'off');
  toast(SND.on ? 'الصوت شغال' : 'الصوت مقفول');
  return SND.on;
}

/* ================= اللغة والثيم ================= */
const I18N = {
  lang: localStorage.getItem('ppl-lang') || 'ar',
  theme: localStorage.getItem('ppl-theme') || 'light'
};
const EN = {
  /* التنقل */
  'المحاضرات': 'Classes', 'اللعبة': 'Game', 'الدوري': 'League', 'كروتي': 'My Cards', 'السوق': 'Market',
  'الماتش': 'Match', 'الحصص': 'Classes', 'درجاتي': 'My Grades', 'حسابي': 'Profile', 'اللوحة': 'Admin',
  /* عام */
  'حاضر': 'Present', 'غايب': 'Absent', 'خلصته': 'Done', 'لسه': 'Pending', 'اتسلّم': 'Submitted',
  'مفتوحة': 'Open', 'مقفولة': 'Locked', 'مقفول': 'Locked', 'الكل': 'All', 'نقطة': 'pts', 'كوين': 'coins',
  'ساعة': 'hour', 'دقيقة': 'min', 'يوم': 'day', 'الثاني': '2nd',
  /* الحصص */
  'الحصة': 'Session', 'ملخص الحصة': 'Session summary', 'الواجب': 'Homework', 'أسئلة الحصة': 'Session questions',
  'الدقيقة المحظوظة': 'Lucky minute', 'ضربات الجزاء': 'Penalty kicks', 'الكود السري': 'Secret code',
  'نقاطي في الحصة': 'My session points', 'خلصت الملخص ✓': 'Summary done ✓',
  'ابدأ الدقيقة المحظوظة ⏱️': 'Start lucky minute ⏱️', 'ابدأ ضربات الجزاء ⚽': 'Start penalties ⚽',
  'ادخل': 'Enter', 'تقريري الأسبوعي': 'My weekly report', 'شهادة الحصة': 'Session certificate',
  'تقرير أسبوعي': 'Weekly report', 'نقطة الأسبوع': 'Week points', 'ترتيب الأسبوع': 'Week rank',
  'الترتيب العام': 'Overall rank', 'الحضور': 'Attendance', 'الواجبات': 'Homework',
  'حركة النقاط': 'Points activity', 'اطبع التقرير': 'Print report', 'الأسبوع اللي فات': 'Previous week',
  'شهادة حضور': 'Certificate of attendance', 'اطبع الشهادة': 'Print certificate',
  /* الأدمن */
  'لوحة الأدمن': 'Admin panel', 'نظرة عامة': 'Overview', 'الطلاب': 'Students', 'الأسئلة': 'Questions',
  'الأكواد': 'Codes', 'المدفوعات': 'Payments', 'الأماكن': 'Venues', 'الإعدادات': 'Settings',
  'التقارير': 'Reports', 'السجل': 'Log', 'الدرجات': 'Grades', 'درجات': 'Grades',
  'اعتماد الحصة': 'Finalize session', 'حاضر': 'Present',
  /* الأماكن */
  'عالم اللعبة': 'Game world', 'حدث الأسبوع': 'Event of the week', 'الجائزة': 'Prize',
  'لاعبين أونلاين': 'Players online', 'رسوم الدخول': 'Entry fee', 'العب الآن': 'Play now', 'العب': 'Play',
  'باقي الأماكن': 'Other venues', 'معاك كود غرفة؟': 'Have a room code?', 'سجل الماتشات': 'Match history',
  'مجاني': 'Free', 'بوكس اليوم': 'Daily box', 'بوكس الأسبوع': 'Weekly box', 'بوكس الإيفنت': 'Event box',
  'افتح': 'Open', 'ينتهي الحدث بعد': 'Event ends in', 'فوزك هنا': 'Your wins here',
  /* الكروت */
  'كروتي': 'My cards', 'كارت': 'Card', 'القوة': 'Power', 'نادر': 'Rare', 'ملحمي': 'Epic', 'أسطوري': 'Legendary',
  'عادي': 'Common', 'معروض': 'Listed', 'مش للتداول': 'Not tradable',
  /* أزرار وحالات */
  'احفظ': 'Save', 'حفظ': 'Save', 'إلغاء': 'Cancel', 'إغلاق': 'Close', 'رجوع': 'Back', 'تم': 'Done',
  'مفيش بيانات': 'No data', 'جرّب تاني': 'Try again', 'دوّر': 'Search',
  '4 أرقام': '4 digits', 'فوزك هنا': 'Your wins here', 'الجاي': 'Next', 'مختوم': 'Stamped',
  'أرقام': 'digits', 'لاعب': 'player', 'حدث الأسبوع ·': 'Event of the week ·',
  'نقطة': 'pts', 'كوينز': 'coins', 'بوكس': 'Box'
};
function L(ar, en) { return I18N.lang === 'en' ? en : ar; }
function t(str) {
  if (I18N.lang !== 'en' || str == null) return str;
  const key = String(str).trim();
  return EN[key] || str;
}
function applyLangTheme() {
  const html = document.documentElement;
  html.setAttribute('dir', I18N.lang === 'en' ? 'ltr' : 'rtl');
  html.setAttribute('lang', I18N.lang);
  html.setAttribute('data-theme', I18N.theme);
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', I18N.theme === 'dark' ? '#140F1E' : '#E7E4DD');
}
function setLang(lang) {
  I18N.lang = lang === 'en' ? 'en' : 'ar';
  localStorage.setItem('ppl-lang', I18N.lang);
  applyLangTheme();
  document.querySelectorAll('[data-i18n-label]').forEach(() => { });
  translateTree(document.body);
  render();
}
function setTheme(theme) {
  I18N.theme = theme === 'dark' ? 'dark' : 'light';
  localStorage.setItem('ppl-theme', I18N.theme);
  applyLangTheme();
  translateTree(document.body);
}
/* بيترجم أي نص عربي معروف في الشجرة — من غير ما نلمس منطق الصفحات */
function translateTree(root) {
  if (I18N.lang !== 'en' || !root) return;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
    acceptNode: (n) => (n.nodeValue && EN[n.nodeValue.trim()] && n.parentElement && !n.parentElement.closest('.code-block,pre,script,style')) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT
  });
  const hits = [];
  while (walker.nextNode()) hits.push(walker.currentNode);
  hits.forEach(n => { n.nodeValue = n.nodeValue.replace(n.nodeValue.trim(), EN[n.nodeValue.trim()]); });
  root.querySelectorAll('[placeholder],[title],[aria-label]').forEach(el => {
    ['placeholder', 'title', 'aria-label'].forEach(attr => {
      const v = el.getAttribute(attr);
      if (v && EN[v.trim()]) el.setAttribute(attr, EN[v.trim()]);
    });
  });
}
function langToggleHTML() {
  return `<div class="ui-toggles">
    <button class="ui-btn" data-lang-toggle title="العربية / English">${I18N.lang === 'en' ? 'AR' : 'EN'}</button>
    <button class="ui-btn" data-theme-toggle title="لايت / دارك">${I18N.theme === 'dark' ? '☀️' : '🌙'}</button>
  </div>`;
}
function wireToggles(root) {
  root.querySelectorAll('[data-lang-toggle]').forEach(b => b.onclick = () => setLang(I18N.lang === 'en' ? 'ar' : 'en'));
  root.querySelectorAll('[data-theme-toggle]').forEach(b => b.onclick = () => setTheme(I18N.theme === 'dark' ? 'light' : 'dark'));
}
applyLangTheme();
new MutationObserver(() => translateTree(document.body)).observe(document.documentElement, { childList: true, subtree: true });

/* ================= أدوات ================= */
function esc(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || 'GET',
    headers: { 'Content-Type': 'application/json' },
    body: opts.body ? JSON.stringify(opts.body) : undefined,
    credentials: 'same-origin'
  });
  let data = null;
  try { data = await res.json(); } catch (e) { data = null; }
  if (!res.ok) {
    const err = new Error((data && data.error) || 'مش قادرين نكمل دلوقتي. جرّب تاني.');
    err.code = data && data.code;
    err.status = res.status;
    throw err;
  }
  return data;
}
function bdi(t) {
  // العربية بتفضل RTL، وأي حاجة شكلها كود بتتعرض في بلوك LTR لوحده بخط مونوسبيس
  // (أو قطعة معزولة لو رقم/كلمة إنجليزي بسيط) عشان مفيش حرف يتقطع من الكود
  const CODEISH = /["'{}()\[\]=<>+*/%.|:;,]/;
  const src = String(t == null ? '' : t);
  const out = [];
  src.split(/`([^`]+)`/).forEach((chunk, i) => {
    if (i % 2 === 1) { out.push(`<code class="code-block">${esc(chunk)}</code>`); return; }
    const parts = chunk.split(/([\x21-\x7E]+(?: +[\x21-\x7E]+)*)/g);
    parts.forEach((part, idx) => {
      if (idx % 2 !== 1) { out.push(esc(part)); return; }
      if (CODEISH.test(part)) out.push(`<code class="code-block">${esc(part)}</code>`);
      else out.push(`<bdi>${esc(part)}</bdi>`);
    });
  });
  return out.join('');
}
function ltr(t) { return `<bdi dir="ltr">${esc(t)}</bdi>`; }
function toast(msg, kind = 'ok') {
  const box = document.getElementById('toasts');
  const el = document.createElement('div');
  el.className = 'toast ' + kind;
  el.textContent = t(msg);
  box.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 300); }, 3200);
}
const fmtDate = (iso, withTime = true) => {
  if (!iso) return '';
  const d = new Date(String(iso).replace(' ', 'T') + (String(iso).includes('Z') ? '' : 'Z'));
  const opt = { day: 'numeric', month: 'long', timeZone: 'Africa/Cairo' };
  if (withTime) { opt.hour = 'numeric'; opt.minute = '2-digit'; }
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', opt).format(d);
};
const fmtShort = (iso) => {
  if (!iso) return '';
  const d = new Date(String(iso).replace(' ', 'T') + 'Z');
  return new Intl.DateTimeFormat('ar-EG-u-nu-latn', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Africa/Cairo' }).format(d);
};
function relTime(iso) {
  const d = new Date(String(iso).replace(' ', 'T') + 'Z').getTime();
  const diff = d - Date.now();
  const abs = Math.abs(diff);
  const mins = Math.round(abs / 60000);
  if (mins < 60) return diff > 0 ? `بعد ${mins} دقيقة` : `فات ${mins} دقيقة`;
  const hours = Math.round(mins / 60);
  if (hours < 24) return diff > 0 ? `بعد ${hours} ساعة` : `فات ${hours} ساعة`;
  const days = Math.round(hours / 24);
  if (days === 1) return diff > 0 ? 'باقي يوم' : 'فات يوم';
  if (days === 2) return diff > 0 ? 'باقي يومين' : 'فات يومين';
  return diff > 0 ? `باقي ${days} يوم` : `فات ${days} يوم`;
}
const RARITY = { common: 'عادي', rare: 'نادر', epic: 'ملحمي', legendary: 'أسطوري' };
const RARITY_COLOR = { common: '#9AA9C4', rare: '#4C8DFF', epic: '#B07BFF', legendary: '#F5C451' };
const NAV = [
  { href: '#/home', label: 'الرئيسية', ico: '🏠' },
  { href: '#/cards', label: 'كروتي', ico: '🃏' },
  { href: '#/market', label: 'السوق', ico: '🛒' },
  { href: '#/sessions', label: 'الحصص', ico: '📚' },
  { href: '#/profile', label: 'حسابي', ico: '👤' }
];

function skeleton(kind) {
  if (kind === 'cards') return `<div class="page"><div class="skel" style="height:22px;width:40%"></div>
    <div class="grid cards" style="margin-top:14px">${'<div class="skel skel-card"></div>'.repeat(4)}</div></div>`;
  if (kind === 'list') return `<div class="page"><div class="skel" style="height:22px;width:45%"></div>
    <div class="list" style="margin-top:14px">${'<div class="skel skel-row"></div>'.repeat(5)}</div></div>`;
  if (kind === 'home') return `<div class="page"><div class="skel skel-hero"></div>
    <div class="grid three" style="margin-top:12px"><div class="skel" style="height:76px"></div><div class="skel" style="height:76px"></div><div class="skel" style="height:76px"></div></div>
    <div class="skel" style="height:150px;margin-top:16px"></div></div>`;
  return `<div class="page"><div class="skel skel-hero"></div>
    <div class="grid three" style="margin-top:12px"><div class="skel" style="height:74px"></div><div class="skel" style="height:74px"></div><div class="skel" style="height:74px"></div></div>
    <div class="list" style="margin-top:14px"><div class="skel skel-row"></div><div class="skel skel-row"></div></div></div>`;
}
function emptyState(ico, text, btnLabel, href) {
  return `<div class="empty"><span class="ico">${ico}</span><p>${esc(text)}</p>${btnLabel ? `<a class="btn primary" href="${href}">${esc(btnLabel)}</a>` : ''}</div>`;
}
function errorState(msg) {
  return `<div class="errorbox"><span class="ico">😕</span><p>${esc(msg || 'مش قادرين نجيب بياناتك دلوقتي. جرّب تاني.')}</p><button class="btn ghost" onclick="location.reload()">جرّب تاني</button></div>`;
}
function rankBadge(rank) {
  if (!rank) return '';
  return `<span class="rank-badge"><i class="dot" style="background:${rank.color}"></i>${esc(rank.label)}</span>`;
}
/* ================= كارت FUT ================= */
const FUT_LABELS = ['SPD', 'SHT', 'PAS', 'DRI', 'DEF', 'PHY'];
function cardStats(c) {
  const seed = String(c.name || c.slug || c.id || 'x');
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 16777619); }
  const pow = Number(c.power) || 60;
  const out = [];
  for (let i = 0; i < 6; i++) {
    h ^= h << 13; h ^= h >>> 17; h ^= h << 5; h |= 0;
    const spread = ((h >>> 0) % 21) - 10;
    out.push(Math.max(35, Math.min(99, Math.round(pow * 0.86 + spread))));
  }
  return out;
}
function crestSVG() {
  return `<svg viewBox="0 0 44 50" aria-hidden="true">
    <path d="M22 2.4 40 9v16.6c0 10.6-8.2 17.9-18 21.4C12.2 43.5 4 36.2 4 25.6V9Z" fill="rgba(0,0,0,.30)" stroke="rgba(255,255,255,.65)" stroke-width="1.3"/>
    <path d="M22 6.6 36 11.7v13.9c0 8-6.3 13.6-14 16.4-7.7-2.8-14-8.4-14-16.4V11.7Z" fill="none" stroke="rgba(255,255,255,.40)" stroke-width="1"/>
    <circle cx="22" cy="25" r="7.6" fill="none" stroke="currentColor" stroke-width="2"/>
    <path d="M22 20.6 26.2 23.7 24.6 28.6h-5.2L17.8 23.7Z" fill="currentColor"/>
    <path d="M22 25v-4.4M17.8 23.7l-2.6-1M26.2 23.7l2.6-1M19.4 28.6l-1.4 2.6M24.6 28.6l1.4 2.6" stroke="currentColor" stroke-width="1.1" stroke-linecap="round" opacity=".55"/>
  </svg>`;
}
function silhouetteSVG() {
  return `<svg viewBox="0 0 100 150" preserveAspectRatio="xMidYMax meet" aria-hidden="true"><g fill="currentColor">
    <ellipse cx="49" cy="19" rx="7.6" ry="8.6"/>
    <path d="M49 29.5c-6.4 0-11 3.4-12.4 9.6l-1.6 7.4 6.2 1.4 1.4-6.2v.2l1 22.6c0 3.2.5 6 1 9.2l2.6 33.6h9.4l1-40.4 1 40.4h9.4l2.6-33.6c.5-3.2 1-6 1-9.2l1-22.6v-.2l1.4 6.2 6.2-1.4-1.6-7.4c-1.4-6.2-6-9.6-12.4-9.6Z"/>
    <path d="M36.4 42.6 27 66.4l5.6 2.6 9.4-22.4Z"/>
    <path d="M61.6 42.6 71 66.4l-5.6 2.6-9.4-22.4Z"/>
  </g></svg>`;
}
/* ================= كارت الشخصية (إطار فيفا فاضي + بياناتنا) ================= */
function cardAvatar(c) {
  if (c.isMe) return (S.user && S.user.avatar) || '🙂';
  return c.emoji || '🃏';
}
function cardTile(c, opts = {}) {
  const rar = c.rarity || 'common';
  const size = opts.size || 'md';
  const stats = cardStats(c);
  const price = opts.price != null ? `<span class="fut-price">${ltr(opts.price)} كوين</span>` : '';
  const lock = c.locked ? '<span class="badge-lock">معروض</span>'
    : (c.tradeable === false ? '<span class="badge-lock">مش للتداول</span>' : '');
  const ability = c.category ? `<span class="fut-ability">${esc(c.category)}</span>` : '';
  const body = size === 'sm'
    ? `<span class="fut-photo"><span class="fut-avatar">${esc(cardAvatar(c))}</span></span>
       <span class="fut-pow-sm">${esc(c.power || '')}</span>`
    : `<span class="fut-photo"><span class="fut-halo"></span><span class="fut-avatar">${esc(cardAvatar(c))}</span></span>
       <span class="fut-strip">
         <span class="fut-name">${esc(c.name)}</span>
         <span class="fut-mid">${ability}<b class="fut-pow">${esc(c.power || '')}</b></span>
         <span class="fut-tierline"><i>${RARITY[rar] || ''}</i></span>
         ${size === 'lg' ? `<span class="fut-stats">${stats.map((v, i) => `<span><b>${v}</b><i>${FUT_LABELS[i]}</i></span>`).join('')}</span>` : ''}
       </span>`;
  const back = `<span class="fut-face fut-back">
      <span class="fut-btop">${esc(c.name)}</span>
      <span class="fut-bpower">${esc(c.power || '')}</span>
      <span class="fut-blabel">${esc(c.category || RARITY[rar] || '')}</span>
      <span class="fut-bstats">${stats.map((v, i) => `<span><b>${v}</b><i>${FUT_LABELS[i]}</i></span>`).join('')}</span>
      ${opts.noOpen ? '' : `<span class="fut-bopen" data-open="${c.id || c.definitionId}">التفاصيل ›</span>`}
    </span>`;
  return `<button class="fut r-${esc(rar)} sz-${size}" data-card-id="${c.id || c.definitionId}" ${opts.market ? `data-def-id="${c.id}"` : ''} aria-label="كارت ${esc(c.name)}">
      <span class="fut-3d">
        <span class="fut-face fut-front">
          <span class="fut-frame"></span><span class="fut-sheen"></span>
          ${body}
        </span>
        ${size === 'sm' ? '' : back}
      </span>${lock}${price}
    </button>`;
}

/* كارت شخصية الطالب — بيتعرض في الرئيسية */
function myCardTile() {
  const u = S.user || {};
  const rank = u.rank || {};
  const tier = (u.points || 0) >= 800 ? 'legendary' : (u.points || 0) >= 300 ? 'epic' : (u.points || 0) >= 100 ? 'rare' : 'common';
  return cardTile({
    id: 'me', name: u.name || 'أنا', power: u.points || 0, category: rank.label || 'لاعب',
    rarity: tier, emoji: u.avatar || '🙂', isMe: true, tradeable: false
  }, { size: 'md' });
}

/* ================= مودال ================= */
function closeSheet() { modalRoot.innerHTML = ''; }
function sheet(html) {
  modalRoot.innerHTML = `<div class="sheet" data-close="1"><div class="panel" role="dialog" aria-modal="true">${html}</div></div>`;
  modalRoot.querySelector('.sheet').addEventListener('click', e => { if (e.target.dataset.close) closeSheet(); });
}
function confirmSheet(title, body, okLabel, onOk, danger) {
  sheet(`<h3>${esc(title)}</h3><p class="muted" style="margin:10px 0 18px">${body}</p>
    <div class="row" style="gap:10px"><button class="btn ghost grow" id="cf-no">إلغاء</button>
    <button class="btn ${danger ? 'danger' : 'primary'} grow" id="cf-yes">${esc(okLabel)}</button></div>`);
  document.getElementById('cf-no').onclick = closeSheet;
  document.getElementById('cf-yes').onclick = async () => { closeSheet(); await onOk(); };
}

/* ================= التنقل ================= */
function parseRoute() {
  const raw = location.hash.replace(/^#\/?/, '');
  const parts = raw.split('/').filter(Boolean);
  return { name: parts[0] || '', args: parts.slice(1) };
}
function renderTopbar(active) {
  const bar = document.getElementById('topbar');
  if (!bar) return;
  const hide = !S.user || ['match', 'login', 'register', '', 'venues'].includes(active);
  bar.hidden = hide;
  if (hide) { bar.innerHTML = ''; return; }
  const w = worldOf(active);
  bar.innerHTML = `<div class="worldswitch">
      <a href="#/study" class="${w === 'study' ? 'on study' : ''}">${ICONS.book}<span>المحاضرات</span></a>
      <a href="#/home" class="${w === 'game' ? 'on game' : ''}">${ICONS.play}<span>اللعبة</span></a>
    </div>${langToggleHTML()}<a class="tb-av" href="#/profile" aria-label="حسابي">${esc(S.user.avatar || '🙂')}</a>`;
  wireToggles(bar);
}
function setTabs(active) {
  const hide = !S.user || ['match', 'login', 'register', ''].includes(active);
  tabbar.hidden = hide;
  app.classList.toggle('no-tabs', hide);
  renderTopbar(active);
  if (hide) { tabbar.innerHTML = ''; return; }
  const isAdmin = S.user.role !== 'student';
  const w = worldOf(active);
  const tabs = isAdmin ? [['#/admin', 'اللوحة', 'trophy'], ['#/profile', 'حسابي', 'user']] : WORLDS[w].tabs;
  tabbar.className = 'tabbar ' + (w === 'study' ? 'study-mode' : 'game-mode');
  tabbar.innerHTML = `<div class="tbin">${tabs.map(([href, label, ico]) => `<a href="${href}" class="${location.hash.startsWith(href) ? 'active' : ''}"><span class="ico">${ICONS[ico] || ICONS.home}</span><span>${label}</span></a>`).join('')}</div>`;
}
function go(hash) { if (location.hash === hash) render(); else location.hash = hash; }

/* ================= الصفحات ================= */
const pages = {};

/* ---------- الهبوط ---------- */
pages.login = async function () {
  app.innerHTML = `<div class="page landing">
    <div class="blob" style="padding:24px 18px 20px;text-align:center;position:relative;overflow:hidden">
      <span class="hero-tag">بايثون × دوري</span>
      <div style="width:116px;margin:2px auto -4px">${mascotSVG()}</div>
      <h1 style="font-size:31px;line-height:1.2">دوري البايثون</h1>
      <p class="muted" style="margin-top:7px;font-size:14px;line-height:1.6">اتعلّم بايثون، اجمع نقاط،<br>وخد كروتك واتحدّى زمايلك</p>
      <div class="row" style="gap:9px;margin-top:16px">
        <a class="btn primary grow" href="#/login">ادخل</a>
        <a class="btn grow" href="#/register">حساب جديد</a>
      </div>
    </div>

    <div class="col" style="margin-top:14px">
      <div class="feature"><span class="fico">📚</span><div><b>عالم المحاضرات</b><span>حصص، واجبات، أسئلة، حضور ودرجات — هادي ومن غير أي حاجة من اللعبة.</span></div></div>
      <div class="feature"><span class="fico">🎮</span><div><b>عالم اللعبة</b><span>كروت، سوق، ماتشات بين زمايلك، وأماكن بكل مدينة — ده العالم اللي فيه ألوان وحركة.</span></div></div>
    </div>

    <p class="center small muted" style="margin-top:10px"><a href="#/privacy">الخصوصية</a> · تواصل مع المدرّس في الحصة</p>
  </div>`;
};

pages.login.form = true;
pages['login-page'] = null;

/* ---------- دخول ---------- */
function loginView() {
  return `<div class="page" style="max-width:480px;margin:18px auto">
    <div class="row" style="gap:10px;margin-bottom:14px"><span style="width:52px;display:block">${mascotSVG()}</span>
      <div><span class="lbl">أهلاً بيك</span><h2 style="font-size:22px">ادخل الدوري</h2></div></div>
    <form id="login-form" class="card">
      <label class="field"><span>الإيميل</span><input name="email" type="email" autocomplete="username" required dir="ltr" placeholder="name@example.com"></label>
      <label class="field"><span>كلمة السر</span><input name="password" type="password" autocomplete="current-password" required placeholder="••••••••"></label>
      <button class="btn primary block" type="submit">ادخل</button>
      <p class="small muted center" style="margin-top:12px">لسه معندكش حساب؟ <a href="#/register">اعمل حساب</a></p>
    </form>
    <p class="center small" style="margin-top:14px"><a href="#/">رجوع</a></p>
  </div>`;
}
async function loginPage() {
  app.innerHTML = loginView();
  document.getElementById('login-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    try {
      const r = await api('/api/auth/login', { method: 'POST', body: { email: fd.get('email'), password: fd.get('password') } });
      S.user = r.user;
      toast(`أهلاً يا ${r.user.name.split(' ')[0]} 👋`);
      go(r.user.role === 'student' ? '#/study' : '#/admin');
    } catch (err) { toast(err.message, 'bad'); btn.disabled = false; }
  };
}

/* ---------- تسجيل ---------- */
async function registerPage() {
  app.innerHTML = `<div class="page" style="max-width:480px;margin:18px auto">
    <div class="row" style="gap:10px;margin-bottom:12px"><span style="width:52px;display:block">${mascotSVG()}</span>
      <div><span class="lbl">عضو جديد</span><h2 style="font-size:22px">اعمل حساب</h2></div></div>
    <p class="muted small" style="margin-bottom:14px">محتاج كود المجموعة من المدرّس عشان تدخل.</p>
    <form id="reg-form" class="card">
      <label class="field"><span>اسمك</span><input name="name" required placeholder="مثال: يوسف عبد الرحمن"></label>
      <label class="field"><span>الإيميل</span><input name="email" type="email" required dir="ltr" placeholder="name@example.com"></label>
      <label class="field"><span>كلمة السر</span><input name="password" type="password" required minlength="6"></label>
      <label class="field"><span>كود المجموعة</span><input name="group_code" required style="text-transform:uppercase" placeholder="PPL1"></label>
      <details style="margin:6px 0 14px"><summary class="muted small">تاريخ ميلادك (لو تحت 15 سنة محتاج موافقة ولي أمرك)</summary>
        <label class="field" style="margin-top:10px"><span>تاريخ الميلاد</span><input name="birthdate" type="date"></label>
        <label class="field"><span>اسم ولي الأمر</span><input name="guardian_name" placeholder="اسم ولي أمرك"></label>
        <label class="field"><span>رقم ولي الأمر</span><input name="guardian_phone" dir="ltr" placeholder="01xxxxxxxxx"></label>
        <p class="hint">بنخزّن نص الموافقة وتاريخها مع حسابك.</p>
      </details>
      <button class="btn primary block" type="submit">كمّل</button>
      <p class="small muted center" style="margin-top:12px">عندك حساب؟ <a href="#/login">ادخل</a></p>
    </form>
  </div>`;
  document.getElementById('reg-form').onsubmit = async (e) => {
    e.preventDefault();
    const fd = new FormData(e.target);
    const btn = e.target.querySelector('button');
    btn.disabled = true;
    try {
      const body = Object.fromEntries(fd.entries());
      const r = await api('/api/auth/register', { method: 'POST', body });
      S.user = r.user;
      toast('أهلاً بيك في الدوري 🎉');
      go('#/study');
    } catch (err) { toast(err.message, 'bad'); btn.disabled = false; }
  };
}

/* ---------- ماسكوت المشروع (ثعبان بايثون) ---------- */
function mascotSVG(cls) {
  return `<svg class="${cls || 'mascot'}" viewBox="0 0 120 120" aria-hidden="true">
    <defs>
      <radialGradient id="mBody" cx=".35" cy=".28" r=".85"><stop offset="0" stop-color="#8DECBB"/><stop offset="1" stop-color="#2C9C77"/></radialGradient>
      <radialGradient id="mHead" cx=".34" cy=".26" r=".9"><stop offset="0" stop-color="#B6F7D3"/><stop offset="1" stop-color="#34A981"/></radialGradient>
    </defs>
    <path d="M32 95c-13 0-21-9-21-21s9-21 22-21h22c9.5 0 15-5.5 15-13" fill="none" stroke="url(#mBody)"
      stroke-width="15" stroke-linecap="round"/>
    <path d="M32 95c-13 0-21-9-21-21s9-21 22-21h22c9.5 0 15-5.5 15-13" fill="none" stroke="#fff" stroke-opacity=".28"
      stroke-width="4" stroke-linecap="round"/>
    <circle cx="73" cy="37" r="16.5" fill="url(#mHead)"/>
    <circle cx="67" cy="33" r="3.6" fill="#fff"/><circle cx="80" cy="33" r="3.6" fill="#fff"/>
    <circle cx="67.8" cy="33.8" r="1.8" fill="#1E1A38"/><circle cx="80.8" cy="33.8" r="1.8" fill="#1E1A38"/>
    <path d="M73.5 45c0 4.5-2.6 6.5-2.6 8.5" stroke="#E4486E" stroke-width="2.3" fill="none" stroke-linecap="round"/>
  </svg>`;
}

/* ---------- الرئيسية (عالم اللعبة) ---------- */
async function homePage() {
  app.innerHTML = skeleton('home');
  const d = await api('/api/home');
  const u = d.user;
  const wins = (d.cards || []).length;
  app.innerHTML = `<div class="page game">
    <div class="home-head">
      ${rankRing(u.rank, u.avatar)}
      <div class="hh-info">
        <span class="lbl">الدوري</span>
        <h2>أهلاً يا ${esc(u.name.split(' ')[0])}</h2>
        <div class="row" style="gap:7px;margin-top:6px;flex-wrap:wrap">${rankBadge(u.rank)}
          <span class="small muted">${u.rank.toNext > 0 ? `فاضل ${u.rank.toNext} نقطة للرانك الجاي` : 'أعلى رانك'}</span></div>
        <span class="hh-sub">${esc(u.group || '')} · كروتك ${wins} · ${u.totalStudents} لاعب في الدوري</span>
      </div>
    </div>
    <div class="progress" style="margin:0 4px 16px"><i style="width:${u.rank.progress}%"></i></div>

    <div class="grid three">
      <a class="stat" href="#/points" style="text-decoration:none;color:inherit"><span class="sico">⭐</span><b class="num" data-count="${u.points}">0</b><span>نقطة</span></a>
      <a class="stat" href="#/wallet" style="text-decoration:none;color:inherit"><span class="sico">🪙</span><b class="num gold" data-count="${u.coins}">0</b><span>كوين</span></a>
      <a class="stat" href="#/leaderboard" style="text-decoration:none;color:inherit"><span class="sico">🏆</span><b class="num" data-count="${u.position}">0</b><span>ترتيبي</span></a>
    </div>

    <a class="btn primary block" style="margin-top:14px;min-height:58px;font-size:18px" href="#/venues">${ICONS.play} العب ماتش دلوقتي</a>

    <div class="section">
      <div class="section-head"><h3>كروتي</h3><a href="#/cards">كل كروتي ›</a></div>
      <div class="me-row">
        <div class="me-card">${myCardTile()}</div>
        <div class="me-info">
          <span class="small muted">كارت شخصيتك</span>
          <b>${esc((S.user && S.user.name) || '')}</b>
          <span class="small">${(S.user && S.user.rank && S.user.rank.label) || ''} · ${nf((S.user && S.user.points) || 0)} نقطة</span>
          <a class="small gold" href="#/cards">كل كروتي ›</a>
        </div>
      </div>
      ${d.cards.length ? `<div class="chips" style="padding-bottom:4px">${d.cards.map(c => `<div style="flex:0 0 134px">${cardTile({ ...c, tradeable: true })}</div>`).join('')}</div>`
      : emptyState('🃏', 'لسه مفيش كروت. أول باقة بتفتحلك 4 كروت.', 'شوف الباقات', '#/market/packages')}
    </div>

    <div class="section">
      <div class="section-head"><h3>لوحة الشرف</h3><a href="#/leaderboard">الترتيب ›</a></div>
      <div class="list">
        ${d.leaderboard.map((r, i) => `<div class="item"><span class="lead">${['🥇', '🥈', '🥉', '4', '5'][i]}</span>
          <span class="body"><b style="${r.id === u.id ? 'color:var(--violet)' : ''}">${esc(r.full_name)}</b><span>${r.avatar || ''} لاعب</span></span>
          <span class="trail">${r.pts} نقطة</span></div>`).join('')}
      </div>
    </div>

    <div class="section">
      <div class="section-head"><h3>السوق</h3><a href="#/market">السوق كله ›</a></div>
      <div class="list">
        ${d.market.map(m => {
    const up = m.prev_price ? m.market_price >= m.prev_price : true;
    return `<a class="mrow r-${esc(m.rarity)}" href="#/market/${m.id}" style="--c1:var(--c1);--c2:var(--c2)">
          <span class="mthumb" style="--c1:var(--rc);--c2:#3B3468"><span>${m.emoji || '🃏'}</span></span>
          <span class="mmid"><span class="mname">${esc(m.name)}</span>
            <span class="mmeta"><span class="mtag">${RARITY[m.rarity] || ''}</span><span class="mtag">${m.sells} عرض</span></span></span>
          <span class="mprice"><span class="mp">${m.market_price}<i>كوين</i></span>
            <span class="delta ${up ? 'up' : 'down'}">${up ? '▲' : '▼'} ${ltr(Math.abs(Math.round(((m.market_price - (m.prev_price || m.market_price)) / Math.max(1, m.prev_price || 1)) * 100)) + '%')}</span></span>
        </a>`;
  }).join('')}
      </div>
    </div>
  </div>`;
  initCounters(app);
}

/* ---------- عالم المحاضرات ---------- */
async function studyPage() {
  app.innerHTML = skeleton('list');
  const [home, ses, pts] = await Promise.all([api('/api/home'), api('/api/sessions'), api('/api/points')]);
  const u = home.user;
  const sessions = ses.sessions || [];
  const present = sessions.filter(s => s.my_attendance === 'present').length;
  const absent = sessions.filter(s => s.my_attendance === 'absent').length;
  const upcoming = sessions.filter(s => new Date(s.starts_at.replace(' ', 'T') + 'Z') > new Date()).sort((a, b) => a.starts_at < b.starts_at ? -1 : 1);
  const nextSession = upcoming[0] || null;
  const hw = home.homework;
  const recent = sessions.filter(s => new Date(s.starts_at.replace(' ', 'T') + 'Z') <= new Date()).slice(0, 4);
  const earned = (pts.events || []).filter(e => e.delta > 0).slice(0, 3);
  app.innerHTML = `<div class="page study">
    <div class="study-head">
      <span class="sh-ico">📚</span>
      <div class="grow"><span class="lbl">عالم المحاضرات</span><h2>محاضراتي</h2>
        <p>حصص وواجبات وحضور — من غير أي حاجة من اللعبة</p></div>
    </div>

    <div class="grid three">
      <div class="stat"><span class="sico">✅</span><b class="num" data-count="${present}">0</b><span>حصة حضرتها</span></div>
      <div class="stat"><span class="sico">⭕</span><b class="num" data-count="${absent}">0</b><span>غياب</span></div>
      <div class="stat"><span class="sico">📝</span><b class="num" data-count="${pts.total}">0</b><span>مجموع درجاتي</span></div>
    </div>

    <div class="section">
      <div class="section-head"><h3>النهاردة</h3><a href="#/sessions">كل الحصص ›</a></div>
      <div class="col">
        ${nextSession ? `<a class="item" href="#/session/${nextSession.id}"><span class="lead">📅</span>
          <span class="body"><b>${esc(nextSession.title)}</b><span>${fmtDate(nextSession.starts_at)} · ${relTime(nextSession.starts_at)}</span></span>
          <span class="trail">تفاصيل ›</span></a>`
      : `<div class="item"><span class="lead">📅</span><span class="body"><b>مفيش حصة جاية</b><span>المدرّس هينزّل المواعيد قريب.</span></span></div>`}
        ${hw ? `<a class="item" href="#/assignment/${hw.id}"><span class="lead">📝</span>
          <span class="body"><b>واجب: ${esc(hw.title)}</b><span>بيقفل ${fmtDate(hw.closes_at)} · ${relTime(hw.closes_at)}</span></span>
          <span class="trail" style="color:var(--study)">سلّم ›</span></a>`
      : `<div class="item"><span class="lead">📝</span><span class="body"><b>مفيش واجب مستني</b><span>كل واجباتك متسلّمة</span></span></div>`}
      </div>
    </div>

    <div class="section">
      <div class="section-head"><h3>آخر الحصص</h3></div>
      <div class="list">
        ${recent.length ? recent.map(s => `<a class="item" href="#/session/${s.id}">
          <span class="lead">${s.my_attendance === 'present' ? '✅' : s.my_attendance === 'absent' ? '⭕' : '📘'}</span>
          <span class="body"><b>${esc(s.title)}</b><span>${fmtDate(s.starts_at)}</span></span>
          <span class="trail">${s.my_attendance === 'present' ? '<span class="badge ok">حاضر</span>' : s.my_attendance === 'absent' ? '<span class="badge bad">غايب</span>' : s.hw_count ? `<span class="badge">${s.hw_count} واجب</span>` : ''}</span>
        </a>`).join('') : `<p class="small muted">لسه مفيش حصص مسجّلة.</p>`}
      </div>
    </div>

    <div class="section">
      <div class="section-head"><h3>درجاتي</h3><a href="#/points">التفاصيل ›</a></div>
      <div class="card">
        <div class="row between" style="margin-bottom:10px"><span class="small muted">مجموع النقاط</span>
          <b class="num" style="font-family:var(--font-display);font-size:22px">${pts.total}</b></div>
        <div class="progress study"><i style="width:${Math.min(100, Math.round(pts.total / 5))}%"></i></div>
        <div class="col" style="margin-top:12px;gap:6px">
          ${earned.length ? earned.map(e => `<div class="row between small"><span class="muted">${esc(e.reason || e.rule_code)}</span><b class="green">+${e.delta}</b></div>`).join('')
      : `<p class="small muted">لسه مفيش درجات متسجلة.</p>`}
        </div>
      </div>
    </div>

    <p class="small muted center" style="margin-top:16px">الكروت والسوق والماتشات في عالم «اللعبة» — من الشريط اللي فوق.</p>
  </div>`;
  initCounters(app);
}

/* ---------- كروتي ---------- */
async function cardsPage() {
  app.innerHTML = skeleton('cards');
  const d = await api('/api/cards');
  let filter = 'all';
  const draw = () => {
    const list = d.cards.filter(c => filter === 'all' ? true : filter === 'طاقة' ? c.category === 'طاقة' : filter === 'قدرات' ? c.category === 'قدرات' : c.rarity === 'legendary');
    app.innerHTML = `<div class="page">
      <div class="row between" style="margin:8px 0 12px"><h2>كروتي</h2><span class="muted small">${d.cards.length} كارت</span></div>
      <div class="chips">${['all', 'طاقة', 'قدرات', 'أسطوري'].map(f => `<button class="chip ${filter === f ? 'active' : ''}" data-f="${f}">${f === 'all' ? 'الكل' : f}</button>`).join('')}</div>
      ${list.length ? `<div class="grid cards" style="margin-top:10px">${list.map(c => cardTile(c)).join('')}</div>`
      : emptyState('🃏', 'لسه مفيش كروت في الفلتر ده.', 'شوف الباقات', '#/market/packages')}
      <button class="btn ghost block" style="margin-top:18px" id="craft-btn">🛠️ صنّع كارت</button>
    </div>`;
    app.querySelectorAll('.chip').forEach(b => b.onclick = () => { filter = b.dataset.f; draw(); });
    wireCardFlip(app);
    document.getElementById('craft-btn').onclick = () => openCraft(d.cards);
    initTilt(app);
    wireCardFlip(app);
  };
  draw();
}

async function openCard(id) {
  try {
    const d = await api('/api/cards/' + id);
    const c = d.card;
    const band = d.band;
    sheet(`<div class="row between"><h3>${esc(c.name)}</h3><span class="rank-badge"><i class="dot" style="background:${RARITY_COLOR[c.rarity]}"></i>${RARITY[c.rarity]}</span></div>
      <div style="display:flex;gap:14px;margin:14px 0">
        <div style="flex:0 0 148px">${cardTile(c, { size: 'lg' })}</div>
        <div class="col" style="gap:6px">
          <p class="small muted">${esc(c.description || '')}</p>
          <p class="small">القوة: <b>${c.power}</b></p>
          <p class="small">إزاي جالك: <b>${c.source === 'package' ? 'من باقة' : c.source === 'craft' ? 'من التصنيع' : c.source === 'admin' ? 'هدية من المدرّس' : c.source === 'venue_reward' ? 'مكافأة مكان' : 'من السوق'}</b></p>
          ${c.tradeable ? '' : '<p class="small gold">مش للتداول — إنجاز شخصي</p>'}
        </div>
      </div>
      ${d.order ? `<p class="small muted">الكارت معروض للبيع بـ ${d.order.price} كوين.</p>
        <button class="btn ghost block" id="cancel-order" style="margin-top:10px">الغي العرض</button>`
      : c.tradeable ? `<div class="col">
          <button class="btn primary block" id="sell-btn">اعرضه للبيع</button>
          <button class="btn ghost block" id="quick-btn">بيع سريع (${Math.round((c.marketPrice || 0) * 0.7)} كوين تقريبًا)</button>
        </div>` : `<p class="small muted">الكارت ده مش بيتداول، بيفضل في كروتك للأبد.</p>`}
      <button class="btn ghost block" style="margin-top:10px" onclick="document.getElementById('modal-root').innerHTML=''">إغلاق</button>`);
    const closeBtn = modalRoot.querySelector('.btn.ghost:last-child');
    if (closeBtn) closeBtn.onclick = closeSheet;
    const cancel = document.getElementById('cancel-order');
    if (cancel) cancel.onclick = async () => {
      try { await api('/api/market/orders/' + d.order.id, { method: 'DELETE' }); toast('اتلغى العرض'); closeSheet(); cardsPage(); }
      catch (e) { toast(e.message, 'bad'); }
    };
    const sell = document.getElementById('sell-btn');
    if (sell) sell.onclick = () => openSellSheet(c, band);
    const quick = document.getElementById('quick-btn');
    if (quick) quick.onclick = () => confirmSheet('بيع سريع', `هنبيع «${esc(c.name)}» على طول. مش هتقدر ترجّعه. تمام؟`, 'بيع', async () => {
      try { const r = await api(`/api/cards/${c.id}/quick-sell`, { method: 'POST' }); toast(r.message); cardsPage(); }
      catch (e) { toast(e.message, 'bad'); }
    }, true);
  } catch (e) { toast(e.message, 'bad'); }
}

function openSellSheet(c, band) {
  if (!band) return toast('الكارت ده مش في السوق', 'bad');
  const mid = Math.round(c.marketPrice || band.low);
  sheet(`<h3>اعرض «${esc(c.name)}» للبيع</h3>
    <p class="small muted" style="margin:8px 0 14px">السعر المسموح من ${band.low} لـ ${band.high} كوين. العمولة ${band.fee}% على البائع.</p>
    <input type="range" id="sell-price" min="${band.low}" max="${band.high}" value="${mid}" step="1" style="width:100%">
    <div class="row between" style="margin:10px 0 4px"><span class="muted small">السعر</span><b id="sell-price-lbl">${mid} كوين</b></div>
    <div class="row between" style="margin-bottom:14px"><span class="muted small">هتستلم بعد العمولة</span><b class="green" id="sell-net">${mid - Math.round(mid * band.fee / 100)} كوين</b></div>
    <label class="field"><span>مدة العرض</span><select id="sell-hours"><option value="24">24 ساعة</option><option value="48">48 ساعة</option><option value="72" selected>72 ساعة</option></select></label>
    <button class="btn primary block" id="sell-go">انشر العرض</button>`);
  const range = document.getElementById('sell-price');
  range.oninput = () => {
    const v = Number(range.value);
    document.getElementById('sell-price-lbl').textContent = v + ' كوين';
    document.getElementById('sell-net').textContent = (v - Math.round(v * band.fee / 100)) + ' كوين';
  };
  document.getElementById('sell-go').onclick = async () => {
    const price = Number(range.value);
    const hours = Number(document.getElementById('sell-hours').value);
    try {
      const r = await api(`/api/cards/${c.id}/sell`, { method: 'POST', body: { price, hours } });
      closeSheet(); toast(r.message); cardsPage();
    } catch (e) { toast(e.message, 'bad'); }
  };
}

function openCraft(cards) {
  const usable = cards.filter(c => c.tradeable && !c.locked);
  if (usable.length < 3) return toast('محتاج 3 كروت على الأقل مش معروضة للبيع', 'bad');
  sheet(`<h3>صنّع كارت</h3>
    <p class="small muted" style="margin:8px 0 14px">اختار 3 كروت + 150 كوين، والنتيجة كارت من تصنيف أعلى. اختار الكروت اللي مش محتاجها.</p>
    <div class="grid three" style="gap:8px">${usable.map(c => `<button class="chip" data-craft="${c.id}" style="flex-direction:column;height:auto;padding:10px 6px">
      <span style="font-size:22px">${c.emoji}</span><span style="font-size:13px">${esc(c.name)}</span></button>`).join('')}</div>
    <button class="btn primary block" style="margin-top:16px" id="craft-go">صنّع</button>`);
  const chosen = new Set();
  modalRoot.querySelectorAll('[data-craft]').forEach(b => b.onclick = () => {
    const id = b.dataset.craft;
    if (chosen.has(id)) { chosen.delete(id); b.classList.remove('active'); }
    else { chosen.add(id); b.classList.add('active'); }
  });
  document.getElementById('craft-go').onclick = async () => {
    if (chosen.size < 3) return toast('اختار 3 كروت', 'bad');
    try {
      const r = await api('/api/cards/craft', { method: 'POST', body: { card_ids: [...chosen] } });
      closeSheet(); toast(r.message); cardsPage();
    } catch (e) { toast(e.message, 'bad'); }
  };
}

/* ---------- السوق ---------- */
async function marketPage(args) {
  const first = args[0] || '';
  if (first && /^\d+$/.test(first)) return marketDetail(Number(first));
  const sub = ['mine', 'watch', 'packages'].includes(first) ? first : 'items';
  app.innerHTML = skeleton();
  const tabs = [['items', 'السوق'], ['mine', 'عروضي'], ['watch', 'متابعاتي'], ['packages', 'الباقات']];
  let body = '';
  if (sub === 'items') {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    const d = await api('/api/market?' + q.toString());
    body = `<div class="searchbar" style="margin-bottom:10px">${ICONS.search}
        <input id="m-search" placeholder="دوّر على كارت" value="${esc(q.get('q') || '')}">
        <button class="btn dark sm" id="m-search-go">دوّر</button></div>
      <div class="chips">
        ${[['', 'الكل'], ['common', 'عادي'], ['rare', 'نادر'], ['epic', 'ملحمي'], ['legendary', 'أسطوري']].map(([v, l]) => `<button class="chip ${(q.get('rarity') || '') === v ? 'active' : ''}" data-r="${v}">${l}</button>`).join('')}
        <button class="chip ${q.get('sort') === 'price_asc' ? 'active' : ''}" data-s="price_asc">أرخص الأول</button>
        <button class="chip ${q.get('sort') === 'rarity' ? 'active' : ''}" data-s="rarity">الأعلى تصنيف</button>
        <button class="chip ${q.get('has_buys') === '1' ? 'active' : ''}" data-b="1">فيه طلبات شراء</button>
      </div>
      ${d.items.length ? `<div class="list">${d.items.map(m => {
      const prev = m.prev_price || m.market_price;
      const chg = prev ? Math.round((m.market_price - prev) / prev * 100) : 0;
      const dir = chg > 0 ? 'up' : chg < 0 ? 'down' : 'flat';
      const spark = (m.spark && m.spark.length > 1) ? m.spark : [prev, m.market_price];
      return `<a class="mrow r-${esc(m.rarity)}" href="#/market/${m.id}">
        <span class="thumb" style="--c1:var(--rc);--c2:#3B3468"><span>${m.emoji || '🃏'}</span><i class="mpw">${m.power}</i></span>
        <span class="mmid"><span class="mname">${esc(m.name)}</span>
          <span class="mmeta"><span class="mtag">${RARITY[m.rarity] || ''}</span><span class="mtag">بيع ${m.sells}</span><span class="mtag">شراء ${m.buys}</span></span></span>
        <span class="mprice"><span class="mp">${m.market_price}<i>كوين</i></span>
          <span class="delta ${dir}">${dir === 'flat' ? '—' : (dir === 'up' ? '▲' : '▼') + ' ' + ltr(Math.abs(chg) + '%')}</span>
          ${sparkline(spark, dir !== 'down')}</span>
      </a>`;
    }).join('')}</div>` : emptyState('🛒', 'السوق فاضي دلوقتي. اعرض كارت من كروتك وابدأ.', 'كروتي', '#/cards')}`;
  } else if (sub === 'mine') {
    const d = await api('/api/market/my/orders');
    const statusLabel = { open: 'نشط', filled: 'اتنفذ', cancelled: 'اتلغى', expired: 'انتهى' };
    body = d.orders.length ? `<div class="list">${d.orders.map(o => `<div class="item">
      <span class="lead">${o.emoji}</span>
      <span class="body"><b>${esc(o.name)} — ${o.side === 'sell' ? 'عرض بيع' : 'طلب شراء'}</b>
      <span>${o.price} كوين · ${statusLabel[o.status] || o.status} · ${fmtShort(o.created_at)}</span></span>
      ${o.status === 'open' ? `<button class="btn ghost sm" data-cancel="${o.id}">إلغاء</button>` : `<span class="trail">${statusLabel[o.status] || ''}</span>`}
    </div>`).join('')}</div>` : emptyState('📄', 'لسه مفيش أوامر. اعرض كارت للبيع أو حط طلب شراء.', 'السوق', '#/market');
    setTimeout(() => app.querySelectorAll('[data-cancel]').forEach(b => b.onclick = async () => {
      try { await api('/api/market/orders/' + b.dataset.cancel, { method: 'DELETE' }); toast('اتلغى الأمر'); marketPage(['mine']); }
      catch (e) { toast(e.message, 'bad'); }
    }));
  } else if (sub === 'watch') {
    const d = await api('/api/market/my/orders');
    const ids = d.watch || [];
    if (!ids.length) body = emptyState('👀', 'متابعاتك فاضية. افتح كارت في السوق واضغط «تابع».', 'السوق', '#/market');
    else {
      const all = await api('/api/market');
      const items = all.items.filter(i => ids.includes(i.id));
      body = `<div class="list">${items.map(m => `<a class="item" href="#/market/${m.id}"><span class="lead">${m.emoji}</span>
        <span class="body"><b>${esc(m.name)}</b><span>${RARITY[m.rarity]} · ${m.sells} عرض بيع</span></span>
        <span class="trail">${m.market_price} كوين</span></a>`).join('')}</div>`;
    }
  } else {
    const d = await api('/api/packages');
    body = `<div class="col">${d.packages.map(p => `<div class="card">
      <div class="row between"><h3>${esc(p.name)}</h3><span class="gold">${p.price_coins} كوين</span></div>
      <p class="small muted" style="margin:6px 0 12px">${p.card_count} كروت، منهم كروت أعلى تصنيف. الباقة بتتفتح على طول.</p>
      <button class="btn primary block" data-buy="${p.id}" data-price="${p.price_coins}" data-name="${esc(p.name)}">اشتري الباقة</button>
    </div>`).join('')}
      <p class="small muted center">الكوينز بتيجي من كود المدرّس. <a href="#/code">عندي كود</a></p></div>`;
    setTimeout(() => app.querySelectorAll('[data-buy]').forEach(b => b.onclick = () => {
      confirmSheet('تأكيد الشراء', `هتشتري «${b.dataset.name}» بـ ${b.dataset.price} كوين. رصيدك الحالي ${d.coins}. تمام؟`, 'اشتري', async () => {
        try { const r = await api('/api/packages/' + b.dataset.buy + '/buy', { method: 'POST' }); toast(r.message); marketPage(['packages']); }
        catch (e) { toast(e.message, 'bad'); }
      });
    }));
  }
  app.innerHTML = `<div class="page">
    <div class="tabs" style="margin:8px 0 12px">${tabs.map(([k, l]) => `<button class="tab ${sub === k ? 'active' : ''}" data-sub="${k}">${l}</button>`).join('')}</div>
    ${body}
  </div>`;
  app.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => go('#/market' + (b.dataset.sub === 'items' ? '' : '/' + b.dataset.sub)));
  const search = document.getElementById('m-search');
  if (search) {
    document.getElementById('m-search-go').onclick = () => {
      const q = new URLSearchParams();
      if (search.value) q.set('q', search.value);
      location.hash = '#/market?' + q.toString();
      render();
    };
    search.onkeydown = (e) => { if (e.key === 'Enter') document.getElementById('m-search-go').click(); };
  }
  app.querySelectorAll('[data-r]').forEach(b => b.onclick = () => {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    if (b.dataset.r) q.set('rarity', b.dataset.r); else q.delete('rarity');
    location.hash = '#/market?' + q.toString(); render();
  });
  app.querySelectorAll('[data-s]').forEach(b => b.onclick = () => {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    q.set('sort', b.dataset.s); location.hash = '#/market?' + q.toString(); render();
  });
  app.querySelectorAll('[data-b]').forEach(b => b.onclick = () => {
    const q = new URLSearchParams(location.hash.split('?')[1] || '');
    if (q.get('has_buys')) q.delete('has_buys'); else q.set('has_buys', '1');
    location.hash = '#/market?' + q.toString(); render();
  });
}

async function marketDetail(defId) {
  app.innerHTML = skeleton();
  const d = await api('/api/market/' + defId);
  const def = d.definition;
  const hist = (d.history || []).map(h => h.price);
  const prices = hist.length ? hist : [d.market.market_price];
  const max = Math.max(...prices), min = Math.min(...prices);
  const pts = prices.map((p, i) => {
    const x = prices.length > 1 ? (i / (prices.length - 1)) * 300 : 150;
    const y = 78 - ((p - min) / Math.max(1, max - min)) * 62;
    return `${x.toFixed(1)},${y.toFixed(1)}`;
  }).join(' ');
  const areaPts = `0,88 ${pts} 300,88`;
  const change = d.market.prev_price ? Math.round((d.market.market_price - d.market.prev_price) / d.market.prev_price * 100) : 0;
  const dir = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
  const owned = d.myCards.filter(c => !c.is_locked);
  app.innerHTML = `<div class="page">
    <a href="#/market" class="small">‹ السوق</a>
    <div class="row between" style="margin:12px 0 10px;gap:10px">
      <div class="row" style="gap:12px;min-width:0">
        <span class="thumb r-${esc(def.rarity)}" style="--c1:var(--rc);--c2:#3B3468;width:54px;height:70px"><span style="font-size:24px">${def.emoji}</span><i class="mpw">${def.power}</i></span>
        <div style="min-width:0"><h2 style="font-size:20px">${esc(def.name)}</h2>
          <span class="small muted">${RARITY[def.rarity]} · قوة ${def.power}</span></div>
      </div>
      <button class="btn ghost sm" id="watch-btn">${d.watching ? '★ متابع' : '☆ تابع'}</button>
    </div>

    <div class="card">
      <div class="row between" style="align-items:flex-end">
        <div><span class="lbl">السعر الحالي</span>
          <div class="row" style="gap:6px;align-items:baseline"><b class="num" style="font-family:var(--font-display);font-size:30px;line-height:1.1">${d.market.market_price}</b>
          <span class="small muted">كوين</span>
          <span class="delta ${dir}" style="font-size:12px;font-weight:800;color:${dir === 'down' ? '#D6405F' : dir === 'up' ? '#149B7C' : 'var(--dim)'}">${dir === 'flat' ? '' : (dir === 'up' ? '▲' : '▼') + ' ' + ltr(Math.abs(change) + '%')}</span></div>
        </div>
        <div style="text-align:end"><span class="lbl">آخر بيعة</span>
          <div><b>${d.market.last_sale_price || '—'}</b></div></div>
      </div>
      <svg class="chart" viewBox="0 0 300 90" preserveAspectRatio="none" aria-label="شارت السعر">
        <defs><linearGradient id="chartFill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#6B57D8" stop-opacity=".32"/><stop offset="1" stop-color="#6B57D8" stop-opacity="0"/></linearGradient></defs>
        <polygon points="${areaPts}" fill="url(#chartFill)"/>
        <polyline points="${pts}" fill="none" stroke="#5B4BC4" stroke-width="2.6" stroke-linejoin="round" stroke-linecap="round"/>
      </svg>
      <div class="row between small muted"><span>${hist.length ? fmtShort(d.history[0].created_at) : 'النهاردة'}</span><span>النهاردة</span></div>
      <div class="grid three" style="margin-top:12px">
        <div class="stat" style="box-shadow:none;border:1px solid var(--line)"><b style="font-size:17px">${d.bestSell != null ? d.bestSell : '—'}</b><span>أرخص عرض</span></div>
        <div class="stat" style="box-shadow:none;border:1px solid var(--line)"><b style="font-size:17px">${d.bestBuy != null ? d.bestBuy : '—'}</b><span>أعلى طلب</span></div>
        <div class="stat" style="box-shadow:none;border:1px solid var(--line)"><b style="font-size:17px">${d.market.last_sale_price || '—'}</b><span>آخر بيعة</span></div>
      </div>
    </div>

    <div class="section"><div class="section-head"><h3>آخر 5 بيعات</h3></div>
      ${d.sales.length ? `<div class="list">${d.sales.map(x => `<div class="item"><span class="lead">💸</span>
        <span class="body"><b>${x.price} كوين</b><span>${fmtShort(x.created_at)}</span></span></div>`).join('')}</div>`
      : `<p class="small muted">لسه مفيش بيعات للكارت ده.</p>`}
    </div>

    <div class="card" style="margin-top:14px"><p class="small muted">السعر المسموح للعرض: من ${d.band.low} لـ ${d.band.high} كوين · العمولة ${d.band.fee}%</p></div>

    <div class="col" style="margin-top:14px">
      <button class="btn primary block" id="buy-btn">${d.bestSell != null ? 'اشتري بـ ' + d.bestSell : 'حط طلب شراء بـ ' + d.market.market_price} كوين</button>
      ${owned.length ? `<button class="btn ghost block" id="sell-owned">اعرض كارت من عندك</button>` : ''}
    </div>
  </div>`;
  document.getElementById('watch-btn').onclick = async () => {
    const r = await api('/api/market/watch/' + defId, { method: 'POST' });
    toast(r.watching ? 'بقى في متابعاتك' : 'شلناه من المتابعات'); marketDetail(defId);
  };
  document.getElementById('buy-btn').onclick = () => {
    const price = d.bestSell || d.market.market_price;
    if (price < d.band.low || price > d.band.high) return toast('مفيش سعر مناسب دلوقتي. جرّب تعمل طلب شراء بسعر في النطاق.', 'bad');
    confirmSheet('تأكيد الشراء', `هتشتري «${esc(def.name)}» بـ ${price} كوين. رصيدك بعد الشراء: ${d.coins - price}. تمام؟`, 'اشتري', async () => {
      try { const r = await api('/api/market/orders', { method: 'POST', body: { side: 'buy', definition_id: defId, price } }); toast(r.message); marketDetail(defId); }
      catch (e) { toast(e.message, 'bad'); }
    });
  };
  const so = document.getElementById('sell-owned');
  if (so) so.onclick = () => {
    const c = owned[0];
    openSellSheet({ id: c.id, name: def.name, marketPrice: d.market.market_price }, { low: d.band.low, high: d.band.high, fee: d.band.fee });
  };
}

/* ---------- الحصص ---------- */
async function sessionsPage() {
  app.innerHTML = skeleton();
  const d = await api('/api/sessions');
  const doneCount = d.sessions.filter(x => !x.locked && x.progress && x.progress.quiz_done_at).length;
  app.innerHTML = `<div class="page">
    <div class="study-head" style="background:linear-gradient(150deg,#fff,#F1EDFC)">
      <span class="sh-ico">📚</span>
      <div class="grow"><span class="lbl">المحاضرات</span><h2>الحصص</h2>
        <p>كل حصة بتفتح اللي بعدها لما تخلّص الملخص والواجب والأسئلة</p></div>
    </div>
    ${d.sessions.length ? `<div class="list">${d.sessions.map(s => {
    const past = new Date(s.starts_at.replace(' ', 'T') + 'Z') < new Date();
    const badge = s.locked ? '<span class="badge bad">مقفولة</span>'
      : s.my_attendance === 'present' ? '<span class="badge ok">حضرت</span>'
        : s.my_attendance === 'absent' ? '<span class="badge bad">غيبت</span>'
          : s.hw_count ? '<span class="badge">مفتوحة</span>' : '';
    return `<a class="item ${s.locked ? 'dim' : ''}" href="#/session/${s.id}">
        <span class="lead">${s.locked ? '🔒' : past ? '✅' : '📅'}</span>
        <span class="body"><b>الحصة ${s.session_no}: ${esc(s.title)}</b>
        <span>${fmtDate(s.starts_at)} ${s.locked ? '· ' + lockReason(s.lock_missing) : past ? '' : '· ' + relTime(s.starts_at)}</span></span>
        <span class="trail">${badge}</span>
      </a>`;
  }).join('')}</div>` : emptyState('📚', 'مفيش حصص متسجلة. أقرب حصة هتظهر هنا.', '', '')}
    <a class="btn ghost block" style="margin-top:16px" href="#/report">📄 تقريري الأسبوعي</a>
  </div>`;
}

function lockReason(missing) {
  const map = { summary: 'الملخص', homework: 'الواجب', quiz: 'أسئلة الحصة' };
  return 'لسه: ' + (missing || []).map(m => map[m] || m).join(' + ');
}

function quizBlock(mode, questions, opts = {}) {
  if (!questions || !questions.length) return '<p class="small muted">مفيش أسئلة في الجزء ده.</p>';
  return `<div class="quiz" data-mode="${mode}">
    ${questions.map((q, i) => `<div class="qcard" data-qid="${q.id}">
      <div class="qhead"><span class="qno">${i + 1}</span><span class="qpts">${q.points || (mode === 'lucky' ? (opts.points || 5) : '')} نقطة</span></div>
      <p class="qtext">${bdi(q.text)}</p>
      <div class="qopts">${q.options.map((o, oi) => `<button class="qopt" data-oi="${oi}">${bdi(o)}</button>`).join('')}</div>
      <p class="qres small" hidden></p>
    </div>`).join('')}
  </div>`;
}

async function sessionPage(id) {
  app.innerHTML = skeleton();
  const d = await api('/api/sessions/' + id);
  const s = d.session;
  if (d.locked) {
    app.innerHTML = `<div class="page">
      <a href="#/sessions" class="small">‹ الحصص</a>
      <div class="card lockcard" style="margin-top:14px">
        <div class="lockico">🔒</div>
        <h2 style="margin:6px 0 8px">الحصة ${s.session_no} لسه مقفولة</h2>
        <p class="small" style="line-height:1.9">لازم تخلّص الحصة ${d.lock.prev ? d.lock.prev.session_no : ''} الأول:
        <b>${lockReason(d.lock.missing)}</b>.</p>
        ${d.lock.prev ? `<a class="btn primary block" style="margin-top:14px" href="#/session/${d.lock.prev.id}">روح للحصة ${d.lock.prev.session_no}</a>` : ''}
      </div>
    </div>`;
    return;
  }
  const pr = d.progress || {};
  const hwDone = d.assignments.some(a => a.my_status);
  const summaryDone = !!pr.summary_read_at;
  const quizDone = !!pr.quiz_done_at;
  app.innerHTML = `<div class="page">
    <a href="#/sessions" class="small">‹ الحصص</a>
    <div class="row between" style="margin:10px 0 4px;align-items:flex-start">
      <h2 style="margin:0">الحصة ${s.session_no}: ${esc(s.title)}</h2>
      ${d.attendance === 'present' ? '<span class="badge ok">حضرت +5</span>' : d.attendance === 'absent' ? '<span class="badge bad">غيبت</span>' : ''}
    </div>
    <p class="muted small">${fmtDate(s.starts_at)}</p>

    <div class="steps">
      <span class="step ${summaryDone ? 'on' : ''}">الملخص</span>
      <span class="step ${hwDone ? 'on' : ''}">الواجب</span>
      <span class="step ${quizDone ? 'on' : ''}">الأسئلة</span>
    </div>

    <div class="card" style="margin-top:14px"><div class="row between"><h3 style="margin:0">ملخص الحصة</h3>
        ${summaryDone ? '<span class="badge ok">خلصته</span>' : '<span class="badge warn">لسه</span>'}</div>
      <p class="small" style="line-height:1.9;white-space:pre-line;margin-top:8px">${esc(s.summary || 'المدرّس هينزّل الملخص بعد الحصة.')}</p>
      ${summaryDone ? '' : '<button class="btn primary block sm" id="sum-btn" style="margin-top:10px">خلصت الملخص ✓</button>'}
    </div>

    <div class="section"><div class="section-head"><h3>الواجب</h3></div>
      ${d.assignments.length ? d.assignments.map(a => `<a class="item" href="#/assignment/${a.id}" style="margin-bottom:8px">
        <span class="lead">📝</span><span class="body"><b>${esc(a.title)}</b>
        <span>بيقفل ${fmtDate(a.closes_at)}</span></span>
        <span class="trail">${a.my_status === 'graded' ? `<span class="badge ok">${a.my_score}/5</span>` : a.my_status ? '<span class="badge warn">اتسلّم</span>' : '<span class="badge">لسه</span>'}</span></a>`).join('')
      : `<p class="small muted">مفيش واجبات على الحصة دي.</p>`}
    </div>

    <div class="section"><div class="section-head"><h3>أسئلة الحصة</h3><span class="small muted">${quizDone ? 'خلصتها ✓' : '٣ أسئلة'}</span></div>
      ${quizBlock('normal', d.questions)}
    </div>

    <div class="section"><div class="section-head"><h3>الدقيقة المحظوظة</h3><span class="small muted">${d.lucky.minutes} دقايق · ${d.lucky.points} نقطة للسؤال</span></div>
      <div class="card lucky" id="lucky-card">
        ${d.lucky.done ? `<p class="small">لعبتها في الحصة دي وجمعت <b>${d.lucky.score}</b> نقطة.</p>`
      : `<p class="small muted">أسئلة سريعة لمدة ${d.lucky.minutes} دقايق. العدّاد بيبدأ أول ما تضغط.</p>
           <button class="btn gold block sm" id="lucky-start" style="margin-top:10px">ابدأ الدقيقة المحظوظة ⏱️</button>`}
        <div id="lucky-body"></div>
      </div>
    </div>

    <div class="section"><div class="section-head"><h3>ضربات الجزاء</h3><span class="small muted">${d.penalty.count} أسئلة · النقط حسب الصعوبة</span></div>
      <div class="card" id="penalty-card">
        ${d.penalty.done ? `<p class="small">خلصتها وجمعت <b>${d.penalty.score}</b> نقطة.</p>`
      : `<p class="small muted">٣ أسئلة سريعة، كل واحد بنقط حسب صعوبته.</p>
           <button class="btn ghost block sm" id="penalty-start" style="margin-top:10px">ابدأ ضربات الجزاء ⚽</button>`}
        <div id="penalty-body"></div>
      </div>
    </div>

    <div class="section"><div class="section-head"><h3>الكود السري</h3><span class="small muted">${d.secret.points} نقطة</span></div>
      <div class="card">
        ${d.secret.done ? '<p class="small">خدت نقط الكود السري في الحصة دي ✓</p>'
      : `<div class="row" style="gap:8px"><input id="secret-code" placeholder="ABC123" dir="ltr" maxlength="8" class="hall-code" style="background:var(--paper-2);color:var(--ink);border-color:var(--line-2)">
           <button class="btn dark" id="secret-btn">ادخل</button></div>
           <p class="small muted" style="margin-top:6px">${d.secret.live ? 'الكود شغال دلوقتي — اكتبه زي ما المدرّس قاله.' : 'الكود بيتفتح وقت الحصة بس.'}</p>`}
      </div>
    </div>

    ${d.certificate ? `<a class="btn gold block" style="margin-top:6px" href="#/certificate/${d.certificate}">🎓 شهادة الحصة</a>` : ''}

    <div class="section"><div class="section-head"><h3>نقاطي في الحصة</h3></div>
      ${d.myPoints.length ? `<div class="list">${d.myPoints.map(p => `<div class="item"><span class="lead">${p.delta > 0 ? '➕' : '➖'}</span>
        <span class="body"><b>${esc(p.reason || p.rule_code)}</b><span>${fmtShort(p.created_at)}</span></span>
        <span class="trail ${p.delta > 0 ? 'green' : 'danger'}">${ltr((p.delta > 0 ? '+' : '') + p.delta)}</span></div>`).join('')}</div>`
      : `<p class="small muted">مفيش نقاط متسجلة في الحصة دي.</p>`}
    </div>
  </div>`;

  const sumBtn = document.getElementById('sum-btn');
  if (sumBtn) sumBtn.onclick = async () => {
    try { await api(`/api/sessions/${id}/summary-read`, { method: 'POST' }); toast('تمام، الملخص خلص'); sessionPage(id); }
    catch (e) { toast(e.message, 'bad'); }
  };

  wireQuiz(app, id, 'normal');
  wireLucky(app, id, d);
  wirePenalty(app, id, d);

  const secretBtn = document.getElementById('secret-btn');
  if (secretBtn) secretBtn.onclick = async () => {
    const code = document.getElementById('secret-code').value.trim();
    if (!code) return toast('اكتب الكود', 'bad');
    try { const r = await api(`/api/sessions/${id}/secret`, { method: 'POST', body: { code } }); toast(`+${r.points} نقطة 🎉`); sessionPage(id); }
    catch (e) { toast(e.message, 'bad'); }
  };
}

function wireQuiz(root, sessionId, mode) {
  root.querySelectorAll(`.quiz[data-mode="${mode}"] .qcard`).forEach(card => {
    const qid = Number(card.dataset.qid);
    card.querySelectorAll('.qopt').forEach(btn => btn.onclick = async () => {
      if (card.dataset.done) return;
      const res = card.querySelector('.qres');
      try {
        const r = await api(`/api/sessions/${sessionId}/quiz`, { method: 'POST', body: { mode, question_id: qid, answer_index: Number(btn.dataset.oi) } });
        card.dataset.done = '1';
        card.querySelectorAll('.qopt').forEach((b, i) => {
          b.disabled = true;
          if (i === r.correct_index) b.classList.add('right');
          else if (b === btn) b.classList.add('wrong');
        });
        res.hidden = false;
        res.className = 'qres small ' + (r.correct ? 'green' : 'danger');
        res.textContent = r.correct ? `صح ✅ +${r.awarded || 0} نقطة` : 'مش صح — الإجابة الصح ملوّنة';
      } catch (e) { toast(e.message, 'bad'); }
    });
  });
}

function wireLucky(root, sessionId, d) {
  const btn = document.getElementById('lucky-start');
  if (!btn) return;
  btn.onclick = async () => {
    try {
      const r = await api(`/api/sessions/${sessionId}/lucky/start`, { method: 'POST' });
      btn.remove();
      const body = document.getElementById('lucky-body');
      body.innerHTML = `<div class="lucky-timer" id="lucky-timer" data-ends="${r.ends_at}">10:00</div>${quizBlock('lucky', r.questions, { points: d.lucky.points })}`;
      wireQuiz(body, sessionId, 'lucky');
      const t = document.getElementById('lucky-timer');
      const tick = () => {
        const left = new Date(t.dataset.ends) - Date.now();
        if (left <= 0) { t.textContent = 'خلص الوقت'; t.classList.add('over'); body.querySelectorAll('.qopt').forEach(b => b.disabled = true); clearInterval(iv); return; }
        const m = Math.floor(left / 60000), sec = Math.floor((left % 60000) / 1000);
        t.textContent = m + ':' + String(sec).padStart(2, '0');
      };
      const iv = setInterval(tick, 500); tick();
    } catch (e) { toast(e.message, 'bad'); }
  };
}

function wirePenalty(root, sessionId) {
  const btn = document.getElementById('penalty-start');
  if (!btn) return;
  btn.onclick = async () => {
    try {
      const r = await api(`/api/sessions/${sessionId}/penalty/start`, { method: 'POST' });
      btn.remove();
      const body = document.getElementById('penalty-body');
      body.innerHTML = quizBlock('penalty', r.questions);
      wireQuiz(body, sessionId, 'penalty');
    } catch (e) { toast(e.message, 'bad'); }
  };
}


/* ---------- التقرير الأسبوعي (قابل للطباعة) ---------- */
async function reportPage(studentId) {
  app.innerHTML = skeleton();
  const q = new URLSearchParams(location.hash.split('?')[1] || '');
  const week = q.get('week') || '0';
  const d = await api('/api/reports/weekly?week=' + encodeURIComponent(week) + (studentId ? '&student=' + studentId : ''));
  const present = d.attendance.filter(a => a.status === 'present').length;
  const absent = d.attendance.filter(a => a.status === 'absent').length;
  const hwDone = d.homework.filter(h => h.status).length;
  app.innerHTML = `<div class="page report">
    <div class="noprint"><a href="#/sessions" class="small">‹ الحصص</a></div>
    <div class="report-head">
      <div><h2 style="margin:0">تقرير أسبوعي</h2>
        <p class="small muted" style="margin:4px 0 0">${fmtShort(d.from)} — ${fmtShort(d.to)}</p></div>
      <div class="report-stamp">دوري البايثون</div>
    </div>
    <div class="card" style="margin-top:12px">
      <div class="row between"><b>${esc(d.student.full_name)}</b><span class="small muted">${d.rankLabel && d.rankLabel.label ? esc(d.rankLabel.label) : ''}</span></div>
      <div class="grid three" style="margin-top:12px">
        <div class="stat"><b class="num">${d.points}</b><span>نقطة الأسبوع</span></div>
        <div class="stat"><b class="num">${d.weekRank || '—'}</b><span>ترتيب الأسبوع</span></div>
        <div class="stat"><b class="num">${d.rank || '—'}</b><span>الترتيب العام</span></div>
      </div>
      <p class="small muted" style="margin-top:10px">إجمالي نقاطك: <b>${d.total}</b> · من ${d.students} طالب</p>
    </div>
    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 8px">الحضور</h3>
      <p class="small">حضرت <b>${present}</b> · غبت <b>${absent}</b></p>
      <div class="list" style="margin-top:8px">${d.attendance.length ? d.attendance.map(a => `<div class="item"><span class="lead">${a.status === 'present' ? '✅' : '❌'}</span>
        <span class="body"><b>الحصة ${a.session_no}: ${esc(a.title)}</b></span>
        <span class="trail">${a.status === 'present' ? 'حاضر' : 'غايب'}</span></div>`).join('') : '<p class="small muted">مفيش حصص في الأسبوع ده.</p>'}</div>
    </div>
    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 8px">الواجبات</h3>
      <p class="small">سلّمت <b>${hwDone}</b> من <b>${d.homework.length}</b></p>
      <div class="list" style="margin-top:8px">${d.homework.length ? d.homework.map(h => `<div class="item"><span class="lead">${h.status ? '📝' : '⭕'}</span>
        <span class="body"><b>${esc(h.title)}</b></span>
        <span class="trail">${h.score != null ? h.score + '/5' : h.status ? 'اتسلّم' : 'لسه'}</span></div>`).join('') : '<p class="small muted">مفيش واجبات.</p>'}</div>
    </div>
    <div class="card" style="margin-top:12px">
      <h3 style="margin:0 0 8px">حركة النقاط</h3>
      ${d.events.length ? `<div class="list">${d.events.map(e => `<div class="item"><span class="lead">${e.delta > 0 ? '➕' : '➖'}</span>
        <span class="body"><b>${esc(e.reason || e.rule_code)}</b><span>${fmtShort(e.created_at)}</span></span>
        <span class="trail ${e.delta > 0 ? 'green' : 'danger'}">${ltr((e.delta > 0 ? '+' : '') + e.delta)}</span></div>`).join('')}</div>`
      : '<p class="small muted">مفيش حركة نقاط في الأسبوع ده.</p>'}
    </div>
    <div class="noprint" style="display:flex;gap:10px;margin-top:14px">
      <button class="btn primary grow" onclick="window.print()">🖨️ اطبع التقرير</button>
      <a class="btn ghost grow" href="#/report?week=${Number(week) + 1}">الأسبوع اللي فات</a>
    </div>
  </div>`;
}

/* ---------- شهادة الحصة ---------- */
async function certificatePage(code) {
  app.innerHTML = skeleton();
  const d = await api('/api/certificate/' + code);
  const c = d.certificate;
  app.innerHTML = `<div class="page">
    <div class="noprint"><a href="#/sessions" class="small">‹ الحصص</a></div>
    <div class="certificate" style="margin-top:12px">
      <div class="cert-in">
        <div class="cert-top">دوري البايثون</div>
        <h2 class="cert-title">شهادة حضور</h2>
        <p class="cert-line">بنشهد إن</p>
        <div class="cert-name">${esc(c.full_name)}</div>
        <p class="cert-line">حضر الحصة <b>${c.session_no}</b> — ${esc(c.title)}</p>
        <p class="cert-line small">${fmtDate(c.starts_at)}</p>
        <div class="cert-foot"><span>${esc(c.group_name || '')}</span><span dir="ltr">${esc(c.code)}</span></div>
      </div>
    </div>
    <button class="btn primary block noprint" style="margin-top:14px" onclick="window.print()">🖨️ اطبع الشهادة</button>
  </div>`;
}

async function assignmentPage(id) {
  app.innerHTML = skeleton();
  const d = await api('/api/assignments/' + id);
  const a = d.assignment;
  const sub = d.submission;
  const draftKey = 'ppl-draft-' + id;
  app.innerHTML = `<div class="page">
    <a href="#/sessions" class="small">‹ الحصص</a>
    <h2 style="margin:10px 0 4px">${esc(a.title)}</h2>
    <p class="muted small">${esc(a.session_title || '')}</p>
    <div class="card" style="margin-top:14px">
      <p class="small" style="line-height:1.9">${bdi(a.body || '')}</p>
      <div class="row between small muted" style="margin-top:12px">
        <span>بيفتح ${fmtDate(a.opens_at)}</span><span>بيقفل ${fmtDate(a.closes_at)}</span></div>
      <p class="small ${new Date(a.closes_at.replace(' ', 'T') + 'Z') < new Date() ? 'danger' : 'green'}" style="margin-top:8px">
        ${new Date(a.closes_at.replace(' ', 'T') + 'Z') < new Date() ? 'الواجب اتقفل' : relTime(a.closes_at) + ' على القفل'}</p>
    </div>
    ${sub ? `<div class="card" style="margin-top:16px">
        <h3>${sub.status === 'graded' ? 'اتصحح ✅' : 'استلمنا واجبك ✅'}</h3>
        <p class="small muted" style="margin:6px 0 10px">${sub.status === 'graded' ? `درجتك ${sub.score} من ${a.max_points}` : 'هيتصحح قبل الحصة الجاية'}</p>
        <pre style="white-space:pre-wrap;font-family:inherit;font-size:15px;background:var(--bg);padding:12px;border-radius:12px">${esc(sub.content)}</pre>
      </div>`
    : `<div class="card" style="margin-top:16px">
        <label class="field"><span>إجابتك</span>
          <textarea id="ans" placeholder="اكتب الكود أو الشرح هنا...">${esc(localStorage.getItem(draftKey) || '')}</textarea></label>
        <p class="small muted" id="save-hint">الحفظ التلقائي شغّال</p>
        <button class="btn primary block" id="submit-btn" style="margin-top:12px">سلّم الواجب</button>
      </div>`}
  </div>`;
  const ta = document.getElementById('ans');
  if (ta) {
    let t = null;
    ta.oninput = () => {
      clearTimeout(t);
      t = setTimeout(() => {
        localStorage.setItem(draftKey, ta.value);
        const h = document.getElementById('save-hint');
        if (h) h.textContent = 'اتحفظ ✓';
      }, 800);
    };
    document.getElementById('submit-btn').onclick = () => {
      if (ta.value.trim().length < 5) return toast('اكتب إجابتك الأول', 'bad');
      confirmSheet('تسليم الواجب', 'مش هتقدر تعدّل بعد التسليم إلا لو المدرّس سمح. تمام؟', 'سلّم', async () => {
        try {
          const r = await api(`/api/assignments/${id}/submit`, { method: 'POST', body: { content: ta.value } });
          localStorage.removeItem(draftKey);
          toast(r.message); assignmentPage(id);
        } catch (e) { toast(e.message, 'bad'); }
      });
    };
  }
}

/* ---------- حسابي ---------- */
async function profilePage() {
  app.innerHTML = skeleton();
  const d = await api('/api/me');
  const u = d.user;
  app.innerHTML = `<div class="page">
    <div class="home-head">
      ${rankRing(u.rank, u.avatar)}
      <div class="hh-info"><span class="lbl">حسابي</span>
        <h2 style="font-size:20px">${esc(u.name)}</h2>
        <div class="row" style="gap:7px;margin-top:5px;flex-wrap:wrap">${rankBadge(u.rank)}<span class="small muted">${esc(u.group || '')}</span></div>
        <span class="hh-sub">${u.points} نقطة · ${u.coins} كوين</span>
      </div>
    </div>
    <div class="list">
      <a class="item" href="#/study"><span class="lead">📚</span><span class="body"><b>عالم المحاضرات</b><span>حصص، واجبات، حضور ودرجات</span></span><span class="trail">›</span></a>
      <a class="item" href="#/home"><span class="lead">🎮</span><span class="body"><b>عالم اللعبة</b><span>كروت، سوق، ماتشات ورانك</span></span><span class="trail">›</span></a>
      <button class="item" id="sound-toggle"><span class="lead" id="sound-ico">${SND.on ? '🔊' : '🔇'}</span><span class="body"><b>الأصوات</b><span>نغمة صغيرة عند الفوز والخسارة</span></span><span class="trail" id="sound-state">${SND.on ? 'شغال' : 'مقفول'}</span></button>
      <button class="item" id="edit-avatar"><span class="lead">🙂</span><span class="body"><b>اسمي وصورتي</b><span>${esc(u.name)}</span></span><span class="trail">›</span></button>
      <button class="item" id="pw"><span class="lead">🔒</span><span class="body"><b>كلمة السر</b><span>لو نسيتها كلّم المدرّس</span></span><span class="trail">›</span></button>
      <a class="item" href="#/notifications"><span class="lead">🔔</span><span class="body"><b>إشعاراتي</b><span>واجبات، ماتشات، كروت</span></span><span class="trail">›</span></a>
      <a class="item" href="#/privacy"><span class="lead">🛡️</span><span class="body"><b>خصوصيتي</b><span>مين بيشوف بياناتك</span></span><span class="trail">›</span></a>
      <button class="item" id="help"><span class="lead">❓</span><span class="body"><b>مساعدة</b><span>إزاي تلعب وتكسب</span></span><span class="trail">›</span></button>
      <button class="item" id="logout"><span class="lead">🚪</span><span class="body"><b>خروج</b><span>تسجيل الخروج من حسابك</span></span><span class="trail">›</span></button>
    </div>
    ${u.role !== 'student' ? `<a class="btn gold block" href="#/admin" style="margin-top:18px">لوحة الأدمن</a>` : ''}
    <p class="small muted center" style="margin-top:18px">دوري البايثون · نسخة 1.0</p>
  </div>`;
  document.getElementById('sound-toggle').onclick = () => {
    const on = toggleSound();
    document.getElementById('sound-ico').textContent = on ? '🔊' : '🔇';
    document.getElementById('sound-state').textContent = on ? 'شغال' : 'مقفول';
    if (on) beep('ok');
  };
  document.getElementById('edit-avatar').onclick = () => {
    sheet(`<h3>اختار أفاتارك</h3><div class="grid" style="grid-template-columns:repeat(5,1fr);gap:10px;margin-top:14px">
      ${['🙂', '🦊', '🐼', '🦁', '🐧', '🐨', '🦉', '🐯', '🐸', '🐺', '🦄', '🐙'].map(a => `<button class="btn ghost" data-av="${a}" style="font-size:26px">${a}</button>`).join('')}</div>`);
    modalRoot.querySelectorAll('[data-av]').forEach(b => b.onclick = async () => {
      const r = await api('/api/me/avatar', { method: 'POST', body: { avatar: b.dataset.av } });
      S.user = r.user; closeSheet(); toast('اتغيّر الأفاتار'); profilePage();
    });
  };
  document.getElementById('pw').onclick = () => sheet(`<h3>كلمة السر</h3><p class="small muted" style="margin:10px 0 16px">كلمة السر بتتغير عن طريق المدرّس. كلّمه في الحصة وهو هيعملك واحدة جديدة.</p><button class="btn ghost block" onclick="document.getElementById('modal-root').innerHTML=''">تمام</button>`);
  document.getElementById('help').onclick = () => sheet(`<h3>مساعدة سريعة</h3>
    <div class="col small" style="margin:12px 0 16px;line-height:1.9">
      <p>• <b>النقاط</b> بتيجي من الحضور والواجبات والأسئلة في الحصة، والغياب بينقص.</p>
      <p>• <b>الكوينز</b> بتيجي من كود المدرّس أو مكافآت الأماكن، وبتشتري بيها كروت.</p>
      <p>• <b>الماتش</b>: تختار مكان، وتعمل غرفة، وتبعت الكود لصاحبك.</p>
      <p>• لو حصلت مشكلة في الدخول، كلّم المدرّس.</p></div>
    <button class="btn primary block" onclick="document.getElementById('modal-root').innerHTML=''">تمام</button>`);
  document.getElementById('logout').onclick = () => confirmSheet('خروج', 'هتخرج من حسابك على الجهاز ده.', 'خروج', async () => {
    await api('/api/auth/logout', { method: 'POST' });
    S.user = null; go('#/'); render();
  }, true);
}

/* ---------- المحفظة والأكواد ---------- */
async function walletPage() {
  app.innerHTML = skeleton();
  const d = await api('/api/wallet');
  app.innerHTML = `<div class="page">
    <h2 style="margin:8px 0 12px">محفظتي</h2>
    <div class="card center">
      <div class="muted small">كوينزي</div>
      <div style="font-size:44px;font-weight:900;color:var(--gold)">${d.balance}</div>
      ${d.held ? `<div class="small muted">محجوز في طلبات شراء: ${d.held}</div>` : ''}
      <a class="btn primary block" href="#/code" style="margin-top:14px">عندي كود</a>
    </div>
    <div class="section"><div class="section-head"><h3>سجل الحركات</h3></div>
      ${d.transactions.length ? `<div class="list">${d.transactions.map(t => `<div class="item">
        <span class="lead">${t.delta > 0 ? '➕' : '➖'}</span>
        <span class="body"><b>${esc(t.note || t.kind)}</b><span>${fmtShort(t.created_at)}</span></span>
        <span class="trail ${t.delta > 0 ? 'green' : 'danger'}">${ltr((t.delta > 0 ? '+' : '') + t.delta)}</span></div>`).join('')}</div>`
      : emptyState('💸', 'لسه مفيش حركات. أول بيع أو شراء هيظهر هنا.', '', '')}
    </div>
  </div>`;
}

async function codePage() {
  app.innerHTML = `<div class="page" style="max-width:480px;margin:20px auto">
    <a href="#/wallet" class="small">‹ محفظتي</a>
    <h2 style="margin:10px 0 4px">عندي كود</h2>
    <p class="muted small" style="margin-bottom:16px">اكتب الكود اللي المدرّس إداه لك.</p>
    <div class="card">
      <input id="code-input" placeholder="PPL-XXXX-XXXX" dir="ltr" style="text-align:center;font-size:22px;letter-spacing:2px;text-transform:uppercase;min-height:64px">
      <button class="btn primary block" id="code-go" style="margin-top:14px">استخدم الكود</button>
      <p class="hint center">الكود بيجي من المدرّس. لو معندكش، كلّمه في الحصة.</p>
    </div>
  </div>`;
  const input = document.getElementById('code-input');
  const go = async () => {
    const code = input.value.trim();
    if (!code) return toast('اكتب الكود الأول', 'bad');
    const btn = document.getElementById('code-go');
    btn.disabled = true;
    try {
      const r = await api('/api/codes/redeem', { method: 'POST', body: { code } });
      toast(r.message);
      sheet(`<div class="center"><div style="font-size:44px">🎉</div><h3 style="margin:10px 0">اتضاف ${r.coins} كوين لمحفظتك</h3>
        <p class="muted small">رصيدك بقى ${r.balance} كوين</p>
        <a class="btn primary block" href="#/market" style="margin-top:16px">شوف السوق</a></div>`);
    } catch (e) { toast(e.message, 'bad'); btn.disabled = false; }
  };
  document.getElementById('code-go').onclick = go;
  input.onkeydown = e => { if (e.key === 'Enter') go(); };
  input.focus();
}

/* ---------- الترتيب والنقاط ---------- */
async function leaderboardPage() {
  app.innerHTML = skeleton();
  const period = (location.hash.split('?')[1] || 'term=term').replace('period=', '').split('&')[0] || 'term';
  const d = await api('/api/leaderboard?period=' + period);
  app.innerHTML = `<div class="page">
    <h2 style="margin:8px 0 12px">ترتيبي</h2>
    <div class="tabs" style="margin-bottom:14px">
      ${[['week', 'الأسبوع'], ['month', 'الشهر'], ['term', 'الترم']].map(([k, l]) => `<button class="tab ${period === k ? 'active' : ''}" data-p="${k}">${l}</button>`).join('')}
    </div>
    ${d.me ? `<div class="card" style="border-color:rgba(43,224,139,.4)">
      <div class="row between"><div><b>${esc(d.me.full_name)}</b><div class="small muted">مركزي</div></div>
      <div style="text-align:end"><b style="font-size:22px">#${d.me.position}</b><div class="small muted">${d.me.points} نقطة</div></div></div>
    </div>` : ''}
    <div class="list" style="margin-top:14px">
      ${d.rows.slice(0, 40).map(r => `<div class="item" style="${r.isMe ? 'border-color:rgba(43,224,139,.5)' : ''}">
        <span class="lead">${r.position <= 3 ? ['🥇', '🥈', '🥉'][r.position - 1] : r.position}</span>
        <span class="body"><b style="${r.isMe ? 'color:var(--primary)' : ''}">${esc(r.full_name)}</b>
        <span>${r.avatar} ${esc(r.rank.label)}</span></span>
        <span class="trail">${r.points} نقطة</span></div>`).join('')}
    </div>
  </div>`;
  app.querySelectorAll('[data-p]').forEach(b => b.onclick = () => { location.hash = '#/leaderboard?period=' + b.dataset.p; render(); });
}

async function pointsPage() {
  app.innerHTML = skeleton();
  const d = await api('/api/points');
  app.innerHTML = `<div class="page">
    <a href="#/home" class="small">‹ الرئيسية</a>
    <h2 style="margin:10px 0 4px">سجل نقاطي</h2>
    <p class="muted small" style="margin-bottom:14px">المجموع: <b class="green">${d.total}</b> نقطة</p>
    ${d.events.length ? `<div class="list">${d.events.map(e => `<div class="item">
      <span class="lead">${e.delta > 0 ? '➕' : '➖'}</span>
      <span class="body"><b>${esc(e.reason || e.rule_code)}</b><span>${fmtShort(e.created_at)}</span></span>
      <span class="trail ${e.delta > 0 ? 'green' : 'danger'}">${ltr((e.delta > 0 ? '+' : '') + e.delta)}</span></div>`).join('')}</div>`
    : emptyState('📈', 'لسه مفيش نقاط. احضر أول حصة وهتبدأ تجمع.', '', '')}
  </div>`;
}

async function notificationsPage() {
  app.innerHTML = skeleton();
  const d = await api('/api/notifications');
  await api('/api/notifications/read', { method: 'POST' });
  app.innerHTML = `<div class="page">
    <a href="#/profile" class="small">‹ حسابي</a>
    <h2 style="margin:10px 0 14px">إشعاراتي</h2>
    ${d.notifications.length ? `<div class="list">${d.notifications.map(n => `<div class="item">
      <span class="lead">${n.is_read ? '•' : '🔵'}</span>
      <span class="body"><b>${esc(n.title)}</b><span>${esc(n.body || '')} · ${fmtShort(n.created_at)}</span></span></div>`).join('')}</div>`
    : emptyState('🔔', 'مفيش إشعارات دلوقتي.', '', '')}
  </div>`;
}

async function privacyPage() {
  app.innerHTML = `<div class="page" style="max-width:640px;margin:0 auto">
    <a href="#/profile" class="small">‹ حسابي</a>
    <h2 style="margin:10px 0 14px">الخصوصية</h2>
    <div class="card col small" style="line-height:1.9">
      <p><b>بنجمع إيه؟</b> اسمك، إيميلك، تاريخ ميلادك، ونتايجك في الدوري (نقاط، كروت، ماتشات). مفيش أرقام كروت ولا بيانات دفع.</p>
      <p><b>ليه؟</b> عشان المدرّس يتابع حضورك وواجباتك، وعشان تشوف نقاطك وترتيبك.</p>
      <p><b>مين بيشوفه؟</b> المدرّس، وأنت. ترتيب المجموعة بيظهر لزمايلك باسمك ونقاطك بس، من غير إيميل ولا تاريخ ميلاد.</p>
      <p><b>إزاي يتشال؟</b> اطلب من المدرّس حذف حسابك، وهو هيحذف بياناتك ويسيب سجل الأكواد اللي استخدمتها للمحاسبة بس.</p>
      <p><b>موافقة ولي الأمر:</b> أي حساب تحت 15 سنة بياخد موافقة ولي أمر مكتوبة، وبنحفظ نصها وتاريخها.</p>
    </div>
  </div>`;
}

/* ---------- الأماكن (شاشة عالم اللعبة) ---------- */
const VENUE_SLUGS = { 'القاهرة': 'cairo', 'باريس': 'paris', 'لندن': 'london', 'دبي': 'dubai', 'روما': 'rome', 'سيدني': 'sydney', 'نيويورك': 'newyork', 'طوكيو': 'tokyo', 'ريو': 'rio', 'لاس فيجاس': 'vegas' };
const HALL_LATIN = { cairo: 'CAIRO KASBAH', paris: 'PARIS PALAIS', london: 'LONDON PALACE', dubai: 'DUBAI MARINA', rome: 'ROME COLOSSEUM', sydney: 'SYDNEY HARBOUR', newyork: 'NEW YORK PLAZA', tokyo: 'TOKYO TEMPLE', rio: 'RIO CARNAVAL', vegas: 'LAS VEGAS STRIP' };
const VENUE_EMOJI = { cairo: '🏛️', alex: '🌊', dubai: '🏙️', london: '🌫️', tokyo: '🗼', vegas: '🎰' };

const nf = (n) => new Intl.NumberFormat('en-US').format(Math.max(0, Math.round(Number(n) || 0)));
function cdText(ms) {
  if (!isFinite(ms) || ms <= 0) return L('خلص', 'Ended');
  const m = Math.max(1, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
  if (I18N.lang === 'en') {
    if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
    if (h > 0) return mi > 0 ? `${h}h ${mi}m` : `${h}h`;
    return `${mi}m`;
  }
  const dayW = d === 1 ? 'يوم' : d === 2 ? 'يومين' : `${d} يوم`;
  if (d > 0) return h > 0 ? `${dayW} ${h} ساعة` : dayW;
  if (h > 0) return mi > 0 ? `${h} ساعة ${mi} دقيقة` : `${h} ساعة`;
  return `${mi} دقيقة`;
}
function cdShort(ms) {
  if (!isFinite(ms) || ms <= 0) return L('جاهز', 'Ready');
  const m = Math.max(1, Math.floor(ms / 60000)), d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), mi = m % 60;
  if (I18N.lang === 'en') {
    if (d > 0) return h > 0 ? `${d}d ${h}h` : `${d}d`;
    if (h > 0) return mi > 0 ? `${h}h ${mi}m` : `${h}h`;
    return `${mi}m`;
  }
  if (d > 0) return h > 0 ? `${d} يوم ${h} ساعة` : (d === 1 ? 'يوم' : d === 2 ? 'يومين' : `${d} يوم`);
  if (h > 0) return mi > 0 ? `${h} ساعة ${mi} دقيقة` : `${h} ساعة`;
  return `${mi} دقيقة`;
}

/* كورة بلياردو SVG — بتتعرض على كل الأجهزة مهما كان الإيموجي */
let PBALL_SEQ = 0;
function poolBall(n, accent) {
  const id = 'pb' + (++PBALL_SEQ);
  return `<svg viewBox="0 0 64 64" class="pball" aria-hidden="true">
    <defs><radialGradient id="${id}" cx=".34" cy=".28" r=".78">
      <stop offset="0" stop-color="#fff" stop-opacity=".8"/><stop offset=".42" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/>
    </radialGradient></defs>
    <circle cx="32" cy="36" r="24" fill="#000" opacity=".32"/>
    <circle cx="32" cy="31" r="24" fill="${accent || '#E8A63C'}"/>
    <circle cx="32" cy="31" r="24" fill="url(#${id})"/>
    <circle cx="32" cy="31" r="11.5" fill="#FCF8EE"/>
    <text x="32" y="37" text-anchor="middle" font-size="15" font-weight="800" font-family="Arial, Helvetica, sans-serif" fill="#1B1B1B">${n}</text>
  </svg>`;
}

/* معلم كل مدينة — بدل أي كرة */
function venueLandmark(slug) {
  const g = 'lm' + String(slug).replace(/[^a-z]/gi, '');
  const grad = `<defs><linearGradient id="${g}" x1="0" y1="0" x2="0" y2="1">
      <stop offset="0" stop-color="#FFEECB"/><stop offset=".5" stop-color="#EAB96C"/><stop offset="1" stop-color="#9C6B26"/>
    </linearGradient></defs>`;
  const ink = '#1A0E08';
  const shapes = {
    // القاهرة: هرمين + شمس + خط الأفق
    cairo: `<circle cx="40" cy="16" r="6" fill="#FFD98E" opacity=".95"/>
      <path d="M6 48 L26 14 L46 48 Z" fill="url(#${g})" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M26 14 L31 24 L21 24 Z" fill="#FFE9C0" opacity=".55"/>
      <path d="M34 48 L46 26 L56 48 Z" fill="url(#${g})" opacity=".8" stroke="${ink}" stroke-width="1"/>
      <rect x="2" y="47" width="54" height="3" rx="1.5" fill="#FFD98E" opacity=".5"/>`,
    // الإسكندرية: الفنار/القلعة
    alex: `<path d="M20 50 L23 22 H37 L40 50 Z" fill="url(#${g})" stroke="${ink}" stroke-width="1.2"/>
      <path d="M24 22 L26 12 H34 L36 22 Z" fill="url(#${g})" stroke="${ink}" stroke-width="1.2"/>
      <path d="M26 12 q4 -6 8 0" fill="#FFD98E"/>
      <circle cx="30" cy="30" r="3" fill="${ink}" opacity=".55"/>
      <rect x="27" y="38" width="6" height="9" rx="1" fill="${ink}" opacity=".45"/>
      <rect x="12" y="49" width="36" height="4" rx="2" fill="#FFD98E" opacity=".45"/>`,
    // دبي: برج مدبب
    dubai: `<path d="M30 6 L34 26 L36 50 H24 L26 26 Z" fill="url(#${g})" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M30 6 L31.5 16 L28.5 16 Z" fill="#FFE9C0"/>
      <path d="M18 50 L21 30 L24 50 Z" fill="url(#${g})" opacity=".65"/>
      <path d="M42 50 L39 34 L36 50 Z" fill="url(#${g})" opacity=".65"/>
      <rect x="10" y="50" width="40" height="3" rx="1.5" fill="#FFD98E" opacity=".45"/>`,
    // لندن: بيج بن بساعة ومدخل
    london: `<path d="M24 50 V18 h12 v32 Z" fill="url(#${g})" stroke="${ink}" stroke-width="1.2"/>
      <path d="M22 18 L30 8 L38 18 Z" fill="url(#${g})" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M30 8 V4" stroke="#FFD98E" stroke-width="1.6"/>
      <circle cx="30" cy="26" r="5.4" fill="#FFF7E4" stroke="${ink}" stroke-width="1.2"/>
      <path d="M30 26 V22.6 M30 26 L33 27.4" stroke="${ink}" stroke-width="1.3" stroke-linecap="round"/>
      <rect x="27.5" y="36" width="5" height="10" rx="2" fill="${ink}" opacity=".5"/>
      <rect x="14" y="49" width="32" height="4" rx="2" fill="#FFD98E" opacity=".45"/>`,
    // طوكيو: برج شبكي
    tokyo: `<path d="M30 6 L40 50 H20 Z" fill="url(#${g})" stroke="${ink}" stroke-width="1.2" stroke-linejoin="round"/>
      <path d="M25 22 H35 M23 32 H37 M21 42 H39" stroke="${ink}" stroke-width="1.6" opacity=".65"/>
      <path d="M30 6 V50" stroke="${ink}" stroke-width="1" opacity=".4"/>
      <circle cx="30" cy="5" r="2.2" fill="#FFD98E"/>
      <rect x="14" y="49" width="32" height="4" rx="2" fill="#FFD98E" opacity=".45"/>`,
    // لاس فيجاس: لافتة نيون
    vegas: `<rect x="10" y="14" width="36" height="20" rx="4" fill="url(#${g})" stroke="${ink}" stroke-width="1.2"/>
      <path d="M18 22 l4 0 l-2 -5 z M27 22 l4 0 l-2 -5 z M36 22 l4 0 l-2 -5 z" fill="#FFD98E"/>
      <path d="M18 34 V50 M38 34 V50" stroke="url(#${g})" stroke-width="3" stroke-linecap="round"/>
      <rect x="12" y="48" width="32" height="4" rx="2" fill="#FFD98E" opacity=".45"/>`
  };
  return `<svg viewBox="0 0 60 56" class="landmark" aria-hidden="true">${grad}${shapes[slug] || shapes.cairo}</svg>`;
}

/* مشهد القاعة: وهج، أشخاص، أرضية — من غير ترابيزة */
function hallScene(slug, accent) {
  const g = 'h' + String(slug).replace(/[^a-z]/gi, '');
  const A = accent || '#FF7A45';
  const rays = [];
  for (let i = 0; i < 18; i++) {
    const a = (-90 + (i - 9) * 10) * Math.PI / 180;
    const w = 0.055;
    const x1 = 210 + Math.tan(a - w) * 420, x2 = 210 + Math.tan(a + w) * 420;
    rays.push(`<path d="M210 200 L${x1.toFixed(0)} -20 L${x2.toFixed(0)} -20 Z" fill="${A}" opacity="${(0.10 + (i % 3) * 0.05).toFixed(2)}"/>`);
  }
  const figure = (x, s, o) => `<g opacity="${o}" filter="url(#bl${g})" transform="translate(${x},0) scale(${s})">
      <circle cx="0" cy="300" r="15" fill="#150A0C"/>
      <path d="M-24 470 L-19 322 Q0 306 19 322 L24 470 Z" fill="#150A0C"/>
      <path d="M-30 330 L-14 312 M30 330 L14 312" stroke="#150A0C" stroke-width="7" stroke-linecap="round"/>
    </g>`;
  const lightBeam = (x, w, o) => `<path d="M${x} 0 L${x + w} 0 L${x + w + 90} 700 L${x - 90} 700 Z" fill="#fff" opacity="${o}"/>`;
  return `<svg class="hall-svg" viewBox="0 0 420 820" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
    <defs>
      <linearGradient id="wall${g}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#150A0D"/><stop offset=".38" stop-color="#43120F"/><stop offset=".72" stop-color="#1C0909"/><stop offset="1" stop-color="#0A0507"/>
      </linearGradient>
      <radialGradient id="glow${g}" cx=".5" cy=".5" r=".5">
        <stop offset="0" stop-color="${A}" stop-opacity=".9"/><stop offset=".45" stop-color="${A}" stop-opacity=".35"/><stop offset="1" stop-color="${A}" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="floor${g}" x1="0" y1="640" x2="0" y2="820" gradientUnits="userSpaceOnUse">
        <stop offset="0" stop-color="#2A1116"/><stop offset="1" stop-color="#0A0507"/>
      </linearGradient>
      <radialGradient id="felt${g}" cx=".5" cy=".42" r=".72">
        <stop offset="0" stop-color="#2FAE72"/><stop offset=".62" stop-color="#14724A"/><stop offset="1" stop-color="#0A3F2A"/>
      </radialGradient>
      <linearGradient id="rail${g}" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#8B5727"/><stop offset=".35" stop-color="#5A3315"/><stop offset="1" stop-color="#2A1608"/>
      </linearGradient>
      <radialGradient id="feltVig${g}" cx=".5" cy=".45" r=".72">
        <stop offset=".35" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".6"/>
      </radialGradient>
      <radialGradient id="ballSh${g}" cx=".34" cy=".3" r=".8">
        <stop offset="0" stop-color="#fff" stop-opacity=".55"/><stop offset=".5" stop-color="#fff" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/>
      </radialGradient>
      <radialGradient id="vig${g}" cx=".5" cy=".45" r=".8">
        <stop offset=".45" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".72"/>
      </radialGradient>
      <filter id="bl${g}" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation="5"/></filter>
      <filter id="bl2${g}" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation="16"/></filter>
      <filter id="gr${g}" x="0" y="0" width="100%" height="100%">
        <feTurbulence type="fractalNoise" baseFrequency=".85" numOctaves="3" stitchTiles="stitch"/>
        <feColorMatrix type="saturate" values="0"/>
      </filter>
    </defs>
    <rect width="420" height="820" fill="url(#wall${g})"/>
    <g filter="url(#bl2${g})">${rays.join('')}</g>
    <ellipse cx="210" cy="150" rx="260" ry="230" fill="url(#glow${g})" opacity=".72"/>
    <g opacity=".5" filter="url(#bl2${g})">
      <rect x="26" y="96" width="6" height="210" fill="${A}" opacity=".35"/>
      <rect x="388" y="96" width="6" height="210" fill="${A}" opacity=".35"/>
      <rect x="120" y="60" width="3" height="180" fill="#FFE3C0" opacity=".22"/>
      <rect x="300" y="60" width="3" height="180" fill="#FFE3C0" opacity=".22"/>
    </g>
    <ellipse cx="210" cy="520" rx="260" ry="90" fill="#000" opacity=".55" filter="url(#bl2${g})"/>
    ${figure(52, 1.12, 0.8)}${figure(100, 0.92, 0.55)}${figure(354, 1.1, 0.78)}${figure(396, 0.9, 0.5)}
    <g opacity=".85">
      <ellipse cx="210" cy="700" rx="260" ry="120" fill="#000" opacity=".55" filter="url(#bl2${g})"/>
      <rect x="0" y="640" width="420" height="180" fill="url(#floor${g})"/>
      <ellipse cx="210" cy="655" rx="200" ry="34" fill="#fff" opacity=".07" filter="url(#bl2${g})"/>
    </g>
    <rect width="420" height="820" fill="url(#vig${g})"/>
    <rect width="420" height="820" filter="url(#gr${g})" opacity=".10"/>
  </svg>`;
}

async function venuesPage() {
  app.innerHTML = skeleton('list');
  const d = await api('/api/venues');
  const u = S.user || {};
  const slugOf = (v) => v.slug || VENUE_SLUGS[v.name] || 'cairo';
  const feat = d.venues.find(v => v.id === d.featured_id) || d.venues[0];
  const others = d.venues.filter(v => v.id !== feat.id);
  const pct = feat.nextReward ? Math.min(100, Math.round((feat.wins / feat.nextReward.threshold) * 100)) : 100;
  const boxLabel = { daily: 'بوكس اليوم', weekly: 'بوكس الأسبوع', event: 'بوكس الإيفنت' };
  const boxIco = { daily: '🎁', weekly: '🏆', event: '🎟️' };

  app.innerHTML = `<div class="page hall">
    <div class="hall-art">${hallScene(slugOf(feat), feat.accent_color)}</div>
    <div class="hall-in">
      <div class="hud">
        <a class="hud-pill" href="#/wallet"><span class="hud-ic">🪙</span><b class="num">${nf(d.coins)}</b><span class="hud-plus">+</span></a>
        <a class="hud-pill" href="#/points"><span class="hud-ic">⭐</span><b class="num">${nf(d.points)}</b></a>
        <span class="hud-season"><span class="hud-ic">🏁</span><b class="num" data-ends="${d.season_ends_at}">${cdShort(new Date(d.season_ends_at) - Date.now())}</b></span>
        ${langToggleHTML()}
        <a class="hud-av" href="#/profile" aria-label="حسابي">${esc(u.avatar || '🙂')}</a>
      </div>

      <section class="evt">
        <span class="evt-kick">${L('حدث الأسبوع', 'Event of the week')} · ${nf(feat.players_online)} ${I18N.lang === 'en' ? (feat.players_online === 1 ? 'player' : 'players') : (feat.players_online === 1 ? 'لاعب' : 'لاعبين')}</span>
        <img class="venue-banner" src="/img/venues/${slugOf(feat)}.jpg" alt="${esc(feat.name)}" onerror="this.remove()">
        <h2 class="evt-name">${esc(feat.name)}</h2>
        <span class="evt-latin" dir="ltr">${HALL_LATIN[slugOf(feat)] || ''}</span>
        <div class="evt-prog">
          <div class="evt-prog-row"><span>${L('فوزك هنا', 'Your wins here')}</span><b class="num">${nf(feat.wins)}</b></div>
          <div class="evt-bar"><i style="width:${pct}%"></i></div>
          <div class="evt-prog-row small"><span>${feat.nextReward ? L('الجاي', 'Next') + ': ' + nf(feat.nextReward.threshold) + ' ' + L('فوز', 'wins') : L('خدت كل مكافآت المكان', 'All venue rewards claimed')}</span><span class="num">${nf(feat.wins)}/${feat.nextReward ? nf(feat.nextReward.threshold) : nf(feat.wins)}</span></div>
        </div>
        <div class="evt-prize">
          <span class="evt-pc">🪙</span>
          <span class="evt-pl">${L('الجائزة', 'Prize')}</span>
          <b class="num">${feat.prize > 0 ? nf(feat.prize) : '—'}</b>
        </div>
        <div class="evt-meta">
          <div><span>${L('لاعبين أونلاين', 'Players online')}</span><b class="num">${nf(feat.players_online)}</b></div>
          <div><span>${L('رسوم الدخول', 'Entry fee')}</span><b class="num">${feat.entry_fee > 0 ? nf(feat.entry_fee) : L('مجاني', 'Free')}</b></div>
        </div>
        <div class="evt-time">${L('ينتهي الحدث بعد', 'Event ends in')} <b class="num" data-ends="${feat.event_ends_at}">${cdText(new Date(feat.event_ends_at) - Date.now())}</b></div>
        <button class="btn evt-play" data-play="${feat.id}">${L('اعمل غرفة', 'Create room')}</button><button class="btn evt-play" data-queue="${feat.id}" style="margin-top:8px">${L('دوّر على خصم', 'Find opponent')}</button>
      </section>

      <div class="hall-gap" aria-hidden="true"></div>
      <div class="boxrow">
        ${d.boxes.map(b => `<button class="box ${b.claimable ? 'ready' : ''}" data-box="${b.key}" ${b.claimable ? '' : 'disabled'}>
          <span class="box-ic">${boxIco[b.key] || '🎁'}</span>
          <span class="box-l">${I18N.lang === 'en' ? ({ daily: 'Daily box', weekly: 'Weekly box', event: 'Event box' }[b.key] || 'Box') : (boxLabel[b.key] || 'صندوق')}</span>
          <span class="box-t num" ${b.claimable ? '' : `data-ends="${b.next_at}"`}>${b.claimable ? L('افتح', 'Open') : cdShort(new Date(b.next_at) - Date.now())}</span>
        </button>`).join('')}
      </div>

      <h3 class="hall-h">${L('باقي الأماكن', 'Other venues')}</h3>
      <div class="evt-list">
        ${others.map(v => {
    const slug = slugOf(v);
    return `<div class="evt-mini ${v.unlocked ? '' : 'locked'}">
          <div class="mini-art" style="--acc:${v.accent_color || '#FF7A45'}"><img class="venue-thumb" src="/img/venues/${slug}.jpg" alt="" onerror="this.remove()"></div>
          <div class="mini-body">
            <div class="mini-top"><b>${esc(v.name)}</b><span class="mini-latin" dir="ltr">${HALL_LATIN[slug] || ''}</span></div>
            <div class="mini-rows">
              <span class="mini-prize">🪙 ${v.prize > 0 ? nf(v.prize) : '—'}</span>
              <span>${v.entry_fee > 0 ? L('دخول', 'Entry') + ' ' + nf(v.entry_fee) : L('دخول مجاني', 'Free entry')}</span>
              <span>👥 ${nf(v.players_online)}</span>
            </div>
            <div class="mini-time"><span data-ends="${v.event_ends_at}">${cdText(new Date(v.event_ends_at) - Date.now())}</span></div>
          </div>
          ${v.unlocked
        ? `<button class="mini-cta" data-play="${v.id}">${L('العب', 'Play')}</button>`
        : `<span class="mini-cta lock">${nf(v.unlock_points)} ${L('نقطة', 'pts')}</span>`}
        </div>`;
  }).join('')}
      </div>

      <div class="hall-card">
        <div class="row between"><b>${L('معاك كود غرفة؟', 'Have a room code?')}</b><span class="small muted">${L('4 أرقام', '4 digits')}</span></div>
        <div class="row" style="gap:8px;margin-top:10px">
          <input id="room-code" placeholder="0000" inputmode="numeric" maxlength="4" dir="ltr" class="hall-code">
          <button class="btn dark" id="join-btn">ادخل</button>
        </div>
      </div>
      <a class="btn block hall-hist" href="#/match/history">${L('سجل الماتشات', 'Match history')}</a>
    </div>
  </div>`;

  const play = async (id) => {
    const v = d.venues.find(x => x.id === Number(id));
    const fee = Number(v && v.entry_fee) || 0;
    const goPlay = async () => {
      try {
        const r = await api('/api/matches', { method: 'POST', body: { venue_id: Number(id) } });
        go('#/match/' + r.match.id);
      } catch (e) { toast(e.message, 'bad'); }
    };
    if (fee > 0) {
      confirmSheet('رسوم الدخول', `الماتش في ${esc(v.name)} بـ <b>${nf(fee)}</b> كوين. رصيدك ${nf(d.coins)} كوين، وباقي بعد الدخول ${nf(d.coins - fee)}.<br>الجائزة ${v.prize > 0 ? nf(v.prize) + ' كوين' : 'لسه متحددتش'}.`, 'ادفع والعب', goPlay);
    } else await goPlay();
  };
  wireToggles(app);
  app.querySelectorAll('[data-play]').forEach(b => b.onclick = () => play(b.dataset.play));
  app.querySelectorAll('[data-queue]').forEach(b => b.onclick = async () => {
    try { const r = await api('/api/matches/queue', { method: 'POST', body: { venue_id: Number(b.dataset.queue) } });
      toast(r.matched ? 'لقينا خصم! 🎉' : 'في الطابور… أول خصم يدخل هتبدأوا'); go('#/match/' + r.match.id);
    } catch (e) { toast(e.message, 'bad'); }
  });

  app.querySelectorAll('[data-box]').forEach(b => b.onclick = async () => {
    if (b.disabled) return;
    b.disabled = true;
    try {
      const r = await api(`/api/venues/boxes/${b.dataset.box}/claim`, { method: 'POST' });
      toast(`+${r.coins} كوين في المحفظة 🎉`);
      venuesPage();
    } catch (e) { toast(e.message, 'bad'); b.disabled = false; }
  });

  document.getElementById('join-btn').onclick = async () => {
    const code = document.getElementById('room-code').value.trim();
    if (code.length !== 4) return toast('اكتب 4 أرقام', 'bad');
    try {
      const r = await api('/api/matches/join', { method: 'POST', body: { room_code: code } });
      go('#/match/' + r.match.id);
    } catch (e) { toast(e.message, 'bad'); }
  };

  const hallArt = document.querySelector('.hall-art');
  if (hallArt && !REDUCED()) {
    const onScroll = () => {
      const y = window.scrollY || 0;
      hallArt.style.transform = `translate3d(0,${Math.min(y * 0.18, 90)}px,0) scale(1.04)`;
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    onScroll();
  }
  if (S.hallTimer) clearInterval(S.hallTimer);
  S.hallTimer = setInterval(() => {
    const now = Date.now();
    let stale = false;
    document.querySelectorAll('[data-ends]').forEach(el => {
      const left = new Date(el.dataset.ends) - now;
      const short = el.closest('.hud-season') || el.classList.contains('box-t') || el.classList.contains('num');
      const txt = short ? cdShort(left) : cdText(left);
      if (el.textContent.trim() !== txt) el.textContent = txt;
      if (left <= 0) stale = true;
    });
    if (stale && !S.hallBusy) { S.hallBusy = true; clearInterval(S.hallTimer); S.hallTimer = null; setTimeout(() => { S.hallBusy = false; venuesPage(); }, 400); }
  }, 1000);
}

async function matchHistoryPage() {
  app.innerHTML = skeleton();
  const d = await api('/api/matches/history');
  app.innerHTML = `<div class="page">
    <a href="#/venues" class="small">‹ الأماكن</a>
    <h2 style="margin:10px 0 4px">سجل الماتشات</h2>
    <p class="muted small" style="margin-bottom:14px">كسبت ${d.wins} / خسرت ${d.losses}</p>
    ${d.matches.length ? `<div class="list">${d.matches.map(m => `<div class="item">
      <span class="lead">${m.winner_id === S.user.id ? '🏆' : '😔'}</span>
      <span class="body"><b>${esc(m.venue)}</b><span>${fmtShort(m.ended_at)}</span></span>
      <span class="trail">${m.my_points} - ${m.opp_points}</span></div>`).join('')}</div>`
    : emptyState('⚔️', 'لسه مفيش ماتشات. اختار مكان وابدأ.', 'الأماكن', '#/venues')}
  </div>`;
}

/* ---------- الماتش ---------- */
function stopMatchTimers() {
  if (S.matchTimer) { clearInterval(S.matchTimer); S.matchTimer = null; }
  if (S.pollTimer) { clearInterval(S.pollTimer); S.pollTimer = null; }
  if (S.hallTimer) { clearInterval(S.hallTimer); S.hallTimer = null; }
}

function entryAnimation(state) {
  const key = 'ppl-entry-' + state.id;
  if (sessionStorage.getItem(key) || REDUCED()) return;
  sessionStorage.setItem(key, '1');
  const [p1, p2] = state.players;
  const slug = state.venue.slug || 'cairo';
  const el = document.createElement('div');
  el.className = 'entry-overlay';
  el.innerHTML = `<div class="entry-hall">${hallScene(slug, state.venue.accent)}</div>
    <div class="entry-inner">
      <div class="entry-banner">
        <span class="eb-kick">${L('حدث الأسبوع', 'Event of the week')}</span>
        <b class="eb-name">${esc(state.venue.name)}</b>
        <span class="eb-prize">🪙 ${state.venue.prize ? nf(state.venue.prize) : L('بدون جائزة', 'No prize')}</span>
      </div>
      <div class="entry-arena">
        <div class="entry-side">
          <div class="entry-av">${esc((p1 && p1.avatar) || '🙂')}</div>
          <b>${esc(p1 ? p1.full_name.split(' ')[0] : '')}</b>
          <span class="small">${p1 ? esc(p1.rank.label) : ''}</span>
        </div>
        <div class="entry-vs">VS</div>
        <div class="entry-side">
          <div class="entry-av">${esc((p2 && p2.avatar) || '🎯')}</div>
          <b>${esc(p2 ? p2.full_name.split(' ')[0] : L('مستني خصم', 'Waiting'))}</b>
          <span class="small">${p2 ? esc(p2.rank.label) : ''}</span>
        </div>
      </div>
      <div class="entry-count" id="entry-count">3</div>
    </div>`;
  document.body.appendChild(el);
  const hs = el.querySelector('.hall-svg');
  if (hs) hs.setAttribute('preserveAspectRatio', 'xMidYMid slice');
  const kill = () => { if (el.parentNode) el.remove(); };
  let n = 3;
  const cnt = el.querySelector('#entry-count');
  const iv = setInterval(() => {
    n--;
    if (n > 0) { cnt.textContent = String(n); cnt.classList.remove('pop'); void cnt.offsetWidth; cnt.classList.add('pop'); }
    else { clearInterval(iv); cnt.textContent = L('يلا!', 'GO!'); cnt.classList.add('pop'); }
  }, 700);
  el.onclick = () => { clearInterval(iv); kill(); };
  setTimeout(() => { clearInterval(iv); kill(); }, 3200);
}

function renderMatch(state) {
  stopMatchTimers();
  const me = state.me;
  const opp = state.players.find(p => p.user_id !== S.user.id);
  const q = state.question;
  const secs = q ? q.secondsLeft : 0;
  const total = 30;
  const ring = 2 * Math.PI * 22;
  const left = q ? Math.max(0, secs) : 0;
  const dash = (left / total) * ring;
  const slug = state.venue.slug || 'cairo';
  app.innerHTML = `<div class="match">
    <div class="scene">${venueScene(slug, 'm' + state.id)}</div>
    <div class="hud">
      <div class="side">
        <div class="pod ${state.isMyTurn ? 'turn' : ''}">
          <span class="av">${esc(me ? me.avatar : '')}</span>
          <div style="min-width:0">
            <div class="nm">${esc(me ? me.full_name.split(' ')[0] : '')}</div>
            <div class="sc" id="my-score">${me ? me.points : 0}</div>
            <div class="rk">${me ? me.rank.label : ''}</div>
          </div>
        </div>
      </div>
      <div class="center">
        <div class="ring ${left <= 8 ? 'low' : ''}" id="ring-box">
          <svg viewBox="0 0 56 56" aria-hidden="true">
            <circle class="tr" cx="28" cy="28" r="22"/>
            <circle class="fg" id="ring-fg" cx="28" cy="28" r="22" stroke-dasharray="${ring.toFixed(1)}" stroke-dashoffset="${(ring - dash).toFixed(1)}"/>
          </svg>
          <b id="ring-txt">${left}</b>
        </div>
        <span class="round-lbl">سؤال ${Math.min(state.roundIndex + 1, state.questionCount)} من ${state.questionCount}</span>
        <span class="prize">🏆 ${state.winPoints || 10} نقطة</span>
      </div>
      <div class="side right">
        <div class="pod ${!state.isMyTurn ? 'turn' : ''}">
          <span class="av">${esc(opp ? opp.avatar : '')}</span>
          <div style="min-width:0">
            <div class="nm">${esc(opp ? opp.full_name.split(' ')[0] : 'بستنى خصم')}</div>
            <div class="sc" id="opp-score">${opp ? opp.points : 0}</div>
            <div class="rk">${opp ? opp.rank.label : ''}</div>
          </div>
        </div>
      </div>
    </div>
    <div class="bars">
      <i><b style="width:${state.players[0] ? Math.min(100, state.players[0].points * 10) : 0}%"></b></i>
      <i><b style="width:${state.players[1] ? Math.min(100, state.players[1].points * 10) : 0}%"></b></i>
    </div>
    <div class="match-stage">
      <div class="stage-bg">${venueScene(state.venue.slug || 'cairo', 'ms' + state.id)}</div>
      ${q ? `<div class="qcard">${q.difficulty ? `<span class="qdiff">${q.difficulty === 'easy' ? 'سؤال سهل' : q.difficulty === 'medium' ? 'سؤال متوسط' : 'سؤال صعب'}</span>` : ''}${bdi(q.text)}</div>
      <div class="answers">${q.options.map((o, i) => `<button data-ans="${i}" ${(!state.isMyTurn || q.answered) ? 'disabled' : ''}>${bdi(o)}</button>`).join('')}</div>`
      : `<div class="qcard">بنجهّز السؤال...</div>`}
    </div>
    <div class="tools">
      <button title="احتياط" disabled>🛟</button>
      <div class="turn ${state.isMyTurn ? 'mine' : ''}">${state.isMyTurn ? 'دورك' : 'دور الخصم'}</div>
      <button id="snd-btn" title="الصوت">${SND.on ? '🔊' : '🔇'}</button>
    </div>
  </div>`;
  const sndBtn = document.getElementById('snd-btn');
  if (sndBtn) sndBtn.onclick = () => { toggleSound(); sndBtn.textContent = SND.on ? '🔊' : '🔇'; };
  // المؤقت
  if (q && !q.answered) {
    let sec = q.secondsLeft;
    S.matchTimer = setInterval(() => {
      sec = Math.max(0, sec - 1);
      const fg = document.getElementById('ring-fg');
      const txt = document.getElementById('ring-txt');
      const box = document.getElementById('ring-box');
      if (!fg) return clearInterval(S.matchTimer);
      fg.setAttribute('stroke-dashoffset', String(ring - (sec / total) * ring));
      if (box) box.classList.toggle('low', sec <= 8);
      txt.textContent = sec;
      if (sec === 0) { clearInterval(S.matchTimer); pollMatch(state.id); }
    }, 1000);
  }
  // الإجابات
  app.querySelectorAll('[data-ans]').forEach(b => b.onclick = async () => {
    const idx = Number(b.dataset.ans);
    if (!state.isMyTurn || !q || q.answered) return;
    app.querySelectorAll('[data-ans]').forEach(x => x.disabled = true);
    try {
      const answerId = cryptoRandomId();
      const r = await api(`/api/matches/${state.id}/answer`, { method: 'POST', body: { round_index: q.roundIndex, answer_index: idx, answer_id: answerId } });
      const correctIdx = r.match.question && r.match.question.correctIndex;
      if (r.match.question && r.match.question.answered) {
        const btn = app.querySelector(`[data-ans="${idx}"]`);
        if (btn) btn.classList.add(r.correct ? 'correct' : 'wrong');
        if (correctIdx != null) {
          const cb = app.querySelector(`[data-ans="${correctIdx}"]`);
          if (cb && !r.correct) cb.classList.add('correct');
        }
      }
      beep(r.correct ? 'ok' : 'bad');
      toast(r.correct ? 'صح! خدت ' + r.points + ' نقطة' : r.timedOut ? 'الوقت خلص، الدور انتقل' : 'غلط، الدور انتقل للخصم', r.correct ? 'ok' : 'bad');
      setTimeout(() => showMatchState(r.match), 650);
    } catch (e) {
      toast(e.message, 'bad');
      pollMatch(state.id);
    }
  });
  startPolling(state.id);
}

function cryptoRandomId() {
  if (window.crypto && window.crypto.randomUUID) return window.crypto.randomUUID();
  return 'a' + Math.random().toString(36).slice(2) + Date.now();
}

function showMatchState(state) {
  if (state.status === 'finished') return renderMatchResult(state);
  if (state.status === 'waiting') return renderMatchWaiting(state);
  renderMatch(state);
}

function renderMatchResult(state) {
  stopMatchTimers();
  const iWon = state.winnerId === S.user.id;
  const me = state.me;
  const opp = state.players.find(p => p.user_id !== S.user.id);
  beep(iWon ? 'win' : 'lose');
  app.innerHTML = `<div class="match">
    <div class="scene">${venueScene(state.venue.slug || 'cairo', 'r' + state.id)}</div>
    <div class="result-card">
      <span class="trophy">${iWon ? '🏆' : '💪'}</span>
      <h2 style="margin:8px 0 4px">${iWon ? 'كسبت الماتش!' : 'خيرها في غيرها'}</h2>
      <p class="muted small">${esc(state.venue.name)}</p>
      <div class="row" style="justify-content:center;gap:18px;margin:16px 0 4px">
        <div><span class="lbl">أنا</span><b style="display:block;font-family:var(--font-display);font-size:30px">${me ? me.points : 0}</b></div>
        <span class="muted">—</span>
        <div><span class="lbl">الخصم</span><b style="display:block;font-family:var(--font-display);font-size:30px">${opp ? opp.points : 0}</b></div>
      </div>
      <p class="small ${iWon ? 'green' : 'muted'}" style="margin-top:8px">${iWon ? `اتضاف لك ${state.winPoints || 10} نقطة، واتحسب فوز في المكان` : 'جرّب تاني، النقاط بتفرق'}</p>
      <div class="col" style="margin-top:18px">
        <a class="btn primary block" href="#/venues">ماتش تاني</a>
        <a class="btn ghost block" href="#/home">خروج</a>
      </div>
    </div>
  </div>`;
}

function renderMatchWaiting(state) {
  stopMatchTimers();
  app.innerHTML = `<div class="match">
    <div class="scene">${venueScene(state.venue.slug || 'cairo', 'w' + state.id)}</div>
    <div class="result-card" style="padding:22px 18px">
      <div style="margin:-6px auto 4px;width:96px">${mascotSVG()}</div>
      <span class="lbl">${esc(state.venue.name)}</span>
      <h2 style="margin:4px 0 6px">مستنيين خصمك</h2>
      <p class="small muted">ابعت الكود ده لصاحبك يدخل بيه</p>
      <div style="margin:14px 0;padding:14px;border-radius:22px;background:var(--paper-2);border:1px dashed rgba(60,48,120,.24)">
        <div style="font-family:var(--font-display);font-size:40px;font-weight:800;letter-spacing:9px;color:var(--violet-d)">${esc(state.roomCode)}</div>
      </div>
      <p class="small muted">الصفحة بتحدّث لوحدها أول ما حد يدخل</p>
      <div class="col" style="margin-top:16px">
        <button class="btn primary block" id="copy-code">انسخ الكود</button>
        <a class="btn ghost block" href="#/venues">رجوع</a>
      </div>
    </div>
  </div>`;
  document.getElementById('copy-code').onclick = async () => {
    try { await navigator.clipboard.writeText(state.roomCode); toast('اتنسخ الكود'); }
    catch { toast('الكود: ' + state.roomCode); }
  };
  startPolling(state.id, 1500);
}

async function pollMatch(id) {
  if (S.pollBusy) return;
  S.pollBusy = true;
  try {
    const r = await api('/api/matches/' + id);
    S.pollBusy = false;
    if (!location.hash.startsWith('#/match/' + id)) return stopMatchTimers();
    const prev = S.lastMatchState;
    const sig = s => s ? [s.status, s.roundIndex, s.question && s.question.answered, s.players.map(p => p.points).join(','), s.turnUserId].join('|') : '';
    const nextSig = sig(r.match);
    if (nextSig !== sig(prev) || prev == null) {
      S.lastMatchState = r.match;
      showMatchState(r.match);
    }
  } catch (e) {
    S.pollBusy = false;
    stopMatchTimers();
    app.innerHTML = errorState(e.message);
  }
}

function startPolling(id, ms = 2200) {
  if (S.pollTimer) clearInterval(S.pollTimer);
  S.pollTimer = setInterval(() => pollMatch(id), ms);
}

async function matchPage(id) {
  stopMatchTimers();
  S.lastMatchState = null;
  if (id === 'history') return matchHistoryPage();
  app.innerHTML = skeleton();
  try {
    const r = await api('/api/matches/' + id);
    S.lastMatchState = r.match;
    if (r.match.status === 'active') entryAnimation(r.match);
    showMatchState(r.match);
  } catch (e) { app.innerHTML = errorState(e.message); }
}

/* ================= لوحة الأدمن ================= */
const ADMIN_NAV = [
  ['', 'نظرة عامة'], ['students', 'الطلاب'], ['sessions', 'الحصص'], ['questions', 'الأسئلة'],
  ['codes', 'الأكواد'], ['payments', 'المدفوعات'], ['market', 'السوق'], ['venues', 'الأماكن'],
  ['settings', 'الإعدادات'], ['reports', 'التقارير'], ['audit', 'السجل']
];

async function adminPage(args) {
  const section = args[0] || '';
  app.innerHTML = skeleton();
  const nav = `<div class="chips" style="margin:8px 0 14px">${ADMIN_NAV.map(([k, l]) =>
    `<a class="chip ${section === k ? 'active' : ''}" href="#/admin${k ? '/' + k : ''}" style="text-decoration:none">${l}</a>`).join('')}</div>`;
  let body = '';
  if (section === '') body = await adminOverview();
  else if (section === 'students') body = await adminStudents();
  else if (section === 'sessions') body = await adminSessions();
  else if (section === 'attendance') body = await adminAttendance(args[1]);
  else if (section === 'questions') body = await adminQuestions();
  else if (section === 'codes') body = await adminCodes();
  else if (section === 'payments') body = await adminPayments();
  else if (section === 'grades') body = await adminGrades(args[1]);
  else if (section === 'market') body = await adminMarket();
  else if (section === 'venues') body = await adminVenues();
  else if (section === 'settings') body = await adminSettings();
  else if (section === 'reports') body = await adminReports();
  else if (section === 'audit') body = await adminAudit();
  else body = errorState('الصفحة مش موجودة');
  app.innerHTML = `<div class="page"><h2 style="margin:6px 0 8px">لوحة الأدمن</h2>${nav}${body}</div>`;
  bindAdmin(section);
}

async function adminOverview() {
  const d = await api('/api/admin/overview');
  return `<div class="grid three">
      <div class="stat"><b>${d.students}</b><span>طالب</span></div>
      <div class="stat"><b>${d.sessions}</b><span>حصة</span></div>
      <div class="stat"><b class="gold">${d.granted}</b><span>كوينز متاحة بالأكواد</span></div>
    </div>
    <div class="grid three" style="margin-top:10px">
      <div class="stat"><b>${d.activeCodes}</b><span>كود متاح</span></div>
      <div class="stat"><b>${d.usedCodes}</b><span>كود مستخدم</span></div>
      <div class="stat"><b>${d.openOrders}</b><span>أمر سوق مفتوح</span></div>
    </div>
    <div class="section"><div class="section-head"><h3>أعلى 5 طلاب</h3></div>
      <div class="list">${d.top.map((t, i) => `<div class="item"><span class="lead">${i + 1}</span>
        <span class="body"><b>${esc(t.full_name)}</b><span>${t.avatar}</span></span><span class="trail">${t.points} نقطة</span></div>`).join('')}</div>
    </div>
    <div class="section"><div class="section-head"><h3>تنبيهات</h3></div>
      ${d.absentees.length ? `<div class="list">${d.absentees.map(a => `<div class="item"><span class="lead">⚠️</span>
        <span class="body"><b>${esc(a.full_name)}</b><span>غاب ${a.c} مرات</span></span></div>`).join('')}</div>`
      : '<p class="small muted">مفيش تنبيهات دلوقتي.</p>'}
    </div>`;
}

async function adminStudents() {
  const d = await api('/api/admin/students');
  return `<div class="card">
      <h3 style="margin-bottom:10px">إضافة طالب</h3>
      <div class="grid two">
        <input id="ns-name" placeholder="الاسم">
        <input id="ns-email" placeholder="الإيميل" dir="ltr">
        <input id="ns-pass" placeholder="كلمة السر">
        <input id="ns-birth" type="date">
      </div>
      <button class="btn primary block" id="ns-add" style="margin-top:10px">أضف الطالب</button>
    </div>
    <div class="scroll-x" style="margin-top:14px"><table class="admin-table">
      <thead><tr><th>الاسم</th><th>الإيميل</th><th>المجموعة</th><th>النقاط</th><th>الكوينز</th><th>الكروت</th><th>حالته</th><th></th></tr></thead>
      <tbody>${d.students.map(s => `<tr>
        <td>${esc(s.full_name)}</td><td dir="ltr" class="muted">${esc(s.email)}</td><td>${esc(s.group_name || '')}</td>
        <td><b>${s.points}</b></td><td>${s.coins}</td><td>${s.cards}</td>
        <td>${s.is_active ? '<span class="badge ok">نشط</span>' : '<span class="badge bad">موقوف</span>'}</td>
        <td><button class="btn ghost sm" data-toggle="${s.id}">${s.is_active ? 'إيقاف' : 'تنشيط'}</button>
        <button class="btn ghost sm" data-reset="${s.id}">كلمة سر</button></td></tr>`).join('')}</tbody>
    </table></div>`;
}

async function adminSessions() {
  const d = await api('/api/admin/sessions');
  return `<div class="card">
      <h3 style="margin-bottom:10px">حصة جديدة</h3>
      <input id="ss-title" placeholder="عنوان الحصة" style="margin-bottom:8px">
      <input id="ss-time" type="datetime-local" style="margin-bottom:8px">
      <select id="ss-group" style="margin-bottom:8px">${d.groups.map(g => `<option value="${g.id}">${esc(g.name)}</option>`).join('')}</select>
      <button class="btn primary block" id="ss-add">أضف الحصة</button>
    </div>
    <div class="list" style="margin-top:14px">
      ${d.sessions.map(s => `<div class="item">
        <span class="lead">${s.session_no}</span>
        <span class="body"><b>${esc(s.title)}</b><span>${fmtDate(s.starts_at)} · حاضر ${s.present || 0} · غايب ${s.absent || 0}</span></span>
        <span class="col" style="gap:6px;align-items:stretch">
          <a class="btn ghost sm" href="#/admin/attendance/${s.id}">الحضور</a>
          <a class="btn ghost sm" href="#/admin/grades/${s.id}">الدرجات</a>
        </span></div>`).join('')}
    </div>`;
}

async function adminAttendance(id) {
  const d = await api('/api/admin/sessions/' + id + '/attendance');
  return `<div class="row between" style="margin-bottom:10px">
      <h3>${esc(d.session.title)}</h3>
      <button class="btn gold sm" id="finalize">اعتماد الحصة</button></div>
    <div class="row" style="gap:8px;margin-bottom:10px;flex-wrap:wrap">
      <button class="btn dark sm" id="secret-gen" data-sid="${d.session.id}">🔑 كود سري للحصة</button>
      <button class="btn ghost sm" id="certs" data-sid="${d.session.id}">🎓 شهادات الحاضرين</button>
      <a class="btn ghost sm" href="#/admin/grades/${d.session.id}">📊 جدول الدرجات</a>
    </div>
    <div id="secret-box"></div>
    <p class="small muted" style="margin-bottom:12px">${fmtDate(d.session.starts_at)} · اعتماد الحصة بيوزّع نقاط لوحة الشرف (5/3/2/1/1).</p>
    <div class="list">${d.students.map(s => `<div class="item">
      <span class="lead">${esc(s.avatar || '🙂')}</span>
      <span class="body"><b>${esc(s.full_name)}</b><span>${s.status === 'present' ? 'حاضر' : s.status === 'absent' ? 'غايب' : 'متحسبش'}</span></span>
      <span class="row" style="gap:6px">
        <button class="btn ${s.status === 'present' ? 'primary' : 'ghost'} sm" data-att="${s.id}" data-st="present">حاضر</button>
        <button class="btn ${s.status === 'absent' ? 'danger' : 'ghost'} sm" data-att="${s.id}" data-st="absent">غايب</button>
      </span></div>`).join('')}</div>`;
}

async function adminQuestions() {
  const d = await api('/api/admin/questions');
  return `<div class="card">
      <h3 style="margin-bottom:10px">سؤال جديد</h3>
      <input id="q-text" placeholder="نص السؤال" style="margin-bottom:8px">
      ${[0, 1, 2, 3].map(i => `<input id="q-o${i}" placeholder="اختيار ${i + 1}" style="margin-bottom:8px">`).join('')}
      <div class="grid two">
        <select id="q-correct">${[0, 1, 2, 3].map(i => `<option value="${i}">الصح: اختيار ${i + 1}</option>`).join('')}</select>
        <select id="q-diff"><option value="easy">سهل</option><option value="medium">متوسط</option><option value="hard">صعب</option></select>
      </div>
      <button class="btn primary block" id="q-add" style="margin-top:10px">أضف السؤال</button>
    </div>
    <p class="small muted" style="margin:12px 0">عندك ${d.questions.length} سؤال في البنك (آخر 200).</p>
    <div class="list">${d.questions.slice(0, 25).map(q => `<div class="item"><span class="lead">${q.difficulty === 'hard' ? '🔴' : q.difficulty === 'medium' ? '🟡' : '🟢'}</span>
      <span class="body"><b>${bdi(q.text.slice(0, 70))}</b><span>${bdi(q.options[q.correct_index])}</span></span>
      <span class="trail">${q.points} نقطة</span></div>`).join('')}</div>`;
}

async function adminCodes() {
  const d = await api('/api/admin/codes');
  const st = { active: 'متاح', used: 'مستخدم', expired: 'منتهي', revoked: 'ملغي' };
  return `<div class="card">
      <h3 style="margin-bottom:10px">اعمل أكواد</h3>
      <div class="grid two">
        <label class="field"><span>القيمة بالكوينز</span><input id="c-coins" type="number" value="200" min="1"></label>
        <label class="field"><span>العدد</span><input id="c-count" type="number" value="1" min="1" max="50"></label>
        <label class="field"><span>الصلاحية (أيام)</span><input id="c-days" type="number" value="30" min="1"></label>
        <label class="field"><span>ملاحظة (لمين وليه)</span><input id="c-note" placeholder="مثال: دفع كاش — يوسف"></label>
      </div>
      <button class="btn primary block" id="c-gen">اعمل</button>
      <p class="hint">الكود بيظهر مرة واحدة بس وقت الإنشاء، وبعدها بيتخزن مشفّر.</p>
    </div>
    <div class="scroll-x" style="margin-top:14px"><table class="admin-table">
      <thead><tr><th>الكود</th><th>القيمة</th><th>الحالة</th><th>استخدمه</th><th>الملاحظة</th><th>ينتهي</th><th></th></tr></thead>
      <tbody>${d.codes.map(c => `<tr>
        <td dir="ltr">${esc(c.code_prefix)}****</td><td>${c.coins}</td>
        <td><span class="badge ${c.status === 'active' ? 'ok' : c.status === 'used' ? '' : 'bad'}">${st[c.status] || c.status}</span></td>
        <td>${esc(c.used_by_name || '—')}</td><td class="muted">${esc(c.note || '')}</td>
        <td>${fmtShort(c.expires_at)}</td>
        <td>${c.status === 'active' ? `<button class="btn ghost sm" data-revoke="${c.id}">إلغاء</button>` : ''}</td></tr>`).join('')}</tbody>
    </table></div>`;
}

async function adminMarket() {
  const d = await api('/api/admin/orders');
  return `<div class="scroll-x"><table class="admin-table">
      <thead><tr><th>الكارت</th><th>النوع</th><th>الطالب</th><th>السعر</th><th>ينتهي</th><th></th></tr></thead>
      <tbody>${d.orders.map(o => `<tr><td>${esc(o.name)}</td><td>${o.side === 'sell' ? 'بيع' : 'شراء'}</td>
        <td>${esc(o.full_name)}</td><td>${o.price}</td><td>${fmtShort(o.expires_at)}</td>
        <td><button class="btn ghost sm" data-ocancel="${o.id}">إلغاء</button></td></tr>`).join('')}</tbody>
    </table></div>${d.orders.length ? '' : '<p class="small muted">مفيش أوامر مفتوحة.</p>'}`;
}

const WEEKDAYS = ['الأحد', 'الاتنين', 'التلات', 'الأربع', 'الخميس', 'الجمعة', 'السبت'];
async function adminVenues() {
  const d = await api('/api/admin/venues');
  return `<p class="small muted" style="margin-bottom:10px">رسوم الدخول والجايزة بتظهر للطالب في شاشة الأماكن. الافتراضي رسوم 0 والجايزة 0 = مفيش فلوس بتتحرك.</p>
    <div class="list">${d.venues.map(v => `<div class="card">
      <div class="row between"><b>${esc(v.name)}</b><span class="small muted">يفتح عند ${v.unlock_points} نقطة</span></div>
      <div class="grid two" style="gap:8px;margin-top:10px">
        <label class="field"><span>رسوم الدخول (كوين)</span><input data-vfield="entry_fee" data-vid="${v.id}" type="number" min="0" value="${v.entry_fee || 0}"></label>
        <label class="field"><span>الجائزة (كوين)</span><input data-vfield="prize" data-vid="${v.id}" type="number" min="0" value="${v.prize || 0}"></label>
        <label class="field"><span>يفتح عند (نقطة)</span><input data-vfield="unlock_points" data-vid="${v.id}" type="number" min="0" value="${v.unlock_points}"></label>
        <label class="field"><span>نهاية الإيفنت</span><select data-vfield="event_weekday" data-vid="${v.id}">
          ${WEEKDAYS.map((n, i) => `<option value="${i}" ${Number(v.event_weekday) === i ? 'selected' : ''}>${n} 23:59</option>`).join('')}
        </select></label>
      </div>
      <div class="row" style="gap:8px;margin-top:8px">
        <select data-vfield="difficulty" data-vid="${v.id}">
          ${['easy', 'medium', 'hard'].map(x => `<option value="${x}" ${v.difficulty === x ? 'selected' : ''}>${x === 'easy' ? 'سهل' : x === 'medium' ? 'متوسط' : 'صعب'}</option>`).join('')}
        </select>
        <button class="btn ghost sm" data-vsave="${v.id}">حفظ</button>
      </div>
      <div class="small muted" style="margin-top:10px">المكافآت: ${d.rewards.filter(r => r.venue_id === v.id).map(r => `${r.threshold} فوز → ${r.card_name || r.coins + ' كوين'}`).join(' · ')}</div>
    </div>`).join('')}</div>`;
}

async function adminPayments() {
  const d = await api('/api/admin/payments');
  const pending = d.payments.filter(p => p.status === 'pending');
  return `<div class="card"><h3 style="margin:0 0 6px">طابور تحويلات إنستاباي</h3>
      <p class="small muted">${pending.length} طلب مستني المراجعة. الاعتماد بيضيف الكوينز للمحفظة فورًا.</p></div>
    <div class="list" style="margin-top:12px">
      ${d.payments.length ? d.payments.map(p => `<div class="item">
        <span class="lead">${p.status === 'pending' ? '⏳' : p.status === 'approved' ? '✅' : '❌'}</span>
        <span class="body"><b>${esc(p.full_name)} — ${p.amount_egp} ج.م</b>
          <span>${p.coins} كوين · مرجع ${esc(p.reference || '—')} · ${fmtShort(p.created_at)}</span></span>
        ${p.status === 'pending'
        ? `<span class="row" style="gap:6px"><button class="btn primary sm" data-pay-ok="${p.id}">اعتمد</button>
             <button class="btn ghost sm" data-pay-no="${p.id}">ارفض</button></span>`
        : `<span class="trail">${p.status === 'approved' ? 'معتمد' : 'مرفوض'}</span>`}
      </div>`).join('') : '<p class="small muted">مفيش تحويلات لسه.</p>'}
    </div>`;
}

async function adminGrades(id) {
  if (!id) {
    const d = await api('/api/admin/sessions');
    return `<div class="list">${d.sessions.map(s => `<a class="item" href="#/admin/grades/${s.id}">
      <span class="lead">${s.session_no}</span><span class="body"><b>${esc(s.title)}</b><span>${fmtDate(s.starts_at)}</span></span>
      <span class="trail">›</span></a>`).join('')}</div>`;
  }
  const d = await api('/api/admin/sessions/' + id + '/grades');
  return `<div class="row between" style="margin-bottom:10px"><h3>درجات: ${esc(d.session.title)}</h3>
      <a class="btn ghost sm" href="#/admin/attendance/${id}">الحضور</a></div>
    <div class="tablewrap"><table class="admin-table">
      <thead><tr><th>الطالب</th><th>حضور</th><th>أسئلة</th><th>محظوظة</th><th>جزاء</th><th>واجب</th><th>المجموع</th></tr></thead>
      <tbody>${d.grades.map(g => `<tr>
        <td>${esc(g.full_name)}</td>
        <td>${g.status === 'present' ? '<span class="badge ok">حاضر</span>' : g.status === 'absent' ? '<span class="badge bad">غايب</span>' : '—'}</td>
        <td>${g.quiz}</td><td>${g.lucky}</td><td>${g.penalty}</td><td>${g.homework}</td>
        <td><b>${g.points}</b></td></tr>`).join('')}</tbody></table></div>`;
}

const SETTING_FIELDS = [
  ['absence_first', 'خصم الغياب الأول'], ['absence_multiplier', 'مضاعفة الغياب'],
  ['leaderboard_points', 'نقاط لوحة الشرف (5 مراكز)'], ['question_easy', 'نقاط السؤال السهل'],
  ['question_medium', 'نقاط السؤال المتوسط'], ['question_hard', 'نقاط السؤال الصعب'],
  ['homework_submit', 'نقاط تسليم الواجب'], ['homework_miss', 'خصم عدم التسليم'],
  ['market_fee_pct', 'عمولة السوق %'], ['price_band_pct', 'نطاق السعر المسموح %'],
  ['daily_cap_pct', 'سقف حركة السعر اليومي %'], ['match_win_points', 'نقاط الفوز بالماتش'],
  ['match_question_seconds', 'ثواني السؤال'], ['order_expiry_hours', 'مدة أمر السوق (ساعة)'],
  ['open_orders_limit', 'أقصى أوامر مفتوحة للطالب'], ['craft_coins_cost', 'تكلفة التصنيع بالكوينز'],
  ['quick_sell_ratio', 'نسبة البيع السريع %'],
  ['box_daily_coins', 'كوينز بوكس اليوم'], ['box_weekly_coins', 'كوينز بوكس الأسبوع'],
  ['box_event_coins', 'كوينز بوكس الإيفنت']
];

async function adminSettings() {
  const d = await api('/api/admin/settings');
  return `<div class="card">
      ${SETTING_FIELDS.map(([k, l]) => {
        const v = d.settings[k];
        const val = Array.isArray(v) ? v.join(',') : v;
        return `<label class="field"><span>${l}</span>
          <input data-set="${k}" value="${esc(val)}" ${Array.isArray(v) ? 'placeholder="5,3,2,1,1"' : 'type="number"'}>
          <span class="hint">الافتراضي: ${esc(Array.isArray(d.defaults[k]) ? d.defaults[k].join(',') : d.defaults[k])}</span></label>`;
      }).join('')}
      <button class="btn primary block" id="save-settings">حفظ الإعدادات</button>
      <p class="hint">التغيير بيسري على طول من غير إعادة تشغيل.</p>
    </div>`;
}

async function adminReports() {
  const d = await api('/api/admin/reports');
  return `<div class="grid two">
      <div class="card"><div class="small muted">مطابقة الكوينز</div>
        <b style="font-size:22px" class="${d.coins.diff === 0 ? 'green' : 'danger'}">${d.coins.diff === 0 ? 'متطابقة ✅' : 'فرق ' + d.coins.diff}</b>
        <p class="small muted">أرصدة: ${d.coins.wallets} · حركات: ${d.coins.transactions}</p></div>
      <div class="card"><div class="small muted">النقاط</div><b style="font-size:22px">${d.points.events}</b>
        <p class="small muted">مجموع الحركات على ${d.points.students} طالب</p></div>
    </div>
    <div class="section"><div class="section-head"><h3>الحضور</h3></div>
      <div class="scroll-x"><table class="admin-table"><thead><tr><th>الحصة</th><th>حاضر</th><th>غايب</th></tr></thead>
      <tbody>${d.attendance.map(a => `<tr><td>${a.session_no}. ${esc(a.title)}</td><td>${a.present || 0}</td><td>${a.absent || 0}</td></tr>`).join('')}</tbody></table></div>
    </div>
    <div class="section"><div class="section-head"><h3>أكثر الكروت تداولاً</h3></div>
      ${d.topCards.length ? `<div class="list">${d.topCards.map(t => `<div class="item"><span class="lead">🃏</span><span class="body"><b>${esc(t.name)}</b></span><span class="trail">${t.c} بيعة</span></div>`).join('')}</div>` : '<p class="small muted">مفيش بيعات لسه.</p>'}
    </div>
    <div class="section"><div class="section-head"><h3>الفوز بالأماكن</h3></div>
      <div class="list">${d.venueWins.map(v => `<div class="item"><span class="lead">🏟️</span><span class="body"><b>${esc(v.name)}</b></span><span class="trail">${v.w} فوز</span></div>`).join('')}</div>
    </div>`;
}

async function adminAudit() {
  const d = await api('/api/admin/audit');
  return `<div class="scroll-x"><table class="admin-table"><thead><tr><th>الوقت</th><th>مين</th><th>العملية</th><th>التفاصيل</th></tr></thead>
    <tbody>${d.audit.map(a => `<tr><td>${fmtShort(a.created_at)}</td><td>${esc(a.full_name || '')}</td><td dir="ltr">${esc(a.action)}</td>
      <td class="muted" style="max-width:320px;white-space:normal">${esc((a.after_json || a.before_json || '').slice(0, 140))}</td></tr>`).join('')}</tbody></table></div>`;
}

function bindAdmin(section) {
  const $ = s => document.getElementById(s);
  if (section === 'students') {
    $('ns-add').onclick = async () => {
      try {
        await api('/api/admin/students', { method: 'POST', body: { name: $('ns-name').value, email: $('ns-email').value, password: $('ns-pass').value, birthdate: $('ns-birth').value || null } });
        toast('اتضاف الطالب'); adminPage(['students']);
      } catch (e) { toast(e.message, 'bad'); }
    };
    app.querySelectorAll('[data-toggle]').forEach(b => b.onclick = async () => {
      try { await api(`/api/admin/students/${b.dataset.toggle}/toggle`, { method: 'POST' }); adminPage(['students']); }
      catch (e) { toast(e.message, 'bad'); }
    });
    app.querySelectorAll('[data-reset]').forEach(b => b.onclick = async () => {
      try { const r = await api(`/api/admin/students/${b.dataset.reset}/reset-password`, { method: 'POST' }); toast(r.message); }
      catch (e) { toast(e.message, 'bad'); }
    });
  }
  if (section === 'sessions') {
    $('ss-add').onclick = async () => {
      try {
        await api('/api/admin/sessions', { method: 'POST', body: { title: $('ss-title').value, starts_at: $('ss-time').value, group_id: Number($('ss-group').value) } });
        toast('اتضافت الحصة'); adminPage(['sessions']);
      } catch (e) { toast(e.message, 'bad'); }
    };
  }
  if (section === 'attendance') {
    app.querySelectorAll('[data-att]').forEach(b => b.onclick = async () => {
      try {
        await api('/api/admin/sessions/' + location.hash.split('/').pop() + '/attendance', { method: 'POST', body: { student_id: Number(b.dataset.att), status: b.dataset.st } });
        adminPage(['attendance', location.hash.split('/').pop()]);
      } catch (e) { toast(e.message, 'bad'); }
    });
    const f = $('finalize');
    if (f) f.onclick = async () => {
      try { const r = await api('/api/admin/sessions/' + location.hash.split('/').pop() + '/finalize', { method: 'POST' }); toast(r.message); }
      catch (e) { toast(e.message, 'bad'); }
    };
  }
  if (section === 'questions') {
    $('q-add').onclick = async () => {
      const options = [0, 1, 2, 3].map(i => $('q-o' + i).value.trim()).filter(Boolean);
      try {
        await api('/api/admin/questions', { method: 'POST', body: { text: $('q-text').value, options, correct_index: Number($('q-correct').value), difficulty: $('q-diff').value } });
        toast('اتضاف السؤال'); adminPage(['questions']);
      } catch (e) { toast(e.message, 'bad'); }
    };
  }
  if (section === 'codes') {
    $('c-gen').onclick = async () => {
      try {
        const r = await api('/api/admin/codes', { method: 'POST', body: { coins: Number($('c-coins').value), count: Number($('c-count').value), days: Number($('c-days').value), note: $('c-note').value } });
        sheet(`<h3>الأكواد الجديدة</h3><p class="small muted" style="margin:8px 0 12px">${esc(r.note)}</p>
          <div class="card" style="font-family:monospace;direction:ltr;text-align:center;font-size:18px;line-height:2">${r.codes.map(esc).join('<br>')}</div>
          <button class="btn primary block" id="copy-codes" style="margin-top:12px">انسخ الكل</button>`);
        document.getElementById('copy-codes').onclick = async () => {
          try { await navigator.clipboard.writeText(r.codes.join('\n')); toast('اتنسخوا'); } catch { toast('انسخهم بإيدك'); }
        };
        adminPage(['codes']);
      } catch (e) { toast(e.message, 'bad'); }
    };
    app.querySelectorAll('[data-revoke]').forEach(b => b.onclick = async () => {
      try { await api(`/api/admin/codes/${b.dataset.revoke}/revoke`, { method: 'POST' }); toast('اتلغى الكود'); adminPage(['codes']); }
      catch (e) { toast(e.message, 'bad'); }
    });
  }
  if (section === 'market') {
    app.querySelectorAll('[data-ocancel]').forEach(b => b.onclick = async () => {
      try { await api(`/api/admin/orders/${b.dataset.ocancel}/cancel`, { method: 'POST' }); toast('اتلغى الأمر'); adminPage(['market']); }
      catch (e) { toast(e.message, 'bad'); }
    });
  }
  if (section === 'payments') {
    app.querySelectorAll('[data-pay-ok]').forEach(b => b.onclick = async () => {
      try { await api('/api/admin/payments/' + b.dataset.payOk + '/approve', { method: 'POST' }); toast('اتعتمد واتضافت الكوينز'); adminPage(['payments']); }
      catch (e) { toast(e.message, 'bad'); }
    });
    app.querySelectorAll('[data-pay-no]').forEach(b => b.onclick = () => {
      confirmSheet('رفض التحويل', 'هيتسجل إن التحويل مرفوض والطالب هيوصله إشعار.', 'ارفض', async () => {
        try { await api('/api/admin/payments/' + b.dataset.payNo + '/reject', { method: 'POST', body: { reason: 'التحويل مش مطابق' } }); toast('اترفض'); adminPage(['payments']); }
        catch (e) { toast(e.message, 'bad'); }
      }, true);
    });
  }
  if (section === 'attendance') {
    const sg = document.getElementById('secret-gen');
    if (sg) sg.onclick = async () => {
      try {
        const r = await api('/api/admin/sessions/' + sg.dataset.sid + '/secret-code', { method: 'POST' });
        document.getElementById('secret-box').innerHTML = `<div class="card secret-out"><p class="small muted">الكود ده بيظهر مرة واحدة بس</p>
          <div class="secret-code" dir="ltr">${esc(r.code)}</div><p class="small">بيتكتب على السبورة — الطالب بياخد عليه نقط في الحصة.</p></div>`;
      } catch (e) { toast(e.message, 'bad'); }
    };
    const cbtn = document.getElementById('certs');
    if (cbtn) cbtn.onclick = async () => {
      try { const r = await api('/api/admin/sessions/' + cbtn.dataset.sid + '/certificates', { method: 'POST' }); toast(`اتعملت ${r.issued} شهادة`); }
      catch (e) { toast(e.message, 'bad'); }
    };
  }
  if (section === 'venues') {
    app.querySelectorAll('[data-vsave]').forEach(b => b.onclick = async () => {
      const id = b.dataset.vsave;
      const val = (f) => { const el = app.querySelector(`[data-vfield="${f}"][data-vid="${id}"]`); return el ? el.value : undefined; };
      const body = {
        unlock_points: Number(val('unlock_points')),
        difficulty: val('difficulty'),
        entry_fee: Math.max(0, Number(val('entry_fee')) || 0),
        prize: Math.max(0, Number(val('prize')) || 0),
        event_weekday: Number(val('event_weekday'))
      };
      try { await api('/api/admin/venues/' + id, { method: 'PUT', body }); toast('اتحفظ'); }
      catch (e) { toast(e.message, 'bad'); }
    });
  }
  if (section === 'settings') {
    $('save-settings').onclick = async () => {
      const body = {};
      app.querySelectorAll('[data-set]').forEach(i => {
        const k = i.dataset.set;
        const raw = i.value.trim();
        body[k] = raw.includes(',') ? raw.split(',').map(Number) : Number(raw);
      });
      try { const r = await api('/api/admin/settings', { method: 'PUT', body: { settings: body } }); toast(`اتحفظ ${r.changed.length} إعداد`); }
      catch (e) { toast(e.message, 'bad'); }
    };
  }
}

/* ================= الراوتر ================= */
async function render() {
  stopMatchTimers();
  closeSheet();
  const { name, args } = parseRoute();
  const publicPages = ['', 'login', 'register', 'privacy'];
  if (!S.user && !publicPages.includes(name)) { location.hash = '#/login'; return; }
  if (S.user && ['', 'login', 'register'].includes(name)) { location.hash = S.user.role === 'student' ? '#/study' : '#/admin'; return; }
  setTabs(name);
  setTimeout(() => { wireCardFlip(app); initTilt(app); }, 60);
  try {
    if (name === '') return pages.login();
    if (name === 'login') return loginPage();
    if (name === 'register') return registerPage();
    if (name === 'home') return homePage();
    if (name === 'study') return studyPage();
    if (name === 'cards') return cardsPage();
    if (name === 'market') return marketPage(args);
    if (name === 'sessions') return sessionsPage();
    if (name === 'session') return sessionPage(args[0]);
    if (name === 'assignment') return assignmentPage(args[0]);
    if (name === 'profile') return profilePage();
    if (name === 'wallet') return walletPage();
    if (name === 'code') return codePage();
    if (name === 'leaderboard') return leaderboardPage();
    if (name === 'points') return pointsPage();
    if (name === 'report') return reportPage(args[0]);
    if (name === 'certificate') return certificatePage(args[0]);
    if (name === 'notifications') return notificationsPage();
    if (name === 'privacy') return privacyPage();
    if (name === 'venues') return venuesPage();
    if (name === 'match') return matchPage(args[0]);
    if (name === 'admin') {
      if (S.user.role === 'student') { location.hash = '#/home'; return; }
      return adminPage(args);
    }
    app.innerHTML = errorState('الصفحة مش موجودة');
  } catch (e) {
    if (e.status === 401) { S.user = null; location.hash = '#/login'; return; }
    app.innerHTML = errorState(e.message);
  }
}

async function boot() {
  try {
    const r = await api('/api/me');
    S.user = r.user;
  } catch (e) { S.user = null; }
  window.addEventListener('hashchange', render);
  if (!location.hash) location.hash = S.user ? (S.user.role === 'student' ? '#/study' : '#/admin') : '#/';
  render();
}
boot();

/* ===== Professional UX polish ===== */
(function(){
  const bar=document.getElementById('route-progress');
  const banner=document.getElementById('net-banner');
  function net(){ if(banner) banner.hidden=navigator.onLine; }
  addEventListener('online',()=>{net(); toast('الاتصال رجع');});
  addEventListener('offline',net); net();
  addEventListener('hashchange',()=>{
    if(bar){bar.className='on'; setTimeout(()=>{bar.className='done'; setTimeout(()=>bar.className='',250);},450);}
    const appEl=document.getElementById('app');
    if(appEl) setTimeout(()=>appEl.focus({preventScroll:true}),60);
    window.scrollTo({top:0,behavior:'instant'});
  });
  document.addEventListener('keydown',e=>{
    if(e.key==='Escape' && typeof closeSheet==='function') closeSheet();
    if(e.key==='/' && !/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)){
      const s=document.querySelector('input[type="search"],input[placeholder*="ابحث"],input[placeholder*="بحث"]');
      if(s){e.preventDefault();s.focus();}
    }
  });
  // password visibility + submit loading state, applied to dynamically rendered forms
  const enhance=()=>{
    document.querySelectorAll('input[type="password"]:not([data-pw])').forEach(inp=>{
      inp.dataset.pw='1'; inp.autocomplete=inp.autocomplete||'current-password';
      const wrap=document.createElement('span'); wrap.className='pw-wrap';
      inp.parentNode.insertBefore(wrap,inp); wrap.appendChild(inp);
      const b=document.createElement('button'); b.type='button'; b.className='pw-toggle'; b.textContent='إظهار'; b.setAttribute('aria-label','إظهار كلمة السر');
      b.onclick=()=>{const show=inp.type==='password'; inp.type=show?'text':'password'; b.textContent=show?'إخفاء':'إظهار'; inp.focus();};
      wrap.appendChild(b);
    });
    document.querySelectorAll('form:not([data-polish])').forEach(f=>{
      f.dataset.polish='1';
      f.addEventListener('submit',()=>{
        const btn=f.querySelector('button[type="submit"],button:not([type])');
        if(btn && !btn.disabled){btn.disabled=true; btn.setAttribute('aria-busy','true'); setTimeout(()=>{btn.disabled=false;btn.removeAttribute('aria-busy');},4000);}
      });
    });
    document.querySelectorAll('img:not([loading])').forEach(img=>{img.loading='lazy'; img.decoding='async';});
  };
  new MutationObserver(()=>enhance()).observe(document.body,{childList:true,subtree:true});
  enhance();
})();
