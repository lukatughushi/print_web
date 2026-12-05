// New Year mode: snow lying on every button (index.css .snowcap draws it).
// Buttons are found by how they look — a filled or outlined, button-sized
// box — so plain text links and small icon buttons stay bare. Pages change
// as you use them (menus, routes), so new buttons are capped as they appear.

const CANDIDATES = 'button, a, [role="button"], input[type="submit"], input[type="button"]';
const CAPPED = 'snowcap';

const visible = (c) => {
  const m = c && c.match(/rgba?\(([^)]+)\)/);
  if (!m) return false;
  const parts = m[1].split(',').map((p) => parseFloat(p));
  return parts.length < 4 || parts[3] > 0.05;
};

function looksLikeButton(el) {
  const r = el.getBoundingClientRect();
  if (r.height < 28 || r.height > 72 || r.width < 56 || r.width > 560) return false;
  const cs = getComputedStyle(el);
  // The cap sits just above the box: it needs room (no clipping) and a box
  // that positions it (fixed / sticky buttons stay bare rather than move).
  if (cs.overflow !== 'visible' || !['static', 'relative'].includes(cs.position)) return false;
  if (cs.display === 'inline') return false;
  const filled = visible(cs.backgroundColor) || cs.backgroundImage !== 'none';
  const outlined = parseFloat(cs.borderTopWidth) > 0 && visible(cs.borderTopColor);
  return filled || outlined;
}

function scan() {
  document.querySelectorAll(CANDIDATES).forEach((el) => {
    if (el.closest('[data-no-snow]')) return;
    el.classList.toggle(CAPPED, looksLikeButton(el));
  });
}

/** Caps the page's buttons until the returned stop() is called. */
export function startSnowCaps() {
  let queued = 0;
  const queue = () => {
    if (!queued) queued = requestAnimationFrame(() => { queued = 0; scan(); });
  };
  scan();
  const mo = new MutationObserver((records) => {
    // Our own class changes don't need another pass.
    if (records.every((m) => m.type === 'attributes' && m.target.matches?.(CANDIDATES))) {
      if (records.every((m) => (m.oldValue || '').replace(CAPPED, '').trim() === m.target.className.replace(CAPPED, '').trim())) return;
    }
    queue();
  });
  mo.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  window.addEventListener('resize', queue);
  return () => {
    cancelAnimationFrame(queued);
    mo.disconnect();
    window.removeEventListener('resize', queue);
    document.querySelectorAll(`.${CAPPED}`).forEach((el) => el.classList.remove(CAPPED));
  };
}
