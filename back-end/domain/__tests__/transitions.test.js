'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { ERROR_CODES } = require('../errors');
const { applyTransition, canTransition } = require('../transitions');
const { baseOrder, drivers, EVENT_ID, NOW, TRACE } = require('./fixtures');
const { clone, deepFreeze, throwsCode } = require('./helpers');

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

const VALID_CASES = [
  { from: 'created', to: 'confirmed', orderDriverId: null },
  { from: 'confirmed', to: 'preparing', orderDriverId: 'driver_01' },
  { from: 'preparing', to: 'ready', orderDriverId: 'driver_01' },
  { from: 'ready', to: 'out_for_delivery', orderDriverId: null, ctxDriverId: 'driver_01' },
  {
    from: 'out_for_delivery',
    to: 'delivered',
    orderDriverId: 'driver_01',
    ctxDriverId: 'driver_01',
    actor: 'Driver',
    module: 'driver',
  },
  { from: 'created', to: 'cancelled', orderDriverId: null },
  { from: 'confirmed', to: 'cancelled', orderDriverId: 'driver_01' },
];

for (const testCase of VALID_CASES) {
  test(`permite ${testCase.from} → ${testCase.to}`, () => {
    const order = baseOrder({ status: testCase.from, driverId: testCase.orderDriverId });
    const result = applyTransition(
      order,
      testCase.to,
      ctx({
        driverId: testCase.ctxDriverId,
        actor: testCase.actor ?? 'POS',
        module: testCase.module ?? 'pos',
      }),
    );

    assert.equal(result.order.status, testCase.to);
    assert.equal(result.order.updatedAt, NOW);
    assert.equal(result.event.from, testCase.from);
    assert.equal(result.event.to, testCase.to);
    assert.equal(result.event.type, 'status_changed');
    assert.equal(result.event.timestamp, NOW);
    assert.equal(result.event.traceId, TRACE);
    assert.equal(result.event.label !== undefined, true);
  });
}

test('canTransition acepta exactamente las 7 transiciones válidas', () => {
  for (const testCase of VALID_CASES) {
    assert.equal(canTransition(testCase.from, testCase.to), true);
  }
  const statuses = [
    'created',
    'confirmed',
    'preparing',
    'ready',
    'out_for_delivery',
    'delivered',
    'cancelled',
  ];
  let invalid = 0;
  for (const from of statuses) {
    for (const to of statuses) {
      if (VALID_CASES.some((item) => item.from === from && item.to === to)) continue;
      assert.equal(canTransition(from, to), false);
      invalid += 1;
    }
  }
  assert.equal(invalid, 42);
  assert.equal(canTransition('closed', 'created'), false);
  assert.equal(canTransition(undefined, 'created'), false);
});

test('rechaza los 42 pares inválidos sin crear evento', () => {
  const statuses = [
    'created',
    'confirmed',
    'preparing',
    'ready',
    'out_for_delivery',
    'delivered',
    'cancelled',
  ];
  for (const from of statuses) {
    for (const to of statuses) {
      if (VALID_CASES.some((item) => item.from === from && item.to === to)) continue;
      throwsCode(
        () =>
          applyTransition(
            baseOrder({
              status: from,
              driverId: from === 'out_for_delivery' ? 'driver_01' : null,
            }),
            to,
            ctx({ driverId: 'driver_01' }),
          ),
        ERROR_CODES.INVALID_TRANSITION,
      );
    }
  }
});

test('no muta el pedido de entrada', () => {
  const order = deepFreeze(baseOrder({ status: 'created' }));
  const before = clone(order);

  const result = applyTransition(order, 'confirmed', ctx());

  assert.notEqual(result.order, order);
  assert.deepEqual(clone(order), before);
  assert.equal(order.status, 'created');
});

test('una transición inválida no muta el pedido', () => {
  const order = deepFreeze(baseOrder({ status: 'created' }));
  const before = clone(order);

  throwsCode(() => applyTransition(order, 'delivered', ctx()), ERROR_CODES.INVALID_TRANSITION);

  assert.deepEqual(clone(order), before);
});

test('el despacho exige un repartidor', () => {
  throwsCode(
    () => applyTransition(baseOrder({ status: 'ready' }), 'out_for_delivery', ctx()),
    ERROR_CODES.DRIVER_REQUIRED,
  );
});

test('el despacho rechaza una lista de repartidores ausente o vacía', () => {
  for (const list of [undefined, null, []]) {
    throwsCode(
      () =>
        applyTransition(
          baseOrder({ status: 'ready' }),
          'out_for_delivery',
          ctx({ driverId: 'driver_01', drivers: list }),
        ),
      ERROR_CODES.DRIVER_NOT_FOUND,
    );
  }
});

test('el despacho rechaza un repartidor inexistente', () => {
  throwsCode(
    () =>
      applyTransition(
        baseOrder({ status: 'ready' }),
        'out_for_delivery',
        ctx({ driverId: 'driver_99' }),
      ),
    ERROR_CODES.DRIVER_NOT_FOUND,
  );
});

test('el despacho rechaza un repartidor inactivo', () => {
  throwsCode(
    () =>
      applyTransition(
        baseOrder({ status: 'ready' }),
        'out_for_delivery',
        ctx({ driverId: 'driver_03' }),
      ),
    ERROR_CODES.DRIVER_INACTIVE,
  );
});

test('no reasigna un pedido que ya tiene otro repartidor', () => {
  throwsCode(
    () =>
      applyTransition(
        baseOrder({ status: 'ready', driverId: 'driver_01' }),
        'out_for_delivery',
        ctx({ driverId: 'driver_02' }),
      ),
    ERROR_CODES.DRIVER_ALREADY_ASSIGNED,
  );
});

test('permite marcar salida con el repartidor ya asignado', () => {
  const result = applyTransition(
    baseOrder({ status: 'ready', driverId: 'driver_01' }),
    'out_for_delivery',
    ctx({ driverId: 'driver_01' }),
  );

  assert.equal(result.order.status, 'out_for_delivery');
  assert.equal(result.order.driverId, 'driver_01');
  assert.equal(result.event.driverId, 'driver_01');
});

test('el evento de despacho guarda el driver asignado', () => {
  const result = applyTransition(
    baseOrder({ status: 'ready' }),
    'out_for_delivery',
    ctx({ driverId: 'driver_02' }),
  );
  assert.equal(result.order.driverId, 'driver_02');
  assert.equal(result.event.driverId, 'driver_02');
});

test('no entrega un pedido sin repartidor asignado', () => {
  throwsCode(
    () =>
      applyTransition(
        baseOrder({ status: 'out_for_delivery', driverId: null }),
        'delivered',
        ctx({ driverId: 'driver_01', actor: 'Driver', module: 'driver' }),
      ),
    ERROR_CODES.DRIVER_NOT_ASSIGNED,
  );
});

test('no entrega sin identificar al repartidor', () => {
  throwsCode(
    () =>
      applyTransition(
        baseOrder({ status: 'out_for_delivery', driverId: 'driver_01' }),
        'delivered',
        ctx({ actor: 'Driver', module: 'driver' }),
      ),
    ERROR_CODES.DRIVER_MISMATCH,
  );
});

test('solo el repartidor asignado puede entregar', () => {
  throwsCode(
    () =>
      applyTransition(
        baseOrder({ status: 'out_for_delivery', driverId: 'driver_01' }),
        'delivered',
        ctx({ driverId: 'driver_02', actor: 'Driver', module: 'driver' }),
      ),
    ERROR_CODES.DRIVER_MISMATCH,
  );
});

test('no entrega con un repartidor inactivo', () => {
  throwsCode(
    () =>
      applyTransition(
        baseOrder({ status: 'out_for_delivery', driverId: 'driver_03' }),
        'delivered',
        ctx({ driverId: 'driver_03', actor: 'Driver', module: 'driver' }),
      ),
    ERROR_CODES.DRIVER_INACTIVE,
  );
});

test('la entrega conserva el repartidor y no cambia posStatus', () => {
  const result = applyTransition(
    baseOrder({ status: 'out_for_delivery', driverId: 'driver_01', posStatus: 'draft' }),
    'delivered',
    ctx({ driverId: 'driver_01', actor: 'Driver', module: 'driver' }),
  );

  assert.equal(result.order.driverId, 'driver_01');
  assert.equal(result.order.posStatus, 'draft');
  assert.equal(result.event.driverId, 'driver_01');
  assert.equal(result.event.label, 'Entregado');
});

test('cancelar un pedido draft cancela su estado POS', () => {
  const result = applyTransition(baseOrder({ status: 'created', posStatus: 'draft' }), 'cancelled', ctx());
  assert.equal(result.order.status, 'cancelled');
  assert.equal(result.order.posStatus, 'cancel');
});

test('cancelar un pedido pagado conserva el pago', () => {
  const result = applyTransition(
    baseOrder({ status: 'confirmed', posStatus: 'paid' }),
    'cancelled',
    ctx(),
  );
  assert.equal(result.order.status, 'cancelled');
  assert.equal(result.order.posStatus, 'paid');
});

test('cancelar conserva el repartidor si existía', () => {
  const result = applyTransition(
    baseOrder({ status: 'confirmed', driverId: 'driver_01' }),
    'cancelled',
    ctx(),
  );
  assert.equal(result.order.driverId, 'driver_01');
  assert.equal(result.event.driverId, null);
});

test('exige un actor y un módulo válidos al construir el evento', () => {
  for (const overrides of [
    { actor: '' },
    { actor: undefined },
    { module: 'erp' },
    { module: undefined },
  ]) {
    throwsCode(
      () => applyTransition(baseOrder({ status: 'created' }), 'confirmed', ctx(overrides)),
      ERROR_CODES.INVALID_EVENT_CONTEXT,
    );
  }
});

test('exige un timestamp ISO válido', () => {
  throwsCode(
    () => applyTransition(baseOrder({ status: 'created' }), 'confirmed', ctx({ now: 'ayer' })),
    ERROR_CODES.INVALID_EVENT_CONTEXT,
  );
});
