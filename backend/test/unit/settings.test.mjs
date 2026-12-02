import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dist, query } from './helpers.mjs';

const { SettingsService } = dist('settings/settings.service');

/** SettingsService over a model that records the last patch. */
function makeService(current = {}, productsUsing = []) {
  const calls = [];
  const model = {
    findOneAndUpdate: (_filter, patch) => { calls.push(patch); return query({ ...current, ...patch }); },
    findOne: () => query(current),
    db: { models: { Product: { distinct: async () => productsUsing } } },
  };
  return { svc: new SettingsService(model), calls };
}

test('shippingFor: pickup, empty cart, threshold, region, no free delivery at 0', () => {
  const { svc } = makeService();
  const s = { freeShipThreshold: 100, shippingFee: 6, regionShippingFee: 10 };
  assert.equal(svc.shippingFor(50, s, 'pickup'), 0);
  assert.equal(svc.shippingFor(0, s), 0);
  assert.equal(svc.shippingFor(99.99, s), 6);
  assert.equal(svc.shippingFor(100, s), 0);
  assert.equal(svc.shippingFor(50, s, 'region'), 10);
  assert.equal(svc.shippingFor(5000, { ...s, freeShipThreshold: 0 }), 6);
});

test('model names: bad ids and nameless entries dropped, text trimmed and capped', async () => {
  const { svc, calls } = makeService();
  await svc.update({
    modelLabels: {
      gildan: { ka: '  GILDAN  ', en: 'Gildan', ru: '', de: 'x' },
      'Bad-Id': { ka: 'x' },
      noka: { en: 'only english' },
      long: { ka: 'ა'.repeat(80) },
    },
  });
  const saved = calls.at(-1).modelLabels;
  assert.deepEqual(saved.gildan, { ka: 'GILDAN', en: 'Gildan' });
  assert.equal(saved['Bad-Id'], undefined);
  assert.equal(saved.noka, undefined);
  assert.equal(saved.long.ka.length, 60);
});

test('translations: only known languages and fields are kept', async () => {
  const { svc, calls } = makeService();
  await svc.update({ i18n: { en: { heroCtaText: ' Start ', evil: 'x' }, fr: { heroCtaText: 'x' } } });
  assert.deepEqual(calls.at(-1).i18n, { en: { heroCtaText: 'Start' } });
});

test('a custom category still used by products cannot be removed', async () => {
  const current = { categories: { custom: [{ code: 'SOCKS', label: 'წინდა' }] } };
  const { svc } = makeService(current, ['SOCKS']);
  await assert.rejects(svc.update({ categories: { hidden: [], custom: [] } }), (e) => e.response.code === 'CATEGORY_IN_USE');
  const free = makeService(current, []);
  await free.svc.update({ categories: { hidden: [], custom: [] } });
});
