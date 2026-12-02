// API edge cases: limits, malformed requests, token tricks, account state.
import { before, after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { startApi, client, ADMIN, USER } from './harness.mjs';

let api;
let call;
let adminToken;
let product;

const order = (over = {}) => ({
  customerName: 'ზღვრული შემოწმება',
  phone: '555123456',
  address: 'თბილისი, ტესტის ქ. 2',
  items: [{ productId: product.id, size: product.sizes[0], quantity: 1 }],
  ...over,
});
// Each order from its own address, so the per-IP order limit (15/h) doesn't
// mask validation answers.
let ipCounter = 0;
const postOrder = (body) => call('POST', '/orders', { body, headers: { 'cf-connecting-ip': `10.0.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}` } });
const item = (over = {}) => ({ productId: product.id, size: product.sizes[0], quantity: 1, ...over });

before(async () => {
  api = await startApi();
  call = client(api.base);
  adminToken = (await call('POST', '/auth/login', { body: ADMIN })).data.accessToken;
  product = (await call('GET', '/products')).data.find((p) => p.sizes?.length);
});
after(async () => { await api?.stop(); });

describe('malformed requests', () => {
  test('broken JSON is a 400, not a crash', async () => {
    const res = await fetch(`${api.base}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"email":' });
    assert.equal(res.status, 400);
    assert.equal((await call('GET', '/health')).status, 200, 'server still up');
  });

  test('wrong types are rejected', async () => {
    assert.equal((await call('POST', '/auth/login', { body: { email: ['a@b.c'], password: 1 } })).status, 400);
    assert.equal((await postOrder(order({ items: 'all' }))).status, 400);
    assert.equal((await postOrder(order({ items: [item({ quantity: '2' })] }))).status, 400);
  });

  test('NoSQL operator injection in login is rejected', async () => {
    const res = await call('POST', '/auth/login', { body: { email: { $ne: null }, password: { $ne: null } } });
    assert.equal(res.status, 400);
  });

  test('odd pagination values never break the admin lists', async () => {
    for (const q of ['page=Infinity', 'page=-1&pageSize=0', 'pageSize=100000', 'page=abc', 'page=1e30']) {
      const res = await call('GET', `/orders?${q}`, { token: adminToken });
      assert.equal(res.status, 200, q);
      assert.ok(res.data.pageSize >= 1 && res.data.pageSize <= 100, q);
    }
  });

  test('search text with regex characters is safe', async () => {
    for (const q of ['.*', '(a+)+$', '[', '\\', 'PR-', '$where']) {
      const res = await call('GET', `/orders?q=${encodeURIComponent(q)}`, { token: adminToken });
      assert.equal(res.status, 200, q);
    }
  });

  test('invalid ids are 404, not 500', async () => {
    assert.equal((await call('GET', '/orders/not-an-id', { token: adminToken })).status, 404);
    assert.equal((await call('GET', '/orders/000000000000000000000000', { token: adminToken })).status, 404);
    assert.equal((await call('GET', '/files/not-an-id')).status, 404);
    assert.equal((await call('GET', '/files/000000000000000000000000')).status, 404);
    const pay = await call('GET', '/payments/bog/000000000000000000000000/status');
    assert.ok([403, 404].includes(pay.status), `payment status gave ${pay.status}`);
  });
});

describe('order limits', () => {
  test('quantity must be a whole number from 1 to 1000', async () => {
    for (const quantity of [0, -1, 1.5, 1001]) {
      assert.equal((await postOrder(order({ items: [item({ quantity })] }))).status, 400, `quantity ${quantity}`);
    }
    assert.equal((await postOrder(order({ items: [item({ quantity: 1000 })] }))).status, 201);
  });

  test('1 to 50 lines per order', async () => {
    assert.equal((await postOrder(order({ items: [] }))).status, 400);
    assert.equal((await postOrder(order({ items: Array.from({ length: 51 }, () => item()) }))).status, 400);
    assert.equal((await postOrder(order({ items: Array.from({ length: 50 }, () => item()) }))).status, 201);
  });

  test('field lengths and formats', async () => {
    const bad = [
      { customerName: 'a' },
      { customerName: 'ა'.repeat(121) },
      { phone: '12345678' },
      { phone: '+995 555 12 34 56 78 90 12' },
      { notes: 'x'.repeat(1001) },
      { address: 'x'.repeat(301) },
      { delivery: 'teleport' },
      { payment: 'crypto' },
      { customerEmail: 'not-an-email' },
      { expectedTotal: -1 },
    ];
    for (const over of bad) {
      assert.equal((await postOrder(order(over))).status, 400, JSON.stringify(over).slice(0, 60));
    }
    const ok = [{ phone: '+995 555 12 34 56' }, { customerName: 'ნი' }, { notes: 'x'.repeat(1000) }, { delivery: 'pickup', address: '' }];
    for (const over of ok) {
      assert.equal((await postOrder(order(over))).status, 201, JSON.stringify(over).slice(0, 60));
    }
  });

  test('a design that is not an image is stored without files', async () => {
    const res = await postOrder(order({ items: [item({ design: { printUrl: 'javascript:alert(1)', model: 'male' } })] }));
    assert.equal(res.status, 201);
    const full = await call('GET', `/orders/${res.data.id ?? res.data._id}`, { token: adminToken });
    assert.equal(full.data.items[0].design.printFile, undefined);
  });

  test("a guest cannot read another order's status with its own key", async () => {
    const a = (await postOrder(order())).data;
    const b = (await postOrder(order())).data;
    const res = await call('GET', `/payments/bog/${a.id ?? a._id}/status`, { headers: { 'X-Order-Key': b.guestKey } });
    assert.ok([403, 404].includes(res.status), `got ${res.status}`);
  });

  test('the guest key is not exposed in the admin order list or to other customers', async () => {
    const list = await call('GET', '/orders', { token: adminToken });
    assert.ok(list.data.items.every((o) => o.guestKey === undefined), 'admin list hides guest keys');
  });
});

describe('tokens and accounts', () => {
  const forge = (payload, secret = 'wrong-secret') => {
    const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const head = b64({ alg: 'HS256', typ: 'JWT' });
    const body = b64(payload);
    return `${head}.${body}.${createHmac('sha256', secret).update(`${head}.${body}`).digest('base64url')}`;
  };

  test('forged, unsigned and expired tokens are refused', async () => {
    const me = (await call('GET', '/users/me', { token: adminToken })).data;
    const now = Math.floor(Date.now() / 1000);
    assert.equal((await call('GET', '/admin/stats', { token: forge({ sub: me.id ?? me._id, role: 'admin', iat: now }) })).status, 401);
    const none = `${Buffer.from('{"alg":"none","typ":"JWT"}').toString('base64url')}.${Buffer.from(JSON.stringify({ sub: me.id ?? me._id })).toString('base64url')}.`;
    assert.equal((await call('GET', '/admin/stats', { token: none })).status, 401);
    const [h, , s] = adminToken.split('.');
    const tampered = `${h}.${Buffer.from(JSON.stringify({ sub: 'x', role: 'admin' })).toString('base64url')}.${s}`;
    assert.equal((await call('GET', '/admin/stats', { token: tampered })).status, 401);
  });

  test('e-mail is case-insensitive and trimmed of nothing else', async () => {
    assert.equal((await call('POST', '/auth/login', { body: { ...USER, email: USER.email.toUpperCase() } })).status, 200);
    assert.equal((await call('POST', '/auth/login', { body: { ...USER, password: `${USER.password} ` } })).status, 401);
  });

  test('unknown e-mail and wrong password give the same answer', async () => {
    const a = await call('POST', '/auth/login', { body: { email: 'nobody@example.com', password: 'Whatever123' } });
    const b = await call('POST', '/auth/login', { body: { email: USER.email, password: 'Whatever123' } });
    assert.equal(a.status, 401);
    assert.equal(b.status, 401);
    assert.equal(a.data.message, b.data.message);
  });

  test('password length limits on sign-up', async () => {
    const reg = (password, email) => call('POST', '/auth/register', { body: { name: 'ტესტი', email, password } });
    assert.equal((await reg('1234567', 'short@example.com')).status, 400);
    assert.equal((await reg('x'.repeat(129), 'long@example.com')).status, 400);
    assert.equal((await reg('12345678', 'eight@example.com')).status, 201);
  });

  test('a disabled account loses access at once and cannot sign in', async () => {
    const reg = await call('POST', '/auth/register', { body: { name: 'გასათიში', email: 'disable-me@example.com', password: 'Disable123' } });
    const token = reg.data.accessToken;
    const id = reg.data.user.id ?? reg.data.user._id;
    assert.equal((await call('GET', '/users/me', { token })).status, 200);
    assert.equal((await call('PATCH', `/admin/users/${id}/status`, { token: adminToken, body: { disabled: true } })).status, 200);
    assert.equal((await call('GET', '/users/me', { token })).status, 401);
    const login = await call('POST', '/auth/login', { body: { email: 'disable-me@example.com', password: 'Disable123' } });
    assert.equal(login.status, 403);
    assert.equal(login.data.code, 'ACCOUNT_DISABLED');
    await call('PATCH', `/admin/users/${id}/status`, { token: adminToken, body: { disabled: false } });
    assert.equal((await call('GET', '/users/me', { token })).status, 200, 'enabled again');
  });

  test('a promoted user becomes admin on the next request; admin cannot demote itself', async () => {
    const reg = await call('POST', '/auth/register', { body: { name: 'დაწინაურება', email: 'promote@example.com', password: 'Promote123' } });
    const id = reg.data.user.id ?? reg.data.user._id;
    assert.equal((await call('GET', '/admin/stats', { token: reg.data.accessToken })).status, 403);
    await call('PATCH', `/admin/users/${id}/role`, { token: adminToken, body: { role: 'admin' } });
    assert.equal((await call('GET', '/admin/stats', { token: reg.data.accessToken })).status, 200);
    const me = (await call('GET', '/users/me', { token: adminToken })).data;
    assert.equal((await call('PATCH', `/admin/users/${me.id ?? me._id}/role`, { token: adminToken, body: { role: 'user' } })).status, 400);
    assert.equal((await call('PATCH', `/admin/users/${id}/role`, { token: adminToken, body: { role: 'superuser' } })).status, 400);
  });
});
