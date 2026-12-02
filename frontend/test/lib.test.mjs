import { test, after, before } from 'node:test';
import assert from 'node:assert/strict';
import { load, closeVite, fakeBrowser } from './helpers.mjs';

let catalog, messenger, chat, settingText, userBadge, homeTiles, heroRack, models, placement, texture, auth, theme;

before(async () => {
  fakeBrowser();
  // One at a time: parallel SSR loads of shared modules can race in Vite.
  const mods = [];
  for (const path of [
    'lib/catalog.js', 'lib/messenger.js', 'lib/chat.js', 'lib/settingText.js', 'lib/userBadge.js', 'lib/homeTiles.js',
    'lib/heroRack.js', 'lib/constructorModels.js', 'lib/placement.js', 'lib/shirtTexture.js', 'lib/authStorage.js', 'lib/theme.js',
  ]) mods.push(await load(path));
  [catalog, messenger, chat, settingText, userBadge, homeTiles, heroRack, models, placement, texture, auth, theme] = mods;
});
after(closeVite);

test('prices, sales and money formatting', () => {
  assert.equal(catalog.priceOf({ price: 29.9 }), 29.9);
  assert.equal(catalog.priceOf({ basePrice: '15' }), 15);
  assert.equal(catalog.priceOf(null), 0);
  assert.equal(catalog.isOnSale({ price: 20, oldPrice: 25 }), true);
  assert.equal(catalog.isOnSale({ price: 20, oldPrice: 20 }), false);
  assert.equal(catalog.money(29.6), `30${String.fromCharCode(160)}₾`);
  assert.equal(catalog.money('x'), `0${String.fromCharCode(160)}₾`);
});

test('shipping matches the backend rules', () => {
  const s = { freeShipThreshold: 100, shippingFee: 6, regionShippingFee: 10 };
  assert.equal(catalog.shippingFor(50, s), 6);
  assert.equal(catalog.shippingFor(50, s, 'region'), 10);
  assert.equal(catalog.shippingFor(50, s, 'pickup'), 0);
  assert.equal(catalog.shippingFor(100, s), 0);
  assert.equal(catalog.shippingFor(0, s), 0);
  assert.equal(catalog.shippingFor(500, { ...s, freeShipThreshold: 0 }), 6);
});

test('asset and product image URLs', () => {
  assert.equal(catalog.assetUrl(null), null);
  assert.equal(catalog.assetUrl('https://x.test/a.png'), 'https://x.test/a.png');
  assert.equal(catalog.assetUrl('data:image/png;base64,AA'), 'data:image/png;base64,AA');
  assert.match(catalog.assetUrl('/uploads/a.png'), /^https?:\/\/.+\/uploads\/a\.png$/);
  assert.match(catalog.productImg({ image: '65f0c0ffee0000000000abcd' }), /\/api\/files\/65f0c0ffee0000000000abcd$/);
});

test('kids sizes and starter product', () => {
  assert.equal(catalog.kidsSizesFor({ category: 'HOODIE' }).length, 6);
  assert.deepEqual(catalog.kidsSizesFor({ category: 'MUG' }), []);
  assert.deepEqual(catalog.kidsSizesFor({ category: 'TSHIRT', kidsSizes: [] }), []);
  assert.equal(catalog.starterProduct([]), null);
  assert.equal(catalog.starterProduct([{ category: 'MUG' }, { category: 'TSHIRT', id: 2 }]).id, 2);
  assert.equal(catalog.starterProduct([{ category: 'MUG', id: 1 }]).id, 1);
});

test('custom categories register, hide and replace earlier ones', () => {
  const dicts = { en: {}, ru: {} };
  catalog.registerCategories({ hidden: ['MUG'], custom: [{ code: 'SOCKS', label: 'წინდა', en: 'Socks', ru: 'Носки' }, { code: 'TSHIRT', label: 'dup' }] }, dicts);
  assert.equal(catalog.CATEGORY_BY_CODE.SOCKS.en, 'Socks');
  assert.equal(catalog.CATEGORY_LABELS.TSHIRT, 'მაისური', 'built-ins are not overwritten');
  assert.equal(dicts.en['წინდა'], 'Socks');
  assert.ok(!catalog.visibleCategories().some((c) => c.code === 'MUG'));
  catalog.registerCategories({ hidden: [], custom: [] });
  assert.equal(catalog.CATEGORY_BY_CODE.SOCKS, undefined);
  assert.ok(catalog.visibleCategories().some((c) => c.code === 'MUG'));
});

test('custom colours: valid hex only, built-ins protected', () => {
  catalog.registerColors([{ key: 'mint', hex: '#aaffcc', name: 'პიტნა' }, { key: 'bad', hex: 'red' }, { key: 'white', hex: '#000000' }]);
  assert.equal(catalog.COLORS.mint.hex, '#aaffcc');
  assert.equal(catalog.COLORS.bad, undefined);
  assert.equal(catalog.COLORS.white.hex, '#FFFFFF');
  catalog.unregisterColor('mint');
  catalog.unregisterColor('white');
  assert.equal(catalog.COLORS.mint, undefined);
  assert.ok(catalog.COLORS.white);
});

test('Messenger links from what admin types', () => {
  const m = messenger.messengerLink;
  assert.equal(m('prenta.ge'), 'https://m.me/prenta.ge');
  assert.equal(m('@prenta.ge'), 'https://m.me/prenta.ge');
  assert.equal(m('https://www.facebook.com/prenta.ge/'), 'https://m.me/prenta.ge');
  assert.equal(m('facebook.com/profile.php?id=123456'), 'https://m.me/123456');
  assert.equal(m('https://www.facebook.com/people/Prenta/61550000000000/'), 'https://m.me/61550000000000');
  assert.equal(m('https://m.me/prenta'), 'https://m.me/prenta');
  assert.equal(m('https://www.messenger.com/t/prenta'), 'https://m.me/prenta');
  assert.equal(m('https://www.facebook.com/share/abc123/'), '');
  assert.equal(m('https://maps.app.goo.gl/xyz'), '');
  assert.equal(m(''), '');
});

test('chat channels only for filled-in contacts', () => {
  assert.deepEqual(chat.chatChannels(null), []);
  const list = chat.chatChannels({ chatWhatsapp: '+995 555 12 34 56', chatViber: '', chatMessenger: 'prenta.ge' });
  assert.deepEqual(list.map((c) => c.key), ['whatsapp', 'messenger']);
  assert.equal(list[0].href, 'https://wa.me/995555123456');
});

test('admin texts: own translation, else the dictionary', () => {
  const t = (s) => `T(${s})`;
  const settings = { heroCtaText: 'შექმენი', i18n: { en: { heroCtaText: 'Create' } } };
  assert.equal(settingText.settingText(settings, 'heroCtaText', 'en', t), 'Create');
  assert.equal(settingText.settingText(settings, 'heroCtaText', 'ru', t), 'T(შექმენი)');
  assert.equal(settingText.settingText(settings, 'heroCtaText', 'ka', t), 'T(შექმენი)');
  assert.equal(settingText.settingText({}, 'heroCtaText', 'en', t), '');
});

test('user initials and stable avatar colour', () => {
  assert.equal(userBadge.initialsOf({ name: 'ზაზა ზაზაევიჩი' }), 'ზზ');
  assert.equal(userBadge.initialsOf({ name: 'nino beridze' }), 'NB');
  assert.equal(userBadge.initialsOf({ email: 'luka@example.com' }), 'L');
  assert.equal(userBadge.initialsOf({}), '?');
  assert.equal(userBadge.avatarColor({ email: 'a@b.c' }), userBadge.avatarColor({ email: 'a@b.c' }));
});

test('home tiles: admin list or defaults; images and labels', () => {
  assert.equal(homeTiles.tilesFrom({}), homeTiles.DEFAULT_TILES);
  const saved = [{ label: 'x', cats: [], image: 'abc' }];
  assert.equal(homeTiles.tilesFrom({ homeTiles: saved }), saved);
  assert.ok(homeTiles.tileImage('builtin:tee'));
  assert.equal(homeTiles.tileImage('builtin:nope'), '');
  assert.match(homeTiles.tileImage('65f0c0ffee0000000000abcd'), /\/api\/files\//);
  assert.equal(homeTiles.tileLabel({ label: 'კეპი', en: 'Cap' }, 'en', (s) => s), 'Cap');
  assert.equal(homeTiles.tileLabel({ label: 'კეპი' }, 'ru', (s) => `T(${s})`), 'T(კეპი)');
});

test('hero rack: designs keep their colour, the rest get distinct colours', () => {
  const items = heroRack.rackItems([{ slot: 2, hex: '#c8323c' }]);
  assert.equal(items.length, heroRack.RACK.length);
  assert.equal(items[2].hex, '#c8323c');
  const free = items.filter((_, i) => i !== 2).map((i) => i.hex);
  assert.ok(!free.includes('#c8323c'));
  assert.equal(new Set(free).size, free.length);
});

test('constructor sub-models: default and admin names', () => {
  const gildan = models.SUB_MODELS.tshirt.find((m) => m.id === 'gildan');
  assert.deepEqual(models.subModelName(gildan, {}, 'ka'), { text: 'GILDAN', translated: true });
  assert.deepEqual(models.subModelName(gildan, {}, 'en'), { text: 'GILDAN', translated: false });
  const names = { gildan: { ka: 'გილდანი', en: 'Gildan' } };
  assert.deepEqual(models.subModelName(gildan, names, 'en'), { text: 'Gildan', translated: true });
  assert.deepEqual(models.subModelName(gildan, names, 'ru'), { text: 'გილდანი', translated: false });
  for (const [tab] of models.SUB_MODEL_TABS) assert.ok(models.SUB_MODELS[tab]?.length > 1, tab);
});

test('print layers: side split, hidden items dropped, stacking order', () => {
  const layers = { images: [{ id: 1 }, { id: 2, visible: false }], texts: [{ id: 3 }], back: { images: [], texts: [{ id: 4 }] } };
  const front = placement.sideLayers(layers, 'front');
  assert.deepEqual(front.images.map((i) => i.id), [1]);
  assert.equal(placement.hasArtwork(front), true);
  assert.equal(placement.hasArtwork(placement.sideLayers({}, 'back')), false);
  const order = texture.sortByStack([{ id: 'a' }, { id: 'b', z: 5 }], [{ id: 't' }]);
  assert.deepEqual(order.map((o) => o.node.id), ['a', 't', 'b']);
});

test('UV bounds of a geometry', () => {
  const uvs = [0.1, 0.2, 0.9, 0.3, 0.5, 0.8];
  const geometry = { attributes: { uv: { count: 3, getX: (i) => uvs[i * 2], getY: (i) => uvs[i * 2 + 1] } } };
  assert.deepEqual(texture.computeUvBounds(geometry), { minU: 0.1, maxU: 0.9, minV: 0.2, maxV: 0.8 });
  assert.equal(texture.computeUvBounds({ attributes: {} }), null);
});

test('auth token storage survives blocked storage', () => {
  auth.authStorage.set('abc');
  assert.equal(auth.authStorage.get(), 'abc');
  auth.authStorage.clear();
  assert.equal(auth.authStorage.get(), null);
  const saved = globalThis.localStorage;
  globalThis.localStorage = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  assert.equal(auth.authStorage.get(), null);
  auth.authStorage.set('x');
  auth.authStorage.clear();
  globalThis.localStorage = saved;
});

test('theme: toggle, persist, notify', () => {
  theme.setTheme('light');
  assert.equal(theme.currentTheme(), 'light');
  theme.toggleTheme();
  assert.equal(theme.currentTheme(), 'dark');
  assert.equal(globalThis.localStorage.getItem('theme'), 'dark');
  theme.toggleTheme();
  assert.equal(theme.currentTheme(), 'light');
});
