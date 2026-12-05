import { useEffect, useState } from 'react';
import api from '../../lib/api';
import { getErrorMessage } from './adminShared';
import { messengerLink } from '../../lib/messenger';
import s from './Admin.module.css';

const TEXT_FIELDS = [
  'announcementText', 'heroTitle', 'heroSubtitle', 'heroCtaText', 'heroCtaLink',
  'proofNumber', 'proofText',
  'currency', 'contactPhone', 'contactEmail', 'contactAddress', 'pickupText',
  'chatWhatsapp', 'chatViber', 'chatMessenger',
];

export default function SettingsPage() {
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [seasonBusy, setSeasonBusy] = useState(false);

  useEffect(() => {
    api.get('/api/settings')
      .then((r) => { setForm(r.data); setSaved(r.data); })
      .catch((e) => setError(getErrorMessage(e, 'პარამეტრები ვერ ჩაიტვირთა')));
  }, []);

  if (error && !form) return <div className={s.error}>{error}</div>;
  if (!form) return <div className={s.loading}>იტვირთება…</div>;

  // English / Russian version of a text (settings.i18n); empty = Georgian.
  const setLang = (lang, key) => (e) => {
    setNotice('');
    const value = e.target.value;
    setForm((f) => ({ ...f, i18n: { ...f.i18n, [lang]: { ...f.i18n?.[lang], [key]: value } } }));
  };

  const set = (key) => (e) => {
    setNotice('');
    setForm((f) => ({ ...f, [key]: e.target.value }));
  };

  const dirty = JSON.stringify(form) !== JSON.stringify(saved);

  // New Year mode saves on its own, at once; other unsaved edits stay as they are.
  const festive = (saved?.seasonMode ?? form.seasonMode) === 'newyear';
  const toggleSeason = async () => {
    const seasonMode = festive ? 'normal' : 'newyear';
    setSeasonBusy(true);
    setError('');
    setNotice('');
    try {
      const { data } = await api.patch('/api/settings', { seasonMode });
      setForm((f) => ({ ...f, seasonMode: data.seasonMode }));
      setSaved((v) => ({ ...v, seasonMode: data.seasonMode }));
      setNotice(data.seasonMode === 'newyear'
        ? 'საახალწლო რეჟიმი ჩართულია — სტუმრები მას გვერდის გახსნისას დაინახავენ.'
        : 'საახალწლო რეჟიმი გამორთულია.');
    } catch (err) {
      setError(getErrorMessage(err, 'შენახვა ვერ მოხერხდა'));
    } finally {
      setSeasonBusy(false);
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    const payload = Object.fromEntries(TEXT_FIELDS.map((k) => [k, String(form[k] ?? '')]));
    payload.announcementActive = !!form.announcementActive;
    payload.i18n = form.i18n || {};
    payload.freeShipThreshold = Math.max(0, Number(form.freeShipThreshold) || 0);
    payload.shippingFee = Math.max(0, Number(form.shippingFee) || 0);
    payload.regionShippingFee = Math.max(0, Number(form.regionShippingFee) || 0);
    setBusy(true);
    setError('');
    try {
      const { data } = await api.patch('/api/settings', payload);
      setForm(data);
      setSaved(data);
      setNotice('შენახულია — ცვლილება საიტზე მაშინვე ჩანს.');
    } catch (err) {
      setError(getErrorMessage(err, 'შენახვა ვერ მოხერხდა'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className={s.page} onSubmit={submit}>
      <div className={s.head}>
        <div>
          <h1 className={s.title}>პარამეტრები</h1>
          <p className={s.sub}>მაღაზიის ტექსტები, მიწოდება და კონტაქტები</p>
        </div>
        <button type="submit" className={s.btnPrimary} disabled={busy || !dirty}>{busy ? 'ინახება…' : 'შენახვა'}</button>
      </div>

      {error && <div className={s.error}>{error}</div>}
      {notice && <div className={s.success}>{notice}</div>}

      <div className={`${s.card} ${s.section}`}>
        <h2 className={s.sectionTitle}>🎄 საახალწლო რეჟიმი</h2>
        <button
          type="button"
          role="switch"
          aria-checked={festive}
          className={s.switchLabel}
          style={{ border: 0, background: 'none', padding: 0, font: 'inherit', alignSelf: 'flex-start' }}
          onClick={toggleSeason}
          disabled={seasonBusy}
        >
          <span className={`${s.switch} ${festive ? s.switchOn : ''}`} />
          {seasonBusy ? 'ინახება…' : festive ? 'ჩართულია' : 'გამორთულია'}
        </button>
        <p className={s.hint} style={{ margin: 0 }}>
          ჩართვისას საიტზე თოვს (ფიფქების დაჭერა და გადატანაც შეიძლება), მთავარი გვერდის საკიდს ნათურების გირლიანდა აქვს შემოხვეული, ღილაკებს თოვლი ადევთ, ბარათებზე ელფები სხედან. ინახება მაშინვე — „შენახვა“ არ სჭირდება.
        </p>
      </div>

      <div className={`${s.card} ${s.section}`}>
        <h2 className={s.sectionTitle}>ანონსის ზოლი</h2>
        <button
          type="button"
          className={s.switchLabel}
          style={{ border: 0, background: 'none', padding: 0, font: 'inherit', alignSelf: 'flex-start' }}
          onClick={() => { setNotice(''); setForm((f) => ({ ...f, announcementActive: !f.announcementActive })); }}
        >
          <span className={`${s.switch} ${form.announcementActive ? s.switchOn : ''}`} /> ჩანს მთავარ გვერდზე
        </button>
        <div className={s.field}>
          <label className={s.label} htmlFor="s-ann">ტექსტი</label>
          <input id="s-ann" className={s.input} value={form.announcementText || ''} onChange={set('announcementText')} />
            <div className={s.formGrid}>
              <input className={s.input} value={form.i18n?.en?.announcementText || ''} onChange={setLang('en', 'announcementText')} placeholder="English" aria-label="English" />
              <input className={s.input} value={form.i18n?.ru?.announcementText || ''} onChange={setLang('ru', 'announcementText')} placeholder="Русский" aria-label="Русский" />
            </div>
        </div>
      </div>

      <div className={`${s.card} ${s.section}`}>
        <h2 className={s.sectionTitle}>მთავარი გვერდის ღილაკი</h2>
        <div className={s.formGrid}>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-hc">ღილაკის ტექსტი</label>
            <input id="s-hc" className={s.input} value={form.heroCtaText || ''} onChange={set('heroCtaText')} />
            <div className={s.formGrid}>
              <input className={s.input} value={form.i18n?.en?.heroCtaText || ''} onChange={setLang('en', 'heroCtaText')} placeholder="English" aria-label="English" />
              <input className={s.input} value={form.i18n?.ru?.heroCtaText || ''} onChange={setLang('ru', 'heroCtaText')} placeholder="Русский" aria-label="Русский" />
            </div>
          </div>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-hl">ღილაკის ბმული</label>
            <input id="s-hl" className={s.input} value={form.heroCtaLink || ''} onChange={set('heroCtaLink')} placeholder="ცარიელი = კონსტრუქტორი" />
          </div>
        </div>
      </div>

      <div className={`${s.card} ${s.section}`}>
        <h2 className={s.sectionTitle}>მთავარი გვერდი — შეკვეთების რაოდენობა</h2>
        <p className={s.hint} style={{ margin: 0 }}>ღილაკის ქვემოთ: „10 000+ შესრულებული საცალო შეკვეთა“. ცარიელი ველი არ ჩანს.</p>
        <div className={s.formGrid}>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-pn">რიცხვი</label>
            <input id="s-pn" className={s.input} value={form.proofNumber || ''} onChange={set('proofNumber')} placeholder="10 000+" />
          </div>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-pt">ტექსტი რიცხვის გვერდით</label>
            <input id="s-pt" className={s.input} value={form.proofText || ''} onChange={set('proofText')} placeholder="შესრულებული საცალო შეკვეთა" />
            <div className={s.formGrid}>
              <input className={s.input} value={form.i18n?.en?.proofText || ''} onChange={setLang('en', 'proofText')} placeholder="English" aria-label="English" />
              <input className={s.input} value={form.i18n?.ru?.proofText || ''} onChange={setLang('ru', 'proofText')} placeholder="Русский" aria-label="Русский" />
            </div>
          </div>
        </div>
      </div>

      <div className={`${s.card} ${s.section}`}>
        <h2 className={s.sectionTitle}>მიწოდება და ფასები</h2>
        <div className={s.formGrid3}>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-fee">კურიერი თბილისში (₾)</label>
            <input id="s-fee" className={s.input} type="number" min="0" step="0.5" value={form.shippingFee ?? ''} onChange={set('shippingFee')} />
          </div>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-fee-reg">კურიერი რეგიონებში (₾)</label>
            <input id="s-fee-reg" className={s.input} type="number" min="0" step="0.5" value={form.regionShippingFee ?? ''} onChange={set('regionShippingFee')} />
          </div>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-free">უფასო მიწოდება (₾-დან, 0 = არასდროს)</label>
            <input id="s-free" className={s.input} type="number" min="0" step="1" value={form.freeShipThreshold ?? ''} onChange={set('freeShipThreshold')} />
          </div>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-cur">ვალუტის სიმბოლო</label>
            <input id="s-cur" className={s.input} value={form.currency || ''} onChange={set('currency')} />
          </div>
        </div>
        <div className={s.field} style={{ marginTop: 14 }}>
          <label className={s.label} htmlFor="s-pickup">ადგილიდან გატანა — ტექსტი, რომელსაც მყიდველი ხედავს</label>
          <textarea id="s-pickup" className={s.input} rows={3} maxLength={500} value={form.pickupText || ''} onChange={set('pickupText')} placeholder="მაგ. თბილისი, ოდესის 14 · ორშ–პარ 11:00–19:00" />
          <div className={s.formGrid}>
            <textarea className={s.input} rows={2} maxLength={500} value={form.i18n?.en?.pickupText || ''} onChange={setLang('en', 'pickupText')} placeholder="English" aria-label="English" />
            <textarea className={s.input} rows={2} maxLength={500} value={form.i18n?.ru?.pickupText || ''} onChange={setLang('ru', 'pickupText')} placeholder="Русский" aria-label="Русский" />
          </div>
        </div>
        <span className={s.hint}>ადგილიდან გატანა ყოველთვის უფასოა. თუ ტექსტი ცარიელია, ჩანს „კონტაქტების“ მისამართი. შეკვეთის ჯამს სერვერი ამ მნიშვნელობებით ითვლის.</span>
      </div>

      <div className={`${s.card} ${s.section}`}>
        <h2 className={s.sectionTitle}>კონტაქტები (ფუტერში)</h2>
        <div className={s.formGrid3}>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-ph">ტელეფონი</label>
            <input id="s-ph" className={s.input} type="tel" value={form.contactPhone || ''} onChange={set('contactPhone')} />
          </div>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-em">ელფოსტა</label>
            <input id="s-em" className={s.input} value={form.contactEmail || ''} onChange={set('contactEmail')} />
          </div>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-ad">მისამართი</label>
            <input id="s-ad" className={s.input} value={form.contactAddress || ''} onChange={set('contactAddress')} />
            <div className={s.formGrid}>
              <input className={s.input} value={form.i18n?.en?.contactAddress || ''} onChange={setLang('en', 'contactAddress')} placeholder="English" aria-label="English" />
              <input className={s.input} value={form.i18n?.ru?.contactAddress || ''} onChange={setLang('ru', 'contactAddress')} placeholder="Русский" aria-label="Русский" />
            </div>
          </div>
        </div>
      </div>

      <div className={`${s.card} ${s.section}`}>
        <h2 className={s.sectionTitle}>ჩატის ღილაკი (საიტის კუთხეში)</h2>
        <p className={s.hint} style={{ margin: 0 }}>
          ღილაკი „მოგვწერე“ საიტის ქვედა მარჯვენა კუთხეში. ჩანს მხოლოდ შევსებული არხები; თუ სამივე ცარიელია, ღილაკი არ ჩანს.
        </p>
        <div className={s.formGrid3}>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-wa">WhatsApp ნომერი</label>
            <input id="s-wa" className={s.input} type="tel" value={form.chatWhatsapp || ''} onChange={set('chatWhatsapp')} placeholder="+995 5XX XX XX XX" />
          </div>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-vb">Viber ნომერი</label>
            <input id="s-vb" className={s.input} type="tel" value={form.chatViber || ''} onChange={set('chatViber')} placeholder="+995 5XX XX XX XX" />
          </div>
          <div className={s.field}>
            <label className={s.label} htmlFor="s-ms">Messenger (Facebook გვერდი)</label>
            <input id="s-ms" className={s.input} value={form.chatMessenger || ''} onChange={set('chatMessenger')} placeholder="მაგ. facebook.com/prenta.ge" />
            {form.chatMessenger && /facebook\.com\/share\//i.test(form.chatMessenger) && !messengerLink(form.chatMessenger) ? (
              <span className={s.hint}>Facebook-ის გაზიარების ბმულია — შენახვისას ავტომატურად გადაიყვანება გვერდის მისამართად.</span>
            ) : form.chatMessenger && (messengerLink(form.chatMessenger)
              ? <span className={s.hint}>ჩატი გაიხსნება: {messengerLink(form.chatMessenger)}</span>
              : <span className={s.hint} style={{ color: '#B3263C' }}>ეს Facebook-ის გვერდის მისამართი არ არის — ჩასვი Facebook გვერდის ბმული (მაგ. facebook.com/prenta.ge)</span>)}
          </div>
        </div>
      </div>
    </form>
  );
}
