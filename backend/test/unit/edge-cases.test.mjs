// Edge cases: limits, empty / malformed input, rounding, and abuse attempts.
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { dist, query } from './helpers.mjs';

process.env.FILES_SECRET = 'unit-test-secret';
const { pageParams, searchRegex } = dist('common/pagination');
const { buildOriginCheck } = dist('config/cors');
const { clientIp, RateLimitGuard } = dist('common/guards/rate-limit.guard');
const { parseFileRef, signFileId } = dist('files/file-signature');
const { escapeHtml } = dist('auth/auth.service');
const { OrdersService } = dist('orders/orders.service');
const { SettingsService } = dist('settings/settings.service');

describe('pagination and search', () => {
  test('huge, fractional, negative and non-numeric pages', () => {
    assert.deepEqual(pageParams({ page: '1e9', pageSize: '1e9' }), { page: 1e9, pageSize: 100 });
    assert.deepEqual(pageParams({ page: 'Infinity', pageSize: '-Infinity' }), { page: 1, pageSize: 25 });
    assert.deepEqual(pageParams({ page: '0.5', pageSize: '1.9' }), { page: 1, pageSize: 1 });
    assert.deepEqual(pageParams({ page: '', pageSize: ' ' }), { page: 1, pageSize: 25 });
  });

  test('regex-only input is matched literally (no ReDoS / match-all)', () => {
    const rx = searchRegex('.*');
    assert.ok(rx.test('a.*b'));
    assert.ok(!rx.test('anything'));
    assert.doesNotThrow(() => searchRegex('(a+)+$[\\'));
    const slow = searchRegex('(a+)+$');
    const t0 = Date.now();
    slow.test('a'.repeat(5000) + '!');
    assert.ok(Date.now() - t0 < 50);
  });
});

describe('CORS and client address', () => {
  const ask = (check, o) => new Promise((r) => check(o, (_e, ok) => r(ok)));

  test('empty origin list allows nothing from browsers', async () => {
    const check = buildOriginCheck({});
    assert.equal(await ask(check, 'http://localhost:5173'), false);
    assert.equal(await ask(check, undefined), true);
  });

  test('preview project name is escaped; look-alike hosts refused', async () => {
    const check = buildOriginCheck({ VERCEL_PREVIEW_PROJECT: 'pre.nta' });
    assert.equal(await ask(check, 'https://pre.nta.vercel.app'), true);
    assert.equal(await ask(check, 'https://preXnta.vercel.app'), false);
    assert.equal(await ask(check, 'http://pre.nta.vercel.app'), false);
    assert.equal(await ask(check, 'https://pre.nta.vercel.app.evil.com'), false);
  });

  test('origin with a trailing slash or other case is not the same origin', async () => {
    const check = buildOriginCheck({ CORS_ORIGINS: 'https://prenta.ge' });
    assert.equal(await ask(check, 'https://prenta.ge/'), false);
    assert.equal(await ask(check, 'https://PRENTA.ge'), false);
  });

  test('array and blank proxy headers', () => {
    assert.equal(clientIp({ headers: { 'cf-connecting-ip': ['3.3.3.3', '4.4.4.4'] } }), '3.3.3.3');
    assert.equal(clientIp({ headers: { 'cf-connecting-ip': '   ' }, socket: { remoteAddress: '5.5.5.5' } }), '5.5.5.5');
    assert.equal(clientIp({ headers: { 'true-client-ip': '6.6.6.6' } }), '6.6.6.6');
  });
});

describe('rate limit guard', () => {
  const ctx = (ip, path = '/api/x') => ({
    switchToHttp: () => ({ getRequest: () => ({ headers: { 'cf-connecting-ip': ip }, method: 'POST', route: { path }, path }) }),
    getHandler: () => null,
    getClass: () => null,
  });
  const guard = (max, minutes = 1) => new RateLimitGuard({ getAllAndOverride: () => ({ max, minutes }) });

  test('blocks after the limit, per IP and per route, and frees up after the window', () => {
    const g = guard(2);
    const realNow = Date.now;
    let now = 1_000_000;
    Date.now = () => now;
    try {
      assert.equal(g.canActivate(ctx('1.1.1.1')), true);
      assert.equal(g.canActivate(ctx('1.1.1.1')), true);
      assert.throws(() => g.canActivate(ctx('1.1.1.1')), (e) => e.getStatus() === 429 && e.getResponse().code === 'TOO_MANY_ATTEMPTS');
      assert.equal(g.canActivate(ctx('2.2.2.2')), true, 'other IP');
      assert.equal(g.canActivate(ctx('1.1.1.1', '/api/y')), true, 'other route');
      now += 60_001;
      assert.equal(g.canActivate(ctx('1.1.1.1')), true, 'window passed');
    } finally {
      Date.now = realNow;
    }
  });

  test('default limit applies without route metadata', () => {
    const g = new RateLimitGuard({ getAllAndOverride: () => undefined });
    for (let i = 0; i < 10; i++) g.canActivate(ctx('9.9.9.9'));
    assert.throws(() => g.canActivate(ctx('9.9.9.9')));
  });
});

describe('file references and escaping', () => {
  test('odd references never count as signed', () => {
    const id = '65f0c0ffee0000000000abcd';
    const ref = signFileId(id);
    assert.equal(parseFileRef('').signed, false);
    assert.equal(parseFileRef('.').signed, false);
    assert.equal(parseFileRef(`${ref}.extra`).signed, true, 'only the first two parts count');
    assert.equal(parseFileRef(`${id}.${ref.split('.')[1].toUpperCase()}`).signed, false);
    assert.equal(parseFileRef(`${id}.${'é'.repeat(11)}`).signed, false, 'multi-byte signature of equal length');
  });

  test('escapeHtml handles non-strings and already-escaped text', () => {
    assert.equal(escapeHtml(5), '5');
    assert.equal(escapeHtml(null), 'null');
    assert.equal(escapeHtml('&amp;'), '&amp;amp;');
  });
});

/* ── orders ─────────────────────────────────────────────── */

function makeOrders(products, { settings = { freeShipThreshold: 150, shippingFee: 7, regionShippingFee: 12 } } = {}) {
  const created = [];
  const uploaded = [];
  const removed = [];
  const svc = new OrdersService(
    { create: async (doc) => { created.push(doc); return doc; } },
    { find: (f) => query(products.filter((p) => f._id.$in.includes(p.id))) },
    new SettingsService({ findOneAndUpdate: () => query(settings) }),
    {
      uploadBuffer: async (_b, name) => { uploaded.push(name); return `f${uploaded.length}`; },
      removeById: async (id) => { removed.push(id); },
    },
  );
  return { svc, created, uploaded, removed };
}
const P = (over) => ({ id: 'p1', _id: 'p1', name: 'x', category: 'TSHIRT', price: 19.99, sizes: ['M'], inStock: true, ...over });
const base = { customerName: 'ნინო', phone: '555000000', address: 'თბილისი 1' };

describe('orders: amounts', () => {
  test('cent rounding over many lines (no float drift)', async () => {
    const { svc, created } = makeOrders([P({ price: 0.1 }), P({ id: 'p2', _id: 'p2', price: 0.2 })]);
    await svc.create({ ...base, items: [{ productId: 'p1', size: 'M', quantity: 3 }, { productId: 'p2', size: 'M', quantity: 1 }] });
    assert.equal(created[0].subtotal, 0.5);
    assert.equal(created[0].total, 7.5);
  });

  test('the same product twice (two sizes / colours) is one lookup, two lines', async () => {
    const { svc, created } = makeOrders([P({ sizes: ['M', 'L'] })]);
    await svc.create({ ...base, items: [{ productId: 'p1', size: 'M', quantity: 1 }, { productId: 'p1', size: 'L', quantity: 2 }] });
    assert.equal(created[0].items.length, 2);
    assert.equal(created[0].subtotal, 59.97);
  });

  test('exactly at the free-delivery threshold is free; a cent below is not', async () => {
    const { svc, created } = makeOrders([P({ price: 75 }), P({ id: 'p2', _id: 'p2', price: 149.99 })]);
    await svc.create({ ...base, items: [{ productId: 'p1', size: 'M', quantity: 2 }] });
    await svc.create({ ...base, items: [{ productId: 'p2', size: 'M', quantity: 1 }] });
    assert.equal(created[0].shipping, 0);
    assert.equal(created[1].shipping, 7);
  });

  test('a total within half a cent is accepted; further off is refused', async () => {
    const { svc } = makeOrders([P()]);
    const total = 26.99;
    await svc.create({ ...base, expectedTotal: total + 0.004, items: [{ productId: 'p1', size: 'M', quantity: 1 }] });
    await assert.rejects(svc.create({ ...base, expectedTotal: total + 0.01, items: [{ productId: 'p1', size: 'M', quantity: 1 }] }), (e) => e.response.code === 'PRICE_CHANGED');
  });

  test('missing delivery fees count as free delivery, not NaN', async () => {
    const { svc, created } = makeOrders([P()], { settings: { freeShipThreshold: 0 } });
    await svc.create({ ...base, items: [{ productId: 'p1', size: 'M', quantity: 1 }] });
    assert.equal(created[0].shipping, 0);
    assert.equal(created[0].total, 19.99);
  });
});

describe('orders: sizes and addresses', () => {
  test('products without sizes (mugs) take any / no size', async () => {
    const { svc } = makeOrders([P({ category: 'MUG', sizes: [] })]);
    await svc.create({ ...base, items: [{ productId: 'p1', quantity: 1 }] });
  });

  test('a sized product with no size chosen is refused', async () => {
    const { svc } = makeOrders([P()]);
    await assert.rejects(svc.create({ ...base, items: [{ productId: 'p1', quantity: 1 }] }), (e) => e.response.code === 'INVALID_SIZE');
  });

  test('kids sizes only where the product offers them', async () => {
    const { svc } = makeOrders([P({ category: 'MUG', sizes: ['M'] }), P({ id: 'p2', _id: 'p2', kidsSizes: [] })]);
    await assert.rejects(svc.create({ ...base, items: [{ productId: 'p1', size: 'S (6–7 წ.)', quantity: 1 }] }), (e) => e.response.code === 'INVALID_SIZE');
    await assert.rejects(svc.create({ ...base, items: [{ productId: 'p2', size: 'S (6–7 წ.)', quantity: 1 }] }), (e) => e.response.code === 'INVALID_SIZE');
  });

  test('a whitespace address counts as missing; pickup drops any address', async () => {
    const { svc, created } = makeOrders([P()]);
    await assert.rejects(svc.create({ ...base, address: '  ab  ', items: [{ productId: 'p1', size: 'M', quantity: 1 }] }), (e) => e.response.code === 'ADDRESS_REQUIRED');
    await svc.create({ ...base, delivery: 'pickup', address: 'should not be kept', items: [{ productId: 'p1', size: 'M', quantity: 1 }] });
    assert.equal(created[0].address, '');
  });
});

describe('orders: uploaded designs', () => {
  const dataUrl = (type, bytes) => `data:${type};base64,${Buffer.from(bytes).toString('base64')}`;

  test('SVG, HTML and empty images are ignored; JPEG and WebP are kept', async () => {
    const { svc, uploaded } = makeOrders([P()]);
    await svc.create({
      ...base,
      items: [{
        productId: 'p1', size: 'M', quantity: 1,
        design: {
          printUrl: dataUrl('image/svg+xml', '<svg onload=alert(1)>'),
          previewUrl: 'data:image/png;base64,',
          backPrintUrl: dataUrl('image/jpeg', 'jpg'),
          backPreviewUrl: dataUrl('image/webp', 'webp'),
        },
      }],
    });
    assert.deepEqual(uploaded, ['print-back.png', 'preview-back.png']);
  });

  test('an image over 15 MB is ignored', async () => {
    const { svc, uploaded } = makeOrders([P()]);
    await svc.create({ ...base, items: [{ productId: 'p1', size: 'M', quantity: 1, design: { printUrl: dataUrl('image/png', Buffer.alloc(15 * 1024 * 1024 + 1)) } }] });
    assert.deepEqual(uploaded, []);
  });

  test('a layers file over 20 MB fails the order and removes files already saved', async () => {
    const { svc, removed } = makeOrders([P()]);
    const huge = { images: [{ src: 'x'.repeat(20 * 1024 * 1024) }] };
    await assert.rejects(
      svc.create({ ...base, items: [{ productId: 'p1', size: 'M', quantity: 1, design: { printUrl: dataUrl('image/png', 'png'), canvasJson: huge } }] }),
      /too large/,
    );
    assert.deepEqual(removed, ['f1']);
  });

  test('a later item failing removes files of earlier items too', async () => {
    const { svc, removed } = makeOrders([P()]);
    const ok = { productId: 'p1', size: 'M', quantity: 1, design: { printUrl: dataUrl('image/png', 'a') } };
    const bad = { productId: 'p1', size: 'M', quantity: 1, design: { canvasJson: { s: 'x'.repeat(20 * 1024 * 1024) } } };
    await assert.rejects(svc.create({ ...base, items: [ok, bad] }));
    assert.deepEqual(removed, ['f1']);
  });
});

describe('settings cleaning', () => {
  const make = () => {
    const calls = [];
    const svc = new SettingsService({ findOneAndUpdate: (_f, p) => { calls.push(p); return query(p); } });
    return { svc, calls };
  };

  test('at most 50 model names; junk values skipped', async () => {
    const { svc, calls } = make();
    const many = Object.fromEntries(Array.from({ length: 80 }, (_, i) => [`m${i}`, { ka: `n${i}` }]));
    await svc.update({ modelLabels: { ...many } });
    assert.equal(Object.keys(calls.at(-1).modelLabels).length, 50);
    await svc.update({ modelLabels: { a: null, b: 'text', c: { ka: '   ' }, d: { ka: 5 }, e: { ka: 'ok', en: 7 } } });
    assert.deepEqual(calls.at(-1).modelLabels, { e: { ka: 'ok' } });
  });

  test('id length limit and prototype keys', async () => {
    const { svc, calls } = make();
    await svc.update({ modelLabels: JSON.parse(`{"${'a'.repeat(41)}":{"ka":"x"},"__proto__":{"ka":"x"},"constructor":{"ka":"y"}}`) });
    const saved = calls.at(-1).modelLabels;
    assert.equal(Object.keys(saved).includes('a'.repeat(41)), false);
    assert.equal(Object.prototype.hasOwnProperty.call(saved, '__proto__'), false);
    assert.equal({}.polluted, undefined);
  });

  test('translations: non-object languages and 600-char cap', async () => {
    const { svc, calls } = make();
    await svc.update({ i18n: { en: 'string', ru: { pickupText: 'я'.repeat(700), heroCtaText: 5 } } });
    assert.deepEqual(Object.keys(calls.at(-1).i18n), ['ru']);
    assert.equal(calls.at(-1).i18n.ru.pickupText.length, 600);
    assert.equal(calls.at(-1).i18n.ru.heroCtaText, undefined);
  });
});
