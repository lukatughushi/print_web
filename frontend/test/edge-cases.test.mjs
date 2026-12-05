// Edge cases for the site's helpers: empty, malformed and boundary input.
import { test, before, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import { load, closeVite, fakeBrowser } from './helpers.mjs';

let catalog, messenger, chat, userBadge, homeTiles, heroRack, models, texture, placement, settingText;
const NBSP = String.fromCharCode(160);

before(async () => {
  fakeBrowser();
  const mods = [];
  for (const path of ['lib/catalog.js', 'lib/messenger.js', 'lib/chat.js', 'lib/userBadge.js', 'lib/homeTiles.js',
    'lib/heroRack.js', 'lib/constructorModels.js', 'lib/shirtTexture.js', 'lib/placement.js', 'lib/settingText.js']) {
    mods.push(await load(path));
  }
  [catalog, messenger, chat, userBadge, homeTiles, heroRack, models, texture, placement, settingText] = mods;
});
after(closeVite);

describe('money and prices', () => {
  test('rounding, strings, negatives, huge values', () => {
    assert.equal(catalog.money(0.5), `1${NBSP}₾`);
    assert.equal(catalog.money(-2.4), `-2${NBSP}₾`);
    assert.equal(catalog.money('19.99'), `20${NBSP}₾`);
    assert.equal(catalog.money(undefined), `0${NBSP}₾`);
    assert.equal(catalog.money(NaN), `0${NBSP}₾`);
    assert.equal(catalog.money(1e6, '$'), `1000000${NBSP}$`);
  });

  test('two-sided print fee: both sides visible, hidden layers, junk', () => {
    const front = { images: [{ id: 1 }], texts: [] };
    assert.equal(catalog.isTwoSided({ ...front, back: { texts: [{ id: 2 }] } }), true);
    assert.equal(catalog.isTwoSided(JSON.stringify({ ...front, back: { images: [{ id: 2 }] } })), true);
    assert.equal(catalog.isTwoSided(front), false, 'front only');
    assert.equal(catalog.isTwoSided({ images: [], texts: [], back: { texts: [{ id: 2 }] } }), false, 'back only');
    assert.equal(catalog.isTwoSided({ ...front, back: { texts: [{ id: 2, visible: false }] } }), false, 'hidden back layer');
    assert.equal(catalog.isTwoSided('{bad json'), false);
    assert.equal(catalog.isTwoSided(null), false);
    assert.equal(catalog.itemUnitPrice({ basePrice: 29, canvasJson: { ...front, back: { texts: [{}] } } }), 29 + catalog.TWO_SIDED_FEE);
    assert.equal(catalog.itemUnitPrice({ basePrice: 29 }), 29);
  });

  test('price of odd products', () => {
    assert.equal(catalog.priceOf({ price: 0, basePrice: 10 }), 0, 'a free product stays free');
    assert.equal(catalog.priceOf({ price: '12.5' }), 12.5);
    assert.ok(Number.isNaN(catalog.priceOf({ price: 'abc' })));
    assert.equal(catalog.isOnSale({ price: 10 }), false);
    assert.equal(catalog.isOnSale({ price: 10, oldPrice: 'x' }), false);
  });

  test('shipping with text / missing settings values', () => {
    assert.equal(catalog.shippingFor(10, { freeShipThreshold: '50', shippingFee: '6' }), 6);
    assert.equal(catalog.shippingFor(60, { freeShipThreshold: '50', shippingFee: '6' }), 0);
    assert.equal(catalog.shippingFor(10, {}), 0);
    assert.equal(catalog.shippingFor(10, { shippingFee: 6 }, 'unknown-method'), 6);
    assert.equal(catalog.shippingFor(49.999, { freeShipThreshold: 50, shippingFee: 6 }), 6);
  });
});

describe('URLs', () => {
  test('asset URLs never lose the slash or get doubled', () => {
    const base = catalog.API_BASE;
    assert.equal(catalog.assetUrl('/uploads/a.png'), `${base}/uploads/a.png`);
    assert.equal(catalog.assetUrl('uploads/a.png'), `${base}/uploads/a.png`);
    assert.equal(catalog.assetUrl('HTTPS://cdn.test/a.png'), 'HTTPS://cdn.test/a.png');
    assert.equal(catalog.assetUrl(''), null);
    assert.ok(!catalog.API_BASE.endsWith('/'));
  });

  test('product image: id, path, missing', () => {
    assert.equal(catalog.productImg({}), null);
    assert.equal(catalog.productImg(null), null);
    assert.match(catalog.productImg({ mockupUrl: '/x.png' }), /\/x\.png$/);
    assert.match(catalog.productImg({ image: '65F0C0FFEE0000000000ABCD' }), /\/api\/files\/65F0C0FFEE0000000000ABCD$/);
    assert.doesNotMatch(catalog.productImg({ image: '65f0c0ffee0000000000abc' }), /\/api\/files\//, '23 chars is a path, not an id');
  });

  test('Messenger: unsafe or unrelated input gives no link', () => {
    const m = messenger.messengerLink;
    assert.equal(m('javascript:alert(1)'), '');
    assert.equal(m('https://evil.com/facebook.com/prenta'), '');
    assert.equal(m('https://facebook.com.evil.com/prenta'), '');
    assert.equal(m('https://www.facebook.com/'), '');
    assert.equal(m('https://www.facebook.com/pages/x/1'), '');
    assert.equal(m('https://www.facebook.com/groups/abc'), '');
    assert.equal(m('ab'), '', 'too short for a page name');
    assert.equal(m('prenta page'), '', 'spaces are not a page name');
    assert.equal(m('   prenta.ge   '), 'https://m.me/prenta.ge');
    assert.equal(m('HTTPS://WWW.FACEBOOK.COM/Prenta'), 'https://m.me/Prenta');
    assert.equal(m(null), '');
    assert.equal(m(12345), 'https://m.me/12345');
  });

  test('chat: numbers without digits are dropped; formatting removed', () => {
    const list = chat.chatChannels({ chatWhatsapp: 'n/a', chatViber: '(+995) 599-11-22-33' });
    assert.deepEqual(list.map((c) => c.key), ['viber']);
    assert.equal(list[0].href, 'viber://chat?number=%2B995599112233');
    assert.deepEqual(chat.chatChannels({}), []);
  });
});

describe('catalogue registration with junk input', () => {
  test('categories: null, non-arrays, entries without code or label', () => {
    const before = catalog.CATEGORIES.length;
    catalog.registerCategories(null);
    catalog.registerCategories({ hidden: 'MUG', custom: 'x' });
    catalog.registerCategories({ custom: [null, {}, { code: 'A' }, { label: 'B' }] });
    assert.equal(catalog.CATEGORIES.length, before);
    assert.ok(catalog.visibleCategories().some((c) => c.code === 'MUG'), 'a string is not a hidden list');
  });

  test('registering twice does not duplicate custom categories', () => {
    const cfg = { custom: [{ code: 'SOCKS', label: 'წინდა' }] };
    catalog.registerCategories(cfg);
    catalog.registerCategories(cfg);
    assert.equal(catalog.CATEGORIES.filter((c) => c.code === 'SOCKS').length, 1);
    catalog.registerCategories({});
  });

  test('colours: bad hex lengths and missing names', () => {
    catalog.registerColors(null);
    catalog.registerColors([{ key: 'a', hex: '#fff' }, { key: 'b', hex: '#12345g' }, { hex: '#123456' }, { key: 'c', hex: '#ABCDEF' }]);
    assert.equal(catalog.COLORS.a, undefined, '3-digit hex refused');
    assert.equal(catalog.COLORS.b, undefined);
    assert.deepEqual(catalog.COLORS.c, { hex: '#ABCDEF', name: 'c' });
    catalog.unregisterColor('c');
    catalog.unregisterColor('does-not-exist');
  });

  test('kids sizes for a product with no data', () => {
    assert.deepEqual(catalog.kidsSizesFor(undefined), []);
    assert.deepEqual(catalog.kidsSizesFor({ kidsSizes: null, category: 'TSHIRT' }), catalog.KIDS_SIZES);
  });
});

describe('names and labels', () => {
  test('initials: extra spaces, three names, emoji, empty', () => {
    assert.equal(userBadge.initialsOf({ name: '  ნინო   ბერიძე  ' }), 'ნბ');
    assert.equal(userBadge.initialsOf({ name: 'Anna Maria Lee' }), 'AM', 'two letters at most');
    assert.equal(userBadge.initialsOf({ name: '😀 smile' }), '😀S', 'emoji kept whole');
    assert.equal(userBadge.initialsOf({ name: '   ', email: 'x@y.z' }), 'X');
    assert.equal(userBadge.initialsOf(null), '?');
    assert.match(userBadge.avatarColor(null), /^#[0-9A-F]{6}$/i);
  });

  test('sub-model names: missing names object, Georgian name missing', () => {
    const m = models.SUB_MODELS.hoodie[0];
    assert.deepEqual(models.subModelName(m, null, 'ka'), { text: m.label, translated: true });
    assert.deepEqual(models.subModelName(m, { hoodie: { en: 'Only EN' } }, 'en'), { text: m.label, translated: false });
    assert.deepEqual(models.subModelName(m, { hoodie: { ka: 'ჰუდი' } }, 'xx'), { text: 'ჰუდი', translated: false });
  });

  test('settings text: empty own translation falls back', () => {
    const t = (s) => `T(${s})`;
    assert.equal(settingText.settingText({ x: 'ქართ', i18n: { en: { x: '' } } }, 'x', 'en', t), 'T(ქართ)');
    assert.equal(settingText.settingText(null, 'x', 'en', t), '');
  });

  test('tiles: empty saved list uses defaults; missing image', () => {
    assert.equal(homeTiles.tilesFrom({ homeTiles: [] }), homeTiles.DEFAULT_TILES);
    assert.equal(homeTiles.tilesFrom(null), homeTiles.DEFAULT_TILES);
    assert.equal(homeTiles.tileImage(undefined), '');
    assert.equal(homeTiles.tileImage(''), '');
  });
});

describe('editor helpers', () => {
  test('rack: every colour taken by designs still fills the rack', () => {
    const designs = heroRack.COLOURS.map((c, slot) => ({ slot, hex: c.hex }));
    const items = heroRack.rackItems(designs);
    assert.equal(items.length, heroRack.RACK.length);
    assert.ok(items.every((i) => /^#[0-9a-f]{6}$/i.test(i.hex)));
    assert.equal(heroRack.rackItems().length, heroRack.RACK.length);
  });

  test('rack garment → constructor link: tab, colour, junk input', () => {
    const link = heroRack.constructorLink;
    assert.equal(link({ model: 'hoodie', hex: '#C8323C' }), '/design/start?tab=hoodie&hex=%23c8323c');
    assert.equal(link({ model: 'hoodie-zip' }), '/design/start', 'the zip hoodie is off the rack');
    assert.equal(link({ model: 'polo-ls' }), '/design/start?tab=polo&model=polo_long');
    assert.equal(link({ model: 'bomber' }), '/design/start?tab=bomber');
    assert.equal(link({ model: 'tshirt', hex: 'red' }), '/design/start?tab=tshirt', 'a bad colour is left out');
    assert.equal(link({ model: 'spaceship' }), '/design/start');
    assert.equal(link(null), '/design/start');
    for (const it of heroRack.RACK) assert.match(link(it), /\?tab=\w+(&model=\w+)?$/, it.model);
  });

  test('stacking: ties keep insertion order, no input is empty', () => {
    assert.deepEqual(texture.sortByStack(), []);
    const order = texture.sortByStack([{ id: 1, z: 3 }, { id: 2, z: 3 }], [{ id: 3, z: 3 }]);
    assert.deepEqual(order.map((o) => o.node.id), [1, 2, 3]);
    const neg = texture.sortByStack([{ id: 'img' }], [{ id: 'txt', z: -5 }]);
    assert.deepEqual(neg.map((o) => o.node.id), ['txt', 'img']);
  });

  test('layers: missing parts and all-hidden sides', () => {
    assert.deepEqual(placement.sideLayers(null, 'front'), { images: [], texts: [] });
    assert.deepEqual(placement.sideLayers({ back: null }, 'back'), { images: [], texts: [] });
    const hidden = placement.sideLayers({ images: [{ visible: false }], texts: [{ visible: false }] }, 'front');
    assert.equal(placement.hasArtwork(hidden), false);
  });

  test('UV bounds: empty and invalid UVs', () => {
    assert.equal(texture.computeUvBounds(null), null);
    assert.equal(texture.computeUvBounds({ attributes: { uv: { count: 0, getX: () => 0, getY: () => 0 } } }), null);
    const nan = { attributes: { uv: { count: 1, getX: () => NaN, getY: () => NaN } } };
    assert.equal(texture.computeUvBounds(nan), null);
  });
});
