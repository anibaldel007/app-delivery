'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { transitionOrder, dispatchOrder } = require('../orders-service');

const TRACE_ID = 'trace_transition_test';

const DRIVERS = [
  { _id: 'driver_01', restaurantId: 'rest_01', name: 'Luis', active: true },
  { _id: 'driver_02', restaurantId: 'rest_01', name: 'Inactivo', active: false },
  { _id: 'driver_03', restaurantId: 'rest_01', name: 'Libre', active: true },
];

function makeOrder(code, status, posStatus = 'draft', driverId = null) {
  return {
    code,
    restaurantId: 'rest_01',
    branch: 'Roma Norte',
    customer: { name: 'Diego Ramírez', phone: '555 010 2020', address: 'Orizaba 120' },
    items: [
      {
        productId: 'p2',
        name: 'Tacos de birria',
        unitPriceCents: 14500,
        quantity: 1,
        lineTotalCents: 14500,
      },
    ],
    subtotalCents: 14500,
    totalCents: 14500,
    status,
    posStatus,
    driverId,
    createdAt: new Date('2026-12-08T17:54:00.000Z'),
    updatedAt: new Date('2026-12-08T17:54:00.000Z'),
  };
}

function makeRepos(overrides = {}) {
  const state = {
    orders: [
      makeOrder('DOS-1041', 'created'),
      makeOrder('DOS-1042', 'confirmed', 'draft', 'driver_01'),
      makeOrder('DOS-1043', 'ready', 'draft', 'driver_01'),
      makeOrder('DOS-1044', 'out_for_delivery', 'draft', 'driver_01'),
    ],
    events: [],
    failEvents: false,
  };

  const repos = {
    orders: {
      byCode: async (code) => {
        const order = state.orders.find((candidate) => candidate.code === code);
        return order ? { ...order } : null;
      },
      updateIfCurrentStatus: async (code, expected, patch) => {
        const order = state.orders.find((candidate) => candidate.code === code);
        if (!order || order.status !== expected) return null;
        Object.assign(order, patch);
        return { ...order };
      },
      restore: async (code, snapshot) => {
        const order = state.orders.find((candidate) => candidate.code === code);
        if (order) Object.assign(order, snapshot);
      },
    },
    drivers: {
      byId: async (id) => DRIVERS.find((driver) => driver._id === id) ?? null,
    },
    events: {
      create: async (event) => {
        if (state.failEvents) throw new Error('audit down');
        state.events.push(event);
        return event;
      },
    },
  };

  Object.assign(repos, overrides);
  return { repos, state };
}

function findOrder(state, code) {
  return state.orders.find((order) => order.code === code);
}

async function rejects(fn, code, statusCode) {
  await assert.rejects(fn, (error) => {
    assert.equal(error.code, code);
    if (statusCode !== undefined) assert.equal(error.statusCode, statusCode);
    return true;
  });
}

test('transitionOrder confirma un pedido creado y audita el cambio', async () => {
  const { repos, state } = makeRepos();

  const result = await transitionOrder(
    { code: 'DOS-1041', to: 'confirmed', module: 'pos', actor: 'POS', driverId: null },
    { repos, traceId: TRACE_ID },
  );

  assert.equal(result.order.status, 'confirmed');
  assert.equal(result.order.posStatus, 'draft');
  assert.equal(result.event.type, 'status_changed');
  assert.equal(result.event.from, 'created');
  assert.equal(result.event.to, 'confirmed');
  assert.equal(result.event.driverId, null);
  assert.equal(result.event.traceId, TRACE_ID);
  assert.equal(state.events.length, 1);
  assert.equal(findOrder(state, 'DOS-1041').status, 'confirmed');
});

test('transitionOrder rechaza created → delivered sin mutar ni auditar', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () =>
      transitionOrder(
        {
          code: 'DOS-1041',
          to: 'delivered',
          module: 'driver',
          actor: 'Driver',
          driverId: 'driver_01',
        },
        { repos, traceId: TRACE_ID },
      ),
    'INVALID_TRANSITION',
    409,
  );

  assert.equal(findOrder(state, 'DOS-1041').status, 'created');
  assert.equal(state.events.length, 0);
});

test('transitionOrder rechaza un módulo no permitido para el destino', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () =>
      transitionOrder(
        { code: 'DOS-1041', to: 'confirmed', module: 'driver', actor: 'Driver', driverId: null },
        { repos, traceId: TRACE_ID },
      ),
    'MODULE_NOT_ALLOWED',
    403,
  );

  assert.equal(state.events.length, 0);
});

test('transitionOrder rechaza un pedido inexistente', async () => {
  const { repos } = makeRepos();

  await rejects(
    () =>
      transitionOrder(
        { code: 'DOS-9999', to: 'confirmed', module: 'pos', actor: 'POS', driverId: null },
        { repos, traceId: TRACE_ID },
      ),
    'ORDER_NOT_FOUND',
    404,
  );
});

test('transitionOrder rechaza out_for_delivery con DISPATCH_REQUIRED', async () => {
  const { repos } = makeRepos();

  await rejects(
    () =>
      transitionOrder(
        {
          code: 'DOS-1043',
          to: 'out_for_delivery',
          module: 'pos',
          actor: 'POS',
          driverId: 'driver_01',
        },
        { repos, traceId: TRACE_ID },
      ),
    'DISPATCH_REQUIRED',
    409,
  );
});

test('transitionOrder cancela desde customer y marca posStatus cancel', async () => {
  const { repos, state } = makeRepos();

  const result = await transitionOrder(
    { code: 'DOS-1041', to: 'cancelled', module: 'customer', actor: 'Cliente', driverId: null },
    { repos, traceId: TRACE_ID },
  );

  assert.equal(result.order.status, 'cancelled');
  assert.equal(result.order.posStatus, 'cancel');
  assert.equal(result.event.module, 'customer');
  assert.equal(result.event.to, 'cancelled');
});

test('transitionOrder no cambia un posStatus paid al cancelar', async () => {
  const { repos, state } = makeRepos();
  findOrder(state, 'DOS-1041').posStatus = 'paid';

  const result = await transitionOrder(
    { code: 'DOS-1041', to: 'cancelled', module: 'pos', actor: 'POS', driverId: null },
    { repos, traceId: TRACE_ID },
  );

  assert.equal(result.order.status, 'cancelled');
  assert.equal(result.order.posStatus, 'paid');
});

test('transitionOrder entrega con el driver asignado', async () => {
  const { repos, state } = makeRepos();

  const result = await transitionOrder(
    { code: 'DOS-1044', to: 'delivered', module: 'driver', actor: 'Driver', driverId: 'driver_01' },
    { repos, traceId: TRACE_ID },
  );

  assert.equal(result.order.status, 'delivered');
  assert.equal(result.order.driverId, 'driver_01');
  assert.equal(result.event.from, 'out_for_delivery');
  assert.equal(result.event.to, 'delivered');
  assert.equal(result.event.driverId, 'driver_01');
  assert.equal(state.events.length, 1);
});

test('transitionOrder rechaza la entrega con otro driver', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () =>
      transitionOrder(
        { code: 'DOS-1044', to: 'delivered', module: 'driver', actor: 'Driver', driverId: 'driver_02' },
        { repos, traceId: TRACE_ID },
      ),
    'DRIVER_MISMATCH',
    409,
  );

  assert.equal(findOrder(state, 'DOS-1044').status, 'out_for_delivery');
  assert.equal(state.events.length, 0);
});

test('transitionOrder responde ORDER_CHANGED si el CAS no matchea', async () => {
  const { repos, state } = makeRepos();
  repos.orders.updateIfCurrentStatus = async () => null;

  await rejects(
    () =>
      transitionOrder(
        { code: 'DOS-1041', to: 'confirmed', module: 'pos', actor: 'POS', driverId: null },
        { repos, traceId: TRACE_ID },
      ),
    'ORDER_CHANGED',
    409,
  );

  assert.equal(state.events.length, 0);
});

test('transitionOrder compensa el estado si falla el evento', async () => {
  const { repos, state } = makeRepos();
  state.failEvents = true;

  await rejects(
    () =>
      transitionOrder(
        { code: 'DOS-1041', to: 'confirmed', module: 'pos', actor: 'POS', driverId: null },
        { repos, traceId: TRACE_ID },
      ),
    'AUDIT_WRITE_FAILED',
    500,
  );

  assert.equal(findOrder(state, 'DOS-1041').status, 'created');
  assert.equal(state.events.length, 0);
});

test('dispatchOrder asigna el driver y pasa a out_for_delivery', async () => {
  const { repos, state } = makeRepos();

  const result = await dispatchOrder(
    { code: 'DOS-1043', driverId: 'driver_01', module: 'pos', actor: 'POS' },
    { repos, traceId: TRACE_ID },
  );

  assert.equal(result.order.status, 'out_for_delivery');
  assert.equal(result.order.driverId, 'driver_01');
  assert.equal(result.event.type, 'status_changed');
  assert.equal(result.event.from, 'ready');
  assert.equal(result.event.to, 'out_for_delivery');
  assert.equal(result.event.driverId, 'driver_01');
  assert.equal(state.events.length, 1);
});

test('dispatchOrder no duplica el evento al repetir el despacho', async () => {
  const { repos, state } = makeRepos();

  await dispatchOrder(
    { code: 'DOS-1043', driverId: 'driver_01', module: 'driver', actor: 'Driver' },
    { repos, traceId: TRACE_ID },
  );

  await rejects(
    () =>
      dispatchOrder(
        { code: 'DOS-1043', driverId: 'driver_01', module: 'driver', actor: 'Driver' },
        { repos, traceId: TRACE_ID },
      ),
    'INVALID_TRANSITION',
    409,
  );

  assert.equal(state.events.length, 1);
  assert.equal(findOrder(state, 'DOS-1043').status, 'out_for_delivery');
});

test('dispatchOrder responde 404 con driver inexistente', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () => dispatchOrder({ code: 'DOS-1043', driverId: 'driver_99', module: 'pos', actor: 'POS' }, { repos, traceId: TRACE_ID }),
    'DRIVER_NOT_FOUND',
    404,
  );

  assert.equal(findOrder(state, 'DOS-1043').status, 'ready');
  assert.equal(state.events.length, 0);
});

test('dispatchOrder responde 409 con driver inactivo', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () => dispatchOrder({ code: 'DOS-1043', driverId: 'driver_02', module: 'pos', actor: 'POS' }, { repos, traceId: TRACE_ID }),
    'DRIVER_INACTIVE',
    409,
  );

  assert.equal(state.events.length, 0);
});

test('dispatchOrder rechaza módulos fuera de pos y driver', async () => {
  const { repos } = makeRepos();

  await rejects(
    () => dispatchOrder({ code: 'DOS-1043', driverId: 'driver_01', module: 'customer', actor: 'Cliente' }, { repos, traceId: TRACE_ID }),
    'MODULE_NOT_ALLOWED',
    403,
  );
});

test('dispatchOrder compensa el pedido si falla el evento', async () => {
  const { repos, state } = makeRepos();
  state.failEvents = true;

  await rejects(
    () => dispatchOrder({ code: 'DOS-1043', driverId: 'driver_01', module: 'pos', actor: 'POS' }, { repos, traceId: TRACE_ID }),
    'AUDIT_WRITE_FAILED',
    500,
  );

  assert.equal(findOrder(state, 'DOS-1043').status, 'ready');
  assert.equal(findOrder(state, 'DOS-1043').driverId, 'driver_01');
  assert.equal(state.events.length, 0);
});
