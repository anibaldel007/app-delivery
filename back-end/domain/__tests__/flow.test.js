'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const domain = require('../index');
const { ERROR_CODES } = require('../errors');
const { catalog, drivers, EVENT_ID, NOW, restaurant, TRACE } = require('./fixtures');
const { throwsCode } = require('./helpers');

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

function ctx(overrides = {}) {
  return {
    actor: 'POS',
    module: 'pos',
    drivers,
    now: NOW,
    traceId: TRACE,
    eventId: EVENT_ID,
    ...overrides,
  };
}

test('el flujo completo genera 7 eventos en orden y termina pagado', () => {
  const created = domain.createOrder(createInput(), { now: NOW, traceId: TRACE, eventId: 'e0' });
  const events = [created.event];

  const confirmed = domain.applyTransition(created.order, 'confirmed', ctx({ eventId: 'e1' }));
  events.push(confirmed.event);

  const preparing = domain.applyTransition(confirmed.order, 'preparing', ctx({ eventId: 'e2' }));
  events.push(preparing.event);

  const ready = domain.applyTransition(preparing.order, 'ready', ctx({ eventId: 'e3' }));
  events.push(ready.event);

  const dispatched = domain.applyTransition(
    ready.order,
    'out_for_delivery',
    ctx({ eventId: 'e4', driverId: 'driver_01' }),
  );
  events.push(dispatched.event);

  const delivered = domain.applyTransition(
    dispatched.order,
    'delivered',
    ctx({ eventId: 'e5', driverId: 'driver_01', actor: 'Driver', module: 'driver' }),
  );
  events.push(delivered.event);

  const paid = domain.closePayment(delivered.order, {
    now: NOW,
    traceId: TRACE,
    eventId: 'e6',
  });
  events.push(paid.event);

  assert.equal(events.length, 7);
  assert.deepEqual(
    events.map((event) => event.type),
    [
      'created',
      'status_changed',
      'status_changed',
      'status_changed',
      'status_changed',
      'status_changed',
      'payment_closed',
    ],
  );
  assert.deepEqual(
    events.map((event) => event.to),
    ['created', 'confirmed', 'preparing', 'ready', 'out_for_delivery', 'delivered', null],
  );
  assert.equal(paid.order.status, 'delivered');
  assert.equal(paid.order.posStatus, 'paid');
  assert.equal(paid.order.driverId, 'driver_01');
  assert.equal(paid.order.totalCents, 32500);
  assert.equal(events[4].driverId, 'driver_01');
  assert.equal(events[5].driverId, 'driver_01');
});

test('cancelar desde created deja el POS en cancel', () => {
  const created = domain.createOrder(createInput(), { now: NOW, traceId: TRACE, eventId: 'e0' });
  const cancelled = domain.applyTransition(created.order, 'cancelled', ctx({ eventId: 'e1' }));

  assert.equal(cancelled.order.status, 'cancelled');
  assert.equal(cancelled.order.posStatus, 'cancel');
  assert.equal(cancelled.event.from, 'created');
  assert.equal(cancelled.event.to, 'cancelled');
});

test('cancelar desde confirmed conserva el repartidor', () => {
  const created = domain.createOrder(createInput(), { now: NOW, traceId: TRACE, eventId: 'e0' });
  const confirmed = domain.applyTransition(created.order, 'confirmed', ctx({ eventId: 'e1' }));
  const withDriver = { ...confirmed.order, driverId: 'driver_01' };

  const cancelled = domain.applyTransition(withDriver, 'cancelled', ctx({ eventId: 'e2' }));

  assert.equal(cancelled.order.status, 'cancelled');
  assert.equal(cancelled.order.posStatus, 'cancel');
  assert.equal(cancelled.order.driverId, 'driver_01');
  assert.equal(cancelled.event.driverId, null);
});

test('una transición inválida no agrega eventos ni cambia el pedido', () => {
  const created = domain.createOrder(createInput(), { now: NOW, traceId: TRACE, eventId: 'e0' });
  const events = [created.event];

  throwsCode(
    () => domain.applyTransition(created.order, 'delivered', ctx({ eventId: 'e1' })),
    ERROR_CODES.INVALID_TRANSITION,
  );

  assert.equal(events.length, 1);
  assert.equal(created.order.status, 'created');
});

test('expone la API pública del dominio', () => {
  for (const name of [
    'canTransition',
    'applyTransition',
    'createOrder',
    'closePayment',
    'buildOrderItems',
    'orderTotals',
    'buildEvent',
    'formatMoney',
    'formatDateTime',
    'makeTraceId',
    'DomainError',
    'ERROR_CODES',
    'STATUS',
    'POS_STATUS',
    'EVENT_TYPE',
    'MODULE',
    'TRANSITIONS',
    'STATUS_LABELS',
    'POS_LABELS',
    'CATEGORIES',
  ]) {
    assert.ok(domain[name] !== undefined, `Falta exportar ${name}`);
  }
  assert.equal(domain.STATUS.CREATED, 'created');
  assert.equal(domain.ERROR_CODES.INVALID_TRANSITION, 'INVALID_TRANSITION');
});
