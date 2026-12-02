// Regression tests for the HTTP API, against a throwaway server (harness.mjs).
import { before, after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { startApi, client, ADMIN, USER } from './harness.mjs';

let api;
let call;
let adminToken;
let userToken;
let product;

const PNG = `data:image/png;base64,${Buffer.from('e2e-print-bytes').toString('base64')}`;
const order = (over = {}) => ({
  customerName: 'სატესტო კლიენტი',
  phone: '555123456',
  address: 'თბილისი, ტესტის ქ. 1',
  items: [{ productId: product.id, size: product.sizes[0], color: 'white', quantity: 2 }],
  ...over,
});

before(async () => {
  api = await startApi();
  call = client(api.base);
  adminToken = (await call('POST', '/auth/login', { body: ADMIN })).data.accessToken;
  userToken = (await call('POST', '/auth/login', { body: USER })).data.accessToken;
  const list = (await call('GET', '/products')).data;
  product = list.find((p) => p.sizes?.length && p.inStock !== false);
});

after(async () => {
  await api?.stop();
});

describe('health and public catalogue', () => {
  test('health answers', async () => {
    const res = await call('GET', '/health');
    assert.equal(res.status, 200);
  });

  test('security headers on every answer', async () => {
    const res = await call('GET', '/health');
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-frame-options'), 'DENY');
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  test('CORS: allowed origin echoed, others get no header', async () => {
    const ok = await call('GET', '/health', { headers: { Origin: 'http://localhost:5173' } });
    assert.equal(ok.headers.get('access-control-allow-origin'), 'http://localhost:5173');
    const bad = await call('GET', '/health', { headers: { Origin: 'https://evil.example' } });
    assert.equal(bad.headers.get('access-control-allow-origin'), null);
  });

  test('seeded products are listed with prices and sizes', async () => {
    const res = await call('GET', '/products');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.data) && res.data.length > 50);
    assert.ok(product, 'a product with sizes');
    assert.equal(typeof product.price, 'number');
  });

  test('products filter by category; unknown id is 404', async () => {
    const caps = await call('GET', '/products?category=CAP');
    assert.ok(caps.data.length > 0 && caps.data.every((p) => p.category === 'CAP'));
    assert.equal((await call('GET', `/products/${product.id}`)).status, 200);
    assert.equal((await call('GET', '/products/000000000000000000000000')).status, 404);
    assert.equal((await call('GET', '/products/not-an-id')).status, 404);
  });

  test('settings are public and carry delivery fees', async () => {
    const res = await call('GET', '/settings');
    assert.equal(res.status, 200);
    assert.equal(typeof res.data.shippingFee, 'number');
  });
});

describe('accounts and access control', () => {
  test('register signs in right away when e-mail is off', async () => {
    const res = await call('POST', '/auth/register', { body: { name: 'ახალი', email: 'new-e2e@example.com', password: 'Newpass123' } });
    assert.equal(res.status, 201);
    assert.ok(res.data.accessToken);
    assert.equal(res.data.user.email, 'new-e2e@example.com');
    assert.equal(res.data.user.password, undefined, 'password hash never returned');
  });

  test('duplicate e-mail is refused', async () => {
    const res = await call('POST', '/auth/register', { body: { name: 'ორი', email: 'NEW-e2e@example.com', password: 'Newpass123' } });
    assert.equal(res.status, 409);
  });

  test('invalid input and unknown fields are rejected', async () => {
    assert.equal((await call('POST', '/auth/register', { body: { name: 'x', email: 'bad', password: '1' } })).status, 400);
    assert.equal((await call('POST', '/auth/login', { body: { ...USER, role: 'ADMIN' } })).status, 400);
  });

  test('wrong password is 401; right one returns a token', async () => {
    assert.equal((await call('POST', '/auth/login', { body: { email: USER.email, password: 'wrong-password' } })).status, 401);
    assert.ok(userToken);
    assert.ok(adminToken);
  });

  test('protected routes need a valid token', async () => {
    assert.equal((await call('GET', '/users/me')).status, 401);
    assert.equal((await call('GET', '/users/me', { token: 'not.a.jwt' })).status, 401);
    const me = await call('GET', '/users/me', { token: userToken });
    assert.equal(me.status, 200);
    assert.equal(me.data.email, USER.email);
  });

  test('customers cannot reach admin routes', async () => {
    for (const [method, path] of [
      ['GET', '/admin/stats'], ['GET', '/admin/users'], ['GET', '/orders'], ['GET', '/quotes'],
      ['GET', '/admin/logs'], ['PATCH', '/settings'], ['POST', '/products'], ['GET', '/users'],
    ]) {
      const res = await call(method, path, { token: userToken, body: method === 'GET' ? undefined : {} });
      assert.equal(res.status, 403, `${method} ${path}`);
    }
  });

  test('admin reaches admin routes', async () => {
    assert.equal((await call('GET', '/admin/stats', { token: adminToken })).status, 200);
    const users = await call('GET', '/admin/users', { token: adminToken });
    assert.equal(users.status, 200);
    assert.ok(users.data.items.length >= 2);
  });
});

describe('admin settings', () => {
  test('sub-model names are cleaned and returned publicly', async () => {
    const res = await call('PATCH', '/settings', {
      token: adminToken,
      body: { modelLabels: { gildan: { ka: ' GILDAN ახალი ', en: 'Gildan new' }, 'BAD ID': { ka: 'x' } } },
    });
    assert.equal(res.status, 200);
    const pub = await call('GET', '/settings');
    assert.deepEqual(pub.data.modelLabels, { gildan: { ka: 'GILDAN ახალი', en: 'Gildan new' } });
  });

  test('unknown settings fields are rejected', async () => {
    assert.equal((await call('PATCH', '/settings', { token: adminToken, body: { isAdmin: true } })).status, 400);
  });
});

describe('orders', () => {
  let guest;

  test('guest checkout: server prices, delivery fee and an order key', async () => {
    const settings = (await call('GET', '/settings')).data;
    const res = await call('POST', '/orders', { body: order() });
    assert.equal(res.status, 201, JSON.stringify(res.data));
    guest = res.data;
    const subtotal = Math.round(product.price * 2 * 100) / 100;
    assert.equal(guest.subtotal, subtotal);
    const free = settings.freeShipThreshold > 0 && subtotal >= settings.freeShipThreshold;
    assert.equal(guest.shipping, free ? 0 : settings.shippingFee);
    assert.match(guest.guestKey, /^[0-9a-f]{48}$/);
  });

  test('client prices and unknown fields are refused', async () => {
    const bad = order({ items: [{ productId: product.id, size: product.sizes[0], quantity: 1, unitPrice: 0.01 }] });
    assert.equal((await call('POST', '/orders', { body: bad })).status, 400);
  });

  test('a stale total is refused with the new one', async () => {
    const res = await call('POST', '/orders', { body: order({ expectedTotal: 0.5 }) });
    assert.equal(res.status, 409);
    assert.equal(res.data.code, 'PRICE_CHANGED');
  });

  test('bad phone, size and product are refused', async () => {
    assert.equal((await call('POST', '/orders', { body: order({ phone: 'abc' }) })).status, 400);
    const size = await call('POST', '/orders', { body: order({ items: [{ productId: product.id, size: 'XXXXL', quantity: 1 }] }) });
    assert.equal(size.data.code, 'INVALID_SIZE');
    const gone = await call('POST', '/orders', { body: order({ items: [{ productId: '000000000000000000000000', quantity: 1 }] }) });
    assert.equal(gone.data.code, 'PRODUCT_UNAVAILABLE');
  });

  test('payment status needs the order key (or the owner)', async () => {
    const id = guest.id ?? guest._id;
    const ok = await call('GET', `/payments/bog/${id}/status`, { headers: { 'X-Order-Key': guest.guestKey } });
    assert.equal(ok.status, 200);
    assert.equal(ok.data.total, guest.total);
    const noKey = await call('GET', `/payments/bog/${id}/status`);
    assert.ok([403, 404].includes(noKey.status), `got ${noKey.status}`);
    const wrongKey = await call('GET', `/payments/bog/${id}/status`, { headers: { 'X-Order-Key': 'f'.repeat(48) } });
    assert.ok([403, 404].includes(wrongKey.status), `got ${wrongKey.status}`);
  });

  test("signed-in orders use the account's e-mail and show under /orders/mine", async () => {
    const res = await call('POST', '/orders', { token: userToken, body: order({ customerEmail: 'someone-else@example.com' }) });
    assert.equal(res.status, 201);
    assert.equal(res.data.customerEmail, USER.email);
    const mine = await call('GET', '/orders/mine', { token: userToken });
    assert.ok(mine.data.some((o) => (o.id ?? o._id) === (res.data.id ?? res.data._id)));
    assert.ok(mine.data.every((o) => o.customerEmail === USER.email));
  });

  test('admin lists, searches and updates orders', async () => {
    const id = guest.id ?? guest._id;
    const list = await call('GET', '/orders?pageSize=5', { token: adminToken });
    assert.equal(list.status, 200);
    assert.ok(list.data.total >= 2 && list.data.items.length <= 5);
    assert.ok(list.data.counts.PENDING >= 2);
    const found = await call('GET', `/orders?q=${encodeURIComponent('სატესტო')}`, { token: adminToken });
    assert.ok(found.data.items.length >= 1);
    const upd = await call('PATCH', `/orders/${id}`, { token: adminToken, body: { status: 'PRINTING', adminNote: 'e2e' } });
    assert.equal(upd.status, 200);
    assert.equal(upd.data.status, 'PRINTING');
    assert.equal((await call('PATCH', `/orders/${id}`, { token: adminToken, body: { status: 'NOPE' } })).status, 400);
  });

  test('print files are private: only the signed reference opens them', async () => {
    const res = await call('POST', '/orders', {
      body: order({ items: [{ productId: product.id, size: product.sizes[0], quantity: 1, design: { model: 'male', printUrl: PNG } }] }),
    });
    assert.equal(res.status, 201);
    const full = await call('GET', `/orders/${res.data.id ?? res.data._id}`, { token: adminToken });
    const ref = full.data.items[0].design.printFile;
    assert.match(ref, /^[0-9a-f]{24}\.[\w-]+$/, 'admin sees a signed reference');
    const file = await fetch(`${api.base}/files/${ref}`);
    assert.equal(file.status, 200);
    assert.equal(Buffer.from(await file.arrayBuffer()).toString(), 'e2e-print-bytes');
    const bare = await fetch(`${api.base}/files/${ref.split('.')[0]}`);
    assert.ok([403, 404].includes(bare.status), `bare id gave ${bare.status}`);
  });
});

describe('corporate quotes', () => {
  test('a quote is accepted, then the per-IP limit applies', async () => {
    const body = { name: 'კომპანია', contact: 'info@example.com', quantity: 50 };
    const first = await call('POST', '/quotes', { body });
    assert.equal(first.status, 201, JSON.stringify(first.data));
    let limited = false;
    for (let i = 0; i < 6 && !limited; i++) limited = (await call('POST', '/quotes', { body })).status === 429;
    assert.ok(limited, 'quote form is rate limited');
  });

  test('admin sees quotes', async () => {
    const res = await call('GET', '/quotes', { token: adminToken });
    assert.equal(res.status, 200);
    assert.ok(res.data.items.length >= 1);
  });
});
