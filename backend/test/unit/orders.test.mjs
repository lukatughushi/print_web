import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dist, query } from './helpers.mjs';

const { OrdersService } = dist('orders/orders.service');
const { SettingsService } = dist('settings/settings.service');

const SETTINGS = { freeShipThreshold: 150, shippingFee: 7, regionShippingFee: 12 };
const PNG = `data:image/png;base64,${Buffer.from('fake-png-bytes').toString('base64')}`;

function product(over = {}) {
  return {
    id: over.id ?? 'p1',
    _id: over.id ?? 'p1',
    name: 'მაისური',
    category: 'TSHIRT',
    price: 29.9,
    sizes: ['S', 'M', 'L'],
    inStock: true,
    ...over,
  };
}

/** OrdersService with in-memory stand-ins for the models and file store. */
function makeService(products, { failCreate = false } = {}) {
  const created = [];
  const uploaded = [];
  const removed = [];
  const orderModel = {
    create: async (doc) => {
      if (failCreate) throw new Error('db down');
      created.push(doc);
      return { ...doc, id: 'o1' };
    },
  };
  const productModel = {
    find: (filter) => {
      const ids = filter._id.$in;
      return query(products.filter((p) => ids.includes(p.id)));
    },
  };
  const settingsModel = { findOneAndUpdate: () => query(SETTINGS) };
  const settings = new SettingsService(settingsModel);
  const files = {
    uploadBuffer: async (_buf, name) => { uploaded.push(name); return `f${uploaded.length}`; },
    removeById: async (id) => { removed.push(id); },
  };
  return { svc: new OrdersService(orderModel, productModel, settings, files), created, uploaded, removed };
}

const base = { customerName: 'ნინო', customerEmail: 'n@example.com', phone: '555000000', address: 'თბილისი, რუსთაველის 1' };

test('prices come from the catalogue, with courier fee under the threshold', async () => {
  const { svc, created } = makeService([product()]);
  await svc.create({ ...base, items: [{ productId: 'p1', size: 'M', color: 'white', quantity: 2, unitPrice: 0.01 }] });
  const order = created[0];
  assert.equal(order.items[0].unitPrice, 29.9);
  assert.equal(order.items[0].lineTotal, 59.8);
  assert.equal(order.subtotal, 59.8);
  assert.equal(order.shipping, 7);
  assert.equal(order.total, 66.8);
  assert.equal(order.delivery, 'tbilisi');
  assert.equal(order.payment, 'card');
});

test('free delivery from the threshold; region fee; pickup is free and needs no address', async () => {
  const { svc, created } = makeService([product({ price: 50 })]);
  await svc.create({ ...base, items: [{ productId: 'p1', size: 'S', quantity: 3 }] });
  assert.equal(created[0].shipping, 0);
  await svc.create({ ...base, delivery: 'region', items: [{ productId: 'p1', size: 'S', quantity: 1 }] });
  assert.equal(created[1].shipping, 12);
  await svc.create({ ...base, delivery: 'pickup', address: '', items: [{ productId: 'p1', size: 'S', quantity: 1 }] });
  assert.equal(created[2].shipping, 0);
  assert.equal(created[2].address, '');
});

test('address is required for delivery', async () => {
  const { svc } = makeService([product()]);
  await assert.rejects(svc.create({ ...base, address: ' ', items: [{ productId: 'p1', size: 'M', quantity: 1 }] }), (e) => e.response.code === 'ADDRESS_REQUIRED');
});

test('unknown or hidden products are refused', async () => {
  const { svc } = makeService([product()]);
  await assert.rejects(svc.create({ ...base, items: [{ productId: 'nope', size: 'M', quantity: 1 }] }), (e) => e.response.code === 'PRODUCT_UNAVAILABLE');
});

test('out of stock and invalid sizes are refused; kids sizes are accepted', async () => {
  const { svc } = makeService([product({ id: 'a', inStock: false }), product({ id: 'b' })]);
  await assert.rejects(svc.create({ ...base, items: [{ productId: 'a', size: 'M', quantity: 1 }] }), (e) => e.response.code === 'OUT_OF_STOCK');
  await assert.rejects(svc.create({ ...base, items: [{ productId: 'b', size: 'XXXL', quantity: 1 }] }), (e) => e.response.code === 'INVALID_SIZE');
  await svc.create({ ...base, items: [{ productId: 'b', size: 'S (6–7 წ.)', quantity: 1 }] });
});

test('a changed price is refused instead of charging a different total', async () => {
  const { svc, created } = makeService([product()]);
  await assert.rejects(
    svc.create({ ...base, expectedTotal: 30, items: [{ productId: 'p1', size: 'M', quantity: 1 }] }),
    (e) => e.response.code === 'PRICE_CHANGED' && e.response.total === 36.9,
  );
  await svc.create({ ...base, expectedTotal: 36.9, items: [{ productId: 'p1', size: 'M', quantity: 1 }] });
  assert.equal(created.length, 1);
});

test('design images are stored as files; non-images are ignored', async () => {
  const { svc, created, uploaded } = makeService([product()]);
  await svc.create({
    ...base,
    items: [{
      productId: 'p1', size: 'M', quantity: 1,
      design: { model: 'gildan', printUrl: PNG, previewUrl: 'data:text/html;base64,PHNjcmlwdD4=', canvasJson: { images: [] } },
    }],
  });
  assert.deepEqual(uploaded, ['print.png', 'layers.json']);
  assert.deepEqual(created[0].items[0].design, { model: 'gildan', printFile: 'f1', layersFile: 'f2' });
});

test('files written for a failed order are removed again', async () => {
  const { svc, removed } = makeService([product()], { failCreate: true });
  await assert.rejects(svc.create({ ...base, items: [{ productId: 'p1', size: 'M', quantity: 1, design: { printUrl: PNG } }] }), /db down/);
  assert.deepEqual(removed, ['f1']);
});
