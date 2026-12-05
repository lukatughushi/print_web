import { Icon } from '../lib/icons';
import { useCallback, useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import api, { getErrorMessage } from '../lib/api';
import SiteFooter from '../components/SiteFooter';
import s from './CorporatePage.module.css';
import { useI18n } from '../i18n/i18n-context';

// Layout follows src/acrhi/uploads/Corporate.dc.html.

const PHOTOS = Object.fromEntries(
  Object.entries(import.meta.glob('../assets/corp/*.webp', { eager: true, import: 'default' }))
    .map(([path, url]) => [path.split('/').pop().replace('.webp', ''), url]),
);

const CATS = [['tee', 'მაისური'], ['polo', 'პოლო'], ['cap', 'კეპი'], ['bag', 'ჩანთა'], ['vest', 'ჟილეტი']];
const CAT_LABEL = Object.fromEntries(CATS);

const WORKS = [
  { client: 'Modern Roofing', cats: ['polo', 'cap'], imgs: ['roofing-1', 'roofing-2'], big: true },
  { client: 'Sushi Icons', cats: ['tee'], imgs: ['sushi'] },
  { client: 'Vaxo Shonia’s Vlog', cats: ['tee'], imgs: ['vlog-1', 'vlog-2'] },
  { client: 'პრაიმ შაურმა', cats: ['tee', 'cap'], imgs: ['shawarma'] },
  { client: '670 Festival', cats: ['bag'], imgs: ['festival-2', 'festival-1'] },
  { client: 'დელფი მოტორსი', cats: ['tee'], imgs: ['delfi-2', 'delfi-1'] },
  { client: 'სამუშაო ჟილეტები', cats: ['vest'], imgs: ['vest-1', 'vest-3', 'vest-2'], big: true },
  { client: 'ქართული სამზარეულო', cats: ['tee'], imgs: ['cuisine'] },
  { client: 'istOria', cats: ['bag'], imgs: ['istoria'] },
  { client: 'EPO Yapı Kimya', cats: ['tee'], imgs: ['epo'] },
  { client: 'Ratto Bistro', cats: ['tee'], imgs: ['ratto-2', 'ratto-1'] },
  { client: 'ფარი — გუნდის მაისურები', cats: ['tee'], imgs: ['shield-1', 'shield-2'] },
  { client: '1991', cats: ['tee'], imgs: ['1991'] },
  { client: 'პროფკავშირი „78-ე მუხლი“', cats: ['tee'], imgs: ['union-1', 'union-2'] },
  { client: 'ვაზის კოლექცია', cats: ['tee'], imgs: ['vine'] },
  { client: 'კორპორატიული ღონისძიება', cats: ['tee'], imgs: ['event'] },
].map((w) => ({ ...w, photos: w.imgs.map((i) => PHOTOS[i]).filter(Boolean), tags: w.cats.map((c) => CAT_LABEL[c]) }));

const BRANDS = ['Modern Roofing', 'Sushi Icons', 'Ratto Bistro', 'EPO Yapı Kimya', 'istOria', 'დელფი მოტორსი', 'პრაიმ შაურმა', '670 Festival', 'Vaxo Shonia’s Vlog', 'ქართული სამზარეულო'];

// Calculator: price per piece (₾) by quantity, from the business price list
// (one price per tier below), plus an extra per print zone.
// Tiers: 10–30, 31–50, 51–100, 101–300, 301–500, 500+.
const TIER_FROM = [10, 31, 51, 101, 301, 501];
const PRODS = [
  ['tee', 'მაისური მოკლე', [22, 20, 18, 17, 15.5, 15]],
  ['ls', 'მაისური გრძელმკლავიანი', [35, 33, 30, 27, 24, 22]],
  ['polo', 'პოლო მაისური მოკლე', [40, 38, 35, 32, 30, 29]],
  ['hoodie', 'ჰუდი', [57, 56, 55, 52, 51, 50]],
  ['zip_hoodie', 'ჰუდი ელვა შესაკრავით', [78, 77, 72, 70, 68, 65]],
  ['bomber', 'ბომბერი', [78, 77, 72, 70, 68, 65]],
  ['cap', 'კეპი', [20, 17, 15, 14, 12, 11]],
  ['bag', 'ჩანთა', [20, 17, 15, 14, 12, 11]],
];
const tierLabel = (i) => (i === TIER_FROM.length - 1 ? `${TIER_FROM[i] - 1}+` : `${TIER_FROM[i]}–${TIER_FROM[i + 1] - 1}`);
const price = (v) => v.toFixed(v % 1 ? 1 : 0);
const ZONES = [['front', 'წინა მხარე', 0], ['back', 'ზურგი', 8], ['sleeve', 'სახელო', 4]];
// Design options: one side (front) or two (front + back), plus the sleeve.
const DESIGN_OPTS = [['one', 'ერთ მხარეს'], ['two', 'ორ მხარეს'], ['sleeve', 'სახელო']];

const STEPS = [
  ['01', 'მოთხოვნა', 'მომხმარებლისგან სრული ინფორმაციის მიღება.'],
  ['02', 'ნიმუში და შეკვეთა', 'ვირტუალური ნიმუშის დამზადება და შეკვეთის გაფორმება.'],
  ['03', 'წარმოება და მიწოდება', '3–4 სამუშაო დღეში საბოლოო პროდუქტის მიწოდება სასურველ მისამართზე.'],
];

const FAQ = [
  ['რა არის შეკვეთის მინიმალური რაოდენობა?', 'პრენტა გთავაზობთ როგორც საცალო, ისე საბითუმო მომსახურებას. 10 ერთეული ან მეტი პროდუქციის შეკვეთისას გთავაზობთ საბითუმო საწარმოო ფასს.'],
  ['რა ფორმატით გამოგიგზავნოთ ლოგო?', 'ატვირთე ლოგო PDF, PNG, JPG ან WEBP ფორმატში. საუკეთესო შედეგისთვის გამოიყენე ვექტორული PDF ან მაღალი გარჩევადობის PNG. AI ან SVG ფაილი ჯერ PDF-ად შეინახე და ისე ატვირთე.'],
  ['რა დრო სჭირდება შეკვეთის დამზადებას?', 'ინდივიდუალური, საცალო შეკვეთის შემთხვევაში წარმოების სავარაუდო დრო 2–3 დღეა, საბითუმო შეკვეთის შემთხვევაში — 3–4 დღე.'],
  ['რამდენად ხარისხიანია ნაბეჭდი?', 'ბეჭდვისთვის ვიყენებთ უმაღლესი ხარისხის მასალას — ჩვენ მიერ დაბეჭდილი დიზაინი არ კარგავს ფერს და არ სკდება.'],
  ['როგორ შემიძლია გადახდა?', 'გადახდა შესაძლებელია როგორც ბარათით, ისე საბანკო გადარიცხვით, ინვოისის საფუძველზე.'],
];

const LOGO_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'application/pdf'];
const MAX_LOGO_MB = 10;
const fmt = (n) => Math.round(n).toLocaleString('ka-GE').replace(/\s/g, ' ');

function readAsDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function Lightbox({ work, index, onIndex, onClose }) {
  const { t } = useI18n();
  const count = work.photos.length;
  const step = useCallback((d) => onIndex((index + d + count) % count), [index, count, onIndex]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') onClose();
      if (e.key === 'ArrowRight') step(1);
      if (e.key === 'ArrowLeft') step(-1);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', onKey); document.body.style.overflow = prev; };
  }, [onClose, step]);

  return (
    <div className={s.lb} onClick={onClose} role="dialog" aria-label={t(work.client)}>
      <div className={s.lbStage} onClick={(e) => e.stopPropagation()}>
        <img src={work.photos[index]} alt={t(work.client)} className={s.lbImg} />
        {count > 1 && (
          <>
            <button type="button" className={`${s.lbArrow} ${s.lbPrev}`} onClick={() => step(-1)} aria-label={t('წინა')}><Icon name="chevron-left" size={24} stroke={2.4} /></button>
            <button type="button" className={`${s.lbArrow} ${s.lbNext}`} onClick={() => step(1)} aria-label={t('შემდეგი')}><Icon name="chevron-right" size={24} stroke={2.4} /></button>
          </>
        )}
      </div>
      <div className={s.lbBar} onClick={(e) => e.stopPropagation()}>
        <div>
          <div className={s.lbClient}>{t(work.client)}</div>
          <div className={s.lbTags}>{work.tags.map((x) => t(x)).join(' · ')} · {index + 1} / {count}</div>
        </div>
        <div className={s.lbActions}>
          <a href="#quote" className={s.btnPink} onClick={onClose}>{t('მსგავსის შეკვეთა')}</a>
          <button type="button" className={s.btnLine} onClick={onClose}>{t('დახურვა ✕')}</button>
        </div>
      </div>
    </div>
  );
}

export default function CorporatePage() {
  const { t } = useI18n();
  const [settings, setSettings] = useState({});
  const [lb, setLb] = useState(null); // { work, index }
  const [prod, setProd] = useState('tee');

  // Links like /corporate#quote land on that section.
  const { hash } = useLocation();
  useEffect(() => {
    if (!hash) return;
    const t = setTimeout(() => document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 60);
    return () => clearTimeout(t);
  }, [hash]);
  const [qty, setQty] = useState(50);
  const [zones, setZones] = useState(['front']);
  const [form, setForm] = useState({ name: '', company: '', contact: '', comment: '' });
  const [logo, setLogo] = useState(null); // File
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(null);
  const [faq, setFaq] = useState(0);
  const closeLb = useCallback(() => setLb(null), []);
  const setLbIndex = useCallback((index) => setLb((v) => ({ ...v, index })), []);

  useEffect(() => {
    api.get('/api/settings').then((r) => r.data && setSettings(r.data)).catch(() => {});
  }, []);


  const product = PRODS.find((p) => p[0] === prod);
  const zoneAdd = ZONES.filter((z) => zones.includes(z[0])).reduce((a, z) => a + z[2], 0);
  const tier = TIER_FROM.findLastIndex((from) => qty >= from);
  const unit = product[2][tier] + zoneAdd;
  const total = Math.round(unit * qty);
  const designOn = (id) => (id === 'sleeve' ? zones.includes('sleeve') : zones.includes('back') === (id === 'two'));
  const zoneNames = DESIGN_OPTS.filter(([id]) => designOn(id)).map(([, label]) => t(label).toLowerCase()).join(', ');

  const pickDesign = (id) => setZones((z) => {
    const sleeve = z.includes('sleeve');
    if (id === 'sleeve') return [...z.filter((x) => x !== 'sleeve'), ...(sleeve ? [] : ['sleeve'])];
    return [...(id === 'two' ? ['front', 'back'] : ['front']), ...(sleeve ? ['sleeve'] : [])];
  });

  const set = (key) => (e) => { setError(''); setForm((f) => ({ ...f, [key]: e.target.value })); };

  const pickLogo = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!LOGO_TYPES.includes(file.type)) return setError(t('ლოგო ატვირთე PNG, JPG, WebP ან PDF ფორმატით (AI/SVG შეინახე PDF-ად).'));
    if (file.size > MAX_LOGO_MB * 1024 * 1024) return setError(t('ფაილი {mb} MB-ზე დიდია.', { mb: MAX_LOGO_MB }));
    setError('');
    setLogo(file);
  };

  const send = async (e) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return setError(t('ჩაწერე სახელი.'));
    if (form.contact.trim().length < 5) return setError(t('ჩაწერე ტელეფონი ან ელფოსტა.'));
    setSending(true);
    setError('');
    try {
      const { data } = await api.post('/api/quotes', {
        name: form.name.trim(),
        company: form.company.trim(),
        contact: form.contact.trim(),
        comment: form.comment.trim(),
        product: prod,
        quantity: qty,
        zones,
        estimate: total,
        ...(logo ? { logo: await readAsDataUrl(logo), logoName: logo.name } : {}),
      });
      setSent(data.number);
    } catch (err) {
      setError(getErrorMessage(err, t('გაგზავნა ვერ მოხერხდა. სცადე ხელახლა ან დაგვირეკე.')));
    } finally {
      setSending(false);
    }
  };

  const reset = () => {
    setSent(null);
    setForm({ name: '', company: '', contact: '', comment: '' });
    setLogo(null);
  };

  const phone = settings.contactPhone || '';
  // 0 = no free delivery: the stat is left out.
  const freeShip = Number(settings.freeShipThreshold) || 0;

  return (
    <div className={s.page}>
      {/* ── Hero ─────────────────────────────────────────── */}
      <section className={s.hero}>
        <div className={s.heroGlow} />
        <div className={s.heroInner}>
          <div className={s.heroText}>
            <span className={s.eyebrow}>{t('შენზე მორგებული ფასი')}</span>
            <h1 className={s.heroTitle}>{t('განავითარე შენი ბრენდი')} <span>{t('პრენტასთან ერთად.')}</span></h1>
            <p className={s.heroLead}>{t('გამოიყენე ჩვენს ვებგვერდზე ჩაშენებული ფასის გამომთვლელი და მიიღე შენზე მორგებული შეთავაზება.')}</p>
            <div className={s.heroCtas}>
              <a href="#quote" className={s.btnPinkLg}>{t('გამოთვალე ფასი')}</a>
              <a href="#work" className={s.btnGhostLg}>{t('ჩვენი ნამუშევრები')}</a>
            </div>
            <div className={s.stats}>
              <div><div className={s.statValue}>10+</div><div className={s.statLabel}>{t('მინიმალური საბითუმო შეკვეთა')}</div></div>
              <div><div className={s.statValue}>{t('3–5 დღე')}</div><div className={s.statLabel}>{t('დამზადების ვადა')}</div></div>
              {freeShip > 0 && <div><div className={s.statValue}>{t('უფასო')}</div><div className={s.statLabel}>{t('მიწოდება {price}-დან', { price: `${freeShip} ${settings.currency || '₾'}` })}</div></div>}
            </div>
          </div>
          <div className={s.mosaic}>
            <div className={s.mosaicBig}><img src={PHOTOS['roofing-1']} alt="Modern Roofing" /></div>
            <div><img src={PHOTOS.sushi} alt="Sushi Icons" /></div>
            <div><img src={PHOTOS['vlog-1']} alt="Vaxo Shonia’s Vlog" /></div>
          </div>
        </div>
      </section>

      {/* ── Trusted by ───────────────────────────────────── */}
      <section className={s.trust}>
        <div className={s.trustInner}>
          <span className={s.trustLabel}>{t('პარტნიორი კომპანიები')}</span>
          <div className={s.marqueeMask}>
            <div className={s.marquee}>
              {[...BRANDS, ...BRANDS].map((b, i) => <span key={i} aria-hidden={i >= BRANDS.length}>{t(b)}</span>)}
            </div>
          </div>
        </div>
      </section>

      <main className={s.main}>
        {/* ── Portfolio ──────────────────────────────────── */}
        <section id="work" className={s.section}>
          <div className={s.sectionHead}>
            <div className={s.headText}>
              <span className={s.kicker}>{t('პორტფოლიო')}</span>
              <h2 className={s.h2}>{t('დასრულებული პროექტები')}</h2>
            </div>
          </div>
          <div className={s.works}>
            {WORKS.map((w) => (
              <button
                key={w.client}
                type="button"
                className={`${s.work} ${w.big ? s.workBig : ''}`}
                onClick={() => setLb({ work: w, index: 0 })}
              >
                <img src={w.photos[0]} alt={t(w.client)} loading="lazy" />
                <span className={s.workCap}>
                  <span className={s.workText}>
                    <span className={s.workClient}>{t(w.client)}</span>
                    <span className={s.workTags}>{w.tags.map((x) => t(x)).join(' · ')}</span>
                  </span>
                  {w.photos.length > 1 && <span className={s.workCount}>{t('{count} ფოტო', { count: w.photos.length })}</span>}
                </span>
              </button>
            ))}
          </div>
        </section>

        {/* ── How we work ────────────────────────────────── */}
        <section className={s.sectionTop}>
          <div className={s.headText}>
            <span className={s.kicker}>{t('როგორ ვმუშაობთ')}</span>
            <h2 className={s.h2}>{t('იდეიდან მზა პროდუქტამდე — 3 ნაბიჯი')}</h2>
          </div>
          <div className={s.steps}>
            {STEPS.map(([n, title, d]) => (
              <div key={n} className={s.step}>
                <span className={s.stepNum}>{n}</span>
                <div className={s.stepTitle}>{t(title)}</div>
                <div className={s.stepText}>{t(d)}</div>
              </div>
            ))}
          </div>
        </section>

        {/* ── Calculator + quote ─────────────────────────── */}
        <section id="quote" className={s.sectionTop}>
          <div className={s.quote}>
            <div className={s.calc}>
              <div className={s.headText}>
                <span className={s.kicker}>{t('კალკულატორი')}</span>
                <h2 className={s.h2Light}>{t('გამოთვალე სავარაუდო ფასი')}</h2>
              </div>

              <div className={s.calcGroup}>
                <span className={s.calcLabel}>{t('პროდუქტი')}</span>
                <div className={s.chips}>
                  {PRODS.map(([id, label]) => (
                    <button key={id} type="button" className={`${s.darkChip} ${prod === id ? s.darkChipOn : ''}`} onClick={() => setProd(id)} aria-pressed={prod === id}>
                      {t(label)}
                    </button>
                  ))}
                </div>
              </div>

              <div className={s.calcGroup}>
                <div className={s.calcRow}>
                  <span className={s.calcLabel}>{t('რაოდენობა')}</span>
                  <span className={s.calcQty}>{qty} {t('ცალი')}</span>
                </div>
                <input type="range" min="10" max="1000" step="10" value={qty} onChange={(e) => setQty(+e.target.value)} className={s.range} aria-label={t('რაოდენობა')} />
                <div className={s.tiers}>
                  {TIER_FROM.map((from, i) => <span key={from} className={`${s.tier} ${i === tier ? s.tierOn : ''}`}>{tierLabel(i)} · {price(product[2][i])} ₾</span>)}
                </div>
              </div>

              <div className={s.calcGroup}>
                <span className={s.calcLabel}>{t('დიზაინი')}</span>
                <div className={s.chips}>
                  {DESIGN_OPTS.map(([id, label]) => {
                    const on = designOn(id);
                    return (
                      <button key={id} type="button" className={`${s.zone} ${on ? s.zoneOn : ''}`} onClick={() => pickDesign(id)} aria-pressed={on}>
                        <span className={s.zoneBox}>{on ? <Icon name="check" size="1em" /> : ''}</span>{t(label)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className={s.calcFoot}>
                <div>
                  <div className={s.calcLabel}>{t('ერთეულის ფასი')}</div>
                  <div className={s.unit}>{price(unit)} ₾ / {t('ცალი')}</div>
                </div>
                <div className={s.totalBox}>
                  <div className={s.calcLabel}>{t('სულ სავარაუდო ფასი')}</div>
                  <div className={s.total}>{fmt(total)} ₾</div>
                </div>
              </div>
            </div>

            <div className={s.formCard}>
              {sent ? (
                <div className={s.sent}>
                  <div className={s.sentIcon}><Icon name="check" size="1em" /></div>
                  <div className={s.sentTitle}>{t('მოთხოვნა მიღებულია')}</div>
                  <div className={s.sentText}>{t('მოთხოვნის ნომერი')} <b>{sent}</b>. {t('მენეჯერი დაგიკავშირდებათ მალე და გამოგიგზავნით მაკეტს.')}</div>
                  <button type="button" className={s.btnOutline} onClick={reset}>{t('ახალი მოთხოვნა')}</button>
                </div>
              ) : (
                <form className={s.form} onSubmit={send} noValidate>
                  <div className={s.formTitle}>{t('მოითხოვე ზუსტი შეთავაზება')}</div>
                  <div className={s.formSummary}>{t(product[1])} · {qty} {t('ცალი')} · {zoneNames} · ≈ {fmt(total)} ₾</div>
                  <div className={s.formGrid}>
                    <input className={s.input} placeholder={t('სახელი')} value={form.name} onChange={set('name')} aria-label={t('სახელი')} />
                    <input className={s.input} placeholder={t('კომპანია')} value={form.company} onChange={set('company')} aria-label={t('კომპანია')} />
                  </div>
                  <input className={s.input} placeholder={t('ტელეფონი ან ელფოსტა')} value={form.contact} onChange={set('contact')} aria-label={t('ტელეფონი ან ელფოსტა')} />
                  <textarea className={s.textarea} rows={3} placeholder={t('კომენტარი — ფერები, ზომები, ვადა…')} value={form.comment} onChange={set('comment')} aria-label={t('კომენტარი')} />
                  <label className={s.file}>
                    <Icon name="upload" size={20} style={{ color: '#EF5F7A' }} />
                    <span className={s.fileName}>{logo ? logo.name : t('ატვირთე ლოგო (PDF, PNG, JPG)')}</span>
                    {logo && <button type="button" className={s.fileClear} onClick={(e) => { e.preventDefault(); setLogo(null); }} aria-label={t('ფაილის მოხსნა')}><Icon name="x" size="1em" /></button>}
                    <input type="file" accept="image/png,image/jpeg,image/webp,application/pdf" onChange={pickLogo} hidden />
                  </label>
                  {error && <div className={s.error}>{error}</div>}
                  <button type="submit" className={s.btnPinkLg} disabled={sending}>{sending ? t('იგზავნება…') : t('გაგზავნა')}</button>
                  <div className={s.formNote}>{t('ვპასუხობთ 1 საათში, სამუშაო დღეებში 10:00–19:00')}{phone && <> · <a href={`tel:${phone.replace(/\s/g, '')}`}>{phone}</a></>}</div>
                </form>
              )}
            </div>
          </div>
        </section>

        {/* ── FAQ ────────────────────────────────────────── */}
        <section className={s.faqSection}>
          <div className={s.headText}>
            <span className={s.kicker}>{t('კითხვები')}</span>
            <h2 className={s.h2}>{t('ხშირად გვეკითხებიან')}</h2>
          </div>
          <div className={s.faqList}>
            {FAQ.map(([q, a], i) => (
              <div key={q} className={s.faqItem}>
                <button type="button" className={s.faqQ} onClick={() => setFaq(faq === i ? -1 : i)} aria-expanded={faq === i}>
                  {t(q)}<span className={s.faqIcon}>{faq === i ? '−' : '+'}</span>
                </button>
                {faq === i && <div className={s.faqA}>{t(a)}</div>}
              </div>
            ))}
          </div>
        </section>
      </main>

      <SiteFooter settings={settings} />

      {lb && <Lightbox work={lb.work} index={lb.index} onIndex={setLbIndex} onClose={closeLb} />}
    </div>
  );
}
