import { Icon } from '../lib/icons';
import { Link, NavLink, useLocation } from 'react-router-dom';
import useCartStore from '../store/cartStore';
import useFavStore from '../store/favStore';
import useFavDesignStore from '../store/favDesignStore';
import { useAuth } from '../context/auth-context';
import UserMenu from './UserMenu';
import logo from '../assets/prenta/logo_prenta.webp';
import s from './Navbar.module.css';
import { useI18n } from '../i18n/i18n-context';
import LangMenu from './LangMenu';
import ThemeToggle from './ThemeToggle';
import { LANGS } from '../i18n/i18n-context';
import { useEffect, useState } from 'react';

export default function Navbar() {
  const { t, lang, setLang } = useI18n();
  // Phones: the links, language and theme live in a menu behind ☰.
  const [menuOpen, setMenuOpen] = useState(false);
  const cartCount = useCartStore((st) => st.items.reduce((sum, it) => sum + (it.quantity || 1), 0));
  const favCount = useFavStore((st) => st.ids.length) + useFavDesignStore((st) => st.items.length);
  const { pathname } = useLocation();
  const { isAuthenticated } = useAuth();

  // "კონსტრუქტორი" resumes the customer's unfinished design (see DesignPage).
  const studioPath = '/design/start';
  const studioActive = pathname.startsWith('/design');
  const shopActive = pathname.startsWith('/shop') || pathname.startsWith('/product');

  // Close the phone menu on navigation and with Escape.
  const [menuPath, setMenuPath] = useState(pathname);
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }
  useEffect(() => {
    if (!menuOpen) return undefined;
    const onKey = (e) => { if (e.key === 'Escape') setMenuOpen(false); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  const links = [
    { to: '/', label: t('მთავარი'), active: pathname === '/' },
    { to: '/shop', label: t('მაღაზია'), active: shopActive },
    { to: studioPath, label: t('კონსტრუქტორი'), active: studioActive },
    { to: '/corporate', label: t('ბიზნესისთვის'), active: pathname.startsWith('/corporate') },
    { to: '/about', label: t('ჩვენს შესახებ'), active: pathname.startsWith('/about') },
  ];

  return (
    <header className={s.header}>
      <div className={s.inner}>

        {/* ── Logo ──────────────────────────────────────────── */}
        <Link to="/" className={s.brand}>
          <img src={logo} alt="Prenta" className={s.logo} />
          <span className={s.wordmark}>PRENTA</span>
        </Link>

        {/* ── Nav links ─────────────────────────────────────── */}
        <nav className={s.nav}>
          <NavLink
            to="/"
            end
            className={({ isActive }) => `${s.link} ${isActive ? s.linkActive : ''}`}
          >
            {t('მთავარი')}
          </NavLink>
          <Link to="/shop" className={`${s.link} ${shopActive ? s.linkActive : ''}`}>
            {t('მაღაზია')}
          </Link>
          <Link to={studioPath} className={`${s.link} ${studioActive ? s.linkActive : ''}`}>
            {t('კონსტრუქტორი')}
          </Link>
          <NavLink to="/corporate" className={({ isActive }) => `${s.link} ${isActive ? s.linkActive : ''}`}>
            {t('ბიზნესისთვის')}
          </NavLink>
          <NavLink to="/about" className={({ isActive }) => `${s.link} ${s.linkAbout} ${isActive ? s.linkActive : ''}`}>
            {t('ჩვენს შესახებ')}
          </NavLink>
        </nav>

        {/* ── Cart ──────────────────────────────────────────── */}
        <div className={s.right}>
          <ThemeToggle className={`${s.iconBtn} ${s.themeBtn}`} />
          <LangMenu />
          {isAuthenticated ? (
            <UserMenu />
          ) : (
            <NavLink
              to="/login"
              className={({ isActive }) => `${s.link} ${s.loginLink} ${isActive ? s.linkActive : ''}`}
              aria-label={t('შესვლა')}
              title={t('შესვლა')}
            >
              {/* Phones show a person icon instead of the word. */}
              <Icon name="user" size={18} className={s.loginIcon} />
              <span className={s.loginLabel}>{t('შესვლა')}</span>
            </NavLink>
          )}
          <Link to="/shop?fav=1" className={s.iconBtn} aria-label={t('რჩეულები')} title={t('რჩეულები')}>
            <Icon name="heart" size={18} />
            {favCount > 0 && <span className={s.favBadge}>{favCount}</span>}
          </Link>
          <Link to="/cart" className={`snowcap ${s.cart}`} aria-label={t('კალათა')}>
            <Icon name="shopping-bag" size={18} />
            <span className={s.cartLabel}>{t('კალათა')}</span>
            <span className={s.badge}>{cartCount}</span>
          </Link>
          <button
            type="button"
            className={s.burger}
            aria-label={t('მენიუ')}
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen((v) => !v)}
          >
            <Icon name={menuOpen ? 'x' : 'menu-2'} size={24} />
          </button>
        </div>

      </div>

      {menuOpen && (
        <>
          <div className={s.sheetBack} onClick={() => setMenuOpen(false)} />
          <div className={s.sheet}>
            <nav className={s.sheetLinks}>
              {links.map((l) => (
                <Link key={l.to} to={l.to} className={`${s.sheetLink} ${l.active ? s.sheetLinkOn : ''}`}>
                  {l.label}
                </Link>
              ))}
              <Link to="/shop?fav=1" className={s.sheetLink}>
                {t('რჩეულები')}
                {favCount > 0 && <span className={s.sheetCount}>{favCount}</span>}
              </Link>
              {!isAuthenticated && (
                <Link to="/login" className={s.sheetLink}>{t('შესვლა')}</Link>
              )}
            </nav>
            <div className={s.sheetRow}>
              <div className={s.sheetLangs} role="group" aria-label="ენა / Language / Язык">
                {LANGS.map((l) => (
                  <button
                    key={l.code}
                    type="button"
                    aria-pressed={lang === l.code}
                    className={lang === l.code ? s.sheetLangOn : ''}
                    onClick={() => setLang(l.code)}
                  >
                    {l.label}
                  </button>
                ))}
              </div>
              <ThemeToggle className={s.sheetTheme} withLabel />
            </div>
          </div>
        </>
      )}
    </header>
  );
}
