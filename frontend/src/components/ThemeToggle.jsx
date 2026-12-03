import { Icon } from '../lib/icons';
import { toggleTheme, useTheme } from '../lib/theme';
import { useI18n } from '../i18n/i18n-context';

/** Sun / moon button that switches the site between light and dark. */
export default function ThemeToggle({ className, withLabel = false }) {
  const { t } = useI18n();
  const dark = useTheme() === 'dark';
  const label = dark ? t('ღია რეჟიმი') : t('მუქი რეჟიმი');
  return (
    <button type="button" className={className} onClick={toggleTheme} aria-label={label} title={label} aria-pressed={dark}>
      <Icon name={dark ? 'sun' : 'moon'} size={18} stroke={1.8} />
      {withLabel && <span>{label}</span>}
    </button>
  );
}
