import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dist } from './helpers.mjs';

const { pageParams, searchRegex, DEFAULT_PAGE_SIZE } = dist('common/pagination');
const { buildOriginCheck, buildCorsOptions } = dist('config/cors');
const { validateEnv } = dist('config/env.validation');
const { clientIp } = dist('common/guards/rate-limit.guard');
const { kidsSizesOf, KIDS_SIZES } = dist('products/kids-sizes');
const { escapeHtml, hashToken, newToken } = dist('auth/auth.service');

test('pageParams: defaults and clamping', () => {
  assert.deepEqual(pageParams({}), { page: 1, pageSize: DEFAULT_PAGE_SIZE });
  assert.deepEqual(pageParams({ page: '3', pageSize: '10' }), { page: 3, pageSize: 10 });
  assert.deepEqual(pageParams({ page: '-5', pageSize: '0' }), { page: 1, pageSize: DEFAULT_PAGE_SIZE });
  assert.deepEqual(pageParams({ page: 'abc', pageSize: '5000' }), { page: 1, pageSize: 100 });
  assert.deepEqual(pageParams({ page: '2.9', pageSize: '7.5' }), { page: 2, pageSize: 7 });
});

test('searchRegex: escapes user input, case-insensitive, null when empty', () => {
  assert.equal(searchRegex(''), null);
  assert.equal(searchRegex('   '), null);
  assert.equal(searchRegex(undefined), null);
  const rx = searchRegex(' a.b*(c) ');
  assert.ok(rx.test('xxA.B*(C)yy'));
  assert.ok(!rx.test('aXb'));
});

test('CORS: listed origins, Vercel previews, no-origin clients', () => {
  const check = buildOriginCheck({ CORS_ORIGINS: 'http://localhost:5173, https://prenta.ge/', VERCEL_PREVIEW_PROJECT: 'prenta' });
  const ask = (o) => new Promise((r) => check(o, (_e, ok) => r(ok)));
  return Promise.all([
    ask(undefined).then((ok) => assert.equal(ok, true)),
    ask('http://localhost:5173').then((ok) => assert.equal(ok, true)),
    ask('https://prenta.ge').then((ok) => assert.equal(ok, true)),
    ask('https://prenta-git-main-team.vercel.app').then((ok) => assert.equal(ok, true)),
    ask('https://evil.vercel.app').then((ok) => assert.equal(ok, false)),
    ask('https://prenta.ge.evil.com').then((ok) => assert.equal(ok, false)),
  ]);
});

test('CORS options allow the order key header', () => {
  const opts = buildCorsOptions({ CORS_ORIGINS: '' });
  assert.ok(opts.allowedHeaders.includes('X-Order-Key'));
  assert.equal(opts.credentials, true);
});

test('validateEnv: required vars and production secret length', () => {
  assert.throws(() => validateEnv({}), /MONGODB_URI, JWT_SECRET/);
  assert.throws(() => validateEnv({ MONGODB_URI: 'x', JWT_SECRET: 'short', NODE_ENV: 'production' }), /32 characters/);
  const ok = { MONGODB_URI: 'x', JWT_SECRET: 'short', NODE_ENV: 'development' };
  assert.equal(validateEnv(ok), ok);
});

test('clientIp: Cloudflare header first, X-Forwarded-For ignored', () => {
  assert.equal(clientIp({ headers: { 'cf-connecting-ip': ' 1.1.1.1 ', 'x-forwarded-for': '9.9.9.9' }, socket: { remoteAddress: '2.2.2.2' } }), '1.1.1.1');
  assert.equal(clientIp({ headers: { 'x-forwarded-for': '9.9.9.9' }, socket: { remoteAddress: '2.2.2.2' } }), '2.2.2.2');
  assert.equal(clientIp({ headers: {} }), 'unknown');
});

test('kidsSizesOf: admin list, default for tees/hoodies, none elsewhere', () => {
  assert.deepEqual(kidsSizesOf({ category: 'TSHIRT' }), KIDS_SIZES);
  assert.deepEqual(kidsSizesOf({ category: 'ZIP_HOODIE' }), KIDS_SIZES);
  assert.deepEqual(kidsSizesOf({ category: 'MUG' }), []);
  assert.deepEqual(kidsSizesOf({ category: 'TSHIRT', kidsSizes: [] }), []);
  assert.deepEqual(kidsSizesOf({ category: 'MUG', kidsSizes: ['S (6–7 წ.)'] }), ['S (6–7 წ.)']);
});

test('auth helpers: html escaping and one-time tokens', () => {
  assert.equal(escapeHtml(`<a href="x">'&'</a>`), '&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  const t1 = newToken();
  const t2 = newToken();
  assert.notEqual(t1.token, t2.token);
  assert.match(t1.token, /^[0-9a-f]{64}$/);
  // Only the hash is stored; it must match the token sent by e-mail.
  assert.equal(t1.hash, hashToken(t1.token));
  assert.match(hashToken('abc'), /^[0-9a-f]{64}$/);
  assert.equal(hashToken('abc'), hashToken('abc'));
});
