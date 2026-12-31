(() => {
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (reduce) return;
  const selector = '.logo3d,.bundle,.vh,.feature,.fut';
  document.addEventListener('pointermove', (e) => {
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
