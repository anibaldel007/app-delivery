'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ERROR_CODES } = require('../errors');
const { closePayment, createOrder } = require('../orders');
const { baseOrder, catalog, EVENT_ID, NOW, restaurant, TRACE } = require('./fixtures');
const { deepFreeze, throwsCode } = require('./helpers');

function createInput(overrides = {}) {
  return {
    code: 'DOS-1045',
    restaurant,
    customer: {
      name: 'Sofía Torres',
      phone: '555 010 3030',
      address: 'Álvaro Obregón 95, Roma Norte',
    },
    selection: [
      { productId: 'p2', quantity: 2 },
      { productId: 'p5', quantity: 1 },
    ],
    catalog,
    ...overrides,
  };
}

function createCtx(overrides = {}) {
  return { now: NOW, traceId: TRACE, eventId: EVENT_ID, ...overrides };
}

test('crea un pedido nuevo en created/draft y sin driver', () => {
  const { order, event } = createOrder(createInput(), createCtx());

  assert.equal(order.code, 'DOS-1045');
  assert.equal(order.status, 'created');
  assert.equal(order.posStatus, 'draft');
  assert.equal(order.driverId, null);
  assert.equal(order.restaurantId, 'rest_01');
  assert.equal(order.branch, 'Roma Norte');
  assert.equal(order.subtotalCents, 32500);
  assert.equal(order.totalCents, 32500);
  assert.equal(order.createdAt, NOW);
  assert.equal(order.updatedAt, NOW);
  assert.equal(order.items.length, 2);
  assert.equal(order.items[0].name, 'Tacos de birria');
  assert.equal(order.items[0].unitPriceCents, 14500);
});

test('crea el evento created con actor y módulo de cliente', () => {
  const { event } = createOrder(createInput(), createCtx());

  assert.equal(event.type, 'created');
  assert.equal(event.label, 'Pedido creado');
  assert.equal(event.from, null);
  assert.equal(event.to, 'created');
  assert.equal(event.actor, 'Sofía Torres');
  assert.equal(event.module, 'customer');
  assert.equal(event.orderId, 'DOS-1045');
  assert.equal(event.timestamp, NOW);
  assert.equal(event.traceId, TRACE);
  assert.equal(event.driverId, null);
});

test('ignora status, posStatus y driverId enviados por el cliente', () => {
  const { order } = createOrder(
    createInput({ status: 'delivered', posStatus: 'paid', driverId: 'driver_01' }),
    createCtx(),
  );

  assert.equal(order.status, 'created');
  assert.equal(order.posStatus, 'draft');
  assert.equal(order.driverId, null);
});

test('rechaza códigos de pedido inválidos', () => {
  for (const code of ['1045', 'DOS-12', 'dos-1045', '', null]) {
    throwsCode(() => createOrder(createInput({ code }), createCtx()), ERROR_CODES.INVALID_ORDER_CODE);
  }
});

test('rechaza un restaurante inválido', () => {
  for (const value of [null, {}, { id: 'rest_01' }, { branch: 'Roma Norte' }]) {
    throwsCode(
      () => createOrder(createInput({ restaurant: value }), createCtx()),
      ERROR_CODES.INVALID_RESTAURANT,
    );
  }
});

test('exige nombre, teléfono y dirección del cliente', () => {
  for (const field of ['name', 'phone', 'address']) {
    const customer = { ...createInput().customer, [field]: '   ' };
    throwsCode(
      () => createOrder(createInput({ customer }), createCtx()),
      ERROR_CODES.CUSTOMER_DATA_REQUIRED,
    );
  }
  throwsCode(
    () => createOrder(createInput({ customer: null }), createCtx()),
    ERROR_CODES.CUSTOMER_DATA_REQUIRED,
  );
});

test('normaliza los datos del cliente', () => {
  const customer = { name: '  Sofía  ', phone: ' 555  ', address: '  Calle 1  ' };
  const { order, event } = createOrder(createInput({ customer }), createCtx());

  assert.deepEqual(order.customer, {
    name: 'Sofía',
    phone: '555',
    address: 'Calle 1',
  });
  assert.equal(event.actor, 'Sofía');
});

test('rechaza pedidos sin productos', () => {
  throwsCode(
    () => createOrder(createInput({ selection: [] }), createCtx()),
    ERROR_CODES.EMPTY_ORDER,
  );
});

test('rechaza productos repetidos al crear el pedido', () => {
  throwsCode(
    () =>
      createOrder(
        createInput({
          selection: [
            { productId: 'p2', quantity: 1 },
            { productId: 'p2', quantity: 1 },
          ],
        }),
        createCtx(),
      ),
    ERROR_CODES.DUPLICATE_ITEM,
  );
});

test('no muta la entrada', () => {
  const input = deepFreeze(createInput());
  const { order } = createOrder(input, createCtx());
  assert.equal(order.items.length, 2);
  assert.equal(input.selection.length, 2);
});

test('cierra y paga un pedido entregado en draft', () => {
  const order = baseOrder({ status: 'delivered', posStatus: 'draft', driverId: 'driver_01' });
  const { order: paid, event } = closePayment(order, createCtx());

  assert.equal(paid.posStatus, 'paid');
  assert.equal(paid.updatedAt, NOW);
  assert.equal(paid.driverId, 'driver_01');
  assert.equal(event.type, 'payment_closed');
  assert.equal(event.label, 'Cerrado y pagado');
  assert.equal(event.from, null);
  assert.equal(event.to, null);
  assert.equal(event.actor, 'POS');
  assert.equal(event.module, 'pos');
});

test('permite personalizar actor y módulo del cobro', () => {
  const order = baseOrder({ status: 'delivered', posStatus: 'draft' });
  const { event } = closePayment(order, createCtx({ actor: 'Caja', module: 'system' }));
  assert.equal(event.actor, 'Caja');
  assert.equal(event.module, 'system');
});

test('rechaza el cobro si el pedido no está entregado o no está en draft', () => {
  const cases = [
    baseOrder({ status: 'created', posStatus: 'draft' }),
    baseOrder({ status: 'confirmed', posStatus: 'draft' }),
    baseOrder({ status: 'out_for_delivery', posStatus: 'draft' }),
    baseOrder({ status: 'delivered', posStatus: 'paid' }),
    baseOrder({ status: 'delivered', posStatus: 'cancel' }),
    null,
  ];

  for (const order of cases) {
    throwsCode(() => closePayment(order, createCtx()), ERROR_CODES.PAYMENT_NOT_ALLOWED);
  }
});

test('no muta el pedido al cerrar el pago', () => {
  const order = deepFreeze(
    baseOrder({ status: 'delivered', posStatus: 'draft', driverId: 'driver_01' }),
  );
  const { order: paid } = closePayment(order, createCtx());
  assert.equal(order.posStatus, 'draft');
  assert.equal(paid.posStatus, 'paid');
});
