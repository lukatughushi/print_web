import { Icon } from '../lib/icons';
import { useEffect, useRef, useState } from 'react';
import { LANGS, useI18n } from '../i18n/i18n-context';
import s from './Navbar.module.css';

/** Language picker in the header, styled like the account menu. */
export default function LangMenu() {
  const { lang, setLang } = useI18n();
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const current = LANGS.find((l) => l.code === lang) ?? LANGS[0];

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const choose = (code) => {
    setLang(code);
    setOpen(false);
  };

  return (
    <div className={s.langMenu} ref={ref}>
      <button
        type="button"
        className={`${s.langBtn} ${open ? s.langBtnOn : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`ენა / Language / Язык: ${current.name}`}
      >
        <Icon name="world" size={15} className={s.langGlobe} />
        <span className={s.langCode}>{current.label}</span>
        <Icon name="chevron-down" size={11} stroke={2.6} className={`${s.langChev} ${open ? s.langChevOpen : ''}`} />
      </button>
      {open && (
        <div className={`${s.menu} ${s.langList}`} role="menu">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              role="menuitemradio"
              aria-checked={l.code === lang}
              className={`${s.langItem} ${l.code === lang ? s.langItemOn : ''}`}
              onClick={() => choose(l.code)}
            >
              <span className={s.langItemCode}>{l.label}</span>
              <span className={s.langItemName}>{l.name}</span>
              {l.code === lang && (
                <Icon name="check" size={15} stroke={2.4} />
              )}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
