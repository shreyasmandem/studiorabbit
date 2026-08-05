/* ==========================================================================
   Studiorabbit — interactions

   Every animation a reader can touch is a spring driven from motion.js: it
   starts from the value on screen, inherits the velocity of the gesture that
   preceded it, and can be grabbed and reversed at any frame. Nothing on this
   page waits for an animation to finish before it will listen again.

   Fixed-duration CSS transitions survive only where nothing is being
   manipulated — hover, focus, a one-shot reveal.
   ========================================================================== */

(() => {
  'use strict';

  const { Spring, Tracker, project, rubberband, pressable, haptic, clamp } = window.SR;

  // Read live. Someone can turn this on mid-session, and every consumer below
  // asks at the moment it matters rather than caching an answer from load.
  const mqMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const reduced = () => mqMotion.matches;

  const root = document.documentElement;

  /* The width the scrollbar occupies, so locking the page for the menu does not
     shunt the whole layout sideways. */
  const gutter = () => {
    // Not while the page is locked — the scrollbar is already gone, and
    // measuring then would record zero and undo the compensation.
    if (root.classList.contains('locked')) return;
    root.style.setProperty('--sbw', `${Math.max(0, innerWidth - root.clientWidth)}px`);
  };
  gutter();
  addEventListener('resize', gutter, { passive: true });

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
    const reveal = () => film.classList.add('ready');

    // Time constant, not a per-frame fraction. The old `eased += diff * 0.12`
    // ran at whatever rate the display happened to have, so the same page
    // scrubbed twice as eagerly on a 120Hz panel.
    const TAU = 0.13;

    let eased = 0, running = false, raf = 0, last = 0;

    const tick = (now) => {
      const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
      last = now;

      const dur = vid.duration;
      if (dur) {
        const span = root.scrollHeight - innerHeight;
        const p = span > 0 ? clamp(scrollY / span, 0, 1) : 0;
        root.style.setProperty('--film-p', p.toFixed(4));

        // The fold. First half of the document runs the walkthrough forward,
        // second half runs it back — a full there-and-back across the page.
        const t = PING_PONG ? (p <= 0.5 ? p * 2 : (1 - p) * 2) : p;

        // Chase rather than snap: raw wheel deltas are steppy, and a first-order
        // chase turns them into continuous camera movement.
        const target = t * dur;
        eased += (target - eased) * (1 - Math.exp(-dt / TAU));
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

    const start = () => { if (!running) { running = true; last = 0; raf = requestAnimationFrame(tick); } };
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
    const blocks = [...document.querySelectorAll('[data-drift]')];
    if (!blocks.length) return;

    // Fraction of the run held at full opacity, and the floor it eases to.
    const FLAT = 0.58;
    const MIN_O = 0.12;

    let queued = false;

    const measure = () => {
      queued = false;
      if (reduced()) return;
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
    mqMotion.addEventListener('change', () => {
      // Park everything where it belongs the instant the preference flips.
      for (const el of blocks) { el.style.removeProperty('--d'); el.style.removeProperty('--o'); }
      request();
    });
    measure();
  })();

  /* ======================================================================
     Nav — a material, and a mark of where you are

     The bar is a translucent layer the page runs underneath, not a strip that
     covers it. The indicator answers the first wayfinding question — where am
     I — and it springs between links rather than cutting, so the answer stays
     legible while it changes.
     ====================================================================== */
  const nav = document.getElementById('nav');
  (() => {
    const onScroll = () => nav.classList.toggle('stuck', scrollY > 16);
    onScroll();
    addEventListener('scroll', onScroll, { passive: true });

    const links = [...nav.querySelectorAll('.nav-links a')];
    const ind = nav.querySelector('.nav-ind');
    if (!ind || !links.length) return;

    const targets = links
      .map((a) => ({ a, sec: document.querySelector(a.getAttribute('href')) }))
      .filter((t) => t.sec);

    const sx = new Spring({ damping: 1, response: 0.34, precision: 0.05, onChange: (v) => ind.style.setProperty('--ix', v.toFixed(2)) });
    const sw = new Spring({ damping: 1, response: 0.34, precision: 0.05, onChange: (v) => ind.style.setProperty('--iw', v.toFixed(2)) });
    const so = new Spring({ damping: 1, response: 0.28, precision: 0.002, onChange: (v) => ind.style.setProperty('--io', v.toFixed(3)) });

    let current = null;
    let queued = false;

    const place = (a, jump) => {
      if (a === current) return;
      const first = current === null;
      current = a;

      links.forEach((l) => {
        if (l === a) l.setAttribute('aria-current', 'true');
        else l.removeAttribute('aria-current');
      });

      if (!a) { so.to(0); return; }

      const x = a.offsetLeft;
      const w = a.offsetWidth;
      // Arriving from nothing: put the rule under the right link before showing
      // it, so it fades up in place instead of sliding in from the last one.
      if (first || jump || reduced()) { sx.set(x); sw.set(w); } else { sx.to(x); sw.to(w); }
      so.to(1);
    };

    const scan = () => {
      queued = false;
      // The section the reader is actually reading: the last one whose top has
      // passed the upper third of the viewport.
      const line = innerHeight * 0.34;
      let found = null;
      for (const t of targets) {
        const r = t.sec.getBoundingClientRect();
        if (r.top <= line && r.bottom > line * 0.6) found = t.a;
      }
      place(found);
    };

    const request = () => { if (!queued) { queued = true; requestAnimationFrame(scan); } };
    addEventListener('scroll', request, { passive: true });
    addEventListener('resize', () => { const c = current; current = null; place(c, true); request(); }, { passive: true });
    scan();
  })();

  /* ======================================================================
     Menu sheet

     It grows out of the button that opened it and collapses back into it —
     same path out as in — and it can be thrown away downward at any point,
     including while it is still arriving. Blur radius and scale run together
     so the glass reads as a material turning up, not a rectangle fading in.
     ====================================================================== */
  const burger = document.getElementById('burger');
  const sheet = document.getElementById('drawer');
  (() => {
    if (!burger || !sheet) return;
    const panel = sheet.querySelector('[data-sheet-panel]');
    if (!panel) return;

    let open = false;
    let restore = null;

    const sp = new Spring({           // 0 closed → 1 open
      damping: 1, response: 0.34, precision: 0.002,
      onChange: (v) => sheet.style.setProperty('--sheet', v.toFixed(4)),
      onRest: (v) => { if (v === 0) { sheet.hidden = true; sy.set(0); } },
    });

    // Travel is its own value on its own spring. A large surface on the move is
    // made semi-transparent while it travels — --sheet-d is how far it has been
    // pushed, and the scrim thins with it so the page behind comes back as the
    // panel leaves rather than after it has gone.
    const sy = new Spring({           // drag offset, px
      damping: 0.8, response: 0.34, precision: 0.05,
      onChange: (v) => {
        sheet.style.setProperty('--sheet-y', `${v.toFixed(2)}px`);
        sheet.style.setProperty('--sheet-d', clamp(v / innerHeight, 0, 1).toFixed(4));
      },
    });

    // The burger is deliberately not in this list: it is the way out, and the
    // way out has to stay reachable by every input including the keyboard.
    const behind = [
      document.getElementById('main'),
      document.querySelector('.foot'),
      ...document.querySelectorAll('.nav .mark, .nav-links, .nav-end .btn'),
    ].filter(Boolean);

    const lock = (on) => {
      root.classList.toggle('locked', on);
      behind.forEach((el) => { el.inert = on; });
    };

    const anchor = () => {
      // The sheet scales out of the control that summoned it, so the
      // relationship between the two is never in question.
      const r = burger.getBoundingClientRect();
      panel.style.transformOrigin = `${r.left + r.width / 2}px ${r.top + r.height / 2}px`;
    };

    const setOpen = (next, velocity) => {
      if (next === open) return;
      open = next;
      burger.setAttribute('aria-expanded', String(open));
      burger.setAttribute('aria-label', open ? 'Close menu' : 'Menu');

      if (open) {
        restore = document.activeElement;
        sheet.hidden = false;
        anchor();
        lock(true);
        // Read back forced layout once so the first frame is not the closed one.
        void sheet.offsetWidth;
        sy.set(0);
        sp.to(1, { damping: 1, response: 0.34, velocity });
        (panel.querySelector('a') || panel).focus({ preventScroll: true });
      } else {
        lock(false);
        sp.to(0, { damping: 1, response: 0.3, velocity });
        sy.to(0);
        if (restore && restore.isConnected) restore.focus({ preventScroll: true });
      }
    };

    burger.addEventListener('click', () => setOpen(!open));
    sheet.querySelectorAll('a').forEach((a) => a.addEventListener('click', () => setOpen(false)));
    sheet.querySelector('[data-sheet-scrim]')?.addEventListener('click', () => setOpen(false));

    addEventListener('keydown', (e) => {
      if (!open) return;
      if (e.key === 'Escape') { setOpen(false); burger.focus(); return; }
      if (e.key !== 'Tab') return;
      // Never trap the reader anywhere they cannot leave — but while the sheet
      // is up, Tab belongs to the sheet and to the button that closes it.
      const focusables = [...sheet.querySelectorAll('a[href], button')].concat(burger);
      const first = focusables[0];
      const lastF = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) { lastF.focus(); e.preventDefault(); }
      else if (!e.shiftKey && document.activeElement === lastF) { first.focus(); e.preventDefault(); }
    });

    /* ---- Throw it away ----------------------------------------------- */
    const track = new Tracker();
    let id = null, y0 = 0, base = 0, committed = false, swallow = false;

    // A drag that started on a link must not also follow it. The suppression is
    // armed at release and spent on the very next click, so a later Enter on
    // the same link still works — a sticky flag here silently breaks the
    // keyboard for the rest of the session.
    panel.addEventListener('pointerdown', (e) => {
      if (!open || e.button) return;
      id = e.pointerId;
      y0 = e.clientY;
      base = sy.value;          // grabbing mid-flight starts from where it IS
      committed = false;
      swallow = false;
      sy.stop();
      panel.setPointerCapture(id);
      track.reset(e.clientY);
    });

    panel.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      const dy = e.clientY - y0;
      track.add(e.clientY);
      // Ten pixels of hysteresis: a tap on a link must not read as a throw.
      if (!committed) {
        if (Math.abs(dy) < 10) return;
        committed = true;
        y0 = e.clientY - Math.sign(dy) * 10;
      }
      const raw = base + (e.clientY - y0);
      // Down follows the finger exactly. Up resists — there is nothing up there.
      sy.set(raw >= 0 ? raw : -rubberband(-raw, innerHeight));
    });

    const letGo = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      if (!committed) return;
      swallow = true;
      const v = track.velocity();                    // px/s, down positive
      // Direction of travel decides, not distance. A fast flick down closes
      // even from near the top; a slow drag most of the way that is on its way
      // back up does not.
      const dismiss = v > 220 || (v > -220 && sy.value > innerHeight * 0.22);
      if (dismiss) {
        // Progress runs 1 → 0 as the panel leaves, so a downward throw is a
        // negative velocity in that space.
        setOpen(false, -v / Math.max(1, innerHeight));
        sy.to(innerHeight * 0.5, { damping: 1, response: 0.3, velocity: v });
        haptic('tick');
      } else {
        // It came back: the bounce is earned, the gesture had momentum.
        sy.to(0, { damping: 0.8, response: 0.3, velocity: v });
      }
    };
    panel.addEventListener('pointerup', letGo);
    panel.addEventListener('pointercancel', letGo);
    panel.addEventListener('click', (e) => { if (swallow) { swallow = false; e.preventDefault(); } }, true);

    addEventListener('resize', () => { if (open) anchor(); }, { passive: true });
  })();

  /* ---------- Reveals ---------- */
  (() => {
    const items = document.querySelectorAll('[data-reveal]');
    if (!('IntersectionObserver' in window)) {
      items.forEach((el) => el.classList.add('seen'));
      return;
    }
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => {
        if (!en.isIntersecting) return;
        const el = en.target;
        const sibs = [...el.parentElement.children].filter((n) => n.hasAttribute('data-reveal'));
        el.style.transitionDelay = reduced() ? '0ms' : `${Math.min(Math.max(0, sibs.indexOf(el)) * 70, 350)}ms`;
        el.classList.add('seen');
        io.unobserve(el);
      });
    }, { threshold: 0.1, rootMargin: '0px 0px -6% 0px' });
    items.forEach((el) => io.observe(el));
  })();

  /* ======================================================================
     Works — the strip is an object you can take hold of

     The section is taller than the viewport by exactly the strip's overflow,
     and its inner sticks for that distance, so scrolling down carries the
     gallery across. Because the section's spare height IS the track's
     overflow, the mapping is 1:1 — which means the strip can also simply be
     dragged, and the page scroll follows the finger pixel for pixel.

     Three states share one presentation value:
       idle  — scroll leads, the track follows on a short spring
       drag  — the finger leads, no smoothing at all, and the ends resist
       fling — momentum leads: projected, snapped to a plate, handed the
               release velocity so there is no seam where the drag stopped
     ====================================================================== */
  const pin = document.querySelector('[data-pin]');
  (() => {
    if (!pin) return;
    const track = pin.querySelector('[data-pin-track]');
    if (!track) return;

    // Touch keeps the native horizontal scroller: hijacking vertical scroll on a
    // phone fights the OS, and the OS already has better momentum than we do.
    const eligible = () => matchMedia('(any-pointer: fine)').matches
      && matchMedia('(min-width: 861px)').matches
      && !reduced();

    let overflow = 0, top = 0, snaps = [], armed = false;
    let mode = 'idle';
    let band = 0;

    const write = () => track.style.setProperty('--x', (sx.value + band).toFixed(2));

    // Every scroll position this section writes is remembered, so a scroll it
    // did NOT write can be told apart from one it did. That is the whole basis
    // for knowing when to let go.
    let written = -1;
    const toScroll = (x) => {
      const y = top + clamp(x, 0, overflow);
      written = y;
      scrollTo({ top: y, behavior: 'instant' });
    };

    const sx = new Spring({
      damping: 1, response: 0.13, precision: 0.05,
      onChange: () => { write(); if (mode === 'fling') toScroll(sx.value); },
      onRest: () => { if (mode === 'fling') mode = 'idle'; },
    });

    const sb = new Spring({
      damping: 0.8, response: 0.34, precision: 0.05,
      onChange: (v) => { band = v; write(); },
    });

    const measure = () => {
      if (!eligible()) { armed = false; pin.classList.remove('pinned'); pin.style.height = ''; return; }
      pin.classList.add('pinned');
      pin.style.height = 'auto';
      overflow = Math.max(0, track.scrollWidth - innerWidth);
      // No overflow means nothing to travel; leave it as an ordinary section.
      if (overflow < 40) { armed = false; pin.classList.remove('pinned'); pin.style.height = ''; return; }
      pin.style.height = `${innerHeight + overflow}px`;
      top = pin.getBoundingClientRect().top + scrollY;

      const pad = parseFloat(getComputedStyle(track).paddingLeft) || 0;
      snaps = [...track.children].map((c) => clamp(c.offsetLeft - pad, 0, overflow));
      if (snaps[snaps.length - 1] !== overflow) snaps.push(overflow);

      armed = true;
      sx.set(clamp(scrollY - top, 0, overflow));
    };

    const nearest = (x) => snaps.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a), snaps[0]);

    /* ---- idle: scroll leads --------------------------------------- */
    const follow = () => {
      if (!armed || mode !== 'idle') return;
      sx.to(clamp(scrollY - top, 0, overflow), { damping: 1, response: 0.13 });
    };

    // Momentum owns the page scroll while it runs, which means it has to give
    // it back the moment anything else asks for it. A scroll position this
    // section did not write is somebody else steering — a nav link, the
    // keyboard, the scrollbar, a find-in-page hit — and momentum yields to all
    // of them immediately rather than dragging the reader back.
    addEventListener('scroll', () => {
      if (mode === 'fling' && Math.abs(scrollY - written) > 2) { mode = 'idle'; sx.stop(); }
      follow();
    }, { passive: true });

    /* ---- drag: the finger leads ------------------------------------ */
    const vt = new Tracker();
    let id = null, gx = 0, gv = 0, moved = false, swallow = false;

    track.addEventListener('pointerdown', (e) => {
      if (!armed || e.button) return;
      if (e.pointerType === 'touch') return;   // the OS does this better
      id = e.pointerId;
      gx = e.clientX;
      gv = sx.value;                            // where it IS, mid-fling included
      moved = false;
      swallow = false;
      mode = 'drag';
      sx.stop(); sb.stop();
      track.setPointerCapture(id);
      pin.classList.add('dragging');
      vt.reset(e.clientX);
    });

    track.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      vt.add(e.clientX);
      const dx = e.clientX - gx;
      if (!moved) {
        if (Math.abs(dx) < 8) return;
        moved = true;
        gx = e.clientX - Math.sign(dx) * 8;    // absorb the threshold, no jump
      }
      const want = gv - (e.clientX - gx);

      // Past either end the track keeps moving, but less and less of the way —
      // the boundary is felt rather than hit.
      if (want < 0) { sx.set(0); sb.set(-rubberband(-want, innerWidth)); }
      else if (want > overflow) { sx.set(overflow); sb.set(rubberband(want - overflow, innerWidth)); }
      else { sx.set(want); sb.set(0); }

      toScroll(sx.value);
    });

    const release = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      pin.classList.remove('dragging');
      if (!moved) { mode = 'idle'; sb.to(0); return; }
      swallow = true;

      // Pointer moving right means the track travels left: velocities invert.
      const v = -vt.velocity();
      // Land where the throw was going, then take the nearest plate to THAT —
      // not the nearest plate to where the finger happened to stop.
      const targetX = clamp(nearest(clamp(sx.value + project(v), 0, overflow)), 0, overflow);

      mode = 'fling';
      // Damping 1.0, despite this being a momentum gesture: an overshoot here
      // overshoots the page scroll too, which would spill into the next
      // section. The bounce is spent on the rubber band instead, where it is
      // contained.
      sx.to(targetX, { damping: 1, response: 0.42, velocity: v });
      sb.to(0, { damping: 0.8, response: 0.34, velocity: v });
    };
    track.addEventListener('pointerup', release);
    track.addEventListener('pointercancel', release);
    track.addEventListener('dragstart', (e) => e.preventDefault());
    track.addEventListener('click', (e) => { if (swallow) { swallow = false; e.preventDefault(); } }, true);

    // Wheel and touch are caught on the input itself rather than a frame later
    // when the scroll lands — a gesture should never have to fight momentum,
    // not even for one frame.
    const yield_ = () => { if (mode === 'fling') { mode = 'idle'; sx.stop(); } };
    addEventListener('wheel', yield_, { passive: true });
    addEventListener('touchstart', yield_, { passive: true });
    // Deliberately NOT keydown: the strip's own arrow keys bubble to window, so
    // yielding here would cancel the very animation they just started. The
    // scroll-mismatch check above catches keyboard scrolling a frame later,
    // which is soon enough for a key and precise enough not to misfire.

    track.addEventListener('keydown', (e) => {
      if (!armed) return;
      const dir = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      const i = snaps.indexOf(nearest(sx.value));
      const next = snaps[clamp(i + dir, 0, snaps.length - 1)];
      mode = 'fling';
      sx.to(next, { damping: 1, response: 0.4 });
    });

    measure();
    // Plates are lazy-loaded, so the track's width is not final at parse time.
    addEventListener('load', measure);
    let rt = 0;
    addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(measure, 150); }, { passive: true });
    mqMotion.addEventListener('change', measure);
  })();

  /* ---------- Works strip: drag the native scroller, with momentum ----------
     The fallback path — narrow viewports, coarse pointers, reduced motion.
     Touch is left entirely alone; the OS owns that. */
  (() => {
    const strip = document.getElementById('strip');
    if (!strip) return;

    const vt = new Tracker();
    let id = null, x0 = 0, left0 = 0, moved = false, swallow = false;

    const sl = new Spring({
      damping: 1, response: 0.4, precision: 0.5,
      onChange: (v) => { strip.scrollLeft = v; },
    });

    strip.addEventListener('pointerdown', (e) => {
      if (pin && pin.classList.contains('pinned')) return;
      if (e.pointerType === 'touch' || e.button) return;
      id = e.pointerId; x0 = e.clientX; left0 = strip.scrollLeft; moved = false; swallow = false;
      sl.stop();
      strip.classList.add('dragging');
      vt.reset(e.clientX);
    });

    strip.addEventListener('pointermove', (e) => {
      if (e.pointerId !== id) return;
      vt.add(e.clientX);
      const dx = e.clientX - x0;
      if (!moved) { if (Math.abs(dx) < 8) return; moved = true; x0 = e.clientX - Math.sign(dx) * 8; }
      strip.scrollLeft = left0 - (e.clientX - x0);
    });

    const release = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      strip.classList.remove('dragging');
      if (!moved) return;
      swallow = true;
      const v = -vt.velocity();
      const max = strip.scrollWidth - strip.clientWidth;
      const cards = [...strip.children].map((c) => clamp(c.offsetLeft - strip.offsetLeft, 0, max));
      const landing = clamp(strip.scrollLeft + project(v), 0, max);
      const target = cards.reduce((a, b) => (Math.abs(b - landing) < Math.abs(a - landing) ? b : a), 0);
      sl.value = strip.scrollLeft;
      sl.to(target, { velocity: v });
    };
    strip.addEventListener('pointerup', release);
    strip.addEventListener('pointercancel', release);
    strip.addEventListener('click', (e) => { if (swallow) { swallow = false; e.preventDefault(); } }, true);

    strip.addEventListener('keydown', (e) => {
      if (pin && pin.classList.contains('pinned')) return;
      const step = strip.clientWidth * 0.7;
      if (e.key === 'ArrowRight') { strip.scrollBy({ left: step, behavior: 'smooth' }); e.preventDefault(); }
      if (e.key === 'ArrowLeft') { strip.scrollBy({ left: -step, behavior: 'smooth' }); e.preventDefault(); }
    });
  })();

  /* ======================================================================
     Press

     Feedback on the way down, not on the click. Everything a reader can
     activate gets it, and how it reads is CSS's problem — under reduced
     motion the same signal becomes a lift in tone rather than a scale.
     ====================================================================== */
  document.querySelectorAll('.btn, .burger, .mark, .sect').forEach((el) => pressable(el));
  document.querySelectorAll('.sheet-panel a').forEach((el) => pressable(el, { scale: 0.985 }));

  /* ======================================================================
     Form

     Four kinds of feedback, kept apart: status while it is in flight,
     completion when it lands, a warning when the form is short, an error on
     the field that is wrong. Validation is inline — nobody should learn what
     they got wrong from a summary at the bottom.
     ====================================================================== */
  (() => {
    const form = document.getElementById('cform');
    if (!form) return;
    const status = document.getElementById('fstatus');

    const says = {
      'f-name': 'Tell us who to address the reply to.',
      'f-phone': 'A number we can reach you on.',
      'f-email': 'We need a valid email to reply to.',
      'f-msg': 'A sentence on the starting condition is enough.',
    };

    const say = (text, kind) => {
      status.textContent = text;
      if (kind) status.dataset.state = kind; else delete status.dataset.state;
    };

    const check = (input) => {
      const fld = input.closest('.fld');
      const slot = fld.querySelector('.ferr');
      const ok = input.checkValidity() && input.value.trim() !== '';
      fld.classList.toggle('bad', !ok);
      input.setAttribute('aria-invalid', String(!ok));
      if (slot) {
        slot.textContent = ok ? '' : (says[input.id] || 'This field is required.');
        input.setAttribute('aria-describedby', slot.id || (slot.id = `${input.id}-err`));
      }
      return ok;
    };

    const required = [...form.querySelectorAll('input[required], textarea[required]')];
    required.forEach((input) => {
      // An empty field you merely passed through is not yet a mistake.
      input.addEventListener('blur', () => { if (input.value.trim() !== '') check(input); });
      input.addEventListener('input', () => { if (input.closest('.fld').classList.contains('bad')) check(input); });
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!required.map(check).every(Boolean)) {
        say('Some entries are incomplete.', 'warn');
        haptic('error');
        required.find((i) => !i.checkValidity() || i.value.trim() === '')?.focus();
        return;
      }

      const submit = form.querySelector('button[type="submit"]');
      const label = submit.querySelector('.btn-label');
      const original = label.textContent;
      submit.disabled = true;
      label.textContent = 'Sending…';
      say('Sending your enquiry…', 'busy');

      // No backend wired yet — connect this to a real handler before launch.
      setTimeout(() => {
        label.textContent = 'Sent';
        say('Received. We reply within one working day.', 'done');
        haptic('commit');
        form.reset();
        form.querySelectorAll('.bad').forEach((f) => f.classList.remove('bad'));
        form.querySelectorAll('[aria-invalid]').forEach((f) => f.removeAttribute('aria-invalid'));
        setTimeout(() => { label.textContent = original; submit.disabled = false; say(''); }, 4200);
      }, 700);
    });
  })();

  /* ---------- Bengaluru clock ----------
     One studio, one city. The bar states the hour there rather than carrying
     filler. Fixed to Asia/Kolkata so it reads the studio's time, not the
     visitor's — that is the whole point of showing it. */
  (() => {
    const clock = document.getElementById('clock');
    if (!clock) return;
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
  })();

  document.getElementById('year').textContent = `© ${new Date().getFullYear()} Studiorabbit`;
})();
