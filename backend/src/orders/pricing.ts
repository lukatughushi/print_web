/**
 * Printing on both sides costs this much more per item (₾). Keep in sync
 * with frontend/src/lib/catalog.js (TWO_SIDED_FEE).
 */
export const TWO_SIDED_FEE = 5;

type Layer = { visible?: boolean } | null | undefined;
const shown = (list: unknown) =>
  Array.isArray(list) && list.some((x: Layer) => !!x && x.visible !== false);

/**
 * Whether a constructor design has something visible on the front AND the
 * back (canvasJson: top-level images/texts are the front, `back` the back).
 */
export function isTwoSided(canvasJson: unknown): boolean {
  if (!canvasJson || typeof canvasJson !== 'object') return false;
  const d = canvasJson as { images?: unknown; texts?: unknown; back?: { images?: unknown; texts?: unknown } };
  return (shown(d.images) || shown(d.texts)) && (shown(d.back?.images) || shown(d.back?.texts));
}
