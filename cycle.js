/* Diagramme « méthode en cycle » (_includes/cycle.html) : rotation auto toutes les 5 s, survol ou clic sur un quart de cercle. */
(() => {
  'use strict';
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  document.querySelectorAll('[data-cycle]').forEach(root => {
    const segs = [...root.querySelectorAll('.Seg')];
    const tabs = [...root.querySelectorAll('.CycleTab')];
    const items = [...root.querySelectorAll('.CycleItem')];
    const num = root.querySelector('.CycleCore .Num');
    const cap = root.querySelector('.CycleCore .Cap');
    const n = Math.min(segs.length, tabs.length, items.length);
    if (!n) return;
    const INTERVAL = Math.max(1500, parseInt(root.dataset.interval, 10) || 5000);
    root.style.setProperty('--Interval', INTERVAL + 'ms');

    let idx = 0, timer = null, startedAt = 0, remaining = INTERVAL;
    let hovering = false, focusing = false, visible = false;

    function set(i) {
      idx = (i + n) % n;
      segs.forEach((s, k) => s.classList.toggle('Active', k === idx));
      tabs.forEach((t, k) => {
        const on = k === idx;
        t.setAttribute('aria-selected', on ? 'true' : 'false');
        t.tabIndex = on ? 0 : -1;
        t.classList.toggle('Active', on);
      });
      items.forEach((it, k) => { it.hidden = k !== idx; });
      num.textContent = '0' + (idx + 1);
      cap.textContent = tabs[idx].querySelector('.Name').textContent;
      // relance l'animation de la barre de progression
      root.classList.remove('Run'); void root.offsetWidth; root.classList.add('Run');
      remaining = INTERVAL;
      if (timer) { clearTimeout(timer); timer = null; startedAt = 0; schedule(); }
    }

    function schedule() {
      if (reduce || hovering || focusing || !visible || timer) return;
      startedAt = Date.now();
      timer = setTimeout(() => { timer = null; startedAt = 0; set(idx + 1); schedule(); }, remaining);
    }
    function halt() {
      if (timer) { clearTimeout(timer); timer = null; remaining = Math.max(400, remaining - (Date.now() - startedAt)); startedAt = 0; }
    }
    function sync() {
      const paused = hovering || focusing || !visible || reduce;
      root.classList.toggle('IsPaused', paused);
      paused ? halt() : schedule();
    }

    // survol / clic d'un quart de cercle
    segs.forEach((s, k) => {
      s.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') set(k); });
      s.addEventListener('click', () => set(k));
    });
    tabs.forEach((t, k) => {
      t.addEventListener('click', () => set(k));
      t.addEventListener('keydown', e => {
        const key = e.key;
        if (key !== 'ArrowRight' && key !== 'ArrowLeft' && key !== 'Home' && key !== 'End') return;
        e.preventDefault();
        const to = key === 'Home' ? 0 : key === 'End' ? n - 1 : k + (key === 'ArrowRight' ? 1 : -1);
        set(to); tabs[idx].focus();
      });
    });

    // pause pendant la lecture (souris ou clavier) et hors écran
    root.querySelector('.CycleBody').addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') { hovering = true; sync(); } });
    root.querySelector('.CycleBody').addEventListener('pointerleave', () => { hovering = false; sync(); });
    root.addEventListener('focusin', () => { focusing = true; sync(); });
    root.addEventListener('focusout', () => { focusing = false; sync(); });
    new IntersectionObserver(entries => { visible = entries[0].isIntersecting; sync(); }, {threshold: 0.35}).observe(root);
    document.addEventListener('visibilitychange', () => { if (document.hidden) halt(); else sync(); });

    set(0);
  });
})();
