'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');

const { closeOrderPayment, listOrders } = require('../orders-service');

const TRACE_ID = 'trace_payment_test';

function makeOrder(code, status, posStatus, driverId = null) {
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

function makeRepos() {
  const state = {
    orders: [
      makeOrder('DOS-1043', 'ready', 'draft', 'driver_01'),
      makeOrder('DOS-1044', 'delivered', 'draft', 'driver_01'),
      makeOrder('DOS-1045', 'delivered', 'paid', 'driver_01'),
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
      list: async (filter, limit) => {
        state.listArgs = { filter, limit };
        return state.orders;
      },
    },
    events: {
      create: async (event) => {
        if (state.failEvents) throw new Error('audit down');
        state.events.push(event);
        return event;
      },
    },
  };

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

test('closeOrderPayment cobra un pedido entregado y audita payment_closed', async () => {
  const { repos, state } = makeRepos();

  const result = await closeOrderPayment(
    { code: 'DOS-1044', module: 'pos', actor: 'POS' },
    { repos, traceId: TRACE_ID },
  );

  assert.equal(result.order.status, 'delivered');
  assert.equal(result.order.posStatus, 'paid');
  assert.equal(result.event.type, 'payment_closed');
  assert.equal(result.event.from, null);
  assert.equal(result.event.to, null);
  assert.equal(result.event.module, 'pos');
  assert.equal(result.event.traceId, TRACE_ID);
  assert.equal(state.events.length, 1);
  assert.equal(findOrder(state, 'DOS-1044').posStatus, 'paid');
});

test('closeOrderPayment rechaza cobrar dos veces', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () => closeOrderPayment({ code: 'DOS-1045', module: 'pos', actor: 'POS' }, { repos, traceId: TRACE_ID }),
    'PAYMENT_NOT_ALLOWED',
    409,
  );

  assert.equal(state.events.length, 0);
});

test('closeOrderPayment rechaza cobrar un pedido no entregado', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () => closeOrderPayment({ code: 'DOS-1043', module: 'pos', actor: 'POS' }, { repos, traceId: TRACE_ID }),
    'PAYMENT_NOT_ALLOWED',
    409,
  );

  assert.equal(findOrder(state, 'DOS-1043').posStatus, 'draft');
  assert.equal(state.events.length, 0);
});

test('closeOrderPayment rechaza módulos distintos de pos', async () => {
  const { repos, state } = makeRepos();

  await rejects(
    () => closeOrderPayment({ code: 'DOS-1044', module: 'driver', actor: 'Driver' }, { repos, traceId: TRACE_ID }),
    'MODULE_NOT_ALLOWED',
    403,
  );

  assert.equal(state.events.length, 0);
});

test('closeOrderPayment rechaza un pedido inexistente', async () => {
  const { repos } = makeRepos();

  await rejects(
    () => closeOrderPayment({ code: 'DOS-9999', module: 'pos', actor: 'POS' }, { repos, traceId: TRACE_ID }),
    'ORDER_NOT_FOUND',
    404,
  );
});

test('closeOrderPayment responde ORDER_CHANGED si el CAS no matchea', async () => {
  const { repos, state } = makeRepos();
  repos.orders.updateIfCurrentStatus = async () => null;

  await rejects(
    () => closeOrderPayment({ code: 'DOS-1044', module: 'pos', actor: 'POS' }, { repos, traceId: TRACE_ID }),
    'ORDER_CHANGED',
    409,
  );

  assert.equal(state.events.length, 0);
});

test('closeOrderPayment compensa posStatus si falla el evento', async () => {
  const { repos, state } = makeRepos();
  state.failEvents = true;

  await rejects(
    () => closeOrderPayment({ code: 'DOS-1044', module: 'pos', actor: 'POS' }, { repos, traceId: TRACE_ID }),
    'AUDIT_WRITE_FAILED',
    500,
  );

  assert.equal(findOrder(state, 'DOS-1044').posStatus, 'draft');
  assert.equal(state.events.length, 0);
});

test('listOrders delega filtro y límite en el repositorio', async () => {
  const { repos, state } = makeRepos();
  const filter = { status: 'ready' };

  const orders = await listOrders({ filter, limit: 200 }, { repos });

  assert.deepEqual(state.listArgs, { filter, limit: 200 });
  assert.equal(orders.length, state.orders.length);
});
