import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useI18n } from '../i18n/i18n-context';
import api from '../lib/api';
import { assetUrl } from '../lib/catalog';
import { constructorLink, rackItems } from '../lib/heroRack';
import { createRackSounds } from '../lib/rackSounds';
import s from './HeroRack.module.css';

// The rack always shows the server's current designs: the loader stays up until
// they arrive, however long the backend takes to wake. If the request fails the
// garments hang without designs rather than showing anything out of date.
function currentDesigns() {
  return api.get('/api/settings')
    .then((r) => ({ designs: r.data?.heroRack ?? [], festive: r.data?.seasonMode === 'newyear' }))
    .catch(() => ({ designs: [], festive: false }));
}
// Designs cached by an earlier version of the site.
try { localStorage.removeItem('heroRack'); } catch { /* storage off */ }

/**
 * Home hero art: the clothing rack (lib/rackHero), with an "It's coming…"
 * loader until the garments slide in. three.js loads after the page paints.
 * Clicking a garment closes in on it and opens the constructor on that
 * product, in its colour.
 */
export default function HeroRack({ className, label }) {
  const { t } = useI18n();
  // Loader text: the first word white, the rest pink.
  const word = t('უკვე მოდის');
  const accentFrom = word.indexOf(' ') + 1;
  const ref = useRef(null);
  const [progress, setProgress] = useState(0);
  const [entering, setEntering] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const navigate = useNavigate();
  const navRef = useRef(navigate);
  useEffect(() => { navRef.current = navigate; }, [navigate]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    let cleanup = null;
    let dead = false;
    let fadeTimer = 0, goTimer = 0, sounds = null, entered = false;
    const start = () => {
      Promise.all([
        import('../lib/rackHero'),
        currentDesigns(),
      ]).then(([{ mountRack }, { designs, festive }]) => {
        if (dead) return;
        const items = rackItems(designs.map((d) => ({ ...d, url: assetUrl(`/api/files/${d.image}`) })));
        // New Year mode: sleigh bells while the garments are on their way.
        // If the browser holds sound back until the visitor's first click,
        // that click brings the bells (or a short jingle, if the garments
        // are already in).
        if (festive) {
          sounds = createRackSounds();
          sounds?.unlock(() => (entered ? sounds.jingle() : sounds.bellsStart()));
        }
        cleanup = mountRack(el, {
          items,
          minWait: 1,
          festive,
          onReady: (done, total) => setProgress(done / total),
          onEnter: () => {
            // Bells fade; each garment whooshes in as it slides (rackHero:
            // the first starts 0.5 s after this, then one every 0.2 s).
            entered = true;
            if (sounds) {
              sounds.bellsStop();
              items.forEach((_, i) => sounds.whoosh(0.45 + i * 0.2, 0.55));
            }
            setEntering(true);
            fadeTimer = window.setTimeout(() => setLoaded(true), 700);
          },
          onPick: (item) => {
            setLeaving(true);
            goTimer = window.setTimeout(() => navRef.current(constructorLink(item), { viewTransition: true }), 380);
          },
        });
      }).catch(() => setLoaded(true));
    };
    const idle = window.requestIdleCallback
      ? window.requestIdleCallback(start, { timeout: 1500 })
      : window.setTimeout(start, 300);
    return () => {
      dead = true;
      if (window.cancelIdleCallback) window.cancelIdleCallback(idle);
      else window.clearTimeout(idle);
      window.clearTimeout(fadeTimer);
      window.clearTimeout(goTimer);
      cleanup?.();
      sounds?.close();
    };
  }, []);

  return (
    <div className={`${s.stage} ${leaving ? s.leaving : ''} ${className || ''}`}>
      <div ref={ref} className={s.canvas} role="img" aria-label={label} />
      {!loaded && (
        <div className={`${s.loader} ${entering ? s.loaderOut : ''}`} aria-hidden="true">
          <div className={s.word}>
            {[...word].map((ch, i) => (
              <span
                key={i}
                className={`${s.ch} ${accentFrom && i >= accentFrom ? s.pink : ''}`}
                style={{ animationDelay: `${i * 0.05}s` }}
              >
                <span className={s.wave} style={{ animationDelay: `${0.8 + i * 0.08}s` }}>{ch}</span>
              </span>
            ))}
            <span className={s.dots}>
              {[0, 1, 2].map((j) => <span key={j} style={{ animationDelay: `${j * 0.18}s` }}>.</span>)}
            </span>
          </div>
          <div className={s.bar}><div className={s.barFill} style={{ transform: `scaleX(${progress})` }} /></div>
        </div>
      )}
    </div>
  );
}
