(() => {
  const reduceQuery = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduceQuery.matches) return;

  /* لوجو كودي في الهوم: ميل 3D ناعم مع الماوس/اللمس، والطفو واللمعة في CSS */
  const heroStates = new WeakMap();

  function heroState(el) {
    let state = heroStates.get(el);
    if (!state) {
      state = { rx: 0, ry: 0, targetRx: 0, targetRy: 0, raf: 0 };
      heroStates.set(el, state);
    }
    return state;
  }

  function paintHero(el, state) {
    el.style.setProperty('--rx', state.rx.toFixed(2) + 'deg');
    el.style.setProperty('--ry', state.ry.toFixed(2) + 'deg');
  }

  function animateHero(el) {
    const state = heroState(el);
    if (state.raf) return;
    const step = () => {
      state.raf = 0;
      if (reduceQuery.matches || !el.isConnected) {
        state.rx = state.ry = state.targetRx = state.targetRy = 0;
        paintHero(el, state);
        el.classList.remove('is-active');
        return;
      }
      state.rx += (state.targetRx - state.rx) * 0.12;
      state.ry += (state.targetRy - state.ry) * 0.12;
      if (Math.abs(state.targetRx - state.rx) < 0.02) state.rx = state.targetRx;
      if (Math.abs(state.targetRy - state.ry) < 0.02) state.ry = state.targetRy;
      paintHero(el, state);
      if (state.rx !== state.targetRx || state.ry !== state.targetRy) {
        state.raf = requestAnimationFrame(step);
      }
    };
    state.raf = requestAnimationFrame(step);
  }

  function moveHero(el, e) {
    if (reduceQuery.matches) return;
    const r = el.getBoundingClientRect();
    if (!r.width || !r.height) return;
    const x = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    const y = Math.min(1, Math.max(0, (e.clientY - r.top) / r.height));
    const state = heroState(el);
    state.targetRx = (0.5 - y) * 9;
    state.targetRy = (x - 0.5) * 11;
    el.style.setProperty('--mx', (x * 100).toFixed(1) + '%');
    el.style.setProperty('--my', (y * 100).toFixed(1) + '%');
    el.classList.add('is-active');
    animateHero(el);
  }

  function resetHero(el) {
    const state = heroState(el);
    state.targetRx = 0;
    state.targetRy = 0;
    el.classList.remove('is-active');
    animateHero(el);
  }

  document.addEventListener('pointermove', (e) => {
    const hero = e.target.closest('[data-codi-logo-motion]');
    if (hero) moveHero(hero, e);
  }, { passive: true });
  document.addEventListener('pointerdown', (e) => {
    const hero = e.target.closest('[data-codi-logo-motion]');
    if (hero) moveHero(hero, e);
  }, { passive: true });
  document.addEventListener('pointerout', (e) => {
    const hero = e.target.closest('[data-codi-logo-motion]');
    if (hero && !hero.contains(e.relatedTarget)) resetHero(hero);
  }, { passive: true });
  ['pointerup', 'pointercancel'].forEach((type) => {
    document.addEventListener(type, (e) => {
      const hero = e.target.closest('[data-codi-logo-motion]');
      if (hero && e.pointerType !== 'mouse') resetHero(hero);
    }, { passive: true });
  });

  const selector = '.logo3d,.bundle,.vh,.feature,.fut';
  document.addEventListener('pointermove', (e) => {
    if (reduceQuery.matches) return;
    const el = e.target.closest(selector);
    document.querySelectorAll('.tilt3d').forEach(x => { if (x !== el) x.style.transform = ''; });
    if (!el) return;
    el.classList.add('tilt3d');
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - .5;
    const y = (e.clientY - r.top) / r.height - .5;
    el.style.transform = `perspective(800px) rotateX(${(-y * 10).toFixed(2)}deg) rotateY(${(x * 12).toFixed(2)}deg) translateY(-3px)`;
  }, { passive: true });
  document.addEventListener('pointerleave', () => document.querySelectorAll('.tilt3d').forEach(x => x.style.transform = ''), true);
})();
