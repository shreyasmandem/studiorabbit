/* ==========================================================================
   Studiorabbit — motion primitives

   Everything the page can be touched by runs on a spring, because a spring is
   the only model that survives being interrupted: it animates from wherever the
   value actually is, it carries velocity through a re-target, and a new input
   is just a new target rather than a new animation.

   Parameterised the way Apple parameterises it — damping ratio and response,
   not mass/stiffness/damping. Damping 1.0 is the house default (critically
   damped, no overshoot); bounce is spent only where the gesture itself carried
   momentum.

   No dependencies, no build step. window.SR is the whole surface.
   ========================================================================== */
(() => {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (n, lo, hi) => (n < lo ? lo : n > hi ? hi : n);

  /* ------------------------------------------------------------------
     One clock for every spring on the page.

     N springs on N rAF loops means N callbacks fighting over the same
     frame with no defined order. One ticker, one dt, one write pass.
     ------------------------------------------------------------------ */
  const live = new Set();
  let raf = 0;
  let last = 0;

  function frame(now) {
    // A tab that was backgrounded returns with a multi-second gap. Clamping dt
    // to two frames means the spring resumes rather than teleporting.
    const dt = last ? Math.min((now - last) / 1000, 1 / 30) : 1 / 60;
    last = now;
    for (const s of live) s.step(dt);
    if (live.size) raf = requestAnimationFrame(frame);
    else { raf = 0; last = 0; }
  }

  function wake() {
    if (!raf) { last = 0; raf = requestAnimationFrame(frame); }
  }

  /* ------------------------------------------------------------------
     Spring

     Integrated analytically rather than with Euler steps, so the motion is
     identical at 60Hz, 120Hz and on a frame the browser dropped. A per-frame
     lerp — `v += (target - v) * 0.12` — is none of those things: it runs twice
     as fast on a 120Hz display, which is a real bug you can feel.
     ------------------------------------------------------------------ */
  class Spring {
    constructor(opts = {}) {
      this.value = opts.value || 0;
      this.target = this.value;
      this.velocity = opts.velocity || 0;
      this.damping = opts.damping != null ? opts.damping : 1;
      this.response = opts.response != null ? opts.response : 0.4;
      this.precision = opts.precision != null ? opts.precision : 0.05;
      this.onChange = opts.onChange;
      this.onRest = opts.onRest;
      this.running = false;
    }

    get resting() { return !this.running; }

    /* Hard set: no motion, no leftover velocity. */
    set(v) {
      this.stop();
      this.value = this.target = v;
      this.velocity = 0;
      if (this.onChange) this.onChange(this.value, this);
      return this;
    }

    /* Re-target. Velocity carries through unless overridden — that carry is
       what stops a reversal mid-flight reading as a brick wall. */
    to(target, opts) {
      if (opts) {
        if (opts.damping != null) this.damping = opts.damping;
        if (opts.response != null) this.response = opts.response;
        if (opts.velocity != null) this.velocity = opts.velocity;
      }
      this.target = target;
      if (Math.abs(this.value - target) < this.precision && Math.abs(this.velocity) < 1e-3) {
        this.value = target; this.velocity = 0;
        if (this.onChange) this.onChange(this.value, this);
        this.stop();
        return this;
      }
      if (!this.running) { this.running = true; live.add(this); wake(); }
      return this;
    }

    /* Add velocity without changing the target — a flick at an object already
       on its way somewhere. */
    nudge(dv) { return this.to(this.target, { velocity: this.velocity + dv }); }

    stop(rested) {
      if (!this.running) return this;
      this.running = false;
      live.delete(this);
      if (rested && this.onRest) this.onRest(this.value, this);
      return this;
    }

    step(dt) {
      const w = TAU / this.response;   // undamped natural frequency
      const z = this.damping;
      let x = this.value - this.target;
      let v = this.velocity;

      if (z < 1 - 1e-4) {
        // Underdamped — overshoots, then settles.
        const wd = w * Math.sqrt(1 - z * z);
        const e = Math.exp(-z * w * dt);
        const c = Math.cos(wd * dt);
        const s = Math.sin(wd * dt);
        const A = x;
        const B = (v + z * w * x) / wd;
        x = e * (A * c + B * s);
        v = e * ((B * wd - z * w * A) * c - (A * wd + z * w * B) * s);
      } else if (z < 1 + 1e-4) {
        // Critically damped — the fastest approach that never overshoots.
        const e = Math.exp(-w * dt);
        const A = x;
        const B = v + w * x;
        x = (A + B * dt) * e;
        v = e * (B - w * A - w * B * dt);
      } else {
        // Overdamped.
        const r = w * Math.sqrt(z * z - 1);
        const r1 = -z * w + r;
        const r2 = -z * w - r;
        const c2 = (v - r1 * x) / (r2 - r1);
        const c1 = x - c2;
        const e1 = Math.exp(r1 * dt);
        const e2 = Math.exp(r2 * dt);
        x = c1 * e1 + c2 * e2;
        v = c1 * r1 * e1 + c2 * r2 * e2;
      }

      this.value = this.target + x;
      this.velocity = v;

      if (Math.abs(x) < this.precision && Math.abs(v) < this.precision * w) {
        this.value = this.target;
        this.velocity = 0;
        if (this.onChange) this.onChange(this.value, this);
        this.stop(true);
        return;
      }
      if (this.onChange) this.onChange(this.value, this);
    }
  }

  /* ------------------------------------------------------------------
     Momentum projection

     Where a flick is going, not where the finger left off. This is the
     exponential-decay form from Apple's Designing Fluid Interfaces sample —
     not the textbook v²/2a, which lands somewhere else entirely.
     ------------------------------------------------------------------ */
  const project = (velocity, deceleration = 0.998) =>
    (velocity / 1000) * deceleration / (1 - deceleration);

  /* ------------------------------------------------------------------
     Rubber-banding

     A hard stop reads as broken. Progressive resistance reads as "responsive,
     but there is nothing more this way".
     ------------------------------------------------------------------ */
  const rubberband = (overshoot, dimension, c = 0.55) =>
    (overshoot * dimension * c) / (dimension + c * Math.abs(overshoot));

  /* ------------------------------------------------------------------
     Velocity tracker

     The last pointer sample is noise. Velocity at release has to come from a
     short history — long enough to be stable, short enough that a pause before
     letting go still reads as a stop.
     ------------------------------------------------------------------ */
  class Tracker {
    constructor(window = 90) { this.window = window; this.samples = []; }
    reset(x, t) { this.samples = [{ x, t: t || performance.now() }]; }
    add(x, t) {
      t = t || performance.now();
      this.samples.push({ x, t });
      const cut = t - this.window;
      while (this.samples.length > 2 && this.samples[0].t < cut) this.samples.shift();
    }
    velocity() {
      const s = this.samples;
      if (s.length < 2) return 0;
      const a = s[0];
      const b = s[s.length - 1];
      const dt = (b.t - a.t) / 1000;
      // A finger held still for a beat before release has no momentum, even if
      // it travelled a long way to get there.
      if (dt < 0.008 || performance.now() - b.t > 80) return 0;
      return (b.x - a.x) / dt;
    }
  }

  /* ------------------------------------------------------------------
     Press

     Feedback on pointer-DOWN, never on click. Ten pixels of slop, and
     dragging away cancels while dragging back re-arms — the press is a
     conversation, not a commit.

     The element only ever learns `--press` and `[data-pressed]`. How that
     reads — a scale, or a brightness lift when the reader has asked for less
     motion — is CSS's decision, not this file's.
     ------------------------------------------------------------------ */
  function pressable(el, opts = {}) {
    const depth = opts.scale != null ? opts.scale : 0.97;
    const radius = opts.radius != null ? opts.radius : 10;

    const s = new Spring({
      value: 1,
      damping: 1,          // a press carries no momentum, so it earns no bounce
      response: 0.22,
      precision: 0.001,
      onChange: (v) => el.style.setProperty('--press', v.toFixed(4)),
    });

    let id = null;
    let box = null;
    let inside = false;

    const near = (e) => {
      const r = box;
      return e.clientX >= r.left - radius && e.clientX <= r.right + radius &&
             e.clientY >= r.top - radius && e.clientY <= r.bottom + radius;
    };

    const engage = (on) => {
      if (on === inside) return;
      inside = on;
      el.toggleAttribute('data-pressed', on);
      s.to(on ? depth : 1);
    };

    const release = () => {
      if (id === null) return;
      id = null;
      engage(false);
      removeEventListener('pointermove', move);
      removeEventListener('pointerup', release);
      removeEventListener('pointercancel', release);
    };

    const move = (e) => { if (e.pointerId === id) engage(near(e)); };

    // Most of these are anchors, and an anchor the pointer moves away from
    // while held starts a native link drag — which fires pointercancel and
    // tears the gesture down. Dragging off a control and back is a documented
    // way to change your mind about a press, so the browser's drag has to go.
    el.addEventListener('dragstart', (e) => e.preventDefault());

    el.addEventListener('pointerdown', (e) => {
      if (e.button != null && e.button !== 0) return;
      if (el.disabled) return;
      id = e.pointerId;
      box = el.getBoundingClientRect();
      inside = false;
      engage(true);
      // Not captured: capture on a link can swallow the click in some engines,
      // and window listeners track just as well for a gesture this small.
      addEventListener('pointermove', move);
      addEventListener('pointerup', release);
      addEventListener('pointercancel', release);
    });

    // Keyboard gets the same feedback the pointer does.
    el.addEventListener('keydown', (e) => {
      if (e.key === ' ' || e.key === 'Enter') { el.setAttribute('data-pressed', ''); s.to(depth); }
    });
    el.addEventListener('keyup', () => { el.removeAttribute('data-pressed'); s.to(1); });
    el.addEventListener('blur', () => { el.removeAttribute('data-pressed'); s.to(1); });

    return s;
  }

  /* ------------------------------------------------------------------
     Haptics

     Reserved for commits. Feedback everywhere is feedback nowhere.
     ------------------------------------------------------------------ */
  const haptic = (kind) => {
    if (!navigator.vibrate) return;
    if (kind === 'error') navigator.vibrate([14, 60, 14]);
    else if (kind === 'commit') navigator.vibrate(18);
    else navigator.vibrate(8);
  };

  window.SR = { Spring, Tracker, project, rubberband, pressable, haptic, clamp };
})();
