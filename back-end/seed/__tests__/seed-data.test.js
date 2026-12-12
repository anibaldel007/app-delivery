'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { CATEGORIES, STATUS_LABELS } = require('../../domain/constants');
const {
  Restaurant,
  Product,
  Driver,
  Order,
  OrderEvent,
} = require('../../models');
const {
  DEMO_CLOCK,
  restaurant,
  products,
  driver,
  orders,
  orderEvents,
} = require('../data');

function centsValues(order) {
  return [
    order.subtotalCents,
    order.totalCents,
    ...order.items.flatMap((item) => [item.unitPriceCents, item.lineTotalCents]),
  ];
}

test('el reloj demo es fijo', () => {
  assert.equal(DEMO_CLOCK, '2026-12-08T18:00:00.000Z');
  assert.ok(!Number.isNaN(new Date(DEMO_CLOCK).getTime()));
});

test('el restaurante demo tiene la forma esperada', () => {
  assert.deepEqual(restaurant, {
    _id: 'rest_01',
    name: 'La Milpa',
    branch: 'Roma Norte',
    city: 'CDMX',
    initials: 'LM',
    currency: 'BOB',
    timeZone: 'America/La_Paz',
    active: true,
  });
});

test('el catálogo tiene 12 productos con ids únicos y datos válidos', () => {
  assert.equal(products.length, 12);
  assert.equal(new Set(products.map((product) => product._id)).size, 12);

  for (const product of products) {
    assert.equal(product.restaurantId, restaurant._id);
    assert.ok(CATEGORIES.includes(product.category), `categoría inválida: ${product.category}`);
    assert.ok(Number.isInteger(product.priceCents) && product.priceCents >= 0);
    assert.ok(Number.isInteger(product.photo) && product.photo >= 0);
    assert.equal(product.available, true);
    assert.ok(product.name.trim());
    assert.ok(product.description.trim());
  }
});

test('el driver demo tiene la forma esperada', () => {
  assert.deepEqual(driver, {
    _id: 'driver_01',
    restaurantId: 'rest_01',
    name: 'Luis',
    phone: '+52 55 5555 0101',
    active: true,
  });
});

test('hay 4 pedidos con códigos, estados y clientes esperados', () => {
  assert.equal(orders.length, 4);
  assert.deepEqual(
    orders.map((order) => order.code),
    ['DOS-1041', 'DOS-1042', 'DOS-1043', 'DOS-1044'],
  );
  assert.deepEqual(
    orders.map((order) => order.status),
    ['created', 'confirmed', 'ready', 'out_for_delivery'],
  );
  assert.deepEqual(
    orders.map((order) => order.customer.name),
    ['María González', 'Carlos Mendoza', 'Ana López', 'Diego Ramírez'],
  );
  assert.deepEqual(
    orders.map((order) => order.customer.address),
    [
      'Colima 145, Roma Norte',
      'Durango 88, Roma Norte',
      'Córdoba 72, Roma Norte',
      'Orizaba 120, Roma Norte',
    ],
  );

  for (const order of orders) {
    assert.equal(order.restaurantId, 'rest_01');
    assert.equal(order.branch, 'Roma Norte');
    assert.equal(order.posStatus, 'draft');
    assert.equal(order.customer.phone, '555 010 2020');
    assert.equal(order.createdAt.getTime(), order.updatedAt.getTime());
    assert.ok(centsValues(order).every((value) => Number.isInteger(value) && value >= 0));
  }
});

test('los pedidos usan el snapshot p2 × 2 + p5 × 1 y los totales coherentes', () => {
  for (const order of orders) {
    assert.deepEqual(
      order.items.map((item) => [item.productId, item.quantity]),
      [
        ['p2', 2],
        ['p5', 1],
      ],
    );
    assert.equal(order.subtotalCents, 32500);
    assert.equal(order.totalCents, 32500);

    for (const item of order.items) {
      const product = products.find((candidate) => candidate._id === item.productId);
      assert.ok(product, `producto inexistente: ${item.productId}`);
      assert.equal(item.name, product.name);
      assert.equal(item.unitPriceCents, product.priceCents);
      assert.equal(item.lineTotalCents, item.unitPriceCents * item.quantity);
    }

    const lineSum = order.items.reduce((sum, item) => sum + item.lineTotalCents, 0);
    assert.equal(lineSum, order.subtotalCents);
  }
});

test('solo los pedidos 1042, 1043 y 1044 tienen driver', () => {
  assert.equal(orders[0].driverId, null);
  for (const order of orders.slice(1)) {
    assert.equal(order.driverId, 'driver_01');
  }
});

test('las fechas del seed son deterministas', () => {
  assert.deepEqual(
    orders.map((order) => order.updatedAt.toISOString()),
    [
      '2026-12-08T17:42:00.000Z',
      '2026-12-08T17:46:00.000Z',
      '2026-12-08T17:50:00.000Z',
      '2026-12-08T17:54:00.000Z',
    ],
  );
});

test('hay 4 eventos seed coherentes con sus pedidos', () => {
  assert.equal(orderEvents.length, 4);
  assert.equal(new Set(orderEvents.map((event) => event._id)).size, 4);
  assert.equal(new Set(orderEvents.map((event) => event.traceId)).size, 4);

  const modules = ['customer', 'pos', 'pos', 'driver'];

  orderEvents.forEach((event, index) => {
    const order = orders[index];
    assert.equal(event.orderId, order.code);
    assert.equal(event.type, 'seed');
    assert.equal(event.from, null);
    assert.equal(event.to, order.status);
    assert.equal(event.module, modules[index]);
    assert.equal(event.actor, 'Sistema');
    assert.equal(event.driverId, null);
    assert.equal(event.label, STATUS_LABELS[event.to]);
    assert.equal(event.timestamp.getTime(), order.updatedAt.getTime());
    assert.match(event.traceId, /^trace_[0-9a-f-]{36}$/);
    assert.equal(event.traceId, `trace_${event._id}`);
  });
});

test('todos los documentos del seed validan contra sus modelos', () => {
  const assertValid = (Model, document) => {
    assert.equal(new Model(document).validateSync(), undefined);
  };

  assertValid(Restaurant, restaurant);
  assertValid(Driver, driver);

  for (const product of products) {
    assertValid(Product, product);
  }
  for (const order of orders) {
    assertValid(Order, order);
  }
  for (const event of orderEvents) {
    assertValid(OrderEvent, event);
  }
});
