// New Year mode sounds for the home rack, made in the browser (no audio
// files): sleigh bells jingling while the garments are on their way, then a
// soft whoosh as each one slides in.
//
// Browsers usually allow sound only after the visitor has interacted with
// the site (a click, tap or key, e.g. on an earlier page). Until then
// unlock() waits for that first interaction.

const VOLUME = 0.22;

export function createRackSounds() {
  const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
  if (!Ctx) return null;
  if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return null;
  let ctx;
  try { ctx = new Ctx(); } catch { return null; }
  const master = ctx.createGain();
  master.gain.value = VOLUME;
  master.connect(ctx.destination);

  // One second of white noise, reused by every whoosh and bell shake.
  const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = noise.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

  const ready = () => ctx.state === 'running';

  // A single small bell: a few inharmonic partials ringing out fast.
  const bell = (at, pitch, level, out) => {
    [1, 1.47, 2.09, 2.76].forEach((ratio, k) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = pitch * ratio;
      const peak = level / (k + 1.4);
      const len = 0.28 / (k * 0.45 + 1);
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(peak, at + 0.003);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      o.connect(g).connect(out);
      o.start(at);
      o.stop(at + len + 0.02);
    });
  };
  // The rattle of the bells shaking: a tiny burst of bright noise.
  const rattle = (at, level, out) => {
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 6500;
    const g = ctx.createGain();
    g.gain.setValueAtTime(level, at);
    g.gain.exponentialRampToValueAtTime(0.0001, at + 0.07);
    src.connect(hp).connect(g).connect(out);
    src.start(at, Math.random() * 0.8, 0.09);
  };

  let bells = null, closed = false, unlockOff = null;
  const PITCHES = [2350, 2620, 2960, 3140];

  return {
    /**
     * Sleigh bells, shaken in a trotting rhythm until bellsStop() — and at
     * most `maxSeconds`, so they never loop on (e.g. in a background tab).
     */
    bellsStart(maxSeconds = 4) {
      if (bells || closed || !ready()) return;
      const until = ctx.currentTime + maxSeconds;
      const bus = ctx.createGain();
      bus.gain.setValueAtTime(0, ctx.currentTime);
      bus.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.6);
      bus.connect(master);
      let next = ctx.currentTime + 0.05;
      let beat = 0;
      const schedule = () => {
        if (next >= until) { this.bellsStop(); return; }
        while (next < ctx.currentTime + 0.3 && next < until) {
          // Trot: a strong shake, a lighter one, repeat.
          const strong = beat % 2 === 0;
          const n = strong ? 4 : 2;
          for (let i = 0; i < n; i++) {
            const at = next + i * 0.018 + Math.random() * 0.01;
            bell(at, PITCHES[Math.floor(Math.random() * PITCHES.length)] * (0.98 + Math.random() * 0.04), strong ? 0.5 : 0.3, bus);
          }
          rattle(next, strong ? 0.25 : 0.14, bus);
          next += strong ? 0.17 : 0.13;
          beat++;
        }
      };
      schedule();
      bells = { bus, timer: setInterval(schedule, 100) };
    },
    /** Fades the bells out. */
    bellsStop() {
      if (!bells) return;
      const { bus, timer } = bells;
      bells = null;
      const now = ctx.currentTime;
      bus.gain.cancelScheduledValues(now);
      bus.gain.setValueAtTime(bus.gain.value, now);
      bus.gain.linearRampToValueAtTime(0, now + 0.9);
      setTimeout(() => { clearInterval(timer); bus.disconnect(); }, 1000);
    },
    /**
     * Calls `cb` once sound can play: at once if the browser allows it now,
     * otherwise at the visitor's first click, tap or key press.
     */
    unlock(cb) {
      let done = false;
      const fire = () => {
        if (done || closed || !ready()) return;
        done = true;
        unlockOff?.();
        cb();
      };
      if (ready()) { fire(); return; }
      ctx.resume().then(fire).catch(() => {});
      const onGesture = () => { ctx.resume().then(fire).catch(() => {}); };
      const events = ['pointerdown', 'keydown', 'touchend'];
      events.forEach((e) => window.addEventListener(e, onGesture, { capture: true, passive: true }));
      unlockOff = () => {
        events.forEach((e) => window.removeEventListener(e, onGesture, { capture: true }));
        unlockOff = null;
      };
    },
    /** A short burst of bells (a greeting when sound comes on late). */
    jingle(seconds = 1.4) {
      this.bellsStart();
      setTimeout(() => this.bellsStop(), seconds * 1000);
    },
    /** A soft whoosh `delay` seconds from now (a garment sliding in). */
    whoosh(delay = 0, level = 1) {
      if (!ready()) return;
      const at = ctx.currentTime + delay;
      const len = 0.42;
      const src = ctx.createBufferSource();
      src.buffer = noise;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.Q.value = 1.1;
      bp.frequency.setValueAtTime(380, at);
      bp.frequency.exponentialRampToValueAtTime(2400, at + len * 0.55);
      bp.frequency.exponentialRampToValueAtTime(900, at + len);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, at);
      g.gain.exponentialRampToValueAtTime(0.9 * level, at + len * 0.45);
      g.gain.exponentialRampToValueAtTime(0.0001, at + len);
      src.connect(bp).connect(g).connect(master);
      src.start(at, Math.random() * 0.5, len + 0.05);
    },
    close() {
      closed = true;
      unlockOff?.();
      if (bells) clearInterval(bells.timer);
      bells = null;
      setTimeout(() => ctx.close().catch(() => {}), 1200);
    },
  };
}
