import { Link, NavLink, useLocation } from 'react-router-dom';
import useCartStore from '../store/cartStore';
import useFavStore from '../store/favStore';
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
  const favCount = useFavStore((st) => st.ids.length);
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
              <svg className={s.loginIcon} width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <path d="M20 21a8 8 0 0 0-16 0M12 13a5 5 0 1 0 0-10 5 5 0 0 0 0 10z" />
              </svg>
              <span className={s.loginLabel}>{t('შესვლა')}</span>
            </NavLink>
          )}
          <Link to="/shop?fav=1" className={s.iconBtn} aria-label={t('რჩეულები')} title={t('რჩეულები')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z" />
            </svg>
            {favCount > 0 && <span className={s.favBadge}>{favCount}</span>}
          </Link>
          <Link to="/cart" className={s.cart} aria-label={t('კალათა')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
              <path d="M5 7h14l-1.5 12h-11z" /><path d="M9 7a3 3 0 0 1 6 0" />
            </svg>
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
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d={menuOpen ? 'M6 6l12 12M18 6 6 18' : 'M4 7h16M4 12h16M4 17h16'} />
            </svg>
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
