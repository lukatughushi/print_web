import { Icon } from './icons';

// Product icons for the constructor picker (see lib/icons: Tabler, plus the
// garments drawn in its style). Constructor tab id → icon name.
const PRODUCT_ICON = {
  tshirt: 'shirt',
  polo: 'polo',
  longsleeve: 'longsleeve',
  polo_ls: 'polo_ls',
  hoodie: 'hoodie',
  zip_hoodie: 'zip_hoodie',
  bag: 'bag',
  hat: 'hat',
  // The cap from behind: no brim, the strap opening in the band.
  hat_back: 'hat_back',
  mug: 'mug',
  pillow: 'pillow',
};

/** A product type's icon (constructor tab id), sized in px. */
export function ProductIcon({ id, size = 24 }) {
  const name = PRODUCT_ICON[id];
  return name ? <Icon name={name} size={size} stroke={size >= 32 ? 1.6 : 1.8} /> : null;
}
