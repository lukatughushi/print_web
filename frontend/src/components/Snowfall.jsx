import { useEffect, useRef } from 'react';

/**
 * New Year mode (admin Settings): snowflakes drifting down over the page. One
 * canvas under the cursor (clicks pass through), paused while the tab is
 * hidden; with reduced motion it isn't drawn at all. Pressing on a flake,
 * anywhere on the page, picks it up (whatever lies under it doesn't get that
 * press): it follows the
 * pointer while held; let go, it keeps the push it was given, slows down and
 * falls on as usual.
 */
export default function Snowfall() {
  const ref = useRef(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return undefined;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const ctx = canvas.getContext('2d');
    let w = 0, h = 0, dpr = 1, raf = 0, prev = performance.now();
    let flakes = [];
    // The flake being held: { f, id (pointer), t (seconds held) }.
    let grab = null;
    let want = 0;

    // Six-armed crystals, drawn once onto small canvases: arms with side
    // branches, in a few different patterns. A faint dark edge keeps them
    // visible on the light theme too.
    const SPRITE = 64;
    const crystal = (branches, tip) => {
      const c = document.createElement('canvas');
      c.width = c.height = SPRITE;
      const g = c.getContext('2d');
      g.translate(SPRITE / 2, SPRITE / 2);
      g.strokeStyle = '#fff';
      g.lineCap = 'round';
      g.shadowColor = 'rgba(16, 28, 50, 0.5)';
      g.shadowBlur = 2;
      const L = SPRITE * 0.42;
      for (let i = 0; i < 6; i++) {
        g.save();
        g.rotate((i * Math.PI) / 3);
        g.lineWidth = 3;
        g.beginPath();
        g.moveTo(0, 0);
        g.lineTo(0, -L);
        g.stroke();
        g.lineWidth = 2.2;
        for (const [at, len] of branches) {
          g.beginPath();
          g.moveTo(0, -L * at);
          g.lineTo(-L * len, -L * (at + len * 0.9));
          g.moveTo(0, -L * at);
          g.lineTo(L * len, -L * (at + len * 0.9));
          g.stroke();
        }
        if (tip) {
          g.beginPath();
          g.arc(0, -L, 2.4, 0, Math.PI * 2);
          g.fillStyle = '#fff';
          g.fill();
        }
        g.restore();
      }
      g.beginPath();
      g.arc(0, 0, 3.2, 0, Math.PI * 2);
      g.fillStyle = '#fff';
      g.fill();
      return c;
    };
    const sprites = [
      crystal([[0.45, 0.28], [0.72, 0.18]], false),
      crystal([[0.35, 0.22], [0.6, 0.22], [0.82, 0.12]], true),
      crystal([[0.55, 0.35]], true),
    ];

    const make = (anywhere) => {
      const z = Math.random(); // 0 far … 1 near
      return {
        x: Math.random() * w,
        y: anywhere ? Math.random() * h : -20 - Math.random() * 40,
        size: 7 + z * z * 17,
        vy: 16 + z * 40,
        drift: 8 + Math.random() * 18,
        phase: Math.random() * Math.PI * 2,
        sway: 0.4 + Math.random() * 0.8,
        rot: Math.random() * Math.PI,
        spin: (Math.random() - 0.5) * 1.4,
        img: sprites[Math.floor(Math.random() * sprites.length)],
        a: 0.45 + z * 0.5,
        tx: 0,
        ty: 0,
      };
    };

    const resize = () => {
      dpr = Math.min(2, window.devicePixelRatio || 1);
      w = window.innerWidth;
      h = window.innerHeight;
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      want = Math.round(Math.min(90, Math.max(30, (w * h) / 17000)));
      while (flakes.length < want) flakes.push(make(true));
      if (flakes.length > want) flakes.length = want;
    };

    const frame = (now) => {
      const dt = Math.min(0.05, (now - prev) / 1000);
      prev = now;
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      let extra = flakes.length - want;
      for (const f of flakes) {
        if (grab?.f === f) {
          // Held: sits under the pointer, a little bigger, turning slowly.
          grab.t += dt;
          f.rot += f.spin * 0.4 * dt;
          const pop = grab.t < 0.3 ? 1 + 0.45 * Math.sin((grab.t / 0.3) * Math.PI) : 1;
          const size = f.size * 1.3 * pop;
          const c = Math.cos(f.rot) * dpr, sn = Math.sin(f.rot) * dpr;
          ctx.setTransform(c, sn, -sn, c, f.x * dpr, f.y * dpr);
          ctx.globalAlpha = 1;
          ctx.drawImage(f.img, -size / 2, -size / 2, size, size);
          continue;
        }
        f.phase += f.sway * dt;
        f.rot += f.spin * dt;
        f.y += f.vy * dt;
        f.x += Math.sin(f.phase) * f.drift * dt;
        if (f.tx || f.ty) {
          // A thrown flake: its push fades out within about a second.
          f.x += f.tx * dt;
          f.y += f.ty * dt;
          const k = Math.pow(0.04, dt);
          f.tx *= k;
          f.ty *= k;
          if (Math.abs(f.tx) + Math.abs(f.ty) < 2) f.tx = f.ty = 0;
        }
        if (f.y > h + 20) {
          if (extra > 0) { f.gone = true; extra--; continue; }
          Object.assign(f, make(false));
        }
        if (f.x < -20) f.x = w + 20;
        else if (f.x > w + 20) f.x = -20;
        const c = Math.cos(f.rot) * dpr, s = Math.sin(f.rot) * dpr;
        ctx.setTransform(c, s, -s, c, f.x * dpr, f.y * dpr);
        ctx.globalAlpha = f.a;
        ctx.drawImage(f.img, -f.size / 2, -f.size / 2, f.size, f.size);
      }
      if (flakes.length > want) flakes = flakes.filter((f) => !f.gone);
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(frame);
    };

    const onVisible = () => {
      cancelAnimationFrame(raf);
      raf = 0;
      if (!document.hidden) { prev = performance.now(); raf = requestAnimationFrame(frame); }
    };

    // Picking up: the canvas lets clicks through, so hits are tested here.
    // It runs first (capture), so a flake over a button or the 3D rack is
    // picked up instead of pressing what's beneath; a miss changes nothing.
    let eatClick = false;
    const onDown = (e) => {
      if (grab || e.button > 0) return;
      let hit = null, bestD = Infinity;
      for (const f of flakes) {
        const d = Math.hypot(f.x - e.clientX, f.y - e.clientY);
        if (d < Math.max(16, f.size * 0.75) && d < bestD) { hit = f; bestD = d; }
      }
      if (!hit) return;
      e.preventDefault(); // no text selection or focus while dragging
      e.stopPropagation();
      eatClick = true;
      grab = { f: hit, id: e.pointerId, t: 0, vx: 0, vy: 0, at: performance.now() };
      hit.tx = hit.ty = 0;
      hit.x = e.clientX;
      hit.y = e.clientY;
    };
    const onMove = (e) => {
      if (!grab || e.pointerId !== grab.id) return;
      // Pointer speed (px/s), smoothed: what the flake is thrown with.
      const now = performance.now();
      const dt = Math.max(1, now - grab.at) / 1000;
      grab.vx = grab.vx * 0.6 + ((e.clientX - grab.f.x) / dt) * 0.4;
      grab.vy = grab.vy * 0.6 + ((e.clientY - grab.f.y) / dt) * 0.4;
      grab.at = now;
      grab.f.x = e.clientX;
      grab.f.y = e.clientY;
    };
    const onUp = (e) => {
      if (!grab || e.pointerId !== grab.id) return;
      e.stopPropagation();
      // A click only follows if released over the same element; drop the
      // guard soon after, so it never swallows a later, real click.
      setTimeout(() => { eatClick = false; }, 0);
      // Holding still before letting go means no throw.
      const still = performance.now() - grab.at > 120;
      const cap = (v) => Math.max(-1500, Math.min(1500, v));
      grab.f.tx = still ? 0 : cap(grab.vx);
      grab.f.ty = still ? 0 : cap(grab.vy);
      grab = null;
    };
    // The click that ends a drag belongs to the flake, not to what's under it.
    const onClick = (e) => {
      if (!eatClick) return;
      eatClick = false;
      e.preventDefault();
      e.stopPropagation();
    };
    // On touch screens the page must not scroll while a flake is held.
    const onTouchMove = (e) => { if (grab) e.preventDefault(); };

    resize();
    raf = requestAnimationFrame(frame);
    window.addEventListener('pointerdown', onDown, { capture: true });
    window.addEventListener('click', onClick, { capture: true });
    window.addEventListener('pointermove', onMove, { passive: true });
    window.addEventListener('pointerup', onUp, { capture: true });
    window.addEventListener('pointercancel', onUp, { capture: true });
    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('resize', resize);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('pointerdown', onDown, { capture: true });
      window.removeEventListener('click', onClick, { capture: true });
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp, { capture: true });
      window.removeEventListener('pointercancel', onUp, { capture: true });
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);

  return (
    <canvas
      ref={ref}
      aria-hidden="true"
      style={{ position: 'fixed', inset: 0, width: '100vw', height: '100vh', pointerEvents: 'none', zIndex: 60 }}
    />
  );
}
