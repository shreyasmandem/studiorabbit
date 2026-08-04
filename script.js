/* Studiorabbit — interactions */

(() => {
  'use strict';

  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clamp = (n, lo, hi) => (n < lo ? lo : n > hi ? hi : n);

  /* ======================================================================
     The film
     One walkthrough behind the whole document. Total page scroll drives the
     playhead — not a section, not a pinned stage. The mapping is folded, so
     scrolling to the middle of the page walks all the way into the building
     and scrolling on to the end walks back out of it.
     ====================================================================== */
  (() => {
    // false = straight run: top of page is the first frame, bottom is the last,
    // and only reversing your scroll direction plays it backwards.
    const PING_PONG = true;

    const film = document.querySelector('[data-film]');
    if (!film) return;
    const vid = film.querySelector('video');
    if (!vid) return;

    // The film NEVER plays itself. Not on reduced motion, not on touch, not as a
    // fallback. An earlier build autoplayed a loop whenever scrubbing was gated
    // off, and since Windows with animation effects disabled reports
    // prefers-reduced-motion, that branch swallowed ordinary desktop users and
    // turned the whole thing into background video. Scroll is the only thing that
    // is ever allowed to move this.
    //
    // Reduced motion is respected by the drift engine, which stays off. Scrubbing
    // itself is user-driven — it moves only as far as the reader moves — so it is
    // not the unbidden motion that setting exists to suppress.
    const root = document.documentElement;
    const reveal = () => film.classList.add('ready');

    let eased = 0, running = false, raf = 0;

    const tick = () => {
      const dur = vid.duration;
      if (dur) {
        const span = root.scrollHeight - innerHeight;
        const p = span > 0 ? clamp(scrollY / span, 0, 1) : 0;
        root.style.setProperty('--film-p', p.toFixed(4));

        // The fold. First half of the document runs the walkthrough forward,
        // second half runs it back — a full there-and-back across the page.
        const t = PING_PONG ? (p <= 0.5 ? p * 2 : (1 - p) * 2) : p;

        // Chase rather than snap: raw wheel deltas are steppy, easing turns them
        // into continuous camera movement.
        const target = t * dur;
        eased += (target - eased) * 0.12;
        if (Math.abs(target - eased) < 0.004) eased = target;

        // Assigning currentTime during an in-flight seek queues work the decoder
        // cannot clear, which reads as lag. Let it land unless we have drifted far.
        const delta = Math.abs(vid.currentTime - eased);
        if (delta > 1 / 60 && (!vid.seeking || delta > 0.3)) {
          try { vid.currentTime = eased; } catch (e) { /* seek before metadata */ }
        }
      }
      raf = requestAnimationFrame(tick);
    };

    const start = () => { if (!running) { running = true; raf = requestAnimationFrame(tick); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    vid.addEventListener('loadedmetadata', () => { vid.pause(); reveal(); start(); }, { once: true });
    // A failing <source> raises no event on the <video> — it only leaves
    // networkState at NO_SOURCE — so the poster needs revealing either way.
    vid.addEventListener('error', reveal, { once: true });
    setTimeout(reveal, 2500);

    vid.preload = 'auto';
    vid.load();

    document.addEventListener('visibilitychange', () => { if (document.hidden) stop(); else start(); });
  })();

  /* ======================================================================
     Drift
     Every marked block is tied to its own distance from the viewport centre,
     so the page never sits still while the film moves behind it. --d runs
     -1 (entering from below) → 0 (centred) → 1 (leaving above).
     ====================================================================== */
  (() => {
    if (reduce) return;
    const blocks = [...document.querySelectorAll('[data-drift]')];
    if (!blocks.length) return;

    // Fraction of the run held at full opacity, and the floor it eases to.
    const FLAT = 0.58;
    const MIN_O = 0.12;

    let queued = false;

    const measure = () => {
      queued = false;
      const vh = innerHeight;
      const half = vh / 2;
      for (const el of blocks) {
        const r = el.getBoundingClientRect();
        // Skip anything comfortably off-screen; its --d is already parked.
        if (r.bottom < -240 || r.top > vh + 240) continue;
        const centre = r.top + r.height / 2;
        const d = clamp((half - centre) / (half + r.height / 2), -1, 1);
        el.style.setProperty('--d', d.toFixed(3));

        // Visibility curve. Flat through the middle of the run so nothing fades
        // while it is being read, then eased away at the extremes. Never reaches
        // zero — type that vanishes early reads as a bug, not as motion.
        const a = Math.abs(d);
        const t = a <= FLAT ? 0 : (a - FLAT) / (1 - FLAT);
        el.style.setProperty('--o', (1 - t * t * (1 - MIN_O)).toFixed(3));
      }
    };

    const request = () => { if (!queued) { queued = true; requestAnimationFrame(measure); } };

    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', request, { passive: true });
    measure();
  })();

  /* ---------- Nav ---------- */
  const nav = document.getElementById('nav');
  const onScroll = () => nav.classList.toggle('stuck', scrollY > 16);
  onScroll();
  addEventListener('scroll', onScroll, { passive: true });

  /* ---------- Drawer ---------- */
  const burger = document.getElementById('burger');
  const drawer = document.getElementById('drawer');
  const setDrawer = (open) => {
    burger.setAttribute('aria-expanded', String(open));
    drawer.hidden = !open;
    document.body.style.overflow = open ? 'hidden' : '';
  };
  burger.addEventListener('click', () => setDrawer(drawer.hidden));
  drawer.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setDrawer(false)));
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !drawer.hidden) { setDrawer(false); burger.focus(); } });

  /* ---------- Reveals ---------- */
  const items = document.querySelectorAll('[data-reveal]');
  if (!('IntersectionObserver' in window) || reduce) {
    items.forEach((el) => el.classList.add('seen'));
  } else {
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target;
        const sibs = [...el.parentElement.children].filter((n) => n.hasAttribute('data-reveal'));
        el.style.transitionDelay = `${Math.min(Math.max(0, sibs.indexOf(el)) * 70, 350)}ms`;
        el.classList.add('seen');
        io.unobserve(el);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });
    items.forEach((el) => io.observe(el));
  }

  /* ======================================================================
     Works — vertical scroll drives horizontal travel

     The section is made taller than the viewport by exactly the track's
     overflow. Its inner sticks for that distance while the track slides left,
     so one continuous downward scroll carries the gallery across and then
     releases into the next section.

     Height has to be set here rather than in CSS because it depends on the
     measured track width, which depends on the font and the viewport.
     ====================================================================== */
  const pin = document.querySelector('[data-pin]');
  (() => {
    if (!pin) return;
    const track = pin.querySelector('[data-pin-track]');
    if (!track) return;

    // Touch keeps the native horizontal scroller: hijacking vertical scroll on a
    // phone fights the OS and strands people mid-section.
    const ok = matchMedia('(any-pointer: fine)').matches
      && matchMedia('(min-width: 861px)').matches
      && !reduce;
    if (!ok) return;

    let overflow = 0, eased = 0, raf = 0, running = false;

    const measure = () => {
      pin.classList.add('pinned');
      pin.style.height = 'auto';
      overflow = Math.max(0, track.scrollWidth - innerWidth);
      // No overflow means nothing to travel; leave it as an ordinary section.
      if (overflow < 40) { pin.classList.remove('pinned'); pin.style.height = ''; return false; }
      pin.style.height = `${innerHeight + overflow}px`;
      return true;
    };

    const tick = () => {
      const span = pin.offsetHeight - innerHeight;
      const p = span > 0 ? clamp(-pin.getBoundingClientRect().top / span, 0, 1) : 0;
      const target = p * overflow;
      eased += (target - eased) * 0.14;
      if (Math.abs(target - eased) < 0.3) eased = target;
      track.style.setProperty('--x', eased.toFixed(1));
      raf = requestAnimationFrame(tick);
    };

    const start = () => { if (!running) { running = true; raf = requestAnimationFrame(tick); } };
    const stop = () => { running = false; cancelAnimationFrame(raf); };

    if (!measure()) return;

    // Cards are lazy-loaded, so the track's width is not final at DOMContentLoaded.
    addEventListener('load', measure);
    let rt = 0;
    addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(measure, 150); }, { passive: true });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(([en]) => { if (en.isIntersecting) start(); else stop(); },
        { rootMargin: '10% 0px' }).observe(pin);
    } else { start(); }
  })();

  /* ---------- Works strip: drag to scroll (only when not pinned) ---------- */
  const strip = document.getElementById('strip');
  if (strip && !(pin && pin.classList.contains('pinned'))) {
    let down = false, startX = 0, startLeft = 0, moved = 0;

    strip.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'touch') return;      // let native touch scrolling do its job
      down = true; moved = 0;
      startX = e.clientX;
      startLeft = strip.scrollLeft;
      strip.classList.add('dragging');
    });
    strip.addEventListener('pointermove', (e) => {
      if (!down) return;
      const dx = e.clientX - startX;
      moved = Math.abs(dx);
      strip.scrollLeft = startLeft - dx;
    });
    const endDrag = () => { down = false; strip.classList.remove('dragging'); };
    strip.addEventListener('pointerup', endDrag);
    strip.addEventListener('pointerleave', endDrag);
    strip.addEventListener('click', (e) => { if (moved > 6) e.preventDefault(); }, true);

    strip.addEventListener('keydown', (e) => {
      const step = strip.clientWidth * 0.7;
      if (e.key === 'ArrowRight') { strip.scrollBy({ left: step, behavior: 'smooth' }); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { strip.scrollBy({ left: -step, behavior: 'smooth' }); e.preventDefault(); }
    });
  }

  /* ---------- Form ---------- */
  const form = document.getElementById('cform');
  const status = document.getElementById('fstatus');
  const says = {
    'f-name': 'Tell us who to address the reply to.',
    'f-phone': 'A number we can reach you on.',
    'f-email': 'We need a valid email to reply to.',
    'f-msg': 'A sentence on the starting condition is enough.',
  };

  const check = (input) => {
    const fld = input.closest('.fld');
    const slot = fld.querySelector('.ferr');
    const ok = input.checkValidity() && input.value.trim() !== '';
    fld.classList.toggle('bad', !ok);
    if (slot) slot.textContent = ok ? '' : (says[input.id] || 'This field is required.');
    return ok;
  };

  const required = [...form.querySelectorAll('input[required], textarea[required]')];
  required.forEach((input) => {
    input.addEventListener('blur', () => { if (input.value.trim() !== '') check(input); });
    input.addEventListener('input', () => { if (input.closest('.fld').classList.contains('bad')) check(input); });
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    if (!required.map(check).every(Boolean)) {
      status.textContent = 'Some entries are incomplete.';
      required.find((i) => !i.checkValidity() || i.value.trim() === '')?.focus();
      return;
    }

    const submit = form.querySelector('button[type="submit"]');
    const label = submit.querySelector('.btn-label');
    const original = label.textContent;
    submit.disabled = true;
    label.textContent = 'Sending…';

    // No backend wired yet — connect this to a real handler before launch.
    setTimeout(() => {
      label.textContent = 'Sent';
      status.textContent = 'Received. We reply within one working day.';
      form.reset();
      form.querySelectorAll('.bad').forEach((f) => f.classList.remove('bad'));
      setTimeout(() => { label.textContent = original; submit.disabled = false; status.textContent = ''; }, 4200);
    }, 700);
  });

  /* ---------- Bengaluru clock ----------
     One studio, one city. The bar states the hour there rather than carrying
     filler. Fixed to Asia/Kolkata so it reads the studio's time, not the
     visitor's — that is the whole point of showing it. */
  const clock = document.getElementById('clock');
  if (clock) {
    const fmt = new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', hour12: false,
    });
    const tick = () => {
      const now = new Date();
      clock.textContent = fmt.format(now);
      clock.setAttribute('datetime', now.toISOString());
    };
    tick();
    setInterval(tick, 15000);
  }

  document.getElementById('year').textContent = `© ${new Date().getFullYear()} Studiorabbit`;
})();
