(() => {
  'use strict';
  document.querySelectorAll('[data-merge]').forEach(root => {
    const items = [...root.querySelectorAll('.List li')];
    const num = root.querySelector('.MgNum');
    const text = root.querySelector('.MgText');
    const bar = root.querySelector('.MgBar b');
    const now = root.querySelector('.MergeNow');
    const phase = root.querySelector('.MgPhase');
    if (!items.length) return;
    root.classList.add('Live');
    let active = -1, ticking = false;

    function set(i) {
      if (i === active) return;
      active = i;
      items.forEach((li, k) => {
        li.classList.toggle('Active', k === i);
        li.classList.toggle('Past', k < i);
        if (k === i) li.setAttribute('aria-current', 'step'); else li.removeAttribute('aria-current');
      });
      const li = items[i];
      num.textContent = String(i + 1).padStart(2, '0');
      text.textContent = li.dataset.text;
      if (phase) phase.textContent = li.dataset.phase || '';
      bar.style.transform = 'scaleX(' + ((i + 1) / items.length).toFixed(3) + ')';
      now.classList.remove('Swap'); void now.offsetWidth; now.classList.add('Swap');
    }

    function update() {
      ticking = false;
      const box = root.getBoundingClientRect();
      if (box.bottom < 0 || box.top > innerHeight) return;
      const mid = innerHeight * 0.5;
      let best = 0, dist = Infinity;
      items.forEach((li, k) => {
        const r = li.getBoundingClientRect();
        const d = Math.abs(r.top + r.height / 2 - mid);
        if (d < dist) { dist = d; best = k; }
      });
      set(best);
    }

    const request = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', request);
    update();
  });
})();
