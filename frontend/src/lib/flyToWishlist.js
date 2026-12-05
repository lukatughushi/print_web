/**
 * "Into the wishlist" animation: a picture of the product lifts off `fromEl`
 * (the 3D viewer), arcs over to the navbar's favourites heart and drops into
 * it; the heart then gives a small bounce. `picture` is an image URL, or
 * an element to copy as it looks (a shop card's tinted product picture). Without a visible heart, or with
 * reduced motion, only the bounce (or nothing) plays.
 */
export function flyToWishlist(fromEl, picture) {
  if (typeof document === 'undefined') return;
  const heart = [...document.querySelectorAll('a[href="/shop?fav=1"]')].find((a) => a.getClientRects().length > 0);
  const bounce = () => heart?.animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(0.92)' }, { transform: 'scale(1)' }],
    { duration: 450, easing: 'ease-out' },
  );
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  if (!heart || !fromEl || !picture || still) { bounce(); return; }

  const from = fromEl.getBoundingClientRect();
  const to = heart.getBoundingClientRect();
  const size = Math.max(80, Math.min(from.width, from.height) * 0.55);
  const x0 = from.left + from.width / 2 - size / 2;
  const y0 = from.top + from.height / 2 - size / 2;
  const dx = to.left + to.width / 2 - (x0 + size / 2);
  const dy = to.top + to.height / 2 - (y0 + size / 2);

  let img;
  if (typeof picture === 'string') {
    img = document.createElement('img');
    img.src = picture;
    img.alt = '';
  } else {
    img = document.createElement('div');
    const copy = picture.cloneNode(true);
    Object.assign(copy.style, { width: '100%', height: '100%', transform: 'none' });
    img.appendChild(copy);
    img.style.overflow = 'hidden';
  }
  img.setAttribute('aria-hidden', 'true');
  Object.assign(img.style, {
    position: 'fixed', left: `${x0}px`, top: `${y0}px`, width: `${size}px`, height: `${size}px`,
    objectFit: 'contain', borderRadius: '18px', zIndex: 9999, pointerEvents: 'none',
    background: 'rgba(35, 57, 93, 0.92)', padding: '8px', boxSizing: 'border-box',
    boxShadow: '0 18px 40px rgba(0,0,0,.35)', border: '2px solid #EF5F7A',
  });
  document.body.appendChild(img);
  const end = 20 / size;
  const anim = img.animate(
    [
      { transform: 'translate(0, 0) scale(1)', opacity: 1, borderRadius: '18px' },
      { transform: 'translate(0, -24px) scale(1.06)', opacity: 1, offset: 0.18 },
      { transform: `translate(${dx * 0.55}px, ${dy * 0.55 - 120}px) scale(0.45)`, opacity: 1, offset: 0.6 },
      { transform: `translate(${dx}px, ${dy}px) scale(${end})`, opacity: 0.4, borderRadius: '50%' },
    ],
    { duration: 900, easing: 'cubic-bezier(.45,0,.3,1)', fill: 'forwards' },
  );
  const done = () => { img.remove(); bounce(); };
  anim.onfinish = done;
  anim.oncancel = done;
}
