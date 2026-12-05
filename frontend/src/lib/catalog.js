import { API_URL } from './config';

export const API_BASE = API_URL;

import imgTshirt from '../assets/shop/tshirt.webp';
import imgLongsleeve from '../assets/shop/longsleeve.webp';
import imgHoodie from '../assets/shop/hoodie.webp';
import imgBag from '../assets/shop/bag.webp';
import imgCap from '../assets/shop/cap.webp';
import imgMug from '../assets/shop/mug.webp';
import imgPillow from '../assets/Product_img/pillow.png';

// Storefront categories, in menu order. `code` is Product.category (must match
// backend/src/database/catalog.ts). `img` is a neutral cut-out that is tinted
// with the product colour when `tint` is true. `swatch` is the colour the
// category is shown in on category tiles.
// TODO: polo, zip hoodie and bomber reuse the closest garment photo until
// their own product shots exist.
export const CATEGORIES = [
  { code: 'TSHIRT', label: 'მაისური', plural: 'მაისურები', en: 'T-Shirt', img: imgTshirt, tint: true, swatch: 'white', group: 'tops' },
  { code: 'POLO', label: 'პოლო', plural: 'პოლოები', en: 'Polo', img: imgTshirt, tint: true, swatch: 'navy', group: 'tops' },
  { code: 'LONGSLEEVE', label: 'გრძელმკლავიანი მაისური', plural: 'გრძელმკლავიანები', en: 'Long Sleeve', img: imgLongsleeve, tint: true, swatch: 'sand', group: 'tops' },
  { code: 'POLO_LONGSLEEVE', label: 'გრძელმკლავიანი პოლო', plural: 'გრძელმკლავიანი პოლოები', en: 'Long Sleeve Polo', img: imgLongsleeve, tint: true, swatch: 'bottle', group: 'tops' },
  { code: 'HOODIE', label: 'ჰუდი ჯიბით', plural: 'ჰუდები ჯიბით', en: 'Hoodie', img: imgHoodie, tint: true, swatch: 'red', group: 'outer' },
  { code: 'ZIP_HOODIE', label: 'ჰუდი ელვით', plural: 'ჰუდები ელვით', en: 'Zip Hoodie', img: imgHoodie, tint: true, swatch: 'grey', group: 'outer' },
  { code: 'BOMBER', label: 'ბომბერი', plural: 'ბომბერები', en: 'Bomber', img: imgLongsleeve, tint: true, swatch: 'olive', group: 'outer' },
  { code: 'BAG', label: 'ჩანთა', plural: 'ჩანთები', en: 'Tote Bag', img: imgBag, tint: true, swatch: 'sand', group: 'acc' },
  { code: 'CAP', label: 'კეპი', plural: 'კეპები', en: 'Cap', img: imgCap, tint: true, swatch: 'royal', group: 'acc' },
  { code: 'MUG', label: 'ჭიქა', plural: 'ჭიქები', en: 'Mug', img: imgMug, tint: false, swatch: 'white', group: 'acc' },
  { code: 'PILLOW', label: 'ბალიშის პირი', plural: 'ბალიშის პირები', en: 'Pillowcase', img: imgPillow, tint: false, swatch: 'white', group: 'acc' },
];

export const CATEGORY_BY_CODE = Object.fromEntries(CATEGORIES.map((c) => [c.code, c]));

export const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.code, c.label]));

export const CATEGORY_EN = Object.fromEntries(CATEGORIES.map((c) => [c.code, c.en]));

const BUILTIN_CATEGORY_CODES = CATEGORIES.map((c) => c.code);
export const isBuiltinCategory = (code) => BUILTIN_CATEGORY_CODES.includes(code);

/**
 * Applies the admin's category settings (settings.categories): hides the
 * listed built-in ones and adds the custom ones (by name only; products in
 * them use their own photos). Updates CATEGORIES and the lookups in place.
 */
export function registerCategories(config, dicts = {}) {
  const hidden = Array.isArray(config?.hidden) ? config.hidden : [];
  const custom = (Array.isArray(config?.custom) ? config.custom : []).filter((c) => c?.code && c.label);
  // Drop custom ones from an earlier call, keep the built-ins.
  for (let i = CATEGORIES.length - 1; i >= 0; i--) {
    if (!isBuiltinCategory(CATEGORIES[i].code)) {
      const { code } = CATEGORIES[i];
      delete CATEGORY_BY_CODE[code]; delete CATEGORY_LABELS[code]; delete CATEGORY_EN[code];
      CATEGORIES.splice(i, 1);
    }
  }
  custom.forEach((c) => {
    if (isBuiltinCategory(c.code)) return;
    const cat = { code: c.code, label: c.label, plural: c.label, en: c.en || c.label, ru: c.ru || '', img: null, tint: false, swatch: 'white', group: 'acc', custom: true };
    CATEGORIES.push(cat);
    CATEGORY_BY_CODE[c.code] = cat;
    CATEGORY_LABELS[c.code] = c.label;
    CATEGORY_EN[c.code] = cat.en;
    // The site translates by the Georgian text; teach it the new names.
    if (dicts.en && c.en) dicts.en[c.label] = c.en;
    if (dicts.ru && c.ru) dicts.ru[c.label] = c.ru;
  });
  CATEGORIES.forEach((c) => { c.hidden = hidden.includes(c.code); });
}

/** Categories shown in the shop. */
export const visibleCategories = () => CATEGORIES.filter((c) => !c.hidden);

// Product colour keys → swatch + Georgian name. `tint` (optional) is a lighter
// value used to colour garment photos so dark fabrics keep visible folds.
export const COLORS = {
  white: { hex: '#FFFFFF', name: 'თეთრი' },
  black: { hex: '#1F1F22', tint: '#3E3E44', name: 'შავი' },
  grey: { hex: '#9A9CA1', name: 'ნაცრისფერი' },
  navy: { hex: '#1E2A4A', tint: '#2E3F6B', name: 'მუქი ლურჯი' },
  red: { hex: '#C8323C', name: 'წითელი' },
  royal: { hex: '#2B4C9B', name: 'ლურჯი' },
  bottle: { hex: '#2F5A3A', name: 'მწვანე' },
  sand: { hex: '#E4D3B0', name: 'ქვიშისფერი' },
  burgundy: { hex: '#6E1F2F', tint: '#8C2A3E', name: 'ბორდო' },
  olive: { hex: '#6B6B3A', name: 'ზეთისხილისფერი' },
};

export const BUILTIN_COLOR_KEYS = Object.keys(COLORS);

/** Adds the colours created in admin (settings.customColors) to COLORS. */
export function registerColors(list) {
  (Array.isArray(list) ? list : []).forEach((c) => {
    if (c?.key && /^#[0-9a-f]{6}$/i.test(c.hex || '') && !BUILTIN_COLOR_KEYS.includes(c.key)) {
      COLORS[c.key] = { hex: c.hex, name: c.name || c.key };
    }
  });
}

/** Drops a colour added in admin (built-in colours stay). */
export function unregisterColor(key) {
  if (!BUILTIN_COLOR_KEYS.includes(key)) delete COLORS[key];
}

export const SIZE_ORDER = ['XS', 'S', 'M', 'L', 'XL', '2XL', '3XL'];

// Children's sizes, offered on top of the product's own sizes for T-shirts and
// hoodies. The stored size names the age. Keep in sync with
// backend/src/products/kids-sizes.ts.
export const KIDS_SIZES = [
  'XS (4–5 წ.)',
  'S (6–7 წ.)',
  'M (8–9 წ.)',
  'L (10–11 წ.)',
  'XL (12–13 წ.)',
  '2XL (14–15 წ.)',
];
const KIDS_SIZE_CATEGORIES = ['TSHIRT', 'HOODIE', 'ZIP_HOODIE'];
// Kids' sizes a product offers: chosen in admin, or the default list on
// T-shirts and hoodies never edited there.
export const kidsSizesFor = (product) =>
  Array.isArray(product?.kidsSizes)
    ? product.kidsSizes
    : KIDS_SIZE_CATEGORIES.includes(product?.category) ? KIDS_SIZES : [];

export const GENDERS = { unisex: 'უნისექსი', men: 'მამაკაცის', women: 'ქალის' };

// The API returns `price`; older data used `basePrice`.
export function priceOf(product) {
  return Number(product?.price ?? product?.basePrice ?? 0);
}

// Printing on both sides costs this much more per item (₾). Keep in sync
// with backend/src/orders/pricing.ts.
export const TWO_SIDED_FEE = 5;

// Whether a constructor design has something visible on the front AND on the
// back (canvasJson: top-level images/texts are the front, `back` the back).
export function isTwoSided(canvasJson) {
  if (!canvasJson) return false;
  let d;
  try {
    d = typeof canvasJson === 'string' ? JSON.parse(canvasJson) : canvasJson;
  } catch {
    return false;
  }
  const shown = (list) => Array.isArray(list) && list.some((x) => x && x.visible !== false);
  return (shown(d?.images) || shown(d?.texts)) && (shown(d?.back?.images) || shown(d?.back?.texts));
}

// Price of one cart line's item: the product's price plus the two-sided fee.
export const itemUnitPrice = (item) => (Number(item?.basePrice) || 0) + (isTwoSided(item?.canvasJson) ? TWO_SIDED_FEE : 0);

export function isOnSale(product) {
  return Number(product?.oldPrice) > priceOf(product);
}

// Resolve a server-hosted path (e.g. /uploads/...) to an absolute URL.
// Absolute and data: URLs are returned unchanged.
export function assetUrl(url) {
  if (!url) return null;
  if (/^(https?:|data:)/i.test(url)) return url;
  return `${API_BASE}${url.startsWith('/') ? '' : '/'}${url}`;
}

// Resolve a product's mockup image to an absolute URL (handles bare paths).
// `image` may also be a bare GridFS file id (see backend FilesModule).
export function productImg(product) {
  const src = product?.image || product?.mockupUrl;
  return /^[a-f0-9]{24}$/i.test(src || '') ? assetUrl(`/api/files/${src}`) : assetUrl(src);
}

// Mirrors SettingsService.shippingFor on the backend. Fees and the free-delivery
// threshold come only from /api/settings (admin); pages wait for them.
// delivery: 'tbilisi' (courier), 'region' (courier outside Tbilisi) or 'pickup' (free).
export function shippingFor(subtotal, settings, delivery = 'tbilisi') {
  const freeFrom = Number(settings.freeShipThreshold) || 0;
  if (delivery === 'pickup' || subtotal === 0) return 0;
  // A threshold of 0 means there is no free delivery.
  if (freeFrom > 0 && subtotal >= freeFrom) return 0;
  return Number(delivery === 'region' ? settings.regionShippingFee : settings.shippingFee) || 0;
}

const NBSP = String.fromCharCode(160);

export function money(amount, currency = '₾') {
  // Non-breaking space: the amount and ₾ never wrap onto separate lines.
  return `${Math.round(Number(amount) || 0)}${NBSP}${currency}`;
}

/** Product the constructor opens with when none is chosen: a t-shirt, else the first one. */
export function starterProduct(products) {
  if (!Array.isArray(products) || !products.length) return null;
  return products.find((p) => p.category === 'TSHIRT') ?? products[0];
}
