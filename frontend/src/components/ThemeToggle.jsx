import { toggleTheme, useTheme } from '../lib/theme';
import { useI18n } from '../i18n/i18n-context';

const SUN = 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10z';
const MOON = 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z';

/** Sun / moon button that switches the site between light and dark. */
export default function ThemeToggle({ className, withLabel = false }) {
  const { t } = useI18n();
  const dark = useTheme() === 'dark';
  const label = dark ? t('ღია რეჟიმი') : t('მუქი რეჟიმი');
  return (
    <button type="button" className={className} onClick={toggleTheme} aria-label={label} title={label} aria-pressed={dark}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={dark ? SUN : MOON} />
      </svg>
      {withLabel && <span>{label}</span>}
    </button>
  );
}
