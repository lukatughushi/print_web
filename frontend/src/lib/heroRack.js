/** The home hero's clothing rack: what hangs on it, shared with the admin page. */

// Each model's front print zone, measured from the models (the shapes themselves
// are in public/hero-zones): zone = its width / height; x, y, w, h = its box as
// shares of the garment's front view.
const ZONE = {
  tshirt: { zone: 0.54, x: 0.313, y: 0.142, w: 0.375, h: 0.727 },
  hoodie: { zone: 0.909, x: 0.28, y: 0.229, w: 0.439, h: 0.388 },
  polo: { zone: 0.563, x: 0.265, y: 0.181, w: 0.471, h: 0.667 },
  longsleeve: { zone: 0.5, x: 0.277, y: 0.097, w: 0.448, h: 0.75 },
  'hoodie-zip': { zone: 1.151, x: 0.288, y: 0.404, w: 0.424, h: 0.266 },
  'polo-ls': { zone: 0.563, x: 0.261, y: 0.194, w: 0.478, h: 0.667 },
  bomber: { zone: 0.652, x: 0.292, y: 0.179, w: 0.417, h: 0.674 },
};

const NAMES = {
  tshirt: 'მაისური',
  hoodie: 'ჰუდი ჯიბით',
  polo: 'პოლო',
  longsleeve: 'გრძელმკლავიანი მაისური',
  'hoodie-zip': 'ჰუდი ელვაშესაკრავით',
  'polo-ls': 'პოლო გრძელი მკლავით',
  bomber: 'ბომბერი',
};

// Garments on the rack, left to right: the constructor's own models
// (public/models-lite are light copies of public/models).
export const RACK = ['tshirt', 'hoodie', 'polo', 'longsleeve', 'hoodie-zip', 'tshirt', 'polo-ls', 'bomber', 'longsleeve', 'polo']
  .map((model) => ({ model, name: NAMES[model], zone: ZONE[model] }));

// The 12 best-known garment colours; every visit deals a different set.
// Black and navy are lifted a little so they read on the dark hero.
export const COLOURS = [
  { hex: '#3a3b40', name: 'შავი' },
  { hex: '#f2f0ec', name: 'თეთრი' },
  { hex: '#b4b6ba', name: 'ნაცრისფერი' },
  { hex: '#2e3f6b', name: 'მუქი ლურჯი' },
  { hex: '#c8323c', name: 'წითელი' },
  { hex: '#2b4c9b', name: 'ლურჯი' },
  { hex: '#2f7a4d', name: 'მწვანე' },
  { hex: '#e4d3b0', name: 'ბეჟი' },
  { hex: '#8c2a3e', name: 'ბორდო' },
  { hex: '#f2c230', name: 'ყვითელი' },
  { hex: '#ef7f9a', name: 'ვარდისფერი' },
  { hex: '#e9772b', name: 'ნარინჯისფერი' },
];

function shuffled(list) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The rack for this visit. Garments with a design (admin Hero_Special page)
 * keep their chosen colour; the others share out the remaining colours.
 */
export function rackItems(designs = []) {
  const bySlot = new Map(designs.map((d) => [d.slot, d]));
  const fixed = new Set(designs.map((d) => d.hex));
  const pool = shuffled(COLOURS.map((c) => c.hex).filter((hex) => !fixed.has(hex)));
  return RACK.map(({ model }, i) => {
    const design = bySlot.get(i);
    // More garments than free colours only when many designs share few colours.
    return design ? { model, hex: design.hex, design } : { model, hex: pool.pop() ?? COLOURS[i].hex };
  });
}

// Constructor tab for each rack garment (DesignPage's tab ids).
const TAB = {
  tshirt: 'tshirt',
  hoodie: 'hoodie',
  polo: 'polo',
  longsleeve: 'longsleeve',
  'hoodie-zip': 'zip_hoodie',
  'polo-ls': 'polo',
  bomber: 'bomber',
};
// Constructor sub-model, where the rack garment isn't the tab's first one.
const SUB = { 'polo-ls': 'polo_long' };

/** Constructor link for a rack garment: its product tab, in its colour. */
export function constructorLink(item) {
  const tab = TAB[item?.model];
  if (!tab) return '/design/start';
  const q = new URLSearchParams({ tab });
  if (SUB[item.model]) q.set('model', SUB[item.model]);
  if (/^#[0-9a-f]{6}$/i.test(item.hex || '')) q.set('hex', item.hex.toLowerCase());
  return `/design/start?${q}`;
}
